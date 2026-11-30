using NAPS2.Images;
using NAPS2.Images.Gdi;
using NAPS2.Pdf;
using NAPS2.Scan;

namespace OPDC.ScanAgent;

public sealed record ScannerDeviceDto(
    string Id,
    string Name,
    string Driver,
    bool IsDefault
);

public sealed record ScanRequestDto(
    string? DeviceId,
    string? DeviceName,
    string? Driver,
    int? Dpi,
    string? Color,
    string? Source,
    bool? Duplex,
    bool? IncludePdf
);

public sealed record ScanResponseDto(
    bool Success,
    string? DeviceName,
    string? Driver,
    int Count,
    List<string> Pages,
    string? Pdf,
    string? Code,
    string? Error
);

/// <summary>
/// محرك المسح الضوئي المعتمد على NAPS2.Sdk:
/// يدعم تعريفات WIA و TWAIN (بما في ذلك تعريفات TWAIN القديمة 32-bit عبر NAPS2.Sdk.Worker.Win32).
/// </summary>
public sealed class ScannerEngine : IDisposable
{
    private readonly ScanningContext _scanningContext;
    private readonly ScanController _controller;
    private readonly SemaphoreSlim _scanLock = new(1, 1);

    public ScannerEngine()
    {
        _scanningContext = new ScanningContext(new GdiImageContext());
        // تفعيل Worker 32-bit لدعم سكنرات TWAIN القديمة على أنظمة ويندوز 64-bit
        _scanningContext.SetUpWin32Worker();
        _controller = new ScanController(_scanningContext);
    }

    /// <summary>
    /// استكشاف جميع أجهزة السكنر الموصولة على ويندوز (WIA و TWAIN).
    /// </summary>
    public async Task<List<ScannerDeviceDto>> ListDevicesAsync(CancellationToken ct = default)
    {
        var result = new List<ScannerDeviceDto>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        // 1) فحص أجهزة WIA أولاً (الأكثر استقراراً على ويندوز الحديث)
        try
        {
            var wiaDevices = await _controller.GetDeviceList(Driver.Wia);
            foreach (var d in wiaDevices)
            {
                if (IsVirtualDevice(d.Name)) continue;
                var key = $"wia::{d.ID}";
                if (seen.Add(key))
                {
                    result.Add(new ScannerDeviceDto(d.ID, d.Name, "wia", result.Count == 0));
                }
            }
        }
        catch
        {
            // نواصل الفحص عبر TWAIN
        }

        // 2) فحص أجهزة TWAIN (عبر 32-bit Worker لدعم السكنرات القديمة والحديثة مثل Canon/HP/Epson/Brother)
        try
        {
            var twainDevices = await _controller.GetDeviceList(Driver.Twain);
            foreach (var d in twainDevices)
            {
                if (IsVirtualDevice(d.Name)) continue;
                var key = $"twain::{d.ID}";
                if (seen.Add(key))
                {
                    result.Add(new ScannerDeviceDto(d.ID, d.Name, "twain", result.Count == 0));
                }
            }
        }
        catch
        {
            // تجاهل خطأ TWAIN إذا لم يكن متوفراً
        }

        return result;
    }

