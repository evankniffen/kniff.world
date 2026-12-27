"""Conservative, face-aware vertical framing with bounded local pan tracking."""
from __future__ import annotations
import functools, math, statistics
from dataclasses import dataclass

@dataclass(frozen=True)
class Track:
    points:tuple  # (relative seconds, normalized horizontal center)

def _regions(w,h,frames):
    if not w or not h or w/h<=9/16+.025:return []
    result=[]
    for boxes in frames:
        boxes=sorted(boxes,key=lambda b:b[2],reverse=True)
        if not boxes:result.append(None);continue
        use=[b for b in boxes if b[2]>=boxes[0][2]*.32]
        result.append((min(b[0] for b in use),max(b[1] for b in use)))
    return result

def choose(w,h,frames):
    """Stable legacy crop with explicit full-shot fallbacks."""
    if w<=0 or h<=0:return None,'full-frame fallback: source dimensions unknown'
    if w/h<=9/16+.025:return None,'preserve portrait source'
    regions=_regions(w,h,frames)
    visible=[x for x in regions if x]
    if len(frames)<3 or len(visible)<max(3,math.ceil(.60*len(frames))):
        return None,'full-frame fallback: insufficient face evidence'
    width=(h*9/16)/w
    lefts,rights=zip(*visible)
    centers=[(a+b)/2 for a,b in visible]
    lo=max(0.,min(lefts)-width*.10);hi=min(1.,max(rights)+width*.10)
    if hi-lo>width or max(centers)-min(centers)>width*.55:
        return None,'full-frame fallback: multiple or moving subjects'
    min_center=max(width/2,hi-width/2);max_center=min(1-width/2,lo+width/2)
    if min_center>max_center:return None,'full-frame fallback: faces would be cropped'
    center=max(min_center,min(max_center,statistics.median(centers)))
    return round(center,5),'stable face-aware crop'

def plan(w,h,frames,times):
    static,reason=choose(w,h,frames)
    if static is not None or w<=0 or h<=0 or w/h<=9/16+.025:return static,reason
    # Only track moving subjects when the detector is continuous and all
    # independently prominent faces fit safely at each sample. Wide panels
    # or gameplay retain the source frame rather than guessing a speaker.
    regions=_regions(w,h,frames);width=(h*9/16)/w
    good=[(t,r) for t,r in zip(times,regions) if r]
    if len(good)<max(4,math.ceil(.80*len(frames))):return None,reason
    points=[]
    for t,(left,right) in good:
        if right-left>width*.78:return None,'full-frame fallback: wide multi-subject scene'
        c=max(width/2,min(1-width/2,(left+right)/2))
        if points and (abs(c-points[-1][1])>width*.50 or t-points[-1][0]>3.5):
            return None,'full-frame fallback: scene changes or uncertain motion'
        points.append((float(t),round(c,5)))
    return Track(tuple(points)),'smooth face-aware pan'

def crop_expression(center):
    """FFmpeg expression from trusted numeric detection results only."""
    if isinstance(center,Track):
        points=center.points
        expr=f'{points[-1][1]:.5f}'
        for (t,a),(u,b) in reversed(list(zip(points,points[1:]))):
            dt=max(.001,u-t)
            expr=f'if(lt(t,{u:.4f}),{a:.5f}+({b-a:.5f})*max(0,min(1,(t-{t:.4f})/{dt:.4f})),{expr})'
    else:expr=f'{float(center):.5f}'
    return f"max(0,min(iw-ow,iw*({expr})-ow/2))"

@functools.lru_cache(maxsize=1)
def _detector():
    import cv2
    return cv2.CascadeClassifier(cv2.data.haarcascades+'haarcascade_frontalface_default.xml')

