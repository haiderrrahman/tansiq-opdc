"use client";

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import PublicViewLinksButton from '@/components/PublicViewLinksButton';
import {
  Truck,
  Bus,
  Map,
  MapPin,
  Droplets,
  TrendingUp,
  ShieldCheck,
  Layers,
  Cpu,
  Target,
  X,
  LayoutDashboard,
  ArrowLeft,
  Lock,
  UserCheck,
  Sparkles,
  Search,
  FileSpreadsheet,
  Droplet,
  ClipboardCheck,
  Building2,
  Edit3,
  Check,
  RotateCcw,
  Network,
  Users,
  Flame,
  Navigation,
  Zap
} from 'lucide-react';
import Link from 'next/link';
import { isProgrammerRole, isExternalInquiryUser, getUserExternalEntity, getExternalUserCards, type ExternalPortalCard } from '@/lib/departments';
import { db, auth } from '@/lib/firebase';
import { doc, onSnapshot, setDoc, collection } from 'firebase/firestore';
import { globalShowAlert } from '@/components/UIProvider';
import { OrgChartData, getVerticalUnits, OFFICIAL_CHART_DATA } from '@/lib/orgChartData';
import { syncHomepageCardChange, sanitizeUserRoleAndPermissions } from '@/lib/syncEngine';
import { isPermGranted, expandInternalDivisionPermissions } from '@/lib/permissionActions';
import { STAFF_DATA } from '@/lib/staffData';
import { readStaffCache, writeStaffCache, readStaffOverridesCache, writeStaffOverridesCache, mergeQualityRosterOverrides, buildQualityStaffRoster, isStaffActive, getActiveStaffByDivisionMap, getDivisionManagerFromRoster, formatTripleHeadName, hasFreshStaffCloudCache } from '@/lib/qualityRoster';
import { useOrgChartLive, getCachedOrgChart } from '@/lib/orgChartUnits';
import EasyEmployeeHomePanel from '@/components/home/EasyEmployeeHomePanel';
import UrgentManagerBar from '@/components/home/UrgentManagerBar';

interface DivisionItem {
  id: string;
  name: string;
  subtitle?: string;
  badge?: string;
  count?: string;
  btnLabel?: string;
  icon: React.ReactNode;
  iconColor: string;
  iconBg: string;
  link: string;
  show?: boolean;
  cadreCount?: number;
}

interface DivisionOverride {
  name?: string;
  subtitle?: string;
  badge?: string;
  count?: string;
}

// لون مميز لكل شعبة (فاتح للنهاري، مضيء لليلي) حتى يُعرف كل تشكيل من لونه ورمزه بنظرة واحدة
const DIVISION_ACCENTS: Record<string, [string, string]> = {
  admin: ['#0f766e', '#2dd4bf'],
  logistics: ['#0e7490', '#22d3ee'],
  tankers: ['#be123c', '#fb7185'],
  'private-transport': ['#a16207', '#facc15'],
  central: ['#a21caf', '#e879f9'],
  western: ['#c2410c', '#fb923c'],
  'middle-euphrates': ['#0f766e', '#5eead4'],
  southern: ['#047857', '#34d399'],
  performance: ['#15803d', '#4ade80'],
  'office-unit': ['#0369a1', '#38bdf8'],
  'department-followup': ['#b45309', '#fbbf24'],
  users: ['#6d28d9', '#a78bfa'],
};

// بطاقة الشعبة في الواجهة الرئيسية: اسم كبير واضح، رمز كبير بلون الشعبة، زر دخول بارز
const DashboardCard = React.memo(function DashboardCard({
  item,
  isSyncing = false,
}: {
  item: DivisionItem;
  isSyncing?: boolean;
  canEditCard?: boolean;
  onEditCard?: (item: DivisionItem) => void;
}) {
  const isAvailable = item.link !== '#';
  const [acc, accDark] = DIVISION_ACCENTS[item.id] || ['#0f766e', '#2dd4bf'];
  const vars = { ['--acc' as any]: acc, ['--accd' as any]: accDark } as React.CSSProperties;

  return (
    <Link
      href={item.link}
      prefetch={false}
      style={vars}
      aria-label={`${item.btnLabel || 'دخول'}: ${item.name}`}
      className="opdc-div-card group relative flex flex-col h-full min-h-[210px] sm:min-h-[250px] rounded-[1.25rem] sm:rounded-[1.75rem] overflow-hidden border-2 border-slate-200 bg-white shadow-sm transition-colors duration-150 hover:shadow-lg hover:border-[color:var(--acc)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[color:var(--acc)] active:scale-[0.99] dark:bg-[#0a1812] dark:border-slate-700/80 dark:hover:border-[color:var(--accd)]"
    >
      {/* شريط لون الشعبة (بدون blur-3xl الثقيل على المعالج الرسومي لضمان استجابة فورية للماوس والنقر) */}
      <span aria-hidden className="absolute inset-x-0 top-0 h-1.5 sm:h-2 bg-[color:var(--acc)] dark:bg-[color:var(--accd)]" />
      <span aria-hidden className="opdc-card-grid pointer-events-none absolute inset-0" />

      <div className="relative flex flex-col items-center text-center flex-1 px-2.5 pt-4 pb-3 sm:px-5 sm:pt-5 sm:pb-4">
        {/* الرمز */}
        <div className="relative shrink-0 mb-3 sm:mb-4">
          <span aria-hidden className="absolute inset-0 rounded-2xl sm:rounded-3xl rotate-6 opacity-25 bg-[color:var(--acc)] dark:bg-[color:var(--accd)] transition-transform duration-300 group-hover:rotate-12" />
          <div className="relative w-14 h-14 sm:w-[4.5rem] sm:h-[4.5rem] rounded-2xl sm:rounded-3xl flex items-center justify-center bg-white border-2 border-[color:var(--acc)] text-[color:var(--acc)] shadow-md dark:bg-[#0f2219] dark:border-[color:var(--accd)] dark:text-[color:var(--accd)] [&>svg]:w-8 [&>svg]:h-8 sm:[&>svg]:w-10 sm:[&>svg]:h-10 [&>svg]:stroke-[2.2]">
            {item.icon}
          </div>
        </div>

        {/* اسم الشعبة: كبير وعريض وبلا قص */}
        <h3 className="text-[15px] leading-[1.45] sm:text-[20px] lg:text-[22px] sm:leading-[1.5] font-black text-slate-950 dark:text-white">
          {item.name}
        </h3>

        {isSyncing ? (
          <div className="mt-2.5 h-4 w-36 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" aria-label="جاري تحميل اسم المسؤول" />
        ) : item.subtitle ? (
          <p className="mt-2 text-[12px] sm:text-[14px] font-bold text-slate-700 dark:text-slate-200 leading-snug">
            {item.subtitle}
          </p>
        ) : null}

        <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
          {item.badge && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] sm:text-[13px] font-bold border border-current text-[color:var(--acc)] bg-white/70 dark:bg-white/5 dark:text-[color:var(--accd)]">
              {item.badge}
            </span>
          )}
          {isSyncing ? (
            <span className="inline-block h-6 w-20 rounded-lg bg-emerald-100/80 dark:bg-emerald-900/40 animate-pulse" aria-label="جاري تحميل الكادر" />
          ) : item.cadreCount !== undefined && item.cadreCount > 0 ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] sm:text-[13px] font-bold border border-emerald-600/30 text-emerald-800 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-400/30">
              <Users className="w-3.5 h-3.5" aria-hidden />
              الكادر: {item.cadreCount}
            </span>
          ) : null}
        </div>

        {item.count && (
          <p className="hidden sm:block mt-2 text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
            {item.count}
          </p>
        )}

        {/* زر الدخول */}
        <div className="mt-auto pt-3 sm:pt-4 w-full">
          {isAvailable ? (
            <span className="w-full min-h-[44px] px-3 rounded-xl flex items-center justify-center gap-1.5 text-[13px] sm:text-[15px] font-black text-white bg-[color:var(--acc)] shadow-sm transition-[filter,box-shadow] duration-200 group-hover:brightness-110 group-hover:shadow-md dark:text-[#04110b] dark:bg-[color:var(--accd)]">
              <span>{item.btnLabel || 'دخول'}</span>
              <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 transition-transform duration-200 group-hover:-translate-x-1" aria-hidden />
            </span>
          ) : (
            <span className="w-full min-h-[44px] px-3 rounded-xl flex items-center justify-center gap-1.5 text-[13px] sm:text-[15px] font-bold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <span>قريباً</span>
              <Lock className="w-4 h-4 shrink-0" aria-hidden />
            </span>
          )}
        </div>
      </div>
    </Link>
  );
});

