"""Построить JSON-инвентарь отслеживаемых файлов и фактических маршрутов CLI."""
import argparse
import ast
import json
from collections import Counter
from pathlib import Path
import subprocess

from document_paths import DECISION_JOURNAL, FULL_RULES, QUESTION_QUEUE
from check_all import ROOT, scoped_plan, select_scope
from current_inventory import snapshot_inputs
from frozen_sources import FROZEN, FROZEN_HTML, FROZEN_INTERVIEWS
from verify_release_restore import recovery_plan


CANONICAL_GAME_SOURCES = {
    FULL_RULES, DECISION_JOURNAL, 'Архив/Журнал решений — полный текст.md',
    'scripts/rules.json', 'scripts/cards/cards_data.py',
    'scripts/cards/party_profile.json', 'scripts/cards/talis_resources.json',
    'scripts/cards/price_adjustments.json',
}


def file_role(path, generated, mixed, current):
    if path in generated:
        return 'generated'
    if path in mixed:
        return 'source_with_generated_sections'
    if path in current:
        return 'working_state'
    if path in CANONICAL_GAME_SOURCES or path.startswith('Источники/Решения мастера/'):
        return 'canonical_game_source'
    if path in FROZEN or path in FROZEN_HTML or path in FROZEN_INTERVIEWS or path.startswith(('Источники/', 'Архив/')):
        return 'historical_or_reference'
    return 'supporting'


def inventory(revision):
    raw = subprocess.check_output(['git', 'ls-tree', '-rlz', revision], cwd=ROOT)
    files = []
    for record in raw.decode().split('\0'):
        if not record:
            continue
        meta, path = record.split('\t', 1)
        _, kind, sha, size = meta.split()
        if kind == 'blob':
            files.append(dict(path=path, sha=sha, bytes=int(size)))
    return files


def routes():
    paths = ['scripts/cards/cards_data.py', 'Шпаргалка кузнеца.html',
             'Источники/Сохранения/current.json', 'Источники/Сессия 19 — Два дня простоя.md',
             'scripts/cards/helper_tpl.html', 'scripts/rules.json', 'Шаэрра/README.md',
             DECISION_JOURNAL, 'scripts/check_all.py']
    for path in paths:
        scope = select_scope([path])
        route = dict(path=path, scope=scope)
        if scope != 'full':
            build, checks, browsers, outputs = scoped_plan(scope, ROOT, [path])
            route.update(build=build, checks=checks, browsers=browsers, outputs=sorted(outputs))
        yield route


def report():
    revision = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    files = inventory(revision)
    _, generated, mixed = recovery_plan(ROOT)
    current = {*snapshot_inputs(ROOT), QUESTION_QUEUE, 'Состояние проекта.md', 'Шаэрра/Состояние кампании.md'}
    for item in files:
        item['role'] = file_role(item['path'], generated, mixed, current)
        path = Path(item['path'])
        if path.suffix == '.py':
            tree = ast.parse((ROOT / path).read_text(encoding='utf-8'))
            imports = set()
            for node in ast.walk(tree):
                if isinstance(node, ast.Import):
                    imports.update(alias.name for alias in node.names)
                elif isinstance(node, ast.ImportFrom):
                    imports.add('.' * node.level + (node.module or ''))
            item['imports'] = sorted(imports)
    roles = dict(sorted(Counter(item['role'] for item in files).items()))
    root_objects = len({item['path'].split('/')[0] for item in files})
    return dict(revision=revision, root_objects=root_objects, roles=roles, files=files, routes=list(routes()))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    print(json.dumps(report(), ensure_ascii=False, indent=2))
