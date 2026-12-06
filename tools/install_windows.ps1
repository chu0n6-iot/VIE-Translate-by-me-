# VIE-Translate — Windows One-Click Installer / Updater (No Git Required)
# Downloads the latest clean package from GitHub Releases (with main.zip fallback)
# and extracts to %USERPROFILE%\VIE-Translate-by-me- so your Extension ID & settings stay intact on update.

$ErrorActionPreference = "Stop"
$Repo = "chu0n6-iot/VIE-Translate-by-me-"
$TargetDir = Join-Path $env:USERPROFILE "VIE-Translate-by-me-"
$TempZip = Join-Path $env:TEMP "VIE-Translate-download.zip"
$TempExtract = Join-Path $env:TEMP ("VIE-Translate-extract-" + [guid]::NewGuid().ToString("N"))

Write-Host ""
Write-Host "====================================================" -ForegroundColor Yellow
Write-Host "  VIE-Translate (Translate Toad AI) - Setup / Update" -ForegroundColor Yellow
Write-Host "  Khong can Git - Cai dat & Cap nhat 1 cham" -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Yellow
Write-Host ""

$ReleaseUrl = "https://github.com/$Repo/releases/latest/download/VIE-Translate-latest.zip"
$MainZipUrl = "https://github.com/$Repo/archive/refs/heads/main.zip"

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$downloaded = $false
try {
  Write-Host "[1/3] Dang tai ma nguon moi nhat tu nhanh main (GitHub)..." -ForegroundColor Cyan
  Invoke-WebRequest -Uri $MainZipUrl -OutFile $TempZip -UseBasicParsing -TimeoutSec 45
  $downloaded = $true
} catch {
  Write-Host "      Khong tai duoc main.zip, chuyen sang ban dong goi VIE-Translate-latest.zip..." -ForegroundColor DarkYellow
}

if (-not $downloaded) {
  Write-Host "[1/3] Dang tai ban dong goi tu GitHub Releases..." -ForegroundColor Cyan
  Invoke-WebRequest -Uri $ReleaseUrl -OutFile $TempZip -UseBasicParsing -TimeoutSec 30
}

Write-Host "[2/3] Dang giai nen vao: $TargetDir" -ForegroundColor Cyan
New-Item -ItemType Directory -Path $TempExtract -Force | Out-Null
Expand-Archive -Path $TempZip -DestinationPath $TempExtract -Force

$ManifestFile = Get-ChildItem -Path $TempExtract -Filter "manifest.json" -Recurse | Select-Object -First 1
if (-not $ManifestFile) {
  throw "Khong tim thay manifest.json trong goi tai ve."
}
$SourceRoot = $ManifestFile.DirectoryName

if (-not (Test-Path $TargetDir)) {
  New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null
}

Copy-Item -Path (Join-Path $SourceRoot "*") -Destination $TargetDir -Recurse -Force

# Don dep cac file cu da hop nhat tu v2.0.0
foreach ($obsolete in @("popup\enhanced.html", "popup\language-options.js")) {
  $oldPath = Join-Path $TargetDir $obsolete
  if (Test-Path $oldPath) {
    Remove-Item -Path $oldPath -Force -ErrorAction SilentlyContinue
  }
}

Remove-Item -Path $TempZip -Force -ErrorAction SilentlyContinue
Remove-Item -Path $TempExtract -Recurse -Force -ErrorAction SilentlyContinue

# Tu dong bat dich vu Auto-Update ngam de moi push moi tren GitHub tu tai & tu nap nong!
$AutoUpdatePs1 = Join-Path $TargetDir "tools\auto_update_windows.ps1"
if (Test-Path $AutoUpdatePs1) {
  try {
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $AutoUpdatePs1 -TargetDir $TargetDir
  } catch {}
}

try { Set-Clipboard -Value $TargetDir } catch {}

Write-Host "[3/3] Hoan tat! Thu muc Extension da san sang (kem Auto-Update chay ngam):" -ForegroundColor Green
Write-Host "      $TargetDir (Da copy duong dan vao Clipboard)" -ForegroundColor White
Write-Host ""
Write-Host "Buoc tiep theo trong trinh duyet (Chrome / Edge / Brave / Opera GX / Coc Coc):" -ForegroundColor Yellow
Write-Host "  1. Mo trinh duyet va truy cap: chrome://extensions  (hoac opera://extensions)"
Write-Host "  2. Bat cong tac 'Developer mode' (Che do nha phat trien)"
Write-Host "  3. Neu cai lan dau: bam 'Load unpacked' -> Dan duong dan trong Clipboard -> Select Folder"
Write-Host "  4. Tu nay moi push moi tren GitHub se TU DONG keo ve & TU DONG nap nong ma khong can bam Reload!"
Write-Host ""
