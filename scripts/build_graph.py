"""Контракт адресных сборок: публикуемые выходы и читаемые производные.

Это граф выбранных команд, не полный граф всех Python/JS-импортов.
Входы здесь — файлы, которые может создать другой сборщик. Сырые
источники и зависимости выбора области пока определяет check_all.py.
Архивы книги игрока остаются по запросу и не переносятся при --build.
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
    rules_html = 'Алхимия Талиса — правила v0.3.html'
    if script == 'scripts/master_html.py':
        from document_paths import html_path, markdown_path
        source = markdown_path(root, args[0])
        return io([source.relative_to(root).as_posix()],
                  [html_path(root, source).relative_to(root).as_posix()])
    if script == 'scripts/current_inventory.py':
        if args != ['--write']:
            raise ValueError(f'Неизвестный режим сборки: {command}')
        return io([sheet], [sheet])
    if script == 'scripts/cards/helper.py':
        return io([sheet], ['Помощник варки.html'])
    if script == 'scripts/cards/craft_embed.py':
        from cards.craft_embed import CRAFTS
        return io(outputs=CRAFTS)
    if script == 'scripts/cards/master_panel.py':
        # Ядро и образец панель рендерит сама, а не читает старый HTML.
        return io([sheet, table, 'Алхимия Талиса — ядро правил.md',
                   'Образец — кровь шахтёра.md', 'Для мастера — коротко на утверждение.md'],
                  ['Пульт мастера.html', 'Алхимия Талиса — ядро правил.html',
                   'Образец — кровь шахтёра.html'])
    if script == 'scripts/cards/registry.py':
        from document_paths import CARD_REGISTRY, markdown_path
        return io(outputs=[markdown_path(root, CARD_REGISTRY).relative_to(root).as_posix()])
    if script == 'scripts/cards/gen.py':
        # render_html() проверяет действительные якоря разделов правил.
        return io([rules_html], ['Карточки эликсиров.md', 'Карточки эликсиров.html',
                                 'Реестр эликсиров.csv'])
    if script == 'scripts/rules_html.py':
        table_html = 'Алхимия Талиса — правила за столом.html'
        if args == ['table']:
            return io([table], [table_html])
        if not args:
            return io(outputs=[rules_html, table, table_html])
        raise ValueError(f'Неизвестный режим сборки: {command}')
    if script == 'scripts/campaign_library.py':
        from campaign_library import PAGE
        return io(outputs=[PAGE])
    if script == 'scripts/question_registry.py':
        if args != ['--write']:
            raise ValueError(f'Неизвестный режим сборки: {command}')
        return io(outputs=['questions.csv', 'STATUS.md'])
    if script == 'scripts/player_book.py':
        from player_book import BOOK, DOCUMENTS
        return io([BOOK + '.md', 'Для игрока — начни отсюда.md',
                   *(doc.filename for doc in DOCUMENTS)], [BOOK + '.html'])
    if script == 'scripts/session_kit.py':
        from session_kit import outputs
        if len(args) != 2 or args[0] != '--campaign':
            raise ValueError(f'Неизвестный режим сборки: {command}')
        campaign = args[1]
        reads = [sheet] if campaign == 'talis' else []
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
}


def dependencies(commands, root):
    """Рёбра между конкретными командами; отсутствующие команды не добавляем."""
    commands = list(dict.fromkeys(commands))
    contracts = {command: contract(command, root) for command in commands}
    return {
        command: {
            producer for producer in commands if producer != command and (
                contracts[command].reads & contracts[producer].outputs
                or producer[0] in RELEASE_AFTER.get(command[0], ()))
        }
        for command in commands
    }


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
