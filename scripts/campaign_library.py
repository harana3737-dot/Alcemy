"""Собрать библиотеку кампании с отдельным копированием исходных текстов."""
import argparse
import html
import json
from pathlib import Path
import re
from urllib.parse import quote, unquote, urlsplit
import posixpath
from player_book import Renderer
from generated_files import generated_html
from frozen_sources import material_id
from document_paths import VORDT_JOURNAL
from markdown_links import replace_links, rebase_links

ROOT = Path(__file__).resolve().parent.parent
PAGE = 'Для игрока — логи, записки и предыстория.html'
LOGS = 'Источники/Логи сессий 1–13 и записки Талиса.md'
TALIS_NOTES = [('Источники/Записки Талиса о зельях, ч. 6.md', 'Сессия 18'),
               ('Источники/Записки Талиса о первом этаже Собора после обновления (версия для Гильдии).md',
                'Сессии 16–17'),
               ('Источники/Записки Талиса обо всём, что накопилось.md', 'Сессии 13–18'),
               ('Источники/Записки Талиса о зельях, ч. 7.md', 'Сессии 18–19')]
STORY = 'Источники/Талис — предыстория.md'
HANDOUTS = 'Источники/Материалы мастера.md'
NOTES = 'scripts/campaign_library_notes.json'
# Утверждённые игроком литературные версии, отдельно от исторического лога.
# Старый источник и стабильный ID карточки не меняются: читательская проекция
# берётся из этих файлов, а исходный рассказ доступен в приложении.
APPROVED_STORIES = {
    'S04': 'Источники/Сессии 04–06 — расширенный сюжетный конспект/Сессия 04.md',
    'S05': 'Источники/Сессии 04–06 — расширенный сюжетный конспект/Сессия 05.md',
    'S06': 'Источники/Сессии 04–06 — расширенный сюжетный конспект/Сессия 06.md',
    'S07': 'Источники/Сессия 07 — расширенный сюжетный конспект.md',
    'S08': 'Источники/Сессия 08 — расширенный сюжетный конспект.md',
    'S09': 'Источники/Сессия 09 — расширенный сюжетный конспект.md',
    'S11': 'Источники/Сессия 11 — расширенный сюжетный конспект.md',
    'S12': 'Источники/Сессия 12 — расширенный сюжетный конспект.md',
    'S13': 'Источники/Сессия 13 — расширенный сюжетный конспект.md',
    'S14': 'Источники/Сессия 14 — расширенный сюжетный конспект.md',
    'S15': 'Источники/Сессия 15 — расширенный сюжетный конспект.md',
    'S16': 'Источники/Сессия 16 — расширенный сюжетный конспект.md',
}
SESSIONS = [('Источники/Сессия 14 — Вордт, баррикады и Ренгамар.md', 'Сессия 14'),
                            ('Источники/Сессия 15 — туман, Гильдия и статуя богини.md', 'Сессия 15'),
                            ('Источники/Сессия 16 — отчёт Гильдии, алхимия и призраки Собора.md', 'Сессия 16'),
                            ('Источники/Сессия 17 — упокоение призраков и два якоря.md', 'Сессия 17'),
                            ('Источники/Сессия 18 — Ворзех и тайны Пакта.md', 'Сессия 18'),
                            ('Источники/Сессия 19 — Два дня простоя.md', 'Сессия 19'),
                            ('Источники/Сессия 20 — пауки второго этажа.md', 'Сессия 20')]
REPORTS = [('Источники/Сессия 9 — бой с гоблинами и червём.md', 'Сессия 9 — подробный бой'),
                            ('Источники/Разбор сессий 11–12 с мастером.md', 'Разбор сессий 11–12 с мастером'),
                            (VORDT_JOURNAL, 'Сессия 14 — подробный бой с Вордтом и расходы'),
                            ('Источники/Сессия 1 — бой с бандитами.md', 'Сессия 1 — подробный бой с бандитами'),
                            ('Источники/Сессия 3 — бой с бандитами.md', 'Сессия 3 — подробный бой с бандитами'),
                            ('Источники/Сессия 5 — бой в голубятне.md', 'Сессия 5 — подробный бой в голубятне'),
                            ('Источники/Сессия 19 — алхимия Талиса.md', 'Сессия 19 — технический журнал алхимии'),
                            ('Источники/Сессия 20 — технический журнал.md', 'Сессия 20 — технический журнал'),
                            ('Источники/Сессия 18 — техническая часть — броски, ресурсы и опыт.md', 'Сессия 18 — техническая часть — броски, ресурсы и опыт'),
                            ('Источники/Сессия 17 — техническая сверка бросков, ХП и ресурсов.md', 'Сессия 17 — техническая сверка бросков, ХП и ресурсов'),
                            ('Источники/Сессия 17 — первоначальный пересказ и послесессионные уточнения.md', 'Сессия 17 — первоначальный пересказ и послесессионные уточнения')]
