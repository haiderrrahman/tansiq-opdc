/* eslint-disable react/no-unescaped-entities */
/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useState, useMemo } from "react";
import { 
  Download, X, Monitor, Smartphone, Tablet, Tv, Apple, 
  Share, PlusSquare, CheckCircle2, AlertTriangle, ExternalLink,
  Sparkles, Layers, ShieldCheck, ArrowRight, Laptop, HelpCircle
} from "lucide-react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

type DeviceType = "windows" | "mac" | "ios" | "android" | "tv" | "other";

export function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const isStandaloneMedia = window.matchMedia?.("(display-mode: standalone)")?.matches;
    const isFullscreenMedia = window.matchMedia?.("(display-mode: fullscreen)")?.matches;
    const isMinimalUi = window.matchMedia?.("(display-mode: minimal-ui)")?.matches;
    const iosStandalone = Boolean((window.navigator as any).standalone);
    const isAndroidReferrer = Boolean(document.referrer?.includes("android-app://"));
    const storedInstalled = localStorage.getItem("opdc_app_installed") === "1";
    return Boolean(isStandaloneMedia || isFullscreenMedia || isMinimalUi || iosStandalone || isAndroidReferrer || storedInstalled);
  } catch {
    return false;
  }
}

export default function PwaInstaller() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [showFullGuide, setShowFullGuide] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [activeTab, setActiveTab] = useState<DeviceType>("windows");
  const [installedSuccessfully, setInstalledSuccessfully] = useState(false);

  // الكشف الدقيق عن نوع الجهاز ونظام التشغيل
  const deviceInfo = useMemo(() => {
    if (typeof window === "undefined") {
      return {
        type: "other" as DeviceType,
        osName: "جهازك",
        isIos: false,
        isMac: false,
        isWindows: false,
        isAndroid: false,
        isSmartTv: false,
        isInAppBrowser: false,
        browserName: "المتصفح",
      };
    }

    const ua = window.navigator.userAgent.toLowerCase();
    const isIpad = /ipad/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isIphone = /iphone|ipod/.test(ua);
    const isIos = isIphone || isIpad;
    const isAndroid = /android/.test(ua);
    const isMac = (/macintosh|mac os x/.test(ua) && !isIpad);
    const isWindows = /windows|win32/.test(ua);
    const isSmartTv = /smart-tv|smarttv|googletv|appletv|hbbtv|pov_tv|netcast|viera|boxee|kylo|roku|dlnadoc|ce-html|tizen|webos/.test(ua) || (window.innerWidth >= 1920 && !('ontouchstart' in window) && !isWindows && !isMac);
    
    // فحص المتصفحات الداخلية للتطبيقات (واتساب، تيليغرام، فيسبوك)
    const isInAppBrowser = /fban|fbav|instagram|whatsapp|telegram|line|twitter|snapchat/.test(ua);

    let type: DeviceType = "other";
    let osName = "جهازك الذكي";

    if (isSmartTv) {
      type = "tv";
      osName = "شاشة التلفاز الذكية (Smart TV)";
    } else if (isIos) {
      type = "ios";
      osName = isIpad ? "جهاز iPad (Apple)" : "هاتف iPhone (Apple)";
    } else if (isAndroid) {
      type = "android";
      osName = "هاتف أو تابلت Android";
    } else if (isMac) {
      type = "mac";
      osName = "حاسوب Apple Mac (macOS)";
    } else if (isWindows) {
      type = "windows";
      osName = "حاسوب Windows (سطح المكتب / لابتوب)";
    }

    let browserName = "المتصفح";
    if (/edg/.test(ua)) browserName = "Microsoft Edge";
    else if (/chrome|crios/.test(ua)) browserName = "Google Chrome";
    else if (/safari/.test(ua)) browserName = "Safari";
    else if (/firefox/.test(ua)) browserName = "Firefox";

    return {
      type,
      osName,
      isIos,
      isMac,
      isWindows,
      isAndroid,
      isSmartTv,
      isInAppBrowser,
      browserName,
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // تسجيل الـ Service Worker
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js")
        .then((reg) => {
          // فحص التحديثات
          reg.update().catch(() => {});
        })
        .catch((err) => console.warn("SW register notice:", err));
    }

    const standalone = isStandaloneMode();
    setIsStandalone(standalone);
    if (standalone) return;

    // ضبط التبويب الافتراضي ليكون نفس نوع جهاز المستخدم
    setActiveTab(deviceInfo.type !== "other" ? deviceInfo.type : "windows");

    // الاستماع لحدث التثبيت الأصلي من المتصفح (Chrome, Edge, Android, etc.)
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
      setIsVisible(true);
    };

    const handleInstalled = () => {
      setInstallPrompt(null);
      setIsVisible(false);
      setIsStandalone(true);
      setInstalledSuccessfully(true);
      try {
        localStorage.setItem("opdc_app_installed", "1");
        localStorage.setItem("opdc-pwa-install-dismissed", "1");
        window.dispatchEvent(new CustomEvent('pwa-installed-state-changed'));
      } catch {}
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);

    // حدث مخصص لفتح نافذة التثبيت من أي مكان بالنظام (مثل زر الهيدر)
    const handleOpenInstall = () => {
      setIsVisible(true);
      setShowFullGuide(true);
    };
    window.addEventListener("open-pwa-install", handleOpenInstall);

    // إظهار التنبيه التلقائي للمستخدم بعد مهلة بسيطة إذا لم يكن التطبيق مثبتاً مسبقاً
    const dismissedSession = sessionStorage.getItem("opdc_install_prompt_hidden_session") === "1";
    if (!dismissedSession) {
      const timer = window.setTimeout(() => {
        setIsVisible(true);
      }, 1400);
      return () => window.clearTimeout(timer);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
      window.removeEventListener("open-pwa-install", handleOpenInstall);
    };
  }, [deviceInfo.type]);

  // تنفيذ التثبيت الفوري
  const handleDirectInstall = async () => {
    if (installPrompt) {
      try {
        await installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setInstallPrompt(null);
          setIsVisible(false);
          setIsStandalone(true);
          setInstalledSuccessfully(true);
          try {
            localStorage.setItem("opdc_app_installed", "1");
            localStorage.setItem("opdc-pwa-install-dismissed", "1");
            window.dispatchEvent(new CustomEvent('pwa-installed-state-changed'));
          } catch {}
        }
      } catch (err) {
        console.warn("Direct install prompt error:", err);
        setShowFullGuide(true);
      }
    } else {
      // إذا لم يكن الحدث متاحاً (مثل أجهزة آبل أو الشاشات)، نفتح الدليل المصور فوراً
      setShowFullGuide(true);
    }
  };

  const handleDismiss = () => {
    setIsVisible(false);
    setShowFullGuide(false);
    sessionStorage.setItem("opdc_install_prompt_hidden_session", "1");
  };

  // إذا كان التطبيق مفتوحاً كتطبيق مثبت بالفعل، نخفي النافذة التلقائية
  if (isStandalone) {
    return null;
  }

  return (
    <>
      {/* 1. زر عائم دائم لتثبيت التطبيق يظهر دائماً في الزاوية ما لم يكن مثبتاً */}
      {!isVisible && (
        <button
          type="button"
          onClick={() => {
            setIsVisible(true);
            setShowFullGuide(true);
          }}
          className="fixed bottom-20 left-5 z-[75] flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white font-black text-xs shadow-2xl shadow-emerald-900/40 border border-emerald-400/40 backdrop-blur-xl transition-all duration-300 hover:scale-105 active:scale-95 animate-in fade-in slide-in-from-bottom-5 no-print"
          title="تثبيت التطبيق على جهازك (ماك، ويندوز، آيفون، أندرويد، تلفاز)"
        >
          <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center">
            <Download className="w-3.5 h-3.5 text-white animate-bounce" />
          </div>
          <span>تثبيت التطبيق على جهازك</span>
          <span className="flex h-2 w-2 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-200"></span>
          </span>
        </button>
      )}

      {/* 2. النافذة الرئيسية التفاعلية لتثبيت التطبيق */}
      {isVisible && (
        <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-md animate-in fade-in duration-300 no-print">
          <div className="relative w-full max-w-2xl bg-white dark:bg-[#0c1427] border-2 border-emerald-500/40 dark:border-emerald-500/30 rounded-[2rem] sm:rounded-3xl shadow-2xl shadow-emerald-950/60 overflow-hidden text-right animate-in zoom-in-95 duration-300">
            
            {/* الشريط الزخرفي العلوي */}
            <div className="h-2 w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500" />

            {/* زر الإغلاق */}
            <button
              type="button"
              onClick={handleDismiss}
              className="absolute top-4 left-4 p-2 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors z-20"
              aria-label="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="p-5 sm:p-7 space-y-5 max-h-[85vh] overflow-y-auto">
              
              {/* الرأس: شعار الشركة وهوية التطبيق */}
              <div className="flex items-start gap-4">
                <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0 shadow-inner">
                  <img src="/logo.svg" alt="شعار النظام" className="w-10 h-10 sm:w-12 sm:h-12 object-contain drop-shadow" />
                  <div className="absolute -bottom-1 -left-1 p-1 bg-emerald-600 rounded-lg text-white shadow">
                    <Download className="w-3.5 h-3.5" />
                  </div>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      تطبيق رسمي متجاوب (PWA)
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
                      جهازك: {deviceInfo.osName}
                    </span>
                  </div>

                  <h3 className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white mt-1">
                    تثبيت نظام قسم التنسيق والمتابعة المركزي
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-bold mt-0.5">
                    يعمل كتطبيق مستقل بدون متصفح على الماك، الويندوز، الآيفون، الأندرويد، التابلت، والتلفاز.
                  </p>
                </div>
              </div>

              {/* تنبيه إذا كان المستخدم داخل متصفح WhatsApp أو Telegram */}
              {deviceInfo.isInAppBrowser && (
                <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-black block">أنت تتصفح الرابط عبر متصفح الدردشة الداخلي:</span>
                    يرجى الضغط على القائمة (⋮) واختيار <span className="underline font-black">«فتح في المتصفح الخارجي»</span> (Safari أو Chrome) لتثبيت التطبيق على شاشتك الرئيسية فوراً.
                  </div>
                </div>
              )}

              {/* أزرار التثبيت المباشر أو عرض الدليل */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                {installPrompt ? (
                  <button
                    type="button"
                    onClick={handleDirectInstall}
                    className="flex-1 py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white font-black text-sm sm:text-base flex items-center justify-center gap-2 shadow-xl shadow-emerald-700/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
                  >
                    <Download className="w-5 h-5 animate-pulse" />
                    <span>تثبيت التطبيق الآن بنقرة واحدة</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowFullGuide(!showFullGuide)}
                    className="flex-1 py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white font-black text-sm sm:text-base flex items-center justify-center gap-2 shadow-xl shadow-emerald-700/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
                  >
                    <Sparkles className="w-5 h-5" />
                    <span>{showFullGuide ? "إخفاء خطوات التثبيت" : "عرض خطوات التثبيت على جهازك"}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleDismiss}
                  className="py-3 px-5 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs sm:text-sm transition-colors text-center"
                >
                  المتابعة عبر المتصفح
                </button>
              </div>

              {/* تبويبات الأجهزة المختلفة لتثبيت التطبيق عليها */}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Laptop className="w-4 h-4 text-emerald-500" />
                    <span>طريقة التثبيت حسب نظام التشغيل والجهاز:</span>
                  </span>
                  <span className="text-[10px] text-slate-400 font-bold">اختر نوع جهازك</span>
                </div>

                {/* شريط اختيار نوع الجهاز */}
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab("windows")}
                    className={`py-2 px-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all border ${
                      activeTab === "windows"
                        ? "bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-600/30"
                        : "bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400"
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>الويندوز</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("mac")}
                    className={`py-2 px-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all border ${
                      activeTab === "mac"
                        ? "bg-slate-900 text-white border-slate-700 shadow-md shadow-slate-900/30"
                        : "bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-500"
                    }`}
                  >
                    <Apple className="w-3.5 h-3.5" />
                    <span>الماك (Mac)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("ios")}
                    className={`py-2 px-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all border ${
                      activeTab === "ios"
                        ? "bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-600/30"
                        : "bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400"
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>آيفون وآيباد</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("android")}
                    className={`py-2 px-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all border ${
                      activeTab === "android"
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-md shadow-emerald-600/30"
                        : "bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400"
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>أندرويد</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("tv")}
                    className={`col-span-2 sm:col-span-1 py-2 px-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all border ${
                      activeTab === "tv"
                        ? "bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-600/30"
                        : "bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-purple-400"
                    }`}
                  >
                    <Tv className="w-3.5 h-3.5" />
                    <span>التلفاز الذكي</span>
                  </button>
                </div>

                {/* محتوى الشرح المخصص للجهاز المحدد */}
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#070d1e] border border-slate-200 dark:border-slate-800 space-y-3">
                  
                  {/* أ) ويندوز */}
                  {activeTab === "windows" && (
                    <div className="space-y-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                      <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-black text-sm">
                        <Monitor className="w-4 h-4" />
                        <span>طريقة التثبيت على نظام Windows (حواسيب ولابتوب):</span>
                      </div>
                      <ol className="list-decimal list-inside space-y-1.5 leading-relaxed pr-1">
                        <li>في متصفح <b>Google Chrome</b> أو <b>Microsoft Edge</b>، اضغط على زر <span className="text-emerald-600 dark:text-emerald-400 font-black">«تثبيت التطبيق الآن»</span> أعلاه.</li>
                        <li>أو انقر على أيقونة التثبيت <span className="bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-mono">⊕</span> أو <span className="bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-mono">🖳</span> في شريط العنوان أعلى المتصفح.</li>
                        <li>سيتم إنشاء أيقونة رسمية على <b>سطح المكتب (Desktop)</b> وفي <b>قائمة Start</b> مع إمكانية تثبيته بشريط المهام.</li>
                      </ol>
                    </div>
                  )}

                  {/* ب) ماك */}
                  {activeTab === "mac" && (
                    <div className="space-y-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                      <div className="flex items-center gap-2 text-slate-900 dark:text-white font-black text-sm">
                        <Apple className="w-4 h-4" />
                        <span>طريقة التثبيت على Apple Mac (macOS):</span>
                      </div>
                      <div className="space-y-2 pr-1">
                        <p className="leading-relaxed">
                          <b>عبر Safari (macOS Sonoma أو أحدث):</b> من الشريط العلوي للماك اضغط على قائمة <b>ملف (File)</b> ➡️ ثم اختر <span className="text-cyan-600 dark:text-cyan-400 font-black">«إضافة إلى Dock» (Add to Dock)</span> ➡️ ثم اضغط <b>إضافة (Add)</b>.
                        </p>
                        <p className="leading-relaxed">
                          <b>عبر Chrome أو Edge:</b> اضغط على أيقونة التثبيت <span className="bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px]">⊕</span> في شريط العنوان أعلى المتصفح، وسينشئ التطبيق في مجلد <b>Applications</b> و <b>Launchpad</b>.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* ج) آيفون وآيباد */}
                  {activeTab === "ios" && (
                    <div className="space-y-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                      <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-black text-sm">
                        <Smartphone className="w-4 h-4" />
                        <span>طريقة التثبيت على iPhone و iPad (متصفح Safari):</span>
                      </div>
                      <ol className="list-decimal list-inside space-y-2 leading-relaxed pr-1">
                        <li>
                          اضغط على زر المشاركة السفلي في Safari 
                          <span className="inline-flex items-center gap-1 mx-1.5 px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30 font-black">
                            <Share className="w-3.5 h-3.5" /> (أيقونة المربع وسهم للأعلى)
                          </span>.
                        </li>
                        <li>
                          مرر القائمة لأسفل واضغط على 
                          <span className="inline-flex items-center gap-1 mx-1.5 px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30 font-black">
                            <PlusSquare className="w-3.5 h-3.5" /> إضافة إلى الشاشة الرئيسية (Add to Home Screen)
                          </span>.
                        </li>
                        <li>اضغط على <b>«إضافة» (Add)</b> في الزاوية العلوية ليظهر التطبيق فوراً على شاشة هاتفك مثل تطبيقات App Store.</li>
                      </ol>
                    </div>
                  )}

                  {/* د) أندرويد */}
                  {activeTab === "android" && (
                    <div className="space-y-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                      <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-black text-sm">
                        <Smartphone className="w-4 h-4" />
                        <span>طريقة التثبيت على هواتف وأجهزة Android:</span>
                      </div>
                      <ol className="list-decimal list-inside space-y-1.5 leading-relaxed pr-1">
                        <li>اضغط على زر <span className="text-emerald-600 dark:text-emerald-400 font-black">«تثبيت التطبيق الآن بنقرة واحدة»</span> أعلاه.</li>
                        <li>أو اضغط على النقاط الثلاث <span className="bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[11px] font-mono">⋮</span> في زاوية المتصفح واختر <b>«تثبيت التطبيق» (Install App)</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b>.</li>
                        <li>سيقوم الهاتف بتحميل حزمة التطبيق وتثبيتها مباشرة بين برامج هاتفك الرسمية.</li>
                      </ol>
                    </div>
                  )}

                  {/* هـ) التلفاز الذكي */}
                  {activeTab === "tv" && (
                    <div className="space-y-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                      <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400 font-black text-sm">
                        <Tv className="w-4 h-4" />
                        <span>طريقة التشغيل والتثبيت على شاشات التلفاز الذكية (Smart TV):</span>
                      </div>
                      <ul className="list-disc list-inside space-y-1.5 leading-relaxed pr-1">
                        <li>يدعم شاشات <b>Android TV</b>، <b>Samsung Tizen</b>، و <b>LG webOS</b> بدقة فائقة <b>1080p و 4K</b>.</li>
                        <li>افتح الرابط في متصفح الشاشة، واضغط خيارات المتصفح (⋮) ثم اختر <b>«إضافة إلى الشاشة الرئيسية / تثبيت» (Pin to Home / Install)</b>.</li>
                        <li>يعمل النظام بملء الشاشة Fullscreen مع توافق كامل للألوان والتنقل بجهاز التحكم (Remote Control).</li>
                      </ul>
                    </div>
                  )}
                </div>
              </div>

              {/* مزايا التطبيق المثبت */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-center">
                <div className="p-2.5 rounded-xl bg-slate-100/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                  <span className="block text-xs font-black text-emerald-600 dark:text-emerald-400">⚡ سرعة فائقة</span>
                  <span className="text-[10px] text-slate-500">تحميل فوري للواجهات</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-100/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                  <span className="block text-xs font-black text-cyan-600 dark:text-cyan-400">📱 ملء الشاشة</span>
                  <span className="text-[10px] text-slate-500">بدون شريط المتصفح</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-100/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                  <span className="block text-xs font-black text-indigo-600 dark:text-indigo-400">🔔 إشعارات حية</span>
                  <span className="text-[10px] text-slate-500">تنبيهات الكتب والبريد</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-100/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                  <span className="block text-xs font-black text-purple-600 dark:text-purple-400">🔒 أمان عالي</span>
                  <span className="text-[10px] text-slate-500">معزول ومحمي ومشفر</span>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}
    </>
  );
}
