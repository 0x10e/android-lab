@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Mobil Uygulamalar 11 - Canli Android Java Laboratuvari baslatiliyor...
start "" http://localhost:3456
node server.js
pause
