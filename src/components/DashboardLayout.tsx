/* eslint-disable @next/next/no-img-element */
"use client";

import { isWriteLevel, hasStaffToolPerm, expandInternalDivisionPermissions } from '@/lib/permissionActions';
import React, { useState, Suspense, useRef, useEffect, useCallback } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { Briefcase, Users, ShieldCheck, ShieldAlert, Plus, Trash2, Edit, X, Eye, EyeOff, Search, CheckCircle2, AlertTriangle, Activity, History, Key, Home, Archive, BookOpen, ClipboardList, PenTool, Fingerprint, Mail, Send, FileText, Settings, Radio, Zap, Cpu, UserCheck, User, MapPin, Droplet, Factory, Warehouse, Wrench, RefreshCw, Truck, MessageSquare, MessageSquareCode, Ban, Unlock, ArrowDownCircle, LayoutDashboard, BarChart, CheckSquare, BarChart3, Building, Scale, Layers, FileSpreadsheet, Clock, Globe, TrendingUp, ClipboardCheck, FileSignature, Menu, ArrowRight, ArrowLeft, Sparkles, RefreshCcw, Sun, Moon, Bell, UserCircle, LogOut, Megaphone, Download, UploadCloud, Building2, MapPinned, Fuel, Flame, Wheat, Store, Droplets, CreditCard, PackageCheck, Package, Banknote, PieChart, BarChart2, Calendar, Play, Check, CheckCheck, UserPlus, DownloadCloud, CheckCircle, Plane, Table2, GraduationCap, Lightbulb, Award, Network, FolderLock, HelpCircle, Map, Target, Bus, Info, MoreVertical, MessagesSquare, HardDriveDownload } from 'lucide-react';
import { auth, db } from '@/lib/firebase';
import { signOut, updatePassword, updateProfile } from 'firebase/auth';
import { loadCommitteesForNotif } from '@/lib/committeesNotifFeed';
import { doc, onSnapshot, updateDoc, setDoc, getDoc, deleteDoc, writeBatch, collection, query, orderBy, where, limit } from 'firebase/firestore';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { logActivity } from '@/lib/activityLog';
import { installGlobalQuotaSafeStorage, cleanupBloatedStorage, saveCompactNotifsHistory } from '@/lib/safeStorage';
import { resolveNotificationTarget, resolveDivisionNotifMeta } from '@/lib/divisionBroadcasts';
import { standardizeAllInternalStaffInFirestore } from '@/lib/divisionStandardPermissions';
import { BRANCH_REPORTS, CATEGORY_TITLES } from '@/lib/branchReports';
import {
  hasTheatricalShownOnce,
  markTheatricalShownOnce,
  markNotifAsRead,
  startReadStateCloudSync,
  isNotifRead,
  getReadNotifIds,
  NOTIF_STATE_EVENT,
  getTheatricalBellLog,
  THEATRICAL_BELL_EVENT,
  makeReadChecker,
  logTheatricalToBell,
} from '@/lib/notificationReadState';
import { playChatTone } from '@/lib/chatSound';
import { soundEffects } from '@/lib/soundEffects';
// بيانات اللجان الأولية (ملف كبير) تُحمَّل فقط عند الحاجة وليس مع كل صفحة
const loadSeedCommittees = (): Promise<any[]> => import('@/data/committees_2026_seed.json').then((m: any) => (m.default || m) as any[]).catch(() => []);
import { compressAvatarFile } from '@/lib/imageCompression';
import { isSupervisoryRole, isExecutiveMarginRole, isProgrammerRole, isTopDepartmentLeadership, isDivisionSupervisory, getEntityNoun, isSameDepartment, isExternalInquiryUser, getUserExternalEntity, isCoordinationStaff, getExternalUserCards, canExternalUserAccessPath, type ExternalPortalCard, getDivisionKeyFromWorkplace } from '@/lib/departments';
import { sanitizeUserRoleAndPermissions, isNameMatch } from '@/lib/syncEngine';
import { buildQualityStaffRoster, readStaffCache, invalidateQualityRosterMemo, unmarkStaffDeleted } from '@/lib/qualityRoster';
import dynamic from 'next/dynamic';
import { isStandaloneMode } from '@/components/PwaInstaller';
import MobileBottomNav from '@/components/MobileBottomNav';
import { resolveEmployeeDivisionLink } from '@/lib/divisionRoutes';
import DisplaySettings from '@/components/DisplaySettings';
import HeaderClockVersion from '@/components/HeaderClockVersion';

// التنبيهات والترحيب والعارض تُحمَّل بعد ظهور الصفحة (لا تؤخر الفتح الأول)
const TheatricalMailAlert = dynamic(() => import('@/components/TheatricalMailAlert'), { ssr: false, loading: () => null });
const TheatricalCommitteesAlert = dynamic(() => import('@/components/TheatricalCommitteesAlert'), { ssr: false, loading: () => null });
const TheatricalProfileAlert = dynamic(() => import('@/components/TheatricalProfileAlert'), { ssr: false, loading: () => null });
const WorkdayGreeting = dynamic(() => import('@/components/WorkdayGreeting'), { ssr: false, loading: () => null });
const TheatricalMorningStatusAlert = dynamic(() => import('@/components/TheatricalMorningStatusAlert'), { ssr: false, loading: () => null });
const WeeklyBackupManager = dynamic(() => import('@/components/WeeklyBackupManager'), { ssr: false, loading: () => null });
const openWeeklyBackup = () => { try { window.dispatchEvent(new CustomEvent('openWeeklyBackupModal')); } catch { /* */ } };
const DocumentZoomViewer = dynamic(() => import('@/components/DocumentZoomViewer'), { ssr: false, loading: () => null });
const SuggestionsBox = dynamic(() => import('@/components/SuggestionsBox'), { ssr: false });
const StaffChat = dynamic(() => import('@/components/StaffChat'), { ssr: false, loading: () => null });
const openStaffChat = () => { try { window.dispatchEvent(new CustomEvent('open-staff-chat')); } catch { /* */ } };
const loadDeveloperSupportChat = () => import('@/components/DeveloperSupportChat');
const DeveloperSupportChat = dynamic(loadDeveloperSupportChat, { ssr: false, loading: () => null });
// تحميل الدردشة مسبقاً بهدوء بعد استقرار الصفحة (لا ينافس النقر على أيقونات الشعب عند الفتح)
if (typeof window !== 'undefined') {
  const warmChat = () => { loadDeveloperSupportChat().catch(() => {}); import('@/components/SuggestionsBox').catch(() => {}); };
  const ric = (window as any).requestIdleCallback;
  window.setTimeout(() => (ric ? ric(warmChat, { timeout: 6000 }) : warmChat()), 6000);
}

const getDeptRoute = (dept: string) => {
    switch(dept) {
        case 'مكتب مدير القسم':
        case 'مكتب المدير':                  return '/departments/department-followup';
        case 'وحدة المكتب':                  return '/departments/office-unit';
        case 'شعبة المتابعة اللوجستية':      return '/departments/logistics';
        case 'المتابعة المركزية':
        case 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد': return '/departments/central';
        case 'متابعة الغربية وكركوك':
        case 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى': return '/departments/western';
        case 'شعبة متابعة الفرات الاوسط':
        case 'شعبة متابعة فروع الفرات الأوسط': return '/departments/middle-euphrates';
        case 'شعبة متابعة الجنوبية وواسط':
        case 'شعبة متابعة المنطقة الجنوبية وفرع واسط': return '/departments/southern';
        case 'شعبة متابعة النقل الأهلي':
        case 'شعبة النقل الأهلي':             return '/departments/private-transport';
        case 'شعبة متابعة الحوضيات':         return '/departments/tankers';
        case 'وحدة تقييم الأداء':
        case 'وحدة الجودة وتقييم الأداء المؤسسي': return '/departments/performance';
        case 'الإدارة والحاسبة':
        case 'شعبة الإدارة والحاسبة':         return '/departments/admin';
        default: return '/';
    }
};

const processFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, callback: (base64: string) => void) => { 
  const file = e.target.files?.[0]; 
  if (!file) return;
  try {
    const compressed = await compressAvatarFile(file);
    callback(compressed);
  } catch {
    const reader = new FileReader();
    reader.onloadend = () => callback(reader.result as string);
    reader.readAsDataURL(file);
  }
};

const FUEL_REPORT_ICONS: Record<string, any> = {
  committees_monthly: ClipboardList,
  projects_monthly: Building2,
  field_tours_monthly: MapPinned,
  advanced_staff_monthly: Users,
  weekly_quantities: Fuel,
  factories_monthly: Factory,
  government_transport_monthly: Truck,
  lpg_sales_monthly: Flame,
  bakeries_white_oil_monthly: Wheat,
  white_oil_lpg_agencies_monthly: Store,
  stopped_quantities_monthly: Ban,
  packaged_oils_sales_monthly: Droplets,
  pos_sales_monthly: CreditCard,
  damaged_oils_sales_monthly: PackageCheck,
  oil_revenues_calibration_monthly: Banknote,
};


