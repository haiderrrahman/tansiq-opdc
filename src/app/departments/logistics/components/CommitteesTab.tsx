"use client";

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, addDoc, updateDoc, serverTimestamp, query, orderBy, deleteDoc, doc, getDocs } from 'firebase/firestore';
import { Users, Search, Trash2, Edit, CheckCircle2, AlertCircle, FileText, Plus, X, Printer, ChevronRight, ChevronLeft, BellRing, Layers, Zap, Archive, Download, Clock, Upload, FileDown } from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from 'recharts';
import { AnimatePresence, motion } from 'motion/react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { exportReportXlsx, exportBlankExcelTemplate, parseExcelFileForFields, type XlsxField } from '@/lib/xlsxReports';
import { isProgrammerRole } from '@/lib/departments';

const COMMITTEES_FIELDS: XlsxField[] = [
  { name: 'adminOrderNumber', label: 'رقم الأمر الإداري', aliases: ['رقم الامر الاداري', 'الامر الاداري', 'رقم الامر', 'رقم الامر الاداري بتشكيل اللجنة وتاريخه', 'رقم الأمر الإداري بتشكيل اللجنة وتاريخه'] },
  { name: 'adminOrderDate', label: 'تاريخ الأمر الإداري', aliases: ['تاريخ الامر الاداري', 'تاريخ الامر', 'التاريخ'] },
  { name: 'headName', label: 'رئيس اللجنة', aliases: ['اسم رئيس اللجنة', 'الرئيس', 'رئيس اللجنة ومقر عمله', 'رئيس اللجنه'] },
  { name: 'workplace', label: 'مقر عمله', aliases: ['مقر العمل', 'جهة العمل', 'القسم', 'المقر'] },
  { name: 'type', label: 'نوع اللجنة (دائمية/تحقيقية)', aliases: ['النوع', 'نوع اللجنة', 'دائمية/تحقيقية', 'دائمية / تحقيقية'] },
  { name: 'name', label: 'اسم أو موضوع اللجنة', aliases: ['اسم اللجنة', 'الموضوع', 'موضوع اللجنة'] },
  { name: 'issues', label: 'القضايا', aliases: ['القضية', 'موضوع القضية', 'القضايا المحالة'] },
  { name: 'issueAdminOrder', label: 'رقم وتاريخ الأمر للقضايا', aliases: ['أمر القضايا', 'امر القضايا', 'رقم وتاريخ الامر الاداري للقضايا', 'رقم وتاريخ الأمر الإداري للقضايا', 'رقم وتاريخ الامر للقضايا'] },
  { name: 'latestActions', label: 'آخر الإجراءات', aliases: ['اخر الاجراءات', 'الاجراءات', 'آخر الاجراءات', 'الاجراءات المتخذة'] },
  { name: 'status', label: 'حالة اللجنة (منجز/قيد التحقيق)', aliases: ['الحالة', 'حالة التحقيق', 'منجز/ قيد التحقيق', 'منجز/قيد التحقيق', 'الموقف'] },
  { name: 'notes', label: 'الملاحظات', aliases: ['ملاحظات', 'الوصف', 'الملاحظات العامة'] },
];

const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);
const formatDateSafe = (dateStr: any) => { if (!dateStr) return '-'; const d = new Date(dateStr); return isNaN(d.getTime()) ? '-' : d.toLocaleDateString('ar-IQ'); };
const safeStringIncludes = (source: any, query: any) => { if (source == null) return false; if (query == null || query === '') return true; return String(source).toLowerCase().includes(String(query).toLowerCase()); };

const getEffectiveStatus = (committee: any) => { 
    if (!committee) return 'in-progress'; 
    if (committee.status === 'completed' || committee.status === 'منجز') return 'completed'; 
    if (committee.status === 'under-approval' || committee.status === 'قيد المصادقة') return 'under-approval';
    if (committee.status === 'delayed') return 'delayed';
    
    if (!committee.endDate) return 'in-progress'; 
    const end = new Date(committee.endDate); 
    if (isNaN(end.getTime())) return 'in-progress'; 
    end.setHours(23, 59, 59, 999); 
    return new Date() > end ? 'delayed' : 'in-progress'; 
};

const needsActionAlert = (committee: any) => {
    if (getEffectiveStatus(committee) === 'completed') return false; 
    let lastDate = committee.latestAction?.timestamp || committee.updatedAt || committee.adminOrderDate; 
    if (!lastDate) return false;
    const lastActionDate = new Date(lastDate).getTime();
    const today = new Date().getTime();
    const diffDays = Math.floor((today - lastActionDate) / (1000 * 60 * 60 * 24));
    return diffDays >= 5;
};

const getThisMonthSafe = () => { 
    try { 
        const d = new Date();
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        return `${year}-${month}`; 
    } catch(e) { 
        return '2026-04'; 
    } 
};

const getTodaySafe = () => { try { return new Date().toISOString().split('T')[0]; } catch(e) { return '2026-01-01'; } };
const formatMonthYear = (val: string) => { if (!val) return 'لكافة الفترات'; const [year, month] = val.split('-'); return `لشهر ${month} / ${year}`; };

// دالة المسميات للمخطط الدائري الخاص بالشاشة (تصميم مصغر ومناسب)
const renderScreenLabel = ({ cx, cy, midAngle, outerRadius, name, value }: any) => {
  if (value === 0) return null; 
  const RADIAN = Math.PI / 180;
  const radius = outerRadius + 22; 
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="#334155" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" fontSize="12" fontWeight="900">
      {name} ({value})
    </text>
  );
};

// دالة المسميات للمخطط الدائري الخاص بالطباعة (تصميم مكبر)
const renderPrintLabel = ({ cx, cy, midAngle, outerRadius, name, value }: any) => {
  if (value === 0) return null; 
  const RADIAN = Math.PI / 180;
  const radius = outerRadius + 35; 
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="black" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" fontSize="16" fontWeight="900">
      {name} ({value})
    </text>
  );
};

