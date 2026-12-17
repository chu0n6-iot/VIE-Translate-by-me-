# VIE-Translate - Windows Zero-Admin GitHub Auto-Updater & Background Bridge
# Usage:
#   1) One-liner setup in PowerShell:
#      irm https://raw.githubusercontent.com/chu0n6-iot/VIE-Translate-by-me-/main/tools/auto_update_windows.ps1 | iex
#   2) Or run locally via tools\enable_auto_update.bat
#   3) Daemon mode (started silently at login):
#      powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File tools\auto_update_windows.ps1 -Daemon -TargetDir "..."

param(
  [switch]$Daemon,
  [switch]$Uninstall,
  [string]$TargetDir = ""
)

$ErrorActionPreference = "Continue"
$Repo = "chu0n6-iot/VIE-Translate-by-me-"
$Branch = "main"
$Port = 18765
$StartupVbs = Join-Path ([Environment]::GetFolderPath("Startup")) "VIE-Translate-AutoUpdater.vbs"

function Stop-ExistingBridge {
  try {
    $conns = Get-NetTCPConnection -LocalAddress "127.0.0.1" -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
      if ($c.OwningProcess -and $c.OwningProcess -ne $PID) {
        Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
      }
    }
  } catch {}
}

if ($Uninstall) {
  Stop-ExistingBridge
  if (Test-Path $StartupVbs) {
    Remove-Item -Path $StartupVbs -Force -ErrorAction SilentlyContinue
  }
  Write-Host "[OK] Da tat va go bo VIE-Translate Auto-Update chay ngam." -ForegroundColor Green
  exit 0
}

function Find-ExtensionDirectory {
  param([string]$HintDir)
  if ($HintDir -and (Test-Path (Join-Path $HintDir "manifest.json"))) {
    return (Resolve-Path $HintDir).Path
  }
  if ($PSScriptRoot) {
    $parent = Split-Path -Parent $PSScriptRoot
    if ($parent -and (Test-Path (Join-Path $parent "manifest.json"))) {
      return (Resolve-Path $parent).Path
    }
  }

  # Scan Chromium/Opera GX/Chrome/Edge/Brave Preferences to find the exact unpacked extension path loaded by the user!
  $browserRoots = @(
    (Join-Path $env:APPDATA "Opera Software\Opera GX Stable"),
    (Join-Path $env:APPDATA "Opera Software\Opera Stable"),
    (Join-Path $env:LOCALAPPDATA "Google\Chrome\User Data"),
    (Join-Path $env:LOCALAPPDATA "Microsoft\Edge\User Data"),
    (Join-Path $env:LOCALAPPDATA "BraveSoftware\Brave-Browser\User Data"),
    (Join-Path $env:LOCALAPPDATA "CocCoc\Browser\User Data")
  )
  foreach ($bRoot in $browserRoots) {
    if (-not (Test-Path $bRoot)) { continue }
    $prefFiles = Get-ChildItem -Path $bRoot -Include "Preferences", "Secure Preferences" -Recurse -Depth 2 -ErrorAction SilentlyContinue
    foreach ($pf in $prefFiles) {
      try {
        $raw = Get-Content -Path $pf.FullName -Raw -Encoding UTF8 -ErrorAction SilentlyContinue
        if (-not $raw -or ($raw -notmatch "VIE-Translate")) { continue }
        $pathMatches = [regex]::Matches($raw, '"path"\s*:\s*"([^"]+)"')
        foreach ($m in $pathMatches) {
          $candidate = $m.Groups[1].Value -replace '\\\\', '\'
          $mf = Join-Path $candidate "manifest.json"
          if (Test-Path $mf) {
            $mfRaw = Get-Content -Path $mf -Raw -Encoding UTF8 -ErrorAction SilentlyContinue
            if ($mfRaw -match "VIE-Translate") {
              return (Resolve-Path $candidate).Path
            }
          }
        }
      } catch {}
    }
  }

  $commonDirs = @(
    (Join-Path $env:USERPROFILE "VIE-Translate-by-me-"),
    (Join-Path $env:USERPROFILE "Desktop\VIE-Translate-by-me-"),
    (Join-Path $env:USERPROFILE "Downloads\VIE-Translate-by-me-"),
    (Join-Path $env:USERPROFILE "Documents\VIE-Translate-by-me-")
  )
  foreach ($d in $commonDirs) {
    if (Test-Path (Join-Path $d "manifest.json")) {
      return (Resolve-Path $d).Path
    }
  }

  return (Join-Path $env:USERPROFILE "VIE-Translate-by-me-")
}

