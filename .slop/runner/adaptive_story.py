"""Recall-first review candidates for sparse/noisy comedy transcripts.

Prefer complete, self-contained story windows, but never make lexical humor
recognition or speaker punctuation a precondition for rendering review drafts.
All timings use the source cue intervals. A weak cue is not a verified joke.
"""
from __future__ import annotations
import bisect
import math
import re
from collections import defaultdict
from dataclasses import replace
import comedy as c
import highlights as h

_SWITCH = re.compile(r"^(?:moving on(?: to)?\b|next (?:topic|segment|category)\b|on a (?:completely )?different note\b|(?:this (?:episode|video) is|today's episode is) sponsored\b)",re.I)
_SPONSOR = re.compile(r"\b(?:use (?:my|our|the) (?:coupon |promo |discount )?code|(?:link|links) in the description|(?:this|today's) (?:episode|video) is sponsored)\b",re.I)
_PROMPT = re.compile(r"\b(?:tell (?:us|everyone|me) (?:about|what|how|why)|remember when|what happened|you (?:said|mentioned))\b",re.I)

def _prefix(xs):
    out=[0]
    for x in xs:out.append(out[-1]+x)
    return out

def _overlap(a,b):
    return a.start < b.start+b.length-1e-6 and b.start < a.start+a.length-1e-6

