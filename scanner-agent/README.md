# أداة السكنر المحلي لويندوز — OPDC Scan Agent v2.1

أداة خفيفة ومجانية ومفتوحة المصدر مبنية بلغة **C# / .NET 8** ومكتبة **NAPS2.Sdk + NAPS2.Sdk.Worker.Win32** لربط أجهزة السكنر على ويندوز (WIA و TWAIN 32-bit/64-bit) مباشرةً بواجهة نظام قسم التنسيق والمتابعة المركزي في المتصفح (Chrome / Edge).

## المميزات الأساسية
- **مجانية 100% بدون أي تراخيص أو قيود تجريبية** (بدلاً من VintaSoft القديم).
- **دعم شامل للتعريفات**: تدعم سكنرات WIA و TWAIN (بما فيها سكنرات Canon / HP / Epson / Brother القديمة 32-bit عبر `NAPS2.Sdk.Worker.Win32`).
- **دعم كافة أوضاع المسح**: مسطح (Flatbed)، ملقّم تلقائي (ADF)، وجهين (Duplex)، دقة 150/200/300 DPI، وألوان (ملون / رمادي / أبيض وأسود).
- **أمان عالٍ**: تعمل حصراً على `http://127.0.0.1:47321` (لا تفتح منفذاً للشبكة الخارجية)، وتتحقق من `CORS` + `X-OPDC-Agent-Token` + ترويسة `Access-Control-Allow-Private-Network` لمتصفحي Chrome و Edge.
- **لا تحتاج شهادة SSL أو صلاحيات المدير (Admin)**: المتصفحات الحديثة تعفي `127.0.0.1` من قيود Mixed Content عند استدعائها من موقع HTTPS.
- **تشغيل تلقائي في الخلفية**: تظهر كأيقونة صغيرة بجانب الساعة وتعمل تلقائياً مع بدء تشغيل ويندوز.

## نقاط الاتصال (REST API)
| المسار | الوظيفة |
|---|---|
| `GET /health` | فحص أن الأداة تعمل وإرجاع الإصدار |
| `GET /devices` | جلب قائمة السكنرات المتصلة (WIA + TWAIN) |
| `POST /scan` | مسح المستند وإرجاع الصفحات JPEG + ملف PDF مدمج |

## البناء من حاسوب الماك (الطريقة المعتمدة)
1. ثبّت .NET 8 SDK للماك مرة واحدة: https://dotnet.microsoft.com/download/dotnet/8.0
2. من مجلد المشروع: `bash scanner-agent/build-mac.sh`
3. تُنتج الحزمة `public/scanner/OPDC-Scan-Agent-Win64.zip` — انشرها مع النظام.

## الأمان
- تستمع على `127.0.0.1:47321` فقط.
- تقبل الطلبات من `https://tansiq.online` ونسخ معاينة المشروع على Vercel وlocalhost فقط (أي موقع آخر يُرفض حتى لو عرف الرمز).

## طريقة البناء على أي جهاز ويندوز (بديل)
1. ثبّت [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0) على جهاز ويندوز.
2. شغّل الملف `build-windows.bat` بنقرة مزدوجة.
3. سيُنتَج الملف الجاهز في `dist\win-x64\OPDC-Scan-Agent.exe` وكذلك الحزمة المضغوطة في `public\scanner\OPDC-Scan-Agent-Win64.zip`.
4. (اختياري) لبناء مثبّت واحد `OPDC-Scan-Agent-Setup.exe` (Next ← Install): افتح `installer.iss` عبر برنامج Inno Setup واضغط Compile، ثم ضع `OPDC-Scan-Agent-Setup.exe` داخل `public\scanner\`.
5. أو يمكنك ببساطة تشغيل GitHub Action الجاهز في `.github/workflows/build-scan-agent.yml` لتحميل `OPDC-Scan-Agent-Setup.exe` جاهزاً بدون الحاجة لتنصيب أي أدوات على جهازك!
