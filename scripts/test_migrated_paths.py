"""Проверка перенесённых документов по фактическому manifest в полном дереве."""
from pathlib import Path
import json
import re
import unittest
from urllib.parse import quote, unquote, urlsplit

from markdown_links import replace_links

ROOT = Path(__file__).resolve().parent.parent
MIGRATIONS = json.loads((ROOT / 'docs/architecture/path-migrations-applied.json').read_text(encoding='utf-8'))['migrations']
NAMES = {Path(item['old']).name for item in MIGRATIONS}
DEST = ROOT / 'docs/writing'
NEEDLES = {form for name in NAMES for form in (name, quote(name), name.replace(' ', '%20'))}


def local_target(source, target):
    """Относительный Markdown/HTML-адрес, включая уголки, якорь и кодирование."""
    parts = urlsplit(target.strip().strip('<>'))
    if parts.scheme or parts.netloc or not parts.path:
        return None
    path = unquote(parts.path)
    if path.startswith('/'):
        return ROOT / path.lstrip('/')
    return source.parent / path


def markdown_targets(text):
    targets = []
    replace_links(text, lambda match: targets.append(match[2]) or '')
    # Ссылки-определения Markdown; inline и изображения — общим разбором выше.
    targets.extend(re.findall(r'^ {0,3}\[[^\]\n]+\]:\s*<?([^>\s]+)>?', text, re.M))
    return targets


