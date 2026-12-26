"""Bounded local, scope-separated transcript reuse for verified source bytes.

Only timestamped text is stored, no video, audio, OAuth token or renderer key.
The cache is expendable; stale, corrupt or incompatible entries are misses.
"""
from __future__ import annotations
import hashlib,json,math,os,re,tempfile,time
from pathlib import Path

CACHE_VERSION='whisper-word-cues-v1'
ENTRY_LIMIT=8*1024*1024

def _json(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'),sort_keys=True,allow_nan=False).encode('utf-8')
def _sha(x):return hashlib.sha256(x).hexdigest()

def model_signature(model_path):
    try:
        root=Path(model_path).resolve()
        files=tuple(sorted((str(p.relative_to(root)),p.stat().st_size,p.stat().st_mtime_ns) for p in root.rglob('*') if p.is_file()))
        return _sha(_json(files)) if files else None
    except (OSError,ValueError):return None

def _cue(row):
    if not isinstance(row,list) or len(row)!=3:return None
    a,b,t=row
    if isinstance(a,bool) or isinstance(b,bool) or not isinstance(a,(int,float)) or not isinstance(b,(int,float)):return None
    if not math.isfinite(a) or not math.isfinite(b) or not 0<=a<b<=86400:return None
    if not isinstance(t,str) or not t.strip() or len(t)>5000:return None
    return float(a),float(b),t

def _decode(payload):
    from clipper import TimedCues
    cues=payload.get('cues');groups=payload.get('groups')
    if not isinstance(cues,list) or not isinstance(groups,list) or not 0<len(cues)<=15000 or len(groups)>len(cues):raise ValueError('bad cue inventory')
    rows=[_cue(x) for x in cues]
    if any(x is None for x in rows) or rows!=sorted(rows,key=lambda c:(c[0],c[1])):raise ValueError('invalid cue or cue ordering')
    result=TimedCues();result.extend(rows)
    valid=set((a,b,t) for a,b,t in rows)
    for group in groups:
        if not isinstance(group,list) or not 0<len(group)<=100:raise ValueError('invalid word group')
        parsed=[_cue(x) for x in group]
        if any(x is None for x in parsed) or parsed!=sorted(parsed,key=lambda c:(c[0],c[1])):raise ValueError('invalid word timing')
        if (parsed[0][0],max(x[1] for x in parsed),''.join(x[2] for x in parsed).strip()) not in valid:raise ValueError('word group does not match cue')
        result.groups.append(parsed)
    if result.groups!=sorted(result.groups,key=lambda g:g[0][0]):raise ValueError('invalid group order')
    gaps=payload.get('audio_gaps',[])
    if not isinstance(gaps,list) or len(gaps)>15000:raise ValueError('invalid acoustic gap list')
    for pair in gaps:
        if not isinstance(pair,list) or len(pair)!=2 or not all(isinstance(v,(float,int)) and not isinstance(v,bool) and math.isfinite(v) for v in pair):raise ValueError('invalid acoustic gap')
        a,b=pair
        if not 0<=a<b<=86400 or b-a>3.6001:raise ValueError('invalid acoustic gap timing')
        result.audio_gaps.append((float(a),float(b)))
    if result.audio_gaps!=sorted(result.audio_gaps):raise ValueError('invalid acoustic gap order')
    return result

class TranscriptStore:
    def __init__(self,root,scope,ttl=3*86400,max_entries=12,max_bytes=24*1024*1024,clock=time.time):
        if not re.fullmatch(r'[a-f0-9]{64}',scope):raise ValueError('Invalid cache scope.')
        self.root=Path(root);self.folder=self.root/scope;self.ttl=ttl;self.max_entries=max_entries;self.max_bytes=max_bytes;self.clock=clock
    def _ready(self):
        for p in (self.root,self.folder):
            if p.is_symlink():return False
            p.mkdir(mode=0o700,parents=True,exist_ok=True)
            if not p.is_dir() or p.is_symlink():return False
        return True
    def _key(self,source_hash,model_path):
        if not isinstance(source_hash,str) or not re.fullmatch(r'[a-f0-9]{64}',source_hash):return None
        sig=model_signature(model_path)
        if not sig:return None
        return _sha(_json([CACHE_VERSION,source_hash,sig]))
    def _remove(self,p):
        try:p.unlink(missing_ok=True)
        except OSError:pass
    def _prune(self):
        entries=[];now=self.clock()
        for p in self.folder.glob('*.json'):
            if p.is_symlink() or not re.fullmatch(r'[a-f0-9]{64}\.json',p.name):continue
            try:
                s=p.stat()
                if s.st_size>ENTRY_LIMIT or now-s.st_mtime>self.ttl or s.st_mtime>now+60:self._remove(p);continue
                entries.append((s.st_mtime,s.st_size,p))
            except OSError:continue
        entries.sort()
        total=sum(s for _,s,_ in entries)
        while entries and (len(entries)>self.max_entries or total>self.max_bytes):
            _,size,p=entries.pop(0);self._remove(p);total-=size
    def get(self,source_hash,model_path):
        try:
            key=self._key(source_hash,model_path)
            if not key or not self._ready():return None
            p=self.folder/(key+'.json');self._prune()
            if p.is_symlink() or not p.is_file() or p.stat().st_size>ENTRY_LIMIT:return None
            with p.open('rb') as f:raw=f.read(ENTRY_LIMIT+1)
            if len(raw)>ENTRY_LIMIT:raise ValueError('cache entry too large')
            box=json.loads(raw);payload=box['payload']
            if payload.get('key')!=key or box.get('sha256')!=_sha(_json(payload)):raise ValueError('cache integrity')
            created=payload.get('created')
            if not isinstance(created,(int,float)) or not math.isfinite(created) or not 0<=self.clock()-created<=self.ttl:raise ValueError('cache expired')
            return _decode(payload)
        except (OSError,ValueError,TypeError,KeyError,AttributeError,OverflowError):
            if 'p' in locals() and not p.is_symlink():self._remove(p)
            return None
    def put(self,source_hash,model_path,cues):
        tmp=None
        try:
            key=self._key(source_hash,model_path)
            if not key or not cues or len(cues)>15000 or not self._ready():return False
            payload={'key':key,'created':self.clock(),'cues':list(cues),'groups':getattr(cues,'groups',[]),'audio_gaps':getattr(cues,'audio_gaps',[])}
            raw=_json({'payload':payload,'sha256':_sha(_json(payload))})
            if len(raw)>min(ENTRY_LIMIT,self.max_bytes):return False
            # Validate the serialized representation before caching.
            _decode(json.loads(raw)['payload'])
            with tempfile.NamedTemporaryFile(prefix='.pending-',dir=self.folder,delete=False) as f:
                tmp=Path(f.name);f.write(raw)
            os.replace(tmp,self.folder/(key+'.json'));tmp=None
            self._prune()
            return True
        except (OSError,ValueError,TypeError,KeyError,AttributeError,OverflowError):return False
        finally:
            if tmp:self._remove(tmp)
