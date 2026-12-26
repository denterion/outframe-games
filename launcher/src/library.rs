use super::download::{self, Asset};
use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    collections::BTreeMap,
    fs, io,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

#[derive(Serialize, Deserialize, Clone)]
pub struct Build {
    pub asset: Asset,
    pub title: String,
    pub notes: String,
    pub date: String,
    pub tag: String,
}
pub type Builds = BTreeMap<String, Build>;
#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Activity {
    pub favorite: bool,
    pub seconds: u64,
    pub last: u64,
}
pub fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}
fn read<T: serde::de::DeserializeOwned + Default>(path: &Path) -> io::Result<T> {
    match fs::read(path) {
        Ok(bytes) => Ok(serde_json::from_slice(&bytes)?),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(T::default()),
        Err(e) => Err(e),
    }
}
pub fn save(path: &Path, data: &impl Serialize) -> io::Result<()> {
    fs::create_dir_all(path.parent().unwrap())?;
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, serde_json::to_vec(data)?)?;
    fs::rename(tmp, path)
}

pub struct Game {
    pub info: Value,
    pub exe: PathBuf,
    pub activity: Activity,
    pub hash: Option<String>,
    pub playing: bool,
    pub profile: PathBuf,
}
pub struct Library {
    pub home: PathBuf,
    pub root: PathBuf,
    pub games: BTreeMap<String, Game>,
    pub builds: Builds,
}
impl Library {
    pub fn load(home: PathBuf) -> io::Result<Self> {
        let mut root: PathBuf = read(&home.join("library.json"))?;
        let original = home.join("Games");
        if !root.is_absolute() {
            root = original.clone();
        }
        let mut games = BTreeMap::new();
        let data: Vec<Value> = serde_json::from_slice(super::asset("games.json").unwrap())?;
        for info in data {
            let id = info["id"].as_str().unwrap().to_owned();
            let profile = original.join(&id).join("activity.json");
            let mut activity: Activity = read(&profile)?;
            if activity.last > 621355968000000000 {
                activity.last = activity.last / 10000000 - 62135596800;
            }
            let stored: PathBuf = read(&profile.with_file_name("location.json"))?;
            let relative = PathBuf::from(&id).join(format!("{id}.exe"));
            let exe = if stored.is_absolute() {
                stored.join(&relative)
            } else if original.join(&relative).exists() {
                original.join(&relative)
            } else {
                root.join(&relative)
            };
            games.insert(
                id,
                Game {
                    info,
                    exe,
                    activity,
                    hash: None,
                    playing: false,
                    profile,
                },
            );
        }
        let mut builds: Builds = read(&home.join("builds.json")).unwrap_or_default();
        builds.retain(|id, b| games.contains_key(id) && b.asset.valid(id));
        Ok(Self {
            home,
            root,
            games,
            builds,
        })
    }
    pub fn choose(&mut self, root: PathBuf) -> io::Result<()> {
        if !root.is_absolute() {
            return Err(io::Error::other("Нужен полный путь к папке"));
        }
        save(&self.home.join("library.json"), &root)?;
        self.root = root;
        for (id, g) in &mut self.games {
            let has_partial = self.builds.get(id).is_some_and(|b| {
                g.exe
                    .with_extension(format!("{}.part", &b.asset.digest[7..]))
                    .metadata()
                    .is_ok_and(|m| m.len() > 0)
            });
            if !g.exe.is_file() && !has_partial {
                save(&g.profile.with_file_name("location.json"), &self.root)?;
                g.exe = self.root.join(id).join(format!("{id}.exe"));
                g.hash = None;
            }
        }
        Ok(())
    }
    pub fn state(&self) -> Value {
        let games=self.games.iter().map(|(id,g)|{
            let b=self.builds.get(id);
            let ready=g.exe.is_file();
            let pending=b.and_then(|b|g.exe.with_extension(format!("{}.part",&b.asset.digest[7..])).metadata().ok()).map_or(0,|m|m.len());
            json!({"info":g.info,"activity":g.activity,"ready":ready,"playing":g.playing,"build":b,"pending":pending,
            "folder":g.exe.parent(),"update":ready && g.hash.as_ref().zip(b).is_some_and(|(h,b)|*h!=b.asset.digest)})
        }).collect::<Vec<_>>();
        json!({"type":"state","games":games,"root":self.root})
    }
    pub fn scan(&self) -> Vec<(String, PathBuf)> {
        self.games
            .iter()
            .filter(|(_, g)| g.exe.is_file())
            .map(|(id, g)| (id.clone(), g.exe.clone()))
            .collect()
    }
}
pub fn scan(paths: Vec<(String, PathBuf)>) -> Vec<(String, PathBuf, io::Result<String>)> {
    paths
        .into_iter()
        .map(|(id, path)| {
            let h = download::hash(&path);
            (id, path, h)
        })
        .collect()
}
#[derive(Deserialize)]
struct Release {
    tag_name: String,
    name: Option<String>,
    body: Option<String>,
    published_at: String,
    draft: bool,
    prerelease: bool,
    assets: Vec<Value>,
}
fn github(client: &Client, ids: &[String]) -> Result<Builds, String> {
    let mut builds = Builds::new();
    for page in 1..=10 {
        let url = format!(
            "https://api.github.com/repos/denterion/outframe-games/releases?per_page=100&page={page}"
        );
        let mut data: Vec<Release> = client
            .get(url)
            .send()
            .and_then(|r| r.error_for_status())
            .and_then(|r| r.json())
            .map_err(|e| e.to_string())?;
        let count = data.len();
        data.sort_by(|a, b| b.published_at.cmp(&a.published_at));
        for r in data.into_iter().filter(|r| !r.draft && !r.prerelease) {
            for value in r.assets {
                if value["state"] != "uploaded" {
                    continue;
                }
                let Ok(asset) = serde_json::from_value::<Asset>(value) else {
                    continue;
                };
                for id in ids {
                    if !asset.valid(id) || builds.get(id).is_some_and(|b| b.date >= r.published_at)
                    {
                        continue;
                    }
                    builds.insert(
                        id.clone(),
                        Build {
                            asset: asset.clone(),
                            date: r.published_at.clone(),
                            title: r.name.clone().unwrap_or_else(|| r.tag_name.clone()),
                            notes: r.body.clone().unwrap_or_default(),
                            tag: r.tag_name.clone(),
                        },
                    );
                }
            }
        }
        if builds.len() == ids.len() {
            return Ok(builds);
        }
        if count < 100 {
            break;
        }
    }
    Err("Неполный каталог GitHub".into())
}
pub fn refresh(client: &Client, ids: &[String]) -> Result<Builds, String> {
    match github(client, ids) {
        Ok(data) => Ok(data),
        Err(first) => {
            let mut backup: Builds = client
                .get("https://denterion.github.io/outframe-games/builds.json")
                .send()
                .and_then(|r| r.error_for_status())
                .and_then(|r| r.json())
                .map_err(|e| format!("{first}. {e}"))?;
            backup.retain(|id, b| ids.contains(id) && b.asset.valid(id));
            if backup.len() == ids.len() {
                Ok(backup)
            } else {
                Err(first)
            }
        }
    }
}
