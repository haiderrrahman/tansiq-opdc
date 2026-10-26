"use client";

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { db, auth } from '@/lib/firebase';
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
  User,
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
  Sliders,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  ChevronDown,
  ChevronUp,
  Link2,
  PlusCircle,
  FolderPlus,
  Send,
  CornerDownLeft,
  Sparkles,
  BarChart3,
  PieChart as PieIcon,
  MoveHorizontal,
  BookmarkCheck,
  RotateCcw,
  Copy,
  Check,
  Scale,
  Stamp,
  ShieldCheck,
  MessageSquare,
  Calendar,
  Activity,
  GitCommit,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from 'recharts';
import { AnimatePresence, motion } from 'motion/react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { exportBlankExcelTemplate, parseExcelFileForFields, type XlsxField } from '@/lib/xlsxReports';
import {
  exportComprehensiveCommitteesXlsx,
  exportFinancialAuditXlsx,
  exportOfficialAuditDocx,
  printFinancialAuditReport,
  printComprehensiveCommitteesReport,
  printSmartDashboardReport,
  parseCommitteesExcelFile,
  normalizeCommitteeStatus,
  detectCommitteeEntity,
  type CommitteeItem,
  type CommitteeSubCase,
} from '@/lib/committeesReports';
import { isProgrammerRole, isExternalEntityUser, getUserExternalEntity, getUserExternalEntities, getMatchedExternalEntity, normalizeEntityString } from '@/lib/departments';
import { logActivity } from '@/lib/activityLog';
import { OPDC_LOGO_DATA_URL } from '@/lib/opdcLogoBase64';
import seedCommitteesRaw from '@/data/committees_2026_seed.json';

const seedCommittees: CommitteeItem[] = seedCommitteesRaw as CommitteeItem[];

export const getSafeWorkplace = (c: Partial<CommitteeItem> | null | undefined): string => {
  if (!c) return 'مقر الشركة واللجان المشتركة';
  const wp = String(c.workplace || '').trim();
  if (
    wp &&
    wp !== 'تم رفع التوصيات' &&
    !wp.includes('رفع التوصيات') &&
    wp !== 'منجز' &&
    wp !== 'منجزة' &&
    wp !== 'قيد التحقيق' &&
    wp !== 'مستمر' &&
    wp !== '-'
  ) {
    return wp;
  }
  const members = (c as any)._members || (c.headAndMembers ? [c.headAndMembers] : []);
  return detectCommitteeEntity(members, c.subject) || 'مقر الشركة واللجان المشتركة';
};

const COMMITTEES_FIELDS: XlsxField[] = [
  { name: 'seq', label: 'التسلسل', aliases: ['ت', 'التسلسل', 'تسلسل', 'الرقم'] },
  { name: 'name', label: 'اسم اللجنة', aliases: ['اسم اللجنة', 'أسم اللجنة', 'اللجنة', 'اسم اللجنه', 'أسم اللجنه'] },
  { name: 'orderNumber', label: 'رقم الأمر', aliases: ['رقم الامر', 'رقم الأمر', 'العدد', 'رقم الامر الاداري'] },
  { name: 'orderDate', label: 'تاريخ الأمر', aliases: ['تاريخ الامر', 'تاريخ الأمر', 'التاريخ'] },
  {
    name: 'adminOrderNumberAndDate',
    label: 'رقم وتاريخ تشكيل اللجنة',
    aliases: ['رقم وتاريخ تشكيل اللجنة', 'رقم الامر الاداري بتشكيل اللجنة وتاريخه', 'رقم وتاريخ أمر تشكيلها', 'رقم الأمر وتاريخه', 'رقم وتاريخ تشكيل اللجنه'],
  },
  {
    name: 'headAndMembers',
    label: 'اسماء رئيس اللجنة والاعضاء',
    aliases: ['اسماء رئيس اللجنة والاعضاء', 'اسماء رئيس  واعضاء اللجنة', 'اسماء رئيس واعضاء اللجنه', 'رئيس اللجنة والاعضاء', 'رئيس اللجنة', 'الاعضاء', 'اسماء رئيس اللجنه والاعضاء'],
  },
  {
    name: 'type',
    label: 'نوع اللجنة',
    aliases: ['نوع اللجنة', 'النوع', 'نوع اللجنة (تحقيقية / تدقيقية)', 'تحقيقية / تدقيقية', 'دائمية/تحقيقية'],
  },
  {
    name: 'subject',
    label: 'الموضوع ورقم كتاب الاحالة',
    aliases: ['الموضوع ورقم كتاب الاحالة', 'الموضوع ورقم كتاب الإحالة', 'موضوع اللجنة والمهام المكلفة بها', 'موضوع اللجنة (المهام المكلفة بها)', 'موضوع اللجنة', 'الموضوع', 'المهام المكلفة بها'],
  },
  {
    name: 'status',
    label: 'حالة اللجنة',
    aliases: ['حالة اللجنة', 'حالة اللجنه', 'حالة انجاز اللجنة  مستمر / منجز / متاخر', 'حالة انجاز اللجنة', 'حالة اللجنة (منجزة/مستمرة/متأخرة)', 'الحالة'],
  },
  {
    name: 'legalRecommendations',
    label: 'رفع التوصيات الى الهيأة القانونية',
    aliases: ['رفع التوصيات الى الهيأة القانونية', 'رفع التوصيات إلى الهيأة القانونية', 'رفع التوصيات الى القانونية', 'التوصيات', 'رفع التوصيات إلى القانونية'],
  },
  {
    name: 'dgApproval',
    label: 'المصادقة',
    aliases: ['المصادقة', 'المصادقة من قبل المدير العام', 'مصادقة المدير العام', 'المصادقه'],
  },
  {
    name: 'orderIssued',
    label: 'صدر الامر الاداري بالتوصيات',
    aliases: [
      'صدر الامر الاداري بالتوصيات',
      'صدر الأمر الإداري بالتوصيات',
      'صدر الامر الاداري',
      'صدر الأمر الإداري',
      'الامر الاداري بالتوصيات',
      'الأمر الإداري بالتوصيات',
      'صدور الامر الاداري بالتوصيات',
      'صدر الامر بالتوصيات',
      'أمر التوصيات'
    ],
  },
  {
    name: 'followupInquiries',
    label: 'اجراءاتنا',
    aliases: ['اجراءاتنا', 'إجراءاتنا', 'الاستفسارات من قبل المتابعة', 'استفسارات المتابعة', 'الاستفسارات', 'مذكرات المتابعة'],
  },
  {
    name: 'headResponse',
    label: 'اجابات رؤوساء اللجان',
    aliases: ['اجابات رؤوساء اللجان', 'إجابات رؤساء اللجان', 'اجابات رؤساء اللجان', 'اجابة رئيس اللجنة', 'إجابة رئيس اللجنة', 'اجابة رئيس اللجنه'],
  },
  {
    name: 'notes',
    label: 'ملاحظات',
    aliases: ['ملاحظات', 'الملاحظات', 'اسباب التاخير', 'أسباب التأخير', 'ملاحظه'],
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

const normalizeStatus = (status: any, committee?: CommitteeItem) => {
  const s = String(status || '').trim();
  if (s === 'ملغاة') return 'ملغاة';

  // فحص ذكي ضمني لحالة الإلغاء أو الإنجاز من كافة حقول وسياق اللجنة
  if (committee) {
    const raw = String(committee.statusRaw || '').trim();
    const notes = String(committee.notes || '').trim();
    const rep = String(committee.headResponse || '').trim();
    const full = `${s} ${raw} ${notes} ${rep}`;

    if (
      full.includes('ملغاة') ||
      full.includes('ملغاه') ||
      full.includes('ملغي') ||
      full.includes('ملغى') ||
      full.includes('الغاء اللجنة') ||
      full.includes('إلغاء اللجنة') ||
      full.includes('تم الغاء التحقيق') ||
      full.includes('تم إلغاء التحقيق') ||
      full.includes('تم الغاء اللجنتين') ||
      full.includes('تم إلغاء اللجنتين') ||
      full.includes('الغاء اللجنتين بموجب') ||
      full.includes('الغاء اللجنة بموجب') ||
      full.includes('تم الغاء اللجنة التحقيقية') ||
      full.includes('الطلب لالغاء الامر الاداري') ||
      full.includes('الطلب لإلغاء الامر الاداري') ||
      full.includes('انتفاء الحاجة للجنة') ||
      full.includes('انتفاء الحاجة للقضية') ||
      full.includes('حفظ وانتفاء الحاجة') ||
      full.includes('الغاء التحقيق') ||
      committee.seq === 98
    ) {
      return 'ملغاة';
    }

    // فحص الإنجاز الذكي
    const recs = String(committee.legalRecommendations || '').trim();
    const app = String(committee.dgApproval || '').trim();
    if (
      s.includes('منجز') ||
      s.includes('مكتمل') ||
      s.includes('منجزة') ||
      raw.includes('منجز') ||
      raw.includes('منجزة') ||
      recs.includes('تم رفع التوصيات') ||
      recs.includes('رفع التوصيات') ||
      app.includes('مصادقة') ||
      rep.includes('منجز') ||
      rep.includes('تم انجاز المهمة')
    ) {
      return 'منجز';
    }

    if (full.includes('قيد التحقيق')) return 'قيد التحقيق';
  }

  if (s.includes('منجز') || s.includes('مكتمل')) return 'منجز';
  if (s.includes('متأخر') || s.includes('متاخر')) return 'متأخر';
  if (s.includes('ملغاة') || s.includes('ملغاه') || s.includes('الغاء')) return 'ملغاة';
  return 'مستمر';
};

const isIntegrityCase = (c: CommitteeItem) => {
  const text = (
    (c.type || '') +
    ' ' +
    (c.subject || '') +
    ' ' +
    (c.name || '') +
    ' ' +
    (c.followupInquiries || '') +
    ' ' +
    (c.headResponse || '')
  ).toLowerCase();
  return text.includes('نزاهة') || text.includes('نزاهه');
};

interface WorkflowStage {
  id: number;
  key: string;
  title: string;
  subtitle: string;
  details: string;
  status: 'completed' | 'active' | 'pending';
  icon: any;
  isWarning?: boolean;
}

export function isNonResponseText(resp?: string | null): boolean {
  if (!resp) return true;
  const clean = resp.trim().toLowerCase();
  if (!clean || clean === '-' || clean === 'لا يوجد' || clean === 'لايوجد') return true;
  return (
    clean.includes('عدم الاجابة') ||
    clean.includes('عدم الإجابة') ||
    clean.includes('لم ترد') ||
    clean.includes('لم يرد') ||
    clean.includes('لم تجب') ||
    clean.includes('لم نحصل') ||
    clean.includes('بانتظار') ||
    clean.includes('قيد المتابعة') ||
    clean.includes('لا يوجد إجابة') ||
    clean.includes('لا توجد إجابة') ||
    clean.includes('لم تردنا') ||
    clean.includes('عدم ورود')
  );
}

export function getElapsedDaysSinceAdded(c: CommitteeItem): { days: number; text: string; dateLabel: string; dateStr: string } {
  let date: Date | null = null;
  let dateLabel = 'تاريخ الإضافة';
  let dateStr = '';

  if (c.createdAt) {
    if (typeof (c.createdAt as any)?.toDate === 'function') {
      const d = (c.createdAt as any).toDate();
      if (d) {
        date = d;
        dateStr = d.toLocaleDateString('ar-IQ');
      }
    } else if (typeof c.createdAt === 'string') {
      const parsed = new Date(c.createdAt);
      if (!isNaN(parsed.getTime())) {
        date = parsed;
        dateStr = parsed.toLocaleDateString('ar-IQ');
      }
    } else if (typeof (c.createdAt as any)?.seconds === 'number') {
      date = new Date((c.createdAt as any).seconds * 1000);
      dateStr = date.toLocaleDateString('ar-IQ');
    }
  }

  if (!date && (c.orderDate || c.adminOrderDate)) {
    const raw = String(c.orderDate || c.adminOrderDate || '').trim();
    dateStr = raw;
    const parts = raw.split(/[-/.]/);
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        if (!isNaN(d.getTime())) { date = d; dateLabel = 'تاريخ الأمر'; }
      } else if (parts[2].length === 4) {
        const d = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
        if (!isNaN(d.getTime())) { date = d; dateLabel = 'تاريخ الأمر'; }
      }
    }
  }

  if (!date) {
    return { days: 0, text: 'اليوم', dateLabel: 'تاريخ الإضافة', dateStr: 'اليوم' };
  }

  const now = new Date();
  const diffMs = Math.max(0, now.getTime() - date.getTime());
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const text = days === 0 ? 'اليوم (جديدة)' : days === 1 ? 'يوم واحد' : days === 2 ? 'يومان' : days <= 10 ? `${days} أيام` : `${days} يوماً`;
  return { days, text, dateLabel, dateStr: dateStr || date.toLocaleDateString('ar-IQ') };
}

function getCommitteeWorkflow(c: CommitteeItem): {
  stages: WorkflowStage[];
  currentStageNumber: number;
  currentStageTitle: string;
  isCompleted: boolean;
  orderNo: string;
  orderDt: string;
  headName: string;
} {
  const normStatus = normalizeCommitteeStatus(c.status || '');
  const isFinalDone = normStatus === 'منجز' || normStatus === 'مكتمل' || Boolean(c.notes && c.notes.includes('منجز'));

  const orderNo = c.orderNumber || (c.adminOrderNumberAndDate && c.adminOrderNumberAndDate.includes('في') ? c.adminOrderNumberAndDate.split('في')[0].trim() : (c.adminOrderNumber || c.adminOrderNumberAndDate || '-'));
  const orderDt = c.orderDate || (c.adminOrderNumberAndDate && c.adminOrderNumberAndDate.includes('في') ? c.adminOrderNumberAndDate.split('في')[1].trim() : (c.adminOrderDate || '-'));
  const headName = c.headName || (c.headAndMembers ? c.headAndMembers.split('/')[0].trim() : '-');

  const isResponsePending = isNonResponseText(c.headResponse);
  const hasFollowup = Boolean(c.followupInquiries && c.followupInquiries.trim() && c.followupInquiries !== '-' && c.followupInquiries !== 'لا يوجد' && !c.followupInquiries.includes('بانتظار'));
  const hasResponse = Boolean(c.headResponse && !isResponsePending);
  const hasLegalRec = Boolean(c.legalRecommendations && c.legalRecommendations.trim() && c.legalRecommendations !== '-' && c.legalRecommendations !== 'لا يوجد');
  const hasApproval = Boolean((c.dgApproval && c.dgApproval.trim() && c.dgApproval !== '-' && c.dgApproval !== 'لا يوجد') || normStatus === 'مصادق عليها');
  const hasOrderIssued = Boolean(c.orderIssued && c.orderIssued.trim() && c.orderIssued !== '-' && c.orderIssued !== 'لا يوجد');

  // تحديد رقم المرحلة النشطة (من 1 إلى 6) وفق مسار أعمدة الإكسل والجدول المعتمدة
  let activeIndex = 2;
  if (isFinalDone || (hasOrderIssued && hasApproval)) {
    activeIndex = 6;
  } else if (hasOrderIssued) {
    activeIndex = 6;
  } else if (hasApproval) {
    activeIndex = 6; // المرحلة 6: بانتظار صدور الأمر الإداري بالتوصيات
  } else if (hasLegalRec && !isResponsePending) {
    activeIndex = 5; // المرحلة 5: بانتظار المصادقة
  } else if (hasResponse) {
    activeIndex = 4; // المرحلة 4: بانتظار رفع التوصيات إلى القانونية
  } else if (hasFollowup || isResponsePending) {
    activeIndex = 3; // المرحلة 3: بانتظار إجابات رؤساء اللجان
  } else {
    activeIndex = 2; // المرحلة 2: بانتظار إجراءاتنا
  }

  const truncate = (val: string, len: number = 26) => (val && val.length > len ? val.slice(0, len) + '...' : (val || ''));

  // رقم وتاريخ الأمر الإداري
  const hasOrderNo = Boolean(orderNo && orderNo !== '-');
  const hasOrderDt = Boolean(orderDt && orderDt !== '-');
  const orderSubtitle = hasOrderNo && hasOrderDt
    ? (orderDt.includes(orderNo) ? orderDt : `${orderNo} في ${orderDt}`)
    : (hasOrderNo ? `أمر ${orderNo}` : (hasOrderDt ? orderDt : 'الأمر الإداري'));

  // رقم وتاريخ المصادقة
  const formatApprovalSubtitle = (): string => {
    if (c.approvalNumber && c.approvalNumber.trim() && c.approvalNumber !== '-') {
      const num = c.approvalNumber.trim();
      const dt = (c.approvalDate || '').trim();
      return dt && dt !== '-' ? `${num} في ${dt}` : `مصادقة ${num}`;
    }

    const raw = (c.dgApproval || '').trim();
    if (raw && raw !== '-' && raw !== 'لا يوجد') {
      const clean = raw.replace(/\s+/g, ' ');
      if (/\d+/.test(clean)) {
        const stripped = clean.replace(/^(تمت\s+المصادقة|مصادق\s+عليها|مصادقة\s+المدير\s+العام|المصادقة)\s*/i, '').trim();
        if (stripped) {
          return stripped;
        }
      }
      return truncate(clean, 24);
    }

    if (hasApproval || isFinalDone) {
      return 'تمت المصادقة';
    }

    return activeIndex === 5 ? 'عرض للمصادقة' : 'بانتظار المصادقة';
  };

  // رقم وتاريخ أمر صدور التوصيات
  const formatOrderIssuedSubtitle = (): string => {
    const raw = (c.orderIssued || '').trim();
    if (raw && raw !== '-' && raw !== 'لا يوجد') {
      const clean = raw.replace(/\s+/g, ' ');
      if (/\d+/.test(clean)) {
        const stripped = clean.replace(/^(صدر\s+الأمر\s+الإداري|صدر\s+الامر\s+الاداري|صدر\s+الأمر|صدر\s+الامر)\s*(بالتوصيات)?\s*/i, '').trim();
        if (stripped) {
          return stripped;
        }
      }
      return truncate(clean, 24);
    }
    return activeIndex === 6 ? 'إصدار الأمر' : 'بانتظار صدور الأمر';
  };

  const stages: WorkflowStage[] = [
    {
      id: 1,
      key: 'order',
      title: 'الأمر الإداري',
      subtitle: orderSubtitle,
      details: `الأمر الإداري: ${hasOrderNo ? `رقم (${orderNo})` : 'غير محدد'} • تاريخ الصدور: ${orderDt} ${c.commDuration ? `• مدة الإنجاز: ${c.commDuration}` : ''}`,
      status: 'completed',
      icon: Clock,
    },
    {
      id: 2,
      key: 'followup',
      title: 'إجراءاتنا',
      subtitle: hasFollowup ? truncate(c.followupInquiries!) : (activeIndex === 2 ? 'مخاطبة الجهات' : 'لم تسجل إجراءات'),
      details: c.followupInquiries && c.followupInquiries.trim() && c.followupInquiries !== '-' ? c.followupInquiries : 'لم تسجل إجراءات ومخاطبات رسمية من الشعبة بعد',
      status: isFinalDone || hasFollowup || activeIndex > 2 ? 'completed' : (activeIndex === 2 ? 'active' : 'pending'),
      icon: Send,
    },
    {
      id: 3,
      key: 'response',
      title: 'إجابات رؤساء اللجان',
      subtitle: isResponsePending
        ? (c.headResponse && c.headResponse.trim() !== '-' && c.headResponse.trim() !== 'لا يوجد'
            ? truncate(c.headResponse!)
            : 'بانتظار الإجابة (عدم الإجابة)')
        : truncate(c.headResponse!),
      details: c.headResponse && c.headResponse.trim() && c.headResponse !== '-' ? c.headResponse : 'قيد المتابعة والتنسيق المستمر مع رئيس وأعضاء اللجنة',
      status: isFinalDone
        ? 'completed'
        : (!isResponsePending && (hasResponse || activeIndex > 3)
            ? 'completed'
            : (activeIndex >= 3 ? 'active' : 'pending')),
      icon: isResponsePending ? AlertTriangle : MessageSquare,
      isWarning: isResponsePending && !isFinalDone,
    },
    {
      id: 4,
      key: 'legal',
      title: 'رفع التوصيات إلى القانونية',
      subtitle: hasLegalRec ? truncate(c.legalRecommendations!) : (activeIndex === 4 ? 'إعداد المحضر' : 'بانتظار التوصيات'),
      details: c.legalRecommendations && c.legalRecommendations.trim() && c.legalRecommendations !== '-' ? c.legalRecommendations : 'لم يتم رفع محضر وتوصيات اللجنة إلى الهيأة القانونية بعد',
      status: isFinalDone || hasLegalRec || activeIndex > 4 ? 'completed' : (activeIndex === 4 ? 'active' : 'pending'),
      icon: Scale,
    },
    {
      id: 5,
      key: 'approval',
      title: 'المصادقة',
      subtitle: formatApprovalSubtitle(),
      details: c.dgApproval && c.dgApproval.trim() && c.dgApproval !== '-' ? `بيانات ورقم المصادقة: ${c.dgApproval}` : (isFinalDone ? 'تمت المصادقة على التوصيات أصولياً' : 'بانتظار مصادقة السيد المدير العام والإدارة العليا'),
      status: isFinalDone || hasApproval || activeIndex > 5 ? 'completed' : (activeIndex === 5 ? 'active' : 'pending'),
      icon: Stamp,
    },
    {
      id: 6,
      key: 'orderIssued',
      title: 'صدر أمر إداري بالتوصيات',
      subtitle: hasOrderIssued ? formatOrderIssuedSubtitle() : (isFinalDone ? 'صدر الأمر (منجز)' : (activeIndex === 6 ? 'إصدار الأمر' : 'بانتظار صدور الأمر')),
      details: c.orderIssued && c.orderIssued.trim() && c.orderIssued !== '-' ? `صدور الأمر الإداري بالتوصيات: ${c.orderIssued}` : (isFinalDone ? 'تم صدور الأمر الإداري الخاص بالتوصيات وحسم ملف اللجنة وأرشفتها رسمياً' : 'بانتظار صدور وتعميم الأمر الإداري الخاص بتوصيات اللجنة'),
      status: isFinalDone || (hasOrderIssued && (activeIndex >= 6 || isFinalDone)) ? 'completed' : (activeIndex === 6 ? 'active' : 'pending'),
      icon: FileCheck,
    },
  ];

  const currentStageTitle = stages.find(s => s.id === activeIndex)?.title || 'قيد الإجراء';

  return {
    stages,
    currentStageNumber: activeIndex,
    currentStageTitle,
    isCompleted: isFinalDone || (hasOrderIssued && hasApproval && !isResponsePending),
    orderNo,
    orderDt,
    headName,
  };
}

