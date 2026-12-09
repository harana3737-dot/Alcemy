#!/usr/bin/env python3
"""Combine S17 ASR disagreement windows into MP3 reels under 350 seconds.

R1 and R2 stay separate. Every output clip has a source-time mapping.
MP3 files are published as temporary workflow artifacts, never git commits.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import time

PAD = 3.0
MAX_SECONDS = 348.0
GAP = 0.75


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def run_ffmpeg(*args):
    subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error",
                    "-y", *map(str, args)], check=True)


def duration(path):
    if shutil.which("ffprobe"):
        p = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
            check=True, capture_output=True, text=True,
        )
        return float(p.stdout.strip())
    # A pip-only fallback for a GitHub runner without system ffmpeg/ffprobe.
    from mutagen.mp3 import MP3
    return float(MP3(str(path)).info.length)


def source_plan(index_file, drive_manifest, review_dir, recording):
    index = json.loads(index_file.read_text(encoding="utf-8"))
    manifest = json.loads(drive_manifest.read_text(encoding="utf-8"))
    if not index.get("complete") or len(index.get("parts", [])) != 38:
        raise ValueError("The S17 dual-ASR index is incomplete")
    source_by_label = {p["label"]: p for p in manifest["items"]}
    parts = sorted([p for p in index["parts"] if p["recording"] == recording],
                   key=lambda p: p["part_number"])
    expected = 15 if recording == "R1" else 23
    if len(parts) != expected or [p["part_number"] for p in parts] != list(range(expected)):
        raise ValueError(f"Wrong part coverage for {recording}")
    spans = []
    flagged_count = 0
    priorities = {"средний": 0, "высокий": 0}
    for part in parts:
        label = part["label"]
        source = source_by_label[label]
        review = json.loads((review_dir / f"{label}.review.json").read_text(encoding="utf-8"))
        if review["label"] != label or review["sha256"] != part["sha256"]:
            raise ValueError(f"Review checksum mismatch: {label}")
        if review["drive_id"] != source["drive_id"]:
            raise ValueError(f"Google Drive ID mismatch: {label}")
        windows = [w for w in review["windows"] if w["priority"] != "низкий"]
        if len(windows) != part["review_flags"]:
            raise ValueError(f"Missing review windows: {label}")
        flagged_count += len(windows)
        for w in windows:
            priorities[w["priority"]] += 1
            start = max(0.0, float(w["start_seconds"]) - PAD)
            end = min(float(part["duration_seconds"]), float(w["end_seconds"]) + PAD)
            if start >= end:
                continue
            flag = {key: w[key] for key in
                    ("start_seconds", "end_seconds", "priority", "reasons", "agreement_score")}
            if spans and spans[-1]["label"] == label and start <= spans[-1]["end"] + 0.001:
                spans[-1]["end"] = max(spans[-1]["end"], end)
                spans[-1]["flags"].append(flag)
            else:
                spans.append({
                    "label": label, "part": part["part_number"],
                    "offset": part["session_offset_seconds"],
                    "url": source["source_url"], "drive_id": source["drive_id"],
                    "size": source["expected_size"], "sha256": part["sha256"],
                    "duration": part["duration_seconds"],
                    "start": start, "end": end, "flags": [flag],
                })
    return spans, flagged_count, priorities


def schedule(spans):
    result = []
    pieces, elapsed = [], 0.0
    for span in spans:
        pos = span["start"]
        while pos < span["end"] - 0.001:
            gap = GAP if pieces else 0.0
            available = MAX_SECONDS - elapsed - gap
            if available < 8.0:
                result.append({"segments": pieces, "planned_duration": round(elapsed, 3)})
                pieces, elapsed, gap, available = [], 0.0, 0.0, MAX_SECONDS
            remaining = span["end"] - pos
            take = min(remaining, available)
            if remaining > available and remaining - available < 8:
                take = min(available, max(8, remaining / 2))
            src_start = round(pos, 5)
            src_end = round(pos + take, 5)
            flags = [w for w in span["flags"]
                     if w["start_seconds"] < src_end and w["end_seconds"] > src_start]
            pieces.append({
                "label": span["label"], "part_number": span["part"],
                "source_start_seconds": src_start, "source_end_seconds": src_end,
                "recording_start_seconds": round(span["offset"] + src_start, 3),
                "recording_end_seconds": round(span["offset"] + src_end, 3),
                "output_start_seconds": round(elapsed + gap, 3),
                "output_end_seconds": round(elapsed + gap + take, 3),
                "separator_before_seconds": gap,
                "source_url": span["url"], "flagged_windows": flags,
            })
            elapsed += gap + take
            pos += take
            if pos < span["end"] - 0.001 and elapsed > MAX_SECONDS - 8:
                result.append({"segments": pieces, "planned_duration": round(elapsed, 3)})
                pieces, elapsed = [], 0.0
    if pieces:
        result.append({"segments": pieces, "planned_duration": round(elapsed, 3)})
    if any(r["planned_duration"] > MAX_SECONDS + 0.001 for r in result):
        raise ValueError("Review output would exceed 348 seconds")
    return result


def get_sources(spans, folder):
    import gdown
    src = {}
    for span in spans:
        src[span["label"]] = span
    folder.mkdir(parents=True, exist_ok=True)
    files = {}
    for n, (label, item) in enumerate(src.items(), 1):
        path = folder / f"{label}.mp3"
        for attempt in range(3):
            try:
                if path.exists():
                    path.unlink()
                downloaded = gdown.download(id=item["drive_id"], output=str(path), quiet=True)
                if not downloaded or not path.exists():
                    raise RuntimeError("MP3 download failed")
                if path.stat().st_size != item["size"]:
                    raise ValueError("MP3 file size mismatch")
                if digest(path) != item["sha256"]:
                    raise ValueError("MP3 SHA-256 mismatch")
                if abs(duration(path) - item["duration"]) > 2:
                    raise ValueError("MP3 duration mismatch")
                files[label] = path
                print(f"SOURCE {n}/{len(src)} {label}: verified", flush=True)
                break
            except Exception as exc:
                if path.exists():
                    path.unlink()
                if attempt == 2:
                    raise RuntimeError(f"Cannot download {label}") from exc
                time.sleep(2 * (attempt + 1))
    return files


def write_audio(reels, inputs, output, recording):
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="alcemy-review-slices-") as td:
        temp = Path(td)
        silence = temp / "silence.wav"
        run_ffmpeg("-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono",
                   "-t", str(GAP), "-c:a", "pcm_s16le", silence)
        for n, reel in enumerate(reels, 1):
            chunks = []
            for i, section in enumerate(reel["segments"]):
                if i:
                    chunks.append(silence)
                wav = temp / f"piece_{i:04d}.wav"
                a, b = section["source_start_seconds"], section["source_end_seconds"]
                run_ffmpeg("-ss", f"{a:.5f}", "-i", inputs[section["label"]],
                           "-t", f"{b-a:.5f}", "-vn", "-ac", "1", "-ar", "16000",
                           "-c:a", "pcm_s16le", wav)
                chunks.append(wav)
            concat = temp / "concat.txt"
            concat.write_text("".join("file '" + str(p) + "'\n" for p in chunks),
                              encoding="utf-8")
            path = output / f"S17_{recording}_spornye_{n:02d}.mp3"
            run_ffmpeg("-f", "concat", "-safe", "0", "-i", concat,
                       "-ac", "1", "-ar", "16000", "-c:a", "libmp3lame",
                       "-b:a", "64k", path)
            actual = duration(path)
            if actual >= 350 or actual < reel["planned_duration"] - 1:
                raise ValueError(f"Invalid MP3 duration {actual:.2f} s for {path.name}")
            reel["file"] = path.name
            reel["duration_seconds"] = round(actual, 3)
            reel["sha256"] = digest(path)
            for p in chunks:
                if p != silence and p.exists():
                    p.unlink()
            print(f"REEL {n}/{len(reels)} {path.name}: {actual:.1f}s", flush=True)


def tc(value):
    h, rem = divmod(int(value), 3600)
    m, s = divmod(rem, 60)
    return f"{h:02}:{m:02}:{s:02}"


def save_manifest(output, recording, reels, spans, flags, priority):
    data = {
        "session": 17, "recording": recording,
        "source_review_windows": flags, "priority_counts": priority,
        "merged_source_spans": len(spans), "clip_count": len(reels),
        "source_padding_seconds": PAD, "gap_seconds": GAP,
        "total_output_seconds": round(sum(x["duration_seconds"] for x in reels), 3),
        "all_clips_under_350_seconds": all(x["duration_seconds"] < 350 for x in reels),
        "times_are_based_on_requested_ffmpeg_cuts": True,
        "disagreements_are_not_confirmed_errors": True,
        "clips": reels,
    }
    (output / "MANIFEST.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    lines = [
        f"# С17 · {recording} · сборник спорных аудиофрагментов",
        "",
        f"Помечено ASR: {flags} 30-секундных окон "
        f"(высокий приоритет: {priority['высокий']}; средний: {priority['средний']}).",
        f"Составлено {len(spans)} исходных отрезков в {len(reels)} MP3 "
        f"длительностью менее 350 секунд.",
        "Добавлено по 3 секунды контекста, соседние окна объединены. "
        "Между отдельными отрезками вставлено 0,75 секунды тишины.",
        "",
        "Это спорные моменты между двумя машинами, а не подтверждённые ошибки. "
        "Точные данные о фрагментах и флажках — в MANIFEST.json.",
        "",
    ]
    for clip in reels:
        lines += [
            f"## {clip['file']} ({clip['duration_seconds']:.1f} c)",
            "", "| Отрезок в новом MP3 | Отрезок в оригинальной записи | MP3 источник |",
            "|---|---|---|",
        ]
        for s in clip["segments"]:
            lines.append(
                f"| {tc(s['output_start_seconds'])}–{tc(s['output_end_seconds'])} | "
                f"{tc(s['recording_start_seconds'])}–{tc(s['recording_end_seconds'])} | "
                f"[part_{s['part_number']:02d}]({s['source_url']}) |"
            )
        lines.append("")
    (output / "INDEX.md").write_text("\n".join(lines), encoding="utf-8")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--recording", required=True, choices=("R1", "R2"))
    p.add_argument("--index", required=True, type=Path)
    p.add_argument("--source-manifest", required=True, type=Path)
    p.add_argument("--review-dir", required=True, type=Path)
    p.add_argument("--output-dir", required=True, type=Path)
    p.add_argument("--dry-run", action="store_true")
    a = p.parse_args()
    spans, flags, priorities = source_plan(a.index, a.source_manifest,
                                            a.review_dir, a.recording)
    reels = schedule(spans)
    print(f"PLAN {a.recording}: flagged={flags}, spans={len(spans)}, "
          f"clips={len(reels)}, length={sum(r['planned_duration'] for r in reels):.1f}s",
          flush=True)
    if not reels:
        raise ValueError("No review windows to extract")
    if a.dry_run:
        return
    with tempfile.TemporaryDirectory(prefix="alcemy-s17-audio-") as td:
        files = get_sources(spans, Path(td))
        write_audio(reels, files, a.output_dir, a.recording)
    save_manifest(a.output_dir, a.recording, reels, spans, flags, priorities)


if __name__ == "__main__":
    main()
