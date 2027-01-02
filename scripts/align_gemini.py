from pathlib import Path
import json,re,collections,hashlib
D=next(Path('gem/Источники').glob('Сессии 21–22*Gemini'))
files=[D/x[66:] for x in (D/'SHA256SUMS').read_text().splitlines()]
files[0],files[1]=files[1],files[0]
def words(t):
    return re.findall('[а-яa-z0-9]+',t.lower().replace('ё','е'))
index=collections.defaultdict(list)
for i,p in enumerate(files,1):
    if i in (5,9,10): continue
    b=p.read_bytes()
    if i in (14,15,18,19,21):
        prev=files[i-2].read_bytes()
        assert b.startswith(prev)
        b=b[len(prev):]
    w=words(re.sub(r'\*\*[^*]+?\*\*',' ',b.decode()))
    print('WORDS',i,len(w))
    for j in range(len(w)-3):
        index[tuple(w[j:j+4])].append((i,j))
byname={p.name:p for d in ['dual','pk'] for p in Path(d).rglob('*.json')}
def read(n):
    return json.loads(byname[n].read_text())
print('COVER',read('coverage.json')['summary'])
rows=[]
for r in json.load(open('data/asr_s21_s22/queue.json')):
    hits=collections.defaultdict(set)
    for item in r['items']:
        l=item['label']
        h=read(l+' — GigaAM-v4-longform.json')['heads']
        for k,segments in enumerate([h.get('e2e') or h['raw'],read(l+'.whisper-turbo.json')['transcript'],read(l+'.parakeet.json')['transcript']]):
            seq=[]
            for s in segments:
                w=words(s['text'])
                for j,v in enumerate(w):
                    t=item['offset_seconds']+s['start']+(s['end']-s['start'])*(j+.5)/len(w)
                    seq.append((v,round(t)))
            for j in range(len(seq)-3):
                key=tuple(x[0] for x in seq[j:j+4])
                a=index.get(key,[])
                if len(a)==1 or (len(a)==2 and {x[0] for x in a}=={6,9}):
                    for i,pos in a:
                        hits[i].add((seq[j][1],pos,k))
    for i,pts in sorted(hits.items()):
        if len(pts)<5: continue
        pts=sorted(pts)
        rows.append([r['prefix'],i,pts])
        print('MATCH',r['prefix'],i,len(pts),[sum(k==q for t,p,k in pts) for q in range(3)])
        for j in range(0,len(pts),180):
            print('DATA',r['prefix'],i,' '.join('%d,%d,%d'%x for x in pts[j:j+180]))
Path('alignment.json').write_text(json.dumps(rows))
for r in json.load(open('data/asr_s21_s22/queue.json')):
    marks={'S22_R2':[3600], 'S21_R1':[1797,3600,6910], 'S21_R2':[1800], 'S21_R3':[1800], 'S22_R3':[5400]}.get(r['prefix'],[])
    for item in r['items']:
        l=item['label']
        h=read(l+' — GigaAM-v4-longform.json')['heads']
        for k,segments in enumerate([h.get('e2e') or h['raw'],read(l+'.whisper-turbo.json')['transcript'],read(l+'.parakeet.json')['transcript']]):
            for s in segments:
                a,b=[round(item['offset_seconds']+s[x],1) for x in ['start','end']]
                for t in marks:
                    if b>t-4 and a<t+4:print('JOIN',r['prefix'],t,k,s['text'])
