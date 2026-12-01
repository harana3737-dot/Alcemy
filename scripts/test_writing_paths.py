"""Проверка первого переноса документации на полном дереве, без зависимости от Git."""
from pathlib import Path
import re
import unittest
from urllib.parse import unquote, urlsplit

from markdown_links import replace_links

ROOT = Path(__file__).resolve().parent.parent
NAMES = {'WRITING.md', 'WRITING_QUICK.md'}
DEST = ROOT / 'docs/writing'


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


class WritingPathsTests(unittest.TestCase):
    def test_reference_links_and_encoded_relative_paths(self):
        text = '[кратко](<../writing/WRITING_QUICK.md#смысл>)\n[полное]: ../writing/WRITING.md\n'
        targets = markdown_targets(text)
        self.assertEqual(len(targets), 2)
        source = ROOT / 'docs/architecture/context-budget.md'
        self.assertEqual(local_target(source, targets[0]).resolve(), DEST / 'WRITING_QUICK.md')
        self.assertEqual(local_target(source, targets[1]).resolve(), DEST / 'WRITING.md')
        self.assertIsNone(local_target(source, 'https://example.org/WRITING.md'))
        self.assertIsNone(local_target(source, '#anchor'))

    def test_only_new_paths_exist(self):
        for name in NAMES:
            self.assertTrue((DEST / name).is_file(), name)
            self.assertFalse((ROOT / name).exists(), name)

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

    def test_no_broken_links_to_migrated_guides(self):
        broken = []
        for source in ROOT.rglob('*'):
            if not source.is_file() or '.git' in source.parts or source.suffix.lower() not in {'.md', '.html'}:
                continue
            text = source.read_text(encoding='utf-8')
            if not any(name in text for name in NAMES):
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
                        if (Path(ref_path).name in NAMES and '/docs/writing/' not in ref_path
                                and not re.match(r'[0-9a-f]{40}/', ref_path)):
                            broken.append(f'{source.relative_to(ROOT)}: {target}')
        self.assertEqual(broken, [], '\n'.join(broken))

    def test_local_links_in_moved_guides(self):
        for name in NAMES:
            source = DEST / name
            for target in markdown_targets(source.read_text(encoding='utf-8')):
                path = local_target(source, target)
                if path is not None and '…' not in target:
                    self.assertTrue(path.exists(), f'{name}: {target}')


if __name__ == '__main__':
    unittest.main()
