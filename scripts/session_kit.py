"""Собрать оперативные страницы кампаний и адресуемые JSON из их источников."""
import argparse
import json
import re
from pathlib import Path

from session_search import block_references, matching_blocks
from document_paths import ELIXIR_CATALOG, RESEARCH_PLAN
from markdown_links import rebase_links

from current_inventory import ROOT, SHEET, load, number, render_sheet, snapshot_path

TALIS_STATE = 'Состояние проекта.md'
SHAERRA_STATE = 'Шаэрра/Состояние кампании.md'
PLAN = RESEARCH_PLAN
PAGES = {'talis': Path('На игре.md'), 'shaerra': Path('Шаэрра/На игре.md')}


def section(source, heading):
    lines = source.splitlines()
    start = lines.index(heading) + 1
    level = len(heading.split()[0])
    end = next((i for i in range(start, len(lines))
                if lines[i].startswith('#') and len(lines[i].split()[0]) <= level), len(lines))
    return '\n'.join(lines[start:end]).strip()


def block(key, title, body, *, aliases=()):
    item = dict(id=key, title=title, text=body)
    if aliases:
        item['aliases'] = list(aliases)
    return item



SCROLL_VIEW = Path('scripts/cards/crafts/scroll.html')
RULES_PAGE = 'Правила/Телессия/Алхимия/Алхимия Талиса — полные правила v0.3.md'
SESSION19_LOG = 'Источники/Сессия 19 — алхимия Талиса.md'


