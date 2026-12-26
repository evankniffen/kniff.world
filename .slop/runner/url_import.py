"""One public YouTube video at a time, only with owner-authorized original footage.
No cookies, private videos, live streams, playlists, DRM, proxy or login workarounds.
The source must not contain externally sourced protected music.
"""
from __future__ import annotations
import json, os, pathlib, re, shutil, subprocess, sys, time

MAX_BYTES=1024*1024*1024
MAX_SECONDS=3*60*60

def validate_url(url):
    if not isinstance(url,str) or not re.fullmatch(r'https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}',url):
        raise ValueError('Invalid canonical YouTube video URL.')
    return url

def allowed_metadata(info):
    if info.get('is_live') or info.get('live_status') in ('is_live','is_upcoming','post_live'):
        return 'Only completed videos or replays are supported.'
    if info.get('availability') not in (None,'public','unlisted'):
        return 'Private, restricted or login-required sources are not supported.'
    if not info.get('duration') or info['duration']>MAX_SECONDS:
        return 'Video duration must be available and no more than three hours.'
    if any(str(c).lower()=='music' for c in info.get('categories') or []) or any(info.get(k) for k in ('track','album','artist')):
        return 'Music sources are not supported; use original spoken or silent video footage.'
    return None

def cli(url,folder):
    # Import only in the worker process. No downloader configuration, cookies or plugins.
    validate_url(url);folder=pathlib.Path(folder).resolve()
    os.environ["YTDLP_NO_PLUGINS"]="1"
    from yt_dlp import YoutubeDL
    class Log:
        def debug(self,msg):pass
        def info(self,msg):pass
        def warning(self,msg):pass
        def error(self,msg):pass
    opts={'format':'bv*[height<=1080][vcodec^=avc1]+ba[ext=m4a]/b[height<=1080][ext=mp4]/bv*[height<=720]+ba/b[height<=720]',
          'merge_output_format':'mp4','outtmpl':str(folder/'source.%(ext)s'),'noplaylist':True,
          'max_filesize':MAX_BYTES,'socket_timeout':20,'retries':1,'fragment_retries':1,
          'ignoreerrors':False,'quiet':True,'no_warnings':True,'logger':Log(),
          'cachedir':False,'proxy':'','overwrites':False,'restrictfilenames':True,
          'allowed_extractors':['youtube'],'match_filter':lambda info,*,incomplete: None if incomplete else allowed_metadata(info)}
    # Use locally installed, supported JS runtime; no remotely downloaded components.
    if shutil.which('deno'):opts['js_runtimes']={'deno':{}}
    elif shutil.which('node'):opts['js_runtimes']={'node':{}}
    else:raise ValueError('Install a supported local Deno or Node.js runtime for YouTube imports.')
    # Media URLs are discovered by the YouTube extractor, never supplied by the dashboard.
    with YoutubeDL(opts) as ydl:
        info=ydl.extract_info(url,download=True)
        if not info or allowed_metadata(info):raise ValueError(allowed_metadata(info or {}) or 'Video unavailable.')
    sources=[p for p in folder.glob('source.*') if p.suffix in ('.mp4','.webm','.mkv') and p.is_file()]
    if len(sources)!=1 or sources[0].stat().st_size>MAX_BYTES:raise ValueError('Source unavailable or exceeded the 1 GB import limit.')
    (folder/'source_info.json').write_text(json.dumps({'file':sources[0].name,'title':str(info.get('title') or 'YouTube video')[:160]}),encoding='utf-8')

def retrieve(url,folder,checkpoint):
    validate_url(url);folder=pathlib.Path(folder)
    if not shutil.which('deno') and not shutil.which('node'):
        raise ValueError('YouTube imports need the local Deno or Node.js runtime. Restart with the updated launcher.')
    # Spawn only bundled code, fixed arguments and no inherited renderer secret.
    env=dict(os.environ);env.pop('SLOP_AGENT_KEY',None);env['YTDLP_NO_PLUGINS']='1'
    child=subprocess.Popen([sys.executable,str(pathlib.Path(__file__).resolve()),url,str(folder)],cwd=folder,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    started=time.monotonic()
    try:
        while child.poll() is None:
            checkpoint('Importing authorized video',1)
            if time.monotonic()-started>1800:raise ValueError('Video import timed out.')
            if sum(p.stat().st_size for p in folder.iterdir() if p.is_file())>2*MAX_BYTES:raise ValueError('Video import exceeded temporary storage limit.')
            time.sleep(1)
        if child.returncode!=0:
            err=folder/'source_error.txt'
            raise ValueError(err.read_text(encoding='utf-8')[:300] if err.is_file() else 'Source unavailable, restricted, or downloader needs an update. Try an authorized original file.')
        result=json.loads((folder/'source_info.json').read_text(encoding='utf-8'))
        name=result['file']
        if not re.fullmatch(r'source\.(mp4|webm|mkv)',name):raise ValueError('Unexpected imported file.')
        p=folder/name
        if not p.is_file() or p.is_symlink() or p.stat().st_size>MAX_BYTES or p.stat().st_size<12:raise ValueError('Invalid imported media.')
        return p,result['title']
    finally:
        if child.poll() is None:
            child.terminate()
            try:child.wait(timeout=5)
            except subprocess.TimeoutExpired:child.kill();child.wait()

if __name__=='__main__':
    try:cli(sys.argv[1],sys.argv[2])
    except Exception as e:
        # Fixed messages only; remote URLs, cookies and local paths never enter dashboard errors.
        msg=str(e) if isinstance(e,ValueError) else 'YouTube source could not be imported. Check public availability, size, downloader and local JS runtime; no access restrictions were bypassed.'
        pathlib.Path(sys.argv[2],'source_error.txt').write_text(msg[:300],encoding='utf-8')
        sys.exit(1)
