@echo off
chcp 65001 >nul 2>&1
title VIE-Translate - Kich hoat Tu Dong Cap Nhat GitHub
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0auto_update_windows.ps1"
echo.
pause
