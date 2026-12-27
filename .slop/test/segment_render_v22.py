"""End-to-end long clip with authored captions and generated footage only."""
import pathlib,sys,tempfile,subprocess,json
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
from segment_context_v22 import DIALOGUE
import slop
with tempfile.TemporaryDirectory() as d:
    root=pathlib.Path(d);source=root/'source.mp4'
    subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','testsrc2=s=320x180:r=6:d=160','-c:v','libx264','-threads','2','-pix_fmt','yuv420p',str(source)],check=True)
    slop.write_srt(root/'source.srt',DIALOGUE)
    j={'title':'Original aquarium story','format':'clip','source':'source.mp4','caption_mode':'Provided SRT','captions_srt':'source.srt','rights':{'basis':'owned','commercial_use':True,'evidence':'Original authored dialogue and generated test video'},'monetization':'none','clip_profile':'YouTube Shorts','clip_strategy':'Comedy first','clip_seconds':180,'max_clips':1,'crop':'Fit with blur','caption_style':'Native','retain_audio':False}
    jid=slop.do_render(j,root,root/'exports');folder=root/'exports'/jid
    m=json.loads((folder/'render_manifest.json').read_text())['video_outputs'][0]
    assert m['editorial_version']==22 and 143.9<=m['duration']<=145.0,m
    assert m['source_start']<=.01 and 144<=m['source_end']<145,m
    assert 'whole_segment_candidate' in m['quality_flags'] and 'multi_beat_sequence' in m['quality_flags'],m
    assert sum(x['kind']=='comic' for x in m['beat_timeline'])>=5,m
    p=folder/m['file']
    caps=p.with_suffix('.srt').read_text()
    assert 'first day volunteering' in caps and 'sign the bucket out' in caps and 'final afternoon' in caps and 'library' not in caps
    spec=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','json',str(p)]))
    assert spec['streams'][0]=={'width':1080,'height':1920}
    print('V22 LONG RENDER PASS:',m['duration'],'seconds, exact full setup, reactions and final callback, 1080×1920 export')
