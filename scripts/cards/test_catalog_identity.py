"""Regression for stable card identity; historical fixture is not a live catalogue."""
import json
from pathlib import Path
import unittest
from unittest.mock import patch

import cards_model
from cards_data import C, CUT_CHARGES

BASELINE = json.loads((Path(__file__).resolve().parents[2] /
                       'docs/architecture/catalog-identity-baseline.json').read_text(encoding='utf-8'))
RETIRED = {'e013', 'e049', 'e051', 'e052', 'e053', 'e090',
           'e104', 'e105', 'e155', 'e157', 'e168', 'e182'}


class StableIdentityTests(unittest.TestCase):
    def test_explicit_ids_and_reserved_ids(self):
        ids = [c['id'] for c in C + CUT_CHARGES]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertTrue(RETIRED <= {c['id'] for c in CUT_CHARGES})
        self.assertFalse(RETIRED & {c['id'] for c in C})

    def test_historical_identity(self):
        # Any intentional rename/reclassification/retirement must add a reviewed
        # migration policy; never rewrite the historical fixture to hide it.
        prepared = {c['id']: c for c in cards_model.prepare_cards()}
        self.assertEqual(len(BASELINE['rows']), BASELINE['expected_count'])
        for card_id, name, level, cls, formula in BASELINE['rows']:
            with self.subTest(card_id=card_id):
                c = prepared[card_id]
                self.assertEqual((c['name'], c['lvl'], cards_model.CLS[c['cls']], c['fam']),
                                 (name, level, cls, formula))

    def test_reorder_preserves_full_prepared_catalogue(self):
        expected = cards_model.ordered_cards(cards_model.prepare_cards())
        with patch.object(cards_model, 'RAW_C', list(reversed(C))):
            actual = cards_model.ordered_cards(cards_model.prepare_cards())
        self.assertEqual(actual, expected)

    def test_prepared_cards_are_independent(self):
        first = cards_model.prepare_cards()
        second = cards_model.prepare_cards()
        first[0]['id'] = 'changed'
        self.assertNotEqual(first[0]['id'], second[0]['id'])
        self.assertEqual(second[0]['id'], C[0]['id'])


if __name__ == '__main__':
    unittest.main()
