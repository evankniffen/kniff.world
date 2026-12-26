@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>&1 || (echo Install Python 3.11 or 3.12 from python.org and reopen this window. & pause & exit /b 1)
py -3 launch_renderer.py %*
set "SLOP_EXIT=%ERRORLEVEL%"
if not "%SLOP_EXIT%"=="0" echo Renderer did not start or stopped. Check the error above.
pause
exit /b %SLOP_EXIT%
