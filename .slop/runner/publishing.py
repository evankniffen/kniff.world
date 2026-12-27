"""Source-grounded editorial presets and copy (no invented claims or viral guarantee)."""
import re
from collections import Counter
from highlights import (terms, tidy, _anchors, _root_words, _YT_PROMISE,
                        _YT_DEFER, _YT_LIST, _YT_ANSWER, _YT_OUTCOME, _YT_STORY)

# Values are editorial starting points, not platform specification or a claim
# that any exact duration, grade or subtitle treatment guarantees performance.
# Safe margins reserve room for social UI controls; all coordinates 1080x1920.
PROFILES={
 'Universal':dict(seconds=35,caption='Bold',accent='&H0000E8FF&',size=68,margin=440,width=24,group=4,hook=2.1,saturation=1.045,contrast=1.025,description=300,platform_tag='#Shorts'),
 'TikTok':dict(seconds=25,caption='Bold',accent='&H0046CCFF&',size=72,margin=485,width=22,group=3,hook=1.9,saturation=1.09,contrast=1.045,description=180,platform_tag=''),
 'Instagram Reels':dict(seconds=28,caption='Clean',accent='&H00DDD8FF&',size=62,margin=650,width=25,group=4,hook=2.1,saturation=1.035,contrast=1.025,description=240,platform_tag='#Reels'),
 'YouTube Shorts':dict(seconds=90,caption='Bold',accent='&H00FFE753&',size=69,margin=430,width=22,group=4,hook=1.8,saturation=1.045,contrast=1.03,description=350,platform_tag='#Shorts'),
 'Facebook Reels':dict(seconds=50,caption='Clean',accent='&H003BF0FF&',size=65,margin=440,width=24,group=5,hook=2.4,saturation=1.025,contrast=1.02,description=360,platform_tag='#Reels'),
 'Snapchat Spotlight':dict(seconds=35,caption='Yellow',accent='&H0000F4FF&',size=74,margin=480,width=21,group=3,hook=1.7,saturation=1.065,contrast=1.035,description=150,platform_tag='#Spotlight'),
}

def profile_for(name='Universal'):
    if name not in PROFILES:raise ValueError('Unknown clip profile.')
    return PROFILES[name]

STOP=set("""people thing things video clip clips example really something anything
everything think going want need gonna kinda basically actually definitely
today tomorrow yesterday here there first second another original footage
because could would should every always never maybe talking talking about
makes making using getting doing being know knows said says say saying
look looking see seeing good better best great little much many most more
less well also simply question answer reason result use used help make
let lets that's you're we're theyre it's don't didn't isn't aren't
shorts short viral trending fyp subscribe channel click follow share
""".split())

def complete_sentences(text):
    return [tidy(s) for s in re.split(r'(?<=[.!?])\s+',tidy(text)) if tidy(s)]

def opener(text):
    """Exact source phrase, not an invented hook or somebody's reconstructed quote."""
    first=complete_sentences(text)
    if not first:return ''
    line=first[0]
    # Avoid detached pronouns/transitions or advertising filler as automatic overlays.
    if re.match(r'^(?:and|but|so|because|um|uh|yeah|hey everyone|welcome|thanks for watching)\b',line,re.I):return ''
    if 3<=len(line.split())<=10 and len(line)<=74 and len(terms(line))>=2:return line
    # Use a precise contiguous first clause only at a natural punctuation break.
    for m in re.finditer(r'[,:;—](?=\s|$)',line):
        phrase=line[:m.start()].strip()
        if 4<=len(phrase.split())<=10 and len(phrase)<=62 and len(terms(phrase))>=2:
            return phrase
    return ''

def title_for(opening,fallback):
    first=complete_sentences(opening)
    if first:
        title=first[0].strip('“”"')
        if len(title)<=90 and len(title.split())<=14:return title.rstrip('.,:;')
        phrase=opener(title)
        if phrase:return phrase.rstrip('.,:;')
        # An ellipsis truthfully indicates a truncated exact excerpt.
        return (' '.join(title.split()[:12])[:94]).rstrip('.,:; ')+'…'
    return tidy(fallback)[:100]

