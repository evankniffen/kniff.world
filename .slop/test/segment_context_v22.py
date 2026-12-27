"""Original multi-joke regression: complete chapters and continued sketches."""
import pathlib,sys,time,unittest
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import story_arc,sketches,segment_context
from adaptive_v20 import noisy
from sketches_v21 import PARODY

DIALOGUE=[
 (0,8,'Tell everyone about your first day volunteering at the aquarium.'),
 (8.2,16,'I signed up at the aquarium to help because they needed a volunteer to arrange the feeding buckets.'),
 (16.2,24,'The aquarium supervisor explained that each bucket had a label for a different animal.'),
 (24.3,32,'I told her the bucket with my own name seemed like a confusing lunch arrangement.'),
 (32.1,34,'[Laughter]'),
 (34.2,42,'She said my badge was tied to the bucket because I kept losing the badge.'),
 (42.2,50,'But then I said the badge ought to be wearing me instead of the other way around.'),
 (50.2,52,'[Laughter]'),
 (52.2,61,'The next feeding bucket was for a turtle, and the supervisor explained where the turtle was hiding.'),
 (61.2,69,'I told her I was impressed that the turtle had already negotiated a private office.'),
 (69.2,71.5,'[Laughter]'),
 (71.7,80,'The supervisor asked whether I had counted the turtle because the feeding sheet required a count.'),
 (80.2,90,'I said I was counting slowly so the turtle would not feel pressured to file paperwork.'),
 (90.2,92.5,'[Laughter]'),
 (92.7,101,'She handed me a clipboard because the aquarium needed somebody to record all the feeding times.'),
 (101.2,109,'And I said the clipboard now had a more official job title than I did.'),
 (109.2,111.5,'[Laughter]'),
 (111.7,120,'She finally showed me where to return each feeding bucket after the aquarium closed.'),
 (120.2,128,'But then I asked whether I should return the badge to the bucket or sign the bucket out as a volunteer.'),
 (128.2,131,'[Laughter]'),
 (131.2,140,'In the end I learned that every aquarium volunteer needed to return their badge at closing time.'),
 (140.2,144,'And that was my final afternoon at the aquarium.'),
 (145,149,'Moving on, the library has a new system for issuing cards.'),
 (149.2,156,'The library started installing scanners at the checkout counter.'),
]
# False signoff during a fake advert. The real final gag comes much later.
SKIT=PARODY[:12]+[
 (60.1,62,'[Laughter]'),(63,66,'That was our fake commercial.'),
 (66.2,70,'And we are back with a second remote control for the remote control.'),
 (70.2,79,'Introducing the remote control emergency hotline, located inside the remote control.'),
 (79.2,87,'But wait, there is more. Our operator has lost the remote control to the emergency hotline.'),
 (87.2,90,'[Laughter]'),
 (90.2,98,'The operator has an instruction sheet that only says to call the operator.'),
 (98.2,106,'Side effects include having a meeting with the remote control instead of watching television.'),
 (106.1,109,'[Laughter]'),
 (109.2,118,'Not available in stores, because the stores have decided to hide their remote controls.'),
 (118.1,121,'[Laughter]'),
 (121.2,130,'That was our entire fake commercial about remote controls.'),
 (130.2,136,'And the theatre has decided the remote control should get top billing in the commercial.'),
 (136.1,138.4,'[Laughter]'),
 (139,143,'Now back to the podcast.'),
 (144,150,'The theatre has hired a painter for the curtain.'),
]
# Preserve a complete older segment in the presence of a too-long one.
OTHER=[(a+330,b+330,t) for a,b,t in DIALOGUE]
class SegmentTests(unittest.TestCase):
 def assert_safe(self,cues,q,cap):
  self.assertLessEqual(q.length,cap+1e-6)
  self.assertFalse(any(a+1e-6<q.start<b-1e-6 or a+1e-6<q.start+q.length<b-1e-6 for a,b,_ in cues))
 def test_full_story_through_last_joke(self):
  qs=story_arc.select(160,180,1,DIALOGUE,strategy='Comedy first')
  self.assertTrue(qs);q=qs[0];self.assert_safe(DIALOGUE,q,180)
  self.assertLessEqual(q.start,.01);self.assertGreaterEqual(q.start+q.length,144)
  self.assertIn('first day volunteering',q.transcript)
  self.assertIn('sign the bucket out',q.transcript)
  self.assertNotIn('library',q.transcript)
  self.assertGreaterEqual(sum(x['kind']=='comic' for x in q.beat_timeline),5)
  self.assertIn('whole_segment_candidate',q.quality_flags)
  print('Complete conversation:',round(q.length,2),'s,',sum(x['kind']=='comic' for x in q.beat_timeline),'distinct source reaction/comic cues')
 def test_sketch_false_signoff_and_host_followups(self):
  qs=story_arc.select(153,180,1,SKIT,strategy='Comedy first');self.assertTrue(qs)
  q=qs[0];self.assert_safe(SKIT,q,180)
  self.assertIn('parody_or_sketch',q.quality_flags)
  self.assertLessEqual(q.start,5.2);self.assertGreaterEqual(q.start+q.length,138.4)
  self.assertIn('emergency hotline',q.transcript);self.assertIn('top billing',q.transcript)
  self.assertNotIn('painter',q.transcript)
  self.assertGreaterEqual(sum(x['kind']=='comic' for x in q.beat_timeline),4)
  self.assertFalse(sketches.select(153,90,4,SKIT))
  print('Complete staged commercial and follow-up:',round(q.length,2),'s')
 def test_known_overlength_segment_never_excerpted(self):
  stretched=[(a*1.6,b*1.6,t) for a,b,t in DIALOGUE]
  cues=stretched+OTHER
  qs=story_arc.select(490,180,3,cues,strategy='Comedy first')
  self.assertTrue(qs,qs)
  for q in qs:
   self.assert_safe(cues,q,180)
   self.assertFalse(q.start<230.4 and q.start+q.length>0,(q.start,q.length,q.reason))
  self.assertTrue(any('sign the bucket out' in q.transcript for q in qs))
 def test_no_premature_end_due_to_explicit_short_cap(self):
  qs=story_arc.select(160,90,5,DIALOGUE,strategy='Comedy first')
  self.assertFalse(any(q.start<144 and q.start+q.length>0 for q in qs),qs)
 def test_full_source_latency(self):
  cues=noisy(True)
  begin=time.monotonic();qs=story_arc.select(2700,180,10,cues,strategy='Comedy first')
  self.assertEqual(len(qs),10);self.assertLess(time.monotonic()-begin,6)
  self.assertTrue(all('Tell everyone' in q.transcript and 'final afternoon' in q.transcript for q in qs))
  print('45-min coverage:',len(qs),'complete passages in',round(time.monotonic()-begin,3),'s')
if __name__=='__main__':unittest.main()
