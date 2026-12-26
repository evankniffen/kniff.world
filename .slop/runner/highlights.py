"""Explainable, local highlight ranking. Scores are editorial signals, not virality predictions."""
from __future__ import annotations
import bisect
import math
import re
from dataclasses import dataclass, field

_WORD=re.compile(r"[\w']+",re.UNICODE)
_STOP=set("a an the and but or so if then than to of in on at by for with from is are was were be been being it this that these those as i me my you your he she they them we our there have has had do does did can could would should will just really very not no uh um like yeah okay right know".split())
_FILLER=re.compile(r"\b(?:um+|uh+|you know|sort of|kind of|basically|i mean)\b",re.I)
_INTRO=re.compile(r"^(?:hey (?:guys|everyone)|welcome (?:back|to)|what'?s up|thanks for (?:watching|joining)|(?:please )?(?:like and subscribe|subscribe)|before we (?:start|begin))\b",re.I)
_DEPENDENT=re.compile(r"^(?:and\b|but\b|so\b|because\b|which\b|that'?s why\b|as (?:i|we) (?:said|mentioned)|the other one\b|it was\b|they were\b)",re.I)
_HOOK=re.compile(r"\b(?:why|how|what if|what happens|here'?s (?:why|how|the|what)|the (?:problem|reason|mistake|trick|secret|difference)|most people|the key|imagine|instead of|never|turns out|you can)\b",re.I)
_PAYOFF=re.compile(r"\b(?:because|therefore|which means|the result|that means|so (?:you|we|it|the)|instead|in short|the point|here'?s why|that'?s how|finally|the answer|this is why)\b",re.I)
_END_DEPENDENT=re.compile(r"\b(?:and|but|or|because|which|that|to|the|a|an|if|when|then|of|with)\s*[,.!?;:]*$",re.I)
_COMPLETE=re.compile(r"[.!?][\"'”’)]*$")

def words(text): return _WORD.findall(text.lower())
def terms(text): return frozenset(w for w in words(text) if len(w)>2 and w not in _STOP)
def tidy(text): return " ".join(str(text).split())

@dataclass(frozen=True)
class Sentence:
    start:float
    end:float
    text:str
    complete:bool

@dataclass(frozen=True)
class Highlight:
    start:float
    length:float
    score:int | None
    reason:str
    title:str
    transcript:str
    terms:frozenset=field(default_factory=frozenset,repr=False)

def sentences(cues):
    out=[]; working=[]; start=end=0.
    def flush(complete):
        nonlocal working
        if working:out.append(Sentence(start,end,tidy(" ".join(working)),complete));working=[]
    for a,b,text in cues:
        text=tidy(text)
        if not text:continue
        if working and (a-end>.8 or b-start>16):
            flush(bool(_COMPLETE.search(working[-1])) or a-end>.8)
        if not working:start=a;end=b
        else:end=max(end,b)
        working.append(text)
        if _COMPLETE.search(text):flush(True)
    flush(False)
    return out

def title_for(text):
    # Use a source-derived, self-contained opening; never invent a quote.
    clean=tidy(text).strip('“”"')
    tokens=clean.split()
    if not tokens:return ''
    if len(tokens)<=13 and len(clean)<=100:return clean.rstrip('.,:;')
    return " ".join(tokens[:12]).rstrip('.,:;')[:96].rstrip()+'…'

def similarity(a,b):
    return max(len(a&b)/max(1,len(a|b)),len(a&b)/max(1,min(len(a),len(b))))

def sequential(duration,length,count,cues=()):
    return [Highlight(s,min(length,duration-s),None,'Sequential window; no editorial score.','','') for s in (i*length for i in range(count)) if duration-s>=min(3,length)]

