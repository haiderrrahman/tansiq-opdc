'use client';

/**
 * جدول ملاك ومنتسبي وعقود القسم بتصميم ملف SPSS / Excel:
 * نفس الأعمدة وترتيبها وترتيب الأسماء، مع تعديل الخلايا مباشرة، وإدارة الأعمدة (تسمية / إضافة / حذف / ترتيب)،
 * وإضافة وحذف الأسماء. الأعمدة المربوطة تكتب في حقول النظام الأساسية (الاسم، الشعبة، العنوان، البصمة...)
 * فتبقى الهيكلية والموقف الصباحي والاستمارات والتقييم تعتمد على الجدول نفسه.
 */
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Columns3, Filter, Plus, Trash2, ArrowUp, ArrowDown, X, Lock, Download, Loader2, Save, Pencil, Settings2, UserX } from 'lucide-react';
import { db } from '@/lib/firebase';
import { OFFICIAL_HR_DATA_FORM_ID, OFFICIAL_HIGHER_DEGREES_FORM_ID, areSameEmployeeNames } from '@/lib/officialHrForms';
import { exportReportXlsx } from '@/lib/xlsxReports';
import { DEFAULT_SHEET_COLUMNS, readCell, sortBySheetOrder, calcKindOf, parseLooseDate, groupColumnsByRelation, type SheetColumn } from '@/lib/staffSheet';
import { isStaffContract } from '@/lib/qualityRoster';
import { listenSheetSchema, listenSensitive, saveSheetSchema } from '@/lib/staffSheetStore';

export type SheetCellChange = { col: SheetColumn; value: string };

const DEPARTMENT_OPTIONS = [
  'مكتب مدير القسم', 'شعبة الإدارة والحاسبة', 'شعبة متابعة المنطقة الجنوبية وفرع واسط', 'شعبة متابعة فروع الفرات الأوسط',
  'شعبة متابعة الحوضيات', 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', 'شعبة متابعة النقل الأهلي',
  'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', 'شعبة المتابعة اللوجستية', 'وحدة الجودة وتقييم الأداء المؤسسي',
];

const norm = (v: any) => String(v ?? '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();


/** خيارات ثابتة للحقول المعروفة (قائمة اختيار بدل الكتابة) */
const GRADE_OPTIONS = ['الدرجة الاولى', 'الدرجة الثانية', 'الدرجة الثالثة', 'الدرجة الرابعة', 'الدرجة الخامسة', 'الدرجة السادسة', 'الدرجة السابعة', 'الدرجة الثامنة', 'الدرجة التاسعة', 'الدرجة العاشرة'];
const EDUCATION_OPTIONS = ['دكتوراه', 'ماجستير', 'دبلوم عالي', 'بكالوريوس', 'دبلوم', 'اعدادية', 'متوسطة', 'ابتدائية', 'يقرأ ويكتب'];
const fixedOptionsFor = (c: SheetColumn): string[] | undefined => {
  if (c.bind === 'department') return DEPARTMENT_OPTIONS;
  if (c.bind === 'employmentType') return ['ملاك', 'عقد'];
  if (c.bind === 'employmentStatus') return ['مستمر', 'مجاز', 'منسب خارج القسم', 'منسب إلى القسم'];
  if (c.bind === 'grade') return GRADE_OPTIONS;
  if (c.bind === 'education') return EDUCATION_OPTIONS;
  const src = c.source || '';
  if (src === 'الجنس') return ['ذكر', 'انثى'];
  if (src === 'حاله الاجتماعيه') return ['متزوج', 'متزوجة', 'اعزب', 'باكر', 'مطلق', 'مطلقة', 'ارمل', 'ارملة'];
  if (src === 'صفه الموظف') return ['ملاك دائم', 'عقد 315'];
  if (src === 'نوع الدراسه') return ['صباحي', 'مسائي', 'حكومي', 'أهلي', 'انتساب', 'تعليم إلكتروني', 'خارج العراق', 'بعثة', 'زمالة', 'إجازة دراسية', 'نفقة خاصة', 'اون لاين'];
  if (c.key === 'f_studyLocation') return ['داخل العراق', 'خارج العراق'];
  return undefined;
};

export type RowTone = 'deputed' | 'leave' | 'contract' | '';
const TONE_ROW: Record<string, string> = {
  deputed: 'bg-sky-50 dark:bg-sky-950/40',
  leave: 'bg-amber-50 dark:bg-amber-950/35',
  contract: 'bg-violet-50 dark:bg-violet-950/40',
  '': 'bg-white dark:bg-[#0c1a13]',
};
const TONE_BAR: Record<string, string> = { deputed: 'border-r-4 border-r-sky-500', leave: 'border-r-4 border-r-amber-500', contract: 'border-r-4 border-r-violet-500', '': 'border-r-4 border-r-transparent' };
const TONE_LABEL: Record<string, string> = { deputed: 'منسب', leave: 'مجاز', contract: 'عقد' };
const TONE_BADGE: Record<string, string> = {
  deputed: 'bg-sky-100 text-sky-700 border-sky-300 dark:bg-sky-900/60 dark:text-sky-200 dark:border-sky-700',
  leave: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/60 dark:text-amber-200 dark:border-amber-700',
  contract: 'bg-violet-100 text-violet-700 border-violet-300 dark:bg-violet-900/60 dark:text-violet-200 dark:border-violet-700',
};

type PreparedRow = { id: string; emp: any; values: string[]; tone: RowTone; notInFile: boolean };

const SHEET_SCHEMA_CACHE_KEY = 'opdc_staff_sheet_schema_v1';
function readCachedSheetSchema(): { cols: SheetColumn[]; lastImportAt?: string } {
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(SHEET_SCHEMA_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.cols) && parsed.cols.length > 0) {
          return { cols: parsed.cols, lastImportAt: parsed.lastImportAt };
        }
      }
    } catch {}
  }
  return { cols: groupColumnsByRelation(DEFAULT_SHEET_COLUMNS) };
}