function DashboardLayoutContent({ children }: { children: React.ReactNode }) {
  const { user, profile, loading, authStatus } = useAuth() as any;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = searchParams.get('tab') || 'home';
  const currentReport = searchParams.get('report') || '';
  
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [showWideSidebarHint, setShowWideSidebarHint] = useState(false);
  const [sidebarHintSeconds, setSidebarHintSeconds] = useState(7);
  const [sidebarHintDismissed, setSidebarHintDismissed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try { return sessionStorage.getItem('opdc_sidebar_hint_dismissed') === '1'; } catch { return false; }
  });
  const layoutReady = !(loading || authStatus === 'loading');
  // «خمول الإقلاع»: الإشعارات والتنبيهات والاستماعات غير الأساسية تبدأ بعد ظهور الصفحة وبياناتها (فتح أول أسرع على كل الأجهزة)
  const [bootIdle, setBootIdle] = useState(false);
  useEffect(() => {
    if (!layoutReady || bootIdle) return;
    let done = false;
    const go = () => { if (!done) { done = true; setBootIdle(true); } };
    // بعد أول رسم للصفحة مباشرة (كان 2.5 ثانية فيتأخر ظهور الإشعارات وعدّادها)
    const t = window.setTimeout(go, 900);
    const ric = (window as any).requestIdleCallback;
    const id = ric ? ric(go, { timeout: 900 }) : null;
    return () => { done = true; window.clearTimeout(t); if (id && (window as any).cancelIdleCallback) (window as any).cancelIdleCallback(id); };
  }, [layoutReady, bootIdle]);
  // إخفاء القائمة الجانبية تلقائياً في الصفحات التي فيها جداول (لقراءة الجدول بالكامل)، وزر القائمة يعيدها كالمعتاد
  const sidebarUserToggledRef = useRef(false);
  const sidebarAutoCollapsedRef = useRef(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [supportUnreadCount, setSupportUnreadCount] = useState<number>(0);
  const [supportTheatricalAlert, setSupportTheatricalAlert] = useState<{
    id: string;
    sender: string;
    text: string;
    unreadCount: number;
  } | null>(null);
  const prevSupportUnreadRef = useRef<number>(-1);
  const lastSupportMsgKeyRef = useRef<string>('');
  const isChatOpenRef = useRef<boolean>(false);
  useEffect(() => {
    isChatOpenRef.current = isChatOpen;
    if (isChatOpen) setSupportTheatricalAlert(null);
  }, [isChatOpen]);
  const [showSupportPrompt, setShowSupportPrompt] = useState<boolean>(false);
  const [dbUserData, setDbUserData] = useState<any>(() => profile || user || null);
  const [rosterNameTick, setRosterNameTick] = useState<number>(0);

  useEffect(() => {
    const onRosterUpdated = () => setRosterNameTick((t) => t + 1);
    window.addEventListener('opdc_staff_cache_updated', onRosterUpdated);
    return () => window.removeEventListener('opdc_staff_cache_updated', onRosterUpdated);
  }, []);

  // إصلاح لمرة واحدة فقط (ينفّذه حساب الأدمن/المبرمج تلقائياً عند الفتح):
  // إرجاع الشعب الأصلية للـ 9 موظفين الذين تغيّرت شعبتهم بسبب عمود الشعبة القديم في ملف الإكسل (2026-11-23)
  useEffect(() => {
    if (!user?.uid || !layoutReady) return;
    const roleVal = String((profile || user)?.role || '').toLowerCase();
    const isAdminOrProg = roleVal === 'admin' || roleVal === 'programmer' || isProgrammerRole(profile || user);
    if (!isAdminOrProg) return;
    const localFlagKey = 'opdc_div_restore_20261124_done';
    try { if (localStorage.getItem(localFlagKey) === '1') return; } catch {}
    let cancelled = false;
    (async () => {
      try {
        const flagRef = doc(db, 'system_settings', 'roster_div_restore_20261124');
        const flagSnap = await getDoc(flagRef).catch(() => null);
        if (cancelled) return;
        if (flagSnap && flagSnap.exists()) {
          try { localStorage.setItem(localFlagKey, '1'); } catch {}
          return;
        }
        const RESTORE_DIVS: Record<string, string> = {
          ahmed_riyadh: 'شعبة متابعة النقل الأهلي',
          ahmed_sami: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
          bushra_tahir: 'وحدة الجودة وتقييم الأداء المؤسسي',
          hameed_obaid: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
          jaafar_adil: 'شعبة متابعة النقل الأهلي',
          khansaa_ghazi: 'شعبة الإدارة والحاسبة',
          wisam_salih: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
          yasser_mahdi: 'شعبة متابعة النقل الأهلي',
          zainab_taha: 'شعبة متابعة النقل الأهلي',
        };
        const nowIso = new Date().toISOString();
        const nowMs = Date.now();
        const batch = writeBatch(db);
        Object.entries(RESTORE_DIVS).forEach(([docId, dept]) => {
          const patch = {
            department: dept,
            workplace: dept,
            isDeleted: false,
            isActive: true,
            updatedAt: nowIso,
            updatedAtMs: nowMs,
          };
          batch.set(doc(db, 'quality_roster_hub', docId), patch, { merge: true });
          batch.set(doc(db, 'developer_chats', 'quality_roster_hub', 'messages', docId), patch, { merge: true });
          batch.set(doc(db, 'users_login', docId), { department: dept, workplace: dept }, { merge: true });
        });
        batch.set(flagRef, { done: true, restoredAt: nowIso, count: Object.keys(RESTORE_DIVS).length });
        await batch.commit();
        try {
          localStorage.setItem(localFlagKey, '1');
          localStorage.removeItem('opdc_staff_cache_v6');
          localStorage.removeItem('opdc_staff_overrides_v6');
        } catch {}
        invalidateQualityRosterMemo();
        window.dispatchEvent(new CustomEvent('opdc_staff_cache_updated'));
      } catch (e) {
        console.warn('Division restore notice:', e);
      }
    })();
    return () => { cancelled = true; };
  }, [user, profile, layoutReady]);

  // إعادة إظهار بهاء قاسم سعيد كـ (منسب خارج القسم) بعد إزالة استبعاده التلقائي
  useEffect(() => {
    if (!user?.uid || !layoutReady) return;
    const roleVal = String((profile || user)?.role || '').toLowerCase();
    const isAdminOrProg = roleVal === 'admin' || roleVal === 'programmer' || isProgrammerRole(profile || user);
    if (!isAdminOrProg) return;
    const flagKey = 'opdc_bahaa_restore_20261124_v1';
    try { if (localStorage.getItem(flagKey) === '1') return; } catch {}
    (async () => {
      try {
        unmarkStaffDeleted('بهاء قاسم سعيد');
        unmarkStaffDeleted('بهاء قاسم سعيد ناصر الربيعي');
        unmarkStaffDeleted('bahaa_qasim');
        const flagRef = doc(db, 'system_settings', 'roster_bahaa_restore_20261124');
        const flagSnap = await getDoc(flagRef).catch(() => null);
        if (flagSnap && flagSnap.exists()) {
          try { localStorage.setItem(flagKey, '1'); } catch {}
          return;
        }
        const nowIso = new Date().toISOString();
        const nowMs = Date.now();
        const delKeys = ['بهاء قاسم سعيد', 'بهاء قاسم سعيد ناصر الربيعي', 'بهاء قاسم', 'bahaa_qasim'];
        await Promise.allSettled(delKeys.map((k) => deleteDoc(doc(db, 'deleted_staff_records', k))));
        const patch = {
          isDeleted: false,
          isActive: true,
          isTransferred: false,
          isQualityRosterOverride: true,
          isCadreMember: true,
          employmentStatus: 'منسب خارج القسم',
          deputationType: 'out',
          updatedAt: nowIso,
          updatedAtMs: nowMs,
        };
        await Promise.allSettled([
          setDoc(doc(db, 'quality_roster_hub', 'bahaa_qasim'), patch, { merge: true }),
          setDoc(doc(db, 'developer_chats', 'quality_roster_hub', 'messages', 'bahaa_qasim'), patch, { merge: true }),
          setDoc(flagRef, { done: true, restoredAt: nowIso }),
        ]);
        try {
          localStorage.setItem(flagKey, '1');
          localStorage.removeItem('opdc_staff_cache_v6');
        } catch {}
        invalidateQualityRosterMemo();
        window.dispatchEvent(new CustomEvent('opdc_staff_cache_updated'));
      } catch {}
    })();
  }, [user, profile, layoutReady]);

  // توحيد وتنظيف صلاحيات كادر الشعب والوحدات الرأسية لمرة واحدة فقط وحفظها نهائياً في قاعدة البيانات
  // (صلاحيات كاملة لكل موظف على شعبته، و«متابعة موظفي الشعبة/الوحدة» حصراً لمسؤول الشعبة ووكيله ومسؤول الوحدة الرأسية ووكيله، مع إزالة الصلاحيات القديمة)
  useEffect(() => {
    if (!user?.uid || !layoutReady) return;
    const roleVal = String((profile || user)?.role || '').toLowerCase();
    const isAdminOrProg = roleVal === 'admin' || roleVal === 'programmer' || isProgrammerRole(profile || user);
    if (!isAdminOrProg) return;
    const flagKey = 'opdc_div_perms_std_20261129_v1';
    try { if (localStorage.getItem(flagKey) === '1') return; } catch {}
    (async () => {
      try {
        const flagRef = doc(db, 'system_settings', 'division_perms_standardize_20261129');
        const flagSnap = await getDoc(flagRef).catch(() => null);
        if (flagSnap && flagSnap.exists()) {
          try { localStorage.setItem(flagKey, '1'); } catch {}
          return;
        }
        const res = await standardizeAllInternalStaffInFirestore(user.uid);
        await setDoc(flagRef, {
          done: true,
          updatedCount: res.updatedCount,
          appliedAt: new Date().toISOString(),
          appliedBy: user.uid,
        });
        try { localStorage.setItem(flagKey, '1'); } catch {}
      } catch {}
    })();
  }, [user, profile, layoutReady]);

  // إلغاء الإخفاء التلقائي للقائمة الجانبية على الحاسوب/اللابتوب؛
  // بدلاً منه نُظهر تلميحاً ذكياً لطيفاً قابلاً للإغلاق في الشاشات العريضة (المواقف، الجداول، البريد، الأرشيف)
  useEffect(() => {
    if (typeof window === 'undefined' || !layoutReady) return;
    if (sidebarHintDismissed || window.innerWidth < 1024 || pathname === '/') {
      setShowWideSidebarHint(false);
      return;
    }
    const main = mainRef.current;
    const wideTabKeys = ['mail', 'archive', 'positions', 'reports', 'committees', 'staff', 'morning', 'activity_logs', 'incoming', 'outgoing', 'logistics_archive'];
    const isWideRoute = Boolean(
      (currentTab && wideTabKeys.some((k) => String(currentTab).toLowerCase().includes(k))) ||
      (currentReport && String(currentReport).length > 0) ||
      (pathname && (pathname.includes('/fuel-reports') || pathname.includes('/reports')))
    );
    const hasDataTable = () => {
      if (!main) return false;
      return Array.from(main.querySelectorAll('table')).some((t) => {
        const el = t as HTMLTableElement;
        if (el.closest('[data-keep-sidebar]')) return false;
        const cols = el.tHead?.rows?.[0]?.cells?.length || el.rows?.[0]?.cells?.length || 0;
        return cols >= 5 && (el.tBodies?.[0]?.rows?.length || 0) > 0;
      });
    };
    const evaluateHint = () => {
      if (window.innerWidth < 1024) {
        setShowWideSidebarHint(false);
        return;
      }
      setShowWideSidebarHint(isWideRoute || hasDataTable());
    };
    evaluateHint();
    const checkAfterRender = setTimeout(evaluateHint, 450);
    return () => { clearTimeout(checkAfterRender); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, currentTab, currentReport, layoutReady, sidebarHintDismissed]);

  // مؤقت تلقائي (7 ثوانٍ) لإخفاء الإشعار التعريفي العائم على زر القائمة الجانبية تلقائياً
  useEffect(() => {
    if (!showWideSidebarHint || sidebarHintDismissed || !isSidebarOpen || pathname === '/') return;
    setSidebarHintSeconds(7);
    const interval = setInterval(() => {
      setSidebarHintSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setShowWideSidebarHint(false);
          setSidebarHintDismissed(true);
          try { sessionStorage.setItem('opdc_sidebar_hint_dismissed', '1'); } catch {}
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [showWideSidebarHint, sidebarHintDismissed, isSidebarOpen, pathname]);

  const navStackRef = useRef<string[]>([]);

  // تتبع مسار الصفحات والتبويبات الفعلية داخل النظام ليعمل سهم الرجوع بدقة 100% في كافة الصفحات
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const qs = searchParams.toString();
    const currentUrl = qs ? `${pathname}?${qs}` : pathname;
    try {
      const raw = sessionStorage.getItem('opdc_nav_history');
      let stack: string[] = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(stack)) stack = [];
      if (stack[stack.length - 1] !== currentUrl) {
        stack.push(currentUrl);
        if (stack.length > 50) stack = stack.slice(-50);
        sessionStorage.setItem('opdc_nav_history', JSON.stringify(stack));
      }
      navStackRef.current = stack;
    } catch {
      if (navStackRef.current[navStackRef.current.length - 1] !== currentUrl) {
        navStackRef.current = [...navStackRef.current.slice(-49), currentUrl];
      }
    }
  }, [pathname, searchParams]);

  const handleSmartBack = useCallback(() => {
    if (typeof window === 'undefined') return;
    const qs = searchParams.toString();
    const currentUrl = qs ? `${pathname}?${qs}` : pathname;
    try {
      const raw = sessionStorage.getItem('opdc_nav_history');
      let stack: string[] = raw ? JSON.parse(raw) : [...navStackRef.current];
      if (!Array.isArray(stack)) stack = [];
      while (stack.length > 0 && stack[stack.length - 1] === currentUrl) {
        stack.pop();
      }
      const prevUrl = stack.pop();
      sessionStorage.setItem('opdc_nav_history', JSON.stringify(stack));
      navStackRef.current = stack;
      if (prevUrl && prevUrl !== currentUrl) {
        router.push(prevUrl);
        return;
      }
    } catch {}

    const tabParam = searchParams.get('tab');
    if (tabParam && tabParam !== 'home') {
      router.push(pathname);
    } else if (pathname !== '/') {
      router.push('/');
    } else if (window.history.length > 1) {
      router.back();
    }
  }, [pathname, searchParams, router]);

  useEffect(() => {
    const commonRoutes = [
      '/',
      '/departments/logistics',
      '/departments/southern',
      '/departments/central',
      '/departments/middle-euphrates',
      '/departments/western',
      '/departments/fuel-reports',
      '/departments/private-transport',
      '/departments/performance',
      '/departments/admin',
      '/employee-profile'
    ];
    // كان التحميل المسبق يبدأ بعد ثانية من كل فتح/تنقل ويحمّل كل الصفحات معاً فينافس الصفحة الحالية على الشبكة والمعالج.
    // الآن: مرة واحدة لكل جلسة، بعد استقرار الصفحة، صفحة كل ثانيتين، ويُلغى على الشبكات البطيئة أو وضع توفير البيانات.
    try {
      const conn: any = (navigator as any).connection;
      if (conn && (conn.saveData || /(^|-)2g|3g/.test(String(conn.effectiveType || '')))) return;
      if (sessionStorage.getItem('opdc_prefetched') === '1') return;
    } catch (_) {}
    const timers: any[] = [];
    const start = setTimeout(() => {
      try { sessionStorage.setItem('opdc_prefetched', '1'); } catch (_) {}
      commonRoutes.filter((r) => r !== pathname).forEach((route, i) => {
        timers.push(setTimeout(() => {
          if (document.visibilityState !== 'visible') return;
          try { router.prefetch(route); } catch (_) {}
        }, i * 2000));
      });
    }, 12000);
    return () => { clearTimeout(start); timers.forEach(clearTimeout); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); 

  // نبض لوحة المبرمج 3 نبضات عند الدخول إلى الصفحة أو عمل رفرش ثم تختفي النبضات تماماً
  const [isDevBadgePulsing, setIsDevBadgePulsing] = useState<boolean>(true);
  const [pulseKey, setPulseKey] = useState<number>(0);

  useEffect(() => {
    setIsMobileMenuOpen(false);
    setIsDevBadgePulsing(true);
    setPulseKey((prev) => prev + 1);

    // 3 نبضات بمعدل 0.9 ثانية لكل نبضة = 2.7 ثانية ثم تختفي النبضات تماماً
    const timer = setTimeout(() => {
      setIsDevBadgePulsing(false);
    }, 2700);

    return () => clearTimeout(timer);
  }, [pathname, currentTab, currentReport]);

  const [isLandscape, setIsLandscape] = useState(false);
  const [isLargeScreen, setIsLargeScreen] = useState(false);

  useEffect(() => {
    const handleOrientation = () => {
      if (typeof window !== 'undefined') {
        const isLand = (window.innerWidth > window.innerHeight) ||
          (window.matchMedia?.('(orientation: landscape)')?.matches ?? false) ||
          Boolean(window.screen?.orientation?.type?.includes('landscape'));
        
        const isLarge = window.innerWidth >= 1024;

        setIsLandscape(isLand);
        setIsLargeScreen(isLarge);

        document.documentElement.setAttribute('data-orientation', isLand ? 'landscape' : 'portrait');
        document.documentElement.classList.toggle('is-landscape', isLand);
        document.documentElement.classList.toggle('is-portrait', !isLand);
      }
    };

    handleOrientation();
    window.addEventListener('resize', handleOrientation);
    window.addEventListener('orientationchange', handleOrientation);
    window.screen?.orientation?.addEventListener?.('change', handleOrientation);

    return () => {
      window.removeEventListener('resize', handleOrientation);
      window.removeEventListener('orientationchange', handleOrientation);
      window.screen?.orientation?.removeEventListener?.('change', handleOrientation);
    };
  }, []);

  const isDesktopView = isLandscape || isLargeScreen;
  
  const effectiveUser = React.useMemo(() => {
    // المصدر الوحيد للصلاحيات والجهة: الحساب المحلول في AuthContext (نفس منطق صفحة الدخول)
    // لا ندمج النسخ القديمة من custom_user_perms أو وثائق أخرى حتى لا تعود صلاحيات محذوفة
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

  const currentRole = effectiveUser?.role || profile?.role || user?.role;
  const isProgrammer = isProgrammerRole(effectiveUser);
  const isTopLeader = isTopDepartmentLeadership(effectiveUser);
  const isExternalUser = !isProgrammer && isExternalInquiryUser(effectiveUser);
  const userExternalEntity = getUserExternalEntity(effectiveUser);
  const externalNavCards = isExternalUser ? getExternalUserCards(effectiveUser) : [];

  const getExternalNavIcon = (type: ExternalPortalCard['iconType']) => {
    switch (type) {
      case 'search': return <Search className="w-5 h-5 text-indigo-400" />;
      case 'southern': return <FileSpreadsheet className="w-5 h-5 text-emerald-400" />;
      case 'middle': return <Droplets className="w-5 h-5 text-teal-400" />;
      case 'western': return <Map className="w-5 h-5 text-orange-400" />;
      case 'central': return <Target className="w-5 h-5 text-fuchsia-400" />;
      case 'transport': return <Bus className="w-5 h-5 text-amber-400" />;
      case 'tankers': return <Truck className="w-5 h-5 text-sky-400" />;
      case 'fuel': return <Droplet className="w-5 h-5 text-rose-400" />;
      case 'committees': return <ClipboardCheck className="w-5 h-5 text-cyan-400" />;
      default: return <Search className="w-5 h-5 text-indigo-400" />;
    }
  };
  
  const [cachedName, setCachedName] = useState('');
  const [cachedPhoto, setCachedPhoto] = useState('');
  const [theme, setTheme] = useState('dark');
  const [isAppInstalled, setIsAppInstalled] = useState(false);

  useEffect(() => {
    const updateInstallStatus = () => {
      setIsAppInstalled(isStandaloneMode());
    };

    updateInstallStatus();

    const mql = window.matchMedia?.('(display-mode: standalone)');
    const handleMql = (e: MediaQueryListEvent) => {
      if (e.matches) setIsAppInstalled(true);
    };
    mql?.addEventListener?.('change', handleMql);

    const handleInstalled = () => {
      setIsAppInstalled(true);
      try {
        localStorage.setItem('opdc_app_installed', '1');
      } catch {}
    };

    window.addEventListener('appinstalled', handleInstalled);
    window.addEventListener('pwa-installed-state-changed', updateInstallStatus);

    return () => {
      mql?.removeEventListener?.('change', handleMql);
      window.removeEventListener('appinstalled', handleInstalled);
      window.removeEventListener('pwa-installed-state-changed', updateInstallStatus);
    };
  }, []);

  useEffect(() => {
    const handleOpenHelp = (e: any) => {
      if (isExternalUser) return;
      setIsChatOpen(true);
    };
    const handleOpenDevChat = () => {
      if (isExternalUser) return;
      setIsChatOpen(true);
    };
    window.addEventListener('open-system-help', handleOpenHelp);
    window.addEventListener('open-dev-chat', handleOpenDevChat);
    return () => {
      window.removeEventListener('open-system-help', handleOpenHelp);
      window.removeEventListener('open-dev-chat', handleOpenDevChat);
    };
  }, [isExternalUser]);

  useEffect(() => {
      const savedTheme = localStorage.getItem('opdc_theme');
      if (savedTheme) {
        setTheme(savedTheme);
        if (savedTheme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
      } else {
        document.documentElement.classList.add('dark');
      }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sanitize = (arg: any) => {
        if (arg instanceof Error) return arg.message;
        if (typeof arg === 'object' && arg !== null) { try { JSON.stringify(arg); return arg; } catch (e) { return "[Silenced Object]"; } }
        return arg;
      };
      const origError = console.error; console.error = (...args) => origError(...args.map(sanitize));
      const origWarn = console.warn; console.warn = (...args) => origWarn(...args.map(sanitize));
    }
  }, []);

  useEffect(() => {
      if (typeof window !== 'undefined') {
          setCachedName(localStorage.getItem('opdc_cached_name') || '');
          setCachedPhoto(localStorage.getItem('opdc_cached_photo') || '');
      }
  }, []);

  useEffect(() => {
    setIsMobileMenuOpen(false);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
  }, [pathname, searchParams]);

  useEffect(() => {
      if (user?.uid) {
          const unsubs: Array<() => void> = [];
          const u1 = onSnapshot(doc(db, 'users_login', user.uid), (docSnap) => {
              if (docSnap.exists()) {
                  const data = sanitizeUserRoleAndPermissions(docSnap.data());
                  setDbUserData((prev: any) => ({ ...(prev || {}), ...data }));
                  if (typeof window !== 'undefined') {
                      if (data.name) localStorage.setItem('opdc_cached_name', data.name);
                      if (data.photoURL) localStorage.setItem('opdc_cached_photo', data.photoURL);
                  }
              }
          }, () => {});
          unsubs.push(u1);

          if (user.username && user.username !== user.uid) {
              const u2 = onSnapshot(doc(db, 'users_login', user.username), (docSnap) => {
                  if (docSnap.exists()) {
                      const data = sanitizeUserRoleAndPermissions(docSnap.data());
                      setDbUserData((prev: any) => ({ ...(prev || {}), ...data }));
                  }
              }, () => {});
              unsubs.push(u2);
          }

          return () => {
              unsubs.forEach(u => u());
          };
      }
  }, [user]);

  // استماع فوري وسريع لرسائل محادثة الموظفين والدعم مع إشعار مسرحي وصوت مميز وإشعار في الجرس
  useEffect(() => {
    if (!user?.uid) return;
    const EXCLUDED_HUBS = new Set(['quality_roster_hub', 'employee_form_submissions_hub', 'activity_logs_hub']);
    const triggerSupportAlert = (alertId: string, sender: string, text: string, unreadCount: number) => {
      if (isChatOpenRef.current) return;
      loadDeveloperSupportChat().catch(() => {});
      playChatTone('support');
      setSupportTheatricalAlert({ id: alertId, sender, text, unreadCount });
      logTheatricalToBell({
        id: alertId,
        type: 'dev_chat',
        title: isProgrammer ? `💬 رسالة جديدة من ${sender}` : `💬 رد جديد من ${sender}`,
        body: text || 'رسالة جديدة في محادثة الدعم والموظفين — اضغط للفتح والرد.',
      });
    };

    try {
      if (isProgrammer) {
        const q = query(collection(db, 'developer_chats'));
        const unsub = onSnapshot(q, (snap) => {
          let totalUnread = 0;
          let latestUnread: any = null;
          let latestTs = 0;
          snap.docs.forEach((d) => {
            if (EXCLUDED_HUBS.has(d.id)) return;
            const data = d.data() || {};
            const cnt = Number(data.unreadByProgrammer) || 0;
            if (cnt > 0) {
              totalUnread += cnt;
              const ts = data.lastMessageAt?.seconds
                ? data.lastMessageAt.seconds * 1000
                : (data.updatedAt?.seconds ? data.updatedAt.seconds * 1000 : Date.now());
              if (ts >= latestTs) {
                latestTs = ts;
                latestUnread = { id: d.id, ...data };
              }
            }
          });
          setSupportUnreadCount(totalUnread);

          const prev = prevSupportUnreadRef.current;
          prevSupportUnreadRef.current = totalUnread;
          if (totalUnread > 0 && latestUnread) {
            const msgKey = `${latestUnread.id}_${totalUnread}_${String(latestUnread.lastMessage || '').slice(0, 40)}`;
            if ((prev !== -1 && totalUnread > prev) || (prev === -1 && totalUnread > 0 && lastSupportMsgKeyRef.current !== msgKey)) {
              if (lastSupportMsgKeyRef.current !== msgKey) {
                lastSupportMsgKeyRef.current = msgKey;
                const sender = String(latestUnread.employeeName || latestUnread.userName || 'أحد الموظفين');
                const text = String(latestUnread.lastMessage || 'رسالة جديدة في محادثات الموظفين');
                triggerSupportAlert(`dev_chat_${latestUnread.id}_${latestTs || Date.now()}`, sender, text, totalUnread);
              }
            }
          }
        }, () => {});
        return () => unsub();
      } else {
        const docRef = doc(db, 'developer_chats', user.uid);
        const unsub = onSnapshot(docRef, (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data() || {};
            const unread = Number(data.unreadByEmployee) || 0;
            setSupportUnreadCount(unread);
            const prev = prevSupportUnreadRef.current;
            prevSupportUnreadRef.current = unread;
            if (unread > 0) {
              const ts = data.lastMessageAt?.seconds
                ? data.lastMessageAt.seconds * 1000
                : (data.updatedAt?.seconds ? data.updatedAt.seconds * 1000 : Date.now());
              const msgKey = `${user.uid}_${unread}_${String(data.lastMessage || '').slice(0, 40)}`;
              if (((prev !== -1 && unread > prev) || prev === -1) && lastSupportMsgKeyRef.current !== msgKey) {
                lastSupportMsgKeyRef.current = msgKey;
                const text = String(data.lastMessage || 'رد جديد من الدعم الفني والمبرمج');
                triggerSupportAlert(`dev_chat_${user.uid}_${ts || Date.now()}`, 'المبرمج حيدر رحمن (الدعم الفني)', text, unread);
              }
            }
          } else {
            setSupportUnreadCount(0);
            prevSupportUnreadRef.current = 0;
          }
        }, () => {});
        return () => unsub();
      }
    } catch (e) {}
  }, [user, isProgrammer]);

  // صفحة المستخدمين والصلاحيات: لإدارة النظام ومدير القسم فقط (كانت تُفتح لأي موظف يكتب الرابط)
  useEffect(() => {
    if (loading || !pathname?.startsWith('/users')) return;
    const roleNow = String((dbUserData || profile || user)?.role || '');
    const allowed = isProgrammer || ['admin', 'department_manager', 'director', 'deputy_manager_1', 'deputy_manager_2', 'branch_manager', 'deputy_branch_manager', 'unit_manager'].includes(roleNow);
    if (!allowed && (dbUserData || profile)) router.replace('/');
  }, [loading, pathname, isProgrammer, dbUserData, profile, user, router]);

  useEffect(() => {
    if (loading) return;
    if (isExternalUser) {
      const isAllowed = canExternalUserAccessPath(dbUserData || profile || user, pathname, currentTab);
      if (!isAllowed) {
        router.replace('/');
      }
    }
  }, [loading, isExternalUser, pathname, currentTab, dbUserData, profile, user, router]);

  // ===== INBOX LOGIC =====
  const [inboxMail, setInboxMail] = useState<any[]>([]);
  const [logisticsMailCounts, setLogisticsMailCounts] = useState({
      incomingTotal: 0,
      incomingUnread: 0,
      outgoingTotal: 0,
      outgoingPending: 0,
  });
  const [logisticsArchiveCounts, setLogisticsArchiveCounts] = useState({
      incoming: 0,
      outgoing: 0,
      total: 0,
  });
  const [deptMailStats, setDeptMailStats] = useState<Record<string, { inTotal: number; inUnread: number; outTotal: number; outPending: number }>>({});
  const [centralMailStats, setCentralMailStats] = useState({
      incoming: 0,
      outgoing: 0,
      outgoingReady: 0,
      archived: 0,
      directorIn: 0,
      directorInPending: 0,
      directorOut: 0,
      directorOutPending: 0,
  });
  useEffect(() => {
      if (!pathname?.startsWith('/departments/logistics')) return;
      let active = true;
      fetch('/api/archives/logistics/search?limit=1')
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
              if (!active || !d?.ok || !d?.ready) return;
              setLogisticsArchiveCounts({
                  incoming: Number(d.stats?.incoming_rows || 0),
                  outgoing: Number(d.stats?.outgoing_rows || 0),
                  total: Number(d.totalRecords || 0),
              });
          })
          .catch(() => {});
      return () => { active = false; };
  }, [pathname]);
  const [mailAndScheduleNotifs, setMailAndScheduleNotifs] = useState<any[]>([]);
  const [broadcastNotifs, setBroadcastNotifs] = useState<any[]>([]);
  const [inquiryNotifs, setInquiryNotifs] = useState<any[]>([]);
  const [banLiftNotifs, setBanLiftNotifs] = useState<any[]>([]);
  const [committeesNotifs, setCommitteesNotifs] = useState<any[]>([]);

  const getNotifTime = (n: any) => {
      if (!n) return 0;
      if (typeof n.timestamp === 'number') return n.timestamp;
      if (n.timestamp?.seconds) return n.timestamp.seconds * 1000;
      if (n.timestamp instanceof Date) return n.timestamp.getTime();
      if (typeof n.timestamp === 'string') {
          const parsed = Date.parse(n.timestamp);
          if (!isNaN(parsed)) return parsed;
      }
      if (typeof n.createdAt === 'number') return n.createdAt;
      if (n.createdAt?.seconds) return n.createdAt.seconds * 1000;
      if (n.createdAt instanceof Date) return n.createdAt.getTime();
      if (typeof n.createdAt === 'string') {
          const parsed = Date.parse(n.createdAt);
          if (!isNaN(parsed)) return parsed;
      }
      return 0;
  };

  const formatNotifTime = (ts: any) => {
      const timeMs = getNotifTime({ timestamp: ts });
      if (!timeMs) return '';
      const diff = Date.now() - timeMs;
      if (diff < 0) return 'اليوم';
      const minutes = Math.floor(diff / (1000 * 60));
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      if (minutes < 1) return 'الآن';
      if (minutes < 60) return `منذ ${minutes} دقيقة`;
      if (hours < 24) return `منذ ${hours} ساعة`;
      if (days === 1) return 'أمس';
      if (days < 7) return `منذ ${days} أيام`;
      return new Date(timeMs).toLocaleDateString('ar-IQ', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const notifications = React.useMemo(() => {
      return [...mailAndScheduleNotifs, ...broadcastNotifs, ...inquiryNotifs, ...banLiftNotifs, ...committeesNotifs].sort((a, b) => getNotifTime(b) - getNotifTime(a));
  }, [mailAndScheduleNotifs, broadcastNotifs, inquiryNotifs, banLiftNotifs, committeesNotifs]);
  const [showInbox, setShowInbox] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [viewMailDetails, setViewMailDetails] = useState<any>(null);
  const [readNotifs, setReadNotifs] = useState<string[]>([]);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  // عدد محادثات دردشة القسم غير المقروءة (يرسلها مكوّن StaffChat)
  const [staffChatUnread, setStaffChatUnread] = useState(0);
  useEffect(() => {
    const h = (e: Event) => setStaffChatUnread(Number((e as CustomEvent).detail?.count) || 0);
    window.addEventListener('staff-chat-unread', h);
    return () => window.removeEventListener('staff-chat-unread', h);
  }, []);
  const [historyNotifs, setHistoryNotifs] = useState<any[]>([]);
  const previousNotifsRef = useRef<any[]>([]);
  const mainRef = useRef<HTMLElement>(null);
  const [toastNotif, setToastNotif] = useState<any | null>(null);

  // الإشعارات المسرحية (البريد، الملف الشخصي، الموقف الصباحي، تذكير اللجان) تُضاف أيضاً لقائمة زر الإشعارات
  useEffect(() => {
    const toBellItem = (it: any) => ({
      ...it,
      message: it.body || '',
      body: it.body || '',
      timestamp: it.timestamp || Date.now(),
      localTheatrical: true,
    });
    const mergeIn = (items: any[]) => {
      if (!items || items.length === 0) return;
      setHistoryNotifs((prev) => {
        const ids = new Set(prev.map((p: any) => p.id));
        const additions = items.filter((it) => it?.id && !ids.has(it.id)).map(toBellItem);
        if (additions.length === 0) return prev;
        return [...additions, ...prev].sort((a: any, b: any) => getNotifTime(b) - getNotifTime(a)).slice(0, 120);
      });
    };
    mergeIn(getTheatricalBellLog());
    const onLogged = (e: any) => mergeIn([e?.detail]);
    window.addEventListener(THEATRICAL_BELL_EVENT, onLogged as EventListener);
    return () => window.removeEventListener(THEATRICAL_BELL_EVENT, onLogged as EventListener);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // عجلة الماوس فوق الترويسة أو الهوامش (خارج منطقة المحتوى) تمرّر المحتوى.
  // داخل المحتوى يترك التمرير للمتصفح نفسه: المعالج السابق كان يضيف تمريراً ثانياً فوق التمرير الطبيعي
  // ويقرأ أنماط كل العناصر مع كل حركة عجلة، فيصير التمرير متقطعاً وبطيئاً خصوصاً بأول فتح الصفحة.
  useEffect(() => {
    let pending = 0;
    let raf = 0;
    const handleGlobalWheel = (e: WheelEvent) => {
      const mainEl = mainRef.current;
      if (!mainEl || e.ctrlKey) return;
      const tgt = e.target as Node | null;
      if (!tgt || mainEl.contains(tgt)) return;
      // عناصر لها تمرير خاص بها (القائمة الجانبية، النوافذ المنبثقة) تبقى على تمريرها الطبيعي
      const el = (tgt as HTMLElement).closest?.('aside, nav, [role="dialog"], .overflow-y-auto, .overflow-auto, .overflow-y-scroll');
      if (el) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || e.deltaY === 0) return;
      pending += e.deltaY;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; mainEl.scrollTop += pending; pending = 0; });
    };
    window.addEventListener('wheel', handleGlobalWheel, { passive: true });
    return () => { window.removeEventListener('wheel', handleGlobalWheel); if (raf) cancelAnimationFrame(raf); };
  }, []);

  // مزامنة حالة "مقروء" مع حساب المستخدم في قاعدة البيانات (تبقى على كل الأجهزة وبعد مسح المتصفح)
  useEffect(() => {
    if (!user?.uid) return;
    return startReadStateCloudSync(user.uid);
  }, [user?.uid]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
        installGlobalQuotaSafeStorage();
        cleanupBloatedStorage();
        setReadNotifs(getReadNotifIds());
        let storedHistory: string | null = null;
        try { storedHistory = localStorage.getItem('notifsHistory'); } catch {}
        if (storedHistory) {
            try {
                const parsed = JSON.parse(storedHistory);
                if (Array.isArray(parsed)) {
                    setHistoryNotifs(prev => {
                        const map = new globalThis.Map<string, any>();
                        [...parsed, ...prev].forEach((n: any) => { if (n?.id) map.set(n.id, n); });
                        return Array.from(map.values()).sort((a: any, b: any) => getNotifTime(b) - getNotifTime(a)).slice(0, 35);
                    });
                }
            } catch (_) {
                try { localStorage.removeItem('notifsHistory'); } catch {}
            }
        }

        const handleSyncRead = () => {
            setReadNotifs(getReadNotifIds());
        };
        window.addEventListener(NOTIF_STATE_EVENT, handleSyncRead);
        return () => window.removeEventListener(NOTIF_STATE_EVENT, handleSyncRead);
    }
  }, []);

  useEffect(() => {
    if (notifications.length > 0) {
        setHistoryNotifs(prev => {
            const map = new globalThis.Map(prev.map(p => [p.id, p]));
            notifications.forEach(n => map.set(n.id, n));
            const newHistory = Array.from(map.values()).sort((a: any, b: any) => getNotifTime(b) - getNotifTime(a)).slice(0, 35);
            saveCompactNotifsHistory(newHistory);
            return newHistory;
        });
    }

    const prevIds = new Set(previousNotifsRef.current.map(n => n.id));
    const newNotifs = notifications.filter(n => !prevIds.has(n.id) && !makeReadChecker(readNotifs)(n.id));
    
    void newNotifs; // الإشعار المنبثق يُدار من مكان واحد فقط (أدناه) حتى لا يظهر مرتين

    if (notifications.length > 0 || previousNotifsRef.current.length === 0) {
        previousNotifsRef.current = notifications;
    }
  }, [notifications, readNotifs]);

  useEffect(() => {
      if (toastNotif) {
          const timer = setTimeout(() => {
              setToastNotif(null);
          }, 3000);
          return () => clearTimeout(timer);
      }
  }, [toastNotif]);

  // التحقق الصارم والحصري من تفعيل جرس الإشعار (🔔) في الصلاحيات للمستخدم (بما في ذلك الأدمن وأصحاب الصلاحية الكاملة)
  const isNotificationEnabledForKeys = useCallback((keys: string | string[]) => {
      const userNotifs = effectiveUser?.notifications || dbUserData?.notifications || profile?.notifications || {};
      const keyList = Array.isArray(keys) ? keys : [keys];

      return keyList.some(k => {
          if (!k) return false;
          return userNotifs[k] === true || userNotifs[k] === 'true';
      });
  }, [effectiveUser, dbUserData, profile]);

  // الاستمارات والتعاميم في الملف الشخصي: تظهر فقط لمن فعّل جرسها أو جرس شعبته صراحةً
  const isProfileBroadcastNotifEnabled = useCallback((keys: string[]) => {
      return isNotificationEnabledForKeys(keys);
  }, [isNotificationEnabledForKeys]);

  const getDeptMailNotifKeys = useCallback((deptName: string): string[] => {
      const d = (deptName || '').trim();
      const keys = ['admin_incoming_mail', 'admin_archive', 'incoming_mail'];
      if (d.includes('لوجست') || d.includes('لجان')) keys.push('logistics_archive', 'archive', 'logistics_follow_up', 'logistics_incoming_mail');
      if (d.includes('الإدارة') || d.includes('الحاسبة')) keys.push('admin_archive', 'u_incoming', 'admin_and_it', 'u_archive');
      if (d.includes('المركزية') || d.includes('بغداد')) keys.push('central_archive', 'central_follow_up', 'central_incoming_mail');
      if (d.includes('الغربية') || d.includes('كركوك') || d.includes('ديالى')) keys.push('western_archive', 'western_follow_up', 'western_incoming_mail');
      if (d.includes('الفرات') || d.includes('الأوسط')) keys.push('middle_euphrates_archive', 'middle_euphrates_follow_up', 'middle_euphrates_incoming_mail');
      if (d.includes('الجنوبية') || d.includes('واسط') || d.includes('البصرة')) keys.push('southern_archive', 'southern_follow_up', 'southern_incoming_mail');
      if (d.includes('الأهلي') || d.includes('النقل')) keys.push('private_transport_archive', 'private_transport_incoming_mail', 'private_transport');
      if (d.includes('الحوضيات')) keys.push('tankers_archive', 'tankers_incoming_mail', 'tankers_follow_up');
      if (d.includes('تقييم') || d.includes('الأداء')) keys.push('performance_archive', 'performance_spss');
      if (d.includes('مكتب') || d.includes('المدير')) keys.push('director_incoming_mail', 'manager_mail', 'department_followup');
      return keys;
  }, []);

  const isNotifAllowed = useCallback((n: any) => {
      if (!n) return false;
      // التحقق الصارم حتى للإشعارات المحفوظة محلياً في المتصفح لمنع بقاء إشعارات بعد إطفاء الجرس أو تبديل الحساب
      if (n.localTheatrical) {
        if (n.type === 'backup_theatrical') return !isExternalUser && isNotificationEnabledForKeys(['weekly_backup']);
        if (n.type === 'committees_theatrical') return isNotificationEnabledForKeys(['committees', 'committees_alert', 'u_investigative_committees', 'logistics_follow_up']);
        if (n.type === 'morning_theatrical') {
          const myMeta = resolveDivisionNotifMeta(effectiveUser?.department || effectiveUser?.workplace);
          return isNotificationEnabledForKeys(['morning_status', 'fp_morning_status', 'u_fingerprint', ...(myMeta ? [myMeta.morningPermKey, myMeta.mainPermKey] : [])]);
        }
        if (n.type === 'mail_theatrical') {
          return isNotificationEnabledForKeys([
            'manager_mail', 'department_followup', 'director_incoming_mail', 'director_outgoing_mail',
            'employee_forwarded_mail', 'staff_mail', 'mail_tracking', 'u_archive', 'u_outgoing',
            ...getDeptMailNotifKeys(n.dept || effectiveUser?.department || ''),
          ]);
        }
        if (n.type === 'profile_theatrical') {
          if (!isExternalUser && String(n.targetUrl || '').includes('tab=forms')) return true;
          const myMeta = resolveDivisionNotifMeta(effectiveUser?.department || effectiveUser?.workplace);
          return isNotificationEnabledForKeys([
            'forms', 'admin_forms', 'instructions_circulars', 'admin_instructions',
            'fp_leaves', 'fp_missions', 'fp_time_offs', 'fp_sick_leaves', 'performance_committees', 'performance_courses', 'performance_bonuses',
            ...(myMeta ? [myMeta.mainPermKey, myMeta.morningPermKey] : []),
          ]);
        }
        return Array.isArray(n.notifPermKeys) && n.notifPermKeys.length > 0 ? isNotificationEnabledForKeys(n.notifPermKeys) : false;
      }

      // استخراج الهيأة الخارجية للمستخدم من الحساب المحلول (نفس مصدر صفحة الدخول) وتصفية الإشعارات لجهته حصراً
      const eu: any = effectiveUser || {};
      const rawEntity = eu.externalEntity || eu.assignedBranch || (profile as any)?.externalEntity || (dbUserData as any)?.externalEntity || '';
      const userExt = String(rawEntity).trim();
      const isExt = eu.accountType === 'external' || eu.isExternalEntity === true;

      // حساب خارجي بلا جهة محددة لا يستلم إشعارات جهات أخرى
      if (isExt && !userExt) return false;

      if (isExt && userExt) {
        const norm = (s: string) => String(s || '').replace(/[إأآا]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();
        const nStr = norm(`${n.title || ''} ${n.body || ''} ${n.message || ''} ${n.entity || ''} ${n.targetEntity || ''} ${n.department || ''} ${n.dept || ''} ${n.branch || ''}`);
        if (!nStr.includes(norm(userExt))) {
          return false;
        }
      }

      if (n.type === 'dept_margin') return isNotificationEnabledForKeys(['manager_mail', 'department_followup', 'director_incoming_mail', 'dept_margin']);
      if (n.type === 'mail' && n.id?.startsWith('exec_mail_')) return isNotificationEnabledForKeys(['director_incoming_mail', 'manager_mail', 'department_followup']);
      if (n.type === 'mail') return isNotificationEnabledForKeys(getDeptMailNotifKeys(n.dept || ''));
      if (n.type === 'emp_assigned') return isNotificationEnabledForKeys(['employee_forwarded_mail', 'staff_mail', 'mail_tracking', 'my_mail', 'admin_archive', 'archive', ...getDeptMailNotifKeys(n.dept || '')]);
      if (n.type === 'morning_status_update' || n.broadcastType === 'morning_status_update') {
        const divMeta = resolveDivisionNotifMeta(n.departmentId || n.dept || n.department);
        const mKeys = Array.isArray(n.notifPermKeys) && n.notifPermKeys.length > 0
          ? n.notifPermKeys
          : [divMeta?.morningPermKey, divMeta?.mainPermKey, 'fp_morning_status', 'u_fingerprint'].filter(Boolean);
        return isNotificationEnabledForKeys(mKeys as string[]);
      }
      if (n.type === 'weekly' || n.type === 'monthly') {
        const divMeta = resolveDivisionNotifMeta(n.dept || n.department);
        const extraKeys = Array.isArray(n.notifPermKeys) ? n.notifPermKeys : [];
        return isNotificationEnabledForKeys([divMeta?.mainPermKey || '', divMeta?.positionsPermKey || '', ...extraKeys]);
      }
      if (n.broadcastType === 'report_update' || n.type === 'report_update') {
        const divMeta = resolveDivisionNotifMeta(n.departmentId || n.dept || n.department);
        const repKeys = Array.isArray(n.notifPermKeys) && n.notifPermKeys.length > 0
          ? n.notifPermKeys
          : [n.reportKey, divMeta?.mainPermKey, divMeta?.positionsPermKey, 'national_center_reports'].filter(Boolean);
        return isNotificationEnabledForKeys(repKeys as string[]);
      }
      if (n.broadcastType === 'committee_update' || n.type === 'committee_alert' || n.type === 'committee_reminder' || n.type === 'committees_theatrical') {
        // إشعارات اللجان تظهر حصراً لمن فُعِّل له جرس اللجان نفسه، وليس لمجرد وجود جرس الشعبة العامة
        return isNotificationEnabledForKeys([
          'committees', 'committees_alert', 'u_investigative_committees',
        ]);
      }
      if (n.type === 'leave_approval_fp') return isNotificationEnabledForKeys(['u_fingerprint', 'fp_leaves', 'fp_morning_status', 'admin_and_it']);
      if (n.type === 'leave_approval_division') {
        const divMeta = resolveDivisionNotifMeta(n.departmentId || n.dept || n.department);
        return isNotificationEnabledForKeys(['morning_status', 'fp_leaves', 'leaves', divMeta?.morningPermKey || '', divMeta?.mainPermKey || '', `${getDivisionKeyFromWorkplace(n.dept)}_morning_status`]);
      }
      if (n.broadcastType === 'stationery') {
        const divMeta = resolveDivisionNotifMeta(n.dept || n.department);
        return isNotificationEnabledForKeys(['admin_stationery', 'stationery', 'u_papers', 'admin_and_it', divMeta?.mainPermKey || '', `${getDivisionKeyFromWorkplace(n.dept)}_stationery`]);
      }
      if (n.broadcastType === 'form') {
        const divMeta = resolveDivisionNotifMeta(n.dept || n.department || effectiveUser?.department);
        return isProfileBroadcastNotifEnabled(['forms', 'admin_forms', 'director_forms', divMeta?.mainPermKey || '', `${getDivisionKeyFromWorkplace(n.dept)}_forms`]);
      }
      if (n.broadcastType === 'circular') {
        const divMeta = resolveDivisionNotifMeta(n.dept || n.department || effectiveUser?.department);
        return isProfileBroadcastNotifEnabled(['instructions_circulars', 'admin_instructions', 'director_instructions', 'circulars', divMeta?.mainPermKey || '', `${getDivisionKeyFromWorkplace(n.dept)}_instructions_circulars`]);
      }
      if (n.type === 'inquiry') return isNotificationEnabledForKeys(['inquiries', 'central_inquiries', 'admin_inquiries', 'central_follow_up']);
      if (n.type === 'ban_lift') return isNotificationEnabledForKeys(['private_transport_ban_lift', 'unit_bans', 'private_transport']);
      return Array.isArray(n.notifPermKeys) && n.notifPermKeys.length > 0 ? isNotificationEnabledForKeys(n.notifPermKeys) : false;
  }, [isNotificationEnabledForKeys, isProfileBroadcastNotifEnabled, getDeptMailNotifKeys, dbUserData, profile, effectiveUser]);

  // ضمان أن أحدث إشعار يكون دائماً في البداية مع تصفية الإشعارات المفعلة صراحة للمستخدم
  const displayNotifs = React.useMemo(() => {
      const raw = historyNotifs.length > 0 ? historyNotifs : notifications;
      return [...raw].filter(n => isNotifAllowed(n)).sort((a: any, b: any) => getNotifTime(b) - getNotifTime(a));
  }, [historyNotifs, notifications, isNotifAllowed]);

  const markAsRead = useCallback((id: string) => {
      if (!id) return;
      const merged = markNotifAsRead(id);
      setReadNotifs(merged);
      setToastNotif((prev: any) => (prev && prev.id === id ? null : prev));
  }, []);

  const markAllAsRead = (e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      const allIds = displayNotifs.map((n: any) => n.id).filter(Boolean);
      const merged = markNotifAsRead(allIds);
      setReadNotifs(merged);
      setToastNotif(null);
  };

  // إطلاق الإشعار المسرحي الموحد لمرة واحدة ومرة واحدة فقط لأي إشعار مفعل في الصلاحيات ولم يُعرض أو يُقرأ بعد
  useEffect(() => {
      if (!displayNotifs || displayNotifs.length === 0) return;
      if (toastNotif) return; // إشعار واحد في كل مرة، والتالي بعد اختفائه
      const timer = setTimeout(() => {
          const unseen = displayNotifs.filter(
              (n: any) => n?.id && !isNotifRead(n.id) && !hasTheatricalShownOnce(n.id)
          );
          if (unseen.length === 0) return;
          if (unseen.length > 3) {
              // عند الدخول بعد غياب: ملخص واحد بدل سيل من الإشعارات
              markTheatricalShownOnce(unseen.map((n: any) => n.id));
              setToastNotif({ id: `summary_${Date.now()}`, isSummary: true, title: `لديك ${unseen.length} إشعارات غير مقروءة`, message: 'اضغط لعرضها في زر الإشعارات.' });
          } else {
              markTheatricalShownOnce(unseen[0].id);
              setToastNotif(unseen[0]);
          }
          try {
              soundEffects.playTheatricalChime();
          } catch {}
      }, 650);
      return () => clearTimeout(timer);
  }, [displayNotifs, readNotifs, toastNotif]);

  useEffect(() => {
    if (!bootIdle) return; // يبدأ بعد ظهور الصفحة
    if (!user) return;
    try {
        const q = query(collection(db, 'admin_mail'), orderBy('timestamp', 'desc'), limit(60));
        const unsub = onSnapshot(q, (snap) => {
            const allMail = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            const isExecutiveMargin = isExecutiveMarginRole(currentRole);
            const userDept = (dbUserData?.department || profile?.department || user?.department || '').trim();
            const perms = dbUserData?.permissions || profile?.permissions || {};

            // تحديد التشكيلات المرتبطة بالمستخدم بشكل دقيق
            const userDepts: string[] = [];
            if (isExecutiveMargin) {
                // للإدارة العليا: متابعة الكتب المحالة لمكتب المدير أو إدارة القسم
                userDepts.push('مكتب مدير القسم', 'إدارة القسم');
            } else {
                if (userDept) userDepts.push(userDept);
                if (perms['archive']) userDepts.push('شعبة المتابعة اللوجستية');
                if (perms['central_follow_up']) userDepts.push('المتابعة المركزية');
                if (perms['western_follow_up']) userDepts.push('متابعة الغربية وكركوك');
                if (perms['middle_euphrates_follow_up']) userDepts.push('شعبة متابعة الفرات الاوسط');
                if (perms['southern_follow_up']) userDepts.push('شعبة متابعة الجنوبية وواسط');
                if (perms['private_transport']) userDepts.push('شعبة متابعة النقل الأهلي');
                if (perms['tankers_follow_up']) userDepts.push('شعبة متابعة الحوضيات');
                if (perms['performance_spss']) userDepts.push('وحدة تقييم الأداء');
                if (perms['admin_incoming_mail'] || perms['admin_staff']) userDepts.push('الإدارة والحاسبة');
            }

            const incomingForMe = allMail.filter((m: any) => {
                // استبعاد الكتب التي لا تزال بانتظار تهميش الإدارة العليا من الإشعارات العادية
                const isAwaitingMargin = m.stage === 'awaiting_director_margin' || m.status === 'بانتظار تهميش الإدارة العليا' || (m.type === 'وارد' && !m.directorMargin && !m.stage);
                if (isAwaitingMargin) return false;

                const forwards = Array.isArray(m.forwardedTo) ? m.forwardedTo : [];
                return forwards.some((f: any) => {
                    const dept = typeof f === 'string' ? f : f.department;
                    return userDepts.some(d => isSameDepartment(d, dept));
                });
            });
            setInboxMail(incomingForMe);

            // حساب عدادات البريد الوارد والصادر لشعبة المتابعة اللوجستية (غير المقروء + الإجمالي)
            {
                const LOG_DEPT = 'شعبة المتابعة اللوجستية';
                let incTotal = 0, incUnread = 0, outTotal = 0, outPending = 0;
                allMail.forEach((m: any) => {
                    const fwds = Array.isArray(m.forwardedTo) ? m.forwardedTo : [];
                    const mFwd = fwds.find((f: any) => isSameDepartment(typeof f === 'string' ? f : f?.department || '', LOG_DEPT));
                    const isSrc = isSameDepartment(m.sourceDepartment || m.department || '', LOG_DEPT);
                    const isTgt = isSameDepartment(m.targetEmployeeDepartment || '', LOG_DEPT);
                    const isAwait = m.stage === 'awaiting_director_margin' || m.status === 'بانتظار تهميش الإدارة العليا' || (m.type === 'وارد' && !m.directorMargin && !m.stage);
                    if (!isAwait && (mFwd || (m.type === 'وارد' && isSrc))) {
                        incTotal++;
                        const isRd = Boolean(typeof mFwd === 'object' && mFwd?.readAt) || Boolean(m.isReadByDivision);
                        if (!isRd) incUnread++;
                    }
                    const isOut = m.type === 'صادر' || m.stage === 'awaiting_division_head_signature' || m.stage === 'returned_for_amendment' || m.stage === 'employee_draft_submitted' || m.stage === 'awaiting_director_signature' || m.stage === 'awaiting_manager_signature' || m.stage === 'ready_for_outgoing_issuance' || Boolean(m.outgoingProcedure);
                    if (isOut && (isSrc || mFwd || isTgt)) {
                        outTotal++;
                        const isDone = m.stage === 'completed' || m.status === 'منجز' || Boolean(m.isIssued);
                        if (!isDone) outPending++;
                    }
                });
                setLogisticsMailCounts({ incomingTotal: incTotal, incomingUnread: incUnread, outgoingTotal: outTotal, outgoingPending: outPending });

                // حساب عدادات البريد لكل شعب ووحدات القسم + الإدارة + مكتب المدير (بدون أي استعلامات إضافية)
                const DEPTS = [
                    'شعبة المتابعة اللوجستية',
                    'شعبة متابعة الجنوبية وواسط',
                    'شعبة متابعة الفرات الاوسط',
                    'المتابعة المركزية',
                    'متابعة الغربية وكركوك',
                    'شعبة متابعة الحوضيات',
                    'شعبة متابعة النقل الأهلي',
                    'وحدة تقييم الأداء',
                    'وحدة شؤون المكتب',
                    'الإدارة والحاسبة',
                ];
                const dMap: Record<string, { inTotal: number; inUnread: number; outTotal: number; outPending: number }> = {};
                DEPTS.forEach((d) => { dMap[d] = { inTotal: 0, inUnread: 0, outTotal: 0, outPending: 0 }; });

                let cIn = 0, cOut = 0, cOutReady = 0, cArch = 0, dirIn = 0, dirInPend = 0, dirOut = 0, dirOutPend = 0;
                allMail.forEach((m: any) => {
                    const fwds = Array.isArray(m.forwardedTo) ? m.forwardedTo : [];
                    const isAwait = m.stage === 'awaiting_director_margin' || m.status === 'بانتظار تهميش الإدارة العليا' || (m.type === 'وارد' && !m.directorMargin && !m.stage);
                    const isOut = m.type === 'صادر' || m.stage === 'awaiting_division_head_signature' || m.stage === 'returned_for_amendment' || m.stage === 'employee_draft_submitted' || m.stage === 'awaiting_director_signature' || m.stage === 'awaiting_manager_signature' || m.stage === 'ready_for_outgoing_issuance' || Boolean(m.outgoingProcedure);
                    if (m.type === 'وارد') {
                        cIn++;
                        dirIn++;
                        if (isAwait) dirInPend++;
                    }
                    if (isOut) {
                        cOut++;
                        dirOut++;
                        if (m.stage === 'ready_for_outgoing_issuance' || (m.managerSignature && !m.isIssued)) cOutReady++;
                        if ((m.stage === 'awaiting_director_signature' || m.stage === 'awaiting_manager_signature' || (m.isDraft && m.stage !== 'awaiting_division_head_signature' && m.stage !== 'returned_for_amendment')) && !m.managerSignature) dirOutPend++;
                    }
                    if (m.isIssued || m.stage === 'archived_outgoing' || m.stage === 'completed' || m.status === 'منجز' || Boolean(m.archivedAt)) {
                        cArch++;
                    }

                    DEPTS.forEach((d) => {
                        const mFwd = fwds.find((f: any) => isSameDepartment(typeof f === 'string' ? f : f?.department || '', d));
                        const isSrc = isSameDepartment(m.sourceDepartment || m.department || '', d);
                        const isTgt = isSameDepartment(m.targetEmployeeDepartment || '', d);
                        if (!isAwait && (mFwd || (m.type === 'وارد' && isSrc))) {
                            dMap[d].inTotal++;
                            const isRd = Boolean(typeof mFwd === 'object' && mFwd?.readAt) || Boolean(m.isReadByDivision);
                            if (!isRd) dMap[d].inUnread++;
                        }
                        if (isOut && (isSrc || mFwd || isTgt)) {
                            dMap[d].outTotal++;
                            const isDone = m.stage === 'completed' || m.status === 'منجز' || Boolean(m.isIssued);
                            if (!isDone) dMap[d].outPending++;
                        }
                    });
                });
                setDeptMailStats(dMap);
                setCentralMailStats({ incoming: cIn, outgoing: cOut, outgoingReady: cOutReady, archived: cArch || allMail.length, directorIn: dirIn, directorInPending: dirInPend, directorOut: dirOut, directorOutPending: dirOutPend });
            }

            // Generate Notifications
            const notifs: any[] = [];
            
            if (isExecutiveMargin) {
                // 1. إشعار تهميش القسم: يظهر لمدير القسم ووكيل مدير القسم حصراً إذا كان الإشعار مفعلاً
                if (isNotificationEnabledForKeys(['manager_mail', 'department_followup', 'director_incoming_mail', 'dept_margin'])) {
                    const awaitingMarginMails = allMail.filter((m: any) => 
                        m.stage === 'awaiting_director_margin' || 
                        m.status === 'بانتظار تهميش الإدارة العليا' || 
                        (m.type === 'وارد' && !m.directorMargin && !m.stage)
                    );

                    awaitingMarginMails.forEach((m: any) => {
                        notifs.push({
                            id: `dept_margin_${m.id}`,
                            type: 'dept_margin',
                            title: '⚡ كتاب رسمي بانتظار تهميش القسم',
                            message: `الكتاب رقم (${m.number || 'بلا رقم'}) الوارد من (${m.party || 'جهة خارجية'}) بخصوص "${m.subject || 'بدون موضوع'}" بانتظار تهميشكم ومصادقتكم.`,
                            timestamp: m.timestamp?.seconds ? m.timestamp.seconds * 1000 : Date.now()
                        });
                    });
                }

                // 2. بريد محال خصيصاً لمكتب مدير القسم أو موجه للإدارة
                if (isNotificationEnabledForKeys(['director_incoming_mail', 'manager_mail', 'department_followup'])) {
                    incomingForMe.forEach((m: any) => {
                        notifs.push({
                            id: `exec_mail_${m.id}`,
                            type: 'mail',
                            title: '🏛️ بريد موجه لمكتب المدير',
                            message: `كتاب وارد رقم (${m.number || 'بلا رقم'}) بخصوص "${m.subject || 'بدون عنوان'}" موجه لمكتب الإدارة للمتابعة.`,
                            timestamp: m.timestamp?.seconds ? m.timestamp.seconds * 1000 : Date.now(),
                            dept: 'مكتب مدير القسم'
                        });
                    });
                }
            } else {
                // إشعار البريد المحول للشعب والوحدات (ذكي بحسب نوع التشكيل: شعبتكم / وحدتكم / مكتبكم)
                incomingForMe.forEach((m: any) => {
                    const forwards = Array.isArray(m.forwardedTo) ? m.forwardedTo : [];
                    const matchedForward = forwards.find((f: any) => {
                        const dept = typeof f === 'string' ? f : f.department;
                        return userDepts.some(d => isSameDepartment(d, dept));
                    });
                    const targetDept = typeof matchedForward === 'string' ? matchedForward : matchedForward?.department || userDept || 'الشعبة';
                    const targetMailKeys = getDeptMailNotifKeys(targetDept);
                    if (!isNotificationEnabledForKeys(targetMailKeys)) return;

                    const noun = getEntityNoun(targetDept);
                    const targetMeta = resolveDivisionNotifMeta(targetDept);
                    const targetMailTab = targetMeta && (targetMeta.id === 'admin' || targetMeta.id === 'private-transport' || targetMeta.id === 'logistics') ? 'incoming_mail' : 'archive';
                    notifs.push({
                        id: `mail_${m.id}`,
                        type: 'mail',
                        title: 'بريد محول جديد',
                        message: `تم تحويل كتاب ${noun.toYour} (${m.subject || 'بدون عنوان'}) بانتظار الإجراء.`,
                        timestamp: m.timestamp?.seconds ? m.timestamp.seconds * 1000 : Date.now(),
                        dept: targetDept,
                        ...(targetMeta ? { targetUrl: `${targetMeta.route}?tab=${targetMailTab}` } : {})
                    });
                });

                // إشعار لمسؤول الشعبة: مسودة إجراء مرفوعة من أحد موظفي الشعبة بانتظار المصادقة والتحويل لمدير القسم
                const submittedDrafts = allMail.filter((m: any) =>
                    (m.stage === 'awaiting_division_head_signature' || m.stage === 'employee_draft_submitted' || (m.outgoingProcedure && !m.branchHeadSignature && m.stage !== 'returned_for_amendment')) &&
                    !m.branchHeadSignature &&
                    userDepts.some(d =>
                        isSameDepartment(d, m.sourceDepartment || '') ||
                        isSameDepartment(d, m.targetEmployeeDepartment || '') ||
                        (Array.isArray(m.forwardedTo) && m.forwardedTo.some((f: any) => isSameDepartment(d, typeof f === 'string' ? f : f?.department || '')))
                    )
                );
                submittedDrafts.forEach((m: any) => {
                    const draftDept = m.sourceDepartment || m.targetEmployeeDepartment || userDept || 'الشعبة';
                    const draftMeta = resolveDivisionNotifMeta(draftDept);
                    notifs.push({
                        id: `staff_draft_${m.id}`,
                        type: 'staff_draft_submitted',
                        title: '📝 إجراء موظف بانتظار مصادقتكم',
                        message: `رفع الموظف (${m.outgoingProcedure?.submittedBy || m.targetEmployeeName || 'أحد كوادر الشعبة'}) إجراءً على الكتاب "${m.subject || 'بدون عنوان'}" بانتظار المصادقة والتحويل إلى مدير القسم.`,
                        timestamp: m.timestamp?.seconds ? m.timestamp.seconds * 1000 : Date.now(),
                        dept: draftDept,
                        ...(draftMeta ? { targetUrl: `${draftMeta.route}?tab=staff_mail` } : {})
                    });
                });
            }

            // ✅ إشعار خاص بالموظف: كتاب رسمي محال إلى عهدته للمتابعة والإنجاز (حصراً عند تفعيل الإشعار)
            if (isNotificationEnabledForKeys(['employee_forwarded_mail', 'staff_mail', 'mail_tracking', 'my_mail', 'admin_archive', 'archive'])) {
                const myUnit = String(dbUserData?.unit || profile?.unit || user?.unit || '').trim();
                const myName = String(dbUserData?.name || profile?.name || user?.name || '').trim();
                const myAssignedMails = allMail.filter((m: any) => {
                    const isAwaitingMargin = m.stage === 'awaiting_director_margin' || m.status === 'بانتظار تهميش الإدارة العليا' || (m.type === 'وارد' && !m.directorMargin && !m.stage);
                    if (isAwaitingMargin) return false;

                    const isTargetDirectly =
                        m.targetEmployeeId === user?.uid ||
                        (myUnit && m.targetEmployeeId === `unit::${myUnit}`) ||
                        (m.targetEmployeeName && myName && m.targetEmployeeName.trim() === myName);
                    const hasBranchAssignment = Array.isArray(m.forwardedTo) && m.forwardedTo.some((f: any) =>
                        Array.isArray(f.assignments) && f.assignments.some((a: any) => 
                            (a.assignedToUid === user?.uid ||
                             (myUnit && (a.assignedToUid === `unit::${myUnit}` || a.assignedToName === myUnit)) ||
                             (a.assignedToName && myName && a.assignedToName.trim() === myName)) && a.status !== 'منجز'
                        )
                    );
                    return (isTargetDirectly || hasBranchAssignment) && (m.stage === 'returned_for_amendment' || (m.employeeStatus !== 'منجز' && m.stage !== 'employee_draft_submitted' && m.stage !== 'awaiting_division_head_signature'));
                });

                myAssignedMails.forEach((m: any) => {
                    notifs.push({
                        id: `emp_assigned_${m.id}`,
                        type: 'emp_assigned',
                        title: '📬 كتاب رسمي محال إلى عهدتك',
                        message: `تم تحويل الكتاب رقم (${m.number || 'بلا رقم'}) بخصوص "${m.subject || 'بدون موضوع'}" إلى عهدتك للمتابعة والإنجاز.`,
                        timestamp: m.timestamp?.seconds ? m.timestamp.seconds * 1000 : Date.now(),
                        targetUrl: '/employee-profile?tab=employee_forwarded_mail'
                    });
                });
            }

            // ✅ تذكيرات المواقف الأسبوعية والشهرية: تظهر حصراً عند تفعيل إشعار الموقف بالشعبة
            if (!isExecutiveMargin) {
                const today = new Date();
                const dayOfMonth = today.getDate();

                const reportBranchesWithPerms = [
                    {
                        dept: 'المتابعة المركزية',
                        perm: 'central_positions',
                        divId: 'central',
                        subKeys: ['central_admin', 'central_products', 'central_factories', 'u_tech_hq', 'u_tech_baghdad', 'u_elec_stations', 'u_depots_private_trans', 'u_heavy_trans']
                    },
                    {
                        dept: 'متابعة الغربية وكركوك',
                        perm: 'western_positions',
                        divId: 'western',
                        subKeys: ['western_admin', 'western_products', 'western_factories', 'western_stations', 'hse_monthly_performance_report', 'u_depots_west', 'u_tech_west']
                    },
                    {
                        dept: 'شعبة متابعة الفرات الاوسط',
                        perm: 'middle_euphrates_positions',
                        divId: 'middle-euphrates',
                        subKeys: ['middle_positions', 'middle_euphrates_admin', 'middle_euphrates_products', 'middle_euphrates_factories', 'middle_euphrates_stations', 'u_tech_middle']
                    },
                    {
                        dept: 'شعبة متابعة الجنوبية وواسط',
                        perm: 'southern_positions',
                        divId: 'southern',
                        subKeys: ['southern_admin', 'southern_products', 'southern_factories', 'southern_stations', 'u_tech_south', 'u_depots_south']
                    }
                ];

                // 1. المواقف الأسبوعية للشعب الأربعة: أوقاتها أيام 8 و 15 و 22 و 1 بالشهر
                let weeklyTargetDay: number | null = null;
                if (dayOfMonth >= 1 && dayOfMonth <= 3) weeklyTargetDay = 1;
                else if (dayOfMonth >= 8 && dayOfMonth <= 10) weeklyTargetDay = 8;
                else if (dayOfMonth >= 15 && dayOfMonth <= 17) weeklyTargetDay = 15;
                else if (dayOfMonth >= 22 && dayOfMonth <= 24) weeklyTargetDay = 22;

                if (weeklyTargetDay !== null) {
                    const targetDay = weeklyTargetDay;
                    const isExactDay = dayOfMonth === targetDay;
                    const scheduleDate = new Date(today.getFullYear(), today.getMonth(), targetDay, 8, 0, 0);

                    reportBranchesWithPerms.forEach(({ dept, perm, divId, subKeys }) => {
                        const branchRepKeys = (Array.isArray(BRANCH_REPORTS) ? BRANCH_REPORTS : ((BRANCH_REPORTS as any)[divId] || [])).map((r: any) => r.key).filter(Boolean);
                        const allNotifKeys = [perm, `${perm}_alert`, 'positions', 'branch_all', ...subKeys, ...branchRepKeys];
                        const hasAnySubPerm = allNotifKeys.some(k => Boolean(perms[k]));
                        const isWeeklyNotifEnabled = isNotificationEnabledForKeys(allNotifKeys);
                        const isMyBranch = userDepts.some(d => isSameDepartment(d, dept)) || hasAnySubPerm || isWeeklyNotifEnabled;
                        if (isMyBranch && isWeeklyNotifEnabled) {
                            notifs.push({
                                id: `weekly_${dept}_${today.getFullYear()}_${today.getMonth() + 1}_day_${targetDay}`,
                                type: 'weekly',
                                dept: dept,
                                notifPermKeys: allNotifKeys,
                                title: isExactDay 
                                    ? `تذكير: الموقف الأسبوعي (يوم ${targetDay} بالشهر)` 
                                    : `متابعة: الموقف الأسبوعي (تاريخ ${targetDay} بالشهر)`,
                                message: isExactDay
                                    ? `حان موعد إعداد وتسليم الموقف الأسبوعي لـ (${dept}) المحدد بتاريخ ${targetDay} من الشهر. يرجى رفعه لتجنب التأخير.`
                                    : `تذكير بمتابعة إكمال وتسليم الموقف الأسبوعي لـ (${dept}) لتاريخ ${targetDay} من الشهر في حال عدم التسليم.`,
                                timestamp: scheduleDate.getTime()
                            });
                        }
                    });
                }

                // 2. المواقف الشهرية للشعب الأربعة: موعد الإشعار يوم 15 بالشهر
                if (dayOfMonth >= 15 && dayOfMonth <= 18) {
                    const isExactDay = dayOfMonth === 15;
                    const monthlyDate = new Date(today.getFullYear(), today.getMonth(), 15, 8, 0, 0);

                    reportBranchesWithPerms.forEach(({ dept, perm, divId, subKeys }) => {
                        const branchRepKeys = (Array.isArray(BRANCH_REPORTS) ? BRANCH_REPORTS : ((BRANCH_REPORTS as any)[divId] || [])).map((r: any) => r.key).filter(Boolean);
                        const allNotifKeys = [perm, `${perm}_alert`, 'positions', 'branch_all', ...subKeys, ...branchRepKeys];
                        const hasAnySubPerm = allNotifKeys.some(k => Boolean(perms[k]));
                        const isMonthlyNotifEnabled = isNotificationEnabledForKeys(allNotifKeys);
                        const isMyBranch = userDepts.some(d => isSameDepartment(d, dept)) || hasAnySubPerm || isMonthlyNotifEnabled;
                        if (isMyBranch && isMonthlyNotifEnabled) {
                            notifs.push({
                                id: `monthly_${dept}_${today.getFullYear()}_${today.getMonth() + 1}`,
                                type: 'monthly',
                                dept: dept,
                                notifPermKeys: allNotifKeys,
                                title: isExactDay 
                                    ? `تذكير: الموقف الشهري (يوم 15 بالشهر)`
                                    : `متابعة: الموقف الشهري (تاريخ 15 بالشهر)`,
                                message: isExactDay
                                    ? `حان موعد إعداد وتسليم الموقف الشهري لـ (${dept}) المحدد بتاريخ 15 من الشهر. يرجى إكماله ورفعه بأقرب وقت.`
                                    : `تذكير بمتابعة إعداد وتسليم الموقف الشهري لـ (${dept}) لتاريخ 15 من الشهر في حال عدم الرفع.`,
                                timestamp: monthlyDate.getTime()
                            });
                        }
                    });
                }
            }

            setMailAndScheduleNotifs(notifs);

        }, (err) => console.warn('DashboardLayout admin_mail snapshot notice:', err?.message));
        return () => {
          try { unsub(); } catch {}
        };
    } catch (e) {}
  }, [user, dbUserData, profile, currentRole, isNotificationEnabledForKeys, bootIdle]);

  useEffect(() => {
    if (!bootIdle) return; // يبدأ بعد ظهور الصفحة
    if (!user) return;
    try {
        const qBroadcast = query(collection(db, 'admin_broadcasts'), orderBy('timestamp', 'desc'), limit(150));
        const unsubBroadcast = onSnapshot(qBroadcast, (snap) => {
            const allBroadcasts = snap.docs.map(d => ({ id: d.id, ...d.data() }));

            const userDept = (dbUserData?.department || profile?.department || user?.department || '').trim();
            const perms = dbUserData?.permissions || profile?.permissions || {};
            const isExecutiveLeadership = ['department_manager', 'director', 'deputy_manager_1', 'deputy_manager_2'].includes(currentRole) || isExecutiveMarginRole(currentRole);

            // إشعارات الاحتياجات والتجهيزات تظهر حصراً لكوادر شعبة الإدارة والحاسبة المسؤولة عن التجهيز (وليس لمدير القسم)
            const isAdminStationeryStaff = !isExecutiveLeadership && (
                currentRole === 'admin' 
                || currentRole === 'programmer' 
                || userDept.includes('الإدارة') 
                || userDept.includes('الحاسبة') 
                || !!perms['admin_and_it'] 
                || !!perms['admin_stationery'] 
                || !!perms['u_fingerprint'] 
                || !!perms['u_incoming'] 
                || !!perms['u_outgoing'] 
                || !!perms['u_archive'] 
                || !!perms['u_papers']
            );

            const userDepts: string[] = [];
            if (perms['archive']) userDepts.push('شعبة المتابعة اللوجستية');
            if (perms['central_follow_up']) userDepts.push('المتابعة المركزية');
            if (perms['western_follow_up']) userDepts.push('متابعة الغربية وكركوك');
            if (perms['middle_euphrates_follow_up']) userDepts.push('شعبة متابعة الفرات الاوسط');
            if (perms['southern_follow_up']) userDepts.push('شعبة متابعة الجنوبية وواسط');
            if (perms['private_transport']) userDepts.push('شعبة متابعة النقل الأهلي');
            if (perms['tankers_follow_up']) userDepts.push('شعبة متابعة الحوضيات');
            if (perms['performance_spss']) userDepts.push('وحدة تقييم الأداء');
            if (userDept) userDepts.push(userDept);

            const bNotifs: any[] = [];

            allBroadcasts.forEach((b: any) => {
                const bTimeMs = b.timestamp?.seconds 
                    ? b.timestamp.seconds * 1000 
                    : (typeof b.timestamp === 'number' 
                        ? b.timestamp 
                        : (b.timestampMs || (b.createdAt ? new Date(b.createdAt).getTime() : Date.now())));
                if (!bTimeMs || isNaN(bTimeMs)) return;
                const diff = Date.now() - bTimeMs;
                if (diff >= 7 * 24 * 60 * 60 * 1000) return; // Older than 7 days

                if (b.type === 'morning_status_update' || b.broadcastType === 'morning_status_update') {
                    const divMeta = resolveDivisionNotifMeta(b.departmentId || b.department || b.dept);
                    const mPermKeys = Array.from(new Set([
                        ...(Array.isArray(b.notifPermKeys) ? b.notifPermKeys : []),
                        divMeta?.morningPermKey,
                        divMeta?.mainPermKey,
                        'fp_morning_status',
                        'u_fingerprint',
                    ].filter(Boolean) as string[]));
                    if (isNotificationEnabledForKeys(mPermKeys)) {
                        bNotifs.push({
                            id: `broadcast_morning_${b.id}`,
                            type: 'morning_status_update',
                            broadcastType: 'morning_status_update',
                            departmentId: divMeta?.id || b.departmentId || '',
                            dept: b.department || divMeta?.name || '',
                            notifPermKeys: mPermKeys,
                            tab: 'morning_status',
                            targetUrl: b.targetUrl || (divMeta ? `${divMeta.route}?tab=morning_status` : '/departments/admin?tab=morning_status&mode=central'),
                            centralTargetUrl: b.centralTargetUrl || '/departments/admin?tab=morning_status&mode=central',
                            title: b.title || `الموقف الصباحي: ${b.department || divMeta?.name || ''}`,
                            message: b.message || 'تم إرسال أو تحديث الموقف الصباحي للشعبة.',
                            timestamp: bTimeMs,
                        });
                    }
                    return;
                }

                if (b.type === 'report_variance_alert' || b.broadcastType === 'report_variance_alert') {
                    const isLeadershipOrAdmin = currentRole === 'admin' || currentRole === 'programmer' || isExecutiveLeadership;
                    const divKey = String(b.divisionKey || '').toLowerCase();
                    const bDept = String(b.department || '');
                    const matchesDivision =
                        (divKey === 'central' && (!!perms['central_follow_up'] || userDept.includes('المركزية') || userDept.includes('بغداد'))) ||
                        ((divKey === 'south' || divKey === 'southern') && (!!perms['southern_follow_up'] || userDept.includes('الجنوبية') || userDept.includes('واسط'))) ||
                        ((divKey === 'middle' || divKey === 'middle-euphrates') && (!!perms['middle_euphrates_follow_up'] || userDept.includes('الفرات'))) ||
                        (divKey === 'western' && (!!perms['western_follow_up'] || userDept.includes('الغربية') || userDept.includes('كركوك') || userDept.includes('ديالى'))) ||
                        (bDept && userDepts.some(d => d && (d.includes(bDept) || bDept.includes(d))));

                    const shouldReceive = b.scope === 'unified'
                        ? isLeadershipOrAdmin
                        : (isLeadershipOrAdmin || matchesDivision);

                    if (shouldReceive) {
                        bNotifs.push({
                            id: `broadcast_variance_${b.id}`,
                            type: 'report_variance_alert',
                            broadcastType: 'report_variance_alert',
                            dept: bDept || 'الموقف الكلي للشعب الأربعة',
                            targetUrl: b.targetUrl || '/departments/fuel-reports',
                            title: b.title || 'تنبيه فرق في الموقف',
                            message: b.message || 'تم رصد فرق ملحوظ بين الموقف الحالي والفترة السابقة.',
                            timestamp: bTimeMs,
                        });
                    }
                    return;
                }

                if (b.type === 'committee_update' || b.broadcastType === 'committee_update') {
                    // 1. مدير القسم والإدارة العليا والمبرمج لمتابعة كافة الأنشطة
                    const isLeadershipOrAdmin = currentRole === 'admin' || currentRole === 'programmer' || isExecutiveLeadership;

                    // 2. شعبة المتابعة اللوجستية (المسؤولة المركزية عن لجان التحقيق)
                    const isLogisticsStaff = userDepts.some(d => d && (d.includes('لوجست') || d.includes('لجان'))) 
                        || !!perms['archive'] 
                        || !!perms['committees'] 
                        || !!perms['logistics_follow_up'] 
                        || !!perms['u_investigative_committees'];

                    // 3. الشعبة الإقليمية المشرفة على الفرع أو الجهة الخارجية (مثلاً: فرع واسط تشرف عليه شعبة الجنوبية)
                    const supKey = b.supervisingDivisionKey;
                    const supMeta = resolveDivisionNotifMeta(supKey);
                    const isSupervisingStaff = (
                        (supKey === 'south' && (!!perms['southern_follow_up'] || userDepts.some(d => d && (d.includes('الجنوبية') || d.includes('واسط'))))) ||
                        (supKey === 'middle' && (!!perms['middle_euphrates_follow_up'] || userDepts.some(d => d && (d.includes('الفرات') || d.includes('الأوسط'))))) ||
                        (supKey === 'western' && (!!perms['western_follow_up'] || userDepts.some(d => d && (d.includes('الغربية') || d.includes('كركوك') || d.includes('ديالى'))))) ||
                        (supKey === 'central' && (!!perms['central_follow_up'] || userDepts.some(d => d && (d.includes('المركزية') || d.includes('بغداد')))))
                    );

                    // 4. الجهة المعنية أو الفرع المعني بالقضية
                    const myWorkplace = (dbUserData?.workplace || profile?.workplace || user?.workplace || '').trim();
                    const isConcernedEntity = Boolean(
                        b.entityName && myWorkplace && (
                            b.entityName.includes(myWorkplace) || myWorkplace.includes(b.entityName)
                        )
                    );

                    const commNotifKeys = [
                        'committees',
                        'committees_alert',
                        'u_investigative_committees',
                        'logistics_committees',
                        'logistics_follow_up',
                        ...(supMeta ? [supMeta.mainPermKey] : []),
                    ];
                    const isCommitteesNotifEnabled = isNotificationEnabledForKeys(commNotifKeys);

                    if (isCommitteesNotifEnabled && (isLogisticsStaff || isSupervisingStaff || isLeadershipOrAdmin || isConcernedEntity || !!perms['committees'])) {
                        bNotifs.push({
                            id: `broadcast_committee_${b.id || String(b.title || b.entityName || '').slice(0, 40) + '_' + String(b.createdAt?.seconds || b.timestamp || '')}`,
                            type: 'broadcast',
                            broadcastType: 'committee_update',
                            supervisingDivisionKey: supKey || '',
                            notifPermKeys: commNotifKeys,
                            tab: 'committees',
                            targetUrl: b.targetUrl || '/departments/logistics?tab=committees',
                            title: b.title || `موقف لجان تحقيقية (${b.entityName || 'فرع'})`,
                            message: b.message || 'تمت إضافة أو تحديث موقف لجنة تحقيقية لمتابعة أعمالها.',
                            timestamp: bTimeMs,
                            dept: b.supervisingDivisionName || 'شعبة المتابعة اللوجستية'
                        });
                    }
                    return;
                }

                if (b.type === 'report_update' || b.broadcastType === 'report_update') {
                    const divMeta = resolveDivisionNotifMeta(b.departmentId || b.department || b.dept || b.divisionPerm);
                    const repPermKeys = Array.from(new Set([
                        ...(Array.isArray(b.notifPermKeys) ? b.notifPermKeys : []),
                        b.reportKey,
                        b.unitKey,
                        b.categoryKey,
                        b.divisionPerm,
                        divMeta?.mainPermKey,
                        divMeta?.positionsPermKey,
                        'national_center_reports',
                    ].filter(Boolean) as string[]));
                    if (isNotificationEnabledForKeys(repPermKeys)) {
                        bNotifs.push({
                            id: `broadcast_report_${b.id}`,
                            type: 'report_update',
                            broadcastType: 'report_update',
                            departmentId: divMeta?.id || b.departmentId || '',
                            reportKey: b.reportKey,
                            notifPermKeys: repPermKeys,
                            tab: b.tab || 'positions',
                            targetUrl: b.targetUrl || (divMeta ? `${divMeta.route}?tab=${encodeURIComponent(b.tab || 'positions')}${b.reportKey ? `&report=${encodeURIComponent(b.reportKey)}` : ''}` : ''),
                            title: b.title || 'تحديث موقف وتقرير',
                            message: b.message || 'تم رفع أو تحديث بيانات الموقف بنجاح.',
                            timestamp: bTimeMs,
                            dept: b.department || b.dept || divMeta?.name || ''
                        });
                    }
                    return;
                }

                if (b.type === 'leave_approval_confirmed_fp') {
                    // تأكيد موافقة مدير القسم لوحدة البصمة والإدارة (حصراً إذا كان إشعار البصمة أو الإجازات مفعلاً)
                    const isFpNotifEnabled = isNotificationEnabledForKeys(['u_fingerprint', 'fp_leaves', 'fp_morning_status', 'admin_and_it']);
                    if (isFpNotifEnabled && (isAdminStationeryStaff || isExecutiveLeadership || currentRole === 'admin' || currentRole === 'programmer')) {
                        bNotifs.push({
                            id: `notif_leave_fp_${b.id}`,
                            type: 'leave_approval_fp',
                            tab: 'fingerprint',
                            targetUrl: '/departments/admin?tab=fingerprint',
                            title: b.title || 'تأكيد مصادقة إجازة (وحدة البصمة)',
                            message: b.message || `صادق مدير القسم على إجازة الموظف (${b.employeeName || 'موظف'}) للشعبة (${b.department || 'الشعبة'}) واعتمادها بالبصمة ✓`,
                            timestamp: b.timestamp?.seconds ? b.timestamp.seconds * 1000 : (typeof b.timestamp === 'number' ? b.timestamp : Date.now()),
                            dept: 'شعبة الإدارة والحاسبة'
                        });
                    }
                    return;
                }

                if (b.type === 'leave_approval_division_copy') {
                    // نسخة الشعبة المعنية بالموافقة ضمن الموقف الصباحي (حصراً إذا كان إشعار الموقف الصباحي أو الإجازات مفعلاً للشعبة)
                    const divDeptKey = getDivisionKeyFromWorkplace(b.department);
                    const isDivNotifEnabled = isNotificationEnabledForKeys([
                        'morning_status', 
                        'fp_leaves', 
                        'leaves', 
                        `${divDeptKey}_morning_status`,
                        `${divDeptKey}_follow_up`
                    ]);
                    const isConcernedStaff = currentRole === 'admin' || currentRole === 'programmer' || userDepts.some(d => isSameDepartment(d, b.department)) || (b.department && userDept && (userDept.includes(b.department) || b.department.includes(userDept)));
                    if (isDivNotifEnabled && isConcernedStaff) {
                        bNotifs.push({
                            id: `notif_leave_div_${b.id}`,
                            type: 'leave_approval_division',
                            tab: 'morning_status',
                            targetUrl: b.departmentId ? `/departments/${b.departmentId}?tab=morning_status` : '',
                            title: b.title || 'نسخة الشعبة: موافقة مدير القسم على الإجازة بالموقف الصباحي',
                            message: b.message || `تمت مصادقة وموافقة مدير القسم الرسمية على إجازة الموظف (${b.employeeName || 'موظف'}) ضمن الموقف الصباحي لشعبتكم ✓`,
                            timestamp: b.timestamp?.seconds ? b.timestamp.seconds * 1000 : (typeof b.timestamp === 'number' ? b.timestamp : Date.now()),
                            dept: b.department
                        });
                    }
                    return;
                }

                if (b.type === 'stationery') {
                    // إذا كان المستخدم من كوادر شعبة الإدارة والحاسبة المسؤولة عن التجهيز (ومفعل له إشعار الاحتياجات)
                    const isAdminStationeryNotif = isNotificationEnabledForKeys(['admin_stationery', 'stationery', 'u_papers', 'admin_and_it']);
                    if (isAdminStationeryStaff && isAdminStationeryNotif) {
                        bNotifs.push({
                            id: `broadcast_stationery_${b.id}`,
                            type: 'broadcast',
                            broadcastType: 'stationery',
                            tab: 'stationery',
                            targetUrl: '/departments/admin?tab=stationery',
                            title: `طلب احتياجات وتجهيزات (${b.department || 'إحدى الشعب'})`,
                            message: `وصل طلب احتياجات جديد: "${b.title}"`,
                            timestamp: b.timestamp.seconds * 1000,
                            isUrgent: b.urgency === 'urgent' || b.urgency === 'critical',
                            dept: b.department || 'الإدارة'
                        });
                    } else if (!isExecutiveLeadership && userDepts.some(d => d && (d === b.department || b.department?.includes(d) || d.includes(b.department)))) {
                        // إشعار لموظفي الشعبة صاحبة الطلب عند التحديث (إذا كان الإشعار مفعلاً لشعبتهم)
                        const isDeptStationeryNotif = isNotificationEnabledForKeys(['stationery', 'admin_stationery', `${getDivisionKeyFromWorkplace(b.department)}_stationery`]);
                        if (isDeptStationeryNotif) {
                            const statusText = b.status === 'completed' ? 'تم تجهيز وتسليم الطلب ✅' : b.status === 'in_progress' ? 'الطلب قيد التدقيق والتجهيز ⏳' : 'طلب احتياجات مسجل';
                            const reqMeta = resolveDivisionNotifMeta(b.department);
                            bNotifs.push({
                                id: `broadcast_stationery_dept_${b.id}_${b.status || 'new'}`,
                                type: 'broadcast',
                                broadcastType: 'stationery',
                                tab: 'stationery',
                                targetUrl: reqMeta ? `${reqMeta.route}?tab=stationery` : '',
                                title: statusText,
                                message: `طلبكم: "${b.title}" ${b.adminNotes ? `- ملاحظات: ${b.adminNotes}` : ''}`,
                                timestamp: (b.adminUpdatedAt?.seconds || b.timestamp?.seconds || Math.floor(Date.now() / 1000)) * 1000,
                                dept: b.department
                            });
                        }
                    }
                    return;
                }

                // بقية الأنواع: forms و circulars (حصراً عند تفعيل إشعار الاستمارات أو التعاميم أو الشعبة)
                if (currentRole === 'admin' || !b.department || b.department === 'الكل' || userDepts.includes(b.department)) {
                    const isForm = b.type === 'form';
                    const myDivMeta = resolveDivisionNotifMeta(userDept);
                    const notifKeys = isForm
                        ? ['forms', 'admin_forms', 'director_forms', ...(myDivMeta ? [myDivMeta.mainPermKey] : [])]
                        : ['instructions_circulars', 'admin_instructions', 'director_instructions', 'circulars', ...(myDivMeta ? [myDivMeta.mainPermKey] : [])];
                    if (isProfileBroadcastNotifEnabled(notifKeys)) {
                        const typeName = isForm ? 'طلب ملء معلومات' : 'تعميم إداري';
                        const tabName = isForm ? 'forms' : 'instructions_circulars';
                        bNotifs.push({
                            id: `broadcast_${b.id}`,
                            type: 'broadcast',
                            broadcastType: b.type,
                            tab: tabName,
                            targetUrl: `/employee-profile?tab=${tabName}`,
                            title: `إعلان جديد: ${typeName}`,
                            message: `${b.title}`,
                            timestamp: (b.timestamp?.seconds || Math.floor(Date.now() / 1000)) * 1000
                        });
                    }
                }
            });

            setBroadcastNotifs(bNotifs);
        }, (err) => console.warn('DashboardLayout broadcasts snapshot notice:', err?.message));

        // Listen for Inquiries (استعلامات) Unread Notes (حصراً عند تفعيل إشعار الاستعلامات في الصلاحيات)
        const qInquiries = query(collection(db, 'admin_inquiries'), where('hasUnreadNotes', '==', true));
        const unsubInquiries = onSnapshot(qInquiries, (snap) => {
            const hasInqNotif = isNotificationEnabledForKeys(['inquiries', 'central_inquiries', 'central_follow_up']);
            if (!hasInqNotif) {
                setInquiryNotifs([]);
                return;
            }
            
            const inqNotifs = snap.docs.map((d: any) => {
                const inq = d.data();
                return {
                    id: `inq_${d.id}`,
                    type: 'inquiry',
                    title: 'رسالة استعلامات جديدة',
                    message: `تم استقبال رسالة/ملاحظة جديدة بخصوص المراجع: ${inq.visitorName || 'غير معروف'}`,
                    timestamp: Date.now()
                };
            });
            setInquiryNotifs(inqNotifs);
        }, (err) => console.warn('DashboardLayout inquiries snapshot notice:', err?.message));

        // Listen for Ban/Lift Ban (منع ورفع منع) Recent Entries (حصراً عند تفعيل إشعار منع ورفع المنع)
        const qBanLifts = query(collection(db, 'private_transport_ban_lifts'), orderBy('timestamp', 'desc'), limit(5));
        const unsubBanLifts = onSnapshot(qBanLifts, (snap) => {
            const hasBanLiftNotif = isNotificationEnabledForKeys(['private_transport_ban_lift', 'unit_bans', 'private_transport']);
            if (!hasBanLiftNotif) {
                setBanLiftNotifs([]);
                return;
            }

            const recentBans = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter((b: any) => {
                if (!b.timestamp) return false;
                const diff = Date.now() - (b.timestamp.seconds * 1000);
                return diff < 3 * 24 * 60 * 60 * 1000; // Only show as notif for 3 days
            });

            const banNotifs = recentBans.map((b: any) => ({
                id: `banlift_${b.id}`,
                type: 'ban_lift',
                title: 'موقف جديد (منع ورفع المنع)',
                message: `تم ورود موقف من المراجع بتاريخ ${b.date || 'غير محدد'}. المنع: ${b.banCount} | الرفع: ${b.liftCount}`,
                timestamp: b.timestamp?.seconds ? b.timestamp.seconds * 1000 : Date.now()
            }));
            setBanLiftNotifs(banNotifs);
        }, (err) => console.warn('DashboardLayout banLifts snapshot notice:', err?.message));

        return () => {
            try { unsubBroadcast(); } catch {}
            try { unsubInquiries(); } catch {}
            try { unsubBanLifts(); } catch {}
        };
    } catch (e) {}
  }, [user, isNotificationEnabledForKeys, bootIdle]);

  // استماع ومتابعة دورة الـ 10 أيام للجان قيد الإنجاز (حصراً لموظفي وحدة اللجان بشعبة اللوجستية عند تفعيل الإشعار لهم)
  useEffect(() => {
    if (!bootIdle) return; // يبدأ بعد ظهور الصفحة
    if (!user) return;
    
    // استثناء مدير القسم والإدارة العليا نهائياً من إشعار اللجان الدوري
    if (['department_manager', 'director', 'deputy_manager_1', 'deputy_manager_2'].includes(currentRole) || isExecutiveMarginRole(currentRole)) {
      setCommitteesNotifs([]);
      return;
    }

    const perms = dbUserData?.permissions || profile?.permissions || {};
    const userDept = (dbUserData?.department || profile?.department || user?.department || '').trim();
    const isLogisticsStaff = isSameDepartment(userDept, 'شعبة المتابعة اللوجستية') || isSameDepartment(userDept, 'اللوجستية');

    const isNotificationEnabled = isNotificationEnabledForKeys(['committees', 'committees_alert', 'u_investigative_committees']);
    if (!isNotificationEnabled) {
      setCommitteesNotifs([]);
      return;
    }
    const hasCommitteesPerm = perms['committees'] === 'view' || isWriteLevel(perms['committees']) || perms['committees'] === true;

    if (!isNotificationEnabled || (!isLogisticsStaff && currentRole !== 'programmer') || (!hasCommitteesPerm && currentRole !== 'programmer')) {
      setCommitteesNotifs([]);
      return;
    }

    try {
      const applyItems = (items: any[]) => {
        const incomplete = items.filter(c => {
          const s = String(c.status || c.statusRaw || '').trim();
          return !s.includes('منجز') && !s.includes('مكتمل') && !s.includes('ملغ');
        });

        if (incomplete.length > 0) {
          const today = new Date();
          const day = today.getDate();
          const cycleNumber = Math.floor((day - 1) / 10) + 1;
          const cycleId = `comm_10day_${today.getFullYear()}_${today.getMonth() + 1}_cycle_${cycleNumber}`;

          setCommitteesNotifs([{
            id: cycleId,
            type: 'committee_reminder',
            title: '⚠️ تنبيه دوري (كل 10 أيام): مخاطبة رؤساء اللجان غير المكتملة',
            message: `يوجد (${incomplete.length}) لجنة قيد الإنجاز بعهدة وحدة اللجان بشعبة اللوجستية. يتوجب توجيه كتب مخاطبة لرؤساء اللجان لاستبيان موقف الحسم والإنجاز.`,
            timestamp: Date.now(),
            count: incomplete.length
          }]);
        } else {
          setCommitteesNotifs([]);
        }
      };
      let cancelled = false;
      loadCommitteesForNotif().then((items) => {
        if (cancelled) return;
        if (items.length) applyItems(items);
        else loadSeedCommittees().then(applyItems);
      }).catch(() => loadSeedCommittees().then((seed) => {
        if (cancelled) return;
        const incomplete = seed.filter(c => {
          const s = String(c.status || '').trim();
          return !s.includes('منجز') && !s.includes('ملغ');
        });
        if (incomplete.length > 0) {
          setCommitteesNotifs([{
            id: `comm_10day_seed_${new Date().getMonth() + 1}`,
            type: 'committee_reminder',
            title: '⚠️ تنبيه دوري (كل 10 أيام): مخاطبة رؤساء اللجان غير المكتملة',
            message: `يوجد (${incomplete.length}) لجنة قيد الإنجاز بعهدة وحدة اللجان بشعبة اللوجستية. يتوجب توجيه كتب مخاطبة لرؤساء اللجان لبيان موقف الإنجاز.`,
            timestamp: Date.now(),
            count: incomplete.length
          }]);
        }
      }));
      return () => { cancelled = true; };
    } catch (e) {}
  }, [user, dbUserData, profile, currentRole, isNotificationEnabledForKeys, bootIdle]);

  // ===== INBOX LOGIC =====

  if (loading || authStatus === 'loading') {
    return (
      <div className={`min-h-screen flex items-center justify-center bg-slate-50 text-slate-900 dark:bg-[#0a1c13] dark:text-white`}>
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-t-blue-500 border-blue-200 rounded-full animate-spin"></div>
          <p className="font-bold animate-pulse">جاري المصادقة الأمنية...</p>
        </div>
      </div>
    );
  }

  const toggleTheme = () => {
      const newTheme = theme === 'dark' ? 'light' : 'dark';
      setTheme(newTheme);
      localStorage.setItem('opdc_theme', newTheme);
      if (newTheme === 'dark') document.documentElement.classList.add('dark');
      else document.documentElement.classList.remove('dark');
      window.dispatchEvent(new Event('themeChange'));
  };

  const handleLogout = async () => { 
      const actorName = profile?.name || dbUserData?.name || user?.displayName || user?.name || user?.email || 'المستخدم';
      const currentUid = user?.uid || profile?.uid || '';
      
      // 1. تسجيل حركة الخروج في سجل العمليات فوراً (محلياً وخادمياً)
      try { 
        await logActivity(
          profile || user, 
          'تسجيل خروج', 
          `قام (${actorName}) بتسجيل الخروج من النظام وإنهاء الجلسة`, 
          { type: 'logout', uid: currentUid, userName: actorName }
        ); 
      } catch (err) {
        console.warn('Logout log error:', err);
      }

      // 2. ضمان الإرسال عبر API الخادم قبل فك جلسة Firebase Auth
      if (typeof window !== 'undefined') {
        try {
          fetch('/api/activity-log', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              uid: currentUid,
              userName: actorName,
              action: 'تسجيل خروج',
              activity: 'تسجيل خروج',
              details: `قام (${actorName}) بتسجيل الخروج من النظام وإنهاء الجلسة`,
              category: 'أمان وتسجيل دخول',
              type: 'logout',
              department: profile?.department || user?.department || 'قسم التنسيق والمتابعة المركزي',
              role: currentRole || profile?.role || 'موظف',
            })
          }).catch(() => {});
        } catch (_) {}

        localStorage.removeItem('opdc_cached_name');
        localStorage.removeItem('opdc_cached_photo');
        localStorage.removeItem('opdc_last_user');
        localStorage.removeItem('opdc_custom_auth_override');
        localStorage.removeItem('currentRole');
        if (currentUid) sessionStorage.removeItem(`opdc_session_logged_${currentUid}`);
      }

      await signOut(auth); 
      router.push('/auth/login'); 
  };

  const isLogistics = pathname.includes('/departments/logistics');
  const isSouthern = pathname.includes('/departments/southern');
  const isCentral = pathname.includes('/departments/central');
  const isWestern = pathname.includes('/departments/western');
  const isMiddleEuphrates = pathname.includes('/departments/middle-euphrates');
  const isFuelReports = pathname.includes('/departments/fuel-reports');
  const isDepartmentFollowup = pathname.includes('/departments/department-followup') || pathname.includes('/departments/fuel-reports');
  const isOfficeUnit = pathname.includes('/departments/office-unit');
  const isUsers = pathname.includes('/users');
  const isPerformance = pathname.includes('/departments/performance');
  const isPrivateTransport = pathname.includes('/departments/private-transport');
  const isReports = pathname.includes('/departments/reports');
  const isAdmin = pathname.includes('/departments/admin');
  const isTankers = pathname.includes('/departments/tankers');
  const isHomePage = pathname === '/';

  const activeDivisionKey = isLogistics
    ? 'logistics'
    : isSouthern
    ? 'southern'
    : isMiddleEuphrates
    ? 'middle_euphrates'
    : isCentral
    ? 'central'
    : isWestern
    ? 'western'
    : isDepartmentFollowup
    ? 'department_followup'
    : isPerformance
    ? 'performance'
    : isOfficeUnit
    ? 'office_unit'
    : isPrivateTransport
    ? 'private_transport'
    : isAdmin
    ? 'admin'
    : isTankers
    ? 'tankers'
    : '';

  const isSupervisory = activeDivisionKey
    ? isDivisionSupervisory(effectiveUser, activeDivisionKey)
    : isTopLeader;

  // أدوات متابعة الموظفين (بريد محال/تقييم/سجل حركات/اقتراحات): للمسؤول تلقائياً، ولغيره حسب الصلاحيات
  const staffTool = (tool: string) => isSupervisory || hasStaffToolPerm(effectiveUser, activeDivisionKey, tool);
  const staffToolAny = ['staff_mail', 'staff_evaluations', 'staff_activity_log', 'suggestions'].some((t) => staffTool(t));

  const rosterCanonicalName = (() => {
    if (isExternalUser) return '';
    void rosterNameTick;
    try {
      const roster = buildQualityStaffRoster(readStaffCache());
      if (!roster.length) return '';
      const ids = new Set(
        [effectiveUser?.uid, effectiveUser?.id, effectiveUser?.officialId, effectiveUser?.username, user?.uid]
          .map((x) => String(x || '').trim().toLowerCase())
          .filter(Boolean)
      );
      const rawName = String(effectiveUser?.name || cachedName || user?.displayName || '').trim();
      const match =
        roster.find((s: any) => {
          const sIds = [s.id, s.firestoreDocId, s.uid, s.officialId, s.username]
            .map((x) => String(x || '').trim().toLowerCase())
            .filter(Boolean);
          return sIds.some((id) => ids.has(id));
        }) ||
        (rawName ? roster.find((s: any) => s?.name && isNameMatch(s.name, rawName)) : null);
      return String(match?.name || '').trim();
    } catch {
      return '';
    }
  })();

  const displayFullName = rosterCanonicalName || effectiveUser?.name || cachedName || user?.displayName || user?.name || 'مستخدم';
  const displayPhoto = effectiveUser?.photoURL || cachedPhoto || user?.photoURL || '';

  // دالة فحص الصلاحيات المحدثة لضمان عرض الأقسام بشكل صحيح
  const canView = (module: string) => {
     if (isProgrammer) return true;
     const perms = effectiveUser?.permissions || {};
     if (effectiveUser?.permissionsCustomized) {
        return perms[module] === 'view' || isWriteLevel(perms[module]) || perms[module] === true;
     }
     if (isTopLeader) return true;
     return perms[module] === 'view' || isWriteLevel(perms[module]) || perms[module] === true;
  };

  const isReadId = makeReadChecker(readNotifs);
  const unreadNotifs = displayNotifs.filter(n => !isReadId(n.id));

  return (
    <div className={`flex h-screen h-[100dvh] font-sans overflow-hidden relative antialiased transition-colors duration-150 print:h-auto print:overflow-visible print:bg-white bg-slate-50 text-slate-800 dark:bg-[#07110c] dark:text-slate-100`} dir="rtl">
      
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden print:hidden">
         <div className="absolute inset-0 opacity-[0.03] dark:opacity-[0.05]" style={{ backgroundImage: 'radial-gradient(#94a3b8 1px, transparent 1px)', backgroundSize: '24px 24px' }}></div>
         <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_10%,rgba(16,185,129,0.05),transparent_40%),radial-gradient(circle_at_85%_85%,rgba(234,179,8,0.05),transparent_45%),radial-gradient(circle_at_80%_25%,rgba(56,189,248,0.05),transparent_35%)] dark:bg-[radial-gradient(circle_at_15%_10%,rgba(16,185,129,0.10),transparent_45%),radial-gradient(circle_at_85%_85%,rgba(234,179,8,0.08),transparent_50%),radial-gradient(circle_at_80%_25%,rgba(56,189,248,0.10),transparent_40%)] pointer-events-none"></div>
      </div>

      {/* خلفية معتمة عند فتح القائمة الجانبية في الشاشات غير الكبيرة (الموبايل والتابلت بوضعي العرض والطول) */}
      {!isLargeScreen && isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[45] print:hidden" 
          onClick={() => {
            setIsMobileMenuOpen(false);
          }} 
        />
      )}

      {(!isHomePage || isMobileMenuOpen) && (
        <aside
          onClick={(e) => {
            if (!isLargeScreen && (e.target as HTMLElement).closest('a')) {
              setIsMobileMenuOpen(false);
            }
          }}
          className={`fixed ${isLargeScreen ? 'relative' : ''} inset-y-0 right-0 flex-shrink-0 flex flex-col shadow-[10px_0_40px_rgba(0,0,0,0.05)] ${isLargeScreen ? '' : 'transition-all duration-150'} z-50 ${isLargeScreen ? 'z-40' : ''} h-full print:hidden bg-white dark:bg-[#0c1a13] border-l border-slate-200/90 dark:border-slate-800/90 pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pr-[env(safe-area-inset-right,0px)]
            ${isLargeScreen
              ? (!isHomePage && isSidebarOpen ? "translate-x-0 w-72 opacity-100 pointer-events-auto overflow-visible" : "translate-x-full w-0 opacity-0 pointer-events-none overflow-hidden")
              : (isMobileMenuOpen ? "translate-x-0 w-72 max-w-[85vw] opacity-100 pointer-events-auto overflow-visible" : "translate-x-full w-0 opacity-0 pointer-events-none overflow-hidden")
            }
        `}>
           <div className={`flex h-16 sm:h-20 items-center justify-between border-b p-3 sm:p-4 min-w-[16rem] sm:min-w-[18rem] relative bg-white/80 border-slate-200/80 dark:bg-[#0c1a13]/80 dark:border-slate-800/80`}>
              {isExternalUser ? (
                 <div className="flex items-center gap-3 w-full px-2">
                    <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                       <Building className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0 text-right">
                       <h4 className="text-xs font-black text-slate-800 dark:text-white truncate">{userExternalEntity || 'جهة تابعة للشركة'}</h4>
                       <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                          {externalNavCards.length === 1 && externalNavCards[0].id === 'inquiries' ? 'مكتب الاستعلامات والمتابعة' : 'بوابة المواقف والمتابعة'}
                       </span>
                    </div>
                 </div>
              ) : (
                 <Link
                    href="/"
                    prefetch={true}
                    onClick={() => {
                       setIsMobileMenuOpen(false);
                    }}
                    className={`relative z-50 pointer-events-auto flex flex-col items-center group cursor-pointer w-full text-center p-2 rounded-xl transition-colors hover:bg-slate-100 dark:hover:bg-slate-800`}
                 >
                    <Home className={`w-6 h-6 mb-1 transition-colors text-slate-400 group-hover:text-cyan-600 dark:text-slate-500 dark:group-hover:text-cyan-400`} />
                    <span className={`text-[11px] font-bold whitespace-nowrap text-slate-600 dark:text-slate-400`}>العودة للوحة الرئيسية</span>
                 </Link>
              )}
              <button 
                onClick={() => {
                  setIsMobileMenuOpen(false);
                }} 
                className={`${isLargeScreen ? 'hidden' : ''} absolute left-4 p-2 rounded-xl border shadow-sm transition-colors bg-white border-slate-200 text-rose-500 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-rose-400 dark:hover:bg-slate-700`}
                title="إغلاق القائمة"
              >
                 <X className="w-5 h-5" />
              </button>
           </div>
           
           <nav className="flex-1 py-4 sm:py-6 overflow-y-auto custom-scrollbar flex flex-col px-3 space-y-1.5 z-10 min-w-[15rem] sm:min-w-[16rem]">
              {isExternalUser ? (
                 <>
                    <div className="mb-4 p-3 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-right">
                       <span className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 px-2 py-0.5 rounded-full bg-indigo-500/10">جهة خارجية تابعة للشركة</span>
                       <h3 className="text-sm font-black text-slate-900 dark:text-white mt-1.5 truncate">{userExternalEntity || 'جهة خارجية'}</h3>
                       <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold mt-0.5">الصفحات والمواقف المخصصة</p>
                    </div>

                    <NavItem 
                        theme={theme} 
                        href="/" 
                        icon={<Home className="w-5 h-5 text-indigo-400"/>} 
                        label="اللوحة الرئيسية" 
                        active={pathname === '/'} 
                     />

                     {externalNavCards.map(c => {
                       const [path, query] = c.href.split('?');
                       const reqTab = query ? new URLSearchParams(query).get('tab') : null;
                       const isActive = pathname === path && (!reqTab || reqTab === currentTab);
                       return (
                         <NavItem 
                           key={c.id}
                           theme={theme} 
                           href={c.href} 
                           icon={getExternalNavIcon(c.iconType)} 
                           label={c.title} 
                           active={isActive} 
                         />
                       );
                     })}
                 </>
              ) : (
                 <>
              
              <div className={`mb-6`}>
                 <div className="mb-2 p-3 rounded-2xl bg-gradient-to-r from-rose-500/10 via-cyan-500/10 to-blue-500/10 border-2 border-cyan-500/30 shadow-md">
                    <div className="flex items-center justify-between mb-2">
                       <span className="text-[10px] font-black text-cyan-600 dark:text-cyan-400 px-2 py-0.5 rounded-full bg-cyan-500/10">الخدمات الشخصية</span>
                       <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400">ملف الموظف</span>
                    </div>
                    <Link 
                       href="/employee-profile?tab=home" 
                       prefetch={true}
                       className={`flex items-center gap-3 p-2 rounded-xl transition-all duration-200 ${
                          pathname === '/employee-profile' && (!currentTab || currentTab === 'home')
                             ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-600/30'
                             : 'bg-white/80 dark:bg-slate-800/80 hover:bg-cyan-50 dark:hover:bg-slate-700 text-slate-800 dark:text-white'
                       }`}
                    >
                       <div className="h-10 w-10 rounded-xl overflow-hidden border border-cyan-500/40 flex items-center justify-center bg-cyan-500/10 flex-shrink-0">
                          {displayPhoto ? (
                             <img src={displayPhoto} className="w-full h-full object-cover" alt="Profile" />
                          ) : (
                             <UserCheck className="w-6 h-6 text-cyan-600 dark:text-cyan-400" />
                          )}
                       </div>
                       <div className="flex-1 min-w-0 text-right">
                          <h4 className="text-xs font-black truncate">ملفي الشخصي</h4>
                          <p className="text-[10px] opacity-75 truncate">{displayFullName || 'الخدمات والوثائق'}</p>
                       </div>
                       <ArrowLeft className="w-4 h-4 opacity-70 flex-shrink-0" />
                    </Link>
                 </div>

                 {/* القوائم الفرعية للملف الشخصي */}
                 {pathname === '/employee-profile' && (
                    <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                       <NavItem theme={theme} href="/employee-profile?tab=instructions_circulars" icon={<BookOpen className="w-4 h-4 text-blue-400"/>} label="التعليمات والتعاميم المركزية" active={currentTab === 'instructions_circulars'} />
                       <NavItem theme={theme} href="/employee-profile?tab=forms" icon={<ClipboardList className="w-4 h-4 text-emerald-400"/>} label="ملء المعلومات والاستمارات" active={currentTab === 'forms'} />
                       <NavItem theme={theme} href="/employee-profile?tab=committees" icon={<Users className="w-4 h-4 text-amber-400"/>} label="اللجان" active={currentTab === 'committees'} />
                       <NavItem theme={theme} href="/employee-profile?tab=employee_forwarded_mail" icon={<Send className="w-4 h-4 text-teal-400"/>} label="البريد المحول للموظف" active={currentTab === 'employee_forwarded_mail'} />
                       <NavItem theme={theme} href="/employee-profile?tab=courses" icon={<GraduationCap className="w-4 h-4 text-indigo-400"/>} label="الدورات" active={currentTab === 'courses'} />
                       <NavItem theme={theme} href="/employee-profile?tab=bonuses_title" icon={<TrendingUp className="w-4 h-4 text-pink-400"/>} label="العلاوات وتغير عنوان" active={currentTab === 'bonuses_title'} />
                       <NavItem theme={theme} href="/employee-profile?tab=missions" icon={<Plane className="w-4 h-4 text-cyan-400"/>} label="الايفادات" active={currentTab === 'missions'} />
                       <NavItem theme={theme} href="/employee-profile?tab=attendance" icon={<CheckCircle className="w-4 h-4 text-emerald-400"/>} label="حضور الموظفين" active={['attendance', 'leaves', 'time_offs', 'overtime', 'absences'].includes(currentTab)} />
                       <NavItem theme={theme} href="/employee-profile?tab=work_duties" icon={<Briefcase className="w-4 h-4 text-blue-400"/>} label="واجبات العمل" active={currentTab === 'work_duties'} />
                       <NavItem theme={theme} href="/employee-profile?tab=sick_leaves" icon={<Plus className="w-4 h-4 text-pink-400"/>} label="المرضيات" active={currentTab === 'sick_leaves'} />
                       <NavItem theme={theme} href="/employee-profile?tab=suggestions" icon={<Lightbulb className="w-4 h-4 text-yellow-400"/>} label="اقتراحي" active={currentTab === 'suggestions'} />
                       <NavItem theme={theme} href="/employee-profile?tab=activity_log" icon={<Activity className="w-4 h-4 text-sky-400"/>} label="سجل نشاطاتي وعملياتي" active={['activity_log', 'activity_logs', 'logs', 'staff_activity_log'].includes(currentTab)} />
                       <NavItem theme={theme} href="/employee-profile?tab=password_change" icon={<Key className="w-4 h-4 text-amber-400"/>} label="تبديل كلمة المرور" active={currentTab === 'password_change'} />
                       <NavItem theme={theme} href="/employee-profile?tab=profile_photo" icon={<UserCircle className="w-4 h-4 text-cyan-400"/>} label="تبديل صورة الملف الشخصي" active={currentTab === 'profile_photo'} />
                    </div>
                 )}
              </div>

              {/* القائمة الجانبية المحدثة الخاصة باللوجستية */}
              {isLogistics && (
                 <>
                    <div className={`mb-4 px-2 flex items-center gap-2 border-b pb-2 text-cyan-700 border-slate-200 dark:text-cyan-400 dark:border-slate-800`}><Layers className="w-5 h-5" /><h3 className="font-black text-sm whitespace-nowrap">شعبة المتابعة اللوجستية</h3></div>
                    <NavItem theme={theme} href="/departments/logistics?tab=home" icon={<Home className="w-5 h-5"/>} label="الرئيسية للشعبة" active={currentTab === 'home'} />
                    <NavItem theme={theme} href="/departments/logistics?tab=morning_status" icon={<Clock className="w-5 h-5 text-amber-400"/>} label="الموقف الصباحي للشعبة" active={currentTab === 'morning_status'} />
                    {staffToolAny && (
                       <>
                          {staffTool('staff_mail') && <NavItem theme={theme} href="/departments/logistics?tab=staff_mail" icon={<Mail className="w-5 h-5 text-amber-400"/>} label="بريد موظفي الشعبة المحال" active={currentTab === 'staff_mail'} />}
                          {staffTool('staff_evaluations') && <NavItem theme={theme} href="/departments/logistics?tab=staff_evaluations" icon={<Award className="w-5 h-5 text-yellow-400"/>} label="تقييم موظفي الشعبة" active={currentTab === 'staff_evaluations'} />}
                           {staffTool('staff_activity_log') && <NavItem theme={theme} href="/departments/logistics?tab=staff_activity_log" icon={<Activity className="w-5 h-5 text-cyan-400"/>} label="سجل حركات موظفي الشعبة" active={currentTab === 'staff_activity_log'} />}
                          {staffTool('suggestions') && <NavItem theme={theme} href="/departments/logistics?tab=suggestions" icon={<Lightbulb className="w-5 h-5 text-yellow-400"/>} label="اقتراحات موظفي الشعبة" active={currentTab === 'suggestions'} />}
                       </>
                    )}
                     {(canView('archive') || canView('logistics_incoming_mail') || canView('logistics_outgoing_mail')) && (
                        <>
                           <NavItem theme={theme} href="/departments/logistics?tab=incoming_mail" icon={<Mail className="w-5 h-5 text-emerald-400"/>} label="البريد الوارد" active={currentTab === 'incoming_mail'} unreadCount={logisticsMailCounts.incomingUnread} totalCount={logisticsMailCounts.incomingTotal + logisticsArchiveCounts.incoming} />
                           <NavItem theme={theme} href="/departments/logistics?tab=outgoing_mail" icon={<Send className="w-5 h-5 text-sky-400"/>} label="البريد الصادر" active={currentTab === 'outgoing_mail'} unreadCount={logisticsMailCounts.outgoingPending} totalCount={logisticsMailCounts.outgoingTotal + logisticsArchiveCounts.outgoing} />
                           <NavItem theme={theme} href="/departments/logistics?tab=archive" icon={<Archive className="w-5 h-5 text-teal-400"/>} label="الأرشفة المحلية" active={currentTab === 'archive'} totalCount={logisticsArchiveCounts.total} />
                        </>
                     )}
                     {canView('logistics_stationery') && <NavItem theme={theme} href="/departments/logistics?tab=stationery" icon={<PenTool className="w-5 h-5 text-purple-400"/>} label="احتياجات الشعبة" active={currentTab === 'stationery'} />}
                    {canView('committees') && (
                          <NavItem theme={theme} href="/departments/logistics?tab=committees" icon={<ShieldCheck className="w-5 h-5"/>} label="وحدة متابعة اللجان التحقيقية" active={currentTab === 'committees'} />
                    )}
                    {(canView('minister') || canView('deputy')) && (
                       <>
                          <NavItem theme={theme} href="/departments/logistics?tab=correspondence" icon={<MessageSquare className="w-5 h-5 text-blue-400"/>} label="وحدة متابعة اجابات المراسلات" active={['correspondence', 'minister', 'deputy'].includes(currentTab)} />
                          {['correspondence', 'minister', 'deputy'].includes(currentTab) && (
                              <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                  {canView('minister') && <NavItem theme={theme} href="/departments/logistics?tab=minister" icon={<FileText className="w-4 h-4 text-blue-400"/>} label="تقارير السيد الوزير" active={currentTab === 'minister'} />}
                                  {canView('deputy') && <NavItem theme={theme} href="/departments/logistics?tab=deputy" icon={<FileText className="w-4 h-4 text-fuchsia-400"/>} label="تقارير السيد الوكيل" active={currentTab === 'deputy'} />}
                              </div>
                          )}
                       </>
                    )}
                    {(canView('generators') || canView('electronic_systems')) && (
                       <>
                          <NavItem theme={theme} href="/departments/logistics?tab=technical" icon={<Cpu className="w-5 h-5 text-amber-400"/>} label="وحدة المتابعة التقنية" active={['technical', 'generators', 'electronic_systems'].includes(currentTab)} />
                          {['technical', 'generators', 'electronic_systems'].includes(currentTab) && (
                              <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                  {canView('generators') && <NavItem theme={theme} href="/departments/logistics?tab=generators" icon={<Zap className="w-4 h-4 text-amber-400"/>} label="المولدات السكنية" active={currentTab === 'generators'} />}
                                  {canView('electronic_systems') && <NavItem theme={theme} href="/departments/logistics?tab=electronic_systems" icon={<Radio className="w-4 h-4 text-cyan-400"/>} label="الأنظمة الإلكترونية (الحوضيات و GPRS)" active={currentTab === 'electronic_systems'} />}
                              </div>
                          )}
                       </>
                    )}
                 </>
              )}

                           {/* القوائم الجانبية للشعب الإقليمية */}
              {(isSouthern || isMiddleEuphrates || isCentral || isWestern) && (() => {
                 const divisionConfig = isSouthern
                   ? { path: '/departments/southern', title: 'شعبة متابعة المنطقة الجنوبية وفرع واسط', permission: 'southern_follow_up', color: 'text-emerald-700 border-slate-200 dark:text-emerald-400 dark:border-slate-800' }
                   : isMiddleEuphrates
                   ? { path: '/departments/middle-euphrates', title: 'شعبة متابعة فروع الفرات الأوسط', permission: 'middle_euphrates_follow_up', color: 'text-teal-700 border-slate-200 dark:text-teal-400 dark:border-slate-800' }
                   : isCentral
                   ? { path: '/departments/central', title: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', permission: 'central_follow_up', color: 'text-fuchsia-700 border-slate-200 dark:text-fuchsia-400 dark:border-slate-800' }
                   : { path: '/departments/western', title: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', permission: 'western_follow_up', color: 'text-orange-700 border-slate-200 dark:text-orange-400 dark:border-slate-800' };
                 return (
                 <>
                    <div className={`mb-4 px-2 flex items-center gap-2 border-b pb-2 ${divisionConfig.color}`}><MapPin className="w-5 h-5" /><h3 className="font-black text-sm whitespace-nowrap">{divisionConfig.title}</h3></div>
                    <NavItem theme={theme} href={`${divisionConfig.path}?tab=home`} icon={<Home className="w-5 h-5"/>} label="الرئيسية للشعبة" active={currentTab === 'home'} />
                    <NavItem theme={theme} href={`${divisionConfig.path}?tab=morning_status`} icon={<Clock className="w-5 h-5 text-amber-400"/>} label="الموقف الصباحي للشعبة" active={currentTab === 'morning_status'} />
                    {staffToolAny && (
                       <>
                          {staffTool('staff_mail') && <NavItem theme={theme} href={`${divisionConfig.path}?tab=staff_mail`} icon={<Mail className="w-5 h-5 text-amber-400"/>} label="بريد موظفي الشعبة المحال" active={currentTab === 'staff_mail'} />}
                          {staffTool('staff_evaluations') && <NavItem theme={theme} href={`${divisionConfig.path}?tab=staff_evaluations`} icon={<Award className="w-5 h-5 text-yellow-400"/>} label="تقييم موظفي الشعبة" active={currentTab === 'staff_evaluations'} />}
                           {staffTool('staff_activity_log') && <NavItem theme={theme} href={`${divisionConfig.path}?tab=staff_activity_log`} icon={<Activity className="w-5 h-5 text-cyan-400"/>} label="سجل حركات موظفي الشعبة" active={currentTab === 'staff_activity_log'} />}
                          {staffTool('suggestions') && <NavItem theme={theme} href={`${divisionConfig.path}?tab=suggestions`} icon={<Lightbulb className="w-5 h-5 text-yellow-400"/>} label="اقتراحات موظفي الشعبة" active={currentTab === 'suggestions'} />}
                       </>
                    )}
                     {(canView(`${divisionConfig.permission.replace('_follow_up', '')}_incoming_mail`) ||
                       canView(`${divisionConfig.permission.replace('_follow_up', '')}_outgoing_mail`) ||
                       canView(`${divisionConfig.permission.replace('_follow_up', '')}_archive`)) && (
                       <NavItem
                         theme={theme}
                         href={`${divisionConfig.path}?tab=admin_archive`}
                         icon={<FolderLock className="w-5 h-5 text-emerald-400"/>}
                         label="الإدارة والأرشفة"
                         active={['admin_archive', 'incoming_mail', 'outgoing_mail', 'archive'].includes(currentTab)}
                         unreadCount={(() => {
                           const key = isSouthern ? 'شعبة متابعة الجنوبية وواسط' : isMiddleEuphrates ? 'شعبة متابعة الفرات الاوسط' : isWestern ? 'متابعة الغربية وكركوك' : 'المتابعة المركزية';
                           return (deptMailStats[key]?.inUnread || 0) + (deptMailStats[key]?.outPending || 0);
                         })()}
                         totalCount={(() => {
                           const key = isSouthern ? 'شعبة متابعة الجنوبية وواسط' : isMiddleEuphrates ? 'شعبة متابعة الفرات الاوسط' : isWestern ? 'متابعة الغربية وكركوك' : 'المتابعة المركزية';
                           return (deptMailStats[key]?.inTotal || 0) + (deptMailStats[key]?.outTotal || 0);
                         })()}
                       />
                     )}

                     {/* Custom regional ones */}
                     {isSouthern && canView('u_depots_south') && <NavItem theme={theme} href="/departments/southern?tab=u_depots_south" icon={<Warehouse className="w-5 h-5 text-slate-400"/>} label="المستودعات والشركات" active={currentTab === 'u_depots_south'} />}
                     {isSouthern && canView('u_tech_south') && <NavItem theme={theme} href="/departments/southern?tab=u_tech_south" icon={<Wrench className="w-5 h-5 text-slate-400"/>} label="المتابعة الفنية" active={currentTab === 'u_tech_south'} />}

                     {isMiddleEuphrates && canView('u_depots_middle') && <NavItem theme={theme} href="/departments/middle-euphrates?tab=u_depots_middle" icon={<Warehouse className="w-5 h-5 text-slate-400"/>} label="متابعة المستودعات" active={currentTab === 'u_depots_middle'} />}
                     {isMiddleEuphrates && canView('u_tech_middle') && <NavItem theme={theme} href="/departments/middle-euphrates?tab=u_tech_middle" icon={<Wrench className="w-5 h-5 text-slate-400"/>} label="المتابعة الفنية" active={currentTab === 'u_tech_middle'} />}

                     {isWestern && canView('u_depots_west') && <NavItem theme={theme} href="/departments/western?tab=u_depots_west" icon={<Warehouse className="w-5 h-5 text-slate-400"/>} label="المستودعات والشركات" active={currentTab === 'u_depots_west'} />}
                     {isWestern && canView('u_tech_west') && <NavItem theme={theme} href="/departments/western?tab=u_tech_west" icon={<Wrench className="w-5 h-5 text-slate-400"/>} label="المتابعة الفنية" active={currentTab === 'u_tech_west'} />}

                     {isCentral && canView('u_tech_hq') && <NavItem theme={theme} href="/departments/central?tab=u_tech_hq" icon={<Building className="w-5 h-5 text-slate-400"/>} label="المتابعة العامة" active={currentTab === 'u_tech_hq'} />}
                     {isCentral && canView('u_tech_baghdad') && <NavItem theme={theme} href="/departments/central?tab=u_tech_baghdad" icon={<Wrench className="w-5 h-5 text-slate-400"/>} label="المتابعة الفنية" active={currentTab === 'u_tech_baghdad'} />}
                     {isCentral && canView('u_elec_stations') && <NavItem theme={theme} href="/departments/central?tab=u_elec_stations" icon={<Zap className="w-5 h-5 text-slate-400"/>} label="محطات الكهرباء" active={currentTab === 'u_elec_stations'} />}
                     {isCentral && canView('u_depots_private_trans') && <NavItem theme={theme} href="/departments/central?tab=u_depots_private_trans" icon={<Warehouse className="w-5 h-5 text-slate-400"/>} label="المستودعات والشركات" active={currentTab === 'u_depots_private_trans'} />}
                     {isCentral && canView('u_heavy_trans') && <NavItem theme={theme} href="/departments/central?tab=u_heavy_trans" icon={<Truck className="w-5 h-5 text-slate-400"/>} label="النقل والتكييل" active={currentTab === 'u_heavy_trans'} />}

                     {canView(`${divisionConfig.permission.replace('_follow_up', '')}_stationery`) && <NavItem theme={theme} href={`${divisionConfig.path}?tab=stationery`} icon={<PenTool className="w-5 h-5 text-purple-400"/>} label="احتياجات الشعبة" active={currentTab === 'stationery'} />}
                     {divisionConfig.path === '/departments/central' && (canView('central_inquiries') || canView('admin_inquiries')) && (
                        <NavItem theme={theme} href="/departments/central?tab=inquiries" icon={<Search className="w-5 h-5 text-indigo-400"/>} label="متابعة الاستعلامات" active={currentTab === 'inquiries'} />
                     )}
                    {canView(divisionConfig.permission.replace('_follow_up', '_positions')) && (
                       <>
                           <NavItem theme={theme} href={`${divisionConfig.path}?tab=positions`} icon={<FileSpreadsheet className="w-5 h-5"/>} label="المواقف" active={currentTab === 'positions' || ['admin', 'products', 'factories', 'stations'].includes(currentTab)} />
                           {/* القوائم الفرعية للمواقف */}
                           {['positions', 'admin', 'products', 'factories', 'stations'].includes(currentTab) && (
                               <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                   {canView(divisionConfig.permission.replace('_follow_up', '_admin')) && (
                                       <NavItem theme={theme} href={`${divisionConfig.path}?tab=admin`} icon={<ShieldCheck className="w-4 h-4"/>} label="الإدارية والأمنية" active={currentTab === 'admin'} />
                                   )}
                                   {canView(divisionConfig.permission.replace('_follow_up', '_products')) && (
                                       <NavItem theme={theme} href={`${divisionConfig.path}?tab=products`} icon={<Droplet className="w-4 h-4"/>} label="حركة المنتجات" active={currentTab === 'products'} />
                                   )}
                                   {canView(divisionConfig.permission.replace('_follow_up', '_factories')) && (
                                       <NavItem theme={theme} href={`${divisionConfig.path}?tab=factories`} icon={<Factory className="w-4 h-4"/>} label="المعامل والدوائر" active={currentTab === 'factories'} />
                                   )}
                                   {divisionConfig.path !== '/departments/central' && canView(divisionConfig.permission.replace('_follow_up', '_stations')) && (
                                       <NavItem theme={theme} href={`${divisionConfig.path}?tab=stations`} icon={<Zap className="w-4 h-4"/>} label="المحطات والمولدات" active={currentTab === 'stations'} />
                                   )}
                               </div>
                           )}
                       </>
                    )}
                 </>);
              })()}

              {/* القائمة الجانبية لمدير القسم والموقف الكلي */}
              {isDepartmentFollowup && (
                 <>
                    <div className={`mb-4 px-2 flex items-center gap-2 border-b pb-2 text-blue-700 border-slate-200 dark:text-blue-400 dark:border-slate-800`}>
                        <LayoutDashboard className="w-5 h-5" />
                        <div>
                           <h3 className="font-black text-sm whitespace-nowrap">مدير القسم</h3>
                           <p className="text-[10px] font-bold text-slate-400">السيد علي صباح حسن (مدير القسم)</p>
                        </div>
                    </div>
                    <NavItem theme={theme} href="/departments/department-followup?tab=home" icon={<Home className="w-5 h-5"/>} label="الرئيسية" active={currentTab === 'home' && !isFuelReports} />
                    
                    {/* بريد وتهميش مدير القسم */}
                    {canView('manager_mail') && <NavItem theme={theme} href="/departments/department-followup?tab=manager_mail" icon={<Mail className="w-5 h-5 text-rose-400"/>} label="بريد وتهميش المدير" active={currentTab === 'manager_mail'} unreadCount={centralMailStats.directorInPending} totalCount={centralMailStats.directorIn} />}

                    {/* البريد الصادر وتوقيع مدير القسم */}
                    {canView('manager_mail') && <NavItem theme={theme} href="/departments/department-followup?tab=manager_outgoing" icon={<FileSignature className="w-5 h-5 text-cyan-400"/>} label="البريد الصادر وتوقيع المدير" active={currentTab === 'manager_outgoing'} unreadCount={centralMailStats.directorOutPending} totalCount={centralMailStats.directorOut} />}

                    {/* متابعة إنجاز البريد المركزي */}
                    {canView('mail_tracking') && <NavItem theme={theme} href="/departments/department-followup?tab=mail_tracking" icon={<Clock className="w-5 h-5 text-indigo-400"/>} label="متابعة إنجاز البريد" active={currentTab === 'mail_tracking'} />}

                    {/* تقييم مسؤولي الشعب والوكلاء */}
                    {canView('evaluations') && <NavItem theme={theme} href="/departments/department-followup?tab=evaluations" icon={<Award className="w-5 h-5 text-amber-400"/>} label="تقييم مسؤولي الشعب" active={currentTab === 'evaluations'} />}

                    {/* بريد موظفي مدير القسم المحال */}
                    {staffTool('staff_mail') && <NavItem theme={theme} href="/departments/department-followup?tab=staff_mail" icon={<Send className="w-5 h-5 text-teal-400"/>} label="بريد موظفي المدير المحال" active={currentTab === 'staff_mail'} />}

                    {/* تقييم موظفي مدير القسم */}
                    {staffTool('staff_evaluations') && <NavItem theme={theme} href="/departments/department-followup?tab=staff_evaluations" icon={<Award className="w-5 h-5 text-emerald-400"/>} label="تقييم موظفي المدير" active={currentTab === 'staff_evaluations'} />}

                    {/* إجازات وموافقات الدوام (الموقف الصباحي) */}
                    {(isTopLeader || hasStaffToolPerm(effectiveUser, 'director', 'leave_approvals')) && <NavItem theme={theme} href="/departments/department-followup?tab=leaves" icon={<Calendar className="w-5 h-5 text-rose-400"/>} label="إجازات وموافقات الدوام" active={currentTab === 'leaves'} />}

                    {/* احتياجات وتجهيزات مدير القسم */}
                    {canView('stationery') && <NavItem theme={theme} href="/departments/department-followup?tab=stationery" icon={<PenTool className="w-5 h-5 text-purple-400"/>} label="الاحتياجات والتجهيزات" active={currentTab === 'stationery'} />}

                    {/* اقتراحات الموظفين */}
                    <NavItem theme={theme} href="/departments/department-followup?tab=suggestions" icon={<Lightbulb className="w-5 h-5 text-yellow-400"/>} label="اقتراحات الموظفين" active={currentTab === 'suggestions'} />
                    {(isTopLeader || hasStaffToolPerm(effectiveUser, 'director', 'operations_log')) && <NavItem theme={theme} href="/departments/department-followup?tab=operations_log" icon={<Activity className="w-5 h-5 text-cyan-400"/>} label="سجل العمليات والحركات المركزي" active={currentTab === 'operations_log'} />}
                    

                    {/* الموقف الكلي للشعب */}
                    {(currentRole === 'admin' || canView('national_center_reports')) && (
                       <>
                          <NavItem theme={theme} href="/departments/fuel-reports?tab=home" icon={<Globe className="w-5 h-5"/>} label="الموقف الكلي للشعب" active={isFuelReports} />
                          
                          {isFuelReports && (
                            <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                              <NavItem theme={theme} href="/departments/fuel-reports?tab=home" icon={<Home className="w-4 h-4"/>} label="الرئيسية للتقارير" active={isFuelReports && currentTab === 'home'} />
                              <NavItem theme={theme} href="/departments/fuel-reports?tab=ai_insights" icon={<BarChart3 className="w-4 h-4"/>} label="الملخص التحليلي" active={isFuelReports && currentTab === 'ai_insights'} />
                              
                              <div className={`mt-4 mb-2 px-2 text-[11px] font-black text-slate-500 dark:text-slate-400`}>المواقف المفصولة</div>
                              <div className="space-y-3 pb-2">
                                {Object.entries(CATEGORY_TITLES).map(([category, title]) => (
                                  <div key={category} className="space-y-1">
                                    <div className={`px-2 py-1 text-[10px] font-black rounded-lg bg-slate-100 text-cyan-700 dark:bg-slate-800/60 dark:text-cyan-300`}>{title}</div>
                                    {BRANCH_REPORTS.filter((report: any) => report.category === category).map((report: any) => {
                                      const Icon = FUEL_REPORT_ICONS[report.key] || FileText;
                                      return (
                                        <NavItem
                                          key={report.key}
                                          theme={theme}
                                          href={`/departments/fuel-reports?tab=iraq_master&report=${report.key}`}
                                          icon={<Icon className="w-4 h-4"/>}
                                          label={report.title}
                                          active={isFuelReports && currentTab === 'iraq_master' && currentReport === report.key}
                                        />
                                      );
                                    })}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                       </>
                    )}
                 </>
              )}



              {/* القائمة الجانبية لوحدة تقييم الأداء */}
              {isPerformance && (
                 <>
                    <div className={`mb-4 px-2 flex items-center gap-2 border-b pb-2 text-yellow-700 border-slate-200 dark:text-yellow-400 dark:border-slate-800`}><TrendingUp className="w-5 h-5" /><h3 className="font-black text-sm whitespace-nowrap">وحدة الجودة وتقييم الأداء المؤسسي</h3></div>
                    <NavItem theme={theme} href="/departments/performance?tab=home" icon={<Home className="w-5 h-5"/>} label="الرئيسية" active={currentTab === 'home'} />
                    <NavItem theme={theme} href="/departments/performance?tab=morning_status" icon={<Clock className="w-5 h-5 text-amber-400"/>} label="الموقف الصباحي للوحدة" active={currentTab === 'morning_status'} />
                    {canView('performance_org_chart') && <NavItem theme={theme} href="/departments/performance?tab=org_chart" icon={<Network className="w-5 h-5 text-violet-400"/>} label="هيكلية القسم" active={currentTab === 'org_chart'} />}
                    {canView('performance_staff_directory') && <NavItem theme={theme} href="/departments/performance?tab=staff_directory" icon={<Table2 className="w-5 h-5 text-orange-400"/>} label="جدول ملاك ومنتسبي القسم" active={currentTab === 'staff_directory'} />}
                    {canView('performance_division_heads_evaluations') && <NavItem theme={theme} href="/departments/performance?tab=division_heads_evaluations" icon={<Award className="w-5 h-5 text-amber-400"/>} label="تقييم مسؤولي الشعب والوكلاء" active={currentTab === 'division_heads_evaluations'} />}
                    {canView('performance_division_heads_evaluations') && <NavItem theme={theme} href="/departments/performance?tab=staff_evaluation_copies" icon={<Award className="w-5 h-5 text-yellow-400"/>} label="نسخ تقييمات موظفي الشعب" active={currentTab === 'staff_evaluation_copies'} />}
                    {canView('performance_committees') && <NavItem theme={theme} href="/departments/performance?tab=committees" icon={<Users className="w-5 h-5 text-teal-400"/>} label="لجان موظفي القسم" active={currentTab === 'committees'} />}
                    {canView('performance_courses') && <NavItem theme={theme} href="/departments/performance?tab=courses" icon={<GraduationCap className="w-5 h-5 text-indigo-400"/>} label="الدورات" active={currentTab === 'courses'} />}
                    {canView('performance_bonuses') && <NavItem theme={theme} href="/departments/performance?tab=bonuses_title" icon={<TrendingUp className="w-5 h-5 text-pink-400"/>} label="العلاوات وتغيير عنوان" active={currentTab === 'bonuses_title'} />}
                    
                    <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-800">
                       <span className="text-[10px] font-black text-slate-400 px-2 block mb-1">إدارة وأعمال الوحدة</span>
                       {staffToolAny && (
                          <>
                             {staffTool('staff_mail') && <NavItem theme={theme} href="/departments/performance?tab=staff_mail" icon={<Mail className="w-5 h-5 text-amber-400"/>} label="بريد موظفي الوحدة المحال" active={currentTab === 'staff_mail'} />}
                             {staffTool('staff_evaluations') && <NavItem theme={theme} href="/departments/performance?tab=staff_evaluations" icon={<Award className="w-5 h-5 text-yellow-400"/>} label="تقييم موظفي الوحدة" active={currentTab === 'staff_evaluations'} />}
                             {staffTool('staff_activity_log') && <NavItem theme={theme} href="/departments/performance?tab=staff_activity_log" icon={<Activity className="w-5 h-5 text-cyan-400"/>} label="سجل حركات موظفي الوحدة" active={currentTab === 'staff_activity_log'} />}
                          </>
                       )}
                       {(canView('performance_archive') || canView('performance_incoming_mail') || canView('performance_outgoing_mail')) && <NavItem theme={theme} href="/departments/performance?tab=archive" icon={<Archive className="w-5 h-5 text-emerald-400"/>} label="البريد الوارد والصادر" active={currentTab === 'archive'} unreadCount={(deptMailStats['وحدة تقييم الأداء']?.inUnread || 0) + (deptMailStats['وحدة تقييم الأداء']?.outPending || 0)} totalCount={(deptMailStats['وحدة تقييم الأداء']?.inTotal || 0) + (deptMailStats['وحدة تقييم الأداء']?.outTotal || 0)} />}
                       {canView('performance_stationery') && <NavItem theme={theme} href="/departments/performance?tab=stationery" icon={<PenTool className="w-5 h-5 text-purple-400"/>} label="احتياجات الوحدة" active={currentTab === 'stationery'} />}
                    </div>
                 </>
              )}

              {/* القائمة الجانبية لوحدة المكتب (وحدة رأسية) */}
              {isOfficeUnit && (
                 <>
                    <div className={`mb-4 px-2 flex items-center gap-2 border-b pb-2 text-sky-700 border-slate-200 dark:text-sky-400 dark:border-slate-800`}>
                       <Building2 className="w-5 h-5" />
                       <div>
                          <h3 className="font-black text-sm whitespace-nowrap">وحدة المكتب</h3>
                          <p className="text-[10px] font-bold text-slate-400">وحدة رأسية مرتبطة بالقسم مباشرة</p>
                       </div>
                    </div>
                    <NavItem theme={theme} href="/departments/office-unit?tab=home" icon={<Home className="w-5 h-5"/>} label="الرئيسية" active={currentTab === 'home'} />
                    <NavItem theme={theme} href="/departments/office-unit?tab=morning_status" icon={<Clock className="w-5 h-5 text-amber-400"/>} label="الموقف الصباحي للوحدة" active={currentTab === 'morning_status'} />
                    <NavItem theme={theme} href="/departments/office-unit?tab=office_mail" icon={<Mail className="w-5 h-5 text-rose-400"/>} label="إدارة وأعمال الوحدة" active={currentTab === 'office_mail'} />
                    {staffToolAny && (
                       <>
                          {staffTool('staff_mail') && <NavItem theme={theme} href="/departments/office-unit?tab=staff_mail" icon={<Send className="w-5 h-5 text-teal-400"/>} label="بريد موظفي الوحدة المحال" active={currentTab === 'staff_mail'} />}
                          {staffTool('staff_evaluations') && <NavItem theme={theme} href="/departments/office-unit?tab=staff_evaluations" icon={<Award className="w-5 h-5 text-emerald-400"/>} label="تقييم موظفي الوحدة" active={currentTab === 'staff_evaluations'} />}
                          {staffTool('activity_logs') && <NavItem theme={theme} href="/departments/office-unit?tab=activity_logs" icon={<Activity className="w-5 h-5 text-cyan-400"/>} label="سجل حركات موظفي الوحدة" active={currentTab === 'activity_logs'} />}
                       </>
                    )}
                    <NavItem theme={theme} href="/departments/office-unit?tab=archive" icon={<Archive className="w-5 h-5 text-blue-400"/>} label="البريد الوارد والصادر" active={currentTab === 'archive'} unreadCount={(deptMailStats['وحدة شؤون المكتب']?.inUnread || 0) + (deptMailStats['وحدة شؤون المكتب']?.outPending || 0)} totalCount={(deptMailStats['وحدة شؤون المكتب']?.inTotal || 0) + (deptMailStats['وحدة شؤون المكتب']?.outTotal || 0)} />
                    <NavItem theme={theme} href="/departments/office-unit?tab=stationery" icon={<PenTool className="w-5 h-5 text-purple-400"/>} label="احتياجات الوحدة" active={currentTab === 'stationery'} />
                    <NavItem theme={theme} href="/departments/office-unit?tab=suggestions" icon={<Lightbulb className="w-5 h-5 text-yellow-400"/>} label="اقتراحات الموظفين" active={currentTab === 'suggestions'} />
                 </>
              )}

              {/* القائمة الجانبية لشعبة متابعة النقل الأهلي */}
              {isPrivateTransport && (
                 <>
                    <div className={`mb-4 px-2 flex items-center gap-2 border-b pb-2 text-purple-700 border-slate-200 dark:text-purple-400 dark:border-slate-800`}><FileSignature className="w-5 h-5" /><h3 className="font-black text-sm whitespace-nowrap">شعبة متابعة النقل الأهلي</h3></div>
                    <NavItem theme={theme} href="/departments/private-transport?tab=home" icon={<Home className="w-5 h-5"/>} label="الرئيسية للشعبة" active={currentTab === 'home'} />
                    <NavItem theme={theme} href="/departments/private-transport?tab=morning_status" icon={<Clock className="w-5 h-5 text-amber-400"/>} label="الموقف الصباحي للشعبة" active={currentTab === 'morning_status'} />
                    
                    {/* وحدة الاعتمادية */}
                    {(canView('private_transport_reliability') || canView('private_transport_accreditation_stations') || canView('private_transport_drivers')) && (
                       <>
                          <NavItem theme={theme} href="/departments/private-transport?tab=unit_accreditation" icon={<ShieldCheck className="w-5 h-5 text-emerald-400"/>} label="وحدة الاعتمادية" active={['unit_accreditation', 'reliability', 'accreditation_stations', 'drivers'].includes(currentTab)} />
                          {['unit_accreditation', 'reliability', 'accreditation_stations', 'drivers'].includes(currentTab) && (
                             <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                {canView('private_transport_reliability') && <NavItem theme={theme} href="/departments/private-transport?tab=reliability" icon={<ShieldCheck className="w-4 h-4 text-emerald-400"/>} label="موقف اعتماد الحوضيات" active={currentTab === 'reliability'} />}
                                {canView('private_transport_accreditation_stations') && <NavItem theme={theme} href="/departments/private-transport?tab=accreditation_stations" icon={<Building className="w-4 h-4 text-indigo-400"/>} label="اعتماد المحطات الأهلية" active={currentTab === 'accreditation_stations'} />}
                                {canView('private_transport_drivers') && <NavItem theme={theme} href="/departments/private-transport?tab=drivers" icon={<Users className="w-4 h-4 text-cyan-400"/>} label="موقف السواق الأهليين" active={currentTab === 'drivers'} />}
                             </div>
                          )}
                       </>
                    )}

                    {/* وحدة المنع */}
                    {canView('private_transport_ban_lift') && (
                       <>
                          <NavItem theme={theme} href="/departments/private-transport?tab=unit_bans" icon={<Ban className="w-5 h-5 text-rose-400"/>} label="وحدة المنع" active={['unit_bans', 'ban_lift'].includes(currentTab)} />
                          {['unit_bans', 'ban_lift'].includes(currentTab) && (
                             <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                <NavItem theme={theme} href="/departments/private-transport?tab=ban_lift" icon={<Ban className="w-4 h-4 text-rose-400"/>} label="المنع ورفع المنع" active={currentTab === 'ban_lift'} />
                             </div>
                          )}
                       </>
                    )}

                    {/* وحدة الإدارة */}
                    {(canView('private_transport_incoming_mail') || canView('private_transport_outgoing_mail') || canView('private_transport_archive')) && (
                       <>
                          <NavItem theme={theme} href="/departments/private-transport?tab=unit_admin" icon={<Briefcase className="w-5 h-5 text-blue-400"/>} label="وحدة الإدارة" active={['unit_admin', 'incoming_mail', 'outgoing_mail', 'archive'].includes(currentTab)} />
                          {['unit_admin', 'incoming_mail', 'outgoing_mail', 'archive'].includes(currentTab) && (
                             <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                {canView('private_transport_incoming_mail') && <NavItem theme={theme} href="/departments/private-transport?tab=incoming_mail" icon={<Mail className="w-4 h-4 text-rose-400"/>} label="البريد الوارد" active={currentTab === 'incoming_mail'} unreadCount={deptMailStats['شعبة متابعة النقل الأهلي']?.inUnread || 0} totalCount={deptMailStats['شعبة متابعة النقل الأهلي']?.inTotal || 0} />}
                                {canView('private_transport_outgoing_mail') && <NavItem theme={theme} href="/departments/private-transport?tab=outgoing_mail" icon={<Send className="w-4 h-4 text-sky-400"/>} label="البريد الصادر" active={currentTab === 'outgoing_mail'} unreadCount={deptMailStats['شعبة متابعة النقل الأهلي']?.outPending || 0} totalCount={deptMailStats['شعبة متابعة النقل الأهلي']?.outTotal || 0} />}
                                {canView('private_transport_archive') && <NavItem theme={theme} href="/departments/private-transport?tab=archive" icon={<Archive className="w-4 h-4 text-emerald-400"/>} label="أرشيف ومراسلات الشعبة" active={currentTab === 'archive'} totalCount={(deptMailStats['شعبة متابعة النقل الأهلي']?.inTotal || 0) + (deptMailStats['شعبة متابعة النقل الأهلي']?.outTotal || 0)} />}
                             </div>
                          )}
                       </>
                    )}

                    {/* وحدة متابعة مواقع التحميل والتفريغ */}
                    {canView('private_transport_tanker_reports') && (
                       <>
                          <NavItem theme={theme} href="/departments/private-transport?tab=unit_loading_sites" icon={<Truck className="w-5 h-5 text-amber-400"/>} label="وحدة متابعة مواقع التحميل والتفريغ" active={['unit_loading_sites', 'tanker_reports'].includes(currentTab)} />
                          {['unit_loading_sites', 'tanker_reports'].includes(currentTab) && (
                             <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                <NavItem theme={theme} href="/departments/private-transport?tab=tanker_reports" icon={<AlertTriangle className="w-4 h-4 text-amber-400"/>} label="الحوادث والمعوقات" active={currentTab === 'tanker_reports'} />
                             </div>
                          )}
                       </>
                    )}

                    {/* إدارة وأعمال الشعبة */}
                    <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-800">
                       <span className="text-[10px] font-black text-slate-400 px-2 block mb-1">إدارة وأعمال الشعبة</span>
                       {staffToolAny && (
                          <>
                             {staffTool('staff_mail') && <NavItem theme={theme} href="/departments/private-transport?tab=staff_mail" icon={<Mail className="w-5 h-5 text-amber-400"/>} label="بريد موظفي الشعبة المحال" active={currentTab === 'staff_mail'} />}
                             {staffTool('staff_evaluations') && <NavItem theme={theme} href="/departments/private-transport?tab=staff_evaluations" icon={<Award className="w-5 h-5 text-yellow-400"/>} label="تقييم موظفي الشعبة" active={currentTab === 'staff_evaluations'} />}
                              {staffTool('staff_activity_log') && <NavItem theme={theme} href="/departments/private-transport?tab=staff_activity_log" icon={<Activity className="w-5 h-5 text-cyan-400"/>} label="سجل حركات موظفي الشعبة" active={currentTab === 'staff_activity_log'} />}
                             {staffTool('suggestions') && <NavItem theme={theme} href="/departments/private-transport?tab=suggestions" icon={<Lightbulb className="w-5 h-5 text-yellow-400"/>} label="اقتراحات موظفي الشعبة" active={currentTab === 'suggestions'} />}
                          </>
                       )}
                       {canView('private_transport_stationery') && <NavItem theme={theme} href="/departments/private-transport?tab=stationery" icon={<PenTool className="w-5 h-5 text-purple-400"/>} label="احتياجات الشعبة" active={currentTab === 'stationery'} />}
                    </div>
                 </>
              )}

              {/* لوحة المخاطبات الرسمية */}
              {isReports && (
                 <>
                     <div className={`mb-4 px-2 flex items-center gap-2 border-b pb-2 text-indigo-700 border-slate-200 dark:text-indigo-400 dark:border-slate-800`}><FileText className="w-5 h-5" /><h3 className="font-black text-sm whitespace-nowrap">المخاطبات الرسمية</h3></div>
                     <NavItem theme={theme} href="/departments/reports" icon={<FileText className="w-5 h-5"/>} label="لوحة المخاطبات التفاعلية" active={true} />
                 </>
              )}

              {/* شعبة الإدارة والحاسبة */}
              {isAdmin && (
                 <>
                     <div className={`mb-4 px-2 flex items-center gap-2 border-b pb-2 text-slate-600 border-slate-200 dark:text-slate-400 dark:border-slate-800`}><Cpu className="w-5 h-5" /><h3 className="font-black text-sm whitespace-nowrap">شعبة الإدارة والحاسبة</h3></div>
                     <NavItem theme={theme} href="/departments/admin?tab=home" icon={<Home className="w-5 h-5"/>} label="الرئيسية" active={currentTab === 'home'} />
                     <NavItem theme={theme} href="/departments/admin?tab=morning_status" icon={<Clock className="w-5 h-5 text-amber-400"/>} label="الموقف الصباحي للشعبة" active={currentTab === 'morning_status'} />
                     
                     {/* وحدة البصمة */}
                     {(canView('u_fingerprint') || canView('fp_attendance') || canView('fp_missions') || canView('fp_leaves') || canView('fp_time_offs') || canView('fp_overtime') || canView('fp_work_duties') || canView('fp_absences') || canView('fp_sick_leaves') || canView('fp_staff_table')) && (
                        <>
                           <NavItem theme={theme} href="/departments/admin?tab=fingerprint" icon={<Fingerprint className="w-5 h-5 text-violet-400"/>} label="وحدة البصمة" active={['fingerprint', 'attendance', 'missions', 'leaves', 'time_offs', 'overtime', 'work_duties', 'absences', 'sick_leaves', 'staff_table'].includes(currentTab)} />
                           {['fingerprint', 'attendance', 'missions', 'leaves', 'time_offs', 'overtime', 'work_duties', 'absences', 'sick_leaves', 'staff_table'].includes(currentTab) && (
                               <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                   <NavItem theme={theme} href="/departments/admin?tab=morning_status&mode=central" icon={<Sun className="w-4 h-4 text-amber-400"/>} label="الموقف الصباحي لكافة الشعب" active={currentTab === 'morning_status'} />
                                   {canView('fp_attendance') && <NavItem theme={theme} href="/departments/admin?tab=attendance" icon={<CheckCircle className="w-4 h-4"/>} label="حضور الموظفين" active={currentTab === 'attendance'} />}
                                   {canView('fp_missions') && <NavItem theme={theme} href="/departments/admin?tab=missions" icon={<Plane className="w-4 h-4"/>} label="الايفادات" active={currentTab === 'missions'} />}
                                   {canView('fp_leaves') && <NavItem theme={theme} href="/departments/admin?tab=leaves" icon={<Calendar className="w-4 h-4"/>} label="الاجازات" active={currentTab === 'leaves'} />}
                                   {canView('fp_time_offs') && <NavItem theme={theme} href="/departments/admin?tab=time_offs" icon={<Clock className="w-4 h-4"/>} label="الزمنيات" active={currentTab === 'time_offs'} />}
                                   {canView('fp_overtime') && <NavItem theme={theme} href="/departments/admin?tab=overtime" icon={<Clock className="w-4 h-4"/>} label="الساعات الاضافية" active={currentTab === 'overtime'} />}
                                   {canView('fp_work_duties') && <NavItem theme={theme} href="/departments/admin?tab=work_duties" icon={<Briefcase className="w-4 h-4"/>} label="واجبات العمل" active={currentTab === 'work_duties'} />}
                                   {canView('fp_absences') && <NavItem theme={theme} href="/departments/admin?tab=absences" icon={<X className="w-4 h-4"/>} label="الغيابات" active={currentTab === 'absences'} />}
                                   {canView('fp_sick_leaves') && <NavItem theme={theme} href="/departments/admin?tab=sick_leaves" icon={<Plus className="w-4 h-4"/>} label="المرضيات" active={currentTab === 'sick_leaves'} />}
                                   {canView('fp_staff_table') && <NavItem theme={theme} href="/departments/admin?tab=staff_table" icon={<Table2 className="w-4 h-4"/>} label="ملاك ومنتسبي القسم" active={currentTab === 'staff_table'} />}
                               </div>
                           )}
                        </>
                     )}
                     {(canView('u_incoming') || canView('admin_incoming_mail')) && (
                        <NavItem theme={theme} href="/departments/admin?tab=incoming_mail" icon={<Mail className="w-5 h-5 text-rose-400"/>} label="وحدة الوارد" active={currentTab === 'incoming_mail'} unreadCount={centralMailStats.directorInPending} totalCount={centralMailStats.incoming} />
                     )}
                     {(canView('u_outgoing') || canView('admin_outgoing_mail')) && (
                        <NavItem theme={theme} href="/departments/admin?tab=outgoing_mail" icon={<Send className="w-5 h-5 text-cyan-400"/>} label="وحدة الصادر" active={currentTab === 'outgoing_mail'} unreadCount={centralMailStats.outgoingReady} totalCount={centralMailStats.outgoing} />
                     )}
                     {(canView('u_archive') || canView('admin_archive')) && (
                        <NavItem theme={theme} href="/departments/admin?tab=archive_unit" icon={<Archive className="w-5 h-5 text-emerald-400"/>} label="وحدة الأرشفة" active={currentTab === 'archive_unit'} totalCount={centralMailStats.archived} />
                     )}
                     {canView('u_papers') && (
                        <NavItem theme={theme} href="/departments/admin?tab=papers_unit" icon={<Radio className="w-5 h-5 text-amber-500"/>} label="وحدة الإبراق" active={currentTab === 'papers_unit'} />
                     )}

                     {/* إدارة وأعمال الشعبة والخدمات المركزية */}
                     <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-800">
                        <span className="text-[10px] font-black text-slate-400 px-2 block mb-1">إدارة وأعمال الشعبة والخدمات المركزية</span>
                        {staffTool('staff_mail') && (
                           <NavItem theme={theme} href="/departments/admin?tab=staff_mail" icon={<Mail className="w-5 h-5 text-amber-400"/>} label="بريد موظفي الشعبة المحال" active={currentTab === 'staff_mail'} />
                        )}
                        {staffTool('staff_evaluations') && (
                           <NavItem theme={theme} href="/departments/admin?tab=staff_evaluations" icon={<Award className="w-5 h-5 text-yellow-400"/>} label="تقييم موظفي الشعبة" active={currentTab === 'staff_evaluations'} />
                        )}
                        {staffTool('staff_activity_log') && (
                           <NavItem theme={theme} href="/departments/admin?tab=staff_activity_log" icon={<Activity className="w-5 h-5 text-cyan-400"/>} label="سجل حركات موظفي الشعبة" active={currentTab === 'staff_activity_log'} />
                        )}
                        <NavItem theme={theme} href="/departments/admin?tab=admin_forwarded_mail" icon={<Send className="w-5 h-5 text-teal-400"/>} label="البريد المحول للإدارة" active={currentTab === 'admin_forwarded_mail'} />
                        {canView('admin_instructions') && <NavItem theme={theme} href="/departments/admin?tab=instructions_circulars" icon={<BookOpen className="w-5 h-5 text-blue-400"/>} label="التعليمات والتعاميم المركزية" active={currentTab === 'instructions_circulars'} />}
                        {canView('admin_forms') && <NavItem theme={theme} href="/departments/admin?tab=forms" icon={<ClipboardList className="w-5 h-5 text-emerald-400"/>} label="ملء المعلومات والاستمارات" active={currentTab === 'forms'} />}
                        {canView('admin_stationery') && (
                           <NavItem theme={theme} href="/departments/admin?tab=stationery" icon={<PenTool className="w-5 h-5 text-purple-400"/>} label="احتياجات القسم" active={currentTab === 'stationery'} />
                        )}
                        <NavItem theme={theme} href="/departments/admin?tab=suggestions" icon={<Lightbulb className="w-5 h-5 text-yellow-400"/>} label="اقتراحات الموظفين" active={currentTab === 'suggestions'} />
                     </div>
                 </>
              )}

              {/* شعبة متابعة الحوضيات */}
              {isTankers && (
                 <>
                     <div className={`mb-4 px-2 flex items-center gap-2 border-b pb-2 text-rose-700 border-slate-200 dark:text-rose-400 dark:border-slate-800`}><Truck className="w-5 h-5" /><h3 className="font-black text-sm whitespace-nowrap">شعبة متابعة الحوضيات</h3></div>
                     <NavItem theme={theme} href="/departments/tankers?tab=home" icon={<Home className="w-5 h-5"/>} label="الرئيسية للشعبة" active={currentTab === 'home'} />
                     <NavItem theme={theme} href="/departments/tankers?tab=morning_status" icon={<Clock className="w-5 h-5 text-amber-400"/>} label="الموقف الصباحي للشعبة" active={currentTab === 'morning_status'} />
                     
                     {/* وحدات الشعبة */}
                     {canView('u_tankers_baghdad') && <NavItem theme={theme} href="/departments/tankers?tab=baghdad" icon={<Truck className="w-5 h-5 text-slate-400"/>} label="وحدة متابعة الحوضيات / بغداد" active={currentTab === 'baghdad'} />}
                     {canView('u_tankers_middle') && <NavItem theme={theme} href="/departments/tankers?tab=middle" icon={<Truck className="w-5 h-5 text-slate-400"/>} label="وحدة متابعة الحوضيات / الفرات الأوسط" active={currentTab === 'middle'} />}
                     {canView('u_tankers_south') && <NavItem theme={theme} href="/departments/tankers?tab=south" icon={<Truck className="w-5 h-5 text-slate-400"/>} label="وحدة متابعة الحوضيات / الجنوبية" active={currentTab === 'south'} />}
                     {canView('u_tankers_west') && <NavItem theme={theme} href="/departments/tankers?tab=west" icon={<Truck className="w-5 h-5 text-slate-400"/>} label="وحدة متابعة الحوضيات / الغربية" active={currentTab === 'west'} />}
                     {canView('u_tankers_archive') && <NavItem theme={theme} href="/departments/tankers?tab=archive" icon={<Archive className="w-5 h-5 text-rose-500"/>} label="وحدة إدارة الأرشفة" active={['archive', 'incoming_mail', 'outgoing_mail'].includes(currentTab)} unreadCount={(deptMailStats['شعبة متابعة الحوضيات']?.inUnread || 0) + (deptMailStats['شعبة متابعة الحوضيات']?.outPending || 0)} totalCount={(deptMailStats['شعبة متابعة الحوضيات']?.inTotal || 0) + (deptMailStats['شعبة متابعة الحوضيات']?.outTotal || 0)} />}
                     
                     {/* نظام الحوضيات والتصحيحات */}
                     {(canView('tankers_chat') || canView('tankers_corrections') || canView('tankers_system')) && (
                        <>
                           <NavItem theme={theme} href="/departments/tankers?tab=tankers_system_folder" icon={<Truck className="w-5 h-5 text-rose-400"/>} label="نظام متابعة الحوضيات" active={['tankers_system_folder', 'chat', 'corrections'].includes(currentTab)} />
                           {['tankers_system_folder', 'chat', 'corrections'].includes(currentTab) && (
                              <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                 {canView('tankers_chat') && <NavItem theme={theme} href="/departments/tankers?tab=chat" icon={<MessageSquare className="w-4 h-4 text-fuchsia-400"/>} label="مجموعة المشرفين" active={currentTab === 'chat'} />}
                                 {canView('tankers_corrections') && <NavItem theme={theme} href="/departments/tankers?tab=corrections" icon={<AlertTriangle className="w-4 h-4 text-amber-400"/>} label="طلبات التصحيح" active={currentTab === 'corrections'} />}
                              </div>
                           )}
                        </>
                     )}

                     {/* البريد والخدمات */}
                     <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-800">
                        <span className="text-[10px] font-black text-slate-400 px-2 block mb-1">إدارة وأعمال الشعبة</span>
                        {staffToolAny && (
                           <>
                              {staffTool('staff_mail') && <NavItem theme={theme} href="/departments/tankers?tab=staff_mail" icon={<Mail className="w-5 h-5 text-amber-400"/>} label="بريد موظفي الشعبة المحال" active={currentTab === 'staff_mail'} />}
                              {staffTool('staff_evaluations') && <NavItem theme={theme} href="/departments/tankers?tab=staff_evaluations" icon={<Award className="w-5 h-5 text-yellow-400"/>} label="تقييم موظفي الشعبة" active={currentTab === 'staff_evaluations'} />}
                               {staffTool('staff_activity_log') && <NavItem theme={theme} href="/departments/tankers?tab=staff_activity_log" icon={<Activity className="w-5 h-5 text-cyan-400"/>} label="سجل حركات موظفي الشعبة" active={currentTab === 'staff_activity_log'} />}
                              {staffTool('suggestions') && <NavItem theme={theme} href="/departments/tankers?tab=suggestions" icon={<Lightbulb className="w-5 h-5 text-yellow-400"/>} label="اقتراحات موظفي الشعبة" active={currentTab === 'suggestions'} />}
                           </>
                        )}
                        {canView('tankers_stationery') && <NavItem theme={theme} href="/departments/tankers?tab=stationery" icon={<PenTool className="w-5 h-5 text-purple-400"/>} label="احتياجات الشعبة" active={currentTab === 'stationery'} />}
                     </div>
                 </>
              )}

              {/* إدارة المستخدمين */}
              {isUsers && (
                 <>
                    <div className={`mb-4 px-2 flex items-center gap-2 border-b pb-2 text-indigo-700 border-slate-200 dark:text-indigo-400 dark:border-slate-800`}><ShieldCheck className="w-5 h-5" /><h3 className="font-black text-sm whitespace-nowrap">إدارة النظام</h3></div>
                    <NavItem theme={theme} href="/users" icon={<Users className="w-5 h-5"/>} label="المستخدمين والصلاحيات" active={pathname === '/users'} />
                 </>
              )}

              {/* محادثة الدعم الفني */}
              <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-800">
                 <span className="text-[10px] font-black text-slate-400 px-2 block mb-1">الدعم الفني</span>
                 <NavItem 
                   theme={theme} 
                   href="/dev-chat" 
                   icon={<MessageSquareCode className="w-5 h-5 text-indigo-400"/>} 
                   label={isProgrammer ? "محادثات الموظفين (حيدر رحمن)" : "محادثة الدعم"} 
                   active={pathname === '/dev-chat'} 
                 />
              </div>
                 </>
              )}
           </nav>
        </aside>
      )}

      <div className="flex-1 min-w-0 flex flex-col h-screen h-[100dvh] overflow-hidden w-full relative z-10 lg:z-30 print:h-auto print:overflow-visible">
        <header className="sticky top-0 z-40 pt-[env(safe-area-inset-top,0px)] pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))] min-h-[calc(3.25rem+env(safe-area-inset-top,0px))] sm:min-h-[4rem] flex-shrink-0 flex items-center justify-between sm:px-4 lg:px-6 shadow-sm w-full print:hidden transition-colors duration-150 bg-white/95 border-b border-slate-200/90 dark:bg-[#07110c]/95 dark:border-slate-800/90">
           {/* الجهة اليمنى: أزرار التحكم والملف الشخصي والوظائف السريعة */}
           <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
              {/* زر الرجوع للخلف عند التواجد خارج الصفحة الرئيسية */}
              {!isHomePage && ( 
                 <button
                    type="button"
                    onClick={handleSmartBack}
                    className={`p-1.5 sm:p-2 rounded-xl transition-transform duration-200 flex items-center justify-center border bg-white border-slate-200 text-slate-600 hover:text-cyan-600 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300 dark:hover:text-cyan-400 shadow-sm active:scale-95`}
                    title="الرجوع للصفحة السابقة"
                 >
                    <ArrowRight className="h-4 w-4 sm:h-5 sm:w-5" />
                 </button>
              )}

              {/* زر القائمة الجانبية للشاشات الكبيرة والمتوسطة والمحمولة عند التدوير الأفقي */}
              {(!isHomePage || (!isLargeScreen && isLandscape)) && (
                 <div className="relative flex items-center">
                    <button 
                       onClick={() => {
                          if (isLargeScreen) {
                             sidebarUserToggledRef.current = true;
                             sidebarAutoCollapsedRef.current = false;
                             setIsSidebarOpen(!isSidebarOpen);
                             if (showWideSidebarHint) {
                                setShowWideSidebarHint(false);
                                setSidebarHintDismissed(true);
                                try { sessionStorage.setItem('opdc_sidebar_hint_dismissed', '1'); } catch {}
                             }
                          } else {
                             setIsMobileMenuOpen(!isMobileMenuOpen);
                          }
                       }} 
                       className={`relative flex p-1.5 sm:p-2 rounded-xl transition-all duration-200 items-center justify-center border bg-white border-slate-200 text-slate-600 hover:text-cyan-600 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300 dark:hover:text-cyan-400 shadow-sm active:scale-95 ${
                          isLargeScreen && !isHomePage && isSidebarOpen && showWideSidebarHint && !sidebarHintDismissed
                             ? 'ring-2 ring-amber-400/80 border-amber-400 dark:border-amber-400'
                             : ''
                       }`} 
                       title="تبديل القائمة الجانبية"
                    >
                       <Menu className="h-4 w-4 sm:h-5 sm:w-5" />
                       {isLargeScreen && !isHomePage && isSidebarOpen && showWideSidebarHint && !sidebarHintDismissed && (
                          <span className="hidden lg:flex absolute -top-1 -right-1 h-3 w-3">
                             <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                             <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500 border border-white dark:border-slate-900" />
                          </span>
                       )}
                    </button>

                    {/* إشعار تعريفي عائم بمؤقت يظهر أسفل زر القائمة الجانبية مباشرة دون أخذ مساحة من الشريط العلوي */}
                    {isLargeScreen && !isHomePage && isSidebarOpen && showWideSidebarHint && !sidebarHintDismissed && (
                       <div
                          role="status"
                          className="hidden lg:block absolute top-full right-0 mt-2.5 z-[120] w-72 rounded-2xl bg-slate-900/95 dark:bg-slate-950/95 text-white border border-amber-400/60 shadow-2xl shadow-black/40 backdrop-blur-md overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200"
                       >
                          {/* سهم يشير إلى زر القائمة الجانبية */}
                          <div className="absolute -top-1.5 right-3.5 w-3 h-3 rotate-45 bg-slate-900 dark:bg-slate-950 border-t border-r border-amber-400/60" />
                          <div className="p-3 space-y-2">
                             <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                   <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
                                   <span className="text-xs font-black text-amber-300">تلميح سريع</span>
                                   <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-200">
                                      {sidebarHintSeconds}ث
                                   </span>
                                </div>
                                <button
                                   type="button"
                                   onClick={() => {
                                      setSidebarHintDismissed(true);
                                      setShowWideSidebarHint(false);
                                      try { sessionStorage.setItem('opdc_sidebar_hint_dismissed', '1'); } catch {}
                                   }}
                                   className="p-0.5 rounded-md hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
                                   title="إغلاق التلميح"
                                   aria-label="إغلاق التلميح"
                                >
                                   <X className="w-3.5 h-3.5" />
                                </button>
                             </div>
                             <p className="text-[11px] font-bold text-slate-200 leading-relaxed">
                                اضغط على زر القائمة الجانبية أعلاه لإخفائها مؤقتاً والاستفادة من مساحة عرض أكبر للجدول.
                             </p>
                             <div className="flex items-center justify-end">
                                <button
                                   type="button"
                                   onClick={() => {
                                      sidebarUserToggledRef.current = true;
                                      setIsSidebarOpen(false);
                                      setShowWideSidebarHint(false);
                                      setSidebarHintDismissed(true);
                                      try { sessionStorage.setItem('opdc_sidebar_hint_dismissed', '1'); } catch {}
                                   }}
                                   className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black transition-colors"
                                >
                                   إخفاء القائمة الآن
                                </button>
                             </div>
                          </div>
                          {/* شريط المؤقت المتناقص */}
                          <div className="h-1 w-full bg-slate-800">
                             <div
                                className="h-full bg-amber-400 transition-all duration-1000 ease-linear"
                                style={{ width: `${Math.max(0, (sidebarHintSeconds / 7) * 100)}%` }}
                             />
                          </div>
                       </div>
                    )}
                 </div>
              )}

              {/* بادج ملفي الشخصي الظاهر دائماً في الموبايل والحاسوب */}
              {isExternalUser ? (
                 <div className="flex items-center gap-1.5 p-1 px-2 sm:px-2.5 rounded-full border shadow-sm bg-indigo-50/80 border-indigo-300 dark:bg-indigo-950/40 dark:border-indigo-800">
                    <Building className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <div className="flex flex-col leading-tight min-w-0">
                       <p className="text-[10px] sm:text-[11px] font-black text-indigo-950 dark:text-white truncate max-w-[90px] sm:max-w-[170px]" title={displayFullName}>{displayFullName}</p>
                       {userExternalEntity && (
                          <p className="text-[8px] sm:text-[9px] font-bold text-indigo-600 dark:text-indigo-300 truncate max-w-[90px] sm:max-w-[170px]" title={userExternalEntity}>{userExternalEntity}</p>
                       )}
                    </div>
                 </div>
              ) : (
                 <div className="flex items-center gap-1.5">
                    <Link 
                       href="/employee-profile" 
                       prefetch={true}
                       title="الانتقال إلى ملفي الشخصي"
                       className={`flex items-center gap-1.5 p-1 pl-2 pr-1 rounded-full border shadow-sm transition-transform duration-200 group cursor-pointer hover:scale-102 ${
                          pathname === '/employee-profile'
                             ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white border-transparent ring-2 ring-cyan-400/50'
                             : 'bg-white border-cyan-400/60 hover:border-cyan-500 hover:bg-cyan-50/60 dark:bg-[#0a1c13]/80 dark:border-cyan-500/40 dark:hover:border-cyan-400 dark:hover:bg-slate-800/80'
                       }`}
                    >
                       <div className={`h-6 w-6 sm:h-7 sm:w-7 rounded-full border-2 shadow-sm flex items-center justify-center overflow-hidden flex-shrink-0 transition-transform group-hover:scale-105 ${
                          pathname === '/employee-profile' ? 'border-white bg-white/20' : 'border-cyan-600 bg-white dark:border-cyan-500 dark:bg-slate-800'
                       }`}>
                          {displayPhoto ? <img src={displayPhoto} className="w-full h-full object-cover" alt="Profile" /> : <UserCircle className={`w-full h-full ${pathname === '/employee-profile' ? 'text-white' : 'text-cyan-600 dark:text-cyan-500'}`} />}
                       </div>
                       <div className="text-right">
                           <div className="hidden sm:flex items-center gap-1">
                              <span className={`text-[9px] font-black px-1.5 py-0.2 rounded-full ${
                                 pathname === '/employee-profile' ? 'bg-white/25 text-white' : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                              }`}>ملفي الشخصي</span>
                           </div>
                           <p className={`text-[10px] sm:text-[11px] font-black truncate max-w-[55px] xs:max-w-[85px] sm:max-w-[100px] ${
                              pathname === '/employee-profile' ? 'text-white' : 'text-slate-800 dark:text-slate-200'
                           }`}>{displayFullName}</p>
                       </div>
                    </Link>
                 </div>
              )}

              {/* زر تحديث الصفحة - ظاهر دائماً على الآيفون والكمبيوتر */}
              <button onClick={() => window.location.reload()} aria-label="تحديث الصفحة" className="hidden sm:flex p-1.5 sm:p-2 rounded-full transition-transform duration-200 items-center justify-center border shadow-sm bg-white border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-emerald-500 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-emerald-400 active:scale-95" title="تحديث النظام">
                 <RefreshCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>

              {/* زر تثبيت التطبيق */}
              {!isAppInstalled && (
                <button 
                   onClick={() => {
                     if (typeof window !== 'undefined') {
                       window.dispatchEvent(new CustomEvent('open-pwa-install'));
                     }
                   }} 
                   className="hidden lg:flex p-1.5 sm:px-3 sm:py-1.5 rounded-xl sm:rounded-full transition-transform duration-200 items-center gap-1.5 border shadow-sm bg-gradient-to-r from-emerald-500/15 to-teal-500/15 border-emerald-500/30 text-emerald-700 hover:bg-emerald-500/25 hover:scale-105 active:scale-95 dark:bg-emerald-500/15 dark:border-emerald-500/40 dark:text-emerald-300" 
                   title="تثبيت التطبيق على جهازك (ويندوز، ماك، آيفون، أندرويد، شاشات ذكية)"
                >
                   <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                   <span className="hidden xl:inline text-xs font-black">تثبيت التطبيق</span>
                </button>
              )}

              {/* زر محادثة حيدر رحمن والمساعد الذكي - ظاهر دائماً على الآيفون والكمبيوتر */}
              <button
                 type="button"
                 onClick={openStaffChat}
                 aria-label={`دردشة القسم${staffChatUnread ? ` (${staffChatUnread} غير مقروءة)` : ''}`}
                 title="دردشة القسم: مراسلة الزملاء والمجموعات"
                 className="hidden sm:flex relative p-1.5 sm:px-3 sm:py-1.5 rounded-full items-center gap-1.5 border shadow-sm bg-[#008069]/10 border-[#008069]/40 text-[#006e5a] dark:text-[#25d366] hover:bg-[#008069]/20 active:scale-95"
              >
                 <MessagesSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden />
                 <span className="hidden lg:inline text-xs font-black">دردشة القسم</span>
                 {staffChatUnread > 0 && <span className="absolute -top-1 -left-1 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-[#25d366] text-white text-[10px] font-black flex items-center justify-center">{staffChatUnread}</span>}
              </button>
              <button 
                 onClick={() => { setIsChatOpen(true); setSupportTheatricalAlert(null); }} 
                 onMouseEnter={() => { loadDeveloperSupportChat().catch(() => {}); }}
                 onTouchStart={() => { loadDeveloperSupportChat().catch(() => {}); }}
                 aria-label={isProgrammer ? "محادثات الموظفين" : "محادثة الدعم"}
                 className={`relative flex p-2 sm:px-3 sm:py-1.5 rounded-full transition-transform duration-200 items-center gap-1.5 border shadow-sm ${
                   supportUnreadCount > 0
                     ? 'bg-gradient-to-r from-rose-600/35 via-red-600/35 to-rose-700/35 border-rose-400 text-rose-700 dark:text-rose-200 ring-2 ring-rose-500/50'
                     : 'bg-gradient-to-r from-rose-600/20 via-red-600/20 to-rose-700/20 border-rose-500/60 text-rose-700 dark:text-rose-300 hover:bg-rose-600/30'
                 } hover:scale-105 active:scale-95`} 
                 title={isProgrammer ? "محادثات الموظفين • الرد الفوري على الاستفسارات" : "محادثة الدعم الفني • المبرمج حيدر رحمن"}
              >
                 <MessageSquareCode className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                 <span className="hidden lg:inline text-xs font-black">
                    {isProgrammer ? "محادثات الموظفين" : "محادثة الدعم"}
                 </span>
                 {supportUnreadCount > 0 && (
                   <span className="absolute -top-1 -left-1 min-w-[1.15rem] h-[1.15rem] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center animate-bounce shadow-md border border-white/40">
                     {supportUnreadCount}
                   </span>
                 )}
              </button>



              {/* النسخة الاحتياطية الأسبوعية للشعبة - حسب صلاحية weekly_backup */}
              {!isExternalUser && (isProgrammer || effectiveUser?.role === 'admin' || (effectiveUser?.permissions?.weekly_backup && effectiveUser?.permissions?.weekly_backup !== 'none')) && (
                <button
                  type="button"
                  onClick={openWeeklyBackup}
                  aria-label="النسخة الاحتياطية الأسبوعية للشعبة"
                  className="hidden sm:flex relative p-2 rounded-full transition-transform duration-200 items-center justify-center border shadow-sm bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:border-emerald-700/70 dark:text-emerald-300 dark:hover:bg-emerald-900/60 active:scale-95"
                  title="النسخة الاحتياطية الأسبوعية للشعبة (كل خميس 11:00 صباحاً)"
                >
                  <HardDriveDownload className="w-4 h-4" />
                </button>
              )}

              {/* الإشعارات - ظاهر دائماً على الآيفون والكمبيوتر */}
              <button onClick={() => setShowNotifications(true)} aria-label={`الإشعارات${unreadNotifs.length ? ` (${unreadNotifs.length} غير مقروء)` : ''}`} className="flex relative p-2 rounded-full transition-transform duration-200 items-center justify-center border shadow-sm bg-white border-slate-200 text-cyan-600 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-cyan-400 dark:hover:bg-slate-700 active:scale-95" title="الإشعارات">
                 <Bell className="w-5 h-5 sm:w-4 sm:h-4" />
                 {unreadNotifs.length > 0 && <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[10px] font-black w-4 h-4 sm:w-4 sm:h-4 flex items-center justify-center rounded-full animate-bounce">{unreadNotifs.length}</span>}
              </button>
           </div>
           
           {/* الوسط: شعار النظام والشركة ظاهر بوضوح تام */}
           <div className="flex flex-col items-center justify-center gap-0.5 mx-1 sm:mx-2 flex-shrink-0">
              <img src="/logo.svg" alt="شعار شركة توزيع المنتجات النفطية" className="h-7 w-7 sm:h-8 sm:w-8 lg:h-10 lg:w-10 object-contain" />
              <span className={`hidden md:block text-[10px] lg:text-[11px] font-black tracking-wide text-slate-900 dark:text-white truncate`}>
                 وزارة النفط - شركة توزيع المنتجات النفطية
              </span>
              <HeaderClockVersion />
           </div>
           
           {/* الهاتف: قائمة «المزيد» تجمع الأزرار الثانوية حتى لا يزدحم الشريط العلوي */}
           <div className="sm:hidden relative flex-shrink-0">
              <button
                 type="button"
                 onClick={() => setMobileMoreOpen((v) => !v)}
                 aria-expanded={mobileMoreOpen}
                 aria-label="المزيد: حجم الخط، الوضع الليلي، المحادثة، الاقتراحات، الخروج"
                 className="h-10 w-10 rounded-full flex items-center justify-center border shadow-sm bg-white border-slate-200 text-slate-800 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100 active:scale-95"
              >
                 <MoreVertical className="w-5 h-5" aria-hidden />
              </button>
              {mobileMoreOpen && (
                 <>
                   <div className="fixed inset-0 z-[60]" onClick={() => setMobileMoreOpen(false)} aria-hidden />
                   <div role="menu" className="absolute left-0 mt-2 z-[61] w-72 max-w-[calc(100vw-1rem)] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-3 space-y-2" dir="rtl">
                      <div className="flex items-center gap-2 flex-wrap">
                         <DisplaySettings />
                         <SuggestionsBox user={{ ...(effectiveUser || {}), uid: user?.uid }} isProgrammer={isProgrammer} compact={false} />
                      </div>
                      <button type="button" role="menuitem" onClick={() => { toggleTheme(); setMobileMoreOpen(false); }}
                         className="w-full h-12 px-4 rounded-xl border-2 border-slate-200 dark:border-slate-700 flex items-center gap-3 text-base font-bold text-slate-900 dark:text-white">
                         {theme === 'dark' ? <Sun className="w-5 h-5 text-gold-500" aria-hidden /> : <Moon className="w-5 h-5 text-petrol-700" aria-hidden />}
                         {theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
                      </button>
                      <button type="button" role="menuitem" onClick={() => { openStaffChat(); setMobileMoreOpen(false); }}
                         className="w-full h-12 px-4 rounded-xl border-2 border-slate-200 dark:border-slate-700 flex items-center gap-3 text-base font-bold text-slate-900 dark:text-white">
                         <MessagesSquare className="w-5 h-5 text-[#008069]" aria-hidden />
                         دردشة القسم{staffChatUnread > 0 ? ` (${staffChatUnread})` : ''}
                      </button>
                      <button type="button" role="menuitem" onClick={() => { setIsChatOpen(true); setMobileMoreOpen(false); }}
                         className="w-full h-12 px-4 rounded-xl border-2 border-rose-500/50 bg-rose-500/10 flex items-center gap-3 text-base font-bold text-rose-700 dark:text-rose-300">
                         <MessageSquareCode className="w-5 h-5 text-rose-600 dark:text-rose-400" aria-hidden />
                         {isProgrammer ? 'محادثات الموظفين' : 'محادثة الدعم مع المبرمج'}{supportUnreadCount > 0 ? ` (${supportUnreadCount})` : ''}
                      </button>
                      {!isExternalUser && (isProgrammer || effectiveUser?.role === 'admin' || (effectiveUser?.permissions?.weekly_backup && effectiveUser?.permissions?.weekly_backup !== 'none')) && (
                        <button type="button" role="menuitem" onClick={() => { openWeeklyBackup(); setMobileMoreOpen(false); }}
                           className="w-full h-12 px-4 rounded-xl border-2 border-emerald-500/40 bg-emerald-500/10 flex items-center gap-3 text-base font-bold text-emerald-800 dark:text-emerald-200">
                           <HardDriveDownload className="w-5 h-5 text-emerald-600 dark:text-emerald-400" aria-hidden />
                           النسخة الاحتياطية الأسبوعية
                        </button>
                      )}
                      <button type="button" role="menuitem" onClick={() => window.location.reload()}
                         className="w-full h-12 px-4 rounded-xl border-2 border-slate-200 dark:border-slate-700 flex items-center gap-3 text-base font-bold text-slate-900 dark:text-white">
                         <RefreshCcw className="w-5 h-5" aria-hidden /> تحديث الصفحة
                      </button>
                      <button type="button" role="menuitem" onClick={() => { setMobileMoreOpen(false); handleLogout(); }}
                         className="w-full h-12 px-4 rounded-xl bg-rose-600 text-white flex items-center gap-3 text-base font-black">
                         <LogOut className="w-5 h-5" aria-hidden /> تسجيل الخروج
                      </button>
                   </div>
                 </>
              )}
           </div>

           {/* الحاسوب والتابلت: زر الوضع الليلي/النهاري + زر تسجيل الخروج */}
           <div className="hidden sm:flex items-center justify-end gap-1 sm:gap-2 flex-shrink-0">
              {/* حجم الخط والتباين */}
              <SuggestionsBox user={{ ...(effectiveUser || {}), uid: user?.uid }} isProgrammer={isProgrammer} />
              <DisplaySettings compact />
              {/* زر تبديل الوضع الليلي والنهاري */}
              <button onClick={toggleTheme} aria-label={theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'} className="p-1.5 sm:p-2 rounded-full transition-transform duration-200 flex items-center justify-center border shadow-sm bg-white border-slate-200 text-indigo-600 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-amber-300 dark:hover:bg-slate-700 active:scale-95" title={theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}>
                 {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button 
                 onClick={handleLogout} 
                 className="px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-xl transition-transform duration-200 font-black border flex items-center gap-1 sm:gap-1.5 text-xs sm:text-sm shadow-sm bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white border-rose-200 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-500/30 dark:hover:bg-rose-600 dark:hover:text-white flex-shrink-0 cursor-pointer active:scale-95"
                 title="تسجيل الخروج من النظام"
              >
                 <LogOut className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                 <span className="hidden xs:inline text-[11px] sm:text-xs">خروج</span>
                 <span className="hidden sm:inline">من النظام</span>
              </button>
           </div>
        </header>

        <main ref={mainRef} className={`flex-1 overflow-y-auto overflow-x-auto min-w-0 min-h-0 pt-3 sm:pt-4 md:pt-5 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] sm:px-6 md:px-8 ${isDesktopView ? 'pb-8 md:pb-12' : 'pb-24 md:pb-8'} w-full relative custom-scrollbar bg-transparent print:p-0 print:overflow-visible print:block`}>
           {/* زر واضح وبارز لفتح أقسام ووحدات الشعبة على الموبايل داخل صفحات الشعب */}
           {pathname?.startsWith('/departments/') && !isExternalUser && (
             <div className="md:hidden mb-3 print:hidden">
               <button
                 type="button"
                 onClick={() => setIsMobileMenuOpen(true)}
                 className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-gradient-to-l from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white text-sm font-black flex items-center justify-center gap-2 shadow-md shadow-emerald-900/20 active:scale-[0.99] transition-all"
               >
                 <Menu className="w-5 h-5 shrink-0" />
                 <span>أقسام ووحدات الشعبة</span>
               </button>
             </div>
           )}
           {children}
          <div className="mt-10 pb-2 text-center text-[11px] sm:text-xs font-black tracking-[0.2em] uppercase select-none print:hidden text-slate-500/80 dark:text-slate-400/60">
            Designed by Haider Rahman
          </div>
        </main>

        {/* شريط التنقل السفلي الفخم للهواتف الذكية - خالي من التكرار وسهل الوصول */}
        {isExternalUser ? (
           <nav 
             aria-label="شريط التنقل السريع لموظفي الجهات الخارجية" 
             className={`${isDesktopView ? 'hidden' : 'flex'} fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0c1a13]/95 backdrop-blur-2xl border-t border-slate-200/90 dark:border-slate-800/90 shadow-[0_-5px_25px_rgba(0,0,0,0.12)] px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] items-center justify-around print:hidden gap-1`}
           >
              {/* 1. اللوحة الرئيسية */}
              <Link 
                 href="/" 
                 prefetch={true}
                 className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-xl transition-all ${
                    pathname === '/'
                       ? 'text-indigo-600 dark:text-indigo-400 font-black' 
                       : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white font-bold'
                 }`}
              >
                 <div className={`p-1 rounded-lg ${pathname === '/' ? 'bg-indigo-500/10' : ''}`}>
                    <Home className="w-5 h-5" />
                 </div>
                 <span className="text-[10px]">الرئيسية</span>
              </Link>

              {/* 2. الروابط المخصصة للجهة الخارجية */}
              {externalNavCards.slice(0, 3).map(c => {
                 const [path, query] = c.href.split('?');
                 const reqTab = query ? new URLSearchParams(query).get('tab') : null;
                 const isActive = pathname === path && (!reqTab || reqTab === currentTab);
                 return (
                   <Link 
                      key={c.id}
                      href={c.href} 
                      prefetch={true}
                      className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl transition-all ${
                         isActive
                            ? 'text-indigo-600 dark:text-indigo-400 font-black' 
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white font-bold'
                      }`}
                   >
                      <div className={`p-1 rounded-lg ${isActive ? 'bg-indigo-500/10' : ''}`}>
                         {getExternalNavIcon(c.iconType)}
                      </div>
                      <span className="text-[9px] sm:text-[10px] truncate max-w-[75px]">
                        {c.title.replace('مواقف وسجلات ', '').replace('متابعة ', '')}
                      </span>
                   </Link>
                 );
              })}

              {/* 3. تسجيل الخروج */}
              <button 
                 onClick={handleLogout}
                 className="flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-xl text-rose-500 hover:text-rose-600 font-bold"
              >
                 <div className="p-1 rounded-lg bg-rose-500/10">
                    <LogOut className="w-5 h-5 text-rose-500" />
                 </div>
                 <span className="text-[10px]">خروج</span>
              </button>
           </nav>
        ) : (
           <MobileBottomNav
              pathname={pathname || '/'}
              isHomePage={isHomePage}
              myDivisionHref={resolveEmployeeDivisionLink(effectiveUser)?.href || null}
              mailHref={
                 ['admin', 'department_manager', 'director', 'deputy_manager_1', 'deputy_manager_2'].includes(String(effectiveUser?.role || '').toLowerCase())
                    ? '/departments/department-followup?tab=incoming_mail'
                    : '/employee-profile?tab=employee_forwarded_mail'
              }
              unreadNotifsCount={unreadNotifs.length}
              pendingMailCount={
                 ['admin', 'department_manager', 'director', 'deputy_manager_1', 'deputy_manager_2'].includes(String(effectiveUser?.role || '').toLowerCase())
                    ? (centralMailStats.directorInPending + centralMailStats.directorOutPending)
                    : 0
              }
              displayPhoto={displayPhoto}
              isMobileMenuOpen={isMobileMenuOpen}
              onOpenNotifications={() => setShowNotifications(true)}
              onToggleMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
           />
        )}
      </div>
      {bootIdle && (
        <>
          <TheatricalMailAlert />
          <TheatricalCommitteesAlert />
          <TheatricalProfileAlert />
          <WorkdayGreeting />
          <TheatricalMorningStatusAlert />
          <WeeklyBackupManager />
        </>
      )}

      <AnimatePresence>
         {toastNotif && (() => {
            const n = toastNotif;
            const openIt = () => {
               setToastNotif(null);
               if (n.isSummary) { setShowNotifications(true); return; }
               markAsRead(n.id);
               if (n.type === 'dev_chat') { setIsChatOpen(true); setSupportTheatricalAlert(null); return; }
                                 if (n.type === 'backup_theatrical') { openWeeklyBackup(); return; }
               const dest = resolveNotificationTarget(n, effectiveUser);
               if (dest.openInbox) setShowInbox(true);
               else if (dest.url) router.push(dest.url);
               else setShowNotifications(true);
            };
            const icon = n.isSummary ? <Bell className="w-6 h-6" /> : n.type === 'mail' || n.type === 'mail_theatrical' ? <Mail className="w-6 h-6" /> : n.type === 'weekly' || n.type === 'monthly' || n.type === 'report_update' ? <FileText className="w-6 h-6" /> : String(n.type || '').includes('committee') || n.broadcastType === 'committee_update' ? <ShieldCheck className="w-6 h-6" /> : n.type === 'morning_theatrical' ? <Sun className="w-6 h-6" /> : n.type === 'backup_theatrical' ? <HardDriveDownload className="w-6 h-6" /> : n.type === 'profile_theatrical' ? <UserCircle className="w-6 h-6" /> : n.type === 'broadcast' ? <Megaphone className="w-6 h-6" /> : <Bell className="w-6 h-6" />;
            return (
            <motion.div
               key={n.id}
               role="status"
               aria-live="polite"
               initial={{ y: -80, opacity: 0 }}
               animate={{ y: 0, opacity: 1 }}
               exit={{ y: -80, opacity: 0 }}
               transition={{ type: 'spring', stiffness: 320, damping: 28 }}
               className="fixed z-[9999] top-[calc(env(safe-area-inset-top,0px)+0.5rem)] left-1/2 -translate-x-1/2 w-[calc(100%-1rem)] max-w-md print:hidden"
               dir="rtl"
            >
               <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl">
                  <button type="button" onClick={openIt} className="w-full text-right flex items-start gap-3 p-3 pl-12">
                     <span className="w-11 h-11 shrink-0 rounded-full bg-petrol-700 text-white flex items-center justify-center">{icon}</span>
                     <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                           <span className="text-base font-black text-slate-900 dark:text-white truncate">{n.title}</span>
                           <span className="text-xs font-bold text-slate-600 dark:text-slate-400 shrink-0">الآن</span>
                        </span>
                        {(n.message || n.body) && (
                           <span className="block text-sm text-slate-700 dark:text-slate-300 leading-6 line-clamp-2">{n.message || n.body}</span>
                        )}
                        <span className="block text-xs font-bold text-petrol-700 dark:text-petrol-300 mt-0.5">{n.isSummary ? 'اضغط لعرض الإشعارات' : 'اضغط للفتح • يبقى في زر الإشعارات'}</span>
                     </span>
                  </button>
                  <button
                     type="button"
                     onClick={() => setToastNotif(null)}
                     aria-label="إخفاء الإشعار"
                     className="absolute left-2 top-2 h-9 w-9 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                     <X className="w-5 h-5" aria-hidden />
                  </button>
                  {/* شريط العد التنازلي 3 ثوانٍ */}
                  <span className="absolute bottom-0 right-0 h-1 bg-gold-500 animate-[opdc-toast-countdown_3s_linear_forwards]" aria-hidden />
               </div>
            </motion.div>
            );
         })()}
      </AnimatePresence>

      <AnimatePresence>
         {showNotifications && (
            <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
               <div className={`w-full max-w-lg max-h-[85vh] rounded-[2.5rem] shadow-2xl overflow-hidden border flex flex-col bg-slate-100/95 backdrop-blur-2xl border-slate-200 dark:bg-[#0a1c13]/95 dark:border-slate-700`}>
                  <div className={`px-6 py-4 border-b flex justify-between items-center border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50`}>
                     <div className="flex items-center gap-2.5">
                        <h3 className={`text-xl font-black flex items-center gap-2 text-slate-800 dark:text-white`}><Bell className={`w-5 h-5 text-amber-500`}/> الإشعارات</h3>
                        {unreadNotifs.length > 0 && (
                           <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-rose-500 text-white font-mono shadow-sm">
                              {unreadNotifs.length}
                           </span>
                        )}
                     </div>
                     <div className="flex items-center gap-2">
                        {unreadNotifs.length > 0 ? (
                           <button 
                              type="button"
                              onClick={markAllAsRead}
                              className="px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 bg-cyan-500/15 text-cyan-700 hover:bg-cyan-500/25 dark:bg-cyan-500/20 dark:text-cyan-300 dark:hover:bg-cyan-500/30 border border-cyan-500/30 active:scale-95 shadow-sm"
                              title="تحديد جميع الإشعارات كمقروءة"
                           >
                              <CheckCheck className="w-4 h-4" />
                              <span>قراءة الكل</span>
                           </button>
                        ) : displayNotifs.length > 0 ? (
                           <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-200/50 dark:bg-slate-800/50">
                              <CheckCheck className="w-3.5 h-3.5 text-emerald-500" />
                              <span>الكل مقروء</span>
                           </span>
                        ) : null}
                        <button onClick={() => setShowNotifications(false)} className={`p-2 rounded-xl transition-colors hover:bg-rose-500/10 text-slate-500 hover:text-rose-500 dark:hover:bg-slate-800 dark:text-slate-400 dark:hover:text-rose-400`} title="إغلاق"><X className="h-5 w-5" /></button>
                     </div>
                  </div>
                  <div className="p-5 overflow-y-auto custom-scrollbar flex-1 space-y-3">
                     {displayNotifs.length === 0 ? (
                        <div className="py-12 flex flex-col items-center justify-center gap-4">
                            <div className="w-16 h-16 rounded-full bg-slate-200/50 dark:bg-slate-800/50 flex items-center justify-center"><Bell className="w-8 h-8 text-slate-400" /></div>
                            <p className="font-bold text-slate-500 dark:text-slate-400 text-sm">لا توجد إشعارات حالياً.</p>
                        </div>
                     ) : (
                         displayNotifs.map((n, idx) => {
                             const isRead = isReadId(n.id);
                             return (
                             <div key={n.id || idx} onClick={() => { 
                                 setShowNotifications(false); 
                                 markAsRead(n.id);
                                 if (n.type === 'dev_chat') { setIsChatOpen(true); setSupportTheatricalAlert(null); return; }
                                 if (n.type === 'backup_theatrical') { openWeeklyBackup(); return; }
                                 const dest = resolveNotificationTarget(n, effectiveUser);
                                 if (dest.openInbox) setShowInbox(true);
                                 else if (dest.url) router.push(dest.url);
                             }} className={`p-4 rounded-2xl border shadow-sm flex items-start gap-4 transition-all cursor-pointer relative overflow-hidden group ${isRead ? 'opacity-60 bg-slate-50 border-slate-200 dark:bg-slate-800 dark:border-slate-700' : (n.type === 'dept_margin' || n.type === 'committee_reminder') ? 'bg-amber-500/10 border-amber-500/40 hover:bg-amber-500/20 dark:bg-amber-950/30 dark:border-amber-700/60' : n.type === 'mail' ? 'bg-white border-rose-200/50 hover:bg-rose-50/50 dark:bg-slate-900 dark:border-rose-900/30 dark:hover:bg-slate-800' : n.type === 'weekly' ? 'bg-white border-indigo-200/50 hover:bg-indigo-50/50 dark:bg-slate-900 dark:border-indigo-900/30 dark:hover:bg-slate-800' : n.type === 'monthly' ? 'bg-white border-purple-200/50 hover:bg-purple-50/50 dark:bg-slate-900 dark:border-purple-900/30 dark:hover:bg-slate-800' : n.broadcastType === 'stationery' ? 'bg-white border-purple-300 hover:bg-purple-50/50 dark:bg-slate-900 dark:border-purple-800/40 dark:hover:bg-slate-800' : n.broadcastType === 'committee_update' ? 'bg-white border-cyan-300 hover:bg-cyan-50/50 dark:bg-slate-900 dark:border-cyan-800/50 dark:hover:bg-slate-800' : n.type === 'broadcast' ? 'bg-white border-amber-200/50 hover:bg-amber-50/50 dark:bg-slate-900 dark:border-amber-900/30 dark:hover:bg-slate-800' : 'bg-white border-emerald-200/50 hover:bg-emerald-50/50 dark:bg-slate-900 dark:border-emerald-900/30 dark:hover:bg-slate-800'}`}>
                                 {!isRead && <div className={`absolute top-0 right-0 w-1.5 h-full ${n.type === 'dept_margin' || n.type === 'committee_reminder' ? 'bg-amber-500' : n.type === 'mail' ? 'bg-rose-500' : n.type === 'weekly' ? 'bg-indigo-500' : n.type === 'monthly' ? 'bg-purple-500' : n.broadcastType === 'stationery' ? 'bg-purple-500' : n.broadcastType === 'committee_update' ? 'bg-cyan-500' : n.type === 'broadcast' ? 'bg-amber-500' : 'bg-emerald-500'}`}></div>}
                                 <div className={`p-3 rounded-2xl flex-shrink-0 z-10 ${n.type === 'dept_margin' || n.type === 'committee_reminder' ? 'bg-amber-500/20 text-amber-500 dark:bg-amber-500/30 dark:text-amber-400 shadow-md shadow-amber-500/20' : n.type === 'mail' ? 'bg-rose-100/50 text-rose-500 dark:bg-rose-500/20 dark:text-rose-400' : n.type === 'weekly' ? 'bg-indigo-100/50 text-indigo-500 dark:bg-indigo-500/20 dark:text-indigo-400' : n.type === 'monthly' ? 'bg-purple-100/50 text-purple-500 dark:bg-purple-500/20 dark:text-purple-400' : n.broadcastType === 'stationery' ? 'bg-purple-100/70 text-purple-600 dark:bg-purple-500/20 dark:text-purple-300 shadow-md shadow-purple-500/20' : n.broadcastType === 'committee_update' ? 'bg-cyan-100/80 text-cyan-600 dark:bg-cyan-500/20 dark:text-cyan-300 shadow-md shadow-cyan-500/20' : n.type === 'broadcast' ? 'bg-amber-100/50 text-amber-500 dark:bg-amber-500/20 dark:text-amber-400' : 'bg-emerald-100/50 text-emerald-500 dark:bg-emerald-500/20 dark:text-emerald-400'}`}>
                                     {n.type === 'dept_margin' ? <Zap className="w-6 h-6 animate-pulse"/> : n.type === 'committee_reminder' ? <ShieldAlert className="w-6 h-6 animate-pulse text-amber-500"/> : n.type === 'backup_theatrical' ? <HardDriveDownload className="w-6 h-6 text-emerald-500"/> : n.type === 'mail' ? <Mail className="w-6 h-6"/> : n.type === 'weekly' || n.type === 'monthly' ? <FileText className="w-6 h-6"/> : n.broadcastType === 'stationery' ? <Package className="w-6 h-6"/> : n.broadcastType === 'committee_update' ? <ShieldCheck className="w-6 h-6 text-cyan-600 dark:text-cyan-400"/> : n.type === 'broadcast' ? <Megaphone className="w-6 h-6"/> : <BarChart3 className="w-6 h-6"/>}
                                 </div>
                                 <div className="z-10 flex-1">
                                     <div className="flex items-center justify-between mb-1 gap-2">
                                         <h4 className={`font-black text-sm ${n.type === 'dept_margin' || n.type === 'committee_reminder' ? 'text-amber-600 dark:text-amber-400' : n.type === 'mail' ? 'text-rose-700 dark:text-rose-300' : n.type === 'weekly' ? 'text-indigo-700 dark:text-indigo-300' : n.type === 'monthly' ? 'text-purple-700 dark:text-purple-300' : n.broadcastType === 'committee_update' ? 'text-cyan-700 dark:text-cyan-300' : n.type === 'broadcast' ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300'}`}>{n.title}</h4>
                                         <div className="flex items-center gap-1.5">
                                             {n.timestamp && (
                                                 <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 flex items-center gap-1 whitespace-nowrap">
                                                     <Clock className="w-3 h-3 opacity-60" />
                                                     {formatNotifTime(n.timestamp)}
                                                 </span>
                                             )}
                                             {!isRead ? (
                                                 <button
                                                     type="button"
                                                     onClick={(e) => {
                                                         e.stopPropagation();
                                                         markAsRead(n.id);
                                                     }}
                                                     className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 flex items-center gap-1 transition-all active:scale-95"
                                                     title="تحديد كمقروء"
                                                 >
                                                     <CheckCheck className="w-3 h-3" />
                                                     <span>تم قراءتها</span>
                                                 </button>
                                             ) : (
                                                 <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-200/70 dark:bg-slate-700/60 text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                                     <CheckCheck className="w-3 h-3 text-emerald-500" />
                                                     <span>تم القراءة</span>
                                                 </span>
                                             )}
                                         </div>
                                     </div>
                                     <p className="text-xs font-bold text-slate-600 dark:text-slate-400 leading-relaxed">{n.message}</p>
                                 </div>
                                 <div className="absolute left-4 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
                                     <ArrowRight className={`w-4 h-4 ${n.type === 'committee_reminder' ? 'text-amber-400' : n.type === 'mail' ? 'text-rose-400' : n.type === 'weekly' ? 'text-indigo-400' : n.type === 'monthly' ? 'text-purple-400' : n.type === 'broadcast' ? 'text-amber-400' : 'text-emerald-400'}`} />
                                 </div>
                             </div>
                             );
                         })
                     )}
                  </div>
               </div>
            </div>
         )}

         {showInbox && (
            <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 animate-in fade-in zoom-in-95">
               <div className={`w-full max-w-4xl max-h-[90dvh] rounded-3xl sm:rounded-[2.5rem] shadow-2xl overflow-hidden border flex flex-col bg-white/95 backdrop-blur-2xl border-slate-200 dark:bg-slate-900/95 dark:border-slate-700`}>
                  <div className={`px-4 sm:px-6 py-3.5 sm:py-4 border-b flex justify-between items-center border-slate-200 dark:border-slate-800`}>
                     <h3 className={`text-base sm:text-xl font-black flex items-center gap-2 text-slate-800 dark:text-white`}><Bell className={`w-5 h-5 text-rose-600 dark:text-rose-400`}/> {isExecutiveMarginRole(currentRole) ? 'البريد الوارد لمكتب وإدارة القسم' : `البريد الوارد والمحول ${getEntityNoun(dbUserData?.department || profile?.department || user?.department).toYour}`}</h3>
                     <button onClick={() => setShowInbox(false)} className={`p-2 rounded-xl transition-colors hover:bg-slate-200 text-slate-500 hover:text-rose-500 dark:hover:bg-slate-800 dark:text-slate-400 dark:hover:text-rose-400`}><X className="h-5 w-5" /></button>
                  </div>
                  <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar flex-1 space-y-4">
                     {inboxMail.length === 0 ? (
                        <div className="py-10 text-center font-bold text-slate-500">لا يوجد بريد محول جديد بانتظار الإجراء حالياً.</div>
                     ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                           {inboxMail.map(m => (
                              <div key={m.id} className={`p-4 sm:p-5 rounded-2xl border shadow-sm relative bg-slate-50 border-slate-200 dark:bg-[#0a1c13]/60 dark:border-slate-700`}>
                                 <div className="flex justify-between items-start mb-3">
                                    <h4 className={`font-black text-base sm:text-lg text-slate-800 dark:text-white`}>{m.subject}</h4>
                                    <span className="text-xs font-bold text-slate-400">{m.date}</span>
                                 </div>
                                 <p className="text-xs font-bold text-slate-500 mb-2">الرقم: {m.number} | الجهة: {m.party || '-'}</p>
                                 <div className="space-y-2 mt-4">
                                     {Array.isArray(m.forwardedTo) && m.forwardedTo.map((f:any, idx:number) => {
                                         const deptName = typeof f === 'string' ? f : f.department;
                                         return (
                                         <div key={idx} className={`p-3 rounded-xl border bg-indigo-50 border-indigo-200 dark:bg-indigo-500/10 dark:border-indigo-500/20`}>
                                            <p className={`text-xs font-black mb-1 text-indigo-700 dark:text-indigo-400`}>{deptName}</p>
                                            {typeof f !== 'string' && f.directive && <p className={`text-xs font-bold text-slate-700 dark:text-slate-300`}>التوجيه: {f.directive}</p>}
                                         </div>
                                     )})}
                                 </div>
                                 <div className="mt-4 flex justify-end">
                                     <button onClick={() => setViewMailDetails(m)} className={`px-4 py-2 rounded-xl text-xs font-black shadow-md flex items-center gap-2 transition-all bg-blue-500 hover:bg-blue-600 text-white shadow-blue-500/30 dark:bg-blue-600 dark:hover:bg-blue-500`}><Eye className="w-4 h-4"/> عرض المرفق والتفاصيل</button>
                                 </div>
                              </div>
                           ))}
                        </div>
                     )}
                  </div>
               </div>
            </div>
         )}
         
         {viewMailDetails && (
            <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4 animate-in fade-in zoom-in-95">
               <div className={`w-full max-w-2xl max-h-[90dvh] rounded-3xl sm:rounded-[2.5rem] shadow-2xl overflow-hidden border flex flex-col bg-white/95 backdrop-blur-2xl border-slate-200 dark:bg-slate-900/95 dark:border-slate-700`}>
                  <div className={`px-4 sm:px-6 py-3.5 sm:py-4 border-b flex justify-between items-center border-slate-200 dark:border-slate-800`}>
                      <h3 className={`text-base sm:text-xl font-black flex items-center gap-2 text-slate-800 dark:text-white`}><Eye className="w-5 h-5 text-blue-400"/> تفاصيل الكتاب</h3>
                      <button type="button" onClick={() => setViewMailDetails(null)} className={`p-2 rounded-xl transition-colors hover:bg-slate-200 text-slate-500 hover:text-rose-500 dark:hover:bg-slate-800 dark:text-slate-400 dark:hover:text-rose-400`}><X className="h-5 w-5" /></button>
                  </div>
                  <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar flex-1 space-y-6">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                          <div className={`p-4 rounded-2xl border bg-slate-50 border-slate-200 dark:bg-[#0a1c13]/60 dark:border-slate-700`}>
                              <p className="text-xs text-slate-500 font-bold mb-1">الجهة</p>
                              <p className={`font-black text-slate-800 dark:text-white`}>{viewMailDetails.party || '-'}</p>
                          </div>
                          <div className={`p-4 rounded-2xl border bg-slate-50 border-slate-200 dark:bg-[#0a1c13]/60 dark:border-slate-700`}>
                              <p className="text-xs text-slate-500 font-bold mb-1">الموضوع</p>
                              <p className={`font-black text-slate-800 dark:text-white`}>{viewMailDetails.subject}</p>
                          </div>
                          <div className={`p-4 rounded-2xl border bg-slate-50 border-slate-200 dark:bg-[#0a1c13]/60 dark:border-slate-700 sm:col-span-2`}>
                              <p className="text-xs text-slate-500 font-bold mb-1">رقم وتاريخ الكتاب</p>
                              <p className={`font-black text-slate-800 dark:text-white`}>{viewMailDetails.number} - {viewMailDetails.date}</p>
                          </div>
                      </div>

                      {viewMailDetails.attachment && (
                          <div className="space-y-2">
                              <h4 className="text-sm font-black text-slate-800 dark:text-white">مرفق الكتاب الرسمي:</h4>
                              <DocumentZoomViewer 
                                  src={viewMailDetails.attachment}
                                  alt={`مرفق كتاب ${viewMailDetails.number || ''}`}
                                  filename={`كتاب_${viewMailDetails.number || 'رسمي'}`}
                              />
                          </div>
                      )}
                  </div>
               </div>
            </div>
         )}

         {showProfileModal && <AccountSettingsModal user={user} displayFullName={displayFullName} displayPhoto={displayPhoto} onClose={() => setShowProfileModal(false)} theme={theme} />}


      </AnimatePresence>

      {/* إشعار مسرحي فوري عند وصول رسالة جديدة في محادثات الموظفين / الدعم (بدون زر عائم في الأسفل) */}
      <AnimatePresence>
        {supportTheatricalAlert && !isChatOpen && pathname !== '/dev-chat' && !isExternalUser && (
          <motion.div
            key={supportTheatricalAlert.id}
            initial={{ y: -90, opacity: 0, scale: 0.94 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -90, opacity: 0, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 360, damping: 26 }}
            dir="rtl"
            className="fixed z-[9998] top-[calc(env(safe-area-inset-top,0px)+4.25rem)] left-1/2 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-md print:hidden"
          >
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-rose-950 via-slate-900 to-red-950 border-2 border-rose-500/70 text-white shadow-[0_20px_50px_rgba(0,0,0,0.65)] p-3.5">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-rose-500 to-red-600 flex items-center justify-center shrink-0 shadow-lg shadow-rose-500/30 relative">
                  <MessageSquareCode className="w-6 h-6 text-white" />
                  {supportTheatricalAlert.unreadCount > 0 && (
                    <span className="absolute -top-1.5 -left-1.5 min-w-[20px] h-5 px-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black flex items-center justify-center border-2 border-slate-900">
                      {supportTheatricalAlert.unreadCount}
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-rose-300 truncate">
                      {isProgrammer ? `رسالة جديدة من: ${supportTheatricalAlert.sender}` : `رد جديد من: ${supportTheatricalAlert.sender}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSupportTheatricalAlert(null)}
                      className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                      aria-label="إغلاق"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-sm font-bold text-white/95 line-clamp-2 mt-0.5 leading-snug">
                    {supportTheatricalAlert.text}
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSupportTheatricalAlert(null);
                        setIsChatOpen(true);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-400 hover:to-red-500 text-white text-xs font-black shadow-md transition-all active:scale-95"
                    >
                      فتح المحادثة والرد الآن
                    </button>
                    <button
                      type="button"
                      onClick={() => setSupportTheatricalAlert(null)}
                      className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold transition-all"
                    >
                      إخفاء
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* دردشة القسم: تعمل دائماً لاستقبال الإشعارات */}
      <StaffChat />
      {isChatOpen && (
        <DeveloperSupportChat isOpen={true} onClose={() => setIsChatOpen(false)} />
      )}

    </div>
  );
}

// نافذة الروابط الذكية للقائمة الجانبية (تدعم الليلي/النهاري والعدادات الحية)
function NavItem({ href, icon, label, active, theme, unreadCount, totalCount }: any) {
   const showCounts = typeof totalCount === 'number' || typeof unreadCount === 'number';
   return (
      <Link href={href} prefetch={true} className={`flex items-center justify-between gap-2 px-4 py-3.5 rounded-xl transition-all font-bold text-sm whitespace-nowrap ${
         active 
         ? 'bg-gradient-to-l from-cyan-600 to-blue-600 text-white shadow-md' 
         : 'text-slate-600 hover:bg-slate-100 hover:text-cyan-700 hover:-translate-x-1 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
      }`}>
         <div className="flex items-center gap-3 min-w-0">
            <span className={active ? 'drop-shadow-[0_0_8px_rgba(255,255,255,0.4)]' : ''}>{icon}</span>
            <span className="whitespace-normal">{label}</span>
         </div>
         {showCounts && (
            <div className="flex items-center gap-1 shrink-0">
               {typeof unreadCount === 'number' && unreadCount > 0 && (
                  <span
                     title="غير مقروء"
                     className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                        active ? 'bg-rose-500 text-white' : 'bg-rose-500 text-white shadow-sm'
                     }`}
                  >
                     {unreadCount}
                  </span>
               )}
               {typeof totalCount === 'number' && (
                  <span
                     title="المجموع الكلي"
                     className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                        active
                           ? 'bg-white/20 text-white'
                           : 'bg-slate-200 text-slate-700 dark:bg-slate-700/80 dark:text-slate-200'
                     }`}
                  >
                     {totalCount.toLocaleString('en-US')}
                  </span>
               )}
            </div>
         )}
      </Link>
   );
}

function AccountSettingsModal({ user, displayFullName, displayPhoto, onClose, theme }: any) {
  const [newPassword, setNewPassword] = useState('');
  const [photoUrl, setPhotoUrl] = useState(displayPhoto);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ text: '', type: '' });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); let isSuccess = false;
    try {
      if (newPassword) {
         if (newPassword.length < 6) throw new Error('كلمة المرور يجب أن لا تقل عن 6 أحرف أو أرقام');
         const token = await (auth.currentUser?.getIdToken?.(true) || (typeof user?.getIdToken === 'function' ? user.getIdToken() : ''));
         if (!token) throw new Error('تعذر الحصول على رمز المصادقة، يرجى إعادة تسجيل الدخول');
         const res = await fetch('/api/admin/reset-password', {
            method: 'POST',
            headers: {
               'Content-Type': 'application/json',
               'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ uid: user.uid, newPassword })
         });
         const data = await res.json();
         if (!res.ok) throw new Error(data.error || 'فشلت عملية تحديث كلمة المرور');
         setNewPassword('');
         isSuccess = true;
         try {
           await logActivity(
             user,
             'تغيير كلمة المرور',
             `قام المستخدم (${displayFullName || user?.email || user.uid}) بتغيير كلمة المرور لحسابه الشخصي`,
             { uid: user.uid, userId: user.uid }
           );
         } catch {}
      }
      if (photoUrl !== displayPhoto) {
         if (photoUrl && typeof window !== 'undefined') {
            localStorage.setItem('opdc_cached_photo', photoUrl);
            try {
               const pKey = `opdc_profile_${user.uid}`;
               const rawP = localStorage.getItem(pKey);
               if (rawP) {
                  const parsedP = JSON.parse(rawP);
                  parsedP.photoURL = photoUrl;
                  localStorage.setItem(pKey, JSON.stringify(parsedP));
               }
            } catch {}
         }
         await updateDoc(doc(db, 'users_login', user.uid), { photoURL: photoUrl });
         const uname = String(user?.username || '').trim().toLowerCase();
         if (uname && uname !== user.uid) {
            getDoc(doc(db, 'users_login', uname))
               .then((s) => { if (s.exists()) return updateDoc(doc(db, 'users_login', uname), { photoURL: photoUrl }); })
               .catch(() => {});
         }
         try { window.dispatchEvent(new CustomEvent('opdc_staff_cache_updated', { detail: { photoUpdated: true } })); } catch {}
         if (photoUrl && (photoUrl.startsWith('http://') || photoUrl.startsWith('https://'))) {
            try {
               const fbUser = auth.currentUser;
               if (fbUser) {
                  await updateProfile(fbUser, { photoURL: photoUrl });
               }
            } catch (authErr) {
               console.warn('Firebase Auth photoURL update skipped:', authErr);
            }
         }
         isSuccess = true;
         try {
           await logActivity(
             user,
             'تحديث الصورة الشخصية',
             `قام المستخدم (${displayFullName || user?.email || user.uid}) بتحديث الصورة الشخصية لحسابه`,
             { uid: user.uid, userId: user.uid }
           );
         } catch {}
      }
      if (isSuccess) setMessage({ text: 'تم حفظ التعديلات بنجاح!', type: 'success' });
    } catch (error: any) { 
      setMessage({ text: error?.message || 'حدث خطأ أثناء حفظ التعديلات.', type: 'error' }); 
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
      <div className={`w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden border flex flex-col bg-white/95 backdrop-blur-2xl border-slate-200 dark:bg-slate-900/95 dark:border-slate-700`}>
        <div className={`px-6 py-4 border-b flex justify-between items-center border-slate-200 dark:border-slate-800`}>
           <h3 className={`text-xl font-black flex items-center gap-2 text-slate-800 dark:text-white`}><UserCircle className={`w-5 h-5 text-cyan-600 dark:text-cyan-500`}/> إعدادات الحساب</h3>
           <button onClick={onClose} className={`p-2 rounded-xl transition-colors hover:bg-slate-200 text-slate-500 hover:text-rose-500 dark:hover:bg-slate-800 dark:text-slate-400 dark:hover:text-rose-400`}><X className="h-5 w-5" /></button>
        </div>
        <div className="p-6 space-y-6">
           <Link 
              href="/employee-profile" 
              onClick={onClose}
              className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-cyan-500/10 to-blue-500/10 hover:from-emerald-500/20 hover:via-cyan-500/20 hover:to-blue-500/20 border-2 border-cyan-500/40 hover:border-cyan-400 flex items-center justify-between group transition-all shadow-sm"
           >
              <div className="flex items-center gap-3">
                 <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 group-hover:scale-105 transition-transform">
                    <UserCheck className="w-5 h-5" />
                 </div>
                 <div className="text-right">
                    <h5 className="text-sm font-black text-slate-800 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-400">الانتقال إلى صفحة ملفي الشخصي</h5>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">17 خدمة وظيفية، حضور، إجازات، واقتراحات</p>
                 </div>
              </div>
              <ArrowLeft className="w-4 h-4 text-cyan-500 group-hover:translate-x-[-3px] transition-transform" />
           </Link>

           <div className={`flex flex-col items-center gap-3 border-b pb-6 border-slate-200 dark:border-slate-800`}>
              <div className={`h-24 w-24 rounded-full border-4 shadow-lg flex items-center justify-center overflow-hidden relative group border-cyan-600/30 dark:border-cyan-500/30`}>
                 {photoUrl ? <img src={photoUrl} className="w-full h-full object-cover" alt="Profile" /> : <UserCircle className="w-full h-full text-slate-400" />}
                 <div className="absolute inset-0 bg-white/60 dark:bg-slate-900/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer" onClick={() => fileInputRef.current?.click()}><UploadCloud className="w-8 h-8 text-slate-800 dark:text-white"/></div>
              </div>
              <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={(e:any) => processFileUpload(e, setPhotoUrl)} />
           </div>
           <form onSubmit={handleSave} className="space-y-4">
              <h4 className={`font-bold text-sm flex items-center gap-2 text-slate-700 dark:text-slate-300`}><Key className="w-4 h-4"/> تغيير كلمة المرور (اختياري)</h4>
              <input type="password" placeholder="أدخل كلمة المرور الجديدة" value={newPassword} onChange={(e) => setNewPassword(e.target.value.replace(/[^a-zA-Z0-9.]/g, ''))} className={`w-full rounded-2xl px-4 py-3 text-sm font-bold focus:border-cyan-500 focus:outline-none text-center tracking-widest shadow-inner border bg-slate-50 border-slate-300 text-slate-900 dark:bg-[#0a1c13]/80 dark:border-slate-700 dark:text-white`} dir="ltr" lang="en" />
              {message.text && ( <div className={`p-3 rounded-xl text-xs font-bold text-center border ${message.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500' : 'bg-rose-500/10 border-rose-500/30 text-rose-500'}`}>{message.text}</div> )}
              <button type="submit" disabled={loading} className="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black transition-colors disabled:opacity-50 shadow-lg shadow-cyan-600/30">{loading ? 'جاري الحفظ...' : 'حفظ التعديلات'}</button>
           </form>
        </div>
      </div>
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <DashboardLayoutContent>{children}</DashboardLayoutContent>
    </Suspense>
  );
}
// SYNC_1794122073912
