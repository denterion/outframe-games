use reqwest::{
    StatusCode,
    blocking::Client,
    header::{CONTENT_RANGE, RANGE},
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File, OpenOptions},
    io::{self, Read, Write},
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
    thread,
    time::{Duration, Instant},
};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Asset {
    #[serde(rename = "browser_download_url")]
    pub url: String,
    pub size: u64,
    pub digest: String,
    pub name: String,
}
impl Asset {
    pub fn valid(&self, id: &str) -> bool {
        let Some(rest) = self
            .url
            .strip_prefix("https://github.com/denterion/outframe-games/releases/download/")
        else {
            return false;
        };
        let Some((tag, name)) = rest.split_once('/') else {
            return false;
        };
        let Some(stem) = name.strip_suffix(".exe") else {
            return false;
        };
        self.size > 0
            && self.size <= 4_294_967_296
            && name == self.name
            && (stem == id || stem.starts_with(&format!("{id}_")))
            && !tag.is_empty()
            && tag != "."
            && tag != ".."
            && [tag, name].iter().all(|s| {
                s.bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b"-_.".contains(&b))
            })
            && self
                .digest
                .strip_prefix("sha256:")
                .is_some_and(|s| s.len() == 64 && s.bytes().all(|b| b.is_ascii_hexdigit()))
    }
}
pub fn hash(path: &Path) -> io::Result<String> {
    let mut sha = Sha256::new();
    io::copy(&mut File::open(path)?, &mut sha)?;
    Ok(format!("sha256:{:x}", sha.finalize()))
}
#[derive(Debug)]
enum Failure {
    Network(String),
    File(io::Error),
    Pause,
    Integrity,
}
impl From<io::Error> for Failure {
    fn from(e: io::Error) -> Self {
        Self::File(e)
    }
}
fn check(stop: &AtomicBool) -> Result<(), Failure> {
    if stop.load(Ordering::Relaxed) {
        Err(Failure::Pause)
    } else {
        Ok(())
    }
}
fn transfer(
    client: &Client,
    a: &Asset,
    part: &Path,
    stop: &AtomicBool,
    notify: &mut impl FnMut(u64, u64, &str),
) -> Result<(), Failure> {
    let mut n = match part.metadata() {
        Ok(m) => m.len(),
        Err(e) if e.kind() == io::ErrorKind::NotFound => 0,
        Err(e) => return Err(e.into()),
    };
    if n > a.size {
        fs::remove_file(part)?;
        n = 0;
    }
    check(stop)?;
    if n < a.size {
        notify(n, 0, "Подключение");
        let mut req = client.get(&a.url);
        if n > 0 {
            req = req.header(RANGE, format!("bytes={n}-"));
        }
        let mut resp = req.send().map_err(|e| Failure::Network(e.to_string()))?;
        check(stop)?;
        match resp.status() {
            StatusCode::OK => n = 0,
            StatusCode::PARTIAL_CONTENT => {
                let expected = format!("bytes {n}-{}/{}", a.size - 1, a.size);
                if resp
                    .headers()
                    .get(CONTENT_RANGE)
                    .and_then(|v| v.to_str().ok())
                    != Some(expected.as_str())
                {
                    return Err(Failure::Network("Неверный диапазон ответа".into()));
                }
            }
            StatusCode::RANGE_NOT_SATISFIABLE if n > 0 => {
                fs::remove_file(part)?;
                return Err(Failure::Network("Сервер отклонил диапазон".into()));
            }
            status => return Err(Failure::Network(status.to_string())),
        }
        if resp.content_length().is_some_and(|len| len != a.size - n) {
            return Err(Failure::Network("Размер ответа изменился".into()));
        }
        let mut file = OpenOptions::new()
            .create(true)
            .write(true)
            .truncate(n == 0)
            .append(n > 0)
            .open(part)?;
        let mut buf = vec![0u8; 128 * 1024];
        let mut then = Instant::now();
        let mut start = n;
        loop {
            check(stop)?;
            let len = resp
                .read(&mut buf)
                .map_err(|e| Failure::Network(e.to_string()))?;
            if len == 0 {
                break;
            }
            if n + len as u64 > a.size {
                return Err(Failure::Network("Превышен размер файла".into()));
            }
            file.write_all(&buf[..len])?;
            n += len as u64;
            if then.elapsed() >= Duration::from_millis(250) {
                notify(
                    n,
                    ((n - start) as f64 / then.elapsed().as_secs_f64()) as u64,
                    "Скачивание",
                );
                start = n;
                then = Instant::now();
            }
        }
        file.sync_all()?;
        if n != a.size {
            return Err(Failure::Network("Обрыв соединения".into()));
        }
    }
    check(stop)?;
    notify(n, 0, "Проверка SHA-256");
    if hash(part)? != a.digest {
        fs::remove_file(part)?;
        return Err(Failure::Integrity);
    }
    check(stop)
}

pub fn install(
    client: &Client,
    a: &Asset,
    target: &Path,
    stop: &AtomicBool,
    mut notify: impl FnMut(u64, u64, &str),
) -> Result<(), String> {
    let part = target.with_extension(format!("{}.part", &a.digest[7..]));
    fs::create_dir_all(target.parent().unwrap())
        .map_err(|e| format!("Проверьте доступ к папке. {e}"))?;
    for attempt in 0..5 {
        let error = match transfer(client, a, &part, stop, &mut notify) {
            Ok(()) => {
                return fs::rename(&part, target)
                    .map_err(|e| format!("Закройте игру и повторите установку. {e}"));
            }
            Err(Failure::Pause) => return Err("Пауза".into()),
            Err(Failure::File(e)) => {
                return Err(format!("Проверьте свободное место и права на папку. {e}"));
            }
            Err(Failure::Network(e)) => format!("Ошибка сети. {e}"),
            Err(Failure::Integrity) => {
                "Контрольная сумма не совпала. Нужна повторная загрузка.".into()
            }
        };
        if attempt == 4 {
            return Err(error);
        }
        let seconds = 1 << attempt;
        notify(
            part.metadata().map_or(0, |m| m.len()),
            0,
            &format!("Повтор через {seconds} с · {}/4", attempt + 1),
        );
        for _ in 0..seconds * 10 {
            if stop.load(Ordering::Relaxed) {
                return Err("Пауза".into());
            }
            thread::sleep(Duration::from_millis(100));
        }
    }
    unreachable!()
}
