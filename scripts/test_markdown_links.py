"""Сохраняем различия рендереров при общем разборе ссылок."""
import unittest
from markdown_links import rebase_links, replace_links
from master_html import render_inline
from player_book import inline


class MarkdownLinksTests(unittest.TestCase):
    def test_nested_parentheses_and_adjacent_links(self):
        text = '[один](a(b).md) [два](#якорь)'
        self.assertEqual(replace_links(text, lambda m: m[2]), 'a(b).md #якорь')

    def test_empty_target_is_an_explicit_policy(self):
        self.assertEqual(replace_links('[текст]()', lambda m: 'ссылка'), '[текст]()')
        self.assertEqual(replace_links('[текст]()', lambda m: 'ссылка', empty_targets=True), 'ссылка')

    def test_renderers_keep_their_link_policy(self):
        self.assertIn('href="другой.html"', render_inline('[текст](другой.md)', lambda _: 'другой.html'))
        self.assertNotIn('<a ', inline('[текст](другой.md)'))
        self.assertEqual(inline('`[текст](#x)`'), '<code>[текст](#x)</code>')

    def test_rebase_preserves_anchors_queries_and_encoded_names(self):
        text = '[План](<Талис — план.md#раздел>) [Карточка](../../../Карточки%20эликсиров.md?x=1#e055)'
        self.assertEqual(rebase_links(text, 'Кампании/Талис/Планы'),
                         '[План](<Кампании/Талис/Планы/Талис — план.md#раздел>) [Карточка](Карточки%20эликсиров.md?x=1#e055)')

    def test_rebase_keeps_external_and_same_document_links(self):
        text = '[Сайт](https://example.org/a) [Якорь](#раздел) [Запрос](?page=2) [Абсолютный](/a.md) [Почта](mailto:a@example.org)'
        self.assertEqual(rebase_links(text, 'Кампании/Талис/Планы'), text)

    def test_rebase_round_trip_for_plan_documents(self):
        text = '[План](Кампании/Талис/Планы/Талис — план.md) [Источник](Источники/лог.md#раздел) ![Карта](Источники/карта.png)'
        folder = 'Кампании/Талис/Планы'
        moved = rebase_links(text, '.', folder)
        self.assertEqual(rebase_links(moved, folder), text)
