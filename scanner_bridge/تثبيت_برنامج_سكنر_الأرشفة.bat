@echo off
chcp 65001 >nul
title تثبيت برنامج ربط ماسح الأرشفة - شركة توزيع المنتجات النفطية
color 0B
cls

echo ==============================================================================
echo     برنامج تثبيت وتهيئة ماسح الأرشفة الإلكتروني (OPDC Scanner Bridge)
echo     شركة توزيع المنتجات النفطية - قسم التنسيق والمتابعة المركزي
echo ==============================================================================
echo.

:: 1. التحقق من صلاحيات المسؤول وطلب الترقية التلقائية إذا لزم الأمر
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [*] جاري طلب صلاحيات المسؤول (Administrator) لتثبيت الخدمة وقواعد الجدار الناري...
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b
)

:: 2. إعداد مجلد التثبيت الرئيسي
set "INSTALL_DIR=%LOCALAPPDATA%\OPDCScannerBridge"
echo [*] مجلد التثبيت: %INSTALL_DIR%
if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%"

:: 3. إيقاف أي خدمة قديمة أو عملية عالقة على المنفذ 8000
echo [*] فحص وتحرير المنفذ 8000...
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr :8000 ^| findstr LISTENING') do (
    taskkill /F /PID %%a >nul 2>&1
)

:: 4. نسخ ملفات المحرك البرمجي
echo [*] نسخ محرك ربط الماسح الضوئي...
if exist "%~dp0ScannerBridge.ps1" (
    copy /y "%~dp0ScannerBridge.ps1" "%INSTALL_DIR%\ScannerBridge.ps1" >nul
) else (
    echo [!] جاري تحميل أحدث نسخة من ملف المحرك...
    powershell -NoProfile -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; (New-Object Net.WebClient).DownloadFile('https://tansiq.online/ScannerBridge.ps1', '%INSTALL_DIR%\ScannerBridge.ps1')"
)

if not exist "%INSTALL_DIR%\ScannerBridge.ps1" (
    color 0C
    echo [X] تعذر استخراج ملف الخدمة! يرجى التأكد من صلاحيات المجلد.
    pause
    exit /b 1
)

:: 5. إعداد جدار حماية ويندوز (Windows Firewall) للسماح بالاتصال المحلي
echo [*] ضبط جدار حماية ويندوز للسماح بالاتصال على المنفذ 8000...
netsh advfirewall firewall delete rule name="OPDC Scanner Bridge" >nul 2>&1
netsh advfirewall firewall add rule name="OPDC Scanner Bridge" dir=in action=allow protocol=TCP localport=8000 profile=any >nul 2>&1

:: 6. تسجيل مكتبة WIA COM الخاصة بالماسح الضوئي في ويندوز
echo [*] تسجيل مكتبات التعرف على الماسح الضوئي (WIA COM)...
if exist "%SystemRoot%\System32\wiaaut.dll" regsvr32 /s "%SystemRoot%\System32\wiaaut.dll" >nul 2>&1
if exist "%SystemRoot%\SysWOW64\wiaaut.dll" regsvr32 /s "%SystemRoot%\SysWOW64\wiaaut.dll" >nul 2>&1

:: 7. إنشاء سكربت التشغيل الصامت في الخلفية
set "VBS_LAUNCHER=%INSTALL_DIR%\RunHidden.vbs"
(
echo Set WshShell = CreateObject("WScript.Shell"^)
echo WshShell.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ ^& "%INSTALL_DIR%\ScannerBridge.ps1""" , 0, False
) > "%VBS_LAUNCHER%"

:: 8. تفعيل التشغيل التلقائي مع فتح جهاز الكمبيوتر (Startup)
echo [*] تفعيل بدء التشغيل التلقائي مع ويندوز...
set "STARTUP_DIR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "SHORTCUT_VBS=%TEMP%\CreateStartup_%RANDOM%.vbs"
(
echo Set oWS = WScript.CreateObject("WScript.Shell"^)
echo sLinkFile = "%STARTUP_DIR%\OPDC_Scanner_Bridge.lnk"
echo Set oLink = oWS.CreateShortcut(sLinkFile^)
echo oLink.TargetPath = "wscript.exe"
echo oLink.Arguments = """%VBS_LAUNCHER%"""
echo oLink.WorkingDirectory = "%INSTALL_DIR%"
echo oLink.Description = "خدمة سكنر الأرشفة - شركة توزيع المنتجات النفطية"
echo oLink.Save
) > "%SHORTCUT_VBS%"
cscript /nologo "%SHORTCUT_VBS%" >nul 2>&1
del /f /q "%SHORTCUT_VBS%" >nul 2>&1

