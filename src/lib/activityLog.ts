import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref as storageRef } from 'firebase/storage';
import { db, auth, storage } from '@/lib/firebase';
import { STAFF_DATA } from '@/lib/staffData';

export type ActivityUser = {
  uid?: string;
  id?: string;
  userId?: string;
  name?: string;
  username?: string;
  email?: string | null;
  displayName?: string | null;
  role?: string;
  department?: string;
  workplace?: string;
  unit?: string;
  jobTitle?: string;
  position?: string;
  accountType?: string;
  isExternalEntity?: boolean;
};

const LOCAL_LOGS_CACHE_KEY = 'opdc_activity_logs_cache_v2';
const STORAGE_LOGS_PATH = 'public/activity_logs/logs_archive.json';

/**
 * قراءة جدول الملاك المحدث من الكاش أو STAFF_DATA
 */
function getActiveRoster(): any[] {
  if (typeof window !== 'undefined') {
    try {
      const cached =
        localStorage.getItem('opdc_staff_cache_v4') ||
        localStorage.getItem('opdc_quality_roster_cache');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
  }
  return STAFF_DATA;
}

/**
 * تحويل معرّف الشعبة الإنجليزي أو المختصر إلى الاسم العربي الرسمي
 */
export function resolveDepartmentArabicName(deptOrId: string = ''): string {
  const val = String(deptOrId || '').trim();
  if (!val) return 'قسم التنسيق والمتابعة المركزي';
  const map: Record<string, string> = {
    admin: 'شعبة الإدارة والحاسبة',
    central: 'شعبة المتابعة المركزية',
    southern: 'شعبة المنطقة الجنوبية',
    middle_euphrates: 'شعبة الفرات الأوسط',
    'middle-euphrates': 'شعبة الفرات الأوسط',
    western: 'شعبة المنطقة الغربية',
    logistics: 'الشعبة اللوجستية',
    tankers: 'شعبة الحوضيات',
    private_transport: 'شعبة النقل الأهلي',
    'private-transport': 'شعبة النقل الأهلي',
    performance: 'وحدة الجودة وتقييم الأداء',
    performance_quality: 'وحدة الجودة وتقييم الأداء',
    office_unit: 'وحدة المكتب',
    'office-unit': 'وحدة المكتب',
    department_followup: 'إدارة القسم والوكلاء',
    'department-followup': 'إدارة القسم والوكلاء',
  };
  return map[val] || val;
}

/**
 * البحث عن موظف في جدول الملاك بالاسم أو المعرّف
 */
function findStaffMember(identifier?: string, nameHint?: string): any | null {
  const roster = getActiveRoster();
  const cleanId = String(identifier || '').trim().toLowerCase();
  const cleanName = String(nameHint || '').trim();

  if (cleanId) {
    const byId = roster.find(
      (s) =>
        String(s.id || '').toLowerCase() === cleanId ||
        String(s.uid || '').toLowerCase() === cleanId ||
        String(s.username || '').toLowerCase() === cleanId
    );
    if (byId) return byId;
  }
  if (cleanName) {
    const byExactName = roster.find((s) => String(s.name || '').trim() === cleanName);
    if (byExactName) return byExactName;
    const byPartial = roster.find(
      (s) =>
        cleanName.length >= 5 &&
        (String(s.name || '').includes(cleanName) || cleanName.includes(String(s.name || '')))
    );
    if (byPartial) return byPartial;
  }
  return null;
}

/**
 * تحديد التصنيف التلقائي للعملية في حال عدم تحديده صراحة
 */
export function inferActivityCategory(action: string, details: string = '', extra: Record<string, any> = {}): string {
  if (extra.category) return String(extra.category);
  const combined = `${action} ${details} ${extra.type || ''}`.toLowerCase();

  if (combined.includes('دخول') || combined.includes('خروج') || combined.includes('login') || combined.includes('logout') || combined.includes('جلسة')) {
    return 'أمان وتسجيل دخول';
  }
  if (combined.includes('إجازة') || combined.includes('اجازة') || combined.includes('مرضية') || combined.includes('زمنية') || combined.includes('واجب عمل') || combined.includes('طلب إجازة') || combined.includes('إيفاد') || combined.includes('عمل إضافي')) {
    return 'إجازات وموافقات الدوام';
  }
  if (combined.includes('مقترح') || combined.includes('اقتراح')) {
    return 'اقتراحات وأفكار تطويرية';
  }
  if (combined.includes('صباحي') || combined.includes('بصمة') || combined.includes('حضور') || combined.includes('غياب') || combined.includes('دوام')) {
    return 'موقف صباحي ودوام';
  }
  if (combined.includes('شهري') || combined.includes('شهر') || combined.includes('موقف شهري') || combined.includes('فصلي') || combined.includes('تقرير دوري')) {
    return 'مواقف شهرية ودورية';
  }
  if (combined.includes('يومي') || combined.includes('موقف') || combined.includes('حركة') || combined.includes('حوضية') || combined.includes('منتجات')) {
    return 'مواقف يومية';
  }
  if (combined.includes('بريد') || combined.includes('وارد') || combined.includes('صادر') || combined.includes('إحالة') || combined.includes('كتاب') || combined.includes('مذكرة')) {
    return 'بريد وتوجيهات';
  }
  if (combined.includes('إرفاق') || combined.includes('ارفاق') || combined.includes('مرفق') || combined.includes('ملف') || combined.includes('سكنر') || combined.includes('أرشفة') || combined.includes('مستند') || combined.includes('وثيقة')) {
    return 'أرشفة ومرفقات';
  }
  if (combined.includes('لجنة') || combined.includes('تحقيق') || combined.includes('أمر إداري') || combined.includes('دائمية')) {
    return 'لجان وأوامر';
  }
  if (combined.includes('صلاحية') || combined.includes('مستخدم') || combined.includes('حساب') || combined.includes('كلمة المرور') || combined.includes('تفعيل') || combined.includes('تعطيل')) {
    return 'إدارة الحسابات والصلاحيات';
  }
  if (combined.includes('تعديل') || combined.includes('حذف') || combined.includes('إضافة') || combined.includes('تحديث') || combined.includes('استيراد') || combined.includes('تصدير') || combined.includes('ملاك') || combined.includes('مراجع') || combined.includes('استعلامات') || combined.includes('تقييم')) {
    return 'إدخال وتعديل بيانات';
  }

  return 'عمليات عامة';
}

function readLocalLogsCache(): any[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_LOGS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function appendToLocalLogsCache(logItem: Record<string, any>) {
  if (typeof window === 'undefined') return;
  try {
    const existing = readLocalLogsCache();
    const filtered = existing.filter((x) => x && x.id !== logItem.id);
    const updated = [logItem, ...filtered].slice(0, 800);
    localStorage.setItem(LOCAL_LOGS_CACHE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('opdc_activity_log_added', { detail: logItem }));
  } catch (_) {}
}

/**
 * تسجيل حركة أو عملية في سجل العمليات العام activity_logs وفي المركز الموحد __activity_logs_hub__
 * يسجل هوية الموظف الصريحة، الشعبة، الإجراء، التفاصيل، والتاريخ بدقة
 */
/** تاريخ اليوم بتوقيت الجهاز (بغداد) وليس UTC — حتى لا تُسجَّل عمليات ما بعد منتصف الليل باليوم السابق */
export function localDateKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function logActivity(
  user: ActivityUser | null | undefined,
  action: string,
  details?: string,
  extra: Record<string, any> = {}
) {
  try {
    // 1. استرجاع بيانات المستخدم بشكل شامل حتى لو كانت القيمة الممررة جزئية أو غير مكتملة
    let resolvedUser: any = user || {};
    if (
      !resolvedUser.uid &&
      !resolvedUser.id &&
      !resolvedUser.name &&
      !resolvedUser.email &&
      typeof window !== 'undefined'
    ) {
      try {
        const last = localStorage.getItem('opdc_last_user');
        if (last) resolvedUser = JSON.parse(last);
      } catch (_) {}
    }

    const authUid = auth.currentUser?.uid || '';
    const actorId =
      resolvedUser.id ||
      resolvedUser.userId ||
      resolvedUser.username ||
      resolvedUser.uid ||
      authUid ||
      '';
    // مهم جداً: في قواعد Firestore لـ activity_logs يجب أن يطابق uid قيمة request.auth.uid
    const firebaseUid = authUid || resolvedUser.uid || actorId || '';
    const email = resolvedUser.email || auth.currentUser?.email || '';
    const username =
      resolvedUser.username ||
      (resolvedUser.id && !String(resolvedUser.id).includes('-') ? resolvedUser.id : '') ||
      (email ? email.split('@')[0] : '') ||
      '';

    let userName =
      extra.employeeName ||
      extra.userName ||
      resolvedUser.name ||
      resolvedUser.displayName ||
      (typeof window !== 'undefined' ? localStorage.getItem('opdc_cached_name') : '') ||
      username ||
      email ||
      'مستخدم النظام';
    userName = String(userName).trim();

    // استخراج الشعبة، الدور، والعنوان الوظيفي بدقة
    let dept = extra.department || resolvedUser.department || resolvedUser.workplace || '';
    let role = extra.role || resolvedUser.role || '';
    let jobTitle = extra.jobTitle || resolvedUser.jobTitle || resolvedUser.position || '';

    // إكمال النواقص من جدول الملاك الرسمي المحدث
    const staffMember = findStaffMember(actorId || username, userName);
    if (staffMember) {
      if (!userName || userName === 'مستخدم النظام' || userName === username) {
        userName = staffMember.name || userName;
      }
      if (!dept || dept === 'عام' || dept === 'قسم التنسيق والمتابعة المركزي') {
        dept = staffMember.department || dept;
      }
      if (!role || role === 'employee') {
        role = staffMember.role || role;
      }
      if (!jobTitle) {
        jobTitle = staffMember.jobTitle || jobTitle;
      }
    }

    dept = resolveDepartmentArabicName(dept);

    const accountType =
      extra.accountType ||
      resolvedUser.accountType ||
      (extra.isExternalEntity || resolvedUser.isExternalEntity ? 'external' : 'internal');
    const category = inferActivityCategory(action, details || '', extra);
    const nowIso = new Date().toISOString();
    const todayDate = localDateKey();
    const logId = String(extra.id || `act_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

    const basePayload: Record<string, any> = {
      ...extra,
      id: logId,
      uid: firebaseUid,
      userId: actorId || firebaseUid,
      actorId: actorId || firebaseUid,
      userName,
      name: userName,
      username: username || staffMember?.id || '',
      email: email || '',
      role: role || 'موظف',
      department: dept || 'قسم التنسيق والمتابعة المركزي',
      jobTitle: jobTitle || '',
      accountType,
      category,
      action: action.trim(),
      activity: action.trim(),
      details: details ? details.trim() : '',
      module: extra.module || category,
      performedBy: userName,
      date: extra.date || todayDate,
      timeWithSeconds: new Date().toLocaleTimeString('en-GB', { hour12: false }),
      createdAt: extra.createdAt || nowIso,
      updatedAt: nowIso,
    };

    // منع الحقول undefined نهائياً لضمان قبول الوثيقة في Firestore
    const cleanJsonPayload: Record<string, any> = {};
    Object.entries(basePayload).forEach(([k, v]) => {
      if (v !== undefined && typeof v !== 'function') {
        cleanJsonPayload[k] = v;
      }
    });

    // 1. حفظ فوري في الكاش المحلي وإطلاق حدث لحظي للواجهة (0ms)
    appendToLocalLogsCache(cleanJsonPayload);

    const firestorePayload: Record<string, any> = {
      ...cleanJsonPayload,
      timestamp: serverTimestamp(),
    };

    // 2. الحفظ في مركز سجلات العمليات المفتوح لجميع المستخدمين المسجلين (__activity_logs_hub__)
    const hubWritePromise = setDoc(
      doc(db, 'developer_chats', 'activity_logs_hub', 'messages', logId),
      firestorePayload,
      { merge: true }
    ).catch((err) => {
      console.warn('Hub activity log write warning:', err);
    });

    // 3. الحفظ في مجموعة activity_logs القياسية
    const collectionWritePromise = addDoc(collection(db, 'activity_logs'), firestorePayload).catch(
      (clientErr) => {
        console.warn('Client activity_logs write warning:', clientErr);
      }
    );

    // (أُلغي الحفظ المكرر عبر السيرفر و Cloud Storage: كان يبطئ كل عملية ولا يضيف شيئاً،
    //  فالتخزين السحابي غير مفعّل والسيرفر يكتب في نفس المركز أعلاه)

    await Promise.allSettled([hubWritePromise, collectionWritePromise]);
  } catch (error) {
    console.warn('Activity log write notice:', error);
  }
}

/**
 * الدالة المركزية الموحدة لتسجيل أي عملية حفظ/تعديل/إرسال في activity_logs
 * logActivityEvent({ action, module, details, performedBy })
 * performedBy: كائن المستخدم (أو اسمه كنص). تُسجَّل: اسم المستخدم، نوع العملية، القسم، والتاريخ والوقت بالثواني.
 */
export async function logActivityEvent(params: {
  action: string;
  module?: string;
  details?: string;
  performedBy?: ActivityUser | string | null;
  department?: string;
  extra?: Record<string, any>;
}) {
  const { action, module, details, performedBy, department, extra = {} } = params;
  const user: ActivityUser | null =
    typeof performedBy === 'string' ? { name: performedBy } : performedBy || null;
  return logActivity(user, action, details, {
    ...extra,
    ...(module ? { module, category: extra.category || module } : {}),
    ...(department ? { department } : {}),
  });
}

/**
 * استخراج الطابع الزمني بالمللي ثانية لأي وثيقة سجل
 */
export function getActivityLogTimeMs(log: any): number {
  if (!log) return 0;
  if (log.timestamp?.toDate) {
    try {
      return log.timestamp.toDate().getTime();
    } catch (_) {}
  }
  if (typeof log.timestamp?.seconds === 'number') {
    return log.timestamp.seconds * 1000;
  }
  if (typeof log.timestamp?._seconds === 'number') {
    return log.timestamp._seconds * 1000;
  }
  for (const field of ['createdAt', 'updatedAt', 'submittedAt', 'lastModifiedAt', 'forwardedAt', 'date']) {
    const val = log[field];
    if (!val) continue;
    if (typeof val?.toDate === 'function') {
      try {
        return val.toDate().getTime();
      } catch (_) {}
    }
    if (typeof val?.seconds === 'number') return val.seconds * 1000;
    const parsed = new Date(val).getTime();
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

/**
 * تطبيع وإثراء وثيقة سجل العمليات ببيانات الموظف والشعبة من جدول الملاك
 */
export function normalizeActivityLogItem(raw: any, fallbackId?: string): any {
  if (!raw || typeof raw !== 'object') return null;
  const action = String(raw.action || raw.activity || '').trim();
  if (!action) return null;

  const id = String(raw.id || fallbackId || `log_${getActivityLogTimeMs(raw)}_${action.slice(0, 10)}`);
  let userName = String(
    raw.userName ||
      raw.name ||
      raw.employeeName ||
      raw.submittedBy ||
      raw.dataEntryBy ||
      raw.createdBy ||
      raw.actorName ||
      raw.username ||
      'مستخدم النظام'
  ).trim();

  const actorId = String(raw.actorId || raw.userId || raw.uid || raw.username || '').trim();
  let dept = String(raw.department || raw.departmentName || raw.departmentId || '').trim();
  let role = String(raw.role || '').trim();
  let jobTitle = String(raw.jobTitle || '').trim();
  let username = String(raw.username || '').trim();

  const staffMember = findStaffMember(actorId || username, userName);
  if (staffMember) {
    if (!userName || userName === 'مستخدم النظام' || userName === username) {
      userName = staffMember.name || userName;
    }
    if (!dept || dept === 'عام' || dept === 'قسم التنسيق والمتابعة المركزي') {
      dept = staffMember.department || dept;
    }
    if (!role || role === 'employee' || role === 'موظف') {
      role = staffMember.role || role;
    }
    if (!jobTitle) {
      jobTitle = staffMember.jobTitle || jobTitle;
    }
    if (!username && staffMember.id) {
      username = staffMember.id;
    }
  }

  dept = resolveDepartmentArabicName(dept);
  const details = String(raw.details || raw.description || raw.notes || '').trim();
  const category = raw.category || inferActivityCategory(action, details, raw);
  const timeMs = getActivityLogTimeMs(raw);
  const isoStr = timeMs > 0 ? new Date(timeMs).toISOString() : raw.createdAt || new Date().toISOString();

  return {
    ...raw,
    id,
    userName,
    name: userName,
    username,
    userId: actorId || raw.uid || '',
    uid: raw.uid || actorId || '',
    department: dept || 'قسم التنسيق والمتابعة المركزي',
    role: role || 'موظف',
    jobTitle: jobTitle || '',
    action,
    activity: action,
    details,
    category,
    createdAt: raw.createdAt || isoStr,
    date: raw.date || isoStr.split('T')[0],
    _timeMs: timeMs,
  };
}

/**
 * استرجاع وبناء سجلات العمليات من المجموعات التشغيلية الفعلية (الموقف الصباحي، اللجان، البريد، البصمة، التقييمات، الاستعلامات، الملاك)
 * لضمان عدم ضياع أي حركة سابقة أو حالية في النظام نهائياً
 */
async function collectOperationalBackfillLogs(): Promise<any[]> {
  const results: any[] = [];

  // 1. المواقف الصباحية من مركز المواقف الصباحية ومن daily_morning_status
  const processMorningStatusDoc = (docId: string, d: any) => {
    if (!d || (!d.departmentId && !d.departmentName)) return;
    const deptName = resolveDepartmentArabicName(d.departmentName || d.departmentId);
    const dateStr = d.date || docId.split('_').pop() || '';
    const actor = d.lastModifiedBy || d.dataEntryBy || d.submittedBy || 'مسؤول الموقف الصباحي';
    const modCount = Number(d.modificationCount || 1);
    const isUpdated = modCount > 1 || Boolean(d.lastModifiedBy);
    const action = isUpdated ? 'تعديل الموقف الصباحي للشعبة' : 'إرسال الموقف الصباحي للشعبة';
    const total = Array.isArray(d.records) ? d.records.length : d.totalStaff || 0;
    const present = d.presentCount ?? (Array.isArray(d.records) ? d.records.filter((r: any) => r.status === 'حضور').length : 0);
    const leaves = d.leaveCount ?? (Array.isArray(d.records) ? d.records.filter((r: any) => r.status === 'إجازة').length : 0);
    const details = `الموقف الصباحي لشعبة (${deptName}) لتاريخ (${dateStr}) - إجمالي الكادر: ${total} (حضور: ${present}، إجازات: ${leaves}) - المعتمد: ${d.submittedBy || actor}`;
    const createdAt = d.lastModifiedAt || d.updatedAt || d.submittedAt || (dateStr ? `${dateStr}T08:30:00.000Z` : new Date().toISOString());

    const item = normalizeActivityLogItem(
      {
        id: `op_ms_${docId}`,
        userName: actor,
        department: deptName,
        action,
        details,
        category: 'موقف صباحي ودوام',
        type: 'morning_status',
        morningStatusDate: dateStr,
        departmentId: d.departmentId,
        departmentName: deptName,
        createdAt,
        date: dateStr,
        timestamp: d.timestamp || d.updatedAt || d.submittedAt,
      },
      `op_ms_${docId}`
    );
    if (item) results.push(item);

    // توثيق حركات الموظفين اليومية (حضور، إجازات، زمنيات، إيفادات، واجبات) لربطها بملف الموظف والمؤشر
    if (Array.isArray(d.records)) {
      d.records.forEach((rec: any, idx: number) => {
        const empName = rec.employeeName || rec.name || rec.userName || '';
        if (!rec || !empName) return;
        const recStatus = rec.status || 'حضور';
        const isLeaveOrSpecial = recStatus === 'إجازة' || recStatus === 'إجازة مرضية' || recStatus === 'مرضية' || recStatus === 'زمنية' || recStatus === 'إيفاد' || recStatus === 'واجب عمل' || recStatus === 'غياب' || rec.leaveType;
        
        const leaveLabel = rec.leaveType ? `${recStatus} (${rec.leaveType})` : recStatus;
        const isApproved = rec.managerApprovalStatus === 'approved' || rec.approvalStatus === 'approved' || rec.directorApproved;
        
        const recAction = isLeaveOrSpecial
          ? (isApproved ? `مصادقة إجازة: ${leaveLabel}` : `تسجيل ${leaveLabel} بالموقف الصباحي`)
          : `تسجيل حضور بالدوام الرسمي (الموقف الصباحي)`;
        
        const recDetails = `الموظف: ${empName} (${deptName}) - الحالة: ${leaveLabel}${rec.notes || rec.note ? ` - ملاحظات: ${rec.notes || rec.note}` : ''}${rec.orderNumber ? ` - الأمر: ${rec.orderNumber}` : ''}${isApproved ? ' [تمت مصادقة مدير القسم]' : ''}`;
        
        const empLog = normalizeActivityLogItem(
          {
            id: `op_ms_emp_${docId}_${idx}`,
            userName: empName,
            employeeName: empName,
            targetEmployeeName: empName,
            employeeId: rec.employeeId || rec.id || rec.officialId || '',
            department: deptName,
            action: recAction,
            details: recDetails,
            category: isLeaveOrSpecial ? 'إجازات وموافقات الدوام' : 'موقف صباحي ودوام',
            type: isLeaveOrSpecial ? 'morning_status_leave' : 'morning_status_attendance',
            date: dateStr,
            createdAt,
            timestamp: d.timestamp || d.updatedAt || d.submittedAt,
          },
          `op_ms_emp_${docId}_${idx}`
        );
        if (empLog) results.push(empLog);
      });
    }
  };

  try {
    const msHubSnap = await getDocs(
      query(collection(db, 'developer_chats', 'morning_status_hub', 'messages'), limit(300))
    );
    msHubSnap.forEach((docSnap) => processMorningStatusDoc(docSnap.id, docSnap.data()));
  } catch (_) {}

  try {
    const msSnap = await getDocs(query(collection(db, 'daily_morning_status'), limit(300)));
    msSnap.forEach((docSnap) => processMorningStatusDoc(docSnap.id, docSnap.data()));
  } catch (_) {}

  // 2. اللجان التحقيقية والدائمية (committees + __committees_hub__)
  const processCommitteeDoc = (docId: string, d: any) => {
    if (!d || d._deleted || (!d.committeeName && !d.orderNumber && !d.subject && !d.name)) return;
    const isPerm = d.committeeType === 'permanent' || d.type === 'permanent' || d.category === 'دائمية' || d.permanentKey;
    const typeLabel = isPerm ? 'لجنة دائمية' : 'لجنة تحقيقية / أمر إداري';
    const actor = d.updatedByName || d.createdByName || d.createdBy || d.userName || d.headName || 'مسؤول وحدة اللجان';
    const dept = resolveDepartmentArabicName(d.department || d.division || d.workplace || 'شعبة المتابعة اللوجستية');
    const title = d.committeeName || d.name || d.subject || d.permanentTitle || `أمر إداري رقم ${d.orderNumber || d.adminOrderNumber || ''}`;
    const ordNo = d.orderNumber || d.adminOrderNumber || '';
    const ordDate = d.orderDate || d.adminOrderDate || '';
    const details = `${typeLabel}: ${title}${ordNo ? ` - الأمر: ${ordNo}` : ''}${ordDate ? ` بتاريخ ${ordDate}` : ''}${d.headName ? ` - رئيس اللجنة: ${d.headName}` : ''}`;
    const createdAt = d.updatedAt || d.createdAt || ordDate || new Date().toISOString();

    const item = normalizeActivityLogItem(
      {
        id: `op_comm_${docId}`,
        userName: actor,
        department: dept,
        action: d.updatedAt && d.updatedAt !== d.createdAt ? `تحديث بيانات ${typeLabel}` : `تشكيل ${typeLabel}`,
        details,
        category: 'لجان وأوامر',
        createdAt,
        timestamp: d.timestamp || d.updatedAt || d.createdAt,
      },
      `op_comm_${docId}`
    );
    if (item) results.push(item);

    // توثيق القضايا المستقلة التابعة للجان
    if (Array.isArray(d.cases)) {
      d.cases.forEach((cs: any, cIdx: number) => {
        if (!cs || (!cs.subject && !cs.name)) return;
        const caseTitle = cs.subject || cs.name || `قضية رقم ${cIdx + 1}`;
        const csActor = cs.updatedByName || cs.createdByName || actor;
        const csDetails = `قضية تحقيقية: ${caseTitle} - تابعة لـ (${title})${cs.status ? ` - الموقف: ${cs.status}` : ''}${cs.decisionNumber ? ` - القرار: ${cs.decisionNumber}` : ''}`;
        const csItem = normalizeActivityLogItem(
          {
            id: `op_comm_case_${docId}_${cIdx}`,
            userName: csActor,
            department: dept,
            action: `تسجيل / متابعة قضية: ${caseTitle}`,
            details: csDetails,
            category: 'لجان وأوامر',
            createdAt: cs.updatedAt || cs.createdAt || createdAt,
            timestamp: cs.timestamp || d.timestamp,
          },
          `op_comm_case_${docId}_${cIdx}`
        );
        if (csItem) results.push(csItem);
      });
    }
  };

  try {
    const commHubSnap = await getDocs(
      query(collection(db, 'developer_chats', 'committees_hub', 'messages'), limit(300))
    );
    commHubSnap.forEach((docSnap) => processCommitteeDoc(docSnap.id, docSnap.data()));
  } catch (_) {}

  try {
    const commSnap = await getDocs(query(collection(db, 'committees'), limit(300)));
    commSnap.forEach((docSnap) => processCommitteeDoc(docSnap.id, docSnap.data()));
  } catch (_) {}

  // 3. سجلات الموظفين في وحدة البصمة والإجازات (central_employee_records & employee_records)
  const processEmployeeRecordDoc = (docId: string, d: any) => {
    if (!d || (!d.employeeName && !d.name)) return;
    const empName = d.employeeName || d.name || '';
    const recTypeMap: Record<string, string> = {
      leave: 'تسجيل إجازة اعتيادية',
      sick_leave: 'تسجيل إجازة مرضية',
      time_off: 'تسجيل إجازة زمنية',
      mission: 'تسجيل كتاب إيفاد / مهمة رسمية',
      overtime: 'تسجيل ساعات عمل إضافي',
      work_duty: 'تسجيل واجب عمل خارجي',
      absence: 'تسجيل غياب',
      attendance: 'تسجيل بصمة حضور وانصراف',
      suggestion: 'تقديم مقترح تطويري',
    };
    const action = recTypeMap[d.type] || d.action || `إدخال سجل موظف (${d.type || 'عام'})`;
    const actor = d.createdByName || d.recordedBy || d.updatedBy || empName || 'مسؤول وحدة البصمة';
    const dept = resolveDepartmentArabicName(d.department || 'شعبة الإدارة والحاسبة');
    const details = `الموظف: ${empName} (${dept})${d.notes ? ` - ${d.notes}` : ''}${d.reason ? ` - السبب: ${d.reason}` : ''}${d.date ? ` - التاريخ: ${d.date}` : ''}`;
    const createdAt = d.createdAt || d.updatedAt || d.date || new Date().toISOString();

    const item = normalizeActivityLogItem(
      {
        id: `op_emprec_${docId}`,
        userName: actor,
        employeeName: empName,
        department: dept,
        action,
        details,
        category: d.type === 'suggestion' ? 'اقتراحات وأفكار تطويرية' : 'إجازات وموافقات الدوام',
        createdAt,
        date: d.date,
        timestamp: d.timestamp || d.createdAt,
      },
      `op_emprec_${docId}`
    );
    if (item) results.push(item);
  };

  try {
    const empRecSnap = await getDocs(query(collection(db, 'central_employee_records'), limit(400)));
    empRecSnap.forEach((docSnap) => processEmployeeRecordDoc(docSnap.id, docSnap.data()));
  } catch (_) {}

  try {
    const empRec2Snap = await getDocs(query(collection(db, 'employee_records'), limit(300)));
    empRec2Snap.forEach((docSnap) => processEmployeeRecordDoc(docSnap.id, docSnap.data()));
  } catch (_) {}

  // 4. البريد الرسمي والإحالات (admin_mail, central_incoming_mail, logistics_incoming_mail)
  const processMailDoc = (prefix: string, docId: string, d: any) => {
    if (!d || (!d.subject && !d.bookNumber && !d.title)) return;
    const actor = d.forwardedByName || d.createdByName || d.createdBy || d.senderName || d.employeeName || 'موظف البريد والأرشفة';
    const dept = resolveDepartmentArabicName(d.department || d.targetDepartment || d.sourceDepartment || 'شعبة الإدارة والحاسبة');
    const mailType = d.direction === 'outgoing' || d.type === 'outgoing' ? 'صادر' : 'وارد';
    const action = d.forwardedTo ? `إحالة كتاب رسمي (${mailType})` : `تسجيل كتاب رسمي (${mailType})`;
    const details = `الموضوع: ${d.subject || d.title || 'كتاب رسمي'}${d.bookNumber ? ` - العدد: ${d.bookNumber}` : ''}${d.bookDate ? ` في ${d.bookDate}` : ''}${d.forwardedToName ? ` - محال إلى: ${d.forwardedToName}` : ''}`;
    const createdAt = d.updatedAt || d.forwardedAt || d.createdAt || d.bookDate || new Date().toISOString();

    const item = normalizeActivityLogItem(
      {
        id: `op_mail_${prefix}_${docId}`,
        userName: actor,
        department: dept,
        action,
        details,
        category: 'بريد وتوجيهات',
        createdAt,
        timestamp: d.timestamp || d.createdAt,
      },
      `op_mail_${prefix}_${docId}`
    );
    if (item) results.push(item);
  };

  for (const colName of ['admin_mail', 'central_incoming_mail', 'central_outgoing_mail', 'logistics_incoming_mail', 'logistics_outgoing_mail']) {
    try {
      const snap = await getDocs(query(collection(db, colName), limit(200)));
      snap.forEach((docSnap) => processMailDoc(colName, docSnap.id, docSnap.data()));
    } catch (_) {}
  }

  // 5. متابعة الاستعلامات (admin_inquiries)
  try {
    const inqSnap = await getDocs(query(collection(db, 'admin_inquiries'), limit(250)));
    inqSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (!d || !d.visitorName) return;
      const actor = d.recordedByName || d.createdByName || d.createdBy || 'موظف الاستعلامات';
      const dept = resolveDepartmentArabicName(d.department || 'شعبة المتابعة المركزية');
      const details = `المراجع: ${d.visitorName} - الجهة المقصودة: ${d.targetDepartment || d.detailedDestination || 'القسم'} - الغرض: ${d.purpose || ''}`;
      const item = normalizeActivityLogItem(
        {
          id: `op_inq_${docSnap.id}`,
          userName: actor,
          department: dept,
          action: 'تسجيل مراجع في متابعة الاستعلامات',
          details,
          category: 'إدخال وتعديل بيانات',
          createdAt: d.createdAt || d.date || new Date().toISOString(),
          timestamp: d.timestamp || d.createdAt,
        },
        `op_inq_${docSnap.id}`
      );
      if (item) results.push(item);
    });
  } catch (_) {}

  // 6. تقييمات موظفي الشعب (division_staff_evaluations)
  try {
    const evalSnap = await getDocs(query(collection(db, 'division_staff_evaluations'), limit(250)));
    evalSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (!d || (!d.employeeName && !d.staffName)) return;
      const emp = d.employeeName || d.staffName;
      const actor = d.evaluatorName || d.createdByName || d.evaluatedBy || 'مسؤول الشعبة';
      const dept = resolveDepartmentArabicName(d.department || '');
      const details = `تقييم الموظف: ${emp} (${dept}) - الدرجة/التقدير: ${d.totalScore ?? d.score ?? d.rating ?? 'معتمد'}`;
      const item = normalizeActivityLogItem(
        {
          id: `op_eval_${docSnap.id}`,
          userName: actor,
          department: dept,
          action: 'اعتماد تقييم أداء موظف',
          details,
          category: 'إدخال وتعديل بيانات',
          createdAt: d.updatedAt || d.createdAt || new Date().toISOString(),
          timestamp: d.timestamp || d.createdAt,
        },
        `op_eval_${docSnap.id}`
      );
      if (item) results.push(item);
    });
  } catch (_) {}

  // 7. تحديثات جدول الملاك في وحدة الجودة (__quality_roster_hub__)
  try {
    const rosterHubSnap = await getDocs(
      query(collection(db, 'developer_chats', 'quality_roster_hub', 'messages'), limit(200))
    );
    rosterHubSnap.forEach((docSnap) => {
      const d = docSnap.data();
      if (!d || (!d.name && !d.id)) return;
      const actor = d.updatedBy || d.deletedBy || 'مسؤول وحدة الجودة';
      const isDeleted = d._rosterType === 'deleted' || docSnap.id.startsWith('del_');
      const empName = d.name || d.id;
      const dept = resolveDepartmentArabicName(d.department || 'وحدة الجودة وتقييم الأداء');
      const action = isDeleted
        ? 'حذف منتسب من جدول الملاك (وحدة الجودة)'
        : 'تحديث بيانات منتسب في جدول الملاك (وحدة الجودة)';
      const details = `المنتسب: ${empName} - التشكيل: ${dept}${d.jobTitle ? ` - العنوان الوظيفي: ${d.jobTitle}` : ''}`;
      const item = normalizeActivityLogItem(
        {
          id: `op_roster_${docSnap.id}`,
          userName: actor,
          department: 'وحدة الجودة وتقييم الأداء',
          action,
          details,
          category: 'إدخال وتعديل بيانات',
          createdAt: d.updatedAt || d.deletedAt || new Date().toISOString(),
        },
        `op_roster_${docSnap.id}`
      );
      if (item) results.push(item);
    });
  } catch (_) {}

  // 8. حسابات المستخدمين والصلاحيات (users) لضمان توثيق حركة تفعيل وتهيئة الحساب لكافة الموظفين
  try {
    const usersSnap = await getDocs(query(collection(db, 'users'), limit(300)));
    usersSnap.forEach((docSnap) => {
      const u = docSnap.data();
      if (!u || (!u.name && !u.username)) return;
      const uName = String(u.name || u.displayName || u.username || '').trim();
      const dept = resolveDepartmentArabicName(u.department || u.workplace || '');
      const createdDate = u.createdAt || u.updatedAt || new Date().toISOString();
      const permsCount = u.permissions ? Object.keys(u.permissions).length : 0;
      const notifsCount = u.notifications ? Object.values(u.notifications).filter(Boolean).length : 0;

      const userLog = normalizeActivityLogItem(
        {
          id: `op_user_${docSnap.id}`,
          uid: u.uid || docSnap.id,
          userId: u.uid || docSnap.id,
          actorId: u.updatedBy || 'المبرمج (مدير النظام)',
          userName: uName,
          name: uName,
          username: u.username || '',
          email: u.email || '',
          employeeName: uName,
          targetEmployeeName: uName,
          department: dept,
          role: u.role || 'موظف',
          action: 'تهيئة وتفعيل حساب المستخدم والصلاحيات',
          details: `الموظف: ${uName} (${dept}) - الدور: ${u.role || 'موظف'} - الصلاحيات: ${permsCount} صفحة - الإشعارات المفعلة: ${notifsCount}`,
          category: 'إدارة الحسابات والصلاحيات',
          createdAt: createdDate,
          date: String(createdDate).split('T')[0],
          timestamp: u.updatedAt || u.createdAt,
        },
        `op_user_${docSnap.id}`
      );
      if (userLog) results.push(userLog);
    });
  } catch (_) {}

  return results;
}

/**
 * مستمع موحد وشامل لسجل العمليات في الوقت الفعلي
 * يدمج:
 * 1. الكاش المحلي والأحداث اللحظية (0ms)
 * 2. مركز سجلات العمليات المفتوح (developer_chats/__activity_logs_hub__/messages)
 * 3. مجموعة activity_logs القياسية
 * 4. أرشيف السيرفر و Cloud Storage (/api/activity-log + logs_archive.json)
 * 5. السجلات التشغيلية الفعلية (المواقف الصباحية، اللجان، البريد، البصمة، الاستعلامات، التقييمات، الملاك)
 */
export function listenUnifiedActivityLogs(
  onUpdate: (logs: any[]) => void,
  options?: { includeOperationalBackfill?: boolean; maxLimit?: number; days?: number }
): () => void {
  const includeBackfill = options?.includeOperationalBackfill !== false;
  const maxLimit = options?.maxLimit || 5000;
  // نجلب سجلات آخر N يوم بالتاريخ (الافتراضي 31 يوماً)، والواجهة تعرض اليوم افتراضياً.
  // سابقاً كان الجلب limit(2000) بلا ترتيب فيُرجع أقدم السجلات ويُخفي عمليات اليوم.
  const sinceDays = Math.max(1, options?.days || 31);
  const sinceKey = localDateKey(new Date(Date.now() - (sinceDays + 1) * 86400000));

  let isDisposed = false;
  const localMap = new Map<string, any>();
  const hubMap = new Map<string, any>();
  const primaryMap = new Map<string, any>();
  const remoteArchiveMap = new Map<string, any>();
  const operationalMap = new Map<string, any>();

  const emitMerged = () => {
    if (isDisposed) return;

    const combinedById = new Map<string, any>();

    // الترتيب من الأقل أولوية إلى الأعلى أولوية بحيث تفوز الوثائق الصريحة الأحدث
    const mergeSource = (sourceMap: Map<string, any>) => {
      sourceMap.forEach((val, key) => {
        if (!val) return;
        const normalized = normalizeActivityLogItem(val, key);
        if (normalized) {
          combinedById.set(normalized.id, {
            ...(combinedById.get(normalized.id) || {}),
            ...normalized,
          });
        }
      });
    };

    if (includeBackfill) mergeSource(operationalMap);
    mergeSource(remoteArchiveMap);
    mergeSource(localMap);
    mergeSource(hubMap);
    mergeSource(primaryMap);

    // إزالة التكرار الدلالي (نفس الفاعل + نفس العملية + نفس التفاصيل في نفس الدقيقة)
    const seenSignatures = new Set<string>();
    const deduped: any[] = [];

    const sortedAll = Array.from(combinedById.values()).sort(
      (a, b) => (b._timeMs || 0) - (a._timeMs || 0)
    );

    for (const item of sortedAll) {
      // إذا كان السجل مولّداً تلقائياً (op_*) ولدينا سجل صريح لنفس الحدث واليوم، نتجنب الازدواجية
      const minuteBucket = item._timeMs ? Math.floor(item._timeMs / 60000) : item.date || '';
      const sig = `${item.userName}|${item.action}|${(item.details || '').slice(0, 80)}|${minuteBucket}`;
      if (seenSignatures.has(sig)) continue;
      seenSignatures.add(sig);
      deduped.push(item);
      if (deduped.length >= maxLimit) break;
    }

    onUpdate(deduped);
  };

  // 1. تحميل الكاش المحلي فوراً
  const cachedLogs = readLocalLogsCache();
  cachedLogs.forEach((item) => {
    if (item && item.id) localMap.set(item.id, item);
  });
  if (localMap.size > 0) {
    emitMerged();
  }

  // الاستماع لأي عملية جديدة تُسجل في نفس المتصفح لحظياً
  const handleLocalEvent = (e: Event) => {
    const customEvent = e as CustomEvent;
    const item = customEvent.detail;
    if (item && item.id) {
      localMap.set(item.id, item);
      emitMerged();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('opdc_activity_log_added', handleLocalEvent);
  }

  // 2. الاستماع اللحظي لمركز سجلات العمليات المفتوح (__activity_logs_hub__)
  const unsubHub = onSnapshot(
    query(collection(db, 'developer_chats', 'activity_logs_hub', 'messages'), where('date', '>=', sinceKey), limit(maxLimit)),
    (snap) => {
      snap.docs.forEach((d) => {
        hubMap.set(d.id, { id: d.id, ...d.data() });
      });
      emitMerged();
    },
    () => {}
  );

  // 3. الاستماع اللحظي الشامل لمجموعة activity_logs القياسية مباشرة
  const unsubPrimary = onSnapshot(
    query(collection(db, 'activity_logs'), where('date', '>=', sinceKey), limit(maxLimit)),
    (snap) => {
      snap.docs.forEach((d) => {
        primaryMap.set(d.id, { id: d.id, ...d.data() });
      });
      emitMerged();
    },
    (err) => {
      console.warn('Activity logs primary snapshot notice:', err);
    }
  );

  // 4. جلب الأرشيف من السيرفر و Cloud Storage
  const fetchRemoteArchives = async () => {
    try {
      const res = await fetch(`/api/activity-log?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.logs)) {
          data.logs.forEach((item: any) => {
            if (item && item.id) remoteArchiveMap.set(item.id, item);
          });
          emitMerged();
        }
      }
    } catch (_) {}

    try {
      const fileRef = storageRef(storage, STORAGE_LOGS_PATH);
      const url = await getDownloadURL(fileRef);
      const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data === 'object') {
          Object.entries(data).forEach(([id, item]: [string, any]) => {
            if (item && (item.action || item.activity)) {
              remoteArchiveMap.set(id, { ...item, id });
            }
          });
          emitMerged();
        }
      }
    } catch (_) {}
  };

  // الأرشيف عبر السيرفر/Cloud Storage لم يعد يُجلب: كان يستغرق 8–37 ثانية ويعيد نفس السجلات
  void fetchRemoteArchives;

  // 5. استرجاع وبناء السجلات التشغيلية الفعلية لضمان وجود كافة السجلات القديمة والحالية
  let unsubMorningHub: (() => void) | null = null;
  let unsubCommHub: (() => void) | null = null;

  if (includeBackfill) {
    collectOperationalBackfillLogs()
      .then((opLogs) => {
        if (isDisposed) return;
        opLogs.forEach((item) => {
          if (item && item.id) operationalMap.set(item.id, item);
        });
        emitMerged();
      })
      .catch(() => {});

    // استماع لحظي للمواقف الصباحية واللجان لتغذية سجل العمليات فوراً عند أي حركة
    try {
      unsubMorningHub = onSnapshot(
        query(collection(db, 'developer_chats', 'morning_status_hub', 'messages'), limit(200)),
        (snap) => {
          snap.docs.forEach((docSnap) => {
            const d = docSnap.data();
            if (!d || (!d.departmentId && !d.departmentName)) return;
            const deptName = resolveDepartmentArabicName(d.departmentName || d.departmentId);
            const dateStr = d.date || docSnap.id.split('_').pop() || '';
            const actor = d.lastModifiedBy || d.dataEntryBy || d.submittedBy || 'مسؤول الموقف الصباحي';
            const modCount = Number(d.modificationCount || 1);
            const isUpdated = modCount > 1 || Boolean(d.lastModifiedBy);
            const action = isUpdated ? 'تعديل الموقف الصباحي للشعبة' : 'إرسال الموقف الصباحي للشعبة';
            const total = Array.isArray(d.records) ? d.records.length : d.totalStaff || 0;
            const present =
              d.presentCount ??
              (Array.isArray(d.records) ? d.records.filter((r: any) => r.status === 'حضور').length : 0);
            const leaves =
              d.leaveCount ??
              (Array.isArray(d.records) ? d.records.filter((r: any) => r.status === 'إجازة').length : 0);
            const details = `الموقف الصباحي لشعبة (${deptName}) لتاريخ (${dateStr}) - إجمالي الكادر: ${total} (حضور: ${present}، إجازات: ${leaves}) - المعتمد: ${d.submittedBy || actor}`;
            const createdAt =
              d.lastModifiedAt ||
              d.updatedAt ||
              d.submittedAt ||
              (dateStr ? `${dateStr}T08:30:00.000Z` : new Date().toISOString());

            operationalMap.set(`op_ms_${docSnap.id}`, {
              id: `op_ms_${docSnap.id}`,
              userName: actor,
              department: deptName,
              action,
              details,
              category: 'موقف صباحي ودوام',
              type: 'morning_status',
              morningStatusDate: dateStr,
              departmentId: d.departmentId,
              departmentName: deptName,
              createdAt,
              date: dateStr,
              timestamp: d.timestamp || d.updatedAt || d.submittedAt,
            });
          });
          emitMerged();
        },
        () => {}
      );
    } catch (_) {}

    try {
      unsubCommHub = onSnapshot(
        query(collection(db, 'developer_chats', 'committees_hub', 'messages'), limit(200)),
        (snap) => {
          snap.docs.forEach((docSnap) => {
            const d = docSnap.data();
            if (!d || d._deleted || (!d.committeeName && !d.orderNumber && !d.subject)) return;
            const isPerm = d.committeeType === 'permanent' || d.type === 'permanent' || d.category === 'دائمية';
            const typeLabel = isPerm ? 'لجنة دائمية' : 'لجنة تحقيقية / إدارية';
            const actor = d.updatedByName || d.createdByName || d.createdBy || d.userName || 'مسؤول وحدة اللجان';
            const dept = resolveDepartmentArabicName(d.department || d.division || 'الشعبة اللوجستية');
            const title = d.committeeName || d.subject || `أمر إداري رقم ${d.orderNumber || ''}`;
            const details = `${typeLabel}: ${title}${d.orderNumber ? ` - الأمر الإداري: ${d.orderNumber}` : ''}${d.orderDate ? ` بتاريخ ${d.orderDate}` : ''}`;
            const createdAt = d.updatedAt || d.createdAt || d.orderDate || new Date().toISOString();

            operationalMap.set(`op_comm_${docSnap.id}`, {
              id: `op_comm_${docSnap.id}`,
              userName: actor,
              department: dept,
              action: d.updatedAt && d.updatedAt !== d.createdAt ? `تحديث بيانات ${typeLabel}` : `إضافة ${typeLabel}`,
              details,
              category: 'لجان وأوامر',
              createdAt,
              timestamp: d.timestamp || d.updatedAt || d.createdAt,
            });
          });
          emitMerged();
        },
        () => {}
      );
    } catch (_) {}
  }

  return () => {
    isDisposed = true;
    if (typeof window !== 'undefined') {
      window.removeEventListener('opdc_activity_log_added', handleLocalEvent);
    }
    unsubHub();
    unsubPrimary();
    if (unsubMorningHub) unsubMorningHub();
    if (unsubCommHub) unsubCommHub();
  };
}

/**
 * تنسيق موحّد وواضح لوقت وتاريخ أي سجل (يعمل على كل المتصفحات، وبأرقام واضحة):
 *  time: 10:42:05 م   date: الخميس 12/11/2026   relative: منذ 5 دقائق
 */
export function formatLogStamp(log: any): { time: string; date: string; relative: string; full: string } {
  const ms = Number(log?._timeMs) || getActivityLogTimeMs(log) || 0;
  if (!ms) return { time: '—', date: '—', relative: '', full: '—' };
  const d = new Date(ms);
  let time = '';
  let date = '';
  try {
    time = d.toLocaleTimeString('ar-IQ-u-nu-latn', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true });
    date = d.toLocaleDateString('ar-IQ-u-nu-latn', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch {
    const p = (n: number) => String(n).padStart(2, '0');
    time = `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
    date = `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
  }
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60000);
  const relative = mins < 1 ? 'الآن' : mins < 60 ? `منذ ${mins} دقيقة` : mins < 1440 ? `منذ ${Math.floor(mins / 60)} ساعة` : `منذ ${Math.floor(mins / 1440)} يوم`;
  return { time, date, relative, full: `${date} — ${time}` };
}
