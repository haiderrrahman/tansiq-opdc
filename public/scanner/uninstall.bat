@echo off
title OPDC Scanner Bridge - Uninstall
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
del /f /q "%STARTUP%\OPDC_Scanner.vbs" >nul 2>&1
del /f /q "%STARTUP%\OPDC_Scanner_Bridge.lnk" >nul 2>&1
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-WmiObject Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.CommandLine -match 'ScannerBridge.ps1|OPDC_Scanner.ps1' } | ForEach-Object { $_.Terminate() | Out-Null }" >nul 2>&1
rmdir /s /q "%LOCALAPPDATA%\OPDCScanner" >nul 2>&1
rmdir /s /q "%LOCALAPPDATA%\OPDCScannerBridge" >nul 2>&1
echo The OPDC scanner bridge was removed.
pause
