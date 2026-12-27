"""Long, contiguous story arcs: setup, escalating exchanges, resolution.

Source captions/word timing and actual reaction evidence only. No predicted
view count, invented jokes, audio, reordered speech, or unrelated compilation.
Bounded endpoint search rather than all possible sentence-window pairs.
"""
from __future__ import annotations
import bisect
import math
import re
from collections import defaultdict
from dataclasses import replace
import comedy as c
import highlights as h

MAX_WINDOW_UNITS=96
MAX_ENDPOINTS=18
MIN_LONG=50.
# Explicit informational progression, in addition to existing causal/results
# markers. A generic "and then" or laughter word alone is not an info payoff.
_INFORMATION=re.compile(r"\b(?:for example|the (?:reason|difference|point|answer|result|problem) (?:is|was)|"
    r"that(?:'s| is) (?:why|how|because)|which means|this means|because|"
    r"(?:i|we) (?:learned|realized|discovered|found out)|the trick (?:is|was)|"
    r"(?:instead|actually) (?:we|you|i|the)|according to|the evidence|"
    r"it works (?:by|because)|in the end|as a result)\b",re.I)
_CONCLUSION=re.compile(r"\b(?:in the end|finally|the (?:point|reason|answer|result|lesson) (?:is|was)|"
    r"that(?:'s| is) (?:why|how)|we (?:learned|found|fixed|finished|realized)|"
    r"i (?:learned|found|realized|fixed|finished)|so (?:now|we learned|the result))\b",re.I)

def _prefix(values):
    out=[0]
    for x in values:out.append(out[-1]+x)
    return out

def _span(prefix,i,k):return prefix[k+1]-prefix[i]

def _overlap(a,b):return a.start<b.start+b.length-1e-7 and b.start<a.start+a.length-1e-7

def _dedup_candidates(candidates,count):
    """High-quality first, with strict non-overlap and transcript dedup."""
    out=[]
    for x in sorted(candidates,key=lambda x:(-(x.score or 0),-len(x.beat_timeline),-x.length,x.start)):
        if any(_overlap(x,y) for y in out):continue
        if any(min(len(x.terms),len(y.terms))>=8 and h.similarity(x.terms,y.terms)>=.82 for y in out):continue
        out.append(x)
        if len(out)>=count:break
    return sorted(out,key=lambda x:x.start)

def _short_exception(duration,target,count,cues,mode,profile,strategy,pool=None):
    """If no viable sustained arc exists, return at most one honest fallback.

    A short source or explicit short/sequential request remains backward
    compatible. A long source is not silently split into a pile of tiny clips.
    """
    old=(c.select(duration,target,min(4,count),cues,mode,profile,strategy)
         if pool is None else pool)
    if not old:return []
    if duration<MIN_LONG:return old[:count]
    best=max(old,key=lambda q:((q.score or 0)+min(q.length,52)*.48,q.length,-q.start))
    return [replace(best,reason=best.reason+'; no safe sustained arc found — shorter review exception',
                    quality_flags=tuple(dict.fromkeys(('short_story_exception','review_required',*best.quality_flags)))[:8])]

