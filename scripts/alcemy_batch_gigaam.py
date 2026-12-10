#!/usr/bin/env python3
"""Batch long-form Russian speech transcription for Alcemy (drafts only).

Inputs are local audio paths, either via --input (repeatable) or --manifest.
Each source is converted once to a temporary 16 kHz mono WAV. GigaAM-v4's
native VAD handles speech-based segmentation and preserves timeline offsets.
"""
import argparse
import json
from pathlib import Path
import re
import subprocess
import tempfile
import time

ROOT = Path(__file__).resolve().parent.parent


def audio_items(args):
    items = [{"source": source} for source in (args.input or [])]
    if args.manifest:
        data = json.loads(Path(args.manifest).read_text(encoding="utf-8"))
        more = data["items"] if isinstance(data, dict) else data
        items.extend({"source": item} if isinstance(item, str) else item for item in more)
    if not items:
        raise SystemExit("Pass --input PATH or --manifest FILE")
    for item in items:
        if "source" not in item:
            raise ValueError("Every manifest item requires a source path")
        path = Path(item["source"])
        if not path.is_absolute():
            path = ROOT / path
        if not path.is_file():
            raise FileNotFoundError(path)
        yield {"path": path, "label": item.get("label", path.stem)}


def fmt(seconds):
    seconds = float(seconds)
    hours = int(seconds // 3600)
    minutes = int(seconds % 3600 // 60)
    secs = seconds % 60
    if hours:
        return f"{hours:02}:{minutes:02}:{secs:05.2f}"
    return f"{minutes:02}:{secs:05.2f}"


def segments(result):
    return [
        {"start": round(float(s.start), 3),
         "end": round(float(s.end), 3),
         "text": s.text}
        for s in result.segments
    ]


def write_drafts(out_dir, label, source, duration, elapsed, asr):
    safe_label = re.sub(r'[\\/:*?"<>|]+', "_", label).strip().strip(".")
    if not safe_label:
        raise ValueError("Empty output label")
    data = {
        "source_file": source,
        "label": label,
        "model": "gigaam v4_rnnt",
        "segmentation": "native GigaAM VAD (transcribe_longform)",
        "duration_seconds": round(duration, 3),
        "recognition_seconds": round(elapsed, 2),
        "speaker_diarization": False,
        "audio_verified": False,
        "heads": {head: segments(result) for head, result in asr.items()},
    }
    json_path = out_dir / f"{safe_label} — GigaAM-v4-longform.json"
    md_path = out_dir / f"{safe_label} — GigaAM-v4-longform.md"
    json_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    text = [
        f"# GigaAM-v4 · длинная запись · {label}",
        "",
        f"**Источник:** {source}",
        f"**Продолжительность обработанного звука:** {fmt(duration)}",
        f"**Время распознавания (без подготовки среды):** {elapsed:.1f} с",
        "**Сегментация:** встроенный GigaAM VAD; временные метки от начала файла.",
        "**Статус:** машинный черновик, на слух не проверен, говорящие не определены.",
        "",
    ]
    for head, caption in (("e2e", "Речь с пунктуацией"), ("raw", "Речь без форматирования")):
        if head not in data["heads"]:
            continue
        text.extend([f"## {caption} ({head})", ""])
        for item in data["heads"][head]:
            text.extend([f"### {fmt(item['start'])}–{fmt(item['end'])}", "", item["text"], ""])
    md_path.write_text("\n".join(text).rstrip() + "\n", encoding="utf-8")
    print(f"Saved: {md_path} / {json_path}", flush=True)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--input", action="append", help="Local audio path (repeatable)")
    p.add_argument("--manifest", help='JSON list or {"items":[{"source":"...","label":"..."}]}')
    p.add_argument("--output-dir", default="Источники/Тесты GigaAM/longform")
    p.add_argument("--limit-seconds", type=float, default=None)
    p.add_argument("--batch-size", type=int, default=2)
    args = p.parse_args()
    if args.batch_size < 1 or (args.limit_seconds is not None and args.limit_seconds <= 0):
        p.error("batch-size and limit-seconds must be positive")
    items = list(audio_items(args))
    target = ROOT / args.output_dir
    target.mkdir(parents=True, exist_ok=True)

    import soundfile as sf
    import torch
    import gigaam

    torch.set_num_threads(2)
    print("Loading GigaAM-v4 RNN-T once for all inputs", flush=True)
    model = gigaam.load_model("v4_rnnt")
    model.eval()

    with tempfile.TemporaryDirectory(prefix="alcemy-gigaam-") as tmp:
        for index, item in enumerate(items):
            src = item["path"]
            wav = Path(tmp) / f"input_{index:03}.wav"
            cmd = ["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
                   "-i", str(src), "-vn", "-ac", "1", "-ar", "16000"]
            if args.limit_seconds is not None:
                cmd += ["-t", str(args.limit_seconds)]
            cmd += [str(wav)]
            subprocess.run(cmd, check=True)
            duration = float(sf.info(str(wav)).duration)
            print(f"Transcribing {item['label']} ({fmt(duration)})", flush=True)
            start = time.monotonic()
            try:
                results = model.transcribe_longform(
                    str(wav), fr_batch_size=args.batch_size, vad_batch_size=8,
                    word_timestamps=False,
                )
            except Exception as exc:
                (target / f"{item['label']}.gigaam-error.json").write_text(
                    json.dumps({"label":item["label"],"error":str(exc)},ensure_ascii=False),encoding="utf-8")
                print(f"GIGAAM ERROR {item['label']}: {exc}",flush=True)
                continue
            elapsed = time.monotonic() - start
            heads = results if isinstance(results, dict) else {"raw": results}
            write_drafts(target, item["label"], str(src.relative_to(ROOT))
                         if src.is_relative_to(ROOT) else src.name,
                         duration, elapsed, heads)
            print(f"Completed {index + 1}/{len(items)} in {elapsed:.1f}s", flush=True)


if __name__ == "__main__":
    main()
