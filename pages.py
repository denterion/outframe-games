"""Build the studio, catalog, game and release pages from the same catalog."""
from html import escape
from pathlib import Path
from string import Template

LAYOUT = Template(Path("layout.html").read_text(encoding="utf-8"))
MENU = {"index": "Студия", "games": "Игры", "releases": "Релизы"}
REPO = "https://github.com/denterion/outframe-games"


def page(site, slug, title, body, description, image="banner.jpg"):
    nav = []
    for key, label in MENU.items():
        current = ' aria-current="page"' if slug == key else ""
        nav.append(f'<a href="{key}.html"{current}>{label}</a>')
    html = LAYOUT.substitute(title=escape(title), body=body, nav="".join(nav),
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
        links.append(f'<a class="action" href="{escape(file["url"])}">{icon("download")}{label}</a>')
    return '<div class="downloads">' + "".join(links) + "</div>"


def trailer(game):
    if "video" not in game["files"]:
        return ""
    return f'<button class="watch" data-video="{game["files"]["video"]["url"]}">{icon("play")}Трейлер</button>'


def cover(game):
    return f'class="{game["slug"]}" style="--art:url({game["image"]})"'


def card(game):
    return f"""<article {cover(game)}>
    <div><span class="genre">{game['genre']}</span>
    <h2>{game['name']}</h2><strong>{game['subtitle']}</strong>
    <p>{game['description']}</p><a class="action" href="{game['slug']}.html">Об игре и загрузка →</a></div>
    </article>"""


def game_page(g):
    paragraphs = "".join(f"<p>{text}</p>" for text in g["story"])
    controls = "".join(f"<div><dt><kbd>{keys}</kbd></dt><dd>{description}</dd></div>"
                       for keys, description in g["controls"])
    shots = "".join(f'<button><img src="{src}" alt="{escape(alt)}"></button>'
                    for src, alt in g.get("screenshots", []))
    gallery = f'<section id="shots"><h2>Кадры из игры</h2><div id="previews">{shots}</div></section>' if shots else ""
    return f"""<div {cover(g)}>
    <section class="hero"><div>
    <a class="back" href="games.html">← Все игры</a>
    <h1>{g['name']}</h1><strong>{g['subtitle']}</strong>
    <p>{g['description']}</p>
    <div class="actions"><a href="#download" class="action">{icon('download')}Скачать бесплатно</a>{trailer(g)}</div>
    </div></section>
    <div class="reading">
    <section><span class="genre">Сюжет</span><h2>{g['storyTitle']}</h2>{paragraphs}</section>
    <section><h2>Как играть</h2><p>{g['guide']}</p><dl>{controls}</dl></section>
    </div>{gallery}
    <section id="download"><div><h2>Скачать игру</h2><p>Windows x64 · {g['version']} · Бесплатно</p>
    <p>Запусти EXE или распакуй ZIP и открой игру из папки.</p></div>
    <div>{downloads(g)}<a class="detail" href="{g['release']}">Релиз на GitHub ↗</a></div></section>
    </div>"""


def release(g):
    return f"""<article><a href="{g['slug']}.html"><img src="{g['image']}" alt="{g['name']}"></a>
    <div><span class="genre">Windows x64 · {g['version']}</span>
    <h2><a href="{g['slug']}.html">{g['name']}</a></h2>
    <p>{g['subtitle']}</p><a class="detail" href="{g['release']}">Релиз на GitHub ↗</a></div>
    {downloads(g)}</article>"""


def render(site, games):
    home = Path("studio.html").read_text(encoding="utf-8")
    page(site, "index", "OUTFRAME Games — независимая игровая студия", home,
         "Делаем бесплатные игры для Windows. Узнай о студии и познакомься с Pulse Shift и Arthas через миры.")
    cards = "".join(map(card, games))
    page(site, "games", "Игры · OUTFRAME Games",
         f'<h1 class="page-title">Наши игры</h1><div id="games">{cards}</div>',
         "Сюжет, управление, трейлеры и загрузка игр для Windows.")
    rows = "".join(map(release, games))
    page(site, "releases", "Релизы · OUTFRAME Games",
         f'<h1 class="page-title">Свежие релизы</h1><div id="releases">{rows}'
         f'<a class="detail" href="{REPO}/releases">Архив всех версий на GitHub ↗</a></div>',
         "Последние версии игр OUTFRAME Games в EXE и ZIP.")
    for game in games:
        page(site, game["slug"], game["name"] + " · OUTFRAME Games", game_page(game),
             game["description"], game["image"])
