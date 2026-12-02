//go:build windows

package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
)

const (
	agentVersion = "2.1.0"
	agentPort    = 47321
	agentToken   = "opdc-local-scan-agent-v2"
)

type ScannerDevice struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Driver    string `json:"driver"`
	IsDefault bool   `json:"isDefault"`
}

type ScanRequest struct {
	DeviceId   string `json:"deviceId"`
	DeviceName string `json:"deviceName"`
	Driver     string `json:"driver"`
	Dpi        int    `json:"dpi"`
	Color      string `json:"color"`
	Source     string `json:"source"`
	Duplex     bool   `json:"duplex"`
	IncludePdf bool   `json:"includePdf"`
}

type ScanResponse struct {
	Success    bool     `json:"success"`
	DeviceName string   `json:"deviceName,omitempty"`
	Driver     string   `json:"driver,omitempty"`
	Count      int      `json:"count"`
	Pages      []string `json:"pages"`
	Pdf        string   `json:"pdf,omitempty"`
	Code       string   `json:"code,omitempty"`
	Error      string   `json:"error,omitempty"`
}

var scanMu sync.Mutex

func isOriginAllowed(origin string) bool {
	if origin == "" {
		return true
	}
	u, err := url.Parse(origin)
	if err != nil {
		return false
	}
	host := strings.ToLower(u.Hostname())
	if host == "localhost" || host == "127.0.0.1" {
		return true
	}
	return strings.EqualFold(u.Scheme, "https")
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func withCORSAndAuth(next http.HandlerFunc, requireToken bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" {
			if !isOriginAllowed(origin) {
				writeJSON(w, http.StatusForbidden, map[string]any{"ok": false, "error": "Origin not allowed"})
				return
			}
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
		}
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-OPDC-Agent-Token")
		w.Header().Set("Access-Control-Max-Age", "600")
		if r.Header.Get("Access-Control-Request-Private-Network") != "" {
			w.Header().Set("Access-Control-Allow-Private-Network", "true")
		}

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		if requireToken {
			if r.Header.Get("X-OPDC-Agent-Token") != agentToken {
				writeJSON(w, http.StatusUnauthorized, map[string]any{
					"ok":    false,
					"code":  "UNAUTHORIZED",
					"error": "رمز المصادقة المحلي غير صحيح",
				})
				return
			}
		}

		next(w, r)
	}
}

func isVirtualName(name string) bool {
	l := strings.ToLower(strings.TrimSpace(name))
	if l == "" {
		return true
	}
	return strings.Contains(l, "freeimage") ||
		strings.Contains(l, "virtual") ||
		strings.Contains(l, "simulator") ||
		strings.Contains(l, "twacker")
}

func classifyScanError(msg string) string {
	m := strings.ToLower(msg)
	if strings.Contains(m, "0x80210003") || (strings.Contains(m, "paper") && (strings.Contains(m, "empty") || strings.Contains(m, "out") || strings.Contains(m, "feeder"))) {
		return "PAPER_EMPTY"
	}
	if strings.Contains(m, "0x80210004") || strings.Contains(m, "jam") {
		return "PAPER_JAM"
	}
	if strings.Contains(m, "0x80210006") || strings.Contains(m, "busy") || strings.Contains(m, "in use") {
		return "BUSY"
	}
	if strings.Contains(m, "0x80210005") || strings.Contains(m, "offline") || strings.Contains(m, "not ready") {
		return "OFFLINE"
	}
	if strings.Contains(m, "cancel") {
		return "CANCELLED"
	}
	return "SCAN_FAILED"
}

func translateScanError(code, raw string) string {
	switch code {
	case "NO_SCANNER":
		return "لا يوجد جهاز سكنر متصل أو مشغّل حالياً. تأكد من توصيل السكنر وتشغيله."
	case "PAPER_EMPTY":
		return "لا توجد ورقة في السكنر أو الملقّم التلقائي فارغ. ضع المستند وأعد المحاولة."
	case "PAPER_JAM":
		return "الورقة عالقة داخل السكنر. أخرج الورقة وأعد المحاولة."
	case "BUSY":
		return "السكنر مشغول حالياً بعملية أخرى. انتظر لحظات ثم أعد المحاولة."
	case "OFFLINE":
		return "السكنر مطفأ أو غير متصل بالحاسوب. شغّل السكنر وتأكد من السلك."
	case "CANCELLED":
		return "تم إلغاء عملية المسح الضوئي."
	default:
		if raw != "" {
			return fmt.Sprintf("تعذّر المسح الضوئي: %s", raw)
		}
		return "تعذّر المسح الضوئي. تأكد من تشغيل السكنر ووضع الورقة بشكل صحيح."
	}
}

func main() {
	isSilent := false
	for _, arg := range os.Args[1:] {
		if strings.EqualFold(arg, "--silent") {
			isSilent = true
		}
	}

	_, acquired := acquireSingleInstanceMutex()
	if !acquired {
		if !isSilent {
			showMessageBox(
				"OPDC Scan Agent",
				fmt.Sprintf("أداة السكنر تعمل بالفعل في الخلفية على المنفذ %d.\nارجع إلى المتصفح واضغط «فحص الاتصال» أو «بدء المسح الضوئي».", agentPort),
				false,
			)
		}
		return
	}

	ensureInstalledAndAutoStart()

	mux := http.NewServeMux()
	mux.HandleFunc("/health", withCORSAndAuth(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{
			"ok":      true,
			"agent":   "OPDC-Scan-Agent",
			"version": agentVersion,
			"os":      "windows",
			"port":    agentPort,
			"drivers": []string{"wia", "twain"},
		})
	}, false))

	mux.HandleFunc("/devices", withCORSAndAuth(func(w http.ResponseWriter, r *http.Request) {
		devs := listWindowsScanners()
		if devs == nil {
			devs = []ScannerDevice{}
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"ok":      true,
			"count":   len(devs),
			"devices": devs,
		})
	}, true))

	mux.HandleFunc("/scan", withCORSAndAuth(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"success": false, "error": "Method not allowed"})
			return
		}
		if !scanMu.TryLock() {
			writeJSON(w, http.StatusConflict, ScanResponse{
				Success: false,
				Code:    "BUSY",
				Error:   translateScanError("BUSY", ""),
			})
			return
		}
		defer scanMu.Unlock()

		var req ScanRequest
		_ = json.NewDecoder(r.Body).Decode(&req)
		res := scanWithWindows(req)
		if res.Pages == nil {
			res.Pages = []string{}
		}
		status := http.StatusOK
		if !res.Success {
			status = http.StatusBadRequest
		}
		writeJSON(w, status, res)
	}, true))

	addr := fmt.Sprintf("127.0.0.1:%d", agentPort)
	if !isSilent {
		go showMessageBox(
			"OPDC Scan Agent v"+agentVersion,
			fmt.Sprintf("تم تشغيل وتثبيت أداة السكنر بنجاح!\n\nالعنوان المحلي: http://%s\nستعمل الأداة تلقائياً في الخلفية مع كل تشغيل لويندوز.\n\nارجع الآن للمتصفح واضغط «فحص الاتصال» ثم «بدء المسح الضوئي».", addr),
			false,
		)
	}

	if err := http.ListenAndServe(addr, mux); err != nil {
		showMessageBox("OPDC Scan Agent — خطأ", fmt.Sprintf("تعذّر تشغيل الأداة على %s:\n%v", addr, err), true)
	}
}
