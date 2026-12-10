#!/usr/bin/env python3
"""S17 source manager: select, download and validate Drive MP3s for one shard.

No audio is committed. Produce a local manifest consumed by both ASR scripts
and a provenance ledger with the actual SHA-256 of every downloaded file.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import time

LABEL_RE = re.compile(r"^(S(?:0[1-9]|1[0-6])_R\d+|U\d+)_part_(\d{2})$")


def sha256(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def duration_seconds(path):
    cp = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=nokey=1:noprint_wrappers=1", str(path)],
        check=True, text=True, capture_output=True,
    )
    return float(cp.stdout.strip())


def read_manifest(path):
    records = [r for f in sorted(Path(path).glob("*.json")) for r in json.loads(f.read_text(encoding="utf-8"))]
    items = []
    seen = set()
    ids = set()
    groups = set()
    for r in records:
        if r["prefix"] in groups or len(r["items"]) != r["count"]:
            raise ValueError("Duplicate or incomplete recording: " + r["prefix"])
        groups.add(r["prefix"])
        for i, raw in enumerate(r["items"]):
            e = dict(raw)
            m = LABEL_RE.fullmatch(e["label"])
            if not m or m.group(1) != r["prefix"] or int(m.group(2)) != i or e["part_number"] != i:
                raise ValueError("Invalid numbering: " + e["label"])
            if e["recording"] != r["prefix"] or e["label"] in seen or e["drive_id"] in ids:
                raise ValueError("Duplicate or conflicting source")
            if not re.fullmatch(r"[A-Za-z0-9_-]{10,200}",e["drive_id"]) or e["expected_size"] <= 0:
                raise ValueError("Invalid source metadata")
            e.update(source_manifest_id=r["source_manifest_id"],source_name=r["source_name"],limitations=r.get("limitations"),session=r["session"],probable_session=r["probable_session"])
            seen.add(e["label"])
            ids.add(e["drive_id"])
            items.append(e)
    if len(items) != 631 or len(records) != 38 or {r["probable_session"] for r in records} != set(range(1,17))-{10}:
        raise ValueError(f"Manifest coverage mismatch: {len(items)} files, {len(records)} recordings")
    return items


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                   encoding="utf-8")
    tmp.replace(path)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--manifest", required=True, type=Path)
    p.add_argument("--temp-dir", required=True, type=Path)
    p.add_argument("--local-manifest", required=True, type=Path)
    p.add_argument("--ledger", required=True, type=Path)
    p.add_argument("--shard-index", type=int, default=0)
    p.add_argument("--shard-count", type=int, default=1)
    p.add_argument("--max-items", type=int, default=None,
                   help="Pilot only: limit selected files without changing source manifest")
    p.add_argument("--validate-only", action="store_true")
    args = p.parse_args()
    all_items = read_manifest(args.manifest)
    if args.validate_only:
        print(f"Manifest valid: {len(all_items)} entries in 38 recordings; S10 absent; S2 GM only", flush=True)
        return
    if args.shard_count < 1 or not 0 <= args.shard_index < args.shard_count:
        p.error("0 <= shard-index < shard-count, shard-count >= 1")
    if args.max_items is not None and args.max_items < 1:
        p.error("--max-items must be positive")
    selected = [item for i, item in enumerate(all_items)
                if i % args.shard_count == args.shard_index]
    if args.max_items is not None:
        selected = selected[:args.max_items]
    if not selected:
        raise ValueError("Selected shard has no audio parts")

    import gdown

    args.temp_dir.mkdir(parents=True, exist_ok=True)
    inputs = []
    ledger = []
    for i, item in enumerate(selected, 1):
        target = args.temp_dir / f"{item['label']}.mp3"
        if target.exists():
            target.unlink()
        last_error = None
        for attempt in range(1, 4):
            try:
                result = gdown.download(id=item["drive_id"], output=str(target), quiet=True)
                if result is None or not target.exists():
                    raise RuntimeError("Google Drive returned no MP3")
                if target.stat().st_size != item["expected_size"]:
                    raise RuntimeError("Drive MP3 size mismatch")
                digest = sha256(target)
                if item.get("sha256") and digest.lower() != item["sha256"].lower():
                    raise RuntimeError("Drive MP3 SHA-256 mismatch")
                length = duration_seconds(target)
                if not 0 < length < 352:
                    raise RuntimeError(f"Unexpected audio duration {length:.3f}s")
                break
            except Exception as exc:
                last_error = exc
                if target.exists():
                    target.unlink()
                if attempt < 3:
                    time.sleep(2 * attempt)
        else:
            print(f"DOWNLOAD FAILED {item['label']}: {last_error}", flush=True)
            continue

        inputs.append({"source": str(target.resolve()), "label": item["label"]})
        ledger.append({
            "label": item["label"], "recording": item["recording"],
            "part_number": item["part_number"],
            "offset_seconds": item["offset_seconds"],
            "drive_id": item["drive_id"], "drive_url": item["source_url"],
            "size_bytes": target.stat().st_size, "sha256": digest,
            "duration_seconds": round(length, 3),
            "session": item["session"], "probable_session": item["probable_session"],
            "source_manifest_id": item["source_manifest_id"], "source_name": item["source_name"],
            "limitations": item["limitations"], "offset_status": "nominal from recording start",
        })
        print(f"VERIFIED {i}/{len(selected)} {item['label']}: "
              f"{length:.1f}s, sha256={digest}", flush=True)

    write_json(args.local_manifest, {"items": inputs})
    write_json(args.ledger, {"items": ledger})
    print(f"Ready to transcribe {len(selected)} source files", flush=True)


if __name__ == "__main__":
    main()
