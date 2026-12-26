@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>&1 || (echo Install Python 3.11 or 3.12 from python.org and reopen this window. & pause & exit /b 1)
where ffmpeg >nul 2>&1 || (echo Install FFmpeg once: winget install --id Gyan.FFmpeg -e & echo Reopen the terminal after installation. & pause & exit /b 1)
if not exist ".venv\Scripts\python.exe" (
  py -3 -m venv .venv || goto failed
)
if not exist ".venv\slop-captions-ready" (
  ".venv\Scripts\python.exe" -m pip install -r requirements-captions.txt || goto failed
  type nul > ".venv\slop-captions-ready"
)
if not exist "models\speech\model.bin" (
  ".venv\Scripts\python.exe" setup_model.py || goto failed
)
".venv\Scripts\python.exe" agent.py %*
if errorlevel 1 goto failed
pause
exit /b 0
:failed
echo Setup or renderer failed. Check the error above.
pause
exit /b 1
