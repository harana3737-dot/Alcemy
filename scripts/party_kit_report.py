"""Затраты расходников и рост классов независимо от мастерства алхимии.

python3 -B scripts/party_kit_report.py
python3 -B scripts/party_kit_report.py --progress
python3 -B scripts/party_kit_report.py --level 9 --int-mod 1 --lab 3
Цены берутся из каталога; владение зависит от уровня, не от алхимии.
Таблицы печатаются в Markdown, без записи игровых данных.
"""

from rules_data import HERB as HERB_DATA, MB as MB_DATA, CAT_PRICE, CAT_STABLE, ELIXIR_DC, PLACE_LIMIT, proficiency, elixir_batch
from functools import lru_cache
import argparse
from alchemy_guidance import chances
from pathlib import Path
from document_paths import PARTY_GUIDE
import random
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent / 'cards'))
from cards_data import C

CARDS = {c['name']: c for c in C}
HERB = {l: HERB_DATA[l] for l in range(1,9)}
MB = {m: MB_DATA[m] for m in range(2,11)}
DC = {l: ELIXIR_DC[l] for l in range(1,9)}




def workplace(m, lab=None):
    """Бонус места и его предел независимы от мастерства алхимика."""
    place = (1 if m <= 5 else 3 if m <= 8 else 5) if lab is None else lab
    if place not in PLACE_LIMIT:
        raise ValueError('Неизвестное рабочее место')
    return place


def bonus(m, level=5, int_mod=0, lab=None):
    return proficiency(level) + MB[m] + workplace(m, lab) + int_mod


def check_place(c, m, lab=None):
    if c['lvl'] > PLACE_LIMIT[workplace(m, lab)]:
        raise ValueError('Рабочее место не допускает уровень этого предмета')


def probability(b, dc):
    return sum(d == 20 or d != 1 and d + b >= dc for d in range(1, 21)) / 20


def price(c):
    return float(re.search(r'[\d.]+', c['price'].replace(' ', '')).group())


def materials(c):
    l = c['lvl']
    essence = HERB[l] * (2.5 if l >= 7 else 1)
    if c['name'] == 'Героизм':
        essence *= 2
    base = price(c) / 3 if c['cls'] in ('fl', 'chg', 'rea', 'oils') else l * HERB[l]
    cat = CAT_PRICE[l] / CAT_STABLE
    component = 100 if c['name'] == 'Каменная кожа' else 0
    return base + essence + cat + component


def small(c, m, q, level=5, int_mod=0, lab=None, guidance=False):
    """Партия под остаток заказа: никаких лишних доз в последней партии.

    Число успехов имеет биномиальное распределение. Рекурсия учитывает
    повтор партии без успехов; ожидаемые затраты = q/p попыток.
    Дефектные предметы не выдаются в надёжный походный запас.
    """
    from math import comb
    check_place(c, m, lab)
    l = c['lvl']
    p = chances(bonus(m, level, int_mod, lab),DC[l],guidance and level>=5)[0]
    workshop = workplace(m, lab) == 5
    batch = 1 if c['cls'] in ('fl', 'chg', 'rea', 'oils') else elixir_batch(m, l, workshop)
    duration = 2 if l <= 2 else 4

    @lru_cache(None)
    def batches(left):
        if left == 0:
            return 0
        n = min(left, batch)
        outcomes = [comb(n, k) * p ** k * (1 - p) ** (n - k) for k in range(n + 1)]
        return (1 + sum(outcomes[k] * batches(left - k) for k in range(1, n + 1))) / (1 - outcomes[0])

    return materials(c) * q / p, duration * batches(q), p


def volume(c, m, runs=30000, level=5, int_mod=0, lab=None, guidance=False):
    """Только обычные успешные дозы VI–VIII; те же подходы, что в 6.3.

    Независимый фиксированный seed; финальный успех усреднён точно по d20.
    Материалы платятся один раз за длинную попытку, не за каждый подход.
    """
    check_place(c, m, lab)
    l, b = c['lvl'], bonus(m, level, int_mod, lab)
    hours, p = volume_progress(l,b,runs,guidance and level>=5)
    return materials(c) / p, hours / p, p