def inspect(source,start,length,checkpoint=None):
    try:import cv2
    except ImportError:return None,'full-frame fallback: optional face detector unavailable'
    cap=None
    try:
        cap=cv2.VideoCapture(str(source))
        w=cap.get(cv2.CAP_PROP_FRAME_WIDTH);h=cap.get(cv2.CAP_PROP_FRAME_HEIGHT)
        if not cap.isOpened() or not w or not h:return None,'full-frame fallback: video could not be sampled'
        if w/h<=9/16+.025:return None,'preserve portrait source'
        detector=_detector()
        if detector.empty():return None,'full-frame fallback: face model not installed'
        # Bound seeking/decode cost for very long clips. Detect at lower
        # resolution; use static fallback if sparse samples are ambiguous.
        n=max(4,min(14,math.ceil(length/2.5)))
        frames=[];times=[]
        for i in range(n):
            if checkpoint:checkpoint()
            t=length*(i+.5)/n;times.append(t)
            cap.set(cv2.CAP_PROP_POS_MSEC,(start+t)*1000)
            ok,frame=cap.read()
            if not ok:frames.append([]);continue
            height,width=frame.shape[:2];scale=min(1.,480/width)
            if scale<1:frame=cv2.resize(frame,(max(1,int(width*scale)),max(1,int(height*scale))),interpolation=cv2.INTER_AREA)
            gray=cv2.equalizeHist(cv2.cvtColor(frame,cv2.COLOR_BGR2GRAY))
            found=detector.detectMultiScale(gray,scaleFactor=1.13,minNeighbors=5,minSize=(24,24))
            fw=gray.shape[1];fh=gray.shape[0]
            frames.append([(float(x/fw),float((x+bw)/fw),float(bw*bh/(fw*fh))) for x,y,bw,bh in found])
        return plan(w,h,frames,times)
    except (ValueError,RuntimeError,AttributeError,OSError,cv2.error):
        return None,'full-frame fallback: face sampling unavailable'
    finally:
        if cap is not None:cap.release()


# Adaptive scene planning is deliberately independent of OpenCV and FFmpeg.
# Face boxes are ordinary visual evidence, never identity/active-speaker claims.
# The planner can therefore be tested against deterministic adversarial scenes.
@dataclass(frozen=True)
class Face:
    left:float
    top:float
    right:float
    bottom:float

    @property
    def area(self):
        return (self.right-self.left)*(self.bottom-self.top)

    @property
    def center(self):
        return ((self.left+self.right)/2,(self.top+self.bottom)/2)

@dataclass(frozen=True)
class Observation:
    time:float
    faces:tuple

@dataclass(frozen=True)
class Shot:
    start:float
    end:float
    mode:str
    reason:str
    center:object=None  # constant or a Track, relative to this shot
    roi:tuple=()        # normalized rectangle (left, top, width, height)

@dataclass(frozen=True)
class ScenePlan:
    shots:tuple

    def public(self):
        return [{'start':round(s.start,3),'end':round(s.end,3),'mode':s.mode,
                 'reason':s.reason[:100]} for s in self.shots]

    def summary(self):
        modes={'speaker':'speaker crop','facecam+context':'face detail + full scene',
               'context':'full scene','portrait':'portrait'}
        labels=list(dict.fromkeys(modes[s.mode] for s in self.shots))
        return ('adaptive: ' + ' → '.join(labels) +
                (f' ({len(self.shots)-1} switches)' if len(self.shots)>1 else ''))[:120]

def context_plan(length,reason='no reliable face evidence; preserve entire frame',portrait=False):
    return ScenePlan((Shot(0.,length,'portrait' if portrait else 'context',reason),))

def _valid_faces(boxes):
    good=[]
    for f in boxes:
        try:
            if (all(math.isfinite(v) for v in (f.left,f.top,f.right,f.bottom)) and
                0<=f.left<f.right<=1 and 0<=f.top<f.bottom<=1 and f.area>=.0025):
                good.append(f)
        except (AttributeError,TypeError,ValueError):continue
    return sorted(good,key=lambda f:f.area,reverse=True)

