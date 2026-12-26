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
        self.append_spans((w.start,w.end,w.word) for w in words)
    def append_spans(self,spans):
        clean=[]
        for a,b,t in spans:
            try:a,b=float(a),float(b)
            except (TypeError,ValueError):continue
            if not math.isfinite(a) or not math.isfinite(b) or b<=max(a,0.) or not str(t).strip():continue
            clean.append((max(a,0.),b,str(t)))
        if not clean:return
        clean.sort(key=lambda w:(w[0],w[1]))
        # Model timestamps occasionally overlap. Keep actual timestamps,
        # but never lose the longest end in a group.
        text=''.join(w[2] for w in clean).strip()
        end=max(w[1] for w in clean)
        self.append((clean[0][0],end,text))
        self.groups.append(clean)


def slice_cues(cues,start,length,relative=False,strict=False):
    """Crop captions and word timestamps to a clip; never guess word timing.
    Coarse SRT cues are preserved only if most of their interval is present;
    strict mode (used for selection and copy) excludes partial block cues.
    """
    result=TimedCues()
    end=start+length;shift=start if relative else 0.
    group_keys=set()
    for spans in getattr(cues,'groups',[]):
        if not spans:continue
        group_keys.add((spans[0][0],max(w[1] for w in spans)))
        inside=[]
        for a,b,t in spans:
            if b<=a:continue
            lo=max(start,a);hi=min(end,b)
            if hi<=lo:continue
            if strict and (lo-a>.04 or b-hi>.04):continue
            if (hi-lo)/(b-a)<.5:continue
            inside.append((lo-shift,hi-shift,t))
        result.append_spans(inside)
    for a,b,t in highlights.normalize_cues(cues,float('inf')):
        if (a,b) in group_keys:continue
        lo=max(a,start);hi=min(b,end)
        if hi<=lo:continue
        if strict and (a<start-.04 or b>end+.04):continue
        if (hi-lo)/(b-a)<.5:continue
        result.append((lo-shift,hi-shift,t))
    result.sort(key=lambda c:(c[0],c[1]))
    result.groups.sort(key=lambda g:g[0][0])
    return result

@functools.lru_cache(maxsize=1)
def speech_model(model_path: str):
    from faster_whisper import WhisperModel
    return WhisperModel(model_path,device='cpu',compute_type='int8',local_files_only=True,cpu_threads=max(1,min(4,os.cpu_count() or 2)),num_workers=1)

# Decode the audio with the FFmpeg installation we have already verified.
# This avoids relying on the PyAV av.open API, which removed metadata_errors
# in v19 and breaks older faster-whisper releases on fresh installations.
SPEECH_RATE=16000
SPEECH_CHUNK_SECONDS=600
SPEECH_OVERLAP_SECONDS=2
MAX_DECODED_BYTES=2*1024**3

