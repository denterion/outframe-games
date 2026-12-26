"""Build the studio, catalog, game and release pages from the same catalog."""
from html import escape
from pathlib import Path
from string import Template

LAYOUT = Template(Path("layout.html").read_text(encoding="utf-8"))
MARK = Path("site/mark.svg").read_text(encoding="utf-8").replace("<svg ", '<svg aria-hidden="true" ')
MENU = {"index": "Студия", "games": "Игры", "releases": "Релизы"}
REPO = "https://github.com/denterion/outframe-games"


def page(site, slug, title, body, description, image="banner.jpg"):
    nav = []
    for key, label in MENU.items():
        current = ' aria-current="page"' if slug == key else ""
        if slug not in MENU and key == "games":
            current = ' aria-current="true"'
        nav.append(f'<a href="{key}.html"{current}>{label}</a>')
    nav.append('<a href="index.html#launcher">Лаунчер</a>')
    html = LAYOUT.substitute(mark=MARK, title=escape(title), body=body, nav="".join(nav),
                             description=escape(description), image=image)
    (site / f"{slug}.html").write_text(html, encoding="utf-8")


def icon(name):
    return f'<svg aria-hidden="true"><use href="#{name}"/></svg>'


def downloads(game):
    links = []
    for ext in ("exe", "zip"):
        if ext not in game["files"]:
            continue
        file = game["files"][ext]
        label = f'{ext.upper()} · {round(file["size"] / 1e6)} МБ'
        links.append(f'<a class="action" href="{escape(file["url"])}" download>{icon("download")}{label}</a>')
    return '<div class="downloads">' + "".join(links) + "</div>"


def trailer(game):
    if "video" not in game["files"]:
        return ""
    return f'<button class="watch" data-video="{game["files"]["video"]["url"]}">{icon("play")}Трейлер</button>'


def cover(game):
    return f'class="{game["slug"]}" style="--art:url({game["image"]})"'


def model(game):
    return f'<div class="model" data-scene="{game["slug"]}" aria-hidden="true"></div>'


def card(game):
    return f"""<a {cover(game)} href="{game['slug']}.html" aria-label="Открыть игру {game['name']}">
    <span class="genre">{game['genre']}</span>{model(game)}
    <div class="card-copy"><h2>{game['name']}</h2><strong>{game['subtitle']}</strong>
    <p>{game['description']}</p><div class="card-end"><span>{icon('win')} Windows x64 · Бесплатно</span>
    <span class="arrow" aria-hidden="true">↗</span></div></div></a>"""


def game_page(g):
    changes = ""
    if g.get("changes"):
        changes = f'<h2>Что нового в {escape(g["version"])}</h2><p class="changes">{escape(g["changes"])}</p>'
    ext = "exe" if "exe" in g["files"] else "zip"
    primary = g["files"][ext]
    instructions = "Запусти EXE." if ext == "exe" else "Распакуй ZIP и открой игру из папки."
    archive = ""
    if "exe" in g["files"] and "zip" in g["files"]:
        instructions = "Запусти EXE или распакуй ZIP и открой игру из папки."
        archive = f' · <a href="{escape(g["files"]["zip"]["url"])}" download>Скачать ZIP</a>'
    paragraphs = "".join(f"<p>{text}</p>" for text in g["story"])
    controls = "".join(f"<div><dt><kbd>{keys}</kbd></dt><dd>{description}</dd></div>"
                       for keys, description in g["controls"])
    shots = "".join(f'<button><img loading="lazy" decoding="async" src="{src}" alt="{escape(alt)}"></button>'
                    for src, alt in g.get("screenshots", []))
    gallery = f'<section id="shots"><h2>Кадры из игры</h2><div id="previews">{shots}</div></section>' if shots else ""
    return f"""<div {cover(g)}>
    <section class="hero">{model(g)}<div class="hero-copy">
    <a class="back" href="games.html">← Все игры</a>
    <h1>{g['name']}</h1><strong>{g['subtitle']}</strong>
    <p>{g['description']}</p>
    <div class="actions"><a href="{escape(primary["url"])}" download class="action">{icon('download')}Скачать бесплатно</a>{trailer(g)}</div>
    <div class="file-info">Windows x64 · {ext.upper()} · {round(primary["size"]/1e6)} МБ{archive}</div>
    </div></section>
    <div class="reading">
    <section><span class="genre">Сюжет</span><h2>{g['storyTitle']}</h2>{paragraphs}{changes}</section>
    <section><h2>Как играть</h2><p>{g['guide']}</p><dl>{controls}</dl></section>
    </div>{gallery}
    <section id="download"><div><h2>Скачать игру</h2><p>Windows x64 · {g['version']} · Бесплатно</p>
    <p>{instructions}</p></div>
    <div>{downloads(g)}<a class="detail" href="{g['release']}">Релиз на GitHub ↗</a></div></section>
    </div>"""


def release(g):
    return f"""<article><img src="{g['image']}" alt="">
    <div><span class="genre">Windows x64 · {g['version']}</span>
    <h2><a href="{g['slug']}.html">{g['name']}</a></h2>
    <p>{g['subtitle']}</p><a class="detail" href="{g['release']}">Релиз на GitHub ↗</a></div>
    {downloads(g)}</article>"""


def render(site, games, launcher=None):
    home = Path("studio.html").read_text(encoding="utf-8")
    link = ""
    if launcher:
        url = escape(launcher["browser_download_url"])
        link = f'<a class="action" href="{url}" download>{icon("download")}Скачать лаунчер</a>'
    home = home.replace("$launcher", link).replace("$size", f'{launcher["size"]/1e6:.1f} МБ' if launcher else "")
    page(site, "index", "OUTFRAME Games — независимая игровая студия", home,
         "Делаем бесплатные игры для Windows. Узнай о студии и познакомься с Pulse Shift и Arthas через миры.")
    cards = "".join(map(card, games))
    page(site, "games", "Игры · OUTFRAME Games",
         f'<h1 class="page-title">Наши игры</h1><div id="games">{cards}</div>',
         "Сюжет, управление, трейлеры и загрузка игр для Windows.")
    rows = "".join(map(release, games))
    page(site, "releases", "Релизы · OUTFRAME Games",
         f'<h1 class="page-title">Свежие релизы</h1><div id="releases">{rows}{link} '
         f'<a class="detail" href="{REPO}/releases">Архив всех версий на GitHub ↗</a></div>',
         "Последние версии игр OUTFRAME Games в EXE и ZIP.")
    for game in games:
        page(site, game["slug"], game["name"] + " · OUTFRAME Games", game_page(game),
             game["description"], game["image"])
