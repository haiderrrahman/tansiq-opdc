"use client";

import React, { useEffect, useState, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, orderBy, doc, updateDoc, addDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { Mail, Eye, X, CheckCircle, Clock, Download, FileText, Send, AlertTriangle, BookOpen, User, Sparkles, Building2, Search, Check, Trash2 } from 'lucide-react';
import { STAFF_DATA } from '@/lib/staffData';
import { OFFICIAL_DEPARTMENTS, isExecutiveMarginRole, isProgrammerRole } from '@/lib/departments';
import { readStaffCache, buildQualityStaffRoster, isStaffActive } from '@/lib/qualityRoster';
import { soundEffects } from '@/lib/soundEffects';
import { AnimatePresence } from 'motion/react';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import DocumentZoomViewer from '@/components/DocumentZoomViewer';
import { logActivity } from '@/lib/activityLog';
import { useOfficialSignature } from '@/lib/officialSignatures';
import { OfficialSignatureButton } from '@/components/OfficialSignatureManager';

const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);

export default function BranchMailbox({ departmentName, theme = 'dark' }: { departmentName: string, theme?: string }) {
    const activeStaffRoster = useMemo(() => {
        const cached = readStaffCache();
        if (cached && cached.length > 0) {
            const canonical = buildQualityStaffRoster(cached);
            const filtered = canonical.filter(s => isStaffActive(s) && s.employmentStatus === 'مستمر');
            if (filtered.length > 0) return filtered;
        }
        return STAFF_DATA;
    }, []);

    const [mail, setMail] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [viewMail, setViewMail] = useState<any>(null);
    const [showCompleteForm, setShowCompleteForm] = useState(false);
    const [completionNote, setCompletionNote] = useState('');
    const [replyNumber, setReplyNumber] = useState('');
    const [showRerouteForm, setShowRerouteForm] = useState(false);
    const { user, profile } = useAuth() as any;
    const { signatureUrl } = useOfficialSignature(user, profile);
    const [attachMarginSignature, setAttachMarginSignature] = useState(true);
    
    // Filters & Search
    const [statusFilter, setStatusFilter] = useState<'all' | 'pending_margin' | 'pending_signature' | 'in_progress' | 'completed'>('all');
    const [searchQuery, setSearchQuery] = useState('');

    // States for Forwarding
    const [showForwardForm, setShowForwardForm] = useState(false);
    const [targetDepts, setTargetDepts] = useState<string[]>([]);
    const [forwardDirective, setForwardDirective] = useState('');
    const [referralTargetType, setReferralTargetType] = useState<'branch' | 'employee'>('branch');
    const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
    const [employeeSearchTerm, setEmployeeSearchTerm] = useState<string>('');

    // Director Outgoing Signature State
    const [showDirectorSignForm, setShowDirectorSignForm] = useState(false);
    const [directorSignNote, setDirectorSignNote] = useState('موافق للتصدير حسب الأصول والضوابط.');
    const [isSigningOutgoing, setIsSigningOutgoing] = useState(false);

    useEffect(() => {
        const q = query(collection(db, 'admin_mail'), orderBy('timestamp', 'desc'));
        const unsub = onSnapshot(q, (snap) => {
            const allMail = snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
            const filteredMail = allMail.filter(m => {
                if (departmentName === 'مكتب مدير القسم') {
                    // البريد الوارد الخاص بالشعب الأخرى (غير شعبة الإدارة والحاسبة) يبقى خاصاً بالشعبة ولا يظهر لمدير القسم
                    if (m.type === 'وارد' && (m.divisionOnly === true || m.stage === 'at_division')) return false;
                    const isAwaitingMargin = m.status === 'بانتظار تهميش الإدارة العليا' || m.stage === 'awaiting_director_margin' || (m.type === 'وارد' && !m.directorMargin);
                    const forwards = safeArray(m.forwardedTo);
                    const isForwardedToDirector = forwards.some(f => (typeof f === 'string' ? f : f.department) === 'مكتب مدير القسم');
                    const isMarginedByDirector = !!m.directorMargin;
                    const isAwaitingSignature = m.stage === 'awaiting_manager_signature' || m.status === 'بانتظار توقيع ومصادقة مدير القسم' || (m.type === 'صادر' && m.isDraft && !m.managerSignature);
                    return isAwaitingMargin || isForwardedToDirector || isMarginedByDirector || isAwaitingSignature;
                }
                const forwards = safeArray(m.forwardedTo);
                return forwards.some(f => (typeof f === 'string' ? f : f.department) === departmentName);
            });
            setMail(filteredMail);
            setLoading(false);
        }, (err) => {
            console.error(err);
            setLoading(false);
        });
        return () => unsub();
    }, [departmentName]);

    const filteredList = useMemo(() => {
        return mail.filter(m => {
            const myForward = safeArray(m.forwardedTo).find(f => (typeof f === 'string' ? f : f.department) === departmentName);
            const isCompleted = myForward ? myForward.status === 'منجز' || myForward.status === 'تم التوقيع والمصادقة' : (m.status === 'محال للشعبة' || m.status === 'محال للموظف' || !!m.directorMargin || m.status === 'موقع من مدير القسم - محال لوحدة الصادر' || m.isIssued);
            const isAwaitingMargin = m.type !== 'صادر' && (m.status === 'بانتظار تهميش الإدارة العليا' || m.stage === 'awaiting_director_margin' || !m.directorMargin);
            const isAwaitingSignature = m.type === 'صادر' && (m.stage === 'awaiting_manager_signature' || m.status === 'بانتظار توقيع ومصادقة مدير القسم' || !m.managerSignature);

            if (statusFilter === 'pending_margin' && !isAwaitingMargin) return false;
            if (statusFilter === 'pending_signature' && !isAwaitingSignature) return false;
            if (statusFilter === 'in_progress' && (isCompleted || isAwaitingMargin || isAwaitingSignature)) return false;
            if (statusFilter === 'completed' && !isCompleted) return false;

            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                const num = m.number?.toLowerCase() || '';
                const subj = m.subject?.toLowerCase() || '';
                const party = m.party?.toLowerCase() || '';
                const prep = m.preparedBy?.toLowerCase() || '';
                const originNum = m.originMailNumber?.toLowerCase() || '';
                if (!num.includes(q) && !subj.includes(q) && !party.includes(q) && !prep.includes(q) && !originNum.includes(q)) return false;
            }
            return true;
        });
    }, [mail, statusFilter, searchQuery, departmentName]);

    const uncompletedCount = useMemo(() => {
        return mail.filter(m => {
            if (m.type === 'صادر') {
                return !m.managerSignature || m.stage === 'awaiting_manager_signature';
            }
            const myForward = safeArray(m.forwardedTo).find(f => (typeof f === 'string' ? f : f.department) === departmentName);
            if (myForward) return myForward.status !== 'منجز';
            return m.status === 'بانتظار تهميش الإدارة العليا' || m.stage === 'awaiting_director_margin' || !m.directorMargin;
        }).length;
    }, [mail, departmentName]);

    const handleViewMail = async (m: any) => {
        setViewMail(m);
        try {
            await logActivity(
                profile || user,
                'قراءة كتاب',
                `تمت قراءة/معاينة كتاب (${m.type || 'بريد'}) رقم: ${m.number || '-'} بعنوان: "${m.subject || '-'}"`,
                {
                    mailId: m.id,
                    mailNumber: m.number,
                    subject: m.subject,
                    department: departmentName,
                }
            );
        } catch {}
        const forwards = safeArray(m.forwardedTo);
        const myForwardIndex = forwards.findIndex(f => (typeof f === 'string' ? f : f.department) === departmentName);
        
        if (myForwardIndex !== -1) {
            const myForward = forwards[myForwardIndex];
            if (typeof myForward !== 'string' && !myForward.readAt) {
                try {
                    const updatedForwards = [...forwards];
                    updatedForwards[myForwardIndex] = {
                        ...myForward,
                        readAt: new Date().toISOString(),
                        readBy: profile?.name || user?.email || 'موظف'
                    };
                    
                    await updateDoc(doc(db, 'admin_mail', m.id), {
                        forwardedTo: updatedForwards
                    });
                    
                    setViewMail({ ...m, forwardedTo: updatedForwards });
                } catch (error) {
                    console.error("Failed to mark mail as read", error);
                }
            }
        }
    };

    const handleCompleteMail = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!viewMail) return;
        
        try {
            const updatedForwards = safeArray(viewMail.forwardedTo).map(f => {
                const fDept = typeof f === 'string' ? f : f.department;
                if (fDept === departmentName) {
                    return {
                        ...f,
                        status: 'منجز',
                        completionNote: completionNote,
                        replyNumber: replyNumber,
                        completionDate: new Date().toISOString()
                    };
                }
                return f;
            });

            await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                forwardedTo: updatedForwards
            });

            setViewMail({ ...viewMail, forwardedTo: updatedForwards });
            setShowCompleteForm(false);
            setCompletionNote('');
            setReplyNumber('');
            setForwardDirective('');
        } catch (error) {
            globalShowAlert('حدث خطأ أثناء تحديث حالة البريد');
        }
    };

    const handleRerouteMail = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!viewMail) return;

        if (referralTargetType === 'branch' && targetDepts.length === 0) {
            globalShowAlert('يرجى تحديد شعبة واحدة على الأقل للإحالة');
            return;
        }

        if (referralTargetType === 'employee' && !selectedEmployeeId) {
            globalShowAlert('يرجى تحديد الموظف المعني للإحالة المباشرة');
            return;
        }

        const currentRole = profile?.role || user?.role || '';
        const isExecutive = isExecutiveMarginRole(currentRole);
        const isDirectorOffice = departmentName === 'مكتب مدير القسم';

        if (isDirectorOffice && !isExecutive) {
            globalShowAlert('عذراً، صلاحية التهميش والمصادقة على الكتب الرسمية محصورة بمدير القسم ووكيل مدير القسم حصراً.');
            return;
        }
        
        try {
            const timestamp = new Date().toISOString();
            const isDeputy = ['deputy_manager_1', 'deputy_manager_2', 'وكيل مدير قسم', 'وكيل مدير القسم'].includes(currentRole.toLowerCase().trim());
            const signerName = profile?.name || user?.displayName || (isDeputy ? 'وكيل مدير القسم' : 'علي صباح حسن');
            const signerTitle = isDirectorOffice 
                ? (isDeputy ? 'وكيل مدير قسم التنسيق والمتابعة المركزي' : 'مدير قسم التنسيق والمتابعة المركزي') 
                : 'مسؤول الشعبة';
            const directiveText = forwardDirective || 'يرجى الاطلاع واتخاذ اللازم حسب الاختصاص والضوابط.';

            const updatedForwards = safeArray(viewMail.forwardedTo).map(f => {
                const fDept = typeof f === 'string' ? f : f.department;
                if (fDept === departmentName) {
                    return {
                        ...f,
                        status: 'منجز',
                        completionNote: referralTargetType === 'employee' ? 'تم التهميش والإحالة المباشرة للموظف المعني' : 'تم التهميش والإحالة للشعبة المعنية',
                        completionDate: timestamp
                    };
                }
                return f;
            });

            if (isDirectorOffice && !updatedForwards.some(f => (typeof f === 'string' ? f : f.department) === 'الإدارة والحاسبة')) {
                updatedForwards.push({
                    department: 'الإدارة والحاسبة',
                    directive: 'نسخة للأرشفة والتوثيق المركزي',
                    timestamp: timestamp,
                    status: 'منجز',
                    reroutedFrom: departmentName
                });
            }

            let updatePayload: any = {
                stage: referralTargetType === 'employee' ? 'forwarded_employee' : 'forwarded_branch',
                status: referralTargetType === 'employee' ? 'محال للموظف' : 'محال للشعبة'
            };

            const attachedSigImage = attachMarginSignature && signatureUrl ? signatureUrl : '';

            // تهميش الإدارة العليا حصراً لمدير القسم ووكيل مدير القسم
            if (isExecutive) {
                updatePayload.directorMargin = {
                    marginText: directiveText,
                    marginedBy: signerName,
                    marginedByTitle: signerTitle,
                    timestamp: timestamp,
                    targetType: referralTargetType,
                    ...(attachedSigImage ? { signatureImage: attachedSigImage } : {})
                };
            }

            if (referralTargetType === 'employee') {
                const emp = activeStaffRoster.find(s => s.id === selectedEmployeeId || s.name === selectedEmployeeId);
                if (emp) {
                    updatePayload.targetEmployeeId = emp.id;
                    updatePayload.targetEmployeeName = emp.name;
                    updatePayload.targetEmployeeDepartment = emp.department;
                    updatePayload.targetEmployeePosition = emp.position || emp.jobTitle;
                    updatePayload.supervisorSeen = false;

                    updatedForwards.push({
                        department: emp.department,
                        forEmployee: emp.name,
                        employeeId: emp.id,
                        directive: directiveText,
                        timestamp: timestamp,
                        status: 'قيد الإنجاز',
                        reroutedFrom: departmentName,
                        signature: {
                            name: signerName,
                            title: signerTitle,
                            timestamp: timestamp,
                            ...(attachedSigImage ? { signatureImage: attachedSigImage } : {})
                        }
                    });
                }
            } else {
                for (const dept of targetDepts) {
                    updatedForwards.push({
                        department: dept,
                        directive: directiveText,
                        timestamp: timestamp,
                        status: 'قيد الإنجاز',
                        reroutedFrom: departmentName,
                        signature: {
                            name: signerName,
                            title: signerTitle,
                            timestamp: timestamp,
                            ...(attachedSigImage ? { signatureImage: attachedSigImage } : {})
                        }
                    });
                }
            }

            // خطوة إضافية إلزامية بالأتمتة الحكومية: إرسال نسخة محفوظة لوحدة الأرشفة بعد تهميش مدير القسم
            if (isExecutive) {
                updatedForwards.push({
                    department: 'الإدارة والحاسبة',
                    unit: 'وحدة الأرشفة',
                    directive: `نسخة محفوظة للأرشفة المركزية بعد تهميش ومصادقة السيد مدير القسم (${signerName}).`,
                    status: 'مؤرشف بتهميش المدير',
                    timestamp: timestamp,
                    isArchiveCopy: true,
                    archiveStage: 'director_margin',
                    signature: {
                        name: signerName,
                        title: signerTitle,
                        timestamp: timestamp,
                        ...(attachedSigImage ? { signatureImage: attachedSigImage } : {})
                    }
                });

                const currentArchiveCopies = Array.isArray(viewMail.archivedCopies) ? [...viewMail.archivedCopies] : [];
                currentArchiveCopies.push({
                    unit: 'وحدة الأرشفة',
                    stage: 'director_margin',
                    timestamp: timestamp,
                    marginText: directiveText,
                    archivedBy: signerName
                });
                updatePayload.archivedCopies = currentArchiveCopies;
                updatePayload.hasArchiveCopy = true;
            }

            updatePayload.forwardedTo = updatedForwards;

            await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                ...updatePayload
            });

            try {
                await logActivity(
                    profile || user,
                    isExecutive ? 'تهميش وإحالة بريد' : 'إعادة توجيه بريد',
                    `تم تهميش وإحالة البريد (${viewMail.subject || viewMail.number || 'معاملة'}) إلى ${referralTargetType === 'employee' ? `الموظف (${updatePayload.targetEmployeeName || selectedEmployeeId})` : targetDepts.join(', ')}`,
                    { department: departmentName, mailId: viewMail.id }
                );
            } catch {}

            soundEffects.playSuccessChime();
            setViewMail({ ...viewMail, ...updatePayload });
            setShowRerouteForm(false);
            setTargetDepts([]);
            setSelectedEmployeeId('');
            setForwardDirective('');
            globalShowAlert(referralTargetType === 'employee' ? 'تم تهميش الكتاب وإحالته للموظف بنجاح (مع إشعار مسؤوله المباشر)' : 'تم تهميش الكتاب وإحالته للشعبة بنجاح', 'success');
        } catch (error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء تهميش وإحالة الكتاب');
        }
    };

    const handleForwardAsCircular = async () => {
        if (!viewMail) return;
        
        globalShowConfirm('هل أنت متأكد من تحويل هذا البريد كتعميم مركزي ليعمم على الشعب؟', async () => {
            try {
                // Add to admin_broadcasts
                await addDoc(collection(db, 'admin_broadcasts'), {
                    title: viewMail.subject,
                    details: `تعميم محول من الإدارة:\nرقم الكتاب: ${viewMail.number}\nتاريخ الكتاب: ${viewMail.date}\nالجهة الوارد منها: ${viewMail.party || '-'}`,
                    type: 'instruction',
                    timestamp: serverTimestamp(),
                    createdBy: profile?.name || user?.email || 'مدير القسم',
                    creatorId: profile?.uid || user?.uid,
                    department: 'الإدارة والحاسبة',
                    status: 'pending_admin',
                    attachment: null, // مرجعي من البريد الأصلي عبر mailId لمنع تكرار وتضخم قاعدة البيانات
                    mailId: viewMail.id
                });
                
                const updatedForwards = safeArray(viewMail.forwardedTo).map(f => {
                    const fDept = typeof f === 'string' ? f : f.department;
                    if (fDept === departmentName) {
                        return {
                            ...f,
                            status: 'منجز',
                            completionNote: 'تم تحويله كتعميم مركزي',
                            completionDate: new Date().toISOString()
                        };
                    }
                    return f;
                });

                await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                    forwardedTo: updatedForwards
                });
                
                setViewMail({ ...viewMail, forwardedTo: updatedForwards });
                setShowCompleteForm(false);
                setShowRerouteForm(false);
                globalShowAlert('تم تحويل الكتاب كتعميم بنجاح', 'success');
            } catch (error) {
                console.error(error);
                globalShowAlert('حدث خطأ أثناء تحويل البريد كتعميم');
            }
        });
    };

    const handleDirectorSignOutgoing = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!viewMail) return;
        const currentRole = profile?.role || user?.role || '';
        if (!isExecutiveMarginRole(currentRole)) {
            globalShowAlert('عذراً، صلاحية التوقيع والمصادقة على الكتب الصادرة محصورة بمدير القسم ووكيل مدير القسم حصراً.');
            return;
        }
        setIsSigningOutgoing(true);
        try {
            const timestamp = new Date().toISOString();
            const isDeputy = ['deputy_manager_1', 'deputy_manager_2', 'وكيل مدير قسم', 'وكيل مدير القسم'].includes(currentRole.toLowerCase().trim());
            const signerName = profile?.name || user?.displayName || (isDeputy ? 'وكيل مدير القسم' : 'علي صباح حسن');
            const signerTitle = isDeputy ? 'وكيل مدير قسم التنسيق والمتابعة المركزي' : 'مدير قسم التنسيق والمتابعة المركزي';
            const notesText = directorSignNote.trim() || 'تمت المصادقة والتوقيع للتصدير حسب الأصول والضوابط';

            const forwards = safeArray(viewMail.forwardedTo);
            const updatedForwards = forwards.map(f => {
                const fDept = typeof f === 'string' ? f : f.department;
                if (fDept === 'مكتب مدير القسم') {
                    return {
                        ...(typeof f === 'string' ? { department: f } : f),
                        status: 'تم التوقيع والمصادقة',
                        completionDate: timestamp,
                        signature: { name: signerName, title: signerTitle, timestamp }
                    };
                }
                return f;
            });

            // إحالة الكتاب الصادر الموقع حصرياً إلى وحدة الصادر (شعبة الإدارة والحاسبة) كونها خاصة بالقسم
            updatedForwards.push({
                department: 'الإدارة والحاسبة',
                unit: 'وحدة الصادر',
                directive: `موقع ومصادق رسمياً من ${signerTitle} (${signerName}) — يرجى منح رقم وتاريخ الصادر وتصديره رسمياً.`,
                status: 'بانتظار رقم الصادر والتصدير',
                timestamp: timestamp,
                signature: { name: signerName, title: signerTitle, timestamp }
            });

            const updatePayload: any = {
                managerSignature: {
                    name: signerName,
                    title: signerTitle,
                    timestamp: timestamp,
                    notes: notesText
                },
                isApprovedByManager: true,
                stage: 'ready_for_outgoing_issuance',
                status: 'موقع من مدير القسم - محال لوحدة الصادر',
                forwardedTo: updatedForwards,
                signedAt: timestamp
            };

            await updateDoc(doc(db, 'admin_mail', viewMail.id), updatePayload);

            try {
                await logActivity(
                    profile || user,
                    'توقيع ومصادقة كتاب صادر',
                    `قام مدير القسم بتوقيع ومصادقة الكتاب الصادر (${viewMail.subject || viewMail.number}) وإحالته لوحدة الصادر بشعبة الإدارة لمنح رقم الصادر والتصدير.`,
                    { department: 'مكتب مدير القسم', mailId: viewMail.id }
                );
            } catch {}

            soundEffects.playSuccessChime();
            setViewMail({ ...viewMail, ...updatePayload });
            setShowDirectorSignForm(false);
            globalShowAlert('تم توقيع ومصادقة الكتاب الصادر بنجاح وإحالته مباشرة إلى وحدة الصادر بشعبة الإدارة لمنح رقم وتاريخ الصادر الرسمي.', 'success');
        } catch (err) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء توقيع ومصادقة الكتاب الصادر');
        } finally {
            setIsSigningOutgoing(false);
        }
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
                if (viewMail?.id === mailId) {
                    setViewMail(null);
                    setShowCompleteForm(false);
                    setShowRerouteForm(false);
                    setShowDirectorSignForm(false);
                }
                soundEffects.playSuccessChime();
                globalShowAlert('تم حذف البريد بنجاح (صلاحية المبرمج)', 'success');
                await logActivity(profile || user, 'حذف بريد', `قام المبرمج بحذف البريد ${label} [معرف: ${mailId}] من البريد المحول`, { mailId, mailNumber });
            } catch (error: any) {
                console.error('Error deleting mail:', error);
                globalShowAlert('تعذر حذف البريد: ' + (error?.message || 'خطأ في الصلاحيات'), 'error');
            }
        });
    };

    if (loading) {
        return <div className="p-10 flex justify-center"><div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div></div>;
    }

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-2 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3">
                    <Mail className="w-6 h-6 text-indigo-400"/> البريد المحول ({departmentName})
                </h3>
                {uncompletedCount > 0 && (
                    <span className="px-4 py-2 bg-rose-500/10 border border-rose-500/20 text-rose-500 rounded-xl text-sm font-black animate-pulse">
                        يوجد {uncompletedCount} بريد قيد الإنجاز / بانتظار التهميش والتوقيع
                    </span>
                )}
            </div>

            {/* Search & Status Filter Toolbar */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 bg-white/40 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700">
                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        type="button"
                        onClick={() => setStatusFilter('all')}
                        className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all ${
                            statusFilter === 'all'
                                ? 'bg-indigo-600 text-white shadow-md'
                                : 'bg-slate-200 dark:bg-slate-700/70 text-slate-700 dark:text-slate-300 hover:bg-slate-300'
                        }`}
                    >
                        الكل ({mail.length})
                    </button>
                    {departmentName === 'مكتب مدير القسم' && (
                        <>
                            <button
                                type="button"
                                onClick={() => setStatusFilter('pending_margin')}
                                className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all ${
                                    statusFilter === 'pending_margin'
                                        ? 'bg-amber-500 text-slate-950 shadow-md font-black'
                                        : 'bg-amber-500/10 text-amber-500 border border-amber-500/30 hover:bg-amber-500/20'
                                }`}
                            >
                                بانتظار التهميش ({mail.filter(m => m.type !== 'صادر' && (m.status === 'بانتظار تهميش الإدارة العليا' || m.stage === 'awaiting_director_margin' || !m.directorMargin)).length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setStatusFilter('pending_signature')}
                                className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all ${
                                    statusFilter === 'pending_signature'
                                        ? 'bg-purple-600 text-white shadow-md font-black'
                                        : 'bg-purple-500/10 text-purple-400 border border-purple-500/30 hover:bg-purple-500/20'
                                }`}
                            >
                                ✍️ بانتظار توقيع الصادر ({mail.filter(m => m.type === 'صادر' && (m.stage === 'awaiting_manager_signature' || !m.managerSignature)).length})
                            </button>
                        </>
                    )}
                    <button
                        type="button"
                        onClick={() => setStatusFilter('in_progress')}
                        className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all ${
                            statusFilter === 'in_progress'
                                ? 'bg-sky-600 text-white shadow-md'
                                : 'bg-sky-500/10 text-sky-500 border border-sky-500/30 hover:bg-sky-500/20'
                        }`}
                    >
                        قيد الإنجاز
                    </button>
                    <button
                        type="button"
                        onClick={() => setStatusFilter('completed')}
                        className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all ${
                            statusFilter === 'completed'
                                ? 'bg-emerald-600 text-white shadow-md'
                                : 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/30 hover:bg-emerald-500/20'
                        }`}
                    >
                        المنجز
                    </button>
                </div>

                <div className="relative w-full md:w-80">
                    <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        placeholder="بحث برقم الكتاب، الموضوع، الجهة..."
                        className="w-full pr-10 pl-3 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                </div>
            </div>

            <div className="overflow-x-auto custom-scrollbar bg-white/60 dark:bg-[#0a1c13]/60 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl">
                <table className="w-full text-right text-sm">
                    <thead className="bg-slate-50/80 dark:bg-slate-800/80 text-indigo-700 dark:text-indigo-400">
                        <tr>
                            <th className="p-4 font-black">رقم الكتاب</th>
                            <th className="p-4 font-black">التاريخ</th>
                            <th className="p-4 font-black">الجهة الوارد / الصادر إليها</th>
                            <th className="p-4 font-black">الموضوع والبيانات</th>
                            <th className="p-4 font-black">الحالة</th>
                            <th className="p-4 font-black text-center">إدارة</th>
                        </tr>
                    </thead>
                    <tbody className="text-slate-600 dark:text-slate-200 font-bold divide-y divide-slate-200 dark:divide-slate-700/50">
                        {filteredList.length === 0 ? (
                            <tr><td colSpan={6} className="p-8 text-center text-slate-500 dark:text-slate-400 font-bold">لا يوجد بريد يطابق البحث أو التصفية الحالية.</td></tr>
                        ) : filteredList.map(m => {
                            const myForward = safeArray(m.forwardedTo).find(f => (typeof f === 'string' ? f : f.department) === departmentName);
                            const isCompleted = myForward ? (myForward.status === 'منجز' || myForward.status === 'تم التوقيع والمصادقة') : (m.status === 'محال للشعبة' || m.status === 'محال للموظف' || !!m.directorMargin || m.status === 'موقع من مدير القسم - محال لوحدة الصادر' || m.isIssued);
                            const isAwaitingMargin = m.type !== 'صادر' && (m.status === 'بانتظار تهميش الإدارة العليا' || m.stage === 'awaiting_director_margin' || !m.directorMargin);
                            const isOutgoingDraft = m.type === 'صادر' && (m.stage === 'awaiting_manager_signature' || !m.managerSignature);
                            const isOutgoingSigned = m.type === 'صادر' && (!!m.managerSignature || m.stage === 'ready_for_outgoing_issuance');
                            
                            return (
                                <tr key={m.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors">
                                    <td className="p-4 font-mono font-black">{m.number}</td>
                                    <td className="p-4 text-slate-500 dark:text-slate-400">{m.date}</td>
                                    <td className="p-4 max-w-[150px] truncate" title={m.party}>{m.party || '-'}</td>
                                    <td className="p-4 max-w-[260px]">
                                        <div className="font-bold text-slate-800 dark:text-white truncate" title={m.subject}>{m.subject}</div>
                                        {m.type === 'صادر' ? (
                                            <div className="mt-1 flex items-center gap-1 text-[11px] font-black text-purple-600 dark:text-purple-400">
                                                <span>✍️ صادر أعده: {m.preparedBy || m.createdByEmployeeName || 'الموظف المعني'} ({m.sourceDepartment || 'الشعبة'})</span>
                                                {m.originMailNumber && <span className="text-slate-400">• رداً على وارد: {m.originMailNumber}</span>}
                                            </div>
                                        ) : m.targetEmployeeName ? (
                                            <div className="mt-1 flex items-center gap-1 text-[11px] font-black text-purple-600 dark:text-purple-400">
                                                <span>👤 محال للموظف: {m.targetEmployeeName}</span>
                                            </div>
                                        ) : null}
                                    </td>
                                    <td className="p-4">
                                        {isOutgoingDraft ? (
                                            <span className="px-2.5 py-1 rounded-lg text-xs font-black border flex items-center gap-1 w-max bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-500/30">
                                                <Clock className="w-3 h-3 text-purple-500 animate-spin"/>
                                                بانتظار توقيع المدير
                                            </span>
                                        ) : isOutgoingSigned ? (
                                            <span className="px-2.5 py-1 rounded-lg text-xs font-black border flex items-center gap-1 w-max bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30">
                                                <CheckCircle className="w-3 h-3 text-sky-500"/>
                                                موقع - محال للصادر
                                            </span>
                                        ) : isAwaitingMargin ? (
                                            <span className="px-2.5 py-1 rounded-lg text-xs font-black border flex items-center gap-1 w-max bg-amber-500/10 text-amber-500 border-amber-500/20">
                                                <Clock className="w-3 h-3"/>
                                                بانتظار التهميش
                                            </span>
                                        ) : isCompleted ? (
                                            <span className="px-2.5 py-1 rounded-lg text-xs font-black border flex items-center gap-1 w-max bg-emerald-500/10 text-emerald-500 border-emerald-500/20">
                                                <CheckCircle className="w-3 h-3"/>
                                                منجز
                                            </span>
                                        ) : (
                                            <span className="px-2.5 py-1 rounded-lg text-xs font-black border flex items-center gap-1 w-max bg-sky-500/10 text-sky-500 border-sky-500/20">
                                                <Clock className="w-3 h-3"/>
                                                قيد الإنجاز
                                            </span>
                                        )}
                                    </td>
                                    <td className="p-4 text-center">
                                        <div className="flex items-center justify-center gap-2">
                                            <button onClick={() => handleViewMail(m)} className="p-2 bg-indigo-500/10 text-indigo-500 rounded-xl hover:bg-indigo-500 hover:text-white transition-colors" title="عرض التفاصيل">
                                                <Eye className="w-4 h-4"/>
                                            </button>
                                            {isProgrammer && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleDeleteMail(m.id, m.number);
                                                    }}
                                                    className="p-2 bg-rose-500/10 text-rose-500 hover:bg-rose-600 hover:text-white rounded-xl transition-colors shadow-sm"
                                                    title="حذف هذا البريد نهائياً (صلاحية المبرمج للتجارب)"
                                                >
                                                    <Trash2 className="w-4 h-4"/>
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

            <AnimatePresence>
                {viewMail && (
                    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 font-sans" dir="rtl">
                        <div className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-3xl overflow-hidden border border-slate-300/60 dark:border-slate-700 flex flex-col max-h-[90vh]">
                            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40">
                                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                                    <FileText className="w-5 h-5 text-indigo-400"/>
                                    <span>{viewMail.type === 'صادر' ? 'تفاصيل مسودة الكتاب الصادر' : 'تفاصيل البريد المحول'}</span>
                                </h3>
                                <div className="flex items-center gap-2">
                                    {isProgrammer && (
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteMail(viewMail.id, viewMail.number)}
                                            className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-600 text-rose-600 hover:text-white rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 border border-rose-500/30 shadow-sm"
                                            title="حذف هذا البريد نهائياً (صلاحية المبرمج للتجارب)"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                            <span>حذف البريد (المبرمج)</span>
                                        </button>
                                    )}
                                    <button type="button" onClick={() => { setViewMail(null); setShowCompleteForm(false); setShowRerouteForm(false); setShowDirectorSignForm(false); }} className="text-slate-500 hover:text-rose-400 p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all"><X className="w-5 h-5" /></button>
                                </div>
                            </div>
                            
                            <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-6">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">الموضوع</p>
                                        <p className="font-black text-slate-800 dark:text-white">{viewMail.subject}</p>
                                    </div>
                                    <div className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">الجهة الواردة / الصادرة</p>
                                        <p className="font-black text-slate-800 dark:text-white">{viewMail.party || '-'}</p>
                                    </div>
                                    <div className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">رقم وتاريخ الكتاب</p>
                                        <p className="font-black text-slate-800 dark:text-white font-mono">{viewMail.number} | {viewMail.date}</p>
                                    </div>
                                    <div className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                        <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">نوع البريد</p>
                                        <span className={`px-3 py-1 rounded-lg text-xs font-black border ${viewMail.type === 'صادر' ? 'bg-purple-500/10 text-purple-500 border-purple-500/20' : 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'}`}>{viewMail.type}</span>
                                    </div>
                                </div>

                                {viewMail.type === 'صادر' && (
                                    <div className="bg-purple-50 dark:bg-purple-950/20 p-5 rounded-2xl border-2 border-purple-300 dark:border-purple-800/40">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 mb-3 border-b border-purple-200 dark:border-purple-800/50">
                                            <h4 className="font-black text-purple-700 dark:text-purple-300 flex items-center gap-2 text-sm sm:text-base">
                                                <Sparkles className="w-5 h-5 text-amber-500"/>
                                                <span>مسودة كتاب صادر مرفوعة لمصادقة وتوقيع مدير القسم</span>
                                            </h4>
                                            <span className={`px-3 py-1 rounded-xl text-xs font-black w-max ${viewMail.managerSignature ? 'bg-emerald-500 text-white' : 'bg-purple-600 text-white animate-pulse'}`}>
                                                {viewMail.managerSignature ? 'تمت المصادقة والتوقيع' : 'بانتظار توقيع المدير'}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs mb-3">
                                            <div className="bg-white/70 dark:bg-slate-900/60 p-3 rounded-xl border border-purple-100 dark:border-purple-900/30">
                                                <span className="text-slate-500 dark:text-slate-400 font-bold block mb-0.5">الموظف المعني المكلف بالإعداد:</span>
                                                <span className="font-black text-slate-800 dark:text-white">{viewMail.preparedBy || viewMail.createdByEmployeeName || 'الموظف المعني'} ({viewMail.sourceDepartment || 'الشعبة'})</span>
                                            </div>
                                            <div className="bg-white/70 dark:bg-slate-900/60 p-3 rounded-xl border border-purple-100 dark:border-purple-900/30">
                                                <span className="text-slate-500 dark:text-slate-400 font-bold block mb-0.5">الجهة الصادر إليها (الموجه له الكتاب):</span>
                                                <span className="font-black text-purple-700 dark:text-purple-300">{viewMail.party || 'جهة خارجية'}</span>
                                            </div>
                                            {viewMail.originMailNumber && (
                                                <div className="sm:col-span-2 bg-indigo-50/60 dark:bg-indigo-950/30 p-3 rounded-xl border border-indigo-100 dark:border-indigo-900/30">
                                                    <span className="text-indigo-600 dark:text-indigo-400 font-bold block mb-0.5">إجابة على معاملة الوارد رقم:</span>
                                                    <span className="font-black text-slate-800 dark:text-white font-mono">({viewMail.originMailNumber}) - {viewMail.originMailSubject || ''}</span>
                                                </div>
                                            )}
                                        </div>
                                        {(viewMail.employeeNotes || viewMail.notes) && (
                                            <div className="bg-white/70 dark:bg-slate-900/60 p-3 rounded-xl border border-purple-100 dark:border-purple-900/30 text-xs">
                                                <span className="text-slate-500 dark:text-slate-400 font-bold block mb-1">شرح وملاحظة الموظف حول الكتاب:</span>
                                                <p className="font-bold text-slate-700 dark:text-slate-300 leading-relaxed">{viewMail.employeeNotes || viewMail.notes}</p>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {(() => {
                                    const myForward = safeArray(viewMail.forwardedTo).find(f => (typeof f === 'string' ? f : f.department) === departmentName);
                                    const isDirectorOffice = departmentName === 'مكتب مدير القسم';
                                    if (!myForward && !isDirectorOffice) return null;
                                    
                                    const isCompleted = myForward ? (myForward.status === 'منجز' || myForward.status === 'تم التوقيع والمصادقة') : (viewMail.status === 'محال للشعبة' || viewMail.status === 'محال للموظف' || !!viewMail.directorMargin || !!viewMail.managerSignature);
                                    const directiveText = myForward?.directive || viewMail.directorMargin?.marginText || (viewMail.type === 'صادر' ? 'مسودة كتاب صادر مرفوعة لمدير القسم للتوقيع والمصادقة ثم الإحالة لوحدة الصادر.' : 'الكتاب بانتظار تهميش ومصادقة الإدارة العليا وتوجيهه للجهة المختصة.');
                                    const signatureInfo = viewMail.managerSignature ? {
                                        name: viewMail.managerSignature.name,
                                        title: viewMail.managerSignature.title || viewMail.managerSignature.role,
                                        timestamp: viewMail.managerSignature.timestamp,
                                        note: viewMail.managerSignature.notes,
                                        signatureImage: viewMail.managerSignature.signatureImage || ''
                                    } : (myForward?.signature || (viewMail.directorMargin ? {
                                        name: viewMail.directorMargin.marginedBy,
                                        title: viewMail.directorMargin.marginedByTitle,
                                        timestamp: viewMail.directorMargin.timestamp,
                                        note: viewMail.directorMargin.marginText,
                                        signatureImage: viewMail.directorMargin.signatureImage || ''
                                    } : null));
                                    
                                    return (
                                        <div className="bg-indigo-50 dark:bg-indigo-900/10 p-5 rounded-2xl border border-indigo-200 dark:border-indigo-800/30">
                                            <div className="flex justify-between items-start mb-4">
                                                <h4 className="font-black text-indigo-600 dark:text-indigo-400 flex items-center gap-2"><Mail className="w-5 h-5"/> التوجيه والهامش</h4>
                                                <span className={`px-3 py-1 rounded-xl text-xs font-black flex items-center gap-1 ${isCompleted ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-white'}`}>
                                                    {isCompleted ? <CheckCircle className="w-3 h-3"/> : <Clock className="w-3 h-3"/>}
                                                    {isCompleted ? 'تم الإنجاز / المصادقة' : 'بانتظار التهميش أو التوقيع'}
                                                </span>
                                            </div>
                                            
                                            <p className="text-sm font-bold text-slate-700 dark:text-slate-300 bg-white/50 dark:bg-[#0a1c13]/50 p-4 rounded-xl border border-indigo-100 dark:border-indigo-800/20 mb-4 leading-relaxed">
                                                {directiveText}
                                            </p>
                                            
                                            {signatureInfo && (
                                                <div className="flex justify-end">
                                                    <div className="inline-block p-4 bg-white dark:bg-slate-800 rounded-xl border-2 border-indigo-200 dark:border-indigo-800 shadow-md transform rotate-[-1deg] min-w-[200px]">
                                                        <div className="border-b-2 border-dashed border-indigo-100 dark:border-indigo-700 pb-2 mb-2">
                                                            <p className="text-xs font-black text-indigo-600 dark:text-indigo-400 text-center">ختم المصادقة والتوقيع الإلكتروني</p>
                                                        </div>
                                                        {signatureInfo.signatureImage && (
                                                            <div className="my-2 px-3 py-1.5 rounded-xl bg-white flex items-center justify-center border border-slate-200">
                                                                <img
                                                                    src={signatureInfo.signatureImage}
                                                                    alt={`توقيع ${signatureInfo.name}`}
                                                                    className="max-h-16 max-w-[190px] object-contain select-none"
                                                                />
                                                            </div>
                                                        )}
                                                        <p className="text-sm font-black text-slate-800 dark:text-white text-center">{signatureInfo.name}</p>
                                                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400 text-center mt-1">{signatureInfo.title}</p>
                                                        {signatureInfo.note && (
                                                            <p className="text-[11px] text-indigo-600 dark:text-indigo-300 text-center mt-1 font-bold">&quot;{signatureInfo.note}&quot;</p>
                                                        )}
                                                        <p className="text-[10px] text-slate-400 text-center mt-2 font-mono" dir="ltr">{new Date(signatureInfo.timestamp).toLocaleString('en-GB')}</p>
                                                    </div>
                                                </div>
                                            )}

                                            {viewMail.managerSignature && viewMail.type === 'صادر' && (
                                                <div className="mt-4 p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 rounded-xl text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                                                    <span>🏛️ محال لوحدة الصادر (شعبة الإدارة والحاسبة) لمنح رقم وتاريخ الصادر والتصدير الرسمي.</span>
                                                    <span className="px-2 py-0.5 bg-emerald-500 text-white rounded-lg text-[10px]">جاهز للإصدار</span>
                                                </div>
                                            )}

                                            {isCompleted && myForward && viewMail.type !== 'صادر' && (
                                                <div className="mt-6 pt-4 border-t border-indigo-200/50 dark:border-indigo-800/30">
                                                    <h5 className="text-sm font-black text-emerald-600 dark:text-emerald-400 mb-2">معلومات الإنجاز:</h5>
                                                    <div className="bg-emerald-50 dark:bg-emerald-900/10 p-4 rounded-xl border border-emerald-100 dark:border-emerald-800/20">
                                                        {myForward.replyNumber && <p className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-2"><span className="text-emerald-600 dark:text-emerald-500">رقم كتاب الرد:</span> {myForward.replyNumber}</p>}
                                                        {myForward.completionNote && <p className="text-sm font-bold text-slate-700 dark:text-slate-300"><span className="text-emerald-600 dark:text-emerald-500">الملاحظات:</span> {myForward.completionNote}</p>}
                                                        {myForward.completionDate && <p className="text-xs text-slate-500 mt-2 font-mono">تاريخ الإنجاز: {new Date(myForward.completionDate).toLocaleString('ar-IQ')}</p>}
                                                    </div>
                                                </div>
                                            )}

                                            {!isCompleted && !showCompleteForm && !showRerouteForm && !showDirectorSignForm && (
                                                <div className="mt-6 flex flex-wrap justify-end gap-3">
                                                    {/* زر توقيع ومصادقة الكتاب الصادر لمدير القسم حصراً */}
                                                    {viewMail.type === 'صادر' && isDirectorOffice && isExecutiveMarginRole(profile?.role || user?.role) && !viewMail.managerSignature && (
                                                        <button 
                                                            type="button"
                                                            onClick={() => setShowDirectorSignForm(true)} 
                                                            className="px-6 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black rounded-xl shadow-lg shadow-purple-500/30 transition-all flex items-center gap-2 animate-pulse text-sm"
                                                        >
                                                            <Sparkles className="w-5 h-5 text-amber-300"/> ✍️ توقيع ومصادقة الكتاب الصادر وإحالته لوحدة الصادر
                                                        </button>
                                                    )}

                                                    {viewMail.type !== 'صادر' && (
                                                        <button 
                                                            onClick={() => {
                                                                if (isDirectorOffice && !isExecutiveMarginRole(profile?.role || user?.role)) {
                                                                    globalShowAlert('عذراً، صلاحية التهميش والمصادقة على الكتب الرسمية محصورة بمدير القسم ووكيل مدير القسم حصراً.');
                                                                    return;
                                                                }
                                                                setShowRerouteForm(true);
                                                            }} 
                                                            className="px-5 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-black rounded-xl shadow-lg shadow-indigo-500/30 transition-all flex items-center gap-2"
                                                        >
                                                            <Send className="w-5 h-5"/> {isDirectorOffice ? 'تهميش وإحالة رسمية' : 'إعادة توجيه (لشعبة أخرى)'}
                                                        </button>
                                                    )}

                                                    {viewMail.type !== 'صادر' && (
                                                        <button onClick={handleForwardAsCircular} className="px-5 py-3 bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-black rounded-xl shadow-lg shadow-fuchsia-500/30 transition-all flex items-center gap-2">
                                                            <BookOpen className="w-5 h-5"/> تحويل كتعميم
                                                        </button>
                                                    )}

                                                    {myForward && viewMail.type !== 'صادر' && (
                                                        <button onClick={() => setShowCompleteForm(true)} className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl shadow-lg shadow-emerald-500/30 transition-all flex items-center gap-2">
                                                            <CheckCircle className="w-5 h-5"/> إنجاز الموقف
                                                        </button>
                                                    )}
                                                </div>
                                            )}

                                            {showDirectorSignForm && (
                                                <form onSubmit={handleDirectorSignOutgoing} className="mt-6 bg-white dark:bg-slate-800 p-6 rounded-3xl border-2 border-purple-500/50 shadow-2xl animate-in fade-in slide-in-from-top-4 duration-300">
                                                    <div className="flex items-center justify-between pb-3 mb-4 border-b border-purple-100 dark:border-slate-700">
                                                        <h5 className="text-base font-black text-purple-700 dark:text-purple-300 flex items-center gap-2">
                                                            <Sparkles className="w-5 h-5 text-amber-500" />
                                                            <span>مصادقة وتوقيع السيد مدير القسم على الكتاب الصادر</span>
                                                        </h5>
                                                        <span className="text-xs font-bold text-slate-400">قسم التنسيق والمتابعة المركزي</span>
                                                    </div>

                                                    <div className="space-y-4">
                                                        <div className="p-3.5 bg-purple-50 dark:bg-purple-950/30 rounded-2xl border border-purple-200 dark:border-purple-800/40 text-xs">
                                                            <p className="font-bold text-purple-900 dark:text-purple-200 leading-relaxed">
                                                                📜 سيتم توقيع الكتاب الصادر رسمياً وإحالته مباشرة إلى <strong>وحدة الصادر (شعبة الإدارة والحاسبة)</strong> لتقوم بمنح رقم وتاريخ الصادر وتصديره وأرشفته رسمياً كونه خاصاً بالقسم.
                                                            </p>
                                                        </div>

                                                        <div>
                                                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                                                                توجيه / هامش المصادقة للتصدير *
                                                            </label>
                                                            <textarea 
                                                                required
                                                                value={directorSignNote} 
                                                                onChange={e => setDirectorSignNote(e.target.value)} 
                                                                rows={3} 
                                                                className="w-full rounded-2xl border border-purple-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none" 
                                                                placeholder="اكتب التوجيه أو هامش المصادقة هنا..."
                                                            ></textarea>
                                                        </div>

                                                        <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs font-bold">
                                                            <span className="text-slate-500">المصادق المعتمد:</span>
                                                            <span className="text-purple-700 dark:text-purple-300 font-black">
                                                                {profile?.name || user?.displayName || 'علي صباح حسن'} — مدير قسم التنسيق والمتابعة المركزي
                                                            </span>
                                                        </div>

                                                        {/* إرفاق التوقيع الرسمي مع الهامش */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-indigo-200 dark:border-indigo-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={attachMarginSignature}
                            onChange={(e) => setAttachMarginSignature(e.target.checked)}
                            className="w-4 h-4 rounded accent-indigo-600"
                        />
                        <span>إرفاق التوقيع الرسمي مع الهامش</span>
                    </label>
                    <OfficialSignatureButton user={user} profile={profile} compact label={signatureUrl ? 'تغيير التوقيع' : 'إرفاق توقيعي'} />
                </div>
                {attachMarginSignature && signatureUrl && (
                    <div className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-inner">
                        <img src={signatureUrl} alt="التوقيع الرسمي" className="max-h-10 max-w-[140px] object-contain" />
                    </div>
                )}
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                                                            <button type="button" onClick={() => setShowDirectorSignForm(false)} className="px-5 py-2.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl font-bold text-xs sm:text-sm transition-colors">إلغاء</button>
                                                            <button type="submit" disabled={isSigningOutgoing} className="px-6 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black rounded-xl shadow-lg shadow-purple-500/30 transition-all flex items-center gap-2 text-xs sm:text-sm">
                                                                {isSigningOutgoing ? 'جاري التوقيع والإحالة...' : '✍️ تأكيد التوقيع والمصادقة وإحالته لوحدة الصادر'}
                                                            </button>
                                                        </div>
                                                    </div>
                                                </form>
                                            )}

                                            {showCompleteForm && (
                                                <form onSubmit={handleCompleteMail} className="mt-6 bg-white dark:bg-slate-800 p-5 rounded-2xl border border-emerald-200 dark:border-emerald-800/50 shadow-inner animate-in fade-in slide-in-from-top-4 duration-300">
                                                    <h5 className="text-sm font-black text-emerald-600 dark:text-emerald-400 mb-4">إدخال تفاصيل الإنجاز</h5>
                                                    <div className="space-y-4">
                                                        <div>
                                                            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">رقم كتاب الرد (اختياري)</label>
                                                            <input type="text" value={replyNumber} onChange={e => setReplyNumber(e.target.value)} className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500" placeholder="مثال: 1234/5" />
                                                        </div>
                                                        <div>
                                                            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">الإجراء المتخذ (الملاحظة الرئيسية) *</label>
                                                            <select required value={completionNote} onChange={e => setCompletionNote(e.target.value)} className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 appearance-none">
                                                                <option value="">اختر الإجراء...</option>
                                                                <option value="تم إعداد الكتاب">تم إعداد الكتاب</option>
                                                                <option value="تم إعداد مسودة للمدير">تم إعداد مسودة للمدير</option>
                                                                <option value="تم الحفظ لا يوجد إجراء">تم الحفظ لا يوجد إجراء</option>
                                                                <option value="يتم التحقيق في الموضوع">يتم التحقيق في الموضوع</option>
                                                                <option value="يتم جمع الأوليات">يتم جمع الأوليات</option>
                                                                <option value="أخرى">أخرى (كتابة تفاصيل)</option>
                                                            </select>
                                                        </div>
                                                        
                                                        {completionNote === 'أخرى' && (
                                                            <div>
                                                                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">تفاصيل الملاحظة الإضافية *</label>
                                                                <textarea required value={replyNumber} onChange={e => setReplyNumber(e.target.value)} rows={3} className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 p-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 resize-none" placeholder="اكتب الإجراء الذي تم اتخاذه..."></textarea>
                                                            </div>
                                                        )}
                                                        
                                                        {/* إرفاق التوقيع الرسمي مع الهامش */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-indigo-200 dark:border-indigo-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={attachMarginSignature}
                            onChange={(e) => setAttachMarginSignature(e.target.checked)}
                            className="w-4 h-4 rounded accent-indigo-600"
                        />
                        <span>إرفاق التوقيع الرسمي مع الهامش</span>
                    </label>
                    <OfficialSignatureButton user={user} profile={profile} compact label={signatureUrl ? 'تغيير التوقيع' : 'إرفاق توقيعي'} />
                </div>
                {attachMarginSignature && signatureUrl && (
                    <div className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-inner">
                        <img src={signatureUrl} alt="التوقيع الرسمي" className="max-h-10 max-w-[140px] object-contain" />
                    </div>
                )}
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                                                            <button type="button" onClick={() => setShowCompleteForm(false)} className="px-4 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl font-bold transition-colors">إلغاء</button>
                                                            <button type="submit" className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl shadow-lg shadow-emerald-500/30 transition-all flex items-center gap-2">
                                                                <CheckCircle className="w-4 h-4"/> تأكيد الإنجاز
                                                            </button>
                                                        </div>
                                                    </div>
                                                </form>
                                            )}

                                            {showRerouteForm && (
    <form onSubmit={handleRerouteMail} className="mt-6 bg-white dark:bg-slate-800 p-6 rounded-3xl border-2 border-indigo-500/40 dark:border-indigo-500/30 shadow-2xl animate-in fade-in slide-in-from-top-4 duration-300">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-indigo-100 dark:border-slate-700">
            <h5 className="text-base font-black text-indigo-700 dark:text-indigo-400 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <span>مركز تهميش الإدارة العليا والإحالة الرسمية</span>
            </h5>
            <span className="text-xs font-bold text-slate-400">قسم التنسيق والمتابعة المركزي</span>
        </div>

        <div className="space-y-4">
            <div>
                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-2">
                    تحديد وجهة الإحالة الرئيسية *
                </label>
                <div className="grid grid-cols-2 gap-3 p-1.5 bg-slate-100 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <button
                        type="button"
                        onClick={() => setReferralTargetType('branch')}
                        className={`py-2.5 px-3 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all ${
                            referralTargetType === 'branch'
                                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        <Building2 className="w-4 h-4" />
                        <span>إحالة إلى شعبة / فروع</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setReferralTargetType('employee')}
                        className={`py-2.5 px-3 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all ${
                            referralTargetType === 'employee'
                                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        <User className="w-4 h-4" />
                        <span>إحالة مباشرة لموظف بملفه الشخصي</span>
                    </button>
                </div>
            </div>

            {referralTargetType === 'branch' && (
                <div>
                    <label className="block text-xs font-bold text-indigo-600 dark:text-indigo-400 mb-2">
                        حدد الشعب المعنية بالإحالة (يمكن اختيار أكثر من شعبة) *
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto custom-scrollbar p-3 border border-indigo-200 dark:border-slate-700 rounded-2xl bg-slate-50/50 dark:bg-slate-900/50">
                        {OFFICIAL_DEPARTMENTS.filter(d => d.id !== 'director_office').map(dept => (
                            <label key={dept.id} className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-200">
                                <input 
                                    type="checkbox" 
                                    checked={targetDepts.includes(dept.name)}
                                    onChange={(e) => {
                                        if (e.target.checked) setTargetDepts([...targetDepts, dept.name]);
                                        else setTargetDepts(targetDepts.filter(d => d !== dept.name));
                                    }}
                                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                                />
                                <span>{dept.name}</span>
                            </label>
                        ))}
                    </div>
                </div>
            )}

            {referralTargetType === 'employee' && (
                <div className="space-y-3">
                    <label className="block text-xs font-bold text-indigo-600 dark:text-indigo-400">
                        اختيار الموظف المعني من ملاك القسم (72 موظفاً) *
                    </label>

                    <div className="relative">
                        <Search className="w-4 h-4 absolute right-3 top-3 text-slate-400" />
                        <input
                            type="text"
                            value={employeeSearchTerm}
                            onChange={(e) => setEmployeeSearchTerm(e.target.value)}
                            placeholder="ابحث باسم الموظف أو العنوان الوظيفي..."
                            className="w-full h-10 pr-9 pl-4 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>

                    <div className="max-h-52 overflow-y-auto custom-scrollbar border border-indigo-200 dark:border-slate-700 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                        {activeStaffRoster
                            .filter(s => 
                                !employeeSearchTerm || 
                                s.name.includes(employeeSearchTerm) || 
                                s.department.includes(employeeSearchTerm) || 
                                s.jobTitle.includes(employeeSearchTerm)
                            )
                            .map(emp => {
                                const isSelected = selectedEmployeeId === emp.id;
                                return (
                                    <div
                                        key={emp.id}
                                        onClick={() => setSelectedEmployeeId(emp.id)}
                                        className={`p-3 flex items-center justify-between cursor-pointer transition-colors ${
                                            isSelected
                                                ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 font-black'
                                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                                        }`}
                                    >
                                        <div>
                                            <p className="text-xs font-black">{emp.name}</p>
                                            <p className="text-[11px] text-slate-400 mt-0.5">
                                                {emp.jobTitle} • {emp.position || emp.department}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                                                {emp.department}
                                            </span>
                                            {isSelected && <Check className="w-4 h-4 text-indigo-600" />}
                                        </div>
                                    </div>
                                );
                            })}
                    </div>

                    {selectedEmployeeId && (() => {
                        const sel = activeStaffRoster.find(s => s.id === selectedEmployeeId);
                        return sel ? (
                            <div className="p-3 bg-indigo-500/10 border border-indigo-500/30 rounded-xl text-xs flex items-center justify-between">
                                <span className="font-bold text-indigo-700 dark:text-indigo-300">
                                    الموظف المختار: <strong className="font-black">{sel.name}</strong> ({sel.department})
                                </span>
                                <span className="text-[11px] text-amber-600 dark:text-amber-400 font-bold">
                                    👁️ سيظهر الكتاب تلقائياً لمسؤول شعبته
                                </span>
                            </div>
                        ) : null;
                    })()}
                </div>
            )}

            <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                    قوالب تهميش المدير السريعة (انقر للاختيار التلقائي)
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                    {[
                        'للاطلاع واتخاذ اللازم حسب الاختصاص والضوابط.',
                        'للإجابة بالسرعة الممكنة خلال 48 ساعة من تاريخه.',
                        'لتشكيل لجنة وتدقيق كافة الأوليات وتزويدنا بالمحضر.',
                        'لإجراء الكشف الموقعي وموافاتنا بالموقف التفصيلي.',
                        'للحفظ والأرشفة في السجلات المركزية.'
                    ].map((preset, idx) => (
                        <button
                            key={idx}
                            type="button"
                            onClick={() => setForwardDirective(preset)}
                            className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-indigo-400 hover:bg-indigo-50 dark:hover:bg-slate-800 transition-colors"
                        >
                            {preset.slice(0, 28)}...
                        </button>
                    ))}
                </div>
                <textarea 
                    value={forwardDirective} 
                    onChange={e => setForwardDirective(e.target.value)} 
                    rows={3} 
                    className="w-full rounded-2xl border border-indigo-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none" 
                    placeholder="اكتب نص التهميش والتوجيه الإداري هنا..."
                ></textarea>
            </div>

            {/* إرفاق التوقيع الرسمي مع الهامش */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-indigo-200 dark:border-indigo-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={attachMarginSignature}
                            onChange={(e) => setAttachMarginSignature(e.target.checked)}
                            className="w-4 h-4 rounded accent-indigo-600"
                        />
                        <span>إرفاق التوقيع الرسمي مع الهامش</span>
                    </label>
                    <OfficialSignatureButton user={user} profile={profile} compact label={signatureUrl ? 'تغيير التوقيع' : 'إرفاق توقيعي'} />
                </div>
                {attachMarginSignature && signatureUrl && (
                    <div className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-inner">
                        <img src={signatureUrl} alt="التوقيع الرسمي" className="max-h-10 max-w-[140px] object-contain" />
                    </div>
                )}
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                <button type="button" onClick={() => setShowRerouteForm(false)} className="px-5 py-2.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl font-bold text-xs sm:text-sm transition-colors">إلغاء</button>
                <button type="submit" className="px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white font-black rounded-xl shadow-lg shadow-indigo-500/30 transition-all flex items-center gap-2 text-xs sm:text-sm">
                    <Send className="w-4 h-4"/> اعتماد التهميش والإحالة الرسمية
                </button>
            </div>
        </div>
    </form>
)}
                                        </div>
                                    );
                                })()}

                                {viewMail.attachment && (
                                    <div className="space-y-2">
                                        <h4 className="text-sm font-black text-slate-800 dark:text-white">مرفق الكتاب الرسمي:</h4>
                                        <DocumentZoomViewer 
                                            src={viewMail.attachment} 
                                            alt={`مرفق كتاب ${viewMail.number || ''}`}
                                            filename={`كتاب_${viewMail.number || 'رسمي'}`}
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}
