'use client';

/**
 * النظام يعمل «متصلاً فقط»:
 * عند غياب الاتصال الحقيقي بالخادم أو توقف قاعدة البيانات تُغطّى الشاشة بتنبيه واضح ويُمنع الإدخال،
 * حتى لا يرى الموظف بيانات قديمة من الجهاز ويُدخل بيانات تبدو محفوظة وهي لم تصل.
 */
import React, { useEffect, useState } from 'react';
import { WifiOff, DatabaseZap, RefreshCw, Loader2 } from 'lucide-react';
import { CONN_EVENT, checkNow, getConnState, startConnectivityMonitor, type ConnState } from '@/lib/connectivity';

export default function OnlineGate() {
  const [st, setSt] = useState<ConnState>(() => getConnState());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    startConnectivityMonitor();
    const on = (e: Event) => setSt({ ...(e as CustomEvent<ConnState>).detail });
    window.addEventListener(CONN_EVENT, on);
    setSt(getConnState());
    return () => window.removeEventListener(CONN_EVENT, on);
  }, []);

  const offline = st.checked && !st.online;
  const quota = st.checked && st.online && st.dbBlocked === 'quota';
  if (!offline && !quota) return null;

  const retry = async () => {
    setBusy(true);
    await checkNow();
    setBusy(false);
    if (getConnState().online && !getConnState().dbBlocked) window.location.reload();
  };

  return (
    <div
      dir="rtl"
      role="alertdialog"
      aria-live="assertive"
      className="fixed inset-0 z-[2147483000] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      onKeyDownCapture={(e) => e.stopPropagation()}
    >
      <div className="max-w-lg w-full rounded-3xl bg-white dark:bg-[#0b1d14] border border-rose-300 dark:border-rose-800 shadow-2xl p-6 text-center">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-100 dark:bg-rose-950/60 flex items-center justify-center mb-4">
          {offline ? <WifiOff className="w-7 h-7 text-rose-600" /> : <DatabaseZap className="w-7 h-7 text-rose-600" />}
        </div>
        <h2 className="text-lg font-black text-slate-900 dark:text-white mb-2">
          {offline ? 'لا يوجد اتصال بالإنترنت' : 'قاعدة البيانات متوقفة مؤقتاً'}
        </h2>
        <p className="text-sm font-bold text-slate-600 dark:text-slate-300 leading-relaxed">
          {offline
            ? 'النظام يعمل متصلاً فقط حتى لا تضيع بياناتك. البيانات الظاهرة خلف هذه الرسالة قد تكون قديمة، ولن يُحفظ أي إدخال حتى يعود الاتصال.'
            : 'تجاوز النظام حد الاستخدام اليومي لقاعدة البيانات، فلا يمكن قراءة البيانات أو حفظها الآن. يعود العمل تلقائياً بعد تصفير العداد، أو فور ترقية خطة قاعدة البيانات. لا تُدخل بيانات الآن.'}
        </p>
        <p className="text-xs font-bold text-slate-400 mt-3">
          {offline ? 'يُعاد الفحص تلقائياً كل 15 ثانية، وتختفي الرسالة عند عودة الاتصال.' : 'راجع مدير النظام.'}
        </p>
        <button
          onClick={retry}
          disabled={busy}
          className="mt-5 inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black disabled:opacity-60"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} إعادة المحاولة
        </button>
      </div>
    </div>
  );
}
