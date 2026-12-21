"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { useAuth } from '@/modules/auth/AuthContext';
import { isSameDepartment, getStaffForDepartment, isSupervisoryRole, isProgrammerRole, getEntityNoun } from '@/lib/departments';
import { buildQualityStaffRoster, readStaffCache } from '@/lib/qualityRoster';
import { isNameMatch } from '@/lib/syncEngine';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { soundEffects } from '@/lib/soundEffects';
import { logActivity } from '@/lib/activityLog';
import { 
    Mail, Eye, Clock, CheckCircle2, AlertCircle, FileText, 
    User, Download, Send, Search, Filter, Printer, ExternalLink,
    ChevronDown, X, MessageSquare, CheckCircle, ShieldCheck, Trash2
} from 'lucide-react';
import DocumentZoomViewer from '@/components/DocumentZoomViewer';

interface DivisionStaffForwardedMailTabProps {
    departmentName: string;
}

export default function DivisionStaffForwardedMailTab({ departmentName }: DivisionStaffForwardedMailTabProps) {
    const entityNoun = getEntityNoun(departmentName);
    const { user, profile } = useAuth() as any;
    const [mailList, setMailList] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    // Filters
    const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>('all');
    const [statusFilter, setStatusFilter] = useState<'all' | 'unread' | 'read' | 'completed' | 'in_progress'>('all');
    const [searchQuery, setSearchQuery] = useState('');

    // Modal
    const [selectedMail, setSelectedMail] = useState<any | null>(null);
    const [divisionHeadNote, setDivisionHeadNote] = useState('');
    const [updatingNote, setUpdatingNote] = useState(false);

    // كادر الشعبة الفعلي بدون أي تكرار أو أسطر فارغة (من جدول الملاك المعتمد)
    const divisionStaff = useMemo(() => {
        const rosterStaff = (() => {
            try {
                return buildQualityStaffRoster(readStaffCache()).filter((s: any) =>
                    s?.isActive !== false && s?.department && isSameDepartment(s.department, departmentName)
                );
            } catch {
                return [];
            }
        })();
        const officialStaff = getStaffForDepartment(departmentName);
        const deduped: any[] = [];
        const upsert = (p: any) => {
            const displayName = String(p?.name || p?.fullName || '').trim();
            if (!displayName || displayName.length < 3) return;
            if (p?.department && !isSameDepartment(p.department, departmentName)) return;
            const idx = deduped.findIndex((e) =>
                (e.uid && p.uid && e.uid === p.uid) || isNameMatch(e.name || '', displayName)
            );
            if (idx >= 0) {
                const prev = deduped[idx];
                deduped[idx] = {
                    ...prev,
                    ...p,
                    name: displayName.length > String(prev.name || '').length ? displayName : prev.name,
                    id: p.uid || prev.uid || p.id || prev.id,
                    unit: prev.unit || p.unit || '',
                };
            } else {
                deduped.push({ ...p, name: displayName, id: p.uid || p.id || displayName });
            }
        };
        rosterStaff.forEach(upsert);
        officialStaff.forEach(upsert);
        return deduped;
    }, [departmentName]);

    useEffect(() => {
        setLoading(true);
        const q = query(collection(db, 'admin_mail'));
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const allMail = snapshot.docs
                .map(d => ({ id: d.id, ...d.data() } as any))
                .sort((a, b) => {
                    const ta = a.timestamp?.seconds ? a.timestamp.seconds * 1000 : new Date(a.lastActionAt || a.date || 0).getTime() || 0;
                    const tb = b.timestamp?.seconds ? b.timestamp.seconds * 1000 : new Date(b.lastActionAt || b.date || 0).getTime() || 0;
                    return tb - ta;
                });

            const divisionStaffMail = allMail.filter((m: any) => {
                const isTargetDept = m.targetEmployeeDepartment && isSameDepartment(m.targetEmployeeDepartment, departmentName);
                const isTargetStaffMember = divisionStaff.some((s) =>
                    (m.targetEmployeeId && (s.id === m.targetEmployeeId || s.uid === m.targetEmployeeId)) ||
                    (m.targetEmployeeName && isNameMatch(s.name, m.targetEmployeeName))
                );
                const hasInternalAssignment = Array.isArray(m.forwardedTo) && m.forwardedTo.some((f: any) => {
                    const fDept = typeof f === 'string' ? f : f.department;
                    return isSameDepartment(fDept, departmentName) && Array.isArray(f.assignments) && f.assignments.length > 0;
                });
                const isDraftFromMyDept =
                    (m.stage === 'employee_draft_submitted' || Boolean(m.outgoingProcedure)) &&
                    m.sourceDepartment && isSameDepartment(m.sourceDepartment, departmentName);

                return isTargetDept || isTargetStaffMember || hasInternalAssignment || isDraftFromMyDept;
            });

            setMailList(divisionStaffMail);
            setLoading(false);
        }, (err) => {
            console.error("Failed to load division staff mail:", err);
            setLoading(false);
        });

        return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [departmentName]);

    // مصادقة مسؤول الشعبة على إجراء/مسودة الموظف وتحويلها مباشرة لمدير القسم
    const handleApproveAndForwardToDirector = async (mailItem: any) => {
        if (!mailItem?.id) return;
        try {
            const supervisorName = profile?.name || user?.displayName || entityNoun.headTitle;
            const nowIso = new Date().toISOString();
            await updateDoc(doc(db, 'admin_mail', mailItem.id), {
                branchHeadSignature: { name: supervisorName, role: profile?.role || 'branch_manager', timestamp: nowIso },
                stage: 'awaiting_manager_signature',
                status: 'بانتظار مصادقة وتوقيع مدير القسم',
                isDraft: true,
                requiresManagerSignature: true,
                lastActionAt: nowIso,
            });
            soundEffects.playSuccessChime();
            globalShowAlert('تمت المصادقة على إجراء الموظف وتحويله إلى السيد مدير القسم بنجاح ✓', 'success');
            if (selectedMail?.id === mailItem.id) {
                setSelectedMail({
                    ...selectedMail,
                    branchHeadSignature: { name: supervisorName, timestamp: nowIso },
                    stage: 'awaiting_manager_signature',
                    status: 'بانتظار مصادقة وتوقيع مدير القسم',
                });
            }
        } catch (err: any) {
            globalShowAlert(err?.message || 'تعذّرت المصادقة والتحويل', 'error');
        }
    };

    // الموظف قرأ الكتاب أم لا
    const getReadStatus = (m: any) => {
        const receipts = Array.isArray(m.readReceipts) ? m.readReceipts : [];
        const targetName = m.targetEmployeeName?.trim();
        const targetId = m.targetEmployeeId;

        const receipt = receipts.find((r: any) => 
            (targetId && r.userId === targetId) || 
            (targetName && r.userName && r.userName.trim() === targetName)
        );

        if (receipt) {
            return {
                isRead: true,
                reader: receipt.userName || targetName || 'الموظف',
                readAt: receipt.readAt ? new Date(receipt.readAt).toLocaleString('ar-IQ') : 'تم الاطلاع'
            };
        }
        return { isRead: false, reader: null, readAt: null };
    };

    // الموظف أنجز المعاملة أم لا
    const getCompletionStatus = (m: any) => {
        const actions = Array.isArray(m.employeeActions) ? m.employeeActions : [];
        const isCompleted = m.employeeStatus === 'منجز' || actions.some((a: any) => a.status === 'منجز');
        const latestAction = actions[actions.length - 1];

        return {
            isCompleted,
            actionNote: latestAction?.actionNote || m.completionNote || null,
            replyLetterNumber: latestAction?.replyLetterNumber || m.replyNumber || null,
            completedAt: latestAction?.completedAt ? new Date(latestAction.completedAt).toLocaleString('ar-IQ') : null
        };
    };

    // Filtered Mail
    const filteredMail = useMemo(() => {
        return mailList.filter((m: any) => {
            const readInfo = getReadStatus(m);
            const compInfo = getCompletionStatus(m);

            // Filter by Staff Member
            if (selectedStaffFilter !== 'all') {
                const matchesTarget = m.targetEmployeeId === selectedStaffFilter || 
                                     (m.targetEmployeeName && m.targetEmployeeName.trim() === selectedStaffFilter.trim());
                if (!matchesTarget) return false;
            }

            // Filter by Status
            if (statusFilter === 'unread' && readInfo.isRead) return false;
            if (statusFilter === 'read' && !readInfo.isRead) return false;
            if (statusFilter === 'completed' && !compInfo.isCompleted) return false;
            if (statusFilter === 'in_progress' && compInfo.isCompleted) return false;

            // Search Query
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                const matchSubject = m.subject?.toLowerCase().includes(q);
                const matchNumber = m.number?.toLowerCase().includes(q);
                const matchStaff = m.targetEmployeeName?.toLowerCase().includes(q);
                const matchParty = m.party?.toLowerCase().includes(q);
                if (!matchSubject && !matchNumber && !matchStaff && !matchParty) return false;
            }

            return true;
        });
    }, [mailList, selectedStaffFilter, statusFilter, searchQuery]);

    // إرسال توجيه / متابعة إضافية من مسؤول الشعبة للموظف
    const handleAddDivisionHeadNote = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedMail || !divisionHeadNote.trim()) return;

        setUpdatingNote(true);
        try {
            const supervisorName = profile?.name || user?.displayName || entityNoun.headTitle;
            const supervisorMargin = `${divisionHeadNote} (توجيه ${entityNoun.headTitle}: ${supervisorName})`;

            await updateDoc(doc(db, 'admin_mail', selectedMail.id), {
                branchHeadMargin: supervisorMargin,
                lastSupervisorUpdate: new Date().toISOString()
            });

            soundEffects.playSuccessChime();
            globalShowAlert(`تم تثبيت توجيه ومتابعة ${entityNoun.headTitle} بنجاح`, 'success');
            setSelectedMail({ ...selectedMail, branchHeadMargin: supervisorMargin });
            setDivisionHeadNote('');
            try {
                await logActivity(
                    profile || user,
                    'تحويل / إحالة كتاب',
                    `تم تثبيت توجيه ومتابعة ${entityNoun.headTitle} على الكتاب رقم (${selectedMail.number || '-'}) بعنوان: "${selectedMail.subject || '-'}"`,
                    { mailId: selectedMail.id, mailNumber: selectedMail.number, department: departmentName }
                );
            } catch {}
        } catch (err) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء حفظ التوجيه');
        } finally {
            setUpdatingNote(false);
        }
    };

    const handleOpenMail = (m: any) => {
        setSelectedMail(m);
        try {
            logActivity(
                profile || user,
                'قراءة كتاب',
                `تمت قراءة/معاينة كتاب بريد موظفين رقم: ${m.number || '-'} بعنوان: "${m.subject || '-'}"`,
                {
                    mailId: m.id,
                    mailNumber: m.number,
                    subject: m.subject,
                    department: departmentName
                }
            );
        } catch {}
    };

    const isProgrammer = useMemo(() => isProgrammerRole(profile || user), [profile, user]);

    const handleDeleteMail = async (mailId: string, mailNumber?: string) => {
        if (!isProgrammer) {
            globalShowAlert('عذراً، حذف البريد محصور بالمبرمج فقط لإجراء التجارب والاختبارات', 'warning');
            return;
        }
        const label = mailNumber ? `الكتاب ذي الرقم (${mailNumber})` : 'هذا البريد';
        globalShowConfirm(`هل أنت متأكد من حذف ${label} نهائياً؟\n(هذه الصلاحية مفعلة حصراً للمبرمج لأغراض التجارب والاختبارات)`, async () => {
            try {
                await deleteDoc(doc(db, 'admin_mail', mailId));
                if (selectedMail?.id === mailId) {
                    setSelectedMail(null);
                }
                soundEffects.playSuccessChime();
                globalShowAlert('تم حذف البريد بنجاح (صلاحية المبرمج)', 'success');
                await logActivity(profile || user, 'حذف بريد', `قام المبرمج بحذف البريد ${label} [معرف: ${mailId}] من بريد الموظفين`, { mailId, mailNumber });
            } catch (error: any) {
                console.error('Error deleting mail:', error);
                globalShowAlert('تعذر حذف البريد: ' + (error?.message || 'خطأ في الصلاحيات'), 'error');
            }
        });
    };

    const isSupervisory = isSupervisoryRole(profile?.role || user?.role);
    if (!loading && !isSupervisory) {
        return (
            <div className="bg-slate-900/90 border border-purple-500/30 rounded-3xl p-10 text-center shadow-2xl backdrop-blur-xl max-w-2xl mx-auto my-12" dir="rtl">
                <div className="w-20 h-20 rounded-3xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center mx-auto mb-6 text-purple-400">
                    <ShieldCheck className="w-10 h-10" />
                </div>
                <h3 className="text-2xl font-black text-white mb-3">خاص بالقيادة والإشراف الإداري</h3>
                <p className="text-slate-300 font-medium leading-relaxed mb-6">
                    عذراً، سجل بريد {entityNoun.staffTitle} المحال مخصص لـ{entityNoun.headTitle} والوكيل ومدير القسم والوكلاء حصراً لمتابعة الإنجاز الرقابي. يمكنك استعراض بريدك الخاص المحال إليك مباشرة عبر ملفك الشخصي.
                </p>
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-400">
                    <span>دورك الحالي:</span>
                    <span className="text-purple-400 font-black">{profile?.role || user?.role || 'موظف'}</span>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-in fade-in duration-300" dir="rtl">
            {/* Header Card */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-purple-500/10 via-indigo-500/10 to-purple-500/5 p-6 rounded-3xl border border-purple-500/20 shadow-xl">
                <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-400 shadow-inner">
                        <Eye className="w-8 h-8" />
                    </div>
                    <div>
                        <h2 className="text-2xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                            بريد {entityNoun.staffTitle} المحال
                            <span className="text-xs font-bold px-3 py-1 rounded-full bg-purple-500 text-white font-mono">
                                قاعدة إشراف {entityNoun.headTitle}
                            </span>
                        </h2>
                        <p className="text-sm font-bold text-slate-500 dark:text-slate-400 mt-1">
                            متابعة رقابية حية ومباشرة لكافة الكتب والمعاملات المحالة إلى كادر {departmentName} لحظياً
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <button 
                        onClick={() => window.print()} 
                        className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-bold text-sm flex items-center gap-2 transition-all no-print"
                    >
                        <Printer className="w-4 h-4 text-purple-500" />
                        طباعة كشف المتابعة
                    </button>
                </div>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 no-print">
                <div className="p-5 rounded-2xl bg-white/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 shadow-sm">
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي البريد المحال للكادر</p>
                    <p className="text-2xl font-black text-purple-500 mt-1 font-mono">{mailList.length}</p>
                </div>
                <div className="p-5 rounded-2xl bg-white/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 shadow-sm">
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400">كتب تم قراءتها من الموظف</p>
                    <p className="text-2xl font-black text-emerald-500 mt-1 font-mono">
                        {mailList.filter(m => getReadStatus(m).isRead).length}
                    </p>
                </div>
                <div className="p-5 rounded-2xl bg-white/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 shadow-sm">
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400">كتب بانتظار قراءة الموظف</p>
                    <p className="text-2xl font-black text-amber-500 mt-1 font-mono">
                        {mailList.filter(m => !getReadStatus(m).isRead).length}
                    </p>
                </div>
                <div className="p-5 rounded-2xl bg-white/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 shadow-sm">
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400">المعاملات المنجزة كلياً</p>
                    <p className="text-2xl font-black text-cyan-500 mt-1 font-mono">
                        {mailList.filter(m => getCompletionStatus(m).isCompleted).length}
                    </p>
                </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 no-print">
                {/* Search */}
                <div className="relative flex-1">
                    <Search className="w-4 h-4 absolute right-3.5 top-3 text-slate-400 pointer-events-none" />
                    <input 
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="بحث برقم الكتاب، الموضوع، اسم الموظف، أو الجهة..."
                        className="w-full h-10 pr-10 pl-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500"
                    />
                </div>

                {/* Filter by Staff */}
                <div className="w-full md:w-64">
                    <select
                        value={selectedStaffFilter}
                        onChange={(e) => setSelectedStaffFilter(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-black text-slate-800 dark:text-white focus:outline-none focus:border-purple-500"
                    >
                        <option value="all">كل {entityNoun.staffTitle} ({divisionStaff.length})</option>
                        {divisionStaff.map(s => (
                            <option key={s.id} value={s.name}>👤 {s.name} {s.unit ? `(${s.unit})` : ''}</option>
                        ))}
                    </select>
                </div>

                {/* Filter by Status Chips */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
                    <button 
                        onClick={() => setStatusFilter('all')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${statusFilter === 'all' ? 'bg-purple-600 text-white shadow-md shadow-purple-500/30' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
                    >
                        الكل
                    </button>
                    <button 
                        onClick={() => setStatusFilter('unread')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${statusFilter === 'unread' ? 'bg-amber-600 text-white shadow-md shadow-amber-500/30' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
                    >
                        لم يُقرأ بعد
                    </button>
                    <button 
                        onClick={() => setStatusFilter('read')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${statusFilter === 'read' ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/30' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
                    >
                        تم الاطلاع
                    </button>
                    <button 
                        onClick={() => setStatusFilter('in_progress')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${statusFilter === 'in_progress' ? 'bg-cyan-600 text-white shadow-md shadow-cyan-500/30' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
                    >
                        قيد الإنجاز
                    </button>
                    <button 
                        onClick={() => setStatusFilter('completed')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all ${statusFilter === 'completed' ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
                    >
                        منجز
                    </button>
                </div>
            </div>

            {/* Staff Mail Table */}
            <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl rounded-[2rem] p-6 border border-slate-200 dark:border-slate-800 shadow-xl">
                {loading ? (
                    <div className="py-16 flex justify-center items-center">
                        <div className="w-8 h-8 rounded-full border-4 border-purple-500 border-t-transparent animate-spin" />
                    </div>
                ) : filteredMail.length === 0 ? (
                    <div className="py-16 text-center text-slate-400 font-bold space-y-2">
                        <Mail className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
                        <p>لا يوجد بريد محال لـ{entityNoun.teamTitle} وفق خيارات التصفية الحالية.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto custom-scrollbar">
                        <table className="w-full text-right text-sm">
                            <thead className="bg-slate-50/80 dark:bg-slate-800/80 text-purple-700 dark:text-purple-300">
                                <tr>
                                    <th className="p-4 font-black">الموظف المعني</th>
                                    <th className="p-4 font-black">رقم وتاريخ الكتاب</th>
                                    <th className="p-4 font-black">الجهة والموضوع</th>
                                    <th className="p-4 font-black text-center">حالة القراءة</th>
                                    <th className="p-4 font-black text-center">موقف الإنجاز</th>
                                    <th className="p-4 font-black">هامش المدير و{entityNoun.headTitle}</th>
                                    <th className="p-4 font-black text-center no-print">إجراءات</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-700 dark:text-slate-300 font-bold">
                                {filteredMail.map((m: any) => {
                                    const readInfo = getReadStatus(m);
                                    const compInfo = getCompletionStatus(m);

                                    return (
                                        <tr key={m.id} className="hover:bg-purple-500/5 transition-colors">
                                            {/* Employee Name */}
                                            <td className="p-4">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center font-black text-xs">
                                                        <User className="w-4 h-4" />
                                                    </div>
                                                    <div>
                                                        <p className="font-black text-slate-900 dark:text-white">
                                                            {m.targetEmployeeName || `موظف في ${entityNoun.the}`}
                                                        </p>
                                                        <p className="text-[11px] text-slate-400">
                                                            {m.targetEmployeeDepartment || departmentName}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Mail Number & Date */}
                                            <td className="p-4 font-mono text-xs">
                                                <span className="font-black text-slate-900 dark:text-white block">{m.number}</span>
                                                <span className="text-slate-400">{m.date}</span>
                                            </td>

                                            {/* Party & Subject */}
                                            <td className="p-4 max-w-xs">
                                                <span className="text-xs text-purple-600 dark:text-purple-400 font-bold block">{m.party || 'وارد خارجي'}</span>
                                                <span className="font-black text-slate-900 dark:text-white line-clamp-1" title={m.subject}>
                                                    {m.subject}
                                                </span>
                                            </td>

                                            {/* Read Status */}
                                            <td className="p-4 text-center">
                                                {readInfo.isRead ? (
                                                    <div className="inline-flex flex-col items-center">
                                                        <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                                                            <CheckCircle className="w-3 h-3" /> تم الاطلاع
                                                        </span>
                                                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono mt-0.5" title={readInfo.readAt || ''}>
                                                            {readInfo.readAt ? String(readInfo.readAt).slice(0, 16).replace('T', ' ') : ''}
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center gap-1 mx-auto w-fit">
                                                        <Clock className="w-3 h-3" /> لم يُقرأ بعد
                                                    </span>
                                                )}
                                            </td>

                                            {/* Completion Status */}
                                            <td className="p-4 text-center">
                                                {(() => {
                                                    const latestEmpAction = Array.isArray(m.employeeActions) && m.employeeActions.length > 0
                                                        ? m.employeeActions[m.employeeActions.length - 1]
                                                        : null;
                                                    const actionSummary = latestEmpAction?.actionText || latestEmpAction?.note || m.outgoingProcedure?.employeeNotes || '';
                                                    const isDraftWaitingDivHead = m.stage === 'awaiting_division_head_signature' || m.stage === 'employee_draft_submitted';
                                                    const isReturnedToEmp = m.stage === 'returned_for_amendment';

                                                    if (isDraftWaitingDivHead) {
                                                        return (
                                                            <div className="inline-flex flex-col items-center max-w-[190px]">
                                                                <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center gap-1">
                                                                    <FileText className="w-3 h-3" /> رُفعت مسودة للتوقيع
                                                                </span>
                                                                {actionSummary && (
                                                                    <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1" title={actionSummary}>
                                                                        {actionSummary}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        );
                                                    }
                                                    if (isReturnedToEmp) {
                                                        return (
                                                            <div className="inline-flex flex-col items-center max-w-[190px]">
                                                                <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 flex items-center gap-1">
                                                                    <AlertCircle className="w-3 h-3" /> مُعاد للتعديل
                                                                </span>
                                                                {m.returnNote && (
                                                                    <span className="text-[10px] text-rose-500 mt-0.5 line-clamp-1" title={m.returnNote}>
                                                                        {m.returnNote}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        );
                                                    }
                                                    if (compInfo.isCompleted) {
                                                        return (
                                                            <div className="inline-flex flex-col items-center max-w-[190px]">
                                                                <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center gap-1">
                                                                    <CheckCircle2 className="w-3 h-3" /> تم الإنجاز
                                                                </span>
                                                                {compInfo.replyLetterNumber && (
                                                                    <span className="text-[10px] text-indigo-500 font-mono mt-0.5">
                                                                        كتاب رد: {compInfo.replyLetterNumber}
                                                                    </span>
                                                                )}
                                                                {actionSummary && (
                                                                    <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1" title={actionSummary}>
                                                                        {actionSummary}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        );
                                                    }
                                                    return (
                                                        <div className="inline-flex flex-col items-center max-w-[190px]">
                                                            <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25 flex items-center gap-1 mx-auto w-fit">
                                                                <Clock className="w-3 h-3" /> قيد الإجراء
                                                            </span>
                                                            {actionSummary && (
                                                                <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1" title={actionSummary}>
                                                                    {actionSummary}
                                                                </span>
                                                            )}
                                                        </div>
                                                    );
                                                })()}
                                            </td>

                                            {/* Margins */}
                                            <td className="p-4 max-w-xs text-xs space-y-1">
                                                {m.directorMargin && (
                                                    <p className="text-amber-600 dark:text-amber-400 line-clamp-1" title={m.directorMargin}>
                                                        <span className="font-black">المدير:</span> {m.directorMargin}
                                                    </p>
                                                )}
                                                {m.branchHeadMargin && (
                                                    <p className="text-cyan-600 dark:text-cyan-400 line-clamp-1" title={m.branchHeadMargin}>
                                                        <span className="font-black">المسؤول:</span> {m.branchHeadMargin}
                                                    </p>
                                                )}
                                            </td>

                                            {/* Actions */}
                                            <td className="p-4 text-center no-print">
                                                <div className="flex items-center justify-center gap-2">
                                                    <button
                                                        onClick={() => handleOpenMail(m)}
                                                        className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md shadow-purple-500/20 transition-all"
                                                    >
                                                        <Eye className="w-3.5 h-3.5" />
                                                        معاينة وتوجيه
                                                    </button>
                                                    {isProgrammer && (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleDeleteMail(m.id, m.number);
                                                            }}
                                                            className="p-1.5 bg-rose-500/10 text-rose-500 hover:bg-rose-600 hover:text-white rounded-xl transition-colors shadow-sm"
                                                            title="حذف هذا البريد نهائياً (صلاحية المبرمج للتجارب)"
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

            {/* Modal: Full Mail Inspection & Adding Supervisor Directive */}
            {selectedMail && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
                    <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-[2.5rem] shadow-2xl w-full max-w-3xl overflow-hidden border border-slate-200 dark:border-slate-800 animate-in zoom-in-95 font-sans" dir="rtl">
                        {/* Header */}
                        <div className="p-5 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center">
                                    <Mail className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="font-black text-base">تفاصيل البريد المحال للموظف</h3>
                                    <p className="text-xs text-slate-400 font-mono">كتاب رقم: {selectedMail.number} بتاريخ: {selectedMail.date}</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                {isProgrammer && (
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteMail(selectedMail.id, selectedMail.number)}
                                        className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-600 text-rose-600 hover:text-white rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 border border-rose-500/30 shadow-sm"
                                        title="حذف هذا البريد نهائياً (صلاحية المبرمج للتجارب)"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                        <span>حذف البريد (المبرمج)</span>
                                    </button>
                                )}
                                <button 
                                    onClick={() => setSelectedMail(null)}
                                    className="p-2 text-slate-400 hover:text-rose-500 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>

                        {/* Content */}
                        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto custom-scrollbar">
                            {/* Summary Grid */}
                            <div className="grid grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 text-xs">
                                <div>
                                    <span className="text-slate-400 block font-bold mb-1">الموظف المكلف:</span>
                                    <span className="font-black text-slate-900 dark:text-white text-sm">{selectedMail.targetEmployeeName || `موظف في ${entityNoun.the}`}</span>
                                </div>
                                <div>
                                    <span className="text-slate-400 block font-bold mb-1">الجهة الوارد منها:</span>
                                    <span className="font-black text-slate-900 dark:text-white">{selectedMail.party || 'وارد خارجي'}</span>
                                </div>
                                <div className="col-span-2">
                                    <span className="text-slate-400 block font-bold mb-1">موضوع الكتاب:</span>
                                    <span className="font-black text-slate-900 dark:text-white text-sm">{selectedMail.subject}</span>
                                </div>
                            </div>

                            {/* Director Margin */}
                            {selectedMail.directorMargin && (
                                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-1">
                                    <span className="font-black text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                                        <ShieldCheck className="w-4 h-4" /> هامش وتوجيه السيد مدير القسم
                                    </span>
                                    <p className="text-sm font-bold text-slate-800 dark:text-slate-200 leading-relaxed">
                                        {selectedMail.directorMargin}
                                    </p>
                                </div>
                            )}

                            {/* Existing Branch Head Margin */}
                            {selectedMail.branchHeadMargin && (
                                <div className="p-4 rounded-2xl bg-purple-500/10 border border-purple-500/30 space-y-1">
                                    <span className="font-black text-xs text-purple-600 dark:text-purple-400 flex items-center gap-1.5">
                                        <MessageSquare className="w-4 h-4" /> هامش {entityNoun.headTitle} المباشر
                                    </span>
                                    <p className="text-sm font-bold text-slate-800 dark:text-slate-200 leading-relaxed">
                                        {selectedMail.branchHeadMargin}
                                    </p>
                                </div>
                            )}

                            {/* Reading Status & Action Status Card */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {/* Reading Status */}
                                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                                    <span className="text-xs font-bold text-slate-400 block mb-2">موقف قراءة واطلاع الموظف</span>
                                    {getReadStatus(selectedMail).isRead ? (
                                        <div className="space-y-1">
                                            <span className="px-3 py-1 rounded-xl text-xs font-black bg-emerald-500/20 text-emerald-500 border border-emerald-500/30 inline-flex items-center gap-1">
                                                <CheckCircle className="w-3.5 h-3.5" /> تم الاطلاع وتثبيت الختم
                                            </span>
                                            <p className="text-xs font-bold text-slate-500 mt-2">
                                                المطلع: {getReadStatus(selectedMail).reader}
                                            </p>
                                            <p className="text-[11px] text-slate-400 font-mono">
                                                التوقيت: {getReadStatus(selectedMail).readAt}
                                            </p>
                                        </div>
                                    ) : (
                                        <span className="px-3 py-1 rounded-xl text-xs font-black bg-amber-500/20 text-amber-500 border border-amber-500/30 inline-flex items-center gap-1">
                                            <Clock className="w-3.5 h-3.5" /> بانتظار قراءة الموظف
                                        </span>
                                    )}
                                </div>

                                {/* Action Taken */}
                                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                                    <span className="text-xs font-bold text-slate-400 block mb-2">الإجراء المتخذ من قبل الموظف</span>
                                    {getCompletionStatus(selectedMail).isCompleted ? (
                                        <div className="space-y-1">
                                            <span className="px-3 py-1 rounded-xl text-xs font-black bg-indigo-500/20 text-indigo-500 border border-indigo-500/30 inline-flex items-center gap-1">
                                                <CheckCircle2 className="w-3.5 h-3.5" /> المعاملة منجزة رسمياً
                                            </span>
                                            {getCompletionStatus(selectedMail).replyLetterNumber && (
                                                <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mt-2">
                                                    رقم كتاب الرد: <span className="font-mono text-indigo-500">{getCompletionStatus(selectedMail).replyLetterNumber}</span>
                                                </p>
                                            )}
                                            {getCompletionStatus(selectedMail).actionNote && (
                                                <p className="text-xs text-slate-500 mt-1">
                                                    ملاحظات الإنجاز: {getCompletionStatus(selectedMail).actionNote}
                                                </p>
                                            )}
                                        </div>
                                    ) : (
                                        <span className="px-3 py-1 rounded-xl text-xs font-black bg-slate-500/20 text-slate-400 border border-slate-500/30 inline-flex items-center gap-1">
                                            <Clock className="w-3.5 h-3.5" /> قيد المتابعة والإنجاز
                                        </span>
                                    )}
                                    {/* زر مصادقة مسؤول الشعبة وتحويل مسودة الموظف إلى مدير القسم */}
                                    {(selectedMail.stage === 'employee_draft_submitted' || (selectedMail.outgoingProcedure && !selectedMail.branchHeadSignature)) && (
                                        <div className="mt-3 pt-3 border-t border-emerald-500/20">
                                            <button
                                                type="button"
                                                onClick={() => handleApproveAndForwardToDirector(selectedMail)}
                                                className="w-full h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md"
                                            >
                                                <Send className="w-4 h-4" /> مصادقة وتحويل الإجراء إلى مدير القسم
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Attachment Preview with Zoom */}
                            {selectedMail.attachment && (
                                <div className="space-y-2">
                                    <h4 className="text-xs font-black text-slate-600 dark:text-slate-300">مرفق الكتاب الرسمي:</h4>
                                    <DocumentZoomViewer 
                                        src={selectedMail.attachment} 
                                        alt={`مرفق كتاب ${selectedMail.number || ''}`}
                                        filename={`كتاب_${selectedMail.number || 'رسمي'}`}
                                    />
                                </div>
                            )}

                            {/* Supervisor Directive Form */}
                            <form onSubmit={handleAddDivisionHeadNote} className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                                <label className="block text-xs font-black text-purple-600 dark:text-purple-400">
                                    إضافة توجيه / استعجال من {entityNoun.headTitle} للموظف:
                                </label>
                                <div className="flex gap-2">
                                    <input 
                                        type="text"
                                        value={divisionHeadNote}
                                        onChange={(e) => setDivisionHeadNote(e.target.value)}
                                        placeholder="اكتب التوجيه أو طلب استعجال الإنجاز هنا..."
                                        className="flex-1 h-11 px-4 rounded-xl border border-purple-200 dark:border-purple-800 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500"
                                    />
                                    <button 
                                        type="submit" 
                                        disabled={updatingNote || !divisionHeadNote.trim()}
                                        className="px-5 h-11 bg-purple-600 hover:bg-purple-500 text-white font-black rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-md shadow-purple-500/20 disabled:opacity-50"
                                    >
                                        <Send className="w-4 h-4" />
                                        توجيه الهامش
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}
