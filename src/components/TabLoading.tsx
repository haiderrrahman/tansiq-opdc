'use client';
/** هيكل تحميل خفيف يظهر لجزء من الثانية أثناء جلب تبويب لأول مرة */
export default function TabLoading() {
  return (
    <div className="w-full py-10 flex flex-col items-center justify-center gap-3" role="status" aria-live="polite">
      <span className="w-9 h-9 rounded-full border-4 border-petrol-600 border-t-transparent animate-spin" aria-hidden />
      <span className="text-sm font-bold text-slate-600 dark:text-slate-300">جارٍ التحميل…</span>
    </div>
  );
}
