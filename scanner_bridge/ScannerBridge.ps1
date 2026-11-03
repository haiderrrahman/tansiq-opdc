# ==============================================================================
# OPDC Scanner Bridge v2.0.0 - شركة توزيع المنتجات النفطية
# خادم ربط محلي لسكنر ويندوز عبر بروتوكول WIA (Windows Image Acquisition)
# متوافق مع كافة أجهزة السكنر والطابعات (Canon, HP, Epson, Brother, Ricoh, Fujitsu)
# يعمل تلقائياً على ويندوز 10 و 11 بدون الحاجة لأي برامج إضافية
# ==============================================================================

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$Host.UI.RawUI.WindowTitle = "OPDC Scanner Bridge - خدمة ربط الماسح الضوئي للأرشفة"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "       OPDC Scanner Bridge - شركة توزيع المنتجات النفطية    " -ForegroundColor Yellow
Write-Host "       برنامج ربط أجهزة الأرشفة والماسح الضوئي مع النظام   " -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Cyan

try { Add-Type -AssemblyName System.Drawing } catch {}
try { Add-Type -AssemblyName System.Windows.Forms } catch {}

$PORT = 8000
$PREFIX = "http://127.0.0.1:$PORT/"

# إنهاء أي عملية سابقة عالقة على نفس المنفذ لضمان عدم حدوث تعارض
try {
    $existing = Get-NetTCPConnection -LocalPort $PORT -State Listen -ErrorAction SilentlyContinue
    if ($existing) {
        $existingPid = $existing.OwningProcess
        if ($existingPid -and $existingPid -ne $PID) {
            Write-Host "[*] جاري تحرير المنفذ $PORT من العملية السابقة ($existingPid)..." -ForegroundColor Yellow
            Stop-Process -Id $existingPid -Force -ErrorAction SilentlyContinue
            Start-Sleep -Milliseconds 600
        }
    }
} catch {}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($PREFIX)

try {
    $listener.Start()
    Write-Host "[✓] تم تشغيل خدمة السكنر بنجاح على: $PREFIX" -ForegroundColor Green
    Write-Host "[✓] جاهز لاستقبال أوامر السحب والأرشفة من المتصفح..." -ForegroundColor White
} catch {
    Write-Host "[!] تعذر فتح المنفذ $PORT. قد تكون الخدمة تعمل بالفعل في الخلفية." -ForegroundColor Red
    Write-Host "تفاصيل الخطأ: $_" -ForegroundColor DarkYellow
    Start-Sleep -Seconds 3
    exit
}

# دالة سحب المستند ومعالجته بجودة أرشيفية ممتازة
function Perform-WiaScan {
    try {
        Write-Host "[*] جاري فتح نافذة الماسح الضوئي (WIA)..." -ForegroundColor Yellow
        $dialog = $null
        try {
            $dialog = New-Object -ComObject WIA.CommonDialog
        } catch {
            Write-Host "[!] جاري تسجيل مكتبات WIA في ويندوز..." -ForegroundColor DarkYellow
            Start-Process regsvr32.exe -ArgumentList "/s `"$env:SystemRoot\System32\wiaaut.dll`"" -Wait -ErrorAction SilentlyContinue
            Start-Process regsvr32.exe -ArgumentList "/s `"$env:SystemRoot\SysWOW64\wiaaut.dll`"" -Wait -ErrorAction SilentlyContinue
            $dialog = New-Object -ComObject WIA.CommonDialog
        }

        # محاولة السحب الأولية باستخدام السكنر الافتراضي
        # DeviceType=1 (Scanner), Intent=0 (Unspecified), Bias=2 (Minimize size), Format=BMP, AlwaysSelectDevice=$false, UseDevicePage=$true, CancelError=$false
        $image = $null
        try {
            $image = $dialog.ShowAcquireImage(1, 0, 2, "{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}", $false, $true, $false)
        } catch {
            Write-Host "[*] جاري فتح نافذة اختيار الماسح الضوئي من القائمة..." -ForegroundColor Yellow
            $image = $dialog.ShowAcquireImage(1, 0, 2, "{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}", $true, $true, $false)
        }
        
        if ($null -eq $image) {
            Write-Host "[-] تم إلغاء العملية أو لم يتم تحديد جهاز سكنر." -ForegroundColor DarkYellow
            return $null
        }

        $tempBmp = [System.IO.Path]::Combine([System.IO.Path]::GetTempPath(), "opdc_scan_" + [System.Guid]::NewGuid().ToString() + ".bmp")
        if (Test-Path $tempBmp) { Remove-Item $tempBmp -Force -ErrorAction SilentlyContinue }
        $image.SaveFile($tempBmp)

        $bmp = [System.Drawing.Bitmap]::FromFile($tempBmp)
        $ms = New-Object System.IO.MemoryStream
        
        # حفظ الصورة بصيغة JPEG فائقة الوضوح (Quality 88) للأختام والباركود والخط اليدوي
        $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.FormatID -eq [System.Drawing.Imaging.ImageFormat]::Jpeg.Guid }
        $encoderParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
        $encoderParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]88)

        if ($codec) {
            $bmp.Save($ms, $codec, $encoderParams)
        } else {
            $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Jpeg)
        }

        $bytes = $ms.ToArray()
        
        $bmp.Dispose()
        $ms.Dispose()
        Remove-Item $tempBmp -Force -ErrorAction SilentlyContinue

        $b64 = [Convert]::ToBase64String($bytes)
        Write-Host "[✓] تم سحب المستند بنجاح وتحويله للأرشفة الرقمية! (الحجم: $([math]::Round($bytes.Length / 1024)) كيلوبايت)" -ForegroundColor Green
        return "data:image/jpeg;base64," + $b64
    } catch {
        Write-Host "[!] خطأ أثناء سحب المستند: $_" -ForegroundColor Red
        return $null
    }
}

