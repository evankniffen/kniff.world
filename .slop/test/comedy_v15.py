"""Original editorial fixtures, not scraped or copyrighted performance data."""
import sys,pathlib,unittest,tempfile,time,statistics
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import comedy,highlights as base,clipper,publishing
from clipper import TimedCues,detect_audible_gaps

RIDDLE=[(0,4,'Why did the calendar get fired?'),(4.8,8,'Because it took every day off.'),(8,9.5,'[Laughter]'),(11,15,'The office closed early during winter.')]
BIT=[(0,5,'I went to a fancy restaurant with my roommate.'),(5.2,9,'The waiter asked what I wanted for dessert.'),(9.4,13,'I said something that costs less than rent.'),(13.4,17,'But then the waiter brought me the bill for water.'),(17.1,18.5,'[audience laughter]'),(19,22,'And he said the ice was an upgrade.'),(22.8,24,'[laughter]')]
DRY=[(0,4,'My boss decided we needed a meeting about productivity.'),(4.4,8,'He said we need to save time.'),(8.6,12,'But then he scheduled six more meetings.')]
NORMAL=[(0,4,'Why do racing drivers check tire pressure?'),(4.15,9,'Correct tire pressure keeps the tires gripping the road consistently.'),(9.2,15,'That means drivers can brake safely near the limit without losing traction.')]
NO_PAYOFF=[(0,4,'Why did the calendar get fired?'),(4.8,8,'What is the weather forecast for tomorrow?')]
FACTUAL=[(0,5,'I went to a bike shop to replace the chain.'),(5.2,9,'The mechanic told me how to measure chain wear.'),(9.4,13,'The primary reason is that the old chain stretches under pressure.')]
ONE_CUE=[(0,9,'I went to a fancy restaurant, but the waiter said they charge extra for the menu.'),(9.1,10.1,'[laughter]')]

