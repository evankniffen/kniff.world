"""Source-grounded narrative and speech-boundary-aware moment selection.

The axes are transparent editorial heuristics (not a model of engagement or
predicted virality). The selector never fabricates missing speech or timings.
"""
from __future__ import annotations

import bisect
import math
import re
from collections import defaultdict
from dataclasses import dataclass, field, replace

_WORD = re.compile(r"[\w']+", re.UNICODE)
_STOP = set("a an the and but or so if then than to of in on at by for with from is are was were be been being it this that these those as i me my you your he she they them we our there have has had do does did can could would should will just really very not no uh um like yeah okay right know".split())
_ANCHOR_STOP = _STOP | set("people thing things something anything everything video clip clips next previous one two other first second here there really actually kind basically literally stuff maybe going gonna get gets got getting make makes made making good better best bad much many most more less well think thought said says saying talking talk talk about say see look looking want wanted need needed lot little pretty big mean means mean time today now back way".split())
_FILLER = re.compile(r"\b(?:um+|uh+|you know|sort of|kind of|basically|i mean)\b", re.I)
_INTRO = re.compile(r"^(?:hey (?:guys|everyone|everybody)|welcome (?:back|to)|what'?s up|thanks for (?:watching|joining)|(?:please )?(?:like and subscribe|subscribe)|before we (?:start|begin))\b", re.I)
_ADMIN = re.compile(r"\b(?:next (?:category|segment|topic|question|episode)|moving on|move on to|before we (?:start|begin)|like and subscribe|thanks for watching|click the link|check out the description)\b", re.I)
_DEPENDENT = re.compile(r"^(?:and\b|but\b|so\b|because\b|which\b|that'?s why\b|as (?:i|we) (?:said|mentioned)|the other one\b|it was\b|they were\b|this is what\b|that was what\b|the (?:answer|reason|result) (?:is|was)\b|(?:this|that|those|these|he|she|they|it) (?:is|are|was|were|has|have|said|did|does|would|will|can|could)\b)", re.I)
_WEAK_OPEN = re.compile(r"^(?:well\b|um+\b|uh+\b|yeah\b|okay\b|alright\b|you know\b|i mean\b|i (?:don't|do not|didn't) (?:really )?know\b|(?:don't|didn't) (?:really )?know\b|what (?:was|were) i saying\b|right\b|the (?:first|second|next) (?:point|thing) (?:is|was)\b|why don't we\b|let'?s (?:move|go|dive) (?:on|in|into|to)\b)", re.I)
_HOOK = re.compile(r"\b(?:why|how|what if|what happens|here'?s (?:why|how|the|what)|the (?:problem|reason|mistake|trick|secret|difference)|most people|the key|imagine|instead of|never|turns out|you can|the first time|surprised|unexpected|almost lost|nearly lost|i (?:won|lost|failed|learned|found|discovered))\b", re.I)
_PAYOFF = re.compile(r"\b(?:because|therefore|which means|the result|that means|so (?:you|we|it|the)|instead|in short|the point|here'?s why|that'?s how|finally|the answer|this is why|turns out|we (?:won|lost|learned|found|discovered|fixed|finished)|i (?:won|lost|learned|found|discovered|fixed|finished))\b", re.I)
_BRIDGE = re.compile(r"^(?:and\b|but\b|so\b|because\b|which\b|therefore\b|then\b|the (?:result|answer|problem|reason)\b|it\b|they\b|he\b|she\b|this\b|that\b)", re.I)
# Adjacent explicitly dependent explanations belong to the preceding setup.
_CONTINUES = re.compile(r"^(?:because\b|which\b|(?:that|this) (?:means|is why)\b|and (?:then|because)\b|but (?:then|the problem|what)\b|that'?s why\b|in other words\b|so (?:that|the reason)\b)", re.I)
_END_DEPENDENT = re.compile(r"\b(?:and|but|or|because|which|that|to|the|a|an|if|when|of|with)\s*[,.!?;:]*$", re.I)
_COMPLETE = re.compile(r"[.!?][\"'”’)]*$")
_ABBREV = re.compile(r"\b(?:mr|mrs|ms|dr|prof|st|vs|etc|e\.g|i\.e)\.$", re.I)

def words(text): return _WORD.findall(text.lower())
def terms(text): return frozenset(w for w in words(text) if len(w) > 2 and w not in _STOP)
def tidy(text): return " ".join(str(text or "").split())
def _anchors(text): return frozenset(w for w in words(text) if len(w) > 2 and w not in _ANCHOR_STOP)
def _question(text): return bool(re.search(r'\?["\'”’)]*$', text.strip()))
def _ends_complete(text):
    return (bool(_COMPLETE.search(text)) and not _ABBREV.search(text)
            and not re.search(r'(?:\.{2,}|…)[\"\'”’)]*$', text)
            and not _END_DEPENDENT.search(text))

