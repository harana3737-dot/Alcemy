"""Пользовательские ответы и маршрутизация справки Талиса."""
import json
import subprocess
import sys
import unittest
from unittest.mock import patch

from check_all import scoped_plan, select_scope
from session_kit import ROOT, SCROLL_VIEW, SESSION19_LOG, matching_blocks, shaerra, talis


class SessionKitTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.kit = talis(ROOT)

    def test_prebuilt_search_does_not_import_catalog_or_rules(self):
        code = (
            "import sys, runpy; "
            "sys.argv = ['session_kit', '--campaign', 'shaerra', '--find', 'руны']; "
            "try_code = 'try:\\n runpy.run_module(\\"session_kit\\", run_name=\\"__main__\\")\\nexcept SystemExit as e:\\n assert e.code == 0'; "
            "exec(try_code); "
            "assert 'cards.cards_data' not in sys.modules; "
            "assert 'rules_data' not in sys.modules"
        )
        result = subprocess.run([sys.executable, '-B', '-c', code],
                                cwd=ROOT / 'scripts', capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('Текущие руны', result.stdout)

    def test_build_uses_one_loaded_snapshot(self):
        from current_inventory import load
        with patch('session_kit.load', wraps=load) as read, \
                patch('current_inventory.load', side_effect=AssertionError('повторное чтение')):
            self.assertEqual(talis(ROOT), self.kit)
        read.assert_called_once()

    def test_recipe_by_alias(self):
        match, = matching_blocks(self.kit, 'ПАУЧЬЕ лазание')
        self.assertEqual(match['id'], 'spider')
        for result in ('СЛ 12', 'СЛ 14', '**5** и **7**', '2 лечебных трав II', 'Движение II', '2 ч'):
            self.assertIn(result, match['text'])

    def test_other_common_queries(self):
        for query, expected in [('лаэль чернил', '**+15**'), ('узел чувства', 'СЛ **13**'),
                                ('Цепкая хватка', 'СЛ 12'), ('кузня Фаэнона', '+9/+12')]:
            with self.subTest(query=query):
                match, = matching_blocks(self.kit, query)
                self.assertIn(expected, match['text'])
        self.assertEqual(matching_blocks(self.kit, 'несуществующий рецепт'), [])

    def test_natural_questions(self):
        queries = [
            ('Сколько у Лаэля с качественными чернилами?', 'inscription-ink'),
            ('У Фаэнона сколько на ковку в хорошей кузнице?', 'forge'),
            ('Какая СЛ переработки эссенции третьего уровня?', 'essence-refining'),
            ('Сколько трав нужно на Паука?', 'spider'),
            ('Сколько ещё практики до третьего мастерства?', 'research'),
            ('Сколько действует Паук и занимает ли концентрацию?', 'spider'),
            ('Левитация, какая СЛ первой варки?', 'levitation'),
            ('Какой у Талиса спас Тела и есть ли преимущество?', 'talis-saves'),
            ('Бонус Фаэнона на огранку по Интеллекту за ювелирным столом?', 'jewelry'),
            ('Можно ли сразу исследовать лечение 3.3?', 'recipe-knowledge'),
            ('У меня есть Тело II для варки?', 'materials'),
            ('Сколько у меня осталось трав второго уровня и денег?', 'materials'),
        ]
        for query, expected in queries:
            with self.subTest(query=query):
                matches = matching_blocks(self.kit, query)
                self.assertTrue(matches)
                self.assertEqual(matches[0]['id'], expected)
        self.assertEqual(matching_blocks(self.kit, 'Сколько и когда?'), [])
        self.assertEqual(matching_blocks(self.kit, 'неизвестная квазимолекула'), [])

    def test_reference_content(self):
        blocks = {item['id']: item['text'] for item in self.kit['blocks']}
        self.assertIn('Алхимическая концентрация (§8.9): да', blocks['spider'])
        self.assertIn('1 час', blocks['spider'])
        self.assertIn('СЛ 14', blocks['levitation'])
        self.assertIn('Телосложение +6', blocks['talis-saves'])
        self.assertIn('преимущество', blocks['talis-saves'])
        self.assertIn('| Интеллект +2 | +6 | +7 | +9 |', blocks['jewelry'])
        self.assertIn('не подтверждены', blocks['jewelry'])
        self.assertIn('две обычные дозы без дополнительных свойств', blocks['kinetic-surge'])
        self.assertIn('Для II уровня СЛ 12', blocks['essence-refining'])
        self.assertIn('Ж-153', blocks['recipe-knowledge'])
        self.assertIn('1.1 → 2.2 → 3.3', blocks['recipe-knowledge'])

    def test_campaign_search_isolation(self):
        kit = shaerra(ROOT)
        self.assertEqual(matching_blocks(kit, 'Какие руны сейчас у Шаэрры?')[0]['id'], 'runes')
        self.assertEqual(matching_blocks(kit, 'Кто сейчас хранит железную флягу?')[0]['id'], 'party')
        self.assertEqual(matching_blocks(kit, 'Лаэль чернила'), [])

    def test_query_benchmark(self):
        fixture = json.loads((ROOT / 'docs/architecture/session-query-benchmark.json').read_text())
        kits = {'talis': self.kit, 'shaerra': shaerra(ROOT)}
        new_blocks = {'jewelry-natural': 'jewelry', 'levitate-natural': 'levitation',
                      'heal-next': 'recipe-knowledge', 'save-natural': 'talis-saves'}
        for case in fixture['cases']:
            with self.subTest(case=case['id']):
                matches = matching_blocks(kits[case['campaign']], case['query'])
                self.assertTrue(matches)
                expected = new_blocks.get(case['id'], case['expected_block'])
                self.assertEqual(matches[0]['id'], expected)

    def test_routes_for_source_changes(self):
        for path in (SESSION19_LOG, str(SCROLL_VIEW)):
            builders, _, _, outputs = scoped_plan(select_scope([path]), ROOT, [path])
            self.assertIn(('scripts/session_kit.py', '--campaign', 'talis'), builders)
            self.assertIn('На игре.json', outputs)


if __name__ == '__main__':
    unittest.main()
