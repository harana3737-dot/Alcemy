#!/usr/bin/env python3
"""Separate S07-S16 audio replay; original draft artifacts stay untouched.
All 367 source files are covered with overlapping 100-second WAV windows.
The previous run's SHA256 is required before decoding. All timing is clip-local
unless explicitly mapped by clips.json; no text is marked human-verified.
"""
import argparse
import collections
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import wave
import alcemy_batch_prepare as base

MANIFEST = Path("data/asr_s01_s16")
COUNTS = {7:35,8:29,9:59,11:42,12:36,13:43,14:41,15:32,16:50}
WINDOW, OVERLAP, SHARDS = 100, 8, 74

def load(p):
    return json.loads(Path(p).read_text(encoding="utf-8"))

def save(p, obj):
    base.write_json(Path(p), obj)

def select():
    selected = [x for x in base.read_manifest(MANIFEST) if x["probable_session"] in COUNTS]
    assert dict(collections.Counter(x["probable_session"] for x in selected)) == COUNTS
    assert len({x["label"] for x in selected}) == 367
    return selected

def build_index(old, output):
    ledgers = list(Path(old).rglob("sources.json"))
    prior = {}
    for f in ledgers:
        for x in load(f)["items"]:
            label = x["label"]
            if label in prior:
                raise ValueError("Duplicate prior ledger: "+label)
            prior[label] = x
    if len(prior) != 631:
        raise ValueError("Incomplete baseline source hashes")
    selected = []
    for x in select():
        p = prior[x["label"]]
        if p["drive_id"] != x["drive_id"] or p["size_bytes"] != x["expected_size"]:
            raise ValueError("Baseline source mismatch: "+x["label"])
        if len(p["sha256"]) != 64:
            raise ValueError("Invalid baseline SHA256")
        selected.append({**x, "sha256": p["sha256"], "prior_duration":p["duration_seconds"]})
    save(output, {"source_run":48477088310,"artifact":16391665752,"items":selected})
    print("Validated",len(selected),"sources; sessions:",COUNTS,flush=True)

def windows(duration):
    start = 0
    while start < duration:
        end = min(start + WINDOW, duration)
        yield start,end
        if end >= duration:
            break
        start += WINDOW - OVERLAP

def prepare(index, shard, root, result):
    index = load(index)
    items = index["items"]
    if len(items) != 367 or len({x["label"] for x in items}) != 367:
        raise ValueError("Invalid replay index")
    root = Path(root); result=Path(result)
    root.mkdir(parents=True,exist_ok=True); result.mkdir(parents=True,exist_ok=True)
    source_manifest = root/"sources-local.json"
    ledger = result/"sources.json"
    old_args = sys.argv[:]
    # Use the tested downloader, with SHA256 pinned to the original source bytes.
    base.read_manifest = lambda _: items
    sys.argv = ["prepare","--manifest",str(MANIFEST),"--temp-dir",str(root/"mp3"),
        "--local-manifest",str(source_manifest),"--ledger",str(ledger),
        "--shard-index",str(shard),"--shard-count",str(SHARDS)]
    try:
        base.main()
    finally:
        sys.argv = old_args
    expected = items[shard::SHARDS]
    got = {x["label"]:x for x in load(ledger)["items"]}
    clips=[]; inputs=[]
    wav_dir=root/"clips"; wav_dir.mkdir(exist_ok=True)
    for x in expected:
        label=x["label"]
        if label not in got:
            continue
        p=got[label]; src=root/"mp3"/(label+".mp3")
        if p["sha256"] != x["sha256"]:
            raise ValueError("Audio checksum mismatch: "+label)
        duration=base.duration_seconds(src)
        if abs(duration-x["prior_duration"]) > .25:
            raise ValueError("Source duration changed: "+label)
        for i,(a,b) in enumerate(windows(duration),1):
            clip=f"{label}-W{i:02d}"
            wav=wav_dir/(clip+".wav")
            subprocess.run(["ffmpeg","-nostdin","-loglevel","error","-y","-i",str(src),
                "-ss",str(a),"-t",str(b-a),"-vn","-ac","1","-ar","16000","-c:a","pcm_s16le",str(wav)],check=True)
            with wave.open(str(wav),"rb") as f:
                measured=f.getnframes()/f.getframerate()
            if abs(measured-(b-a)) > .25:
                raise ValueError("Clip duration mismatch: "+clip)
            clips.append({"clip":clip,"label":label,"session":x["probable_session"],
                "start_in_part":a,"end_in_part":b,"nominal_recording_offset":x["offset_seconds"],
                "decoded_duration":measured,"source_sha256":p["sha256"],"wav_sha256":base.sha256(wav)})
            inputs.append({"source":str(wav.resolve()),"label":clip})
    save(result/"clips.json",{"shard":shard,"expected_sources":[x["label"] for x in expected],"clips":clips})
    save(root/"clips-local.json",{"items":inputs})
    if len(got) != len(expected) or not inputs:
        raise RuntimeError("Incomplete source download; partial provenance preserved")
    print("Prepared",len(inputs),"overlapping clips from",len(got),"sources",flush=True)