def quick_reference(root, sheet, snapshot, profile):
    # Поиск по готовому JSON и сборка Шаэрры не загружают каталог Талиса.
    from cards.cards_data import C
    from cards.party_profile import alchemy_values, inscription_values
    from rules_data import CARD_TIME, ELIXIR_DC, MB

    alchemy_bonus = alchemy_values(profile, MB)['laboratory_bonus']
    inscription_bonus = inscription_values(profile)['total']
    scroll = (root / SCROLL_VIEW).read_text()
    quality, excellent = (int(re.search(rf'<option value="[^"]+\|(-?\d+)">{label}', scroll)[1])
                          for label in ('Качественные', 'Отличные'))
    yield block('inscription-ink', 'Лаэль · Начертание и чернила',
                f'Дома с диадемой — **{inscription_bonus:+d}** до ситуативных поправок. '
                f'Качественные чернила — **{inscription_bonus + quality:+d}**, '
                f'отличные — **{inscription_bonus + excellent:+d}**. '
                '[Шпаргалка свитков](<Шпаргалка свитков.html>).')
    rules = (root / RULES_PAGE).read_text()
    refining = re.search(r'Переработка в стабильную эссенцию \| (\d+ час); .*?СЛ = (\d+) \+ уровень эссенции', rules)
    dc = int(refining[2]) + 3
    yield block('essence-refining', 'Переработка трофея · фиолетовый узел Чувства III',
                f'СЛ **{dc}**, {refining[1]}. Общая СЛ = {refining[2]} + уровень эссенции. '
                f'Для II уровня СЛ {int(refining[2]) + 2}. Проверка Интеллекта с инструментами алхимика. '
                'Порог на к20 зависит от бонуса этой проверки. '
                f'[§9.3](<{RULES_PAGE}#93-переработка-и-хранение>).')

    log = (root / SESSION19_LOG).read_text()
    known = snapshot['state'].get('knownRecipes')
    mastered_ids = {t['id'] for t in snapshot.get('tracks', []) if t.get('done')}
    variant_tracks = {'spider': 'session19-variant-spider-climb',
                      'kinetic-surge': 'session19-variant-kinetic-jaunt',
                      'watchful-rest': 'session19-variant-watchful-rest'}
    for key, name, synonym in [('spider', 'Паук', 'Паучье лазание'),
                               ('kinetic-surge', 'Кинетический рывок', 'Kinetic Jaunt'),
                               ('watchful-rest', 'Бдительный отдых', 'Watchful Rest'),
                               ('levitation', 'Левитация', 'Levitate')]:
        card = next(item for item in C if item['name'] == name and item['lvl'] == 2)
        level = card['lvl']
        dc = ELIXIR_DC[level]
        mastery_note = ('Вариант освоен по снимку. ' if variant_tracks.get(key) in mastered_ids
                        else 'Освоение конкретного варианта не подтверждено этим снимком. ')
        historical = ''
        if key == 'kinetic-surge':
            row = next(line for line in log.splitlines()
                       if line.startswith('| Кинетический рывок II |'))
            historical = 'Сессия 19: ' + row.split('|')[2].strip() + '. '
        effect = f"Эффект: {card['eff']} Алхимическая концентрация (§8.9): {card['a89']}. Токсичность: {card['tox']}. "
        yield block(key, f'{name} II',
                    f"Обычная варка освоенного варианта — **СЛ {dc}**, "
                    f"попытка варки неосвоенного варианта — **СЛ {dc + 2}**. "
                    f"Обычные пороги на к20 при бонусе лаборатории {alchemy_bonus:+d} "
                    f"без дополнительных поправок — **{dc - alchemy_bonus}** и **{dc + 2 - alchemy_bonus}**. "
                    f"Успех на 5+ — от **{dc + 5 - alchemy_bonus}** и **{dc + 7 - alchemy_bonus}** соответственно. "
                    f"Натуральные 1 и 20 — [особые исходы](<{RULES_PAGE}#812-успех-на-5-и-натуральная-20-для-эликсиров>). "
                    f"{level} {card['base'][:-2]}ых трав II, 1 эссенция ({card['ess']}), "
                    f"{CARD_TIME[level]}. "
                    + mastery_note + effect + historical + f'[Карточки эликсиров](<{ELIXIR_CATALOG}>).',
                    aliases=(synonym,))
    # Do not infer mastery of an individual variant from an unlocked formula.
    if known is not None:
        yield block('recipe-knowledge', 'Известные рецепты и исследование лечения и ядов',
                    'В снимке явно отмечены: ' + (', '.join(known) or 'нет') + '. '
                    + next((line[2:] for line in rules.splitlines()
                            if line.startswith('- **Порядок открытия (Ж-153')),
                           'Порядок открытия сверять с актуальной редакцией §8.4.')
                    + f' [Полные правила](<{RULES_PAGE}>).',
                    aliases=('зелье лечения', 'обычный яд', '3.3', '2.2', 'исследовать рецепт'))
    saves = next(line for line in sheet.splitlines() if line.startswith('- Спасброски:'))
    scale = section(sheet, '## Серебряная чешуя Аэлитриакса')
    recharge = next(line for line in scale.splitlines() if line.startswith('Уникальный чудесный предмет'))
    survival = next(line for line in scale.splitlines() if line.startswith('2. Инстинкт выжившего'))
    yield block('talis-saves', 'Талис · Спасброски и чешуйка',
                saves.split(' Навыки')[0] + '\n\n' + recharge + '\n\n' + survival
                + '\n\nТекущий остаток заряда сверять с последними действиями игрока. '
                + f'[Лист персонажа](<{SHEET.as_posix()}>).',
                aliases=('спас Тела', 'Телосложение', 'преимущество', 'Инстинкт выжившего'))
    lines = sheet.splitlines()
    start = next(i for i, line in enumerate(lines) if line.startswith('**Ремёсла горна Фаэнона'))
    end = next(i for i in range(start + 1, len(lines))
               if lines[i].startswith('Для кузнечного дела соответствующие бонусы'))
    yield block('jewelry', 'Фаэнон · Ювелирное дело',
                '\n'.join(lines[start:end]).strip(),
                aliases=('огранка', 'инкрустация', 'ювелирный стол', 'набор ювелира'))
    grip = next(line for line in log.splitlines() if line.startswith('От лекаря-травника получен пергамент'))
    yield block('clinging-grip', 'Цепкая хватка II', grip)



