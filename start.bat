@echo off
setlocal
set "ROOT=%~dp0"

where powershell.exe >nul 2>nul
if errorlevel 1 (
    echo PowerShell is required to start the portal.
    exit /b 1
)

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT%.vscode\start-portal.ps1"
if errorlevel 1 (
    echo Portal startup failed. Review the error above and the server windows.
    exit /b 1
)

endlocal
