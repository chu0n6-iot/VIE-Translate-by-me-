@echo off
title VIE-Translate (Translate Toad AI) - Installer & Updater (No Git)
echo Dang khoi chay trinh cai dat / cap nhat VIE-Translate...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$s = Join-Path '%~dp0' 'install_windows.ps1'; if (Test-Path $s) { & $s } else { irm 'https://raw.githubusercontent.com/chu0n6-iot/VIE-Translate-by-me-/main/tools/install_windows.ps1' | iex }"
pause
