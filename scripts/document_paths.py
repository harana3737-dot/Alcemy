"""Расположение исторических отчётов, технических документов и дополнительных HTML.

Имена для CLI остаются прежними. Источники кампании и данные расчётов
этим модулем не перемещаются.
"""
from pathlib import Path
import os
import posixpath

HISTORY_DIR = Path('Архив/Проверки')
EXTRA_DIR = Path('Дополнительные материалы')
DEVELOPMENT_DIR = Path('docs/development')
GUIDANCE_DIR = Path('docs/writing')
GUIDANCE = ('WRITING', 'WRITING_QUICK')
CARD_REGISTRY = 'Реестр расхождений с источниками'
TALIS_PLANS_DIR = Path('Кампании/Талис/Планы')
BATTLE_JOURNALS_DIR = Path('Кампании/Талис/Боевые журналы')
VORDT_JOURNAL = (BATTLE_JOURNALS_DIR / 'Бой с Вордтом — журнал.md').as_posix()
RESEARCH_PLAN = (TALIS_PLANS_DIR / 'Талис — план исследований.md').as_posix()
FUTURE_NOTES = (TALIS_PLANS_DIR / 'Заметки на будущее.md').as_posix()
TALIS_PLANS = ('Талис — план исследований', 'Талис — карточки оснащения лаборатории', 'Заметки на будущее')
HISTORY = (
    'Вопросы v0.2 — Приложение Б',
    'сводка_проекта_2026-10-01',
)

# Явный реестр существовавших пар. HISTORY содержит также документы без HTML.
# Специализированные пары исключаются вызывающим сборщиком через special.
PAIRED_DOCUMENTS = (
    'Группа — баффы и расходники',
    'Алхимия Талиса — полные правила v0.3',
    'Бонусы за 5+ и 20 — что выгоднее брать',
    'Бонусы качества по карточкам',
    'Симуляция экономики зелий',
    'Алхимия Талиса — правила за столом',
    'Алхимия Талиса — ядро правил',
    'Бой с Вордтом — журнал',
    'Для игрока — книга алхимии',
    'Для игрока — книга экономики',
    'Для мастера — вопросы и изменения',
    'Для мастера — коротко на утверждение',
    'Для мастера — начни отсюда',
    'Для мастера — сводка варки',
    'Карточки эликсиров',
    'Конверсия заклинаний',
    'Образец — кровь шахтёра',
    'Очередь вопросов мастеру',
    'Талис — алхимия, заклинания и метамагия',
    'Талис — карта листа LSS',
    'Талис — лист персонажа',
    'Талис — стратегия развития алхимии — расчёты',
    'Талис — стратегия развития алхимии',
    'Талис — тактическая памятка',
    'Цены эликсиров — проверка прибыли',
    'Экономика алхимии — для мастера',
)
PAIRED_HISTORY = ()


ALCHEMY_RULES_DIR = Path('Правила/Телессия/Алхимия')
FULL_RULES = (ALCHEMY_RULES_DIR / 'Алхимия Талиса — полные правила v0.3.md').as_posix()
FULL_RULES_HTML = (ALCHEMY_RULES_DIR / 'Алхимия Талиса — правила v0.3.html').as_posix()

CORE_RULES = (ALCHEMY_RULES_DIR / 'Алхимия Талиса — ядро правил.md').as_posix()
CORE_RULES_HTML = (ALCHEMY_RULES_DIR / 'Алхимия Талиса — ядро правил.html').as_posix()

TABLE_RULES = (ALCHEMY_RULES_DIR / 'Алхимия Талиса — правила за столом.md').as_posix()
TABLE_RULES_HTML = (ALCHEMY_RULES_DIR / 'Алхимия Талиса — правила за столом.html').as_posix()

ELIXIR_CATALOG = (ALCHEMY_RULES_DIR / 'Карточки эликсиров.md').as_posix()
ELIXIR_CATALOG_HTML = (ALCHEMY_RULES_DIR / 'Карточки эликсиров.html').as_posix()
ELIXIR_REGISTRY = 'Дополнительные материалы/Данные каталога/Реестр эликсиров.csv'

TALIS_SHEET_DIR = Path('Кампании/Талис/Материалы персонажа')
TALIS_SHEET = (TALIS_SHEET_DIR / 'Талис — лист персонажа.md').as_posix()
TALIS_SHEET_HTML = (TALIS_SHEET_DIR / 'Талис — лист персонажа.html').as_posix()

MASTER_DECISIONS_DIR = Path('Кампании/Талис/Решения и вопросы мастеру')
PARTY_GUIDE = (EXTRA_DIR / 'Группа — баффы и расходники.md').as_posix()
DECISION_JOURNAL = (MASTER_DECISIONS_DIR / 'Журнал решений.md').as_posix()
QUESTION_QUEUE = (MASTER_DECISIONS_DIR / 'Очередь вопросов мастеру.md').as_posix()
MASTER_SHORT = (MASTER_DECISIONS_DIR / 'Для мастера — коротко на утверждение.md').as_posix()
MASTER_CHANGES = (MASTER_DECISIONS_DIR / 'Для мастера — вопросы и изменения.md').as_posix()

