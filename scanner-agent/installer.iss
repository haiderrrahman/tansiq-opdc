; Inno Setup Script — OPDC Scan Agent v2.0
; لبناء مثبّت ويندوز احترافي (Next -> Install) يشغّل الأداة تلقائياً مع بدء ويندوز

#define MyAppName "OPDC Scan Agent"
#define MyAppVersion "2.0.0"
#define MyAppPublisher "قسم التنسيق والمتابعة المركزي"
#define MyAppExeName "OPDC-Scan-Agent.exe"

[Setup]
AppId={{8F6D4E91-9A2B-4E12-B8B1-52B91D004732}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={localappdata}\OPDC-Scan-Agent
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=dist\installer
OutputBaseFilename=OPDC-Scan-Agent-Setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Files]
Source: "dist\win-x64\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "OPDCScanAgent"; ValueData: """{app}\{#MyAppExeName}"""; Flags: uninsdeletevalue

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "تشغيل أداة السكنر الآن في الخلفية"; Flags: nowait postinstall skipifsilent
