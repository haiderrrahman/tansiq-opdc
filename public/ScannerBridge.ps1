# ==============================================================================
# OPDC Scanner Bridge v1.1.0 - شركة توزيع المنتجات النفطية
# خادم ربط محلي لسكنر ويندوز عبر بروتوكول WIA (Windows Image Acquisition)
# لا يتطلب تثبيت بايثون أو أي برامج إضافية - يعمل على ويندوز 10 و 11 تلقائياً
# ==============================================================================

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$Host.UI.RawUI.WindowTitle = "OPDC Scanner Bridge - خدمة ربط الماسح الضوئي"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "       OPDC Scanner Bridge - شركة توزيع المنتجات النفطية    " -ForegroundColor Yellow
Write-Host "       خدمة ربط الماسح الضوئي (Scanner) مع نظام المراسلات   " -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Cyan

try { Add-Type -AssemblyName System.Drawing } catch {}

$PORT = 8000
$PREFIX = "http://127.0.0.1:$PORT/"

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($PREFIX)

try {
    $listener.Start()
    Write-Host "[+] تم تشغيل الخدمة بنجاح على: $PREFIX" -ForegroundColor Green
    Write-Host "[+] جاهز لاستقبال طلبات السحب من المتصفح..." -ForegroundColor White
} catch {
    Write-Host "[!] تعذر فتح المنفذ $PORT. قد تكون الخدمة تعمل بالفعل مسبقاً." -ForegroundColor Red
    Write-Host "الخطأ: $_" -ForegroundColor DarkYellow
    Start-Sleep -Seconds 3
    exit
}

function Perform-WiaScan {
    try {
        Write-Host "[*] جاري فتح نافذة السكنر الرسمية لويندوز (WIA)..." -ForegroundColor Yellow
        try {
            $dialog = New-Object -ComObject WIA.CommonDialog
        } catch {
            Write-Host "[!] جاري محاولة تسجيل مكتبة WIA..." -ForegroundColor DarkYellow
            Start-Process regsvr32.exe -ArgumentList "/s wiaaut.dll" -Wait -ErrorAction SilentlyContinue
            $dialog = New-Object -ComObject WIA.CommonDialog
        }

        # Show standard Windows acquisition dialog
        # DeviceType=1 (Scanner), Intent=0 (Unspecified), Bias=2 (Minimize size), Format=BMP, AlwaysSelectDevice=$false, UseDevicePage=$true, CancelError=$false
        $image = $dialog.ShowAcquireImage(1, 0, 2, "{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}", $false, $true, $false)
        
        if ($null -eq $image) {
            Write-Host "[-] تم إلغاء عملية السحب من قبل المستخدم أو لا يوجد سكنر متصل." -ForegroundColor DarkYellow
            return $null
        }

        $tempBmp = [System.IO.Path]::Combine([System.IO.Path]::GetTempPath(), "opdc_scan_" + [System.Guid]::NewGuid().ToString() + ".bmp")
        if (Test-Path $tempBmp) { Remove-Item $tempBmp -Force }
        $image.SaveFile($tempBmp)

        $bmp = [System.Drawing.Bitmap]::FromFile($tempBmp)
        $ms = New-Object System.IO.MemoryStream
        
        # Save as JPEG with 85% quality
        $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.FormatID -eq [System.Drawing.Imaging.ImageFormat]::Jpeg.Guid }
        $encoderParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
        $encoderParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]85)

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
        Write-Host "[+] تم سحب المستند بنجاح وتحويله إلى صيغة رقمية!" -ForegroundColor Green
        return "data:image/jpeg;base64," + $b64
    } catch {
        Write-Host "[!] تنبيه أو خطأ أثناء سحب المستند: $_" -ForegroundColor Red
        return $null
    }
}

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

        if ($url -eq "/ping") {
            $buffer = [System.Text.Encoding]::UTF8.GetBytes("pong")
            $response.ContentType = "text/plain"
            $response.StatusCode = 200
            $response.OutputStream.Write($buffer, 0, $buffer.Length)
            $response.Close()
            continue
        }

        if ($url -eq "/health") {
            $json = '{"status":"ok","version":"1.1.0","service":"OPDC Scanner Bridge","platform":"Windows","wia":true}'
            $buffer = [System.Text.Encoding]::UTF8.GetBytes($json)
            $response.ContentType = "application/json"
            $response.StatusCode = 200
            $response.OutputStream.Write($buffer, 0, $buffer.Length)
            $response.Close()
            continue
        }

        if ($url -eq "/scanners") {
            $json = '{"devices":[{"id":"default_wia","name":"Windows WIA Scanner Default","type":"WIA"}],"count":1}'
            $buffer = [System.Text.Encoding]::UTF8.GetBytes($json)
            $response.ContentType = "application/json"
            $response.StatusCode = 200
            $response.OutputStream.Write($buffer, 0, $buffer.Length)
            $response.Close()
            continue
        }

        if ($url -eq "/scan") {
            $imgBase64 = Perform-WiaScan
            if ($imgBase64) {
                $resObj = @{
                    success = $true
                    image = $imgBase64
                    method = "WIA"
                }
                $json = $resObj | ConvertTo-Json -Compress
                $buffer = [System.Text.Encoding]::UTF8.GetBytes($json)
                $response.StatusCode = 200
                $response.ContentType = "application/json"
                $response.OutputStream.Write($buffer, 0, $buffer.Length)
            } else {
                $resObj = @{
                    success = $false
                    error = "لم يتم سحب أي صورة أو تم إلغاء العملية أو لم يتم العثور على سكنر متصل."
                }
                $json = $resObj | ConvertTo-Json -Compress
                $buffer = [System.Text.Encoding]::UTF8.GetBytes($json)
                $response.StatusCode = 500
                $response.ContentType = "application/json"
                $response.OutputStream.Write($buffer, 0, $buffer.Length)
            }
            $response.Close()
            continue
        }

        $response.StatusCode = 404
        $response.Close()
    } catch {
        Write-Host "خطأ في معالجة الطلب: $_" -ForegroundColor DarkGray
    }
}
