#!/usr/bin/env python3
"""Local free renderer. No remote code execution; only structured production jobs."""
import argparse, getpass, json, os, pathlib, re, tempfile, time, urllib.request, urllib.error, urllib.parse, hashlib, uuid, secrets, threading, contextlib
from slop import do_render, load
RENDERER_VERSION=9
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
class APIError(RuntimeError):
    def __init__(self,status,message):
        self.status=status;super().__init__(f'API {status}: {message}')
class LeaseEnded(RuntimeError):pass
class API:
    def __init__(self,base,key,local_test=False):
        u=urllib.parse.urlsplit(base)
        if not ((u.scheme=='https' and u.hostname and not u.username and not u.password) or (local_test and u.scheme=='http' and u.hostname in ('localhost','127.0.0.1'))):
            raise ValueError('HTTPS required except explicit localhost test.')
        if not re.fullmatch('[a-f0-9]{64}',key):raise ValueError('Expected 64-character renderer key.')
        self.base=base.rstrip('/')+'/api/agent/';self.key=key;self.opener=urllib.request.build_opener(NoRedirect())
    def request(self,path,method='GET',data=None,binary=False,retry=False,claim=None,timeout=35):
        if not re.fullmatch(r'[a-zA-Z0-9_/-]+',path):raise ValueError('Invalid agent endpoint.')
        headers={'Authorization':'Bearer '+self.key}
        if claim:headers['X-Render-Claim']=claim
        body=None
        if isinstance(data,bytes):body=data;headers['Content-Type']='application/octet-stream'
        elif data is not None:body=json.dumps(data).encode();headers['Content-Type']='application/json'
        for attempt in range(3 if retry else 1):
            try:
                with self.opener.open(urllib.request.Request(self.base+path,method=method,headers=headers,data=body),timeout=timeout) as r:
                    payload=r.read(17*1024*1024);return payload if binary else json.loads(payload)
            except urllib.error.HTTPError as e:
                try:message=json.loads(e.read(4096)).get('error','Request rejected')
                except Exception:message='Request rejected'
                err=APIError(e.code,message)
                if not retry or e.code not in (408,429,500,502,503,504) or attempt==2:raise err from None
            except (OSError,urllib.error.URLError,json.JSONDecodeError) as e:
                if not retry or attempt==2:raise RuntimeError('Renderer connection interrupted.') from e
            time.sleep(1.5*(2**attempt))
    def upload(self,path,rights,jid,claim,checkpoint):
        kinds={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.mp4':'video/mp4','.webm':'video/webm'}
        mime=kinds.get(path.suffix.lower())
        if not mime:return None
        size=path.stat().st_size
        with path.open('rb') as f:fingerprint=hashlib.file_digest(f,'sha256').hexdigest()
        r=self.request('reserve','POST',{'name':path.name,'mime':mime,'size':size,'rights':rights[:1800],'authorized':True,'job_id':jid,'claim':claim,'fingerprint':fingerprint},retry=True)
        aid=r['id'];chunk=r['chunkSize']
        if r.get('state')=='ready':return aid
        present=set(r.get('present',[]))
        with path.open('rb') as f:
            n=0
            while b:=f.read(chunk):
                checkpoint()
                if n not in present:self.request(f'assets/{aid}/chunk/{n}','PUT',b,retry=True,claim=claim)
                n+=1
        self.request(f'assets/{aid}/finish','POST',retry=True,claim=claim);return aid

class Device:
    """Independent heartbeat during hashing, transcription and FFmpeg encoding."""
    def __init__(self,api,allowed,allow_url=False):
        self.api=api;self.allowed=allowed;self.allow_url=allow_url;self.lock=threading.Lock();self.finished=threading.Event();self.wake=threading.Event()
        self.job=None;self.claim=None;self.stage='Idle';self.progress=0;self.lost=False;self.last=time.monotonic();self.preset={'enabled':False}
        self.thread=threading.Thread(target=self.loop,daemon=True)
    def pulse(self):
        with self.lock:
            job,claim=self.job,self.claim;payload={'allow_auto':self.allowed,'allow_url':self.allow_url,'renderer_version':RENDERER_VERSION}
            if job:payload.update(job_id=job,claim=claim,stage=self.stage,progress=self.progress)
        try:
            result=self.api.request('heartbeat','POST',payload,timeout=8)
            with self.lock:
                if self.job==job and self.claim==claim:self.last=time.monotonic()
                self.preset=result.get('automation',{'enabled':False})
        except APIError as e:
            if e.status in (404,409) and job:
                with self.lock:
                    if self.job==job and self.claim==claim:self.lost=True
            else:print('Heartbeat unavailable:',str(e)[:140],flush=True)
        except Exception:pass
    def start(self):
        self.pulse();self.thread.start()
    def loop(self):
        while not self.finished.is_set():
            self.wake.wait(20);self.wake.clear()
            if self.finished.is_set():break
            self.pulse()
            # Coalesce frequent progress changes and protect free-tier request budgets.
            self.finished.wait(2)
    def begin(self,jid,claim):
        with self.lock:self.job=jid;self.claim=claim;self.stage='Preparing';self.progress=0;self.lost=False;self.last=time.monotonic()
        self.wake.set()
    def checkpoint(self,stage=None,progress=None):
        with self.lock:
            if self.lost or (self.job and time.monotonic()-self.last>180):raise LeaseEnded('Render lease lost or canceled. Local files retained.')
            if stage is not None and (self.stage!=stage or self.progress!=progress):
                self.stage=stage;self.progress=progress;self.wake.set()
    def end(self):
        with self.lock:self.job=None;self.claim=None;self.stage='Idle';self.progress=0;self.lost=False
        self.wake.set()
    def close(self):
        self.finished.set();self.wake.set();self.thread.join(timeout=10)
    def settings(self):
        with self.lock:return dict(self.preset)

@contextlib.contextmanager
def renderer_lock(exports):
    exports.mkdir(parents=True,exist_ok=True)
    with (exports/'.renderer.lock').open('a+b') as f:
        f.seek(0,2)
        if f.tell()==0:f.write(b'0');f.flush()
        f.seek(0)
        try:
            if os.name=='nt':
                import msvcrt;msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)
            else:
                import fcntl;fcntl.flock(f.fileno(),fcntl.LOCK_EX|fcntl.LOCK_NB)
        except OSError:raise RuntimeError('Another renderer is already using this exports folder.') from None
        try:yield
        finally:
            f.seek(0)
            if os.name=='nt':msvcrt.locking(f.fileno(),msvcrt.LK_UNLCK,1)
            else:fcntl.flock(f.fileno(),fcntl.LOCK_UN)

