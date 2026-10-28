import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { AuthProvider } from "@/modules/auth/AuthContext";
import PwaInstaller from "@/components/PwaInstaller";
import ClientRuntimeGuard from "@/components/ClientRuntimeGuard";
import { UIProvider } from "@/components/UIProvider";
import "./globals.css";

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
  variable: "--font-ibm-plex-arabic",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0f766e" },
    { media: "(prefers-color-scheme: dark)", color: "#0f172a" },
  ],
};

export const metadata: Metadata = {
  title: "نظام قسم التنسيق والمتابعة المركزي",
  description: "وزارة النفط - شركة توزيع المنتجات النفطية",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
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
    <html lang="ar" dir="rtl" className={ibmPlexArabic.variable}>
      <head>
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://fonts.googleapis.com" />
        <link rel="dns-prefetch" href="https://fonts.gstatic.com" />
        <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@300;400;500;600;700&family=Cairo:wght@400;500;600;700;800&family=Noto+Kufi+Arabic:wght@400;600;700&display=swap" rel="stylesheet" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="قسم التنسيق والمتابعة" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="theme-color" content="#0f766e" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                if (localStorage.getItem('opdc_theme') === 'dark' || (!('opdc_theme' in localStorage))) {
                  document.documentElement.classList.add('dark');
                } else {
                  document.documentElement.classList.remove('dark');
                }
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

      <body className="antialiased bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
        <UIProvider>
          <AuthProvider>
            <ClientRuntimeGuard />
            {children}
            <PwaInstaller />
          </AuthProvider>
        </UIProvider>
      </body>
    </html>
  );
}