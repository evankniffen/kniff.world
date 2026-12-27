"""Offline clipping engine: explicit inputs, speech-based selection and burned captions."""
from __future__ import annotations
import json, math, os, re, subprocess, textwrap, functools, tempfile, time, copy, unicodedata
from collections import OrderedDict
from pathlib import Path
import highlights, framing, publishing

class TimedCues(list):
    def __init__(self):
        super().__init__();self.groups=[];self.audio_gaps=[]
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
    result.audio_gaps=[(a-shift,b-shift) for a,b in getattr(cues,'audio_gaps',[]) if a>=start and b<=end]
    return result

def worker_threads(limit=6):
    try:available=len(os.sched_getaffinity(0))
    except (AttributeError,OSError):available=os.cpu_count() or 2
    return max(1,min(limit,available))

@functools.lru_cache(maxsize=1)
def speech_model(model_path: str):
    from faster_whisper import WhisperModel
    return WhisperModel(model_path,device='cpu',compute_type='int8',local_files_only=True,cpu_threads=worker_threads(8),num_workers=1)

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

def detect_audible_gaps(audio,offset,regions,core_start,core_end):
    """Conservative evidence of varying audible energy during a word-free gap.

    Measured alongside existing ASR audio (no extra decoding). This is NOT a
    laughter classifier; room noise, music or effects can still create a hit.
    Only use as corroboration of a transcript-grounded dialogue/reversal.
    """
    import numpy as np
    merged=[]
    for a,b,_ in sorted(regions,key=lambda c:(c[0],c[1])):
        if merged and a<=merged[-1][1]:merged[-1]=(merged[-1][0],max(b,merged[-1][1]))
        else:merged.append((a,b))
    def rms_windows(a,b):
        lo=max(0,round((a-offset)*SPEECH_RATE));hi=min(len(audio),round((b-offset)*SPEECH_RATE));step=1280
        n=(hi-lo)//step
        if n<2:return np.array([])
        x=audio[lo:lo+n*step].reshape(n,step)
        return np.sqrt(np.mean(x*x,axis=1))
    out=[]
    for (a,b),(c,_) in zip(merged,merged[1:]):
        if not core_start<=b<core_end or not .40<=c-b<=3.6:continue
        gap=rms_windows(b,c);before=rms_windows(max(a,b-.9),b)
        if len(gap)<4 or len(before)<2:continue
        speech=float(np.percentile(before,75));loud=float(np.percentile(gap,80));quiet=float(np.percentile(gap,20))
        threshold=max(.008,speech*.18)
        # A sustained constant tone/background or mere silence is not a beat.
        if loud>=threshold and loud>=max(.006,quiet)*2.1 and np.count_nonzero(gap>=threshold)>=3:
            out.append((b,c))
    return out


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
                acoustic_regions=[]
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
                    acoustic_regions.extend(words)
                    group=[]
                    for word in words:
                        a,b,text=word
                        if group and (len(group)>=5 or len(''.join(w[2] for w in group)+text)>43 or a-group[-1][1]>.6 or b-group[0][0]>2.6):
                            cues.append_spans(group);group=[]
                        group.append(word)
                        if text.rstrip().endswith(('.','!','?')):
                            cues.append_spans(group);group=[]
                    if group:cues.append_spans(group)
                cues.audio_gaps.extend(detect_audible_gaps(audio,offset,acoustic_regions,core/SPEECH_RATE,end/SPEECH_RATE))
    cues.audio_gaps.sort()
    cues.sort(key=lambda c:(c[0],c[1]))
    cues.groups.sort(key=lambda g:g[0][0])
    return cues

# Keep only the most recent completed transcripts in renderer memory, not
# on disk. Reuse only when the renderer has verified the source content hash;
# include model file state so a newly installed model invalidates the cache.
_transcript_cache=OrderedDict()
def transcribe_cached(source,model_path,checkpoint=None,source_hash=None):
    if not source_hash or not model_path.is_dir():
        return transcribe(source,model_path,checkpoint)
    model_path=model_path.resolve()
    try:
        state=tuple(sorted((str(p.relative_to(model_path)),p.stat().st_size,p.stat().st_mtime_ns) for p in model_path.rglob('*') if p.is_file()))
    except OSError:
        return transcribe(source,model_path,checkpoint)
    if not state:return transcribe(source,model_path,checkpoint)
    key=(source_hash,str(model_path),state)
    if key in _transcript_cache:
        _transcript_cache.move_to_end(key)
        if checkpoint:checkpoint('Reusing verified local transcript',29)
        return copy.deepcopy(_transcript_cache[key])
    result=transcribe(source,model_path,checkpoint)
    # Limit both entry count and text length for large podcasts.
    if len(result)<=15000:
        _transcript_cache[key]=copy.deepcopy(result)
        while len(_transcript_cache)>2:_transcript_cache.popitem(last=False)
    return result


