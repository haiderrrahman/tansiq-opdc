"use client";

import React, { Suspense, useEffect, useMemo, useState, useRef } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import { db } from '@/lib/firebase';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Archive, Briefcase,  BarChart3, ClipboardCheck, Download, Home, Plus, Trash2, TrendingUp, Users, UserPlus, FolderOpen, Award, FileBadge, GraduationCap, X, CheckCircle, UploadCloud, Send, Mail, PenTool, ClipboardList, BookOpen, Network, Table2, Upload, FileDown  } from 'lucide-react';
import Link from 'next/link';
import BranchMailSystem from '@/components/BranchMailSystem';
import BroadcastsComponent from '@/components/BroadcastsComponent';
import CentralEmployeeRecordManager from '@/components/CentralEmployeeRecordManager';
import ArchivesTab from '@/app/departments/logistics/components/ArchivesTab';
import OrgChart from '@/components/OrgChart';
import StaffTable from '@/components/StaffTable';
import DivisionHeadsEvaluationTab from '@/components/DivisionHeadsEvaluationTab';
import DivisionStaffForwardedMailTab from '@/components/DivisionStaffForwardedMailTab';
import DivisionStaffEvaluationTab from '@/components/DivisionStaffEvaluationTab';
import CommitteesTab from '@/app/departments/logistics/components/CommitteesTab';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { exportReportXlsx, exportBlankExcelTemplate, parseExcelFileForFields, type XlsxField } from '@/lib/xlsxReports';