def normalize_cues(cues, duration):
    """Discard invalid timestamps and collapse overlapping verbatim repeats."""
    clean = []
    for cue in cues or ():
        try:
            a, b, t = cue
            a, b = float(a), float(b)
        except (TypeError, ValueError): continue
        if not math.isfinite(a) or not math.isfinite(b): continue
        a = max(0., a); b = min(duration, b); t = tidy(t)
        if b > a and t: clean.append((a, b, t))
    clean.sort(key=lambda c: (c[0], c[1]))
    out = []
    for a, b, t in clean:
        if out and out[-1][1] > a and out[-1][2].casefold() == t.casefold():
            prev = out[-1]; out[-1] = (prev[0], max(prev[1], b), prev[2]); continue
        out.append((a, b, t))
    return out

@dataclass(frozen=True)
class Sentence:
    start: float
    end: float
    text: str
    complete: bool
    opening_kind: str = 'source'
    ending_kind: str = 'unknown'

@dataclass(frozen=True)
class Highlight:
    start: float
    length: float
    score: int | None
    reason: str
    title: str
    transcript: str
    terms: frozenset = field(default_factory=frozenset, repr=False)
    boundary_confidence: int | None = None
    quality_flags: tuple[str, ...] = ()
    signals: dict[str, int] = field(default_factory=dict)
    hook_text: str = ''
    beat_timeline: tuple[dict, ...] = ()

def sentences(cues, duration=None):
    """Do not split long utterances at arbitrary character or time limits.

    A supplied cue may contain several sentences but lacks internal time
    boundaries. Treat it as indivisible. Only punctuation or a substantive
    pause can establish a usable end; pauses are explicitly lower confidence.
    """
    out = []; working = []; start = end = 0.; opening = 'source'
    def flush(kind):
        nonlocal working, opening
        if not working: return
        txt = tidy(" ".join(working))
        out.append(Sentence(start, end, txt, kind in ('punctuation', 'pause'), opening, kind))
        working = []; opening = kind if kind in ('punctuation', 'pause') else 'uncertain'
    def gap_kind(gap):
        txt = tidy(" ".join(working))
        if _ends_complete(txt): return 'punctuation'
        if gap >= 1.15 and len(words(txt)) >= 6 and not _END_DEPENDENT.search(txt):
            return 'pause'
        return 'unknown'
    for a, b, text in cues:
        text = tidy(text)
        if not text: continue
        # A strong pause may be a turn boundary; never infer a mid-sentence
        # split merely from a 16-second segment length.
        if working and a - end >= 1.15:
            flush(gap_kind(a - end))
            if a - end > 3.5: opening = 'pause'
        elif not working and out and a - out[-1].end > 3.5:
            opening = 'pause'
        if not working: start = a; end = b
        else: end = max(end, b)
        working.append(text)
        if _ends_complete(text): flush('punctuation')
    if working:
        trailing = max(0., duration - end) if duration is not None and math.isfinite(duration) else 0.
        flush(gap_kind(trailing))
    return out

def title_for(text):
    clean = tidy(text).strip('“”"')
    tokens = clean.split()
    if not tokens: return ''
    if len(tokens) <= 13 and len(clean) <= 100: return clean.rstrip('.,:;')
    return " ".join(tokens[:12]).rstrip('.,:;')[:96].rstrip() + '…'

def similarity(a, b):
    return max(len(a & b) / max(1, len(a | b)), len(a & b) / max(1, min(len(a), len(b))))

class _Speech:
    """Union of caption/word-group intervals; a cut may not cross its interior.

    Overlapping timed cues are common in subtitles and ASR. Merely taking the
    previous sentence's end can start mid-speech. Disjoint/abutting cues retain
    genuine boundary points; overlapping cues are treated as indivisible.
    """
    def __init__(self, clean, original):
        merged = []
        for a, b, _ in clean:
            if merged and a < merged[-1][1] - 1e-7:
                merged[-1] = (merged[-1][0], max(b, merged[-1][1]))
            else:
                merged.append((a, b))
        self.intervals = merged
        self.starts = [a for a, _ in merged]
        self.ends = [b for _, b in merged]
        self.word_starts = set()
        self.word_ends = set()
        for group in getattr(original, 'groups', []):
            if group:
                self.word_starts.add(round(group[0][0], 5))
                self.word_ends.add(round(max(b for _, b, _ in group), 5))

    def crossing(self, t):
        i = bisect.bisect_left(self.starts, t) - 1
        return i >= 0 and self.starts[i] + 1e-7 < t < self.ends[i] - 1e-7

    def padded(self, first, last, duration, target, prior_end):
        # Check the cue boundaries BEFORE extending into adjacent silence.
        if self.crossing(first) or self.crossing(last) or last <= first: return None
        if last - first > target + 1e-8: return None
        # Cushion only a confirmed caption-free gap. Keep all source speech,
        # shrinking padding if it would exceed the requested maximum length.
        previous = bisect.bisect_right(self.ends, first + 1e-7) - 1
        gap_before = self.ends[previous] if previous >= 0 else 0.
        i = bisect.bisect_left(self.starts, last - 1e-7)
        gap_after = self.starts[i] if i < len(self.starts) else duration
        room = max(0., target - (last - first))
        left_pad = min(.18, max(0., first - max(prior_end, gap_before)), room * .5)
        right_pad = min(.24, max(0., min(duration, gap_after) - last), room - left_pad)
        start, end = first - left_pad, last + right_pad
        # Preserve micro-boundary precision: rounding a cue start downward can
        # enter previous speech; rounding an end downward can clip current speech.
        if self.crossing(start) or self.crossing(end): return None
        return start, end

    def confidence(self, first, last, opening, ending):
        word_aligned = (round(first, 5) in self.word_starts and round(last, 5) in self.word_ends)
        score = 94 if word_aligned else 85
        flags = [] if word_aligned else ['coarse_caption_boundaries']
        if opening == 'source':
            score -= 4
            flags.append('source_opening_unverified')
        elif opening == 'pause': score -= 5
        elif opening == 'uncertain': score -= 25; flags.append('uncertain_opening_boundary')
        if ending == 'pause':
            score -= 12; flags.append('pause_inferred_ending')
        elif ending == 'unknown':
            score -= 30; flags.append('uncertain_ending_boundary')
        return max(0, score), flags

    def covered(self, start, end):
        i = bisect.bisect_right(self.ends, start)
        total = 0.
        for k in range(i,len(self.intervals)):
            a,b=self.intervals[k]
            if a >= end: break
            total += max(0., min(b, end) - max(a, start))
        return min(1., total / max(.001, end - start))

