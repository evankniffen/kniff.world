import os
import pathlib
import sys
import tempfile
import types
import unittest
from unittest.mock import patch

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "runner"))
import launch_renderer as launcher


class LauncherTests(unittest.TestCase):
    def test_stale_path_winget_package_discovery(self):
        with tempfile.TemporaryDirectory() as d:
            local = pathlib.Path(d) / "Local"
            install = local / "Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_123/ffmpeg-8.0-full_build/bin"
            install.mkdir(parents=True)
            env = {"LOCALAPPDATA": str(local), "PATH": "/missing", "USERPROFILE": d}
            entries = launcher.path_entries(env, ("%LOCALAPPDATA%/custom",))
            self.assertIn(str(install), entries)
            self.assertIn(str(local / "custom"), entries)
            self.assertIn(str(local / "Microsoft/WinGet/Links"), entries)
            self.assertIn(str(pathlib.Path(d) / ".deno/bin"), entries)
            for name in ("ffmpeg", "ffprobe"):
                p = install / (name + (".exe" if os.name == "nt" else ""))
                p.write_text("fixture")
                p.chmod(0o755)
            # Test selection without executing synthetic tools.
            def fake_run(argv, **kwargs):
                class Result:
                    returncode = 0
                    stdout = (pathlib.Path(argv[0]).stem + " version 8").encode()
                return Result()
            with patch.object(launcher, "registry_paths", return_value=[]), patch.object(launcher.subprocess, "run", side_effect=fake_run):
                result, directory = launcher.ffmpeg_environment(env)
                self.assertEqual(directory, str(install))
                self.assertEqual(result["PATH"].split(os.pathsep)[0], str(install))
                self.assertEqual(env["PATH"], "/missing")
                (install / ("ffprobe.exe" if os.name == "nt" else "ffprobe")).unlink()
                self.assertEqual(launcher.ffmpeg_environment(env), (None, None))

    def test_ready_install_does_not_call_winget(self):
        with patch.object(launcher, "ffmpeg_environment", return_value=({"PATH": "/test"}, "/test")), patch.object(launcher, "ask") as ask:
            self.assertEqual(launcher.prepare_ffmpeg({}), {"PATH": "/test"})
            ask.assert_not_called()

    def test_ready_runtime_does_not_prompt_to_install(self):
        env = {"PATH":"/test"}
        with patch.object(launcher,"supported_runtime",return_value=("deno","/test/deno")),patch.object(launcher,"ask") as ask:
            self.assertEqual(launcher.prepare_url_runtime(env),(env,("deno","/test/deno")))
            ask.assert_not_called()

    def test_url_dependencies_upgrade_only_once_and_flags_are_truthful(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d)
            venv=root/".venv"
            python=venv/("Scripts/python.exe" if os.name=="nt" else "bin/python")
            python.parent.mkdir(parents=True)
            python.touch()
            (venv/"slop-captions-ready").touch()
            models=root/"models/speech";models.mkdir(parents=True)
            for name in ("model.bin","config.json","tokenizer.json"):(models/name).touch()
            (root/".allow-url-import").touch()
            env={"PATH":"/test"}
            calls=[]
            def run(args,**kwargs):
                calls.append(args)
                return types.SimpleNamespace(returncode=0)
            with patch.object(launcher,"ROOT",root),patch.object(launcher,"prepare_ffmpeg",return_value=env),patch.object(launcher,"prepare_url_runtime",return_value=(env,("deno","/test/deno"))),patch.object(launcher.subprocess,"run",side_effect=run):
                self.assertEqual(launcher.main(["--once"]),0)
                self.assertEqual(launcher.main(["--once"]),0)
                installs=[args for args in calls if "--upgrade" in args]
                self.assertEqual(len(installs),1)
                self.assertTrue((venv/"slop-url-ready-v10").exists())
                agent_calls=[args for args in calls if "agent.py" in args]
                self.assertEqual(len(agent_calls),2)
                self.assertTrue(all("--allow-url-import" in args for args in agent_calls))
            with patch.object(launcher,"ROOT",root),patch.object(launcher,"prepare_ffmpeg",return_value=env),patch.object(launcher,"prepare_url_runtime",return_value=(env,None)),patch.object(launcher.subprocess,"run",side_effect=run):
                calls.clear()
                self.assertEqual(launcher.main(["--once","--allow-url-import"]),0)
                self.assertNotIn("--allow-url-import",calls[-1])

    def test_actual_ffmpeg(self):
        import shutil
        if shutil.which("ffmpeg") and shutil.which("ffprobe"):
            env, directory = launcher.ffmpeg_environment(os.environ)
            self.assertIsNotNone(env)
            self.assertTrue(directory)


if __name__ == "__main__":
    unittest.main()
