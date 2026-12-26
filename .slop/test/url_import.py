"""No external media retrieval during tests: fixtures/mocks only."""
import pathlib,sys,unittest,tempfile,types,subprocess
from unittest.mock import patch
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import url_import,publishing
VALID='https://www.youtube.com/watch?v=aBcDEf123_4'
class Tests(unittest.TestCase):
 def test_canonical_only(self):
  self.assertEqual(url_import.validate_url(VALID),VALID)
  for s in ('https://youtu.be/aBcDEf123_4','https://www.youtube.com/watch?v=aBcDEf123_4&list=other','https://www.youtube.com.evil/watch?v=aBcDEf123_4','file:///C:/'):
   with self.assertRaises(ValueError):url_import.validate_url(s)
 def test_metadata_gate(self):
  base={'duration':35,'availability':'public'}
  self.assertIsNone(url_import.allowed_metadata(base))
  for more in ({'is_live':True},{'duration':10801},{'duration':float('nan')},{'duration':'unknown'},{'duration':-1},{'availability':'private'},{'categories':['Music']},{'track':'track'},{'live_status':'is_upcoming'}):
   self.assertTrue(url_import.allowed_metadata({**base,**more}))
 def test_downloader_interface_using_original_fixture(self):
  class Mock:
   def __init__(self,opts):self.opts=opts
   def __enter__(self):return self
   def __exit__(self,*args):pass
   def extract_info(self,url,download):
    self_test=self.opts['match_filter']({'duration':20,'availability':'public'},incomplete=False)
    assert self_test is None and download and url==VALID and self.opts['noplaylist']
    assert self.opts['js_runtimes']=={'deno':{'path':'/local/deno'}} and self.opts['remote_components']==set()
    assert not any(k in self.opts for k in ('cookiefile','cookiesfrombrowser','username','password'))
    pathlib.Path(self.opts['outtmpl'].replace('%(ext)s','mp4')).write_bytes(b'123456789012')
    pathlib.Path(self.opts['outtmpl'].replace('%(ext)s','f137.mp4')).write_bytes(b'temporary rendition')
    return {'title':'Own recording','duration':20,'availability':'public'}
  with tempfile.TemporaryDirectory() as d,patch.dict(sys.modules,{'yt_dlp':types.SimpleNamespace(YoutubeDL=Mock),'yt_dlp.utils':types.SimpleNamespace(DownloadError=RuntimeError)}),patch.object(url_import,'supported_runtime',return_value=('deno','/local/deno')):
   url_import.cli(VALID,d)
   self.assertTrue(pathlib.Path(d,'source_info.json').exists())
 def test_runtime_checks_real_versions_and_fallback(self):
  def version(args,**kwargs):
   return types.SimpleNamespace(returncode=0,stdout='deno 2.0.1' if args[0].endswith('deno') else 'v22.1.0')
  with patch.object(url_import.shutil,'which',side_effect=lambda name,**kw:'/local/'+name),patch.object(url_import.subprocess,'run',side_effect=version):
   self.assertEqual(url_import.supported_runtime({'PATH':'/local'}),('node','/local/node'))
  with patch.object(url_import.shutil,'which',return_value='/local/deno'),patch.object(url_import.subprocess,'run',return_value=types.SimpleNamespace(returncode=1,stdout='broken')):
   self.assertIsNone(url_import.supported_runtime())
 def test_filter_reason_is_specific_and_restriction_is_not_retried(self):
  class Rejected:
   def __init__(self,opts):self.opts=opts
   def __enter__(self):return self
   def __exit__(self,*args):pass
   def extract_info(self,url,download):
    self.opts['match_filter']({'duration':20,'availability':'private'},incomplete=False)
    return None
  with tempfile.TemporaryDirectory() as d,patch.dict(sys.modules,{'yt_dlp':types.SimpleNamespace(YoutubeDL=Rejected)}),patch.object(url_import,'supported_runtime',return_value=('deno','/local/deno')):
   with self.assertRaisesRegex(url_import.SourceError,'Private, restricted'):
    url_import.cli(VALID,d)
  class Denied(Rejected):
   def extract_info(self,url,download):
    raise RuntimeError('403 bot sign in; secret local path /tmp/private')
  with tempfile.TemporaryDirectory() as d,patch.dict(sys.modules,{'yt_dlp':types.SimpleNamespace(YoutubeDL=Denied)}),patch.object(url_import,'supported_runtime',return_value=('deno','/local/deno')):
   with self.assertRaisesRegex(url_import.SourceError,'provider rejected access') as e:
    url_import.cli(VALID,d)
   self.assertNotIn('/tmp/private',str(e.exception))
 def test_real_ffprobe_rejects_invalid_media(self):
  if not url_import.shutil.which('ffmpeg') or not url_import.shutil.which('ffprobe'):self.skipTest('FFmpeg not installed')
  with tempfile.TemporaryDirectory() as d:
   p=pathlib.Path(d,'fixture.mp4')
   subprocess.run(['ffmpeg','-v','error','-y','-f','lavfi','-i','testsrc2=size=160x90:rate=12:duration=1','-c:v','libx264','-threads','1','-pix_fmt','yuv420p',str(p)],check=True)
   url_import.verify_source(p)
   p.write_bytes(b'this is not media')
   with self.assertRaisesRegex(url_import.SourceError,'unreadable'):
    url_import.verify_source(p)
 def test_copy(self):
  c=publishing.copy_for('Practice','Practice speaking and recording your presentation. Recording improves confidence.','', 'Ad: approved.')
  self.assertIn('#recording',c['hashtags'])
  self.assertIn('Practice speaking',c['description'])
  self.assertIn('Ad: approved.',c['post_caption'])
  self.assertEqual(publishing.copy_for('Silent footage','')['hashtags'],'#Shorts')
if __name__=='__main__':unittest.main()
