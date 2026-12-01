"""Индекс покрывает все строки пяти неизменяемых боевых журналов."""
import unittest
from unittest.mock import patch

from battle_archive import ROOT, load_index, sections, read_verified, find, excerpt
from frozen_sources import FROZEN


class BattleArchiveTests(unittest.TestCase):
    def test_exact_coverage(self):
        journals = load_index()
        self.assertEqual([j['session'] for j in journals], [1, 3, 5, 9, 14])
        self.assertEqual({j['identity'] for j in journals},
                         {entry['identity'] for entry in FROZEN.values()})
        ids = []
        for journal in journals:
            _, lines = read_verified(ROOT, journal)
            self.assertEqual(journal['sections'], sections(journal['session'], lines))
            ids.extend(s['id'] for s in journal['sections'])
        self.assertEqual(len(ids), len(set(ids)))

    def test_metadata_lookup_does_not_read_journal(self):
        with patch('battle_archive.read_verified', side_effect=AssertionError('read')):
            hits = find('чешуйка', 5)
            self.assertEqual([h['id'] for h in hits], ['S05-L54'])
            self.assertEqual(find('нет такого заголовка'), [])

    def test_excerpt_reads_only_selected_lines(self):
        result = excerpt('S05-L54')
        self.assertIn('## Чешуйка спасает Талиса', result)
        self.assertNotIn('## Арбалетчик и Клара погибают', result)
        with self.assertRaises(ValueError):
            excerpt('missing')


if __name__ == '__main__':
    unittest.main()
