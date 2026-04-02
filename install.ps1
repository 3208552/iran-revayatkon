param(
  [switch]$Deploy,
  [switch]$ConfigOnly,
  [switch]$NonInteractive,
  [string]$PublicBaseUrl = "",
  [ValidateSet("polling", "webhook")]
  [string]$BotMode = "polling",
  [string]$BotToken = "",
  [string]$SuperadminLogin = "superadmin",
  [string]$SuperadminPassword = "",
  [string]$SuperadminName = "Revayat Super Admin",
  [string]$DbPassword = "",
  [string]$JwtSecret = "",
  [string]$ServerHost = "",
  [int]$ServerPort = 22,
  [string]$ServerUser = "ubuntu",
  [string]$ServerPassword = "",
  [switch]$EnableTlsAutoprovision,
  [switch]$IncludeNodeModules,
  [switch]$SkipWhisper
)

$ErrorActionPreference = "Stop"

function New-RandomSecret {
  param([int]$Length = 40)

  $alphabet = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*_-+="
  $chars = for ($i = 0; $i -lt $Length; $i++) {
    $alphabet[(Get-Random -Minimum 0 -Maximum $alphabet.Length)]
  }
  -join $chars
}

function Normalize-BaseUrl {
  param([string]$Value)

  $trimmed = $Value.Trim()
  if ([string]::IsNullOrWhiteSpace($trimmed)) {
    return ""
  }

  $trimmed = $trimmed.TrimEnd("/")
  if ($trimmed -notmatch "^[a-z]+://") {
    $trimmed = "https://$trimmed"
  }

  return $trimmed
}

function Read-Choice {
  param(
    [string]$Prompt,
    [string]$Default,
    [string[]]$AllowedValues
  )

  while ($true) {
    $suffix = if ([string]::IsNullOrWhiteSpace($Default)) { "" } else { " [$Default]" }
    $value = Read-Host "$Prompt$suffix"
    if ([string]::IsNullOrWhiteSpace($value)) {
      $value = $Default
    }

    if ($AllowedValues -contains $value) {
      return $value
    }

    Write-Host "Allowed values: $($AllowedValues -join ', ')" -ForegroundColor Yellow
  }
}

function Read-Value {
  param(
    [string]$Prompt,
    [string]$Default = "",
    [switch]$Secret,
    [switch]$Required
  )

  while ($true) {
    $suffix = if ([string]::IsNullOrWhiteSpace($Default)) { "" } else { " [$Default]" }
    if ($Secret) {
      $secure = Read-Host "$Prompt$suffix" -AsSecureString
      $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
      try {
        $value = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
      }
      finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
      }
    }
    else {
      $value = Read-Host "$Prompt$suffix"
    }

    if ([string]::IsNullOrWhiteSpace($value)) {
      $value = $Default
    }

    if (-not $Required -or -not [string]::IsNullOrWhiteSpace($value)) {
      return $value
    }

    Write-Host "This value is required." -ForegroundColor Yellow
  }
}

function Test-Yes {
  param(
    [string]$Prompt,
    [bool]$Default = $true
  )

  $defaultText = if ($Default) { "Y/n" } else { "y/N" }
  while ($true) {
    $value = Read-Host "$Prompt [$defaultText]"
    if ([string]::IsNullOrWhiteSpace($value)) {
      return $Default
    }

    switch ($value.ToLowerInvariant()) {
      "y" { return $true }
      "yes" { return $true }
      "n" { return $false }
      "no" { return $false }
    }

    Write-Host "Please answer y or n." -ForegroundColor Yellow
  }
}

function Backup-IfExists {
  param([string]$Path)

  if (-not (Test-Path -LiteralPath $Path)) {
    return
  }

  $timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $backupPath = "$Path.bak.$timestamp"
  Copy-Item -LiteralPath $Path -Destination $backupPath -Force
  Write-Host "Backed up existing file to $backupPath" -ForegroundColor DarkGray
}

function Write-LinesFile {
  param(
    [string]$Path,
    [string[]]$Lines
  )

  Backup-IfExists -Path $Path
  $directory = Split-Path -Parent $Path
  if ($directory -and -not (Test-Path -LiteralPath $directory)) {
    New-Item -ItemType Directory -Path $directory -Force | Out-Null
  }
  Set-Content -LiteralPath $Path -Value $Lines -Encoding UTF8
}

function Ensure-Tool {
  param([string]$Name)

  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "Required tool not found: $Name"
  }
}

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

if ($Deploy -and $ConfigOnly) {
  throw "Use either -Deploy or -ConfigOnly, not both."
}

$mode = if ($Deploy) {
  "deploy"
}
elseif ($ConfigOnly) {
  "config"
}
elseif ($NonInteractive) {
  "config"
}
else {
  $selected = Read-Choice -Prompt "Choose installer mode: config or deploy" -Default "deploy" -AllowedValues @("config", "deploy")
  $selected
}

