@echo off
chcp 65001 >nul
setlocal
where node >nul 2>&1 && if exist "%~dp0vscode-extension\build-vsix.js" node "%~dp0vscode-extension\build-vsix.js"
set "VSIX="
for /f "delims=" %%F in ('dir /b /o-d "%~dp0vscode-extension\android-lab-*.vsix" 2^>nul') do if not defined VSIX set "VSIX=%~dp0vscode-extension\%%F"
if not defined VSIX for /f "delims=" %%F in ('dir /b /o-d "%~dp0android-lab-*.vsix" 2^>nul') do if not defined VSIX set "VSIX=%~dp0%%F"

if not defined VSIX (
    echo The extension file is missing and could not be built because Node.js was not found.
    pause
    exit /b 1
)

set "CODE_CMD="
rem Full path: code.cmd looks for its own folder in the wrong place when called as "code".
for /f "delims=" %%C in ('where code.cmd 2^>nul') do if not defined CODE_CMD set "CODE_CMD=%%C"
if not defined CODE_CMD if exist "%LOCALAPPDATA%\Programs\Microsoft VS Code\bin\code.cmd" set "CODE_CMD=%LOCALAPPDATA%\Programs\Microsoft VS Code\bin\code.cmd"
if not defined CODE_CMD if exist "C:\Program Files\Microsoft VS Code\bin\code.cmd" set "CODE_CMD=C:\Program Files\Microsoft VS Code\bin\code.cmd"

if not defined CODE_CMD (
    echo VS Code was not found.
    echo To install by hand: open VS Code, press Ctrl+Shift+X, choose "..." and "Install from VSIX...", then select:
    echo %VSIX%
    pause
    exit /b 1
)

echo Installing the Android Lab extension...
rem Versions before 3.3.0 had another name. Two copies would fight over the same files.
call "%CODE_CMD%" --list-extensions 2>nul | findstr /i /x "0x10e.mobil-uygulamalar-lab" >nul && call "%CODE_CMD%" --uninstall-extension 0x10e.mobil-uygulamalar-lab
call "%CODE_CMD%" --install-extension "%VSIX%" --force
if errorlevel 1 (
    echo The installation failed.
) else (
    echo.
    echo Done. Open VS Code or reload it ^(Ctrl+Shift+P, then Reload Window^).
    echo Start from the Android Lab icon on the left.
)
pause
