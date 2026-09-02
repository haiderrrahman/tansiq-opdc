"use client";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 dark:bg-[#050810] text-slate-800 dark:text-white flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-3xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 p-6 text-center shadow-2xl">
        <h1 className="text-2xl font-black mb-3">تعذر تحميل الصفحة</h1>
        <p className="text-sm text-slate-300 leading-7 mb-5">اضغط إعادة المحاولة لتحديث ملفات الصفحة.</p>
        <button onClick={() => reset()} className="rounded-2xl bg-cyan-600 px-5 py-3 font-black text-white hover:bg-cyan-500">إعادة المحاولة</button>
      </div>
    </div>
  );
}