def _clip(start, end, score, reason, title, transcript, boundary=None, flags=(), signals=None, hook='', key=None):
    # Do NOT round internal boundaries. Encoders use these exact float times;
    # the presentation layer can separately round displayed timestamps.
    return Highlight(start, end - start, score, reason, title, transcript,
                     terms(transcript) if key is None else key, boundary, tuple(dict.fromkeys(flags)),
                     signals or {}, hook)

def sequential(duration, length, count, cues=()):
    """Unscored visual windows only when speech was not supplied."""
    return [
        _clip(s, min(duration, s + length), None,
              'No transcript available; visual candidate for manual review.',
              '', '', flags=('no_transcript', 'review_required'))
        for s in (i * length for i in range(count)) if duration - s >= min(3, length)
    ]

def _continuation(units, i):
    if i+1 >= len(units): return False
    return units[i+1].start - units[i].end <= .8 and bool(_CONTINUES.search(units[i+1].text))


def _safe_sequential(duration, target, count, units, speech):
    """Explicit short/sequential mode honors speech boundaries instead of chopping."""
    if not units: return []
    selected = []; i = 0
    while i < len(units) and len(selected) < count:
        first = units[i]; prev = selected[-1].start + selected[-1].length if selected else 0.
        if first.opening_kind == 'uncertain' or speech.crossing(first.start) or first.start < prev - 1e-6:
            i += 1; continue
        best = None
        for k in range(i, min(len(units), i + 96)):
            unit = units[k]
            if k > i and unit.start - units[k-1].end > 3.5: break
            if unit.end - first.start > target + 1e-8: break
            if not unit.complete: break
            if k > i and unit.opening_kind == 'uncertain': break
            # Nested cue ends must never reduce the end of a whole passage.
            last = max(x.end for x in units[i:k+1])
            timing = speech.padded(first.start, last, duration, target, prev)
            if timing and not _continuation(units,k):
                start, end = timing
                if end - start >= min(1.2, target):
                    best = k, start, end
        if best is None: i += 1; continue
        k, start, end = best
        text = tidy(' '.join(x.text for x in units[i:k+1]))
        boundary, flags = speech.confidence(first.start, max(x.end for x in units[i:k+1]),
                                            first.opening_kind, units[k].ending_kind)
        selected.append(_clip(start, end, None,
            'Speech-aligned short or sequential edit; review manually.',
            _title([_features(x) for x in units[i:k+1]]), text, boundary, flags + ['review_required']))
        i = k+1
    return selected

def _clamp(x, low=0, high=100): return max(low, min(high, round(x)))

def _opening_features(text):
    anchor = _anchors(text); tok = words(text)
    weak = bool(_WEAK_OPEN.search(text) or len(anchor) < 2)
    dependent = bool(_DEPENDENT.search(text))
    boilerplate = bool(_INTRO.search(text) or _ADMIN.search(text))
    question = _question(text)
    early = bool(_HOOK.search(' '.join(tok[:9])) or (question and len(tok) <= 15))
    concrete = bool(re.search(r'\b\d+(?:\.\d+)?\b', text))
    score = 28 + min(30, 10 * len(anchor)) + 7 * (len(tok) <= 15)
    if question and len(anchor) >= 2: score += 24
    elif early: score += 20
    elif _HOOK.search(text[:160]): score += 12
    if concrete: score += 8
    score -= 25 * weak + 20 * dependent + 35 * boilerplate
    score -= max(0, min(14, len(tok)-24))
    return _clamp(score, high=96), weak, dependent, boilerplate, early

