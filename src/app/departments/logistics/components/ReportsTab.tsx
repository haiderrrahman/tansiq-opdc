
// EXACT_NAZAHA_QUOTAS_MAP_UNIFIED: الحصص المعيارية المعتمدة
const EXACT_NAZAHA_QUOTAS_UNIFIED: Record<string, number> = {
  'اولى نزاهة': 5,
  'أولى نزاهة': 5,
  'ثانية نزاهة': 10,
  'ثالثة نزاهة': 4,
  'رابعة نزاهة': 7,
  'خامسة نزاهة': 9,
  'سادسة نزاهة': 12,
  'perm_nazaha_1': 5,
  'perm_nazaha_2': 10,
  'perm_nazaha_3': 4,
  'perm_nazaha_4': 7,
  'perm_nazaha_5': 9,
  'perm_nazaha_6': 12
};

function getExactNazahaPillCount(sheetName: string, actualCount: number): number {
  if (!sheetName) return actualCount;
  for (const [key, quota] of Object.entries(EXACT_NAZAHA_QUOTAS_UNIFIED)) {
    if (sheetName.includes(key)) return quota;
  }
  return actualCount;
}

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { logActivityEvent } from '@/lib/activityLog';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, addDoc, updateDoc, serverTimestamp, deleteDoc, doc, query, orderBy, getDocs, where, writeBatch } from 'firebase/firestore';
import { FileText, Plus, Trash2, Edit, X, Printer, Paperclip, Download, Upload, FileDown, ArrowRight, CheckCircle2, Clock, AlertTriangle, Search, Filter } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import Link from 'next/link';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { exportReportXlsx, exportBlankExcelTemplate, parseExcelFileForFields, type XlsxField } from '@/lib/xlsxReports';
import { isCoordinationDepartment, getUserExternalEntity } from '@/lib/departments';
import TableControlToolbar from '@/components/TableControlToolbar';

const ALL_COMPANY_ENTITIES = [
  // الفروع التوزيعية
  'فرع البصرة', 'فرع نينوى', 'فرع كركوك', 'فرع ميسان', 'فرع ذي قار', 'فرع واسط', 'فرع بابل', 'فرع كربلاء المقدسة', 'فرع النجف الأشرف', 'فرع الديوانية', 'فرع المثنى', 'فرع الأنبار', 'فرع صلاح الدين', 'فرع ديالى', 'هيأة توزيع بغداد', 'فرع الرصافة', 'فرع الكرخ',
  // الهيآت بمقر الشركة
  'هيأة المواد والمستودعات', 'هيأة التجهيز والنقل', 'هيأة الدراسات والتخطيط والمتابعة', 'هيأة الشؤون المالية', 'هيأة الشؤون القانونية', 'هيأة إدارة وتنمية الموارد البشرية', 'هيأة التفتيش', 'الهيأة الهندسية', 'هيأة تقنية المعلومات والحاسبة', 'هيأة المشاريع',
  // الأقسام المركزية بمقر الشركة
  'قسم العلاقات والإعلام المركزي', 'قسم البيئة المركزي', 'قسم الخدمات المركزية', 'قسم البحوث المركزي', 'قسم المطابقة المركزي', 'قسم الفحص الهندسي المركزي', 'قسم التدقيق والرقابة الداخلية', 'قسم السلامة والإطفاء المركزي', 'قسم العمليات وتنسيق التجهيز', 'قسم شؤون المواطنين',
  // مقر الشركة والإدارة العليا
  'مقر الشركة', 'مكتب السيد المدير العام', 'مكتب السيد معاون المدير العام الأول', 'مكتب السيد معاون المدير العام الثاني', 'أمانة سر مجلس الإدارة',
  // مكاتب وزارة النفط
  'وزارة النفط - مكتب السيد الوزير', 'وزارة النفط - مكتب السيد وكيل الوزارة لشؤون التوزيع', 'وزارة النفط - الدائرة الفنية', 'وزارة النفط - الدائرة الإدارية والمالية', 'وزارة النفط - الدائرة القانونية', 'وزارة النفط - دائرة الدراسات والتخطيط والمتابعة'
];

const REPORTS_FIELDS: XlsxField[] = [
  { name: 'department', label: 'الجهة / القسم', aliases: ['القسم', 'الجهة', 'الدائرة'] },
  { name: 'bookNumberDate', label: 'رقم وتاريخ الكتاب', aliases: ['رقم وتاريخ', 'الكتاب', 'العدد والتاريخ'] },
  { name: 'subject', label: 'الموضوع', aliases: ['موضوع الكتاب', 'الموضوع'] },
  { name: 'source', label: 'الجهة الوارد منها', aliases: ['الوارد منها', 'جهة الورود', 'المصدر'] },
  { name: 'concernedParty', label: 'المعنية بالإجراء', aliases: ['الجهة المعنية', 'المعنية'] },
  { name: 'executionStatus', label: 'حالة الإنجاز', aliases: ['الحالة', 'موقف الإنجاز'] },
  { name: 'nonExecutionReason', label: 'توضيح / سبب عدم الإنجاز', aliases: ['السبب', 'توضيح', 'الملاحظات'] },
];

