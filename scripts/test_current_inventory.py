"""Один источник запасов, сохранность снимка и ручных частей листа."""
from copy import deepcopy
import json
from pathlib import Path
import tempfile
import unittest

from current_inventory import ROOT, POINTER, SHEET, load, render_sheet, seed, snapshot_inputs, snapshot_path
from cards.helper import bag_discrepancies


class CurrentInventoryTests(unittest.TestCase):
    def test_pointer_resolves_without_reading_snapshot_and_validates_names(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / POINTER.parent).mkdir(parents=True)
            pointer = root / POINTER
            pointer.write_text(json.dumps({'snapshot': 'next.json'}), encoding='utf-8')
            expected = POINTER.parent / 'next.json'
            self.assertEqual(snapshot_path(root), expected)
            self.assertEqual(snapshot_inputs(root), {POINTER.as_posix(), expected.as_posix()})
            # A missing snapshot must remain visible as a dependency.
            self.assertFalse((root / expected).exists())
            with self.assertRaises(FileNotFoundError):
                load(root)
            for name in ('../old.json', 'folder/old.json', r'folder\old.json',
                         'C:old.json', 'current.json', 'old.txt', None, 42, [], 'bad\x00.json'):
                with self.subTest(name=name):
                    pointer.write_text(json.dumps({'snapshot': name}), encoding='utf-8')
                    with self.assertRaises(ValueError):
                        snapshot_path(root)
            pointer.write_text('{}', encoding='utf-8')
            with self.assertRaises(ValueError):
                snapshot_path(root)

    def test_seed_preserves_every_resource_and_does_not_mutate_snapshot(self):
        original = load()
        bag, mat = seed()
        expected = deepcopy(original['state']['mat'])
        expected['sparkConfirmed20261112'] = True
        self.assertEqual(bag, original['state']['bag'])
        self.assertEqual(mat, expected)
        bag.clear()
        mat['other'].clear()
        self.assertEqual(load(), original)

    def test_sheet_is_idempotent_and_matches_bag(self):
        before = (ROOT / SHEET).read_text()
        after = render_sheet(before)
        self.assertEqual(render_sheet(after), after)
        self.assertEqual(bag_discrepancies(after, seed()[0]), [])
        # Everything outside the three blocks and coin total is handwritten.
        for text in ('Происхождение и особые условия', 'Корневая метка', 'Заметки', 'История'):
            self.assertEqual(before.count(text), after.count(text))
        for name in ('Зерно Угасания', 'безопасных применений осталось 3'):
            self.assertIn(name, after)
        materials = seed()[1]
        has_spark = any(item['n'] == 'Искра заблудшей души'
                        for item in materials['other'] + materials['ess'])
        current = after.split('<!-- current-materials:start -->', 1)[1]
        current = current.split('<!-- current-materials:end -->', 1)[0]
        self.assertEqual('Искра заблудшей души' in current, has_spark)

    def test_sheet_preserves_relocated_battle_reference(self):
        from document_paths import VORDT_JOURNAL
        from test_migrated_paths import markdown_targets, local_target
        source = ROOT / SHEET
        rendered = render_sheet(source.read_text())
        targets = [local_target(source, target) for target in markdown_targets(rendered)]
        self.assertIn(ROOT / VORDT_JOURNAL, [target.resolve() for target in targets if target is not None])
        self.assertTrue((ROOT / VORDT_JOURNAL).is_file())

    def test_render_replaces_only_current_quantities(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            folder = root / POINTER.parent
            folder.mkdir(parents=True)
            (root / POINTER).write_text('{"snapshot":"test.json"}')
            data = load()
            data['state']['mat']['gold'] = 12.34
            data['state']['mat']['herbs'][0]['q'] = 91
            snapshot = folder / 'test.json'
            snapshot.write_text(json.dumps(data))
            unchanged = snapshot.read_bytes()
            after = render_sheet((ROOT / SHEET).read_text(), root)
            self.assertIn('Монеты: 12,34 зм', after)
            level = data['state']['mat']['herbs'][0]['l']
            self.assertIn(f'травы {level} ур. ×91', after)
            self.assertEqual(snapshot.read_bytes(), unchanged)
            (root / POINTER).write_text('{"snapshot":"../test.json"}')
            with self.assertRaises(ValueError):
                load(root)


if __name__ == '__main__':
    unittest.main()
