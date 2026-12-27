"""End-to-end sustained story MP4 with original caption text and synthetic motion."""
import sys,pathlib,subprocess,tempfile,json,csv
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import slop
from story_arc_v18 import LONG
with tempfile.TemporaryDirectory() as d:
    root=pathlib.Path(d);source=root/'fixture.mp4'
    subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','testsrc2=s=320x180:r=12:d=90','-c:v','libx264','-threads','2','-pix_fmt','yuv420p',str(source)],check=True)
    slop.write_srt(root/'fixture.srt',LONG)
    job={'title':'Bicycle repair story','format':'clip','source':'fixture.mp4','caption_mode':'Provided SRT','captions_srt':'fixture.srt','rights':{'basis':'owned','commercial_use':True,'evidence':'Original synthetic motion and self-authored story'},'monetization':'none','clip_profile':'YouTube Shorts','clip_strategy':'Comedy first','clip_seconds':90,'max_clips':5,'crop':'Adaptive scene','caption_style':'Native','retain_audio':False}
    jid=slop.do_render(job,root,root/'exports');folder=root/'exports'/jid
    m=json.loads((folder/'render_manifest.json').read_text())['video_outputs']
    assert len(m)==1,m
    clip=m[0]
    assert clip['editorial_version']==19 and 60<=clip['duration']<=90,clip
    assert clip['source_start']<=.15 and clip['source_end']>=71.6 and clip['source_end']<73,clip
    assert sum(b['kind']=='comic' for b in clip['beat_timeline'])>=2,clip
    assert sum(b['kind']=='content' for b in clip['beat_timeline'])>=1,clip
    assert 'maintenance plan' not in clip['post_caption'] and 'airport' not in clip['post_caption'],clip
    video=folder/clip['file']
    meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','json',str(video)]))
    assert meta['streams'][0]=={'width':1080,'height':1920},meta
    captions=video.with_suffix('.srt').read_text()
    assert 'maintenance plan' in captions and 'storage unit' in captions and 'cheaper than' in captions and 'airport' not in captions
    frames=[subprocess.check_output(['ffmpeg','-v','error','-ss',t,'-i',str(video),'-frames:v','1','-f','md5','-']) for t in ('2','30','60')]
    assert len(set(frames))==3
    rows=list(csv.DictReader((folder/'publishing.csv').open(encoding='utf-8-sig')))
    assert len(rows)==1 and rows[0]['beat_timeline']
    print(f"V19 CONTEXT-FIRST RENDER PASS: {clip['duration']:.2f}s, {len(clip['beat_timeline'])} beats, verified 1080×1920 moving video, exact captions and publishing metadata.")
