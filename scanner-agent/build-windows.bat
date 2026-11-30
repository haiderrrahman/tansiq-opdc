@echo off
chcp 65001 >nul
echo ===================================================
echo   بناء أداة السكنر المحلي — OPDC Scan Agent v2.0
echo ===================================================
echo.

where dotnet >nul 2>nul
if %ERRORLEVEL% neq 0 (
    echo [خطأ] لم يتم العثور على .NET 8 SDK على هذا الجهاز.
    echo نزّل .NET 8 SDK من: https://dotnet.microsoft.com/download/dotnet/8.0
    pause
    exit /b 1
)

echo [1/3] استعادة الحزم وبناء النسخة المستقلة (win-x64 + NAPS2.Sdk + Win32 TWAIN Worker)...
dotnet publish "%~dp0OPDC.ScanAgent.csproj" -c Release -r win-x64 --self-contained true -o "%~dp0dist\win-x64"
if %ERRORLEVEL% neq 0 (
    echo [خطأ] فشل البناء. راجع الرسالة أعلاه.
    pause
    exit /b 1
)

echo [2/3] ضغط الحزمة في public\scanner\OPDC-Scan-Agent-Win64.zip ...
if not exist "%~dp0..\public\scanner" mkdir "%~dp0..\public\scanner"
powershell -NoProfile -Command "Compress-Archive -Path '%~dp0dist\win-x64\*' -DestinationPath '%~dp0..\public\scanner\OPDC-Scan-Agent-Win64.zip' -Force"

echo [3/3] اكتمل البناء بنجاح!
echo   - الملفات الجاهزة: %~dp0dist\win-x64\OPDC-Scan-Agent.exe
echo   - الحزمة للموقع:  %~dp0..\public\scanner\OPDC-Scan-Agent-Win64.zip
echo.
pause
