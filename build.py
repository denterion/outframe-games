"""Index the newest published asset of each kind per game."""
import json
import re
import shutil
import urllib.request
from pathlib import Path
from pages import render

site = Path("site")
games = json.loads((site / "games.json").read_text(encoding="utf-8"))
pages = json.loads(Path("releases.json").read_text(encoding="utf-8-sig"))
releases = sorted((r for page in pages for r in page if not r["draft"] and not r["prerelease"]),
                  key=lambda r: r["published_at"], reverse=True)
builds = {}
for game in games:
    key = game["id"]
    assert re.fullmatch(r"[a-zA-Z0-9_-]+", key)
    files = game["files"] = {}
    for release in releases:
        for asset in release["assets"]:
            match = re.fullmatch(re.escape(key) + r"(?:_[\w.-]+)?\.(exe|zip|mp4|webm)",
                                 asset["name"], re.I)
            if not match or asset["state"] != "uploaded":
                continue
            ext = match[1].lower()
            kind = "video" if ext in ("mp4", "webm") else ext
            if kind in files:
                continue
            # Keep EXE and ZIP on one version. A trailer can have its own release.
            if kind != "video" and "release" in game and game["release"] != release["html_url"]:
                continue
            url = asset["browser_download_url"]
            if kind == "exe" and asset.get("digest"):
                builds[key] = {
                    "asset": {k: asset[k] for k in ("name", "size", "browser_download_url", "digest")},
                    "date": release["published_at"], "title": release.get("name") or release["tag_name"],
                    "notes": release.get("body") or "", "tag": release["tag_name"],
                }
            if kind != "video" and "release" not in game:
                game["release"] = release["html_url"]
                version = re.fullmatch(re.escape(game["slug"]) + r"-v(\d+(?:\.\d+){1,3})",
                                       release["tag_name"])
                if version:
                    game["version"] = version[1]
                    notes = (release.get("body") or "").strip()
                    if notes and not notes.startswith("!["):
                        game["changes"] = notes
            if kind == "video":
                filename = f"{key}.{ext}"
                with urllib.request.urlopen(url, timeout=120) as src, (site / filename).open("wb") as out:
                    shutil.copyfileobj(src, out)
                if (site / filename).stat().st_size != asset["size"]:
                    raise ValueError(f"Incomplete trailer for {key}")
                url = filename
            files[kind] = {"url": url, "size": asset["size"]}
    if not files.keys() & {"exe", "zip"}:
        raise ValueError(f"No EXE or ZIP for {key}")
(site / "catalog.json").write_text(json.dumps(games, ensure_ascii=False), encoding="utf-8")
(site / "builds.json").write_text(json.dumps(builds, ensure_ascii=False), encoding="utf-8")
launcher = next((asset for r in releases if re.fullmatch(r"launcher-v\d+\.\d+\.\d+", r["tag_name"])
                 for asset in r["assets"] if asset["name"] in ("OUTFRAME-Setup.exe", "OUTFRAME.exe")
                 and asset["state"] == "uploaded" and asset["size"] > 0), None)
render(site, games, launcher)
