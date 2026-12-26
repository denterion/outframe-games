#![windows_subsystem = "windows"]
mod download;
mod library;
use library::{Builds, Library, save};
use serde_json::{Value, json};
use std::{
    env, fs, io,
    path::PathBuf,
    process::Command,
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::Duration,
};
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy},
    platform::windows::IconExtWindows,
    window::{Icon, Theme, WindowBuilder},
};
use wry::{WebContext, WebView, WebViewBuilder};
include!(concat!(env!("OUT_DIR"), "/assets.rs"));

enum Msg {
    Input(Value),
    Report(Value),
    Catalog(Result<Builds, String>),
    Hashes(Vec<(String, PathBuf, io::Result<String>)>),
    Installed(String, Result<String, String>),
    Played(String, u64, bool),
    Folder(Option<PathBuf>),
}
fn emit(web: &WebView, v: Value) {
    let _ = web.evaluate_script(&format!("window.receive({v})"));
}
fn error(web: &WebView, e: impl ToString) {
    emit(web, json!({"type":"error","message":e.to_string()}));
}
struct App {
    lib: Library,
    client: reqwest::blocking::Client,
    proxy: EventLoopProxy<Msg>,
    task: Option<(String, Arc<AtomicBool>)>,
    refreshing: bool,
}
impl App {
    fn handle(&mut self, msg: Msg, web: &WebView) -> Result<(), Box<dyn std::error::Error>> {
        let proxy = self.proxy.clone();
        let client = self.client.clone();
        match msg {
            Msg::Report(v) => {
                emit(web, v);
                return Ok(());
            }
            Msg::Hashes(rows) => {
                for (id, path, result) in rows {
                    if let Some(g) = self.lib.games.get_mut(&id)
                        && g.exe == path
                        && self.task.as_ref().is_none_or(|(busy, _)| *busy != id)
                    {
                        match result {
                            Ok(h) => g.hash = Some(h),
                            Err(e) => error(web, e),
                        }
                    }
                }
            }
            Msg::Catalog(result) => {
                self.refreshing = false;
                match result {
                    Ok(mut builds) => {
                        for (id, old) in &self.lib.builds {
                            if builds.get(id).is_some_and(|new| new.date < old.date) {
                                builds.insert(id.clone(), old.clone());
                            }
                        }
                        self.lib.builds = builds;
                        emit(web, json!({"type":"online"}));
                        if let Err(e) = save(&self.lib.home.join("builds.json"), &self.lib.builds) {
                            error(web, e);
                        }
                    }
                    Err(e) => emit(web, json!({"type":"offline","message":e})),
                }
            }
            Msg::Folder(Some(path)) => {
                if self.task.is_none() {
                    self.lib.choose(path)?;
                    let paths = self.lib.scan();
                    thread::spawn(move || {
                        let _ = proxy.send_event(Msg::Hashes(library::scan(paths)));
                    });
                }
            }
            Msg::Folder(None) => return Ok(()),
            Msg::Played(id, seconds, done) => {
                let game = self.lib.games.get_mut(&id).unwrap();
                game.activity.seconds += seconds;
                game.playing = !done;
                save(&game.profile, &game.activity)?;
                if !done {
                    return Ok(());
                }
            }
            Msg::Installed(id, result) => {
                self.task = None;
                let g = self.lib.games.get_mut(&id).unwrap();
                let notice = match result {
                    Ok(hash) => {
                        g.hash = Some(hash);
                        "Игра установлена".into()
                    }
                    Err(e) => e,
                };
                emit(web, json!({"type":"finished","id":id,"message":notice}));
            }
            Msg::Input(v) => {
                let cmd = v["action"].as_str().unwrap_or("");
                let id = v["id"].as_str().unwrap_or("").to_string();
                match cmd {
                    "init" | "refresh" => {
                        if let Some((id, _)) = &self.task {
                            let mut state = self.lib.state();
                            state["active"] = json!(id);
                            emit(web, state);
                            return Ok(());
                        }
                        if self.refreshing {
                            emit(web, self.lib.state());
                            return Ok(());
                        }
                        self.refreshing = true;
                        emit(web, json!({"type":"refreshing"}));
                        let paths = self.lib.scan();
                        let other = proxy.clone();
                        thread::spawn(move || {
                            let _ = other.send_event(Msg::Hashes(library::scan(paths)));
                        });
                        let ids = self.lib.games.keys().cloned().collect::<Vec<_>>();
                        thread::spawn(move || {
                            let _ = proxy.send_event(Msg::Catalog(library::refresh(&client, &ids)));
                        });
                    }
                    "choose" if self.task.is_none() => {
                        let root = self.lib.root.clone();
                        thread::spawn(move || {
                            let picked = rfd::FileDialog::new()
                                .set_title("Папка для новых игр OUTFRAME")
                                .set_directory(root)
                                .pick_folder();
                            let _ = proxy.send_event(Msg::Folder(picked));
                        });
                        return Ok(());
                    }
                    "pause" => {
                        if let Some((_, stop)) = &self.task {
                            stop.store(true, Ordering::Relaxed);
                        }
                        return Ok(());
                    }
                    _ => {
                        let Some(g) = self.lib.games.get_mut(&id) else {
                            return Ok(());
                        };
                        match cmd {
                            "favorite" => {
                                g.activity.favorite = !g.activity.favorite;
                                save(&g.profile, &g.activity)?;
                            }
                            "play"
                                if !g.playing
                                    && !self
                                        .task
                                        .as_ref()
                                        .is_some_and(|(active, _)| *active == id) =>
                            {
                                let mut child = Command::new(&g.exe)
                                    .current_dir(g.exe.parent().unwrap())
                                    .spawn()?;
                                g.playing = true;
                                g.activity.last = library::now();
                                let start = g.activity.last;
                                thread::spawn(move || {
                                    let mut last = start;
                                    loop {
                                        thread::sleep(Duration::from_secs(1));
                                        let done = !matches!(child.try_wait(), Ok(None));
                                        let now = library::now();
                                        if done || now >= last + 15 {
                                            if proxy
                                                .send_event(Msg::Played(
                                                    id.clone(),
                                                    now.saturating_sub(last),
                                                    done,
                                                ))
                                                .is_err()
                                                || done
                                            {
                                                break;
                                            }
                                            last = now;
                                        }
                                    }
                                });
                                save(&g.profile, &g.activity)?;
                            }
                            "folder" | "trailer" => {
                                let mut explorer = Command::new(
                                    PathBuf::from(env::var_os("SystemRoot").unwrap())
                                        .join("explorer.exe"),
                                );
                                if cmd == "folder" {
                                    explorer.arg(g.exe.parent().unwrap());
                                } else {
                                    explorer.arg(format!("https://denterion.github.io/outframe-games/{}.html#trailer",g.info["slug"].as_str().unwrap()));
                                }
                                explorer.spawn()?;
                                return Ok(());
                            }
                            "install" if !g.playing && self.task.is_none() => {
                                let build =
                                    self.lib.builds.get(&id).ok_or("Сначала обновите каталог")?;
                                let a = build.asset.clone();
                                let target = g.exe.clone();
                                fs::create_dir_all(target.parent().unwrap())?;
                                let partial =
                                    target.with_extension(format!("{}.part", &a.digest[7..]));
                                fs::OpenOptions::new()
                                    .create(true)
                                    .append(true)
                                    .open(partial)?;
                                save(
                                    &g.profile.with_file_name("location.json"),
                                    &target.parent().unwrap().parent().unwrap(),
                                )?;
                                let stop = Arc::new(AtomicBool::new(false));
                                self.task = Some((id.clone(), stop.clone()));
                                thread::spawn(move || {
                                    let result=download::install(&client,&a,&target,&stop,|n,speed,status|{
                                        let _=proxy.send_event(Msg::Report(json!({"type":"progress","id":id,"bytes":n,"total":a.size,"speed":speed,"status":status})));
                                    }).map(|_|a.digest);
                                    let _ = proxy.send_event(Msg::Installed(id, result));
                                });
                            }
                            _ => return Ok(()),
                        }
                    }
                }
            }
        }
        let mut state = self.lib.state();
        state["active"] = json!(self.task.as_ref().map(|(id, _)| id));
        emit(web, state);
        Ok(())
    }
}
fn run() -> Result<(), Box<dyn std::error::Error>> {
    let home = PathBuf::from(env::var_os("LOCALAPPDATA").ok_or("Не найдена папка профиля")?)
        .join("OUTFRAME");
    fs::create_dir_all(&home)?;
    let lock = fs::OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(false)
        .open(home.join("launcher.lock"))?;
    lock.try_lock()
        .map_err(|_| "Лаунчер уже открыт. Переключитесь на его окно.")?;
    let lib = Library::load(home.clone())?;
    let client = reqwest::blocking::Client::builder()
        .user_agent("OUTFRAME/2.0")
        .https_only(true)
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(25))
        .build()?;
    let events = EventLoopBuilder::<Msg>::with_user_event().build();
    let mut app = App {
        lib,
        client,
        proxy: events.create_proxy(),
        task: None,
        refreshing: false,
    };
    let window = WindowBuilder::new()
        .with_title("OUTFRAME Games")
        .with_theme(Some(Theme::Dark))
        .with_window_icon(Icon::from_resource(1, None).ok())
        .with_inner_size(LogicalSize::new(1250., 810.))
        .with_min_inner_size(LogicalSize::new(760., 500.))
        .build(&events)?;
    let mut context = WebContext::new(Some(home.join("WebView")));
    let proxy = events.create_proxy();
    let web=WebViewBuilder::new_with_web_context(&mut context)
        .with_background_color((10,10,20,255))
        .with_custom_protocol("outframe".into(),|_,req|{
            let path=req.uri().path().trim_start_matches('/');
            let bytes=asset(path);
            let mime=match path.rsplit('.').next().unwrap_or(""){
                "js"=>"text/javascript","css"=>"text/css","html"=>"text/html; charset=utf-8",
                "svg"=>"image/svg+xml","jpg"=>"image/jpeg","png"=>"image/png","ttf"=>"font/ttf",_=>"text/plain"
            };
            wry::http::Response::builder().status(if bytes.is_some(){200}else{404}).header("Content-Type",mime)
                .header("Content-Security-Policy","default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-src 'none'")
                .body(std::borrow::Cow::Borrowed(bytes.unwrap_or_default())).unwrap()
        })
        .with_navigation_handler(|s|s=="http://outframe.localhost/index.html"||s=="outframe://localhost/index.html")
        .with_new_window_req_handler(|_,_|wry::NewWindowResponse::Deny)
        .with_ipc_handler(move|req|{
            if req.uri().host()==Some("outframe.localhost") && let Ok(v)=serde_json::from_str(req.body()){
                let _=proxy.send_event(Msg::Input(v));
            }
        })
        .with_url("outframe://localhost/index.html").build(&window)?;
    events.run(move |e, _, flow| {
        *flow = ControlFlow::Wait;
        let _keep = (&window, &lock, &context);
        match e {
            Event::UserEvent(msg) => {
                if let Err(e) = app.handle(msg, &web) {
                    error(&web, e);
                }
            }
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => *flow = ControlFlow::Exit,
            _ => (),
        }
    })
}
fn main() {
    if let Err(e) = run() {
        rfd::MessageDialog::new()
            .set_title("OUTFRAME")
            .set_description(e.to_string())
            .set_level(rfd::MessageLevel::Error)
            .show();
    }
}

#[cfg(test)]
mod tests;
