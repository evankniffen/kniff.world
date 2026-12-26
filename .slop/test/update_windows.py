import ast,base64,hashlib,json,pathlib,sys,tempfile,zlib
root=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'runner'))
import update_windows
script=(root/'renderer-updater.mjs').read_text()
cmd=json.loads(script.removeprefix('export const windowsUpdater=').strip().removesuffix(';'))
data=''.join(line[2:] for line in cmd.replace('\r\n','\n').split('::SLOP_DATA_BEGIN\n',1)[1].splitlines())
bundle=zlib.decompress(base64.b64decode(data)).decode()
tree=ast.parse(bundle)
payload=ast.literal_eval(tree.body[-1].body[0].value.args[0].args[0])
assert set(payload)==set(update_windows.FILES)
for name,item in payload.items():
    data=base64.b64decode(item['data'])
    assert data==(root/'runner'/name).read_bytes()
    assert hashlib.sha256(data).hexdigest()==item['sha256']
with tempfile.TemporaryDirectory() as d:
    r=pathlib.Path(d)
    (r/'agent.py').write_text('print("old")')
    (r/'slop.py').write_text('print("existing")')
    (r/'start_renderer.cmd').write_text('existing launcher')
    (r/'models').mkdir();(r/'models'/'model.bin').write_bytes(b'model')
    (r/'inbox').mkdir();(r/'inbox'/'footage.mp4').write_bytes(b'original')
    (r/'exports').mkdir();(r/'exports'/'output.mp4').write_bytes(b'export')
    with update_windows.lock(r):
        assert update_windows.apply(r,payload)
        try:
            with update_windows.lock(r):raise AssertionError("Second updater acquired active lock")
        except update_windows.RendererBusy:pass
    assert not update_windows.apply(r,payload)
    for name,item in payload.items():assert (r/name).read_bytes()==base64.b64decode(item['data'])
    assert next(r.glob('.slop-update-backup-*')).joinpath('start_renderer.cmd').read_text()=='existing launcher'
    assert (r/'models'/'model.bin').read_bytes()==b'model'
    assert (r/'inbox'/'footage.mp4').read_bytes()==b'original'
    assert (r/'exports'/'output.mp4').read_bytes()==b'export'
    assert next(r.glob('.slop-update-backup-*')).joinpath('agent.py').read_text()=='print("old")'
    invalid={**payload,'agent.py':{**payload['agent.py'],'sha256':'0'*64}}
    try:update_windows.apply(r,invalid);raise AssertionError("Corrupt patch accepted")
    except RuntimeError:pass
print('UPDATER PASS: embedded files and hashes, backup, lock, idempotent update, preserved source/model/exports, corrupt package rejected.')
