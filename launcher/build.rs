use std::{env, fs, path::PathBuf, process::Command};

fn main() {
    let dir = PathBuf::from(env::var("OUT_DIR").unwrap());
    let mut arms = String::from("fn asset(path:&str)->Option<&'static [u8]>{match path {");
    for folder in [
        "ui",
        "../site",
        "../site/vendor",
        "../site/pulse",
        "../site/arthas",
    ] {
        println!("cargo:rerun-if-changed={folder}");
        for entry in fs::read_dir(folder).unwrap() {
            let file = entry.unwrap().path();
            let name = file.file_name().unwrap().to_str().unwrap();
            if !file.is_file() {
                continue;
            }
            if folder == "../site"
                && !matches!(
                    name,
                    "games.json"
                        | "models.js"
                        | "pulse.png"
                        | "arthas.png"
                        | "mark.svg"
                        | "Unbounded.ttf"
                        | "GolosText-Regular.ttf"
                        | "GolosText-OFL.txt"
                        | "Unbounded-OFL.txt"
                        | "Godot-LICENSE.txt"
                        | "pulse-cover.jpg"
                )
            {
                continue;
            }
            if folder == "../site/arthas" && !name.ends_with(".png") {
                continue;
            }
            if name == "index.html"
                || folder != "ui"
                || name.ends_with(".css")
                || name.ends_with(".js")
            {
                let key = file
                    .strip_prefix("ui")
                    .or_else(|_| file.strip_prefix("../site"))
                    .unwrap()
                    .to_str()
                    .unwrap()
                    .replace('\\', "/");
                arms.push_str(&format!(
                    "{key:?}=>Some(include_bytes!({:?})),",
                    file.canonicalize().unwrap()
                ));
            }
        }
    }
    arms.push_str("_=>None}}");
    fs::write(dir.join("assets.rs"), arms).unwrap();
    let icon = PathBuf::from("mark.ico");
    println!("cargo:rerun-if-changed=mark.ico");
    let rc = dir.join("icon.rc");
    fs::write(&rc, format!("1 ICON {:?}\n", icon.canonicalize().unwrap())).unwrap();
    let obj = dir.join("icon.o");
    assert!(
        Command::new("windres")
            .arg(rc)
            .arg(&obj)
            .status()
            .unwrap()
            .success()
    );
    println!("cargo:rustc-link-arg={}", obj.display());
}