def _hook_text(text, opening=None):
    score, weak, dependent, boilerplate, _ = opening or _opening_features(text)
    if score < 65 or weak or dependent or boilerplate: return ''
    # The actual beginning only; no invented quotes and no cut-off fragment.
    if 3 <= len(words(text)) <= 12 and len(text) <= 90: return text
    for m in re.finditer(r'[,;:—](?=\s|$)', text):
        phrase = text[:m.start()].strip()
        if 4 <= len(words(phrase)) <= 11 and len(phrase) <= 76 and len(_anchors(phrase)) >= 2 and not _END_DEPENDENT.search(phrase):
            return phrase
    return ''

@dataclass(frozen=True)
class _Unit:
    sentence: Sentence
    anchor: frozenset
    tokens: int
    fillers: int
    opening: int
    weak: bool
    dependent: bool
    boilerplate: bool
    early: bool
    payoff_marker: bool
    bridge: bool
    question: bool
    hook_text: str
    key: frozenset

def _features(unit):
    opener = _opening_features(unit.text)
    opening, weak, dependent, boilerplate, early = opener
    return _Unit(unit, _anchors(unit.text), len(words(unit.text)), len(_FILLER.findall(unit.text)),
                 opening, weak, dependent, boilerplate, early,
                 bool(_PAYOFF.search(unit.text)), bool(_BRIDGE.search(unit.text)),
                 _question(unit.text), _hook_text(unit.text,opener), terms(unit.text))

# V14 Shorts-only evidence. These lexical signals are conservative review
# gates, not a semantic model, actual viewer-retention data or a viral score.
_YT_PROMISE = re.compile(
    r"\b(?:i(?:'ll| will)|we(?:'ll| will)|i(?:'m| am) going to|we(?:'re| are) going to) "
    r"(?:show|tell|explain|reveal|find out)\b|\b(?:watch|wait (?:until|till|to see)) (?:what|how)|"
    r"\b(?:here'?s what happened next|what happens next|in a minute|stay tuned)\b", re.I)
_YT_DEFER = re.compile(r"\b(?:in the next (?:video|episode|part)|(?:come|check) back (?:later|tomorrow)|"
    r"part (?:two|three|2|3)|(?:show|tell|reveal|explain) (?:you )?(?:next time|later|tomorrow))\b", re.I)
_YT_OUTCOME = re.compile(
    r"\b(?:finally|in the end|turned out|turns out|the (?:result|answer) (?:is|was)|"
    r"(?:ended|wound) up|(?:we|i) (?:won|lost|learned|found|discovered|fixed|finished|realized)|"
    r"(?:recovered|regained|restored|succeeded|passed|failed|solved|saved|caught|reached|survived|"
    r"worked|stopped|started working|fixed|finished|won|lost|revealed|returned|collapsed|"
    r"proved|prevented|delivered|replaced|repaired))\b", re.I)
_YT_FUTURE = re.compile(r"\b(?:will|would|could|might|may|should) (?:have (?:been )?|be |end up )?"
    r"(?:finally |eventually )?(?:fixed|recovered|regained|restored|succeeded|passed|failed|solved|saved|caught|reached|survived|"
    r"worked|work|stopped|stop|finished|finish|win|won|lose|lost|revealed|returned|return|collapse|collapsed|prove|proved|"
    r"prevent|prevented|deliver|delivered|replace|replaced|repair|repaired)\b",re.I)
_YT_ANSWER = re.compile(r"^(?:because\b|the (?:answer|reason|result)\b|(?:it|this|that) (?:means|works|happens)\b|"
    r"that'?s (?:because|why|how)\b|by\b)", re.I)
_YT_ORDINAL = re.compile(r"^(?:and )?(?:(?:number|step|mistake|tip|reason|rule)\s+)?"
    r"(first|second|third|fourth|fifth|sixth|one|two|three|four|five|six|[1-6])"
    r"(?=\s*[,.:;—-]|\s+(?:is|the|we|you|i)\b)", re.I)
_YT_LIST = re.compile(r"\b(2|3|4|5|6|two|three|four|five|six) "
    r"(?:mistakes|ways|tips|steps|reasons|rules|things|types|examples|tricks|methods)\b", re.I)
_YT_STORY = re.compile(r"\b(?:almost|nearly) (?:lost|died|failed|missed)|\b(?:i|we) (?:thought|feared|worried|expected)\b", re.I)
_YT_COUNT = {s:i for i,forms in enumerate(((),('first','one','1'),('second','two','2'),('third','three','3'),
    ('fourth','four','4'),('fifth','five','5'),('sixth','six','6'))) for s in forms}

def _root_words(anchors):
    # Lightweight inflection matching (pressure/pressures, driver/drivers)
    # without a model or inaccurate synonym inference.
    return frozenset(w[:-1] if len(w)>4 and w.endswith('s') and not w.endswith('ss') else w for w in anchors)

@dataclass(frozen=True)
class _StoryUnit:
    anchors: frozenset
    early_anchor: int
    promise: bool
    deferred: bool
    outcome: bool
    answer: bool
    ordinal: int
    count: int
    story: bool
    late: bool

