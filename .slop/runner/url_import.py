"""One public YouTube video at a time, only with owner-authorized original footage.
No cookies, private videos, live streams, playlists, DRM, proxy or login workarounds.
The source must not contain externally sourced protected music.
"""
from __future__ import annotations
import json, math, os, pathlib, re, shutil, signal, subprocess, sys, time

MAX_BYTES=1024*1024*1024
MAX_SECONDS=3*60*60
class SourceError(ValueError):
    """Only fixed, renderer-safe messages may be relayed to the dashboard."""

def supported_runtime(env=None):
    env=os.environ if env is None else env
    for name,minimum,pattern in (('deno',(2,3,0),r'deno (\d+)\.(\d+)\.(\d+)'),('node',(22,0,0),r'v?(\d+)\.(\d+)\.(\d+)')):
        path=shutil.which(name,path=env.get('PATH'))
        if not path:continue
        try:
            result=subprocess.run([path,'--version'],env=env,capture_output=True,text=True,timeout=8)
            match=re.match(pattern,result.stdout.strip())
            if result.returncode==0 and match and tuple(map(int,match.groups()))>=minimum:
                return name,str(pathlib.Path(path).resolve())
        except (OSError,subprocess.TimeoutExpired):continue
    return None

def validate_url(url):
    if not isinstance(url,str) or not re.fullmatch(r'https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}',url):
        raise SourceError('Invalid canonical YouTube video URL.')
    return url

def allowed_metadata(info):
    if info.get('is_live') or info.get('live_status') in ('is_live','is_upcoming','post_live'):
        return 'Only completed videos or replays are supported.'
    if info.get('availability') not in (None,'public','unlisted'):
        return 'Private, restricted or login-required sources are not supported.'
    duration=info.get('duration')
    if not isinstance(duration,(int,float)) or isinstance(duration,bool) or not math.isfinite(duration) or not 0<duration<=MAX_SECONDS:
        return 'Video duration must be available and no more than three hours.'
    if any(str(c).lower()=='music' for c in info.get('categories') or []) or any(info.get(k) for k in ('track','album','artist')):
        return 'Music sources are not supported; use original spoken or silent video footage.'
    return None

