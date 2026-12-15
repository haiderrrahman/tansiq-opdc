'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import {
  Calendar, CheckCircle2, Clock, Printer, RefreshCw, Plus,
  Briefcase, Plane, AlertTriangle, Sparkles, Filter, ChevronDown, ChevronUp
} from 'lucide-react';
import { db } from '@/lib/firebase';
import { areSameEmployeeNames } from '@/lib/officialHrForms';

interface UnifiedAttendanceBoardProps {
  employeeId: string;
  employeeName: string;
  employeeDepartment?: string;
  employeeCandidateIds?: string[];
  initialFilter?: 'all' | 'attendance' | 'leaves' | 'sick_leaves' | 'time_offs' | 'overtime' | 'missions' | 'work_duties' | 'absences';
  onOpenLeaveForm?: () => void;
  onOpenTab?: (tabId: string) => void;
}

const ARABIC_MONTHS = [
  'كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران',
  'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول',
];

const ARABIC_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function normAr(val?: string): string {
  return String(val || '')
    .replace(/[إأآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[ًٌٍَُِّْـ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function toIsoDate(val: any): string {
  if (!val) return '';
  if (typeof val === 'string') {
    const m = val.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    const dmy = val.trim().match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  if (typeof val?.toDate === 'function') {
    const d = val.toDate();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  if (typeof val?.seconds === 'number') {
    const d = new Date(val.seconds * 1000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  return '';
}

function getRecentMonths(count = 6): Array<{ key: string; label: string; year: number; month: number }> {
  const now = new Date();
  const out: Array<{ key: string; label: string; year: number; month: number }> = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    out.push({
      key: `${y}-${String(m).padStart(2, '0')}`,
      label: ARABIC_MONTHS[m - 1] || String(m),
      year: y,
      month: m,
    });
  }
  return out;
}

function getDayOfWeek(dateStr: string): { idx: number; ar: string; isWeekend: boolean } {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return { idx: 0, ar: '', isWeekend: false };
  const dt = new Date(y, m - 1, d);
  const idx = dt.getDay();
  return { idx, ar: ARABIC_DAYS[idx] || '', isWeekend: idx === 5 || idx === 6 };
}

type CategoryKey = 'attendance' | 'leaves' | 'sick_leaves' | 'time_offs' | 'overtime' | 'missions' | 'work_duties' | 'absences';

interface UnifiedEntry {
  id: string;
  date: string;
  category: CategoryKey;
  statusText: string;
  title: string;
  details: string;
  hours?: number;
  approvalBadge?: string;
  approvalTone?: 'green' | 'amber' | 'sky';
  source: 'morning_status' | 'record';
}

function mapStatusToCategory(rawStatus: string, fallbackType?: string): CategoryKey {
  if (fallbackType === 'overtime') return 'overtime';
  if (fallbackType === 'time_offs') return 'time_offs';
  if (fallbackType === 'missions') return 'missions';
  if (fallbackType === 'work_duties') return 'work_duties';
  if (fallbackType === 'absences') return 'absences';
  if (fallbackType === 'sick_leaves') return 'sick_leaves';
  if (fallbackType === 'leaves') return 'leaves';

  const s = String(rawStatus || '').trim();
  if (!s || s === 'حضور') return 'attendance';
  if (s.includes('مرضية') || s.includes('عجز طبي')) return 'sick_leaves';
  if (s.includes('زمنية') || s.includes('استئذان')) return 'time_offs';
  if (s.includes('إضافي') || s.includes('اضافي')) return 'overtime';
  if (s.includes('إيفاد') || s.includes('ايفاد')) return 'missions';
  if (s.includes('واجب')) return 'work_duties';
  if (s.includes('غياب')) return 'absences';
  if (s.includes('إجازة') || s.includes('اجازة') || s.includes('أمومة') || s.includes('امومة') || s.includes('استراحة')) return 'leaves';
  return 'attendance';
}

function expandDateRange(startStr: string, endStr?: string): string[] {
  const s = toIsoDate(startStr);
  const e = toIsoDate(endStr) || s;
  if (!s) return [];
  const [sy, sm, sd] = s.split('-').map(Number);
  const [ey, em, ed] = e.split('-').map(Number);
  const startDt = new Date(sy, sm - 1, sd);
  const endDt = new Date(ey, em - 1, ed);
  if (isNaN(startDt.getTime()) || isNaN(endDt.getTime()) || endDt < startDt) return [s];
  const dates: string[] = [];
  const cur = new Date(startDt);
  let guard = 0;
  while (cur <= endDt && guard < 45) {
    dates.push(`${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`);
    cur.setDate(cur.getDate() + 1);
    guard++;
  }
  return dates;
}

export default function UnifiedAttendanceBoard({
  employeeId,
  employeeName,
  employeeDepartment,
  employeeCandidateIds = [],
  initialFilter = 'all',
  onOpenLeaveForm,
  onOpenTab,
}: UnifiedAttendanceBoardProps) {
  const recentMonths = useMemo(() => getRecentMonths(6), []);
  const [periodMode, setPeriodMode] = useState<'month' | '3months' | 'all'>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(recentMonths[0]?.key || '');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CategoryKey>(initialFilter);

  useEffect(() => {
    setCategoryFilter(initialFilter);
  }, [initialFilter]);
  const [showSummaryDetails, setShowSummaryDetails] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);

  const [morningEntries, setMorningEntries] = useState<UnifiedEntry[]>([]);
  const [recordEntries, setRecordEntries] = useState<UnifiedEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const candidateIdSet = useMemo(() => {
    const s = new Set<string>();
    [employeeId, ...employeeCandidateIds].forEach((x) => {
      const v = String(x || '').trim();
      if (v) s.add(v);
    });
    return s;
  }, [employeeId, employeeCandidateIds]);

  const empNorm = useMemo(() => normAr(employeeName), [employeeName]);

  // 1. الاستماع الحي للموقف الصباحي اليومي (آخر 220 موقف)
  useEffect(() => {
    const qMorning = query(collection(db, 'division_morning_status'), orderBy('date', 'desc'), limit(220));
    const unsub = onSnapshot(qMorning, (snap) => {
      const out: UnifiedEntry[] = [];
      const seen = new Set<string>();
      snap.docs.forEach((d) => {
        const st = d.data() as any;
        const dateStr = toIsoDate(st?.date);
        if (!dateStr || !Array.isArray(st?.records)) return;
        const row = st.records.find((r: any) => {
          const rId = String(r?.employeeId || '').trim();
          if (rId && candidateIdSet.has(rId)) return true;
          const rName = String(r?.employeeName || '').trim();
          if (!rName || !employeeName) return false;
          return areSameEmployeeNames(rName, employeeName) || (empNorm && normAr(rName) === empNorm);
        });
        if (!row) return;
        const rawStatus = String(row.status || 'حضور').trim();
        const cat = mapStatusToCategory(rawStatus);
        const key = `${dateStr}_${cat}`;
        if (seen.has(key)) return;
        seen.add(key);

        const isDir = Boolean(row.directorApproved);
        out.push({
          id: `m_${d.id}_${cat}`,
          date: dateStr,
          category: cat,
          statusText: rawStatus,
          title: rawStatus,
          details: row.notes ? `${st.departmentName || ''} — ${row.notes}` : (st.departmentName || 'الموقف الصباحي اليومي'),
          approvalBadge: isDir ? 'مصادق عليه من المدير' : (cat === 'attendance' ? 'مثبت بالموقف اليومي' : 'معتمد من الشعبة والبصمة'),
          approvalTone: isDir || cat === 'attendance' ? 'green' : 'sky',
          source: 'morning_status',
        });
      });
      setMorningEntries(out);
      setLoading(false);
    }, () => setLoading(false));
    return () => unsub();
  }, [candidateIdSet, employeeName, empNorm, refreshTick]);

  // 2. الاستماع الحي لسجلات الموظف (إجازات، زمنيات، ساعات إضافية، مرضيات، إيفادات، واجبات، غياب)
  useEffect(() => {
    const validTypes = new Set(['attendance', 'leaves', 'sick_leaves', 'time_offs', 'overtime', 'missions', 'work_duties', 'absences']);
    let empDocsById: any[] = [];
    let empDocsByName: any[] = [];
    let centralDocs: any[] = [];

    const rebuild = () => {
      const merged = new Map<string, any>();
      [...centralDocs, ...empDocsById, ...empDocsByName].forEach((docObj) => {
        if (!docObj?.id || !validTypes.has(docObj.type)) return;
        merged.set(docObj.id, { ...(merged.get(docObj.id) || {}), ...docObj });
      });

      const out: UnifiedEntry[] = [];
      merged.forEach((rec) => {
        const dates = expandDateRange(rec.startDate || rec.dutyDate || rec.date || toIsoDate(rec.timestamp), rec.endDate);
        const effectiveDates = dates.length > 0 ? dates : [toIsoDate(rec.timestamp) || toIsoDate(new Date())];
        const cat = mapStatusToCategory(rec.leaveType || rec.title || '', rec.type);
        const isDir = rec.status === 'approved' || rec.status === 'approved_by_director' || rec.stage === 'completed' || Boolean(rec.directorApproved);
        const isBranch = Boolean(rec.branchApproved) || rec.status === 'forwarded_to_director' || rec.stage === 'director_review';

        const approvalBadge = isDir
          ? 'موافقة مدير القسم ✓'
          : isBranch
          ? 'موافقة مسؤول الشعبة (أُرفقت بالبصمة)'
          : (rec.type === 'leaves' || rec.type === 'sick_leaves')
          ? 'بانتظار موافقة مسؤول الشعبة'
          : undefined;
        const approvalTone: 'green' | 'amber' | 'sky' = isDir ? 'green' : isBranch ? 'sky' : 'amber';

        const hoursMatch = String(rec.hours || rec.duration || rec.title || rec.details || '').match(/(\d+(?:\.\d+)?)\s*(?:ساعة|ساعات|hr|h)/i);
        const hoursVal = Number(rec.hours) || (hoursMatch ? Number(hoursMatch[1]) : undefined);

        effectiveDates.forEach((dt) => {
          out.push({
            id: `r_${rec.id}_${dt}`,
            date: dt,
            category: cat,
            statusText: rec.leaveType || rec.title || (cat === 'time_offs' ? 'زمنية' : cat === 'overtime' ? 'ساعات إضافية' : cat === 'leaves' ? 'إجازة' : rec.type),
            title: rec.title || rec.leaveType || '',
            details: rec.details || rec.circumstances || rec.dutyLocation || rec.hospitalClinic || '',
            hours: hoursVal,
            approvalBadge,
            approvalTone,
            source: 'record',
          });
        });
      });

      setRecordEntries(out);
    };

    const unsubs: Array<() => void> = [];
    if (employeeId) {
      unsubs.push(
        onSnapshot(query(collection(db, 'employee_records'), where('employeeId', '==', employeeId)), (s) => {
          empDocsById = s.docs.map((d) => ({ id: d.id, ...d.data() }));
          rebuild();
        }, () => {})
      );
      unsubs.push(
        onSnapshot(query(collection(db, 'central_employee_records'), where('targetEmployees', 'array-contains', employeeId)), (s) => {
          centralDocs = s.docs.map((d) => ({ id: d.id, ...d.data() }));
          rebuild();
        }, () => {})
      );
    }
    if (employeeName && employeeName !== employeeId) {
      unsubs.push(
        onSnapshot(query(collection(db, 'employee_records'), where('employeeName', '==', employeeName)), (s) => {
          empDocsByName = s.docs.map((d) => ({ id: d.id, ...d.data() }));
          rebuild();
        }, () => {})
      );
    }
    return () => unsubs.forEach((u) => u());
  }, [employeeId, employeeName, refreshTick]);

  // دمج كافة الإدخالات بدون تكرار
  const allEntries = useMemo(() => {
    const map = new Map<string, UnifiedEntry>();
    // السجلات المباشرة أولاً ثم الموقف اليومي (مع تفضيل السجل التفصيلي إن وُجد في نفس اليوم والنوع)
    morningEntries.forEach((e) => map.set(`${e.date}_${e.category}`, e));
    recordEntries.forEach((e) => {
      const k = `${e.date}_${e.category}`;
      const prev = map.get(k);
      map.set(k, prev ? { ...prev, ...e, details: e.details || prev.details } : e);
    });
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [morningEntries, recordEntries]);

  // تصفية حسب الفترة المختارة (شهر واحد / آخر 3 أشهر / الكل)
  const periodEntries = useMemo(() => {
    if (periodMode === 'all') return allEntries;
    if (periodMode === '3months') {
      const allowedMonths = new Set(recentMonths.slice(0, 3).map((m) => m.key));
      return allEntries.filter((e) => allowedMonths.has(e.date.slice(0, 7)));
    }
    return allEntries.filter((e) => e.date.startsWith(selectedMonth));
  }, [allEntries, periodMode, selectedMonth, recentMonths]);

  // الإحصائيات الموحدة للفترة المختارة
  const summary = useMemo(() => {
    let attendance = 0;
    let leaves = 0;
    let sickLeaves = 0;
    let timeOffs = 0;
    let timeOffHours = 0;
    let overtime = 0;
    let overtimeHours = 0;
    let missionsAndDuties = 0;
    let absences = 0;

    periodEntries.forEach((e) => {
      if (e.category === 'attendance') attendance++;
      else if (e.category === 'leaves') leaves++;
      else if (e.category === 'sick_leaves') sickLeaves++;
      else if (e.category === 'time_offs') {
        timeOffs++;
        timeOffHours += e.hours || 0;
      } else if (e.category === 'overtime') {
        overtime++;
        overtimeHours += e.hours || 0;
      } else if (e.category === 'missions' || e.category === 'work_duties') missionsAndDuties++;
      else if (e.category === 'absences') absences++;
    });

    const totalWorkDays = attendance + leaves + sickLeaves + missionsAndDuties + absences;
    const attendancePct = totalWorkDays > 0 ? Math.round((attendance / totalWorkDays) * 100) : 0;

    return {
      attendance,
      leaves,
      sickLeaves,
      totalLeaves: leaves + sickLeaves,
      timeOffs,
      timeOffHours,
      overtime,
      overtimeHours,
      missionsAndDuties,
      absences,
      attendancePct,
    };
  }, [periodEntries]);

  // بناء جدول الأيام (عند اختيار شهر واحد: نعرض كافة أيام الشهر حتى اليوم الحالي مثل «وظيفتي»؛ عند أكثر من شهر: نعرض الأيام المسجّلة)
  const timelineRows = useMemo(() => {
    const byDate = new Map<string, UnifiedEntry[]>();
    periodEntries.forEach((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return;
      byDate.set(e.date, [...(byDate.get(e.date) || []), e]);
    });

    if (periodMode === 'month' && selectedMonth && categoryFilter === 'all') {
      const [y, m] = selectedMonth.split('-').map(Number);
      if (y && m) {
        const now = new Date();
        const isCurrentMonth = now.getFullYear() === y && now.getMonth() + 1 === m;
        const maxDay = isCurrentMonth ? now.getDate() : new Date(y, m, 0).getDate();
        const rows: Array<{ date: string; entries: UnifiedEntry[] }> = [];
        for (let d = maxDay; d >= 1; d--) {
          const dt = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          rows.push({ date: dt, entries: byDate.get(dt) || [] });
        }
        return rows;
      }
    }

    return Array.from(byDate.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, entries]) => ({ date, entries }));
  }, [periodEntries, periodMode, selectedMonth, categoryFilter]);

  const activeMonthObj = recentMonths.find((m) => m.key === selectedMonth);
  const periodTitle =
    periodMode === 'all'
      ? 'كافة الأشهر المسجّلة'
      : periodMode === '3months'
      ? 'آخر 3 أشهر'
      : `${activeMonthObj?.label || selectedMonth} ${activeMonthObj?.year || ''}`;

  return (
    <div className="space-y-4" dir="rtl">
      {/* 1. شريط اختيار الأشهر والفترة (مستوحى من «وظيفتي» وأكثر تطوراً) */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-700/70 bg-white/80 dark:bg-slate-900/70 p-4 sm:p-5 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-emerald-400" />
              سجل الدوام الشامل (الحضور • الإجازات • الزمنيات • الساعات الإضافية)
            </h3>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
              {employeeName} {employeeDepartment ? `— ${employeeDepartment}` : ''} • الفترة: <span className="text-emerald-500 dark:text-emerald-400">{periodTitle}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            {onOpenLeaveForm && (
              <button
                type="button"
                onClick={onOpenLeaveForm}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-l from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md"
              >
                <Plus className="w-4 h-4" />
                تقديم طلب إجازة
              </button>
            )}
            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-black flex items-center gap-1.5 border border-slate-200 dark:border-slate-700"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              تحديث
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5 shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              طباعة
            </button>
          </div>
        </div>

        {/* أزرار اختيار الشهر + خيارات أكثر من شهر */}
        <div className="flex flex-wrap items-center gap-2 no-print">
          {recentMonths.slice(0, 4).map((m) => {
            const active = periodMode === 'month' && selectedMonth === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => {
                  setPeriodMode('month');
                  setSelectedMonth(m.key);
                }}
                className={`flex-1 min-w-[115px] py-2.5 px-3 rounded-2xl text-center transition-all border ${
                  active
                    ? 'bg-gradient-to-l from-amber-600 to-orange-600 text-white border-amber-400 shadow-lg scale-[1.01]'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-500/50'
                }`}
              >
                <div className="text-[10px] font-mono opacity-80">{m.key}</div>
                <div className="text-xs sm:text-sm font-black">{m.label}</div>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setPeriodMode('3months')}
            className={`py-2.5 px-4 rounded-2xl text-center transition-all border ${
              periodMode === '3months'
                ? 'bg-gradient-to-l from-cyan-600 to-blue-600 text-white border-cyan-400 shadow-lg'
                : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-cyan-500/50'
            }`}
          >
            <div className="text-[10px] font-bold opacity-80">تراكمي</div>
            <div className="text-xs sm:text-sm font-black">آخر 3 أشهر</div>
          </button>
          <button
            type="button"
            onClick={() => setPeriodMode('all')}
            className={`py-2.5 px-4 rounded-2xl text-center transition-all border ${
              periodMode === 'all'
                ? 'bg-gradient-to-l from-purple-600 to-indigo-600 text-white border-purple-400 shadow-lg'
                : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-purple-500/50'
            }`}
          >
            <div className="text-[10px] font-bold opacity-80">شامل</div>
            <div className="text-xs sm:text-sm font-black">كافة الأشهر</div>
          </button>
        </div>

        {/* 2. لوحة الملخص الإحصائي الداكنة (أسلوب وظيفتي المتطور) */}
        <div className="rounded-2xl bg-slate-900 dark:bg-[#07110c] border border-slate-700/80 p-4 text-white shadow-inner">
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-800">
            <span className="text-xs font-black text-emerald-400">
              ملخص الدوام والإجازات والزمنيات — {periodTitle}
            </span>
            <button
              type="button"
              onClick={() => setShowSummaryDetails((s) => !s)}
              className="text-xs font-bold text-slate-400 hover:text-white flex items-center gap-1 no-print"
            >
              {showSummaryDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              {showSummaryDetails ? 'إخفاء' : 'إظهار'}
            </button>
          </div>
          {showSummaryDetails && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-center">
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                <div className="text-[11px] font-bold text-emerald-300">أيام الدوام (الحضور)</div>
                <div className="text-2xl font-black font-mono text-emerald-400 mt-1">{summary.attendance}</div>
                <div className="text-[10px] text-slate-400 font-bold">نسبة الانضباط: {summary.attendancePct}%</div>
              </div>
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25">
                <div className="text-[11px] font-bold text-rose-300">الإجازات (اعتيادية/مرضية)</div>
                <div className="text-2xl font-black font-mono text-rose-400 mt-1">{summary.totalLeaves}</div>
                <div className="text-[10px] text-slate-400 font-bold">اعتيادية: {summary.leaves} • مرضية: {summary.sickLeaves}</div>
              </div>
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25">
                <div className="text-[11px] font-bold text-amber-300">الزمنيات والاستئذان</div>
                <div className="text-2xl font-black font-mono text-amber-400 mt-1">{summary.timeOffs}</div>
                <div className="text-[10px] text-slate-400 font-bold">{summary.timeOffHours > 0 ? `${summary.timeOffHours} ساعة` : 'مسجلة بالفترة'}</div>
              </div>
              <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/25">
                <div className="text-[11px] font-bold text-cyan-300">الساعات الإضافية</div>
                <div className="text-2xl font-black font-mono text-cyan-400 mt-1">{summary.overtimeHours > 0 ? `${summary.overtimeHours} س` : summary.overtime}</div>
                <div className="text-[10px] text-slate-400 font-bold">{summary.overtime} قيد إضافي</div>
              </div>
              <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/25">
                <div className="text-[11px] font-bold text-indigo-300">الإيفادات والواجبات</div>
                <div className="text-2xl font-black font-mono text-indigo-400 mt-1">{summary.missionsAndDuties}</div>
                <div className="text-[10px] text-slate-400 font-bold">مهام خارجية وواجبات</div>
              </div>
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25">
                <div className="text-[11px] font-bold text-red-300">الغيابات</div>
                <div className="text-2xl font-black font-mono text-red-400 mt-1">{summary.absences}</div>
                <div className="text-[10px] text-slate-400 font-bold">بدون إشعار</div>
              </div>
            </div>
          )}
        </div>

        {/* 3. فلاتر سريعة حسب النوع */}
        <div className="flex flex-wrap items-center gap-1.5 no-print">
          <span className="text-xs font-black text-slate-500 dark:text-slate-400 flex items-center gap-1 ml-1">
            <Filter className="w-3.5 h-3.5" /> تصفية:
          </span>
          {[
            { id: 'all', label: `الكل (${periodEntries.length})` },
            { id: 'attendance', label: `الحضور (${summary.attendance})` },
            { id: 'leaves', label: `الإجازات (${summary.leaves})` },
            { id: 'sick_leaves', label: `المرضيات (${summary.sickLeaves})` },
            { id: 'time_offs', label: `الزمنيات (${summary.timeOffs})` },
            { id: 'overtime', label: `الإضافي (${summary.overtime})` },
            { id: 'missions', label: `الإيفادات` },
            { id: 'work_duties', label: `واجبات العمل` },
            { id: 'absences', label: `الغياب (${summary.absences})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setCategoryFilter(f.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all border ${
                categoryFilter === f.id
                  ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                  : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-500/50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4. الجدول اليومي الملوّن (بطريقة «وظيفتي» المطوّرة) */}
      <div className="space-y-2">
        {loading ? (
          <div className="p-10 text-center rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 text-sm font-bold text-slate-400">
            جاري تحميل سجل الدوام الشامل...
          </div>
        ) : timelineRows.length === 0 ? (
          <div className="p-10 text-center rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 space-y-2">
            <Calendar className="w-10 h-10 text-slate-400 mx-auto opacity-60" />
            <p className="text-sm font-black text-slate-600 dark:text-slate-300">لا توجد قيود مسجّلة في هذه الفترة للتصفية المختارة</p>
            <p className="text-xs font-bold text-slate-400">بمجرد إرسال الموقف الصباحي اليومي أو تقديم إجازة/زمنية/ساعات إضافية ستظهر هنا فوراً.</p>
          </div>
        ) : (
          timelineRows.map(({ date, entries }) => {
            const dayInfo = getDayOfWeek(date);
            const primary = entries[0];
            const shortDate = date.slice(5); // MM-DD

            // لون شارة التاريخ اليمنى (مثل تطبيق وظيفتي)
            let datePillCls = 'bg-slate-600 text-white';
            if (dayInfo.isWeekend && !primary) {
              datePillCls = 'bg-rose-600 text-white';
            } else if (primary?.category === 'attendance') {
              datePillCls = 'bg-emerald-600 text-white';
            } else if (primary?.category === 'absences') {
              datePillCls = 'bg-red-600 text-white';
            } else if (primary?.category === 'time_offs') {
              datePillCls = 'bg-amber-500 text-slate-950';
            } else if (primary?.category === 'leaves' || primary?.category === 'sick_leaves') {
              datePillCls = 'bg-purple-600 text-white';
            } else if (primary?.category === 'overtime' || primary?.category === 'missions' || primary?.category === 'work_duties') {
              datePillCls = 'bg-cyan-600 text-white';
            }

            return (
              <div
                key={date}
                className={`rounded-2xl border overflow-hidden flex flex-col sm:flex-row items-stretch transition-all ${
                  dayInfo.isWeekend && !primary
                    ? 'bg-rose-50/40 dark:bg-rose-950/15 border-rose-200/70 dark:border-rose-900/40'
                    : 'bg-white/90 dark:bg-slate-900/75 border-slate-200 dark:border-slate-700/70 hover:border-emerald-500/40'
                }`}
              >
                {/* شارة التاريخ الملوّنة + اسم اليوم */}
                <div className="flex items-stretch shrink-0 sm:w-56">
                  <div className={`w-24 sm:w-28 px-3 py-3 flex flex-col items-center justify-center font-mono font-black text-sm ${datePillCls}`}>
                    <span>{shortDate}</span>
                    <span className="text-[10px] opacity-85 font-normal">{date.slice(0, 4)}</span>
                  </div>
                  <div className={`flex-1 px-3 py-3 flex items-center justify-center font-black text-xs sm:text-sm border-l border-slate-200/70 dark:border-slate-700/70 ${
                    dayInfo.isWeekend ? 'text-rose-500 dark:text-rose-400' : 'text-slate-800 dark:text-white'
                  }`}>
                    {dayInfo.ar}
                  </div>
                </div>

                {/* تفاصيل اليوم (الحالة، الزمنيات، الإجازات، الإضافي، والموافقات) */}
                <div className="flex-1 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  {entries.length === 0 ? (
                    <span className={`text-xs font-bold ${dayInfo.isWeekend ? 'text-rose-400' : 'text-slate-400'}`}>
                      {dayInfo.isWeekend ? 'عطلة نهاية الأسبوع الرسمية' : 'لم يُسجّل موقف لهذا اليوم'}
                    </span>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 w-full justify-between">
                      <div className="flex flex-wrap items-center gap-2">
                        {entries.map((e) => (
                          <span
                            key={e.id}
                            className={`px-3 py-1 rounded-xl text-xs font-black inline-flex items-center gap-1.5 border ${
                              e.category === 'attendance'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                : e.category === 'leaves' || e.category === 'sick_leaves'
                                ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30'
                                : e.category === 'time_offs'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                                : e.category === 'overtime'
                                ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30'
                                : e.category === 'absences'
                                ? 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30'
                                : 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30'
                            }`}
                          >
                            {e.category === 'attendance' && <CheckCircle2 className="w-3.5 h-3.5" />}
                            {(e.category === 'time_offs' || e.category === 'overtime') && <Clock className="w-3.5 h-3.5" />}
                            {e.category === 'missions' && <Plane className="w-3.5 h-3.5" />}
                            {e.category === 'work_duties' && <Briefcase className="w-3.5 h-3.5" />}
                            {e.category === 'absences' && <AlertTriangle className="w-3.5 h-3.5" />}
                            <span>{e.statusText}{e.hours ? ` (${e.hours} ساعة)` : ''}</span>
                          </span>
                        ))}
                        {primary?.details && (
                          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                            {primary.details}
                          </span>
                        )}
                      </div>

                      {primary?.approvalBadge && (
                        <span className={`px-2.5 py-1 rounded-lg text-[11px] font-black shrink-0 ${
                          primary.approvalTone === 'green'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : primary.approvalTone === 'sky'
                            ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400'
                            : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                        }`}>
                          {primary.approvalBadge}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* روابط سريعة لتقديم الطلبات الفردية إن لزم */}
      {onOpenTab && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2 no-print">
          <button type="button" onClick={() => onOpenTab('leaves')} className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 border border-rose-500/25 text-xs font-black">
            طلبات الإجازات ({summary.leaves})
          </button>
          <button type="button" onClick={() => onOpenTab('time_offs')} className="px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/25 text-xs font-black">
            تقديم / تفاصيل الزمنيات ({summary.timeOffs})
          </button>
          <button type="button" onClick={() => onOpenTab('overtime')} className="px-3 py-1.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25 text-xs font-black">
            سجل الساعات الإضافية ({summary.overtime})
          </button>
        </div>
      )}
    </div>
  );
}
