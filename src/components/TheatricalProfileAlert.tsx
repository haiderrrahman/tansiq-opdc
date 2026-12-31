"use client";

import React, { useEffect, useState, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, limit, where, getDocs, doc, getDoc, setDoc } from 'firebase/firestore';
import { useAuth } from '@/modules/auth/AuthContext';
import { isExternalEntityUser } from '@/lib/departments';
import { isStaffContract } from '@/lib/qualityRoster';
import {
  BUILTIN_OFFICIAL_FORMS,
  OFFICIAL_HIGHER_DEGREES_FORM_ID,
  isHigherDegreeMasterOrAbove,
  prefillDynamicFormValues,
  getMissingDynamicFormFields,
  type SmartFormField,
} from '@/lib/officialHrForms';
import { soundEffects } from '@/lib/soundEffects';
import { 
  Sparkles, X, ArrowLeft, Eye, Clock, Building, User, FileText, 
  CheckCircle2, Award, GraduationCap, TrendingUp, Plane, Calendar, 
  Briefcase, Users, BookOpen, ClipboardList, ShieldCheck, ExternalLink, Lightbulb
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
  hasTheatricalShownOnce,
  markTheatricalShownOnce,
  markNotifAsRead,
  isNotifRead,
  isUserNotificationEnabled,
  NOTIF_STATE_EVENT, logTheatricalToBell } from '@/lib/notificationReadState';

interface ProfileAlertItem {
  id: string;
  sourceCollection: 'employee_records' | 'central_employee_records' | 'department_staff_committees' | 'daily_profile_missing';
  type: string;
  title: string;
  details?: string;
  addedBy?: string;
  timestamp?: any;
  createdAt?: any;
  targetEmployees?: string[];
  employeeId?: string;
  employeeName?: string;
  hasPendingHigherDegrees?: boolean;
}

const CATEGORY_MAP: Record<string, { label: string; icon: any; color: string; badge: string }> = {
  'instructions_circulars': {
    label: 'التعليمات والتعاميم المركزية',
    icon: BookOpen,
    color: 'from-blue-600/20 to-indigo-600/20 border-blue-500/40 text-blue-400',
    badge: 'bg-blue-500/20 text-blue-300 border-blue-500/40'
  },
  'forms': {
    label: 'استمارة معلومات رسمية ومستمسكات',
    icon: ClipboardList,
    color: 'from-emerald-600/20 to-teal-600/20 border-emerald-500/40 text-emerald-400',
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
  },
  'committees': {
    label: 'أمر تكليف بعضوية أو رئاسة لجنة',
    icon: Users,
    color: 'from-amber-600/20 to-yellow-600/20 border-amber-500/40 text-amber-400',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40'
  },
  'courses': {
    label: 'دورة تدريبية وترشيح تطويري',
    icon: GraduationCap,
    color: 'from-indigo-600/20 to-purple-600/20 border-indigo-500/40 text-indigo-400',
    badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
  },
  'bonuses_title': {
    label: 'علاوة وترقية / تغيير عنوان وظيفي',
    icon: TrendingUp,
    color: 'from-pink-600/20 to-rose-600/20 border-pink-500/40 text-pink-400',
    badge: 'bg-pink-500/20 text-pink-300 border-pink-500/40'
  },
  'missions': {
    label: 'أمر إيفاد رسمي ومهمة خارجية',
    icon: Plane,
    color: 'from-cyan-600/20 to-blue-600/20 border-cyan-500/40 text-cyan-400',
    badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
  },
  'leaves': {
    label: 'إشعار إجازة اعتيادية / رسمية',
    icon: Calendar,
    color: 'from-rose-600/20 to-pink-600/20 border-rose-500/40 text-rose-400',
    badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40'
  },
  'time_offs': {
    label: 'إشعار زمنية ومغادرة مؤقتة',
    icon: Clock,
    color: 'from-lime-600/20 to-emerald-600/20 border-lime-500/40 text-lime-400',
    badge: 'bg-lime-500/20 text-lime-300 border-lime-500/40'
  },
  'attendance': {
    label: 'موقف الحضور والبصمة اليومية',
    icon: CheckCircle2,
    color: 'from-emerald-600/20 to-teal-600/20 border-emerald-500/40 text-emerald-400',
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
  },
  'overtime': {
    label: 'ساعات عمل إضافية ومكافآت',
    icon: Clock,
    color: 'from-orange-600/20 to-amber-600/20 border-orange-500/40 text-orange-400',
    badge: 'bg-orange-500/20 text-orange-300 border-orange-500/40'
  },
  'work_duties': {
    label: 'تكليف بواجب عمل ومسؤولية ميدانية',
    icon: Briefcase,
    color: 'from-blue-600/20 to-cyan-600/20 border-blue-500/40 text-blue-400',
    badge: 'bg-blue-500/20 text-blue-300 border-blue-500/40'
  },
  'absences': {
    label: 'إشعار إداري / متابعة دوام',
    icon: FileText,
    color: 'from-red-600/20 to-rose-600/20 border-red-500/40 text-red-400',
    badge: 'bg-red-500/20 text-red-300 border-red-500/40'
  },
  'sick_leaves': {
    label: 'إجازة مرضية وتقرير طبي معتمد',
    icon: FileText,
    color: 'from-pink-600/20 to-rose-600/20 border-pink-500/40 text-pink-400',
    badge: 'bg-pink-500/20 text-pink-300 border-pink-500/40'
  },
  'suggestions': {
    label: 'متابعة مقترح وتوجيه الإدارة العليا',
    icon: Lightbulb,
    color: 'from-yellow-600/20 to-amber-600/20 border-yellow-500/40 text-yellow-400',
    badge: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40'
  }
};

