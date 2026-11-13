@echo off
title OPDC Scanner Bridge - Test
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = (New-Object Net.WebClient).DownloadString('http://127.0.0.1:47115/health'); Write-Host 'Bridge is RUNNING:' -ForegroundColor Green; Write-Host $r } catch { Write-Host 'Bridge is NOT running. Run install.bat' -ForegroundColor Red }"
echo.
echo Log file: %LOCALAPPDATA%\OPDCScanner\bridge.log
pause
