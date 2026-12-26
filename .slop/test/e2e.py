import urllib.request as u,urllib.parse as p,json,os,subprocess,tempfile
class NoRedirect(u.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None
op=u.build_opener(NoRedirect())
base='http://localhost:8765'
req=u.Request(base+'/slop/access',method='POST',headers={'Origin':base,'Content-Type':'application/x-www-form-urlencoded'},data=p.urlencode({'code':'local-test-code','key':'a'*64}).encode())
try:op.open(req)
except u.HTTPError as e: assert e.code==303;cookie=e.headers['Set-Cookie'].split(';')[0]
def api(path,method='GET',data=None):
 req=u.Request(base+'/slop/api/'+path,method=method,headers={'Origin':base,'Cookie':cookie,'Content-Type':'application/json'},data=json.dumps(data).encode() if data is not None else None)
 return json.loads(op.open(req).read())
key=api('renderer','POST',{})['key']
job=api('records/job','POST',{'title':'Integration test carousel','format':'carousel','slides':'One | Original text\nTwo | Original text','brief':'Demonstration','rights':'Original test content','status':'Queued','monetization':'none'})
with tempfile.TemporaryDirectory() as tmp:
 subprocess.run(['python',str(__import__('pathlib').Path(__file__).resolve().parents[1]/'runner'/'agent.py'),'--url',base+'/slop','--local-test','--once','--inbox',tmp+'/inbox','--exports',tmp+'/exports'],env={**os.environ,'SLOP_AGENT_KEY':key},check=True)
jobs=api('records/job');result=next(x for x in jobs if x['id']==job['id'])
assert result['status']=='Ready',result
assert len(result['outputs'])==2
assets=api('assets')
assert all(any(a['id']==i and a['state']=='ready' for a in assets) for i in result['outputs'])
print('END-TO-END PASS: dashboard queue -> local render -> 2 private media uploads -> Ready.')
