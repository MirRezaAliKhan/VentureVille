param(
    [switch]$Prod,
    [int]$Port = 8000
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

function Stop-OldServer([int]$TargetPort) {
    $listeners = Get-NetTCPConnection -LocalPort $TargetPort -State Listen -ErrorAction SilentlyContinue
    foreach ($owner in ($listeners | Select-Object -ExpandProperty OwningProcess -Unique)) {
        $cmd = (Get-CimInstance Win32_Process -Filter "ProcessId=$owner" -ErrorAction SilentlyContinue).CommandLine
        if ($cmd -match "uvicorn") {
            Write-Host "Stopping an older VentureVille server on port $TargetPort (pid $owner) so the new code is served." -ForegroundColor Yellow
            Stop-Process -Id $owner -Force
        } else {
            throw "Port $TargetPort is used by another program (pid $owner). Use -Port to pick a different one."
        }
    }
}

Stop-OldServer $Port

if (-not (Test-Path "$Root\frontend\node_modules")) {
    Push-Location "$Root\frontend"
    npm install
    Pop-Location
}

if ($Prod) {
    Write-Host "Building VentureVille frontend for production..." -ForegroundColor Green
    Push-Location "$Root\frontend"
    npm run build
    if ($LASTEXITCODE -ne 0) { Pop-Location; throw "Frontend build failed." }
    Pop-Location

    if (-not $env:AUTH_SECRET_KEY) {
        $bytes = New-Object byte[] 36
        [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
        $env:AUTH_SECRET_KEY = [Convert]::ToBase64String($bytes)
        Write-Host "AUTH_SECRET_KEY not set - generated a temporary one for this session (sign-ins reset on restart)." -ForegroundColor Yellow
    }
    $env:ENVIRONMENT = "production"

    Write-Host "VentureVille (production) on http://localhost:$Port" -ForegroundColor Green
    Set-Location "$Root\backend"
    python -m uvicorn app.main:app --host 127.0.0.1 --port $Port --proxy-headers
    exit $LASTEXITCODE
}

Write-Host "Starting VentureVille (development)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\backend'; python -m uvicorn app.main:app --reload --port $Port"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$Root\frontend'; npm run dev"
Write-Host "Frontend: http://localhost:5173 (proxies /api to port $Port)"
Write-Host "API docs: http://localhost:$Port/docs"
