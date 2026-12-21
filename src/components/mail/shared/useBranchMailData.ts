"use client";

import { useEffect, useState, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, query, doc, updateDoc, deleteDoc, where, orderBy, limit } from 'firebase/firestore';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { isSameDepartment, getStaffForDepartment, isProgrammerRole } from '@/lib/departments';
import { buildQualityStaffRoster, readStaffCache } from '@/lib/qualityRoster';
import { OFFICIAL_CHART_DATA } from '@/lib/orgChartData';
import { isNameMatch } from '@/lib/syncEngine';
import { soundEffects } from '@/lib/soundEffects';
import { logActivity } from '@/lib/activityLog';
import {
    DEPT_INCOMING_PERMISSION_MAP,
    MailStatusFilter,
    OutgoingStatusFilter,
} from './mailTypes';
import { hasPerm, normMailSearch, safeArray } from './mailHelpers';

export function useBranchMailData({
    departmentName,
    mode,
    user,
    profile,
}: {
    departmentName: string;
    mode: 'incoming' | 'outgoing';
    user: any;
    profile: any;
}) {
    const [mail, setMail] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [viewMail, setViewMail] = useState<any>(null);

    const [outgoingStatusFilter, setOutgoingStatusFilter] = useState<OutgoingStatusFilter>('all');
    const [outgoingSearchQuery, setOutgoingSearchQuery] = useState('');

    // فلاتر البحث الشاملة (للوارد والصادر)
    const currentYearStr = String(new Date().getFullYear());
    const [mailSearch, setMailSearch] = useState('');
    const [mailPartyFilter, setMailPartyFilter] = useState('');
    const [mailYearFilter, setMailYearFilter] = useState<string>(currentYearStr);
    const [mailDateFrom, setMailDateFrom] = useState('');
    const [mailDateTo, setMailDateTo] = useState('');
    const [mailStatusFilter, setMailStatusFilter] = useState<MailStatusFilter>('all');

    // تحسين الأداء: جلب دفعات بحد 100 سجل مع زر تحميل المزيد (فهرس timestamp المفرد فقط دون Composite Index)
    const [fetchLimit, setFetchLimit] = useState<number>(100);
    const [rawLoadedCount, setRawLoadedCount] = useState<number>(0);

    // عند البحث أو التبديل إلى سنة سابقة/كل السنوات نوسّع نافذة الجلب تلقائياً حتى لا تختفي الكتب القديمة
    useEffect(() => {
        if ((mailSearch.trim() || outgoingSearchQuery.trim() || mailYearFilter !== currentYearStr) && fetchLimit < 500) {
            setFetchLimit(500);
        }
    }, [mailSearch, outgoingSearchQuery, mailYearFilter, currentYearStr, fetchLimit]);

    const [branchUsers, setBranchUsers] = useState<any[]>([]);
    const [logisticsArchiveCount, setLogisticsArchiveCount] = useState(0);

    const isCentralOutgoingUnit = mode === 'outgoing' && departmentName === 'الإدارة والحاسبة';
    const isLogisticsDept = isSameDepartment(departmentName, 'شعبة المتابعة اللوجستية');
    const isProgrammer = useMemo(() => isProgrammerRole(profile || user), [profile, user]);

    // استخراج الوحدات الرسمية المعتمدة للشعبة حصراً من الهيكلية التنظيمية (OFFICIAL_CHART_DATA)
    const branchUnits = useMemo(() => {
        const matchedBranch = (OFFICIAL_CHART_DATA?.branches || []).find((b: any) =>
            isSameDepartment(b.name || '', departmentName)
        );
        if (matchedBranch && Array.isArray(matchedBranch.units) && matchedBranch.units.length > 0) {
            return matchedBranch.units.map((u: any) => String(u.name || '').trim()).filter(Boolean);
        }
        return [];
    }, [departmentName]);

    // تحميل كادر الشعبة (جدول الملاك + users_login) بدون تكرار
    useEffect(() => {
        const buildMergedList = (loginUsers: any[] = []) => {
            const rosterStaff = (() => {
                try {
                    return buildQualityStaffRoster(readStaffCache()).filter((s: any) =>
                        s?.isActive !== false && s?.department && isSameDepartment(s.department, departmentName)
                    );
                } catch {
                    return [];
                }
            })();

            const officialStaff = getStaffForDepartment(departmentName).map(s => ({
                id: s.id,
                name: s.name,
                jobTitle: s.jobTitle,
                position: s.position,
                unit: s.unit,
                role: s.role,
                department: s.department,
            }));

            const mergedList: any[] = [];
            const upsertPerson = (person: any) => {
                const displayName = String(person?.name || person?.fullName || '').trim();
                if (!displayName || displayName.length < 3) return;
                if (!person?.department || !isSameDepartment(person.department, departmentName)) return;

                const idx = mergedList.findIndex((existing) =>
                    (existing.uid && person.uid && existing.uid === person.uid) ||
                    isNameMatch(existing.name || '', displayName)
                );
                if (idx >= 0) {
                    const prev = mergedList[idx];
                    const bestName = displayName.length > String(prev.name || '').length ? displayName : prev.name;
                    mergedList[idx] = {
                        ...prev,
                        ...person,
                        name: bestName,
                        id: person.uid || prev.uid || person.id || prev.id,
                        unit: prev.unit || person.unit || '',
                        jobTitle: prev.jobTitle || person.jobTitle || '',
                    };
                } else {
                    mergedList.push({
                        ...person,
                        name: displayName,
                        id: person.uid || person.id || displayName,
                    });
                }
            };

            rosterStaff.forEach(upsertPerson);
            officialStaff.forEach(upsertPerson);
            loginUsers.forEach((u: any) => {
                if (u.isActive === false || u.isDeleted === true || u.accountType === 'external' || u.isExternalEntity) return;
                if (!u.department || !isSameDepartment(u.department, departmentName)) return;
                upsertPerson(u);
            });

            setBranchUsers(mergedList);
        };

        buildMergedList([]);

        const qUsers = query(collection(db, 'users_login'), where('isActive', '==', true));
        const unsubUsers = onSnapshot(
            qUsers,
            (snap) => {
                const loginUsers = snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
                buildMergedList(loginUsers);
            },
            () => {
                buildMergedList([]);
            }
        );
        return () => unsubUsers();
    }, [departmentName]);

    // تسجيل حالة «مقروء من قبل الشعبة» تلقائياً فور فتح الكتاب ليظهر للمدير
    useEffect(() => {
        if (!viewMail || mode !== 'incoming') return;
        const forwards = safeArray(viewMail.forwardedTo);
        const idx = forwards.findIndex((f: any) => isSameDepartment(typeof f === 'string' ? f : f.department, departmentName));
        if (idx < 0) return;
        const entry = forwards[idx];
        if (typeof entry === 'object' && entry.readByDivisionAt) return;

        const nowIso = new Date().toISOString();
        const readerName = profile?.name || user?.displayName || 'مسؤول الشعبة';
        const updatedForwards = forwards.map((f: any, i: number) => {
            if (i !== idx) return f;
            const base = typeof f === 'string' ? { department: f, status: 'قيد الإنجاز' } : { ...f };
            return {
                ...base,
                readByDivisionAt: nowIso,
                readByDivisionBy: readerName,
            };
        });
        updateDoc(doc(db, 'admin_mail', viewMail.id), {
            forwardedTo: updatedForwards,
            lastReadByDivision: departmentName,
            lastReadByDivisionAt: nowIso,
        }).catch(() => {});
    }, [viewMail?.id, mode, departmentName, profile?.name, user?.displayName]);

    // الاشتراك في مجموعة البريد admin_mail وفلترتها حسب الوضع والدور والشعبة
    useEffect(() => {
        if (!profile?.role && !user) return;
        const currentRole = profile?.role || user?.role;
        const uid = profile?.uid || user?.uid;

        const q = query(collection(db, 'admin_mail'), orderBy('timestamp', 'desc'), limit(fetchLimit));
        const unsub = onSnapshot(q, (snap) => {
            setRawLoadedCount(snap.docs.length);
            const getTs = (d: any) => {
                if (d?.timestamp?.seconds) return d.timestamp.seconds * 1000;
                if (typeof d?.timestamp === 'number') return d.timestamp;
                if (d?.createdAt?.seconds) return d.createdAt.seconds * 1000;
                if (d?.date) { const t = Date.parse(d.date); if (!isNaN(t)) return t; }
                return 0;
            };
            const allMail = snap.docs
                .map(d => ({ id: d.id, ...d.data() } as any))
                .sort((a, b) => getTs(b) - getTs(a));

            let filteredMail: any[] = [];
            if (mode === 'incoming') {
                filteredMail = allMail.filter(m => {
                    const isAwaitingDirectorMargin =
                        m.stage === 'awaiting_director_margin' ||
                        m.status === 'بانتظار تهميش الإدارة العليا' ||
                        (m.type === 'وارد' && !m.directorMargin && !m.stage);
                    if (isAwaitingDirectorMargin && departmentName !== 'الإدارة والحاسبة') return false;

                    const forwards = safeArray(m.forwardedTo);
                    const myForward = forwards.find(f => isSameDepartment(typeof f === 'string' ? f : f.department, departmentName));
                    const isForStaff = m.targetEmployeeDepartment && isSameDepartment(m.targetEmployeeDepartment, departmentName);
                    const isFromMe = (m.sourceDepartment && isSameDepartment(m.sourceDepartment, departmentName)) || (m.department && isSameDepartment(m.department, departmentName));
                    if (!myForward && !isForStaff && !(m.type === 'وارد' && isFromMe)) return false;

                    const hasIncomingPermission = hasPerm(profile?.permissions, DEPT_INCOMING_PERMISSION_MAP[departmentName]);
                    const isDeptStaff = profile?.department && isSameDepartment(profile.department, departmentName);
                    const canViewAllBranchMail =
                        ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'branch_manager', 'deputy_branch_manager', 'unit_manager'].includes(currentRole) ||
                        hasIncomingPermission ||
                        isProgrammerRole(currentRole) ||
                        isDeptStaff;

                    if (!canViewAllBranchMail) {
                        const assignments = safeArray(myForward?.assignments);
                        return assignments.some(a => a.assignedToUid === uid);
                    }

                    return true;
                });
            } else {
                if (departmentName === 'الإدارة والحاسبة') {
                    filteredMail = allMail.filter(m => {
                        const isOutgoingItem =
                            m.type === 'صادر' ||
                            m.stage === 'ready_for_outgoing_issuance' ||
                            m.stage === 'awaiting_director_signature' ||
                            m.stage === 'awaiting_manager_signature' ||
                            m.stage === 'archived_outgoing';
                        if (!isOutgoingItem) return false;
                        const isFromAdmin = isSameDepartment(m.sourceDepartment || '', 'الإدارة والحاسبة');
                        const isReadyForIssuance = m.stage === 'ready_for_outgoing_issuance' || m.status === 'موقع من مدير القسم - محال لوحدة الصادر' || m.status?.includes('لوحدة الصادر');
                        const isForwardedToAdmin = safeArray(m.forwardedTo).some(f => isSameDepartment(typeof f === 'string' ? f : f.department, 'الإدارة والحاسبة'));
                        const isAlreadyIssued = m.isIssued === true || m.stage === 'archived_outgoing';
                        const isDraftAwaitingSign = m.stage === 'awaiting_director_signature' || m.stage === 'awaiting_manager_signature' || m.status === 'بانتظار توقيع ومصادقة مدير القسم';
                        return isFromAdmin || isReadyForIssuance || isForwardedToAdmin || isAlreadyIssued || isDraftAwaitingSign;
                    });
                } else {
                    filteredMail = allMail.filter(m => {
                        const isOutgoingItem =
                            m.type === 'صادر' ||
                            m.stage === 'awaiting_division_head_signature' ||
                            m.stage === 'returned_for_amendment' ||
                            m.stage === 'employee_draft_submitted' ||
                            m.stage === 'awaiting_director_signature' ||
                            m.stage === 'awaiting_manager_signature' ||
                            m.stage === 'ready_for_outgoing_issuance' ||
                            Boolean(m.outgoingProcedure);
                        if (!isOutgoingItem) return false;
                        const forwards = safeArray(m.forwardedTo);
                        const hasDeptForward = forwards.some(f => isSameDepartment(typeof f === 'string' ? f : f.department, departmentName));
                        return (
                            isSameDepartment(m.sourceDepartment || '', departmentName) ||
                            isSameDepartment(m.createdByEmployeeDept || '', departmentName) ||
                            isSameDepartment(m.department || '', departmentName) ||
                            isSameDepartment(m.targetEmployeeDepartment || '', departmentName) ||
                            hasDeptForward
                        );
                    });
                }
            }

            setMail(filteredMail);
            setLoading(false);
        }, (err) => {
            console.error(err);
            setLoading(false);
        });
        return () => unsub();
    }, [departmentName, mode, profile, user, fetchLimit]);

    // عدد أرشيف اللوجستية
    useEffect(() => {
        if (!isLogisticsDept) return;
        let active = true;
        fetch('/api/archives/logistics/search?limit=1')
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
                if (!active || !d?.ok || !d?.ready) return;
                setLogisticsArchiveCount(Number(mode === 'incoming' ? (d.stats?.incoming_rows || 0) : (d.stats?.outgoing_rows || 0)));
            })
            .catch(() => {});
        return () => { active = false; };
    }, [isLogisticsDept, mode]);

    const outgoingCounts = useMemo(() => {
        if (!isCentralOutgoingUnit) {
            return { all: mail.length, ready: 0, issued: 0, drafts: 0 };
        }
        let ready = 0;
        let issued = 0;
        let drafts = 0;
        mail.forEach(m => {
            if (m.isIssued || m.stage === 'archived_outgoing') {
                issued++;
            } else if (m.stage === 'ready_for_outgoing_issuance' || m.status?.includes('محال لوحدة الصادر') || (m.managerSignature && !m.isIssued)) {
                ready++;
            } else if (m.stage === 'awaiting_director_signature' || m.stage === 'awaiting_manager_signature' || m.isDraft) {
                drafts++;
            }
        });
        return { all: mail.length, ready, issued, drafts };
    }, [mail, isCentralOutgoingUnit]);

    const displayedList = useMemo(() => {
        let filtered = [...mail];

        if (isCentralOutgoingUnit) {
            if (outgoingStatusFilter === 'ready_for_issuance') {
                filtered = filtered.filter(m => (m.stage === 'ready_for_outgoing_issuance' || m.status?.includes('محال لوحدة الصادر') || (m.managerSignature && !m.isIssued)) && !m.isIssued);
            } else if (outgoingStatusFilter === 'issued') {
                filtered = filtered.filter(m => m.isIssued || m.stage === 'archived_outgoing');
            } else if (outgoingStatusFilter === 'draft_awaiting_signature') {
                filtered = filtered.filter(m => (m.stage === 'awaiting_director_signature' || m.stage === 'awaiting_manager_signature' || m.isDraft) && !m.managerSignature);
            }
        }

        const combinedSearch = normMailSearch(outgoingSearchQuery || mailSearch);
        if (combinedSearch) {
            const tokens = combinedSearch.split(' ').filter(Boolean);
            filtered = filtered.filter((m) => {
                const hay = normMailSearch([
                    m.subject,
                    m.number,
                    m.incomingNumber,
                    m.incomingStamp?.incomingNumber,
                    m.party,
                    m.sourceDepartment,
                    m.committeeChair,
                    m.preparedBy,
                    m.author,
                    m.targetEmployeeName,
                    m.notes,
                    m.originMailNumber,
                    m.date,
                    m.incomingDate,
                    m.incomingStamp?.registeredBy,
                    m.createdByEmployeeName,
                ].filter(Boolean).join(' '));
                return tokens.every((t) => hay.includes(t) || (t.startsWith('ال') && t.length >= 4 && hay.includes(t.slice(2))));
            });
        }

        if (mailPartyFilter) {
            filtered = filtered.filter(m => String(m.party || '').trim() === mailPartyFilter);
        }

        if (mailYearFilter && mailYearFilter !== 'all') {
            filtered = filtered.filter((m) => {
                const rawDate = String(
                    m.incomingDate ||
                    m.incomingStamp?.incomingDate ||
                    m.date ||
                    m.outgoingUnitStamp?.date ||
                    (m.timestamp?.seconds ? new Date(m.timestamp.seconds * 1000).toISOString().slice(0, 10) : '')
                ).trim();
                const yearMatch = rawDate.match(/(20\d{2})/);
                if (!yearMatch) return true; // لا نخفي أي كتاب قديم بلا تاريخ واضح
                return yearMatch[1] === mailYearFilter;
            });
        }

        if (mailDateFrom || mailDateTo) {
            filtered = filtered.filter(m => {
                const rawDate = String(m.incomingDate || m.date || (m.timestamp?.seconds ? new Date(m.timestamp.seconds * 1000).toISOString().slice(0, 10) : '')).slice(0, 10);
                if (!rawDate) return false;
                if (mailDateFrom && rawDate < mailDateFrom) return false;
                if (mailDateTo && rawDate > mailDateTo) return false;
                return true;
            });
        }

        if (mailStatusFilter !== 'all') {
            filtered = filtered.filter(m => {
                const myForward = safeArray(m.forwardedTo).find((f: any) => isSameDepartment(typeof f === 'string' ? f : f.department, departmentName));
                const done = myForward?.status === 'منجز' || m.status === 'منجز' || m.isIssued;
                const read = Boolean(myForward && typeof myForward === 'object' && myForward.readByDivisionAt);
                if (mailStatusFilter === 'completed') return done;
                if (mailStatusFilter === 'read') return read && !done;
                if (mailStatusFilter === 'pending') return !done;
                return true;
            });
        }

        return filtered;
    }, [mail, isCentralOutgoingUnit, outgoingStatusFilter, outgoingSearchQuery, mailSearch, mailPartyFilter, mailYearFilter, mailDateFrom, mailDateTo, mailStatusFilter, departmentName]);

    const availableYears = useMemo(() => {
        const y = new Date().getFullYear();
        const set = new Set<string>([String(y), String(y - 1), String(y - 2)]);
        mail.forEach((m) => {
            const rawDate = String(
                m.incomingDate ||
                m.date ||
                (m.timestamp?.seconds ? new Date(m.timestamp.seconds * 1000).toISOString().slice(0, 10) : '')
            );
            const match = rawDate.match(/(20\d{2})/);
            if (match) set.add(match[1]);
        });
        return Array.from(set).sort().reverse();
    }, [mail]);

    const hasMore = rawLoadedCount >= fetchLimit;
    const loadMore = () => setFetchLimit((prev) => prev + 100);

    const availableParties = useMemo(() => {
        const set = new Set<string>();
        mail.forEach((m) => {
            const p = String(m.party || '').trim();
            if (p) set.add(p);
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar'));
    }, [mail]);

    const uncompletedCount = useMemo(() => {
        if (mode !== 'incoming') return 0;
        return mail.filter(m => {
            const myForward = safeArray(m.forwardedTo).find(f => (typeof f === 'string' ? f : f.department) === departmentName);
            return myForward && myForward.status !== 'منجز';
        }).length;
    }, [mail, mode, departmentName]);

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

        if (mode === 'incoming') {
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
                            readBy: profile?.name || user?.email || 'موظف',
                        };

                        await updateDoc(doc(db, 'admin_mail', m.id), {
                            forwardedTo: updatedForwards,
                        });

                        setViewMail({ ...m, forwardedTo: updatedForwards });
                    } catch (error) {
                        console.error('Failed to mark mail as read', error);
                    }
                }
            }
        }
    };

    const handleDeleteMail = async (mailId: string, mailNumber?: string, onDeleted?: () => void) => {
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
                    onDeleted?.();
                }
                soundEffects.playSuccessChime();
                globalShowAlert('تم حذف البريد بنجاح (صلاحية المبرمج)', 'success');
                await logActivity(profile || user, 'حذف بريد', `قام المبرمج بحذف البريد ${label} [معرف: ${mailId}]`, { mailId, mailNumber });
            } catch (error: any) {
                console.error('Error deleting mail:', error);
                globalShowAlert('تعذر حذف البريد: ' + (error?.message || 'خطأ في الصلاحيات'), 'error');
            }
        });
    };

    return {
        mail,
        loading,
        viewMail,
        setViewMail,
        branchUnits,
        branchUsers,
        logisticsArchiveCount,
        isCentralOutgoingUnit,
        isLogisticsDept,
        isProgrammer,
        outgoingStatusFilter,
        setOutgoingStatusFilter,
        outgoingSearchQuery,
        setOutgoingSearchQuery,
        mailSearch,
        setMailSearch,
        mailPartyFilter,
        setMailPartyFilter,
        mailYearFilter,
        setMailYearFilter,
        availableYears,
        hasMore,
        loadMore,
        fetchLimit,
        mailDateFrom,
        setMailDateFrom,
        mailDateTo,
        setMailDateTo,
        mailStatusFilter,
        setMailStatusFilter,
        outgoingCounts,
        displayedList,
        availableParties,
        uncompletedCount,
        handleViewMail,
        handleDeleteMail,
    };
}
