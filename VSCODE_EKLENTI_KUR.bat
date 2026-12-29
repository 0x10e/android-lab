@echo off
chcp 65001 >nul
setlocal
where node >nul 2>&1 && if exist "%~dp0vscode-extension\build-vsix.js" node "%~dp0vscode-extension\build-vsix.js"
set "VSIX="
for /f "delims=" %%F in ('dir /b /o-d "%~dp0vscode-extension\mobil-uygulamalar-lab-*.vsix" 2^>nul') do if not defined VSIX set "VSIX=%~dp0vscode-extension\%%F"
if not defined VSIX for /f "delims=" %%F in ('dir /b /o-d "%~dp0mobil-uygulamalar-lab-*.vsix" 2^>nul') do if not defined VSIX set "VSIX=%~dp0%%F"

if not defined VSIX (
    echo HATA: Eklenti dosyasi yok ve Node.js bulunamadigi icin olusturulamadi.
    pause
    exit /b 1
)

set "CODE_CMD="
rem Full path: code.cmd looks for its own folder in the wrong place when called as "code".
for /f "delims=" %%C in ('where code.cmd 2^>nul') do if not defined CODE_CMD set "CODE_CMD=%%C"
if not defined CODE_CMD if exist "%LOCALAPPDATA%\Programs\Microsoft VS Code\bin\code.cmd" set "CODE_CMD=%LOCALAPPDATA%\Programs\Microsoft VS Code\bin\code.cmd"
if not defined CODE_CMD if exist "C:\Program Files\Microsoft VS Code\bin\code.cmd" set "CODE_CMD=C:\Program Files\Microsoft VS Code\bin\code.cmd"

if not defined CODE_CMD (
    echo VS Code CLI ^(code^) bulunamadi.
    echo Manuel kurulum: VS Code ac -^> Ctrl+Shift+X -^> Sag ustte "..." -^> "Install from VSIX..." -^> su dosyayi sec:
    echo %VSIX%
    pause
    exit /b 1
)

echo Mobil Android Studio eklentisi VS Code'a kuruluyor...
call "%CODE_CMD%" --install-extension "%VSIX%" --force
if errorlevel 1 (
    echo Kurulum sirasinda hata olustu.
) else (
    echo.
    echo BASARILI! VS Code'u ac veya yenile ^(Ctrl+Shift+P -^> Reload Window^).
    echo Sol menudeki "Android Studio (VS Code)" simgesinden baslayabilirsin.
)
pause
