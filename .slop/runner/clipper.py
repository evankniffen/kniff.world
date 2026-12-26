"""Offline clipping engine: explicit inputs, speech-based selection and burned captions."""
from __future__ import annotations
import json, math, os, re, subprocess, textwrap, bisect, functools, tempfile, time
from pathlib import Path
import highlights, framing

class TimedCues(list):
    def __init__(self):
        super().__init__();self.groups=[]
    def append_group(self,words):
        if not words:return
        spans=[(float(w.start),float(w.end),w.word) for w in words]
        self.append((spans[0][0],spans[-1][1],''.join(w[2] for w in spans).strip()))
        self.groups.append(spans)

@functools.lru_cache(maxsize=1)
def speech_model(model_path: str):
    from faster_whisper import WhisperModel
    return WhisperModel(model_path,device='cpu',compute_type='int8',local_files_only=True,cpu_threads=max(1,min(4,os.cpu_count() or 2)),num_workers=1)

def transcribe(source: Path, model_path: Path, checkpoint=None):
    if not model_path.is_dir():
        raise ValueError("Caption model not installed. Run python setup_model.py once, then restart the renderer.")
    model=speech_model(str(model_path.resolve()))
    segments,info=model.transcribe(str(source),vad_filter=True,word_timestamps=True,beam_size=3)
    cues=TimedCues()
    for seg in segments:
        if checkpoint:checkpoint('Transcribing speech',5+min(25,int(25*seg.end/max(1,float(getattr(info,'duration',0) or 0)))))
        words=[w for w in (seg.words or []) if w.start is not None and w.end is not None and w.word.strip()]
        if not words:
            if seg.text.strip():cues.append((seg.start,seg.end,seg.text.strip()))
            continue
        group=[]
        for word in words:
            if group and (len(group)>=5 or word.start-group[-1].end>.6 or word.end-group[0].start>2.6):
                cues.append_group(group);group=[]
            group.append(word)
            if word.word.rstrip().endswith(('.','!','?')):
                cues.append_group(group);group=[]
        if group:cues.append_group(group)
    return cues

def windows(duration,length,count,cues,mode):
    """Compatibility wrapper. New selection carries transparent editorial metadata."""
    return [(x.start,x.length) for x in highlights.select(duration,length,count,cues,mode)]


def ass_time(n):
    n=max(0,round(n*100));h,n=divmod(n,360000);m,n=divmod(n,6000);s,n=divmod(n,100)
    return f'{h}:{m:02}:{s:02}.{n:02}'

def safe_text(s):
    # Strip ASS override syntax and controls entirely, preserving visible source text.
    return ' '.join(re.sub(r'[{}\\\x00-\x1f]',' ',str(s)).split())[:500]