def _evidence(obs,crop_width,caption_margin):
    faces=_valid_faces(obs.faces)
    if not faces:return ('context',None)
    largest=faces[0]
    # All independently prominent faces must fit. No invisible speaker
    # inference and no cropping off the other guest in a two-person shot.
    visible=[f for f in faces if f.area>=max(.006,largest.area*.32)]
    if not visible:return ('context',None)
    l=min(f.left for f in visible);r=max(f.right for f in visible)
    ybottom=max(f.bottom for f in visible)
    pad=crop_width*.08
    low=max(crop_width/2,r+pad-crop_width/2)
    high=min(1-crop_width/2,l-pad+crop_width/2)
    big=largest.area>=.035 and largest.bottom-largest.top>=.26
    # Reserve caption area in an enlarged portrait. If the face lies near
    # the lower third, keep the scene wide rather than captioning over it.
    caption_top=(1920-max(0,caption_margin)-155)/1920
    if big and r-l<=crop_width*.80 and high>=low and ybottom<=caption_top+.025:
        center=max(low,min(high,(l+r)/2))
        return ('speaker',(center,low,high))
    x,y=largest.center
    # A stable small edge face may be a facecam. Keep every source pixel in
    # the contextual panel, and display only an actual cropped source region
    # as an additional detail. Never label it an identified speaker.
    corner=(x<.25 or x>.75) and (y<.32 or y>.68)
    if len(visible)==1 and corner and .004<=largest.area<=.044 and largest.right-largest.left<=.18 and largest.bottom-largest.top<=.36:
        return ('facecam+context',largest)
    return ('context',None)

def _runs(labels):
    if not labels:return []
    result=[];left=0
    for i in range(1,len(labels)+1):
        if i==len(labels) or labels[i]!=labels[left]:
            result.append((left,i,labels[left]));left=i
    return result

def _speaker_shot(rows,left,right,crop_width):
    vals=[(t,x) for t,mode,x in rows if mode=='speaker' and x]
    if len(vals)<2:return None
    low=max(x[1] for _,x in vals);high=min(x[2] for _,x in vals)
    median=statistics.median(x[0] for _,x in vals)
    if low<=high:
        return Shot(left,right,'speaker','persistent face region; safe portrait crop',round(max(low,min(high,median)),5))
    pts=[]
    # Smooth trajectory constrained to every observed safe feasible interval.
    # Any jump too fast for a plausible camera pan falls back to whole scene.
    for i,(t,(center,lo,hi)) in enumerate(vals):
        context=[v[1][0] for v in vals[max(0,i-1):min(len(vals),i+2)]]
        c=max(lo,min(hi,statistics.median(context)))
        if pts:
            dt=t-pts[-1][0]-left
            dt=max(.001,dt)
            if dt>1.7 or abs(c-pts[-1][1])>crop_width*max(.18,.60*dt):
                return None
        pts.append((max(0.,t-left),round(c,5)))
    # Remove redundant interpolation knots while retaining every verified
    # crop interval. This avoids enormous nested FFmpeg expressions (and
    # Windows command-line limits) for long, smoothly moving scenes.
    retained=[pts[0]];i=0
    tolerance=min(.012,crop_width*.035)
    while i<len(pts)-1:
        ti,ci=pts[i]
        next_i=i+1
        for j in range(len(pts)-1,i+1,-1):
            tj,cj=pts[j]
            if tj<=ti:continue
            valid=True
            for k in range(i+1,j):
                tk,ck=pts[k];_,lo,hi=vals[k][1]
                c=ci+(cj-ci)*(tk-ti)/(tj-ti)
                if not lo-.00001<=c<=hi+.00001 or abs(c-ck)>tolerance:
                    valid=False;break
            if valid:next_i=j;break
        i=next_i;retained.append(pts[i])
        # Complex/sudden trajectories do not justify forced motion.
        if len(retained)>32:return None
    return Shot(left,right,'speaker','smooth pan inside verified face region',Track(tuple(retained)))