export default function CommitteesTab({
  user,
  dbUser,
  DEPARTMENTS = []
}: {
  user: any;
  dbUser: any;
  DEPARTMENTS?: string[];
}) {
  const [firestoreCommittees, setFirestoreCommittees] = useState<CommitteeItem[]>([]);
  const [useFallbackSeed, setUseFallbackSeed] = useState(true);
  const [isSyncingSeed, setIsSyncingSeed] = useState(false);

  // الفلاتر والبحث
  const searchParams = useSearchParams();
  const urlCategory = searchParams?.get('smartCategory') || (searchParams?.get('filter') === 'incomplete' ? 'uncompleted' : null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [entityFilter, setEntityFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [smartCategory, setSmartCategory] = useState<string>(urlCategory || 'all');
  const [activeSheetFilter, setActiveSheetFilter] = useState('all');
  const [onlyIntegrity, setOnlyIntegrity] = useState(false);
  const [onlyDelayed, setOnlyDelayed] = useState(false);

  // نمط العرض: السجل المركزي الموحد (مكان واحد) أو تبويبات اللجان التحقيقية الدائمية وقضاياها
  const [committeesViewMode, setCommitteesViewMode] = useState<'unified' | 'permanent'>('unified');
  const [selectedPermanentKey, setSelectedPermanentKey] = useState<string>('all');

  useEffect(() => {
    if (urlCategory) {
      setSmartCategory(urlCategory);
    }
  }, [urlCategory]);

  // نموذج كتاب مخاطبة رئيس اللجنة (دوري كل 10 أيام)
  const [selectedLetterItem, setSelectedLetterItem] = useState<CommitteeItem | null>(null);
  const [letterCopied, setLetterCopied] = useState(false);

  const generateOfficialLetterText = (item: CommitteeItem) => {
    const headName = item.headName || (item.headAndMembers ? item.headAndMembers.split('/')[0] : 'المحترم');
    const orderInfo = item.adminOrderNumberAndDate || (item.adminOrderNumber ? `المرقم (${item.adminOrderNumber})` : 'الصادر بحق تشكيل لجنتكم');
    const workplace = item.workplace || 'مقر عمله';
    const subject = item.subject || item.name || 'أعمال وموضوع اللجنة';

    return `وزارة النفط\nشركة توزيع المنتجات النفطية\nقسم التنسيق والمتابعة المركزي\nشعبة المتابعة اللوجستية / وحدة اللجان\n\nالعدد: م.ل /                    \nالتاريخ:    /    / 2026\n\nإلى / السيد رئيس اللجنة المحترم (${headName} / ${workplace})\nم / متابعة دورية لأعمال اللجنة (كل 10 أيام)\n\nتحية طيبة...\nإشارةً إلى الأمر الإداري الخاص بتشكيل لجنتكم الموقرة ${orderInfo}، وموضوعها:\n(${subject}).\n\nبالنظر لمرور مدة (10 أيام) على متابعة أعمال اللجنة دون استكمال الإجراءات وحسم الموضوع، ولمقتضيات العمل الرقابي وضرورة الالتزام بالتوقيتات المحددة في إنجاز اللجان التحقيقية والدائمية؛\nيرجى التفضل ببيان الموقف النهائي لما توصلت إليه أعمال لجنتكم، وموافاتنا بتقرير الإنجاز النهائي أو الأسباب والمعوقات الموجبة لتأخير الحسم بالسرعة الممكنة ليتسنى لنا عرض الموقف أمام أنظار الإدارة العليا لاتخاذ التوجيه اللازم أصولياً.\n\nشاكرين تعاونكم... مع التقدير.\n\n\n\nمسؤول وحدة اللجان التحقيقية\nشعبة المتابعة اللوجستية\nقسم التنسيق والمتابعة المركزي`;
  };

  const handleCopyOfficialLetter = (item: CommitteeItem) => {
    const text = generateOfficialLetterText(item);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setLetterCopied(true);
      setTimeout(() => setLetterCopied(false), 2500);
    }
  };

  const handlePrintOfficialLetter = (item: CommitteeItem) => {
    const text = generateOfficialLetterText(item).replace(/\n/g, '<br/>');
    const html = `<!doctype html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>كتاب مخاطبة رئيس اللجنة</title>
  <style>
    @page { size: A4 portrait; margin: 20mm; }
    body { direction: rtl; font-family: 'Traditional Arabic', 'Arial', sans-serif; font-size: 16px; line-height: 1.8; color: #000; padding: 20px; }
    .content { white-space: normal; text-align: justify; font-size: 16px; }
  </style>
</head>
<body>
  <div class="content">${text}</div>
  <script>
    window.onload = function() { window.print(); window.close(); };
  </script>
</body>
</html>`;
    const w = window.open('', '_blank', 'width=800,height=900');
    if (w) {
      w.document.open();
      w.document.write(html);
      w.document.close();
    }
  };

  // ترقيم الصفحات
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(20);

  // النوافذ المنبثقة
  const [showCommitteeForm, setShowCommitteeForm] = useState(false);
  const [editingItem, setEditingItem] = useState<CommitteeItem | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<CommitteeItem | null>(null);
  const [selectedWorkflowItem, setSelectedWorkflowItem] = useState<CommitteeItem | null>(null);
  const [showAuditModal, setShowAuditModal] = useState(false);

  // شريط قطار المراحل التفاعلي (نظام اسطوانات المراحل الستة المباشر)
  const [trainCommittee, setTrainCommittee] = useState<CommitteeItem | null>(null);
  const [activeStageDetail, setActiveStageDetail] = useState<number | null>(null);
  const trainContainerRef = useRef<HTMLDivElement | null>(null);

  const trainWorkflow = useMemo(() => {
    if (!trainCommittee) return null;
    return getCommitteeWorkflow(trainCommittee);
  }, [trainCommittee]);

  const handleSelectTrainCommittee = (c: CommitteeItem) => {
    setTrainCommittee(c);
    const wf = getCommitteeWorkflow(c);
    setActiveStageDetail(wf.currentStageNumber);
    setTimeout(() => {
      if (trainContainerRef.current) {
        trainContainerRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
  };

  // التحكم بعرض وحجم وسحب الجدول
  const [tableZoom, setTableZoom] = useState(1.0);
  const [isFitToWidth, setIsFitToWidth] = useState(false);
  const [scrollPercent, setScrollPercent] = useState(0);
  const [isFullscreenTable, setIsFullscreenTable] = useState(false);
  const tableContainerRef = useRef<HTMLDivElement>(null);

  // السحب المباشر للجدول بالماوس (Drag-to-scroll)
  const [isDraggingTable, setIsDraggingTable] = useState(false);
  const [dragStartX, setDragStartX] = useState(0);
  const [dragScrollLeft, setDragScrollLeft] = useState(0);

  // السلايد الداخلي والسلايد الجانبي للجان والأوامر الإدارية
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [slideDrawerItem, setSlideDrawerItem] = useState<CommitteeItem | null>(null);

  // نافذة إضافة / تعديل قضية مشتقة تابعة للجنة
  const [subCaseModalCommittee, setSubCaseModalCommittee] = useState<CommitteeItem | null>(null);
  const [editingSubCase, setEditingSubCase] = useState<CommitteeSubCase | null>(null);

  // نوافذ إضافة إجراءات ومتابعة
  const [actionModalItem, setActionModalItem] = useState<CommitteeItem | null>(null);
  const [newActionText, setNewActionText] = useState<string>('');
  const [newActionType, setNewActionType] = useState<'followup' | 'response'>('followup');
  const [newActionStatus, setNewActionStatus] = useState<string>('unchanged');

  // تنبيهات Toast
  const [toastMessage, setToastMessage] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const committeesFileRef = useRef<HTMLInputElement>(null);

  const isDivisionHead =
    isProgrammerRole(dbUser) ||
    isProgrammerRole(user) ||
    ['admin', 'branch_manager', 'department_manager', 'director', 'مدير قسم', 'مدير القسم', 'مسؤول شعبة'].includes((dbUser?.role || '').toLowerCase().trim()) ||
    (dbUser?.position && (dbUser.position.includes('مسؤول شعبة') || dbUser.position.includes('مسؤول الشعبة'))) ||
    (dbUser?.name && (dbUser.name.includes('حيدر رحمن') || dbUser.name.includes('حيدر')));

  const isProgrammer = isProgrammerRole(dbUser) || isProgrammerRole(user);

  // كشف صلاحيات وبيانات الهيأة أو الفرع الخارجي
  const isExternalEntity = isExternalEntityUser(dbUser || user);
  const userExternalEntity = getUserExternalEntity(dbUser || user);
  const userExternalEntities = getUserExternalEntities(dbUser || user);
  const isUserRestrictedToEntity = isExternalEntity && !isDivisionHead && dbUser?.role !== 'admin';

  // صلاحية إدخال وتعديل اللجان والقضايا الفرعية
  const canEditComms =
    isDivisionHead ||
    dbUser?.role === 'admin' ||
    dbUser?.permissions?.committees === 'edit' ||
    (isExternalEntity && (
      dbUser?.assignedReportKey === 'committees' ||
      dbUser?.permissions?.committees === 'edit' ||
      (!dbUser?.permissions?.committees || dbUser?.permissions?.committees !== 'view')
    ));

  // اسم مدخل البيانات في النظام
  const currentDataEntrantName = useMemo(() => {
    return (
      dbUser?.name ||
      dbUser?.displayName ||
      user?.displayName ||
      user?.name ||
      user?.email ||
      'مدخل بيانات النظام'
    );
  }, [dbUser, user]);

  // دالة مطابقة جهة اللجنة مع الهيأة أو الفرع المخصص للمستخدم الخارجي
  const matchesUserEntity = (itemWorkplace?: string) => {
    if (!isUserRestrictedToEntity) return true;
    if (!itemWorkplace) return false;

    const entitiesToCheck = userExternalEntities.length > 0 ? userExternalEntities : (userExternalEntity ? [userExternalEntity] : []);
    if (entitiesToCheck.length === 0) return true;

    const normItem = normalizeEntityString(itemWorkplace);

    return entitiesToCheck.some((ent) => {
      const normEnt = normalizeEntityString(ent);
      if (!normEnt) return false;
      if (normItem === normEnt || normItem.includes(normEnt) || normEnt.includes(normItem)) return true;

      const matchItem = getMatchedExternalEntity(itemWorkplace);
      const matchEnt = getMatchedExternalEntity(ent);
      if (matchItem.matched && matchEnt.matched && matchItem.entityName === matchEnt.entityName) return true;

      const cleanItem = itemWorkplace.replace(/^فرع\s+/, '').trim();
      const cleanEnt = ent.replace(/^فرع\s+/, '').trim();
      if (cleanItem && cleanEnt && (cleanItem === cleanEnt || cleanItem.includes(cleanEnt) || cleanEnt.includes(cleanItem))) {
        return true;
      }
      return false;
    });
  };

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

  // معالجة تصحيحية ذاتية فورية: تنظيف أي سجل يحمل "تم رفع التوصيات" كجهة أو فرع وتصحيحه للهيأة/الفرع الحقيقي
  useEffect(() => {
    if (!firestoreCommittees || firestoreCommittees.length === 0) return;
    const badDocs = firestoreCommittees.filter(
      (c) => c.workplace === 'تم رفع التوصيات' || String(c.workplace || '').includes('رفع التوصيات')
    );
    if (badDocs.length > 0) {
      const batch = writeBatch(db);
      let count = 0;
      for (const d of badDocs) {
        if (d.id) {
          const members = (d as any)._members || (d.headAndMembers ? [d.headAndMembers] : []);
          const correctEntity = detectCommitteeEntity(members, d.subject);
          batch.update(doc(db, 'committees', d.id), {
            workplace: correctEntity,
            updatedAt: new Date().toISOString(),
          });
          count++;
          if (count >= 400) break;
        }
      }
      batch.commit().catch((err) => console.warn('Background workplace cleanup warning:', err));
    }
  }, [firestoreCommittees]);

  const allCommittees: CommitteeItem[] = useMemo(() => {
    let rawList: CommitteeItem[] = [];
    if (!useFallbackSeed && firestoreCommittees.length >= seedCommittees.length) {
      rawList = firestoreCommittees;
    } else if (!useFallbackSeed && firestoreCommittees.length > 0) {
      // دمج السجلات: الإبقاء على أي تعديلات في Firestore مع جلب كافة الشيتات واللجان المعتمدة من ملف البذور
      const firestoreOrderMap = new Set<string>();
      firestoreCommittees.forEach((c) => {
        const ord = String(c.orderNumber || c.adminOrderNumber || '').trim();
        if (ord && ord !== '-') firestoreOrderMap.add(ord);
        if (c.subject) firestoreOrderMap.add(c.subject.trim());
      });
      const missingFromSeed = seedCommittees.filter((sc) => {
        const ord = String(sc.orderNumber || sc.adminOrderNumber || '').trim();
        const hasOrder = ord && ord !== '-' && firestoreOrderMap.has(ord);
        const hasSubj = sc.subject && firestoreOrderMap.has(sc.subject.trim());
        return !hasOrder && !hasSubj;
      });
      rawList = [...firestoreCommittees, ...missingFromSeed];
    } else {
      rawList = seedCommittees;
    }

    return rawList.map((c) => {
      const safeWp = getSafeWorkplace(c);
      if (c.workplace !== safeWp && (c.workplace === 'تم رفع التوصيات' || String(c.workplace || '').includes('رفع التوصيات') || !c.workplace)) {
        return { ...c, workplace: safeWp };
      }
      return c;
    });
  }, [useFallbackSeed, firestoreCommittees]);

  // قائمة الشيتات والتبويبات المستوردة
  const uniqueSheets = useMemo(() => {
    const map = new Map<string, number>();
    allCommittees.forEach((c) => {
      const sh = (c.sheetName || '').trim() || 'الأوامر الإدارية (ورقة1)';
      map.set(sh, (map.get(sh) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([sheetName, count]) => ({ sheetName, count }))
      .sort((a, b) => b.count - a.count);
  }, [allCommittees]);

  // اللجنة المحددة لعرض مخطط ومسار تقدم العمل (قطار المراحل الستة)
  const currentWorkflowItem = useMemo(() => {
    if (!selectedWorkflowItem) return null;
    return allCommittees.find(c => (c.id && c.id === selectedWorkflowItem.id) || (c.seq && c.seq === selectedWorkflowItem.seq)) || selectedWorkflowItem;
  }, [selectedWorkflowItem, allCommittees]);

  const workflowData = useMemo(() => {
    if (!currentWorkflowItem) return null;
    return getCommitteeWorkflow(currentWorkflowItem);
  }, [currentWorkflowItem]);

  // البيانات المحصورة وفق الصلاحيات (عزل بيانات الهيآت والأفرع الخارجية)
  const scopedCommittees: CommitteeItem[] = useMemo(() => {
    if (!isUserRestrictedToEntity) return allCommittees;
    return allCommittees.filter((c) => matchesUserEntity(getSafeWorkplace(c)));
  }, [allCommittees, isUserRestrictedToEntity, userExternalEntity, userExternalEntities]);

  // قائمة الهيئات والأفرع الفريدة
  const uniqueEntities = useMemo(() => {
    if (isUserRestrictedToEntity) {
      if (userExternalEntities.length > 0) return userExternalEntities;
      if (userExternalEntity) return [userExternalEntity];
    }
    const set = new Set<string>();
    allCommittees.forEach((c) => {
      const wp = getSafeWorkplace(c);
      if (wp && wp !== '-') {
        set.add(wp);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [allCommittees, isUserRestrictedToEntity, userExternalEntities, userExternalEntity]);

  // قائمة أنواع اللجان
  const uniqueTypes = useMemo(() => {
    const set = new Set<string>();
    scopedCommittees.forEach((c) => {
      if (c.type && typeof c.type === 'string' && c.type.trim()) {
        set.add(c.type.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [scopedCommittees]);

  // فهرسة القضايا واللجان المرتبطة بالأوامر الإدارية
  const relatedCasesMap = useMemo(() => {
    const map: Record<string, CommitteeItem[]> = {};
    scopedCommittees.forEach((c) => {
      const ordNo = String(c.adminOrderNumber || '').trim();
      if (ordNo && ordNo !== '-') {
        if (!map[ordNo]) map[ordNo] = [];
        map[ordNo].push(c);
      }
    });
    return map;
  }, [scopedCommittees]);

  // تجميع اللجان التحقيقية الدائمية وقضاياها في تبويبات مستقلة متكاملة (11 لجنة دائمية معتمدة وقضاياها المستقلة)
  const permanentCommitteesList = useMemo(() => {
    const map = new Map<string, {
      key: string;
      priority: number;
      title: string;
      orderNo: string;
      orderDate: string;
      headName: string;
      entity: string;
      cases: CommitteeItem[];
    }>();

    const PERM_DEFS: {
      key: string;
      priority: number;
      sheetName?: string;
      title: string;
      pattern?: RegExp;
    }[] = [
      // 1. لجان مقر الشركة الدائمية (1، 2، 3)
      { key: 'perm_hq_1', priority: 1, sheetName: 'دائمية اولى', title: 'اللجنة التحقيقية الدائمية الأولى (مقر الشركة)', pattern: /مقر\s*الشركة.*?اولى|دائمية\s*(اولى|أولى)|الدائمية\s*(الاولى|الأولى)/i },
      { key: 'perm_hq_2', priority: 2, sheetName: 'دائمية ثانية', title: 'اللجنة التحقيقية الدائمية الثانية (مقر الشركة)', pattern: /مقر\s*الشركة.*?ثاني|دائمية\s*ثاني[ةه]|الدائمية\s*الثاني[ةه]/i },
      { key: 'perm_hq_3', priority: 3, sheetName: 'دائمية ثالثة', title: 'اللجنة التحقيقية الدائمية الثالثة (مقر الشركة)', pattern: /مقر\s*الشركة.*?ثالث|دائمية\s*ثالث[ةه]|الدائمية\s*الثالث[ةه]/i },

      // 2. لجنة هيأة النقل الدائمية
      { key: 'perm_transport', priority: 4, sheetName: 'دائمية نقل', title: 'اللجنة التحقيقية الدائمية (هيأة النقل)', pattern: /هيأة\s*النقل|هياة\s*النقل/i },

      // 3. لجان النقوصات الدائمية الأربعة المستقلة
      { key: 'perm_shortage_basra', priority: 5, sheetName: 'نقوصات البصرة', title: 'اللجنة التحقيقية الدائمية الأولى (نقوصات فرع البصرة)', pattern: /نقوصات.*?البصر[ةه]|البصر[ةه].*?نقوصات/i },
      { key: 'perm_shortage_other', priority: 6, sheetName: 'نقوصات عدا', title: 'اللجنة التحقيقية الدائمية الثانية (نقوصات عدا فرع البصرة)', pattern: /نقوصات.*?عدا|عدا.*?البصر[ةه]/i },
      { key: 'perm_shortage_gov', priority: 7, sheetName: 'نقوصات حكومية', title: 'اللجنة التحقيقية الدائمية الثالثة (نقوصات محطات حكومية)', pattern: /نقوصات.*?حكومي|محطات.*?حكومي/i },
      { key: 'perm_shortage_elec', priority: 8, sheetName: 'نقوصات كهرباء', title: 'اللجنة التحقيقية الدائمية الرابعة (نقوصات محطات الكهرباء)', pattern: /نقوصات.*?كهربا|محطات.*?الكهربا/i },

      // 4. لجان قضايا النزاهة الدائمية المستقلة
      { key: 'perm_nazaha_1', priority: 9, sheetName: 'اولى نزاهة', title: 'اللجنة التحقيقية الدائمية الأولى (قضايا النزاهة)', pattern: /نزاه[ةه].*?(اولى|أولى|1)|(اولى|أولى|1).*?نزاه[ةه]/i },
      { key: 'perm_nazaha_2', priority: 10, sheetName: 'ثانية نزاهة', title: 'اللجنة التحقيقية الدائمية الثانية (قضايا النزاهة)', pattern: /نزاه[ةه].*?(ثاني[ةه]|2)|(ثاني[ةه]|2).*?نزاه[ةه]/i },
      { key: 'perm_nazaha_3', priority: 11, sheetName: 'ثالثة نزاهة', title: 'اللجنة التحقيقية الدائمية الثالثة (قضايا النزاهة)', pattern: /نزاه[ةه].*?(ثالث[ةه]|3)|(ثالث[ةه]|3).*?نزاه[ةه]/i },
      { key: 'perm_nazaha_4', priority: 12, sheetName: 'رابعة نزاهة', title: 'اللجنة التحقيقية الدائمية الرابعة (قضايا النزاهة)', pattern: /نزاه[ةه].*?(رابع[ةه]|4)|(رابع[ةه]|4).*?نزاه[ةه]/i },
      { key: 'perm_nazaha_5', priority: 13, sheetName: 'خامسة نزاهة', title: 'اللجنة التحقيقية الدائمية الخامسة (قضايا النزاهة)', pattern: /نزاه[ةه].*?(خامس[ةه]|5)|(خامس[ةه]|5).*?نزاه[ةه]/i },
      { key: 'perm_nazaha_6', priority: 14, sheetName: 'سادسة نزاهة', title: 'اللجنة التحقيقية الدائمية السادسة (قضايا النزاهة)', pattern: /نزاه[ةه].*?(سادس[ةه]|6)|(سادس[ةه]|6).*?نزاه[ةه]/i },

      // 5. لجان الأجهزة والتوزيع
      { key: 'perm_gprs', priority: 15, sheetName: 'GPRS', title: 'اللجنة التحقيقية الدائمية (أجهزة التعقب GPRS)', pattern: /GPRS|جي\s*بي\s*ار\s*اس|التعقب/i },
      { key: 'perm_baghdad', priority: 16, sheetName: 'مركزية بغداد', title: 'اللجنة التحقيقية المركزية الرابعة (توزيع بغداد)', pattern: /مركزية.*?بغداد|توزيع\s*بغداد/i },
    ];

    const permSheetNames = new Set(PERM_DEFS.map(d => d.sheetName).filter(Boolean));

    allCommittees.forEach((c) => {
      const typeStr = (c.type || '').trim();
      const catStr = (c.categoryLabel || c.category || '').trim();
      const nameStr = (c.name || '').trim();
      const sheetStr = (c.sheetName || '').trim();

      const isPerm =
        permSheetNames.has(sheetStr) ||
        typeStr === 'دائمية' ||
        typeStr.includes('دائمية') ||
        typeStr.includes('نزاهة') ||
        typeStr.includes('نقوصات') ||
        typeStr.includes('نقل') ||
        nameStr.includes('دائمية') ||
        catStr.includes('دائمية') ||
        catStr.includes('نقوصات') ||
        catStr.includes('نزاهة') ||
        sheetStr.includes('دائمية') ||
        sheetStr.includes('نزاهة') ||
        sheetStr.includes('نقوصات') ||
        sheetStr.includes('نقل');

      if (!isPerm) return;

      let matchedDef = PERM_DEFS.find(d => d.sheetName && d.sheetName === sheetStr);

      if (!matchedDef) {
        const searchTarget = `${sheetStr} ${nameStr} ${catStr} ${c.workplace || ''} ${typeStr}`;
        matchedDef = PERM_DEFS.find(d => d.pattern && d.pattern.test(searchTarget));
      }

      const matchedKey = matchedDef ? matchedDef.key : (sheetStr || nameStr || 'دائمية أخرى');
      const matchedTitle = matchedDef ? matchedDef.title : (nameStr || sheetStr || 'لجنة تحقيقية دائمية');
      const matchedPriority = matchedDef ? matchedDef.priority : 99;

      if (!map.has(matchedKey)) {
        map.set(matchedKey, {
          key: matchedKey,
          priority: matchedPriority,
          title: matchedTitle,
          orderNo: c.orderNumber || c.adminOrderNumber || '-',
          orderDate: c.orderDate || c.adminOrderDate || '-',
          headName: c.headName || (c.headAndMembers ? c.headAndMembers.split('/')[0].trim() : '-'),
          entity: getSafeWorkplace(c),
          cases: [],
        });
      }

      const entry = map.get(matchedKey)!;
      if (entry.orderNo === '-' && (c.orderNumber || c.adminOrderNumber)) {
        entry.orderNo = c.orderNumber || c.adminOrderNumber || '-';
        entry.orderDate = c.orderDate || c.adminOrderDate || '-';
      }
      if ((entry.headName === '-' || !entry.headName) && (c.headName || c.headAndMembers)) {
        entry.headName = c.headName || (c.headAndMembers ? c.headAndMembers.split('/')[0].trim() : '-');
      }
      if ((entry.entity === '-' || !entry.entity) && getSafeWorkplace(c) !== '-') {
        entry.entity = getSafeWorkplace(c);
      }

      entry.cases.push(c);
    });

    return Array.from(map.values()).sort((a, b) => (a.priority || 99) - (b.priority || 99));
  }, [allCommittees]);

  // إيجاد القضايا المشتقة التابعة للجنة (سواء مخزنة بـ subCases أو مشتقة عبر الأمر)
  const getSubCasesForCommittee = (item: CommitteeItem) => {
    const directSubCases: CommitteeSubCase[] = Array.isArray(item.subCases) ? item.subCases : [];
    const ordNo = String(item.adminOrderNumber || '').trim();
    const relatedFromOther =
      ordNo && ordNo !== '-' && relatedCasesMap[ordNo] && relatedCasesMap[ordNo].length > 1
        ? relatedCasesMap[ordNo].filter((x) => x.id !== item.id)
        : [];
    return {
      directSubCases,
      relatedFromOther,
      totalCount: directSubCases.length + relatedFromOther.length,
    };
  };

  // بطاقة تفصيلية شاملة لكل قضية (مشتقة أو مرتبطة) تحاكي تفاصيل اللجنة تماماً
  const renderDetailedCaseCard = (
    caseItem: any,
    idx: number,
    isDirect: boolean,
    parentCommittee: CommitteeItem
  ) => {
    const isRelated = !isDirect;
    const title = isRelated 
      ? (caseItem.subject || caseItem.name || 'قضية بالأمر الإداري')
      : (caseItem.subject || 'قضية مشتقة');
    
    const caseRefNumber = isRelated
      ? (caseItem.adminOrderNumberAndDate || (caseItem.adminOrderNumber ? `أمر رقم: ${caseItem.adminOrderNumber}` : ''))
      : (caseItem.caseNumber ? `كتاب/مذكرة: ${caseItem.caseNumber}${caseItem.caseDate ? ` في ${caseItem.caseDate}` : ''}` : '');

    const workplace = isRelated 
      ? (caseItem.workplace || '-') 
      : (caseItem.entity || parentCommittee.workplace || '-');

    const headAndMembers = isRelated
      ? (caseItem.headAndMembers || caseItem.headName || '-')
      : (caseItem.headAndMembers || parentCommittee.headAndMembers || parentCommittee.headName || '-');

    const status = caseItem.status || 'مستمرة';

    const followup = isRelated
      ? (caseItem.followupInquiries || '')
      : (caseItem.followup || '');

    const response = isRelated
      ? (caseItem.headResponse || '')
      : (caseItem.response || '');

    const legalRec = caseItem.legalRecommendations || '';
    const dgAppr = caseItem.dgApproval || '';
    const compReportDate = isRelated 
      ? (caseItem.completionReportDate || '')
      : (caseItem.completionDate || '');

    const delayReasons = isRelated
      ? (caseItem.delayReasons || '')
      : (caseItem.delayReasons || caseItem.notes || '');

    const statusBadgeClass = status.includes('منجز')
      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
      : status.includes('متأخر')
      ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800'
      : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800';

    return (
      <div
        key={caseItem.id || `case-${idx}`}
        className="bg-white dark:bg-slate-900/90 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 hover:border-cyan-500/50 transition-all text-xs"
      >
        {/* الترويسة الرئيسية للقضية: التسلسل، النوع، المرجع، الحالة، والأزرار */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="w-6 h-6 rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 font-black flex items-center justify-center shrink-0 text-xs">
              {idx + 1}
            </span>
            <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black border ${
              isRelated 
                ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800' 
                : 'bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800'
            }`}>
              {isRelated ? 'قضية مشتركة بالأمر الإداري' : 'قضية مشتقة خاصة'}
            </span>
            {caseRefNumber && (
              <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono">
                {caseRefNumber}
              </span>
            )}
            <span className="text-[11px] text-slate-500 font-bold">
              الهيأة/الجهة: <span className="text-slate-700 dark:text-slate-200 font-black">{workplace}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <span className={`px-3 py-1 rounded-xl text-xs font-black border ${statusBadgeClass}`}>
              {status}
            </span>
            {isRelated ? (
              <button
                type="button"
                onClick={() => setSelectedDetail(caseItem)}
                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm transition-all"
                title="عرض بطاقة المتابعة الكاملة لهذه القضية"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>عرض البطاقة</span>
              </button>
            ) : (
              canEditComms && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSubCaseModalCommittee(parentCommittee);
                      setEditingSubCase(caseItem);
                    }}
                    className="p-1.5 text-slate-400 hover:text-blue-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    title="تعديل القضية المشتقة"
                  >
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSubCase(parentCommittee, caseItem.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    title="حذف القضية المشتقة"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )
            )}
          </div>
        </div>

        {/* موضوع القضية والمهام المكلفة بها */}
        <div>
          <span className="text-[11px] text-slate-400 font-bold block mb-1">
            موضوع القضية والمهام المكلفة بها:
          </span>
          <p className="text-sm font-black text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
            {title}
          </p>
        </div>

        {/* شبكة البيانات التفصيلية (مثل جدول وبطاقة اللجنة) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
          <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80">
            <span className="text-[10px] text-slate-400 font-bold block mb-1">👥 رئيس اللجنة والأعضاء:</span>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{headAndMembers}</div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80">
            <span className="text-[10px] text-slate-400 font-bold block mb-1">⚖️ رفع التوصيات إلى القانونية:</span>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200">{legalRec || '-'}</div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80">
            <span className="text-[10px] text-slate-400 font-bold block mb-1">✍️ المصادقة من قبل المدير العام:</span>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200">{dgAppr || '-'}</div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80">
            <span className="text-[10px] text-slate-400 font-bold block mb-1">📅 تاريخ تقرير الإنجاز:</span>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200">{compReportDate || '-'}</div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80 md:col-span-2 lg:col-span-2">
            <span className="text-[10px] text-slate-400 font-bold block mb-1">💬 الاستفسارات وإجراءات المتابعة:</span>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{followup || '-'}</div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80 md:col-span-2 lg:col-span-3">
            <span className="text-[10px] text-slate-400 font-bold block mb-1">📩 إجابة رئيس اللجنة:</span>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{response || '-'}</div>
          </div>
        </div>

        {/* أسباب التأخير المسجلة إن وجدت */}
        {delayReasons && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/30 rounded-xl border border-rose-200/80 dark:border-rose-900/60">
            <span className="text-[10px] text-rose-600 dark:text-rose-400 font-black block mb-1">⚠️ أسباب التأخير والملاحظات:</span>
            <div className="text-xs font-bold text-rose-800 dark:text-rose-200 whitespace-pre-wrap">{delayReasons}</div>
          </div>
        )}
      </div>
    );
  };

  // معالجة التمرير الأفقي عبر السلايد
  const handleTableScroll = () => {
    if (!tableContainerRef.current) return;
    const el = tableContainerRef.current;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) {
      setScrollPercent(0);
      return;
    }
    const current = Math.abs(el.scrollLeft);
    const p = Math.min(100, Math.max(0, (current / maxScroll) * 100));
    setScrollPercent(p);
  };

  const handleSliderChange = (percent: number) => {
    setScrollPercent(percent);
    if (!tableContainerRef.current) return;
    const el = tableContainerRef.current;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) return;
    const target = (percent / 100) * maxScroll;
    el.scrollLeft = -target;
  };

  const scrollStep = (direction: 'right' | 'left') => {
    if (!tableContainerRef.current) return;
    const el = tableContainerRef.current;
    const step = 380;
    if (direction === 'left') {
      el.scrollBy({ left: -step, behavior: 'smooth' });
    } else {
      el.scrollBy({ left: step, behavior: 'smooth' });
    }
  };

  // ملاءمة عرض الشاشة التلقائية للـ 14 عموداً أو إلغاؤها والعودة للوضع الطبيعي
  const handleToggleFitToWidth = () => {
    if (!tableContainerRef.current) return;
    if (isFitToWidth || tableZoom < 0.98) {
      setTableZoom(1.0);
      setIsFitToWidth(false);
      showToast('تم إلغاء ملاءمة العرض والرجوع للحجم الطبيعي (100%)', 'success');
    } else {
      const containerW = tableContainerRef.current.clientWidth;
      const targetTableW = 2200;
      const scale = Math.min(1.0, Math.max(0.48, (containerW - 20) / targetTableW));
      setTableZoom(Number(scale.toFixed(2)));
      setIsFitToWidth(true);
      showToast(`تم ضبط مقياس العرض (${Math.round(scale * 100)}%) لملاءمة كامل الأعمدة ضمن الشاشة الحالية`, 'success');
    }
  };

  const handleResetZoom = () => {
    setTableZoom(1.0);
    setIsFitToWidth(false);
    showToast('تمت إعادة ضبط مقياس الجدول إلى 100%', 'success');
  };

  // دعم زر Escape للخروج الفوري من ملء الشاشة
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreenTable) {
        setIsFullscreenTable(false);
        showToast('تم الخروج من وضع ملء الشاشة', 'success');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreenTable]);

  // منع تمرير الصفحة الخلفية أثناء استعراض ملء الشاشة
  useEffect(() => {
    if (isFullscreenTable) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isFullscreenTable]);

  // السحب اليدوي للجدول بالماوس
  const handleMouseDown = (e: React.MouseEvent) => {
    if (!tableContainerRef.current) return;
    if ((e.target as HTMLElement).closest('button, input, select, a, textarea')) return;
    setIsDraggingTable(true);
    setDragStartX(e.pageX - tableContainerRef.current.offsetLeft);
    setDragScrollLeft(tableContainerRef.current.scrollLeft);
  };

  const handleMouseLeaveOrUp = () => {
    setIsDraggingTable(false);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingTable || !tableContainerRef.current) return;
    e.preventDefault();
    const x = e.pageX - tableContainerRef.current.offsetLeft;
    const walk = (x - dragStartX) * 1.4;
    tableContainerRef.current.scrollLeft = dragScrollLeft - walk;
  };

  // حفظ أو تعديل قضية مشتقة تابعة للجنة
  const handleSaveSubCase = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!subCaseModalCommittee) return;
    const form = e.currentTarget;
    const caseSubject = (form.elements.namedItem('caseSubject') as HTMLInputElement)?.value?.trim();
    if (!caseSubject) return globalShowAlert('يرجى إدخال موضوع القضية المشتقة', 'error');

    const newSub: CommitteeSubCase = {
      id: editingSubCase?.id || `sub_${Date.now()}`,
      caseNumber: (form.elements.namedItem('caseNumber') as HTMLInputElement)?.value?.trim() || '',
      caseDate: (form.elements.namedItem('caseDate') as HTMLInputElement)?.value?.trim() || '',
      subject: caseSubject,
      entity: (form.elements.namedItem('caseEntity') as HTMLInputElement)?.value?.trim() || subCaseModalCommittee.workplace || '',
      headAndMembers: (form.elements.namedItem('caseHeadAndMembers') as HTMLInputElement)?.value?.trim() || subCaseModalCommittee.headAndMembers || '',
      status: (form.elements.namedItem('caseStatus') as HTMLSelectElement)?.value || 'مستمرة',
      followup: (form.elements.namedItem('caseFollowup') as HTMLTextAreaElement)?.value?.trim() || '',
      response: (form.elements.namedItem('caseResponse') as HTMLTextAreaElement)?.value?.trim() || '',
      legalRecommendations: (form.elements.namedItem('caseLegalRecommendations') as HTMLInputElement)?.value?.trim() || '',
      dgApproval: (form.elements.namedItem('caseDgApproval') as HTMLInputElement)?.value?.trim() || '',
      completionDate: (form.elements.namedItem('caseCompletionDate') as HTMLInputElement)?.value?.trim() || '',
      delayReasons: (form.elements.namedItem('caseDelayReasons') as HTMLTextAreaElement)?.value?.trim() || '',
      notes: (form.elements.namedItem('caseNotes') as HTMLTextAreaElement)?.value?.trim() || '',
      createdAt: editingSubCase?.createdAt || new Date().toISOString(),
    };

    try {
      const currentSubCases: CommitteeSubCase[] = Array.isArray(subCaseModalCommittee.subCases) ? [...subCaseModalCommittee.subCases] : [];
      let updatedSubs: CommitteeSubCase[];
      if (editingSubCase) {
        updatedSubs = currentSubCases.map((s) => (s.id === editingSubCase.id ? newSub : s));
      } else {
        updatedSubs = [newSub, ...currentSubCases];
      }

      const payload = {
        subCases: updatedSubs,
        updatedAt: new Date().toISOString(),
      };

      if (subCaseModalCommittee.id && !String(subCaseModalCommittee.id).startsWith('comm_2026_')) {
        await updateDoc(doc(db, 'committees', subCaseModalCommittee.id), payload);
      } else {
        await addDoc(collection(db, 'committees'), {
          ...subCaseModalCommittee,
          ...payload,
          createdAt: serverTimestamp(),
        });
      }

      await logActivity(
        dbUser || user,
        editingSubCase ? 'تعديل قضية بلجنة' : 'إضافة قضية بلجنة',
        `${editingSubCase ? 'تم تعديل' : 'تمت إضافة'} قضية مشتقة (${newSub.subject || newSub.caseNumber || '-'}) في ملف اللجنة: ${subCaseModalCommittee.name}`,
        { committeeId: subCaseModalCommittee.id, subCaseId: newSub.id, workplace: subCaseModalCommittee.workplace }
      );

      // تحديث الحالة محلياً إذا لزم
      setSubCaseModalCommittee(null);
      setEditingSubCase(null);
      showToast(editingSubCase ? 'تم تعديل القضية المشتقة بنجاح' : 'تمت إضافة القضية المشتقة بنجاح إلى ملف اللجنة', 'success');
    } catch (err) {
      console.error('Error saving subcase:', err);
      globalShowAlert('حدث خطأ أثناء حفظ القضية المشتقة', 'error');
    }
  };

  // حذف قضية مشتقة من اللجنة
  const handleDeleteSubCase = async (committee: CommitteeItem, subCaseId: string) => {
    globalShowConfirm('هل أنت متأكد من حذف هذه القضية المشتقة من ملف اللجنة؟', async () => {
      try {
        const currentSubCases = Array.isArray(committee.subCases) ? [...committee.subCases] : [];
        const updatedSubs = currentSubCases.filter((s) => s.id !== subCaseId);
        const payload = { subCases: updatedSubs, updatedAt: new Date().toISOString() };

        if (committee.id && !String(committee.id).startsWith('comm_2026_')) {
          await updateDoc(doc(db, 'committees', committee.id), payload);
        } else {
          await addDoc(collection(db, 'committees'), {
            ...committee,
            ...payload,
            createdAt: serverTimestamp(),
          });
        }
        await logActivity(
          dbUser || user,
          'حذف قضية من لجنة',
          `تم حذف قضية مشتقة من ملف اللجنة: ${committee.name}`,
          { committeeId: committee.id, subCaseId, workplace: committee.workplace }
        );
        showToast('تم حذف القضية المشتقة بنجاح', 'success');
      } catch (err) {
        console.error(err);
        globalShowAlert('حدث خطأ أثناء حذف القضية', 'error');
      }
    });
  };

  // إضافة إجراء ومتابعة سريعة للجنة
  const handleAddNewAction = async (committeeId: string, actionText: string, actionType: 'followup' | 'response', newStatus?: string) => {
    if (!actionText.trim()) {
      return globalShowAlert('يرجى كتابة نص الإجراء أو رقم وتاريخ المتابعة أولاً', 'error');
    }
    try {
      const item = allCommittees.find((x) => x.id === committeeId);
      if (!item) return;

      let updatedFollowups = item.followupInquiries || '';
      let updatedResponses = item.headResponse || '';

      if (actionType === 'followup') {
        updatedFollowups = updatedFollowups ? `${updatedFollowups}\n${actionText.trim()}` : actionText.trim();
      } else {
        updatedResponses = updatedResponses ? `${updatedResponses}\n${actionText.trim()}` : actionText.trim();
      }

      const payload: any = {
        followupInquiries: updatedFollowups,
        headResponse: updatedResponses,
        updatedAt: new Date().toISOString(),
      };

      if (newStatus && newStatus !== 'unchanged') {
        payload.status = newStatus;
        payload.statusRaw = newStatus;
      }

      if (item.id && !String(item.id).startsWith('comm_2026_')) {
        await updateDoc(doc(db, 'committees', item.id), payload);
      } else {
        await addDoc(collection(db, 'committees'), {
          ...item,
          ...payload,
          createdAt: serverTimestamp(),
        });
      }

      showToast('تمت إضافة الإجراء وتحديث موقف اللجنة بنجاح', 'success');
      setActionModalItem(null);
      setNewActionText('');
    } catch (err) {
      console.error('Error adding action:', err);
      globalShowAlert('حدث خطأ أثناء حفظ الإجراء', 'error');
    }
  };

  // تصفية البيانات الذكية
  const filteredCommittees = useMemo(() => {
    return safeArray(scopedCommittees).filter((c) => {
      // 1. بحث نصي شامل
      const matchesSearch =
        safeStringIncludes(c.seq, searchQuery) ||
        safeStringIncludes(c.originalSeq, searchQuery) ||
        safeStringIncludes(c.sheetName, searchQuery) ||
        safeStringIncludes(c.categoryLabel, searchQuery) ||
        safeStringIncludes(c.orderNumber, searchQuery) ||
        safeStringIncludes(c.orderDate, searchQuery) ||
        safeStringIncludes(c.adminOrderNumberAndDate, searchQuery) ||
        safeStringIncludes(c.adminOrderNumber, searchQuery) ||
        safeStringIncludes(c.adminOrderDate, searchQuery) ||
        safeStringIncludes(c.headAndMembers, searchQuery) ||
        safeStringIncludes(c.headName, searchQuery) ||
        safeStringIncludes(c.subject, searchQuery) ||
        safeStringIncludes(c.name, searchQuery) ||
        safeStringIncludes(c.workplace, searchQuery) ||
        safeStringIncludes(c.legalRecommendations, searchQuery) ||
        safeStringIncludes(c.dgApproval, searchQuery) ||
        safeStringIncludes(c.orderIssued, searchQuery) ||
        safeStringIncludes(c.followupInquiries, searchQuery) ||
        safeStringIncludes(c.headResponse, searchQuery) ||
        safeStringIncludes(c.notes, searchQuery) ||
        safeStringIncludes(c.delayReasons, searchQuery) ||
        safeStringIncludes(c.monthSection, searchQuery);

      if (!matchesSearch) return false;

      // فلتر الشيت المحدد
      if (activeSheetFilter !== 'all' && (c.sheetName || '').trim() !== activeSheetFilter) {
        return false;
      }

      const normStatus = normalizeStatus(c.status || c.statusRaw, c);
      const cat = c.category || '';
      const combined = ((c.type || '') + ' ' + (c.name || '') + ' ' + (c.subject || '') + ' ' + (c.sheetName || '')).toLowerCase();

      // 2. فلتر الفئات الذكية للوحة المتابعة
      if (smartCategory === 'permanent') {
        if (cat !== 'permanent' && !combined.includes('دائمية')) return false;
      } else if (smartCategory === 'investigative') {
        if (cat !== 'investigative' && !combined.includes('تحقيقية')) return false;
      } else if (smartCategory === 'integrity') {
        if (cat !== 'integrity' && !isIntegrityCase(c)) return false;
      } else if (smartCategory === 'shortages') {
        if (cat !== 'shortages' && !combined.includes('نقوص')) return false;
      } else if (smartCategory === 'transport') {
        if (cat !== 'transport' && !combined.includes('نقل')) return false;
      } else if (smartCategory === 'gprs') {
        if (cat !== 'gprs' && !combined.includes('gprs') && !combined.includes('تعقب')) return false;
      } else if (smartCategory === 'central_baghdad') {
        if (cat !== 'central_baghdad' && !combined.includes('مركزية') && !combined.includes('توزيع بغداد')) return false;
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
      if (entityFilter !== 'all' && String(c.workplace || '').trim() !== entityFilter) {
        return false;
      }

      // 5. فلتر النوع
      if (typeFilter !== 'all' && String(c.type || '').trim() !== typeFilter) {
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
  }, [scopedCommittees, searchQuery, activeSheetFilter, smartCategory, statusFilter, entityFilter, typeFilter, onlyIntegrity, onlyDelayed]);

  // إحصائيات عامة ذكية تطابق الأقسام والشيتات المطلوبة
  const stats = useMemo(() => {
    let total = scopedCommittees.length;
    let permanent = 0;       // دائمية
    let investigative = 0;   // تحقيقية
    let integrity = 0;       // نزاهة
    let shortages = 0;       // نقوصات
    let transport = 0;       // نقل
    let gprs = 0;            // GPRS
    let centralBaghdad = 0;  // مركزية بغداد
    let completed = 0;       // منجزة
    let uncompleted = 0;     // غير منجزة
    let pendingApproval = 0; // قيد المصادقة
    let cancelled = 0;       // ملغاة
    let delayed = 0;         // متأخرة
    let inProgress = 0;      // مستمرة

    scopedCommittees.forEach((c) => {
      const s = normalizeStatus(c.status || c.statusRaw, c);
      const cat = c.category || '';
      const combined = ((c.type || '') + ' ' + (c.name || '') + ' ' + (c.subject || '') + ' ' + (c.sheetName || '')).toLowerCase();

      if (cat === 'permanent' || (!cat && combined.includes('دائمية') && !combined.includes('نقل') && !combined.includes('نزاهة'))) permanent++;
      if (cat === 'investigative' || (!cat && combined.includes('تحقيقية') && !combined.includes('نزاهة') && !combined.includes('دائمية'))) investigative++;
      if (cat === 'integrity' || isIntegrityCase(c)) integrity++;
      if (cat === 'shortages' || combined.includes('نقوص')) shortages++;
      if (cat === 'transport' || combined.includes('نقل')) transport++;
      if (cat === 'gprs' || combined.includes('gprs') || combined.includes('تعقب')) gprs++;
      if (cat === 'central_baghdad' || combined.includes('مركزية') || combined.includes('توزيع بغداد')) centralBaghdad++;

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
      shortages,
      transport,
      gprs,
      centralBaghdad,
      completed,
      uncompleted,
      pendingApproval,
      cancelled,
      delayed,
      inProgress,
    };
  }, [scopedCommittees]);

  const completedPct = useMemo(() => (stats.total ? Math.round((stats.completed / stats.total) * 100) : 0), [stats.total, stats.completed]);
  const uncompletedPct = useMemo(() => (stats.total ? Math.round((stats.uncompleted / stats.total) * 100) : 0), [stats.total, stats.uncompleted]);
  const delayedPct = useMemo(() => (stats.total ? Math.round((stats.delayed / stats.total) * 100) : 0), [stats.total, stats.delayed]);
  const pendingPct = useMemo(() => (stats.total ? Math.round((stats.pendingApproval / stats.total) * 100) : 0), [stats.total, stats.pendingApproval]);
  const cancelledPct = useMemo(() => (stats.total ? Math.round((stats.cancelled / stats.total) * 100) : 0), [stats.total, stats.cancelled]);

  // بيانات المخطط الدائري (ممحفظة لتفادي إعادة الحساب مع التغييرات غير المرتبطة)
  const statusPieData = useMemo(() => {
    return [
      { name: 'منجز (مكتمل)', value: stats.completed, color: '#10b981' },
      { name: 'مستمر (قيد التحقيق)', value: stats.inProgress, color: '#f59e0b' },
      { name: 'متأخر (تجاوز المدة)', value: stats.delayed, color: '#ef4444' },
      { name: 'قيد المصادقة', value: stats.pendingApproval, color: '#6366f1' },
      { name: 'ملغاة', value: stats.cancelled, color: '#64748b' },
    ].filter((x) => x.value > 0);
  }, [stats.completed, stats.inProgress, stats.delayed, stats.pendingApproval, stats.cancelled]);

  // بيانات الهيئات والأفرع الأكثر نشاطاً
  const topEntitiesList = useMemo(() => {
    const map: Record<string, { total: number; inProgress: number; completed: number; delayed: number }> = {};

    scopedCommittees.forEach((c) => {
      const entity = String(c.workplace || 'مقر الشركة').trim();
      const cleanEntity = entity.replace('قسم التنسيق والمتابعة المركزي - ', '').replace('هيأة توزيع ', '');
      if (!map[cleanEntity]) {
        map[cleanEntity] = { total: 0, inProgress: 0, completed: 0, delayed: 0 };
      }
      map[cleanEntity].total++;
      const s = normalizeStatus(c.status || c.statusRaw, c);
      if (s === 'منجز') map[cleanEntity].completed++;
      else if (s === 'متأخر') map[cleanEntity].delayed++;
      else map[cleanEntity].inProgress++;
    });

    return Object.entries(map)
      .map(([name, data]) => ({
        name,
        total: data.total,
        inProgress: data.inProgress,
        completed: data.completed,
        delayed: data.delayed,
        compPct: data.total ? Math.round((data.completed / data.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [scopedCommittees]);

  const topEntitiesBarData = useMemo(() => {
    return topEntitiesList.map((e) => ({
      name: e.name,
      'قيد الإجراء': e.inProgress + e.delayed,
      'منجز': e.completed,
    }));
  }, [topEntitiesList]);

  // ترقيم الصفحات
  const indexOfLastRow = currentPage * rowsPerPage;
  const indexOfFirstRow = indexOfLastRow - rowsPerPage;
  const currentRows = filteredCommittees.slice(indexOfFirstRow, indexOfLastRow);
  const totalPages = Math.max(1, Math.ceil(filteredCommittees.length / rowsPerPage));

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, smartCategory, statusFilter, entityFilter, typeFilter, onlyIntegrity, onlyDelayed, rowsPerPage]);

  // مزامنة سجلات 2026 المعتمدة إلى Firestore دفعة واحدة
  const handleSyncSeedToFirestore = async () => {
    if (!canEditComms) {
      return globalShowAlert('عذراً، صلاحية تثبيت ومزامنة جدول 2026 محصورة بمسؤولي الشعبة والمخوّلين.', 'error');
    }

    globalShowConfirm(
      `سيتم تثبيت وتحديث كافة سجلات اللجان الرسمية لعام 2026 (${seedCommittees.length} لجنة كاملة الحقول) في قاعدة البيانات السحابية (Firestore) لتصبح دائمة ومطابقة تماماً لملف الأوامر الإدارية.\n\nهل تود المتابعة؟`,
      async () => {
        try {
          setIsSyncingSeed(true);
          let apiSuccess = false;
          try {
            const token = await auth.currentUser?.getIdToken();
            const res = await fetch('/api/admin/seed-committees', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
              },
            });
            const data = await res.json();
            if (data?.ok) {
              apiSuccess = true;
            }
          } catch (apiErr) {
            console.warn('API seed fallback to client batch:', apiErr);
          }

          if (!apiSuccess) {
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
          }

          showToast(`تم تثبيت ومزامنة (${seedCommittees.length}) لجنة لعام 2026 بنجاح تام!`, 'success');
        } catch (err) {
          console.error('Error syncing seed committees:', err);
          globalShowAlert('حدث خطأ أثناء مزامنة سجلات اللجان', 'error');
        } finally {
          setIsSyncingSeed(false);
        }
      }
    );
  };

  // استيراد ومزامنة شيت إكسل ذكي (Smart Upsert): تحديث السجلات المعدلة وإضافة الجديدة فقط دون مساس أو تكرار
  const handleImportExcel = async (file: File) => {
    try {
      const items = await parseCommitteesExcelFile(file);
      if (!items || !items.length) {
        return globalShowAlert('لم يتم العثور على سجلات لجان مطابقة في الملف المرفق', 'error');
      }

      setIsSyncingSeed(true);
      // جلب السجلات الحالية من قاعدة البيانات السحابية
      const oldSnap = await getDocs(collection(db, 'committees'));
      const existingDocs = oldSnap.docs.map((d) => ({
        id: d.id,
        ref: d.ref,
        data: d.data() as CommitteeItem,
      }));

      // دوال التنظيف والمطابقة
      const cleanDigits = (val: any) => String(val || '').replace(/\D+/g, '');
      const cleanText = (val: any) =>
        String(val || '')
          .trim()
          .toLowerCase()
          .replace(/[\s\-_/\\,،.]+/g, ' ');
      const normalizeYear = (val: any) => {
        const m = String(val || '').match(/(202\d)/);
        return m ? m[1] : '';
      };

      // خرائط الفهرسة للمطابقة السريعة والدقيقة
      const byOrderNum = new Map<string, Array<(typeof existingDocs)[0]>>();
      const bySeq = new Map<number, (typeof existingDocs)[0]>();
      const bySubject = new Map<string, Array<(typeof existingDocs)[0]>>();

      let maxSeq = 0;
      for (const item of existingDocs) {
        const s = Number(item.data.seq);
        if (s > maxSeq) maxSeq = s;
        if (s > 0) bySeq.set(s, item);

        const oNum = cleanDigits(item.data.orderNumber || item.data.adminOrderNumber || item.data.adminOrderNumberAndDate);
        if (oNum && oNum.length >= 2) {
          if (!byOrderNum.has(oNum)) byOrderNum.set(oNum, []);
          byOrderNum.get(oNum)!.push(item);
        }

        const subj = cleanText(item.data.subject);
        if (subj && subj.length >= 8) {
          if (!bySubject.has(subj)) bySubject.set(subj, []);
          bySubject.get(subj)!.push(item);
        }
      }

      // تصنيف العمليات: تحديث - إضافة - مطابقة تماماً (بدون تغيير)
      const toUpdate: Array<{ ref: any; updates: Record<string, any>; existingSeq: number | string }> = [];
      const toInsert: CommitteeItem[] = [];
      let unchangedCount = 0;
      const matchedDocIds = new Set<string>();

      for (const item of items) {
        let matched: (typeof existingDocs)[0] | null = null;
        const impOrderDigits = cleanDigits(item.orderNumber || item.adminOrderNumber || item.adminOrderNumberAndDate);
        const impYear = normalizeYear(item.orderDate || item.adminOrderDate || item.adminOrderNumberAndDate);

        // 1. المطابقة بأسبقية رقم الأمر الإداري
        if (impOrderDigits && impOrderDigits.length >= 2) {
          const candidates = byOrderNum.get(impOrderDigits);
          if (candidates && candidates.length > 0) {
            if (candidates.length === 1) {
              matched = candidates[0];
            } else {
              matched =
                candidates.find((c) => {
                  const cYear = normalizeYear(c.data.orderDate || c.data.adminOrderDate);
                  if (impYear && cYear && impYear === cYear) return true;
                  if (item.seq && c.data.seq === item.seq) return true;
                  if (item.subject && cleanText(c.data.subject) === cleanText(item.subject)) return true;
                  return false;
                }) || candidates[0];
            }
          }
        }

        // 2. المطابقة بالتسلسل (ت) مع تدقيق الاسم أو الموضوع أو عدم وجود رقم أمر مختلف
        if (!matched && item.seq && Number(item.seq) > 0) {
          const candidate = bySeq.get(Number(item.seq));
          if (candidate) {
            const candDigits = cleanDigits(candidate.data.orderNumber || candidate.data.adminOrderNumber);
            const candSubj = cleanText(candidate.data.subject);
            const impSubj = cleanText(item.subject);
            if (!impOrderDigits || !candDigits || impOrderDigits === candDigits || (impSubj && candSubj && (impSubj.includes(candSubj) || candSubj.includes(impSubj)))) {
              matched = candidate;
            }
          }
        }

        // 3. المطابقة بنص الموضوع ورقم كتاب الإحالة
        if (!matched && item.subject) {
          const impSubj = cleanText(item.subject);
          if (impSubj.length >= 8) {
            const candidates = bySubject.get(impSubj);
            if (candidates && candidates.length > 0) {
              matched = candidates[0];
            }
          }
        }

        if (matched) {
          matchedDocIds.add(matched.id);
          const updates: Record<string, any> = {};
          let isChanged = false;

          const checkField = (field: keyof CommitteeItem, newVal: any) => {
            if (newVal === undefined || newVal === null) return;
            const newStr = String(newVal).trim();
            if (!newStr) return; // لا نحذف حقل موجود بقيمة فارغة من الإكسل
            const oldStr = String((matched!.data as any)[field] || '').trim();
            if (newStr !== oldStr) {
              updates[field] = newStr;
              isChanged = true;
            }
          };

          checkField('orderIssued', item.orderIssued);
          checkField('legalRecommendations', item.legalRecommendations);
          checkField('dgApproval', item.dgApproval);
          checkField('followupInquiries', item.followupInquiries);
          checkField('headResponse', item.headResponse);
          checkField('status', item.status);
          checkField('statusRaw', item.statusRaw || item.status);
          checkField('notes', item.notes);
          checkField('headAndMembers', item.headAndMembers);
          checkField('headName', item.headName);
          checkField('orderNumber', item.orderNumber);
          checkField('orderDate', item.orderDate);
          checkField('adminOrderNumber', item.orderNumber || item.adminOrderNumber);
          checkField('adminOrderDate', item.orderDate || item.adminOrderDate);
          checkField('subject', item.subject);
          checkField('name', item.name);
          checkField('type', item.type);
          const safeItemWp = getSafeWorkplace(item);
          const safeMatchedWp = getSafeWorkplace(matched!.data);
          if (safeItemWp && safeItemWp !== safeMatchedWp) {
            updates.workplace = safeItemWp;
            isChanged = true;
          }

          if (isChanged) {
            toUpdate.push({ ref: matched.ref, updates, existingSeq: matched.data.seq || 0 });
          } else {
            unchangedCount++;
          }
        } else {
          toInsert.push(item);
        }
      }

      setIsSyncingSeed(false);

      const untouchedCount = existingDocs.length - matchedDocIds.size;

      globalShowConfirm(
        `نتائج الفحص الذكي لملف Excel (${items.length} لجنة في الملف):\n\n` +
          `• (${toUpdate.length}) لجنة موجودة مسبقاً طرأت عليها تعديلات وسيتم تحديثها فوراً.\n` +
          `• (${toInsert.length}) لجنة جديدة لم تكن مسجلة مسبقاً وسيتم إضافتها للنظام.\n` +
          `• (${unchangedCount}) لجنة متطابقة تماماً بدون أي تغيير (لن يتم تكرارها).\n` +
          `• (${untouchedCount}) لجنة مسجلة بالنظام لم يشملها الملف وستبقى محفوظة بأمان دون أي مساس.\n\n` +
          `هل ترغب في تطبيق التحديثات والمزامنة الذكية الآن؟`,
        async () => {
          try {
            setIsSyncingSeed(true);
            const batches: any[] = [];
            let currentBatch = writeBatch(db);
            let opCount = 0;

            // تطبيق التحديثات على السجلات القائمة
            for (const u of toUpdate) {
              currentBatch.set(
                u.ref,
                {
                  ...u.updates,
                  updatedAt: new Date().toISOString(),
                  lastExcelSyncedAt: serverTimestamp(),
                  updatedByName: currentDataEntrantName,
                },
                { merge: true }
              );
              opCount++;
              if (opCount >= 400) {
                batches.push(currentBatch.commit());
                currentBatch = writeBatch(db);
                opCount = 0;
              }
            }

            // إضافة اللجان الجديدة غير الموجودة مسبقاً
            for (let i = 0; i < toInsert.length; i++) {
              const item = toInsert[i];
              const newRef = doc(collection(db, 'committees'));
              currentBatch.set(newRef, {
                seq: item.seq || maxSeq + i + 1,
                name: item.name || item.subject || '',
                type: item.type || 'تحقيقية',
                orderNumber: item.orderNumber || item.adminOrderNumber || '',
                orderDate: item.orderDate || item.adminOrderDate || '',
                adminOrderNumber: item.orderNumber || item.adminOrderNumber || '',
                adminOrderDate: item.orderDate || item.adminOrderDate || '',
                adminOrderNumberAndDate: item.adminOrderNumberAndDate || (item.orderNumber ? `${item.orderNumber} في ${item.orderDate || ''}` : ''),
                headAndMembers: item.headAndMembers || '',
                headName: item.headName || '',
                subject: item.subject || item.name || '',
                status: item.status || 'مستمر',
                statusRaw: item.statusRaw || item.status || '',
                followupInquiries: item.followupInquiries || '',
                followupList: item.followupList || [],
                headResponse: item.headResponse || '',
                responseList: item.responseList || [],
                legalRecommendations: item.legalRecommendations || '',
                dgApproval: item.dgApproval || '',
                orderIssued: item.orderIssued || '',
                notes: item.notes || '',
                workplace: getSafeWorkplace(item),
                monthSection: item.monthSection || '',
                subCases: item.subCases || [],
                dataEntryName: item.dataEntryName || currentDataEntrantName,
                createdByName: item.createdByName || currentDataEntrantName,
                createdBy: item.createdBy || currentDataEntrantName,
                createdAt: serverTimestamp(),
                updatedAt: new Date().toISOString(),
                importedAt: serverTimestamp(),
              });
              opCount++;
              if (opCount >= 400) {
                batches.push(currentBatch.commit());
                currentBatch = writeBatch(db);
                opCount = 0;
              }
            }

            if (opCount > 0) {
              batches.push(currentBatch.commit());
            }

            await Promise.all(batches);

            showToast(
              `اكتملت المزامنة الذكية بنجاح! تم تحديث (${toUpdate.length}) لجنة، وإضافة (${toInsert.length}) لجنة جديدة بدون أي تكرار.`,
              'success'
            );
          } catch (err) {
            console.error('Error importing excel:', err);
            globalShowAlert('حدث خطأ أثناء حفظ وتحديث بيانات الإكسل', 'error');
          } finally {
            setIsSyncingSeed(false);
          }
        }
      );
    } catch (e: any) {
      console.error(e);
      globalShowAlert(`تعذر قراءة أو استيراد ملف Excel: ${e?.message || ''}`, 'error');
    } finally {
      setIsSyncingSeed(false);
    }
  };

  return (
    <div className="space-y-6">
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

      {/* لوحة التحكم والإجراءات العلوية للتقارير والطباعة والتصدير */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white/80 dark:bg-[#0a0f1c]/80 backdrop-blur-xl p-4 sm:p-5 rounded-3xl border border-slate-200/70 dark:border-slate-800/70 shadow-xl print:hidden">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white flex items-center gap-3">
            <span className="p-2.5 bg-gradient-to-tr from-cyan-600 to-blue-600 text-white rounded-2xl shadow-md shadow-cyan-500/20">
              {isUserRestrictedToEntity ? <Building className="w-6 h-6" /> : <Users className="w-6 h-6" />}
            </span>
            {isUserRestrictedToEntity
              ? `إدارة ومتابعة لجان (${userExternalEntity})`
              : 'إدارة اللجان'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-1">
            {isUserRestrictedToEntity
              ? `إدخال وتحديث اللجان التحقيقية والدائمية والقضايا الفرعية وسحب التقارير الشاملة الخاصة بـ (${userExternalEntity})`
              : 'متابعة الأوامر الإدارية واللجان التحقيقية والدائمية ولجان النزاهة والقضايا المشتقة'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-start sm:justify-end">
          {/* تقرير الرقابة المالية الرسمي (8 حقول) */}
          <button
            onClick={() => setShowAuditModal(true)}
            className="px-3.5 py-2.5 bg-gradient-to-r from-indigo-600 to-blue-700 hover:from-indigo-500 hover:to-blue-600 text-white rounded-2xl font-black text-xs flex items-center gap-2 shadow-lg shadow-indigo-600/20 transition-all active:scale-95"
            title="عرض وطباعة تقرير الرقابة المالية الرسمي (8 أعمدة)"
          >
            <ShieldAlert className="w-4 h-4 text-cyan-200" />
            تقرير الرقابة (8 حقول)
          </button>

          {/* إكسل الرقابة المالية (8 حقول) */}
          <button
            onClick={() => exportFinancialAuditXlsx(filteredCommittees)}
            className="px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 rounded-2xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm"
            title="تصدير جدول الرقابة المالية بالـ 8 أعمدة الخاصة بديوان الرقابة"
          >
            <Download className="w-4 h-4 text-cyan-400" />
            إكسل الرقابة
          </button>

          {/* كتاب الرقابة Word (.docx) */}
          <button
            onClick={() => exportOfficialAuditDocx(filteredCommittees)}
            className="px-3 py-2.5 bg-blue-700 hover:bg-blue-600 text-white rounded-2xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-blue-700/20"
            title="تحميل كتاب الرقابة المالية بصيغة Word (.docx)"
          >
            <FileText className="w-4 h-4" />
            كتاب Word
          </button>

          {/* طباعة شاملة / سحب PDF شامل (يتضمن الأعمدة الـ 14 والقضايا المشتقة والشعار) */}
          <button
            onClick={() => printComprehensiveCommitteesReport(filteredCommittees, isUserRestrictedToEntity ? userExternalEntity : '')}
            className="px-3.5 py-2.5 bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white rounded-2xl font-black text-xs flex items-center gap-1.5 transition-all shadow-md shadow-rose-600/20"
            title={isUserRestrictedToEntity ? `سحب وطباعة تقرير PDF شامل لإدخالات ${userExternalEntity}` : 'طباعة مطالعة رسمية شاملة موجهة للسيد المدير العام المحترم'}
          >
            <Printer className="w-4 h-4 text-rose-100" />
            {isUserRestrictedToEntity ? `سحب PDF شامل (${filteredCommittees.length})` : 'طباعة شاملة (المدير العام)'}
          </button>

          {/* إكسل شامل مطابق لملف "النظام الجديد لمتابعة اللجان.xlsx" (14 عمود + القضايا الفرعية) */}
          <button
            onClick={() => exportComprehensiveCommitteesXlsx(filteredCommittees, isUserRestrictedToEntity ? userExternalEntity : '')}
            className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-black text-xs flex items-center gap-1.5 transition-all shadow-md shadow-emerald-600/20"
            title={isUserRestrictedToEntity ? `تصدير جدول Excel شامل ومفصل خاص بـ ${userExternalEntity}` : 'تصدير جدول اللجان الشامل بكافة الحقول الـ 14 المعتمدة'}
          >
            <Download className="w-4 h-4" />
            {isUserRestrictedToEntity ? `سحب إكسل الهيأة (${filteredCommittees.length})` : 'إكسل شامل (14 حقل)'}
          </button>

          {/* طباعة اللوحة الذكية مع التوزيع الإحصائي */}
          <button
            onClick={() => printSmartDashboardReport(filteredCommittees)}
            className="px-3 py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-2xl font-black text-xs flex items-center gap-1.5 transition-all shadow-md shadow-purple-600/20"
            title="طباعة تقرير اللوحة الذكية والمخططات والتوزيع الإحصائي للجان"
          >
            <BarChart3 className="w-4 h-4 text-purple-200" />
            طباعة اللوحة الذكية
          </button>

          {/* استيراد إكسل ومزامنة السجلات (خاص بالكادر المركزي والإدارة) */}
          {!isUserRestrictedToEntity && canEditComms && (
            <button
              onClick={() => committeesFileRef.current?.click()}
              className="px-3 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 rounded-2xl font-bold text-xs flex items-center gap-1.5 transition-all"
              title="استيراد وتحديث جدول اللجان من ملف إكسل 2026"
            >
              <Upload className="w-4 h-4" />
              استيراد إكسل
            </button>
          )}

          {/* زر إضافة لجنة جديدة (متاح للكادر المركزي وللهيآت والأفرع الخارجية المصرح لها) */}
          {canEditComms && (
            <button
              onClick={() => {
                setEditingItem(null);
                setShowCommitteeForm(true);
              }}
              className="px-4 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-2xl font-black text-xs flex items-center gap-1.5 shadow-md shadow-cyan-600/20 transition-all active:scale-95"
              title="إضافة لجنة تحقيقية أو دائمية أو تدقيقية جديدة"
            >
              <Plus className="w-4 h-4" />
              لجنة جديدة
            </button>
          )}
        </div>
      </div>

      {/* شريط ترحيبي وصلاحيات الجهة الخارجية */}
      {isUserRestrictedToEntity && (
        <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-cyan-950/40 via-slate-900/60 to-blue-950/40 border border-cyan-500/30 backdrop-blur-xl shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-cyan-500/25 shrink-0">
              <Building className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-black text-white">
                  منظومة إدخال ومتابعة اللجان - {userExternalEntity}
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                  صلاحية إدخال وتصدير معتمدة
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 font-medium leading-relaxed">
                لديك الصلاحية لإدخال بيانات اللجان التحقيقية والدائمية، وإضافة القضايا والإدخالات الفرعية المشتقة، وسحب ملفات Excel وتقارير PDF الشاملة الخاصة بإدخالاتكم ({filteredCommittees.length} لجنة مسجلة).
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end md:self-center shrink-0">
            {canEditComms && (
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setShowCommitteeForm(true);
                }}
                className="px-3.5 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md shadow-cyan-600/25 transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>إدخال لجنة جديدة</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => exportComprehensiveCommitteesXlsx(filteredCommittees, userExternalEntity)}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-600/25 transition-all"
            >
              <Download className="w-4 h-4" />
              <span>سحب Excel</span>
            </button>
            <button
              type="button"
              onClick={() => printComprehensiveCommitteesReport(filteredCommittees, userExternalEntity)}
              className="px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md shadow-rose-600/25 transition-all"
            >
              <Printer className="w-4 h-4" />
              <span>سحب PDF</span>
            </button>
          </div>
        </div>
      )}

      {/* لوحة متابعة اللجان التحقيقية والقضايا الإدارية الذكية (Smart Dashboard & KPI Cards) */}
      <div className="bg-white/80 dark:bg-[#0a0f1c]/80 backdrop-blur-xl rounded-[2.5rem] p-6 shadow-xl border border-slate-200/70 dark:border-slate-800/70">
        {/* ترويسة رسمية تظهر فقط عند طباعة اللوحة الذكية من المتصفح */}
        <div className="hidden print:flex justify-between items-start border-b-2 border-slate-900 pb-3 mb-4">
          <div className="text-right text-xs font-bold leading-relaxed text-slate-900">
            <div>جمهورية العراق - وزارة النفط</div>
            <div>شركة توزيع المنتجات النفطية</div>
            <div>قسم التنسيق والمتابعة المركزي</div>
          </div>
          <div className="text-center text-slate-900">
            <h2 className="text-base font-black">لوحة متابعة اللجان التحقيقية والقضايا الإدارية الذكية 2026</h2>
            <p className="text-[11px] font-bold text-slate-600">التقرير الإحصائي والتحليلي المعتمد لعام 2026</p>
          </div>
          <div className="text-left text-xs font-bold text-slate-900">
            <div>تاريخ الطباعة: {new Date().toLocaleDateString('ar-IQ')}</div>
            <div>إجمالي السجلات: {stats.total} لجنة</div>
            <div>نسبة الإنجاز: {completedPct}%</div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 mb-6 border-b border-slate-200/60 dark:border-slate-800/60 gap-2">
          <div>
            <h3 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white flex items-center gap-2">
              لوحة متابعة اللجان التحقيقية والقضايا الإدارية الذكية
              {useFallbackSeed && (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-500 border border-cyan-500/30">
                  سجلات 2026 المعتمدة ({allCommittees.length} لجنة)
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-0.5">
              تحليل فوري لموقف اللجان وأوامر التشكيل ونسب الإنجاز وتوزيع الهيئات
            </p>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <button
              onClick={() => printSmartDashboardReport(filteredCommittees)}
              className="px-3 py-1.5 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/30 text-xs font-black flex items-center gap-1.5 transition-all"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة اللوحة الإحصائية</span>
            </button>
            <span className="text-xs font-black text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/50 px-3 py-1.5 rounded-xl border border-cyan-500/20">
              المعروض: {filteredCommittees.length} من أصل {stats.total} لجنة
            </span>
          </div>
        </div>

        {/* 🔔 شريط التنبيه الدوري المسرحي (كل 10 أيام) لمخاطبة رؤساء اللجان غير المكتملة */}
        <div className="relative overflow-hidden rounded-[2rem] p-4 sm:p-5 bg-gradient-to-r from-amber-950/80 via-slate-900 to-cyan-950/80 border-2 border-amber-500/50 shadow-xl shadow-amber-500/10 mb-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="absolute top-0 right-0 -mr-10 -mt-10 w-40 h-40 bg-amber-500/15 rounded-full blur-2xl pointer-events-none"></div>
          <div className="flex items-center gap-4 relative z-10">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0 shadow-md">
              <ShieldAlert className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-amber-500 text-slate-950">
                  دورة المتابعة كل 10 أيام
                </span>
                <span className="text-xs text-amber-300 font-bold">
                  تنبيه رقابي ملزم لوحدة اللجان
                </span>
              </div>
              <h4 className="text-sm sm:text-base font-black text-white">
                يوجد ({stats.uncompleted}) لجنة قيد الإنجاز وغير مكتملة تتطلب مخاطبة رؤساء اللجان
              </h4>
              <p className="text-xs text-slate-400 mt-0.5 font-bold">
                يلزم موظفي الشعبة اللوجستية بمخاطبة رئيس اللجنة كل 10 أيام لبيان موقف الإنجاز ومعوقات الحسم.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 relative z-10 shrink-0 self-end md:self-center">
            <button
              onClick={() => {
                setSmartCategory(smartCategory === 'uncompleted' ? 'all' : 'uncompleted');
                setStatusFilter('all');
                setOnlyIntegrity(false);
                setOnlyDelayed(false);
              }}
              className={`px-4 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all shadow-md active:scale-95 ${
                smartCategory === 'uncompleted'
                  ? 'bg-amber-500 text-slate-950 ring-2 ring-white/50'
                  : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{smartCategory === 'uncompleted' ? 'عرض الكل' : `تصفية اللجان غير المكتملة (${stats.uncompleted})`}</span>
            </button>

            <button
              onClick={() => {
                window.dispatchEvent(new CustomEvent('openTheatricalCommitteesAlert'));
              }}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black text-xs flex items-center gap-1.5 transition-all shadow-md shadow-cyan-600/30 active:scale-95"
            >
              <Sparkles className="w-4 h-4" />
              <span>الإشعار المسرحي 🎭</span>
            </button>
          </div>
        </div>

        {/* كروت الأقسام والتبويبات الرئيسية المستوردة من الإكسلين (8 مربعات تفاعلية رئيسية) */}
        <div className="mb-4">
          <div className="flex items-center justify-between mb-2.5 px-1">
            <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-cyan-500" />
              <span>تبويبات وأقسام اللجان المعتمدة من ملفات الإكسل (اختر للفلترة المباشرة):</span>
            </span>
            <span className="text-[11px] font-bold text-slate-400">
              {stats.total} لجنة موزعة على 8 أقسام رئيسية
            </span>
          </div>

          <div className="overflow-x-auto pb-2 scrollbar-thin">
            <div 
              className="grid gap-2 sm:gap-2.5 min-w-[760px] sm:min-w-0"
              style={{ gridTemplateColumns: 'repeat(8, minmax(0, 1fr))' }}
            >
              {/* 1. لجان كلية */}
              <div
                onClick={() => {
                  setSmartCategory('all');
                  setActiveSheetFilter('all');
                  setStatusFilter('all');
                  setOnlyIntegrity(false);
                  setOnlyDelayed(false);
                }}
                className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-md shadow-blue-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                  smartCategory === 'all' && activeSheetFilter === 'all' && statusFilter === 'all' && !onlyIntegrity && !onlyDelayed ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="relative z-10">
                  <span className="text-[10px] sm:text-[11px] font-black text-blue-100 block truncate">لجان كلية</span>
                  <div className="text-xl sm:text-2xl font-black my-0.5">{stats.total}</div>
                  <p className="text-[8.5px] sm:text-[9px] text-blue-200 font-bold truncate">كافة السجلات</p>
                </div>
                <Users className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
              </div>

              {/* 2. أوامر إدارية تحقيقية */}
              <div
                onClick={() => {
                  setSmartCategory(smartCategory === 'investigative' ? 'all' : 'investigative');
                  setActiveSheetFilter('all');
                  setStatusFilter('all');
                  setOnlyIntegrity(false);
                  setOnlyDelayed(false);
                }}
                className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-cyan-600 to-blue-700 text-white shadow-md shadow-cyan-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                  smartCategory === 'investigative' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="relative z-10">
                  <span className="text-[10px] sm:text-[11px] font-black text-cyan-100 block truncate">أوامر تحقيقية</span>
                  <div className="text-xl sm:text-2xl font-black my-0.5">{stats.investigative}</div>
                  <p className="text-[8.5px] sm:text-[9px] text-cyan-200 font-bold truncate">الاوامر الادارية</p>
                </div>
                <FileText className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
              </div>

              {/* 3. لجان دائمية عامة */}
              <div
                onClick={() => {
                  setSmartCategory(smartCategory === 'permanent' ? 'all' : 'permanent');
                  setActiveSheetFilter('all');
                  setStatusFilter('all');
                  setOnlyIntegrity(false);
                  setOnlyDelayed(false);
                }}
                className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-teal-600 to-emerald-700 text-white shadow-md shadow-teal-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                  smartCategory === 'permanent' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="relative z-10">
                  <span className="text-[10px] sm:text-[11px] font-black text-teal-100 block truncate">دائمية عامة</span>
                  <div className="text-xl sm:text-2xl font-black my-0.5">{stats.permanent}</div>
                  <p className="text-[8.5px] sm:text-[9px] text-teal-200 font-bold truncate">دائمية 1 / 2 / 3</p>
                </div>
                <Building className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
              </div>

              {/* 4. قضايا هيأة النزاهة */}
              <div
                onClick={() => {
                  setSmartCategory(smartCategory === 'integrity' ? 'all' : 'integrity');
                  setActiveSheetFilter('all');
                  setStatusFilter('all');
                  setOnlyIntegrity(false);
                  setOnlyDelayed(false);
                }}
                className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-purple-600 to-violet-700 text-white shadow-md shadow-purple-600/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                  smartCategory === 'integrity' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="relative z-10">
                  <span className="text-[10px] sm:text-[11px] font-black text-purple-100 block truncate">قضايا النزاهة</span>
                  <div className="text-xl sm:text-2xl font-black my-0.5">{stats.integrity}</div>
                  <p className="text-[8.5px] sm:text-[9px] text-purple-200 font-bold truncate">نزاهة 1 إلى 6</p>
                </div>
                <ShieldAlert className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
              </div>

              {/* 5. لجان النقوصات */}
              <div
                onClick={() => {
                  setSmartCategory(smartCategory === 'shortages' ? 'all' : 'shortages');
                  setActiveSheetFilter('all');
                  setStatusFilter('all');
                  setOnlyIntegrity(false);
                  setOnlyDelayed(false);
                }}
                className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-amber-600 to-yellow-600 text-white shadow-md shadow-amber-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                  smartCategory === 'shortages' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="relative z-10">
                  <span className="text-[10px] sm:text-[11px] font-black text-amber-100 block truncate">لجان النقوصات</span>
                  <div className="text-xl sm:text-2xl font-black my-0.5">{stats.shortages}</div>
                  <p className="text-[8.5px] sm:text-[9px] text-amber-200 font-bold truncate">كهرباء / حكومية</p>
                </div>
                <AlertTriangle className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
              </div>

              {/* 6. لجان هيأة النقل */}
              <div
                onClick={() => {
                  setSmartCategory(smartCategory === 'transport' ? 'all' : 'transport');
                  setActiveSheetFilter('all');
                  setStatusFilter('all');
                  setOnlyIntegrity(false);
                  setOnlyDelayed(false);
                }}
                className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-sky-600 to-cyan-700 text-white shadow-md shadow-sky-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                  smartCategory === 'transport' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="relative z-10">
                  <span className="text-[10px] sm:text-[11px] font-black text-sky-100 block truncate">هيأة النقل</span>
                  <div className="text-xl sm:text-2xl font-black my-0.5">{stats.transport}</div>
                  <p className="text-[8.5px] sm:text-[9px] text-sky-200 font-bold truncate">دائمية النقل</p>
                </div>
                <Layers className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
              </div>

              {/* 7. أجهزة التعقب GPRS */}
              <div
                onClick={() => {
                  setSmartCategory(smartCategory === 'gprs' ? 'all' : 'gprs');
                  setActiveSheetFilter('all');
                  setStatusFilter('all');
                  setOnlyIntegrity(false);
                  setOnlyDelayed(false);
                }}
                className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-rose-600 to-pink-700 text-white shadow-md shadow-rose-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                  smartCategory === 'gprs' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="relative z-10">
                  <span className="text-[10px] sm:text-[11px] font-black text-rose-100 block truncate">تعقب GPRS</span>
                  <div className="text-xl sm:text-2xl font-black my-0.5">{stats.gprs}</div>
                  <p className="text-[8.5px] sm:text-[9px] text-rose-200 font-bold truncate">تتبع المركبات</p>
                </div>
                <Zap className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
              </div>

              {/* 8. لجان مركزية بغداد */}
              <div
                onClick={() => {
                  setSmartCategory(smartCategory === 'central_baghdad' ? 'all' : 'central_baghdad');
                  setActiveSheetFilter('all');
                  setStatusFilter('all');
                  setOnlyIntegrity(false);
                  setOnlyDelayed(false);
                }}
                className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-emerald-600 to-teal-800 text-white shadow-md shadow-emerald-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                  smartCategory === 'central_baghdad' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="relative z-10">
                  <span className="text-[10px] sm:text-[11px] font-black text-emerald-100 block truncate">مركزية بغداد</span>
                  <div className="text-xl sm:text-2xl font-black my-0.5">{stats.centralBaghdad}</div>
                  <p className="text-[8.5px] sm:text-[9px] text-emerald-200 font-bold truncate">توزيع بغداد</p>
                </div>
                <BookmarkCheck className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
              </div>
            </div>
          </div>
        </div>

        {/* كروت الموقف الإنجازي والرقابي (5 كروت إحصائية ملونة - سرة واحد مضغوط) */}
        <div className="overflow-x-auto pb-2 scrollbar-thin mb-6">
          <div 
            className="grid gap-2 sm:gap-2.5 min-w-[620px] sm:min-w-0"
            style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}
          >
            {/* منجزة */}
            <div
              onClick={() => {
                setSmartCategory(smartCategory === 'completed' ? 'all' : 'completed');
                setActiveSheetFilter('all');
                setStatusFilter('all');
              }}
              className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-emerald-600 to-green-700 text-white shadow-md shadow-emerald-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                smartCategory === 'completed' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
              }`}
            >
              <div className="relative z-10">
                <span className="text-[10px] sm:text-[11px] font-black text-emerald-100 block truncate">لجان منجزة</span>
                <div className="text-xl sm:text-2xl font-black my-0.5">{stats.completed}</div>
                <p className="text-[8.5px] sm:text-[9px] text-emerald-200 font-bold truncate">مكتملة ({completedPct}%)</p>
              </div>
              <CheckCircle className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
            </div>

            {/* غير منجزة */}
            <div
              onClick={() => {
                setSmartCategory(smartCategory === 'uncompleted' ? 'all' : 'uncompleted');
                setActiveSheetFilter('all');
                setStatusFilter('all');
              }}
              className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-amber-600 to-orange-700 text-white shadow-md shadow-amber-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                smartCategory === 'uncompleted' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
              }`}
            >
              <div className="relative z-10">
                <span className="text-[10px] sm:text-[11px] font-black text-amber-100 block truncate">قيد الإجراء (غير منجزة)</span>
                <div className="text-xl sm:text-2xl font-black my-0.5">{stats.uncompleted}</div>
                <p className="text-[8.5px] sm:text-[9px] text-amber-200 font-bold truncate">مستمرة ({uncompletedPct}%)</p>
              </div>
              <Clock className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
            </div>

            {/* متأخرة */}
            <div
              onClick={() => {
                setOnlyDelayed(!onlyDelayed);
                setActiveSheetFilter('all');
                setStatusFilter('all');
              }}
              className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-rose-600 to-red-700 text-white shadow-md shadow-rose-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                onlyDelayed ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
              }`}
            >
              <div className="relative z-10">
                <span className="text-[10px] sm:text-[11px] font-black text-rose-100 block truncate">لجان متأخرة</span>
                <div className="text-xl sm:text-2xl font-black my-0.5">{stats.delayed}</div>
                <p className="text-[8.5px] sm:text-[9px] text-rose-200 font-bold truncate">تجاوزت المدة ({delayedPct}%)</p>
              </div>
              <AlertTriangle className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
            </div>

            {/* قيد المصادقة */}
            <div
              onClick={() => {
                setSmartCategory(smartCategory === 'pending_approval' ? 'all' : 'pending_approval');
                setActiveSheetFilter('all');
                setStatusFilter('all');
              }}
              className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-indigo-600 to-sky-700 text-white shadow-md shadow-indigo-500/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                smartCategory === 'pending_approval' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
              }`}
            >
              <div className="relative z-10">
                <span className="text-[10px] sm:text-[11px] font-black text-indigo-100 block truncate">قيد المصادقة</span>
                <div className="text-xl sm:text-2xl font-black my-0.5">{stats.pendingApproval}</div>
                <p className="text-[8.5px] sm:text-[9px] text-indigo-200 font-bold truncate">لدى المدير العام ({pendingPct}%)</p>
              </div>
              <FileCheck className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
            </div>

            {/* ملغاة */}
            <div
              onClick={() => {
                setSmartCategory(smartCategory === 'cancelled' ? 'all' : 'cancelled');
                setActiveSheetFilter('all');
                setStatusFilter('all');
              }}
              className={`cursor-pointer rounded-2xl p-2.5 sm:p-3 bg-gradient-to-br from-slate-600 to-gray-700 text-white shadow-md shadow-slate-600/20 relative overflow-hidden transition-all hover:scale-[1.03] flex flex-col justify-between min-h-[82px] sm:min-h-[88px] ${
                smartCategory === 'cancelled' ? 'ring-4 ring-white/70 scale-[1.02]' : 'opacity-90 hover:opacity-100'
              }`}
            >
              <div className="relative z-10">
                <span className="text-[10px] sm:text-[11px] font-black text-slate-100 block truncate">أوامر ملغاة</span>
                <div className="text-xl sm:text-2xl font-black my-0.5">{stats.cancelled}</div>
                <p className="text-[8.5px] sm:text-[9px] text-slate-200 font-bold truncate">ملغاة رسمياً ({cancelledPct}%)</p>
              </div>
              <XCircle className="absolute -left-1.5 -bottom-1.5 w-9 h-9 text-white/10 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* 📑 شريط تبويبات الشيتات التفاعلي المستوردة من ملفات الإكسل (Sheet Tabs Bar) */}
        <div className="mb-6 bg-slate-50/90 dark:bg-slate-900/70 p-3 sm:p-4 rounded-3xl border border-slate-200/80 dark:border-slate-800/80 shadow-sm print:hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5 px-1">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-500" />
              <span className="text-xs font-black text-slate-800 dark:text-white">
                تبويبات الشيتات المعتمدة ({uniqueSheets.length} شيت):
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                انقر على أي شيت لعرض سجله الخاص فوراً
              </span>
            </div>
            {activeSheetFilter !== 'all' && (
              <button
                onClick={() => setActiveSheetFilter('all')}
                className="text-[11px] font-bold text-rose-500 hover:text-rose-600 flex items-center gap-1 self-end sm:self-auto"
              >
                <span>إلغاء تصفية الشيت (عرض الكل)</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar pb-1.5 pt-0.5">
            <button
              onClick={() => setActiveSheetFilter('all')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 ${
                activeSheetFilter === 'all'
                  ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-500/25 ring-2 ring-cyan-400/50'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-750'
              }`}
            >
              <span>كافة الشيتات</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-black ${
                activeSheetFilter === 'all' ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
              }`}>
                {stats.total}
              </span>
            </button>

            {uniqueSheets.map((sh, idx) => {
              const isActive = activeSheetFilter === sh.sheetName;
              return (
                <button
                  key={idx}
                  onClick={() => setActiveSheetFilter(isActive ? 'all' : sh.sheetName)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 ${
                    isActive
                      ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-500/25 ring-2 ring-cyan-400/50 scale-[1.02]'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-750'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${
                    sh.sheetName.includes('نزاهة')
                      ? 'bg-purple-500'
                      : sh.sheetName.includes('نقوص')
                      ? 'bg-amber-500'
                      : sh.sheetName.includes('نقل')
                      ? 'bg-sky-500'
                      : sh.sheetName.includes('GPRS')
                      ? 'bg-rose-500'
                      : sh.sheetName.includes('بغداد')
                      ? 'bg-emerald-500'
                      : 'bg-cyan-500'
                  }`} />
                  <span>{sh.sheetName}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-black ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}>
                    {sh.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* المخططات البيانية الاحترافية المطورة */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-slate-200/60 dark:border-slate-800/60">
          {/* 1. التوزيع الإحصائي لموقف اللجان (مطور ومرن وبدون أي قص سفلي) */}
          <div className="lg:col-span-5 bg-slate-50/70 dark:bg-slate-900/50 p-5 sm:p-6 rounded-3xl border border-slate-200/60 dark:border-slate-800/60 flex flex-col justify-between h-auto min-h-[320px]">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-black text-slate-800 dark:text-white text-sm flex items-center gap-2">
                  <PieIcon className="w-4 h-4 text-cyan-500" />
                  <span>التوزيع الإحصائي لموقف اللجان</span>
                </h4>
                <span className="text-[11px] text-slate-500 font-bold">حسب الحالة الفعلية</span>
              </div>

              {/* المخطط الدائري الاحترافي */}
              <div className="relative h-48 w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusPieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={75}
                      paddingAngle={4}
                      dataKey="value"
                      stroke="none"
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
                        fontSize: '11px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                {/* قراءة مركزية بنسبة الإنجاز الكلية */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-2xl font-black text-slate-800 dark:text-white leading-none">
                    {completedPct}%
                  </span>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold mt-0.5">
                    إنجاز كلي
                  </span>
                </div>
              </div>
            </div>

            {/* تفاصيل الحالات بأشرطة ملونة وأزرار فلترة سريعة مع مسافات مريحة وتفادي القص */}
            <div className="space-y-2 mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-800/60">
              <div
                onClick={() => setStatusFilter(statusFilter === 'منجز' ? 'all' : 'منجز')}
                className="flex items-center justify-between text-xs p-2 rounded-xl hover:bg-slate-200/50 dark:hover:bg-slate-800/50 cursor-pointer transition-all"
              >
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0"></span>
                  <span className="font-bold text-slate-700 dark:text-slate-300">منجز (مكتمل)</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-20 sm:w-24 h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${completedPct}%` }}></div>
                  </div>
                  <span className="font-black text-emerald-600 dark:text-emerald-400 font-mono text-left w-16">
                    {stats.completed} ({completedPct}%)
                  </span>
                </div>
              </div>

              <div
                onClick={() => setStatusFilter(statusFilter === 'مستمر' ? 'all' : 'مستمر')}
                className="flex items-center justify-between text-xs p-2 rounded-xl hover:bg-slate-200/50 dark:hover:bg-slate-800/50 cursor-pointer transition-all"
              >
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0"></span>
                  <span className="font-bold text-slate-700 dark:text-slate-300">مستمر (قيد الإجراء)</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-20 sm:w-24 h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-amber-500 rounded-full" style={{ width: `${uncompletedPct}%` }}></div>
                  </div>
                  <span className="font-black text-amber-600 dark:text-amber-400 font-mono text-left w-16">
                    {stats.inProgress} ({uncompletedPct}%)
                  </span>
                </div>
              </div>

              <div
                onClick={() => {
                  setOnlyDelayed(!onlyDelayed);
                  setStatusFilter('all');
                }}
                className="flex items-center justify-between text-xs p-2 rounded-xl hover:bg-rose-100/50 dark:hover:bg-rose-950/30 cursor-pointer transition-all"
              >
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0 animate-ping"></span>
                  <span className="font-bold text-rose-700 dark:text-rose-300">متأخر (تجاوز المدة)</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-20 sm:w-24 h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-rose-500 rounded-full" style={{ width: `${delayedPct}%` }}></div>
                  </div>
                  <span className="font-black text-rose-600 dark:text-rose-400 font-mono text-left w-16">
                    {stats.delayed} ({delayedPct}%)
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 2. توزيع اللجان حسب الهيئات والأفرع الأكثر نشاطاً (مع تصحيح تداخل النصوص وتمرير الشاشات الصغيرة) */}
          <div className="lg:col-span-7 bg-slate-50/70 dark:bg-slate-900/50 p-5 sm:p-6 rounded-3xl border border-slate-200/60 dark:border-slate-800/60 flex flex-col justify-between h-auto min-h-[320px]">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-black text-slate-800 dark:text-white text-sm flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-cyan-500" />
                  <span>توزيع اللجان حسب الهيئات والأفرع الأكثر نشاطاً</span>
                </h4>
                <span className="text-[11px] text-cyan-500 font-bold">أعلى تشكيلات الشركة مسجلة</span>
              </div>

              {/* المخطط الشريطي مع دعم التمرير الأفقي وتدوير النصوص لمنع التداخل */}
              <div className="w-full overflow-x-auto custom-scrollbar pb-1">
                <div className="h-60 sm:h-64 min-w-[500px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topEntitiesBarData} margin={{ top: 10, right: 15, left: -15, bottom: 45 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" opacity={0.25} />
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11, fontWeight: 'bold', fill: 'currentColor' }}
                        angle={-32}
                        textAnchor="end"
                        interval={0}
                        height={55}
                        tickMargin={12}
                      />
                      <YAxis tick={{ fontSize: 11, fontWeight: 'bold' }} allowDecimals={false} />
                      <Tooltip
                        cursor={{ fill: 'rgba(56, 189, 248, 0.08)' }}
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderRadius: '12px',
                          border: '1px solid #334155',
                          color: '#fff',
                          fontWeight: 'bold',
                          fontSize: '11px',
                        }}
                      />
                      <Legend verticalAlign="top" height={28} wrapperStyle={{ fontSize: '11px', fontWeight: 'bold' }} />
                      <Bar dataKey="قيد الإجراء" fill="#f59e0b" radius={[4, 4, 0, 0]} barSize={16} />
                      <Bar dataKey="منجز" fill="#10b981" radius={[4, 4, 0, 0]} barSize={16} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* جدول التوزيع السريع للهيئات مع أزرار فلترة بنقرة واحدة */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 pt-3 border-t border-slate-200/60 dark:border-slate-800/60 print:hidden">
              {topEntitiesList.slice(0, 4).map((ent, idx) => (
                <div
                  key={idx}
                  onClick={() => setEntityFilter(entityFilter === ent.name ? 'all' : ent.name)}
                  className={`p-2 rounded-xl border text-center cursor-pointer transition-all ${
                    entityFilter === ent.name
                      ? 'bg-cyan-500/20 border-cyan-500 text-cyan-700 dark:text-cyan-300 ring-2 ring-cyan-500/40'
                      : 'bg-white/80 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-cyan-400'
                  }`}
                >
                  <div className="text-[11px] font-black truncate" title={ent.name}>{ent.name}</div>
                  <div className="text-xs font-black text-cyan-600 dark:text-cyan-400 mt-0.5">{ent.total} لجنة</div>
                  <div className="text-[9.5px] text-slate-500 font-bold mt-0.5">
                    منجز: <span className="text-emerald-600 font-black">{ent.completed}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* شريط قطار المراحل التفاعلي (نظام اسطوانات المراحل الستة) */}
      {/* يظهر مباشرة في هذا المكان (فوق شريط البحث) عند النقر على أي لجنة بالجدول */}
      {/* ========================================================================= */}
      <div ref={trainContainerRef} className="print:hidden scroll-mt-24">
        <AnimatePresence mode="wait">
          {trainCommittee ? (
            <motion.div
              key={trainCommittee.id || trainCommittee.seq}
              initial={{ opacity: 0, y: -15, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -15, scale: 0.98 }}
              transition={{ duration: 0.25 }}
              className="relative bg-gradient-to-b from-[#09101f] via-[#0c1529] to-[#070b16] border border-cyan-500/35 rounded-3xl p-5 sm:p-7 shadow-[0_15px_50px_rgba(0,0,0,0.6)] backdrop-blur-2xl text-white overflow-hidden"
            >
              {/* شريط التوهج النيون العلوي */}
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-emerald-500 via-cyan-400 to-blue-500 shadow-[0_0_15px_rgba(6,182,212,0.8)]" />

              {/* ترويسة المسار مطابقة للصورة 2 */}
              <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-slate-800/80 gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 rounded-xl text-[10px] font-black bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 flex items-center gap-1.5 shadow-xs">
                      <GitCommit className="w-3.5 h-3.5 text-cyan-400" />
                      قطار مراحل اللجنة
                    </span>
                    <h3 className="text-base sm:text-lg font-black text-white">
                      مسار عمل: <span className="text-cyan-300 font-black">{trainCommittee.name || trainCommittee.subject}</span>
                      <span className="text-slate-400 text-xs sm:text-sm font-bold mr-2">
                        (المرحلة الحالية: {trainWorkflow?.currentStageNumber})
                      </span>
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 font-medium">
                    <div>
                      <span className="text-slate-400">رقم وتاريخ الأمر:</span>{' '}
                      <span className="font-bold text-white font-mono">{trainWorkflow?.orderNo}</span> في{' '}
                      <span className="font-bold text-white font-mono">{trainWorkflow?.orderDt}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">الجهة:</span>{' '}
                      <span className="font-bold text-cyan-300">{getSafeWorkplace(trainCommittee)}</span>
                    </div>
                    {trainWorkflow?.headName && trainWorkflow.headName !== '-' && (
                      <div>
                        <span className="text-slate-400">رئيس اللجنة:</span>{' '}
                        <span className="font-bold text-amber-300">{trainWorkflow.headName}</span>
                      </div>
                    )}
                    {trainCommittee && (() => {
                      const elapsed = getElapsedDaysSinceAdded(trainCommittee);
                      return (
                        <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-amber-500/10 border border-amber-500/35 text-amber-300 font-bold text-xs shadow-xs">
                          <Clock className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                          <span>عداد استمرار اللجنة:</span>
                          <span className="font-mono text-white text-xs font-black">{elapsed.text}</span>
                          <span className="text-[10px] text-slate-400 font-normal">({elapsed.dateLabel}: {elapsed.dateStr})</span>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* الأزرار العلوية */}
                <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                  <button
                    type="button"
                    onClick={() => setSelectedDetail(trainCommittee)}
                    className="px-3 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all flex items-center gap-1.5 border border-slate-700 shadow-xs"
                    title="عرض البطاقة التفصيلية الشاملة للجنة"
                  >
                    <Eye className="w-3.5 h-3.5 text-cyan-400" />
                    <span>البطاقة الكاملة</span>
                  </button>

                  {canEditComms && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(trainCommittee);
                        setShowCommitteeForm(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600 text-blue-300 hover:text-white text-xs font-bold transition-all flex items-center gap-1.5 border border-blue-500/30 shadow-xs"
                      title="تعديل بيانات هذه اللجنة"
                    >
                      <Edit className="w-3.5 h-3.5" />
                      <span>تعديل</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setTrainCommittee(null)}
                    className="p-1.5 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-slate-700/80 transition-all"
                    title="إخفاء شريط القطار"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* شريط الاسطوانات (نظام المراحل الستة المعتمدة) */}
              <div className="py-7 sm:py-9 overflow-x-auto custom-scrollbar" dir="rtl">
                <div className="min-w-[880px] max-w-5xl mx-auto relative px-4">
                  {/* الخط الأساسي المتقطع (للمراحل المعلقة) */}
                  <div className="absolute top-[36px] sm:top-[44px] inset-x-12 sm:inset-x-16 border-t-2 border-dashed border-slate-700/70 z-0" />

                  {/* خط الإنجاز الملون المتصل والنيون (يبدأ من اليمين للمراحل المنجزة) */}
                  {trainWorkflow && (
                    <div
                      className="absolute top-[36px] sm:top-[44px] right-12 sm:right-16 h-1 bg-gradient-to-l from-emerald-400 via-emerald-400 to-cyan-400 shadow-[0_0_14px_rgba(6,182,212,0.9)] z-0 rounded-full transition-all duration-700"
                      style={{
                        width: `${
                          trainWorkflow.isCompleted
                            ? 100
                            : Math.min(100, Math.max(0, ((trainWorkflow.currentStageNumber - 1) / 5) * 100))
                        }%`,
                      }}
                    />
                  )}

                  {/* الاسطوانات الستة (Cylinders) */}
                  <div className="flex items-start justify-between relative z-10">
                    {trainWorkflow?.stages.map((st) => {
                      const isCompleted = st.status === 'completed';
                      const isWarning = Boolean(st.isWarning);
                      const isActive = (st.status === 'active' || isWarning) && !isCompleted;
                      const isSelectedForDetail = (activeStageDetail ?? trainWorkflow.currentStageNumber) === st.id;
                      const IconComponent = st.icon || Clock;

                      return (
                        <div
                          key={st.id}
                          onClick={() => setActiveStageDetail(st.id)}
                          className="flex flex-col items-center relative group/cyl cursor-pointer select-none max-w-[125px] text-center"
                          title={`انقر لعرض تفاصيل المرحلة ${st.id}: ${st.title}`}
                        >
                          {/* شارة Pulse أو شارة التحذير العلوية */}
                          {isWarning ? (
                            <div className="absolute -top-7 flex items-center justify-center">
                              <span className="text-[10px] font-black text-amber-300 bg-amber-950/90 border border-amber-400/80 px-2.5 py-0.5 rounded-full shadow-[0_0_12px_rgba(245,158,11,0.8)] tracking-wider animate-pulse flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping inline-block" />
                                عدم الإجابة
                              </span>
                            </div>
                          ) : isActive ? (
                            <div className="absolute -top-7 flex items-center justify-center">
                              <span className="text-[10px] font-black text-cyan-300 bg-cyan-950/90 border border-cyan-400/80 px-2.5 py-0.5 rounded-full shadow-[0_0_12px_rgba(6,182,212,0.8)] tracking-wider animate-pulse flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping inline-block" />
                                Pulse
                              </span>
                            </div>
                          ) : null}

                          {/* جسم الاسطوانة 3D (Cylinder Body) */}
                          <div
                            className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center transition-all duration-300 ${
                              isCompleted
                                ? 'bg-gradient-to-b from-emerald-500/25 via-emerald-950/80 to-[#041a12] border-2 border-emerald-400 ring-4 ring-emerald-500/20 shadow-[0_0_25px_rgba(16,185,129,0.55)] group-hover/cyl:scale-105'
                                : isWarning
                                ? 'bg-gradient-to-b from-amber-500/35 via-orange-950/90 to-[#221004] border-2 border-amber-400 ring-4 ring-amber-400/40 shadow-[0_0_30px_rgba(245,158,11,0.7)] animate-pulse group-hover/cyl:scale-105'
                                : isActive
                                ? 'bg-gradient-to-b from-cyan-500/35 via-blue-950/90 to-[#051a2e] border-2 border-cyan-300 ring-4 ring-cyan-400/40 shadow-[0_0_30px_rgba(6,182,212,0.7)] animate-pulse group-hover/cyl:scale-105'
                                : 'bg-gradient-to-b from-slate-800/90 via-slate-900/90 to-[#0b0f19] border-2 border-slate-700/80 ring-2 ring-slate-800/60 shadow-inner group-hover/cyl:border-slate-500 group-hover/cyl:scale-105'
                            } ${isSelectedForDetail ? 'scale-105 ring-offset-2 ring-offset-slate-900 ring-cyan-400' : ''}`}
                          >
                            {/* لمعة زجاجية أعلى الاسطوانة (Specular Rim Reflection) */}
                            <div className="absolute top-1.5 inset-x-3 h-2 rounded-t-full bg-gradient-to-b from-white/30 to-transparent pointer-events-none" />

                            {/* أيقونة الاسطوانة */}
                            {isCompleted ? (
                              <Check className="w-7 h-7 sm:w-8 sm:h-8 text-emerald-300 stroke-[3.5] drop-shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                            ) : isWarning ? (
                              <AlertTriangle className="w-6 h-6 sm:w-7 sm:h-7 text-amber-300 stroke-[2.5] drop-shadow-[0_0_10px_rgba(245,158,11,0.9)]" />
                            ) : isActive ? (
                              <MessageSquare className="w-6 h-6 sm:w-7 sm:h-7 text-cyan-300 stroke-[2.5] drop-shadow-[0_0_10px_rgba(6,182,212,0.9)]" />
                            ) : (
                              <IconComponent className="w-6 h-6 sm:w-7 sm:h-7 text-slate-500 group-hover/cyl:text-slate-400 stroke-[2]" />
                            )}
                          </div>

                          {/* عنوان الاسطوانة أسفل الدائرة مثل الصورة 2 */}
                          <div className="mt-3 space-y-0.5">
                            <div
                              className={`text-xs sm:text-sm font-black transition-colors ${
                                isCompleted
                                  ? 'text-white group-hover/cyl:text-emerald-300'
                                  : isActive
                                  ? 'text-cyan-300 drop-shadow-[0_0_8px_rgba(6,182,212,0.6)]'
                                  : 'text-slate-400 group-hover/cyl:text-slate-200'
                              }`}
                            >
                              {st.title}
                            </div>

                            <div
                              className={`text-[10px] sm:text-[11px] font-bold max-w-[130px] line-clamp-2 text-center leading-tight transition-colors ${
                                isCompleted
                                  ? 'text-emerald-400/90'
                                  : isActive
                                  ? 'text-cyan-400/90'
                                  : 'text-slate-500'
                              }`}
                              title={st.subtitle}
                            >
                              {st.subtitle}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* بطاقة تفاصيل المرحلة المحددة */}
              {(() => {
                const activeStageId = activeStageDetail ?? trainWorkflow?.currentStageNumber ?? 1;
                const stageObj = trainWorkflow?.stages.find((s) => s.id === activeStageId);
                if (!stageObj) return null;

                return (
                  <div className="mt-2 p-4 rounded-2xl bg-white/5 border border-slate-700/60 backdrop-blur-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in duration-200">
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-cyan-400">
                          تفاصيل المرحلة {stageObj.id}: {stageObj.title}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            stageObj.status === 'completed'
                              ? 'bg-emerald-900/60 text-emerald-300 border border-emerald-700/60'
                              : stageObj.status === 'active'
                              ? 'bg-cyan-900/60 text-cyan-300 border border-cyan-700/60'
                              : 'bg-slate-800 text-slate-400 border border-slate-700'
                          }`}
                        >
                          {stageObj.status === 'completed'
                            ? 'مكتملة ومحققة'
                            : stageObj.status === 'active'
                            ? 'المرحلة النشطة الحالية (Pulse)'
                            : 'معلقة / بانتظار الإجراء'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed font-medium whitespace-pre-wrap">
                        {stageObj.details}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {canEditComms && stageObj.id === 5 && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem(trainCommittee);
                            setShowCommitteeForm(true);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white text-xs font-bold transition-all flex items-center gap-1.5 border border-indigo-500/30 shadow-xs"
                          title="تعديل أو إدخال رقم وتاريخ المصادقة"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>تعديل رقم المصادقة</span>
                        </button>
                      )}
                      {canEditComms && stageObj.id === 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem(trainCommittee);
                            setShowCommitteeForm(true);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600 text-cyan-300 hover:text-white text-xs font-bold transition-all flex items-center gap-1.5 border border-cyan-500/30 shadow-xs"
                          title="تعديل رقم وتاريخ الأمر الإداري"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>تعديل رقم وتاريخ الأمر</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedLetterItem(trainCommittee)}
                        className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-white text-xs font-bold transition-all flex items-center gap-1.5 border border-amber-500/30"
                        title="توليد كتاب مخاطبة دوري لرئيس اللجنة"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>كتاب مخاطبة</span>
                      </button>
                    </div>
                  </div>
                );
              })()}
            </motion.div>
          ) : (
            /* شريط الدعوة الهادئ قبل اختيار أي لجنة */
            <div
              className="bg-slate-900/40 dark:bg-[#070b14]/70 backdrop-blur-xl border border-dashed border-cyan-500/30 rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md text-slate-300"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0 shadow-[0_0_15px_rgba(6,182,212,0.3)] animate-pulse">
                  <GitCommit className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-white flex items-center gap-2">
                    <span>شريط قطار المراحل التفاعلي (نظام اسطوانات المراحل السبعة المعتمدة)</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold">جاهز للاختيار</span>
                  </h4>
                  <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                    انقر على اسم أي لجنة في جدول اللجان أدناه لتشغيل شريط الاسطوانات وعرض مسار عملها خطوة بخطوة هنا.
                  </p>
                </div>
              </div>

              {allCommittees.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleSelectTrainCommittee(allCommittees[0])}
                  className="px-4 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-xl text-xs font-black shadow-lg shadow-cyan-600/30 transition-all flex items-center gap-1.5 shrink-0 active:scale-95"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>عرض أول لجنة ({allCommittees[0].name || allCommittees[0].subject})</span>
                </button>
              )}
            </div>
          )}
        </AnimatePresence>
      </div>

      {/* شريط البحث والفلترة الذكية */}
      <div className="bg-white/80 dark:bg-[#0a0f1c]/80 backdrop-blur-xl p-4 rounded-3xl border border-slate-200/60 dark:border-slate-800/60 shadow-md space-y-3 print:hidden">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="بحث برقم وتاريخ الأمر، اسم اللجنة، أسماء الرئيس والأعضاء، موضوع اللجنة، الهيأة أو الفرع، أسباب التأخير..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl pr-11 pl-4 py-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:border-cyan-500 shadow-inner"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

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

          <select
            value={activeSheetFilter}
            onChange={(e) => setActiveSheetFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 max-w-[200px]"
          >
            <option value="all">كافة الشيتات ({uniqueSheets.length})</option>
            {uniqueSheets.map((sh, idx) => (
              <option key={idx} value={sh.sheetName}>
                {sh.sheetName} ({sh.count})
              </option>
            ))}
          </select>
        </div>

        {/* أزرار التصفية السريعة */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/50 dark:border-slate-800/50">
          <span className="text-[11px] font-bold text-slate-400">تصفية سريعة:</span>

          <button
            onClick={() => {
              setOnlyIntegrity(!onlyIntegrity);
              setSmartCategory('all');
            }}
            className={`px-3 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              onlyIntegrity
                ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30'
                : 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 hover:bg-purple-500/20'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            قضايا النزاهة ({stats.integrity})
          </button>

          <button
            onClick={() => {
              setSmartCategory(smartCategory === 'shortages' ? 'all' : 'shortages');
              setOnlyIntegrity(false);
            }}
            className={`px-3 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              smartCategory === 'shortages'
                ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30'
                : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 hover:bg-amber-500/20'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            لجان النقوصات ({stats.shortages})
          </button>

          <button
            onClick={() => {
              setSmartCategory(smartCategory === 'transport' ? 'all' : 'transport');
              setOnlyIntegrity(false);
            }}
            className={`px-3 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              smartCategory === 'transport'
                ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30'
                : 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 hover:bg-sky-500/20'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            هيأة النقل ({stats.transport})
          </button>

          <button
            onClick={() => {
              setSmartCategory(smartCategory === 'gprs' ? 'all' : 'gprs');
              setOnlyIntegrity(false);
            }}
            className={`px-3 py-1 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              smartCategory === 'gprs'
                ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 hover:bg-rose-500/20'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            تعقب GPRS ({stats.gprs})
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
            المتأخرة فقط ({stats.delayed})
          </button>

          {(searchQuery || smartCategory !== 'all' || activeSheetFilter !== 'all' || statusFilter !== 'all' || entityFilter !== 'all' || typeFilter !== 'all' || onlyIntegrity || onlyDelayed) && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSmartCategory('all');
                setActiveSheetFilter('all');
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

      {/* ── نمط العرض: السجل المركزي الموحد (مكان واحد) أو تبويبات اللجان التحقيقية الدائمية وقضاياها ── */}
      <div className="flex flex-col sm:flex-row items-center gap-3 p-2 bg-gradient-to-r from-slate-900/90 via-slate-800/90 to-slate-900/90 rounded-3xl border border-slate-700/70 shadow-xl mb-4 print:hidden">
        <button
          type="button"
          onClick={() => setCommitteesViewMode('unified')}
          className={`flex-1 w-full py-3 px-5 rounded-2xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2.5 shadow-md ${
            committeesViewMode === 'unified'
              ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white ring-2 ring-cyan-400/50 shadow-cyan-600/30 scale-[1.01]'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Layers className="w-4 h-4 text-cyan-300" />
          <span>السجل المركزي الموحد لكافة اللجان (مكان واحد)</span>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-white/20 text-white font-mono font-bold">
            {allCommittees.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setCommitteesViewMode('permanent')}
          className={`flex-1 w-full py-3 px-5 rounded-2xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2.5 shadow-md ${
            committeesViewMode === 'permanent'
              ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white ring-2 ring-amber-400/50 shadow-amber-600/30 scale-[1.01]'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
          }`}
        >
          <Scale className="w-4 h-4 text-amber-300" />
          <span>اللجان التحقيقية الدائمية (تبويب لكل لجنة وبداخلها قضاياها)</span>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] bg-white/20 text-white font-mono font-bold">
            {permanentCommitteesList.length} لجان دائمية
          </span>
        </button>
      </div>

      {committeesViewMode === 'unified' ? (
        <>
      {/* ========================================================================= */}
      {/* شريط التحكم الثابت بالجدول: السلايد الأفقي + التكبير/التصغير وملاءمة الشاشة */}
      {/* هذا الشريط ثابت (Sticky) ليبقى مرئياً دائماً أثناء التمرير الصاعد والنازل */}
      {/* ========================================================================= */}
      <div className="sticky top-2 z-30 bg-white/95 dark:bg-[#070b14]/95 backdrop-blur-2xl p-3 sm:p-4 rounded-3xl border border-slate-200/80 dark:border-slate-800/80 shadow-2xl flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 print:hidden">
        {/* سلايد التمرير الأفقي بين الأعمدة الـ 14 */}
        <div className="flex-1 flex items-center gap-3 bg-slate-50 dark:bg-slate-900/90 p-2 px-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-inner">
          <div className="flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-200 shrink-0">
            <MoveHorizontal className="w-4 h-4 text-cyan-500" />
            <span>سلايد سحب الجدول:</span>
          </div>
          <button
            type="button"
            onClick={() => scrollStep('right')}
            title="تمرير يميناً (بداية الأعمدة)"
            className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          <div className="relative flex-1 flex items-center">
            <input
              type="range"
              min={0}
              max={100}
              value={scrollPercent}
              onChange={(e) => handleSliderChange(Number(e.target.value))}
              className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500 hover:accent-cyan-400 transition-all"
            />
          </div>
          <button
            type="button"
            onClick={() => scrollStep('left')}
            title="تمرير يساراً (نهاية الأعمدة)"
            className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="text-[11px] font-black text-cyan-600 dark:text-cyan-400 min-w-[35px] text-center font-mono">
            {Math.round(scrollPercent)}%
          </div>
        </div>

        {/* أدوات تكبير وتصغير الجدول وملاءمة الشاشة وملء الشاشة */}
        <div className="flex items-center justify-end gap-2 shrink-0 flex-wrap">
          <span className="text-xs font-black text-slate-500 dark:text-slate-400 hidden sm:inline">حجم العرض:</span>
          <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-900/90 p-1 rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setTableZoom((z) => Math.max(0.48, Number((z - 0.05).toFixed(2))));
                setIsFitToWidth(false);
              }}
              title="تصغير الجدول"
              className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-black transition-colors"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              title="إعادة ضبط الحجم الافتراضي (100%)"
              className="px-2 py-1 text-xs font-black text-slate-800 dark:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors font-mono"
            >
              {Math.round(tableZoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => {
                setTableZoom((z) => Math.min(1.35, Number((z + 0.05).toFixed(2))));
                setIsFitToWidth(false);
              }}
              title="تكبير الجدول"
              className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-black transition-colors"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          {/* زر ملاءمة عرض الشاشة التلقائي لكافة الأعمدة أو إلغاؤه */}
          <button
            type="button"
            onClick={handleToggleFitToWidth}
            className={`px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-1.5 transition-all shadow-sm border ${
              isFitToWidth || tableZoom < 0.98
                ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-600 dark:text-amber-400 border-amber-500/40'
                : 'bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border-cyan-500/30'
            }`}
            title={
              isFitToWidth || tableZoom < 0.98
                ? 'إلغاء ملاءمة العرض والرجوع للحجم الطبيعي 100%'
                : 'ملاءمة كامل الـ 14 عموداً ضمن عرض شاشتك الحالية دون الحاجة للتمرير'
            }
          >
            {isFitToWidth || tableZoom < 0.98 ? (
              <>
                <RotateCcw className="w-3.5 h-3.5 text-amber-500 animate-spin-once" />
                <span>إلغاء الملاءمة (100%)</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>ملاءمة عرض الشاشة</span>
              </>
            )}
          </button>

          {/* زر صريح لإلغاء الملاءمة إذا كان المقياس معدلاً */}
          {(isFitToWidth || tableZoom < 0.98) && (
            <button
              type="button"
              onClick={handleResetZoom}
              className="px-2.5 py-2 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-black flex items-center gap-1 transition-all"
              title="إلغاء ملاءمة العرض والعودة لـ 100%"
            >
              <X className="w-3.5 h-3.5" />
              <span>إلغاء</span>
            </button>
          )}

          {/* زر استعراض ملء الشاشة */}
          <button
            type="button"
            onClick={() => setIsFullscreenTable(!isFullscreenTable)}
            className={`px-3.5 py-2 rounded-2xl border text-xs font-black transition-all flex items-center gap-1.5 shadow-sm ${
              isFullscreenTable
                ? 'bg-rose-500 text-white border-rose-500 shadow-rose-500/30'
                : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
            }`}
            title={isFullscreenTable ? 'الخروج من وضع ملء الشاشة (ESC)' : 'استعراض الجدول بملء الشاشة'}
          >
            {isFullscreenTable ? (
              <>
                <Minimize2 className="w-4 h-4" />
                <span>خروج من ملء الشاشة</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-4 h-4" />
                <span>استعراض بملء الشاشة</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* جدول اللجان الرئيسي - الأعمدة الـ 14 المعتمدة في ملف "النظام الجديد لمتابعة اللجان" */}
      {/* يدعم السحب بالماوس (Drag-to-scroll) وترويسة ثابتة وأعمدة مريحة */}
      {/* ========================================================================= */}
      <div
        className={`bg-white/80 dark:bg-[#0a0f1c]/80 backdrop-blur-xl rounded-[2.5rem] border border-slate-200/70 dark:border-slate-800/70 shadow-2xl overflow-hidden transition-all print:hidden ${
          isFullscreenTable
            ? 'fixed inset-2 sm:inset-4 z-[300] bg-white dark:bg-[#070b14] backdrop-blur-3xl p-3 sm:p-5 flex flex-col justify-between shadow-[0_0_80px_rgba(0,0,0,0.85)] border-2 border-slate-700/80'
            : ''
        }`}
      >
        {/* شريط التحكم العلوي المدمج داخل نافذة ملء الشاشة لضمان وجود زر خروج واضح وبارز دائماً */}
        {isFullscreenTable && (
          <div className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-xl p-3 sm:p-4 mb-3 rounded-2xl border border-slate-700/80 shadow-2xl flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-white shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
                <Maximize2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-sm sm:text-base text-white flex items-center gap-2">
                  <span>استعراض جدول اللجان الشامل بملء الشاشة</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-mono border border-cyan-500/30">
                    14 عموداً معتمداً
                  </span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  يمكنك السحب بالماوس يميناً ويساراً، أو التكبير والتصغير وملاءمة العرض أو الضغط على زر الخروج
                </p>
              </div>
            </div>

            {/* أدوات السلايد والتكبير والخروج المباشر */}
            <div className="flex items-center gap-2 flex-wrap justify-end">
              {/* شريط السلايد المصغر */}
              <div className="flex items-center gap-2 bg-slate-800/90 px-3 py-1.5 rounded-xl border border-slate-700">
                <MoveHorizontal className="w-4 h-4 text-cyan-400" />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={scrollPercent}
                  onChange={(e) => handleSliderChange(Number(e.target.value))}
                  className="w-24 sm:w-36 h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                />
                <span className="text-xs font-mono font-black text-cyan-400">{Math.round(scrollPercent)}%</span>
              </div>

              {/* أزرار التكبير والتصغير */}
              <div className="flex items-center gap-1 bg-slate-800/90 p-1 rounded-xl border border-slate-700">
                <button
                  type="button"
                  onClick={() => {
                    setTableZoom((z) => Math.max(0.48, Number((z - 0.05).toFixed(2))));
                    setIsFitToWidth(false);
                  }}
                  title="تصغير"
                  className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-200"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleResetZoom}
                  title="إعادة ضبط 100%"
                  className="px-2 py-0.5 text-xs font-mono font-black text-white hover:bg-slate-700 rounded"
                >
                  {Math.round(tableZoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTableZoom((z) => Math.min(1.35, Number((z + 0.05).toFixed(2))));
                    setIsFitToWidth(false);
                  }}
                  title="تكبير"
                  className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-200"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>

              {/* ملاءمة الشاشة داخل وضع ملء الشاشة */}
              <button
                type="button"
                onClick={handleToggleFitToWidth}
                className={`px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all border ${
                  isFitToWidth || tableZoom < 0.98
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                    : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 hover:bg-cyan-500/30'
                }`}
                title={isFitToWidth || tableZoom < 0.98 ? 'إلغاء ملاءمة العرض والرجوع لـ 100%' : 'ملاءمة كامل الأعمدة للشاشة'}
              >
                {isFitToWidth || tableZoom < 0.98 ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
                    <span>إلغاء الملاءمة (100%)</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>ملاءمة عرض الشاشة</span>
                  </>
                )}
              </button>

              {/* زر خروج مميز جداً وكبير من ملء الشاشة */}
              <button
                type="button"
                onClick={() => {
                  setIsFullscreenTable(false);
                  showToast('تم الخروج من وضع ملء الشاشة', 'success');
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-rose-600/30 transition-all border border-rose-400 active:scale-95"
                title="الخروج من وضع ملء الشاشة (ESC)"
              >
                <Minimize2 className="w-4 h-4" />
                <span>خروج من ملء الشاشة (Esc)</span>
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div
          ref={tableContainerRef}
          onScroll={handleTableScroll}
          onMouseDown={handleMouseDown}
          onMouseLeave={handleMouseLeaveOrUp}
          onMouseUp={handleMouseLeaveOrUp}
          onMouseMove={handleMouseMove}
          className={`overflow-x-auto custom-scrollbar select-none ${isDraggingTable ? 'cursor-grabbing' : 'cursor-grab'}`}
          style={{ maxHeight: isFullscreenTable ? 'calc(100vh - 165px)' : '72vh' }}
        >
          <div style={{ zoom: tableZoom }}>
            <table className="w-full text-right text-xs sm:text-sm min-w-[2500px] border-collapse">
              <thead className="sticky top-0 z-20 bg-slate-900 text-white shadow-md border-b border-slate-800">
                <tr>
                  {/* 1. التسلسل */}
                  <th className="p-3.5 text-center font-black w-14 border-l border-slate-800">ت</th>
                  {/* 2. اسم اللجنة */}
                  <th className="p-3.5 font-black min-w-[260px] border-l border-slate-800">أسم اللجنة</th>
                  {/* 3. رقم الامر */}
                  <th className="p-3.5 font-black min-w-[130px] text-center border-l border-slate-800">رقم الامر</th>
                  {/* 4. تاريخ الامر */}
                  <th className="p-3.5 font-black min-w-[130px] text-center border-l border-slate-800">تاريخ الامر</th>
                  {/* 5. اسماء رئيس واعضاء اللجنة */}
                  <th className="p-3.5 font-black min-w-[280px] border-l border-slate-800">اسماء رئيس واعضاء اللجنة</th>
                  {/* 6. الموضوع ورقم كتاب الاحالة */}
                  <th className="p-3.5 font-black min-w-[320px] border-l border-slate-800">الموضوع ورقم كتاب الاحالة</th>
                  {/* 7. اجراءاتنا */}
                  <th className="p-3.5 font-black min-w-[220px] border-l border-slate-800">اجراءاتنا</th>
                  {/* 8. اجابات رؤوساء اللجان */}
                  <th className="p-3.5 font-black min-w-[220px] border-l border-slate-800">اجابات رؤوساء اللجان</th>
                  {/* 9. حالة اللجنة */}
                  <th className="p-3.5 font-black min-w-[130px] text-center border-l border-slate-800">حالة اللجنة</th>
                  {/* 10. رفع التوصيات الى الهيأة القانونية */}
                  <th className="p-3.5 font-black min-w-[180px] border-l border-slate-800">رفع التوصيات الى الهيأة القانونية</th>
                  {/* 11. المصادقة */}
                  <th className="p-3.5 font-black min-w-[150px] text-center border-l border-slate-800">المصادقة</th>
                  {/* 12. صدر الامر الاداري بالتوصيات */}
                  <th className="p-3.5 font-black min-w-[190px] text-center border-l border-slate-800">صدر الامر الاداري بالتوصيات</th>
                  {/* 13. ملاحظات */}
                  <th className="p-3.5 font-black min-w-[200px] border-l border-slate-800">ملاحظات</th>
                  {/* 14. اسم الهيأة او الفرع */}
                  <th className="p-3.5 font-black min-w-[170px] max-w-[220px] border-l border-slate-800">اسم الهيأة او الفرع</th>
                  {/* 15. اسم المدخل */}
                  <th className="p-3.5 font-black min-w-[160px] text-center border-l border-slate-800">اسم المدخل</th>
                  {/* 16. إجراءات */}
                  <th className="p-2 font-black w-20 min-w-[76px] max-w-[85px] text-center sticky left-0 bg-slate-900/95 backdrop-blur-sm z-30 shadow-[-4px_0_12px_rgba(0,0,0,0.3)] border-r border-slate-800">
                    إجراءات
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/50 font-bold bg-white dark:bg-[#070b14]">
                {currentRows.length === 0 ? (
                  <tr>
                    <td colSpan={16} className="p-16 text-center text-slate-400">
                      <AlertCircle className="w-10 h-10 mx-auto mb-3 text-slate-300 opacity-60" />
                      لا توجد لجان مطابقة لمعايير البحث والفلترة المحددة.
                    </td>
                  </tr>
                ) : (
                  currentRows.map((c, i) => {
                    const absoluteIndex = indexOfFirstRow + i + 1;
                    const normStatus = normalizeStatus(c.status || c.statusRaw, c);
                    const isDelayed = normStatus === 'متأخر';
                    const isDone = normStatus === 'منجز';
                    const isCancelled = normStatus === 'ملغاة';
                    const isIntegrity = isIntegrityCase(c);
                    const { directSubCases, relatedFromOther, totalCount } = getSubCasesForCommittee(c);
                    const isSlideExpanded = expandedOrderId === c.id;

                    const orderNo = c.orderNumber || (c.adminOrderNumberAndDate && c.adminOrderNumberAndDate.includes('في') ? c.adminOrderNumberAndDate.split('في')[0].trim() : (c.adminOrderNumber || c.adminOrderNumberAndDate || '-'));
                    const orderDt = c.orderDate || (c.adminOrderNumberAndDate && c.adminOrderNumberAndDate.includes('في') ? c.adminOrderNumberAndDate.split('في')[1].trim() : (c.adminOrderDate || '-'));
                    const rowWorkflow = getCommitteeWorkflow(c);

                    return (
                      <React.Fragment key={c.id || i}>
                        <tr
                          className={`hover:bg-cyan-50/40 dark:hover:bg-cyan-950/20 transition-colors border-b border-slate-200/40 dark:border-slate-800/40 ${
                            isDelayed ? 'bg-rose-50/30 dark:bg-rose-950/10' : ''
                          }`}
                        >
                          {/* 1. ت */}
                          <td className="p-3 text-center text-slate-500 font-black border-l border-slate-200/40 dark:border-slate-800/40 font-mono">
                            {c.seq || absoluteIndex}
                          </td>

                          {/* 2. أسم اللجنة */}
                          <td
                            onClick={() => handleSelectTrainCommittee(c)}
                            className={`p-3 whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-100 border-l border-slate-200/40 dark:border-slate-800/40 font-black cursor-pointer group/namecell transition-colors ${
                              trainCommittee?.id === c.id
                                ? 'bg-cyan-500/10 dark:bg-cyan-500/20 ring-2 ring-inset ring-cyan-500'
                                : 'hover:bg-cyan-50/60 dark:hover:bg-cyan-950/40'
                            }`}
                            title="انقر لتشغيل وعرض قطار المراحل التفاعلي لهذه اللجنة أعلاه"
                          >
                            <div className="flex items-start justify-between gap-1">
                              <span className="group-hover:text-cyan-600 dark:group-hover:text-cyan-300 transition-colors">
                                {c.name || c.subject || '-'}
                              </span>
                              {trainCommittee?.id === c.id && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-cyan-600 dark:text-cyan-400 bg-cyan-100 dark:bg-cyan-900/60 px-1.5 py-0.5 rounded-md shrink-0">
                                  <Zap className="w-2.5 h-2.5" />
                                  معروض
                                </span>
                              )}
                            </div>

                            {/* شارات الشيت والتصنيف الفئوي */}
                            <div className="flex flex-wrap items-center gap-1 mt-1.5">
                              {c.sheetName && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
                                  <Layers className="w-2.5 h-2.5" />
                                  {c.sheetName}
                                </span>
                              )}
                              {c.categoryLabel && c.categoryLabel !== c.sheetName && (
                                <span className="inline-block px-1.5 py-0.5 rounded-lg text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                                  {c.categoryLabel}
                                </span>
                              )}
                              {isIntegrity && !c.sheetName?.includes('نزاهة') && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-800">
                                  <ShieldAlert className="w-3 h-3" />
                                  قضية نزاهة
                                </span>
                              )}
                            </div>
                          </td>

                          {/* 3. رقم الامر + زر السلايد */}
                          <td className="p-3 text-center text-slate-800 dark:text-slate-100 font-bold border-l border-slate-200/40 dark:border-slate-800/40">
                            <div className="font-black text-cyan-600 dark:text-cyan-400 font-mono">
                              {orderNo}
                            </div>
                            <div className="mt-1.5 flex justify-center">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedOrderId(isSlideExpanded ? null : (c.id || `idx_${i}`));
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black border transition-all shadow-sm ${
                                  isSlideExpanded
                                    ? 'bg-cyan-600 text-white border-cyan-500 shadow-cyan-600/30 ring-2 ring-cyan-400/50'
                                    : totalCount > 0
                                    ? 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-700 dark:text-cyan-300 border-cyan-500/40'
                                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                                }`}
                                title="فتح السلايد الداخلي للقضايا المشتقة"
                              >
                                <Sliders className="w-3 h-3 text-cyan-500" />
                                <span>السلايد ({totalCount})</span>
                                {isSlideExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                              </button>
                            </div>
                          </td>

                          {/* 4. تاريخ الامر */}
                          <td className="p-3 text-center text-slate-700 dark:text-slate-300 font-bold border-l border-slate-200/40 dark:border-slate-800/40 font-mono text-xs">
                            {orderDt}
                          </td>

                          {/* 5. اسماء رئيس واعضاء اللجنة */}
                          <td className="p-3 whitespace-pre-wrap leading-relaxed text-slate-700 dark:text-slate-200 border-l border-slate-200/40 dark:border-slate-800/40">
                            {c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : '-')}
                          </td>

                          {/* 6. الموضوع ورقم كتاب الاحالة */}
                          <td className="p-3 whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-100 border-l border-slate-200/40 dark:border-slate-800/40">
                            {c.subject || c.name || c.issues || '-'}
                          </td>

                          {/* 7. اجراءاتنا */}
                          <td className="p-3 whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-200 border-l border-slate-200/40 dark:border-slate-800/40">
                            {c.followupInquiries || '-'}
                          </td>

                          {/* 8. اجابات رؤوساء اللجان */}
                          <td className="p-3 whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-200 border-l border-slate-200/40 dark:border-slate-800/40">
                            {c.headResponse || '-'}
                          </td>

                          {/* 9. حالة اللجنة */}
                          <td className="p-3 text-center border-l border-slate-200/40 dark:border-slate-800/40">
                            <span
                              className={`inline-block px-3 py-1 rounded-xl text-xs font-black shadow-sm ${
                                isDone
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                                  : isDelayed
                                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800 animate-pulse'
                                  : isCancelled
                                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-400 dark:border-slate-700'
                                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                              }`}
                            >
                              {isCancelled ? 'ملغاة' : isDone ? 'منجز' : (c.status || c.statusRaw || 'مستمر')}
                            </span>
                          </td>

                          {/* 10. رفع التوصيات الى الهيأة القانونية */}
                          <td className="p-3 whitespace-pre-wrap text-slate-700 dark:text-slate-200 border-l border-slate-200/40 dark:border-slate-800/40">
                            {c.legalRecommendations || '-'}
                          </td>

                          {/* 11. المصادقة */}
                          <td className="p-3 text-center text-slate-700 dark:text-slate-200 border-l border-slate-200/40 dark:border-slate-800/40">
                            {c.dgApproval || '-'}
                          </td>

                          {/* 12. صدر الامر الاداري بالتوصيات */}
                          <td className="p-3 whitespace-pre-wrap text-center text-slate-700 dark:text-slate-200 border-l border-slate-200/40 dark:border-slate-800/40">
                            {c.orderIssued ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-black bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                                <Stamp className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                <span>{c.orderIssued}</span>
                              </span>
                            ) : (
                              <span className="text-slate-400 font-medium text-xs">-</span>
                            )}
                          </td>

                          {/* 13. ملاحظات */}
                          <td className="p-3 whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-200 border-l border-slate-200/40 dark:border-slate-800/40">
                            {c.notes || c.delayReasons || '-'}
                          </td>

                          {/* 14. اسم الهيأة او الفرع */}
                          <td className="p-3 text-slate-700 dark:text-slate-300 font-bold border-l border-slate-200/40 dark:border-slate-800/40 min-w-[170px] max-w-[220px]">
                            <div className="flex items-start gap-1.5 whitespace-normal break-words leading-relaxed text-xs sm:text-sm">
                              <Building className="w-3.5 h-3.5 text-cyan-500/70 shrink-0 mt-0.5" />
                              <span>{getSafeWorkplace(c)}</span>
                            </div>
                          </td>

                          {/* 15. اسم المدخل */}
                          <td className="p-3 text-center border-l border-slate-200/40 dark:border-slate-800/40 text-xs font-bold text-slate-700 dark:text-slate-300 min-w-[160px]">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 shadow-xs">
                              <User className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                              <span className="truncate max-w-[130px]" title={c.dataEntryName || c.createdByName || c.createdBy || c.updatedByName || 'مدخل بيانات النظام'}>
                                {c.dataEntryName || c.createdByName || c.createdBy || c.updatedByName || 'مدخل بيانات النظام'}
                              </span>
                            </div>
                          </td>

                          {/* 16. إجراءات (ترتيب عمودي طولي مريح وأنيق ومضغوط) */}
                          <td className="p-2 text-center sticky left-0 bg-white/95 dark:bg-[#070b14]/95 backdrop-blur-sm z-10 shadow-[-4px_0_12px_rgba(0,0,0,0.12)] border-r border-slate-200/60 dark:border-slate-800/60 w-20 min-w-[76px] max-w-[85px]">
                            <div className="inline-grid grid-cols-2 gap-1 p-1 bg-slate-100/80 dark:bg-slate-900/80 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
                              {/* 1. عرض التفاصيل الكاملة */}
                              <button
                                type="button"
                                onClick={() => setSelectedDetail(c)}
                                className="w-7 h-7 flex items-center justify-center bg-cyan-500/10 hover:bg-cyan-500 text-cyan-600 dark:text-cyan-400 hover:text-white rounded-lg border border-cyan-500/20 transition-all hover:scale-105 active:scale-95 shadow-xs"
                                title="عرض كافة التفاصيل والـ 14 حقلاً للجنة"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>

                              {/* 2. تتبع مسار الإنجاز والمراحل الستة (شريط قطار الاسطوانات) */}
                              <button
                                type="button"
                                onClick={() => handleSelectTrainCommittee(c)}
                                className="w-7 h-7 flex items-center justify-center bg-cyan-500/10 hover:bg-cyan-500 text-cyan-600 dark:text-cyan-400 hover:text-white rounded-lg border border-cyan-500/20 transition-all hover:scale-105 active:scale-95 shadow-xs"
                                title="عرض قطار مراحل اللجنة في الشريط التفاعلي أعلى الجدول"
                              >
                                <GitCommit className="w-3.5 h-3.5" />
                              </button>

                              {/* 2. تعديل بيانات اللجنة */}
                              {canEditComms ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingItem(c);
                                    setShowCommitteeForm(true);
                                  }}
                                  className="w-7 h-7 flex items-center justify-center bg-blue-500/10 hover:bg-blue-600 text-blue-600 dark:text-blue-400 hover:text-white rounded-lg border border-blue-500/20 transition-all hover:scale-105 active:scale-95 shadow-xs"
                                  title="تعديل بيانات اللجنة"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <div className="w-7 h-7" />
                              )}

                              {/* 3. كتاب مخاطبة دوري (كل 10 أيام) */}
                              <button
                                type="button"
                                onClick={() => setSelectedLetterItem(c)}
                                className="w-7 h-7 flex items-center justify-center bg-amber-500/10 hover:bg-amber-600 text-amber-600 dark:text-amber-400 hover:text-white rounded-lg border border-amber-500/20 transition-all hover:scale-105 active:scale-95 shadow-xs"
                                title="توليد كتاب مخاطبة رسمي لرئيس اللجنة (دوري كل 10 أيام)"
                              >
                                <FileText className="w-3.5 h-3.5" />
                              </button>

                              {/* 4. فتح السلايد الجانبي */}
                              <button
                                type="button"
                                onClick={() => setSlideDrawerItem(c)}
                                className="w-7 h-7 flex items-center justify-center bg-indigo-500/10 hover:bg-indigo-600 text-indigo-600 dark:text-indigo-400 hover:text-white rounded-lg border border-indigo-500/20 transition-all hover:scale-105 active:scale-95 shadow-xs"
                                title="فتح السلايد الجانبي للجنة"
                              >
                                <Sliders className="w-3.5 h-3.5" />
                              </button>

                              {/* 5. إضافة قضية مشتقة */}
                              <button
                                type="button"
                                onClick={() => {
                                  setSubCaseModalCommittee(c);
                                  setEditingSubCase(null);
                                }}
                                className={`h-7 flex items-center justify-center bg-emerald-500/10 hover:bg-emerald-600 text-emerald-600 dark:text-emerald-400 hover:text-white rounded-lg border border-emerald-500/20 transition-all hover:scale-105 active:scale-95 shadow-xs ${
                                  isProgrammer && c.id ? 'w-7' : 'col-span-2 w-full gap-1 px-1'
                                }`}
                                title="إضافة قضية خاصة أو مشتقة تابعة لهذه اللجنة"
                              >
                                <PlusCircle className="w-3.5 h-3.5" />
                                {(!isProgrammer || !c.id) && <span className="text-[10px] font-black">قضية</span>}
                              </button>

                              {/* 6. حذف اللجنة (صلاحية المبرمج فقط) */}
                              {isProgrammer && c.id && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    globalShowConfirm(`هل أنت متأكد من حذف اللجنة "${c.name || c.subject}" نهائياً من النظام؟\n(هذه الصلاحية خاصة بالمبرمج فقط)`, async () => {
                                      await deleteDoc(doc(db, 'committees', c.id!));
                                      await logActivity(
                                        dbUser || user,
                                        'حذف لجنة',
                                        `قام المبرمج بحذف اللجنة (${c.name || c.subject}) برقم أمر ${c.orderNumber || '-'} لجهة ${c.workplace || '-'}`,
                                        { committeeId: c.id, workplace: c.workplace }
                                      );
                                      showToast('تم حذف اللجنة بنجاح', 'success');
                                    });
                                  }}
                                  className="w-7 h-7 flex items-center justify-center bg-rose-500/10 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white rounded-lg border border-rose-500/20 transition-all hover:scale-105 active:scale-95 shadow-xs"
                                  title="حذف اللجنة (صلاحية المبرمج فقط)"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>

                        {/* ========================================================================= */}
                        {/* السلايد الداخلي: القضايا المشتقة التابعة للجنة تنزل مباشرة أسفل السطر */}
                        {/* ========================================================================= */}
                        {isSlideExpanded && (
                          <tr key={`slide-row-${c.id || i}`} className="bg-slate-100/95 dark:bg-slate-900/95 border-y-2 border-cyan-500/50">
                            <td colSpan={16} className="p-4 sm:p-6">
                              <div className="bg-white dark:bg-[#070b14] rounded-3xl p-5 border border-cyan-500/30 shadow-2xl space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 gap-3">
                                  <div className="flex items-center gap-3">
                                    <span className="p-2.5 bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 rounded-2xl border border-cyan-500/30">
                                      <Sliders className="w-5 h-5" />
                                    </span>
                                    <div>
                                      <h4 className="text-base font-black text-slate-800 dark:text-white flex items-center gap-2">
                                        <span>السلايد الداخلي للقضايا المشتقة: {c.adminOrderNumberAndDate || c.name}</span>
                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30">
                                          {totalCount} قضايا
                                        </span>
                                      </h4>
                                      <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-0.5">
                                        رئيس اللجنة: <span className="text-slate-700 dark:text-slate-200 font-black">{c.headName || 'غير محدد'}</span> | الهيأة: {getSafeWorkplace(c)}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSubCaseModalCommittee(c);
                                        setEditingSubCase(null);
                                      }}
                                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black rounded-xl shadow-md shadow-emerald-600/20 flex items-center gap-1.5 transition-all"
                                    >
                                      <PlusCircle className="w-4 h-4" />
                                      <span>+ إضافة قضية مشتقة جديدة</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setActionModalItem(c)}
                                      className="px-3.5 py-2 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-black rounded-xl shadow-md shadow-cyan-600/20 flex items-center gap-1.5 transition-all"
                                    >
                                      <BookmarkCheck className="w-4 h-4" />
                                      <span>إضافة إجراء متابعة</span>
                                    </button>
                                  </div>
                                </div>

                                {/* قائمة القضايا المشتقة والمرتبطة بالأمر بتفاصيل كاملة مثل اللجنة */}
                                {totalCount === 0 ? (
                                  <div className="p-8 text-center bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 text-slate-400">
                                    <FolderPlus className="w-8 h-8 mx-auto mb-2 opacity-50 text-cyan-500" />
                                    <p className="text-xs font-bold">لا توجد قضايا مشتقة مسجلة لهذه اللجنة حالياً.</p>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSubCaseModalCommittee(c);
                                        setEditingSubCase(null);
                                      }}
                                      className="mt-2 text-xs font-black text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      إدراج أول قضية خاصة بهذه اللجنة الآن
                                    </button>
                                  </div>
                                ) : (
                                  <div className="space-y-4">
                                    {/* 1. القضايا المشتقة المباشرة */}
                                    {directSubCases.map((sc, scIdx) => renderDetailedCaseCard(sc, scIdx, true, c))}

                                    {/* 2. القضايا المرتبطة عبر نفس الأمر الإداري إن وجدت */}
                                    {relatedFromOther.map((rc, rcIdx) => renderDetailedCaseCard(rc, directSubCases.length + rcIdx, false, c))}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* شريط ترقيم الصفحات والعدد */}
        <div className="p-4 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-col sm:flex-row justify-between items-center gap-3 bg-slate-50/80 dark:bg-slate-900/80">
          <div className="text-xs font-bold text-slate-500">
            عرض {Math.min(filteredCommittees.length, indexOfFirstRow + 1)} - {Math.min(filteredCommittees.length, indexOfLastRow)} من إجمالي {filteredCommittees.length} لجنة مسجلة
          </div>

          <div className="flex items-center gap-2">
            <select
              value={rowsPerPage}
              onChange={(e) => setRowsPerPage(Number(e.target.value))}
              className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1 text-xs font-bold text-slate-800 dark:text-white"
            >
              <option value={15}>15 بالصفحة</option>
              <option value={20}>20 بالصفحة</option>
              <option value={50}>50 بالصفحة</option>
              <option value={100}>100 بالصفحة</option>
              <option value={300}>عرض الكل</option>
            </select>

            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="text-xs font-black px-2">
              صفحة {currentPage} من {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
        </>
      ) : (
        /* ── منظومة اللجان التحقيقية الدائمية وقضاياها (تبويب لكل لجنة وبداخلها قضاياها) ── */
        <div className="bg-white/80 dark:bg-[#0a0f1c]/80 backdrop-blur-xl rounded-[2.5rem] p-6 shadow-xl border border-amber-500/30 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200/60 dark:border-slate-800/60">
            <div>
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  <Scale className="w-5 h-5" />
                </span>
                <h3 className="text-xl font-black text-slate-800 dark:text-white">
                  منظومة اللجان التحقيقية الدائمية وقضاياها
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-1">
                تبويب مخصص لكل لجنة دائمية يحوي كافة القضايا المحالة إليها • مقر الفرع أو الهيأة يتبع رئيس اللجنة أصولياً
              </p>
            </div>

            <div className="flex items-center gap-2">
              {canEditComms && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(null);
                    setShowCommitteeForm(true);
                  }}
                  className="px-4 py-2 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md shadow-amber-600/20"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة لجنة دائمية جديدة</span>
                </button>
              )}
            </div>
          </div>

          {/* تبويبات اللجان الدائمية (Pills Bar) */}
          <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar pb-2 pt-1">
            <button
              type="button"
              onClick={() => setSelectedPermanentKey('all')}
              className={`px-4 py-2.5 rounded-2xl text-xs font-black whitespace-nowrap transition-all flex items-center gap-2 shrink-0 ${
                selectedPermanentKey === 'all'
                  ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-md shadow-amber-500/30 ring-2 ring-amber-400/50'
                  : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <span>كافة اللجان الدائمية</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                selectedPermanentKey === 'all' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
              }`}>
                {permanentCommitteesList.reduce((acc, p) => acc + p.cases.length, 0)} قضية
              </span>
            </button>

            {permanentCommitteesList.map((perm) => {
              const isSelected = selectedPermanentKey === perm.key;
              return (
                <button
                  key={perm.key}
                  type="button"
                  onClick={() => setSelectedPermanentKey(perm.key)}
                  className={`px-4 py-2.5 rounded-2xl text-xs font-black whitespace-nowrap transition-all flex items-center gap-2 shrink-0 ${
                    isSelected
                      ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-md shadow-amber-500/30 ring-2 ring-amber-400/50 scale-[1.02]'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                  <span>{perm.title}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                  }`}>
                    {perm.cases.length}
                  </span>
                </button>
              );
            })}
          </div>

          {/* محتوى اللجنة الدائمية المحددة أو الكل */}
          {(() => {
            const displayedGroups = selectedPermanentKey === 'all'
              ? permanentCommitteesList
              : permanentCommitteesList.filter(p => p.key === selectedPermanentKey);

            if (displayedGroups.length === 0) {
              return (
                <div className="text-center py-12 text-slate-400 font-bold">
                  لا توجد لجان دائمية مسجلة مطابقة للاختيار
                </div>
              );
            }

            return (
              <div className="space-y-6">
                {displayedGroups.map((group) => {
                  return (
                    <div
                      key={group.key}
                      className="rounded-3xl border border-amber-500/30 bg-gradient-to-b from-slate-900/40 to-slate-950/40 p-5 shadow-lg space-y-4"
                    >
                      {/* ترويسة اللجنة الدائمية */}
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-800">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/40">
                              لجنة تحقيقية دائمية
                            </span>
                            <h4 className="text-base font-black text-white">{group.title}</h4>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 mt-1.5 font-medium">
                            <div>
                              <span className="text-slate-400">رئيس اللجنة:</span>{' '}
                              <span className="font-bold text-amber-300">{group.headName}</span>
                            </div>
                            <div>
                              <span className="text-slate-400">مقر الفرع / الهيأة:</span>{' '}
                              <span className="font-bold text-cyan-300">{group.entity}</span>
                            </div>
                            <div>
                              <span className="text-slate-400">أمر التشكيل:</span>{' '}
                              <span className="font-mono text-white">{group.orderNo} {group.orderDate !== '-' ? `في ${group.orderDate}` : ''}</span>
                            </div>
                            <div>
                              <span className="text-slate-400">عدد القضايا:</span>{' '}
                              <span className="font-bold text-emerald-400 font-mono">{group.cases.length} قضية</span>
                            </div>
                          </div>
                        </div>

                        {canEditComms && (
                          <button
                            type="button"
                            onClick={() => {
                              const parentComm = group.cases[0];
                              if (parentComm) {
                                setSubCaseModalCommittee(parentComm);
                                setEditingSubCase(null);
                              } else {
                                setEditingItem(null);
                                setShowCommitteeForm(true);
                              }
                            }}
                            className="px-3.5 py-1.5 rounded-xl bg-cyan-600/20 hover:bg-cyan-600 text-cyan-300 hover:text-white border border-cyan-500/30 text-xs font-black flex items-center gap-1.5 transition-all self-start md:self-center"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة قضية لهذه اللجنة</span>
                          </button>
                        )}
                      </div>

                      {/* جدول القضايا التابعة لهذه اللجنة الدائمية */}
                      <div className="overflow-x-auto rounded-2xl border border-slate-800">
                        <table className="w-full text-right text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-900/90 text-slate-300 border-b border-slate-800">
                              <th className="py-2.5 px-3 font-black text-center w-12">ت</th>
                              <th className="py-2.5 px-3 font-black min-w-[280px]">موضوع القضية والمحور التحقيقي</th>
                              <th className="py-2.5 px-3 font-black text-center min-w-[130px]">الأمر / الإحالة</th>
                              <th className="py-2.5 px-3 font-black text-center min-w-[110px]">موقف التحقيق</th>
                              <th className="py-2.5 px-3 font-black min-w-[220px]">إجابة رئيس اللجنة</th>
                              <th className="py-2.5 px-3 font-black min-w-[200px]">التوصيات والمصادقة</th>
                              <th className="py-2.5 px-3 font-black text-center min-w-[150px]">الإجراءات</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/80 bg-slate-950/40">
                            {group.cases.map((cItem, cIdx) => {
                              const isNonResp = isNonResponseText(cItem.headResponse);
                              const isDone = cItem.status === 'منجز' || cItem.status === 'مكتمل';
                              const elapsed = getElapsedDaysSinceAdded(cItem);

                              return (
                                <tr key={cItem.id || cIdx} className="hover:bg-slate-800/40 transition-colors">
                                  <td className="py-2.5 px-3 text-center font-bold text-slate-400 font-mono">
                                    {cIdx + 1}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <div className="font-bold text-white line-clamp-2">
                                      {cItem.subject || cItem.name || 'قضية تحقيقية'}
                                    </div>
                                    <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400">
                                      <span className="font-mono text-amber-300">⏱️ {elapsed.text}</span>
                                      {cItem.commDuration && <span>• المدة: {cItem.commDuration}</span>}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 text-center font-mono text-slate-300">
                                    <div>{cItem.adminOrderNumber || cItem.orderNumber || '-'}</div>
                                    <div className="text-[10px] text-slate-500">{cItem.adminOrderDate || cItem.orderDate || ''}</div>
                                  </td>
                                  <td className="py-2.5 px-3 text-center">
                                    <span className={`inline-block px-2.5 py-1 rounded-xl text-[10px] font-black ${
                                      isDone
                                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                        : cItem.status === 'متأخر'
                                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                    }`}>
                                      {cItem.status || 'مستمر'}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3">
                                    {isNonResp ? (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-lg">
                                        <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
                                        <span>{cItem.headResponse && cItem.headResponse.trim() !== '-' ? cItem.headResponse : 'عدم الإجابة (بانتظار الإجابة)'}</span>
                                      </span>
                                    ) : (
                                      <span className="text-slate-300 line-clamp-2">{cItem.headResponse}</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-300">
                                    <div className="line-clamp-2">{cItem.legalRecommendations || cItem.dgApproval || '-'}</div>
                                  </td>
                                  <td className="py-2.5 px-3 text-center">
                                    <div className="flex items-center justify-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleSelectTrainCommittee(cItem)}
                                        className="p-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600 text-cyan-300 hover:text-white border border-cyan-500/30 transition-all"
                                        title="عرض مسار هذه القضية بالقطار"
                                      >
                                        <GitCommit className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setSelectedDetail(cItem)}
                                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all"
                                        title="عرض البطاقة التفصيلية"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                      </button>
                                      {canEditComms && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingItem(cItem);
                                            setShowCommitteeForm(true);
                                          }}
                                          className="p-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600 text-blue-300 hover:text-white border border-blue-500/30 transition-all"
                                          title="تعديل القضية"
                                        >
                                          <Edit className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* ========================================================================= */}
      {/* نافذة تقرير الرقابة المالية الرسمي (8 حقول) مع شهر التوقيع التلقائي */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {showAuditModal && (
          <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
              <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-3 bg-slate-50 dark:bg-slate-950/60">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 bg-indigo-600 text-white rounded-2xl shadow-md shadow-indigo-600/30">
                    <FileText className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-800 dark:text-white">
                      مذكرة إعداد موقف - اللجان التحقيقية
                    </h3>
                    <p className="text-xs text-slate-500 font-bold">
                      كتاب رسمي موجه إلى هيأة الشؤون المالية بموجب الـ 8 أعمدة الخاصة بديوان الرقابة المالية
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => exportOfficialAuditDocx(filteredCommittees)}
                    className="px-3.5 py-2 bg-blue-700 hover:bg-blue-600 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-blue-700/20 active:scale-95"
                    title="تحميل الكتاب الرسمي بصيغة Word (.docx) مع شهر التوقيع المحدث تلقائياً"
                  >
                    <FileText className="w-4 h-4" />
                    تحميل Word (.docx)
                  </button>
                  <button
                    onClick={() => exportFinancialAuditXlsx(filteredCommittees)}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-md active:scale-95"
                    title="تصدير جدول الـ 8 أعمدة بصيغة إكسل"
                  >
                    <Download className="w-4 h-4" />
                    تصدير إكسل
                  </button>
                  <button
                    onClick={() => printFinancialAuditReport(filteredCommittees)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-xs flex items-center gap-1.5 transition-all shadow-md shadow-indigo-600/20 active:scale-95"
                    title="معاينة وطباعة الكتاب الرسمي"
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

              {/* محتوى الكتاب الرسمي المطابق 100% للملف المعتمد */}
              <div className="p-6 sm:p-8 overflow-y-auto custom-scrollbar space-y-6 bg-white text-slate-900 font-sans" dir="rtl">
                {/* 1. Official Top Header (الترويسة الرسمية واللوغو) - 3 columns */}
                <div className="w-full flex justify-between items-center border-b-2 border-slate-800 pb-3 mb-5">
                  <div className="w-[35%] text-right font-black text-xs sm:text-sm text-slate-900 leading-relaxed">
                    <div>وزارة النفط</div>
                    <div>شركة توزيع المنتجات النفطية</div>
                    <div>قسم التنسيق والمتابعة المركزي</div>
                  </div>

                  <div className="w-[30%] flex justify-center items-center">
                    <img 
                      src={OPDC_LOGO_DATA_URL} 
                      alt="شعار شركة توزيع المنتجات النفطية" 
                      style={{ width: '70px', height: '70px', objectFit: 'contain' }}
                      className="mx-auto" 
                    />
                  </div>

                  <div className="w-[35%] text-left font-black text-xs sm:text-sm text-slate-900 leading-relaxed">
                    <div>العدد: </div>
                    <div>التاريخ: &nbsp;&nbsp;&nbsp;&nbsp; / &nbsp;&nbsp;&nbsp;&nbsp; / 2026</div>
                  </div>
                </div>

                {/* 2. Addressee, Subject & Salutation */}
                <div className="text-center font-black text-base sm:text-lg text-slate-900 mb-1.5">
                  السيد المدير العام المحترم
                </div>

                <div className="text-center font-black text-sm sm:text-base text-slate-900 mb-4">
                  <span className="border-b-2 border-slate-900 pb-1 px-4 inline-block">
                    م/ موقف اللجان التحقيقية والقضايا الإدارية (2026)
                  </span>
                </div>

                <div className="text-right font-black text-sm sm:text-base text-slate-900 mb-2">
                  تحية طيبة..
                </div>

                <div className="text-xs sm:text-sm font-semibold leading-relaxed text-justify text-slate-900 mb-3">
                  نرفق لسيادتكم خلاصة مؤشرات موقف اللجان التحقيقية والدائمية ولجان النزاهة والقضايا الإدارية في شركتنا لعام 2026 وموقف إنجازها، والمبينة تفاصيلها في الجدول أدناه:
                </div>

                {/* شريط الإحصائيات الموجز */}
                <div className="flex flex-wrap items-center gap-3 bg-slate-50 border border-slate-300 p-2.5 rounded-lg text-xs font-bold text-slate-800 mb-3">
                  <div><strong>إجمالي اللجان والقضايا:</strong> {filteredCommittees.length}</div>
                  <div><strong>المنجزة:</strong> <span className="text-emerald-700">{filteredCommittees.filter(c => (c.status || '').includes('منجز')).length}</span></div>
                  <div><strong>قيد الإجراء:</strong> <span className="text-amber-700">{filteredCommittees.filter(c => !(c.status || '').includes('منجز') && !(c.status || '').includes('ملغ')).length}</span></div>
                  <div><strong>متأخرة:</strong> <span className="text-rose-700">{filteredCommittees.filter(c => (c.status || '').includes('متأخر') || (c.status || '').includes('متاخر')).length}</span></div>
                  <div><strong>لجان وقضايا النزاهة:</strong> {filteredCommittees.filter(c => (c.type || '').includes('نزاهة') || (c.subject || '').includes('نزاهة')).length}</div>
                  <div><strong>قيد المصادقة:</strong> {filteredCommittees.filter(c => (c.status || '').includes('مصادقة') || (c.dgApproval || '').includes('انتظار')).length}</div>
                </div>

                <table className="w-full text-xs border-collapse border border-black text-right">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900 font-black">
                      <th className="border border-black p-2 text-center w-8">ت</th>
                      <th className="border border-black p-2 w-48">اسم اللجنة</th>
                      <th className="border border-black p-2 w-28 text-center">رقم وتاريخ أمر تشكيلها</th>
                      <th className="border border-black p-2 w-24 text-center">نوع اللجنة (تحقيقية / تدقيقية)</th>
                      <th className="border border-black p-2">موضوع اللجنة (المهام المكلفة بها)</th>
                      <th className="border border-black p-2 w-24 text-center">حالة اللجنة (منجزة/مستمرة/متأخرة)</th>
                      <th className="border border-black p-2 w-24 text-center">تاريخ تقرير انجاز عمل اللجنة</th>
                      <th className="border border-black p-2 w-28 text-center">أسباب التأخير</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCommittees.map((c, idx) => (
                      <tr key={idx} className="border border-black hover:bg-slate-50">
                        <td className="border border-black p-1.5 text-center font-bold">{c.seq || idx + 1}</td>
                        <td className="border border-black p-1.5 whitespace-pre-wrap">{c.headAndMembers || '-'}</td>
                        <td className="border border-black p-1.5 text-center font-mono">{c.adminOrderNumberAndDate || '-'}</td>
                        <td className="border border-black p-1.5 text-center">{c.type || 'تحقيقية'}</td>
                        <td className="border border-black p-1.5 whitespace-pre-wrap">{c.subject || c.name || '-'}</td>
                        <td className={`border border-black p-1.5 text-center font-black ${
                          (c.status || '').includes('منجز') ? 'text-emerald-700' : (c.status || '').includes('متأخر') ? 'text-rose-700' : 'text-amber-800'
                        }`}>
                          {c.status || 'مستمر'}
                        </td>
                        <td className="border border-black p-1.5 text-center font-mono">{c.completionReportDate || '-'}</td>
                        <td className="border border-black p-1.5 whitespace-pre-wrap">{c.delayReasons || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Closing Line */}
                <div className="text-center font-black text-sm sm:text-base text-slate-900 mt-4 mb-3">
                  للتفضل بالاطلاع.... مع وافر الاحترام.
                </div>

                {/* 3. Attachments & Department Director Signature Block */}
                <div className="w-full flex justify-between items-start mt-6 mb-7">
                  <div className="text-right font-black text-xs sm:text-sm text-slate-900">
                    المرفقات: موقف تفصيلي
                  </div>

                  <div className="flex justify-start">
                    <div className="w-60 text-center font-black text-slate-900">
                      <div className="text-sm sm:text-base">علي صباح حسن</div>
                      <div className="text-xs sm:text-sm text-slate-800 mt-0.5">مدير قسم التنسيق والمتابعة المركزي</div>
                      <div className="text-xs font-bold text-slate-600 mt-1">
                        &nbsp;&nbsp;&nbsp;&nbsp; / {String(new Date().getMonth() + 1).padStart(2, '0')} / {new Date().getFullYear()}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 4. Fixed Official Footer (نسخة منه الى:) */}
                <div className="border-t border-slate-300 pt-2.5 text-right text-xs leading-relaxed text-slate-800 space-y-1">
                  <div className="font-black text-slate-900">نسخة منه الى:</div>
                  <div>- مكتب السيد المعاون (الاستاذ فلاح الزاملي) / للتفضل بالاطلاع ...................... مع وافر الاحترام.</div>
                  <div>- شعبة متابعة المركزية / للمتابعة......................................................................... لطفا</div>
                  <div>- شعبة متابعة الغربية / للمتابعة........................................................................... لطفا</div>
                  <div>- شعبة متابعة الجنوبية / للمتابعة......................................................................... لطفا</div>
                  <div>- شعبة متابعة الفرات الاوسط / للمتابعة.................................................................. لطفا</div>
                  <div>- شعبة الإدارة والحاسبة / للحفظ والارشفة .............................................................. لطفاً</div>
                  <div>- شعبة المتابعة اللوجستية / للمتابعة ...................................................................... لطفاً</div>
                </div>

                <div className="pt-3 border-t-2 border-black flex justify-between items-center text-[10px] sm:text-[11px] font-bold text-slate-700">
                  <div>Doc. No. IMS/04/F2 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Revision No.: 01 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Revision Date : 2026</div>
                  <div>شعبة المتابعة اللوجستية / قسم التنسيق والمتابعة المركزي</div>
                </div>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* نافذة إضافة / تعديل قضية مشتقة تابعة للجنة (SubCase Modal) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {subCaseModalCommittee && (
          <div className="fixed inset-0 z-[270] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-950/60">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 bg-emerald-600 text-white rounded-2xl shadow-md shadow-emerald-600/30">
                    <PlusCircle className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-800 dark:text-white">
                      {editingSubCase ? 'تعديل قضية مشتقة' : 'إضافة قضية خاصة / مشتقة تابعة للجنة'}
                    </h3>
                    <p className="text-xs text-cyan-600 dark:text-cyan-400 font-bold">
                      اللجنة: {subCaseModalCommittee.name || subCaseModalCommittee.adminOrderNumberAndDate}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSubCaseModalCommittee(null);
                    setEditingSubCase(null);
                  }}
                  className="p-2 text-slate-400 hover:text-rose-500 rounded-xl"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveSubCase} className="p-6 overflow-y-auto custom-scrollbar space-y-4">
                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">
                    موضوع القضية المشتقة والمهام المكلفة بها <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    name="caseSubject"
                    required
                    rows={3}
                    defaultValue={editingSubCase?.subject || ''}
                    placeholder="بيان موضوع القضية أو المخالفة أو الملف المحال لهذه اللجنة..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">رقم كتاب / مذكرة الإحالة</label>
                    <input
                      type="text"
                      name="caseNumber"
                      defaultValue={editingSubCase?.caseNumber || ''}
                      placeholder="مثال: مذكرة 439 أو كتاب 28723"
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">تاريخ الإحالة</label>
                    <input
                      type="text"
                      name="caseDate"
                      defaultValue={editingSubCase?.caseDate || ''}
                      placeholder="مثال: 15/5/2026"
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">حالة القضية</label>
                    <select
                      name="caseStatus"
                      defaultValue={editingSubCase?.status || 'مستمرة'}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    >
                      <option value="مستمرة">مستمرة (قيد التحقيق)</option>
                      <option value="منجزة">منجزة (تم رفع التوصيات)</option>
                      <option value="متأخرة">متأخرة</option>
                      <option value="قيد المصادقة">قيد المصادقة</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">الجهة المعنية / المحال منها</label>
                    <input
                      type="text"
                      name="caseEntity"
                      defaultValue={editingSubCase?.entity || subCaseModalCommittee.workplace || ''}
                      placeholder="مثال: هيأة التفتيش / هيأة النزاهة..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">إجراءات المتابعة والاستفسارات</label>
                  <textarea
                    name="caseFollowup"
                    rows={2}
                    defaultValue={editingSubCase?.followup || ''}
                    placeholder="رقم وتاريخ مذكرات التأكيد أو الاستفسارات الموجهة للجنة..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">إجابة رئيس اللجنة بخصوص هذه القضية</label>
                  <textarea
                    name="caseResponse"
                    rows={2}
                    defaultValue={editingSubCase?.response || ''}
                    placeholder="إجابة رئيس اللجنة وتاريخ رفع التوصيات أو الإنجاز..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">أسماء رئيس اللجنة والأعضاء</label>
                    <input
                      type="text"
                      name="caseHeadAndMembers"
                      defaultValue={editingSubCase?.headAndMembers || subCaseModalCommittee.headAndMembers || ''}
                      placeholder="رئيس اللجنة والأعضاء المكلفين بهذه القضية..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">رفع التوصيات للقانونية</label>
                    <input
                      type="text"
                      name="caseLegalRecommendations"
                      defaultValue={editingSubCase?.legalRecommendations || ''}
                      placeholder="مثال: تم الرفع برقم 102 في 30/7/2026..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">مصادقة المدير العام</label>
                    <input
                      type="text"
                      name="caseDgApproval"
                      defaultValue={editingSubCase?.dgApproval || ''}
                      placeholder="مثال: تمت المصادقة بتاريخ..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">تاريخ تقرير إنجاز القضية</label>
                    <input
                      type="text"
                      name="caseCompletionDate"
                      defaultValue={editingSubCase?.completionDate || ''}
                      placeholder="مثال: 20/6/2026"
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">أسباب التأخير / ملاحظات إضافية</label>
                  <textarea
                    name="caseDelayReasons"
                    rows={2}
                    defaultValue={editingSubCase?.delayReasons || editingSubCase?.notes || ''}
                    placeholder="بيان أسباب التأخير أو أية ملاحظات تفصيلية أخرى..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setSubCaseModalCommittee(null);
                      setEditingSubCase(null);
                    }}
                    className="px-6 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-8 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black text-xs shadow-lg shadow-emerald-600/20"
                  >
                    {editingSubCase ? 'حفظ التعديلات' : 'إدراج القضية المشتقة'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* نافذة بطاقة التفاصيل الكاملة للجنة (الـ 14 حقلاً + القضايا المشتقة) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {selectedDetail && (
          <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in print:hidden">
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
                  type="button"
                  onClick={() => setSelectedDetail(null)}
                  className="p-2 text-slate-400 hover:text-rose-500 rounded-xl"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto custom-scrollbar space-y-5 text-sm">
                {/* مسار المراحل الإجرائية الستة للجنة */}
                {(() => {
                  const detailWorkflow = getCommitteeWorkflow(selectedDetail);
                  return (
                    <div className="bg-slate-100/90 dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-sm">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                          <span className="p-1.5 bg-cyan-600 text-white rounded-lg">
                            <GitCommit className="w-4 h-4" />
                          </span>
                          <span className="text-xs font-black text-slate-800 dark:text-white">
                            مسار المراحل الإجرائية الستة للجنة:
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-black px-2.5 py-1 rounded-lg border ${
                            detailWorkflow.isCompleted
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300'
                              : 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300 border-cyan-300'
                          }`}>
                            المرحلة الحالية ({detailWorkflow.currentStageNumber} من 6): {detailWorkflow.currentStageTitle}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedWorkflowItem(selectedDetail);
                              setSelectedDetail(null);
                            }}
                            className="text-[10px] font-black px-2 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white transition-all shadow-xs"
                          >
                            فتح المخطط التفاعلي الكامل
                          </button>
                        </div>
                      </div>

                      {/* كتل المراحل الستة */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                        {detailWorkflow.stages.map((st) => (
                          <div
                            key={st.id}
                            className={`p-2.5 rounded-xl border text-center transition-all ${
                              st.status === 'completed'
                                ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                                : st.status === 'active'
                                ? 'bg-cyan-50 dark:bg-cyan-950/60 border-cyan-500 text-cyan-900 dark:text-cyan-100 ring-2 ring-cyan-400/40 font-black shadow-sm'
                                : 'bg-white/80 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 text-slate-400'
                            }`}
                          >
                            <div className="text-[10px] font-black">{st.id}. {st.title}</div>
                            <div className="text-[9px] mt-0.5 truncate">{st.subtitle}</div>
                            <div className="mt-1">
                              <span className={`inline-block px-1.5 py-0.2 rounded text-[8.5px] font-bold ${
                                st.status === 'completed'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : st.status === 'active'
                                  ? 'text-cyan-600 dark:text-cyan-400 font-black'
                                  : 'text-slate-400'
                              }`}>
                                {st.status === 'completed' ? '✓ مكتمل' : st.status === 'active' ? '● جاري' : '○ معلق'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">اسم اللجنة</span>
                    <div className="text-sm font-black text-slate-800 dark:text-white">{selectedDetail.name || selectedDetail.subject || '-'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">التبويب / الشيت</span>
                    <div className="text-sm font-black text-cyan-600 dark:text-cyan-400 flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-cyan-500 shrink-0" />
                      <span>{selectedDetail.sheetName || 'الأوامر الإدارية'}</span>
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">رقم وتاريخ الأمر</span>
                    <div className="text-sm font-black text-cyan-600 dark:text-cyan-400 font-mono">
                      {selectedDetail.orderNumber || (selectedDetail.adminOrderNumberAndDate && selectedDetail.adminOrderNumberAndDate.includes('في') ? selectedDetail.adminOrderNumberAndDate.split('في')[0].trim() : selectedDetail.adminOrderNumberAndDate || '-')}
                      {(selectedDetail.orderDate || (selectedDetail.adminOrderNumberAndDate && selectedDetail.adminOrderNumberAndDate.includes('في') ? selectedDetail.adminOrderNumberAndDate.split('في')[1].trim() : '')) ? ` في ${selectedDetail.orderDate || selectedDetail.adminOrderNumberAndDate?.split('في')[1].trim()}` : ''}
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">القسم / النوع</span>
                    <div className="text-sm font-black text-slate-800 dark:text-white">{selectedDetail.categoryLabel || selectedDetail.type || 'تحقيقية'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">اسم الهيأة او الفرع</span>
                    <div className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-1.5">
                      <Building className="w-4 h-4 text-cyan-500 shrink-0" />
                      <span>{getSafeWorkplace(selectedDetail)}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-xs text-slate-400 font-bold block mb-1">أسماء رئيس اللجنة والأعضاء</span>
                  <div className="text-sm font-bold text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {selectedDetail.headAndMembers || '-'}
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-xs text-slate-400 font-bold block mb-1">موضوع اللجنة والمهام المكلفة بها</span>
                  <div className="text-sm font-bold text-slate-800 dark:text-white whitespace-pre-wrap leading-relaxed">
                    {selectedDetail.subject || selectedDetail.name || '-'}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">حالة الإنجاز</span>
                    <div className="text-sm font-black text-slate-800 dark:text-white">{selectedDetail.status || 'مستمر'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">رفع التوصيات للقانونية</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{selectedDetail.legalRecommendations || '-'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">مصادقة المدير العام</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{selectedDetail.dgApproval || '-'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">صدر الامر الاداري بالتوصيات</span>
                    <div className="text-xs font-black text-blue-600 dark:text-blue-400">{selectedDetail.orderIssued || '-'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">تاريخ تقرير الإنجاز</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{selectedDetail.completionReportDate || '-'}</div>
                  </div>
                </div>

                {selectedDetail.delayReasons && (
                  <div className="bg-rose-50 dark:bg-rose-950/40 p-4 rounded-2xl border border-rose-200 dark:border-rose-900/60">
                    <span className="text-xs text-rose-600 dark:text-rose-400 font-black block mb-1">أسباب التأخير المسجلة</span>
                    <div className="text-sm font-bold text-rose-800 dark:text-rose-200 whitespace-pre-wrap">{selectedDetail.delayReasons}</div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">الاستفسارات من قبل المتابعة</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{selectedDetail.followupInquiries || '-'}</div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">إجابة رئيس اللجنة</span>
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{selectedDetail.headResponse || '-'}</div>
                  </div>
                </div>

                {(selectedDetail.notes || selectedDetail.delayReasons) && (
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-xs text-slate-400 font-bold block mb-1">الملاحظات</span>
                    <div className="text-sm font-bold text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                      {selectedDetail.notes || selectedDetail.delayReasons}
                    </div>
                  </div>
                )}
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
      {/* نافذة المخطط التفاعلي لمسار ومراحل إنجاز اللجنة (قطار المراحل الستة) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {selectedWorkflowItem && (() => {
          const c = selectedWorkflowItem;
          const workflow = getCommitteeWorkflow(c);
          const completedCount = workflow.stages.filter(s => s.status === 'completed').length;
          const progressPercent = Math.round((completedCount / 6) * 100);

          return (
            <div className="fixed inset-0 z-[260] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in print:hidden">
              <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800">
                {/* الرأس */}
                <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 text-white">
                  <div className="flex items-center gap-3">
                    <span className="p-2.5 bg-teal-500 text-slate-950 rounded-2xl shadow-lg shadow-teal-500/30">
                      <GitCommit className="w-5 h-5" />
                    </span>
                    <div>
                      <h3 className="text-lg font-black text-white flex items-center gap-2">
                        مسار إنجاز اللجنة ومراحلها الستة
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-teal-400/20 text-teal-300 border border-teal-400/30">
                          ت ({c.seq || '-'})
                        </span>
                      </h3>
                      <p className="text-xs text-teal-200/80 font-medium">
                        {c.name || c.subject || 'لجنة إدارية'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedWorkflowItem(null)}
                    className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition-all"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* شريط مؤشر الإنجاز العام */}
                <div className="bg-slate-50 dark:bg-slate-950/70 p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">الهيأة / القسم:</span>
                      <span className="text-xs font-black text-slate-800 dark:text-white px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        {getSafeWorkplace(c)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">الأمر الإداري:</span>
                      <span className="text-xs font-black text-cyan-600 dark:text-cyan-400">
                        {c.orderNumber ? `رقم ${c.orderNumber}` : ''} {c.orderDate ? `بتاريخ ${c.orderDate}` : (c.adminOrderNumberAndDate || '-')}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-left">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">نسبة الإنجاز الإجرائي</span>
                      <span className="text-sm font-black text-teal-600 dark:text-teal-400">{progressPercent}% ({completedCount} من 6 مراحل)</span>
                    </div>
                    <div className="w-24 sm:w-32 bg-slate-200 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-teal-500 to-emerald-400 transition-all duration-500"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* محتوى المراحل الستة (الخط الزمني) */}
                <div className="p-6 overflow-y-auto custom-scrollbar space-y-4">
                  {workflow.stages.map((st) => {
                    const isCompleted = st.status === 'completed';
                    const isActive = st.status === 'active';

                    return (
                      <div
                        key={st.id}
                        className={`relative p-4 rounded-2xl border transition-all ${
                          isCompleted
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800/60'
                            : isActive
                            ? 'bg-cyan-50/80 dark:bg-cyan-950/30 border-cyan-400 dark:border-cyan-600 shadow-md ring-2 ring-cyan-400/20'
                            : 'bg-slate-50/50 dark:bg-slate-800/30 border-slate-200 dark:border-slate-800 text-slate-400'
                        }`}
                      >
                        <div className="flex items-start gap-3.5">
                          {/* أيقونة الحالة والرقم */}
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 font-black text-sm shadow-xs ${
                              isCompleted
                                ? 'bg-emerald-500 text-white shadow-emerald-500/20'
                                : isActive
                                ? 'bg-cyan-500 text-white shadow-cyan-500/20 animate-pulse'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                            }`}
                          >
                            {isCompleted ? '✓' : st.id}
                          </div>

                          {/* التفاصيل */}
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
                              <div className="flex items-center gap-2">
                                <h4 className={`text-sm font-black ${
                                  isCompleted
                                    ? 'text-emerald-900 dark:text-emerald-200'
                                    : isActive
                                    ? 'text-cyan-900 dark:text-cyan-100 font-extrabold'
                                    : 'text-slate-600 dark:text-slate-400'
                                }`}>
                                  المرحلة {st.id}: {st.title}
                                </h4>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  isCompleted
                                    ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300'
                                    : isActive
                                    ? 'bg-cyan-100 dark:bg-cyan-900/50 text-cyan-800 dark:text-cyan-300'
                                    : 'bg-slate-200/80 dark:bg-slate-800 text-slate-500'
                                }`}>
                                  {isCompleted ? 'مكتملة' : isActive ? 'المرحلة الحالية' : 'معلقة / لم تبدأ بعد'}
                                </span>
                              </div>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                                {st.subtitle}
                              </span>
                            </div>

                            {/* النص التوضيحي للبيانات المحققة */}
                            <div className="mt-2 text-xs leading-relaxed bg-white/80 dark:bg-slate-900/80 p-3 rounded-xl border border-slate-200/60 dark:border-slate-800 whitespace-pre-wrap font-medium">
                              <p className="text-slate-700 dark:text-slate-200">{st.details}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* التذييل والأزرار */}
                <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDetail(c);
                        setSelectedWorkflowItem(null);
                      }}
                      className="px-4 py-2 bg-cyan-600/10 hover:bg-cyan-600 text-cyan-600 hover:text-white rounded-xl font-bold text-xs transition-all flex items-center gap-1.5"
                    >
                      <Eye className="w-4 h-4" />
                      عرض البطاقة التفصيلية (14 حقلاً)
                    </button>
                    {canEditComms && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingItem(c);
                          setShowCommitteeForm(true);
                          setSelectedWorkflowItem(null);
                        }}
                        className="px-4 py-2 bg-blue-600/10 hover:bg-blue-600 text-blue-600 hover:text-white rounded-xl font-bold text-xs transition-all flex items-center gap-1.5"
                      >
                        <Edit className="w-4 h-4" />
                        تعديل بيانات اللجنة
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLetterItem(c);
                        setSelectedWorkflowItem(null);
                      }}
                      className="px-4 py-2 bg-amber-600/10 hover:bg-amber-600 text-amber-600 hover:text-white rounded-xl font-bold text-xs transition-all flex items-center gap-1.5"
                    >
                      <FileText className="w-4 h-4" />
                      توليد كتاب مخاطبة دوري
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedWorkflowItem(null)}
                    className="px-6 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs transition-all"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* نافذة إضافة / تعديل لجنة (كافة الأعمدة الـ 14) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {showCommitteeForm && (
          <div className="fixed inset-0 z-[250] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in print:hidden">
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
                  const formWorkplace = form.workplace?.value || (isUserRestrictedToEntity ? userExternalEntity : '');
                  const orderNum = form.orderNumber?.value?.trim() || '';
                  const orderDt = form.orderDate?.value?.trim() || '';
                  const combo = orderNum && orderDt ? `${orderNum} في ${orderDt}` : (orderNum || orderDt || '');

                  const formEntrant = form.dataEntryName?.value?.trim() || currentDataEntrantName;

                  const payload = {
                    seq: form.seq.value ? Number(form.seq.value) : allCommittees.length + 1,
                    name: form.name.value,
                    orderNumber: orderNum,
                    orderDate: orderDt,
                    adminOrderNumberAndDate: combo,
                    headAndMembers: form.headAndMembers.value,
                    type: form.type.value,
                    subject: form.subject.value,
                    workplace: formWorkplace,
                    status: form.status.value,
                    legalRecommendations: form.legalRecommendations.value,
                    dgApproval: form.dgApproval.value,
                    orderIssued: form.orderIssued?.value || '',
                    completionReportDate: form.completionReportDate?.value || '',
                    delayReasons: form.delayReasons?.value || '',
                    followupInquiries: form.followupInquiries.value,
                    headResponse: form.headResponse.value,
                    notes: form.notes?.value || '',
                    subCases: editingItem?.subCases || [],
                    dataEntryName: formEntrant,
                    createdByName: editingItem?.createdByName || formEntrant,
                    createdBy: editingItem?.createdBy || formEntrant,
                    updatedByName: currentDataEntrantName,
                    updatedAt: new Date().toISOString(),
                  };

                  try {
                    if (editingItem && editingItem.id) {
                      await updateDoc(doc(db, 'committees', editingItem.id), payload);
                      await logActivity(
                        dbUser || user,
                        'تعديل لجنة',
                        `تم تعديل بيانات اللجنة: ${payload.name || payload.subject} (رقم الأمر: ${payload.orderNumber || '-'})`,
                        { committeeId: editingItem.id, workplace: formWorkplace }
                      );
                      showToast('تم تحديث بيانات اللجنة بنجاح', 'success');
                      setTrainCommittee(prev => (prev && prev.id === editingItem.id ? { ...prev, ...payload } : prev));
                    } else {
                      const docRef = await addDoc(collection(db, 'committees'), {
                        ...payload,
                        createdAt: serverTimestamp(),
                      });
                      await logActivity(
                        dbUser || user,
                        'إضافة لجنة',
                        `تمت إضافة لجنة جديدة: ${payload.name || payload.subject} (رقم الأمر: ${payload.orderNumber || '-'}) لصالح ${formWorkplace || 'عام'}`,
                        { committeeId: docRef.id, workplace: formWorkplace }
                      );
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
                {/* الصف الأول: ت، اسم اللجنة، نوع اللجنة */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="md:col-span-1">
                    <label className="text-xs text-slate-400 font-bold block mb-1">التسلسل ت</label>
                    <input
                      type="number"
                      name="seq"
                      defaultValue={editingItem?.seq || allCommittees.length + 1}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500 font-mono"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-xs text-slate-400 font-bold block mb-1">اسم اللجنة</label>
                    <input
                      type="text"
                      name="name"
                      required
                      defaultValue={editingItem?.name || editingItem?.subject || ''}
                      placeholder="اسم اللجنة..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div className="md:col-span-1">
                    <label className="text-xs text-slate-400 font-bold block mb-1">نوع اللجنة</label>
                    <select
                      name="type"
                      required
                      defaultValue={editingItem?.type || 'تحقيقية'}
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    >
                      <option value="تحقيقية">تحقيقية</option>
                      <option value="دائمية">دائمية</option>
                      <option value="تحقيقية دائمية">تحقيقية دائمية</option>
                      <option value="تدقيقية">تدقيقية</option>
                      <option value="جردية">جردية</option>
                      <option value="فنية">فنية</option>
                      <option value="انضباطية">انضباطية</option>
                      <option value="خاصة">خاصة</option>
                      <option value="أخرى">أخرى</option>
                    </select>
                  </div>
                </div>

                {/* الصف الثاني: رقم الامر، تاريخ الامر، اسم الهيأة أو الفرع، حالة اللجنة */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">رقم الامر</label>
                    <input
                      type="text"
                      name="orderNumber"
                      required
                      defaultValue={
                        editingItem?.orderNumber ||
                        (editingItem?.adminOrderNumberAndDate && editingItem.adminOrderNumberAndDate.includes('في')
                          ? editingItem.adminOrderNumberAndDate.split('في')[0].trim()
                          : editingItem?.adminOrderNumber || editingItem?.adminOrderNumberAndDate || '')
                      }
                      placeholder="مثال: 111"
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">تاريخ الامر</label>
                    <input
                      type="text"
                      name="orderDate"
                      defaultValue={
                        editingItem?.orderDate ||
                        (editingItem?.adminOrderNumberAndDate && editingItem.adminOrderNumberAndDate.includes('في')
                          ? editingItem.adminOrderNumberAndDate.split('في')[1].trim()
                          : editingItem?.adminOrderDate || '')
                      }
                      placeholder="مثال: 4/1/2026"
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">اسم الهيأة او الفرع</label>
                    {isUserRestrictedToEntity ? (
                      <div>
                        {userExternalEntities.length > 1 ? (
                          <select
                            name="workplace"
                            required
                            defaultValue={editingItem?.workplace || userExternalEntity}
                            className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-cyan-500 rounded-xl px-3 text-sm font-bold text-cyan-700 dark:text-cyan-300 outline-none"
                          >
                            {userExternalEntities.map((ent, idx) => (
                              <option key={idx} value={ent}>{ent}</option>
                            ))}
                          </select>
                        ) : (
                          <div className="relative">
                            <input
                              type="text"
                              name="workplace"
                              readOnly
                              value={editingItem?.workplace || userExternalEntity}
                              className="w-full h-11 bg-slate-100 dark:bg-slate-800/80 border border-cyan-500/50 rounded-xl px-3 text-sm font-bold text-cyan-700 dark:text-cyan-300 outline-none cursor-not-allowed select-none"
                            />
                            <span className="absolute left-2.5 top-2.5 px-2 py-0.5 rounded text-[10px] font-black bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                              خاص بهيأتكم
                            </span>
                          </div>
                        )}
                        <p className="text-[10px] text-cyan-500/80 mt-1 font-bold">
                          جهة الإدخال معتمدة وفق الصلاحية الممنوحة لهيأتكم ({userExternalEntity})
                        </p>
                      </div>
                    ) : (
                      <>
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
                      </>
                    )}
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">حالة اللجنة</label>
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

                {/* الصف الثالث: اسماء رئيس واعضاء اللجنة */}
                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">اسماء رئيس واعضاء اللجنة</label>
                  <textarea
                    name="headAndMembers"
                    required
                    rows={3}
                    defaultValue={editingItem?.headAndMembers || ''}
                    placeholder="اسم رئيس اللجنة / جهة العمل / العنوان الوظيفي / الدور...&#10;اسم العضو / جهة العمل..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                {/* الصف الرابع: الموضوع ورقم كتاب الاحالة */}
                <div>
                  <label className="text-xs text-slate-400 font-bold block mb-1">الموضوع ورقم كتاب الاحالة</label>
                  <textarea
                    name="subject"
                    required
                    rows={3}
                    defaultValue={editingItem?.subject || editingItem?.name || ''}
                    placeholder="تفاصيل المهام وموضوع التحقيق أو التدقيق ورقم كتاب الإحالة..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                  />
                </div>

                {/* الصف الخامس: اجراءاتنا واجابات رؤوساء اللجان */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">اجراءاتنا</label>
                    <textarea
                      name="followupInquiries"
                      rows={2}
                      defaultValue={editingItem?.followupInquiries || ''}
                      placeholder="كتب المتابعة، الاستفسارات، الإجراءات..."
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">اجابات رؤوساء اللجان</label>
                    <textarea
                      name="headResponse"
                      rows={2}
                      defaultValue={editingItem?.headResponse || ''}
                      placeholder="إجابة رئيس اللجنة، مواقف الإنجاز..."
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                {/* الصف السادس: رفع التوصيات، المصادقة، صدر الأمر الإداري، ملاحظات */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">رفع التوصيات الى الهيأة القانونية</label>
                    <input
                      type="text"
                      name="legalRecommendations"
                      defaultValue={editingItem?.legalRecommendations || ''}
                      placeholder="رقم وتاريخ رفع التوصيات..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">المصادقة (رقم وتاريخ المصادقة)</label>
                    <input
                      type="text"
                      name="dgApproval"
                      defaultValue={editingItem?.dgApproval || ''}
                      placeholder="مثال: 9582 في 29/3/2026 أو تمت المصادقة"
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">صدر الامر الاداري بالتوصيات (الرقم والتاريخ)</label>
                    <input
                      type="text"
                      name="orderIssued"
                      defaultValue={editingItem?.orderIssued || ''}
                      placeholder="مثال: أمر 432 في 10/5/2026..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">ملاحظات</label>
                    <input
                      type="text"
                      name="notes"
                      defaultValue={editingItem?.notes || editingItem?.delayReasons || ''}
                      placeholder="أي ملاحظات إضافية..."
                      className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                {/* الصف السابع: اسم المدخل (ياخذه من مدخل البيانات في النظام) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-400 font-bold block mb-1">اسم المدخل (المسجل في النظام)</label>
                    <div className="relative">
                      <input
                        type="text"
                        name="dataEntryName"
                        defaultValue={editingItem?.dataEntryName || editingItem?.createdByName || currentDataEntrantName}
                        placeholder="اسم مدخل البيانات..."
                        className="w-full h-11 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 pl-9 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                      />
                      <User className="w-4 h-4 text-cyan-500 absolute left-3 top-3.5" />
                    </div>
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

      {/* ========================================================================= */}
      {/* نافذة إضافة إجراء متابعة سريع */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {actionModalItem && (
          <div className="fixed inset-0 z-[270] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="text-base font-black text-slate-800 dark:text-white">
                  إضافة إجراء أو استفسار للجنة
                </h3>
                <button onClick={() => setActionModalItem(null)} className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div>
                <label className="text-xs text-slate-400 font-bold block mb-1">نوع الإجراء</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewActionType('followup')}
                    className={`py-2 text-xs font-black rounded-xl border transition-all ${
                      newActionType === 'followup'
                        ? 'bg-cyan-600 text-white border-cyan-500 shadow-md'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    استفسار متابعة (إجراءاتنا)
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewActionType('response')}
                    className={`py-2 text-xs font-black rounded-xl border transition-all ${
                      newActionType === 'response'
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-md'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    إجابة رئيس اللجنة
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 font-bold block mb-1">نص الإجراء ورقم وتاريخ الكتاب</label>
                <textarea
                  rows={3}
                  value={newActionText}
                  onChange={(e) => setNewActionText(e.target.value)}
                  placeholder="مثال: مذكرة تأكيدية 1098 في 12/4/2026 أو تم رفع التوصيات..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-800 dark:text-white outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 font-bold block mb-1">تحديث حالة اللجنة (اختياري)</label>
                <select
                  value={newActionStatus}
                  onChange={(e) => setNewActionStatus(e.target.value)}
                  className="w-full h-10 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-xs font-bold text-slate-800 dark:text-white outline-none"
                >
                  <option value="unchanged">إبقاء الحالة الحالية دون تغيير</option>
                  <option value="مستمر">مستمر</option>
                  <option value="منجز">منجز</option>
                  <option value="متأخر">متأخر</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setActionModalItem(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={() => handleAddNewAction(actionModalItem.id!, newActionText, newActionType, newActionStatus)}
                  className="px-6 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-black shadow-md"
                >
                  حفظ الإجراء
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* 2. السلايد الجانبي السحاب للجنة (Slide-Over Drawer) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {slideDrawerItem && (
          <div className="fixed inset-0 z-[260] flex justify-end bg-black/60 backdrop-blur-sm animate-in fade-in print:hidden">
            <div onClick={() => setSlideDrawerItem(null)} className="flex-1" />
            <div className="w-full max-w-3xl sm:max-w-4xl lg:max-w-5xl bg-white dark:bg-[#070b14] h-full shadow-2xl flex flex-col border-r border-slate-200 dark:border-slate-800 animate-in slide-in-from-right duration-300 overflow-hidden">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-900/90">
                <div className="flex items-center gap-3">
                  <span className="p-2.5 bg-cyan-600 text-white rounded-2xl shadow-md shadow-cyan-600/30">
                    <Sliders className="w-5 h-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-black text-slate-800 dark:text-white">
                      ملف ومتابعة الأمر الإداري
                    </h3>
                    <p className="text-xs text-cyan-600 dark:text-cyan-400 font-bold">
                      {slideDrawerItem.adminOrderNumberAndDate || slideDrawerItem.adminOrderNumber || '-'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSlideDrawerItem(null)}
                  className="p-2 text-slate-400 hover:text-rose-500 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-6">
                <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider">
                    الهيكل الإداري وموضوع اللجنة
                  </h4>
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {slideDrawerItem.name || slideDrawerItem.subject}
                  </div>
                  <div className="text-xs font-bold text-slate-600 dark:text-slate-300 whitespace-pre-wrap pt-2 border-t border-slate-200 dark:border-slate-800">
                    {slideDrawerItem.headAndMembers}
                  </div>
                </div>

                {/* القضايا المشتقة والمرتبطة التابعة للأمر الإداري بتفاصيل كاملة */}
                {(() => {
                  const { directSubCases, relatedFromOther, totalCount } = getSubCasesForCommittee(slideDrawerItem);
                  return (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                          <FolderPlus className="w-4 h-4 text-cyan-500" />
                          <span>القضايا واللجان الضمنية التابعة للأمر ({totalCount})</span>
                        </h4>
                        <button
                          type="button"
                          onClick={() => {
                            setSubCaseModalCommittee(slideDrawerItem);
                            setEditingSubCase(null);
                          }}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-sm"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          إضافة قضية مشتقة
                        </button>
                      </div>

                      {totalCount === 0 ? (
                        <div className="p-6 text-center bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 text-slate-400">
                          <FolderPlus className="w-6 h-6 mx-auto mb-1 opacity-50 text-cyan-500" />
                          <p className="text-xs font-bold">لا توجد قضايا مشتقة مسجلة لهذا الأمر الإداري حتى الآن.</p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {directSubCases.map((sc, scIdx) => renderDetailedCaseCard(sc, scIdx, true, slideDrawerItem))}
                          {relatedFromOther.map((rc, rcIdx) => renderDetailedCaseCard(rc, directSubCases.length + rcIdx, false, slideDrawerItem))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSlideDrawerItem(null)}
                  className="px-6 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs"
                >
                  إغلاق السلايد
                </button>
              </div>
            </div>
          </div>
        )}

        {/* نافذة معاينة كتاب مخاطبة رئيس اللجنة المخصص (دوري كل 10 أيام) */}
        {selectedLetterItem && (
          <div className="fixed inset-0 z-[250] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in print:hidden">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl max-w-2xl w-full p-6 shadow-2xl flex flex-col max-h-[90vh]">
              <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
                <div className="flex items-center gap-2 text-amber-500 font-black text-sm">
                  <FileText className="w-5 h-5" />
                  <span>نموذج كتاب مخاطبة رئيس اللجنة (دوري كل 10 أيام)</span>
                </div>
                <button
                  onClick={() => setSelectedLetterItem(null)}
                  className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar bg-slate-50 dark:bg-slate-950/70 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed select-all">
                {generateOfficialLetterText(selectedLetterItem)}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 mt-4">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  كتاب متابعة رسمي جاهز للطباعة والتصدير أصولياً
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleCopyOfficialLetter(selectedLetterItem)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-bold text-xs flex items-center gap-1.5 transition-all"
                  >
                    {letterCopied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                    <span>{letterCopied ? 'تم النسخ بنجاح' : 'نسخ النص'}</span>
                  </button>
                  <button
                    onClick={() => handlePrintOfficialLetter(selectedLetterItem)}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs flex items-center gap-1.5 transition-all shadow-md shadow-amber-600/30"
                  >
                    <Printer className="w-4 h-4" />
                    <span>طباعة الكتاب</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}