def cli(url,folder):
    # Import only in the worker process. No downloader configuration, cookies or plugins.
    validate_url(url);folder=pathlib.Path(folder).resolve()
    os.environ["YTDLP_NO_PLUGINS"]="1"
    from yt_dlp import YoutubeDL
    notes=[];filtered=[]
    class Log:
        def debug(self,msg):pass
        def info(self,msg):pass
        def warning(self,msg):
            if len(notes)<20:notes.append(str(msg)[:1000])
        def error(self,msg):
            if len(notes)<20:notes.append(str(msg)[:1000])
    last=[0.]
    def progress(info):
        now=time.monotonic()
        if now-last[0]<2 and info.get('status')!='finished':return
        last[0]=now
        done=int(info.get('downloaded_bytes') or 0)
        total=int(info.get('total_bytes') or info.get('total_bytes_estimate') or 0)
        payload={'done':max(0,done),'total':max(0,total)}
        try:
            tmp=folder/'source_progress.tmp';tmp.write_text(json.dumps(payload),encoding='utf-8');tmp.replace(folder/'source_progress.json')
        except OSError:pass # Progress reporting must not interrupt media transfer.
    def filter_source(info,*,incomplete):
        if incomplete:return None
        reason=allowed_metadata(info)
        if reason:filtered.append(reason)
        return reason
    # Prefer a source resolution appropriate to vertical short-form. Known oversized
    # video renditions are excluded before acquisition; unknown sizes remain bounded.
    v='bv*[height<=720][filesize<=?850M][filesize_approx<=?850M]'
    a='ba[filesize<=?120M][filesize_approx<=?120M]'
    both='b[height<=720][filesize<=?950M][filesize_approx<=?950M]'
    opts={'format':v+'[vcodec^=avc1]+'+a+'[ext=m4a]/'+both+'[ext=mp4]/'+v+'+'+a+'/'+both,
          'merge_output_format':'mp4','outtmpl':str(folder/'source.%(ext)s'),'noplaylist':True,
          'max_filesize':MAX_BYTES,'socket_timeout':20,'retries':1,'fragment_retries':1,
          'ignoreerrors':False,'quiet':True,'no_warnings':True,'logger':Log(),
          'cachedir':False,'overwrites':False,'restrictfilenames':True,
          'progress_hooks':[progress],
          'allowed_extractors':['youtube'],'match_filter':filter_source,'remote_components':set()}
    # Use locally installed, supported JS runtime; no remotely downloaded components.
    runtime=supported_runtime()
    if not runtime:raise SourceError('YouTube import needs local Deno 2.3+ or Node.js 22+. Run the updated renderer launcher.')
    opts['js_runtimes']={runtime[0]:{'path':runtime[1]}}
    # Media URLs are discovered by the YouTube extractor, never supplied by the dashboard.
    try:
        with YoutubeDL(opts) as ydl:
            info=ydl.extract_info(url,download=True)
    except Exception as exc:
        if filtered:raise SourceError(filtered[-1]) from None
        msg=' '.join(notes+[str(exc)]).lower()
        if any(v in msg for v in ('sign in','login','private video','members-only','age-restricted','not available in your country','403','forbidden','bot')):
            raise SourceError('The provider rejected access or requires sign-in. No automatic access workaround is attempted.') from None
        if any(v in msg for v in ('requested format','no video formats','no formats','javascript runtime','js runtime','signature extraction')):
            raise SourceError('No eligible video rendition was available. Update the downloader and local JS runtime; if unavailable, use the authorized original.') from None
        if 'max-filesize' in msg or 'larger than' in msg:
            raise SourceError('The available source exceeds the 1 GB import limit.') from None
        raise SourceError('Video download or merge failed. Check FFmpeg and source availability; no restriction was bypassed.') from None
    if not info:raise SourceError(filtered[-1] if filtered else 'Source metadata unavailable or video was filtered.')
    reason=allowed_metadata(info)
    if reason:raise SourceError(reason)
    # Only exact final output names. Intermediate source.fNNN.mp4 files may coexist
    # after a successful merge and must not make a valid finished file look ambiguous.
    sources=[folder/('source'+ext) for ext in ('.mp4','.webm','.mkv')]
    sources=[p for p in sources if p.is_file() and not p.is_symlink()]
    if not sources:
        raise SourceError('No completed video was returned. Available rendition may exceed 1 GB or be unavailable.')
    if len(sources)!=1:raise SourceError('Downloader returned multiple final media files; source was not accepted.')
    if sources[0].stat().st_size>MAX_BYTES:raise SourceError('Completed source exceeds the 1 GB import limit.')
    if sources[0].stat().st_size<12:raise SourceError('Downloaded source is empty or incomplete.')
    (folder/'source_info.json').write_text(json.dumps({'file':sources[0].name,'title':str(info.get('title') or 'YouTube video')[:160]}),encoding='utf-8')

