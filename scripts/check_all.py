"""Проверить комплект в свежей копии без записи в checkout."""
import argparse
import json
import hashlib
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from document_paths import DECISION_JOURNAL, MASTER_CHANGES, MASTER_SHORT, QUESTION_QUEUE, TALIS_SHEET, TALIS_SHEET_HTML, ELIXIR_CATALOG, ELIXIR_CATALOG_HTML, ELIXIR_REGISTRY, CORE_RULES, CORE_RULES_HTML, FULL_RULES, FULL_RULES_HTML, TABLE_RULES, TABLE_RULES_HTML, paired_html_sources
from ci.build_handoff import emit_handoff
from build_graph import coalesce_builders, describe_graph, order_builders, published_outputs

ROOT = Path(__file__).resolve().parent.parent
CHECKS = ('cards/craft_embed.py', 'session_kit.py', 'development_strategy.py', 'current_inventory.py', 'elixir_price_audit.py', 'campaign_library.py', 'bestiary_report.py', 'alchemy_bestiary_report.py', 'alchemy_magic_review.py')
BUILDERS = (
    ('rules_html.py',), ('cards/gen.py',),
    ('cards/quality.py',), ('cards/registry.py',), ('cards/helper.py',),
    ('cards/master_panel.py',),
    ('elixir_catalog_review.py', '--write'), ('party_kit_report.py', '--write'),
)
BASE = 'origin/claude/alchemy-talis-crash-test-6g8sk7'
SPECIAL_HTML = {'Для игрока — книга алхимии', 'Карточки эликсиров',
                Path(FULL_RULES).stem,
                'Алхимия Талиса — правила за столом'}


def file_digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').digest()


def snapshot(root):
    """Архивы выдаются по запросу и в Git не хранятся; байткод не артефакт."""
    result = {}
    for folder, directories, names in os.walk(root):
        # Не обходить тысячи служебных объектов, которые всё равно не хешируются.
        directories[:] = [name for name in directories if name not in {'.git', '__pycache__'}]
        for name in names:
            path = Path(folder) / name
            if name not in {'.git', '__pycache__'} and path.suffix not in ('.zip', '.pyc') and path.is_file():
                result[path.relative_to(root).as_posix()] = file_digest(path)
    return result


def outdated(before, after):
    return sorted(p for p in before.keys() | after.keys() if before.get(p) != after.get(p))


def temporary_workspace(root):
    """Выбрать внешний каталог до копирования проекта."""
    try:
        parent = Path(tempfile.gettempdir()).resolve()
        if parent.is_relative_to(root.resolve()):
            raise OSError(f'{parent} находится внутри проекта')
        return tempfile.TemporaryDirectory(prefix='alcemy-check-', dir=parent)
    except OSError as error:
        print(f'ОШИБКА: не удалось создать временный каталог вне проекта ({error}). '
              'Укажите доступный внешний каталог через TMPDIR.', file=sys.stderr)
        return None


def execute(command, root, env):
    start = time.monotonic()
    result = subprocess.run(command, cwd=root, env=env, capture_output=True, text=True)
    return result.returncode, result.stdout + result.stderr, time.monotonic() - start


def report(command, outcome, failures):
    code, output, seconds = outcome
    print(f'$ {" ".join(command)}  [{seconds:.1f} с]', flush=True)
    if code:
        failures.append(command)
        print(output.rstrip(), flush=True)
    else:
        print('\n'.join(output.rstrip().splitlines()[-4:]) or 'OK', flush=True)
    return code == 0


def run(command, root, env, failures):
    return report(command, execute(command, root, env), failures)


def run_parallel(commands, root, env, failures, jobs):
    """Независимые проверки (браузерные тесты) — параллельно, вывод по порядку."""
    with ThreadPoolExecutor(max_workers=max(1, jobs)) as pool:
        outcomes = list(pool.map(lambda c: execute(c, root, env), commands))
    for command, outcome in zip(commands, outcomes):
        report(command, outcome, failures)


def changed_files(root):
    """Файлы, изменённые относительно общей ветки (коммиты, рабочая копия, новые). None — неизвестно."""
    files = set()
    for args in (['diff', '--no-renames', '--name-only', '-z', BASE+'...HEAD'],
                 ['diff', '--no-renames', '--name-only', '-z', 'HEAD'],
                 ['ls-files', '--others', '--exclude-standard', '-z']):
        result = subprocess.run(['git', '-c', 'core.quotepath=off', *args], cwd=root,
                                capture_output=True, text=True)
        if result.returncode:
            return None
        files.update(line for line in result.stdout.split('\0') if line)
    return files


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def run_browsers(scripts, root, env, failures, jobs):
    """Один порядок запуска и закрытия сервера для всех областей проверки."""
    executable = env.get('PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH', '/opt/pw-browsers/chromium')
    browser_env = dict(env, PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=executable, CHROMIUM_PATH=executable)
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(root)))
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    browser_env['ALCEMY_URL'] = f'http://127.0.0.1:{server.server_port}'
    try:
        run_parallel([['node', str(script)] for script in scripts], root, browser_env, failures, jobs)
    finally:
        server.shutdown()
        server.server_close()
        thread.join()


