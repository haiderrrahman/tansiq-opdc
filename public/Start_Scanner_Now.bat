@echo off
chcp 65001 >nul
title تشغيل OPDC Scanner Bridge - مباشر
color 0B
cls
echo ========================================================
echo   تشغيل خدمة سكنر ويندوز المباشرة (OPDC Scanner Bridge)
echo   شركة توزيع المنتجات النفطية - قسم التنسيق والمتابعة
echo ========================================================
echo.

set "TARGET_DIR=%LOCALAPPDATA%\OPDCScannerBridge"
if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"

rem إيقاف أي عملية سابقة عالقة على المنفذ 8000
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr :8000 ^| findstr LISTENING') do (
    taskkill /F /PID %%a >nul 2>&1
)

if exist "%~dp0ScannerBridge.ps1" (
    copy /y "%~dp0ScannerBridge.ps1" "%TARGET_DIR%\ScannerBridge.ps1" >nul
) else (
    if not exist "%TARGET_DIR%\ScannerBridge.ps1" (
        echo [*] جاري إعداد ملف السكنر المحلي...
        powershell -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; (New-Object Net.WebClient).DownloadFile('https://tansiq.vercel.app/ScannerBridge.ps1', '%TARGET_DIR%\ScannerBridge.ps1')"
    )
)

echo [*] جاري تشغيل خادم السكنر المباشر لويندوز...
echo [*] اترك هذه النافذة مفتوحة أثناء استخدام السكنر في النظام.
echo.
powershell.exe -ExecutionPolicy Bypass -NoProfile -File "%TARGET_DIR%\ScannerBridge.ps1"

pause