def copy_for(title,transcript,context='',disclosure='',affiliate_url='',profile='Universal'):
    profile=profile_for(profile)
    excerpt=tidy(transcript)
    limit=profile['description']
    sentences=complete_sentences(excerpt)
    description=''
    # Compact, source-derived context and payoff instead of the complete transcript.
    # Preserve sentence order and never silently negate/alter a source statement.
    for sentence in sentences:
        if len(description)+(1 if description else 0)+len(sentence)>limit:break
        description=(' '.join((description,sentence))).strip()
        if len(description)>=limit*.65:break
    if not description and excerpt:
        prefix=excerpt[:max(1,limit-1)]
        description=(prefix.rsplit(' ',1)[0] or prefix).rstrip('.,:;')+'…' if len(excerpt)>limit else excerpt
    if not description:description=tidy(context)[:limit] or tidy(title)[:160]
    # Legacy callers retain a single-word fallback; the editorial pipeline
    # chooses stronger multi-word topic phrases instead.
    hashtags=_discovery_tags(excerpt,title,description,profile,phrases=False)
    return {'description':description,'hashtags':hashtags,
            'post_caption':_post_caption(description,hashtags,disclosure,affiliate_url)}

# V13: title/description construction from the actual selected moment. The
# source title supplies a topic anchor, never an unsupported claim. We do
# not generate sensational headlines, pretend a quote was spoken, or copy
# titles from unrelated videos.
WEAK_OPEN = re.compile(r"^(?:and\b|but\b|so\b|well\b|um\b|uh\b|yeah\b|okay\b|ok\b|you know\b|i mean\b|i don['’]t (?:really )?know\b|why don['’]t we\b|moving (?:on|along)\b|next (?:up|category)\b|anyway\b|like\b|thanks for\b|welcome\b)",re.I)
DEICTIC = re.compile(r"^(?:he|she|it|they|this|that|these|those|there|here|you|i|we)\b",re.I)
FILLER = set("uh um hmm yeah okay ok well stuff kind sort thing things people really like just actually know mean going think gonna wanna probably basically video videos game games clip clips time today right good nice name work make something another category next came come down also around over under from onto with into upon where when which what whose only about even after before while once much very than then four five free three two one says said got getting made take took given taking puts went going seen show seen looked looking".split())
ANCHOR_STOP = STOP | FILLER | set("hosted own show live stream full official featuring featuring ft episode podcast watch highlights compilation people".split())

def _valid_sentence(text):
    s=tidy(text)
    return bool(6<=len(s.split())<=28 and s[-1:] in '.?!' and not WEAK_OPEN.match(s)
                and len(terms(s)-FILLER)>=3 and not re.search(r'\b(?:and|or|but|because|the|a|an|to|of|for|with)\s*[.!?]$',s,re.I))

def _clean_title(s):
    s=tidy(s).strip('“”"')
    # Do not cut through a word, or add punctuation implying a different
    # speech act. Capitalize the first character only, preserving names.
    if len(s)>96:return ''
    s=s.rstrip('.,:;')
    return s[:1].upper()+s[1:] if s else ''

def _anchor(source_title, excerpt):
    title=tidy(source_title)
    if not title:return ''
    # Even a genuine source title may refer to a completely different
    # subject or disclose the payoff. Only use a short title phrase which
    # actually occurs in the clip. Never infer a guest, event or product.
    for part in re.split(r'\|| · ',title):
        p=part.strip(' -–—:')
        if (2<=len(p.split())<=7 and 5<=len(p)<=55
            and not WEAK_OPEN.match(p) and len(terms(p)-ANCHOR_STOP)>=2
            and re.search(r'(?<!\w)'+re.escape(p)+r'(?!\w)',excerpt,re.I)):
            return p
    return ''