def release_builders(root, *, slow=False):
    """Основные генераторы полного выпуска; проверки свежести идут отдельно."""
    primary = [('scripts/' + name, *args) for name, *args in BUILDERS]
    if slow:
        primary.append(('scripts/report.py',))
    pairs = [('scripts/master_html.py', source.relative_to(root).with_suffix('').as_posix())
             for source in paired_html_sources(root, SPECIAL_HTML)]
    commands = coalesce_builders(primary + pairs + [('scripts/player_book.py',)], root)
    ordered = order_builders(commands, root)
    # Проверка паспорта моделей остаётся между обновлением Markdown и HTML.
    # Книга замыкает выпуск, после проверки комплекта мастера.
    primary_set = set(primary)
    stages = ([cmd for cmd in ordered if cmd in primary_set],
              [cmd for cmd in ordered if cmd[0] == 'scripts/master_html.py'],
              [cmd for cmd in ordered if cmd[0] == 'scripts/player_book.py'])
    staged = [cmd for stage in stages for cmd in stage]
    if order_builders(staged, root) != staged:
        raise ValueError('Граф полного выпуска противоречит границам этапов проверки')
    return stages


def check_full(root=ROOT, *, slow=False, browser=False, sources=False, jobs=4):
    started = time.monotonic()
    failures = []
    workspace = temporary_workspace(root)
    if workspace is None:
        return 1
    with workspace as directory:
        before = snapshot(root)
        copy = Path(directory)/'repo'
        shutil.copytree(root, copy, ignore=shutil.ignore_patterns('.git', '__pycache__', '*.zip'))
        env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1',
                   PYTHONPATH=os.pathsep.join((str(copy/'scripts'), str(copy/'scripts/cards'))))
        py = [sys.executable, '-B']
        try:
            primary, pairs, final = release_builders(copy, slow=slow)
        except (OSError, ValueError) as error:
            print(f'ОШИБКА: граф полного выпуска: {error}', file=sys.stderr)
            return 1
        test_dirs = sorted({p.parent for p in (copy/'scripts').rglob('test_*.py')})
        for test_dir in test_dirs:
            run(py+['-m', 'unittest', 'discover', '-s', str(test_dir.relative_to(copy)),
                    '-p', 'test_*.py'], copy, env, failures)
        run(py+['scripts/check_rule_documents.py'], copy, env, failures)
        run(py+['scripts/card_rule_lists.py'], copy, env, failures)
        run(py+['scripts/check_master_rulings.py'], copy, env, failures)
        run(py+['scripts/question_registry.py'], copy, env, failures)
        run(['node', 'scripts/cards/check_basic_recipe_progression.cjs'], copy, env, failures)
        run(['node', 'scripts/cards/check_brew_domain.cjs'], copy, env, failures)
        run(['node', 'scripts/cards/check_material_domain.cjs'], copy, env, failures)
        run(['node', 'scripts/cards/check_effect_domain.cjs'], copy, env, failures)
        run(['node', 'scripts/cards/check_combat_domain.cjs'], copy, env, failures)
        run(['node', 'scripts/cards/check_architecture_fixtures.cjs'], copy, env, failures)
        run(['node', 'scripts/cards/check_identity_audit.cjs'], copy, env, failures)
        run(['node', 'scripts/cards/check_transaction_baseline.cjs'], copy, env, failures)
        run(['node', 'scripts/ci/check_build_handoff.cjs'], copy, env, failures)
        run(py+['scripts/cards/check.py'], copy, env, failures)
        run(py+['scripts/economy_book.py', '--check'], copy, env, failures)
        for script in CHECKS:
            if sources:
                run(py+['scripts/'+script], copy, env, failures)
            run(py+['scripts/'+script, '--check'], copy, env, failures)
        for command in primary:
            run(py+list(command), copy, env, failures)
        if sources:
            run(py+['scripts/economy_conditions.py', '--write'], copy, env, failures)
        run(py+['scripts/economy_conditions.py', '--check'], copy, env, failures)
        # HTML с парным Markdown, кроме специализированных сборщиков.
        for command in pairs:
            run(py+list(command), copy, env, failures)
        run(['node', 'scripts/cards/test_import_snapshot.cjs'], copy, env, failures)
        run(py+['scripts/master_pack.py', '--check'], copy, env, failures)
        for command in final:
            run(py+list(command), copy, env, failures)
        run(py+['scripts/player_book.py', '--check'], copy, env, failures)
        run(py+['scripts/check_html_budget.py'], copy, env, failures)
        lint = subprocess.run(['node', '-e', "require.resolve('eslint'); require.resolve('globals')"],
                              cwd=copy, env=env, capture_output=True).returncode == 0
        run(['node', 'scripts/check_javascript.cjs', *(['--lint'] if lint else [])], copy, env, failures)
        if not lint:
            print('ESLint не установлен: структурную компиляцию проверили; линтер обязателен в CI')
        if browser:
            run_browsers([p.relative_to(copy) for p in sorted(copy.rglob('test_*.cjs'))
                          if p.name != 'test_import_snapshot.cjs'],
                         copy, env, failures, jobs)
        stale = outdated(before, snapshot(copy))
        # Полный граф теперь объявляет результаты; передача остаётся read-only
        # и разрешена только при всех успешных тестах и неизменном checkout.
        if stale and not failures and not sources and snapshot(root) == before:
            emit_handoff(copy, root, stale, published_outputs(primary + pairs + final, copy), 'full')
    if stale:
        print('Устаревшие файлы:')
        print('\n'.join('  '+p for p in stale))
    else:
        print('Устаревших нет')
    if snapshot(root) != before:
        print('ОШИБКА: checkout изменился во время проверки')
        return 1
    if failures:
        print(f'Проверок с ошибкой: {len(failures)}')
    print(f'Время: {time.monotonic() - started:.0f} с')
    return int(bool((stale and not sources) or failures))


