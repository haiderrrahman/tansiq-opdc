'use client';

/**
 * جدول ملاك ومنتسبي وعقود القسم بتصميم ملف SPSS / Excel:
 * نفس الأعمدة وترتيبها وترتيب الأسماء، مع تعديل الخلايا مباشرة، وإدارة الأعمدة (تسمية / إضافة / حذف / ترتيب)،
 * وإضافة وحذف الأسماء. الأعمدة المربوطة تكتب في حقول النظام الأساسية (الاسم، الشعبة، العنوان، البصمة...)
 * فتبقى الهيكلية والموقف الصباحي والاستمارات والتقييم تعتمد على الجدول نفسه.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Columns3, Filter, Plus, Trash2, ArrowUp, ArrowDown, X, Lock, Download, Loader2, Save, Pencil } from 'lucide-react';
import { db } from '@/lib/firebase';
import { OFFICIAL_HR_DATA_FORM_ID } from '@/lib/officialHrForms';
import { exportReportXlsx } from '@/lib/xlsxReports';
import { readCell, sortBySheetOrder, type SheetColumn } from '@/lib/staffSheet';
import { listenSheetSchema, listenSensitive, saveSheetSchema } from '@/lib/staffSheetStore';

export type SheetCellChange = { col: SheetColumn; value: string };

const DEPARTMENT_OPTIONS = [
  'مكتب مدير القسم', 'شعبة الإدارة والحاسبة', 'شعبة متابعة المنطقة الجنوبية وفرع واسط', 'شعبة متابعة فروع الفرات الأوسط',
  'شعبة متابعة الحوضيات', 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', 'شعبة متابعة النقل الأهلي',
  'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', 'شعبة المتابعة اللوجستية', 'وحدة الجودة وتقييم الأداء المؤسسي',
];

const norm = (v: any) => String(v ?? '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();

export default function StaffSheetTable({
  staff, canEdit, onSaveRow, onDeleteRow, containerRef, zoom = 1,
}: {
  containerRef?: React.RefObject<HTMLDivElement>;
  zoom?: number;
  staff: any[];
  canEdit: boolean;
  onSaveRow: (member: any | null, changes: SheetCellChange[]) => Promise<void>;
  onDeleteRow: (member: any) => void;
}) {
  const [columns, setColumns] = useState<SheetColumn[]>([]);
  const [lastImportAt, setLastImportAt] = useState<string | undefined>();
  const [sensitive, setSensitive] = useState<Record<string, Record<string, any>>>({});
  const [sensitiveDenied, setSensitiveDenied] = useState(true);
  const [formSubs, setFormSubs] = useState<any[]>([]);
  const [editing, setEditing] = useState<{ id: string; key: string } | null>(null);
  const [draft, setDraft] = useState('');
  const [savingCell, setSavingCell] = useState(false);
  const [showColumns, setShowColumns] = useState(false);
  const [rowEditor, setRowEditor] = useState<{ member: any | null } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [sortMode, setSortMode] = useState<'alpha' | 'file'>('alpha');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<Record<string, string>>({});

  useEffect(() => listenSheetSchema((cols, meta) => { setColumns(cols); setLastImportAt(meta.lastImportAt); }), []);
  useEffect(() => {
    if (!canEdit) { setSensitiveDenied(true); return; }
    return listenSensitive((map, denied) => { setSensitive(map); setSensitiveDenied(denied); });
  }, [canEdit]);
  // إجابات استمارة شؤون الموظفين تملأ الأعمدة الفارغة المرتبطة بها (للمخولين فقط)
  useEffect(() => {
    if (!canEdit) return;
    return onSnapshot(query(collection(db, 'employee_form_submissions'), where('recordId', '==', OFFICIAL_HR_DATA_FORM_ID)),
      (s) => setFormSubs(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setFormSubs([]));
  }, [canEdit]);

  const canSeeSensitive = canEdit && !sensitiveDenied;
  const visibleCols = useMemo(() => columns.filter((c) => !c.sensitive || canSeeSensitive), [columns, canSeeSensitive]);

  const formValuesFor = (emp: any): Record<string, any> | undefined => {
    if (!formSubs.length) return undefined;
    const n = norm(emp.name); const p = norm(emp.previousName);
    const sub = formSubs.find((s) =>
      (s.employeeId && (s.employeeId === emp.id || s.employeeId === emp.uid || s.employeeId === emp.firestoreDocId)) ||
      (s.employeeOfficialId && s.employeeOfficialId === emp.id) ||
      (() => { const sn = norm(s.employeeName || s.fullName); return Boolean(sn && ((n && (sn === n || sn.startsWith(n) || n.startsWith(sn))) || (p && sn.startsWith(p)))); })()
    );
    return sub?.dynamicValues;
  };
  const sensFor = (emp: any) => sensitive[String(emp.id || emp.firestoreDocId || '')];

  // الترتيب أبجدي افتراضياً (أو بترتيب ملف SPSS) + فلترة لكل عمود
  const activeFilters = Object.entries(filters).filter(([, v]) => v.trim());
  const rows = useMemo(() => {
    let list = staff;
    if (activeFilters.length) {
      list = list.filter((emp) => activeFilters.every(([key, q]) => {
        const col = columns.find((c) => c.key === key);
        if (!col) return true;
        return norm(readCell(emp, col, sensFor(emp), formValuesFor(emp))).includes(norm(q));
      }));
    }
    return sortMode === 'file'
      ? sortBySheetOrder(list)
      : [...list].sort((a, b) => String(a.name || '').trim().localeCompare(String(b.name || '').trim(), 'ar'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staff, sortMode, filters, columns, sensitive, formSubs]);

  const startEdit = (emp: any, col: SheetColumn) => {
    if (!canEdit) return;
    setEditing({ id: String(emp.id || emp.firestoreDocId), key: col.key });
    setDraft(readCell(emp, col, sensFor(emp), formValuesFor(emp)));
  };
  const commitEdit = async (emp: any, col: SheetColumn) => {
    const before = readCell(emp, col, sensFor(emp));
    const value = draft.trim();
    setEditing(null);
    if (value === before.trim()) return;
    if (col.bind === 'name' && !value) return;
    setSavingCell(true);
    try { await onSaveRow(emp, [{ col, value }]); } finally { setSavingCell(false); }
  };

  const exportExcel = async () => {
    setExporting(true);
    try {
      await exportReportXlsx({
        fileName: `جدول_ملاك_ومنتسبي_وعقود_القسم_${new Date().toISOString().split('T')[0]}`,
        title: 'قسم التنسيق والمتابعة المركزي - جدول ملاك ومنتسبي وعقود القسم',
        meta: `عدد المنتسبين: ${rows.length}`,
        fields: [{ name: '__seq', label: 'ت' }, ...visibleCols.map((c) => ({ name: c.key, label: c.label }))],
        rows: rows.map((emp, i) => {
          const r: Record<string, any> = { __seq: i + 1 };
          visibleCols.forEach((c) => { r[c.key] = readCell(emp, c, sensFor(emp), formValuesFor(emp)); });
          return r;
        }),
      });
    } finally { setExporting(false); }
  };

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
        {activeFilters.length > 0 && (
          <button onClick={() => setFilters({})} className="h-9 px-3 rounded-xl text-xs font-black text-rose-600 border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/40">مسح الفلاتر</button>
        )}
        <select value={sortMode} onChange={(e) => setSortMode(e.target.value as 'alpha' | 'file')} className="h-9 px-3 rounded-xl text-xs font-black border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200">
          <option value="alpha">الترتيب: أبجدي</option>
          <option value="file">الترتيب: حسب ملف SPSS</option>
        </select>
        <span className="text-xs font-black text-slate-500">{rows.length} اسم</span>
        <button onClick={exportExcel} disabled={exporting} className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-60">
          {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} تصدير الجدول Excel
        </button>
        {savingCell && <span className="text-xs font-bold text-slate-500 flex items-center gap-1"><Loader2 className="w-3.5 h-3.5 animate-spin" /> جارِ الحفظ...</span>}
        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
          {canEdit ? 'اضغط على أي خلية لتعديلها مباشرة. ' : ''}
          {canEdit && sensitiveDenied ? 'الأعمدة الحساسة مخفية (تحتاج نشر قواعد Firestore الجديدة أو صلاحية تعديل الملاك).' : ''}
          {!canEdit ? 'الأعمدة الشخصية الحساسة تظهر للمخولين بتعديل الملاك فقط.' : ''}
        </span>
      </div>

      <div ref={containerRef} className="overflow-auto max-h-[78vh] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/40">
        <table className="min-w-max text-xs text-right" data-no-filter="true" style={{ zoom }}>
          <thead className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-800">
            <tr>
              <th className="p-2 font-black text-center sticky right-0 z-30 bg-slate-100 dark:bg-slate-800 w-10 min-w-[2.5rem]">ت</th>
              {visibleCols.map((c) => (
                <th key={c.key} className={`p-2 font-black text-slate-700 dark:text-slate-200 whitespace-nowrap ${c.bind === 'name' ? 'sticky right-10 z-30 bg-slate-100 dark:bg-slate-800 min-w-[220px]' : ''}`}>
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
            {rows.map((emp, i) => {
              const id = String(emp.id || emp.firestoreDocId || i);
              const notInFile = Boolean(lastImportAt && emp.sheetImportAt !== lastImportAt);
              const fv = formValuesFor(emp);
              const sv = sensFor(emp);
              return (
                <tr key={id} className={`hover:bg-slate-50 dark:hover:bg-slate-800/60 ${notInFile ? 'bg-amber-50/60 dark:bg-amber-950/20' : ''}`}>
                  <td className="p-2 text-center text-slate-400 font-bold sticky right-0 z-10 bg-white dark:bg-[#0c1a13] w-10 min-w-[2.5rem]">{i + 1}</td>
                  {visibleCols.map((c) => {
                    const isEd = editing && editing.id === id && editing.key === c.key;
                    const val = readCell(emp, c, sv, fv);
                    return (
                      <td
                        key={c.key}
                        onClick={() => !isEd && startEdit(emp, c)}
                        className={`p-2 whitespace-nowrap font-bold ${canEdit ? 'cursor-text' : ''} ${c.bind === 'name' ? 'sticky right-10 z-10 bg-white dark:bg-[#0c1a13] text-slate-900 dark:text-white font-black' : 'text-slate-700 dark:text-slate-300'}`}
                      >
                        {isEd ? (
                          <>
                            <input
                              autoFocus
                              value={draft}
                              list={c.bind === 'department' ? 'sheet-dept-options' : c.bind === 'employmentType' ? 'sheet-type-options' : undefined}
                              onChange={(e) => setDraft(e.target.value)}
                              onBlur={() => commitEdit(emp, c)}
                              onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setEditing(null); }}
                              className="w-full min-w-[140px] px-2 py-1 rounded-lg border border-indigo-400 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                            />
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            {val || <span className="text-slate-300 dark:text-slate-600">—</span>}
                            {c.bind === 'name' && notInFile && <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300 border border-amber-300 dark:border-amber-700">غير موجود بآخر ملف</span>}
                          </span>
                        )}
                      </td>
                    );
                  })}
                  {canEdit && (
                    <td className="p-2 whitespace-nowrap text-center sticky left-0 z-10 bg-white dark:bg-[#0c1a13] shadow-[4px_0_6px_-4px_rgba(0,0,0,0.25)]">
                      <div className="inline-flex items-center gap-1.5">
                        <button onClick={() => setRowEditor({ member: emp })} className="h-8 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-black inline-flex items-center gap-1" title="تعديل كل حقول الاسم"><Pencil className="w-3.5 h-3.5" /> تعديل</button>
                        <button onClick={() => onDeleteRow(emp)} className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-black inline-flex items-center gap-1" title="حذف الاسم"><Trash2 className="w-3.5 h-3.5" /> حذف</button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        <datalist id="sheet-dept-options">{DEPARTMENT_OPTIONS.map((d) => <option key={d} value={d} />)}</datalist>
        <datalist id="sheet-type-options"><option value="ملاك" /><option value="عقد" /></datalist>
      </div>

      {showColumns && <ColumnManager columns={columns} onClose={() => setShowColumns(false)} />}
      {rowEditor && (
        <RowEditor
          member={rowEditor.member}
          columns={visibleCols}
          read={(c) => (rowEditor.member ? readCell(rowEditor.member, c, sensFor(rowEditor.member), formValuesFor(rowEditor.member)) : '')}
          onClose={() => setRowEditor(null)}
          onSave={async (changes) => { await onSaveRow(rowEditor.member, changes); setRowEditor(null); }}
        />
      )}
    </div>
  );
}

function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div dir="rtl" className="fixed inset-0 z-[10050] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3" onClick={onClose}>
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
  const save = async () => {
    setBusy(true); setErr('');
    try { await saveSheetSchema(cols); onClose(); }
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
        <div className="text-xs font-bold text-slate-500 mb-2">غيّر اسم العمود، رتّبه، أو احذفه. الأعمدة المربوطة بالنظام (🔗) يعتمد عليها النظام — حذفها يخفيها من الجدول فقط. 🔒 = حساس يظهر للمخولين فقط.</div>
        {cols.map((c, i) => (
          <div key={c.key} className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 p-2">
            <span className="w-7 text-center text-xs font-black text-slate-400">{i + 1}</span>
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

function RowEditor({ member, columns, read, onClose, onSave }: {
  member: any | null; columns: SheetColumn[]; read: (c: SheetColumn) => string;
  onClose: () => void; onSave: (changes: SheetCellChange[]) => Promise<void>;
}) {
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(columns.map((c) => [c.key, read(c)])));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    const nameCol = columns.find((c) => c.bind === 'name');
    if (nameCol && !String(vals[nameCol.key] || '').trim()) { setErr('الاسم مطلوب'); return; }
    const changes = columns.filter((c) => String(vals[c.key] ?? '').trim() !== read(c).trim()).map((c) => ({ col: c, value: String(vals[c.key] ?? '').trim() }));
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
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {columns.map((c) => (
          <label key={c.key} className="block">
            <span className="text-[11px] font-black text-slate-500 flex items-center gap-1">{c.sensitive && <Lock className="w-3 h-3 text-amber-500" />}{c.label}{c.bind === 'name' && ' *'}</span>
            <input
              value={vals[c.key] ?? ''}
              list={c.bind === 'department' ? 'sheet-dept-options' : c.bind === 'employmentType' ? 'sheet-type-options' : undefined}
              onChange={(e) => setVals((p) => ({ ...p, [c.key]: e.target.value }))}
              className="mt-1 w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 text-sm font-bold text-slate-900 dark:text-white"
            />
          </label>
        ))}
      </div>
    </Modal>
  );
}
