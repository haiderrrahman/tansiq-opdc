"use client";

import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    const msg = String(error?.message || "").toLowerCase();
    if (msg.includes("internal assertion failed") || msg.includes("unexpected state")) {
      if (typeof window !== "undefined") {
        const retryKey = "opdc_global_assertion_recovered";
        if (!sessionStorage.getItem(retryKey)) {
          sessionStorage.setItem(retryKey, "1");
          window.location.reload();
        }
      }
    }
  }, [error]);

  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen bg-slate-50 dark:bg-[#060f0b] text-slate-800 dark:text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 text-center shadow-2xl">
          <h1 className="text-2xl font-black mb-3 text-slate-900 dark:text-white">حدث خلل في تحميل الصفحة</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-7 mb-5">
            تم إيقاف الصفحة البيضاء. اضغط إعادة المحاولة، وإذا بقيت المشكلة سوّي تحديث قوي للمتصفح.
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={() => reset()}
              className="rounded-2xl bg-cyan-600 px-5 py-3 font-black text-white hover:bg-cyan-500 transition-all"
            >
              إعادة المحاولة
            </button>
            <button
              onClick={() => window.location.reload()}
              className="rounded-2xl bg-slate-700 px-5 py-3 font-black text-white hover:bg-slate-600 transition-all"
            >
              تحديث كامل
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
