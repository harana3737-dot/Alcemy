"""Адресный граф: один контракт выходов, конкретные команды и порядок."""
from pathlib import Path
import unittest
from unittest.mock import patch

from build_graph import coalesce_builders, contract, dependencies, describe_graph, io, order_builders, published_outputs

ROOT = Path(__file__).resolve().parent.parent


class BuildGraphTests(unittest.TestCase):
    def test_real_file_edges_are_independent_of_command_order(self):
        inventory = ('scripts/current_inventory.py', '--write')
        sheet = ('scripts/master_html.py', 'Талис — лист персонажа')
        helper = ('scripts/cards/helper.py',)
        talis = ('scripts/session_kit.py', '--campaign', 'talis')
        shaerra = ('scripts/session_kit.py', '--campaign', 'shaerra')
        book = ('scripts/player_book.py',)
        commands = [book, sheet, helper, talis, shaerra, inventory]
        edges = dependencies(commands, ROOT)
        for consumer in (sheet, helper, talis, book):
            self.assertIn(inventory, edges[consumer])
        self.assertNotIn(inventory, edges[shaerra])
        ordered = order_builders(commands, ROOT)
        for consumer in (sheet, helper, talis, book):
            self.assertLess(ordered.index(inventory), ordered.index(consumer))
        self.assertEqual(contract(shaerra, ROOT).outputs,
                         {'Шаэрра/На игре.md', 'Шаэрра/На игре.json'})

    def test_rules_and_cards_and_master_pack(self):
        rules = ('scripts/rules_html.py',)
        cards = ('scripts/cards/gen.py',)
        master = ('scripts/cards/master_panel.py',)
        book = ('scripts/player_book.py',)
        package = ('scripts/master_pack.py',)
        economy = ('scripts/master_html.py', 'Экономика алхимии — для мастера')
        commands = [package, book, master, cards, economy, rules]
        edges = dependencies(commands, ROOT)
        self.assertIn(rules, edges[cards])
        self.assertIn(cards, edges[book])
        self.assertIn(rules, edges[master])
        self.assertTrue({master, economy, cards, rules} <= edges[package])
        self.assertNotIn(book, edges[package])
        ordered = order_builders(commands, ROOT)
        for consumer, producers in edges.items():
            for producer in producers:
                self.assertLess(ordered.index(producer), ordered.index(consumer))

    def test_partial_writers_wait_in_declared_order_and_readers_wait_for_both(self):
        catalog = ('scripts/elixir_catalog_review.py', '--write')
        party = ('scripts/party_kit_report.py', '--write')
        html = ('scripts/master_html.py', 'Группа — баффы и расходники')
        commands = [html, party, catalog]
        edges = dependencies(commands, ROOT)
        self.assertEqual(edges[party], {catalog})
        self.assertEqual(edges[catalog], set())
        self.assertEqual(edges[html], {catalog, party})
        self.assertEqual(order_builders(commands, ROOT), [catalog, party, html])

    def test_panel_coalesces_only_its_two_html_outputs(self):
        panel = ('scripts/cards/master_panel.py',)
        core = ('scripts/master_html.py', 'Алхимия Талиса — ядро правил')
        sample = ('scripts/master_html.py', 'Образец — кровь шахтёра')
        other = ('scripts/master_html.py', 'Для мастера — начни отсюда')
        commands = [core, other, sample, panel, other]
        self.assertEqual(coalesce_builders(commands, ROOT), [other, panel])
        self.assertEqual(coalesce_builders([core, sample], ROOT), [core, sample])
        self.assertEqual(published_outputs(commands, ROOT),
                         published_outputs(coalesce_builders(commands, ROOT), ROOT))

    def test_declared_session_inputs_are_campaign_specific(self):
        from session_kit import PLAN, SESSION19_LOG, SHAERRA_STATE
        talis = contract(('scripts/session_kit.py', '--campaign', 'talis'), ROOT)
        shaerra = contract(('scripts/session_kit.py', '--campaign', 'shaerra'), ROOT)
        self.assertTrue({PLAN, SESSION19_LOG} <= talis.reads)
        self.assertEqual(shaerra.reads, {SHAERRA_STATE})
        self.assertFalse(talis.reads & shaerra.reads)
        from campaign_library import INPUTS
        library = contract(('scripts/campaign_library.py',), ROOT)
        self.assertEqual(library.reads, set(INPUTS) | {'scripts/campaign_library_tpl.html', 'scripts/player_book.py'})

    def test_active_snapshot_is_a_direct_dependency_of_three_builders(self):
        from current_inventory import POINTER, snapshot_inputs
        inputs = snapshot_inputs(ROOT)
        self.assertIn(POINTER.as_posix(), inputs)
        self.assertEqual(len(inputs), 2)
        for command in (('scripts/current_inventory.py', '--write'),
                        ('scripts/cards/helper.py',),
                        ('scripts/session_kit.py', '--campaign', 'talis')):
            self.assertTrue(inputs <= contract(command, ROOT).reads)
        self.assertFalse(inputs & contract(('scripts/session_kit.py', '--campaign', 'shaerra'), ROOT).reads)

    def test_graph_explains_file_dependencies_and_release_order(self):
        inventory = ('scripts/current_inventory.py', '--write')
        helper = ('scripts/cards/helper.py',)
        craft = ('scripts/cards/craft_embed.py',)
        rows = describe_graph([inventory, craft, helper], ROOT)
        self.assertEqual(rows[-1]['outputs'], ['Помощник варки.html'])
        self.assertIn('Кампании/Талис/Материалы персонажа/Талис — лист персонажа.md', rows[-1]['reads'])
        self.assertEqual(rows[-1]['requires'], [
            {'command': inventory, 'files': ['Кампании/Талис/Материалы персонажа/Талис — лист персонажа.md'], 'release_order': False},
            {'command': craft, 'files': [], 'release_order': True},
        ])

    def test_unordered_partial_writers_and_duplicate_full_writers_are_errors(self):
        first, second = ('scripts/first.py',), ('scripts/second.py',)
        for reads in (['shared.md'], []):
            with self.subTest(reads=reads), patch('build_graph.contract', return_value=io(reads, ['shared.md'])):
                with self.assertRaisesRegex(ValueError, 'Конфликт выходов'):
                    order_builders([first, second], ROOT)

    def test_one_allowlist_from_commands(self):
        commands = [('scripts/cards/craft_embed.py',), ('scripts/cards/helper.py',),
                    ('scripts/cards/master_panel.py',), ('scripts/player_book.py',)]
        self.assertEqual(published_outputs(commands, ROOT),
                         {'Шпаргалка кузнеца.html', 'Шпаргалка свитков.html',
                          'Помощник варки.html', 'Пульт мастера.html',
                          'Правила/Телессия/Алхимия/Алхимия Талиса — ядро правил.html', 'Кампании/Талис/Материалы кампании/Образец — кровь шахтёра.html',
                          'Для игрока — книга алхимии.html'})
        self.assertEqual(published_outputs([], ROOT), set())
        with self.assertRaisesRegex(ValueError, 'Нет контракта'):
            published_outputs([('scripts/unknown.py',)], ROOT)

    def test_question_registry_contract_uses_canonical_outputs(self):
        from question_registry import OUTPUTS, QUEUE, JOURNAL, LEGACY, LEGACY_APPENDIX
        info = contract(('scripts/question_registry.py', '--write'), ROOT)
        self.assertEqual(info.outputs, set(OUTPUTS))
        self.assertTrue({QUEUE, JOURNAL, LEGACY, LEGACY_APPENDIX} <= info.reads)
        self.assertEqual(set(OUTPUTS), {'docs/development/questions.csv', 'docs/development/STATUS.md'})

    def test_relocated_html_output_uses_document_manifest(self):
        command = ('scripts/master_html.py', 'Группа — баффы и расходники')
        self.assertEqual(contract(command, ROOT).outputs,
                         {'Дополнительные материалы/Группа — баффы и расходники.html'})


if __name__ == '__main__':
    unittest.main()
