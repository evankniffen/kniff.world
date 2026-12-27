"""Exact local master restoration and real thumbnail generation, with no recut."""
import pathlib,sys,tempfile,subprocess,hashlib,json,base64
from unittest.mock import patch
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import agent
class API:
    def __init__(self,job,quota):
        self.job=job;self.quota=quota;self.uploaded=[];self.finish=None
    def request(self,path,method='GET',data=None,**kwargs):
        if path=='next':return {'job':self.job,'claim':'f'*64,'review_ready':[],'storage':{'available':self.quota,'fileLimit':16*1024**2,'assetSlots':10}}
        if path=='finish':self.finish=data;return {'ok':True}
        raise AssertionError('Unexpected endpoint '+path)
    def upload(self,path,*args,**kwargs):
        self.uploaded.append((path.name,kwargs['logical_name'],path.read_bytes()))
        return 'd'*64
with tempfile.TemporaryDirectory() as d:
    root=pathlib.Path(d);jid='a'*36;ident='b'*20;folder=root/jid/ident;folder.mkdir(parents=True)
    files=[];metadata=[]
    for i in range(3):
        p=folder/f'clip-{i+1:02}.mp4'
        subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i',f'color=c={["red","blue","green"][i]}:s=360x640:d=2:r=15','-c:v','libx264','-threads','1','-y',str(p)],check=True)
        data=p.read_bytes();files.append({'name':p.name,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
        metadata.append({'title':f'Clip {i}', 'file':p.name,'duration':2,'asset_id':'','rendition':''})
    manifest={'id':ident,'job':{'format':'clip'},'files':files,'video_outputs':metadata}
    mf=folder/'render_manifest.json';mf.write_text(json.dumps(manifest))
    fingerprint=hashlib.sha256(mf.read_bytes()).hexdigest()
    job={'id':jid,'format':'clip','title':'Original fixture','rights':'Owned fixture','monetization':'none','review_retry':True,'review_file':files[1]['name'],'restore_archived':True,'export_mode':'Local only','export_folder':jid+'/'+ident,'export_fingerprint':fingerprint,'local_count':3,'media':metadata}
    with patch.object(agent,'do_render',side_effect=AssertionError('Target restoration recut source')),patch('url_import.retrieve',side_effect=AssertionError('Target restoration downloaded source')):
        api=API(job,10*1024**2)
        assert agent.process(api,root)
        assert api.finish['status']=='Local ready'
        assert api.finish['media'][1]['asset_id']=='d'*64 and all(not x['asset_id'] for i,x in enumerate(api.finish['media']) if i!=1)
        assert len(api.uploaded)==1 and api.uploaded[0][1]==files[1]['name']
        assert hashlib.sha256(api.uploaded[0][2]).hexdigest()==files[1]['sha256']
        assert len(api.finish['thumbnails'])==1 and api.finish['thumbnails'][0]['index']==1
        thumb=base64.b64decode(api.finish['thumbnails'][0]['jpeg'],validate=True)
        assert 20<len(thumb)<=3150 and thumb[:3]==b'\xff\xd8\xff' and thumb[-2:]==b'\xff\xd9'
        preview=root/'thumb.jpg';preview.write_bytes(thumb)
        subprocess.run(['ffmpeg','-v','error','-i',str(preview),'-f','null','-'],check=True)
        assert hashlib.sha256((folder/files[1]['name']).read_bytes()).hexdigest()==files[1]['sha256']
        # Insufficient storage is safe: the local master remains unchanged.
        api=API(job,0)
        assert agent.process(api,root) and not api.uploaded and api.finish['status']=='Local ready'
        assert all(not m['asset_id'] for m in api.finish['media'])
print('DRAFT PREVIEW PASS: real authenticated JPEG payload; exact selected master restored; no URL import or recut; quota retains all originals.')
