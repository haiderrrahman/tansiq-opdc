//go:build windows

package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"unsafe"
)

var (
	user32          = syscall.NewLazyDLL("user32.dll")
	kernel32        = syscall.NewLazyDLL("kernel32.dll")
	procMessageBoxW = user32.NewProc("MessageBoxW")
	procCreateMutex = kernel32.NewProc("CreateMutexW")
)

const (
	mbOK              = 0x00000000
	mbIconInformation = 0x00000040
	mbIconError       = 0x00000010
	errorAlreadyExist = 183
)

func showMessageBox(title, text string, isError bool) {
	tPtr, _ := syscall.UTF16PtrFromString(title)
	mPtr, _ := syscall.UTF16PtrFromString(text)
	flags := uintptr(mbOK | mbIconInformation)
	if isError {
		flags = uintptr(mbOK | mbIconError)
	}
	procMessageBoxW.Call(0, uintptr(unsafe.Pointer(mPtr)), uintptr(unsafe.Pointer(tPtr)), flags)
}

func acquireSingleInstanceMutex() (syscall.Handle, bool) {
	namePtr, _ := syscall.UTF16PtrFromString(`Global\OPDC_Scan_Agent_SingleInstance_v2`)
	h, _, err := procCreateMutex.Call(0, 1, uintptr(unsafe.Pointer(namePtr)))
	if h == 0 {
		return 0, true
	}
	if err == syscall.Errno(errorAlreadyExist) {
		return syscall.Handle(h), false
	}
	return syscall.Handle(h), true
}

func runHiddenPowerShell(script string) (string, string, error) {
	// ترميز السكربت بـ UTF-16LE Base64 لتجنب أي مشاكل ترميز عربية أو أسطر على ويندوز
	encoded := encodeUTF16LEBase64(script)
	cmd := exec.Command("powershell.exe",
		"-NoProfile",
		"-NonInteractive",
		"-WindowStyle", "Hidden",
		"-ExecutionPolicy", "Bypass",
		"-EncodedCommand", encoded,
	)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	err := cmd.Run()
	return strings.TrimSpace(stdout.String()), strings.TrimSpace(stderr.String()), err
}

func encodeUTF16LEBase64(s string) string {
	utf16 := syscall.StringToUTF16(s)
	// إزالة الصفر الختامي
	if len(utf16) > 0 && utf16[len(utf16)-1] == 0 {
		utf16 = utf16[:len(utf16)-1]
	}
	b := make([]byte, len(utf16)*2)
	for i, v := range utf16 {
		b[i*2] = byte(v)
		b[i*2+1] = byte(v >> 8)
	}
	return base64.StdEncoding.EncodeToString(b)
}

func ensureInstalledAndAutoStart() {
	exePath, err := os.Executable()
	if err != nil {
		return
	}
	exePath, _ = filepath.Abs(exePath)

	targetPath := exePath
	if localAppData := os.Getenv("LOCALAPPDATA"); localAppData != "" {
		installDir := filepath.Join(localAppData, "OPDC-Scan-Agent")
		destExe := filepath.Join(installDir, "OPDC-Scan-Agent.exe")
		if !strings.EqualFold(exePath, destExe) {
			if err := os.MkdirAll(installDir, 0755); err == nil {
				if data, err := os.ReadFile(exePath); err == nil {
					if err := os.WriteFile(destExe, data, 0755); err == nil {
						targetPath = destExe
					}
				}
			}
		}
	}

	// تسجيل التشغيل التلقائي مع بدء ويندوز (بدون الحاجة لصلاحيات المدير)
	regCmd := exec.Command("reg.exe", "add",
		`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`,
		"/v", "OPDCScanAgent",
		"/t", "REG_SZ",
		"/d", fmt.Sprintf(`"%s" --silent`, targetPath),
		"/f",
	)
	regCmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	_ = regCmd.Run()
}

func findNaps2Console() string {
	candidates := []string{
		filepath.Join(os.Getenv("ProgramFiles"), "NAPS2", "NAPS2.Console.exe"),
		filepath.Join(os.Getenv("ProgramFiles(x86)"), "NAPS2", "NAPS2.Console.exe"),
		filepath.Join(os.Getenv("LOCALAPPDATA"), "Programs", "NAPS2", "NAPS2.Console.exe"),
	}
	for _, p := range candidates {
		if p != "" {
			if _, err := os.Stat(p); err == nil {
				return p
			}
		}
	}
	return ""
}

