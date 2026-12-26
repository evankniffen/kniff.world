"""Shorts-only story/copy regression; entirely invented transcript fixtures.

These check editorial hypotheses, not actual viewer behavior. Run with
python test/retention_v14.py. An optional baseline directory containing
pre-V14 highlights.py enables comparative benchmark via --baseline.
"""
import importlib.util
import pathlib
import statistics
import sys
import time
import unittest

sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import highlights as h
from publishing import editorial_copy

FALSE_ANSWER=[
    (0,5,'Why do racing drivers always check their tire pressure?'),
    (5.2,12.1,'The exciting concert tickets sold out because the popular rock band announced another surprise performance.'),
]
TEASER=[
    (0,6,'I discovered a mistake in the espresso machine that I will show you in a minute.'),
    (6.3,13,'The espresso machine was expensive because the shop sells imported stainless steel equipment.'),
]
FULL_LIST=[
    (0,4,'Here are three mistakes that destroy homemade sourdough bread.'),
    (4.2,8,'First, excessive oven heat burns the outside before the center sets.'),
    (8.2,12,'Second, adding too much water makes the dough impossible to shape.'),
    (12.2,17,'Third, cutting the loaf too soon destroys the delicate crumb.'),
]
GOOD_ANSWER=[
    (0,4,'Why do racing drivers check tire pressure?'),
    (4.15,9,'Correct tire pressure keeps the tires gripping the road consistently.'),
    (9.2,15,'That means drivers can brake safely near the limit without losing traction.'),
]
DELAYED=[
    (0,7,'There is something I want to talk about and actually I discovered the battery was severely damaged.'),
    (7.2,14,'The battery eventually failed because its positive terminal had corroded.'),
]
STORY=[
    (0,6,'I thought the broken espresso machine would never brew coffee again.'),
    (6.2,11,'I cleared the blocked valve using a thin wire.'),
    (11.2,16,'Finally, the espresso machine brewed a perfect cup of coffee.'),
]
SOURCE='The battery lasted eight hours during our controlled test. It did not last eight hours during our uncontrolled test. The display remained bright in direct sunshine.'


def select(cues,target=18,count=4,strategy='Best moments',profile='YouTube Shorts'):
    return h.select(max(20,max(b for _,b,_ in cues)+.5),target,count,cues,profile=profile,strategy=strategy)

