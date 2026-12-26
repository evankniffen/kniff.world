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
""".split())

def copy_for(title,transcript,context='',disclosure='',affiliate_url=''):
    excerpt=tidy(transcript)
    description=excerpt
    if len(description)>500:
        description=description[:500].rsplit(' ',1)[0].rstrip('.,:;')+'…'
    if not description:description=tidy(context)[:500] or tidy(title)[:160]
    words=re.findall(r"[A-Za-z][A-Za-z0-9]+",excerpt.lower())
    keywords=terms(excerpt)
    counts=Counter(w for w in words if w in keywords and w not in STOP and 4<=len(w)<=24 and not w.isdigit())
    # Prefer repeated concrete transcript terms; order stable for distinct clips.
    tags=['#Shorts']
    for w,_ in counts.most_common(4):
        tag='#'+w
        if tag.lower() not in [t.lower() for t in tags]:tags.append(tag)
    caption='\n\n'.join(x for x in (tidy(disclosure),description,affiliate_url,' '.join(tags)) if x)
    return {'description':description,'hashtags':' '.join(tags),'post_caption':caption[:4000]}