def vosk_pass(manifest, model_dir, output):
    from vosk import Model, KaldiRecognizer, SetLogLevel
    SetLogLevel(-1)
    model=Model(str(model_dir)); output=Path(output); output.mkdir(parents=True,exist_ok=True)
    for item in load(manifest)["items"]:
        with wave.open(item["source"],"rb") as f:
            if (f.getframerate(),f.getnchannels(),f.getsampwidth())!=(16000,1,2):
                raise ValueError("Unexpected PCM format")
            rec=KaldiRecognizer(model,16000); rec.SetWords(True); segments=[]
            while (data:=f.readframes(4000)):
                if rec.AcceptWaveform(data):
                    segments.append(json.loads(rec.Result()))
            segments.append(json.loads(rec.FinalResult()))
        save(output/(item["label"]+".vosk.json"),{"label":item["label"],"model":"vosk-model-small-ru-0.22",
            "segments":segments,"human_audio_verified":False})
        print("VOSK",item["label"],flush=True)

def coverage(index, collected, output):
    items=load(index)["items"]; collected=Path(collected); output=Path(output); output.mkdir(parents=True,exist_ok=True)
    maps={}
    for p in collected.rglob("clips.json"):
        for c in load(p)["clips"]:
            if c["clip"] in maps: raise ValueError("Duplicate replay clip")
            maps[c["clip"]]=c
    files={p.name:p for p in collected.rglob("*.json") if p.is_file() and p.name not in ("clips.json","sources.json")}
    rows=[]; counts=collections.Counter()
    for x in items:
        clips=sorted((c for c in maps.values() if c["label"]==x["label"]),key=lambda c:c["start_in_part"])
        covered=bool(clips) and clips[0]["start_in_part"]==0 and clips[-1]["end_in_part"]>=x["prior_duration"]-.25 and all(a["end_in_part"]>=b["start_in_part"] for a,b in zip(clips,clips[1:]))
        covered=covered and all(c["source_sha256"]==x["sha256"] for c in clips)
        statuses=[]
        for c in clips:
            k=c["clip"]; state={}
            for name,suffix,key in (("gigaam"," — GigaAM-v4-longform.json","heads"),("whisper",".whisper-turbo.json","transcript"),("vosk",".vosk.json","segments")):
                p=files.get(k+suffix)
                status="missing"
                if p:
                    try:
                        d=load(p)
                        if d["label"]!=k: raise ValueError("Label mismatch")
                        v=d[key]
                        if name=="gigaam": v=v.get("e2e") or v.get("raw")
                        if name=="vosk": v=[s for s in v if s.get("text")]
                        if name=="whisper": v=[s for s in v if s.get("text","").strip()]
                        status="present" if v else "empty-review-required"
                    except Exception: status="invalid"
                state[name]=status; counts[name+":"+status]+=1
            statuses.append({**c,**state})
        rows.append({"label":x["label"],"session":x["probable_session"],"full_source_covered":covered,"clips":statuses})
    complete=sum(r["full_source_covered"] and all(c[m] in ("present","empty-review-required") for c in r["clips"] for m in ("gigaam","whisper","vosk")) for r in rows)
    summary={"expected_sources":len(items),"source_coverage":sum(r["full_source_covered"] for r in rows),
        "clips":len(maps),"all_three_outputs":complete,"model_status":dict(counts),
        "human_audio_verified":False,"old_asr_is_separate_existing_source":True}
    save(output/"coverage.json",{"summary":summary,"sources":rows})
    print(summary,flush=True)
    if complete!=len(items): return 1
    return 0

def main():
    p=argparse.ArgumentParser(description=__doc__); sub=p.add_subparsers(dest="mode",required=True)
    a=sub.add_parser("index"); a.add_argument("old"); a.add_argument("output")
    a=sub.add_parser("prepare"); a.add_argument("index"); a.add_argument("shard",type=int); a.add_argument("root"); a.add_argument("result")
    a=sub.add_parser("vosk"); a.add_argument("manifest"); a.add_argument("model_dir"); a.add_argument("output")
    a=sub.add_parser("coverage"); a.add_argument("index"); a.add_argument("collected"); a.add_argument("output")
    args=p.parse_args()
    if args.mode=="index": build_index(args.old,args.output)
    elif args.mode=="prepare": prepare(args.index,args.shard,args.root,args.result)
    elif args.mode=="vosk": vosk_pass(args.manifest,args.model_dir,args.output)
    else: return coverage(args.index,args.collected,args.output)
    return 0

if __name__=="__main__":
    raise SystemExit(main())
