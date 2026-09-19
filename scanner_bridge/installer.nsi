; OPDC Scanner Bridge Installer (NSIS Script)
; Builds a one-click Windows installer
; Requires: NSIS (https://nsis.sourceforge.io)

!define APP_NAME "OPDC Scanner Bridge"
!define APP_VERSION "1.0.0"
!define APP_EXE "OPDCScannerBridge.exe"
!define INSTALL_DIR "$PROGRAMFILES64\OPDCScannerBridge"
!define PUBLISHER "OPDC - Oil Products Distribution Company"
!define UNINSTALLER "Uninstall_OPDCScannerBridge.exe"

Name "${APP_NAME} v${APP_VERSION}"
OutFile "OPDCScannerBridge_Setup.exe"
InstallDir "${INSTALL_DIR}"
InstallDirRegKey HKLM "Software\${APP_NAME}" ""
RequestExecutionLevel admin
SetCompressor /SOLID lzma

; Modern UI
!include "MUI2.nsh"
!define MUI_ABORTWARNING
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Arabic"

Section "Main" SecMain
  SetOutPath "$INSTDIR"
  
  ; Copy main executable
  File "dist\${APP_EXE}"
  
  ; Add to Windows startup (run on boot)
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" \
    "${APP_NAME}" '"$INSTDIR\${APP_EXE}"'
  
  ; Add/Remove Programs entry
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" \
    "DisplayName" "${APP_NAME}"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" \
    "UninstallString" '"$INSTDIR\${UNINSTALLER}"'
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" \
    "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" \
    "Publisher" "${PUBLISHER}"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" \
    "DisplayIcon" '"$INSTDIR\${APP_EXE}"'
  
  ; Create uninstaller
  WriteUninstaller "$INSTDIR\${UNINSTALLER}"
  
  ; Launch the service immediately after install
  Exec '"$INSTDIR\${APP_EXE}"'
  
  MessageBox MB_OK|MB_ICONINFORMATION \
    "تم تثبيت OPDC Scanner Bridge بنجاح!$\n$\nالبرنامج يعمل الآن في شريط المهام (System Tray).$\nسيبدأ تلقائياً مع كل تشغيل للحاسوب."

SectionEnd

Section "Uninstall"
  ; Kill running process
  nsExec::Exec 'taskkill /F /IM "${APP_EXE}"'
  
  ; Remove startup entry
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_NAME}"
  
  ; Remove files
  Delete "$INSTDIR\${APP_EXE}"
  Delete "$INSTDIR\${UNINSTALLER}"
  RMDir "$INSTDIR"
  
  ; Remove registry
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}"
  DeleteRegKey HKLM "Software\${APP_NAME}"
  
  MessageBox MB_OK "تم إلغاء تثبيت OPDC Scanner Bridge."
SectionEnd
