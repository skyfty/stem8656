param(
  [switch]$SkipInfrastructure
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$LogDir = Join-Path $Root 'logs'
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

function Test-Port {
  param([int]$Port)
  $client = [System.Net.Sockets.TcpClient]::new()
  try {
    $result = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
    return $result.AsyncWaitHandle.WaitOne(400) -and $client.Connected
  } catch {
    return $false
  } finally {
    $client.Dispose()
  }
}

function Start-Logged {
  param(
    [string]$Name,
    [string]$WorkingDirectory,
    [string[]]$Arguments
  )
  $stdout = Join-Path $LogDir "$Name.out.log"
  $stderr = Join-Path $LogDir "$Name.err.log"
  Start-Process -FilePath 'pnpm.cmd' -ArgumentList $Arguments `
    -WorkingDirectory $WorkingDirectory -WindowStyle Hidden `
    -RedirectStandardOutput $stdout -RedirectStandardError $stderr
}

if (-not (Test-Path (Join-Path $Root 'apps/api/.env'))) {
  Copy-Item (Join-Path $Root 'apps/api/.env.example') (Join-Path $Root 'apps/api/.env')
}

if (-not $SkipInfrastructure) {
  if (-not (Test-Port 6379)) {
    & 'D:\dev\start-dev-env.ps1' -Services redis
  }
}

if (-not (Test-Port 3000)) {
  Start-Logged 'api' $Root @('dev:api')
}
if (-not (Test-Port 5173)) {
  Start-Logged 'teacher' $Root @('dev:teacher')
}
if (-not (Test-Port 5176)) {
  Start-Logged 'home' $Root @('dev:home')
}
if (-not (Test-Port 5174)) {
  Start-Logged 'student' $Root @('dev:student')
}
if (-not (Test-Port 5175)) {
  Start-Logged 'admin' $Root @('dev:admin')
}
if (-not (Test-Port 5181)) {
  Start-Logged 'scratch-editor' $Root @('dev:scratch')
}
if (-not (Test-Port 5182)) {
  Start-Logged 'python-editor' $Root @('dev:python')
}
if (-not (Test-Port 5183)) {
  Start-Logged 'cpp-editor' $Root @('dev:cpp')
}

Start-Sleep -Seconds 2
if (-not (Test-Port 18081)) {
  $nginx = 'D:\dev\nginx-1.31.3\nginx.exe'
  $config = Join-Path $Root 'deploy/nginx.stem86.conf'
  Start-Process -FilePath $nginx -ArgumentList @('-p', 'D:\dev\nginx-1.31.3', '-c', $config) -WindowStyle Hidden
}

Write-Host 'Teacher  http://localhost:5173'
Write-Host 'Home     http://localhost:5176'
Write-Host 'Student  http://localhost:5174'
Write-Host 'Admin    http://localhost:5175'
Write-Host 'Scratch  http://localhost:5181'
Write-Host 'Python   http://localhost:5182'
Write-Host 'C++      http://localhost:5183'
Write-Host 'Proxy    http://teacher.localhost:18081'
Write-Host "Logs     $LogDir"