def _story_unit(u):
    t=u.sentence.text
    early=' '.join(words(t)[:11])
    prefix=len(_anchors(early))
    ordinal=_YT_ORDINAL.search(t)
    count=_YT_LIST.search(t) if re.match(r"^(?:here'?s|here are|these are|there are|you need|the|[2-6]|two|three|four|five|six)\b",t,re.I) else None
    return _StoryUnit(_root_words(u.anchor),prefix,bool(_YT_PROMISE.search(t)),
        bool(_YT_DEFER.search(t)),bool(_YT_OUTCOME.search(t) and not _YT_FUTURE.search(t)),bool(_YT_ANSWER.search(t)),
        _YT_COUNT.get(ordinal[1].lower(),0) if ordinal else 0,
        _YT_COUNT.get(count[1].lower(),0) if count else 0,bool(_YT_STORY.search(t)),
        u.tokens>16 and prefix<2)

def _youtube_story(part, story):
    """Evaluate whether a promised answer/sequence is actually present.

    A question followed by unrelated speech isn't evidence of an answer. An
    explicit answer bridge can carry a different vocabulary; an unrelated
    question or topic with no shared anchor is kept for manual review.
    """
    first,last=part[0],part[-1]
    lead=story[0]
    flags=[]
    if lead.late: flags.append('delayed_premise')
    if lead.ordinal: flags.append('list_context_missing')
    if any(q.deferred for q in story): flags.append('deferred_payoff')
    hook_penalty=18*lead.late + 16*bool(lead.ordinal)
    linked=lead.anchors
    direct_answer=False
    actual_outcomes=[]
    for idx,(u,q) in enumerate(zip(part[1:],story[1:]),1):
        overlap=bool(linked & q.anchors)
        bridge=q.answer and u.tokens>=5 and len(q.anchors)>=2
        # An explicit causal answer can introduce fresh nouns. Do not give
        # matching credit just for a because buried in an unrelated sentence.
        if first.question and not u.question and (overlap or (idx==1 and bridge)) and u.tokens>=5 and not u.weak and (q.anchors-lead.anchors or q.answer):
            direct_answer=True
        if q.outcome and (overlap or (u.bridge and idx>1) or (idx==1 and q.answer)) and len(q.anchors)>=2 and u.tokens>=5 and not u.question:
            actual_outcomes.append(idx)
        if overlap or u.bridge or bridge:
            linked=linked|q.anchors
    if first.question and not direct_answer:
        flags.append('answer_not_evidenced')
    for p_idx,promised in enumerate(story):
        if not promised.promise:continue
        # For a pure verbal explanation, a topic-connected explicit answer
        # also closes the loop; narration of the setup doesn't. Check a
        # later promise too, rather than accidentally using an earlier result
        # to justify a newly opened loop.
        resolved=any((q.outcome or q.answer) and bool(promised.anchors&q.anchors)
                     and u.tokens>=6 and not u.question
                     for u,q in zip(part[p_idx+1:],story[p_idx+1:]))
        if not resolved:
            # A coarse caption can contain a whole question plus answer
            # inseparably. Because its internal timing is unknown, don't
            # invent finer cuts; keep an unresolved-looking cue review-only.
            flags.append('promise_not_resolved')
            break
    if lead.count:
        steps={q.ordinal for q in story[1:] if q.ordinal}
        if not set(range(1,lead.count+1)).issubset(steps):
            flags.append('listed_steps_missing')
    if lead.story and not actual_outcomes:
        flags.append('story_outcome_not_evidenced')
    # Prefer the ending that includes the actual result rather than trailing
    # filler or an unrelated new hook; no fixed interval or fabricated words.
    complete=bool(actual_outcomes or direct_answer or lead.count and 'listed_steps_missing' not in flags)
    trailing=(len(part)-1-actual_outcomes[-1]) if actual_outcomes else 0
    return flags,hook_penalty,complete,trailing

_YT_REVIEW_FLAGS=frozenset(('answer_not_evidenced','promise_not_resolved','story_outcome_not_evidenced',
    'listed_steps_missing','list_context_missing','deferred_payoff','delayed_premise'))

def _title(part):
    candidates = [(u.opening + 8 * u.payoff_marker + min(12, 2 * len(u.anchor)),
                   -i, u.sentence.text) for i, u in enumerate(part)
                  if not (u.boilerplate or u.dependent or u.weak) and len(u.anchor) >= 2]
    return title_for(max(candidates)[2]) if candidates else ''

