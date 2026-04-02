param(
  [string]$TunnelName = "revayat-managed-split",
  [string]$ServerPublicKey = "",
  [string]$PresharedKey = "",
  [string]$Endpoint = "",
  [string]$Address = "10.66.66.2/32",
  [string]$AllowedIPs = "10.66.66.1/32",
  [string]$Dns = "1.1.1.1,1.0.0.1",
  [switch]$GenerateOnly,
  [switch]$InstallService,
  [switch]$StartAfterInstall
)

$ErrorActionPreference = "Stop"

function Require-Tool {
  param([string]$Name)
  $command = Get-Command $Name -ErrorAction Stop
  $command.Source
}

if (-not $GenerateOnly -and [string]::IsNullOrWhiteSpace($ServerPublicKey)) {
  throw "ServerPublicKey is required."
}
if (-not $GenerateOnly -and [string]::IsNullOrWhiteSpace($PresharedKey)) {
  throw "PresharedKey is required."
}
if (-not $GenerateOnly -and [string]::IsNullOrWhiteSpace($Endpoint)) {
  throw "Endpoint is required. Example: 65.109.210.185:51820"
}

$wg = Require-Tool "wg.exe"
$wireguard = Require-Tool "wireguard.exe"

$outputDir = Join-Path $PSScriptRoot "generated"
New-Item -ItemType Directory -Force -Path $outputDir | Out-Null

$privateKeyPath = Join-Path $outputDir "${TunnelName}.private.key"
$publicKeyPath = Join-Path $outputDir "${TunnelName}.public.key"
$configPath = Join-Path $outputDir "${TunnelName}.conf"

if (-not (Test-Path $privateKeyPath)) {
  $privateKey = & $wg genkey
  Set-Content -Path $privateKeyPath -Value $privateKey -NoNewline
}
else {
  $privateKey = (Get-Content -Path $privateKeyPath -Raw).Trim()
}

if (-not (Test-Path $publicKeyPath)) {
  $privateKey | & $wg pubkey | Set-Content -Path $publicKeyPath -NoNewline
}
$publicKey = (Get-Content -Path $publicKeyPath -Raw).Trim()

if ($GenerateOnly) {
  Write-Host "Client public key: $publicKey"
  Write-Host "Client private key file: $privateKeyPath"
  Write-Host "No config written because -GenerateOnly was requested."
  exit 0
}

$config = @"
[Interface]
PrivateKey = $privateKey
Address = $Address
DNS = $Dns

[Peer]
PublicKey = $ServerPublicKey
PresharedKey = $PresharedKey
AllowedIPs = $AllowedIPs
Endpoint = $Endpoint
PersistentKeepalive = 25
"@

Set-Content -Path $configPath -Value $config -Encoding ascii

Write-Host "Tunnel config written to: $configPath"
Write-Host "Client public key: $publicKey"

if ($InstallService) {
  $serviceConfig = $configPath
  Start-Process -FilePath $wireguard -Verb RunAs -Wait -ArgumentList "/installtunnelservice", "`"$serviceConfig`""
  if ($StartAfterInstall) {
    $serviceName = "WireGuardTunnel`$$TunnelName"
    Start-Service -Name $serviceName
  }
  Write-Host "Tunnel service installed for $TunnelName."
}
