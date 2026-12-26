"""Grounded copy regression, partner disclosure, no fake topic/claim."""
import sys,pathlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
from publishing import editorial_copy
source='The battery lasted eight hours during our controlled test. The display remained bright in direct sunshine.'
r=editorial_copy(source,'Device testing','Made-up claim: 100 hours!',disclosure='Paid partnership',affiliate_url='https://example.com/ref',profile='YouTube Shorts')
assert r['title'] in source and '100' not in r['post_caption']
assert r['post_caption'].startswith('Paid partnership') and 'https://example.com/ref' in r['post_caption']
assert '#Shorts' in r['hashtags'] and len(r['hashtags'].split())<=4
r=editorial_copy('Well, you know what? I do not really know.','Interview | Annual Film Awards',profile='YouTube Shorts')
assert not r['title'].lower().startswith(('well','i do')) and r['copy_flags']
assert len(r['title'])<=96
r=editorial_copy('Recording practice improves presentation confidence.','Original URL fixture',profile='YouTube Shorts')
assert 'Recording practice' in r['description']
assert not any(x in r['hashtags'].lower() for x in ['#viral','#trending','#fyp'])
print('EDITORIAL COPY PASS: complete grounded phrases, low-confidence review, relevant tags and disclosures.')

from slop import speech_search_range
from clipper import TimedCues
# Trim inside a phrase even at an exact word edge must not create a
# fake new standalone opening. Trim inside the last phrase is also rejected.
c=TimedCues()
c.append_spans([(0.2,1.,'The first'),(1.,2.,' long'),(2.,3.4,' sentence.')])
c.append_spans([(4.,5.5,'This complete'),(5.5,7.,' example stands alone.')])
c.append_spans([(8.,9.2,'Another explanation'),(9.2,10.,' begins.')])
assert speech_search_range(c,1.,9.2,11.)==(3.4,8.)
# Same crossing constraint for a sentence split across two coarse cues.
assert speech_search_range([(0.,2.,'A complete idea'),(2.,5.,' continues here.'),(6.,10.,'A new standalone sentence.')],2.,10.,11.)==(5.,10.)
print('FOCUSED TRIM PASS: original sentence and word-group edges respected.')