def select(duration,target,count,cues,mode='Highlights',profile='YouTube Shorts',strategy='Best moments'):
    """Target duration is a hard ceiling; prefer natural 60–90s arcs.

    Default cap 90s, ideal ~74s; explicit 50–180s caps respected. Only use
    contiguous source intervals, preserve complete setup/answer/reaction edges.
    For long sources with no sustained candidate, mark a short exception
    instead of pretending padding or missing context is a long story.
    """
    try:duration=float(duration);target=float(target);count=min(20,int(count))
    except (TypeError,ValueError,OverflowError):return []
    if not math.isfinite(duration) or not math.isfinite(target) or count<1 or duration<=0 or target<=0:return []
    if mode!='Highlights' or target<MIN_LONG or duration<MIN_LONG:
        return c.select(duration,min(target,duration),count,cues,mode,profile,strategy)
    if strategy not in ('Best moments','More clips'):raise ValueError('Unknown clipping strategy.')
    target=min(180.,target,duration)
    preferred=min(100.,max(60.,target*.84),target)
    minimum=min(target,max(43.,min(60.,target*.84)))
    clean=h.normalize_cues(cues,duration)
    if not clean:
        return [replace(q,quality_flags=tuple(dict.fromkeys(('no_transcript','review_required',*q.quality_flags))))
                for q in h.sequential(duration,target,count)]
    spoken,reactions=c._clean_reactions(clean)
    units=h.sentences(spoken,duration)
    if not units:return []
    features=[h._features(u) for u in units]
    stories=[h._story_unit(f) for f in features]
    roots=[s.anchors for s in stories]
    n=len(units);speech=h._Speech(clean,cues)
    ends=[]
    for u in units:ends.append(max(u.end,ends[-1] if ends else 0.))
    starts=[u.start for u in units]
    bad=[f.boilerplate or bool(c.ADMIN.search(u.text) or c.NEXT.search(u.text) or s.deferred)
         or not u.complete or u.opening_kind=='uncertain' for u,f,s in zip(units,features,stories)]
    reaction=[bool(c.REACTION_SPEECH.fullmatch(u.text.strip())) for u in units]
    scene=[bool(c.SCENE.search(u.text)) for u in units]
    quote=[bool(c.QUOTE.search(u.text)) for u in units]
    ref=[bool(c.REFERENT.search(u.text)) for u in units]
    tag=[bool(c.TAG.search(u.text)) for u in units]
    turns=[bool(c.TURN.search(u.text)) for u in units]
    # Reaction intervals are kept only if connected to actual adjacent speech.
    # Prefix arrays make gap checks and duration scoring inexpensive.
    react_starts=[a for a,b in reactions]
    after=[u.end for u in units]
    for k,u in enumerate(units):
        limit=starts[k+1] if k+1<n else duration
        j=bisect.bisect_left(react_starts,u.start)
        for a,b in reactions[j:j+8]:
            if a>min(u.end+1.65,limit+1e-7):break
            if b>=u.end-.05:after[k]=max(after[k],b)
    # Hard topic breaks: explicit transitions, disconnected new scenes, long
    # gaps not occupied by source reactions, interrupted sentence boundaries.
    break_before=[True]*n
    links=[1.]*n
    for k in range(1,n):
        f=features[k];prior=features[k-1]
        gap=starts[k]-after[k-1]
        recent=set().union(*roots[max(0,k-5):k])
        related=bool(roots[k]&recent)
        bridge=f.bridge or f.payoff_marker or tag[k] or quote[k] or ref[k] or reaction[k] or stories[k].answer
        reply=prior.question and not f.question
        disconnect=(scene[k] and not related and not quote[k] and not ref[k] and not tag[k] and not reply)
        # A new question with a new topic after a resolved pause is not
        # automatically a follow-up merely because it's in the same podcast.
        new_question=(f.question and f.opening>=75 and not related and not bridge and not reply
                      and gap>=1.3 and not reaction[k-1] and after[k-1]<=units[k-1].end+.25)
        break_before[k]=bool(bad[k] or bad[k-1] or gap>3.75 or disconnect or new_question)
        links[k]=1. if related else .86 if bridge or reply else .4
    last_in_region=[n-1]*n
    stop=n-1
    for k in range(n-1,-1,-1):
        if k+1<n and break_before[k+1]:stop=k
        last_in_region[k]=stop
    # Reuse the existing comic detector once. Do not pick the strongest
    # short independently: index the distinct timed payoff events instead.
    raw,blocked=c.select(duration,target,count,cues,mode,profile,strategy,analysis=True)
    by_punch={}
    for clip,bit in raw:
        # Ignore alternative windows locating the same payoff. The detected
        # event is not a claim that a human will find the line funny.
        if bit.score<76 or bit.context<73 or bit.punch>=n:continue
        old=by_punch.get(bit.punch)
        rank=(bit.score,bit.context,clip.boundary_confidence or 0,-bit.first)
        if old is None or rank>old[0]:by_punch[bit.punch]=(rank,clip,bit)
    # Adjacent candidate punches may be alternative endpoints of one comic
    # turn. Cluster <=2.2 seconds, retain stronger evidence. Do not merge
    # real separate mid-story reactions occurring at different times.
    comic=[]
    for _,clip,bit in sorted(by_punch.values(),key=lambda q:units[q[2].punch].end):
        observed='reaction' in bit.evidence
        if comic:
            pc,pb=comic[-1];delta=units[bit.punch].end-units[pb.punch].end
            if delta<=2.2:
                if (observed,bit.score,bit.context)>('reaction' in pb.evidence,pb.score,pb.context):comic[-1]=(clip,bit)
                continue
        comic.append((clip,bit))
    comic_by={bit.punch:(clip,bit) for clip,bit in comic}
    event_indices=sorted(comic_by)
    # Info events are grounded content in a timed sentence, not buzzwords,
    # reactions, sponsor copy, repeated near-identical statements or teasers.
    info=[]
    for k,(u,f,s) in enumerate(zip(units,features,stories)):
        meaningful=(not bad[k] and not reaction[k] and not f.question and f.tokens>=6 and len(roots[k])>=2 and
                    not s.promise and not s.deferred and (_INFORMATION.search(u.text) or s.outcome or s.answer or s.ordinal))
        if meaningful:
            if info and starts[k]-ends[info[-1]]<2.0 and h.similarity(roots[k],roots[info[-1]])>=.85:continue
            info.append(k)
    events=sorted(set(event_indices)|set(info))
    pref_tokens=_prefix([f.tokens for f in features]);pref_filler=_prefix([f.fillers for f in features])
    pref_links=_prefix(links)
    pref_comic=_prefix([int(k in comic_by) for k in range(n)])
    info_set=set(info);pref_info=_prefix([int(k in info_set) for k in range(n)])
    # Check safe opening/closing before expensive story checks.
    independent=[not bad[k] and not reaction[k] and not ref[k] and not stories[k].ordinal and not stories[k].late
                 and len(roots[k])>=2 and (not f.weak or scene[k]) and (not f.dependent or scene[k])
                 and not speech.crossing(u.start) for k,(u,f) in enumerate(zip(units,features))]
    endings=[not bad[k] and not features[k].question and not speech.crossing(ends[k])
             and not h._continuation(units,k) for k in range(n)]
    for k in range(n-1):
        # Keep the reaction, tag or directly related explanation following
        # a punch. Never terminate before the next dependent response.
        if not break_before[k+1] and starts[k+1]-after[k]<=1.9 and (reaction[k+1] or
              tag[k+1] and (quote[k+1] or turns[k+1] or bool(roots[k]&roots[k+1]))):
            endings[k]=False
    # Natural endings near target, explicit content payoffs, and last valid
    # endpoints per region. Fixed candidate budget; no quadratic full scan.
    valid_end=[k for k,ok in enumerate(endings) if ok]
    end_times=[ends[k] for k in valid_end]
    strong_ending=[k for k in valid_end if k in comic_by or k in info_set or reaction[k] or
                   bool(_CONCLUSION.search(units[k].text)) or k==last_in_region[k]]
    strong_times=[ends[k] for k in strong_ending]
    pools=defaultdict(list)
    bin_size=max(90.,target*1.5,duration/420.)
    # Hold <=16 candidates/bin; the final selection is bounded by count<=20.
    for i,u in enumerate(units):
        if not independent[i]:continue
        maxk=min(last_in_region[i],i+MAX_WINDOW_UNITS-1)
        if maxk<=i:continue
        lo=bisect.bisect_left(end_times,u.start+minimum-.42)
        hi=bisect.bisect_right(end_times,min(ends[maxk],u.start+target)+1e-7)
        if hi<=lo:continue
        end_indices={valid_end[x] for x in range(max(lo,hi-4),hi)}
        for offset in (minimum,preferred-7,preferred,preferred+7,target):
            at=bisect.bisect_left(end_times,u.start+max(minimum,offset),lo,hi)
            for x in (at-1,at):
                if lo<=x<hi:end_indices.add(valid_end[x])
        p=bisect.bisect_left(strong_times,u.start+minimum-.42);q=bisect.bisect_right(strong_times,min(ends[maxk],u.start+target)+1e-7)
        for x in range(max(p,q-5),q):end_indices.add(strong_ending[x])
        # Never evaluate more than fixed endpoints. Favor genuine endpoints
        # nearest ideal; retain last endpoint for complete region.
        end_indices=sorted(end_indices,key=lambda k:(abs(ends[k]-u.start-preferred),-ends[k]))[:MAX_ENDPOINTS]
        for k in end_indices:
            if k>maxk or k<=i:continue
            total_comic=_span(pref_comic,i,k);total_info=_span(pref_info,i,k)
            if total_comic+total_info<2:continue
            tokens=_span(pref_tokens,i,k);length0=ends[k]-u.start
            if tokens<max(35,length0*.85) or tokens>length0*5.6:continue
            filler=_span(pref_filler,i,k)/max(1,tokens)
            if filler>.13:continue
            coherence=(_span(pref_links,i+1,k)/max(1,k-i))
            if coherence<.51:continue
            eidx=event_indices[bisect.bisect_left(event_indices,i):bisect.bisect_right(event_indices,k)]
            actual_comic=[];unsafe=False
            final=max(ends[k],after[k])
            for j in eidx:
                clip,bit=comic_by[j]
                # A candidate punch without its known setup/reaction is not
                # counted, and high-evidence missing context is a rejection.
                if bit.first<i or bit.last>k:
                    if bit.score>=83 and ('reaction' in bit.evidence or 'riddle' in bit.evidence):
                        unsafe=True;break
                    continue
                final=max(final,bit.reaction_end)
                actual_comic.append((j,bit))
            if unsafe:continue
            # Don't cut after the setup of an imminent strong joke that has
            # not yet paid off. Limit to nearby ending, not distant scenes.
            future=event_indices[bisect.bisect_right(event_indices,k):bisect.bisect_right(event_indices,k+5)]
            if any(i<=comic_by[j][1].first<=k and units[j].end-ends[k]<=12 and
                   comic_by[j][1].score>=85 and ('reaction' in comic_by[j][1].evidence or 'riddle' in comic_by[j][1].evidence)
                   and not any(break_before[k+1:j+1]) for j in future):continue
            iidx=[j for j in info[bisect.bisect_left(info,i):bisect.bisect_right(info,k)] if j not in comic_by]
            # Distinct beats must be separated in time, and sustained arcs
            # should not be 50 seconds of setup with two adjacent payoffs.
            beat_rows=sorted([(units[j].end,'comic') for j,_ in actual_comic]+[(units[j].end,'content') for j in iidx])
            distinct=[]
            for stamp,kind in beat_rows:
                if distinct and stamp-distinct[-1][0]<2.3:
                    if kind=='comic' and distinct[-1][1]!='comic':distinct[-1]=(stamp,kind)
                    continue
                distinct.append((stamp,kind))
            mc=sum(kind=='comic' for _,kind in distinct);mi=len(distinct)-mc
            if len(distinct)<2:continue
            # Require continuing interest and a closing payoff in the final
            # 18s; reject narrative padding/multiple tiny unrelated lines.
            if distinct[-1][0]-distinct[0][0]<min(15.,length0*.27):continue
            gaps=[distinct[0][0]-u.start,*[b[0]-a[0] for a,b in zip(distinct,distinct[1:])],final-distinct[-1][0]]
            if max(gaps)>max(28.,length0*.53) or gaps[-1]>min(18.,length0*.30):continue
            if final>u.start+target+1e-7 or speech.crossing(final):continue
            timing=speech.padded(u.start,final,duration,target,ends[i-1] if i else 0.)
            if not timing:continue
            a,b=timing
            if b-a<minimum-.5:continue
            # Preserve source reaction hold without touching next speech.
            next_start=starts[k+1] if k+1<n else duration
            hold=min(.7,max(0,next_start-b),max(0,target-(b-a)),max(0,duration-b))
            if not speech.crossing(b+hold):b+=hold
            density=speech.covered(a,b)
            if density<.48:continue
            story_flags,penalty,resolved,trailing=h._youtube_story(features[i:k+1],stories[i:k+1])
            if mc and any(bit.first==i for _,bit in actual_comic):
                story_flags=[x for x in story_flags if x not in ('answer_not_evidenced','story_outcome_not_evidenced')]
            if h._YT_REVIEW_FLAGS.intersection(story_flags):continue
            boundary,flags=speech.confidence(u.start,ends[k],u.opening_kind,units[k].ending_kind)
            if boundary<65:continue
            hook=max(features[i].opening-penalty,70 if scene[i] or c.RIDDLE.search(u.text) else 0)
            if hook<50:continue
            # Explicit heuristic weights; duration cannot compensate for
            # missing evidence. Comedy and info both contribute, while
            # repeated reactions and filler are penalized rather than counted.
            duration_fit=max(0.,1-abs((b-a)-preferred)/max(24,target*.45))
            payoff=h._clamp(68+6*min(4,len(distinct))+4*resolved- min(13,gaps[-1]*.6))
            pace=h._clamp(74+16*min(1,density/.83)-max(0,max(gaps)-17)*.65-min(14,100*filler))
            context=h._clamp(52+43*coherence+3*bool(mc and mi),high=98)
            score=h._clamp(.21*hook+.23*payoff+.20*context+.14*pace+.12*boundary+10*duration_fit+
                           min(5,2*mc)+min(3,mi)-10*filler,high=98)
            if score<(72 if strategy=='Best moments' else 67):continue
            bucket=int(a/bin_size)
            pool=pools[bucket]
            # Prune before constructing transcript and term sets.
            if len(pool)>=16 and score<min(x.score or 0 for x in pool):continue
            text=h.tidy(' '.join(x.text for x in units[i:k+1]))
            axes={'hook':hook,'payoff':payoff,'coherence':context,'pacing':pace,'boundary':boundary,'context':context}
            if mc:axes.update(comedy=h._clamp(sum(bit.score for _,bit in actual_comic)/len(actual_comic)),timing=pace)
            # Never display later punchlines in a title/overlay. First premise
            # from actual speech, not a synthetic bait headline.
            title=next((clip.title for j,bit in actual_comic if bit.first==i for clip,_ in [comic_by[j]]),h.title_for(u.text))
            timeline=tuple({'at':round(max(0,stamp-a),3),'kind':kind} for stamp,kind in distinct[:16])
            reason=f'Sustained source arc: {mc} comic, {mi} content cues; full setup, progression and ending'
            result=h._clip(a,b,score,reason,title,text,boundary,flags,axes,hook='' if mc else features[i].hook_text)
            result=replace(result,beat_timeline=timeline)
            pool.append(result)
            # Diversity on starting anchors, not just 16 variants of one bit.
            pool.sort(key=lambda x:(-x.score,-len(x.beat_timeline),abs(x.length-preferred),x.start))
            kept=[];anchor_counts=defaultdict(int)
            for x in pool:
                key=int(x.start/max(5.,target*.10))
                if anchor_counts[key]>=2:continue
                anchor_counts[key]+=1;kept.append(x)
                if len(kept)>=16:break
            pools[bucket]=kept
    long=_dedup_candidates([q for p in pools.values() for q in p],count)
    if long:return long
    # One deliberate shorter exception, not a batch of unrelated fragments.
    prior=_dedup_candidates([clip for clip,_ in raw],min(count,4)) if raw else h.select(duration,target,min(count,4),cues,mode,profile,strategy,blocked=blocked)
    return _short_exception(duration,target,count,cues,mode,profile,strategy,prior)