def research_reference(snapshot):
    """Текущая практика и исследования — только из подтверждённого снимка."""
    tracks = snapshot.get('tracks', [])
    rows = []
    for group in ('mastery', 'recipe', 'research'):
        for track in tracks:
            if track.get('group') != group:
                continue
            # Цели и описания после тире могут относиться к старой сессии.
            name = track['name'].split(' — ', 1)[0]
            current, target = track.get('current'), track.get('target')
            has_progress = current is not None and target is not None
            progress = (f'**{number(current)}/{number(target)}**'
                        if has_progress else 'прогресс не указан')
            if track.get('done') is True:
                result = f'{progress} — завершено'
            elif group == 'mastery' and has_progress and track.get('done') is False:
                result = f'практика {progress}, осталось **{number(max(0, target - current))}**'
            elif track.get('done') is False:
                result = f'{progress} — не завершено'
            else:
                result = f'{progress} — статус завершения не указан'
            rows.append(f'• {name}: {result}.')
    body = '\n'.join(rows) if rows else 'В снимке нет треков исследований и мастерства.'
    return (body + '\n\nТекущие деньги, материалы, дозы и время — в блоках '
            '«Кошелёк и материалы», «Сумка Талиса» и «Текущее положение». '
            'Известные рецепты и отдельные варианты — в соответствующих блоках справки. '
            'Порядок дальнейших исследований выбирает игрок. '
            f'[План исследований](<{PLAN}>) — исторические срезы и варианты развития, '
            'не источник текущих остатков.')


def talis(root):
    from cards.party_profile import alchemy_values, load_profile, render_faenon_craft_reference
    from rules_data import MB

    profile = load_profile(root)
    path = snapshot_path(root)
    snapshot = load(root, snapshot=path.name)
    state = (root / TALIS_STATE).read_text()
    sheet = render_faenon_craft_reference(
        render_sheet((root / SHEET).read_text(), root, data=snapshot), profile, MB)
    sheet = rebase_links(sheet, SHEET.parent)
    mat = snapshot['state']['mat']
    materials = sheet.split('<!-- current-materials:start -->')[1].split('<!-- current-materials:end -->')[0].strip()
    bag = sheet.split('<!-- current-bag:start -->')[1].split('<!-- current-bag:end -->')[0].strip()
    forge = next(line for line in sheet.splitlines()
                 if line.startswith('Для кузнечного дела соответствующие бонусы'))
    current = section(state,'## Текущее положение').split('\n\n')
    alchemy = alchemy_values(profile, MB)
    work = re.sub(r'её [+-]\d+ дают общий бонус алхимии \*\*[+-]\d+\*\*',
                  f'её {alchemy["laboratory"]:+d} дают общий бонус алхимии **{alchemy["laboratory_bonus"]:+d}**',
                  next(paragraph for paragraph in current if paragraph.startswith('Лаборатория ')))
    work = re.sub(r'На обычном рабочем месте \*\*[+-]\d+\*\*',
                  f'На обычном рабочем месте **{alchemy["ordinary_bonus"]:+d}**', work)
    return dict(campaign='talis', source=path.as_posix(), created=snapshot['created'],
                blocks=[*quick_reference(root, sheet, snapshot, profile),
                        block('party', 'Текущее положение', current[0], aliases=('после отдыха',)),
                        block('work', 'Рабочие места и практика', work),
                        block('forge', 'Кузня Фаэнона', forge),
                        block('materials', 'Кошелёк и материалы', f"Кошелёк — {number(mat['gold'])} зм.\n\n{materials}"),
                        block('bag', 'Сумка Талиса', bag),
                        block('research', 'Исследования и освоенные рецепты', research_reference(snapshot))])


