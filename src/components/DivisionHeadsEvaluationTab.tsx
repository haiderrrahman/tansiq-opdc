"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, deleteDoc, doc } from 'firebase/firestore';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { soundEffects } from '@/lib/soundEffects';
import { logActivity } from '@/lib/activityLog';
import { listenQualityStaffRoster, readStaffCache, getDivisionManagerFromRoster, formatTripleHeadName } from '@/lib/qualityRoster';
import { 
    Award, Star, CheckCircle, Trash2, Calendar, FileText, 
    Printer, TrendingUp, ShieldCheck, ChevronDown, 
    User, Sparkles, AlertTriangle
} from 'lucide-react';

export interface Evaluatee {
    id: string;
    name: string;
    position: string;
    department: string;
    type: 'deputy' | 'division_head' | 'unit_head';
    userId?: string;
}

export interface DivisionTargetConfig {
    id: string;
    defaultName: string;
    defaultPosition: string;
    department: string;
    type: 'deputy' | 'division_head' | 'unit_head';
    aliases: string[];
}

export const DIVISION_CONFIGS: DivisionTargetConfig[] = [
    {
        id: 'mohammed_mohsin',
        defaultName: 'محمد محسن هاشم',
        defaultPosition: 'وكيل مدير قسم أول / مسؤول شعبة الفرات الأوسط',
        department: 'شعبة متابعة فروع الفرات الأوسط',
        type: 'deputy',
        aliases: ['الفرات الأوسط', 'الفرات الاوسط', 'فروع الفرات الأوسط', 'فروع الفرات الاوسط', 'شعبة الفرات الأوسط']
    },
    {
        id: 'hazim_aamir',
        defaultName: 'حازم عامر جعفر',
        defaultPosition: 'وكيل مدير قسم ثاني / مسؤول شعبة المتابعة المركزية',
        department: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
        type: 'deputy',
        aliases: ['المتابعة المركزية', 'المركزية', 'مقر الشركة وهيأة توزيع بغداد', 'شعبة المتابعة المركزية']
    },
    {
        id: 'manar_yahya',
        defaultName: 'منار يحيى كاظم',
        defaultPosition: 'مسؤول شعبة الإدارة والحاسبة',
        department: 'الإدارة والحاسبة',
        type: 'division_head',
        aliases: ['الإدارة والحاسبة', 'الادارة والحاسبة', 'الإدارة', 'الادارة', 'شعبة الإدارة والحاسبة']
    },
    {
        id: 'mohammed_ahmed_kadhim',
        defaultName: 'محمد أحمد كاظم',
        defaultPosition: 'مسؤول شعبة متابعة الحوضيات',
        department: 'شعبة متابعة الحوضيات',
        type: 'division_head',
        aliases: ['الحوضيات', 'متابعة الحوضيات', 'شعبة متابعة الحوضيات']
    },
    {
        id: 'yasser_mahdi',
        defaultName: 'ياسر مهدي صادق',
        defaultPosition: 'مسؤول شعبة النقل الأهلي',
        department: 'شعبة متابعة النقل الأهلي',
        type: 'division_head',
        aliases: ['النقل الأهلي', 'النقل الاهلي', 'متابعة النقل الأهلي', 'شعبة متابعة النقل الأهلي']
    },
    {
        id: 'haider_rahman',
        defaultName: 'حيدر رحمن خليف',
        defaultPosition: 'مسؤول شعبة المتابعة اللوجستية',
        department: 'شعبة المتابعة اللوجستية',
        type: 'division_head',
        aliases: ['اللوجستية', 'المتابعة اللوجستية', 'شعبة المتابعة اللوجستية', 'الشعبة اللوجستية']
    },
    {
        id: 'mohammed_ridha',
        defaultName: 'محمد رضى فاضل',
        defaultPosition: 'مسؤول شعبة متابعة المنطقة الجنوبية وفرع واسط',
        department: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
        type: 'division_head',
        aliases: ['المنطقة الجنوبية', 'الجنوبية', 'الجنوبية وفرع واسط', 'شعبة متابعة المنطقة الجنوبية']
    },
    {
        id: 'ali_jabbar',
        defaultName: 'علي جبار سلمان',
        defaultPosition: 'مسؤول شعبة متابعة المنطقة الغربية وفرع كركوك وديالى',
        department: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
        type: 'division_head',
        aliases: ['المنطقة الغربية', 'الغربية', 'الغربية وكركوك', 'شعبة متابعة المنطقة الغربية']
    },
    {
        id: 'bushra_tahir',
        defaultName: 'بشرى طاهر عبدالله',
        defaultPosition: 'مسؤول وحدة الجودة وتقييم الأداء المؤسسي',
        department: 'وحدة الجودة وتقييم الأداء المؤسسي',
        type: 'unit_head',
        aliases: ['الجودة', 'تقييم الأداء', 'الجودة وتقييم الأداء المؤسسي', 'وحدة الجودة وتقييم الأداء المؤسسي']
    }
];