def select(cues,target=60,count=6):return comedy.select(max(b for a,b,t in cues)+1.5,target,count,cues,profile='YouTube Shorts')
class ComedyTests(unittest.TestCase):
    def safe(self,clips,cues,target):
        prev=0
        for c in clips:
            self.assertGreaterEqual(c.start,prev-1e-7);self.assertLessEqual(c.length,target+1e-7)
            for a,b,t in cues:
                self.assertFalse(a+1e-7<c.start<b-1e-7,(a,b,c.start));self.assertFalse(a+1e-7<c.start+c.length<b-1e-7,(a,b,c.start+c.length))
            prev=c.start+c.length
    def test_setup_punchline_reaction_and_no_filler(self):
        for cues in (RIDDLE,BIT,DRY,ONE_CUE):
            c=select(cues)
            self.safe(c,cues,60);self.assertEqual(len(c),1,c)
            self.assertIn('comedy',c[0].signals);self.assertIn(cues[0][2],c[0].transcript)
            self.assertFalse(c[0].hook_text)
        self.assertGreaterEqual(select(RIDDLE)[0].start+select(RIDDLE)[0].length,9.5)
        c=select(BIT)[0];self.assertGreaterEqual(c.start+c.length,24);self.assertIn('ice was an upgrade',c.transcript)
        self.assertLessEqual(c.start,.01)
        # Previous selector often starts with the waiter, missing the restaurant premise.
        old=base.select(25.5,24,4,BIT,profile='YouTube Shorts');new=select(BIT,24,4)
        self.assertTrue(old and new);self.assertLessEqual(new[0].start,old[0].start)
    def test_incomplete_and_short_limit(self):
        for target in (5,7,8,14,18):
            c=select(BIT,target);self.safe(c,BIT,target)
            self.assertFalse(any('comedy' in x.signals for x in c), (target,c))
            self.assertFalse(any('water' in x.transcript or 'ice was an upgrade' in x.transcript or BIT[0][2] in x.transcript for x in c),(target,c))
        self.assertFalse(select(RIDDLE[:3],7))
        self.assertFalse(any('calendar' in x.transcript for x in select(NO_PAYOFF)))
    def test_other_content_and_wording(self):
        for cues in (NORMAL,FACTUAL):
            cs=select(cues);self.assertTrue(cs);self.assertFalse(any('comedy' in x.signals for x in cs),cs)
        # Ordinary mention of laughs isn't actual audience evidence.
        self.assertFalse(any('comedy' in c.signals for c in select([(0,7,'The company published a study about laughter in the workplace.'),(7.3,12,'Researchers used surveys and analyzed the responses.')])))
        shifted=RIDDLE+[(a+30,b+30,t) for a,b,t in RIDDLE]
        self.assertEqual(len(select(shifted)),1)
    def test_no_spoiler_copy_and_timed_caption(self):
        bit=select(BIT)[0]
        copy=publishing.comedy_copy(bit.title,bit.transcript,'Fixture source',disclosure='Paid partnership',affiliate_url='https://example.com/a',profile='YouTube Shorts')
        self.assertIn('restaurant',copy['title']);self.assertNotIn('water',copy['post_caption']);self.assertNotIn('upgrade',copy['post_caption'])
        self.assertTrue(copy['post_caption'].startswith('Paid partnership'));self.assertIn('https://example.com/a',copy['post_caption'])
        one=select(ONE_CUE)[0];copy=publishing.comedy_copy(one.title,one.transcript,'fixture',profile='YouTube Shorts');self.assertNotIn('extra',copy['title']);self.assertNotIn('extra',copy['post_caption'])
        cues=TimedCues();cues.append_spans([(0,.4,'The'),(.4,.8,' ice'),(.8,1.3,' costs'),(1.3,1.8,' rent.')])
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d)/'test.ass';clipper.ass_file(p,cues,0,2,'Native','','','YouTube Shorts',reveal=True)
            rows=[r for r in p.read_text().splitlines() if r.startswith('Dialogue:')]
            self.assertTrue(rows);self.assertIn(r'{\alpha&HFF&}',rows[0])
            # Upcoming visible text is only present inside fully transparent spans.
            for row in rows[:-1]:
                if 'rent.' in row:self.assertIn(r'{\alpha&HFF&}rent.',row)
    def test_measured_sound_not_mislabeled(self):
        import numpy as np
        audio=np.zeros(16000*3,dtype='float32');audio[:16000]=.12
        # Varying audible energy within an otherwise word-free gap.
        for a,b in [(1.05,1.3),(1.5,1.7),(1.8,1.98)]:audio[int(a*16000):int(b*16000)]=.11
        audio[32000:]=.12
        self.assertEqual(detect_audible_gaps(audio,0,[(0,1,'a'),(2,3,'b')],0,3),[(1,2)])
        audio[16000:32000]=0
        self.assertEqual(detect_audible_gaps(audio,0,[(0,1,'a'),(2,3,'b')],0,3),[])
        audio[16000:32000]=.11
        self.assertEqual(detect_audible_gaps(audio,0,[(0,1,'a'),(2,3,'b')],0,3),[])
        c=TimedCues();c.extend(DRY);c.audio_gaps=[(12,13)]
        # Slicing must preserve the relative timing of acoustic evidence.
        self.assertEqual(clipper.slice_cues(c,4,10,relative=True,strict=True).audio_gaps,[(8,9)])
    def test_long_source_bounded(self):
        # 70 minutes with repeated independently grounded scenes and filler.
        cues=[]
        for i in range(120):
            t=i*35;name=['restaurant','museum','office','market'][i%4]
            cues.extend([(a+t,b+t,txt.replace('restaurant',name)) for a,b,txt in BIT]);cues.append((t+26,t+30,'Next segment, thanks for watching.'))
        start=time.monotonic();cs=select(cues,60,10);elapsed=time.monotonic()-start
        self.safe(cs,cues,60);self.assertTrue(cs);self.assertLess(elapsed,5)
        print(f'70-minute fixture: {elapsed:.3f}s, {len(cs)} distinct complete bits')

if __name__=='__main__':unittest.main()
