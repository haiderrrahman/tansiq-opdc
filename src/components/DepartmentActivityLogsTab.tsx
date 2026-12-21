"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, orderBy, limit } from 'firebase/firestore';
import { 
  Activity, Search, Filter, Calendar, Download, RefreshCw, User, 
  Building2, ShieldCheck, Clock, FileText, CheckCircle, AlertTriangle, 
  LogIn, LogOut, PenTool, Send, Trash2, Edit3, Eye, X, ChevronDown, ListFilter,
  Sparkles, Layers, ArrowUpDown, Key, Lightbulb, FileSpreadsheet, UserCircle, PlusCircle
} from 'lucide-react';
import { 
  OFFICIAL_DEPARTMENTS, isSameDepartment, getStaffForDepartment,
  isCoordinationDepartment, isCoordinationStaff, COORDINATION_ROLES,
  EXTERNAL_HEADQUARTERS_COMMISSIONS, getEntityNoun
} from '@/lib/departments';
import { STAFF_DATA } from '@/lib/staffData';
import { readStaffCache, buildQualityStaffRoster, isStaffActive, listenQualityStaffRoster } from '@/lib/qualityRoster';
import { listenUnifiedActivityLogs, getActivityLogTimeMs, formatLogStamp, registerActivityActorDirectory } from '@/lib/activityLog';
import { saveAs } from 'file-saver';
import { AnimatePresence } from 'motion/react';
import { rtlSheetJsWorkbook } from '@/lib/exportRtl';

interface ActivityLogItem {
  id: string;
  uid?: string;
  userId?: string;
  userName?: string;
  name?: string;
  username?: string;
  email?: string;
  role?: string;
  department?: string;
  jobTitle?: string;
  action?: string;
  activity?: string;
  details?: string;
  timestamp?: any;
  createdAt?: string;
  type?: string;
  accountType?: string;
  isExternalEntity?: boolean;
  [key: string]: any;
}

interface DepartmentActivityLogsTabProps {
  departmentName: string;
  isDirectorView?: boolean;
}

