"""Реестр пар не зависит от наличия производного HTML."""
from pathlib import Path
import tempfile
import unittest

from document_paths import EXTRA_DIR, HISTORY_DIR, html_pairs, markdown_path, paired_html_sources

ROOT = Path(__file__).resolve().parent.parent


class DocumentManifestTests(unittest.TestCase):
    def test_registered_source_survives_deleted_output(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            pairs = dict(html_pairs(root))
            names = ('Талис — тактическая памятка', 'Талис — лист персонажа',
                     'Бонусы качества по карточкам')
            for name in names:
                source = markdown_path(root, name)
                output = pairs[source]
                source.parent.mkdir(parents=True, exist_ok=True)
                output.parent.mkdir(parents=True, exist_ok=True)
                source.touch()
                output.touch()
                self.assertIn(source, paired_html_sources(root))
                output.unlink()
                self.assertIn(source, paired_html_sources(root))
                self.assertNotIn(source, paired_html_sources(root, {name}))
                # Оставшийся HTML без исходника не скрывает ошибку сборки.
                source.unlink()
                output.touch()
                self.assertIn(source, paired_html_sources(root))

    def test_unregistered_pairs_are_not_implicitly_generated(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for folder in (root, root / 'Источники', root / 'Шаэрра'):
                folder.mkdir(exist_ok=True)
                (folder / 'Пример.md').touch()
                (folder / 'Пример.html').touch()
            self.assertEqual(list(paired_html_sources(root)), [])

    def test_full_manifest_has_unique_paths_and_existing_sources(self):
        pairs = list(html_pairs(ROOT))
        self.assertEqual(len(pairs), len({source for source, _ in pairs}))
        self.assertEqual(len(pairs), len({output for _, output in pairs}))
        for source, output in pairs:
            with self.subTest(source=source.relative_to(ROOT)):
                self.assertTrue(source.is_file())
                self.assertEqual(source.suffix, '.md')
                self.assertEqual(output.suffix, '.html')
                self.assertTrue(output.is_relative_to(ROOT))

    def test_retired_wave_is_not_part_of_working_release(self):
        names = (
            'Архив/Проверки/Волна после Вордта — расчёт.md',
            'Архив/Проверки/Волна после Вордта — расчёт.html',
            'scripts/wave_engine.py', 'scripts/wave_review.py',
            'scripts/test_wave.py', 'scripts/wave',
        )
        for name in names:
            self.assertFalse((ROOT / name).exists(), name)
        self.assertFalse(any('Волна после Вордта' in str(source)
                             for source, _ in html_pairs(ROOT)))

    def test_retired_downtime_plan_is_not_part_of_working_release(self):
        for name in ('Архив/Проверки/Простой — чернила и остаток дня.md',
                     'Архив/Проверки/Простой — чернила и остаток дня.html',
                     'scripts/downtime_day.py'):
            self.assertFalse((ROOT / name).exists(), name)
        self.assertFalse(any('Простой — чернила' in str(source)
                             for source, _ in html_pairs(ROOT)))

    def test_retired_balance_reviews_do_not_return_to_release(self):
        from player_book import DOCUMENTS
        for name in ('Исключения — что можно сократить', 'Сочетания — проверка баланса'):
            for suffix in ('.md', '.html'):
                self.assertFalse((ROOT / HISTORY_DIR / (name + suffix)).exists())
            self.assertFalse(any(name in str(source) for source, _ in html_pairs(ROOT)))
            self.assertFalse(any(name in doc.filename for doc in DOCUMENTS))

    def test_existing_legacy_pairs_are_registered(self):
        # Только контроль полноты старых зон; не алгоритм выбора сборки.
        registered = set(html_pairs(ROOT))
        for folder in (ROOT, ROOT / HISTORY_DIR, ROOT / EXTRA_DIR):
            for output in folder.glob('*.html'):
                source = markdown_path(ROOT, output.stem)
                if source.is_file():
                    with self.subTest(output=output.relative_to(ROOT)):
                        self.assertIn((source, output), registered)


if __name__ == '__main__':
    unittest.main()