@lru_cache(None)
def volume_progress(l,b,runs,guidance=False):
    rng = random.Random(20261007 + 100 * b + l)
    work = 90 if l <= 7 else 240
    steps = success = 0
    for _ in range(runs):
        progress = marks = hitches = defects = 0
        while progress < work:
            steps += 1
            d = rng.randint(1, 20)
            t = d + b
            if guidance and (d==1 or d!=20 and t<DC[l]):
                d=rng.randint(1,20);t=d+b
            if d == 20:
                progress += 2 * t
                marks += 1
            elif d == 1:
                progress = max(0, progress - rng.randint(1, 20))
                defects += 1
            elif t >= DC[l]:
                progress += t
                marks += 2 if t >= DC[l] + 10 else 1 if t >= DC[l] + 5 else 0
            elif DC[l] - t <= 4:
                progress += t / 2
                hitches += 1
                if hitches == 3:
                    defects += 1
                    hitches = 0
            else:
                defects += 1
        success += chances(b+max(-2,min(2,marks-defects)),DC[l],guidance)[0]
    p = success / runs
    return 2 * steps / runs, p


def row(c, m, q=1, level=5, int_mod=0, lab=None, guidance=True):
    assert c['lvl'] <= m
    kwargs = dict(level=level,int_mod=int_mod,lab=lab)
    if c['lvl'] > PLACE_LIMIT[workplace(m, lab)]:
        return f"| {m} / +{bonus(m, **kwargs)} | {c['name']} ×{q} | {price(c) * q:.2f} | — | — | недоступно: уровень рабочего места |"
    cost, hours, p = small(c,m,q,**kwargs,guidance=guidance) if c['lvl']<=5 else volume(c,m,**kwargs,guidance=guidance)
    return f"| {m} / +{bonus(m, **kwargs)} | {c['name']} ×{q} | {price(c) * q:.2f} | {cost * (q if c['lvl'] > 5 else 1):.2f} | {hours * (q if c['lvl'] > 5 else 1):.1f} | {p:.1%} |"


def main(level=5, int_mod=0, lab=None):
    print('| Мастерство / бонус | Предмет | Купить, зм | Сварить, зм | Часы до готового запаса | Успех попытки |')
    print('| --- | --- | ---: | ---: | ---: | ---: |')
    for m in (2, 3, 5, 7, 10):
        for name, q in [('Щит веры', 3), ('Шаг сквозь туман', 2), ('Ложная жизнь', 3)]:
            print(row(CARDS[name], m, q, level, int_mod, lab))
    for m, name, q in [
        (3, 'Зеркальные образы', 2), (3, 'Защита от добра и зла', 1),
        (3, 'Масло зачарования', 1), (4, 'Защита от смерти', 3),
        (4, 'Огненный щит', 1), (4, 'Масло скольжения', 1),
        (5, 'Сила холмового великана', 1), (5, 'Героизм', 1),
        (2, 'Сковывающая склянка: скольжение', 1),
        (2, 'Склянка стихии: малая', 1),
        (5, 'Склянка стихии: большая', 1),
        (6, 'Священное масло', 1), (7, 'Зелье неуязвимости', 1),
        (7, 'Звёздная корона', 1), (8, 'Скорость', 1),
        (8, 'Масло остроты', 1), (10, 'Священное масло', 1),
        (10, 'Зелье неуязвимости', 1), (10, 'Скорость', 1),
        (10, 'Масло остроты', 1),
    ]:
        print(row(CARDS[name], m, q, level, int_mod, lab))


def paladin_damage(level, strength=18, ac=16, haste=False, holy=False):
    """Меч 2d6, без бонуса оружия/стиля/кар/преимущества, с критами.

    Улучшенная Божественная кара с 11; масло — на первое попадание
    своего хода. Атаки по возможности на чужом ходу сюда не включены.
    """
    mod = (strength - 10) // 2
    attack = proficiency(level) + mod
    dice = 7 + (4.5 if level >= 11 else 0)
    hits = sum(d == 20 or d != 1 and d + attack >= ac for d in range(1, 21)) / 20
    count = (2 if level >= 5 else 1) + int(haste)
    result = count * (hits * (dice + mod) + .05 * dice)
    if holy:
        any_hit = 1 - (1 - hits) ** count
        result += 9 * any_hit * (1 + .05 / hits)
    return result


def frozen_damage(events=1, slot=3, cha=4, save_success=.5, maximize='none'):
    """Условный урон одному врагу при заданном числе срабатываний.

    Без округления половины и сопротивлений. Родство применяется
    к одному броску за наложение; длительная Максимальная сила —
    явно выбранный сценарий, не новое правило.
    """
    if events < 1 or slot not in (3, 4) or maximize not in ('none','first','all'):
        raise ValueError('Неверный сценарий Лезвий')
    dice = slot + 2
    maximized = 0 if maximize == 'none' else 1 if maximize == 'first' else events
    damage = dice * (6 * maximized + 3.5 * (events - maximized)) + cha
    return damage * (1 - save_success / 2)