if (-not $NonInteractive) {
  Write-Host ""
  Write-Host "Iran Revayat Kon installer" -ForegroundColor Cyan
  Write-Host "This wizard creates env files and can optionally deploy to a Linux server." -ForegroundColor DarkGray
  Write-Host ""
}

if ([string]::IsNullOrWhiteSpace($PublicBaseUrl) -and -not $NonInteractive) {
  $PublicBaseUrl = Read-Value -Prompt "Public site URL or domain" -Default "https://your-domain.example" -Required
}
$PublicBaseUrl = Normalize-BaseUrl -Value $PublicBaseUrl
if ([string]::IsNullOrWhiteSpace($PublicBaseUrl)) {
  throw "PublicBaseUrl is required."
}

if ([string]::IsNullOrWhiteSpace($BotToken) -and -not $NonInteractive) {
  $BotToken = Read-Value -Prompt "Bale bot token" -Secret -Required
}
if ([string]::IsNullOrWhiteSpace($BotToken)) {
  throw "BotToken is required."
}

if (-not $NonInteractive -and -not $PSBoundParameters.ContainsKey("BotMode")) {
  $BotMode = Read-Choice -Prompt "Bot mode" -Default "polling" -AllowedValues @("polling", "webhook")
}

if ([string]::IsNullOrWhiteSpace($DbPassword)) {
  $generatedDbPassword = New-RandomSecret -Length 28
  if ($NonInteractive) {
    $DbPassword = $generatedDbPassword
  }
  else {
    $DbPassword = Read-Value -Prompt "Database password" -Default $generatedDbPassword -Secret -Required
  }
}

if ([string]::IsNullOrWhiteSpace($JwtSecret)) {
  $generatedJwtSecret = New-RandomSecret -Length 48
  if ($NonInteractive) {
    $JwtSecret = $generatedJwtSecret
  }
  else {
    $JwtSecret = Read-Value -Prompt "JWT secret" -Default $generatedJwtSecret -Secret -Required
  }
}

if (-not $NonInteractive) {
  $SuperadminLogin = Read-Value -Prompt "Superadmin login" -Default $SuperadminLogin -Required
  $SuperadminName = Read-Value -Prompt "Superadmin display name" -Default $SuperadminName -Required
}

if ([string]::IsNullOrWhiteSpace($SuperadminPassword)) {
  $generatedSuperadminPassword = New-RandomSecret -Length 20
  if ($NonInteractive) {
    $SuperadminPassword = $generatedSuperadminPassword
  }
  else {
    $SuperadminPassword = Read-Value -Prompt "Superadmin password" -Default $generatedSuperadminPassword -Secret -Required
  }
}

$dashboardApiBase = "$PublicBaseUrl/api"
$webhookSecret = if ($BotMode -eq "webhook") { New-RandomSecret -Length 32 } else { "change-me-webhook-secret" }
$botPollingEnabled = [string]($BotMode -eq "polling")
$botPollingEnabled = $botPollingEnabled.ToLowerInvariant()
$botWebhookEnabled = [string]($BotMode -eq "webhook")
$botWebhookEnabled = $botWebhookEnabled.ToLowerInvariant()
$botWebhookUrl = if ($BotMode -eq "webhook") { "$PublicBaseUrl/api/bot/webhook/$webhookSecret" } else { "" }

$apiEnvPath = Join-Path $root "apps\api\.env"
$dashboardEnvPath = Join-Path $root "apps\dashboard\.env"

$apiEnv = @(
  "PORT=3000"
  "BOT_TOKEN=$BotToken"
  "BALE_API_BASE=https://tapi.bale.ai"
  "# Leave empty for direct Bale access. Set only if the server itself needs an outbound proxy."
  "BALE_HTTP_PROXY="
  "BOT_POLLING_ENABLED=$botPollingEnabled"
  "BOT_WEBHOOK_ENABLED=$botWebhookEnabled"
  "BOT_WEBHOOK_SECRET=$webhookSecret"
  "BOT_WEBHOOK_URL=$botWebhookUrl"
  "PUBLIC_BASE_URL=$PublicBaseUrl"
  ""
  "DB_URL=postgresql://revayatbot:$DbPassword@localhost:5432/revayatbot"
  "DB_SSL=false"
  "DB_SYNC=false"
  ""
  "JWT_SECRET=$JwtSecret"
  "JWT_EXPIRES_IN=7d"
  ""
  "SUPER_ADMIN_LOGIN=$SuperadminLogin"
  "SUPER_ADMIN_PASSWORD=$SuperadminPassword"
  "SUPER_ADMIN_NAME=$SuperadminName"
  ""
  "STORAGE_DRIVER=local"
  "STORAGE_PATH=./uploads"
  ""
  "OPENAI_API_KEY="
  "OPENAI_SUMMARY_MODEL=gpt-4.1-mini"
  "OPENAI_TRANSCRIPTION_MODEL=whisper-1"
  "# Example for whisper.cpp with safe wav normalization:"
  "# LOCAL_TRANSCRIPTION_COMMAND=ffmpeg -y -i {input} -ar 16000 -ac 1 {output_dir}/{input_base}.normalized.wav && /opt/whisper/main -m /opt/whisper/models/ggml-small.bin -f {output_dir}/{input_base}.normalized.wav -l {language} -otxt -of {output_dir}/{input_base}"
  "LOCAL_TRANSCRIPTION_COMMAND="
  "LOCAL_TRANSCRIPTION_TIMEOUT_MS=600000"
  ""
  "S3_REGION=us-east-1"
  "S3_ENDPOINT="
  "S3_BUCKET="
  "S3_ACCESS_KEY="
  "S3_SECRET_KEY="
  "S3_PUBLIC_BASE_URL="
)

