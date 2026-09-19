# OPDC Scanner Bridge

Local Windows service that bridges the OPDC Next.js web system with TWAIN/WIA scanners on Windows 10/11.

## Architecture

```
[ Browser (Next.js) ] -- HTTP --> [ OPDCScannerBridge.exe (127.0.0.1:8000) ] --> [ Windows WIA/TWAIN API ] --> [ Scanner ]
```

## Build (Windows only)

1. Install Python 3.11+ on a Windows machine
2. Run `build_windows.bat`
3. The `.exe` will appear in `dist/`
4. To make an installer, install NSIS and run: `makensis installer.nsi`

## API Endpoints

| Method | Path        | Description                        |
|--------|-------------|-------------------------------------|
| GET    | /health     | Returns service status & version    |
| GET    | /ping       | Quick liveness check (returns "pong")|
| GET    | /scan       | Triggers scanner UI, returns image  |
| GET    | /scanners   | Lists all connected scanners        |

## Scan Response Format

```json
{
  "success": true,
  "image": "data:image/jpeg;base64,/9j/4AAQ...",
  "method": "WIA"
}
```

## QR Code in Documents

If a scanned document contains a QR code in this JSON format:
```json
{"number": "1983", "date": "2025/05/30", "party": "فرع البصرة", "subject": "م/ الغاء تسجيل مخالف"}
```
The web app (using jsQR) will auto-fill the form fields.