const PROFILE_TYPE_NOTIF_KEYS: Record<string, string[]> = {
  instructions_circulars: ['instructions_circulars', 'admin_instructions', 'director_instructions', 'logistics_instructions_circulars', 'southern_instructions_circulars', 'middle_euphrates_instructions_circulars', 'central_instructions_circulars', 'western_instructions_circulars', 'tankers_instructions_circulars', 'private_transport_instructions_circulars', 'performance_instructions_circulars'],
  forms: ['forms', 'admin_forms', 'director_forms', 'logistics_forms', 'southern_forms', 'middle_euphrates_forms', 'central_forms', 'western_forms', 'tankers_forms', 'private_transport_forms', 'performance_forms'],
  committees: ['committees', 'committees_alert', 'u_investigative_committees', 'performance_committees'],
  courses: ['performance_courses', 'courses', 'performance_spss'],
  bonuses_title: ['performance_bonuses', 'bonuses_title', 'performance_spss'],
  missions: ['fp_missions', 'u_fingerprint', 'missions', 'admin_and_it'],
  leaves: ['fp_leaves', 'u_fingerprint', 'leaves', 'morning_status'],
  time_offs: ['fp_time_offs', 'u_fingerprint', 'time_offs'],
  attendance: ['fp_attendance', 'u_fingerprint', 'attendance', 'morning_status'],
  overtime: ['fp_overtime', 'u_fingerprint', 'overtime'],
  work_duties: ['fp_work_duties', 'u_fingerprint', 'work_duties'],
  absences: ['fp_absences', 'u_fingerprint', 'absences', 'morning_status'],
  sick_leaves: ['fp_sick_leaves', 'u_fingerprint', 'sick_leaves', 'morning_status'],
  suggestions: ['suggestions', 'performance_spss'],
};

