"""Segment continuity pass for comedy. Complete known story/sketch intervals
take precedence over timed excerpts. A source cue is never split; uncertain
boundaries are review evidence, not claims of completeness or humor.
"""
from __future__ import annotations
import bisect
import re
from dataclasses import dataclass, replace
import comedy as c
import highlights as h
import sketches

_PROMPT = re.compile(r"^(?:(?:okay|well|so|hey|and)[, ]+)*(?:tell (?:us|me|everyone|them) (?:about|what|why|how|the)|remember when\b|let me tell (?:you|everyone)\b|here(?:'s| is) what happened\b|(?:what happened|how did (?:you|that happen))\b)",re.I)
_SWITCH = re.compile(r"^(?:(?:okay|all right|anyway|so)[, ]+)*(?:moving on\b|move on to\b|next (?:topic|segment|category|question)\b|on a (?:completely )?different note\b|changing (?:topics|subjects)\b|(?:now )?(?:back|return) to (?:the |our |today's )?(?:show|podcast|video|conversation|episode|game|stream|story|discussion|interview|studio|desk)\b)",re.I)
_WRAP = re.compile(r"\b(?:in the end|that was (?:my|our|the) (?:final|last|whole|entire)|(?:the|that(?:'s| is) the) (?:end|whole story|whole point)|finally (?:finished|closed|left|ended)|(?:was|were) finally (?:over|closing)|and that(?:'s| is) (?:how|why|what happened)|that(?:'s| is) (?:all|it) (?:for|we)|that's the story)\b",re.I)
_LINK = re.compile(r"^(?:and|but|then|because|so|well|yeah|no|yes|okay|actually|wait|right|he|she|they|it|that|this)\b",re.I)
_GENERIC=set("everyone everything episode podcast show video story segment commercial sketch really thing stuff people someone somebody nobody something going happened things said says saying tell know remember want time day thought thought little first last back final".split())
_SKETCH_FLAGS={'parody_or_sketch','ad_style_bit','performed_scene','edited_cutaway'}

@dataclass(frozen=True)
class Region:
    first:int
    last:int
    start:float
    end:float
    evidence:str

