"""Original performed-bit fixtures, including actual A/B/A video keyframes."""
import pathlib,sys,tempfile,subprocess,unittest,time,json
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import sketches,story_arc,highlights as h,slop
from adaptive_v20 import noisy

# A fake sponsor joke which deliberately resembles advertisement copy.
# Preserve the host prompt, edited intro, five exchanges and actual closing.
PARODY=[
 (0,5,'We were discussing the community theatre rehearsal.'),
 (5.2,10.3,'Did you ever finish that fake commercial for the theatre?'),
 (10.5,14.4,'Yes, we made a fake commercial. Roll the ad.'),
 (16,20.2,'Are you tired of losing the remote control?'),
 (20.5,25.2,'Introducing our new invention: a remote control for the remote control.'),
 (25.5,32.0,'The first remote turns on the second remote and the second remote turns on the lamp.'),
 (32.3,38.0,'But wait, there is more. For just nine cardboard coins, you receive a third remote.'),
 (38.3,43.0,'This remote is labeled instructions, but it does not have any buttons.'),
 (43.1,47.2,'Side effects include finding twelve remotes and forgetting which one belongs to the television.'),
 (47.3,48.7,'[Laughter]'),
 (49,55,'Operators are standing by to tell you to unplug the television.'),
 (55.2,60,'Not available in stores. Please do not actually order it.'),
 (60.1,62,'[Laughter]'),
 (63,66,'That was our fake commercial.'),
 (67,71,'Now back to the podcast.'),
 (72,77,'The theatre has hired someone to paint the scene behind the curtain.'),
]
REAL_AD=[
 (0,5,'A quick word from our sponsor.'),
 (5.2,10,'This episode is sponsored by a real subscription service.'),
 (10.2,16,'Introducing the new version of their calendar application.'),
 (16.2,25,'Are you tired of tracking meetings in multiple calendars?'),
 (25.2,34,'The subscription synchronizes your calendar and sends meeting reminders.'),
 (34.2,40,'Use our promo code and check the link in the description.'),
 (41,45,'Thanks very much to the calendar company for sponsoring us.'),
 (46,49,'Now back to the podcast.'),
]
# Cold-open ad-style spoof without "fake", "sketch" or any laughter label.
# Visual bracket and pitch structure provide evidence, not certainty.
UNMARKED=[
 (0,5,'The studio kitchen has been a problem for months.'),
 (6,10,'Nobody can open the drawer because it sticks.'),
 (13,18,'Are you tired of washing dishes?'),
 (18.2,25,'Introducing the revolutionary disposable plate cover.'),
 (25.1,32,'But wait, there is more. For just nine cardboard coins you get another plate.'),
 (32.1,39,'Our product lets you put the dirty plate inside the clean plate.'),
 (39.5,45,'Side effects include running out of space to put your plates.'),
 (45.4,52,'Call now and receive a plate that will fit inside another plate.'),
 (52.2,58,'Terms and conditions apply.'),
 (62,67,'The kitchen drawer was repaired this morning.'),
 (67.2,72,'The contractor fixed the door on the west side of the building.'),
]
ISLAND=sketches.VisualIsland(11,13,58,61,.45)