def select(duration,target,count,cues,existing=(),focus_at=None):
    """Fill remaining review slots with ranked and non-overlapping passages.

    Pass 1 uses observed sentence/pause boundaries; pass 2 permits whole ASR
    cue edges if no better boundary fits. No cut through a timed cue. A
    caption-poor recording may have unverified sentence edges, flagged for
    review. No fake laughter or computed probability of virality.
    """
    chosen=list(existing)
    if len(chosen)>=count:return chosen[:count]
    clean=h.normalize_cues(cues,duration)
    if not clean:
        # A silent/failed transcript is not a comedy detection result. Offer
        # distributed, unscored previews instead of claiming there are none.
        if focus_at is not None:
            a=max(0.,min(duration-target,focus_at-target*.45))
            return [h._clip(a,min(duration,a+target),None,'No timed speech; inspect this visual candidate.', '', '',flags=('no_transcript','review_required'))]
        slots=min(count,max(1,int(duration/max(1,target))))
        return [h._clip(a,min(duration,a+target),None,'No timed speech; inspect this visual candidate.', '', '',flags=('no_transcript','review_required'))
                for a in ((duration-target)*i/max(1,slots-1) for i in range(slots))]
    speech=h._Speech(clean,cues)
    # Build features on original timed cues; many ASR transcripts have no
    # marked sentences at all. Sentence detection is merely stronger timing
    # evidence, not a requirement for candidate generation.
    spoken,reactions=c._clean_reactions(clean)
    units=h.sentences(spoken,duration)
    sentence_start={round(u.start,5):u for u in units if u.opening_kind!='uncertain'}
    sentence_end={round(u.end,5):u for u in units if u.complete}
    n=len(clean);starts=[a for a,_,_ in clean]; ends=[]
    for _,b,_ in clean:ends.append(max(b,ends[-1] if ends else 0.))
    texts=[t for _,_,t in clean]
    features=[h._features(h.Sentence(a,b,t,h._ends_complete(t))) for a,b,t in clean]
    reaction=[bool(c.REACTION.search(t) or c.REACTION_SPEECH.fullmatch(t.strip())) for t in texts]
    only_reaction=[bool(c.REACTION.search(t) and not c.REACTION.sub('',t).strip(' -\t')) for t in texts]
    prompt=[bool(f.question or c.SETUP_QUESTION.search(t) or _PROMPT.search(t)) for f,t in zip(features,texts)]
    scene=[bool(c.SCENE.search(t)) for t in texts]
    quoted=[bool(c.QUOTE.search(t)) for t in texts]
    turn=[bool(c.TURN.search(t)) for t in texts]
    strong=[bool(x or c.RIDDLE.search(t)) for x,t in zip(reaction,texts)]
    transition=[bool(_SWITCH.search(t) or _SPONSOR.search(t) or f.boilerplate) for t,f in zip(texts,features)]
    # Distinguish real hard transitions from conversational 'so', 'anyway',
    # rapid back-and-forth and changes of nouns. Retain natural laughter gaps.
    last=[n-1]*n;stop=n-1
    for i in range(n-1,-1,-1):
        if i+1<n and (transition[i+1] or transition[i] or starts[i+1]-ends[i]>13.):stop=i
        last[i]=stop
    pt=_prefix(f.tokens for f in features);pf=_prefix(f.fillers for f in features)
    pr=_prefix(strong);pq=_prefix(int(a or b) for a,b in zip(quoted,turn))
    pp=_prefix(prompt);pn=_prefix(int(f.payoff_marker) for f in features)
    # Seek full-sentence openings/closings, pauses, complete cue edges;
    # prefer long contiguous passages (~85–110s at a 120s max).
    lo_len=min(target,max(50.,min(64.,target*.77)))
    ideal=min(target,max(60.,target*.79))
    start_ok=[not speech.crossing(a) and not only_reaction[i] and not transition[i] for i,(a,b,t) in enumerate(clean)]
    end_ok=[not speech.crossing(ends[i]) and not transition[i] and (i+1==n or ends[i]!=ends[i+1]) for i in range(n)]
    good_starts=[i for i in range(n) if start_ok[i] and (round(starts[i],5) in sentence_start or i==0 or starts[i]-ends[i-1]>=.55)]
    good_ends=[i for i in range(n) if end_ok[i] and (round(ends[i],5) in sentence_end or i+1==n or starts[i+1]-ends[i]>=.55 or reaction[i])]
    all_starts=[i for i in range(n) if start_ok[i]]
    all_ends=[i for i in range(n) if end_ok[i]]
    # Keep enough variants in each time bin so greedy choices can't suppress
    # the entire source. Evaluate a fixed set of endings per start.
    anchor_window=max(35.,target*.8)
    def pool(relaxed,minimum):
        si=all_starts if relaxed else good_starts
        ei=all_ends if relaxed else good_ends
        et=[ends[i] for i in ei]
        bins=defaultdict(list)
        for i in si:
            a=starts[i]; hi_t=min(a+target,ends[last[i]])
            if focus_at is not None and (a>focus_at or hi_t<focus_at):continue
            l=bisect.bisect_left(et,max(a+minimum,focus_at or 0))
            r=bisect.bisect_right(et,hi_t+1e-7)
            if l>=r:continue
            ids={l,r-1}
            for t in (a+ideal-10,a+ideal,a+ideal+10,a+target):
                pos=bisect.bisect_left(et,t,l,r)
                ids.update(k for k in (pos-2,pos-1,pos,pos+1) if l<=k<r)
            for ix in ids:
                k=ei[ix];b=ends[k];length=b-a
                if k<i or k>last[i] or length>target+1e-7 or length<=0:continue
                # Include the visible reaction immediately after a joke or
                # a directly attached continuation whenever there is room.
                if k+1<n and starts[k+1]-b<=1.2 and not transition[k+1]:
                    if only_reaction[k+1] or h._CONTINUES.search(texts[k+1]):
                        if ends[k+1]<=a+target and end_ok[k+1] and k+1<=last[i]:
                            k+=1;b=ends[k];length=b-a
                        else:continue
                tokens=pt[k+1]-pt[i]
                if tokens<max(4,length*.30):continue
                atomic_open=round(a,5) in sentence_start
                atomic_end=round(b,5) in sentence_end
                prior_gap=a-ends[i-1] if i else 3.
                post_gap=starts[k+1]-b if k+1<n else max(0,duration-b)
                # Recover prior context when a response follows an actual
                # question/scene marker. Penalize starting after that prompt.
                prior_context=False
                if i and prior_gap<3 and not transition[i-1]:
                    prev=max(0,bisect.bisect_left(starts,a-20))
                    prior_context=any(prompt[j] and a-ends[j]<=12 and not any(transition[j:i]) for j in range(max(prev,i-5),i))
                dep=features[i].dependent or features[i].weak or bool(c.REFERENT.search(texts[i]))
                context=max(0, min(100,50+14*atomic_open+17*int(prompt[i] or scene[i])+9*min(1,prior_gap)-20*dep-25*prior_context))
                ending=max(0,min(100,48+26*atomic_end+15*min(1,post_gap)+10*strong[k]-24*features[k].question))
                if not relaxed and (prior_context or dep and prior_gap<.3 and not prompt[i] and not scene[i]):continue
                rc=pr[k+1]-pr[i]; dialogue=pq[k+1]-pq[i]; content=pn[k+1]-pn[i]
                pace=min(100,max(0,55+min(28,tokens/max(length,1)*10)-min(20,100*(pf[k+1]-pf[i])/max(tokens,1))))
                fit=max(0,1-abs(length-ideal)/max(20.,target*.45))
                # Never let lexical humor score override context or ending,
                # but reward observed reaction and conversational variation.
                score=.31*context+.26*ending+.16*pace+17*fit+min(11,rc*4)+min(6,dialogue)+min(4,content)+min(3,pp[k+1]-pp[i])
                bucket=bins[int(a/anchor_window)]
                item=(score,i,k,context,ending,pace,atomic_open,atomic_end,prior_context)
                bucket.append(item)
                if len(bucket)>40:
                    bucket.sort(reverse=True);del bucket[24:]
        return sorted((row for bucket in bins.values() for row in bucket),reverse=True)
    def add_candidates(relaxed,minimum):
        for rank,i,k,context,ending,pace,atomic_open,atomic_end,prior_context in pool(relaxed,minimum):
            a,b=starts[i],ends[k]
            timing=speech.padded(a,b,duration,target,ends[i-1] if i else 0.)
            if not timing:continue
            a,b=timing
            if focus_at is not None and not a<=focus_at<=b:continue
            if any(a<q.start+q.length-1e-6 and b>q.start+1e-6 for q in chosen):continue
            excerpt=h.tidy(' '.join(texts[i:k+1])); terms=h.terms(excerpt)
            # Only exact duplicated dialogue or very nearly identical
            # transcripts are duplicates; shared subject words aren't.
            if any(terms and len(terms)>=8 and len(terms&q.terms)/max(1,len(terms|q.terms))>.90 for q in chosen):continue
            flags=['adaptive_review_candidate','comedy_not_verified','review_required']
            if not atomic_open or not atomic_end:flags.append('sentence_edges_unverified')
            if prior_context or context<56:flags.append('check_preceding_context')
            if ending<60:flags.append('check_ending')
            boundary,edge_flags=speech.confidence(starts[i],ends[k],'punctuation' if atomic_open else 'uncertain','punctuation' if atomic_end else 'unknown')
            flags.extend(edge_flags)
            signals={'context':round(context),'boundary':boundary,'pacing':round(pace),'hook':min(100,round(context))}
            # Do not label structural turns as verified comic beats; no
            # 'comedy' axis for fallback guesses, so metadata remains honest.
            reason='Ranked source passage with surrounding dialogue; comedy and ending require review'
            chosen.append(h._clip(a,b,min(76,max(1,round(rank))),reason,h.title_for(texts[i]),excerpt,boundary,flags,signals))
            if len(chosen)>=count:break
    add_candidates(False,lo_len)
    if len(chosen)<count:add_candidates(True,lo_len)
    # Shorter genuine passages only after searching the full source for
    # long ones. Avoid tiny clips/filler on ordinary long videos.
    if len(chosen)<count:add_candidates(False,min(lo_len,max(12.,min(42.,target*.45,duration*.6))))
    if len(chosen)<count:add_candidates(True,min(lo_len,max(5.,min(32.,target*.32,duration*.5))))
    return sorted(chosen,key=lambda q:q.start)
