"""Проверка новых, удалённых и изменённых артефактов без побочных записей."""
from pathlib import Path
from document_paths import DECISION_JOURNAL, MASTER_SHORT
import contextlib
import io
import json
import hashlib
import subprocess
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from check_all import changed_files, check, main, release_builders, select_scope, scoped_plan, outdated, snapshot


class CheckAllTests(unittest.TestCase):
    def setUp(self):
        # Ожидаемые ошибки искусственных сборщиков не засоряют итог прогона.
        self.enterContext(contextlib.redirect_stdout(io.StringIO()))

    def test_private_character_context_routes_to_index_and_gate_without_release(self):
        from check_all import CHARACTER_CONTEXT_CHECK, CHARACTER_ANALYSIS_DIR
        files = {
            'docs/character-context/current-character-context.md',
            'docs/character-context/psychological-dynamics-map.json',
            'docs/character-context/context-index.mjs',
            'docs/character-context/analysis-gate.mjs',
            CHARACTER_ANALYSIS_DIR + 'Авторские уточнения.md',
        }
        self.assertEqual(select_scope(files), 'character-context')
        self.assertEqual(scoped_plan('character-context', Path('.'), files),
                         ([], [CHARACTER_CONTEXT_CHECK,
                               ('docs/character-context/analysis-gate.mjs', '--verify')], [], set()))
        self.assertEqual(select_scope(files | {'scripts/rules.json'}), 'full')
        self.assertEqual(select_scope(files | {'scripts/cards/helper_tpl.html'}),
                         'helper+character-context')

    def test_compare_detects_added_removed_and_changed(self):
        self.assertEqual(outdated({'same': b'x', 'old': b'a', 'gone': b'z'},
                                  {'same': b'x', 'old': b'b', 'new': b'z'}), ['gone', 'new', 'old'])

    def test_git_rename_keeps_both_paths_for_routing(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            def git(*args):
                subprocess.run(['git', *args], cwd=root, capture_output=True, check=True)
            git('init')
            old = 'Старый источник.md'
            new = 'Новый источник.md'
            (root/old).write_text('Содержимое')
            git('add', '--', old)
            git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
                'commit', '-m', 'Baseline')
            git('mv', '--', old, new)
            with patch('check_all.BASE', 'HEAD'):
                self.assertEqual(changed_files(root), {old, new})

    def test_snapshot_ignores_git_archives_and_bytecode(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for name in ('x.md', 'x.zip', '.git/config', '__pycache__/x.pyc'):
                path = root/name
                path.parent.mkdir(exist_ok=True)
                path.write_bytes(b'x')
            self.assertEqual(snapshot(root), {'x.md': hashlib.sha256(b'x').digest()})

    def test_checks_reject_temporary_locations_inside_project_before_copying(self):
        with tempfile.TemporaryDirectory() as directory:
            parent = Path(directory)
            root = parent/'project'
            nested = root/'tmp'
            nested.mkdir(parents=True)
            alias = parent/'alias'
            alias.symlink_to(nested, target_is_directory=True)
            for location in (root, nested, alias):
                with self.subTest(location=location), \
                        patch('check_all.tempfile.gettempdir', return_value=str(location)), \
                        patch('check_all.shutil.copytree') as copy, \
                        contextlib.redirect_stderr(io.StringIO()) as errors:
                    self.assertEqual(check(root), 1)
                    self.assertEqual(check(root, scope='checks', files=[]), 1)
                    copy.assert_not_called()
                    self.assertIn('внутри проекта', errors.getvalue())
                    self.assertIn('TMPDIR', errors.getvalue())
            self.assertEqual(list(nested.iterdir()), [])

    def test_checks_report_unavailable_temporary_directory(self):
        with patch('check_all.tempfile.TemporaryDirectory', side_effect=PermissionError('нет доступа')), \
                patch('check_all.shutil.copytree') as copy, \
                contextlib.redirect_stderr(io.StringIO()) as errors:
            self.assertEqual(check(), 1)
            self.assertEqual(check(scope='checks', files=[]), 1)
            copy.assert_not_called()
            self.assertIn('нет доступа', errors.getvalue())
            self.assertIn('TMPDIR', errors.getvalue())

    @staticmethod
    def write_test_pointer(root):
        from current_inventory import POINTER
        path = root / POINTER
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text('{"snapshot":"test.json"}', encoding='utf-8')

    def test_missing_pointer_fails_build_without_subprocess_or_checkout_mutation(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'scripts').mkdir()
            before = snapshot(root)
            with patch('check_all.run') as run, contextlib.redirect_stderr(io.StringIO()) as errors:
                self.assertEqual(check(root), 1)
                self.assertEqual(check(root, scope='helper', files=[]), 1)
                run.assert_not_called()
                self.assertIn('граф', errors.getvalue())
                self.assertIn('current.json', errors.getvalue())
            self.assertEqual(snapshot(root), before)

    def test_build_mutates_only_temporary_copy_and_fails_on_stale_file(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root/'scripts').mkdir()
            (root/'x.md').write_bytes(b'old')
            self.write_test_pointer(root)
            before = snapshot(root)
            def build(command, copy, env, failures):
                self.assertNotEqual(copy, root)
                self.assertFalse((copy/'.git').exists())
                (copy/'x.md').write_bytes(b'new')
            with patch('check_all.run', side_effect=build), \
                    patch('check_all.subprocess.run', return_value=SimpleNamespace(returncode=1)):
                self.assertEqual(check(root), 1)
                self.assertEqual(check(root, sources=True), 0)
            self.assertEqual(snapshot(root), before)


    def test_sources_keeps_failed_checks_fatal(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory);(root/'scripts').mkdir()
            self.write_test_pointer(root)
            def fail(command, copy, env, failures):
                failures.append(command)
                return False
            with patch('check_all.run',side_effect=fail), \
                    patch('check_all.subprocess.run', return_value=SimpleNamespace(returncode=1)):
                self.assertEqual(check(root,sources=True),1)

    def test_scope_selects_related_checks_and_falls_back_for_shared_code(self):
        for files, expected in (({DECISION_JOURNAL}, 'text+checks'),
                                ({'Кампании/Талис/Материалы персонажа/Талис — лист персонажа.md'}, 'inventory+checks'),
                                ({'scripts/cards/helper.py'}, 'helper'),
                                ({'scripts/cards/test_save_reliability.cjs'}, 'helper+crafts'),
                                ({'scripts/cards/test_table_tools.cjs'}, 'helper'),
                                ({'scripts/cards/test_table_combinations.cjs'}, 'helper'),
                                ({'scripts/cards/test_table_planning.cjs'}, 'helper'),
                                ({'scripts/cards/test_import_snapshot.cjs'}, 'helper'),
                                ({'scripts/cards/test_cloud_brewing.cjs'}, 'helper'),
                                ({'scripts/audit_tools/mobile_probe.js'}, 'helper'),
                                ({'Для мастера — начни отсюда.md'}, 'master-text+checks'),
                                ({'Шаэрра/README.md'}, 'shaerra'),
                                (None, 'full'), ({'x.json'}, 'full'),
                                ({'scripts/report.py'}, 'full'),
                                ({'scripts/check_all.py'}, 'routing'),
                                ({'.github/workflows/check.yml'}, 'routing'),
                                ({'scripts/campaign_library.py'}, 'library-ui'),
                                ({'scripts/campaign_library_tpl.html'}, 'library-ui'),
                                ({'Шаэрра/README.md', 'Кампании/Талис/Материалы персонажа/Талис — лист персонажа.md'}, 'inventory+shaerra+checks')):
            with self.subTest(files=files):
                self.assertEqual(select_scope(files), expected)

    def test_helper_only_sources_do_not_trigger_full_project(self):
        for filename in ('table_storage.js', 'table_combat.js', 'table_materials.js',
                         'table_combinations.js', 'table_tools.js'):
            path = 'scripts/cards/' + filename
            with self.subTest(path=path):
                self.assertEqual(select_scope({path}), 'helper')
                builders, checks, _, outputs = scoped_plan('helper', Path('.'), {path})
                self.assertIn(('scripts/cards/helper.py',), builders)
                self.assertIn(('scripts/cards/test_import_snapshot.cjs',), checks)
                self.assertEqual(builders, [('scripts/cards/helper.py',)])
                self.assertEqual(outputs, {'Помощник варки.html'})
                self.assertNotIn(('scripts/current_inventory.py', '--check'), checks)
        self.assertEqual(select_scope({'scripts/cards/cards_data.py'}), 'full')
        self.assertEqual(select_scope({'scripts/rules.json'}), 'full')

    def test_brew_domain_routes_to_helper_with_pure_checks(self):
        for path in ('scripts/cards/brew_domain.js', 'scripts/cards/check_brew_domain.cjs'):
            with self.subTest(path=path):
                self.assertEqual(select_scope({path}), 'helper')
                builders, checks, _, outputs = scoped_plan('helper', Path('.'), {path})
                self.assertIn(('scripts/cards/helper.py',), builders)
                self.assertIn(('scripts/cards/check_brew_domain.cjs',), checks)
                self.assertIn('Помощник варки.html', outputs)

    def test_material_domain_routes_to_helper_with_pure_checks(self):
        for path in ('scripts/cards/material_domain.js', 'scripts/cards/check_material_domain.cjs'):
            with self.subTest(path=path):
                self.assertEqual(select_scope({path}), 'helper')
                builders, checks, _, outputs = scoped_plan('helper', Path('.'), {path})
                self.assertIn(('scripts/cards/helper.py',), builders)
                self.assertIn(('scripts/cards/check_material_domain.cjs',), checks)
                self.assertIn('Помощник варки.html', outputs)

    def test_effect_domain_routes_to_helper_with_pure_checks(self):
        for path in ('scripts/cards/effect_domain.js', 'scripts/cards/check_effect_domain.cjs'):
            with self.subTest(path=path):
                self.assertEqual(select_scope({path}), 'helper')
                builders, checks, _, outputs = scoped_plan('helper', Path('.'), {path})
                self.assertIn(('scripts/cards/helper.py',), builders)
                self.assertIn(('scripts/cards/check_effect_domain.cjs',), checks)
                self.assertIn('Помощник варки.html', outputs)

    def test_combat_domain_routes_to_helper_with_pure_checks(self):
        for path in ('scripts/cards/combat_domain.js', 'scripts/cards/check_combat_domain.cjs'):
            with self.subTest(path=path):
                self.assertEqual(select_scope({path}), 'helper')
                builders, checks, _, outputs = scoped_plan('helper', Path('.'), {path})
                self.assertIn(('scripts/cards/helper.py',), builders)
                self.assertIn(('scripts/cards/check_combat_domain.cjs',), checks)
                self.assertIn('Помощник варки.html', outputs)

    def test_text_scope_resolves_relocated_html_output(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            manifest = root / 'docs/architecture/path-migrations-applied.json'
            manifest.parent.mkdir(parents=True)
            manifest.write_text('{"migrations": []}', encoding='utf-8')
            source = 'Дополнительные материалы/Бонусы качества по карточкам.md'
            output = 'Дополнительные материалы/Бонусы качества по карточкам.html'
            (root / source).parent.mkdir(parents=True, exist_ok=True)
            (root / source).write_text('Источник')
            (root / output).parent.mkdir(parents=True, exist_ok=True)
            (root / output).write_text('HTML')
            for present in (True, False):
                if not present:
                    (root / output).unlink()
                for changed in (source, output):
                    with self.subTest(present=present, changed=changed):
                        with patch('check_all.ROOT', root):
                            self.assertEqual(select_scope({changed}), 'text')
                        builders, _, _, outputs = scoped_plan('text', root, {changed})
                        self.assertIn(('scripts/master_html.py', 'Дополнительные материалы/Бонусы качества по карточкам'), builders)
                        self.assertIn(output, outputs)

    def test_specialized_generated_outputs_have_nonempty_routes(self):
        for name in ('Алхимия Талиса — правила v0.3.html', 'Правила/Телессия/Алхимия/Алхимия Талиса — правила v0.3.html',
                     'Правила/Телессия/Алхимия/Алхимия Талиса — полные правила v0.3.md',
                     'Алхимия Талиса — правила за столом.html', 'Правила/Телессия/Алхимия/Алхимия Талиса — правила за столом.html', 'Правила/Телессия/Алхимия/Алхимия Талиса — правила за столом.md',
                     'Карточки эликсиров.md', 'Карточки эликсиров.html', 'Правила/Телессия/Алхимия/Карточки эликсиров.md', 'Правила/Телессия/Алхимия/Карточки эликсиров.html'):
            with self.subTest(name=name):
                self.assertEqual(select_scope({name}), 'full')
        from player_book import BOOK
        file = BOOK + '.html'
        self.assertEqual(select_scope({file}), 'text')
        builders, _, _, outputs = scoped_plan('text', Path('.'), {file})
        self.assertEqual(builders, [('scripts/player_book.py',)])
        self.assertEqual(outputs, {file})

    def test_document_regressions_run_in_checks_scope(self):
        for file in ('scripts/test_document_manifest.py', 'scripts/test_document_paths.py',
                     'scripts/test_master_html.py', 'scripts/test_build_graph.py'):
            self.assertEqual(select_scope({file}), 'checks')
            _, checks, _, _ = scoped_plan('checks', Path('.'), {file})
            self.assertIn((file,), checks)
        # Production changes still require the complete regression.
        for file in ('scripts/document_paths.py', 'scripts/master_html.py'):
            self.assertEqual(select_scope({file}), 'full')

    def test_checks_plan_requires_node_without_browser(self):
        output = io.StringIO()
        with patch('sys.argv', ['check_all', '--quick', '--browser', '--plan',
                                '--files', 'docs/architecture/recipe-price-impact.json']), \
                contextlib.redirect_stdout(output):
            self.assertEqual(main(), 0)
        plan = json.loads(output.getvalue())
        self.assertEqual(plan['scope'], 'checks')
        self.assertTrue(plan['node'])
        self.assertFalse(plan['browser'])

    def test_architecture_acceptance_fixtures_have_addressed_routes(self):
        for file in ('docs/architecture/basic-recipe-progression-tests.json',
                     'scripts/cards/check_basic_recipe_progression.cjs',
                     'scripts/cards/recipe_domain.js'):
            with self.subTest(file=file):
                self.assertEqual(select_scope({file}), 'helper')
                _, checks, _, _ = scoped_plan('helper', Path('.'), {file})
                self.assertIn(('scripts/cards/check_basic_recipe_progression.cjs',), checks)
        file = 'docs/architecture/session-query-benchmark.json'
        self.assertEqual(select_scope({file}), 'session')
        _, checks, _, _ = scoped_plan('session', Path('.'), {file})
        self.assertIn(('scripts/test_session_kit.py',), checks)

    def test_historical_migration_fixtures_have_lightweight_check_route(self):
        paths = ('scripts/cards/check_architecture_fixtures.cjs',
                 'docs/architecture/party-profile-migration.json',
                 'docs/architecture/recipe-knowledge-migration.json',
                 'docs/architecture/session19-replay.json',
                 'docs/architecture/catalog-identity-baseline.json',
                 'docs/architecture/recipe-price-impact.json')
        command = ('scripts/cards/check_architecture_fixtures.cjs',)
        for file in paths:
            with self.subTest(file=file):
                self.assertEqual(select_scope({file}), 'checks')
                builders, checks, browsers, outputs = scoped_plan('checks', Path('.'), {file})
                self.assertEqual(builders, [])
                self.assertEqual(browsers, [])
                self.assertFalse(outputs)
                self.assertIn(command, checks)
                self.assertIn(('scripts/cards/check_basic_recipe_progression.cjs',), checks)
        _, checks, _, _ = scoped_plan('inventory', Path('.'))
        self.assertIn(command, checks)

    def test_mixed_log_and_document_keep_both_addressed_routes(self):
        from campaign_library import LOGS
        document = 'Кампании/Талис/Аналитика/Талис — тактическая памятка.md'
        for changed in (document, document.replace('.md', '.html')):
            with self.subTest(changed=changed):
                self.assertEqual(select_scope({LOGS, changed}), 'text+library+checks')
        self.assertEqual(select_scope({LOGS, 'README.md'}), 'library')
        self.assertEqual(select_scope({document}), 'text+checks')

    def test_combined_plan_deduplicates_and_orders_builders(self):
        files = {'Источники/Сохранения/current.json', 'Шаэрра/README.md', DECISION_JOURNAL}
        scope = select_scope(files)
        self.assertEqual(scope, 'inventory+text+shaerra+checks')
        builders, checks, browsers, outputs = scoped_plan(scope, Path('.'), files)
        self.assertEqual(builders.count(('scripts/player_book.py',)), 1)
        self.assertLess(builders.index(('scripts/current_inventory.py', '--write')),
                        builders.index(('scripts/session_kit.py', '--campaign', 'talis')))
        self.assertLess(builders.index(('scripts/question_registry.py', '--write')),
                        builders.index(('scripts/player_book.py',)))
        self.assertIn(('scripts/session_kit.py', '--campaign', 'shaerra', '--check'), checks)
        self.assertIn('scripts/test_shaerra.cjs', browsers)
        self.assertIn('Шаэрра/На игре.json', outputs)

    def test_master_package_runs_after_rendering_inputs(self):
        document = 'Кампании/Талис/Расчёты экономики/Экономика алхимии — для мастера'
        builders, _, _, _ = scoped_plan('master+text', Path('.'), {document + '.md'})
        self.assertLess(builders.index(('scripts/master_html.py', document)),
                        builders.index(('scripts/master_pack.py',)))

    def test_party_profile_updates_all_consumers(self):
        path = 'scripts/cards/party_profile.json'
        scope = select_scope({path})
        self.assertEqual(scope, 'inventory+helper+crafts+session')
        builders, _, _, _ = scoped_plan(scope, Path('.'), {path})
        self.assertIn(('scripts/cards/helper.py',), builders)
        self.assertIn(('scripts/cards/craft_embed.py',), builders)
        self.assertIn(('scripts/current_inventory.py', '--write'), builders)
        self.assertIn(('scripts/player_book.py',), builders)
        self.assertIn(('scripts/session_kit.py', '--campaign', 'talis'), builders)

    def test_full_release_has_contracts_and_no_duplicate_html_writes(self):
        from build_graph import dependencies, contract
        from check_all import SPECIAL_HTML
        from document_paths import paired_html_sources
        root = Path(__file__).resolve().parents[1]
        for slow in (False, True):
            primary, pairs, final = release_builders(root, slow=slow)
            commands = primary + pairs + final
            self.assertEqual(len(commands), len(set(commands)))
            self.assertEqual(final, [('scripts/player_book.py',)])
            self.assertEqual(('scripts/report.py',) in primary, slow)
            self.assertEqual(len(pairs), len(list(paired_html_sources(root, SPECIAL_HTML))) - 2)
            for consumer, producers in dependencies(commands, root).items():
                for producer in producers:
                    self.assertLess(commands.index(producer), commands.index(consumer))
            for output in ('Правила/Телессия/Алхимия/Алхимия Талиса — ядро правил.html', 'Кампании/Талис/Материалы кампании/Образец — кровь шахтёра.html'):
                self.assertEqual([cmd for cmd in commands if output in contract(cmd, root).outputs],
                                 [('scripts/cards/master_panel.py',)])

    def test_snapshot_routes_follow_pointer_not_historical_filename(self):
        from current_inventory import POINTER
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            manifest = root / 'docs/architecture/path-migrations-applied.json'
            manifest.parent.mkdir(parents=True)
            manifest.write_text('{"migrations": []}', encoding='utf-8')
            (root / POINTER.parent).mkdir(parents=True)
            pointer = root / POINTER
            old = (POINTER.parent / 'old.json').as_posix()
            new = (POINTER.parent / 'new.json').as_posix()
            # Routing only needs the pointer; no data or catalog is read.
            with patch('check_all.ROOT', root):
                pointer.write_text('{"snapshot":"old.json"}', encoding='utf-8')
                self.assertEqual(select_scope({old}), 'inventory')
                self.assertEqual(select_scope({new}), 'full')
                pointer.write_text('{"snapshot":"new.json"}', encoding='utf-8')
                self.assertEqual(select_scope({old}), 'full')
                self.assertEqual(select_scope({new}), 'inventory')
                self.assertEqual(select_scope({POINTER.as_posix(), new}), 'inventory')
                self.assertEqual(select_scope({old, new}), 'full')
                self.assertEqual(select_scope({(POINTER.parent / 'README.md').as_posix()}), 'text')
                pointer.write_text('{"snapshot":"../outside.json"}', encoding='utf-8')
                self.assertEqual(select_scope({new}), 'full')
                pointer.unlink()
                self.assertEqual(select_scope({new}), 'full')

    def test_helper_and_inventory_changes_preserve_both_routes(self):
        files = {'scripts/cards/table_storage.js', 'Источники/Сохранения/current.json'}
        scope = select_scope(files)
        self.assertEqual(scope, 'inventory+helper')
        builders, checks, browsers, outputs = scoped_plan(scope, Path('.'), files)
        self.assertEqual(builders.count(('scripts/cards/helper.py',)), 1)
        self.assertLess(builders.index(('scripts/current_inventory.py', '--write')),
                        builders.index(('scripts/cards/helper.py',)))
        self.assertIn(('scripts/current_inventory.py', '--check'), checks)
        self.assertIn('scripts/cards/test_save_reliability.cjs', browsers)
        self.assertIn('На игре.json', outputs)
        self.assertIn('Для игрока — книга алхимии.html', outputs)

    def test_shared_session_code_rebuilds_both_kits_without_unrelated_browser(self):
        for file in ('scripts/session_kit.py', 'scripts/session_search.py', 'scripts/test_session_kit.py'):
            self.assertEqual(select_scope({file}), 'session')
            builders, checks, browsers, outputs = scoped_plan('session', Path('.'), {file})
            for campaign in ('talis', 'shaerra'):
                command = ('scripts/session_kit.py', '--campaign', campaign)
                self.assertIn(command, builders)
                self.assertIn((*command, '--check'), checks)
            self.assertEqual(browsers, [])
            self.assertEqual(outputs, {'На игре.md', 'На игре.json',
                                       'Шаэрра/На игре.md', 'Шаэрра/На игре.json'})
        from session_kit import PLAN
        builders, checks, _, outputs = scoped_plan(select_scope({PLAN}), Path('.'), {PLAN})
        self.assertIn(('scripts/development_strategy.py', '--check'), checks)
        self.assertIn('checks', select_scope({PLAN}).split('+'))
        self.assertIn(('scripts/player_book.py',), builders)
        self.assertIn('На игре.json', outputs)
        self.assertNotIn('Шаэрра/На игре.json', outputs)

    def test_combined_crafts_build_before_helper_and_master_panel(self):
        builders, _, _, outputs = scoped_plan(
            'helper+crafts', Path('.'), {'scripts/cards/helper.py', 'scripts/cards/craft_embed.py'})
        names = [command[0] for command in builders]
        self.assertEqual(names.count('scripts/cards/helper.py'), 1)
        self.assertLess(names.index('scripts/cards/craft_embed.py'), names.index('scripts/cards/helper.py'))
        self.assertLess(names.index('scripts/cards/craft_embed.py'), names.index('scripts/cards/master_panel.py'))
        self.assertLess(names.index('scripts/cards/master_panel.py'), names.index('scripts/master_pack.py'))
        self.assertIn('Материалы мастера — актуальный комплект.zip', outputs)

    def test_static_master_pages_only_rebuild_changed_page_and_package(self):
        from check_all import MASTER_TEXT
        from master_pack import ARCHIVE
        for name in MASTER_TEXT:
            for suffix in ('.md', '.html'):
                filename = name + suffix
                with self.subTest(filename=filename):
                    scope = select_scope({filename})
                    builders, checks, browsers, outputs = scoped_plan(scope, Path('.'), {filename})
                    command = ('scripts/master_html.py', name)
                    package = ('scripts/master_pack.py',)
                    if filename == MASTER_SHORT:
                        self.assertEqual(scope, 'master-text+master-panel+checks')
                        self.assertIn(('scripts/cards/master_panel.py',), builders)
                        self.assertIn('scripts/test_master_panel.cjs', browsers)
                    else:
                        expected = ('master-text+checks' if filename == 'Для мастера — начни отсюда.md'
                                    or Path(filename).parent != Path('.') else 'master-text')
                        self.assertEqual(scope, expected)
                        if expected.endswith('+checks'):
                            self.assertIn(('scripts/test_migrated_paths.py',), checks)
                        self.assertEqual(builders, [command, package])
                        self.assertEqual(browsers, [])
                        self.assertEqual(outputs, {name + '.html', ARCHIVE})
                    self.assertLess(builders.index(command), builders.index(package))
                    self.assertIn(('scripts/check_master_rulings.py',), checks)
                    self.assertIn(('scripts/master_pack.py', '--check'), checks)
                    self.assertNotIn(('scripts/cards/gen.py',), builders)
                    self.assertNotIn(('scripts/player_book.py',), builders)

    def test_panel_template_only_builds_panel_and_package(self):
        from check_all import MASTER_PANEL_PATHS
        from master_pack import ARCHIVE
        for filename in MASTER_PANEL_PATHS - {'Кампании/Талис/Материалы кампании/Образец — кровь шахтёра.md'}:
            with self.subTest(filename=filename):
                expected = ('master-panel+checks' if filename ==
                            'Кампании/Талис/Материалы кампании/Образец — кровь шахтёра.html' else 'master-panel')
                self.assertEqual(select_scope({filename}), expected)
                builders, checks, browsers, outputs = scoped_plan('master-panel', Path('.'), {filename})
                self.assertEqual(builders, [('scripts/cards/master_panel.py',), ('scripts/master_pack.py',)])
                self.assertEqual(browsers, ['scripts/test_master_panel.cjs'])
                self.assertIn(('scripts/master_pack.py', '--check'), checks)
                self.assertEqual(outputs, {'Пульт мастера.html', 'Правила/Телессия/Алхимия/Алхимия Талиса — ядро правил.html',
                                           'Кампании/Талис/Материалы кампании/Образец — кровь шахтёра.html', ARCHIVE})
        # Образец входит в книгу игрока; исходный Markdown — не только вход пульта.
        sample = 'Кампании/Талис/Материалы кампании/Образец — кровь шахтёра.md'
        builders, _, _, outputs = scoped_plan(select_scope({sample}), Path('.'), {sample})
        self.assertIn(('scripts/player_book.py',), builders)
        self.assertIn('Для игрока — книга алхимии.html', outputs)

    def test_package_code_does_not_regenerate_pages(self):
        for filename in ('scripts/master_pack.py', 'scripts/test_master_pack.py'):
            self.assertEqual(select_scope({filename}), 'master-pack')
            builders, checks, browsers, _ = scoped_plan('master-pack', Path('.'), {filename})
            self.assertEqual(builders, [('scripts/master_pack.py',)])
            self.assertIn(('scripts/test_master_pack.py',), checks)
            self.assertEqual(browsers, [])

    def test_master_package_uses_its_allowlisted_inputs(self):
        from master_pack import ARCHIVE, FILES
        document = next(filename for filename in FILES if filename.endswith('.md'))
        self.assertEqual(select_scope({document}), 'master-pack')
        self.assertEqual(scoped_plan('master-pack', Path('.'), {document}),
                         ([('scripts/master_pack.py',)], [('scripts/master_pack.py', '--check')], [], {ARCHIVE}))
        text = 'Кампании/Талис/Расчёты экономики/Экономика алхимии — для мастера'
        builders, _, _, outputs = scoped_plan(select_scope({text + '.md'}), Path('.'), {text + '.md'})
        self.assertLess(builders.index(('scripts/master_html.py', text)),
                        builders.index(('scripts/master_pack.py',)))
        self.assertIn(ARCHIVE, outputs)

    def test_inventory_text_use_same_sheet_builder(self):
        from document_paths import TALIS_SHEET, TALIS_SHEET_HTML
        builders, _, _, _ = scoped_plan('inventory+text', Path('.'), {TALIS_SHEET, TALIS_SHEET_HTML})
        self.assertEqual(builders.count(('scripts/master_html.py', TALIS_SHEET.removesuffix('.md'))), 1)

    def test_sheet_changes_rebuild_master_panel(self):
        builders, _, browsers, outputs = scoped_plan(
            'inventory', Path('.'), {'Кампании/Талис/Материалы персонажа/Талис — лист персонажа.md'})
        self.assertIn(('scripts/cards/master_panel.py',), builders)
        self.assertIn('Пульт мастера.html', outputs)
        self.assertIn('scripts/test_master_panel.cjs', browsers)

    def test_snapshot_contract_runs_without_a_browser(self):
        _, checks, browsers, _ = scoped_plan('helper', Path('.'))
        contract = 'scripts/cards/test_import_snapshot.cjs'
        self.assertIn((contract,), checks)
        self.assertNotIn(contract, browsers)

    def test_scope_selection_does_not_read_campaign_texts(self):
        from campaign_library import INPUTS
        from frozen_sources import FROZEN
        with patch('campaign_library.records', side_effect=AssertionError('не читать логи')):
            for name in INPUTS:
                expected = 'checks' if name in FROZEN else 'library'
                self.assertEqual(select_scope({name}), expected)
            self.assertEqual(select_scope({'scripts/check_all.py'}), 'routing')

    def test_library_inputs_select_only_build_and_freshness_check(self):
        from campaign_library import records, NOTES, PAGE
        from frozen_sources import FROZEN
        inputs = {item['source'] for item in records()} | {NOTES}
        for name in inputs | {PAGE}:
            with self.subTest(name=name):
                expected = 'checks' if name in FROZEN else 'library'
                self.assertEqual(select_scope({name}), expected)
        builders, checks, browsers, outputs = scoped_plan('library', Path('.'))
        self.assertEqual(builders, [('scripts/campaign_library.py',)])
        self.assertEqual(checks, [('scripts/campaign_library.py', '--check')])
        self.assertEqual(browsers, [])
        self.assertEqual(outputs, {PAGE})
        self.assertEqual(select_scope({NOTES, 'Кампании/Талис/Материалы персонажа/Талис — лист персонажа.md'}), 'inventory+library+checks')

    def test_empty_plan_is_a_skip_even_with_build_or_sources(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root/'scripts').mkdir()
            (root/'README.md').write_text('Текст')
            before = snapshot(root)
            for options in ({}, {'build': True}, {'sources': True}):
                output = io.StringIO()
                with patch('check_all.run') as run, contextlib.redirect_stdout(output):
                    self.assertEqual(check(root, scope='text', files=['README.md'], **options), 2)
                    run.assert_not_called()
                self.assertIn('ПРОПУЩЕНО', output.getvalue())
                self.assertEqual(snapshot(root), before)

    def test_plan_cli_does_not_run_checks_or_request_browser_for_log(self):
        from campaign_library import LOGS
        for files, scope, automatic, browser, python in (([LOGS], 'library', True, False, False),
                                                        ([LOGS, 'Кампании/Талис/Аналитика/Талис — тактическая памятка.md'], 'text+library+checks', True, False, False),
                                                        ([], 'text', False, False, False),
                                                        (['scripts/check_all.py'], 'routing', True, False, True),
                                                        (['scripts/report.py'], 'full', True, True, True)):
            output = io.StringIO()
            with patch('sys.argv', ['check_all', '--quick', '--browser', '--plan', '--files', *files]), \
                    patch('check_all.check') as run, contextlib.redirect_stdout(output):
                self.assertEqual(main(), 0)
                run.assert_not_called()
            self.assertEqual(json.loads(output.getvalue()), dict(scope=scope, automatic=automatic,
                                                               browser=browser, python=python, monte_carlo=False,
                                                               node=browser or 'checks' in scope.split('+'), files=files))

    def test_monte_carlo_selected_by_grid_dependencies_or_explicit_release(self):
        for args, expected in (
            (['--quick', '--files', 'scripts/rules.json'], True),
            (['--quick', '--files', 'scripts/sim_guidance.py'], True),
            (['--quick', '--files', 'scripts/report.py'], False),
            (['--quick', '--files', 'docs/character-context/author-correction-map.json'], False),
            (['--quick', '--files', '.github/workflows/check.yml'], False),
            (['--scope', 'full', '--files'], True),
        ):
            with self.subTest(args=args), contextlib.redirect_stdout(io.StringIO()) as output, \
                    patch('sys.argv', ['check_all', '--plan', *args]):
                self.assertEqual(main(), 0)
                self.assertEqual(json.loads(output.getvalue())['monte_carlo'], expected)

    def test_detailed_plan_exposes_same_graph_as_selected_commands(self):
        output = io.StringIO()
        files = ['scripts/cards/table_storage.js', 'Источники/Сохранения/current.json']
        with patch('sys.argv', ['check_all', '--quick', '--plan', '--details', '--files', *files]), \
                patch('check_all.check') as run, contextlib.redirect_stdout(output):
            self.assertEqual(main(), 0)
            run.assert_not_called()
        plan = json.loads(output.getvalue())
        self.assertEqual(plan['scope'], 'inventory+helper')
        self.assertEqual([row['command'] for row in plan['graph']], plan['builders'])
        self.assertEqual(set(plan['outputs']), {path for row in plan['graph'] for path in row['outputs']})
        helper = next(row for row in plan['graph'] if row['command'] == ['scripts/cards/helper.py'])
        self.assertIn({'command': ['scripts/current_inventory.py', '--write'],
                       'files': ['Кампании/Талис/Материалы персонажа/Талис — лист персонажа.md'], 'release_order': False},
                      helper['requires'])

    def test_scope_accepts_iterables_of_paths(self):
        from question_registry import OUTPUTS
        for paths in ([DECISION_JOURNAL], list(OUTPUTS), ['scripts/session_kit.py']):
            expected = select_scope(set(paths))
            self.assertEqual(select_scope(paths), expected)
            self.assertEqual(select_scope(tuple(paths)), expected)
            self.assertEqual(select_scope(iter(paths)), expected)

    def test_actual_path_move_requires_full_release(self):
        migrations = json.loads((Path(__file__).resolve().parent.parent / 'docs/architecture/path-migrations-applied.json').read_text(encoding='utf-8'))['migrations']
        for item in migrations:
            with self.subTest(path=item['old']):
                self.assertEqual(select_scope({item['old'], item['new']}), 'full')

    def test_question_registry_outputs_require_freshness_check(self):
        from question_registry import OUTPUTS, LEGACY, LEGACY_APPENDIX
        for path in (*OUTPUTS, LEGACY, LEGACY_APPENDIX):
            with self.subTest(path=path):
                scope = select_scope({path})
                self.assertIn('text', scope.split('+'))
                builders, checks, browsers, outputs = scoped_plan(scope, Path('.'), {path})
                self.assertIn(('scripts/question_registry.py', '--write'), builders)
                self.assertIn(('scripts/question_registry.py',), checks)
                self.assertIn(('scripts/test_question_registry.py',), checks)
                self.assertTrue(set(OUTPUTS) <= outputs)
                self.assertEqual(browsers, [])
                if path in OUTPUTS:
                    self.assertEqual(set(OUTPUTS), outputs)
                    self.assertEqual(builders, [('scripts/question_registry.py', '--write')])

    def test_document_migration_and_edits_run_link_regressions(self):
        for file in ('WRITING.md', 'WRITING_QUICK.md', 'docs/writing/WRITING.md',
                     'docs/writing/WRITING_QUICK.md', 'scripts/test_migrated_paths.py',
                     'docs/architecture/path-migrations-applied.json', 'Для ревьюера — памятка.md',
                     'История проверок — оглавление.md', 'docs/development/Для ревьюера — памятка.md',
                     'docs/development/История проверок — оглавление.md'):
            self.assertEqual(select_scope({file}), 'checks')
            _, checks, _, _ = scoped_plan('checks', Path('.'), {file})
            self.assertIn(('scripts/test_migrated_paths.py',), checks)

    def test_card_registry_has_isolated_rebuild(self):
        from document_paths import CARD_REGISTRY, markdown_path
        destination = markdown_path(Path('.'), CARD_REGISTRY).as_posix()
        for file in ('scripts/cards/registry.py', 'scripts/cards/test_registry.py',
                     CARD_REGISTRY + '.md', destination):
            expected = 'card-registry+checks' if file.endswith('.md') else 'card-registry'
            self.assertEqual(select_scope({file}), expected)
            builders, checks, browsers, outputs = scoped_plan('card-registry', Path('.'), {file})
            self.assertEqual(builders, [('scripts/cards/registry.py',)])
            self.assertIn(('scripts/cards/test_registry.py',), checks)
            self.assertIn(('scripts/test_migrated_paths.py',), checks)
            self.assertEqual(browsers, [])
            self.assertEqual(outputs, {destination})
        self.assertEqual(select_scope({'scripts/cards/cards_data.py'}), 'full')

    def test_missing_migration_manifest_requires_full_check(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'AGENTS.md').touch()
            with patch('check_all.ROOT', root):
                self.assertEqual(select_scope({'AGENTS.md'}), 'full')

    def test_task_migrations_use_the_manifest(self):
        for file in ('Задание Codex — реорганизация и архитектура Alcemy.md',
                     'docs/tasks/Задание Codex — ювелирное дело.md', 'docs/tasks/README.md',
                     'scripts/audit_tools/README.md', 'scripts/optimization_audit/README.md',
                     'docs/architecture/path-migrations-applied.json',
                     'Ремёсла союзников — спорные места.md',
                     'docs/development/Ремёсла союзников — спорные места.md',
                     'Талис — карточки оснащения лаборатории.md',
                     'Кампании/Талис/Планы/Талис — карточки оснащения лаборатории.md'):
            self.assertEqual(select_scope({file}), 'checks')
        self.assertIn('checks', select_scope({'Для игрока — книга экономики.md'}).split('+'))
        self.assertIn('text', select_scope({'Для игрока — книга экономики.md'}).split('+'))

    def test_book_template_and_browser_test_have_addressed_route(self):
        for file in ('scripts/player_book_tpl.html', 'scripts/test_player_book.cjs'):
            self.assertEqual(select_scope({file}), 'book')
            builders, checks, browsers, outputs = scoped_plan('book', Path('.'), {file})
            self.assertEqual(builders, [('scripts/player_book.py',)])
            self.assertEqual(checks, [('scripts/player_book.py', '--check')])
            self.assertEqual(browsers, ['scripts/test_player_book.cjs'])
            self.assertEqual(outputs, {'Для игрока — книга алхимии.html'})
        self.assertEqual(select_scope({'scripts/player_book.py'}), 'library-ui+book+checks')

    def test_library_ui_and_shared_renderer_routes(self):
        for file in ('scripts/campaign_library.py', 'scripts/campaign_library_tpl.html',
                     'scripts/test_campaign_library.cjs'):
            builders, checks, browsers, outputs = scoped_plan(select_scope({file}), Path('.'), {file})
            self.assertEqual(builders, [('scripts/campaign_library.py',)])
            self.assertIn(('scripts/test_campaign_library.py',), checks)
            self.assertEqual(browsers, ['scripts/test_campaign_library.cjs'])
            from campaign_library import PAGE
            self.assertEqual(outputs, {PAGE})
        file = 'scripts/player_book.py'
        builders, checks, browsers, outputs = scoped_plan(select_scope({file}), Path('.'), {file})
        self.assertEqual(set(builders), {('scripts/campaign_library.py',), ('scripts/player_book.py',)})
        self.assertIn(('scripts/test_build_graph.py',), checks)
        self.assertEqual(set(browsers), {'scripts/test_campaign_library.cjs', 'scripts/test_player_book.cjs'})
        self.assertEqual(outputs, {PAGE, 'Для игрока — книга алхимии.html'})
        self.assertEqual(select_scope({'scripts/markdown_links.py'}), 'full')

    def test_frozen_battle_reports_only_require_integrity_checks(self):
        from frozen_sources import FROZEN, FROZEN_HTML, FROZEN_INTERVIEWS
        for file in {*FROZEN, *FROZEN_HTML, *FROZEN_INTERVIEWS}:
            with self.subTest(file=file):
                scope = select_scope({file})
                self.assertEqual(scope, 'checks')
                builders, checks, browsers, outputs = scoped_plan(scope, Path('.'), {file})
                self.assertEqual(builders, [])
                self.assertEqual(outputs, set())
                self.assertIn(('scripts/test_document_paths.py',), checks)
                self.assertEqual(browsers, [])


    def test_inventory_plan_excludes_unrelated_campaign_and_master(self):
        builders, checks, browsers, outputs = scoped_plan('inventory', Path('.'))
        self.assertIn(('scripts/current_inventory.py', '--write'), builders)
        self.assertTrue(any('held_shadow' in p for p in browsers))
        self.assertFalse(any('master' in p or 'shaerra' in p for p in browsers))
        self.assertIn('Помощник варки.html', outputs)
        self.assertIn(('scripts/test_current_inventory.py',), checks)
        self.assertEqual(scoped_plan('text', Path('.'), {'scripts/README.md'})[0], [])

    def test_scoped_build_copies_only_declared_outputs_after_success(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root/'scripts').mkdir()
            (root/'x.html').write_bytes(b'old')
            def build(command, copy, env, failures):
                (copy/'x.html').write_bytes(b'new')
                return True
            plan = ([('builder.py',)], [], [], {'x.html'})
            with patch('check_all.scoped_plan', return_value=plan), patch('check_all.run', side_effect=build):
                self.assertEqual(check(root, scope='text', files=[], build=True), 0)
            self.assertEqual((root/'x.html').read_bytes(), b'new')
            (root/'x.html').write_bytes(b'old')
            def fail(command, copy, env, failures):
                build(command, copy, env, failures)
                failures.append(command)
                return False
            with patch('check_all.scoped_plan', return_value=plan), patch('check_all.run', side_effect=fail):
                self.assertEqual(check(root, scope='text', files=[], build=True, sources=True), 1)
            self.assertEqual((root/'x.html').read_bytes(), b'old')
            with patch('check_all.scoped_plan', return_value=([('builder.py',)], [], [], set())), patch('check_all.run', side_effect=build):
                self.assertEqual(check(root, scope='text', files=[], build=True), 1)
            self.assertEqual((root/'x.html').read_bytes(), b'old')

    def test_missing_declared_output_is_fatal_even_in_sources_mode(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'scripts').mkdir()
            (root / 'a.html').write_bytes(b'old')
            # Archives are omitted from snapshot(); a missing archive must
            # still prevent copying even the successfully built page.
            plan = ([('builder.py',)], [], [], {'a.html', 'package.zip'})
            def incomplete(command, copy, env, failures):
                (copy / 'a.html').write_bytes(b'new')
                return True
            for options in ({}, {'sources': True}, {'build': True}):
                with self.subTest(options=options), patch('check_all.scoped_plan', return_value=plan), \
                        patch('check_all.run', side_effect=incomplete), contextlib.redirect_stderr(io.StringIO()) as errors:
                    self.assertEqual(check(root, scope='text', files=[], **options), 1)
                    self.assertIn('package.zip', errors.getvalue())
                    self.assertEqual((root / 'a.html').read_bytes(), b'old')
                    self.assertFalse((root / 'package.zip').exists())

    def test_output_removed_by_browser_cannot_be_published(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'scripts').mkdir()
            (root / 'a.html').write_bytes(b'old')
            plan = ([('builder.py',)], [], ['browser.cjs'], {'a.html', 'package.zip'})
            def complete(command, copy, env, failures):
                (copy / 'a.html').write_bytes(b'new')
                (copy / 'package.zip').write_bytes(b'archive')
                return True
            def browser(scripts, copy, env, failures, jobs):
                (copy / 'package.zip').unlink()
            with patch('check_all.scoped_plan', return_value=plan), \
                    patch('check_all.run', side_effect=complete), \
                    patch('check_all.run_browsers', side_effect=browser), contextlib.redirect_stderr(io.StringIO()) as errors:
                self.assertEqual(check(root, scope='text', files=[], build=True), 1)
                self.assertIn('package.zip', errors.getvalue())
            self.assertEqual((root / 'a.html').read_bytes(), b'old')
            self.assertFalse((root / 'package.zip').exists())

    def test_scoped_build_rejects_paths_outside_project(self):
        with self.assertRaises(ValueError):
            check(scope='text', files=['../outside.md'], build=True)


if __name__ == '__main__':
    unittest.main()