export default function CommitteesTab({ dbUser, user, DEPARTMENTS }: any) {
  const [committees, setCommittees] = useState<any[]>([]);
  const [selectedCommittee, setSelectedCommittee] = useState<any>(null);
  const [actions, setActions] = useState<any[]>([]);
  const [actionsCount, setActionsCount] = useState<Record<string, number>>({});
  
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [commMonthFilter, setCommMonthFilter] = useState(getThisMonthSafe()); 

  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const [showCommitteeForm, setShowCommitteeForm] = useState(false);
  const [showActionForm, setShowActionForm] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);

  const [cNameInput, setCNameInput] = useState('');
  const [cHeadInput, setCHeadInput] = useState('');
  
  const [toastMessage, setToastMessage] = useState<{message: string, type: 'success' | 'error'} | null>(null);
  const [showExportReminder, setShowExportReminder] = useState(false);

  const isDivisionHead = 
    isProgrammerRole(dbUser) ||
    isProgrammerRole(user) ||
    ['admin', 'branch_manager', 'department_manager', 'director', 'مدير قسم', 'مدير القسم', 'مسؤول شعبة'].includes((dbUser?.role || '').toLowerCase().trim()) ||
    (dbUser?.position && (dbUser.position.includes('مسؤول شعبة') || dbUser.position.includes('مسؤول الشعبة'))) ||
    (dbUser?.name && (dbUser.name.includes('حيدر رحمن') || dbUser.name.includes('حيدر')));

  const canEditComms = isDivisionHead || dbUser?.role === 'admin' || dbUser?.permissions?.committees === 'edit';
  const committeesFileRef = useRef<HTMLInputElement>(null);

  const handleDownloadBlankTemplate = async () => {
    try {
      await exportBlankExcelTemplate({
        fileName: 'نموذج_إكسل_فارغ_موقف_اللجان',
        title: 'شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي / الموقف التفصيلي للجان',
        fields: COMMITTEES_FIELDS,
      });
    } catch (e) {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تنزيل النموذج الفارغ', 'error');
    }
  };

  const handleImportExcel = async (file: File) => {
    try {
      const items = await parseExcelFileForFields(file, COMMITTEES_FIELDS);
      if (!items.length) return globalShowAlert('لم يتم العثور على سجلات مطابقة في الملف', 'error');

      globalShowConfirm(
        `تم العثور على (${items.length}) لجنة في ملف الإكسل.\n\nسيتم مسح كافة السجلات السابقة والاعتماد كلياً على أحدث شيت لمنع تكرار البيانات. هل تود المتابعة؟`,
        async () => {
          try {
            // 1. مسح كافة السجلات السابقة من اللجان وإجراءاتها
            const oldSnap = await getDocs(collection(db, 'committees'));
            const delPromises: Promise<any>[] = [];
            for (const oldDoc of oldSnap.docs) {
              const actsSnap = await getDocs(collection(db, `committees/${oldDoc.id}/actions`));
              actsSnap.forEach(aDoc => delPromises.push(deleteDoc(doc(db, `committees/${oldDoc.id}/actions`, aDoc.id))));
              delPromises.push(deleteDoc(doc(db, 'committees', oldDoc.id)));
            }
            await Promise.all(delPromises);

            // 2. إدخال سجلات أحدث شيت مع حفظ latestAction في الوثيقة
            for (const item of items) {
              const actPayload = (item.issues || item.latestActions || item.issueAdminOrder) ? {
                issues: item.issues || '',
                issueAdminOrder: item.issueAdminOrder || '',
                latestActions: item.latestActions || '',
                investigationStatus: item.status || 'قيد التحقيق',
                notes: item.notes || '',
                timestamp: new Date().toISOString(),
                updatedByName: dbUser?.displayName || 'استيراد أحدث شيت',
              } : null;

              const commRef = await addDoc(collection(db, 'committees'), {
                adminOrderNumber: item.adminOrderNumber || '',
                adminOrderDate: item.adminOrderDate || new Date().toISOString().slice(0, 10),
                headName: item.headName || '',
                workplace: item.workplace || '',
                type: item.type || 'تحقيقية',
                name: item.name || '',
                description: item.notes || '',
                status: item.status || 'in-progress',
                createdBy: user?.uid || 'system',
                createdAt: serverTimestamp(),
                updatedAt: new Date().toISOString(),
                latestAction: actPayload,
              });

              if (actPayload) {
                await addDoc(collection(db, `committees/${commRef.id}/actions`), actPayload);
              }
            }

            globalShowAlert(`تم استبدال البيانات بنجاح والاعتماد على أحدث شيت (${items.length} لجنة بدون تكرار).`, 'success');
          } catch (err) {
            console.error('Error importing latest sheet:', err);
            globalShowAlert('حدث خطأ أثناء استبدال السجلات بملف Excel', 'error');
          }
        }
      );
    } catch (e) {
      console.error(e);
      globalShowAlert('تعذر قراءة أو استيراد اللجان من ملف Excel', 'error');
    }
  };

  const handleClearAllCommittees = () => {
    if (!isDivisionHead) {
      globalShowAlert('عذراً، صلاحية تصفير ومسح اللجان محصورة حصراً بالسيد مسؤول الشعبة والإدارة العليا.', 'error');
      return;
    }
    globalShowConfirm(
      'هل أنت متأكد من مسح وتصفير كافة سجلات اللجان الحالية نهائياً من قاعدة البيانات لمنع التكرار؟',
      async () => {
        try {
          const oldSnap = await getDocs(collection(db, 'committees'));
          const delPromises: Promise<any>[] = [];
          for (const oldDoc of oldSnap.docs) {
            const actsSnap = await getDocs(collection(db, `committees/${oldDoc.id}/actions`));
            actsSnap.forEach(aDoc => delPromises.push(deleteDoc(doc(db, `committees/${oldDoc.id}/actions`, aDoc.id))));
            delPromises.push(deleteDoc(doc(db, 'committees', oldDoc.id)));
          }
          await Promise.all(delPromises);
          globalShowAlert('تم تصفير ومسح كافة سجلات اللجان بنجاح.', 'success');
        } catch (err) {
          console.error(err);
          globalShowAlert('حدث خطأ أثناء مسح السجلات', 'error');
        }
      }
    );
  };

  useEffect(() => {
    const unsub = onSnapshot(query(collection(db, 'committees'), orderBy('adminOrderDate', 'desc')), (s) => setCommittees(s.docs.map(d => ({ id: d.id, ...d.data() }))));
    return () => unsub();
  }, []);

  useEffect(() => {
      const fetchActionsCount = async () => {
          const countMap: Record<string, number> = {};
          for (const c of committees) {
              const actsSnap = await getDocs(collection(db, `committees/${c.id}/actions`));
              countMap[c.id] = actsSnap.size;
          }
          setActionsCount(countMap);
      };
      if (committees.length > 0) {
          fetchActionsCount();
      }
  }, [committees]);

  useEffect(() => {
    if (!selectedCommittee) return;
    const unsub = onSnapshot(collection(db, `committees/${selectedCommittee.id}/actions`), (s) => {
      const acts = s.docs.map(d => ({ id: d.id, ...d.data() } as any)); acts.sort((a: any, b: any) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()); setActions(acts);
    });
    return () => unsub();
  }, [selectedCommittee]);

  useEffect(() => {
      setCurrentPage(1);
  }, [searchQuery, filterStatus, commMonthFilter, rowsPerPage]);

  useEffect(() => {
      const lastExportDate = localStorage.getItem('lastCommitteeExportDate');
      if (lastExportDate !== getTodaySafe()) {
          setShowExportReminder(true);
      }
  }, []);

  const printEscape = (value: any) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const handlePrint = () => {
    const reportTitle = commMonthFilter ? `تقرير اللجان - ${commMonthFilter}` : `تقرير اللجان لكافة الفترات`;
    
    const htmlRows = filteredCommittees.map((c, i) => `
      <tr>
          <td>${i+1}</td>
          <td><span class="font-bold">${printEscape(c.adminOrderNumber)}</span><br/><span class="text-xs">في ${printEscape(formatDateSafe(c.adminOrderDate))}</span></td>
          <td>${printEscape(c.headName)}</td>
          <td>${printEscape(c.type || '-')}</td>
          <td style="white-space: pre-wrap; text-align: right;">${printEscape(c.latestAction?.issues || '-')}</td>
          <td>${printEscape(c.latestAction?.issueAdminOrder || '-')}</td>
          <td style="white-space: pre-wrap; text-align: right;">${printEscape(c.latestAction?.latestActions || '-')}</td>
          <td class="font-bold">${printEscape(c.latestAction?.investigationStatus || '-')}</td>
          <td style="white-space: pre-wrap;">${printEscape(c.latestAction?.notes || '-')}</td>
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
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid black !important; padding: 6px; text-align: center; vertical-align: middle; word-wrap: break-word; }
    th { background-color: #e5e7eb !important; font-weight: bold; }
    .font-bold { font-weight: bold; }
    .text-xs { font-size: 10px; }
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
        <th style="width:12%">رقم الامر وتاريخه</th>
        <th style="width:15%">رئيس اللجنة ومقر عمله</th>
        <th style="width:8%">النوع</th>
        <th style="width:20%">القضايا</th>
        <th style="width:12%">امر القضايا</th>
        <th style="width:15%">اخر الاجراءات</th>
        <th style="width:7%">الحالة</th>
        <th style="width:8%">الملاحظات</th>
      </tr>
    </thead>
    <tbody>
      ${htmlRows}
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

  const handleExportExcel = () => {
      const exportPeriod = commMonthFilter ? commMonthFilter : 'لكافة_الفترات';
      const fileName = `ارشيف_اللجان_${exportPeriod}.xls`;
      
      let tableHTML = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
            <meta charset="utf-8">
            <style>
                table { border-collapse: collapse; width: 100%; direction: rtl; font-family: 'Arial', sans-serif; }
                th { background-color: #e2e8f0; color: black; border: 1px solid black; padding: 10px; font-size: 14px; font-weight: bold; text-align: center; }
                td { border: 1px solid black; padding: 8px; font-size: 12px; text-align: center; vertical-align: top; white-space: pre-wrap; }
                .text-right { text-align: right; }
            </style>
        </head>
        <body dir="rtl">
            <table>
                <thead>
                    <tr>
                        <th>ت</th>
                        <th>رقم الامر الاداري بتشكيل اللجنة وتاريخه</th>
                        <th>رئيس اللجنة ومقر عمله</th>
                        <th>دائمية/تحقيقية</th>
                        <th>القضايا</th>
                        <th>رقم وتاريخ الامر الاداري للقضايا</th>
                        <th>اخر الاجراءات</th>
                        <th>منجز/ قيد التحقيق</th>
                        <th>الملاحظات</th>
                    </tr>
                </thead>
                <tbody>
      `;

      filteredCommittees.forEach((c: any, i: number) => {
          const effStatus = getEffectiveStatus(c);
          const statusText = effStatus === 'completed' ? 'منجز' : effStatus === 'delayed' ? 'متأخر' : effStatus === 'under-approval' ? 'قيد المصادقة' : 'قيد التحقيق';
          
          tableHTML += `
              <tr>
                  <td>${i + 1}</td>
                  <td>${c.adminOrderNumber}<br/>في ${formatDateSafe(c.adminOrderDate)}</td>
                  <td>${c.headName}<br/>${c.workplace}</td>
                  <td>${c.type === 'دائمية' ? c.name : c.type}</td>
                  <td class="text-right">${c.latestAction?.issues || '-'}</td>
                  <td>${c.latestAction?.issueAdminOrder || '-'}</td>
                  <td class="text-right">${c.latestAction?.latestActions || '-'}</td>
                  <td>${statusText}</td>
                  <td>${c.description || '-'}</td>
              </tr>
          `;
      });

      tableHTML += `</tbody></table></body></html>`;

      const blob = new Blob([tableHTML], { type: 'application/vnd.ms-excel' });
      const link = document.createElement("a");
      const url = URL.createObjectURL(blob);
      link.setAttribute("href", url);
      link.setAttribute("download", fileName);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      localStorage.setItem('lastCommitteeExportDate', getTodaySafe());
      setShowExportReminder(false);
      showToast('تم تصدير الإكسل بنجاح', 'success');
  };

  const showToast = (message: string, type: 'success' | 'error') => {
      setToastMessage({ message, type });
      setTimeout(() => setToastMessage(null), 3000);
  };

  const toggleFilter = (status: string) => {
      if (filterStatus === status) { setFilterStatus('all'); } else { setFilterStatus(status); }
  };

  const filteredCommittees = useMemo(() => safeArray(committees).filter(c => {
      const matchesSearch = 
        safeStringIncludes(c.name, searchQuery) || 
        safeStringIncludes(c.adminOrderNumber, searchQuery) || 
        safeStringIncludes(c.headName, searchQuery) || 
        safeStringIncludes(c.workplace, searchQuery);
        
      const effStatus = getEffectiveStatus(c);
      
      let matchesStatus = false;
      if (filterStatus === 'all') matchesStatus = true;
      else if (filterStatus === 'pending') matchesStatus = (effStatus === 'in-progress' || effStatus === 'delayed');
      else matchesStatus = (effStatus === filterStatus);
      
      let matchesMonth = true;
      if (commMonthFilter !== '') {
          if (effStatus === 'completed') {
              const updateDate = c.latestAction?.timestamp || c.updatedAt || c.adminOrderDate || '';
              matchesMonth = updateDate.startsWith(commMonthFilter);
          } else {
              matchesMonth = true; 
          }
      }
      return matchesSearch && matchesStatus && matchesMonth;
  }), [committees, searchQuery, filterStatus, commMonthFilter]);

  const indexOfLastRow = currentPage * rowsPerPage;
  const indexOfFirstRow = indexOfLastRow - rowsPerPage;
  const currentRows = filteredCommittees.slice(indexOfFirstRow, indexOfLastRow);
  const totalPages = Math.max(1, Math.ceil(filteredCommittees.length / rowsPerPage));

  const stats = useMemo(() => {
    let inProgress = 0, completed = 0, delayed = 0, underApproval = 0; let validCount = 0;
    filteredCommittees.forEach(c => { 
        if (!c) return; validCount++; 
        const s = getEffectiveStatus(c); 
        if (s === 'in-progress') inProgress++; 
        else if (s === 'under-approval') underApproval++;
        else if (s === 'completed') completed++;
        else delayed++; 
    });
    return { total: validCount, inProgress, underApproval, completed, delayed };
  }, [filteredCommittees]);

  const committeesChartData = [
    { name: 'قيد التحقيق', value: stats.inProgress, color: '#f59e0b' },
    { name: 'قيد المصادقة', value: stats.underApproval, color: '#0ea5e9' },
    { name: 'منجزة', value: stats.completed, color: '#10b981' },
    { name: 'متأخرة', value: stats.delayed, color: '#ef4444' }
  ];

  const workplaceChartData = useMemo(() => {
      const wpCount: Record<string, number> = {};
      filteredCommittees.forEach(c => {
          if (c.workplace && getEffectiveStatus(c) !== 'completed') { wpCount[c.workplace] = (wpCount[c.workplace] || 0) + 1; }
      });
      return Object.entries(wpCount).map(([name, count]) => ({ name: name.replace('قسم التنسيق والمتابعة المركزي - ', '').replace('هيأة توزيع ', ''), 'لجان مفتوحة': count })).sort((a: any, b: any) => b['لجان مفتوحة'] - a['لجان مفتوحة']).slice(0, 10);
  }, [filteredCommittees]);

  const deduplicateCommittees = (arr: any[]) => {
      const seen = new Set();
      return arr.filter(c => {
          const key = `${c.adminOrderNumber}-${c.headName}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
      });
  };

  const delayedCommittees = useMemo(() => {
      const delayed = safeArray(committees).filter(c => getEffectiveStatus(c) === 'delayed');
      return deduplicateCommittees(delayed);
  }, [committees]);

  const urgentCommittees = useMemo(() => {
      const urgent = safeArray(committees).filter(c => {
          const s = getEffectiveStatus(c);
          if (s === 'completed' || s === 'under-approval' || !c.endDate) return false;
          const end = new Date(c.endDate).getTime();
          const today = new Date().getTime();
          const diffDays = Math.ceil((end - today) / (1000 * 60 * 60 * 24));
          return diffDays >= 0 && diffDays <= 3; 
      });
      return deduplicateCommittees(urgent);
  }, [committees]);

  const currentPeriodText = commMonthFilter ? formatMonthYear(commMonthFilter) : 'لكافة الفترات';
  const uniqueComms = Array.from(new Set(safeArray(committees).map(c => c.name))).filter(Boolean);
  const uniqueHeads = Array.from(new Set(safeArray(committees).map(c => c.headName))).filter(Boolean);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <AnimatePresence>
          {toastMessage && (
              <motion.div 
                  initial={{ opacity: 0, y: -50 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -50 }}
                  className={`fixed top-4 left-1/2 -translate-x-1/2 z-[300] px-6 py-3 rounded-xl shadow-2xl font-bold flex items-center gap-3 ${toastMessage.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'}`}
              >
                  {toastMessage.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
                  {toastMessage.message}
              </motion.div>
          )}
      </AnimatePresence>


      <datalist id="comm-names">{uniqueComms.map((n: any, i: number) => <option key={i} value={n} />)}</datalist>
      <datalist id="comm-heads">{uniqueHeads.map((n: any, i: number) => <option key={i} value={n} />)}</datalist>

      {!selectedCommittee ? (
      <>
        {showExportReminder && canEditComms && (
            <div className="bg-amber-500/20 border border-amber-500/50 p-4 rounded-2xl flex items-center justify-between print:hidden mb-4 shadow-lg shadow-amber-500/10">
                <div className="flex items-center gap-3">
                    <div className="bg-amber-500/20 p-2 rounded-full animate-bounce"><Archive className="w-5 h-5 text-amber-500" /></div>
                    <div>
                        <h4 className="text-amber-500 font-black text-sm">تنبيه أرشفة يومي!</h4>
                        <p className="text-xs text-slate-300 font-bold">لم تقم بحفظ نسخة احتياطية (Excel) للجان هذا اليوم. يرجى الحفظ لتأمين البيانات.</p>
                    </div>
                </div>
                <button onClick={handleExportExcel} className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-black text-xs flex items-center gap-2 transition-all">
                    <Download className="w-4 h-4"/> تحميل الإكسل الآن
                </button>
            </div>
        )}

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4 print:hidden bg-white/60 dark:bg-[#0a0f1c]/60 p-3 sm:p-4 rounded-2xl sm:rounded-3xl border border-slate-200/50 dark:border-slate-700/50 shadow-md">
           <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><Users className="w-5 h-5 text-cyan-400"/> إدارة اللجان والتقارير</h3>
           <div className="flex flex-wrap gap-2">
              <div className="relative flex items-center">
                  <span className="absolute right-3 text-xs text-slate-400 font-bold pointer-events-none">تحديد فترة:</span>
                  <input type="month" value={commMonthFilter} onChange={(e)=>setCommMonthFilter(e.target.value)} className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl pl-3 pr-20 py-2 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 w-44" />
                  {commMonthFilter && <button onClick={()=>setCommMonthFilter('')} className="absolute left-2 text-rose-400 hover:text-rose-300"><X className="w-4 h-4"/></button>}
              </div>
              <select value={filterStatus} onChange={(e)=>setFilterStatus(e.target.value)} className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 w-40">
                  <option value="all">كل الحالات</option>
                  <option value="in-progress">قيد التحقيق</option>
                  <option value="under-approval">قيد المصادقة</option>
                  <option value="completed">منجزة</option>
                  <option value="pending">قيد التحقيق / متأخرة</option>
              </select>
              <input type="text" placeholder="بحث بالاسم، الجهة، القرار..." value={searchQuery} onChange={(e)=>setSearchQuery(e.target.value)} className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 w-48 sm:w-auto" />
              <input
                ref={committeesFileRef}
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
                title="تنزيل نموذج إكسل فارغ لإدخال اللجان"
              >
                <FileDown className="w-4 h-4"/> تنزيل نموذج إكسل فارغ
              </button>
              {canEditComms && (
                <button
                  type="button"
                  onClick={() => committeesFileRef.current?.click()}
                  className="px-3.5 py-2 bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-600/30 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                  title="استيراد لجان من ملف إكسل مملوء بالمعلومات (اعتماد أحدث شيت واستبدال القديم لمنع التكرار)"
                >
                  <Upload className="w-4 h-4"/> استيراد إكسل (اعتماد أحدث شيت)
                </button>
              )}
              {isDivisionHead && (
                <button
                  type="button"
                  onClick={handleClearAllCommittees}
                  className="px-3 py-2 bg-rose-600/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 hover:bg-rose-600/30 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                  title="مسح وتصفير كافة سجلات اللجان من قاعدة البيانات (صلاحية مسؤول الشعبة حصراً)"
                >
                  <Trash2 className="w-4 h-4"/> تصفير اللجان
                </button>
              )}
              <button onClick={handleExportExcel} className="px-4 py-2.5 bg-amber-600 text-white rounded-xl font-black text-sm flex items-center gap-2 hover:bg-amber-500 shadow-lg"><Download className="w-4 h-4"/> إكسل</button>
              <button onClick={handlePrint} className="px-4 py-2.5 bg-slate-700 text-slate-800 dark:text-white rounded-xl font-black text-sm flex items-center gap-2 hover:bg-slate-600 shadow-lg"><Printer className="w-4 h-4"/> طباعة</button>
              {canEditComms && <button onClick={() => { setEditingItem(null); setCNameInput(''); setCHeadInput(''); setShowCommitteeForm(true); }} className="px-4 py-2.5 bg-cyan-600 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg hover:bg-cyan-500"><Plus className="w-4 h-4"/> لجنة جديدة</button>}
           </div>
        </div>

        {delayedCommittees.length > 0 && (
            <div className="bg-gradient-to-r from-red-600/20 to-red-900/20 border border-red-500/50 p-4 rounded-2xl flex items-start gap-4 print:hidden mb-4 shadow-lg shadow-red-500/10">
                <div className="bg-red-500/20 p-2 rounded-full animate-pulse"><AlertCircle className="w-6 h-6 text-red-500" /></div>
                <div>
                    <h4 className="text-red-500 font-black text-lg mb-1 flex items-center gap-2">تحذير! <span className="text-xs bg-red-500 text-white px-2 py-0.5 rounded-full">لجان تجاوزت المدة القانونية (متأخرة)</span></h4>
                    <ul className="list-disc list-inside text-sm text-slate-300 font-bold mt-2 space-y-1">
                        {delayedCommittees.map((c: any) => <li key={c.id}>اللجنة برئاسة <span className="text-red-400">{c.headName}</span> (أمر: {c.adminOrderNumber}) - انتهت المدة في: {formatDateSafe(c.endDate)}</li>)}
                    </ul>
                </div>
            </div>
        )}

        {urgentCommittees.length > 0 && (
            <div className="bg-gradient-to-r from-rose-600/20 to-rose-900/20 border border-rose-500/50 p-4 rounded-2xl flex items-start gap-4 print:hidden mb-6 shadow-lg shadow-rose-500/10">
                <div className="bg-rose-500/20 p-2 rounded-full animate-pulse"><BellRing className="w-6 h-6 text-rose-500" /></div>
                <div>
                    <h4 className="text-rose-500 font-black text-lg mb-1 flex items-center gap-2">تنبيه إداري عاجل! <span className="text-xs bg-rose-500 text-white px-2 py-0.5 rounded-full">لجان تقترب من انتهاء المدة القانونية (3 أيام أو أقل)</span></h4>
                    <ul className="list-disc list-inside text-sm text-slate-300 font-bold mt-2 space-y-1">
                        {urgentCommittees.map((c: any) => <li key={c.id}>اللجنة برئاسة <span className="text-rose-400">{c.headName}</span> (أمر: {c.adminOrderNumber}) - تنتهي في: {formatDateSafe(c.endDate)}</li>)}
                    </ul>
                </div>
            </div>
        )}

        <div className="bg-white rounded-[2.5rem] p-6 shadow-xl border border-slate-200 mb-6 interactive-dashboard print:hidden">
            <div className="text-center mb-8 border-b border-slate-100 pb-4">
                <h2 className="text-2xl font-black text-slate-800">لوحة متابعة اللجان التحقيقية والقضايا الإدارية</h2>
                <p className="text-cyan-600 font-bold mt-1 text-sm">{currentPeriodText}</p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-6 mb-8">
                <div onClick={() => toggleFilter('completed')} className={`cursor-pointer bg-gradient-to-l from-emerald-500 to-emerald-400 rounded-[2rem] p-5 text-slate-800 dark:text-white shadow-lg shadow-emerald-500/30 relative overflow-hidden flex items-center h-32 hover:scale-[1.02] transition-all ${filterStatus === 'completed' ? 'ring-4 ring-emerald-300 ring-offset-2 ring-offset-slate-50' : ''}`}>
                    <div className="flex-1 relative z-10"><h3 className="font-black text-xl mb-1 drop-shadow-md">قضايا منجزة</h3><p className="text-[10px] font-bold opacity-90 leading-tight max-w-[85%]">تم إغلاق ملفات التحقيق واستكمال كافة الإجراءات.</p></div>
                    <div className="w-14 h-14 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0 relative z-10"><CheckCircle2 className="w-8 h-8 text-slate-800 dark:text-white" /></div>
                    <div className="absolute -left-2 -bottom-6 text-8xl font-black text-slate-800 dark:text-white/20 z-0">{stats.completed}</div>
                </div>
                
                <div onClick={() => toggleFilter('under-approval')} className={`cursor-pointer bg-gradient-to-l from-amber-500 to-amber-400 rounded-[2rem] p-5 text-slate-800 dark:text-white shadow-lg shadow-amber-500/30 relative overflow-hidden flex items-center h-32 hover:scale-[1.02] transition-all ${filterStatus === 'under-approval' ? 'ring-4 ring-amber-300 ring-offset-2 ring-offset-slate-50' : ''}`}>
                    <div className="flex-1 relative z-10"><h3 className="font-black text-xl mb-1 drop-shadow-md">قضايا قيد المصادقة</h3><p className="text-[10px] font-bold opacity-90 leading-tight max-w-[85%]">مرحلة تلي رفع التوصيات النهائية إلى الجهات العليا.</p></div>
                    <div className="w-14 h-14 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0 relative z-10"><FileText className="w-8 h-8 text-slate-800 dark:text-white" /></div>
                    <div className="absolute -left-2 -bottom-6 text-8xl font-black text-slate-800 dark:text-white/20 z-0">{stats.underApproval}</div>
                </div>

                <div onClick={() => toggleFilter('pending')} className={`cursor-pointer bg-gradient-to-l from-rose-500 to-rose-400 rounded-[2rem] p-5 text-slate-800 dark:text-white shadow-lg shadow-rose-500/30 relative overflow-hidden flex items-center h-32 hover:scale-[1.02] transition-all ${filterStatus === 'pending' ? 'ring-4 ring-rose-300 ring-offset-2 ring-offset-slate-50' : ''}`}>
                    <div className="flex-1 relative z-10"><h3 className="font-black text-xl mb-1 drop-shadow-md">قضايا قيد التحقيق/متأخرة</h3><p className="text-[10px] font-bold opacity-90 leading-tight max-w-[85%]">تشمل اللجان التي لا تزال في طور جمع الأدلة.</p></div>
                    <div className="w-14 h-14 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0 relative z-10"><Search className="w-8 h-8 text-slate-800 dark:text-white" /></div>
                    <div className="absolute -left-2 -bottom-6 text-8xl font-black text-slate-800 dark:text-white/20 z-0">{stats.inProgress + stats.delayed}</div>
                </div>
            </div>

            <div className="bg-slate-50 p-4 rounded-[2rem] border border-slate-200 flex flex-col lg:flex-row items-center gap-6 mb-8 shadow-sm">
                <div className="lg:w-1/4 text-center border-b lg:border-b-0 lg:border-l border-slate-300 pb-4 lg:pb-0">
                    <h4 className="font-black text-slate-800 text-xl leading-tight">تصنيف القضايا<br/>والمواضيع</h4>
                </div>
                <div className="lg:w-3/4 grid grid-cols-2 sm:grid-cols-3 gap-6">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 sm:w-12 sm:h-12 bg-cyan-100 text-cyan-600 rounded-full flex items-center justify-center flex-shrink-0"><FileText className="w-6 h-6"/></div>
                        <div><h5 className="font-black text-sm text-slate-800">الشكاوى والتظلمات</h5><p className="text-[10px] font-bold text-slate-500 leading-tight mt-1">تتخصص بدراسة تظلمات الموظفين والقرارات الإدارية.</p></div>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 sm:w-12 sm:h-12 bg-purple-100 text-purple-600 rounded-full flex items-center justify-center flex-shrink-0"><Layers className="w-6 h-6"/></div>
                        <div><h5 className="font-black text-sm text-slate-800">العقود والاتفاقيات</h5><p className="text-[10px] font-bold text-slate-500 leading-tight mt-1">مراجعة وتجديد العقود وإنشاء الأبنية والمنشآت.</p></div>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 sm:w-12 sm:h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center flex-shrink-0"><Zap className="w-6 h-6"/></div>
                        <div><h5 className="font-black text-sm text-slate-800">المنتجات والطاقة</h5><p className="text-[10px] font-bold text-slate-500 leading-tight mt-1">قضايا المنتجات النفطية في المستودعات والمحطات.</p></div>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-2 gap-6 pt-6 border-t border-slate-200">
                 <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200">
                    <h4 className="font-black text-slate-700 mb-2 text-center text-sm">التوزيع الإحصائي للحالة</h4>
                    {/* تعديل الهوامش لمنع اختفاء الكلمات في المخطط */}
                    <ResponsiveContainer width="100%" height={260}>
                       <PieChart margin={{ top: 20, right: 50, bottom: 20, left: 50 }}>
                          <Pie data={committeesChartData} cx="50%" cy="50%" innerRadius={45} outerRadius={70} paddingAngle={5} dataKey="value" stroke="none" label={renderScreenLabel}>
                             {committeesChartData.map((entry: any, index: number) => <Cell key={`pie-${index}`} fill={entry.color} />)}
                          </Pie>
                          <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #cbd5e1' }} itemStyle={{ color: '#0f172a', fontWeight: 'bold' }} />
                          <Legend verticalAlign="bottom" height={30} wrapperStyle={{ fontWeight: 'bold', fontSize: '11px', color: '#334155' }} />
                       </PieChart>
                    </ResponsiveContainer>
                 </div>
                 <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200">
                    <h4 className="font-black text-slate-700 mb-4 text-center text-sm">اللجان المفتوحة حسب الجهة</h4>
                    <ResponsiveContainer width="100%" height={200}>
                       <BarChart data={workplaceChartData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" />
                          <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 'bold', fill: 'black' }} angle={-25} textAnchor="end" interval={0} />
                          <YAxis tick={{ fontSize: 10, fontWeight: 'bold', fill: 'black' }} allowDecimals={false} />
                          <Tooltip cursor={{ fill: '#f1f5f9' }} contentStyle={{ borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 'bold' }} />
                          <Bar dataKey="لجان مفتوحة" fill="#0ea5e9" radius={[4, 4, 0, 0]} barSize={25} />
                       </BarChart>
                    </ResponsiveContainer>
                 </div>
            </div>
        </div>

        {/* إزالة كود pageBreakBefore="always" لبدء الطباعة من الصفحة الأولى مباشرة */}
        <div className="text-center hidden print:block mb-4 mt-4">
            <h2 className="text-xl font-black mb-1">قسم التنسيق والمتابعة المركزي - شعبة المتابعة اللوجستية</h2>
            <h3 className="text-lg font-bold">الموقف التفصيلي للجان (التحقيقية والدائمية) {commMonthFilter ? `- ${commMonthFilter}` : ''}</h3>
        </div>

        <div className="print-wrapper overflow-x-auto custom-scrollbar bg-white/80 dark:bg-[#0a0f1c]/80 rounded-[2rem] border border-slate-300/60 dark:border-slate-600/60 print:border-none shadow-2xl print:shadow-none print:bg-white print:overflow-visible">
           <table className="w-full text-center text-sm print-com-table min-w-[1600px] print:min-w-0">
              <thead><tr className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white print:bg-gray-200 print:text-black">
                 <th className="p-3 border border-slate-200 dark:border-slate-700 col-1">ت</th>
                 <th className="p-3 border border-slate-200 dark:border-slate-700 col-2">رقم الامر الاداري<br/>بتشكيل اللجنة وتاريخه</th>
                 <th className="p-3 border border-slate-200 dark:border-slate-700 col-3">رئيس اللجنة ومقر عمله</th>
                 <th className="p-3 border border-slate-200 dark:border-slate-700 col-4">دائمية/تحقيقية</th>
                 <th className="p-3 border border-slate-200 dark:border-slate-700 col-5">القضايا</th>
                 <th className="p-3 border border-slate-200 dark:border-slate-700 col-6">رقم وتاريخ الامر<br/>الاداري للقضايا</th>
                 <th className="p-3 border border-slate-200 dark:border-slate-700 col-7">اخر الاجراءات</th>
                 <th className="p-3 border border-slate-200 dark:border-slate-700 col-8">منجز/ قيد التحقيق</th>
                 <th className="p-3 border border-slate-200 dark:border-slate-700 col-9">الملاحظات</th>
                 <th className="p-3 border border-slate-200 dark:border-slate-700 print:hidden">إدارة</th>
              </tr></thead>
              
              <tbody className="font-bold text-slate-300 divide-y divide-slate-700/50 print:hidden">
                 {currentRows.length === 0 ? <tr><td colSpan={10} className="p-10 text-center text-slate-500">لا توجد لجان مطابقة للفترة المحددة.</td></tr> : currentRows.map((c: any, i: number) => {
                     const effStatus = getEffectiveStatus(c);
                     const rowColor = effStatus === 'delayed' ? 'bg-red-950/40' : 'hover:bg-slate-900/50';
                     const needsAlert = needsActionAlert(c);
                     const absoluteIndex = indexOfFirstRow + i + 1;
                     
                     return (
                        <tr key={c.id} className={`${rowColor} transition-colors group cursor-default`} title={`الملاحظات: ${c.description || 'لا توجد'}`}>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50">{absoluteIndex}</td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50">{c.adminOrderNumber}<br/><span className="text-xs text-slate-500">في {formatDateSafe(c.adminOrderDate)}</span></td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 text-cyan-300">{c.headName}<br/><span className="text-xs text-slate-400">/ {c.workplace}</span></td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 text-[11px] leading-relaxed whitespace-pre-wrap">
                               {c.type === 'دائمية' ? c.name : c.type}
                               {effStatus === 'delayed' && <div className="mt-1"><span className="bg-rose-600 text-white px-2 py-0.5 rounded-full text-[9px] font-black animate-pulse shadow-[0_0_8px_rgba(225,29,72,0.6)]">تجاوزت المدة القانونية!</span></div>}
                           </td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 text-right whitespace-pre-wrap text-[11px] leading-[1.8]">{c.latestAction?.issues || '-'}</td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 text-[11px] whitespace-pre-wrap">{c.latestAction?.issueAdminOrder || '-'}</td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 text-right whitespace-pre-wrap text-[11px] leading-[1.8] text-emerald-300">
                               {c.latestAction?.latestActions || '-'}
                               {needsAlert && <div className="mt-2 inline-block px-2 py-0.5 bg-rose-500/20 text-rose-400 border border-rose-500/30 rounded text-[9px] font-black animate-pulse">مضت 5 أيام دون إجراء!</div>}
                           </td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50">
                               <span className={`text-[11px] font-black ${effStatus === 'completed' ? 'text-emerald-400' : effStatus === 'delayed' ? 'text-rose-400' : effStatus === 'under-approval' ? 'text-blue-400' : 'text-amber-400'}`}>
                                 {effStatus === 'completed' ? 'منجز' : effStatus === 'delayed' ? 'متأخر' : effStatus === 'under-approval' ? 'قيد المصادقة' : 'قيد التحقيق'}
                               </span>
                           </td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 text-[10px] whitespace-pre-wrap text-slate-400">
                               {c.description ? (c.description.length > 30 ? c.description.substring(0,30) + '...' : c.description) : '-'}
                           </td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 print:hidden">
                               <div className="flex flex-col gap-2">
                                  <button onClick={() => setSelectedCommittee(c)} className="p-1.5 bg-indigo-500/20 text-indigo-400 rounded hover:bg-indigo-600 hover:text-white text-xs relative border border-indigo-500/30 transition-all flex justify-center items-center gap-1">
                                      الجلسات <span className="bg-indigo-600 text-white rounded-full w-4 h-4 flex items-center justify-center text-[9px]">{actionsCount[c.id] || 0}</span>
                                  </button>
                                  {canEditComms && <button onClick={() => { setEditingItem(c); setCNameInput(c.name||''); setCHeadInput(c.headName||''); setShowCommitteeForm(true); }} className="p-1.5 bg-sky-500/20 text-sky-400 rounded hover:bg-sky-600 hover:text-slate-800 dark:text-white text-xs transition-all border border-sky-500/30">تعديل</button>}
                               </div>
                           </td>
                        </tr>
                     )
                 })}
              </tbody>

              <tbody className="font-bold text-black divide-y divide-slate-700/50 hidden print:table-row-group">
                 {filteredCommittees.map((c: any, i: number) => {
                     const effStatus = getEffectiveStatus(c);
                     const rowColor = effStatus === 'delayed' ? 'print:bg-red-50' : 'print:bg-white';
                     return (
                        <tr key={`print-${c.id}`} className={rowColor}>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 print:border-black">{i+1}</td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 print:border-black">{c.adminOrderNumber}<br/><span className="text-xs print:text-black">في {formatDateSafe(c.adminOrderDate)}</span></td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 print:border-black print:text-black">{c.headName}<br/><span className="text-xs print:text-black">/ {c.workplace}</span></td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 print:border-black text-[11px] leading-relaxed whitespace-pre-wrap">
                               {c.type === 'دائمية' ? c.name : c.type}
                               {effStatus === 'delayed' && <div className="mt-1"><span className="text-rose-700 text-[9px] font-black">متأخرة!</span></div>}
                           </td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 print:border-black text-right whitespace-pre-wrap text-[11px] leading-[1.8]">{c.latestAction?.issues || '-'}</td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 print:border-black text-[11px] whitespace-pre-wrap">{c.latestAction?.issueAdminOrder || '-'}</td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 print:border-black text-right whitespace-pre-wrap text-[11px] leading-[1.8] print:text-black">{c.latestAction?.latestActions || '-'}</td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 print:border-black">
                               <span className={`text-[11px] font-black ${effStatus === 'completed' ? 'print:text-emerald-700' : effStatus === 'delayed' ? 'print:text-rose-700' : effStatus === 'under-approval' ? 'print:text-blue-700' : 'print:text-amber-700'}`}>{effStatus === 'completed' ? 'منجز' : effStatus === 'delayed' ? 'متأخر' : effStatus === 'under-approval' ? 'قيد المصادقة' : 'قيد التحقيق'}</span>
                           </td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 print:border-black text-[10px] whitespace-pre-wrap">{c.description || '-'}</td>
                           <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 print:hidden"></td>
                        </tr>
                     )
                 })}
              </tbody>
           </table>
        </div>

        {filteredCommittees.length > 0 && (
            <div className="flex flex-col sm:flex-row justify-between items-center mt-4 print:hidden bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50 gap-4">
                <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-slate-400">عرض:</span>
                    <select value={rowsPerPage} onChange={(e) => setRowsPerPage(Number(e.target.value))} className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500">
                        <option value={10}>10</option><option value={30}>30</option><option value={50}>50</option><option value={100}>100</option>
                    </select>
                    <span className="text-sm font-bold text-slate-400">من أصل {filteredCommittees.length} سجل</span>
                </div>
                <div className="flex items-center gap-4">
                    <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="p-2 rounded-lg border border-slate-300 dark:border-slate-600 disabled:opacity-50 hover:bg-slate-700 text-slate-800 dark:text-white transition-colors"><ChevronRight className="w-5 h-5" /></button>
                    <span className="text-sm font-bold text-slate-300">صفحة <span className="text-cyan-400">{currentPage}</span> من {totalPages}</span>
                    <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="p-2 rounded-lg border border-slate-300 dark:border-slate-600 disabled:opacity-50 hover:bg-slate-700 text-slate-800 dark:text-white transition-colors"><ChevronLeft className="w-5 h-5" /></button>
                </div>
            </div>
        )}

        <div className="hidden print:flex print:flex-col items-center justify-center print-charts-container" style={{ pageBreakBefore: 'always', minHeight: '100vh' }}>
           <h3 className="text-3xl font-black mb-12 text-center border-b-4 border-black pb-4 w-full">الملخص الإحصائي والرسوم البيانية للجان - {currentPeriodText}</h3>
           
           <div className="flex flex-row justify-around items-center w-full mb-16 gap-8">
               <div className="flex-1 border-4 border-black rounded-3xl p-8 text-center bg-gray-50">
                   <h4 className="font-black text-2xl mb-4">قضايا منجزة</h4>
                   <div className="text-6xl font-black text-emerald-700">{stats.completed}</div>
               </div>
               <div className="flex-1 border-4 border-black rounded-3xl p-8 text-center bg-gray-50">
                   <h4 className="font-black text-2xl mb-4">قيد المصادقة</h4>
                   <div className="text-6xl font-black text-blue-700">{stats.underApproval}</div>
               </div>
               <div className="flex-1 border-4 border-black rounded-3xl p-8 text-center bg-gray-50">
                   <h4 className="font-black text-2xl mb-4">قيد التحقيق / متأخرة</h4>
                   <div className="text-6xl font-black text-rose-700">{stats.inProgress + stats.delayed}</div>
               </div>
           </div>

           <div className="flex flex-col items-center justify-center w-full gap-16">
              <div className="w-full flex flex-col items-center">
                 <h4 className="font-bold text-xl mb-6 text-center bg-gray-200 px-6 py-2 rounded-full border border-black">التوزيع الإحصائي للحالة</h4>
                 <PieChart width={600} height={400} margin={{ top: 30, right: 100, bottom: 30, left: 100 }}>
                    <Pie data={committeesChartData} cx="50%" cy="50%" innerRadius={80} outerRadius={130} paddingAngle={5} dataKey="value" labelLine={{ stroke: 'black', strokeWidth: 2 }} label={renderPrintLabel}>
                       {committeesChartData.map((entry: any, index: number) => <Cell key={`pie-p-${index}`} fill={entry.color} />)}
                    </Pie>
                 </PieChart>
              </div>
              <div className="w-full flex flex-col items-center mt-10">
                 <h4 className="font-bold text-xl mb-6 text-center bg-gray-200 px-6 py-2 rounded-full border border-black">اللجان المفتوحة حسب الجهة</h4>
                 <BarChart width={800} height={400} data={workplaceChartData} margin={{ top: 20, right: 20, left: -20, bottom: 40 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" />
                    <XAxis dataKey="name" tick={{ fontSize: 14, fontWeight: 'bold', fill: 'black' }} angle={-25} textAnchor="end" interval={0} />
                    <YAxis tick={{ fontSize: 14, fontWeight: 'bold', fill: 'black' }} allowDecimals={false} />
                    <Bar dataKey="لجان مفتوحة" fill="#0ea5e9" radius={[8, 8, 0, 0]} barSize={50} label={{ position: 'top', fontWeight: 'bold', fill: 'black', fontSize: 16 }} />
                 </BarChart>
              </div>
           </div>
        </div>

      </>
      ) : (
         <div className="space-y-6 animate-in fade-in">
            <div className="flex justify-between items-center bg-white/80 dark:bg-[#0a0f1c]/80 p-4 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 print:hidden">
               <h3 className="text-xl font-black text-cyan-400">جلسات لجنة: {selectedCommittee.name}</h3>
               <div className="flex gap-2">
                  {canEditComms && <button onClick={() => { setShowActionForm(true); }} className="px-4 py-2 bg-emerald-600 text-white rounded-xl font-bold text-sm hover:bg-emerald-500">إضافة جلسة/إجراء</button>}
                  <button onClick={() => setSelectedCommittee(null)} className="px-4 py-2 bg-slate-700 text-slate-800 dark:text-white rounded-xl font-bold text-sm hover:bg-slate-600">رجوع للجان</button>
               </div>
            </div>
            <div className="space-y-4 print:hidden">
               {actions.length === 0 ? <p className="text-center text-slate-500 p-6">لا توجد جلسات مسجلة.</p> : actions.map((act: any) => (
                  <div key={act.id} className="bg-white/60 dark:bg-[#0a0f1c]/60 p-6 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 relative">
                     {canEditComms && <button onClick={async () => { globalShowConfirm('حذف الجلسة؟', async () => { await deleteDoc(doc(db, `committees/${selectedCommittee.id}/actions`, act.id)); }) }} className="absolute top-4 left-4 p-2 bg-rose-500/20 text-rose-400 rounded-lg"><Trash2 className="w-4 h-4"/></button>}
                     <h4 className="text-cyan-400 font-bold mb-2">الأمر: {act.issueAdminOrder}</h4>
                     <p className="text-sm text-slate-300 whitespace-pre-wrap mb-4"><span className="text-slate-500">القضايا:</span><br/>{act.issues}</p>
                     <p className="text-sm text-emerald-300 whitespace-pre-wrap border-t border-slate-200 dark:border-slate-700 pt-4"><span className="text-slate-500">آخر الإجراءات:</span><br/>{act.latestActions}</p>
                     <div className="mt-4 flex justify-between text-xs font-bold text-slate-400 border-t border-slate-200/50 dark:border-slate-700/50 pt-3">
                         <div className="flex items-center gap-2">
                             <span className="text-amber-400">الحالة: {act.investigationStatus}</span>
                             <span className="text-slate-500 hidden sm:inline">|</span>
                             <span className="text-slate-300 flex items-center gap-1"><Clock className="w-3 h-3"/> تم التحديث بواسطة: {act.updatedByName || 'مسؤول النظام'}</span>
                         </div>
                         <span>{formatDateSafe(act.timestamp)}</span>
                     </div>
                  </div>
               ))}
            </div>
         </div>
      )}

      <AnimatePresence>
         {showCommitteeForm && (
            <BasicModal title={editingItem ? 'تعديل بيانات اللجنة' : 'إضافة لجنة جديدة'} icon={<Users/>} color="blue" onClose={() => setShowCommitteeForm(false)} onSubmit={async (e:any) => {
               e.preventDefault(); const form = e.target;
               const d = form.duration.value; const sDate = form.adminOrderDate.value; 
               let eDate = ''; if(sDate){ const dt = new Date(sDate); dt.setMonth(dt.getMonth() + Number(d)); eDate = dt.toISOString().split('T')[0]; }
               const payload = { name: form.c_name.value, headName: form.headName.value, workplace: form.workplace.value, type: form.type.value, adminOrderNumber: form.adminOrderNumber.value, adminOrderDate: sDate, duration: d, status: form.status.value, description: form.description.value, endDate: eDate, updatedBy: user.uid, timestamp: serverTimestamp() };
               let committeeIdToUpdate = editingItem?.id;

               if(editingItem) {
                   await updateDoc(doc(db, 'committees', editingItem.id), payload);
                   showToast('تم التعديل بنجاح', 'success');
               } else { 
                   const newCommRef = await addDoc(collection(db, 'committees'), payload);
                   committeeIdToUpdate = newCommRef.id;
                   showToast('تمت إضافة اللجنة بنجاح', 'success');
               }

               const actPayload = {
                  issues: form.issues.value, 
                  issueAdminOrder: form.issueAdminOrder.value, 
                  latestActions: form.latestActions.value, 
                  investigationStatus: form.status.value, 
                  updatedByName: dbUser?.displayName || 'مسؤول النظام',
                  timestamp: new Date().toISOString() 
               };
               await addDoc(collection(db, `committees/${committeeIdToUpdate}/actions`), actPayload);
               await updateDoc(doc(db, 'committees', committeeIdToUpdate), { latestAction: actPayload });

               setShowCommitteeForm(false);
            }}>
               <div className="grid grid-cols-2 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                     <label className="text-xs text-slate-400 mb-1 block">موضوع اللجنة / اسمها (دائمية) </label>
                     <input type="text" name="c_name" list={cNameInput.length > 0 ? "comm-names" : undefined} autoComplete="off" value={cNameInput} onChange={(e)=>setCNameInput(e.target.value)} required className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500" />
                  </div>
                  <div>
                     <label className="text-xs text-slate-400 mb-1 block">رئيس اللجنة</label>
                     <input type="text" name="headName" list={cHeadInput.length > 0 ? "comm-heads" : undefined} autoComplete="off" value={cHeadInput} onChange={(e)=>setCHeadInput(e.target.value)} required className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500" />
                  </div>
                  <div>
                     <label className="text-xs text-slate-400 mb-1 block">مقر العمل</label>
                     <select name="workplace" required defaultValue={editingItem?.workplace||""} className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500">
                        <option value="" disabled>-- اختر مقر العمل --</option>
                        {DEPARTMENTS.map((d: string, i: number) => <option key={i} value={d}>{d}</option>)}
                     </select>
                  </div>
                  <div>
                     <label className="text-xs text-slate-400 mb-1 block">نوع اللجنة</label>
                     <select name="type" required defaultValue={editingItem?.type||""} className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500">
                        <option value="" disabled>-- اختر --</option>
                        <option value="تحقيقية">تحقيقية</option>
                        <option value="دائمية">دائمية</option>
                     </select>
                  </div>
                  <div>
                     <label className="text-xs text-slate-400 mb-1 block">رقم الأمر الإداري بتشكيل اللجنة</label>
                     <input type="text" name="adminOrderNumber" required defaultValue={editingItem?.adminOrderNumber||''} className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500" />
                  </div>
                  <div>
                     <label className="text-xs text-slate-400 mb-1 block">تاريخ الأمر الإداري</label>
                     <input type="date" name="adminOrderDate" required defaultValue={editingItem?.adminOrderDate||getTodaySafe()} className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-600 dark:text-slate-300 font-bold outline-none focus:border-cyan-500" />
                  </div>
                  <div>
                     <label className="text-xs text-slate-400 mb-1 block">مدة اللجنة (بالأشهر)</label>
                     <select name="duration" required defaultValue={editingItem?.duration||""} className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500">
                        <option value="" disabled>-- اختر المدة --</option>
                        <option value="1">شهر</option><option value="2">شهرين</option><option value="3">3 اشهر</option><option value="6">6 اشهر</option><option value="12">سنة</option>
                     </select>
                  </div>
                  <div className="md:col-span-2">
                     <label className="text-xs text-slate-400 mb-1 block">الحالة</label>
                     <select name="status" required defaultValue={editingItem?.status||""} className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500">
                        <option value="" disabled>-- اختر --</option>
                        <option value="in-progress">قيد التحقيق</option><option value="under-approval">قيد المصادقة</option><option value="completed">منجزة</option><option value="delayed">متأخرة</option>
                     </select>
                  </div>
                  <div className="md:col-span-2">
                     <label className="text-xs text-slate-400 mb-1 block">القضايا</label>
                     <textarea name="issues" required defaultValue={editingItem?.latestAction?.issues||''} rows={3} className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500"></textarea>
                  </div>
                  <div className="md:col-span-2">
                     <label className="text-xs text-slate-400 mb-1 block">رقم وتاريخ الأمر الإداري للقضايا</label>
                     <input type="text" name="issueAdminOrder" defaultValue={editingItem?.latestAction?.issueAdminOrder||''} className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500" />
                  </div>
                  <div className="md:col-span-2">
                     <label className="text-xs text-slate-400 mb-1 block">آخر الإجراءات</label>
                     <textarea name="latestActions" required defaultValue={editingItem?.latestAction?.latestActions||''} rows={3} className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500"></textarea>
                  </div>
                  <div className="md:col-span-2">
                     <label className="text-xs text-slate-400 mb-1 block">ملاحظات عامة</label>
                     <textarea name="description" defaultValue={editingItem?.description||''} rows={2} className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500"></textarea>
                  </div>
               </div>
            </BasicModal>
         )}

         {showActionForm && selectedCommittee && (
            <BasicModal title={`إضافة جلسة للجنة: ${selectedCommittee.name}`} icon={<Users/>} color="blue" onClose={() => setShowActionForm(false)} onSubmit={async (e:any) => {
               e.preventDefault(); const form = e.target;
               const payload = { 
                   issues: form.issues.value, 
                   issueAdminOrder: form.issueAdminOrder.value, 
                   latestActions: form.latestActions.value, 
                   investigationStatus: form.investigationStatus.value, 
                   updatedByName: dbUser?.displayName || 'مسؤول النظام', 
                   timestamp: new Date().toISOString() 
               };
               await addDoc(collection(db, `committees/${selectedCommittee.id}/actions`), payload);
               await updateDoc(doc(db, 'committees', selectedCommittee.id), { latestAction: payload });
               setShowActionForm(false);
               showToast('تمت إضافة الجلسة بنجاح', 'success');
            }}>
               <div className="space-y-4">
                  <div><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">القضايا</label><textarea name="issues" required rows={3} className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500"></textarea></div>
                  <div><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">أمر القضايا</label><input type="text" name="issueAdminOrder" required className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500" /></div>
                  <div><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">آخر الإجراءات</label><textarea name="latestActions" required rows={3} className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500"></textarea></div>
                  <div><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">حالة التحقيق</label><select name="investigationStatus" required defaultValue="" className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-cyan-500"><option value="قيد التحقيق">قيد التحقيق</option><option value="under-approval">قيد المصادقة</option><option value="منجزة">منجزة</option></select></div>
               </div>
            </BasicModal>
         )}
      </AnimatePresence>
    </div>
  );
}

function BasicModal({ title, icon, color='cyan', onClose, onSubmit, children }: any) {
   return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in print:hidden">
         <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-4xl overflow-hidden border border-slate-300/60 dark:border-slate-600/60 flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 bg-white/40 dark:bg-[#0a0f1c]/40 flex justify-between items-center flex-shrink-0">
               <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">{icon} {title}</h3>
               <button type="button" onClick={onClose} className="text-slate-400 hover:text-rose-400 p-2 hover:bg-slate-700 rounded-xl transition-all"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={onSubmit} className="p-6 overflow-y-auto custom-scrollbar flex-1">
               {children}
               <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-200/50 dark:border-slate-700/50">
                  <button type="button" onClick={onClose} className="px-6 py-3 text-slate-300 font-bold border border-slate-300 dark:border-slate-600 rounded-xl hover:bg-slate-700 transition-all">إلغاء</button>
                  <button type="submit" className={`px-8 py-3 bg-${color}-600 text-slate-800 dark:text-white font-black rounded-xl shadow-lg hover:bg-${color}-500 transition-all`}>حفظ البيانات</button>
               </div>
            </form>
         </div>
      </div>
   )
}