def scan_inbox(inbox,cache,settle_seconds=5):
    """Advertise only real, non-symlinked files in an explicitly configured folder."""
    items=[];paths={}
    if inbox:
        inbox.mkdir(parents=True,exist_ok=True)
        for p in sorted(inbox.iterdir()):
            if len(items)>=100:break
            if p.is_symlink() or not p.is_file() or p.suffix.lower() not in ('.mp4','.webm','.mov','.mkv','.avi'):continue
            try:
                info=p.stat()
                if info.st_size<12 or info.st_size>100*1024**3 or time.time()-info.st_mtime<settle_seconds:continue
                stamp=(info.st_size,info.st_mtime_ns)
                if p not in cache or cache[p][0]!=stamp:
                    with p.open('rb') as f:ident=hashlib.file_digest(f,'sha256').hexdigest()
                    after=p.stat()
                    if (after.st_size,after.st_mtime_ns)!=stamp:continue
                    cache[p]=(stamp,ident)
            except OSError:continue
            ident=cache[p][1]
            if ident in paths:continue
            side=p.with_suffix('.srt');has_srt=side.is_file() and not side.is_symlink()
            paths[ident]=p;items.append({'id':ident,'name':p.name[:180],'size':info.st_size,'has_srt':has_srt})
    return paths,items

