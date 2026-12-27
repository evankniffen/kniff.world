"""Realistic conversational regression fixtures with no copied jokes or media."""
import sys,pathlib,time,unittest
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import clipper,story_arc
from story_arc_v18 import LONG,INFO
class ContextTests(unittest.TestCase):
 def test_preceding_prompt_without_reaction_captions(self):
  cues=clipper.TimedCues()
  cues.extend([(0,5,'Tell everyone why you took your bicycle to the repair shop.'),(5.2,11.9,'Was the brake squeak the reason you got banned from the repair shop?')]+[(a+12,b+12,t) for a,b,t in LONG if t!='[Laughter]'])
  cues.audio_gaps=[(a+12,b+12) for a,b,t in LONG if t=='[Laughter]']
  clips=story_arc.select(105,120,5,cues,strategy='Comedy first')
  self.assertEqual(len(clips),1,clips);q=clips[0]
  self.assertLess(q.start,.2);self.assertGreater(q.length,80)
  self.assertIn('Tell everyone',q.transcript);self.assertIn('maintenance plan',q.transcript)
  self.assertNotIn('airport',q.transcript)
  self.assertGreaterEqual(sum(b['kind']=='comic' for b in q.beat_timeline),2)
  self.assertTrue(story_arc.select(105,120,1,cues,strategy='Comedy first',focus_at=47))
  self.assertFalse(story_arc.select(105,120,1,cues,strategy='Comedy first',focus_at=90))
 def test_dry_dialogue_and_information(self):
  dry=[q for q in LONG if q[2]!='[Laughter]']
  clips=story_arc.select(90,120,5,dry,strategy='Comedy first')
  self.assertTrue(clips);self.assertIn('comedy_structure_only',clips[0].quality_flags)
  fallback=story_arc.select(80,120,5,INFO,strategy='Comedy first')
  self.assertTrue(fallback);self.assertNotIn('comedy',fallback[0].signals);self.assertIn('comedy_not_verified',fallback[0].quality_flags)
  self.assertTrue(story_arc.select(80,120,5,INFO,strategy='Best moments'))
 def test_distinct_earliest_context_not_unrelated(self):
  before=[(0,5,'The election office opened an additional polling station.'),(5.1,12,'Moving on, let us discuss a repair story.')]
  cues=before+[(a+18,b+18,t) for a,b,t in LONG]
  clips=story_arc.select(112,120,5,cues,strategy='Comedy first')
  self.assertTrue(clips);self.assertGreaterEqual(clips[0].start,17.8)
  self.assertNotIn('polling station',clips[0].transcript)
 def test_fast_bounded_selection(self):
  cues=[(a+90*i,b+90*i,t) for i in range(56) for a,b,t in LONG]
  start=time.monotonic();clips=story_arc.select(5040,120,5,cues,strategy='Comedy first');elapsed=time.monotonic()-start
  self.assertTrue(clips);self.assertLess(elapsed,6)
  print(f'V19 context-first selection on 84-minute original transcript fixture: {elapsed:.3f}s')
if __name__=='__main__':unittest.main()
