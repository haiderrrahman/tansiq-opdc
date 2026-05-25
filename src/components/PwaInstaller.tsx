"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

function isStandaloneMode() {
  if (typeof window === "undefined") return true;
  const standaloneMedia = window.matchMedia?.("(display-mode: standalone)")?.matches;
  const iosStandalone = Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return standaloneMedia || iosStandalone;
}

export default function PwaInstaller() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [showIosHint, setShowIosHint] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        for (let registration of registrations) {
          registration.unregister();
        }
      });
      // We no longer register the service worker to prevent persistent cache issues
      // navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const dismissed = localStorage.getItem("opdc-pwa-install-dismissed") === "1";
    if (isStandaloneMode() || dismissed) return;

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(userAgent);

    if (isIos && !isStandaloneMode()) {
      const timer = window.setTimeout(() => {
        setShowIosHint(true);
        setIsVisible(true);
      }, 1800);
      return () => window.clearTimeout(timer);
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
      setIsVisible(true);
    };

    const handleInstalled = () => {
      setInstallPrompt(null);
      setIsVisible(false);
      localStorage.setItem("opdc-pwa-install-dismissed", "1");
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
      setIsVisible(false);
    }
  };

  const handleDismiss = () => {
    localStorage.setItem("opdc-pwa-install-dismissed", "1");
    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 z-[9999] mx-auto max-w-md rounded-2xl border border-emerald-200 bg-white/95 p-4 text-right shadow-2xl backdrop-blur print:hidden dark:border-slate-700 dark:bg-slate-900/95">
      <button
        type="button"
        onClick={handleDismiss}
        className="absolute left-3 top-3 rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        aria-label="إغلاق"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="flex items-start gap-3 pl-8">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-400">
          <Download className="h-5 w-5" />
        </div>
        <div className="space-y-2">
          <h3 className="font-bold text-slate-900 dark:text-white">تثبيت النظام كتطبيق</h3>
          {installPrompt ? (
            <>
              <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                يمكنك تثبيت النظام على الموبايل أو الحاسوب وفتحه مثل التطبيق من الشاشة الرئيسية.
              </p>
              <button
                type="button"
                onClick={handleInstall}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white shadow hover:bg-emerald-800"
              >
                تثبيت التطبيق
              </button>
            </>
          ) : (
            <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                على الآيفون: اضغط زر المشاركة ثم اختر إضافة إلى الشاشة الرئيسية.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
