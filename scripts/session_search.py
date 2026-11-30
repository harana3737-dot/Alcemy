"""Search the offline session kit; matches are references, not answers."""

import re

# Search vocabulary, not facts or additional rules. Scoped by campaign so
# identical block IDs cannot introduce another campaign's vocabulary.
ALIASES = {
    'talis': {
        'inscription-ink': 'Лаэль начертание свитки чернила качественные отличные',
        'essence-refining': 'переработка перерабатывать эссенция трофей СЛ уровень время',
        'forge': 'Фаэнон кузня кузница ковка кузнечное ремесло характеристики огранка ювелирный',
        'materials': 'материалы сырье травы кошелек деньги денег запас остаток эссенция Тело Анариэль',
        'research': 'исследование практика мастерство рецепт формула открытие',
        'party': 'отдых группа персонажи состояние ХП ячейки',
        'bag': 'сумка расходники зелья дозы',
    },
    'shaerra': {'runes': 'Шаэрра руны расклад'},
}
STOP = set('а и или в на у с со по за для к от до из о об мне меня мы я ты ли это такой такая '
           'сколько какой какая какое какие как кто что где когда сейчас еще надо нужно можно '
           'есть был была было будет осталось получился получилось раз прошлый прошлое'.split())


def words(text):
    return set(re.findall(r'\w+', text.casefold().replace('ё', 'е')))


def similarity(a, b):
    if a == b:
        return 1.0
    common = 0
    for x, y in zip(a, b):
        if x != y:
            break
        common += 1
    # Conservative prefix comparison, not a Russian morphological analyser.
    if common >= 3 and common == min(len(a), len(b)) and common / max(len(a), len(b)) >= .6:
        return .9
    if common >= 4 and common / max(len(a), len(b)) >= .6:
        return .65
    return 0.0


def best(term, candidates):
    return max((similarity(term, word) for word in candidates), default=0.0)


def metadata(item):
    return ' '.join([item['id'], item['title'], *item.get('aliases', [])])


def matching_blocks(data, query):
    """Return at most three ranked candidates for a natural-language query.

    Keep the old exact heading/alias lookup first. On fallback ignore common
    question words and rank metadata above body text. A hit does not guarantee
    that the requested fact is present. An unknown query may return no blocks.
    """
    original = words(query)
    if not original:
        return []
    direct = [item for item in data['blocks']
              if all(any(word.startswith(term) for word in words(metadata(item)))
                     for term in original)]
    if direct:
        return direct
    terms = original - STOP
    if not terms:
        return []
    aliases = ALIASES.get(data.get('campaign'), {})
    ranked = []
    for item in data['blocks']:
        meta = words(metadata(item) + ' ' + aliases.get(item['id'], ''))
        body = words(re.sub(r'\[[^\]]+\]\([^)]*\)', '', item['text']))
        scores = [max(3 * best(term, meta), best(term, body)) for term in sorted(terms)]
        coverage = sum(score > 0 for score in scores)
        score = sum(scores)
        if coverage >= min(2, len(terms)) and score >= 2 and (
                any(s >= 1.95 for s in scores) or coverage == len(terms)):
            ranked.append((score, item))
    ranked.sort(key=lambda pair: -pair[0])
    if not ranked:
        return []
    return [item for score, item in ranked if score >= ranked[0][0] * .72][:3]


def block_references(data, markdown, items=None):
    """Адреса блоков в готовом Markdown, только если JSON и Markdown согласованы."""
    lines = markdown.splitlines()
    result = []
    ids = set()
    for item in data['blocks']:
        key = item['id']
        if key in ids:
            raise ValueError('Повторный ID блока: ' + key)
        ids.add(key)
        heading = '## ' + item['title']
        starts = [i for i, line in enumerate(lines) if line == heading]
        if len(starts) != 1:
            raise ValueError('Неоднозначный заголовок: ' + heading)
        start = starts[0]
        body = item['text'].splitlines()
        end = start + 2 + len(body)
        if lines[start + 1:start + 2] != [''] or lines[start + 2:end] != body:
            raise ValueError('Markdown и JSON расходятся: ' + key)
        # Следующий раздел, пустая строка-разделитель или конец файла.
        if end < len(lines) and lines[end] != '':
            raise ValueError('Неверная граница блока: ' + key)
        result.append(dict(id=key, title=item['title'], start_line=start + 1,
                           end_line=end, text_bytes=len(item['text'].encode('utf-8'))))
    if items is None:
        return result
    by_id = {item['id']: item for item in result}
    return [by_id[item['id']] for item in items]
