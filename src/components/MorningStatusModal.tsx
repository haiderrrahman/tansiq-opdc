"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, CheckCircle2, Clock, Calendar, AlertTriangle, Printer, 
  Send, Save, RefreshCw, Sun, UserCheck, Plane, FileText, UserX, Plus, Sparkles, Eye, ShieldCheck 
} from 'lucide-react';
import { 
  MorningAttendanceStatus, 
  MorningStaffRecord, 
  DivisionMorningStatus,
  getTodayDateString, 
  getDefaultStaffForDepartment, 
  saveDivisionMorningStatus, 
  getDivisionMorningStatus,
  MORNING_STATUS_DIVISIONS,
  normalizeArabicText,
  canUserManageMorningStatus
} from '@/lib/morningStatus';
import { globalShowAlert } from '@/components/UIProvider';
import { useAuth } from '@/modules/auth/AuthContext';
import { normalizeDepartmentName, getOfficialDivisionHead } from '@/lib/departments';
import { logActivity } from '@/lib/activityLog';
import { isNameMatch } from '@/lib/syncEngine';
import { listenQualityStaffRoster, readStaffCache } from '@/lib/qualityRoster';

interface MorningStatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  departmentId?: string;
  departmentName: string;
  canEdit?: boolean;
}

export default function MorningStatusModal({
  isOpen,
  onClose,
  departmentId,
  departmentName,
  canEdit: explicitCanEdit
}: MorningStatusModalProps) {
  const { user, profile } = useAuth() as any;
  const effectiveUser = useMemo(() => profile || user || {}, [profile, user]);

  // مسؤول الشعبة الثابت المعتمد رسمياً (لا يختاره مدخل البيانات)
  const officialDivisionHead = useMemo(() => {
    return getOfficialDivisionHead(departmentId || departmentName);
  }, [departmentId, departmentName]);

  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateString());
  const [rosterUsers, setRosterUsers] = useState<any[]>(() => readStaffCache());
  const [records, setRecords] = useState<MorningStaffRecord[]>(() => getDefaultStaffForDepartment(departmentId || departmentName, readStaffCache()));

  useEffect(() => {
    if (!isOpen) return;
    const unsub = listenQualityStaffRoster((canonical, mergedRaw) => {
      const list = canonical.length > 0 ? canonical : mergedRaw;
      if (list.length > 0) setRosterUsers(list);
    });
    return () => unsub();
  }, [isOpen]);
  const [generalNotes, setGeneralNotes] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [existingStatus, setExistingStatus] = useState<DivisionMorningStatus | null>(null);
  const [dataEntryName, setDataEntryName] = useState<string>(() => effectiveUser?.name || effectiveUser?.displayName || '');

  // تحديد المعرّف الرسمي للشعبة
  const resolvedDeptId = useMemo(() => {
    if (departmentId) return departmentId;
    const norm = normalizeDepartmentName(departmentName);
    const found = MORNING_STATUS_DIVISIONS.find(d => 
      d.name === norm || norm.includes(d.name) || d.name.includes(norm) || d.shortName === norm
    );
    return found ? found.id : 'general_dept';
  }, [departmentId, departmentName]);

  const { canEdit: permissionCanEdit } = useMemo(() => {
    return canUserManageMorningStatus(effectiveUser, resolvedDeptId);
  }, [effectiveUser, resolvedDeptId]);

  const canEdit = explicitCanEdit !== undefined ? explicitCanEdit : permissionCanEdit;

  // جلب أو تهيئة بيانات الموقف الصباحي للشعبة في التاريخ المختار
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setLoading(true);

    const loadData = async () => {
      try {
        const existing = await getDivisionMorningStatus(selectedDate, resolvedDeptId);
        if (!isMounted) return;

        if (existing && existing.records && existing.records.length > 0) {
          setExistingStatus(existing);
          const defaultStaff = getDefaultStaffForDepartment(resolvedDeptId || departmentName, rosterUsers);
          const map = new Map<string, MorningStaffRecord>();
          defaultStaff.forEach(s => map.set(normalizeArabicText(s.employeeName), { ...s }));
          existing.records.forEach(r => {
            const norm = normalizeArabicText(r.employeeName);
            let targetKey = map.has(norm) ? norm : '';
            if (!targetKey) {
              for (const [k, defVal] of Array.from(map.entries())) {
                if ((r.employeeId && defVal.employeeId && r.employeeId === defVal.employeeId) || isNameMatch(r.employeeName, defVal.employeeName)) {
                  targetKey = k;
                  break;
                }
              }
            }
            const def = targetKey ? map.get(targetKey) : undefined;
            if (def && targetKey) {
              map.set(targetKey, {
                ...def,
                status: r.status,
                notes: (r.notes !== undefined && r.notes !== null) ? r.notes : (def.notes || '')
              });
            }
          });
          const sorted = Array.from(map.values()).sort((a, b) => {
            if (a.employmentType === 'ملاك' && b.employmentType !== 'ملاك') return -1;
            if (a.employmentType !== 'ملاك' && b.employmentType === 'ملاك') return 1;
            return String(a?.employeeName ?? '').localeCompare(String(b?.employeeName ?? ''), 'ar');
          });
          setRecords(sorted.length > 0 ? sorted : defaultStaff);
          setGeneralNotes(existing.generalNotes || '');
          setDataEntryName(existing.dataEntryBy || effectiveUser?.name || effectiveUser?.displayName || '');
        } else {
          setExistingStatus(null);
          const defaultStaff = getDefaultStaffForDepartment(resolvedDeptId || departmentName, rosterUsers);
          setRecords(defaultStaff);
          setGeneralNotes('');
          setDataEntryName(effectiveUser?.name || effectiveUser?.displayName || '');
        }
      } catch (err) {
        console.error('Error loading morning status:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadData();

    return () => {
      isMounted = false;
    };
  }, [isOpen, selectedDate, resolvedDeptId, departmentName, rosterUsers, effectiveUser?.name, effectiveUser?.displayName]);

  // قفل تمرير الصفحة عند فتح النافذة لمنع أي قفزات غير مرغوبة
  useEffect(() => {
    if (isOpen) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [isOpen]);

  // حساب الإحصائيات الفورية
  const stats = useMemo(() => {
    const total = records.length;
    const present = records.filter(r => r.status === 'حضور').length;
    const leave = records.filter(r => r.status === 'إجازة').length;
    const maternity = records.filter(r => r.status === 'أمومة').length;
    const fiveYearLeave = records.filter(r => r.status === 'إجازة 5 سنوات').length;
    const medicalDisability = records.filter(r => r.status === 'عجز طبي').length;
    const sick = records.filter(r => r.status === 'مرضية').length;
    const timeOff = records.filter(r => r.status === 'زمنية').length;
    const rest = records.filter(r => r.status === 'استراحة').length;
    const absence = records.filter(r => r.status === 'غياب').length;
    const missions = records.filter(r => r.status === 'إيفاد').length;

    return { total, present, leave, maternity, fiveYearLeave, medicalDisability, sick, timeOff, rest, absence, missions };
  }, [records]);

  // تحديث حالة منتسب
  const updateStaffStatus = (idx: number, status: MorningAttendanceStatus) => {
    setRecords(prev => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], status };
      return copy;
    });
  };

  // تحديث ملاحظات منتسب
  const updateStaffNotes = (idx: number, notes: string) => {
    setRecords(prev => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], notes };
      return copy;
    });
  };

  // تعيين الكل حضور
  const handleSetAllPresent = () => {
    setRecords(prev => prev.map(r => ({ ...r, status: 'حضور' })));
    globalShowAlert('تم تعيين جميع المنتسبين كـ "حضور"', 'info');
  };

  // حفظ وإرسال الموقف لوحدة البصمة
  const handleSaveAndSubmit = async () => {
    if (records.length === 0) {
      globalShowAlert('لا توجد سجلات موظفين لحفظ الموقف', 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await saveDivisionMorningStatus(
        {
          date: selectedDate,
          departmentId: resolvedDeptId,
          departmentName: departmentName,
          totalStaff: stats.total,
          presentCount: stats.present,
          leaveCount: stats.leave,
          maternityCount: stats.maternity,
          fiveYearLeaveCount: stats.fiveYearLeave,
          medicalDisabilityCount: stats.medicalDisability,
          sickLeaveCount: stats.sick,
          timeOffCount: stats.timeOff,
          restCount: stats.rest,
          absenceCount: stats.absence,
          missionsCount: stats.missions,
          records: records,
          generalNotes: generalNotes,
          submittedBy: officialDivisionHead,
          submittedByUid: '',
          dataEntryBy: dataEntryName.trim() || effectiveUser?.name || effectiveUser?.username || 'مدخل البيانات',
          dataEntryByUid: effectiveUser?.uid || '',
        },
        effectiveUser
      );

      if (!res.confirmed) {
        globalShowAlert(
          `لم يتأكد وصول الموقف الصباحي لشعبة (${departmentName}) إلى قاعدة البيانات المركزية بعد — تم الاحتفاظ بنسخة مؤمنة على الجهاز وسيُعاد الإرسال تلقائياً.`,
          'warning',
          'بانتظار تأكيد قاعدة البيانات'
        );
        return;
      }

      try {
        await logActivity(
          effectiveUser,
          'إرسال الموقف الصباحي',
          `تم حفظ وإرسال الموقف الصباحي لشعبة (${departmentName}) لتاريخ (${selectedDate}) بالحضور (${stats.present}) والإجازات (${stats.leave}) والغيابات (${stats.absence})`,
          { date: selectedDate, department: departmentName, stats }
        );
      } catch (logErr) {
        console.warn('Morning status activity log warning:', logErr);
      }

      globalShowAlert(
        `تم إرسال الموقف الصباحي لشعبة (${departmentName}) لتاريخ (${selectedDate}) وتم الاعتماد عليه رسمياً لدى وحدة البصمة والإدارة المركزية (الكادر: ${stats.total} | حضور: ${stats.present}).`,
        'success',
        'تم إرسال الموقف الصباحي وتم الاعتماد عليه رسمياً'
      );
      onClose();
    } catch (err: any) {
      console.error(err);
      globalShowAlert('فشل إرسال الموقف: ' + (err?.message || ''), 'error');
    } finally {
      setSaving(false);
    }
  };

  // طباعة الموقف
  const handlePrint = () => {
    window.print();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[350] flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md overflow-y-auto" dir="rtl">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        
        {/* الترويسة العلوية */}
        <div className="px-6 py-4 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/15 border-b border-amber-500/20 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-500 shadow-sm">
              <Sun className="w-5 h-5 animate-spin" style={{ animationDuration: '18s' }} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-black text-slate-800 dark:text-white">الموقف الصباحي اليومي</h3>
                <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                  {departmentName}
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                تسجيل الحضور والغيابات والإجازات والإيفادات وإرسالها مركزياً لوحدة البصمة في شعبة الإدارة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              type="button"
              className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors shadow-sm"
              title="طباعة الموقف"
            >
              <Printer className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              type="button"
              className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400 text-slate-500 transition-colors shadow-sm"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* شريط التاريخ والحالة وأزرار التحكم السريع */}
        <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 shadow-sm">
              <Calendar className="w-4 h-4 text-amber-500" />
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">تاريخ الموقف:</span>
              <input 
                type="date"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="bg-transparent text-xs font-black text-slate-800 dark:text-white focus:outline-none"
              />
            </div>

            {existingStatus ? (
              <span className="text-xs px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-black flex items-center gap-1.5 shadow-sm">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  معتمد ومُرسل (المرسل: {existingStatus.submittedBy || 'مسؤول الشعبة'}
                  {existingStatus.dataEntryBy ? ` | إدخال: ${existingStatus.dataEntryBy}` : ''})
                </span>
              </span>
            ) : (
              <span className="text-xs px-2.5 py-1 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-black flex items-center gap-1.5 shadow-sm">
                <Clock className="w-3.5 h-3.5" />
                بانتظار الإرسال اليومي
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!canEdit && (
              <span className="text-xs px-2.5 py-1 rounded-xl bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 font-black flex items-center gap-1.5 shadow-sm">
                <Eye className="w-3.5 h-3.5 text-blue-500" />
                <span>وضع العرض والمطالعة فقط</span>
              </span>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={handleSetAllPresent}
                className="text-xs font-bold px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 transition-all flex items-center gap-1.5"
              >
                <UserCheck className="w-3.5 h-3.5" />
                تعيين الكل حضور
              </button>
            )}
          </div>
        </div>

        {/* سرة البطاقات الإحصائية للموقف */}
        <div className="px-6 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
            
            <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 text-center">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-bold">إجمالي الكادر</div>
              <div className="text-base font-black text-slate-800 dark:text-white mt-0.5">{stats.total}</div>
            </div>

            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-center">
              <div className="text-xs text-emerald-700 dark:text-emerald-300 font-bold">الحضور الفعلي</div>
              <div className="text-base font-black text-emerald-600 dark:text-emerald-400 mt-0.5">{stats.present}</div>
            </div>

            <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-center">
              <div className="text-xs text-amber-700 dark:text-amber-300 font-bold">الإجازات</div>
              <div className="text-base font-black text-amber-600 dark:text-amber-400 mt-0.5">{stats.leave}</div>
            </div>

            <div className="p-2 rounded-xl bg-pink-500/10 border border-pink-500/20 text-center">
              <div className="text-xs text-pink-700 dark:text-pink-300 font-bold">إجازة أمومة</div>
              <div className="text-base font-black text-pink-600 dark:text-pink-400 mt-0.5">{stats.maternity}</div>
            </div>

            <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-center">
              <div className="text-xs text-indigo-700 dark:text-indigo-300 font-bold">إجازة 5 سنوات</div>
              <div className="text-base font-black text-indigo-600 dark:text-indigo-400 mt-0.5">{stats.fiveYearLeave}</div>
            </div>

            <div className="p-2 rounded-xl bg-orange-500/10 border border-orange-500/20 text-center">
              <div className="text-xs text-orange-700 dark:text-orange-300 font-bold">عجز طبي</div>
              <div className="text-base font-black text-orange-600 dark:text-orange-400 mt-0.5">{stats.medicalDisability}</div>
            </div>

            <div className="p-2 rounded-xl bg-lime-500/10 border border-lime-500/20 text-center">
              <div className="text-xs text-lime-700 dark:text-lime-300 font-bold">الزمنيات</div>
              <div className="text-base font-black text-lime-600 dark:text-lime-400 mt-0.5">{stats.timeOff}</div>
            </div>

            <div className="p-2 rounded-xl bg-teal-500/10 border border-teal-500/20 text-center">
              <div className="text-xs text-teal-700 dark:text-teal-300 font-bold">الاستراحة</div>
              <div className="text-base font-black text-teal-600 dark:text-teal-400 mt-0.5">{stats.rest}</div>
            </div>

            <div className="p-2 rounded-xl bg-purple-500/10 border border-purple-500/20 text-center">
              <div className="text-xs text-purple-700 dark:text-purple-300 font-bold">المرضيات</div>
              <div className="text-base font-black text-purple-600 dark:text-purple-400 mt-0.5">{stats.sick}</div>
            </div>

            <div className="p-2 rounded-xl bg-red-500/10 border border-red-500/20 text-center">
              <div className="text-xs text-red-700 dark:text-red-300 font-bold">الغيابات</div>
              <div className="text-base font-black text-red-600 dark:text-red-400 mt-0.5">{stats.absence}</div>
            </div>

            <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-center">
              <div className="text-xs text-cyan-700 dark:text-cyan-300 font-bold">الإيفادات</div>
              <div className="text-base font-black text-cyan-600 dark:text-cyan-400 mt-0.5">{stats.missions}</div>
            </div>

          </div>
        </div>

        {/* شريط الإجراءات السريعة فوق الجدول يم حالة الدوام */}
        {canEdit && (
          <div className="px-6 pt-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRecords(prev => prev.map(r => ({ ...r, status: 'حضور' })))}
                className="px-3 py-1.5 rounded-xl text-xs font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 transition-all cursor-pointer flex items-center gap-1.5"
                title="تحديد جميع منتسبي الشعبة كـ 'حضور' بنقرة واحدة"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>تحديد الكل حضور (تسجيل سريع)</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleSaveAndSubmit}
              disabled={saving || loading || records.length === 0}
              className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs shadow-md shadow-emerald-600/25 flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
              title="إرسال الموقف الصباحي فوراً"
            >
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>إرسال فوري للموقف</span>
            </button>
          </div>
        )}

        {/* محتوى جدول الموظفين */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar">
          {loading ? (
            <div className="min-h-[220px] flex flex-col items-center justify-center text-center">
              <RefreshCw className="w-8 h-8 text-amber-500 animate-spin mb-3" />
              <p className="text-sm font-bold text-slate-500">جاري تحميل سجلات كادر الشعبة...</p>
            </div>
          ) : records.length === 0 ? (
            <div className="min-h-[220px] flex flex-col items-center justify-center text-center p-8 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
              <UserX className="w-10 h-10 text-slate-400 mb-2" />
              <p className="text-sm font-bold text-slate-600 dark:text-slate-300">لم يتم العثور على سجلات موظفين مسجلين لهذه الشعبة</p>
              <p className="text-xs text-slate-400 mt-1">تأكد من مطابقة اسم الشعبة في جدول الملاك</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 font-black">
                  <tr>
                    <th className="p-3 w-10 text-center">ت</th>
                    <th className="p-3">اسم الموظف</th>
                    <th className="p-3">العنوان / الوحدة</th>
                    <th className="p-3 text-center">نوع التعيين</th>
                    <th className="p-3 text-center w-56">
                      <div className="flex items-center justify-center gap-1.5">
                        <span>حالة الموقف الصباحي</span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setRecords(prev => prev.map(r => ({ ...r, status: 'حضور' })))}
                            className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold hover:bg-emerald-500/30"
                            title="تحديد الكل حضور سريع"
                          >
                            الكل حضور
                          </button>
                        )}
                      </div>
                    </th>
                    <th className="p-3">الملاحظات والتفاصيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60 font-bold text-slate-700 dark:text-slate-300">
                  {records.map((rec, idx) => {
                    return (
                      <tr key={rec.employeeId || idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="p-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                        <td className="p-3 font-black text-slate-900 dark:text-white">
                          {rec.employeeName}
                        </td>
                        <td className="p-3">
                          <span className="text-slate-600 dark:text-slate-400">{rec.jobTitle || '—'}</span>
                          {rec.unit && (
                            <span className="block text-[10px] text-amber-600 dark:text-amber-400 mt-0.5">{rec.unit}</span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-black border ${
                            rec.employmentType === 'عقد'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                          }`}>
                            {rec.employmentType || 'ملاك'}
                          </span>
                        </td>
                        <td className="p-3 text-center">
                          <select
                            value={rec.status}
                            onChange={e => updateStaffStatus(idx, e.target.value as MorningAttendanceStatus)}
                            disabled={!canEdit}
                            className={`w-full text-xs font-black px-2.5 py-1.5 rounded-xl border focus:outline-none transition-all shadow-sm ${
                              rec.status === 'حضور'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                                : rec.status === 'إجازة'
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                                : rec.status === 'أمومة'
                                ? 'bg-pink-50 text-pink-700 dark:bg-pink-950/60 dark:text-pink-300 border-pink-300 dark:border-pink-700'
                                : rec.status === 'إجازة 5 سنوات'
                                ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700'
                                : rec.status === 'عجز طبي'
                                ? 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300 border-orange-300 dark:border-orange-700'
                                : rec.status === 'مرضية'
                                ? 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-300 dark:border-purple-700'
                                : rec.status === 'زمنية'
                                ? 'bg-lime-50 text-lime-700 dark:bg-lime-950/60 dark:text-lime-300 border-lime-300 dark:border-lime-700'
                                : rec.status === 'استراحة'
                                ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border-teal-300 dark:border-teal-700'
                                : rec.status === 'غياب'
                                ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border-red-300 dark:border-red-700'
                                : 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300 border-cyan-300 dark:border-cyan-700'
                            }`}
                          >
                            <option value="حضور">🟢 حضور</option>
                            <option value="إجازة">🟡 إجازة</option>
                            <option value="أمومة">🌸 أمومة</option>
                            <option value="إجازة 5 سنوات">📅 إجازة 5 سنوات</option>
                            <option value="عجز طبي">🩺 عجز طبي</option>
                            <option value="منسب خارج القسم">📤 منسب خارج القسم</option>
                            <option value="زمنية">🔵 زمنية</option>
                            <option value="استراحة">🌿 استراحة</option>
                            <option value="مرضية">🟣 إجازة مرضية</option>
                            <option value="غياب">🔴 غياب</option>
                            <option value="إيفاد">🩵 إيفاد</option>
                          </select>
                        </td>
                        <td className="p-3">
                          <input 
                            type="text"
                            value={rec.notes || ''}
                            onChange={e => updateStaffNotes(idx, e.target.value)}
                            disabled={!canEdit}
                            placeholder={rec.status === 'حضور' ? 'ملاحظة اختيارية...' : 'سبب أو تفاصيل الحالة...'}
                            className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1 text-xs text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* حقل ملاحظات عامة للشعبة */}
          <div className="pt-2">
            {/* بيانات مدخل البيانات ومرسل الموقف */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4 p-3 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40">
              <div>
                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-amber-500">✍️</span>
                    <span>اسم مدخل البيانات:</span>
                  </div>
                  {effectiveUser?.name && (
                    <button
                      type="button"
                      onClick={() => setDataEntryName(effectiveUser.name)}
                      className="text-[11px] text-cyan-600 dark:text-cyan-400 hover:underline font-bold cursor-pointer"
                      title="تعيين اسمي الحالي كمدخل للبيانات"
                    >
                      تعيين اسمي ({effectiveUser.name})
                    </button>
                  )}
                </label>
                <input
                  type="text"
                  value={dataEntryName}
                  onChange={e => setDataEntryName(e.target.value)}
                  disabled={!canEdit}
                  list="modal-staff-names"
                  placeholder="أدخل اسم الموظف مدخل البيانات..."
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 flex items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-500 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold text-slate-400">مسؤول الشعبة (المعتمد رسمياً):</span>
                    <span className="text-xs font-black text-slate-800 dark:text-white">{officialDivisionHead}</span>
                  </div>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                  ثابت
                </span>
              </div>
            </div>

            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              ملاحظات عامة حول موقف الشعبة (اختياري):
            </label>
            <textarea
              rows={2}
              value={generalNotes}
              onChange={e => setGeneralNotes(e.target.value)}
              disabled={!canEdit}
              placeholder="اكتب أي توضيحات إضافية لمدير القسم ومسؤول البصمة..."
              className="w-full bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* التذييل السفلي وأزرار الحفظ والإرسال */}
        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-950/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              {canEdit
                ? 'يتم إرسال الموقف تلقائياً للوحة المركزية لوحدة البصمة في شعبة الإدارة.'
                : `الموقف الصباحي معتمد ومُرسل لوحدة البصمة من قِبل كادر ${departmentName} • وضع العرض والمطالعة فقط.`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs transition-colors"
            >
              {canEdit ? 'إلغاء' : 'إغلاق'}
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={handleSaveAndSubmit}
                disabled={saving || loading || records.length === 0}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-black text-xs shadow-lg shadow-amber-500/25 flex items-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>جاري الإرسال...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>حفظ وإرسال الموقف لوحدة البصمة</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
