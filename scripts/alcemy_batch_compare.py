#!/usr/bin/env python3
"""Compare two *unedited* ASR outputs on the same source timeline.

A review flag means ASR disagreement, NOT that either model is correct.
Word positions inside a segment are estimated only to make 30-second review
windows; these are NOT actual word timestamps or speaker diarization.
"""
import argparse
from difflib import SequenceMatcher
import json
from pathlib import Path
import re

WINDOW = 30.0
NAME_STEMS = ("талис", "лаэл", "фаэн", "эйлин", "вии", "пакт")
WORD = re.compile(r"[а-яёa-z0-9]+", re.IGNORECASE)


def tokens(text):
    return [word.replace("ё", "е").lower() for word in WORD.findall(text)]


def mapped_words(segments):
    for seg in segments:
        start = float(seg["start"])
        end = float(seg["end"])
        words = tokens(seg["text"])
        if not words or end <= start:
            continue
        for index, word in enumerate(words):
            yield (start + (index + 0.5) * (end - start) / len(words), word)


def snippets(segments, begin, end, limit=500):
    # Raw model wording is never edited; only its *display* is length-limited.
    raw = " | ".join(s["text"].strip() for s in segments
                     if float(s["end"]) > begin and float(s["start"]) < end)
    return raw[:limit] + ("…" if len(raw) > limit else "")


def agreement(a, b):
    if not a and not b:
        return 1.0
    if not a or not b:
        return 0.0
    order = SequenceMatcher(None, a, b, autojunk=False).ratio()
    aset, bset = set(a), set(b)
    overlap = len(aset & bset) / len(aset | bset)
    return round(0.65 * order + 0.35 * overlap, 3)


def identities(words):
    return sorted(stem for stem in NAME_STEMS
                  if any(w.startswith(stem) for w in words))


def classify(a, b, score):
    reasons = []
    if not a or not b:
        if a or b:
            reasons.append("Одна модель не распознала речь в этом окне")
    elif score < 0.48:
        reasons.append("Сильное расхождение формулировок")
    elif score < 0.66:
        reasons.append("Заметное расхождение формулировок")
    names_a, names_b = identities(a), identities(b)
    if names_a != names_b:
        reasons.append("Разные имена персонажей или названия")
    if abs(a.count("не") - b.count("не")) >= 2:
        reasons.append("Различается количество отрицаний")
    if set(w for w in a if w.isdecimal()) != set(w for w in b if w.isdecimal()):
        reasons.append("Различаются числовые значения")
    priority = ("высокий" if score < 0.48 or
                any("не распознала" in reason for reason in reasons)
                else "средний" if reasons else "низкий")
    return reasons, priority


def read_sources(giga_path, whisper_path):
    g = json.loads(giga_path.read_text(encoding="utf-8"))
    w = json.loads(whisper_path.read_text(encoding="utf-8"))
    ga = g.get("heads", {}).get("e2e") or g.get("heads", {}).get("raw")
    wh = w.get("transcript")
    if not ga or not wh:
        raise ValueError("GigaAM or Whisper transcript has no speech segments")
    duration = float(g["duration_seconds"])
    if abs(duration - float(w["source_duration_seconds"])) > 3:
        raise ValueError("Input durations differ: incorrect source alignment")
    for data, tag in ((ga, "GigaAM"), (wh, "Whisper")):
        for s in data:
            if float(s["end"]) < float(s["start"]) or float(s["end"]) > duration+2:
                raise ValueError(f"{tag} returned invalid segment timestamps")
    return g, w, ga, wh, duration


