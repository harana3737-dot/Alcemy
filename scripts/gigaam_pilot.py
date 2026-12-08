#!/usr/bin/env python3
"""One-off benchmark for GigaAM v4 on a known campaign recording."""
from pathlib import Path
import subprocess
import json
import os
import time

root = Path(__file__).resolve().parent.parent
source = root / "Источники" / "Тесты GigaAM" / "С18 R2 part_00.mp3"
output = root / "Источники" / "Тесты GigaAM" / "С18 R2 part_00 — GigaAM-v4.md"
workdir = Path(os.environ.get("RUNNER_TEMP", "/tmp")) / "alcemy-gigaam"
workdir.mkdir(parents=True, exist_ok=True)

import gigaam
import torch

# A short pilot keeps CPU-only runners practical; 15-second windows avoid requiring VAD weights.
torch.set_num_threads(2)
print("Loading GigaAM v4 RNN-T...", flush=True)
model = gigaam.load_model("v4_rnnt")
model.eval()
print("Model ready", flush=True)

lines = [
    "# Проба GigaAM-v4 — С18, запись R2, part_00",
    "",
    "Источник: С18 R2 part_00.mp3 (оригинал с Google Drive).",
    "Тест: первые 120 секунд, 8 последовательных фрагментов по 15 секунд.",
    "Распознавание автоматическое, говорящие НЕ установлены, слова не проверены на слух.",
    "Таймкоды относительно начала part_00, не всей сессии.",
    "",
    "## Распознавание",
    "",
]
for index in range(8):
    t0, t1 = index * 15, (index + 1) * 15
    segment = workdir / f"clip_{index:02d}.wav"
    subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-ss", str(t0),
         "-t", "15", "-i", str(source), "-ar", "16000", "-ac", "1", str(segment)],
        check=True,
    )
    began = time.monotonic()
    result = model.transcribe(str(segment))
    e2e = result["e2e"].text
    raw = result["raw"].text
    print(f"Finished [{t0:03d}-{t1:03d}] in {time.monotonic()-began:.1f}s: {e2e[:150]}", flush=True)
    lines.extend([f"### {t0//60:02}:{t0%60:02}–{t1//60:02}:{t1%60:02}", "",
                  "**С пунктуацией:** " + e2e, "", "**Без форматирования:** " + raw, ""])
output.write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"Wrote {output} ({output.stat().st_size} bytes)", flush=True)
