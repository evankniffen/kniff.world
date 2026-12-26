"""Render real motion footage through the simplified creator workflow.

Synthetic moving fixture is for testing only; it is never used as a portfolio
or product advertisement. No third-party footage/music or external publishing.
"""
import urllib.request as u, urllib.parse as p, pathlib, tempfile, json, os, subprocess
class NoRedirect(u.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs): return None
op=u.build_opener(NoRedirect()); base='http://localhost:8765'
req=u.Request(base+'/slop/access',method='POST',headers={'Origin':base},data=p.urlencode({'code':'local-test-code','key':'a'*64}).encode())
try: op.open(req)
except u.HTTPError as e: assert e.code==303; cookie=e.headers['Set-Cookie'].split(';')[0]
def api(path,method='GET',data=None):
 binary=isinstance(data,bytes)
 req=u.Request(base+'/slop/api/'+path,method=method,headers={'Origin':base,'Cookie':cookie,'Content-Type':'application/octet-stream' if binary else 'application/json'},data=data if binary else json.dumps(data).encode() if data is not None else None)
 return json.loads(op.open(req).read())
invite=api('invites','POST',{'name':'Earn E2E partner'})['invite']
req=u.Request(base+'/slop/access',method='POST',headers={'Origin':base},data=p.urlencode({'code':'local-test-code','key':invite}).encode())
with op.open(req) as r:
 assert r.status==200; cookie=r.headers['Set-Cookie'].split(';')[0]
assert api('workspace')['me']['role']=='member'
key=api('renderer','POST',{})['key']
with tempfile.TemporaryDirectory() as tmp:
 root=pathlib.Path(tmp)
 src=root/'moving-fixture.mp4'
 subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','testsrc2=s=640x360:r=24:d=13','-an','-c:v','libx264','-preset','ultrafast','-crf','25',str(src)],check=True)
 payload=src.read_bytes()
 a=api('assets','POST',{'name':'moving-fixture.mp4','mime':'video/mp4','size':len(payload),'rights':'Synthetic original moving test pattern','authorized':True})
 # actual approved source, not a slideshow.
 for i,start in enumerate(range(0,len(payload),512*1024)):
  api('assets/'+a['id']+'/chunk/'+str(i),'PUT',payload[start:start+512*1024])
 api('assets/'+a['id']+'/finish','POST')
 body={'source_type':'cloud','source':a['id'],'relationship':'portfolio','authorized':True,'rights':'Original synthetic moving fixture','brief':'Test only; not a customer or product demo','clip_profile':'YouTube Shorts','clip_seconds':12,'export_mode':'Local only','retain_audio':'Mute'}
 r=api('real-video','POST',body); assert r['created']
 assert not api('real-video','POST',body)['created']
 subprocess.run(['python',str(pathlib.Path(__file__).resolve().parents[1]/'runner'/'agent.py'),'--url',base+'/slop','--local-test','--once','--inbox',str(root/'inbox'),'--exports',str(root/'exports')],env={**os.environ,'SLOP_AGENT_KEY':key},check=True)
 w=api('workspace')
 j=api('records/job/'+r['item']['id'])
 assert j['status']=='Local ready',j
 assert j['format']=='clip' and len(w['job'])==1 and not w['ledger'] and not w['post']
 assert len(w['assets'])==1, w['assets'] # only source, not a cloud output
 folder=root/'exports'/j['export_folder']
 videos=list(folder.glob('*.mp4'));assert len(videos)==1
 meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','json',videos[0]]))
 assert meta['streams'][0]=={'width':1080,'height':1920}
 hashes=[]
 for seconds in ['1','4']:
  hashes.append(subprocess.check_output(['ffmpeg','-v','error','-ss',seconds,'-i',str(videos[0]),'-frames:v','1','-f','framemd5','-']).splitlines()[-1].split(b',')[-1])
 assert hashes[0]!=hashes[1],'Rendered motion must not be a static frame'
 print('EARN E2E PASS: actual moving source → one real vertical video, no slideshow, no public upload or fabricated payout.')