export default function StaffSheetTable({
  staff, canEdit, onSaveRow, onDeleteRow, containerRef, zoom = 1, toneOf, onAdvancedEdit, onStatusChange,
}: {
  containerRef?: React.RefObject<HTMLDivElement>;
  zoom?: number;
  staff: any[];
  canEdit: boolean;
  onSaveRow: (member: any | null, changes: SheetCellChange[]) => Promise<void>;
  onDeleteRow: (member: any) => void;
  /** لون الصف: منسب / مجاز / عقد */
  toneOf?: (emp: any) => RowTone;
  /** نافذة التعديل المتقدمة (الحساب، الصلاحية، المنصب، الحالة، البصمة، الإجازات) */
  onAdvancedEdit?: (emp: any) => void;
  /** إخراج من الكادر (تقاعد / نقل / انفصال) */
  onStatusChange?: (emp: any) => void;
}) {
  const initialSchema = useMemo(() => readCachedSheetSchema(), []);
  const [columns, setColumns] = useState<SheetColumn[]>(() => initialSchema.cols);
  const [lastImportAt, setLastImportAt] = useState<string | undefined>(() => initialSchema.lastImportAt);
  const [sensitive, setSensitive] = useState<Record<string, Record<string, any>>>({});
  const [sensitiveDenied, setSensitiveDenied] = useState(true);
  const [formSubs, setFormSubs] = useState<any[]>([]);
  const [editing, setEditing] = useState<{ id: string; key: string } | null>(null);
  const [savingCell, setSavingCell] = useState(false);
  const [showColumns, setShowColumns] = useState(false);
  const [rowEditor, setRowEditor] = useState<{ member: any | null } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [sortMode, setSortMode] = useState<'alpha' | 'file'>('alpha');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [toneFilter, setToneFilter] = useState<RowTone | 'all' | 'permanent'>('all');

  const groupedOnceRef = useRef(false);
  const canEditRef = useRef(canEdit);
  canEditRef.current = canEdit;
  useEffect(() => listenSheetSchema((cols, meta) => {
    // ترتيب الأعمدة حسب الارتباط بالعمل يُطبَّق مرة واحدة تلقائياً (من يملك صلاحية التعديل)، ويمكن تغييره بعدها من «إدارة الأعمدة»
    let finalCols: SheetColumn[];
    if (!meta.grouped && canEditRef.current && !groupedOnceRef.current) {
      groupedOnceRef.current = true;
      finalCols = groupColumnsByRelation(cols);
      saveSheetSchema(finalCols, { columnsGroupedV1: true }).catch(() => { groupedOnceRef.current = false; });
    } else {
      finalCols = meta.grouped ? cols : groupColumnsByRelation(cols);
    }
    setColumns(finalCols);
    setLastImportAt(meta.lastImportAt);
    try {
      localStorage.setItem(SHEET_SCHEMA_CACHE_KEY, JSON.stringify({ cols: finalCols, lastImportAt: meta.lastImportAt }));
    } catch {}
  }), []);
  useEffect(() => {
    if (!canEdit) { setSensitiveDenied(true); return; }
    return listenSensitive((map, denied) => { setSensitive(map); setSensitiveDenied(denied); });
  }, [canEdit]);
  // إجابات الاستمارات الرسمية الموثقة (شؤون الموظفين + الشهادات العليا) تملأ أعمدة جدول الملاك الفارغة تلقائياً
  useEffect(() => {
    if (!canEdit) return;
    let primary: any[] = [];
    let hub: any[] = [];
    const OFFICIAL_IDS = [OFFICIAL_HR_DATA_FORM_ID, OFFICIAL_HIGHER_DEGREES_FORM_ID];
    const mergeSubs = () => {
      const byEmp = new Map<string, any>();
      const ingest = (list: any[]) => {
        list.forEach((s) => {
          if (!OFFICIAL_IDS.includes(String(s.recordId || ''))) return;
          if (s.notApplicable === true || s.status === 'not_applicable') return;
          const k = String(s.employeeId || s.id || '');
          if (!k) return;
          const prev = byEmp.get(k);
          byEmp.set(k, prev
            ? { ...prev, ...s, dynamicValues: { ...(prev.dynamicValues || {}), ...(s.dynamicValues || {}) } }
            : s);
        });
      };
      ingest(hub);
      ingest(primary);
      setFormSubs(Array.from(byEmp.values()));
    };
    const u1 = onSnapshot(
      query(collection(db, 'employee_form_submissions'), where('recordId', 'in', OFFICIAL_IDS)),
      (s) => { primary = s.docs.map((d) => ({ id: d.id, ...d.data() })); mergeSubs(); },
      () => { primary = []; mergeSubs(); }
    );
    const u2 = onSnapshot(
      query(collection(db, 'developer_chats', 'employee_form_submissions_hub', 'messages'), where('recordId', 'in', OFFICIAL_IDS)),
      (s) => { hub = s.docs.map((d) => ({ id: d.id, ...d.data() })); mergeSubs(); },
      () => {}
    );
    return () => { u1(); u2(); };
  }, [canEdit]);

  const canSeeSensitive = canEdit && !sensitiveDenied;
  const visibleCols = useMemo(() => columns.filter((c) => !c.sensitive || canSeeSensitive), [columns, canSeeSensitive]);

  // فهرسة الإجابات مرة واحدة (بدل البحث في كل خلية) مع مطابقة ذكية للأسماء الثلاثية والرباعية والمركبة
  const subsIndex = useMemo(() => {
    const byId = new Map<string, any>();
    const list: { rawNames: string[]; s: any }[] = [];
    formSubs.forEach((s) => {
      if (s.employeeId) byId.set(String(s.employeeId), s);
      if (s.employeeOfficialId) byId.set(String(s.employeeOfficialId), s);
      const rawNames = [s.employeeName, s.fullName, s.dynamicValues?.fullName4, s.dynamicValues?.fullName].filter(Boolean).map(String);
      if (rawNames.length) list.push({ rawNames, s });
    });
    return { byId, list };
  }, [formSubs]);
  const formValuesFor = useCallback((emp: any): Record<string, any> | undefined => {
    if (!formSubs.length) return undefined;
    const hit = subsIndex.byId.get(String(emp.id)) || subsIndex.byId.get(String(emp.uid)) || subsIndex.byId.get(String(emp.firestoreDocId));
    if (hit) return hit.dynamicValues;
    const m = subsIndex.list.find(({ rawNames }) =>
      rawNames.some((sn) => areSameEmployeeNames(sn, emp.name) || (emp.previousName && areSameEmployeeNames(sn, emp.previousName)))
    );
    return m?.s?.dynamicValues;
  }, [formSubs.length, subsIndex]);
  const sensFor = useCallback((emp: any) => sensitive[String(emp.id || emp.firestoreDocId || '')], [sensitive]);

  // تجهيز كل القيم مرة واحدة لكل تغيير بيانات (التصفح والتمرير لا يعيد الحساب)
  // الصفوف التي لم تتغير قيمها تُعاد كما هي (نفس الكائن) فلا يُعاد رسمها عند كل تحديث من قاعدة البيانات
  const rowCacheRef = useRef<Map<string, PreparedRow>>(new Map());
  const prepared: PreparedRow[] = useMemo(() => {
    const prevCache = rowCacheRef.current;
    const next = new Map<string, PreparedRow>();
    const out = staff.map((emp, i) => {
      const sv = sensFor(emp); const fv = formValuesFor(emp);
      const id = String(emp.id || emp.firestoreDocId || i);
      const values = visibleCols.map((c) => readCell(emp, c, sv, fv));
      const tone: RowTone = toneOf ? toneOf(emp) : '';
      const notInFile = Boolean(lastImportAt && emp.sheetImportAt !== lastImportAt);
      const old = prevCache.get(id);
      const row = old && old.tone === tone && old.notInFile === notInFile && old.values.length === values.length && old.values.every((v, k) => v === values[k])
        ? ((old.emp = emp), old)
        : { id, emp, values, tone, notInFile };
      next.set(id, row);
      return row;
    });
    rowCacheRef.current = next;
    return out;
  }, [staff, visibleCols, sensFor, formValuesFor, toneOf, lastImportAt]);

  const activeFilters = Object.entries(filters).filter(([, v]) => v.trim());
  const nameIdx = visibleCols.findIndex((c) => c.bind === 'name');
  const rows = useMemo(() => {
    let list = prepared;
    if (toneFilter !== 'all') list = list.filter((r) => (toneFilter === 'permanent' ? r.tone === '' : r.tone === toneFilter));
    if (activeFilters.length) {
      const fs = activeFilters.map(([key, q]) => [visibleCols.findIndex((c) => c.key === key), norm(q)] as const).filter(([i]) => i >= 0);
      list = list.filter((r) => fs.every(([i, q]) => norm(r.values[i]).includes(q)));
    }
    // الملاك أولاً ثم العقود بالأسفل، والترتيب داخل كل مجموعة أبجدي أو حسب الملف
    const grp = (r: PreparedRow) => (r.tone === 'contract' || isStaffContract(r.emp) ? 1 : 0);
    if (sortMode === 'file') {
      const order = new Map(sortBySheetOrder(list.map((r) => r.emp)).map((e, i) => [e, i]));
      return [...list].sort((a, b) => (grp(a) - grp(b)) || ((order.get(a.emp) ?? 0) - (order.get(b.emp) ?? 0)));
    }
    return [...list].sort((a, b) => (grp(a) - grp(b)) || String(a.values[nameIdx] ?? a.emp.name ?? '').localeCompare(String(b.values[nameIdx] ?? b.emp.name ?? ''), 'ar'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prepared, sortMode, filters, toneFilter, visibleCols, nameIdx]);

  const toneCounts = useMemo(() => {
    const c: Record<string, number> = { deputed: 0, leave: 0, contract: 0, '': 0 };
    prepared.forEach((r) => { c[r.tone] = (c[r.tone] || 0) + 1; });
    return c;
  }, [prepared]);

  // قيم موجودة بكل عمود — تظهر كخيارات عند الكتابة
  const distinctFor = useCallback((colIdx: number) => {
    const set = new Set<string>();
    prepared.forEach((r) => { const v = r.values[colIdx]; if (v) set.add(v); });
    return Array.from(set).slice(0, 200);
  }, [prepared]);

  // مراجع ثابتة حتى لا يُعاد رسم كل الصفوف عند تعديل خلية واحدة
  const latest = useRef({ onSaveRow, visibleCols, sensFor });
  latest.current = { onSaveRow, visibleCols, sensFor };
  const startEdit = useCallback((id: string, key: string) => {
    if (!canEdit) return;
    const col = latest.current.visibleCols.find((c) => c.key === key);
    if (col && calcKindOf(col)) return; // الخدمة الفعلية/الكاملة محسوبة تلقائياً
    setEditing({ id, key });
  }, [canEdit]);
  const cancelEdit = useCallback(() => setEditing(null), []);
  const commitEdit = useCallback(async (emp: any, colIdx: number, value: string) => {
    const col = latest.current.visibleCols[colIdx];
    setEditing(null);
    if (!col || calcKindOf(col)) return;
    const before = readCell(emp, col, latest.current.sensFor(emp)).trim();
    const v = value.trim();
    if (v === before) return;
    if (col.bind === 'name' && !v) return;
    setSavingCell(true);
    try { await latest.current.onSaveRow(emp, [{ col, value: v }]); } finally { setSavingCell(false); }
  }, []);
  const openRow = useCallback((emp: any) => setRowEditor({ member: emp }), []);
  // دالة الحذف ثابتة المرجع (دالة الأب تتغير كل رسم فتعيد رسم كل الصفوف)
  const deleteRef = useRef(onDeleteRow);
  deleteRef.current = onDeleteRow;
  const deleteStable = useCallback((emp: any) => deleteRef.current(emp), []);

  const exportExcel = async () => {
    setExporting(true);
    try {
      await exportReportXlsx({
        fileName: `جدول_ملاك_ومنتسبي_وعقود_القسم_${new Date().toISOString().split('T')[0]}`,
        title: 'قسم التنسيق والمتابعة المركزي - جدول ملاك ومنتسبي وعقود القسم',
        meta: `عدد المنتسبين: ${rows.length}`,
        fields: [{ name: '__seq', label: 'ت' }, ...visibleCols.map((c) => ({ name: c.key, label: c.label })), { name: '__tone', label: 'الحالة' }],
        rows: rows.map((r, i) => {
          const o: Record<string, any> = { __seq: i + 1, __tone: TONE_LABEL[r.tone] || 'ملاك' };
          visibleCols.forEach((c, k) => { o[c.key] = r.values[k]; });
          return o;
        }),
      });
    } finally { setExporting(false); }
  };

  const editingCol = editing ? visibleCols.findIndex((c) => c.key === editing.key) : -1;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2" data-html2canvas-ignore="true">
        {canEdit && (
          <>
            <button onClick={() => setRowEditor({ member: null })} className="h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" /> إضافة اسم</button>
            <button onClick={() => setShowColumns(true)} className="h-9 px-4 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-black flex items-center gap-1.5"><Columns3 className="w-3.5 h-3.5" /> إدارة الأعمدة</button>
          </>
        )}
        <button onClick={() => setShowFilters((v) => !v)} className={`h-9 px-4 rounded-xl text-xs font-black flex items-center gap-1.5 border ${showFilters || activeFilters.length ? 'bg-amber-500 text-white border-amber-500' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'}`}>
          <Filter className="w-3.5 h-3.5" /> فلترة{activeFilters.length ? ` (${activeFilters.length})` : ''}
        </button>
        {(activeFilters.length > 0 || toneFilter !== 'all') && (
          <button onClick={() => { setFilters({}); setToneFilter('all'); }} className="h-9 px-3 rounded-xl text-xs font-black text-rose-600 border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/40">مسح الفلاتر</button>
        )}
        <select value={sortMode} onChange={(e) => setSortMode(e.target.value as 'alpha' | 'file')} className="h-9 px-3 rounded-xl text-xs font-black border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200">
          <option value="alpha">الترتيب: أبجدي</option>
          <option value="file">الترتيب: حسب ملف الملاك</option>
        </select>
        <button onClick={exportExcel} disabled={exporting} className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-60">
          {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} تصدير الجدول Excel
        </button>
        {savingCell && <span className="text-xs font-bold text-slate-500 flex items-center gap-1"><Loader2 className="w-3.5 h-3.5 animate-spin" /> جارِ الحفظ...</span>}
      </div>

      {/* دليل الألوان — والضغط عليه يفلتر */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-black" data-html2canvas-ignore="true">
        <span className="text-slate-500">{rows.length} اسم ·</span>
        {([
          ['all', 'الكل', 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600', prepared.length],
          ['permanent', 'ملاك مستمر', 'bg-white text-emerald-700 border-emerald-300 dark:bg-slate-900 dark:text-emerald-300 dark:border-emerald-700', toneCounts['']],
          ['contract', 'عقود', TONE_BADGE.contract, toneCounts.contract],
          ['deputed', 'منسبون', TONE_BADGE.deputed, toneCounts.deputed],
          ['leave', 'مجازون', TONE_BADGE.leave, toneCounts.leave],
        ] as const).map(([k, label, cls, n]) => (
          <button key={k} onClick={() => setToneFilter(k as any)} className={`px-3 py-1 rounded-full border ${cls} ${toneFilter === k ? 'ring-2 ring-offset-1 ring-indigo-500 dark:ring-offset-slate-900' : ''}`}>
            {label} ({n})
          </button>
        ))}
        <span className="text-slate-400 font-bold">{canEdit ? 'اضغط على أي خلية لتعديلها مباشرة.' : ''}{canEdit && sensitiveDenied ? ' الأعمدة الحساسة مخفية.' : ''}</span>
      </div>

      <div ref={containerRef} className="overflow-auto max-h-[78vh] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/40 overscroll-x-contain">
        <table className="min-w-max text-xs text-right" data-no-filter="true" data-no-smart="true" style={{ zoom }}>
          <thead className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800">
            <tr>
              <th className="p-2 font-black text-center sticky right-0 z-30 bg-slate-100 dark:bg-slate-800 w-10 min-w-[2.5rem]">ت</th>
              {visibleCols.map((c) => (
                <th key={c.key} className={`p-2 font-black text-slate-700 dark:text-slate-200 whitespace-nowrap ${c.bind === 'name' ? 'sticky right-10 z-30 bg-slate-100 dark:bg-slate-800 min-w-[150px] sm:min-w-[220px]' : ''}`}>
                  <span className="inline-flex items-center gap-1">{c.sensitive && <Lock className="w-3 h-3 text-amber-500" />}{c.label}</span>
                </th>
              ))}
              {canEdit && <th className="p-2 font-black text-center sticky left-0 z-30 bg-slate-100 dark:bg-slate-800 shadow-[4px_0_6px_-4px_rgba(0,0,0,0.25)]">تعديل / حذف</th>}
            </tr>
            {showFilters && (
              <tr className="bg-slate-50 dark:bg-slate-900">
                <th className="p-1 sticky right-0 z-30 bg-slate-50 dark:bg-slate-900" />
                {visibleCols.map((c) => (
                  <th key={c.key} className={`p-1 ${c.bind === 'name' ? 'sticky right-10 z-30 bg-slate-50 dark:bg-slate-900' : ''}`}>
                    <input
                      value={filters[c.key] || ''}
                      onChange={(e) => setFilters((p) => ({ ...p, [c.key]: e.target.value }))}
                      placeholder="فلتر..."
                      className="w-full min-w-[90px] h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-bold text-slate-900 dark:text-white"
                    />
                  </th>
                ))}
                {canEdit && <th className="p-1 sticky left-0 z-30 bg-slate-50 dark:bg-slate-900" />}
              </tr>
            )}
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((r, i) => (
              <SheetRow
                key={r.id}
                row={r}
                index={i}
                cols={visibleCols}
                canEdit={canEdit}
                editingIdx={editing && editing.id === r.id ? editingCol : -1}
                editOptions={editing && editing.id === r.id && editingCol >= 0 ? (fixedOptionsFor(visibleCols[editingCol]) || distinctFor(editingCol)) : undefined}
                fixedOptions={editing && editing.id === r.id && editingCol >= 0 ? Boolean(fixedOptionsFor(visibleCols[editingCol])) : false}
                onStartEdit={startEdit}
                onCommit={commitEdit}
                onCancel={cancelEdit}
                onOpenRow={openRow}
                onDelete={deleteStable}
              />
            ))}
          </tbody>
        </table>
      </div>

      {showColumns && <ColumnManager columns={columns} onClose={() => setShowColumns(false)} />}
      {rowEditor && (
        <RowEditor
          member={rowEditor.member}
          columns={visibleCols}
          read={(c) => (rowEditor.member ? readCell(rowEditor.member, c, sensFor(rowEditor.member), formValuesFor(rowEditor.member)) : '')}
          optionsFor={(c) => fixedOptionsFor(c) || distinctFor(visibleCols.indexOf(c))}
          isFixed={(c) => Boolean(fixedOptionsFor(c))}
          onAdvanced={rowEditor.member && onAdvancedEdit ? () => { const m = rowEditor.member; setRowEditor(null); onAdvancedEdit(m); } : undefined}
          onStatus={rowEditor.member && onStatusChange ? () => { const m = rowEditor.member; setRowEditor(null); onStatusChange(m); } : undefined}
          onClose={() => setRowEditor(null)}
          onSave={async (changes) => { await onSaveRow(rowEditor.member, changes); setRowEditor(null); }}
        />
      )}
    </div>
  );
}

/** صف واحد — لا يُعاد رسمه إلا إذا تغيّرت بياناته أو بدأ تعديل إحدى خلاياه */
const SheetRow = memo(function SheetRow({
  row, index, cols, canEdit, editingIdx, editOptions, fixedOptions, onStartEdit, onCommit, onCancel, onOpenRow, onDelete,
}: {
  row: PreparedRow; index: number; cols: SheetColumn[]; canEdit: boolean; editingIdx: number;
  editOptions?: string[]; fixedOptions: boolean;
  onStartEdit: (id: string, key: string) => void; onCommit: (emp: any, colIdx: number, value: string) => void;
  onCancel: () => void; onOpenRow: (emp: any) => void; onDelete: (emp: any) => void;
}) {
  const [draft, setDraft] = useState('');
  useEffect(() => { if (editingIdx >= 0) setDraft(row.values[editingIdx] || ''); }, [editingIdx, row.values]);
  const bg = TONE_ROW[row.tone];
  const listId = `sheet-opt-${row.id}`;
  return (
    <tr className={bg}>
      <td className={`p-2 text-center text-slate-400 font-bold sticky right-0 z-10 w-10 min-w-[2.5rem] ${bg} ${TONE_BAR[row.tone]}`}>{index + 1}</td>
      {cols.map((c, k) => {
        const isEd = k === editingIdx;
        const val = row.values[k];
        const isName = c.bind === 'name';
        const isCalc = Boolean(calcKindOf(c));
        return (
          <td
            key={c.key}
            onClick={() => !isEd && canEdit && !isCalc && onStartEdit(row.id, c.key)}
            title={isCalc ? 'تُحسب تلقائياً من تاريخ التعيين' : undefined}
            className={`p-2 whitespace-nowrap font-bold ${canEdit && !isCalc ? 'cursor-text' : ''} ${isName ? `sticky right-10 z-10 ${bg} text-slate-900 dark:text-white font-black` : isCalc ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-700 dark:text-slate-300'}`}
          >
            {isEd ? (
              fixedOptions ? (
                <select
                  autoFocus
                  value={draft}
                  onChange={(e) => { setDraft(e.target.value); onCommit(row.emp, k, e.target.value); }}
                  onBlur={onCancel}
                  onKeyDown={(e) => { if (e.key === 'Escape') onCancel(); }}
                  className="min-w-[160px] px-2 py-1 rounded-lg border border-indigo-400 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                >
                  {!(editOptions || []).includes(draft) && <option value={draft}>{draft || '— اختر —'}</option>}
                  {(editOptions || []).map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : (
                <>
                  <input
                    autoFocus
                    value={draft}
                    list={listId}
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={() => onCommit(row.emp, k, draft)}
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') onCancel(); }}
                    className="w-full min-w-[160px] px-2 py-1 rounded-lg border border-indigo-400 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                  <datalist id={listId}>{(editOptions || []).map((o) => <option key={o} value={o} />)}</datalist>
                </>
              )
            ) : (
              <span className="inline-flex items-center gap-1.5">
                {val || <span className="text-slate-300 dark:text-slate-600">—</span>}
                {isName && row.tone && <span className={`text-[9px] px-1.5 py-0.5 rounded-full border ${TONE_BADGE[row.tone]}`}>{TONE_LABEL[row.tone]}</span>}
              </span>
            )}
          </td>
        );
      })}
      {canEdit && (
        <td className={`p-2 whitespace-nowrap text-center sticky left-0 z-10 ${bg} shadow-[4px_0_6px_-4px_rgba(0,0,0,0.25)]`}>
          <div className="inline-flex items-center gap-1.5">
            <button onClick={() => onOpenRow(row.emp)} className="h-8 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-black inline-flex items-center gap-1" title="تعديل كل حقول الاسم وخياراته"><Pencil className="w-3.5 h-3.5" /><span className="hidden sm:inline">تعديل</span></button>
            <button onClick={() => onDelete(row.emp)} className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-black inline-flex items-center gap-1" title="حذف الاسم"><Trash2 className="w-3.5 h-3.5" /><span className="hidden sm:inline">حذف</span></button>
          </div>
        </td>
      )}
    </tr>
  );
});

function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div dir="rtl" className="fixed inset-0 z-[10050] bg-black/70 flex items-center justify-center p-3" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-3xl max-h-[90vh] overflow-hidden rounded-3xl bg-white dark:bg-[#0b1a12] border border-slate-200 dark:border-white/10 shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-white/10">
          <div className="font-black text-slate-900 dark:text-white">{title}</div>
          <button onClick={onClose} className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center" aria-label="إغلاق"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 overflow-auto flex-1">{children}</div>
        {footer && <div className="px-5 py-3 border-t border-slate-200 dark:border-white/10 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

function ColumnManager({ columns, onClose }: { columns: SheetColumn[]; onClose: () => void }) {
  const [cols, setCols] = useState<SheetColumn[]>(columns);
  const [newLabel, setNewLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const move = (i: number, d: number) => setCols((p) => { const c = [...p]; const j = i + d; if (j < 0 || j >= c.length) return p; [c[i], c[j]] = [c[j], c[i]]; return c; });
  // نقل العمود مباشرة لرقم معيّن (تكتب الرقم وتضغط Enter أو تخرج من الخانة)
  const moveTo = (i: number, target: number) => setCols((p) => {
    const j = Math.max(0, Math.min(p.length - 1, Math.round(target) - 1));
    if (!Number.isFinite(j) || j === i) return p;
    const c = [...p]; const [item] = c.splice(i, 1); c.splice(j, 0, item); return c;
  });
  const save = async () => {
    setBusy(true); setErr('');
    try { await saveSheetSchema(cols, undefined, { trackRemoved: true }); onClose(); }
    catch (e: any) { setErr(e?.code === 'permission-denied' ? 'لا تملك صلاحية تعديل الأعمدة.' : (e?.message || 'تعذر الحفظ')); }
    finally { setBusy(false); }
  };
  return (
    <Modal title="إدارة أعمدة جدول الملاك" onClose={onClose} footer={
      <>
        {err && <span className="text-xs font-black text-rose-600 ml-auto">{err}</span>}
        <button onClick={onClose} className="h-10 px-4 rounded-xl border border-slate-200 dark:border-white/10 text-sm font-black">إلغاء</button>
        <button onClick={save} disabled={busy} className="h-10 px-5 rounded-xl bg-indigo-600 text-white text-sm font-black flex items-center gap-1.5 disabled:opacity-60">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} حفظ الأعمدة</button>
      </>
    }>
      <div className="space-y-2">
        <button type="button" onClick={() => setCols((p) => groupColumnsByRelation(p))} className="w-full h-10 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-200 text-xs font-black">
          ترتيب الأعمدة حسب الارتباط (الهوية ← التعيين والمنصب ← مكان العمل ← الخدمة ← الشهادة ← الإجازات ← الشخصية ← السكن ← التموينية ← الملاحظات)
        </button>
        <div className="text-xs font-bold text-slate-500 mb-2">غيّر اسم العمود، رتّبه، أو احذفه. الأعمدة المربوطة بالنظام (🔗) يعتمد عليها النظام — حذفها يخفيها من الجدول فقط. 🔒 = حساس يظهر للمخولين فقط.</div>
        {cols.map((c, i) => (
          <div key={c.key} className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 p-2">
            <input
              key={`pos-${c.key}-${i}`}
              type="number"
              min={1}
              max={cols.length}
              defaultValue={i + 1}
              title="اكتب رقم الترتيب الجديد ثم Enter"
              onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
              onBlur={(e) => { const v = Number(e.target.value); if (v && v !== i + 1) moveTo(i, v); else e.target.value = String(i + 1); }}
              className="w-14 h-9 text-center rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-xs font-black text-slate-700 dark:text-slate-200"
            />
            <input value={c.label} onChange={(e) => setCols((p) => p.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-sm font-bold" />
            {c.bind && <span title="مربوط بحقول النظام" className="text-xs">🔗</span>}
            {!c.bind && (
              <label className="flex items-center gap-1 text-[11px] font-black text-amber-600 whitespace-nowrap">
                <input type="checkbox" checked={Boolean(c.sensitive)} onChange={(e) => setCols((p) => p.map((x, k) => (k === i ? { ...x, sensitive: e.target.checked } : x)))} /> 🔒 حساس
              </label>
            )}
            <button onClick={() => move(i, -1)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10" title="أعلى"><ArrowUp className="w-4 h-4" /></button>
            <button onClick={() => move(i, 1)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10" title="أسفل"><ArrowDown className="w-4 h-4" /></button>
            <button disabled={c.bind === 'name'} onClick={() => setCols((p) => p.filter((_, k) => k !== i))} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-30" title="حذف العمود"><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
        <div className="flex items-center gap-2 pt-2">
          <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="اسم عمود جديد" className="flex-1 h-10 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-sm font-bold" />
          <button
            onClick={() => { const l = newLabel.trim(); if (!l) return; setCols((p) => [...p, { key: `c_${Date.now()}`, label: l }]); setNewLabel(''); }}
            className="h-10 px-4 rounded-xl bg-emerald-600 text-white text-sm font-black flex items-center gap-1.5"
          ><Plus className="w-4 h-4" /> إضافة عمود</button>
        </div>
      </div>
    </Modal>
  );
}


const toIsoDate = (v: string) => {
  const d = parseLooseDate(v);
  if (!d) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function RowEditor({ member, columns, read, optionsFor, isFixed, onAdvanced, onStatus, onClose, onSave }: {
  member: any | null; columns: SheetColumn[]; read: (c: SheetColumn) => string;
  optionsFor: (c: SheetColumn) => string[]; isFixed: (c: SheetColumn) => boolean;
  onAdvanced?: () => void; onStatus?: () => void;
  onClose: () => void; onSave: (changes: SheetCellChange[]) => Promise<void>;
}) {
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(columns.map((c) => [c.key, read(c)])));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    const nameCol = columns.find((c) => c.bind === 'name');
    if (nameCol && !String(vals[nameCol.key] || '').trim()) { setErr('الاسم مطلوب'); return; }
    const changes = columns.filter((c) => !calcKindOf(c) && String(vals[c.key] ?? '').trim() !== read(c).trim()).map((c) => ({ col: c, value: String(vals[c.key] ?? '').trim() }));
    if (!changes.length) { onClose(); return; }
    setBusy(true); setErr('');
    try { await onSave(changes); } catch (e: any) { setErr(e?.message || 'تعذر الحفظ'); } finally { setBusy(false); }
  };
  return (
    <Modal title={member ? `تعديل: ${member.name}` : 'إضافة اسم جديد لجدول الملاك'} onClose={onClose} footer={
      <>
        {err && <span className="text-xs font-black text-rose-600 ml-auto">{err}</span>}
        <button onClick={onClose} className="h-10 px-4 rounded-xl border border-slate-200 dark:border-white/10 text-sm font-black">إلغاء</button>
        <button onClick={save} disabled={busy} className="h-10 px-5 rounded-xl bg-indigo-600 text-white text-sm font-black flex items-center gap-1.5 disabled:opacity-60">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} حفظ</button>
      </>
    }>
      {/* الحالة الوظيفية مؤقتة: اختر «منسب» أو «مجاز» وحدد «لغاية تاريخ» فترجع «مستمر» تلقائياً بعده */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {columns.map((c) => {
          const opts = optionsFor(c);
          const fixed = isFixed(c);
          const v = vals[c.key] ?? '';
          return (
            <label key={c.key} className="block">
              <span className="text-[11px] font-black text-slate-500 flex items-center gap-1">{c.sensitive && <Lock className="w-3 h-3 text-amber-500" />}{c.label}{c.bind === 'name' && ' *'}{c.bind && <span title="يعتمد عليه النظام">🔗</span>}</span>
              {calcKindOf(c) ? (
                <div className="mt-1 w-full min-h-10 px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/20 text-sm font-bold text-emerald-800 dark:text-emerald-200" title="تُحسب تلقائياً من تاريخ التعيين">{v || '—'} <span className="text-[10px] opacity-70">(تلقائي)</span></div>
              ) : c.bind === 'statusUntil' ? (
                <div className="mt-1 flex items-center gap-2">
                  <input type="date" value={toIsoDate(v)} onChange={(e) => setVals((p) => ({ ...p, [c.key]: e.target.value }))}
                    className="flex-1 h-10 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-sm font-bold text-slate-900 dark:text-white" />
                  {v && <button type="button" onClick={() => setVals((p) => ({ ...p, [c.key]: '' }))} className="h-10 px-3 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-black">بدون مدة</button>}
                </div>
              ) : fixed ? (
                <select value={v} onChange={(e) => setVals((p) => ({ ...p, [c.key]: e.target.value }))} className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-sm font-bold text-slate-900 dark:text-white">
                  {!opts.includes(v) && <option value={v}>{v || '— اختر —'}</option>}
                  {opts.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : (
                <>
                  <input
                    value={v}
                    list={`re-${c.key}`}
                    onChange={(e) => setVals((p) => ({ ...p, [c.key]: e.target.value }))}
                    className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-sm font-bold text-slate-900 dark:text-white"
                  />
                  {opts.length > 0 && <datalist id={`re-${c.key}`}>{opts.map((o) => <option key={o} value={o} />)}</datalist>}
                </>
              )}
            </label>
          );
        })}
      </div>
    </Modal>
  );
}
