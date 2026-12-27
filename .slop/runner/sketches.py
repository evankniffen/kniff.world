"""Detect complete edited bits, parody advertisements and performed scenes.

A separate candidate lane from conversational comedy. Source dialogue, true
timed captions and low-resolution keyframes give complementary evidence.
No semantic model or visual classifier can certify a joke, sponsorship or
performance; uncertain candidates carry explicit review flags.
"""
from __future__ import annotations
import bisect
import math
import re
import subprocess
import tempfile
import time
from collections import OrderedDict
from dataclasses import dataclass, replace
from pathlib import Path

import comedy as c
import highlights as h

INTRO=re.compile(r"\b(?:roll (?:the |our |that )?(?:clip|ad|advert|commercial|sketch|tape)|"
 r"(?:cut|switch) to (?:the |our |a |another |this )?(?:clip|commercial|ad|advert|sketch|scene|character|tape)|"
 r"(?:a (?:quick |special )?(?:word|message) from (?:our|the) sponsor)|"
 r"(?:we|i) (?:made|filmed|recorded|shot|created|wrote|have|prepared) (?:an? |this |our |the )?(?:(?:fake|mock|parody|ridiculous|terrible|little|special|new|silly) )?(?:ad(?:vertisement)?|commercial|sketch|skit|bit|infomercial)|"
 r"(?:here(?:'s| is)|time for|now for|let'?s (?:do|play|watch|see|run|show)) (?:the |our |a |this |an )?(?:(?:fake|mock|parody|ridiculous|little|special|new) )?(?:commercial|advertisement|ad break|sketch|skit|bit|infomercial)|"
 r"(?:let'?s|just) pretend\b|(?:imagine|picture) (?:you(?:'re| are)|this scene|a world)|"
 r"(?:let'?s|we should) (?:act|reenact|re-enact) (?:it|that|this) out|"
 r"(?:i(?:'ll| will) be|you(?:'ll| will) be) the (?:host|customer|doctor|judge|salesperson|reporter|character)|"
 r"(?:fake|mock|parody|spoof|satirical) (?:commercial|advertisement|ad|news|infomercial|sketch|trailer)|"
 r"(?:welcome to|live from) (?:our |the )?(?:fake|mock|satirical) (?:news|show|broadcast))\b",re.I)
PARODY=re.compile(r"\b(?:fake (?:ad(?:vertisement)?|commercial|sponsor|news|product|infomercial)|"
 r"(?:parody|spoof|satir(?:e|ical)|mockumentary|sketch|skit|roleplay|role.play)|"
 r"(?:not (?:a|an|our) real (?:sponsor|ad|product|commercial)|not an actual (?:sponsor|ad|commercial)|not a paid (?:ad|promotion))|"
 r"(?:let'?s|just) pretend|(?:act|reenact|re-enact) (?:it|this|that) out|"
 r"(?:fictional|made.up|imaginary) (?:product|company|sponsor|character|commercial))\b",re.I)
PITCH=re.compile(r"\b(?:are you (?:tired|sick|fed up) of|do you ever wish|have you ever wished|"
 r"introducing|for (?:just|only) (?:\$|[0-9]|one|two|three|four|five|nine)|"
 r"(?:call|order|buy|act|get yours) now|limited time (?:offer|only)|"
 r"(?:available|sold) (?:now|exclusively|wherever)|money.back guarantee|"
 r"but wait[,. ]+there'?s more|operators are standing by|"
 r"side effects (?:include|may include)|terms and conditions|ask your (?:doctor|dentist)|"
 r"the (?:world'?s|only|first) (?:ever |and only )?(?:product|device|service|solution|machine)|(?:this|our) (?:product|patented|revolutionary)|"
 r"commercial break|(?:today'?s|our) (?:sponsor|ad)|brought to you by)\b",re.I)
