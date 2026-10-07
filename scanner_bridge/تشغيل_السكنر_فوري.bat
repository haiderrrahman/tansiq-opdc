@echo off
chcp 65001 >nul
title تشغيل OPDC Scanner Bridge - مباشر
color 0B
cls
echo ========================================================
echo   تشغيل خدمة سكنر ويندوز المباشرة (OPDC Scanner Bridge)
echo   شركة توزيع المنتجات النفطية
echo ========================================================
echo.

set "TARGET_DIR=%LOCALAPPDATA%OPDCScannerBridge"
if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"

rem إيقاف أي عملية سابقة عالقة على المنفذ 8000
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr :8000 ^| findstr LISTENING') do (
    taskkill /F /PID %%a >nul 2>&1
)

if not exist "%TARGET_DIR%ScannerBridge.ps1" (
    echo [*] جاري إعداد ملفات السكنر لأول مرة...
    powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "[System.IO.File]::WriteAllText('%TARGET_DIR%ScannerBridge.ps1', [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('')), [System.Text.Encoding]::UTF8)"
)

rem تسجيل WIA COM DLL
regsvr32 /s "%SystemRoot%System32wiaaut.dll" >nul 2>&1
if exist "%SystemRoot%SysWOW64wiaaut.dll" regsvr32 /s "%SystemRoot%SysWOW64wiaaut.dll" >nul 2>&1

echo [*] جاري تشغيل خادم الماسح الضوئي (أبقِ هذه النافذة مفتوحة أثناء استخدام السكنر)...
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%TARGET_DIR%ScannerBridge.ps1"
pause