function Sync-ExtensionFolder {
  param([string]$Dir)
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $gitDir = Join-Path $Dir ".git"
  $gitExe = Get-Command git -ErrorAction SilentlyContinue
  $oldSha = ""
  $shaFile = Join-Path $Dir ".vie_synced_sha"
  if (Test-Path $shaFile) {
    $rawSha = Get-Content -Path $shaFile -Raw -ErrorAction SilentlyContinue
    if ($rawSha) { $oldSha = ([string]$rawSha).Trim() }
  }

  if ((Test-Path $gitDir) -and $gitExe) {
    try {
      if ((Test-Path (Join-Path $gitDir "rebase-merge")) -or (Test-Path (Join-Path $gitDir "rebase-apply"))) {
        & git -C $Dir rebase --abort 2>$null | Out-Null
      }
      $oldSha = ((& git -C $Dir rev-parse HEAD 2>$null) | Out-String).Trim()
      & git -C $Dir fetch origin $Branch 2>$null | Out-Null
      if ($LASTEXITCODE -ne 0) {
        return @{ ok = $false; mode = "git"; error = "Git fetch failed" }
      }
      $targetSha = ((& git -C $Dir rev-parse "origin/$Branch" 2>$null) | Out-String).Trim()
      if ($oldSha -and $targetSha -and ($oldSha -eq $targetSha)) {
        Set-Content -Path $shaFile -Value $targetSha -Encoding UTF8 -NoNewline -ErrorAction SilentlyContinue
        return @{ ok = $true; updated = $false; mode = "git"; oldSha = $oldSha; newSha = $targetSha }
      }
      & git -C $Dir merge --ff-only "origin/$Branch" 2>$null | Out-Null
      if ($LASTEXITCODE -ne 0) {
        & git -C $Dir pull --rebase --autostash origin $Branch 2>$null | Out-Null
        if ($LASTEXITCODE -ne 0) {
          & git -C $Dir rebase --abort 2>$null | Out-Null
          return @{ ok = $false; updated = $false; mode = "git"; conflict = $true; oldSha = $oldSha; newSha = $oldSha; error = "Git pull/rebase conflict; rebase aborted cleanly" }
        }
      }
      $newSha = ((& git -C $Dir rev-parse HEAD 2>$null) | Out-String).Trim()
      if ($newSha) {
        Set-Content -Path $shaFile -Value $newSha -Encoding UTF8 -NoNewline -ErrorAction SilentlyContinue
        return @{ ok = $true; updated = ($newSha -ne $oldSha); mode = "git"; oldSha = $oldSha; newSha = $newSha }
      }
      return @{ ok = $false; mode = "git"; error = "Git sync failed" }
    } catch {
      & git -C $Dir rebase --abort 2>$null | Out-Null
      return @{ ok = $false; mode = "git"; error = $_.Exception.Message }
    }
  }

  $remoteSha = ""
  try {
    $atom = Invoke-WebRequest -Uri "https://github.com/$Repo/commits/$Branch.atom?t=$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())" -UseBasicParsing -TimeoutSec 10
    if ($atom.Content -match "Commit/([0-9a-f]{40})") {
      $remoteSha = $Matches[1]
    }
  } catch {}

  if ($remoteSha -and $oldSha -and ($remoteSha -eq $oldSha) -and (Test-Path (Join-Path $Dir "manifest.json"))) {
    return @{ ok = $true; updated = $false; mode = "zip"; oldSha = $oldSha; newSha = $remoteSha }
  }

  $tempZip = Join-Path $env:TEMP ("vie_main_" + [guid]::NewGuid().ToString("N") + ".zip")
  $tempExt = Join-Path $env:TEMP ("vie_ext_" + [guid]::NewGuid().ToString("N"))
  try {
    Invoke-WebRequest -Uri "https://github.com/$Repo/archive/refs/heads/$Branch.zip?t=$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())" -OutFile $tempZip -UseBasicParsing -TimeoutSec 40
    New-Item -ItemType Directory -Path $tempExt -Force | Out-Null
    Expand-Archive -Path $tempZip -DestinationPath $tempExt -Force
    $mf = Get-ChildItem -Path $tempExt -Filter "manifest.json" -Recurse | Select-Object -First 1
    if (-not $mf) {
      return @{ ok = $false; error = "manifest.json missing in zip" }
    }
    if (-not (Test-Path $Dir)) {
      New-Item -ItemType Directory -Path $Dir -Force | Out-Null
    }
    Get-ChildItem -Path $mf.DirectoryName -Force | Where-Object { $_.Name -ne ".git" } | ForEach-Object {
      Copy-Item -Path $_.FullName -Destination $Dir -Recurse -Force
    }
    $newSha = if ($remoteSha) { $remoteSha } else { "zip_" + [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() }
    Set-Content -Path $shaFile -Value $newSha -Encoding UTF8 -NoNewline -ErrorAction SilentlyContinue
    return @{ ok = $true; updated = ($newSha -ne $oldSha); mode = "zip"; oldSha = $oldSha; newSha = $newSha }
  } catch {
    return @{ ok = $false; error = $_.Exception.Message }
  } finally {
    Remove-Item -Path $tempZip -Force -ErrorAction SilentlyContinue
    Remove-Item -Path $tempExt -Recurse -Force -ErrorAction SilentlyContinue
  }
}

$ExtDir = Find-ExtensionDirectory -HintDir $TargetDir

if ($Daemon) {
  # If a real Python 3 (not the Windows 11 Microsoft Store stub in WindowsApps) is installed, delegate to tools\auto_updater.py
  $pyScript = Join-Path $ExtDir "tools\auto_updater.py"
  if (Test-Path $pyScript) {
    $pyCmd = Get-Command python -ErrorAction SilentlyContinue
    if ($pyCmd -and $pyCmd.Source -and ($pyCmd.Source -notlike "*\WindowsApps\*")) {
      $pyValid = $false
      try {
        & $pyCmd.Source -c "import sys; sys.exit(0 if sys.version_info[0] >= 3 else 1)" 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { $pyValid = $true }
      } catch {}
      if ($pyValid) {
        & $pyCmd.Source $pyScript --dir $ExtDir --port $Port
        if ($LASTEXITCODE -eq 0) { exit 0 }
      }
    }
  }

  # Pure PowerShell fallback daemon (zero Python/Git needed, zero admin needed via loopback TcpListener!)
  $listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $Port)
  try {
    $listener.Start()
  } catch {
    exit 0
  }

  $lastPoll = [DateTime]::MinValue
  try {
    while ($true) {
      if (([DateTime]::UtcNow - $lastPoll).TotalSeconds -ge 45) {
        $lastPoll = [DateTime]::UtcNow
        Sync-ExtensionFolder -Dir $ExtDir | Out-Null
      }
      if (-not $listener.Pending()) {
        Start-Sleep -Milliseconds 250
        continue
      }
      $client = $listener.AcceptTcpClient()
      try {
        $stream = $client.GetStream()
        $stream.ReadTimeout = 2000
        $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::UTF8, $false, 4096, $true)
        $reqLine = $reader.ReadLine()
        if (-not $reqLine) { $client.Close(); continue }
        $parts = $reqLine.Split(" ")
        $method = $parts[0]
        $path = if ($parts.Length -gt 1) { $parts[1] } else { "/" }
        $origin = ""
        $hostHdr = ""
        $contentLen = 0
        $hasHeader = $false
        while ($true) {
          $line = $reader.ReadLine()
          if ([string]::IsNullOrEmpty($line)) { break }
          if ($line -match "^Origin:\s*(.+)$") { $origin = $Matches[1].Trim() }
          if ($line -match "^Host:\s*(.+)$") { $hostHdr = $Matches[1].Trim().ToLower() }
          if ($line -match "^Content-Length:\s*(\d+)$") { $contentLen = [int]$Matches[1] }
          if ($line -match "^X-VIE-Updater:\s*1$") { $hasHeader = $true }
        }
        if ($contentLen -gt 0) {
          $toDrain = [Math]::Min($contentLen, 65536)
          $drainBuf = New-Object char[] 4096
          $drained = 0
          while ($drained -lt $toDrain) {
            $chunk = $reader.Read($drainBuf, 0, [Math]::Min(4096, $toDrain - $drained))
            if ($chunk -le 0) { break }
            $drained += $chunk
          }
        }
        $allowedHost = $hostHdr -in @("127.0.0.1", "127.0.0.1:$Port", "localhost", "localhost:$Port")
        $allowedOrigin = (-not $origin) -or $origin.StartsWith("chrome-extension://") -or $origin.StartsWith("moz-extension://")
        $isTrustedCaller = $hasHeader -or $origin.StartsWith("chrome-extension://") -or $origin.StartsWith("moz-extension://")
        $status = "200 OK"
        $respObj = @{ ok = $true }
        if (-not $allowedHost) {
          $status = "403 Forbidden"
          $respObj = @{ ok = $false; error = "Forbidden host" }
        } elseif (-not $allowedOrigin) {
          $status = "403 Forbidden"
          $respObj = @{ ok = $false; error = "Forbidden origin" }
        } elseif ($method -eq "OPTIONS") {
          $respObj = @{ ok = $true }
        } elseif ($method -eq "GET" -and $path.StartsWith("/health")) {
          if (-not $isTrustedCaller) {
            $status = "403 Forbidden"
            $respObj = @{ ok = $false; error = "Missing X-VIE-Updater header or extension Origin" }
          } else {
            $shaFile = Join-Path $ExtDir ".vie_synced_sha"
            $rawCurSha = if (Test-Path $shaFile) { Get-Content -Path $shaFile -Raw -ErrorAction SilentlyContinue } else { "" }
            $curSha = if ($rawCurSha) { ([string]$rawCurSha).Trim() } else { "" }
            $respObj = @{ ok = $true; service = "vie-translate-ps-updater"; repoDir = $ExtDir; localSha = $curSha }
          }
        } elseif ($method -eq "POST" -and $path.StartsWith("/pull-update")) {
          if (-not $hasHeader) {
            $status = "403 Forbidden"
            $respObj = @{ ok = $false; error = "Missing header" }
          } else {
            $respObj = Sync-ExtensionFolder -Dir $ExtDir
          }
        } else {
          $status = "404 Not Found"
          $respObj = @{ ok = $false; error = "Not found" }
        }
        $jsonBytes = [System.Text.Encoding]::UTF8.GetBytes(($respObj | ConvertTo-Json -Compress))
        $cors = ""
        if ($origin.StartsWith("chrome-extension://") -or $origin.StartsWith("moz-extension://")) {
          $cors = "Access-Control-Allow-Origin: $origin`r`nAccess-Control-Allow-Headers: Content-Type, X-VIE-Updater`r`nAccess-Control-Allow-Methods: GET, POST, OPTIONS`r`nAccess-Control-Allow-Private-Network: true`r`n"
        }
        $hdr = "HTTP/1.1 $status`r`nContent-Type: application/json; charset=utf-8`r`nContent-Length: $($jsonBytes.Length)`r`nCache-Control: no-store`r`nConnection: close`r`n$cors`r`n"
        $hdrBytes = [System.Text.Encoding]::ASCII.GetBytes($hdr)
        $stream.Write($hdrBytes, 0, $hdrBytes.Length)
        $stream.Write($jsonBytes, 0, $jsonBytes.Length)
        $stream.Flush()
      } catch {} finally {
        $client.Close()
      }
    }
  } finally {
    $listener.Stop()
  }
  exit 0
}

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Yellow
Write-Host "  VIE-Translate - Kich hoat Tu Dong Cap Nhat GitHub 100%" -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Yellow
Write-Host "  Thu muc tien ich: $ExtDir" -ForegroundColor Cyan

