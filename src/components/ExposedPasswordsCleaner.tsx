"use client";

/**
 * تنبيه للمبرمج/الأدمن: كلمات مرور قديمة محفوظة نصاً مكشوفاً في قاعدة البيانات.
 * لا يُحذف شيء تلقائياً — الحذف بزر صريح.
 */
import React, { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, orderBy, query, updateDoc, deleteField, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { ShieldAlert, Loader2, CheckCircle2 } from 'lucide-react';

type Found = { userDocIds: string[]; sysKeys: string[] };

const FIELDS = ['customPassword', 'password'];

async function scan(): Promise<Found> {
  const ids = new Set<string>();
  for (const f of FIELDS) {
    try {
      // الترتيب حسب الحقل يعيد فقط الوثائق التي تحتوي هذا الحقل
      const snap = await getDocs(query(collection(db, 'users_login'), orderBy(f), limit(1000)));
      snap.forEach((d) => ids.add(d.id));
    } catch { /* */ }
  }
  const sysKeys: string[] = [];
  try {
    const s = await getDoc(doc(db, 'system_settings', 'custom_user_perms'));
    const data: any = s.exists() ? s.data() : {};
    Object.entries(data || {}).forEach(([k, v]: [string, any]) => {
      if (v && typeof v === 'object' && FIELDS.some((f) => v[f] !== undefined)) sysKeys.push(k);
    });
  } catch { /* */ }
  return { userDocIds: Array.from(ids), sysKeys };
}

export default function ExposedPasswordsCleaner({ enabled }: { enabled: boolean }) {
  const [found, setFound] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string>('');

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    scan().then((r) => { if (alive) setFound(r); });
    // تنظيف النسخ المحلية المخزنة في هذا المتصفح (لا تُرسل لأي مكان)
    try {
      ['opdc_users_accounts_cache_v1', 'opdc_custom_user_perms_v4'].forEach((key) => {
        const raw = localStorage.getItem(key);
        if (!raw || !/customPassword|"password"/.test(raw)) return;
        const parsed = JSON.parse(raw);
        const strip = (o: any) => { if (o && typeof o === 'object') FIELDS.forEach((f) => delete o[f]); };
        if (Array.isArray(parsed)) parsed.forEach(strip);
        else if (parsed && typeof parsed === 'object') Object.values(parsed).forEach(strip);
        localStorage.setItem(key, JSON.stringify(parsed));
      });
    } catch { /* */ }
    return () => { alive = false; };
  }, [enabled]);

  if (!enabled || !found) return null;
  const total = found.userDocIds.length + found.sysKeys.length;
  if (total === 0 && !done) return null;

  const clean = async () => {
    setBusy(true);
    let ok = 0; let fail = 0;
    for (const id of found.userDocIds) {
      try {
        await updateDoc(doc(db, 'users_login', id), { customPassword: deleteField(), password: deleteField() });
        ok++;
      } catch { fail++; }
    }
    if (found.sysKeys.length) {
      const patch: Record<string, any> = {};
      found.sysKeys.forEach((k) => FIELDS.forEach((f) => { patch[`${k}.${f}`] = deleteField(); }));
      try { await updateDoc(doc(db, 'system_settings', 'custom_user_perms'), patch); ok += found.sysKeys.length; } catch { fail += found.sysKeys.length; }
    }
    const again = await scan();
    setFound(again);
    setDone(fail ? `حُذفت ${ok}، وتعذر ${fail}` : `تم حذف ${ok} كلمة مرور مكشوفة`);
    setBusy(false);
  };

  return (
    <div className="rounded-2xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 p-4 flex flex-col sm:flex-row sm:items-center gap-3" dir="rtl">
      <div className="flex items-start gap-3 flex-1">
        {total ? <ShieldAlert className="w-6 h-6 text-rose-600 shrink-0" /> : <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />}
        <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
          {total ? (
            <>
              تنبيه أمني: توجد <span className="text-rose-700 dark:text-rose-400">{total}</span> كلمة مرور قديمة محفوظة نصاً مكشوفاً في قاعدة البيانات
              (يمكن لأي شخص قراءتها). الدخول لم يعد يعتمد عليها — احذفها.
            </>
          ) : done}
          {total > 0 && done ? <div className="text-xs mt-1 text-slate-500">{done}</div> : null}
        </div>
      </div>
      {total > 0 && (
        <button
          onClick={clean}
          disabled={busy}
          className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-black flex items-center gap-2 disabled:opacity-60"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} حذف كلمات المرور المكشوفة
        </button>
      )}
    </div>
  );
}