export const EVALUATEES_LIST: Evaluatee[] = DIVISION_CONFIGS.map(c => ({
    id: c.id,
    name: c.defaultName,
    position: c.defaultPosition,
    department: c.department,
    type: c.type
}));

export default function DivisionHeadsEvaluationTab() {
    const { user, profile } = useAuth() as any;
    const [evaluations, setEvaluations] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [liveUsers, setLiveUsers] = useState<any[]>(() => readStaffCache());
    const [orgChartData, setOrgChartData] = useState<any>(null);

    // مزامنة حية ومباشرة مع جدول الملاك الرسمي في وحدة الجودة (users_login + quality_roster_hub) والهيكلية التنظيمية
    useEffect(() => {
        const unsubRoster = listenQualityStaffRoster((_canonical, mergedRaw) => {
            setLiveUsers(mergedRaw);
        });

        const unsubOrg = onSnapshot(doc(db, 'system_settings', 'org_chart'), (snapshot) => {
            if (snapshot.exists()) {
                setOrgChartData(snapshot.data());
            }
        }, (err) => {
            console.warn("Org chart sync warning in evaluation:", err);
        });

        return () => {
            unsubRoster();
            unsubOrg();
        };
    }, []);

    // الحساب الديناميكي لمسؤولي الشعب والوكلاء المتزامن فورياً مع جدول الملاك الرسمي في وحدة الجودة
    const dynamicEvaluatees: Evaluatee[] = useMemo(() => {
        const activeStaff = liveUsers.filter(u => u.isActive !== false && u.status !== 'منقول');
        const branches = Array.isArray(orgChartData?.branches) ? orgChartData.branches : [];
        const verticalUnits = Array.isArray(orgChartData?.verticalUnits) ? orgChartData.verticalUnits : (orgChartData?.verticalUnit ? [orgChartData.verticalUnit] : []);

        return DIVISION_CONFIGS.map((div) => {
            // 1. استخراج المسؤول مباشرة من جدول ملاك وحدة الجودة (المصدر الرسمي الأول)
            const rosterMgr = div.type !== 'deputy' ? getDivisionManagerFromRoster(div.department, activeStaff) : null;
            if (rosterMgr && rosterMgr.name && rosterMgr.name !== 'بدون مسؤول') {
                return {
                    id: div.id,
                    name: formatTripleHeadName(rosterMgr.name),
                    position: div.defaultPosition,
                    department: div.department,
                    type: div.type
                };
            }

            // 2. فحص المستخدمين النشطين (خصوصاً الوكلاء أو المسميات الخاصة)
            const matchedUser = activeStaff.find((u) => {
                const uDept = String(u.department || u.workplace || '').trim();
                const uPos = String(u.position || u.jobTitle || '').trim();
                const matchesDept = div.aliases.some(alias => uDept.includes(alias));
                const isLeader = div.type === 'deputy'
                    ? (u.role === 'deputy_manager_1' || u.role === 'deputy_manager_2' || uPos.includes('وكيل مدير'))
                    : (u.role === 'branch_manager' || uPos.includes('مسؤول شعبة') || uPos.includes('مسؤول الشعبة') || uPos.includes('مسؤول وحدة'));
                return matchesDept && isLeader;
            });

            if (matchedUser) {
                return {
                    id: div.id,
                    userId: matchedUser.uid || matchedUser.id,
                    name: formatTripleHeadName((matchedUser.name || matchedUser.displayName || div.defaultName).trim()),
                    position: (matchedUser.position || matchedUser.jobTitle || div.defaultPosition).trim(),
                    department: div.department,
                    type: div.type
                };
            }

            // 3. فحص فروع ووحدات الهيكلية التنظيمية orgChartData (branches + verticalUnits)
            const matchedBranch = [...branches, ...verticalUnits].find((b: any) => {
                const bName = String(b?.name || '').trim();
                return div.aliases.some(alias => bName.includes(alias));
            });
            if (matchedBranch?.head) {
                const cleanHead = formatTripleHeadName(String(matchedBranch.head).replace(/^(السيد\/ة|السيد|السيدة)\s+/, '').trim());
                if (cleanHead && cleanHead !== 'بدون مسؤول') {
                    return {
                        id: div.id,
                        name: cleanHead,
                        position: div.defaultPosition,
                        department: div.department,
                        type: div.type
                    };
                }
            }

            // 4. الافتراضي المعتمد
            return {
                id: div.id,
                name: formatTripleHeadName(div.defaultName),
                position: div.defaultPosition,
                department: div.department,
                type: div.type
            };
        });
    }, [liveUsers, orgChartData]);

    const currentUserName = useMemo(() => {
        return (profile?.name || user?.displayName || '').trim();
    }, [profile, user]);

    // مسؤولو الشعب والوكلاء المؤهلون للتقييم: استبعاد المستخدم الحالي قطعياً حتى لا يقيم نفسه أبداً
    // القاعدة: مسؤول الشعبة لا يقيم نفسه، ومدير القسم هو الوحيد الذي يقيم مسؤول الشعبة
    const availableEvaluatees = useMemo(() => {
        return dynamicEvaluatees.filter(e => {
            const eName = (e.name || '').trim();
            if (currentUserName && (eName.includes(currentUserName) || currentUserName.includes(eName))) {
                return false;
            }
            return true;
        });
    }, [dynamicEvaluatees, currentUserName]);

    // Selected evaluatee for new evaluation
    const [selectedEvaluateeId, setSelectedEvaluateeId] = useState<string>('');

    useEffect(() => {
        if (availableEvaluatees.length > 0) {
            if (!selectedEvaluateeId || !availableEvaluatees.some(e => e.id === selectedEvaluateeId)) {
                setSelectedEvaluateeId(availableEvaluatees[0].id);
            }
        }
    }, [availableEvaluatees, selectedEvaluateeId]);

    const [evalPeriod, setEvalPeriod] = useState<string>('تقييم دوري 2026');

    // 4 Criteria Scores (0 to 25 each, totaling 100)
    const [scoreMailSpeed, setScoreMailSpeed] = useState<number>(23);
    const [scoreReportsAccuracy, setScoreReportsAccuracy] = useState<number>(24);
    const [scoreTeamDiscipline, setScoreTeamDiscipline] = useState<number>(24);
    const [scoreInitiative, setScoreInitiative] = useState<number>(23);
    const [notes, setNotes] = useState<string>('أداء متميز في إدارة مهام الشعبة وتنفيذ توجيهات القسم بدقة وسرعة.');
    const [saving, setSaving] = useState(false);

    // Filter/Print state
    const [filterEvaluatee, setFilterEvaluatee] = useState<string>('all');
    const [printingDoc, setPrintingDoc] = useState<any | null>(null);

    // تقييم مسؤولي الشعب والوكلاء محصور بالسيد مدير القسم حصراً (علي صباح حسن)
    const isDepartmentManagerStrict = useMemo(() => {
        const role = (profile?.role || user?.role || '').toLowerCase().trim();
        const name = (profile?.name || user?.displayName || '').trim();

        // إذا كان المستخدم مسؤول شعبة أو وكيل شعبة، فلا يحق له تقييم مسؤولي الشعب نهائياً
        if (role === 'branch_manager' || role.includes('deputy') || (profile?.position && profile.position.includes('مسؤول شعبة'))) {
            return false;
        }

        return ['admin', 'programmer', 'developer', 'department_manager', 'director', 'مدير قسم', 'مدير القسم'].includes(role) ||
               name.includes('علي صباح');
    }, [profile, user]);

    useEffect(() => {
        const q = query(collection(db, 'division_heads_evaluations'), orderBy('timestamp', 'desc'));
        const unsub = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
            setEvaluations(data);
            setLoading(false);
        }, (err) => {
            console.error(err);
            setLoading(false);
        });
        return () => unsub();
    }, []);

    const totalScore = Number(scoreMailSpeed || 0) + Number(scoreReportsAccuracy || 0) + Number(scoreTeamDiscipline || 0) + Number(scoreInitiative || 0);

    const getGradeLevel = (score: number) => {
        if (score >= 90) return { label: 'ممتاز', color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/30' };
        if (score >= 80) return { label: 'جيد جداً', color: 'text-cyan-500 bg-cyan-500/10 border-cyan-500/30' };
        if (score >= 70) return { label: 'جيد', color: 'text-amber-500 bg-amber-500/10 border-amber-500/30' };
        if (score >= 60) return { label: 'متوسط', color: 'text-orange-500 bg-orange-500/10 border-orange-500/30' };
        return { label: 'يحتاج متابعة وتطوير', color: 'text-rose-500 bg-rose-500/10 border-rose-500/30' };
    };

    const handleSaveEvaluation = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isDepartmentManagerStrict) {
            globalShowAlert('عذراً، صلاحية تقييم مسؤولي الشعب والوكلاء محصورة بالسيد مدير قسم التنسيق والمتابعة المركزي حصراً.', 'error');
            return;
        }

        const target = dynamicEvaluatees.find(e => e.id === selectedEvaluateeId) || EVALUATEES_LIST.find(e => e.id === selectedEvaluateeId);
        if (!target) return;

        // فحص قطعي: لا يمكن لأي مسؤول شعبة أو وكيل تقييم نفسه نهائياً
        if (currentUserName && (target.name.includes(currentUserName) || currentUserName.includes(target.name))) {
            globalShowAlert('عذراً، لا يمكن لمسؤول الشعبة أو الوكيل تقييم نفسه إطلاقاً؛ تقييم مسؤولي الشعب محصور بالسيد مدير القسم حصراً.', 'error');
            return;
        }

        setSaving(true);
        try {
            const grade = getGradeLevel(totalScore).label;
            const evalRecord = {
                evaluateeId: target.id,
                evaluateeName: target.name,
                evaluateePosition: target.position,
                evaluateeDepartment: target.department,
                evaluateeType: target.type,
                period: evalPeriod,
                scoreMailSpeed: Number(scoreMailSpeed),
                scoreReportsAccuracy: Number(scoreReportsAccuracy),
                scoreTeamDiscipline: Number(scoreTeamDiscipline),
                scoreInitiative: Number(scoreInitiative),
                totalScore: Number(totalScore),
                grade: grade,
                notes: notes,
                evaluatorName: 'علي صباح حسن',
                evaluatorPosition: 'مدير قسم التنسيق والمتابعة المركزي',
                evaluatorRole: 'department_manager',
                copyToPerformanceUnit: true,
                performanceUnitReceivedAt: new Date().toISOString(),
                officialCopyNotice: 'نسخة رسمية مودعة ومحفوظة لدى وحدة تقييم الأداء والجودة المؤسسية بتوقيع مدير القسم',
                timestamp: serverTimestamp(),
                createdAt: new Date().toISOString()
            };

            await addDoc(collection(db, 'division_heads_evaluations'), evalRecord);
            try {
                await logActivity(
                    profile || user,
                    'اعتماد تقييم مسؤول شعبة / وكيل',
                    `تم تثبيت تقييم (${target.name} — ${target.department}) للفترة (${evalPeriod}) بدرجة (${totalScore}/100) بتقدير: ${grade}`,
                    { department: target.department, targetName: target.name, score: totalScore }
                );
            } catch {}
            soundEffects.playSuccessChime();
            globalShowAlert(`تم تثبيت تقييم (${target.name}) بنجاح بدرجة ${totalScore}% (${grade})، وإرسال نسخة رسمية معتمدة إلى وحدة تقييم الأداء.`, 'success');
            setNotes('');
        } catch (error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء حفظ التقييم.');
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteEvaluation = (id: string, name: string) => {
        if (!isDepartmentManagerStrict) {
            globalShowAlert('عذراً، حذف استمارة تقييم مسؤولي الشعب محصور بالسيد مدير القسم حصراً.', 'error');
            return;
        }
        globalShowConfirm(`هل أنت متأكد من حذف سجل تقييم (${name})؟`, async () => {
            try {
                await deleteDoc(doc(db, 'division_heads_evaluations', id));
                globalShowAlert('تم حذف التقييم بنجاح.', 'success');
            } catch (err) {
                console.error(err);
                globalShowAlert('حدث خطأ أثناء حذف السجل.');
            }
        });
    };

    const filteredEvaluations = useMemo(() => {
        if (filterEvaluatee === 'all') return evaluations;
        return evaluations.filter(ev => ev.evaluateeId === filterEvaluatee);
    }, [evaluations, filterEvaluatee]);

    const targetPerson = dynamicEvaluatees.find(e => e.id === selectedEvaluateeId) || EVALUATEES_LIST.find(e => e.id === selectedEvaluateeId);

    return (
        <div className="space-y-8 animate-in fade-in duration-300" dir="rtl">
            {/* Header Badge */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-amber-500/10 via-yellow-500/10 to-amber-500/5 p-6 rounded-3xl border border-amber-500/20 shadow-xl">
                <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-500 shadow-inner">
                        <Award className="w-8 h-8" />
                    </div>
                    <div>
                        <h2 className="text-2xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                            منظومة تقييم مسؤولي الشعب والوكلاء
                            <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-500 text-slate-950 font-mono">
                                حصري لمدير القسم
                            </span>
                        </h2>
                        <p className="text-sm font-bold text-slate-500 dark:text-slate-400 mt-1">
                            تقييم أداء مسؤولي الشعب الـ 8، والوكيل الأول، والوكيل الثاني، ووحدة الجودة وفقاً لمعايير الإنجاز المؤسسي
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <button 
                        onClick={() => window.print()} 
                        className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2 transition-all no-print"
                    >
                        <Printer className="w-4 h-4 text-amber-500" />
                        طباعة الكشف العام
                    </button>
                </div>
            </div>

            {/* Non-Manager Notice */}
            {!isDepartmentManagerStrict && (
                <div className="bg-slate-900/90 border border-amber-500/30 rounded-3xl p-8 text-center shadow-2xl backdrop-blur-xl no-print">
                    <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto mb-4 text-amber-400 shadow-inner">
                        <ShieldCheck className="w-8 h-8" />
                    </div>
                    <h3 className="text-xl font-black text-white mb-2">
                        صلاحية تقييم مسؤولي الشعب والوكلاء محصورة بالسيد مدير القسم حصراً
                    </h3>
                    <p className="text-sm font-semibold text-slate-300 max-w-xl mx-auto leading-relaxed">
                        وفقاً للضوابط الإدارية لقسم التنسيق والمتابعة المركزي، فإن صلاحية تقييم السادة مسؤولي الشعب والوكلاء محصورة بالسيد مدير القسم حصراً لضمان العدالة والحيادية المؤسسية، ولا يحق لأي مسؤول أو وكيل تقييم مسؤولي الشعب الآخرين.
                    </p>
                    <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-400">
                        <span>حسابك الحالي:</span>
                        <span className="text-amber-400 font-black">{profile?.name || user?.displayName || 'مستخدم'} ({profile?.position || profile?.role || 'كادر القسم'})</span>
                    </div>
                </div>
            )}

            {/* Evaluation Form Strictly for Department Manager */}
            {isDepartmentManagerStrict && (
                <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl rounded-[2rem] p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xl no-print">
                    <div className="flex items-center gap-2 mb-6 pb-3 border-b border-slate-200 dark:border-slate-800">
                        <Star className="w-6 h-6 text-amber-500 fill-amber-500" />
                        <h3 className="text-lg font-black text-slate-800 dark:text-white">
                            استمارة التقييم والتقدير الدوري (بصمة وتوقيع مدير القسم)
                        </h3>
                    </div>

                    {/* Policy Banner */}
                    <div className="flex items-center gap-3 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-bold mb-6">
                        <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0" />
                        <span>
                            الضوابط الإدارية المركزية: السيد مدير القسم هو المخوّل الوحيد حصراً بتقييم السادة مسؤولي الشعب والوكلاء؛ ولا يحق لأي مسؤول شعبة تقييم نفسه نهائياً.
                        </span>
                    </div>

                    <form onSubmit={handleSaveEvaluation} className="space-y-6">
                        {/* Target Selection & Period */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2">
                                    اختر المسؤول أو الوكيل المراد تقييمه *
                                </label>
                                <div className="relative">
                                    <select 
                                        value={selectedEvaluateeId}
                                        onChange={(e) => setSelectedEvaluateeId(e.target.value)}
                                        className="w-full h-12 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 text-sm font-black text-slate-800 dark:text-white focus:outline-none focus:border-amber-500 appearance-none cursor-pointer"
                                    >
                                        <optgroup label="الوكلاء (مستوى الإدارة العليا)">
                                            {availableEvaluatees.filter(e => e.type === 'deputy').map(e => (
                                                <option key={e.id} value={e.id}>
                                                    ⭐ {e.name} - {e.position}
                                                </option>
                                            ))}
                                        </optgroup>
                                        <optgroup label="مسؤولو الشعب والوحدات">
                                            {availableEvaluatees.filter(e => e.type !== 'deputy').map(e => (
                                                <option key={e.id} value={e.id}>
                                                    🏢 {e.name} - {e.position}
                                                </option>
                                            ))}
                                        </optgroup>
                                    </select>
                                    <ChevronDown className="w-5 h-5 absolute left-3 top-3.5 text-slate-400 pointer-events-none" />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2">
                                    فترة التقييم / المناسبة *
                                </label>
                                <input 
                                    type="text"
                                    value={evalPeriod}
                                    onChange={(e) => setEvalPeriod(e.target.value)}
                                    placeholder="مثال: تقييم شهر آذار 2026 / الربع الأول"
                                    className="w-full h-12 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 text-sm font-black text-slate-800 dark:text-white focus:outline-none focus:border-amber-500"
                                    required
                                />
                            </div>
                        </div>

                        {/* Selected Target Info Pill */}
                        {targetPerson && (
                            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-500 font-black">
                                        <User className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h4 className="font-black text-slate-800 dark:text-white text-base">
                                            {targetPerson.name}
                                        </h4>
                                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                                            {targetPerson.position} • {targetPerson.department}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-black px-3 py-1.5 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400">
                                        {targetPerson.type === 'deputy' ? 'وكيل مدير قسم' : 'مسؤول شعبة / وحدة'}
                                    </span>
                                </div>
                            </div>
                        )}

                        {/* The 4 Criteria Sliders / Inputs */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                            {/* Criterion 1 */}
                            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                                <div className="flex justify-between items-center">
                                    <label className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                                        <FileText className="w-4 h-4 text-indigo-500" />
                                        1. سرعة وجودة إنجاز البريد والتهميشات
                                    </label>
                                    <span className="text-sm font-black font-mono text-indigo-500">
                                        {scoreMailSpeed} / 25
                                    </span>
                                </div>
                                <input 
                                    type="range" 
                                    min="0" 
                                    max="25" 
                                    value={scoreMailSpeed}
                                    onChange={(e) => setScoreMailSpeed(Number(e.target.value))}
                                    className="w-full accent-indigo-500 cursor-pointer"
                                />
                                <p className="text-[11px] font-bold text-slate-400">
                                    مدى سرعة إحالة البريد للكوادر، والرد على الكتب الرسمية وتفادي التأخير.
                                </p>
                            </div>

                            {/* Criterion 2 */}
                            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                                <div className="flex justify-between items-center">
                                    <label className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                                        <TrendingUp className="w-4 h-4 text-cyan-500" />
                                        2. دقة وانتظام المواقف اليومية والتقارير
                                    </label>
                                    <span className="text-sm font-black font-mono text-cyan-500">
                                        {scoreReportsAccuracy} / 25
                                    </span>
                                </div>
                                <input 
                                    type="range" 
                                    min="0" 
                                    max="25" 
                                    value={scoreReportsAccuracy}
                                    onChange={(e) => setScoreReportsAccuracy(Number(e.target.value))}
                                    className="w-full accent-cyan-500 cursor-pointer"
                                />
                                <p className="text-[11px] font-bold text-slate-400">
                                    دقة الأرقام والبيانات الصادرة، وانتظام إرسال المواقف في التوقيتات المحددة.
                                </p>
                            </div>

                            {/* Criterion 3 */}
                            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                                <div className="flex justify-between items-center">
                                    <label className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                                        <ShieldCheck className="w-4 h-4 text-emerald-500" />
                                        3. إدارة الكادر والانضباط الإداري
                                    </label>
                                    <span className="text-sm font-black font-mono text-emerald-500">
                                        {scoreTeamDiscipline} / 25
                                    </span>
                                </div>
                                <input 
                                    type="range" 
                                    min="0" 
                                    max="25" 
                                    value={scoreTeamDiscipline}
                                    onChange={(e) => setScoreTeamDiscipline(Number(e.target.value))}
                                    className="w-full accent-emerald-500 cursor-pointer"
                                />
                                <p className="text-[11px] font-bold text-slate-400">
                                    متابعة بصمة الحضور، انضباط كادر الشعبة، وتوزيع المهام بكفاءة.
                                </p>
                            </div>

                            {/* Criterion 4 */}
                            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                                <div className="flex justify-between items-center">
                                    <label className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                                        <Sparkles className="w-4 h-4 text-amber-500" />
                                        4. المبادرة وحل المشكلات الميدانية
                                    </label>
                                    <span className="text-sm font-black font-mono text-amber-500">
                                        {scoreInitiative} / 25
                                    </span>
                                </div>
                                <input 
                                    type="range" 
                                    min="0" 
                                    max="25" 
                                    value={scoreInitiative}
                                    onChange={(e) => setScoreInitiative(Number(e.target.value))}
                                    className="w-full accent-amber-500 cursor-pointer"
                                />
                                <p className="text-[11px] font-bold text-slate-400">
                                    الاستجابة للاختناقات التسويقية، المبادرات التطويرية، والتنسيق المباشر.
                                </p>
                            </div>
                        </div>

                        {/* Total Score & Rating Banner */}
                        <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-900 to-slate-950 text-white border border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
                            <div>
                                <p className="text-xs font-bold text-slate-400">المجموع الكلي للتقييم</p>
                                <div className="flex items-baseline gap-2 mt-1">
                                    <span className="text-4xl font-black font-mono text-amber-400">
                                        {totalScore}
                                    </span>
                                    <span className="text-lg font-bold text-slate-400">/ 100</span>
                                </div>
                            </div>

                            <div className="flex items-center gap-3">
                                <span className="text-xs font-bold text-slate-400">التقدير المستحق:</span>
                                <span className={`px-4 py-2 rounded-xl text-sm font-black border ${getGradeLevel(totalScore).color}`}>
                                    {getGradeLevel(totalScore).label}
                                </span>
                            </div>
                        </div>

                        {/* Notes & Directives */}
                        <div>
                            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2">
                                توجيهات وتوصيات مدير القسم للمسؤول / الوكيل
                            </label>
                            <textarea 
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                rows={3}
                                placeholder="اكتب الملاحظات أو التوصيات الخاصة بتحسين الأداء أو كتب الشكر والتقدير..."
                                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500"
                            />
                        </div>

                        {/* Submit Button */}
                        <div className="flex justify-end pt-2">
                            <button 
                                type="submit" 
                                disabled={saving}
                                className="px-8 py-3.5 bg-gradient-to-r from-amber-500 to-yellow-600 hover:from-amber-400 hover:to-yellow-500 text-slate-950 font-black rounded-xl shadow-lg shadow-amber-500/30 transition-all flex items-center gap-2"
                            >
                                <CheckCircle className="w-5 h-5" />
                                {saving ? 'جاري الحفظ والاعتماد...' : 'اعتماد وتثبيت التقييم رسمياً'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Historical Evaluations Table */}
            <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl rounded-[2rem] p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xl">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                    <div>
                        <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                            <FileText className="w-6 h-6 text-amber-500" />
                            سجل التقييمات المعتمدة لمسؤولي الشعب والوكلاء
                        </h3>
                        <p className="text-xs font-bold text-slate-400 mt-1">
                            جميع التقييمات الصادرة والموثقة من قبل مدير قسم التنسيق والمتابعة المركزي
                        </p>
                    </div>

                    {/* Filter by Evaluatee */}
                    <div className="w-full sm:w-auto">
                        <select 
                            value={filterEvaluatee}
                            onChange={(e) => setFilterEvaluatee(e.target.value)}
                            className="w-full sm:w-64 h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-black text-slate-800 dark:text-white focus:outline-none focus:border-amber-500"
                        >
                            <option value="all">عرض جميع القيادات والشعب ({evaluations.length})</option>
                            {dynamicEvaluatees.map(e => (
                                <option key={e.id} value={e.id}>{e.name} - {e.department}</option>
                            ))}
                        </select>
                    </div>
                </div>

                {loading ? (
                    <div className="py-12 flex justify-center items-center">
                        <div className="w-8 h-8 rounded-full border-4 border-amber-500 border-t-transparent animate-spin" />
                    </div>
                ) : filteredEvaluations.length === 0 ? (
                    <div className="py-12 text-center text-slate-400 font-bold">
                        لا توجد تقييمات مسجلة لهذه الفئة حتى الآن.
                    </div>
                ) : (
                    <div className="overflow-x-auto custom-scrollbar">
                        <table className="w-full text-right text-sm">
                            <thead className="bg-slate-50/80 dark:bg-slate-800/80 text-amber-600 dark:text-amber-400">
                                <tr>
                                    <th className="p-4 font-black">الاسم والمنصب</th>
                                    <th className="p-4 font-black">الشعبة / التبعية</th>
                                    <th className="p-4 font-black">الفترة</th>
                                    <th className="p-4 font-black text-center">الدرجة الكلية</th>
                                    <th className="p-4 font-black text-center">التقدير</th>
                                    <th className="p-4 font-black">المقيّم</th>
                                    <th className="p-4 font-black">تاريخ الاعتماد</th>
                                    <th className="p-4 font-black text-center no-print">إجراءات</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-700 dark:text-slate-300 font-bold">
                                {filteredEvaluations.map(ev => {
                                    const grade = getGradeLevel(ev.totalScore || 0);
                                    return (
                                        <tr key={ev.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors">
                                            <td className="p-4">
                                                <div className="font-black text-slate-900 dark:text-white">
                                                    {ev.evaluateeName}
                                                </div>
                                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                    {ev.evaluateePosition}
                                                </div>
                                            </td>
                                            <td className="p-4 text-xs">
                                                {ev.evaluateeDepartment}
                                            </td>
                                            <td className="p-4 text-xs font-mono">
                                                {ev.period}
                                            </td>
                                            <td className="p-4 text-center">
                                                <div className="font-mono font-black text-base text-amber-500">
                                                    {ev.totalScore}%
                                                </div>
                                                <div className="mt-1 flex flex-wrap justify-center gap-1 text-[10px] font-bold">
                                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300" title="سرعة إنجاز البريد">بريد: {ev.scoreMailSpeed ?? '-'}/25</span>
                                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300" title="دقة المواقف والتقارير">مواقف: {ev.scoreReportsAccuracy ?? '-'}/25</span>
                                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300" title="انضباط الكادر">انضباط: {ev.scoreTeamDiscipline ?? '-'}/25</span>
                                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300" title="المبادرة">مبادرة: {ev.scoreInitiative ?? '-'}/25</span>
                                                </div>
                                            </td>
                                            <td className="p-4 text-center">
                                                <span className={`px-2.5 py-1 rounded-lg text-xs font-black border ${grade.color}`}>
                                                    {ev.grade || grade.label}
                                                </span>
                                            </td>
                                            <td className="p-4 text-xs">
                                                {ev.evaluatorName || 'مدير القسم'}
                                            </td>
                                            <td className="p-4 text-xs font-mono text-slate-500">
                                                {ev.createdAt ? new Date(ev.createdAt).toLocaleDateString('ar-IQ') : '-'}
                                            </td>
                                            <td className="p-4 text-center no-print">
                                                <div className="flex items-center justify-center gap-2">
                                                    <button 
                                                        onClick={() => setPrintingDoc(ev)}
                                                        title="عرض وطباعة بطاقة التقييم الرسمية"
                                                        className="p-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 transition-colors"
                                                    >
                                                        <Printer className="w-4 h-4" />
                                                    </button>
                                                    {isDepartmentManagerStrict && (
                                                        <button 
                                                            onClick={() => handleDeleteEvaluation(ev.id, ev.evaluateeName)}
                                                            title="حذف التقييم"
                                                            className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 transition-colors"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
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
                )}
            </div>

            {/* Official Printable Assessment Card Modal */}
            {printingDoc && (
                <div className="fixed inset-0 z-[400] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
                    <div className="bg-white text-slate-900 rounded-[2rem] shadow-2xl w-full max-w-2xl overflow-hidden border border-slate-300 animate-in zoom-in-95 font-sans" dir="rtl">
                        {/* Header Controls (No Print) */}
                        <div className="p-4 bg-slate-100 border-b border-slate-200 flex justify-between items-center no-print">
                            <span className="font-black text-sm text-slate-700">معاينة بطاقة التقييم الرسمية</span>
                            <div className="flex items-center gap-2">
                                <button 
                                    onClick={() => window.print()} 
                                    className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold text-xs flex items-center gap-1.5"
                                >
                                    <Printer className="w-4 h-4" /> طباعة
                                </button>
                                <button 
                                    onClick={() => setPrintingDoc(null)} 
                                    className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl font-bold text-xs"
                                >
                                    إغلاق
                                </button>
                            </div>
                        </div>

                        {/* Printable Content */}
                        <div className="p-8 sm:p-10 space-y-6">
                            {/* Iraqi Ministry & Company Header */}
                            <div className="text-center border-b-2 border-slate-900 pb-4">
                                <h3 className="font-black text-base text-slate-900">جمهورية العراق - وزارة النفط</h3>
                                <h4 className="font-black text-lg text-slate-900">شركة توزيع المنتجات النفطية</h4>
                                <h5 className="font-black text-sm text-amber-700">قسم التنسيق والمتابعة المركزي</h5>
                                <div className="mt-2 text-xs font-bold text-slate-600 font-mono">
                                    استمارة تقييم الأداء والتميز القيادي • {printingDoc.period}
                                </div>
                            </div>

                            {/* Candidate Info Box */}
                            <div className="grid grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-300 text-sm">
                                <div>
                                    <span className="font-bold text-slate-500 block text-xs">اسم المسؤول / الوكيل:</span>
                                    <span className="font-black text-slate-900 text-base">{printingDoc.evaluateeName}</span>
                                </div>
                                <div>
                                    <span className="font-bold text-slate-500 block text-xs">العنوان والمنصب:</span>
                                    <span className="font-black text-slate-900">{printingDoc.evaluateePosition}</span>
                                </div>
                                <div>
                                    <span className="font-bold text-slate-500 block text-xs">الشعبة / الوحدة:</span>
                                    <span className="font-bold text-slate-900">{printingDoc.evaluateeDepartment}</span>
                                </div>
                                <div>
                                    <span className="font-bold text-slate-500 block text-xs">تاريخ التقييم:</span>
                                    <span className="font-bold text-slate-900 font-mono">
                                        {printingDoc.createdAt ? new Date(printingDoc.createdAt).toLocaleDateString('ar-IQ') : '-'}
                                    </span>
                                </div>
                            </div>

                            {/* Score Breakdown Table */}
                            <table className="w-full text-sm border-collapse border border-slate-300">
                                <thead>
                                    <tr className="bg-slate-100 text-slate-900 font-black">
                                        <th className="border border-slate-300 p-2 text-right">المحور التقييمي</th>
                                        <th className="border border-slate-300 p-2 text-center w-28">الدرجة العليا</th>
                                        <th className="border border-slate-300 p-2 text-center w-28">الدرجة الممنوحة</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr>
                                        <td className="border border-slate-300 p-2 font-bold">1. سرعة وجودة إنجاز البريد والتهميشات</td>
                                        <td className="border border-slate-300 p-2 text-center font-mono">25</td>
                                        <td className="border border-slate-300 p-2 text-center font-black font-mono">{printingDoc.scoreMailSpeed}</td>
                                    </tr>
                                    <tr>
                                        <td className="border border-slate-300 p-2 font-bold">2. دقة وانتظام المواقف اليومية والتقارير</td>
                                        <td className="border border-slate-300 p-2 text-center font-mono">25</td>
                                        <td className="border border-slate-300 p-2 text-center font-black font-mono">{printingDoc.scoreReportsAccuracy}</td>
                                    </tr>
                                    <tr>
                                        <td className="border border-slate-300 p-2 font-bold">3. إدارة الكادر والانضباط الإداري والتنظيمي</td>
                                        <td className="border border-slate-300 p-2 text-center font-mono">25</td>
                                        <td className="border border-slate-300 p-2 text-center font-black font-mono">{printingDoc.scoreTeamDiscipline}</td>
                                    </tr>
                                    <tr>
                                        <td className="border border-slate-300 p-2 font-bold">4. المبادرة المؤسسية وحل المشكلات الميدانية</td>
                                        <td className="border border-slate-300 p-2 text-center font-mono">25</td>
                                        <td className="border border-slate-300 p-2 text-center font-black font-mono">{printingDoc.scoreInitiative}</td>
                                    </tr>
                                    <tr className="bg-slate-100 font-black">
                                        <td className="border border-slate-300 p-2 text-right">المجموع الكلي والتقدير العام</td>
                                        <td className="border border-slate-300 p-2 text-center font-mono">100</td>
                                        <td className="border border-slate-300 p-2 text-center font-black font-mono text-base text-amber-700">
                                            {printingDoc.totalScore}% ({printingDoc.grade})
                                        </td>
                                    </tr>
                                </tbody>
                            </table>

                            {/* Director Notes */}
                            {printingDoc.notes && (
                                <div className="p-4 rounded-xl border border-slate-300 bg-slate-50">
                                    <span className="font-black text-xs text-slate-700 block mb-1">
                                        توجيهات وتوصيات السيد مدير القسم:
                                    </span>
                                    <p className="text-sm font-bold text-slate-800 leading-relaxed">
                                        {printingDoc.notes}
                                    </p>
                                </div>
                            )}

                            {/* Official Signature Stamp Box */}
                            <div className="flex justify-between items-end pt-6">
                                <div className="text-center">
                                    <p className="text-xs font-bold text-slate-500">وحدة الجودة وتقييم الأداء</p>
                                    <div className="w-28 h-12 border-b border-dashed border-slate-400 mt-2" />
                                </div>

                                <div className="text-center">
                                    <p className="text-xs font-black text-slate-700">{printingDoc.evaluatorPosition || 'مدير قسم التنسيق والمتابعة المركزي'}</p>
                                    <p className="text-sm font-black text-slate-900 mt-1">{printingDoc.evaluatorName || 'علي صباح حسن'}</p>
                                    <div className="mt-2 inline-block px-4 py-1.5 rounded-lg border-2 border-amber-600 text-amber-700 text-xs font-black">
                                        معتمد ومصادق إلكترونياً
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
