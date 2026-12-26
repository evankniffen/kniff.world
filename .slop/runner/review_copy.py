"""Create bounded private review/publishing copies. Never overwrite a full export."""
from __future__ import annotations
import json,pathlib,subprocess, math,time

MIN_COPY=768*1024
MAX_COPY=16*1024*1024

def _details(path):
    result=subprocess.run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(path)],check=True,capture_output=True,text=True,timeout=20)
    meta=json.loads(result.stdout)
    video=next((s for s in meta['streams'] if s.get('codec_type')=='video'),None)
    if not video:raise ValueError('Review source has no video.')
    duration=float(meta['format']['duration'])
    if not math.isfinite(duration) or duration<=0:raise ValueError('Review source duration is invalid.')
    return video,duration,next((s for s in meta['streams'] if s.get('codec_type')=='audio'),None)

def probe(path):
    video,duration,audio=_details(path)
    return video,duration,audio is not None

def make(path,folder,budget,checkpoint=lambda:None):
    """Returns a path and rendition label. Full-size files always remain local."""
    path=pathlib.Path(path);folder=pathlib.Path(folder)
    budget=min(int(budget),MAX_COPY)
    if path.stat().st_size<=budget:return path,'Original render'
    if budget<MIN_COPY:raise ValueError('Not enough free private storage for a review copy.')
    original,duration,audio=_details(path);has_audio=audio is not None
    # Keep a modest audio bitrate for intelligible speech; conserve visual bit rate
    # using 720x1280 when limited by the free cloud quota.
    total=budget*8/duration/1000
    # Copy original AAC when the budget allows; it avoids generational audio loss.
    copy_audio=bool(has_audio and audio.get('codec_name')=='aac' and total>=950)
    try:actual_abr=int(audio.get('bit_rate') or 160000)//1000 if has_audio else 0
    except (ValueError,TypeError):actual_abr=160
    abr=max(80,actual_abr+12) if copy_audio else (96 if has_audio else 0)
    bitrate=int(total*.86-abr)
    if bitrate<220:raise ValueError('Review storage budget too small for a usable copy; local original retained.')
    height=min(int(original.get('height',1920)),1920 if bitrate>=1500 else 1280)
    height-=height%2
    if height<2:raise ValueError('Invalid review video dimensions.')
    target=folder/(path.stem+'-review.mp4')
    for attempt in range(2):
        checkpoint()
        args=['ffmpeg','-nostdin','-v','error','-y','-i',str(path),'-map','0:v:0','-map','0:a?',*(['-vf',f'scale=-2:{height}:flags=bicubic'] if int(original.get('height',0))!=height else []),'-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-b:v',str(bitrate)+'k','-maxrate',str(int(bitrate*1.12))+'k','-bufsize',str(bitrate*2)+'k','-threads','2','-movflags','+faststart']
        if copy_audio:args+=['-c:a','copy']
        elif has_audio:args+=['-c:a','aac','-b:a',str(abr)+'k']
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
    video,actual,has_output_audio=probe(target)
    if actual<duration-.3 or actual>duration+.5 or video['height']!=height or has_output_audio!=has_audio:raise ValueError('Review copy failed media integrity validation.')
    return target,f'{video["width"]}×{height} compact copy'


def budget_requirements(path,info,file_limit):
    """Return (minimum, desired) usable review bytes, or no viable cloud copy."""
    size=path.stat().st_size
    limit=max(0,min(int(file_limit),MAX_COPY))
    desired=min(size,limit)
    video=path.suffix.lower() in ('.mp4','.webm')
    if desired<=0 or (not video and size>limit):return None
    duration=info.get('duration',0)
    try:duration=float(duration)
    except (ValueError,TypeError):duration=0
    minimum=min(desired,max(MIN_COPY,math.ceil(duration*55000))) if video and math.isfinite(duration) and duration>0 else (min(desired,MIN_COPY) if video else desired)
    if video and minimum<MIN_COPY and desired<size:return None
    return minimum,desired


def plan_budgets(paths,metadata,available,file_limit,slots=200):
    """Fit as many good review candidates as storage permits, then distribute
    spare bytes fairly. Small original files consume only their actual size.
    Never return a budget larger than a source or exceed available storage.
    This is a storage policy, not a predicted audience-performance score.
    """
    available=max(0,int(available));slots=max(0,int(slots));plans={};items=[]
    for i,p in enumerate(paths):
        info=metadata.get(p.name,{})
        requirement=budget_requirements(p,info,file_limit)
        if requirement is None:continue
        minimum,desired=requirement
        score=info.get('score')
        score=score if isinstance(score,(int,float)) and math.isfinite(score) else -1
        flagged=bool(info.get('quality_flags'))
        items.append((flagged,-score,i,p.name,minimum,desired))
    # Prefer clean high-scoring candidates if space cannot fit all; preserve
    # ordering of the actual output/manifest independently of upload priority.
    chosen=[]
    for _,_,_,name,minimum,desired in sorted(items):
        if len(chosen)>=slots:break
        if minimum<=available:
            plans[name]=minimum;chosen.append((name,desired));available-=minimum
    # Bounded water filling. Reallocate space unused by short/small originals.
    while available and chosen:
        open_items=[(name,desired) for name,desired in chosen if plans[name]<desired]
        if not open_items:break
        share=max(1,available//len(open_items));moved=0
        for name,desired in open_items:
            add=min(available,share,desired-plans[name]);plans[name]+=add;available-=add;moved+=add
            if not available:break
        if not moved:break
    return plans