PACT = 'Источники/Пакт Покорителя Звенящего Собора (текст).txt'
INPUTS = {LOGS, STORY, HANDOUTS, PACT, NOTES,
          *APPROVED_STORIES.values(),
          *(name for name, _ in SESSIONS), *(name for name, _ in TALIS_NOTES),
          *(name for name, _ in REPORTS)}

# Квента приходила тремя частями; границы — как в «Талис — предыстория, часть 1–3».
STORY_PARTS = (('ч. 1 — до гибели Аэлиуса', None),
               ('ч. 2 — до клятвы в пещере', 'После этого Томас продолжал жить'),
               ('ч. 3 — после клятвы в пещере', 'Первые месяцы превратились для Талиса в ад'))
PREFIX = {'Записки Талиса': 'ЗТ', 'Предыстория': 'КВ', 'Опорные диалоги': 'ОД',
          'Найденные документы': 'ДМ', 'Разборы сессий': 'РС'}


def sections(text):
    """Границы разделов вне блоков кода; строки сохраняются без изменений."""
    lines = text.splitlines(keepends=True)
    found = []
    fence = None
    for index, line in enumerate(lines):
        marker = re.match(r'^\s*(`{3,}|~{3,})', line)
        if marker:
            token = marker[1]
            if fence is None:
                fence = token
            elif token[0] == fence[0] and len(token) >= len(fence):
                fence = None
            continue
        if fence is None:
            match = re.match(r'^(#{1,6}) (.+?)\s*$', line)
            if match:
                found.append((index, len(match[1]), match[2]))
    return lines, found


def records(root=ROOT):
    result = []

    def add(filename, category, title, lines, start, end, context=''):
        text = ''.join(lines[start:end])
        if not text.strip():
            return
        # Адрес карточки не зависит от номеров строк: правка текста выше его не меняет.
        key = material_id(filename, context, title)
        result.append(dict(id=key, category=category, title=title, context=context,
                           source=filename, line=start+1, text=text))

    # Лог и вложенные записки копируются отдельно. Дополнения уровня 4
    # остаются в соответствующем логе или записке.
    lines, heads = sections((root/LOGS).read_text(encoding='utf-8'))
    selected = [h for h in heads if h[1] in (2, 3)]
    session = ''
    for index, (start, level, title) in enumerate(selected):
        if level == 2:
            session = title
        end = selected[index+1][0] if index+1 < len(selected) else len(lines)
        add(LOGS, 'Логи' if level == 2 else 'Записки Талиса', title,
            lines, start, end, '' if level == 2 else session)

    for filename, title in SESSIONS:
        lines = (root/filename).read_text(encoding='utf-8').splitlines(keepends=True)
        add(filename, 'Логи', title, lines, 0, len(lines))

    for filename, session in TALIS_NOTES:
        lines = (root/filename).read_text(encoding='utf-8').splitlines(keepends=True)
        add(filename, 'Записки Талиса', Path(filename).stem, lines, 0, len(lines), session)

    lines, heads = sections((root/STORY).read_text(encoding='utf-8'))
    selected = [h for h in heads if h[1] in (2, 3)]
    context = ''
    for index, (start, level, title) in enumerate(selected):
        if level == 2:
            context = title
        end = selected[index+1][0] if index+1 < len(selected) else len(lines)
        if level == 2 and index+1 < len(selected) and selected[index+1][1] == 3:
            continue  # Название группы разговоров; каждый разговор — отдельная карточка.
        category = 'Опорные диалоги' if level == 3 else 'Предыстория'
        if title == 'Расширенный рассказ':
            cuts = [start]
            for _, marker in STORY_PARTS[1:]:
                found = [i for i in range(start, end) if lines[i].startswith(marker)]
                assert len(found) == 1, marker
                cuts.append(found[0])
            for (part, _), left, right in zip(STORY_PARTS, cuts, cuts[1:]+[end]):
                add(STORY, category, f'{title}, {part}', lines, left, right)
            continue
        add(STORY, category, title, lines, start, end, context if level == 3 else '')

    # Для читателя порядок двух первых диалогов в личинах — хронологический:
    # Йахно (ранняя адаптация Талиса) предшествует разговору в библиотеке.
    # Авторский исходник и стабильные ID карточек остаются неизменными.
    disguised = [i for i, item in enumerate(result)
                 if item['source'] == STORY and item['category'] == 'Опорные диалоги'
                 and item['context'] == 'Разговоры Талиса и Аэлитриакса в личине других людей']
    assert [result[i]['title'] for i in disguised] == ['Разговор 1', 'Разговор 2', 'Разговор 3']
    result[disguised[0]], result[disguised[1]] = result[disguised[1]], result[disguised[0]]

    lines, heads = sections((root/HANDOUTS).read_text(encoding='utf-8'))
    selected = [h for h in heads if h[1] in (2, 3)]
    context = ''
    for index, (start, level, title) in enumerate(selected):
        if level == 2:
            context = title
        end = selected[index+1][0] if index+1 < len(selected) else len(lines)
        if level == 2 and index+1 < len(selected) and selected[index+1][1] == 3:
            continue
        add(HANDOUTS, 'Найденные документы', title, lines, start, end,
            context if level == 3 else '')

    filename = PACT
    lines = (root/filename).read_text(encoding='utf-8').splitlines(keepends=True)
    add(filename, 'Найденные документы', 'Пакт Покорителя Звенящего Собора',
        lines, 0, len(lines))

    for filename, title in REPORTS:
        lines = (root/filename).read_text(encoding='utf-8').splitlines(keepends=True)
        add(filename, 'Разборы сессий', title, lines, 0, len(lines))
    return annotate(result, root)


