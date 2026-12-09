#!/usr/bin/env python3
"""One-file Gemini 3.5 Transcribe pilot; preserves original transcript verbatim.

Use only a key from a non-billing Google AI Studio free-tier project. This script
cannot independently verify whether the API key belongs to a billable project.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import time

SHA = "5980495dcefb0a9ef1a2fa224b2f66400a157560c87d31d0cd9be1a0a15fdb10"
MODEL = "gemini-3.5-transcribe"


def sha256(path):
    h = hashlib.sha256()
    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def write(path, data):
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(data, encoding="utf-8")
    tmp.replace(path)


def reference_text(path):
    d = json.loads(path.read_text(encoding="utf-8"))
    segs = d.get("transcript") or d.get("heads", {}).get("e2e") or []
    return " ".join(x["text"] for x in segs)


def run():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--input", type=Path, required=True)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--gigaam", type=Path, required=True)
    p.add_argument("--whisper", type=Path, required=True)
    p.add_argument("--dry-run", action="store_true")
    args = p.parse_args()
    file = args.input.resolve(strict=True)
    if file.stat().st_size != 2800858 or sha256(file) != SHA:
        p.error("Input MP3 is not the verified S17 R1 part_08")
    refs = {"GigaAM": reference_text(args.gigaam),
            "Whisper": reference_text(args.whisper)}
    print(f"Source verified: {file.name}, sha256={SHA}", flush=True)
    if args.dry_run:
        print("Dry run: no Gemini API request", flush=True)
        return
    key = os.getenv("GEMINI_FREE_TIER_API_KEY")
    if not key:
        p.error("GEMINI_FREE_TIER_API_KEY is missing; no API call sent")

    from google import genai
    client = genai.Client(api_key=key)
    remote = None
    t0 = time.monotonic()
    try:
        remote = client.files.upload(file=str(file))
        print("Uploaded audio to Gemini Files API", flush=True)
        # Default mode is verbatim. Omit optional config to avoid observed
        # model-side incomplete/empty responses in configured requests.
        interaction = client.interactions.create(
            model=MODEL,
            input=[{"type": "audio", "uri": remote.uri}],
        )
        text = getattr(interaction, "output_text", None)
        status = str(getattr(interaction, "status", "unknown"))
        if not isinstance(text, str) or not text.strip():
            raise RuntimeError(f"Gemini returned empty transcript, status={status}")
        args.out.mkdir(parents=True, exist_ok=True)
        write(args.out / "S17_R1_part_08.gemini35.txt", text)
        if hasattr(interaction, "model_dump"):
            raw = interaction.model_dump(mode="json", exclude_none=True)
        elif hasattr(interaction, "to_dict"):
            raw = interaction.to_dict()
        else:
            raw = {"output_text": text, "status": status}
        write(args.out / "S17_R1_part_08.gemini35.api.json",
              json.dumps(raw, ensure_ascii=False, indent=2, default=str) + "\n")
        anchors = ["Лиру", "Талис", "Фаэнон", "пентаграмм",
                   "колокол", "священник", "благовония"]
        report = ["# S17 R1 part_08 — Gemini 3.5 Transcribe pilot", "",
                  "This is NOT word error rate; shared errors may remain.",
                  f"Verified source SHA-256: \`{SHA}\`.",
                  f"API status: \`{status}\`.",
                  f"Gemini transcript characters: {len(text)}.",
                  f"Elapsed recognition + upload: {time.monotonic()-t0:.1f} seconds.",
                  "", "| Term | Gemini | GigaAM | Whisper |",
                  "|---|---|---|---|"]
        for term in anchors:
            markers = ["yes" if term.casefold() in item.casefold() else "no"
                       for item in (text, refs["GigaAM"], refs["Whisper"])]
            report.append("| " + term + " | " + " | ".join(markers) + " |")
        report.extend(["", "## Ending of the recording", "",
                       "Check for the final name **Лиру** at 05:48-05:50.",
                       "The machine output is unverified speech recognition.",
                       "The full Gemini response text is stored unedited.",
                       "No original MP3 is retained in the GitHub artifact.", ""])
        write(args.out / "S17_R1_part_08.gemini35.review.md", "\n".join(report))
        print(f"Gemini success: {len(text)} characters, "
              f"has_liru={'лиру' in text.casefold()}", flush=True)
    finally:
        if remote is not None:
            try:
                client.files.delete(name=remote.name)
                print("Temporary Gemini audio upload deleted", flush=True)
            except Exception:
                print("Warning: could not confirm deletion of Gemini audio upload", flush=True)


if __name__ == "__main__":
    run()