def ass_file(p,cues,start,length,style,hook,disclosure):
    styles={'Bold':('67','&H00FFFFFF','&H00000000','5','1'),
            'Clean':('55','&H00FFFFFF','&H00000000','3','1'),
            'Yellow':('60','&H0000EEFF','&H00000000','4','1')}
    size,fg,outline,border,shadow=styles[style]
    header=f"""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Caption,Arial,{size},{fg},&H00FFFFFF,{outline},&H60000000,-1,0,0,0,100,100,0,0,1,{border},{shadow},2,90,125,420,1
Style: Hook,Arial,52,&H00FFFFFF,&H00FFFFFF,&H00000000,&H60000000,-1,0,0,0,100,100,0,0,1,3,1,8,100,100,200,1
Style: Disclosure,Arial,34,&H00FFFFFF,&H00FFFFFF,&H00000000,&H60000000,-1,0,0,0,100,100,0,0,1,3,0,8,70,70,75,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines=[];end=start+length
    def line(a,b,sty,txt,width):
        txt=safe_text(txt)
        if not txt or b<=a:return
        txt=r'\N'.join(textwrap.wrap(txt,width=width,break_long_words=True,break_on_hyphens=False)[:3])
        lines.append(f'Dialogue: 0,{ass_time(a)},{ass_time(b)},{sty},,0,0,0,,{txt}')
    # Actual speech-model word timestamps drive active-word highlighting. A supplied SRT
    # has cue timing only, so it retains block captions instead of pretending word precision.
    span_groups=getattr(cues,'groups',[])
    word_cues={(g[0][0],g[-1][1]) for g in span_groups if g}
    def colored_group(spans):
        parts=[safe_text(w) for _,_,w in spans]
        if not any(parts):return
        for i,(a,b,_) in enumerate(spans):
            aa=max(start,a);bb=min(end,spans[i+1][0] if i+1<len(spans) else b)
            if bb<=aa:continue
            out=[];width=0
            for k,word in enumerate(parts):
                if not word:continue
                if width and width+len(word)+1>23:out.append(r'\N');width=0
                elif width:out.append(' ');width+=1
                # Generated tags only; source text is sanitized above.
                out.append((r'{\c&H0000E8FF&}'+word+r'{\rCaption}') if k==i else word)
                width+=len(word)
            lines.append(f'Dialogue: 0,{ass_time(aa-start)},{ass_time(bb-start)},Caption,,0,0,0,,'+''.join(out))
    for group in span_groups:
        if group and group[0][0]<end and group[-1][1]>start:colored_group(group)
    for a,b,t in cues:
        if (a,b) in word_cues:continue
        if a<end and b>start:
            words=safe_text(t).split();parts=[' '.join(words[i:i+7]) for i in range(0,len(words),7)]
            for i,part in enumerate(parts):
                x=a+(b-a)*i/len(parts);y=a+(b-a)*(i+1)/len(parts)
                line(max(start,x)-start,min(end,y)-start,'Caption',part,25)
    if hook:line(0,min(length,3),'Hook',hook,27)
    if disclosure:line(0,length,'Disclosure',disclosure,45)
    p.write_text(header+'\n'.join(lines)+'\n',encoding='utf-8')
    return bool(lines)

def render(source,target,start,length,cues,job,check=None):
    """Safe fixed filter input; no user-controlled FFmpeg commands or filter strings."""
    crop=job.get('crop','Fit with blur')
    framing_reason=crop
    if crop=='Smart reframe':
        center,framing_reason=framing.inspect(source,start,length,check)
        if center is not None:
            vf=f"scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920:x='max(0,min(iw-ow,iw*{center:.5f}-ow/2))':y='(ih-oh)/2',setsar=1"
        else:crop='Fit with blur'
    if crop=='Fill center':
        vf='scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1'
    elif crop=='Fit':
        vf='scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1'
    elif crop=='Fit with blur':
        vf='split[bg][fg];[bg]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=12:2,scale=1080:1920[back];[fg]scale=1080:1920:force_original_aspect_ratio=decrease[front];[back][front]overlay=(W-w)/2:(H-h)/2,setsar=1'
    elif crop!='Smart reframe':raise ValueError('Unknown crop style')
    ass=target.with_suffix('.ass')
    use=ass_file(ass,cues,start,length,job.get('caption_style','Bold'),job.get('hook',''),job.get('disclosure',''))
    if use:vf+=',ass='+ass.name
    cmd=['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-ss',str(start),'-i',str(source.resolve()),'-t',str(length),'-filter_complex_threads','2','-filter_complex','[0:v]'+vf+'[v]','-map','[v]','-r','30']
    if job.get('retain_audio') is True:cmd+=['-map','0:a:0?','-c:a','aac','-b:a','96k','-af','loudnorm=I=-16:TP=-1.5:LRA=11']
    else:cmd+=['-an']
    cmd+=['-c:v','libx264','-preset','veryfast','-crf','23','-maxrate','1400k','-bufsize','2800k','-pix_fmt','yuv420p','-threads','2','-movflags','+faststart',str(target.resolve())]
    # Poll the real FFmpeg child so canceled jobs stop within a second; no pipe deadlock.
    with tempfile.TemporaryFile() as log:
        process=subprocess.Popen(cmd,cwd=target.parent,stdout=subprocess.DEVNULL,stderr=log)
        deadline=time.monotonic()+max(180,length*30)
        try:
            while process.poll() is None:
                if check:check()
                if time.monotonic()>deadline:raise TimeoutError('Clip encoding timed out.')
                time.sleep(.5)
        except BaseException:
            process.terminate()
            try:process.wait(timeout=5)
            except subprocess.TimeoutExpired:process.kill();process.wait()
            raise
        if process.returncode:
            log.seek(0,2);log.seek(max(0,log.tell()-1000))
            raise ValueError('FFmpeg failed: '+log.read().decode('utf-8','replace'))
    return use,framing_reason

def clip_title(cues,start,duration,fallback):
    text=' '.join(t for a,b,t in cues if a>=start-.05 and b<=start+duration+.05)
    words=safe_text(text).split()
    if not words:return fallback
    return (' '.join(words[:13])).rstrip('.,:;')[:100]
