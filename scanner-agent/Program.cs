using Microsoft.Win32;

namespace OPDC.ScanAgent;

internal static class Program
{
    private const string MutexName = "Global\\OPDC_Scan_Agent_SingleInstance_v2";
    private const string StartupRegKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string StartupValueName = "OPDCScanAgent";

    [STAThread]
    private static void Main()
    {
        Application.SetHighDpiMode(HighDpiMode.SystemAware);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);

        using var mutex = new Mutex(false, MutexName);
        bool owned;
        try { owned = mutex.WaitOne(TimeSpan.FromSeconds(4)); }
        catch (AbandonedMutexException) { owned = true; }
        if (!owned)
        {
            MessageBox.Show(
                "أداة السكنر تعمل مسبقاً (أيقونتها بجانب الساعة).\nلتحديثها: اضغط على الأيقونة بالزر الأيمن ← «إيقاف وإغلاق الأداة» ثم شغّل الملف الجديد.",
                "OPDC Scan Agent", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }

        // تثبيت ذاتي: تُنسخ الأداة إلى %LOCALAPPDATA%\OPDC-Scan-Agent وتعمل من هناك دائماً
        // (حتى لو حُذف مجلد التنزيلات لاحقاً)، بدون صلاحيات المدير
        if (TrySelfInstall(mutex)) return;

        var config = AgentConfig.Load();
        using var engine = new ScannerEngine();
        var server = new ScanServer(config, engine);

        try
        {
            server.StartAsync().GetAwaiter().GetResult();
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                $"تعذّر تشغيل أداة السكنر على المنفذ {config.Port}:\n{ex.Message}",
                "OPDC Scan Agent",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error
            );
            return;
        }

        // تفعيل التشغيل التلقائي مع بدء ويندوز افتراضياً عند أول تشغيل
        EnsureAutoStartEnabled();

        using var trayIcon = BuildTrayIcon(config, engine, server);
        trayIcon.ShowBalloonTip(
            3000,
            "أداة السكنر جاهزة — OPDC Scan Agent",
            $"تعمل الآن في الخلفية على {server.BaseUrl} وجاهزة للسحب المباشر من المتصفح.",
            ToolTipIcon.Info
        );

        Application.Run();

        server.DisposeAsync().AsTask().GetAwaiter().GetResult();
    }

    private static NotifyIcon BuildTrayIcon(AgentConfig config, ScannerEngine engine, ScanServer server)
    {
        var menu = new ContextMenuStrip { RightToLeft = RightToLeft.Yes };

        var statusItem = new ToolStripMenuItem($"الحالة: يعمل على 127.0.0.1:{config.Port} (v{AgentConfig.DefaultVersion})")
        {
            Enabled = false
        };
        menu.Items.Add(statusItem);
        menu.Items.Add(new ToolStripSeparator());

        var checkScannersItem = new ToolStripMenuItem("فحص السكنرات المتصلة الآن");
        checkScannersItem.Click += async (_, _) =>
        {
            var devices = await engine.ListDevicesAsync();
            var text = devices.Count == 0
                ? "لا يوجد جهاز سكنر متصل حالياً. تأكد من تشغيل السكنر وتوصيله."
                : "السكنرات المكتشفة:\n" + string.Join("\n", devices.Select(d => $"• {d.Name} ({d.Driver.ToUpperInvariant()})"));
            MessageBox.Show(text, "OPDC Scan Agent — السكنرات المتصلة", MessageBoxButtons.OK, MessageBoxIcon.Information);
        };
        menu.Items.Add(checkScannersItem);

        var autoStartItem = new ToolStripMenuItem("تشغيل تلقائي مع بدء ويندوز")
        {
            CheckOnClick = true,
            Checked = IsAutoStartEnabled()
        };
        autoStartItem.Click += (_, _) => SetAutoStart(autoStartItem.Checked);
        menu.Items.Add(autoStartItem);

        menu.Items.Add(new ToolStripSeparator());

        var exitItem = new ToolStripMenuItem("إيقاف وإغلاق الأداة");
        exitItem.Click += (_, _) => Application.Exit();
        menu.Items.Add(exitItem);

        return new NotifyIcon
        {
            Icon = SystemIcons.Application,
            Text = $"OPDC Scan Agent v{AgentConfig.DefaultVersion} — يعمل",
            ContextMenuStrip = menu,
            Visible = true
        };
    }

    private static string InstallDir =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "OPDC-Scan-Agent");

    /// <returns>true إذا نُسخت الأداة وشُغّلت من مكان التثبيت (فتخرج هذه النسخة)</returns>
    private static bool TrySelfInstall(Mutex mutex)
    {
        try
        {
            var current = Path.GetFullPath(AppContext.BaseDirectory).TrimEnd(Path.DirectorySeparatorChar);
            var target = Path.GetFullPath(InstallDir).TrimEnd(Path.DirectorySeparatorChar);
            if (string.Equals(current, target, StringComparison.OrdinalIgnoreCase)) return false;

            // تشغيل من داخل ملف مضغوط (مجلد مؤقت) بدون فك الضغط
            if (current.Contains(Path.GetTempPath().TrimEnd(Path.DirectorySeparatorChar), StringComparison.OrdinalIgnoreCase)
                && !File.Exists(Path.Combine(current, "NAPS2.Sdk.dll")))
            {
                MessageBox.Show("فك ضغط الملف أولاً (زر أيمن ← Extract All) ثم شغّل OPDC-Scan-Agent.exe من المجلد الناتج.",
                    "OPDC Scan Agent", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return true;
            }

            CopyDirectory(current, target);
            var exe = Path.Combine(target, "OPDC-Scan-Agent.exe");
            if (!File.Exists(exe)) return false;

            mutex.ReleaseMutex();
            System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(exe) { UseShellExecute = true, WorkingDirectory = target });
            return true;
        }
        catch
        {
            return false; // نكمل التشغيل من المكان الحالي
        }
    }

    private static void CopyDirectory(string source, string dest)
    {
        Directory.CreateDirectory(dest);
        foreach (var dir in Directory.GetDirectories(source, "*", SearchOption.AllDirectories))
            Directory.CreateDirectory(dir.Replace(source, dest));
        foreach (var file in Directory.GetFiles(source, "*", SearchOption.AllDirectories))
            File.Copy(file, file.Replace(source, dest), true);
    }

    private static bool IsAutoStartEnabled()
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(StartupRegKey, false);
            return key?.GetValue(StartupValueName) is string val && !string.IsNullOrWhiteSpace(val);
        }
        catch { return false; }
    }

    private static void EnsureAutoStartEnabled()
    {
        if (!IsAutoStartEnabled()) SetAutoStart(true);
    }

    private static void SetAutoStart(bool enable)
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(StartupRegKey, true);
            if (key == null) return;
            if (enable)
            {
                var exePath = Environment.ProcessPath;
                if (!string.IsNullOrWhiteSpace(exePath))
                    key.SetValue(StartupValueName, $"\"{exePath}\"");
            }
            else
            {
                key.DeleteValue(StartupValueName, false);
            }
        }
        catch { }
    }
}