def windows(duration,length,count,cues,mode):
    """Compatibility wrapper. New selection carries transparent editorial metadata."""
    return [(x.start,x.length) for x in highlights.select(duration,length,count,cues,mode)]


def ass_time(n):
    n=max(0,round(n*100));h,n=divmod(n,360000);m,n=divmod(n,6000);s,n=divmod(n,100)
    return f'{h}:{m:02}:{s:02}.{n:02}'

def safe_text(s):
    # Strip ASS override syntax and controls entirely, preserving visible source text.
    return ' '.join(re.sub(r'[{}\\\x00-\x1f]',' ',str(s)).split())[:500]

def _glyph_width(text):
    # Conservative font-width approximation for arbitrary scripts. Keep the
    # right-side Shorts interaction controls clear; wide Latin/Asian glyphs
    # must not consume as much horizontal room as "i", punctuation, etc.
    return sum(0 if unicodedata.combining(c) else .6 if c in " ilI.,:;!|'`" else
               1.6 if c in "MW@#%mwm" or unicodedata.east_asian_width(c) in ("W","F") else
               1.2 if c.isupper() else 1.0 for c in text)

def _shorts_wrap(text,width):
    parts=[];line=''
    # Avoid a word disappearing when a long proper name exceeds a whole line.
    # Keep every visible character, breaking exceptionally long tokens only.
    for word in text.split():
        if _glyph_width(word)<=width:
            if line and _glyph_width(line+" "+word)>width:
                parts.append(line);line=''
            line=(line+' '+word).strip()
        else:
            if line:parts.append(line);line=''
            for c in word:
                if line and _glyph_width(line+c)>width:
                    parts.append(line);line=''
                line+=c
    if line:parts.append(line)
    return parts

def _shorts_word_groups(groups,start,end,target):
    # ASR's five-word groups are not editorial sentence/phrase boundaries.
    # Preserve actual timestamps; regroup stable phrases across artificial
    # ASR chunks, but never join across a substantive pause or sentence end.
    # Balance tails (5 words -> 3+2, not 4+1) to reduce one-word flicker.
    spans=sorted((a,b,t) for group in groups for a,b,t in group if a<end and b>start and safe_text(t))
    runs=[];run=[]
    for w in spans:
        if run and (w[0]-run[-1][1]>.42 or run[-1][2].rstrip().endswith(('.', '!', '?'))):
            runs.append(run);run=[]
        run.append(w)
    if run:runs.append(run)
    for run in runs:
        # Caption count is bounded by source speech, not guessed timestamps.
        target=max(2,min(5,target));count=math.ceil(len(run)/target)
        size,extra=divmod(len(run),count);offset=0
        for i in range(count):
            n=size+(i<extra);part=run[offset:offset+n];offset+=n
            # A short caption should not hang on across speech gaps or occupy
            # several seconds before its last word. Preserve slow speech, but
            # split unusually long cards only on actual word boundaries.
            chunk=[]
            for w in part:
                if chunk and w[1]-chunk[0][0]>2.8:
                    yield chunk;chunk=[]
                chunk.append(w)
            if chunk:yield chunk