func listWindowsScanners() []ScannerDevice {
	var devices []ScannerDevice
	seen := map[string]bool{}

	// 1) استكشاف سكنرات WIA المدمجة في ويندوز
	psList := `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$dm = New-Object -ComObject WIA.DeviceManager
$out = @()
foreach ($info in $dm.DeviceInfos) {
  if ($info.Type -eq 1) {
    $name = ""
    try { $name = [string]$info.Properties.Item("Name").Value } catch {}
    if (-not $name) { $name = [string]$info.DeviceID }
    $out += [PSCustomObject]@{ id = [string]$info.DeviceID; name = $name; driver = "wia" }
  }
}
if ($out.Count -eq 0) { "[]" } else { ConvertTo-Json -InputObject @($out) -Compress }
`
	if out, _, err := runHiddenPowerShell(psList); err == nil && out != "" {
		// قد يبدأ الخرج بـ BOM
		out = strings.TrimPrefix(out, "\ufeff")
		var wiaList []struct {
			ID     string `json:"id"`
			Name   string `json:"name"`
			Driver string `json:"driver"`
		}
		if err := json.Unmarshal([]byte(out), &wiaList); err == nil {
			for _, d := range wiaList {
				if isVirtualName(d.Name) {
					continue
				}
				key := "wia::" + strings.ToLower(d.ID)
				if !seen[key] {
					seen[key] = true
					devices = append(devices, ScannerDevice{
						ID:        d.ID,
						Name:      d.Name,
						Driver:    "wia",
						IsDefault: len(devices) == 0,
					})
				}
			}
		}
	}

	// 2) إذا كان NAPS2 مثبّتاً على الجهاز، نضيف سكنرات TWAIN أيضاً تلقائياً
	if naps2 := findNaps2Console(); naps2 != "" {
		cmd := exec.Command(naps2, "--listdevices", "--driver", "twain")
		cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
		if raw, err := cmd.Output(); err == nil {
			for _, line := range strings.Split(string(raw), "\n") {
				name := strings.TrimSpace(line)
				if name == "" || isVirtualName(name) || strings.HasPrefix(strings.ToLower(name), "error") {
					continue
				}
				key := "twain::" + strings.ToLower(name)
				if !seen[key] {
					seen[key] = true
					devices = append(devices, ScannerDevice{
						ID:        name,
						Name:      name,
						Driver:    "twain",
						IsDefault: len(devices) == 0,
					})
				}
			}
		}
	}

	return devices
}

