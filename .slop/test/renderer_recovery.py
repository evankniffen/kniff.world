import pathlib,sys,tempfile,time
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
from slop import do_render,digest
from clipper import windows
with tempfile.TemporaryDirectory() as d:
 p=pathlib.Path(d);base=p/'inputs';base.mkdir();out=p/'out';out.mkdir()
 j={'title':'Recovery fixture','format':'carousel','rights':{'basis':'owned','commercial_use':True,'evidence':'Original test'},'monetization':'none','slides':[{'heading':'One','body':'Test'},{'heading':'Two','body':'Test'}]}
 ident=digest(j,base);partial=out/ident;partial.mkdir();(partial/'partial.txt').write_text('Preserve this')
 updates=[];result=do_render(j,base,out,checkpoint=lambda s,n:updates.append((s,n)),recover=True)
 assert result==ident and (out/ident/'render_manifest.json').exists()
 assert any((x/'partial.txt').exists() for x in out.glob(ident+'.interrupted-*'))
 assert do_render(j,base,out,recover=True)==ident
 assert updates and updates[0][1]==2
 cues=[(i*1.5,i*1.5+1.2,'This is a different example '+str(i)) for i in range(10000)]
 start=time.perf_counter();clips=windows(15000,35,20,cues,'Highlights');elapsed=time.perf_counter()-start
 assert len(clips)==20 and all(a[0]+a[1]<=b[0]+.001 for a,b in zip(clips,clips[1:]))
 print(f'RECOVERY PASS: partial output preserved and verified export reused. 10,000-cue highlight selection: {elapsed:.3f}s (local CPU).')
