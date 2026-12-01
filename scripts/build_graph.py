"""Контракты сборщиков: публикуемые выходы, производные входы и порядок.

Граф основных генераторов адресного и строгого полного выпуска, не полный
граф всех Python/JS-импортов. Сырые источники и выбор области пока в
check_all.py. Проверки свежести и режим восстановления --sources имеют
собственные этапы. Архивы книги игрока не переносятся при --build.
"""
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class BuildIO:
    reads: frozenset
    outputs: frozenset


def io(reads=(), outputs=()):
    return BuildIO(frozenset(reads), frozenset(outputs))


def contract(command, root):
    root = Path(root)
    script, *args = command
    sheet = 'Талис — лист персонажа.md'
    table = 'Алхимия Талиса — правила за столом.md'
    from document_paths import FULL_RULES, FULL_RULES_HTML
    rules_html = FULL_RULES_HTML
    if script == 'scripts/master_html.py':
        from document_paths import html_path, markdown_path
        source = markdown_path(root, args[0])
        return io([source.relative_to(root).as_posix()],
                  [html_path(root, source).relative_to(root).as_posix()])
    if script == 'scripts/current_inventory.py':
        if args != ['--write']:
            raise ValueError(f'Неизвестный режим сборки: {command}')
        from current_inventory import snapshot_inputs
        return io([sheet, *snapshot_inputs(root), 'scripts/cards/party_profile.json'], [sheet])
    if script == 'scripts/cards/helper.py':
        from current_inventory import snapshot_inputs
        return io([sheet, *snapshot_inputs(root), 'scripts/cards/helper_tpl.html',
                   'scripts/cards/party_profile.json'],
                  ['Помощник варки.html'])
    if script == 'scripts/cards/craft_embed.py':
        from cards.craft_embed import CRAFTS
        return io(outputs=CRAFTS)
    if script == 'scripts/cards/master_panel.py':
        # Ядро и образец панель рендерит сама, а не читает старый HTML.
        return io([sheet, table, 'Алхимия Талиса — ядро правил.md',
                   'Кампании/Талис/Материалы кампании/Образец — кровь шахтёра.md', 'Для мастера — коротко на утверждение.md',
                   'scripts/cards/master_tpl.html', 'scripts/cards/price_adjustments.json'],
                  ['Пульт мастера.html', 'Алхимия Талиса — ядро правил.html',
                   'Кампании/Талис/Материалы кампании/Образец — кровь шахтёра.html'])
    if script == 'scripts/cards/quality.py':
        return io(outputs=['Дополнительные материалы/Бонусы качества по карточкам.md'])
    if script in {'scripts/elixir_catalog_review.py', 'scripts/party_kit_report.py'} and args == ['--write']:
        group = 'Группа — баффы и расходники.md'
        return io([group], [group])
    if script == 'scripts/report.py' and not args:
        return io(outputs=['Кампании/Талис/Расчёты экономики/Симуляция экономики зелий.md', 'Кампании/Талис/Расчёты экономики/Экономика алхимии — для мастера.md'])
    if script == 'scripts/cards/registry.py':
        from document_paths import CARD_REGISTRY, markdown_path
        return io(outputs=[markdown_path(root, CARD_REGISTRY).relative_to(root).as_posix()])
    if script == 'scripts/cards/gen.py':
        # render_html() проверяет действительные якоря разделов правил.
        return io([rules_html], ['Карточки эликсиров.md', 'Карточки эликсиров.html',
                                 'Дополнительные материалы/Данные каталога/Реестр эликсиров.csv'])
    if script == 'scripts/rules_html.py':
        table_html = 'Алхимия Талиса — правила за столом.html'
        if args == ['table']:
            return io([table], [table_html])
        if not args:
            return io([FULL_RULES], [rules_html, table, table_html])
        raise ValueError(f'Неизвестный режим сборки: {command}')
    if script == 'scripts/campaign_library.py':
        from campaign_library import INPUTS, PAGE
        return io([*INPUTS, 'scripts/campaign_library_tpl.html', 'scripts/player_book.py'], [PAGE])
    if script == 'scripts/question_registry.py':
        if args != ['--write']:
            raise ValueError(f'Неизвестный режим сборки: {command}')
        from question_registry import OUTPUTS, QUEUE, JOURNAL, LEGACY, LEGACY_APPENDIX
        return io([QUEUE, JOURNAL, LEGACY, LEGACY_APPENDIX,
                   FULL_RULES,
                   'Алхимия Талиса — ядро правил.md'], OUTPUTS)
    if script == 'scripts/player_book.py':
        from player_book import BOOK, DOCUMENTS
        return io([BOOK + '.md', 'Для игрока — начни отсюда.md', 'scripts/player_book_tpl.html',
                   'scripts/document_paths.py', 'scripts/markdown_links.py',
                   *(doc.filename for doc in DOCUMENTS)], [BOOK + '.html'])
    if script == 'scripts/session_kit.py':
        from current_inventory import snapshot_inputs
        from session_kit import (PLAN, RULES_PAGE, SCROLL_VIEW, SESSION19_LOG,
                                 SHAERRA_STATE, TALIS_STATE, outputs)
        if len(args) != 2 or args[0] != '--campaign':
            raise ValueError(f'Неизвестный режим сборки: {command}')
        campaign = args[1]
        reads = ([sheet, TALIS_STATE, PLAN, RULES_PAGE, SESSION19_LOG, SCROLL_VIEW.as_posix(),
                  *snapshot_inputs(root), 'scripts/cards/party_profile.json'] if campaign == 'talis'
                 else [SHAERRA_STATE])
        return io(reads, [path.as_posix() for path in outputs(campaign)])
    if script == 'scripts/master_pack.py':
        from master_pack import ARCHIVE, FILES
        return io(FILES, [ARCHIVE])
    raise ValueError(f'Нет контракта адресного сборщика: {command}')


