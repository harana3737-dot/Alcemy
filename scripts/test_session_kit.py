"""Пользовательские ответы и маршрутизация справки Талиса."""
import unittest

from check_all import scoped_plan, select_scope
from session_kit import ROOT, SCROLL_VIEW, SESSION19_LOG, matching_blocks, talis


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

    def test_routes_for_source_changes(self):
        for path in (SESSION19_LOG, str(SCROLL_VIEW)):
            builders, _, _, outputs = scoped_plan(select_scope([path]), ROOT, [path])
            self.assertIn(('scripts/session_kit.py', '--campaign', 'talis'), builders)
            self.assertIn('На игре.json', outputs)


if __name__ == '__main__':
    unittest.main()
