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
def tidy(text): return " ".join(str(text or "").split())

def normalize_cues(cues,duration):
    """Discard invalid timestamps and collapse overlapping verbatim subtitle repeats."""
    clean=[]
    for a,b,t in cues:
        try:a,b=float(a),float(b)
        except (TypeError,ValueError):continue
        if not math.isfinite(a) or not math.isfinite(b):continue
        a=max(0.,a);b=min(duration,b);t=tidy(t)
        if b>a and t:clean.append((a,b,t))
    clean.sort(key=lambda c:(c[0],c[1]))
    out=[]
    for a,b,t in clean:
        # Some caption feeds repeat or extend the same line with overlapping times.
        # Repeated non-overlapping speech is genuine source content; leave it intact.
        if out and out[-1][1] > a and out[-1][2].casefold()==t.casefold():
            prev=out[-1];out[-1]=(prev[0],max(prev[1],b),prev[2]);continue
        out.append((a,b,t))
    return out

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
            # A pause alone does not prove a sentence is finished. For
            # punctuation-free ASR accept only a substantive natural stop
            # that does not end on a connective or dangling article.
            previous=tidy(" ".join(working))
            natural_stop=(a-end>=1.1 and len(words(previous))>=7 and not _END_DEPENDENT.search(previous))
            flush(bool(_COMPLETE.search(working[-1])) or natural_stop)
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

def select(duration,target,count,cues,mode='Highlights',profile='Universal'):
    """Return nonoverlapping variable-duration highlights at or below the target.
    Never claim semantic selection when no meaningful transcript is available.
    Candidate generation and scoring remain bounded for hours-long transcripts.
    """
    duration=float(duration);target=min(float(target),duration)
    if duration<=0 or target<=0 or count<=0:return []
    if mode=='Sequential' or not cues:return sequential(duration,target,count,cues)
    clean=normalize_cues(cues,duration)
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
    # Overlapping supplied cues can have nested ends; use a monotone search
    # envelope so bisect never chooses an impossible endpoint.
    unit_ends=[]
    for s in units:unit_ends.append(max(s.end,unit_ends[-1] if unit_ends else 0.))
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
            # A nested cue must not truncate an earlier spoken unit. Only
            # use the next sentence as an upper bound when it starts after
            # the selected content ends.
            unit_end=unit_ends[k]
            next_start=units[k+1].start if k+1<len(units) else duration
            end=min(max_end,unit_end+.18,max(unit_end,next_start))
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
            hook=bool(_HOOK.search(opener[:100]) or '?' in opener or re.search(r'\b\d+(?:\.\d+)?\b',opener))
            response=' '.join(s.text for s in part[1:])
            response_words=words(response)
            explicit_payoff=bool(_PAYOFF.search(response or opener))
            # A question is useful as a setup only if there is enough
            # following speech for a response; a rhetorical phrase ending
            # in a lone question is not a completed payoff.
            answered=bool('?' in opener and len(response_words)>=6 and part[-1].complete and not part[-1].text.endswith('?'))
            related=bool(terms(opener)&terms(response))
            payoff=explicit_payoff or answered or (len(response_words)>=7 and related and part[-1].complete and not part[-1].text.endswith('?'))
            dependent=bool(_DEPENDENT.search(opener) or re.match(r'^(?:this|that|those|these|he|she|they|it) (?:is|are|was|were|has|have|said|did|does|would|will|can|could)\b',opener,re.I))
            intro=bool(_INTRO.search(opener))
            outro=any(_INTRO.search(s.text) for s in part[1:])
            open_question=part[-1].text.endswith('?') and not (len(part)==1 and explicit_payoff)
            complete=part[-1].complete and not _END_DEPENDENT.search(part[-1].text)
            fillers=len(_FILLER.findall(txt))/max(1,len(tok))
            novelty=len(key)/max(1,len(tok))
            # Short discovery formats favor a dense opening and concise completed payoff.
            # FB/Snap are allowed more context but never pad a completed passage.
            fit=min(1.,length/max(1,target*(.72 if profile in ('TikTok','Instagram Reels') else .78)))
            opener_tokens=words(opener)
            early_hook=bool(_HOOK.search(' '.join(opener_tokens[:7])) or ('?' in opener and len(opener_tokens)<=10))
            quick_open=bool(early_hook or (len(opener_tokens)<=10 and len(terms(opener))>=3 and not dependent))
            quick_score=(6 if profile in ('TikTok','Instagram Reels','YouTube Shorts','Snapchat Spotlight') else 3)*quick_open
            if len(opener_tokens)>22:quick_score-=4
            score=round(quick_score+22*density+12*flow+12*min(1,novelty/.45)+10*fit+14*hook+13*payoff+13*complete+4*(not dependent)-16*dependent-30*intro-16*outro-14*(not complete)-min(12,85*fillers)-12*open_question)
            score=max(0,min(100,score))
            reasons=[]
            if early_hook:reasons.append('immediate source hook')
            elif hook:reasons.append('clear opening hook')
            if payoff:reasons.append('setup and payoff')
            if complete:reasons.append('complete ending')
            if density>=.75:reasons.append('continuous speech')
            if dependent:reasons.append('context-dependent opening')
            if intro or outro:reasons.append('intro/outro language')
            if open_question:reasons.append('unanswered question')
            candidates.append(Highlight(round(start,3),round(length,3),score,', '.join(reasons) or 'speech and vocabulary signals',title_for(opener),txt,key))
    # Distinct topics and disjoint time intervals. Material must be good enough rather than padding to quota.
    selected=[]
    for c in sorted(candidates,key=lambda c:(-(c.score or 0),-c.length,c.start)):
        if (c.score or 0)<55:continue
        if any(c.start<q.start+q.length-.005 and q.start<c.start+c.length-.005 for q in selected):continue
        if any(min(len(c.terms),len(q.terms))>=5 and similarity(c.terms,q.terms)>=.72 for q in selected):continue
        selected.append(c)
        if len(selected)>=count:break
    if selected:return sorted(selected,key=lambda c:c.start)
    # When speech exists but no candidate clears the editorial bar, return
    # one honestly labeled review candidate rather than filling the quota
    # with introductions, filler or passages cut mid-sentence.
    if candidates:
        c=max(candidates,key=lambda c:(c.score or 0,-c.start))
        return [Highlight(c.start,c.length,None,'Low editorial confidence; review manually before posting.',c.title,c.transcript,c.terms)]
    first=sequential(duration,target,1)
    return [Highlight(c.start,c.length,None,'No complete speech moment found; sequential fallback for review.',c.title,c.transcript,c.terms) for c in first]
