import tempfile,pathlib,subprocess,sys
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import review_copy
with tempfile.TemporaryDirectory() as d:
 root=pathlib.Path(d);src=root/'original.mp4'
 subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','testsrc2=s=1080x1920:r=24:d=6','-c:v','libx264','-crf','10','-threads','2',str(src)],check=True)
 before=src.stat().st_size
 assert before>1024*1024
 output,rendition=review_copy.make(src,root,1024*1024)
 assert output!=src and src.stat().st_size==before
 assert output.stat().st_size<=1024*1024 and 'compact copy' in rendition
 v,d,_=review_copy.probe(output);assert abs(d-6)<.3 and v['height']==1280
 print('REVIEW COPY PASS: bounded review file, retained original, verified duration and resolution')
