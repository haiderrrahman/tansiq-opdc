"use client";

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { db } from '@/lib/firebase';
import {
  collection,
  onSnapshot,
  addDoc,
  updateDoc,
  serverTimestamp,
  query,
  orderBy,
  deleteDoc,
  doc,
  getDocs,
  writeBatch,
} from 'firebase/firestore';
import {
  Users,
  Search,
  Trash2,
  Edit,
  CheckCircle2,
  AlertCircle,
  FileText,
  Plus,
  X,
  Printer,
  ChevronRight,
  ChevronLeft,
  Layers,
  Zap,
  Download,
  Clock,
  Upload,
  FileDown,
  ShieldAlert,
  AlertTriangle,
  Eye,
  RefreshCw,
  FileCheck,
  Building,
  CheckCircle,
  XCircle,
} from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from 'recharts';
import { AnimatePresence, motion } from 'motion/react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { exportBlankExcelTemplate, parseExcelFileForFields, type XlsxField } from '@/lib/xlsxReports';
import {
  exportComprehensiveCommitteesXlsx,
  exportFinancialAuditXlsx,
  printFinancialAuditReport,
  printComprehensiveCommitteesReport,
  type CommitteeItem,
} from '@/lib/committeesReports';
import { isProgrammerRole } from '@/lib/departments';
import seedCommitteesRaw from '@/data/committees_2026_seed.json';

const seedCommittees: CommitteeItem[] = seedCommitteesRaw as CommitteeItem[];

const COMMITTEES_FIELDS: XlsxField[] = [
  { name: 'seq', label: 'التسلسل', aliases: ['ت', 'التسلسل', 'تسلسل', 'الرقم'] },
  {
    name: 'adminOrderNumberAndDate',
    label: 'رقم وتاريخ تشكيل اللجنة',
    aliases: ['رقم وتاريخ تشكيل اللجنة', 'رقم الامر الاداري بتشكيل اللجنة وتاريخه', 'رقم وتاريخ أمر تشكيلها', 'رقم الأمر وتاريخه', 'رقم وتاريخ تشكيل اللجنه'],
  },
  {
    name: 'headAndMembers',
    label: 'اسماء رئيس اللجنة والاعضاء',
    aliases: ['اسماء رئيس اللجنة والاعضاء', 'رئيس اللجنة والاعضاء', 'اسم اللجنة', 'رئيس اللجنة', 'الاعضاء', 'اسماء رئيس اللجنه والاعضاء'],
  },
  {
    name: 'type',
    label: 'نوع اللجنة',
    aliases: ['نوع اللجنة', 'النوع', 'نوع اللجنة (تحقيقية / تدقيقية)', 'تحقيقية / تدقيقية', 'دائمية/تحقيقية'],
  },
  {
    name: 'subject',
    label: 'موضوع اللجنة والمهام المكلفة بها',
    aliases: ['موضوع اللجنة والمهام المكلفة بها', 'موضوع اللجنة (المهام المكلفة بها)', 'موضوع اللجنة', 'الموضوع', 'المهام المكلفة بها'],
  },
  {
    name: 'status',
    label: 'حالة انجاز اللجنة',
    aliases: ['حالة انجاز اللجنة  مستمر / منجز / متاخر', 'حالة انجاز اللجنة', 'حالة اللجنة', 'حالة اللجنة (منجزة/مستمرة/متأخرة)', 'الحالة'],
  },
  {
    name: 'legalRecommendations',
    label: 'رفع التوصيات الى القانونية',
    aliases: ['رفع التوصيات الى القانونية', 'التوصيات', 'رفع التوصيات إلى القانونية'],
  },
  {
    name: 'dgApproval',
    label: 'المصادقة من قبل المدير العام',
    aliases: ['المصادقة من قبل المدير العام', 'مصادقة المدير العام', 'المصادقة'],
  },
  {
    name: 'completionReportDate',
    label: 'تاريخ تقرير انجاز اللجنة',
    aliases: ['تاريخ تقرير انجاز اللجنة', 'تاريخ تقرير انجاز عمل اللجنة', 'تاريخ تقرير إنجاز اللجنة', 'تاريخ تقرير إنجاز عمل اللجنة', 'تاريخ التقرير'],
  },
  {
    name: 'delayReasons',
    label: 'اسباب التاخير',
    aliases: ['اسباب التاخير', 'أسباب التأخير', 'اسباب التأخير', 'أسباب التاخير'],
  },
  {
    name: 'followupInquiries',
    label: 'الاستفسارات من قبل المتابعة',
    aliases: ['الاستفسارات من قبل المتابعة', 'استفسارات المتابعة', 'الاستفسارات'],
  },
  {
    name: 'headResponse',
    label: 'اجابة رئيس اللجنة',
    aliases: ['اجابة رئيس اللجنة', 'إجابة رئيس اللجنة', 'اجابة رئيس اللجنه'],
  },
  {
    name: 'workplace',
    label: 'اسم الهيأة او الفرع',
    aliases: ['اسم الهيأة او الفرع', 'اسم الهيئة او الفرع', 'الهيأة او الفرع', 'الهيئة أو الفرع', 'اسم الهيئة أو الفرع', 'الجهة', 'مقر العمل', 'مقر عمله'],
  },
];

const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);
const safeStringIncludes = (source: any, query: any) => {
  if (source == null) return false;
  if (query == null || query === '') return true;
  return String(source).toLowerCase().includes(String(query).toLowerCase());
};

const normalizeStatus = (status: any) => {
  const s = String(status || '').trim();
  if (s.includes('منجز') || s.includes('مكتمل')) return 'منجز';
  if (s.includes('متأخر') || s.includes('متاخر')) return 'متأخر';
  if (s.includes('ملغاة') || s.includes('ملغى')) return 'ملغاة';
  return 'مستمر';
};

const isIntegrityCase = (item: any) => {
  const txt = `${item.subject || ''} ${item.name || ''} ${item.headAndMembers || ''} ${item.followupInquiries || ''} ${item.legalRecommendations || ''} ${item.delayReasons || ''}`;
  return txt.includes('نزاهة') || txt.includes('النزاهة') || txt.includes('هيئة النزاهة') || txt.includes('قضية جزائية');
};

const renderScreenPieLabel = ({ cx, cy, midAngle, outerRadius, name, value, percent }: any) => {
  if (!value) return null;
  const RADIAN = Math.PI / 180;
  const radius = outerRadius + 20;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="#1e293b" className="dark:fill-slate-200" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" fontSize="11" fontWeight="bold">
      {name} ({value})
    </text>
  );
};

