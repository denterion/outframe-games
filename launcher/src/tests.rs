use super::*;
use download::Asset;
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;

fn fixture() -> (PathBuf, Asset) {
    let dir = env::temp_dir().join(format!(
        "outframe-test-{}-{:?}",
        std::process::id(),
        std::thread::current().id()
    ));
    fs::create_dir_all(&dir).unwrap();
    let target = dir.join("PulseShift.exe");
    fs::write(&target, b"previous").unwrap();
    fs::write(dir.join("expected"), b"abcdefgh").unwrap();
    let digest = download::hash(&dir.join("expected")).unwrap();
    (
        target,
        Asset {
            url: String::new(),
            digest,
            size: 8,
            name: "PulseShift.exe".into(),
        },
    )
}
fn server(
    asset: &mut Asset,
    replies: Vec<(&'static str, &'static str)>,
) -> std::thread::JoinHandle<()> {
    let server = TcpListener::bind("127.0.0.1:0").unwrap();
    asset.url = format!("http://{}/file", server.local_addr().unwrap());
    thread::spawn(move || {
        for (range, reply) in replies {
            let (mut socket, _) = server.accept().unwrap();
            let headers = BufReader::new(&socket)
                .lines()
                .map_while(Result::ok)
                .take_while(|line| !line.is_empty())
                .collect::<Vec<_>>()
                .join("\n")
                .to_lowercase();
            assert_eq!(
                headers
                    .lines()
                    .find(|line| line.starts_with("range:"))
                    .unwrap_or(""),
                range
            );
            socket.write_all(reply.as_bytes()).unwrap();
        }
    })
}
const FULL: &str = "HTTP/1.1 200 OK\r\nContent-Length: 8\r\nConnection: close\r\n\r\nabcdefgh";
const PART: &str = "HTTP/1.1 206 Partial Content\r\nContent-Length: 5\r\nContent-Range: bytes 3-7/8\r\nConnection: close\r\n\r\ndefgh";
fn client() -> reqwest::blocking::Client {
    reqwest::blocking::Client::builder()
        .no_proxy()
        .timeout(Duration::from_secs(3))
        .build()
        .unwrap()
}
#[test]
fn retry_after_disconnect() {
    let (path, mut a) = fixture();
    let t = server(
        &mut a,
        vec![
            (
                "",
                "HTTP/1.1 200 OK\r\nContent-Length: 8\r\nConnection: close\r\n\r\nabc",
            ),
            ("range: bytes=3-", PART),
        ],
    );
    download::install(&client(), &a, &path, &AtomicBool::new(false), |_, _, _| {}).unwrap();
    t.join().unwrap();
    assert_eq!(fs::read(path).unwrap(), b"abcdefgh");
}
#[test]
fn restart_and_range_ignored() {
    let (path, mut a) = fixture();
    let part = path.with_extension(format!("{}.part", &a.digest[7..]));
    fs::write(part, b"abc").unwrap();
    let t = server(&mut a, vec![("range: bytes=3-", FULL)]);
    download::install(&client(), &a, &path, &AtomicBool::new(false), |_, _, _| {}).unwrap();
    t.join().unwrap();
    assert_eq!(fs::read(path).unwrap(), b"abcdefgh");
}
#[test]
fn reject_corrupt_then_resume() {
    let (path, mut a) = fixture();
    let part = path.with_extension(format!("{}.part", &a.digest[7..]));
    fs::write(&part, b"bad-data").unwrap();
    let stop = AtomicBool::new(false);
    assert!(
        download::install(&client(), &a, &path, &stop, |_, _, s| {
            if s.starts_with("Повтор") {
                stop.store(true, Ordering::Relaxed)
            }
        })
        .is_err()
    );
    assert_eq!(fs::read(&path).unwrap(), b"previous");
    assert!(!part.exists());
    fs::write(&part, b"abc").unwrap();
    let t = server(&mut a, vec![("range: bytes=3-", PART)]);
    download::install(&client(), &a, &path, &AtomicBool::new(false), |_, _, _| {}).unwrap();
    t.join().unwrap();
    assert_eq!(fs::read(path).unwrap(), b"abcdefgh");
}
#[test]
fn migration() {
    let (path, _) = fixture();
    let home = path.parent().unwrap().join("migration");
    let game = home.join("Games/PulseShift");
    fs::create_dir_all(&game).unwrap();
    fs::write(game.join("PulseShift.exe"), "existing").unwrap();
    fs::write(
        game.join("activity.json"),
        r#"{"favorite":true,"last":638900000000000000,"seconds":42}"#,
    )
    .unwrap();
    let mut lib = Library::load(home.clone()).unwrap();
    let chosen = home.join("Другая папка");
    lib.choose(chosen.clone()).unwrap();
    let lib = Library::load(home).unwrap();
    let g = &lib.games["PulseShift"];
    assert_eq!(g.exe, game.join("PulseShift.exe"));
    assert!(g.activity.favorite && g.activity.seconds == 42 && g.activity.last < 2000000000);
    assert!(lib.games["Arthas_Chapter_I"].exe.starts_with(chosen));
}