RETURN=re.compile(r"\b(?:(?:and |okay[, ]+|all right[, ]+|anyway[, ]+|now |right[, ]+)*(?:back to|return to|welcome back to) (?:the |our |today'?s )?(?:show|podcast|video|conversation|episode|game|stream|story|discussion|interview|studio|desk)|"
 r"(?:now |okay[, ]+|anyway[, ]+)*(?:back to what|back to where|back to talking about)|"
 r"(?:end|conclusion) of (?:the|our|that) (?:sketch|commercial|skit|bit|infomercial)|"
 r"that (?:was|concludes) (?:our |the |that )?(?:(?:fake|mock|parody|ridiculous|silly|terrible|little) )?(?:commercial|advertisement|ad|sketch|skit|bit|infomercial)|"
 r"and we'?re back)\b",re.I)
CLOSING=re.compile(r"\b(?:this (?:has been|was) (?:an? |the |our )?(?:message|presentation|commercial|sketch)|"
 r"thank you for (?:shopping|watching|your business)|and remember[,. ]|"
 r"not available (?:in stores|anywhere)|(?:offer|sale) (?:ends|expires)|"
 r"please do not (?:actually |try)|(?:terms and conditions|some restrictions) apply|"
 r"call now|order now|operators are standing by)\b",re.I)
PERFORMANCE=re.compile(r"\b(?:breaking news|live on the scene|ladies and gentlemen|"
 r"welcome to the (?:show|news|trial|court|stage)|your honor|"
 r"good (?:morning|evening),? (?:viewers|everyone|citizens)|"
 r"(?:on today's|in tonight's) (?:show|news|episode)|"
 r"our (?:top story|correspondent)|this is (?:your|the) (?:host|captain|reporter|announcer)|"
 r"(?:as the|i am the|i'm the) (?:customer|host|judge|doctor|salesperson|reporter|character))\b",re.I)
PAID=re.compile(r"\b(?:paid (?:promotion|partnership|advertisement)|"
 r"thanks? (?:so much )?to [\w -]{1,50} for sponsoring|thank (?:our|the) sponsor|"
 r"(?:this|today'?s) (?:video|episode|show|podcast) is sponsored by|"
 r"(?:use|enter|apply) (?:my|our|the) (?:promo |discount |coupon )?code|"
 r"(?:check|click|follow|use) (?:the|my|our) link in (?:the |my |our )?description|"
 r"affiliate link|commission on (?:your|qualifying) purchases)\b",re.I)
CHAPTER=re.compile(r"^(?:moving on (?:to|from)|next (?:topic|segment|question)|on a (?:completely )?different note)\b",re.I)
REACTION_AFTER=re.compile(r"^(?:\[laughter\]|\(laughter\)|that was (?:ridiculous|insane|incredible|hilarious|terrible)|"
 r"what (?:was|is) that|i can'?t believe|oh my god|no way)\b",re.I)

@dataclass(frozen=True)
class Event:
    kind:str
    start:float
    end:float
    first:int
    last:int
    text:str

@dataclass(frozen=True)
class VisualIsland:
    before:float  # last sample resembling the main scene
    entry:float   # first unlike sample
    exit:float    # last unlike sample
    after:float   # first return sample
    contrast:float

def events(clean):
    # Match phrases across short word-timed cue groups, e.g. "and now for"
    # ... "a word from" ... "our sponsor". Do not infer a broken cue's time
    # from character position: map matches to actual enclosing cue edges.
    parts=[];starts=[];pos=0
    for a,b,t in clean:
        starts.append(pos);parts.append(t);pos+=len(t)+1
    text=' '.join(parts)
    out=[]
    for kind,pattern in [('intro',INTRO),('parody',PARODY),('pitch',PITCH),('return',RETURN),('closing',CLOSING),('performance',PERFORMANCE),('paid',PAID)]:
        for m in pattern.finditer(text):
            i=max(0,bisect.bisect_right(starts,m.start())-1)
            k=max(i,bisect.bisect_right(starts,max(m.start(),m.end()-1))-1)
            if k-i>12 or clean[k][1]-clean[i][0]>28 or any(clean[j][0]-clean[j-1][1]>3.0 for j in range(i+1,k+1)):continue
            out.append(Event(kind,clean[i][0],clean[k][1],i,k,m.group(0)))
    return sorted(out,key=lambda e:(e.start,e.end,e.kind))