def produce(label, ledger_entry, giga_path, whisper_path, out):
    g, w, ga, wh, duration = read_sources(giga_path, whisper_path)
    if g["label"] != label or w["label"] != label:
        raise ValueError(f"Labels disagree for {label}")
    ga_words = list(mapped_words(ga))
    wh_words = list(mapped_words(wh))
    windows = []
    n = int((duration + WINDOW - 0.001) // WINDOW)
    for i in range(n):
        start = round(i*WINDOW, 3)
        end = round(min(duration, (i+1)*WINDOW), 3)
        gwords = [word for time, word in ga_words if start <= time < end]
        wwords = [word for time, word in wh_words if start <= time < end]
        score = agreement(gwords, wwords)
        reasons, priority = classify(gwords, wwords, score)
        windows.append({
            "start_seconds": start, "end_seconds": end,
            "recording_nominal_start_seconds": round(ledger_entry["offset_seconds"]+start, 3),
            "recording_nominal_end_seconds": round(ledger_entry["offset_seconds"]+end, 3),
            "agreement_score": score, "priority": priority, "reasons": reasons,
            "gigaam_word_count": len(gwords), "whisper_word_count": len(wwords),
            "gigaam_excerpt": snippets(ga, start, end),
            "whisper_excerpt": snippets(wh, start, end),
        })

    flags = [item for item in windows if item["priority"] != "низкий"]
    result = {
        "label": label,
        "recording": ledger_entry["recording"],
        "part_number": ledger_entry["part_number"],
        "drive_id": ledger_entry["drive_id"],
        "sha256": ledger_entry["sha256"],
        "duration_seconds": duration,
        "gigaam_model": g["model"], "whisper_model": w["model"],
        "gigaam_recognition_seconds": g["recognition_seconds"],
        "whisper_recognition_seconds": w["elapsed_seconds"],
        "window_seconds": WINDOW,
        "word_timestamps_are_estimated": True,
        "comparison_is_not_quality_ground_truth": True,
        "speaker_diarization": False,
        "window_count": len(windows),
        "flagged_windows": len(flags),
        "windows": windows,
    }
    out.mkdir(parents=True, exist_ok=True)
    (out/f"{label}.review.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    md = [
        f"# {label} · сверка GigaAM-v4 и Whisper turbo",
        "",
        f"**Запись:** {ledger_entry['recording']}; часть {ledger_entry['part_number']:02}. "
        f"Длительность: {duration:.1f} с.",
        f"**Источник MP3:** {ledger_entry['drive_url']}",
        f"**Контрольная сумма SHA-256:** {ledger_entry['sha256']}",
        f"**Окон с расхождениями:** {len(flags)} из {len(windows)}.",
        "",
        "**Внимание:** это несовпадения двух автоматических распознавателей, "
        "а не доказанные ошибки. Позиции слов приблизительные, "
        "дикторы не определены. Полные исходные тексты и JSON "
        "обеих моделей хранятся отдельно без редактирования.",
        "",
    ]
    if not flags:
        md.append("Расхождений по настроенным правилам не обнаружено. "
                  "Это не гарантирует отсутствие общих ошибок ASR.")
    for window in flags:
        reasons = "; ".join(window["reasons"]) or "расхождение"
        md.extend([
            f"## {window['start_seconds']:06.1f}–{window['end_seconds']:06.1f} с "
            f"({window['priority']}, согласие {window['agreement_score']:.2f})",
            "",
            f"**Причины:** {reasons}.",
            "", "**GigaAM:**", "", window["gigaam_excerpt"] or "*(нет речи)*",
            "", "**Whisper:**", "", window["whisper_excerpt"] or "*(нет речи)*",
            "",
        ])
    (out/f"{label}.review.md").write_text("\n".join(md).rstrip()+"\n", encoding="utf-8")
    return len(flags), len(windows)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--ledger", required=True, type=Path)
    p.add_argument("--giga-dir", required=True, type=Path)
    p.add_argument("--whisper-dir", required=True, type=Path)
    p.add_argument("--output-dir", required=True, type=Path)
    args = p.parse_args()
    ledger = json.loads(args.ledger.read_text(encoding="utf-8"))["items"]
    for entry in ledger:
        label = entry["label"]
        gp = args.giga_dir / f"{label} — GigaAM-v4-longform.json"
        wp = args.whisper_dir / f"{label}.whisper-turbo.json"
        try:
            flagged, total = produce(label, entry, gp, wp, args.output_dir)
            print(f"REVIEW {label}: {flagged}/{total} windows flagged", flush=True)
        except Exception as exc:
            args.output_dir.mkdir(parents=True,exist_ok=True)
            (args.output_dir/f"{label}.review-error.json").write_text(json.dumps({"label":label,"error":str(exc)},ensure_ascii=False),encoding="utf-8")
            print(f"REVIEW ERROR {label}: {exc}",flush=True)


if __name__ == "__main__":
    main()
