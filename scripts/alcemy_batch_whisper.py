#!/usr/bin/env python3
"""Free offline Whisper benchmark: exact text returned by faster-whisper.

Reads local audio. Only transcript text and timecoded JSON are persisted.
"""
import argparse
import json
from pathlib import Path
import re
import time
import subprocess
import numpy as np


def decode(src):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-nostdin", "-i", str(src),
                                   "-ac", "1", "-ar", "16000", "-f", "f32le", "-"])
    return np.frombuffer(raw, dtype="<f4").copy()


PROMPT = "Талис, Лаэль, Фаэнон, Эйлин, Вии Джас, ДНД, саркофаг, призрак, ритуал, молитва."


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--manifest", required=True, help='JSON manifest with {"items":[{"source": "...", "label": "..."}]}')
    p.add_argument("--output-dir", required=True)
    p.add_argument("--model", default="turbo")
    p.add_argument("--cpu-threads", type=int, default=4)
    args = p.parse_args()
    obj = json.loads(Path(args.manifest).read_text(encoding="utf-8"))
    items = obj["items"] if isinstance(obj, dict) else obj
    out = Path(args.output_dir)
    out.mkdir(parents=True, exist_ok=True)

    from faster_whisper import WhisperModel

    t0 = time.monotonic()
    model = WhisperModel(args.model, device="cpu", compute_type="int8", cpu_threads=args.cpu_threads,
                         num_workers=1)
    print(f"Model {args.model} loaded in {time.monotonic()-t0:.1f}s", flush=True)
    for item in items:
        src = Path(item["source"])
        if not src.is_file():
            raise FileNotFoundError(src)
        label = item.get("label") or src.stem
        safe = re.sub(r'[\\/:*?"<>|]+', "_", label).strip()
        start = time.monotonic()
        iterator, info = model.transcribe(decode(src), language="ru", beam_size=5,
                                          vad_filter=True, condition_on_previous_text=False,
                                          initial_prompt=PROMPT)
        # Important: iterator is lazy; consume it before recording elapsed time.
        parts = [{
            "start": round(float(s.start), 3),
            "end": round(float(s.end), 3),
            "text": s.text,
            "no_speech_prob": round(float(s.no_speech_prob), 4),
        } for s in iterator]
        elapsed = round(time.monotonic()-start, 2)
        if not parts:
            print(f"NO SPEECH SEGMENTS: {label}; manual check required", flush=True)
        # No LLM editing, punctuation rewriting or speaker-name inference.
        txt = "\n".join(seg["text"] for seg in parts) + "\n"
        (out / f"{safe}.whisper-{args.model}.txt").write_text(txt, encoding="utf-8")
        record = {
            "source": src.name, "label": label, "model": args.model,
            "engine": "faster-whisper CPU int8", "language": "ru",
            "context_prompt": PROMPT, "elapsed_seconds": elapsed,
            "source_duration_seconds": round(float(info.duration), 3),
            "speech_segment_count": len(parts), "audio_verified_by_human": False,
            "empty_transcript_requires_review": not bool(parts),
            "transcript": parts,
        }
        (out / f"{safe}.whisper-{args.model}.json").write_text(
            json.dumps(record, ensure_ascii=False, indent=2)+"\n", encoding="utf-8"
        )
        print(f"RESULT {label}: duration={info.duration:.1f}s, segments={len(parts)}, "
              f"transcript_chars={len(txt)}, recognition={elapsed}s", flush=True)


if __name__ == "__main__":
    main()
