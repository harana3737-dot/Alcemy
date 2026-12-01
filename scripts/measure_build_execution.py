"""Замер реальных генераторов адресного плана в изолированных Git-деревьях.

Сценарии меняют только временные исходники. Подготовка копии, хеширование,
планирование, проверки и браузеры не входят в время генерации. Режим
--full отдельно измеряет штатный полный контроль без браузеров/Монте-Карло.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import statistics
import subprocess
import sys
import tempfile
import time

from measure_build_plans import BASE, extract_revision, git

CASES = (
    ('Код помощника', 'scripts/cards/table_storage.js', '\n// alcemy benchmark marker\n'),
    ('Вводная мастера', 'Для мастера — начни отсюда.md', '\n\nТехническая отметка замера.\n'),
    ('Шаблон пульта', 'scripts/cards/master_tpl.html', '\n<!-- alcemy benchmark marker -->\n'),
    ('Код упаковки мастера', 'scripts/master_pack.py', '\n# alcemy benchmark marker\n'),
)


def digests(root):
    return {p.relative_to(root).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in root.rglob('*') if p.is_file() and '__pycache__' not in p.parts
            and p.suffix != '.pyc'}


def execute(root, commands):
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1',
               PYTHONPATH=os.pathsep.join((str(root / 'scripts'), str(root / 'scripts/cards'))))
    start = time.perf_counter()
    for command in commands:
        result = subprocess.run(command, cwd=root, env=env, capture_output=True, text=True)
        if result.returncode:
            raise RuntimeError(f'{command}: {result.returncode}\n{result.stdout}\n{result.stderr}')
    return time.perf_counter() - start


def run_case(source, root, filename, marker):
    shutil.copytree(source, root)
    with (root / filename).open('a', encoding='utf-8') as stream:
        stream.write(marker)
    before = digests(root)
    raw = subprocess.check_output(
        [sys.executable, '-B', 'scripts/check_all.py', '--quick', '--plan', '--details', '--files', filename],
        cwd=root, text=True, encoding='utf-8')
    plan = json.loads(raw)
    if plan['scope'] == 'full' or not plan.get('builders'):
        raise ValueError(f'Нет адресного плана для {filename}: {plan["scope"]}')
    commands = [[sys.executable, '-B', *command] for command in plan['builders']]
    elapsed = execute(root, commands)
    after = digests(root)
    changed = sorted(name for name in before.keys() | after.keys() if before.get(name) != after.get(name))
    if filename in changed:
        raise ValueError(f'Генератор переписал исходную правку: {filename}')
    missing = sorted(name for name in plan['outputs'] if name not in after)
    if missing:
        raise ValueError(f'Не созданы объявленные выходы: {missing}')
    unexpected = sorted(set(changed) - set(plan['outputs']))
    # Книга по прежнему контракту дополнительно собирает два архива по запросу.
    allowed_archives = {'Материалы игрока — читаемый комплект.zip',
                        'Материалы игрока — исходники книги.zip'}
    if set(unexpected) - allowed_archives:
        raise ValueError(f'Необъявленные изменения: {unexpected}')
    return {'seconds': elapsed, 'builders': len(commands), 'changed': changed,
            'extra_archives': unexpected}


def aggregate(samples):
    first = samples[0]
    for sample in samples[1:]:
        if any(sample[key] != first[key] for key in ('builders', 'changed', 'extra_archives')):
            raise ValueError('Нестабильный набор результатов генерации')
    times = [round(sample['seconds'], 3) for sample in samples]
    return {**{key: first[key] for key in ('builders', 'changed', 'extra_archives')},
            'seconds': times, 'median_s': round(statistics.median(times), 3)}


def summarize(before, after, repeats, full=False):
    shas = [git('rev-parse', name).decode().strip() for name in (before, after)]
    with tempfile.TemporaryDirectory(prefix='alcemy-execution-metrics-') as directory:
        folder = Path(directory)
        sources = [folder / 'before', folder / 'after']
        for sha, source in zip(shas, sources):
            source.mkdir()
            extract_revision(sha, source)
        results = []
        if full:
            samples = [[], []]
            for i in range(repeats):
                for side in (i % 2, 1 - i % 2):
                    root = folder / 'run'
                    shutil.copytree(sources[side], root)
                    before_files = digests(root)
                    elapsed = execute(root, [[sys.executable, '-B', 'scripts/check_all.py', '--slow']])
                    if digests(root) != before_files:
                        raise ValueError('Полный контроль изменил исходное дерево')
                    samples[side].append(round(elapsed, 3))
                    shutil.rmtree(root)
            return {'before': shas[0], 'after': shas[1], 'repeats': repeats,
                    'full': [{'seconds': values, 'median_s': round(statistics.median(values), 3)}
                             for values in samples]}
        for label, filename, marker in CASES:
            samples = [[], []]
            for i in range(repeats):
                for side in (i % 2, 1 - i % 2):
                    root = folder / 'run'
                    samples[side].append(run_case(sources[side], root, filename, marker))
                    shutil.rmtree(root)
            results.append({'case': label, 'file': filename,
                            'before': aggregate(samples[0]), 'after': aggregate(samples[1])})
        return {'before': shas[0], 'after': shas[1], 'repeats': repeats, 'cases': results}


def markdown(result):
    lines = ['## Фактическое исполнение', '',
             f"До: `{result['before']}`, после: `{result['after']}`.",
             f"Повторы: {result['repeats']}; свежие копии, чередование ревизий.", '']
    if 'full' in result:
        before, after = result['full']
        lines.extend([f"Полный `check_all.py --slow` без браузеров: {before['median_s']} → {after['median_s']} с.",
                      f"Отдельные прогоны, с: {before['seconds']} → {after['seconds']}.",
                      'Не включает отдельную сетку Монте-Карло workflow и установку зависимостей.'])
    else:
        lines.extend(['| Сценарий | Сборщики | Медиана, с | Изменённые файлы (включая ZIP) |',
                      '| --- | ---: | ---: | ---: |'])
        for case in result['cases']:
            left, right = case['before'], case['after']
            lines.append(f"| {case['case']} | {left['builders']} → {right['builders']} | "
                         f"{left['median_s']} → {right['median_s']} | "
                         f"{len(left['changed'])} → {len(right['changed'])} |")
        lines.extend(['', 'Время только генераторов, без планирования, проверок, браузеров и подготовки копии.',
                      'Синтетическая правка исключена из числа изменившихся результатов.',
                      'Полные списки и отдельные повторы:', '', '```json',
                      json.dumps(result, ensure_ascii=False, indent=2), '```'])
    return '\n'.join(lines) + '\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--before', default=BASE)
    parser.add_argument('--after', default='HEAD')
    parser.add_argument('--repeats', type=int, default=3, choices=range(1, 11))
    parser.add_argument('--full', action='store_true')
    parser.add_argument('--json', action='store_true')
    args = parser.parse_args()
    result = summarize(args.before, args.after, args.repeats, args.full)
    print(json.dumps(result, ensure_ascii=False, indent=2) if args.json else markdown(result))


if __name__ == '__main__':
    main()
