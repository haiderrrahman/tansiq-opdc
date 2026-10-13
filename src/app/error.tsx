"use client";

import { useEffect } from "react";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("AppError caught:", error);
  }, [error]);

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 dark:bg-[#050810] text-slate-800 dark:text-white flex items-center justify-center p-6">
      <div className="max-w-lg w-full rounded-3xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-6 text-center shadow-2xl">
        <h1 className="text-2xl font-black mb-3">تعذر تحميل الصفحة</h1>
        <p className="text-sm text-slate-500 dark:text-slate-300 leading-7 mb-4">
          حدث خطأ أثناء تحميل محتوى الصفحة. اضغط إعادة المحاولة لتحديث الصفحة.
        </p>
        {error?.message && (
          <div className="mb-5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-mono text-left break-all max-h-32 overflow-y-auto">
            {error.message}
          </div>
        )}
        <div className="flex items-center justify-center gap-3">
          <button onClick={() => reset()} className="rounded-2xl bg-cyan-600 px-6 py-3 font-black text-white hover:bg-cyan-500 shadow-lg shadow-cyan-600/20 transition-all">
            إعادة المحاولة
          </button>
          <button onClick={() => window.location.reload()} className="rounded-2xl bg-slate-700 px-6 py-3 font-black text-white hover:bg-slate-600 transition-all">
            تحديث كامل
          </button>
        </div>
      </div>
    </div>
  );
}

