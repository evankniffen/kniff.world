"""No external media retrieval during tests: fixtures/mocks only."""
import pathlib,sys,unittest,tempfile,types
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
  for more in ({'is_live':True},{'duration':10801},{'availability':'private'},{'categories':['Music']},{'track':'track'},{'live_status':'is_upcoming'}):
   self.assertTrue(url_import.allowed_metadata({**base,**more}))
 def test_downloader_interface_using_original_fixture(self):
  class Mock:
   def __init__(self,opts):self.opts=opts
   def __enter__(self):return self
   def __exit__(self,*args):pass
   def extract_info(self,url,download):
    self_test=self.opts['match_filter']({'duration':20,'availability':'public'},incomplete=False)
    assert self_test is None and download and url==VALID and self.opts['noplaylist']
    pathlib.Path(self.opts['outtmpl'].replace('%(ext)s','mp4')).write_bytes(b'123456789012')
    pathlib.Path(self.opts['outtmpl'].replace('%(ext)s','f137.mp4')).write_bytes(b'temporary rendition')
    return {'title':'Own recording','duration':20,'availability':'public'}
  with tempfile.TemporaryDirectory() as d,patch.dict(sys.modules,{'yt_dlp':types.SimpleNamespace(YoutubeDL=Mock),'yt_dlp.utils':types.SimpleNamespace(DownloadError=RuntimeError)}),patch.object(url_import.shutil,'which',return_value='deno'):
   url_import.cli(VALID,d)
   self.assertTrue(pathlib.Path(d,'source_info.json').exists())
 def test_copy(self):
  c=publishing.copy_for('Practice','Practice speaking and recording your presentation. Recording improves confidence.','', 'Ad: approved.')
  self.assertIn('#recording',c['hashtags'])
  self.assertIn('Practice speaking',c['description'])
  self.assertIn('Ad: approved.',c['post_caption'])
  self.assertEqual(publishing.copy_for('Silent footage','')['hashtags'],'#Shorts')
if __name__=='__main__':unittest.main()
