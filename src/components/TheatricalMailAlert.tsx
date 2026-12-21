"use client";

import React, { useEffect, useState } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, doc, updateDoc, limit } from 'firebase/firestore';
import { useAuth } from '@/modules/auth/AuthContext';
import { soundEffects } from '@/lib/soundEffects';
import { Mail, Sparkles, X, ArrowLeft, Eye, Clock, Building, User, FileText, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { normalizeDepartmentName, isSameDepartment, getDepartmentPageRoute, isExecutiveMarginRole, getEntityNoun } from '@/lib/departments';
import { isNameMatch } from '@/lib/syncEngine';
import DocumentZoomViewer from '@/components/DocumentZoomViewer';
import {
    hasTheatricalShownOnce,
    markTheatricalShownOnce,
    markNotifAsRead,
    isNotifRead,
    isUserNotificationEnabled,
    NOTIF_STATE_EVENT, logTheatricalToBell } from '@/lib/notificationReadState';

function getDeptMailNotifKeys(deptName: string): string[] {
    const d = (deptName || '').trim();
    const keys = ['admin_incoming_mail', 'admin_archive', 'incoming_mail'];
    if (d.includes('لوجست') || d.includes('لجان')) keys.push('logistics_archive', 'archive', 'logistics_follow_up', 'logistics_incoming_mail');
    if (d.includes('الإدارة') || d.includes('الحاسبة')) keys.push('admin_archive', 'u_incoming', 'admin_and_it', 'u_archive');
    if (d.includes('المركزية') || d.includes('بغداد')) keys.push('central_archive', 'central_follow_up', 'central_incoming_mail');
    if (d.includes('الغربية') || d.includes('كركوك') || d.includes('ديالى')) keys.push('western_archive', 'western_follow_up', 'western_incoming_mail');
    if (d.includes('الفرات') || d.includes('الأوسط')) keys.push('middle_euphrates_archive', 'middle_euphrates_follow_up', 'middle_euphrates_incoming_mail');
    if (d.includes('الجنوبية') || d.includes('واسط') || d.includes('البصرة')) keys.push('southern_archive', 'southern_follow_up', 'southern_incoming_mail');
    if (d.includes('الأهلي') || d.includes('النقل')) keys.push('private_transport_archive', 'private_transport_incoming_mail', 'private_transport');
    if (d.includes('الحوضيات')) keys.push('tankers_archive', 'tankers_incoming_mail', 'tankers_follow_up', 'u_tankers_archive');
    if (d.includes('تقييم') || d.includes('الأداء')) keys.push('performance_archive', 'performance_spss');
    if (d.includes('مكتب') || d.includes('المدير')) keys.push('director_incoming_mail', 'manager_mail', 'department_followup');
    return keys;
}

export default function TheatricalMailAlert() {
    const { user, profile } = useAuth() as any;
    const router = useRouter();
    const [activeAlertMail, setActiveAlertMail] = useState<any | null>(null);
    const [showAttachmentPreview, setShowAttachmentPreview] = useState(false);
    const [reminderTick, setReminderTick] = useState(0);

    // تذكير دوري مستمر كل 10 دقائق للموظف إذا كان لديه بريد محال غير منجز بعد
    useEffect(() => {
        if (!user) return;
        const interval = window.setInterval(() => {
            setReminderTick((t) => t + 1);
        }, 10 * 60 * 1000);
        return () => window.clearInterval(interval);
    }, [user]);

    const effectiveUser = profile || user || {};
    const currentRole = profile?.role || user?.role || '';
    const currentName = profile?.name || user?.displayName || '';
    const currentUid = user?.uid;
    const currentDept = normalizeDepartmentName(profile?.department || '');

    const isDirectorOrDeputy = isExecutiveMarginRole(currentRole);
    const isBranchManager = ['branch_manager', 'deputy_branch_manager', 'مسؤول شعبة', 'مسؤول الشعبة', 'وكيل مسؤول شعبة', 'وكيل شعبة'].includes(currentRole);

    // إذا تم تحديد الإشعار كمقروء من زر الإشعارات، يُغلق التنبيه المسرحي فوراً
    useEffect(() => {
        const handleStateSync = () => {
            if (activeAlertMail?.id && isNotifRead(activeAlertMail.id)) {
                setActiveAlertMail(null);
            }
        };
        window.addEventListener(NOTIF_STATE_EVENT, handleStateSync);
        return () => window.removeEventListener(NOTIF_STATE_EVENT, handleStateSync);
    }, [activeAlertMail?.id]);

    useEffect(() => {
        if (!user) return;

        // آخر 60 كتاباً تكفي للإشعار (كان يحمّل كامل أرشيف البريد لكل موظف في كل صفحة)
        const q = query(collection(db, 'admin_mail'), orderBy('timestamp', 'desc'), limit(60));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const allMail = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

            // البحث عن بريد يستوجب إشعاراً مسرحياً للمستخدم الحالي
            for (const m of allMail as any[]) {
                // إذا ظهر سابقاً لمرة واحدة أو تمت قراءته نتخطاه (باستثناء البريد المحال للموظف غير المنجز فيستمر التأكيد عليه)
                const isPotentialEmpMail =
                    (m.targetEmployeeId && currentUid && m.targetEmployeeId === currentUid) ||
                    (m.targetEmployeeName && currentName && isNameMatch(m.targetEmployeeName, currentName)) ||
                    (Array.isArray(m.forwardedTo) && m.forwardedTo.some((f: any) =>
                        Array.isArray(f.assignments) && f.assignments.some((a: any) => a.status !== 'منجز' && (a.assignedToUid === currentUid || (a.assignedToName && currentName && isNameMatch(a.assignedToName, currentName))))
                    ));
                if (isNotifRead(m.id) && !isPotentialEmpMail) continue;

                // ── المرحلة 1: بريد وارد جديد بوحدة الوارد بانتظار تهميش مدير القسم ──
                const isAwaitingDeptMargin = 
                    m.status === 'بانتظار تهميش الإدارة العليا' || 
                    m.stage === 'awaiting_director_margin' || 
                    (m.type === 'وارد' && !m.directorMargin && !m.stage);

                if (isAwaitingDeptMargin) {
                    if (isDirectorOrDeputy && isUserNotificationEnabled(effectiveUser, ['manager_mail', 'department_followup', 'director_incoming_mail', 'dept_margin'])) {
                        triggerAlert(m, 'director');
                        continue;
                    }
                    continue;
                }

                // ── المرحلة 2: مسودة إجراء مرفوعة من مسؤول الشعبة بانتظار توقيع ومصادقة مدير القسم ──
                const isAwaitingDirectorSignature = 
                    (m.stage === 'awaiting_director_signature' || m.stage === 'awaiting_manager_signature' || m.status?.includes('بانتظار مصادقة وتوقيع مدير القسم')) && 
                    !m.managerSignature;

                if (isAwaitingDirectorSignature) {
                    if (isDirectorOrDeputy && isUserNotificationEnabled(effectiveUser, ['manager_mail', 'department_followup', 'director_outgoing_mail', 'director_incoming_mail'])) {
                        triggerAlert(m, 'director_outgoing_sign');
                        continue;
                    }
                }

                // ── المرحلة 3: مسودة إجراء مرفوعة من الموظف بانتظار تدقيق ومصادقة مسؤول شعبته ──
                const isEmployeeDraftForSupervisor = 
                    (m.stage === 'awaiting_division_head_signature' || m.stage === 'employee_draft_submitted' || m.status?.includes('مسودة إجراء مرفوعة لمسؤول الشعبة')) &&
                    !m.branchHeadSignature &&
                    isBranchManager && currentDept && 
                    isSameDepartment(m.sourceDepartment, currentDept);

                if (isEmployeeDraftForSupervisor && isUserNotificationEnabled(effectiveUser, getDeptMailNotifKeys(currentDept))) {
                    triggerAlert(m, 'branch_employee_draft');
                    continue;
                }

                // ── المرحلة 4: كتاب صادر موقع من مدير القسم بانتظار توليد رقم الصادر وتصديره في شعبة الإدارة ──
                const isReadyForAdminIssuance = 
                    (m.stage === 'ready_for_outgoing_issuance' || (m.isApprovedByManager && !m.isIssued)) &&
                    (currentDept === 'الإدارة والحاسبة' || ['admin', 'programmer', 'manager'].includes(currentRole));

                if (isReadyForAdminIssuance && isUserNotificationEnabled(effectiveUser, ['u_outgoing', 'admin_archive', 'admin_and_it', 'u_incoming'])) {
                    triggerAlert(m, 'admin_outgoing_issuance');
                    continue;
                }

                // ── المرحلة 5: موظف محال إليه كتاب في ملفه الشخصي أو وحدته (يظهر فوراً ويؤكد عليه باستمرار حتى الإنجاز) ──
                const myUnit = String(profile?.unit || user?.unit || '').trim();
                const isMyAssignment = (a: any) => {
                    if (!a || a.status === 'منجز') return false;
                    if (a.assignedToUid && currentUid && a.assignedToUid === currentUid) return true;
                    if (a.assignedToName && currentName && isNameMatch(a.assignedToName, currentName)) return true;
                    if (myUnit && (a.assignedToUid === `unit::${myUnit}` || a.assignedToName === myUnit)) return true;
                    return false;
                };
                const isAssignedToMe =
                    (m.targetEmployeeId && currentUid && m.targetEmployeeId === currentUid) ||
                    (m.targetEmployeeName && currentName && isNameMatch(m.targetEmployeeName, currentName)) ||
                    (myUnit && m.targetEmployeeId === `unit::${myUnit}`) ||
                    (Array.isArray(m.forwardedTo) && m.forwardedTo.some((f: any) =>
                        Array.isArray(f.assignments) && f.assignments.some(isMyAssignment)
                    ));

                const isEmployeeCompleted =
                    m.stage !== 'returned_for_amendment' && (
                        m.stage === 'completed' ||
                        m.employeeStatus === 'منجز' ||
                        m.employeeStatus === 'مسودة إجراء مرفوعة لمسؤول الشعبة' ||
                        m.stage === 'employee_draft_submitted' ||
                        m.stage === 'awaiting_division_head_signature'
                    );

                if (isAssignedToMe && !isEmployeeCompleted) {
                    // يظهر فوراً للموظف ويتكرر التأكيد عليه كل 10 دقائق حتى يُنجز البريد
                    const remindKey = `emp_mail_remind_${m.id}_${currentUid}`;
                    const lastShown = Number(sessionStorage.getItem(remindKey) || '0');
                    const nowMs = Date.now();
                    if (!lastShown || (nowMs - lastShown) >= 9 * 60 * 1000) {
                        try { sessionStorage.setItem(remindKey, String(nowMs)); } catch {}
                        soundEffects.playTheatricalChime();
                        setActiveAlertMail({ ...m, alertRole: 'employee' });
                        logTheatricalToBell({
                            id: `emp_assigned_${m.id}`,
                            type: 'emp_assigned',
                            title: '📬 بريد رسمي محال إلى عهدتك (بانتظار الإنجاز)',
                            body: `الكتاب رقم (${m.number || 'بلا رقم'}) بخصوص "${m.subject || 'بدون موضوع'}" بانتظار اتخاذ اللازم.`,
                            targetUrl: '/employee-profile?tab=employee_forwarded_mail',
                        });
                        return;
                    }
                    continue;
                }

                // ── المرحلة 6: كتاب محال إلى الشعبة بتهميش مدير القسم ──
                if (isBranchManager && currentDept) {
                    const isForMyDept = Array.isArray(m.forwardedTo) && m.forwardedTo.some((f: any) => {
                        const d = typeof f === 'string' ? f : f.department;
                        return isSameDepartment(d, currentDept) && !f.readAt;
                    });

                    const isForMyStaff = m.targetEmployeeDepartment && isSameDepartment(m.targetEmployeeDepartment, currentDept) && !m.supervisorSeen;

                    if ((isForMyDept || isForMyStaff) && isUserNotificationEnabled(effectiveUser, getDeptMailNotifKeys(currentDept))) {
                        triggerAlert(m, isForMyStaff ? 'supervisor_staff_mail' : 'branch');
                        continue;
                    }
                }

                // ── المرحلة الإضافية (الأرشفة): ورود نسخة تهميش المدير أو نسخة صادر نهائي لوحدة الأرشفة ──
                const isArchiveStaff = 
                    profile?.unit === 'وحدة الأرشفة' || 
                    user?.unit === 'وحدة الأرشفة' || 
                    currentName?.includes('خنساء') || 
                    ['admin', 'programmer'].includes(currentRole);

                if (isArchiveStaff && (m.hasArchiveCopy || m.hasOutgoingArchiveCopy) && isUserNotificationEnabled(effectiveUser, ['u_archive', 'admin_archive', 'archive'])) {
                    const isUnseenArchiveCopy = Array.isArray(m.forwardedTo) && m.forwardedTo.some((f: any) => 
                        f.unit === 'وحدة الأرشفة' && !f.readAt
                    );
                    if (isUnseenArchiveCopy) {
                        triggerAlert(m, 'archive_unit_copy');
                        continue;
                    }
                }
            }
        });

        return () => unsubscribe();
    }, [user, currentUid, currentName, currentRole, currentDept, isDirectorOrDeputy, isBranchManager, profile, effectiveUser, reminderTick]);

    const triggerAlert = (mailItem: any, alertType: string) => {
        // تحديد الوجهة الصحيحة الدقيقة للكتاب عند الضغط على الإشعار
        const deptRoute = getDepartmentPageRoute(currentDept) || '/';
        const branchMailTab = (deptRoute === '/departments/admin' || deptRoute === '/departments/private-transport' || deptRoute === '/departments/logistics') ? 'incoming_mail' : 'archive';
        let targetUrl = '';
        if (alertType === 'director') targetUrl = '/departments/department-followup?tab=manager_mail';
        else if (alertType === 'director_outgoing_sign') targetUrl = '/departments/department-followup?tab=outgoing_mail';
        else if (alertType === 'admin_outgoing_issuance') targetUrl = '/departments/admin?tab=outgoing_mail';
        else if (alertType === 'archive_unit_copy') targetUrl = '/departments/admin?tab=archive';
        else if (alertType === 'employee') targetUrl = '/employee-profile?tab=employee_forwarded_mail';
        else if (alertType === 'supervisor_staff_mail' || alertType === 'branch_employee_draft') targetUrl = deptRoute !== '/' ? `${deptRoute}?tab=staff_mail` : '/';
        else if (alertType === 'branch') targetUrl = deptRoute !== '/' ? `${deptRoute}?tab=${branchMailTab}` : '/';

        const fallbackBody = `كتاب رقم (${mailItem.number || 'بلا رقم'}) — ${mailItem.party || mailItem.sourceDepartment || 'بريد رسمي محال'}`;
        logTheatricalToBell({
            id: String(mailItem.id),
            title: String(mailItem.subject || mailItem.title || 'بريد وارد جديد'),
            body: String(mailItem.summary || mailItem.body || fallbackBody),
            type: alertType === 'branch_employee_draft' ? 'staff_draft_submitted' : 'mail_theatrical',
            ...(targetUrl ? { targetUrl } : {}),
        });
    };

    const persistMailReadToFirestore = async (mailItem: any) => {
        if (!mailItem?.id) return;
        const mailId = mailItem.id;
        const mailType = mailItem._alertType;
        try {
            const receipts = Array.isArray(mailItem.readReceipts) ? [...mailItem.readReceipts] : [];
            if (!receipts.some((r: any) => r.userId === currentUid)) {
                receipts.push({
                    userId: currentUid || 'unknown',
                    userName: currentName || 'موظف',
                    userRole: currentRole || '',
                    userDept: currentDept || '',
                    readAt: new Date().toISOString()
                });
            }

            let updatedForwards = Array.isArray(mailItem.forwardedTo) ? [...mailItem.forwardedTo] : [];
            if (mailType === 'branch' && currentDept) {
                updatedForwards = updatedForwards.map(f => {
                    const d = typeof f === 'string' ? f : f.department;
                    if (isSameDepartment(d, currentDept) && !f.readAt) {
                        return { ...f, readAt: new Date().toISOString(), readBy: currentName };
                    }
                    return f;
                });
            }

            await updateDoc(doc(db, 'admin_mail', mailId), {
                readReceipts: receipts,
                forwardedTo: updatedForwards,
                ...(mailType === 'supervisor_staff_mail' ? { supervisorSeen: true } : {})
            });
        } catch (e) {
            console.error("Failed to update read status:", e);
        }
    };

    const handleMarkReadOnly = async () => {
        if (!activeAlertMail) return;
        const target = activeAlertMail;
        markNotifAsRead(target.id);
        setActiveAlertMail(null);
        await persistMailReadToFirestore(target);
    };

    const handleDismiss = () => {
        handleMarkReadOnly();
    };

    const handleOpenAndMarkRead = async () => {
        if (!activeAlertMail) return;
        const target = activeAlertMail;
        const mailType = target._alertType;
        markNotifAsRead(target.id);
        setActiveAlertMail(null);
        await persistMailReadToFirestore(target);

        // التوجيه إلى الشاشة المناسبة
        if (mailType === 'employee') {
            router.push('/employee-profile?tab=employee_forwarded_mail');
        } else if (mailType === 'director') {
            router.push('/departments/department-followup?tab=manager_mail');
        } else if (mailType === 'director_outgoing_sign') {
            router.push('/departments/department-followup?tab=outgoing_mail');
        } else if (mailType === 'supervisor_staff_mail') {
            const baseRoute = getDepartmentPageRoute(currentDept);
            router.push(`${baseRoute}?tab=staff_mail`);
        } else if (mailType === 'branch' || mailType === 'branch_employee_draft') {
            const baseRoute = getDepartmentPageRoute(currentDept);
            router.push(`${baseRoute}?tab=archive`);
        } else if (mailType === 'admin_outgoing_issuance') {
            router.push('/departments/admin?tab=mail');
        } else if (mailType === 'archive_unit_copy') {
            router.push('/departments/admin?tab=archive_unit');
        }
    };

    if (!activeAlertMail) return null;

    const alertType = activeAlertMail._alertType;
    let badgeText = "إشعار بريد وارد رسمي";
    let badgeColor = "bg-cyan-500/20 text-cyan-300 border-cyan-500/40";
    let targetDesc = "";

    if (alertType === 'employee') {
        badgeText = "⚡ كتاب رسمي محال إلى عهدتك في ملفك الشخصي";
        badgeColor = "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
        targetDesc = "تم توجيه هذا الكتاب إلى عهدتك للمتابعة والإنجاز وإعداد الإجابة الرسمية.";
    } else if (alertType === 'director') {
        badgeText = "🏛️ بريد وارد رسمي بانتظار تهميش ومصادقة مدير القسم";
        badgeColor = "bg-amber-500/20 text-amber-300 border-amber-500/40";
        targetDesc = "كتاب وارد عبر وحدة الوارد بشعبة الإدارة بانتظار تهميشكم ومصادقتكم وتوجيهه للشعبة المختصة.";
    } else if (alertType === 'director_outgoing_sign') {
        badgeText = "✍️ إجراء رسمي مدقق وموقع من مسؤول الشعبة بانتظار توقيعكم ومصادقتكم";
        badgeColor = "bg-indigo-500/20 text-indigo-300 border-indigo-500/40";
        targetDesc = "إجراء مرفوع من الشعبة المختصة وموقع من مسؤول شعبتها، بانتظار توقيعكم ومصادقتكم لإحالته لوحدة الصادر بشعبة الإدارة.";
    } else if (alertType === 'branch_employee_draft') {
        const noun = getEntityNoun(currentDept);
        badgeText = `📝 مسودة إجراء رسمي مرفوعة من الموظف (${activeAlertMail.preparedBy || 'أحد موظفيكم'}) للتدقيق والمصادقة`;
        badgeColor = "bg-pink-500/20 text-pink-300 border-pink-500/40";
        targetDesc = `بصفتك ${noun.headTitle}، يرجى تدقيق مسودة الإجراء والمصادقة عليها وتوقيعها تمهيداً لرفعها لمدير القسم والإدارة.`;
    } else if (alertType === 'admin_outgoing_issuance') {
        badgeText = "📯 كتاب رسمي موقع ومصادق من مدير القسم جاهز لمنح رقم الصادر وتصديره";
        badgeColor = "bg-cyan-500/20 text-cyan-300 border-cyan-500/40";
        targetDesc = "تمت مصادقة وتوقيع الكتاب من مدير القسم رسمياً، يرجى منح رقم صادر القسم وتاريخه وتصديره وأرشفته.";
    } else if (alertType === 'branch') {
        const noun = getEntityNoun(currentDept);
        badgeText = `📂 بريد وارد محال ${noun.toYour} بتهميش مدير القسم`;
        badgeColor = "bg-cyan-500/20 text-cyan-300 border-cyan-500/40";
        targetDesc = "يرجى الاطلاع وتكليف الموظف المعني في الشعبة لاتخاذ الإجراء وإنجاز العمل.";
    } else if (alertType === 'supervisor_staff_mail') {
        const noun = getEntityNoun(currentDept);
        badgeText = `👁️ إشعار إشرافي: كتاب محال إلى الموظف (${activeAlertMail.targetEmployeeName || 'أحد موظفيكم'})`;
        badgeColor = "bg-purple-500/20 text-purple-300 border-purple-500/40";
        targetDesc = `بصفتك ${noun.headTitle}، تم إحاطتك علماً بهذا الكتاب الوارد لموظفكم.`;
    } else if (alertType === 'archive_unit_copy') {
        badgeText = "📁 نسخة جديدة محفوظة في وحدة الأرشفة المركزية";
        badgeColor = "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
        targetDesc = "تم إيداع نسخة رسمية في سجل وحدة الأرشفة (تهميش الإدارة العليا أو صادر نهائي) للتوثيق والحفظ الأصولي.";
    }

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-300">
            <div className="relative w-full max-w-2xl bg-gradient-to-b from-slate-900 via-slate-900 to-[#091911] border-2 border-cyan-500/60 rounded-[2.5rem] shadow-[0_0_50px_rgba(6,182,212,0.35)] overflow-hidden p-6 sm:p-8 animate-in zoom-in-95 duration-300 max-h-[92vh] flex flex-col">
                {/* خلفية جمالية مشعة */}
                <div className="absolute top-0 right-0 -mr-20 -mt-20 w-60 h-60 bg-cyan-500/20 rounded-full blur-3xl pointer-events-none"></div>
                <div className="absolute bottom-0 left-0 -ml-20 -mb-20 w-60 h-60 bg-amber-500/15 rounded-full blur-3xl pointer-events-none"></div>

                {/* زر الإغلاق / التأجيل */}
                <button 
                    onClick={handleDismiss}
                    className="absolute top-6 left-6 p-2 rounded-2xl bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-slate-700 hover:border-rose-500/40 transition-colors z-20"
                    title="تأجيل الإشعار"
                >
                    <X className="w-5 h-5" />
                </button>

                {/* رأس الإشعار المسرحي */}
                <div className="flex items-center gap-4 mb-4 flex-shrink-0">
                    <div className="relative">
                        <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-cyan-600 to-blue-500 flex items-center justify-center shadow-lg shadow-cyan-500/30">
                            <Mail className="w-8 h-8 text-white animate-bounce" />
                        </div>
                        <div className="absolute -bottom-1 -right-1 p-1 bg-amber-500 rounded-lg text-white shadow-md">
                            <Sparkles className="w-3.5 h-3.5" />
                        </div>
                    </div>

                    <div className="flex-1">
                        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border mb-2 ${badgeColor}`}>
                            <span>{badgeText}</span>
                        </div>
                        <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">
                            {activeAlertMail.subject || 'كتاب رسمي بدون موضوع'}
                        </h2>
                        <p className="text-xs text-slate-400 mt-1">{targetDesc}</p>
                    </div>
                </div>

                {/* تفاصيل الكتاب في بطاقات منسقة */}
                <div className="overflow-y-auto custom-scrollbar flex-1 mb-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-800/50 p-4 rounded-2xl border border-slate-700/60 text-xs sm:text-sm">
                        <div className="flex items-center gap-2 text-slate-300">
                            <FileText className="w-4 h-4 text-cyan-400 shrink-0" />
                            <span className="font-bold text-slate-400">رقم الكتاب:</span>
                            <span className="font-black text-white font-mono">{activeAlertMail.number || activeAlertMail.incomingNumber || 'بلا رقم'}</span>
                        </div>

                        <div className="flex items-center gap-2 text-slate-300">
                            <Clock className="w-4 h-4 text-cyan-400 shrink-0" />
                            <span className="font-bold text-slate-400">تاريخ الكتاب:</span>
                            <span className="font-black text-white">{activeAlertMail.date || activeAlertMail.incomingDate || '-'}</span>
                        </div>

                        <div className="flex items-center gap-2 text-slate-300 col-span-full">
                            <Building className="w-4 h-4 text-amber-400 shrink-0" />
                            <span className="font-bold text-slate-400">الجهة الصادرة:</span>
                            <span className="font-black text-amber-300">{activeAlertMail.party || activeAlertMail.externalParty || 'جهة خارجية'}</span>
                        </div>

                        {activeAlertMail.directorMargin && (
                            <div className="col-span-full bg-amber-500/10 border border-amber-500/30 p-3 rounded-xl">
                                <span className="block font-black text-amber-400 mb-1 text-xs">
                                    ✍️ تهميش الإدارة العليا ({activeAlertMail.directorMargin.marginedBy || 'مدير القسم'}):
                                </span>
                                <p className="text-sm font-bold text-white whitespace-pre-line">
                                    {`"${activeAlertMail.directorMargin.marginText || activeAlertMail.directorMargin}"`}
                                </p>
                            </div>
                        )}

                        {activeAlertMail.attachment && (
                            <div className="col-span-full">
                                <button
                                    type="button"
                                    onClick={() => setShowAttachmentPreview(!showAttachmentPreview)}
                                    className="w-full py-2.5 px-3 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 border border-slate-700 text-cyan-400 text-xs font-bold flex items-center justify-between transition-colors"
                                >
                                    <span className="flex items-center gap-2">
                                        <FileText className="w-4 h-4 text-cyan-400" />
                                        <span>معاينة مرفق الكتاب (مع أدوات التقريب والتبعيد والتدوير)</span>
                                    </span>
                                    {showAttachmentPreview ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                </button>
                                {showAttachmentPreview && (
                                    <div className="mt-2 p-2 bg-slate-950/80 rounded-xl border border-slate-700/60">
                                        <DocumentZoomViewer
                                            src={activeAlertMail.attachment}
                                            alt={`مرفق كتاب ${activeAlertMail.number || ''}`}
                                            filename={`كتاب_${activeAlertMail.number || 'رسمي'}`}
                                            maxHeight="max-h-[350px]"
                                        />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* أزرار الإجراء */}
                <div className="flex flex-col sm:flex-row items-center gap-3 flex-shrink-0">
                    <button
                        onClick={handleOpenAndMarkRead}
                        className="w-full sm:flex-1 py-3.5 px-6 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/30 hover:scale-[1.02] transition-all"
                    >
                        <Eye className="w-5 h-5" />
                        <span>فتح وقراءة الكتاب وتثبيت الختم فوراً</span>
                        <ArrowLeft className="w-4 h-4" />
                    </button>

                    <button
                        onClick={handleMarkReadOnly}
                        className="w-full sm:w-auto py-3.5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm border border-emerald-500/40 shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>تم قراءتها</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
