"""Подтверждённые постоянные параметры группы. Остатки находятся в снимках."""
import json
import re
from pathlib import Path

PROFILE = Path('scripts/cards/party_profile.json')
ROOT = Path(__file__).resolve().parents[2]


def load_profile(root=ROOT):
    return json.loads((root / PROFILE).read_text(encoding='utf-8'))


def inscription_values(profile):
    values = profile['lael']['inscription']
    arcana = values['intelligence'] + values['proficiency']
    return {**values, 'arcana': arcana, 'unadorned_arcana': arcana - values['diadem_bonus'],
            'total': arcana + values['home'] + values['spellbook'] + values['calligrapher']}


def combat_limits(profile):
    combat = profile['talis']['combat']
    level = combat.get('level')
    if type(level) is not int or not 1 <= level <= 20:
        raise ValueError('Ресурсы боя: неверный уровень')
    slots = combat.get('slots', {})
    expected = {str(n) for n in range(1, min(9, (level + 1) // 2) + 1)}
    if set(slots) != expected or any(type(n) is not int or n <= 0 for n in slots.values()):
        raise ValueError('Ресурсы боя: максимумы ячеек требуют подтверждения для этого уровня')
    costs = combat.get('costs', {})
    if set(costs) != set('12345') or any(type(n) is not int or n <= 0 for n in costs.values()):
        raise ValueError('Ресурсы боя: неверная стоимость создания ячеек')
    hp, sp, meta = (combat.get(key) for key in ('hp', 'sp', 'meta'))
    if any(type(n) is not int or n < 0 for n in (hp, sp, meta)) or hp == 0:
        raise ValueError('Ресурсы боя: неверные максимумы хитов или чародейства')
    return dict(level=level, hp=hp, sp=sp, meta=meta, slots=slots,
                costs={int(key): value for key, value in costs.items()})


def alchemy_values(profile, mastery_bonuses):
    alchemy = profile['talis']['alchemy']
    mastery_bonus = mastery_bonuses[alchemy['mastery']]
    base = alchemy['intelligence'] + alchemy['tools'] + mastery_bonus
    return {**alchemy, 'mastery_bonus': mastery_bonus,
            'ordinary_bonus': base + alchemy['workplace'], 'laboratory_bonus': base + alchemy['laboratory']}


def render_talis_profile(sheet, profile, mastery_bonuses):
    combat = combat_limits(profile)
    alchemy = alchemy_values(profile, mastery_bonuses)

    def replace(text, pattern, content):
        result, count = re.subn(pattern, lambda match: content, text, flags=re.M)
        if count != 1:
            raise ValueError('Неоднозначная строка профиля в листе Талиса: ' + pattern)
        return result

    sheet = replace(sheet, r'^(Талис \(Талисарвениакс\)\. Человек, солдат\. Чародей) \d+',
                    f'Талис (Талисарвениакс). Человек, солдат. Чародей {combat["level"]}')
    sheet = replace(sheet, r'^- Хиты \d+,', f'- Хиты {combat["hp"]},')
    sheet = replace(sheet, r'^- Максимумы ячеек: [^.]+\.',
                    '- Максимумы ячеек: ' + ', '.join(
                        f'{roman} — {combat["slots"][str(index)]}'
                        for index, roman in enumerate(('I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'), 1)
                        if str(index) in combat['slots']) + '.')
    sheet = replace(sheet, r'Единиц чародейства \d+: \d+ класса \+ \d+ от Адепта метамагии',
                    f'Единиц чародейства {combat["sp"] + combat["meta"]}: {combat["sp"]} класса + {combat["meta"]} от Адепта метамагии')
    for level, cost in combat['costs'].items():
        sheet = replace(sheet, rf'^{level}-й уровень — \d+ единиц[аы]?$', f'{level}-й уровень — {cost} '+('единица' if cost == 1 else 'единицы' if 2 <= cost <= 4 else 'единиц'))
    return replace(sheet, r'^- Мастерство \d+ \([+-]\d+ к алхимии\), общий бонус .*? Предел токсичности',
                   f'- Мастерство {alchemy["mastery"]} ({alchemy["mastery_bonus"]:+d} к алхимии), '
                   f'общий бонус **{alchemy["laboratory_bonus"]:+d}** в восстановленной лаборатории: '
                   f'Интеллект {alchemy["intelligence"]:+d}, инструменты {alchemy["tools"]:+d}, '
                   f'мастерство {alchemy["mastery_bonus"]:+d}, лаборатория {alchemy["laboratory"]:+d}. '
                   f'За обычным рабочим местом {alchemy["ordinary_bonus"]:+d}. Предел токсичности')


def render_faenon_craft_reference(sheet, profile, mastery_bonuses):
    """Обновить только текущую таблицу и строку ремесленных бонусов.

    Рабочие места ювелира здесь соответствуют подписанным колонкам v0.2,
    а не выбранному месту кузнеца. Наличие инструментов/допуск не выводим.
    Датированные подтверждения, боевые числа и историю не пересчитываем.
    """
    forge = profile['faenon']['forge']
    attrs = forge['attributes']
    training = forge['proficiency'] + mastery_bonuses[forge['mastery']]
    labels = (('str', 'Сила', ' (с поясом)'), ('dex', 'Ловкость', ''),
              ('int', 'Интеллект', ''), ('wis', 'Мудрость', ''))
    start = sheet.index('**Ремёсла горна Фаэнона')
    end = sheet.index('\n\n**Боевой заклинатель.**', start)
    section = sheet[start:end]
    # Пока ювелирный модуль не введён, не заводим второй прайс/набор правил.
    header = '| Характеристика | Инструменты (+0) | Ювелирный стол (+1) | Хорошая ювелирная мастерская (+3) |'
    if section.count(header) != 1:
        raise ValueError('Изменены колонки ювелирной справки: нужна сверка правила v0.2')
    places = tuple(int(value) for value in re.findall(r'\(\+(\d+)\)', header))

    def replace_once(text, pattern, value):
        result, count = re.subn(pattern, lambda _: value, text, flags=re.M)
        if count != 1:
            raise ValueError('Неоднозначная строка ремесленного профиля: ' + pattern)
        return result

    bonuses = []
    for key, label, suffix in labels:
        base = attrs[key] + training
        row = '| ' + f'{label} {attrs[key]:+d}{suffix} | ' + ' | '.join(
            f'{base + place:+d}' for place in places) + ' |'
        section = replace_once(section,
            rf'^\| {label} [+-]\d+{re.escape(suffix)} \| [+-]\d+ \| [+-]\d+ \| [+-]\d+ \|$', row)
        bonuses.append(f'{label} {base:+d}/{base + forge["workplace"]:+d}')
    prefix = 'Для кузнечного дела соответствующие бонусы на инструментах / в хорошей кузнице: '
    section = replace_once(section, '^' + re.escape(prefix) + r'[^.]+\.',
                           prefix + ', '.join(bonuses) + '.')
    return sheet[:start] + section + sheet[end:]
