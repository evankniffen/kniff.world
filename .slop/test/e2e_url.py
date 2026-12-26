"""Owner URL intake → mocked authorized retrieval → real FFmpeg clips + publishing copy."""
import sys, pathlib, urllib.request as u, urllib.parse as p, urllib.error, tempfile, json, os, subprocess
from unittest.mock import patch
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import agent, url_import, clipper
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
test_url='https://youtu.be/aBcDEf123_4'
queued=api('url-clips','POST',{'url':test_url,'settings':{'clip_seconds':3,'max_clips':2,'crop':'Fit with blur','retain_audio':'Mute','export_mode':'Cloud and local'}})['item']
with tempfile.TemporaryDirectory() as tmp:
 root=pathlib.Path(tmp);exports=root/'exports';exports.mkdir()
 def fixture(url,folder,check):
  assert url=='https://www.youtube.com/watch?v=aBcDEf123_4'
  check('Importing authorized video',1)
  source=folder/'source.mp4'
  subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','testsrc2=s=640x360:r=24:d=7','-c:v','libx264','-threads','2','-pix_fmt','yuv420p',source],check=True)
  return source,'Original URL fixture'
 cues=[(.1,2.8,'Recording practice improves presentation confidence.'),(3.1,5.8,'Review one speaking technique at a time.')]
 with patch.object(url_import,'retrieve',side_effect=fixture),patch.object(clipper,'transcribe',return_value=cues):
  assert agent.process(agent.API(base+'/slop',key,True),exports,{},None,None,True)
 result=api('records/job/'+queued['id'])
 assert result['status']=='Ready',result
 assert all(m['asset_id'] and m['rendition'] for m in result['media']),result
 assert result['title']=='Original URL fixture'
 assert result['media'] and all(m['description'] and m['hashtags'] and m['post_caption'] for m in result['media']),result
 folder=exports/result['export_folder']
 for m in result['media']:
  assert (folder/m['file']).exists()
  assert '#Shorts' in (folder/pathlib.Path(m['file']).with_suffix('.txt')).read_text()
 print('URL E2E PASS: canonical link → authorized fixture acquisition → real clips → per-clip metadata/exports. No actual external video retrieved.')
