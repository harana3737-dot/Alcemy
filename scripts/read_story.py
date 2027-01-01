"""Выборочное чтение историй Талиса без изменения исходников."""
import argparse
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "Источники" / "Наработки сцен Талиса"
STORIES = {
    "лиам": "Вишта и Лиам — знакомство и начало общего дела",
    "лазарет": "Вишта и Аэлиус — разговор в лазарете",
    "норт": "Вишта и Норт — визит к барону",
    "учения": "Томас и Вишта — первые учения",
    "аэлиус": "Томас и Аэлиус — первые годы",
    "бой": "Сцена бой с верзилой",
    "ренгамар": "Сцена Талис объясняет тело Ренгамару",
    "фаэнон": "Сцена Талис объясняет тело",
}


def sections(lines):
    start = next((i for i, line in enumerate(lines)
                  if line.strip() == "## Художественный текст"), 0)
    stop = next((i for i, line in enumerate(lines)
                 if line.startswith("[Редакторские материалы](")), len(lines))
    headings = [i for i in range(start + 1, stop)
                if re.match(r"^#{2,6} ", lines[i])]
    if not headings or any(line.strip() for line in lines[start + 1:headings[0]]):
        headings.insert(0, start)
    for first, end in zip(headings, headings[1:] + [stop]):
        yield first + 1, end, lines[first].lstrip("# ").strip()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("story", choices=STORIES, nargs="?", type=str.casefold)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--chapter", help="Название раздела или его начальная строка")
    group.add_argument("--lines", help="Строки от N до M включительно, N:M")
    group.add_argument("--find", help="Найти фразу и показать номера строк")
    group.add_argument("--check", action="store_true", help="Сверить сборку истории Томаса и Аэлиуса")
    group.add_argument("--build", action="store_true", help="Собрать историю Томаса и Аэлиуса")
    group.add_argument("--part", type=int, help="Номер файла в order.txt")
    parser.add_argument("--scene", type=int, help="Начальная строка сцены внутри части")
    args = parser.parse_args()
    if args.scene is not None and args.part is None:
        parser.error("--scene требует --part")
    if (args.build or args.check or args.part is not None) and args.story != "аэлиус":
        parser.error("Укажите историю аэлиус")
    if not args.story:
        for key, name in STORIES.items():
            print(key, "—", name)
        return
    path = ROOT / (STORIES[args.story] + ".md")
    if args.story == "аэлиус":
        folder = ROOT / "Томас и Аэлиус"
        names = (folder / "order.txt").read_text(encoding="utf-8").splitlines()
        if not names or len(names) != len(set(names)):
            parser.error("Пустой список или повтор части")
        parts = [(folder / name).resolve() for name in names]
        if any(folder.resolve() not in p.parents or p.suffix != ".md" for p in parts):
            parser.error("Проверьте пути частей")
        if args.part is not None:
            if not 1 <= args.part <= len(parts):
                parser.error("Нет такой части")
            source = parts[args.part - 1].read_bytes()
            if args.scene is not None:
                from story_routes import ranges
                rows = source.decode().splitlines(True)
                for first, last, title in ranges(rows):
                    if args.scene == 0:
                        print(f"{first}:{last} {title}")
                    elif first == args.scene:
                        sys.stdout.write("".join(rows[first-1:last]))
                        return
                if args.scene != 0:
                    parser.error("Нет сцены с такой строки, см. --scene 0")
                return
            sys.stdout.buffer.write(source)
            return
        data = b"".join(p.read_bytes() for p in parts)
        lines = data.decode("utf-8").splitlines(keepends=True)
        if args.check:
            if data != path.read_bytes():
                parser.error("Сборка отличается от частей")
            print("OK", len(parts), len(data))
            return
        if args.build:
            path.write_bytes(data)
            return
    else:
        lines = path.read_text(encoding="utf-8").splitlines(keepends=True)
    if args.find is not None:
        if not args.find.strip():
            parser.error("Укажите фразу")
        for n, line in enumerate(lines, 1):
            if args.find.casefold() in line.casefold():
                print(n, line.rstrip())
        return
    if args.lines is not None:
        if not re.fullmatch(r"[0-9]+:[0-9]+", args.lines):
            parser.error("Ожидается N:M")
        first, end = map(int, args.lines.split(":"))
        if not 1 <= first <= end <= len(lines):
            parser.error(f"Допустимы строки с 1 по {len(lines)}")
    elif args.chapter is not None:
        hits = [(a, b) for a, b, title in sections(lines)
                if args.chapter.casefold() in (title.casefold(), str(a))]
        if len(hits) != 1:
            parser.error("Уточните название или укажите начальную строку из оглавления")
        first, end = hits[0]
    else:
        for first, end, title in sections(lines):
            print(f"{first}:{end}  {title}")
        return
    sys.stdout.write("".join(lines[first - 1:end]))


if __name__ == "__main__":
    main()
