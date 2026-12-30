import { isWriteLevel } from '@/lib/permissionActions';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { logActivityEvent } from '@/lib/activityLog';
import { emitDivisionReportBroadcast } from '@/lib/divisionBroadcasts';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, addDoc, updateDoc, setDoc, serverTimestamp, deleteDoc, doc, query, where, getDocs, writeBatch } from 'firebase/firestore';
import { Zap, Plus, Trash2, Edit, Printer, X, Download, Upload, FileDown, ArrowRight, Building2, Fuel, Gauge, CheckCircle2, Sparkles, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { AnimatePresence } from 'motion/react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { exportReportXlsx, exportBlankExcelTemplate, parseExcelFileForFields, parseExcelReportWithMonth, type XlsxField, type DetectedMonthInfo, formatArabicMonthYear } from '@/lib/xlsxReports';
import { PROVINCIAL_BRANCHES, extractBranchFromWorkplace, isCoordinationDepartment } from '@/lib/departments';
import TableControlToolbar from '@/components/TableControlToolbar';
import GeneratorsInfographicModal from './GeneratorsInfographicModal';
import ExcelImportMonthModal from '@/components/ExcelImportMonthModal';
import seedGenerators from '@/data/generators_seed.json';

const GENERATORS_FIELDS: XlsxField[] = [
  { name: 'province', label: 'الفروع / المحافظة', aliases: ['الفرع', 'المحافظة', 'الفروع', 'اسم الفرع', 'المحافظه'] },
  { name: 'registeredCount', label: 'عدد المولدات المسجلة', type: 'number', total: true, aliases: ['المسجلة', 'عدد المولدات المسجلة', 'المسجله', 'عدد المولدات المسجله'] },
  { name: 'suppliedCount', label: 'عدد المولدات المجهزة', type: 'number', total: true, aliases: ['المجهزة', 'عدد المولدات المجهزة', 'المجهزه', 'عدد المولدات المجهزه'] },
  { name: 'totalCapacityKV', label: 'القدرة الكلية للمولدات KV', type: 'number', total: true, aliases: ['سعاتها', 'القدرة', 'القدرة الكلية', 'القدره الكليه للمولدات kv', 'القدرة الكلية للمولدات kv', 'kv'] },
  { name: 'allocatedQuantity', label: 'الكمية المخصصة باللتر', type: 'number', aliases: ['المخصصة', 'الكمية المخصصة بالتر', 'الكمية المخصصة باللتر', 'المخصصه'] },
  { name: 'totalSuppliedActualLiters', label: 'الكمية الكلية المجهزة الفعلي / لتر', type: 'number', total: true, aliases: ['المجهزة الفعلي', 'الكمية الكلية المجهزة الفعلي / لتر', 'المجهزه الفعلي', 'الكمية الكلية المجهزة الفعلي / لتر '] },
  { name: 'registeredGasOilActual', label: 'كمية زيت الغاز المسجل الفعلي', type: 'number', total: true, aliases: ['زيت الغاز الفعلي', 'زيت الغاز المسجل', 'كمية زيت الغاز المسجل الفعلي', 'زيت الغاز المسجل الفعلي'] },
  { name: 'notes', label: 'الملاحظات', aliases: ['ملاحظات', 'الملاحظات'] },
];

const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);
const getThisMonthSafe = () => { try { return new Date().toISOString().slice(0, 7); } catch(e) { return '2026-01'; } };

const BRANCH_DEPARTMENTS = PROVINCIAL_BRANCHES.map(b => `فرع ${b}`);

