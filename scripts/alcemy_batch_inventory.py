#!/usr/bin/env python3
"""Archive verified model outputs, preserve missing/empty parts explicitly."""
import json
from pathlib import Path
import shutil
import sys
from collections import defaultdict
from alcemy_batch_prepare import read_manifest

expected=read_manifest(Path("data/asr_s01_s16"))
source=Path(sys.argv[1])
out=Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=True)
files=defaultdict(list)
for p in source.rglob("*"):
    if p.is_file():
        files[p.name].append(p)
rows=[]
for e in expected:
    l=e["label"]
    dest=out/("unassigned" if e["session"] is None else f"S{e['session']:02d}")/e["recording"]
    dest.mkdir(parents=True,exist_ok=True)
    row={k:e[k] for k in ("label","session","probable_session","recording","offset_seconds","limitations","source_name","source_manifest_id")}
    for name,suffix,key in [("gigaam"," — GigaAM-v4-longform.json","heads"),("whisper",".whisper-turbo.json","transcript"),("review",".review.json","windows")]:
        matches=files[l+suffix]
        status="missing"
        if len(matches)==1:
            try:
                d=json.loads(matches[0].read_text(encoding="utf-8"))
                if d.get("label")!=l: raise ValueError("label mismatch")
                value=d.get(key)
                if name=="gigaam": value=(value or {}).get("e2e") or (value or {}).get("raw")
                status="present" if value else "empty-review-required"
            except Exception:
                status="invalid"
        elif len(matches)>1:
            status="duplicate"
        row[name]=status
    for filename,matches in files.items():
        if filename.startswith(l+".") or filename.startswith(l+" — "):
            if len(matches)==1:
                shutil.copy2(matches[0],dest/filename)
    rows.append(row)
# Keep original provenance ledgers, one per unique shard, and dependency versions.
for p in source.rglob("sources.json"):
    d=out/"provenance"/p.parent.name
    d.mkdir(parents=True,exist_ok=True)
    for name in ("sources.json","environment.txt","gigaam-revision.txt"):
        f=p.parent/name
        if f.is_file():shutil.copy2(f,d/name)
stats={"expected":len(rows),"gigaam_nonempty":sum(r["gigaam"]=="present" for r in rows),"whisper_nonempty":sum(r["whisper"]=="present" for r in rows),"both_nonempty":sum(r["gigaam"]==r["whisper"]=="present" for r in rows),"review_present":sum(r["review"]=="present" for r in rows),"session10":"No recording, user confirmed","session2":"GM voice only; no reconstruction of missing player speech","all_models_have_output":all(r["gigaam"] in ("present","empty-review-required") and r["whisper"] in ("present","empty-review-required") for r in rows)}
(out/"coverage.json").write_text(json.dumps({"summary":stats,"parts":rows},ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
lines=["# С1–16 — машинные черновики GigaAM-v4 и Whisper turbo","","С10 отсутствует; С2 — только мастер. Ненумерованные записи U01–U10 не объединены с подтверждёнными сессиями.","Совпадение моделей не доказывает правильности; голоса не атрибутированы. Смещения номинальные от начала записи.","","| Часть | GigaAM | Whisper | Сверка |","|---|---|---|---|"]
for r in rows:
    p=("unassigned" if r["session"] is None else f"S{r['session']:02d}")+"/"+r["recording"]+"/"+r["label"]
    lines.append(f"| {r['label']} | [{r['gigaam']}](<{p} — GigaAM-v4-longform.json>) | [{r['whisper']}](<{p}.whisper-turbo.json>) | {r['review']} |" if r["gigaam"]=="present" and r["whisper"]=="present" else f"| {r['label']} | {r['gigaam']} | {r['whisper']} | {r['review']} |")
(out/"INDEX.md").write_text("\n".join(lines)+"\n",encoding="utf-8")
print(stats)