def _signature(frame):
    # A low-dimensional layout + color distribution, rather than raw pixels.
    # Downsampling is sufficient for large editorial appearance shifts and
    # robust to normal single-frame movements. No face identity tracking.
    import numpy as np
    x=np.asarray(frame,dtype='float32')/255.
    grid=x.reshape(6,9,8,12,3).mean(axis=(1,3)).reshape(-1)
    hist=np.concatenate([np.histogram(x[:,:,k],bins=8,range=(0,1))[0]/(x.shape[0]*x.shape[1]) for k in range(3)])
    return np.concatenate([grid,hist]).astype('float32')

def _distance(a,b):
    import numpy as np
    return float(.68*np.mean(np.abs(a[:-24]-b[:-24]))+.32*np.sum(np.abs(a[-24:]-b[-24:]))/6)

def visual_islands(samples,target=180.):
    """A -> different scene(s) -> A, with stable before/after evidence.
    B can be a montage. A distinct shot alone is not a joke.
    """
    import numpy as np
    if len(samples)<5:return []
    times=[x[0] for x in samples];signatures=[x[1] for x in samples]
    out=[];n=len(samples)
    for i in range(2,n-2):
        if times[i]-times[i-1]>13:continue
        if _distance(signatures[i-2],signatures[i-1])>.17:continue
        base=(signatures[i-2]+signatures[i-1])*.5
        if _distance(base,signatures[i])<.24:continue
        if _distance(base,signatures[i+1])<.20:continue
        stop=bisect.bisect_right(times,times[i]+min(180.,target)+12)
        for j in range(i+2,min(stop,n-1)):
            if times[j]-times[j-1]>13:break
            elapsed=times[j]-times[i]
            if elapsed<8:continue
            if _distance(base,signatures[j])>.155:continue
            if _distance(base,signatures[j+1])>.19:continue
            d=[_distance(base,q) for q in signatures[i:j]]
            if sum(z>=.19 for z in d)/len(d)<.80:break
            if min(d[0],d[-1])<.20:break
            out.append(VisualIsland(times[i-1],times[i],times[j-1],times[j],float(np.median(d))))
            break
    # Multiple candidate starts within a single transition must not yield
    # duplicated fragments. Favor observed strong contrast, shorter brackets.
    kept=[]
    for q in sorted(out,key=lambda x:(-x.contrast,x.after-x.before,x.before)):
        if any(q.before<z.after and z.before<q.after for z in kept):continue
        kept.append(q)
    return sorted(kept,key=lambda x:x.before)