def _evaluate(part, start, end, target, speech, profile, story_result=None):
    u = part[0]; last = part[-1]; text = tidy(' '.join(p.sentence.text for p in part))
    tokens = sum(p.tokens for p in part)
    if tokens < 6 or not any(p.anchor for p in part): return None
    flags = []
    if u.weak: flags.append('weak_opening')
    if u.dependent: flags.append('context_dependent_opening')
    if any(p.boilerplate for p in part): flags.append('intro_outro_or_transition')

    # Topic continuity is lexical evidence, not a semantic model. Pronouns and
    # direct answer/causal linking can carry context between adjacent lines.
    anchors = set().union(*(p.anchor for p in part))
    response = set().union(*(p.anchor for p in part[1:])) if len(part)>1 else set()
    links = 0.; abrupt = 0
    for a,b in zip(part,part[1:]):
        if a.anchor & b.anchor: links += 1.
        elif b.bridge or b.payoff_marker: links += .8
        elif a.question and b.tokens >= 6 and not b.weak and not b.question: links += .7
        else:
            links += .35
            if len(a.anchor) >= 3 and len(b.anchor) >= 3 and b.opening >= 77 and not b.bridge:
                abrupt += 1
    continuity = links / max(1,len(part)-1) if len(part)>1 else .92
    repeated_terms = len(anchors) / max(1,tokens)
    coherence = _clamp(51 + 37*continuity + min(6, 24*repeated_terms) - 10*abrupt, high=96)
    if abrupt: flags.append('possible_topic_change')

    unresolved = last.question
    if unresolved: flags.append('unanswered_ending')
    answered = (u.question and len(part)>1 and not unresolved
                and sum(p.tokens for p in part[1:]) >= 6 and len(response) >= 2
                and not last.weak)
    explicit_payoff = any(p.payoff_marker and len(p.anchor) >= 2 and p.tokens >= 6
                          for p in (part[1:] if len(part)>1 else part))
    linked_close = len(part)>1 and (bool(u.anchor & last.anchor) or bool(last.bridge and len(last.anchor)>=2))
    if unresolved: payoff = 15
    elif answered and explicit_payoff: payoff = 95
    elif answered: payoff = 88
    elif explicit_payoff: payoff = 87 if last.payoff_marker else 80
    elif linked_close: payoff = 77
    elif len(part)==1 and u.tokens >= 11 and len(u.anchor)>=4: payoff = 71
    elif len(part)==1 and u.tokens >= 8 and len(u.anchor)>=3 and u.opening>=68: payoff = 65
    elif len(part)>1 and coherence>=76 and len(last.anchor)>=2: payoff = 68
    else: payoff = 50
    story_complete=False
    hook_penalty=trailing=0
    if story_result is not None:
        story_flags,hook_penalty,story_complete,trailing=story_result
        flags.extend(story_flags)
        if any(f in _YT_REVIEW_FLAGS-{'delayed_premise','list_context_missing'} for f in story_flags):
            payoff=min(52,payoff)
        elif story_complete:
            payoff=max(payoff,92)
    if payoff < 66: flags.append('weak_payoff')

    length = end-start
    density = speech.covered(start,end)
    rate = tokens / max(1,length)
    pacing = _clamp(54+38*min(1,density/.87) - max(0,1.1-rate)*14 - max(0,rate-4.4)*9, high=95)
    boundary, boundary_flags = speech.confidence(u.sentence.start, max(p.sentence.end for p in part),
                                                 u.sentence.opening_kind, last.sentence.ending_kind)
    flags += boundary_flags
    filler_ratio = sum(p.fillers for p in part)/max(1,tokens)
    if filler_ratio >= .11: flags.append('filler_heavy')
    if density < .52: flags.append('low_speech_coverage')
    if rate > 5.5: flags.append('rapid_or_noisy_transcript')
    # Modestly prefer a strong compact 12–35s moment over padding toward
    # target; a full payoff gets priority over duration proximity.
    ideal = max(5., min(target*.50, 14. if profile in ('Universal','YouTube Shorts') else 10.))
    length_penalty = max(0., (ideal-length)/ideal)*5
    hook_axis = max(0,u.opening-hook_penalty)
    score = _clamp(.24*hook_axis + .28*payoff + .20*coherence + .12*pacing + .16*boundary
                   - length_penalty - 8*u.weak - 6*u.dependent - 12*(any(p.boilerplate for p in part))
                   - 8*(unresolved) - min(12, filler_ratio*75) - min(8,trailing*2.5), high=98)
    signals = {'hook': hook_axis, 'payoff': payoff, 'coherence': coherence,
               'pacing': pacing, 'boundary': boundary}
    reasons = []
    if hook_axis >= 68: reasons.append('immediate source hook' if u.early else 'clear source opening')
    if payoff >= 75: reasons.append('setup and payoff')
    reasons.append('complete ending' if last.sentence.ending_kind == 'punctuation' else 'pause-aligned ending')
    if coherence >= 82: reasons.append('coherent topic')
    if u.weak or u.dependent: reasons.append('review opening context')
    if unresolved: reasons.append('unanswered question')
    if story_result is not None and flags and _YT_REVIEW_FLAGS.intersection(flags): reasons.append('review premise or promised resolution')
    if any(p.boilerplate for p in part): reasons.append('intro/outro language')
    if density < .52: reasons.append('low speech coverage')
    return _clip(start,end,score,', '.join(reasons) or 'speech-aligned moment',_title(part),text,boundary,flags,
                 signals,u.hook_text if not _YT_REVIEW_FLAGS.intersection(flags) else '',frozenset().union(*(p.key for p in part)))

