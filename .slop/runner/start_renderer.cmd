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
".venv\Scripts\python.exe" -c "import cv2" >nul 2>&1
if errorlevel 1 (
  echo Installing optional local face detector for smart reframing...
  ".venv\Scripts\python.exe" -m pip install -r requirements-smart.txt
  if errorlevel 1 echo Smart reframing detector unavailable. Full-frame blur fallback remains available.
)
if not exist "models\speech\model.bin" (
  ".venv\Scripts\python.exe" setup_model.py || goto failed
)
set "URL_FLAG="
if exist ".allow-url-import" (
  ".venv\Scripts\python.exe" -c "import yt_dlp" >nul 2>&1
  if errorlevel 1 (
    echo Installing the free URL import dependency...
    ".venv\Scripts\python.exe" -m pip install -r requirements-url.txt
    if errorlevel 1 goto url_unavailable
  )
  call :url_runtime
  if errorlevel 1 goto url_unavailable
  set "URL_FLAG=--allow-url-import"
)
goto launch_renderer
:url_unavailable
echo URL imports are unavailable; ordinary file rendering still works.
echo Install Deno from https://deno.com or Node.js 22+ and restart the launcher.
:launch_renderer
if not "%~1"=="" (
  ".venv\Scripts\python.exe" agent.py %* %URL_FLAG%
  goto finished
)
if exist ".allow-dashboard-auto" (
  ".venv\Scripts\python.exe" agent.py --allow-dashboard-auto %URL_FLAG%
  goto finished
)
choice /C YN /N /M "Allow this private dashboard to automatically clip authorized files you put in inbox? [Y/N] "
if errorlevel 2 (
  ".venv\Scripts\python.exe" agent.py %URL_FLAG%
) else (
  type nul > ".allow-dashboard-auto"
  ".venv\Scripts\python.exe" agent.py --allow-dashboard-auto %URL_FLAG%
)
:finished
if errorlevel 1 goto failed
pause
exit /b 0
:failed
echo Setup or renderer failed. Check the error above.
pause
exit /b 1

:url_runtime
set "PATH=%LOCALAPPDATA%\Microsoft\WinGet\Links;%USERPROFILE%\.deno\bin;%PATH%"
where deno >nul 2>&1 && exit /b 0
where node >nul 2>&1 && exit /b 0
exit /b 1