func scanWithWindows(req ScanRequest) ScanResponse {
	dpi := req.Dpi
	if dpi != 150 && dpi != 200 && dpi != 300 {
		dpi = 200
	}
	color := strings.ToLower(strings.TrimSpace(req.Color))
	if color != "color" && color != "bw" {
		color = "gray"
	}
	source := strings.ToLower(strings.TrimSpace(req.Source))
	if req.Duplex {
		source = "duplex"
	} else if source != "feeder" && source != "duplex" {
		source = "flatbed"
	}

	// إذا اختار المستخدم سكنر TWAIN وكان NAPS2 متوفراً
	if strings.EqualFold(req.Driver, "twain") {
		if naps2 := findNaps2Console(); naps2 != "" {
			return scanWithNaps2Twain(naps2, req, dpi, color, source)
		}
	}

	// المسح عبر Windows WIA 2.0 (يدعم Flatbed و ADF متعدد الصفحات و Duplex)
	tmpDir, err := os.MkdirTemp("", "opdc-scan-*")
	if err != nil {
		return ScanResponse{Success: false, Code: "SCAN_FAILED", Error: "تعذّر إنشاء مجلد مؤقت للمسح."}
	}
	defer os.RemoveAll(tmpDir)

	devIdEsc := strings.ReplaceAll(req.DeviceId, "'", "''")
	devNameEsc := strings.ReplaceAll(req.DeviceName, "'", "''")
	tmpDirEsc := strings.ReplaceAll(tmpDir, "'", "''")

	colorIntent := 2 // Grayscale
	if color == "color" {
		colorIntent = 1
	} else if color == "bw" {
		colorIntent = 4
	}

	psScan := fmt.Sprintf(`
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = "Stop"
$targetId = '%s'
$targetName = '%s'
$outDir = '%s'
$dpi = %d
$intent = %d
$source = '%s'

$dm = New-Object -ComObject WIA.DeviceManager
$selectedInfo = $null
foreach ($info in $dm.DeviceInfos) {
  if ($info.Type -ne 1) { continue }
  $n = ""
  try { $n = [string]$info.Properties.Item("Name").Value } catch {}
  if ($targetId -and [string]$info.DeviceID -eq $targetId) { $selectedInfo = $info; break }
  if ($targetName -and $n -eq $targetName) { $selectedInfo = $info; break }
  if (-not $selectedInfo) { $selectedInfo = $info }
}
if (-not $selectedInfo) {
  Write-Output '{"ok":false,"code":"NO_SCANNER","error":"لم يتم العثور على أي جهاز سكنر متصل."}'
  exit 0
}

$devName = ""
try { $devName = [string]$selectedInfo.Properties.Item("Name").Value } catch {}
if (-not $devName) { $devName = [string]$selectedInfo.DeviceID }

$device = $selectedInfo.Connect()

# ضبط مصدر الورق (Flatbed = 2, Feeder = 1, Duplex = 5)
try {
  $selProp = $device.Properties.Item("3088")
  if ($source -eq "duplex") { $selProp.Value = 5 }
  elseif ($source -eq "feeder") { $selProp.Value = 1 }
  else { $selProp.Value = 2 }
} catch {}

# تفعيل سحب جميع الأوراق في الملقم (Pages = 0)
if ($source -eq "feeder" -or $source -eq "duplex") {
  try { $device.Properties.Item("3096").Value = 0 } catch {}
}

$item = $device.Items.Item(1)
try { $item.Properties.Item("6146").Value = $intent } catch {}
try { $item.Properties.Item("6147").Value = $dpi } catch {}
try { $item.Properties.Item("6148").Value = $dpi } catch {}

# صيغة JPEG القياسية في WIA
$wiaFormatJPEG = "{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}"
$files = @()
$pageIdx = 0
$maxPages = if ($source -eq "flatbed") { 1 } else { 30 }

while ($pageIdx -lt $maxPages) {
  try {
    $img = $item.Transfer($wiaFormatJPEG)
    if (-not $img) { break }
    $pageIdx++
    $savePath = Join-Path $outDir ("page_" + $pageIdx.ToString("000") + ".jpg")
    # تحويل آمن إلى JPEG مضغوط عبر WIA.ImageProcess إذا لم تكن الصورة JPEG
    try {
      $ip = New-Object -ComObject WIA.ImageProcess
      $ip.Filters.Add($ip.FilterInfos.Item("Convert").FilterID)
      $ip.Filters.Item(1).Properties.Item("FormatID").Value = $wiaFormatJPEG
      $ip.Filters.Item(1).Properties.Item("Quality").Value = 82
      $img = $ip.Apply($img)
    } catch {}
    $img.SaveFile($savePath)
    $files += $savePath
    if ($source -eq "flatbed") { break }
  } catch {
    $msg = $_.Exception.Message
    if ($pageIdx -gt 0 -and ($msg -match "0x80210003" -or $msg -match "paper" -or $msg -match "empty" -or $msg -match "feeder")) {
      # انتهاء الأوراق في الملقم بعد سحب الصفحات بنجاح
      break
    }
    if ($pageIdx -eq 0) {
      $errObj = [PSCustomObject]@{ ok = $false; code = "SCAN_FAILED"; error = $msg; deviceName = $devName }
      Write-Output (ConvertTo-Json -InputObject $errObj -Compress)
      exit 0
    }
    break
  }
}

$resObj = [PSCustomObject]@{ ok = $true; deviceName = $devName; driver = "wia"; files = @($files) }
Write-Output (ConvertTo-Json -InputObject $resObj -Compress)
`, devIdEsc, devNameEsc, tmpDirEsc, dpi, colorIntent, source)

	stdout, stderr, err := runHiddenPowerShell(psScan)
	if err != nil && stdout == "" {
		return ScanResponse{
			Success: false,
			Code:    classifyScanError(stderr),
			Error:   translateScanError(classifyScanError(stderr), stderr),
		}
	}

	stdout = strings.TrimPrefix(stdout, "\ufeff")
	// أخذ آخر سطر JSON في حال وجود أي تحذير قبلها
	lines := strings.Split(stdout, "\n")
	jsonLine := strings.TrimSpace(lines[len(lines)-1])

	var psRes struct {
		Ok         bool     `json:"ok"`
		DeviceName string   `json:"deviceName"`
		Driver     string   `json:"driver"`
		Files      []string `json:"files"`
		Code       string   `json:"code"`
		Error      string   `json:"error"`
	}
	if err := json.Unmarshal([]byte(jsonLine), &psRes); err != nil {
		return ScanResponse{
			Success: false,
			Code:    "SCAN_FAILED",
			Error:   fmt.Sprintf("تعذّر قراءة نتيجة المسح (%s)", stderr),
		}
	}
	if !psRes.Ok {
		code := psRes.Code
		if code == "" || code == "SCAN_FAILED" {
			code = classifyScanError(psRes.Error)
		}
		return ScanResponse{
			Success:    false,
			DeviceName: psRes.DeviceName,
			Driver:     "wia",
			Code:       code,
			Error:      translateScanError(code, psRes.Error),
		}
	}

	var pages []string
	for _, f := range psRes.Files {
		b, err := os.ReadFile(f)
		if err == nil && len(b) > 0 {
			pages = append(pages, "data:image/jpeg;base64,"+base64.StdEncoding.EncodeToString(b))
		}
	}
	if len(pages) == 0 {
		return ScanResponse{
			Success:    false,
			DeviceName: psRes.DeviceName,
			Driver:     "wia",
			Code:       "NO_IMAGE",
			Error:      "لم يتم استلام أي ورقة من السكنر. تأكد من وضع المستند داخل السكنر.",
		}
	}

	return ScanResponse{
		Success:    true,
		DeviceName: psRes.DeviceName,
		Driver:     "wia",
		Count:      len(pages),
		Pages:      pages,
	}
}