def _detail_shot(rows,left,right):
    vals=[f for _,mode,f in rows if mode=='facecam+context' and f]
    if len(vals)<3:return None
    centers=[f.center for f in vals]
    # Only a sustained spatially fixed region gets a detail inset.
    # Moving peripheral people/object detections are not tracked as webcams.
    if max(x for x,_ in centers)-min(x for x,_ in centers)>.075 or max(y for _,y in centers)-min(y for _,y in centers)>.075:return None
    l=min(f.left for f in vals);r=max(f.right for f in vals);t=min(f.top for f in vals);b=max(f.bottom for f in vals)
    rw=max(.18,(r-l)*2.15);rh=max(.22,(b-t)*1.8)
    if rw>.42 or rh>.61:return None
    x=max(0,min(1-rw,(l+r-rw)/2));y=max(0,min(1-rh,(t+b-rh)/2))
    return Shot(left,right,'facecam+context','persistent edge face; full source visible below detail',roi=tuple(round(v,5) for v in (x,y,rw,rh)))

def adaptive_plan(width,height,length,observations,cuts=(),caption_margin=430,max_shots=6):
    """Classify sustained visual evidence, snap changes to nearby scene cuts,
    avoid rapid oscillations, and preserve whole context whenever uncertain.

    Times (including cuts) are relative to the requested clip, in seconds.
    No synthetic video is introduced and no source time is removed.
    """
    if not math.isfinite(length) or length<=0:raise ValueError('invalid scene duration')
    if width<=0 or height<=0:return context_plan(length,'unknown source dimensions')
    if width/height<=9/16+.025:return context_plan(length,'preserve portrait source',True)
    obs=sorted((x for x in observations if math.isfinite(x.time) and 0<=x.time<length),key=lambda x:x.time)
    if len(obs)<4:return context_plan(length,'not enough visual samples')
    times=[x.time for x in obs]
    step=statistics.median(b-a for a,b in zip(times,times[1:]))
    if not .10<=step<=1.5 or times[0]>step*2.5 or length-times[-1]>step*3.2 or any(b-a>max(2.3,3*step) for a,b in zip(times,times[1:])):
        return context_plan(length,'visual samples incomplete; preserve entire frame')
    cuts=sorted({float(t) for t in cuts if math.isfinite(t) and .15<t<length-.15})
    crop_width=(height*9/16)/width
    evidence=[_evidence(x,crop_width,caption_margin) for x in obs]
    labels=[v[0] for v in evidence]
    # Bridge at most one isolated detection miss when consistent evidence on
    # either side is unaffected by a source scene cut.
    for i in range(1,len(labels)-1):
        if labels[i]=='context' and labels[i-1]==labels[i+1]!='context' and step<=.6 and not any(abs(c-times[i])<=step for c in cuts):
            labels[i]=labels[i-1]
    # Require sustained mode confidence, with a stronger threshold for edge
    # face detail, and no rapid alternating layout in ambiguous footage.
    def bound(i):
        if i==0:return 0.
        if i==len(times):return length
        mid=(times[i-1]+times[i])/2
        nearby=[c for c in cuts if abs(c-mid)<=max(.24,step*.8)]
        return min(nearby,key=lambda c:abs(c-mid)) if nearby else mid
    for a,b,label in _runs(labels):
        # Smoothing may repair an occasional detector miss, but never turn
        # intermittent/oscillating raw detections into confident evidence.
        raw_confidence=sum(evidence[i][0]==label for i in range(a,b))/max(1,b-a)
        if label!='context' and (b-a<3 or raw_confidence<.80 or bound(b)-bound(a)<(2.25 if label=='facecam+context' else 1.65)):
            labels[a:b]=['context']*(b-a)
    # Distinct safe speaker crops on opposite sides of a hard edit need
    # their own shot. This avoids a fake pan between disconnected scenes.
    ranges=[]
    for a,b,mode in _runs(labels):
        split=[a]
        if mode=='speaker':
            for i in range(a+1,b):
                if evidence[i-1][0]==evidence[i][0]=='speaker' and abs(evidence[i][1][0]-evidence[i-1][1][0])>crop_width*.28 and any(abs(c-(times[i-1]+times[i])/2)<=max(.24,step*.8) for c in cuts):
                    split.append(i)
        split.append(b)
        ranges.extend((l,r,mode) for l,r in zip(split,split[1:]))
    result=[]
    for a,b,mode in ranges:
        # Single reconciliation pass gives adjacent intervals the same exact
        # boundary. Quantize to 30 fps to keep output transitions continuous.
        left=result[-1].end if result else 0.
        right=length if b==len(times) else max(left,min(length,round(bound(b)*30)/30))
        if right-left<=.005:continue
        rows=[(times[i],*evidence[i]) for i in range(a,b)]
        shot=None
        if mode=='speaker' and right-left>=1.5:shot=_speaker_shot(rows,left,right,crop_width)
        elif mode=='facecam+context' and right-left>=2.1:shot=_detail_shot(rows,left,right)
        if not shot:shot=Shot(left,right,'context','whole scene; no reliably safe closer crop')
        result.append(shot)
    if not result:return context_plan(length)
    # Context can always absorb a neighboring short/ambiguous shot safely.
    # Do not run an unlimited number of independent decode inputs.
    def collapse(shots):
        out=[]
        for shot in shots:
            if out and shot.mode==out[-1].mode=='context':
                out[-1]=Shot(out[-1].start,shot.end,'context','whole scene; no reliably safe closer crop')
            else:out.append(shot)
        return out
    result=collapse(result)
    while len(result)>max(1,min(8,max_shots)):
        i=min(range(len(result)),key=lambda k:result[k].end-result[k].start)
        j=1 if i==0 else len(result)-2 if i==len(result)-1 else min((i-1,i+1),key=lambda k:result[k].end-result[k].start)
        a,b=sorted((i,j));result[a:b+1]=[Shot(result[a].start,result[b].end,'context','whole scene; transition limit')]
        result=collapse(result)
    if result[-1].end<length:result.append(Shot(result[-1].end,length,'context','whole scene'))
    return ScenePlan(tuple(result))


