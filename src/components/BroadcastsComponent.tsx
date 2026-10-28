"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, doc, updateDoc, deleteDoc, getDocs, getDoc, where } from 'firebase/firestore';
import { 
    Plus, Trash2, Clock, PenTool, ClipboardList, BookOpen, ChevronLeft, Save, Send, 
    ShieldCheck, ChevronDown, ChevronUp, Users, Download, FileText, Eye, CheckCircle, 
    X, Printer, Search, Filter, AlertCircle, Check, Sparkles, RefreshCw, Layers, 
    ShieldAlert, Cpu, Monitor, Armchair, Wrench, Package, ArrowRight, Tag, Calendar,
    CheckCircle2, Clock3, AlertTriangle, Building, CheckCheck, Edit3
} from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { logActivity } from '@/lib/activityLog';

const safeArray = (arr: any) => Array.isArray(arr) ? arr : [];

const ALL_DEPARTMENTS = [
    'المتابعة المركزية',
    'شعبة المتابعة اللوجستية',
    'شعبة متابعة الحوضيات',
    'شعبة متابعة الجنوبية وواسط',
    'شعبة متابعة الفرات الاوسط',
    'متابعة الغربية وكركوك',
    'شعبة متابعة النقل الأهلي',
    'وحدة تقييم الأداء',
    'مكتب مدير القسم',
    'الإدارة والحاسبة'
];

