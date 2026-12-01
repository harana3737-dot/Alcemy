"""Подтверждённые максимумы и их представление в листе Талиса."""
from copy import deepcopy
from pathlib import Path
import unittest

from party_profile import alchemy_values, combat_limits, load_profile, render_talis_profile
from rules_data import MB
from document_paths import TALIS_SHEET

SHEET = (Path(__file__).resolve().parents[2] / TALIS_SHEET).read_text()
PROFILE = load_profile()


class CombatLimitsTest(unittest.TestCase):
    def test_numbers_follow_profile_in_sheet_and_helper(self):
        profile = deepcopy(PROFILE)
        profile['talis']['combat']['hp'] = 50
        profile['talis']['combat']['costs']['1'] = 9
        profile['talis']['alchemy']['intelligence'] = 1
        limits = combat_limits(profile)
        rendered = render_talis_profile(SHEET, profile, MB)
        self.assertEqual(limits['hp'], 50)
        self.assertEqual(limits['costs'][1], 9)
        self.assertIn('- Хиты 50,', rendered)
        self.assertIn('1-й уровень — 9 единиц', rendered)
        self.assertIn('общий бонус **+8**', rendered)
        self.assertEqual(alchemy_values(profile, MB)['ordinary_bonus'], 6)

    def test_new_slot_circle_requires_confirmation(self):
        profile = deepcopy(PROFILE)
        profile['talis']['combat']['level'] = 7
        with self.assertRaisesRegex(ValueError, 'подтверждения'):
            combat_limits(profile)

    def test_level5_has_third_circle_slots(self):
        limits = combat_limits(PROFILE)
        self.assertEqual(limits['slots'], {'1': 4, '2': 3, '3': 2})
        self.assertEqual((limits['sp'], limits['meta']), (5, 2))
        self.assertEqual(render_talis_profile(SHEET, PROFILE, MB), SHEET)

    def test_invalid_pool_and_missing_cost_stop_build(self):
        for change in ({'sp': -1}, {'costs': {'1': 2}}):
            profile = deepcopy(PROFILE)
            profile['talis']['combat'].update(change)
            with self.assertRaises(ValueError):
                combat_limits(profile)


if __name__ == '__main__':
    unittest.main()