@functools.lru_cache(maxsize=8)
def _probe_video(path,size,mtime_ns):
    import json,subprocess
    data=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','V:0','-show_streams','-of','json',path],timeout=20))
    return data['streams'][0]

def _video_stream(source):
    from pathlib import Path
    path=Path(source).resolve();stat=path.stat()
    return _probe_video(str(path),stat.st_size,stat.st_mtime_ns)

def high_frame_rate(source):
    """Only move the frame-rate conversion ahead of scaling for a confirmed
    high-rate stream. Unknown/variable/check-failed rates stay unchanged."""
    import subprocess
    from fractions import Fraction
    try:
        stream=_video_stream(source)
        avg=float(Fraction(stream.get('avg_frame_rate','0/1')))
        nominal=float(Fraction(stream.get('r_frame_rate','0/1')))
        return math.isfinite(avg) and avg>=40 and abs(avg-nominal)<.5
    except (OSError,ValueError,TypeError,ZeroDivisionError,KeyError,IndexError,subprocess.SubprocessError):
        return False

def _source_dimensions(source):
    video=_video_stream(source)
    w,h=int(video['width']),int(video['height'])
    rotation=next((x['rotation'] for x in video.get('side_data_list',[]) if 'rotation' in x),video.get('tags',{}).get('rotate',0))
    if round(float(rotation))%180==90:w,h=h,w
    return w,h,video.get('sample_aspect_ratio','1:1')

