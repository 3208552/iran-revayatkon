param(
  [string]$ServerHost = "your-server-host",
  [int]$Port = 22,
  [string]$User = "ubuntu",
  [string]$Password = "",
  [string]$BotToken = "",
  [string]$AppRoot = "/opt/revayatbot",
  [ValidateSet("polling", "webhook")]
  [string]$BotMode = "polling",
  [string]$PublicBaseUrl = "https://your-domain.example",
  [switch]$EnableTlsAutoprovision,
  [string]$DbPassword = "change_me_strong_db_password",
  [string]$JwtSecret = "change_me_strong_jwt_secret",
  [string]$SuperadminLogin = "superadmin",
  [string]$SuperadminPassword = "ChangeMe123!",
  [string]$SuperadminName = "Commander Revayat",
  [string]$OldPm2Names = "dasgar,revayatbot-api",
  [string]$OldSystemdServices = "",
  [string]$BundlePath = "",
  [int]$ProbeTimeoutSeconds = 20,
  [int]$UploadTimeoutSeconds = 300,
  [int]$RemoteDeployTimeoutSeconds = 1800,
  [switch]$SkipBuild,
  [switch]$ProbeOnly,
  [switch]$IncludeNodeModules,
  [switch]$InstallWhisper = $true
)

$ErrorActionPreference = "Stop"

function Get-DefaultPublicBaseUrl {
  param([string]$Host)

  if ($Host -match '^\d{1,3}(\.\d{1,3}){3}$') {
    return "http://$Host"
  }

  return "https://$Host"
}

function Get-ToolPath {
  param([string]$Name)
  $command = Get-Command $Name -ErrorAction SilentlyContinue
  if (-not $command) {
    throw "Required tool not found: $Name"
  }
  return $command.Source
}

function Invoke-ProcessWithTimeout {
  param(
    [string]$FilePath,
    [string[]]$ArgumentList,
    [int]$TimeoutSeconds = 20
  )

  $process = Start-Process -FilePath $FilePath -ArgumentList $ArgumentList -PassThru -NoNewWindow
  try {
    if (-not ($process | Wait-Process -Timeout $TimeoutSeconds -ErrorAction SilentlyContinue)) {
      Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
      throw "Process timed out after ${TimeoutSeconds}s: $FilePath"
    }
    $process.Refresh()
    if ($process.ExitCode -ne 0) {
      throw "Process failed with exit code $($process.ExitCode): $FilePath"
    }
  }
  finally {
    $process.Dispose()
  }
}

function Test-TcpPort {
  param(
    [string]$TargetHost,
    [int]$TargetPort,
    [int]$TimeoutMs = 8000
  )

  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $async = $client.BeginConnect($TargetHost, $TargetPort, $null, $null)
    if (-not $async.AsyncWaitHandle.WaitOne($TimeoutMs, $false)) {
      return $false
    }
    $client.EndConnect($async) | Out-Null
    return $true
  }
  catch {
    return $false
  }
  finally {
    $client.Dispose()
  }
}

function Read-TcpBanner {
  param(
    [string]$TargetHost,
    [int]$TargetPort,
    [int]$TimeoutMs = 5000
  )

  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $async = $client.BeginConnect($TargetHost, $TargetPort, $null, $null)
    if (-not $async.AsyncWaitHandle.WaitOne($TimeoutMs, $false)) {
      return $null
    }

    $client.EndConnect($async) | Out-Null
    $client.ReceiveTimeout = $TimeoutMs
    $client.SendTimeout = $TimeoutMs

    $stream = $client.GetStream()
    Start-Sleep -Milliseconds 1200

    if (-not $stream.DataAvailable) {
      return $null
    }

    $buffer = New-Object byte[] 256
    $read = $stream.Read($buffer, 0, $buffer.Length)
    if ($read -le 0) {
      return $null
    }

    return [System.Text.Encoding]::ASCII.GetString($buffer, 0, $read).Trim()
  }
  catch {
    return $null
  }
  finally {
    $client.Dispose()
  }
}

function Quote-BashValue {
  param([string]$Value)
  return "'" + $Value.Replace("'", "'\''") + "'"
}

