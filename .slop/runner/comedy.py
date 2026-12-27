"""Context-first selection for spoken bits; local, linear/bounded, source-only.

A score is evidence of an editable comic structure, not a judgment that a joke
is funny. No inferred laughter is printed or dubbed. Detect complete setup /
turn / payoff / reaction arcs before the ordinary explanatory selector.
"""
from __future__ import annotations
import bisect, re
from dataclasses import dataclass
import highlights as h

# Explicit non-speech captions are the strongest evidence; do not confuse the
# words 'laugh', 'funny' or 'joke' in ordinary speech with a real reaction.
REACTION = re.compile(r"(?:\[|\()\s*(?:audience |crowd |everyone |both |group |people |host )?(?:laugh(?:s|ing|ter)?|chuckl(?:es|ing)|giggl(?:es|ing)|applause)(?:\s+(?:continues|and applause))?\s*(?:\]|\))", re.I)
REACTION_SPEECH = re.compile(r"^(?:oh my god|no way|what the hell|what the fuck|are you serious|you'?re kidding|i can'?t|i'?m dead|that'?s hilarious|stop it|wait,? what|what\?|oh no|i'?m crying|bro,? what)(?:[.!?…]+)?$", re.I)
# Riddles, staged dialogue, mundane narratives that turn absurd, callbacks and
# contrast are different constructions. No reward simply for an exclamation.
RIDDLE = re.compile(r"^(?:why did (?:the|a|an)\b|what do you call\b|what'?s the difference between\b|what did (?:the|a|an) .{2,80} say\b|knock,? knock\b)",re.I)
SCENE = re.compile(r"^(?:(?:so |and )?(?:one (?:day|night|time)|the other day|last (?:night|week|year)|yesterday|when (?:i|we)\b|imagine\b|picture this\b|(?:i|we) (?:once |just )?(?:went|walked|was|were|had|met|asked|ordered|told|called|tried|bought|thought|remember|got|decided|started|worked|stayed)\b|my (?:dad|mom|mum|friend|brother|sister|boss|wife|husband|roommate|teacher|doctor|neighbor|kid|son|daughter|manager|dog|cat)\b)|there (?:was|were)\b)",re.I)
QUOTE = re.compile(r"\b(?:(?:i|he|she|they|we|the \w+|my \w+) (?:said|says|goes|asked|replied|told (?:me|him|her)|was like|were like)|and (?:then )?(?:he|she|they|i) (?:go|went))\b|[“\"]",re.I)
TURN = re.compile(r"\b(?:but (?:then|instead|actually|the|he|she|i|they|it|we)|turn(?:s|ed) out|instead of|little did|except (?:that|he|she|i|it)|apparently|plot twist|wrong (?:one|person|room)|not even|the worst part|the best part|the funny thing|he goes|she goes|i go|no,? (?:i|he|she|it|we)|not (?:because|the))\b",re.I)
TAG = re.compile(r"^(?:and (?:then|he|she|i|they|the|we|now)|but (?:then|he|she|i|they|the)|then (?:he|she|i|they|the|we)|(?:i|he|she|they) (?:said|says|goes|go|was like|were like|replied|asked)|that'?s (?:when|why|what)|no,?\b|exactly\b|even (?:worse|better)|which\b|because\b)",re.I)
REFERENT = re.compile(r"^(?:(?:and|but|so|then)\s+)?(?:he|she|they|it|this|that|those|these|the other|the same|his|her|their|its)\b",re.I)
SETUP_QUESTION = re.compile(r"\b(?:what happened|what did you (?:say|do)|what would (?:you|he|she) do|what if|have you ever|you know (?:when|what))\b",re.I)
ADMIN = re.compile(r"\b(?:sponsor(?:ed)?|affiliate|subscribe|next (?:topic|segment|category)|moving on|discount code|click the link|in this tutorial)\b",re.I)
EXPLAIN = re.compile(r"\b(?:the primary reason|the result is|according to|in order to|research (?:shows|suggests)|the process|step (?:one|two|three)|percent of|for example|the main benefit)\b",re.I)
NEXT = re.compile(r"^(?:anyway|moving on|next (?:question|topic)|on a different note|speaking of something else)\b",re.I)