class Context:
    def __init__(self,duration,target,cues,islands=()):
        self.duration=duration; self.target=target
        self.clean=h.normalize_cues(cues,duration)
        self.speech=h._Speech(self.clean,cues)
        self.starts=[a for a,_,_ in self.clean];self.ends=[]
        for _,b,_ in self.clean:self.ends.append(max(b,self.ends[-1] if self.ends else 0.))
        self.texts=[t for _,_,t in self.clean]
        self.keys=[h._anchors(t)-_GENERIC for t in self.texts]
        self.reaction=[bool(c.REACTION.search(t) or c.REACTION_SPEECH.fullmatch(t.strip())) for t in self.texts]
        self.only_reaction=[bool(self.reaction[i] and (not c.REACTION.sub('',t).strip(' -\t') or c.REACTION_SPEECH.fullmatch(t.strip()))) for i,t in enumerate(self.texts)]
        self.prompt=[bool(_PROMPT.search(t)) for t in self.texts]
        self.switch=[bool(_SWITCH.search(t)) for t in self.texts]
        self.wrap=[bool(_WRAP.search(t)) for t in self.texts]
        self.events=sketches.events(self.clean)
        self.intros={e.first for e in self.events if e.kind=='intro'}
        self.regions=self._regions(islands)
        self.region_starts=[r.start for r in self.regions]
        self.running_end=[]
        for r in self.regions:self.running_end.append(max(r.end,self.running_end[-1] if self.running_end else 0.))
    def _close_edge(self,i):
        return not h._question(self.texts[i]) and not h._END_DEPENDENT.search(self.texts[i]) and not self.speech.crossing(self.ends[i])
    def _valid(self,i,k):
        return 0<=i<k<len(self.clean) and self.ends[k]-self.starts[i]>=8 and not self.speech.crossing(self.starts[i]) and self._close_edge(k)
    def _region(self,i,k,why):
        return Region(i,k,self.starts[i],self.ends[k],why)
    def _back(self,i,lo=0):
        """Trace antecedents across up to 45 seconds of linked dialogue.
        No arbitrary lead-in: require connected topic, preceding question,
        an actual setup marker, or direct continuation. Stop at transitions.
        """
        start=i; anchors=set(self.keys[i]);n=len(self.clean)
        # A prompt mentioning a sketch may have sparse vocabulary. Look at
        # the next few lines of its performance as topical evidence.
        for j in range(i+1,min(n,i+4)):
            if self.switch[j] or self.starts[j]-self.starts[i]>20:break
            anchors.update(self.keys[j])
        for j in range(i-1,max(lo-1,i-40),-1):
            if self.switch[j] or self.starts[i]-self.starts[j]>45 or self.starts[j+1]-self.ends[j]>3.2:break
            if self.only_reaction[j] or self.speech.crossing(self.starts[j]):break
            shared=self.keys[j]&anchors
            paired=(h._question(self.texts[j]) and (shared or _LINK.search(self.texts[j+1]) or j+1 in self.intros))
            context=(self.prompt[j] or bool(c.SCENE.search(self.texts[j]))) and bool(shared)
            if not (paired or context or shared and (len(shared)>=2 or _LINK.search(self.texts[j+1]) or self.prompt[j+1] or h._question(self.texts[j+1]) or j+1 in self.intros)):
                break
            start=j;anchors.update(self.keys[j])
        return start
    def _regions(self,islands):
        n=len(self.clean)
        if not n:return []
        # Explicit topic/return boundaries or clearly separate story prompts.
        # A prompt inside a performance is not a new segment.
        starts=[0];ends=[]
        for j in range(1,n):
            gap=self.starts[j]-self.ends[j-1]
            recent=set().union(*self.keys[max(starts[-1],j-5):j])
            new_prompt=self.prompt[j] and self.starts[j]-self.starts[starts[-1]]>=12 and (
                not (self.keys[j]&recent) or gap>=3.0 or self.wrap[j-1])
            if self.switch[j] or self.switch[j-1] or gap>=9.0 or new_prompt:
                ends.append(j-1);starts.append(j)
        ends.append(n-1)
        out=[]
        # Explicit bounds, including overlength regions, are protected even
        # when the user-requested cap cannot fit them. Weak topic-only
        # passages remain available as clearly unverified candidates.
        for idx,(i,k) in enumerate(zip(starts,ends)):
            if not self._valid(i,k) or self.switch[i]:continue
            span=self.ends[k]-self.starts[i]
            initial=self.prompt[i] or h._question(self.texts[i]) or i in self.intros or bool(c.SCENE.search(self.texts[i]))
            known_start=initial or i==0 or (i>0 and self.switch[i-1]) or (i>0 and self.starts[i]-self.ends[i-1]>=9.)
            at_hard_close=k+1<n and (self.switch[k+1] or self.prompt[k+1] or self.starts[k+1]-self.ends[k]>=9.)
            # A clearly worded closing counts only toward the tail, never
            # use the first punchline/advertising signoff as an endpoint.
            closing=any(self.wrap[z] for z in range(max(i,k-4),k+1))
            # A trimmed/poorly transcribed source ending is weaker than a
            # real return/next topic. Require a genuine terminal cue.
            terminal=k==n-1 and self.duration-self.ends[k]<=4 and h._ends_complete(self.texts[k])
            if known_start and (at_hard_close or closing or terminal) and (span>=22 or initial):
                # Don't protect a generic, unmarked long discussion just
                # because recording begins/ends there. Explicit prompts and
                # boundaries are much stronger evidence.
                if span>180 and not (initial and (at_hard_close or closing)):continue
                why='topic transition' if at_hard_close else 'closing statement' if closing else 'source ending'
                out.append(self._region(i,k,why))
        # A known scripted bit cannot be carved into generic fallback
        # footage when its full duration exceeds the Shorts length limit.
        # Pair authored open/return cues even when the ordinary topic
        # partition has internal breaks. Ignore ambiguous "we're back".
        returns=[e for e in self.events if e.kind=='return' and self.switch[e.first]]
        rstarts=[e.start for e in returns]
        for e in self.events:
            if e.kind!='intro':continue
            z=bisect.bisect_left(rstarts,e.end+5)
            if z>=len(returns):continue
            ret=returns[z]
            if ret.start-e.start>600:continue
            i=self._back(e.first);k=ret.first-1
            if not self._valid(i,k):continue
            # Explicit distinct topic transitions before the return are
            # evidence against one contiguous performance.
            if any(self.switch[j] for j in range(e.last+1,k+1)):continue
            if not sketches.PARODY.search(' '.join(self.texts[e.first:min(k+1,e.first+12)])):continue
            out.append(self._region(i,k,'explicit performed-bit return'))
        # Preserve original A→B→A scene boundaries independently of the
        # transcript. The surrounding conversation may be a larger region;
        # keep both so a known sketch cannot be partially excerpted.
        for v in islands:
            i=bisect.bisect_left(self.ends,v.before+1e-6)
            k=bisect.bisect_left(self.starts,v.after-1e-6)-1
            if self._valid(i,k):
                out.append(Region(i,k,min(self.starts[i],v.before),max(self.ends[k],v.after),'visual return'))
        return sorted(out,key=lambda r:(r.start,-r.end))
    def _overlaps(self,a,b):
        if not self.regions:return []
        i=bisect.bisect_right(self.running_end,a+1e-6)
        j=bisect.bisect_left(self.region_starts,b-1e-6)
        return [r for r in self.regions[i:j] if r.end>a+1e-6 and r.start<b-1e-6]
    def _extend(self,a,b,sketch=False):
        # Use actual complete known spans first. If a candidate overlaps a
        # protected segment, only keep it if the whole span fits the cap.
        if sketch and self.clean:
            # The dedicated sketch detector has stronger paired-edge evidence
            # than a coarse surrounding conversation region. Extend its
            # introduction and immediate after-bit dialogue only when linked.
            i=bisect.bisect_left(self.ends,a+1e-6);k=bisect.bisect_left(self.starts,b-1e-6)-1
            if not 0<=i<=k<len(self.clean):return None
            first=self._back(i)
            a=min(a,self.starts[first])
            anchors=set().union(*self.keys[max(first,k-6):k+1])
            for j in range(k+1,min(len(self.clean),k+40)):
                if self.switch[j] or self.starts[j]-self.ends[j-1]>3.:break
                shared=self.keys[j]&anchors
                linked=(self.only_reaction[j] or c.TAG.search(self.texts[j]) and shared or
                    h._CONTINUES.search(self.texts[j]) and shared or
                    _LINK.search(self.texts[j]) and shared or len(shared)>=2 or
                    h._question(self.texts[j-1]) and shared)
                if not linked:break
                b=max(b,self.ends[j]);k=j;anchors.update(self.keys[j])
            if b-a>self.target+1e-7 or not self._close_edge(k):return None
            # A separately recognized whole performance outranks an
            # internal fake sign-off or secondary cutaway.
            for region in self._overlaps(a,b):
                if region.evidence=='explicit performed-bit return':
                    a=min(a,region.start);b=max(b,region.end)
            if b-a>self.target+1e-7:return None
            # Never trim the recognized original visual island itself.
            return a,b,True,'performed scene and linked follow-up'
        regions=self._overlaps(a,b)
        if regions:
            # Discard crossover into the next independent segment; select
            # the greatest overlap. For sketches prefer the surrounding
            # dialogue region over its nested visual island when it fits.
            r=max(regions,key=lambda x:(min(b,x.end)-max(a,x.start),x.end-x.start))
            # Never trim an already recognized performed scene, including
            # its opening/visual return. Merge its overlapping inner region.
            if sketch:
                a=min(a,r.start);b=max(b,r.end)
            else:a,b=r.start,r.end
            for _ in range(3):
                protected=self._overlaps(a,b)
                # For nested visual/story ranges take the full outer range,
                # including any known extended bit. Separate adjacent
                # regions must not be stitched together.
                relevant=[x for x in protected if x.start<a-1e-5 or x.end>b+1e-5]
                if not relevant:break
                if any(x.start>=r.end-1e-6 or x.end<=r.start+1e-6 for x in relevant):return None
                a=min([a]+[x.start for x in relevant]);b=max([b]+[x.end for x in relevant])
            if b-a>self.target+1e-7:return None
            return a,b,True,r.evidence
        # No proven chapter boundary. Recover preceding cue dependency and
        # follow the next related turns instead of trimming on the first
        # punch. Stop when new topic, uncertain dependency, or hard cap.
        if not self.clean:return a,b,False,'no transcript'
        i=bisect.bisect_left(self.ends,a+1e-6);k=bisect.bisect_left(self.starts,b-1e-6)-1
        if not 0<=i<=k<len(self.clean):return None
        first=self._back(i)
        # Preserve current edge if it includes earlier source visuals.
        a=min(a,self.starts[first]);anchors=set().union(*self.keys[max(first,k-5):k+1])
        # Immediately following reactions, tags and connected replies:
        # keep iterating; do not stop on one joke.
        for j in range(k+1,min(len(self.clean),k+40)):
            if self.switch[j] or self.starts[j]-self.ends[j-1]>3.0:break
            shared=self.keys[j]&anchors
            immediate=self.only_reaction[j] or bool(c.TAG.search(self.texts[j])) or bool(h._CONTINUES.search(self.texts[j])) or bool(_LINK.search(self.texts[j]) and shared)
            reply=h._question(self.texts[j-1]) and bool(shared or _LINK.search(self.texts[j]))
            linked=immediate or reply or len(shared)>=2
            if not linked:break
            if self.ends[j]-a>self.target+1e-7:return None
            k=j;b=max(b,self.ends[k]);anchors.update(self.keys[j])
        if b-a>self.target+1e-7 or not self._close_edge(k) or self.speech.crossing(a) or self.speech.crossing(b):return None
        if self._overlaps(a,b):return self._extend(a,b,sketch)
        # Unknown endpoint is not declared finished. Use other candidates
        # before these, and expose uncertainty at review time.
        return a,b,False,'unverified segment boundary'
    def refine(self,q,focus_at=None):
        if not self.clean:return q
        sketch=bool(_SKETCH_FLAGS.intersection(q.quality_flags))
        cut=self._extend(q.start,q.start+q.length,sketch)
        if not cut:return None
        a,b,complete,why=cut
        if focus_at is not None and not a<=focus_at<=b:return None
        if self.speech.crossing(a) or self.speech.crossing(b):return None
        if b-a>self.target+1e-7 or b<=a:return None
        i=bisect.bisect_left(self.starts,a-1e-6);k=bisect.bisect_left(self.starts,b-1e-6)
        rows=[t for x,y,t in self.clean[i:k] if y<=b+1e-6]
        if not rows:return None
        excerpt=h.tidy(' '.join(rows))
        # Existing comic beats are absolute source timestamps now re-based.
        # Add actual timed reaction/riddle evidence, never invent punchlines.
        beats=[(q.start+float(x['at']),x['kind']) for x in q.beat_timeline if a-1e-6<=q.start+float(x['at'])<=b+1e-6]
        for j in range(max(i+1,1),k):
            if self.reaction[j] and self.starts[j]-self.ends[j-1]<=2.4:
                beats.append((self.ends[j-1],'comic'))
        beats.sort()
        distinct=[]
        for t,kind in beats:
            if t<a or t>b:continue
            if distinct and t-distinct[-1][0]<3.0:
                if kind=='comic' and distinct[-1][1]!='comic':distinct[-1]=(t,kind)
            else:distinct.append((t,kind))
        mc=sum(kind=='comic' for _,kind in distinct)
        flags=list(q.quality_flags)
        # Preserve explicit sketch flags and review warnings first. Do not
        # claim that reaction count proves actual humor or future retention.
        if complete:flags.insert(1 if sketch else 0,'whole_segment_candidate')
        else:flags.insert(1 if sketch else 0,'segment_ending_unverified')
        if mc>=2:flags.insert(2 if sketch else 1,'multi_beat_sequence')
        if not complete and 'review_required' not in flags:flags.insert(2,'review_required')
        label=('Whole segment candidate through '+why if complete else 'Extended related dialogue; confirm the full ending')
        reason=label+('; '+str(mc)+' distinct source comic/reaction cues' if mc else '')+'; '+q.reason
        title=q.title if abs(a-q.start)<1 else h.title_for(next((t for t in rows if not c.REACTION.fullmatch(t)),rows[0]))
        timeline=tuple({'at':round(t-a,3),'kind':kind} for t,kind in distinct[:16])
        return replace(q,start=a,length=b-a,title=title,transcript=excerpt,terms=h.terms(excerpt),
                       reason=reason,quality_flags=tuple(dict.fromkeys(flags))[:8],beat_timeline=timeline,hook_text='')
    def direct(self,focus_at=None):
        """Recover known full regions even when a preceding lexical ranking
        never shortlisted an excerpt. No comedy score without source evidence.
        """
        out=[]
        for r in self.regions:
            if r.end-r.start>self.target+1e-7 or r.end-r.start<18:continue
            if focus_at is not None and not r.start<=focus_at<=r.end:continue
            rows=self.texts[r.first:r.last+1]; text=h.tidy(' '.join(rows))
            if len(h.words(text))<12:continue
            flags=('adaptive_review_candidate','comedy_not_verified','review_required')
            q=h._clip(r.start,r.end,75,'Whole source passage; comedic appeal requires review',h.title_for(rows[0]),text,84,flags,{'context':85,'boundary':84})
            new=self.refine(q,focus_at)
            if new:out.append(new)
        return out
    def finish(self,candidates,count,focus_at=None):
        if not self.clean:return list(candidates)[:count]
        refined=[x for q in candidates if (x:=self.refine(q,focus_at))]
        refined.extend(self.direct(focus_at))
        def rank(q):
            # Whole and sustained before uncertain singles; complete edited
            # sketches outrank generic fallback, without implying virality.
            sketch=bool(_SKETCH_FLAGS.intersection(q.quality_flags))
            whole='whole_segment_candidate' in q.quality_flags
            mc=sum(b['kind']=='comic' for b in q.beat_timeline)
            return (int(whole and mc>=2),int(sketch),int(whole),min(mc,5),q.score or 0,q.length,-q.start)
        out=[]
        for q in sorted(refined,key=rank,reverse=True):
            if any(q.start<o.start+o.length-1e-6 and o.start<q.start+q.length-1e-6 for o in out):continue
            if any(min(len(q.terms),len(o.terms))>=8 and len(q.terms&o.terms)/max(1,len(q.terms|o.terms))>.90 for o in out):continue
            out.append(q)
            if len(out)>=count:break
        return sorted(out,key=lambda q:q.start)
