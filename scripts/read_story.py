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
                if re.match(r"^#{2,3} ", lines[i])]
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
    args = parser.parse_args()
    if not args.story:
        for key, name in STORIES.items():
            print(key, "—", name)
        return
    path = ROOT / (STORIES[args.story] + ".md")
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