def retrieve(url,folder,checkpoint):
    validate_url(url);folder=pathlib.Path(folder)
    if not supported_runtime():
        raise SourceError('YouTube imports need the local Deno or Node.js runtime. Restart with the updated launcher.')
    # Spawn only bundled code, fixed arguments and no inherited renderer secret.
    env=dict(os.environ);env.pop('SLOP_AGENT_KEY',None);env['YTDLP_NO_PLUGINS']='1'
    # Isolate the bundled downloader and any FFmpeg children so cancel/timeouts
    # do not leave a stray process writing to a deleted scratch directory.
    group={'creationflags':subprocess.CREATE_NEW_PROCESS_GROUP} if os.name=='nt' else {'start_new_session':True}
    child=subprocess.Popen([sys.executable,str(pathlib.Path(__file__).resolve()),url,str(folder)],cwd=folder,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,**group)
    started=time.monotonic()
    try:
        while child.poll() is None:
            stage='Importing authorized video'
            try:
                p=json.loads((folder/'source_progress.json').read_text(encoding='utf-8'))
                if p['total']>0:stage+=' ('+str(min(100,round(100*p['done']/p['total'])))+'% of current stream)'
                elif p['done']>0:stage+=' ('+str(round(p['done']/1024**2))+' MB)'
            except (OSError,ValueError,KeyError,TypeError):pass
            checkpoint(stage,1)
            if time.monotonic()-started>1800:raise SourceError('Video import timed out.')
            occupied=0
            for p in folder.iterdir():
                try:
                    if p.is_file():occupied+=p.stat().st_size
                except FileNotFoundError:pass  # Downloader may rename temp parts mid-poll.
            if occupied>2*MAX_BYTES:raise SourceError('Video import exceeded temporary storage limit.')
            time.sleep(1)
        if child.returncode!=0:
            err=folder/'source_error.txt'
            raise SourceError(err.read_text(encoding='utf-8')[:300] if err.is_file() else 'Source unavailable, restricted, or downloader needs an update. Try an authorized original file.')
        result=json.loads((folder/'source_info.json').read_text(encoding='utf-8'))
        name=result['file']
        if not re.fullmatch(r'source\.(mp4|webm|mkv)',name):raise SourceError('Unexpected imported file.')
        p=folder/name
        if not p.is_file() or p.is_symlink() or p.stat().st_size>MAX_BYTES or p.stat().st_size<12:raise SourceError('Invalid imported media.')
        verify_source(p)
        return p,str(result['title'])[:160]
    finally:
        if child.poll() is None:stop_download(child)

def stop_download(child):
    try:
        if os.name=='nt':
            taskkill=pathlib.Path(os.environ.get('SystemRoot',r'C:\Windows'))/'System32'/'taskkill.exe'
            subprocess.run([str(taskkill),'/PID',str(child.pid),'/T','/F'],capture_output=True,timeout=8)
        else:
            os.killpg(child.pid,signal.SIGTERM)
    except (OSError,subprocess.TimeoutExpired):
        pass
    if child.poll() is None:
        try:child.terminate();child.wait(timeout=5)
        except subprocess.TimeoutExpired:
            if os.name!='nt':
                try:os.killpg(child.pid,signal.SIGKILL)
                except OSError:pass
            child.kill();child.wait()

def verify_source(path):
    # Provider metadata alone doesn't establish a usable, completed stream.
    try:
        result=subprocess.run(['ffprobe','-v','error','-show_entries','format=duration:stream=codec_type,width,height','-of','json',str(path)],capture_output=True,text=True,check=True,timeout=20)
        meta=json.loads(result.stdout)
        duration=float(meta['format']['duration'])
        video=next(s for s in meta['streams'] if s.get('codec_type')=='video')
        if not math.isfinite(duration) or not 0<duration<=MAX_SECONDS+1 or not 0<int(video['width'])<=8192 or not 0<int(video['height'])<=8192:
            raise ValueError('invalid duration or dimensions')
    except (OSError,subprocess.SubprocessError,ValueError,TypeError,KeyError,StopIteration):
        raise SourceError('Imported media is unreadable, incomplete, or outside the supported duration/dimensions. Use an authorized original file.') from None

if __name__=='__main__':
    try:cli(sys.argv[1],sys.argv[2])
    except Exception as e:
        # Fixed messages only; remote URLs, cookies and local paths never enter dashboard errors.
        msg=str(e) if isinstance(e,SourceError) else 'YouTube source could not be imported. Check public availability, size, downloader and local JS runtime; no access restrictions were bypassed.'
        pathlib.Path(sys.argv[2],'source_error.txt').write_text(msg[:300],encoding='utf-8')
        sys.exit(1)