export default function CommitteesTab({ dbUser, user, DEPARTMENTS }: any) {
  const [firestoreCommittees, setFirestoreCommittees] = useState<any[]>([]);
  const [useFallbackSeed, setUseFallbackSeed] = useState(false);
  const [isSyncingSeed, setIsSyncingSeed] = useState(false);

  // الفلاتر والبحث
  const [searchQuery, setSearchQuery] = useState('');
  const [smartCategory, setSmartCategory] = useState<
    'all' | 'permanent' | 'investigative' | 'integrity' | 'completed' | 'uncompleted' | 'pending_approval' | 'cancelled'
  >('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [entityFilter, setEntityFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [onlyIntegrity, setOnlyIntegrity] = useState(false);
  const [onlyDelayed, setOnlyDelayed] = useState(false);

  // الصفحات
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(25);

  // النوافذ المنبثقة
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<any>(null);
  const [showCommitteeForm, setShowCommitteeForm] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);

  // تنبيهات Toast
  const [toastMessage, setToastMessage] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const committeesFileRef = useRef<HTMLInputElement>(null);

  const isDivisionHead =
    isProgrammerRole(dbUser) ||
    isProgrammerRole(user) ||
    ['admin', 'branch_manager', 'department_manager', 'director', 'مدير قسم', 'مدير القسم', 'مسؤول شعبة'].includes((dbUser?.role || '').toLowerCase().trim()) ||
    (dbUser?.position && (dbUser.position.includes('مسؤول شعبة') || dbUser.position.includes('مسؤول الشعبة'))) ||
    (dbUser?.name && (dbUser.name.includes('حيدر رحمن') || dbUser.name.includes('حيدر')));

  const canEditComms = isDivisionHead || dbUser?.role === 'admin' || dbUser?.permissions?.committees === 'edit';

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ message, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // الاستماع لبيانات Firestore
  useEffect(() => {
    const q = query(collection(db, 'committees'), orderBy('seq', 'asc'));
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        if (!snapshot.empty) {
          const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
          setFirestoreCommittees(items);
          setUseFallbackSeed(false);
        } else {
          setFirestoreCommittees([]);
          setUseFallbackSeed(true);
        }
      },
      (err) => {
        console.warn('Firestore snapshot error for committees, using fallback seed:', err);
        setUseFallbackSeed(true);
      }
    );
    return () => unsub();
  }, []);

  // البيانات النشطة (من Firestore أو من بيانات 2026 المعتمدة الجاهزة)
  const allCommittees: CommitteeItem[] = useMemo(() => {
    if (!useFallbackSeed && firestoreCommittees.length > 0) {
      return firestoreCommittees;
    }
    return seedCommittees;
  }, [useFallbackSeed, firestoreCommittees]);

  // قائمة الهيئات والأفرع الفريدة
  const uniqueEntities = useMemo(() => {
    const set = new Set<string>();
    allCommittees.forEach((c) => {
      if (c.workplace && typeof c.workplace === 'string' && c.workplace.trim()) {
        set.add(c.workplace.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [allCommittees]);

  // قائمة أنواع اللجان
  const uniqueTypes = useMemo(() => {
    const set = new Set<string>();
    allCommittees.forEach((c) => {
      if (c.type && typeof c.type === 'string' && c.type.trim()) {
        set.add(c.type.trim());
      }
    });
    return Array.from(set);
  }, [allCommittees]);

  // إحصاء عدد القضايا المحالة لنفس الأمر الإداري
  const orderCaseCounts = useMemo(() => {
    const map: Record<string, number> = {};
    allCommittees.forEach((c) => {
      const num = (c.adminOrderNumber || '').trim();
      if (num && num !== '-') {
        map[num] = (map[num] || 0) + 1;
      }
    });
    return map;
  }, [allCommittees]);

  // تصفية البيانات الذكية
  const filteredCommittees = useMemo(() => {
    return safeArray(allCommittees).filter((c) => {
      // 1. بحث نصي
      const matchesSearch =
        safeStringIncludes(c.adminOrderNumberAndDate, searchQuery) ||
        safeStringIncludes(c.adminOrderNumber, searchQuery) ||
        safeStringIncludes(c.headAndMembers, searchQuery) ||
        safeStringIncludes(c.headName, searchQuery) ||
        safeStringIncludes(c.subject, searchQuery) ||
        safeStringIncludes(c.name, searchQuery) ||
        safeStringIncludes(c.workplace, searchQuery) ||
        safeStringIncludes(c.delayReasons, searchQuery) ||
        safeStringIncludes(c.legalRecommendations, searchQuery) ||
        safeStringIncludes(c.followupInquiries, searchQuery);

      if (!matchesSearch) return false;

      const normStatus = normalizeStatus(c.status || c.statusRaw);
      const combined = ((c.type || '') + ' ' + (c.name || '') + ' ' + (c.subject || '')).toLowerCase();

      // 2. فلتر الفئات الذكية للوحة المتابعة
      if (smartCategory === 'permanent') {
        if (!combined.includes('دائمية')) return false;
      } else if (smartCategory === 'investigative') {
        if (!combined.includes('تحقيقية')) return false;
      } else if (smartCategory === 'integrity') {
        if (!isIntegrityCase(c)) return false;
      } else if (smartCategory === 'completed') {
        if (normStatus !== 'منجز') return false;
      } else if (smartCategory === 'uncompleted') {
        if (normStatus === 'منجز' || normStatus === 'ملغاة') return false;
      } else if (smartCategory === 'pending_approval') {
        const isPending =
          normStatus.includes('مصادقة') ||
          Boolean(c.legalRecommendations?.includes('رفع التوصيات') && !c.dgApproval);
        if (!isPending) return false;
      } else if (smartCategory === 'cancelled') {
        if (normStatus !== 'ملغاة') return false;
      }

      // 3. فلتر الحالة
      if (statusFilter !== 'all' && normStatus !== statusFilter) {
        return false;
      }

      // 4. فلتر الجهة / الفرع
      if (entityFilter !== 'all' && (c.workplace || '').trim() !== entityFilter) {
        return false;
      }

      // 5. فلتر النوع
      if (typeFilter !== 'all' && (c.type || '').trim() !== typeFilter) {
        return false;
      }

      // 6. فلتر قضايا النزاهة فقط
      if (onlyIntegrity && !isIntegrityCase(c)) {
        return false;
      }

      // 7. فلتر اللجان المتأخرة فقط
      if (onlyDelayed && normStatus !== 'متأخر') {
        return false;
      }

      return true;
    });
  }, [allCommittees, searchQuery, smartCategory, statusFilter, entityFilter, typeFilter, onlyIntegrity, onlyDelayed]);

  // إحصائيات عامة ذكية تطابق الأقسام الـ 8 المطلوبة
  const stats = useMemo(() => {
    let total = allCommittees.length;
    let permanent = 0;       // دائمية
    let investigative = 0;   // تحقيقية
    let integrity = 0;       // نزاهة
    let completed = 0;       // منجزة
    let uncompleted = 0;     // غير منجزة
    let pendingApproval = 0; // قيد المصادقة
    let cancelled = 0;       // ملغاة
    let delayed = 0;         // متأخرة
    let inProgress = 0;      // مستمرة

    allCommittees.forEach((c) => {
      const s = normalizeStatus(c.status || c.statusRaw);
      const combined = ((c.type || '') + ' ' + (c.name || '') + ' ' + (c.subject || '')).toLowerCase();

      if (combined.includes('دائمية')) permanent++;
      if (combined.includes('تحقيقية')) investigative++;
      if (isIntegrityCase(c)) integrity++;

      if (s === 'منجز') {
        completed++;
      } else if (s === 'ملغاة') {
        cancelled++;
      } else {
        uncompleted++;
        if (s === 'متأخر') delayed++;
        else inProgress++;
      }

      const isPending =
        s.includes('مصادقة') ||
        Boolean(c.legalRecommendations?.includes('رفع التوصيات') && !c.dgApproval);
      if (isPending) pendingApproval++;
    });

    return {
      total,
      permanent,
      investigative,
      integrity,
      completed,
      uncompleted,
      pendingApproval,
      cancelled,
      delayed,
      inProgress,
    };
  }, [allCommittees]);

  // بيانات المخطط الدائري
  const statusPieData = useMemo(() => {
    return [
      { name: 'منجز (مكتمل)', value: stats.completed, color: '#10b981' },
      { name: 'غير منجز (مستمر)', value: stats.uncompleted, color: '#f59e0b' },
      { name: 'قيد المصادقة', value: stats.pendingApproval, color: '#6366f1' },
      { name: 'ملغاة', value: stats.cancelled, color: '#64748b' },
    ].filter((x) => x.value > 0);
  }, [stats]);

  // بيانات مخطط الهيئات والأفرع الأكثر نشاطاً
  const topEntitiesBarData = useMemo(() => {
    const map: Record<string, { total: number; inProgress: number; completed: number; delayed: number }> = {};

    allCommittees.forEach((c) => {
      const entity = (c.workplace || 'أخرى').trim();
      if (!map[entity]) {
        map[entity] = { total: 0, inProgress: 0, completed: 0, delayed: 0 };
      }
      map[entity].total++;
      const s = normalizeStatus(c.status || c.statusRaw);
      if (s === 'منجز') map[entity].completed++;
      else if (s === 'متأخر') map[entity].delayed++;
      else map[entity].inProgress++;
    });

    return Object.entries(map)
      .map(([name, data]) => ({
        name: name.replace('قسم التنسيق والمتابعة المركزي - ', '').replace('هيأة توزيع ', ''),
        'إجمالي اللجان': data.total,
        'قيد الإجراء': data.inProgress,
        'منجز': data.completed,
      }))
      .sort((a, b) => b['إجمالي اللجان'] - a['إجمالي اللجان'])
      .slice(0, 8);
  }, [allCommittees]);

  // ترقيم الصفحات
  const indexOfLastRow = currentPage * rowsPerPage;
  const indexOfFirstRow = indexOfLastRow - rowsPerPage;
  const currentRows = filteredCommittees.slice(indexOfFirstRow, indexOfLastRow);
  const totalPages = Math.max(1, Math.ceil(filteredCommittees.length / rowsPerPage));

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, smartCategory, statusFilter, entityFilter, typeFilter, onlyIntegrity, onlyDelayed, rowsPerPage]);

  // مزامنة سجلات 2026 إلى Firestore دفعة واحدة
  const handleSyncSeedToFirestore = async () => {
    if (!isDivisionHead) {
      return globalShowAlert('عذراً، صلاحية تثبيت ومزامنة جدول 2026 محصورة بمسؤول الشعبة والإدارة العليا.', 'error');
    }

    globalShowConfirm(
      `سيتم تثبيت وتحديث كافة سجلات اللجان لعام 2026 (${seedCommittees.length} لجنة) في قاعدة البيانات السحابية (Firestore) لتصبح دائمة وقابلة للتعديل والمتابعة اليومية.\n\nهل تود المتابعة؟`,
      async () => {
        try {
          setIsSyncingSeed(true);
          // 1. مسح القديم لتفادي التكرار
          const oldSnap = await getDocs(collection(db, 'committees'));
          const delBatches: any[] = [];
          let currentDelBatch = writeBatch(db);
          let delCount = 0;

          for (const d of oldSnap.docs) {
            currentDelBatch.delete(d.ref);
            delCount++;
            if (delCount >= 450) {
              delBatches.push(currentDelBatch.commit());
              currentDelBatch = writeBatch(db);
              delCount = 0;
            }
          }
          if (delCount > 0) delBatches.push(currentDelBatch.commit());
          await Promise.all(delBatches);

          // 2. إدخال سجلات 2026 بالكامل
          const addBatches: any[] = [];
          let currentAddBatch = writeBatch(db);
          let addCount = 0;

          for (const c of seedCommittees) {
            const newRef = doc(collection(db, 'committees'));
            currentAddBatch.set(newRef, {
              ...c,
              updatedAt: new Date().toISOString(),
              importedAt: serverTimestamp(),
            });
            addCount++;
            if (addCount >= 450) {
              addBatches.push(currentAddBatch.commit());
              currentAddBatch = writeBatch(db);
              addCount = 0;
            }
          }
          if (addCount > 0) addBatches.push(currentAddBatch.commit());
          await Promise.all(addBatches);

          showToast(`تم تثبيت ومزامنة (${seedCommittees.length}) لجنة لعام 2026 بنجاح!`, 'success');
        } catch (err) {
          console.error('Error syncing seed committees:', err);
          globalShowAlert('حدث خطأ أثناء مزامنة سجلات اللجان', 'error');
        } finally {
          setIsSyncingSeed(false);
        }
      }
    );
  };

  // استيراد شيت إكسل جديد والاعتماد عليه
  const handleImportExcel = async (file: File) => {
    try {
      const items = await parseExcelFileForFields(file, COMMITTEES_FIELDS);
      if (!items.length) return globalShowAlert('لم يتم العثور على سجلات مطابقة في الملف', 'error');

      globalShowConfirm(
        `تم العثور على (${items.length}) لجنة في ملف الإكسل.\n\nسيتم مسح كافة السجلات السابقة والاعتماد كلياً على أحدث شيت لمنع تكرار البيانات. هل تود المتابعة؟`,
        async () => {
          try {
            // 1. مسح القديم
            const oldSnap = await getDocs(collection(db, 'committees'));
            const delBatches: any[] = [];
            let currentDelBatch = writeBatch(db);
            let delCount = 0;

            for (const d of oldSnap.docs) {
              currentDelBatch.delete(d.ref);
              delCount++;
              if (delCount >= 450) {
                delBatches.push(currentDelBatch.commit());
                currentDelBatch = writeBatch(db);
                delCount = 0;
              }
            }
            if (delCount > 0) delBatches.push(currentDelBatch.commit());
            await Promise.all(delBatches);

            // 2. إدخال السجلات الجديدة
            const addBatches: any[] = [];
            let currentAddBatch = writeBatch(db);
            let addCount = 0;

            for (let i = 0; i < items.length; i++) {
              const item = items[i];
              const newRef = doc(collection(db, 'committees'));
              currentAddBatch.set(newRef, {
                seq: item.seq || i + 1,
                adminOrderNumberAndDate: item.adminOrderNumberAndDate || '',
                headAndMembers: item.headAndMembers || '',
                type: item.type || 'تحقيقية',
                subject: item.subject || '',
                status: item.status || 'مستمر',
                legalRecommendations: item.legalRecommendations || '',
                dgApproval: item.dgApproval || '',
                completionReportDate: item.completionReportDate || '',
                delayReasons: item.delayReasons || '',
                followupInquiries: item.followupInquiries || '',
                headResponse: item.headResponse || '',
                workplace: item.workplace || '',
                updatedAt: new Date().toISOString(),
                importedAt: serverTimestamp(),
              });
              addCount++;
              if (addCount >= 450) {
                addBatches.push(currentAddBatch.commit());
                currentAddBatch = writeBatch(db);
                addCount = 0;
              }
            }
            if (addCount > 0) addBatches.push(currentAddBatch.commit());
            await Promise.all(addBatches);

            showToast(`تم استبدال البيانات بنجاح واعتماد أحدث شيت (${items.length} لجنة بدون تكرار).`, 'success');
          } catch (err) {
            console.error('Error importing excel:', err);
            globalShowAlert('حدث خطأ أثناء استيراد ملف Excel', 'error');
          }
        }
      );
    } catch (e) {
      console.error(e);
      globalShowAlert('تعذر قراءة أو استيراد ملف Excel', 'error');
    }
  };

  // تصفير اللجان (خاص بالسيد مسؤول الشعبة)
  const handleClearAllCommittees = () => {
    if (!isDivisionHead) {
      globalShowAlert('عذراً، صلاحية تصفير ومسح اللجان محصورة حصراً بالسيد مسؤول الشعبة والإدارة العليا.', 'error');
      return;
    }
    globalShowConfirm('هل أنت متأكد من مسح وتصفير كافة سجلات اللجان الحالية نهائياً من قاعدة البيانات؟', async () => {
      try {
        const oldSnap = await getDocs(collection(db, 'committees'));
        const delBatches: any[] = [];
        let currentDelBatch = writeBatch(db);
        let delCount = 0;

        for (const d of oldSnap.docs) {
          currentDelBatch.delete(d.ref);
          delCount++;
          if (delCount >= 450) {
            delBatches.push(currentDelBatch.commit());
            currentDelBatch = writeBatch(db);
            delCount = 0;
          }
        }
        if (delCount > 0) delBatches.push(currentDelBatch.commit());
        await Promise.all(delBatches);
        setFirestoreCommittees([]);
        setUseFallbackSeed(true);
        showToast('تم تصفير ومسح كافة سجلات اللجان بنجاح.', 'success');
      } catch (err) {
        console.error(err);
        globalShowAlert('حدث خطأ أثناء مسح السجلات', 'error');
      }
    });
  };

  // تنزيل نموذج إكسل فارغ
  const handleDownloadBlankTemplate = async () => {
    try {
      await exportBlankExcelTemplate({
        fileName: 'نموذج_إكسل_فارغ_موقف_اللجان_2026',
        title: 'شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي / نموذج إدخال اللجان المعتمد',
        fields: COMMITTEES_FIELDS,
      });
    } catch (e) {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تنزيل النموذج الفارغ', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -50 }}
            className={`fixed top-4 left-1/2 -translate-x-1/2 z-[300] px-6 py-3 rounded-2xl shadow-2xl font-bold flex items-center gap-3 ${
              toastMessage.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
            }`}
          >
            {toastMessage.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
            {toastMessage.message}
          </motion.div>
        )}
      </AnimatePresence>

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

      {/* لوحة التحكم والإجراءات العلوية */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white/70 dark:bg-[#0a0f1c]/70 backdrop-blur-md p-4 sm:p-5 rounded-3xl border border-slate-200/60 dark:border-slate-800/60 shadow-lg">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white flex items-center gap-3">
            <span className="p-2.5 bg-gradient-to-tr from-cyan-600 to-blue-600 text-white rounded-2xl shadow-md shadow-cyan-500/20">
              <Users className="w-6 h-6" />
            </span>
            إدارة اللجان والتقارير الرقابية المعتمدة 2026
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-1">
            جدول متابعة الأوامر الإدارية واللجان التحقيقية والإدارية لديوان الرقابة وهيئة النزاهة
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          {/* زر تقرير الرقابة المالية الرسمي */}
          <button
            onClick={() => setShowAuditModal(true)}
            className="px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-blue-700 hover:from-indigo-500 hover:to-blue-600 text-white rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-indigo-600/20 transition-all active:scale-95"
            title="عرض وطباعة تقرير الرقابة المالية الرسمي المطابق لكتاب ديوان الرقابة المالية الاتحادي"
          >
            <ShieldAlert className="w-4 h-4 text-cyan-200" />
            تقرير الرقابة المالية (رسمي)
          </button>

          {/* زر تصدير إكسل الرقابة المالية */}
          <button
            onClick={() => exportFinancialAuditXlsx(filteredCommittees)}
            className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 dark:bg-slate-800/80 dark:hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 rounded-2xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm"
            title="تصدير جدول الرقابة المالية المكون من الـ 8 أعمدة الخاصة بديوان الرقابة"
          >
            <Download className="w-4 h-4 text-cyan-400" />
            إكسل الرقابة (8 حقول)
          </button>

          {/* زر تقرير اللجان الشامل (طباعة) */}
          <button
            onClick={() => printComprehensiveCommitteesReport(filteredCommittees)}
            className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white rounded-2xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm"
            title="طباعة الموقف التفصيلي الشامل لكافة الأعمدة واللجان"
          >
            <Printer className="w-4 h-4 text-blue-500" />
            طباعة شاملة
          </button>

          {/* زر تصدير إكسل الشامل (13 حقل) */}
          <button
            onClick={() => exportComprehensiveCommitteesXlsx(filteredCommittees)}
            className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-black text-xs flex items-center gap-1.5 transition-all shadow-md shadow-emerald-600/20"
            title="تصدير جدول اللجان الشامل بكافة الحقول الـ 13 لعام 2026"
          >
            <Download className="w-4 h-4" />
            إكسل شامل (13 حقل)
          </button>

          {/* زر استيراد إكسل */}
          {canEditComms && (
            <button
              onClick={() => committeesFileRef.current?.click()}
              className="px-3 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 rounded-2xl font-bold text-xs flex items-center gap-1.5 transition-all"
              title="استيراد وتحديث جدول اللجان من ملف إكسل 2026"
            >
              <Upload className="w-4 h-4" />
              استيراد إكسل
            </button>
          )}

          {/* زر مزامنة سجلات 2026 في السحابة */}
          {isDivisionHead && (
            <button
              onClick={handleSyncSeedToFirestore}
              disabled={isSyncingSeed}
              className="px-3 py-2.5 bg-cyan-600/10 hover:bg-cyan-600/20 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 rounded-2xl font-bold text-xs flex items-center gap-1.5 transition-all"
              title="تثبيت ومزامنة الـ 206 لجنة المعتمدة لعام 2026 في قاعدة البيانات السحابية"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncingSeed ? 'animate-spin' : ''}`} />
              مزامنة 2026 بالسحابة
            </button>
          )}

          {/* زر تصفير اللجان */}
          {isDivisionHead && (
            <button
              onClick={handleClearAllCommittees}
              className="px-3 py-2.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 rounded-2xl font-bold text-xs flex items-center gap-1.5 transition-all"
              title="مسح وتصفير كافة اللجان (صلاحية مسؤول الشعبة)"
            >
              <Trash2 className="w-4 h-4" />
              تصفير اللجان
            </button>
          )}

          {/* زر لجنة جديدة */}
          {canEditComms && (
            <button
              onClick={() => {
                setEditingItem(null);
                setShowCommitteeForm(true);
              }}
              className="px-4 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-2xl font-black text-xs flex items-center gap-1.5 shadow-md shadow-cyan-600/20 transition-all"
            >
              <Plus className="w-4 h-4" />
              لجنة جديدة
            </button>
          )}
        </div>
      </div>

      {/* لوحة متابعة اللجان التحقيقية والقضايا الإدارية الذكية (KPI Cards) */}
      <div className="bg-white/80 dark:bg-[#0a0f1c]/80 backdrop-blur-xl rounded-[2.5rem] p-6 shadow-xl border border-slate-200/70 dark:border-slate-800/70">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 mb-6 border-b border-slate-200/60 dark:border-slate-800/60 gap-2">
          <div>
            <h3 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white flex items-center gap-2">
              لوحة متابعة اللجان التحقيقية والقضايا الإدارية الذكية
              {useFallbackSeed && (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-500 border border-cyan-500/30">
                  سجلات 2026 المعتمدة
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-0.5">
              تحليل فوري لموقف اللجان وأوامر التشكيل ونسب الإنجاز وتوزيع الهيئات
            </p>
          </div>
          <div className="text-left">
            <span className="text-xs font-black text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/50 px-3 py-1.5 rounded-xl border border-cyan-500/20">
              المعروض: {filteredCommittees.length} من أصل {stats.total} لجنة
            </span>
          </div>
        </div>

        {/* كروت المؤشرات التفاعلية الذكية (8 أقسام رئيسية حسب متطلبات النظام) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 mb-8">
          {/* 1. لجان كلية */}
          <div
            onClick={() => {
              setSmartCategory('all');
              setStatusFilter('all');
              setOnlyIntegrity(false);
              setOnlyDelayed(false);
            }}
            className={`cursor-pointer rounded-2xl p-3.5 bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-md shadow-blue-500/20 relative overflow-hidden transition-all hover:scale-[1.02] ${
              smartCategory === 'all' && statusFilter === 'all' && !onlyIntegrity && !onlyDelayed ? 'ring-4 ring-white/60 scale-[1.02]' : 'opacity-90 hover:opacity-100'
            }`}
          >
            <div className="relative z-10">
              <span className="text-[11px] font-black text-blue-100 block mb-1">لجان كلية</span>
              <div className="text-2xl font-black">{stats.total}</div>
              <p className="text-[9px] text-blue-200 font-bold mt-1">كافة الأوامر</p>
            </div>
            <Users className="absolute -left-2 -bottom-2 w-12 h-12 text-white/10" />
          </div>

          {/* 2. لجان دائمية */}
          <div
            onClick={() => {
              setSmartCategory(smartCategory === 'permanent' ? 'all' : 'permanent');
              setStatusFilter('all');
              setOnlyIntegrity(false);
              setOnlyDelayed(false);
            }}
            className={`cursor-pointer rounded-2xl p-3.5 bg-gradient-to-br from-teal-600 to-emerald-700 text-white shadow-md shadow-teal-500/20 relative overflow-hidden transition-all hover:scale-[1.02] ${
              smartCategory === 'permanent' ? 'ring-4 ring-white/60 scale-[1.02]' : 'opacity-90 hover:opacity-100'
            }`}
          >
            <div className="relative z-10">
              <span className="text-[11px] font-black text-teal-100 block mb-1">دائمية</span>
              <div className="text-2xl font-black">{stats.permanent}</div>
              <p className="text-[9px] text-teal-200 font-bold mt-1">أوامر دائمية</p>
            </div>
            <Building className="absolute -left-2 -bottom-2 w-12 h-12 text-white/10" />
          </div>

          {/* 3. لجان تحقيقية */}
          <div
            onClick={() => {
              setSmartCategory(smartCategory === 'investigative' ? 'all' : 'investigative');
              setStatusFilter('all');
              setOnlyIntegrity(false);
              setOnlyDelayed(false);
            }}
            className={`cursor-pointer rounded-2xl p-3.5 bg-gradient-to-br from-cyan-600 to-blue-700 text-white shadow-md shadow-cyan-500/20 relative overflow-hidden transition-all hover:scale-[1.02] ${
              smartCategory === 'investigative' ? 'ring-4 ring-white/60 scale-[1.02]' : 'opacity-90 hover:opacity-100'
            }`}
          >
            <div className="relative z-10">
              <span className="text-[11px] font-black text-cyan-100 block mb-1">تحقيقية</span>
              <div className="text-2xl font-black">{stats.investigative}</div>
              <p className="text-[9px] text-cyan-200 font-bold mt-1">لجان تحقيق</p>
            </div>
            <FileText className="absolute -left-2 -bottom-2 w-12 h-12 text-white/10" />
          </div>

          {/* 4. قضايا النزاهة */}
          <div
            onClick={() => {
              setSmartCategory(smartCategory === 'integrity' ? 'all' : 'integrity');
              setStatusFilter('all');
              setOnlyIntegrity(false);
              setOnlyDelayed(false);
            }}
            className={`cursor-pointer rounded-2xl p-3.5 bg-gradient-to-br from-purple-600 to-violet-700 text-white shadow-md shadow-purple-600/20 relative overflow-hidden transition-all hover:scale-[1.02] ${
              smartCategory === 'integrity' ? 'ring-4 ring-white/60 scale-[1.02]' : 'opacity-90 hover:opacity-100'
            }`}
          >
            <div className="relative z-10">
              <span className="text-[11px] font-black text-purple-100 block mb-1">نزاهة</span>
              <div className="text-2xl font-black">{stats.integrity}</div>
              <p className="text-[9px] text-purple-200 font-bold mt-1">هيئة النزاهة</p>
            </div>
            <ShieldAlert className="absolute -left-2 -bottom-2 w-12 h-12 text-white/10" />
          </div>

          {/* 5. لجان منجزة */}
          <div
            onClick={() => {
              setSmartCategory(smartCategory === 'completed' ? 'all' : 'completed');
              setStatusFilter('all');
              setOnlyIntegrity(false);
              setOnlyDelayed(false);
            }}
            className={`cursor-pointer rounded-2xl p-3.5 bg-gradient-to-br from-emerald-600 to-green-700 text-white shadow-md shadow-emerald-500/20 relative overflow-hidden transition-all hover:scale-[1.02] ${
              smartCategory === 'completed' ? 'ring-4 ring-white/60 scale-[1.02]' : 'opacity-90 hover:opacity-100'
            }`}
          >
            <div className="relative z-10">
              <span className="text-[11px] font-black text-emerald-100 block mb-1">منجزة</span>
              <div className="text-2xl font-black">{stats.completed}</div>
              <p className="text-[9px] text-emerald-200 font-bold mt-1">مكتملة ومرفوعة</p>
            </div>
            <CheckCircle className="absolute -left-2 -bottom-2 w-12 h-12 text-white/10" />
          </div>

          {/* 6. لجان غير منجزة */}
          <div
            onClick={() => {
              setSmartCategory(smartCategory === 'uncompleted' ? 'all' : 'uncompleted');
              setStatusFilter('all');
              setOnlyIntegrity(false);
              setOnlyDelayed(false);
            }}
            className={`cursor-pointer rounded-2xl p-3.5 bg-gradient-to-br from-amber-600 to-orange-700 text-white shadow-md shadow-amber-500/20 relative overflow-hidden transition-all hover:scale-[1.02] ${
              smartCategory === 'uncompleted' ? 'ring-4 ring-white/60 scale-[1.02]' : 'opacity-90 hover:opacity-100'
            }`}
          >
            <div className="relative z-10">
              <span className="text-[11px] font-black text-amber-100 block mb-1">غير منجزة</span>
              <div className="text-2xl font-black">{stats.uncompleted}</div>
              <p className="text-[9px] text-amber-200 font-bold mt-1">مستمرة / متأخرة</p>
            </div>
            <Clock className="absolute -left-2 -bottom-2 w-12 h-12 text-white/10" />
          </div>

          {/* 7. قيد المصادقة */}
          <div
            onClick={() => {
              setSmartCategory(smartCategory === 'pending_approval' ? 'all' : 'pending_approval');
              setStatusFilter('all');
              setOnlyIntegrity(false);
              setOnlyDelayed(false);
            }}
            className={`cursor-pointer rounded-2xl p-3.5 bg-gradient-to-br from-indigo-600 to-sky-700 text-white shadow-md shadow-indigo-500/20 relative overflow-hidden transition-all hover:scale-[1.02] ${
              smartCategory === 'pending_approval' ? 'ring-4 ring-white/60 scale-[1.02]' : 'opacity-90 hover:opacity-100'
            }`}
          >
            <div className="relative z-10">
              <span className="text-[11px] font-black text-indigo-100 block mb-1">قيد المصادقة</span>
              <div className="text-2xl font-black">{stats.pendingApproval}</div>
              <p className="text-[9px] text-indigo-200 font-bold mt-1">لدى المدير العام</p>
            </div>
            <FileCheck className="absolute -left-2 -bottom-2 w-12 h-12 text-white/10" />
          </div>

          {/* 8. لجان ملغاة */}
          <div
            onClick={() => {
              setSmartCategory(smartCategory === 'cancelled' ? 'all' : 'cancelled');
              setStatusFilter('all');
              setOnlyIntegrity(false);
              setOnlyDelayed(false);
            }}
            className={`cursor-pointer rounded-2xl p-3.5 bg-gradient-to-br from-slate-600 to-gray-700 text-white shadow-md shadow-slate-600/20 relative overflow-hidden transition-all hover:scale-[1.02] ${
              smartCategory === 'cancelled' ? 'ring-4 ring-white/60 scale-[1.02]' : 'opacity-90 hover:opacity-100'
            }`}
          >
            <div className="relative z-10">
              <span className="text-[11px] font-black text-slate-100 block mb-1">ملغاة</span>
              <div className="text-2xl font-black">{stats.cancelled}</div>
              <p className="text-[9px] text-slate-200 font-bold mt-1">أوامر ملغاة</p>
            </div>
            <XCircle className="absolute -left-2 -bottom-2 w-12 h-12 text-white/10" />
          </div>
        </div>

        {/* المخططات البيانية التفاعلية */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-slate-200/60 dark:border-slate-800/60">
          {/* المخطط الدائري: توزيع الحالات */}
          <div className="lg:col-span-5 bg-slate-50/70 dark:bg-slate-900/50 p-5 rounded-3xl border border-slate-200/60 dark:border-slate-800/60">
            <h4 className="font-black text-slate-800 dark:text-white text-sm mb-3 flex items-center justify-between">
              <span>التوزيع الإحصائي لموقف اللجان</span>
              <span className="text-[11px] text-slate-400 font-bold">حسب الحالة الفعلية</span>
            </h4>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart margin={{ top: 10, right: 30, bottom: 10, left: 30 }}>
                <Pie
                  data={statusPieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                  stroke="none"
                  label={renderScreenPieLabel}
                >
                  {statusPieData.map((entry, index) => (
                    <Cell key={`pie-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderRadius: '12px',
                    border: '1px solid #334155',
                    color: '#fff',
                    fontWeight: 'bold',
                  }}
                  itemStyle={{ color: '#38bdf8' }}
                />
                <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontWeight: 'bold', fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* المخطط الشريطي: اللجان حسب الهيئات والأفرع */}
          <div className="lg:col-span-7 bg-slate-50/70 dark:bg-slate-900/50 p-5 rounded-3xl border border-slate-200/60 dark:border-slate-800/60">
            <h4 className="font-black text-slate-800 dark:text-white text-sm mb-3 flex items-center justify-between">
              <span>توزيع اللجان حسب الهيئات والأفرع الأكثر نشاطاً</span>
              <span className="text-[11px] text-cyan-500 font-bold">أعلى 8 جهات مسجلة</span>
            </h4>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={topEntitiesBarData} margin={{ top: 15, right: 10, left: -20, bottom: 25 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" opacity={0.3} />
                <XAxis dataKey="name" tick={{ fontSize: 10, fontWeight: 'bold' }} angle={-20} textAnchor="end" interval={0} />
                <YAxis tick={{ fontSize: 10, fontWeight: 'bold' }} allowDecimals={false} />
                <Tooltip
                  cursor={{ fill: 'rgba(56, 189, 248, 0.08)' }}
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderRadius: '12px',
                    border: '1px solid #334155',
                    color: '#fff',
                    fontWeight: 'bold',
                  }}
                />
                <Legend verticalAlign="top" height={30} wrapperStyle={{ fontSize: '11px', fontWeight: 'bold' }} />
                <Bar dataKey="قيد الإجراء" fill="#f59e0b" radius={[4, 4, 0, 0]} barSize={16} />
                <Bar dataKey="منجز" fill="#10b981" radius={[4, 4, 0, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* شريط البحث والفلترة الذكية */}
      <div className="bg-white/70 dark:bg-[#0a0f1c]/70 backdrop-blur-md p-4 rounded-3xl border border-slate-200/60 dark:border-slate-800/60 shadow-md space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          {/* حقل البحث */}
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="بحث برقم وتاريخ الأمر، أسماء الرئيس والأعضاء، موضوع اللجنة، الهيأة أو الفرع، أسباب التأخير..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl pr-11 pl-4 py-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:border-cyan-500"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* فلتر الحالة */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
          >
            <option value="all">كافة الحالات</option>
            <option value="مستمر">مستمر (قيد الإجراء)</option>
            <option value="منجز">منجز (مكتمل)</option>
            <option value="متأخر">متأخر (تجاوز المدة)</option>
            <option value="ملغاة">ملغاة</option>
          </select>

          {/* فلتر الهيأة أو الفرع */}
          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 max-w-[220px]"
          >
            <option value="all">كافة الهيئات والأفرع ({uniqueEntities.length})</option>
            {uniqueEntities.map((ent, idx) => (
              <option key={idx} value={ent}>
                {ent}
              </option>
            ))}
          </select>

          {/* فلتر نوع اللجنة */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
          >
            <option value="all">كافة الأنواع</option>
            {uniqueTypes.map((t, idx) => (
              <option key={idx} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        {/* أزرار التصفية السريعة */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/50 dark:border-slate-800/50">
          <span className="text-[11px] font-bold text-slate-400">تصفية سريعة:</span>

          <button
            onClick={() => setOnlyIntegrity(!onlyIntegrity)}
            className={`px-3 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              onlyIntegrity
                ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30'
                : 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 hover:bg-purple-500/20'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            قضايا هيأة النزاهة فقط ({stats.integrity})
          </button>

          <button
            onClick={() => setOnlyDelayed(!onlyDelayed)}
            className={`px-3 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              onlyDelayed
                ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 hover:bg-rose-500/20'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            اللجان المتأخرة فقط ({stats.delayed})
          </button>

          {(searchQuery || smartCategory !== 'all' || statusFilter !== 'all' || entityFilter !== 'all' || typeFilter !== 'all' || onlyIntegrity || onlyDelayed) && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSmartCategory('all');
                setStatusFilter('all');
                setEntityFilter('all');
                setTypeFilter('all');
                setOnlyIntegrity(false);
                setOnlyDelayed(false);
              }}
              className="px-3 py-1 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-rose-500 transition-colors flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              إعادة ضبط الفلاتر
            </button>
          )}
        </div>
      </div>

      {/* جدول اللجان الرئيسي المعتمد لعام 2026 */}
      <div className="bg-white/80 dark:bg-[#0a0f1c]/80 backdrop-blur-xl rounded-[2.5rem] border border-slate-200/70 dark:border-slate-800/70 shadow-2xl overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-right text-xs sm:text-sm min-w-[1500px]">
            <thead>
              <tr className="bg-slate-100/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <th className="p-3.5 text-center font-black w-14">ت</th>
                <th className="p-3.5 font-black w-44">رقم وتاريخ أمر التشكيل</th>
                <th className="p-3.5 font-black w-72">أسماء رئيس اللجنة والأعضاء</th>
                <th className="p-3.5 font-black w-28 text-center">النوع</th>
                <th className="p-3.5 font-black min-w-[280px]">موضوع اللجنة والمهام المكلفة بها</th>
                <th className="p-3.5 font-black w-44">الهيأة / الفرع</th>
                <th className="p-3.5 font-black w-32 text-center">حالة الإنجاز</th>
                <th className="p-3.5 font-black w-36 text-center">تاريخ تقرير الإنجاز</th>
                <th className="p-3.5 font-black w-60">أسباب التأخير / المتابعة</th>
                <th className="p-3.5 font-black w-28 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/50 font-bold">
              {currentRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-12 text-center text-slate-400">
                    <AlertCircle className="w-8 h-8 mx-auto mb-2 text-slate-300 opacity-60" />
                    لا توجد لجان مطابقة لمعايير البحث والفلترة المحددة.
                  </td>
                </tr>
              ) : (
                currentRows.map((c, i) => {
                  const absoluteIndex = indexOfFirstRow + i + 1;
                  const normStatus = normalizeStatus(c.status || c.statusRaw);
                  const isDelayed = normStatus === 'متأخر';
                  const isDone = normStatus === 'منجز';
                  const isCancelled = normStatus === 'ملغاة';
                  const isIntegrity = isIntegrityCase(c);

                  return (
                    <tr
                      key={c.id || i}
                      className={`hover:bg-cyan-50/40 dark:hover:bg-cyan-950/20 transition-colors ${
                        isDelayed ? 'bg-rose-50/30 dark:bg-rose-950/10' : ''
                      }`}
                    >
                      {/* ت */}
                      <td className="p-3 text-center text-slate-500 font-black">{c.seq || absoluteIndex}</td>

                      {/* رقم وتاريخ أمر التشكيل */}
                      <td className="p-3 text-slate-800 dark:text-slate-100 font-bold whitespace-pre-wrap leading-relaxed">
                        <div className="font-black text-cyan-600 dark:text-cyan-400">
                          {c.adminOrderNumberAndDate || (c.adminOrderNumber ? `${c.adminOrderNumber} في ${c.adminOrderDate}` : '-')}
                        </div>
                        {orderCaseCounts[c.adminOrderNumber || ''] > 1 && (
                          <div className="mt-1">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSearchQuery(c.adminOrderNumber || '');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 hover:scale-105 transition-all shadow-sm"
                              title={`هذا الأمر الإداري يتضمن ${orderCaseCounts[c.adminOrderNumber || '']} قضايا محالة - اضغط للفرز`}
                            >
                              <Layers className="w-3 h-3 text-indigo-500" />
                              {orderCaseCounts[c.adminOrderNumber || '']} قضايا محالة
                            </button>
                          </div>
                        )}
                      </td>

                      {/* أسماء رئيس اللجنة والأعضاء */}
                      <td className="p-3 whitespace-pre-wrap leading-relaxed text-slate-700 dark:text-slate-200">
                        {c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : '-')}
                      </td>

                      {/* نوع اللجنة */}
                      <td className="p-3 text-center">
                        <span className="inline-block px-2.5 py-1 rounded-xl text-[11px] font-black bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {c.type || 'تحقيقية'}
                        </span>
                      </td>

                      {/* موضوع اللجنة */}
                      <td className="p-3 whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-100">
                        <div>{c.subject || c.name || c.issues || '-'}</div>
                        {isIntegrity && (
                          <div className="mt-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800">
                              <ShieldAlert className="w-3 h-3" />
                              قضية نزاهة
                            </span>
                          </div>
                        )}
                      </td>

                      {/* الهيأة / الفرع */}
                      <td className="p-3 text-slate-700 dark:text-slate-300 font-bold">
                        <div className="flex items-center gap-1.5">
                          <Building className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                          <span>{c.workplace || '-'}</span>
                        </div>
                      </td>

                      {/* حالة الإنجاز */}
                      <td className="p-3 text-center">
                        <span
                          className={`inline-block px-3 py-1 rounded-xl text-xs font-black shadow-sm ${
                            isDone
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                              : isDelayed
                              ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800 animate-pulse'
                              : isCancelled
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700'
                              : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                          }`}
                        >
                          {c.status || c.statusRaw || 'مستمر'}
                        </span>
                      </td>

                      {/* تاريخ تقرير الإنجاز */}
                      <td className="p-3 text-center text-slate-600 dark:text-slate-300 text-xs">
                        {c.completionReportDate || '-'}
                      </td>

                      {/* أسباب التأخير / المتابعة */}
                      <td className="p-3 whitespace-pre-wrap leading-relaxed text-xs text-slate-600 dark:text-slate-300">
                        {c.delayReasons ? (
                          <div className="text-rose-600 dark:text-rose-400 font-bold">{c.delayReasons}</div>
                        ) : c.followupInquiries ? (
                          <div className="text-slate-500 font-bold">استفسار: {c.followupInquiries}</div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* إجراءات */}
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setSelectedDetail(c)}
                            className="p-1.5 bg-cyan-500/10 hover:bg-cyan-500 text-cyan-600 hover:text-white rounded-xl border border-cyan-500/20 transition-all"
                            title="عرض كافة التفاصيل والـ 13 حقلاً للجنة"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canEditComms && (
                            <button
                              onClick={() => {
                                setEditingItem(c);
                                setShowCommitteeForm(true);
                              }}
                              className="p-1.5 bg-blue-500/10 hover:bg-blue-500 text-blue-600 hover:text-white rounded-xl border border-blue-500/20 transition-all"
                              title="تعديل بيانات اللجنة"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* شريط ترقيم الصفحات */}
        {filteredCommittees.length > 0 && (
          <div className="flex flex-col sm:flex-row justify-between items-center p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 gap-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-slate-500">عدد الأسطر بالصفحة:</span>
              <select
                value={rowsPerPage}
                onChange={(e) => setRowsPerPage(Number(e.target.value))}
                className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1 text-xs font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
              <span className="text-xs font-bold text-slate-400">
                عرض {indexOfFirstRow + 1} - {Math.min(indexOfLastRow, filteredCommittees.length)} من أصل {filteredCommittees.length} لجنة
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="text-xs font-bold text-slate-500">
                صفحة <span className="text-cyan-500 font-black">{currentPage}</span> من {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* نافذة معاينة تقرير الرقابة المالية الرسمي (مطابق للكتاب المرفق 100%) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {showAuditModal && (
          <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
              {/* شريط أدوات النافذة */}
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-950/60">
                <div className="flex items-center gap-3">
                  <span className="p-2 bg-indigo-600 text-white rounded-2xl shadow-md shadow-indigo-600/30">
                    <ShieldAlert className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-black text-slate-800 dark:text-white">
                      تقرير الرقابة المالية الرسمي (ديوان الرقابة المالية الاتحادي)
                    </h3>
                    <p className="text-xs text-slate-500 font-bold">
                      موقف اللجان التحقيقية والتدقيقية المعد رسمياً بموجب الـ 8 أعمدة الخاصة بديوان الرقابة
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => exportFinancialAuditXlsx(filteredCommittees)}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-md"
                  >
                    <Download className="w-4 h-4" />
                    تصدير إكسل
                  </button>
                  <button
                    onClick={() => printFinancialAuditReport(filteredCommittees)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-xs flex items-center gap-1.5 transition-all shadow-md shadow-indigo-600/20"
                  >
                    <Printer className="w-4 h-4" />
                    طباعة الكتاب الرسمي
                  </button>
                  <button
                    onClick={() => setShowAuditModal(false)}
                    className="p-2 text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* محتوى الكتاب الرسمي المطابق 100% للصورة المرفقة */}
              <div className="p-6 overflow-y-auto custom-scrollbar space-y-6 bg-white text-slate-900 font-sans" dir="rtl">
                {/* ترويسة ديوان الرقابة المالية */}
                <div className="flex justify-between items-start border-b-2 border-dashed border-slate-400 pb-4">
                  <div className="text-right font-bold text-xs sm:text-sm leading-relaxed">
                    <div>جمهورية العراق</div>
                    <div className="font-black text-slate-900">ديوان الرقابة المالية الاتحادي</div>
                    <div>دائرة تدقيق النشاط الصناعي</div>
                    <div className="font-black text-indigo-900">هيئة الرقابة المالية (١٦)</div>
                  </div>

                  <div className="text-center">
                    <div className="w-16 h-16 mx-auto border-2 border-slate-800 rounded-full flex items-center justify-center bg-slate-50 font-black text-xs shadow-inner">
                      شعار الرقابة
                    </div>
                    <div className="text-[11px] font-black text-slate-800 mt-1">ديوان الرقابة المالية الاتحادي</div>
                  </div>

                  <div className="text-left font-bold text-xs sm:text-sm leading-relaxed">
                    <div>العدد: ٦ / ١٦ / م</div>
                    <div>التاريخ: {new Date().toLocaleDateString('ar-IQ')}</div>
                  </div>
                </div>

                {/* الجهة المعنية */}
                <div className="font-bold text-sm sm:text-base leading-relaxed space-y-0.5 text-slate-900">
                  <div>إلى / شركة توزيع المنتجات النفطية – هيأة الشؤون المالية المحترمة</div>
                </div>

                {/* الموضوع */}
                <div className="text-center my-3">
                  <span className="font-black text-base border-b-2 border-slate-900 pb-0.5 px-6">
                    م/ إعـــــداد مـــــوقـــــف
                  </span>
                </div>

                {/* ديباجة الكتاب */}
                <div className="text-sm font-bold leading-relaxed text-justify">
                  <span className="block mb-1">بعد التحية:</span>
                  لأغراض أعمال الرقابة والتدقيق ، يرجى تزويدنا بالتفاصيل المبينة في الجدول أدناه الخاصة بإنجاز أعمال اللجان التحقيقية والتدقيقية في موعد أقصاه (60) يوم من تاريخ تشكيلها :-
                </div>

                {/* جدول الـ 8 أعمدة الخاص بالرقابة المالية */}
                <div className="overflow-x-auto border border-black rounded-lg">
                  <table className="w-full text-right text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-200 text-slate-900 border-b border-black text-center font-black">
                        <th className="p-2 border-l border-black w-10">ت</th>
                        <th className="p-2 border-l border-black w-44">اسم اللجنة</th>
                        <th className="p-2 border-l border-black w-32">رقم وتاريخ أمر تشكيلها</th>
                        <th className="p-2 border-l border-black w-28">نوع اللجنة<br/>(تحقيقية / تدقيقية)</th>
                        <th className="p-2 border-l border-black min-w-[220px]">موضوع اللجنة<br/>(المهام المكلفة بها)</th>
                        <th className="p-2 border-l border-black w-28">حالة اللجنة<br/>(منجزة/مستمرة/متأخرة)</th>
                        <th className="p-2 border-l border-black w-28">تاريخ تقرير انجاز عمل اللجنة</th>
                        <th className="p-2 w-48">أسباب التأخير</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black font-bold">
                      {filteredCommittees.slice(0, 100).map((c, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="p-2 border-l border-black text-center">{c.seq || idx + 1}</td>
                          <td className="p-2 border-l border-black whitespace-pre-wrap">
                            {c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : '-')}
                          </td>
                          <td className="p-2 border-l border-black text-center font-bold">
                            {c.adminOrderNumberAndDate || (c.adminOrderNumber ? `${c.adminOrderNumber} في ${c.adminOrderDate}` : '-')}
                          </td>
                          <td className="p-2 border-l border-black text-center">{c.type || 'تحقيقية'}</td>
                          <td className="p-2 border-l border-black whitespace-pre-wrap">{c.subject || c.name || c.issues || '-'}</td>
                          <td className="p-2 border-l border-black text-center">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-black ${
                                (c.status || '').includes('منجز')
                                  ? 'text-emerald-700'
                                  : (c.status || '').includes('متأخر')
                                  ? 'text-rose-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {c.status || c.statusRaw || 'مستمرة'}
                            </span>
                          </td>
                          <td className="p-2 border-l border-black text-center">{c.completionReportDate || '-'}</td>
                          <td className="p-2 whitespace-pre-wrap text-rose-800">{c.delayReasons || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* تذييل وتوقيع الكتاب */}
                <div className="pt-4 space-y-2 font-bold text-sm">
                  <p>مع تزويدنا بكافة الأوليات المعززة للإجابة.</p>
                  <p>راجين الإجابة خلال يومين .... شاكرين تعاونكم معنا ..... مع التقدير .</p>
                </div>

                <div className="flex justify-between items-end pt-6">
                  <div className="border border-slate-700 p-2.5 rounded-xl text-center text-xs font-bold w-48">
                    <div>شركة توزيع المنتجات النفطية</div>
                    <div>الهيأة المالية - شعبة الإدارة</div>
                    <div>الوارد</div>
                  </div>

                  <div className="text-center font-bold pl-8">
                    <div className="text-sm">المحاسب القانوني</div>
                    <div className="text-base font-black mt-1">د. نوار باسم مجيد</div>
                    <div className="text-xs text-slate-700">رئيس هيئة الرقابة المالية</div>
                    <div className="text-xs text-slate-500 mt-1">{new Date().toLocaleDateString('ar-IQ')}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* نافذة بطاقة التفاصيل الكاملة للجنة (13 حقلاً) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {selectedDetail && (
          <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-950/60">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 bg-cyan-600 text-white rounded-2xl shadow-md shadow-cyan-600/30">
                    <FileCheck className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-black text-slate-800 dark:text-white">
                      بطاقة المتابعة التفصيلية للجنة ت ({selectedDetail.seq || '-'})
                    </h3>
                    <p className="text-xs text-cyan-600 dark:text-cyan-400 font-bold">
                      {selectedDetail.adminOrderNumberAndDate || 'أمر إداري'}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedDetail(null)}
                  className="p-2 text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto custom-scrollbar space-y-6">
                {/* 1. البيانات العامة */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">رقم وتاريخ أمر التشكيل</span>
                    <span className="text-sm font-black text-cyan-600 dark:text-cyan-400">
                      {selectedDetail.adminOrderNumberAndDate || '-'}
                    </span>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">نوع اللجنة</span>
                    <span className="text-sm font-black text-slate-800 dark:text-white">
                      {selectedDetail.type || 'تحقيقية'}
                    </span>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">حالة الإنجاز</span>
                    <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                      {selectedDetail.status || selectedDetail.statusRaw || 'مستمر'}
                    </span>
                  </div>
                </div>

                {/* 2. الهيأة أو الفرع + الأعضاء */}
                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60 space-y-3">
                  <div>
                    <span className="text-xs text-slate-400 font-bold block mb-1">الهيأة أو الفرع المعني</span>
                    <div className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                      <Building className="w-4 h-4 text-cyan-500" />
                      {selectedDetail.workplace || '-'}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                    <span className="text-xs text-slate-400 font-bold block mb-1">أسماء رئيس اللجنة والأعضاء</span>
                    <div className="text-sm font-bold text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {selectedDetail.headAndMembers || selectedDetail.headName || '-'}
                    </div>
                  </div>
                </div>

                {/* 3. موضوع اللجنة والمهام المكلفة بها */}
                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-xs text-slate-400 font-bold block mb-1">موضوع اللجنة والمهام المكلفة بها</span>
                  <div className="text-sm font-bold text-slate-800 dark:text-white whitespace-pre-wrap leading-relaxed">
                    {selectedDetail.subject || selectedDetail.name || selectedDetail.issues || '-'}
                  </div>
                </div>

                {/* 4. موقف التوصيات والمصادقات */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">رفع التوصيات إلى القانونية</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                      {selectedDetail.legalRecommendations || '-'}
                    </div>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">المصادقة من قبل المدير العام</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                      {selectedDetail.dgApproval || '-'}
                    </div>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">تاريخ تقرير إنجاز اللجنة</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      {selectedDetail.completionReportDate || '-'}
                    </div>
                  </div>
                </div>

                {/* 5. المتابعة، الإجابات، وأسباب التأخير */}
                <div className="space-y-4">
                  {selectedDetail.delayReasons && (
                    <div className="bg-rose-50 dark:bg-rose-950/40 p-4 rounded-2xl border border-rose-200 dark:border-rose-900/60">
                      <span className="text-xs text-rose-600 dark:text-rose-400 font-black block mb-1">
                        أسباب التأخير المسجلة
                      </span>
                      <div className="text-sm font-bold text-rose-800 dark:text-rose-200 whitespace-pre-wrap">
                        {selectedDetail.delayReasons}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                      <span className="text-xs text-slate-400 font-bold block mb-1">الاستفسارات من قبل المتابعة</span>
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                        {selectedDetail.followupInquiries || '-'}
                      </div>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                      <span className="text-xs text-slate-400 font-bold block mb-1">إجابة رئيس اللجنة</span>
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                        {selectedDetail.headResponse || '-'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex justify-end">
                <button
                  onClick={() => setSelectedDetail(null)}
                  className="px-6 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs transition-all"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* نافذة إضافة / تعديل لجنة */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {showCommitteeForm && (
          <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-950/60">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 bg-cyan-600 text-white rounded-2xl shadow-md shadow-cyan-600/30">
                    <Edit className="w-5 h-5" />
                  </span>
                  <h3 className="text-lg font-black text-slate-800 dark:text-white">
                    {editingItem ? 'تعديل بيانات اللجنة' : 'إضافة لجنة جديدة'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCommitteeForm(false)}
                  className="p-2 text-slate-400 hover:text-rose-500 rounded-xl"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={async (e: any) => {
                  e.preventDefault();
                  const form = e.target;
                  const payload = {
                    seq: form.seq.value ? Number(form.seq.value) : allCommittees.length + 1,
                    adminOrderNumberAndDate: form.adminOrderNumberAndDate.value,
                    headAndMembers: form.headAndMembers.value,
                    type: form.type.value,
                    subject: form.subject.value,
                    workplace: form.workplace.value,
                    status: form.status.value,
                    legalRecommendations: form.legalRecommendations.value,
                    dgApproval: form.dgApproval.value,
                    completionReportDate: form.completionReportDate.value,
                    delayReasons: form.delayReasons.value,
                    followupInquiries: form.followupInquiries.value,
                    headResponse: form.headResponse.value,
                    updatedAt: new Date().toISOString(),
                  };

                  try {
                    if (editingItem && editingItem.id) {
                      await updateDoc(doc(db, 'committees', editingItem.id), payload);
                      showToast('تم تحديث بيانات اللجنة بنجاح', 'success');
                    } else {
                      await addDoc(collection(db, 'committees'), {
                        ...payload,
                        createdAt: serverTimestamp(),
                      });
                      showToast('تمت إضافة اللجنة بنجاح', 'success');
                    }
                    setShowCommitteeForm(false);
                  } catch (err) {
                    console.error(err);
                    globalShowAlert('حدث خطأ أثناء حفظ البيانات', 'error');
                  }
                }}
                className="p-6 overflow-y-auto custom-scrollbar space-y-4"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">التسلسل ت</label>
                    <input
                      type="number"
                      name="seq"
                      defaultValue={editingItem?.seq || allCommittees.length + 1}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">رقم وتاريخ أمر التشكيل</label>
                    <input
                      type="text"
                      name="adminOrderNumberAndDate"
                      required
                      defaultValue={editingItem?.adminOrderNumberAndDate || ''}
                      placeholder="مثال: 111 في 4/1/2026"
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">نوع اللجنة</label>
                    <select
                      name="type"
                      required
                      defaultValue={editingItem?.type || 'تحقيقية'}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    >
                      <option value="تحقيقية">تحقيقية</option>
                      <option value="تدقيقية">تدقيقية</option>
                      <option value="دائمية">دائمية</option>
                      <option value="خاصة">خاصة</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">الهيأة أو الفرع</label>
                    <input
                      type="text"
                      name="workplace"
                      required
                      list="departments-list"
                      defaultValue={editingItem?.workplace || ''}
                      placeholder="مثال: الهيأة القانونية / هيأة التفتيش..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                    <datalist id="departments-list">
                      {uniqueEntities.map((ent, idx) => (
                        <option key={idx} value={ent} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">حالة الإنجاز</label>
                    <select
                      name="status"
                      required
                      defaultValue={editingItem?.status || 'مستمر'}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    >
                      <option value="مستمر">مستمر</option>
                      <option value="منجز">منجز</option>
                      <option value="متأخر">متأخر</option>
                      <option value="ملغاة">ملغاة</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">أسماء رئيس اللجنة والأعضاء</label>
                  <textarea
                    name="headAndMembers"
                    required
                    rows={3}
                    defaultValue={editingItem?.headAndMembers || ''}
                    placeholder="اسم رئيس اللجنة / جهة العمل / العنوان الوظيفي / الدور...&#10;اسم العضو / جهة العمل..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">موضوع اللجنة والمهام المكلفة بها</label>
                  <textarea
                    name="subject"
                    required
                    rows={3}
                    defaultValue={editingItem?.subject || editingItem?.name || ''}
                    placeholder="تفاصيل المهام وموضوع التحقيق أو التدقيق..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">رفع التوصيات إلى القانونية</label>
                    <input
                      type="text"
                      name="legalRecommendations"
                      defaultValue={editingItem?.legalRecommendations || ''}
                      placeholder="رقم وتاريخ رفع التوصيات..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">المصادقة من قبل المدير العام</label>
                    <input
                      type="text"
                      name="dgApproval"
                      defaultValue={editingItem?.dgApproval || ''}
                      placeholder="تاريخ أو رقم المصادقة..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">تاريخ تقرير إنجاز اللجنة</label>
                    <input
                      type="text"
                      name="completionReportDate"
                      defaultValue={editingItem?.completionReportDate || ''}
                      placeholder="تاريخ التقرير..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-rose-500 font-bold block mb-1">أسباب التأخير (إن وجدت)</label>
                  <textarea
                    name="delayReasons"
                    rows={2}
                    defaultValue={editingItem?.delayReasons || ''}
                    placeholder="بيان أسباب تأخر إنجاز اللجنة إن تجاوزت المدة القانونية..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">الاستفسارات من قبل المتابعة</label>
                    <input
                      type="text"
                      name="followupInquiries"
                      defaultValue={editingItem?.followupInquiries || ''}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">إجابة رئيس اللجنة</label>
                    <input
                      type="text"
                      name="headResponse"
                      defaultValue={editingItem?.headResponse || ''}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowCommitteeForm(false)}
                    className="px-6 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-8 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-black text-xs shadow-lg shadow-cyan-600/20"
                  >
                    حفظ البيانات
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}