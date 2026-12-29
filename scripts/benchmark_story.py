"""Replay identical source ranges through a bounded local reader, not ChatGPT."""
import subprocess
from io import BytesIO

from story_routes import BASE, WORK

REV = 'e8c7cc760e72deb205f19b59f118b29bb5805bc9'


def replay(files, limit):
    calls = total = 0
    for data in files:
        stream = BytesIO(data)
        while chunk := stream.read(limit):
            total += len(chunk)
            calls += 1
    return total, calls


def benchmark(limit=12000):
    paths = ['AGENTS.md', 'docs/continuity/CURRENT.md']
    before = [subprocess.check_output(['git', 'show', REV + ':' + p], cwd=BASE) for p in paths]
    after = [(BASE / p).read_bytes() for p in paths]
    chapter = (WORK / (WORK / 'order.txt').read_text().splitlines()[10]).read_bytes()
    decisions = (WORK / 'Редактура/Решения.md').read_bytes().splitlines(True)
    quick = (BASE / 'docs/writing/WRITING_QUICK.md').read_bytes().splitlines(True)
    prior_index = (WORK.parent / "README.md").read_bytes()
    for label, end in [('entry', 0), ('line', 48), ('style', 90), ('chapter', None)]:
        shared = [b''.join(chapter.splitlines(True)[:end]), b''.join(decisions[2:16]),
                  b''.join(quick[10:35])] if end != 0 else []
        if end is None:
            shared.append(b''.join((WORK / 'План.md').read_bytes().splitlines(True)[38:75]))
        print(label, replay(before + ([prior_index] if shared else []) + shared, limit),
              replay(after + shared, limit))


if __name__ == '__main__':
    benchmark()
