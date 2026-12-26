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
