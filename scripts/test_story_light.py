"""Offline contracts for the published ChatGPT routes and save guards."""
import hashlib
import re
import unittest
from unittest.mock import patch
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import unquote

import story_edit
from read_story import ROOT, STORIES
from story_routes import BASE, WORK, OUT, refresh, ranges

CURRENT = BASE / "docs/continuity/CURRENT.md"
AGENTS = BASE / "AGENTS.md"
SKILLS = BASE / "plugins/alcemy/skills"
ENTRY = (SKILLS / "alcemy-entry/SKILL.md").read_text()
EDITOR = (SKILLS / "alcemy-literary-editor/SKILL.md").read_text()
ROUTE = (BASE / "docs/writing/routes.md").read_text()


def checkpoint(text):
    rows = [line for line in text.splitlines() if line.strip()]
    if not rows[0].startswith("# ") or not rows[1].startswith("## "):
        raise ValueError("Нужна одна активная задача")
    if rows[5] != "## Направления" or len(rows[2:5]) != 3:
        raise ValueError("Замените состояние, решение и следующий шаг вместо добавления истории")
    keys = set()
    for row in rows[6:]:
        key = row.split("|")[1].strip().casefold() if row.startswith("|") else ""
        if not key or key in keys or not row.endswith("|"):
            raise ValueError(f"Повтор направления или историческая запись: {row[:60]}")
        keys.add(key)


def links(p):
    for angle, plain in re.findall(r'\]\((?:<([^>]+)>|([^()\s]+))\)', p.read_text()):
        name = unquote((angle or plain).split("#")[0])
        if name and "://" not in name and not (p.parent / name).exists():
            yield str(p.relative_to(BASE)) + ": " + name


class Light(unittest.TestCase):
    def test_new_chat(self):
        for p, limit in [(AGENTS, 15000), (CURRENT, 10000)]:
            self.assertLessEqual(p.stat().st_size, limit, f"{p}: бюджет {limit} байт, вынесите подробности в профиль")
        checkpoint(CURRENT.read_text())
        for extra in ["старое состояние", CURRENT.read_text().splitlines()[-1]]:
            with self.assertRaises(ValueError):
                checkpoint(CURRENT.read_text() + extra)
        self.assertNotIn("10–20", ENTRY + AGENTS.read_text())

    def test_continue(self):
        self.assertIn("однозначно разрешённый", ENTRY)
        self.assertIn("Не принимай рабочие варианты", EDITOR)

    def test_style(self):
        self.assertIn("Локальная редактура по умолчанию", EDITOR)
        self.assertIn("не запускай сквозную".casefold(), EDITOR.casefold())

    def test_line(self):
        lines = (WORK / (WORK / "order.txt").read_text().splitlines()[10]).read_text().splitlines(True)
        self.assertEqual(next(ranges(lines))[:2], (1, 48))
        self.assertIn("Рудольфа", lines[24])

    def test_chapter(self):
        self.assertIn("вся глава", EDITOR)
        parts = (WORK / "order.txt").read_text().splitlines()
        self.assertEqual(b"".join((WORK / p).read_bytes() for p in parts),
                         (ROOT / (STORIES["аэлиус"] + ".md")).read_bytes())

    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        work = root / 'parts'
        work.mkdir()
        (work / 'order.txt').write_text('a.md\nb.md\n')
        (work / 'a.md').write_bytes(b'A\n')
        (work / 'b.md').write_bytes(b'B\n')
        self.book = root / (STORIES["аэлиус"] + ".md")
        self.book.write_bytes(b'A\nB\n')
        ctx = patch.multiple(story_edit, WORK=work, ROOT=root, refresh=lambda: None)
        ctx.start()
        self.addCleanup(ctx.stop)
        self.req = dict(story='аэлиус', part=2, approved=True, old='B', new='C',
                        blob=hashlib.sha1(b'blob 2\0B\n').hexdigest())

    def test_approval(self):
        with self.assertRaises(ValueError):
            story_edit.apply(dict(self.req, approved=False))
        story_edit.apply(self.req)
        self.assertEqual(self.book.read_bytes(), b'A\nC\n')

    def test_resume(self):
        story_edit.apply(self.req)
        with self.assertRaises(ValueError):
            story_edit.apply(self.req)
        self.assertEqual(self.book.read_bytes(), b'A\nC\n')

    def test_parallel(self):
        with self.assertRaises(ValueError):
            story_edit.apply(dict(self.req, blob='old'))
        self.assertEqual(self.book.read_bytes(), b'A\nB\n')

    def test_switch(self):
        refresh(check=True)
        self.assertIn("Вишта и Лиам", (OUT / 'index.md').read_text())

    def test_talis(self):
        self.assertIn("сначала загрузить весь текст модели", AGENTS.read_text())
        self.assertIn("alcemy-context-gate", EDITOR)

    def test_game(self):
        self.assertIn("Узкий игровой вопрос", AGENTS.read_text())

    def test_remote(self):
        for phrase in ("start_line", "end_line", "story-request.json", "без force"):
            self.assertIn(phrase, ROUTE)

    def test_links(self):
        files = [CURRENT, AGENTS, BASE/'PLUGIN_BOOTSTRAP.md', BASE/'docs/writing/routes.md',
                 *BASE.glob("RULES-*.md"), *OUT.glob("*.md"), *SKILLS.glob("*/SKILL.md")]
        self.assertEqual([bad for p in files for bad in links(p)], [])


if __name__ == '__main__':
    unittest.main()
