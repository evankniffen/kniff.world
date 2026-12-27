"""Owner URL intake → mocked authorized retrieval → real FFmpeg clips + publishing copy."""
import shutil, sys, pathlib, urllib.request as u, urllib.parse as p, urllib.error, tempfile, json, os, subprocess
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
queued=api('url-clips','POST',{'url':test_url,'settings':{'clip_profile':'YouTube Shorts','clip_seconds':3,'max_clips':2,'crop':'Adaptive scene','clip_strategy':'More clips','retain_audio':'Mute','export_mode':'Cloud and local'}})['item']
with tempfile.TemporaryDirectory() as tmp:
 root=pathlib.Path(tmp);exports=root/'exports';exports.mkdir();model=root/'model';model.mkdir();(model/'mock-weights').write_bytes(b'fixture model')
 def fixture(url,folder,check):
  assert url=='https://www.youtube.com/watch?v=aBcDEf123_4'
  check('Importing authorized video',1)
  source=folder/'source.mp4'
  if (root/'fixture.mp4').exists():
   shutil.copyfile(root/'fixture.mp4',source);return source,'Original URL fixture'
  subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','testsrc2=s=640x360:r=24:d=7','-f','lavfi','-i','anullsrc=r=16000:cl=mono','-shortest','-c:a','aac','-c:v','libx264','-threads','2','-pix_fmt','yuv420p',source],check=True)
  shutil.copyfile(source,root/'fixture.mp4')
  return source,'Original URL fixture'
 cues=[(.1,2.8,'Recording practice improves presentation confidence.'),(3.1,5.8,'Review one speaking technique at a time.')]
 with patch.object(url_import,'retrieve',side_effect=fixture),patch.object(clipper,'transcribe',return_value=cues):
  assert agent.process(agent.API(base+'/slop',key,True),exports,{},model,None,True)
 result=api('records/job/'+queued['id'])
 assert result['status']=='Ready',result
 assert set(result['processing_ms']) >= {'acquire','transcribe','select','render','review_upload','total'},result
 assert result['processing_ms']['transcript_cache_hit'] is False,result
 assert result['clip_profile']=='YouTube Shorts' and result['required_renderer_version']==22
 assert all(m['clip_profile']=='YouTube Shorts' and m['edit_notes'] for m in result['media']),result
 assert all(m['editorial_version']==22 and m['source_end']>m['source_start'] and m['quality_flags'] and m['shot_plan'] for m in result['media']),result
 assert all(m['asset_id'] and m['rendition'] for m in result['media']),result
 assert result['title']=='Original URL fixture'
 assert result['media'] and all(m['description'] and m['hashtags'] and m['post_caption'] for m in result['media']),result
 assert any('Recording practice' in m['description'] for m in result['media']),result
 assert any('speaking technique' in m['description'] for m in result['media']),result
 folder=exports/result['export_folder']
 for m in result['media']:
  assert (folder/m['file']).exists()
  assert (folder/pathlib.Path(m['file']).with_suffix('.srt')).exists()
  assert '#Shorts' in (folder/pathlib.Path(m['file']).with_suffix('.txt')).read_text()
 assert len(result['export_fingerprint'])==64
 before={m['file']:m['asset_id'] for m in result['media']}
 first=result['media'][0]
 # Simulate freeing cloud storage. The local master and all metadata persist.
 assert api('assets/'+first['asset_id'],'DELETE')['ok']
 partial=api('records/job/'+queued['id']);assert partial['status']=='Local ready'
 assert api('jobs/'+queued['id']+'/retry-review','POST',{})['review_only']
 with patch.object(url_import,'retrieve',side_effect=AssertionError('Review restore must not download')),patch.object(agent,'do_render',side_effect=AssertionError('Review restore must not re-render')):
  assert agent.process(agent.API(base+'/slop',key,True),exports,{},None,None,False)
 restored=api('records/job/'+queued['id']);assert restored['status']=='Ready',restored
 assert restored['export_fingerprint']==result['export_fingerprint']
 assert {m['file']:m['asset_id'] for m in restored['media']}==before
 catalog=api('review-catalog');assert all(any(x['asset']['id']==aid and x['generated'] for x in catalog['items']) for aid in before.values())
 # Independent re-cut of identical source bytes, new API instance, no ASR
 # invocation. This simulates restarting the renderer and preserves the
 # previous review and publication metadata.
 recut=api('jobs/'+queued['id']+'/recut','POST',{'clip_seconds':4,'max_clips':1,'clip_profile':'YouTube Shorts','clip_strategy':'More clips'})['item']
 with patch.object(url_import,'retrieve',side_effect=fixture),patch.object(clipper,'transcribe_cached',side_effect=AssertionError('Saved transcript should prevent ASR')):
  assert agent.process(agent.API(base+'/slop',key,True),exports,{},model,None,True)
 reused=api('records/job/'+recut['id'])
 assert reused['status'] in ('Ready','Local ready'),reused
 assert reused['processing_ms']['transcript_cache_hit'] is True,reused
 print('RE-CUT CACHE E2E PASS: identical source, new API instance, verified saved transcript, original review preserved.')
 print('URL E2E PASS: canonical link → authorized fixture → real FFmpeg clips → metadata → cloud copy deletion → verified missing-only restoration (no source download/render) → review catalog. No actual external video retrieved.')
