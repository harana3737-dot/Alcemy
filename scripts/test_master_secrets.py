"""Материалы мастеру не раскрывают знание игрока (CLAUDE.md: Талис не знает про Аэлиуса)."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parent.parent
PLAYER_ONLY = ('Аэлиус', 'Аэлитриакс')
MASTER_PATTERNS = ('Для мастера — *', 'Правила/Телессия/Алхимия/Карточки эликсиров.*', 'Кампании/Талис/Материалы кампании/Образец — *', 'Пульт мастера.html',
                   'Правила/Телессия/Алхимия/Алхимия Талиса — ядро правил.*', 'Правила/Телессия/Алхимия/Алхимия Талиса — правила за столом.*',
                   'Кампании/Талис/Расчёты экономики/Экономика алхимии — для мастера.*', 'Дополнительные материалы/Бонусы качества по карточкам.*')


class MasterSecretsTests(unittest.TestCase):
    def test_master_files_have_no_player_only_names(self):
        files = sorted({p for pattern in MASTER_PATTERNS for p in ROOT.glob(pattern)
                        if p.suffix in ('.md', '.html')})
        self.assertTrue(files)
        from document_paths import ELIXIR_CATALOG, ELIXIR_CATALOG_HTML, CORE_RULES, CORE_RULES_HTML, TABLE_RULES, TABLE_RULES_HTML
        self.assertTrue({ROOT / ELIXIR_CATALOG, ROOT / ELIXIR_CATALOG_HTML, ROOT / CORE_RULES, ROOT / CORE_RULES_HTML, ROOT / TABLE_RULES, ROOT / TABLE_RULES_HTML} <= set(files))
        for path in files:
            text = path.read_text(encoding='utf-8')
            for word in PLAYER_ONLY:
                self.assertNotIn(word, text, f'{path.name}: «{word}» — только для игрока')


if __name__ == '__main__':
    unittest.main()
