"""Пользовательские ответы и маршрутизация справки Талиса."""
import unittest

from check_all import scoped_plan, select_scope
from session_kit import ROOT, SCROLL_VIEW, SESSION19_LOG, matching_blocks, shaerra, talis


class SessionKitTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.kit = talis(ROOT)

    def test_recipe_by_alias(self):
        match, = matching_blocks(self.kit, 'ПАУЧЬЕ лазание')
        self.assertEqual(match['id'], 'spider')
        for result in ('СЛ 12', 'СЛ 14', '**5** и **7**', '2 лечебных трав II', 'Движение II', '2 ч'):
            self.assertIn(result, match['text'])

    def test_other_common_queries(self):
        for query, expected in [('лаэль чернил', '**+15**'), ('узел чувства', 'СЛ **13**'),
                                ('Цепкая хватка', 'СЛ 12'), ('фаэнон', '+9/+12')]:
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

    def test_campaign_search_isolation(self):
        kit = shaerra(ROOT)
        self.assertEqual(matching_blocks(kit, 'Какие руны сейчас у Шаэрры?')[0]['id'], 'runes')
        self.assertEqual(matching_blocks(kit, 'Кто сейчас хранит железную флягу?')[0]['id'], 'party')
        self.assertEqual(matching_blocks(kit, 'Лаэль чернила'), [])

    def test_routes_for_source_changes(self):
        for path in (SESSION19_LOG, str(SCROLL_VIEW)):
            builders, _, _, outputs = scoped_plan(select_scope([path]), ROOT, [path])
            self.assertIn(('scripts/session_kit.py', '--campaign', 'talis'), builders)
            self.assertIn('На игре.json', outputs)


if __name__ == '__main__':
    unittest.main()
