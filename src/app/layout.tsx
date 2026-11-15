import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/modules/auth/AuthContext";
import PwaInstaller from "@/components/PwaInstaller";
import ClientRuntimeGuard from "@/components/ClientRuntimeGuard";
import UpdateNotifier from "@/components/UpdateNotifier";
import { UIProvider } from "@/components/UIProvider";
import "./globals.css";

const ibmPlexArabic = {
  variable: "--font-ibm-plex-arabic",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#156c4a" },
    { media: "(prefers-color-scheme: dark)", color: "#12201a" },
  ],
};

export const metadata: Metadata = {
  title: "نظام قسم التنسيق والمتابعة المركزي",
  description: "وزارة النفط - شركة توزيع المنتجات النفطية",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/logo.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/logo.svg",
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "قسم التنسيق والمتابعة",
    statusBarStyle: "black-translucent",
  },
  other: {
    "mobile-web-app-capable": "yes",
    "application-name": "قسم التنسيق والمتابعة",
    "apple-mobile-web-app-title": "قسم التنسيق والمتابعة",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar" dir="rtl" className={ibmPlexArabic.variable} suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="preload" href="/fonts/plex-arabic-arabic-400.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/plex-arabic-arabic-700.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="قسم التنسيق والمتابعة" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="theme-color" content="#156c4a" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                if (localStorage.getItem('opdc_theme') === 'dark' || (!('opdc_theme' in localStorage))) {
                  document.documentElement.classList.add('dark');
                } else {
                  document.documentElement.classList.remove('dark');
                }
                // التجربة المحلية: إزالة أي كاش تطبيق قديم قبل تحميل النظام (يمنع خطأ reading 'call')
                if ((location.hostname === 'localhost' || location.hostname === '127.0.0.1') && navigator.serviceWorker && navigator.serviceWorker.controller) {
                  navigator.serviceWorker.getRegistrations().then(function (regs) {
                    return Promise.all(regs.map(function (r) { return r.unregister(); }));
                  }).then(function () {
                    return window.caches ? caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }) : null;
                  }).then(function () { location.reload(); });
                }
                var sc = parseFloat(localStorage.getItem('opdc_text_scale') || '1');
                if (sc >= 0.9 && sc <= 1.5) document.documentElement.style.setProperty('--ui-scale', String(sc));
                if (localStorage.getItem('opdc_high_contrast') === '1') document.documentElement.classList.add('high-contrast');
                var syncViewportState = function() {
                  var w = window.innerWidth;
                  var h = window.innerHeight;
                  var isLand = (w > h) || (window.matchMedia && window.matchMedia('(orientation: landscape)').matches);
                  var deviceType = w >= 1024 ? 'desktop' : (w >= 768 ? 'tablet' : 'mobile');
                  document.documentElement.setAttribute('data-orientation', isLand ? 'landscape' : 'portrait');
                  document.documentElement.setAttribute('data-device', deviceType);
                  document.documentElement.classList.toggle('is-landscape', !!isLand);
                  document.documentElement.classList.toggle('is-portrait', !isLand);
                };
                syncViewportState();
                window.addEventListener('resize', syncViewportState, { passive: true });
                window.addEventListener('orientationchange', syncViewportState, { passive: true });
              } catch (_) {}
            `,
          }}
        />
      </head>

      <body className="antialiased bg-[var(--bg-app)] text-slate-900 dark:text-white">
        <UIProvider>
          <AuthProvider>
            <ClientRuntimeGuard />
            {children}
            <PwaInstaller />
            <UpdateNotifier />
          </AuthProvider>
        </UIProvider>
      </body>
    </html>
  );
}