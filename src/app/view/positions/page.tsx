'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import PublicViewShell from '@/components/PublicViewShell';
import {
  BRANCH_REPORTS,
  CATEGORY_TITLES,
  DIVISION_LABELS,
  DIVISION_PREFIXES,
  getCandidateCollectionNames,
  getDefaultReportMonth,
  getReportRowValue,
  matchesReportPeriod,
  isPercentageField,
  type BranchReportConfig,
} from '@/lib/branchReports';
import '@/lib/branchBaselineData';
import { getBaselineDocsForCollection, getPermanentStoredDocs } from '@/lib/branchReportBaseline';
import { Calendar, Globe, Layers, Search, BarChart3, Building2 } from 'lucide-react';

const DIVISIONS = ['middle', 'south', 'central', 'western'] as const;

function PositionsReadOnlyBody() {
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getDefaultReportMonth());
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDivision, setSelectedDivision] = useState<string>('all');
  const [selectedReportKey, setSelectedReportKey] = useState<string>(() => BRANCH_REPORTS[0]?.key || '');
  const [search, setSearch] = useState('');
  const [liveDocsMap, setLiveDocsMap] = useState<Record<string, any[]>>({});
  const [loading, setLoading] = useState(true);

  const filteredReports = useMemo(() => {
    return BRANCH_REPORTS.filter((r) => selectedCategory === 'all' || r.category === selectedCategory);
  }, [selectedCategory]);

  const activeReport: BranchReportConfig | undefined = useMemo(() => {
    return filteredReports.find((r) => r.key === selectedReportKey) || filteredReports[0] || BRANCH_REPORTS[0];
  }, [filteredReports, selectedReportKey]);

  useEffect(() => {
    if (!activeReport) return;
    setLoading(true);
    const unsubs: Array<() => void> = [];
    const nextMap: Record<string, any[]> = {};

    const targetDivs = selectedDivision === 'all' ? DIVISIONS : ([selectedDivision] as const);

    targetDivs.forEach((divKey) => {
      const colNames = getCandidateCollectionNames(divKey, activeReport);
      colNames.forEach((colName) => {
        const unsub = onSnapshot(
          collection(db, colName),
          (snap) => {
            nextMap[`${divKey}::${colName}`] = snap.docs.map((d) => ({
              id: d.id,
              _divisionKey: divKey,
              ...(d.data() as any),
            }));
            setLiveDocsMap({ ...nextMap });
            setLoading(false);
          },
          () => {
            setLoading(false);
          }
        );
        unsubs.push(unsub);
      });
    });

    const t = window.setTimeout(() => setLoading(false), 2500);
    return () => {
      window.clearTimeout(t);
      unsubs.forEach((u) => {
        try { u(); } catch {}
      });
    };
  }, [activeReport, selectedDivision]);

  const rows = useMemo(() => {
    if (!activeReport) return [];
    const targetDivs = selectedDivision === 'all' ? DIVISIONS : ([selectedDivision] as const);
    const all: any[] = [];
    const seen = new Set<string>();

    targetDivs.forEach((divKey) => {
      const colNames = getCandidateCollectionNames(divKey, activeReport);
      colNames.forEach((colName) => {
        const live = liveDocsMap[`${divKey}::${colName}`] || [];
        const base = getBaselineDocsForCollection(colName) || [];
        const perm = getPermanentStoredDocs(colName) || [];
        const combined = live.length > 0 ? live : [...perm, ...base];

        combined.forEach((docItem: any, idx: number) => {
          if (!docItem || docItem.isDeleted === true) return;
          if (!matchesReportPeriod(docItem, { periodType: activeReport.period, targetMonth: selectedMonth })) return;
          const uid = `${divKey}_${docItem.id || idx}_${String(docItem.branch || docItem.entity || docItem.station || '')}`;
          if (seen.has(uid)) return;
          seen.add(uid);
          all.push({ ...docItem, _divisionKey: divKey });
        });
      });
    });

    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter((r) => {
      const hay = JSON.stringify(r).toLowerCase();
      return hay.includes(q);
    });
  }, [activeReport, liveDocsMap, selectedDivision, selectedMonth, search]);

  const numericTotals = useMemo(() => {
    if (!activeReport) return [];
    const fields = activeReport.fields || [];
    const out: Array<{ label: string; value: string }> = [];
    fields.forEach((f) => {
      if (f.type !== 'number' && !(activeReport.totalFields || []).includes(f.name)) return;
      if (['ت', 'التسلسل', 'تسلسل'].includes(String(f.label || '').trim())) return;
      const vals = rows.map((r) => Number(String(getReportRowValue(r, f) ?? 0).replace(/,/g, '').trim()) || 0);
      if (vals.length === 0) return;
      if (isPercentageField(f)) {
        const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
        out.push({ label: f.label, value: `${avg.toFixed(1)}%` });
      } else {
        const sum = vals.reduce((a, b) => a + b, 0);
        out.push({ label: f.label, value: sum.toLocaleString('en-US', { maximumFractionDigits: 2 }) });
      }
    });
    return out.slice(0, 4);
  }, [activeReport, rows]);

  const coveredDivisionsCount = useMemo(() => {
    const s = new Set(rows.map((r) => r._divisionKey).filter(Boolean));
    return s.size;
  }, [rows]);

  return (
    <div className="space-y-5">
      {/* فلاتر الشهر والشعبة والفئة والموقف */}
      <div className="p-4 rounded-2xl bg-white shadow-sm border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-emerald-600" />
            <span>الشهر / الفترة</span>
          </label>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-300 text-xs font-mono font-bold text-slate-900"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5 text-cyan-600" />
            <span>الشعبة</span>
          </label>
          <select
            value={selectedDivision}
            onChange={(e) => setSelectedDivision(e.target.value)}
            className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-slate-900"
          >
            <option value="all">كافة الشعب الأربعة</option>
            {DIVISIONS.map((dk) => (
              <option key={dk} value={dk}>
                {DIVISION_LABELS[dk] || dk}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
            <Layers className="w-3.5 h-3.5 text-amber-600" />
            <span>الفئة</span>
          </label>
          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              const first = BRANCH_REPORTS.find((r) => e.target.value === 'all' || r.category === e.target.value);
              if (first) setSelectedReportKey(first.key);
            }}
            className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-slate-900"
          >
            <option value="all">جميع الفئات</option>
            {Object.entries(CATEGORY_TITLES).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
            <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
            <span>الموقف / التقرير</span>
          </label>
          <select
            value={activeReport?.key || ''}
            onChange={(e) => setSelectedReportKey(e.target.value)}
            className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-300 text-xs font-bold text-slate-900"
          >
            {filteredReports.map((r) => (
              <option key={r.key} value={r.key}>{r.title}</option>
            ))}
          </select>
        </div>
      </div>

      {/* بطاقات المؤشرات */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="p-4 rounded-2xl bg-white shadow-sm border border-slate-200">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
            <span>إجمالي القيود</span>
            <Globe className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2">{rows.length}</div>
        </div>
        <div className="p-4 rounded-2xl bg-cyan-50 border border-cyan-500/30">
          <div className="text-[11px] font-bold text-cyan-700">الشعب المغطاة</div>
          <div className="text-2xl font-black text-cyan-200 mt-2">{coveredDivisionsCount} / 4</div>
        </div>
        {numericTotals.map((t) => (
          <div key={t.label} className="p-4 rounded-2xl bg-indigo-950/35 border border-indigo-500/30">
            <div className="text-[11px] font-bold text-indigo-700 truncate" title={t.label}>{t.label}</div>
            <div className="text-xl font-black text-slate-900 mt-2 font-mono" dir="ltr">{t.value}</div>
          </div>
        ))}
      </div>

      {/* بحث داخل الجدول */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-600 absolute right-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="بحث داخل قيود الموقف الكلي (الفرع، المحطة، المنتج، الملاحظات)..."
          className="w-full h-10 pr-10 pl-3 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
      </div>

      {/* جدول الموقف الكلي (قراءة فقط) */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-sm font-bold text-slate-600">جاري تحميل المواقف الكلية...</div>
        ) : !activeReport || rows.length === 0 ? (
          <div className="py-16 text-center text-sm font-bold text-slate-600">
            لا توجد قيود مسجلة لهذا الموقف خلال ({selectedMonth}).
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[70vh]">
            <table className="min-w-max w-full text-right text-xs border-collapse">
              <thead className="sticky top-0 z-10 bg-white text-slate-800 border-b border-slate-300">
                <tr>
                  <th className="p-3 font-black text-center">ت</th>
                  <th className="p-3 font-black">الشعبة</th>
                  {(activeReport.fields || []).map((f) => (
                    <th key={f.name} className="p-3 font-black max-w-[190px] whitespace-normal leading-snug">
                      {f.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {rows.map((r, idx) => (
                  <tr key={r.id || idx} className="hover:bg-slate-100 transition">
                    <td className="p-3 text-center text-slate-600 font-bold">{idx + 1}</td>
                    <td className="p-3 whitespace-nowrap font-black text-cyan-700">
                      {DIVISION_LABELS[r._divisionKey as keyof typeof DIVISION_LABELS] || r._divisionKey || '—'}
                    </td>
                    {(activeReport.fields || []).map((f) => {
                      const val = getReportRowValue(r, f);
                      return (
                        <td key={f.name} className="p-3 whitespace-nowrap font-bold text-slate-800">
                          {val !== undefined && val !== null && String(val).trim() !== '' ? String(val) : '—'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PublicPositionsViewPage() {
  return (
    <PublicViewShell
      viewKey="positions"
      title="المواقف الكلية للشعب الأربعة — لوحة مدير القسم"
      subtitle="استعراض الموقف الشهري والأسبوعي الموحد للشعب الأربعة (الفرات الأوسط، الجنوبية، المركزية، الغربية) — للاطلاع فقط"
    >
      <PositionsReadOnlyBody />
    </PublicViewShell>
  );
}
