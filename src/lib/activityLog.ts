import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '@/lib/firebase';
import { STAFF_DATA } from '@/lib/staffData';

type ActivityUser = {
  uid?: string;
  id?: string;
  userId?: string;
  name?: string;
  username?: string;
  email?: string | null;
  displayName?: string | null;
  role?: string;
  department?: string;
  unit?: string;
  jobTitle?: string;
  position?: string;
  accountType?: string;
  isExternalEntity?: boolean;
};

/**
 * تحديد التصنيف التلقائي للعملية في حال عدم تحديده صراحة
 */
function inferActivityCategory(action: string, details: string = '', extra: Record<string, any> = {}): string {
  if (extra.category) return String(extra.category);
  const combined = `${action} ${details} ${extra.type || ''}`.toLowerCase();

  if (combined.includes('دخول') || combined.includes('خروج') || combined.includes('login') || combined.includes('logout') || combined.includes('جلسة')) {
    return 'أمان وتسجيل دخول';
  }
  if (combined.includes('إجازة') || combined.includes('اجازة') || combined.includes('مرضية') || combined.includes('زمنية') || combined.includes('واجب عمل') || combined.includes('طلب إجازة')) {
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
  if (combined.includes('بريد') || combined.includes('وارد') || combined.includes('صادر') || combined.includes('إحالة') || combined.includes('كتاب')) {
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
  if (combined.includes('تعديل') || combined.includes('حذف') || combined.includes('إضافة') || combined.includes('تحديث') || combined.includes('استيراد') || combined.includes('تصدير')) {
    return 'إدخال وتعديل بيانات';
  }

  return 'عمليات عامة';
}

/**
 * تسجيل حركة أو عملية في سجل العمليات العام activity_logs
 * يسجل هوية الموظف الصريحة، الشعبة، الإجراء، التفاصيل، والتاريخ بدقة
 */
export async function logActivity(
  user: ActivityUser | null | undefined, 
  action: string, 
  details?: string, 
  extra: Record<string, any> = {}
) {
  try {
    // 1. استرجاع بيانات المستخدم بشكل شامل حتى لو كانت القيمة الممررة جزئية أو غير مكتملة
    let resolvedUser: any = user || {};
    if ((!resolvedUser.uid && !resolvedUser.id && !resolvedUser.name && !resolvedUser.email) && typeof window !== 'undefined') {
      try {
        const last = localStorage.getItem('opdc_last_user');
        if (last) resolvedUser = JSON.parse(last);
      } catch (_) {}
    }

    if (!resolvedUser.uid && auth.currentUser) {
      resolvedUser = {
        ...resolvedUser,
        uid: auth.currentUser.uid,
        email: resolvedUser.email || auth.currentUser.email,
        name: resolvedUser.name || auth.currentUser.displayName || ''
      };
    }

    const uid = resolvedUser.uid || resolvedUser.id || resolvedUser.userId || auth.currentUser?.uid || '';
    const email = resolvedUser.email || auth.currentUser?.email || '';
    const username = resolvedUser.username || (resolvedUser.id && !resolvedUser.id.includes('-') ? resolvedUser.id : '') || (email ? email.split('@')[0] : '') || '';
    
    let userName = extra.employeeName || extra.userName || resolvedUser.name || resolvedUser.displayName || (typeof window !== 'undefined' ? localStorage.getItem('opdc_cached_name') : '') || username || email || 'مستخدم النظام';
    userName = String(userName).trim();

    // استخراج الشعبة، الدور، والعنوان الوظيفي بدقة
    let dept = extra.department || resolvedUser.department || resolvedUser.workplace || '';
    let role = extra.role || resolvedUser.role || '';
    let jobTitle = extra.jobTitle || resolvedUser.jobTitle || resolvedUser.position || '';

    // إكمال النواقص من جدول الملاك الرسمي STAFF_DATA
    if ((!dept || dept === 'عام' || !jobTitle) && userName) {
      let roster = STAFF_DATA;
      try {
        if (typeof window !== 'undefined') {
          const cached = localStorage.getItem('opdc_staff_cache_v4') || localStorage.getItem('opdc_quality_roster_cache');
          if (cached) {
            const parsed = JSON.parse(cached);
            if (Array.isArray(parsed) && parsed.length > 0) roster = parsed;
          }
        }
      } catch {}
      const staffMember = roster.find(s => s.name === userName || s.id === uid || (username && s.id === username));
      if (staffMember) {
        dept = dept || staffMember.department;
        role = role || staffMember.role;
        jobTitle = jobTitle || staffMember.jobTitle;
      }
    }

    const accountType = extra.accountType || resolvedUser.accountType || (extra.isExternalEntity || resolvedUser.isExternalEntity ? 'external' : 'internal');
    const category = inferActivityCategory(action, details || '', extra);
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.split('T')[0];

    const payload: Record<string, any> = {
      uid: uid || '',
      userId: uid || '',
      userName,
      name: userName,
      username: username || '',
      email: email || '',
      role: role || 'موظف',
      department: dept || 'قسم التنسيق والمتابعة المركزي',
      jobTitle: jobTitle || '',
      accountType,
      category,
      action: action.trim(),
      activity: action.trim(),
      details: details ? details.trim() : '',
      date: todayDate,
      timestamp: serverTimestamp(),
      createdAt: nowIso,
      ...extra,
    };

    // منع الحقول undefined نهائياً لضمان قبول الوثيقة في Firestore
    const cleanPayload: Record<string, any> = {};
    Object.entries(payload).forEach(([k, v]) => {
      if (v !== undefined) cleanPayload[k] = v;
    });

    // 1. الحفظ في Firestore من العميل
    try {
      await addDoc(collection(db, 'activity_logs'), cleanPayload);
    } catch (clientErr) {
      console.warn('Client activity_logs write warning:', clientErr);
    }

    // 2. الحفظ أيضاً عبر السيرفر كمسار موازٍ يضمن عدم ضياع أي سجل (خاصة عند تسجيل الخروج أو ضعف الشبكة)
    if (typeof window !== 'undefined') {
      try {
        fetch('/api/activity-log', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cleanPayload)
        }).catch(() => {});
      } catch (_) {}
    }
  } catch (error) {
    console.warn('Activity log write notice:', error);
  }
}
