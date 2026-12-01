"""Восстановить производные текущего выпуска во внешней копии и сверить байты."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time

from build_graph import BESTIARY_OUTPUTS, contract, describe_graph, order_builders
from check_all import ROOT, outdated, release_builders, snapshot, temporary_workspace


def recovery_plan(root):
    primary, pairs, final = release_builders(root, slow=True)
    maintenance = [
        ('scripts/cards/craft_embed.py',),
        ('scripts/current_inventory.py', '--write'),
        ('scripts/question_registry.py', '--write'),
        ('scripts/economy_book.py', '--write'),
        ('scripts/elixir_price_audit.py', '--write'),
        ('scripts/development_strategy.py', '--write'),
        ('scripts/economy_conditions.py', '--write'),
        *((script, '--write') for script in BESTIARY_OUTPUTS),
        ('scripts/campaign_library.py',),
        ('scripts/session_kit.py', '--campaign', 'talis'),
        ('scripts/session_kit.py', '--campaign', 'shaerra'),
    ]
    commands = order_builders(maintenance + primary + pairs + final, root)
    outputs = set()
    mixed = set()
    for command in commands:
        info = contract(command, root)
        outputs.update(info.outputs)
        mixed.update(info.reads & info.outputs)
    return commands, outputs - mixed, mixed


def verify(root):
    commands, generated, mixed = recovery_plan(root)
    workspace = temporary_workspace(root)
    if workspace is None:
        raise SystemExit(1)
    with workspace as folder:
        copy = Path(folder) / 'repo'
        shutil.copytree(root, copy, ignore=shutil.ignore_patterns('.git', '__pycache__', '*.zip'))
        expected = snapshot(copy)
        for filename in sorted(generated):
            (copy / filename).unlink()
        env = dict(os.environ, PYTHONPATH=os.pathsep.join(map(str, (copy/'scripts', copy/'scripts/cards'))))
        started = time.perf_counter()
        for command in commands:
            subprocess.run([sys.executable, '-B', *command], cwd=copy, env=env, check=True,
                           stdout=subprocess.DEVNULL)
        elapsed = time.perf_counter() - started
        stale = outdated(expected, snapshot(copy))
        if stale:
            raise SystemExit('Различия после восстановления:\n' + '\n'.join(stale))
    print(f'Восстановлено {len(generated)} файлов; {len(mixed)} исходников с генерируемыми '
          f'секциями сверены целиком. {len(commands)} команд, {elapsed:.3f} с.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--plan', action='store_true', help='Показать граф и классификацию без сборки')
    if parser.parse_args().plan:
        commands, generated, mixed = recovery_plan(ROOT)
        print(json.dumps(dict(generated=sorted(generated), mixed=sorted(mixed),
                              graph=describe_graph(commands, ROOT)), ensure_ascii=False, indent=2))
    else:
        verify(ROOT)


if __name__ == '__main__':
    main()
