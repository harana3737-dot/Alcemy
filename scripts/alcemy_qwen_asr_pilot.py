#!/usr/bin/env python3
"""Free CPU-only Qwen3-ASR 0.6B test on the opening of S17 R1 part_00.

Saves untouched model output. This is a separate ASR experiment, not canonical
transcript and not manually audio-verified.
"""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile
import time


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--source", required=True, type=Path)
    p.add_argument("--output-dir", required=True, type=Path)
    p.add_argument("--limit-seconds", type=float, default=120.0)
    p.add_argument("--chunk-seconds", type=int, default=60)
    args = p.parse_args()
    import torch
    from qwen_asr import Qwen3ASRModel

    if args.limit_seconds <= 0 or args.chunk_seconds < 5:
        p.error("Durations must be positive")
    torch.set_num_threads(4)
    args.output_dir.mkdir(parents=True, exist_ok=True)
    print("Loading Qwen3-ASR 0.6B on CPU, fp32", flush=True)
    t0 = time.monotonic()
    model = Qwen3ASRModel.from_pretrained(
        "Qwen/Qwen3-ASR-0.6B",
        dtype=torch.float32,
        device_map="cpu",
        max_inference_batch_size=1,
        max_new_tokens=512,
    )
    loading = time.monotonic() - t0
    print(f"Model loaded in {loading:.1f}s", flush=True)
    results = []
    with tempfile.TemporaryDirectory(prefix="alcemy-qwen-") as td:
        start = 0.0
        while start < args.limit_seconds:
            duration = min(args.chunk_seconds, args.limit_seconds-start)
            wav = Path(td) / f"segment_{int(start):04}.wav"
            subprocess.run(
                ["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
                 "-ss", str(start), "-i", str(args.source), "-t", str(duration),
                 "-vn", "-ac", "1", "-ar", "16000", str(wav)],
                check=True,
            )
            t1 = time.monotonic()
            decoded = model.transcribe(audio=str(wav), language="Russian")
            text = decoded[0].text
            if not isinstance(text, str):
                raise TypeError("Qwen returned non-text")
            elapsed = round(time.monotonic()-t1, 2)
            results.append({
                "start": start, "end": start+duration,
                "text": text, "recognition_seconds": elapsed,
                "language": decoded[0].language,
            })
            print(f"PART {start:.0f}-{start+duration:.0f}: {len(text)} characters in {elapsed}s", flush=True)
            start += duration

    content = "\n".join(r["text"] for r in results)+"\n"
    output = args.output_dir
    (output/"S17_R1_part_00.qwen3-asr-0.6b.txt").write_text(content, encoding="utf-8")
    (output/"S17_R1_part_00.qwen3-asr-0.6b.json").write_text(
        json.dumps({"model": "Qwen/Qwen3-ASR-0.6B", "CPU": True,
                    "source": args.source.name, "processed_seconds": args.limit_seconds,
                    "chunk_seconds": args.chunk_seconds,
                    "model_load_seconds": round(loading,2),
                    "audio_verified_by_human": False,
                    "segments": results}, ensure_ascii=False, indent=2)+"\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
