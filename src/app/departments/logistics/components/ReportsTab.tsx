import React, { useState, useEffect, useMemo, useRef } from 'react';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, addDoc, updateDoc, serverTimestamp, deleteDoc, doc, query, orderBy } from 'firebase/firestore';
import { FileText, Plus, Trash2, Edit, X, Printer, Paperclip, Download, Upload, FileDown } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { exportReportXlsx, exportBlankExcelTemplate, parseExcelFileForFields, type XlsxField } from '@/lib/xlsxReports';
import { isCoordinationDepartment, getUserExternalEntity } from '@/lib/departments';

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
const safeStringIncludes = (source: any, query: any) => { if (source == null) return false; if (query == null || query === '') return true; return String(source).toLowerCase().includes(String(query).toLowerCase()); };
const getThisMonthSafe = () => { try { return new Date().toISOString().slice(0, 7); } catch(e) { return '2026-01'; } };

export default function ReportsTab({ dbUser, DEPARTMENTS, type }: any) {
  const [officialReports, setOfficialReports] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [reportMonthFilter, setReportMonthFilter] = useState(getThisMonthSafe());
  const [showReportForm, setShowReportForm] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [previewFile, setPreviewFile] = useState<string | null>(null);

  const [repSourceInput, setRepSourceInput] = useState('');
  const [repSubjInput, setRepSubjInput] = useState('');

  const isAdmin = dbUser?.role === 'admin';
  const canEdit = isAdmin || dbUser?.permissions?.[type] === 'edit' || dbUser?.reportAccessLevel === 'edit' || (dbUser?.permissions?.logistics_follow_up === 'edit');
  const isAllScopes = isAdmin || safeArray(dbUser?.allowedScope).includes('all');
  const userScopes = safeArray(dbUser?.allowedScope);

  const userWorkplace = (dbUser?.workplace || dbUser?.department || '').trim();
  const isExternal = Boolean(dbUser?.isExternalEntity) || (dbUser?.assignedReportKey && dbUser?.assignedReportKey !== 'none') || (!isCoordinationDepartment(userWorkplace) && userWorkplace !== '');
  const scopedEntity = isExternal ? (getUserExternalEntity(dbUser) || userWorkplace) : '';
  const combinedDepts = useMemo(() => Array.from(new Set([...(DEPARTMENTS || []), ...ALL_COMPANY_ENTITIES])), [DEPARTMENTS]);

  useEffect(() => {
    const unsub = onSnapshot(query(collection(db, 'official_reports'), orderBy('timestamp', 'desc')), (s) => setOfficialReports(s.docs.map(d => ({ id: d.id, ...d.data() }))));
    return () => unsub();
  }, []);

  const handleDelete = async (id: string) => { globalShowConfirm('هل أنت متأكد من الحذف؟', async () => { await deleteDoc(doc(db, 'official_reports', id)); }) };
  
  const printEscape = (value: any) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const handlePrint = () => {
    const reportTitle = `تقرير ${type === 'minister' ? 'الوزير' : 'الوكيل'} - شهر ${reportMonthFilter}`;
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
    <h2>قسم التنسيق والمتابعة المركزي - شعبة المتابعة اللوجستية</h2>
    <h3>${reportTitle}</h3>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:3%">ت</th>
        <th style="width:12%">الجهة / القسم</th>
        <th style="width:12%">رقم وتاريخ الكتاب</th>
        <th style="width:25%">الموضوع</th>
        <th style="width:12%">الجهة الوارد منها</th>
        <th style="width:12%">المعنية بالإجراء</th>
        <th style="width:8%">الحالة</th>
        <th style="width:16%">توضيح (غير المنجز)</th>
      </tr>
    </thead>
    <tbody>
      ${htmlRows.length ? htmlRows : '<tr><td colspan="8">لا توجد تقارير</td></tr>'}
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
      if (r.type !== type || r.month !== reportMonthFilter) return false;
      if (isExternal && scopedEntity && !isAdmin && !isAllScopes) {
        const rDept = String(r.department || '').trim();
        const sDept = String(scopedEntity).trim();
        const cleanR = rDept.replace(/^شركة توزيع المنتجات النفطية - /, '').replace(/^فرع /, '');
        const cleanS = sDept.replace(/^شركة توزيع المنتجات النفطية - /, '').replace(/^فرع /, '');
        const match = rDept === sDept || cleanR === cleanS || rDept.includes(cleanS) || sDept.includes(cleanR);
        if (!match) return false;
      }
      return safeStringIncludes(r.subject, searchQuery) || safeStringIncludes(r.bookNumberDate, searchQuery) || safeStringIncludes(r.department, searchQuery);
    });
  }, [officialReports, searchQuery, type, reportMonthFilter, isExternal, scopedEntity, isAdmin, isAllScopes]);

  const uniqueSubjects = Array.from(new Set(safeArray(officialReports).map(r => r.subject))).filter(Boolean);
  const uniqueSources = Array.from(new Set(safeArray(officialReports).map(r => r.source))).filter(Boolean);

  const titleText = type === 'minister' ? 'السيد الوزير' : 'السيد الوكيل';
  const colorTheme = type === 'minister' ? 'purple' : 'pink';

  const reportsFileRef = useRef<HTMLInputElement>(null);

  const handleDownloadBlankTemplate = async () => {
    try {
      const templateDepts = (isExternal && scopedEntity) ? [{ department: scopedEntity }] : combinedDepts.slice(0, 5).map((d: any) => ({ department: d }));
      await exportBlankExcelTemplate({
        fileName: `نموذج_إكسل_فارغ_تقارير_${type === 'minister' ? 'الوزير' : 'الوكيل'}_${reportMonthFilter}`,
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
      for (const item of items) {
        const itemDept = (isExternal && scopedEntity && !isAdmin) ? scopedEntity : (item.department || scopedEntity || '');
        await addDoc(collection(db, 'official_reports'), {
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
        });
      }
      globalShowAlert(`تم استيراد ${items.length} تقرير بنجاح`, 'success');
    } catch (e) {
      console.error(e);
      globalShowAlert('تعذر استيراد البيانات من ملف Excel', 'error');
    }
  };

  const handleExportExcel = async () => {
    try {
      await exportReportXlsx({
        fileName: `تقارير_${type === 'minister' ? 'الوزير' : 'الوكيل'}_${reportMonthFilter}`,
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
    <div className="space-y-6 animate-in fade-in duration-300">
      <datalist id={`subj-${type}`}>{uniqueSubjects.map((n: any, i: number) => <option key={i} value={n} />)}</datalist>
      <datalist id={`src-${type}`}>{uniqueSources.map((n: any, i: number) => <option key={i} value={n} />)}</datalist>

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4 no-print bg-white/60 dark:bg-[#0a0f1c]/60 p-3 sm:p-4 rounded-2xl sm:rounded-3xl border border-slate-200/50 dark:border-slate-700/50">
         <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><FileText className={`w-5 h-5 text-${colorTheme}-400`}/> تقارير {titleText}</h3>
         <div className="flex flex-wrap items-center gap-2">
            <input type="text" placeholder="بحث..." value={searchQuery} onChange={(e)=>setSearchQuery(e.target.value)} className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 w-32 sm:w-auto" />
            <input type="month" value={reportMonthFilter} onChange={(e)=>setReportMonthFilter(e.target.value)} className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500" />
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
            <button
              type="button"
              onClick={handleDownloadBlankTemplate}
              className="px-3.5 py-2 bg-blue-600/20 text-blue-600 dark:text-blue-400 border border-blue-500/30 hover:bg-blue-600/30 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
              title="تنزيل نموذج إكسل فارغ لإدخال تقارير المراسلات"
            >
              <FileDown className="w-4 h-4"/> تنزيل نموذج إكسل فارغ
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => reportsFileRef.current?.click()}
                className="px-3.5 py-2 bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-600/30 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                title="استيراد تقارير من ملف إكسل مملوء بالمعلومات"
              >
                <Upload className="w-4 h-4"/> استيراد إكسل مملوء بالمعلومات
              </button>
            )}
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2 bg-purple-600/20 text-purple-600 dark:text-purple-400 border border-purple-500/30 hover:bg-purple-600/30 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
              title="تصدير الموقف الحالي إلى ملف إكسل"
            >
              <Download className="w-4 h-4"/> تصدير الموقف إكسل
            </button>
            <button onClick={handlePrint} className="px-4 py-2 bg-slate-700 text-slate-800 dark:text-white rounded-xl font-black text-xs flex items-center gap-1.5 hover:bg-slate-600"><Printer className="w-4 h-4"/> طباعة</button>
            {canEdit && <button onClick={() => { setEditingItem(null); setRepSourceInput(''); setRepSubjInput(''); setShowReportForm(true); }} className={`px-4 py-2 bg-${colorTheme}-600 text-white rounded-xl font-black text-xs flex items-center gap-1.5 shadow-lg hover:bg-${colorTheme}-500`}><Plus className="w-4 h-4"/> إضافة تقرير</button>}
         </div>
      </div>
      <div className="overflow-x-auto custom-scrollbar bg-white/80 dark:bg-[#0a0f1c]/80 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-2xl">
         <table className="w-full text-right text-sm min-w-[1200px]">
            <thead><tr className={`bg-white dark:bg-slate-900 text-${colorTheme}-700 dark:text-${colorTheme}-400`}>
               <th className="p-3 border border-slate-200 dark:border-slate-700">الجهة / القسم</th>
               <th className="p-3 border border-slate-200 dark:border-slate-700">رقم وتاريخ الكتاب</th>
               <th className="p-3 border border-slate-200 dark:border-slate-700 w-1/4">الموضوع</th>
               <th className="p-3 border border-slate-200 dark:border-slate-700">الجهة الوارد منها</th>
               <th className="p-3 border border-slate-200 dark:border-slate-700">المعنية بالإجراء</th>
               <th className="p-3 border border-slate-200 dark:border-slate-700">الحالة</th>
               <th className="p-3 border border-slate-200 dark:border-slate-700 w-1/4">توضيح (غير المنجز)</th>
               <th className="p-3 border border-slate-200 dark:border-slate-700">إدارة</th>
            </tr></thead>
            <tbody className="font-bold text-slate-300 divide-y divide-slate-700/50">
               {filteredReports.length === 0 ? <tr><td colSpan={8} className="p-10 text-center text-slate-500">لا توجد تقارير مطابقة.</td></tr> : filteredReports.map((r: any, i: number) => (
                  <tr key={r.id} className="hover:bg-white/50 dark:bg-slate-900/50">
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 text-slate-800 dark:text-white">{r.department}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 text-cyan-300">{r.bookNumberDate}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 leading-relaxed whitespace-pre-wrap text-xs text-slate-800 dark:text-white">{r.subject}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50">{r.source}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50">{r.concernedParty}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50"><span className={`px-2 py-1 rounded text-xs ${r.executionStatus === 'منجز' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>{r.executionStatus}</span></td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 text-rose-300 text-xs whitespace-pre-wrap">{r.nonExecutionReason || '-'}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 flex flex-col gap-2">
                         {r.attachmentUrl && <button onClick={() => setPreviewFile(r.attachmentUrl)} className="p-1.5 bg-slate-700 text-slate-800 dark:text-white rounded text-xs hover:bg-slate-600"><Paperclip className="w-3 h-3 mx-auto"/></button>}
                         {canEdit && <button onClick={() => { setEditingItem(r); setRepSourceInput(r.source||''); setRepSubjInput(r.subject||''); setShowReportForm(true); }} className="p-1.5 bg-sky-500/20 text-sky-400 rounded hover:bg-sky-500 hover:text-slate-800 dark:text-white"><Edit className="w-4 h-4 mx-auto"/></button>}
                         {canEdit && <button onClick={() => handleDelete(r.id)} className="p-1.5 bg-rose-500/20 text-rose-400 rounded hover:bg-rose-500 hover:text-white"><Trash2 className="w-4 h-4 mx-auto"/></button>}
                     </td>
                  </tr>
               ))}
            </tbody>
         </table>
      </div>

      <AnimatePresence>
         {showReportForm && (
            <BasicModal title={`إضافة تقرير - ${titleText}`} icon={<FileText/>} color={colorTheme} onClose={() => setShowReportForm(false)} onSubmit={async (e:any) => {
               e.preventDefault(); const form = e.target;
               const payload = { type, month: reportMonthFilter, department: form.department.value, bookNumberDate: form.bookNumberDate.value, subject: form.subject.value, source: form.source.value, concernedParty: form.concernedParty.value, executionStatus: form.executionStatus.value, nonExecutionReason: form.nonExecutionReason.value, timestamp: serverTimestamp() };
               if(editingItem) await updateDoc(doc(db, 'official_reports', editingItem.id), payload); else await addDoc(collection(db, 'official_reports'), payload);
               setShowReportForm(false);
            }}>
               <div className="grid grid-cols-2 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">القسم / الجهة</label>
                    {isExternal && scopedEntity && !isAdmin ? (
                      <input 
                        type="text" 
                        name="department" 
                        readOnly 
                        value={editingItem?.department || scopedEntity} 
                        className="w-full h-12 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-black outline-none cursor-not-allowed opacity-90 shadow-inner" 
                      />
                    ) : (
                      <select name="department" required defaultValue={editingItem?.department||""} className={`w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-${colorTheme}-500`}>
                        <option value="" disabled>-- اختر القسم أو الجهة --</option>
                        {combinedDepts.map((d: string, i: number) => <option key={i} value={d}>{d}</option>)}
                      </select>
                    )}
                  </div>
                  <div><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">رقم وتاريخ الكتاب</label><input type="text" name="bookNumberDate" required defaultValue={editingItem?.bookNumberDate||''} className={`w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-${colorTheme}-500`} /></div>
                  <div><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">الموضوع</label><input type="text" name="subject" list={repSubjInput.length > 0 ? `subj-${type}` : undefined} autoComplete="off" value={repSubjInput} onChange={(e)=>setRepSubjInput(e.target.value)} required className={`w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-${colorTheme}-500`} /></div>
                  <div><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">الجهة الوارد منها</label><input type="text" name="source" list={repSourceInput.length > 0 ? `src-${type}` : undefined} autoComplete="off" value={repSourceInput} onChange={(e)=>setRepSourceInput(e.target.value)} required className={`w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-${colorTheme}-500`} /></div>
                  <div><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">الجهة المعنية بالإجراء</label><input type="text" name="concernedParty" required defaultValue={editingItem?.concernedParty||''} className={`w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-${colorTheme}-500`} /></div>
                  <div className="md:col-span-2"><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">حالة التنفيذ</label><select name="executionStatus" required defaultValue={editingItem?.executionStatus||""} className={`w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-${colorTheme}-500`}><option value="" disabled>-- اختر --</option><option value="منجز">منجز</option><option value="قيد الإنجاز">قيد الإنجاز</option><option value="غير منجز">غير منجز</option></select></div>
                  <div className="md:col-span-2"><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">سبب عدم الانجاز / توضيح</label><textarea name="nonExecutionReason" defaultValue={editingItem?.nonExecutionReason||''} rows={2} className={`w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-slate-800 dark:text-white font-bold outline-none focus:border-${colorTheme}-500`}></textarea></div>
               </div>
            </BasicModal>
         )}

         {previewFile && (
             <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/90 p-4 no-print">
                 <div className="w-full max-w-4xl bg-slate-50 dark:bg-slate-800 rounded-2xl p-4 flex flex-col items-end">
                    <button onClick={() => setPreviewFile(null)} className="mb-2 p-2 bg-rose-500 text-white rounded hover:bg-rose-600"><X className="w-5 h-5"/></button>
                    <iframe src={previewFile} className="w-full h-[80vh] rounded bg-white dark:bg-slate-900"></iframe>
                 </div>
             </div>
         )}
      </AnimatePresence>
    </div>
  );
}

function BasicModal({ title, icon, color='cyan', onClose, onSubmit, children }: any) {
   return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 no-print">
         <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-4xl overflow-hidden border border-slate-300/60 dark:border-slate-600/60 flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 bg-white/40 dark:bg-[#0a0f1c]/40 flex justify-between items-center flex-shrink-0"><h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">{icon} {title}</h3><button type="button" onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-rose-400 p-2 hover:bg-slate-700 rounded-xl transition-all"><X className="w-5 h-5" /></button></div>
            <form onSubmit={onSubmit} className="p-6 overflow-y-auto custom-scrollbar flex-1">
               {children}
               <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-200/50 dark:border-slate-700/50"><button type="button" onClick={onClose} className="px-6 py-3 text-slate-300 font-bold border border-slate-300 dark:border-slate-600 rounded-xl hover:bg-slate-700 transition-all">إلغاء</button><button type="submit" className={`px-8 py-3 bg-${color}-600 text-slate-800 dark:text-white font-black rounded-xl shadow-lg hover:bg-${color}-500 transition-all`}>حفظ البيانات</button></div>
            </form>
         </div>
      </div>
   )
}