# Search-like phrases, not concatenations of arbitrary neighboring words.
# Keep the extraction deliberately conservative, avoiding claims, numbers,
# pronouns, common verb/adverb pairs and generic engagement bait.
TAG_STOP=ANCHOR_STOP | set("""
    ad ads sponsored sponsor sponsorship paid affiliate promotion promotional
    viral trending fyp fy foryou shorts reels spotlight youtube tiktok instagram facebook
    during eight nine seven six ten eleven twelve hundred thousand hours hour
    minutes minute seconds second days years weeks months tested test last lasted
    final finally again after before through whenever remained always really
    sometimes usually almost exactly clearly suddenly correct entire whole same
    direct actually amazing insane shocking unbelievable biggest greatest ultimate
    check checks checked keep keeps keeping kept improve improves improved
    affect affects affecting affect explain explains explained control controlled
    uncontrolled compared compare compares learn learns learned happen happens
    get gets got give gives given bring brings tells tell listen listens listening
    show shows shown move moves moving reveal reveals revealed watch watches
    why how when where who whose whom what which these those them they their
    might must cannot nothing neither nor both either each enough onto near
    still only just even without inside outside rather together across
    asr source authorized highlight highlights fixture excerpt review
    """.split())
_TOKEN = re.compile(r"[^\W\d_]+",flags=re.UNICODE)

def words_safe(text):
    return _TOKEN.findall(tidy(text).casefold())

def _content_word(w):
    return len(w)>=3 and len(w)<=28 and w not in TAG_STOP and w.isalpha() and w in terms(w)

def _topic_phrases(excerpt,headline='',description=''):
    found=Counter()
    for m in re.finditer(r'(?<!\w)(?=([^\W\d_]+) +([^\W\d_]+)(?!\w))',tidy(excerpt),re.UNICODE):
        a,b=(x.casefold() for x in m.groups())
        if a!=b and len(a+b)<=32 and _content_word(a) and _content_word(b):
            found[a+' '+b]+=1
    topic_words=Counter(w for w in words_safe(excerpt) if _content_word(w))
    def rank(phrase):
        # Recurring phrases are strongest. Then prioritize phrases actually
        # shared by the headline/description and spoken excerpt.
        return (found[phrase]*7+
                5*bool(re.search(r'(?<!\w)'+re.escape(phrase)+r'(?!\w)',headline,re.I))+
                3*bool(re.search(r'(?<!\w)'+re.escape(phrase)+r'(?!\w)',description,re.I))+
                min(4,sum(topic_words[w] for w in phrase.split())))
    return sorted(found,key=lambda p:(-rank(p),len(p),p))

def _hashtag(phrase):
    words=phrase.split()
    # CamelCase improves legibility for multi-word hashtags. Single-word
    # tags keep the established spelling used by local publishing exports.
    return '#'+(''.join(w[:1].upper()+w[1:] for w in words) if len(words)>1 else words[0])

def _discovery_tags(excerpt,headline,description,settings,phrases=True):
    words=[w for w in words_safe(excerpt) if _content_word(w) and len(w)>=4]
    counts=Counter(words)
    title_words=terms(headline);desc_words=terms(description)
    ranked=sorted(counts,key=lambda w:(-(3*counts[w]+3*(w in title_words)+int(w in desc_words)),words.index(w),w))
    tags=[];covered=set()
    limit=3 if settings['platform_tag'] else 3
    if phrases:
        for phrase in _topic_phrases(excerpt,headline,description):
            parts=set(phrase.split())
            if covered & parts:continue
            # Do not propose weak, isolated pairs from unrelated dialogue.
            # Every phrase must be in the headline or at least repeated.
            present=re.search(r'(?<!\w)'+re.escape(phrase)+r'(?!\w)',headline,re.I)
            repeated=len(re.findall(r'(?<!\w)'+re.escape(phrase)+r'(?!\w)',excerpt,re.I))>1
            if not (present or repeated):continue
            tags.append(_hashtag(phrase));covered.update(parts)
            if len(tags)>=2:break
    for word in ranked:
        if len(tags)>=limit:break
        if word in covered or (phrases and counts[word]==1 and word not in title_words):
            continue
        tags.append(_hashtag(word));covered.add(word)
    if settings['platform_tag']:tags.append(settings['platform_tag'])
    return ' '.join(tags)