const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);
const safeStringIncludes = (source: any, query: any) => { 
  if (source == null) return false; 
  if (query == null || query === '') return true; 
  return String(source).toLowerCase().includes(String(query).toLowerCase()); 
};

const getThisMonthSafe = () => { 
  try { 
    return new Date().toISOString().slice(0, 7); 
  } catch(e) { 
    return '2026-01'; 
  } 
};

export default function ReportsTab({ dbUser, DEPARTMENTS, type }: any) {
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const [tableZoom, setTableZoom] = useState(1.0);
  const [officialReports, setOfficialReports] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [reportMonthFilter, setReportMonthFilter] = useState(getThisMonthSafe());
  const [statusFilter, setStatusFilter] = useState('all');
  const [showReportForm, setShowReportForm] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [previewFile, setPreviewFile] = useState<string | null>(null);

  const [repSourceInput, setRepSourceInput] = useState('');
  const [repSubjInput, setRepSubjInput] = useState('');

  const isMinister = type === 'minister';
  const titleText = isMinister ? 'السيد الوزير' : 'السيد الوكيل';
  const subtitleText = isMinister 
    ? 'المواقف والبريد المرفوع إلى مكتب معالي السيد وزير النفط' 
    : 'المواقف والبريد المرفوع إلى مكتب السيد وكيل الوزارة لشؤون التوزيع';

  const themeConfig = useMemo(() => isMinister ? {
    accentColor: 'blue',
    iconColor: 'text-blue-500',
    titleColor: 'text-blue-600 dark:text-blue-400',
    badgeClass: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30',
    btnPrimary: 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-500/20',
    cardBorder: 'border-blue-500/30',
    headerBg: 'from-blue-600/10 via-slate-800/20 to-indigo-600/10',
  } : {
    accentColor: 'fuchsia',
    iconColor: 'text-fuchsia-500',
    titleColor: 'text-fuchsia-600 dark:text-fuchsia-400',
    badgeClass: 'bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-400 border-fuchsia-500/30',
    btnPrimary: 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white shadow-fuchsia-500/20',
    cardBorder: 'border-fuchsia-500/30',
    headerBg: 'from-fuchsia-600/10 via-slate-800/20 to-purple-600/10',
  }, [isMinister]);

  const isAdmin = dbUser?.role === 'admin';
  const canEdit = isAdmin || dbUser?.permissions?.[type] === 'edit' || dbUser?.reportAccessLevel === 'edit' || (dbUser?.permissions?.logistics_follow_up === 'edit');
  const isAllScopes = isAdmin || safeArray(dbUser?.allowedScope).includes('all');

  // استخراج مكان العمل والقسم بأمان تام دون افتراض نوع البيانات (سلسلة نصية أو مصفوفة)
  const rawWorkplace = Array.isArray(dbUser?.workplace)
    ? (dbUser.workplace[0] || '')
    : (typeof dbUser?.workplace === 'string'
        ? dbUser.workplace
        : (Array.isArray(dbUser?.department) ? (dbUser.department[0] || '') : (typeof dbUser?.department === 'string' ? dbUser.department : '')));
  const userWorkplace = String(rawWorkplace || '').trim();

  const isExternal = Boolean(dbUser?.isExternalEntity) || (dbUser?.assignedReportKey && dbUser?.assignedReportKey !== 'none') || (!isCoordinationDepartment(userWorkplace) && userWorkplace !== '');
  const scopedEntity = isExternal ? (getUserExternalEntity(dbUser) || userWorkplace) : '';
  const combinedDepts = useMemo(() => Array.from(new Set([...(DEPARTMENTS || []), ...ALL_COMPANY_ENTITIES])), [DEPARTMENTS]);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'official_reports'), orderBy('timestamp', 'desc')), 
      (s) => setOfficialReports(s.docs.map(d => ({ id: d.id, ...d.data() }))),
      (err) => {
        console.warn("Falling back onSnapshot query for official_reports:", err);
        onSnapshot(collection(db, 'official_reports'), (s) => setOfficialReports(s.docs.map(d => ({ id: d.id, ...d.data() }))));
      }
    );
    return () => unsub();
  }, []);

  const handleDelete = async (id: string) => { 
    globalShowConfirm('هل أنت متأكد من حذف هذا التقرير نهائياً؟', async () => { 
      try {
        await deleteDoc(doc(db, 'official_reports', id));
        globalShowAlert('تم حذف التقرير بنجاح', 'success');
      } catch(e) {
        console.error(e);
        globalShowAlert('تعذر حذف التقرير', 'error');
      }
    });
  };
  
  const printEscape = (value: any) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const handlePrint = () => {
    const reportTitle = `تقرير ${titleText} - شهر ${reportMonthFilter}`;
    const htmlRows = filteredReports.map((r, i) => `
      <tr>
         <td>${i+1}</td>
         <td>${printEscape(r.department)}</td>
         <td style="direction: ltr;">${printEscape(r.bookNumberDate)}</td>
         <td style="white-space: pre-wrap; text-align: right;">${printEscape(r.subject)}</td>
         <td>${printEscape(r.source)}</td>
         <td>${printEscape(r.concernedParty)}</td>
         <td class="font-bold">${printEscape(r.executionStatus)}</td>
         <td style="white-space: pre-wrap; text-align: right;">${printEscape(r.nonExecutionReason || '-')}</td>
      </tr>
    `).join('');

    const html = `<!doctype html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>${reportTitle}</title>
  <style>
    @page { size: landscape; margin: 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; direction: rtl; font-family: Arial, Tahoma, sans-serif; color: #000; background: #fff; }
    .header { text-align: center; margin-bottom: 20px; }
    .header h2 { font-size: 24px; font-weight: 900; margin-bottom: 8px; }
    .header h3 { font-size: 20px; font-weight: bold; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid black !important; padding: 8px; text-align: center; vertical-align: middle; word-wrap: break-word; }
    th { background-color: #e5e7eb !important; font-weight: bold; }
    .font-bold { font-weight: bold; }
  </style>
</head>
<body>
  <div class="header">
    <h2>وزارة النفط - شركة توزيع المنتجات النفطية</h2>
    <h2>قسم التنسيق والمتابعة المركزي - شعبة المتابعة اللوجستية</h2>
    <h3>${reportTitle}</h3>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:3%">ت</th>
        <th style="width:14%">الجهة / القسم</th>
        <th style="width:12%">رقم وتاريخ الكتاب</th>
        <th style="width:25%">الموضوع</th>
        <th style="width:12%">الجهة الوارد منها</th>
        <th style="width:12%">المعنية بالإجراء</th>
        <th style="width:8%">الحالة</th>
        <th style="width:14%">توضيح (غير المنجز)</th>
      </tr>
    </thead>
    <tbody>
      ${htmlRows.length ? htmlRows : '<tr><td colspan="8">لا توجد تقارير مسجلة لهذا الشهر</td></tr>'}
    </tbody>
  </table>
  <script>
    (function(){
      var done = false;
      function doPrint() { if(done) return; done = true; window.print(); }
      if(document.readyState === 'complete') { doPrint(); } else { window.onload = doPrint; }
      window.onafterprint = function() { window.close(); };
    })();
  </script>
</body>
</html>`;

    const w = window.open('', '_blank', 'noopener,noreferrer,width=1280,height=900');
    if (!w) return window.print();
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  const filteredReports = useMemo(() => {
    return safeArray(officialReports).filter(r => {
      if (!r) return false;
      if (r.type !== type) return false;
      if (reportMonthFilter && r.month !== reportMonthFilter) return false;
      if (statusFilter !== 'all' && r.executionStatus !== statusFilter) return false;
      
      if (isExternal && scopedEntity && !isAdmin && !isAllScopes) {
        const rDept = String(r.department || '').trim();
        const sDept = String(scopedEntity).trim();
        const cleanR = rDept.replace(/^شركة توزيع المنتجات النفطية - /, '').replace(/^فرع /, '');
        const cleanS = sDept.replace(/^شركة توزيع المنتجات النفطية - /, '').replace(/^فرع /, '');
        const match = rDept === sDept || cleanR === cleanS || rDept.includes(cleanS) || sDept.includes(cleanR);
        if (!match) return false;
      }

      return safeStringIncludes(r.subject, searchQuery) || 
             safeStringIncludes(r.bookNumberDate, searchQuery) || 
             safeStringIncludes(r.department, searchQuery) ||
             safeStringIncludes(r.source, searchQuery) ||
             safeStringIncludes(r.concernedParty, searchQuery);
    });
  }, [officialReports, searchQuery, type, reportMonthFilter, statusFilter, isExternal, scopedEntity, isAdmin, isAllScopes]);

  // إحصائيات الشهر
  const stats = useMemo(() => {
    const total = filteredReports.length;
    const completed = filteredReports.filter(r => r.executionStatus === 'منجز').length;
    const inProgress = filteredReports.filter(r => r.executionStatus === 'قيد الإنجاز').length;
    const pending = filteredReports.filter(r => r.executionStatus === 'غير منجز').length;
    return { total, completed, inProgress, pending };
  }, [filteredReports]);

  const uniqueSubjects = useMemo(() => 
    Array.from(new Set(safeArray(officialReports).map(r => r?.subject))).filter(Boolean)
  , [officialReports]);

  const uniqueSources = useMemo(() => 
    Array.from(new Set(safeArray(officialReports).map(r => r?.source))).filter(Boolean)
  , [officialReports]);

  const reportsFileRef = useRef<HTMLInputElement>(null);

  const handleDownloadBlankTemplate = async () => {
    try {
      const templateDepts = (isExternal && scopedEntity) ? [{ department: scopedEntity }] : combinedDepts.slice(0, 5).map((d: any) => ({ department: d }));
      await exportBlankExcelTemplate({
        fileName: `نموذج_إكسل_فارغ_تقارير_${isMinister ? 'الوزير' : 'الوكيل'}_${reportMonthFilter}`,
        title: `شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي / تقارير ${titleText} - شهر ${reportMonthFilter}`,
        fields: REPORTS_FIELDS,
        defaultRows: templateDepts,
      });
    } catch (e) {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تنزيل النموذج الفارغ', 'error');
    }
  };

  const handleImportExcel = async (file: File) => {
    try {
      const items = await parseExcelFileForFields(file, REPORTS_FIELDS);
      if (!items.length) return globalShowAlert('لم يتم العثور على سجلات مطابقة في الملف', 'error');

      // جلب السجلات الحالية لنفس النوع والشهر لمنع التكرار وتطبيق التحديثات
      const qReports = query(
        collection(db, 'official_reports'),
        where('type', '==', type),
        where('month', '==', reportMonthFilter)
      );
      const snap = await getDocs(qReports);
      const existingList = snap.docs.map(d => ({ id: d.id, ref: d.ref, data: d.data() }));

      const cleanKey = (book: any, subj: any) => {
        const b = String(book || '').trim().toLowerCase().replace(/[\s\-_/\\,،.]+/g, '');
        const s = String(subj || '').trim().toLowerCase().replace(/[\s\-_/\\,،.]+/g, '');
        return `${b}___${s}`;
      };

      const cleanStr = (s: any) => String(s || '').trim().toLowerCase().replace(/[\s\-_/\\,،.]+/g, '');

      let updatedCount = 0;
      let addedCount = 0;
      let unchangedCount = 0;

      const batchList: any[] = [];
      let batch = writeBatch(db);
      let opCount = 0;

      for (const item of items) {
        const itemDept = (isExternal && scopedEntity && !isAdmin) ? scopedEntity : (item.department || scopedEntity || '');
        const impBook = cleanStr(item.bookNumberDate);
        const impSubj = cleanStr(item.subject);

        // البحث عن تطابق: برقم وتاريخ الكتاب والموضوع، أو برقم الكتاب الدقيق، أو بالموضوع الدقيق
        const matched = existingList.find(e => {
          const exBook = cleanStr(e.data.bookNumberDate);
          const exSubj = cleanStr(e.data.subject);
          if (impBook && exBook && impBook === exBook) return true;
          if (impSubj && exSubj && impSubj.length >= 8 && impSubj === exSubj) return true;
          if (cleanKey(item.bookNumberDate, item.subject) === cleanKey(e.data.bookNumberDate, e.data.subject)) return true;
          return false;
        });

        if (matched) {
          const updates: Record<string, any> = {};
          if (itemDept && itemDept !== matched.data.department) updates.department = itemDept;
          if (item.source && item.source !== matched.data.source) updates.source = item.source;
          if (item.concernedParty && item.concernedParty !== matched.data.concernedParty) updates.concernedParty = item.concernedParty;
          if (item.executionStatus && item.executionStatus !== matched.data.executionStatus) updates.executionStatus = item.executionStatus;
          if (item.nonExecutionReason !== undefined && item.nonExecutionReason !== matched.data.nonExecutionReason) updates.nonExecutionReason = item.nonExecutionReason;
          if (item.subject && item.subject !== matched.data.subject) updates.subject = item.subject;
          if (item.bookNumberDate && item.bookNumberDate !== matched.data.bookNumberDate) updates.bookNumberDate = item.bookNumberDate;

          if (Object.keys(updates).length > 0) {
            updates.updatedAt = serverTimestamp();
            batch.update(matched.ref, updates);
            opCount++;
            updatedCount++;
          } else {
            unchangedCount++;
          }
        } else {
          const newRef = doc(collection(db, 'official_reports'));
          const newPayload = {
            type,
            department: itemDept,
            bookNumberDate: item.bookNumberDate || '',
            subject: item.subject || '',
            source: item.source || '',
            concernedParty: item.concernedParty || '',
            executionStatus: item.executionStatus || 'قيد الإنجاز',
            nonExecutionReason: item.nonExecutionReason || '',
            month: reportMonthFilter,
            updatedAt: serverTimestamp(),
            timestamp: serverTimestamp(),
          };
          batch.set(newRef, newPayload);
          opCount++;
          addedCount++;
          existingList.push({ id: newRef.id, ref: newRef, data: newPayload });
        }

        if (opCount >= 400) {
          batchList.push(batch.commit());
          batch = writeBatch(db);
          opCount = 0;
        }
      }

      if (opCount > 0) {
        batchList.push(batch.commit());
      }

      await Promise.all(batchList);
      globalShowAlert(`اكتملت المزامنة الذكية للتقارير بنجاح:\n• تم تحديث (${updatedCount}) تقرير بالتعديلات الجديدة\n• تم إضافة (${addedCount}) تقرير جديد فقط\n• (${unchangedCount}) تقرير متطابق بدون تكرار`, 'success');
    } catch (e) {
      console.error(e);
      globalShowAlert('تعذر استيراد وتحديث البيانات من ملف Excel', 'error');
    }
  };

  const handleExportExcel = async () => {
    try {
      await exportReportXlsx({
        fileName: `تقارير_${isMinister ? 'الوزير' : 'الوكيل'}_${reportMonthFilter}`,
        title: `شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي / تقارير ${titleText} - شهر ${reportMonthFilter}`,
        fields: REPORTS_FIELDS,
        rows: filteredReports,
      });
    } catch (e) {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تصدير البيانات إلى إكسل', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <datalist id={`subj-${type}`}>{uniqueSubjects.map((n: any, i: number) => <option key={i} value={String(n)} />)}</datalist>
      <datalist id={`src-${type}`}>{uniqueSources.map((n: any, i: number) => <option key={i} value={String(n)} />)}</datalist>

      {/* شريط العنوان والعودة */}
      <div className={`relative overflow-hidden rounded-2xl sm:rounded-3xl p-4 sm:p-6 border ${themeConfig.cardBorder} bg-gradient-to-r ${themeConfig.headerBg} shadow-lg backdrop-blur-xl`}>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3">
            <Link 
              href="/departments/logistics?tab=correspondence" 
              className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 transition-all shadow-sm flex items-center justify-center"
              title="العودة لوحدة متابعة إجابات المراسلات"
            >
              <ArrowRight className="w-5 h-5"/>
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-black border ${themeConfig.badgeClass}`}>
                  وحدة متابعة إجابات المراسلات
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                  {reportMonthFilter}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2 mt-1">
                <FileText className={`w-6 h-6 ${themeConfig.iconColor}`}/> 
                تقارير {titleText}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium mt-0.5">
                {subtitleText}
              </p>
            </div>
          </div>

          {/* أزرار الإجراءات الرئيسية */}
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              onClick={handlePrint}
              className="px-3.5 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
              title="طباعة التقرير"
            >
              <Printer className="w-4 h-4"/> طباعة
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
              title="تصدير الموقف الحالي إلى إكسل"
            >
              <Download className="w-4 h-4"/> تصدير إكسل
            </button>
            <button
              type="button"
              onClick={handleDownloadBlankTemplate}
              className="px-3 py-2 bg-blue-600/20 text-blue-600 dark:text-blue-400 border border-blue-500/30 hover:bg-blue-600/30 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors"
              title="تنزيل نموذج إكسل فارغ"
            >
              <FileDown className="w-4 h-4"/> نموذج فارغ
            </button>
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => reportsFileRef.current?.click()}
                  className="px-3 py-2 bg-teal-600/20 text-teal-600 dark:text-teal-400 border border-teal-500/30 hover:bg-teal-600/30 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors"
                  title="استيراد من إكسل"
                >
                  <Upload className="w-4 h-4"/> استيراد
                </button>
                <button
                  onClick={() => { setEditingItem(null); setRepSourceInput(''); setRepSubjInput(''); setShowReportForm(true); }}
                  className={`px-4 py-2 ${themeConfig.btnPrimary} rounded-xl font-black text-xs flex items-center gap-1.5 shadow-lg transition-all`}
                >
                  <Plus className="w-4 h-4"/> إضافة تقرير جديد
                </button>
              </>
            )}
            <input
              ref={reportsFileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImportExcel(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* بطاقات المؤشرات الإحصائية السريعة */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-200/50 dark:border-slate-700/50">
          <div className="bg-white/60 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-200/60 dark:border-slate-700/60 text-center">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-bold block mb-1">إجمالي التقارير</span>
            <span className="text-lg sm:text-2xl font-black text-slate-800 dark:text-white">{stats.total}</span>
          </div>
          <div className="bg-emerald-500/10 dark:bg-emerald-950/20 p-3 rounded-xl border border-emerald-500/20 text-center">
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold flex items-center justify-center gap-1 mb-1">
              <CheckCircle2 className="w-3.5 h-3.5"/> منجز
            </span>
            <span className="text-lg sm:text-2xl font-black text-emerald-600 dark:text-emerald-400">{stats.completed}</span>
          </div>
          <div className="bg-amber-500/10 dark:bg-amber-950/20 p-3 rounded-xl border border-amber-500/20 text-center">
            <span className="text-xs text-amber-600 dark:text-amber-400 font-bold flex items-center justify-center gap-1 mb-1">
              <Clock className="w-3.5 h-3.5"/> قيد الإنجاز
            </span>
            <span className="text-lg sm:text-2xl font-black text-amber-600 dark:text-amber-400">{stats.inProgress}</span>
          </div>
          <div className="bg-rose-500/10 dark:bg-rose-950/20 p-3 rounded-xl border border-rose-500/20 text-center">
            <span className="text-xs text-rose-600 dark:text-rose-400 font-bold flex items-center justify-center gap-1 mb-1">
              <AlertTriangle className="w-3.5 h-3.5"/> غير منجز
            </span>
            <span className="text-lg sm:text-2xl font-black text-rose-600 dark:text-rose-400">{stats.pending}</span>
          </div>
        </div>
      </div>

      {/* شريط الفلاتر والبحث */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 bg-white/70 dark:bg-[#0a0f1c]/70 p-3 sm:p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60 shadow-md">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"/>
          <input
            type="text"
            placeholder="بحث بالقسم، رقم الكتاب، الموضوع، أو الجهة..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl pr-9 pl-3 py-2 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400"/>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">الحالة:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-800 dark:text-white outline-none cursor-pointer"
            >
              <option value="all">الكل</option>
              <option value="منجز">منجز</option>
              <option value="قيد الإنجاز">قيد الإنجاز</option>
              <option value="غير منجز">غير منجز</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-1.5">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">الشهر:</span>
            <input
              type="month"
              value={reportMonthFilter}
              onChange={(e) => setReportMonthFilter(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-800 dark:text-white outline-none cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* شريط أدوات التحكم بسلايد الجدول والتكبير والتصغير والملاءمة */}
      <TableControlToolbar
        containerRef={tableContainerRef}
        zoom={tableZoom}
        onZoomChange={setTableZoom}
        targetContentWidth={1350}
        tableName={`جدول مواقف وتقارير ${titleText}`}
        className="mb-4 no-print"
      />

      {/* جدول التقارير */}
      <div 
        ref={tableContainerRef}
        className="overflow-x-auto custom-scrollbar bg-white/90 dark:bg-[#0a0f1c]/90 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-xl transition-transform duration-150 origin-top-right"
        style={{ zoom: tableZoom }}
      >
         <table className="w-full text-right text-sm min-w-[1200px]">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                <th className="p-3 border border-slate-200/70 dark:border-slate-700/70 text-center w-12 font-black">#</th>
                <th className="p-3 border border-slate-200/70 dark:border-slate-700/70 font-black">الجهة / القسم</th>
                <th className="p-3 border border-slate-200/70 dark:border-slate-700/70 font-black">رقم وتاريخ الكتاب</th>
                <th className="p-3 border border-slate-200/70 dark:border-slate-700/70 w-1/4 font-black">الموضوع</th>
                <th className="p-3 border border-slate-200/70 dark:border-slate-700/70 font-black">الجهة الوارد منها</th>
                <th className="p-3 border border-slate-200/70 dark:border-slate-700/70 font-black">المعنية بالإجراء</th>
                <th className="p-3 border border-slate-200/70 dark:border-slate-700/70 text-center font-black">الحالة</th>
                <th className="p-3 border border-slate-200/70 dark:border-slate-700/70 w-1/4 font-black">توضيح (غير المنجز)</th>
                <th className="p-3 border border-slate-200/70 dark:border-slate-700/70 text-center font-black">إدارة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
               {filteredReports.length === 0 ? (
                 <tr>
                   <td colSpan={9} className="p-12 text-center text-slate-500 dark:text-slate-400">
                     <FileText className="w-12 h-12 mx-auto mb-3 opacity-30"/>
                     <p className="font-bold text-base">لا توجد تقارير مطابقة للشهر أو الفلتر المختار.</p>
                     <p className="text-xs text-slate-400 mt-1">يمكنك إضافة تقرير جديد أو تغيير الشهر أو استيراد ملف إكسل.</p>
                   </td>
                 </tr>
               ) : filteredReports.map((r: any, i: number) => (
                  <tr key={r.id || i} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                     <td className="p-3 border border-slate-200/60 dark:border-slate-800 text-center font-bold text-xs text-slate-500">{i + 1}</td>
                     <td className="p-3 border border-slate-200/60 dark:border-slate-800 font-black text-slate-900 dark:text-white">{r.department}</td>
                     <td className="p-3 border border-slate-200/60 dark:border-slate-800 text-blue-600 dark:text-cyan-400 font-mono font-bold text-xs" style={{ direction: 'ltr' }}>{r.bookNumberDate}</td>
                     <td className="p-3 border border-slate-200/60 dark:border-slate-800 leading-relaxed whitespace-pre-wrap text-xs font-medium text-slate-800 dark:text-slate-100">{r.subject}</td>
                     <td className="p-3 border border-slate-200/60 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300">{r.source}</td>
                     <td className="p-3 border border-slate-200/60 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300">{r.concernedParty}</td>
                     <td className="p-3 border border-slate-200/60 dark:border-slate-800 text-center">
                        <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-black border ${
                          r.executionStatus === 'منجز'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                            : r.executionStatus === 'غير منجز'
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                        }`}>
                          {r.executionStatus}
                        </span>
                     </td>
                     <td className="p-3 border border-slate-200/60 dark:border-slate-800 text-rose-600 dark:text-rose-300 text-xs whitespace-pre-wrap font-medium">
                       {r.nonExecutionReason || '-'}
                     </td>
                     <td className="p-3 border border-slate-200/60 dark:border-slate-800 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          {r.attachmentUrl && (
                            <button 
                              onClick={() => setPreviewFile(r.attachmentUrl)} 
                              className="p-1.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-white rounded-lg hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors"
                              title="عرض المرفق"
                            >
                              <Paperclip className="w-3.5 h-3.5"/>
                            </button>
                          )}
                          {canEdit && (
                            <button 
                              onClick={() => { setEditingItem(r); setRepSourceInput(r.source||''); setRepSubjInput(r.subject||''); setShowReportForm(true); }} 
                              className="p-1.5 bg-sky-500/15 text-sky-600 dark:text-sky-400 rounded-lg hover:bg-sky-500 hover:text-white transition-colors"
                              title="تعديل"
                            >
                              <Edit className="w-3.5 h-3.5"/>
                            </button>
                          )}
                          {canEdit && (
                            <button 
                              onClick={() => handleDelete(r.id)} 
                              className="p-1.5 bg-rose-500/15 text-rose-600 dark:text-rose-400 rounded-lg hover:bg-rose-500 hover:text-white transition-colors"
                              title="حذف"
                            >
                              <Trash2 className="w-3.5 h-3.5"/>
                            </button>
                          )}
                        </div>
                     </td>
                  </tr>
               ))}
            </tbody>
         </table>
      </div>

      {/* نافذة إضافة / تعديل تقرير */}
      <AnimatePresence>
         {showReportForm && (
            <BasicModal 
              title={editingItem ? `تعديل تقرير - ${titleText}` : `إضافة تقرير جديد - ${titleText}`} 
              icon={<FileText className={`w-5 h-5 ${themeConfig.iconColor}`}/>} 
              isMinister={isMinister}
              onClose={() => setShowReportForm(false)} 
              onSubmit={async (e: any) => {
                e.preventDefault(); 
                const form = e.target;
                const payload = { 
                  type, 
                  month: reportMonthFilter, 
                  department: form.department?.value || '', 
                  bookNumberDate: form.bookNumberDate?.value || '', 
                  subject: form.subject?.value || '', 
                  source: form.source?.value || '', 
                  concernedParty: form.concernedParty?.value || '', 
                  executionStatus: form.executionStatus?.value || 'قيد الإنجاز', 
                  nonExecutionReason: form.nonExecutionReason?.value || '', 
                  updatedAt: serverTimestamp(),
                  ...(editingItem ? {} : { timestamp: serverTimestamp() })
                };

                try {
                  if (editingItem) {
                    await updateDoc(doc(db, 'official_reports', editingItem.id), payload);
                    logActivityEvent({ action: 'تعديل تقرير رسمي', module: 'التقارير', details: String((payload as any).title || (payload as any).subject || editingItem.id), department: 'الشعبة اللوجستية' });
                    globalShowAlert('تم تحديث التقرير بنجاح', 'success');
                  } else {
                    await addDoc(collection(db, 'official_reports'), payload);
                    logActivityEvent({ action: 'إضافة تقرير رسمي', module: 'التقارير', details: String((payload as any).title || (payload as any).subject || ''), department: 'الشعبة اللوجستية' });
                    globalShowAlert('تمت إضافة التقرير بنجاح', 'success');
                  }
                  setShowReportForm(false);
                } catch(err) {
                  console.error(err);
                  globalShowAlert('حدث خطأ أثناء حفظ التقرير', 'error');
                }
              }}
            >
               <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1 block">القسم / الجهة</label>
                    {isExternal && scopedEntity && !isAdmin ? (
                      <input 
                        type="text" 
                        name="department" 
                        readOnly 
                        value={editingItem?.department || scopedEntity} 
                        className="w-full h-11 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-black outline-none cursor-not-allowed opacity-90 shadow-inner text-sm" 
                      />
                    ) : (
                      <select 
                        name="department" 
                        required 
                        defaultValue={editingItem?.department || ""} 
                        className="w-full h-11 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500 text-sm"
                      >
                        <option value="" disabled>-- اختر القسم أو الجهة --</option>
                        {combinedDepts.map((d: string, i: number) => <option key={i} value={d}>{d}</option>)}
                      </select>
                    )}
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1 block">رقم وتاريخ الكتاب</label>
                    <input 
                      type="text" 
                      name="bookNumberDate" 
                      required 
                      defaultValue={editingItem?.bookNumberDate || ''} 
                      placeholder="مثال: 1234 في 2026/10/15"
                      className="w-full h-11 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500 text-sm" 
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1 block">الموضوع</label>
                    <input 
                      type="text" 
                      name="subject" 
                      list={repSubjInput.length > 0 ? `subj-${type}` : undefined} 
                      autoComplete="off" 
                      value={repSubjInput} 
                      onChange={(e) => setRepSubjInput(e.target.value)} 
                      required 
                      placeholder="موضوع الكتاب أو المعاملة"
                      className="w-full h-11 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500 text-sm" 
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1 block">الجهة الوارد منها</label>
                    <input 
                      type="text" 
                      name="source" 
                      list={repSourceInput.length > 0 ? `src-${type}` : undefined} 
                      autoComplete="off" 
                      value={repSourceInput} 
                      onChange={(e) => setRepSourceInput(e.target.value)} 
                      required 
                      placeholder="مثال: مكتب السيد الوزير / فرع بغداد"
                      className="w-full h-11 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500 text-sm" 
                    />
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1 block">الجهة المعنية بالإجراء</label>
                    <input 
                      type="text" 
                      name="concernedParty" 
                      required 
                      defaultValue={editingItem?.concernedParty || ''} 
                      placeholder="مثال: هيأة المواد / فرع البصرة"
                      className="w-full h-11 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500 text-sm" 
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1 block">حالة التنفيذ</label>
                    <select 
                      name="executionStatus" 
                      required 
                      defaultValue={editingItem?.executionStatus || "قيد الإنجاز"} 
                      className="w-full h-11 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500 text-sm"
                    >
                      <option value="منجز">منجز</option>
                      <option value="قيد الإنجاز">قيد الإنجاز</option>
                      <option value="غير منجز">غير منجز</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1 block">سبب عدم الإنجاز / توضيح الموقف</label>
                    <textarea 
                      name="nonExecutionReason" 
                      defaultValue={editingItem?.nonExecutionReason || ''} 
                      rows={3} 
                      placeholder="توضيح الإجراءات المتخذة أو معوقات الإنجاز..."
                      className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500 text-sm"
                    ></textarea>
                  </div>
               </div>
            </BasicModal>
         )}

         {previewFile && (
            <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/90 p-4 no-print">
               <div className="w-full max-w-4xl bg-slate-50 dark:bg-slate-800 rounded-2xl p-4 flex flex-col items-end">
                  <button onClick={() => setPreviewFile(null)} className="mb-2 p-2 bg-rose-500 text-white rounded-lg hover:bg-rose-600"><X className="w-5 h-5"/></button>
                  <iframe src={previewFile} className="w-full h-[80vh] rounded bg-white dark:bg-slate-900"></iframe>
               </div>
            </div>
         )}
      </AnimatePresence>
    </div>
  );
}

