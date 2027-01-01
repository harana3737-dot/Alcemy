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

    def test_nested_plan_links_rebase_without_changing_markup(self):
        from markdown_links import rebase_links
        from pathlib import Path
        from session_kit import PLAN
        source = '[Лог](<../../../Источники/лог.md#раздел>) · [Снимок](../../../Источники/a%20b.json) · [Якорь](#test) · [Внешняя](https://example.org/a)'
        expected = '[Лог](<Источники/лог.md#раздел>) · [Снимок](Источники/a%20b.json) · [Якорь](#test) · [Внешняя](https://example.org/a)'
        self.assertEqual(rebase_links(source, Path(PLAN).parent), expected)

    def test_prebuilt_search_does_not_import_catalog_or_rules(self):
        code = """
import runpy
import sys
sys.argv = ['session_kit', '--campaign', 'shaerra', '--find', 'руны']
try:
    runpy.run_module('session_kit', run_name='__main__')
except SystemExit as error:
    assert error.code == 0
assert 'cards.cards_data' not in sys.modules
assert 'rules_data' not in sys.modules
"""
        result = subprocess.run([sys.executable, '-B', '-c', code],
                                cwd=ROOT / 'scripts', capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('Текущие руны', result.stdout)

    def test_party_reference_follows_profile(self):
        from cards.craft_embed import standalone
        from cards.party_profile import load_profile, render_faenon_craft_reference
        from current_inventory import SHEET
        from rules_data import MB
        profile = load_profile(ROOT)
        sheet = (ROOT / SHEET).read_text()
        self.assertEqual(render_faenon_craft_reference(sheet, profile, MB), sheet)
        profile['lael']['inscription']['intelligence'] += 1
        profile['faenon']['forge']['attributes']['str'] += 1
        with patch('cards.party_profile.load_profile', return_value=profile), \
                patch('cards.craft_embed.load_profile', return_value=profile):
            blocks = {entry['id']: entry['text'] for entry in talis(ROOT)['blocks']}
            self.assertIn('**+12**', blocks['inscription-ink'])
            self.assertIn('Сила +10/+13', blocks['forge'])
            self.assertIn('| Сила +6 (с поясом) | +10 | +11 | +13 |', blocks['jewelry'])
            rendered = render_faenon_craft_reference(sheet, profile, MB)
            self.assertIn('| Сила +6 (с поясом) | +10 | +11 | +13 |', rendered)
            self.assertIn('Сила +10/+13', rendered)
            self.assertEqual(render_faenon_craft_reference(rendered, profile, MB), rendered)
            changed = [(a, b) for a, b in zip(sheet.splitlines(), rendered.splitlines()) if a != b]
            self.assertEqual(len(changed), 2)
            self.assertTrue(all(a.startswith(('| Сила ', 'Для кузнечного дела')) for a, _ in changed))
            self.assertIn('id="base" type="number" value="9"', standalone(ROOT, 'Шпаргалка свитков.html'))
            self.assertIn('id="ab" type="number" value="6"', standalone(ROOT, 'Шпаргалка кузнеца.html'))

    def test_build_uses_one_loaded_snapshot(self):
        from current_inventory import load
        with patch('session_kit.load', wraps=load) as read, \
                patch('current_inventory.load', side_effect=AssertionError('повторное чтение')):
            self.assertEqual(talis(ROOT), self.kit)
        read.assert_called_once()

    def test_research_follows_current_snapshot_not_historical_plan(self):
        from copy import deepcopy
        from current_inventory import load

        snapshot = deepcopy(load(ROOT))
        tracks = {track['id']: track for track in snapshot['tracks']}
        tracks['mastery-2-3']['current'] = 13.25
        tracks['formula-body-common'].update(current=3, done=True)
        snapshot['state']['mat']['gold'] = 999
        with patch('session_kit.load', return_value=snapshot):
            blocks = {item['id']: item['text'] for item in talis(ROOT)['blocks']}
        research = blocks['research']
        self.assertIn('Мастерство 2 → 3: практика **13,25/15**, осталось **1,75**.', research)
        self.assertIn('Формула «Эликсир Тела», обычная: **3/3** — завершено.', research)
        self.assertNotIn('151,78', research)
        self.assertNotIn('день 20', research)
        self.assertNotIn('Шаг сквозь туман', research)
        self.assertIn('Кошелёк — 999 зм.', blocks['materials'])
        self.assertIn('Кошелёк и материалы', research)

    def test_research_missing_tracks_does_not_invent_progress(self):
        from session_kit import research_reference

        self.assertIn('В снимке нет треков', research_reference({}))
        data = {'tracks': [{'id': 'new', 'name': 'Мастерство 3 → 4',
                            'group': 'mastery'}]}
        self.assertIn('прогресс не указан — статус завершения не указан',
                      research_reference(data))

    def test_block_references_match_published_pages(self):
        from session_search import block_references
        from session_kit import outputs
        for campaign in ('talis', 'shaerra'):
            page, index = outputs(campaign)
            markdown = (ROOT / page).read_text()
            data = json.loads((ROOT / index).read_text())
            refs = block_references(data, markdown)
            self.assertEqual([r['id'] for r in refs], [b['id'] for b in data['blocks']])
            for ref, item in zip(refs, data['blocks']):
                self.assertEqual(ref['text_bytes'], len(item['text'].encode('utf-8')))
                self.assertEqual(markdown.splitlines()[ref['start_line'] - 1],
                                 '## ' + item['title'])
            self.assertEqual(block_references(data, markdown, data['blocks'][-1:]), refs[-1:])

    def test_block_references_reject_ambiguous_or_stale_text(self):
        from session_search import block_references
        data = {'blocks': [{'id': 'a', 'title': 'Проверка', 'text': 'Текст'}]}
        page = '# Справка\n\n## Проверка\n\nТекст\n'
        self.assertEqual(block_references(data, page)[0]['start_line'], 3)
        for bad in (page.replace('Текст', 'Изменено'), page + '\n## Проверка\n',
                    page + 'Лишняя строка\n'):
            with self.subTest(page=bad), self.assertRaises(ValueError):
                block_references(data, bad)

    def test_refs_cli_returns_only_references(self):
        result = subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/session_kit.py'),
                                 '--campaign', 'talis', '--refs', '--block', 'spider'],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        data = json.loads(result.stdout)
        self.assertEqual(data['path'], 'На игре.md')
        ref, = data['blocks']
        self.assertEqual(ref['id'], 'spider')
        self.assertNotIn('text', ref)
        self.assertIn('created', data)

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

    def test_campaign_sections(self):
        blocks = {b['id']: b['text'] for b in self.kit['blocks']}
        self.assertIn('Лаборатория', blocks['work'])
        self.assertIn('sheet', {b['id'] for b in shaerra(ROOT)['blocks']})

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