def _post_caption(description,hashtags,disclosure,affiliate_url):
    # Commercial disclosures must be visible before the promotional text;
    # preserve links verbatim. Normal profile lengths leave ample room.
    return '\n\n'.join(x for x in (tidy(disclosure),description,affiliate_url,hashtags) if x)[:4000]

def _shorts_question_earned(sentence,following):
    subject=_root_words(_anchors(sentence))
    for idx,response in enumerate(following):
        if response.endswith('?'):break
        if len(response.split())<5 or len(_anchors(response))<2:continue
        if (subject & _root_words(_anchors(response))) or (idx==0 and _YT_ANSWER.search(response)):
            return True
    return False

def _shorts_title(excerpt,sentences,source_title,anchor,preferred,flags):
    # An exact complete source sentence gives viewers a real premise, not a
    # recycled viral headline. Favor the opening or short question with an
    # evidenced answer. Never promise a list/reveal solely from metadata.
    candidates=[]
    for i,s in enumerate(sentences):
        if not _valid_sentence(s) or len(s)>96:continue
        if _YT_PROMISE.search(s) or _YT_DEFER.search(s) or _YT_LIST.search(s):continue
        if s.endswith('?') and not _shorts_question_earned(s,sentences[i+1:]):continue
        if _YT_STORY.search(s) and not any(_YT_OUTCOME.search(x) and bool(_root_words(_anchors(s))&_root_words(_anchors(x))) for x in sentences[i+1:]):continue
        first_person=bool(re.match(r'^(?:i|we)\s',s,re.I)) and len(_anchors(' '.join(s.split()[:11])))>=2
        if DEICTIC.match(s) and not first_person:continue
        # A nearby explicit qualification cannot be amputated from a claim.
        # Prefer a neutral label/other complete sentence rather than a title
        # that implies the opposite of the next statement.
        if not s.endswith('?') and any(re.search(r'\b(?:but|however|except|not|never|only|unless|actually|instead)\b',n,re.I)
                    and bool(_root_words(_anchors(s))&_root_words(_anchors(n))) for n in sentences[i+1:i+3]):
            continue
        topic=terms(s)-ANCHOR_STOP
        if len(topic)<2:continue
        compact=len(s.split())
        # A concise specific opening is more useful on a small screen than
        # the longest sentence containing the most nouns.
        rank=5*min(5,len(topic))+max(0,11-2*abs(compact-9))
        rank+=9*(i==0)+8*s.endswith('?')+5*bool(re.search(r'\b(?:because|instead|but|difference|problem|reason|how|why)\b',s,re.I))
        rank+=3*bool(re.search(r'\b\d+\b',s))+1*(tidy(preferred)==s)
        candidates.append((rank,-i,s))
    if candidates:return _clean_title(max(candidates)[2])
    # Topic labels use the source event plus an actual phrase, never an
    # unrelated source title presented as something said in this clip.
    phrases=_topic_phrases(excerpt)
    flags.append('Review title; weak standalone headline')
    if anchor:
        if phrases and terms(phrases[0])-terms(anchor):
            return _clean_title(anchor+': '+phrases[0][:1].upper()+phrases[0][1:]) or _clean_title(anchor)
        return _clean_title(anchor)
    if phrases:return _clean_title(phrases[0])
    return 'Authorized highlight'