def select(duration,target,count,cues,mode='Highlights'):
    """Return nonoverlapping variable-duration highlights at or below the target.
    Never claim semantic selection when no meaningful transcript is available.
    Candidate generation and scoring remain bounded for hours-long transcripts.
    """
    duration=float(duration);target=min(float(target),duration)
    if duration<=0 or target<=0 or count<=0:return []
    if mode=='Sequential' or not cues:return sequential(duration,target,count,cues)
    # Normalize malformed or out-of-range caption cues. Durations are finite.
    clean=[]
    for a,b,t in cues:
        try:a,b=float(a),float(b)
        except (TypeError,ValueError):continue
        if not math.isfinite(a) or not math.isfinite(b):continue
        a=max(0,a);b=min(duration,b)
        if b>a and tidy(t):clean.append((a,b,tidy(t)))
    clean.sort(key=lambda x:(x[0],x[1]))
    if not clean:return sequential(duration,target,count)
    units=sentences(clean)
    if not units:return sequential(duration,target,count)
    # Tiny targets are usually explicit edits; honor duration instead of imposing a narrative minimum.
    if target<=8:
        result=[]
        for s in sequential(duration,target,count):
            text=tidy(' '.join(t for a,b,t in clean if a<s.start+s.length and b>s.start))
            result.append(Highlight(s.start,s.length,None,'Short fixed-length edit.',title_for(text),text,terms(text)))
        return result
    min_len=max(6.,target*.56)
    unit_ends=[s.end for s in units]
    # Do not bridge long dead-air gaps or separate scenes just to reach target duration.
    next_cut=[len(units)-1]*len(units)
    stop=len(units)-1
    for index in range(len(units)-2,-1,-1):
        if units[index+1].start-units[index].end>3.5:stop=index
        next_cut[index]=stop
    candidates=[]
    for i,u in enumerate(units):
        # Permit a few frames of breathing room without entering the previous sentence.
        start=max(0.,u.start-.16,units[i-1].end if i else 0.)
        max_end=min(duration,start+target)
        last=min(next_cut[i],bisect.bisect_right(unit_ends,max_end+1e-6)-1)
        first=max(i,bisect.bisect_left(unit_ends,start+min_len))
        if last<first:
            # A single compact complete thought can be better than padded filler.
            if u.complete and 4<=u.end-start<=target:last=first=i
            else:continue
        # Evaluate near-target and shorter payoff endpoints; not every O(n^2) pair.
        near=bisect.bisect_left(unit_ends,start+target*.80,first,last+1)
        indices={first,last,*range(max(first,last-2),last+1),min(last,near)}
        for k in sorted(indices):
            part=units[i:k+1]
            end=min(max_end,part[-1].end+.18,units[k+1].start if k+1<len(units) else duration)
            length=end-start
            if length<4:continue
            txt=tidy(' '.join(x.text for x in part))
            tok=words(txt);key=terms(txt)
            if len(tok)<7 or not key:continue
            # Coverage of the selected sentence units, not overlapped cue sums.
            covered=0.;cursor=start
            for a in part:
                lo=max(cursor,a.start,start);hi=min(end,a.end)
                if hi>lo:covered+=hi-lo;cursor=hi
            density=min(1.,covered/max(.01,length))
            flow=min(1.,len(tok)/max(1,length)/2.4)
            opener=part[0].text
            hook=bool(_HOOK.search(opener[:180]) or '?' in opener or re.search(r'\b\d+(?:\.\d+)?\b',opener))
            payoff=bool(_PAYOFF.search(' '.join(s.text for s in part[1:] or part)) or (len(part)>=2 and part[-1].complete and not part[-1].text.endswith('?')))
            dependent=bool(_DEPENDENT.search(opener))
            intro=bool(_INTRO.search(opener))
            complete=part[-1].complete and not _END_DEPENDENT.search(part[-1].text)
            fillers=len(_FILLER.findall(txt))/max(1,len(tok))
            novelty=len(key)/max(1,len(tok))
            fit=min(1.,length/max(1,target*.78))
            score=round(22*density+12*flow+12*min(1,novelty/.45)+10*fit+14*hook+13*payoff+13*complete+4*(not dependent)-16*dependent-28*intro-10*(not complete)-min(12,85*fillers)-10*(part[-1].text.endswith('?') and not payoff))
            score=max(0,min(100,score))
            reasons=[]
            if hook:reasons.append('clear opening hook')
            if payoff:reasons.append('setup and payoff')
            if complete:reasons.append('complete ending')
            if density>=.75:reasons.append('continuous speech')
            if dependent:reasons.append('context-dependent opening')
            if intro:reasons.append('intro/outro language')
            candidates.append(Highlight(round(start,3),round(length,3),score,', '.join(reasons) or 'speech and vocabulary signals',title_for(opener),txt,key))
    # Distinct topics and disjoint time intervals. Material must be good enough rather than padding to quota.
    selected=[]
    for c in sorted(candidates,key=lambda c:(-(c.score or 0),-c.length,c.start)):
        if (c.score or 0)<55 and selected:continue
        if any(c.start<q.start+q.length-.005 and q.start<c.start+c.length-.005 for q in selected):continue
        if any(min(len(c.terms),len(q.terms))>=5 and similarity(c.terms,q.terms)>=.72 for q in selected):continue
        selected.append(c)
        if len(selected)>=count:break
    if selected:return sorted(selected,key=lambda c:c.start)
    # Boundary-free caption source. Preserve usefulness without inventing confidence.
    return sequential(duration,target,count)
