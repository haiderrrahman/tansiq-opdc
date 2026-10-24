@echo off
chcp 65001 >nul
title تثبيت OPDC Scanner Bridge - تشغيل تلقائي
color 0A
cls
echo ========================================================
echo   تثبيت خدمة سكنر ويندوز التلقائي (OPDC Scanner Bridge)
echo   شركة توزيع المنتجات النفطية - قسم التنسيق والمتابعة
echo ========================================================
echo.

set "TARGET_DIR=%LOCALAPPDATA%\OPDCScannerBridge"
if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"

if exist "%~dp0ScannerBridge.ps1" (
    copy /y "%~dp0ScannerBridge.ps1" "%TARGET_DIR%\ScannerBridge.ps1" >nul
) else (
    echo [*] جاري إعداد ملف السكنر المحلي...
    powershell -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; (New-Object Net.WebClient).DownloadFile('https://tansiq.vercel.app/ScannerBridge.ps1', '%TARGET_DIR%\ScannerBridge.ps1')"
)

copy /y "%~dp0Start_Scanner_Now.bat" "%TARGET_DIR%\Start_Scanner_Now.bat" >nul 2>&1

rem إضافة اختصار في مجلد بدء تشغيل ويندوز Startup
set "STARTUP_DIR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "SHORTCUT_VBS=%TEMP%\CreateShortcut_%RANDOM%.vbs"

echo Set oWS = WScript.CreateObject("WScript.Shell") > "%SHORTCUT_VBS%"
echo sLinkFile = "%STARTUP_DIR%\OPDCScannerBridge.lnk" >> "%SHORTCUT_VBS%"
echo Set oLink = oWS.CreateShortcut(sLinkFile) >> "%SHORTCUT_VBS%"
echo oLink.TargetPath = "powershell.exe" >> "%SHORTCUT_VBS%"
echo oLink.Arguments = "-ExecutionPolicy Bypass -WindowStyle Hidden -File """ ^& "%TARGET_DIR%\ScannerBridge.ps1" ^& """" >> "%SHORTCUT_VBS%"
echo oLink.Description = "OPDC Scanner Bridge Service" >> "%SHORTCUT_VBS%"
echo oLink.WorkingDirectory = "%TARGET_DIR%" >> "%SHORTCUT_VBS%"
echo oLink.Save >> "%SHORTCUT_VBS%"

cscript /nologo "%SHORTCUT_VBS%"
if exist "%SHORTCUT_VBS%" del /f /q "%SHORTCUT_VBS%"

echo.
echo [✓] تم تثبيت خدمة السكنر بنجاح!
echo [✓] ستعمل الخدمة تلقائياً مع بدء تشغيل ويندوز في الخلفية.
echo.
echo [*] جاري تشغيل الخدمة الآن فوراً...
start "" powershell.exe -ExecutionPolicy Bypass -NoProfile -File "%TARGET_DIR%\ScannerBridge.ps1"
echo [✓] اكتمل الإعداد. يمكنك إغلاق هذه النافذة الآن.
pause
