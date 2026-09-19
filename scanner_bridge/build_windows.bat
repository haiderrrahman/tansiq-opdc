@echo off
echo ============================================
echo  OPDC Scanner Bridge - Windows Build Script
echo ============================================

:: Install dependencies
pip install flask flask-cors Pillow pywin32 pystray pyinstaller

:: Build single .exe with PyInstaller
pyinstaller ^
  --onefile ^
  --noconsole ^
  --name "OPDCScannerBridge" ^
  --icon "icon.ico" ^
  --add-data "icon.ico;." ^
  --hidden-import win32com.client ^
  --hidden-import win32com.server.policy ^
  --hidden-import pythoncom ^
  --hidden-import pystray ^
  --hidden-import PIL ^
  --hidden-import flask ^
  --hidden-import flask_cors ^
  main.py

echo.
echo Build complete! Find OPDCScannerBridge.exe in dist/
pause
