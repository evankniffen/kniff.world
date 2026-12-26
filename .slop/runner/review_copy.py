"""Create bounded private review/publishing copies. Never overwrite a full export."""
from __future__ import annotations
import json,pathlib,subprocess, math,time

MIN_COPY=768*1024
MAX_COPY=7*1024*1024

def probe(path):
    result=subprocess.run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(path)],check=True,capture_output=True,text=True,timeout=20)
    meta=json.loads(result.stdout)
    video=next((s for s in meta['streams'] if s.get('codec_type')=='video'),None)
    if not video:raise ValueError('Review source has no video.')
    duration=float(meta['format']['duration'])
    if not math.isfinite(duration) or duration<=0:raise ValueError('Review source duration is invalid.')
    return video,duration,any(s.get('codec_type')=='audio' for s in meta['streams'])

def make(path,folder,budget,checkpoint=lambda:None):
    """Returns a path and rendition label. Full-size files always remain local."""
    path=pathlib.Path(path);folder=pathlib.Path(folder)
    budget=min(int(budget),MAX_COPY)
    if path.stat().st_size<=budget:return path,'Original render'
    if budget<MIN_COPY:raise ValueError('Not enough free private storage for a review copy.')
    _,duration,has_audio=probe(path)
    # Keep a modest audio bitrate for intelligible speech; conserve visual bit rate
    # using 720x1280 when limited by the free cloud quota.
    total=budget*8/duration/1000
    abr=80 if has_audio else 0
    bitrate=int(total*.86-abr)
    if bitrate<220:raise ValueError('Review storage budget too small for a usable copy; local original retained.')
    height=1920 if bitrate>=1500 else 1280
    target=folder/(path.stem+'-review.mp4')
    for attempt in range(2):
        checkpoint()
        args=['ffmpeg','-nostdin','-v','error','-y','-i',str(path),'-map','0:v:0','-map','0:a?','-vf',f'scale=-2:{height}:flags=lanczos','-c:v','libx264','-preset','fast','-pix_fmt','yuv420p','-b:v',str(bitrate)+'k','-maxrate',str(int(bitrate*1.12))+'k','-bufsize',str(bitrate*2)+'k','-threads','2','-movflags','+faststart']
        if has_audio:args+=['-c:a','aac','-b:a',str(abr)+'k']
        else:args+=['-an']
        args+=[str(target)]
        child=subprocess.Popen(args,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        started=time.monotonic()
        try:
            while child.poll() is None:
                checkpoint()
                if time.monotonic()-started>300:raise ValueError('Review copy encoding timed out.')
                time.sleep(.5)
            if child.returncode:raise ValueError('Review copy encoding failed.')
        finally:
            if child.poll() is None:child.terminate();child.wait(timeout=10)
        if target.stat().st_size<=budget:break
        bitrate=int(bitrate*.72)
    else:raise ValueError('Review copy still exceeds free quota; original retained locally.')
    video,actual,_=probe(target)
    if actual<duration-.3 or actual>duration+.5 or video['height']!=height:raise ValueError('Review copy failed media integrity validation.')
    return target,f'{video["width"]}×{height} compact copy'