# Источники запасов и ремёсел собираются до зависимых представлений.
MASTER_TEXT = ('Для мастера — начни отсюда', str(Path(MASTER_SHORT).with_suffix('')),
               'Для мастера — сводка варки', str(Path(MASTER_CHANGES).with_suffix('')))
MASTER_TEXT_PATHS = {name + suffix for name in MASTER_TEXT for suffix in ('.md', '.html')}
MASTER_PANEL_PATHS = {'Пульт мастера.html', 'Кампании/Талис/Материалы кампании/Образец — кровь шахтёра.md',
                      'Кампании/Талис/Материалы кампании/Образец — кровь шахтёра.html', 'scripts/cards/master_panel.py',
                      'scripts/cards/master_tpl.html', 'scripts/test_master_panel.cjs'}
MASTER_PACK_CODE = {'scripts/master_pack.py', 'scripts/test_master_pack.py'}

# Direct and transitive repository inputs of scenario_engine.py's grid.
MONTE_CARLO_INPUTS = frozenset({
    'scripts/scenario_engine.py', 'scripts/sim.py', 'scripts/sim_guidance.py',
    'scripts/rules_data.py', 'scripts/rules.json',
})

CHARACTER_CONTEXT_CHECK = ('docs/character-context/context-index.mjs', '--verify')
CHARACTER_GATE_CHECK = ('docs/character-context/analysis-gate.mjs', '--verify')
CHARACTER_ANALYSIS_DIR = 'Кампании/Талис/Талис — анализ персонажа/'

BUILD_SCOPE_ORDER = ('inventory', 'helper', 'crafts', 'master', 'master-text', 'master-panel',
                     'text', 'library', 'library-ui', 'session', 'shaerra', 'economy', 'master-pack',
                     'book', 'card-registry', 'character-context', 'routing', 'checks')


def scope_argument(value):
    scopes = value.split('+')
    if value == 'full' or (len(scopes) == len(set(scopes)) and set(scopes) <= set(BUILD_SCOPE_ORDER)):
        return value
    raise argparse.ArgumentTypeError('Неизвестная область: '+value)


