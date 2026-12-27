"""Editorial selection and encoding regression tests. No copyrighted material or model download."""
import sys, pathlib, tempfile, subprocess, json, unittest
from types import SimpleNamespace
from unittest.mock import patch
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import highlights, framing, clipper, slop, publishing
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

 def test_low_confidence_and_nested_cues(self):
  intro=[(0,7,'Hey everyone welcome back to my channel and thanks for watching!'),(7.1,15,'Please subscribe before we start because it supports this channel.')]
  clips=highlights.select(20,16,6,intro)
  self.assertEqual(len(clips),1)
  self.assertIsNone(clips[0].score)
  self.assertIn('review',clips[0].reason.lower())
  malformed=[(0,5,'A regular source cue.'),(1,2,'Short nested.'),(4,8,'A regular source cue.'),(float('nan'),4,'Invalid.')]
  self.assertEqual(len(highlights.normalize_cues(malformed,8)),3)
  self.assertTrue(all(0<=c.start<8 and c.start+c.length<=8.001 for c in highlights.select(8,7,2,malformed)))
 def test_word_slice_and_strict_srt_metadata(self):
  c=clipper.TimedCues()
  c.append_group([SimpleNamespace(start=0,end=.4,word=' Outside'),SimpleNamespace(start=.4,end=.9,word=' Inside'),SimpleNamespace(start=.9,end=1.2,word=' correctly.'),SimpleNamespace(start=1.2,end=1.7,word=' Later')])
  c.append((1.1,4,'Coarse subtitle with following speech'))
  trimmed=clipper.slice_cues(c,.4,.8,strict=True)
  self.assertEqual([t for _,_,t in trimmed],['Inside correctly.'])
  self.assertEqual(len(trimmed.groups),1)
  self.assertTrue(all(.4<=a<b<=1.2+.001 for a,b,_ in trimmed.groups[0]))
  with tempfile.TemporaryDirectory() as d:
   f=pathlib.Path(d)/'captions.ass'
   self.assertTrue(clipper.ass_file(f,trimmed,.4,.8,'Bold','',''))
   content=f.read_text()
   self.assertIn('Inside',content)
   self.assertNotIn('Outside',content)
   self.assertNotIn('Later',content)
   self.assertNotIn('Coarse',content)
   # Relative timeline respects the trim offsets.
   relative=clipper.slice_cues(c,.4,.8,relative=True,strict=True)
   self.assertAlmostEqual(relative.groups[0][0][0],0,places=5)
 def test_srt_parser_and_long_subtitles(self):
  with tempfile.TemporaryDirectory() as d:
   path=pathlib.Path(d)/'test.srt'
   path.write_text('1\n00:00:00,100 --> 00:00:01,500\n<i>Recording &amp; review.</i>\n\n2\n00:00:00,200 --> 00:00:02,000\nRecording & review.\n\n3\nmalformed --> time\nInvalid\n\n4\n00:00:03,000 --> 00:00:02,000\nReversed\n')
   self.assertEqual(slop.transcript(path),[(.1,2.,'Recording & review.')])
   f=path.with_suffix('.ass')
   text='Practice speaking slowly and review your delivery before moving on to the next speaking challenge. Keep the final sentence visible.'
   self.assertTrue(clipper.ass_file(f,[(0,8,text)],0,8,'Clean','',''))
   events=[line.rsplit(',,',1)[1] for line in f.read_text().splitlines() if line.startswith('Dialogue:')]
   self.assertTrue(all(x.count(r'\N')<=1 for x in events))
   self.assertIn('visible.',events[-1])
 def test_ffmpeg_waveform_avoids_pyav_19_decoder_regression(self):
  import numpy as np
  with tempfile.TemporaryDirectory() as d:
   d=pathlib.Path(d);src=d/'authorized-fixture.wav';model=d/'model';model.mkdir()
   subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','anoisesrc=r=44100:d=5:a=0.03','-ac','2',src],check=True)
   calls=[]
   class FixtureModel:
    def transcribe(self,audio,**kwargs):
     # Reproduce the incompatible path-decoder failure from the live job.
     if isinstance(audio,(str,pathlib.Path)):raise TypeError("open() got an unexpected keyword argument 'metadata_errors'")
     selftest.assertIsInstance(audio,np.ndarray);selftest.assertEqual(audio.dtype,np.float32)
     selftest.assertTrue(np.isfinite(audio).all());selftest.assertGreater(float(np.max(np.abs(audio))),0)
     calls.append(len(audio))
     word=SimpleNamespace(start=.5,end=.9,word=' Example.')
     return [SimpleNamespace(start=.5,end=.9,text=' Example.',words=[word])],SimpleNamespace(duration=len(audio)/16000)
   selftest=self
   with patch.object(clipper,'speech_model',return_value=FixtureModel()),patch.object(clipper,'SPEECH_CHUNK_SECONDS',2),patch.object(clipper,'SPEECH_OVERLAP_SECONDS',.25):
    cues=clipper.transcribe(src,model)
   self.assertEqual(len(calls),3)
   self.assertLessEqual(max(calls),40000)
   self.assertEqual([round(c[0],2) for c in cues],[.5,2.25,4.25])
   self.assertTrue(all(c[2]=='Example.' for c in cues))
 def test_silent_source_no_speech_model_requirement(self):
  with tempfile.TemporaryDirectory() as d:
   d=pathlib.Path(d)
   src=d/'original.mp4'
   subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','testsrc2=s=360x640:r=24:d=4','-c:v','libx264','-threads','2',src],check=True)
   job={'title':'Silent original','format':'clip','rights':{'basis':'owned','commercial_use':True,'evidence':'Synthetic test footage'},'monetization':'none','source':src.name,'caption_mode':'Auto speech','max_clips':1,'clip_seconds':3,'crop':'Fit','retain_audio':True}
   with patch.object(clipper,'transcribe',side_effect=AssertionError('No model needed without an audio stream')):
    ident=slop.do_render(job,d,d/'out')
   result=json.loads((d/'out'/ident/'render_manifest.json').read_text())['video_outputs']
   self.assertEqual(len(result),1)
   self.assertFalse(result[0]['captions'])
   self.assertIsNone(result[0]['score'])
   self.assertAlmostEqual(result[0]['duration'],3,places=1)
   self.assertEqual(result[0]['hashtags'],'#Shorts')
   out=d/'out'/ident/result[0]['file']
   self.assertFalse(slop.probe_media(out)[1])
 def test_platform_presets_preserve_source_metadata(self):
  expected={'Universal':35,'TikTok':25,'Instagram Reels':28,'YouTube Shorts':90,'Facebook Reels':50,'Snapchat Spotlight':35}
  self.assertEqual({k:v['seconds'] for k,v in publishing.PROFILES.items()},expected)
  self.assertEqual(publishing.opener('Why do some teams miss their deadlines?'),'Why do some teams miss their deadlines?')
  self.assertEqual(publishing.opener('And that is where they went.'),'')
  text='Record focused practice talks. Listen to each recording and measure your progress.'
  for profile in expected:
   copy=publishing.copy_for('Focused practice',text,'','','',profile)
   self.assertNotIn('#viral',copy['hashtags'])
   self.assertIn('#record',copy['hashtags'])
   self.assertLessEqual(len(copy['hashtags'].split()),5)
   self.assertTrue(text.startswith(copy['description']))
  with tempfile.TemporaryDirectory() as td:
   p=pathlib.Path(td)/'native.ass';c=clipper.TimedCues()
   c.append_spans([(i*.25,(i+1)*.25,' '+word) for i,word in enumerate('Focused practice creates clear progress today.'.split())])
   for profile in expected:
    settings=publishing.PROFILES[profile]
    self.assertTrue(clipper.ass_file(p,c,0,3,'Native','Focused practice creates clear progress.','',profile))
    script=p.read_text()
    self.assertIn(settings['accent'],script)
    self.assertIn(r'\t(0,110,\fscx100\fscy100)',script)
    self.assertIn(f",{settings['margin']},1",script)
    self.assertIn('Focused',script)
 def test_dynamic_framing_conservative_and_actual_render(self):
  times=[i*1.0 for i in range(8)]
  boxes=[[(.2+i*.055,.30+i*.055,.03)] for i in range(8)]
  planned,reason=framing.plan(1920,1080,boxes,times)
  self.assertIsInstance(planned,framing.Track)
  self.assertIn('smooth',reason)
  self.assertIsNone(framing.plan(1920,1080,[[(.1,.2,.04),(.7,.8,.04)]]*8,times)[0])
  self.assertIsNone(framing.plan(1920,1080,boxes[:3]+[[]]*5,times)[0])
  with tempfile.TemporaryDirectory() as d:
   d=pathlib.Path(d);src=d/'source.mp4';tgt=d/'pan.mp4'
   subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','testsrc2=s=640x360:r=24:d=3','-c:v','libx264','-threads','2',str(src)],check=True)
   c=clipper.TimedCues();c.append_spans([(.1,.4,' Moving'),(.4,1.2,' source.')])
   with patch.object(framing,'inspect',return_value=(planned,reason)):
    result=clipper.render(src,tgt,0,3,c,{'crop':'Smart reframe','caption_style':'Native','clip_profile':'Snapchat Spotlight','retain_audio':False})
   self.assertEqual(result,(True,reason))
   self.assertEqual(slop.verify_video(tgt),3)
 def test_verified_transcript_cache_and_mutation_isolation(self):
  with tempfile.TemporaryDirectory() as d:
   d=pathlib.Path(d);model=d/'model';model.mkdir();(model/'model.bin').write_bytes(b'fixture')
   c=clipper.TimedCues();c.append_spans([(.1,.4,' Original'),(.4,1.2,' source.')])
   clipper._transcript_cache.clear()
   with patch.object(clipper,'transcribe',return_value=c) as asr:
    first=clipper.transcribe_cached(d/'source',model,source_hash='a'*64)
    second=clipper.transcribe_cached(d/'renamed-source',model,source_hash='a'*64)
    self.assertEqual(asr.call_count,1)
    second.groups.clear()
    third=clipper.transcribe_cached(d/'source',model,source_hash='a'*64)
    self.assertEqual(len(third.groups),1)
    clipper.transcribe_cached(d/'source',model,source_hash='b'*64)
    clipper.transcribe_cached(d/'source',model)
    self.assertEqual(asr.call_count,3)
   clipper._transcript_cache.clear()
if __name__=='__main__':unittest.main()