export default function DepartmentActivityLogsTab({ 
  departmentName, 
  isDirectorView = false 
}: DepartmentActivityLogsTabProps) {
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [systemUsers, setSystemUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<string>('all');
  const [selectedDept, setSelectedDept] = useState<string>('all');
  const [selectedRole, setSelectedRole] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '3days' | '7days' | 'month' | 'custom'>('today');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'table' | 'timeline'>('table');
  const [detailModalLog, setDetailModalLog] = useState<ActivityLogItem | null>(null);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Is this view currently acting as the central Director View?
  const isCentralDirector = isDirectorView || departmentName === 'مكتب مدير القسم';
  const entityNoun = getEntityNoun(departmentName);

  // Canonical staff roster from unified Quality Unit roster (live + cache)
  const [liveQualityRoster, setLiveQualityRoster] = useState<any[]>(() => {
    const cached = readStaffCache();
    if (cached && cached.length > 0) {
      const canonical = buildQualityStaffRoster(cached);
      const filtered = canonical.filter(s => isStaffActive(s) && s.employmentStatus === 'مستمر');
      if (filtered.length > 0) return filtered;
    }
    return STAFF_DATA;
  });

  useEffect(() => {
    const unsub = listenQualityStaffRoster((roster) => {
      const active = roster.filter(s => isStaffActive(s) && s.employmentStatus === 'مستمر');
      if (active.length > 0) setLiveQualityRoster(active);
    });
    return () => unsub();
  }, []);

  const canonicalStaffList = liveQualityRoster;

  // 1. Fetch Realtime Users to verify internal vs external account types
  useEffect(() => {
    const unsubUsers = onSnapshot(collection(db, 'users_login'), (snapshot) => {
      const uList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setSystemUsers(uList);
      // ربط معرّف المنفّذ باسمه الحقيقي (تصحيح السجلات القديمة التي حُفظ فيها اسم الموظف المستهدف)
      registerActivityActorDirectory(uList);
    }, (error) => {
      console.warn("Error fetching users_login for activity log tab:", error);
    });
    return () => unsubUsers();
  }, []);

  // فهرس الملاك (بدل البحث الخطي في كل سجل)
  const staffIndex = useMemo(() => {
    const byName = new Map<string, any>();
    const byId = new Map<string, any>();
    canonicalStaffList.forEach((s: any) => {
      if (!s) return;
      if (s.name) byName.set(String(s.name).trim(), s);
      [s.id, s.uid, s.username].forEach((k: any) => { if (k) byId.set(String(k).trim().toLowerCase(), s); });
    });
    return { byName, byId };
  }, [canonicalStaffList]);

  // Quick lookup maps for registered users
  const userMaps = useMemo(() => {
    const byId = new Map<string, any>();
    const byName = new Map<string, any>();
    const byEmail = new Map<string, any>();
    const byUsername = new Map<string, any>();

    systemUsers.forEach(u => {
      if (u.id) byId.set(u.id, u);
      if (u.uid) byId.set(u.uid, u);
      if (u.name) byName.set(u.name.trim(), u);
      if (u.displayName) byName.set(u.displayName.trim(), u);
      if (u.email) byEmail.set(String(u.email).toLowerCase().trim(), u);
      if (u.username) byUsername.set(String(u.username).toLowerCase().trim(), u);
    });

    return { byId, byName, byEmail, byUsername };
  }, [systemUsers]);

  const findUserDoc = (log: ActivityLogItem) => {
    if (log.uid && userMaps.byId.has(log.uid)) return userMaps.byId.get(log.uid);
    if (log.userId && userMaps.byId.has(log.userId)) return userMaps.byId.get(log.userId);
    if (log.username && userMaps.byUsername.has(log.username.toLowerCase())) return userMaps.byUsername.get(log.username.toLowerCase());
    if (log.email && userMaps.byEmail.has(log.email.toLowerCase())) return userMaps.byEmail.get(log.email.toLowerCase());
    if (log.userName && userMaps.byName.has(log.userName.trim())) return userMaps.byName.get(log.userName.trim());
    return null;
  };

  /**
   * فحص صارم ومحكم: هل هذا السجل يخص أحد موظفي قسم التنسيق والمتابعة المركزي حصراً؟
   * يستبعد فوراً أي حساب خارجي أو فرع توزيعي أو هيأة بمقر الشركة
   */
  const isLogFromDepartmentStaff = (log: ActivityLogItem, userDoc?: any): boolean => {
    // 1. فحص نوع الحساب الصريح
    if (userDoc?.accountType === 'external' || log.accountType === 'external') return false;
    if (userDoc?.isExternalEntity === true || log.isExternalEntity === true) return false;
    if (userDoc?.accountType === 'internal' || log.accountType === 'internal') return true;

    // 2. فحص سجل الملاك الرسمي للقسم (الملاك الموحد) بالاسم أو المعرف
    const uName = (log.userName || log.name || userDoc?.name || '').trim();
    const uId = log.uid || log.userId || userDoc?.id || '';
    const inStaffData = Boolean(
      (uName && staffIndex.byName.has(uName)) ||
      (uId && staffIndex.byId.has(String(uId).toLowerCase())) ||
      (log.username && staffIndex.byId.has(String(log.username).toLowerCase()))
    );
    if (inStaffData) return true;

    // 3. فحص الأدوار القيادية والإشرافية المعتمدة بالقسم
    const role = (log.role || userDoc?.role || '').toLowerCase().trim();
    if (COORDINATION_ROLES.some(r => role === r.toLowerCase() || role.includes(r.toLowerCase()))) {
      return true;
    }

    // 4. فحص الشعبة ومكان العمل
    const dept = log.department || userDoc?.department || '';
    const wp = log.workplace || userDoc?.workplace || '';
    if (isCoordinationDepartment(dept) || isCoordinationDepartment(wp)) {
      return true;
    }

    // 5. استبعاد صريح إذا كان يتبع فرعاً توزيعياً أو هيأة خارجية
    if (dept.includes('فرع ') || wp.includes('فرع ') || userDoc?.assignedBranch) {
      return false;
    }
    if (EXTERNAL_HEADQUARTERS_COMMISSIONS.some(h => dept.includes(h) || wp.includes(h))) {
      return false;
    }

    // 6. التحقق عبر دالة الكادر المعتمدة
    if (userDoc) {
      return isCoordinationStaff(userDoc);
    }

    return false;
  };

  // 2. Fetch Realtime Unified Activity Logs (merges activity_logs, __activity_logs_hub__, Cloud Storage archive, and operational records)
  useEffect(() => {
    setLoading(true);
    const unsub = listenUnifiedActivityLogs((unifiedLogs) => {
      const items: ActivityLogItem[] = unifiedLogs.map((data: any) => {
        let itemDept = data.department || '';
        let itemRole = data.role || '';
        let itemJobTitle = data.jobTitle || '';
        const userName = data.userName || data.name || data.username || '';

        if (!itemDept || itemDept === 'عام' || itemDept === 'قسم التنسيق والمتابعة المركزي') {
          const match =
            staffIndex.byName.get(String(userName).trim()) ||
            staffIndex.byId.get(String(data.uid || data.userId || data.actorId || '').toLowerCase());
          if (match) {
            itemDept = match.department || itemDept;
            itemRole = itemRole || match.role;
            itemJobTitle = itemJobTitle || match.jobTitle;
          }
        }

        return {
          ...data,
          id: data.id,
          department: itemDept || 'قسم التنسيق والمتابعة المركزي',
          role: itemRole || 'موظف',
          jobTitle: itemJobTitle || '',
          userName: userName || 'مستخدم النظام',
        };
      });

      setLogs(items);
      setLoading(false);
    });

    return () => unsub();
  }, [staffIndex]);

  // 3. Available staff for filters
  const availableStaff = useMemo(() => {
    if (isCentralDirector) {
      const list: { id: string; name: string; position?: string; jobTitle?: string; department?: string; role?: string }[] = [...canonicalStaffList];
      systemUsers.forEach(u => {
        if (!list.some(s => s.name === u.name || s.id === u.id)) {
          list.push({
            id: u.id,
            name: u.name,
            position: u.jobTitle || u.position || '',
            jobTitle: u.jobTitle || '',
            department: u.department || u.workplace || 'قسم التنسيق والمتابعة المركزي',
            role: u.role || 'employee'
          });
        }
      });
      return list;
    }
    const baseStaff = getStaffForDepartment(departmentName);
    const fromRoster = canonicalStaffList.filter(s => isSameDepartment(s.department || '', departmentName));
    const merged = [...baseStaff];
    fromRoster.forEach(s => {
      if (!merged.some(m => m.id === s.id || m.name === s.name)) {
        merged.push(s);
      }
    });
    return merged;
  }, [isCentralDirector, departmentName, systemUsers, canonicalStaffList]);

  const divisionStaffIndex = useMemo(() => {
    const clean = (str: any) => String(str || '').trim().toLowerCase().replace(/[\s\-_/\\,،.]+/g, '');
    const names = new Set<string>();
    const ids = new Set<string>();
    availableStaff.forEach((s: any) => {
      if (!s) return;
      if (s.name) names.add(clean(s.name));
      [s.id, s.uid, s.username].forEach((k: any) => { if (k) ids.add(String(k).toLowerCase()); });
    });
    return { names, ids };
  }, [availableStaff]);

  // 3. Filtered Logs Computation
  const filteredLogs = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const threeDaysAgo = now.getTime() - 3 * 24 * 60 * 60 * 1000;
    const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    return logs.filter(log => {
      // حدود السجل:
      //  - مدير القسم: عمليات منتسبي القسم فقط (تُستبعد حسابات الفروع والهيئات الخارجية)
      //  - الشعبة: العمليات التي نفّذها منتسبو الشعبة أنفسهم (المنفّذ لا الموظف المستهدف)
      if (isCentralDirector) {
        if (!isLogFromDepartmentStaff(log, findUserDoc(log))) return false;
      } else {
        const clean = (str: any) => String(str || '').trim().toLowerCase().replace(/[\s\-_/\\,،.]+/g, '');
        const lName = (log.userName || log.name || '').trim();
        const lIds = [log.uid, log.userId, log.username, (log as any).actorId].filter(Boolean).map((x: any) => String(x).toLowerCase());
        const isBranchStaff = divisionStaffIndex.names.has(clean(lName)) || lIds.some(id => divisionStaffIndex.ids.has(id));

        if (!isBranchStaff) {
          // منفّذ معروف في الملاك أو الحسابات لكنه من شعبة أخرى ← ليس من عمليات هذه الشعبة
          const knownStaff = staffIndex.byName.get(lName) || lIds.map(id => staffIndex.byId.get(id)).find(Boolean);
          const userDoc = findUserDoc(log);
          const actorDept = knownStaff?.department || userDoc?.department || userDoc?.workplace || '';
          if (knownStaff || (userDoc && actorDept)) {
            if (!actorDept || !isSameDepartment(actorDept, departmentName)) return false;
          } else {
            // منفّذ غير معروف (سجل تشغيلي قديم بالاسم فقط): نعتمد شعبة السجل
            if (log.accountType === 'external' || log.isExternalEntity === true) return false;
            const isSameDept = isSameDepartment(log.department || '', departmentName) ||
              (log.departmentName && isSameDepartment(log.departmentName, departmentName));
            if (!isSameDept) return false;
          }
        }
      }

      // Department filter (Director view)
      if (isCentralDirector && selectedDept !== 'all') {
        if (!isSameDepartment(log.department || '', selectedDept)) {
          return false;
        }
      }

      // Role filter
      if (selectedRole !== 'all') {
        if (selectedRole === 'manager') {
          if (!['department_manager', 'director', 'مدير قسم'].includes(log.role || '')) return false;
        } else if (selectedRole === 'deputy') {
          if (!['deputy_manager_1', 'deputy_manager_2', 'وكيل مدير قسم'].includes(log.role || '')) return false;
        } else if (selectedRole === 'branch_head') {
          if (!['branch_manager', 'deputy_branch_manager', 'مسؤول شعبة'].includes(log.role || '')) return false;
        } else if (selectedRole === 'employee') {
          if (['department_manager', 'director', 'deputy_manager_1', 'deputy_manager_2', 'branch_manager'].includes(log.role || '')) return false;
        }
      }

      // فلتر الموظف: العمليات التي نفّذها هو فقط
      if (selectedUser !== 'all') {
        const clean = (str: any) => String(str || '').trim().toLowerCase().replace(/[\s\-_/\\,،.]+/g, '');
        const cTarget = clean(selectedUser);
        const isActorMatch =
          log.userName === selectedUser ||
          log.uid === selectedUser ||
          log.userId === selectedUser ||
          clean(log.userName) === cTarget ||
          clean(log.name) === cTarget;
        if (!isActorMatch) return false;
      }

      // Category filter
      if (selectedCategory !== 'all') {
        const act = (log.action || log.activity || '').toLowerCase();
        if (selectedCategory === 'login') {
          if ((!act.includes('دخول') && !act.includes('login')) || act.includes('خروج') || act.includes('logout')) return false;
        } else if (selectedCategory === 'logout') {
          if (!act.includes('خروج') && !act.includes('logout')) return false;
        } else if (selectedCategory === 'leaves') {
          if (!act.includes('إجازة') && !act.includes('اجازة') && !act.includes('إجازات') && !act.includes('اجازات') && !act.includes('بصمة') && !act.includes('دوام') && log.category !== 'إجازات وموافقات الدوام') return false;
        } else if (selectedCategory === 'password') {
          if (!act.includes('مرور') && !act.includes('password')) return false;
        } else if (selectedCategory === 'daily_morning') {
          if (!act.includes('صباحي') && !act.includes('دوام') && !act.includes('بصمة') && log.category !== 'موقف صباحي ودوام' && log.type !== 'morning_status') return false;
        } else if (selectedCategory === 'monthly_reports') {
          if (!act.includes('شهري') && !act.includes('شهر') && log.category !== 'مواقف شهرية ودورية') return false;
        } else if (selectedCategory === 'attachments') {
          if (!act.includes('إرفاق') && !act.includes('مرفق') && !act.includes('سكنر') && !act.includes('أرشفة') && !act.includes('وثيقة') && log.category !== 'أرشفة ومرفقات') return false;
        } else if (selectedCategory === 'mail_read') {
          if (!act.includes('قراءة') && !act.includes('معاينة') && !act.includes('اطلاع')) return false;
        } else if (selectedCategory === 'mail_forward') {
          if (!act.includes('تحويل') && !act.includes('إحالة') && !act.includes('احالة') && !act.includes('توجيه') && !act.includes('تثبيت توجيه')) return false;
        } else if (selectedCategory === 'excel') {
          if (!act.includes('إكسل') && !act.includes('اكسل')) return false;
        } else if (selectedCategory === 'suggestions') {
          if (!act.includes('مقترح') && !act.includes('اقتراح')) return false;
        } else if (selectedCategory === 'profile') {
          if ((!act.includes('شخصي') && !act.includes('صورة') && !act.includes('ملف')) || act.includes('دخول') || act.includes('خروج')) return false;
        } else if (selectedCategory === 'committees') {
          if (!act.includes('لجنة') && !act.includes('لجان') && !act.includes('قضية')) return false;
        } else if (selectedCategory === 'positions') {
          if (!act.includes('موقف') && !act.includes('حوضيات') && !act.includes('سائق') && !act.includes('حوادث') && !act.includes('حظر') && !act.includes('مواقع') && !act.includes('صباحي') && log.category !== 'مواقف صباحية' && log.type !== 'morning_status') return false;
        } else if (selectedCategory === 'signatures') {
          if (!act.includes('توقيع') && !act.includes('مصادقة') && !act.includes('هامش') && !act.includes('تهميش')) return false;
        } else if (selectedCategory === 'issuance') {
          if (!act.includes('صادر') && !act.includes('تصدير') && !act.includes('رقم الصادر')) return false;
        } else if (selectedCategory === 'data_add') {
          if (!act.includes('إضافة') && !act.includes('اضافة') && !act.includes('معاملة جديدة') && !act.includes('إدخال') && !act.includes('طلب إجازة') && !act.includes('تسجيل واجب') && !act.includes('إرسال الموقف') && !act.includes('ارسال الموقف')) return false;
        } else if (selectedCategory === 'data_edit') {
          if (!act.includes('تعديل') && !act.includes('تحديث') && !act.includes('تعديلات')) return false;
        } else if (selectedCategory === 'data_delete') {
          if (!act.includes('حذف')) return false;
        } else if (selectedCategory === 'auth') {
          if (!act.includes('دخول') && !act.includes('خروج') && !act.includes('login') && !act.includes('logout')) return false;
        } else if (selectedCategory === 'mail') {
          if (!act.includes('بريد') && !act.includes('كتاب') && !act.includes('وارد') && !act.includes('إحالة') && !act.includes('تهميش') && !act.includes('قراءة')) return false;
        } else if (selectedCategory === 'modifications') {
          if (!act.includes('تعديل') && !act.includes('حذف') && !act.includes('إضافة')) return false;
        } else if (selectedCategory === 'reports') {
          if (!act.includes('إكسل') && !act.includes('موقف') && !act.includes('تقرير')) return false;
        } else if (selectedCategory === 'forms') {
          if (!act.includes('استمار') && !act.includes('معلومات') && !act.includes('شهادات') && !act.includes('ملاك')) return false;
        } else if (selectedCategory === 'evaluations') {
          if (!act.includes('تقييم') && !act.includes('حافز') && !act.includes('أداء')) return false;
        }
      }

      // Date filter
      const logTime = log._timeMs || getActivityLogTimeMs(log) || (log.timestamp?.seconds ? log.timestamp.seconds * 1000 : (log.createdAt ? new Date(log.createdAt).getTime() : 0));

      if (dateFilter === 'today' && logTime < todayStart) return false;
      if (dateFilter === '3days' && logTime < threeDaysAgo) return false;
      if (dateFilter === '7days' && logTime < sevenDaysAgo) return false;
      if (dateFilter === 'month' && logTime < monthStart) return false;
      if (dateFilter === 'custom') {
        if (customStartDate && logTime < new Date(customStartDate).getTime()) return false;
        if (customEndDate) {
          const endDateTime = new Date(customEndDate).getTime() + 24 * 60 * 60 * 1000 - 1;
          if (logTime > endDateTime) return false;
        }
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const u = (log.userName || '').toLowerCase();
        const a = (log.action || log.activity || '').toLowerCase();
        const d = `${log.details || ''} ${(log as any).targetName || ''}`.toLowerCase();
        const dept = (log.department || '').toLowerCase();
        const role = (log.role || '').toLowerCase();
        if (!u.includes(q) && !a.includes(q) && !d.includes(q) && !dept.includes(q) && !role.includes(q)) {
          return false;
        }
      }

      return true;
    });
  }, [logs, isCentralDirector, departmentName, availableStaff, divisionStaffIndex, staffIndex, userMaps, selectedDept, selectedRole, selectedUser, selectedCategory, dateFilter, customStartDate, customEndDate, searchQuery]);

  // 4. Summary Statistics
  const stats = useMemo(() => {
    let todayCount = 0;
    let authCount = 0;
    let mailCount = 0;
    let modCount = 0;

    const todayStart = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime();

    filteredLogs.forEach(log => {
      const logTime = log.timestamp?.seconds 
        ? log.timestamp.seconds * 1000 
        : (log.createdAt ? new Date(log.createdAt).getTime() : 0);
      
      if (logTime >= todayStart) todayCount++;

      const act = (log.action || log.activity || '').toLowerCase();
      if (act.includes('دخول') || act.includes('خروج')) authCount++;
      if (act.includes('بريد') || act.includes('كتاب') || act.includes('توقيع') || act.includes('صادر')) mailCount++;
      if (act.includes('تعديل') || act.includes('حذف') || act.includes('إضافة')) modCount++;
    });

    return {
      total: filteredLogs.length,
      today: todayCount,
      auth: authCount,
      mail: mailCount,
      mod: modCount
    };
  }, [filteredLogs]);

  // 5. Excel Export Function
  const exportToExcel = async () => {
    const XLSX = await import('xlsx');
    if (filteredLogs.length === 0) return;

    const rows = filteredLogs.map((log, index) => {
      const dateStr = log.timestamp?.seconds 
        ? new Date(log.timestamp.seconds * 1000).toLocaleString('ar-IQ') 
        : (log.createdAt ? new Date(log.createdAt).toLocaleString('ar-IQ') : '-');

      return {
        'ت': index + 1,
        'التاريخ والوقت': dateStr,
        'المنفّذ (صاحب العملية)': log.userName || '-',
        'الموظف المستهدف': (log as any).targetName || '-',
        'الصفة / المنصب': log.jobTitle || log.role || '-',
        'الشعبة': log.department || '-',
        'نوع العملية / الحركة': log.action || log.activity || '-',
        'تفاصيل الإجراء': log.details || '-',
        'المعرف البرمجي': log.uid || log.userId || '-'
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'سجل الحركات والعمليات');

    const fileName = isCentralDirector 
      ? `سجل_العمليات_المركزي_لموظفي_القسم_${new Date().toISOString().split('T')[0]}.xlsx`
      : `سجل_حركات_${departmentName.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`;

    rtlSheetJsWorkbook(workbook);

    const wbout = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    saveAs(new Blob([wbout], { type: 'application/octet-stream' }), fileName);
  };

  const getActionBadgeColor = (action: string = '') => {
    const a = action.toLowerCase();
    if (a.includes('خروج')) return 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/30';
    if (a.includes('دخول')) return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
    if (a.includes('مرور')) return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30';
    if (a.includes('مقترح') || a.includes('اقتراح')) return 'bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border-yellow-500/30';
    if (a.includes('إكسل') || a.includes('اكسل')) return 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/30';
    if (a.includes('قراءة') || a.includes('معاينة') || a.includes('اطلاع')) return 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30';
    if (a.includes('إحالة') || a.includes('تحويل') || a.includes('توجيه')) return 'bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/30';
    if (a.includes('صورة') || a.includes('شخصي')) return 'bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/30';
    if (a.includes('توقيع') || a.includes('مصادقة') || a.includes('هامش') || a.includes('تهميش')) return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30';
    if (a.includes('صادر') || a.includes('تصدير')) return 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30';
    if (a.includes('وارد')) return 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30';
    if (a.includes('حذف')) return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30';
    if (a.includes('تعديل') || a.includes('تحديث')) return 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/30';
    if (a.includes('إضافة') || a.includes('اضافة')) return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
    return 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30';
  };

  const getActionIcon = (action: string = '') => {
    const a = action.toLowerCase();
    if (a.includes('خروج')) return <LogOut className="w-3.5 h-3.5 text-slate-500" />;
    if (a.includes('دخول')) return <LogIn className="w-3.5 h-3.5 text-emerald-500" />;
    if (a.includes('مرور')) return <Key className="w-3.5 h-3.5 text-amber-500" />;
    if (a.includes('مقترح') || a.includes('اقتراح')) return <Lightbulb className="w-3.5 h-3.5 text-yellow-500" />;
    if (a.includes('إكسل') || a.includes('اكسل')) return <FileSpreadsheet className="w-3.5 h-3.5 text-teal-500" />;
    if (a.includes('قراءة') || a.includes('معاينة') || a.includes('اطلاع')) return <Eye className="w-3.5 h-3.5 text-blue-500" />;
    if (a.includes('إحالة') || a.includes('تحويل') || a.includes('توجيه')) return <Send className="w-3.5 h-3.5 text-violet-500" />;
    if (a.includes('صورة') || a.includes('شخصي')) return <UserCircle className="w-3.5 h-3.5 text-pink-500" />;
    if (a.includes('توقيع') || a.includes('مصادقة') || a.includes('هامش') || a.includes('تهميش')) return <PenTool className="w-3.5 h-3.5 text-amber-500" />;
    if (a.includes('صادر') || a.includes('تصدير')) return <Send className="w-3.5 h-3.5 text-sky-500" />;
    if (a.includes('وارد')) return <FileText className="w-3.5 h-3.5 text-indigo-500" />;
    if (a.includes('حذف')) return <Trash2 className="w-3.5 h-3.5 text-rose-500" />;
    if (a.includes('تعديل') || a.includes('تحديث')) return <Edit3 className="w-3.5 h-3.5 text-cyan-500" />;
    if (a.includes('إضافة') || a.includes('اضافة')) return <PlusCircle className="w-3.5 h-3.5 text-emerald-500" />;
    return <Activity className="w-3.5 h-3.5 text-purple-500" />;
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 font-sans" dir="rtl">
      
      {/* ── Top Header ── */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-slate-200/60 dark:border-slate-700/60">
        <div className="flex items-center gap-3.5">
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border shadow-lg ${
            isCentralDirector 
              ? 'bg-gradient-to-br from-indigo-500/20 to-blue-500/20 border-indigo-500/40 text-indigo-500' 
              : 'bg-gradient-to-br from-teal-500/20 to-emerald-500/20 border-teal-500/40 text-teal-500'
          }`}>
            <Activity className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                {isCentralDirector 
                  ? 'سجل العمليات المركزي لموظفي قسم التنسيق والمتابعة' 
                  : `سجل حركات وعمليات موظفي (${departmentName})`}
              </h2>
              <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-black border flex items-center gap-1 ${
                isCentralDirector
                  ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30'
                  : 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/30'
              }`}>
                <ShieldCheck className="w-3 h-3" />
                {isCentralDirector ? 'موظفي وكوادر القسم فقط' : entityNoun.headTitle}
              </span>
            </div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-1">
              {isCentralDirector 
                ? 'متابعة لحظية وتوثيق رقمي لكافة حركات وتسجيلات وإجراءات موظفي ومسؤولي شعب ووحدات القسم الرسمية (حصر السجل بكوادر القسم فقط)' 
                : `متابعة وتوثيق كافة العمليات والإجراءات المنفذة من قبل منتسبي ${entityNoun.the}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end md:self-auto">
          {/* Toggle View Mode */}
          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span>جدول تفصيلي</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 ${
                viewMode === 'timeline'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span>مخطط زمني</span>
            </button>
          </div>

          {/* Export to Excel */}
          <button
            type="button"
            onClick={exportToExcel}
            disabled={filteredLogs.length === 0}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl font-black text-xs flex items-center gap-1.5 shadow-md shadow-emerald-600/20 transition-all"
            title="تصدير السجل إلى ملف إكسل"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تصدير Excel</span>
          </button>
        </div>
      </div>

      {/* ── Summary Stats Cards ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white/70 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-500 flex items-center justify-center flex-shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">إجمالي الحركات</p>
            <p className="text-xl font-black text-slate-900 dark:text-white font-mono mt-0.5">{stats.total}</p>
          </div>
        </div>

        <div className="bg-white/70 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center flex-shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">حركات اليوم</p>
            <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono mt-0.5">{stats.today}</p>
          </div>
        </div>

        <div className="bg-white/70 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center flex-shrink-0">
            <LogIn className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">تسجيلات الدخول</p>
            <p className="text-xl font-black text-sky-600 dark:text-sky-400 font-mono mt-0.5">{stats.auth}</p>
          </div>
        </div>

        <div className="bg-white/70 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center flex-shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">البريد والمصادقات</p>
            <p className="text-xl font-black text-indigo-600 dark:text-indigo-400 font-mono mt-0.5">{stats.mail}</p>
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-white/70 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-500/15 text-purple-500 flex items-center justify-center flex-shrink-0">
            <Edit3 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">الإدخال والتعديل</p>
            <p className="text-xl font-black text-purple-600 dark:text-purple-400 font-mono mt-0.5">{stats.mod}</p>
          </div>
        </div>
      </div>

      {/* ── Filters Toolbar ── */}
      <div className="bg-white/80 dark:bg-slate-900/70 p-4 sm:p-5 rounded-3xl border border-slate-200/80 dark:border-slate-700/80 shadow-md space-y-4">
        
        {/* Row 1: Search & Date Filters */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="بحث باسم الموظف، نوع العملية، الشعبة، أو تفاصيل الإجراء..."
              className="w-full h-11 pr-10 pl-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm font-bold text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute left-3 top-3 text-slate-400 hover:text-slate-600 p-0.5 rounded-full"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Quick Date Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'today', label: 'اليوم (الافتراضي)' },
              { id: '3days', label: 'آخر 3 أيام' },
              { id: '7days', label: 'آخر أسبوع' },
              { id: 'month', label: 'هذا الشهر' },
              { id: 'all', label: 'كافة الفترات' },
              { id: 'custom', label: 'مخصص' }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDateFilter(tab.id as any)}
                className={`px-3 py-2 rounded-xl text-xs font-black transition-all ${
                  dateFilter === tab.id
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Date Range Picker */}
        {dateFilter === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200/50 dark:border-slate-700/50 animate-in fade-in duration-200">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
              <Calendar className="w-4 h-4 text-indigo-500" />
              <span>من تاريخ:</span>
              <input
                type="date"
                value={customStartDate}
                onChange={e => setCustomStartDate(e.target.value)}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
              <span>إلى تاريخ:</span>
              <input
                type="date"
                value={customEndDate}
                onChange={e => setCustomEndDate(e.target.value)}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        )}

        {/* Row 2: Dropdown Selectors */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-200/50 dark:border-slate-700/50">
          
          {/* Department Filter (Director only) */}
          {isCentralDirector && (
            <div>
              <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
                <Building2 className="w-3 h-3 text-indigo-500" /> الشعبة / الوحدة
              </label>
              <select
                value={selectedDept}
                onChange={e => setSelectedDept(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-black text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 appearance-none cursor-pointer"
              >
                <option value="all">كافة الشعب والوحدات</option>
                {OFFICIAL_DEPARTMENTS.map(d => (
                  <option key={d.id} value={d.name}>{d.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Employee Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
              <User className="w-3 h-3 text-indigo-500" /> الموظف / المسؤول
            </label>
            <select
              value={selectedUser}
              onChange={e => setSelectedUser(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-black text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 appearance-none cursor-pointer"
            >
              <option value="all">كافة الكوادر والمسؤولين</option>
              {availableStaff.map(s => (
                <option key={s.id} value={s.name}>
                  {s.name} ({s.position || s.jobTitle || s.department})
                </option>
              ))}
            </select>
          </div>

          {/* Role Filter (Director only) */}
          {isCentralDirector && (
            <div>
              <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-indigo-500" /> المستوى القيادي
              </label>
              <select
                value={selectedRole}
                onChange={e => setSelectedRole(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-black text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 appearance-none cursor-pointer"
              >
                <option value="all">كافة المستويات</option>
                <option value="manager">مدير القسم</option>
                <option value="deputy">وكلاء مدير القسم</option>
                <option value="branch_head">مسؤولو الشعب والوحدات</option>
                <option value="employee">الموظفون التنفيذيون</option>
              </select>
            </div>
          )}

          {/* Activity Category Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1">
              <Filter className="w-3 h-3 text-indigo-500" /> نوع الإجراء / الحركة
            </label>
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-black text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 appearance-none cursor-pointer"
            >
              <option value="all">كافة العمليات والحركات</option>
              <optgroup label="─── تسجيل الدخول والحساب ───">
                <option value="login">🟢 تسجيلات الدخول للنظام</option>
                <option value="logout">⚪ تسجيلات الخروج من النظام</option>
                <option value="password">🔑 تغيير وإعادة تعيين كلمة المرور</option>
                <option value="profile">👤 حركات الملف الشخصي وتحديث الصورة</option>
              </optgroup>
              <optgroup label="─── الإجازات والدوام والمواقف ───">
                <option value="leaves">🏖️ طلبات وموافقات الإجازات والدوام</option>
                <option value="daily_morning">🌅 إدخال وإرسال المواقف اليومية والصباحية</option>
                <option value="monthly_reports">📅 إدخال وتدقيق المواقف الشهرية والدورية</option>
                <option value="attachments">📎 إرفاق وسحب المستندات والوثائق والسكنر</option>
              </optgroup>
              <optgroup label="─── البريد والمراسلات ───">
                <option value="mail_read">👁️ قراءة ومعاينة الكتب والبريد</option>
                <option value="mail_forward">↗️ تحويل وإحالة الكتب والتوجيهات</option>
                <option value="signatures">✍️ التواقيع والمصادقات والتهميش</option>
                <option value="issuance">⚡ إصدار وتصدير الكتب (رقم الصادر)</option>
              </optgroup>
              <optgroup label="─── التقارير والمقترحات والبيانات ───">
                <option value="committees">⚖️ اللجان والقضايا المشتقة</option>
                <option value="positions">🚚 المواقف اليومية وتقارير الشعب</option>
                <option value="excel">📊 تنزيل وتصدير واستيراد الإكسل</option>
                <option value="forms">📋 الاستمارات وملء المعلومات والملاك</option>
                <option value="evaluations">⭐ تقييمات الموظفين والحوافز</option>
                <option value="suggestions">💡 تقديم المقترحات والأفكار</option>
                <option value="data_add">➕ إضافة بيانات وسجلات ومعاملات</option>
                <option value="data_edit">✏️ تعديل وتحديث البيانات</option>
                <option value="data_delete">🗑️ حذف البيانات والبريد والمستندات</option>
              </optgroup>
            </select>
          </div>

        </div>

      </div>

      {/* ── Content View (Table or Timeline) ── */}
      {loading ? (
        <div className="p-16 flex flex-col items-center justify-center gap-3">
          <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs font-bold text-slate-400">جاري تحميل سجل العمليات والحركات...</p>
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="bg-white/60 dark:bg-slate-900/60 p-12 rounded-[2rem] border border-slate-200 dark:border-slate-800 text-center space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
            <Activity className="w-8 h-8 opacity-40" />
          </div>
          <h4 className="text-base font-black text-slate-700 dark:text-slate-200">لا توجد حركات مطابقة للبحث</h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            لم يتم العثور على أي عمليات مسجلة تطابق محددات البحث أو الفلاتر المحددة حالياً.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedUser('all');
              setSelectedDept('all');
              setSelectedRole('all');
              setSelectedCategory('all');
              setDateFilter('today');
            }}
            className="px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-300 rounded-xl text-xs font-black transition-colors"
          >
            إعادة تعيين كافة الفلاتر
          </button>
        </div>
      ) : viewMode === 'table' ? (
        
        /* ── TABLE VIEW ── */
        <div className="overflow-x-auto custom-scrollbar bg-white/80 dark:bg-slate-900/80 rounded-3xl border border-slate-200/80 dark:border-slate-700/80 shadow-xl">
          <table className="w-full text-right text-xs sm:text-sm">
            <thead className="bg-slate-50/90 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="p-4 font-black w-14 text-center">#</th>
                <th className="p-4 font-black">الوقت والتاريخ</th>
                <th className="p-4 font-black">الموظف / المسؤول</th>
                {isCentralDirector && <th className="p-4 font-black">الشعبة / الوحدة</th>}
                <th className="p-4 font-black">نوع الحركة</th>
                <th className="p-4 font-black">تفاصيل العملية</th>
                <th className="p-4 font-black text-center w-20">تفاصيل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-bold text-slate-700 dark:text-slate-200">
              {filteredLogs.map((log, idx) => {
                const dateStr = formatLogStamp(log).full;
                const isExpanded = expandedLogId === log.id;

                return (
                  <React.Fragment key={log.id}>
                    <tr 
                      className={`hover:bg-indigo-50/40 dark:hover:bg-indigo-950/30 transition-colors cursor-pointer ${
                        isExpanded ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-r-4 border-indigo-500' : ''
                      }`}
                      onClick={() => setExpandedLogId(prev => prev === log.id ? null : log.id)}
                    >
                      <td className="p-4 text-center text-slate-400 font-mono text-xs">{idx + 1}</td>
                      
                      <td className="p-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-slate-100">
                          <Clock className="w-4 h-4 flex-shrink-0" aria-hidden />
                          <span>{dateStr}</span>
                        </div>
                      </td>

                      <td className="p-4">
                        <div>
                          <div className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-indigo-500" />
                            <span>{log.userName}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 font-bold mt-0.5">
                            {log.jobTitle || log.role || 'موظف'}
                          </div>
                        </div>
                      </td>

                      {isCentralDirector && (
                        <td className="p-4">
                          <span className="px-2 py-0.5 rounded-lg text-xs font-black bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {log.department || 'عام'}
                          </span>
                        </td>
                      )}

                      <td className="p-4 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-xl text-xs font-black border flex items-center gap-1.5 w-max ${getActionBadgeColor(log.action || log.activity)}`}>
                          {getActionIcon(log.action || log.activity)}
                          <span>{log.action || log.activity || 'إجراء'}</span>
                        </span>
                      </td>

                      <td className="p-4 max-w-[340px]">
                        <p className={`text-xs font-bold text-slate-800 dark:text-slate-200 leading-relaxed ${isExpanded ? '' : 'line-clamp-2'}`} title={log.details}>
                          {log.details || '-'}
                        </p>
                        {(log as any).targetName && (
                          <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400 mt-1">
                            على الموظف: {(log as any).targetName}
                          </p>
                        )}
                      </td>

                      <td className="p-4 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedLogId(prev => prev === log.id ? null : log.id);
                          }}
                          className={`p-2 rounded-xl transition-all ${
                            isExpanded 
                              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' 
                              : 'bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-slate-600 dark:text-slate-300 hover:text-indigo-600'
                          }`}
                          title="عرض كامل تفاصيل الإجراء بجانب السطر"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>

                    {/* عرض التفاصيل الكاملة مباشرة بجانب السطر دون أي تحريك للشريط */}
                    {isExpanded && (
                      <tr className="bg-gradient-to-r from-indigo-50/80 via-slate-50 to-indigo-50/80 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 border-y-2 border-indigo-500/30 animate-in fade-in slide-in-from-top-1 duration-200">
                        <td colSpan={isCentralDirector ? 7 : 6} className="p-4 sm:p-6">
                          <div className="bg-white dark:bg-[#0d2117] rounded-2xl p-5 border border-indigo-200 dark:border-indigo-900/60 shadow-xl space-y-4 text-right" dir="rtl">
                            
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3 border-slate-100 dark:border-slate-800">
                              <div className="flex items-center gap-3">
                                <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                                  <Activity className="w-5 h-5" />
                                </div>
                                <div>
                                  <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                                    تفاصيل حركة: <span className="text-indigo-600 dark:text-indigo-400">{log.userName}</span>
                                  </h4>
                                  <p className="text-xs text-slate-500 font-bold mt-0.5">
                                    {log.department || 'عام'} • {log.jobTitle || log.role || 'موظف'}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <span className={`px-3 py-1 rounded-xl text-xs font-black border ${getActionBadgeColor(log.action || log.activity)}`}>
                                  {log.action || log.activity}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDetailModalLog(log);
                                  }}
                                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold transition-colors flex items-center gap-1.5"
                                  title="فتح في نافذة كاملة"
                                >
                                  <span>نافذة مستقلة</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setExpandedLogId(null);
                                  }}
                                  className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors text-xs font-bold"
                                  title="إغلاق التفاصيل"
                                >
                                  <X className="w-5 h-5" />
                                </button>
                              </div>
                            </div>

                            {/* بطاقة تفاصيل الموقف الصباحي للشعبة في حال كان الإجراء يخص الموقف */}
                            {(log.type === 'morning_status' || log.morningStatusDate || (log.action && log.action.includes('الموقف الصباحي'))) && (
                              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 pb-2">
                                  <div className="flex items-center gap-2">
                                    <span className="text-base">☀️</span>
                                    <span className="font-black text-slate-800 dark:text-white text-xs sm:text-sm">تفاصيل الموقف الصباحي المعتمد للشعبة</span>
                                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-md border ${
                                      log.isModified 
                                        ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700' 
                                        : 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-700'
                                    }`}>
                                      {log.isModified ? `تعديل الموقف (تعديل رقم ${log.modificationCount || 1})` : 'إرسال الموقف الأصلي المعتمد'}
                                    </span>
                                  </div>
                                  {log.morningStatusDate && (
                                    <span className="font-mono text-xs font-black text-amber-700 dark:text-amber-400">تاريخ الموقف: {log.morningStatusDate}</span>
                                  )}
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 text-center text-xs">
                                  <div className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                    <span className="text-[10px] text-slate-400 block font-bold">إجمالي الكادر</span>
                                    <span className="font-black text-slate-800 dark:text-white text-sm">{log.totalStaff || '-'}</span>
                                  </div>
                                  <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 block font-bold">الحضور</span>
                                    <span className="font-black text-emerald-700 dark:text-emerald-300 text-sm">{log.presentCount ?? 0}</span>
                                  </div>
                                  <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800">
                                    <span className="text-[10px] text-blue-600 dark:text-blue-400 block font-bold">إجازات</span>
                                    <span className="font-black text-blue-700 dark:text-blue-300 text-sm">{log.leaveCount ?? 0}</span>
                                  </div>
                                  <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800">
                                    <span className="text-[10px] text-purple-600 dark:text-purple-400 block font-bold">زمنيات</span>
                                    <span className="font-black text-purple-700 dark:text-purple-300 text-sm">{log.timeOffCount ?? 0}</span>
                                  </div>
                                  <div className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800">
                                    <span className="text-[10px] text-teal-600 dark:text-teal-400 block font-bold">استراحة</span>
                                    <span className="font-black text-teal-700 dark:text-teal-300 text-sm">{log.restCount ?? 0}</span>
                                  </div>
                                  <div className="p-2 rounded-xl bg-pink-50 dark:bg-pink-950/30 border border-pink-200 dark:border-pink-800">
                                    <span className="text-[10px] text-pink-600 dark:text-pink-400 block font-bold">مرضيات</span>
                                    <span className="font-black text-pink-700 dark:text-pink-300 text-sm">{log.sickLeaveCount ?? 0}</span>
                                  </div>
                                  <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800">
                                    <span className="text-[10px] text-rose-600 dark:text-rose-400 block font-bold">غياب / إيفاد</span>
                                    <span className="font-black text-rose-700 dark:text-rose-300 text-sm">{(log.absenceCount ?? 0) + (log.missionsCount ?? 0)}</span>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-600 dark:text-slate-300 pt-1">
                                  <div>مدخل البيانات: <span className="font-black text-slate-800 dark:text-white">{log.dataEntryBy || log.userName || '-'}</span></div>
                                  <div>مسؤول الشعبة المعتمد: <span className="font-black text-slate-800 dark:text-white">{log.submittedBy || '-'}</span></div>
                                  {log.lastModifiedBy && <div>آخر تعديل بواسطة: <span className="font-black text-slate-800 dark:text-white">{log.lastModifiedBy}</span></div>}
                                </div>
                              </div>
                            )}

                            {/* نص تفاصيل الإجراء بالكامل */}
                            <div>
                              <span className="text-xs font-black text-slate-600 dark:text-slate-300 block mb-1.5">نص وتفاصيل الإجراء بالكامل:</span>
                              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 leading-relaxed select-text whitespace-pre-wrap">
                                {log.details || 'لا توجد تفاصيل إضافية مسجلة'}
                              </div>
                            </div>

                            {/* البيانات الفنية والتوثيق */}
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                              <div className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60">
                                <span className="text-slate-400 font-bold block text-[10px]">التاريخ والوقت</span>
                                <span className="font-bold text-slate-800 dark:text-slate-100 text-sm">{dateStr}</span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60">
                                <span className="text-slate-400 font-bold block text-[10px]">المستخدم (UID)</span>
                                <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate block">{log.uid || log.userId || '-'}</span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60">
                                <span className="text-slate-400 font-bold block text-[10px]">معرف الحركة (Doc ID)</span>
                                <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate block">{log.id}</span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60">
                                <span className="text-slate-400 font-bold block text-[10px]">مرجع المعاملة</span>
                                <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate block">
                                  {log.outgoingNumber ? `صادر: ${log.outgoingNumber}` : (log.mailId ? `بريد: ${log.mailId}` : 'عام')}
                                </span>
                              </div>
                            </div>

                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        
        /* ── TIMELINE VIEW ── */
        <div className="space-y-4">
          {filteredLogs.map((log, idx) => {
            const dateStr = log.timestamp?.seconds 
              ? new Date(log.timestamp.seconds * 1000).toLocaleString('ar-IQ') 
              : (log.createdAt ? new Date(log.createdAt).toLocaleString('ar-IQ') : '-');

            return (
              <div 
                key={log.id} 
                className="bg-white/80 dark:bg-slate-900/70 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700/70 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:border-indigo-500/40 transition-all"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                    {getActionIcon(log.action || log.activity)}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-black text-slate-900 dark:text-white text-sm">{log.userName}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold">
                        {log.jobTitle || log.role || 'موظف'}
                      </span>
                      {isCentralDirector && (
                        <span className="text-[11px] px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 font-bold border border-indigo-200 dark:border-indigo-800/40">
                          {log.department}
                        </span>
                      )}
                      <span className={`px-2 py-0.5 rounded-lg text-[11px] font-black border ${getActionBadgeColor(log.action || log.activity)}`}>
                        {log.action || log.activity}
                      </span>
                    </div>

                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mt-2 leading-relaxed">
                      {log.details || 'لا توجد تفاصيل إضافية'}
                    </p>
                    {(log as any).targetName && (
                      <p className="text-[11px] font-bold text-amber-700 dark:text-amber-400 mt-1">
                        على الموظف: {(log as any).targetName}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-2 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100 dark:border-slate-800">
                  <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{dateStr}</span>
                  <button
                    type="button"
                    onClick={() => setDetailModalLog(log)}
                    className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-black flex items-center gap-1"
                  >
                    <span>تفاصيل الإجراء</span>
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Log Details Modal (Portaled directly to document.body to avoid parent CSS containing block issue) ── */}
      {mounted && typeof document !== 'undefined' && detailModalLog && createPortal(
        <div 
          className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in" 
          dir="rtl"
          onClick={() => setDetailModalLog(null)}
        >
          <div 
            className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_20px_60px_rgb(0,0,0,0.6)] w-full max-w-lg overflow-hidden border border-slate-300/60 dark:border-slate-700 animate-in zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40">
              <h3 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
                <Activity className="w-5 h-5 text-indigo-500" />
                <span>تفاصيل حركة الموظف</span>
              </h3>
              <button
                type="button"
                onClick={() => setDetailModalLog(null)}
                className="p-2 text-slate-500 hover:text-rose-500 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4 text-xs sm:text-sm">
              <div className="bg-white/80 dark:bg-slate-800/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 dark:text-slate-400 font-bold">الموظف / المسؤول:</span>
                  <span className="font-black text-slate-900 dark:text-white">{detailModalLog.userName}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 dark:text-slate-400 font-bold">الشعبة / القسم:</span>
                  <span className="font-black text-slate-900 dark:text-white">{detailModalLog.department || 'عام'}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 dark:text-slate-400 font-bold">الوظيفة / الصفة:</span>
                  <span className="font-black text-slate-900 dark:text-white">{detailModalLog.jobTitle || detailModalLog.role || 'موظف'}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 dark:text-slate-400 font-bold">نوع العملية:</span>
                  <span className={`px-2.5 py-0.5 rounded-lg text-xs font-black border ${getActionBadgeColor(detailModalLog.action || detailModalLog.activity)}`}>
                    {detailModalLog.action || detailModalLog.activity}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 dark:text-slate-400 font-bold">التاريخ والتوقيت:</span>
                  <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
                    {detailModalLog.timestamp?.seconds 
                      ? new Date(detailModalLog.timestamp.seconds * 1000).toLocaleString('ar-IQ') 
                      : (detailModalLog.createdAt ? new Date(detailModalLog.createdAt).toLocaleString('ar-IQ') : '-')}
                  </span>
                </div>
              </div>

              {/* بطاقة تفاصيل الموقف الصباحي للشعبة في حال كان الإجراء يخص الموقف */}
              {(detailModalLog.type === 'morning_status' || detailModalLog.morningStatusDate || (detailModalLog.action && detailModalLog.action.includes('الموقف الصباحي'))) && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-base">☀️</span>
                      <span className="font-black text-slate-800 dark:text-white text-xs sm:text-sm">تفاصيل الموقف الصباحي المعتمد للشعبة</span>
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-md border ${
                        detailModalLog.isModified 
                          ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700' 
                          : 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-700'
                      }`}>
                        {detailModalLog.isModified ? `تعديل الموقف (تعديل رقم ${detailModalLog.modificationCount || 1})` : 'إرسال الموقف الأصلي المعتمد'}
                      </span>
                    </div>
                    {detailModalLog.morningStatusDate && (
                      <span className="font-mono text-xs font-black text-amber-700 dark:text-amber-400">تاريخ الموقف: {detailModalLog.morningStatusDate}</span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 text-center text-xs">
                    <div className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <span className="text-[10px] text-slate-400 block font-bold">إجمالي الكادر</span>
                      <span className="font-black text-slate-800 dark:text-white text-sm">{detailModalLog.totalStaff || '-'}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 block font-bold">الحضور</span>
                      <span className="font-black text-emerald-700 dark:text-emerald-300 text-sm">{detailModalLog.presentCount ?? 0}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800">
                      <span className="text-[10px] text-blue-600 dark:text-blue-400 block font-bold">إجازات</span>
                      <span className="font-black text-blue-700 dark:text-blue-300 text-sm">{detailModalLog.leaveCount ?? 0}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800">
                      <span className="text-[10px] text-purple-600 dark:text-purple-400 block font-bold">زمنيات</span>
                      <span className="font-black text-purple-700 dark:text-purple-300 text-sm">{detailModalLog.timeOffCount ?? 0}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800">
                      <span className="text-[10px] text-teal-600 dark:text-teal-400 block font-bold">استراحة</span>
                      <span className="font-black text-teal-700 dark:text-teal-300 text-sm">{detailModalLog.restCount ?? 0}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-pink-50 dark:bg-pink-950/30 border border-pink-200 dark:border-pink-800">
                      <span className="text-[10px] text-pink-600 dark:text-pink-400 block font-bold">مرضيات</span>
                      <span className="font-black text-pink-700 dark:text-pink-300 text-sm">{detailModalLog.sickLeaveCount ?? 0}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800">
                      <span className="text-[10px] text-rose-600 dark:text-rose-400 block font-bold">غياب / إيفاد</span>
                      <span className="font-black text-rose-700 dark:text-rose-300 text-sm">{(detailModalLog.absenceCount ?? 0) + (detailModalLog.missionsCount ?? 0)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-600 dark:text-slate-300 pt-1">
                    <div>مدخل البيانات: <span className="font-black text-slate-800 dark:text-white">{detailModalLog.dataEntryBy || detailModalLog.userName || '-'}</span></div>
                    <div>مسؤول الشعبة المعتمد: <span className="font-black text-slate-800 dark:text-white">{detailModalLog.submittedBy || '-'}</span></div>
                    {detailModalLog.lastModifiedBy && <div>آخر تعديل بواسطة: <span className="font-black text-slate-800 dark:text-white">{detailModalLog.lastModifiedBy}</span></div>}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1.5">تفاصيل الإجراء:</label>
                <div className="p-3.5 bg-slate-100 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs leading-relaxed font-bold select-text">
                  {detailModalLog.details || 'لا توجد تفاصيل نصية مسجلة'}
                </div>
              </div>

              {/* Technical Meta */}
              <div className="p-3 bg-slate-100/60 dark:bg-slate-800/30 rounded-xl border border-slate-200/50 dark:border-slate-700/50 font-mono text-[10px] text-slate-400 space-y-1">
                <div>معرف المستخدم (UID): {detailModalLog.uid || detailModalLog.userId || 'غير متوفر'}</div>
                <div>معرف السجل (Doc ID): {detailModalLog.id}</div>
                {detailModalLog.mailId && <div>مرجع البريد: {detailModalLog.mailId}</div>}
                {detailModalLog.outgoingNumber && <div>رقم الصادر: {detailModalLog.outgoingNumber}</div>}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setDetailModalLog(null)}
                  className="px-5 py-2.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white rounded-xl font-black text-xs transition-colors"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