function Invoke-PlinkCommand {
  param(
    [string]$PlinkPath,
    [string]$CommandText,
    [switch]$AllowHostKeyPrompt,
    [int]$TimeoutSeconds = 20
  )

  if ($AllowHostKeyPrompt) {
    $escaped = $CommandText.Replace('"', '\"')
    $cmdLine = 'echo y | "{0}" -ssh -P {1} -pw "{2}" {3}@{4} "{5}"' -f `
      $PlinkPath, $Port, $Password, $User, $ServerHost, $escaped
    Invoke-ProcessWithTimeout -FilePath "cmd.exe" -ArgumentList @("/d", "/s", "/c", $cmdLine) -TimeoutSeconds $TimeoutSeconds
    return
  }

  Invoke-ProcessWithTimeout -FilePath $PlinkPath -ArgumentList @(
    "-batch",
    "-ssh",
    "-P",
    "$Port",
    "-pw",
    $Password,
    "$User@$ServerHost",
    $CommandText
  ) -TimeoutSeconds $TimeoutSeconds
}

function Invoke-PscpUpload {
  param(
    [string]$PscpPath,
    [string]$LocalPath,
    [string]$RemotePath,
    [int]$TimeoutSeconds = 60
  )

  Invoke-ProcessWithTimeout -FilePath $PscpPath -ArgumentList @(
    "-batch",
    "-P",
    "$Port",
    "-pw",
    $Password,
    $LocalPath,
    "${User}@${ServerHost}:${RemotePath}"
  ) -TimeoutSeconds $TimeoutSeconds
}

$root = Split-Path -Parent $PSScriptRoot
$plink = Get-ToolPath "plink.exe"
$pscp = Get-ToolPath "pscp.exe"

if ([string]::IsNullOrWhiteSpace($Password)) {
  throw "Password is required."
}

if ([string]::IsNullOrWhiteSpace($BundlePath)) {
  $BundlePath = Join-Path $root "release\server-bundle.tgz"
}

if ([string]::IsNullOrWhiteSpace($PublicBaseUrl)) {
  $PublicBaseUrl = Get-DefaultPublicBaseUrl -Host $ServerHost
}

if (-not $SkipBuild) {
  Push-Location $root
  try {
    npm.cmd run build | Out-Host
    if ($IncludeNodeModules) {
      npm.cmd run release:bundle:offline | Out-Host
    }
    else {
      npm.cmd run release:bundle | Out-Host
    }
  }
  finally {
    Pop-Location
  }
}

if (-not (Test-Path $BundlePath)) {
  throw "Bundle not found: $BundlePath"
}

Write-Host "Probing connectivity to ${ServerHost}:$Port ..."
if (-not (Test-TcpPort -TargetHost $ServerHost -TargetPort $Port)) {
  throw "TCP connectivity to ${ServerHost}:$Port is blocked or timed out."
}

$sshBanner = Read-TcpBanner -TargetHost $ServerHost -TargetPort $Port -TimeoutMs 5000
if ([string]::IsNullOrWhiteSpace($sshBanner)) {
  throw "TCP port ${Port} is open on ${ServerHost}, but the server did not present an SSH banner. Check sshd, cloud firewall, or the provider console before deployment."
}

Write-Host "SSH banner: $sshBanner"

try {
  Invoke-PlinkCommand -PlinkPath $plink -CommandText "exit" -AllowHostKeyPrompt -TimeoutSeconds $ProbeTimeoutSeconds
  Write-Host "SSH probe succeeded."
}
catch {
  Write-Error "SSH probe failed. The server is still unreachable from this machine or current network route."
  throw
}

if ($ProbeOnly) {
  Write-Host "ProbeOnly requested. Stopping here."
  exit 0
}

$remoteBundle = "/tmp/revayatbot-server-bundle.tgz"
$remoteSetup = "/tmp/revayatbot-server-setup.sh"
$localSetup = Join-Path $root "deploy\server-setup.sh"
$runNpmInstall = if ($IncludeNodeModules) { "false" } else { "true" }

Write-Host "Uploading bundle ..."
Invoke-PscpUpload -PscpPath $pscp -LocalPath $BundlePath -RemotePath $remoteBundle -TimeoutSeconds $UploadTimeoutSeconds

Write-Host "Uploading setup script ..."
Invoke-PscpUpload -PscpPath $pscp -LocalPath $localSetup -RemotePath $remoteSetup -TimeoutSeconds $UploadTimeoutSeconds

$envPairs = @(
  "BOT_TOKEN=$(Quote-BashValue $BotToken)"
  "APP_ROOT=$(Quote-BashValue $AppRoot)"
  "APP_BUNDLE=$(Quote-BashValue $remoteBundle)"
  "BOT_MODE=$(Quote-BashValue $BotMode)"
  "PUBLIC_BASE_URL=$(Quote-BashValue $PublicBaseUrl)"
  "ENABLE_TLS_AUTOPROVISION=$(Quote-BashValue ($EnableTlsAutoprovision.IsPresent.ToString().ToLowerInvariant()))"
  "DB_PASSWORD=$(Quote-BashValue $DbPassword)"
  "JWT_SECRET=$(Quote-BashValue $JwtSecret)"
  "SUPERADMIN_LOGIN=$(Quote-BashValue $SuperadminLogin)"
  "SUPERADMIN_PASSWORD=$(Quote-BashValue $SuperadminPassword)"
  "SUPERADMIN_NAME=$(Quote-BashValue $SuperadminName)"
  "OLD_PM2_NAMES=$(Quote-BashValue $OldPm2Names)"
  "OLD_SYSTEMD_SERVICES=$(Quote-BashValue $OldSystemdServices)"
  "INSTALL_WHISPER=$(Quote-BashValue ($InstallWhisper.ToString().ToLowerInvariant()))"
  "RUN_NPM_INSTALL=$(Quote-BashValue $runNpmInstall)"
)

$remoteCommand = @"
chmod +x $remoteSetup && \
$(($envPairs -join ' ')) \
bash $remoteSetup
"@

Write-Host "Running remote deployment ..."
Invoke-PlinkCommand -PlinkPath $plink -CommandText $remoteCommand -TimeoutSeconds $RemoteDeployTimeoutSeconds

Write-Host "Checking remote health ..."
Invoke-PlinkCommand -PlinkPath $plink -CommandText "curl -fsS http://127.0.0.1:3000/api/health" -TimeoutSeconds $ProbeTimeoutSeconds

Write-Host ""
Write-Host "Deployment completed."
Write-Host "Host: $ServerHost"
Write-Host "Public base URL: $PublicBaseUrl"
Write-Host "Bot mode: $BotMode"
Write-Host "Superadmin login: $SuperadminLogin"
Write-Host "Superadmin password: $SuperadminPassword"
