@echo off
chcp 65001 >nul
setlocal
set "VSIX=%~dp0vscode-extension\mobil-uygulamalar-lab-2.0.0.vsix"
if not exist "%VSIX%" set "VSIX=%~dp0mobil-uygulamalar-lab-2.0.0.vsix"

if not exist "%VSIX%" (
    echo HATA: mobil-uygulamalar-lab-2.0.0.vsix bulunamadi!
    pause
    exit /b 1
)

set "CODE_CMD="
where code >nul 2>&1 && set "CODE_CMD=code"
if not defined CODE_CMD if exist "%LOCALAPPDATA%\Programs\Microsoft VS Code\bin\code.cmd" set "CODE_CMD=%LOCALAPPDATA%\Programs\Microsoft VS Code\bin\code.cmd"
if not defined CODE_CMD if exist "C:\Program Files\Microsoft VS Code\bin\code.cmd" set "CODE_CMD=C:\Program Files\Microsoft VS Code\bin\code.cmd"

if not defined CODE_CMD (
    echo VS Code CLI ^(code^) bulunamadi.
    echo Manuel kurulum: VS Code ac -^> Ctrl+Shift+X -^> Sag ustte "..." -^> "Install from VSIX..." -^> su dosyayi sec:
    echo %VSIX%
    pause
    exit /b 1
)

echo Mobil Android Studio v2.0.0 eklentisi VS Code'a kuruluyor...
call "%CODE_CMD%" --install-extension "%VSIX%" --force
if errorlevel 1 (
    echo Kurulum sirasinda hata olustu.
) else (
    echo.
    echo BASARILI! VS Code'u ac veya yenile ^(Ctrl+Shift+P -^> Reload Window^).
    echo Sol menudeki "Android Studio (VS Code)" simgesinden baslayabilirsin.
)
pause