export default function GeneratorsTab({ dbUser }: any) {
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const [tableZoom, setTableZoom] = useState(1.0);
  const [generatorReports, setGeneratorReports] = useState<any[]>([]);
  const [genMonthFilter, setGenMonthFilter] = useState(getThisMonthSafe());
  const [showGenForm, setShowGenForm] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);

  const isAdmin = dbUser?.role === 'admin';
  const isAllScopes = isAdmin || safeArray(dbUser?.allowedScope).includes('all');
  const userScopes = safeArray(dbUser?.allowedScope);

  const rawWorkplace = Array.isArray(dbUser?.workplace)
    ? (dbUser.workplace[0] || '')
    : (typeof dbUser?.workplace === 'string'
        ? dbUser.workplace
        : (Array.isArray(dbUser?.department) ? (dbUser.department[0] || '') : (typeof dbUser?.department === 'string' ? dbUser.department : '')));
  const userWorkplace = String(rawWorkplace || '').trim();
  const userBranch = extractBranchFromWorkplace(userWorkplace);
  const isExternal = Boolean(dbUser?.isExternalEntity) || (dbUser?.assignedReportKey && dbUser?.assignedReportKey !== 'none') || (!isCoordinationDepartment(userWorkplace) && userWorkplace !== '');

  const canEditGens = isAdmin || isWriteLevel(dbUser?.permissions?.generators) || isWriteLevel(dbUser?.reportAccessLevel) || (isWriteLevel(dbUser?.permissions?.logistics_follow_up));

  const lastPublicGenHashRef = useRef<string>('');
  const autoPickedGenMonthRef = useRef<boolean>(false);
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'generator_reports'), (s) => {
      const list = s.docs.map(d => ({ id: d.id, ...d.data() }));
      setGeneratorReports(list);
      // عند أول تحميل: إذا كان الشهر الافتراضي فارغاً وهناك أشهر محفوظة في Firestore، نعرض أحدث شهر محفوظ تلقائياً حتى لا يبدو أن البيانات اختفت
      if (!autoPickedGenMonthRef.current && list.length > 0) {
        autoPickedGenMonthRef.current = true;
        const savedMonths = Array.from(new Set(list.map((g: any) => String(g.month || '')).filter(Boolean))).sort((a, b) => b.localeCompare(a));
        if (savedMonths.length > 0) {
          setGenMonthFilter((prev) => (savedMonths.includes(prev) ? prev : savedMonths[0]));
        }
      }
      // مزامنة قراءة فقط لرابط /view/generators وواجهة الإحصائيات /api/public/stats
      if (!isExternal && list.length > 0) {
        const safeItems = list.map((g: any) => ({
          id: g.id,
          province: String(g.province || ''),
          month: String(g.month || ''),
          registeredCount: Number(g.registeredCount) || 0,
          suppliedCount: Number(g.suppliedCount) || 0,
          totalCapacityKV: Number(g.totalCapacityKV) || 0,
          allocatedQuantity: Number(g.allocatedQuantity) || 0,
          totalSuppliedActualLiters: Number(g.totalSuppliedActualLiters) || 0,
          registeredGasOilActual: Number(g.registeredGasOilActual) || 0,
          notes: String(g.notes || ''),
        }));
        const monthsSet = Array.from(new Set(safeItems.map((g) => g.month).filter(Boolean))).sort((a, b) => b.localeCompare(a));
        const latestMonth = monthsSet[0] || '';
        const latestRows = latestMonth ? safeItems.filter((g) => g.month === latestMonth) : safeItems;
        const registered = latestRows.reduce((a, g) => a + g.registeredCount, 0);
        const supplied = latestRows.reduce((a, g) => a + g.suppliedCount, 0);
        const totalCapacityKV = latestRows.reduce((a, g) => a + g.totalCapacityKV, 0);
        const totalSuppliedActualLiters = latestRows.reduce((a, g) => a + g.totalSuppliedActualLiters, 0);
        const registeredGasOilActual = latestRows.reduce((a, g) => a + g.registeredGasOilActual, 0);
        const genStats = {
          latestMonth,
          branchesCount: latestRows.length,
          registeredCount: registered,
          suppliedCount: supplied,
          supplyRate: registered > 0 ? Math.round((supplied / registered) * 100) : 0,
          totalCapacityKV,
          totalSuppliedActualLiters,
          registeredGasOilActual,
          byBranch: latestRows.map((g) => ({
            name: g.province || 'غير محدد',
            registeredCount: g.registeredCount,
            suppliedCount: g.suppliedCount,
            supplyRate: g.registeredCount > 0 ? Math.round((g.suppliedCount / g.registeredCount) * 100) : 0,
            totalCapacityKV: g.totalCapacityKV,
            totalSuppliedActualLiters: g.totalSuppliedActualLiters,
          })),
        };
        const hash = JSON.stringify({ genStats, count: safeItems.length });
        if (hash !== lastPublicGenHashRef.current) {
          lastPublicGenHashRef.current = hash;
          const nowIso = new Date().toISOString();
          const todayBaghdad = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Baghdad',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          }).format(new Date());
          setDoc(doc(db, 'system_settings', 'public_generators_view'), { items: safeItems, updatedAt: nowIso }, { merge: true }).catch(() => {});
          setDoc(
            doc(db, 'system_settings', 'public_stats_summary'),
            {
              generators: genStats,
              generatorsUpdatedAt: nowIso,
              updatedAt: nowIso,
              dailySnapshots: {
                [todayBaghdad]: {
                  date: todayBaghdad,
                  generators: genStats,
                  generatorsUpdatedAt: nowIso,
                  updatedAt: nowIso,
                },
              },
            },
            { merge: true }
          ).catch(() => {});
        }
      }
    }, (err) => {
      console.error('Error fetching generator reports:', err);
    });
    return () => unsub();
  }, [isExternal]);

  const handleDelete = async (id: string) => { globalShowConfirm('هل أنت متأكد من الحذف بشكل نهائي؟', async () => { await deleteDoc(doc(db, 'generator_reports', id)); }) };
  
  const printEscape = (value: any) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const handlePrint = () => {
    const reportTitle = `الموقف الشهري للمولدات السكنية - ${genMonthFilter}`;
    const htmlRows = currentMonthGens.map((g, i) => `
      <tr>
         <td>${i + 1}</td>
         <td>${printEscape(g.province)}</td>
         <td>${printEscape(g.registeredCount)}</td>
         <td class="font-bold">${printEscape(g.suppliedCount)}</td>
         <td>${printEscape(g.totalCapacityKV)}</td>
         <td>${printEscape(g.allocatedQuantity)}</td>
         <td class="font-bold">${printEscape(g.totalSuppliedActualLiters)}</td>
         <td>${printEscape(g.registeredGasOilActual)}</td>
         <td>${printEscape(g.notes)}</td>
      </tr>
    `).join('');
    
    // Calculate totals
    const sumRegistered = currentMonthGens.reduce((acc, g) => acc + (Number(g.registeredCount) || 0), 0);
    const sumSupplied = currentMonthGens.reduce((acc, g) => acc + (Number(g.suppliedCount) || 0), 0);
    const sumCapacity = currentMonthGens.reduce((acc, g) => acc + (Number(g.totalCapacityKV) || 0), 0);
    const sumActualSupplied = currentMonthGens.reduce((acc, g) => acc + (Number(g.totalSuppliedActualLiters) || 0), 0);
    const sumRegisteredGasOil = currentMonthGens.reduce((acc, g) => acc + (Number(g.registeredGasOilActual) || 0), 0);
    
    const totalsRow = currentMonthGens.length > 0 ? `
      <tr style="background-color: #6b7280; color: white; font-weight: bold;">
         <td colspan="2">المجموع الكلي</td>
         <td>${sumRegistered}</td>
         <td>${sumSupplied}</td>
         <td>${sumCapacity}</td>
         <td style="background-color: #4b5563;"></td>
         <td>${sumActualSupplied}</td>
         <td>${sumRegisteredGasOil}</td>
         <td style="background-color: #4b5563;"></td>
      </tr>
    ` : '';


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
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th, td { border: 1px solid black !important; padding: 10px; text-align: center; vertical-align: middle; word-wrap: break-word; }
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
        <th style="width:5%">ت</th>
        <th style="width:15%">الفروع</th>
        <th style="width:10%">عدد المولدات المسجلة</th>
        <th style="width:10%">عدد المولدات المجهزة</th>
        <th style="width:10%">القدرة الكلية للمولدات KV</th>
        <th style="width:10%">الكمية المخصصة باللتر</th>
        <th style="width:12%">الكمية الكلية المجهزة الفعلي / لتر</th>
        <th style="width:13%">كمية زيت الغاز المسجل الفعلي</th>
        <th style="width:15%">الملاحظات</th>
      </tr>
    </thead>
    <tbody>
      ${htmlRows.length ? htmlRows : '<tr><td colspan="6">لا توجد إحصائيات لهذا الشهر</td></tr>'}
    </tbody>
    ${totalsRow}
  </table>
  <div style="text-align: center; margin-top: 15px; font-weight: bold; font-size: 14px;">
    علماً ان تسجيل المولدات الجديدة مستمر
  </div>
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

  const [showInfographic, setShowInfographic] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [pendingImportData, setPendingImportData] = useState<{
    items: any[];
    detectedMonthInfo: DetectedMonthInfo | null;
    fileName: string;
  } | null>(null);

  const generatorSummaryMetrics = useMemo(() => {
    if (!pendingImportData?.items) return [];
    const items = pendingImportData.items;
    const count = items.length;
    const sumSupplied = items.reduce((acc, g) => acc + (Number(g.suppliedCount) || 0), 0);
    const sumCapacity = items.reduce((acc, g) => acc + (Number(g.totalCapacityKV) || 0), 0);
    const sumActual = items.reduce((acc, g) => acc + (Number(g.totalSuppliedActualLiters) || 0), 0);
    return [
      { label: 'عدد المحافظات', value: `${count} محافظة` },
      { label: 'المولدات المجهزة', value: sumSupplied.toLocaleString('ar-IQ') },
      { label: 'إجمالي السعة KV', value: sumCapacity.toLocaleString('ar-IQ') },
      { label: 'الكمية المجهزة (لتر)', value: sumActual.toLocaleString('ar-IQ') },
    ];
  }, [pendingImportData]);

  const generatorPreviewColumns = [
    { key: 'province', label: 'الفرع / المحافظة' },
    { key: 'registeredCount', label: 'المسجلة' },
    { key: 'suppliedCount', label: 'المجهزة' },
    { key: 'totalCapacityKV', label: 'القدرة KV' },
    { key: 'totalSuppliedActualLiters', label: 'الكمية المجهزة / لتر' },
  ];

  const prevMonthKey = useMemo(() => {
    if (!genMonthFilter) return '';
    const [y, m] = genMonthFilter.split('-').map(Number);
    if (!y || !m) return '';
    const d = new Date(y, m - 2, 1);
    const prevY = d.getFullYear();
    const prevM = String(d.getMonth() + 1).padStart(2, '0');
    return `${prevY}-${prevM}`;
  }, [genMonthFilter]);

  const prevMonthGens = useMemo(() => {
    if (!prevMonthKey) return [];
    return safeArray(generatorReports).filter(g => g.month === prevMonthKey);
  }, [generatorReports, prevMonthKey]);

  // دمج بذور الإكسل المعتمدة مع سجلات قاعدة البيانات الحية
  const allMergedReports = useMemo(() => {
    const map = new Map<string, any>();
    // أولاً: بذور ملفات الإكسل المعتمدة لسنوات 2024 و 2025 و 2026
    (seedGenerators as any[]).forEach((item) => {
      const key = `${item.month}___${String(item.province || '').trim().toLowerCase()}`;
      map.set(key, { ...item, id: `seed_${key}` });
    });
    // ثانياً: تعديلات وسجلات Firestore الحية (تطغى على البذور بالأولوية)
    generatorReports.forEach((item) => {
      const key = `${item.month}___${String(item.province || '').trim().toLowerCase()}`;
      map.set(key, { ...(map.get(key) || {}), ...item });
    });
    return Array.from(map.values());
  }, [generatorReports]);

  const currentMonthGens = useMemo(() => {
    return allMergedReports.filter(g => {
      if (g.month !== genMonthFilter) return false;
      if (isExternal && userBranch && !isAdmin && !isAllScopes) {
        const prov = String(g.province || '').trim();
        if (!prov.includes(userBranch) && !userBranch.includes(prov)) return false;
      }
      return true;
    });
  }, [allMergedReports, genMonthFilter, isExternal, userBranch, isAdmin, isAllScopes]);

  const generatorsFileRef = useRef<HTMLInputElement>(null);

  const handleDownloadBlankTemplate = async () => {
    try {
      const templateBranches = (isExternal && userBranch) ? [{ province: userBranch }] : PROVINCIAL_BRANCHES.map(b => ({ province: b }));
      await exportBlankExcelTemplate({
        fileName: `نموذج_إكسل_فارغ_المولدات_السكنية_${genMonthFilter}`,
        title: `شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي / الموقف الشهري للمولدات السكنية - شهر ${genMonthFilter}`,
        fields: GENERATORS_FIELDS,
        defaultRows: templateBranches,
      });
    } catch (e) {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تنزيل النموذج الفارغ', 'error');
    }
  };

  const handleImportExcel = async (file: File) => {
    try {
      const fallbackYear = (genMonthFilter || '').slice(0, 4) || '2026';
      const parsed = await parseExcelReportWithMonth(file, GENERATORS_FIELDS, fallbackYear);
      if (!parsed.items || !parsed.items.length) {
        return globalShowAlert('لم يتم العثور على أي سجلات مطابقة في ملف الإكسل', 'error');
      }

      setPendingImportData({
        items: parsed.items,
        detectedMonthInfo: parsed.detectedMonthInfo,
        fileName: file.name
      });
      setShowImportModal(true);
    } catch (e: any) {
      console.error(e);
      globalShowAlert('تعذر قراءة ملف الإكسل: ' + (e?.message || ''), 'error');
    }
  };

  const handleConfirmImportMonth = async (targetMonthKey: string, items: any[]) => {
    try {
      // جلب سجلات المولدات للشهر المختار لمنع التكرار وتحديث البيانات القائمة
      const qGens = query(
        collection(db, 'generator_reports'),
        where('month', '==', targetMonthKey)
      );
      const snap = await getDocs(qGens);
      const existingList = snap.docs.map(d => ({ id: d.id, ref: d.ref, data: d.data() }));

      const cleanStr = (s: any) => String(s || '').trim().toLowerCase().replace(/[\s\-_/\\,،.]+/g, '');

      let updatedCount = 0;
      let addedCount = 0;

      const batchList: any[] = [];
      let batch = writeBatch(db);
      let opCount = 0;

      for (const item of items) {
        const impProv = cleanStr(item.province);
        if (!impProv || impProv.includes('المجموع') || impProv.includes('الاجمالي') || impProv.includes('الإجمالي')) continue;

        const matched = existingList.find(e => cleanStr(e.data.province) === impProv);

        const payload = {
          province: item.province || '',
          registeredCount: Number(item.registeredCount) || 0,
          suppliedCount: Number(item.suppliedCount) || 0,
          totalCapacityKV: Number(item.totalCapacityKV) || 0,
          allocatedQuantity: Number(item.allocatedQuantity) || 0,
          totalSuppliedActualLiters: Number(item.totalSuppliedActualLiters) || 0,
          registeredGasOilActual: Number(item.registeredGasOilActual) || 0,
          notes: item.notes || '',
          month: targetMonthKey,
          updatedAt: serverTimestamp(),
        };

        if (matched) {
          batch.update(matched.ref, payload);
          opCount++;
          updatedCount++;
        } else {
          const newRef = doc(collection(db, 'generator_reports'));
          batch.set(newRef, {
            ...payload,
            createdAt: serverTimestamp(),
          });
          opCount++;
          addedCount++;
          existingList.push({ id: newRef.id, ref: newRef, data: payload });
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

      // تحويل شهر الفلتر المعروض فوراً للشهر الجديد المغذى
      setGenMonthFilter(targetMonthKey);

      globalShowAlert(`تمت تغذية وحفظ موقف المولدات لشهر ${formatArabicMonthYear(targetMonthKey)} بنجاح:\n• تم تحديث (${updatedCount}) محافظة\n• تم إضافة (${addedCount}) محافظة جديدة`, 'success');
    } catch (e: any) {
      console.error(e);
      globalShowAlert('تعذر حفظ البيانات في قاعدة البيانات: ' + (e?.message || ''), 'error');
      throw e;
    }
  };

  const sumRegistered = useMemo(() => currentMonthGens.reduce((acc, g) => acc + (Number(g.registeredCount) || 0), 0), [currentMonthGens]);
  const sumSupplied = useMemo(() => currentMonthGens.reduce((acc, g) => acc + (Number(g.suppliedCount) || 0), 0), [currentMonthGens]);
  const sumCapacity = useMemo(() => currentMonthGens.reduce((acc, g) => acc + (Number(g.totalCapacityKV) || 0), 0), [currentMonthGens]);
  const sumActualSupplied = useMemo(() => currentMonthGens.reduce((acc, g) => acc + (Number(g.totalSuppliedActualLiters) || 0), 0), [currentMonthGens]);
  const sumRegisteredGasOil = useMemo(() => currentMonthGens.reduce((acc, g) => acc + (Number(g.registeredGasOilActual) || 0), 0), [currentMonthGens]);

  const handleExportExcel = async () => {
    try {
      await exportReportXlsx({
        fileName: `الموقف_الشهري_للمولدات_السكنية_${genMonthFilter}`,
        title: `شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي / الموقف الشهري للمولدات السكنية - شهر ${genMonthFilter}`,
        fields: GENERATORS_FIELDS,
        rows: currentMonthGens,
        totals: [
          { label: 'registeredCount', value: sumRegistered },
          { label: 'suppliedCount', value: sumSupplied },
          { label: 'totalCapacityKV', value: sumCapacity },
          { label: 'totalSuppliedActualLiters', value: sumActualSupplied },
          { label: 'registeredGasOilActual', value: sumRegisteredGasOil },
        ],
      });
    } catch (e) {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تصدير البيانات إلى إكسل', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* ترويسة الصفحة مع زر العودة والعدادات */}
      <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-amber-500/30 bg-gradient-to-r from-amber-600/10 via-slate-800/20 to-emerald-600/10 shadow-lg backdrop-blur-xl">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3">
            <Link 
              href="/departments/logistics?tab=technical" 
              className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 transition-all shadow-sm flex items-center justify-center"
              title="العودة لوحدة المتابعة التقنية"
            >
              <ArrowRight className="w-5 h-5"/>
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black border bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30">
                  وحدة المتابعة التقنية
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                  {genMonthFilter}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2 mt-1">
                <Zap className="w-6 h-6 text-amber-500 animate-pulse"/> 
                مواقف وتجهيز المولدات السكنية
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium mt-0.5">
                متابعة الحصص الوقودية الشهرية للمولدات الأهلية وسعاتها في محافظات العراق
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <input type="month" value={genMonthFilter} onChange={(e)=>setGenMonthFilter(e.target.value)} className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500" />
            <input
              ref={generatorsFileRef}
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
              onClick={() => setShowInfographic(true)}
              className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-xl text-xs flex items-center gap-1.5 shadow-lg shadow-amber-500/25 transition-all"
              title="عرض وطباعة الإنفوجرافيك التحليلي المميز وتصدير PDF"
            >
              <Sparkles className="w-4 h-4 text-slate-950 animate-bounce" />
              <span>إنفوجرافيك الموقف (PDF)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadBlankTemplate}
              className="px-3.5 py-2 bg-blue-600/20 text-blue-600 dark:text-blue-400 border border-blue-500/30 hover:bg-blue-600/30 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
              title="تنزيل نموذج إكسل فارغ"
            >
              <FileDown className="w-4 h-4"/> نموذج فارغ
            </button>
            {canEditGens && (
              <button
                type="button"
                onClick={() => generatorsFileRef.current?.click()}
                className="px-3.5 py-2 bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-600/30 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                title="استيراد إحصائيات من إكسل"
              >
                <Upload className="w-4 h-4"/> استيراد إكسل
              </button>
            )}
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2 bg-purple-600/20 text-purple-600 dark:text-purple-400 border border-purple-500/30 hover:bg-purple-600/30 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
              title="تصدير الموقف الحالي إلى ملف إكسل"
            >
              <Download className="w-4 h-4"/> تصدير إكسل
            </button>
            <button onClick={handlePrint} className="px-3.5 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"><Printer className="w-4 h-4"/> طباعة</button>
            {canEditGens && <button onClick={() => { setEditingItem(null); setShowGenForm(true); }} className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-black text-xs flex items-center gap-1.5 shadow-lg shadow-amber-500/20"><Plus className="w-4 h-4"/> إدخال إحصائية</button>}
          </div>
        </div>

        {/* عدادات إحصائية رقمية للمولدات السكنية */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-200/50 dark:border-slate-700/50">
          <div className="bg-white/60 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-200/60 dark:border-slate-700/60 text-center">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-bold flex items-center justify-center gap-1 mb-1">
              <Building2 className="w-3.5 h-3.5 text-blue-500"/> المحافظات المسجلة
            </span>
            <span className="text-lg sm:text-2xl font-black text-slate-800 dark:text-white">{currentMonthGens.length}</span>
          </div>

          <div className="bg-emerald-500/10 dark:bg-emerald-950/20 p-3 rounded-xl border border-emerald-500/20 text-center">
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold flex items-center justify-center gap-1 mb-1">
              <CheckCircle2 className="w-3.5 h-3.5"/> المولدات المجهزة
            </span>
            <span className="text-lg sm:text-2xl font-black text-emerald-600 dark:text-emerald-400">{sumSupplied.toLocaleString()}</span>
          </div>

          <div className="bg-amber-500/10 dark:bg-amber-950/20 p-3 rounded-xl border border-amber-500/20 text-center">
            <span className="text-xs text-amber-600 dark:text-amber-400 font-bold flex items-center justify-center gap-1 mb-1">
              <Gauge className="w-3.5 h-3.5"/> القدرة الكلية (KV)
            </span>
            <span className="text-lg sm:text-2xl font-black text-amber-600 dark:text-amber-400">{sumCapacity.toLocaleString()}</span>
          </div>

          <div className="bg-cyan-500/10 dark:bg-cyan-950/20 p-3 rounded-xl border border-cyan-500/20 text-center">
            <span className="text-xs text-cyan-600 dark:text-cyan-400 font-bold flex items-center justify-center gap-1 mb-1">
              <Fuel className="w-3.5 h-3.5"/> زيت الغاز الفعلي (لتر)
            </span>
            <span className="text-lg sm:text-2xl font-black text-cyan-600 dark:text-cyan-400">{sumActualSupplied.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* شريط أدوات التحكم بسلايد الجدول والتكبير والتصغير والملاءمة */}
      <TableControlToolbar
        containerRef={tableContainerRef}
        zoom={tableZoom}
        onZoomChange={setTableZoom}
        targetContentWidth={1200}
        tableName="جدول مواقف وإحصائيات المولدات الحكومية"
        className="mb-4 no-print"
      />

      <div 
        ref={tableContainerRef}
        className="overflow-x-auto custom-scrollbar bg-white/80 dark:bg-[#0a1c13]/80 rounded-[2rem] border border-slate-300/60 dark:border-slate-600/60 shadow-2xl transition-transform duration-150 origin-top-right"
        style={{ zoom: tableZoom }}
      >
         <table className="w-full text-center text-sm min-w-[1000px]">
            <thead><tr className="bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400">
               <th className="p-3 border border-slate-200 dark:border-slate-700">ت</th>
               <th className="p-3 border border-slate-200 dark:border-slate-700">الفروع</th>
               <th className="p-3 border border-slate-200 dark:border-slate-700">عدد المولدات المسجلة</th>
               <th className="p-3 border border-slate-200 dark:border-slate-700">عدد المولدات المجهزة</th>
               <th className="p-3 border border-slate-200 dark:border-slate-700">القدرة الكلية للمولدات KV</th>
               <th className="p-3 border border-slate-200 dark:border-slate-700">الكمية المخصصة باللتر</th>
               <th className="p-3 border border-slate-200 dark:border-slate-700">الكمية الكلية المجهزة الفعلي / لتر</th>
               <th className="p-3 border border-slate-200 dark:border-slate-700">كمية زيت الغاز المسجل الفعلي</th>
               <th className="p-3 border border-slate-200 dark:border-slate-700">الملاحظات</th>
               <th className="p-3 border border-slate-200 dark:border-slate-700">إدارة</th>
            </tr></thead>
            <tbody className="font-bold text-slate-300 divide-y divide-slate-700/50">
               {currentMonthGens.length === 0 ? <tr><td colSpan={10} className="p-10 text-center text-slate-500">لا توجد إحصائيات لهذا الشهر.</td></tr> : currentMonthGens.map((g, i) => (
                  <tr key={g.id} className="hover:bg-white/50 dark:bg-slate-900/50">
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50">{i + 1}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 text-slate-800 dark:text-white whitespace-nowrap">{g.province}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 font-bold">{g.registeredCount}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 text-cyan-500 dark:text-cyan-300 font-bold">{g.suppliedCount}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 font-bold">{g.totalCapacityKV}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 font-bold">{g.allocatedQuantity}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 text-amber-600 dark:text-amber-300 font-bold">{g.totalSuppliedActualLiters}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 text-emerald-600 dark:text-emerald-400 font-bold">{g.registeredGasOilActual}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 text-xs">{g.notes || '-'}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 flex justify-center gap-2">
                         {canEditGens && <button onClick={() => { setEditingItem(g); setShowGenForm(true); }} className="p-1.5 bg-sky-500/20 text-sky-400 rounded hover:bg-sky-500 hover:text-slate-800 dark:text-white"><Edit className="w-4 h-4"/></button>}
                         {canEditGens && <button onClick={() => handleDelete(g.id)} className="p-1.5 bg-rose-500/20 text-rose-400 rounded hover:bg-rose-500 hover:text-white"><Trash2 className="w-4 h-4"/></button>}
                     </td>
                  </tr>
               ))}
               {currentMonthGens.length > 0 && (
                  <tr className="bg-slate-100 dark:bg-slate-800 font-black text-slate-900 dark:text-white border-t-2 border-slate-300 dark:border-slate-600">
                     <td colSpan={2} className="p-3 border border-slate-200/50 dark:border-slate-700/50">المجموع الكلي</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50">{currentMonthGens.reduce((acc, g) => acc + (Number(g.registeredCount) || 0), 0)}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50">{currentMonthGens.reduce((acc, g) => acc + (Number(g.suppliedCount) || 0), 0)}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50">{currentMonthGens.reduce((acc, g) => acc + (Number(g.totalCapacityKV) || 0), 0)}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50 bg-slate-200 dark:bg-slate-700"></td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50">{currentMonthGens.reduce((acc, g) => acc + (Number(g.totalSuppliedActualLiters) || 0), 0)}</td>
                     <td className="p-3 border border-slate-200/50 dark:border-slate-700/50">{currentMonthGens.reduce((acc, g) => acc + (Number(g.registeredGasOilActual) || 0), 0)}</td>
                     <td colSpan={2} className="p-3 border border-slate-200/50 dark:border-slate-700/50 bg-slate-200 dark:bg-slate-700"></td>
                  </tr>
               )}
            </tbody>
         </table>
      </div>

      <AnimatePresence>
         {showGenForm && (
            <BasicModal title="إحصائية المولدات السكنية" icon={<Zap/>} color="emerald" onClose={() => setShowGenForm(false)} onSubmit={async (e:any) => {
               e.preventDefault(); const form = e.target;
               const payload = {
                 province: form.province.value,
                 month: genMonthFilter,
                 registeredCount: Number(form.registeredCount.value) || 0,
                 suppliedCount: Number(form.suppliedCount.value) || 0,
                 totalCapacityKV: Number(form.totalCapacityKV.value) || 0,
                 allocatedQuantity: Number(form.allocatedQuantity.value) || 0,
                 totalSuppliedActualLiters: Number(form.totalSuppliedActualLiters.value) || 0,
                 registeredGasOilActual: Number(form.registeredGasOilActual.value) || 0,
                 notes: form.notes?.value || '',
                 updatedAt: serverTimestamp(),
                 timestamp: serverTimestamp()
               };
               try {
                 const isEditGen = Boolean(editingItem && editingItem.id && !String(editingItem.id).startsWith('seed_'));
                 if (isEditGen) {
                   await setDoc(doc(db, 'generator_reports', editingItem.id), payload, { merge: true });
                 } else {
                   await addDoc(collection(db, 'generator_reports'), { ...payload, createdAt: serverTimestamp() });
                 }
                 logActivityEvent({ action: editingItem ? 'تعديل إحصائية المولدات' : 'إضافة إحصائية المولدات', module: 'المولدات', details: `محافظة ${payload.province} - شهر ${payload.month}`, department: 'الشعبة اللوجستية' });
                 void emitDivisionReportBroadcast({
                   divisionKey: 'logistics',
                   reportKey: 'generators',
                   reportTitle: 'المولدات السكنية',
                   tab: 'generators',
                   targetUrl: '/departments/logistics?tab=generators',
                   extraPermKeys: ['generators', 'logistics_follow_up'],
                   entityOrBranch: String(payload.province || ''),
                   actorName: String(dbUser?.name || dbUser?.displayName || 'موظف الشعبة'),
                   actorUid: String(dbUser?.uid || ''),
                 });
                 setShowGenForm(false);
                 setEditingItem(null);
                 globalShowAlert(
                   `تم إرسال وحفظ موقف المولدات السكنية لمحافظة (${payload.province}) لشهر (${payload.month}) وتم الاعتماد عليه رسمياً في قاعدة البيانات المركزية.`,
                   'success',
                   editingItem ? 'تم تحديث موقف المولدات وتم الاعتماد عليه رسمياً' : 'تم إرسال موقف المولدات وتم الاعتماد عليه رسمياً'
                 );
               } catch (genErr: any) {
                 console.error(genErr);
                 globalShowAlert(`تعذر حفظ موقف المولدات في قاعدة البيانات: ${genErr?.message || ''}`, 'error');
               }
            }}>
               <div className="grid grid-cols-2 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2 bg-white/50 dark:bg-[#0a1c13]/50 p-4 rounded-xl border border-emerald-500/30 text-emerald-400 font-bold text-center">إدخال إحصائية المولدات لشهر: <span className="text-slate-800 dark:text-white">{genMonthFilter}</span></div>
                  <div className="sm:col-span-2">
                    <label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">الفرع التوزيعي</label>
                    {isExternal && userBranch && !isAdmin ? (
                      <input 
                        type="text" 
                        name="province" 
                        readOnly 
                        value={editingItem?.province || userBranch} 
                        className="w-full h-12 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-black outline-none cursor-not-allowed opacity-90 shadow-inner" 
                      />
                    ) : (
                      <select name="province" required defaultValue={editingItem?.province||""} className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-emerald-500">
                        <option value="" disabled>-- اختر الفرع التوزيعي --</option>
                        {BRANCH_DEPARTMENTS.map((d, i) => <option key={i} value={d.replace('فرع ', '')}>{d}</option>)}
                      </select>
                    )}
                  </div>
                  <div><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">المولدات المسجلة</label><input type="number" name="registeredCount" required defaultValue={editingItem?.registeredCount||''} className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-emerald-500" /></div>
                  <div><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">المولدات المجهزة</label><input type="number" name="suppliedCount" required defaultValue={editingItem?.suppliedCount||''} className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-emerald-500" /></div>
                  <div><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">القدرة الكلية KV</label><input type="number" name="totalCapacityKV" required defaultValue={editingItem?.totalCapacityKV||''} className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-emerald-500" /></div>
                  <div><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">المخصصة (لتر)</label><input type="number" name="allocatedQuantity" required defaultValue={editingItem?.allocatedQuantity||'20'} className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-emerald-500" /></div>
                  <div className="sm:col-span-2"><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">المجهزة الفعلي (لتر)</label><input type="number" name="totalSuppliedActualLiters" required defaultValue={editingItem?.totalSuppliedActualLiters||''} className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-emerald-500" /></div>
                  <div><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">المسجل الفعلي</label><input type="number" name="registeredGasOilActual" required defaultValue={editingItem?.registeredGasOilActual||''} className="w-full h-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 text-slate-800 dark:text-white font-bold outline-none focus:border-emerald-500" /></div>
                  <div className="sm:col-span-2"><label className="text-xs text-slate-500 dark:text-slate-400 mb-1 block">الملاحظات</label><textarea name="notes" defaultValue={editingItem?.notes||''} className="w-full h-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-slate-800 dark:text-white font-bold outline-none focus:border-emerald-500 custom-scrollbar resize-none" placeholder="اكتب ملاحظات إن وجدت..."></textarea></div>
               </div>
            </BasicModal>
         )}

         {showInfographic && (
            <GeneratorsInfographicModal
               month={genMonthFilter}
               data={currentMonthGens}
               previousMonthData={prevMonthGens}
               onClose={() => setShowInfographic(false)}
            />
         )}

         {pendingImportData && (
            <ExcelImportMonthModal
               isOpen={showImportModal}
               onClose={() => {
                  setShowImportModal(false);
                  setPendingImportData(null);
               }}
               reportTitle="مواقف وتجهيز المولدات السكنية"
               fileName={pendingImportData.fileName}
               initialMonthKey={genMonthFilter}
               detectedMonthInfo={pendingImportData.detectedMonthInfo}
               items={pendingImportData.items}
               summaryMetrics={generatorSummaryMetrics}
               previewColumns={generatorPreviewColumns}
               onConfirm={handleConfirmImportMonth}
            />
         )}
      </AnimatePresence>
    </div>
  );
}

function BasicModal({ title, icon, color='cyan', onClose, onSubmit, children }: any) {
   return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 no-print">
         <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-4xl overflow-hidden border border-slate-300/60 dark:border-slate-600/60 flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 bg-white/40 dark:bg-[#0a1c13]/40 flex justify-between items-center flex-shrink-0"><h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">{icon} {title}</h3><button type="button" onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-rose-400 p-2 hover:bg-slate-700 rounded-xl transition-all"><X className="w-5 h-5" /></button></div>
            <form onSubmit={onSubmit} className="p-6 overflow-y-auto custom-scrollbar flex-1">
               {children}
               <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-200/50 dark:border-slate-700/50"><button type="button" onClick={onClose} className="px-6 py-3 text-slate-300 font-bold border border-slate-300 dark:border-slate-600 rounded-xl hover:bg-slate-700 transition-all">إلغاء</button><button type="submit" className={`px-8 py-3 bg-${color}-600 text-slate-800 dark:text-white font-black rounded-xl shadow-lg hover:bg-${color}-500 transition-all`}>حفظ البيانات</button></div>
            </form>
         </div>
      </div>
   )
}