"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Sun, Calendar, CheckCircle2, Clock, Users, UserCheck, 
  Plane, AlertTriangle, Printer, Download, Eye, Edit3, 
  RefreshCw, Building2, Sparkles, Plus, ShieldCheck, ArrowRight 
} from 'lucide-react';
import { 
  MORNING_STATUS_DIVISIONS, 
  DivisionMorningStatus, 
  getTodayDateString, 
  listenDailyMorningStatus 
} from '@/lib/morningStatus';
import MorningStatusModal from './MorningStatusModal';
import { exportReportXlsx, XlsxField } from '@/lib/xlsxReports';
import { globalShowAlert } from '@/components/UIProvider';

export default function CentralMorningStatusDashboard({
  onBack
}: {
  onBack?: () => void;
}) {
  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateString());
  const [statusesMap, setStatusesMap] = useState<Record<string, DivisionMorningStatus>>({});
  const [loading, setLoading] = useState<boolean>(true);

  // حالة النافذة المنبثقة للتعديل أو الإدخال لشعبة معينة
  const [activeModalDept, setActiveModalDept] = useState<{ id: string; name: string } | null>(null);

  // الاستماع المباشر لكافة المواقف الصباحية للتاريخ المحدد
  useEffect(() => {
    setLoading(true);
    const unsubscribe = listenDailyMorningStatus(selectedDate, (map) => {
      setStatusesMap(map);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [selectedDate]);

  // حساب الإحصائيات الإجمالية لكافة شعب القسم
  const totalStats = useMemo(() => {
    let totalStaff = 0;
    let present = 0;
    let leave = 0;
    let sick = 0;
    let timeOff = 0;
    let absence = 0;
    let missions = 0;
    let submittedCount = 0;

    MORNING_STATUS_DIVISIONS.forEach(div => {
      const st = statusesMap[div.id];
      if (st) {
        submittedCount++;
        totalStaff += st.totalStaff || 0;
        present += st.presentCount || 0;
        leave += st.leaveCount || 0;
        sick += st.sickLeaveCount || 0;
        timeOff += st.timeOffCount || 0;
        absence += st.absenceCount || 0;
        missions += st.missionsCount || 0;
      }
    });

    return { totalStaff, present, leave, sick, timeOff, absence, missions, submittedCount };
  }, [statusesMap]);

  // تصدير جدول الموقف الصباحي إكسل
  const handleExportExcel = async () => {
    try {
      const rows = MORNING_STATUS_DIVISIONS.map((div, idx) => {
        const st = statusesMap[div.id];
        const absentNames = (st?.records || [])
          .filter(r => r.status === 'غياب')
          .map(r => r.employeeName + (r.notes ? ` (${r.notes})` : ''))
          .join(' ، ');
        const leaveNames = (st?.records || [])
          .filter(r => r.status === 'إجازة' || r.status === 'مرضية')
          .map(r => r.employeeName + (r.notes ? ` (${r.notes})` : ''))
          .join(' ، ');
        const missionNames = (st?.records || [])
          .filter(r => r.status === 'إيفاد')
          .map(r => r.employeeName + (r.notes ? ` (${r.notes})` : ''))
          .join(' ، ');

        return {
          seq: idx + 1,
          departmentName: div.name,
          statusSubmitted: st ? 'تم الإرسال' : 'بانتظار الإرسال',
          totalStaff: st?.totalStaff || 0,
          presentCount: st?.presentCount || 0,
          leaveCount: (st?.leaveCount || 0) + (st?.sickLeaveCount || 0),
          timeOffCount: st?.timeOffCount || 0,
          absenceCount: st?.absenceCount || 0,
          missionsCount: st?.missionsCount || 0,
          leaveNames: leaveNames || '—',
          absentNames: absentNames || '—',
          missionNames: missionNames || '—',
          submittedBy: st?.submittedBy || '—',
          generalNotes: st?.generalNotes || '—'
        };
      });

      const fields: XlsxField[] = [
        { name: 'seq', label: 'ت' },
        { name: 'departmentName', label: 'الشعبة / التشكيل' },
        { name: 'statusSubmitted', label: 'حالة إرسال الموقف' },
        { name: 'totalStaff', label: 'إجمالي الكادر', type: 'number' },
        { name: 'presentCount', label: 'الحضور الفعلي', type: 'number' },
        { name: 'leaveCount', label: 'الإجازات والمرضيات', type: 'number' },
        { name: 'timeOffCount', label: 'الزمنيات', type: 'number' },
        { name: 'absenceCount', label: 'الغيابات', type: 'number' },
        { name: 'missionsCount', label: 'الإيفادات', type: 'number' },
        { name: 'leaveNames', label: 'أسماء وتفاصيل المجازين' },
        { name: 'absentNames', label: 'أسماء وتفاصيل الغائبين' },
        { name: 'missionNames', label: 'أسماء وتفاصيل الموفدين' },
        { name: 'submittedBy', label: 'مدخل / مرسل الموقف' },
        { name: 'generalNotes', label: 'ملاحظات عامة' },
      ];

      await exportReportXlsx({
        title: `الموقف الصباحي اليومي لكافة تشكيلات قسم التنسيق والمتابعة المركزي`,
        meta: `تاريخ الموقف: ${selectedDate}`,
        fields,
        rows,
        fileName: `الموقف_الصباحي_لقسم_التنسيق_والمتابعة_${selectedDate}.xlsx`,
      });
      globalShowAlert('تم تصدير ملف إكسل للموقف الصباحي بنجاح', 'success');
    } catch (err) {
      console.error(err);
      globalShowAlert('فشل تصدير الإكسل', 'error');
    }
  };

  // طباعة الموقف الرسمي A4
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300" dir="rtl">
      
      {/* الترويسة الرئيسية وشريط التحكم */}
      <div className="bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/15 border border-amber-500/30 rounded-3xl p-6 shadow-sm no-print">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {onBack && (
              <button
                onClick={onBack}
                type="button"
                className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors shadow-sm"
                title="العودة"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
            )}
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-500 shadow-sm shrink-0">
              <Sun className="w-6 h-6 animate-spin" style={{ animationDuration: '24s' }} />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white flex items-center gap-2 flex-wrap">
                <span>الموقف الصباحي العام لكافة شعب القسم</span>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                  وحدة البصمة المركزية
                </span>
              </h2>
              <p className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400 mt-1">
                تجميع وإدارة الحضور اليومي، الإجازات، الزمنيات، الغيابات، والإيفادات لكافة التشكيلات الـ 10
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl px-3.5 py-2 shadow-sm">
              <Calendar className="w-4 h-4 text-amber-500" />
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">تاريخ العرض:</span>
              <input
                type="date"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="bg-transparent text-xs font-black text-slate-800 dark:text-white focus:outline-none"
              />
            </div>

            <button
              onClick={handlePrint}
              type="button"
              className="px-4 py-2.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white font-bold text-xs rounded-2xl shadow-sm flex items-center gap-2 transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة A4</span>
            </button>

            <button
              onClick={handleExportExcel}
              type="button"
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-2xl shadow-lg shadow-emerald-500/25 flex items-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>تصدير إكسل</span>
            </button>
          </div>
        </div>
      </div>

      {/* سرة البطاقات الإحصائية الإجمالية للقسم كاملاً */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 no-print">
        
        {/* الشعب المنجزة للموقف */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-sm text-center">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">اكتمال المواقف</div>
          <div className="text-lg font-black text-indigo-600 dark:text-indigo-400 mt-1">
            {totalStats.submittedCount} / {MORNING_STATUS_DIVISIONS.length}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">شعب أرسلت اليوم</div>
        </div>

        {/* إجمالي كادر القسم */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-sm text-center">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي الكادر</div>
          <div className="text-lg font-black text-slate-800 dark:text-white mt-1">
            {totalStats.totalStaff}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">موظف مسجل</div>
        </div>

        {/* الحضور الفعلي */}
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 shadow-sm text-center">
          <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">الحضور الفعلي</div>
          <div className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-1">
            {totalStats.present}
          </div>
          <div className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">حاضرون بالقسم</div>
        </div>

        {/* الإجازات الاعتيادية */}
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 shadow-sm text-center">
          <div className="text-xs font-bold text-amber-700 dark:text-amber-300">الإجازات</div>
          <div className="text-lg font-black text-amber-600 dark:text-amber-400 mt-1">
            {totalStats.leave}
          </div>
          <div className="text-[10px] text-amber-600/80 dark:text-amber-400/80 mt-0.5">إجازات رسمية</div>
        </div>

        {/* الإجازات المرضية */}
        <div className="p-3.5 rounded-2xl bg-purple-500/10 border border-purple-500/25 shadow-sm text-center">
          <div className="text-xs font-bold text-purple-700 dark:text-purple-300">المرضيات</div>
          <div className="text-lg font-black text-purple-600 dark:text-purple-400 mt-1">
            {totalStats.sick}
          </div>
          <div className="text-[10px] text-purple-600/80 dark:text-purple-400/80 mt-0.5">إجازة مرضية</div>
        </div>

        {/* الزمنيات */}
        <div className="p-3.5 rounded-2xl bg-lime-500/10 border border-lime-500/25 shadow-sm text-center">
          <div className="text-xs font-bold text-lime-700 dark:text-lime-300">الزمنيات</div>
          <div className="text-lg font-black text-lime-600 dark:text-lime-400 mt-1">
            {totalStats.timeOff}
          </div>
          <div className="text-[10px] text-lime-600/80 dark:text-lime-400/80 mt-0.5">زمنية جزئية</div>
        </div>

        {/* الغيابات */}
        <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/25 shadow-sm text-center">
          <div className="text-xs font-bold text-red-700 dark:text-red-300">الغيابات</div>
          <div className="text-lg font-black text-red-600 dark:text-red-400 mt-1">
            {totalStats.absence}
          </div>
          <div className="text-[10px] text-red-600/80 dark:text-red-400/80 mt-0.5">غياب غير معتذر</div>
        </div>

        {/* الإيفادات */}
        <div className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 shadow-sm text-center">
          <div className="text-xs font-bold text-cyan-700 dark:text-cyan-300">الإيفادات</div>
          <div className="text-lg font-black text-cyan-600 dark:text-cyan-400 mt-1">
            {totalStats.missions}
          </div>
          <div className="text-[10px] text-cyan-600/80 dark:text-cyan-400/80 mt-0.5">مهام وإيفادات</div>
        </div>

      </div>

      {/* بطاقات متابعة إرسال الشعب الـ 10 */}
      <div className="no-print">
        <h3 className="text-sm font-black text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
          <Building2 className="w-4 h-4 text-amber-500" />
          <span>حالة إرسال الموقف الصباحي لتشكيلات وشعب القسم (اليوم):</span>
        </h3>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {MORNING_STATUS_DIVISIONS.map((div) => {
            const st = statusesMap[div.id];
            const isSubmitted = !!st;

            return (
              <div 
                key={div.id}
                className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                  isSubmitted 
                    ? 'bg-white dark:bg-slate-800/90 border-emerald-500/30 shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-900/60 border-amber-500/25 opacity-90'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-black text-slate-800 dark:text-white truncate" title={div.name}>
                      {div.shortName}
                    </span>
                    {isSubmitted ? (
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 flex items-center gap-1 shrink-0">
                        <CheckCircle2 className="w-3 h-3" /> تم
                      </span>
                    ) : (
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-black bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-700 flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3" /> بانتظار
                      </span>
                    )}
                  </div>

                  {isSubmitted ? (
                    <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] font-bold">
                      <div className="p-1 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                        ح: {st.presentCount}
                      </div>
                      <div className="p-1 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
                        ج: {st.leaveCount + st.sickLeaveCount}
                      </div>
                      <div className="p-1 rounded bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300">
                        غ: {st.absenceCount}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400 font-semibold py-1">
                      لم ترسل الشعبة الموقف بعد
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-slate-400 truncate">
                    {st?.submittedBy ? `بواسطة: ${st.submittedBy}` : 'إدخال يدوي'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveModalDept({ id: div.id, name: div.name })}
                    className="text-xs font-bold px-2.5 py-1 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 transition-all flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>{isSubmitted ? 'تعديل' : 'إدخال'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* جدول التفصيل الشامل لكافة شعب القسم (شاشة وطباعة) */}
      <div className="bg-white dark:bg-slate-800/90 rounded-3xl border border-slate-200 dark:border-slate-700/80 p-6 shadow-sm">
        
        {/* ترويسة الطباعة الرسمية */}
        <div className="hidden print:block text-center border-b-2 border-slate-900 pb-4 mb-6">
          <div className="flex items-center justify-between text-xs font-bold mb-2">
            <div>
              <p>جمهورية العراق</p>
              <p>وزارة النفط</p>
              <p>شركة توزيع المنتجات النفطية</p>
            </div>
            <div className="text-center">
              <h2 className="text-base font-black">قسم التنسيق والمتابعة المركزي</h2>
              <p className="text-xs">شعبة الإدارة والحاسبة — وحدة البصمة المركزية</p>
            </div>
            <div className="text-left font-mono">
              <p>التاريخ: {selectedDate}</p>
              <p>الوقت: صباحاً</p>
            </div>
          </div>
          <h1 className="text-lg font-black text-slate-900 mt-2">
            الموقف الصباحي اليومي لكافة تشكيلات وشعب قسم التنسيق والمتابعة المركزي
          </h1>
        </div>

        <div className="flex items-center justify-between mb-4 no-print">
          <h3 className="text-base font-black text-slate-800 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-500" />
            <span>جدول الموقف الصباحي التفصيلي ({selectedDate})</span>
          </h3>
          <span className="text-xs font-semibold text-slate-400">
            محدث لحظياً ومربوط بقاعدة بيانات البصمة
          </span>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-100 dark:bg-slate-900/80 text-slate-800 dark:text-slate-200 font-black">
              <tr>
                <th className="p-3 w-10 text-center">ت</th>
                <th className="p-3">الشعبة / التشكيل</th>
                <th className="p-3 text-center">إجمالي الكادر</th>
                <th className="p-3 text-center bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">الحضور</th>
                <th className="p-3 text-center bg-amber-500/10 text-amber-700 dark:text-amber-300">الإجازات</th>
                <th className="p-3 text-center bg-purple-500/10 text-purple-700 dark:text-purple-300">المرضيات</th>
                <th className="p-3 text-center bg-lime-500/10 text-lime-700 dark:text-lime-300">الزمنيات</th>
                <th className="p-3 text-center bg-red-500/10 text-red-700 dark:text-red-300">الغيابات</th>
                <th className="p-3 text-center bg-cyan-500/10 text-cyan-700 dark:text-cyan-300">الإيفادات</th>
                <th className="p-3">أسماء وتفاصيل الخارجين عن الحضور</th>
                <th className="p-3 text-center no-print">حالة الموقف</th>
                <th className="p-3 text-center w-20 no-print">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700 font-bold text-slate-700 dark:text-slate-300">
              {MORNING_STATUS_DIVISIONS.map((div, idx) => {
                const st = statusesMap[div.id];
                const notPresent = (st?.records || []).filter(r => r.status !== 'حضور');

                return (
                  <tr key={div.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors">
                    <td className="p-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                    <td className="p-3 font-black text-slate-900 dark:text-white">
                      {div.name}
                    </td>
                    <td className="p-3 text-center font-black">
                      {st?.totalStaff || '—'}
                    </td>
                    <td className="p-3 text-center font-black text-emerald-600 dark:text-emerald-400">
                      {st?.presentCount ?? '—'}
                    </td>
                    <td className="p-3 text-center font-black text-amber-600 dark:text-amber-400">
                      {st?.leaveCount ?? '—'}
                    </td>
                    <td className="p-3 text-center font-black text-purple-600 dark:text-purple-400">
                      {st?.sickLeaveCount ?? '—'}
                    </td>
                    <td className="p-3 text-center font-black text-lime-600 dark:text-lime-400">
                      {st?.timeOffCount ?? '—'}
                    </td>
                    <td className="p-3 text-center font-black text-red-600 dark:text-red-400">
                      {st?.absenceCount ?? '—'}
                    </td>
                    <td className="p-3 text-center font-black text-cyan-600 dark:text-cyan-400">
                      {st?.missionsCount ?? '—'}
                    </td>
                    <td className="p-3 text-[11px] leading-relaxed">
                      {notPresent.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {notPresent.map((np, nIdx) => (
                            <span 
                              key={nIdx} 
                              className={`px-1.5 py-0.5 rounded border text-[10px] ${
                                np.status === 'غياب'
                                  ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border-red-200 dark:border-red-800'
                                  : np.status === 'مرضية'
                                  ? 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                                  : np.status === 'إيفاد'
                                  ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800'
                                  : np.status === 'زمنية'
                                  ? 'bg-lime-50 text-lime-700 dark:bg-lime-950/60 dark:text-lime-300 border-lime-200 dark:border-lime-800'
                                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                              }`}
                            >
                              {np.employeeName} ({np.status}{np.notes ? `: ${np.notes}` : ''})
                            </span>
                          ))}
                        </div>
                      ) : st ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold">كافة الكادر حاضرون ✓</span>
                      ) : (
                        <span className="text-slate-400 italic">بانتظار إرسال الشعبة</span>
                      )}
                    </td>
                    <td className="p-3 text-center no-print">
                      {st ? (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-black">
                          مرسل
                        </span>
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-black">
                          قيد الانتظار
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-center no-print">
                      <button
                        type="button"
                        onClick={() => setActiveModalDept({ id: div.id, name: div.name })}
                        className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                        title="فتح / تعديل الموقف"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-slate-100 dark:bg-slate-900/90 font-black text-slate-900 dark:text-white border-t-2 border-slate-300 dark:border-slate-700">
              <tr>
                <td colSpan={2} className="p-3 text-center">المجموع الكلي لقسم التنسيق والمتابعة المركزي</td>
                <td className="p-3 text-center">{totalStats.totalStaff}</td>
                <td className="p-3 text-center text-emerald-600 dark:text-emerald-400">{totalStats.present}</td>
                <td className="p-3 text-center text-amber-600 dark:text-amber-400">{totalStats.leave}</td>
                <td className="p-3 text-center text-purple-600 dark:text-purple-400">{totalStats.sick}</td>
                <td className="p-3 text-center text-lime-600 dark:text-lime-400">{totalStats.timeOff}</td>
                <td className="p-3 text-center text-red-600 dark:text-red-400">{totalStats.absence}</td>
                <td className="p-3 text-center text-cyan-600 dark:text-cyan-400">{totalStats.missions}</td>
                <td colSpan={3} className="p-3 text-xs text-slate-500 dark:text-slate-400">
                  نسبة الإنجاز: {Math.round((totalStats.submittedCount / MORNING_STATUS_DIVISIONS.length) * 100)}% من تشكيلات القسم
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* توقيعات الطباعة الرسمية */}
        <div className="hidden print:grid grid-cols-3 gap-6 text-center text-xs font-black pt-12 mt-8 border-t border-slate-400">
          <div>
            <p>منظم الموقف</p>
            <p className="mt-8 font-normal">مسؤول وحدة البصمة</p>
          </div>
          <div>
            <p>تدقيق</p>
            <p className="mt-8 font-normal">مسؤول شعبة الإدارة والحاسبة</p>
          </div>
          <div>
            <p>يعتمد</p>
            <p className="mt-8 font-normal">مدير قسم التنسيق والمتابعة المركزي</p>
          </div>
        </div>

      </div>

      {/* النافذة المنبثقة لإدخال أو تعديل موقف شعبة محددة */}
      {activeModalDept && (
        <MorningStatusModal
          isOpen={true}
          onClose={() => setActiveModalDept(null)}
          departmentId={activeModalDept.id}
          departmentName={activeModalDept.name}
          canEdit={true}
        />
      )}

    </div>
  );
}
