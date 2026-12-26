"""Synthetic local visual-plan and real FFmpeg adaptive composition checks.

The face coordinates are deterministic detector test doubles; this validates
planning/encoding and scene cuts without claiming a face recognition accuracy
score or downloading any external content.
"""
import json, math, pathlib, subprocess, sys, tempfile, time, unittest
from unittest.mock import patch
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import framing, clipper

def face(l,t,r,b):return framing.Face(l,t,r,b)
def obs(t,faces):return framing.Observation(t,tuple(faces))
def media(*args):
    return subprocess.check_output(['ffmpeg','-nostdin','-v','error',*map(str,args)])
def probe(path):
    return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(path)]))
def fixture(path):
    # Three clearly different source scenes and nonmusical, synthetic noise.
    subprocess.run(['ffmpeg','-nostdin','-v','error','-y',
      '-f','lavfi','-i','color=c=red:s=640x360:r=24:d=3',
      '-f','lavfi','-i','color=c=blue:s=640x360:r=24:d=3,drawbox=x=0:y=0:w=60:h=360:color=yellow:t=fill,drawbox=x=580:y=0:w=60:h=360:color=cyan:t=fill',
      '-f','lavfi','-i','color=c=green:s=640x360:r=24:d=3,drawbox=x=0:y=0:w=80:h=360:color=white:t=fill,drawbox=x=560:y=0:w=80:h=360:color=yellow:t=fill',
      '-f','lavfi','-i','anoisesrc=r=48000:d=9:a=0.04',
      '-filter_complex','[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]',
      '-map','[v]','-map','3:a:0','-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-c:a','aac','-shortest',str(path)],check=True)

def fixture_observations(length=9):
    r=[]
    for i in range(round(length*3)):
        t=i/3
        faces=[face(.55,.13,.76,.50)] if t<3 else [face(.82,.72,.92,.88)] if t<6 else []
        r.append(obs(t,faces))
    return r

