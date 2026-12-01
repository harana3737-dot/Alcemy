"""Воспроизводимое сравнение машинных планов на двух Git-ревизиях.

Не запускает сборщики, не меняет checkout и не измеряет время выполнения
сборок. Полный план старой ревизии без детализации не превращается в 0.
"""
import argparse
import io
import json
from pathlib import Path
import statistics
import subprocess
import sys
import tarfile
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
BASE = '083355a653f03460899cb99b6ee77006af689f89'
CASES = (
    ('Код помощника', 'scripts/cards/table_storage.js'),
    ('Вводная мастера', 'Для мастера — начни отсюда.md'),
    ('Шаблон пульта', 'scripts/cards/master_tpl.html'),
    ('Код упаковки мастера', 'scripts/master_pack.py'),
    ('Шаблон книги', 'scripts/player_book_tpl.html'),
    ('Общий рендерер', 'scripts/player_book.py'),
    ('Шаблон библиотеки', 'scripts/campaign_library_tpl.html'),
    ('Исторический лог', 'Источники/Логи сессий 1–13 и записки Талиса.md'),
    ('Парный журнал боя', 'Бой с Вордтом — журнал.md'),
    ('Указатель сохранения', 'Источники/Сохранения/current.json'),
    ('Архивный снимок', 'Источники/Сохранения/alcemy-save-2026-11-09-session17-essences.json'),
    ('Общие правила', 'scripts/rules.json'),
    ('README', 'scripts/README.md'),
)


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def extract_revision(revision, root):
    archive = git('archive', '--format=tar', revision)
    with tarfile.open(fileobj=io.BytesIO(archive)) as stream:
        stream.extractall(root, filter='data')


def resolve_case_path(root, filename):
    """Use the real path in each revision, not a retired alias after migration."""
    manifest = root / 'docs/architecture/path-migrations-applied.json'
    current = filename
    if not (root / current).is_file() and manifest.is_file():
        moves = {item['old']: item['new'] for item in json.loads(manifest.read_text(encoding='utf-8'))['migrations']}
        visited = set()
        while current in moves and current not in visited:
            visited.add(current)
            current = moves[current]
    if not (root / current).is_file():
        raise ValueError(f'Нет фактического входа сценария: {filename} → {current}')
    return current


def measure(root, file, repeats):
    file = resolve_case_path(root, file)
    times = []
    plan = None
    for _ in range(repeats):
        start = time.perf_counter()
        output = subprocess.check_output(
            [sys.executable, '-B', 'scripts/check_all.py', '--quick', '--browser',
             '--plan', '--details', '--files', file],
            cwd=root, text=True, encoding='utf-8')
        times.append((time.perf_counter() - start) * 1000)
        current = json.loads(output)
        if plan is not None and current != plan:
            raise ValueError(f'Нестабильный план: {file}')
        plan = current
    return {'file': file, 'scope': plan['scope'], 'automatic': plan['automatic'],
            **{key: len(plan[key]) if key in plan else None
               for key in ('builders', 'checks', 'browsers', 'outputs')},
            'median_plan_ms': round(statistics.median(times), 1)}


def summarize(before, after, repeats):
    left_sha = git('rev-parse', before).decode().strip()
    right_sha = git('rev-parse', after).decode().strip()
    with tempfile.TemporaryDirectory(prefix='alcemy-plan-metrics-') as directory:
        left, right = Path(directory) / 'before', Path(directory) / 'after'
        left.mkdir()
        right.mkdir()
        extract_revision(left_sha, left)
        extract_revision(right_sha, right)
        return {'before': left_sha, 'after': right_sha, 'repeats': repeats,
                'root_entries': [len(list(left.iterdir())), len(list(right.iterdir()))],
                'cases': [{'case': label, 'file': file, 'before': measure(left, file, repeats),
                           'after': measure(right, file, repeats)} for label, file in CASES]}


def markdown(result):
    def fmt(value):
        return 'н/д' if value is None else str(value)
    lines = ['## Сравнение планов сборки', '',
             f"До: `{result['before']}`, после: `{result['after']}`.",
             f"Объекты корня: {result['root_entries'][0]} → {result['root_entries'][1]}.",
             '', '| Сценарий | Область до → после | Сборщики | Проверки | Браузеры | Выходы | План, мс |',
             '| --- | --- | ---: | ---: | ---: | ---: | ---: |']
    for case in result['cases']:
        before, after = case['before'], case['after']
        cells = [case['case'], f"{before['scope']} → {after['scope']}"]
        cells.extend(f'{fmt(before[key])} → {fmt(after[key])}'
                     for key in ('builders', 'checks', 'browsers', 'outputs', 'median_plan_ms'))
        lines.append('| ' + ' | '.join(cells) + ' |')
    lines.extend(['', 'н/д — прежний полный план не раскрывает состав; новый полный план '
                  'раскрывает основные генераторы, но не полный список проверок.',
                  f"Время — медиана {result['repeats']} запусков планировщика, включая старт Python; "
                  'это не длительность сборки или CI. Число проверок — команды, не тест-кейсы.',
                  ''])
    return '\n'.join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--before', default=BASE)
    parser.add_argument('--after', default='HEAD')
    parser.add_argument('--repeats', type=int, default=3, choices=range(1, 11))
    parser.add_argument('--json', action='store_true')
    args = parser.parse_args()
    result = summarize(args.before, args.after, args.repeats)
    print(json.dumps(result, ensure_ascii=False, indent=2) if args.json else markdown(result))


if __name__ == '__main__':
    main()
