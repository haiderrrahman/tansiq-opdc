"use client";

import { isWriteLevel } from '@/lib/permissionActions';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { db, auth } from '@/lib/firebase';
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  serverTimestamp, 
  deleteDoc, 
  doc, 
  query, 
  orderBy, 
  getDocs, 
  where, 
  writeBatch,
  setDoc 
} from 'firebase/firestore';
import { 
  FileText, Plus, Trash2, Edit, X, Printer, Paperclip, Download, Upload, 
  FileDown, ArrowRight, CheckCircle2, Clock, AlertTriangle, Search, Filter, 
  Building2, Layers, CheckCircle, BarChart3, PieChart as PieIcon, Sparkles, 
  Maximize2, Minimize2, ChevronDown, ChevronUp, Sliders, RefreshCw, Eye, ShieldAlert,
  Send, Calendar, Zap, Award, BookmarkCheck, Check, Info
} from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from 'recharts';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { emitDivisionReportBroadcast } from '@/lib/divisionBroadcasts';
import { 
  parseOfficialMinisterExcel, 
  exportOfficialMinisterXlsx, 
  exportBlankOfficialMinisterTemplate,
  formatArabicMonthYear,
  ARABIC_MONTHS
} from '@/lib/xlsxReports';
import { isCoordinationDepartment, getUserExternalEntity } from '@/lib/departments';
import TableControlToolbar from '@/components/TableControlToolbar';
import seedMarchMinisterRaw from '@/data/minister_letters_2026_03_seed.json';

const ALL_COMPANY_ENTITIES = [
  'الهيأة الهندسية',
  'هيأة الشؤون المالية',
  'هيأة إدارة وتنمية الموارد البشرية',
  'هيأة التجهيز',
  'هيأة الشؤون القانونية',
  'فرع كركوك',
  'فرع نينوى',
  'فرع البصرة',
  'هيأة توزيع بغداد',
  'فرع بابل',
  'فرع كربلاء المقدسة',
  'فرع النجف الأشرف',
  'فرع ميسان',
  'فرع ذي قار',
  'فرع واسط',
  'فرع المثنى',
  'فرع الديوانية',
  'فرع صلاح الدين',
  'فرع الأنبار',
  'فرع ديالى',
  'قسم الرقابة والتدقيق الداخلي المركزي',
  'قسم الفحص الهندسي المركزي',
  'قسم السلامة والإطفاء المركزي',
  'قسم البيئة المركزي',
  'قسم القياس والمعايرة المركزي',
  'هيأة الدراسات والتخطيط والمتابعة',
  'هيأة النقل والمستودعات',
  'مكتب السيد المدير العام'
];

const DEFAULT_UNCONTACTED_ENTITIES = [
  'قسم الرقابة والتدقيق الداخلي المركزي',
  'هيأة توزيع بغداد',
  'هيأة الدراسات والتخطيط والمتابعة',
  'فرع بابل',
  'فرع كربلاء المقدسة',
  'فرع واسط',
  'قسم الفحص الهندسي المركزي',
  'هيأة النقل',
  'فرع صلاح الدين',
  'فرع الديوانية',
  'فرع ديالى',
  'قسم البيئة المركزي',
  'فرع النجف الاشرف',
  'فرع الانبار',
  'قسم القياس والمعايرة المركزي',
  'فرع المثنى',
  'فرع ميسان'
];

const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);
const safeStringIncludes = (source: any, query: any) => { 
  if (source == null) return false; 
  if (query == null || query === '') return true; 
  return String(source).toLowerCase().includes(String(query).toLowerCase()); 
};

