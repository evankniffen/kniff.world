"""Bounded renderer-session cache for already-authorized imported sources.

No credentials or persistent account data are stored. Only exact canonical
URL entries successfully acquired during this renderer runtime are eligible,
and every reuse validates the cached bytes. A normal shutdown removes the
private temp directory; abrupt termination can leave OS temp files.
"""
from __future__ import annotations
import hashlib, os, shutil, tempfile, time
from collections import OrderedDict
from pathlib import Path

class SessionSourceCache:
    def __init__(self, max_bytes=1024**3, max_items=2, ttl=1800, clock=time.monotonic):
        self.max_bytes=max_bytes;self.max_items=max_items;self.ttl=ttl;self.clock=clock
        self._temp=None;self.entries=OrderedDict()
    def close(self):
        if self._temp:
            self._temp.cleanup();self._temp=None
        self.entries.clear()
    def _drop(self,key):
        entry=self.entries.pop(key,None)
        if entry:
            try:entry[0].unlink(missing_ok=True)
            except OSError:pass
    def _sweep(self):
        now=self.clock()
        for key,entry in list(self.entries.items()):
            if now-entry[3]>self.ttl or not entry[0].is_file():self._drop(key)
    @staticmethod
    def _sha(path,checkpoint):
        h=hashlib.sha256()
        with path.open('rb') as f:
            while b:=f.read(4*1024*1024):h.update(b);checkpoint()
        return h.hexdigest()
    @staticmethod
    def _clone(src,dest):
        try:os.link(src,dest)
        except OSError:shutil.copyfile(src,dest)
    def retrieve(self,url,folder,checkpoint,fetch):
        folder=Path(folder);self._sweep()
        entry=self.entries.get(url)
        if entry:
            path,title,digest,_,size=entry
            checkpoint('Checking cached authorized source',3)
            try:
                if path.is_symlink() or path.stat().st_size!=size or self._sha(path,checkpoint)!=digest:raise OSError('Cache changed.')
                target=folder/('source'+path.suffix)
                self._clone(path,target)
            except OSError:
                self._drop(url)
                if 'target' in locals():target.unlink(missing_ok=True)
            else:
                self.entries.move_to_end(url)
                checkpoint('Reusing verified source from this renderer session',4)
                return target,title
        path,title=fetch(url,folder,checkpoint)
        path=Path(path)
        try:
            size=path.stat().st_size
            if path.is_symlink() or not 0<size<=self.max_bytes:return path,title
            self._sweep()
            while self.entries and (len(self.entries)>=self.max_items or sum(x[4] for x in self.entries.values())+size>self.max_bytes):
                self._drop(next(iter(self.entries)))
            if self._temp is None:self._temp=tempfile.TemporaryDirectory(prefix='slop-source-session-')
            dest=Path(self._temp.name)/(hashlib.sha256(url.encode()).hexdigest()+path.suffix)
            digest=self._sha(path,checkpoint)
            self._clone(path,dest)
            self.entries[url]=(dest,title,digest,self.clock(),size)
        except OSError:
            if 'dest' in locals():dest.unlink(missing_ok=True)
        return path,title
