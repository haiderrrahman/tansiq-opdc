using System.Net;
using System.Text.Json;

namespace OPDC.ScanAgent;

/// <summary>
/// خادم HTTP محلي يعمل حصراً على 127.0.0.1 (Loopback فقط) عبر Kestrel بدون الحاجة لصلاحيات المدير (Admin).
/// يدعم CORS وترويسة Chrome/Edge Local Network Access والتحقق عبر X-OPDC-Agent-Token.
/// </summary>
public sealed class ScanServer : IAsyncDisposable
{
    private readonly AgentConfig _config;
    private readonly ScannerEngine _engine;
    private WebApplication? _app;

    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    public string BaseUrl => $"http://127.0.0.1:{_config.Port}";

    public ScanServer(AgentConfig config, ScannerEngine engine)
    {
        _config = config;
        _engine = engine;
    }

    public async Task StartAsync(CancellationToken ct = default)
    {
        var builder = WebApplication.CreateSlimBuilder();
        builder.WebHost.ConfigureKestrel(options =>
        {
            // الاستماع حصراً على 127.0.0.1 وليس 0.0.0.0 لمنع أي وصول غير مصرح به من الشبكة
            options.Listen(IPAddress.Loopback, _config.Port);
        });
        builder.Logging.ClearProviders();

        var app = builder.Build();

        // Middleware موحد لـ CORS + صلاحية Chrome/Edge للشبكة المحلية + التحقق من الرمز الأمني
        app.Use(async (ctx, next) =>
        {
            var origin = ctx.Request.Headers.Origin.ToString();
            if (!string.IsNullOrEmpty(origin))
            {
                if (!_config.IsOriginAllowed(origin))
                {
                    ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
                    await ctx.Response.WriteAsJsonAsync(new { ok = false, error = "Origin not allowed" }, JsonOpts);
                    return;
                }
                ctx.Response.Headers["Access-Control-Allow-Origin"] = origin;
                ctx.Response.Headers["Vary"] = "Origin";
            }

            ctx.Response.Headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
            ctx.Response.Headers["Access-Control-Allow-Headers"] = "Content-Type, X-OPDC-Agent-Token";
            ctx.Response.Headers["Access-Control-Max-Age"] = "600";

            // دعم Chrome / Edge Local Network Access (Private Network Access preflight)
            if (ctx.Request.Headers.ContainsKey("Access-Control-Request-Private-Network"))
            {
                ctx.Response.Headers["Access-Control-Allow-Private-Network"] = "true";
            }

            if (HttpMethods.IsOptions(ctx.Request.Method))
            {
                ctx.Response.StatusCode = StatusCodes.Status204NoContent;
                return;
            }

            // التحقق من الرمز الأمني لجميع الطلبات ما عدا /health الأساسي
            if (!ctx.Request.Path.Equals("/health", StringComparison.OrdinalIgnoreCase))
            {
                var token = ctx.Request.Headers["X-OPDC-Agent-Token"].ToString();
                if (!string.Equals(token, _config.Token, StringComparison.Ordinal))
                {
                    ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
                    await ctx.Response.WriteAsJsonAsync(new { ok = false, code = "UNAUTHORIZED", error = "رمز المصادقة المحلي غير صحيح" }, JsonOpts);
                    return;
                }
            }

            await next();
        });

        // 1) فحص الحالة والاتصال
        app.MapGet("/health", () => Results.Json(new
        {
            ok = true,
            agent = "OPDC-Scan-Agent",
            version = AgentConfig.DefaultVersion,
            os = "windows",
            port = _config.Port,
            drivers = new[] { "wia", "twain" }
        }, JsonOpts));

        // 2) جلب قائمة السكنرات المتصلة (WIA + TWAIN)
        app.MapGet("/devices", async (CancellationToken reqCt) =>
        {
            var devices = await _engine.ListDevicesAsync(reqCt);
            return Results.Json(new
            {
                ok = true,
                count = devices.Count,
                devices
            }, JsonOpts);
        });

        // 3) تنفيذ المسح الضوئي وإرجاع الصفحات + PDF
        app.MapPost("/scan", async (HttpRequest request, CancellationToken reqCt) =>
        {
            ScanRequestDto? body = null;
            try
            {
                body = await JsonSerializer.DeserializeAsync<ScanRequestDto>(request.Body, JsonOpts, reqCt);
            }
            catch
            {
                body = new ScanRequestDto(null, null, null, 200, "gray", "flatbed", false, true);
            }

            var res = await _engine.ScanAsync(body ?? new ScanRequestDto(null, null, null, 200, "gray", "flatbed", false, true), reqCt);
            return Results.Json(res, JsonOpts, statusCode: res.Success ? 200 : 400);
        });

        _app = app;
        await app.StartAsync(ct);
    }

    public async ValueTask DisposeAsync()
    {
        if (_app != null)
        {
            try { await _app.StopAsync(); } catch { }
            await _app.DisposeAsync();
        }
    }
}
