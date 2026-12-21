"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, orderBy, onSnapshot, addDoc, doc, deleteDoc, updateDoc } from 'firebase/firestore';
import { useAuth } from '@/modules/auth/AuthContext';
import { hasStaffToolPerm } from '@/lib/permissionActions';
import { getStaffForDepartment, DIVISION_HEADS, isSupervisoryRole, normalizeDepartmentName, getEntityNoun, isSameDepartment, isProgrammerRole } from '@/lib/departments';
import { STAFF_DATA } from '@/lib/staffData';
import { readStaffCache, listenQualityStaffRoster, getActiveQualityStaffList, getDivisionManagerFromRoster, formatTripleHeadName } from '@/lib/qualityRoster';
import { EVALUATEES_LIST } from '@/components/DivisionHeadsEvaluationTab';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { soundEffects } from '@/lib/soundEffects';
import { logActivity } from '@/lib/activityLog';
import { 
    Award, Star, User, Calendar, CheckCircle2, AlertTriangle, 
    FileText, Printer, Plus, Trash2, Edit3, Search, Filter, 
    TrendingUp, ShieldCheck, ChevronRight, X, Sparkles, Building2
} from 'lucide-react';

interface DivisionStaffEvaluationTabProps {
    departmentName: string;
    /** وضع وحدة تقييم الأداء: استعراض نسخ تقييمات كافة الشعب والوحدات */
    performanceHubMode?: boolean;
    /** مفتاح الشعبة في الصلاحيات (مثل southern): مَن مُنح «تقييم موظفي الشعبة» يرى السجل، وبزر الإضافة/الاعتماد يُقيّم */
    permPrefix?: string;
}

const PERFORMANCE_UNIT_COPY = {
    copyToPerformanceUnit: true,
    performanceUnitName: 'وحدة تقييم الأداء',
};