def select_scope(files):
    """Небольшая явная карта областей; неизвестный общий код проверяется полностью."""
    if files is None:
        return 'full'
    files = set(files)
    from campaign_library import INPUTS as library_inputs, PAGE
    from document_paths import html_path, CARD_REGISTRY, markdown_path
    registry_inputs = {CARD_REGISTRY + '.md', markdown_path(ROOT, CARD_REGISTRY).relative_to(ROOT).as_posix(),
                       'scripts/cards/registry.py', 'scripts/cards/test_registry.py'}
    from frozen_sources import FROZEN, FROZEN_HTML, FROZEN_INTERVIEWS
    from player_book import BOOK, DOCUMENTS
    from master_pack import FILES as pack_inputs
    migration_manifest = 'docs/architecture/path-migrations-applied.json'
    manifest_path = ROOT / migration_manifest
    if not manifest_path.is_file():
        return 'full'
    migrations = json.loads(manifest_path.read_text(encoding='utf-8'))['migrations']
    # Moves must verify every dependent published artifact, not only link tests.
    if any({item['old'], item['new']} <= files for item in migrations):
        return 'full'
    migration_paths = {migration_manifest, 'docs/tasks/README.md',
                       *(item[key] for item in migrations for key in ('old', 'new')),
                       *(path for item in migrations for path in item['consumers'])}
    text_inputs = {DECISION_JOURNAL, QUESTION_QUEUE, BOOK + '.md', BOOK + '.html',
                   *(doc.filename for doc in DOCUMENTS)}
    paired_inputs = set()
    for source in paired_html_sources(ROOT, SPECIAL_HTML):
        paired_inputs.add(source.relative_to(ROOT).as_posix())
        text_inputs.add(source.relative_to(ROOT).as_posix())
        text_inputs.add(html_path(ROOT, source).relative_to(ROOT).as_posix())
    from session_kit import PAGES, PLAN, TALIS_STATE
    from current_inventory import POINTER, snapshot_inputs
    save_prefix = POINTER.parent.as_posix() + '/'
    save_changes = {name for name in files if name.startswith(save_prefix)}
    active_save_inputs = set()
    if save_changes:
        try:
            active_save_inputs = snapshot_inputs(ROOT)
        except (OSError, ValueError):
            # Не удаётся определить актуальный снимок — не сужать проверки.
            return 'full'
    from question_registry import OUTPUTS as QUESTION_OUTPUTS, LEGACY, LEGACY_APPENDIX
    registry_projection = {*QUESTION_OUTPUTS, LEGACY, LEGACY_APPENDIX}
    areas = set()
    for name in files:
        # Incoming links can also be inputs of a build; do not shadow its route.
        if name in migration_paths:
            areas.add('checks')
        if name in {'scripts/session_kit.py', 'scripts/session_search.py', 'scripts/test_session_kit.py', 'docs/architecture/session-query-benchmark.json', PLAN, TALIS_STATE, str(PAGES['talis']), str(PAGES['talis'].with_suffix('.json'))}:
            areas.add('session')
        elif name in {'scripts/cards/party_profile.json', 'scripts/cards/party_profile.py',
                       'scripts/cards/talis_resources.json'}:
            areas.update(('inventory', 'helper', 'crafts', 'session'))
        elif name.startswith('scripts/cards/crafts/') or name in {'scripts/cards/craft_embed.py','Шпаргалка кузнеца.html','Шпаргалка свитков.html'}:
            areas.add('crafts')
        elif name.startswith('Шаэрра/') or name == 'scripts/test_shaerra.cjs':
            areas.add('shaerra')
        elif name in {'scripts/check_all.py', 'scripts/test_check_all.py', '.github/workflows/check.yml'}:
            areas.add('routing')
        elif name in {'scripts/test_build_handoff.py', 'scripts/ci/build_handoff.py', 'scripts/ci/read_build_handoff.cjs', 'scripts/ci/check_build_handoff.cjs', 'scripts/cards/check_transaction_baseline.cjs', 'scripts/test_document_manifest.py', 'scripts/test_document_paths.py', 'scripts/battle_archive.py', 'scripts/test_battle_archive.py', 'Кампании/Талис/Боевые журналы/index.json', 'scripts/test_master_html.py', 'scripts/test_build_graph.py', 'scripts/test_migrated_paths.py', 'scripts/test_campaign_library.py', 'scripts/test_player_book_links.py', 'scripts/cards/check_architecture_fixtures.cjs', 'scripts/cards/check_identity_audit.cjs', 'scripts/cards/identity_audit_reference.cjs', 'docs/architecture/party-profile-migration.json', 'docs/architecture/recipe-knowledge-migration.json', 'docs/architecture/session19-replay.json', 'docs/architecture/catalog-identity-baseline.json', 'docs/architecture/recipe-price-impact.json'}:
            areas.add('checks')
        elif name in pack_inputs and name.endswith('.md'):
            areas.add('master-pack')
        elif name in FROZEN or name in FROZEN_HTML or name in FROZEN_INTERVIEWS:
            areas.add('checks')
        elif name in library_inputs or name == PAGE:
            areas.add('library')
            if name in paired_inputs:
                areas.add('text')
        elif name in {'scripts/campaign_library.py', 'scripts/campaign_library_tpl.html',
                       'scripts/test_campaign_library.cjs'}:
            areas.add('library-ui')
        elif name == 'scripts/player_book.py':
            # Renderer is imported by campaign_library.py.
            areas.update(('book', 'library-ui', 'checks'))
        elif name in {'scripts/current_inventory.py', 'scripts/test_current_inventory.py', 'scripts/cards/test_session19_brewing.cjs', TALIS_SHEET, TALIS_SHEET_HTML, 'Талис — лист персонажа.md', 'Талис — лист персонажа.html'} or name in active_save_inputs:
            areas.add('inventory')
        elif name.startswith(save_prefix):
            # Архивные снимки — исторические фикстуры восстановления и экономики.
            # Без полной карты их потребителей не ограничивать проверку запасами.
            if name.endswith('.json'):
                return 'full'
        elif name == 'scripts/cards/test_save_reliability.cjs':
            areas.update(('helper', 'crafts'))
        elif name in {'scripts/cards/helper.py', 'scripts/cards/test_table_tools.cjs', 'scripts/cards/test_table_combinations.cjs', 'scripts/cards/test_table_planning.cjs', 'scripts/cards/test_import_snapshot.cjs', 'scripts/cards/test_cloud_brewing.cjs', 'scripts/audit_tools/mobile_probe.js', 'Помощник варки.html', 'scripts/cards/helper_tpl.html', 'scripts/cards/brew_domain.js', 'scripts/cards/check_brew_domain.cjs', 'scripts/cards/recipe_domain.js', 'scripts/cards/material_domain.js', 'scripts/cards/check_material_domain.cjs', 'scripts/cards/effect_domain.js', 'scripts/cards/check_effect_domain.cjs', 'scripts/cards/combat_domain.js', 'scripts/cards/check_combat_domain.cjs', 'scripts/cards/table_tools.js', 'scripts/cards/table_storage.js', 'scripts/cards/table_combat.js', 'scripts/cards/table_materials.js', 'scripts/cards/table_combinations.js', 'scripts/cards/snapshot_contract.js', 'scripts/cards/check_basic_recipe_progression.cjs', 'docs/architecture/basic-recipe-progression-tests.json'}:
            areas.add('helper')
        elif name in MASTER_TEXT_PATHS:
            areas.add('master-text')
            if name == MASTER_SHORT:
                areas.add('master-panel')
        elif name in MASTER_PANEL_PATHS:
            areas.add('master-panel')
        elif name in MASTER_PACK_CODE:
            areas.add('master-pack')
        elif name.startswith('Для мастера —'):
            # Неизвестный материал мастера — сохранить прежний широкий маршрут.
            areas.add('master')
        elif name in registry_inputs:
            areas.add('card-registry')
        elif name in registry_projection:
            areas.add('text')
        elif name in {'scripts/player_book_tpl.html', 'scripts/test_player_book.cjs'}:
            areas.add('book')
        elif name == migration_manifest or (name in migration_paths and name.startswith('scripts/')
                                           and name.endswith('.md')):
            # The migration checks were already selected above. These paths are
            # documentation, not unknown shared Python/JS code.
            pass
        elif (name.startswith('docs/character-context/') and name.endswith(('.md', '.json', '.mjs'))
              or name.startswith(CHARACTER_ANALYSIS_DIR) and name.endswith('.md')):
            areas.add('character-context')
        elif name.startswith('scripts/') and name not in {'scripts/README.md'}:
            return 'full'
        elif name in {FULL_RULES, 'Алхимия Талиса — полные правила v0.3.md', TABLE_RULES, 'Алхимия Талиса — правила за столом.md',
                       CORE_RULES, CORE_RULES_HTML, 'Алхимия Талиса — ядро правил.md', FULL_RULES_HTML, 'Алхимия Талиса — правила v0.3.html',
                       TABLE_RULES_HTML, 'Алхимия Талиса — правила за столом.html', ELIXIR_CATALOG, ELIXIR_CATALOG_HTML, ELIXIR_REGISTRY, 'Карточки эликсиров.md',
                       'Карточки эликсиров.html'}:
            # Не заменять специализированные производители обычным HTML-рендером.
            return 'full'
        elif not name.endswith(('.md', '.html')):
            return 'full'
        elif name.endswith('.html') and not name.startswith('Для игрока — книга'):
            # Рукописные интерактивные страницы могут влиять на несколько областей.
            if name in text_inputs:
                areas.add('text')
            elif not (ROOT / name).with_suffix('.md').exists():
                return 'full'
        elif name in text_inputs:
            areas.add('text')
    return '+'.join(area for area in BUILD_SCOPE_ORDER if area in areas) or 'text'


