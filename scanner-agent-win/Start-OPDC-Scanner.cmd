@echo off
REM OPDC Scan Agent v2.2 Launcher (Pure ASCII, Smart-App-Control Safe)
set "SCRIPT_DIR=%~dp0"
set "PS_FILE=%SCRIPT_DIR%OPDC-Scan-Agent.ps1"

if not exist "%PS_FILE%" (
    echo ERROR: OPDC-Scan-Agent.ps1 not found. Please extract the ZIP first!
    pause
    exit /b 1
)

echo Starting OPDC Scan Agent in background...
start "" /min powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%PS_FILE%"
timeout /t 2 /nobreak >nul
exit /b 0