_visual_cache=OrderedDict()
def inspect(source,start,length,target,checkpoint=None,source_hash=None,budget=18.):
    """Bounded FFmpeg keyframe-only analysis; no second full-frame decode.
    Real keyframe presentation timestamps, never fabricated uniform timings.
    If sampling fails, continue transcript-only rather than failing the job.
    """
    if length<18:return []
    key=(source_hash,round(start,4),round(length,4)) if source_hash else None
    if key and key in _visual_cache:
        _visual_cache.move_to_end(key)
        return visual_islands(_visual_cache[key],target)
    try:import numpy as np
    except ImportError:return []
    fps_step=max(1.0,length/600.)
    deadline=time.monotonic()+max(2.,min(35.,budget))
    with tempfile.TemporaryDirectory(prefix='slop-sketch-') as tmp:
        raw=Path(tmp)/'samples.rgb';log=Path(tmp)/'times.log'
        # Keyframe-only decoding is a lightweight optional pass. The actual
        # video encoding still uses precise input timestamps and source frames.
        graph=f"select='isnan(prev_selected_t)+gte(t-prev_selected_t,{fps_step:.6f})',scale=96:54:flags=fast_bilinear,format=rgb24,showinfo"
        args=['ffmpeg','-nostdin','-hide_banner','-loglevel','info','-y','-ss',f'{start:.6f}','-skip_frame','nokey','-threads','2','-i',str(Path(source).resolve()),'-t',f'{length:.6f}',
              '-map','0:V:0','-an','-sn','-vf',graph,'-fps_mode','vfr','-c:v','rawvideo','-threads:v','1','-f','rawvideo',str(raw)]
        with log.open('wb') as lf:
            try:proc=subprocess.Popen(args,stdout=subprocess.DEVNULL,stderr=lf)
            except OSError:return []
            try:
                while proc.poll() is None:
                    if checkpoint:checkpoint()
                    if time.monotonic()>deadline or raw.exists() and raw.stat().st_size>96*54*3*700 or log.stat().st_size>2*1024*1024:return []
                    time.sleep(.1)
                if proc.returncode:return []
            finally:
                if proc.poll() is None:
                    proc.terminate()
                    try:proc.wait(timeout=2)
                    except subprocess.TimeoutExpired:proc.kill();proc.wait()
        if not raw.exists():return []
        timestamps=[float(t) for t in re.findall(r'\bn:\s*\d+[^\n]*?\bpts_time:\s*([-+0-9.eE]+)',log.read_text(encoding='utf-8',errors='replace'))]
        data=raw.read_bytes();size=96*54*3
        if len(data)%size or len(data)//size!=len(timestamps):return []
        samples=[]
        for j,t in enumerate(timestamps):
            if not math.isfinite(t) or t<0 or t>=length or samples and t<=samples[-1][0]:continue
            frame=np.frombuffer(data,dtype=np.uint8,count=size,offset=j*size).reshape(54,96,3)
            samples.append((t,_signature(frame)))
        if key:
            _visual_cache[key]=samples
            while len(_visual_cache)>4:_visual_cache.popitem(last=False)
        return visual_islands(samples,target)