export default function Home() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();

  // Dynamic overrides from Firestore / API
  const [divisionOverrides, setDivisionOverrides] = useState<Record<string, DivisionOverride>>({});
  const [orgChartData, setOrgChartData] = useState<OrgChartData | null>(() => getCachedOrgChart());
  const [editingCard, setEditingCard] = useState<{
    id: string;
    name: string;
    subtitle: string;
    badge: string;
    count: string;
  } | null>(null);
  const [isSavingCard, setIsSavingCard] = useState(false);
  const [cachedStaff, setCachedStaff] = useState<any[]>(() => readStaffCache());
  const [staffCloudSynced, setStaffCloudSynced] = useState<boolean>(() => hasFreshStaffCloudCache());
  const [showAllDivisions, setShowAllDivisions] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem('opdc_home_show_all_divisions') === '1';
    } catch {
      return false;
    }
  });
  const toggleShowAllDivisions = useCallback(() => {
    setShowAllDivisions((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('opdc_home_show_all_divisions', next ? '1' : '0');
      } catch {}
      return next;
    });
  }, []);

  const liveOrgChart = useOrgChartLive();

  useEffect(() => {
    let isSubscribed = true;
    let unsubStaff = () => {};
    let gotSnapshot = false;
    let lastSig = '';
    // كتابة الكاش (تحويل JSON كبير + دمج + حساب الملاك) تتم في وقت فراغ المتصفح، ومرة واحدة لكل تغيير فعلي
    const idle = (fn: () => void) => {
      const ric = (window as any).requestIdleCallback;
      if (ric) ric(fn, { timeout: 1500 }); else setTimeout(fn, 50);
    };
    const applyUsers = (users: any[]) => {
      if (!isSubscribed || users.length === 0) return;
      idle(() => {
        if (!isSubscribed) return;
        writeStaffCache(users);
        setCachedStaff(readStaffCache());
        setStaffCloudSynced(true);
      });
    };

    // استماع لحظي خفيف لمجموعة quality_roster_hub فقط (تعديلات جدول الملاك والموظفين/المسؤولين الجدد) بدون تحميل صور الحسابات
    try {
      unsubStaff = onSnapshot(collection(db, 'quality_roster_hub'), (snap) => {
        if (!isSubscribed) return;
        if (!snap.empty) {
          const nextOverrides: Record<string, any> = { ...readStaffOverridesCache() };
          snap.docs.forEach((d) => {
            const incoming: any = { id: d.id, firestoreDocId: d.id, ...d.data(), isQualityRosterOverride: true };
            const prev = nextOverrides[d.id];
            const inTs = new Date(incoming.updatedAt || incoming.sheetImportAt || 0).getTime() || 0;
            const prTs = prev ? (new Date(prev.updatedAt || prev.sheetImportAt || 0).getTime() || 0) : -1;
            if (!prev || inTs >= prTs) {
              nextOverrides[d.id] = incoming;
            }
          });
          writeStaffOverridesCache(nextOverrides);
          const merged = mergeQualityRosterOverrides(readStaffCache(), nextOverrides);
          writeStaffCache(merged);
          setCachedStaff(readStaffCache());
        }
        setStaffCloudSynced(true);
      }, () => {});
    } catch {}

    // مزامنة فورية بدون تأخير (بدلاً من 600ms) لضمان ظهور أحدث أسماء المسؤولين والكادر بأقصى سرعة
    fetch('/api/staff/sync')
      .then((res) => res.json())
      .then((resData) => {
        if (!isSubscribed) return;
        if (resData.success && Array.isArray(resData.users)) {
          applyUsers(resData.users);
        } else {
          setStaffCloudSynced(true);
        }
      })
      .catch(() => {
        if (isSubscribed) setStaffCloudSynced(true);
      });
    const start = window.setTimeout(() => {
      if (isSubscribed) setStaffCloudSynced(true);
    }, 4500);

    const handleStaffUpdate = () => {
      setCachedStaff(readStaffCache());
    };
    window.addEventListener('opdc_staff_cache_updated', handleStaffUpdate);

    return () => {
      isSubscribed = false;
      window.clearTimeout(start);
      try { unsubStaff(); } catch {}
      window.removeEventListener('opdc_staff_cache_updated', handleStaffUpdate);
    };
  }, []);

  const displayName = profile?.name || user?.displayName || (typeof window !== 'undefined' ? localStorage.getItem('opdc_cached_name') : '') || '';
  const displayPhoto = profile?.photoURL || user?.photoURL || (typeof window !== 'undefined' ? localStorage.getItem('opdc_cached_photo') : '') || '';

  useEffect(() => { 
    if (!loading && !user) {
      router.replace('/auth/login');
    }
  }, [user, profile, loading, router]);

  // (أُلغي التحميل المسبق لكل الصفحات هنا: كان يتكرر مع كل فتح للرئيسية وينافسها؛ صار مرة واحدة بالجلسة من الإطار العام)

  // Load custom portal division titles / heads directly from Firestore (zero Netlify function/bandwidth usage)
  useEffect(() => {
    let isSubscribed = true;

    let unsubOverrides = () => {};
    let unsubOrgChart = () => {};

    try {
      unsubOverrides = onSnapshot(doc(db, 'system_settings', 'main_portal_divisions'), (snap) => {
        if (!isSubscribed) return;
        if (snap.exists()) {
          const data = snap.data() as Record<string, DivisionOverride>;
          if (data && typeof data === 'object') {
            setDivisionOverrides(data);
          }
        }
      }, (err) => {
        console.warn("Firestore main_portal_divisions read warning:", err.message);
      });
    } catch (err) {
      console.warn("Firestore main_portal_divisions setup warning:", err);
    }

    // استماع ومزامنة لحظية مباشرة مع الهيكلية التنظيمية في وحدة الجودة
    try {
      unsubOrgChart = onSnapshot(doc(db, 'system_settings', 'org_chart'), (snap) => {
        if (!isSubscribed) return;
        if (snap.exists()) {
          const data = snap.data() as OrgChartData;
          if (data && data.branches && Array.isArray(data.branches)) {
            setOrgChartData(data);
          }
        }
      }, (err) => {
        console.warn("Firestore org_chart read warning:", err.message);
      });
    } catch (err) {
      console.warn("Firestore org_chart setup warning:", err);
    }

    return () => {
      isSubscribed = false;
      try { unsubOverrides(); } catch {}
      try { unsubOrgChart(); } catch {}
    };
  }, []);

  const [dbUserData, setDbUserData] = useState<any>(null);

  useEffect(() => {
    if (user?.uid) {
      const unsubs: Array<() => void> = [];
      const cleanUser = (user.username || user.email?.split('@')[0] || '').toLowerCase().trim();

      const u1 = onSnapshot(doc(db, 'users_login', user.uid), (docSnap) => {
        if (docSnap.exists()) {
          const data = sanitizeUserRoleAndPermissions(docSnap.data());
          setDbUserData((prev: any) => ({ ...(prev || {}), ...data }));
        }
      }, () => {});
      unsubs.push(u1);

      if (cleanUser && cleanUser !== user.uid) {
        const u2 = onSnapshot(doc(db, 'users_login', cleanUser), (docSnap) => {
          if (docSnap.exists()) {
            const data = sanitizeUserRoleAndPermissions(docSnap.data());
            setDbUserData((prev: any) => ({ ...(prev || {}), ...data }));
          }
        }, () => {});
        unsubs.push(u2);
      }

      // استماع لحظي لسجل الصلاحيات المخصصة بالختم الزمني الحقيقي المحفوظ (دون توليد ختم وهمي يغلب التعديلات الأحدث)
      const u3 = onSnapshot(doc(db, 'system_settings', 'custom_user_perms'), (snap) => {
        if (snap.exists()) {
          const sys = snap.data() || {};
          const saved = sys[user.uid] || sys[cleanUser] || sys[cleanUser.replace(/\./g, '_')] || sys[cleanUser.replace(/_/g, '.')];
          if (saved && typeof saved === 'object') {
            setDbUserData((prev: any) => {
              const prevStamp = prev?.adminUpdatedAt || prev?._localUpdated || 0;
              const savedStamp = saved?.adminUpdatedAt || saved?._localUpdated || 0;
              if (prevStamp > savedStamp && prevStamp > 0) return prev;
              return { ...(prev || {}), ...saved };
            });
          }
        }
      }, () => {});
      unsubs.push(u3);

      return () => {
        unsubs.forEach(u => u());
      };
    }
  }, [user]);

  const effectiveUser = useMemo(() => {
    // المصدر الوحيد للصلاحيات والجهة: الحساب المحلول في AuthContext (نفس منطق صفحة الدخول)
    if (profile && profile.uid && !profile.isAnonymous && profile.permissions && typeof profile.permissions === 'object') {
      return expandInternalDivisionPermissions(sanitizeUserRoleAndPermissions({ ...(user || {}), ...profile }));
    }
    const profileTime = profile?._localUpdated || (profile?.updatedAt?.seconds ? profile.updatedAt.seconds * 1000 : (profile?.updatedAt ? new Date(profile.updatedAt).getTime() : 0)) || 0;
    const dbTime = dbUserData?._localUpdated || (dbUserData?.updatedAt?.seconds ? dbUserData.updatedAt.seconds * 1000 : (dbUserData?.updatedAt ? new Date(dbUserData.updatedAt).getTime() : 0)) || 0;

    const primarySource = (dbTime > profileTime && dbUserData) ? dbUserData : (profile || dbUserData || user || {});
    const secondarySource = (primarySource === dbUserData) ? (profile || {}) : (dbUserData || {});

    const isBranch = primarySource?.externalType === 'branch' || secondarySource?.externalType === 'branch';
    const isExt = Boolean(primarySource?.accountType === 'external' || secondarySource?.accountType === 'external' || primarySource?.isExternalEntity || secondarySource?.isExternalEntity || primarySource?.externalEntity || secondarySource?.externalEntity || primarySource?.externalType || secondarySource?.externalType);
    const activeExternalEntity = primarySource?.externalEntity || secondarySource?.externalEntity || primarySource?.workplace || secondarySource?.workplace || primarySource?.department || secondarySource?.department || '';

    const effectiveBranch = (isExt && isBranch)
      ? (activeExternalEntity.startsWith('فرع ') || activeExternalEntity === 'هيأة توزيع بغداد' ? activeExternalEntity : (primarySource?.assignedBranch || secondarySource?.assignedBranch || ''))
      : '';

    const resolvedPerms = (primarySource?.permissions && Object.keys(primarySource.permissions).length > 0)
      ? primarySource.permissions
      : ((secondarySource?.permissions && Object.keys(secondarySource.permissions).length > 0) ? secondarySource.permissions : (profile?.permissions || {}));

    const resolvedNotifs = (primarySource?.notifications && Object.keys(primarySource.notifications).length > 0)
      ? primarySource.notifications
      : ((secondarySource?.notifications && Object.keys(secondarySource.notifications).length > 0) ? secondarySource.notifications : (profile?.notifications || {}));

    const raw = {
      ...(user || {}),
      ...(secondarySource || {}),
      ...(primarySource || {}),
      accountType: isExt ? 'external' : (primarySource.accountType || 'internal'),
      isExternalEntity: isExt,
      externalType: isExt ? (isBranch ? 'branch' : 'commission') : '',
      externalEntity: isExt ? activeExternalEntity : '',
      externalEntities: isExt ? (activeExternalEntity ? [activeExternalEntity] : (primarySource.externalEntities || secondarySource.externalEntities || [])) : [],
      workplace: isExt ? activeExternalEntity : (primarySource.workplace || primarySource.department || ''),
      department: isExt ? activeExternalEntity : (primarySource.department || primarySource.workplace || ''),
      assignedBranch: effectiveBranch,
      assignedReportKey: primarySource?.assignedReportKey || secondarySource?.assignedReportKey || profile?.assignedReportKey || user?.assignedReportKey || 'none',
      reportAccessLevel: primarySource?.reportAccessLevel || secondarySource?.reportAccessLevel || profile?.reportAccessLevel || user?.reportAccessLevel || 'edit',
      assignedReports: primarySource?.assignedReports || secondarySource?.assignedReports || (primarySource?.assignedReportKey && primarySource.assignedReportKey !== 'none' ? [primarySource.assignedReportKey] : []),
      permissions: resolvedPerms,
      notifications: resolvedNotifs,
      permissionsCustomized: Boolean(profile?.permissionsCustomized || dbUserData?.permissionsCustomized || Object.keys(resolvedPerms || {}).length > 0),
    };
    return expandInternalDivisionPermissions(sanitizeUserRoleAndPermissions(raw));
  }, [dbUserData, profile, user]);

  const isProgrammer = Boolean(isProgrammerRole(effectiveUser));
  const isAdmin = isProgrammer;
  const isTopDirectorOrAdmin = ['department_manager', 'director'].includes(effectiveUser?.role) || isProgrammer;
  const canEditPortalCards = false;

  const perms = useMemo(() => effectiveUser?.permissions || {}, [effectiveUser?.permissions]);
  const isCustomized = Boolean(effectiveUser?.permissionsCustomized);
  const userDept = effectiveUser?.department || '';

  // صلاحيات إدارة جدول الملاك لا تعني الدخول للشعبة نفسها (مثل مخولي وحدة الجودة بتحديث الملاك)
  const STAFF_MGMT_KEYS = ['fp_staff_table', 'central_staff', 'staff_table', 'staff', 'staff_directory'];
  // الصلاحية تُحتسب لأي مستوى ممنوح فعلاً (عرض / تعديل / حذف كامل) ومحصنة بالكامل ضد null/undefined
  const safePerms: Record<string, any> = (perms && typeof perms === "object") ? perms : {};
  const isGranted = (k: string) => isPermGranted(safePerms[k]);
  const hasGrantedKey = (match: (k: string) => boolean) =>
    Object.keys(safePerms).some(k => {
      const isStaffKey = Array.isArray(STAFF_MGMT_KEYS) ? STAFF_MGMT_KEYS.includes(k) : false;
      return !isStaffKey && match(k) && isGranted(k);
    });

  const canAccessLogistics = useMemo(() => 
    isTopDirectorOrAdmin || (!isCustomized && userDept.includes('اللوجستية')) || isGranted('logistics_follow_up') || ['committees', 'generators', 'minister', 'deputy', 'archive', 'electronic_systems', 'correspondence'].some(k => isGranted(k)) || hasGrantedKey(k => k.startsWith('logistics_')),
    [isTopDirectorOrAdmin, isCustomized, userDept, perms]
  );

  const canAccessCentral = useMemo(() => 
    isTopDirectorOrAdmin || (!isCustomized && (userDept.includes('المركزية') || profile?.role === 'deputy_manager_2')) || isGranted('central_follow_up') || hasGrantedKey(k => k.startsWith('central_') || ['u_tech_hq', 'u_tech_baghdad', 'u_elec_stations', 'u_depots_private_trans', 'u_heavy_trans'].includes(k)),
    [isTopDirectorOrAdmin, isCustomized, userDept, profile?.role, perms]
  );

  const canAccessWestern = useMemo(() => 
    isTopDirectorOrAdmin || (!isCustomized && userDept.includes('الغربية')) || isGranted('western_follow_up') || hasGrantedKey(k => k.startsWith('western_') || ['u_depots_west', 'u_tech_west'].includes(k)),
    [isTopDirectorOrAdmin, isCustomized, userDept, perms]
  );

  const canAccessSouthern = useMemo(() => 
    isTopDirectorOrAdmin || (!isCustomized && userDept.includes('الجنوبية')) || isGranted('southern_follow_up') || hasGrantedKey(k => k.startsWith('southern_') || ['u_depots_south', 'u_tech_south'].includes(k)),
    [isTopDirectorOrAdmin, isCustomized, userDept, perms]
  );

  const canAccessMiddle = useMemo(() => 
    isTopDirectorOrAdmin || (!isCustomized && (userDept.includes('الفرات') || profile?.role === 'deputy_manager_1')) || isGranted('middle_euphrates_follow_up') || hasGrantedKey(k => k.startsWith('middle_euphrates_') || ['u_depots_middle', 'u_tech_middle'].includes(k)),
    [isTopDirectorOrAdmin, isCustomized, userDept, profile?.role, perms]
  );
  
  const canAccessAdmin = useMemo(() => {
    const adminSpecificKeys = ['admin_and_it', 'admin_inquiries', 'u_fingerprint', 'u_incoming', 'u_outgoing', 'u_archive', 'u_papers', 'admin_stationery', 'admin_archive'];
    const hasAdminPerm = hasGrantedKey(k => 
      adminSpecificKeys.includes(k) || k.startsWith('fp_') || k.startsWith('admin_')
    );
    return isTopDirectorOrAdmin || (!isCustomized && (userDept.includes('الإدارة') || userDept.includes('الحاسبة'))) || hasAdminPerm;
  }, [isTopDirectorOrAdmin, isCustomized, userDept, perms]);

  const canAccessTankers = useMemo(() => {
    const tankersCanonicalKeys = [
      'tankers_follow_up', 'tankers_morning_status', 'tankers_incoming_mail', 'tankers_outgoing_mail',
      'u_tankers_archive', 'u_tankers_baghdad', 'u_tankers_middle', 'u_tankers_south', 'u_tankers_west',
      'tankers_system', 'tankers_chat', 'tankers_corrections', 'tankers_stationery',
      'tankers_staff_mail', 'tankers_staff_evaluations', 'tankers_staff_activity_log', 'tankers_suggestions',
    ];
    return isTopDirectorOrAdmin || (!isCustomized && userDept.includes('الحوضيات')) || tankersCanonicalKeys.some((k) => isGranted(k));
  }, [isTopDirectorOrAdmin, isCustomized, userDept, perms]);

  const canAccessPrivateTrans = useMemo(() => 
    isTopDirectorOrAdmin || (!isCustomized && (userDept.includes('النقل الأهلي') || userDept.includes('النقل الاهلي'))) || isGranted('private_transport') || hasGrantedKey(k => k.startsWith('private_transport_') || ['u_loading_sites', 'u_admin', 'u_stats'].includes(k)),
    [isTopDirectorOrAdmin, isCustomized, userDept, perms]
  );

  const canAccessNational = useMemo(() => 
    isTopDirectorOrAdmin || isGranted('national_center_reports'),
    [isTopDirectorOrAdmin, perms]
  );

  const canAccessDepartmentFollowup = useMemo(() => 
    isTopDirectorOrAdmin || isGranted('department_followup') || isGranted('director_follow_up') || canAccessNational || isGranted('manager_mail') || isGranted('mail_tracking') || isGranted('evaluations') || isGranted('stationery'),
    [isTopDirectorOrAdmin, perms, canAccessNational]
  );

  const canAccessOfficeUnit = useMemo(() => 
    isTopDirectorOrAdmin || (!isCustomized && (userDept.includes('مكتب مدير') || userDept.includes('وحدة المكتب'))) || isGranted('office_unit') || isGranted('office_morning_status'),
    [isTopDirectorOrAdmin, isCustomized, userDept, perms]
  );

  const canAccessPerformance = useMemo(() => 
    isTopDirectorOrAdmin || (!isCustomized && (userDept.includes('تقييم الأداء') || userDept.includes('الجودة'))) || isGranted('performance_spss') || hasGrantedKey(k => k.startsWith('performance_')),
    [isTopDirectorOrAdmin, isCustomized, userDept, perms]
  );

  const baseDivisions: DivisionItem[] = useMemo(() => [
    { id: 'admin', name: 'شعبة الإدارة والحاسبة', subtitle: 'مسؤول الشعبة: السيد منار يحيى كاظم', badge: 'الإدارة والتقنية', count: '4 وحدات تخصصية', btnLabel: 'دخول للشعبة', icon: <Cpu className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-slate-600 dark:text-slate-300', iconBg: 'bg-slate-500/20', link: '/departments/admin', show: canAccessAdmin },
    { id: 'logistics', name: 'شعبة المتابعة اللوجستية', subtitle: 'مسؤول الشعبة: السيد حيدر رحمن خليف', badge: 'المتابعة واللوجستيات', count: '7 أقسام عمل ومتابعة', btnLabel: 'دخول للشعبة', icon: <Layers className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-cyan-600 dark:text-cyan-400', iconBg: 'bg-cyan-500/20', link: '/departments/logistics', show: canAccessLogistics },
    { id: 'tankers', name: 'شعبة متابعة الحوضيات', subtitle: 'مسؤول الشعبة: السيد محمد أحمد كاظم', badge: 'أسطول النقل', count: 'متابعة حركة الحوضيات', btnLabel: 'دخول للشعبة', icon: <Truck className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-rose-600 dark:text-rose-400', iconBg: 'bg-rose-500/20', link: '/departments/tankers', show: canAccessTankers },
    { id: 'private-transport', name: 'شعبة النقل الأهلي', subtitle: 'مسؤول الشعبة: السيد ياسر مهدي صادق', badge: 'النقل الخاص', count: 'الشركات والخطوط الأهلية', btnLabel: 'دخول للشعبة', icon: <Bus className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-yellow-600 dark:text-yellow-400', iconBg: 'bg-yellow-500/20', link: '/departments/private-transport', show: canAccessPrivateTrans },
    { id: 'central', name: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', subtitle: 'مسؤول الشعبة: السيد حازم عامر جعفر', badge: '5 وحدات • 24 موقف رسمي', count: 'مقر وهيأة بغداد (4 أقسام مواقف)', btnLabel: 'دخول للشعبة', icon: <Target className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-fuchsia-600 dark:text-fuchsia-400', iconBg: 'bg-fuchsia-500/20', link: '/departments/central', show: canAccessCentral },
    { id: 'western', name: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', subtitle: 'مسؤول الشعبة: السيد علي جبار سلمان', badge: 'وحدتان • 23 موقف رسمي', count: '5 فروع توزيعية (4 تصنيفات مواقف شاملاً HSE)', btnLabel: 'دخول للشعبة', icon: <Map className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-orange-600 dark:text-orange-400', iconBg: 'bg-orange-500/20', link: '/departments/western', show: canAccessWestern },
    { id: 'middle-euphrates', name: 'شعبة متابعة فروع الفرات الأوسط', subtitle: 'مسؤول الشعبة: السيد محمد محسن هاشم', badge: 'وحدتان • 24 موقف رسمي', count: '4 فروع توزيعية (4 أقسام مواقف)', btnLabel: 'دخول للشعبة', icon: <Droplets className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-teal-600 dark:text-teal-400', iconBg: 'bg-teal-500/20', link: '/departments/middle-euphrates', show: canAccessMiddle },
    { id: 'southern', name: 'شعبة متابعة المنطقة الجنوبية وفرع واسط', subtitle: 'مسؤول الشعبة: السيد محمد رضى فاضل', badge: 'وحدتان • 24 موقف رسمي', count: '4 فروع توزيعية (4 أقسام مواقف)', btnLabel: 'دخول للشعبة', icon: <MapPin className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-emerald-600 dark:text-emerald-400', iconBg: 'bg-emerald-500/20', link: '/departments/southern', show: canAccessSouthern },
    { id: 'performance', name: 'وحدة الجودة وتقييم الأداء المؤسسي', subtitle: 'مسؤول الوحدة: بدون مسؤول', badge: 'وحدة رأسية • الجودة والتقييم', count: 'المؤشرات والتقارير الإحصائية', btnLabel: 'دخول للوحدة', icon: <TrendingUp className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-emerald-600 dark:text-emerald-400', iconBg: 'bg-emerald-500/20', link: '/departments/performance', show: canAccessPerformance },
    { id: 'office-unit', name: 'وحدة المكتب', subtitle: 'السيد علي صباح حسن (مدير القسم)', badge: 'وحدة رأسية • الإشراف المكتبي', count: 'إدارة أعمال ومتابعات المكتب', btnLabel: 'دخول لوحدة المكتب', icon: <Building2 className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-sky-600 dark:text-sky-400', iconBg: 'bg-sky-500/20', link: '/departments/office-unit', show: canAccessOfficeUnit },
    { id: 'department-followup', name: 'مدير القسم', subtitle: 'السيد علي صباح حسن', badge: 'الإشراف المركزي', count: 'متابعة الأقسام والشعب', btnLabel: 'دخول لمدير القسم', icon: <LayoutDashboard className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-blue-600 dark:text-blue-400', iconBg: 'bg-blue-500/20', link: '/departments/department-followup', show: canAccessDepartmentFollowup },
    { id: 'users', name: 'إدارة المستخدمين والصلاحيات', subtitle: 'إشراف إدارة النظام', badge: 'الأمان والتصنيف', count: 'المستخدمين وأذونات المواقف', btnLabel: 'دخول للإدارة', icon: <ShieldCheck className="w-8 h-8 sm:w-10 sm:h-10 shrink-0" />, iconColor: 'text-indigo-600 dark:text-indigo-400', iconBg: 'bg-indigo-500/20', link: '/users', show: isAdmin },
  ], [canAccessAdmin, canAccessLogistics, canAccessTankers, canAccessPrivateTrans, canAccessCentral, canAccessWestern, canAccessMiddle, canAccessSouthern, canAccessPerformance, canAccessOfficeUnit, canAccessDepartmentFollowup, isAdmin]);

  // دمج التعديلات المتزامنة لحظياً وتلقائياً مع الهيكلية التنظيمية (وحدة الجودة)
  const divisions = useMemo(() => {
    const effectiveChart = orgChartData || liveOrgChart || OFFICIAL_CHART_DATA;
    const branches = effectiveChart.branches || OFFICIAL_CHART_DATA.branches;
    const verticalUnits = getVerticalUnits(effectiveChart);

    // خريطة استخراج ومطابقة الشعب والوحدات من الهيكلية المعتمدة
    const orgMap: Record<string, { name?: string; head?: string; manualHeadOverride?: boolean; unitsCount?: number }> = {};

    const findBranch = (branchId: string, keyword: string) => {
      return branches.find(b => b.id === branchId || b.id.includes(keyword) || b.name.includes(keyword));
    };

    const findVerticalUnit = (unitId: string, keyword: string) => {
      return verticalUnits.find(u => u.id === unitId || u.name.includes(keyword));
    };

    const formatHead = (head?: string, defaultTitle: string = 'مسؤول الشعبة') => {
      if (!head) return undefined;
      const clean = formatTripleHeadName(head.trim());
      if (!clean || clean === 'السيد' || clean === 'السيدة' || clean === '-') return undefined;
      if (clean.startsWith('مسؤول') || clean.startsWith('السيد') || clean.startsWith('السيدة')) {
        return clean.startsWith('مسؤول') ? clean : `${defaultTitle}: ${clean}`;
      }
      return `${defaultTitle}: ${clean}`;
    };

    // 1. شعبة الإدارة والحاسبة
    const bAdmin = findBranch('branch_admin', 'الادارة') || findBranch('branch_admin', 'الإدارة');
    if (bAdmin) {
      orgMap['admin'] = {
        name: bAdmin.name,
        head: formatHead(bAdmin.head, 'مسؤول الشعبة'),
        manualHeadOverride: Boolean((bAdmin as any).manualHeadOverride),
        unitsCount: Array.isArray(bAdmin.units) ? bAdmin.units.length : undefined,
      };
    }

    // 2. شعبة المتابعة اللوجستية
    const bLogistics = findBranch('branch_logistics', 'اللوجستية');
    if (bLogistics) {
      orgMap['logistics'] = {
        name: bLogistics.name,
        head: formatHead(bLogistics.head, 'مسؤول الشعبة'),
        manualHeadOverride: Boolean((bLogistics as any).manualHeadOverride),
        unitsCount: Array.isArray(bLogistics.units) ? bLogistics.units.length : undefined,
      };
    }

    // 3. شعبة متابعة الحوضيات
    const bTankers = findBranch('branch_tankers', 'الحوضيات');
    if (bTankers) {
      orgMap['tankers'] = {
        name: bTankers.name,
        head: formatHead(bTankers.head, 'مسؤول الشعبة'),
        manualHeadOverride: Boolean((bTankers as any).manualHeadOverride),
        unitsCount: Array.isArray(bTankers.units) ? bTankers.units.length : undefined,
      };
    }

    // 4. شعبة متابعة المنطقة الجنوبية وفرع واسط
    const bSouthern = findBranch('branch_southern', 'الجنوبية');
    if (bSouthern) {
      orgMap['southern'] = {
        name: bSouthern.name,
        head: formatHead(bSouthern.head, 'مسؤول الشعبة'),
        manualHeadOverride: Boolean((bSouthern as any).manualHeadOverride),
        unitsCount: Array.isArray(bSouthern.units) ? bSouthern.units.length : undefined,
      };
    }

    // 5. شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد
    const bCentral = findBranch('branch_central', 'المركزية');
    if (bCentral) {
      orgMap['central'] = {
        name: bCentral.name,
        head: formatHead(bCentral.head, 'مسؤول الشعبة'),
        manualHeadOverride: Boolean((bCentral as any).manualHeadOverride),
        unitsCount: Array.isArray(bCentral.units) ? bCentral.units.length : undefined,
      };
    }

    // 6. شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى
    const bWestern = findBranch('branch_western', 'الغربية');
    if (bWestern) {
      orgMap['western'] = {
        name: bWestern.name,
        head: formatHead(bWestern.head, 'مسؤول الشعبة'),
        manualHeadOverride: Boolean((bWestern as any).manualHeadOverride),
        unitsCount: Array.isArray(bWestern.units) ? bWestern.units.length : undefined,
      };
    }

    // 7. شعبة متابعة فروع الفرات الأوسط
    const bMiddle = findBranch('branch_middle_euph', 'الفرات');
    if (bMiddle) {
      orgMap['middle-euphrates'] = {
        name: bMiddle.name,
        head: formatHead(bMiddle.head, 'مسؤول الشعبة'),
        manualHeadOverride: Boolean((bMiddle as any).manualHeadOverride),
        unitsCount: Array.isArray(bMiddle.units) ? bMiddle.units.length : undefined,
      };
    }

    // 8. شعبة النقل الأهلي
    const bPrivate = findBranch('branch_private_trans', 'الاهلي') || findBranch('branch_private_trans', 'الأهلي');
    if (bPrivate) {
      orgMap['private-transport'] = {
        name: bPrivate.name,
        head: formatHead(bPrivate.head, 'مسؤول الشعبة'),
        manualHeadOverride: Boolean((bPrivate as any).manualHeadOverride),
        unitsCount: Array.isArray(bPrivate.units) ? bPrivate.units.length : undefined,
      };
    }

    // 9. وحدة الجودة وتقييم الأداء المؤسسي
    const uQuality = findVerticalUnit('indep_quality', 'الجودة');
    if (uQuality) {
      const qHead = formatHead(uQuality.head, 'مسؤول الوحدة') || 'مسؤول الوحدة: بدون مسؤول';
      orgMap['performance'] = {
        name: uQuality.name,
        head: qHead,
        manualHeadOverride: Boolean((uQuality as any).manualHeadOverride),
      };
    }

    // 10. وحدة المكتب
    const uOffice = findVerticalUnit('indep_office', 'المكتب');
    if (uOffice) {
      orgMap['office-unit'] = {
        name: uOffice.name,
        head: uOffice.head || undefined,
        manualHeadOverride: Boolean((uOffice as any).manualHeadOverride),
      };
    }

    const canonicalDivisions = [
      { id: 'admin', name: 'شعبة الإدارة والحاسبة', shortName: 'الإدارة' },
      { id: 'logistics', name: 'شعبة المتابعة اللوجستية', shortName: 'اللوجستية' },
      { id: 'tankers', name: 'شعبة متابعة الحوضيات', shortName: 'الحوضيات' },
      { id: 'private-transport', name: 'شعبة النقل الأهلي', shortName: 'النقل الأهلي' },
      { id: 'central', name: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', shortName: 'المركزية' },
      { id: 'western', name: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', shortName: 'الغربية' },
      { id: 'middle-euphrates', name: 'شعبة متابعة فروع الفرات الأوسط', shortName: 'الفرات الأوسط' },
      { id: 'southern', name: 'شعبة متابعة المنطقة الجنوبية وفرع واسط', shortName: 'الجنوبية' },
      { id: 'performance', name: 'وحدة الجودة وتقييم الأداء المؤسسي', shortName: 'الجودة' },
      { id: 'office-unit', name: 'وحدة المكتب', shortName: 'المكتب' },
    ];
    const cadreMap = getActiveStaffByDivisionMap(canonicalDivisions, cachedStaff);

    return baseDivisions.map(div => {
      const orgItem = orgMap[div.id];
      const override = divisionOverrides[div.id];
      const cadreInDiv = cadreMap.byDivision[div.id]?.length || 0;

      // أولوية متزامنة وذكية: مخطط الهيكلية التنظيمية هو المرجع المعتمد للعنوان والوحدات
      const effectiveName = orgItem?.name || (override?.name && override.name.trim() !== '' ? override.name : div.name);
      // مسؤول الشعبة/الوحدة الرسمي المعتمد: يحترم التعديل اليدوي الصريح في الهيكلية أولاً، وإلا يستخرج من جدول الملاك المحدث
      const rosterManager = getDivisionManagerFromRoster(div.id, cachedStaff);
      const rawSubtitle = (orgItem?.manualHeadOverride && orgItem?.head)
        ? orgItem.head
        : (rosterManager?.subtitle || orgItem?.head || div.subtitle);
      const effectiveSubtitle = rawSubtitle ? formatTripleHeadName(rawSubtitle) : rawSubtitle;

      // حساب وتوليد بادج الوحدات المتزامن مع عدد وحدات الشعبة في الهيكلية التنظيمية
      let dynamicBadge = div.badge;
      if (orgItem?.unitsCount !== undefined && orgItem.unitsCount > 0) {
        const uCount = orgItem.unitsCount;
        const uStr = uCount === 1 ? 'وحدة واحدة' : uCount === 2 ? 'وحدتان' : `${uCount} وحدات`;
        if (div.badge?.includes('•')) {
          const parts = div.badge.split('•');
          dynamicBadge = `${uStr} • ${parts.slice(1).join('•').trim()}`;
        } else {
          dynamicBadge = uStr;
        }
      }

      return {
        ...div,
        name: effectiveName,
        subtitle: effectiveSubtitle,
        badge: override?.badge !== undefined && override.badge.trim() !== '' ? override.badge : dynamicBadge,
        count: override?.count !== undefined && override.count.trim() !== '' ? override.count : div.count,
        cadreCount: cadreInDiv
      };
    });
  }, [baseDivisions, orgChartData, liveOrgChart, divisionOverrides, cachedStaff]);

  const visibleDivisions = useMemo(() => divisions.filter(d => d.show), [divisions]);

  // فتح نافذة تعديل بيانات البطاقة
  const handleOpenEditCard = useCallback((item: DivisionItem) => {
    setEditingCard({
      id: item.id,
      name: item.name,
      subtitle: item.subtitle || '',
      badge: item.badge || '',
      count: item.count || ''
    });
  }, []);

  // حفظ تعديلات البطاقة بقاعدة البيانات ومزامنتها لحظياً مع الهيكلية التنظيمية
  const handleSaveCardEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCard) return;
    setIsSavingCard(true);

    const updatedOverrides = {
      ...divisionOverrides,
      [editingCard.id]: {
        name: editingCard.name.trim(),
        subtitle: editingCard.subtitle.trim(),
        badge: editingCard.badge.trim(),
        count: editingCard.count.trim(),
      }
    };

    try {
      // Automatic bi-directional synchronization with Org Chart, users_login, roles & permissions!
      await syncHomepageCardChange(
        editingCard.id,
        {
          name: editingCard.name.trim(),
          subtitle: editingCard.subtitle.trim(),
          badge: editingCard.badge?.trim() || '',
          count: editingCard.count?.trim() || ''
        },
        profile || user
      );

      setDivisionOverrides(updatedOverrides);
      globalShowAlert("تم تحديث البطاقة ومزامنتها تلقائياً مع الهيكلية التنظيمية وحسابات الملاك والصلاحيات بنجاح", "success");
      setEditingCard(null);
    } catch (err: any) {
      console.warn("Client sync failed, using server API fallback:", err?.message);
      try {
        const token = await user?.getIdToken?.() || await auth.currentUser?.getIdToken();
        const res = await fetch('/api/main-portal-divisions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {})
          },
          body: JSON.stringify(updatedOverrides)
        });
        const resData = await res.json();
        if (resData.success) {
          setDivisionOverrides(updatedOverrides);
          globalShowAlert("تم تحديث مسمى الشعبة والمسؤول بنجاح", "success");
          setEditingCard(null);
        } else {
          throw new Error(resData.error || "فشل الحفظ عبر الخادم");
        }
      } catch (serverErr: any) {
        console.error(serverErr);
        globalShowAlert("فشل في حفظ التعديل: " + (serverErr?.message || ""), "error");
      }
    } finally {
      setIsSavingCard(false);
    }
  };

  // استعادة الاسم والمسؤول الافتراضي للبطاقة
  const handleResetCardDefault = async () => {
    if (!editingCard) return;
    setIsSavingCard(true);

    const updatedOverrides = { ...divisionOverrides };
    delete updatedOverrides[editingCard.id];

    try {
      await setDoc(doc(db, 'system_settings', 'main_portal_divisions'), updatedOverrides);
      setDivisionOverrides(updatedOverrides);
      globalShowAlert("تمت استعادة المسمى والمسؤول الافتراضي لهذه البطاقة", "success");
      setEditingCard(null);
    } catch (err: any) {
      console.error(err);
      globalShowAlert("حدث خطأ أثناء استعادة الافتراضي", "error");
    } finally {
      setIsSavingCard(false);
    }
  };

  const isExternal = !isProgrammer && isExternalInquiryUser(effectiveUser);
  const userEntity = getUserExternalEntity(effectiveUser);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#060f0b]">
        <div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  const renderExternalCardIcon = (type: ExternalPortalCard['iconType']) => {
    switch (type) {
      case 'search': return <Search className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      case 'southern': return <FileSpreadsheet className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      case 'middle': return <Layers className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      case 'western': return <Flame className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      case 'central': return <Building2 className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      case 'transport': return <Truck className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      case 'tankers': return <Navigation className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      case 'fuel': return <Droplets className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      case 'committees': return <ShieldCheck className="w-10 h-10 sm:w-12 sm:h-12 shrink-0 text-cyan-400" />;
      case 'generators': return <Zap className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />;
      default: return <ShieldCheck className="w-10 h-10 sm:w-12 sm:h-12 shrink-0 text-indigo-400" />;
    }
  };

  if (isExternal) {
    const externalCards = getExternalUserCards(effectiveUser);
    const isSingleCard = externalCards.length === 1;

    const currentExternalEntity = (
      getUserExternalEntity(effectiveUser) ||
      effectiveUser?.externalEntity || 
      effectiveUser?.workplace || 
      effectiveUser?.assignedBranch || 
      (Array.isArray(effectiveUser?.externalEntities) && effectiveUser.externalEntities[0]) || 
      ''
    );

    let portalSubtitle = 'بوابة المواقف والمتابعة المخصصة';
    if (isSingleCard) {
      if (externalCards[0].id === 'inquiries') {
        portalSubtitle = 'مكتب الاستعلامات والمتابعة';
      } else if (externalCards[0].id === 'logistics_committees') {
        portalSubtitle = 'متابعة اللجان التحقيقية والدائمية';
      } else if (externalCards[0].id === 'reports_minister') {
        portalSubtitle = 'تقارير مكتب السيد الوزير';
      } else if (externalCards[0].id === 'reports_deputy') {
        portalSubtitle = 'تقارير مكتب السيد وكيل الوزارة';
      } else if (externalCards[0].id === 'logistics_generators') {
        portalSubtitle = 'متابعة حصص المولدات السكنية';
      } else if (externalCards[0].id === 'western_hse') {
        portalSubtitle = 'متابعة تقييم الأداء الشهري للسلامة والبيئة (HSE)';
      } else if (externalCards[0].id === 'fuel_reports') {
        portalSubtitle = 'تقارير حركة المشتقات النفطية والوقود';
      } else if (externalCards[0].id === 'tankers_system') {
        portalSubtitle = 'نظام ومواقف حركة الحوضيات';
      } else if (externalCards[0].id === 'private_transport') {
        portalSubtitle = 'مواقف واعتماد النقل الأهلي';
      } else if (externalCards[0].id.includes('position')) {
        portalSubtitle = 'بوابة المواقف والمتابعة الميدانية';
      }
    } else if (externalCards.every(c => c.id.includes('position'))) {
      portalSubtitle = 'بوابة المواقف والمتابعة الميدانية';
    }

    return (
      <DashboardLayout>
        <div className="min-h-full flex flex-col justify-start w-full relative z-10 pt-2 sm:pt-4 pb-8">
          <div className="text-center mb-6 sm:mb-8 space-y-2.5 relative z-10">
             <h2 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight text-slate-900 dark:text-white">
               وزارة النفط - شركة توزيع المنتجات النفطية
             </h2>
             <h3 className="text-base sm:text-xl md:text-2xl font-black text-indigo-700 dark:text-indigo-300">
               {portalSubtitle}
             </h3>
             <div className="inline-block mt-2 px-5 sm:px-7 py-1.5 sm:py-2 border rounded-full shadow-sm bg-indigo-50/90 border-indigo-200 dark:bg-indigo-950/50 dark:border-indigo-800">
                <p className="text-xs sm:text-sm font-extrabold text-indigo-800 dark:text-indigo-200">
                   {userEntity || 'الجهة الخارجية التابعة للشركة'}
                </p>
             </div>
          </div>

          {/* بطاقات الجهات الخارجية */}
          {isSingleCard ? (
            <div className="max-w-xl mx-auto px-4 w-full relative z-10">
               {externalCards.map(card => (
                 <Link 
                   key={card.id}
                   href={card.href} 
                   prefetch={true}
                   className={`group relative flex flex-col items-center text-center p-6 sm:p-8 rounded-3xl bg-gradient-to-br ${card.gradient} border ${card.borderGlow} transition-transform duration-200 ease-out hover:-translate-y-1 gap-5 overflow-hidden shadow-sm hover:shadow-md`}
                 >
                    <div className={`h-16 w-16 sm:h-20 sm:w-20 rounded-2xl ${card.iconBg} flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105`}>
                       {renderExternalCardIcon(card.iconType)}
                    </div>
                    
                    <div>
                       <span className={`text-[12px] font-medium px-3 py-0.5 rounded-full border ${card.badgeStyle}`}>
                          {card.category}
                       </span>
                       <h3 className="text-[16px] md:text-[18px] font-bold text-slate-900 dark:text-white mt-2.5">
                          {card.title}
                       </h3>
                       <p className="text-[12px] md:text-[13px] font-normal text-slate-600 dark:text-slate-300 mt-2 max-w-md mx-auto leading-relaxed">
                          {card.desc}
                       </p>
                    </div>

                    <div className={`w-full sm:w-auto px-6 py-2.5 rounded-xl text-white font-semibold text-[13px] flex items-center justify-center gap-2 shadow-md ${card.btnClass} mt-auto`}>
                       <span>{card.btnLabel}</span>
                       <ArrowLeft className="w-4 h-4 shrink-0 group-hover:translate-x-[-2px] transition-transform duration-200" />
                    </div>
                 </Link>
               ))}
            </div>
          ) : (
            <div className="max-w-7xl mx-auto px-3 sm:px-6 w-full relative z-10">
               <div className="grid grid-cols-2 portrait:grid-cols-2 landscape:grid-cols-3 md:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-6">
                 {externalCards.map(card => (
                   <Link 
                     key={card.id}
                     href={card.href} 
                     prefetch={true}
                     className={`group relative flex flex-col items-center text-center p-5 sm:p-6 rounded-3xl bg-gradient-to-br ${card.gradient} border ${card.borderGlow} transition-transform duration-200 ease-out hover:-translate-y-1 justify-between gap-4 overflow-hidden shadow-sm hover:shadow-md min-h-[280px]`}
                   >
                      <div className="flex flex-col items-center gap-3 w-full">
                        <div className={`h-14 w-14 sm:h-16 sm:w-16 rounded-2xl ${card.iconBg} flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105`}>
                           {renderExternalCardIcon(card.iconType)}
                        </div>
                        
                        <div>
                           <span className={`text-[12px] font-medium px-2.5 py-0.5 rounded-full border ${card.badgeStyle}`}>
                              {card.category}
                           </span>
                           <h3 className="text-[16px] md:text-[18px] font-bold text-slate-900 dark:text-white mt-2">
                              {card.title}
                           </h3>
                           <p className="text-[12px] md:text-[13px] font-normal text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed line-clamp-3">
                              {card.desc}
                           </p>
                        </div>
                      </div>

                      <div className={`w-full px-4 py-2 rounded-xl text-white font-semibold text-[13px] flex items-center justify-center gap-2 shadow-md ${card.btnClass} mt-auto`}>
                         <span>{card.btnLabel}</span>
                         <ArrowLeft className="w-3.5 h-3.5 shrink-0 group-hover:translate-x-[-2px] transition-transform duration-200" />
                      </div>
                   </Link>
                 ))}
               </div>
            </div>
          )}
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
       <div className="min-h-full flex flex-col justify-start w-full relative z-10 pt-2 sm:pt-4 pb-8">
         {/* الواجهة: لوحة عنوان بهوية نفطية (أخضر بترولي + ذهبي) */}
         <section className="max-w-7xl mx-auto w-full px-3 sm:px-6 mb-3 sm:mb-4 relative z-10">
           <div className="relative overflow-hidden rounded-2xl sm:rounded-[1.5rem] bg-gradient-to-l from-[#06231a] via-[#0b3a2b] to-[#0f4c39] text-white shadow-xl border border-[#d4a72c]/40">
             <span aria-hidden className="opdc-hero-grid pointer-events-none absolute inset-0" />
             <span aria-hidden className="pointer-events-none absolute -top-24 -left-16 w-72 h-72 rounded-full bg-[#d4a72c] opacity-20 blur-3xl" />
             <span aria-hidden className="pointer-events-none absolute -bottom-28 right-10 w-72 h-72 rounded-full bg-[#2dd4bf] opacity-15 blur-3xl" />
             <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-l from-transparent via-[#e6c35c] to-transparent" />

             <div className="relative px-3 py-3 sm:px-6 sm:py-4 flex items-center gap-3 sm:gap-5">
               {/* شعار الشركة: قرص أبيض صغير */}
               <div className="shrink-0 w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-white p-1.5 sm:p-2 shadow-lg ring-2 sm:ring-4 ring-[#d4a72c]/50">
                 {/* eslint-disable-next-line @next/next/no-img-element */}
                 <img src="/logo.svg" alt="شعار شركة توزيع المنتجات النفطية" className="w-full h-full object-contain" />
               </div>
               <div className="min-w-0 flex-1 text-right">
                 <p className="hidden sm:block text-[12px] sm:text-[13px] font-bold text-[#f3d98a] truncate">وزارة النفط • شركة توزيع المنتجات النفطية</p>
                 <h1 className="text-[18px] leading-snug sm:text-2xl lg:text-[28px] font-black tracking-tight">قسم التنسيق والمتابعة المركزي</h1>
                 <p className="text-[12px] sm:text-sm font-bold text-emerald-50/85 truncate">اللوحة المركزية لإدارة الشعب والوحدات</p>
               </div>
               <div className="flex shrink-0 flex-col items-end gap-1.5">
                 <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/10 border border-white/15 text-sm font-bold">
                   <LayoutDashboard className="w-4 h-4 text-[#f3d98a]" aria-hidden />
                   {visibleDivisions.length} تشكيلات متاحة لك
                 </span>
                 {isTopDirectorOrAdmin && (
                   <PublicViewLinksButton userName={effectiveUser?.name} />
                 )}
                 {canEditPortalCards && (
                   <Link
                     href="/departments/performance?tab=org_chart"
                     className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#d4a72c] hover:bg-[#e6c35c] text-[#1d1503] text-sm font-black transition-colors"
                     title="الانتقال إلى مخطط الهيكلية التنظيمية في وحدة الجودة"
                   >
                     <Network className="w-4 h-4" aria-hidden />
                     مخطط الهيكلية
                   </Link>
                 )}
               </div>
             </div>
           </div>
         </section>

         {/* شريط المهام العاجلة لمدير القسم والوكلاء ومسؤولي الشعب */}
         <UrgentManagerBar effectiveUser={effectiveUser} />

         {/* الوضع السهل الافتراضي للموظف العادي (4 بطاقات كبيرة وواضحة مع خيار عرض كل التشكيلات) */}
         {(() => {
           const effRole = String(effectiveUser?.role || '').toLowerCase();
           const isEasyEmployee = effRole === 'employee' && !isProgrammerRole(effectiveUser);
           if (!isEasyEmployee) {
             return (
               <>
                 {/* ملفي الشخصي */}
                 <div className="max-w-7xl mx-auto mb-4 sm:mb-5 px-3 sm:px-6 relative z-10 w-full">
                    <Link
                      href="/employee-profile"
                      prefetch={true}
                      className="group relative flex flex-row items-center gap-3 sm:gap-5 p-2.5 sm:p-3 pr-4 sm:pr-5 rounded-2xl sm:rounded-[1.25rem] bg-white border-2 border-slate-200 shadow-sm hover:shadow-lg hover:border-[#d4a72c] transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-0.5 overflow-hidden dark:bg-[#0a1812] dark:border-slate-700/80 dark:hover:border-[#e6c35c]"
                    >
                       <span aria-hidden className="absolute inset-y-0 right-0 w-1.5 sm:w-2 bg-gradient-to-b from-[#d4a72c] to-[#0f766e]" />
                       <div className="flex items-center gap-3 flex-1 min-w-0">
                          <div className="relative shrink-0">
                             <div className="h-11 w-11 sm:h-14 sm:w-14 rounded-xl border-2 border-[#d4a72c] overflow-hidden flex items-center justify-center bg-slate-50 dark:bg-[#0f2219]">
                                {displayPhoto ? (
                                   <img src={displayPhoto} alt="" className="w-full h-full object-cover" />
                                ) : (
                                   <UserCheck className="w-9 h-9 text-[#0f766e] dark:text-[#5eead4]" aria-hidden />
                                )}
                             </div>
                             <span className="absolute -bottom-1 -left-1 p-1 bg-emerald-600 rounded-lg text-white shadow">
                                <Sparkles className="w-3.5 h-3.5" aria-hidden />
                             </span>
                          </div>
                          <div className="text-right flex-1 min-w-0">
                             <span className="hidden sm:inline text-[12px] font-bold text-[#8a6a12] dark:text-[#f3d98a]">الخدمات الشخصية للموظف</span>
                             <h2 className="text-[15px] sm:text-[18px] font-black text-slate-950 dark:text-white leading-snug truncate">
                                ملفي الشخصي{displayName ? ` — ${displayName}` : ''}
                             </h2>
                             <p className="hidden lg:block text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed truncate">
                                الخدمات، الإجازات، الزمنيات، الحضور، الإيفادات، وكلمة المرور والصورة
                             </p>
                          </div>
                       </div>
                       <span className="shrink-0 min-h-[40px] sm:min-h-[44px] px-3 sm:px-5 rounded-xl flex items-center justify-center gap-1.5 text-[13px] sm:text-[15px] font-black text-white bg-[#0f766e] group-hover:bg-[#115e59] dark:bg-[#2dd4bf] dark:text-[#04110b] dark:group-hover:bg-[#5eead4] transition-colors">
                          <span className="hidden sm:inline">دخول لملفي الشخصي</span><span className="sm:hidden">دخول</span>
                          <ArrowLeft className="w-5 h-5 shrink-0 transition-transform group-hover:-translate-x-1" aria-hidden />
                       </span>
                    </Link>
                 </div>

                 {/* عنوان قسم الشعب */}
                 <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 mb-2.5 sm:mb-3 flex items-center gap-3">
                   <span className="w-1.5 h-7 rounded-full bg-gradient-to-b from-[#d4a72c] to-[#0f766e]" aria-hidden />
                   <h2 className="text-[18px] sm:text-[22px] font-black text-slate-950 dark:text-white">الشعب والوحدات</h2>
                   {!staffCloudSynced && (
                     <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                       <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                       جاري التحديث من السيرفر...
                     </span>
                   )}
                   <span className="flex-1 h-px bg-slate-200 dark:bg-slate-700/70" aria-hidden />
                 </div>

                 {/* الشبكة: عمودان للموبايل العمودي، 3 للأفقي والتابلت، 4 للحاسوب العريض */}
                 <div className="grid grid-cols-2 landscape:grid-cols-3 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5 px-3 sm:px-6 max-w-7xl mx-auto w-full no-print">
                    {visibleDivisions.map((item) => (
                       <DashboardCard
                          key={`card-${item.id}`}
                          item={item}
                          isSyncing={!staffCloudSynced}
                       />
                    ))}
                 </div>
               </>
             );
           }

           return (
             <>
               <EasyEmployeeHomePanel
                 effectiveUser={effectiveUser}
                 displayName={displayName}
                 visibleDivisionsCount={visibleDivisions.length}
                 showAllDivisions={showAllDivisions}
                 onToggleShowAllDivisions={toggleShowAllDivisions}
               />

               {showAllDivisions && visibleDivisions.length > 0 && (
                 <>
                   <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 mb-2.5 sm:mb-3 flex items-center gap-3">
                     <span className="w-1.5 h-7 rounded-full bg-gradient-to-b from-[#d4a72c] to-[#0f766e]" aria-hidden />
                     <h2 className="text-[18px] sm:text-[22px] font-black text-slate-950 dark:text-white">الشعب والوحدات المتاحة لك</h2>
                     <span className="flex-1 h-px bg-slate-200 dark:bg-slate-700/70" aria-hidden />
                   </div>
                   <div className="grid grid-cols-2 landscape:grid-cols-3 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5 px-3 sm:px-6 max-w-7xl mx-auto w-full no-print">
                      {visibleDivisions.map((item) => (
                         <DashboardCard
                            key={`card-${item.id}`}
                            item={item}
                            isSyncing={!staffCloudSynced}
                         />
                      ))}
                   </div>
                 </>
               )}
             </>
           );
         })()}

         {/* نافذة تعديل بيانات بطاقة الشعبة / التشكيل بالواجهة الرئيسية */}
         {editingCard && (
           <div 
             className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in"
             dir="rtl"
             onClick={() => setEditingCard(null)}
           >
             <div 
               className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in zoom-in-95"
               onClick={e => e.stopPropagation()}
             >
               <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/40">
                 <div className="flex items-center gap-3">
                   <div className="w-10 h-10 rounded-2xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-500/20">
                     <Edit3 className="w-5 h-5" />
                   </div>
                   <div>
                     <h3 className="font-black text-sm text-slate-800 dark:text-white">
                       تعديل بيانات الشعبة والمسؤول بالواجهة
                     </h3>
                     <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                       تنعكس هذه التعديلات فوراً على البطاقة في الصفحة الرئيسية
                     </p>
                   </div>
                 </div>
                 <button 
                   onClick={() => setEditingCard(null)}
                   className="w-8 h-8 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition flex items-center justify-center"
                 >
                   <X className="w-4 h-4" />
                 </button>
               </div>

               <form onSubmit={handleSaveCardEdit} className="p-5 space-y-3.5">
                 <div>
                   <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                     مسمى الشعبة / البطاقة:
                   </label>
                   <input
                     type="text"
                     value={editingCard.name}
                     onChange={e => setEditingCard({ ...editingCard, name: e.target.value })}
                     placeholder="مثال: شعبة المتابعة اللوجستية..."
                     required
                     className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition"
                   />
                 </div>

                 <div>
                   <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                     المسؤول عن الشعبة (الاسم والمنصب الظاهر بالبطاقة):
                   </label>
                   <input
                     type="text"
                     list="card-staff-datalist"
                     value={editingCard.subtitle}
                     onChange={e => setEditingCard({ ...editingCard, subtitle: e.target.value })}
                     placeholder="مثال: مسؤول الشعبة: السيد حيدر رحمن خليف..."
                     className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition"
                   />
                   <datalist id="card-staff-datalist">
                     {STAFF_DATA.map(st => (
                       <option key={st.id} value={`مسؤول الشعبة: السيد/ة ${st.name}`}>{st.name} — {st.jobTitle} ({st.department})</option>
                     ))}
                   </datalist>
                   <p className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1 font-semibold">
                     ⚡ التعديل هنا ينعكس تلقائياً وفورياً على الهيكلية التنظيمية، وجدول الملاك، وصلاحيات وحسابات الموظفين.
                   </p>
                 </div>

                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                   <div>
                     <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                       البادج التعريفي:
                     </label>
                     <input
                       type="text"
                       value={editingCard.badge}
                       onChange={e => setEditingCard({ ...editingCard, badge: e.target.value })}
                       placeholder="مثال: المتابعة واللوجستيات..."
                       className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition"
                     />
                   </div>
                   <div>
                     <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                       الوصف الإحصائي / المهام:
                     </label>
                     <input
                       type="text"
                       value={editingCard.count}
                       onChange={e => setEditingCard({ ...editingCard, count: e.target.value })}
                       placeholder="مثال: 7 أقسام عمل ومتابعة..."
                       className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition"
                     />
                   </div>
                 </div>

                 <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                   <button
                     type="button"
                     onClick={handleResetCardDefault}
                     disabled={isSavingCard}
                     className="px-3 py-2 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 transition flex items-center gap-1"
                     title="إلغاء التخصيص والعودة للاسم والمسؤول الافتراضي"
                   >
                     <RotateCcw className="w-3.5 h-3.5" />
                     <span>استعادة الافتراضي</span>
                   </button>

                   <div className="flex items-center gap-2">
                     <button
                       type="button"
                       onClick={() => setEditingCard(null)}
                       className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                     >
                       إلغاء
                     </button>
                     <button
                       type="submit"
                       disabled={isSavingCard || !editingCard.name.trim()}
                       className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-700 hover:to-amber-600 shadow-md shadow-amber-500/20 disabled:opacity-50 transition flex items-center gap-1.5"
                     >
                       <Check className="w-3.5 h-3.5" />
                       <span>{isSavingCard ? 'جاري الحفظ...' : 'حفظ التعديل'}</span>
                     </button>
                   </div>
                 </div>
               </form>
             </div>
           </div>
         )}

       </div>
    </DashboardLayout>
  );
}

// FORCE_DEPLOY_SYNC_1794122073907

// FINAL_VERCEL_DEPLOY_1794124664640

// PRODUCTION_DEPLOY_LOCK_1794124963006

// FINAL_VERCEL_LOCK_1794127269432

// PRODUCTION_RELEASE_1794127425223