def scoped_plan(scope, root, files=()):
    """Объединить адресные маршруты, сохраняя порядок и исключая дубли."""
    scopes = set(scope.split('+'))
    if 'master' in scopes:
        scopes.difference_update({'master-text', 'master-panel'})
    if 'checks' in scopes:
        scopes.discard('routing')  # The broader checks already exercise these tests.
    if 'library-ui' in scopes:
        scopes.discard('library')
    plans = [single_scope_plan(area, root, files) for area in BUILD_SCOPE_ORDER if area in scopes]
    builders, checks, browsers = (
        list(dict.fromkeys(command for plan in plans for command in plan[index]))
        for index in range(3))
    outputs = set().union(*(plan[3] for plan in plans))
    from master_pack import FILES
    if outputs.intersection(FILES) or set(files).intersection(FILES) or 'master-pack' in scopes:
        builders.append(('scripts/master_pack.py',))
        checks.append(('scripts/master_pack.py', '--check'))
    builders = coalesce_builders(builders, root)
    return order_builders(builders, root), list(dict.fromkeys(checks)), browsers, published_outputs(builders, root)


def single_scope_plan(scope, root, files):
    """Сборщики, проверки, браузерные сценарии и разрешённые результаты области."""
    builders, checks, browsers = [], [], []
    def html(name):
        builders.append(('scripts/master_html.py', name))
    if scope in {'inventory', 'helper'}:
        if scope == 'inventory':
            builders.append(('scripts/current_inventory.py', '--write'))
            html(TALIS_SHEET.removesuffix('.md'))
            checks += [('scripts/current_inventory.py', '--check'), ('scripts/test_current_inventory.py',)]
        builders.append(('scripts/cards/helper.py',))
        checks += [('scripts/cards/test_seed_inventory.py',), ('scripts/cards/test_combat_limits.py',), ('scripts/cards/test_catalog_identity.py',),
                   ('scripts/cards/test_import_snapshot.cjs',), ('scripts/cards/check_basic_recipe_progression.cjs',), ('scripts/cards/check_brew_domain.cjs',), ('scripts/cards/check_material_domain.cjs',), ('scripts/cards/check_effect_domain.cjs',), ('scripts/cards/check_combat_domain.cjs',), ('scripts/cards/check_architecture_fixtures.cjs',), ('scripts/cards/check_identity_audit.cjs',), ('scripts/cards/check_transaction_baseline.cjs',)]
        browsers = ['scripts/cards/'+n for n in ('test_held_shadow.cjs','test_save_reliability.cjs','test_session17_snapshot.cjs','test_session19_brewing.cjs','test_table_tools.cjs')]
        if scope == 'helper':
            browsers = sorted(p.relative_to(root).as_posix() for p in (root/'scripts/cards').glob('test_*.cjs') if p.name != 'test_import_snapshot.cjs')
        if scope == 'inventory' and {TALIS_SHEET, 'Талис — лист персонажа.md'}.intersection(files):
            # Пульт читает раздел «Алхимия» листа, вне генерируемых блоков запасов.
            builders.append(('scripts/cards/master_panel.py',))
            browsers.append('scripts/test_master_panel.cjs')
    elif scope == 'crafts':
        builders = [('scripts/cards/craft_embed.py',), ('scripts/cards/helper.py',), ('scripts/cards/master_panel.py',)]
        checks = [('scripts/cards/craft_embed.py','--check'), ('scripts/cards/test_import_snapshot.cjs',)]
        browsers = ['scripts/cards/test_claude_review.cjs','scripts/cards/test_save_reliability.cjs','scripts/test_master_panel.cjs']
    elif scope in {'master', 'master-text', 'master-panel'}:
        if scope in {'master', 'master-text'}:
            selected = [name for name in MASTER_TEXT
                        if name + '.md' in files or name + '.html' in files]
            for name in (MASTER_TEXT if scope == 'master' or not selected else selected):
                html(name)
        if scope == 'master':
            builders.append(('scripts/cards/gen.py',))
        if scope in {'master', 'master-panel'}:
            builders.append(('scripts/cards/master_panel.py',))
            browsers = ['scripts/test_master_panel.cjs']
        checks += [('scripts/check_master_rulings.py',), ('scripts/test_master_pack.py',)]
    elif scope == 'master-pack':
        if MASTER_PACK_CODE.intersection(files):
            checks.append(('scripts/test_master_pack.py',))
    elif scope == 'economy':
        checks += [('-m','unittest','discover','-s','scripts','-p','test_economy*.py'),
                   ('scripts/test_alchemy_guidance.py',), ('scripts/elixir_price_audit.py','--check'), ('scripts/economy_book.py','--check')]
    elif scope == 'shaerra':
        browsers = ['scripts/test_shaerra.cjs']
    elif scope in {'library', 'library-ui'}:
        builders = [('scripts/campaign_library.py',)]
        checks = [('scripts/campaign_library.py', '--check')]
        if scope == 'library-ui':
            checks.append(('scripts/test_campaign_library.py',))
            browsers = ['scripts/test_campaign_library.cjs']
    elif scope == 'card-registry':
        builders = [('scripts/cards/registry.py',)]
        checks = [('scripts/cards/test_registry.py',), ('scripts/test_migrated_paths.py',)]
    elif scope == 'book':
        builders = [('scripts/player_book.py',)]
        checks = [('scripts/player_book.py', '--check')]
        browsers = ['scripts/test_player_book.cjs']
    elif scope == 'character-context':
        checks = [CHARACTER_CONTEXT_CHECK, CHARACTER_GATE_CHECK]
    elif scope == 'routing':
        checks = [('scripts/test_check_all.py',), ('scripts/test_build_graph.py',), ('scripts/test_document_manifest.py',)]
    elif scope == 'checks':
        checks = [('scripts/test_check_all.py',), ('scripts/test_build_handoff.py',), ('scripts/ci/check_build_handoff.cjs',), ('scripts/cards/check_transaction_baseline.cjs',), ('scripts/test_document_manifest.py',),
                  ('scripts/test_document_paths.py',), ('scripts/test_battle_archive.py',), ('scripts/test_master_html.py',),
                  ('scripts/test_build_graph.py',), ('scripts/test_migrated_paths.py',),
                  ('scripts/test_campaign_library.py',), ('scripts/test_player_book_links.py',), ('scripts/cards/check_architecture_fixtures.cjs',), ('scripts/cards/check_identity_audit.cjs',), ('scripts/cards/check_basic_recipe_progression.cjs',), ('scripts/cards/test_catalog_identity.py',)]
    elif scope == 'text':
        from document_paths import html_path, paired_html_sources
        for source in paired_html_sources(root, SPECIAL_HTML):
            if source.relative_to(root).as_posix() in files or html_path(root, source).relative_to(root).as_posix() in files:
                html(source.relative_to(root).with_suffix('').as_posix())
        from question_registry import OUTPUTS, QUEUE, JOURNAL, LEGACY, LEGACY_APPENDIX
        if set(files).intersection({QUEUE, JOURNAL, LEGACY, LEGACY_APPENDIX, *OUTPUTS}):
            builders.append(('scripts/question_registry.py', '--write'))
            checks.extend([('scripts/question_registry.py',), ('scripts/test_question_registry.py',)])
    from player_book import BOOK, DOCUMENTS
    book_inputs = {BOOK + '.md', BOOK + '.html', *(doc.filename for doc in DOCUMENTS)}
    if scope in {'inventory', 'economy', 'master'} or book_inputs.intersection(files):
        builders.append(('scripts/player_book.py',))
    from session_kit import PLAN, SCROLL_VIEW, SESSION19_LOG
    needs_talis_kit = (scope in {'session', 'inventory'}
                       or scope in {'library', 'library-ui'} and SESSION19_LOG in files
                       or scope == 'crafts' and (not files or str(SCROLL_VIEW) in files))
    if needs_talis_kit:
        command = ('scripts/session_kit.py', '--campaign', 'talis')
        builders.append(command)
        checks.extend([(*command, '--check'), ('scripts/test_session_kit.py',)])
        if PLAN in files:
            checks.append(('scripts/development_strategy.py', '--check'))
    shared_session = {'scripts/session_kit.py', 'scripts/session_search.py', 'scripts/test_session_kit.py'}
    if scope == 'shaerra' or (scope == 'session' and shared_session.intersection(files)):
        command = ('scripts/session_kit.py', '--campaign', 'shaerra')
        builders.append(command)
        checks.append((*command, '--check'))
    return builders, checks, browsers, published_outputs(builders, root)


