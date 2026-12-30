'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import PublicViewShell from '@/components/PublicViewShell';
import {
  BUILTIN_OFFICIAL_FORMS,
  OFFICIAL_HR_DATA_FORM_ID,
  SmartFormField,
  isSmartFormFieldVisible,
  formatIraqDateDisplay,
} from '@/lib/officialHrForms';
import { Search, ClipboardList, CheckCircle2, ShieldCheck, Globe, MapPin } from 'lucide-react';

// إخفاء الحقول الشخصية الحساسة في رابط الاطلاع العام حفاظاً على الخصوصية
const SENSITIVE_PUBLIC_KEYS = new Set([
  'motherFullName3',
  'unifiedCardNumber',
  'birthDate',
  'maritalStatus',
  'childrenAllowanceCount',
  'residenceGov',
  'residenceDistrict',
  'residenceSubdistrict',
  'residenceAddress',
  'phone',
  'martyrsLaw',
  'politicalPrisonersLaw',
  'politicalDismissalLaw',
  'minoritiesInfo',
]);

function FormsReadOnlyBody() {
  const [selectedFormId, setSelectedFormId] = useState<string>(OFFICIAL_HR_DATA_FORM_ID);
  const [customForms, setCustomForms] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [deptFilter, setDeptFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const uForms = onSnapshot(
      collection(db, 'admin_forms'),
      (snap) => {
        setCustomForms(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
      },
      () => {}
    );
    const uSubs = onSnapshot(
      collection(db, 'employee_form_submissions'),
      (snap) => {
        setSubmissions(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => {
      uForms();
      uSubs();
    };
  }, []);

  const allForms = useMemo(() => {
    const map = new Map<string, any>();
    BUILTIN_OFFICIAL_FORMS.forEach((f) => map.set(f.id, f));
    customForms.forEach((f) => {
      if (!map.has(f.id)) map.set(f.id, f);
    });
    return Array.from(map.values());
  }, [customForms]);

  const activeForm = useMemo(
    () => allForms.find((f) => f.id === selectedFormId) || BUILTIN_OFFICIAL_FORMS[0],
    [allForms, selectedFormId]
  );

  const visibleFields: SmartFormField[] = useMemo(() => {
    const raw: SmartFormField[] = Array.isArray(activeForm?.customFields) ? activeForm.customFields : [];
    return raw.filter((f) => !SENSITIVE_PUBLIC_KEYS.has(f.key));
  }, [activeForm]);

  const formRows = useMemo(() => {
    return submissions
      .filter((s) => s.recordId === activeForm?.id && s.notApplicable !== true && s.status !== 'not_applicable')
      .sort((a, b) => String(a.employeeName || a.fullName || '').localeCompare(String(b.employeeName || b.fullName || ''), 'ar'));
  }, [submissions, activeForm]);

  const departments = useMemo(() => {
    const set = new Set<string>();
    formRows.forEach((r) => {
      if (r.employeeDepartment) set.add(String(r.employeeDepartment));
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [formRows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return formRows.filter((r) => {
      if (deptFilter !== 'all' && String(r.employeeDepartment || '') !== deptFilter) return false;
      if (q) {
        const hay = `${r.employeeName || ''} ${r.fullName || ''} ${r.employeeDepartment || ''} ${r.verificationCode || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [formRows, deptFilter, search]);

  const verifiedCount = useMemo(
    () => filtered.filter((r) => r.isOfficialVerified || r.verifiedSource === 'employee_profile').length,
    [filtered]
  );

  return (
    <div className="space-y-5">
      {/* اختيار الاستمارة */}
      <div className="flex flex-wrap gap-2">
        {allForms.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setSelectedFormId(f.id)}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black border transition cursor-pointer ${
              selectedFormId === f.id
                ? 'bg-indigo-600 text-white border-indigo-500 shadow-lg shadow-indigo-600/20'
                : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-500/50'
            }`}
          >
            {f.title}
          </button>
        ))}
      </div>

      {/* إحصائيات الاستمارة */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-white shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600">
            <span>إجمالي الاستمارات المُرسلة</span>
            <ClipboardList className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{filtered.length}</div>
        </div>
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-500/30">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
            <span>موثقة رسمياً من الملف الشخصي</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-700 mt-2">{verifiedCount}</div>
        </div>
        <div className="p-4 rounded-2xl bg-cyan-50 border border-cyan-500/30 col-span-2 lg:col-span-1">
          <div className="text-xs font-bold text-cyan-700">حماية الخصوصية</div>
          <div className="text-xs font-black text-cyan-200 mt-2 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>البيانات الشخصية الحساسة مخفية تلقائياً في وضع الاطلاع</span>
          </div>
        </div>
      </div>

      {/* بحث وفلترة */}
      <div className="p-4 rounded-2xl bg-white shadow-sm border border-slate-200 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-600 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم الموظف أو الشعبة أو رمز التوثيق..."
            className="w-full h-10 pr-10 pl-3 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="h-10 px-3 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-slate-900"
        >
          <option value="all">كافة الشعب</option>
          {departments.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
      </div>

      {/* جدول الاستمارات (قراءة فقط) */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-sm font-bold text-slate-600">جاري تحميل الاستمارات...</div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-sm font-bold text-slate-600">لا توجد استمارات مرسلة لهذه الفئة حالياً.</div>
        ) : (
          <div className="overflow-x-auto max-h-[70vh]">
            <table className="min-w-max w-full text-right text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-white text-slate-800 border-b border-slate-300">
                <tr>
                  <th className="p-3 font-black text-center">ت</th>
                  <th className="p-3 font-black">التوثيق</th>
                  {visibleFields.map((f) => (
                    <th key={f.key} className="p-3 font-black max-w-[180px] whitespace-normal leading-snug">
                      {f.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {filtered.map((sub, idx) => {
                  const vals = sub.dynamicValues || {};
                  return (
                    <tr key={sub.id || idx} className="hover:bg-slate-100 transition">
                      <td className="p-3 text-center text-slate-600 font-bold">{idx + 1}</td>
                      <td className="p-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 border border-emerald-500/30 text-[10px] font-black">
                          <ShieldCheck className="w-3 h-3" />
                          <span>{sub.verificationCode || 'موثقة رسمياً'}</span>
                        </span>
                      </td>
                      {visibleFields.map((f) => {
                        if (!isSmartFormFieldVisible(f, vals)) {
                          return <td key={f.key} className="p-3 text-slate-600">—</td>;
                        }
                        const raw = vals[f.key];
                        const disp = f.type === 'date' ? formatIraqDateDisplay(raw) : String(raw ?? '').trim();
                        if (f.key === 'studyLocation' && disp === 'خارج العراق') {
                          return (
                            <td key={f.key} className="p-3 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/20 text-indigo-700 border border-indigo-500/40 font-black text-[11px]">
                                <Globe className="w-3 h-3" /> خارج العراق
                              </span>
                            </td>
                          );
                        }
                        if (f.key === 'studyLocation' && disp === 'داخل العراق') {
                          return (
                            <td key={f.key} className="p-3 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-700 border border-emerald-500/40 font-black text-[11px]">
                                <MapPin className="w-3 h-3" /> داخل العراق
                              </span>
                            </td>
                          );
                        }
                        return (
                          <td key={f.key} className="p-3 whitespace-nowrap font-bold text-slate-800">
                            {disp || '—'}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PublicFormsViewPage() {
  return (
    <PublicViewShell
      viewKey="forms"
      title="الاستمارات الرسمية ونسب الإنجاز — استعراض كلي"
      subtitle="استعراض الاستمارات الرسمية الموثقة من الملفات الشخصية (قراءة فقط مع حماية البيانات الحساسة)"
    >
      <FormsReadOnlyBody />
    </PublicViewShell>
  );
}