def story_copy(text, *, approved=False):
    """Чистый сюжетный текст для слепого анализа; исходник не меняется."""
    if approved:
        lines, heads = sections(text)
        end = next((i for i, _, title in heads
                    if title == 'Примечания к источникам'), len(lines))
        text = ''.join(lines[:end])
        # С04: служебный вводный абзац до первого эпизода.
        text = re.sub(r'^Читательская редакция \d{2}\.\d{2}\.\d{4}\. Основа — [^\n]+\n\n?',
                      '', text, flags=re.M)
    text = replace_links(text, lambda match: match[1], empty_targets=True)
    text = re.sub(r'(?m)^[ \t]*\[[^\]\n]+\]:[ \t]*(?:<[^>\n]+>|[^\s\n]+)[^\n]*\n?', '', text)
    text = re.sub(r'\[([^\]\n]+)\]\[[^\]\n]*\]', r'\1', text)
    text = re.sub(r'<(?:https?://|www\.)[^>\n]+>', '', text, flags=re.I)
    text = re.sub(r'(?i)(?:https?://|www\.|(?:raw\.)?github(?:usercontent)?\.com/|(?:api\.)?github\.com/)[^\s<>\]\)]+',
                  '', text)
    return text.rstrip() + '\n'


def annotate(items, root=ROOT):
    """Короткие метки (S13, ЗТ5, КВ2, ОД4, ДМ8, РС1), итоги сессий и пояснения к подписи."""
    extra = json.loads((root/NOTES).read_text(encoding='utf-8'))
    counters = {}
    for item in items:
        if item['category'] == 'Логи':
            item['label'] = 'S%02d' % int(item['title'].split()[-1])
            session = extra['sessions'].get(item['label'], {})
            item['summary'], item['day'] = session.get('summary', ''), session.get('day', '')
        else:
            prefix = PREFIX[item['category']]
            counters[prefix] = counters.get(prefix, 0) + 1
            item['label'] = f'{prefix}{counters[prefix]}'
        item['note'] = extra['notes'].get(item['title'], '')
        if item['label'] == 'КВ5':
            item['category'] = 'Авторские уточнения'
        approved = APPROVED_STORIES.get(item['label'])
        if approved:
            # Копирование и поиск используют утверждённый конспект, а
            # оригинальная карточка SNN и её исторический текст сохраняются.
            item['reader_source'] = approved
            item['reader_text'] = (root/approved).read_text(encoding='utf-8')
            item['technical_text'] = item['text']
            continue
        edits = extra.get('reading', {}).get(item['label'], [])
        if edits:
            reader = item['text']
            for original, replacement in edits:
                if not original or reader.count(original) != 1:
                    raise ValueError(f"Уточнить границы читательского текста {item['label']}: {original[:80]}")
                reader = reader.replace(original, replacement, 1)
            item['reader_text'] = reader
            item['technical_text'] = '\n\n'.join(original for original, _ in edits)
    for item in items:
        if item['category'] == 'Логи':
            item['copy_text'] = story_copy(item.get('reader_text', item['text']),
                                           approved=bool(item.get('reader_source')))
    assert not set(extra.get('reading', {})) - {item['label'] for item in items}
    unknown = set(extra['notes']) - {item['title'] for item in items}
    assert not unknown, unknown
    return items


