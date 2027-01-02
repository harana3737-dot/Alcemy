"""Parakeet v3, with part-relative timestamps. Split at quiet points."""
import json
from pathlib import Path
import numpy as np
from alcemy_batch_whisper import decode


def slices(audio, sr=16000):
    a = 0
    while len(audio)-a > 30*sr:
        start = a+23*sr
        frames = audio[start:a+30*sr].reshape(-1, sr//10)
        b = start+int(np.argmin(np.mean(frames**2, axis=1)))*(sr//10)+sr//20
        yield a,b
        a = b
    yield a,len(audio)


def main():
    import sherpa_onnx
    def model(name):
        return str(next(Path('model').rglob(name+'*.onnx')))
    recognizer = sherpa_onnx.OfflineRecognizer.from_transducer(
        encoder=model('encoder'), decoder=model('decoder'), joiner=model('joiner'),
        tokens=str(next(Path('model').rglob('tokens.txt'))), num_threads=4, model_type="nemo_transducer", feature_dim=128)
    out = Path('results/parakeet')
    out.mkdir(parents=True, exist_ok=True)
    for item in json.loads(Path('/tmp/local.json').read_text())['items']:
        audio = decode(item['source'])
        parts = []
        for a,b in slices(audio):
            stream = recognizer.create_stream()
            stream.accept_waveform(16000,audio[a:b])
            recognizer.decode_stream(stream)
            r = stream.result
            parts.append(dict(start=a/16000,end=b/16000,text=r.text,tokens=list(r.tokens),
                              timestamps=[round(float(t)+a/16000,3) for t in r.timestamps]))
        label = item['label']
        data = dict(label=label,model='parakeet-tdt-0.6b-v3-int8',transcript=parts)
        (out/(label+'.parakeet.json')).write_text(json.dumps(data,ensure_ascii=False))
        (out/(label+'.parakeet.txt')).write_text('\n'.join(p['text'] for p in parts))
        print(label,len(parts),sum(len(p['text']) for p in parts),flush=True)


if __name__ == '__main__':
    main()