Write-Host "[1/3] Dang keo ban push moi nhat tu GitHub main..." -ForegroundColor Cyan
$syncRes = Sync-ExtensionFolder -Dir $ExtDir
if (-not $syncRes.ok) {
  Write-Host "[!] Loi khi dong bo: $($syncRes.error)" -ForegroundColor Red
  exit 1
}

$localPs1 = Join-Path $ExtDir "tools\auto_update_windows.ps1"
if (-not (Test-Path $localPs1)) {
  New-Item -ItemType Directory -Path (Split-Path $localPs1) -Force | Out-Null
  Invoke-WebRequest -Uri "https://raw.githubusercontent.com/$Repo/$Branch/tools/auto_update_windows.ps1" -OutFile $localPs1 -UseBasicParsing
}

Write-Host "[2/3] Dang dang ky chay ngam tu dong khi bat may (0 cua so den)..." -ForegroundColor Cyan
$escapedPs1 = $localPs1.Replace('"', '""')
$escapedDir = $ExtDir.Replace('"', '""')
$vbsContent = @"
Set WshShell = CreateObject("WScript.Shell")
WshShell.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""$escapedPs1"" -Daemon -TargetDir ""$escapedDir""", 0, False
"@
Set-Content -Path $StartupVbs -Value $vbsContent -Encoding Unicode

Write-Host "[3/3] Dang khoi dong dich vu Auto-Sync tren 127.0.0.1:$Port..." -ForegroundColor Cyan
Stop-ExistingBridge
Start-Process -FilePath "wscript.exe" -ArgumentList "`"$StartupVbs`"" -WindowStyle Hidden
$bridgeReady = $false
for ($i = 0; $i -lt 6; $i++) {
  Start-Sleep -Milliseconds 500
  try {
    $probe = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/health" -Headers @{ "X-VIE-Updater" = "1" } -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
    if ($probe.StatusCode -eq 200) {
      $bridgeReady = $true
      break
    }
  } catch {}
}

Write-Host ""
if ($bridgeReady) {
  Write-Host "[OK] Dich vu Auto-Sync da san sang tai http://127.0.0.1:$Port" -ForegroundColor Green
} else {
  Write-Host "[i] Dich vu Auto-Sync dang khoi dong ngam (kiem tra lai tren popup sau vai giay)." -ForegroundColor Yellow
}
Write-Host "[HOAN TAT] Tu nay moi khi co push moi tren GitHub:" -ForegroundColor Green
Write-Host "  -> May tu dong keo code moi ve thu muc tien ich" -ForegroundColor White
Write-Host "  -> Tien ich tu dong Reload & tiem nong vao moi tab dang xem (khong can F5!)" -ForegroundColor White
Write-Host ""
