"""Disk transcript cache: reuse after process restart, no ASR rerun, strict data and scope."""
import json,pathlib,sys,tempfile,time,hashlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
from clipper import TimedCues
from transcript_store import TranscriptStore
with tempfile.TemporaryDirectory() as d:
    root=pathlib.Path(d);model=root/'model';model.mkdir();(model/'weights.bin').write_bytes(b'fixture')
    scope='a'*64;source='1'*64;other='2'*64;now=[time.time()]
    c=TimedCues();c.append_spans([(0.2,1.,'First'),(1.,1.9,' sentence.')]);c.append((3.,4.,'Coarse cue.'));c.sort(key=lambda v:(v[0],v[1]));c.audio_gaps=[(1.9,3.)]
    store=TranscriptStore(root/'cache',scope,clock=lambda:now[0])
    assert store.get(source,model) is None
    assert store.put(source,model,c)
    restarted=TranscriptStore(root/'cache',scope,clock=lambda:now[0])
    out=restarted.get(source,model);assert list(out)==list(c) and out.groups==c.groups and out.audio_gaps==c.audio_gaps
    assert TranscriptStore(root/'cache','b'*64).get(source,model) is None
    assert restarted.get(other,model) is None
    p=next(store.folder.glob('*.json'));bad=json.loads(p.read_text());bad['payload']['cues'][0][2]='corrupted';p.write_text(json.dumps(bad))
    assert restarted.get(source,model) is None and not p.exists()
    assert store.put(source,model,c);(model/'weights.bin').write_bytes(b'new model')
    assert restarted.get(source,model) is None
    assert store.put(source,model,c);now[0]+=3*86400+1
    assert restarted.get(source,model) is None
    now[0]=time.time()
    cap=TranscriptStore(root/'cache','c'*64,max_entries=1,clock=lambda:now[0])
    assert cap.put(source,model,c) and cap.put(other,model,c)
    assert cap.get(other,model) is not None and cap.get(source,model) is None
    bad=TimedCues();bad.append((0.,1.,'valid'));bad.groups=[[(0.,1.,'not matching')]]
    assert not store.put(source,model,bad)
    assert not store.put('not a hash',model,c)
    # Large synthetic transcript latency. This is cache load latency only;
    # the speech model itself is not simulated or timed here.
    many=TimedCues()
    for i in range(10000):
        t=i*1.5;many.append_spans([(t,t+.6,'A grounded'),(t+.6,t+1.3,' sentence.')])
    large=TranscriptStore(root/'cache','d'*64)
    assert large.put(source,model,many)
    start=time.perf_counter();reloaded=TranscriptStore(root/'cache','d'*64).get(source,model);elapsed=time.perf_counter()-start
    assert reloaded is not None and len(reloaded)==10000 and reloaded.groups==many.groups
    print(f'TRANSCRIPT STORE PASS: source/model/key-scope isolation, exact words, age/caps, tamper rejection; 10,000 cue groups reload {elapsed:.3f}s, no ASR invocation.')
