#!/usr/bin/env python3
"""Free, local, offline-first content production and publishing queue."""
import argparse, csv, hashlib, html, json, math, os, re, shutil, sqlite3, subprocess, sys, tempfile, urllib.request, urllib.parse, time
from pathlib import Path
from datetime import datetime, timezone
from PIL import Image, ImageDraw, ImageFont, ImageOps
import clipper, highlights, publishing, comedy, story_arc, sketches

W,H=1080,1920
ROOT=Path(__file__).resolve().parent

def now(): return datetime.now(timezone.utc).isoformat()
def load(p): return json.loads(Path(p).read_text(encoding="utf-8"))
def dump(p,obj): Path(p).write_text(json.dumps(obj,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
def run(args): return subprocess.run([str(a) for a in args],check=True,capture_output=True,text=True,timeout=900)
def file_sha256(p):
    with Path(p).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def verify_tools():
    for name in ('ffmpeg','ffprobe'):
        if not shutil.which(name): raise ValueError(f"Install {name} and add it to PATH.")
def validate(j):
    if j.get("format") not in ('carousel','promo','clip'): raise ValueError("format must be carousel, promo, or clip")
    if not isinstance(j.get("title"),str) or not j["title"].strip(): raise ValueError("title required")
    r=j.get("rights",{})
    if r.get("basis") not in ('owned','licensed','public_domain','campaign_authorized') or r.get("commercial_use") is not True or not str(r.get("evidence","")).strip():
        raise ValueError("Provide a documented commercial-use rights basis and evidence for every input, including embedded sound.")
    if j.get("monetization") not in ('none','paid_campaign','affiliate'): raise ValueError("monetization must be none, paid_campaign, or affiliate")
    if j["monetization"] != "none":
        if not str(j.get("offer_id","")).strip(): raise ValueError("offer_id required for commercial jobs")
        if not str(j.get("disclosure","")).strip(): raise ValueError("disclosure required for commercial jobs")
    if j['format'] in ('carousel','promo'):
        slides=j.get("slides")
        if not isinstance(slides,list) or not 2<=len(slides)<=10: raise ValueError("Provide 2–10 distinct slides.")
        for s in slides:
            if not isinstance(s,dict) or not s.get('heading'): raise ValueError("Each slide needs a heading.")
    if j['format']=='clip':
        if not isinstance(j.get("source"),str):raise ValueError("clip source must be a local media path")
        publishing.profile_for(j.get("clip_profile","Universal"))
def db_connect(out):
    out.mkdir(parents=True,exist_ok=True)
    c=sqlite3.connect(out/'queue.sqlite3')
    c.row_factory=sqlite3.Row
    c.execute("""CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, title TEXT, format TEXT, status TEXT, created TEXT, output_dir TEXT, offer_id TEXT, monetization TEXT, rights_evidence TEXT, error TEXT)""")
    c.execute("""CREATE TABLE IF NOT EXISTS results(job_id TEXT, platform TEXT, url TEXT NOT NULL UNIQUE, views INTEGER, settled_cents INTEGER, updated TEXT, PRIMARY KEY(job_id,platform,url), FOREIGN KEY(job_id) REFERENCES jobs(id))""")
    c.commit()
    return c
def asset(base,p):
    a=(base/str(p)).resolve()
    if not a.is_file(): raise ValueError(f"Missing asset: {a}")
    return a
def digest(j,base,verified_source=None):
    version=('slop-v22-comedy' if j.get('clip_strategy')=='Comedy first' else 'slop-v14') if j['format']=='clip' else 'slop-v6'
    h=hashlib.sha256(((version+('-local:' if verified_source else ':'))+json.dumps(j,sort_keys=True,ensure_ascii=False)).encode())
    paths=[]
    if j['format']=='clip':
        paths.append(j['source'])
        if j.get('captions_srt'): paths.append(j['captions_srt'])
    for slide in j.get('slides',[]):
        if slide.get('image'): paths.append(slide['image'])
    for i,p in enumerate(paths):
        if i==0 and verified_source and j['format']=='clip':h.update(bytes.fromhex(verified_source));continue
        with asset(base,p).open('rb') as f:
            for chunk in iter(lambda:f.read(1048576),b''):h.update(chunk)
    return h.hexdigest()[:20]
def font(size,bold=False):
    paths=[os.getenv('SLOP_FONT_BOLD' if bold else 'SLOP_FONT'), 
           '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if bold else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
           'C:/Windows/Fonts/arialbd.ttf' if bold else 'C:/Windows/Fonts/arial.ttf',
           '/System/Library/Fonts/Supplemental/Arial Bold.ttf' if bold else '/System/Library/Fonts/Supplemental/Arial.ttf']
    for p in paths:
        if p and Path(p).is_file():return ImageFont.truetype(p,size)
    return ImageFont.load_default(size=size)
def fit(draw, text, max_width, max_height, start, min_size=27,bold=False):
    text=' '.join(str(text).split())
    for size in range(start,min_size-1,-3):
        f=font(size,bold); lines=[];cur=''
        for word in text.split():
            if draw.textlength(word,font=f)>max_width:
                cur2=''
                for char in word:
                    if cur2 and draw.textlength(cur2+char,font=f)>max_width:
                        if cur:lines.append(cur);cur=''
                        lines.append(cur2);cur2=char
                    else:cur2+=char
                word=cur2
            cand=(cur+' '+word).strip()
            if cur and draw.textlength(cand,font=f)>max_width:
                lines.append(cur);cur=word
            else:cur=cand
        if cur:lines.append(cur)
        s='\n'.join(lines)
        bbox=draw.multiline_textbbox((0,0),s,font=f,spacing=round(size*.2))
        if bbox[2]-bbox[0]<=max_width and bbox[3]-bbox[1]<=max_height:
            return s,f,round(size*.2)
    raise ValueError("Text too long for template; shorten copy.")
def block(d,t,x,y,w,h,size,color,bold=False):
    s,f,spacing=fit(d,t,w,h,size,bold=bold)
    bbox=d.multiline_textbbox((0,0),s,font=f,spacing=spacing)
    d.multiline_text((x-bbox[0],y-bbox[1]),s,font=f,spacing=spacing,fill=color)
def render_slide(s, j, index, total, target, base):
    themes=[('#15262C','#F0F4ED','#BAE67E'),('#272237','#FAF5EF','#F8BA72'),('#F1EEE6','#222831','#346D5A')]
    bg,fg,accent=themes[int(j.get('theme',0))%len(themes)]
    im=Image.new('RGB',(W,H),bg);d=ImageDraw.Draw(im)
    d.rounded_rectangle((90,150,990,180),radius=15,fill=accent)
    d.text((90,212),str(j.get('series','DISCOVER'))[:40].upper(),font=font(31,True),fill=accent)
    d.text((990,212),f'{index+1:02}/{total:02}',font=font(31),fill=accent,anchor='ra')
    if s.get('image'):
        with Image.open(asset(base,s['image'])) as photo:
            photo=ImageOps.fit(ImageOps.exif_transpose(photo).convert('RGB'),(900,640))
            im.paste(photo,(90,330))
        block(d,s['heading'],90,1020,900,285,78,fg,True)
        body_y,body_h=1340,275
    else:
        block(d,s['heading'],90,380,900,610,120,fg,True)
        d.rectangle((90,1075,270,1087),fill=accent)
        body_y,body_h=1155,460
    block(d,s.get('body',''),90,body_y,900,body_h,54,fg)
    if j.get('disclosure'):
        block(d,j['disclosure'],90,1700,900,110,38,accent,True)
    im.save(target,quality=94)
def srt_time(seconds):
    ms=round(max(0,seconds)*1000); h,ms=divmod(ms,3600000); m,ms=divmod(ms,60000); sec,ms=divmod(ms,1000)
    return f"{h:02}:{m:02}:{sec:02},{ms:03}"
def write_srt(path,cues,start=0,duration=None):
    end=float('inf') if duration is None else start+duration
    selected=[(max(a,start)-start,min(b,end)-start,t) for a,b,t in cues if a<end and b>start]
    path.write_text(''.join(f"{i+1}\n{srt_time(a)} --> {srt_time(b)}\n{t}\n\n" for i,(a,b,t) in enumerate(selected)),encoding='utf-8')
    return bool(selected)
def fetch_media(url,target,rights_evidence,max_mb):
    if not rights_evidence.strip():raise ValueError("Commercial-use permission evidence required.")
    u=urllib.parse.urlsplit(url)
    if u.scheme!='https' or not u.hostname or u.username or u.password:raise ValueError("Use a direct HTTPS media URL from an authorized provider.")
    if target.exists():raise ValueError("Refusing to overwrite existing file.")
    if not 1<=max_mb<=1024:raise ValueError("max-mb must be 1–1024")
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self,*args,**kwargs):return None
    opener=urllib.request.build_opener(NoRedirect())
    target.parent.mkdir(parents=True,exist_ok=True)
    tmp=target.with_name(target.name+'.part')
    if tmp.exists():raise ValueError('Existing partial download; inspect/remove it first.')
    try:
        with opener.open(urllib.request.Request(url,headers={'User-Agent':'SLOP-local/0.1'}),timeout=15) as response, tmp.open('xb') as f:
            ctype=response.headers.get_content_type()
            if not (ctype.startswith('video/') or ctype=='application/octet-stream'):raise ValueError("URL did not serve a direct video; webpage ripping is unsupported.")
            total=0
            while chunk:=response.read(1024*1024):
                total+=len(chunk)
                if total>max_mb*1024*1024:raise ValueError("Media exceeds configured byte limit.")
                f.write(chunk)
        verify_tools();probe(tmp);tmp.rename(target)
        dump(target.with_name(target.name+'.rights.json'),{'url':url,'rights_evidence':rights_evidence,'imported':now()})
        print(f"Imported {target}")
    finally:
        if tmp.exists():tmp.unlink()
def local_transcribe(source,model_path,output):
    if output.exists():raise ValueError("Refusing to overwrite transcript")
    if not model_path.is_dir():raise ValueError("Supply an existing local faster-whisper model directory.")
    import clipper
    cues=clipper.transcribe(source,model_path)
    output.parent.mkdir(parents=True,exist_ok=True);write_srt(output,cues)
    print(f"Wrote {output}")
def probe_details(path):
    meta=json.loads(run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',path]).stdout)
    v=next((s for s in meta['streams'] if s.get('codec_type')=='video' and not s.get('disposition',{}).get('attached_pic')),None)
    if v is None:raise ValueError("Source has no moving-image video stream.")
    duration=float(meta['format']['duration'])
    if not math.isfinite(duration) or duration<=0:raise ValueError("Invalid duration.")
    width,height=int(v['width']),int(v['height'])
    rotation=next((x['rotation'] for x in v.get('side_data_list',[]) if 'rotation' in x),v.get('tags',{}).get('rotate',0))
    try:
        if round(float(rotation))%180==90:width,height=height,width
    except (ValueError,TypeError):pass
    hdr=v.get('color_transfer') in ('smpte2084','arib-std-b67')
    return duration,any(s.get('codec_type')=='audio' for s in meta['streams']),width<height,hdr,(width,height)
def probe_media(path):
    return probe_details(path)[:2]
def probe(path):return probe_media(path)[0]
def timestamps(s):
    match=re.fullmatch(r'(?:(\d+):)?([0-5]?\d):([0-5]?\d)[,.](\d{1,3})',s.strip())
    if not match:raise ValueError('Invalid caption timestamp.')
    hours,minutes,seconds,fractions=match.groups()
    return int(hours or 0)*3600+int(minutes)*60+int(seconds)+int(fractions)/10**len(fractions)
def transcript(path):
    cues=[]
    body=Path(path).read_text(encoding='utf-8-sig').replace('\r\n','\n').replace('\r','\n')
    for b in re.split(r'\n\s*\n',body.strip()):
        lines=b.splitlines()
        timing=next((i for i,x in enumerate(lines) if '-->' in x),None)
        if timing is None:continue
        try:
            a,z=[x.strip().split()[0] for x in lines[timing].split('-->',1)]
            start,end=timestamps(a),timestamps(z)
        except (IndexError,ValueError):continue
        text=' '.join(lines[timing+1:])
        text=re.sub(r'</?(?:i|b|u|font|c|v|ruby|rt|lang)(?:[\s.][^>]*)?>','',text,flags=re.I)
        text=re.sub(r'<\d{1,2}:\d{2}[:.]\d{2,3}(?:\.\d{3})?>','',text)
        text=highlights.tidy(html.unescape(text))
        if text and end>start:cues.append((start,end,text))
    return highlights.normalize_cues(cues,float('inf'))
def select_windows(duration, count, length, cues):
    length=min(length,duration)
    starts=sorted({0.0,*[float(i) for i in range(0, max(1,int(duration-length)+1), max(1,int(length/2)))],*[max(0,min(a,duration-length)) for a,_,_ in cues]})
    def score(start):
        text=' '.join(t for a,b,t in cues if a<start+length and b>start)
        words=re.findall(r"\b\w+\b",text.lower())
        return len(set(words))+4*text.count('?')+2*sum(1 for q in ('why','how','because','never','first','most','best') if q in set(words))
    selected=[]
    for s in sorted(starts,key=lambda x:(-score(x),x)):
        if any(max(0,min(s+length,t+length)-max(s,t))>length*.1 for t in selected):continue
        selected.append(s)
        if len(selected)==count:break
    return sorted([(s,min(length,duration-s)) for s in selected])
def verify_video(p,expected=None):
    d,_,_,_,dimensions=probe_details(p)
    if dimensions!=(W,H):raise ValueError("Not 1080x1920.")
    if expected is not None and abs(d-expected)>max(.45,expected*.01):
        raise ValueError('Clip duration does not match the selected interval; output retained for inspection.')
    return round(d,3)
def make_promo(folder, slides, j):
    seconds=float(j.get('seconds_per_slide',3))
    if not 1<=seconds<=10:raise ValueError("seconds_per_slide must be 1–10.")
    files=[]
    for i,p in enumerate(slides):
        target=folder/f'part-{i:02}.mp4'
        run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-loop','1','-i',p,'-t',seconds,'-r','30','-c:v','libx264','-preset','veryfast','-crf','22','-pix_fmt','yuv420p','-threads','2',target])
        files.append(target)
    concat=folder/'concat.txt';concat.write_text(''.join("file '"+p.name+"'\n" for p in files))
    target=folder/'promo.mp4'
    run(['ffmpeg','-nostdin','-loglevel','error','-y','-f','concat','-safe','1','-i',concat,'-c','copy','-movflags','+faststart',target])
    for p in files:p.unlink()
    concat.unlink()
    return target
def speech_search_range(cues,left,right,duration):
    """Snap search edges inward to full original utterances/cue groups."""
    clean=highlights.normalize_cues(cues,duration)
    spans=[(a,b) for a,b,_ in clean]+[(u.start,u.end) for u in highlights.sentences(clean,duration)]
    for a,b in sorted(spans):
        if a<left<b:left=b
    for a,b in sorted(spans,key=lambda t:t[1],reverse=True):
        if a<right<b:right=a
    return left,right

def do_render(j, base, out, checkpoint=None, recover=False, verified_source=None, transcript_store=None, processing_metrics=None):
    update=checkpoint or (lambda *_:None)
    metrics=processing_metrics if processing_metrics is not None else {}
    ms=lambda start:max(0,round((time.monotonic()-start)*1000))
    update('Validating source',2)
    validate(j); verify_tools() if j['format']!='carousel' else None
    jid=digest(j,base,verified_source);c=db_connect(out);folder=out/jid
    old=c.execute('SELECT status FROM jobs WHERE id=?',(jid,)).fetchone()
    if old and old['status']=='ready' and (folder/'render_manifest.json').exists():
        try:
            manifest=load(folder/'render_manifest.json')
            for item in manifest['files']:
                p=folder/item['name']
                if not p.is_file() or p.stat().st_size!=item['bytes']:raise ValueError(f"Existing output failed integrity check: {p}")
                with p.open('rb') as f:
                    if hashlib.file_digest(f,'sha256').hexdigest()!=item['sha256']:raise ValueError(f"Existing output failed integrity check: {p}")
            c.close();update('Using verified local cache',80);print(f"EXISTS {jid} {folder}");return jid
        except (OSError,ValueError,KeyError,TypeError) as e:
            if not recover:c.close();raise
    if folder.exists():
        if not recover:c.close();raise ValueError(f"Existing partial job directory {folder}; inspect before removing/retrying.")
        # Preserve any interrupted or corrupt files for inspection; never delete a previous export.
        backup=out/(jid+'.interrupted-'+str(time.time_ns()))
        folder.rename(backup)
    folder.mkdir()
    c.execute('INSERT OR REPLACE INTO jobs VALUES(?,?,?,?,?,?,?,?,?,?)',
        (jid,j['title'],j['format'],'rendering',now(),str(folder.resolve()),str(j.get('offer_id','')),j['monetization'],str(j['rights']['evidence']),None));c.commit()
    try:
        assets=[];clips=[];work_started=time.monotonic()
        if j['format'] in ('carousel','promo'):
            for i,s in enumerate(j['slides']):
                update('Rendering slide '+str(i+1)+'/'+str(len(j['slides'])),10+int(55*i/len(j['slides'])))
                p=folder/f'slide-{i+1:02}.jpg';render_slide(s,j,i,len(j['slides']),p,base);assets.append(p)
            if j['format']=='promo':
                update('Encoding promo',70);p=make_promo(folder,assets,j);clips.append({'file':p.name,'duration':verify_video(p)});assets.append(p)
        else:
            src=asset(base,j['source']);duration,has_audio,portrait,hdr,_=probe_details(src)
            profile=j.get('clip_profile','Universal');settings=publishing.profile_for(profile)
            strategy=j.get('clip_strategy','Best moments')
            count=int(j.get('max_clips',3));length=float(j.get('clip_seconds',settings['seconds']))
            if not 1<=count<=20 or not 3<=length<=180:raise ValueError("max_clips 1–20, clip_seconds 3–180")
            transcribe_started=time.monotonic()
            cues=transcript(asset(base,j['captions_srt'])) if j.get('captions_srt') else []
            if j.get('caption_mode')=='Auto speech' and not cues:
                if has_audio:
                    model=Path(j.get('model_path') or ROOT/'models'/'speech')
                    cached=transcript_store.get(verified_source,model) if transcript_store else None
                    if cached is not None:
                        update('Reusing verified saved transcript',29);cues=cached;metrics['transcript_cache_hit']=True
                    else:
                        update('Loading speech model',5);cues=clipper.transcribe_cached(src,model,update,verified_source)
                        if transcript_store:transcript_store.put(verified_source,model,cues)

                else:update('Silent source — no speech to transcribe',29)
            if j.get('caption_mode')=='Provided SRT' and not cues:
                raise ValueError("Provided SRT needs valid timed subtitle cues. No valid cues were found.")
            if j.get('caption_mode')=='Off':cues=[]
            metrics['transcribe']=ms(transcribe_started)
            metrics.setdefault('transcript_cache_hit',False)
            select_started=time.monotonic()
            clip_rows=[]
            left=float(j.get('trim_start') or 0);right=min(duration,float(j.get('trim_end') or duration))
            if not (0<=left<right<=duration) or right-left<min(3,duration):raise ValueError('Invalid trim window.')
            update('Ranking complete passages across the full source',30)
            # A requested trim window is a search range, not an instruction to
            # hard-cut a word. Exclude speech crossing either edge before
            # constructing a relative timeline; keep the original cue times.
            left,right=speech_search_range(cues,left,right,duration)
            if right-left<min(3,duration):raise ValueError('Trim window contains no safe complete speech region. Widen the search range.')
            shifted=clipper.slice_cues(cues,left,right-left,relative=True,strict=True)
            if cues and not shifted:raise ValueError('No complete speech inside this search window. Widen the source range.')
            # Commercial product/UGC edits retain their existing factual selector.
            selector=highlights.select if j.get('monetization') in ('affiliate','ugc') or j.get('affiliate_id') or j.get('ugc_id') else story_arc.select
            if selector is story_arc.select:
                islands=[]
                if strategy=='Comedy first' and j.get('selection','Highlights')=='Highlights':
                    update('Detecting complete sketches and visual style changes',30)
                    islands=sketches.inspect(src,left,right-left,min(length,right-left),lambda:update('Detecting complete sketches and visual style changes',30),verified_source)
                    update('Tracing full segments, setup and follow-up jokes',33)
                windows=selector(right-left,min(length,right-left),count,shifted,j.get('selection','Highlights'),profile,strategy=strategy,focus_at=float(j['focus_at'])-left if j.get('focus_at') else None,visual_islands=islands)
            else:
                windows=selector(right-left,min(length,right-left),count,shifted,j.get('selection','Highlights'),profile,strategy='Best moments' if strategy=='Comedy first' else strategy)
            if not windows:raise ValueError('No complete candidate fits this time range. Try the 3-minute maximum or widen the source range; a known longer segment is not cut mid-bit.' if strategy=='Comedy first' else 'No complete standalone bit or story fits. Increase the maximum clip length or widen the search range; incomplete punchlines are intentionally skipped.')
            metrics['select']=ms(select_started)
            render_started=time.monotonic()
            for i,choice in enumerate(windows):
                relative,length=choice.start,choice.length
                progress=35+int(42*i/max(1,len(windows)));stage='Encoding clip '+str(i+1)+'/'+str(len(windows));update(stage,progress)
                start=left+relative
                p=folder/f'clip-{i+1:02}.mp4'
                sidecar=p.with_suffix('.srt')
                clip_cues=clipper.slice_cues(cues,start,length)
                if clip_cues and write_srt(sidecar,clip_cues,start,length):assets.append(sidecar)
                # Titles, descriptions and hashtags come from speech actually
                # within this interval, not adjacent text beyond trim edges.
                copy_cues=clipper.slice_cues(cues,start,length,strict=True)
                excerpt=highlights.tidy(' '.join(t for _,_,t in copy_cues))
                sketch=bool(set(choice.quality_flags)&{'parody_or_sketch','ad_style_bit','performed_scene','edited_cutaway'})
                comic='comedy' in choice.signals or sketch
                copy=(publishing.comedy_copy(getattr(choice,'title',''),excerpt,j['title'],j.get('caption',''),j.get('disclosure',''),j.get('affiliate_url',''),profile) if comic else publishing.editorial_copy(excerpt,j['title'],getattr(choice,'title',''),j.get('caption',''),j.get('disclosure',''),j.get('affiliate_url',''),profile))
                title=copy.pop('title')
                copy_flags=copy.pop('copy_flags',[])
                hook=j.get('hook','') or getattr(choice,'hook_text','')
                render_job={**j,'clip_profile':profile,'hook':hook,'_comedy_bit':comic,'_preserve_sketch':sketch,'_source_portrait':portrait,'_source_hdr':hdr}
                burned,framing_reason=clipper.render(src,p,start,length,clip_cues,render_job,lambda:update(stage,progress))
                notes='{} captions; {}; {}'.format(j.get('caption_style','Native'),framing_reason,'original grade preserved' if sketch else 'no HDR grade' if hdr else 'restrained profile grade')
                if comic:notes+='; original joke timing preserved; no early punchline reveal with word-timed captions'
                if len(choice.beat_timeline)>=2:notes+='; multiple detected source beats retained'
                if 'whole_segment_candidate' in choice.quality_flags:notes+='; full detected segment and surrounding context retained'
                if 'segment_ending_unverified' in choice.quality_flags:notes+='; review the segment ending'
                if sketch:notes+='; preserve the complete edited scene, source graphic layout and original color treatment'
                # Longer Shorts can face platform copyright restrictions: no added music.
                if profile=='YouTube Shorts' and length>60:notes+='; verify all source audio rights for over-one-minute Shorts'
                if profile=='Snapchat Spotlight' and length<30:notes+='; under 30 s — below Spotlight monetization duration'
                if profile=='TikTok' and length<60:notes+='; under 1 minute — discovery edit, below Creator Rewards duration'
                # Explicit hook remains an author-provided overlay; automatic hook is exact source speech.
                editorial={'editorial_version':22,'clip_profile':profile,'clip_strategy':strategy,'hook':hook,'edit_notes':notes,
                           'source_start':round(start,3),'source_end':round(start+length,3),
                           'boundary_confidence':getattr(choice,'boundary_confidence',None),
                           'quality_flags':list(dict.fromkeys([*getattr(choice,'quality_flags',()),*copy_flags]))[:8],
                           'signals':getattr(choice,'signals',{}),'beat_timeline':list(getattr(choice,'beat_timeline',()))[:16],
                           'shot_plan':render_job.get('_shot_plan',[])[:12]}

                caption=excerpt[:300].rsplit(' ',1)[0] if len(excerpt)>300 else excerpt
                caption=caption or j.get('caption','')
                actual=verify_video(p,length)
                clips.append({'file':p.name,'start':round(start,3),'duration':actual,'title':title,'captions':bool(clip_cues and sidecar.exists()),'overlays':burned,'score':choice.score,'reason':choice.reason,'framing':framing_reason,'caption':caption,**copy,**editorial})
                assets.append(p)
                copy_path=p.with_suffix('.txt');copy_path.write_text(title+'\n\n'+copy['post_caption']+'\n',encoding='utf-8');assets.append(copy_path)
                clip_rows.append({'file':p.name,'title':title,'caption':caption,'disclosure':j.get('disclosure',''),'start_seconds':round(start,3),'duration_seconds':actual,'captions':bool(clip_cues and sidecar.exists()),'editorial_score':choice.score,'selection_reason':choice.reason,'framing':framing_reason,**copy,**editorial})
            metrics['render']=ms(render_started)
            with (folder/'publishing.csv').open('w',newline='',encoding='utf-8-sig') as f:
                w=csv.DictWriter(f,fieldnames=['file','title','caption','disclosure','start_seconds','duration_seconds','captions','editorial_score','selection_reason','framing','description','hashtags','post_caption','clip_profile','hook','edit_notes','editorial_version','clip_strategy','source_start','source_end','boundary_confidence','quality_flags','signals','beat_timeline','shot_plan']);w.writeheader();w.writerows({k:(json.dumps(v,ensure_ascii=False) if isinstance(v,(list,dict,tuple)) else chr(39)+v if isinstance(v,str) and v.lstrip().startswith(('=','+','-','@')) else v) for k,v in row.items()} for row in clip_rows)
        if j['format']!='clip':metrics['render']=ms(work_started)
        update('Verifying export files',80)
        dump(folder/'render_manifest.json',{'id':jid,'job':j,'files':[{'name':p.name,'bytes':p.stat().st_size,'sha256':file_sha256(p)} for p in assets],'video_outputs':clips,'created':now(),'publishing_status':'not_published','renderer_processing_ms':{k:v for k,v in metrics.items() if k in ('transcribe','select','render','transcript_cache_hit')}})
        caption=str(j.get('caption',j['title']));disclosure=str(j.get('disclosure',''));url=str(j.get('affiliate_url',''))
        if disclosure and not caption.startswith(disclosure):caption=disclosure+'\n\n'+caption
        if url and url not in caption:caption+='\n\n'+url
        (folder/'caption.txt').write_text(caption,encoding='utf-8')
        if j.get('product_id') or j.get('affiliate_id') or j.get('ugc_id'):
            # Product tag is for the publisher, never inserted into a fake public link.
            files=[x['file'] for x in clips] if clips else [p.name for p in assets if p.suffix.lower()=='.jpg']
            package={'product_id':j.get('product_id',''),'affiliate_id':j.get('affiliate_id',''),'ugc_id':j.get('ugc_id',''),'files':files,'caption':caption,'affiliate_url':url,'product_tag':j.get('product_tag',''),'disclosure':disclosure,'status':'review_required'}
            dump(folder/'commerce_package.json',package)
        c.execute("UPDATE jobs SET status='ready' WHERE id=?",(jid,));c.commit()
        print(f"READY {jid} {folder} ({len(assets)} assets)")
        return jid
    except Exception as e:
        c.execute("UPDATE jobs SET status='failed', error=? WHERE id=?",(str(e),jid));c.commit();raise
    finally:c.close()
def report(out):
    c=db_connect(out)
    rows=c.execute('SELECT j.*, COALESCE(SUM(r.views),0) views, COALESCE(SUM(r.settled_cents),0) settled_cents FROM jobs j LEFT JOIN results r ON j.id=r.job_id GROUP BY j.id ORDER BY j.created DESC').fetchall()
    c.close()
    if rows:
        with (out/'queue.csv').open('w',newline='',encoding='utf-8') as f:
            w=csv.DictWriter(f,fieldnames=rows[0].keys());w.writeheader();w.writerows(map(dict,rows))
    else:(out/'queue.csv').write_text('id,title,format,status,views,settled_cents\n')
    print(json.dumps([dict(r) for r in rows],indent=2))
def log_result(out,args):
    c=db_connect(out)
    if not c.execute('SELECT 1 FROM jobs WHERE id=? AND status=?',(args.job,'ready')).fetchone():raise ValueError('Unknown or incomplete job')
    if args.views<0 or args.settled_cents<0:raise ValueError('views and settled cents must be nonnegative')
    existing=c.execute('SELECT job_id,platform FROM results WHERE url=?',(args.url,)).fetchone()
    if existing and (existing['job_id'],existing['platform'])!=(args.job,args.platform):raise ValueError('Post URL is already assigned to a different job/platform.')
    c.execute('INSERT INTO results VALUES(?,?,?,?,?,?) ON CONFLICT(url) DO UPDATE SET views=excluded.views, settled_cents=excluded.settled_cents, updated=excluded.updated WHERE results.job_id=excluded.job_id AND results.platform=excluded.platform',(args.job,args.platform,args.url,args.views,args.settled_cents,now()))
    c.commit();c.close()
def watch_jobs(directory,out,interval):
    if not 5<=interval<=3600:raise ValueError("interval must be 5–3600 seconds")
    directory.mkdir(parents=True,exist_ok=True);seen={}
    print(f"Watching {directory.resolve()} (Ctrl+C to stop)",flush=True)
    try:
        while True:
            for f in sorted(directory.glob('*.json')):
                try:
                    stat=f.stat();stamp=(stat.st_mtime_ns,stat.st_size)
                    if seen.get(f)==stamp:continue
                    try:do_render(load(f),f.parent,out)
                    except Exception as e:
                        print(f"JOB ERROR {f.name}: {e}",file=sys.stderr,flush=True)
                    seen[f]=stamp
                except OSError as e:print(e,file=sys.stderr)
            time.sleep(interval)
    except KeyboardInterrupt:print("Stopped")
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--out',type=Path,default=Path('output'))
    sub=p.add_subparsers(dest='cmd',required=True)
    r=sub.add_parser('render');r.add_argument('job',type=Path)
    f=sub.add_parser('fetch');f.add_argument('url');f.add_argument('target',type=Path);f.add_argument('--rights-evidence',required=True);f.add_argument('--max-mb',type=int,default=250)
    t=sub.add_parser('transcribe');t.add_argument('source',type=Path);t.add_argument('model',type=Path);t.add_argument('output',type=Path)
    b=sub.add_parser('batch');b.add_argument('directory',type=Path)
    w=sub.add_parser('watch');w.add_argument('directory',type=Path);w.add_argument('--interval',type=int,default=30)
    sub.add_parser('queue')
    l=sub.add_parser('result');l.add_argument('--job',required=True);l.add_argument('--platform',required=True);l.add_argument('--url',required=True);l.add_argument('--views',type=int,required=True);l.add_argument('--settled-cents',type=int,required=True)
    a=p.parse_args()
    try:
        if a.cmd=='fetch':fetch_media(a.url,a.target,a.rights_evidence,a.max_mb)
        elif a.cmd=='transcribe':local_transcribe(a.source,a.model,a.output)
        elif a.cmd=='render':do_render(load(a.job),a.job.parent,a.out)
        elif a.cmd=='batch':
            for f in sorted(a.directory.glob('*.json')):do_render(load(f),f.parent,a.out)
        elif a.cmd=='watch':watch_jobs(a.directory,a.out,a.interval)
        elif a.cmd=='queue':report(a.out)
        else:log_result(a.out,a)
    except (ValueError, OSError, subprocess.CalledProcessError, json.JSONDecodeError, ImportError) as e:
        print(f"ERROR: {e}",file=sys.stderr);return 1
    return 0
if __name__=='__main__':sys.exit(main())
