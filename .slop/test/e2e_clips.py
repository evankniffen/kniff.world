"""Real video rendering E2E, offline synthetic original footage, supplied timed speech text."""
import urllib.request as u, urllib.parse as p, tempfile, json, os, subprocess, pathlib, csv, hashlib
class NoRedirect(u.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None
op=u.build_opener(NoRedirect());base='http://localhost:8765'
req=u.Request(base+'/slop/access',method='POST',headers={'Origin':base,'Content-Type':'application/x-www-form-urlencoded'},data=p.urlencode({'code':'local-test-code','key':'a'*64}).encode())
try:op.open(req)
except u.HTTPError as e:assert e.code==303;cookie=e.headers['Set-Cookie'].split(';')[0]
def api(path,method='GET',data=None):
 req=u.Request(base+'/slop/api/'+path,method=method,headers={'Origin':base,'Cookie':cookie,'Content-Type':'application/json'},data=json.dumps(data).encode() if data is not None else None)
 return json.loads(op.open(req).read())
key=api('renderer','POST',{})['key']
api('automation','PUT',{'enabled':True,'authorized':True,'rights':'Original synthetic test footage and captions','brief':'Original test context','clip_seconds':3,'max_clips':2,'caption_mode':'Auto speech','crop':'Fit with blur','caption_style':'Bold','selection':'Highlights','retain_audio':'Mute','export_mode':'Local only'})
with tempfile.TemporaryDirectory() as tmp:
 root=pathlib.Path(tmp);inbox=root/'inbox';inbox.mkdir();exports=root/'exports'
 source=inbox/'original.mp4'
 subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','testsrc2=s=640x360:r=24:d=7','-c:v','libx264','-threads','2','-pix_fmt','yuv420p',source],check=True)
 source.with_suffix('.srt').write_text('1\n00:00:00,100 --> 00:00:02,700\nThis is an original test.\n\n2\n00:00:03,100 --> 00:00:05,800\nA second distinct example.\n',encoding='utf-8')
 command=['python',str(pathlib.Path(__file__).resolve().parents[1]/'runner'/'agent.py'),'--url',base+'/slop','--local-test','--once','--inbox',str(inbox),'--exports',str(exports),'--allow-dashboard-auto']
 subprocess.run(command,env={**os.environ,'SLOP_AGENT_KEY':key},check=True)
 result=next(x for x in api('records/job') if x['title']=='original.mp4')
 assert result['status']=='Local ready',result
 assert result['local_count']==2 and result['outputs']==[],result
 folder=exports/result['export_folder'];manifest=json.loads((folder/'render_manifest.json').read_text());clips=manifest['video_outputs']
 assert len(clips)==2 and all(x['captions'] and x['overlays'] for x in clips),clips
 assert clips[1]['start']>=clips[0]['start']+clips[0]['duration']-.1,clips
 for clip in clips:
  mp4=folder/clip['file'];assert mp4.exists() and mp4.with_suffix('.srt').exists()
  meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','json',mp4]));assert meta['streams'][0]=={'width':1080,'height':1920}
  assert 'Dialogue:' in mp4.with_suffix('.ass').read_text()
 assert len(list(csv.DictReader((folder/'publishing.csv').open(encoding='utf-8-sig'))))==2
 subprocess.run(command,env={**os.environ,'SLOP_AGENT_KEY':key},check=True)
 assert len([x for x in api('records/job') if x['title']=='original.mp4'])==1
 print('CLIPS E2E PASS: dashboard preset → watched inbox → auto queue → 2 distinct 1080×1920 burned-caption clips → CSV → local ready, duplicate rerun blocked.')
