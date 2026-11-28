@echo off
setlocal
set "ROOT=%~dp0"

where dotnet >nul 2>nul
if errorlevel 1 (
    echo .NET SDK 10 or later is required. Download it from https://dotnet.microsoft.com/download
    pause
    exit /b 1
)
dotnet --list-sdks | findstr /R "^10\." >nul
if errorlevel 1 (
    echo .NET SDK 10 or later is required. Download it from https://dotnet.microsoft.com/download
    pause
    exit /b 1
)
for /f "tokens=*" %%V in ('dotnet --version 2^>nul') do set "DOTNET_VERSION=%%V"
echo .NET SDK: %DOTNET_VERSION%

where node >nul 2>nul
if errorlevel 1 (
    echo Node.js is required. Download it from https://nodejs.org
    pause
    exit /b 1
)
for /f "tokens=*" %%V in ('node --version 2^>nul') do set "NODE_VERSION=%%V"
echo Node.js: %NODE_VERSION%

where npm >nul 2>nul
if errorlevel 1 (
    echo npm was not found. Reinstall Node.js from https://nodejs.org and try again.
    pause
    exit /b 1
)

if not exist "%ROOT%node_modules\" (
    echo Installing website dependencies...
    pushd "%ROOT%"
    call npm install
    if errorlevel 1 (
        popd
        echo Dependency installation failed. Check your internet connection and try again.
        pause
        exit /b 1
    )
    popd
)

start "GateLogiq Backend" cmd /k "cd /d ""%ROOT%DeviceGovernancePlatform.Server"" && set ASPNETCORE_ENVIRONMENT=Development && set DOTNET_ENVIRONMENT=Development && dotnet run --project DeviceGovernancePlatform.Server.csproj"
start "GateLogiq Website" cmd /k "cd /d ""%ROOT%"" && npm run dev -- --host 127.0.0.1 --port 5173"

echo Waiting for the backend at http://localhost:5080/swagger...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$deadline = (Get-Date).AddSeconds(90); do { try { $response = Invoke-WebRequest -UseBasicParsing -Uri 'http://localhost:5080/swagger' -TimeoutSec 2; if ($response.StatusCode -eq 200) { exit 0 } } catch {}; Start-Sleep -Seconds 2 } while ((Get-Date) -lt $deadline); exit 1"
if errorlevel 1 (
    echo The backend did not start. Check the GateLogiq Backend window for details.
    pause
    exit /b 1
)

start "" "http://localhost:5173"
endlocal