def render(items, root=ROOT):
    escape = html.escape
    cards = []
    for item in items:
        title = (item['context']+' — ' if item['context'] else '')+item['title']
        text = item.get('reader_text', item['text'])
        if item.get('reader_source'):
            # Ссылки в новых конспектах относительны к их папкам в «Источниках».
            text = rebase_links(text, Path(item['reader_source']).parent)
        # Встроенные протоколы открываются внутри HTML; копирование хранит исходник.
        for linked in items:
            if (linked['category'] == 'Разборы сессий'
                    and Path(linked['source']).parent == Path(item['source']).parent):
                filename = Path(linked['source']).name
                for target in (quote(filename), f'<{filename}>'):
                    text = text.replace(f']({target})', f'](#{linked["label"]})')
        if item['source'] in {VORDT_JOURNAL, SESSIONS[4][0]}:
            # Исходники хранят ссылки относительно Источников, HTML библиотеки — в корне.
            # Если целевой материал уже встроен, переход остаётся автономным.
            labels = {linked['source']: linked['label'] for linked in items}
            text = rebase_links(text, Path(item['source']).parent)

            def internal_link(match):
                target = urlsplit(match[2].strip('<>'))
                if target.scheme or target.netloc or not target.path or target.fragment or target.query:
                    return match[0]
                label = labels.get(posixpath.normpath(unquote(target.path)))
                return f'[{match[1]}](#{label})' if label else match[0]

            text = replace_links(text, internal_link)
        body = Renderer('material-'+item['id']).render(text.splitlines())
        visible_source = item.get('reader_source', item['source'])
        meta = [item['category'], Path(visible_source).name] + ([item['day']] if item.get('day') else [])
        extra = ''.join(f'<p class="{name}">{escape(item[name])}</p>' for name in ('summary', 'note') if item.get(name))
        appendix = ''
        if item.get('reader_source'):
            appendix = ('<details class="technical"><summary>Исторический авторский лог</summary>'
                        '<p class="muted">Исходный текст прежнего общего журнала '
                        'сохранён без изменений. Основная карточка показывает '
                        'утверждённую литературную редакцию.</p><div class="actions">'
                        '<button type="button" class="copy-original">Скопировать полный исходник</button>'
                        f'</div><pre>{escape(item["text"])}</pre></details>')
        elif item.get('technical_text'):
            appendix = ('<details class="technical"><summary>Служебное приложение</summary>'
                        '<p class="muted">Фрагменты исходника, вынесенные из читательского текста. '
                        'Смешанные абзацы сохранены здесь целиком.</p><div class="actions">'
                        '<button type="button" class="copy-technical">Скопировать приложение</button>'
                        '<button type="button" class="copy-original">Скопировать полный исходник</button>'
                        f'</div><pre>{escape(item["technical_text"])}</pre></details>')
        cards.append(f'<article class="material" id="material-{item["id"]}" data-id="{item["id"]}" data-label="{escape(item["label"])}">'
                     f'<header><div><h2><span class="label">{escape(item["label"])}</span> {escape(title)}</h2>'
                     f'<p class="meta">{escape(" · ".join(meta))}</p></div>'
                     '<div class="actions"><button type="button" class="copy">Скопировать</button>'
                     '<button type="button" class="link" aria-label="Скопировать ссылку на материал">Ссылка</button></div></header>'
                     f'{extra}<p class="hits" hidden></p>'
                     f'<details><summary>Прочитать текст</summary><div class="text">{body}</div></details>{appendix}</article>')
    options = ''
    for category in dict.fromkeys(item['category'] for item in items):
        options += f'<option value="{escape(category)}">{escape(category)}</option>'
        for context in dict.fromkeys(i['context'] for i in items if i['category'] == category and i['context']):
            if category != 'Записки Талиса':
                options += f'<option value="{escape(category)}::{escape(context)}">— {escape(context)}</option>'
    data = json.dumps(items, ensure_ascii=False).replace('<', '\\u003c')
    template = (root/'scripts/campaign_library_tpl.html').read_text(encoding='utf-8')
    page = template.replace('__OPTIONS__', options).replace('__CARDS__', '\n'.join(cards)).replace('__DATA__', data)
    return generated_html(page, 'scripts/campaign_library.py', 'scripts/campaign_library_tpl.html', version=True)


def build(root=ROOT, check=False):
    items = records(root)
    page = render(items, root)
    target = root/PAGE
    if check:
        if not target.exists() or target.read_text(encoding='utf-8') != page:
            raise SystemExit('Нужно пересобрать: '+PAGE)
    else:
        target.write_text(page, encoding='utf-8')
    print(f'Библиотека кампании: {len(items)} отдельных материалов')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    build(check=parser.parse_args().check)
