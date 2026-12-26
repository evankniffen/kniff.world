"""Render validation + optional A/B benchmark on deterministic, original synthetic footage.

Run from slop_web: python test/render_perf_v14.py
Optional comparison: SLOP_BASELINE_RUNNER=/path/to/v13/runner python test/render_perf_v14.py
No download, model, GPU, or production account is needed. Timings are observations,
not hardware-independent speed assertions. The plan is held constant to isolate
composition performance (detector precision is tested separately).
"""
import importlib.util
import json
import os
import pathlib
import re
import statistics
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import clipper, framing, publishing

def media(*args):
    return subprocess.check_output(['ffmpeg','-nostdin','-v','error',*map(str,args)])

def make_source(path,rate):
    # Moving synthetic test patterns behind fixed context markers provide
    # more realistic encoding work than still/solid color test footage.
    # Pure synthetic, nonmusical noise exercises continuous audio on scene cuts.
    args=['-y']
    for left,right in (('magenta','red'),('yellow','cyan'),('white','yellow')):
        args.extend(['-f','lavfi','-i',
          f'testsrc2=s=960x540:r={rate}:d=2,drawbox=x=0:y=0:w=110:h=540:color={left}:t=fill,drawbox=x=850:y=0:w=110:h=540:color={right}:t=fill'])
    args.extend(['-f','lavfi','-i','anoisesrc=r=48000:d=6:a=0.035:seed=476',
      '-filter_complex_threads','2','-filter_complex','[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]',
      '-map','[v]','-map','3:a','-c:v','libx264','-preset','ultrafast','-threads','2','-r',str(rate),
      '-pix_fmt','yuv420p','-c:a','aac','-shortest',path])
    media(*args)

def plan():
    return framing.ScenePlan((
       framing.Shot(0,2,'speaker','fixture: observed single subject',center=.48),
       framing.Shot(2,4,'facecam+context','fixture: observed facecam',roi=(.78,.08,.18,.3)),
       framing.Shot(4,6,'context','fixture: full context')))

def cues():
    c=clipper.TimedCues()
    c.append_spans([(0.12,.31,' Small'),(.32,.59,' changes'),(.60,.88,' make')])
    c.append_spans([(.89,1.10,' better'),(1.11,1.6,' clips.'),(2.12,2.7,' Preserve'),(2.7,3.05,' full'),(3.05,3.3,' context.')])
    c.append_spans([(4.03,4.38,' Keep'),(4.38,4.71,' visual'),(4.71,5.25,' details.' )])
    return c

def sample(path,t):
    return media('-ss',t,'-i',path,'-frames:v','1','-vf','scale=54:96:flags=area','-f','rawvideo','-pix_fmt','rgb24','-')

def verify(test,path):
    data=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(path)]))
    v=next(s for s in data['streams'] if s['codec_type']=='video')
    a=next(s for s in data['streams'] if s['codec_type']=='audio')
    test.assertEqual((v['width'],v['height'],v['avg_frame_rate'],int(v['nb_frames'])),(1080,1920,'30/1',180))
    test.assertAlmostEqual(float(v['duration']),6,places=2)
    test.assertLessEqual(abs(float(v['duration'])-float(a['duration'])),.05)
    test.assertEqual(v['codec_name'],'h264');test.assertEqual(a['codec_name'],'aac')
    test.assertEqual(v['pix_fmt'],'yuv420p')
    media('-i',path,'-f','null','-')
    # Whole context is visible in both wide modes; check both edges.
    f=sample(path,2.8)
    def pixel(x,y):
        i=(y*54+x)*3;return tuple(f[i:i+3])
    test.assertTrue(any(pixel(1,y)[0]>150 and pixel(1,y)[1]>150 for y in range(40,66)))
    test.assertTrue(any(pixel(52,y)[1]>150 and pixel(52,y)[2]>150 for y in range(40,66)))
    f=sample(path,4.8)
    test.assertGreater(min(pixel(2,40)),160)
    test.assertGreater(min(pixel(51,40)[:2]),140)
    f=sample(path,5.5)
    test.assertNotEqual(sample(path,4.3),f,'motion should remain visible')

