"""Перенос документов сохраняет маршруты и не затрагивает оригиналы кампании."""
from pathlib import Path
from urllib.parse import unquote, urlsplit
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

from document_paths import (HISTORY, HISTORY_DIR, PARTY_GUIDE, CARD_REGISTRY,
                            DEVELOPMENT_DIR, TALIS_PLANS_DIR, TALIS_PLANS, RESEARCH_PLAN, FUTURE_NOTES,
                            markdown_path, html_path, paired_html_sources)

ROOT = Path(__file__).resolve().parent.parent


class DocumentPathsTests(unittest.TestCase):
    def test_talis_sheet_pair_and_legacy_cli(self):
        from document_paths import TALIS_SHEET, TALIS_SHEET_HTML, registered_html_path
        source = ROOT / TALIS_SHEET
        self.assertEqual(source, ROOT / 'Кампании/Талис/Материалы персонажа/Талис — лист персонажа.md')
        self.assertEqual(markdown_path(ROOT, 'Талис — лист персонажа'), source)
        self.assertEqual(registered_html_path(ROOT, source), ROOT / TALIS_SHEET_HTML)
        self.assertTrue(source.is_file())
        self.assertFalse((ROOT / source.name).exists())

    def test_frozen_sources_keep_exact_blobs_without_builders(self):
        from frozen_sources import FROZEN, verify_frozen
        from document_paths import registered_html_path, VORDT_JOURNAL
        self.assertEqual(verify_frozen(ROOT), [])
        for path, entry in FROZEN.items():
            source = ROOT / path
            self.assertNotIn(source, paired_html_sources(ROOT))
            if path == VORDT_JOURNAL:
                self.assertEqual(registered_html_path(ROOT, source), ROOT / entry['html'])
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            path = next(iter(FROZEN))
            (root / path).parent.mkdir(parents=True, exist_ok=True)
            (root / path).write_text('изменённый архив', encoding='utf-8')
            self.assertTrue(any('blob изменён' in error for error in verify_frozen(root)))
            self.assertTrue(any('отсутствует' in error for error in verify_frozen(root)))

    def test_vordt_relocated_links_and_identity(self):
        from document_paths import VORDT_JOURNAL, registered_html_path
        from frozen_sources import FROZEN, source_identity
        source = ROOT / VORDT_JOURNAL
        self.assertEqual(source_identity(VORDT_JOURNAL), 'Бой с Вордтом — журнал.md')
        self.assertEqual(markdown_path(ROOT, source.name), source)
        self.assertEqual(markdown_path(ROOT, source.stem), source)
        self.assertFalse((ROOT / source.name).exists())
        output = registered_html_path(ROOT, source)
        self.assertEqual(output, ROOT / FROZEN[VORDT_JOURNAL]['html'])
        self.assertFalse((ROOT / output.name).exists())
        md = re.search(r'\]\((\.\./[^)]+)\)', source.read_text(encoding='utf-8'))[1]
        html = re.search(r'href="(\.\./[^"]+)"', output.read_text(encoding='utf-8'))[1]
        for path, target in ((source, md), (output, html)):
            expected = ROOT / 'Источники' / ('Сессия 14 — Вордт, баррикады и Ренгамар' + path.suffix)
            self.assertEqual((path.parent / unquote(target)).resolve(), expected)
            self.assertTrue(expected.is_file())

    def test_interview_originals_have_fixed_provenance(self):
        from frozen_sources import FROZEN_INTERVIEWS, git_blob_id, source_identity
        self.assertEqual(len(FROZEN_INTERVIEWS), 4)
        for path, record in FROZEN_INTERVIEWS.items():
            self.assertEqual(git_blob_id(ROOT / path), record['blob'])
            self.assertEqual(source_identity(path), record['identity'])
            self.assertNotIn(ROOT / path, paired_html_sources(ROOT))

    def test_old_cli_names_and_explicit_paths_resolve_to_same_source(self):
        for name in HISTORY:
            expected = ROOT / HISTORY_DIR / (name + '.md')
            self.assertEqual(markdown_path(ROOT, name), expected)
            self.assertEqual(markdown_path(ROOT, name + '.md'), expected)
            self.assertEqual(markdown_path(ROOT, str(HISTORY_DIR / name)), expected)
            self.assertTrue(expected.exists())
            self.assertFalse((ROOT / (name + '.md')).exists())

    def test_writing_cli_aliases_resolve_canonical_paths(self):
        from document_paths import GUIDANCE, GUIDANCE_DIR
        for name in GUIDANCE:
            expected = ROOT / GUIDANCE_DIR / (name + '.md')
            self.assertTrue(expected.is_file())
            self.assertFalse((ROOT / (name + '.md')).exists())
            for alias in (name, name + '.md', str(GUIDANCE_DIR / name)):
                self.assertEqual(markdown_path(ROOT, alias), expected)

    def test_generated_registry_has_one_canonical_path(self):
        expected = ROOT / DEVELOPMENT_DIR / (CARD_REGISTRY + '.md')
        for name in (CARD_REGISTRY, CARD_REGISTRY + '.md', DEVELOPMENT_DIR / CARD_REGISTRY):
            self.assertEqual(markdown_path(ROOT, name), expected)
        self.assertTrue(expected.is_file())
        self.assertFalse((ROOT / (CARD_REGISTRY + '.md')).exists())
        self.assertNotIn(expected, paired_html_sources(ROOT))

    def test_campaign_plans_have_one_canonical_path(self):
        for name in TALIS_PLANS:
            expected = ROOT / TALIS_PLANS_DIR / (name + '.md')
            self.assertEqual(markdown_path(ROOT, name), expected)
            self.assertEqual(markdown_path(ROOT, name + '.md'), expected)
            self.assertTrue(expected.is_file())
            self.assertFalse((ROOT / (name + '.md')).exists())
        from session_kit import PLAN
        from player_book import DOCUMENTS
        self.assertEqual(PLAN, RESEARCH_PLAN)
        self.assertEqual(next(doc.filename for doc in DOCUMENTS if doc.key == 'plan'), RESEARCH_PLAN)
        self.assertEqual(next(doc.filename for doc in DOCUMENTS if doc.key == 'future'), FUTURE_NOTES)

    def test_new_rules_and_tactical_aliases(self):
        for directory, names in (
            ('Правила/Телессия/Алхимия', ('Глоссарий', 'Конверсия заклинаний', 'Первая варка — по шагам')),
            ('Кампании/Талис/Аналитика', ('Талис — тактическая памятка', 'Талис — алхимия, заклинания и метамагия')),
        ):
            for name in names:
                expected = ROOT / directory / (name + '.md')
                self.assertTrue(expected.is_file())
                self.assertFalse((ROOT / (name + '.md')).exists())
                for alias in (name, name + '.md', directory + '/' + name):
                    self.assertEqual(markdown_path(ROOT, alias), expected)
                if name in ('Конверсия заклинаний', 'Талис — тактическая памятка',
                            'Талис — алхимия, заклинания и метамагия'):
                    self.assertEqual(html_path(ROOT, expected), expected.with_suffix('.html'))
                    self.assertTrue(expected.with_suffix('.html').is_file())

    def test_full_rules_special_pair_and_consumers(self):
        from document_paths import FULL_RULES, FULL_RULES_HTML, registered_html_path
        from check_all import SPECIAL_HTML, select_scope
        from session_kit import RULES_PAGE
        from player_book import DOCUMENTS
        source = ROOT / FULL_RULES
        output = ROOT / FULL_RULES_HTML
        self.assertEqual(source, markdown_path(ROOT, source.name))
        self.assertEqual(registered_html_path(ROOT, source), output)
        self.assertTrue(source.is_file())
        self.assertTrue(output.is_file())
        self.assertNotIn(source, paired_html_sources(ROOT, SPECIAL_HTML))
        self.assertEqual(RULES_PAGE, FULL_RULES)
        self.assertEqual(next(doc.filename for doc in DOCUMENTS if doc.key == 'full'), FULL_RULES)
        for path in (FULL_RULES, FULL_RULES_HTML):
            self.assertEqual(select_scope({path}), 'full')

    def test_table_rules_special_pair_and_consumers(self):
        from document_paths import TABLE_RULES, TABLE_RULES_HTML, registered_html_path
        from check_all import SPECIAL_HTML, select_scope
        from build_graph import contract
        from master_pack import FILES
        from player_book import DOCUMENTS
        source = ROOT / TABLE_RULES
        output = ROOT / TABLE_RULES_HTML
        self.assertEqual(markdown_path(ROOT, source.name), source)
        self.assertEqual(registered_html_path(ROOT, source), output)
        self.assertTrue(source.is_file())
        self.assertTrue(output.is_file())
        self.assertNotIn(source, paired_html_sources(ROOT, SPECIAL_HTML))
        self.assertEqual(next(doc.filename for doc in DOCUMENTS if doc.key == 'rules'), TABLE_RULES)
        self.assertIn(TABLE_RULES_HTML, FILES)
        self.assertTrue({TABLE_RULES, TABLE_RULES_HTML} <= contract(('scripts/rules_html.py',), ROOT).outputs)
        for path in (TABLE_RULES, TABLE_RULES_HTML):
            self.assertEqual(select_scope({path}), 'full')

    def test_elixir_catalog_special_pair_and_consumers(self):
        from document_paths import ELIXIR_CATALOG, ELIXIR_CATALOG_HTML, ELIXIR_REGISTRY, registered_html_path
        from check_all import SPECIAL_HTML, select_scope
        from build_graph import contract
        from master_pack import FILES
        from player_book import DOCUMENTS
        source = ROOT / ELIXIR_CATALOG
        output = ROOT / ELIXIR_CATALOG_HTML
        self.assertEqual(markdown_path(ROOT, source.name), source)
        self.assertEqual(registered_html_path(ROOT, source), output)
        self.assertTrue(source.is_file())
        self.assertTrue(output.is_file())
        self.assertNotIn(source, paired_html_sources(ROOT, SPECIAL_HTML))
        self.assertEqual(next(doc.filename for doc in DOCUMENTS if doc.key == 'cards'), ELIXIR_CATALOG)
        self.assertIn(ELIXIR_CATALOG_HTML, FILES)
        self.assertEqual(contract(('scripts/cards/gen.py',), ROOT).outputs, {ELIXIR_CATALOG, ELIXIR_CATALOG_HTML, ELIXIR_REGISTRY})
        for path in (ELIXIR_CATALOG, ELIXIR_CATALOG_HTML, ELIXIR_REGISTRY):
            self.assertEqual(select_scope({path}), 'full')

    def test_magic_report_generators_and_book_share_one_path(self):
        from magic_guide import NAME, REPORT
        from player_book import DOCUMENTS
        self.assertEqual(ROOT / REPORT, markdown_path(ROOT, NAME))
        self.assertEqual(next(doc.filename for doc in DOCUMENTS if doc.key == 'bestiary'), REPORT)

    def test_html_location_keeps_markdown_and_main_materials(self):
        from document_paths import DECISION_JOURNAL, MASTER_CHANGES, MASTER_SHORT, QUESTION_QUEUE, registered_html_path
        for path in (PARTY_GUIDE, MASTER_CHANGES, MASTER_SHORT, QUESTION_QUEUE, DECISION_JOURNAL):
            source = ROOT / path
            self.assertTrue(source.exists())
            self.assertEqual(markdown_path(ROOT, source.stem), source)
            self.assertFalse((ROOT / source.name).exists())
            if path != DECISION_JOURNAL:
                self.assertEqual(registered_html_path(ROOT, source), source.with_suffix('.html'))
                self.assertTrue(source.with_suffix('.html').exists())
                self.assertFalse((ROOT / source.with_suffix('.html').name).exists())
        for name in ('Для мастера — начни отсюда',):
            self.assertEqual(html_path(ROOT, ROOT / (name + '.md')), ROOT / (name + '.html'))
        from document_paths import CORE_RULES, CORE_RULES_HTML, registered_html_path
        self.assertEqual(markdown_path(ROOT, 'Алхимия Талиса — ядро правил'), ROOT / CORE_RULES)
        self.assertEqual(registered_html_path(ROOT, ROOT / CORE_RULES), ROOT / CORE_RULES_HTML)
        self.assertTrue((ROOT / CORE_RULES).is_file())
        self.assertTrue((ROOT / CORE_RULES_HTML).is_file())

    def test_pairing_finds_extra_and_archive_but_excludes_originals(self):
        sources = set(paired_html_sources(ROOT))
        self.assertIn(ROOT / PARTY_GUIDE, sources)
        for name in HISTORY:
            source = ROOT / HISTORY_DIR / (name + '.md')
            if source.with_suffix('.html').exists():
                self.assertIn(source, sources)
        self.assertFalse(any('Источники' in p.parts for p in sources))

    def test_links_to_moved_documents_are_relative_to_their_document(self):
        moved = {name + suffix for name in HISTORY for suffix in ('.md', '.html')}
        moved.add(Path(PARTY_GUIDE).with_suffix('.html').name)
        for path in ROOT.rglob('*.md'):
            if '.git' in path.parts:
                continue
            for target in re.findall(r'!?\[[^\]\n]*\]\(((?:[^()\n]|\([^()\n]*\))+)\)', path.read_text()):
                parts = urlsplit(unquote(target))
                if parts.scheme or not parts.path or Path(parts.path).name not in moved:
                    continue
                with self.subTest(source=path.relative_to(ROOT), target=target):
                    self.assertTrue((path.parent / parts.path).is_file())

    def test_real_builder_writes_only_new_location_and_rebases_image(self):
        with tempfile.TemporaryDirectory(prefix='alcemy-layout-test-') as directory:
            root = Path(directory)
            (root / 'scripts').mkdir()
            for name in ('master_html.py', 'document_paths.py', 'generated_files.py', 'markdown_links.py'):
                shutil.copyfile(ROOT / 'scripts' / name, root / 'scripts' / name)
            source = root / PARTY_GUIDE
            source.parent.mkdir()
            source.write_text('# Пример\n\n![Карта](../Источники/Карта.png)\n')
            (root / 'Источники').mkdir(); (root / 'Источники/Карта.png').write_bytes(b'fixture')
            subprocess.run([sys.executable, '-B', 'scripts/master_html.py', source.stem], cwd=root, check=True, capture_output=True)
            output = html_path(root, source)
            self.assertTrue(output.exists())
            self.assertFalse((root / source.with_suffix('.html').name).exists())
            image = unquote(re.search(r'<img src="([^"]+)"', output.read_text())[1])
            self.assertEqual((output.parent / image).resolve(), root / 'Источники/Карта.png')
            # Исторический документ со знаком точки в имени тоже поддерживает старую CLI.
            historical = root / HISTORY_DIR / (HISTORY[0] + '.md')
            historical.parent.mkdir(parents=True);historical.write_text('# История\n\nЧисла 132,58 остаются прежними.\n')
            subprocess.run([sys.executable, '-B', 'scripts/master_html.py', HISTORY[0]], cwd=root, check=True, capture_output=True)
            self.assertTrue(historical.with_suffix('.html').exists())
            self.assertFalse((root / (HISTORY[0] + '.html')).exists())


if __name__ == '__main__':
    unittest.main()