def published_outputs(commands, root):
    return set().union(*(contract(command, root).outputs for command in commands))


# Сохранённые условия совместного выпуска, не файловые зависимости.
# Самостоятельные ремесленные HTML и каталог собираются до встраиваемых
# страниц, хотя те читают общие компоненты/данные напрямую.
RELEASE_AFTER = {
    'scripts/cards/helper.py': {'scripts/cards/craft_embed.py'},
    'scripts/cards/master_panel.py': {'scripts/cards/craft_embed.py', 'scripts/cards/gen.py'},
    'scripts/player_book.py': {'scripts/question_registry.py'},
    # Две отдельные секции одного документа: сохранить порядок полного выпуска.
    'scripts/party_kit_report.py': {'scripts/elixir_catalog_review.py'},
}


def coalesce_builders(commands, root):
    """Пульт сам собирает ядро и образец; не запускать их повторно."""
    commands = list(dict.fromkeys(commands))
    panel = ('scripts/cards/master_panel.py',)
    if panel not in commands:
        return commands
    outputs = contract(panel, root).outputs
    return [command for command in commands
            if not (command[0] == 'scripts/master_html.py'
                    and contract(command, root).outputs <= outputs)]


def dependency_edges(commands, root):
    """Рёбра с объяснением: читаемый результат либо порядок совместного выпуска."""
    commands = list(dict.fromkeys(commands))
    contracts = {command: contract(command, root) for command in commands}
    edges = {command: {} for command in commands}
    for consumer in commands:
        target = contracts[consumer]
        for producer in commands:
            if producer == consumer:
                continue
            source = contracts[producer]
            after = producer[0] in RELEASE_AFTER.get(consumer[0], ())
            before = consumer[0] in RELEASE_AFTER.get(producer[0], ())
            shared = target.outputs & source.outputs
            if shared:
                # Только явно упорядоченные обновители разных секций могут
                # совместно писать файл. Не скрывать новые конфликты писателей.
                if not (shared <= (target.reads & source.reads) and after != before):
                    raise ValueError(f'Конфликт выходов сборщиков: {consumer} / {producer}: {sorted(shared)}')
            files = sorted((target.reads & source.outputs) - shared)
            if files or after:
                edges[consumer][producer] = {'files': files, 'release_order': after}
    return edges


def dependencies(commands, root):
    """Рёбра между конкретными командами; отсутствующие команды не добавляем."""
    return {command: set(edges) for command, edges in dependency_edges(commands, root).items()}


def describe_graph(commands, root):
    """JSON-совместимый срез графа, включая причины рёбер и прямые входы."""
    commands = list(dict.fromkeys(commands))
    edges = dependency_edges(commands, root)
    result = []
    for command in commands:
        info = contract(command, root)
        result.append({'command': command, 'reads': sorted(info.reads),
                       'outputs': sorted(info.outputs),
                       'requires': [{'command': producer, **edges[command][producer]}
                                    for producer in commands if producer in edges[command]]})
    return result


def order_builders(commands, root):
    """Стабильная топологическая сортировка, цикл не превращается в успех."""
    graph = dependencies(commands, root)
    pending = list(graph)
    done = set()
    ordered = []
    while pending:
        for index, command in enumerate(pending):
            if graph[command] <= done:
                ordered.append(command)
                done.add(command)
                pending.pop(index)
                break
        else:
            raise ValueError('Цикл зависимостей сборщиков: ' +
                             ', '.join(' '.join(command) for command in pending))
    return ordered
