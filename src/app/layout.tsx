import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/modules/auth/AuthContext";
import PwaInstaller from "@/components/PwaInstaller";
import ClientRuntimeGuard from "@/components/ClientRuntimeGuard";
import { UIProvider } from "@/components/UIProvider";
import "./globals.css";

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
    <html lang="ar" dir="rtl">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                if (localStorage.getItem('opdc_theme') === 'dark' || (!('opdc_theme' in localStorage))) {
                  document.documentElement.classList.add('dark');
                } else {
                  document.documentElement.classList.remove('dark');
                }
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