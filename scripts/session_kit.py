"""Собрать оперативные страницы кампаний и адресуемые JSON из их источников."""
import argparse
import json
from pathlib import Path

from current_inventory import POINTER, ROOT, SHEET, load, number, render_sheet

TALIS_STATE = 'Состояние проекта.md'
SHAERRA_STATE = 'Шаэрра/Состояние кампании.md'
PLAN = 'Талис — план исследований.md'
PAGES = {'talis': Path('На игре.md'), 'shaerra': Path('Шаэрра/На игре.md')}


def section(source, heading):
    lines = source.splitlines()
    start = lines.index(heading) + 1
    level = len(heading.split()[0])
    end = next((i for i in range(start, len(lines))
                if lines[i].startswith('#') and len(lines[i].split()[0]) <= level), len(lines))
    return '\n'.join(lines[start:end]).strip()


def block(key, title, body):
    return dict(id=key, title=title, text=body)


def talis(root):
    snapshot = load(root)
    name = json.loads((root / POINTER).read_text())['snapshot']
    state = (root / TALIS_STATE).read_text()
    sheet = render_sheet((root / SHEET).read_text(), root)
    mat = snapshot['state']['mat']
    materials = sheet.split('<!-- current-materials:start -->')[1].split('<!-- current-materials:end -->')[0].strip()
    bag = sheet.split('<!-- current-bag:start -->')[1].split('<!-- current-bag:end -->')[0].strip()
    forge = next(line for line in sheet.splitlines() if line.startswith('Для кузнечного дела соответствующие бонусы'))
    plan = (root / PLAN).read_text()
    latest = next(line for line in plan.splitlines() if line.startswith('## '))
    current = section(state,'## Текущее положение').split('\n\n')
    return dict(campaign='talis', source=str(POINTER.parent / name), created=snapshot['created'],
                blocks=[block('party', 'После отдыха', current[0]),
                        block('work', 'Рабочие места и практика', current[1]),
                        block('forge', 'Кузня Фаэнона', forge),
                        block('materials', 'Кошелёк и материалы', f"Кошелёк — {number(mat['gold'])} зм.\n\n{materials}"),
                        block('bag', 'Сумка Талиса', bag),
                        block('research', 'Исследования и освоенные рецепты', section(plan, latest))])


def shaerra(root):
    state = (root / SHAERRA_STATE).read_text()
    return dict(campaign='shaerra', source='Состояние кампании.md',
                blocks=[block('runes','Текущие руны',section(state,'## Текущие руны')),
                        block('party','Путь и находки',section(state,'## Последние сведения о пути и находках'))])


def outputs(campaign):
    page = PAGES[campaign]
    return (page, page.with_suffix('.json'))


def build(root, campaign, check):
    page, index = outputs(campaign)
    data = talis(root) if campaign == 'talis' else shaerra(root)
    title = 'Талис' if campaign == 'talis' else 'Шаэрра'
    parts = [f'# На игре — {title}', f"[Источник среза](<{data['source']}>) · [Структурированные блоки](<{index.name}>)"]
    if 'created' in data:
        parts.append('Время выгрузки: '+data['created'])
    for item in data['blocks']:
        parts.extend([f"## {item['title']}", item['text']])
    parts.append('[Открыть помощник](<Помощник варки.html>)' if campaign == 'talis' else '[Открыть тетрадь](<Руны Шаэрры.html>)')
    for path, text in ((page,'\n\n'.join(parts)+'\n'), (index,json.dumps(data,ensure_ascii=False,indent=2)+'\n')):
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
    args = parser.parse_args()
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
