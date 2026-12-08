"""Build the Talis analytics snapshot from immutable Git objects."""

import argparse
import hashlib
import json
import re
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import quote

REPO = "https://github.com/harana3737-dot/Alcemy"
ROOT = Path(__file__).resolve().parents[2]
SAVES = "Источники/Сохранения"
SCHEMA = 1
SOURCES = {
    "pointer": f"{SAVES}/current.json",
    "profile": "scripts/cards/party_profile.json",
    "economy": "Для игрока — книга экономики.md",
    "fae": "Источники/Кампания Талиса — реестр попаданий по Фаэнону.md",
    "lael": "Источники/Кампания Талиса — реестр попаданий по Лаэлю.md",
}


def git(repo, *args):
    return subprocess.check_output(["git", "-C", str(repo), *args])


def object_digest(value):
    encoded = json.dumps(value, sort_keys=True, ensure_ascii=False).encode()
    return hashlib.sha256(encoded).hexdigest()


def write_atomic(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as handle:
        temp = Path(handle.name)
        try:
            handle.write(text)
            handle.close()
            temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)


def plain(text):
    return text.replace("**", "").strip()


def table_rows(text, start, end, size):
    lines = text.splitlines()
    first, = (i for i, line in enumerate(lines) if line.startswith(start))
    last = next(i for i in range(first + 1, len(lines)) if lines[i].startswith(end))
    for index in range(first + 1, last):
        line = lines[index]
        if not line.startswith("|"):
            continue
        cells = [cell.strip() for cell in re.split(r"(?<!\\)\|", line)[1:-1]]
        if len(cells) != size:
            raise ValueError(f"{start}, строка {index + 1}: ожидалось {size} столбцов")
        yield index + 1, cells


def snapshot_path(text):
    name = json.loads(text)["snapshot"]
    if not isinstance(name, str) or not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._-]*\.json", name):
        raise ValueError("Недопустимый путь к снимку")
    return f"{SAVES}/{name}"


def save_data(text):
    value = json.loads(text)
    if value["format"] != "alcemy-helper" or value["version"] != 1:
        raise ValueError("Неподдерживаемый формат сохранения")
    return value


def resources(snapshot, profile):
    save = save_data(snapshot)
    mat = save["state"]["mat"]
    limits = json.loads(profile)["talis"]["combat"]
    current = save["state"]["talis"]
    return {
        "date": save["created"],
        "mat": {key: mat[key] for key in ("gold", "herbs", "ess", "cat", "other", "pools", "reagents")
                if key in mat},
        "current": {key: current.get(key) for key in ("hp", "temp", "sp", "meta", "slots")},
        "maximum": {key: limits.get(key) for key in ("hp", "sp", "meta", "slots")},
    }


def development(snapshot):
    save = save_data(snapshot)
    rows = []
    for track in save["tracks"]:
        rows.append({key: track.get(key) for key in ("id", "name", "group", "current", "target", "done")})
    if len({row["id"] for row in rows}) != len(rows) or any(not row["id"] for row in rows):
        raise ValueError("Пустые или повторяющиеся ID треков")
    return rows


def economy(text):
    rows = []
    for line, (name, status, merchant, guild, _) in table_rows(
        text, "<!-- economy:sell-now:start -->", "<!-- economy:sell-now:end -->", 5
    ):
        if name == "Что продавать" or name == "---":
            continue
        # Integer hundredths retain the exact published hourly rates.
        rates = [int(value.replace(",", "")) for value in (merchant, guild)
                 if re.fullmatch(r"-?\d+,\d{2}", value)]
        if len(rates) != 2:
            raise ValueError(f"Некорректная ставка в строке {line}")
        rows.append(dict(name=name, status=status, merchant=rates[0], guild=rates[1], line=line))
    if not rows or len({row["name"] for row in rows}) != len(rows):
        raise ValueError("Пустая таблица экономики или повторяющиеся сценарии")
    preamble = text.split("<!-- economy:sell-now:start -->", 1)[0].strip()
    assumptions = preamble.split("\n\n")[-1].strip()
    vintage = re.search(r"^\*\*(После сессии \d+):\*\*", preamble, re.M)
    return dict(rows=rows, assumptions=assumptions, vintage=vintage[1] if vintage else None)


def hit(event_id, name, session, kind, attacker, damage, crit, line, hp_verified=None):
    return dict(id=event_id.strip("`"), name=name, session=session, kind=kind,
                attacker=plain(attacker), damage=int(plain(damage)), crit=crit, line=line,
                hp_verified=hp_verified)


def fae_hits(text):
    # The final reconciliation supersedes provisional notes. Its IDs refer to
    # the detailed training rows, which supply the attacker and the full ID.
    details = {}
    for _, (event_id, _, attacker, _, _, _) in table_rows(text, "## Сессия 19", "## С19", 6):
        if event_id.startswith("`Faeanon-S19-R1-"):
            details[event_id.strip("`").removeprefix("Faeanon-S19-R1-")] = (event_id, attacker)
    rows = []
    for line, (short_id, _, damage, outcome, _, _) in table_rows(
        text, "### Итоговая сверка утреннего спарринга", "## Сессия 20", 6
    ):
        if short_id in ("ID", "---", "**Итого**"):
            continue
        event_id, attacker = details[short_id]
        rows.append(hit(event_id, "Фаэнон", 19, "Союзная тренировка",
                        attacker.split(", союзная")[0], damage,
                        outcome.startswith("Крит атаки"), line, short_id != "p09-chill-4-candidate"))
    for line, (event_id, _, attacker, outcome, damage, _, _) in table_rows(
        text, "## Сессия 20", "## Свод по", 7
    ):
        if event_id.startswith("`"):
            rows.append(hit(event_id, "Фаэнон", 20, "Вражеская атака", attacker,
                            damage, bool(re.match(r"крит", plain(outcome), re.I)), line, True))
    return rows


