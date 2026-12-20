"""Local author tool. GitHub CLI owns authentication and draft upload."""
import json
import re
import shutil
import subprocess
import tempfile
import tkinter as tk
import webbrowser
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tkinter import filedialog, messagebox, ttk

ROOT = Path(__file__).resolve().parents[1]
REPO = "denterion/outframe-games"
GAMES = json.loads((ROOT / "site/games.json").read_text(encoding="utf-8"))


def create_draft(game, version, notes, exe, archive):
    if not re.fullmatch(r"\d+(?:\.\d+){1,3}", version) or not notes:
        raise ValueError("Укажи числовую версию, например 1.2.0, и опиши изменения.")
    if not exe.is_file() or exe.suffix.lower() != ".exe" or not archive.is_file():
        raise ValueError("Выбери EXE и ZIP одной сборки.")
    with exe.open("rb") as stream:
        if stream.read(2) != b"MZ":
            raise ValueError("Проверь формат EXE.")
    with zipfile.ZipFile(archive) as z:
        if not any(f.filename.lower().endswith(".exe") for f in z.infolist()):
            raise ValueError("В архиве отсутствует EXE.")
    tag = f"{game['slug']}-v{version}"
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder)
        files = []
        for source, ext in [(exe, "exe"), (archive, "zip")]:
            target = path / f"{game['id']}.{ext}"
            shutil.copyfile(source, target)
            files.append(str(target))
        changes = path / "changes.txt"
        changes.write_text(notes, encoding="utf-8")
        result = subprocess.run(
            ["gh", "release", "create", tag, *files, "--repo", REPO, "--draft",
             "--target", "main", "--title", f"{game['name']} · {version}",
             "--notes-file", str(changes)], capture_output=True, encoding="utf-8", errors="replace")
        if result.returncode:
            raise RuntimeError(result.stderr + "\nПроверь черновики GitHub перед повторной загрузкой.")


def main():
    window = tk.Tk()
    window.title("OUTFRAME  /  Новое обновление")
    window.geometry("640x545")
    frame = ttk.Frame(window, padding=22)
    frame.pack(fill="both", expand=True)
    frame.columnconfigure(1, weight=1)
    frame.rowconfigure(5, weight=1)
    game = ttk.Combobox(frame, values=[g["name"] for g in GAMES], state="readonly")
    game.current(0)
    version = ttk.Entry(frame)
    exe, archive = tk.StringVar(), tk.StringVar()

    def choose(var, ext):
        file = filedialog.askopenfilename(filetypes=[(ext, "*." + ext)])
        if file:
            var.set(file)

    for index, (label, field) in enumerate([
        ("Игра", game), ("Версия", version),
        ("Сборка", ttk.Entry(frame, textvariable=exe, state="readonly")),
        ("Архив", ttk.Entry(frame, textvariable=archive, state="readonly"))]):
        ttk.Label(frame, text=label).grid(row=index, column=0, sticky="w", padx=(0, 14))
        field.grid(row=index, column=1, sticky="ew", pady=6)
    for row, var, ext in [(2, exe, "exe"), (3, archive, "zip")]:
        ttk.Button(frame, text="Выбрать " + ext.upper(),
                   command=lambda v=var, e=ext: choose(v, e)).grid(row=row, column=2, padx=(8, 0))
    game.bind("<<ComboboxSelected>>", lambda _: (exe.set(""), archive.set("")))
    ttk.Label(frame, text="Что изменилось в игре").grid(row=4, columnspan=3, sticky="w", pady=8)
    notes = tk.Text(frame, height=7, width=30, wrap="word", font=("Segoe UI", 11))
    notes.grid(row=5, columnspan=3, sticky="nsew")
    ttk.Label(frame, text="Файлы попадут в черновик GitHub. Игроки увидят сборку только после Publish release.",
              wraplength=540).grid(row=6, columnspan=3, sticky="w", pady=14)
    pool = ThreadPoolExecutor(max_workers=1)

    def send():
        selected = GAMES[game.current()]
        args = selected, version.get().strip(), notes.get("1.0", "end").strip(), Path(exe.get()), Path(archive.get())
        if not messagebox.askokcancel("Загрузка на GitHub", f"Создать черновик {selected['name']} {args[1]} в {REPO}?"):
            return
        submit.configure(state="disabled", text="Загрузка…")
        future = pool.submit(create_draft, *args)

        def finish():
            if not future.done():
                window.after(300, finish)
                return
            submit.configure(state="normal", text="Создать черновик на GitHub")
            if future.exception():
                messagebox.showerror("Не удалось создать черновик", str(future.exception()))
            else:
                webbrowser.open(f"https://github.com/{REPO}/releases")
                messagebox.showinfo("Готово", "Открой черновик, проверь вложения и нажми Publish release.")
        finish()

    submit = ttk.Button(frame, text="Создать черновик на GitHub", command=send)
    submit.grid(row=7, columnspan=3, sticky="ew")
    window.mainloop()
    pool.shutdown()


if __name__ == "__main__":
    main()
