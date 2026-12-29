"""Build paginated heading and scene locators. Never rewrite source prose."""
import hashlib
import re
from pathlib import Path

from read_story import ROOT, STORIES

BASE = Path(__file__).resolve().parents[1]
OUT = BASE / "docs/writing/addresses"
WORK = ROOT / "Томас и Аэлиус"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def ranges(lines):
    title = "Начало"
    start = 1
    size = 0
    for n, line in enumerate(lines, 1):
        heading = re.match(r"^#{1,6} +(.+)", line)
        boundary = heading or line.strip() in ("***", "* * *", "---")
        if n > start and (boundary or size + len(line.encode()) > 12000):
            yield start, n - 1, title
            size = 0
            start = n
        if heading:
            title = heading[1]
        elif boundary:
            title = "Сцена " + next((s.strip()[:65] for s in lines[n:n+5] if s.strip()), "")
        size += len(line.encode())
    if lines:
        yield start, len(lines), title


def catalog():
    parts = [WORK / name for name in (WORK / "order.txt").read_text().splitlines()]
    files = parts + sorted(p for p in ROOT.rglob("*.md")
                           if p not in parts and p.name != STORIES["аэлиус"] + ".md")
    pages = {}
    groups = {}
    for p in files:
        rel = p.relative_to(ROOT).as_posix()
        key = digest(rel.encode())[:12]
        group = "Томас и Аэлиус" if p.is_relative_to(WORK) else rel.split(" — ")[0].split("/")[0]
        lines = p.read_text().splitlines(True)
        items = list(ranges(lines))
        blocks = {}
        if p not in parts and p.stat().st_size >= 90000:
            restored = bytearray()
            for a, b, _ in items:
                block = "".join(lines[a-1:b])
                name = f"{key}-{a}.txt"
                pages[name] = block
                blocks[a] = name
                restored.extend(block.encode())
            if restored != p.read_bytes():
                raise ValueError(f"Потеря данных в {rel}")
        prefix = f"{parts.index(p)+1:02d} " if p in parts else ""
        if len(items) <= 1:
            groups.setdefault(group, []).append(f"{prefix}{rel} · 1:{len(lines)}")
            continue
        for i in range(0, len(items), 35):
            batch = items[i:i+35]
            name = f"{key}-{i//35}.md"
            pages[name] = f"# {rel}\n\n" + "".join(
                f"- {a}:{b} {title[:120].rstrip()}" + (f" [текст]({blocks[a]})" if blocks else "") + "\n" for a,b,title in batch)
            groups.setdefault(group, []).append(
                f"{prefix}{rel} · [{batch[0][0]}:{batch[-1][1]}]({name})")
    index = "# Произведения и материалы\n\nПути от Источники/Наработки сцен Талиса. Строки включительно.\n\n"
    for group, items in sorted(groups.items()):
        for i in range(0, len(items), 30):
            name = digest(group.encode())[:10] + f"-{i//30}.md"
            batch = items[i:i+30]
            pages[name] = f"# {group}\n\n" + "".join("- "+x+"\n" for x in batch)
            index += f"- [{group} · {i//30+1}]({name}) {batch[0].split(chr(183))[0][:65].strip()} … {batch[-1].split(chr(183))[0][:65].strip()}\n"
    pages["index.md"] = index
    return pages


def refresh(check=False):
    pages = catalog()
    stale = sorted(p.name for p in OUT.glob("*") if p.name not in pages)
    if stale:
        raise ValueError(f"Проверьте прежние страницы перед удалением: {stale}")
    for name, body in pages.items():
        path = OUT / name
        if not path.exists() or path.read_text() != body:
            if check:
                raise ValueError(f"Устарел индекс {path}, запустите scripts/story_routes.py")
            path.parent.mkdir(exist_ok=True)
            path.write_text(body)


if __name__ == "__main__":
    refresh()
