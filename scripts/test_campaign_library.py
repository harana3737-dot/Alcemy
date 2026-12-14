import unittest
from pathlib import Path
from campaign_library import ROOT, LOGS, STORY, INPUTS, NOTES, APPROVED_STORIES, SESSIONS, records, sections, render, story_copy


class CampaignLibraryTest(unittest.TestCase):
    def test_frozen_material_identity_survives_relocation(self):
        import hashlib
        from unittest.mock import patch
        from frozen_sources import FROZEN, material_id
        for path, entry in FROZEN.items():
            item = next(item for item in records() if item['source'] == path)
            title, context = item['title'], item['context']
            expected = hashlib.sha256(f'{entry["identity"]}:{context}:{title}'.encode()).hexdigest()[:12]
            self.assertEqual(item['id'], expected)
            moved = 'Кампании/Талис/Сессии/' + Path(path).name
            with patch.dict(FROZEN, {moved: entry}):
                self.assertEqual(material_id(moved, context, title), expected)

    def test_vordt_links_to_embedded_session(self):
        from document_paths import VORDT_JOURNAL
        items = records()
        journal = next(item for item in items if item['source'] == VORDT_JOURNAL)
        page = render(items)
        self.assertIn('href="#S14"', page.split(f'id="material-{journal["id"]}"', 1)[1].split('</article>', 1)[0])
        self.assertIn('../../../Источники/Сессия%2014', journal['text'])

    def test_original_text_and_boundaries(self):
        items = records()
        self.assertEqual({item['source'] for item in items} |
                         {item['reader_source'] for item in items if 'reader_source' in item} |
                         {NOTES}, INPUTS)
        self.assertEqual(len({item['id'] for item in items}), len(items))
        self.assertEqual([item['title'] for item in items if item['category'] == 'Логи'],
                         [f'Сессия {i}' for i in range(1, 21)])
        self.assertEqual(sum(item['category'] == 'Опорные диалоги' for item in items), 6)
        for item in items:
            source = (ROOT/item['source']).read_text(encoding='utf-8')
            self.assertIn(item['text'], source)
        logs = [item for item in items if item['source'] == LOGS]
        for left, right in zip(logs, logs[1:]):
            self.assertEqual(left['line'] + len(left['text'].splitlines()), right['line'])
        self.assertNotIn('### Заметки Талиса', next(item['text'] for item in logs if item['title'] == 'Сессия 2'))
        self.assertIn('#### Дополнение:', next(item['text'] for item in logs if item['title'] == 'Сессия 4'))
        story = [item for item in items if item['source'] == STORY]
        self.assertEqual(sum(item['title'] == 'Разговор 1' for item in story), 2)
        self.assertEqual(len({item['context'] for item in story if item['title'] == 'Разговор 1'}), 2)

    def test_labels_summaries_and_story_parts(self):
        items = records()
        labels = [item['label'] for item in items]
        self.assertEqual(len(set(labels)), len(labels))
        self.assertEqual([item['label'] for item in items if item['category'] == 'Логи'],
                         [f'S{i:02d}' for i in range(1, 21)])
        self.assertTrue(all(item['summary'] for item in items if item['category'] == 'Логи'))
        parts = [item for item in items if item['title'].startswith('Расширенный рассказ')]
        self.assertEqual([item['label'] for item in parts], ['КВ2', 'КВ3', 'КВ4'])
        self.assertTrue(parts[0]['text'].startswith('## Расширенный рассказ'))
        whole = ''.join(item['text'] for item in parts)
        self.assertIn(whole, (ROOT/STORY).read_text(encoding='utf-8'))
        self.assertTrue(whole.rstrip().endswith(parts[-1]['text'].rstrip()))
        self.assertIn('S09', next(item['note'] for item in items if item['title'] == 'Записки Талиса о зельях, ч. 5'))
        # Источник содержит сначала библиотеку, потом Йахно, но
        # читательские ОД4/ОД5 идут по времени — без изменения текста и ID.
        disguised = [i for i in items if i['category'] == 'Опорные диалоги'
                     and i['context'] == 'Разговоры Талиса и Аэлитриакса в личине других людей']
        self.assertEqual([(i['label'], i['title']) for i in disguised],
                         [('ОД4', 'Разговор 2'), ('ОД5', 'Разговор 1'), ('ОД6', 'Разговор 3')])
        self.assertIn('Йахно', disguised[0]['text'])
        self.assertIn('Шум библиотеки', disguised[1]['text'])
        # Адреса вычисляются по актуальным заголовкам, а не фиксируются
        # в числах, которые устаревают после литературной правки.
        source_lines, headings = sections((ROOT/STORY).read_text(encoding='utf-8'))
        group = next(start for start, level, title in headings
                     if level == 2 and title == 'Разговоры Талиса и Аэлитриакса в личине других людей')
        group_end = next(start for start, level, _ in headings if start > group and level == 2)
        dialogue_lines = {title: start + 1 for start, level, title in headings
                          if group < start < group_end and level == 3}
        self.assertEqual([i['line'] for i in disguised],
                         [dialogue_lines[title] for title in ('Разговор 2', 'Разговор 1', 'Разговор 3')])
        for item in [i for i in items if i['source'] == STORY]:
            start = item['line'] - 1
            end = start + len(item['text'].splitlines())
            self.assertEqual(item['text'], ''.join(source_lines[start:end]))
        self.assertTrue(parts[1]['text'].startswith('После этого Томас продолжал жить'))
        self.assertTrue(parts[2]['text'].startswith('Первые месяцы превратились для Талиса в ад'))
        for left, right in zip(parts, parts[1:]):
            self.assertEqual(left['line'] + len(left['text'].splitlines()), right['line'])

    def test_approved_story_cards_keep_original_ids_and_source(self):
        import hashlib
        items = records()
        for label, approved_path in APPROVED_STORIES.items():
            item = next(i for i in items if i['label'] == label)
            self.assertEqual(item['category'], 'Логи')
            source = LOGS if int(label[1:]) <= 13 else SESSIONS[int(label[1:])-14][0]
            self.assertEqual(item['source'], source)
            self.assertEqual(item['reader_source'], approved_path)
            self.assertEqual(item['reader_text'], (ROOT/approved_path).read_text(encoding='utf-8'))
            self.assertEqual(item['technical_text'], item['text'])
            self.assertEqual(
                item['id'],
                hashlib.sha256(f'{source}::{item["title"]}'.encode()).hexdigest()[:12],
            )
            rendered = render([item])
            self.assertIn('Исторический авторский лог', rendered)
            self.assertIn('copy-original', rendered)
            self.assertIn('Скопировать', rendered)

    def test_blind_story_copy(self):
        self.assertEqual(set(APPROVED_STORIES), {
            'S04', 'S05', 'S06', 'S07', 'S08', 'S09',
            'S11', 'S12', 'S13', 'S14', 'S15', 'S16',
        })
        for item in records():
            if item['category'] != 'Логи':
                self.assertNotIn('copy_text', item)
                continue
            copied = item['copy_text']
            self.assertNotRegex(copied, r'(?i)https?://|www\.|github(?:usercontent)?\.com/|\]\(')
            if item.get('reader_source'):
                self.assertNotIn('Примечания к источникам', copied)
                self.assertNotIn('Читательская редакция 11.12.2026. Основа', copied)
                body = item['reader_text'].split('Примечания к источникам', 1)[0]
                self.assertTrue(copied.startswith(body.splitlines()[0]))
                self.assertGreater(len(copied), len(body) * 0.90)
        sample = ('# Сессия 99\n\n— [Реплика](https://github.com/o/r/blob/main/file.md).\n'
                  'Слова [ссылки](<местный файл.md>) и <https://github.com/o/r>.\n'
                  '\n## Примечания к источникам\nSHA abc123\n')
        self.assertEqual(story_copy(sample, approved=True),
                         '# Сессия 99\n\n— Реплика.\nСлова ссылки и .\n')
        s16 = next(i for i in records() if i['label'] == 'S16')
        self.assertIn('Это будут не наши проблемы.', s16['copy_text'])
        self.assertNotIn('Редакторский черновик', s16['copy_text'])

    def test_reader_projection_preserves_original(self):
        items = records()
        changed = {item['label']: item for item in items if 'reader_text' in item}
        self.assertEqual(set(changed), {'S01', 'S16'} | set(APPROVED_STORIES))
        self.assertNotIn('reader_text', next(item for item in items if item['label'] == 'S17'))
        self.assertNotIn('reader_text', next(item for item in items if item['label'] == 'S18'))
        story19 = next(item for item in items if item['label'] == 'S19')
        self.assertNotIn('reader_text', story19)
        self.assertIn('ненадолго потерял сознание', story19['text'])
        self.assertNotIn('Уточнение игрока 03.12.2026:', story19['text'])
        self.assertEqual(next(i for i in items if i['label'] == 'КВ5')['category'], 'Авторские уточнения')
        for item in changed.values():
            self.assertIn(item['text'], (ROOT/item['source']).read_text(encoding='utf-8'))
        page = render(items)
        self.assertEqual(page.count('class="copy-original"'), len(changed))

    def test_session17_story_and_reports_are_separate(self):
        items = records()
        story = next(item for item in items if item['label'] == 'S17')
        report = next(item for item in items if item['label'] == 'РС10')
        original = next(item for item in items if item['label'] == 'РС11')
        self.assertEqual(report['category'], 'Разборы сессий')
        self.assertEqual(original['category'], 'Разборы сессий')
        self.assertNotIn('## Сверка с Long Story Short', story['text'])
        self.assertNotIn('## Опыт союзников', story['text'])
        self.assertIn('Лиру, мою дочь', story['text'])
        self.assertIn('Мы что, из Собора вышли?', story['text'])
        self.assertIn('Сверка с Long Story Short', original['text'])
        self.assertIn('Лаборатория в руинах — ответы мастера', original['text'])
        self.assertIn('Исторический баланс Талиса', report['text'])
        story_html = render(items).split(f'id="material-{story["id"]}"', 1)[1].split('</article>', 1)[0]
        self.assertIn('href="#РС10"', story_html)
        self.assertIn('href="#РС11"', story_html)

    def test_session18_story_and_technical_report_are_separate(self):
        items = records()
        story = next(item for item in items if item['label'] == 'S18')
        report = next(item for item in items if item['label'] == 'РС9')
        self.assertEqual(report['category'], 'Разборы сессий')
        self.assertIn('Талис', story['text'])
        self.assertIn('Мэриэль', story['text'])
        self.assertNotIn('## Награда опытом', story['text'])
        self.assertIn('Историческая награда опытом', report['text'])
        self.assertIn('Итог опыта |', report['text'])
        story_html = render(items).split(f'id="material-{story["id"]}"', 1)[1].split('</article>', 1)[0]
        self.assertIn('href="#РС9"', story_html)

    def test_session20_report_is_separate(self):
        items = records()
        story = next(item for item in items if item['label'] == 'S20')
        journal = next(item for item in items if item['label'] == 'РС8')
        self.assertEqual(story['category'], 'Логи')
        self.assertEqual(journal['category'], 'Разборы сессий')
        self.assertNotIn('Предварительный итог', story['text'])
        self.assertIn('Предварительный итог', journal['text'])
        self.assertIn('href="#РС8"', render(items).split(f'id="material-{story["id"]}"', 1)[1].split('</article>', 1)[0])

    def test_fences_do_not_split_text(self):
        _, heads = sections('## Лог\n```md\n### Не раздел\n```\n### Записка\n')
        self.assertEqual([head[2] for head in heads], ['Лог', 'Записка'])

    def test_untrusted_text_is_not_executed(self):
        item = dict(id='test', label='S01', category='Логи', title='<script>bad()</script>', context='',
                    source='a.md', line=1, text='</script><script>bad()</script>')
        page = render([item])
        self.assertNotIn('<script>bad()', page)
        self.assertIn('\\u003c/script>', page)


if __name__ == '__main__':
    unittest.main()