def select(duration,target,count,cues,islands=(),focus_at=None):
    clean=h.normalize_cues(cues,duration)
    if not clean or target<8 or count<1:return []
    ev=events(clean);evtimes=[e.start for e in ev]
    speech=h._Speech(clean,cues);units=h.sentences(clean,duration)
    cue_starts=[a for a,b,t in clean];cue_ends=[b for a,b,t in clean]
    begins=[u.start for u in units if u.opening_kind!='uncertain']
    ends=[u.end for u in units if u.complete]
    def nearby(a,b):
        return ev[bisect.bisect_left(evtimes,a):bisect.bisect_right(evtimes,b)]
    def edge(t,left):
        # Never clip through a source cue. Use silence or the nearest
        # enclosing word-group; allow bounded complete-sentence expansion.
        if speech.crossing(t):
            i=bisect.bisect_left(speech.starts,t)-1
            t=speech.starts[i] if left else speech.ends[i]
        seq=begins if left else ends
        pos=bisect.bisect_right(seq,t+1e-7)-1 if left else bisect.bisect_left(seq,t-1e-7)
        if 0<=pos<len(seq):
            z=seq[pos]
            if abs(t-z)<=3.5 and not speech.crossing(z):t=z
        return min(duration,max(0.,t))
    def context(a):
        # Include a preceding explicit prompt, not an unrelated prior topic.
        possible=[e for e in nearby(max(0.,a-20),a+.8) if e.kind=='intro' and e.start<=a+.8]
        if possible:a=min(a,possible[-1].start)
        k=max(0,bisect.bisect_left(cue_starts,a)-1)
        if k>=0 and a-cue_ends[k]<=2.2 and 0<=a-cue_starts[k]<=9:
            prior=clean[k][2]
            if h._question(prior) and re.search(r"\b(?:commercial|sponsor|sketch|bit|pretend|ad|character)\b",prior,re.I):a=min(a,cue_starts[k])
        return edge(a,True)
    def close(b,return_event=None):
        if return_event:
            # A short 'that was our ...' reaction is part of the bit;
            # 'now back to the podcast' is a boundary, not the next topic.
            if re.match(r"that (?:was|concludes)|end of",return_event.text,re.I):b=max(b,return_event.end)
            else:
                b=min(b,return_event.start)
                # Do not absorb the next main-program sentence.
                if speech.crossing(b):b=speech.starts[bisect.bisect_left(speech.starts,b)-1]
                return b
        # After the closing payoff preserve a short genuine immediate reaction.
        k=bisect.bisect_left(cue_starts,b-.25)
        if k<len(clean) and 0<=cue_starts[k]-b<=2.2 and (c.REACTION.search(clean[k][2]) or REACTION_AFTER.search(clean[k][2]) or c.REACTION_SPEECH.fullmatch(clean[k][2].strip())):
            b=max(b,clean[k][1])
        return edge(b,False)
    candidates=[]
    def candidate(a,b,visual,why,return_event=None,explicit_start=False):
        a=context(a);b=close(b,return_event)
        if b-a<8 or b-a>target+1e-7 or focus_at is not None and not a<=focus_at<=b:return
        if speech.crossing(a) or speech.crossing(b):return
        items=nearby(a,b)
        explicit=any(e.kind=='parody' for e in items)
        pitch=sum(e.kind=='pitch' for e in items)
        role=sum(e.kind=='performance' for e in items)
        paid=any(e.kind=='paid' for e in items)
        if paid and not explicit:return # real sponsor/read ambiguous; never prioritize as parody
        start_anchor=any(e.kind=='intro' and e.start<=a+22 for e in items)
        # A normal story with a visual cutaway is not enough. Require a
        # performed context (or play-acting/pitch language) plus paired edges.
        performed=bool(explicit or pitch>=2 or role>=2 or start_anchor)
        # Strong A→B→A cutaways are also worth reviewing when the words
        # are ordinary or ASR lacks role-play markers; lower priority than
        # established spoken comedy, never a verified sketch.
        if not performed and not visual:return
        if not explicit and not visual and not (start_anchor and (role>=2 or pitch>=2) and return_event):return
        if not visual and not return_event and why!='explicit ending':return
        if not visual and not explicit and not return_event:return
        if pitch>=2 and not explicit:
            # A clearly bounded commercial-style segment, but comedy/real
            # sponsorship cannot be inferred from appearance alone.
            kind='ad_style_bit';label='Complete ad-style segment candidate; confirm parody vs sponsorship'
        elif explicit:
            kind='parody_or_sketch';label='Complete parody/sketch candidate with source setup and ending'
        elif performed:
            kind='performed_scene';label='Complete performed scene candidate; confirm comedic intent'
        else:
            kind='edited_cutaway';label='Bounded edited cutaway; inspect the full scene for comedic intent'
        flags=[kind,'review_required']
        flags.append('visual_return_detected' if visual else 'transcript_bit_boundaries')
        if not explicit:flags.append('comedy_not_verified')
        if pitch>=2 and not explicit:flags.append('commercial_context_unverified')
        if paid:flags.append('check_sponsorship_context')
        if visual:flags.append('verify_visual_boundary')
        spoken=h.tidy(' '.join(t for x,y,t in clean if x>=a-1e-7 and y<=b+1e-7))
        if len(h.words(spoken))<8:return
        # Keep title premise inside the first spoken dialogue, avoiding the
        # actual closing line. All public text comes from the source.
        first=next((t for x,y,t in clean if x>=a-1e-7 and y<=b+1e-7 and not c.REACTION.fullmatch(t)), '')
        setup=next((e for e in items if e.kind=='intro' and e.start<=a+20),None)
        if setup:
            first=' '.join(clean[k][2] for k in range(setup.first,min(setup.last+1,len(clean))))
        bc,edge_flags=speech.confidence(a,b,'punctuation' if any(abs(x-a)<.02 for x in begins) else 'pause',
            'punctuation' if any(abs(x-b)<.02 for x in ends) else 'pause')
        flags.extend(edge_flags)
        score=99 if explicit and visual else 97 if explicit else 94 if visual and performed else 87 if performed else 78
        axes={'context':90 if start_anchor else 79,'boundary':bc,'pacing':min(96,72+min(20,pitch*3+role*4)),'hook':88 if start_anchor else 75,'payoff':86}
        # Explicit parody/role-play language is evidence of intent, not a
        # guarantee of laughter. For uncertain slots keep comedy unverified.
        if explicit:axes['comedy']=91
        reason=label+'; '+why+('; visual style changes and returns' if visual else '')
        candidates.append(h._clip(a,b,score,reason,h.title_for(first),spoken,bc,flags,axes))
    # A->B->A islands preserve the performance even if no transcript says
    # "end of sketch." A nearby explicit return can tighten the exit.
    for v in islands:
        intro=next((e for e in reversed(nearby(max(0,v.before-18),v.entry+4)) if e.kind=='intro'),None)
        before=min(v.before,intro.start) if intro else v.before
        outro=next((e for e in nearby(max(v.exit-2,v.entry+8),v.after+4) if e.kind=='return'),None)
        after=v.after
        candidate(before,after,True,'bounded visual island',outro)
    # Transcript-first candidates work without the optional visual pass.
    # Search the next actual return/closure within the cap, never a random
    # fixed-duration endpoint after an ad keyword.
    active_until=-1.
    for e in ev:
        if e.kind!='intro' or e.start<active_until-1e-6:continue
        a=e.start
        rows=nearby(a,min(duration,a+target))
        # A 'that was the commercial' or 'and we're back' line can
        # itself be a joke inside a staged advertisement. Prefer an
        # actual return to the host/program; short apparent endings are
        # not usable when the performance continues to a later return.
        later=nearby(a,min(duration,a+max(target,360.)))
        exits=[x for x in later if x.kind=='return' and x.start>=e.end+5]
        definite=[x for x in exits if not any(CHAPTER.search(clean[j][2]) for j in range(e.last+1,x.first)) and re.search(r"\b(?:back to|return to|welcome back to) (?:the |our |today'?s )?(?:show|podcast|video|conversation|episode|game|stream|story|discussion|interview|studio|desk)\b",x.text,re.I)]
        if definite:
            x=definite[0];active_until=x.start
            # "That was our fake commercial" immediately before a true
            # transition is part of the bit, and all follow-ups are kept.
            candidate(a,x.start,False,'explicit return to the main video',x,True)
            continue
        soft=[x for x in exits if x.start<=a+target and not any(z.kind in ('intro','pitch','performance') and x.end+.1<z.start<min(x.end+15,a+max(target,360.)) for z in later)]
        if soft:
            x=soft[-1];active_until=x.end;candidate(a,x.start,False,'transcript closing or return candidate',x,True)
            continue
        explicit=any(x.kind=='parody' for x in rows)
        if explicit:
            # End-of-pitch phrases on their own do not certify the ending.
            # Demand trailing pause/next segment/source end and no more
            # pitch or character lines immediately after.
            for x in reversed([x for x in rows if x.kind=='closing' and x.start>=e.end+5]):
                nextidx=x.last+1
                gap=(cue_starts[nextidx]-x.end if nextidx<len(clean) else duration-x.end)
                if (gap>=1.2 or nextidx<len(clean) and CHAPTER.match(clean[nextidx][2]) or nextidx>=len(clean)) and not any(z.kind in ('pitch','performance','intro') and x.end+.1<z.start<x.end+8 for z in rows):
                    candidate(a,x.end,False,'explicit ending',None,True);break
    result=[]
    for q in sorted(candidates,key=lambda z:(-z.score,-z.length,z.start)):
        if any(q.start<o.start+o.length-1e-7 and o.start<q.start+q.length-1e-7 for o in result):continue
        result.append(q)
        if len(result)>=count:break
    return sorted(result,key=lambda q:q.start)
