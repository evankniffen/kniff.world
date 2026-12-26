"""Conservative face-aware vertical framing, using local OpenCV if installed."""
from __future__ import annotations
import math, statistics

def choose(w,h,frames):
    """frames: per-sample face boxes (normalized x-left, x-right, area).
    Only crop where the same spatial region safely contains visible faces. A two-person wide
    shot, absent faces, or unstable detections deliberately retains the full shot with blur.
    """
    if w<=0 or h<=0:return None,'full-frame fallback: source dimensions unknown'
    if w/h<=9/16+.025:return None,'preserve portrait source'
    visible=[sorted(boxes,key=lambda b:b[2],reverse=True) for boxes in frames if boxes]
    if len(frames)<3 or len(visible)<max(3,math.ceil(.60*len(frames))):
        return None,'full-frame fallback: insufficient face evidence'
    width=(h*9/16)/w
    # Preserve all comparably sized visible faces, not a guessed active speaker.
    lefts=[];rights=[];centers=[]
    for boxes in visible:
        biggest=boxes[0][2]
        use=[b for b in boxes if b[2]>=biggest*.32]
        left=min(b[0] for b in use);right=max(b[1] for b in use)
        lefts.append(left);rights.append(right);centers.append((left+right)/2)
    lo=max(0.,min(lefts)-width*.10);hi=min(1.,max(rights)+width*.10)
    if hi-lo>width or max(centers)-min(centers)>width*.55:
        return None,'full-frame fallback: multiple or moving subjects'
    min_center=max(width/2,hi-width/2);max_center=min(1-width/2,lo+width/2)
    if min_center>max_center:return None,'full-frame fallback: faces would be cropped'
    center=max(min_center,min(max_center,statistics.median(centers)))
    return round(center,5),'stable face-aware crop'

def inspect(source,start,length,checkpoint=None):
    try:import cv2
    except ImportError:return None,'full-frame fallback: optional face detector unavailable'
    cap=None
    try:
        cap=cv2.VideoCapture(str(source))
        w=cap.get(cv2.CAP_PROP_FRAME_WIDTH);h=cap.get(cv2.CAP_PROP_FRAME_HEIGHT)
        if not cap.isOpened() or not w or not h:return None,'full-frame fallback: video could not be sampled'
        if w/h<=9/16+.025:return None,'preserve portrait source'
        detector=cv2.CascadeClassifier(cv2.data.haarcascades+'haarcascade_frontalface_default.xml')
        if detector.empty():return None,'full-frame fallback: face model not installed'
        n=max(4,min(18,math.ceil(length/2)))
        frames=[]
        for i in range(n):
            if checkpoint:checkpoint()
            cap.set(cv2.CAP_PROP_POS_MSEC,(start+length*(i+.5)/n)*1000)
            ok,frame=cap.read()
            if not ok:frames.append([]);continue
            height,width=frame.shape[:2];scale=min(1.,640/width)
            if scale<1:frame=cv2.resize(frame,(max(1,int(width*scale)),max(1,int(height*scale))))
            gray=cv2.equalizeHist(cv2.cvtColor(frame,cv2.COLOR_BGR2GRAY))
            found=detector.detectMultiScale(gray,scaleFactor=1.12,minNeighbors=5,minSize=(26,26))
            fw=gray.shape[1];fh=gray.shape[0]
            frames.append([(float(x/fw),float((x+bw)/fw),float(bw*bh/(fw*fh))) for x,y,bw,bh in found])
        return choose(w,h,frames)
    except (ValueError,RuntimeError,AttributeError,OSError,cv2.error):
        return None,'full-frame fallback: face sampling unavailable'
    finally:
        if cap is not None:cap.release()