class RetentionTests(unittest.TestCase):
    def safe(self,clips,cues,target):
        prior=0.
        for c in clips:
            end=c.start+c.length
            self.assertGreaterEqual(c.start,prior-1e-7)
            self.assertLessEqual(c.length,target+1e-7)
            for a,b,_ in cues:
                self.assertFalse(a+1e-7<c.start<b-1e-7)
                self.assertFalse(a+1e-7<end<b-1e-7)
            prior=end
            if c.score is not None:
                self.assertEqual(set(c.signals),{'hook','payoff','coherence','pacing','boundary'})
    def test_cross_topic_question_is_not_answered(self):
        for strategy in ('Best moments','More clips'):
            clips=select(FALSE_ANSWER,strategy=strategy)
            self.safe(clips,FALSE_ANSWER,18)
            self.assertTrue(clips)
            self.assertFalse(any(c.score is not None and 'tire pressure?' in c.transcript for c in clips))
            # Preserve useful independent source speech rather than fabricate a
            # link. Other profiles remain on the original selection contract.
            self.assertTrue(any('concert tickets' in c.transcript for c in clips))
        self.assertTrue(any(c.score is not None and 'tire pressure?' in c.transcript
                            for c in select(FALSE_ANSWER,profile='Universal')))
    def test_unfulfilled_promise_and_delayed_premise(self):
        for fixture in (TEASER,DELAYED):
            for strategy in ('Best moments','More clips'):
                clips=select(fixture,strategy=strategy)
                self.safe(clips,fixture,18)
                self.assertFalse(any(c.score is not None and fixture[0][2] in c.transcript for c in clips))
    def test_list_requires_entire_sequence(self):
        for strategy in ('Best moments','More clips'):
            incomplete=select(FULL_LIST[:2],strategy=strategy)
            self.safe(incomplete,FULL_LIST[:2],18)
            self.assertTrue(incomplete and all(c.score is None for c in incomplete))
            complete=select(FULL_LIST,target=20,strategy=strategy)
            self.safe(complete,FULL_LIST,20)
            self.assertTrue(any(c.score is not None and all(t in c.transcript for _,_,t in FULL_LIST) for c in complete))
    def test_real_payoff_and_context(self):
        for fixture in (GOOD_ANSWER,STORY):
            clips=select(fixture,target=18,count=1)
            self.safe(clips,fixture,18)
            self.assertEqual(len(clips),1)
            self.assertIsNotNone(clips[0].score)
            self.assertIn(fixture[0][2],clips[0].transcript)
            self.assertIn(fixture[-1][2],clips[0].transcript)
            self.assertGreaterEqual(clips[0].signals['payoff'],88)
        limited=select(STORY[:2],target=18,count=1)
        self.assertFalse(any(c.score is not None and STORY[0][2] in c.transcript for c in limited))
    def test_safe_review_fallback_and_duplicate(self):
        one=select([TEASER[0]])
        self.assertTrue(one and all(c.score is None and 'review_required' in c.quality_flags for c in one))
        self.assertTrue(any('promise_not_resolved' in c.quality_flags for c in one))
        self.assertTrue(all(not c.hook_text for c in one))
        repeat=GOOD_ANSWER+[(a+25,b+25,t) for a,b,t in GOOD_ANSWER]
        clips=select(repeat)
        self.safe(clips,repeat,18)
        self.assertEqual(len(clips),1)
        self.assertTrue(all(c.score is None for c in h.select(25,12,4,[],profile='YouTube Shorts')))
    def test_copy_earned_question_contiguous_description_and_tags(self):
        text=' '.join(t for _,_,t in GOOD_ANSWER)
        data=editorial_copy(text,'Fixture interview','Fabricated claim of two million viewers',profile='YouTube Shorts')
        self.assertEqual(data['title'],GOOD_ANSWER[0][2])
        self.assertNotIn('two million',data['post_caption'])
        self.assertTrue(data['description'] in text)
        false=' '.join(t for _,_,t in FALSE_ANSWER)
        data=editorial_copy(false,'Fixture interview',profile='YouTube Shorts')
        self.assertNotIn('?',data['title'])
        self.assertNotIn('tire pressure?',data['description'])
        data=editorial_copy(SOURCE,'Device testing',profile='YouTube Shorts',
                            disclosure='Paid partnership',affiliate_url='https://example.com/ref')
        self.assertIn(data['description'],SOURCE)
        if ('controlled test' in data['description'] and 'direct sunshine' in data['description']):
            self.assertIn('It did not last',data['description']) # no skipped negation
        self.assertTrue(data['post_caption'].startswith('Paid partnership'))
        self.assertIn('https://example.com/ref',data['post_caption'])
        self.assertLessEqual(len(data['hashtags'].split()),4)
        self.assertIn('#Shorts',data['hashtags'])
        self.assertTrue(all(x not in data['hashtags'].lower() for x in ('#viral','#trending','#fyp','#during','#eight')))
        self.assertTrue(set(data)=={'title','description','hashtags','post_caption','copy_flags'})


def benchmark(module):
    cues=[]
    for i in range(800):
        t=i*35
        a=['espresso filter','bicycle tire','sourdough crust','solar panel','camera aperture'][i%5]
        cues.extend([(t,t+3,'Well, you know what?'),
                     (t+3.1,t+7,'I do not really know what happened.'),
                     (t+7.1,t+12,f'Why should technicians carefully check the {a}?'),
                     (t+12.1,t+17,f'The primary reason is that the {a} affects reliable results.'),
                     (t+17.1,t+21.5,f'Because the {a} needs maintenance, accurate testing improves the result.'),
                     (t+21.6,t+26,'Before we begin, please like and subscribe.'),
                     (t+26.1,t+30.5,'And then everyone should check out the description.')])
    samples=[]
    for _ in range(3):
        start=time.perf_counter()
        clips=module.select(28000,30,20,cues,profile='YouTube Shorts')
        samples.append(time.perf_counter()-start)
    return statistics.median(samples), [(c.score,c.transcript) for c in clips]


if __name__=='__main__':
    if len(sys.argv)==3 and sys.argv[1]=='--baseline':
        p=pathlib.Path(sys.argv[2])/'highlights.py'
        spec=importlib.util.spec_from_file_location('v13_baseline_highlights',p)
        old=importlib.util.module_from_spec(spec)
        sys.modules[spec.name]=old
        spec.loader.exec_module(old)
        before,previous=benchmark(old);after,current=benchmark(h)
        print(f'V13 median {before:.3f}s; V14 median {after:.3f}s; {(1-after/before)*100:.1f}% change in selector wall time')
        print(f'V13 clips {len(previous)}; V14 clips {len(current)}; equivalent selection: {previous==current}')
        for name,fixture in [('false answer',FALSE_ANSWER),('teaser',TEASER),('partial list',FULL_LIST[:2]),('delayed premise',DELAYED)]:
            a=old.select(20,18,4,fixture,profile='YouTube Shorts')
            b=h.select(20,18,4,fixture,profile='YouTube Shorts')
            print(name,[(c.score,c.transcript) for c in a], '=>', [(c.score,c.transcript) for c in b])
    else:
        unittest.main()
