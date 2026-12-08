#!/usr/bin/env python3
"""Download a manifest of public Google Drive audio files for GigaAM.

Only temporary audio is written; no audio is committed to Git. Drive items must
be accessible to the unauthenticated GitHub Actions runner. The output manifest
is compatible with scripts/gigaam_longform.py.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

ID_RE = re.compile(r"^[A-Za-z0-9_-]{10,200}$")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--temp-dir", required=True)
    parser.add_argument("--output-manifest", required=True)
    args = parser.parse_args()
    entries = json.loads(Path(args.manifest).read_text(encoding="utf-8"))
    entries = entries["items"] if isinstance(entries, dict) else entries
    dest = Path(args.temp_dir).resolve()
    dest.mkdir(parents=True, exist_ok=True)

    import gdown

    local = []
    for i, item in enumerate(entries):
        drive_id = item["drive_id"]
        if not ID_RE.fullmatch(drive_id):
            raise ValueError(f"Invalid Drive file ID in entry {i}")
        label = item.get("label") or f"recording-{i:03}"
        target = dest / f"drive_{i:03}.mp3"
        print(f"Downloading {label} from Drive ({drive_id})", flush=True)
        result = gdown.download(id=drive_id, output=str(target), quiet=False)
        if result is None or not target.exists() or target.stat().st_size < 1024:
            raise RuntimeError(
                f"Drive download failed for {label}. The file might require "
                "Google authentication; GitHub Actions does not inherit chat's "
                "Google Drive connection."
            )
        digest = hashlib.file_digest(target.open("rb"), "sha256").hexdigest()
        expected = item.get("sha256")
        if expected and digest.lower() != expected.lower():
            raise RuntimeError(f"SHA-256 mismatch for {label}: expected {expected}, received {digest}")
        subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0",
                        "-show_entries", "stream=codec_name",
                        "-of", "default=noprint_wrappers=1", str(target)], check=True)
        local.append({"source": str(target), "label": label})
        print(f"Verified: {label}, {target.stat().st_size} bytes, SHA256 {digest}", flush=True)

    Path(args.output_manifest).write_text(
        json.dumps({"items": local}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Ready: {len(local)} audio source(s)", flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