func scanWithNaps2Twain(naps2 string, req ScanRequest, dpi int, color, source string) ScanResponse {
	tmpDir, err := os.MkdirTemp("", "opdc-naps2-*")
	if err != nil {
		return ScanResponse{Success: false, Code: "SCAN_FAILED", Error: "تعذّر إنشاء مجلد مؤقت."}
	}
	defer os.RemoveAll(tmpDir)

	bitdepth := "gray"
	if color == "color" {
		bitdepth = "color"
	} else if color == "bw" {
		bitdepth = "bw"
	}
	srcArg := "glass"
	if source == "duplex" {
		srcArg = "duplex"
	} else if source == "feeder" {
		srcArg = "feeder"
	}

	outPattern := filepath.Join(tmpDir, "page_$(n).jpg")
	args := []string{
		"-o", outPattern,
		"--driver", "twain",
		"--dpi", fmt.Sprintf("%d", dpi),
		"--bitdepth", bitdepth,
		"--source", srcArg,
		"--force",
	}
	if req.DeviceName != "" {
		args = append(args, "--device", req.DeviceName)
	}
	cmd := exec.Command(naps2, args...)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	outBytes, err := cmd.CombinedOutput()
	if err != nil {
		msg := strings.TrimSpace(string(outBytes))
		code := classifyScanError(msg)
		return ScanResponse{Success: false, DeviceName: req.DeviceName, Driver: "twain", Code: code, Error: translateScanError(code, msg)}
	}

	matches, _ := filepath.Glob(filepath.Join(tmpDir, "page_*.jpg"))
	var pages []string
	for _, f := range matches {
		if b, err := os.ReadFile(f); err == nil && len(b) > 0 {
			pages = append(pages, "data:image/jpeg;base64,"+base64.StdEncoding.EncodeToString(b))
		}
	}
	if len(pages) == 0 {
		return ScanResponse{Success: false, DeviceName: req.DeviceName, Driver: "twain", Code: "NO_IMAGE", Error: "لم يتم استلام أي صفحة من السكنر."}
	}
	return ScanResponse{
		Success:    true,
		DeviceName: req.DeviceName,
		Driver:     "twain",
		Count:      len(pages),
		Pages:      pages,
	}
}
