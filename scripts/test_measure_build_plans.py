"""Benchmarks must address the same actual source before and after moves."""
import json
from pathlib import Path
import tempfile
import unittest

from measure_build_plans import resolve_case_path


class MeasureBuildPlansTests(unittest.TestCase):
    def test_existing_source_and_relocated_source(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            old = 'Бой с Вордтом — журнал.md'
            new = 'Кампании/Талис/Боевые журналы/' + old
            (root / old).touch()
            self.assertEqual(resolve_case_path(root, old), old)
            manifest = root / 'docs/architecture/path-migrations-applied.json'
            manifest.parent.mkdir(parents=True)
            manifest.write_text(json.dumps({'migrations': [{'old': old, 'new': new}]}))
            (root / new).parent.mkdir(parents=True)
            (root / old).rename(root / new)
            self.assertEqual(resolve_case_path(root, old), new)
            (root / new).unlink()
            with self.assertRaises(ValueError):
                resolve_case_path(root, old)

    def test_cycle_is_not_a_valid_input(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            manifest = root / 'docs/architecture/path-migrations-applied.json'
            manifest.parent.mkdir(parents=True)
            manifest.write_text(json.dumps({'migrations': [{'old': 'a.md', 'new': 'b.md'},
                                                              {'old': 'b.md', 'new': 'a.md'}]}))
            with self.assertRaises(ValueError):
                resolve_case_path(root, 'a.md')


if __name__ == '__main__':
    unittest.main()
