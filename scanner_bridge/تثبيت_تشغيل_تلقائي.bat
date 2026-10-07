@echo off
chcp 65001 >nul
title تثبيت OPDC Scanner Bridge - شركة توزيع المنتجات النفطية
color 0B
cls
echo ========================================================
echo   تثبيت وتفعيل خدمة سكنر ويندوز (OPDC Scanner Bridge)
echo   شركة توزيع المنتجات النفطية - قسم التنسيق والمتابعة
echo ========================================================
echo.
echo [*] جاري إعداد مجلد الخدمة...
set "TARGET_DIR=%LOCALAPPDATA%OPDCScannerBridge"
if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"

rem إيقاف أي عملية سابقة عالقة على المنفذ 8000
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr :8000 ^| findstr LISTENING') do (
    taskkill /F /PID %%a >nul 2>&1
)

echo [*] جاري استخراج وتثبيت كود الماسح الضوئي...
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "[System.IO.File]::WriteAllText('%TARGET_DIR%ScannerBridge.ps1', [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('')), [System.Text.Encoding]::UTF8)"

if not exist "%TARGET_DIR%ScannerBridge.ps1" (
    color 0C
    echo [X] فشل في إنشاء ملف الخدمة! تأكد من صلاحيات ويندوز.
    pause
    exit /b 1
)

rem تسجيل WIA COM DLL
regsvr32 /s "%SystemRoot%System32wiaaut.dll" >nul 2>&1
if exist "%SystemRoot%SysWOW64wiaaut.dll" regsvr32 /s "%SystemRoot%SysWOW64wiaaut.dll" >nul 2>&1

rem إنشاء اختصار في Startup لبدء التشغيل التلقائي مع ويندوز
set "STARTUP_VBS=%TEMP%create_scanner_shortcut.vbs"
echo Set oWS = WScript.CreateObject("WScript.Shell") > "%STARTUP_VBS%"
echo sLinkFile = oWS.SpecialFolders("Startup") ^& "OPDCScannerBridge.lnk" >> "%STARTUP_VBS%"
echo Set oLink = oWS.CreateShortcut(sLinkFile) >> "%STARTUP_VBS%"
echo oLink.TargetPath = "powershell.exe" >> "%STARTUP_VBS%"
echo oLink.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""%TARGET_DIR%ScannerBridge.ps1""" >> "%STARTUP_VBS%"
echo oLink.WorkingDirectory = "%TARGET_DIR%" >> "%STARTUP_VBS%"
echo oLink.Description = "OPDC Scanner Bridge Service" >> "%STARTUP_VBS%"
echo oLink.Save >> "%STARTUP_VBS%"
cscript /nologo "%STARTUP_VBS%" >nul 2>&1
del "%STARTUP_VBS%" >nul 2>&1

rem إنشاء ملف تشغيل يدوي على سطح المكتب
set "DESKTOP_VBS=%TEMP%create_desktop_shortcut.vbs"
echo Set oWS = WScript.CreateObject("WScript.Shell") > "%DESKTOP_VBS%"
echo sLinkFile = oWS.SpecialFolders("Desktop") ^& "تشغيل سكنر OPDC.lnk" >> "%DESKTOP_VBS%"
echo Set oLink = oWS.CreateShortcut(sLinkFile) >> "%DESKTOP_VBS%"
echo oLink.TargetPath = "powershell.exe" >> "%DESKTOP_VBS%"
echo oLink.Arguments = "-NoProfile -ExecutionPolicy Bypass -File ""%TARGET_DIR%ScannerBridge.ps1""" >> "%DESKTOP_VBS%"
echo oLink.WorkingDirectory = "%TARGET_DIR%" >> "%DESKTOP_VBS%"
echo oLink.Description = "تشغيل خدمة سكنر OPDC" >> "%DESKTOP_VBS%"
echo oLink.Save >> "%DESKTOP_VBS%"
cscript /nologo "%DESKTOP_VBS%" >nul 2>&1
del "%DESKTOP_VBS%" >nul 2>&1

echo [*] جاري تشغيل الخدمة الآن في الخلفية...
start "OPDC Scanner Service" /b powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%TARGET_DIR%ScannerBridge.ps1"

timeout /t 2 >nul 2>&1

color 0A
echo.
echo ========================================================
echo   [✓] تم التثبيت والتشغيل بنجاح!
echo ========================================================
echo   - الخدمة تعمل الآن في الخلفية على: http://127.0.0.1:8000
echo   - تم تفعيل التشغيل التلقائي عند فتح الكمبيوتر.
echo   - تم وضع اختصار على سطح المكتب (تشغيل سكنر OPDC).
echo.
echo   يمكنك الآن العودة للمتصفح وسحب المستندات مباشرة عبر السكنر!
echo ========================================================
echo.
pause
