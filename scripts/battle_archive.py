"""Адресный поиск по замороженным боевым журналам Талиса."""
import argparse
import hashlib
import json
from pathlib import Path
import re

from frozen_sources import FROZEN

ROOT = Path(__file__).resolve().parents[1]
INDEX = 'Кампании/Талис/Боевые журналы/index.json'


def load_index(root=ROOT):
    data = json.loads((root / INDEX).read_text(encoding='utf-8'))
    if data['schema_version'] != 1:
        raise ValueError('Неизвестная версия индекса')
    return data['journals']


def current_source(identity):
    matches = [(path, entry) for path, entry in FROZEN.items()
               if entry['identity'] == identity]
    if len(matches) != 1:
        raise ValueError(f'Неоднозначный источник: {identity}')
    return matches[0]


def read_verified(root, journal):
    path, entry = current_source(journal['identity'])
    body = (root / path).read_bytes()
    blob = hashlib.sha1(f'blob {len(body)}\0'.encode('ascii') + body).hexdigest()
    if blob != entry['blob'] or blob != journal['blob']:
        raise ValueError(f'Архивный источник изменён: {path}')
    return path, body.decode('utf-8').splitlines()


def sections(session, lines):
    headings = [(i, m.group(1).rstrip()) for i, line in enumerate(lines, 1)
                if (m := re.match(r'^#{1,6} (.+?)\s*$', line))]
    if not headings or headings[0][0] != 1:
        raise ValueError('Первый заголовок должен начинаться на строке 1')
    return [dict(id=f'S{session:02d}-L{start}', title=title, start=start,
                 end=headings[i + 1][0] - 1 if i + 1 < len(headings) else len(lines))
            for i, (start, title) in enumerate(headings)]


def find(query='', session=None, root=ROOT):
    terms = query.casefold().replace('ё', 'е').split()
    results = []
    for journal in load_index(root):
        if session is not None and journal['session'] != session:
            continue
        path, _ = current_source(journal['identity'])
        for section in journal['sections']:
            title = section['title'].casefold().replace('ё', 'е')
            if all(term in title for term in terms):
                results.append(dict(section, session=journal['session'], path=path))
    return results


def excerpt(key, root=ROOT):
    matches = [(j, s) for j in load_index(root) for s in j['sections'] if s['id'] == key]
    if len(matches) != 1:
        raise ValueError(f'Неизвестный или неоднозначный ID: {key}')
    journal, section = matches[0]
    path, lines = read_verified(root, journal)
    if section not in sections(journal['session'], lines):
        raise ValueError(f'Неверные границы: {key}')
    return f"{path}:{section['start']}-{section['end']}\n" + '\n'.join(
        lines[section['start'] - 1:section['end']]) + '\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('query', nargs='?', default='', help='Слова в заголовке эпизода')
    parser.add_argument('--session', type=int)
    parser.add_argument('--show', metavar='ID', help='Прочитать только указанный эпизод')
    args = parser.parse_args()
    if args.show:
        print(excerpt(args.show), end='')
    else:
        print(json.dumps(find(args.query, args.session), ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
