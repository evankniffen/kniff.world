#!/usr/bin/env python3
"""Local free renderer. No remote code execution; only structured production jobs."""
import argparse, getpass, json, os, pathlib, re, tempfile, time, urllib.request, urllib.error, urllib.parse
from slop import do_render, load
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
class API:
    def __init__(self,base,key,local_test=False):
        u=urllib.parse.urlsplit(base)
        if not ((u.scheme=='https' and u.hostname and not u.username and not u.password) or (local_test and u.scheme=='http' and u.hostname in ('localhost','127.0.0.1'))):
            raise ValueError('HTTPS required except explicit localhost test.')
        if not re.fullmatch('[a-f0-9]{64}',key):raise ValueError('Expected 64-character renderer key.')
        self.base=base.rstrip('/')+'/api/agent/';self.key=key;self.opener=urllib.request.build_opener(NoRedirect())
    def request(self,path,method='GET',data=None,binary=False):
        if not re.fullmatch(r'[a-zA-Z0-9_/-]+',path):raise ValueError('Invalid agent endpoint.')
        headers={'Authorization':'Bearer '+self.key}
        body=None
        if isinstance(data,bytes):body=data;headers['Content-Type']='application/octet-stream'
        elif data is not None:body=json.dumps(data).encode();headers['Content-Type']='application/json'
        try:
            with self.opener.open(urllib.request.Request(self.base+path,method=method,headers=headers,data=body),timeout=60) as r:
                payload=r.read(17*1024*1024)
                return payload if binary else json.loads(payload)
        except urllib.error.HTTPError as e:
            try:message=json.loads(e.read(4096)).get('error','Request rejected')
            except Exception:message='Request rejected'
            raise RuntimeError(f'API {e.code}: {message}') from None
    def upload(self,path,rights):
        kinds={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.mp4':'video/mp4','.webm':'video/webm'}
        mime=kinds.get(path.suffix.lower())
        if not mime:return None
        size=path.stat().st_size
        r=self.request('assets','POST',{'name':path.name,'mime':mime,'size':size,'rights':rights[:1800],'authorized':True});aid=r['id'];chunk=r['chunkSize']
        try:
            with path.open('rb') as f:
                n=0
                while b:=f.read(chunk):
                    self.request(f'assets/{aid}/chunk/{n}','PUT',b);n+=1
            self.request(f'assets/{aid}/finish','POST');return aid
        except Exception:
            try:self.request(f'assets/{aid}','DELETE')
            except Exception:pass
            raise
def process(api):
    payload=api.request('next','POST',{})
    j=payload.get('job')
    if not j:return False
    claim=payload['claim'];jid=j['id'];uploaded=[]
    try:
        if j['format'] not in ('carousel','promo','clip'):raise ValueError('Unsupported job format.')
        with tempfile.TemporaryDirectory(prefix='slop-render-') as work:
            base=pathlib.Path(work)
            job={'title':j['title'],'format':j['format'],'rights':{'basis':'licensed','commercial_use':True,'evidence':j['rights']},'monetization':j['monetization'],'offer_id':j.get('offer_id',''),'disclosure':j.get('disclosure',''),'caption':j.get('brief','')}
            if j['format']=='clip':
                a=payload.get('source')
                if not a:raise ValueError('Missing authorized source.')
                ext={'video/mp4':'.mp4','video/webm':'.webm'}.get(a['mime'])
                if not ext:raise ValueError('Clip source must be video.')
                source=base/('source'+ext)
                source.write_bytes(api.request('assets/'+a['id']+'/file',binary=True))
                job.update(source=source.name,clip_seconds=j['clip_seconds'],max_clips=j['max_clips'],retain_audio=j['retain_audio']=='Retain authorized audio')
            else:
                slides=[]
                for line in j.get('slides','').splitlines():
                    if line.strip():
                        heading,_,body=line.partition('|')
                        slides.append({'heading':heading.strip(),'body':body.strip()})
                job['slides']=slides
            out=base/'output'
            result=do_render(job,base,out)
            folder=out/result
            manifest=load(folder/'render_manifest.json')
            for info in manifest['files']:
                path=folder/pathlib.Path(info['name']).name
                # Promo returns one final movie; carousel returns its slides; clips return media only.
                if j['format']=='promo' and path.suffix.lower()!='.mp4':continue
                aid=api.upload(path,'Rendered from authorized job '+jid+'. Source evidence: '+j['rights'])
                if aid:uploaded.append(aid)
            api.request('finish','POST',{'job_id':jid,'claim':claim,'status':'Ready','outputs':uploaded})
        print('Rendered and uploaded job:',jid,flush=True)
    except Exception as e:
        # Do not retry uncertain completions blindly.
        print('Job needs attention:',jid,str(e)[:300],flush=True)
        try:api.request('finish','POST',{'job_id':jid,'claim':claim,'status':'Failed','outputs':uploaded,'failure':str(e)[:950]})
        except Exception:print('Could not update job status; check dashboard before retrying.',flush=True)
    return True
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--url',default='https://kniff.world/slop');p.add_argument('--once',action='store_true');p.add_argument('--interval',type=int,default=60);p.add_argument('--local-test',action='store_true')
    args=p.parse_args();key=os.environ.get('SLOP_AGENT_KEY') or getpass.getpass('Renderer key: ')
    api=API(args.url,key,args.local_test)
    if args.once:process(api);return
    print('Renderer running. Leave this window open. Ctrl+C stops it.',flush=True)
    try:
        while True:
            try:
                if not process(api):time.sleep(max(30,args.interval))
            except Exception as e:print('Renderer connection error:',str(e)[:200],flush=True);time.sleep(max(60,args.interval))
    except KeyboardInterrupt:print('Renderer stopped.')
if __name__=='__main__':main()
