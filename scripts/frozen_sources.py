"""Неизменяемые первоисточники: постоянные адреса и контроль целостности.

Ключ — текущий путь. identity сохраняется при переносе. Изменение исторических
байтов требует отдельной подтверждённой ревизии, а не обычной пересборки.
"""
import hashlib

FROZEN = {
    'Кампании/Талис/Боевые журналы/Бой с Вордтом — журнал.md': {
        'identity': 'Бой с Вордтом — журнал.md',
        'blob': '1da62e7874e47c2aa1e59ad9dab3bd3623228a39',
        'html': 'Кампании/Талис/Боевые журналы/Бой с Вордтом — журнал.html',
        'html_blob': '8d2483830b68c524b6bb519a58ad337ee26da75b',
        # Перенос 01.12.2026: только относительный адрес сессии 14.
        'original_blob': '731447e3bd357fc2811bd4400a4011daf7dd631a',
        'original_html_blob': '9a8d22ab5b4bcfa1ef69eb015127654b279118b5',
        'original_ref': '8642490e0922c58af4f86d7e57eafd0b8ea28e98',
    },
    'Источники/Сессия 1 — бой с бандитами.md': {
        'identity': 'Источники/Сессия 1 — бой с бандитами.md',
        'blob': '2972381c8e3a48ad51937b7b28615bca0cab54e8',
        'html': 'Источники/Сессия 1 — бой с бандитами.html',
        'html_blob': '3cd15ebdcb35022f1692adecbc70f0932056d332',
    },
    'Источники/Сессия 3 — бой с бандитами.md': {
        'identity': 'Источники/Сессия 3 — бой с бандитами.md',
        'blob': 'e67ad8e3eb1f8256c500d167d721e3a703119322',
        'html': 'Источники/Сессия 3 — бой с бандитами.html',
        'html_blob': 'd9c8140bc7dbafa7faa4df3e94e577dc6b771a71',
    },
    'Источники/Сессия 5 — бой в голубятне.md': {
        'identity': 'Источники/Сессия 5 — бой в голубятне.md',
        # С05: уточнения протокола по 92718f58287bb83bc322696ec411b26aebdb4205 включительно.
        'blob': 'd8248013ec16a91c9d0e44e91e5af5b295a11d33',
    },
    'Источники/Сессия 9 — бой с гоблинами и червём.md': {
        'identity': 'Источники/Сессия 9 — бой с гоблинами и червём.md',
        'blob': 'a40a6e354e6ea70e46b1f4841052811b4d5ed3a6',
        'html': 'Источники/Сессия 9 — бой с гоблинами и червём.html',
        'html_blob': '04987fb00d94e82772ac49ff19e15c47a1c20546',
    },
}
# Отдельная категория: интервью часто читаются при анализе персонажа,
# но новые ответы добавляются в отдельный журнал, не в исходные серии.
FROZEN_INTERVIEWS = {
    'Источники/Талис — интервью 1–348 (исходник).md': {
        'identity': 'Источники/Талис — интервью 1–348 (исходник).md',
        'blob': 'b16394d979f4f68c7d1a07e4abd58c8ef5f9b3a6',
    },
    'Источники/Талис — интервью 349–649 (исходник).md': {
        'identity': 'Источники/Талис — интервью 349–649 (исходник).md',
        'blob': 'b7552729c2cd70d6d28490c6cb160dbc3f36930e',
    },
    'Источники/Талис — интервью 650–740 (исходник).md': {
        'identity': 'Источники/Талис — интервью 650–740 (исходник).md',
        'blob': '531dc55e92ebbc8aa0ff4510a492c1fde4c33a40',
    },
    'Источники/Талис — интервью 741–790 (исходник).md': {
        'identity': 'Источники/Талис — интервью 741–790 (исходник).md',
        'blob': '8ab5421aae9677615e74b2cc1f2feb1962b4976f',
    },
}
FROZEN_HTML = {record['html'] for record in FROZEN.values() if 'html' in record}


def source_identity(filename):
    return (FROZEN.get(filename) or FROZEN_INTERVIEWS.get(filename) or {}).get('identity', filename)


def material_id(filename, context, title):
    key = f'{source_identity(filename)}:{context}:{title}'
    return hashlib.sha256(key.encode('utf-8')).hexdigest()[:12]


def git_blob_id(path):
    body = path.read_bytes()
    return hashlib.sha1(f'blob {len(body)}\0'.encode('ascii') + body).hexdigest()


def verify_frozen(root):
    errors = []
    for path, record in {**FROZEN, **FROZEN_INTERVIEWS}.items():
        targets = [(path, record['blob'])]
        if 'html' in record:
            targets.append((record['html'], record['html_blob']))
        for name, expected in targets:
            file = root / name
            if not file.is_file():
                errors.append(f'{name}: отсутствует')
            elif git_blob_id(file) != expected:
                errors.append(f'{name}: архивный blob изменён')
    return errors
