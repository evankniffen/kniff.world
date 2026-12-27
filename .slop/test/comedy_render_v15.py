"""Actual FFmpeg export of a self-authored moving-video timing fixture."""
import sys,pathlib,subprocess,tempfile,json,csv
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import slop
with tempfile.TemporaryDirectory() as d:
    root=pathlib.Path(d);source=root/'fixture.mp4'
    subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','testsrc2=s=320x180:r=24:d=14','-c:v','libx264','-threads','2','-pix_fmt','yuv420p',str(source)],check=True)
    (root/'fixture.srt').write_text('1\n00:00:00,100 --> 00:00:03,500\nWhy did the calendar get fired?\n\n2\n00:00:04,200 --> 00:00:07,200\nBecause it took every day off.\n\n3\n00:00:07,300 --> 00:00:09,200\n[Laughter]\n\n4\n00:00:11,100 --> 00:00:13,200\nWe are looking at the weather.\n',encoding='utf-8')
    job={'title':'Original fixture','format':'clip','source':'fixture.mp4','caption_mode':'Provided SRT','captions_srt':'fixture.srt','rights':{'basis':'owned','commercial_use':True,'evidence':'Self-authored text, synthetic test video'},'monetization':'none','clip_profile':'YouTube Shorts','clip_strategy':'Best moments','clip_seconds':14,'max_clips':5,'crop':'Fit with blur','caption_style':'Native','retain_audio':False}
    jid=slop.do_render(job,root,root/'exports');folder=root/'exports'/jid
    m=json.loads((folder/'render_manifest.json').read_text())['video_outputs']
    assert len(m)==1 and m[0]['editorial_version']==22 and 'comedy' in m[0]['signals'],m
    clip=m[0];assert clip['source_start']<=.1 and clip['source_end']>=9.2 and clip['source_end']<=11.1+.001,clip
    assert 'calendar' in clip['title'] and 'day off' not in clip['post_caption'] and clip['hook']=='',clip
    video=folder/clip['file'];meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','json',str(video)]));assert meta['streams'][0]=={'width':1080,'height':1920}
    frames=[]
    for t in ('1','5'):
        frames.append(subprocess.check_output(['ffmpeg','-v','error','-ss',t,'-i',str(video),'-frames:v','1','-f','md5','-']))
    assert frames[0]!=frames[1]
    assert len(list(csv.DictReader((folder/'publishing.csv').open(encoding='utf-8-sig'))))==1
    print('COMEDY RENDER PASS: full setup–punchline–reaction, separate next topic excluded, no trailer spoiler, real 1080×1920 motion export.')
