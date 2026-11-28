$ErrorActionPreference = 'Stop'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$frontendUrl = 'http://127.0.0.1:5173/'
$healthUrl = 'http://127.0.0.1:5080/health'
$startupTimeoutSeconds = 120

$rootHash = [BitConverter]::ToString(
    [Security.Cryptography.SHA256]::Create().ComputeHash(
        [Text.Encoding]::UTF8.GetBytes($root.TrimEnd('\').ToLowerInvariant())
    )
).Replace('-', '')
$mutex = [Threading.Mutex]::new($false, "Local\DeviceGovernancePortal-$rootHash")
$hasMutex = $false

function Test-ListeningPort([int]$Port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $pending = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
        return $pending.AsyncWaitHandle.WaitOne(500) -and $client.Connected
    }
    catch {
        return $false
    }
    finally {
        $client.Close()
    }
}

function Test-ServiceReady($Service) {
    try {
        $response = Invoke-WebRequest -UseBasicParsing -Uri $Service.Url -TimeoutSec 3
        if ($response.StatusCode -ne 200) {
            return $false
        }

        if ($Service.Name -eq 'backend') {
            return ($response.Content | ConvertFrom-Json).status -eq 'healthy'
        }

        return $true
    }
    catch {
        return $false
    }
}

function Wait-ForService($Service, [int]$TimeoutSeconds) {
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-ServiceReady $Service) {
            return $true
        }

        Start-Sleep -Seconds 2
    }

    return (Test-ServiceReady $Service)
}

try {
    try {
        $hasMutex = $mutex.WaitOne([TimeSpan]::FromMinutes(3))
    }
    catch [Threading.AbandonedMutexException] {
        $hasMutex = $true
    }

    if (-not $hasMutex) {
        throw 'Another portal startup is still in progress. Wait briefly and reopen the project.'
    }

    $backendDirectory = Join-Path $root 'DeviceGovernancePlatform.Server'
    $services = @(
        [pscustomobject]@{
            Name = 'backend'
            Port = 5080
            Url = $healthUrl
            WorkingDirectory = $backendDirectory
            Command = 'title GateLogiq Backend && set ASPNETCORE_ENVIRONMENT=Development && set DOTNET_ENVIRONMENT=Development && dotnet run --project DeviceGovernancePlatform.Server.csproj'
        },
        [pscustomobject]@{
            Name = 'frontend'
            Port = 5173
            Url = $frontendUrl
            WorkingDirectory = $root
            Command = 'title GateLogiq Website && npm run dev -- --host 127.0.0.1 --port 5173 --strictPort'
        }
    )

    $servicesToStart = @()
    foreach ($service in $services) {
        if (Test-ServiceReady $service) {
            Write-Host "The $($service.Name) is already healthy on port $($service.Port); reusing it."
            continue
        }

        if (Test-ListeningPort $service.Port) {
            Write-Host "Port $($service.Port) is already in use. Waiting for the existing $($service.Name) to become healthy..."
            if (Wait-ForService $service $startupTimeoutSeconds) {
                Write-Host "The existing $($service.Name) is healthy; reusing it."
                continue
            }

            throw "Port $($service.Port) is occupied, but the $($service.Name) did not become healthy at $($service.Url). Close the conflicting process and reopen the project."
        }

        $servicesToStart += $service
    }

    if ($servicesToStart.Name -contains 'backend') {
        if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) {
            throw '.NET SDK 10 or later is required. Install it from https://dotnet.microsoft.com/download.'
        }

        $sdkList = & dotnet --list-sdks
        if ($LASTEXITCODE -ne 0 -or -not ($sdkList | Where-Object { $_ -match '^\s*10\.' })) {
            throw '.NET SDK 10 or later is required. Install it from https://dotnet.microsoft.com/download.'
        }

        Write-Host "Starting the backend with .NET SDK $(& dotnet --version)..."
    }

    if ($servicesToStart.Name -contains 'frontend') {
        if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
            throw 'Node.js 22 or later is required. Install it from https://nodejs.org.'
        }

        $nodeVersion = & node --version
        if ($LASTEXITCODE -ne 0 -or $nodeVersion -notmatch '^v?(\d+)\.' -or [int]$Matches[1] -lt 22) {
            throw "Node.js 22 or later is required; found '$nodeVersion'. Install it from https://nodejs.org."
        }

        if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
            throw 'npm was not found. Reinstall Node.js 22 or later from https://nodejs.org.'
        }

        if (-not (Test-Path (Join-Path $root 'node_modules'))) {
            Write-Host 'Installing frontend dependencies with npm ci...'
            Push-Location $root
            try {
                & npm ci
                if ($LASTEXITCODE -ne 0) {
                    throw "npm ci failed with exit code $LASTEXITCODE."
                }
            }
            finally {
                Pop-Location
            }
        }

        Write-Host "Starting the frontend with Node.js $nodeVersion..."
    }

    foreach ($service in $servicesToStart) {
        $null = Start-Process -FilePath $env:ComSpec `
            -ArgumentList @('/k', $service.Command) `
            -WorkingDirectory $service.WorkingDirectory `
            -PassThru
    }

    if ($servicesToStart.Count -gt 0) {
        Write-Host 'Waiting for both backend and frontend to report ready...'
        if (-not (Wait-ForService $services[0] $startupTimeoutSeconds)) {
            throw "Backend did not become healthy at $healthUrl within $startupTimeoutSeconds seconds. Check the GateLogiq Backend window."
        }

        if (-not (Wait-ForService $services[1] $startupTimeoutSeconds)) {
            throw "Frontend did not become healthy at $frontendUrl within $startupTimeoutSeconds seconds. Check the GateLogiq Website window."
        }
    }

    Write-Host "Backend ready: $healthUrl"
    Write-Host "Frontend ready: $frontendUrl"
    Start-Process $frontendUrl | Out-Null
    Write-Host 'Opened the portal in your default browser.'
}
catch {
    Write-Error "Portal startup failed: $($_.Exception.Message)"
    exit 1
}
finally {
    if ($hasMutex) {
        $mutex.ReleaseMutex()
    }

    $mutex.Dispose()
}