def ass_file(p,cues,start,length,style,hook,disclosure,profile='Universal',reveal=False):
    settings=publishing.profile_for(profile)
    native=style=='Native'
    shorts=native and profile=='YouTube Shorts'
    if native:style=settings['caption']
    styles={'Bold':('67','&H00FFFFFF','&H00000000','5','1'),
            'Clean':('55','&H00FFFFFF','&H00000000','3','1'),
            'Yellow':('60','&H0000EEFF','&H00000000','4','1')}
    size,fg,outline,border,shadow=styles[style]
    if native:
        size=str(settings['size'])
        # Readable bright, outlined captions; active word uses the profile hue.
        fg='&H00FFFFFF'
    margin=settings['margin']
    caption_width=settings['width'] if native else 23
    # Account for 6% active-word emphasis and outlined glyphs. The 830px
    # between margins must still fit the widest expected Arial/fallback text.
    if native:caption_width=min(caption_width,(830-18)/(float(size)*.63*1.06))
    accent=settings['accent'] if native else '&H0000E8FF&'
    # Keep titles inside the conservative safe zone, including paid disclosure.
    hook_margin=350 if disclosure else 295
    header=f"""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Caption,Arial,{size},{fg},&H00FFFFFF,{outline},&H60000000,-1,0,0,0,100,100,0,0,1,{border},{shadow},2,80,170,{margin},1
Style: Hook,Arial,54,&H00FFFFFF,&H00FFFFFF,&H50000000,&H50000000,-1,0,0,0,100,100,0,0,3,12,0,8,90,175,{hook_margin},1
Style: Disclosure,Arial,34,&H00FFFFFF,&H00FFFFFF,&H00000000,&H60000000,-1,0,0,0,100,100,0,0,1,3,0,8,70,160,265,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines=[];caption_events=[];end=start+length
    measure=_glyph_width if native else len
    wrap=_shorts_wrap if native else lambda txt,w:textwrap.wrap(txt,width=w,break_long_words=True,break_on_hyphens=False)
    def emit(a,b,sty,txt):
        if not txt:return
        # Frame-accurate centisecond quantization, shared by overlap checks.
        # Clamp bad source cues to the clip bounds before output.
        a=round(max(0.,min(length,a))*100)/100;b=round(max(0.,min(length,b))*100)/100
        if b<=a:return
        if sty=='Caption':
            caption_events.append((a,b,txt));return
        lines.append(f'Dialogue: 0,{ass_time(a)},{ass_time(b)},{sty},,0,0,0,,{txt}')
    def line(a,b,sty,txt,width):
        txt=safe_text(txt)
        if not txt:return
        chunks=wrap(txt,width)
        if not chunks:return
        # Overlay texts are kept in full and fitted within their reserved
        # area instead of truncating a disclosure or letting it overlap.
        size_override=''
        if sty in ('Hook','Disclosure'):
            available=230 if sty=='Hook' else 175
            default=52 if sty=='Hook' else 34
            fit=min(default,max(18,int(available/max(1,len(chunks))/1.2)))
            if fit<default:size_override=r'{\fs'+str(fit)+'}'
        emit(a,b,sty,size_override+(r'{\fad(65,100)}' if native and sty=='Hook' else '')+r'\N'.join(chunks))
    def blocks(a,b,t):
        text=safe_text(t)
        wrapped=wrap(text,caption_width)
        if native and len(text.split())>settings['group'] and b-a>=1:
            # Coarse cues don't have true word times. Use short phrase cards without
            # fabricating word-level highlighting.
            tokens=text.split();cards=[]
            n=max(settings['group'],math.ceil(len(tokens)/max(1,int((b-a)/.45))))
            for i in range(0,len(tokens),n):
                lines2=wrap(' '.join(tokens[i:i+n]),caption_width)
                cards.extend(r'\N'.join(lines2[k:k+2]) for k in range(0,len(lines2),2))
        else:cards=[r'\N'.join(wrapped[i:i+2]) for i in range(0,len(wrapped),2)]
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
        if any(measure(w)>caption_width for w in parts) or len(wrap(' '.join(parts),caption_width))>2:
            if reveal:
                for (a,b,_),word in zip(spans,parts):blocks(a,b,word)
            else:blocks(spans[0][0],max(s[1] for s in spans),' '.join(parts))
            return
        for i,(a,b,_) in enumerate(spans):
            aa=max(start,a);bb=min(end,spans[i+1][0] if i+1<len(spans) else b)
            if bb<=aa:continue
            out=[];width=0
            for k,word in enumerate(parts):
                if not word:continue
                if width and width+measure(word)+measure(' ')>caption_width:out.append(r'\N');width=0
                elif width:out.append(' ');width+=measure(' ')
                if reveal and k>i:
                    # Transparent placeholders hold layout without giving away the next word.
                    out.append(r'{\alpha&HFF&}'+word+r'{\rCaption}')
                elif k==i:
                    effect=r'{\c'+accent+(r'\fscx106\fscy106\t(0,110,\fscx100\fscy100)' if native else '')+'}'
                    out.append(effect+word+r'{\rCaption}')
                else:out.append(word)
                width+=measure(word)
            emit(aa-start,bb-start,'Caption',''.join(out))
    if native:
        for group in _shorts_word_groups(span_groups,start,end,settings['group']):
            colored_group(group)
    for group in (() if native else span_groups):
        if group and group[0][0]<end and max(s[1] for s in group)>start:
            colored_group(group)
    for a,b,t in cues:
        if (a,b) in word_cues:continue
        if a<end and b>start:blocks(a,b,t)
    # Overlapping ASR or external caption timings must not render two
    # bottom caption cards on top of each other, regardless of profile or
    # style. Earlier card ends when the next actual card begins. The complete
    # transcript and original timings remain available in the SRT.
    ordered=sorted(caption_events,key=lambda e:(e[0],e[1]))
    for i,(a,b,txt) in enumerate(ordered):
        if i+1<len(ordered):b=min(b,ordered[i+1][0])
        if b>a:lines.append(f'Dialogue: 0,{ass_time(a)},{ass_time(b)},Caption,,0,0,0,,{txt}')
    if hook:line(0,min(length,settings['hook'] if native else 3),'Hook',hook,23 if shorts else 27)
    if disclosure:line(0,length,'Disclosure',disclosure,39 if shorts else 45)
    p.write_text(header+'\n'.join(lines)+'\n',encoding='utf-8')
    return bool(lines)

def _encode_process(cmd,target,length,check):
    # Poll the real FFmpeg child so canceled jobs stop within a second; no pipe deadlock.
    with tempfile.TemporaryFile() as log:
        process=subprocess.Popen(cmd,cwd=target.parent,stdout=subprocess.DEVNULL,stderr=log)
        deadline=time.monotonic()+max(180,length*30)
        try:
            while process.poll() is None:
                if check:check()
                if time.monotonic()>deadline:raise TimeoutError('Clip encoding timed out.')
                time.sleep(.15)
        except BaseException:
            process.terminate()
            try:process.wait(timeout=5)
            except subprocess.TimeoutExpired:process.kill();process.wait()
            raise
        if process.returncode:
            log.seek(0,2);log.seek(max(0,log.tell()-1200))
            return 'FFmpeg failed: '+log.read().decode('utf-8','replace')
    return None

def _post_filters(job,settings,ass,use):
    result=[]
    # Preserve source tone and never synthesize backgrounds from other content.
    # Existing HDR-safe path still avoids applying an SDR grade to HDR.
    if not job.get('_source_hdr') and not job.get('_preserve_sketch'):
        result.append(f"eq=contrast={settings['contrast']:.3f}:saturation={settings['saturation']:.3f}:brightness=0.006")
    if use:result.append('ass='+ass.name)
    return ','.join(result) if result else 'null'

def _output_args(job,target,length,audio_input='0'):
    args=['-map','[v]','-r','30','-t',f'{length:.6f}']
    if job.get('retain_audio') is True:
        args+=['-map',f'{audio_input}:a:0?','-c:a','aac','-b:a','128k','-af','acompressor=threshold=0.125:ratio=2:attack=8:release=120:makeup=1.3,alimiter=limit=0.84:level=0:latency=1','-ar','48000']
    else:args+=['-an']
    args+=['-c:v','libx264','-preset','superfast','-crf','22','-maxrate','4000k','-bufsize','8000k','-pix_fmt','yuv420p','-threads',str(worker_threads()),'-movflags','+faststart',str(target.resolve())]
    return args

_CONTEXT_BG="scale=180:320:force_original_aspect_ratio=increase:force_divisible_by=2:flags=fast_bilinear,crop=180:320,boxblur=9:1,eq=brightness=-0.15:saturation=0.82,scale=1080:1920:flags=fast_bilinear"
def _adaptive_composition(shot,channel,index,settings,early_cfr=False,shorts=False):
    """Fixed-size output for every shot. Input labels/numbers come only from
    trusted planner observations. No user-supplied FFmpeg graph fragments."""
    prefix=f'q{index}'
    src=f'[{channel}:V:0]setpts=PTS-STARTPTS'+(',fps=30' if early_cfr else '')
    result=f'[{prefix}frame]'
    mode=shot.mode
    if mode=='portrait':
        graph=f'{src},scale=1080:1920:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1{result}'
    elif mode=='speaker':
        expr=framing.crop_expression(shot.center)
        graph=(f"{src},crop=w='min(iw,ih*9/16)':h='min(ih,iw*16/9)':x='{expr}':y='(ih-oh)/2',scale=1080:1920:flags=bicubic,setsar=1{result}")
    elif mode=='facecam+context':
        x,y,w,h=shot.roi
        # The crop is only from observed source pixels. The whole source
        # remains independently visible, including gameplay/layout context.
        # Keep both panels above caption area and below title/disclosure as
        # much as the selected platform's conservative safe region allows.
        cap_top=1920-int(settings['margin'])-155
        face_start=355
        face_h=350 if cap_top>=1250 else 280
        context_start=face_start+face_h+35
        context_h=max(260,min(645,cap_top-context_start))
        if shorts:
            # Purposeful dark matte keeps the entire original scene, without
            # the distracting duplicate motion of a full-size blurred copy.
            graph=(
                f'{src},split[{prefix}wide][{prefix}face];'
                f'[{prefix}wide]scale=1080:{context_h}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=bicubic,'
                f'pad=1080:1920:(ow-iw)/2:{context_start}+({context_h}-ih)/2:color=0x101114[{prefix}back];'
                f"[{prefix}face]crop=w='trunc(iw*{w:.5f}/2)*2':h='trunc(ih*{h:.5f}/2)*2':x='iw*{x:.5f}':y='ih*{y:.5f}',"
                f'scale=960:{face_h}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=bicubic[{prefix}face2];'
                f'[{prefix}back][{prefix}face2]overlay=(W-w)/2:{face_start}+({face_h}-h)/2,setsar=1{result}')
        else:
            graph=(
                f'{src},split=3[{prefix}bg][{prefix}wide][{prefix}face];'
                f'[{prefix}bg]{_CONTEXT_BG}[{prefix}back];'
                f'[{prefix}wide]scale=1080:{context_h}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=bicubic[{prefix}wide2];'
                f"[{prefix}face]crop=w='trunc(iw*{w:.5f}/2)*2':h='trunc(ih*{h:.5f}/2)*2':x='iw*{x:.5f}':y='ih*{y:.5f}',"
                f'scale=960:{face_h}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=bicubic[{prefix}face2];'
                f'[{prefix}back][{prefix}face2]overlay=(W-w)/2:{face_start}+({face_h}-h)/2[{prefix}top];'
                f'[{prefix}top][{prefix}wide2]overlay=(W-w)/2:{context_start}+({context_h}-h)/2,setsar=1{result}')
    else:
        # Wide/context framing protects screen content rather than crop away
        # half of a game HUD, slide, second speaker, or other foreground detail.
        if shorts:
            graph=(f'{src},scale=1080:1920:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=bicubic,'
                   f'pad=1080:1920:(ow-iw)/2:(oh-ih)*0.36:color=0x101114,setsar=1{result}')
        else:
            graph=(f'{src},split[{prefix}bg][{prefix}wide];'
                   f'[{prefix}bg]{_CONTEXT_BG}[{prefix}back];'
                   f'[{prefix}wide]scale=1080:1920:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=bicubic[{prefix}front];'
                   f'[{prefix}back][{prefix}front]overlay=(W-w)/2:(H-h)*0.36,setsar=1{result}')
    return graph,result

def _adaptive_command(source,target,start,length,plan,job,settings,post,force_legacy=False):
    shots=plan.shots
    # Single decode input for static compositions. Multiple independent
    # bounded seeks only for real layout changes, avoiding a split/trim/
    # concat graph buffering an entire 1080 x 1920 video in RAM.
    cmd=['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y']
    separate_audio=len(shots)>1 and job.get('retain_audio') is True
    if separate_audio:
        cmd+=['-ss',f'{start:.6f}','-t',f'{length:.6f}','-threads','1','-i',str(source.resolve())]
    offset=int(separate_audio)
    graphs=[];labels=[]
    early_cfr=not force_legacy and framing.high_frame_rate(source)
    shorts=not force_legacy and job.get("clip_profile")=="YouTube Shorts" and not job.get("_source_hdr")
    for i,shot in enumerate(shots):
        duration=shot.end-shot.start
        cmd+=['-ss',f'{start+shot.start:.6f}','-t',f'{duration:.6f}','-threads','2','-i',str(source.resolve())]
        graph,result=_adaptive_composition(shot,i+offset,i,settings,early_cfr,shorts)
        label=f'[shot{i}]';labels.append(label)
        # The two-frame clone pad covers fractional source frame boundaries;
        # exact trim after CFR normalization prevents temporal gaps or overlap.
        graphs.append(graph + f';{result}fps=30,tpad=stop_mode=clone:stop_duration=0.067,trim=duration={duration:.6f},setpts=PTS-STARTPTS{label}')
    if len(labels)>1:graphs.append(''.join(labels)+f'concat=n={len(labels)}:v=1:a=0[composed]');final='[composed]'
    else:final=labels[0]
    graphs.append(final+post+'[v]')
    cmd+=['-filter_complex_threads',str(worker_threads(4)),'-filter_complex',';'.join(graphs)]
    cmd+=_output_args(job,target,length)
    return cmd

def render(source,target,start,length,cues,job,check=None):
    """Safe fixed filter input; no user-controlled FFmpeg commands or filter strings."""
    crop='Adaptive scene' if job.get('_preserve_sketch') else job.get('crop','Fit with blur')
    ass=target.with_suffix('.ass')
    profile=job.get('clip_profile','Universal')
    settings=publishing.profile_for(profile)
    use=ass_file(ass,cues,start,length,job.get('caption_style','Native'),job.get('hook',''),job.get('disclosure',''),profile,reveal=bool(job.get('_comedy_bit')))
    post=_post_filters(job,settings,ass,use)
    if crop=='Adaptive scene':
        if job.get('_preserve_sketch'):
            scenes=framing.context_plan(length,'Preserve edited scene, graphic text and original composition',bool(job.get('_source_portrait')))
        elif job.get('_source_portrait'):
            scenes=framing.context_plan(length,'preserve portrait source',True)
        else:
            scenes=framing.inspect_adaptive(source,start,length,check,settings['margin'])
        # If the adaptive encoding graph is unsupported for a particular
        # authorized video, keep the video intact via a single whole-source
        # framing pass. Only FFmpeg failures trigger fallback, not cancel/
        # timeout exceptions. An actual source failure is not hidden.
        error=_encode_process(_adaptive_command(source,target,start,length,scenes,job,settings,post),target,length,check)
        if error and (any(s.mode in ('speaker','facecam+context','portrait') for s in scenes.shots) or
                      (profile=='YouTube Shorts' and not job.get('_source_hdr')) or framing.high_frame_rate(source)):
            scenes=framing.context_plan(length,'adaptive encoding fallback; full source retained')
            error=_encode_process(_adaptive_command(source,target,start,length,scenes,job,settings,post,force_legacy=True),target,length,check)
        if error:raise ValueError(error)
        job['_shot_plan']=scenes.public()
        return use,scenes.summary()
    framing_reason=crop
    if crop=='Smart reframe':
        if job.get('_source_portrait'):
            center,framing_reason=None,'preserve portrait source'
        else:center,framing_reason=framing.inspect(source,start,length,check)
        if center is not None:
            vf=f"crop=w='min(iw,ih*9/16)':h='min(ih,iw*16/9)':x='{framing.crop_expression(center)}':y='(ih-oh)/2',scale=1080:1920:flags=bicubic,setsar=1"
        else:crop='Fit' if framing_reason=='preserve portrait source' else 'Fit with blur'
    if crop=='Fill center':
        vf="crop=w='min(iw,ih*9/16)':h='min(ih,iw*16/9)',scale=1080:1920:flags=bicubic,setsar=1"
    elif crop=='Fit':
        vf='scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1'
    elif crop=='Fit with blur':
        vf='split[bg][fg];[bg]scale=180:320:force_original_aspect_ratio=increase:flags=fast_bilinear,crop=180:320,boxblur=9:1,eq=brightness=-0.11:saturation=0.85,scale=1080:1920:flags=fast_bilinear[back];[fg]scale=1080:1920:force_original_aspect_ratio=decrease:flags=bicubic[front];[back][front]overlay=(W-w)/2:(H-h)*0.40,setsar=1'
    elif crop!='Smart reframe':raise ValueError('Unknown crop style')
    # Reduce high-rate input before expensive full-size filters; lower-rate
    # and unknown/VFR inputs keep the existing output normalization.
    fast_rate=framing.high_frame_rate(source)
    if fast_rate:vf='fps=30,'+vf
    vf+=','+post
    cmd=['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-ss',str(start),'-i',str(source.resolve()),'-filter_complex_threads',str(worker_threads(4)),'-filter_complex','[0:V:0]'+vf+'[v]']
    cmd+=_output_args(job,target,length)
    error=_encode_process(cmd,target,length,check)
    if error and fast_rate:
        # No optimization should make an otherwise renderable input fail.
        pos=cmd.index('-filter_complex')+1
        cmd[pos]=cmd[pos].replace('[0:V:0]fps=30,','[0:V:0]',1)
        error=_encode_process(cmd,target,length,check)
    if error:raise ValueError(error)
    return use,framing_reason

def clip_title(cues,start,duration,fallback):
    text=' '.join(t for a,b,t in cues if a>=start-.05 and b<=start+duration+.05)
    words=safe_text(text).split()
    if not words:return fallback
    return (' '.join(words[:13])).rstrip('.,:;')[:100]