export default function ReportsTab({ dbUser, DEPARTMENTS, type }: any) {
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const [tableZoom, setTableZoom] = useState(1.0);
  const [viewMode, setViewMode] = useState<'grouped' | 'flat'>('grouped');
  const [collapsedDepts, setCollapsedDepts] = useState<Record<string, boolean>>({});
  const [showUncontactedPanel, setShowUncontactedPanel] = useState(true);

  const [officialReports, setOfficialReports] = useState<any[]>([]);
  const [uncontactedMap, setUncontactedMap] = useState<Record<string, string[]>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [reportMonthFilter, setReportMonthFilter] = useState('2026-03');
  const [statusFilter, setStatusFilter] = useState<'all' | 'منجز' | 'قيد الإجراء' | 'غير منجز'>('all');
  const [deptFilter, setDeptFilter] = useState('all');
  
  const [showReportForm, setShowReportForm] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [repSourceInput, setRepSourceInput] = useState('');
  const [repSubjInput, setRepSubjInput] = useState('');
  const [isSeeding, setIsSeeding] = useState(false);

  const isMinister = type === 'minister';
  const titleText = isMinister ? 'السيد الوزير' : 'السيد الوكيل';
  const titleOfficialName = isMinister 
    ? 'كتب نائب رئيس الوزراء لشؤون الطاقة / وزير النفط'
    : 'كتب السيد وكيل الوزارة لشؤون التوزيع';
  const subtitleText = isMinister 
    ? 'الموقف الشهري المبوب للكتب والمراسلات ومتابعة إنجازها المرفوعة إلى مكتب السيد الوزير' 
    : 'الموقف الشهري المبوب للكتب والمراسلات ومتابعة إنجازها المرفوعة إلى مكتب السيد الوكيل';

  const themeConfig = useMemo(() => isMinister ? {
    accentColor: 'blue',
    iconColor: 'text-blue-500',
    titleColor: 'text-blue-600 dark:text-blue-400',
    badgeClass: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30',
    btnPrimary: 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-500/20',
    cardBorder: 'border-blue-500/30',
    headerBg: 'from-blue-600/15 via-slate-800/25 to-indigo-600/15',
    subHeaderFill: 'bg-blue-950/40 text-blue-300 border-blue-500/30',
  } : {
    accentColor: 'fuchsia',
    iconColor: 'text-fuchsia-500',
    titleColor: 'text-fuchsia-600 dark:text-fuchsia-400',
    badgeClass: 'bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-400 border-fuchsia-500/30',
    btnPrimary: 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white shadow-fuchsia-500/20',
    cardBorder: 'border-fuchsia-500/30',
    headerBg: 'from-fuchsia-600/15 via-slate-800/25 to-purple-600/15',
    subHeaderFill: 'bg-fuchsia-950/40 text-fuchsia-300 border-fuchsia-500/30',
  }, [isMinister]);

  const isAdmin = dbUser?.role === 'admin';
  const canEdit = isAdmin || isWriteLevel(dbUser?.permissions?.[type]) || isWriteLevel(dbUser?.reportAccessLevel) || (isWriteLevel(dbUser?.permissions?.logistics_follow_up));
  const isAllScopes = isAdmin || safeArray(dbUser?.allowedScope).includes('all');

  const rawWorkplace = Array.isArray(dbUser?.workplace)
    ? (dbUser.workplace[0] || '')
    : (typeof dbUser?.workplace === 'string'
        ? dbUser.workplace
        : (Array.isArray(dbUser?.department) ? (dbUser.department[0] || '') : (typeof dbUser?.department === 'string' ? dbUser.department : '')));
  const userWorkplace = String(rawWorkplace || '').trim();

  const isExternal = Boolean(dbUser?.isExternalEntity) || (dbUser?.assignedReportKey && dbUser?.assignedReportKey !== 'none') || (!isCoordinationDepartment(userWorkplace) && userWorkplace !== '');
  const scopedEntity = isExternal ? (getUserExternalEntity(dbUser) || userWorkplace) : '';
  const combinedDepts = useMemo(() => Array.from(new Set([...(DEPARTMENTS || []), ...ALL_COMPANY_ENTITIES])), [DEPARTMENTS]);

  // 1. الاستماع للسجلات من Firestore
  const lastPublicMinisterHashRef = useRef<string>('');
  useEffect(() => {
    if (!isMinister || isExternal || !officialReports.length) return;
    const ministerItems = officialReports
      .filter((r: any) => !r.type || r.type === 'minister')
      .map((r: any) => ({
        id: r.id,
        department: String(r.department || ''),
        bookNumberDate: String(r.bookNumberDate || ''),
        subject: String(r.subject || ''),
        source: String(r.source || ''),
        concernedParty: String(r.concernedParty || ''),
        executionStatus: String(r.executionStatus || ''),
        rawStatus: String(r.rawStatus || ''),
        nonExecutionReason: String(r.nonExecutionReason || ''),
        month: String(r.month || ''),
      }));
    if (ministerItems.length === 0) return;

    const byEntityMap = new Map<string, { total: number; completed: number; inProgress: number; delayed: number }>();
    let total = 0;
    let completed = 0;
    let inProgress = 0;
    let delayed = 0;

    ministerItems.forEach((it) => {
      total++;
      const s = `${it.executionStatus} ${it.rawStatus}`.trim();
      const isDelayed = s.includes('غير منجز') || s.includes('متأخر') || s.includes('لم ينجز');
      const isDone = !isDelayed && (s.includes('منجز') || s.includes('مكتمل') || s.includes('تم '));
      const ent = it.department.trim() || 'غير محدد';
      if (!byEntityMap.has(ent)) byEntityMap.set(ent, { total: 0, completed: 0, inProgress: 0, delayed: 0 });
      const b = byEntityMap.get(ent)!;
      b.total++;
      if (isDone) { completed++; b.completed++; }
      else if (isDelayed) { delayed++; b.delayed++; }
      else { inProgress++; b.inProgress++; }
    });

    const ministerStats = {
      total,
      completed,
      inProgress,
      delayed,
      completionRate: total ? Math.round((completed / total) * 100) : 0,
      byEntity: Array.from(byEntityMap.entries())
        .map(([name, b]) => ({
          name,
          ...b,
          completionRate: b.total ? Math.round((b.completed / b.total) * 100) : 0,
        }))
        .sort((a, b) => b.total - a.total),
    };

    const hash = JSON.stringify({ ministerStats, count: ministerItems.length });
    if (hash === lastPublicMinisterHashRef.current) return;
    lastPublicMinisterHashRef.current = hash;
    const nowIso = new Date().toISOString();
    const todayBaghdad = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Baghdad',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    setDoc(doc(db, 'system_settings', 'public_minister_report_view'), { items: ministerItems, updatedAt: nowIso }, { merge: true }).catch(() => {});
    setDoc(
      doc(db, 'system_settings', 'public_stats_summary'),
      {
        ministerReport: ministerStats,
        ministerReportUpdatedAt: nowIso,
        updatedAt: nowIso,
        dailySnapshots: {
          [todayBaghdad]: {
            date: todayBaghdad,
            ministerReport: ministerStats,
            ministerReportUpdatedAt: nowIso,
            updatedAt: nowIso,
          },
        },
      },
      { merge: true }
    ).catch(() => {});
  }, [officialReports, isMinister, isExternal]);

  const autoPickedReportMonthRef = useRef<boolean>(false);
  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'official_reports'), orderBy('timestamp', 'desc')), 
      (s) => {
        const docs = s.docs.map(d => ({ id: d.id, ...d.data() }));
        setOfficialReports(docs);
        if (!autoPickedReportMonthRef.current && docs.length > 0) {
          const typedMonths = Array.from(
            new Set(
              docs
                .filter((d: any) => !d.type || d.type === type)
                .map((d: any) => String(d.month || ''))
                .filter(Boolean)
            )
          ).sort((a, b) => b.localeCompare(a));
          if (typedMonths.length > 0) {
            autoPickedReportMonthRef.current = true;
            setReportMonthFilter((prev) => (typedMonths.includes(prev) ? prev : typedMonths[0]));
          }
        }
      },
      (err) => {
        console.warn("Falling back onSnapshot query for official_reports:", err);
        onSnapshot(collection(db, 'official_reports'), (s) => setOfficialReports(s.docs.map(d => ({ id: d.id, ...d.data() }))));
      }
    );

    // استماع للتشكيلات غير المشمولة
    const unsubUncontacted = onSnapshot(collection(db, 'official_reports_uncontacted'), (snap) => {
      const map: Record<string, string[]> = {};
      snap.forEach(d => {
        map[d.id] = (d.data() as any).entities || [];
      });
      setUncontactedMap(map);
    });

    return () => {
      unsub();
      unsubUncontacted();
    };
  }, []);

  // 2. دمج بيانات شهر آذار المعتمدة افتراضياً إذا لم تكن مسجلة بالسيرفر
  const effectiveReports = useMemo(() => {
    const dbItems = safeArray(officialReports).filter(r => r && r.type === type);
    const hasMarchDbItems = dbItems.some(r => r.month === '2026-03');

    if (!hasMarchDbItems && isMinister && seedMarchMinisterRaw?.items?.length > 0) {
      const seedItems = seedMarchMinisterRaw.items.map((it: any, idx: number) => ({
        id: `seed_march_${idx + 1}`,
        ...it,
        isSeed: true
      }));
      return [...dbItems, ...seedItems];
    }
    return dbItems;
  }, [officialReports, type, isMinister]);

  // التشكيلات التي لم يرد إليها كتاب لهذا الشهر
  const currentUncontacted = useMemo(() => {
    const key = `${type}_${reportMonthFilter}`;
    if (uncontactedMap[key] && uncontactedMap[key].length > 0) {
      return uncontactedMap[key];
    }
    if (reportMonthFilter === '2026-03' && isMinister && seedMarchMinisterRaw?.uncontacted?.length > 0) {
      return seedMarchMinisterRaw.uncontacted;
    }
    return DEFAULT_UNCONTACTED_ENTITIES;
  }, [uncontactedMap, type, reportMonthFilter, isMinister]);

  // حفظ التشكيلات غير المشمولة في Firestore
  const handleSaveUncontacted = async (newEntities: string[]) => {
    try {
      const key = `${type}_${reportMonthFilter}`;
      await setDoc(doc(db, 'official_reports_uncontacted', key), {
        type,
        month: reportMonthFilter,
        entities: newEntities,
        updatedAt: serverTimestamp()
      });
      globalShowAlert('تم تحديث قائمة التشكيلات التي لم يرد إليها كتاب بنجاح', 'success');
    } catch (e: any) {
      console.error(e);
      globalShowAlert('تعذر حفظ التشكيلات: ' + (e?.message || ''), 'error');
    }
  };

  // فلترة السجلات المعتمدة
  const filteredReports = useMemo(() => {
    return safeArray(effectiveReports).filter(r => {
      if (!r) return false;
      if (r.type !== type) return false;
      if (reportMonthFilter && r.month !== reportMonthFilter) return false;
      
      // مطابقة حالة الإنجاز بدقة
      const st = String(r.executionStatus || '').trim();
      if (statusFilter !== 'all') {
        if (statusFilter === 'منجز' && !st.includes('منجز') && !st.includes('تم اعداد') && !st.includes('تم إعداد')) return false;
        if (statusFilter === 'قيد الإجراء' && (!st.includes('قيد') && !st.includes('متابعة'))) return false;
        if (statusFilter === 'غير منجز' && !st.includes('غير')) return false;
      }

      if (deptFilter !== 'all' && r.department !== deptFilter) return false;
      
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
             safeStringIncludes(r.concernedParty, searchQuery) ||
             safeStringIncludes(r.nonExecutionReason, searchQuery);
    });
  }, [effectiveReports, searchQuery, type, reportMonthFilter, statusFilter, deptFilter, isExternal, scopedEntity, isAdmin, isAllScopes]);

  // تجميع السجلات حسب الهيأة / التشكيل
  const groupedByDepartment = useMemo(() => {
    const map = new Map<string, any[]>();
    filteredReports.forEach(r => {
      const dept = String(r.department || 'تشكيلات عامة').trim();
      if (!map.has(dept)) map.set(dept, []);
      map.get(dept)!.push(r);
    });
    return Array.from(map.entries()).map(([dept, items]) => ({
      department: dept,
      items: items.sort((a, b) => (Number(a.seq) || 0) - (Number(b.seq) || 0)),
      total: items.length,
      completed: items.filter(i => String(i.executionStatus || '').includes('منجز') || String(i.executionStatus || '').includes('تم اعداد')).length,
      inProgress: items.filter(i => String(i.executionStatus || '').includes('قيد')).length,
      pending: items.filter(i => String(i.executionStatus || '').includes('غير')).length,
    }));
  }, [filteredReports]);

  // الإحصائيات الدقيقة للإنفوغرافيك
  const stats = useMemo(() => {
    const total = filteredReports.length;
    const completed = filteredReports.filter(r => {
      const s = String(r.executionStatus || '');
      return s.includes('منجز') || s.includes('تم اعداد') || s.includes('تم إعداد');
    }).length;
    const inProgress = filteredReports.filter(r => String(r.executionStatus || '').includes('قيد')).length;
    const pending = filteredReports.filter(r => String(r.executionStatus || '').includes('غير')).length;
    const activeDeptsCount = groupedByDepartment.length;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    return { 
      total, 
      completed, 
      inProgress, 
      pending, 
      activeDeptsCount, 
      completionRate,
      uncontactedCount: currentUncontacted.length
    };
  }, [filteredReports, groupedByDepartment, currentUncontacted]);

  // بيانات المخطط الدائري لحالة الإنجاز
  const statusPieData = useMemo(() => {
    return [
      { name: 'منجز', value: stats.completed, color: '#10b981' },
      { name: 'قيد الإجراء', value: stats.inProgress, color: '#c9951a' },
      { name: 'غير منجز', value: stats.pending, color: '#f43f5e' },
    ].filter(d => d.value > 0);
  }, [stats]);

  // بيانات المخطط الشريطي لأكثر الهيئات استلاماً للكتب
  const topEntitiesBarData = useMemo(() => {
    return [...groupedByDepartment]
      .sort((a, b) => b.total - a.total)
      .slice(0, 8)
      .map(g => ({
        name: g.department.replace(/^هيأة /, '').replace(/^شعبة /, ''),
        fullName: g.department,
        'منجز': g.completed,
        'قيد الإجراء': g.inProgress + g.pending,
        total: g.total
      }));
  }, [groupedByDepartment]);

  // بيانات توزيع الجهات الوارد منها الكتب
  const topSourcesData = useMemo(() => {
    const srcMap: Record<string, number> = {};
    filteredReports.forEach(r => {
      const s = String(r.source || 'أخرى').trim();
      if (!s) return;
      srcMap[s] = (srcMap[s] || 0) + 1;
    });
    return Object.entries(srcMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ name, count }));
  }, [filteredReports]);

  // حذف تقرير
  const handleDelete = async (item: any) => { 
    if (item.isSeed) {
      return globalShowAlert('هذا السجل معتمد تلقائياً من الملف الرسمي لشهر آذار', 'info');
    }
    globalShowConfirm('هل أنت متأكد من حذف هذا الكتاب نهائياً من الموقف الرسمي؟', async () => { 
      try {
        await deleteDoc(doc(db, 'official_reports', item.id));
        globalShowAlert('تم حذف الكتاب بنجاح', 'success');
      } catch(e: any) {
        console.error(e);
        globalShowAlert('تعذر حذف الكتاب: ' + (e?.message || ''), 'error');
      }
    });
  };

  // استيراد ذكي من إكسل
  const reportsFileRef = useRef<HTMLInputElement>(null);

  const handleImportExcel = async (file: File) => {
    try {
      globalShowAlert('جاري فحص واستيراد ملف الموقف الرسمي...', 'info');
      const parseResult = await parseOfficialMinisterExcel(file);

      if (!parseResult.items || parseResult.items.length === 0) {
        return globalShowAlert('لم يتم العثور على كتب أو سجلات مطابقة في الملف المرفق', 'error');
      }

      const targetMonth = parseResult.detectedMonth || reportMonthFilter;
      setReportMonthFilter(targetMonth);

      // حفظ التشكيلات غير المشمولة إذا وُجدت
      if (parseResult.uncontacted && parseResult.uncontacted.length > 0) {
        await handleSaveUncontacted(parseResult.uncontacted);
      }

      // جلب السجلات الحالية من Firestore
      const qCurrent = query(
        collection(db, 'official_reports'),
        where('type', '==', type),
        where('month', '==', targetMonth)
      );
      const snap = await getDocs(qCurrent);
      const existingList = snap.docs.map(d => ({ id: d.id, ref: d.ref, data: d.data() }));

      const cleanKey = (book: any, subj: any) => {
        const b = String(book || '').trim().toLowerCase().replace(/[\s\-_/\\,،.]+/g, '');
        const s = String(subj || '').trim().toLowerCase().replace(/[\s\-_/\\,،.]+/g, '');
        return `${b}___${s}`;
      };

      let addedCount = 0;
      let updatedCount = 0;

      let batch = writeBatch(db);
      let opCount = 0;

      for (const it of parseResult.items) {
        const itemDept = it.department || 'تشكيلات عامة';
        const impKey = cleanKey(it.bookNumberDate, it.subject);

        const matched = existingList.find(e => {
          const exKey = cleanKey(e.data.bookNumberDate, e.data.subject);
          return impKey.length > 5 && (impKey === exKey || (it.bookNumberDate && e.data.bookNumberDate === it.bookNumberDate));
        });

        if (matched) {
          batch.update(matched.ref, {
            department: itemDept,
            bookNumberDate: it.bookNumberDate || '',
            subject: it.subject || '',
            source: it.source || '',
            concernedParty: it.concernedParty || '',
            executionStatus: it.executionStatus || 'قيد الإجراء',
            rawStatus: it.rawStatus || '',
            nonExecutionReason: it.nonExecutionReason || '',
            updatedAt: serverTimestamp(),
          });
          updatedCount++;
        } else {
          const newRef = doc(collection(db, 'official_reports'));
          batch.set(newRef, {
            type,
            month: targetMonth,
            seq: it.seq,
            department: itemDept,
            bookNumberDate: it.bookNumberDate || '',
            subject: it.subject || '',
            source: it.source || '',
            concernedParty: it.concernedParty || '',
            executionStatus: it.executionStatus || 'قيد الإجراء',
            rawStatus: it.rawStatus || '',
            nonExecutionReason: it.nonExecutionReason || '',
            timestamp: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          addedCount++;
        }

        opCount++;
        if (opCount >= 400) {
          await batch.commit();
          batch = writeBatch(db);
          opCount = 0;
        }
      }

      if (opCount > 0) {
        await batch.commit();
      }

      globalShowAlert(`تم استيراد ${parseResult.items.length} كتاب بنجاح لشهر ${formatArabicMonthYear(targetMonth)} (${addedCount} جديد، ${updatedCount} تم تحديثه)`, 'success');
    } catch (e: any) {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء قراءة الملف: ' + (e?.message || ''), 'error');
    }
  };

  // تصدير إكسل رسمي مطابق 100%
  const handleExportOfficialExcel = async () => {
    try {
      globalShowAlert('جاري تصدير الموقف الرسمي المبوب إلى إكسل...', 'info');
      await exportOfficialMinisterXlsx({
        title: titleOfficialName,
        month: reportMonthFilter,
        items: filteredReports,
        uncontacted: currentUncontacted,
        signatories: {
          editor: 'المحرر / السيد طارق ناجي',
          divisionHead: 'مسؤول شعبة المتابعة اللوجستية / السيد حيدر رحمن خليف',
          departmentDirector: 'مدير قسم التنسيق والمتابعة المركزي / السيد علي صباح حسن',
          date: new Date().toLocaleDateString('ar-IQ')
        },
        fileName: `${titleOfficialName}_${reportMonthFilter}.xlsx`
      });
      globalShowAlert('تم تنزيل ملف الإكسل الرسمي بنجاح!', 'success');
    } catch (e: any) {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تصدير الإكسل: ' + (e?.message || ''), 'error');
    }
  };

  // تنزيل نموذج فارغ مطابق
  const handleDownloadBlankTemplate = async () => {
    try {
      await exportBlankOfficialMinisterTemplate({
        title: `نموذج_فارغ_${titleOfficialName}`,
        month: reportMonthFilter,
        fileName: `نموذج_فارغ_${titleOfficialName}_${reportMonthFilter}.xlsx`
      });
      globalShowAlert('تم تنزيل النموذج الفارغ المعتمد بنجاح!', 'success');
    } catch (e: any) {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تنزيل النموذج: ' + (e?.message || ''), 'error');
    }
  };

  // طباعة تقرير رسمي
  const handlePrint = () => {
    const reportTitle = `${titleOfficialName} - لشهر ${formatArabicMonthYear(reportMonthFilter)}`;
    
    let htmlContent = '';
    groupedByDepartment.forEach(group => {
      htmlContent += `
        <div style="margin-top: 18px; margin-bottom: 8px;">
          <h4 style="font-size: 14px; font-weight: 900; background: #e2e8f0; padding: 6px 12px; border: 1px solid #000; text-align: center; margin: 0;">
            ${group.department} (${group.total} كتاب)
          </h4>
          <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
            <thead>
              <tr style="background: #1f2c25; color: #fff;">
                <th style="border: 1px solid black; padding: 5px; width: 4%;">ت</th>
                <th style="border: 1px solid black; padding: 5px; width: 14%;">رقم وتاريخ الكتاب</th>
                <th style="border: 1px solid black; padding: 5px; width: 28%;">الموضوع</th>
                <th style="border: 1px solid black; padding: 5px; width: 15%;">الجهة الوارد منها الكتاب</th>
                <th style="border: 1px solid black; padding: 5px; width: 15%;">الجهة المعنية بالاجراء</th>
                <th style="border: 1px solid black; padding: 5px; width: 10%;">حالة التنفيذ</th>
                <th style="border: 1px solid black; padding: 5px; width: 14%;">غير المنجز (توضيح السبب)</th>
              </tr>
            </thead>
            <tbody>
              ${group.items.map((it, idx) => `
                <tr style="background: ${idx % 2 === 1 ? '#f8fafc' : '#fff'};">
                  <td style="border: 1px solid black; padding: 5px; text-align: center; font-weight: bold;">${idx + 1}</td>
                  <td style="border: 1px solid black; padding: 5px; text-align: center;">${it.bookNumberDate || '-'}</td>
                  <td style="border: 1px solid black; padding: 5px; text-align: right;">${it.subject || '-'}</td>
                  <td style="border: 1px solid black; padding: 5px; text-align: right;">${it.source || '-'}</td>
                  <td style="border: 1px solid black; padding: 5px; text-align: right;">${it.concernedParty || '-'}</td>
                  <td style="border: 1px solid black; padding: 5px; text-align: center; font-weight: bold;">${it.rawStatus || it.executionStatus || '-'}</td>
                  <td style="border: 1px solid black; padding: 5px; text-align: right;">${it.nonExecutionReason || '-'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    });

    const uncontactedHtml = currentUncontacted.length > 0 ? `
      <div style="margin-top: 25px; page-break-inside: avoid;">
        <h4 style="font-size: 13px; font-weight: bold; background: #475569; color: #fff; padding: 5px; text-align: center; border: 1px solid #000; margin: 0;">
          التشكيلات التي لم يرد إليها كتاب (${currentUncontacted.length})
        </h4>
        <div style="display: flex; flex-wrap: wrap; border: 1px solid #000; border-top: none; padding: 8px; background: #f1f5f9; font-size: 11px;">
          ${currentUncontacted.map(u => `<span style="display: inline-block; width: 25%; padding: 4px; font-weight: bold;">• ${u}</span>`).join('')}
        </div>
      </div>
    ` : '';

    const sigHtml = `
      <div style="margin-top: 30px; display: flex; justify-content: space-around; text-align: center; font-size: 12px; font-weight: bold; page-break-inside: avoid;">
        <div>
          <p>المحرر</p>
          <p style="margin-top: 25px;">طارق ناجي سعيد</p>
          <p style="font-size: 10px; font-style: italic;">${new Date().toLocaleDateString('ar-IQ')}</p>
        </div>
        <div>
          <p>مسؤول شعبة المتابعة اللوجستية</p>
          <p style="margin-top: 25px;">حيدر رحمن خليف</p>
          <p style="font-size: 10px; font-style: italic;">${new Date().toLocaleDateString('ar-IQ')}</p>
        </div>
        <div>
          <p>مدير قسم التنسيق والمتابعة المركزي</p>
          <p style="margin-top: 25px;">علي صباح حسن</p>
          <p style="font-size: 10px; font-style: italic;">${new Date().toLocaleDateString('ar-IQ')}</p>
        </div>
      </div>
    `;

    const html = `<!doctype html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>${reportTitle}</title>
  <style>
    @page { size: landscape; margin: 10mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; direction: rtl; color: #000; background: #fff; margin: 0; padding: 10px; }
    .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 12px; }
    .header h2 { font-size: 18px; margin: 0 0 4px 0; font-weight: 900; }
    .header h3 { font-size: 14px; margin: 0; font-weight: bold; color: #334155; }
  </style>
</head>
<body>
  <div class="header">
    <h2>وزارة النفط • شركة توزيع المنتجات النفطية</h2>
    <h2>قسم التنسيق والمتابعة المركزي • شعبة المتابعة اللوجستية</h2>
    <h3>${reportTitle}</h3>
  </div>
  ${htmlContent}
  ${uncontactedHtml}
  ${sigHtml}
  <script>
    window.onload = function() { window.print(); };
  </script>
</body>
</html>`;

    const w = window.open('', '_blank', 'noopener,noreferrer,width=1300,height=900');
    if (!w) return window.print();
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  const toggleDeptCollapse = (dept: string) => {
    setCollapsedDepts(prev => ({ ...prev, [dept]: !prev[dept] }));
  };

  return (
    <div className="space-y-6">
      {/* ── 1. ترويسة الصفحة والتحكم العام ── */}
      <div className={`relative overflow-hidden rounded-3xl p-5 sm:p-7 border ${themeConfig.cardBorder} bg-gradient-to-r ${themeConfig.headerBg} shadow-2xl backdrop-blur-2xl`}>
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
          <div className="flex items-center gap-3.5">
            <Link 
              href="/departments/logistics?tab=correspondence" 
              className="p-3 rounded-2xl bg-white/80 dark:bg-slate-800/90 hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 transition-all shadow-md hover:scale-105 flex items-center justify-center shrink-0"
              title="العودة لوحدة متابعة إجابات المراسلات"
            >
              <ArrowRight className="w-5 h-5"/>
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`px-3 py-0.5 rounded-full text-xs font-black border shadow-sm ${themeConfig.badgeClass}`}>
                  وحدة متابعة إجابات المراسلات
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                  {formatArabicMonthYear(reportMonthFilter)}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5"/> نسبة الإنجاز: {stats.completionRate}%
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5 mt-1.5">
                <FileText className={`w-7 h-7 ${themeConfig.iconColor}`}/> 
                {titleOfficialName}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium mt-0.5">
                {subtitleText}
              </p>
            </div>
          </div>

          {/* أزرار الإجراءات الرسمية */}
          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
            {/* محدد الشهر */}
            <div className="flex items-center gap-1.5 bg-white/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-600 rounded-2xl px-3 py-2 shadow-sm">
              <Calendar className="w-4 h-4 text-slate-400"/>
              <select
                value={reportMonthFilter}
                onChange={(e) => setReportMonthFilter(e.target.value)}
                className="bg-transparent text-xs font-black text-slate-800 dark:text-white outline-none cursor-pointer"
              >
                {['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].map(m => (
                  <option key={m} value={m} className="dark:bg-slate-800">
                    {formatArabicMonthYear(m)}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={handlePrint}
              className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-2xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-md hover:scale-105"
              title="طباعة الموقف الرسمي"
            >
              <Printer className="w-4 h-4"/> طباعة
            </button>

            <button
              type="button"
              onClick={handleExportOfficialExcel}
              className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-black text-xs flex items-center gap-1.5 transition-all shadow-md hover:scale-105"
              title="تصدير الموقف بصيغة إكسل مطابقة للمرفق الرسمي"
            >
              <Download className="w-4 h-4"/> تصدير إكسل رسمي
            </button>

            <button
              type="button"
              onClick={handleDownloadBlankTemplate}
              className="px-3 py-2.5 bg-blue-600/20 text-blue-600 dark:text-blue-400 border border-blue-500/30 hover:bg-blue-600/30 rounded-2xl font-bold text-xs flex items-center gap-1.5 transition-all"
              title="تنزيل نموذج إكسل فارغ معتمد وفق الهيكل الوزاري"
            >
              <FileDown className="w-4 h-4"/> نموذج فارغ
            </button>

            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => reportsFileRef.current?.click()}
                  className="px-3.5 py-2.5 bg-teal-600/20 text-teal-600 dark:text-teal-400 border border-teal-500/30 hover:bg-teal-600/30 rounded-2xl font-black text-xs flex items-center gap-1.5 transition-all shadow-sm"
                  title="استيراد وتحديث الموقف من ملف إكسل مطابق للمرفق"
                >
                  <Upload className="w-4 h-4"/> استيراد المرفق
                </button>

                <button
                  onClick={() => { setEditingItem(null); setRepSourceInput(''); setRepSubjInput(''); setShowReportForm(true); }}
                  className={`px-4 py-2.5 ${themeConfig.btnPrimary} rounded-2xl font-black text-xs flex items-center gap-1.5 shadow-lg transition-all hover:scale-105`}
                >
                  <Plus className="w-4 h-4"/> إضافة كتاب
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

        {/* ── 2. كروت الإنفوغرافيك الإحصائية الذكية الـ 6 ── */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mt-6 pt-5 border-t border-slate-200/50 dark:border-slate-700/50">
          {/* 1. إجمالي الكتب */}
          <div className="bg-white/70 dark:bg-slate-900/80 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-md text-center flex flex-col justify-between">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold block mb-1">
              إجمالي الكتب الواردة
            </span>
            <span className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white">
              {stats.total}
            </span>
            <span className="text-[10px] font-bold text-slate-400 mt-1">كتاب رسمي مسجل</span>
          </div>

          {/* 2. الكتب المنجزة */}
          <div className="bg-emerald-500/10 dark:bg-emerald-950/30 p-3.5 rounded-2xl border border-emerald-500/30 shadow-md text-center flex flex-col justify-between">
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center justify-center gap-1 mb-1">
              <CheckCircle2 className="w-3.5 h-3.5"/> الكتب المنجزة
            </span>
            <span className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400">
              {stats.completed}
            </span>
            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 rounded-md px-1 py-0.5 mt-1 inline-block">
              {stats.completionRate}% نسبة الإنجاز
            </span>
          </div>

          {/* 3. قيد الإجراء */}
          <div className="bg-amber-500/10 dark:bg-amber-950/30 p-3.5 rounded-2xl border border-amber-500/30 shadow-md text-center flex flex-col justify-between">
            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-bold flex items-center justify-center gap-1 mb-1">
              <Clock className="w-3.5 h-3.5"/> قيد الإجراء
            </span>
            <span className="text-xl sm:text-2xl font-black text-amber-600 dark:text-amber-400">
              {stats.inProgress}
            </span>
            <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 mt-1">
              إجراءات ومتابعات قائمة
            </span>
          </div>

          {/* 4. غير منجز */}
          <div className="bg-rose-500/10 dark:bg-rose-950/30 p-3.5 rounded-2xl border border-rose-500/30 shadow-md text-center flex flex-col justify-between">
            <span className="text-[11px] text-rose-600 dark:text-rose-400 font-bold flex items-center justify-center gap-1 mb-1">
              <AlertTriangle className="w-3.5 h-3.5"/> غير منجز / معلق
            </span>
            <span className="text-xl sm:text-2xl font-black text-rose-600 dark:text-rose-400">
              {stats.pending}
            </span>
            <span className="text-[10px] font-bold text-rose-700 dark:text-rose-300 mt-1">
              بانتظار إيضاح الإجراء
            </span>
          </div>

          {/* 5. التشكيلات النشطة */}
          <div className="bg-indigo-500/10 dark:bg-indigo-950/30 p-3.5 rounded-2xl border border-indigo-500/30 shadow-md text-center flex flex-col justify-between">
            <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-bold flex items-center justify-center gap-1 mb-1">
              <Building2 className="w-3.5 h-3.5"/> التشكيلات المستلمة
            </span>
            <span className="text-xl sm:text-2xl font-black text-indigo-600 dark:text-indigo-400">
              {stats.activeDeptsCount}
            </span>
            <span className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 mt-1">
              هيآت وفروع معنية
            </span>
          </div>

          {/* 6. تشكيلات لم يرد إليها كتاب */}
          <div className="bg-slate-500/10 dark:bg-slate-800/50 p-3.5 rounded-2xl border border-slate-500/30 shadow-md text-center flex flex-col justify-between">
            <span className="text-[11px] text-slate-600 dark:text-slate-300 font-bold flex items-center justify-center gap-1 mb-1">
              <ShieldAlert className="w-3.5 h-3.5"/> لم يرد إليها كتاب
            </span>
            <span className="text-xl sm:text-2xl font-black text-slate-700 dark:text-slate-200">
              {stats.uncontactedCount}
            </span>
            <span className="text-[10px] font-bold text-slate-500 mt-1">
              تشكيلات بدون كتب
            </span>
          </div>
        </div>
      </div>

      {/* ── 3. قسم المخططات والتحليل البياني المتقدم (Recharts) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* المخطط الدائري لحالة الإنجاز */}
        <div className="bg-white/80 dark:bg-[#0a1c13]/80 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <PieIcon className="w-5 h-5 text-emerald-500"/>
              <h3 className="font-black text-sm text-slate-800 dark:text-white">ميزان الإنجاز الكلي للكتب</h3>
            </div>
            <span className="text-xs font-bold text-slate-500">{stats.total} كتاب</span>
          </div>

          <div className="relative h-52 w-full flex items-center justify-center">
            {statusPieData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusPieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={75}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {statusPieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#12201a',
                      borderColor: '#334155',
                      borderRadius: '12px',
                      color: '#fff',
                      fontWeight: 'bold',
                      fontSize: '11px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-xs font-bold text-slate-400">لا توجد بيانات للعرض</div>
            )}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-black text-slate-800 dark:text-white leading-none">
                {stats.completionRate}%
              </span>
              <span className="text-[10px] text-slate-400 font-bold mt-1">نسبة الإنجاز</span>
            </div>
          </div>

          {/* مفاتيح التسمية */}
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-center">
            <div>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block mr-1"></span>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">منجز: {stats.completed}</span>
            </div>
            <div>
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block mr-1"></span>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">قيد الإجراء: {stats.inProgress}</span>
            </div>
            <div>
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block mr-1"></span>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">غير منجز: {stats.pending}</span>
            </div>
          </div>
        </div>

        {/* المخطط الشريطي لأكثر التشكيلات استلاماً للكتب */}
        <div className="bg-white/80 dark:bg-[#0a1c13]/80 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl flex flex-col justify-between lg:col-span-2">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-indigo-500"/>
              <h3 className="font-black text-sm text-slate-800 dark:text-white">
                أكثر الهيآت والفروع استلاماً للكتب الرسمية
              </h3>
            </div>
            <span className="text-xs font-bold text-slate-500">أعلى {topEntitiesBarData.length} تشكيلات</span>
          </div>

          <div className="h-56 w-full">
            {topEntitiesBarData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topEntitiesBarData} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" opacity={0.2} />
                  <XAxis 
                    dataKey="name" 
                    tick={{ fontSize: 10, fontWeight: 'bold', fill: 'currentColor' }} 
                    angle={-15} 
                    textAnchor="end"
                  />
                  <YAxis tick={{ fontSize: 10, fill: 'currentColor' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#12201a',
                      borderColor: '#334155',
                      borderRadius: '12px',
                      color: '#fff',
                      fontWeight: 'bold',
                      fontSize: '11px',
                    }}
                  />
                  <Legend verticalAlign="top" height={26} wrapperStyle={{ fontSize: '11px', fontWeight: 'bold' }} />
                  <Bar dataKey="منجز" fill="#10b981" radius={[4, 4, 0, 0]} barSize={16} />
                  <Bar dataKey="قيد الإجراء" fill="#c9951a" radius={[4, 4, 0, 0]} barSize={16} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-xs font-bold text-slate-400">
                لا توجد بيانات للعرض
              </div>
            )}
          </div>

          {/* الملخص السريع للجهات الوارد منها */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-black text-slate-600 dark:text-slate-400 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-500"/> أبرز الجهات الوارد منها:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {topSourcesData.map((s, idx) => (
                <span key={idx} className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                  {s.name} ({s.count})
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── 4. شريط الفلاتر والبحث والتحكم ── */}
      <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3 bg-white/80 dark:bg-[#0a1c13]/80 p-4 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-lg">
        {/* البحث السريع */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400"/>
          <input
            type="text"
            placeholder="بحث برقم وتاريخ الكتاب، الموضوع، الهيأة، الجهة الوارد منها، أو توضيح عدم الإنجاز..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl pr-10 pl-4 py-2.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 transition-all shadow-inner"
          />
        </div>

        {/* فلاتر المرحلة والتشكيل ونمط العرض */}
        <div className="flex flex-wrap items-center gap-2">
          {/* فلتر التشكيل */}
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl px-3 py-2 text-xs">
            <Building2 className="w-3.5 h-3.5 text-slate-400"/>
            <span className="font-bold text-slate-500 dark:text-slate-400">التشكيل:</span>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="bg-transparent font-black text-slate-800 dark:text-white outline-none cursor-pointer max-w-[160px] truncate"
            >
              <option value="all">كافة التشكيلات ({groupedByDepartment.length})</option>
              {groupedByDepartment.map(g => (
                <option key={g.department} value={g.department}>
                  {g.department} ({g.total})
                </option>
              ))}
            </select>
          </div>

          {/* فلاتر المرحلة السريعة */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900/90 p-1 rounded-2xl border border-slate-300 dark:border-slate-700">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${statusFilter === 'all' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-white'}`}
            >
              الكل ({stats.total})
            </button>
            <button
              onClick={() => setStatusFilter('منجز')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1 ${statusFilter === 'منجز' ? 'bg-emerald-600 text-white shadow-sm' : 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10'}`}
            >
              <CheckCircle2 className="w-3 h-3"/> منجز ({stats.completed})
            </button>
            <button
              onClick={() => setStatusFilter('قيد الإجراء')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1 ${statusFilter === 'قيد الإجراء' ? 'bg-amber-600 text-white shadow-sm' : 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/10'}`}
            >
              <Clock className="w-3 h-3"/> قيد الإجراء ({stats.inProgress})
            </button>
            <button
              onClick={() => setStatusFilter('غير منجز')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1 ${statusFilter === 'غير منجز' ? 'bg-rose-600 text-white shadow-sm' : 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'}`}
            >
              <AlertTriangle className="w-3 h-3"/> غير منجز ({stats.pending})
            </button>
          </div>

          {/* زر تبديل نمط العرض */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900/90 p-1 rounded-2xl border border-slate-300 dark:border-slate-700">
            <button
              onClick={() => setViewMode('grouped')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${viewMode === 'grouped' ? 'bg-slate-800 dark:bg-slate-700 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
              title="عرض مبوب حسب الهيآت والتشكيلات مطابق للمرفق الرسمي"
            >
              مبوب كالمرفق
            </button>
            <button
              onClick={() => setViewMode('flat')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${viewMode === 'flat' ? 'bg-slate-800 dark:bg-slate-700 text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'}`}
              title="عرض جدول شامل موحد لكافة الكتب"
            >
              جدول موحد
            </button>
          </div>
        </div>
      </div>

      {/* ── 5. قسم التشكيلات التي لم يرد إليها كتاب ── */}
      {currentUncontacted.length > 0 && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-[#0a1c13]/70 shadow-lg overflow-hidden transition-all">
          <div 
            onClick={() => setShowUncontactedPanel(prev => !prev)}
            className="p-4 bg-slate-100/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700/80 flex items-center justify-between cursor-pointer hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-5 h-5 text-slate-500 dark:text-slate-400"/>
              <h3 className="text-sm font-black text-slate-800 dark:text-white">
                التشكيلات التي لم يرد إليها كتاب لهذا الشهر ({currentUncontacted.length} تشكيلاً)
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                مثبتة رسمياً في ملحق الموقف
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500">
                {showUncontactedPanel ? 'طي القسم' : 'عرض التشكيلات'}
              </span>
              {showUncontactedPanel ? <ChevronUp className="w-4 h-4 text-slate-500"/> : <ChevronDown className="w-4 h-4 text-slate-500"/>}
            </div>
          </div>

          {showUncontactedPanel && (
            <div className="p-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
                {currentUncontacted.map((u, idx) => (
                  <div 
                    key={idx}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 shadow-sm"
                  >
                    <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0"></span>
                    <span className="truncate">{u}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── 6. شريط أدوات التحكم وحجم الجدول (Zoom) ── */}
      <div className="flex items-center justify-between gap-3 px-2">
        <span className="text-xs font-black text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <Layers className="w-4 h-4 text-indigo-500"/>
          <span>سجلات الموقف الرسمي ({filteredReports.length} كتاب عبر {groupedByDepartment.length} تشكيل):</span>
        </span>

        <TableControlToolbar 
          zoom={tableZoom} 
          onZoomChange={setTableZoom} 
          containerRef={tableContainerRef} 
        />
      </div>

      {/* ── 7. عرض الجداول الرسمية (مبوب حسب التشكيل أو جدول موحد) ── */}
      <div 
        ref={tableContainerRef}
        style={{ transform: `scale(${tableZoom})`, transformOrigin: 'top right' }}
        className="transition-transform duration-200 space-y-6"
      >
        {filteredReports.length === 0 ? (
          <div className="bg-white/80 dark:bg-[#0a1c13]/80 rounded-3xl p-12 text-center border border-slate-200 dark:border-slate-800 shadow-xl">
            <FileText className="w-14 h-14 mx-auto text-slate-300 dark:text-slate-600 mb-3"/>
            <h3 className="text-base font-black text-slate-700 dark:text-slate-300">لا توجد كتب مسجلة تطابق خيارات الفلترة المحددة</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              يمكنك استيراد المرفق الرسمي لشهر آذار 2026 أو إضافة كتب جديدة مباشرة
            </p>
          </div>
        ) : viewMode === 'grouped' ? (
          /* ── العرض المبوب كالمرفق الرسمي ── */
          groupedByDepartment.map((group) => {
            const isCollapsed = Boolean(collapsedDepts[group.department]);
            return (
              <div 
                key={group.department}
                className="bg-white/90 dark:bg-[#0a1c13]/90 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden transition-all"
              >
                {/* ترويسة التشكيل (مطابقة لسطر الإكسل المدمج) */}
                <div 
                  onClick={() => toggleDeptCollapse(group.department)}
                  className="px-5 py-3.5 bg-gradient-to-r from-slate-100 via-slate-50 to-slate-100 dark:from-slate-800 dark:via-slate-800/90 dark:to-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between cursor-pointer hover:bg-slate-200/60 dark:hover:bg-slate-750 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Building2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400"/>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      {group.department}
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
                      {group.total} كتاب
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="hidden sm:flex items-center gap-2 text-xs font-bold">
                      <span className="text-emerald-600 dark:text-emerald-400">منجز: {group.completed}</span>
                      <span className="text-slate-400">•</span>
                      <span className="text-amber-600 dark:text-amber-400">قيد الإجراء: {group.inProgress}</span>
                      {group.pending > 0 && (
                        <>
                          <span className="text-slate-400">•</span>
                          <span className="text-rose-600 dark:text-rose-400">غير منجز: {group.pending}</span>
                        </>
                      )}
                    </div>
                    {isCollapsed ? <ChevronDown className="w-5 h-5 text-slate-400"/> : <ChevronUp className="w-5 h-5 text-slate-400"/>}
                  </div>
                </div>

                {/* جدول الكتب التابع لهذا التشكيل */}
                {!isCollapsed && (
                  <div className="overflow-x-auto custom-scrollbar">
                    <table className="w-full text-right border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-800 dark:bg-slate-900 text-white font-black text-center border-b border-slate-700">
                          <th className="p-3 w-12 border-l border-slate-700/80">ت</th>
                          <th className="p-3 w-48 border-l border-slate-700/80">رقم وتاريخ الكتاب</th>
                          <th className="p-3 min-w-[280px] border-l border-slate-700/80 text-right">الموضوع</th>
                          <th className="p-3 w-48 border-l border-slate-700/80 text-right">الجهة الوارد منها الكتاب</th>
                          <th className="p-3 w-48 border-l border-slate-700/80 text-right">الجهة المعنية بالإجراء</th>
                          <th className="p-3 w-44 border-l border-slate-700/80">حالة التنفيذ</th>
                          <th className="p-3 min-w-[220px] border-l border-slate-700/80 text-right">غير المنجز (توضيح سبب عدم الإنجاز)</th>
                          <th className="p-3 w-20">الإجراءات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                        {group.items.map((it, idx) => {
                          const isDone = String(it.executionStatus || '').includes('منجز') || String(it.executionStatus || '').includes('تم اعداد');
                          const isProg = String(it.executionStatus || '').includes('قيد');
                          const isPending = String(it.executionStatus || '').includes('غير');

                          return (
                            <tr 
                              key={it.id || idx}
                              className={`transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${idx % 2 === 1 ? 'bg-slate-50/50 dark:bg-slate-900/30' : ''}`}
                            >
                              <td className="p-3 text-center font-bold text-slate-600 dark:text-slate-400 border-l border-slate-200 dark:border-slate-800">
                                {idx + 1}
                              </td>
                              <td className="p-3 text-center font-bold text-slate-800 dark:text-slate-200 border-l border-slate-200 dark:border-slate-800 whitespace-nowrap">
                                <span className="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-mono font-bold">
                                  {it.bookNumberDate || '-'}
                                </span>
                              </td>
                              <td className="p-3 font-bold text-slate-900 dark:text-white border-l border-slate-200 dark:border-slate-800 leading-relaxed">
                                {it.subject || '-'}
                              </td>
                              <td className="p-3 text-slate-700 dark:text-slate-300 font-bold border-l border-slate-200 dark:border-slate-800">
                                {it.source || '-'}
                              </td>
                              <td className="p-3 text-slate-700 dark:text-slate-300 font-bold border-l border-slate-200 dark:border-slate-800">
                                {it.concernedParty || '-'}
                              </td>
                              <td className="p-3 text-center border-l border-slate-200 dark:border-slate-800">
                                <span className={`px-2.5 py-1 rounded-lg text-[11px] font-black inline-flex items-center gap-1 border ${
                                  isDone 
                                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' 
                                    : isProg 
                                      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20' 
                                      : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                                }`}>
                                  {isDone && <CheckCircle2 className="w-3 h-3"/>}
                                  {isProg && <Clock className="w-3 h-3"/>}
                                  {isPending && <AlertTriangle className="w-3 h-3"/>}
                                  <span>{it.rawStatus || it.executionStatus || 'قيد الإجراء'}</span>
                                </span>
                              </td>
                              <td className="p-3 text-slate-600 dark:text-slate-400 font-medium border-l border-slate-200 dark:border-slate-800 leading-relaxed">
                                {it.nonExecutionReason || '-'}
                              </td>
                              <td className="p-3 text-center">
                                <div className="flex items-center justify-center gap-1">
                                  {canEdit && (
                                    <>
                                      <button
                                        onClick={() => { setEditingItem(it); setRepSourceInput(it.source || ''); setRepSubjInput(it.subject || ''); setShowReportForm(true); }}
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                        title="تعديل الكتاب"
                                      >
                                        <Edit className="w-3.5 h-3.5"/>
                                      </button>
                                      <button
                                        onClick={() => handleDelete(it)}
                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                                        title="حذف الكتاب"
                                      >
                                        <Trash2 className="w-3.5 h-3.5"/>
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          /* ── العرض الموحد ── */
          <div className="bg-white/90 dark:bg-[#0a1c13]/90 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-800 dark:bg-slate-900 text-white font-black text-center border-b border-slate-700">
                    <th className="p-3 w-12 border-l border-slate-700">ت</th>
                    <th className="p-3 w-44 border-l border-slate-700 text-right">التشكيل / الهيأة</th>
                    <th className="p-3 w-44 border-l border-slate-700">رقم وتاريخ الكتاب</th>
                    <th className="p-3 min-w-[280px] border-l border-slate-700 text-right">الموضوع</th>
                    <th className="p-3 w-44 border-l border-slate-700 text-right">الجهة الوارد منها</th>
                    <th className="p-3 w-44 border-l border-slate-700 text-right">المعنية بالإجراء</th>
                    <th className="p-3 w-40 border-l border-slate-700">الحالة</th>
                    <th className="p-3 min-w-[200px] border-l border-slate-700 text-right">غير المنجز (توضيح السبب)</th>
                    <th className="p-3 w-20">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredReports.map((it, idx) => {
                    const isDone = String(it.executionStatus || '').includes('منجز') || String(it.executionStatus || '').includes('تم اعداد');
                    const isProg = String(it.executionStatus || '').includes('قيد');
                    return (
                      <tr key={it.id || idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="p-3 text-center font-bold text-slate-500 border-l border-slate-200 dark:border-slate-800">{idx + 1}</td>
                        <td className="p-3 font-bold text-indigo-700 dark:text-indigo-400 border-l border-slate-200 dark:border-slate-800">{it.department}</td>
                        <td className="p-3 text-center font-bold border-l border-slate-200 dark:border-slate-800">{it.bookNumberDate || '-'}</td>
                        <td className="p-3 font-bold text-slate-900 dark:text-white border-l border-slate-200 dark:border-slate-800">{it.subject}</td>
                        <td className="p-3 font-medium border-l border-slate-200 dark:border-slate-800">{it.source}</td>
                        <td className="p-3 font-medium border-l border-slate-200 dark:border-slate-800">{it.concernedParty}</td>
                        <td className="p-3 text-center border-l border-slate-200 dark:border-slate-800">
                          <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black border ${isDone ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' : isProg ? 'bg-amber-500/10 text-amber-600 border-amber-500/20' : 'bg-rose-500/10 text-rose-600 border-rose-500/20'}`}>
                            {it.rawStatus || it.executionStatus || 'قيد الإجراء'}
                          </span>
                        </td>
                        <td className="p-3 text-slate-500 border-l border-slate-200 dark:border-slate-800">{it.nonExecutionReason || '-'}</td>
                        <td className="p-3 text-center">
                          {canEdit && (
                            <div className="flex items-center justify-center gap-1">
                              <button onClick={() => { setEditingItem(it); setRepSourceInput(it.source || ''); setRepSubjInput(it.subject || ''); setShowReportForm(true); }} className="p-1 hover:text-indigo-600"><Edit className="w-3.5 h-3.5"/></button>
                              <button onClick={() => handleDelete(it)} className="p-1 hover:text-rose-600"><Trash2 className="w-3.5 h-3.5"/></button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── 8. كتلة التوقيعات الرسمية المعتمدة ── */}
        <div className="bg-white/80 dark:bg-[#0a1c13]/80 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xl">
          <h4 className="text-xs font-black text-slate-400 mb-4 text-center">التوقيعات والمصادقات الإدارية الرسمية</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-center text-xs">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-400 block mb-2 font-bold">المحرر</span>
              <span className="text-sm font-black text-slate-800 dark:text-white block">السيد طارق ناجي سعيد</span>
              <span className="text-[10px] text-slate-400 font-mono mt-1 block">{new Date().toLocaleDateString('ar-IQ')}</span>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-400 block mb-2 font-bold">مسؤول شعبة المتابعة اللوجستية</span>
              <span className="text-sm font-black text-slate-800 dark:text-white block">السيد حيدر رحمن خليف</span>
              <span className="text-[10px] text-slate-400 font-mono mt-1 block">{new Date().toLocaleDateString('ar-IQ')}</span>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-400 block mb-2 font-bold">مدير قسم التنسيق والمتابعة المركزي</span>
              <span className="text-sm font-black text-slate-800 dark:text-white block">السيد علي صباح حسن</span>
              <span className="text-[10px] text-slate-400 font-mono mt-1 block">{new Date().toLocaleDateString('ar-IQ')}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── 9. نافذة إضافة / تعديل كتاب ── */}
      <AnimatePresence>
        {showReportForm && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-2xl max-w-xl w-full text-right"
            >
              <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
                <h3 className="font-black text-base text-slate-900 dark:text-white">
                  {editingItem ? 'تعديل كتاب رسمي' : 'إضافة كتاب رسمي جديد للموقف'}
                </h3>
                <button 
                  onClick={() => setShowReportForm(false)}
                  className="p-1 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5"/>
                </button>
              </div>

              <form onSubmit={async (e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                const payload = {
                  type,
                  month: reportMonthFilter,
                  department: String(formData.get('department') || '').trim(),
                  bookNumberDate: String(formData.get('bookNumberDate') || '').trim(),
                  subject: String(formData.get('subject') || '').trim(),
                  source: String(formData.get('source') || '').trim(),
                  concernedParty: String(formData.get('concernedParty') || '').trim(),
                  executionStatus: String(formData.get('executionStatus') || 'قيد الإجراء').trim(),
                  nonExecutionReason: String(formData.get('nonExecutionReason') || '').trim(),
                  updatedAt: serverTimestamp(),
                };

                try {
                  if (editingItem && !editingItem.isSeed) {
                    await updateDoc(doc(db, 'official_reports', editingItem.id), payload);
                    globalShowAlert('تم تحديث بيانات الكتاب بنجاح', 'success');
                  } else {
                    await addDoc(collection(db, 'official_reports'), {
                      ...payload,
                      timestamp: serverTimestamp()
                    });
                    globalShowAlert('تمت إضافة الكتاب إلى الموقف بنجاح', 'success');
                  }
                  void emitDivisionReportBroadcast({
                    divisionKey: 'logistics',
                    reportKey: type,
                    reportTitle: type === 'minister' ? 'تقارير السيد الوزير' : 'تقارير السيد الوكيل',
                    tab: type,
                    targetUrl: `/departments/logistics?tab=${encodeURIComponent(type)}`,
                    extraPermKeys: [type, 'logistics_follow_up'],
                    actorName: String(dbUser?.name || 'موظف الشعبة'),
                    actorUid: String(dbUser?.uid || ''),
                  });
                  setShowReportForm(false);
                } catch(err: any) {
                  console.error(err);
                  globalShowAlert('حدث خطأ أثناء الحفظ: ' + (err?.message || ''), 'error');
                }
              }} className="space-y-4 mt-4 text-xs font-bold">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">الهيأة / التشكيل المعني *</label>
                  <select
                    name="department"
                    defaultValue={editingItem?.department || combinedDepts[0]}
                    required
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-slate-800 dark:text-white"
                  >
                    {combinedDepts.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">رقم وتاريخ الكتاب *</label>
                    <input
                      name="bookNumberDate"
                      type="text"
                      defaultValue={editingItem?.bookNumberDate || ''}
                      placeholder="مثال: 2606913 في 1/3/2026"
                      required
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-slate-800 dark:text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">الجهة الوارد منها الكتاب *</label>
                    <input
                      name="source"
                      type="text"
                      defaultValue={editingItem?.source || 'مكتب رئيس مجلس الوزراء'}
                      placeholder="مثال: مكتب رئيس مجلس الوزراء / وزارة النفط"
                      required
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-slate-800 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">الموضوع *</label>
                  <textarea
                    name="subject"
                    rows={2}
                    defaultValue={editingItem?.subject || ''}
                    placeholder="موضوع الكتاب ومضمون التوجيه..."
                    required
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-slate-800 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">الجهة المعنية بالإجراء</label>
                    <input
                      name="concernedParty"
                      type="text"
                      defaultValue={editingItem?.concernedParty || ''}
                      placeholder="مثال: قسم الميزانية / شعبة المحطات"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 mb-1">حالة التنفيذ *</label>
                    <select
                      name="executionStatus"
                      defaultValue={editingItem?.executionStatus || 'قيد الإجراء'}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-slate-800 dark:text-white"
                    >
                      <option value="منجز">منجز</option>
                      <option value="قيد الإجراء">قيد الإجراء</option>
                      <option value="غير منجز">غير منجز</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-slate-400 mb-1">غير المنجز (توضيح الإجراء وسبب عدم الإنجاز)</label>
                  <textarea
                    name="nonExecutionReason"
                    rows={2}
                    defaultValue={editingItem?.nonExecutionReason || ''}
                    placeholder="إيضاح تفاصيل الإجراء أو مسار المراسلة..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-slate-800 dark:text-white"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowReportForm(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 font-bold"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black shadow-lg"
                  >
                    {editingItem ? 'حفظ التعديلات' : 'إضافة الكتاب للموقف'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
