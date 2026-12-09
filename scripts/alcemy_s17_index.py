#!/usr/bin/env python3
"""Validate complete S17 dual-ASR coverage and build navigation indexes.

No transcript reconstruction is performed here. Missing or empty parts fail
validation instead of being silently omitted from a 'complete' archive.
"""
import argparse
import json
from pathlib import Path


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--manifest", required=True, type=Path)
    p.add_argument("--result-dir", required=True, type=Path)
    args = p.parse_args()
    expected = read_json(args.manifest)["items"]
    root = args.result_dir
    by_label = {}
    for ledger_path in sorted((root / "sources").glob("shard_*.json")):
        for src in read_json(ledger_path)["items"]:
            label = src["label"]
            if label in by_label:
                raise ValueError(f"Duplicate source in shard ledgers: {label}")
            by_label[label] = src

    expected_labels = {item["label"] for item in expected}
    if set(by_label) != expected_labels:
        missing = sorted(expected_labels-set(by_label))
        extra = sorted(set(by_label)-expected_labels)
        raise ValueError(f"Source coverage mismatch; missing={missing}, extra={extra}")

    rows = []
    index_json = {"session": 17, "complete": False, "total_parts": len(expected),
                  "recordings": {}, "parts": []}
    for item in expected:
        label = item["label"]
        src = by_label[label]
        if src["drive_id"] != item["drive_id"] or src["size_bytes"] != item["expected_size"]:
            raise ValueError(f"Source mismatch: {label}")
        if item.get("sha256") and src["sha256"] != item["sha256"]:
            raise ValueError(f"Source SHA-256 mismatch: {label}")

        gp = root/"gigaam"/f"{label} — GigaAM-v4-longform.json"
        wp = root/"whisper"/f"{label}.whisper-turbo.json"
        rp = root/"review"/f"{label}.review.json"
        md_g = root/"gigaam"/f"{label} — GigaAM-v4-longform.md"
        text_w = root/"whisper"/f"{label}.whisper-turbo.txt"
        md_r = root/"review"/f"{label}.review.md"
        paths = [gp, wp, rp, md_g, text_w, md_r]
        for path in paths:
            if not path.is_file() or path.stat().st_size == 0:
                raise FileNotFoundError(f"Missing or empty required ASR output: {path}")
        g = read_json(gp)
        w = read_json(wp)
        review = read_json(rp)
        if (g.get("label") != label or w.get("label") != label or
                review.get("label") != label):
            raise ValueError(f"ASR output label mismatch: {label}")
        if (not (g.get("heads", {}).get("e2e") or g.get("heads", {}).get("raw"))
                or not w.get("transcript")):
            raise ValueError(f"ASR transcript empty: {label}")
        if review["sha256"] != src["sha256"]:
            raise ValueError(f"Review SHA-256 mismatch: {label}")
        duration = float(src["duration_seconds"])
        if abs(float(g["duration_seconds"])-duration) > 3:
            raise ValueError(f"GigaAM duration differs from MP3 duration: {label}")
        if abs(float(w["source_duration_seconds"])-duration) > 3:
            raise ValueError(f"Whisper duration differs from MP3 duration: {label}")
        if review["window_count"] < 1:
            raise ValueError(f"Review windows missing: {label}")

        last_g = max(float(s["end"]) for s in
                     (g.get("heads", {}).get("e2e") or g["heads"]["raw"]))
        last_w = max(float(s["end"]) for s in w["transcript"])
        warnings = []
        if last_g < duration-30:
            warnings.append(f"GigaAM ends {duration-last_g:.1f}s before file end")
        if last_w < duration-30:
            warnings.append(f"Whisper ends {duration-last_w:.1f}s before file end")
        row = {
            "label": label, "recording": item["recording"],
            "part_number": item["part_number"],
            "session_offset_seconds": item["offset_seconds"],
            "duration_seconds": duration, "sha256": src["sha256"],
            "gigaam_seconds": g["recognition_seconds"],
            "whisper_seconds": w["elapsed_seconds"],
            "review_flags": review["flagged_windows"],
            "total_review_windows": review["window_count"],
            "warnings": warnings,
        }
        rows.append(row)
        index_json["parts"].append(row)
        recording = index_json["recordings"].setdefault(
            item["recording"], {"count": 0, "recording_duration_seconds": 0,
                                "flagged_windows": 0})
        recording["count"] += 1
        recording["recording_duration_seconds"] += duration
        recording["flagged_windows"] += review["flagged_windows"]

    if len(rows) != 38 or index_json["recordings"]["R1"]["count"] != 15 or \
            index_json["recordings"]["R2"]["count"] != 23:
        raise ValueError("Not all 38 S17 parts passed completeness checks")
    index_json["complete"] = True
    lines = [
        "# Сессия 17 — полное двухмодельное распознавание (R1 и R2)",
        "",
        "**Статус:** все 38 исходных MP3 скачаны и проверены по размеру; "
        "для каждого сохранены отдельные машинные тексты GigaAM-v4 и "
        "Whisper turbo, JSON с таймкодами и список участков для перепроверки.",
        "",
        "**Это не выверенная стенограмма.** Имена, говорящие и сюжетные события "
        "не подтверждены по звуку. Совпадение моделей не доказывает правильности.",
        "Выполнена только автоматическая проверка полноты файлов и "
        "согласованности форматов. Краткие цитаты в файлах проверки обрезаны "
        "для удобства, **полные ответы моделей сохранены отдельно**.",
        "",
        "**Аудио:** остаётся на Google Drive. В репозиторий MP3 не загружены.",
        "",
        f"**Проверено частей:** {len(rows)} (R1: 15; R2: 23).",
        "",
        "| Часть | Время от начала записи | Полный GigaAM | Полный Whisper | Расхождения |",
        "|---|---|---|---|---|",
    ]
    for row in rows:
        label = row["label"]
        offset = row["session_offset_seconds"]
        h, mm = divmod(offset//60, 60)
        tag = f"{h:02}:{mm:02}:{offset%60:02}"
        lines.append(
            f"| {label} | {tag} | "
            f"[MD](<gigaam/{label} — GigaAM-v4-longform.md>) | "
            f"[TXT](<whisper/{label}.whisper-turbo.txt>) | "
            f"[{row['review_flags']} / {row['total_review_windows']}]"
            f"(<review/{label}.review.md>) |")
    notes = [(r["label"], w) for r in rows for w in r["warnings"]]
    if notes:
        lines.extend(["", "## Предупреждения о возможных пропусках в конце", ""])
        for label, issue in notes:
            lines.append(f"- {label}: {issue}")
    lines.extend([
        "",
        "## Принципы проверки",
        "",
        "- Окна по 30 секунд: тексты обеих моделей сравниваются по словам, "
        "отрицаниям, числам и именам. Привязка отдельных слов к секундам приблизительная.",
        "- Высокий или средний приоритет — **место для прослушивания**, "
        "а не подтверждённая ошибка.",
        "- Полные оригинальные e2e/raw JSON GigaAM и оригинальные "
        "TXT/JSON Whisper хранятся без сокращений или языковой редакции.",
        "- Ни один текст не помечен как прошедший ручную проверку.",
        "",
    ])
    (root/"INDEX.md").write_text("\n".join(lines), encoding="utf-8")
    (root/"INDEX.json").write_text(
        json.dumps(index_json, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    print(f"VERIFIED COMPLETE S17: {len(rows)} parts; "
          f"{sum(r['review_flags'] for r in rows)} flagged review windows", flush=True)


if __name__ == "__main__":
    main()