@dataclass(frozen=True)
class Bit:
    first: int
    last: int
    punch: int
    score: int
    context: int
    timing: int
    reaction_end: float
    evidence: str


def _clean_reactions(cues):
    spoken=[];events=[]
    for a,b,t in cues:
        stripped=REACTION.sub('',t).strip(' -\t')
        if stripped!=t.strip(' -\t'):
            # Coarse mixed speech/reaction cues don't tell us when laughter
            # started. Use their entire actual time as a conservative interval.
            events.append((a,b))
        if stripped:spoken.append((a,b,stripped))
    return spoken,events


def _overlap(a,b):
    return bool(a & b)


def select(duration,target,count,cues,mode='Highlights',profile='Universal',strategy='Best moments', *, analysis=False):
    """Prefer complete comic beats; reject partial high-evidence beats before
    falling back to useful non-comedy. Never force joke labels on normal talks.
    Only inspected source captions and observed gaps supply evidence.
    """
    if mode!='Highlights' or count<=0:
        if analysis:return [],[]
        return h.select(duration,target,count,cues,mode,profile,strategy)
    clean=h.normalize_cues(cues,duration)
    spoken,events=_clean_reactions(clean)
    if not spoken and analysis:return [],[]
    if not spoken:return h.select(duration,target,count,cues,mode,profile,strategy)
    units=h.sentences(spoken,duration)
    if not units and analysis:return [],[]
    if not units:return h.select(duration,target,count,cues,mode,profile,strategy)
    texts=[u.text for u in units]; feats=[h._features(u) for u in units]
    roots=[h._root_words(f.anchor) for f in feats]; n=len(units)
    event_starts=[a for a,b in events]
    audio_gaps=sorted(getattr(cues,'audio_gaps',[]));audio_starts=[a for a,b in audio_gaps]
    speech=h._Speech(clean,cues)
    # Candidate generation is one pass over turns. Backward/forward searches
    # have fixed caps and don't rescan an entire multi-hour podcast.
    scene=[bool(SCENE.search(t)) for t in texts]
    quote=[bool(QUOTE.search(t)) for t in texts]
    turn=[bool(TURN.search(t)) for t in texts]
    riddle=[bool(RIDDLE.search(t)) for t in texts]
    reaction=[bool(REACTION_SPEECH.fullmatch(t.strip())) for t in texts]
    tag=[bool(TAG.search(t)) for t in texts]
    referent=[bool(REFERENT.search(t)) for t in texts]
    bad=[bool(ADMIN.search(t) or NEXT.search(t) or f.boilerplate) for t,f in zip(texts,feats)]
    explanations=[bool(EXPLAIN.search(t)) for t in texts]
    qsetup=[bool(SETUP_QUESTION.search(t)) for t in texts]
    # A reaction is anchored to the immediately preceding spoken turn, never
    # a distant sentence in the same source. Don't use pause as a proxy for laughter.
    def response_after(j):
        u=units[j]; next_start=units[j+1].start if j+1<n else duration
        i=bisect.bisect_left(event_starts,u.start)
        event_end=0.
        for a,b in events[i:i+12]:
            if a>u.end+1.5 or a>next_start+1e-7:break
            if b>=u.end-.05: event_end=max(event_end,b)
        verbal=j+1<n and reaction[j+1] and units[j+1].start-u.end<=1.6
        ix=bisect.bisect_left(audio_starts,u.end-.12)
        audible=0.
        if ix<len(audio_gaps):
            a,b=audio_gaps[ix]
            if u.end-.12<=a<=u.end+.25 and b<=next_start+.08:audible=b
        return event_end,verbal,audible
    reactions=[response_after(j) for j in range(n)]
    bits=[]; evidence_bits=[]; blocked=[]
    # Source-level rich context: beginning at an opaque pronoun or reaction
    # is never a permissible premise. A proper scene has its own concrete noun.
    def independent(i):
        f=feats[i];u=units[i]
        return (u.complete and u.opening_kind!='uncertain' and not bad[i] and not reaction[i]
                and not referent[i] and (not f.weak or scene[i] or riddle[i])
                and (not f.dependent or scene[i]) and len(roots[i])>=2)
    def connected(i,j):
        return (units[j].start-units[j-1].end<=4.5 and not bad[j] and units[j].complete
                and units[j].opening_kind!='uncertain')
    for j,u in enumerate(units):
        if not u.complete or bad[j] or reaction[j] or feats[j].question:continue
        event_end,verbal,audible=reactions[j]
        observed=bool(event_end or verbal)
        acoustic=bool(audible)
        # Search backward over at most 12 turns / 95s; allow a joke to be
        # longer than target so its dangling payoff is explicitly protected.
        options=[]
        for i in range(j-1,max(-1,j-13),-1):
            if not connected(i,j if i==j-1 else i+1) or bad[i] or u.end-units[i].start>95:break
            if not independent(i):continue
            pre=feats[i]; mid=range(i+1,j)
            premise=riddle[i] or scene[i] or qsetup[i] or (observed and pre.question)
            related=_overlap(roots[i],roots[j]) or any(_overlap(roots[i],roots[k]) for k in mid)
            staged=(quote[j] or any(quote[k] for k in mid))
            contrast=turn[j] or any(turn[k] for k in mid)
            compact=2<=feats[j].tokens<=15
            # A riddle requires an actual adjacent answer, not an unrelated
            # question followed by a random statement. Ordinary Q&A needs a
            # reaction or a recognizable dialogue/contrast structure.
            classic=riddle[i] and j-i<=2 and compact and not explanations[j] and (observed or turn[j] or quote[j] or (re.match(r"^(?:because|so|to)\b",texts[j],re.I) and not related))
            dialogue=scene[i] and staged and (contrast or observed or acoustic) and not explanations[j]
            narrative=scene[i] and turn[j] and (staged or observed or acoustic and related) and not explanations[j]
            prompted=(pre.question or qsetup[i]) and (observed or staged and contrast) and compact and not explanations[j]
            supported=observed and (premise or staged or related) and (compact or contrast or staged)
            # Short dry punchlines can be unmarked; contrast alone is not comedy.
            if not (classic or dialogue or narrative or prompted or supported):continue
            if not premise and not (observed and related and j-i<=3):continue
            if j-i>6 and not (scene[i] and (related or staged)):continue
            if any(bad[k] or explanations[k] and not observed for k in mid):continue
            # Penalize another separate setup inside the window. The earlier
            # scene still wins when later fragments depend on it.
            unrelated=any(scene[k] and not referent[k] and not tag[k] and not _overlap(roots[i],roots[k]) and not quote[k] for k in mid)
            if unrelated and not (scene[i] and staged and observed):continue
            evidence=('captioned reaction' if event_end else 'verbal reaction' if verbal else 'dialogue and audible post-speech beat' if acoustic else 'riddle and answer' if classic else 'dialogue and reversal')
            context=min(98,64+12*bool(premise)+9*related+8*staged+5*bool(pre.question)-10*unrelated)
            raw=54+19*observed+8*acoustic+13*classic+10*dialogue+8*narrative+7*prompted+5*compact+4*related+3*bool(scene[i])
            # Strong setup earliest where it supplies context, but no padded
            # monologues; we preserve all source speech between premise and payoff.
            rank=min(98,raw+round((context-75)*.35))-max(0,int((u.end-units[i].start-40)/6))
            options.append((rank,context,-i,i,evidence))
        if not options and independent(j) and scene[j] and turn[j] and quote[j] and (observed or acoustic) and feats[j].tokens>=9:
            options.append((88,89,-j,j,'whole-cue spoken reversal and reaction'))
        if not options:continue
        # The earliest directly connected premise can beat a later surface
        # hook. Keep the full context even if that exceeds the requested cap.
        _,context,_,i,evidence=max(options)
        rank=max(options)[0]
        # If the candidate starts at a dependent fragment of a known previous
        # setup, prepend the previous independently grounded premise.
        for k in range(i-1,max(-1,i-5),-1):
            if units[k+1].start-units[k].end>2.5 or bad[k] or u.end-units[k].start>95:break
            if independent(k) and scene[k] and (_overlap(roots[k],roots[i]) or quote[i] or tag[i]):
                i=k;context=max(context,86);break
        # Carry immediate reaction(s) and callbacks, not a fresh topic. A
        # tag can carry a second punchline, so ending at the first joke is bad.
        k=j;end_event=max(event_end,audible);last_meaningful=j
        for m in range(j+1,min(n,j+5)):
            gap=units[m].start-units[m-1].end
            if gap>max(2.4,min(4.5,end_event-units[m-1].end+.5)) or bad[m] or not units[m].complete:break
            if reaction[m]:k=m;continue
            if tag[m] and (quote[m] or turn[m] or referent[m] or _overlap(roots[m],roots[i]|roots[j])) and not feats[m].question and not explanations[m]:
                k=m;last_meaningful=m;end_event=max(end_event,reactions[m][0],reactions[m][2]);continue
            break
        first,last=units[i],units[k]
        # Block even out-of-budget arcs from the fallback selector. Never
        # render a partial payoff merely because the requested duration is short.
        end=max(s.end for s in units[i:k+1]);safe_end=max(end,min(end_event,end+3.))
        blocked.append((first.start,safe_end))
        if safe_end-first.start>target+1e-7 or speech.crossing(first.start) or speech.crossing(safe_end):continue
        timing=speech.padded(first.start,safe_end,duration,target,units[i-1].end if i else 0.)
        if not timing:continue
        a,b=timing
        # Retain the genuine beat after the last word, bounded by the next
        # source turn, the requested max and the source duration. Never delete
        # the pause before the punchline or create an artificial laugh track.
        next_start=units[k+1].start if k+1<n else duration
        extra=min(1.15 if end_event or k>j else .65,max(0.,next_start-b),max(0.,target-(b-a)),max(0.,duration-b))
        if not speech.crossing(b+extra):b+=extra
        if b-a<3.0:continue
        # Boundary certainty / actual delivery, not pause-length-as-humor.
        bd,flags=speech.confidence(first.start,last.end,first.opening_kind,last.ending_kind)
        if bd<60:continue
        compactness=max(0,int((b-a-48)/8))
        timing_score=min(98,78+8*bool(end_event)+6*(k>j)+5*(extra>=.4))
        # Different lexical content in a punchline can be intentional. Use
        # the specific bit evidence instead of generic topical-overlap scoring.
        score=min(98,max(70,round(.55*rank+.25*context+.13*bd+.07*timing_score)-compactness))
        text=h.tidy(' '.join(texts[i:k+1]));setup=texts[i]
        if i==j:
            # One coarse unit can contain both premise and payoff. Only use
            # the first actual clause, and never the entire revealed joke.
            match=TURN.search(setup) or QUOTE.search(setup)
            if match and match.start()>8:setup=setup[:match.start()].rstrip(' ,;:—-')
            else:setup='Authorized highlight'

        reason='Complete comic-bit candidate: setup → turn → payoff; '+evidence+('; follow-up retained' if k>j else '; natural end hold')
        signals={'hook':max(feats[i].opening,70),'payoff':min(98,rank),'coherence':context,'pacing':timing_score,'boundary':bd,
                 'comedy':rank,'context':context,'timing':timing_score}
        # Do not claim that no-laughter sources are objectively funny. Coarse
        # word timestamps are still visible for review as in V14.
        clip=h._clip(a,b,score,reason,h.title_for(setup),text,bd,flags,signals,hook='',key=h.terms(text))
        bits.append(clip)
        if analysis:evidence_bits.append((clip,Bit(i,k,j,rank,context,timing_score,safe_end,evidence)))
    # Protect obvious unfinished riddle premises: if no answer material exists
    # in the requested trim, ordinary selection must not publish it as a bit.
    for i in range(n):
        if riddle[i] and (i+1==n or units[i+1].start-units[i].end>4.5 or feats[i+1].question):
            blocked.append((units[i].start,units[i].end))
    if analysis:return evidence_bits,blocked
    if bits:
        chosen=[]
        for c in sorted(bits,key=lambda x:(-x.score,-x.signals['context'],x.start,-x.length)):
            if any(c.start<q.start+q.length-1e-7 and q.start<c.start+c.length-1e-7 for q in chosen):continue
            if any(min(len(c.terms),len(q.terms))>=5 and h.similarity(c.terms,q.terms)>=.72 for q in chosen):continue
            chosen.append(c)
            if len(chosen)>=count:break
        # Requested max is a ceiling, not a quota. Return only the strong
        # complete bits rather than diluting the batch with boring filler.
        return sorted(chosen,key=lambda c:c.start)
    return h.select(duration,target,count,cues,mode,profile,strategy,blocked=blocked)
