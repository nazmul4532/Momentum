@echo off
cd /d "%~dp0"
curl.exe --noproxy "*" --silent --fail --max-time 2 http://127.0.0.1:8765/ | findstr /C:"Momentum" >nul
if not errorlevel 1 (
  start "" "http://127.0.0.1:8765/"
  exit /b 0
)
where py >nul 2>nul
if %errorlevel% equ 0 (
  py -3 -m backend.server
) else (
  python -m backend.server
)
pause