def _shorts_description(title,excerpt,sentences,anchor,context,flags,limit):
    # Pick an actual contiguous passage with a clear topic and answer.
    # Never silently join non-adjacent sentences; an omitted middle clause
    # can reverse the meaning or change who a sentence references.
    prefix=''
    candidates=[]
    for i,first in enumerate(sentences):
        if WEAK_OPEN.match(first) or _YT_DEFER.search(first) or len(terms(first)-FILLER)<2:continue
        if first.endswith('?') and not _shorts_question_earned(first,sentences[i+1:]):continue
        run=''
        for j,s in enumerate(sentences[i:i+5],i):
            if len(prefix)+len(run)+(1 if run else 0)+len(s)>limit:break
            # Do not carry a CTA, follow-up promise or new unresolved question
            # into the summary unless it is part of the contiguous excerpt.
            if j>i and (_YT_DEFER.search(s) or re.search(r'\b(?:like and subscribe|thanks for watching)\b',s,re.I)):break
            run+=' '+s if run else s
            if not run.endswith(('.','!','?')):continue
            if run.endswith('?'):continue
            rank=(min(8,len(terms(run)&terms(title)))*4+min(6,len(terms(run)-ANCHOR_STOP))*2
                  +5*bool(_YT_OUTCOME.search(run))+4*(i==0)+min(4,j-i)*2)
            candidates.append((rank,-i,-len(run),run))
    if candidates:return prefix+max(candidates)[3]
    if excerpt:
        # Preserve fallback's contiguous prefix and explicitly mark excerpt
        # truncation, even if no punctuation was available.
        text=excerpt
        if len(text)>limit-len(prefix):
            text=text[:max(1,limit-len(prefix)-1)]
            text=(text.rsplit(' ',1)[0] or text).rstrip('.,:;')+'…'
        flags.append('Review description; limited complete speech')
        return prefix+text
    flags.append('Review description; no transcript')
    return tidy(context)[:limit] or tidy(title)[:limit]

def editorial_copy(transcript,source_title,preferred='',context='',disclosure='',affiliate_url='',profile='Universal'):
    """Use one source-grounded editorial policy for every platform."""
    settings=profile_for(profile)
    excerpt=tidy(transcript)
    sentences=complete_sentences(excerpt)
    anchor=_anchor(source_title,excerpt)
    flags=[]
    title=_shorts_title(excerpt,sentences,source_title,anchor,preferred,flags)
    desc=_shorts_description(title,excerpt,sentences,anchor,context,flags,settings['description'])
    hashtags=_discovery_tags(excerpt,title,desc,settings)
    return dict(title=title,description=desc[:1000],hashtags=hashtags,
                post_caption=_post_caption(desc,hashtags,disclosure,affiliate_url),copy_flags=flags)

def comedy_copy(setup,transcript,source_title,context='',disclosure='',affiliate_url='',profile='Universal'):
    """Use only the genuine premise in public copy; never reveal the punchline.

    `setup` is a contiguous source opening chosen by the bit selector, not a
    fabricated viral headline. Hashtags derive only from the premise.
    """
    from highlights import title_for as setup_title
    premise=tidy(setup)
    flags=[]
    if not premise or premise.rstrip('…').casefold() not in tidy(transcript).casefold():
        premise=''
        flags.append('Review title; comedy premise unavailable')
    title=setup_title(premise) or 'Authorized highlight'
    if not premise:
        title='Authorized highlight'
    settings=profile_for(profile)
    limit=settings['description']
    desc=premise
    if len(desc)>limit:
        prefix=desc[:limit-1]
        desc=(prefix.rsplit(' ',1)[0] or prefix).rstrip('.,:; ')+'…'
    if not desc:
        desc='Authorized highlight'
    # No source-title, context-note, punchline or ending may enter comedy
    # discovery metadata. The only non-spoken tag is the platform label.
    hashtags=_discovery_tags(premise,title,desc,settings)
    return {'title':title,'description':desc,'hashtags':hashtags,
            'post_caption':_post_caption(desc,hashtags,disclosure,affiliate_url),'copy_flags':flags}