def progress():
    print('### Числа роста при сохранении нынешних характеристик')
    print('\n| Уровень класса | Владение | Токсичность Талис / союзники | Максимальный круг магов / паладина | СЛ Талиса и Лаэля / Фаэнона |')
    print('| --- | ---: | --- | --- | --- |')
    for level in (4, 5, 6, 7, 9, 11, 13, 17, 20):
        pb = proficiency(level)
        print(f'| {level} | +{pb} | {pb+5} / {pb+4} | {min(9,(level+1)//2)} / {min(5,(level+3)//4)} | {pb+12} / {pb+11} |')
    print('\n### Одно мастерство при разных уровнях Талиса')
    print('\nИнт +0; место +1 для M2, +3 для M6–8. Рецепты освоены, без помощника и аренды.\n')
    print('| Уровень Талиса | Мастерство / бонус | Предмет | Купить, зм | Сварить, зм | Часы | Успех попытки |')
    print('| --- | --- | --- | ---: | ---: | ---: | ---: |')
    for level in (4, 5, 9, 13, 17):
        for m, name, q in [(2,'Щит веры',3),(6,'Священное масло',1),
                           (7,'Зелье неуязвимости',1),(8,'Скорость',1)]:
            print(f'| {level} |' + row(CARDS[name], m, q, level)[1:])
    print('\n### Рост пользы баффов Фаэнона')
    print('\nОжидаемый урон своего хода против одной и той же КД 16, меч 2к6 без бонуса оружия и стиля. Сила 18 сохранена; обычные кары, преимущества и атаки по возможности исключены.\n')
    print('| Уровень паладина | Без баффа | Сила 21 | Священное масло | Скорость | Скорость + Священное масло |')
    print('| --- | ---: | ---: | ---: | ---: | ---: |')
    for level in (4, 5, 6, 9, 11, 13, 17):
        nums=[paladin_damage(level),paladin_damage(level,21),
              paladin_damage(level,holy=True),paladin_damage(level,haste=True),
              paladin_damage(level,haste=True,holy=True)]
        print(f'| {level} | '+' | '.join(f'{v:.2f}' for v in nums)+' |')
    print('\n### Застывшие лезвия: условные срабатывания')
    print('\nIII круг, Харизма +4, 50% успешных спасбросков, без сопротивлений и округления половины. Это урон одному врагу при фактических срабатываниях, не число срабатываний за раунд. Родство учтено один раз за наложение.\n')
    print('| Число срабатываний | Без Максимальной силы | Максимизирован только один бросок | Максимизированы все броски этого наложения |')
    print('| --- | ---: | ---: | ---: |')
    for events in (1,2,3):
        nums=[frozen_damage(events,maximize=x) for x in ('none','first','all')]
        print(f'| {events} | '+' | '.join(f'{v:.2f}' for v in nums)+' |')


def write_sources():
    import io
    from contextlib import redirect_stdout
    root=Path(__file__).resolve().parent.parent
    path=root/PARTY_GUIDE
    text=path.read_text(encoding='utf-8')
    stream=io.StringIO()
    with redirect_stdout(stream): main()
    block='Персонаж уровня 5; дни алхимии с указанием, общий пул 7 и до 16 из ячеек. Лаборатории будущих строк — условие сценария, не текущий доступ.\n\n'+stream.getvalue().strip()
    text=re.sub(r'(<!-- calculation-table -->).*?(<!-- /calculation-table -->)',
                lambda m:m[1]+'\n\n'+block+'\n'+m[2],text,flags=re.S)
    stream=io.StringIO()
    with redirect_stdout(stream): progress()
    output=stream.getvalue()
    start, end = '<!-- party-growth:start -->', '<!-- party-growth:end -->'
    if text.count(start) != 1 or text.count(end) != 1:
        raise ValueError('Отсутствуют или повторены границы таблиц роста группы')
    text = re.sub(re.escape(start) + r'.*?' + re.escape(end),
                  lambda _: start + '\n\n' + output.strip() + '\n\n' + end,
                  text, flags=re.S)
    path.write_text(text,encoding='utf-8')
    print('Обновлены расчёты запаса группы: указание с уровня чародея 5')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--level', type=int, choices=range(1,21), default=5)
    parser.add_argument('--int-mod', type=int, default=0)
    parser.add_argument('--lab', type=int, choices=(0,1,3,5))
    parser.add_argument('--progress', action='store_true')
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    if args.write:
        write_sources()
    elif args.progress:
        progress()
    else:
        print(f'Персонаж уровня {args.level}, Инт {args.int_mod:+d}; рабочее место: '+('по сценарию мастерства' if args.lab is None else f'+{args.lab}')+'.\n')
        main(args.level, args.int_mod, args.lab)
