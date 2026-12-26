"""Real fact-based product promo from an authorized original image, no external services."""
import urllib.request as u,urllib.parse as p,tempfile,json,os,subprocess,pathlib,io
from PIL import Image,ImageDraw
class NoRedirect(u.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None
op=u.build_opener(NoRedirect());base='http://localhost:8765'
req=u.Request(base+'/slop/access',method='POST',headers={'Origin':base},data=p.urlencode({'code':'local-test-code','key':'a'*64}).encode())
try:op.open(req)
except u.HTTPError as e:assert e.code==303;cookie=e.headers['Set-Cookie'].split(';')[0]
def api(path,method='GET',data=None):
 payload=data if isinstance(data,bytes) else json.dumps(data).encode() if data is not None else None
 req=u.Request(base+'/slop/api/'+path,method=method,headers={'Origin':base,'Cookie':cookie,'Content-Type':'application/octet-stream' if isinstance(data,bytes) else 'application/json'},data=payload)
 return json.loads(op.open(req).read())
key=api('renderer','POST',{})['key']
img=Image.new('RGB',(600,400),(223,90,42));draw=ImageDraw.Draw(img);draw.rounded_rectangle((100,110,500,290),radius=24,fill=(37,65,55));draw.rectangle((290,120,310,280),fill=(223,90,42))
b=io.BytesIO();img.save(b,format='PNG');payload=b.getvalue()
asset=api('assets','POST',{'name':'original-product.png','mime':'image/png','size':len(payload),'rights':'Original synthetic product illustration for fixture','authorized':True})
api('assets/'+asset['id']+'/chunk/0','PUT',payload);api('assets/'+asset['id']+'/finish','POST')
product=api('records/product','POST',{'name':'Example organizer','brand':'Fixture brand','photo_id':asset['id'],'facts':'Two compartments.\nRectangular design.','evidence':'Original test design','rights':'Original synthetic drawing and specifications','status':'Ready','price_cents':2000})
offer=api('records/affiliate','POST',{'name':'Fixture official offer','product_id':product['id'],'program':'Fixture program','approval_ref':'Authorized test account','status':'Approved','destination':'Affiliate link','affiliate_url':'https://example.com/product?ref=fixture','commission_type':'Fixed','fixed_cents':300})
r=api('commerce/promo','POST',{'affiliate_id':offer['id'],'request_id':'a1234567-1234-1234-1234-123456789abc','authorized':True,'facts_reviewed':True,'format':'promo','angle':'Feature overview','export_mode':'Local only'})
with tempfile.TemporaryDirectory() as tmp:
 root=pathlib.Path(tmp)
 subprocess.run(['python',str(pathlib.Path(__file__).resolve().parents[1]/'runner'/'agent.py'),'--url',base+'/slop','--local-test','--once','--inbox',str(root/'inbox'),'--exports',str(root/'exports')],env={**os.environ,'SLOP_AGENT_KEY':key},check=True)
 result=api('records/job/'+r['item']['id'])
 assert result['status']=='Local ready',result
 folder=root/'exports'/result['export_folder'];assert (folder/'promo.mp4').is_file()
 meta=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','json',folder/'promo.mp4']));assert meta['streams'][0]=={'width':1080,'height':1920}
 first=Image.open(folder/'slide-01.jpg').convert('RGB');red=first.getpixel((120,350));assert red[0]>150 and red[0]>red[1]*1.5,red
 package=json.loads((folder/'commerce_package.json').read_text());assert package['affiliate_id']==offer['id'] and package['affiliate_url']=='https://example.com/product?ref=fixture';assert 'commission' in package['disclosure'];assert package['status']=='review_required'
 assert api('workspace')['commerce']['actual']['net']==0
 print('COMMERCE E2E PASS: approved product image + facts → real vertical MP4 → disclosure + original affiliate link package; no fabricated revenue.')
