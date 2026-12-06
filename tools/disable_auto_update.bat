@echo off
chcp 65001 >nul 2>&1
title VIE-Translate - Tat Tu Dong Cap Nhat Chay Ngam
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0auto_update_windows.ps1" -Uninstall
echo.
pause