def parse_cards(path):
    result=[]
    for line in path.read_text(encoding='utf-8').splitlines():
        if not line.startswith('Dialogue:'):continue
        fields=line.split(',',9)
        if fields[3]!='Caption':continue
        def as_seconds(t):
            h,m,s=t.split(':')
            return int(h)*3600+int(m)*60+float(s)
        result.append((as_seconds(fields[1]),as_seconds(fields[2]),re.sub(r'\{.*?\}','',fields[9])))
    return result

class RenderValidation(unittest.TestCase):
    def test_short_caption_phrases_safe_wrap_no_stacking(self):
        with tempfile.TemporaryDirectory() as d:
            dst=pathlib.Path(d)/'clip.ass';c=cues()
            # External subtitle timing errors or overlap must never stack.
            c.append((4.18,5.52,'MULTIWIDE WIDEWORDS 画面字幕視覚 context'))
            self.assertTrue(clipper.ass_file(dst,c,0,6,'Native','Source-based hook','Paid promotion','YouTube Shorts'))
            cards=parse_cards(dst)
            self.assertTrue(all(a<b for a,b,_ in cards))
            self.assertTrue(all(b<=a+.0001 for (_,b,_),(a,_,_) in zip(cards,cards[1:])),cards)
            self.assertTrue(all(len(txt.split(r'\N'))<=2 for _,_,txt in cards))
            self.assertTrue(all(clipper._glyph_width(line)<=publishing.profile_for('YouTube Shorts')['width']+.01
                            for _,_,txt in cards for line in txt.split(r'\N')))
            # Whole phrase grouping is source-timed, across the ASR's
            # artificial chunk boundary; first span is 3 words, then 2.
            self.assertTrue(any(txt.replace(r'\N',' ')=='Small changes make' for _,_,txt in cards))
            self.assertTrue(any(txt.replace(r'\N',' ')=='better clips.' for _,_,txt in cards))
            self.assertIn('Paid promotion',dst.read_text(encoding='utf-8'))

    def test_native_caption_actual_pixel_safe_area(self):
        # Render wide Latin words on matte, inspect the actual subtitle
        # pixels rather than assuming every display font follows our widths.
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d);dst=root/'cap.ass'
            c=clipper.TimedCues();c.append_spans([(.01,.46,' WWWWWW'),(.46,.95,' WWWWWW')])
            clipper.ass_file(dst,c,0,1,'Native','','','YouTube Shorts')
            raw=subprocess.check_output(['ffmpeg','-nostdin','-v','error','-f','lavfi','-i',
                'color=c=black:s=1080x1920:r=30:d=1','-vf','ass=cap.ass','-ss','0.25',
                '-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','-'],cwd=root)
            import numpy as np
            v=np.frombuffer(raw,dtype=np.uint8).reshape((1920,1080,3))
            y,x=np.where(v.max(axis=-1)>130)
            self.assertGreater(len(x),1000,'Caption must be visibly rendered')
            self.assertGreaterEqual(int(x.min()),75);self.assertLessEqual(int(x.max()),915)
            self.assertLessEqual(int(y.max()),1920-publishing.profile_for('YouTube Shorts')['margin']+10)

    def test_optimized_graph_has_legacy_retry(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d);src=root/'source.mp4';out=root/'out.mp4'
            layout=framing.context_plan(6)
            job={'crop':'Adaptive scene','clip_profile':'YouTube Shorts'}
            with patch.object(framing,'inspect_adaptive',return_value=layout),patch.object(framing,'high_frame_rate',return_value=True),patch.object(clipper,'_encode_process',side_effect=['FFmpeg failure',None]) as enc:
                _,reason=clipper.render(src,out,0,6,[],job)
                self.assertEqual(enc.call_count,2)
                def graph(args):
                    cmd=args[0][0];return cmd[cmd.index('-filter_complex')+1]
                first,second=map(graph,enc.call_args_list)
                self.assertIn('color=0x101114',first);self.assertIn('boxblur=',second)
                self.assertNotIn('setpts=PTS-STARTPTS,fps=30,',second)
                self.assertIn('fallback',job['_shot_plan'][0]['reason'])
            with patch.object(framing,'high_frame_rate',return_value=True),patch.object(clipper,'_encode_process',side_effect=['FFmpeg failure',None]) as enc:
                clipper.render(src,out,0,6,[],{'crop':'Fit with blur'})
                self.assertEqual(enc.call_count,2)
                self.assertNotIn('[0:V:0]fps=30,',enc.call_args.args[0][enc.call_args.args[0].index('-filter_complex')+1])

    def test_motion_render_and_ab(self):
        baseline_dir=os.environ.get('SLOP_BASELINE_RUNNER')
        baseline=None
        if baseline_dir:
            spec=importlib.util.spec_from_file_location('clipper_baseline',pathlib.Path(baseline_dir)/'clipper.py')
            baseline=importlib.util.module_from_spec(spec);spec.loader.exec_module(baseline)
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d)
            for rate in (30,60):
                src=root/f'source_{rate}.mp4';make_source(src,rate)
                self.assertEqual(framing.high_frame_rate(src),rate==60)
                layout=plan();settings=publishing.profile_for('YouTube Shorts')
                job={'crop':'Adaptive scene','clip_profile':'YouTube Shorts','caption_style':'Native','retain_audio':True,'hook':'Source test'}
                cmd=clipper._adaptive_command(src,root/'out.mp4',0,6,layout,job,settings,'null')
                graph=cmd[cmd.index('-filter_complex')+1]
                self.assertEqual('setpts=PTS-STARTPTS,fps=30,' in graph,rate==60)
                self.assertIn('color=0x101114',graph)
                self.assertNotIn('boxblur=',graph)
                universal={**job,'clip_profile':'Universal'}
                other=clipper._adaptive_command(src,root/'out.mp4',0,6,layout,universal,publishing.profile_for('Universal'),'null')
                self.assertIn('boxblur=',other[other.index('-filter_complex')+1])
                hdr=clipper._adaptive_command(src,root/'out.mp4',0,6,layout,{**job,'_source_hdr':True},settings,'null')
                self.assertIn('boxblur=',hdr[hdr.index('-filter_complex')+1])
                variants=[('v14',clipper)]
                if baseline:variants.insert(0,('v13',baseline))
                results={name:[] for name,_ in variants}
                for repeat in range(3 if baseline else 1):
                    # Alternate run order to minimize filesystem/warmup bias.
                    for name,lib in (variants if repeat%2==0 else reversed(variants)):
                        out=root/f'{name}_{rate}_{repeat}.mp4';params=job.copy();c=cues()
                        with patch.object(framing,'inspect_adaptive',return_value=layout):
                            started=time.monotonic()
                            burned,_=lib.render(src,out,0,6,c,params)
                            elapsed=time.monotonic()-started
                        self.assertTrue(burned)
                        self.assertEqual(params['_shot_plan'],layout.public())
                        verify(self,out)
                        results[name].append(elapsed)
                        print(f'{name} input {rate}fps trial {repeat+1}: {elapsed:.3f}s, output {out.stat().st_size} bytes',flush=True)
                med={name:statistics.median(t) for name,t in results.items()}
                print(f'{rate}fps medians: {med}',flush=True)
                if baseline:print(f'{rate}fps elapsed reduction: {(1-med["v14"]/med["v13"])*100:.1f}%',flush=True)

if __name__=='__main__':unittest.main()
