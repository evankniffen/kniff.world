#!/usr/bin/env python3
"""Local free renderer. No remote code execution; only structured production jobs."""
import argparse, getpass, json, os, pathlib, re, tempfile, time, urllib.request, urllib.error, urllib.parse, hashlib, uuid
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
def scan_inbox(inbox,cache):
    """Advertise only real, non-symlinked files in an explicitly configured folder."""
    items=[];paths={}
    if inbox:
        inbox.mkdir(parents=True,exist_ok=True)
        for p in sorted(inbox.iterdir()):
            if len(items)>=100:break
            if p.is_symlink() or not p.is_file() or p.suffix.lower() not in ('.mp4','.webm','.mov','.mkv','.avi'):continue
            info=p.stat()
            if info.st_size<12 or info.st_size>100*1024**3:continue
            stamp=(info.st_size,info.st_mtime_ns)
            if p not in cache or cache[p][0]!=stamp:
                # Content hash avoids duplicate catalog IDs and prevents stale paths.
                h=hashlib.sha256()
                with p.open('rb') as f:
                    while chunk:=f.read(1024*1024):h.update(chunk)
                cache[p]=(stamp,h.hexdigest())
            ident=cache[p][1]
            if ident in paths:continue
            side=p.with_suffix('.srt');has_srt=side.is_file() and not side.is_symlink()
            paths[ident]=p;items.append({'id':ident,'name':p.name[:180],'size':info.st_size,'has_srt':has_srt})
    return paths,items

