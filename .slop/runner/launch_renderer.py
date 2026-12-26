"""Start the existing renderer from Explorer, even with an outdated Windows PATH."""
import os
import pathlib
import re
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent


def registry_paths():
    if os.name != "nt":
        return []
    import winreg
    values = []
    for hive, key in (
        (winreg.HKEY_LOCAL_MACHINE, r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment"),
        (winreg.HKEY_CURRENT_USER, "Environment"),
    ):
        try:
            with winreg.OpenKey(hive, key) as entry:
                value, _ = winreg.QueryValueEx(entry, "Path")
                if isinstance(value, str):
                    values.append(value)
        except OSError:
            pass
    return values


def path_entries(env, extra=()):
    """Refresh this process only, with explicit known package locations."""
    lookup = {k.upper(): v for k, v in env.items()}
    def expand(value):
        return re.sub(r"%([^%]+)%", lambda m: lookup.get(m[1].upper(), m[0]), value)
    candidates = []
    for value in [lookup.get("PATH", ""), *extra]:
        candidates.extend(expand(value).split(os.pathsep))
    for key, paths in (
        ("LOCALAPPDATA", ("Microsoft/WinGet/Links", "Microsoft/WindowsApps")),
        ("USERPROFILE", (".deno/bin", "scoop/shims", "scoop/apps/ffmpeg/current/bin")),
        ("PROGRAMFILES", ("WinGet/Links", "nodejs", "ffmpeg/bin")),
        ("PROGRAMFILES(X86)", ("nodejs", "ffmpeg/bin")),
        ("PROGRAMDATA", ("chocolatey/bin",)),
    ):
        if lookup.get(key):
            candidates.extend(str(pathlib.Path(lookup[key]) / sub) for sub in paths)
    if os.name == "nt":
        candidates.append(str(pathlib.Path(lookup.get("SYSTEMDRIVE", "C:") + "/") / "ffmpeg/bin"))
    # Recent WinGet installs may exist before their PATH entry or link appears.
    for key, base in (("LOCALAPPDATA", "Microsoft/WinGet/Packages"),
                      ("PROGRAMFILES", "WinGet/Packages")):
        if lookup.get(key):
            packages = pathlib.Path(lookup[key]) / base
            for pattern in ("Gyan.FFmpeg*/ffmpeg-*/bin", "Gyan.FFmpeg*/bin"):
                try:
                    candidates.extend(str(p) for p in sorted(packages.glob(pattern), reverse=True))
                except OSError:
                    pass
    seen = set()
    results = []
    for item in candidates:
        path = item.strip().strip('"')
        if not path or not pathlib.Path(path).is_absolute():
            continue
        identity = os.path.normcase(os.path.normpath(path))
        if identity not in seen:
            seen.add(identity)
            results.append(path)
    return results


def refreshed_env(original):
    env = dict(original)
    env["PATH"] = os.pathsep.join(path_entries(env, registry_paths()))
    return env


def executable_in(directory, name):
    p = pathlib.Path(directory) / (name + (".exe" if os.name == "nt" else ""))
    if p.is_file() and (os.name == "nt" or os.access(p, os.X_OK)):
        return str(p)
    return None


def ffmpeg_environment(original):
    env = refreshed_env(original)
    # Both tools must come from the same directory and respond successfully.
    for directory in env["PATH"].split(os.pathsep):
        if not directory:
            continue
        ffmpeg, ffprobe = (executable_in(directory, name) for name in ("ffmpeg", "ffprobe"))
        if not ffmpeg or not ffprobe:
            continue
        candidate = dict(env, PATH=directory + os.pathsep + env["PATH"])
        try:
            for executable, name in ((ffmpeg, "ffmpeg"), (ffprobe, "ffprobe")):
                result = subprocess.run([executable, "-version"], env=candidate, capture_output=True, timeout=10)
                if result.returncode or name.encode() + b" version" not in result.stdout.lower():
                    break
            else:
                return candidate, directory
        except (OSError, subprocess.TimeoutExpired):
            continue
    return None, None


def ask(message):
    try:
        return input(message + " [Y/N] ").strip().lower() in ("y", "yes")
    except (EOFError, KeyboardInterrupt):
        return False


def prepare_ffmpeg(original):
    env, directory = ffmpeg_environment(original)
    if env is not None:
        print("FFmpeg ready:", directory, flush=True)
        return env
    if os.name != "nt":
        raise RuntimeError("FFmpeg and ffprobe were not found.")
    fresh = refreshed_env(original)
    winget = next((p for d in fresh["PATH"].split(os.pathsep) if d
                   if (p := executable_in(d, "winget"))), None)
    if not winget:
        raise RuntimeError("FFmpeg is missing and Windows Package Manager is unavailable. Install Microsoft's App Installer, then rerun this updater.")
    if not ask("FFmpeg was not found. Install the free Gyan.FFmpeg package using Windows Package Manager now?"):
        raise RuntimeError("FFmpeg is required for rendering. No installation was made.")
    print("Installing FFmpeg. Respond to any Windows Package Manager prompts in this window.", flush=True)
    # Use the exact named package from the official repository; leave any
    # agreement or elevation prompts to the user. Do not accept them silently.
    result = subprocess.run([winget, "install", "--id", "Gyan.FFmpeg", "--exact", "--source", "winget"],
                            env=fresh, timeout=900)
    env, directory = ffmpeg_environment(original)
    if env is None:
        raise RuntimeError(f"FFmpeg is still unavailable (WinGet exit {result.returncode}). Check the installation output above.")
    print("FFmpeg ready:", directory, flush=True)
    return env


def main(args=()):
    try:
        env = prepare_ffmpeg(os.environ)
        venv = ROOT / ".venv"
        python = venv / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
        def run(argv, **options):
            return subprocess.run([str(x) for x in argv], cwd=ROOT, env=env, **options)
        def dependency(module):
            return run([python, "-c", "import " + module], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
        if not python.is_file():
            run([sys.executable, "-m", "venv", venv], check=True)
        if not (venv / "slop-captions-ready").is_file():
            run([python, "-m", "pip", "install", "-r", "requirements-captions.txt"], check=True)
            (venv / "slop-captions-ready").touch()
        if not dependency("cv2"):
            print("Installing optional face detector for smart reframing...", flush=True)
            if run([python, "-m", "pip", "install", "-r", "requirements-smart.txt"]).returncode:
                print("Smart reframing detector unavailable. Full-frame fallback remains available.", flush=True)
        if not (ROOT / "models/speech/model.bin").is_file():
            run([python, "setup_model.py"], check=True)
        flags = list(args)
        if (ROOT / ".allow-url-import").is_file():
            ready = dependency("yt_dlp") or run([python, "-m", "pip", "install", "-r", "requirements-url.txt"]).returncode == 0
            runtime = shutil.which("deno", path=env["PATH"]) or shutil.which("node", path=env["PATH"])
            if ready and runtime:
                if "--allow-url-import" not in flags:
                    flags.append("--allow-url-import")
            else:
                print("URL imports unavailable; ordinary file rendering still works. Check Deno or Node.js 22+.", flush=True)
        if not args:
            marker = ROOT / ".allow-dashboard-auto"
            if marker.is_file() or ask("Allow this private dashboard to automatically clip authorized files you put in inbox?"):
                marker.touch()
                flags.append("--allow-dashboard-auto")
        return run([python, "agent.py", *flags]).returncode
    except (OSError, RuntimeError, subprocess.SubprocessError) as exc:
        print("Renderer startup stopped:", exc, flush=True)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
