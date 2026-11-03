@echo off
chcp 65001 >nul
title تشغيل سكنر الأرشفة - شركة توزيع المنتجات النفطية
color 0B
cls

echo ==============================================================================
echo     تشغيل خدمة ماسح الأرشفة المباشر (OPDC Scanner Bridge)
echo     شركة توزيع المنتجات النفطية - قسم التنسيق والمتابعة المركزي
echo ==============================================================================
echo.

set "TARGET_DIR=%LOCALAPPDATA%\OPDCScannerBridge"
if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"

:: إيقاف أي عملية سابقة عالقة
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr :8000 ^| findstr LISTENING') do (
    taskkill /F /PID %%a >nul 2>&1
)

if exist "%~dp0ScannerBridge.ps1" (
    copy /y "%~dp0ScannerBridge.ps1" "%TARGET_DIR%\ScannerBridge.ps1" >nul
)

echo [*] جاري تشغيل خادم السكنر المحلي على المنفذ 8000...
echo [*] اترك هذه النافذة مفتوحة أثناء استخدام السكنر والأرشفة في المتصفح.
echo.

powershell.exe -ExecutionPolicy Bypass -NoProfile -File "%TARGET_DIR%\ScannerBridge.ps1"

pause
