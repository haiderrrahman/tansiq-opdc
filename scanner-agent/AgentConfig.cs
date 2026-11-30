using System.Text.Json;

namespace OPDC.ScanAgent;

/// <summary>
/// إعدادات أداة السكنر المحلية (تُقرأ من config.json إن وُجد بجانب البرنامج، وإلا تُستخدم الإعدادات الافتراضية الآمنة).
/// </summary>
public sealed class AgentConfig
{
    public const string DefaultVersion = "2.1.0";
    public const int DefaultPort = 47321;
    public const string DefaultToken = "opdc-local-scan-agent-v2";

    public int Port { get; set; } = DefaultPort;
    public string Token { get; set; } = DefaultToken;

    /// <summary>
    /// النطاقات المسموح لها بالتواصل عبر CORS. يُسمح تلقائياً بـ localhost و 127.0.0.1 وأي نطاق vercel.app / web.app / firebaseapp.com
    /// ويمكن للمسؤول تقييدها بدومين محدد داخل config.json.
    /// </summary>
    public List<string> AllowedOrigins { get; set; } = new()
    {
        "https://tansiq.online",
        "https://www.tansiq.online",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://localhost:3000"
    };

    /// <summary>
    /// عند تفعيلها يُسمح بأي موقع HTTPS يحمل الرمز السري الصحيح X-OPDC-Agent-Token (مفيد عند نشر النظام على دومينات متعددة).
    /// </summary>
    public bool AllowAnyHttpsWithToken { get; set; } = false;

    public static AgentConfig Load()
    {
        try
        {
            var path = Path.Combine(AppContext.BaseDirectory, "config.json");
            if (File.Exists(path))
            {
                var json = File.ReadAllText(path);
                var cfg = JsonSerializer.Deserialize<AgentConfig>(json, new JsonSerializerOptions
                {
                    PropertyNameCaseInsensitive = true
                });
                if (cfg != null)
                {
                    if (cfg.Port < 1024 || cfg.Port > 65535) cfg.Port = DefaultPort;
                    if (string.IsNullOrWhiteSpace(cfg.Token)) cfg.Token = DefaultToken;
                    return cfg;
                }
            }
        }
        catch
        {
            // نعود للإعدادات الافتراضية في حال تعذر قراءة الملف
        }
        return new AgentConfig();
    }

    public bool IsOriginAllowed(string? origin)
    {
        // بدون Origin = طلب ليس من صفحة ويب (مثل فحص يدوي من الحاسوب نفسه)
        if (string.IsNullOrWhiteSpace(origin)) return true;
        if (AllowedOrigins.Any(o => string.Equals(o.TrimEnd('/'), origin.TrimEnd('/'), StringComparison.OrdinalIgnoreCase)))
            return true;

        if (Uri.TryCreate(origin, UriKind.Absolute, out var uri))
        {
            if (uri.Host.Equals("localhost", StringComparison.OrdinalIgnoreCase) || uri.Host == "127.0.0.1")
                return true;
            // نسخ المعاينة الخاصة بمشروع النظام على Vercel فقط (tansiq-xxxx-haider-4877.vercel.app)
            if (uri.Scheme == "https" && uri.Host.EndsWith(".vercel.app", StringComparison.OrdinalIgnoreCase) &&
                uri.Host.StartsWith("tansiq", StringComparison.OrdinalIgnoreCase))
                return true;
            if (AllowAnyHttpsWithToken && uri.Scheme.Equals("https", StringComparison.OrdinalIgnoreCase))
                return true;
        }
        return false;
    }
}
