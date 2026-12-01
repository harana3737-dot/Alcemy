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

    def test_retired_weekly_report_does_not_return_to_release(self):
        from player_book import DOCUMENTS
        from check_all import release_builders
        from test_migrated_paths import markdown_targets, local_target
        from urllib.parse import unquote, urlsplit
        import re
        stem = 'Недельная варка — расчётные сценарии'
        for name in (stem + '.md', str(EXTRA_DIR / (stem + '.html')),
                     'scripts/weekly_economy_report.py', 'scripts/test_weekly_named_stock.py'):
            self.assertFalse((ROOT / name).exists(), name)
        self.assertFalse(any(stem in str(source) for source, _ in html_pairs(ROOT)))
        self.assertFalse(any(stem in doc.filename for doc in DOCUMENTS))
        for stage in release_builders(ROOT, slow=True):
            self.assertFalse(any('weekly_economy_report.py' in cmd[0] for cmd in stage))
        self.assertTrue((ROOT / 'scripts/sim_plan.py').is_file())
        broken = []
        for source in ROOT.rglob('*.md'):
            if '.git' in source.parts:
                continue
            for target in markdown_targets(source.read_text(encoding='utf-8')):
                if stem not in unquote(target):
                    continue
                local = local_target(source, target)
                if local is not None:
                    broken.append(f'{source.relative_to(ROOT)}: {target}')
                else:
                    url = urlsplit(target.strip().strip('<>'))
                    if (url.netloc == 'github.com' and '/harana3737-dot/Alcemy/blob/' in url.path
                            and not re.search(r'/blob/[0-9a-f]{40}/', url.path)):
                        broken.append(f'{source.relative_to(ROOT)}: {target}')
        self.assertEqual(broken, [], '\n'.join(broken))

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