$dashboardEnv = @(
  "VITE_API_BASE=$dashboardApiBase"
)

Write-LinesFile -Path $apiEnvPath -Lines $apiEnv
Write-LinesFile -Path $dashboardEnvPath -Lines $dashboardEnv

Write-Host ""
Write-Host "Configuration files created:" -ForegroundColor Green
Write-Host " - $apiEnvPath"
Write-Host " - $dashboardEnvPath"

if ($mode -eq "config") {
  Write-Host ""
  Write-Host "Config-only mode completed." -ForegroundColor Green
  Write-Host "Next steps:"
  Write-Host "  1. npm install"
  Write-Host "  2. npm run build"
  Write-Host "  3. npm run dev:api"
  Write-Host "  4. npm run dev:dashboard"
  exit 0
}

if (-not $NonInteractive) {
  $ServerHost = Read-Value -Prompt "Server host or IP" -Default $ServerHost -Required
  $ServerPort = [int](Read-Value -Prompt "SSH port" -Default "$ServerPort" -Required)
  $ServerUser = Read-Value -Prompt "SSH username" -Default $ServerUser -Required
  $ServerPassword = Read-Value -Prompt "SSH password" -Secret -Required

  if (-not $PSBoundParameters.ContainsKey("EnableTlsAutoprovision")) {
    $EnableTlsAutoprovision = Test-Yes -Prompt "Auto-provision HTTPS with certbot" -Default $true
  }
  if (-not $PSBoundParameters.ContainsKey("IncludeNodeModules")) {
    $IncludeNodeModules = Test-Yes -Prompt "Include node_modules inside the release bundle" -Default $false
  }
  if (-not $PSBoundParameters.ContainsKey("SkipWhisper")) {
    $SkipWhisper = -not (Test-Yes -Prompt "Install whisper.cpp on the server" -Default $true)
  }
}

if ([string]::IsNullOrWhiteSpace($ServerHost)) {
  throw "ServerHost is required for deploy mode."
}
if ([string]::IsNullOrWhiteSpace($ServerPassword)) {
  throw "ServerPassword is required for deploy mode."
}

Ensure-Tool -Name "npm.cmd"
Ensure-Tool -Name "plink.exe"
Ensure-Tool -Name "pscp.exe"

$deployScript = Join-Path $root "deploy\local-deploy.ps1"
$deployArgs = @(
  "-ExecutionPolicy", "Bypass",
  "-File", $deployScript,
  "-ServerHost", $ServerHost,
  "-Port", "$ServerPort",
  "-User", $ServerUser,
  "-Password", $ServerPassword,
  "-BotToken", $BotToken,
  "-PublicBaseUrl", $PublicBaseUrl,
  "-BotMode", $BotMode,
  "-DbPassword", $DbPassword,
  "-JwtSecret", $JwtSecret,
  "-SuperadminLogin", $SuperadminLogin,
  "-SuperadminPassword", $SuperadminPassword,
  "-SuperadminName", $SuperadminName
)

if ($EnableTlsAutoprovision) {
  $deployArgs += "-EnableTlsAutoprovision"
}
if ($IncludeNodeModules) {
  $deployArgs += "-IncludeNodeModules"
}
$deployArgs += if ($SkipWhisper) { "-InstallWhisper:`$false" } else { "-InstallWhisper" }

Write-Host ""
Write-Host "Starting remote deployment..." -ForegroundColor Cyan
& powershell.exe @deployArgs
if ($LASTEXITCODE -ne 0) {
  throw "Remote deployment failed."
}

Write-Host ""
Write-Host "Installer finished successfully." -ForegroundColor Green
Write-Host "Public URL: $PublicBaseUrl"
Write-Host "Superadmin login: $SuperadminLogin"