def lael_hits(text):
    rows = []
    sections = (
        ("## Подтверждённые вражеские", "## Дружественные", "Вражеская атака"),
        ("## Дружественные", "## Общий подтверждённый", "Дружественное попадание"),
    )
    for start, end, kind in sections:
        for line, (event_id, scene, attacker, outcome, damage, _) in table_rows(text, start, end, 6):
            if event_id.startswith("`"):
                session = int(re.match(r"\*\*(\d+)\*\*", scene)[1])
                critical = bool(re.match(r"критическое попадание", plain(outcome), re.I))
                rows.append(hit(event_id, "Лаэль", session, kind, attacker, damage, critical, line))
    return rows


def combine_hits(fae, lael):
    rows = [dict(row, source=source) for source, data in (("fae", fae), ("lael", lael)) for row in data]
    if not fae or not lael or len({row["id"] for row in rows}) != len(rows):
        raise ValueError("Пустой реестр или повторяющийся ID попадания")
    return sorted(rows, key=lambda row: row["session"])


def refresh(repo, ref, cache):
    revision = git(repo, "rev-parse", "--verify", "--end-of-options", ref + "^{commit}").decode().strip()
    entries = {}
    for entry in git(repo, "ls-tree", "-rz", revision).decode().split("\0"):
        if entry:
            metadata, path = entry.split("\t", 1)
            mode, kind, sha = metadata.split()
            if kind == "blob" and mode in ("100644", "100755"):
                entries[path] = sha

    old = cache.get("nodes", {}) if cache.get("schema_version") == SCHEMA else {}
    nodes, sources = {}, {}
    rebuilt, reused = [], []
    # Code updates invalidate cached results without needing a manually bumped version.
    code = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()

    def source(key, path):
        sha = entries[path]
        sources[key] = dict(path=path, blob_sha=sha, url=f"{REPO}/blob/{revision}/{quote(path)}")
        return sha

    def blob(sha):
        return git(repo, "cat-file", "blob", sha).decode("utf-8")

    def compute(key, adapter, dependencies, inputs):
        signature = object_digest([code, inputs])
        previous = old.get(key, {})
        if previous.get("signature") == signature and "data" in previous:
            data = previous["data"]
            reused.append(key)
        else:
            data = adapter()
            rebuilt.append(key)
        nodes[key] = dict(signature=signature, dependencies=dependencies, data=data)
        return data

    hashes = {key: source(key, path) for key, path in SOURCES.items()}
    path = compute("selected_save", lambda: snapshot_path(blob(hashes["pointer"])),
                   ["pointer"], [hashes["pointer"]])
    save = source("save", path)
    # Share a changed blob read between derived views during a single refresh.
    read = {}

    def fetch(sha):
        if sha not in read:
            read[sha] = blob(sha)
        return read[sha]

    current = compute("resources", lambda: resources(fetch(save), fetch(hashes["profile"])),
                      ["selected_save", "save", "profile"], [save, hashes["profile"]])
    tracks = compute("development", lambda: development(fetch(save)),
                     ["selected_save", "save"], [save])
    rates = compute("economy_rates", lambda: economy(fetch(hashes["economy"])),
                    ["economy"], [hashes["economy"]])
    fae = compute("fae_events", lambda: fae_hits(fetch(hashes["fae"])), ["fae"], [hashes["fae"]])
    lael = compute("lael_events", lambda: lael_hits(fetch(hashes["lael"])), ["lael"], [hashes["lael"]])
    events = compute("hit_events", lambda: combine_hits(fae, lael), ["fae_events", "lael_events"],
                     [nodes[key]["signature"] for key in ("fae_events", "lael_events")])

    snapshot = dict(schema_version=SCHEMA, revision=revision, revision_url=f"{REPO}/commit/{revision}",
                    sources=sources, dependencies={
                        "build": {key: node["dependencies"] for key, node in nodes.items()},
                        "view": {"profit": ["economy_rates", "buyer", "hours"],
                                 "hit_summary": ["hit_events", "character", "session"],
                                 "track_progress": ["development", "group"]},
                    }, resources=current, tracks=tracks, economy=rates, hits=events)
    return snapshot, dict(schema_version=SCHEMA, nodes=nodes), dict(rebuilt=rebuilt, reused=reused)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", type=Path, default=ROOT)
    parser.add_argument("--ref", required=True, help="Local Git ref or exact commit to read")
    parser.add_argument("--out", type=Path, required=True, help="Directory for index.html and snapshot.json")
    parser.add_argument("--cache", required=True, type=Path, help="Private JSON cache outside served directory")
    args = parser.parse_args()
    cache_path = args.cache.resolve()
    out = args.out.resolve()
    if cache_path.is_relative_to(out):
        parser.error("--cache must be outside --out")
    cache = json.loads(cache_path.read_text(encoding="utf-8")) if cache_path.exists() else {}
    snapshot, new_cache, report = refresh(args.repo, args.ref, cache)
    template = Path(__file__).with_name("dashboard.html").read_text(encoding="utf-8")
    payload = json.dumps(snapshot, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    html = template.replace("__ALCEMY_SNAPSHOT__", payload.replace("<", r"\u003c"), 1)
    write_atomic(out / "snapshot.json", payload + "\n")
    write_atomic(out / "index.html", html)
    write_atomic(cache_path, json.dumps(new_cache, ensure_ascii=False, allow_nan=False))
    print(json.dumps(dict(revision=snapshot["revision"], html_bytes=len(html.encode()), **report)))


if __name__ == "__main__":
    main()
