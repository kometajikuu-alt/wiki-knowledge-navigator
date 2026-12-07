@echo off
setlocal
cd /d "%~dp0"
echo Starting Wiki Knowledge Navigator...
where py >nul 2>nul
if %errorlevel%==0 (
  start "Wiki Knowledge Navigator server" /D "%~dp0" cmd /k "py -3 -m http.server 8080"
  timeout /t 2 /nobreak >nul
  start "" http://localhost:8080
  exit /b
)
where python >nul 2>nul
if %errorlevel%==0 (
  start "Wiki Knowledge Navigator server" /D "%~dp0" cmd /k "python -m http.server 8080"
  timeout /t 2 /nobreak >nul
  start "" http://localhost:8080
  exit /b
)
echo Python 3 was not found.
echo Install Python 3, or start a local web server using Node.js.
pause
