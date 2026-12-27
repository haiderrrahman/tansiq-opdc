'use client';

/**
 * الجدول الكامل لملاك ومنتسبي وعقود القسم بأعمدة «استمارة طلب بيانات منتسبي قسم شؤون الموظفين» (32 حقلاً).
 * مصدر كل خلية بالترتيب:
 *  1. ما أرسله الموظف في الاستمارة (التجميع المركزي) — إن وُجد
 *  2. بيانات ملف SPSS المضافة لجدول الملاك (hrForm)
 *  3. بيانات جدول الملاك نفسه والقيم الافتراضية للاستمارة
 * الحقول الشخصية الحساسة (رقم البطاقة، اسم الأم، السكن، التولد، الحالة الزوجية) تظهر لمن يملك صلاحية التعديل فقط.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Download, Loader2 } from 'lucide-react';
import { db } from '@/lib/firebase';
import { OFFICIAL_HR_DATA_FIELDS, OFFICIAL_HR_DATA_FORM_ID, isSmartFormFieldVisible, prefillDynamicFormValues, formatIraqDateDisplay, normalizeArabicPersonName } from '@/lib/officialHrForms';
import { exportReportXlsx } from '@/lib/xlsxReports';

const SENSITIVE = new Set([
  'motherFullName3', 'unifiedCardNumber', 'birthDate', 'maritalStatus', 'childrenAllowanceCount',
  'residenceGov', 'residenceDistrict', 'residenceSubdistrict',
]);

const norm = (v: any) => String(v ?? '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/[ًٌٍَُِّْـ]/g, '').replace(/\s+/g, ' ').trim();

export default function StaffFullFormTable({ staff, canSeeSensitive }: { staff: any[]; canSeeSensitive: boolean }) {
  const [subs, setSubs] = useState<any[]>([]);
  const [hubSubs, setHubSubs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    // الإجابات تُقرأ فقط عند فتح الجدول الكامل (لا قراءات في العرض العادي)
    const u1 = onSnapshot(
      query(collection(db, 'employee_form_submissions'), where('recordId', '==', OFFICIAL_HR_DATA_FORM_ID)),
      (s) => { setSubs(s.docs.map((d) => ({ id: d.id, ...d.data() }))); setLoading(false); },
      () => setLoading(false)
    );
    const u2 = onSnapshot(
      query(collection(db, 'developer_chats', 'employee_form_submissions_hub', 'messages'), where('recordId', '==', OFFICIAL_HR_DATA_FORM_ID)),
      (s) => setHubSubs(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => {}
    );
    return () => { u1(); u2(); };
  }, []);

  const fields = OFFICIAL_HR_DATA_FIELDS;

  const rows = useMemo(() => {
    const byKey = new Map<string, any>();
    [...hubSubs, ...subs].forEach((x) => byKey.set(x.employeeId || x.id, x));
    const all = Array.from(byKey.values());
    // مطابقة إجابة الاستمارة بصاحبها بدقة: بالمعرّفات أولاً، ثم بالاسم الكامل المطابق تماماً فقط إذا لم يشترك فيه غيره.
    // (كانت مطابقة بداية الاسم تنسب استمارة موظف لآخر يشبهه اسماً فيظهر من لم يرسل «مُرسلة» وببيانات غيره)
    const pn = (v: any) => normalizeArabicPersonName(norm(v));
    const nameCount = new Map<string, number>();
    staff.forEach((e) => { const k = pn(e.name); if (k) nameCount.set(k, (nameCount.get(k) || 0) + 1); });
    return staff.map((emp) => {
      const ids = new Set([emp.id, emp.uid, emp.firestoreDocId, emp.officialId, emp.username].map((x: any) => String(x || '').trim()).filter(Boolean));
      const empName = pn(emp.name);
      const prev = pn(emp.previousName);
      const sub = all.find((s) => [s.employeeId, s.employeeOfficialId, s.employeeUid, s.uid].some((x: any) => x && ids.has(String(x).trim())))
        || all.find((s) => {
          const sn = pn(s.employeeName || s.fullName);
          if (!sn) return false;
          if (empName && sn === empName && (nameCount.get(empName) || 0) === 1) return true;
          return Boolean(prev && sn === prev);
        });
      const base = prefillDynamicFormValues(fields, emp);
      const fromFile: Record<string, string> = emp.hrForm || {};
      const fromSub: Record<string, any> = sub?.dynamicValues || {};
      const values: Record<string, string> = {};
      fields.forEach((f) => {
        const subVal = String(fromSub[f.key] ?? '').trim();
        const fileVal = String(fromFile[f.key] ?? '').trim();
        const isDefault = f.defaultValue !== undefined && subVal === String(f.defaultValue);
        // إجابة الموظف أولاً، ثم الملف الرسمي (إن كانت إجابة الموظف قيمة افتراضية لم يغيرها)، ثم الجدول
        let v = subVal && !(isDefault && fileVal) ? subVal : fileVal || subVal || String(base[f.key] ?? '');
        if (f.key === 'fullName4') v = fileVal || subVal || emp.name || '';
        if (f.type === 'date') v = formatIraqDateDisplay(v);
        values[f.key] = SENSITIVE.has(f.key) && !canSeeSensitive ? (v ? '••••' : '') : v;
      });
      // الاستمارة «مكتملة» فقط إذا أرسلها الموظف بنفسه وكانت كل حقولها المطلوبة (الظاهرة) مملوءة؛ تعبئة الجدول لا تجعلها مُرسلة
      const missing = fields.filter((f) => f.required && isSmartFormFieldVisible(f, values) && !String(values[f.key] || '').replace('••••', 'x').trim()).length;
      const submitted = Boolean(sub && (sub.status === undefined || sub.status === 'submitted' || sub.status === 'approved' || sub.status === 'reviewed'));
      const verifiedCode = String(sub?.verificationCode || '').trim();
      const isOfficialVerified = Boolean(sub?.isOfficialVerified || sub?.verifiedSource === 'employee_profile');
      return { emp, submitted, missing, values, verifiedCode, isOfficialVerified };
    });
  }, [staff, subs, hubSubs, fields, canSeeSensitive]);

  const exportExcel = async () => {
    setExporting(true);
    try {
      await exportReportXlsx({
        fileName: `الجدول_الكامل_لملاك_القسم_${new Date().toISOString().split('T')[0]}`,
        title: 'قسم التنسيق والمتابعة المركزي - الجدول الكامل لملاك ومنتسبي وعقود القسم (حقول استمارة شؤون الموظفين)',
        meta: `عدد المنتسبين: ${rows.length} | أرسلوا الاستمارة: ${rows.filter((r) => r.submitted).length} | لم يرسلوا: ${rows.filter((r) => !r.submitted).length}`,
        fields: [{ name: '__seq', label: 'ت' }, ...fields.map((f) => ({ name: f.key, label: f.label })), { name: '__type', label: 'نوع التعيين' }, { name: '__sub', label: 'حالة الاستمارة' }],
        rows: rows.map((r, i) => ({ __seq: i + 1, ...r.values, __type: r.emp.employmentType || '', __sub: !r.submitted ? 'غير مُرسلة' : r.missing ? `مُرسلة — ناقصة (${r.missing})` : 'مُرسلة ومكتملة' })),
      });
    } finally { setExporting(false); }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-2">
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          الخلية تُملأ من إجابة الموظف في الاستمارة، ثم من ملف الملاك المرفوع، ثم من جدول الملاك.
          {!canSeeSensitive && ' الحقول الشخصية مخفية.'}
        </div>
        <button onClick={exportExcel} disabled={exporting} className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-60">
          {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} تصدير الجدول الكامل Excel
        </button>
      </div>
      <div className="overflow-auto max-h-[75vh] rounded-2xl border border-slate-200 dark:border-slate-700">
        <table className="min-w-max text-xs text-right" data-no-filter="true">
          <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800">
            <tr>
              <th className="p-2 font-black text-center sticky right-0 bg-slate-100 dark:bg-slate-800">ت</th>
              {fields.map((f) => (
                <th key={f.key} className="p-2 font-black text-slate-700 dark:text-slate-200 max-w-[180px] whitespace-normal leading-snug">{f.label}</th>
              ))}
              <th className="p-2 font-black">نوع التعيين</th>
              <th className="p-2 font-black">الاستمارة</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((r, i) => (
              <tr key={r.emp.firestoreDocId || r.emp.id || i} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                <td className="p-2 text-center text-slate-400 font-bold sticky right-0 bg-white dark:bg-[#0c1a13]">{i + 1}</td>
                {fields.map((f) => (
                  <td key={f.key} className={`p-2 whitespace-nowrap font-bold ${f.key === 'fullName4' ? 'text-slate-900 dark:text-white font-black' : 'text-slate-700 dark:text-slate-300'}`}>{r.values[f.key] || '—'}</td>
                ))}
                <td className="p-2 whitespace-nowrap font-bold">{r.emp.employmentType || '—'}</td>
                <td className="p-2 whitespace-nowrap">
                  <div className="flex items-center gap-1">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${r.submitted && !r.missing ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : r.submitted ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'}`}>
                      {!r.submitted ? 'غير مُرسلة' : r.missing ? `موثقة — ناقصة (${r.missing})` : (r.isOfficialVerified ? 'موثقة رسمياً ومكتملة' : 'مُرسلة ومكتملة')}
                    </span>
                    {r.verifiedCode && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px] font-mono font-bold text-slate-500 dark:text-slate-400" dir="ltr">
                        {r.verifiedCode}
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
