"""Apply one explicitly approved byte-exact replacement to a clean source."""
import hashlib
import argparse
import json
import os
import tempfile

from read_story import ROOT, STORIES
from story_routes import WORK, digest, refresh


def replace(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        f.write(data)
    os.chmod(f.name, path.stat().st_mode)
    os.replace(f.name, path)


def prepare(request):
    story = request["story"]
    book = ROOT / (STORIES[story] + ".md")
    part = request.get("part")
    if story == "аэлиус":
        names = (WORK / "order.txt").read_text().splitlines()
        if type(part) is not int or not 1 <= part <= len(names) or len(set(names)) != len(names):
            raise ValueError("Нужен уникальный номер части order.txt")
        paths = [(WORK / name).resolve() for name in names]
        if any(WORK not in p.parents or p.suffix != ".md" for p in paths):
            raise ValueError("Недопустимый путь")
    elif part is None:
        paths, part = [book], 1
    else:
        raise ValueError("У этой истории нет частей")
    chunks = [p.read_bytes() for p in paths]
    before = b"".join(chunks)
    if book.read_bytes() != before:
        raise ValueError("Сборка расходится с частями. Сначала восстановите состояние")
    source = chunks[part-1]
    old, new = request["old"].encode(), request["new"].encode()
    if request.get("approved") is not True or not old or old == new:
        raise ValueError("Нужны утверждение и непустой исходный фрагмент")
    blob = hashlib.sha1(f"blob {len(source)}\0".encode() + source).hexdigest()
    if blob != request["blob"]:
        raise ValueError("SHA изменился. Проверьте прежнее внесение или параллельную правку")
    if source.find(old) < 0 or source.find(old) != source.rfind(old):
        raise ValueError("Нужна единственная точная цитата")
    chunks[part-1] = source.replace(old, new, 1)
    return paths[part-1], source, chunks[part-1], book, before, b"".join(chunks)


def apply(request):
    path, old, new, book, before, after = prepare(request)
    if path.read_bytes() != old or book.read_bytes() != before:
        raise ValueError("Конфликт записи")
    replace(path, new)
    if path != book:
        replace(book, after)
    if path.read_bytes() != new or book.read_bytes() != after:
        raise ValueError("Не подтверждено, проверьте diff")
    refresh()
    print(path, digest(new), book, digest(after))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("request", type=argparse.FileType("r", encoding="utf-8"))
    apply(json.load(parser.parse_args().request))
