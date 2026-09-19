"""
OPDC Scanner Bridge Service v1.0.0
------------------------------------
A local HTTP service that bridges the OPDC web system (Next.js)
with TWAIN/WIA scanners on Windows 10/11.

Endpoints:
  GET  /health    - Returns service status
  GET  /scan      - Scans a document, returns base64 image JSON
  GET  /scanners  - Lists all available scanners
  GET  /ping      - Quick liveness check

Auto-starts on boot via Windows Task Scheduler (configured by installer).
"""

import sys
import os
import base64
import io
import json
import logging
import threading
import time
from pathlib import Path

# ── Logging ──────────────────────────────────────────────────────────────────
log_path = Path(os.environ.get("LOCALAPPDATA", "C:/ProgramData")) / "OPDCScannerBridge" / "service.log"
log_path.parent.mkdir(parents=True, exist_ok=True)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.FileHandler(log_path, encoding="utf-8"),
        logging.StreamHandler(sys.stdout),
    ],
)
logger = logging.getLogger("opdc_scanner")

# ── Imports ───────────────────────────────────────────────────────────────────
IS_WINDOWS = sys.platform == "win32"

try:
    from flask import Flask, jsonify, request
    from flask_cors import CORS
except ImportError:
    logger.error("Flask not found. Run: pip install flask flask-cors")
    sys.exit(1)

try:
    from PIL import Image
    HAS_PIL = True
except ImportError:
    HAS_PIL = False
    logger.warning("Pillow not found. Image optimization disabled.")

if IS_WINDOWS:
    try:
        import win32com.client
        import pythoncom
        HAS_WIA = True
    except ImportError:
        HAS_WIA = False
        logger.warning("pywin32 not found. WIA scanner disabled.")
else:
    HAS_WIA = False

# ── Flask App ─────────────────────────────────────────────────────────────────
app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "*"}})

PORT = 8000
VERSION = "1.0.0"

# ── Helpers ───────────────────────────────────────────────────────────────────
def image_to_base64(pil_image, fmt="JPEG", quality=85):
    buf = io.BytesIO()
    img = pil_image.convert("RGB") if fmt == "JPEG" else pil_image
    img.save(buf, format=fmt, quality=quality)
    b64 = base64.b64encode(buf.getvalue()).decode()
    return f"data:image/{fmt.lower()};base64,{b64}"


def scan_via_wia():
    pythoncom.CoInitialize()
    try:
        wia_dialog = win32com.client.Dispatch("WIA.CommonDialog")
        image = wia_dialog.ShowAcquireImage(
            1,      # ScannerDeviceType
            0,      # UnspecifiedIntent
            2,      # MaximumQuality
            "{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}",  # BMP format
            False,  # AlwaysSelectDevice
            True,   # UseCommonUI
            False   # CancelError
        )
        temp_path = Path(os.environ.get("TEMP", "C:/Temp")) / "opdc_scan_temp.bmp"
        image.SaveFile(str(temp_path))
        pil_img = Image.open(str(temp_path))
        b64 = image_to_base64(pil_img)
        temp_path.unlink(missing_ok=True)
        return {"success": True, "image": b64, "method": "WIA"}
    except Exception as e:
        logger.error(f"WIA scan failed: {e}")
        raise
    finally:
        pythoncom.CoUninitialize()


def get_wia_scanners():
    pythoncom.CoInitialize()
    try:
        wia_mgr = win32com.client.Dispatch("WIA.DeviceManager")
        devices = []
        for info in wia_mgr.DeviceInfos:
            if info.Type == 1:  # Scanner
                devices.append({
                    "id": info.DeviceID,
                    "name": info.Properties("Name").Value,
                    "type": "WIA"
                })
        return devices
    except Exception as e:
        logger.error(f"WIA device list failed: {e}")
        return []
    finally:
        pythoncom.CoUninitialize()


# ── Routes ────────────────────────────────────────────────────────────────────
@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "version": VERSION,
        "service": "OPDC Scanner Bridge",
        "platform": sys.platform,
        "wia": HAS_WIA,
    })


@app.route("/ping", methods=["GET"])
def ping():
    return "pong", 200


@app.route("/scan", methods=["GET"])
def scan():
    logger.info("Scan request received")
    if not IS_WINDOWS:
        return jsonify({"error": "This service only runs on Windows"}), 400

    errors = []
    if HAS_WIA:
        try:
            result = scan_via_wia()
            logger.info("WIA scan successful")
            return jsonify(result)
        except Exception as e:
            errors.append(f"WIA: {str(e)}")
            logger.warning(f"WIA failed: {e}")

    return jsonify({
        "error": "لم يتم العثور على سكنر متاح. تأكد من توصيل السكنر وتثبيت تعريفاته.",
        "details": errors
    }), 503


@app.route("/scanners", methods=["GET"])
def list_scanners():
    devices = []
    if HAS_WIA:
        devices.extend(get_wia_scanners())
    return jsonify({"devices": devices, "count": len(devices)})


# ── System Tray ───────────────────────────────────────────────────────────────
def run_tray():
    try:
        import pystray
        from PIL import Image as PilImage, ImageDraw

        img = PilImage.new("RGB", (64, 64), color=(15, 23, 42))
        draw = ImageDraw.Draw(img)
        draw.ellipse([8, 8, 56, 56], fill=(99, 102, 241))

        def on_quit(icon, item):
            icon.stop()
            os._exit(0)

        icon = pystray.Icon(
            "OPDC",
            img,
            f"OPDC Scanner Bridge - Port {PORT}",
            menu=pystray.Menu(
                pystray.MenuItem("OPDC Scanner Bridge v" + VERSION, None, enabled=False),
                pystray.MenuItem(f"يعمل على المنفذ {PORT}", None, enabled=False),
                pystray.Menu.SEPARATOR,
                pystray.MenuItem("إيقاف الخدمة", on_quit),
            )
        )
        icon.run()
    except Exception as e:
        logger.warning(f"Tray icon unavailable: {e}")


# ── Entry Point ───────────────────────────────────────────────────────────────
def main():
    logger.info(f"OPDC Scanner Bridge v{VERSION} starting on port {PORT}")
    logger.info(f"WIA Available: {HAS_WIA}")

    if IS_WINDOWS:
        tray_thread = threading.Thread(target=run_tray, daemon=True)
        tray_thread.start()

    app.run(host="127.0.0.1", port=PORT, debug=False, threaded=True, use_reloader=False)


if __name__ == "__main__":
    main()