def shaerra(root):
    state = (root / SHAERRA_STATE).read_text()
    return dict(campaign='shaerra', source='Состояние кампании.md',
                blocks=[block('runes','Текущие руны',section(state,'## Текущие руны')),
                        block('party','Путь и находки',section(state,'## Последние сведения о пути и находках')),
                        block('sheet', 'Актуальный лист', section(state,'## Актуальный лист'))])


def outputs(campaign):
    page = PAGES[campaign]
    return (page, page.with_suffix('.json'))


def render_page(data):
    campaign = data['campaign']
    title = 'Талис' if campaign == 'talis' else 'Шаэрра'
    _, index = outputs(campaign)
    parts = [f'# На игре — {title}', f"[Источник среза](<{data['source']}>) · [Структурированные блоки](<{index.name}>)"]
    if 'created' in data:
        parts.append('Время выгрузки: '+data['created'])
    for item in data['blocks']:
        parts.extend([f"## {item['title']}", item['text']])
    parts.append('[Открыть помощник](<Помощник варки.html>)' if campaign == 'talis' else '[Открыть тетрадь](<Руны Шаэрры.html>)')
    return '\n\n'.join(parts) + '\n'


def build(root, campaign, check):
    page, index = outputs(campaign)
    data = talis(root) if campaign == 'talis' else shaerra(root)
    for path, text in ((page, render_page(data)), (index,json.dumps(data,ensure_ascii=False,indent=2)+'\n')):
        if check:
            if not (root/path).exists() or (root/path).read_text() != text:
                raise SystemExit(f'Устарел оперативный комплект: {path}')
        else:
            (root/path).write_text(text)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--campaign',choices=PAGES)
    parser.add_argument('--block', help='Прочитать один готовый блок по ID, без сборки')
    parser.add_argument('--find', help='Поиск подходящих блоков по названию или вопросу (не готовый ответ)')
    parser.add_argument('--refs', action='store_true', help='Адреса и размеры готовых блоков без их текста; можно с --find или --block')
    args = parser.parse_args()
    if args.refs:
        if not args.campaign or args.check or (args.find is not None and args.block):
            parser.error('--refs требует --campaign, без --check; допустим один из --find и --block')
        page, index = outputs(args.campaign)
        data = json.loads((ROOT / index).read_text())
        items = data['blocks']
        if args.find is not None:
            items = matching_blocks(data, args.find)
        elif args.block:
            items = [item for item in items if item['id'] == args.block]
        if not items:
            raise SystemExit('Подходящих блоков нет')
        try:
            markdown = (ROOT / page).read_text()
            if data['campaign'] != args.campaign or markdown != render_page(data):
                raise ValueError('Markdown и JSON оперативной справки расходятся; пересоберите комплект')
            refs = block_references(data, markdown, items)
        except ValueError as error:
            raise SystemExit(str(error)) from error
        result = dict(campaign=args.campaign, path=page.as_posix(),
                      source=data['source'], blocks=refs)
        if 'created' in data:
            result['created'] = data['created']
        print(json.dumps(result, ensure_ascii=False, indent=2))
        raise SystemExit(0)
    if args.find is not None:
        if not args.campaign or args.check or args.block:
            parser.error('--find требует --campaign и отдельного запуска от --block и --check')
        data = json.loads((ROOT / outputs(args.campaign)[1]).read_text())
        matches = matching_blocks(data, args.find)
        if not matches:
            raise SystemExit('Подходящих блоков нет')
        print('\n\n'.join(f"## {item['title']}\n\n{item['text']}" for item in matches))
        raise SystemExit(0)
    if args.block:
        if not args.campaign or args.check:
            parser.error('--block требует --campaign и отдельного запуска от --check')
        index = ROOT / outputs(args.campaign)[1]
        data = json.loads(index.read_text())
        for item in data['blocks']:
            if item['id'] == args.block:
                print(item['text'])
                break
        else:
            parser.error('Доступные ID: '+', '.join(item['id'] for item in data['blocks']))
        raise SystemExit(0)
    for campaign in [args.campaign] if args.campaign else PAGES:
        build(ROOT,campaign,args.check)
