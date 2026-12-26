"""Exact source reuse, byte integrity, isolation, expiration and bounded cache."""
import pathlib,sys,tempfile
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
from source_cache import SessionSourceCache
now=[0];calls=[]
def fetch(url,folder,check):
    calls.append(url);f=folder/'source.mp4';f.write_bytes(url.encode());return f,url
with tempfile.TemporaryDirectory() as tmp:
    root=pathlib.Path(tmp);n=[0]
    def run(cache,url):
        n[0]+=1;d=root/str(n[0]);d.mkdir();return cache.retrieve(url,d,lambda *_:None,fetch)[0]
    cache=SessionSourceCache(max_bytes=20,max_items=2,ttl=10,clock=lambda:now[0])
    assert run(cache,'first').read_bytes()==b'first'
    second=run(cache,'first');assert second.read_bytes()==b'first' and calls==['first']
    second.write_bytes(b'wrong')
    # Corrupt cached bytes explicitly (also covers copy fallback).
    cache.entries['first'][0].write_bytes(b'wrong')
    assert run(cache,'first').read_bytes()==b'first' and calls==['first','first']
    other=SessionSourceCache();assert run(other,'first').read_bytes()==b'first' and len(calls)==3
    now[0]+=11;run(cache,'first');assert len(calls)==4
    run(cache,'second');run(cache,'third');assert list(cache.entries)==['second','third']
    run(cache,'x'*30);assert len(cache.entries)==2 and 'x'*30 not in cache.entries
    path=cache.entries['second'][0];cache.close();other.close();assert not path.exists()
print('SOURCE CACHE PASS: reuse, hash validation, separate instance, TTL, byte/item caps, cleanup.')
