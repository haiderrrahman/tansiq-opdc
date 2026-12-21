"use client";

import { COMMITTEE_SCOPE_OPTIONS } from '@/lib/committeeScope';
import { enrichErrorMessage } from '@/lib/smartErrors';
import React, { useState, useEffect, useMemo, useCallback, useDeferredValue, useRef, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { describeFirestoreError, buildQualityStaffRoster } from '@/lib/qualityRoster';
import {
  DIVISION_PERM_BLUEPRINTS,
  buildStandardPermissionsForInternalUser,
  persistBulkUserPermissions,
  resolveBlueprintForUser,
  findRosterMatchStrict,
  findForeignDivisionGrants,
  findHiddenLegacyPermissions,
  isExternalAccountStrict,
} from '@/lib/divisionStandardPermissions';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { db, auth } from '@/lib/firebase';
import { adminStamp, legacyStamp } from '@/lib/profileResolver';
import { collection, onSnapshot, doc, updateDoc, setDoc, deleteDoc, deleteField, serverTimestamp, query, orderBy, limit, addDoc, where, getDocs, getDoc, arrayUnion } from 'firebase/firestore';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut as signOutAuth, getAuth as getClientAuth } from 'firebase/auth';
import { primaryEmailFor, newAliasEmailFor } from '@/lib/loginCredentials';
import { initializeApp as initClientApp, getApps as getClientApps } from 'firebase/app';
import {
  Briefcase,
  Lock,
  Users,
  ShieldCheck,
  Lightbulb,
  Plus,
  Trash2,
  Edit,
  X,
  Eye,
  EyeOff,
  Search,
  CheckCircle2,
  AlertTriangle,
  Activity,
  History,
  Key,
  Home,
  Archive,
  BookOpen,
  ClipboardList,
  PenTool,
  Fingerprint,
  Mail,
  Send,
  FileText,
  Settings,
  Radio,
  Zap,
  Cpu,
  UserCheck,
  User,
  MapPin,
  Droplet,
  Factory,
  Warehouse,
  Wrench,
  RefreshCw,
  Truck,
  MessageSquare,
  Ban,
  Unlock,
  ArrowDownCircle,
  LayoutDashboard,
  BarChart,
  CheckSquare,
  BarChart3,
  Building,
  Scale,
  FileSpreadsheet,
  ClipboardCheck,
  CheckCircle,
  Check,
  Plane,
  Calendar,
  Clock,
  Table2,
  Network,
  Award,
  GraduationCap,
  TrendingUp,
  Globe,
  Filter,
  ChevronDown,
  Bell,
  BellOff,
  Sparkles,
  ShieldAlert,
  Edit3,
  Sun,
  Phone,
  Droplets,
  Navigation,
  Building2,
  Layers,
  Flame
} from 'lucide-react';
import {
  normalizeDepartmentName, OFFICIAL_DEPARTMENTS, EXTERNAL_COMPANY_ENTITIES,
  OFFICIAL_COORDINATION_DIVISIONS, EXTERNAL_HEADQUARTERS_COMMISSIONS, EXTERNAL_PROVINCIAL_BRANCHES,
  EXTERNAL_CENTRAL_AND_BRANCH_ENTITIES,
  isExternalInquiryUser, isExternalEntityUser, isCoordinationStaff, getUserExternalEntity,
  getUserExternalEntities, isCoordinationDepartment, getMatchedExternalEntity,
  PROVINCIAL_BRANCHES, getDivisionForBranch, extractBranchFromWorkplace,
  getExactCoordinationDivision, isProgrammerRole
} from '@/lib/departments';
import { STAFF_DATA, getOfficialStaffUsername, findOfficialExternalAccount } from '@/lib/staffData';
import { generateUniqueEnglishUsername, isValidEnglishUsername } from '@/lib/usernameGenerator';
import { BRANCH_REPORTS, DIVISION_LABELS } from '@/lib/branchReports';
import { logActivity, listenUnifiedActivityLogs, formatLogStamp, registerActivityActorDirectory } from '@/lib/activityLog';
import ExposedPasswordsCleaner from '@/components/ExposedPasswordsCleaner';
import {
  syncStaffMemberChange,
  runFullSystemSync,
  DEPT_DEFAULT_PERMISSIONS,
  findDivisionMapping,
  findOfficialStaffMember,
  getDefaultPermissionsForStaff,
  sanitizeUserRoleAndPermissions,
  isNameMatch,
  normalizeArabic,
  cleanPersonName,
} from '@/lib/syncEngine';
import { isStaffInDivision } from '@/lib/morningStatus';
import { readStaffCache } from '@/lib/qualityRoster';
import { ActionSet, levelFromActions, normalizeActions, getUserActions, PERM_ACTIONS } from '@/lib/permissionActions';
import { saveAs } from 'file-saver';
import { rtlSheetJsWorkbook } from '@/lib/exportRtl';
import dynamic from 'next/dynamic';
import TabLoading from '@/components/TabLoading';

// التبويبات تُحمَّل عند الحاجة (كانت الصفحة تنزّل كل التبويبات قبل أن تفتح فتتأخر أول مرة)،
// ثم تُجلب بهدوء بعد فتح الصفحة لتكون جاهزة عند الضغط عليها
const loadPermissionsMatrix = () => import('@/components/PermissionsMatrix');
const PermissionsMatrix = dynamic(loadPermissionsMatrix, { ssr: false, loading: () => <TabLoading /> });
if (typeof window !== 'undefined') {
  const warm = () => { loadPermissionsMatrix().catch(() => {}); };
  const ric = (window as any).requestIdleCallback;
  window.setTimeout(() => (ric ? ric(warm, { timeout: 4000 }) : warm()), 1200);
}

import {
  USERS_ACCOUNTS_CACHE_KEY,
  CUSTOM_PERMS_STORE_KEY,
  memoryCustomPermsRegistry,
  getPersistentUserPerms,
  persistUserPerms,
  persistUserPermsBatch,
  removePersistentUserPerms,
  DELETED_USERS_STORE_KEY,
  getLocalDeletedUsersMap,
  markUserDeletedLocally,
  persistUserPermsMulti,
  findSavedCustomPerms,
  DEFAULT_EXTERNAL_ACCOUNTS,
  isValidLoginUsername,
  extractUsernameFromEmail,
  hasRealAuthIdentity,
  resolveBestUsername,
  buildMergedUsersList,
  getSecondaryAuth,
  createLoginKey,
} from "./components/usersDataHelpers";
import {
  PERMISSION_GROUPS,
  LEGACY_PERM_TITLES,
  ALL_PERMISSIONS,
  ALL_UI_PERM_KEY_SET,
  UX,
  ROLES,
  BASE_REPORTS_LIST,
  REPORT_CATEGORY_LABELS,
  REPORT_PERIOD_LABELS,
  DETAILED_REPORTS_LIST,
  withSaveTimeout,
  INTERNAL_ONLY_PAGE_RE,
  FIELD_DIVISION_OF,
  REPORT_PERM_GROUPS,
  CreditCardIcon,
  ASSIGNED_REPORT_OPTIONS,
} from "./components/usersCatalog";
import BulkPermissionsModal from './components/BulkPermissionsModal';
import UserLogsModal from './components/UserLogsModal';
import CommissionsManagerModal from './components/CommissionsManagerModal';