export default function DivisionStaffEvaluationTab({ departmentName, performanceHubMode = false, permPrefix }: DivisionStaffEvaluationTabProps) {
    const [filterDept, setFilterDept] = useState<string>('all');
    const entityNoun = getEntityNoun(departmentName);
    const { user, profile } = useAuth() as any;
    const [evaluations, setEvaluations] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    // Active sub-tab in evaluation view
    const [activeSubTab, setActiveSubTab] = useState<'list' | 'new_incentive' | 'new_work'>('list');
    const [filterType, setFilterType] = useState<'all' | 'incentive' | 'work'>('all');
    const [filterStaff, setFilterStaff] = useState<string>('all');
    const [searchQuery, setSearchQuery] = useState('');

    // Modal / View
    const [selectedEval, setSelectedEval] = useState<any | null>(null);
    const [isPrinting, setIsPrinting] = useState(false);

    // مزامنة حية ومباشرة مع جدول ملاك ومنتسبي القسم في وحدة الجودة
    const [liveRoster, setLiveRoster] = useState<any[]>(() => readStaffCache());
    useEffect(() => {
        const unsub = listenQualityStaffRoster((_canonical, mergedRaw) => {
            setLiveRoster(mergedRaw);
        });
        return () => unsub();
    }, []);

    // Current Head of this division from Quality Roster (live) with fallback to directory
    const currentHeadInfo = useMemo(() => {
        const rosterMgr = getDivisionManagerFromRoster(departmentName, liveRoster);
        const normTarget = normalizeDepartmentName(departmentName);
        const fallback = DIVISION_HEADS.find(dh => 
            normalizeDepartmentName(dh.department) === normTarget ||
            isSameDepartment(dh.department, departmentName)
        );
        if (rosterMgr && rosterMgr.name && rosterMgr.name !== 'بدون مسؤول') {
            return {
                id: fallback?.id || 'dept_head',
                department: departmentName,
                head: formatTripleHeadName(rosterMgr.name),
                deputy: fallback?.deputy || `وكيل ${entityNoun.headTitle}`,
                headTitle: entityNoun.headTitle
            };
        }
        return fallback || { 
            id: 'dept_head',
            department: departmentName,
            head: entityNoun.headTitle, 
            deputy: `وكيل ${entityNoun.headTitle}`, 
            headTitle: entityNoun.headTitle 
        };
    }, [departmentName, entityNoun, liveRoster]);

    // فحص قطعي: هل هذا الاسم يمثل مسؤول شعبة أو وكيل مدير قسم؟ (مع استثناء وكيل مسؤول الشعبة لكي يشمله تقييم مسؤول الشعبة)
    const isAnyDivisionHead = (st: any) => {
        const normName = (st?.name || '').trim();
        let role = (st?.role || '').toLowerCase().trim();
        let position = (st?.position || '').trim();

        // في حال تم تمرير كائن يحتوي فقط على name أو id، نسترجع بياناته من جدول الملاك الحي
        if ((!role || !position) && (normName || st?.id)) {
            const roster = (liveRoster && liveRoster.length > 0) ? liveRoster : STAFF_DATA;
            const foundInStaff = roster.find(s => 
                (st?.id && String(s.id) === String(st.id)) ||
                (normName && s.name && (s.name.trim() === normName || normName.includes(s.name.trim()) || s.name.trim().includes(normName)))
            );
            if (foundInStaff) {
                if (!role && foundInStaff.role) role = (foundInStaff.role || '').toLowerCase().trim();
                if (!position && foundInStaff.position) position = (foundInStaff.position || '').trim();
            }
        }

        // استثناء صريح: وكيل مسؤول الشعبة يُقيّم من قِبل مسؤول شعبته، لذا يجب شموله في قائمة التقييم مع الموظفين
        if (
            role === 'deputy_branch_manager' || 
            position.includes('وكيل مسؤول الشعبة') || 
            position.includes('وكيل مسؤول شعبة') || 
            position.startsWith('وكيل مسؤول')
        ) {
            return false;
        }

        // استبعاد مسؤولي الشعب ومدراء الأقسام ووكلائهم المعتمدين حالياً في جدول الملاك
        if (role === 'branch_manager' || role === 'deputy_manager_1' || role === 'deputy_manager_2' || role === 'department_manager') return true;
        if (position && (
            position.includes('وكيل مدير قسم') || 
            position.includes('مدير قسم') ||
            position.includes('مدير القسم') ||
            position.includes('مسؤول شعبة') || 
            position.includes('مسؤول الشعبة')
        )) return true;

        return false;
    };

    // Staff list for this division (متزامن لحظياً مع جدول ملاك وحدة الجودة)
    const staffList = useMemo(() => {
        const activeQuality = getActiveQualityStaffList(liveRoster);
        const liveDeptStaff = activeQuality.filter((st: any) =>
            isSameDepartment(st.department || '', departmentName)
        );
        const raw = liveDeptStaff.length > 0 ? liveDeptStaff : getStaffForDepartment(departmentName);
        const myName = (profile?.name || user?.displayName || '').trim();
        const myUid = String(user?.uid || profile?.id || '');

        const filtered = raw.filter(st => {
            const stName = (st.name || '').trim();
            const stId = String(st.id || '');

            // 1. مسؤول الشعبة لا يقيم نفسه: استبعاد حساب المستخدم الحالي من قائمة التقييم
            if (myName && (stName.includes(myName) || myName.includes(stName))) {
                return false;
            }
            if (myUid && stId && myUid === stId) {
                return false;
            }

            // 2. استبعاد مسؤول هذه الشعبة الرسمي (مسؤول الشعبة يُقيّم حصراً من قِبل مدير القسم)
            if (currentHeadInfo?.head && (stName.includes(currentHeadInfo.head) || currentHeadInfo.head.includes(stName))) {
                return false;
            }

            // 3. استبعاد أي مسؤول شعبة آخر أو وكيل مدير قسم معتمد في النظام (مع شمول وكيل مسؤول الشعبة)
            if (isAnyDivisionHead(st)) {
                return false;
            }

            return true;
        });

        // ترتيب القائمة: إبراز وكيل مسؤول الشعبة في بداية القائمة يليه باقي الموظفين
        return filtered.sort((a, b) => {
            const aIsDeputy = a.role === 'deputy_branch_manager' || (a.position && a.position.includes('وكيل مسؤول'));
            const bIsDeputy = b.role === 'deputy_branch_manager' || (b.position && b.position.includes('وكيل مسؤول'));
            if (aIsDeputy && !bIsDeputy) return -1;
            if (!aIsDeputy && bIsDeputy) return 1;
            return (a.name || '').localeCompare(b.name || '', 'ar');
        });
    }, [departmentName, currentHeadInfo, profile, user, liveRoster]);

    // الصلاحيات الإشرافية المباشرة وحصرية التقييم لمسؤول الشعبة الخاص بموظفيه فقط
    const currentRole = (profile?.role || user?.role || '').toLowerCase().trim();
    const isAdmin = ['admin', 'programmer', 'developer'].includes(currentRole);
    const isDeptManager = ['department_manager', 'director', 'مدير قسم', 'مدير القسم'].includes(currentRole);
    const isProgrammer = isProgrammerRole(profile) || isProgrammerRole(user) || isAdmin;

    // فحص ما إذا كان المستخدم الحالي هو مسؤول هذه الشعبة المباشر أو وكيلها حصراً
    const isSupervisorOfThisDivision = useMemo(() => {
        const userName = (profile?.name || user?.displayName || '').trim();
        const isOfficialHeadByName = Boolean(
            userName && currentHeadInfo?.head && (
                userName.includes(currentHeadInfo.head) ||
                currentHeadInfo.head.includes(userName)
            )
        );
        const isOfficialDeputyByName = Boolean(
            userName && currentHeadInfo?.deputy && currentHeadInfo.deputy !== 'وكيل مسؤول الشعبة' && (
                userName.includes(currentHeadInfo.deputy) ||
                currentHeadInfo.deputy.includes(userName)
            )
        );

        const userWp = profile?.workplace || profile?.department || user?.workplace || user?.department || '';
        const userWpStr = Array.isArray(userWp) ? userWp.join(' ') : String(userWp);
        const isDeptMatch = isSameDepartment(userWpStr, departmentName);
        const isHeadRole = ['branch_manager', 'مسؤول شعبة', 'مسؤول الشعبة', 'deputy_branch_manager', 'وكيل مسؤول شعبة'].includes(currentRole);

        return isOfficialHeadByName || isOfficialDeputyByName || (isHeadRole && isDeptMatch);
    }, [currentRole, profile, user, departmentName, currentHeadInfo]);

    // حصراً: كل مسؤول شعبة يقيم الموظفين مالته فقط، ومدير القسم يقيم كوادر مكتبه أو بصفته القيادية
    // صلاحية ممنوحة من صفحة الصلاحيات: العرض = الاطلاع على سجل التقييمات، الإضافة/الاعتماد = إجراء التقييم
    const permUser = profile || user;
    const permCanView = Boolean(permPrefix) && hasStaffToolPerm(permUser, permPrefix as string, 'staff_evaluations', 'view');
    const permCanEvaluate = Boolean(permPrefix) && (hasStaffToolPerm(permUser, permPrefix as string, 'staff_evaluations', 'add') || hasStaffToolPerm(permUser, permPrefix as string, 'staff_evaluations', 'approve'));

    const canEvaluateStaff = !performanceHubMode && (
        isProgrammer || 
        permCanEvaluate ||
        isSupervisorOfThisDivision || 
        (isDeptManager && isSameDepartment(departmentName, 'مكتب مدير القسم'))
    );

    // فحص ما إذا كان الموظف ينتمي لنفس الشعبة (للسماح له برؤية تقييمه الشخصي فقط)
    const isEmployeeOfThisDept = useMemo(() => {
        const userWp = profile?.workplace || profile?.department || user?.workplace || user?.department || '';
        const userWpStr = Array.isArray(userWp) ? userWp.join(' ') : String(userWp);
        return isSameDepartment(userWpStr, departmentName);
    }, [profile, user, departmentName]);

    const isSupervisoryGeneral = isSupervisoryRole(currentRole) || permCanView;
    // وضع استعراض الموظف لتقييمه الشخصي الصادر من مسؤوله
    const isEmployeeSelfView = !isSupervisoryGeneral && !isAdmin && !isDeptManager && isEmployeeOfThisDept;

    // حماية التبويب النشط: إعادة التوجيه لقائمة السجل فوراً إذا لم يكن مصرحاً له بالتقييم
    useEffect(() => {
        if (!canEvaluateStaff && activeSubTab !== 'list') {
            setActiveSubTab('list');
        }
    }, [canEvaluateStaff, activeSubTab]);

    // Form state for Incentive Evaluation
    const [incentiveForm, setIncentiveForm] = useState({
        staffId: '',
        staffName: '',
        monthPeriod: new Date().toLocaleDateString('ar-IQ', { month: 'long', year: 'numeric' }),
        attendanceScore: 25,     // الدوام والانضباط (من 25)
        completionScore: 25,     // سرعة ودقة الإنجاز (من 25)
        cooperationScore: 25,    // التعاون والجهد الإضافي (من 25)
        disciplineScore: 25,     // الالتزام بالتعليمات والضوابط (من 25)
        incentiveStatus: 'full', // 'full' | 'partial' | 'withheld'
        evaluatorName: profile?.name || currentHeadInfo.head,
        evaluatorRole: currentHeadInfo.headTitle || 'مسؤول الشعبة',
        notes: '',
    });

    // Form state for Work Performance Evaluation
    const [workForm, setWorkForm] = useState({
        staffId: '',
        staffName: '',
        evalPeriod: `التقييم الدوري لسنة ${new Date().getFullYear()}`,
        technicalQualityScore: 25,   // جودة وكفاءة العمل وإعداد المواقف (من 25)
        attendanceDisciplineScore: 25, // الانضباط بالبصمة والسلوك المهني (من 25)
        initiativeScore: 25,         // المبادرة وتحمل المسؤولية (من 25)
        responsivenessScore: 25,      // سرعة التجاوب والتطوير الذاتي (من 25)
        evaluatorName: profile?.name || currentHeadInfo.head,
        evaluatorRole: currentHeadInfo.headTitle || 'مسؤول الشعبة',
        strengths: '',
        improvementAreas: '',
        recommendations: 'علاوة / ترقية مستحقة',
        notes: '',
    });

    // Load evaluations from Firestore
    useEffect(() => {
        let unsubscribe = () => {};
        try {
            const q = performanceHubMode
                ? query(collection(db, 'division_staff_evaluations'), orderBy('createdAt', 'desc'))
                : query(
                    collection(db, 'division_staff_evaluations'),
                    where('departmentName', '==', departmentName),
                    orderBy('createdAt', 'desc')
                );
            unsubscribe = onSnapshot(q, (snapshot) => {
                const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                setEvaluations(list);
                setLoading(false);
            }, (err) => {
                console.error("Firestore error loading evaluations, using local storage fallback:", err);
                // Fallback to local storage
                const local = localStorage.getItem(`evals_${departmentName}`);
                if (local) {
                    try { setEvaluations(JSON.parse(local)); } catch (e) {}
                }
                setLoading(false);
            });
        } catch (e) {
            console.error("Firestore setup error:", e);
            const local = localStorage.getItem(`evals_${departmentName}`);
            if (local) {
                try { setEvaluations(JSON.parse(local)); } catch (err) {}
            }
            setLoading(false);
        }

        return () => unsubscribe();
    }, [departmentName, performanceHubMode]);

    // Calculate total scores
    const incentiveTotal = useMemo(() => {
        return (Number(incentiveForm.attendanceScore) || 0) +
               (Number(incentiveForm.completionScore) || 0) +
               (Number(incentiveForm.cooperationScore) || 0) +
               (Number(incentiveForm.disciplineScore) || 0);
    }, [incentiveForm]);

    const workTotal = useMemo(() => {
        return (Number(workForm.technicalQualityScore) || 0) +
               (Number(workForm.attendanceDisciplineScore) || 0) +
               (Number(workForm.initiativeScore) || 0) +
               (Number(workForm.responsivenessScore) || 0);
    }, [workForm]);

    const getWorkGrade = (total: number) => {
        if (total >= 90) return { grade: 'ممتاز', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' };
        if (total >= 80) return { grade: 'جيد جداً', color: 'text-blue-400 bg-blue-500/10 border-blue-500/30' };
        if (total >= 70) return { grade: 'جيد', color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30' };
        if (total >= 60) return { grade: 'متوسط', color: 'text-amber-400 bg-amber-500/10 border-amber-500/30' };
        return { grade: 'ضعيف', color: 'text-rose-400 bg-rose-500/10 border-rose-500/30' };
    };

    const getIncentiveStatusBadge = (status: string, total: number) => {
        if (status === 'withheld' || total < 60) {
            return { text: 'حجب الحافز', color: 'text-rose-400 bg-rose-500/20 border-rose-500/40' };
        }
        if (status === 'partial' || total < 75) {
            return { text: 'استحقاق جزئي (75%)', color: 'text-amber-400 bg-amber-500/20 border-amber-500/40' };
        }
        if (total >= 90) {
            return { text: 'استحقاق كامل + شكر وتقدير', color: 'text-emerald-400 bg-emerald-500/20 border-emerald-500/40' };
        }
        return { text: 'استحقاق كامل (100%)', color: 'text-blue-400 bg-blue-500/20 border-blue-500/40' };
    };

    // Save Incentive Evaluation
    const handleSaveIncentive = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canEvaluateStaff) {
            globalShowAlert(`عذراً، تقييم موظفي ${entityNoun.the} محصور بمسؤول ${entityNoun.the} المباشر (${currentHeadInfo.head}) حصراً.`, 'error');
            return;
        }
        if (!incentiveForm.staffName) {
            globalShowAlert('يرجى اختيار الموظف المراد تقييمه أولاً.');
            return;
        }

        // فحص صارم: منع مسؤول الشعبة من تقييم نفسه ومنع تقييم أي مسؤول شعبة في استمارات الموظفين
        const currentUserName = (profile?.name || user?.displayName || '').trim();
        const currentUid = String(user?.uid || profile?.id || '');
        const targetName = (incentiveForm.staffName || '').trim();
        const targetId = String(incentiveForm.staffId || '');

        const isSelf = Boolean(
            (currentUserName && (targetName.includes(currentUserName) || currentUserName.includes(targetName))) ||
            (currentUid && targetId && currentUid === targetId)
        );

        if (isSelf) {
            globalShowAlert(`عذراً، لا يمكن لـ${entityNoun.headTitle} تقييم نفسه إطلاقاً؛ استمارة التقييم مخصصة لـ${entityNoun.staffTitle} فقط.`, 'error');
            return;
        }

        const selectedStaffObj = staffList.find(s => s.id === incentiveForm.staffId || s.name === incentiveForm.staffName) || { name: targetName, id: targetId };
        if (isAnyDivisionHead(selectedStaffObj)) {
            globalShowAlert('عذراً، تقييم مسؤولي الشعب محصور بالسيد مدير قسم التنسيق والمتابعة المركزي حصراً.', 'error');
            return;
        }

        const newEval = {
            type: 'incentive',
            departmentName,
            staffId: incentiveForm.staffId,
            staffName: incentiveForm.staffName,
            period: incentiveForm.monthPeriod,
            scores: {
                attendance: Number(incentiveForm.attendanceScore),
                completion: Number(incentiveForm.completionScore),
                cooperation: Number(incentiveForm.cooperationScore),
                discipline: Number(incentiveForm.disciplineScore),
            },
            totalScore: incentiveTotal,
            incentiveStatus: incentiveTotal < 60 ? 'withheld' : incentiveForm.incentiveStatus,
            evaluatorName: profile?.name || currentHeadInfo.head,
            evaluatorRole: currentHeadInfo.headTitle || 'مسؤول الشعبة',
            notes: incentiveForm.notes,
            ...PERFORMANCE_UNIT_COPY,
            performanceUnitReceivedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
            dateFormatted: new Date().toLocaleDateString('ar-IQ'),
        };

        try {
            await addDoc(collection(db, 'division_staff_evaluations'), newEval);
            try {
                await logActivity(
                    profile || user,
                    'اعتماد تقييم حافز موظف',
                    `تم تقييم الحافز للموظف (${incentiveForm.staffName}) للفترة (${incentiveForm.monthPeriod}) بدرجة (${incentiveTotal}/100) — الاستحقاق: ${getIncentiveStatusBadge(newEval.incentiveStatus, incentiveTotal).text}`,
                    { department: departmentName, targetName: incentiveForm.staffName, score: incentiveTotal }
                );
            } catch {}
            soundEffects.playSuccessChime();
            globalShowAlert(`تم حفظ تقييم الحافز للموظف (${incentiveForm.staffName}) بنجاح، وأُرسلت نسخة إلى وحدة تقييم الأداء.`, 'success');
            setActiveSubTab('list');
            // Reset
            setIncentiveForm(prev => ({ ...prev, staffId: '', staffName: '', notes: '' }));
        } catch (err) {
            console.error("Error saving evaluation:", err);
            // Save locally
            const updated = [newEval, ...evaluations];
            setEvaluations(updated);
            localStorage.setItem(`evals_${departmentName}`, JSON.stringify(updated));
            soundEffects.playSuccessChime();
            globalShowAlert(`تم حفظ التقييم محلياً بنجاح.`);
            setActiveSubTab('list');
        }
    };

    // Save Work Evaluation
    const handleSaveWork = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canEvaluateStaff) {
            globalShowAlert(`عذراً، تقييم موظفي ${entityNoun.the} محصور بمسؤول ${entityNoun.the} المباشر (${currentHeadInfo.head}) حصراً.`, 'error');
            return;
        }
        if (!workForm.staffName) {
            globalShowAlert('يرجى اختيار الموظف المراد تقييمه أولاً.');
            return;
        }

        // فحص صارم: منع مسؤول الشعبة من تقييم نفسه ومنع تقييم أي مسؤول شعبة في استمارات الموظفين
        const currentUserName = (profile?.name || user?.displayName || '').trim();
        const currentUid = String(user?.uid || profile?.id || '');
        const targetName = (workForm.staffName || '').trim();
        const targetId = String(workForm.staffId || '');

        const isSelf = Boolean(
            (currentUserName && (targetName.includes(currentUserName) || currentUserName.includes(targetName))) ||
            (currentUid && targetId && currentUid === targetId)
        );

        if (isSelf) {
            globalShowAlert(`عذراً، لا يمكن لـ${entityNoun.headTitle} تقييم نفسه إطلاقاً؛ استمارة التقييم مخصصة لـ${entityNoun.staffTitle} فقط.`, 'error');
            return;
        }

        const selectedStaffObj = staffList.find(s => s.id === workForm.staffId || s.name === workForm.staffName) || { name: targetName, id: targetId };
        if (isAnyDivisionHead(selectedStaffObj)) {
            globalShowAlert('عذراً، تقييم مسؤولي الشعب محصور بالسيد مدير قسم التنسيق والمتابعة المركزي حصراً.', 'error');
            return;
        }

        const gradeInfo = getWorkGrade(workTotal);

        const newEval = {
            type: 'work',
            departmentName,
            staffId: workForm.staffId,
            staffName: workForm.staffName,
            period: workForm.evalPeriod,
            scores: {
                technicalQuality: Number(workForm.technicalQualityScore),
                attendanceDiscipline: Number(workForm.attendanceDisciplineScore),
                initiative: Number(workForm.initiativeScore),
                responsiveness: Number(workForm.responsivenessScore),
            },
            totalScore: workTotal,
            grade: gradeInfo.grade,
            strengths: workForm.strengths,
            improvementAreas: workForm.improvementAreas,
            recommendations: workForm.recommendations,
            evaluatorName: profile?.name || currentHeadInfo.head,
            evaluatorRole: currentHeadInfo.headTitle || 'مسؤول الشعبة',
            notes: workForm.notes,
            ...PERFORMANCE_UNIT_COPY,
            performanceUnitReceivedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
            dateFormatted: new Date().toLocaleDateString('ar-IQ'),
        };

        try {
            await addDoc(collection(db, 'division_staff_evaluations'), newEval);
            try {
                await logActivity(
                    profile || user,
                    'اعتماد تقييم عمل وأداء موظف',
                    `تم تقييم الأداء للموظف (${workForm.staffName}) للفترة (${workForm.evalPeriod}) بدرجة (${workTotal}/100) — التقدير: ${gradeInfo.grade}`,
                    { department: departmentName, targetName: workForm.staffName, score: workTotal }
                );
            } catch {}
            soundEffects.playSuccessChime();
            globalShowAlert(`تم حفظ تقييم العمل والأداء للموظف (${workForm.staffName}) بنجاح، وأُرسلت نسخة إلى وحدة تقييم الأداء.`, 'success');
            setActiveSubTab('list');
            // Reset
            setWorkForm(prev => ({ ...prev, staffId: '', staffName: '', notes: '', strengths: '', improvementAreas: '' }));
        } catch (err) {
            console.error("Error saving work evaluation:", err);
            const updated = [newEval, ...evaluations];
            setEvaluations(updated);
            localStorage.setItem(`evals_${departmentName}`, JSON.stringify(updated));
            soundEffects.playSuccessChime();
            globalShowAlert(`تم حفظ التقييم محلياً بنجاح.`);
            setActiveSubTab('list');
        }
    };

    // Delete evaluation
    const handleDelete = (id: string, name: string) => {
        if (!canEvaluateStaff) {
            globalShowAlert(`عذراً، صلاحية حذف استمارة التقييم محصورة بمسؤول ${entityNoun.the} المباشر أو مدير القسم فقط.`, 'error');
            return;
        }
        globalShowConfirm(`هل أنت متأكد من حذف استمارة تقييم الموظف (${name})؟`, async () => {
            try {
                if (id) {
                    await deleteDoc(doc(db, 'division_staff_evaluations', id));
                }
                const updated = evaluations.filter(e => e.id !== id);
                setEvaluations(updated);
                localStorage.setItem(`evals_${departmentName}`, JSON.stringify(updated));
                globalShowAlert('تم حذف التقييم بنجاح.', 'success');
            } catch (e) {
                console.error("Failed to delete eval:", e);
            }
        });
    };

    // قائمة الشعب/الوحدات الواردة منها نسخ التقييمات (وضع وحدة تقييم الأداء)
    const sourceDepartments = useMemo(() => {
        const set = new Set<string>();
        evaluations.forEach(e => { if (e.departmentName) set.add(normalizeDepartmentName(e.departmentName)); });
        return Array.from(set);
    }, [evaluations]);

    // Filter evaluations
    const filteredEvaluations = useMemo(() => {
        return evaluations.filter(item => {
            // للموظف العادي داخل الشعبة: يستعرض تقييمه الشخصي فقط الصادر من مسؤول الشعبة
            if (isEmployeeSelfView) {
                const currentName = (profile?.name || user?.displayName || '').trim();
                const matchesSelf = item.staffName === currentName || (item.staffId && String(item.staffId) === String(profile?.uid || profile?.id));
                if (!matchesSelf) return false;
            }

            const matchesType = filterType === 'all' || item.type === filterType;
            const matchesDept = !performanceHubMode || filterDept === 'all' || normalizeDepartmentName(item.departmentName || '') === filterDept;
            if (!matchesDept) return false;
            const matchesStaff = filterStaff === 'all' || item.staffName === filterStaff || item.staffId === filterStaff;
            const matchesSearch = !searchQuery.trim() || 
                (item.staffName && item.staffName.toLowerCase().includes(searchQuery.toLowerCase())) ||
                (item.period && item.period.toLowerCase().includes(searchQuery.toLowerCase())) ||
                (item.notes && item.notes.toLowerCase().includes(searchQuery.toLowerCase()));
            return matchesType && matchesStaff && matchesSearch;
        });
    }, [evaluations, filterType, filterStaff, searchQuery, filterDept, performanceHubMode, isEmployeeSelfView, profile, user]);

    // Handle print view
    const triggerPrint = (ev: any) => {
        setSelectedEval(ev);
        setTimeout(() => {
            window.print();
        }, 300);
    };

    if (!loading && !isSupervisoryGeneral && !isEmployeeOfThisDept && !performanceHubMode) {
        return (
            <div className="bg-slate-900/90 border border-amber-500/30 rounded-3xl p-10 text-center shadow-2xl backdrop-blur-xl max-w-2xl mx-auto my-12" dir="rtl">
                <div className="w-20 h-20 rounded-3xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto mb-6 text-amber-400">
                    <ShieldCheck className="w-10 h-10" />
                </div>
                <h3 className="text-2xl font-black text-white mb-3">خاص بالقيادة والإشراف حصراً</h3>
                <p className="text-slate-300 font-medium leading-relaxed mb-6">
                    عذراً، تقييم {entityNoun.staffTitle} واستمارات الحافز مخصصة لـ{entityNoun.headTitle} المباشر ({currentHeadInfo.head}) لتقييم {entityNoun.teamTitle} فقط، لضمان استقلالية وسرية وعدالة التقييمات الإدارية.
                </p>
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-400">
                    <span>دورك الحالي:</span>
                    <span className="text-amber-400 font-black">{profile?.role || user?.role || 'موظف'}</span>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="rounded-3xl p-6 border shadow-xl bg-gradient-to-l from-slate-900 via-slate-800 to-slate-900 border-slate-700 relative overflow-hidden no-print">
                <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative z-10">
                    <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shadow-lg text-amber-400">
                            <Award className="w-8 h-8" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-500/20 border border-amber-500/40 text-amber-300">
                                    {performanceHubMode ? 'مركز نسخ التقييمات - وحدة تقييم الأداء' : `نظام التقييم الداخلي لـ${entityNoun.the}`}
                                </span>
                                <span className="text-xs text-slate-400 font-bold">
                                    {performanceHubMode ? 'نسخة تلقائية من كل تقييم يصدر في الشعب والوحدات' : `بإشراف ${entityNoun.headTitle} والوكيل`}
                                </span>
                            </div>
                            <h2 className="text-2xl font-black text-white mt-1">
                                {performanceHubMode ? 'نسخ تقييمات موظفي كافة الشعب والوحدات' : `تقييم موظفي ${departmentName}`}
                            </h2>
                            <p className="text-sm font-semibold text-slate-300 mt-1">
                                {performanceHubMode
                                    ? `إجمالي النسخ الواردة: ${evaluations.length} استمارة من ${sourceDepartments.length} تشكيل`
                                    : `تقييم الحافز الشهري وتقييم الأداء والعمل الدوري لكافة كوادر ${entityNoun.the} (${staffList.length} موظفاً) — تُرسل نسخة تلقائياً إلى وحدة تقييم الأداء`}
                            </p>
                        </div>
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-3 flex-wrap">
                        <button
                            onClick={() => setActiveSubTab('list')}
                            className={`px-4 py-2.5 rounded-xl font-black text-sm flex items-center gap-2 transition-all ${
                                activeSubTab === 'list' 
                                ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/30 scale-105' 
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700'
                            }`}
                        >
                            <FileText className="w-4 h-4" />
                            سجل التقييمات ({evaluations.length})
                        </button>

                        {canEvaluateStaff && (
                            <>
                                <button
                                    onClick={() => setActiveSubTab('new_incentive')}
                                    className={`px-4 py-2.5 rounded-xl font-black text-sm flex items-center gap-2 transition-all ${
                                        activeSubTab === 'new_incentive' 
                                        ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30 scale-105' 
                                        : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border border-emerald-500/40'
                                    }`}
                                >
                                    <Sparkles className="w-4 h-4" />
                                    تقييم حافز جديد
                                </button>

                                <button
                                    onClick={() => setActiveSubTab('new_work')}
                                    className={`px-4 py-2.5 rounded-xl font-black text-sm flex items-center gap-2 transition-all ${
                                        activeSubTab === 'new_work' 
                                        ? 'bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-500/30 scale-105' 
                                        : 'bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30 border border-cyan-500/40'
                                    }`}
                                >
                                    <Star className="w-4 h-4" />
                                    تقييم عمل جديد
                                </button>
                            </>
                        )}

                        {!canEvaluateStaff && !performanceHubMode && (
                            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800/90 border border-amber-500/30 text-amber-300 text-xs font-bold shadow-lg">
                                <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
                                <span>تقييم كادر {entityNoun.the} محصور بمسؤول {entityNoun.the} المباشر ({currentHeadInfo.head}) حصراً</span>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Sub-View: Form for Incentive */}
            {activeSubTab === 'new_incentive' && (
                <div className="rounded-3xl p-6 sm:p-8 border shadow-xl bg-slate-900/90 border-slate-700 animate-in fade-in duration-300 no-print">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-6">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-black">
                                <Sparkles className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="text-xl font-black text-white">استمارة تقييم الحافز الشهري لـ{entityNoun.teamTitle}</h3>
                                <p className="text-xs text-slate-400 font-bold">تحديد درجة الاستحقاق من 100 مع توصية {entityNoun.headTitle}</p>
                            </div>
                        </div>
                        <button onClick={() => setActiveSubTab('list')} className="text-slate-400 hover:text-white p-2">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* Administrative Policy Banner */}
                    <div className="flex items-center gap-3 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-bold mb-6">
                        <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                        <span>
                            ضوابط إدارية ملزمة: كل مسؤول شعبة يقيّم موظفي شعبته حصراً ولا يمكنه تقييم نفسه؛ استمارة تقييم السادة مسؤولي الشعب والوكلاء محصورة بالسيد مدير القسم حصراً.
                        </span>
                    </div>

                    <form onSubmit={handleSaveIncentive} className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            {/* Select staff member */}
                            <div>
                                <label className="block text-sm font-black text-slate-300 mb-2">اسم الموظف المراد تقييمه *</label>
                                <select
                                    required
                                    value={incentiveForm.staffName}
                                    onChange={(e) => {
                                        const selected = staffList.find(s => s.name === e.target.value);
                                        setIncentiveForm(prev => ({
                                            ...prev,
                                            staffName: e.target.value,
                                            staffId: selected ? String(selected.id) : ''
                                        }));
                                    }}
                                    className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-4 py-3 font-bold focus:border-emerald-500 outline-none"
                                >
                                    <option value="">-- اختر من كوادر {entityNoun.the} (الموظفين والوكيل) ({staffList.length}) --</option>
                                    {staffList.map((st) => {
                                        const isDeputy = st.role === 'deputy_branch_manager' || (st.position && st.position.includes('وكيل مسؤول'));
                                        return (
                                            <option key={st.id} value={st.name}>
                                                {st.name} {isDeputy ? '⭐️ (وكيل مسؤول الشعبة)' : `- (${st.jobTitle || st.position || 'موظف'})`}
                                            </option>
                                        );
                                    })}
                                </select>
                                {staffList.length === 0 ? (
                                    <p className="text-xs text-amber-400 mt-2 font-bold flex items-center gap-1.5">
                                        <AlertTriangle className="w-4 h-4 shrink-0" />
                                        لا يوجد موظفون إضافيون، أو أن الحساب هو {entityNoun.headTitle} ({entityNoun.headTitle} يُقيّم من قبل مدير القسم حصراً ولا يقيّم نفسه).
                                    </p>
                                ) : (
                                    <p className="text-xs text-slate-400 mt-1 font-semibold">
                                        {entityNoun.staffTitle} والوكيل المتاحون للتقييم ({staffList.length}) باستثناء {entityNoun.headTitle}.
                                    </p>
                                )}
                            </div>

                            {/* Evaluation Period */}
                            <div>
                                <label className="block text-sm font-black text-slate-300 mb-2">فترة التقييم (الشهر / السنة) *</label>
                                <input
                                    type="text"
                                    required
                                    value={incentiveForm.monthPeriod}
                                    onChange={(e) => setIncentiveForm(prev => ({ ...prev, monthPeriod: e.target.value }))}
                                    placeholder="مثال: تشرين الأول 2026"
                                    className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-4 py-3 font-bold focus:border-emerald-500 outline-none"
                                />
                            </div>

                            {/* Evaluator name */}
                            <div>
                                <label className="block text-sm font-black text-slate-300 mb-2">المقيّم المعتمد ({entityNoun.headTitle} المباشر)</label>
                                <div className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-4 py-3 font-bold flex items-center justify-between">
                                    <span className="text-emerald-400 font-black">{profile?.name || currentHeadInfo.head}</span>
                                    <span className="text-xs bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded font-mono">
                                        {currentHeadInfo.headTitle || entityNoun.headTitle}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Criteria Grid */}
                        <div className="bg-slate-800/50 p-6 rounded-2xl border border-slate-700/60 space-y-6">
                            <h4 className="text-base font-black text-emerald-400 flex items-center gap-2">
                                <Award className="w-5 h-5" />
                                معايير استحقاق الحافز (المجموع الكلي من 100)
                            </h4>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Criterion 1 */}
                                <div className="p-4 rounded-xl bg-slate-800 border border-slate-700/80 space-y-2">
                                    <div className="flex justify-between items-center">
                                        <label className="text-sm font-black text-white">1. الالتزام بالدوام الرسمي والانضباط وعدم التأخير</label>
                                        <span className="text-emerald-400 font-black text-lg">{incentiveForm.attendanceScore} / 25</span>
                                    </div>
                                    <input 
                                        type="range" min="0" max="25" step="1"
                                        value={incentiveForm.attendanceScore}
                                        onChange={(e) => setIncentiveForm(prev => ({ ...prev, attendanceScore: Number(e.target.value) }))}
                                        className="w-full accent-emerald-500 cursor-pointer"
                                    />
                                    <p className="text-xs text-slate-400 font-bold">بصمة الحضور، عدم الغياب بدون عذر، وتواجد في مكان العمل</p>
                                </div>

                                {/* Criterion 2 */}
                                <div className="p-4 rounded-xl bg-slate-800 border border-slate-700/80 space-y-2">
                                    <div className="flex justify-between items-center">
                                        <label className="text-sm font-black text-white">2. سرعة وجودة إنجاز المهام والبريد المحال</label>
                                        <span className="text-emerald-400 font-black text-lg">{incentiveForm.completionScore} / 25</span>
                                    </div>
                                    <input 
                                        type="range" min="0" max="25" step="1"
                                        value={incentiveForm.completionScore}
                                        onChange={(e) => setIncentiveForm(prev => ({ ...prev, completionScore: Number(e.target.value) }))}
                                        className="w-full accent-emerald-500 cursor-pointer"
                                    />
                                    <p className="text-xs text-slate-400 font-bold">متابعة الكتب والبريد الوارد الموجه للشعبة وإنجازه فوراً</p>
                                </div>

                                {/* Criterion 3 */}
                                <div className="p-4 rounded-xl bg-slate-800 border border-slate-700/80 space-y-2">
                                    <div className="flex justify-between items-center">
                                        <label className="text-sm font-black text-white">3. التعاون وروح الفريق وبذل الجهد الإضافي</label>
                                        <span className="text-emerald-400 font-black text-lg">{incentiveForm.cooperationScore} / 25</span>
                                    </div>
                                    <input 
                                        type="range" min="0" max="25" step="1"
                                        value={incentiveForm.cooperationScore}
                                        onChange={(e) => setIncentiveForm(prev => ({ ...prev, cooperationScore: Number(e.target.value) }))}
                                        className="w-full accent-emerald-500 cursor-pointer"
                                    />
                                    <p className="text-xs text-slate-400 font-bold">التنسيق مع باقي أفراد {entityNoun.the} وتغطية العمل عند الحاجة</p>
                                </div>

                                {/* Criterion 4 */}
                                <div className="p-4 rounded-xl bg-slate-800 border border-slate-700/80 space-y-2">
                                    <div className="flex justify-between items-center">
                                        <label className="text-sm font-black text-white">4. الالتزام بالتعليمات والضوابط الإدارية</label>
                                        <span className="text-emerald-400 font-black text-lg">{incentiveForm.disciplineScore} / 25</span>
                                    </div>
                                    <input 
                                        type="range" min="0" max="25" step="1"
                                        value={incentiveForm.disciplineScore}
                                        onChange={(e) => setIncentiveForm(prev => ({ ...prev, disciplineScore: Number(e.target.value) }))}
                                        className="w-full accent-emerald-500 cursor-pointer"
                                    />
                                    <p className="text-xs text-slate-400 font-bold">السرية الإدارية وتطبيق توجيهات القسم و{entityNoun.headTitle} بدقة</p>
                                </div>
                            </div>

                            {/* Total Result Bar */}
                            <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 border border-emerald-500/40 flex flex-col sm:flex-row items-center justify-between gap-4">
                                <div>
                                    <span className="text-xs font-bold text-slate-400">الدرجة النهائية للحافز:</span>
                                    <div className="flex items-baseline gap-2">
                                        <span className="text-3xl font-black text-emerald-400">{incentiveTotal}</span>
                                        <span className="text-sm font-bold text-slate-400">من 100</span>
                                    </div>
                                </div>

                                <div>
                                    <span className="text-xs font-bold text-slate-400 block mb-1">الموقف والاستحقاق المقترح:</span>
                                    <span className={`px-4 py-2 rounded-xl text-sm font-black border inline-block ${getIncentiveStatusBadge(incentiveForm.incentiveStatus, incentiveTotal).color}`}>
                                        {getIncentiveStatusBadge(incentiveForm.incentiveStatus, incentiveTotal).text}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Notes & Justifications */}
                        <div>
                            <label className="block text-sm font-black text-slate-300 mb-2">ملاحظات ومبررات {entityNoun.headTitle} (اختياري)</label>
                            <textarea
                                rows={2}
                                value={incentiveForm.notes}
                                onChange={(e) => setIncentiveForm(prev => ({ ...prev, notes: e.target.value }))}
                                placeholder="أضف أي تفاصيل أو أسباب لزيادة أو حجب الحافز..."
                                className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-4 py-3 font-bold focus:border-emerald-500 outline-none"
                            ></textarea>
                        </div>

                        {/* Submit */}
                        <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                            <button
                                type="button"
                                onClick={() => setActiveSubTab('list')}
                                className="px-6 py-2.5 rounded-xl text-slate-400 hover:text-white font-bold"
                            >
                                إلغاء
                            </button>
                            <button
                                type="submit"
                                className="px-8 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black flex items-center gap-2 shadow-lg shadow-emerald-500/30 transition-transform active:scale-95"
                            >
                                <CheckCircle2 className="w-5 h-5" />
                                اعتماد وحفظ استمارة تقييم الحافز
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Sub-View: Form for Work Performance */}
            {activeSubTab === 'new_work' && (
                <div className="rounded-3xl p-6 sm:p-8 border shadow-xl bg-slate-900/90 border-slate-700 animate-in fade-in duration-300 no-print">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-6">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center font-black">
                                <Star className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="text-xl font-black text-white">استمارة تقييم أداء وعمل الموظف الدوري</h3>
                                <p className="text-xs text-slate-400 font-bold">تقييم الكفاءة والإنتاجية المهنية من 100 لتحديد العلاوات والترقيات</p>
                            </div>
                        </div>
                        <button onClick={() => setActiveSubTab('list')} className="text-slate-400 hover:text-white p-2">
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* Administrative Policy Banner */}
                    <div className="flex items-center gap-3 p-4 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-bold mb-6">
                        <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0" />
                        <span>
                            ضوابط إدارية ملزمة: كل مسؤول شعبة يقيّم موظفي شعبته حصراً ولا يمكنه تقييم نفسه؛ استمارة تقييم السادة مسؤولي الشعب والوكلاء محصورة بالسيد مدير القسم حصراً.
                        </span>
                    </div>

                    <form onSubmit={handleSaveWork} className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            {/* Select staff member */}
                            <div>
                                <label className="block text-sm font-black text-slate-300 mb-2">اسم الموظف المراد تقييمه *</label>
                                <select
                                    required
                                    value={workForm.staffName}
                                    onChange={(e) => {
                                        const selected = staffList.find(s => s.name === e.target.value);
                                        setWorkForm(prev => ({
                                            ...prev,
                                            staffName: e.target.value,
                                            staffId: selected ? String(selected.id) : ''
                                        }));
                                    }}
                                    className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-4 py-3 font-bold focus:border-cyan-500 outline-none"
                                >
                                    <option value="">-- اختر من كوادر {entityNoun.the} (الموظفين والوكيل) ({staffList.length}) --</option>
                                    {staffList.map((st) => {
                                        const isDeputy = st.role === 'deputy_branch_manager' || (st.position && st.position.includes('وكيل مسؤول'));
                                        return (
                                            <option key={st.id} value={st.name}>
                                                {st.name} {isDeputy ? '⭐️ (وكيل مسؤول الشعبة)' : `- (${st.jobTitle || st.position || 'موظف'})`}
                                            </option>
                                        );
                                    })}
                                </select>
                                {staffList.length === 0 ? (
                                    <p className="text-xs text-amber-400 mt-2 font-bold flex items-center gap-1.5">
                                        <AlertTriangle className="w-4 h-4 shrink-0" />
                                        لا يوجد موظفون إضافيون، أو أن الحساب هو {entityNoun.headTitle} ({entityNoun.headTitle} يُقيّم من قبل مدير القسم حصراً ولا يقيّم نفسه).
                                    </p>
                                ) : (
                                    <p className="text-xs text-slate-400 mt-1 font-semibold">
                                        {entityNoun.staffTitle} والوكيل المتاحون للتقييم ({staffList.length}) باستثناء {entityNoun.headTitle}.
                                    </p>
                                )}
                            </div>

                            {/* Evaluation Period */}
                            <div>
                                <label className="block text-sm font-black text-slate-300 mb-2">الفترة التقييمية *</label>
                                <input
                                    type="text"
                                    required
                                    value={workForm.evalPeriod}
                                    onChange={(e) => setWorkForm(prev => ({ ...prev, evalPeriod: e.target.value }))}
                                    placeholder="مثال: النصف الأول لعام 2026"
                                    className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-4 py-3 font-bold focus:border-cyan-500 outline-none"
                                />
                            </div>

                            {/* Evaluator name */}
                            <div>
                                <label className="block text-sm font-black text-slate-300 mb-2">المقيّم المعتمد ({entityNoun.headTitle} المباشر)</label>
                                <div className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-4 py-3 font-bold flex items-center justify-between">
                                    <span className="text-cyan-400 font-black">{profile?.name || currentHeadInfo.head}</span>
                                    <span className="text-xs bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 px-2 py-0.5 rounded font-mono">
                                        {currentHeadInfo.headTitle || entityNoun.headTitle}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Criteria Grid */}
                        <div className="bg-slate-800/50 p-6 rounded-2xl border border-slate-700/60 space-y-6">
                            <h4 className="text-base font-black text-cyan-400 flex items-center gap-2">
                                <Award className="w-5 h-5" />
                                معايير تقييم الأداء والعمل المهني (المجموع من 100)
                            </h4>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Criterion 1 */}
                                <div className="p-4 rounded-xl bg-slate-800 border border-slate-700/80 space-y-2">
                                    <div className="flex justify-between items-center">
                                        <label className="text-sm font-black text-white">1. الكفاءة الفنية ودقة إعداد المواقف والكتب</label>
                                        <span className="text-cyan-400 font-black text-lg">{workForm.technicalQualityScore} / 25</span>
                                    </div>
                                    <input 
                                        type="range" min="0" max="25" step="1"
                                        value={workForm.technicalQualityScore}
                                        onChange={(e) => setWorkForm(prev => ({ ...prev, technicalQualityScore: Number(e.target.value) }))}
                                        className="w-full accent-cyan-500 cursor-pointer"
                                    />
                                    <p className="text-xs text-slate-400 font-bold">جودة الصياغة، خلو التقارير من الأخطاء، والتمكن من اختصاص {entityNoun.the}</p>
                                </div>

                                {/* Criterion 2 */}
                                <div className="p-4 rounded-xl bg-slate-800 border border-slate-700/80 space-y-2">
                                    <div className="flex justify-between items-center">
                                        <label className="text-sm font-black text-white">2. الالتزام الوظيفي والبصمة والسلوك المهني</label>
                                        <span className="text-cyan-400 font-black text-lg">{workForm.attendanceDisciplineScore} / 25</span>
                                    </div>
                                    <input 
                                        type="range" min="0" max="25" step="1"
                                        value={workForm.attendanceDisciplineScore}
                                        onChange={(e) => setWorkForm(prev => ({ ...prev, attendanceDisciplineScore: Number(e.target.value) }))}
                                        className="w-full accent-cyan-500 cursor-pointer"
                                    />
                                    <p className="text-xs text-slate-400 font-bold">احترام أوقات العمل الرسمية وحسن التعامل مع الزملاء والمراجعين</p>
                                </div>

                                {/* Criterion 3 */}
                                <div className="p-4 rounded-xl bg-slate-800 border border-slate-700/80 space-y-2">
                                    <div className="flex justify-between items-center">
                                        <label className="text-sm font-black text-white">3. المبادرة وتحمل المسؤولية وحل المشكلات</label>
                                        <span className="text-cyan-400 font-black text-lg">{workForm.initiativeScore} / 25</span>
                                    </div>
                                    <input 
                                        type="range" min="0" max="25" step="1"
                                        value={workForm.initiativeScore}
                                        onChange={(e) => setWorkForm(prev => ({ ...prev, initiativeScore: Number(e.target.value) }))}
                                        className="w-full accent-cyan-500 cursor-pointer"
                                    />
                                    <p className="text-xs text-slate-400 font-bold">اقتراح حلول عملية لمعوقات العمل وتطوير آليات الإنجاز بـ{entityNoun.the}</p>
                                </div>

                                {/* Criterion 4 */}
                                <div className="p-4 rounded-xl bg-slate-800 border border-slate-700/80 space-y-2">
                                    <div className="flex justify-between items-center">
                                        <label className="text-sm font-black text-white">4. سرعة التجاوب والتطوير الذاتي ومواكبة البرامج</label>
                                        <span className="text-cyan-400 font-black text-lg">{workForm.responsivenessScore} / 25</span>
                                    </div>
                                    <input 
                                        type="range" min="0" max="25" step="1"
                                        value={workForm.responsivenessScore}
                                        onChange={(e) => setWorkForm(prev => ({ ...prev, responsivenessScore: Number(e.target.value) }))}
                                        className="w-full accent-cyan-500 cursor-pointer"
                                    />
                                    <p className="text-xs text-slate-400 font-bold">القدرة على استخدام النظام الإلكتروني وحفظ وأرشفة المعاملات</p>
                                </div>
                            </div>

                            {/* Total Result Bar */}
                            <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 border border-cyan-500/40 flex flex-col sm:flex-row items-center justify-between gap-4">
                                <div>
                                    <span className="text-xs font-bold text-slate-400">الدرجة الإجمالية للتقييم:</span>
                                    <div className="flex items-baseline gap-2">
                                        <span className="text-3xl font-black text-cyan-400">{workTotal}</span>
                                        <span className="text-sm font-bold text-slate-400">من 100</span>
                                    </div>
                                </div>

                                <div>
                                    <span className="text-xs font-bold text-slate-400 block mb-1">التقدير العام المستحق:</span>
                                    <span className={`px-4 py-2 rounded-xl text-base font-black border inline-block ${getWorkGrade(workTotal).color}`}>
                                        {getWorkGrade(workTotal).grade}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Qualitative Feedback */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <div>
                                <label className="block text-sm font-black text-slate-300 mb-2">أبرز نقاط القوة</label>
                                <textarea
                                    rows={2}
                                    value={workForm.strengths}
                                    onChange={(e) => setWorkForm(prev => ({ ...prev, strengths: e.target.value }))}
                                    placeholder="مثال: سرعة إعداد المواقف اليومية بدقة عالية"
                                    className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-4 py-3 font-bold focus:border-cyan-500 outline-none"
                                ></textarea>
                            </div>

                            <div>
                                <label className="block text-sm font-black text-slate-300 mb-2">الجوانب التي تحتاج إلى تطوير</label>
                                <textarea
                                    rows={2}
                                    value={workForm.improvementAreas}
                                    onChange={(e) => setWorkForm(prev => ({ ...prev, improvementAreas: e.target.value }))}
                                    placeholder="مثال: تعزيز المهارات في جداول إكسل المتقدمة"
                                    className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-4 py-3 font-bold focus:border-cyan-500 outline-none"
                                ></textarea>
                            </div>

                            <div>
                                <label className="block text-sm font-black text-slate-300 mb-2">التوصيات الإدارية</label>
                                <select
                                    value={workForm.recommendations}
                                    onChange={(e) => setWorkForm(prev => ({ ...prev, recommendations: e.target.value }))}
                                    className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-4 py-3 font-bold focus:border-cyan-500 outline-none"
                                >
                                    <option value="علاوة / ترقية سنوية مستحقة">علاوة / ترقية سنوية مستحقة</option>
                                    <option value="كتاب شكر وتقدير للجهود المتميزة">كتاب شكر وتقدير للجهود المتميزة</option>
                                    <option value="إشراك الموظف في دورات تطويرية تخصصية">إشراك الموظف في دورات تطويرية تخصصية</option>
                                    <option value="إنذار أو تنبيه لتحسين مستوى الأداء">إنذار أو تنبيه لتحسين مستوى الأداء</option>
                                    <option value="تثبيت على الملاك الدائم">تثبيت على الملاك الدائم</option>
                                </select>
                            </div>
                        </div>

                        {/* Submit */}
                        <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                            <button
                                type="button"
                                onClick={() => setActiveSubTab('list')}
                                className="px-6 py-2.5 rounded-xl text-slate-400 hover:text-white font-bold"
                            >
                                إلغاء
                            </button>
                            <button
                                type="submit"
                                className="px-8 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black flex items-center gap-2 shadow-lg shadow-cyan-500/30 transition-transform active:scale-95"
                            >
                                <CheckCircle2 className="w-5 h-5" />
                                اعتماد وحفظ استمارة تقييم العمل
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Sub-View: Evaluations Archive & Records List */}
            {activeSubTab === 'list' && (
                <div className="space-y-6">
                    {/* Filters bar */}
                    <div className="rounded-2xl p-4 border bg-slate-900/80 border-slate-800 flex flex-col md:flex-row items-center justify-between gap-4 no-print">
                        <div className="flex items-center gap-2 flex-wrap w-full md:w-auto">
                            <span className="text-xs font-bold text-slate-400 flex items-center gap-1">
                                <Filter className="w-3.5 h-3.5 text-amber-400" />
                                تصفية حسب:
                            </span>

                            {/* Type filter */}
                            <div className="flex bg-slate-800 p-1 rounded-xl border border-slate-700 text-xs font-bold">
                                <button
                                    onClick={() => setFilterType('all')}
                                    className={`px-3 py-1.5 rounded-lg transition-colors ${filterType === 'all' ? 'bg-amber-500 text-slate-950 font-black' : 'text-slate-300 hover:text-white'}`}
                                >
                                    الكل ({evaluations.length})
                                </button>
                                <button
                                    onClick={() => setFilterType('incentive')}
                                    className={`px-3 py-1.5 rounded-lg transition-colors ${filterType === 'incentive' ? 'bg-emerald-500 text-slate-950 font-black' : 'text-slate-300 hover:text-white'}`}
                                >
                                    الحافز ({evaluations.filter(e => e.type === 'incentive').length})
                                </button>
                                <button
                                    onClick={() => setFilterType('work')}
                                    className={`px-3 py-1.5 rounded-lg transition-colors ${filterType === 'work' ? 'bg-cyan-500 text-slate-950 font-black' : 'text-slate-300 hover:text-white'}`}
                                >
                                    العمل والأداء ({evaluations.filter(e => e.type === 'work').length})
                                </button>
                            </div>

                            {/* Department filter (performance hub) */}
                            {performanceHubMode && (
                                <select
                                    value={filterDept}
                                    onChange={(e) => setFilterDept(e.target.value)}
                                    className="bg-slate-800 border border-amber-500/40 text-amber-200 rounded-xl px-3 py-2 text-xs font-bold outline-none"
                                >
                                    <option value="all">كافة الشعب والوحدات ({sourceDepartments.length})</option>
                                    {sourceDepartments.map(d => (
                                        <option key={d} value={d}>{d}</option>
                                    ))}
                                </select>
                            )}

                            {/* Staff filter */}
                            {!performanceHubMode && <select
                                value={filterStaff}
                                onChange={(e) => setFilterStaff(e.target.value)}
                                className="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-xs font-bold outline-none"
                            >
                                <option value="all">كافة كوادر {entityNoun.the} (الموظفين والوكيل) ({staffList.length})</option>
                                {staffList.map(st => {
                                    const isDeputy = st.role === 'deputy_branch_manager' || (st.position && st.position.includes('وكيل مسؤول'));
                                    return (
                                        <option key={st.id} value={st.name}>
                                            {st.name} {isDeputy ? '⭐️ (وكيل مسؤول الشعبة)' : ''}
                                        </option>
                                    );
                                })}
                            </select>}
                        </div>

                        {/* Search input */}
                        <div className="relative w-full md:w-72">
                            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="بحث باسم الموظف أو الفترة..."
                                className="w-full bg-slate-800 border border-slate-700 rounded-xl pr-9 pl-4 py-2 text-xs text-white placeholder-slate-500 font-bold focus:border-amber-500 outline-none"
                            />
                        </div>
                    </div>

                    {/* Employee Self-View Information Banner */}
                    {isEmployeeSelfView && (
                        <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex items-center gap-3 text-indigo-300 text-xs sm:text-sm font-bold">
                            <ShieldCheck className="w-5 h-5 text-indigo-400 shrink-0" />
                            <span>
                                أهلاً بك زميلنا ({profile?.name || user?.displayName}). تستعرض هنا استمارات تقييمك الرسمية المعتمدة من قبل مسؤول {entityNoun.the} المباشر ({currentHeadInfo.head}) حصراً.
                            </span>
                        </div>
                    )}

                    {/* Records Table */}
                    {loading ? (
                        <div className="p-12 text-center text-slate-400 font-bold flex flex-col items-center justify-center gap-3">
                            <div className="animate-spin rounded-full h-8 w-8 border-2 border-amber-500 border-t-transparent"></div>
                            <span>جاري تحميل سجلات التقييم...</span>
                        </div>
                    ) : filteredEvaluations.length === 0 ? (
                        <div className="p-12 rounded-3xl border border-slate-800 bg-slate-900/60 text-center space-y-4">
                            <div className="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-400 flex items-center justify-center mx-auto border border-amber-500/20">
                                <Award className="w-8 h-8" />
                            </div>
                            <h3 className="text-lg font-black text-white">لا توجد تقييمات محفوظة تطابق خيارات البحث</h3>
                            <p className="text-sm font-semibold text-slate-400 max-w-md mx-auto">
                                {isEmployeeSelfView
                                    ? `لم يتم إدراج تقييم معتمد لك حتى الآن من قبل مسؤول ${entityNoun.the} المباشر (${currentHeadInfo.head}).`
                                    : canEvaluateStaff
                                        ? `يمكنك البدء بإضافة تقييم حافز شهري أو تقييم عمل لأي موظف في ${departmentName} عبر الأزرار في الأعلى.`
                                        : `استمارات تقييم موظفي ${departmentName} تصدر حصراً بتوقيع واعتماد ${entityNoun.headTitle} المباشر (${currentHeadInfo.head}).`}
                            </p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {filteredEvaluations.map((ev) => {
                                const isIncentive = ev.type === 'incentive';
                                return (
                                    <div 
                                        key={ev.id}
                                        className="rounded-2xl p-5 border bg-slate-900/80 border-slate-800 hover:border-slate-700 transition-all flex flex-col justify-between shadow-lg relative overflow-hidden group"
                                    >
                                        <div className="space-y-4">
                                            {/* Badge and Date */}
                                            <div className="flex items-center justify-between">
                                                <span className={`px-2.5 py-1 rounded-lg text-xs font-black border flex items-center gap-1.5 ${
                                                    isIncentive 
                                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400' 
                                                    : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400'
                                                }`}>
                                                    {isIncentive ? <Sparkles className="w-3.5 h-3.5" /> : <Star className="w-3.5 h-3.5" />}
                                                    {isIncentive ? 'تقييم حافز' : 'تقييم عمل'}
                                                </span>
                                                <span className="text-xs font-bold text-slate-500">{ev.dateFormatted || ev.period}</span>
                                            </div>

                                            {(performanceHubMode || ev.copyToPerformanceUnit) && (
                                                <div className="flex items-center justify-between gap-2 text-[10px] font-black">
                                                    {performanceHubMode && (
                                                        <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 flex items-center gap-1">
                                                            <Building2 className="w-3 h-3" /> {ev.departmentName}
                                                        </span>
                                                    )}
                                                    {ev.copyToPerformanceUnit && (
                                                        <span className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-center gap-1">
                                                            <ShieldCheck className="w-3 h-3" /> نسخة لدى وحدة تقييم الأداء
                                                        </span>
                                                    )}
                                                </div>
                                            )}

                                            {/* Staff info */}
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300 font-black text-xs">
                                                        <User className="w-4 h-4 text-amber-400" />
                                                    </div>
                                                    <div>
                                                        <h4 className="text-base font-black text-white group-hover:text-amber-400 transition-colors">
                                                            {ev.staffName}
                                                        </h4>
                                                        <p className="text-xs text-slate-400 font-bold">{ev.period}</p>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Score Result */}
                                            <div className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/60 space-y-3">
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <span className="text-[11px] font-bold text-slate-400 block">الدرجة الممنوحة:</span>
                                                        <div className="flex items-baseline gap-1">
                                                            <span className="text-2xl font-black text-white">{ev.totalScore}</span>
                                                            <span className="text-xs font-bold text-slate-400">/ 100</span>
                                                        </div>
                                                    </div>
                                                    <div className="text-left">
                                                        <span className="text-[11px] font-bold text-slate-400 block">النتيجة المعتمدة:</span>
                                                        {isIncentive ? (
                                                            <span className={`px-2 py-0.5 rounded text-xs font-black border ${getIncentiveStatusBadge(ev.incentiveStatus, ev.totalScore).color}`}>
                                                                {getIncentiveStatusBadge(ev.incentiveStatus, ev.totalScore).text}
                                                            </span>
                                                        ) : (
                                                            <span className={`px-2 py-0.5 rounded text-xs font-black border ${getWorkGrade(ev.totalScore).color}`}>
                                                                {ev.grade || getWorkGrade(ev.totalScore).grade}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* تفصيل الدرجة الشفاف حسب القوانين والمعايير المعتمدة (4 معايير × 25 = 100) */}
                                                {ev.scores && (
                                                    <div className="pt-2.5 border-t border-slate-700/60 space-y-1.5">
                                                        <div className="text-[10px] font-black text-slate-400">تفصيل الدرجة حسب المعايير المعتمدة (من 25 لكل معيار):</div>
                                                        {(isIncentive
                                                            ? [
                                                                { label: 'الدوام والانضباط', val: Number(ev.scores.attendance ?? 0) },
                                                                { label: 'سرعة ودقة الإنجاز', val: Number(ev.scores.completion ?? 0) },
                                                                { label: 'التعاون والجهد الإضافي', val: Number(ev.scores.cooperation ?? 0) },
                                                                { label: 'الالتزام بالتعليمات', val: Number(ev.scores.discipline ?? 0) },
                                                            ]
                                                            : [
                                                                { label: 'جودة العمل والمواقف', val: Number(ev.scores.technicalQuality ?? 0) },
                                                                { label: 'البصمة والسلوك المهني', val: Number(ev.scores.attendanceDiscipline ?? 0) },
                                                                { label: 'المبادرة والمسؤولية', val: Number(ev.scores.initiative ?? 0) },
                                                                { label: 'التجاوب والتطوير', val: Number(ev.scores.responsiveness ?? 0) },
                                                            ]
                                                        ).map((c) => {
                                                            const pct = Math.max(0, Math.min(100, Math.round((c.val / 25) * 100)));
                                                            return (
                                                                <div key={c.label} className="space-y-0.5">
                                                                    <div className="flex items-center justify-between text-[10px] font-bold">
                                                                        <span className="text-slate-300">{c.label}</span>
                                                                        <span className="font-mono font-black text-amber-300">{c.val} / 25</span>
                                                                    </div>
                                                                    <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
                                                                        <div
                                                                            className={`h-full rounded-full ${pct >= 80 ? 'bg-emerald-500' : pct >= 60 ? 'bg-amber-500' : 'bg-rose-500'}`}
                                                                            style={{ width: `${pct}%` }}
                                                                        />
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Notes / Evaluator */}
                                            {ev.notes && (
                                                <p className="text-xs text-slate-300 line-clamp-2 bg-slate-800/30 p-2.5 rounded-lg border border-slate-800">
                                                    &ldquo;{ev.notes}&rdquo;
                                                </p>
                                            )}

                                            <div className="text-xs text-slate-400 font-bold flex items-center justify-between border-t border-slate-800/80 pt-2">
                                                <span>المقيّم: {ev.evaluatorName || currentHeadInfo.head}</span>
                                                <span className="text-slate-500">({ev.evaluatorRole || currentHeadInfo.headTitle || entityNoun.headTitle})</span>
                                            </div>
                                        </div>

                                        {/* Actions */}
                                        <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-800">
                                            <button
                                                onClick={() => triggerPrint(ev)}
                                                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
                                            >
                                                <Printer className="w-3.5 h-3.5 text-amber-400" />
                                                طباعة الاستمارة
                                            </button>

                                            {canEvaluateStaff && (
                                                <button
                                                    onClick={() => handleDelete(ev.id, ev.staffName)}
                                                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                                                    title="حذف التقييم"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* Official Print Modal / Printable View */}
            {selectedEval && (
                <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 print:p-0 print:bg-white print:static">
                    <div className="bg-white text-slate-900 rounded-3xl max-w-2xl w-full p-8 shadow-2xl space-y-6 print:shadow-none print:p-4 print:max-w-none print:w-full">
                        {/* Header Official Letterhead */}
                        <div className="flex items-center justify-between border-b-2 border-slate-900 pb-4">
                            <div className="text-right">
                                <h4 className="text-sm font-black text-slate-900">جمهورية العراق</h4>
                                <h4 className="text-sm font-black text-slate-900">وزارة النفط - شركة توزيع المنتجات النفطية</h4>
                                <h4 className="text-xs font-bold text-slate-700">قسم التنسيق والمتابعة المركزي</h4>
                                <h4 className="text-xs font-black text-slate-900 mt-1">{selectedEval.departmentName || departmentName}</h4>
                            </div>
                            <div className="w-16 h-16 rounded-full border-2 border-slate-900 flex items-center justify-center font-black text-xs text-center p-1">
                                شعار الشركة
                            </div>
                            <div className="text-left text-xs font-bold text-slate-700">
                                <div>التاريخ: {selectedEval.dateFormatted || new Date().toLocaleDateString('ar-IQ')}</div>
                                <div>الاستمارة: {selectedEval.type === 'incentive' ? 'حافز شهري' : 'أداء مهني'}</div>
                            </div>
                        </div>

                        {/* Title */}
                        <div className="text-center space-y-1">
                            <h3 className="text-xl font-black underline decoration-2 underline-offset-4">
                                {selectedEval.type === 'incentive' ? 'استمارة تقييم الحافز الشهري' : 'استمارة تقييم الأداء والعمل الدوري'}
                            </h3>
                            <p className="text-xs font-bold text-slate-600">الفترة: {selectedEval.period}</p>
                        </div>

                        {/* Employee details */}
                        <div className="bg-slate-100 p-4 rounded-xl border border-slate-300 grid grid-cols-2 gap-4 text-sm font-bold">
                            <div>اسم الموظف: <span className="font-black text-slate-900">{selectedEval.staffName}</span></div>
                            <div>{getEntityNoun(selectedEval.departmentName || departmentName).the} التابع لها: <span className="font-black text-slate-900">{selectedEval.departmentName || departmentName}</span></div>
                            <div>المقيّم: <span className="font-black text-slate-900">{selectedEval.evaluatorName || currentHeadInfo.head}</span></div>
                            <div>الصفة: <span className="font-black text-slate-900">{selectedEval.evaluatorRole || entityNoun.headTitle}</span></div>
                        </div>

                        {/* Detailed Scores */}
                        <div className="space-y-2">
                            <h4 className="font-black text-sm border-b pb-1">تفاصيل الدرجات الممنوحة:</h4>
                            {selectedEval.type === 'incentive' ? (
                                <table className="w-full text-xs text-right border-collapse border border-slate-300">
                                    <thead>
                                        <tr className="bg-slate-200">
                                            <th className="border border-slate-300 p-2">المعيار</th>
                                            <th className="border border-slate-300 p-2 w-28 text-center">الدرجة القصوى</th>
                                            <th className="border border-slate-300 p-2 w-28 text-center">الدرجة الممنوحة</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr>
                                            <td className="border border-slate-300 p-2 font-bold">1. الالتزام بالدوام الرسمي والانضباط</td>
                                            <td className="border border-slate-300 p-2 text-center">25</td>
                                            <td className="border border-slate-300 p-2 text-center font-black">{selectedEval.scores?.attendance || 25}</td>
                                        </tr>
                                        <tr>
                                            <td className="border border-slate-300 p-2 font-bold">2. سرعة وجودة إنجاز المعاملات والبريد</td>
                                            <td className="border border-slate-300 p-2 text-center">25</td>
                                            <td className="border border-slate-300 p-2 text-center font-black">{selectedEval.scores?.completion || 25}</td>
                                        </tr>
                                        <tr>
                                            <td className="border border-slate-300 p-2 font-bold">3. التعاون وروح الفريق والجهد الإضافي</td>
                                            <td className="border border-slate-300 p-2 text-center">25</td>
                                            <td className="border border-slate-300 p-2 text-center font-black">{selectedEval.scores?.cooperation || 25}</td>
                                        </tr>
                                        <tr>
                                            <td className="border border-slate-300 p-2 font-bold">4. الالتزام بالتعليمات والسرية المهنية</td>
                                            <td className="border border-slate-300 p-2 text-center">25</td>
                                            <td className="border border-slate-300 p-2 text-center font-black">{selectedEval.scores?.discipline || 25}</td>
                                        </tr>
                                        <tr className="bg-slate-100 font-black">
                                            <td className="border border-slate-300 p-2">المجموع الكلي</td>
                                            <td className="border border-slate-300 p-2 text-center">100</td>
                                            <td className="border border-slate-300 p-2 text-center text-sm">{selectedEval.totalScore}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            ) : (
                                <table className="w-full text-xs text-right border-collapse border border-slate-300">
                                    <thead>
                                        <tr className="bg-slate-200">
                                            <th className="border border-slate-300 p-2">المعيار المهني</th>
                                            <th className="border border-slate-300 p-2 w-28 text-center">الدرجة القصوى</th>
                                            <th className="border border-slate-300 p-2 w-28 text-center">الدرجة الممنوحة</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr>
                                            <td className="border border-slate-300 p-2 font-bold">1. الكفاءة الفنية وإعداد المواقف والتقارير</td>
                                            <td className="border border-slate-300 p-2 text-center">25</td>
                                            <td className="border border-slate-300 p-2 text-center font-black">{selectedEval.scores?.technicalQuality || 25}</td>
                                        </tr>
                                        <tr>
                                            <td className="border border-slate-300 p-2 font-bold">2. الالتزام الوظيفي والبصمة والسلوك المهني</td>
                                            <td className="border border-slate-300 p-2 text-center">25</td>
                                            <td className="border border-slate-300 p-2 text-center font-black">{selectedEval.scores?.attendanceDiscipline || 25}</td>
                                        </tr>
                                        <tr>
                                            <td className="border border-slate-300 p-2 font-bold">3. المبادرة وتحمل المسؤولية وحل المشكلات</td>
                                            <td className="border border-slate-300 p-2 text-center">25</td>
                                            <td className="border border-slate-300 p-2 text-center font-black">{selectedEval.scores?.initiative || 25}</td>
                                        </tr>
                                        <tr>
                                            <td className="border border-slate-300 p-2 font-bold">4. سرعة التجاوب والتطوير الذاتي ومواكبة البرامج</td>
                                            <td className="border border-slate-300 p-2 text-center">25</td>
                                            <td className="border border-slate-300 p-2 text-center font-black">{selectedEval.scores?.responsiveness || 25}</td>
                                        </tr>
                                        <tr className="bg-slate-100 font-black">
                                            <td className="border border-slate-300 p-2">المجموع الكلي والتقدير</td>
                                            <td className="border border-slate-300 p-2 text-center">100</td>
                                            <td className="border border-slate-300 p-2 text-center text-sm">{selectedEval.totalScore} ({selectedEval.grade})</td>
                                        </tr>
                                    </tbody>
                                </table>
                            )}
                        </div>

                        {/* Final Decision / Recommendation */}
                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-300 space-y-1">
                            <span className="text-xs font-bold text-slate-500">القرار والتوصية المعتمدة:</span>
                            <p className="text-sm font-black text-slate-900">
                                {selectedEval.type === 'incentive' 
                                    ? getIncentiveStatusBadge(selectedEval.incentiveStatus, selectedEval.totalScore).text
                                    : (selectedEval.recommendations || 'علاوة وترقية مستحقة')}
                            </p>
                            {selectedEval.notes && (
                                <p className="text-xs text-slate-700 mt-2 font-semibold">ملاحظات: {selectedEval.notes}</p>
                            )}
                        </div>

                        {/* Signatures */}
                        <div className="pt-8 flex justify-between items-center text-center text-xs font-black">
                            <div>
                                <p>الموظف المقيَّم</p>
                                <p className="mt-8 text-slate-600 font-bold">{selectedEval.staffName}</p>
                            </div>
                            <div>
                                <p>{entityNoun.headTitle}</p>
                                <p className="mt-8 text-slate-900 font-black">{selectedEval.evaluatorName || currentHeadInfo.head}</p>
                            </div>
                            <div>
                                <p>مدير قسم التنسيق والمتابعة المركزي</p>
                                <p className="mt-8 text-slate-900 font-black">علي صباح حسن</p>
                            </div>
                        </div>
                        {selectedEval.copyToPerformanceUnit && (
                            <p className="text-[10px] font-bold text-slate-500 text-center border-t pt-2">
                                نسخة منه إلى: وحدة تقييم الأداء — للحفظ والمتابعة
                            </p>
                        )}

                        {/* Modal Action Buttons */}
                        <div className="no-print pt-4 border-t flex justify-end gap-3">
                            <button
                                onClick={() => setSelectedEval(null)}
                                className="px-5 py-2 rounded-xl text-slate-600 hover:text-slate-900 font-bold text-sm"
                            >
                                إغلاق
                            </button>
                            <button
                                onClick={() => window.print()}
                                className="px-6 py-2.5 rounded-xl bg-slate-900 text-white font-black text-sm flex items-center gap-2 hover:bg-slate-800"
                            >
                                <Printer className="w-4 h-4" />
                                طباعة الاستمارة الآن
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