class MigratedPathsTests(unittest.TestCase):
    def test_reference_links_and_encoded_relative_paths(self):
        text = '[кратко](<../writing/WRITING_QUICK.md#смысл>)\n[полное]: ../writing/WRITING.md\n'
        targets = markdown_targets(text)
        self.assertEqual(len(targets), 2)
        source = ROOT / 'docs/architecture/context-budget.md'
        self.assertEqual(local_target(source, targets[0]).resolve(), DEST / 'WRITING_QUICK.md')
        self.assertEqual(local_target(source, targets[1]).resolve(), DEST / 'WRITING.md')
        self.assertIsNone(local_target(source, 'https://example.org/WRITING.md'))
        self.assertIsNone(local_target(source, '#anchor'))

    def test_future_notes_links_match_expected_targets(self):
        # Compare actual destinations, not merely whether a target happens to exist.
        from document_paths import FUTURE_NOTES
        source = ROOT / FUTURE_NOTES
        targets = markdown_targets(source.read_text(encoding='utf-8'))
        local = [local_target(source, target) for target in targets]
        resolved = {p.resolve().relative_to(ROOT).as_posix() for p in local if p is not None}
        expected = {
            'Кампании/Талис/Планы/Талис — план исследований.md',
            'Для игрока — книга экономики.md',
            'Кампании/Талис/Решения и вопросы мастеру/Потенциальные предложения мастеру.md',
            'Кампании/Талис/Материалы персонажа/Талис — лист персонажа.md',
            'Правила/Телессия/Алхимия/Карточки эликсиров.md',
            'Источники/Наработки сцен Талиса/Сцена Талис объясняет тело.md',
            'Источники/Наработки сцен Талиса/Сцена Талис объясняет тело Ренгамару.md',
            'Источники/Наработки сцен Талиса/Сцена бой с верзилой.md',
            'Источники/Сессия 16 — отчёт Гильдии, алхимия и призраки Собора.md',
            'Источники/Сессия 18 — Ворзех и тайны Пакта.md',
            'Источники/Логи сессий 1–13 и записки Талиса.md',
            'Источники/Записки Талиса о зельях, ч. 6.md',
            'Источники/Записки Талиса о зельях, ч. 7.md',
            'Источники/Талис — сверка добычи и запасов 22.11.2026.md',
        }
        self.assertEqual(resolved, expected)
        self.assertTrue(all((ROOT / path).is_file() for path in resolved))
        fragments = {urlsplit(target).fragment for target in targets
                     if 'Карточки' in unquote(target)}
        self.assertEqual(fragments, {'e055', 'e050', 'e036'})

    def test_catalog_registry_and_party_links_preserve_card_ids(self):
        import csv
        from document_paths import ELIXIR_CATALOG, ELIXIR_CATALOG_HTML, ELIXIR_REGISTRY, PARTY_GUIDE
        catalog = ROOT / ELIXIR_CATALOG
        page = ROOT / ELIXIR_CATALOG_HTML
        with (ROOT / ELIXIR_REGISTRY).open(encoding='utf-8-sig', newline='') as stream:
            records = list(csv.DictReader(stream))
        ids = {row['id'] for row in records}
        self.assertEqual(len(records), 205)
        self.assertEqual(len(ids), len(records))
        for row in records:
            self.assertEqual(row['карточка'], f"{ELIXIR_CATALOG}#{row['id']}")
        for document in (catalog, page):
            anchors = set(re.findall(r'id="(e\d+)"', document.read_text(encoding='utf-8')))
            self.assertEqual(anchors, ids)
        party = ROOT / PARTY_GUIDE
        targets = [target for target in markdown_targets(party.read_text(encoding='utf-8'))
                   if Path(unquote(urlsplit(target.strip('<>')).path)).name == catalog.name]
        self.assertEqual(len(targets), len(ids))
        self.assertEqual({urlsplit(target.strip('<>')).fragment for target in targets}, ids)
        self.assertTrue(all(local_target(party, target).resolve() == catalog for target in targets))

    def test_registry_csv_sources_are_repository_relative(self):
        import csv
        from question_registry import QUESTIONS_CSV
        with (ROOT / QUESTIONS_CSV).open(encoding='utf-8', newline='') as stream:
            records = list(csv.DictReader(stream))
        self.assertTrue(records)
        for record in records:
            self.assertTrue((ROOT / record['source']).is_file(), record['id'])

    def test_only_new_paths_exist(self):
        self.assertEqual(len(MIGRATIONS), len(NAMES))
        for item in MIGRATIONS:
            self.assertTrue((ROOT / item['new']).is_file(), item['new'])
            self.assertFalse((ROOT / item['old']).exists(), item['old'])

    def test_active_entrypoints_reference_new_paths(self):
        expected = {
            'AGENTS.md': ('docs/writing/WRITING.md', 'docs/writing/WRITING_QUICK.md'),
            'CLAUDE.md': ('docs/writing/WRITING.md', 'docs/writing/WRITING_QUICK.md'),
            'docs/architecture/context-budget.md': ('../writing/WRITING_QUICK.md',),
        }
        for path, targets in expected.items():
            source = ROOT / path
            links = markdown_targets(source.read_text(encoding='utf-8'))
            for target in targets:
                self.assertIn(target, links, path)
                self.assertTrue(local_target(source, target).is_file(), path)
        for item in MIGRATIONS:
            destination = ROOT / item['new']
            for path in item['consumers']:
                source = ROOT / path
                links = markdown_targets(source.read_text(encoding='utf-8'))
                resolved = [local_target(source, target) for target in links
                            if Path(unquote(urlsplit(target.strip().strip('<>')).path)).name == destination.name]
                self.assertIn(destination, [target.resolve() for target in resolved if target is not None], path)

    def test_no_broken_links_to_migrated_guides(self):
        broken = []
        for source in ROOT.rglob('*'):
            if not source.is_file() or '.git' in source.parts or source.suffix.lower() not in {'.md', '.html'}:
                continue
            text = source.read_text(encoding='utf-8')
            if not any(needle in text for needle in NEEDLES):
                continue
            targets = markdown_targets(text) if source.suffix == '.md' else []
            targets.extend(re.findall(r'\bhref=["\']([^"\']+)["\']', text))
            for target in targets:
                if not any(name in unquote(target) for name in NAMES):
                    continue
                path = local_target(source, target)
                if path is not None and path.name in NAMES and not path.is_file():
                    broken.append(f'{source.relative_to(ROOT)}: {target}')
                elif path is None:
                    # Immutable historical blob URLs remain valid. Moving a file
                    # must not silently break a link to a live branch in this repo.
                    url = urlsplit(target.strip().strip('<>'))
                    prefix = '/harana3737-dot/Alcemy/blob/'
                    decoded = unquote(url.path)
                    if url.netloc == 'github.com' and decoded.startswith(prefix):
                        ref_path = decoded[len(prefix):]
                        live_paths = [item['new'] for item in MIGRATIONS]
                        if (Path(ref_path).name in NAMES
                                and not any(ref_path.endswith('/' + new) for new in live_paths)
                                and not re.match(r'[0-9a-f]{40}/', ref_path)):
                            broken.append(f'{source.relative_to(ROOT)}: {target}')
        self.assertEqual(broken, [], '\n'.join(broken))

    def test_local_links_in_moved_guides(self):
        for item in MIGRATIONS:
            source = ROOT / item['new']
            name = item['new']
            if source.suffix.lower() != '.md':
                continue  # CSV fields preserve source-relative text and root-relative provenance.
            for target in markdown_targets(source.read_text(encoding='utf-8')):
                path = local_target(source, target)
                if path is not None and '…' not in target:
                    self.assertTrue(path.exists(), f'{name}: {target}')


    def test_moved_character_analysis_directory(self):
        manifest = json.loads((ROOT / 'docs/architecture/path-migrations-applied.json').read_text(encoding='utf-8'))
        for migration in manifest.get('directory_migrations', []):
            self.assertFalse((ROOT / migration['old']).exists(), migration['old'])
            destination = ROOT / migration['new']
            self.assertTrue(destination.is_dir(), migration['new'])
            self.assertTrue((destination / 'README.md').is_file(), migration['new'])
            for item in migration['relative_links']:
                source = ROOT / item['source']
                target = ROOT / item['target']
                self.assertTrue(target.exists(), item['target'])
                links = [local_target(source, value) for value in
                         markdown_targets(source.read_text(encoding='utf-8'))]
                self.assertIn(target.resolve(), [value.resolve() for value in links if value is not None],
                              f"{item['source']}: {item['target']}")


if __name__ == '__main__':
    unittest.main()