:: 9. إنشاء اختصار مباشر على سطح المكتب
echo [*] إنشاء اختصار على سطح المكتب...
set "DESKTOP_VBS=%TEMP%\CreateDesktop_%RANDOM%.vbs"
(
echo Set oWS = WScript.CreateObject("WScript.Shell"^)
echo sLinkFile = oWS.SpecialFolders("Desktop"^) ^& "\تشغيل ماسح الأرشفة OPDC.lnk"
echo Set oLink = oWS.CreateShortcut(sLinkFile^)
echo oLink.TargetPath = "powershell.exe"
echo oLink.Arguments = "-NoProfile -ExecutionPolicy Bypass -File """ ^& "%INSTALL_DIR%\ScannerBridge.ps1"""
echo oLink.WorkingDirectory = "%INSTALL_DIR%"
echo oLink.Description = "تشغيل خدمة سكنر الأرشفة OPDC"
echo oLink.Save
) > "%DESKTOP_VBS%"
cscript /nologo "%DESKTOP_VBS%" >nul 2>&1
del /f /q "%DESKTOP_VBS%" >nul 2>&1

:: 10. إنشاء أداة إلغاء التثبيت النظيفة
set "UNINSTALL_BAT=%INSTALL_DIR%\إلغاء_التثبيت_Uninstall.bat"
(
echo @echo off
echo chcp 65001 ^>nul
echo title إلغاء تثبيت OPDC Scanner Bridge
echo echo [*] جاري إيقاف الخدمة وإزالة الاختصارات...
echo for /f "tokens=5" %%%%a in ('netstat -aon 2^^^>nul ^^^| findstr :8000 ^^^| findstr LISTENING'^) do taskkill /F /PID %%%%a ^>nul 2^>^&1
echo del /f /q "%STARTUP_DIR%\OPDC_Scanner_Bridge.lnk" ^>nul 2^>^&1
echo del /f /q "%%USERPROFILE%%\Desktop\تشغيل ماسح الأرشفة OPDC.lnk" ^>nul 2^>^&1
echo netsh advfirewall firewall delete rule name="OPDC Scanner Bridge" ^>nul 2^>^&1
echo echo [✓] تم إلغاء التثبيت بنجاح.
echo pause
) > "%UNINSTALL_BAT%"

:: 11. تشغيل الخدمة فوراً في الخلفية
echo [*] جاري تشغيل الخدمة الآن...
wscript.exe "%VBS_LAUNCHER%"

timeout /t 2 >nul 2>&1

:: 12. التحقق النهائي من أن الخدمة تعمل على المنفذ 8000
netstat -aon | findstr :8000 | findstr LISTENING >nul 2>&1
if %errorLevel% equ 0 (
    color 0A
    echo.
    echo ==============================================================================
    echo   [✓] تم اكتمال التثبيت والتشغيل بنجاح تام!
    echo ==============================================================================
    echo   • الخدمة تعمل الآن بنجاح في الخلفية على المنفذ (8000).
    echo   • تم تفعيل التشغيل التلقائي الدائم عند فتح الحاسوب.
    echo   • تم وضع اختصار مباشر على سطح المكتب باسم (تشغيل ماسح الأرشفة OPDC).
    echo   • يمكنك الآن الرجوع لنظام الأرشفة في المتصفح والضغط على زر "سحب من السكنر".
    echo ==============================================================================
    echo.
    powershell -NoProfile -Command "[System.Reflection.Assembly]::LoadWithPartialName('System.Windows.Forms'); [System.Windows.Forms.MessageBox]::Show('تم تثبيت وتشغيل برنامج ماسح الأرشفة OPDC بنجاح!`nالبرنامج يعمل الآن تلقائياً وجاهز لسحب المستندات في النظام.', 'شركة توزيع المنتجات النفطية', [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Information)" >nul 2>&1
) else (
    color 0E
    echo.
    echo [!] تم التثبيت، ولكن قد يستغرق بدء الخدمة بضع ثوانٍ إضافية.
    echo يمكنك تشغيل الاختصار الموجود على سطح المكتب يدparamوياً إذا لزم الأمر.
)

echo.
pause

