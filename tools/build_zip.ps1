# Package a clean VIE-Translate Chrome Extension ZIP locally (no dev/test clutter)
$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
$Manifest = Get-Content (Join-Path $RootDir "manifest.json") -Raw | ConvertFrom-Json
$Version = $Manifest.version
$OutDir = Join-Path $RootDir "dist"
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null

$ZipPath = Join-Path $OutDir "VIE-Translate-v$Version.zip"
$StageDir = Join-Path $env:TEMP ("vie-stage-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $StageDir -Force | Out-Null

$Items = @(
  "manifest.json", "LICENSE", "README.md", "CHANGELOG.md",
  "aistudio-helper.js", "aistudio-page-hook.js",
  "api", "assets", "background", "content", "popup", "tools", "utils"
)

foreach ($item in $Items) {
  $src = Join-Path $RootDir $item
  if (Test-Path $src) {
    Copy-Item -Path $src -Destination $StageDir -Recurse -Force
  }
}

if (Test-Path $ZipPath) { Remove-Item $ZipPath -Force }
Compress-Archive -Path (Join-Path $StageDir "*") -DestinationPath $ZipPath -Force
Remove-Item $StageDir -Recurse -Force
Write-Host "Built clean extension package: $ZipPath" -ForegroundColor Green