const fmt = (d: any) => { if (!d) return '-'; const x = d.toDate ? d.toDate() : new Date(d); return isNaN(x.getTime()) ? '-' : x.toLocaleString('ar-IQ'); };
const num = (v: any) => { const n = Number(String(v || '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const scoreLevel = (score: number) => score >= 90 ? 'ممتاز' : score >= 80 ? 'جيد جداً' : score >= 70 ? 'جيد' : score >= 60 ? 'متوسط' : 'يحتاج متابعة';
const csvEscape = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;

const SPSS_FIELDS: XlsxField[] = [
  { name: 'fileName', label: 'اسم ملف SPSS', aliases: ['الملف', 'اسم الملف'] },
  { name: 'variableName', label: 'اسم المتغير (Code)', aliases: ['المتغير', 'كود المتغير'] },
  { name: 'variableLabel', label: 'وصف المتغير (Label)', aliases: ['الوصف', 'وصف المتغير'] },
  { name: 'department', label: 'الشعبة / الوحدة', aliases: ['الشعبة', 'الوحدة', 'القسم'] },
  { name: 'month', label: 'الشهر', aliases: ['الشهر'] },
  { name: 'sampleSize', label: 'حجم العينة N', type: 'number', total: true, aliases: ['العينة', 'حجم العينة'] },
  { name: 'mean', label: 'المتوسط الحسابي Mean', type: 'number', aliases: ['المتوسط', 'Mean'] },
  { name: 'stdDev', label: 'الانحراف المعياري Std. Dev', type: 'number', aliases: ['الانحراف', 'StdDev'] },
  { name: 'score', label: 'الدرجة المئوية 0-100', type: 'number', aliases: ['الدرجة', 'النسبة'] },
  { name: 'notes', label: 'ملاحظات وتفسير إحصائي', aliases: ['الملاحظات', 'ملاحظات'] },
];

const QUALITY_FIELDS: XlsxField[] = [
  { name: 'indicator', label: 'اسم المؤشر', aliases: ['المؤشر', 'اسم المؤشر'] },
  { name: 'department', label: 'الشعبة المعنية', aliases: ['الشعبة', 'القسم', 'الجهة'] },
  { name: 'month', label: 'الشهر / الربع', aliases: ['الشهر', 'الفترة'] },
  { name: 'target', label: 'المستهدف Target', type: 'number', aliases: ['المستهدف', 'Target'] },
  { name: 'achieved', label: 'المتحقق Achieved', type: 'number', aliases: ['المتحقق', 'المتحقق الفعلي'] },
  { name: 'weight', label: 'وزن المؤشر %', type: 'number', total: true, aliases: ['الوزن', 'وزن المؤشر'] },
  { name: 'score', label: 'درجة التقييم 0-100', type: 'number', aliases: ['الدرجة', 'التقييم'] },
  { name: 'qualityNotes', label: 'ملاحظات الجودة والتحسين', aliases: ['الملاحظات', 'ملاحظات'] },
];

function PerformanceContent() {
  const { user, loading, profile } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';
  const [theme, setTheme] = useState('dark');
  const [spssRows, setSpssRows] = useState<any[]>([]);
  const [qualityRows, setQualityRows] = useState<any[]>([]);
  const spssFileRef = useRef<HTMLInputElement>(null);
  const qualityFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { const t = localStorage.getItem('opdc_theme') || 'dark'; setTheme(t); const h = () => setTheme(localStorage.getItem('opdc_theme') || 'dark'); window.addEventListener('themeChange', h); return () => window.removeEventListener('themeChange', h); }, []);
  useEffect(() => { if (!loading && !user) router.push('/auth/login'); }, [user, loading, router]);
  useEffect(() => {
    if (!user) return;
    const u1 = onSnapshot(query(collection(db, 'performance_spss_files'), orderBy('timestamp', 'desc')), s => setSpssRows(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setSpssRows([]));
    const u2 = onSnapshot(query(collection(db, 'performance_quality_evaluations'), orderBy('timestamp', 'desc')), s => setQualityRows(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setQualityRows([]));
    return () => { u1(); u2(); };
  }, [user]);

  const isLeadership = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'].includes(profile?.role);
  const isAdmin = profile?.role === 'admin';
  const canEdit = isLeadership || profile?.permissions?.performance_spss === 'edit';
  const canViewTab = (key: string) => {
    if (isLeadership) return true;
    const p = profile?.permissions?.[key];
    return p === 'view' || p === 'edit';
  };

  const tabPermMap: Record<string, string> = {
    org_chart: 'performance_org_chart',
    staff_directory: 'performance_staff_directory',
    division_heads_evaluations: 'performance_division_heads_evaluations',
    spss: 'performance_spss_file',
    quality: 'performance_quality',
    committees: 'performance_committees',
    courses: 'performance_courses',
    bonuses_title: 'performance_bonuses',
    stationery: 'performance_stationery',
    instructions_circulars: 'performance_instructions_circulars',
    forms: 'performance_forms',
  };

  let unauthorizedTab = false;
  if (activeTab !== 'home' && !['staff_mail', 'staff_evaluations', 'archive'].includes(activeTab)) {
    if (tabPermMap[activeTab] && !canViewTab(tabPermMap[activeTab])) {
      unauthorizedTab = true;
    }
  }
  if (activeTab === 'archive' && !canViewTab('performance_archive') && !canViewTab('performance_incoming_mail') && !canViewTab('performance_outgoing_mail')) {
    unauthorizedTab = true;
  }

  const hasAnyUnit = canViewTab('performance_org_chart') || canViewTab('performance_staff_directory') || canViewTab('performance_spss_file') || canViewTab('performance_quality') || canViewTab('performance_committees') || canViewTab('performance_courses') || canViewTab('performance_bonuses') || canViewTab('performance_division_heads_evaluations');

  const avgQuality = useMemo(() => qualityRows.length ? Math.round(qualityRows.reduce((a, r) => a + num(r.score), 0) / qualityRows.length) : 0, [qualityRows]);
  if (loading || !user) return null;

  const handleDownloadBlankTemplate = async (type: 'spss' | 'quality') => {
    try {
      if (type === 'spss') {
        await exportBlankExcelTemplate({
          fileName: 'نموذج_إكسل_فارغ_SPSS',
          title: 'شركة توزيع المنتجات النفطية / وحدة تقييم الأداء / ملف متغيرات SPSS',
          fields: SPSS_FIELDS,
        });
      } else {
        await exportBlankExcelTemplate({
          fileName: 'نموذج_إكسل_فارغ_تقييم_الأداء_والجودة',
          title: 'شركة توزيع المنتجات النفطية / وحدة تقييم الأداء / مؤشرات تقييم الأداء والجودة',
          fields: QUALITY_FIELDS,
        });
      }
    } catch (e) {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تنزيل النموذج الفارغ', 'error');
    }
  };

  const handleImportExcel = async (file: File, type: 'spss' | 'quality') => {
    try {
      if (type === 'spss') {
        const items = await parseExcelFileForFields(file, SPSS_FIELDS);
        if (!items.length) return globalShowAlert('لم يتم العثور على سجلات مطابقة في الملف', 'error');
        for (const item of items) {
          await addDoc(collection(db, 'performance_spss_files'), {
            fileName: item.fileName || 'SPSS_Import',
            variableName: item.variableName || '',
            variableLabel: item.variableLabel || '',
            department: item.department || '',
            month: item.month || new Date().toISOString().slice(0, 7),
            sampleSize: num(item.sampleSize),
            mean: num(item.mean),
            stdDev: num(item.stdDev),
            score: num(item.score),
            notes: item.notes || '',
            createdBy: user?.uid,
            userName: profile?.name || user?.email || 'مستخدم',
            timestamp: serverTimestamp(),
          });
        }
        globalShowAlert(`تم استيراد ${items.length} متغير SPSS بنجاح`, 'success');
      } else {
        const items = await parseExcelFileForFields(file, QUALITY_FIELDS);
        if (!items.length) return globalShowAlert('لم يتم العثور على سجلات مطابقة في الملف', 'error');
        for (const item of items) {
          await addDoc(collection(db, 'performance_quality_evaluations'), {
            indicator: item.indicator || '',
            department: item.department || '',
            month: item.month || new Date().toISOString().slice(0, 7),
            target: num(item.target),
            achieved: num(item.achieved),
            weight: num(item.weight),
            score: num(item.score),
            qualityNotes: item.qualityNotes || '',
            createdBy: user?.uid,
            userName: profile?.name || user?.email || 'مستخدم',
            timestamp: serverTimestamp(),
          });
        }
        globalShowAlert(`تم استيراد ${items.length} مؤشر جودة بنجاح`, 'success');
      }
    } catch (e) {
      console.error(e);
      globalShowAlert('تعذر استيراد البيانات من ملف Excel', 'error');
    }
  };

  const handleExportExcel = async (type: 'spss' | 'quality') => {
    try {
      if (type === 'spss') {
        await exportReportXlsx({
          fileName: 'بيانات_SPSS',
          title: 'شركة توزيع المنتجات النفطية / وحدة تقييم الأداء / ملف متغيرات SPSS',
          fields: SPSS_FIELDS,
          rows: spssRows,
        });
      } else {
        await exportReportXlsx({
          fileName: 'تقييم_الأداء_والجودة',
          title: 'شركة توزيع المنتجات النفطية / وحدة تقييم الأداء / مؤشرات تقييم الأداء والجودة',
          fields: QUALITY_FIELDS,
          rows: qualityRows,
        });
      }
    } catch (e) {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تصدير البيانات إلى إكسل', 'error');
    }
  };

  const addSpss = async (e: any) => {
    e.preventDefault();
    const f = e.currentTarget;
    await addDoc(collection(db, 'performance_spss_files'), {
      fileName: f.fileName.value, variableName: f.variableName.value, variableLabel: f.variableLabel.value,
      department: f.department.value, month: f.month.value, sampleSize: num(f.sampleSize.value), mean: num(f.mean.value), stdDev: num(f.stdDev.value), score: num(f.score.value), notes: f.notes.value,
      createdBy: user.uid, userName: profile?.name || user.email || 'مستخدم', timestamp: serverTimestamp()
    });
    f.reset();
  };

  const addQuality = async (e: any) => {
    e.preventDefault();
    const f = e.currentTarget;
    await addDoc(collection(db, 'performance_quality_evaluations'), {
      indicator: f.indicator.value, department: f.department.value, month: f.month.value,
      target: num(f.target.value), achieved: num(f.achieved.value), weight: num(f.weight.value), score: num(f.score.value), qualityNotes: f.qualityNotes.value,
      createdBy: user.uid, userName: profile?.name || user.email || 'مستخدم', timestamp: serverTimestamp()
    });
    f.reset();
  };

  const exportSpssCsv = () => {
    const headers = ['fileName','variableName','variableLabel','department','month','sampleSize','mean','stdDev','score','level','notes'];
    const lines = [headers.join(',')].concat(spssRows.map(r => [r.fileName,r.variableName,r.variableLabel,r.department,r.month,r.sampleSize,r.mean,r.stdDev,r.score,scoreLevel(num(r.score)),r.notes].map(csvEscape).join(',')));
    const blob = new Blob([`\ufeff${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'performance-spss-data.csv'; a.click(); URL.revokeObjectURL(url);
  };

  const card = `rounded-[2rem] border shadow-xl bg-white/90 border-slate-200 text-slate-900 dark:bg-slate-800/60 dark:border-slate-600/60 dark:text-white`;
  const input = `w-full rounded-xl px-3 py-2 text-sm font-bold border outline-none bg-slate-50 border-slate-200 text-slate-900 dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-white`;

  return <DashboardLayout>
    <div className="max-w-screen-2xl mx-auto space-y-6 pb-20">
      <div className="flex items-center gap-4 relative z-10"><div className="h-14 w-14 rounded-2xl bg-yellow-500/20 border border-yellow-500/50 flex items-center justify-center"><TrendingUp className="w-7 h-7 text-yellow-400" /></div><div><h2 className="text-3xl font-black text-slate-800 dark:text-white drop-shadow-md">وحدة تقييم الأداء</h2><p className="text-sm font-bold text-slate-500 dark:text-slate-400 mt-1">ملفات SPSS وتقييم الأداء والجودة</p></div></div>
      <div className={`${card} p-6 sm:p-8 relative z-10 min-h-[60vh]`}>
        {unauthorizedTab && (
          <div className="rounded-3xl p-8 text-center font-black border bg-rose-500/10 border-rose-500/30 text-rose-200">
            ليست لديك صلاحية لفتح هذه الواجهة.
          </div>
        )}

        {!unauthorizedTab && activeTab === 'home' && (
          <div className="space-y-6">
            {hasAnyUnit && (
              <>
                <h3 className="text-xl font-black mb-4 border-b pb-2 text-slate-800 dark:text-white border-slate-200 dark:border-slate-700">وحدات الشعبة</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {canViewTab('performance_org_chart') && <HomeCard href="/departments/performance?tab=org_chart" icon={<Network className="w-10 h-10 text-violet-400"/>} title="هيكلية القسم" desc="مخطط هيكلية قسم التنسيق والمتابعة المركزي والشعب والوحدات." />}
                  {canViewTab('performance_staff_directory') && <HomeCard href="/departments/performance?tab=staff_directory" icon={<Table2 className="w-10 h-10 text-orange-400"/>} title="جدول ملاك ومنتسبي القسم" desc="جدول بأسماء جميع منتسبي قسم التنسيق والمتابعة المركزي وعناوينهم." />}
                  {canViewTab('performance_spss_file') && <HomeCard href="/departments/performance?tab=spss" icon={<BarChart3 className="w-10 h-10 text-cyan-400"/>} title="ملف SPSS" desc="إدخال متغيرات ونتائج إحصائية قابلة للتصدير CSV واستيرادها في SPSS." />}
                  {canViewTab('performance_quality') && <HomeCard href="/departments/performance?tab=quality" icon={<ClipboardCheck className="w-10 h-10 text-emerald-400"/>} title="تقييم الأداء والجودة" desc="مؤشرات، أهداف، تحقق، وزن، درجة وتقييم نوعي." />}
                  {canViewTab('performance_committees') && <HomeCard href="/departments/performance?tab=committees" icon={<Users className="w-10 h-10 text-teal-400"/>} title="الموقف الشهري للجان" desc="متابعة وتحديث مواقف اللجان وتقاريرها الدورية." />}
                  {canViewTab('performance_courses') && <HomeCard href="/departments/performance?tab=courses" icon={<GraduationCap className="w-10 h-10 text-indigo-400"/>} title="الدورات" desc="إدارة دورات الموظفين وإضافتها." />}
                  {canViewTab('performance_bonuses') && <HomeCard href="/departments/performance?tab=bonuses_title" icon={<TrendingUp className="w-10 h-10 text-pink-400"/>} title="العلاوات وتغيير عنوان" desc="متابعة وإضافة علاوات وتغيير العناوين الوظيفية." />}
                  {canViewTab('performance_division_heads_evaluations') && <HomeCard href="/departments/performance?tab=division_heads_evaluations" icon={<Award className="w-10 h-10 text-amber-400"/>} title="تقييم مسؤولي الشعب والوكلاء" desc="استعراض وإدارة تقييمات الأداء للقيادات الإدارية في القسم." />}
                  {canViewTab('performance_quality') && (
                    <div className="p-5 rounded-2xl bg-white/50 dark:bg-[#0a0f1c]/50 border border-slate-200/50 dark:border-slate-700/50"><p className="text-slate-500 dark:text-slate-400 font-bold text-sm">معدل الجودة العام</p><p className="text-5xl font-black text-yellow-500 dark:text-yellow-400 mt-4">{avgQuality}%</p><p className="mt-2 text-sm font-bold text-slate-600 dark:text-slate-300">{scoreLevel(avgQuality)}</p></div>
                  )}
                </div>
              </>
            )}

            <h3 className="text-xl font-black mb-4 border-b pb-2 mt-8 text-slate-800 dark:text-white border-slate-200 dark:border-slate-700">إدارة وأعمال الوحدة</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {(canViewTab('performance_archive') || canViewTab('performance_incoming_mail') || canViewTab('performance_outgoing_mail')) && <HomeCard href="/departments/performance?tab=archive" icon={<Archive className="w-10 h-10 text-emerald-400"/>} title="البريد الوارد والصادر" desc="إدارة البريد المحول والأرشفة المحلية" />}
              <HomeCard href="/departments/performance?tab=staff_mail" icon={<Mail className="w-10 h-10 text-amber-400"/>} title="بريد كوادر الوحدة المحال" desc="متابعة لحظية لقراءة وإنجاز كتب أفراد الوحدة" />
              <HomeCard href="/departments/performance?tab=staff_evaluations" icon={<Award className="w-10 h-10 text-yellow-400"/>} title="تقييم كوادر الوحدة" desc="استمارة تقييم الحافز وتقييم الأداء والعمل الدوري" />
              {canViewTab('performance_stationery') && <HomeCard href="/departments/performance?tab=stationery" icon={<PenTool className="w-10 h-10 text-purple-400"/>} title="احتياجات الوحدة" desc="قرطاسية وأثاث وحاسبات وتجهيزات" />}
            </div>
          </div>
        )}
        {!unauthorizedTab && activeTab === 'org_chart' && canViewTab('performance_org_chart') && (
          <div className="space-y-6">
            <div className="flex items-center gap-3 mb-6">
              <Network className="w-8 h-8 text-violet-600 dark:text-violet-400" />
              <h2 className="text-2xl font-black text-slate-800 dark:text-white">
                مخطط هيكلية قسم التنسيق والمتابعة المركزي
              </h2>
            </div>
            <OrgChart canEdit={canEdit} />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'staff_directory' && canViewTab('performance_staff_directory') && (
          <div className="space-y-6">
            <div className="flex items-center gap-3 mb-6">
              <Table2 className="w-8 h-8 text-orange-600 dark:text-orange-400" />
              <h2 className="text-2xl font-black text-slate-800 dark:text-white">
                جدول ملاك ومنتسبي وعقود القسم
              </h2>
            </div>
            <StaffTable canEdit={canEdit} canDelete={isAdmin} />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'division_heads_evaluations' && canViewTab('performance_division_heads_evaluations') && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
            </div>
            <DivisionHeadsEvaluationTab />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'archive' && (canViewTab('performance_archive') || canViewTab('performance_incoming_mail') || canViewTab('performance_outgoing_mail')) && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
            </div>
            <BranchMailSystem departmentName="وحدة تقييم الأداء" mode="incoming" />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'spss' && canViewTab('performance_spss_file') && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <input
              type="file"
              ref={spssFileRef}
              accept=".xlsx, .xls, .csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleImportExcel(file, 'spss');
                e.target.value = '';
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadBlankTemplate('spss')}
                  className="px-4 py-2 bg-slate-700/60 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl font-bold text-sm flex items-center gap-2 border border-slate-600 transition-colors shadow-sm"
                >
                  <FileDown className="w-4 h-4 text-cyan-400" />
                  تنزيل نموذج إكسل فارغ
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => spssFileRef.current?.click()}
                    className="px-4 py-2 bg-emerald-600/90 hover:bg-emerald-600 text-white rounded-xl font-bold text-sm flex items-center gap-2 border border-emerald-500/40 transition-colors shadow-sm"
                  >
                    <Upload className="w-4 h-4" />
                    استيراد إكسل مملوء بالمعلومات
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleExportExcel('spss')}
                  className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-bold text-sm flex items-center gap-2 shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  تصدير بيانات SPSS (إكسل)
                </button>
                <button onClick={exportSpssCsv} className="px-3 py-2 bg-slate-800/80 hover:bg-slate-700 text-slate-300 rounded-xl font-bold text-xs flex items-center gap-1.5 border border-slate-700"><Download className="w-3.5 h-3.5"/> CSV</button>
              </div>
            </div>
            {canEdit && (
              <form onSubmit={addSpss} className="p-6 rounded-2xl bg-white/60 dark:bg-[#0a0f1c]/60 border border-cyan-500/30 space-y-4">
                <h4 className="font-black text-cyan-500 text-lg">إدخال متغير إحصائي لـ SPSS</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input name="fileName" required placeholder="اسم ملف SPSS" className={input} />
                  <input name="variableName" required placeholder="اسم المتغير (Code)" className={input} />
                  <input name="variableLabel" required placeholder="وصف المتغير (Label)" className={input} />
                  <input name="department" required placeholder="الشعبة / الوحدة" className={input} />
                  <input name="month" required placeholder="الشهر" className={input} />
                  <input name="sampleSize" type="number" required placeholder="حجم العينة N" className={input} />
                  <input name="mean" type="number" step="0.01" required placeholder="المتوسط الحسابي Mean" className={input} />
                  <input name="stdDev" type="number" step="0.01" required placeholder="الانحراف المعياري Std. Dev" className={input} />
                  <input name="score" type="number" required placeholder="الدرجة المئوية 0-100" className={input} />
                </div>
                <input name="notes" placeholder="ملاحظات وتفسير إحصائي" className={input} />
                <div className="flex justify-end"><button type="submit" className="px-6 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-black rounded-xl">حفظ المتغير</button></div>
              </form>
            )}
            <DataTable rows={spssRows} columns={[['fileName','الملف'],['variableName','المتغير'],['variableLabel','الوصف'],['department','الشعبة'],['sampleSize','العينة'],['mean','المتوسط'],['score','الدرجة']]} collectionName="performance_spss_files" canEdit={canEdit} />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'quality' && canViewTab('performance_quality') && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <input
              type="file"
              ref={qualityFileRef}
              accept=".xlsx, .xls, .csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleImportExcel(file, 'quality');
                e.target.value = '';
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadBlankTemplate('quality')}
                  className="px-4 py-2 bg-slate-700/60 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl font-bold text-sm flex items-center gap-2 border border-slate-600 transition-colors shadow-sm"
                >
                  <FileDown className="w-4 h-4 text-emerald-400" />
                  تنزيل نموذج إكسل فارغ
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => qualityFileRef.current?.click()}
                    className="px-4 py-2 bg-emerald-600/90 hover:bg-emerald-600 text-white rounded-xl font-bold text-sm flex items-center gap-2 border border-emerald-500/40 transition-colors shadow-sm"
                  >
                    <Upload className="w-4 h-4" />
                    استيراد إكسل مملوء بالمعلومات
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleExportExcel('quality')}
                  className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-bold text-sm flex items-center gap-2 shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  تصدير تقييم الأداء (إكسل)
                </button>
              </div>
            </div>
            {canEdit && (
              <form onSubmit={addQuality} className="p-6 rounded-2xl bg-white/60 dark:bg-[#0a0f1c]/60 border border-emerald-500/30 space-y-4">
                <h4 className="font-black text-emerald-500 text-lg">إدخال مؤشر أداء وجودة</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input name="indicator" required placeholder="اسم المؤشر" className={input} />
                  <input name="department" required placeholder="الشعبة المعنية" className={input} />
                  <input name="month" required placeholder="الشهر / الربع" className={input} />
                  <input name="target" type="number" required placeholder="المستهدف Target" className={input} />
                  <input name="achieved" type="number" required placeholder="المتحقق Achieved" className={input} />
                  <input name="weight" type="number" required placeholder="وزن المؤشر %" className={input} />
                  <input name="score" type="number" required placeholder="درجة التقييم 0-100" className={input} />
                </div>
                <input name="qualityNotes" placeholder="ملاحظات الجودة والتحسين" className={input} />
                <div className="flex justify-end"><button type="submit" className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl">حفظ المؤشر</button></div>
              </form>
            )}
            <DataTable rows={qualityRows} columns={[['indicator','المؤشر'],['department','الشعبة'],['month','الشهر'],['target','المستهدف'],['achieved','المتحقق'],['weight','الوزن %'],['score','الدرجة']]} collectionName="performance_quality_evaluations" canEdit={canEdit} />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'committees' && canViewTab('performance_committees') && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
            </div>
            <CommitteesTab dbUser={profile || user} user={user} />
          </div>
        )}

        {!unauthorizedTab && ['courses', 'bonuses_title'].includes(activeTab) && canViewTab(tabPermMap[activeTab]) && (
            <div className="space-y-6 animate-in fade-in duration-300">
                <CentralEmployeeRecordManager activeTab={activeTab} onBack={() => router.push('/departments/performance?tab=home')} />
            </div>
        )}

        {!unauthorizedTab && activeTab === 'staff_mail' && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
            </div>
            <DivisionStaffForwardedMailTab departmentName="وحدة تقييم الأداء" />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'staff_evaluations' && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
            </div>
            <DivisionStaffEvaluationTab departmentName="وحدة تقييم الأداء" />
          </div>
        )}

        {!unauthorizedTab && activeTab === 'stationery' && canViewTab('performance_stationery') && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 mb-4">
              <button onClick={() => router.push('/departments/performance?tab=home')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة لوحدة تقييم الأداء</button>
            </div>
            <BroadcastsComponent departmentName="وحدة تقييم الأداء" activeTab={activeTab} isAdmin={false} />
          </div>
        )}
      </div>
    </div>
  </DashboardLayout>;
}

function HomeCard({ href, icon, title, desc }: any) { return <Link href={href} className="group p-5 rounded-2xl bg-white/50 dark:bg-[#0a0f1c]/50 border border-slate-200/50 dark:border-slate-700/50 shadow-lg hover:-translate-y-1 transition-all"><div className="mb-4 group-hover:scale-110 transition-transform">{icon}</div><h3 className="text-sm sm:text-lg font-black mb-2">{title}</h3><p className="text-xs text-slate-500 font-bold leading-relaxed">{desc}</p></Link>; }
function DataTable({ rows, columns, collectionName, canEdit }: any) { return <div className="overflow-x-auto rounded-2xl border border-slate-200/50 dark:border-slate-700/50 bg-white/50 dark:bg-[#0a0f1c]/50"><table className="w-full text-sm text-right"><thead className="bg-slate-50/80 dark:bg-slate-800/80 text-cyan-700 dark:text-cyan-300"><tr>{columns.map((c:any)=><th key={c[0]} className="p-3 font-black whitespace-nowrap">{c[1]}</th>)}<th className="p-3 font-black">التقييم</th><th className="p-3 font-black">التاريخ</th>{canEdit && <th className="p-3 font-black">حذف</th>}</tr></thead><tbody>{rows.length===0?<tr><td colSpan={columns.length+3} className="p-8 text-center text-slate-500 font-bold">لا توجد بيانات.</td></tr>:rows.map((r:any)=><tr key={r.id} className="border-t border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-50/30 dark:bg-slate-800/30">{columns.map((c:any)=><td key={c[0]} className="p-3 font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">{r[c[0]] ?? '-'}</td>)}<td className="p-3 font-black text-yellow-500 dark:text-yellow-400">{scoreLevel(num(r.score))}</td><td className="p-3 text-slate-500 dark:text-slate-400 font-bold whitespace-nowrap">{fmt(r.timestamp)}</td>{canEdit && <td className="p-3"><button onClick={()=>{ globalShowConfirm('حذف السجل؟', async () => { deleteDoc(doc(db, collectionName, r.id)); }) }} className="p-2 rounded-lg bg-rose-500/20 text-rose-600 dark:text-rose-400"><Trash2 className="w-4 h-4"/></button></td>}</tr>)}</tbody></table></div>; }

export default function PerformancePage() { return <Suspense fallback={<div className="h-screen bg-slate-50 dark:bg-[#0f172a]"/>}><PerformanceContent /></Suspense>; }