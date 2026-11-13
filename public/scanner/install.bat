@echo off
setlocal
title OPDC Scanner Bridge - Install
echo ============================================================
echo   OPDC Scanner Bridge 3.0 - Install (Windows 7 / 8 / 10 / 11)
echo ============================================================
echo.
set "DEST=%LOCALAPPDATA%\OPDCScanner"
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"

echo [1/4] Removing the old scanner bridge (if any)...
del /f /q "%STARTUP%\OPDC_Scanner_Bridge.lnk" >nul 2>&1
del /f /q "%STARTUP%\OPDC_Scanner.vbs" >nul 2>&1
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-WmiObject Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.CommandLine -match 'ScannerBridge.ps1|OPDC_Scanner.ps1' } | ForEach-Object { $_.Terminate() | Out-Null }" >nul 2>&1
if exist "%LOCALAPPDATA%\OPDCScannerBridge" rmdir /s /q "%LOCALAPPDATA%\OPDCScannerBridge" >nul 2>&1

echo [2/4] Copying files...
if not exist "%DEST%" mkdir "%DEST%"
copy /y "%~dp0OPDC_Scanner.ps1" "%DEST%\OPDC_Scanner.ps1" >nul
if errorlevel 1 (
  echo ERROR: OPDC_Scanner.ps1 was not found next to this file. Extract the whole ZIP first.
  pause
  exit /b 1
)

echo [3/4] Enabling automatic start with Windows (hidden, no window)...
> "%DEST%\OPDC_Scanner.vbs" echo Set sh = CreateObject("WScript.Shell")
>> "%DEST%\OPDC_Scanner.vbs" echo sh.Run "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File ""%DEST%\OPDC_Scanner.ps1""", 0, False
copy /y "%DEST%\OPDC_Scanner.vbs" "%STARTUP%\OPDC_Scanner.vbs" >nul

echo [4/4] Starting the bridge now...
wscript.exe "%DEST%\OPDC_Scanner.vbs"
ping -n 4 127.0.0.1 >nul

powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = (New-Object Net.WebClient).DownloadString('http://127.0.0.1:47115/ping'); Write-Host ''; Write-Host 'SUCCESS: the scanner bridge is running.' -ForegroundColor Green } catch { Write-Host ''; Write-Host 'WARNING: the bridge did not answer yet. Restart the computer and try again.' -ForegroundColor Yellow }"
echo.
echo Done. Go back to the system and press "Scan" (سحب من السكنر).
echo The bridge starts automatically every time Windows starts.
pause