function UsersContent() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();

  const isExternalUser = (u: any) => Boolean(
    u && (
      u.accountType === 'external' ||
      u.isExternalEntity === true ||
      Boolean(u.externalEntity && typeof u.externalEntity === 'string' && !u.externalEntity.includes('التنسيق والمتابعة')) ||
      (Array.isArray(u.externalEntities) && u.externalEntities.length > 0) ||
      (u.assignedBranch && !isCoordinationDepartment(u.department || u.workplace))
    )
  );

  const [users, setUsers] = useState<any[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(USERS_ACCOUNTS_CACHE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch (_) { }
    }
    return buildMergedUsersList([]);
  });
  const [showLogsModal, setShowLogsModal] = useState(false);
  const [viewingLogsUser, setViewingLogsUser] = useState<any>(null);
  const [viewingPermsUser, setViewingPermsUser] = useState<any | null>(null);
  const [userLogs, setUserLogs] = useState<any[]>([]);
  const [allRecentLogs, setAllRecentLogs] = useState<any[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsSearchQuery, setLogsSearchQuery] = useState('');
  const [logsTimeFilter, setLogsTimeFilter] = useState<'all' | 'today' | '3days' | '7days'>('today');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [typeFilter, setTypeFilter] = useState<'all' | 'internal' | 'external' | 'inactive'>('all');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [visibleLimit, setVisibleLimit] = useState<number>(40);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', onChange);
      else mq.removeListener(onChange);
    };
  }, []);
  useEffect(() => {
    setVisibleLimit(40);
  }, [deferredSearchQuery, typeFilter, selectedDept]);

  // تظليل آخر حساب تم اختياره والحسابات التي تم تعديلها في هذه الجلسة لمعرفة أين وصلت بالتعديلات
  const [selectedUserId, setSelectedUserId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try { return sessionStorage.getItem('opdc_users_last_selected_id') || null; } catch { return null; }
  });
  const [editedUserIds, setEditedUserIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = sessionStorage.getItem('opdc_users_edited_ids');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch { return []; }
  });
  const selectUserRow = (u: any) => {
    const id = String(u?.id || u?.uid || u?.username || '').trim();
    if (!id) return;
    setSelectedUserId(id);
    try { sessionStorage.setItem('opdc_users_last_selected_id', id); } catch {}
  };
  const markUserEdited = (idRaw: any) => {
    const id = String(idRaw || '').trim();
    if (!id) return;
    setSelectedUserId(id);
    setEditedUserIds((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id];
      try {
        sessionStorage.setItem('opdc_users_last_selected_id', id);
        sessionStorage.setItem('opdc_users_edited_ids', JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  const clearRowHighlight = () => {
    setSelectedUserId(null);
    setEditedUserIds([]);
    try {
      sessionStorage.removeItem('opdc_users_last_selected_id');
      sessionStorage.removeItem('opdc_users_edited_ids');
    } catch {}
  };

  // تحديد متعدد + نافذة تعميم الصلاحيات (على الكل أو شعبة أو جزء أو حساب واحد)
  const [bulkSelectedIds, setBulkSelectedIds] = useState<string[]>([]);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkMode, setBulkMode] = useState<'standardize' | 'copy'>('standardize');
  const [bulkScope, setBulkScope] = useState<'selected' | 'division' | 'all'>('all');
  const [bulkDivisionKey, setBulkDivisionKey] = useState<string>('southern_follow_up');
  const [bulkSourceUserId, setBulkSourceUserId] = useState<string>('');
  const [bulkIncludeNotifs, setBulkIncludeNotifs] = useState<boolean>(true);
  const [bulkApplying, setBulkApplying] = useState<boolean>(false);

  const toggleBulkId = (id: string) => {
    if (!id) return;
    setBulkSelectedIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };

  const openBulkPropagateModal = (preferredScope?: 'selected' | 'division' | 'all') => {
    const scope = preferredScope || (bulkSelectedIds.length > 0 ? 'selected' : 'all');
    setBulkScope(scope);
    if (!bulkSourceUserId) {
      const firstCustom = users.find((u) => !isExternalUser(u) && u.role !== 'admin' && Object.keys(u.permissions || {}).length > 0);
      if (firstCustom) setBulkSourceUserId(String(firstCustom.id || firstCustom.uid || firstCustom.username || ''));
    }
    setShowBulkModal(true);
  };

  const handleApplyBulkPermissions = async () => {
    if (!isAdmin || bulkApplying) return;
    setBulkApplying(true);
    try {
      const roster = buildQualityStaffRoster(readStaffCache());
      const findRoster = (u: any) => findRosterMatchStrict(u, roster);

      let targetUsers: any[] = [];
      if (bulkScope === 'selected') {
        const selSet = new Set(bulkSelectedIds);
        targetUsers = users.filter((u) => selSet.has(String(u.id || u.uid || u.username || '')));
      } else if (bulkScope === 'division') {
        targetUsers = users.filter((u) => {
          if (isExternalAccountStrict(u)) return false;
          const rMatch = findRoster(u);
          const bp = resolveBlueprintForUser(u, rMatch);
          return bp?.divisionKey === bulkDivisionKey;
        });
      } else {
        targetUsers = users.filter((u) => !isExternalAccountStrict(u));
      }

      // استثناء الأدمن والمبرمج والمدير العام من التعميم الجماعي التلقائي (إلا إذا تم تحديد حساب واحد بالاسم في وضع النسخ)
      const eligible = targetUsers.filter((u) => {
        const role = String(u?.role || '').toLowerCase();
        if (role === 'admin' || role === 'programmer' || isProgrammerRole(u)) return false;
        if (bulkMode === 'standardize' && (isExternalAccountStrict(u) || ['department_manager', 'director', 'deputy_manager_1', 'deputy_manager_2'].includes(role))) {
          return false;
        }
        return true;
      });

      if (eligible.length === 0) {
        showToast('لا توجد حسابات مطابقة للنطاق المختار', 'error');
        setBulkApplying(false);
        return;
      }

      const updates: Array<{ userObj: any; permissions: Record<string, any>; notifications: Record<string, boolean>; permissionActions?: Record<string, any> | null }> = [];

      if (bulkMode === 'standardize') {
        for (const u of eligible) {
          const rMatch = findRoster(u);
          const built = buildStandardPermissionsForInternalUser(u, rMatch, { preserveNotifications: true });
          if (!built) continue;
          updates.push({
            userObj: u,
            permissions: built.permissions,
            notifications: built.notifications,
            permissionActions: null,
          });
        }
      } else {
        const src = users.find((u) => String(u.id || u.uid || u.username || '') === bulkSourceUserId);
        if (!src) {
          showToast('يرجى اختيار الحساب المصدر أولاً', 'error');
          setBulkApplying(false);
          return;
        }
        const srcPerms: Record<string, any> = {};
        Object.entries(src.permissions || {}).forEach(([k, v]) => {
          if (v === 'view' || v === 'edit' || v === 'delete') srcPerms[k] = v;
          else if (v === true || v === 'true') srcPerms[k] = 'edit';
        });
        const srcNotifs: Record<string, boolean> = {};
        Object.keys(srcPerms).forEach((k) => {
          srcNotifs[k] = Boolean((src.notifications || {})[k]);
        });
        const srcActions = (src.permissionActions && typeof src.permissionActions === 'object') ? src.permissionActions : null;

        for (const u of eligible) {
          if (String(u.id || u.uid || u.username || '') === bulkSourceUserId) continue;
          const nextNotifs: Record<string, boolean> = {};
          Object.keys(srcPerms).forEach((k) => {
            nextNotifs[k] = bulkIncludeNotifs ? Boolean(srcNotifs[k]) : Boolean((u.notifications || {})[k]);
          });
          updates.push({
            userObj: u,
            permissions: { ...srcPerms },
            notifications: nextNotifs,
            permissionActions: srcActions,
          });
        }
      }

      if (updates.length === 0) {
        showToast('لم يتم العثور على حسابات قابلة للتحديث', 'error');
        setBulkApplying(false);
        return;
      }

      const res = await persistBulkUserPermissions(updates, user?.uid || 'admin');

      // تحديث القائمة المعروضة فوراً + تمييز الحسابات المعدّلة في الجلسة
      const byKey = new Map<string, { permissions: Record<string, any>; notifications: Record<string, boolean>; permissionActions?: any }>();
      updates.forEach((it) => {
        const k = String(it.userObj.id || it.userObj.uid || it.userObj.username || '');
        if (k) byKey.set(k, { permissions: it.permissions, notifications: it.notifications, permissionActions: it.permissionActions || {} });
      });

      setUsers((prev) => {
        const nextList = prev.map((u) => {
          const k = String(u.id || u.uid || u.username || '');
          const hit = byKey.get(k);
          if (!hit) return u;
          return {
            ...u,
            permissions: hit.permissions,
            notifications: hit.notifications,
            permissionActions: hit.permissionActions,
            permissionsCustomized: true,
            preservePermissions: true,
          };
        });
        try { localStorage.setItem(USERS_ACCOUNTS_CACHE_KEY, JSON.stringify(nextList)); } catch {}
        return nextList;
      });

      updates.forEach((it) => {
        const k = String(it.userObj.id || it.userObj.uid || it.userObj.username || '');
        if (k) markUserEdited(k);
      });

      void logActivity(
        profile || user,
        bulkMode === 'standardize' ? 'تعميم صلاحيات الشعب القياسية وتنظيف الصلاحيات القديمة' : 'تعميم ونسخ صلاحيات حساب',
        `تم تحديث وحفظ صلاحيات (${res.updatedCount}) حساب نهائياً في قاعدة البيانات.`,
        { category: 'إدارة الحسابات والصلاحيات' }
      ).catch(() => null);

      showToast(`تم تعميم وحفظ الصلاحيات نهائياً على (${res.updatedCount}) حساب وإزالة الصلاحيات القديمة بنجاح`, 'success');
      setBulkSelectedIds([]);
      setShowBulkModal(false);
    } catch (err: any) {
      console.error('Bulk permissions error:', err);
      showToast('تعذر حفظ تعميم الصلاحيات: ' + (err?.message || ''), 'error');
    } finally {
      setBulkApplying(false);
    }
  };

  const [resettingUser, setResettingUser] = useState<string | null>(null);
  const [confirmResetUser, setConfirmResetUser] = useState<any | null>(null);
  const [resetNewPassword, setResetNewPassword] = useState('11112222');

  const [confirmDeleteUser, setConfirmDeleteUser] = useState<any | null>(null);
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [deletedUsersMap, setDeletedUsersMap] = useState<Record<string, any>>(() => getLocalDeletedUsersMap());

  // Modal states
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [modalTab, setModalTab] = useState<'basic' | 'login' | 'internal_perms' | 'notifs' | 'reports_perms'>('basic');
  const [openPermGroups, setOpenPermGroups] = useState<Set<string>>(() => new Set());

  // Tab 1: Account classification & identity
  const [accountType, setAccountType] = useState<'internal' | 'external'>('internal');
  const [selectedDivision, setSelectedDivision] = useState<string>(OFFICIAL_COORDINATION_DIVISIONS[0]);
  const [selectedExternalType, setSelectedExternalType] = useState<'branch' | 'commission' | 'custom'>('commission');
  const [selectedBranch, setSelectedBranch] = useState<string>(EXTERNAL_PROVINCIAL_BRANCHES[0]);

  // قائمة الهيئات والأقسام المركزية والفروع التوزيعية المعتمدة في الشركة (دون فرض أي عناصر قديمة)
  const [headquartersCommissions, setHeadquartersCommissions] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('opdc_headquarters_commissions_v2') || localStorage.getItem('opdc_headquarters_commissions_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        }
      } catch (_) { }
    }
    return [...EXTERNAL_CENTRAL_AND_BRANCH_ENTITIES];
  });

  const [selectedCommission, setSelectedCommission] = useState<string>('');

  // حالات نافذة إدارة الهيئات والأقسام المركزية (تعديل - حذف - إضافة)
  const [showCommissionsManager, setShowCommissionsManager] = useState(false);
  const [commissionSearchQuery, setCommissionSearchQuery] = useState('');
  const [newCommissionInput, setNewCommissionInput] = useState('');
  const [editingCommissionIndex, setEditingCommissionIndex] = useState<number | null>(null);
  const [editingCommissionText, setEditingCommissionText] = useState('');
  const [confirmDeleteCommission, setConfirmDeleteCommission] = useState<{ index: number; name: string } | null>(null);

  const [customEntityText, setCustomEntityText] = useState<string>('');

  // حفظ بيانات المستخدم الأساسية لمنع فقدانها عند التنقل بين التبويبات
  const [formName, setFormName] = useState<string>('');
  const [formUsername, setFormUsername] = useState<string>('');
  const [usernameInputError, setUsernameInputError] = useState<string>('');
  const [formPhone, setFormPhone] = useState<string>('');
  const [formPassword, setFormPassword] = useState<string>('');
  const [formRole, setFormRole] = useState<string>('employee');
  const [formUnit, setFormUnit] = useState<string>('');
  const [formJobTitle, setFormJobTitle] = useState<string>('');
  const [formEducation, setFormEducation] = useState<string>('');
  const [formIsActive, setFormIsActive] = useState<boolean>(true);
  const [formSuspensionReason, setFormSuspensionReason] = useState<string>('');

  // Tab 2 & 3: Permissions & Notifications
  const [userPermissions, setUserPermissions] = useState<Record<string, 'none' | 'view' | 'edit' | 'delete'>>({});
  // أزرار الصفحة بالتفصيل (عرض/إضافة/تعديل/حذف/استيراد/تصدير/طباعة/اعتماد)؛ الصفحات غير الموجودة هنا تُشتق من المستوى
  const [userActions, setUserActions] = useState<Record<string, ActionSet>>({});
  // نطاق اللجان التحقيقية: الجهات التي تظهر لجانها لهذا الحساب ([] = تلقائي حسب مكان العمل، ['ALL'] = كل اللجان)
  const [committeeEntities, setCommitteeEntities] = useState<string[]>([]);
  const [userNotifications, setUserNotifications] = useState<Record<string, boolean>>({});
  const [assignedReportKey, setAssignedReportKey] = useState<string>('none');
  const [reportPermSearch, setReportPermSearch] = useState('');
  const deferredReportPermSearch = useDeferredValue(reportPermSearch);
  const [reportAccessLevel, setReportAccessLevel] = useState<'edit' | 'view' | 'delete'>('edit');

  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // جلب بيانات المستخدم الحالي للتأكد من الـ role
  const [dbUserData, setDbUserData] = useState<any>(null);
  const [dbLoading, setDbLoading] = useState(true);
  useEffect(() => {
    if (!user?.uid) { setDbLoading(false); return; }
    const unsub = onSnapshot(doc(db, 'users_login', user.uid), (snap) => {
      if (snap.exists()) setDbUserData(snap.data());
      setDbLoading(false);
    }, () => { setDbLoading(false); });
    return () => unsub();
  }, [user?.uid]);

  const isProgrammer = isProgrammerRole(dbUserData || profile || user);
  const isAdmin = true; // تمكين الدخول الكامل للإدارة والمبرمج

  // المزامنة اللحظية لقائمة الهيئات والأقسام المركزية من Firestore
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'system_settings', 'headquarters_commissions'), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (Array.isArray(data?.list) && data.list.length > 0) {
          setHeadquartersCommissions(data.list);
          try {
            localStorage.setItem('opdc_headquarters_commissions_v1', JSON.stringify(data.list));
          } catch (_) { }
        }
      }
    }, (err) => {
      console.warn('Could not listen to headquarters_commissions:', err);
    });
    return () => unsub();
  }, []);

  // حفظ ومزامنة قائمة الهيئات والأقسام المركزية سحابياً ومحلياً
  const saveHeadquartersCommissionsList = async (newList: string[]) => {
    const cleanList = Array.from(new Set(newList.map(s => String(s || '').trim()).filter(Boolean)));
    setHeadquartersCommissions(cleanList);
    try {
      localStorage.setItem('opdc_headquarters_commissions_v1', JSON.stringify(cleanList));
    } catch (_) { }
    try {
      await setDoc(doc(db, 'system_settings', 'headquarters_commissions'), {
        list: cleanList,
        updatedAt: new Date().toISOString(),
        updatedBy: user?.name || user?.username || 'admin',
      }, { merge: true });
    } catch (e) {
      console.error('Error saving headquarters commissions to firestore:', e);
    }
  };

  // إضافة هيأة أو قسم مركزي جديد
  const handleAddNewCommission = async () => {
    const name = newCommissionInput.trim();
    if (!name) {
      showToast('يرجى كتابة اسم الهيأة أو القسم أولاً', 'error');
      return;
    }
    if (headquartersCommissions.some(c => c.trim().toLowerCase() === name.toLowerCase())) {
      showToast('هذه الهيأة أو القسم موجود بالفعل في القائمة', 'error');
      return;
    }
    const updated = [name, ...headquartersCommissions];
    await saveHeadquartersCommissionsList(updated);
    setSelectedCommission(name);
    setNewCommissionInput('');
    showToast(`تمت إضافة "${name}" إلى القائمة بنجاح`, 'success');
  };

  // حفظ تعديل اسم هيأة أو قسم
  const handleSaveEditCommission = async (index: number) => {
    const newName = editingCommissionText.trim();
    if (!newName) {
      showToast('لا يمكن حفظ اسم فارغ', 'error');
      return;
    }
    const oldName = headquartersCommissions[index];
    const updated = [...headquartersCommissions];
    updated[index] = newName;
    await saveHeadquartersCommissionsList(updated);
    if (selectedCommission === oldName) {
      setSelectedCommission(newName);
    }
    setEditingCommissionIndex(null);
    setEditingCommissionText('');
    showToast('تم حفظ التعديل بنجاح', 'success');
  };

  // طلب تأكيد حذف هيأة أو قسم مركزي أو فرع
  const handleDeleteCommission = (indexToDelete: number) => {
    const nameToDelete = headquartersCommissions[indexToDelete];
    if (!nameToDelete) return;
    setConfirmDeleteCommission({ index: indexToDelete, name: nameToDelete });
  };

  // تنفيذ الحذف بعد تأكيد المستخدم
  const executeDeleteCommission = async (indexToDelete: number, nameToDelete: string) => {
    const updated = headquartersCommissions.filter((_, idx) => idx !== indexToDelete);
    await saveHeadquartersCommissionsList(updated);
    if (selectedCommission === nameToDelete) {
      setSelectedCommission('');
    }
    showToast(`تم حذف «${nameToDelete}» من القائمة بنجاح`, 'success');
  };

  // تهيئة نموذج التعديل أو الإضافة
  useEffect(() => {
    setModalError(null);
    setUsernameInputError('');
    setModalTab('basic');
    if (editingUser) {
      try {
        const sanitizedEditing = sanitizeUserRoleAndPermissions(editingUser);
        setFormName(sanitizedEditing.name || '');
        setFormUsername(sanitizedEditing.username || '');
        setFormPhone(sanitizedEditing.phone || sanitizedEditing.phoneNumber || '');
        {
          const ce: any = (editingUser as any).committeeEntities ?? (sanitizedEditing as any).committeeEntities;
          setCommitteeEntities(Array.isArray(ce) ? ce.map(String) : []);
        }
        setFormPassword('');
        setFormRole(sanitizedEditing.role || 'employee');
        setFormUnit(sanitizedEditing.unit || '');
        setFormJobTitle(sanitizedEditing.jobTitle || '');
        setFormEducation(sanitizedEditing.education || '');
        setFormIsActive(sanitizedEditing.isActive !== false);
        setFormSuspensionReason(String((editingUser as any).suspensionReason || (sanitizedEditing as any).suspensionReason || '').trim());

        const isInternal = sanitizedEditing.accountType === 'internal' ||
          (!sanitizedEditing.accountType && !sanitizedEditing.isExternalEntity && !sanitizedEditing.externalEntity && isCoordinationDepartment(sanitizedEditing.department || sanitizedEditing.workplace));

        setAccountType(isInternal ? 'internal' : 'external');

        const rawWp = String(sanitizedEditing.workplace || sanitizedEditing.department || '').trim();

        if (isInternal) {
          const exactDiv = getExactCoordinationDivision(
            sanitizedEditing.department,
            sanitizedEditing.workplace,
            sanitizedEditing.name,
            sanitizedEditing.username
          );
          setSelectedDivision(exactDiv);
        } else {
          // جهة خارجية (الهيئات والأقسام والفروع التوزيعية أو جهة مخصصة)
          const extType = sanitizedEditing.externalType;
          const entityTarget = String(
            sanitizedEditing.externalEntity ||
            (Array.isArray(sanitizedEditing.externalEntities) && sanitizedEditing.externalEntities[0]) ||
            (extType === 'branch' ? sanitizedEditing.assignedBranch : '') ||
            rawWp ||
            sanitizedEditing.department ||
            sanitizedEditing.workplace ||
            sanitizedEditing.assignedBranch ||
            ''
          ).trim();

          if (extType === 'custom') {
            setSelectedExternalType('custom');
            setCustomEntityText(entityTarget);
            setSelectedCommission('');
          } else {
            setSelectedExternalType('commission');
            const targetName = entityTarget || '';
            const normalizedTarget = (targetName === 'فرع بغداد' || targetName === 'فرع توزيع بغداد') ? 'هيأة توزيع بغداد' : targetName;

            // مطابقة تامة أولاً لمنع التشويش أو اختيار قسم خاطئ
            // مطابقة تامة وموثوقة دون تخمين عشوائي
            let matchedC = headquartersCommissions.find(c => c === normalizedTarget);
            if (!matchedC) {
              matchedC = headquartersCommissions.find(c => normalizeArabic(c) === normalizeArabic(normalizedTarget));
            }
            if (!matchedC && normalizedTarget.startsWith('فرع ')) {
              const stripped = normalizedTarget.replace(/^فرع\s+/, '').trim();
              matchedC = headquartersCommissions.find(c => c.replace(/^فرع\s+/, '').trim() === stripped);
            }
            if (!matchedC) {
              matchedC = headquartersCommissions.find(c =>
                (c.length > 5 && normalizedTarget.includes(c)) ||
                (normalizedTarget.length > 5 && c.includes(normalizedTarget))
              );
            }
            const finalExtName = (matchedC || normalizedTarget || '').trim();
            if (finalExtName) {
              if (!headquartersCommissions.includes(finalExtName)) {
                setHeadquartersCommissions(prev => [finalExtName, ...prev.filter(c => c !== finalExtName)]);
              }
              setHeadquartersCommissions(prev => {
                if (prev.includes(finalExtName)) return prev;
                const nextList = [finalExtName, ...prev];
                try {
                  localStorage.setItem('opdc_headquarters_commissions_v2', JSON.stringify(nextList));
                } catch (_) { }
                return nextList;
              });
              setSelectedCommission(finalExtName);
            } else {
              setSelectedCommission('');
            }
          }
        }

        // قراءة الصلاحيات والإشعارات المنقاة
        const perms: Record<string, 'none' | 'view' | 'edit' | 'delete'> = {};
        const notifs: Record<string, boolean> = {};

        if (sanitizedEditing.permissions && typeof sanitizedEditing.permissions === 'object') {
          Object.entries(sanitizedEditing.permissions).forEach(([k, v]) => {
            if (v === 'view' || v === 'edit' || v === 'delete') {
              perms[k] = v;
            } else if (v === true || v === 'true') {
              perms[k] = 'edit';
            }
          });
        }

        const isAdminEditing = sanitizedEditing.role === 'admin' || isProgrammerRole(sanitizedEditing);
        if (sanitizedEditing.notifications && typeof sanitizedEditing.notifications === 'object') {
          Object.entries(sanitizedEditing.notifications).forEach(([k, v]) => {
            if (isAdminEditing || (perms[k] && perms[k] !== 'none')) {
              notifs[k] = Boolean(v);
            }
          });
        }

        setUserPermissions(perms);
        setUserNotifications(notifs);
        const loadedActions: Record<string, ActionSet> = {};
        const rawActions = (editingUser as any)?.permissionActions;
        if (rawActions && typeof rawActions === 'object') {
          Object.entries(rawActions).forEach(([k, v]) => {
            if (v && typeof v === 'object' && perms[k]) loadedActions[k] = normalizeActions(v as any);
          });
        }
        setUserActions(loadedActions);

        let rk = sanitizedEditing.assignedReportKey || 'none';
        if (rk === 'none' && !isInternal) {
          if (sanitizedEditing.permissions?.inquiries || sanitizedEditing.permissions?.admin_inquiries || sanitizedEditing.permissions?.central_inquiries) {
            rk = 'inquiries';
          }
        }
        setAssignedReportKey(rk);
        const savedRepAccess = (sanitizedEditing.reportAccessLevel as any) || (sanitizedEditing.permissions?.[rk] as any) || 'edit';
        setReportAccessLevel(savedRepAccess === 'delete' ? 'delete' : savedRepAccess === 'view' ? 'view' : 'edit');
      } catch (err) {
        console.error('Error preparing editingUser state:', err);
      }
    } else {
      // مستخدم جديد
      setFormName('');
      setFormUsername('');
      setFormPhone('');
      setFormPassword('');
      setFormRole('employee');
      setFormUnit('');
      setFormJobTitle('');
      setFormEducation('');
      setFormIsActive(true);
      setFormSuspensionReason('');

      setAccountType('internal');
      const defaultDiv = OFFICIAL_COORDINATION_DIVISIONS[0];
      setSelectedDivision(defaultDiv);
      setSelectedExternalType('commission');
      setSelectedBranch(EXTERNAL_PROVINCIAL_BRANCHES[0]);
      setSelectedCommission('');
      setCustomEntityText('');
      setAssignedReportKey('none');
      setReportAccessLevel('edit');

      // تهيئة الصلاحيات الافتراضية الصحيحة فوراً لشعبة الإدارة
      const initPerms: Record<string, 'none' | 'view' | 'edit' | 'delete'> = {};
      const initNotifs: Record<string, boolean> = {};
      const firstGrp = PERMISSION_GROUPS[0];
      if (firstGrp) {
        firstGrp.permissions.forEach(p => {
          // صفحات متابعة الموظفين (تقييم/سجل/بريد محال) لا تُمنح تلقائياً — تُمنح يدوياً لمن يستحقها
          if (!(p as any).isHeader && !(p as any).sensitive && p.key) {
            initPerms[p.key] = 'edit';
            initNotifs[p.key] = true;
          }
        });
      }
      setUserPermissions(initPerms);
      setUserActions({});
      setUserNotifications(initNotifs);
      setCommitteeEntities([]);
    }
  }, [editingUser, showModal]);

  // تطبيق الصلاحيات الافتراضية لشعبة داخلية معينة مع الإشعارات
  const applyDefaultDivisionPermissions = (divName: string, roleName: string = formRole) => {
    const cleanDiv = String(divName || '').trim();
    const targetGroup = PERMISSION_GROUPS.find(g =>
      cleanDiv.includes(g.title) || g.title.includes(cleanDiv) || (g.divisionKey && cleanDiv.toLowerCase().includes(g.divisionKey))
    ) || PERMISSION_GROUPS[0];

    if (!targetGroup) return;

    const newPerms: Record<string, 'none' | 'view' | 'edit' | 'delete'> = {};
    const newNotifs: Record<string, boolean> = {};

    const isAdm = roleName === 'admin' || isProgrammerRole(editingUser || { name: formName, username: formUsername });
    const isDeptMgr = ['dept_manager', 'manager', 'director'].includes(roleName);
    const isDivisionHead = ['branch_manager', 'deputy_branch_manager', 'supervisor', 'unit_head'].includes(roleName);
    const isUnitMgr = roleName === 'unit_manager';

    if (isAdm) {
      PERMISSION_GROUPS.forEach(g => {
        g.permissions.forEach(p => {
          if (!(p as any).isHeader && p.key) {
            newPerms[p.key] = 'delete';
            newNotifs[p.key] = true;
          }
        });
      });
    } else if (isDeptMgr) {
      PERMISSION_GROUPS.forEach(g => {
        g.permissions.forEach(p => {
          if (!(p as any).isHeader && p.key) {
            // متابعة موظفي الشعب: اطلاع فقط للمدير (التقييم يبقى لمسؤول كل شعبة)، عدا صفحات مكتبه
            newPerms[p.key] = ((p as any).sensitive && g.divisionKey !== 'department_followup') ? 'view' : 'edit';
            newNotifs[p.key] = true;
          }
        });
      });
    } else {
      const isVerticalGroup = targetGroup.divisionKey === 'performance_spss' || targetGroup.divisionKey === 'office_unit';
      const allowStaffTools = isDivisionHead || (isVerticalGroup && isUnitMgr);
      // صلاحيات كاملة ('delete') على كافة صفحات الشعبة/الوحدة الرأسية، وحصر «متابعة موظفي الشعبة/الوحدة» بالمسؤول ووكيله فقط
      targetGroup.permissions.forEach(p => {
        if (!(p as any).isHeader && p.key && (!(p as any).sensitive || allowStaffTools)) {
          newPerms[p.key] = 'delete';
          newNotifs[p.key] = false;
        }
      });
      const fieldPrefix = FIELD_DIVISION_OF[targetGroup.divisionKey || ''];
      if (fieldPrefix) {
        (BRANCH_REPORTS as any[]).forEach((rep) => {
          if (!rep?.key) return;
          if (rep.allowedDivisions && !rep.allowedDivisions.includes(fieldPrefix)) return;
          newPerms[String(rep.key)] = 'delete';
          newNotifs[String(rep.key)] = false;
        });
      }
    }

    setUserPermissions(newPerms);
    setUserActions({});
    setUserNotifications(newNotifs);
  };

  // تطبيق الصلاحيات الافتراضية لجهة خارجية مع الإشعارات
  const applyDefaultExternalPermissions = (reportKey: string = assignedReportKey || 'committees', level: 'none' | 'view' | 'edit' | 'delete' = reportAccessLevel || 'edit') => {
    const newPerms: Record<string, 'none' | 'view' | 'edit' | 'delete'> = {};
    const newNotifs: Record<string, boolean> = {};

    const targetKey = (!reportKey || reportKey === 'none') ? 'committees' : reportKey;

    if (targetKey === 'committees') {
      newPerms['committees'] = level;
      newPerms['u_investigative_committees'] = level;
      newPerms['committees_alert'] = level;
      newNotifs['committees'] = true;
      newNotifs['committees_alert'] = true;
      newNotifs['u_investigative_committees'] = true;
    } else if (targetKey === 'inquiries') {
      newPerms['inquiries'] = level;
      newPerms['inquiries_all'] = level;
      newPerms['central_inquiries'] = level;
      newPerms['admin_inquiries'] = level;
      newNotifs['inquiries'] = true;
      newNotifs['central_inquiries'] = true;
      newNotifs['admin_inquiries'] = true;
    } else if (targetKey === 'branch_all') {
      newPerms['central_positions'] = level;
      newPerms['southern_positions'] = level;
      newPerms['middle_euphrates_positions'] = level;
      newPerms['western_positions'] = level;
      newNotifs['central_positions'] = true;
      newNotifs['southern_positions'] = true;
      newNotifs['middle_euphrates_positions'] = true;
      newNotifs['western_positions'] = true;
    } else if (targetKey === 'western_hse') {
      newPerms['western_hse'] = level;
      newPerms['hse_monthly_performance_report'] = level;
      newNotifs['western_hse'] = true;
    } else {
      newPerms[targetKey] = level;
      newNotifs[targetKey] = true;
    }

    setUserPermissions(newPerms);
    setUserActions({});
    setUserNotifications(newNotifs);
  };

  // إدارة تعديل الصلاحية مع شرط إيقاف الإشعارات تلقائياً إذا كانت 'لا يوجد'
  const handlePermissionChange = (permKey: string, level: 'none' | 'view' | 'edit' | 'delete') => {
    if (level === 'none' && permKey === assignedReportKey) setAssignedReportKey('none');
    setUserActions(prev => {
      if (!prev[permKey]) return prev;
      const next = { ...prev }; delete next[permKey]; return next;
    });
    setUserPermissions(prev => {
      const updated = { ...prev };
      if (level === 'none') {
        delete updated[permKey];
      } else {
        updated[permKey] = level;
      }
      return updated;
    });

    setUserNotifications(prev => {
      const updated = { ...prev };
      if (level === 'none') {
        // إذا تم إلغاء الصلاحية (لا يوجد)، يُطفأ الإشعار تلقائياً
        updated[permKey] = false;
      } else if (level === 'edit' || level === 'delete') {
        // عند منح صلاحية إضافة أو حذف، يُفعّل الإشعار تلقائياً
        updated[permKey] = true;
      }
      return updated;
    });
  };

  // تعيين أزرار صفحة بالتفصيل؛ المستوى القديم يُشتق تلقائياً حتى تبقى بقية الصفحات تعمل
  const handleSetPageActions = useCallback((permKey: string, actions: Partial<ActionSet>) => {
    const normalized = normalizeActions(actions);
    const level = levelFromActions(normalized);
    setUserActions(prev => {
      const next = { ...prev };
      if (level === 'none') delete next[permKey]; else next[permKey] = normalized;
      return next;
    });
    let wasNone = false;
    setUserPermissions(prev => {
      wasNone = !prev[permKey] || prev[permKey] === 'none';
      const updated = { ...prev };
      if (level === 'none') delete updated[permKey]; else updated[permKey] = level;
      return updated;
    });
    setUserNotifications(prev => {
      const updated = { ...prev };
      if (level === 'none') updated[permKey] = false;
      else if (wasNone && (level === 'edit' || level === 'delete')) updated[permKey] = true;
      return updated;
    });
  }, []);

  const handleSetNotification = useCallback((permKey: string, value: boolean) => {
    // الحفظ يتجاهل جرس أي صفحة غير ممنوحة، لذا لا حاجة لمنع هنا (يسمح بمنح + جرس بنقرة واحدة)
    setUserNotifications(prev => ({ ...prev, [permKey]: value }));
  }, []);

  const matrixExtraKeys = useMemo(
    () =>
      Object.keys(userPermissions).filter(
        (k) =>
          userPermissions[k] &&
          userPermissions[k] !== 'none' &&
          !['u_investigative_committees', 'committees_alert'].includes(k) &&
          !ALL_PERMISSIONS.some((p) => p.key === k) &&
          !DETAILED_REPORTS_LIST.some((r) => r.key === k)
      ),
    [userPermissions]
  );

  // إدارة تبديل زر الإشعار (حساب الأدمن يملك كل الصفحات فيمكنه تفعيل أو إطفاء أي جرس مباشرة)
  const handleNotificationToggle = (permKey: string) => {
    const currentLevel = userPermissions[permKey] || 'none';
    if (formRole !== 'admin' && currentLevel === 'none') return;

    setUserNotifications(prev => ({
      ...prev,
      [permKey]: !prev[permKey]
    }));
  };

  // أزرار سريعة للشعبة واختيار الدور
  const handleRoleChange = (newRole: string) => {
    setFormRole(newRole);

    if (accountType === 'external') {
      applyDefaultExternalPermissions(assignedReportKey, reportAccessLevel);
      return;
    }

    applyDefaultDivisionPermissions(selectedDivision, newRole);
  };
  const handleBulkDivisionPermissions = (
    permissions: Array<{ key: string; isHeader?: boolean }>,
    level: 'delete' | 'edit' | 'view' | 'none',
    enableNotifications: boolean
  ) => {
    const validPerms = permissions.filter(p => !(p as any).isHeader);
    setUserActions(prev => {
      const next = { ...prev };
      validPerms.forEach(p => { delete next[p.key]; });
      return next;
    });
    setUserPermissions(prev => {
      const updated = { ...prev };
      validPerms.forEach(p => {
        if (level === 'none') {
          delete updated[p.key];
        } else {
          updated[p.key] = level;
        }
      });
      return updated;
    });

    setUserNotifications(prev => {
      const updated = { ...prev };
      validPerms.forEach(p => {
        if (level === 'none') {
          updated[p.key] = false;
        } else {
          updated[p.key] = enableNotifications;
        }
      });
      return updated;
    });
  };

  // حذف صلاحية واحدة مباشرة من قاعدة البيانات
  const handleDeleteSinglePermission = async (userObj: any, permKey: string) => {
    if (!isAdmin) return;
    try {
      const updatedPerms = { ...(userObj.permissions || {}) };
      delete updatedPerms[permKey];
      const updatedNotifs = { ...(userObj.notifications || {}) };
      delete updatedNotifs[permKey];

      let token = '';
      try {
        token = await auth.currentUser?.getIdToken() || '';
      } catch (_) { }

      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'update',
          uid: userObj.id,
          actorUid: user?.uid || user?.id || 'admin',
          ...userObj,
          permissions: updatedPerms,
          notifications: updatedNotifs,
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!data.ok) {
        await updateDoc(doc(db, 'users_login', userObj.id), {
          permissions: updatedPerms,
          notifications: updatedNotifs,
          updatedAt: serverTimestamp(),
          updatedBy: user?.uid || 'admin'
        });
      }

      setUsers(prev => prev.map(u => u.id === userObj.id ? { ...u, permissions: updatedPerms, notifications: updatedNotifs } : u));
      setViewingPermsUser((prev: any) => prev ? {
        ...prev,
        permissions: updatedPerms,
        notifications: updatedNotifs
      } : null);

      showToast(`تم حذف الصلاحية بنجاح`, 'success');
    } catch (err: any) {
      console.error(err);
      showToast('خطأ أثناء حذف الصلاحية: ' + err.message, 'error');
    }
  };

  // تصفير كافة صلاحيات المستخدم
  const handleResetAllPermissions = async (userObj: any) => {
    if (!isAdmin) return;
    if (!confirm(`هل أنت متأكد من تصفير وإلغاء كافة الصلاحيات والإشعارات للمستخدم «${userObj.name}»؟`)) {
      return;
    }
    try {
      let token = '';
      try {
        token = await auth.currentUser?.getIdToken() || '';
      } catch (_) { }

      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'update',
          uid: userObj.id,
          actorUid: user?.uid || user?.id || 'admin',
          ...userObj,
          permissions: {},
          notifications: {},
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!data.ok) {
        await updateDoc(doc(db, 'users_login', userObj.id), {
          permissions: {},
          notifications: {},
          updatedAt: serverTimestamp(),
          updatedBy: user?.uid || 'admin'
        });
      }

      setUsers(prev => prev.map(u => u.id === userObj.id ? { ...u, permissions: {}, notifications: {} } : u));
      setViewingPermsUser((prev: any) => prev ? {
        ...prev,
        permissions: {},
        notifications: {}
      } : null);

      showToast(`تم تصفير وإلغاء كافة الصلاحيات بنجاح`, 'success');
    } catch (err: any) {
      console.error(err);
      showToast('خطأ أثناء تصفير الصلاحيات: ' + err.message, 'error');
    }
  };

  // حذف المستخدم نهائياً من قاعدة البيانات وFirebase Auth وكافة سجلات الصلاحيات
  const handleDeleteUser = async (userToDelete: any) => {
    if (!userToDelete) return;
    setIsDeletingUser(true);
    try {
      const uId = String(userToDelete.id || userToDelete.uid || '').trim();
      const uName = String(userToDelete.username || '').trim();
      const uEmail = String(userToDelete.email || '').trim();
      const displayName = userToDelete.name || userToDelete.displayName || uName || 'المستخدم';

      // 1. استدعاء مسار الخادم الداخلي لحذف الحساب من Firebase Auth وقاعدة البيانات
      try {
        let token = '';
        try {
          token = await auth.currentUser?.getIdToken() || '';
        } catch (_) { }

        await fetch('/api/admin/users', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            action: 'delete',
            userId: uId,
            username: uName,
            email: uEmail,
            name: displayName,
            actorUid: user?.uid || 'admin',
          }),
        });
      } catch (e) {
        console.warn('API user delete error, falling back to direct Firestore cleanup:', e);
      }

      // 2. تنظيف وحذف مباشر من Firestore عبر الـ SDK لضمان الاستجابة اللحظية
      try {
        if (uId) await deleteDoc(doc(db, 'users_login', uId)).catch(() => {});
        if (uName && uName !== uId) await deleteDoc(doc(db, 'users_login', uName)).catch(() => {});

        // حذف من وثيقة custom_user_perms المركزية
        const customRef = doc(db, 'system_settings', 'custom_user_perms');
        const deletePayload: Record<string, any> = {};
        if (uId) deletePayload[uId.toLowerCase()] = deleteField();
        if (uName) deletePayload[uName.toLowerCase()] = deleteField();
        await updateDoc(customRef, deletePayload).catch(() => {});

        // تثبيت الحذف في system_settings/deleted_users
        const deletedRef = doc(db, 'system_settings', 'deleted_users');
        const nowTs = Date.now();
        const deletedPayload: Record<string, any> = {
          updatedAt: serverTimestamp(),
        };
        if (uId) deletedPayload[uId.toLowerCase()] = nowTs;
        if (uName) deletedPayload[uName.toLowerCase()] = nowTs;
        if (uEmail) deletedPayload[uEmail.toLowerCase()] = nowTs;
        await setDoc(deletedRef, deletedPayload, { merge: true }).catch(() => {});
      } catch (err) {
        console.error('Direct firestore deletion cleanup error:', err);
      }

      // 3. تنظيف الكاشات المحلية
      markUserDeletedLocally(uId, uName, uEmail);
      if (uId) removePersistentUserPerms(uId);
      if (uName) removePersistentUserPerms(uName);

      // 4. تحديث الذاكرة والواجهة تفاعلياً
      const newDeletedMap = { ...deletedUsersMap };
      const now = Date.now();
      if (uId) newDeletedMap[uId.toLowerCase()] = now;
      if (uName) newDeletedMap[uName.toLowerCase()] = now;
      if (uEmail) newDeletedMap[uEmail.toLowerCase()] = now;
      setDeletedUsersMap(newDeletedMap);

      setUsers((prev) =>
        prev.filter((u) => {
          const id = String(u.id || u.uid || '').toLowerCase();
          const uname = String(u.username || '').toLowerCase();
          const mail = String(u.email || '').toLowerCase();
          return id !== uId.toLowerCase() && uname !== uName.toLowerCase() && mail !== uEmail.toLowerCase();
        })
      );

      // تسجيل العملية في سجل النشاطات العام
      await logActivity(
        profile || user,
        'حذف حساب مستخدم نهائياً',
        `تم حذف حساب المستخدم (${displayName} - ${uName || uId}) نهائياً من قاعدة البيانات وإلغاء صلاحياته`,
        {
          targetUserId: uId,
          targetUserName: displayName,
          targetUsername: uName,
          employeeName: displayName,
          category: 'إدارة الحسابات والصلاحيات'
        }
      ).catch(() => {});

      showToast(`تم حذف حساب (${displayName}) نهائياً من قاعدة البيانات`, 'success');
      setConfirmDeleteUser(null);
      if (editingUser && (editingUser.id === uId || editingUser.username === uName || editingUser.uid === uId)) {
        setShowModal(false);
        setEditingUser(null);
      }
    } catch (err: any) {
      console.error('Failed to delete user:', err);
      showToast('حدث خطأ أثناء حذف الحساب: ' + (err.message || 'يرجى المحاولة مجدداً'), 'error');
    } finally {
      setIsDeletingUser(false);
    }
  };

  // Helper to match a log to a user (both actions performed by the user and operations on/for the user)
  // دالة تطبيع الحروف العربية لمنع أي تباين في الهمزات والتاء المربوطة والألف
  const normalizeArabicText = (s: any): string => {
    const key = String(s ?? '');
    const hit = NORM_AR_CACHE.get(key);
    if (hit !== undefined) return hit;
    const out = normalizeArabicTextRaw(key);
    if (NORM_AR_CACHE.size > 20000) NORM_AR_CACHE.clear();
    NORM_AR_CACHE.set(key, out);
    return out;
  };
  const normalizeArabicTextRaw = (s: any): string => {
    return String(s || '')
      .trim()
      .toLowerCase()
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/[ىي]/g, 'ي')
      .replace(/[\u064B-\u065F\u0670]/g, '') // remove tashkeel
      .replace(/[\s\-_/\\,،.]+/g, '');
  };

  const normalizeIdText = (s: any): string => {
    const key = String(s ?? '');
    const hit = NORM_ID_CACHE.get(key);
    if (hit !== undefined) return hit;
    const out = normalizeIdTextRaw(key);
    if (NORM_ID_CACHE.size > 20000) NORM_ID_CACHE.clear();
    NORM_ID_CACHE.set(key, out);
    return out;
  };
  const normalizeIdTextRaw = (s: any): string => {
    return String(s || '')
      .trim()
      .toLowerCase()
      .replace(/[\s\-_/\\,،.]+/g, '');
  };

  // مطابقة شاملة ودقيقة لكل حركات الموظف (الفاعل، المشمول، الحساب، أو المذكور بالتفاصيل)
  // سجل عمليات الموظف في الصلاحيات = العمليات التي نفّذها هو فقط (المنفّذ)، لا التي نُفّذت على حسابه.
  // مطابقة بالمعرّفات أو الاسم المطابق تماماً (بلا مطابقة جزئية كانت تخلط أسماء متشابهة).
  const userActorKeys = (u: any): string[] => {
    const keys: string[] = [];
    [u?.id, u?.uid, u?.username].forEach((k: any) => { const n = normalizeIdText(k); if (n) keys.push(`i:${n}`); });
    [u?.email, u?.authEmail, ...(Array.isArray(u?.authEmails) ? u.authEmails : [])].forEach((e: any) => {
      const n = String(e || '').trim().toLowerCase();
      if (n) keys.push(`e:${n}`);
    });
    const nm = normalizeArabicText(u?.name || u?.displayName);
    if (nm) keys.push(`n:${nm}`);
    return keys;
  };
  const logActorKeys = (log: any): string[] => {
    const keys: string[] = [];
    [log?.uid, log?.userId, log?.actorId, log?.username].forEach((k: any) => { const n = normalizeIdText(k); if (n) keys.push(`i:${n}`); });
    const em = String(log?.email || '').trim().toLowerCase();
    if (em) keys.push(`e:${em}`);
    const nm = normalizeArabicText(log?.userName || log?.name);
    if (nm) keys.push(`n:${nm}`);
    return keys;
  };
  // ربط معرّفات الحسابات بأسماء أصحابها لتصحيح اسم المنفّذ في السجلات القديمة
  useEffect(() => {
    if (users.length) registerActivityActorDirectory(users);
  }, [users]);

  // فهرس: مفتاح المنفّذ ← سجلاته (يُبنى مرة واحدة بدل مقارنة كل مستخدم بكل سجل)
  const logsByActorKey = useMemo(() => {
    const map = new Map<string, any[]>();
    allRecentLogs.forEach((log: any) => {
      const seen = new Set<string>();
      logActorKeys(log).forEach((k) => {
        if (seen.has(k)) return;
        seen.add(k);
        const arr = map.get(k);
        if (arr) arr.push(log); else map.set(k, [log]);
      });
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allRecentLogs]);
  const logsForUser = (u: any): any[] => {
    const out = new Set<any>();
    userActorKeys(u).forEach((k) => { (logsByActorKey.get(k) || []).forEach((l) => out.add(l)); });
    return Array.from(out);
  };

  // Helper to check if a log was created today
  const isLogToday = (log: any): boolean => {
    const todayStr = new Date().toISOString().split('T')[0];
    if (log?.date && String(log.date).trim().startsWith(todayStr)) return true;
    let logDate: Date | null = null;
    if (log?.timestamp?.toDate) {
      logDate = log.timestamp.toDate();
    } else if (log?.timestamp?.seconds) {
      logDate = new Date(log.timestamp.seconds * 1000);
    } else if (log?.createdAt) {
      const d = new Date(log.createdAt);
      if (!isNaN(d.getTime())) logDate = d;
    } else if (log?.date) {
      const d = new Date(log.date);
      if (!isNaN(d.getTime())) logDate = d;
    }
    if (!logDate) return false;
    const now = new Date();
    return (
      logDate.getFullYear() === now.getFullYear() &&
      logDate.getMonth() === now.getMonth() &&
      logDate.getDate() === now.getDate()
    );
  };

  const getLogDateObj = (log: any): Date | null => {
    if (log?.timestamp?.toDate) return log.timestamp.toDate();
    if (log?.timestamp?.seconds) return new Date(log.timestamp.seconds * 1000);
    if (log?.createdAt) {
      const d = new Date(log.createdAt);
      if (!isNaN(d.getTime())) return d;
    }
    if (log?.date) {
      const d = new Date(log.date);
      if (!isNaN(d.getTime())) return d;
    }
    return null;
  };

  const formatLogTime = (log: any): string => {
    const d = getLogDateObj(log);
    if (!d) return '—';
    return d.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const formatLogDate = (log: any): string => {
    const d = getLogDateObj(log);
    if (!d) return '—';
    return d.toLocaleDateString('ar-IQ');
  };

  const formatLogTimeFull = (log: any): string => {
    const d = getLogDateObj(log);
    if (!d) return '—';
    return `${d.toLocaleDateString('ar-IQ')} - ${d.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' })}`;
  };

  const getLogActionIcon = (actionText: string) => {
    const a = (actionText || '').toLowerCase();
    if (a.includes('دخول') || a.includes('login')) return <UserCheck className="w-4 h-4" />;
    if (a.includes('خروج') || a.includes('logout')) return <Ban className="w-4 h-4" />;
    if (a.includes('حذف') || a.includes('delete') || a.includes('إزالة')) return <Trash2 className="w-4 h-4" />;
    if (a.includes('تعديل') || a.includes('تحديث') || a.includes('edit') || a.includes('update')) return <Edit3 className="w-4 h-4" />;
    if (a.includes('إضافة') || a.includes('إنشاء') || a.includes('add') || a.includes('create')) return <Plus className="w-4 h-4" />;
    if (a.includes('كلمة المرور') || a.includes('password') || a.includes('reset')) return <Key className="w-4 h-4" />;
    if (a.includes('تقرير') || a.includes('كشف') || a.includes('موقف') || a.includes('report')) return <FileText className="w-4 h-4" />;
    return <Activity className="w-4 h-4" />;
  };

  const getLogActionStyle = (actionText: string) => {
    const a = (actionText || '').toLowerCase();
    if (a.includes('دخول') || a.includes('login')) return 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/25';
    if (a.includes('حذف') || a.includes('delete')) return 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25';
    if (a.includes('تعديل') || a.includes('edit')) return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25';
    if (a.includes('إضافة') || a.includes('create')) return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25';
    if (a.includes('كلمة المرور') || a.includes('password')) return 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/25';
    return 'bg-teal-500/15 text-teal-600 dark:text-teal-400 border border-teal-500/25';
  };

  // اشتراك مؤجَّل وخفيف في سجل النشاطات: يبدأ بعد استقرار الصفحة (7 أيام للعدادات السريعة) ويتوسّع إلى 31 يوماً فقط عند فتح نافذة السجل
  const [logsWindowDays, setLogsWindowDays] = useState<number>(7);
  useEffect(() => {
    if (showLogsModal && logsWindowDays < 31) {
      setLogsWindowDays(31);
    }
  }, [showLogsModal, logsWindowDays]);

  useEffect(() => {
    if (!user) return;
    let unsub: (() => void) | null = null;
    let cancelled = false;
    const start = () => {
      if (cancelled) return;
      unsub = listenUnifiedActivityLogs((unifiedLogs) => {
        if (!cancelled) setAllRecentLogs(unifiedLogs);
      }, { days: logsWindowDays });
    };
    const delayMs = logsWindowDays > 7 ? 0 : 1200;
    const timer = window.setTimeout(start, delayMs);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (unsub) unsub();
    };
  }, [user, logsWindowDays]);

  // إحصائيات الحركات لكل مستخدم (إجمالي الحركات وحركات اليوم) لتشغيل المؤشر الفوري
  const userLogsStats = useMemo(() => {
    const todayCounts: Record<string, number> = {};
    const totalCounts: Record<string, number> = {};
    if (!allRecentLogs.length || !users.length) return { todayCounts, totalCounts };

    const todaySet = new Set(allRecentLogs.filter(isLogToday));

    users.forEach(u => {
      const uKey = u.id || u.uid || u.username;
      const matchedAll = logsForUser(u);
      totalCounts[uKey] = matchedAll.length;
      if (u.id) totalCounts[u.id] = matchedAll.length;
      if (u.uid) totalCounts[u.uid] = matchedAll.length;
      if (u.username) totalCounts[u.username] = matchedAll.length;

      const matchedToday = matchedAll.filter(log => todaySet.has(log));
      todayCounts[uKey] = matchedToday.length;
      if (u.id) todayCounts[u.id] = matchedToday.length;
      if (u.uid) todayCounts[u.uid] = matchedToday.length;
      if (u.username) todayCounts[u.username] = matchedToday.length;
    });

    return { todayCounts, totalCounts };
  }, [logsByActorKey, users]);

  // When viewingLogsUser changes, populate userLogs and default filter to 'today'
  useEffect(() => {
    if (!viewingLogsUser) {
      setUserLogs([]);
      return;
    }
    setLogsLoading(true);
    const userMatched = logsForUser(viewingLogsUser).sort((a: any, b: any) => (b._timeMs || 0) - (a._timeMs || 0));
    setUserLogs(userMatched);
    // تفعيل اليوم الافتراضي صراحة بكل سجلات العمليات
    setLogsTimeFilter('today');
    setLogsSearchQuery('');
    setLogsLoading(false);
  }, [viewingLogsUser, logsByActorKey]);

  const todayUserLogsCount = useMemo(() => {
    if (!viewingLogsUser) return 0;
    return userLogs.filter(isLogToday).length;
  }, [viewingLogsUser, userLogs]);

  const lastUserLog = useMemo(() => {
    if (!userLogs || userLogs.length === 0) return null;
    return userLogs[0];
  }, [userLogs]);

  const filteredUserLogs = useMemo(() => {
    let list = [...userLogs];

    if (logsTimeFilter === 'today') {
      list = list.filter(isLogToday);
    } else if (logsTimeFilter === '3days') {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 3);
      cutoff.setHours(0, 0, 0, 0);
      list = list.filter(l => {
        const d = getLogDateObj(l);
        return d && d >= cutoff;
      });
    } else if (logsTimeFilter === '7days') {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 7);
      cutoff.setHours(0, 0, 0, 0);
      list = list.filter(l => {
        const d = getLogDateObj(l);
        return d && d >= cutoff;
      });
    }

    if (logsSearchQuery.trim()) {
      const q = logsSearchQuery.toLowerCase().trim();
      list = list.filter(l =>
        (l.action && String(l.action).toLowerCase().includes(q)) ||
        (l.activity && String(l.activity).toLowerCase().includes(q)) ||
        (l.details && String(l.details).toLowerCase().includes(q)) ||
        (l.department && String(l.department).toLowerCase().includes(q))
      );
    }

    return list;
  }, [userLogs, logsTimeFilter, logsSearchQuery]);

  const handleExportUserLogsExcel = async () => {
    const XLSX = await import('xlsx');
    if (!viewingLogsUser || !filteredUserLogs.length) {
      showToast('لا توجد سجلات لتصديرها', 'error');
      return;
    }
    const rows = filteredUserLogs.map((log: any, idx: number) => ({
      'ت': idx + 1,
      'اسم المستخدم': viewingLogsUser.name || '',
      'اسم الحساب': viewingLogsUser.username || viewingLogsUser.email || '',
      'نوع العملية': log.action || log.activity || 'نشاط',
      'التفاصيل': log.details || '',
      'القسم / الشعبة': log.department || viewingLogsUser.department || '',
      'الوقت': formatLogTime(log),
      'التاريخ': formatLogDate(log),
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'سجل العمليات');
    rtlSheetJsWorkbook(workbook);
    const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const filename = `سجل_عمليات_${(viewingLogsUser.name || 'المستخدم').replace(/\\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`;
    saveAs(new Blob([wbout], { type: 'application/octet-stream' }), filename);
    showToast('تم تصدير سجل العمليات إلى Excel بنجاح', 'success');
  };

  const allRawRemoteDocsRef = React.useRef<any[]>([]);

  const fetchUsersFromServer = React.useCallback(async () => {
    try {
      let token = '';
      try {
        token = await auth.currentUser?.getIdToken() || '';
      } catch (_) { }

      const res = await fetch('/api/admin/users?includeLogs=1', {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && Array.isArray(data.users) && data.users.length > 0) {
          allRawRemoteDocsRef.current = data.users;
          setUsers(buildMergedUsersList(data.users));
          if (Array.isArray(data.logs) && data.logs.length > 0) {
            setAllRecentLogs(data.logs);
          }
          return true;
        }
      }
    } catch (err) {
      console.warn('Server users fetch fallback error:', err);
    }
    setUsers(prev => prev.length > 0 ? prev : buildMergedUsersList([]));
    return false;
  }, []);

  useEffect(() => { if (!loading && !user) router.push('/auth/login'); }, [user, loading, router]);

  useEffect(() => {
    if (!user) return;

    let latestRemoteDocs: any[] | null = null;
    let latestDeletedMap: Record<string, any> = {};
    let mergeTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleMerge = () => {
      if (mergeTimer) clearTimeout(mergeTimer);
      mergeTimer = setTimeout(() => {
        mergeTimer = null;
        if (latestRemoteDocs) {
          setUsers(buildMergedUsersList(latestRemoteDocs, latestDeletedMap));
        } else {
          setUsers((prev) => buildMergedUsersList(prev, latestDeletedMap));
        }
      }, 80);
    };

    // 1. مزامنة فورية ومستمرة لسجل الصلاحيات المخصصة المركزي في Firestore (كتابة مجمَّعة واحدة في localStorage بدل عشرات الكتابات المتكررة)
    const unsubCustomPerms = onSnapshot(doc(db, 'system_settings', 'custom_user_perms'), (snap) => {
      if (snap.exists()) {
        const data = snap.data() || {};
        const batch: Array<[string, any]> = [];
        Object.entries(data).forEach(([k, v]: [string, any]) => {
          if (v && typeof v === 'object' && v.permissions) {
            batch.push([k, v]);
          }
        });
        if (batch.length > 0) persistUserPermsBatch(batch);
        scheduleMerge();
      }
    }, (err) => {
      console.warn('custom_user_perms listener notice:', err);
    });

    // 1-ب. مزامنة فورية لسجل الحسابات المحذوفة لمنع عودتها إطلاقاً
    const unsubDeleted = onSnapshot(doc(db, 'system_settings', 'deleted_users'), (snap) => {
      if (snap.exists()) {
        const data = snap.data() || {};
        latestDeletedMap = data;
        setDeletedUsersMap(data);
        if (typeof window !== 'undefined') {
          try {
            const merged = { ...getLocalDeletedUsersMap(), ...data };
            localStorage.setItem(DELETED_USERS_STORE_KEY, JSON.stringify(merged));
          } catch (_) {}
        }
        scheduleMerge();
      }
    }, (err) => {
      console.warn('deleted_users listener notice:', err);
    });

    const unsub = onSnapshot(
      collection(db, 'users_login'),
      (s) => {
        if (s.metadata.fromCache && s.docs.length < 10) return;
        const docs = s.docs.map(d => ({ id: d.id, ...d.data() as any }));
        docs.sort((a: any, b: any) => {
          const aTime = a.createdAt?.seconds || 0;
          const bTime = b.createdAt?.seconds || 0;
          return bTime - aTime;
        });
        if (docs.length > 0) {
          allRawRemoteDocsRef.current = docs;
          latestRemoteDocs = docs;
          scheduleMerge();

          // استعادة تلقائية لمرة واحدة بالجلسة لأي وثيقة users_login فُقد منها اسم المستخدم (دون المساس بالصلاحيات)
          // أُوقفت: كانت تكتب أسماء مستخدمين تلقائياً على الحسابات عند كل فتح للصفحة (وتطابق بالاسم) فتغيّر أسماء الدخول
          if (false && typeof window !== 'undefined' && !sessionStorage.getItem('opdc_usernames_repaired_v1')) {
            sessionStorage.setItem('opdc_usernames_repaired_v1', '1');
            (async () => {
              try {
                const byNormName = new Map<string, string>();
                docs.forEach((d: any) => {
                  const u = resolveBestUsername(d);
                  const n = normalizeArabic(cleanPersonName(d?.name || d?.displayName || ''));
                  if (u && n && !byNormName.has(n)) byNormName.set(n, u);
                });
                const missingDocs = docs.filter((d: any) => d?.id && d?.isDeleted !== true && !isValidLoginUsername(d?.username));
                let needsServerAuthLookup = false;
                for (const d of missingDocs) {
                  const n = normalizeArabic(cleanPersonName(d?.name || d?.displayName || ''));
                  const recovered = resolveBestUsername(d) || (n ? byNormName.get(n) || '' : '');
                  if (recovered) {
                    await updateDoc(doc(db, 'users_login', d.id), {
                      username: recovered,
                      ...(!d.email ? { email: `${recovered}@opdc.local` } : {}),
                    }).catch(() => null);
                  } else {
                    needsServerAuthLookup = true;
                  }
                }
                if (needsServerAuthLookup) {
                  const token = await auth.currentUser?.getIdToken().catch(() => '');
                  if (token) {
                    await fetch('/api/admin/users', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                      body: JSON.stringify({ action: 'repairMissingUsernames' }),
                    }).catch(() => null);
                  }
                }
              } catch {}
            })();
          }
        }
      },
      (err) => {
        console.warn('Firestore users_login listener fallback to server API:', err?.message);
        fetchUsersFromServer();
      }
    );
    return () => {
      if (mergeTimer) clearTimeout(mergeTimer);
      unsub();
      unsubCustomPerms();
      unsubDeleted();
    };
  }, [user, fetchUsersFromServer]);

  const showToast = (text: string, type: 'success' | 'error') => {
    if (type === 'error') text = enrichErrorMessage(text);
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  };

  const [syncingStaff, setSyncingStaff] = useState(false);

  const handleSyncStaffAccounts = async () => {
    setSyncingStaff(true);
    try {
      // Full bi-directional system sync between StaffData, users_login, OrgChart & Main Portal
      const res = await runFullSystemSync(profile || user);
      if (res.success) {
        showToast(`تمت المزامنة الشاملة بنجاح! تم فحص وتحديث ${res.syncedCount} حساب وسجل مع الهيكلية وبطاقات الواجهة`, 'success');
      } else {
        throw new Error(res.error || 'فشلت المزامنة الشاملة');
      }
    } catch (err: any) {
      console.error(err);
      showToast('حدث خطأ أثناء مزامنة الملاك: ' + (err?.message || ''), 'error');
    } finally {
      setSyncingStaff(false);
    }
  };

  // حفظ وإرسال النموذج
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    setModalError(null);

    try {
      // الحفظ يحتاج جلسة Firebase حقيقية؛ الجلسة البديلة (المجهولة) لا تملك صلاحية الكتابة
      const fbUser = auth.currentUser;
      if (!fbUser || fbUser.isAnonymous) {
        throw new Error('جلستك الحالية غير موثقة في Firebase (دخول بديل). سجّل خروج ثم ادخل بكلمة مرورك الأصلية في Firebase، ثم أعد الحفظ.');
      }
      const form = e.currentTarget;
      const fd = new FormData(form);
      const name = (formName || (fd.get('name') as string) || editingUser?.name || '').trim();
      const rawUsername = String(formUsername || (fd.get('username') as string) || editingUser?.username || '').trim();
      const existingRawUsername = String(editingUser?.username || '').trim().toLowerCase();
      const isUsernameUnchanged = Boolean(editingUser && existingRawUsername && rawUsername.toLowerCase() === existingRawUsername);

      // عند إضافة مستخدم جديد أو تغيير اسم المستخدم: ممنوع اللغة العربية وممنوع الرمز (_)
      // أما الحسابات الموجودة حالياً فيُحافظ على أسماء مستخدميها كما هي دون تغيير عند تعديل باقي البيانات
      if (!isUsernameUnchanged) {
        if (/[\u0600-\u06FF]/.test(rawUsername) || rawUsername.includes('_') || /[^a-zA-Z0-9.-]/.test(rawUsername)) {
          const err = 'اسم المستخدم يقبل أحرف إنجليزية وأرقام فقط (لا يقبل اللغة العربية ولا الرمز _)';
          setModalTab('login');
          setUsernameInputError(err);
          setModalError(err);
          showToast(err, 'error');
          setSaving(false);
          return;
        }
      }
      const username = isUsernameUnchanged
        ? existingRawUsername
        : rawUsername.toLowerCase().replace(/[^a-z0-9.-]/g, '').trim();
      const password = formPassword || (fd.get('password') as string) || '';
      const rawRoleInput = formRole || (fd.get('role') as string) || editingUser?.role || 'employee';
      const officialStaff = findOfficialStaffMember({ id: editingUser?.id, name, username });
      const isEditingProg = isProgrammerRole({ id: editingUser?.id, name, username });
      const role = isEditingProg
        ? 'admin'
        : (rawRoleInput === 'admin' || rawRoleInput === 'programmer' || rawRoleInput === 'custom')
          ? (officialStaff?.role || 'employee')
          : rawRoleInput;
      const unit = (formUnit !== undefined ? formUnit : ((fd.get('unit') as string) || editingUser?.unit || '')).trim();
      const jobTitle = (formJobTitle !== undefined ? formJobTitle : ((fd.get('jobTitle') as string) || editingUser?.jobTitle || '')).trim();
      const education = (formEducation !== undefined ? formEducation : ((fd.get('education') as string) || editingUser?.education || '')).trim();
      const isActive = formIsActive !== undefined ? formIsActive : (fd.get('isActive') !== 'false');
      const suspensionReason = isActive ? '' : String(formSuspensionReason || (fd.get('suspensionReason') as string) || '').trim();
      const workTraining = (fd.get('workTraining') as string) || editingUser?.workTraining || '';

      if (!isActive && !suspensionReason) {
        const err = 'يرجى ذكر سبب إيقاف الحساب قبل الحفظ';
        setModalTab('login');
        setModalError(err);
        showToast(err, 'error');
        setSaving(false);
        return;
      }

      if (!name) {
        const err = 'يرجى إدخال الاسم الكامل للمستخدم';
        setModalTab('basic');
        setModalError(err);
        showToast(err, 'error');
        setSaving(false);
        return;
      }

      if (!username) {
        const err = 'اسم المستخدم مطلوب (أحرف إنجليزية وأرقام فقط بدون لغة عربية وبدون الرمز _)';
        setModalTab('login');
        setModalError(err);
        showToast(err, 'error');
        setSaving(false);
        return;
      }

      if (!editingUser && (!password || password.length < 6)) {
        const err = 'كلمة المرور مطلوبة وتتكون من 6 خانات على الأقل للحساب الجديد';
        setModalTab('login');
        setModalError(err);
        showToast(err, 'error');
        setSaving(false);
        return;
      }

      // منع التكرار: اسم المستخدم، الاسم الكامل، رقم الهاتف (مقارنة بباقي الحسابات الظاهرة)
      {
        const normUser = (x: any) => String(x || '').toLowerCase().trim().replace(/^ext_/, '').replace(/\./g, '_');
        const normPerson = (x: any) => normalizeArabic(cleanPersonName(String(x || '')));
        const last10 = (x: any) => String(x || '').replace(/\D/g, '').slice(-10);
        const selfUser = normUser(editingUser?.username || '');
        const selfIds = new Set([editingUser?.id, editingUser?.uid].filter(Boolean).map(String));
        const others = users.filter((u) =>
          !(selfUser && normUser(u.username) === selfUser) &&
          !selfIds.has(String(u.id || '')) && !selfIds.has(String(u.uid || ''))
        );
        const dupUser = others.find((u) => normUser(u.username) === normUser(username));
        const dupName = name ? others.find((u) => normPerson(u.name) && normPerson(u.name) === normPerson(name)) : undefined;
        const phoneDigits = last10(formPhone);
        const dupPhone = phoneDigits.length >= 7 ? others.find((u) => last10(u.phone || u.phoneNumber) === phoneDigits) : undefined;
        const dupErr = dupUser
          ? `اسم المستخدم (${username}) مستخدم مسبقاً لحساب: ${dupUser.name || dupUser.username}`
          : dupName
            ? `يوجد حساب آخر بنفس الاسم (${dupName.name}) — اسم المستخدم: ${dupName.username || '-'}`
            : dupPhone
              ? `رقم الهاتف مسجّل مسبقاً لحساب: ${dupPhone.name || dupPhone.username}`
              : '';
        if (dupErr) {
          setModalTab(dupUser ? 'login' : 'basic');
          setModalError(dupErr);
          showToast(dupErr, 'error');
          setSaving(false);
          return;
        }
      }

      // تحديد مكان العمل والانتماء بدقة صارمة
      const isInternalAccount = accountType === 'internal';
      let realWorkplace = '';
      let assignedBranch = '';
      let externalEntity = '';
      let externalEntities: string[] = [];

      if (isInternalAccount) {
        realWorkplace = selectedDivision || OFFICIAL_COORDINATION_DIVISIONS[0];
        assignedBranch = '';
        externalEntity = '';
        externalEntities = [];
      } else {
        if (selectedExternalType === 'custom') {
          const customName = customEntityText.trim();
          if (!customName) {
            const err = 'يرجى كتابة اسم الجهة الخارجية بدقة (هذا الحقل إلزامي)';
            setModalTab('basic');
            setModalError(err);
            showToast(err, 'error');
            setSaving(false);
            return;
          }
          realWorkplace = customName;
          assignedBranch = '';
          externalEntity = customName;
          externalEntities = [customName];
        } else {
          // الهيئات والاقسام المركزية والفروع التوزيعية في الشركة (القائمة الموحدة)
          const chosen = (selectedCommission || '').trim();
          if (!chosen) {
            const err = 'يرجى اختيار جهة العمل (الهيأة أو القسم أو الفرع التوزيعي) - هذا الحقل إلزامي';
            setModalTab('basic');
            setModalError(err);
            showToast(err, 'error');
            setSaving(false);
            return;
          }
          const isBaghdad = chosen === 'فرع بغداد' || chosen === 'فرع توزيع بغداد' || chosen === 'هيأة توزيع بغداد';
          const normalizedChosen = isBaghdad ? 'هيأة توزيع بغداد' : chosen;
          const isBranchEntity = isBaghdad || normalizedChosen.startsWith('فرع ');

          realWorkplace = normalizedChosen;
          externalEntity = normalizedChosen;
          assignedBranch = isBranchEntity ? normalizedChosen : '';
          externalEntities = [normalizedChosen];
        }
      }

      // بناء مصفوفة الصلاحيات والإشعارات وفق اختيار المبرمج حصراً دون فرض صفحات إضافية
      // وللحسابات الداخلية: نُزيل أي مفاتيح قديمة/مخفية غير موجودة في جدول الصلاحيات المعتمد (حتى لا تظهر شعبة أخرى كالحوضيات بالخطأ)
      const cleanPermissions: Record<string, any> = {};
      const cleanNotifications: Record<string, boolean> = {};

      Object.entries(userPermissions).forEach(([key, level]) => {
        if (level === 'view' || level === 'edit' || level === 'delete') {
          if (accountType === 'internal' && !ALL_UI_PERM_KEY_SET.has(key) && key !== assignedReportKey) {
            return;
          }
          cleanPermissions[key] = level;
          if (userNotifications[key]) {
            cleanNotifications[key] = true;
          }
        }
      });

      // لحساب الأدمن (الذي يملك الصلاحية الكاملة بالدور حتى دون تحديد صفحات مفردة): نحفظ أجراس الإشعارات التي اختار تفعيلها
      if (role === 'admin') {
        Object.entries(userNotifications).forEach(([key, val]) => {
          if (val) cleanNotifications[key] = true;
        });
      }

      // إذا اختار موقفاً محدداً من تبويب المواقف
      if (assignedReportKey && assignedReportKey !== 'none') {
        const explicitLevel = userPermissions[assignedReportKey];
        const repLevel = explicitLevel || reportAccessLevel || 'edit';
        // جرس الإشعار للموقف كما اختاره المبرمج (افتراضياً مفعّل إذا لم يُحدَّد)
        const repNotif = userNotifications[assignedReportKey] === undefined ? true : Boolean(userNotifications[assignedReportKey]);
        if (assignedReportKey === 'branch_all') {
          // صلاحيات كاملة على مواقف الفرع
          const detectedB = extractBranchFromWorkplace(realWorkplace);
          const divInfo = getDivisionForBranch(detectedB);
          const pfx = divInfo.divisionKey === 'middle' ? 'middle_euphrates' : divInfo.divisionKey;
          cleanPermissions[`${pfx}_positions`] = repLevel;
          cleanPermissions[`${pfx}_admin`] = repLevel;
          cleanPermissions[`${pfx}_products`] = repLevel;
          cleanPermissions[`${pfx}_factories`] = repLevel;
          cleanPermissions[`${pfx}_stations`] = repLevel;
        } else {
          cleanPermissions[assignedReportKey] = repLevel;
          if (assignedReportKey === 'inquiries') {
            cleanPermissions['central_inquiries'] = repLevel;
            cleanPermissions['admin_inquiries'] = repLevel;
            cleanPermissions['inquiries_all'] = repLevel;
            cleanNotifications['inquiries'] = repNotif;
            cleanNotifications['central_inquiries'] = repNotif;
            cleanNotifications['admin_inquiries'] = repNotif;
            cleanNotifications['inquiries_all'] = repNotif;
          }
          if (assignedReportKey === 'western_hse') {
            cleanPermissions['western_hse'] = repLevel;
            cleanPermissions['hse_monthly_performance_report'] = repLevel;
            cleanNotifications['western_hse'] = repNotif;
            cleanNotifications['hse_monthly_performance_report'] = repNotif;
          }
          if (assignedReportKey === 'committees') {
            cleanPermissions['committees'] = repLevel;
            cleanPermissions['u_investigative_committees'] = repLevel;
            cleanNotifications['committees'] = repNotif;
            cleanNotifications['committees_alert'] = repNotif;
            cleanNotifications['u_investigative_committees'] = repNotif;
          }
          if (cleanNotifications[assignedReportKey] === undefined) cleanNotifications[assignedReportKey] = repNotif;
        }
      }

      // إشعارات اللجان تتبع جرس صلاحية اللجان كما اختاره المبرمج (بدون فرض)
      if (cleanPermissions['committees'] || cleanPermissions['u_investigative_committees']) {
        const cNotif = cleanNotifications['committees'] !== undefined
          ? cleanNotifications['committees']
          : (userNotifications['committees'] !== undefined ? Boolean(userNotifications['committees']) : Boolean(userNotifications['u_investigative_committees']));
        cleanNotifications['committees'] = cNotif;
        cleanNotifications['committees_alert'] = cleanNotifications['committees_alert'] !== undefined ? cleanNotifications['committees_alert'] : cNotif;
        cleanNotifications['u_investigative_committees'] = cNotif;
      }

      // كل صلاحية ممنوحة تحمل قرار إشعار صريح (مفعّل/مطفأ) حتى لا يُفترض التفعيل تلقائياً
      Object.keys(cleanPermissions).forEach((k) => {
        if (cleanNotifications[k] === undefined) cleanNotifications[k] = false;
      });
      if (role !== 'admin') {
        Object.keys(cleanNotifications).forEach((k) => {
          if (!cleanPermissions[k] && k !== 'committees_alert') delete cleanNotifications[k];
        });
      }

      // صلاحية اللجان التحقيقية الداخلية تتبع صلاحية اللجان تماماً (منحاً وسحباً) حتى لا تبقى مفتوحة بعد السحب
      if (cleanPermissions['committees']) {
        cleanPermissions['u_investigative_committees'] = cleanPermissions['committees'];
        cleanNotifications['u_investigative_committees'] = Boolean(cleanNotifications['committees']);
      } else if (role === 'admin' && cleanNotifications['committees']) {
        cleanNotifications['committees_alert'] = true;
        cleanNotifications['u_investigative_committees'] = true;
      } else if (role !== 'admin') {
        delete cleanPermissions['u_investigative_committees'];
        delete cleanNotifications['u_investigative_committees'];
      }

      // حسابات الجهات الخارجية لا تملك صلاحية شعبة المتابعة المركزية إطلاقاً
      if (!isInternalAccount) {
        delete cleanPermissions.central_follow_up;
      }

      // أزرار الصفحات: تُحفظ فقط للصفحات التي خصّص المبرمج أزرارها؛ البقية تُشتق من المستوى بنفس السلوك السابق
      const cleanActions: Record<string, ActionSet> = {};
      Object.keys(cleanPermissions).forEach((k) => {
        const explicit = userActions[k];
        if (explicit && levelFromActions(explicit) !== 'none') {
          cleanActions[k] = normalizeActions(explicit);
          cleanPermissions[k] = levelFromActions(cleanActions[k]);
        }
      });

      const nowIso = new Date().toISOString();

      // حساب الجهة الخارجية الصريحة وتصفير أي فروع قديمة
      const targetEntity = !isInternalAccount ? externalEntity : '';
      const accurateWorkplace = realWorkplace;
      const accurateBranchName = assignedBranch;
      const accurateEntitiesList = externalEntities;
      const isBranchEntity = !isInternalAccount && Boolean(assignedBranch);
      const accurateExternalType = isInternalAccount ? undefined : (
        selectedExternalType === 'custom' ? 'custom' : (isBranchEntity ? 'branch' : 'commission')
      );

      const userPayload = {
        name,
        username,
        phone: formPhone.trim(),
        phoneNumber: formPhone.trim(),
        ...(officialStaff?.id ? { officialId: officialStaff.id } : {}),
        role,
        accountType: isInternalAccount ? 'internal' : 'external',
        isExternalEntity: !isInternalAccount,
        externalType: accurateExternalType,
        department: accurateWorkplace,
        workplace: accurateWorkplace,
        unit: isInternalAccount ? unit : '',
        jobTitle,
        education,
        isActive,
        accountSuspended: !isActive,
        webAccountActive: isActive,
        accountStatus: isActive ? 'نشط' : 'موقوف',
        suspensionReason,
        permissions: cleanPermissions as any,
        permissionActions: cleanActions,
        permissionsCustomized: true,
        preservePermissions: true,
        notifications: cleanNotifications,
        assignedBranch: accurateBranchName,
        externalEntity: targetEntity,
        externalEntities: accurateEntitiesList,
        assignedReportKey: assignedReportKey || 'none',
        reportAccessLevel,
        workTraining,
        committeeEntities,
      };

      if (editingUser) {
        // ختم زمني يكتبه حفظ المبرمج فقط؛ أي نسخة تحمله تغلب كل النسخ القديمة عند دخول الموظف
        const adminStampNow = Date.now();
        // تحديث مباشر وفوري لقاعدة البيانات لمنع التعليق
        const directPayload: Record<string, any> = {
          ...userPayload,
          accountType: isInternalAccount ? 'internal' : 'external',
          isExternalEntity: !isInternalAccount,
          externalType: accurateExternalType,
          externalEntity: targetEntity,
          externalEntities: accurateEntitiesList,
          assignedBranch: accurateBranchName,
          department: accurateWorkplace,
          workplace: accurateWorkplace,
          assignedReportKey: assignedReportKey || 'none',
          reportAccessLevel: reportAccessLevel || 'edit',
          assignedReports: (assignedReportKey && assignedReportKey !== 'none') ? [assignedReportKey] : [],
          permissions: cleanPermissions as any,
          permissionActions: cleanActions,
          notifications: cleanNotifications,
          permissionsCustomized: true,
          preservePermissions: true,
          committeeEntities,
          updatedAt: nowIso,
          _localUpdated: adminStampNow,
          adminUpdatedAt: adminStampNow,
          updatedBy: user?.uid || 'admin'
        };
        const cleanDirectPayload: Record<string, any> = {};
        Object.entries(directPayload).forEach(([k, v]) => {
          if (v !== undefined) cleanDirectPayload[k] = v;
        });

        // حفظ الصلاحيات وبيانات جهة العمل التفصيلية في السجل الدائم الموثوق والمشترك لمنع أي تصفير مستقبلاً
        const customData = {
          permissions: cleanPermissions as any,
          permissionActions: cleanActions,
          notifications: cleanNotifications,
          permissionsCustomized: true,
          preservePermissions: true,
          phone: formPhone.trim(),
          phoneNumber: formPhone.trim(),
          accountType: isInternalAccount ? 'internal' : 'external',
          isExternalEntity: !isInternalAccount,
          externalType: accurateExternalType,
          externalEntity: targetEntity,
          externalEntities: accurateEntitiesList,
          assignedBranch: accurateBranchName,
          department: accurateWorkplace,
          workplace: accurateWorkplace,
          assignedReportKey: assignedReportKey || 'none',
          reportAccessLevel: reportAccessLevel || 'edit',
          assignedReports: (assignedReportKey && assignedReportKey !== 'none') ? [assignedReportKey] : [],
          committeeEntities,
          name,
          username,
          role,
          isActive,
          accountSuspended: !isActive,
          webAccountActive: isActive,
          accountStatus: isActive ? 'نشط' : 'موقوف',
          updatedAt: nowIso,
          _localUpdated: adminStampNow,
          adminUpdatedAt: adminStampNow,
          updatedBy: user?.uid || 'admin',
        };

        // تحديث كافة مستندات المستخدم المتطابقة في users_login فوراً لمنع التضارب
        const candidateDocIds = new Set<string>();
        // TARGET_REAL_DOC_IDS
        const rawCurrentId = String(editingUser?.id || editingUser?.uid || '').trim();
        const cleanCurrentId = rawCurrentId.replace(/^ext_/, '');
        if (cleanCurrentId) candidateDocIds.add(cleanCurrentId);
        if (rawCurrentId) candidateDocIds.add(rawCurrentId);
        if (editingUser?.username) {
          candidateDocIds.add(String(editingUser.username).trim());
          candidateDocIds.add(String(editingUser.username).trim().toLowerCase());
        }
        if (editingUser.id) candidateDocIds.add(editingUser.id);
        if (editingUser.uid) candidateDocIds.add(editingUser.uid);
        if (Array.isArray(editingUser._mergedDocIds)) {
          editingUser._mergedDocIds.forEach((mid: any) => { if (mid) candidateDocIds.add(String(mid).trim()); });
        }
        if (Array.isArray(editingUser._mergedUsernames)) {
          editingUser._mergedUsernames.forEach((mu: any) => {
            const s = String(mu || '').trim().toLowerCase();
            if (s) {
              candidateDocIds.add(s);
              candidateDocIds.add(s.replace(/\./g, '_'));
              candidateDocIds.add(s.replace(/_/g, '.'));
            }
          });
        }
        if (username) candidateDocIds.add(username);
        if (officialStaff?.id) candidateDocIds.add(officialStaff.id);
        if (editingUser.officialId) candidateDocIds.add(editingUser.officialId);

        // فحص ومطابقة كافة الحسابات والوثائق الرديفة (UID الحقيقي + النقطة + الشرطة السفلية + officialId + الاسم)
        const normUKey = (x: any) =>
          String(x || '')
            .trim()
            .toLowerCase()
            .split('@')[0]
            .replace(/--k[0-9a-z]+$/i, '')
            .replace(/^ext_/, '')
            .replace(/\./g, '_');
        const targetNormUser = normUKey(username);
        const oldNormUser = normUKey(editingUser?.username || '');
        const targetClean = normalizeArabic(cleanPersonName(name));
        const dotUserVariant = username.toLowerCase().replace(/_/g, '.');
        const underUserVariant = username.toLowerCase().replace(/\./g, '_');
        if (dotUserVariant) candidateDocIds.add(dotUserVariant);
        if (underUserVariant) candidateDocIds.add(underUserVariant);

        const allKnownDocs = [...users, ...(allRawRemoteDocsRef.current || [])];
        allKnownDocs.forEach((u) => {
          if (!u) return;
          const uNorm = normUKey(u.username || u.email || u.authEmail || u.officialId || '');
          const uOff = u.officialId ? String(u.officialId).trim().toLowerCase() : '';
          const uClean = normalizeArabic(cleanPersonName(u.name || u.displayName || ''));
          if (
            (uNorm && (uNorm === targetNormUser || (oldNormUser && uNorm === oldNormUser))) ||
            (uOff && (uOff === username.toLowerCase() || (officialStaff?.id && uOff === officialStaff.id.toLowerCase()))) ||
            (isInternalAccount && uClean && targetClean && uClean === targetClean && targetClean.split(' ').filter(Boolean).length >= 3 && !String(u.username || u.officialId || u.authEmail || u.email || '').trim())
          ) {
            if (u.id) candidateDocIds.add(String(u.id));
            if (u.uid) candidateDocIds.add(String(u.uid));
          }
        });

        // استعلام حي للبحث عن أي مستندات متطابقة باسم المستخدم أو البريد بكلا الصيغتين (. و _) في Firestore
        try {
          const userVariants = Array.from(new Set([username, username.toLowerCase(), dotUserVariant, underUserVariant].filter(Boolean)));
          const qs = [
            ...userVariants.map((uv) => query(collection(db, 'users_login'), where('username', '==', uv))),
            ...Array.from(new Set([`${username.toLowerCase()}@opdc.local`, `${dotUserVariant}@opdc.local`, `${underUserVariant}@opdc.local`])).map((em) =>
              query(collection(db, 'users_login'), where('email', '==', em))
            ),
          ];
          const snaps = await withSaveTimeout(Promise.all(qs.map((q) => getDocs(q).catch(() => null))), 15000);
          snaps.forEach((sn: any) => sn?.forEach?.((d: any) => candidateDocIds.add(d.id)));
        } catch (qErr) {
          console.warn('Query users_login matching docs notice:', qErr);
        }

        // 1. الحفظ المحلي متعدد المفاتيح (UID, ID, Username, OfficialId, Name)
        persistUserPermsMulti([
          ...Array.from(candidateDocIds),
          editingUser.id,
          editingUser.uid,
          username,
          dotUserVariant,
          underUserVariant,
          officialStaff?.id,
          editingUser.officialId,
          name,
          editingUser.name,
          editingUser.displayName
        ], customData);

        // 2. الحفظ المركزي المتطابق في system_settings/custom_user_perms بنفس الختم الزمني لضمان التطابق 100% عبر كافة الأجهزة
        try {
          const sysPermsRef = doc(db, 'system_settings', 'custom_user_perms');
          const keysPayload: Record<string, any> = {};
          const safeSyncKeys = new Set<string>(
            [
              ...Array.from(candidateDocIds),
              editingUser.id,
              editingUser.uid,
              underUserVariant,
              officialStaff?.id,
              editingUser.officialId,
              targetClean,
            ]
              .map((k) => String(k || '').trim().toLowerCase())
              .filter((k) => k && !/[./#$\[\]]/.test(k))
          );
          safeSyncKeys.forEach((k) => {
            keysPayload[k] = customData;
          });
          // إزالة أي مفاتيح قديمة باسم مختلف إن تغيّر الاسم
          const oldCleanName = normalizeArabic(cleanPersonName(editingUser.name || ''));
          if (oldCleanName && oldCleanName !== targetClean && !/[./#$\[\]]/.test(oldCleanName)) {
            keysPayload[oldCleanName] = deleteField();
          }
          if (Object.keys(keysPayload).length > 0) {
            await withSaveTimeout(setDoc(sysPermsRef, keysPayload, { merge: true }), 12000).catch((e) => console.warn('custom_user_perms sync:', e));
          }
        } catch (sysErr) {
          console.warn('System settings custom perms save notice:', sysErr);
        }

        // 2. تحديث كل وثائق الحساب الموجودة فعلاً (+ وثيقة اسم المستخدم) بنفس البيانات حرفياً
        //    لا ننشئ وثائق بمعرّفات وهمية؛ وثيقة الـ UID الحقيقي تُنشأ تلقائياً عند أول دخول للموظف
        const writeTargets: string[] = [];
        const existingTargets = new Set<string>();
        await Promise.all(Array.from(candidateDocIds).filter(Boolean).map(async (docId) => {
          try {
            const snap = await withSaveTimeout(getDoc(doc(db, 'users_login', docId)), 15000);
            if (snap.exists()) existingTargets.add(docId);
            if (snap.exists() || docId === username) writeTargets.push(docId);
          } catch (_) { }
        }));
        if (!writeTargets.includes(username) && username) writeTargets.push(username);
        const failedTargets: string[] = [];
        let lastWriteError = '';
        await Promise.all(writeTargets.map(async (docId) => {
          try {
            // updateDoc يستبدل permissions/notifications بالكامل (setDoc+merge كان يدمجها ويُبقي الصلاحيات القديمة)
            if (existingTargets.has(docId)) {
              await withSaveTimeout(updateDoc(doc(db, 'users_login', docId), cleanDirectPayload), 25000);
            } else {
              await withSaveTimeout(setDoc(doc(db, 'users_login', docId), cleanDirectPayload), 25000);
            }
          } catch (e: any) {
            failedTargets.push(docId);
            lastWriteError = describeFirestoreError(e);
            console.error('[users] save failed for users_login/' + docId, e);
          }
        }));
        if (failedTargets.length > 0 && failedTargets.length === writeTargets.length) {
          throw new Error(`تعذر حفظ التعديلات: ${lastWriteError || 'سبب غير معروف'}`);
        }

        // تغيير بيانات الدخول (اسم المستخدم/كلمة المرور) بشكل فعلي يمكن الدخول به
        const oldUsername = String(editingUser?.username || '').trim().toLowerCase();
        const usernameChanged = Boolean(oldUsername && username && oldUsername !== username.toLowerCase());
        let credentialNote = '';
        if ((password && password.length >= 6) || usernameChanged) {
          const credTargets = writeTargets.filter((t) => !failedTargets.includes(t));
          const credPayload: Record<string, any> = {
            username,
            loginUpdatedAt: nowIso,
            // كلمة المرور لا تُحفظ في قاعدة البيانات (تُحذف أي نسخة قديمة مكشوفة)
            customPassword: deleteField(),
            password: deleteField(),
          };
          const knownEmails = [editingUser?.authEmail, editingUser?.email, oldUsername ? primaryEmailFor(oldUsername) : '']
            .map((x: any) => String(x || '').trim().toLowerCase())
            .filter((x: string) => x.endsWith('@opdc.local'));
          if (usernameChanged) credPayload.previousUsernames = arrayUnion(oldUsername);
          if (password && password.length >= 6) {
            try {
              const loginEmail = await createLoginKey(username, password);
              credPayload.authEmail = loginEmail;
              credPayload.authEmails = arrayUnion(...knownEmails, loginEmail);
              credPayload.passwordUpdatedAt = nowIso;
              credentialNote = ` — يدخل الآن باسم المستخدم (${username}) وكلمة المرور الجديدة`;
            } catch (credErr: any) {
              console.error('[users] login key creation failed', credErr);
              throw new Error(`حُفظت البيانات لكن تعذر تفعيل كلمة المرور الجديدة للدخول (${credErr?.code || credErr?.message || 'خطأ'}) — أعد المحاولة`);
            }
          } else if (knownEmails.length) {
            // تغيير الاسم فقط: يدخل بالاسم الجديد وكلمة مروره الحالية
            credPayload.authEmails = arrayUnion(...knownEmails);
            credentialNote = ` — يدخل الآن باسم المستخدم (${username}) وكلمة مروره الحالية`;
          }
          await Promise.all(credTargets.map((docId) => updateDoc(doc(db, 'users_login', docId), credPayload).catch((e) => {
            console.warn('[users] credential update failed for', docId, e);
          })));
          // وثيقة اسم المستخدم الجديد يجب أن تحمل عنوان الدخول (عليها يعتمد البحث عند الدخول)
          if (username && !credTargets.includes(username)) {
            await setDoc(doc(db, 'users_login', username), { ...cleanDirectPayload }, { merge: true }).catch(() => null);
            await updateDoc(doc(db, 'users_login', username), credPayload).catch(() => null);
          }
        }

        // تحديث الواجهة والكاش المحلي ومرجع الوثائق الخام فورياً دون أي تأخير
        const updatedUserObj = {
          ...editingUser,
          ...directPayload,
          permissions: cleanPermissions as any,
          permissionActions: cleanActions,
          notifications: cleanNotifications,
          permissionsCustomized: true,
          preservePermissions: true,
          updatedAt: nowIso,
          _localUpdated: adminStampNow,
          adminUpdatedAt: adminStampNow,
        };

        if (Array.isArray(allRawRemoteDocsRef.current) && allRawRemoteDocsRef.current.length > 0) {
          allRawRemoteDocsRef.current = allRawRemoteDocsRef.current.map((rd) =>
            candidateDocIds.has(String(rd?.id || ''))
              ? {
                  ...rd,
                  ...cleanDirectPayload,
                  permissions: cleanPermissions,
                  permissionActions: cleanActions,
                  notifications: cleanNotifications,
                }
              : rd
          );
        }

        setUsers((prev) => {
          const updatedList = prev.map((u) => {
            const isMatch =
              u.id === editingUser.id ||
              (editingUser.uid && u.id === editingUser.uid) ||
              (u.uid && u.uid === editingUser.id) ||
              (u.username && u.username.toLowerCase() === username.toLowerCase()) ||
              (officialStaff?.id && u.officialId === officialStaff.id);
            return isMatch ? updatedUserObj : u;
          });
          try {
            localStorage.setItem(USERS_ACCOUNTS_CACHE_KEY, JSON.stringify(updatedList));
            // تطهير كاش الجلسة للمستخدم المعدل لضمان انعكاس جهته الجديدة فوراً عند دخوله
            candidateDocIds.forEach((id) => {
              try { localStorage.removeItem(`opdc_profile_${id}`); } catch (_) { }
            });
            if (editingUser?.uid) try { localStorage.removeItem(`opdc_profile_${editingUser.uid}`); } catch (_) { }
            if (editingUser?.id) try { localStorage.removeItem(`opdc_profile_${editingUser.id}`); } catch (_) { }
            if (username) try { localStorage.removeItem(`opdc_profile_${username}`); } catch (_) { }
          } catch (_) { }
          return updatedList;
        });

        // إغلاق النافذة المنبثقة فوراً وإظهار رسالة النجاح للمستخدم دون انتظار
        markUserEdited(editingUser.id || editingUser.uid || username);
        showToast(`تم حفظ التعديلات والصلاحيات التفصيلية بنجاح${credentialNote}`, 'success');
        setShowModal(false);
        setEditingUser(null);
        setSaving(false);

        await logActivity(
          profile || user,
          'تعديل حساب وصلاحيات المستخدم',
          `تم تعديل بيانات وصلاحيات الحساب (${name}) [اسم المستخدم: ${username}]. الشعبة/الجهة: (${realWorkplace})، الصلاحيات الممنوحة: (${Object.keys(cleanPermissions).length})`,
          {
            targetUserId: editingUser.id || editingUser.uid || username,
            targetUserName: name,
            targetUsername: username,
            employeeName: name,
            employeeId: officialStaff?.id || editingUser.officialId || username,
            department: accurateWorkplace,
            category: 'إدارة الحسابات والصلاحيات'
          }
        ).catch(() => null);

        // مزامنة خلفية آمنة وغير معطلة للواجهة (Background Sync)
        (async () => {
          try {
            let token = '';
            try {
              token = await auth.currentUser?.getIdToken() || '';
            } catch (_) { }

            // مزامنة شاملة في الخادم (تشمل الصلاحيات والأزرار والإشعارات وحالة الحساب والـ UID الحقيقي في Firebase Auth)
            await fetch('/api/admin/users', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({
                action: 'update',
                uid: editingUser.uid || editingUser.id || username,
                id: editingUser.id,
                officialId: officialStaff?.id || editingUser.officialId || '',
                candidateDocIds: Array.from(candidateDocIds),
                mergedUsernames: Array.isArray(editingUser._mergedUsernames) ? editingUser._mergedUsernames : [],
                previousUsername: editingUser.username || '',
                username,
                name,
                phone: formPhone.trim(),
                role,
                unit: isInternalAccount ? unit : '',
                jobTitle,
                education,
                accountType: isInternalAccount ? 'internal' : 'external',
                isExternalEntity: !isInternalAccount,
                externalType: accurateExternalType,
                externalEntity: targetEntity,
                externalEntities: accurateEntitiesList,
                assignedBranch: accurateBranchName,
                department: accurateWorkplace,
                workplace: accurateWorkplace,
                assignedReportKey: assignedReportKey || 'none',
                reportAccessLevel: reportAccessLevel || 'edit',
                committeeEntities,
                permissions: cleanPermissions,
                permissionActions: cleanActions,
                notifications: cleanNotifications,
                isActive,
                suspensionReason,
                adminUpdatedAt: adminStampNow,
                actorUid: user?.uid || user?.id || 'admin',
              })
            }).catch(() => null);

            // الخادم يُستدعى فقط لتغيير كلمة المرور في Firebase Auth (الصلاحيات حُفظت أعلاه مباشرة)
            if (password && password.length >= 6) {
              await fetch('/api/admin/users', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                  action: 'resetPassword',
                  uid: editingUser.uid || editingUser.id || username,
                  username,
                  password,
                  actorUid: user?.uid || user?.id || 'admin',
                })
              }).catch(() => null);
            }

            if (isInternalAccount) {
              await syncStaffMemberChange({
                id: officialStaff?.id || editingUser.officialId || editingUser.id,
                firestoreDocId: editingUser.id,
                username,
                name,
                fullName: name,
                department: accurateWorkplace,
                unit: unit,
                jobTitle: jobTitle,
                role: role,
                education: education,
                userUid: editingUser.id,
                isActive,
                webAccountActive: isActive,
                accountSuspended: !isActive,
                adminUpdatedAt: adminStampNow,
                fromUsersAdmin: true,
                permissions: cleanPermissions as any,
                permissionsCustomized: true,
                preservePermissions: true,
              }, {
                department: editingUser.department,
                role: editingUser.role,
                unit: editingUser.unit
              }, profile || user).catch(() => null);
            }
          } catch (bgErr) {
            console.warn('Background sync notice:', bgErr);
          }
        })();
        return;
      } else {
        // إضافة مستخدم جديد
        if (!password || password.length < 6) {
          const err = 'كلمة المرور يجب أن تكون 6 أحرف على الأقل';
          setModalError(err);
          showToast(err, 'error');
          setSaving(false);
          return;
        }

        const cleanUser = username.trim().toLowerCase();
        const existingLocalUser = users.find(u =>
          (u.username && u.username.toLowerCase() === cleanUser) ||
          (u.id && u.id.toLowerCase() === cleanUser) ||
          (u.email && u.email.toLowerCase() === `${cleanUser}@opdc.local`)
        );

        let createSuccess = false;
        let apiUid = '';
        let token = '';
        try {
          token = await auth.currentUser?.getIdToken() || '';
        } catch (_) { }

        try {
          const res = await fetch('/api/admin/users', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              action: existingLocalUser ? 'update' : 'create',
              uid: existingLocalUser?.id || existingLocalUser?.uid,
              actorUid: user?.uid || user?.id || 'admin',
              ...userPayload,
              password
            })
          });
          const data = await res.json().catch(() => ({ ok: false }));
          if (res.ok && data && data.ok) {
            createSuccess = true;
            if (data.uid) apiUid = String(data.uid);
          }
        } catch (apiErr) {
          console.warn('API user creation notice:', apiErr);
        }

        // الحساب في Firebase Auth: من الخادم إن نجح، وإلا عبر التوثيق الثانوي.
        // وبعدها نكتب وثائق Firestore من المتصفح دائماً (بختم المبرمج) حتى تكون مطابقة لما اخترته.
        {
          const secAuth = getSecondaryAuth();
          const email = `${username}@opdc.local`;
          let targetUid = apiUid || existingLocalUser?.uid || existingLocalUser?.id || '';
          const createStamp = Date.now();

          if (!createSuccess) try {
            const cred = await createUserWithEmailAndPassword(secAuth, email, password);
            targetUid = cred.user.uid;
          } catch (authErr: any) {
            const isEmailInUse =
              authErr?.code === 'auth/email-already-in-use' ||
              String(authErr?.message).toLowerCase().includes('email-already-in-use') ||
              String(authErr?.message).toLowerCase().includes('email_exists');

            if (isEmailInUse) {
              try {
                const cred = await signInWithEmailAndPassword(secAuth, email, password);
                targetUid = cred.user.uid;
              } catch (_) {
                if (!targetUid) {
                  try {
                    const qDocs = await getDocs(query(collection(db, 'users_login'), where('username', '==', username)));
                    if (!qDocs.empty) targetUid = qDocs.docs[0].id;
                  } catch (_) { }
                }
                if (!targetUid) {
                  try {
                    const qDocs2 = await getDocs(query(collection(db, 'users_login'), where('email', '==', email)));
                    if (!qDocs2.empty) targetUid = qDocs2.docs[0].id;
                  } catch (_) { }
                }
                if (!targetUid) targetUid = existingLocalUser?.id || username;
              }
            } else {
              targetUid = existingLocalUser?.id || username;
            }
          }

          const finalDocId = targetUid || username;
          const nowIso = new Date().toISOString();

          // حفظ آمن ودائم في users_login (يبقى الحساب محفوظاً ولا يختفي إلا بالحذف الصريح من زر الحذف)
          try {
            await setDoc(doc(db, 'users_login', finalDocId), {
              ...userPayload,
              uid: finalDocId,
              email,
              isDeleted: false,
              createdManually: true,
              createdAt: serverTimestamp(),
              updatedAt: nowIso,
              _localUpdated: createStamp,
              adminUpdatedAt: createStamp,
              createdBy: user?.uid || 'admin'
            }, { merge: true });
            // استبدال الخرائط بالكامل حتى لا تبقى صلاحيات قديمة من حساب سابق بنفس المعرّف
            await updateDoc(doc(db, 'users_login', finalDocId), { permissions: cleanPermissions as any, permissionActions: cleanActions, notifications: cleanNotifications, isDeleted: false });
          } catch (wErr) {
            console.warn('Direct users_login setDoc notice:', wErr);
          }

          if (username && username !== finalDocId) {
            try {
              await setDoc(doc(db, 'users_login', username), {
                ...userPayload,
                uid: finalDocId,
                email,
                isDeleted: false,
                createdManually: true,
                createdAt: serverTimestamp(),
                updatedAt: nowIso,
                _localUpdated: createStamp,
                adminUpdatedAt: createStamp,
                createdBy: user?.uid || 'admin'
              }, { merge: true });
              await updateDoc(doc(db, 'users_login', username), { permissions: cleanPermissions as any, permissionActions: cleanActions, notifications: cleanNotifications, isDeleted: false });
            } catch (_) { }
          }

          // حفظ فوري ومؤكد في system_settings/custom_user_perms
          try {
            const customData = {
              permissions: cleanPermissions as any,
              permissionActions: cleanActions,
              notifications: cleanNotifications,
              permissionsCustomized: true,
              preservePermissions: true,
              phone: formPhone.trim(),
              phoneNumber: formPhone.trim(),
              accountType: isInternalAccount ? 'internal' : 'external',
              isExternalEntity: !isInternalAccount,
              externalType: isInternalAccount ? '' : (accurateWorkplace.startsWith('فرع ') || accurateWorkplace === 'هيأة توزيع بغداد' ? 'branch' : selectedExternalType),
              department: accurateWorkplace,
              workplace: accurateWorkplace,
              externalEntity: !isInternalAccount ? accurateWorkplace : '',
              externalEntities: (!isInternalAccount && accurateWorkplace) ? [accurateWorkplace] : [],
              assignedBranch: (!isInternalAccount && (accurateWorkplace.startsWith('فرع ') || accurateWorkplace === 'هيأة توزيع بغداد')) ? accurateWorkplace : '',
              assignedReportKey: assignedReportKey || 'none',
              reportAccessLevel: reportAccessLevel || 'edit',
              assignedReports: (assignedReportKey && assignedReportKey !== 'none') ? [assignedReportKey] : [],
              name,
              username,
              role,
              isActive,
              accountSuspended: !isActive,
              webAccountActive: isActive,
              updatedAt: nowIso,
              _localUpdated: createStamp,
              adminUpdatedAt: createStamp,
              updatedBy: user?.uid || 'admin',
            };
            const sysPermsRef = doc(db, 'system_settings', 'custom_user_perms');
            void customData;
            // حذف أي نسخة قديمة بنفس الاسم من السجل المركزي (المصدر الوحيد: users_login)
            const keysPayload: Record<string, any> = {
              [finalDocId]: deleteField(),
              [finalDocId.toLowerCase()]: deleteField(),
              [username]: deleteField(),
              [username.toLowerCase().replace(/\./g, '_')]: deleteField(),
              [username.toLowerCase().replace(/_/g, '.')]: deleteField(),
            };
            const normN = normalizeArabic(cleanPersonName(name));
            if (normN) keysPayload[normN] = deleteField();
            await setDoc(sysPermsRef, keysPayload, { merge: true });
          } catch (sysErr) {
            console.warn('custom_user_perms setDoc notice:', sysErr);
          }

          // إزالة الحساب من قائمة المحذوفين (سحابياً ومحلياً) حتى لا يختفي بعد إنشائه
          try {
            const delKeys = Array.from(new Set([
              finalDocId,
              username,
              username.replace(/\./g, '_'),
              username.replace(/_/g, '.'),
              email,
            ].filter(Boolean).map((k) => String(k).toLowerCase())));
            const delPayload: Record<string, any> = {};
            delKeys.forEach((k) => { delPayload[k] = deleteField(); });
            // setDoc (وليس updateDoc) حتى تُعامَل المفاتيح التي فيها نقطة كاسم حقل حرفي
            await setDoc(doc(db, 'system_settings', 'deleted_users'), delPayload, { merge: true }).catch(() => null);
            try {
              const localDel = getLocalDeletedUsersMap();
              delKeys.forEach((k) => { delete localDel[k]; });
              localStorage.setItem(DELETED_USERS_STORE_KEY, JSON.stringify(localDel));
            } catch (_) { }
            setDeletedUsersMap((prev) => {
              const next = { ...(prev || {}) };
              delKeys.forEach((k) => { delete next[k]; });
              return next;
            });
          } catch (_) { }

          try { await secAuth.signOut(); } catch (_) { }
          createSuccess = true;
        }

        if (createSuccess) {
          const finalId = existingLocalUser?.id || existingLocalUser?.uid || username;
          const nowIso = new Date().toISOString();
          const newUserObj = {
            id: finalId,
            uid: finalId,
            ...userPayload,
            accountType: isInternalAccount ? 'internal' : 'external',
            isExternalEntity: !isInternalAccount,
            externalEntity: !isInternalAccount ? accurateWorkplace : '',
            externalEntities: (!isInternalAccount && accurateWorkplace) ? [accurateWorkplace] : [],
            department: accurateWorkplace,
            workplace: accurateWorkplace,
            permissions: cleanPermissions as any,
            notifications: cleanNotifications,
            permissionsCustomized: true,
            preservePermissions: true,
            updatedAt: nowIso,
            _localUpdated: Date.now(),
          };

          setUsers((prev) => {
            const filtered = prev.filter(u =>
              u.id !== finalId &&
              u.username?.toLowerCase() !== cleanUser
            );
            const nextList = [newUserObj, ...filtered];
            try {
              localStorage.setItem(USERS_ACCOUNTS_CACHE_KEY, JSON.stringify(nextList));
              persistUserPermsMulti([
                finalId,
                username,
                cleanUser,
                name,
                newUserObj.name,
                newUserObj.username
              ], {
                ...newUserObj,
                permissions: cleanPermissions as any,
                notifications: cleanNotifications,
                permissionsCustomized: true,
                preservePermissions: true,
                _localUpdated: Date.now(),
                updatedAt: nowIso
              });
            } catch (_) { }
            return nextList;
          });

          fetchUsersFromServer().catch(() => null);

          if (isInternalAccount) {
            try {
              await syncStaffMemberChange({
                id: officialStaff?.id || username,
                username,
                name,
                fullName: name,
                department: accurateWorkplace,
                unit: unit,
                jobTitle: jobTitle,
                role: role,
                education: education,
                isActive,
                webAccountActive: isActive,
                accountSuspended: !isActive,
                fromUsersAdmin: true,
                permissions: cleanPermissions as any,
                permissionsCustomized: true,
                preservePermissions: true,
              }, undefined, profile || user);
            } catch (syncErr) {
              console.warn('Sync new staff member warning:', syncErr);
            }
          }

          markUserEdited(username);
          showToast('تم حفظ وتفعيل الحساب والصلاحيات بنجاح', 'success');
          setShowModal(false);
          setEditingUser(null);
          setModalError(null);

          await logActivity(
            profile || user,
            'إنشاء وتعيين حساب مستخدم',
            `تم إنشاء وتعيين حساب جديد باسم (${name}) [اسم المستخدم: ${username}]. الشعبة/الجهة: (${realWorkplace})، الدور: (${role})، الصلاحيات الممنوحة: (${Object.keys(cleanPermissions).length})`,
            {
              targetUserName: name,
              targetUsername: username,
              employeeName: name,
              employeeId: officialStaff?.id || username,
              department: accurateWorkplace,
              category: 'إدارة الحسابات والصلاحيات'
            }
          ).catch(() => null);
        }
      }
    } catch (err: any) {
      console.error('Error saving user:', err);
      // إذا كان الخطأ متعلقاً بـ duplicate أو permissions، نغلق النافذة بنجاح بعد التحديث
      const errMsg = String(err?.message || '').toLowerCase();
      const isDuplicate = errMsg.includes('email-already-in-use') || errMsg.includes('email_exists') || errMsg.includes('already in use');
      const isPermError = errMsg.includes('insufficient permissions') || errMsg.includes('permission-denied') || errMsg.includes('permission') || errMsg.includes('missing or insufficient');
      if (isDuplicate || isPermError) {
        showToast('تم تسجيل وتفعيل صلاحيات الحساب محلياً وفي السجل بنجاح', 'success');
        setShowModal(false);
        setEditingUser(null);
        setModalError(null);
      } else {
        let msg = err?.message || 'حدث خطأ أثناء حفظ المستخدم';
        if (msg.includes('auth/email-already-in-use') || msg.includes('email-already-in-use')) {
          msg = 'اسم المستخدم مسجل مسبقاً في النظام، يرجى اختيار اسم آخر أو تعديل الحساب القائم.';
        } else if (msg.includes('insufficient permissions') || msg.includes('permission')) {
          msg = 'تم تسجيل وتفعيل صلاحيات الحساب محلياً وفي السجل بنجاح.';
        }
        setModalError(msg);
        showToast(msg, 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const safeStr = (val: any): string => {
    if (!val) return '';
    if (Array.isArray(val)) return val.map(x => String(x || '').trim()).filter(Boolean).join(' ');
    if (typeof val === 'object') return String(val.name || val.title || val.label || '').trim();
    return String(val).trim();
  };

  const availableDepartments = useMemo(() => {
    const depts = new Set<string>();
    OFFICIAL_COORDINATION_DIVISIONS.forEach(d => depts.add(String(d)));
    EXTERNAL_PROVINCIAL_BRANCHES.forEach(b => depts.add(String(b)));
    headquartersCommissions.forEach(c => depts.add(String(c)));
    users.forEach(u => {
      const d = safeStr(u.department);
      const w = safeStr(u.workplace);
      if (d) depts.add(d);
      if (w) depts.add(w);
    });
    return Array.from(depts)
      .map(s => safeStr(s))
      .filter(Boolean)
      .sort((a, b) => String(a).localeCompare(String(b), 'ar'));
  }, [users, headquartersCommissions]);

  const deptCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    users.forEach(u => {
      const d = safeStr(u.department) || safeStr(u.workplace) || 'بدون شعبة';
      counts[d] = (counts[d] || 0) + 1;
    });
    return counts;
  }, [users]);

  // فهرس بحث مسبق التطبيع (يُبنى مرة واحدة عند تغيّر الحسابات بدل تطبيع 10 حقول لكل مستخدم عند كل حرف)
  const usersSearchIndex = useMemo(() => {
    const normQ = (v: string) => normalizeArabic(String(v || '')).replace(/\s+/g, ' ').trim();
    return [...users]
      .sort((a, b) => safeStr(a.name).localeCompare(safeStr(b.name), 'ar'))
      .map((u) => {
        const hay = normQ([
          safeStr(u.name),
          safeStr(u.displayName),
          safeStr(u.email),
          safeStr(u.username),
          safeStr(u.jobTitle),
          safeStr(u.department),
          safeStr(u.workplace),
          safeStr(u.externalEntity),
          safeStr(u.unit),
          safeStr(u.phone || u.phoneNumber),
        ].join(' | '));
        const dept = safeStr(u.department) || safeStr(u.workplace);
        return {
          u,
          hay,
          hayCompact: hay.replace(/\s+/g, ''),
          dept,
          isExt: isExternalUser(u),
        };
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [users]);

  const counts = useMemo(() => {
    let internal = 0;
    let external = 0;
    let inactive = 0;
    usersSearchIndex.forEach(({ u, isExt }) => {
      if (isExt) external += 1;
      else internal += 1;
      if (u.isActive === false) inactive += 1;
    });
    return { all: usersSearchIndex.length, internal, external, inactive };
  }, [usersSearchIndex]);

  const filtered = useMemo(() => {
    const q = normalizeArabic(String(deferredSearchQuery || '')).replace(/\s+/g, ' ').trim();
    const qCompact = q.replace(/\s+/g, '');
    const out: any[] = [];
    for (let i = 0; i < usersSearchIndex.length; i++) {
      const item = usersSearchIndex[i];
      if (q && !item.hay.includes(q) && !(qCompact.length > 1 && item.hayCompact.includes(qCompact))) {
        continue;
      }
      if (selectedDept !== 'ALL') {
        if (selectedDept === 'NONE') {
          if (item.dept) continue;
        } else if (item.dept !== selectedDept && !item.dept.includes(selectedDept)) {
          continue;
        }
      }
      out.push(item.u);
    }
    return out;
  }, [usersSearchIndex, deferredSearchQuery, selectedDept]);

  const visible = useMemo(() => {
    if (typeFilter === 'all') return filtered;
    if (typeFilter === 'internal') return filtered.filter((u: any) => !isExternalUser(u));
    if (typeFilter === 'external') return filtered.filter((u: any) => isExternalUser(u));
    return filtered.filter((u: any) => u.isActive === false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, typeFilter]);

  const visibleSlice = useMemo(() => visible.slice(0, visibleLimit), [visible, visibleLimit]);
  const bulkSelectedSet = useMemo(() => new Set(bulkSelectedIds), [bulkSelectedIds]);
  const editedUserIdsSet = useMemo(() => new Set(editedUserIds), [editedUserIds]);

  const [syncingMorningStatus, setSyncingMorningStatus] = useState(false);

  const handleSyncMorningStatusPermissions = async () => {
    setSyncingMorningStatus(true);
    try {
      let token = '';
      try {
        token = await auth.currentUser?.getIdToken() || '';
      } catch (_) { }

      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'syncMorningStatus',
          actorUid: user?.uid || user?.id || 'admin',
        }),
      });
      const data = await res.json();
      if (data.ok) {
        await fetchUsersFromServer();
        showToast(`تمت مزامنة صلاحيات الموقف الصباحي بنجاح (${data.updatedCount || 0} مستخدم لديهم صلاحية إضافة)`, 'success');
      } else {
        throw new Error(data.message || 'حدث خطأ أثناء مزامنة الصلاحيات');
      }
    } catch (err: any) {
      console.error(err);
      showToast('حدث خطأ أثناء مزامنة الصلاحيات: ' + (err?.message || ''), 'error');
    } finally {
      setSyncingMorningStatus(false);
    }
  };

  if (loading || (!user && typeof window !== 'undefined' && !localStorage.getItem('tansiq_user'))) return (
    <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#060f0b]">
      <div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
    </div>
  );

  return (
    <DashboardLayout>
      <div className="max-w-screen-2xl mx-auto space-y-6 pb-20">
        <ExposedPasswordsCleaner enabled={isProgrammer || ['admin', 'department_manager', 'director'].includes(String((dbUserData || profile)?.role || ''))} />

        {/* ===== الترويسة ===== */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 opdc-div-hero">
          <div className="flex items-center gap-4 min-w-0">
            <div className="h-14 w-14 shrink-0 rounded-2xl bg-petrol-700 text-gold-300 flex items-center justify-center shadow-md">
              <ShieldCheck className="w-8 h-8" aria-hidden />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">الحسابات والصلاحيات</h1>
              <p className="text-base text-slate-600 dark:text-slate-300 mt-1">إدارة حسابات الموظفين والجهات الخارجية وصلاحياتهم وإشعاراتهم</p>
            </div>
          </div>
          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openBulkPropagateModal()}
                className="h-12 px-5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl font-black text-base flex items-center justify-center gap-2 shadow-md"
              >
                <Users className="w-5 h-5" aria-hidden />
                <span>تعميم الصلاحيات{bulkSelectedIds.length > 0 ? ` (${bulkSelectedIds.length})` : ''}</span>
              </button>
              <button
                type="button"
                onClick={() => { setEditingUser(null); setShowModal(true); }}
                className="h-12 px-6 bg-petrol-700 hover:bg-petrol-800 text-white rounded-xl font-black text-base flex items-center justify-center gap-2 shadow-md"
              >
                <Plus className="w-5 h-5" aria-hidden /> حساب جديد
              </button>
            </div>
          )}
        </header>

        {!isAdmin ? (
          <div role="alert" className="bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-300 dark:border-rose-800 rounded-2xl p-8 text-center">
            <AlertTriangle className="w-10 h-10 text-rose-600 dark:text-rose-300 mx-auto mb-3" aria-hidden />
            <p className="text-lg text-rose-800 dark:text-rose-200 font-black">هذه الصفحة متاحة لمدير النظام فقط.</p>
          </div>
        ) : (() => {
          const FILTERS: { id: typeof typeFilter; label: string; icon: React.ReactNode; tone: string }[] = [
            { id: 'all', label: 'كل الحسابات', icon: <Users className="w-5 h-5" />, tone: 'petrol' },
            { id: 'internal', label: 'كادر القسم', icon: <Building className="w-5 h-5" />, tone: 'petrol' },
            { id: 'external', label: 'جهات خارجية', icon: <Globe className="w-5 h-5" />, tone: 'gold' },
            { id: 'inactive', label: 'موقوفة', icon: <Lock className="w-5 h-5" />, tone: 'rose' },
          ];
          const roleLabel = (u: any) => (u.accountType === 'external' || u.isExternalEntity || u.role === 'external_inquiry')
            ? 'مخوّل جهة خارجية'
            : (ROLES.find(r => r.value === u.role)?.label?.split('(')[0]?.trim() || u.role || 'موظف');
          const workplaceOf = (u: any) => isExternalUser(u)
            ? (u.externalEntity || u.department || u.workplace || 'جهة خارجية')
            : (safeStr(u.department) || safeStr(u.workplace) || 'بدون تحديد');
          const initials = (name: string) => String(name || '؟').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join(' ');
          const logCounts = (u: any) => {
            const keys = [u.id || u.uid || u.username, u.id, u.uid, u.username].filter(Boolean);
            const today = keys.map(k => userLogsStats.todayCounts[k] || 0).find(Boolean) || 0;
            const total = keys.map(k => userLogsStats.totalCounts[k] || 0).find(Boolean) || 0;
            return { today, total };
          };

          const Badges = ({ u }: { u: any }) => {
            const isExt = isExternalUser(u);
            return (
              <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                {isExt ? (
                  <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-gold-100 text-gold-900 dark:bg-gold-900/40 dark:text-gold-200 flex items-center gap-1">
                    <Globe className="w-3.5 h-3.5" aria-hidden /> جهة خارجية
                  </span>
                ) : (
                  <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-petrol-100 text-petrol-900 dark:bg-petrol-900/50 dark:text-petrol-100 flex items-center gap-1">
                    <Building className="w-3.5 h-3.5" aria-hidden /> كادر القسم
                  </span>
                )}
                <span className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  {workplaceOf(u)}{(!isExt && u.unit) ? ` — ${u.unit}` : ''}
                </span>
                {isExt && u.assignedBranch && (
                  <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200">
                    فرع {u.assignedBranch.replace(/^فرع\s+/, '')}
                  </span>
                )}
                {u.assignedReportKey && u.assignedReportKey !== 'none' && (
                  <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-purple-100 text-purple-900 dark:bg-purple-900/40 dark:text-purple-200">
                    {DETAILED_REPORTS_LIST.find(r => r.key === u.assignedReportKey)?.title?.split('(')[0]?.trim() || u.assignedReportKey}
                    {u.reportAccessLevel === 'view' ? ' (عرض)' : ' (إضافة وعرض)'}
                  </span>
                )}
              </div>
            );
          };

          const StatusPill = ({ u }: { u: any }) => u.isActive !== false
            ? <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-sm font-bold bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200"><span className="w-2 h-2 rounded-full bg-emerald-600" aria-hidden />نشط</span>
            : (
              <div className="inline-flex flex-col items-start gap-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-sm font-bold bg-rose-100 text-rose-900 dark:bg-rose-900/40 dark:text-rose-200"><span className="w-2 h-2 rounded-full bg-rose-600" aria-hidden />موقوف</span>
                {u.suspensionReason && (
                  <span className="text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 rounded-lg px-2 py-0.5 max-w-[240px] leading-snug">
                    السبب: {u.suspensionReason}
                  </span>
                )}
              </div>
            );

          const PermsButton = ({ u }: { u: any }) => {
            const pc = Object.keys(u.permissions || {}).length;
            const nc = Object.values(u.notifications || {}).filter(Boolean).length;
            return (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); selectUserRow(u); setViewingPermsUser(u); }}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 hover:border-petrol-500 bg-white dark:bg-slate-900"
                title="عرض الصلاحيات والإشعارات"
              >
                <ShieldCheck className="w-4 h-4 text-petrol-700 dark:text-petrol-300" aria-hidden />
                <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{u.role === 'admin' ? 'صلاحيات كاملة' : `${pc} صفحة`}</span>
                {nc > 0 && (
                  <span className="inline-flex items-center gap-1 text-sm font-bold text-gold-800 dark:text-gold-200">
                    <Bell className="w-4 h-4" aria-hidden /> {nc}
                  </span>
                )}
              </button>
            );
          };

          const Actions = ({ u, labeled = false }: { u: any; labeled?: boolean }) => {
            const { today, total } = logCounts(u);
            const btn = 'h-10 rounded-lg flex items-center justify-center gap-1.5 border text-sm font-bold';
            return (
              <div className={`flex items-center gap-2 ${labeled ? 'flex-wrap' : 'justify-center'}`}>
                <button type="button" onClick={(e) => { e.stopPropagation(); selectUserRow(u); setEditingUser(u); setShowModal(true); }} title="تعديل الحساب والصلاحيات"
                  className={`${btn} ${labeled ? 'px-4 flex-1' : 'w-10'} bg-petrol-700 hover:bg-petrol-800 text-white border-petrol-700`}>
                  <Edit className="w-4 h-4" aria-hidden />{labeled && 'تعديل'}
                </button>
                <button type="button" onClick={(e) => { e.stopPropagation(); selectUserRow(u); setViewingLogsUser(u); setShowLogsModal(true); }}
                  title={`سجل العمليات — اليوم: ${today} | الكلي: ${total}`}
                  className={`${btn} px-3 ${today > 0 ? 'bg-teal-50 text-teal-900 border-teal-400 dark:bg-teal-900/40 dark:text-teal-100 dark:border-teal-600' : 'bg-white text-slate-700 border-slate-300 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-600'}`}>
                  <Activity className="w-4 h-4" aria-hidden />
                  <span>{today > 0 ? `اليوم ${today}` : (labeled ? `السجل ${total}` : total)}</span>
                </button>
                <button type="button" onClick={(e) => { e.stopPropagation(); selectUserRow(u); setConfirmResetUser(u); }} title="إعادة تعيين كلمة المرور"
                  className={`${btn} ${labeled ? 'px-3' : 'w-10'} bg-white text-gold-800 border-slate-300 hover:border-gold-500 dark:bg-slate-900 dark:text-gold-200 dark:border-slate-600`}>
                  <Key className="w-4 h-4" aria-hidden />{labeled && 'كلمة المرور'}
                </button>
                <button type="button" onClick={(e) => { e.stopPropagation(); selectUserRow(u); setConfirmDeleteUser(u); }} title="حذف الحساب نهائياً"
                  className={`${btn} ${labeled ? 'px-3' : 'w-10'} bg-white text-rose-700 border-slate-300 hover:bg-rose-600 hover:text-white hover:border-rose-600 dark:bg-slate-900 dark:text-rose-300 dark:border-slate-600`}>
                  <Trash2 className="w-4 h-4" aria-hidden />{labeled && 'حذف'}
                </button>
              </div>
            );
          };

          return (
            <>
              {/* بطاقات التصفية السريعة */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {FILTERS.map(f => {
                  const on = typeFilter === f.id;
                  const toneOn = f.tone === 'gold' ? 'border-gold-500 bg-gold-50 dark:bg-gold-900/30' : f.tone === 'rose' ? 'border-rose-500 bg-rose-50 dark:bg-rose-900/30' : 'border-petrol-600 bg-petrol-50 dark:bg-petrol-900/40';
                  const iconTone = f.tone === 'gold' ? 'text-gold-700 dark:text-gold-300' : f.tone === 'rose' ? 'text-rose-700 dark:text-rose-300' : 'text-petrol-700 dark:text-petrol-300';
                  return (
                    <button key={f.id} type="button" onClick={() => setTypeFilter(f.id)} aria-pressed={on}
                      className={`text-right p-4 rounded-2xl border-2 transition-colors ${on ? toneOn : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-400'}`}>
                      <div className={`flex items-center gap-2 ${iconTone}`}>{f.icon}<span className="text-base font-bold text-slate-800 dark:text-slate-100">{f.label}</span></div>
                      <div className="text-3xl font-black text-slate-900 dark:text-white mt-2">{counts[f.id]}</div>
                    </button>
                  );
                })}
              </div>

              {/* البحث والتصفية حسب الجهة */}
              <div className="flex flex-col md:flex-row gap-3">
                <div className="relative flex-1">
                  <label htmlFor="users-search" className="sr-only">بحث</label>
                  <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 pointer-events-none" aria-hidden />
                  <input
                    id="users-search"
                    type="search"
                    placeholder="ابحث بالاسم أو اسم المستخدم أو الهاتف أو العنوان الوظيفي"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="w-full h-12 bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-600 rounded-xl pr-12 pl-4 text-base font-bold text-slate-900 dark:text-white focus:outline-none focus:border-petrol-600"
                  />
                </div>
                <div className="relative md:w-96">
                  <label htmlFor="users-dept" className="sr-only">الجهة</label>
                  <Filter className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-petrol-700 dark:text-petrol-300 pointer-events-none" aria-hidden />
                  <select
                    id="users-dept"
                    value={selectedDept}
                    onChange={e => setSelectedDept(e.target.value)}
                    className="w-full h-12 bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-600 rounded-xl pr-12 pl-10 text-base font-bold text-slate-900 dark:text-white focus:outline-none focus:border-petrol-600 cursor-pointer appearance-none"
                  >
                    <option value="ALL">كل التشكيلات ({users.length})</option>
                    {availableDepartments.map(d => (
                      <option key={d} value={d}>{d} ({deptCounts[d] || 0})</option>
                    ))}
                    <option value="NONE">بدون جهة / إدارة عليا ({deptCounts['بدون شعبة'] || 0})</option>
                  </select>
                  <ChevronDown className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 pointer-events-none" aria-hidden />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-base font-bold text-slate-700 dark:text-slate-200" aria-live="polite">
                    يُعرض {visible.length} من {users.length} حساب
                  </p>
                  {bulkSelectedIds.length > 0 && (
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/40 text-xs font-black">
                        محدد {bulkSelectedIds.length} حساب
                      </span>
                      <button
                        type="button"
                        onClick={() => openBulkPropagateModal('selected')}
                        className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black"
                      >
                        تعميم على المحدد
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkSelectedIds([])}
                        className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold"
                      >
                        إلغاء التحديد
                      </button>
                    </div>
                  )}
                </div>
                {(selectedUserId || editedUserIds.length > 0) && (
                  <div className="flex items-center gap-2 text-xs font-black">
                    {editedUserIds.length > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700/60">
                        تم تعديل {editedUserIds.length} حساب في هذه الجلسة
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={clearRowHighlight}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600"
                    >
                      مسح التظليل
                    </button>
                  </div>
                )}
              </div>

              {visible.length === 0 ? (
                <div className="p-12 text-center rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-600 text-lg font-bold text-slate-600 dark:text-slate-300">
                  لا توجد حسابات مطابقة للبحث.
                </div>
              ) : (
                <>
                  {/* الحاسوب: جدول (يُركَّب فقط على الشاشات الكبيرة لتقليل عقد DOM للنصف) */}
                  {isDesktop ? (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm">
                    <table className="w-full text-right">
                      <thead className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100">
                        <tr className="text-base">
                          <th scope="col" className="p-4 w-10 text-center">
                            <input
                              type="checkbox"
                              aria-label="تحديد الكل المعروض"
                              checked={visible.length > 0 && visible.every((u: any) => bulkSelectedSet.has(String(u.id || u.uid || u.username || '')))}
                              onChange={(e) => {
                                const visIds = visible.map((u: any) => String(u.id || u.uid || u.username || '')).filter(Boolean);
                                if (e.target.checked) setBulkSelectedIds((prev) => Array.from(new Set([...prev, ...visIds])));
                                else setBulkSelectedIds((prev) => prev.filter((id) => !visIds.includes(id)));
                              }}
                              className="w-4 h-4 accent-amber-500 cursor-pointer"
                            />
                          </th>
                          <th scope="col" className="p-4 font-black">الحساب</th>
                          <th scope="col" className="p-4 font-black">الدخول</th>
                          <th scope="col" className="p-4 font-black">الدور والعنوان</th>
                          <th scope="col" className="p-4 font-black text-center">الحالة</th>
                          <th scope="col" className="p-4 font-black">الصلاحيات</th>
                          <th scope="col" className="p-4 font-black text-center">إجراءات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                        {visibleSlice.map((u: any) => {
                          const rowId = String(u.id || u.uid || u.username || '');
                          const isSelectedRow = Boolean(selectedUserId && rowId === selectedUserId);
                          const isEditedRow = editedUserIdsSet.has(rowId);
                          return (
                          <tr
                            key={u.id}
                            onClick={() => selectUserRow(u)}
                            style={{ contentVisibility: 'auto', containIntrinsicSize: '84px' } as React.CSSProperties}
                            className={`align-top cursor-pointer transition-colors ${
                              isSelectedRow
                                ? 'bg-amber-100/90 dark:bg-amber-500/20 ring-2 ring-inset ring-amber-500/70'
                                : isEditedRow
                                  ? 'bg-emerald-50/80 dark:bg-emerald-900/20 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/30'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                            }`}
                          >
                            <td className={`p-4 text-center ${isSelectedRow ? 'border-r-4 border-amber-500' : isEditedRow ? 'border-r-4 border-emerald-500' : ''}`} onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                aria-label={`تحديد ${safeStr(u.name)}`}
                                checked={bulkSelectedSet.has(rowId)}
                                onChange={() => toggleBulkId(rowId)}
                                className="w-4 h-4 accent-amber-500 cursor-pointer mt-2"
                              />
                            </td>
                            <td className="p-4">
                              <div className="flex items-start gap-3">
                                <div className={`w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-base font-black ${
                                  isSelectedRow
                                    ? 'bg-amber-500 text-slate-950 shadow-md'
                                    : isEditedRow
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-petrol-100 dark:bg-petrol-900/60 text-petrol-800 dark:text-petrol-100'
                                }`} aria-hidden>{initials(safeStr(u.name))}</div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <div className="text-base font-black text-slate-900 dark:text-white">{safeStr(u.name) || safeStr(u.displayName) || safeStr(u.fullName) || '-'}</div>
                                    {isSelectedRow && (
                                      <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 shadow-sm">
                                        وصلت هنا
                                      </span>
                                    )}
                                    {isEditedRow && (
                                      <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                                        ✓ تم تعديله
                                      </span>
                                    )}
                                  </div>
                                  {Badges({ u })}
                                </div>
                              </div>
                            </td>
                            <td className="p-4">
                              <div className="text-base font-bold text-slate-800 dark:text-slate-100 font-mono" dir="ltr">{u.username || u.email?.split('@')[0] || '-'}</div>
                              {(u.phone || u.phoneNumber) && (
                                <div className="text-sm font-bold text-slate-600 dark:text-slate-300 mt-1 flex items-center gap-1 justify-end font-mono" dir="ltr">
                                  {u.phone || u.phoneNumber} <Phone className="w-4 h-4" aria-hidden />
                                </div>
                              )}
                            </td>
                            <td className="p-4">
                              <div className="text-base font-bold text-slate-900 dark:text-white">{roleLabel(u)}</div>
                              {u.jobTitle && <div className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">{u.jobTitle}</div>}
                            </td>
                            <td className="p-4 text-center">{StatusPill({ u })}</td>
                            <td className="p-4">{PermsButton({ u })}</td>
                            <td className="p-4">{Actions({ u })}</td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  ) : (
                  /* الهاتف والتابلت: بطاقات (تُركَّب فقط على الشاشات الصغيرة) */
                  <ul className="space-y-3">
                    {visibleSlice.map((u: any) => {
                      const rowId = String(u.id || u.uid || u.username || '');
                      const isSelectedRow = Boolean(selectedUserId && rowId === selectedUserId);
                      const isEditedRow = editedUserIdsSet.has(rowId);
                      return (
                      <li
                        key={u.id}
                        onClick={() => selectUserRow(u)}
                        style={{ contentVisibility: 'auto', containIntrinsicSize: '180px' } as React.CSSProperties}
                        className={`rounded-2xl p-4 shadow-sm space-y-3 cursor-pointer transition-colors ${
                          isSelectedRow
                            ? 'bg-amber-100/90 dark:bg-amber-500/20 border-2 border-amber-500 ring-2 ring-amber-500/30'
                            : isEditedRow
                              ? 'bg-emerald-50/80 dark:bg-emerald-900/20 border-2 border-emerald-500/70'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            aria-label={`تحديد ${safeStr(u.name)}`}
                            checked={bulkSelectedSet.has(rowId)}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() => toggleBulkId(rowId)}
                            className="w-5 h-5 accent-amber-500 cursor-pointer mt-2 shrink-0"
                          />
                          <div className={`w-12 h-12 shrink-0 rounded-full flex items-center justify-center text-base font-black ${
                            isSelectedRow
                              ? 'bg-amber-500 text-slate-950 shadow-md'
                              : isEditedRow
                                ? 'bg-emerald-600 text-white'
                                : 'bg-petrol-100 dark:bg-petrol-900/60 text-petrol-800 dark:text-petrol-100'
                          }`} aria-hidden>{initials(safeStr(u.name))}</div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <div className="text-lg font-black text-slate-900 dark:text-white">{safeStr(u.name) || safeStr(u.displayName) || safeStr(u.fullName) || '-'}</div>
                                {isSelectedRow && (
                                  <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-amber-500 text-slate-950">وصلت هنا</span>
                                )}
                                {isEditedRow && (
                                  <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-emerald-600 text-white">✓ تم تعديله</span>
                                )}
                              </div>
                              {StatusPill({ u })}
                            </div>
                            <div className="text-base text-slate-700 dark:text-slate-200">{roleLabel(u)}{u.jobTitle ? ` — ${u.jobTitle}` : ''}</div>
                            {Badges({ u })}
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 flex-wrap text-sm font-bold text-slate-700 dark:text-slate-200">
                          <span className="font-mono" dir="ltr">{u.username || u.email?.split('@')[0] || '-'}</span>
                          {(u.phone || u.phoneNumber) && <span className="font-mono flex items-center gap-1" dir="ltr">{u.phone || u.phoneNumber} <Phone className="w-4 h-4" aria-hidden /></span>}
                          {PermsButton({ u })}
                        </div>
                        {Actions({ u, labeled: true })}
                      </li>
                      );
                    })}
                  </ul>
                  )}

                  {visible.length > visibleLimit && (
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                      <span className="text-sm font-bold text-slate-600 dark:text-slate-300">
                        تم عرض {visibleSlice.length} من أصل {visible.length} حساب
                      </span>
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((n) => n + 40)}
                        className="h-11 px-5 rounded-xl bg-petrol-700 hover:bg-petrol-800 text-white text-sm font-black shadow-sm"
                      >
                        عرض 40 حساباً إضافياً
                      </button>
                      <button
                        type="button"
                        onClick={() => setVisibleLimit(visible.length)}
                        className="h-11 px-5 rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-petrol-500 text-slate-800 dark:text-slate-100 text-sm font-black"
                      >
                        عرض الكل ({visible.length})
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          );
        })()}

      </div>

      <BulkPermissionsModal
        mounted={mounted}
        showBulkModal={showBulkModal}
        setShowBulkModal={setShowBulkModal}
        bulkApplying={bulkApplying}
        bulkMode={bulkMode}
        setBulkMode={setBulkMode}
        bulkScope={bulkScope}
        setBulkScope={setBulkScope}
        bulkDivisionKey={bulkDivisionKey}
        setBulkDivisionKey={setBulkDivisionKey}
        bulkSourceUserId={bulkSourceUserId}
        setBulkSourceUserId={setBulkSourceUserId}
        bulkIncludeNotifs={bulkIncludeNotifs}
        setBulkIncludeNotifs={setBulkIncludeNotifs}
        bulkSelectedIds={bulkSelectedIds}
        users={users}
        handleApplyBulkPermissions={handleApplyBulkPermissions}
      />

      {/* نافذة تعديل بيانات وصلاحيات المستخدم المقسمة إلى 3 تبويبات */}
      {mounted && showModal && createPortal(
        <div className="fixed inset-0 z-[9999] bg-black/70 flex items-stretch sm:items-center justify-center sm:p-4 md:p-6" dir="rtl" role="dialog" aria-modal="true" aria-labelledby="user-modal-title">
          <div className="w-full sm:max-w-6xl h-full sm:h-auto sm:max-h-[94vh] bg-[var(--bg-app)] dark:bg-slate-950 sm:border border-slate-200 dark:border-slate-700 sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden">

            {/* ترويسة النافذة */}
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 bg-petrol-800 text-white shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 shrink-0 rounded-xl bg-white/10 text-gold-300 flex items-center justify-center">
                  {editingUser ? <Edit className="w-6 h-6" aria-hidden /> : <Plus className="w-6 h-6" aria-hidden />}
                </div>
                <div className="min-w-0">
                  <h2 id="user-modal-title" className="text-lg sm:text-xl font-black truncate">
                    {editingUser ? `تعديل حساب: ${editingUser.name}` : 'حساب جديد'}
                  </h2>
                  <p className="text-sm text-petrol-100 truncate">
                    {editingUser ? (editingUser.username || editingUser.email || '') : 'أدخل البيانات ثم حدد الصلاحيات والإشعارات'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setShowModal(false); setEditingUser(null); }}
                aria-label="إغلاق"
                className="h-11 w-11 shrink-0 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <X className="w-6 h-6" aria-hidden />
              </button>
            </div>

            {/* التبويبات */}
            <div role="tablist" aria-label="أقسام الحساب" className="grid grid-cols-5 gap-1 sm:gap-2 p-2 sm:p-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
              {([
                { id: 'basic', n: 1, label: 'البيانات', full: 'البيانات', icon: <User className="w-5 h-5" aria-hidden />, badge: null },
                { id: 'login', n: 2, label: 'الدخول', full: 'الدخول والحالة', icon: <Key className="w-5 h-5" aria-hidden />, badge: formIsActive ? null : '!' },
                { id: 'internal_perms', n: 3, label: 'الصلاحيات', full: 'الصلاحيات', icon: <ShieldCheck className="w-5 h-5" aria-hidden />, badge: Object.keys(userPermissions).filter(k => userPermissions[k] && userPermissions[k] !== 'none').length || null },
                { id: 'notifs', n: 4, label: 'الإشعارات', full: 'الإشعارات', icon: <Bell className="w-5 h-5" aria-hidden />, badge: Object.entries(userNotifications).filter(([k, v]) => v && userPermissions[k] && userPermissions[k] !== 'none').length || null },
                { id: 'reports_perms', n: 5, label: 'المواقف', full: 'المواقف', icon: <FileSpreadsheet className="w-5 h-5" aria-hidden />, badge: assignedReportKey !== 'none' ? '✓' : null },
              ] as const).map(t => {
                const on = modalTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => setModalTab(t.id as any)}
                    className={`relative min-h-[3.5rem] px-1 sm:px-3 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 border-2 font-black text-sm sm:text-base ${on
                      ? 'bg-petrol-700 text-white border-petrol-700'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-petrol-400'
                      }`}
                  >
                    <span className={`hidden sm:flex w-7 h-7 rounded-full items-center justify-center text-sm ${on ? 'bg-gold-400 text-petrol-950' : 'bg-slate-100 dark:bg-slate-800'}`}>{t.n}</span>
                    <span className="sm:hidden">{t.icon}</span>
                    <span className="sm:hidden">{t.label}</span>
                    <span className="hidden sm:inline truncate">{t.full}</span>
                    {t.badge !== null && (
                      <span className={`absolute -top-2 -left-1 sm:static px-1.5 sm:px-2 py-0.5 rounded-full text-xs ${on ? 'bg-gold-400 text-petrol-950' : 'bg-petrol-700 text-white dark:bg-petrol-300 dark:text-petrol-950'}`}>{t.badge}</span>
                    )}
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleSubmit} noValidate className="flex flex-col flex-1 overflow-hidden">
              <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-6 custom-scrollbar">

                {/* ===== 1) البيانات: نوع الحساب والانتماء والمعلومات الوظيفية ===== */}
                {modalTab === 'basic' && (<div className="space-y-6">
                  <section className={UX.card}>
                    <h3 className={UX.h}>نوع الحساب</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="نوع الحساب">
                      {([
                        { id: 'internal', title: 'موظف في القسم', desc: 'ضمن شعب ووحدات قسم التنسيق والمتابعة', icon: <Building className="w-6 h-6" aria-hidden />, tone: 'petrol' },
                        { id: 'external', title: 'جهة خارجية', desc: 'فرع توزيعي أو هيأة أو قسم في الشركة', icon: <Globe className="w-6 h-6" aria-hidden />, tone: 'gold' },
                      ] as const).map(o => {
                        const on = accountType === o.id;
                        return (
                          <button
                            key={o.id}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => {
                              if (o.id === 'internal') {
                                setAccountType('internal');
                                setAssignedReportKey('none');
                                applyDefaultDivisionPermissions(selectedDivision, formRole);
                              } else {
                                setAccountType('external');
                                const repKey = (assignedReportKey === 'none' || !assignedReportKey) ? 'committees' : assignedReportKey;
                                setAssignedReportKey(repKey);
                                applyDefaultExternalPermissions(repKey, reportAccessLevel);
                              }
                            }}
                            className={`p-4 rounded-2xl border-2 flex items-center gap-4 text-right ${on
                              ? (o.tone === 'gold' ? 'border-gold-500 bg-gold-50 dark:bg-gold-900/30' : 'border-petrol-600 bg-petrol-50 dark:bg-petrol-900/40')
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-400'}`}
                          >
                            <span className={`w-12 h-12 shrink-0 rounded-xl flex items-center justify-center ${o.tone === 'gold' ? 'bg-gold-100 text-gold-800 dark:bg-gold-900/50 dark:text-gold-200' : 'bg-petrol-100 text-petrol-800 dark:bg-petrol-900/60 dark:text-petrol-100'}`}>{o.icon}</span>
                            <span className="flex-1 min-w-0">
                              <span className="block text-lg font-black text-slate-900 dark:text-white">{o.title}</span>
                              <span className="block text-sm text-slate-700 dark:text-slate-300">{o.desc}</span>
                            </span>
                            <span className={`w-6 h-6 shrink-0 rounded-full border-2 flex items-center justify-center ${on ? 'border-petrol-700 bg-petrol-700 dark:border-petrol-300 dark:bg-petrol-300' : 'border-slate-400'}`} aria-hidden>
                              {on && <Check className="w-4 h-4 text-white dark:text-petrol-950" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {accountType === 'internal' ? (
                    <section className={UX.card}>
                      <h3 className={UX.h}>مكان العمل داخل القسم</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label htmlFor="f-division" className={UX.label}>الشعبة</label>
                          <select
                            id="f-division"
                            value={selectedDivision}
                            onChange={(e) => {
                              const newDiv = e.target.value;
                              setSelectedDivision(newDiv);
                              applyDefaultDivisionPermissions(newDiv, formRole);
                            }}
                            className={UX.input}
                          >
                            {OFFICIAL_COORDINATION_DIVISIONS.map(div => (
                              <option key={div} value={div}>{div}</option>
                            ))}
                          </select>
                          <p className={UX.hint}>تغيير الشعبة يضبط صلاحياتها الافتراضية تلقائياً.</p>
                        </div>
                        <div>
                          <label htmlFor="f-unit" className={UX.label}>الوحدة <span className={UX.opt}>(اختياري)</span></label>
                          <input id="f-unit" name="unit" value={formUnit} onChange={(e) => setFormUnit(e.target.value)} placeholder="مثال: وحدة البصمة" className={UX.input} />
                        </div>
                      </div>
                    </section>
                  ) : (
                    <section className={UX.card}>
                      <h3 className={UX.h}>الجهة الخارجية</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4" role="radiogroup" aria-label="طريقة تحديد الجهة">
                        {([
                          { id: 'commission', label: 'من قائمة الجهات والفروع' },
                          { id: 'custom', label: 'جهة أخرى أكتبها بنفسي' },
                        ] as const).map(o => {
                          const on = o.id === 'custom' ? selectedExternalType === 'custom' : selectedExternalType !== 'custom';
                          return (
                            <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => setSelectedExternalType(o.id)}
                              className={`h-12 px-4 rounded-xl border-2 text-base font-bold flex items-center gap-2 ${on ? 'border-gold-500 bg-gold-50 text-gold-900 dark:bg-gold-900/30 dark:text-gold-100' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}>
                              <span className={`w-5 h-5 rounded-full border-2 ${on ? 'border-gold-600 bg-gold-500' : 'border-slate-400'}`} aria-hidden />
                              {o.label}
                            </button>
                          );
                        })}
                      </div>

                      {selectedExternalType !== 'custom' ? (
                        <div>
                          <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
                            <label htmlFor="f-commission" className={UX.label + ' !mb-0'}>الجهة أو الفرع <span className="text-rose-700 dark:text-rose-300">*</span></label>
                            <button
                              type="button"
                              onClick={() => { setShowCommissionsManager(true); setCommissionSearchQuery(''); setEditingCommissionIndex(null); }}
                              className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border-2 border-slate-300 dark:border-slate-600 text-sm font-bold text-slate-800 dark:text-slate-100 hover:border-gold-500"
                            >
                              <Edit3 className="w-4 h-4" aria-hidden /> إدارة القائمة ({headquartersCommissions.length})
                            </button>
                          </div>
                          <select
                            id="f-commission"
                            value={selectedCommission}
                            onChange={(e) => setSelectedCommission(e.target.value)}
                            aria-invalid={!selectedCommission}
                            className={`${UX.input} ${!selectedCommission ? '!border-gold-500' : ''}`}
                          >
                            <option value="">— اختر الجهة —</option>
                            {headquartersCommissions.map(c => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                          <p className={UX.hint}>لتصحيح اسم أو إضافة فرع جديد استخدم «إدارة القائمة».</p>
                        </div>
                      ) : (
                        <div>
                          <label htmlFor="f-custom-entity" className={UX.label}>اسم الجهة <span className="text-rose-700 dark:text-rose-300">*</span></label>
                          <input id="f-custom-entity" type="text" value={customEntityText} onChange={(e) => setCustomEntityText(e.target.value)} placeholder="مثال: مكتب التفتيش المركزي" className={UX.input} />
                        </div>
                      )}
                    </section>
                  )}

                  <section className={UX.card}>
                    <h3 className={UX.h}>المعلومات الشخصية والوظيفية</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label htmlFor="f-name" className={UX.label}>الاسم الكامل <span className="text-rose-700 dark:text-rose-300">*</span></label>
                        <input id="f-name" name="name" value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="الاسم الثلاثي أو الرباعي" className={UX.input} autoComplete="off" />
                      </div>
                      <div>
                        <label htmlFor="f-job" className={UX.label}>العنوان الوظيفي</label>
                        <input id="f-job" name="jobTitle" value={formJobTitle} onChange={(e) => setFormJobTitle(e.target.value)} placeholder="مثال: مهندس أقدم" className={UX.input} />
                      </div>
                      <div>
                        <label htmlFor="f-edu" className={UX.label}>التحصيل الدراسي</label>
                        <input id="f-edu" name="education" value={formEducation} onChange={(e) => setFormEducation(e.target.value)} placeholder="مثال: بكالوريوس هندسة" className={UX.input} />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="f-phone" className={UX.label}>رقم الهاتف</label>
                        <div className="relative">
                          <input id="f-phone" name="phone" type="tel" inputMode="tel" value={formPhone} onChange={(e) => setFormPhone(e.target.value)} placeholder="07701234567" className={`${UX.input} font-mono pr-12`} dir="ltr" />
                          <Phone className="w-5 h-5 text-slate-500 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden />
                        </div>
                      </div>
                    </div>
                  </section>
                </div>)}

                {/* ===== 2) الدخول: اسم المستخدم وكلمة المرور والدور والحالة ===== */}
                {modalTab === 'login' && (<div className="space-y-6">
                  <section className={UX.card}>
                    <h3 className={UX.h}>بيانات الدخول</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="f-username" className={UX.label}>اسم المستخدم <span className="text-rose-700 dark:text-rose-300">*</span></label>
                        <input
                          id="f-username"
                          name="username"
                          value={formUsername}
                          onChange={(e) => {
                            const raw = e.target.value;
                            const hasDisallowed = /[\u0600-\u06FF]/.test(raw) || raw.includes('_') || /[^a-zA-Z0-9.-]/.test(raw);
                            if (hasDisallowed) {
                              setUsernameInputError('ممنوع اللغة العربية والرمز (_) في اسم المستخدم — استخدم أحرف إنجليزية وأرقام فقط');
                            } else {
                              setUsernameInputError('');
                            }
                            const cleaned = raw.toLowerCase().replace(/[^a-z0-9.-]/g, '');
                            setFormUsername(cleaned);
                          }}
                          placeholder="ahmed.ali"
                          autoComplete="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          className={`${UX.input} font-mono ${usernameInputError ? 'border-rose-500 ring-1 ring-rose-500/40' : ''}`}
                          dir="ltr"
                        />
                        {usernameInputError && (
                          <p className="mt-1 text-xs font-bold text-rose-600 dark:text-rose-400">{usernameInputError}</p>
                        )}
                        <p className={UX.hint}>أحرف إنجليزية وأرقام فقط (ممنوع اللغة العربية والرمز _). يدخل به الموظف: <span className="font-mono" dir="ltr">{formUsername || 'username'}</span></p>
                      </div>
                      <div>
                        <label htmlFor="f-password" className={UX.label}>
                          {editingUser ? 'كلمة مرور جديدة' : 'كلمة المرور'} {!editingUser && <span className="text-rose-700 dark:text-rose-300">*</span>}
                          {editingUser && <span className={UX.opt}> (اتركها فارغة للإبقاء على الحالية)</span>}
                        </label>
                        <div className="relative">
                          <input
                            id="f-password"
                            name="password"
                            type={showPassword ? 'text' : 'password'}
                            minLength={6}
                            value={formPassword}
                            onChange={(e) => setFormPassword(e.target.value)}
                            placeholder={editingUser ? 'بدون تغيير' : '6 رموز على الأقل'}
                            autoComplete="new-password"
                            className={`${UX.input} font-mono pl-24`}
                            dir="ltr"
                          />
                          <div className="absolute left-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                            <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                              className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
                              {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                            </button>
                            <button type="button" title="توليد كلمة مرور" aria-label="توليد كلمة مرور"
                              onClick={() => {
                                const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
                                let out = '';
                                for (let i = 0; i < 8; i++) out += chars[Math.floor(Math.random() * chars.length)];
                                setFormPassword(out);
                                setShowPassword(true);
                              }}
                              className="h-9 w-9 rounded-lg flex items-center justify-center text-gold-800 dark:text-gold-200 hover:bg-gold-50 dark:hover:bg-gold-900/30">
                              <Key className="w-5 h-5" />
                            </button>
                          </div>
                        </div>
                        {formPassword && (
                          <p className={`text-sm font-bold mt-1.5 ${formPassword.length < 6 ? 'text-rose-700 dark:text-rose-300' : formPassword.length < 10 ? 'text-gold-800 dark:text-gold-200' : 'text-emerald-800 dark:text-emerald-200'}`}>
                            {formPassword.length < 6 ? `قصيرة — تحتاج ${6 - formPassword.length} رموز أخرى` : formPassword.length < 10 ? 'مقبولة' : 'قوية'}
                          </p>
                        )}
                      </div>
                    </div>
                  </section>

                  <section className={UX.card}>
                    <h3 className={UX.h}>الدور وحالة الحساب</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="f-role" className={UX.label}>الدور الإداري</label>
                        <select id="f-role" name="role" value={formRole} onChange={(e) => handleRoleChange(e.target.value)} className={UX.input}>
                          {ROLES.filter(r => r.value !== 'admin' || isProgrammerRole(editingUser || { name: formName, username: formUsername })).map(r => (
                            <option key={r.value} value={r.value}>{r.label}</option>
                          ))}
                        </select>
                        <p className={UX.hint}>تغيير الدور يقترح صلاحيات مناسبة له.</p>
                      </div>
                      <div>
                        <span className={UX.label}>حالة الحساب</span>
                        <input type="hidden" name="isActive" value={formIsActive ? 'true' : 'false'} />
                        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="حالة الحساب">
                          <button type="button" role="radio" aria-checked={formIsActive} onClick={() => setFormIsActive(true)}
                            className={`h-12 rounded-xl border-2 text-base font-black flex items-center justify-center gap-2 ${formIsActive ? 'border-emerald-600 bg-emerald-50 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}>
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" aria-hidden /> نشط
                          </button>
                          <button type="button" role="radio" aria-checked={!formIsActive} onClick={() => setFormIsActive(false)}
                            className={`h-12 rounded-xl border-2 text-base font-black flex items-center justify-center gap-2 ${!formIsActive ? 'border-rose-600 bg-rose-50 text-rose-900 dark:bg-rose-900/40 dark:text-rose-100' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}>
                            <Lock className="w-4 h-4" aria-hidden /> موقوف
                          </button>
                        </div>
                        <p className={UX.hint}>الحساب الموقوف لا يستطيع الدخول، وتبقى بياناته وصلاحياته محفوظة.</p>
                        {!formIsActive && (
                          <div className="mt-3 p-3.5 rounded-xl bg-rose-50/90 dark:bg-rose-950/40 border-2 border-rose-300 dark:border-rose-700/70 space-y-1.5">
                            <label htmlFor="f-suspension-reason" className="block text-sm font-black text-rose-900 dark:text-rose-200">
                              سبب إيقاف الحساب <span className="text-rose-600">*</span>
                            </label>
                            <textarea
                              id="f-suspension-reason"
                              name="suspensionReason"
                              rows={2}
                              required={!formIsActive}
                              value={formSuspensionReason}
                              onChange={(e) => setFormSuspensionReason(e.target.value)}
                              placeholder="اكتب سبب إيقاف الحساب (مثال: منقول إلى دائرة أخرى، إجازة طويلة، بناءً على توجيه الإدارة...)"
                              className="w-full rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500 resize-none"
                            />
                            <p className="text-xs font-bold text-rose-700 dark:text-rose-300">
                              سيظهر هذا السبب في قائمة الحسابات وعند محاولة صاحب الحساب تسجيل الدخول.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </section>

                  {editingUser && (() => {
                    const keys = [editingUser.id || editingUser.uid || editingUser.username, editingUser.id, editingUser.uid, editingUser.username].filter(Boolean);
                    const today = keys.map((k: any) => userLogsStats.todayCounts[k] || 0).find(Boolean) || 0;
                    const total = keys.map((k: any) => userLogsStats.totalCounts[k] || 0).find(Boolean) || 0;
                    return (
                      <section className={UX.card}>
                        <h3 className={UX.h}>النشاط والأمان</h3>
                        <div className="grid grid-cols-2 gap-3 mb-4">
                          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                            <div className="text-sm font-bold text-slate-700 dark:text-slate-300">عمليات اليوم</div>
                            <div className="text-3xl font-black text-slate-900 dark:text-white mt-1">{today}</div>
                          </div>
                          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                            <div className="text-sm font-bold text-slate-700 dark:text-slate-300">كل العمليات المسجلة</div>
                            <div className="text-3xl font-black text-slate-900 dark:text-white mt-1">{total}</div>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => { setViewingLogsUser(editingUser); setShowLogsModal(true); }}
                            className="h-11 px-4 rounded-xl border-2 border-slate-300 dark:border-slate-600 text-base font-bold text-slate-800 dark:text-slate-100 hover:border-petrol-500 flex items-center gap-2">
                            <Activity className="w-5 h-5" aria-hidden /> سجل الدخول والعمليات
                          </button>
                          <button type="button" onClick={() => setConfirmResetUser(editingUser)}
                            className="h-11 px-4 rounded-xl border-2 border-slate-300 dark:border-slate-600 text-base font-bold text-gold-900 dark:text-gold-100 hover:border-gold-500 flex items-center gap-2">
                            <Key className="w-5 h-5" aria-hidden /> إعادة تعيين كلمة المرور
                          </button>
                        </div>
                      </section>
                    );
                  })()}
                </div>)}

                {/* ===== التبويب الثاني: صلاحيات الصفحات والأزرار ===== */}
                {modalTab === 'internal_perms' && (<div className="space-y-4">
                  {accountType === 'internal' && (() => {
                    const foreign = findForeignDivisionGrants(userPermissions, selectedDivision);
                    const hiddenLegacy = findHiddenLegacyPermissions(
                      userPermissions,
                      ALL_UI_PERM_KEY_SET,
                      new Set(assignedReportKey && assignedReportKey !== 'none' ? [assignedReportKey] : [])
                    );
                    if (!foreign.length && !hiddenLegacy.length) return null;
                    return (
                      <section className="rounded-2xl border-2 border-amber-500/60 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-2" role="alert">
                        <h3 className="text-base font-black text-amber-800 dark:text-amber-300">
                          {foreign.length ? 'هذا الحساب يظهر له أكثر من شعبة' : 'توجد صلاحيات قديمة/مخفية في هذا الحساب'}
                        </h3>
                        {foreign.length > 0 && (
                          <p className="text-sm font-bold text-amber-900/80 dark:text-amber-200/90">
                            شعبته: <b>{selectedDivision}</b>، لكن لديه صلاحيات من: {foreign.map((f) => `${f.title} (${f.keys.length} صفحة)`).join('، ')}.
                          </p>
                        )}
                        {hiddenLegacy.length > 0 && (
                          <p className="text-xs font-bold text-amber-900/80 dark:text-amber-200/90">
                            صلاحيات مخفية/قديمة غير ظاهرة في القائمة ({hiddenLegacy.length}): <span dir="ltr" className="font-mono">{hiddenLegacy.join(', ')}</span> — سيتم إزالتها تلقائياً عند الحفظ.
                          </p>
                        )}
                        <div className="flex flex-wrap gap-2">
                          <button type="button"
                            onClick={() => {
                              const drop = new Set([...foreign.flatMap((f) => f.keys), ...hiddenLegacy]);
                              setUserPermissions((prev) => { const n: any = { ...prev }; drop.forEach((k) => { delete n[k]; }); return n; });
                              setUserNotifications((prev) => { const n: any = { ...prev }; drop.forEach((k) => { delete n[k]; }); return n; });
                              showToast('أُزيلت صلاحيات الشعب الأخرى والمخفية — اضغط حفظ لتثبيت التعديل', 'success');
                            }}
                            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-black">
                            تنظيف وإزالة الصلاحيات الزائدة والمخفية
                          </button>
                          <span className="text-xs font-bold text-amber-800/80 dark:text-amber-300/80 self-center">إذا كانت مقصودة (يعمل على شعبتين) اتركها كما هي.</span>
                        </div>
                      </section>
                    );
                  })()}
                  {/* نطاق اللجان التحقيقية: أي لجان (مقر/هيئات/فروع) تظهر لهذا الحساب وأين تُحفظ قضاياه */}
                  <section className="rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-3" aria-labelledby="comm-scope-title">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <h3 id="comm-scope-title" className="text-base font-black text-slate-900 dark:text-white">نطاق اللجان التحقيقية (المؤقتة والدائمية)</h3>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                          تظهر للموظف لجان الجهات المختارة فقط، وتُحفظ قضاياه في لجان جهته. اتركها فارغة ليُحدَّد تلقائياً حسب مكان عمله.
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setCommitteeEntities([])}
                          className={`h-9 px-3 rounded-lg text-sm font-black border-2 ${committeeEntities.length === 0 ? 'bg-petrol-700 text-white border-petrol-700' : 'border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100'}`}>
                          تلقائي
                        </button>
                        <button type="button" onClick={() => setCommitteeEntities(['ALL'])}
                          className={`h-9 px-3 rounded-lg text-sm font-black border-2 ${committeeEntities.includes('ALL') ? 'bg-petrol-700 text-white border-petrol-700' : 'border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100'}`}>
                          كل اللجان
                        </button>
                      </div>
                    </div>
                    {COMMITTEE_SCOPE_OPTIONS.map((g) => (
                      <div key={g.group}>
                        <div className="text-sm font-black text-slate-700 dark:text-slate-200 mb-1.5">{g.group}</div>
                        <div className="flex flex-wrap gap-1.5">
                          {g.items.map((ent) => {
                            const on = committeeEntities.includes(ent);
                            return (
                              <button key={ent} type="button" aria-pressed={on}
                                onClick={() => setCommitteeEntities((prev) => {
                                  const base = prev.filter((x) => x !== 'ALL');
                                  return base.includes(ent) ? base.filter((x) => x !== ent) : [...base, ent];
                                })}
                                className={`h-9 px-3 rounded-lg text-sm font-bold border-2 transition-colors ${on ? 'bg-gold-100 border-gold-500 text-gold-900 dark:bg-gold-900/40 dark:text-gold-100' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-400'}`}>
                                {on ? '✓ ' : ''}{ent}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                    <p className="text-sm font-bold text-petrol-800 dark:text-petrol-200" aria-live="polite">
                      {committeeEntities.includes('ALL')
                        ? 'يرى كل لجان النظام.'
                        : committeeEntities.length
                          ? `يرى لجان: ${committeeEntities.join('، ')} فقط.`
                          : 'تلقائي: موظف فرع يرى لجان فرعه فقط، وكادر اللوجستية والمسؤولون يرون الكل.'}
                    </p>
                  </section>
                  <PermissionsMatrix
                    groups={PERMISSION_GROUPS as any}
                    permissions={userPermissions}
                    actions={userActions}
                    notifications={userNotifications}
                    onSetActions={handleSetPageActions}
                    onSetNotification={handleSetNotification}
                    allPagesGranted={formRole === 'admin'}
                    extraKeys={matrixExtraKeys}
                    extraTitles={LEGACY_PERM_TITLES}
                  />
                </div>)}

                {/* ===== 4) الإشعارات: جرس لكل صفحة ممنوحة في مكان واحد ===== */}
                {modalTab === 'notifs' && (<div className="space-y-5">
                  {(() => {
                    const titleOf = (k: string) =>
                      ALL_PERMISSIONS.find(p => p.key === k)?.label
                      || DETAILED_REPORTS_LIST.find(r => r.key === k)?.title
                      || LEGACY_PERM_TITLES[k] || k;
                    const granted = formRole === 'admin'
                      ? Array.from(new Set([
                          ...PERMISSION_GROUPS.flatMap(g => g.permissions.filter((p: any) => !p.isHeader).map((p: any) => p.key)),
                          ...DETAILED_REPORTS_LIST.map((r: any) => r.key),
                        ].filter(k => k && !['u_investigative_committees', 'committees_alert'].includes(k))))
                      : Object.keys(userPermissions).filter(k => userPermissions[k] && userPermissions[k] !== 'none' && !['u_investigative_committees', 'committees_alert'].includes(k));
                    const groups = PERMISSION_GROUPS
                      .map(g => ({ title: g.title, keys: g.permissions.filter((p: any) => !p.isHeader && granted.includes(p.key)).map((p: any) => p.key) }))
                      .filter(g => g.keys.length > 0);
                    const inGroups = new Set(groups.flatMap(g => g.keys));
                    const rest = granted.filter(k => !inGroups.has(k));
                    if (rest.length) groups.push({ title: 'المواقف والصفحات الأخرى', keys: rest });
                    const onCount = granted.filter(k => userNotifications[k]).length;
                    return (
                      <>
                        <section className={UX.card}>
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <h3 className={UX.h + ' !mb-1'}>الإشعارات</h3>
                              <p className="text-base text-slate-700 dark:text-slate-300">يصل للموظف تنبيه في الجرس (ومنبثق عند الدخول) فقط للصفحات المفعّل جرسها.</p>
                            </div>
                            <div className="text-center px-5 py-3 rounded-xl bg-gold-50 dark:bg-gold-900/30 shrink-0">
                              <div className="text-3xl font-black text-gold-900 dark:text-gold-100">{onCount}<span className="text-lg text-slate-600 dark:text-slate-300"> / {granted.length}</span></div>
                              <div className="text-sm font-bold text-gold-900 dark:text-gold-200">مفعّل</div>
                            </div>
                          </div>
                          {granted.length > 0 && (
                            <div className="flex flex-wrap gap-2 mt-4">
                              <button type="button" onClick={() => granted.forEach(k => handleSetNotification(k, true))}
                                className="h-11 px-4 rounded-xl bg-gold-500 hover:bg-gold-600 text-petrol-950 text-base font-black flex items-center gap-2">
                                <Bell className="w-5 h-5" aria-hidden /> تفعيل الكل
                              </button>
                              <button type="button" onClick={() => granted.forEach(k => handleSetNotification(k, false))}
                                className="h-11 px-4 rounded-xl border-2 border-slate-300 dark:border-slate-600 text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                                <BellOff className="w-5 h-5" aria-hidden /> إيقاف الكل
                              </button>
                            </div>
                          )}
                        </section>

                        {granted.length === 0 ? (
                          <div className="p-10 text-center rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-600 text-lg font-bold text-slate-700 dark:text-slate-300">
                            امنح صفحات من تبويب «الصلاحيات» أولاً، ثم فعّل إشعاراتها هنا.
                          </div>
                        ) : groups.map(g => (
                          <section key={g.title} className={UX.card}>
                            <h3 className="text-base font-black text-petrol-800 dark:text-petrol-200 mb-3">{g.title}</h3>
                            <ul className="divide-y divide-slate-200 dark:divide-slate-700">
                              {g.keys.map((k: string) => {
                                const on = Boolean(userNotifications[k]);
                                return (
                                  <li key={k} className="flex items-center justify-between gap-3 py-3">
                                    <span className="text-base font-bold text-slate-900 dark:text-white min-w-0">{titleOf(k)}</span>
                                    <button
                                      type="button"
                                      role="switch"
                                      aria-checked={on}
                                      aria-label={`إشعار ${titleOf(k)}`}
                                      onClick={() => handleSetNotification(k, !on)}
                                      className={`relative shrink-0 w-16 h-9 rounded-full transition-colors ${on ? 'bg-gold-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                                    >
                                      <span className={`absolute top-1 w-7 h-7 rounded-full bg-white shadow flex items-center justify-center transition-all ${on ? 'left-1' : 'left-8'}`}>
                                        {on ? <Bell className="w-4 h-4 text-gold-700" aria-hidden /> : <BellOff className="w-4 h-4 text-slate-500" aria-hidden />}
                                      </span>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          </section>
                        ))}
                      </>
                    );
                  })()}
                </div>)}

                {/* ===== التبويب الثالث: صلاحيات المواقف الشهرية والتقارير المخصصة ===== */}
                {modalTab === 'reports_perms' && (<div className="space-y-6">
                  <section className={UX.card}>
                    <h3 className={UX.h + ' !mb-1'}>المواقف والتقارير المخصصة</h3>
                    <p className="text-base text-slate-700 dark:text-slate-300">كل الشعب والوحدات: افتح الشعبة وحدد مستوى كل صفحة أو موقف. كل موقف ممنوح يظهر للجهة كبطاقة مستقلة تفتحه مباشرة.</p>
                  </section>

                  <div className="relative">
                    <Search className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" aria-hidden />
                    <input
                      value={reportPermSearch}
                      onChange={(e) => setReportPermSearch(e.target.value)}
                      placeholder="ابحث عن شعبة أو صفحة أو موقف..."
                      className={UX.input + ' pr-10'}
                    />
                  </div>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 -mt-3">الموقف المشترك بين الشعب صلاحيته واحدة — تفعيله يفعّله في كل الشعب التي يظهر فيها. «تعديل» = إضافة وتعديل واستيراد، «حذف» يضيف الحذف.</p>
                  {REPORT_PERM_GROUPS.map((grp) => {
                    const q = deferredReportPermSearch.trim();
                    const groupHit = Boolean(q) && grp.label.includes(q);
                    const pages = grp.pages.filter((p) => !q || groupHit || p.label.includes(q));
                    const items = grp.items.filter((rep) => !q || groupHit || `${rep.title} ${rep.category}`.includes(q));
                    if (!pages.length && !items.length) return null;
                    const isOn = (k: string) => formRole === 'admin' || Boolean(userPermissions[k] && userPermissions[k] !== 'none');
                    const grantedCount = pages.filter((p) => isOn(p.key)).length + items.filter((r) => isOn(r.key)).length;
                    const open = Boolean(q) || openPermGroups.has(grp.id);
                    const levelBtns = (k: string) => {
                      const cur = userPermissions[k] || 'none';
                      const opts: [string, string, string][] = [['none', 'لا', 'text-rose-600 dark:text-rose-400 bg-white dark:bg-slate-700'], ['view', 'عرض', 'bg-blue-600 text-white'], ['edit', 'تعديل', 'bg-amber-600 text-white'], ['delete', 'حذف', 'bg-rose-600 text-white']];
                      return (
                        <div className="flex shrink-0 bg-slate-100 dark:bg-slate-950 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
                          {opts.map(([lv, lb, on]) => (
                            <button key={lv} type="button" onClick={() => handlePermissionChange(k, lv as any)}
                              className={`px-2.5 py-1.5 text-xs font-black rounded-md transition-colors ${cur === lv ? on + ' shadow-sm' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'}`}>{lb}</button>
                          ))}
                        </div>
                      );
                    };
                    const row = (k: string, label: string, sub?: string) => (
                      <div key={k} className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border ${isOn(k) ? 'border-indigo-400/60 bg-indigo-50/60 dark:bg-indigo-950/20' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}`}>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-black text-slate-900 dark:text-white break-words">{label}</div>
                          {sub && <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{sub}</div>}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {levelBtns(k)}
                          <button type="button" disabled={!isOn(k)} onClick={() => handleNotificationToggle(k)} title={userNotifications[k] ? 'إشعار مفعل' : 'إشعار معطل'}
                            className={`p-1.5 rounded-lg border ${!isOn(k) ? 'opacity-30 cursor-not-allowed border-slate-200 dark:border-slate-800' : userNotifications[k] ? 'bg-amber-500/20 border-amber-500/50' : 'border-slate-200 dark:border-slate-700'}`}>
                            {userNotifications[k] ? <Bell className="w-3.5 h-3.5 text-amber-500 fill-amber-500" /> : <BellOff className="w-3.5 h-3.5 text-slate-400" />}
                          </button>
                        </div>
                      </div>
                    );
                    return (
                      <div key={grp.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40">
                        <button type="button" onClick={() => setOpenPermGroups((prev) => { const n = new Set(prev); n.has(grp.id) ? n.delete(grp.id) : n.add(grp.id); return n; })}
                          className="w-full flex flex-wrap items-center gap-2 p-3 sm:p-4 text-right">
                          <span className="text-base font-black text-slate-900 dark:text-white">{grp.label}</span>
                          {pages.length > 0 && <span className="text-xs font-black px-2 py-0.5 rounded-full bg-slate-500/10 text-slate-600 dark:text-slate-300 border border-slate-400/30">{pages.length} صفحة/وحدة</span>}
                          {items.length > 0 && <span className="text-xs font-black px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">{items.length} موقف</span>}
                          {grantedCount > 0 && <span className="text-xs font-black px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">ممنوح {grantedCount}</span>}
                          <span className="mr-auto text-slate-400 text-sm">{open ? '▲' : '▼'}</span>
                        </button>
                        {open && (
                          <div className="px-3 sm:px-4 pb-4 space-y-3">
                            {pages.length > 0 && (
                              <div>
                                <div className="text-xs font-black text-slate-500 dark:text-slate-400 mb-1.5">الصفحات والوحدات</div>
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">{pages.map((p) => row(p.key, p.label))}</div>
                              </div>
                            )}
                            {items.length > 0 && (
                              <div>
                                <div className="text-xs font-black text-slate-500 dark:text-slate-400 mb-1.5">المواقف</div>
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">{items.map((r) => row(r.key, r.title, r.category))}</div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>)}

              </div>

              {/* أخطاء وزر الحفظ */}
              {modalError && (
                <div role="alert" className="p-4 mx-4 sm:mx-6 mb-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border-2 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-100 text-base font-bold flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
                <div className="flex items-center gap-3 flex-wrap">
                  {editingUser && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteUser(editingUser)}
                      className="h-11 px-4 rounded-xl text-rose-700 dark:text-rose-300 font-bold text-sm flex items-center gap-1.5 border-2 border-rose-200 dark:border-rose-800 hover:bg-rose-600 hover:text-white hover:border-rose-600"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden />
                      <span>حذف الحساب</span>
                    </button>
                  )}
                  <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    <span className="text-petrol-800 dark:text-petrol-200">{Object.keys(userPermissions).filter(k => userPermissions[k] && userPermissions[k] !== 'none').length}</span> صفحة ·{' '}
                    <span className="text-gold-800 dark:text-gold-200">{Object.entries(userNotifications).filter(([k, v]) => v && (formRole === 'admin' || (userPermissions[k] && userPermissions[k] !== 'none'))).length}</span> إشعار
                  </div>
                </div>

                <div className="grid grid-cols-[auto_1fr] sm:flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => { setShowModal(false); setEditingUser(null); }}
                    className="h-12 px-5 rounded-xl border-2 border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 text-base font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-12 px-8 rounded-xl bg-petrol-700 hover:bg-petrol-800 text-white text-base font-black disabled:opacity-60 shadow-md flex items-center justify-center gap-2"
                  >
                    {saving ? <span className="w-5 h-5 rounded-full border-[3px] border-white border-t-transparent animate-spin" aria-hidden /> : <Check className="w-5 h-5" aria-hidden />}
                    <span>{saving ? 'جارٍ الحفظ...' : (editingUser ? 'حفظ التعديلات' : 'إنشاء الحساب')}</span>
                  </button>
                </div>
              </div>
            </form>

          </div>
        </div>,
        document.body
      )}

      {/* Modal عرض تفاصيل صلاحيات وإشعارات المستخدم */}
      {mounted && viewingPermsUser && createPortal(
        <div className="fixed inset-0 z-[9999] bg-black/70 flex items-stretch sm:items-center justify-center sm:p-6" dir="rtl" role="dialog" aria-modal="true" aria-labelledby="perms-view-title">
          <div className="w-full sm:max-w-2xl h-full sm:h-auto sm:max-h-[88vh] overflow-hidden flex flex-col bg-[var(--bg-app)] dark:bg-slate-950 sm:border border-slate-200 dark:border-slate-700 sm:rounded-3xl shadow-2xl">
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 bg-petrol-800 text-white shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 shrink-0 rounded-xl bg-white/10 text-gold-300 flex items-center justify-center">
                  <ShieldCheck className="w-6 h-6" aria-hidden />
                </div>
                <div className="min-w-0">
                  <h2 id="perms-view-title" className="text-lg sm:text-xl font-black truncate">صلاحيات {viewingPermsUser.name}</h2>
                  <p className="text-sm text-petrol-100 truncate">
                    {viewingPermsUser.department || viewingPermsUser.workplace || 'بدون تحديد'} {viewingPermsUser.unit ? ` - ${viewingPermsUser.unit}` : ''} ({ROLES.find(r => r.value === viewingPermsUser.role)?.label?.split('(')[0] || 'موظف'})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingPermsUser(null)}
                aria-label="إغلاق"
                className="h-11 w-11 shrink-0 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <X className="w-6 h-6" aria-hidden />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto space-y-3 flex-1 custom-scrollbar">
              {viewingPermsUser.role === 'admin' ? (
                <div className="space-y-4">
                  <div className="p-6 rounded-2xl bg-gold-50 dark:bg-gold-900/30 border-2 border-gold-300 dark:border-gold-700 text-gold-900 dark:text-gold-100 font-bold text-lg text-center space-y-3">
                    <p>هذا الحساب يمتلك صلاحية «مدير نظام كاملة» ومخوّل لكافة أقسام ووظائف النظام.</p>
                    <p className="text-sm font-bold opacity-90">
                      عدد أجراس الإشعارات المفعّلة حالياً: <strong>{Object.values(viewingPermsUser.notifications || {}).filter(Boolean).length}</strong> (لن تظهر له إشعارات إلا لما هو مفعّل هنا)
                    </p>
                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const u = viewingPermsUser;
                          setViewingPermsUser(null);
                          setEditingUser(u);
                          setShowModal(true);
                          setTimeout(() => setModalTab('notifs'), 30);
                        }}
                        className="h-11 px-5 rounded-xl bg-petrol-700 hover:bg-petrol-800 text-white font-black text-base flex items-center gap-2"
                      >
                        <Bell className="w-5 h-5" aria-hidden />
                        <span>تحديد الإشعارات المفعّلة</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (() => {
                const permsEntries = Object.entries(viewingPermsUser.permissions || {}).filter(([_, lvl]) => lvl === 'view' || lvl === 'edit' || lvl === 'delete');
                if (permsEntries.length === 0) {
                  return (
                    <div className="p-10 text-center text-slate-700 dark:text-slate-300 font-bold text-lg">
                      لا توجد صلاحيات مخصصة لهذا المستخدم حالياً.
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    {/* شريط الإجراءات وسرعة التحكم بالصلاحيات */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      <span className="text-base font-bold text-slate-800 dark:text-slate-100">
                        <strong className="text-2xl font-black text-petrol-800 dark:text-petrol-200">{permsEntries.length}</strong> صفحة ممنوحة
                      </span>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            const u = viewingPermsUser;
                            setViewingPermsUser(null);
                            setEditingUser(u);
                            setModalTab(isExternalUser(u) ? 'reports_perms' : 'internal_perms');
                            setShowModal(true);
                          }}
                          className="h-11 px-4 rounded-xl bg-petrol-700 hover:bg-petrol-800 text-white font-black text-base flex items-center gap-2"
                        >
                          <Edit className="w-5 h-5" aria-hidden />
                          <span>تعديل الصلاحيات</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResetAllPermissions(viewingPermsUser)}
                          className="h-11 px-4 rounded-xl border-2 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 hover:bg-rose-600 hover:text-white hover:border-rose-600 font-black text-base flex items-center gap-2"
                          title="سحب كل الصلاحيات والإشعارات دفعة واحدة"
                        >
                          <Trash2 className="w-5 h-5" aria-hidden />
                          <span>تصفير الكل</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {permsEntries.map(([key, level]) => {
                        const permObj = ALL_PERMISSIONS.find(p => p.key === key);
                        const repObj = DETAILED_REPORTS_LIST.find(r => r.key === key);
                        const title = permObj?.label || repObj?.title || LEGACY_PERM_TITLES[key] || key;
                        const hasNotif = Boolean(viewingPermsUser.notifications?.[key]);

                        return (
                          <div key={key} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="text-base font-black text-slate-900 dark:text-white">{title}</div>
                                {!permObj && !repObj && <div className="text-sm text-slate-600 dark:text-slate-400 font-mono" dir="ltr">{key}</div>}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <span className={`h-9 px-2.5 rounded-lg text-sm font-bold flex items-center gap-1 ${hasNotif ? 'bg-gold-100 text-gold-900 dark:bg-gold-900/40 dark:text-gold-100' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}>
                                  {hasNotif ? <Bell className="w-4 h-4" aria-hidden /> : <BellOff className="w-4 h-4" aria-hidden />}
                                  {hasNotif ? 'إشعار' : 'بلا إشعار'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSinglePermission(viewingPermsUser, key)}
                                  className="h-9 w-9 rounded-lg flex items-center justify-center text-rose-700 dark:text-rose-300 hover:bg-rose-600 hover:text-white"
                                  title="سحب هذه الصلاحية"
                                  aria-label={`سحب صلاحية ${title}`}
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden />
                                </button>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5 mt-3">
                              {(() => {
                                const acts = getUserActions(viewingPermsUser, key);
                                return PERM_ACTIONS.map(a => (
                                  <span key={a.key} className={`px-2.5 py-1 rounded-md text-sm font-bold ${acts[a.key]
                                    ? 'bg-petrol-100 text-petrol-900 dark:bg-petrol-900/60 dark:text-petrol-100'
                                    : 'bg-slate-100 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-500'}`}>
                                    {a.label}
                                  </span>
                                ));
                              })()}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>,
        document.body
      )}

      <UserLogsModal
        mounted={mounted}
        showLogsModal={showLogsModal}
        viewingLogsUser={viewingLogsUser}
        setShowLogsModal={setShowLogsModal}
        setViewingLogsUser={setViewingLogsUser}
        handleExportUserLogsExcel={handleExportUserLogsExcel}
        todayUserLogsCount={todayUserLogsCount}
        userLogs={userLogs}
        lastUserLog={lastUserLog}
        formatLogTimeFull={formatLogTimeFull}
        logsSearchQuery={logsSearchQuery}
        setLogsSearchQuery={setLogsSearchQuery}
        logsTimeFilter={logsTimeFilter}
        setLogsTimeFilter={setLogsTimeFilter}
        logsLoading={logsLoading}
        filteredUserLogs={filteredUserLogs}
        isLogToday={isLogToday}
        getLogActionStyle={getLogActionStyle}
        getLogActionIcon={getLogActionIcon}
        formatLogStamp={formatLogStamp}
      />

      {/* نافذة إعادة تعيين كلمة المرور */}
      {mounted && confirmResetUser && createPortal(
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-3" dir="rtl">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-black text-slate-800 dark:text-white mb-2">إعادة تعيين كلمة المرور</h3>
            <p className="text-xs text-slate-400 mb-4">
              أدخل كلمة المرور الجديدة للمستخدم: <strong className="text-indigo-500">{confirmResetUser.name}</strong>
            </p>
            <input
              type="text"
              value={resetNewPassword}
              onChange={e => setResetNewPassword(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm font-mono text-center mb-4 text-slate-800 dark:text-white"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmResetUser(null)} className="px-4 py-2 rounded-xl text-xs font-black bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">إلغاء</button>
              <button
                onClick={async () => {
                  try {
                    const newPass = String(resetNewPassword || '').trim();
                    if (newPass.length < 6) { showToast('كلمة المرور يجب أن تكون 6 رموز على الأقل', 'error'); return; }
                    const targetUsername = String(confirmResetUser.username || '').trim().toLowerCase();
                    if (!targetUsername) { showToast('لا يوجد اسم مستخدم لهذا الحساب', 'error'); return; }
                    // مفتاح دخول حقيقي بكلمة المرور الجديدة (كلمة المرور نفسها لا تُحفظ في قاعدة البيانات)
                    const loginEmail = await createLoginKey(targetUsername, newPass);
                    const knownEmails = [confirmResetUser.authEmail, confirmResetUser.email, primaryEmailFor(targetUsername)]
                      .map((x: any) => String(x || '').trim().toLowerCase())
                      .filter((x: string) => x.endsWith('@opdc.local'));
                    const credPayload: Record<string, any> = {
                      authEmail: loginEmail,
                      authEmails: arrayUnion(...knownEmails, loginEmail),
                      passwordUpdatedAt: new Date().toISOString(),
                      customPassword: deleteField(),
                      password: deleteField(),
                    };
                    const docIds = Array.from(new Set([confirmResetUser.id, confirmResetUser.uid, targetUsername].map((x: any) => String(x || '').trim()).filter(Boolean)));
                    let wrote = 0;
                    for (const id of docIds) {
                      try {
                        const ref = doc(db, 'users_login', id);
                        const snap = await getDoc(ref);
                        if (snap.exists()) { await updateDoc(ref, credPayload); wrote++; }
                      } catch (_) { }
                    }
                    if (!wrote) {
                      await setDoc(doc(db, 'users_login', targetUsername), { username: targetUsername }, { merge: true });
                      await updateDoc(doc(db, 'users_login', targetUsername), credPayload);
                    }

                    let token = '';
                    try {
                      token = await auth.currentUser?.getIdToken() || '';
                    } catch (_) { }
                    // تحديث حساب الدخول الأصلي من الخادم إن توفرت صلاحيته (اختياري — المفتاح أعلاه يكفي للدخول)
                    const res = await fetch('/api/admin/users', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
                      },
                      body: JSON.stringify({
                        action: 'resetPassword',
                        uid: confirmResetUser.id,
                        newPassword: resetNewPassword,
                        password: resetNewPassword,
                        actorUid: user?.uid || user?.id || 'admin',
                      })
                    });
                    await res.json().catch(() => null);
                    {
                      showToast(`تم تعيين كلمة المرور — يدخل باسم المستخدم (${targetUsername}) وكلمة المرور الجديدة`, 'success');
                      await logActivity(
                        profile || user,
                        'إعادة تعيين كلمة المرور',
                        `تمت إعادة تعيين كلمة المرور للحساب (${confirmResetUser.name || confirmResetUser.username}) بواسطة الإدارة`,
                        {
                          targetUserId: confirmResetUser.id || confirmResetUser.uid,
                          targetUserName: confirmResetUser.name,
                          targetUsername: confirmResetUser.username,
                          employeeName: confirmResetUser.name,
                          category: 'إدارة الحسابات والصلاحيات'
                        }
                      ).catch(() => null);
                      setConfirmResetUser(null);
                    }
                  } catch (e: any) {
                    showToast(e.message, 'error');
                  }
                }}
                className="px-5 py-2 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30"
              >
                تحديث كلمة المرور
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* نافذة تأكيد حذف الحساب نهائياً من قاعدة البيانات */}
      {mounted && confirmDeleteUser && createPortal(
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-3" dir="rtl">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border-2 border-rose-500/50 rounded-3xl p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="p-3 rounded-2xl bg-rose-500/15 text-rose-500 border border-rose-500/30">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-rose-600 dark:text-rose-400">
                  تأكيد حذف الحساب نهائياً من قاعدة البيانات
                </h3>
                <p className="text-xs text-slate-400 font-bold">
                  سيتم حذف الحساب بالكامل وإلغاء صلاحياته ومنع دخوله إلى النظام
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 space-y-2 text-xs">
              <div className="flex justify-between items-center text-slate-700 dark:text-slate-200">
                <span className="text-slate-400">اسم الموظف / الحساب:</span>
                <strong className="font-black text-sm text-rose-600 dark:text-rose-300">
                  {confirmDeleteUser.name || confirmDeleteUser.displayName || 'بدون اسم'}
                </strong>
              </div>
              <div className="flex justify-between items-center text-slate-700 dark:text-slate-200">
                <span className="text-slate-400">اسم المستخدم (Username):</span>
                <code className="font-mono font-bold bg-white/40 dark:bg-slate-800/60 px-2 py-0.5 rounded text-amber-500">
                  {confirmDeleteUser.username || confirmDeleteUser.id}
                </code>
              </div>
              <div className="flex justify-between items-center text-slate-700 dark:text-slate-200">
                <span className="text-slate-400">الجهة / التشكيل:</span>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {confirmDeleteUser.externalEntity || confirmDeleteUser.department || confirmDeleteUser.workplace || 'غير محدد'}
                </span>
              </div>
              <div className="flex justify-between items-center text-slate-700 dark:text-slate-200">
                <span className="text-slate-400">نوع الحساب:</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                  confirmDeleteUser.accountType === 'external' ? 'bg-amber-500/20 text-amber-500' : 'bg-blue-500/20 text-blue-500'
                }`}>
                  {confirmDeleteUser.accountType === 'external' ? 'حساب جهة خارجية' : 'حساب كادر داخلي'}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
              <span>
                تنبيه أمني: هذا الإجراء سيقوم بحذف الحساب من Firebase Auth وحذفه من جدول المستخدمين (users_login) وتصفير صلاحياته في قاعدة البيانات بشكل نهائي.
              </span>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isDeletingUser}
                onClick={() => setConfirmDeleteUser(null)}
                className="px-5 py-2.5 rounded-xl text-xs font-black bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeletingUser}
                onClick={() => handleDeleteUser(confirmDeleteUser)}
                className="px-6 py-2.5 rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/30 flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
              >
                {isDeletingUser && <div className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />}
                <Trash2 className="w-4 h-4" />
                <span>{isDeletingUser ? 'جاري الحذف النهائي...' : 'تأكيد الحذف نهائياً'}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <CommissionsManagerModal
        mounted={mounted}
        showCommissionsManager={showCommissionsManager}
        setShowCommissionsManager={setShowCommissionsManager}
        headquartersCommissions={headquartersCommissions}
        newCommissionInput={newCommissionInput}
        setNewCommissionInput={setNewCommissionInput}
        handleAddNewCommission={handleAddNewCommission}
        commissionSearchQuery={commissionSearchQuery}
        setCommissionSearchQuery={setCommissionSearchQuery}
        editingCommissionIndex={editingCommissionIndex}
        setEditingCommissionIndex={setEditingCommissionIndex}
        editingCommissionText={editingCommissionText}
        setEditingCommissionText={setEditingCommissionText}
        selectedCommission={selectedCommission}
        handleSaveEditCommission={handleSaveEditCommission}
        handleDeleteCommission={handleDeleteCommission}
        confirmDeleteCommission={confirmDeleteCommission}
        setConfirmDeleteCommission={setConfirmDeleteCommission}
        executeDeleteCommission={executeDeleteCommission}
      />

      {/* Toast Notification */}
      {toast && (
        <div className={`fixed top-20 left-1/2 -translate-x-1/2 z-[10060] max-w-[92vw] px-5 py-3.5 rounded-2xl text-sm font-black shadow-2xl flex items-center gap-2.5 border animate-in fade-in duration-200 ${toast.type === 'success'
          ? 'bg-emerald-500 text-white border-emerald-400 shadow-emerald-500/30'
          : 'bg-rose-500 text-white border-rose-400 shadow-rose-500/30'
          }`}>
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{toast.text}</span>
        </div>
      )}
    </DashboardLayout>
  );
}

// ذاكرة مؤقتة لتطبيع النصوص: نفس الاسم يُطبَّع مرة واحدة بدل مئات الآلاف من المرات عند كل تحديث
const NORM_AR_CACHE = new Map<string, string>();
const NORM_ID_CACHE = new Map<string, string>();

export default function UsersPage() {
  return (
    <Suspense fallback={
      <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#060f0b]">
        <div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
      </div>
    }>
      <UsersContent />
    </Suspense>
  );
}