# دالة سرد أجهزة السكنر المتصلة بالحاسوب
function Get-AvailableScanners {
    $scanners = @()
    try {
        $wiaMgr = New-Object -ComObject WIA.DeviceManager
        foreach ($info in $wiaMgr.DeviceInfos) {
            if ($info.Type -eq 1) {
                $scanners += @{
                    id = $info.DeviceID
                    name = $info.Properties.Item("Name").Value
                    type = "WIA"
                }
            }
        }
    } catch {}
    if ($scanners.Count -eq 0) {
        $scanners += @{
            id = "default_wia"
            name = "الماسح الضوئي المتصل بنظام ويندوز (WIA)"
            type = "WIA"
        }
    }
    return $scanners
}

# الحلقة الرئيسية لاستقبال ومعالجة طلبات النظام
while ($listener.IsListening) {
    try {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response

        $response.AddHeader("Access-Control-Allow-Origin", "*")
        $response.AddHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        $response.AddHeader("Access-Control-Allow-Headers", "*")

        $url = $request.Url.AbsolutePath.ToLower()

        if ($request.HttpMethod -eq "OPTIONS") {
            $response.StatusCode = 200
            $response.Close()
            continue
        }

        # فحص الاتصال السريع
        if ($url -eq "/ping") {
            $buffer = [System.Text.Encoding]::UTF8.GetBytes("pong")
            $response.ContentType = "text/plain"
            $response.StatusCode = 200
            $response.OutputStream.Write($buffer, 0, $buffer.Length)
            $response.Close()
            continue
        }

        # فحص الحالة والصحة
        if ($url -eq "/health" -or $url -eq "/status") {
            $scannersList = Get-AvailableScanners
            $resObj = @{
                status = "ok"
                version = "2.0.0"
                service = "OPDC Scanner Bridge"
                platform = "Windows"
                wia = $true
                scanners = $scannersList
                count = $scannersList.Count
            }
            $json = $resObj | ConvertTo-Json -Compress
            $buffer = [System.Text.Encoding]::UTF8.GetBytes($json)
            $response.ContentType = "application/json; charset=utf-8"
            $response.StatusCode = 200
            $response.OutputStream.Write($buffer, 0, $buffer.Length)
            $response.Close()
            continue
        }

        # قائمة الأجهزة المتصلة
        if ($url -eq "/scanners") {
            $scannersList = Get-AvailableScanners
            $resObj = @{
                devices = $scannersList
                count = $scannersList.Count
            }
            $json = $resObj | ConvertTo-Json -Compress
            $buffer = [System.Text.Encoding]::UTF8.GetBytes($json)
            $response.ContentType = "application/json; charset=utf-8"
            $response.StatusCode = 200
            $response.OutputStream.Write($buffer, 0, $buffer.Length)
            $response.Close()
            continue
        }

        # تنفيذ عملية السحب والأرشفة
        if ($url -eq "/scan") {
            Write-Host "[*] تم استلام أمر سحب مستند من النظام..." -ForegroundColor Cyan
            $imgBase64 = Perform-WiaScan
            if ($imgBase64) {
                $resObj = @{
                    success = $true
                    image = $imgBase64
                    method = "WIA"
                    timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
                }
                $json = $resObj | ConvertTo-Json -Compress
                $buffer = [System.Text.Encoding]::UTF8.GetBytes($json)
                $response.StatusCode = 200
                $response.ContentType = "application/json; charset=utf-8"
                $response.OutputStream.Write($buffer, 0, $buffer.Length)
            } else {
                $resObj = @{
                    success = $false
                    error = "لم يتم سحب أي صورة أو تم إلغاء العملية أو لم يتم العثور على سكنر متصل."
                }
                $json = $resObj | ConvertTo-Json -Compress
                $buffer = [System.Text.Encoding]::UTF8.GetBytes($json)
                $response.StatusCode = 500
                $response.ContentType = "application/json; charset=utf-8"
                $response.OutputStream.Write($buffer, 0, $buffer.Length)
            }
            $response.Close()
            continue
        }

        $response.StatusCode = 404
        $response.Close()
    } catch {
        Write-Host "خطأ في معالجة طلب السكنر: $_" -ForegroundColor DarkGray
    }
}
