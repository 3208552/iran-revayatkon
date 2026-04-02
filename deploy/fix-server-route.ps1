param(
  [string]$ServerHost = "your-server-host",
  [switch]$Remove
)

$ErrorActionPreference = "Stop"

function Test-IsAdministrator {
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
  $principal = New-Object Security.Principal.WindowsPrincipal($identity)
  return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

if (-not (Test-IsAdministrator)) {
  throw "This script must run as Administrator."
}

$gatewayConfig = Get-NetIPConfiguration |
  Where-Object {
    $_.IPv4DefaultGateway -and
    $_.IPv4Address -and
    $_.InterfaceAlias -notlike "*HotspotShield*"
  } |
  Select-Object -First 1

if (-not $gatewayConfig) {
  throw "No non-VPN IPv4 gateway was found."
}

$interfaceIndex = $gatewayConfig.InterfaceIndex
$gateway = $gatewayConfig.IPv4DefaultGateway.NextHop
$mask = "255.255.255.255"

if ($Remove) {
  route delete $ServerHost | Out-Host
  Write-Host "Removed any explicit route for $ServerHost"
  exit 0
}

route delete $ServerHost | Out-Null 2>$null
route add $ServerHost mask $mask $gateway metric 1 if $interfaceIndex | Out-Host
Write-Host "Pinned $ServerHost through interface '$($gatewayConfig.InterfaceAlias)' via gateway $gateway"