function BasicModal({ title, icon, isMinister, onClose, onSubmit, children }: any) {
   return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 no-print">
         <div className="bg-slate-50 dark:bg-slate-900 rounded-[2rem] shadow-[0_20px_50px_rgba(0,0,0,0.6)] w-full max-w-2xl overflow-hidden border border-slate-300 dark:border-slate-700 flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 flex justify-between items-center flex-shrink-0">
               <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                 {icon} 
                 {title}
               </h3>
               <button type="button" onClick={onClose} className="text-slate-400 hover:text-rose-500 p-1.5 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all">
                 <X className="w-5 h-5" />
               </button>
            </div>
            <form onSubmit={onSubmit} className="p-6 overflow-y-auto custom-scrollbar flex-1">
               {children}
               <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                 <button type="button" onClick={onClose} className="px-5 py-2.5 text-slate-600 dark:text-slate-300 font-bold border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition-all text-sm">
                   إلغاء
                 </button>
                 <button 
                   type="submit" 
                   className={`px-6 py-2.5 ${isMinister ? 'bg-blue-600 hover:bg-blue-500' : 'bg-fuchsia-600 hover:bg-fuchsia-500'} text-white font-black rounded-xl shadow-lg transition-all text-sm`}
                 >
                   حفظ البيانات
                 </button>
               </div>
            </form>
         </div>
      </div>
   );
}
// CLEANED_SHEETS_BAR_1794130657250
