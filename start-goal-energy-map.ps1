$ErrorActionPreference = 'Stop'
$project = $PSScriptRoot

function Test-AppReady {
    try {
        $response = Invoke-WebRequest -Uri 'http://127.0.0.1:4319/' -UseBasicParsing -TimeoutSec 2
        if ($response.StatusCode -ne 200) { return $false }
        $client = New-Object System.Net.Sockets.TcpClient
        try { $client.Connect('127.0.0.1', 4321); return $true }
        finally { $client.Dispose() }
    } catch { return $false }
}

if (Test-AppReady) {
    $version = try { Invoke-RestMethod 'http://127.0.0.1:4319/api/album/version' -TimeoutSec 2 } catch { $null }
    if ($version.version -eq 1) { exit 0 }
    $state = Invoke-RestMethod 'http://127.0.0.1:4319/api/state' -TimeoutSec 2
    $appListener = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 4319 -State Listen
    $wallpaperListener = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 4321 -State Listen
    if ($null -eq $state.nodes -or $appListener.OwningProcess -ne $wallpaperListener.OwningProcess -or
        (Get-Process -Id $appListener.OwningProcess).ProcessName -ne 'node') {
        throw 'The running service did not match Goal Energy Map.'
    }
    try { Stop-Process -Id $appListener.OwningProcess -ErrorAction Stop }
    catch { throw 'The earlier server could not be stopped. Right-click the launcher and choose Run as administrator.' }
    Wait-Process -Id $appListener.OwningProcess -Timeout 5 -ErrorAction SilentlyContinue
}

$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
if ($nodeCommand) {
    $node = $nodeCommand.Source
} else {
    $runtime = Get-ChildItem 'C:\Program Files\WindowsApps' -Directory -Filter 'OpenAI.CodexPrimaryRuntime.*' -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending |
        Where-Object { Test-Path (Join-Path $_.FullName 'dependencies\node\bin\node.exe') } |
        Select-Object -First 1
    if (-not $runtime) { throw 'Node.js was not found. Please install Node.js or reopen this project in Codex.' }
    $node = Join-Path $runtime.FullName 'dependencies\node\bin\node.exe'
}

if (-not (Test-Path (Join-Path $project 'node_modules'))) {
    throw 'Project dependencies are missing. Run npm install in the project folder.'
}
if (-not (Test-Path (Join-Path $project 'dist\index.html'))) {
    Push-Location $project
    try {
        & $node 'node_modules\vite\bin\vite.js' build
        if ($LASTEXITCODE -ne 0) { throw 'Build failed.' }
    } finally { Pop-Location }
}

New-Item -ItemType Directory -Path (Join-Path $project 'data') -Force | Out-Null
$outputLog = Join-Path $project 'data\server.stdout.log'
$errorLog = Join-Path $project 'data\server.stderr.log'
$process = Start-Process -FilePath $node -ArgumentList 'server.mjs' -WorkingDirectory $project -WindowStyle Hidden -RedirectStandardOutput $outputLog -RedirectStandardError $errorLog -PassThru
for ($attempt = 0; $attempt -lt 30; $attempt++) {
    if (Test-AppReady) { exit 0 }
    if ($process.HasExited) { break }
    Start-Sleep -Milliseconds 500
}
if (Test-Path $errorLog) { Get-Content $errorLog -Tail 20 }
throw 'The local server did not start. Check data\server.stderr.log.'