MIGRATED_DIRS = {
    Path(PARTY_GUIDE).stem: EXTRA_DIR,
    **{Path(path).stem: MASTER_DECISIONS_DIR
       for path in (DECISION_JOURNAL, QUESTION_QUEUE, MASTER_SHORT, MASTER_CHANGES)},
    'Талис — лист персонажа': TALIS_SHEET_DIR,
    'Карточки эликсиров': ALCHEMY_RULES_DIR,
    'Алхимия Талиса — правила за столом': ALCHEMY_RULES_DIR,
    'Алхимия Талиса — ядро правил': ALCHEMY_RULES_DIR,
    'Алхимия Талиса — полные правила v0.3': ALCHEMY_RULES_DIR,
    'Талис — алхимия, заклинания и метамагия': Path('Кампании/Талис/Аналитика'),
    'Талис — тактическая памятка': Path('Кампании/Талис/Аналитика'),
    'Глоссарий': Path('Правила/Телессия/Алхимия'),
    'Конверсия заклинаний': Path('Правила/Телессия/Алхимия'),
    'Первая варка — по шагам': Path('Правила/Телессия/Алхимия'),
    'Бонусы за 5+ и 20 — что выгоднее брать': Path('Дополнительные материалы'),
    'Бонусы качества по карточкам': Path('Дополнительные материалы'),
    'Симуляция экономики зелий': Path('Кампании/Талис/Расчёты экономики'),
    'Цены эликсиров — проверка прибыли': Path('Кампании/Талис/Расчёты экономики'),
    'Экономика алхимии — для мастера': Path('Кампании/Талис/Расчёты экономики'),
    'Талис — стратегия развития алхимии': Path('Кампании/Талис/Планы'),
    'Талис — стратегия развития алхимии — расчёты': Path('Кампании/Талис/Планы'),
    'Образец — кровь шахтёра': Path('Кампании/Талис/Материалы кампании'),
    'Талис — аудит алхимических формул': Path('Кампании/Талис/Аналитика'),
    'Талис — пробелы в алхимических формулах': Path('Кампании/Талис/Аналитика'),
    'Талис — карта листа LSS': Path('Кампании/Талис/Материалы персонажа'),
    'Потенциальные предложения мастеру': MASTER_DECISIONS_DIR,
}


def relative_document_link(source, target):
    return posixpath.relpath(target, posixpath.dirname(source) or '.')


def markdown_path(root, name):
    name = Path(name)
    relative = name.with_suffix('.md') if name.suffix == '.md' else Path(str(name) + '.md')
    basename = name.name[:-3] if name.name.endswith('.md') else name.name
    if name.parent == Path('.'):
        if basename in MIGRATED_DIRS:
            relative = MIGRATED_DIRS[basename] / relative
        elif basename in HISTORY:
            relative = HISTORY_DIR / relative
        elif basename in GUIDANCE:
            relative = GUIDANCE_DIR / relative
        elif basename == CARD_REGISTRY:
            relative = DEVELOPMENT_DIR / relative
        elif basename in TALIS_PLANS:
            relative = TALIS_PLANS_DIR / relative
        elif basename == Path(VORDT_JOURNAL).stem:
            relative = BATTLE_JOURNALS_DIR / relative
    return Path(root) / relative


def html_path(root, source):
    root, source = Path(root), Path(source)
    if source == root / FULL_RULES:
        return root / FULL_RULES_HTML
    return source.with_suffix('.html')


def html_pairs(root):
    """Явные пары независимо от существования исходника или результата."""
    root = Path(root)
    for names in (PAIRED_DOCUMENTS, PAIRED_HISTORY):
        for name in sorted(names):
            source = markdown_path(root, name)
            yield source, html_path(root, source)


def registered_html_path(root, source):
    """Путь объявленного результата, даже если его ещё нет на диске."""
    root = Path(os.path.abspath(root))
    source = Path(os.path.abspath(source))
    return dict(html_pairs(root)).get(source)


def paired_html_sources(root, special=()):
    """Вернуть источники, даже если результат ещё не создан или удалён.

    Допускает частичное дерево в тестах. Целостность полного реестра проверяет
    test_document_manifest.py. Если остался только HTML, сборщик должен
    сообщить об отсутствии источника, а не молча пропустить его.
    """
    from frozen_sources import FROZEN
    for source, output in html_pairs(root):
        if source.relative_to(root).as_posix() in FROZEN:
            continue  # Пара доступна для ссылок, но больше не генерируется.
        if source.stem not in special and (source.is_file() or output.is_file()):
            yield source
