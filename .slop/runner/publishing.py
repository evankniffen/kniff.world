"""Source-grounded copy, with no fabricated claims or engagement prediction."""
import re
from collections import Counter
from highlights import terms, tidy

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

def copy_for(title,transcript,context='',disclosure='',affiliate_url=''):
    excerpt=tidy(transcript)
    description=excerpt
    if len(description)>500:
        # Favor a complete source sentence in the description; never
        # generate a claim from a transcript fragment.
        prefix=description[:499]
        ends=[m.end() for m in re.finditer(r'[.!?](?=\s|$)',prefix)]
        if ends and ends[-1]>=len(prefix)*.55:description=prefix[:ends[-1]]
        else:description=(prefix.rsplit(' ',1)[0] or prefix).rstrip('.,:;')+'…'
    if not description:description=tidy(context)[:500] or tidy(title)[:160]
    words=re.findall(r"[^\W\d_][\w]*",excerpt.casefold(),re.UNICODE)
    keywords=terms(excerpt)
    counts=Counter(w for w in words if w in keywords and w not in STOP and 4<=len(w)<=24 and w.isalnum())
    # Meaningful short phrases are derived from neighboring words actually
    # spoken. Avoid generic/engagement tags or guessed product names.
    pairs=Counter(a+b for a,b in zip(words,words[1:]) if a in counts and b in counts and a!=b and len(a+b)<=26)
    # Prefer repeated concrete transcript terms; order stable for distinct clips.
    tags=['#Shorts']
    for w,_ in counts.most_common(3):
        tag='#'+w
        if tag.lower() not in [t.lower() for t in tags]:tags.append(tag)
    if pairs:
        phrase=pairs.most_common(1)[0][0]
        if '#'+phrase not in tags:tags.append('#'+phrase)
    elif len(counts)>3:tags.append('#'+counts.most_common(4)[3][0])
    caption='\n\n'.join(x for x in (tidy(disclosure),description,affiliate_url,' '.join(tags)) if x)
    return {'description':description,'hashtags':' '.join(tags),'post_caption':caption[:4000]}
