'use client';

/**
 * أُوقفت هذه الصفحة: كانت تسمح لأي حساب مسجّل بحذف وإعادة كتابة مجموعة users دفعة واحدة.
 * الإصلاحات تتم الآن عبر سكربتات مراجَعة (scripts/) تعمل تجريبياً قبل التطبيق.
 */

import Link from 'next/link';

export default function RestoreFixDisabledPage() {
  return (
    <div dir="rtl" className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-[#060f0b]">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-3">
        <h1 className="text-lg font-black text-slate-800 dark:text-white">هذه الأداة متوقفة</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 leading-6">
          أداة الإصلاح الجماعي للحسابات أُوقفت حفاظاً على البيانات. تُدار الحسابات والصلاحيات من صفحة إدارة الحسابات فقط.
        </p>
        <Link href="/users" className="inline-block px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-black">
          إدارة الحسابات
        </Link>
      </div>
    </div>
  );
}
