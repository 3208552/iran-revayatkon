param(
  [switch]$IncludeNodeModules
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$releaseDir = Join-Path $root "release"
$stagingDir = Join-Path $releaseDir "_bundle"
$tgzPath = Join-Path $releaseDir "server-bundle.tgz"
$zipPath = Join-Path $releaseDir "revayatbot-dist.zip"
$manifestPath = Join-Path $releaseDir "bundle-manifest.txt"

function Copy-Tree {
  param(
    [string]$Source,
    [string]$Destination
  )

  New-Item -ItemType Directory -Force -Path $Destination | Out-Null
  Copy-Item -Recurse -Force -Path (Join-Path $Source "*") -Destination $Destination
}

New-Item -ItemType Directory -Force -Path $releaseDir | Out-Null
if (Test-Path $stagingDir) {
  Remove-Item -Recurse -Force $stagingDir
}

New-Item -ItemType Directory -Force -Path $stagingDir | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $stagingDir "apps\api") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $stagingDir "apps\dashboard") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $stagingDir "deploy") | Out-Null

Copy-Item -Force (Join-Path $root "package.json") (Join-Path $stagingDir "package.json")
Copy-Item -Force (Join-Path $root "package-lock.json") (Join-Path $stagingDir "package-lock.json")
Copy-Item -Force (Join-Path $root "ecosystem.config.cjs") (Join-Path $stagingDir "ecosystem.config.cjs")

Copy-Tree (Join-Path $root "deploy") (Join-Path $stagingDir "deploy")
Copy-Item -Force (Join-Path $root "apps\api\package.json") (Join-Path $stagingDir "apps\api\package.json")
Copy-Item -Force (Join-Path $root "apps\api\.env.example") (Join-Path $stagingDir "apps\api\.env.example")
Copy-Tree (Join-Path $root "apps\api\dist") (Join-Path $stagingDir "apps\api\dist")

Copy-Item -Force (Join-Path $root "apps\dashboard\.env.example") (Join-Path $stagingDir "apps\dashboard\.env.example")
Copy-Tree (Join-Path $root "apps\dashboard\dist") (Join-Path $stagingDir "apps\dashboard\dist")

if ($IncludeNodeModules) {
  Copy-Tree (Join-Path $root "node_modules") (Join-Path $stagingDir "node_modules")
}

$manifestLines = @(
  "GeneratedAt: $(Get-Date -Format o)"
  "Root: $root"
  "Bundle: $tgzPath"
  "Zip: $zipPath"
  "IncludeNodeModules: $IncludeNodeModules"
  ""
  "Files:"
)

$manifestLines += Get-ChildItem -Recurse -File $stagingDir |
  ForEach-Object {
    $relative = $_.FullName.Substring($stagingDir.Length).TrimStart('\')
    "$relative`t$($_.Length)"
  }

Set-Content -Path $manifestPath -Value $manifestLines -Encoding utf8

if (Test-Path $tgzPath) {
  Remove-Item -Force $tgzPath
}
if (Test-Path $zipPath) {
  Remove-Item -Force $zipPath
}

tar -czf $tgzPath -C $stagingDir .
Compress-Archive -Path (Join-Path $stagingDir "*") -DestinationPath $zipPath

Write-Host "Release bundle created:"
Write-Host "  $tgzPath"
Write-Host "  $zipPath"
Write-Host "Manifest:"
Write-Host "  $manifestPath"