export default function BroadcastsComponent({ departmentName, activeTab, isAdmin }: { departmentName: string, activeTab: string, isAdmin: boolean }) {
    const { user, profile } = useAuth() as any;
    const [broadcasts, setBroadcasts] = useState<any[]>([]);
    const [responses, setResponses] = useState<any[]>([]);
    const [selectedBroadcast, setSelectedBroadcast] = useState<any>(null);
    const [resolvedAttachment, setResolvedAttachment] = useState<string | null>(null);

    // Stationery State & Filters
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState<string>('all');
    const [selectedStatus, setSelectedStatus] = useState<string>('all');
    const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>('all');
    const [showPrintModal, setShowPrintModal] = useState(false);
    const [selectedNeedsItem, setSelectedNeedsItem] = useState<any | null>(null);

    // Admin Action Inside Detail Modal
    const [adminActionStatus, setAdminActionStatus] = useState<string>('new');
    const [adminActionNotes, setAdminActionNotes] = useState<string>('');
    const [isSavingAdminAction, setIsSavingAdminAction] = useState(false);

    // Forms
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [newTitle, setNewTitle] = useState('');
    const [newDetails, setNewDetails] = useState('');
    const [newCategory, setNewCategory] = useState('stationery');
    const [newUrgency, setNewUrgency] = useState('normal');
    const [newDept, setNewDept] = useState(departmentName || 'المتابعة المركزية');
    
    // Circular forms
    const [showPublishModal, setShowPublishModal] = useState(false);
    const [publishBroadcastId, setPublishBroadcastId] = useState<string | null>(null);
    const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
    const [showReceiptsModal, setShowReceiptsModal] = useState(false);
    
    const [myResponseText, setMyResponseText] = useState('');
    const [expandedDept, setExpandedDept] = useState<string | null>(null);

    const typeMapping: any = {
        'stationery': 'stationery',
        'forms': 'form',
        'instructions_circulars': 'instruction'
    };

    const currentType = typeMapping[activeTab];

    useEffect(() => {
        if (!selectedBroadcast) {
            setResolvedAttachment(null);
            return;
        }
        if (selectedBroadcast.attachment) {
            setResolvedAttachment(selectedBroadcast.attachment);
        } else if (selectedBroadcast.mailId) {
            getDoc(doc(db, 'admin_mail', selectedBroadcast.mailId))
                .then(snap => {
                    if (snap.exists()) {
                        setResolvedAttachment(snap.data()?.attachment || null);
                    }
                })
                .catch(err => console.error("Error resolving mail attachment:", err));
        } else {
            setResolvedAttachment(null);
        }
    }, [selectedBroadcast]);

    const fetchBroadcastsFromServer = React.useCallback(async () => {
        if (!currentType) return;
        try {
            const params = new URLSearchParams({
                type: currentType,
                department: departmentName || '',
                isAdmin: (isAdmin || departmentName === 'الإدارة والحاسبة') ? '1' : '0',
            });
            const res = await fetch(`/api/broadcasts?${params.toString()}`, { cache: 'no-store' });
            if (res.ok) {
                const data = await res.json();
                if (data?.ok && Array.isArray(data.broadcasts)) {
                    setBroadcasts(data.broadcasts);
                }
            }
        } catch (err) {
            console.warn('Error fetching broadcasts from server API:', err);
        }
    }, [currentType, isAdmin, departmentName]);

    useEffect(() => {
        if (!currentType) return;
        fetchBroadcastsFromServer();

        let q;
        if (currentType === 'stationery') {
            if (isAdmin || departmentName === 'الإدارة والحاسبة') {
                q = query(collection(db, 'admin_broadcasts'), where('type', '==', currentType));
            } else {
                q = query(collection(db, 'admin_broadcasts'), where('type', '==', currentType), where('department', '==', departmentName));
            }
        } else {
            q = query(collection(db, 'admin_broadcasts'), where('type', '==', currentType));
        }
        const unsub = onSnapshot(q, (snap) => {
            let data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            if (currentType === 'instruction' && !isAdmin) {
                data = data.filter((d: any) => d.status === 'published' && safeArray(d.targetedBranches).includes(departmentName));
            }
            data.sort((a: any, b: any) => (b.timestamp?.seconds || b.timestamp?._seconds || 0) - (a.timestamp?.seconds || a.timestamp?._seconds || 0));
            setBroadcasts(data);
        }, (err) => {
            console.warn('Broadcasts snapshot fallback to server API:', err?.message);
            fetchBroadcastsFromServer();
        });
        return () => unsub();
    }, [currentType, isAdmin, departmentName, fetchBroadcastsFromServer]);

    useEffect(() => {
        if (!selectedBroadcast) return;
        fetch(`/api/broadcasts?broadcastId=${encodeURIComponent(selectedBroadcast.id)}`, { cache: 'no-store' })
            .then(r => r.ok ? r.json() : null)
            .then(d => {
                if (d?.ok && Array.isArray(d.responses)) {
                    setResponses(d.responses);
                    const myRes = d.responses.find((r: any) => r.department === departmentName);
                    setMyResponseText(myRes ? (myRes.content || '') : '');
                }
            })
            .catch(() => {});

        const q = query(collection(db, 'admin_broadcast_responses'), where('broadcastId', '==', selectedBroadcast.id));
        const unsub = onSnapshot(q, (snap) => {
            const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            setResponses(data);
            
            // Auto-populate my response if exists
            const myRes = data.find((r: any) => r.department === departmentName);
            if (myRes) {
                setMyResponseText((myRes as any).content || '');
            } else {
                setMyResponseText('');
            }
        }, () => {});
        return () => unsub();
    }, [selectedBroadcast, departmentName]);

    // Synchronize detail modal selection
    useEffect(() => {
        if (selectedNeedsItem) {
            setAdminActionStatus(selectedNeedsItem.status || 'new');
            setAdminActionNotes(selectedNeedsItem.adminNotes || '');
        }
    }, [selectedNeedsItem]);

    // Categories helper
    const getCategoryInfo = (item: any) => {
        let cat = item.category;
        if (!cat) {
            const text = `${item.title || ''} ${item.details || ''}`.toLowerCase();
            if (/حاسب|طابع|انترن|شبك|لابتوب|كمبيوتر|راوتر|سيرفر|سكنر|ماسح|شاشة|كابل|كيبل|تحديث|برمج/.test(text)) {
                cat = 'devices';
            } else if (/أثاث|اثاث|كرسي|كراسي|مكتب|مكاتب|دولاب|دواليب|ميز|طاولة|كنبة|تجهيز/.test(text)) {
                cat = 'furniture';
            } else if (/صيان|تصليح|عطل|تأسيس|سبلت|تبريد|كهربا|انارة|مولد/.test(text)) {
                cat = 'maintenance';
            } else if (/قرطاس|قلم|اقلام|ورق|اوراق|حبر|احبار|فايل|ملف|دفتر|سجل|كباس|خرامة|مطبوع/.test(text)) {
                cat = 'stationery';
            } else {
                cat = 'general';
            }
        }

        switch (cat) {
            case 'devices':
                return { id: 'devices', label: 'أجهزة وحاسبات وشبكات', icon: '💻', badgeClass: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30' };
            case 'furniture':
                return { id: 'furniture', label: 'أثاث وتجهيزات مكتبية', icon: '🪑', badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30' };
            case 'maintenance':
                return { id: 'maintenance', label: 'صيانة وخدمات فنية', icon: '🛠️', badgeClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30' };
            case 'stationery':
                return { id: 'stationery', label: 'قرطاسية ومطبوعات', icon: '📑', badgeClass: 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30' };
            default:
                return { id: 'general', label: 'احتياجات وتجهيزات عامة', icon: '📦', badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30' };
        }
    };

    // Status helper
    const getStatusInfo = (item: any) => {
        const status = item.status || 'new';
        switch (status) {
            case 'completed':
                return { id: 'completed', label: 'تم التجهيز والتسليم', color: 'emerald', badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30' };
            case 'in_progress':
                return { id: 'in_progress', label: 'قيد التدقيق والتجهيز', color: 'amber', badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30' };
            case 'rejected':
                return { id: 'rejected', label: 'معتذر / مؤجل', color: 'slate', badgeClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/30' };
            case 'new':
            default:
                return { id: 'new', label: 'طلب جديد', color: 'sky', badgeClass: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30' };
        }
    };

    // Urgency helper
    const getUrgencyInfo = (urgency?: string) => {
        switch (urgency) {
            case 'critical':
                return { label: 'طارئ وفوري 🚨', badgeClass: 'bg-rose-600 text-white shadow-sm font-black animate-pulse' };
            case 'urgent':
                return { label: 'عاجل ⚡', badgeClass: 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 font-black' };
            default:
                return { label: 'عادي', badgeClass: 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400' };
        }
    };

    // Department style badge
    const getDepartmentBadgeStyle = (dept: string) => {
        if (!dept) return 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
        if (dept.includes('مركزية') || dept.includes('بغداد')) return 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30';
        if (dept.includes('لوجستية')) return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30';
        if (dept.includes('حوضيات')) return 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30';
        if (dept.includes('جنوبية') || dept.includes('واسط')) return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30';
        if (dept.includes('فرات')) return 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30';
        if (dept.includes('غربية') || dept.includes('كركوك')) return 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30';
        if (dept.includes('نقل')) return 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30';
        if (dept.includes('أداء') || dept.includes('تقييم')) return 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30';
        if (dept.includes('مدير')) return 'bg-pink-500/15 text-pink-600 dark:text-pink-400 border border-pink-500/30';
        return 'bg-teal-500/15 text-teal-600 dark:text-teal-400 border border-teal-500/30';
    };

    // Compute distinct departments from actual data + standard list
    const availableDepartments = useMemo(() => {
        const set = new Set<string>();
        broadcasts.forEach(b => {
            if (b.department && typeof b.department === 'string') set.add(b.department.trim());
        });
        ALL_DEPARTMENTS.forEach(d => set.add(d));
        return Array.from(set);
    }, [broadcasts]);

    // Filtered Stationery Broadcasts
    const filteredBroadcasts = useMemo(() => {
        if (currentType !== 'stationery') return broadcasts;
        return broadcasts.filter((item) => {
            // Department filter
            if (selectedDeptFilter !== 'all') {
                if (item.department !== selectedDeptFilter) return false;
            }
            // Category filter
            if (selectedCategory !== 'all') {
                const cat = getCategoryInfo(item).id;
                if (cat !== selectedCategory) return false;
            }
            // Status filter
            if (selectedStatus !== 'all') {
                const st = item.status || 'new';
                if (st !== selectedStatus) return false;
            }
            // Search query
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase().trim();
                const title = (item.title || '').toLowerCase();
                const details = (item.details || '').toLowerCase();
                const dept = (item.department || '').toLowerCase();
                const createdBy = (item.createdBy || '').toLowerCase();
                const adminNotes = (item.adminNotes || '').toLowerCase();
                if (!title.includes(q) && !details.includes(q) && !dept.includes(q) && !createdBy.includes(q) && !adminNotes.includes(q)) {
                    return false;
                }
            }
            return true;
        });
    }, [broadcasts, currentType, selectedDeptFilter, selectedCategory, selectedStatus, searchQuery]);

    // Statistics counts
    const stats = useMemo(() => {
        const total = broadcasts.length;
        const newCount = broadcasts.filter(b => (b.status || 'new') === 'new').length;
        const inProgressCount = broadcasts.filter(b => b.status === 'in_progress').length;
        const completedCount = broadcasts.filter(b => b.status === 'completed').length;
        const rejectedCount = broadcasts.filter(b => b.status === 'rejected').length;
        
        // Distinct submitting departments
        const deptsCount = new Set(broadcasts.map(b => b.department).filter(Boolean)).size;

        return { total, newCount, inProgressCount, completedCount, rejectedCount, deptsCount };
    }, [broadcasts]);

    const handleCreateBroadcast = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTitle.trim()) return;
        try {
            const submittingDept = (isAdmin && newDept) ? newDept : (departmentName || 'المتابعة المركزية');
            const creatorName = user?.displayName || user?.name || profile?.name || 'موظف الشعبة';
            const creatorUid = user?.uid || user?.id || profile?.uid || profile?.id || '';

            let createdId = '';
            const res = await fetch('/api/broadcasts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'create_broadcast',
                    title: newTitle.trim(),
                    details: newDetails.trim(),
                    type: currentType,
                    category: currentType === 'stationery' ? newCategory : 'general',
                    urgency: currentType === 'stationery' ? newUrgency : 'normal',
                    status: 'new',
                    adminNotes: '',
                    createdBy: creatorName,
                    creatorId: creatorUid,
                    department: submittingDept,
                }),
            });

            const data = await res.json().catch(() => ({}));
            if (res.ok && data?.ok) {
                createdId = data.id || '';
                if (data.broadcast) {
                    setBroadcasts(prev => [data.broadcast, ...prev.filter(b => b.id !== data.broadcast.id)]);
                }
            } else {
                const docRef = await addDoc(collection(db, 'admin_broadcasts'), {
                    title: newTitle.trim(),
                    details: newDetails.trim(),
                    type: currentType,
                    category: currentType === 'stationery' ? newCategory : 'general',
                    urgency: currentType === 'stationery' ? newUrgency : 'normal',
                    status: 'new',
                    adminNotes: '',
                    timestamp: serverTimestamp(),
                    createdBy: creatorName,
                    creatorId: creatorUid,
                    department: submittingDept
                });
                createdId = docRef.id;
            }

            // Activity Log (non-blocking)
            try {
                await logActivity(user || profile, 'طلب احتياجات جديد', `تم تقديم طلب احتياجات جديد [${newTitle.trim()}] من قبل [${submittingDept}]`, {
                    department: submittingDept,
                    targetDepartment: 'الإدارة والحاسبة',
                    type: 'stationery_need',
                    broadcastId: createdId
                });
            } catch (logErr) {
                console.warn('Activity log non-fatal warning:', logErr);
            }

            await fetchBroadcastsFromServer();
            setShowCreateModal(false);
            setNewTitle('');
            setNewDetails('');
            setNewCategory('stationery');
            setNewUrgency('normal');
            globalShowAlert('تم إرسال طلب الاحتياجات إلى شعبة الإدارة والحاسبة بنجاح!', 'success');
        } catch (error) {
            console.error("Error creating broadcast", error);
            globalShowAlert('حدث خطأ أثناء حفظ الطلب.');
        }
    };

    const handleDeleteBroadcast = async (e: React.MouseEvent, id: string) => {
        e.stopPropagation();
        globalShowConfirm('هل أنت متأكد من الحذف؟ سيتم حذف جميع السجلات المتعلقة بهذا الطلب.', async () => {
            try {
                const res = await fetch('/api/broadcasts', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'delete_broadcast', id }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok || !data?.ok) {
                    await deleteDoc(doc(db, 'admin_broadcasts', id));
                    const resQ = query(collection(db, 'admin_broadcast_responses'), where('broadcastId', '==', id));
                    const snap = await getDocs(resQ);
                    snap.forEach(async (d) => {
                        await deleteDoc(doc(db, 'admin_broadcast_responses', d.id));
                    });
                }
                setBroadcasts(prev => prev.filter(b => b.id !== id));
                if (selectedBroadcast?.id === id) setSelectedBroadcast(null);
                if (selectedNeedsItem?.id === id) setSelectedNeedsItem(null);
                globalShowAlert('تم الحذف بنجاح');
            } catch (error) {
                console.error("Error deleting broadcast:", error);
            }
        });
    };

    const handleUpdateStationeryStatus = async (item: any, newStatus: string, newNotes?: string) => {
        if (!item?.id) return;
        setIsSavingAdminAction(true);
        try {
            const adminName = user?.displayName || user?.name || profile?.name || 'شعبة الإدارة والحاسبة';
            const res = await fetch('/api/broadcasts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'update_status',
                    id: item.id,
                    status: newStatus,
                    adminUpdatedBy: adminName,
                    ...(newNotes !== undefined ? { adminNotes: newNotes } : {}),
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data?.ok) {
                const updatePayload: any = {
                    status: newStatus,
                    adminUpdatedBy: adminName,
                    adminUpdatedAt: serverTimestamp(),
                };
                if (newNotes !== undefined) {
                    updatePayload.adminNotes = newNotes;
                }
                await updateDoc(doc(db, 'admin_broadcasts', item.id), updatePayload);
            }

            const statusLabels: any = {
                'new': 'طلب جديد',
                'in_progress': 'قيد التدقيق والتجهيز',
                'completed': 'تم التجهيز والتسليم',
                'rejected': 'معتذر / مؤجل'
            };

            try {
                await logActivity(user || profile, 'تحديث حالة طلب احتياجات', `تم تغيير حالة طلب [${item.title}] للشعبة [${item.department}] إلى: ${statusLabels[newStatus] || newStatus}`, {
                    department: 'الإدارة والحاسبة',
                    targetDepartment: item.department,
                    broadcastId: item.id,
                    status: newStatus
                });
            } catch (_) {}

            setBroadcasts(prev => prev.map(b => b.id === item.id ? {
                ...b,
                status: newStatus,
                adminNotes: newNotes !== undefined ? newNotes : b.adminNotes,
                adminUpdatedBy: adminName
            } : b));

            if (selectedNeedsItem?.id === item.id) {
                setSelectedNeedsItem((prev: any) => ({
                    ...prev,
                    status: newStatus,
                    adminNotes: newNotes !== undefined ? newNotes : prev.adminNotes,
                    adminUpdatedBy: adminName
                }));
            }

            globalShowAlert('تم تحديث حالة الطلب وملاحظات الإدارة بنجاح!', 'success');
        } catch (error) {
            console.error('Error updating stationery status:', error);
            globalShowAlert('حدث خطأ أثناء تحديث الحالة.');
        } finally {
            setIsSavingAdminAction(false);
        }
    };

    const handleSubmitResponse = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!myResponseText.trim() || !selectedBroadcast) return;
        
        try {
            const submittedBy = user?.displayName || user?.name || profile?.name || 'موظف';
            const res = await fetch('/api/broadcasts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'submit_response',
                    broadcastId: selectedBroadcast.id,
                    department: departmentName,
                    content: myResponseText,
                    submittedBy,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data?.ok) {
                const myRes = responses.find((r: any) => r.department === departmentName);
                if (myRes) {
                    await updateDoc(doc(db, 'admin_broadcast_responses', myRes.id), {
                        content: myResponseText,
                        updatedAt: serverTimestamp(),
                        updatedBy: submittedBy
                    });
                } else {
                    await addDoc(collection(db, 'admin_broadcast_responses'), {
                        broadcastId: selectedBroadcast.id,
                        department: departmentName,
                        content: myResponseText,
                        timestamp: serverTimestamp(),
                        submittedBy
                    });
                }
            }
            globalShowAlert('تم حفظ البيانات بنجاح!');
        } catch (error) {
            console.error("Error saving response", error);
            globalShowAlert('حدث خطأ أثناء الحفظ.');
        }
    };

    if (!currentType) return null;

    const icons: any = {
        'stationery': <Package className="w-7 h-7 text-purple-500 animate-pulse"/>,
        'form': <ClipboardList className="w-7 h-7 text-emerald-400"/>,
        'instruction': <BookOpen className="w-7 h-7 text-blue-400"/>
    };
    
    const getStationeryTitle = () => {
        if (isAdmin || departmentName === 'الإدارة والحاسبة') return 'احتياجات القسم المجمعة (قرطاسية، أثاث، وحاسبات وتجهيزات)';
        if (departmentName.includes('وحدة')) return 'احتياجات الوحدة (قرطاسية، أثاث، وحاسبات وتجهيزات)';
        return 'احتياجات الشعبة (قرطاسية، أثاث، وحاسبات وتجهيزات)';
    };

    const titles: any = {
        'stationery': getStationeryTitle(),
        'form': 'ملء المعلومات والاستمارات',
        'instruction': 'التعليمات والتعاميم المركزية'
    };

    const isCentralAdminView = isAdmin || departmentName === 'الإدارة والحاسبة';

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            {/* ── TOP HEADER ── */}
            <div className="bg-white/70 dark:bg-[#0a0f1c]/80 backdrop-blur-xl p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="flex items-start gap-4">
                    <div className="p-3.5 rounded-2xl bg-gradient-to-br from-purple-500/20 to-indigo-500/20 text-purple-600 dark:text-purple-400 border border-purple-500/30 shadow-inner flex-shrink-0">
                        {icons[currentType]}
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">{titles[currentType]}</h3>
                            {isCentralAdminView && currentType === 'stationery' && (
                                <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-600 dark:text-purple-300 border border-purple-500/30">
                                    وارد الإدارة المركزي
                                </span>
                            )}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-bold mt-1">
                            {currentType === 'stationery'
                                ? (isCentralAdminView 
                                    ? 'منظومة إدارة وتجهيز طلبات واحتياجات جميع شعب ووحدات القسم مع إمكانية الفرز والتحديث والطباعة'
                                    : 'إرسال ومتابعة احتياجات الشعبة من القرطاسية والمطبوعات والأثاث والحاسبات إلى شعبة الإدارة')
                                : 'متابعة التعاميم والاستمارات واستجابات الأقسام'}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {currentType === 'stationery' && isCentralAdminView && (
                        <button 
                            onClick={() => setShowPrintModal(true)} 
                            className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-2 border border-slate-300/80 dark:border-slate-700 transition-all hover:scale-[1.02] shadow-sm"
                            title="طباعة كشف مجمع باحتياجات الشعب"
                        >
                            <Printer className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                            <span>طباعة كشف مجمع</span>
                        </button>
                    )}

                    {(isAdmin || currentType === 'stationery') && (
                        <button 
                            onClick={() => setShowCreateModal(true)} 
                            className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-blue-500/25 transition-all hover:scale-[1.02]"
                        >
                            <Plus className="w-4 h-4"/> 
                            <span>{currentType === 'stationery' ? 'إضافة طلب احتياجات' : 'إضافة جديد'}</span>
                        </button>
                    )}
                </div>
            </div>

            {/* ── SPECIALIZED STATIONERY EXPERIENCE ── */}
            {currentType === 'stationery' ? (
                <div className="space-y-6">
                    {/* 1. KPI Statistics Banner */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                        <div className="bg-white/60 dark:bg-[#0a0f1c]/60 backdrop-blur-md p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
                            <div>
                                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي الطلبات</p>
                                <h4 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mt-1">{stats.total}</h4>
                                <span className="text-[10px] text-slate-400 font-bold">من {stats.deptsCount} شعب ووحدات</span>
                            </div>
                            <div className="w-12 h-12 rounded-2xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center font-black">
                                <Package className="w-6 h-6"/>
                            </div>
                        </div>

                        <div className="bg-white/60 dark:bg-[#0a0f1c]/60 backdrop-blur-md p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
                            <div>
                                <div className="flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full bg-sky-500 animate-ping"></span>
                                    <p className="text-xs font-bold text-sky-600 dark:text-sky-400">طلبات جديدة</p>
                                </div>
                                <h4 className="text-2xl sm:text-3xl font-black text-sky-600 dark:text-sky-400 mt-1">{stats.newCount}</h4>
                                <span className="text-[10px] text-slate-400 font-bold">بانتظار إجراء الإدارة</span>
                            </div>
                            <div className="w-12 h-12 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center font-black">
                                <Clock3 className="w-6 h-6"/>
                            </div>
                        </div>

                        <div className="bg-white/60 dark:bg-[#0a0f1c]/60 backdrop-blur-md p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
                            <div>
                                <p className="text-xs font-bold text-amber-600 dark:text-amber-400">قيد التدقيق والتجهيز</p>
                                <h4 className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400 mt-1">{stats.inProgressCount}</h4>
                                <span className="text-[10px] text-slate-400 font-bold">مخاطبات ومتابعة المواد</span>
                            </div>
                            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center font-black">
                                <RefreshCw className="w-6 h-6 animate-spin" style={{ animationDuration: '6s' }}/>
                            </div>
                        </div>

                        <div className="bg-white/60 dark:bg-[#0a0f1c]/60 backdrop-blur-md p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between">
                            <div>
                                <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">تم التجهيز والتسليم</p>
                                <h4 className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{stats.completedCount}</h4>
                                <span className="text-[10px] text-slate-400 font-bold">مكتمل ومستلم</span>
                            </div>
                            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-black">
                                <CheckCircle2 className="w-6 h-6"/>
                            </div>
                        </div>
                    </div>

                    {/* 2. Interactive Filter Toolbar */}
                    <div className="bg-white/70 dark:bg-[#0a0f1c]/80 backdrop-blur-xl p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
                        {/* Search + Clear row */}
                        <div className="flex flex-col sm:flex-row items-center gap-3">
                            <div className="relative flex-1 w-full">
                                <Search className="w-4 h-4 absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"/>
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="بحث في عنوان الاحتياج، تفاصيل المواد، اسم الشعبة، أو الموظف..."
                                    className="w-full h-11 pr-11 pl-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/90 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500/40"
                                />
                                {searchQuery && (
                                    <button onClick={() => setSearchQuery('')} className="absolute left-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600">
                                        <X className="w-4 h-4" />
                                    </button>
                                )}
                            </div>

                            {/* Status Quick Filter */}
                            <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
                                {[
                                    { id: 'all', label: 'الكل' },
                                    { id: 'new', label: 'جديد' },
                                    { id: 'in_progress', label: 'قيد التجهيز' },
                                    { id: 'completed', label: 'مكتمل' }
                                ].map(s => (
                                    <button
                                        key={s.id}
                                        onClick={() => setSelectedStatus(s.id)}
                                        className={`px-3 py-2 rounded-xl text-xs font-black transition-all whitespace-nowrap ${
                                            selectedStatus === s.id
                                                ? 'bg-purple-600 text-white shadow-md shadow-purple-500/25'
                                                : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                                        }`}
                                    >
                                        {s.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Category Filter Chips */}
                        <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar">
                            <span className="text-xs font-bold text-slate-400 flex items-center gap-1 whitespace-nowrap pl-2">
                                <Filter className="w-3.5 h-3.5" /> الصنف:
                            </span>
                            {[
                                { id: 'all', label: 'جميع الأصناف', icon: '🌟' },
                                { id: 'stationery', label: 'قرطاسية ومطبوعات', icon: '📑' },
                                { id: 'devices', label: 'أجهزة وحاسبات', icon: '💻' },
                                { id: 'furniture', label: 'أثاث وتجهيزات', icon: '🪑' },
                                { id: 'maintenance', label: 'صيانة وتصليح', icon: '🛠️' },
                                { id: 'general', label: 'احتياجات عامة', icon: '📦' }
                            ].map(cat => (
                                <button
                                    key={cat.id}
                                    onClick={() => setSelectedCategory(cat.id)}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap border ${
                                        selectedCategory === cat.id
                                            ? 'bg-slate-800 text-white dark:bg-white dark:text-slate-900 border-slate-700 dark:border-white shadow-sm'
                                            : 'bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                                    }`}
                                >
                                    <span>{cat.icon}</span>
                                    <span>{cat.label}</span>
                                </button>
                            ))}
                        </div>

                        {/* Department Filter Pills (Visible when in Admin view) */}
                        {isCentralAdminView && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar">
                                <span className="text-xs font-bold text-slate-400 flex items-center gap-1 whitespace-nowrap pl-2">
                                    <Building className="w-3.5 h-3.5" /> الشعبة:
                                </span>
                                <button
                                    onClick={() => setSelectedDeptFilter('all')}
                                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                                        selectedDeptFilter === 'all'
                                            ? 'bg-indigo-600 text-white font-black'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                                    }`}
                                >
                                    كافة الشعب ({broadcasts.length})
                                </button>
                                {availableDepartments.map(dept => {
                                    const count = broadcasts.filter(b => b.department === dept).length;
                                    if (count === 0 && selectedDeptFilter !== dept) return null;
                                    return (
                                        <button
                                            key={dept}
                                            onClick={() => setSelectedDeptFilter(dept)}
                                            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 border ${
                                                selectedDeptFilter === dept
                                                    ? 'bg-indigo-600 text-white font-black border-indigo-600 shadow-sm'
                                                    : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100'
                                            }`}
                                        >
                                            <span>{dept}</span>
                                            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${selectedDeptFilter === dept ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'}`}>{count}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* 3. Cards Grid List */}
                    <div className="space-y-4">
                        {filteredBroadcasts.length === 0 ? (
                            <div className="py-16 text-center bg-white/40 dark:bg-[#0a0f1c]/40 rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 p-8">
                                <div className="w-16 h-16 rounded-3xl bg-slate-100 dark:bg-slate-800/60 flex items-center justify-center mx-auto mb-3 text-slate-400">
                                    <Package className="w-8 h-8 opacity-40"/>
                                </div>
                                <h4 className="font-black text-slate-700 dark:text-slate-300 text-base">لا توجد طلبات مطابقة للمعايير المحددة</h4>
                                <p className="text-xs text-slate-400 font-bold mt-1">جرّب تغيير خيارات البحث أو الفلترة أو إضافة طلب جديد</p>
                                {(searchQuery || selectedCategory !== 'all' || selectedStatus !== 'all' || selectedDeptFilter !== 'all') && (
                                    <button 
                                        onClick={() => { setSearchQuery(''); setSelectedCategory('all'); setSelectedStatus('all'); setSelectedDeptFilter('all'); }}
                                        className="mt-4 px-4 py-2 bg-purple-600/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 rounded-xl text-xs font-black hover:bg-purple-600/20 transition-colors"
                                    >
                                        إعادة ضبط الفلاتر
                                    </button>
                                )}
                            </div>
                        ) : (
                            filteredBroadcasts.map((item) => {
                                const catInfo = getCategoryInfo(item);
                                const statusInfo = getStatusInfo(item);
                                const urgencyInfo = getUrgencyInfo(item.urgency);
                                const formattedDate = item.timestamp?.seconds 
                                    ? new Date(item.timestamp.seconds * 1000).toLocaleDateString('en-GB') 
                                    : '-';

                                return (
                                    <div 
                                        key={item.id}
                                        onClick={() => setSelectedNeedsItem(item)}
                                        className="bg-white/80 dark:bg-[#0a0f1c]/80 backdrop-blur-md p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-xl hover:border-purple-500/40 transition-all duration-200 cursor-pointer relative overflow-hidden group"
                                    >
                                        {/* Right Accent Bar based on status */}
                                        <div className={`absolute top-0 right-0 w-1.5 h-full ${
                                            statusInfo.id === 'completed' ? 'bg-emerald-500' :
                                            statusInfo.id === 'in_progress' ? 'bg-amber-500' :
                                            statusInfo.id === 'rejected' ? 'bg-slate-400' : 'bg-sky-500'
                                        }`}></div>

                                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                            {/* Main Info */}
                                            <div className="flex-1 space-y-2.5">
                                                {/* Badges Row */}
                                                <div className="flex flex-wrap items-center gap-2">
                                                    {/* Department Badge */}
                                                    {item.department && (
                                                        <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full ${getDepartmentBadgeStyle(item.department)}`}>
                                                            {item.department}
                                                        </span>
                                                    )}

                                                    {/* Category Badge */}
                                                    <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1 ${catInfo.badgeClass}`}>
                                                        <span>{catInfo.icon}</span>
                                                        <span>{catInfo.label}</span>
                                                    </span>

                                                    {/* Urgency Badge if not normal */}
                                                    {item.urgency && item.urgency !== 'normal' && (
                                                        <span className={`text-[10px] px-2 py-0.5 rounded-full ${urgencyInfo.badgeClass}`}>
                                                            {urgencyInfo.label}
                                                        </span>
                                                    )}

                                                    {/* Status Badge */}
                                                    <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1 ${statusInfo.badgeClass}`}>
                                                        <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.id === 'completed' ? 'bg-emerald-500' : statusInfo.id === 'in_progress' ? 'bg-amber-500' : 'bg-sky-500'}`}></span>
                                                        <span>{statusInfo.label}</span>
                                                    </span>

                                                    {/* Date */}
                                                    <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1 mr-auto">
                                                        <Calendar className="w-3 h-3"/>
                                                        <span>{formattedDate}</span>
                                                    </span>
                                                </div>

                                                {/* Title */}
                                                <h4 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                                                    <span>{item.title}</span>
                                                </h4>

                                                {/* Details preview */}
                                                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium whitespace-pre-line line-clamp-2 leading-relaxed bg-slate-50/70 dark:bg-slate-900/50 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/60">
                                                    {item.details || 'لا توجد تفاصيل إضافية مسجلة.'}
                                                </p>

                                                {/* Admin Notes Callout if present */}
                                                {item.adminNotes && (
                                                    <div className="bg-purple-500/10 border border-purple-500/25 rounded-xl p-2.5 text-xs flex items-start gap-2">
                                                        <ShieldCheck className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5"/>
                                                        <div>
                                                            <span className="font-black text-purple-700 dark:text-purple-300">متابعة وإجراء الإدارة: </span>
                                                            <span className="text-slate-700 dark:text-slate-300 font-bold">{item.adminNotes}</span>
                                                            {item.adminUpdatedBy && (
                                                                <span className="text-[10px] text-purple-500 block mt-0.5">بواسطة: {item.adminUpdatedBy}</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Actions & Submitter */}
                                            <div className="flex lg:flex-col items-center lg:items-end justify-between border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100 dark:border-slate-800 gap-3 shrink-0">
                                                <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                                                    <Clock className="w-3.5 h-3.5 text-slate-400"/>
                                                    <span>مقدم الطلب: <strong className="text-slate-700 dark:text-slate-300 font-black">{item.createdBy || 'موظف'}</strong></span>
                                                </div>

                                                <div className="flex items-center gap-2">
                                                    {/* Quick Admin Status Dropdown */}
                                                    {isCentralAdminView && (
                                                        <select
                                                            value={item.status || 'new'}
                                                            onClick={(e) => e.stopPropagation()}
                                                            onChange={(e) => handleUpdateStationeryStatus(item, e.target.value)}
                                                            className="text-xs font-bold py-1.5 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-purple-500 cursor-pointer"
                                                        >
                                                            <option value="new">طلب جديد</option>
                                                            <option value="in_progress">قيد التجهيز</option>
                                                            <option value="completed">تم التجهيز</option>
                                                            <option value="rejected">معتذر / مؤجل</option>
                                                        </select>
                                                    )}

                                                    {/* View Details Button */}
                                                    <button 
                                                        onClick={(e) => { e.stopPropagation(); setSelectedNeedsItem(item); }}
                                                        className="px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 dark:bg-purple-500/10 dark:hover:bg-purple-500/20 text-purple-600 dark:text-purple-300 text-xs font-black flex items-center gap-1 transition-colors"
                                                    >
                                                        <Eye className="w-3.5 h-3.5" />
                                                        <span>التفاصيل</span>
                                                    </button>

                                                    {/* Delete Button */}
                                                    {(isAdmin || item.department === departmentName) && (
                                                        <button 
                                                            onClick={(e) => handleDeleteBroadcast(e, item.id)} 
                                                            className="p-1.5 rounded-lg text-rose-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors" 
                                                            title="حذف الطلب"
                                                        >
                                                            <Trash2 className="w-4 h-4"/>
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            ) : (
                /* ── EXISTING LIST VIEW FOR INSTRUCTIONS & FORMS ── */
                !selectedBroadcast ? (
                    <div className="space-y-4">
                        {broadcasts.length === 0 ? (
                            <div className="py-10 text-center text-slate-500 font-bold bg-white/40 dark:bg-[#0a0f1c]/40 rounded-2xl border border-slate-200/50 dark:border-slate-700/50">لا توجد سجلات حالياً.</div>
                        ) : broadcasts.map((b) => (
                            <div key={b.id} onClick={() => setSelectedBroadcast(b)} className="bg-white/60 dark:bg-[#0a0f1c]/60 p-5 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-lg relative group cursor-pointer hover:bg-blue-50/50 dark:hover:bg-slate-800/50 transition-all flex justify-between items-center">
                                {(isAdmin || b.department === departmentName) && (
                                    <button onClick={(e) => handleDeleteBroadcast(e, b.id)} className="absolute top-3 left-3 p-1.5 bg-rose-500/20 text-rose-400 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity z-10"><Trash2 className="w-4 h-4"/></button>
                                )}
                                <div className="flex-1">
                                    <h4 className="font-black text-slate-800 dark:text-white mb-2 text-lg flex items-center gap-2">
                                        {b.title}
                                        {b.timestamp && <span className="text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded-full font-bold">{new Date(b.timestamp.seconds * 1000).toLocaleDateString('en-GB')}</span>}
                                        {isAdmin && currentType === 'instruction' && (
                                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${b.status === 'published' ? 'bg-emerald-500/20 text-emerald-500' : 'bg-amber-500/20 text-amber-500'}`}>
                                                {b.status === 'published' ? 'تم التعميم' : 'قيد الانتظار'}
                                            </span>
                                        )}
                                    </h4>
                                    <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-1">{b.details}</p>
                                </div>
                                <div className="flex-shrink-0 flex items-center gap-2 mr-4">
                                    {isAdmin && currentType === 'instruction' && b.status === 'pending_admin' && (
                                        <button onClick={(e) => { e.stopPropagation(); setPublishBroadcastId(b.id); setSelectedTargets([]); setShowPublishModal(true); }} className="p-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg shadow-lg transition-colors" title="نشر التعميم للشعب">
                                            <Send className="w-4 h-4"/>
                                        </button>
                                    )}
                                    {isAdmin && currentType === 'instruction' && b.status === 'published' && (
                                        <button onClick={(e) => { e.stopPropagation(); setSelectedBroadcast(b); setShowReceiptsModal(true); }} className="p-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg shadow-lg transition-colors" title="إيصالات القراءة">
                                            <Eye className="w-4 h-4"/>
                                        </button>
                                    )}
                                    <ChevronLeft className="w-5 h-5 text-slate-400" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    // Detail View for Circulars & Forms
                    <div className="space-y-6">
                        <button onClick={() => setSelectedBroadcast(null)} className="flex items-center gap-2 text-slate-500 hover:text-blue-500 transition-colors font-bold text-sm">
                            <ChevronLeft className="w-4 h-4 rotate-180" /> العودة للقائمة
                        </button>
                        
                        <div className="bg-white/80 dark:bg-[#0a0f1c]/80 p-6 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl">
                            <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-4">{selectedBroadcast.title}</h2>
                            <div className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed text-sm p-4 bg-slate-50 dark:bg-slate-900 rounded-xl mb-4 border border-slate-100 dark:border-slate-800">
                                {selectedBroadcast.details || 'لا توجد تفاصيل.'}
                            </div>
                            {resolvedAttachment && (
                                <div className="mb-6">
                                    <h5 className="text-sm font-black text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                                        <FileText className="w-4 h-4 text-blue-500"/> المرفق (مهم للاطلاع)
                                    </h5>
                                    <a href={resolvedAttachment} target="_blank" rel="noopener noreferrer" 
                                        onClick={async () => {
                                            if (!isAdmin && currentType === 'instruction' && selectedBroadcast.status === 'published') {
                                                if (!selectedBroadcast.readReceipts || !selectedBroadcast.readReceipts[departmentName]) {
                                                    await updateDoc(doc(db, 'admin_broadcasts', selectedBroadcast.id), {
                                                        [`readReceipts.${departmentName}`]: new Date().toISOString()
                                                    });
                                                }
                                            }
                                        }}
                                        className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg font-bold text-sm transition-colors border border-slate-200 dark:border-slate-700">
                                        <Eye className="w-4 h-4"/> عرض المرفق وتسجيل القراءة
                                    </a>
                                </div>
                            )}
                            <div className="text-xs text-slate-400 font-bold flex items-center gap-1">
                                <Clock className="w-3 h-3"/> بواسطة {selectedBroadcast.createdBy}
                            </div>
                        </div>

                        {/* Section: My Department's Response */}
                        {currentType !== 'instruction' && currentType !== 'stationery' && !isAdmin && (
                            <div className="bg-white/80 dark:bg-[#0a0f1c]/80 p-6 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl">
                                <h3 className="text-lg font-black text-slate-800 dark:text-white mb-4 flex items-center gap-2">
                                    <ShieldCheck className="w-5 h-5 text-emerald-500"/> بيانات ورد شعبتك ({departmentName})
                                </h3>
                                <form onSubmit={handleSubmitResponse} className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">أدخل البيانات المطلوبة هنا:</label>
                                        <textarea 
                                            value={myResponseText}
                                            onChange={(e) => setMyResponseText(e.target.value)}
                                            required
                                            placeholder="قم بملء البيانات المطلوبة هنا..."
                                            className="w-full h-32 p-4 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-bold resize-none"
                                        />
                                    </div>
                                    <div className="flex justify-end">
                                        <button type="submit" className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/30">
                                            <Save className="w-4 h-4"/> حفظ وإرسال البيانات
                                        </button>
                                    </div>
                                </form>
                            </div>
                        )}

                        {/* Section: Admin View Responses */}
                        {isAdmin && currentType !== 'instruction' && currentType !== 'stationery' && (
                            <div className="bg-white/80 dark:bg-[#0a0f1c]/80 p-6 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl mt-8">
                                <h3 className="text-lg font-black text-slate-800 dark:text-white mb-6 flex items-center gap-2 border-b border-slate-200 dark:border-slate-700 pb-4">
                                    <Users className="w-5 h-5 text-indigo-500"/> استجابات جميع الشعب والوحدات ({responses.length})
                                </h3>
                                
                                <div className="space-y-4">
                                    {responses.length === 0 ? (
                                        <div className="text-center text-slate-500 font-bold p-8">لم تقم أي شعبة بالرد حتى الآن.</div>
                                    ) : responses.map((r) => (
                                        <div key={r.id} className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                                            <button 
                                                onClick={() => setExpandedDept(expandedDept === r.department ? null : r.department)}
                                                className="w-full bg-slate-50 dark:bg-slate-800/80 p-4 flex justify-between items-center hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                                            >
                                                <div className="flex items-center gap-2">
                                                    <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
                                                    <span className="font-black text-slate-800 dark:text-white">{r.department}</span>
                                                </div>
                                                <div className="flex items-center gap-4 text-sm text-slate-500">
                                                    <span>بواسطة: {r.submittedBy}</span>
                                                    {expandedDept === r.department ? <ChevronUp className="w-4 h-4"/> : <ChevronDown className="w-4 h-4"/>}
                                                </div>
                                            </button>
                                            
                                            {expandedDept === r.department && (
                                                <div className="p-4 bg-white dark:bg-[#0a0f1c] text-slate-700 dark:text-slate-300 whitespace-pre-wrap text-sm leading-relaxed border-t border-slate-200 dark:border-slate-700">
                                                    {r.content}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )
            )}

            {/* ── MODAL: DETAILED VIEW & ADMIN MANAGEMENT FOR NEEDS ── */}
            {selectedNeedsItem && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-in fade-in">
                    <div className="w-full max-w-2xl bg-white dark:bg-[#0a0f1c] rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[90vh] flex flex-col overflow-hidden">
                        {/* Modal Header */}
                        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                                    <Package className="w-5 h-5"/>
                                </div>
                                <div>
                                    <h3 className="font-black text-slate-900 dark:text-white text-lg">تفاصيل طلب الاحتياجات</h3>
                                    <p className="text-xs text-slate-400 font-bold">شعبة {selectedNeedsItem.department || 'القسم'}</p>
                                </div>
                            </div>
                            <button 
                                onClick={() => setSelectedNeedsItem(null)} 
                                className="p-2 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-6 overflow-y-auto custom-scrollbar space-y-6 flex-1">
                            {/* Badges overview */}
                            <div className="flex flex-wrap items-center gap-2 p-3 bg-slate-50 dark:bg-slate-900/80 rounded-2xl border border-slate-200/80 dark:border-slate-800">
                                <span className={`text-xs font-black px-3 py-1 rounded-full ${getDepartmentBadgeStyle(selectedNeedsItem.department)}`}>
                                    {selectedNeedsItem.department}
                                </span>
                                <span className={`text-xs font-black px-3 py-1 rounded-full ${getCategoryInfo(selectedNeedsItem).badgeClass}`}>
                                    {getCategoryInfo(selectedNeedsItem).icon} {getCategoryInfo(selectedNeedsItem).label}
                                </span>
                                <span className={`text-xs font-black px-3 py-1 rounded-full ${getStatusInfo(selectedNeedsItem).badgeClass}`}>
                                    {getStatusInfo(selectedNeedsItem).label}
                                </span>
                                {selectedNeedsItem.urgency && selectedNeedsItem.urgency !== 'normal' && (
                                    <span className={`text-xs px-3 py-1 rounded-full ${getUrgencyInfo(selectedNeedsItem.urgency).badgeClass}`}>
                                        {getUrgencyInfo(selectedNeedsItem.urgency).label}
                                    </span>
                                )}
                            </div>

                            {/* Title & Details */}
                            <div>
                                <label className="text-xs font-bold text-slate-400 block mb-1">عنوان الاحتياج:</label>
                                <h4 className="text-xl font-black text-slate-900 dark:text-white">{selectedNeedsItem.title}</h4>
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-400 block mb-1">قائمة المواد والتفاصيل المطلوبة:</label>
                                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                                    {selectedNeedsItem.details || 'لا توجد تفاصيل مسجلة.'}
                                </div>
                            </div>

                            {/* Submission meta */}
                            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50/50 dark:bg-slate-900/40 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800/80">
                                <div>
                                    <span className="text-slate-400 block font-bold">بواسطة الموظف:</span>
                                    <span className="text-slate-800 dark:text-slate-200 font-black mt-0.5 block">{selectedNeedsItem.createdBy || 'غير محدد'}</span>
                                </div>
                                <div>
                                    <span className="text-slate-400 block font-bold">تاريخ التقديم:</span>
                                    <span className="text-slate-800 dark:text-slate-200 font-black mt-0.5 block">
                                        {selectedNeedsItem.timestamp?.seconds 
                                            ? new Date(selectedNeedsItem.timestamp.seconds * 1000).toLocaleString('ar-IQ') 
                                            : '-'}
                                    </span>
                                </div>
                            </div>

                            {/* Administration Action Center (Only for Admin / Central Admin) */}
                            {isCentralAdminView ? (
                                <div className="p-5 rounded-2xl bg-gradient-to-br from-purple-500/5 to-indigo-500/5 border-2 border-purple-500/20 space-y-4">
                                    <div className="flex items-center gap-2">
                                        <ShieldCheck className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                                        <h5 className="font-black text-slate-900 dark:text-white text-sm">لوحة إجراءات وتجهيز شعبة الإدارة والحاسبة</h5>
                                    </div>

                                    <div>
                                        <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-2">تحديث حالة الطلب:</label>
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                            {[
                                                { id: 'new', label: 'طلب جديد', color: 'sky' },
                                                { id: 'in_progress', label: 'قيد التجهيز', color: 'amber' },
                                                { id: 'completed', label: 'تم التجهيز', color: 'emerald' },
                                                { id: 'rejected', label: 'معتذر / مؤجل', color: 'slate' }
                                            ].map((st) => (
                                                <button
                                                    key={st.id}
                                                    type="button"
                                                    onClick={() => setAdminActionStatus(st.id)}
                                                    className={`py-2 px-3 rounded-xl text-xs font-black transition-all border ${
                                                        adminActionStatus === st.id
                                                            ? (st.id === 'completed' ? 'bg-emerald-600 text-white border-emerald-600 shadow-md' :
                                                               st.id === 'in_progress' ? 'bg-amber-500 text-white border-amber-500 shadow-md' :
                                                               st.id === 'rejected' ? 'bg-slate-700 text-white border-slate-700 shadow-md' :
                                                               'bg-sky-600 text-white border-sky-600 shadow-md')
                                                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                                                    }`}
                                                >
                                                    {st.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div>
                                        <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                                            ملاحظات وإجراءات الإدارة (رقم المذكرة، تاريخ التجهيز، أو سبب الاعتذار):
                                        </label>
                                        <textarea
                                            value={adminActionNotes}
                                            onChange={(e) => setAdminActionNotes(e.target.value)}
                                            placeholder="مثال: تم توجيه مذكرة مخزنية برقم 435 بتاريخ 2026/10/18 لتجهيز الشعبة بالمواد المطلوبة..."
                                            className="w-full h-24 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500/40 resize-none"
                                        />
                                    </div>

                                    <div className="flex justify-end">
                                        <button
                                            type="button"
                                            disabled={isSavingAdminAction}
                                            onClick={() => handleUpdateStationeryStatus(selectedNeedsItem, adminActionStatus, adminActionNotes)}
                                            className="px-6 py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-black flex items-center gap-2 shadow-lg shadow-purple-500/25 transition-all disabled:opacity-50"
                                        >
                                            <Save className="w-4 h-4"/>
                                            <span>{isSavingAdminAction ? 'جاري الحفظ...' : 'حفظ الإجراء وإشعار الشعبة'}</span>
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                selectedNeedsItem.adminNotes && (
                                    <div className="p-4 rounded-2xl bg-purple-50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-800/40">
                                        <h5 className="font-black text-purple-700 dark:text-purple-300 text-xs flex items-center gap-1.5 mb-1.5">
                                            <ShieldCheck className="w-4 h-4"/> ملاحظات وإجراءات شعبة الإدارة:
                                        </h5>
                                        <p className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                                            {selectedNeedsItem.adminNotes}
                                        </p>
                                        {selectedNeedsItem.adminUpdatedBy && (
                                            <span className="text-[10px] text-slate-400 block mt-2">
                                                المسؤول: {selectedNeedsItem.adminUpdatedBy}
                                            </span>
                                        )}
                                    </div>
                                )
                            )}
                        </div>

                        {/* Modal Footer */}
                        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between">
                            <button
                                type="button"
                                onClick={() => {
                                    window.print();
                                }}
                                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold flex items-center gap-1.5"
                            >
                                <Printer className="w-3.5 h-3.5" />
                                <span>طباعة الاستمارة</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setSelectedNeedsItem(null)}
                                className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white dark:bg-white dark:text-slate-900 rounded-xl text-xs font-black"
                            >
                                إغلاق
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── MODAL: CONSOLIDATED PRINT VIEW (كشف مجمع) ── */}
            {showPrintModal && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in">
                    <div className="w-full max-w-4xl bg-white text-slate-900 p-8 rounded-3xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
                        <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-200 print:hidden">
                            <h3 className="text-xl font-black text-slate-800 flex items-center gap-2">
                                <Printer className="w-5 h-5 text-purple-600"/> معاينة وطباعة الكشف المجمع للاحتياجات
                            </h3>
                            <div className="flex items-center gap-2">
                                <button 
                                    onClick={() => window.print()}
                                    className="px-5 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl font-black text-xs flex items-center gap-2 shadow-lg shadow-purple-500/30"
                                >
                                    <Printer className="w-4 h-4"/> طباعة الكشف الآن
                                </button>
                                <button onClick={() => setShowPrintModal(false)} className="p-2 text-slate-400 hover:text-slate-600 rounded-lg">
                                    <X className="w-5 h-5"/>
                                </button>
                            </div>
                        </div>

                        {/* Printable Document Paper */}
                        <div id="printable-needs-report" className="overflow-y-auto custom-scrollbar flex-1 p-4 bg-white text-black space-y-6">
                            {/* Official Iraqi Header */}
                            <div className="text-center border-b-2 border-slate-900 pb-4">
                                <h3 className="text-base font-bold">جمهورية العراق - وزارة النفط</h3>
                                <h2 className="text-lg font-black mt-0.5">شركة توزيع المنتجات النفطية</h2>
                                <h1 className="text-xl font-black text-purple-900 mt-1">قسم التنسيق والمتابعة المركزي - شعبة الإدارة والحاسبة</h1>
                                <p className="text-sm font-bold mt-2 underline underline-offset-4">
                                    كشف الاحتياجات المجمعة لشعب ووحدات القسم (قرطاسية، أثاث، وحاسبات وتجهيزات)
                                </p>
                                <div className="flex justify-between text-xs font-bold mt-3 text-slate-600">
                                    <span>تاريخ إعداد الكشف: {new Date().toLocaleDateString('ar-IQ')}</span>
                                    <span>إجمالي الطلبات المدرجة: {filteredBroadcasts.length}</span>
                                    <span>حالة الفرز: {selectedStatus === 'all' ? 'جميع الحالات' : selectedStatus}</span>
                                </div>
                            </div>

                            {/* Summary Table */}
                            <table className="w-full text-right text-xs border-collapse border border-slate-400">
                                <thead>
                                    <tr className="bg-slate-100 text-slate-900 font-black">
                                        <th className="border border-slate-400 p-2 text-center w-8">#</th>
                                        <th className="border border-slate-400 p-2 w-32">الشعبة / التشكيل</th>
                                        <th className="border border-slate-400 p-2 w-28">الصنف</th>
                                        <th className="border border-slate-400 p-2">عنوان ومفردات الاحتياج المطلوبة</th>
                                        <th className="border border-slate-400 p-2 w-20 text-center">الأسبقية</th>
                                        <th className="border border-slate-400 p-2 w-24 text-center">الحالة</th>
                                        <th className="border border-slate-400 p-2 w-36">ملاحظات وإجراء الإدارة</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredBroadcasts.map((b, idx) => (
                                        <tr key={b.id} className="border-b border-slate-300">
                                            <td className="border border-slate-300 p-2 text-center font-bold">{idx + 1}</td>
                                            <td className="border border-slate-300 p-2 font-black">{b.department || '-'}</td>
                                            <td className="border border-slate-300 p-2 font-bold">{getCategoryInfo(b).label}</td>
                                            <td className="border border-slate-300 p-2">
                                                <div className="font-black text-slate-900">{b.title}</div>
                                                <div className="text-[11px] text-slate-600 whitespace-pre-line mt-1">{b.details}</div>
                                            </td>
                                            <td className="border border-slate-300 p-2 text-center font-bold">
                                                {b.urgency === 'critical' ? 'طارئ' : b.urgency === 'urgent' ? 'عاجل' : 'عادي'}
                                            </td>
                                            <td className="border border-slate-300 p-2 text-center font-bold">
                                                {getStatusInfo(b).label}
                                            </td>
                                            <td className="border border-slate-300 p-2 text-[11px] text-slate-700">
                                                {b.adminNotes || '-'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            {/* Signatures Area */}
                            <div className="grid grid-cols-3 gap-6 pt-10 text-center text-xs font-black mt-8">
                                <div>
                                    <p>منظم الكشف</p>
                                    <p className="mt-8">التوقيع: .....................</p>
                                </div>
                                <div>
                                    <p>مسؤول شعبة الإدارة والحاسبة</p>
                                    <p className="mt-1 font-bold text-slate-600">السيد منار يحيى كاظم</p>
                                    <p className="mt-6">التوقيع: .....................</p>
                                </div>
                                <div>
                                    <p>مدير قسم التنسيق والمتابعة المركزي</p>
                                    <p className="mt-1 font-bold text-slate-600">السيد حيدر رحمن خليف</p>
                                    <p className="mt-6">التوقيع: .....................</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ── CREATE BROADCAST / NEED MODAL ── */}
            {showCreateModal && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
                    <form onSubmit={handleCreateBroadcast} className="w-full max-w-lg bg-white dark:bg-[#0a0f1c] p-6 sm:p-8 rounded-[2.5rem] shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
                        <div className="flex justify-between items-center mb-2">
                            <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                                <Package className="w-6 h-6 text-purple-600"/>
                                <span>{currentType === 'stationery' ? 'إضافة طلب احتياجات وتجهيزات' : `إضافة ${titles[currentType]}`}</span>
                            </h3>
                            <button type="button" onClick={() => setShowCreateModal(false)} className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full">
                                <X className="w-5 h-5"/>
                            </button>
                        </div>

                        {/* Department selection (if Admin can pick target dept) */}
                        {currentType === 'stationery' && (
                            <>
                                {isAdmin && (
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 mb-1">الشعبة / الوحدة الطالبة:</label>
                                        <select
                                            value={newDept}
                                            onChange={(e) => setNewDept(e.target.value)}
                                            className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500"
                                        >
                                            {availableDepartments.map(d => (
                                                <option key={d} value={d}>{d}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                {/* Category selector */}
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 mb-1.5">صنف الاحتياج:</label>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                        {[
                                            { id: 'stationery', label: 'قرطاسية ومطبوعات', icon: '📑' },
                                            { id: 'devices', label: 'حاسبات وشبكات', icon: '💻' },
                                            { id: 'furniture', label: 'أثاث وتجهيزات', icon: '🪑' },
                                            { id: 'maintenance', label: 'صيانة وتصليح', icon: '🛠️' },
                                            { id: 'general', label: 'احتياجات عامة', icon: '📦' }
                                        ].map(c => (
                                            <button
                                                key={c.id}
                                                type="button"
                                                onClick={() => setNewCategory(c.id)}
                                                className={`py-2 px-2.5 rounded-xl text-xs font-black border transition-all flex items-center justify-center gap-1.5 ${
                                                    newCategory === c.id
                                                        ? 'bg-purple-600 text-white border-purple-600 shadow-md shadow-purple-500/25'
                                                        : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                                                }`}
                                            >
                                                <span>{c.icon}</span>
                                                <span>{c.label}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Urgency selector */}
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 mb-1.5">درجة الأسبقية:</label>
                                    <div className="grid grid-cols-3 gap-2">
                                        {[
                                            { id: 'normal', label: 'عادي' },
                                            { id: 'urgent', label: 'عاجل ⚡' },
                                            { id: 'critical', label: 'طارئ وفوري 🚨' }
                                        ].map(u => (
                                            <button
                                                key={u.id}
                                                type="button"
                                                onClick={() => setNewUrgency(u.id)}
                                                className={`py-2 rounded-xl text-xs font-black border transition-all text-center ${
                                                    newUrgency === u.id
                                                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-md'
                                                        : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                                                }`}
                                            >
                                                {u.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </>
                        )}

                        <div>
                            <label className="block text-xs font-bold text-slate-500 mb-1">عنوان الطلب:</label>
                            <input 
                                required 
                                placeholder={currentType === 'stationery' ? "مثال: طلب حاسبات مكتبية وطابعات ليزرية" : "العنوان..."}
                                value={newTitle} 
                                onChange={(e) => setNewTitle(e.target.value)} 
                                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-4 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500" 
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-500 mb-1">مفردات الاحتياج والكميات المطلوبة بالتفصيل:</label>
                            <textarea 
                                required 
                                placeholder={currentType === 'stationery' 
                                    ? "اكتب المواد المطلوبة مع الأعداد:\n1. رزم ورق A4 (عدد 20)\n2. أقلام جاف أزرق وأسود (عدد 50)\n3. حاسبة مكتبية ديسكتوب بمواصفات حديثة (عدد 2)..." 
                                    : "التفاصيل والتعليمات الإضافية..."} 
                                value={newDetails} 
                                onChange={(e) => setNewDetails(e.target.value)} 
                                className="w-full h-28 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500 resize-none" 
                            />
                        </div>

                        <button type="submit" className="w-full h-12 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl font-black text-sm flex justify-center items-center gap-2 shadow-xl shadow-purple-500/25 transition-all hover:scale-[1.01] mt-2">
                            <Send className="w-4 h-4"/> 
                            <span>{currentType === 'stationery' ? 'إرسال الطلب لشعبة الإدارة' : 'تعميم ونشر'}</span>
                        </button>
                    </form>
                </div>
            )}

            {/* ── MODAL: PUBLISH CIRCULAR (for circulars) ── */}
            {showPublishModal && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
                    <div className="w-full max-w-lg bg-white dark:bg-[#0a0f1c] p-6 sm:p-8 rounded-[2.5rem] shadow-2xl border border-slate-200 dark:border-slate-800">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-2xl font-black text-slate-800 dark:text-white">تعميم ونشر للشعب</h3>
                            <button type="button" onClick={() => setShowPublishModal(false)} className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700"><X className="w-5 h-5"/></button>
                        </div>
                        <div className="mb-6 space-y-2 max-h-64 overflow-y-auto pr-2">
                            {ALL_DEPARTMENTS.filter(d => d !== 'الإدارة والحاسبة').map(dept => (
                                <label key={dept} className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                    <input 
                                        type="checkbox" 
                                        className="w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                                        checked={selectedTargets.includes(dept)}
                                        onChange={(e) => {
                                            if (e.target.checked) setSelectedTargets([...selectedTargets, dept]);
                                            else setSelectedTargets(selectedTargets.filter(t => t !== dept));
                                        }}
                                    />
                                    <span className="font-bold text-slate-700 dark:text-slate-300">{dept}</span>
                                </label>
                            ))}
                        </div>
                        <div className="flex justify-between items-center mb-6">
                            <button onClick={() => setSelectedTargets(ALL_DEPARTMENTS.filter(d => d !== 'الإدارة والحاسبة'))} className="text-xs font-bold text-indigo-600 hover:text-indigo-500">تحديد الكل</button>
                            <button onClick={() => setSelectedTargets([])} className="text-xs font-bold text-slate-500 hover:text-slate-400">إلغاء التحديد</button>
                        </div>
                        <button 
                            onClick={async () => {
                                if (!publishBroadcastId || selectedTargets.length === 0) return;
                                try {
                                    const res = await fetch('/api/broadcasts', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({
                                            action: 'publish_circular',
                                            id: publishBroadcastId,
                                            targetedBranches: selectedTargets,
                                        }),
                                    });
                                    const data = await res.json().catch(() => ({}));
                                    if (!res.ok || !data?.ok) {
                                        await updateDoc(doc(db, 'admin_broadcasts', publishBroadcastId), {
                                            status: 'published',
                                            targetedBranches: selectedTargets,
                                            readReceipts: {}
                                        });
                                    }
                                    await fetchBroadcastsFromServer();
                                    setShowPublishModal(false);
                                    globalShowAlert('تم تعميم الكتاب بنجاح', 'success');
                                } catch (error) {
                                    globalShowAlert('حدث خطأ أثناء التعميم');
                                }
                            }}
                            disabled={selectedTargets.length === 0}
                            className="w-full h-12 bg-indigo-600 disabled:bg-slate-300 hover:bg-indigo-500 text-white rounded-xl font-black text-base flex justify-center items-center gap-2 shadow-xl shadow-indigo-500/30 transition-all hover:-translate-y-1">
                            <Send className="w-5 h-5"/> تعميم للجهات المحددة ({selectedTargets.length})
                        </button>
                    </div>
                </div>
            )}

            {/* ── MODAL: READ RECEIPTS (for circulars) ── */}
            {showReceiptsModal && selectedBroadcast && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
                    <div className="w-full max-w-lg bg-white dark:bg-[#0a0f1c] p-6 sm:p-8 rounded-[2.5rem] shadow-2xl border border-slate-200 dark:border-slate-800">
                        <div className="flex justify-between items-center mb-6 border-b border-slate-200 dark:border-slate-700 pb-4">
                            <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                                <Eye className="w-6 h-6 text-emerald-500"/> إيصالات القراءة
                            </h3>
                            <button type="button" onClick={() => { setShowReceiptsModal(false); setSelectedBroadcast(null); }} className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700"><X className="w-5 h-5"/></button>
                        </div>
                        <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
                            {safeArray(selectedBroadcast.targetedBranches).map((dept: string) => {
                                const isRead = selectedBroadcast.readReceipts && selectedBroadcast.readReceipts[dept];
                                return (
                                    <div key={dept} className="flex justify-between items-center p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
                                        <span className="font-bold text-slate-700 dark:text-slate-300">{dept}</span>
                                        {isRead ? (
                                            <div className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-xs font-bold bg-emerald-100 dark:bg-emerald-900/30 px-3 py-1.5 rounded-lg">
                                                <CheckCircle className="w-3.5 h-3.5"/>
                                                تمت القراءة ({new Date(selectedBroadcast.readReceipts[dept]).toLocaleString('en-GB')})
                                            </div>
                                        ) : (
                                            <div className="flex items-center gap-1 text-amber-600 dark:text-amber-400 text-xs font-bold bg-amber-100 dark:bg-amber-900/30 px-3 py-1.5 rounded-lg">
                                                <Clock className="w-3.5 h-3.5"/>
                                                قيد الانتظار
                                            </div>
                                        )}
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