def check(root=ROOT, *, slow=False, browser=False, sources=False, quick=False,
          jobs=4, scope=None, files=None, build=False):
    if scope is None:
        scope = select_scope(set(files) if files is not None else changed_files(root)) if quick else 'full'
    if scope == 'full':
        if build:
            raise ValueError('--build требует конкретной области; полный прогон ничего не записывает')
        return check_full(root, slow=slow, browser=browser, sources=sources, jobs=jobs)
    started = time.monotonic()
    files = set(files if files is not None else changed_files(root) or ())
    if any(Path(p).is_absolute() or '..' in Path(p).parts for p in files):
        raise ValueError('--files принимает только пути внутри проекта')
    try:
        builders, checks, browsers, outputs = scoped_plan(scope, root, files)
    except (OSError, ValueError) as error:
        print(f'ОШИБКА: граф адресной сборки: {error}', file=sys.stderr)
        return 1
    print(f'Область: {scope}; сборщиков {len(builders)}, проверок {len(checks)}, браузерных сценариев {len(browsers)}', flush=True)
    if not (builders or checks or browsers):
        print('ПРОПУЩЕНО: автоматические проверки не выбраны. Нужна ручная сверка текста; это не успешный прогон.')
        return 2
    failures = []
    workspace = temporary_workspace(root)
    if workspace is None:
        return 1
    with workspace as directory:
        before = snapshot(root)
        copy = Path(directory)/'repo'
        shutil.copytree(root, copy, ignore=shutil.ignore_patterns('.git','__pycache__','*.zip'))
        env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1', PYTHONPATH=os.pathsep.join((str(copy/'scripts'),str(copy/'scripts/cards'))))
        py = [sys.executable, '-B']
        for args in builders + checks:
            command = ['node', *args] if args[0].endswith(('.cjs', '.mjs')) else py + list(args)
            # Pinned Git blobs are read from the checkout by both character checks.
            command_root = root if args in (CHARACTER_CONTEXT_CHECK, CHARACTER_GATE_CHECK) else copy
            if not run(command, command_root, env, failures):
                break
        if slow and not failures:
            run(py+['scripts/report.py'], copy, env, failures)
        if not failures:
            missing = sorted(name for name in outputs if not (copy / name).is_file())
            if missing:
                print('ОШИБКА: объявленные результаты не созданы: ' + ', '.join(missing), file=sys.stderr)
                return 1
        if browsers and not failures:
            run_browsers(browsers, copy, env, failures, jobs)
        stale = outdated(before, snapshot(copy))
        if snapshot(root) != before:
            print('ОШИБКА: checkout изменился во время проверки; запись отменена')
            return 1
        if build and not failures:
            unexpected = set(stale) - outputs
            if unexpected:
                print('Сборка затронула необъявленные файлы:', ', '.join(sorted(unexpected)))
                return 1
            # Проверять весь набор до первой записи, в том числе после браузеров.
            missing = sorted(name for name in outputs if not (copy / name).is_file())
            if missing:
                print('ОШИБКА: объявленные результаты исчезли: ' + ', '.join(missing), file=sys.stderr)
                return 1
            for name in sorted(outputs):
                (root/name).parent.mkdir(parents=True,exist_ok=True)
                shutil.copy2(copy/name,root/name)
            print('Перенесены только результаты выбранной области.')
        elif stale:
            print('Устаревшие файлы:\n'+'\n'.join('  '+p for p in stale))
            if not failures and not sources:
                emit_handoff(copy, root, stale, outputs, scope)
        print(f'Время: {time.monotonic()-started:.1f} с')
        return int(bool(failures or stale and not (sources or build)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--slow', action='store_true', help='Также пересчитать экономику')
    parser.add_argument('--browser', action='store_true', help='Также запустить Playwright')
    parser.add_argument('--sources', action='store_true', help='Проверить исходники и свежую сборку; устаревшие готовые документы сообщить без ошибки')
    parser.add_argument('--quick', action='store_true',
                        help='Выбрать область по изменённым файлам; неизвестные общие изменения требуют полного прогона')
    parser.add_argument('--scope', type=scope_argument, help='Явно выбрать область или несколько областей через + (например library+shaerra)')
    parser.add_argument('--files', nargs='*', help='Изменённые файлы; пустой список означает отсутствие изменений')
    parser.add_argument('--plan', action='store_true', help='Вывести JSON плана без запуска проверок и сборки')
    parser.add_argument('--details', action='store_true', help='Добавить команды, выходы и известные рёбра графа')
    parser.add_argument('--build', action='store_true', help='После успешных точечных проверок перенести только объявленные результаты сборки')
    parser.add_argument('--jobs', type=int, default=min(4, os.cpu_count() or 1),
                        help='Сколько браузерных тестов запускать одновременно')
    args = parser.parse_args()
    if args.plan:
        files = set(args.files) if args.files is not None else changed_files(ROOT)
        scope = args.scope or (select_scope(files) if args.quick else 'full')
        try:
            builders, checks, browsers, outputs = scoped_plan(scope, ROOT, files or ())
            stages = release_builders(ROOT, slow=args.slow) if scope == 'full' and args.details else None
        except (OSError, ValueError) as error:
            print(f'ОШИБКА: граф сборки: {error}', file=sys.stderr)
            return 1
        plan = dict(scope=scope, automatic=scope == 'full' or bool(builders or checks or browsers),
                    monte_carlo=args.scope == 'full' or files is None or bool(MONTE_CARLO_INPUTS & files),
                    node=scope == 'full' or bool(browsers) or any(command[0].endswith(('.cjs', '.mjs')) for command in builders + checks),
                    browser=args.browser if scope == 'full' else bool(browsers),
                    python=scope == 'full' or 'routing' in scope.split('+') or any(p.endswith('.py') for p in files or ()),
                    files=sorted(files) if files is not None else None)
        if args.details:
            if scope == 'full':
                commands = [command for stage in stages for command in stage]
                plan['builders'] = commands
                plan['outputs'] = sorted(published_outputs(commands, ROOT))
                plan['graph'] = describe_graph(commands, ROOT)
                plan['command'] = ['python3', '-B', 'scripts/check_all.py',
                                   *(['--slow'] if args.slow else []),
                                   *(['--browser'] if args.browser else []),
                                   *(['--sources'] if args.sources else [])]
            else:
                plan.update(builders=builders, checks=checks, browsers=browsers, outputs=sorted(outputs),
                            graph=describe_graph(builders, ROOT))
        print(json.dumps(plan, ensure_ascii=False))
        return 0
    return check(slow=args.slow, browser=args.browser, sources=args.sources, quick=args.quick, jobs=args.jobs, scope=args.scope, files=args.files, build=args.build)


if __name__ == '__main__':
    raise SystemExit(main())