def process(api,exports=None,local_paths=None,model_path=None,device=None,allow_url=False):
    requested=secrets.token_hex(32)
    payload=api.request('next','POST',{'claim':requested,'accept_url':bool(allow_url),'renderer_version':RENDERER_VERSION},retry=True)
    j=payload.get('job')
    if not j:return False
    claim=payload['claim'];jid=j['id'];uploaded=[];media=[];count=0;relative=''
    if device:device.begin(jid,claim)
    check=device.checkpoint if device else (lambda *_:None)
    finishing=False;source_stamp=None;verified_source=None
    try:
        if j['format'] not in ('carousel','promo','clip') or not re.fullmatch(r'[a-f0-9-]{36,64}',jid):raise ValueError('Unsupported job.')
        with tempfile.TemporaryDirectory(prefix='slop-render-') as work:
            base=pathlib.Path(work)
            job={'title':j['title'],'format':j['format'],'rights':{'basis':'licensed','commercial_use':True,'evidence':j['rights']},'monetization':j['monetization'],'offer_id':j.get('offer_id',''),'disclosure':j.get('disclosure',''),'caption':j.get('brief','')}
            for field in ('affiliate_url','product_tag','product_id','affiliate_id','ugc_id'):
                if j.get(field):job[field]=j[field]
            if j['format']=='clip':
                if j.get('youtube_url'):
                    if not allow_url:raise ValueError('URL imports are not enabled on this renderer.')
                    import url_import
                    source,title=url_import.retrieve(j['youtube_url'],base,check)
                    job['title']=title
                    job['source_url']=j['youtube_url']
                elif j.get('local_source_id'):
                    source=(local_paths or {}).get(j['local_source_id'])
                    if not source or source.is_symlink() or not source.is_file():raise ValueError('Local source not available on this renderer.')
                    # Confirm the bytes we are going to consume are still the registered input.
                    before=source.stat();source_stamp=(before.st_size,before.st_mtime_ns)
                    hash=hashlib.sha256()
                    with source.open('rb') as f:
                        while chunk:=f.read(4*1024*1024):hash.update(chunk);check()
                    after=source.stat()
                    if hash.hexdigest()!=j['local_source_id'] or source_stamp!=(after.st_size,after.st_mtime_ns):raise ValueError('Local source changed. Refresh the inbox and queue again.')
                    verified_source=hash.hexdigest()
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
                if j.get('product_asset_id'):
                    photo=payload.get('photo')
                    if not photo:raise ValueError('Approved product photo is no longer available.')
                    ext={'image/png':'.png','image/jpeg':'.jpg'}.get(photo['mime'])
                    if not ext:raise ValueError('Product photo must be JPEG or PNG.')
                    p=base/('approved-product'+ext);p.write_bytes(api.request('assets/'+photo['id']+'/file',binary=True))
                    if slides:slides[0]['image']=p.name
                job['slides']=slides
            out=exports/jid if exports else base/'output'
            result=do_render(job,base,out,checkpoint=check,recover=True,verified_source=verified_source)
            if source_stamp:
                after=source.stat()
                if source_stamp!=(after.st_size,after.st_mtime_ns):raise ValueError('Source changed during rendering; export not uploaded. Queue the stable file again.')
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
            # A cloud review copy is the same edited content, encoded compactly
            # if necessary. The full 1080×1920 master remains in exports.
            cloud_free=int(payload.get('storage',{}).get('available',40*1024*1024))
            cloud_limit=int(payload.get('storage',{}).get('fileLimit',16*1024*1024))
            for i,path in enumerate(targets):
                check('Saving output '+str(i+1)+'/'+str(count),85+int(12*i/max(1,count)))
                aid=None;rendition=''
                if j.get('export_mode')!='Local only' and not warning:
                    try:
                        upload_path=path
                        if path.suffix.lower() in ('.mp4','.webm'):
                            import review_copy
                            budget=min(cloud_limit,cloud_free//max(1,count-i),review_copy.MAX_COPY)
                            upload_path,rendition=review_copy.make(path,base,budget,lambda:check('Preparing review copy '+str(i+1)+'/'+str(count),85+int(12*i/max(1,count))))
                        aid=api.upload(upload_path,'Rendered from authorized job '+jid+'. Source evidence: '+j['rights'],jid,claim,check)
                        if aid:cloud_free=max(0,cloud_free-upload_path.stat().st_size)
                    except LeaseEnded:raise
                    except Exception as e:
                        if isinstance(e,APIError) and e.status in (404,409) and 'lease' in str(e).lower():raise LeaseEnded(str(e))
                        if not exports:raise
                        warning='Cloud upload stopped: '+str(e)[:400]+'. All rendered files are retained locally.'
                if aid:uploaded.append(aid)
                info=metadata.get(path.name,{})
                media.append({'asset_id':aid or '', 'title':info.get('title',path.stem)[:160],
                    'caption':info.get('caption',j.get('brief',''))[:4000],'disclosure':j.get('disclosure',''),'duration':info.get('duration',0),
                    'score':info.get('score'),'reason':info.get('reason','')[:240],'framing':info.get('framing','')[:120], 'description':info.get('description','')[:1000], 'hashtags':info.get('hashtags','')[:300], 'post_caption':info.get('post_caption','')[:4000], 'file':path.name[:100], 'rendition':rendition if aid else ''})
            state='Ready' if count and count==len(uploaded) else 'Local ready' if count and exports else 'Failed'
            check('Finalizing',99);finishing=True
            api.request('finish','POST',{'job_id':jid,'claim':claim,'status':state,'outputs':uploaded,'local_count':count if exports else 0,'export_folder':relative,'media':media,'failure':warning,'source_title':job['title'] if j.get('youtube_url') else ''},retry=True)
        print('Completed job:',jid,state,'local folder:',relative,flush=True)
    except LeaseEnded as e:print('Stopped:',jid,str(e),flush=True)
    except Exception as e:
        print('Job needs attention:',jid,str(e)[:300],flush=True)
        if not finishing:
            try:
                check()
                api.request('finish','POST',{'job_id':jid,'claim':claim,'status':'Failed','outputs':uploaded,'failure':str(e)[:950]},retry=True)
            except Exception:print('Connection or lease ended; server will recover an interrupted job.',flush=True)
        else:print('Finish response uncertain; local export is safe. Automatic lease recovery will reuse it.',flush=True)
    finally:
        if device:device.end()
    return True

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--url',default='https://kniff.world/slop');p.add_argument('--once',action='store_true');p.add_argument('--interval',type=int,default=20);p.add_argument('--local-test',action='store_true')
    p.add_argument('--inbox',type=pathlib.Path,default=pathlib.Path('inbox'),help='Only files in this explicitly configured folder are available to your dashboard.')
    p.add_argument('--exports',type=pathlib.Path,default=pathlib.Path('exports'))
    p.add_argument('--model',type=pathlib.Path,default=pathlib.Path(__file__).resolve().parent/'models'/'speech')
    p.add_argument('--allow-dashboard-auto',action='store_true',help='Allow the signed-in workspace to opt in to automatic clipping of this designated inbox.')
    p.add_argument('--allow-url-import',action='store_true',help='Accept owner-only original/authorized video URL jobs without per-video prompts.')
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
    except (ValueError,TypeError):
        sent_file.rename(sent_file.with_name('.auto-queued.invalid-'+str(time.time_ns())+'.json'));sent=set()
    if not args.once:print('Renderer running. Inbox:',inbox,'| Exports:',exports,flush=True)
    device=Device(api,args.allow_dashboard_auto,args.allow_url_import)
    last_inventory=None;last_sync=0
    with renderer_lock(exports):
        device.start()
        try:
            while True:
                try:
                    paths,sources=scan_inbox(inbox,cache,0 if args.once else 5)
                    signature=json.dumps(sources,sort_keys=True)
                    if signature!=last_inventory or time.monotonic()-last_sync>120:
                        api.request('sources','POST',{'sources':sources},retry=True);last_inventory=signature;last_sync=time.monotonic()
                    settings=None
                    if args.auto_rights:
                        settings={'rights':args.auto_rights,'brief':args.auto_description,'clip_seconds':args.auto_seconds,'max_clips':args.auto_count,'caption_mode':args.auto_captions,'crop':'Fit with blur','caption_style':'Bold','selection':'Highlights','retain_audio':'Retain authorized audio' if args.auto_retain_audio else 'Mute','export_mode':'Local only','monetization':'none'}
                    elif args.allow_dashboard_auto:
                        preset=device.settings()
                        if preset.pop('enabled',False):settings={**preset,'monetization':'none'}
                    if settings:
                        added=0
                        for source in sources:
                            if added>=4:break
                            identifier=str(uuid.uuid5(uuid.NAMESPACE_URL,source['id']+(json.dumps(settings,sort_keys=True) if args.auto_rights else ':slop-dashboard-inbox')))
                            if identifier in sent:continue
                            try:api.request('auto-queue','POST',{'request_id':identifier,'sources':[{'type':'local','id':source['id']}],'authorized':True,'settings':settings},retry=True)
                            except Exception as e:print('Auto queue paused:',str(e)[:200],flush=True);break
                            sent.add(identifier);added+=1
                            tmp=sent_file.with_suffix('.tmp');tmp.write_text(json.dumps(sorted(sent)),encoding='utf-8');tmp.replace(sent_file)
                    worked=process(api,exports,paths,args.model,device,args.allow_url_import)
                    if args.once:return
                    if not worked:time.sleep(max(15,args.interval))
                except Exception as e:
                    print('Renderer connection error:',str(e)[:200],flush=True)
                    if args.once:raise
                    time.sleep(max(30,args.interval))
        except KeyboardInterrupt:print('Renderer stopped.')
        finally:device.close()
if __name__=='__main__':main()
