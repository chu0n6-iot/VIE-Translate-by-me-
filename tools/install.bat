@echo off
chcp 65001 >nul 2>&1
title VIE-Translate (Translate Toad AI) - Installer & Updater (No Git)
echo Dang khoi chay trinh cai dat / cap nhat VIE-Translate...
set "VIE_TOOLS_DIR=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s = Join-Path $env:VIE_TOOLS_DIR 'install_windows.ps1'; if (Test-Path -LiteralPath $s) { & $s } else { irm 'https://raw.githubusercontent.com/chu0n6-iot/VIE-Translate-by-me-/main/tools/install_windows.ps1' | iex }"
pause
