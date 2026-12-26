"""Source-grounded editorial presets and copy (no invented claims or viral guarantee)."""
import re
from collections import Counter
from highlights import terms, tidy

# Values are editorial starting points, not platform specification or a claim
# that any exact duration, grade or subtitle treatment guarantees performance.
# Safe margins reserve room for social UI controls; all coordinates 1080x1920.
PROFILES={
 'Universal':dict(seconds=35,caption='Bold',accent='&H0000E8FF&',size=68,margin=440,width=24,group=4,hook=2.1,saturation=1.045,contrast=1.025,description=300,platform_tag='#Shorts'),
 'TikTok':dict(seconds=25,caption='Bold',accent='&H0046CCFF&',size=72,margin=485,width=22,group=3,hook=1.9,saturation=1.09,contrast=1.045,description=180,platform_tag=''),
 'Instagram Reels':dict(seconds=28,caption='Clean',accent='&H00DDD8FF&',size=62,margin=650,width=25,group=4,hook=2.1,saturation=1.035,contrast=1.025,description=240,platform_tag='#Reels'),
 'YouTube Shorts':dict(seconds=35,caption='Bold',accent='&H00FFE753&',size=69,margin=430,width=22,group=4,hook=1.8,saturation=1.045,contrast=1.03,description=350,platform_tag='#Shorts'),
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
    words=re.findall(r"[^\W\d_][\w]*",excerpt.casefold(),re.UNICODE)
    keywords=terms(excerpt)
    counts=Counter(w for w in words if w in keywords and w not in STOP and 4<=len(w)<=24 and w.isalnum())
    pairs=Counter(a+b for a,b in zip(words,words[1:]) if a in counts and b in counts and a!=b and len(a+b)<=26)
    title_words=terms(title)
    ranked=sorted(counts,key=lambda w:(-(counts[w]*2+int(w in title_words)),words.index(w),w))
    tags=[profile['platform_tag']] if profile['platform_tag'] else []
    # Prefer relevant source keywords; never inject viral/trending hashtags or a
    # guessed branded trend. Keep tag sets tight, platform tag where appropriate.
    for w in ranked[:3]:tags.append('#'+w)
    if pairs:
        phrase=pairs.most_common(1)[0][0]
        if '#'+phrase not in tags:tags.append('#'+phrase)
    elif len(ranked)>3:tags.append('#'+ranked[3])
    caption='\n\n'.join(x for x in (tidy(disclosure),description,affiliate_url,' '.join(tags)) if x)
    return {'description':description,'hashtags':' '.join(tags),'post_caption':caption[:4000]}