def _sample_scene(source,start,length,w,h,detector,checkpoint=None,grayscale=False):
    """One low-resolution sequential decode, including real FFmpeg scene
    cut timestamps, instead of repeatedly seeking through a long GOP."""
    import pathlib,re,subprocess,tempfile,time
    import numpy as np
    fps=min(3.,max(1.,180/length))
    sw=320;sh=max(48,round(sw*h/w/2)*2)
    if sh>480:return [],[]
    stride=sw*sh*(1 if grayscale else 3)
    with tempfile.TemporaryDirectory(prefix='slop-visual-') as temp:
        root=pathlib.Path(temp);raw=root/'samples.rgb';marks=root/'cuts.txt'
        graph=(f'[0:V:0]scale={sw}:{sh}:flags=fast_bilinear,setpts=PTS-STARTPTS,split[look][cut];'
               f"[look]fps={fps:.6f},format={'gray' if grayscale else 'rgb24'}[samples];"
               "[cut]select='gt(scene,0.25)',metadata=mode=print:key=lavfi.scene_score:file=cuts.txt[marks]")
        args=['ffmpeg','-nostdin','-v','error','-y','-ss',f'{start:.6f}','-t',f'{length:.6f}','-threads','2','-i',str(pathlib.Path(source).resolve()),
              '-filter_complex_threads','2','-filter_complex',graph,'-map','[samples]','-an','-c:v','rawvideo','-threads:v','1','-f','rawvideo','samples.rgb',
              '-map','[marks]','-an','-fps_mode','vfr','-f','null','-']
        process=subprocess.Popen(args,cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        deadline=time.monotonic()+max(30.,length*5)
        try:
            while process.poll() is None:
                if checkpoint:checkpoint()
                if time.monotonic()>deadline:return [],[]
                if raw.exists() and raw.stat().st_size>stride*max(12,math.ceil(length*fps)+3):return [],[]
                time.sleep(.1)
            if process.returncode or not raw.exists() or raw.stat().st_size%stride:return [],[]
        finally:
            if process.poll() is None:
                process.terminate()
                try:process.wait(timeout=4)
                except subprocess.TimeoutExpired:process.kill();process.wait()
        found=[]
        with raw.open('rb') as stream:
            i=0
            while data:=stream.read(stride):
                if checkpoint:checkpoint()
                if len(data)!=stride:return [],[]
                t=i/fps;i+=1
                if t>=length:break
                frame=np.frombuffer(data,dtype=np.uint8).reshape((sh,sw) if grayscale else (sh,sw,3))
                faces=tuple(detector(frame))
                found.append(Observation(t,faces))
        cuts=[float(x) for x in re.findall(r'pts_time:([-+0-9.]+)',marks.read_text(encoding='utf-8',errors='replace'))] if marks.exists() else []
        return found,cuts

def inspect_adaptive(source,start,length,checkpoint=None,caption_margin=430):
    try:
        import cv2
        import numpy
    except ImportError:return context_plan(length,'optional face detector unavailable; whole scene')
    import subprocess
    try:
        w,h,sar=_source_dimensions(source)
        if w/h<=9/16+.025:return context_plan(length,'preserve portrait source',True)
        if sar not in ('1:1','0:1','N/A',None):return context_plan(length,'non-square source pixels; whole scene')
        cascade=_detector()
        if cascade.empty():return context_plan(length,'optional face model unavailable; whole scene')
        def detect(frame):
            gray=cv2.equalizeHist(frame)
            fw,fh=gray.shape[1],gray.shape[0]
            return (Face(x/fw,y/fh,(x+bw)/fw,(y+bh)/fh) for x,y,bw,bh in cascade.detectMultiScale(gray,scaleFactor=1.13,minNeighbors=5,minSize=(20,20)))
        obs,cuts=_sample_scene(source,start,length,w,h,detect,checkpoint,grayscale=True)
        return adaptive_plan(w,h,length,obs,cuts,caption_margin,max_shots=8 if length>=50 else 6)
    except (ValueError,AttributeError,OSError,cv2.error,KeyError,IndexError,subprocess.SubprocessError):
        return context_plan(length,'visual sampling unavailable; whole scene')
