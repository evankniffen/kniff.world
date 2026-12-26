"""Build a single self-contained Windows .cmd and its Worker download module."""
import base64, hashlib, json, pathlib, textwrap, zlib
root=pathlib.Path(__file__).resolve().parent
files=("agent.py","url_import.py","review_copy.py","source_cache.py","transcript_store.py","start_renderer.cmd","launch_renderer.py","slop.py","clipper.py","highlights.py","comedy.py","framing.py","publishing.py")
items={}
for name in files:
    blob=(root/'runner'/name).read_bytes()
    items[name]={'data':base64.b64encode(blob).decode(),'sha256':hashlib.sha256(blob).hexdigest()}
updater=(root/'runner'/'update_windows.py').read_text(encoding='utf-8')+'\nif __name__=="__main__":\n    sys.exit(main('+repr(items)+'))\n'
data=base64.b64encode(zlib.compress(updater.encode(),9)).decode()
header="""@echo off
setlocal
title SLOP Renderer Update
where py >nul 2>&1 || (echo Python is required by the existing renderer. Install Python from python.org. & pause & exit /b 1)
py -3 -c "import sys,pathlib,base64,zlib; t=pathlib.Path(sys.argv[1]).read_text(encoding='ascii'); d=t.split('::SLOP_DATA_BEGIN'+'\\n',1)[1]; exec(compile(zlib.decompress(base64.b64decode(''.join(x[2:] for x in d.splitlines() if x.startswith('::')))),'<SLOP installer>','exec'))" "%~f0"
if errorlevel 1 (echo Update or renderer stopped. & pause & exit /b 1)
exit /b 0
::SLOP_DATA_BEGIN
"""
cmd=(header+'\n'.join('::'+l for l in textwrap.wrap(data,100))+'\n').replace('\n','\r\n')
(root/'renderer-updater.mjs').write_text('export const windowsUpdater='+json.dumps(cmd)+';\n',encoding='utf-8')
