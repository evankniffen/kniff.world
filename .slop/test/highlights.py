"""Editorial selection and encoding regression tests. No copyrighted material or model download."""
import sys, pathlib, tempfile, subprocess, json, unittest
from types import SimpleNamespace
from unittest.mock import patch
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import highlights, framing, clipper, slop
CUES=[
 (0,4,'Hey everyone, welcome back to another video.'),
 (4.5,9,'Please subscribe and thanks for watching.'),
 (12,16,'Why do some teams miss their deadlines?'),
 (16.2,21,'The problem is that they measure output instead of progress.'),
 (21.2,27,'Because everyone sees the actual bottleneck, the team can fix it.'),
 (31,35,'Um, like, basically, you know, that thing.'),
 (38,42,'How can a beginner get better at public speaking?'),
 (42.2,48,'Record a two minute practice talk and listen to one specific part.'),
 (48.2,53,'The result is a focused exercise rather than a vague goal.'),
 (56,59,'And that is what I was saying.'),
]
class TestHighlights(unittest.TestCase):
 def test_complete_distinct_moments_not_padding(self):
  clips=highlights.select(62,23,5,CUES)
  self.assertEqual(len(clips),2)
  for clip,region in zip(clips,[(12,27),(38,53)]):
   self.assertLess(abs(clip.start-region[0]),.25)
   self.assertLess(abs(clip.start+clip.length-region[1]),.25)
   self.assertLessEqual(clip.length,23)
   self.assertGreaterEqual(clip.score,75)
   self.assertIn('setup and payoff',clip.reason)
  self.assertLessEqual(clips[0].start+clips[0].length,clips[1].start)
 def test_repeated_topics_novelty_and_silent_fallback(self):
  dup=CUES+[(a+70,b+70,t) for a,b,t in CUES]
  clips=highlights.select(132,23,10,dup)
  self.assertEqual(len(clips),2)
  self.assertTrue(all(c.score is None for c in highlights.select(20,8,2,[])))
  self.assertEqual(len(highlights.select(7,3,2,[(.1,2.7,'One.'),(3.1,5.8,'Two.') ])),2)
 def test_framing_conservative(self):
  c,r=framing.choose(1920,1080,[[(.64,.73,.03)]]*6)
  self.assertAlmostEqual(c,.685,places=2)
  self.assertIsNone(framing.choose(1920,1080,[[(.12,.22,.03),(.75,.85,.03)]]*6)[0])
  self.assertIsNone(framing.choose(1920,1080,[[],[],[]])[0])
 def test_actual_word_timing_and_ass_sanitization(self):
  with tempfile.TemporaryDirectory() as d:
   f=pathlib.Path(d)/'captions.ass';c=clipper.TimedCues()
   c.append_group([SimpleNamespace(start=.05,end=.35,word=' Focus'),SimpleNamespace(start=.40,end=.80,word=' now'),SimpleNamespace(start=.80,end=1.20,word=' {\\evil}')])
   self.assertTrue(clipper.ass_file(f,c,0,2,'Bold','',''))
   data=f.read_text();self.assertIn('0:00:00.05,0:00:00.40',data)
   self.assertIn(r'{\c&H0000E8FF&}Focus',data)
   self.assertNotIn(r'{\evil',data)
 def test_real_mp4_and_crop(self):
  with tempfile.TemporaryDirectory() as d:
   d=pathlib.Path(d);src=d/'original.mp4';tgt=d/'smart.mp4'
   subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','testsrc2=s=640x360:r=24:d=5','-c:v','libx264','-threads','2',str(src)],check=True)
   c=clipper.TimedCues();c.append_group([SimpleNamespace(start=.1,end=.8,word=' Original'),SimpleNamespace(start=.8,end=1.7,word=' footage.')])
   with patch.object(framing,'inspect',return_value=(.68,'stable face-aware crop')):
    result=clipper.render(src,tgt,0,3,c,{'crop':'Smart reframe','caption_style':'Bold','retain_audio':False})
   self.assertEqual(result,(True,'stable face-aware crop'))
   self.assertAlmostEqual(slop.verify_video(tgt),3,places=1)
   self.assertTrue(tgt.stat().st_size>20000)
if __name__=='__main__':unittest.main()
