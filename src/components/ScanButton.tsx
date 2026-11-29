'use client';

/** زر موحّد «سحب من السكنر» يمكن وضعه بجانب أي حقل مرفق */
import React, { useState } from 'react';
import { ScanLine, Loader2, Settings2 } from 'lucide-react';
import { scanToDataUrl, openScannerSetup, isWindowsDesktop } from '@/lib/scannerBridge';
import { compressDocumentScan } from '@/lib/imageCompression';
import { globalShowAlert } from '@/components/UIProvider';

export default function ScanButton({ onScanned, label = 'سحب من السكنر', className = '' }: {
  onScanned: (dataUrl: string) => void;
  label?: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const raw = await scanToDataUrl();
      let out = raw;
      try { out = await compressDocumentScan(raw); } catch { /* نستخدم الأصل */ }
      onScanned(out);
      globalShowAlert('تم سحب المستند من السكنر وإرفاقه بنجاح ✓', 'success');
    } catch (e: any) {
      globalShowAlert(e?.message || 'تعذّر السحب من السكنر', 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex items-center gap-1">
      <button type="button" onClick={run} disabled={busy}
        className={`inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl font-black text-sm bg-petrol-700 hover:bg-petrol-800 text-white disabled:opacity-60 ${className}`}>
        {busy ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden /> : <ScanLine className="w-5 h-5" aria-hidden />}
        {busy ? 'جارٍ السحب من السكنر…' : label}
      </button>
      {typeof window !== 'undefined' && isWindowsDesktop() && (
        <button
          type="button"
          onClick={openScannerSetup}
          title="إعدادات واختيار السكنر العامل"
          className="inline-flex items-center justify-center h-11 w-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-petrol-500"
        >
          <Settings2 className="w-4 h-4" />
        </button>
      )}
    </span>
  );
}
