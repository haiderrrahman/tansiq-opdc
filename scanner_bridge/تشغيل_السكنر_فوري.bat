@echo off
chcp 65001 >nul
title OPDC Scanner Bridge
echo ========================================================
echo   OPDC Scanner Bridge - تشغيل خدمة ربط الماسح الضوئي
echo   وزارة النفط - شركة توزيع المنتجات النفطية
echo ========================================================
echo.
echo جاري بدء تشغيل الخدمة المحلية...
echo المنفذ: http://127.0.0.1:8000
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0ScannerBridge.ps1"
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo حدث خطأ أثناء تشغيل PowerShell. يرجى التأكد من تشغيل ويندوز 10 أو 11.
    pause
)
