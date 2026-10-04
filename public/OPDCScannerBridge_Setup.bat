@echo off
chcp 65001 >nul
title تثبيت OPDC Scanner Bridge
echo ========================================================
echo   تثبيت OPDC Scanner Bridge في بدء تشغيل ويندوز (Startup)
echo   شركة توزيع المنتجات النفطية
echo ========================================================
echo.
set "TARGET_DIR=%LOCALAPPDATA%\OPDCScannerBridge"
if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"

copy /Y "%~dp0ScannerBridge.ps1" "%TARGET_DIR%\" >nul
copy /Y "%~dp0تشغيل_السكنر_فوري.bat" "%TARGET_DIR%\" >nul

set "STARTUP_VBS=%TEMP%\create_shortcut.vbs"
echo Set oWS = WScript.CreateObject("WScript.Shell") > "%STARTUP_VBS%"
echo sLinkFile = oWS.SpecialFolders("Startup") ^& "\OPDCScannerBridge.lnk" >> "%STARTUP_VBS%"
echo Set oLink = oWS.CreateShortcut(sLinkFile) >> "%STARTUP_VBS%"
echo oLink.TargetPath = "powershell.exe" >> "%STARTUP_VBS%"
echo oLink.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File ""%TARGET_DIR%\ScannerBridge.ps1""" >> "%STARTUP_VBS%"
echo oLink.WorkingDirectory = "%TARGET_DIR%" >> "%STARTUP_VBS%"
echo oLink.Description = "OPDC Scanner Bridge Service" >> "%STARTUP_VBS%"
echo oLink.Save >> "%STARTUP_VBS%"

cscript /nologo "%STARTUP_VBS%"
del "%STARTUP_VBS%" >nul 2>&1

echo [OK] تم التثبيت بنجاح! ستبدأ الخدمة تلقائياً في الخلفية عند كل تشغيل للحاسوب.
echo.
echo جاري تشغيل الخدمة الآن فوراً...
start /b powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%TARGET_DIR%\ScannerBridge.ps1"
echo [OK] الخدمة تعمل الآن على http://127.0.0.1:8000
echo.
pause
