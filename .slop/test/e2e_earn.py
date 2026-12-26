"""Render three real original spec promos via the normal private queue."""
import urllib.request as u, urllib.parse as p, pathlib, tempfile, json, os, subprocess
class NoRedirect(u.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs): return None
op=u.build_opener(NoRedirect()); base='http://localhost:8765'
# Isolated partner workspace: no outstanding jobs from earlier integration tests.
req=u.Request(base+'/slop/access',method='POST',headers={'Origin':base},data=p.urlencode({'code':'local-test-code','key':'a'*64}).encode())
try: op.open(req)
except u.HTTPError as e: assert e.code==303; cookie=e.headers['Set-Cookie'].split(';')[0]
def api(path,method='GET',data=None):
 req=u.Request(base+'/slop/api/'+path,method=method,headers={'Origin':base,'Cookie':cookie,'Content-Type':'application/json'},data=json.dumps(data).encode() if data is not None else None)
 return json.loads(op.open(req).read())
invite=api('invites','POST',{'name':'Earn E2E partner'})['invite']
req=u.Request(base+'/slop/access',method='POST',headers={'Origin':base},data=p.urlencode({'code':'local-test-code','key':invite}).encode())
with op.open(req) as r:
 assert r.status==200; cookie=r.headers['Set-Cookie'].split(';')[0]
assert api('workspace')['me']['role']=='member'
key=api('renderer','POST',{})['key']
assert api('earn/samples','POST',{})['created']==3
assert api('earn/samples','POST',{})['created']==0
with tempfile.TemporaryDirectory() as tmp:
 root=pathlib.Path(tmp)
 for _ in range(3):
  subprocess.run(['python',str(pathlib.Path(__file__).resolve().parents[1]/'runner'/'agent.py'),'--url',base+'/slop','--local-test','--once','--inbox',str(root/'inbox'),'--exports',str(root/'exports')],env={**os.environ,'SLOP_AGENT_KEY':key},check=True)
 w=api('workspace')
 assert len(w['job'])==3 and not w['ledger'] and not w['post'] and not w['assets'],{k:len(w[k]) for k in ('job','ledger','post','assets')}
 for item in w['job']:
  j=api('records/job/'+item['id'])
  assert j['status']=='Local ready',j
  f=root/'exports'/j['export_folder']/'promo.mp4';assert f.is_file()
  meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','json',f]))
  assert meta['streams'][0]=={'width':1080,'height':1920}
 print('EARN E2E PASS: 3 original local-only vertical portfolio videos, no uploads, no payment records.')
