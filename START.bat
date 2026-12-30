@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
    echo Node.js was not found. Install it from https://nodejs.org and try again.
    echo Node.js bulunamadi. https://nodejs.org adresinden kurup tekrar dene.
    pause
    exit /b 1
)
echo Starting Android Lab...
start "" http://localhost:3456
node server.js
pause
