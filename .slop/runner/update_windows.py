"""Bundled local renderer patch installer; no network downloads or credential access."""
import base64, contextlib, hashlib, os, pathlib, shutil, subprocess, sys, tempfile, time

FILES = ("agent.py", "url_import.py", "review_copy.py", "source_cache.py","transcript_store.py", "start_renderer.cmd", "launch_renderer.py", "slop.py", "clipper.py", "highlights.py", "comedy.py", "story_arc.py", "adaptive_story.py", "sketches.py", "segment_context.py", "framing.py", "publishing.py")
RELEASE = 22

class RendererBusy(RuntimeError):pass

def valid_root(path):
    try:
        path=path.resolve(strict=True)
        return path.is_dir() and all((path/n).is_file() for n in ("agent.py","start_renderer.cmd","slop.py"))
    except OSError:
        return False

def locate():
    home=pathlib.Path.home()
    downloaded=pathlib.Path(sys.argv[1]).resolve().parent if len(sys.argv)>1 else pathlib.Path.cwd()
    candidates=[
        downloaded, downloaded/'.slop'/'runner',
        home/'Downloads'/'kniff.world-master'/'kniff.world-master'/'.slop'/'runner',
        home/'Downloads'/'kniff.world-master'/'.slop'/'runner',
        home/'Desktop'/'kniff.world-master'/'.slop'/'runner',
    ]
    for path in candidates:
        if valid_root(path):return path.resolve()
    # Only ask when the documented installation folders aren't present.
    try:
        import tkinter as tk
        from tkinter import filedialog
        window=tk.Tk();window.withdraw()
        selected=filedialog.askdirectory(title="Select the existing SLOP runner folder containing agent.py")
        window.destroy()
        if selected and valid_root(pathlib.Path(selected)):return pathlib.Path(selected).resolve()
    except Exception:pass
    raise RuntimeError("Existing renderer not found. Move this updater into the existing .slop\\runner folder and double-click it.")

@contextlib.contextmanager
def lock(root):
    exports=root/'exports';exports.mkdir(exist_ok=True)
    file=exports/'.renderer.lock'
    with file.open('a+b') as f:
        f.seek(0,2)
        if f.tell()==0:f.write(b'0');f.flush()
        f.seek(0)
        try:
            if os.name=='nt':
                import msvcrt
                msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)
            else:
                import fcntl
                fcntl.flock(f.fileno(),fcntl.LOCK_EX|fcntl.LOCK_NB)
        except OSError as e:raise RendererBusy("Renderer is currently running.") from e
        try:yield
        finally:
            f.seek(0)
            if os.name=='nt':msvcrt.locking(f.fileno(),msvcrt.LK_UNLCK,1)
            else:fcntl.flock(f.fileno(),fcntl.LOCK_UN)

def apply(root,payload):
    root=root.resolve()
    if not valid_root(root) or set(payload)!=set(FILES):raise RuntimeError("Invalid renderer patch or installation.")
    decoded={}
    for filename,item in payload.items():
        target=root/filename
        if target.is_symlink() or (target.exists() and not target.is_file()):raise RuntimeError("Unexpected file type; update stopped.")
        content=base64.b64decode(item['data'],validate=True)
        if hashlib.sha256(content).hexdigest()!=item['sha256']:raise RuntimeError("Package integrity check failed.")
        if filename.endswith('.py'):compile(content,filename,'exec')
        decoded[filename]=content
    if all((root/n).is_file() and (root/n).read_bytes()==v for n,v in decoded.items()):
        return False
    # Stage and validate all files before replacing any; keep a dated backup and
    # roll back if a replacement fails. Existing exports, inbox, venv, models
    # and opt-in flags are never modified.
    backup=root/('.slop-update-backup-'+str(time.time_ns()))
    backup.mkdir()
    originals={}
    with tempfile.TemporaryDirectory(prefix='.slop-stage-',dir=root) as stage:
        stage=pathlib.Path(stage)
        for name,content in decoded.items():
            target=root/name
            originals[name]=target.exists()
            if target.exists():shutil.copy2(target,backup/name)
            (stage/name).write_bytes(content)
        done=[]
        try:
            for name in FILES:
                os.replace(stage/name,root/name);done.append(name)
        except OSError:
            for name in reversed(done):
                if originals[name]:shutil.copy2(backup/name,root/name)
                else:(root/name).unlink()
            raise
    return True

def main(payload):
    print("SLOP renderer update - release", RELEASE)
    try:
        root=locate()
        print("Existing renderer:",root)
        while True:
            try:
                with lock(root):
                    changed=apply(root,payload)
                break
            except RendererBusy:
                print("Close the existing renderer window, then press Enter here to retry.")
                input()
        print("Update complete." if changed else "Renderer already updated.")
        print("Starting renderer. Enter your existing renderer key when prompted.")
        # No password, API key or untrusted path is interpolated into a shell.
        return subprocess.call([os.environ.get('COMSPEC','cmd.exe'),'/d','/c','start_renderer.cmd'],cwd=root)
    except Exception as e:
        print("Update stopped:",str(e))
        return 1
