# OUTFRAME Games

[Сайт](https://denterion.github.io/outframe-games/) · [Новый релиз](https://github.com/denterion/outframe-games/releases/new) · [Состояние публикации](https://github.com/denterion/outframe-games/actions/workflows/pages.yml)

## Как загрузить сборку или трейлер

1. Войди в GitHub с правом записи в репозиторий. Открой «Новый релиз», создай уникальный тег, например `games-v2`, выбери main и укажи заголовок.
2. Создай отдельный релиз для каждой игры. Перетащи нужные файлы в область вложений. Имена начинаются с идентификатора игры. После него можно добавить подчёркивание и версию. Не добавляй два файла одного формата для одной игры в один релиз.

| Игра | Windows | Архив | Видео |
| --- | --- | --- | --- |
| Arthas через миры | Arthas_Chapter_I.exe | Arthas_Chapter_I_Windows.zip | Arthas_Chapter_I.mp4 |
| Pulse Shift | PulseShift.exe | PulseShift.zip | PulseShift.mp4 |

3. Нажми Publish release без отметки Pre-release. Сборка сайта автоматически берёт последний опубликованный файл каждого типа. Можно добавить только видео (MP4 H.264/AAC или WebM). При обновлении игры загружай EXE и ZIP вместе, иначе второй формат останется старым.
4. Дождись успешного завершения Check game release и Publish games в Actions. После изменения вложений существующего релиза запусти Run workflow вручную, если сборка не стартовала.

Для новой игры сначала опубликуй файлы с новым идентификатором, затем добавь обложку в site и объект в site/games.json по образцу. Поле slug задаёт имя страницы без расширения. Для каждой игры заполни version, storyTitle, story, guide и controls. При выходе сборки обнови version. Порядок объектов задаёт порядок игр. Обнови ссылки на скачивание и размеры в README при смене сборки. Используй латиницу без пробелов для id, уникальные префиксы и проверенный текст без HTML. Видеофайлы копируются на Pages, сборки скачиваются напрямую из Releases. Учитывай общий размер сайта при добавлении видео.

## Локальная проверка

Из корня репозитория в PowerShell с Python 3 и GitHub CLI:

```powershell
gh api --paginate --slurp repos/denterion/outframe-games/releases > releases.json
python build.py
python -m http.server 8248 --bind 127.0.0.1 --directory site
```

Открой http://127.0.0.1:8248/. Сборка скачивает видео и создаёт страницы из layout.html, studio.html и каталога. Для повторной публикации после правок старого тега запусти Publish games вручную из main. Сгенерированные файлы исключены из Git.

Шрифт Golos Text распространяется по SIL OFL (site/GolosText-OFL.txt). Уведомления движка доступны в site/Godot-LICENSE.txt.