class PlannerTests(unittest.TestCase):
    def test_scene_switches_keep_complete_timeline(self):
        plan=framing.adaptive_plan(640,360,9,fixture_observations(),[3,6])
        self.assertEqual([s.mode for s in plan.shots],['speaker','facecam+context','context'])
        self.assertEqual([(s.start,s.end) for s in plan.shots],[(0.,3.),(3.,6.),(6.,9)])
        r=plan.shots[1].roi
        self.assertTrue(0<=r[0]<r[0]+r[2]<=1 and 0<=r[1]<r[1]+r[3]<=1)
        self.assertNotIn('roi',plan.public()[1])
        self.assertIn('2 switches',plan.summary())
    def test_uncertain_detection_and_fast_oscillation_preserve_full_frame(self):
        samples=[obs(i/3,[face(.55,.13,.76,.50)] if i%2 else []) for i in range(30)]
        # Every other sample alone must not be mistaken for continuous
        # confidence even if one-frame misses may occasionally be bridged.
        plan=framing.adaptive_plan(640,360,10,samples)
        self.assertEqual([s.mode for s in plan.shots],['context'])
        wide=[obs(i/3,[face(.08,.14,.28,.50),face(.72,.14,.92,.5)]) for i in range(18)]
        self.assertEqual(framing.adaptive_plan(640,360,6,wide).shots[0].mode,'context')
        portrait=framing.adaptive_plan(360,640,6,wide)
        self.assertEqual(portrait.shots[0].mode,'portrait')
        incomplete=framing.adaptive_plan(640,360,30,[obs(i/3,[]) for i in range(8)])
        self.assertEqual(incomplete.shots[0].mode,'context')
    def test_face_at_caption_zone_and_peripheral_motion_protect_context(self):
        lower=[obs(i/3,[face(.45,.51,.65,.87)]) for i in range(18)]
        self.assertEqual(framing.adaptive_plan(640,360,6,lower).shots[0].mode,'context')
        jump=[obs(i/3,[face(.80-(i%3)*.07,.75,.88-(i%3)*.07,.91)]) for i in range(27)]
        self.assertEqual(framing.adaptive_plan(640,360,9,jump).shots[0].mode,'context')
    def test_disconnected_speakers_not_fake_pan(self):
        o=[obs(i/3,[face(.14,.12,.34,.50)] if i<9 else [face(.65,.12,.85,.50)]) for i in range(18)]
        plan=framing.adaptive_plan(640,360,6,o,[3.])
        self.assertEqual([s.mode for s in plan.shots],['speaker','speaker'])
        self.assertEqual(plan.shots[0].end,3.)
        self.assertLess(plan.shots[0].center,plan.shots[1].center)
        # Without a reliable cut and a sudden large jump, keep full frame.
        plan=framing.adaptive_plan(640,360,6,o,[])
        self.assertEqual(plan.shots[0].mode,'context')
    def test_transition_bound_and_exact_clip_coverage(self):
        samples=[]
        for i in range(108):
            t=i/3
            samples.append(obs(t,[face(.42,.10,.62,.47)] if int(t//3)%2 else []))
        plan=framing.adaptive_plan(640,360,36,samples,[i*3 for i in range(1,12)],max_shots=5)
        self.assertLessEqual(len(plan.shots),5)
        self.assertEqual(plan.shots[0].start,0)
        self.assertEqual(plan.shots[-1].end,36)
        for x,y in zip(plan.shots,plan.shots[1:]):self.assertEqual(x.end,y.start)
    def test_smooth_long_pan_is_bounded_but_keeps_safe_face_intervals(self):
        samples=[]
        for i in range(150):
            t=i/3;x=.17+t*.009
            samples.append(obs(t,[face(x,.14,x+.18,.50)]))
        plan=framing.adaptive_plan(640,360,50,samples)
        shot=plan.shots[0]
        self.assertEqual(shot.mode,'speaker')
        self.assertIsInstance(shot.center,framing.Track)
        points=shot.center.points
        self.assertLessEqual(len(points),8)
        self.assertGreater(points[-1][1]-points[0][1],.3)
        self.assertLess(len(framing.crop_expression(shot.center)),1200)
        for o in samples:
            a,b=next(((a,b) for a,b in zip(points,points[1:]) if a[0]<=o.time<=b[0]),(points[-2],points[-1]))
            center=a[1]+(b[1]-a[1])*max(0,min(1,(o.time-a[0])/(b[0]-a[0])))
            f=o.faces[0];crop_width=360*9/16/640
            self.assertLessEqual(center-crop_width/2,f.left)
            self.assertGreaterEqual(center+crop_width/2,f.right)

class EncodingTests(unittest.TestCase):
    def test_moving_crop_graph_tracks_actual_source_coordinates(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d);src=p/'movement.mp4';out=p/'tracked.mp4'
            subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-f','lavfi','-i',
                'color=c=red:s=640x360:r=24:d=6,drawbox=x=320:y=0:w=320:h=360:color=blue:t=fill',
                '-c:v','libx264','-threads','2','-pix_fmt','yuv420p',str(src)],check=True)
            samples=[]
            for i in range(18):
                t=i/3;x=.08+t*.103
                samples.append(obs(t,[face(x,.14,x+.18,.50)]))
            plan=framing.adaptive_plan(640,360,6,samples)
            self.assertIsInstance(plan.shots[0].center,framing.Track)
            job={'crop':'Adaptive scene','clip_profile':'YouTube Shorts'}
            with patch.object(framing,'inspect_adaptive',return_value=plan):
                clipper.render(src,out,0,6,[],job)
            def sample(t):
                return media('-ss',t,'-i',out,'-frames:v','1','-vf','scale=1:1:flags=area','-pix_fmt','rgb24','-f','rawvideo','-')
            early=sample(.3);late=sample(5.5)
            self.assertGreater(early[0],early[2]+90)
            self.assertGreater(late[2],late[0]+90)
            self.assertEqual(job['_shot_plan'][0]['mode'],'speaker')
    def test_actual_three_layout_render_and_source_time_audio_integrity(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d);src=p/'source.mp4';out=p/'adaptive.mp4'
            fixture(src)
            # Exercise actual source sampling and exact scene cut timestamps.
            # Mock detector from source center color; verify robust visual
            # transitions, not identity recognition.
            def detect(rgb):
                r,g,b=map(int,rgb[rgb.shape[0]//2,rgb.shape[1]//2])
                if r>g+60 and r>b+60:return [face(.55,.13,.76,.50)]
                if b>g+60 and b>r+60:return [face(.82,.72,.92,.88)]
                return []
            begun=time.monotonic()
            observations,cuts=framing._sample_scene(src,0,9,640,360,detect)
            sample_time=time.monotonic()-begun
            self.assertGreaterEqual(len(observations),25)
            self.assertTrue(any(abs(c-3)<.05 for c in cuts),cuts)
            self.assertTrue(any(abs(c-6)<.05 for c in cuts),cuts)
            plan=framing.adaptive_plan(640,360,9,observations,cuts)
            self.assertEqual([s.mode for s in plan.shots],['speaker','facecam+context','context'])
            cues=clipper.TimedCues()
            cues.append_spans([(.1,.45,' Original'),(.45,.85,' context.'),(3.1,3.6,' Source'),(3.6,4.0,' detail.')])
            job={'crop':'Adaptive scene','clip_profile':'YouTube Shorts','caption_style':'Native','retain_audio':True,'hook':'Original source'}
            start=time.monotonic()
            with patch.object(framing,'inspect_adaptive',return_value=plan):
                burned,reason=clipper.render(src,out,0,9,cues,job)
            elapsed=time.monotonic()-start
            self.assertTrue(burned);self.assertEqual(job['_shot_plan'],plan.public())
            self.assertIn('2 switches',reason)
            meta=probe(out);v=next(s for s in meta['streams'] if s['codec_type']=='video');a=next(s for s in meta['streams'] if s['codec_type']=='audio')
            self.assertEqual((v['width'],v['height']),(1080,1920));self.assertEqual(v['avg_frame_rate'],'30/1')
            self.assertAlmostEqual(float(v['duration']),9,places=2)
            self.assertAlmostEqual(float(a['duration']),9,places=1)
            self.assertEqual(int(v['nb_frames']),270)
            # Actual output frame content, not only metadata. Each scene's
            # dominant source color remains present across layout boundaries.
            def sample(t):
                return media('-ss',t,'-i',out,'-frames:v','1','-vf','scale=54:96:flags=area','-f','rawvideo','-pix_fmt','rgb24','-')
            def count(data,index,others):
                return sum(data[i+index]>data[i+others[0]]+45 and data[i+index]>data[i+others[1]]+45 for i in range(0,len(data),3))
            self.assertGreater(count(sample(2.8),0,(1,2)),2000)
            self.assertGreater(count(sample(3.2),2,(0,1)),600)
            self.assertGreater(count(sample(5.8),2,(0,1)),600)
            self.assertGreater(count(sample(6.2),1,(0,2)),600)
            # Context-wide third scene's left/right markers remain visible.
            f=sample(7.2)
            def pixel(x,y):
                i=(y*54+x)*3;return tuple(f[i:i+3])
            # Source panel y~23..53 of 96, so color bars remain near either x edge.
            self.assertGreater(min(pixel(2,40)),170)
            self.assertGreater(pixel(51,40)[0],150);self.assertGreater(pixel(51,40)[1],150)
            # At second scene both source-edge marker bars still appear
            # within the lower panel while a source detail appears above.
            f=sample(4.4)
            self.assertTrue(any(pixel(1,y)[0]>150 and pixel(1,y)[1]>150 for y in range(40,66)))
            self.assertTrue(any(pixel(52,y)[1]>150 and pixel(52,y)[2]>150 for y in range(40,66)))
            # Verify output decoding (all frames), retained source audio and
            # no accidental frozen frames/cut gap introduced by the compositor.
            subprocess.run(['ffmpeg','-nostdin','-v','error','-i',str(out),'-f','null','-'],check=True)
            baseline=p/'baseline.mp4'
            begun=time.monotonic()
            clipper.render(src,baseline,0,9,cues,{'crop':'Fit with blur','clip_profile':'YouTube Shorts','caption_style':'Native','retain_audio':True,'hook':'Original source'})
            old=time.monotonic()-begun
            print(f'Visual sampling {sample_time:.2f}s; adaptive render {elapsed:.2f}s vs static blur {old:.2f}s (9s synthetic, 1080x1920, same audio/captions).')
    def test_ffmpeg_failure_falls_back_once_and_cancel_propagates(self):
        job={'crop':'Adaptive scene','clip_profile':'YouTube Shorts'}
        plan=framing.adaptive_plan(640,360,9,fixture_observations(),[3,6])
        with tempfile.TemporaryDirectory() as d:
            src=pathlib.Path(d)/'a.mp4';out=src.with_name('b.mp4')
            with patch.object(framing,'inspect_adaptive',return_value=plan),patch.object(clipper,'_encode_process',side_effect=['filter unavailable',None]) as encode:
                burned,reason=clipper.render(src,out,0,9,[],job)
                self.assertEqual(encode.call_count,2)
                self.assertEqual(job['_shot_plan'][0]['mode'],'context')
                self.assertIn('fallback',job['_shot_plan'][0]['reason'])
            with patch.object(framing,'inspect_adaptive',return_value=plan),patch.object(clipper,'_encode_process',side_effect=RuntimeError('cancelled')) as encode:
                with self.assertRaisesRegex(RuntimeError,'cancelled'):clipper.render(src,out,0,9,[],job)
                self.assertEqual(encode.call_count,1)

if __name__=='__main__':unittest.main()