def process(api,exports=None,local_paths=None,model_path=None):
    payload=api.request('next','POST',{})
    j=payload.get('job')
    if not j:return False
    claim=payload['claim'];jid=j['id'];uploaded=[];media=[];count=0;relative=''
    try:
        if j['format'] not in ('carousel','promo','clip') or not re.fullmatch(r'[a-f0-9-]{36,64}',jid):raise ValueError('Unsupported job.')
        with tempfile.TemporaryDirectory(prefix='slop-render-') as work:
            base=pathlib.Path(work)
            job={'title':j['title'],'format':j['format'],'rights':{'basis':'licensed','commercial_use':True,'evidence':j['rights']},'monetization':j['monetization'],'offer_id':j.get('offer_id',''),'disclosure':j.get('disclosure',''),'caption':j.get('brief','')}
            if j['format']=='clip':
                if j.get('local_source_id'):
                    source=(local_paths or {}).get(j['local_source_id'])
                    if not source or source.is_symlink() or not source.is_file():raise ValueError('Local source not available on this renderer.')
                    # Confirm the bytes we are going to consume are still the registered input.
                    with source.open('rb') as f:
                        if hashlib.file_digest(f,'sha256').hexdigest()!=j['local_source_id']:raise ValueError('Local source changed. Refresh the inbox and queue again.')
                    side=source.with_suffix('.srt')
                    if side.is_file() and not side.is_symlink() and j.get('caption_mode')!='Off':job['captions_srt']=str(side.resolve())
                else:
                    a=payload.get('source')
                    if not a:raise ValueError('Missing authorized source.')
                    ext={'video/mp4':'.mp4','video/webm':'.webm'}.get(a['mime'])
                    if not ext:raise ValueError('Clip source must be video.')
                    source=base/('source'+ext)
                    source.write_bytes(api.request('assets/'+a['id']+'/file',binary=True))
                job.update(source=str(source.resolve()) if j.get('local_source_id') else source.name,clip_seconds=j['clip_seconds'],max_clips=j['max_clips'],retain_audio=j['retain_audio']=='Retain authorized audio')
                for name in ('caption_mode','crop','caption_style','selection','hook','trim_start','trim_end'):
                    if j.get(name):job[name]=j[name]
                if model_path:job['model_path']=str(model_path.resolve())
                if j.get('subtitle_text') and j.get('caption_mode')!='Off':
                    side=base/'provided.srt';side.write_text(j['subtitle_text'],encoding='utf-8');job['captions_srt']=side.name
            else:
                slides=[]
                for line in j.get('slides','').splitlines():
                    if line.strip():
                        heading,_,body=line.partition('|');slides.append({'heading':heading.strip(),'body':body.strip()})
                job['slides']=slides
            out=exports/jid if exports else base/'output'
            result=do_render(job,base,out)
            folder=out/result
            manifest=load(folder/'render_manifest.json')
            metadata={m['file']:m for m in manifest['video_outputs']}
            targets=[]
            for info in manifest['files']:
                path=folder/pathlib.Path(info['name']).name
                if path.suffix.lower() not in ('.mp4','.webm','.jpg','.jpeg','.png'):continue
                if j['format']=='promo' and path.suffix.lower()!='.mp4':continue
                targets.append(path)
            count=len(targets)
            if exports:relative=jid+'/'+result
            warning=''
            for path in targets:
                aid=None
                if j.get('export_mode')!='Local only' and not warning:
                    try:aid=api.upload(path,'Rendered from authorized job '+jid+'. Source evidence: '+j['rights'])
                    except Exception as e:
                        if not exports:raise
                        warning='Cloud upload stopped: '+str(e)[:400]+'. All rendered files are retained locally.'
                if aid:uploaded.append(aid)
                info=metadata.get(path.name,{})
                media.append({'asset_id':aid or '', 'title':info.get('title',path.stem)[:160],
                    'caption':j.get('brief','')[:4000],'disclosure':j.get('disclosure',''),'duration':info.get('duration',0)})
            state='Ready' if count and count==len(uploaded) else 'Local ready' if count and exports else 'Failed'
            api.request('finish','POST',{'job_id':jid,'claim':claim,'status':state,'outputs':uploaded,'local_count':count if exports else 0,'export_folder':relative,'media':media,'failure':warning})
        print('Completed job:',jid,state,'local folder:',relative,flush=True)
    except Exception as e:
        print('Job needs attention:',jid,str(e)[:300],flush=True)
        try:api.request('finish','POST',{'job_id':jid,'claim':claim,'status':'Failed','outputs':uploaded,'failure':str(e)[:950]})
        except Exception:print('Could not update job status; check dashboard before retrying.',flush=True)
    return True

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--url',default='https://kniff.world/slop');p.add_argument('--once',action='store_true');p.add_argument('--interval',type=int,default=45);p.add_argument('--local-test',action='store_true')
    p.add_argument('--inbox',type=pathlib.Path,default=pathlib.Path('inbox'),help='Only files in this explicitly configured folder are available to your dashboard.')
    p.add_argument('--exports',type=pathlib.Path,default=pathlib.Path('exports'))
    p.add_argument('--model',type=pathlib.Path,default=pathlib.Path(__file__).resolve().parent/'models'/'speech')
    p.add_argument('--auto-rights',help='Opt in to automatically queue every new authorized inbox video. Supply commercial-use permission evidence applicable to ALL files.')
    p.add_argument('--auto-count',type=int,default=5)
    p.add_argument('--auto-seconds',type=int,default=35)
    p.add_argument('--auto-captions',choices=['Auto speech','Off'],default='Auto speech')
    p.add_argument('--auto-retain-audio',action='store_true',help='Confirm all embedded audio in auto-queued files is authorized.')
    p.add_argument('--auto-description',default='Original footage or authorized campaign excerpt; review before publishing.')
    args=p.parse_args();key=os.environ.get('SLOP_AGENT_KEY') or getpass.getpass('Renderer key: ')
    api=API(args.url,key,args.local_test);cache={}
    exports=args.exports.resolve();inbox=args.inbox.resolve()
    if exports==inbox or inbox in exports.parents or exports in inbox.parents:raise ValueError('Inbox and exports must be separate folders.')
    if args.auto_rights is not None and not args.auto_rights.strip():raise ValueError('Provide permission evidence.')
    if not 1<=args.auto_count<=20 or not 3<=args.auto_seconds<=180:raise ValueError('Invalid auto clip count or duration.')
    sent_file=exports/'.auto-queued.json'
    try:sent=set(json.loads(sent_file.read_text(encoding='utf-8')))
    except FileNotFoundError:sent=set()
    if not args.once:print('Renderer running. Inbox:',inbox,'| Exports:',exports,flush=True)
    try:
        while True:
            try:
                paths,sources=scan_inbox(inbox,cache)
                api.request('sources','POST',{'sources':sources})
                if args.auto_rights:
                    settings={'rights':args.auto_rights,'brief':args.auto_description,'clip_seconds':args.auto_seconds,'max_clips':args.auto_count,'caption_mode':args.auto_captions,'crop':'Fit with blur','caption_style':'Bold','selection':'Highlights','retain_audio':'Retain authorized audio' if args.auto_retain_audio else 'Mute','export_mode':'Local only','monetization':'none'}
                    for source in sources:
                        identifier=str(uuid.uuid5(uuid.NAMESPACE_URL,source['id']+json.dumps(settings,sort_keys=True)))
                        if identifier in sent:continue
                        api.request('auto-queue','POST',{'request_id':identifier,'sources':[{'type':'local','id':source['id']}],'authorized':True,'settings':settings})
                        sent.add(identifier);exports.mkdir(parents=True,exist_ok=True)
                        tmp=sent_file.with_suffix('.tmp');tmp.write_text(json.dumps(sorted(sent)),encoding='utf-8');tmp.replace(sent_file)
                worked=process(api,exports,paths,args.model)
                if args.once:return
                if not worked:time.sleep(max(30,args.interval))
            except Exception as e:
                print('Renderer connection error:',str(e)[:200],flush=True)
                if args.once:raise
                time.sleep(max(60,args.interval))
    except KeyboardInterrupt:print('Renderer stopped.')
if __name__=='__main__':main()
