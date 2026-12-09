#!/usr/bin/env python3
"""One-file OpenAI transcription pilot for Alcemy, preserving API text verbatim.

Run locally or in GitHub Actions. No audio is committed or printed to CI logs.
Requires OPENAI_API_KEY except in --dry-run mode.
"""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import time

MAX_BYTES = 25_000_000
CONTEXT = (
    "Русская запись настольной ролевой игры Dungeons & Dragons, кампания Alcemy. "
    "Разговаривают мастер и несколько игроков, часто перебивают друг друга, шутят, "
    "ругаются и обсуждают правила. Точно сохраняй произнесённую речь, в том числе "
    "повторы, игровые заявки, междометия и неигровые разговоры; не пересказывай "
    "и не дополняй услышанное."
)
KEYWORDS = [
    "Талис", "Лаэль", "Фаэнон", "Эйлин", "саркофаг", "призрак",
    "ритуал", "молитва", "Божественное чувство",
]


def sha256_file(path):
    h = hashlib.sha256()
    with path.open("rb") as file:
        for block in iter(lambda: file.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def atomic_write(path, content):
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(content, encoding="utf-8")
    tmp.replace(path)


def extract_reference(path):
    source = path.read_text(encoding="utf-8")
    return source.split("\n---\n", 1)[-1].strip()


def summarize_comparison(api_text, ref_paths, dest):
    if not ref_paths:
        return
    targets = [
        "Талис", "Лаэль", "Фаэнон", "саркофаг", "молитва",
        "Проводи их за последний звон", "Не возвращай мертвых к боли",
    ]
    lines = [
        "# Пилот Alcemy: контрольные словосочетания",
        "",
        "Это **не WER и не пословная проверка**: сравниваем только присутствие "
        "характерных выражений в машинных текстах и рабочем тексте чата.",
        "",
        "| Выражение | gpt-transcribe | Чат/другой ASR |",
        "|---|---|---|",
    ]
    refs = [(p.name, extract_reference(p)) for p in ref_paths]
    clean = lambda t: re.sub(r"[\W_]+", "", t.casefold(), flags=re.UNICODE)
    for term in targets:
        present = "да" if clean(term) in clean(api_text) else "нет"
        other = "; ".join(name + ": " + ("да" if clean(term) in clean(text) else "нет")
                          for name, text in refs)
        lines.append(f"| {term} | {present} | {other} |")
    lines.extend([
        "", f"**Длина GPT-текста:** {len(api_text)} символов.",
        "", "**Ограничение:** отсутствие совпадения не обязательно означает, "
        "что фраза пропущена: её могли распознать иначе.", "",
    ])
    atomic_write(dest, "\n".join(lines))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, type=Path, help="Local MP3 file")
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--model", default="gpt-transcribe")
    parser.add_argument("--expected-sha256", help="Fail if the downloaded MP3 differs from Drive")
    parser.add_argument("--reference", action="append", type=Path, default=[])
    parser.add_argument("--dry-run", action="store_true", help="Validate input only; no API request")
    args = parser.parse_args()

    source = args.input.resolve(strict=True)
    if source.suffix.lower() not in (".mp3", ".m4a", ".wav", ".ogg", ".flac"):
        parser.error("Unsupported input extension")
    size = source.stat().st_size
    if not 1024 <= size <= MAX_BYTES:
        parser.error(f"File size {size} outside 1 KiB..25 MB")
    digest = sha256_file(source)
    if args.expected_sha256 and digest.lower() != args.expected_sha256.lower():
        parser.error("Audio SHA-256 does not match Drive manifest")
    for reference in args.reference:
        if not reference.is_file():
            parser.error(f"Missing comparison reference: {reference}")
    print(f"Audio verified: {source.name}, {size} bytes, SHA256={digest}", flush=True)

    if args.dry_run:
        print("DRY RUN: no OpenAI API request; no transcription generated")
        return
    if not os.getenv("OPENAI_API_KEY"):
        parser.error("OPENAI_API_KEY is absent. Configure a local environment variable or GitHub Actions secret.")

    from openai import OpenAI

    client = OpenAI(max_retries=2, timeout=300.0)
    start = time.monotonic()
    with source.open("rb") as audio:
        reply = client.audio.transcriptions.create(
            model=args.model,
            file=audio,
            prompt=CONTEXT,
            extra_body={"keywords": KEYWORDS, "languages": ["ru"]},
        )
    elapsed = time.monotonic() - start
    raw = reply.model_dump(mode="json")
    transcript = raw.get("text")
    if not isinstance(transcript, str) or not transcript.strip():
        raise ValueError("OpenAI API returned no transcript text; not saving an empty file")

    args.output_dir.mkdir(parents=True, exist_ok=True)
    stem = source.stem
    atomic_write(args.output_dir / f"{stem}.gpt-transcribe.txt", transcript)
    atomic_write(args.output_dir / f"{stem}.gpt-transcribe.api.json",
                 json.dumps(raw, ensure_ascii=False, indent=2) + "\n")
    metadata = {
        "source": source.name,
        "source_sha256": digest,
        "source_size_bytes": size,
        "model": args.model,
        "language_hints": ["ru"],
        "keywords": KEYWORDS,
        "prompt": CONTEXT,
        "elapsed_seconds": round(elapsed, 2),
        "transcript_characters": len(transcript),
        "audio_verified_by_human": False,
        "transcript_is_raw_api_text": True,
    }
    atomic_write(args.output_dir / f"{stem}.gpt-transcribe.metadata.json",
                 json.dumps(metadata, ensure_ascii=False, indent=2) + "\n")
    summarize_comparison(transcript, args.reference,
                         args.output_dir / f"{stem}.gpt-transcribe.comparison.md")
    print(f"Done. Raw API text preserved: {len(transcript)} characters in {stem}.gpt-transcribe.txt", flush=True)
    print(f"Output directory: {args.output_dir}. Elapsed {elapsed:.1f}s", flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Transcription failed: {exc.__class__.__name__}: {exc}", file=sys.stderr)
        sys.exit(1)
