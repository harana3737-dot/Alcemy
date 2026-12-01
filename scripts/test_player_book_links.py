"""Вложенные источники книги: ссылки без смены прежнего вывода."""
import unittest
from player_book import Renderer, inline


class PlayerBookLinkTests(unittest.TestCase):
    def test_relative_reference_maps_to_same_embedded_document(self):
        before = '[Правила](Правила/Телессия/Алхимия/Алхимия Талиса — ядро правил.md)'
        after = '[Правила](<../../../Правила/Телессия/Алхимия/Алхимия%20Талиса%20—%20ядро%20правил.md>)'
        self.assertEqual(inline(before), inline(after, source_dir='Кампании/Талис/Планы'))
        self.assertIn('href="#doc-core"', inline(after, source_dir='Кампании/Талис/Планы'))

    def test_unembedded_paths_and_fragments_keep_repository_reference(self):
        before = '[Источник](Источники/лог.md#раздел)'
        after = '[Источник](../../../Источники/лог.md#раздел)'
        self.assertEqual(inline(before), inline(after, source_dir='Кампании/Талис/Планы'))

    def test_external_and_local_anchor_remain_unchanged(self):
        for text in ('[Ссылка](https://example.org/a)', '[Якорь](#doc-plan)'):
            self.assertEqual(inline(text), inline(text, source_dir='Кампании/Талис/Планы'))

    def test_relocated_plan_is_still_an_internal_book_link(self):
        from document_paths import RESEARCH_PLAN
        self.assertEqual(inline(f'[План]({RESEARCH_PLAN})'), '<a href="#doc-plan">План</a>')

    def test_future_notes_links_preserve_book_targets(self):
        from document_paths import FUTURE_NOTES, RESEARCH_PLAN
        self.assertEqual(inline(f'[Заметки]({FUTURE_NOTES})'), '<a href="#doc-future">Заметки</a>')
        self.assertEqual(inline(f'[План]({RESEARCH_PLAN})'),
                         inline('[План](Талис — план исследований.md)', source_dir='Кампании/Талис/Планы'))
        self.assertEqual(inline('[Карточка](Правила/Телессия/Алхимия/Карточки%20эликсиров.md#e055)'),
                         inline('[Карточка](../../../Правила/Телессия/Алхимия/Карточки%20эликсиров.md#e055)', source_dir='Кампании/Талис/Планы'))

    def test_nested_renderer_uses_context_in_all_blocks(self):
        before = '[Правила](Правила/Телессия/Алхимия/Алхимия Талиса — ядро правил.md)'
        after = '[Правила](<../../../Правила/Телессия/Алхимия/Алхимия Талиса — ядро правил.md>)'
        lines = ['## {}', '', '| {} |', '| --- |', '| {} |', '', '> {}', '', '- {}', '', '{}']
        def render(target, source_dir=None):
            return Renderer('doc-test', source_dir=source_dir).render(
                [line.replace('{}', target) for line in lines])
        self.assertEqual(render(before), render(after, 'Кампании/Талис/Планы'))


if __name__ == '__main__':
    unittest.main()