    /// <summary>
    /// تنفيذ عملية المسح الضوئي وإرجاع الصفحات بصيغة JPEG + ملف PDF مدمج.
    /// </summary>
    public async Task<ScanResponseDto> ScanAsync(ScanRequestDto req, CancellationToken ct = default)
    {
        if (!await _scanLock.WaitAsync(TimeSpan.FromSeconds(2), ct))
        {
            return new ScanResponseDto(false, null, null, 0, new(), null, "BUSY",
                "السكنر مشغول حالياً بعملية مسح أخرى. انتظر انتهاء العملية الحالية ثم أعد المحاولة.");
        }

        var scannedImages = new List<ProcessedImage>();
        try
        {
            var target = await ResolveDeviceAsync(req.DeviceId, req.DeviceName, req.Driver);
            if (target == null)
            {
                return new ScanResponseDto(false, null, null, 0, new(), null, "NO_SCANNER",
                    "لم يتم العثور على أي جهاز سكنر متصل أو مشغّل. تأكد من تشغيل السكنر وتوصيله بالـ USB أو الشبكة.");
            }

            var dpi = req.Dpi is 150 or 200 or 300 ? req.Dpi.Value : 200;
            var bitDepth = (req.Color ?? "gray").ToLowerInvariant() switch
            {
                "color" => BitDepth.Color,
                "bw" or "blackwhite" => BitDepth.BlackAndWhite,
                _ => BitDepth.Grayscale
            };

            var sourceStr = (req.Source ?? "flatbed").ToLowerInvariant();
            var paperSource = sourceStr switch
            {
                "duplex" => PaperSource.Duplex,
                "feeder" or "adf" => req.Duplex == true ? PaperSource.Duplex : PaperSource.Feeder,
                _ => PaperSource.Flatbed
            };

            var options = new ScanOptions
            {
                Device = target,
                Driver = target.Driver,
                Dpi = dpi,
                BitDepth = bitDepth,
                PaperSource = paperSource,
                PageSize = PageSize.A4,
                UseNativeUI = false
            };

            await foreach (var image in _controller.Scan(options, ct))
            {
                scannedImages.Add(image);
            }

            if (scannedImages.Count == 0)
            {
                return new ScanResponseDto(false, target.Name, target.Driver.ToString().ToLowerInvariant(), 0, new(), null, "NO_IMAGE",
                    "لم يتم استلام أي ورقة من السكنر. تأكد من وضع المستند داخل السكنر أو الملقّم التلقائي.");
            }

            // تحويل كل صفحة إلى JPEG مضغوط بوضوح عالٍ للأختام والتواقيع
            var pages = new List<string>(scannedImages.Count);
            foreach (var img in scannedImages)
            {
                using var ms = img.SaveToMemoryStream(ImageFileFormat.Jpeg, new ImageSaveOptions { Quality = 80 });
                pages.Add("data:image/jpeg;base64," + Convert.ToBase64String(ms.ToArray()));
            }

            // توليد ملف PDF مدمج مباشرةً داخل الـ Agent
            string? pdfDataUrl = null;
            if (req.IncludePdf != false)
            {
                try
                {
                    using var pdfMs = new MemoryStream();
                    var exporter = new PdfExporter(_scanningContext);
                    await exporter.Export(pdfMs, scannedImages);
                    pdfDataUrl = "data:application/pdf;base64," + Convert.ToBase64String(pdfMs.ToArray());
                }
                catch
                {
                    // في حال فشل توليد PDF بالـ Agent، يتكفل المتصفح بتوليده من مصفوفة الصفحات
                }
            }

            return new ScanResponseDto(
                true,
                target.Name,
                target.Driver.ToString().ToLowerInvariant(),
                pages.Count,
                pages,
                pdfDataUrl,
                null,
                null
            );
        }
        catch (OperationCanceledException)
        {
            return new ScanResponseDto(false, null, null, 0, new(), null, "CANCELLED", "تم إلغاء عملية المسح الضوئي.");
        }
        catch (Exception ex)
        {
            var code = ClassifyError(ex.Message);
            return new ScanResponseDto(false, req.DeviceName, req.Driver, 0, new(), null, code, TranslateError(code, ex.Message));
        }
        finally
        {
            foreach (var img in scannedImages)
            {
                try { img.Dispose(); } catch { }
            }
            _scanLock.Release();
        }
    }

    private async Task<ScanDevice?> ResolveDeviceAsync(string? deviceId, string? deviceName, string? preferredDriver)
    {
        var driversToTry = preferredDriver?.ToLowerInvariant() switch
        {
            "twain" => new[] { Driver.Twain, Driver.Wia },
            "wia" => new[] { Driver.Wia, Driver.Twain },
            _ => new[] { Driver.Wia, Driver.Twain }
        };

        var all = new List<ScanDevice>();
        foreach (var drv in driversToTry)
        {
            try
            {
                var list = await _controller.GetDeviceList(drv);
                all.AddRange(list.Where(d => !IsVirtualDevice(d.Name)));
            }
            catch
            {
                // تجاهل تعذر هذا التعريف وتجربة الآخر
            }
        }

        if (all.Count == 0) return null;

        if (!string.IsNullOrWhiteSpace(deviceId))
        {
            var exactId = all.FirstOrDefault(d => string.Equals(d.ID, deviceId, StringComparison.OrdinalIgnoreCase));
            if (exactId != null) return exactId;
        }

        if (!string.IsNullOrWhiteSpace(deviceName))
        {
            var exactName = all.FirstOrDefault(d => string.Equals(d.Name, deviceName, StringComparison.OrdinalIgnoreCase));
            if (exactName != null) return exactName;
        }

        return all[0];
    }

    private static bool IsVirtualDevice(string? name)
    {
        if (string.IsNullOrWhiteSpace(name)) return true;
        var lower = name.ToLowerInvariant();
        return lower.Contains("freeimage") || lower.Contains("virtual") || lower.Contains("simulator") || lower.Contains("twacker");
    }

    private static string ClassifyError(string? message)
    {
        var m = (message ?? "").ToLowerInvariant();
        if (m.Contains("paper") && (m.Contains("empty") || m.Contains("out") || m.Contains("feeder") || m.Contains("no document")))
            return "PAPER_EMPTY";
        if (m.Contains("jam")) return "PAPER_JAM";
        if (m.Contains("busy") || m.Contains("in use")) return "BUSY";
        if (m.Contains("offline") || m.Contains("not ready") || m.Contains("powered")) return "OFFLINE";
        if (m.Contains("cancel")) return "CANCELLED";
        return "SCAN_FAILED";
    }

    private static string TranslateError(string code, string raw) => code switch
    {
        "PAPER_EMPTY" => "لا توجد ورقة في السكنر أو الملقّم التلقائي فارغ. ضع المستند وأعد المحاولة.",
        "PAPER_JAM" => "الورقة عالقة داخل السكنر. أخرج الورقة وأعد المحاولة.",
        "BUSY" => "السكنر مشغول حالياً بعملية أخرى. انتظر لحظات ثم أعد المحاولة.",
        "OFFLINE" => "السكنر مطفأ أو غير متصل بالحاسوب. شغّل السكنر وتأكد من السلك.",
        "CANCELLED" => "تم إلغاء عملية المسح.",
        _ => $"تعذّر المسح الضوئي: {raw}"
    };

    public void Dispose()
    {
        _scanLock.Dispose();
        _scanningContext.Dispose();
    }
}