def _review(c, extra='Low editorial confidence; review manually before posting.'):
    return replace(c,score=None,reason=extra,quality_flags=tuple(dict.fromkeys((*c.quality_flags,'review_required'))),
                   hook_text='')

def select(duration, target, count, cues, mode='Highlights', profile='Universal', strategy='Best moments', *, blocked=()):
    """Return distinct chronologically ordered moments, each <= requested target.

    Scored clips cannot begin/end within any source speech interval and require
    complete or pause-evidenced sentences. Explicit short/sequential jobs align
    to safe boundaries without scoring. No transcript is an honest visual
    fallback. If spoken content has no safe whole moment within the duration
    limit, return [] rather than slicing arbitrary speech.

    Bound candidate work by a fixed number of endpoints per start and at most
    96 sentence units. Keep only a small diverse candidate pool per time bin.
    """
    try: duration=float(duration); target=min(float(target),duration); count=min(20,int(count))
    except (TypeError,ValueError,OverflowError): return []
    if not math.isfinite(duration) or not math.isfinite(target) or duration<=0 or target<=0 or count<=0: return []
    if strategy not in ('Best moments','More clips'): raise ValueError('Unknown clipping strategy.')
    # Exclusion ranges supplied by the comedy pass prevent a generic fallback
    # from returning the middle of a recognized bit. Merge for logarithmic lookup.
    exclusions=[]
    for a,b in sorted(blocked):
        if exclusions and a<=exclusions[-1][1]:exclusions[-1]=(exclusions[-1][0],max(b,exclusions[-1][1]))
        else:exclusions.append((a,b))
    exclusion_ends=[b for a,b in exclusions]
    def excluded(a,b):
        ix=bisect.bisect_right(exclusion_ends,a+1e-7)
        return ix<len(exclusions) and exclusions[ix][0]<b-1e-7
    clean=normalize_cues(cues,duration)
    if not clean: return sequential(duration,target,count)
    units=sentences(clean,duration)
    if not units: return []
    speech=_Speech(clean,cues)
    if mode=='Sequential' or target<=8:
        return [q for q in _safe_sequential(duration,target,count,units,speech) if not excluded(q.start,q.start+q.length)]

    features=[_features(s) for s in units]
    stories=[_story_unit(f) for f in features] if profile=='YouTube Shorts' else None
    unit_ends=[]
    for s in units: unit_ends.append(max(s.end,unit_ends[-1] if unit_ends else 0.))
    # Long silence, incomplete clauses and genuinely interrupted starts are
    # hard stops. Never join separately timed scenes merely to hit the target.
    next_cut=[len(units)-1]*len(units); stop=len(units)-1
    for i in range(len(units)-1,-1,-1):
        if not units[i].complete:
            stop=i-1
        elif i+1<len(units) and (not units[i+1].complete or units[i+1].opening_kind=='uncertain'
                                  or units[i+1].start-units[i].end>3.5):
            stop=i
        next_cut[i]=stop
    # Use chronologically stratified bounded memory rather than keeping every
    # candidate. A few noisy high-scoring regions cannot crowd out long sources.
    bin_length=max(50.,target*1.7,duration/480.)
    pools=defaultdict(list); best_review=None; admitted=False
    continuation=[_continuation(units,k) for k in range(len(units))] if stories is not None else None
    minimum=max(3.5,min(7.5,target*.30))
    for i,u in enumerate(units):
        if not u.complete or u.opening_kind=='uncertain' or speech.crossing(u.start): continue
        if stories is not None and admitted:
            # Once a rankable moment exists, no review-only fallback can win.
            # Fast-reject starts that the later hard gates would reject anyway.
            origin=features[i]
            if origin.boilerplate or stories[i].late or stories[i].ordinal or stories[i].deferred:
                continue
            if strategy=='Best moments' and (origin.weak or origin.dependent):
                continue
        max_end=min(duration,u.start+target)
        last=min(i+95,next_cut[i],bisect.bisect_right(unit_ends,max_end+1e-9)-1)
        if last<i: continue
        # Consider natural endpoints throughout the permitted length rather
        # than near-target only. Fixed number of candidates <= 12 per start.
        first=max(i,bisect.bisect_left(unit_ends,u.start+minimum*.75))
        if first>last:
            if u.end-u.start>=3.0: first=last=i
            else: continue
        indices={first,last,*range(max(first,last-2),last+1)}
        for ratio in (.35,.55,.75,.9):
            near=bisect.bisect_left(unit_ends,u.start+target*ratio,first,last+1)
            indices.add(min(last,max(first,near)))
        prior_end=unit_ends[i-1] if i else 0.
        batch=defaultdict(list)
        for k in sorted(indices):
            final=units[k]
            if not final.complete: continue
            # All currently selected utterances fit within hard target. No
            # leading/trailing speech or overlap with outside caption intervals.
            final_end=max(s.end for s in units[i:k+1])
            timing=speech.padded(u.start,final_end,duration,target,prior_end)
            if not timing: continue
            start,end=timing
            if end-start<min(3.,minimum) or excluded(start,end): continue
            part=features[i:k+1]
            follow=continuation[k] if continuation is not None else _continuation(units,k)
            story_result=_youtube_story(part,stories[i:k+1]) if stories is not None else None
            if story_result is not None and admitted and (follow or part[-1].question
                    or any(f.boilerplate for f in part) or story_result[0]):
                continue
            c=_evaluate(part,start,end,target,speech,profile,story_result)
            if c is None: continue
            if follow:
                # Preserve the causal follow-through. An out-of-range next
                # sentence is better omitted only as a clearly flagged draft.
                c=replace(c,score=max(0,c.score-12),reason=c.reason+', explanation continues after edit',
                          quality_flags=(*c.quality_flags,'continuation_follows'))
            if best_review is None or (c.score,-c.start,c.length)>(best_review.score,-best_review.start,best_review.length):
                best_review=c
            flags=set(c.quality_flags)
            if flags & {'intro_outro_or_transition','unanswered_ending','continuation_follows'}: continue
            if stories is not None and flags & _YT_REVIEW_FLAGS:
                # Never rank unresolved or misleading narrative as a ready
                # Short, even in More clips. A fallback remains review-only.
                continue
            if strategy=='Best moments':
                if flags & {'weak_opening','context_dependent_opening','weak_payoff','possible_topic_change'}: continue
                if c.score<69 or c.boundary_confidence<65: continue
            elif (c.score<57 or c.boundary_confidence<58
                  or (features[i].weak and ('weak_payoff' in flags or len(features[i].anchor)<3 or c.signals['hook']<55))):
                continue
            elif flags & {'weak_opening','context_dependent_opening','weak_payoff','possible_topic_change'}:
                c=replace(c,quality_flags=(*c.quality_flags,'review_required'))
            admitted=True
            if stories is not None:
                # At one start, gather variants then prune each temporal bin
                # once; top-two-per-anchor pruning is identical on their union.
                batch[int(c.start/bin_length)].append(c)
                continue
            pool=pools[int(c.start/bin_length)]
            pool.append(c)
            # Keep the best variants at distinct temporal anchors; otherwise
            # one source moment with multiple lengths fills the whole bin.
            pool.sort(key=lambda x:(-(x.score or 0),-x.signals.get('payoff',0),x.length,x.start))
            diverse=[]; anchor_counts=defaultdict(int); anchor_step=max(2.,target*.12)
            for q in pool:
                anchor=int(q.start/anchor_step)
                if anchor_counts[anchor]>=2: continue
                anchor_counts[anchor]+=1
                diverse.append(q)
                if len(diverse)>=max(12,min(40,count*3)): break
            pools[int(c.start/bin_length)]=diverse

        if stories is not None:
            for bin_id,variants in batch.items():
                pool=pools[bin_id]+variants
                pool.sort(key=lambda x:(-(x.score or 0),-x.signals.get('payoff',0),x.length,x.start))
                diverse=[]; anchor_counts=defaultdict(int); anchor_step=max(2.,target*.12)
                for q in pool:
                    anchor=int(q.start/anchor_step)
                    if anchor_counts[anchor]>=2: continue
                    anchor_counts[anchor]+=1
                    diverse.append(q)
                    if len(diverse)>=max(12,min(40,count*3)): break
                pools[bin_id]=diverse

    selected=[]
    candidates=[c for pool in pools.values() for c in pool]
    for c in sorted(candidates,key=lambda x:(-(x.score or 0),-x.signals.get('payoff',0),x.length,x.start)):
        if any(c.start < q.start+q.length-1e-7 and q.start < c.start+c.length-1e-7 for q in selected): continue
        if any(min(len(c.terms),len(q.terms))>=5 and similarity(c.terms,q.terms)>=.72 for q in selected): continue
        selected.append(c)
        if len(selected)>=count: break
    if selected: return sorted(selected,key=lambda c:c.start)
    if best_review: return [_review(best_review)]
    # A full source-bounded utterance/region is permitted for manual review if
    # it fits, even if ASR lacks punctuation. Never fabricate a fixed slice of
    # a long incomplete utterance. Multiple separate regions can remain
    # independent after an actual long gap.
    for i,u in enumerate(units):
        if speech.crossing(u.start) or u.opening_kind=='uncertain': continue
        if i>0 and u.start-units[i-1].end <= 3.5 and not units[i-1].complete: continue
        if not u.complete and i+1<len(units) and units[i+1].start-u.end<=3.5: continue
        timing=speech.padded(u.start,u.end,duration,target,unit_ends[i-1] if i else 0.)
        if timing:
            start,end=timing
            boundary,flags=speech.confidence(u.start,u.end,u.opening_kind,u.ending_kind)
            if _continuation(units,i): flags.append('continuation_follows')
            if end-start>=min(3.,target) and not excluded(start,end):
                return [_clip(start,end,None,'Entire timed speech region; sentence completion uncertain. Review manually.',
                              '',u.text,boundary,[*flags,'review_required'])]
    return []