def decode_speech_audio(source,raw,checkpoint=None):
    args=['ffmpeg','-nostdin','-v','error','-y','-i',str(source),
          '-map','0:a:0','-vn','-sn','-dn','-af','aresample=16000:async=1:first_pts=0',
          '-ac','1','-ar',str(SPEECH_RATE),'-c:a','pcm_f32le','-f','f32le',str(raw)]
    child=subprocess.Popen(args,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    started=time.monotonic()
    try:
        while child.poll() is None:
            if checkpoint:checkpoint('Preparing audio for speech recognition',5)
            if time.monotonic()-started>900:raise ValueError('Audio preparation timed out. Use a shorter source or supply timed captions.')
            if raw.exists() and raw.stat().st_size>MAX_DECODED_BYTES:raise ValueError('Decoded speech exceeds the 2 GB local audio limit. Split the source or supply timed captions.')
            time.sleep(.2)
        if child.returncode:raise ValueError('FFmpeg could not decode the source audio. Try the original file or provide timed captions.')
    finally:
        if child.poll() is None:
            child.terminate()
            try:child.wait(timeout=5)
            except subprocess.TimeoutExpired:child.kill();child.wait()
    size=raw.stat().st_size if raw.is_file() else 0
    if not size or size%4 or size>MAX_DECODED_BYTES:raise ValueError('Decoded speech audio is empty, incomplete, or too large.')
    return size//4

def transcribe(source: Path, model_path: Path, checkpoint=None):
    if not model_path.is_dir():
        raise ValueError("Caption model not installed. Run the updated renderer launcher, then restart the renderer.")
    import numpy as np
    cues=TimedCues()
    # Only a bounded waveform is resident at a time, even on long podcasts.
    # The original source is unchanged. Each chunk overlaps its neighbors
    # for context; ownership by word midpoint prevents duplicate captions.
    with tempfile.TemporaryDirectory(prefix='slop-speech-') as temp:
        raw=Path(temp)/'speech.f32'
        total=decode_speech_audio(source,raw,checkpoint)
        model=speech_model(str(model_path.resolve()))
        chunk=max(1,int(SPEECH_CHUNK_SECONDS*SPEECH_RATE))
        overlap=max(0,int(SPEECH_OVERLAP_SECONDS*SPEECH_RATE))
        with raw.open('rb') as f:
            for core in range(0,total,chunk):
                end=min(total,core+chunk)
                left=max(0,core-overlap);right=min(total,end+overlap)
                f.seek(left*4)
                audio=np.fromfile(f,dtype='<f4',count=right-left)
                if audio.size!=right-left:raise ValueError('Decoded audio ended unexpectedly.')
                if not np.isfinite(audio).all():raise ValueError('Decoded audio contains invalid samples.')
                offset=left/SPEECH_RATE
                if checkpoint:checkpoint('Transcribing speech',5+min(25,int(25*core/total)))
                # Passing the actual 16 kHz mono waveform skips the incompatible
                # PyAV decode_audio(path) entirely.
                segments,info=model.transcribe(audio,vad_filter=True,word_timestamps=True,beam_size=3,condition_on_previous_text=False)
                def owned(a,b):
                    midpoint=(a+b)*.5
                    return core/SPEECH_RATE<=midpoint<end/SPEECH_RATE
                for seg in segments:
                    if checkpoint:
                        progress=max(core,min(end,int((offset+float(seg.end))*SPEECH_RATE)))
                        checkpoint('Transcribing speech',5+min(25,int(25*progress/total)))
                    words=[]
                    for w in seg.words or []:
                        if w.start is None or w.end is None or not w.word.strip():continue
                        a,b=offset+float(w.start),offset+float(w.end)
                        if math.isfinite(a) and math.isfinite(b) and b>a and owned(a,b):
                            words.append((max(0.,a),min(total/SPEECH_RATE,b),w.word))
                    if not words:
                        # Never emit a duplicate coarse block when words existed
                        # but belonged to the neighboring chunk.
                        if not seg.words and seg.text.strip():
                            a,b=offset+float(seg.start),offset+float(seg.end)
                            if math.isfinite(a) and math.isfinite(b) and b>a and owned(a,b):
                                cues.append((max(0.,a),min(total/SPEECH_RATE,b),seg.text.strip()))
                        continue
                    group=[]
                    for word in words:
                        a,b,text=word
                        if group and (len(group)>=5 or len(''.join(w[2] for w in group)+text)>43 or a-group[-1][1]>.6 or b-group[0][0]>2.6):
                            cues.append_spans(group);group=[]
                        group.append(word)
                        if text.rstrip().endswith(('.','!','?')):
                            cues.append_spans(group);group=[]
                    if group:cues.append_spans(group)
    cues.sort(key=lambda c:(c[0],c[1]))
    cues.groups.sort(key=lambda g:g[0][0])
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
Style: Hook,Arial,52,&H00FFFFFF,&H00FFFFFF,&H00000000,&H60000000,-1,0,0,0,100,100,0,0,1,3,1,8,100,100,270,1
Style: Disclosure,Arial,34,&H00FFFFFF,&H00FFFFFF,&H00000000,&H60000000,-1,0,0,0,100,100,0,0,1,3,0,8,70,70,75,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines=[];end=start+length
    def emit(a,b,sty,txt):
        if not txt or b<=a or ass_time(a)==ass_time(b):return
        lines.append(f'Dialogue: 0,{ass_time(a)},{ass_time(b)},{sty},,0,0,0,,{txt}')
    def line(a,b,sty,txt,width):
        txt=safe_text(txt)
        if not txt:return
        chunks=textwrap.wrap(txt,width=width,break_long_words=True,break_on_hyphens=False)
        if not chunks:return
        # Overlay texts are kept in full and fitted within their reserved
        # area instead of truncating a disclosure or letting it overlap.
        size_override=''
        if sty in ('Hook','Disclosure'):
            available=230 if sty=='Hook' else 175
            default=52 if sty=='Hook' else 34
            fit=min(default,max(18,int(available/max(1,len(chunks))/1.2)))
            if fit<default:size_override=r'{\fs'+str(fit)+'}'
        emit(a,b,sty,size_override+r'\N'.join(chunks))
    def blocks(a,b,t):
        text=safe_text(t)
        wrapped=textwrap.wrap(text,width=23,break_long_words=True,break_on_hyphens=False)
        cards=[r'\N'.join(wrapped[i:i+2]) for i in range(0,len(wrapped),2)]
        # Coarse subtitle cues have only block timing. Split long blocks
        # proportionally by visible characters (not fabricated word timing).
        total=sum(len(x) for x in cards)
        if not total:return
        cursor=a
        for i,card in enumerate(cards):
            finish=b if i+1==len(cards) else cursor+(b-a)*len(card)/total
            emit(max(start,cursor)-start,min(end,finish)-start,'Caption',card)
            cursor=finish
    span_groups=getattr(cues,'groups',[])
    word_cues={(g[0][0],max(x[1] for x in g)) for g in span_groups if g}
    def colored_group(spans):
        parts=[safe_text(w) for _,_,w in spans]
        if not any(parts):return
        # Keep active-word cards within two safe lines. Exceptional long
        # tokens still appear as ordinary readable block captions.
        if any(len(w)>23 for w in parts) or len(textwrap.wrap(' '.join(parts),width=23,break_long_words=False))>2:
            blocks(spans[0][0],max(s[1] for s in spans),' '.join(parts))
            return
        for i,(a,b,_) in enumerate(spans):
            aa=max(start,a);bb=min(end,spans[i+1][0] if i+1<len(spans) else b)
            if bb<=aa:continue
            out=[];width=0
            for k,word in enumerate(parts):
                if not word:continue
                if width and width+len(word)+1>23:out.append(r'\N');width=0
                elif width:out.append(' ');width+=1
                out.append((r'{\c&H0000E8FF&}'+word+r'{\rCaption}') if k==i else word)
                width+=len(word)
            emit(aa-start,bb-start,'Caption',''.join(out))
    for group in span_groups:
        if group and group[0][0]<end and max(s[1] for s in group)>start:colored_group(group)
    for a,b,t in cues:
        if (a,b) in word_cues:continue
        if a<end and b>start:blocks(a,b,t)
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
        else:crop='Fit' if framing_reason=='preserve portrait source' else 'Fit with blur'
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
    cmd=['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-ss',str(start),'-i',str(source.resolve()),'-t',str(length),'-filter_complex_threads','2','-filter_complex','[0:V:0]'+vf+'[v]','-map','[v]','-r','30']
    if job.get('retain_audio') is True:cmd+=['-map','0:a:0?','-c:a','aac','-b:a','128k','-af','loudnorm=I=-16:TP=-1.5:LRA=11']
    else:cmd+=['-an']
    cmd+=['-c:v','libx264','-preset','veryfast','-crf','21','-maxrate','4000k','-bufsize','8000k','-pix_fmt','yuv420p','-threads','2','-movflags','+faststart',str(target.resolve())]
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