export default function TheatricalProfileAlert() {
  const { user, profile } = useAuth() as any;
  const router = useRouter();
  const [activeAlert, setActiveAlert] = useState<ProfileAlertItem | null>(null);
  const [optingOutHigherDeg, setOptingOutHigherDeg] = useState(false);
  const effectiveUser = profile || user || {};

  const currentUid = user?.uid || '';
  const currentName = (profile?.name || user?.displayName || user?.name || '').trim();
  const currentEmail = (user?.email || '').toLowerCase().trim();

  // إغلاق الإشعار المسرحي فوراً إذا تمت قراءته من زر الإشعارات
  useEffect(() => {
    const handleStateSync = () => {
      if (activeAlert?.id && isNotifRead(activeAlert.id)) {
        setActiveAlert(null);
      }
    };
    window.addEventListener(NOTIF_STATE_EVENT, handleStateSync);
    return () => window.removeEventListener(NOTIF_STATE_EVENT, handleStateSync);
  }, [activeAlert?.id]);

  const isTypeNotificationAllowed = React.useCallback((typeKey: string) => {
    const keys = PROFILE_TYPE_NOTIF_KEYS[typeKey] || [typeKey];
    return isUserNotificationEnabled(effectiveUser, keys);
  }, [effectiveUser]);

  const isExternalAcc = React.useMemo(() => {
    const u: any = effectiveUser;
    return Boolean(
      u?.accountType === 'external' ||
      u?.isExternalEntity === true ||
      u?.externalEntity ||
      u?.assignedBranch ||
      isExternalEntityUser(u)
    );
  }, [effectiveUser]);

  const triggerAlert = React.useCallback((item: ProfileAlertItem) => {
    if (isExternalAcc) return;
    if (isNotifRead(item.id)) return;
    const isFormItem = item.type === 'forms';
    // أي استمارة تصل للملف الشخصي لأي موظف داخلي تُطلق إشعاراً في الجرس + إشعاراً مسرحياً فورياً دون اشتراط صلاحية إدارة الاستمارات
    if (!isFormItem && !isTypeNotificationAllowed(item.type)) return;

    logTheatricalToBell({
      id: String(item.id),
      title: String(item.title || 'استمارة جديدة في ملفك الشخصي'),
      body: String(item.details || 'يرجى الدخول إلى ملفك الشخصي وملء المعلومات المطلوبة في الاستمارة.'),
      type: 'profile_theatrical',
      targetUrl: `/employee-profile?tab=${encodeURIComponent(item.type || 'home')}`,
    });

    if (isFormItem) {
      setActiveAlert(item);
      try {
        soundEffects.playTheatricalChime();
      } catch {
        /* ignore */
      }
    }
  }, [isExternalAcc, isTypeNotificationAllowed]);

  const handleDismiss = () => {
    if (!activeAlert) return;
    markNotifAsRead(activeAlert.id);
    setActiveAlert(null);
  };

  const handleGoToProfile = () => {
    if (!activeAlert) return;
    const targetTab = activeAlert.type || 'home';
    handleDismiss();
    router.push(`/employee-profile?tab=${targetTab}`);
  };

  const handleHigherDegreesNoFromAlert = async () => {
    if (!currentUid || optingOutHigherDeg) return;
    setOptingOutHigherDeg(true);
    try {
      const subDocId = `${OFFICIAL_HIGHER_DEGREES_FORM_ID}_${currentUid}`;
      const nowIso = new Date().toISOString();
      const payload = {
        recordId: OFFICIAL_HIGHER_DEGREES_FORM_ID,
        formTitle: 'استمارة بيانات حملة الشهادات العليا (ماجستير فما فوق)',
        employeeId: currentUid,
        employeeOfficialId: String(effectiveUser?.officialId || effectiveUser?.id || ''),
        employeeName: currentName || String(effectiveUser?.name || ''),
        employeeDepartment: String(effectiveUser?.department || ''),
        employeeUsername: String(effectiveUser?.username || ''),
        notApplicable: true,
        notApplicableReason: 'لا يوجد شهادة عليا (ماجستير فما فوق)',
        status: 'not_applicable',
        submittedAt: nowIso,
        updatedAt: nowIso,
      };
      await Promise.allSettled([
        setDoc(doc(db, 'employee_form_submissions', subDocId), payload, { merge: true }),
        setDoc(doc(db, 'developer_chats', 'employee_form_submissions_hub', 'messages', subDocId), payload, { merge: true }),
      ]);
      if (activeAlert?.id) markNotifAsRead(activeAlert.id);
      setActiveAlert(null);
    } catch (err) {
      console.warn('Higher degrees opt-out from theatrical alert failed:', err);
    } finally {
      setOptingOutHigherDeg(false);
    }
  };

  // 1. Listen to individual employee records targeting this user
  useEffect(() => {
    if (!user || !currentUid) return;

    const q = query(
      collection(db, 'employee_records'),
      orderBy('timestamp', 'desc'),
      limit(25)
    );

    const unsub = onSnapshot(q, (snapshot) => {
      for (const doc of snapshot.docs) {
        const data = doc.data() as any;
        const matchesUser = 
          data.employeeId === currentUid ||
          (data.employeeName && currentName && data.employeeName.trim() === currentName) ||
          (data.userEmail && currentEmail && data.userEmail.toLowerCase() === currentEmail);

        if (!matchesUser) continue;

        // Skip records added by the employee themselves (e.g. self-submitted requests)
        const isSelfCreated = 
          (data.addedBy && currentName && data.addedBy.trim() === currentName) ||
          (data.addedBy && currentEmail && data.addedBy.toLowerCase() === currentEmail);

        if (isSelfCreated) continue;

        if (isNotifRead(doc.id)) continue;

        triggerAlert({
          id: doc.id,
          sourceCollection: 'employee_records',
          type: data.type || 'home',
          title: data.title || 'تحديث جديد في سجلك الإداري',
          details: data.details || '',
          addedBy: data.addedBy || 'إدارة القسم',
          timestamp: data.timestamp || data.createdAt
        });
        return; // Show highest priority alert
      }
    }, (err) => console.warn('Employee records alert watcher:', err));

    return () => unsub();
  }, [user, currentUid, currentName, currentEmail, triggerAlert]);

  // 2. Listen to central employee records (announcements, circulars, courses, bonuses)
  useEffect(() => {
    if (!user || !currentUid) return;

    const q = query(
      collection(db, 'central_employee_records'),
      orderBy('timestamp', 'desc'),
      limit(25)
    );

    const unsub = onSnapshot(q, (snapshot) => {
      for (const doc of snapshot.docs) {
        const data = doc.data() as any;
        const targetList = Array.isArray(data.targetEmployees) ? data.targetEmployees : [];
        const isForAll = targetList.length === 0 || data.type === 'courses' || data.type === 'instructions_circulars';
        const isTargeted = targetList.includes(currentUid) || (currentName && targetList.includes(currentName));

        if (!isForAll && !isTargeted) continue;

        // Skip self created
        const isSelfCreated = 
          (data.addedBy && currentName && data.addedBy.trim() === currentName) ||
          (data.addedBy && currentEmail && data.addedBy.toLowerCase() === currentEmail);

        if (isSelfCreated) continue;

        if (isNotifRead(doc.id)) continue;

        triggerAlert({
          id: doc.id,
          sourceCollection: 'central_employee_records',
          type: data.type || 'instructions_circulars',
          title: data.title || 'إشعار مركزي جديد لملفك الشخصي',
          details: data.details || '',
          addedBy: data.addedBy || 'إدارة القسم / وحدة تقييم الأداء',
          timestamp: data.timestamp
        });
        return;
      }
    }, (err) => console.warn('Central employee records alert watcher:', err));

    return () => unsub();
  }, [user, currentUid, currentName, currentEmail, triggerAlert]);

  // 3. Listen to department staff committees assignments
  useEffect(() => {
    if (!user || !currentUid) return;

    const q = query(
      collection(db, 'department_staff_committees'),
      orderBy('createdAt', 'desc'),
      limit(15)
    );

    const unsub = onSnapshot(q, (snapshot) => {
      for (const doc of snapshot.docs) {
        const data = doc.data() as any;
        const matchesUser = 
          data.employeeId === currentUid ||
          (typeof data.employeeName === 'string' && data.employeeName.trim() && currentName && (
            data.employeeName.trim() === currentName ||
            data.employeeName.includes(currentName) ||
            currentName.includes(data.employeeName.trim())
          ));

        if (!matchesUser) continue;
        if (isNotifRead(doc.id)) continue;

        triggerAlert({
          id: doc.id,
          sourceCollection: 'department_staff_committees',
          type: 'committees',
          title: data.name || data.subject || 'أمر تشكيل / تكليف بلجنة رسمية',
          details: `تم تكليفك بصفتك: (${data.role || 'عضو اللجنة'}) - رقم الأمر: ${data.adminOrderNumber || data.adminOrderNumberAndDate || '-'}`,
          addedBy: data.addedBy || 'إدارة القسم / المتابعة اللوجستية',
          timestamp: data.createdAt
        });
        return;
      }
    }, (err) => console.warn('Staff committees alert watcher:', err));

    return () => unsub();
  }, [user, currentUid, currentName, triggerAlert]);

  // 4. إشعار يومي متكرر يطالب الموظف بإكمال بياناته الناقصة في الاستمارات (بعد التعبئة التلقائية من جدول الملاك) حتى تكتمل 100%
  useEffect(() => {
    if (!user || !currentUid) return;
    if (isExternalEntityUser(effectiveUser)) return;

    const todayIso = new Date().toISOString().slice(0, 10);
    const dailyId = `daily_profile_missing_${currentUid}_${todayIso}`;
    if (isNotifRead(dailyId)) return;

    let cancelled = false;
    (async () => {
      try {
        const [sheetRes, subsSnap, centralFormsSnap, empFormsSnap] = await Promise.all([
          fetch('/api/staff/my-sheet').then((r) => (r.ok ? r.json() : null)).catch(() => null),
          getDocs(query(collection(db, 'employee_form_submissions'), where('employeeId', '==', currentUid))).catch(() => null),
          getDocs(query(collection(db, 'central_employee_records'), where('type', '==', 'forms'), limit(20))).catch(() => null),
          getDocs(query(collection(db, 'employee_records'), where('employeeId', '==', currentUid), where('type', '==', 'forms'), limit(20))).catch(() => null),
        ]);
        if (cancelled) return;

        let staffRow = sheetRes?.staffRow || null;
        let sensitive: Record<string, any> = { ...(sheetRes?.sensitive || {}) };

        // احتياط مباشر من Firestore إذا لم يرجع الخادم صف الملاك أو الحقول الحساسة
        const normN = (v: any) => String(v ?? '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ًٌٍَُِّْـ]/g, '').replace(/\s+/g, ' ').trim();
        const normCurName = normN(currentName);
        if (!staffRow) {
          try {
            const dirSnap = await getDocs(collection(db, 'performance_staff_directory'));
            const wantedIds = new Set([currentUid, effectiveUser?.officialId, effectiveUser?.username].map((x) => String(x || '').trim()).filter(Boolean));
            const hit = dirSnap.docs.find((d) => {
              const r: any = d.data();
              if (!r || r.isDeleted === true) return false;
              const ids = [d.id, r.id, r.firestoreDocId, r.uid, r.userUid, r.officialId].map((x) => String(x || '').trim()).filter(Boolean);
              if (ids.some((id) => wantedIds.has(id))) return true;
              const rn = normN(r.name || r.fullName || '');
              return Boolean(normCurName && rn && (rn === normCurName || rn.startsWith(normCurName) || normCurName.startsWith(rn)));
            });
            if (hit) staffRow = { id: hit.id, firestoreDocId: hit.id, ...hit.data() };
          } catch {}
        }
        if (Object.keys(sensitive).length === 0) {
          const sensCands = Array.from(new Set([staffRow?.id, staffRow?.firestoreDocId, staffRow?.officialId, effectiveUser?.officialId, currentUid].map((x) => String(x || '').trim()).filter(Boolean)));
          for (const sid of sensCands) {
            try {
              const sSnap = await getDoc(doc(db, 'staff_sensitive', sid));
              if (sSnap.exists() && sSnap.data()?.values) {
                sensitive = { ...sensitive, ...(sSnap.data()!.values || {}) };
                break;
              }
            } catch {}
          }
          if (Object.keys(sensitive).length === 0 && (staffRow?.name || currentName)) {
            try {
              const qSens = await getDocs(query(collection(db, 'staff_sensitive'), where('name', '==', String(staffRow?.name || currentName).trim()), limit(2)));
              qSens.docs.forEach((d) => {
                if (d.data()?.values) sensitive = { ...sensitive, ...(d.data().values || {}) };
              });
            } catch {}
          }
        }
        const mergedEmp = {
          ...(effectiveUser || {}),
          ...(staffRow || {}),
          sensitive,
        };
        const isContractEmp = isStaffContract(mergedEmp);

        const subsMap: Record<string, any> = {};
        subsSnap?.docs.forEach((d) => {
          const data = d.data();
          subsMap[data.recordId || d.id] = data;
        });

        const formsToCheck: any[] = [...BUILTIN_OFFICIAL_FORMS];
        centralFormsSnap?.docs.forEach((d) => {
          const item: any = { id: d.id, ...d.data() };
          const targets = Array.isArray(item.targetEmployees) ? item.targetEmployees : [];
          if (targets.length === 0 || targets.includes(currentUid) || (currentName && targets.includes(currentName))) {
            if (!formsToCheck.some((f) => f.id === item.id)) formsToCheck.push(item);
          }
        });
        empFormsSnap?.docs.forEach((d) => {
          const item: any = { id: d.id, ...d.data() };
          if (!formsToCheck.some((f) => f.id === item.id)) formsToCheck.push(item);
        });

        const missingSummaries: string[] = [];
        let totalMissingFields = 0;
        let hasPendingHigherDegrees = false;

        const isHigherDegEmp = isHigherDegreeMasterOrAbove(mergedEmp);
        for (const formRec of formsToCheck) {
          if ((formRec.permanentOnly || formRec.targetScope === 'permanent') && isContractEmp) continue;
          if ((formRec.higherDegreesOnly || formRec.targetScope === 'higher_degrees') && !isHigherDegEmp) continue;
          const fields = Array.isArray(formRec.customFields) ? (formRec.customFields as SmartFormField[]) : [];
          if (fields.length === 0) continue;
          const sub = subsMap[formRec.id];
          if (
            sub?.notApplicable === true ||
            sub?.status === 'not_applicable' ||
            sub?.status === 'submitted' ||
            sub?.status === 'completed' ||
            Boolean(sub?.submittedAt)
          ) continue;
          const prefilled = prefillDynamicFormValues(fields, mergedEmp, sub?.dynamicValues);
          const missing = getMissingDynamicFormFields(fields, prefilled);
          if (missing.length > 0) {
            if (formRec.id === OFFICIAL_HIGHER_DEGREES_FORM_ID) {
              hasPendingHigherDegrees = true;
            }
            totalMissingFields += missing.length;
            const sample = missing.slice(0, 5).map((m) => m.label).join('، ');
            missingSummaries.push(
              `• ${formRec.title}: متبقي (${missing.length}) حقل ناقص (${sample}${missing.length > 5 ? ' ...' : ''})`
            );
          }
        }

        if (totalMissingFields > 0 && !isExternalAcc && !isNotifRead(dailyId) && !cancelled) {
          const title = hasPendingHigherDegrees
            ? 'هل لديك شهادة عليا (ماجستير فما فوق)؟ + استمارات ملفك الشخصي'
            : `استمارات مطلوبة في ملفك الشخصي (${totalMissingFields} معلومة غير مكتملة)`;
          const details =
            `لديك استمارة/استمارات في ملفك الشخصي تحتاج إلى ملء أو استكمال المعلومات:\n` +
            missingSummaries.join('\n');

          logTheatricalToBell({
            id: dailyId,
            title,
            body: details,
            type: 'profile_theatrical',
            targetUrl: '/employee-profile?tab=forms',
          });
          setActiveAlert({
            id: dailyId,
            sourceCollection: 'daily_profile_missing',
            type: 'forms',
            title,
            details,
            addedBy: 'شعبة الإدارة / وحدة الجودة (تذكير بالاستمارات)',
            timestamp: new Date(),
            hasPendingHigherDegrees,
          });
          try {
            soundEffects.playTheatricalChime();
          } catch {
            /* ignore */
          }
        }
      } catch {}
    })();

    return () => { cancelled = true; };
  }, [user, currentUid, currentName, effectiveUser]);

  if (!activeAlert) return null;

  const categoryMeta = CATEGORY_MAP[activeAlert.type] || {
    label: 'تحديث جديد بالملف الوظيفي والشخصي',
    icon: Award,
    color: 'from-amber-600/20 to-orange-600/20 border-amber-500/40 text-amber-400',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40'
  };

  const IconComp = categoryMeta.icon;

  const dateStr = activeAlert.timestamp?.seconds 
    ? new Date(activeAlert.timestamp.seconds * 1000).toLocaleString('ar-IQ', { dateStyle: 'full', timeStyle: 'short' })
    : new Date().toLocaleString('ar-IQ', { dateStyle: 'full', timeStyle: 'short' });

  return (
    <div 
      className="fixed inset-0 z-[99999] flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6 bg-slate-950/85 backdrop-blur-xl animate-in fade-in duration-300 overflow-y-auto"
      dir="rtl"
    >
      <div className="relative w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto bg-gradient-to-b from-slate-900 via-slate-900/95 to-slate-950 border-t-2 sm:border-2 border-amber-500/50 rounded-t-3xl sm:rounded-[2.2rem] p-4 sm:p-7 shadow-[0_0_80px_rgba(245,158,11,0.25)] space-y-4 sm:space-y-5">
        
        {/* Animated Background Highlights */}
        <div className="absolute -top-32 -right-32 w-72 h-72 bg-amber-500/15 rounded-full blur-3xl pointer-events-none animate-pulse" />
        <div className="absolute -bottom-32 -left-32 w-72 h-72 bg-indigo-500/15 rounded-full blur-3xl pointer-events-none" />

        {/* Top Header with Close */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4 relative z-10">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-11 h-11 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center border shadow-xl shrink-0 bg-gradient-to-br ${categoryMeta.color}`}>
              <IconComp className="w-5 h-5 sm:w-7 sm:h-7" />
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] px-2.5 py-0.5 rounded-full font-black border bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-300 border-amber-500/40">
                <Sparkles className="w-3 h-3 text-amber-400" />
                إشعار مهم • الملف الوظيفي والشخصي
              </span>
              <h3 className="text-base sm:text-xl font-black text-white mt-1 leading-snug">
                {categoryMeta.label}
              </h3>
            </div>
          </div>

          <button 
            type="button"
            onClick={handleDismiss}
            className="p-2 rounded-2xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition-all active:scale-95 border border-slate-700/60 shrink-0 cursor-pointer"
            title="إغلاق التنبيه"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* سؤال تفاعلي مباشر لحملة الشهادات العليا داخل الإشعار المسرحي */}
        {activeAlert.hasPendingHigherDegrees && (
          <div className="relative z-10 rounded-2xl bg-gradient-to-l from-purple-600/20 via-indigo-600/15 to-emerald-600/15 border border-purple-400/45 p-4 sm:p-5 space-y-3.5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-500/25 border border-purple-400/40 text-purple-200 flex items-center justify-center shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h4 className="text-sm sm:text-base font-black text-white leading-snug">
                  هل لديك شهادة عليا (ماجستير فما فوق)؟
                </h4>
                <p className="text-xs text-slate-300 font-medium leading-relaxed">
                  إذا كان لديك شهادة ماجستير أو دكتوراه اضغط <strong className="text-emerald-300">«نعم»</strong> لإكمال معلوماتك، وإذا لم يكن لديك اضغط <strong className="text-rose-300">«لا»</strong> لتُلغى الاستمارة عنك فوراً.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={optingOutHigherDeg}
                onClick={handleGoToProfile}
                className="w-full px-4 py-3 rounded-xl bg-gradient-to-l from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>نعم، لدي شهادة عليا (إكمال المعلومات)</span>
              </button>
              <button
                type="button"
                disabled={optingOutHigherDeg}
                onClick={handleHigherDegreesNoFromAlert}
                className="w-full px-4 py-3 rounded-xl bg-rose-600/25 hover:bg-rose-600/40 text-rose-100 border border-rose-400/50 font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4 shrink-0" />
                <span>{optingOutHigherDeg ? 'جاري إلغاء الاستمارة...' : 'لا، لا توجد لدي (إلغاء الاستمارة)'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Card Body Details */}
        <div className="bg-slate-800/50 rounded-2xl p-4 sm:p-5 border border-slate-700/70 space-y-3 relative z-10">
          
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className={`px-2.5 py-1 rounded-xl font-black border text-[11px] flex items-center gap-1.5 ${categoryMeta.badge}`}>
              <ShieldCheck className="w-3.5 h-3.5" />
              تم التوثيق في ملفك الشخصي
            </span>
            <div className="flex items-center gap-1.5 text-slate-400 font-mono text-[11px]">
              <Clock className="w-3.5 h-3.5 text-amber-400" />
              <span>{dateStr}</span>
            </div>
          </div>

          <div>
            <h4 className="text-sm sm:text-base font-black text-white leading-relaxed">
              {activeAlert.title}
            </h4>
            {activeAlert.details && (
              <p className="text-xs sm:text-sm text-slate-300 mt-2 font-bold leading-relaxed whitespace-pre-wrap bg-slate-900/60 p-3 rounded-xl border border-slate-800 max-h-40 overflow-y-auto">
                {activeAlert.details}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-700/60 text-xs text-slate-400 font-bold">
            <div className="flex items-center gap-1.5">
              <Building className="w-3.5 h-3.5 text-indigo-400" />
              <span>الجهة: <strong className="text-white">{activeAlert.addedBy || 'إدارة القسم'}</strong></span>
            </div>
            <div className="flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-emerald-400" />
              <span>الموظف: <strong className="text-white">{currentName || 'الموظف'}</strong></span>
            </div>
          </div>

        </div>

        {/* Action Buttons */}
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-1 relative z-10">
          <button
            type="button"
            onClick={handleDismiss}
            className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all active:scale-95 border border-slate-700 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>تم الاطلاع / لاحقاً</span>
          </button>

          <button
            type="button"
            onClick={handleGoToProfile}
            className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-black text-xs sm:text-sm shadow-xl shadow-amber-500/25 flex items-center justify-center gap-2 transition-all active:scale-95 group cursor-pointer"
          >
            <span>فتح الاستمارات في ملفي الشخصي</span>
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          </button>
        </div>

      </div>
    </div>
  );
}
