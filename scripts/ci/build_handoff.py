"""Передача проверенных производных из CI в Git API без права записи у runner."""
import base64
import hashlib
import json
import os
from pathlib import PurePosixPath
import re
import subprocess

PREFIX = 'ALCEMY_BUILD_HANDOFF_V1 '
MAX_BYTES = 4_000_000  # Книга игрока >2 МБ, плюс связанные HTML.
CHUNK = 3000


def enabled(env):
    """Только push в выделенные рабочие ветки ChatGPT; не PR и не основная."""
    return (env.get('GITHUB_ACTIONS') == 'true'
            and env.get('GITHUB_EVENT_NAME') == 'push'
            and env.get('GITHUB_REF', '').startswith('refs/heads/codex/chatgpt-')
            and bool(re.fullmatch(r'[0-9a-f]{40}', env.get('GITHUB_SHA', ''))))


def blob_sha(data):
    return hashlib.sha1(f'blob {len(data)}\0'.encode() + data).hexdigest()


def handoff_records(copy, root, stale, outputs, sha, scope):
    """Вернуть полный проверенный пакет или отказаться целиком.

    Только изменённые, уже отслеживаемые текстовые выходы объявленного плана.
    Никаких архивов, удалений, новых файлов, ссылок, секретов из окружения.
    """
    if not stale:
        return []
    if not re.fullmatch(r'[0-9a-f]{40}', sha):
        raise ValueError('Некорректный SHA')
    actual = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root,
                                     text=True).strip()
    if actual != sha:
        raise ValueError('HEAD не совпадает с проверяемым SHA')
    tracked = set(subprocess.check_output(['git', 'ls-files', '-z'], cwd=root)
                  .decode('utf-8').split('\0'))
    files = []
    total = 0
    for name in sorted(set(stale)):
        path = PurePosixPath(name)
        source = copy / name
        original = root / name
        if (name not in outputs or name not in tracked or path.is_absolute()
                or '..' in path.parts or path.suffix not in {'.html', '.md', '.json', '.csv'}
                or not source.is_file() or source.is_symlink() or not original.is_file()
                or original.is_symlink() or not source.resolve().is_relative_to(copy.resolve())
                or not original.resolve().is_relative_to(root.resolve())):
            raise ValueError(f'Не разрешён автоматический перенос: {name}')
        data = source.read_bytes()
        data.decode('utf-8')
        total += len(data)
        if total > MAX_BYTES:
            raise ValueError('Пакет превышает лимит передачи; разделить задачу')
        encoded = base64.b64encode(data).decode('ascii')
        chunks = [encoded[i:i + CHUNK] for i in range(0, len(encoded), CHUNK)]
        files.append((dict(path=name, before=blob_sha(original.read_bytes()),
                           after=blob_sha(data), bytes=len(data), chunks=len(chunks)), chunks))
    records = [dict(type='manifest', sha=sha, scope=scope,
                    files=[meta for meta, _ in files])]
    for index, (_, chunks) in enumerate(files):
        for part, chunk in enumerate(chunks):
            records.append(dict(type='chunk', file=index, part=part, data=chunk))
    records.append(dict(type='end', sha=sha, count=len(files)))
    return records


def emit_handoff(copy, root, stale, outputs, scope):
    if not enabled(os.environ) or not (root / '.git').exists():
        return
    try:
        records = handoff_records(copy, root, stale, outputs, os.environ['GITHUB_SHA'], scope)
    except (OSError, UnicodeError, ValueError, subprocess.CalledProcessError) as error:
        print(f'Передача производных пропущена: {error}', flush=True)
        return
    for record in records:
        print(PREFIX + json.dumps(record, ensure_ascii=False, separators=(',', ':')), flush=True)
