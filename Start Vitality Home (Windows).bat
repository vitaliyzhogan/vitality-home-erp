@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Download the LTS version from https://nodejs.org & pause & exit /b)
start "" cmd /c "timeout /t 4 >nul & start http://localhost:3000"
node server\server.js
pause
