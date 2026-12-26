import pathlib,sys,tempfile,time
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
from slop import do_render,digest
from clipper import windows
with tempfile.TemporaryDirectory() as d:
 p=pathlib.Path(d);base=p/'inputs';base.mkdir();out=p/'out';out.mkdir()
 j={'title':'Recovery fixture','format':'carousel','rights':{'basis':'owned','commercial_use':True,'evidence':'Original test'},'monetization':'none','slides':[{'heading':'One','body':'Test'},{'heading':'Two','body':'Test'}]}
 ident=digest(j,base);partial=out/ident;partial.mkdir();(partial/'partial.txt').write_text('Preserve this')
 updates=[];result=do_render(j,base,out,checkpoint=lambda s,n:updates.append((s,n)),recover=True)
 assert result==ident and (out/ident/'render_manifest.json').exists()
 assert any((x/'partial.txt').exists() for x in out.glob(ident+'.interrupted-*'))
 assert do_render(j,base,out,recover=True)==ident
 assert updates and updates[0][1]==2
 cues=[(i*1.5,i*1.5+1.2,'This is a different example '+str(i)) for i in range(10000)]
 start=time.perf_counter();clips=windows(15000,35,20,cues,'Highlights');elapsed=time.perf_counter()-start
 assert 1<=len(clips)<=20 and all(a[0]+a[1]<=b[0]+.001 for a,b in zip(clips,clips[1:]))
 print(f'RECOVERY PASS: partial output preserved and verified export reused. 10,000-cue highlight selection: {elapsed:.3f}s (local CPU).')

# Review-only recovery uses only verified existing export bytes. No acquisition,
# no re-rendering and no re-encoding of an already uploaded review copy.
import agent,hashlib,json
from unittest.mock import patch

class MockAPI:
 def __init__(self,j,ready,quota=1024**2):
  self.job=j;self.ready=ready;self.quota=quota;self.uploaded=[];self.finish=None
 def request(self,path,method='GET',data=None,**kwargs):
  if path=='next':return {'job':self.job,'claim':'f'*64,'review_ready':self.ready,'storage':{'available':self.quota,'fileLimit':self.quota}}
  if path=='finish':self.finish=data;return {'ok':True}
  raise AssertionError('Unexpected endpoint '+path)
 def upload(self,path,*args,**kwargs):
  assert path.is_file()
  self.uploaded.append(path.name)
  if self.quota==0:raise RuntimeError('Private storage is full')
  return 'b'*36

with tempfile.TemporaryDirectory() as d:
 exports=pathlib.Path(d);jid='a'*36;ident='b'*20;folder=exports/jid/ident
 folder.mkdir(parents=True)
 # Synthetic bytes are sufficient for storage-path tests; real FFmpeg review
 # encoding is exercised by test/review_copy.py and test/e2e_url.py.
 files=[]
 for i in range(2):
  name=f'clip-{i+1:02}.mp4';data=(b'original fixture'+str(i).encode())*5;(folder/name).write_bytes(data)
  files.append({'name':name,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
 manifest={'id':ident,'job':{'format':'clip'},'files':files,'video_outputs':[]}
 mf=folder/'render_manifest.json';mf.write_text(json.dumps(manifest))
 fingerprint=hashlib.sha256(mf.read_bytes()).hexdigest()
 prior=[{'asset_id':'c'*36,'rendition':'Original render','title':'Kept title','file':files[0]['name']},
        {'asset_id':'','rendition':'','title':'Missing cloud copy','file':files[1]['name']}]
 j={'id':jid,'title':'Authorized fixture','rights':'Original test','monetization':'none','format':'clip',
    'youtube_url':'https://www.youtube.com/watch?v=abcdefghijk','review_retry':True,'export_mode':'Cloud and local',
    'export_folder':jid+'/'+ident,'local_count':2,'media':prior,'export_fingerprint':fingerprint}
 with patch.object(agent,'do_render',side_effect=AssertionError('Review retry attempted to render again')),patch('url_import.retrieve',side_effect=AssertionError('Review retry attempted to download again')),patch('review_copy.make',side_effect=lambda path,*args:(path,'Original render')) as compress:
  api=MockAPI(j,['c'*36])
  assert agent.process(api,exports,allow_url=False)
  assert api.finish['status']=='Ready' and api.finish['outputs']==['c'*36,'b'*36] and api.uploaded==['clip-02.mp4']
  assert api.finish['media'][0]==prior[0] and api.finish['media'][1]['title']=='Missing cloud copy'
  assert api.finish['export_fingerprint']==fingerprint and compress.call_count==1
  # Full cloud quota should not destroy the review that was already available.
  api=MockAPI(j,['c'*36],quota=0)
  assert agent.process(api,exports)
  assert api.finish['status']=='Local ready' and api.finish['outputs']==['c'*36] and api.finish['media'][1]['asset_id']==''
  # A tampered original cannot become an uploaded replacement.
  (folder/'clip-02.mp4').write_bytes(b'x'*files[1]['bytes'])
  api=MockAPI(j,['c'*36])
  assert agent.process(api,exports)
  assert api.finish['status']=='Failed' and api.finish['outputs']==['c'*36] and not api.uploaded
  assert 'integrity' in api.finish['failure'].lower()
  # A tampered manifest is rejected even if its local hashes appear consistent.
  mf.write_text(json.dumps({**manifest,'unexpected_change':True}))
  api=MockAPI(j,['c'*36])
  assert agent.process(api,exports) and api.finish['status']=='Failed' and 'fingerprint' in api.finish['failure']
 print('REVIEW RECOVERY PASS: only missing copies uploaded; previous metadata kept; quota and corrupt local export handled without reacquisition.')
