@echo off
chcp 65001 >nul
title فحص اتصال سكنر الأرشفة - شركة توزيع المنتجات النفطية
color 0E
cls

echo ==============================================================================
echo     فحص واختبار اتصال خدمة ماسح الأرشفة (OPDC Scanner Bridge)
echo ==============================================================================
echo.

echo [*] جاري اختبار المنفذ 8000 وخدمة السكنر المحلية...
powershell -NoProfile -Command "try { $res = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/health' -TimeoutSec 3; Write-Host '[✓] الخدمة تعمل بنجاح!' -ForegroundColor Green; Write-Host ('الإصدار: ' + $res.version); Write-Host ('حالة السكنر WIA: ' + $res.wia); Write-Host ('الأجهزة المتصلة: ' + $res.count); $res.scanners | ForEach-Object { Write-Host ('  - ' + $_.name) -ForegroundColor Cyan } } catch { Write-Host '[X] تعذر الاتصال بالخدمة. تأكد من تشغيل ملف (تثبيت_برنامج_سكنر_الأرشفة.bat) أو (تشغيل_السكنر_فوري.bat).' -ForegroundColor Red }"

echo.
pause

