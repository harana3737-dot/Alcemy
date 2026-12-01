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
        from document_paths import ELIXIR_CATALOG, CORE_RULES, TABLE_RULES, MASTER_SHORT, MASTER_CHANGES
        from master_pack import FILES
        packed = {ROOT / filename for filename in FILES}
        expected_sources = {ROOT / path for path in
                            (ELIXIR_CATALOG, CORE_RULES, TABLE_RULES, MASTER_SHORT, MASTER_CHANGES)}
        self.assertTrue({path.with_suffix('.html') for path in expected_sources} <= packed)
        files = packed | {path.with_suffix('.md') for path in packed if path.with_suffix('.md').is_file()}
        files.update(path for pattern in MASTER_PATTERNS for path in ROOT.glob(pattern)
                     if path.suffix in {'.md', '.html'})
        self.assertTrue(expected_sources <= files)
        for path in files:
            text = path.read_text(encoding='utf-8')
            for word in PLAYER_ONLY:
                self.assertNotIn(word, text, f'{path.name}: «{word}» — только для игрока')


if __name__ == '__main__':
    unittest.main()