class SketchTests(unittest.TestCase):
 def test_text_only_parody_preserves_setup_and_signoff(self):
  q=story_arc.select(90,120,1,PARODY,strategy='Comedy first')[0]
  self.assertIn('parody_or_sketch',q.quality_flags)
  self.assertLessEqual(q.start,5.2);self.assertGreaterEqual(q.start+q.length,66)
  self.assertLess(q.start+q.length,72)
  self.assertIn('Not available in stores',q.transcript)
  self.assertNotIn('hired someone',q.transcript)
 def test_not_a_real_ad_classifier(self):
  self.assertFalse(sketches.select(55,120,5,REAL_AD))
  self.assertFalse(sketches.select(55,120,5,REAL_AD,[sketches.VisualIsland(0,5,43,46,.5)]))
 def test_ad_style_without_markers_uses_visual_pair(self):
  self.assertFalse(sketches.select(80,120,5,UNMARKED))
  q=story_arc.select(80,120,1,UNMARKED,strategy='Comedy first',visual_islands=[ISLAND])[0]
  self.assertIn('ad_style_bit',q.quality_flags);self.assertIn('commercial_context_unverified',q.quality_flags)
  self.assertIn('visual_return_detected',q.quality_flags)
  self.assertLessEqual(q.start,13);self.assertGreaterEqual(q.start+q.length,58);self.assertLess(q.start+q.length,67)
  self.assertNotIn('contractor',q.transcript)
  self.assertNotIn('comedy',q.signals)
 def test_split_markers_and_exact_cap(self):
  split=[(a,b,t) for a,b,t in PARODY if a!=10.5]+[(10.5,11.8,'Yes we made a'),(11.8,12.8,'fake commercial.'),(12.8,14.4,'Roll the ad.')]
  split.sort()
  q=sketches.select(90,120,3,split)[0]
  self.assertLessEqual(q.start,5.2);self.assertGreaterEqual(q.start+q.length,66)
  self.assertFalse(sketches.select(90,30,3,split))
  for a,b,_ in split:
   self.assertFalse(a+1e-6<q.start<b-1e-6 or a+1e-6<q.start+q.length<b-1e-6)
 def test_mixed_45_min_source_includes_full_sketch(self):
  cues=[(a,b,t) for a,b,t in noisy(True) if not (1200<=a<1290)]+[(a+1200,b+1200,t) for a,b,t in PARODY]
  cues.sort();t=time.monotonic();qs=story_arc.select(2700,120,8,cues,strategy='Comedy first')
  self.assertEqual(len(qs),8)
  q=next(x for x in qs if 'parody_or_sketch' in x.quality_flags)
  self.assertLessEqual(q.start,1205.2);self.assertGreaterEqual(q.start+q.length,1266)
  self.assertLess(time.monotonic()-t,6)
  print('45-minute mixed fixture: retained complete',round(q.length,1),'second parody within',len(qs),'drafts in',round(time.monotonic()-t,3),'s')
 def test_actual_keyframe_pair(self):
  with tempfile.TemporaryDirectory() as d:
   root=pathlib.Path(d);p=root/'cutaway.mp4'
   # Same visual composition at beginning and end; an edited 48s insert.
   subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','color=c=0x23242a:s=320x180:r=12:d=12',
      '-f','lavfi','-i','color=c=0xf2b93b:s=320x180:r=12:d=48','-f','lavfi','-i','color=c=0x23242a:s=320x180:r=12:d=20',
      '-filter_complex','[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]','-map','[v]','-c:v','libx264','-g','24','-keyint_min','24','-sc_threshold','0','-pix_fmt','yuv420p','-threads','2',str(p)],check=True)
   t=time.monotonic();islands=sketches.inspect(p,0,80,120,budget=12)
   self.assertTrue(islands,islands);island=islands[0]
   self.assertLessEqual(island.before,12);self.assertGreaterEqual(island.after,60);self.assertLessEqual(island.after,64)
   q=story_arc.select(80,120,1,UNMARKED,strategy='Comedy first',visual_islands=islands)[0]
   self.assertIn('ad_style_bit',q.quality_flags)
   self.assertLessEqual(q.start,13);self.assertGreaterEqual(q.start+q.length,60)
   print('Actual FFmpeg keyframe islands:',islands,'scan',round(time.monotonic()-t,3),'s')
   # Full clip output: no downloaded video or added music, original provided
   # subtitle text, actual encoded Shorts and entire original scene layout.
   slop.write_srt(root/'cutaway.srt',UNMARKED)
   job={'title':'Original staged advert fixture','format':'clip','source':'cutaway.mp4','caption_mode':'Provided SRT','captions_srt':'cutaway.srt','rights':{'basis':'owned','commercial_use':True,'evidence':'Original generated color scene and authored captions'},'monetization':'none','clip_profile':'YouTube Shorts','clip_strategy':'Comedy first','clip_seconds':120,'max_clips':1,'crop':'Adaptive scene','caption_style':'Native','retain_audio':False}
   jid=slop.do_render(job,root,root/'exports');folder=root/'exports'/jid
   m=json.loads((folder/'render_manifest.json').read_text())['video_outputs'][0]
   self.assertEqual(m['editorial_version'],21);self.assertIn('ad_style_bit',m['quality_flags'])
   self.assertTrue(m['shot_plan'] and all(s['mode']=='context' for s in m['shot_plan']))
   self.assertGreaterEqual(m['source_end'],60);self.assertLessEqual(m['source_start'],13)
   self.assertIn('Terms and conditions', (folder/'clip-01.srt').read_text())
   self.assertNotIn('contractor',(folder/'clip-01.srt').read_text())
   self.assertIn('original color treatment',m['edit_notes'])
   self.assertNotIn('Terms and conditions',m['post_caption'])
   print('V21 actual sketch render:',m['duration'],'seconds, full composition and captions, exact source metadata')
if __name__=='__main__':unittest.main()
