"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, limit } from 'firebase/firestore';
import { useAuth } from '@/modules/auth/AuthContext';
import { 
    Archive, 
    Search, 
    Filter, 
    FileText, 
    CheckCircle, 
    Clock, 
    Eye, 
    Download, 
    Printer, 
    Calendar, 
    Building, 
    User, 
    PenTool, 
    Layers, 
    ArrowUpRight, 
    RefreshCw, 
    QrCode, 
    ExternalLink,
    Send,
    Mail,
    X,
    ShieldCheck,
    FolderArchive,
    SlidersHorizontal,
    ChevronDown
} from 'lucide-react';
import DocumentZoomViewer from '@/components/DocumentZoomViewer';
import { exportOfficialDocx } from '@/lib/officialDocumentTemplates';
import { soundEffects } from '@/lib/soundEffects';

interface CentralArchiveUnitTabProps {
    departmentName?: string;
    theme?: string;
}

export default function CentralArchiveUnitTab({
    departmentName = 'الإدارة والحاسبة',
    theme = 'dark'
}: CentralArchiveUnitTabProps) {
    const { user, profile } = useAuth() as any;
    const [allMail, setAllMail] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const currentYearStr = String(new Date().getFullYear());
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedYear, setSelectedYear] = useState<string>(currentYearStr);
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [activeArchiveCategory, setActiveArchiveCategory] = useState<'all' | 'stage2_margin' | 'stage7_outgoing' | 'completed_incoming'>('all');
    const [selectedDeptFilter, setSelectedDeptFilter] = useState('all');
    const [viewItem, setViewItem] = useState<any | null>(null);
    const [zoomAttachmentUrl, setZoomAttachmentUrl] = useState<string | null>(null);
    const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
    const [fetchLimit, setFetchLimit] = useState<number>(100);
    const [rawLoadedCount, setRawLoadedCount] = useState<number>(0);

    // توسيع نافذة الجلب تلقائياً عند البحث أو التبديل إلى سنة أخرى حتى لا تختفي الكتب القديمة
    useEffect(() => {
        if ((searchQuery.trim() || selectedYear !== currentYearStr) && fetchLimit < 500) {
            setFetchLimit(500);
        }
    }, [searchQuery, selectedYear, currentYearStr, fetchLimit]);

    // Realtime subscription to the single admin_mail collection (ordered by single-field timestamp index + limit)
    useEffect(() => {
        const q = query(collection(db, 'admin_mail'), orderBy('timestamp', 'desc'), limit(fetchLimit));
        const unsub = onSnapshot(q, (snap) => {
            setRawLoadedCount(snap.docs.length);
            const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
            setAllMail(docs);
            setLoading(false);
        }, (err) => {
            console.error("Error loading central archive:", err);
            setLoading(false);
        });
        return () => unsub();
    }, [fetchLimit]);

    // Filter documents relevant to Central Archive
    // 1. Stage 2 margins: hasArchiveCopy === true OR archivedCopies includes director_margin OR directorMargin exists
    // 2. Stage 7 outgoing: hasOutgoingArchiveCopy === true OR archivedCopies includes outgoing_issuance OR isIssued === true
    // 3. Completed incoming: status === 'منجز'
    const archiveItems = useMemo(() => {
        return allMail.filter(m => {
            const hasStage2Archive = m.hasArchiveCopy === true || 
                (Array.isArray(m.archivedCopies) && m.archivedCopies.some((c: any) => c.stage === 'director_margin')) ||
                (Array.isArray(m.forwardedTo) && m.forwardedTo.some((f: any) => f.unit === 'وحدة الأرشفة' && f.archiveStage === 'director_margin')) ||
                !!m.directorMargin;

            const hasStage7Archive = m.hasOutgoingArchiveCopy === true || 
                m.isIssued === true || 
                m.stage === 'archived_outgoing' ||
                (Array.isArray(m.archivedCopies) && m.archivedCopies.some((c: any) => c.stage === 'outgoing_issuance' || c.type === 'صادر_نهائي')) ||
                (Array.isArray(m.forwardedTo) && m.forwardedTo.some((f: any) => f.unit === 'وحدة الأرشفة' && f.archiveStage === 'outgoing_issuance'));

            const isCompleted = m.status === 'منجز' || m.stage === 'completed';

            return hasStage2Archive || hasStage7Archive || isCompleted;
        });
    }, [allMail]);

    // Statistics
    const stats = useMemo(() => {
        const total = archiveItems.length;
        const stage2Count = archiveItems.filter(m => 
            m.hasArchiveCopy === true || 
            (Array.isArray(m.archivedCopies) && m.archivedCopies.some((c: any) => c.stage === 'director_margin')) ||
            !!m.directorMargin
        ).length;

        const stage7Count = archiveItems.filter(m => 
            m.hasOutgoingArchiveCopy === true || 
            m.isIssued === true || 
            m.stage === 'archived_outgoing' ||
            (Array.isArray(m.archivedCopies) && m.archivedCopies.some((c: any) => c.stage === 'outgoing_issuance'))
        ).length;

        const fullyCompleted = archiveItems.filter(m => m.stage === 'archived_outgoing' || m.status === 'صادر رسمياً ومؤرشف' || m.status === 'منجز').length;

        return { total, stage2Count, stage7Count, fullyCompleted };
    }, [archiveItems]);

    // Unique departments for filter
    const departments = useMemo(() => {
        const set = new Set<string>();
        archiveItems.forEach(m => {
            if (m.sourceDepartment) set.add(m.sourceDepartment);
            if (m.party) set.add(m.party);
            if (Array.isArray(m.forwardedTo)) {
                m.forwardedTo.forEach((f: any) => {
                    const dept = typeof f === 'string' ? f : f.department;
                    if (dept) set.add(dept);
                });
            }
        });
        return Array.from(set).filter(Boolean);
    }, [archiveItems]);

    // Filtered by active tab, search, and department
    const filteredList = useMemo(() => {
        return archiveItems.filter(m => {
            // Category filter
            if (activeArchiveCategory === 'stage2_margin') {
                const isStage2 = m.hasArchiveCopy === true || 
                    (Array.isArray(m.archivedCopies) && m.archivedCopies.some((c: any) => c.stage === 'director_margin')) ||
                    !!m.directorMargin;
                if (!isStage2) return false;
            } else if (activeArchiveCategory === 'stage7_outgoing') {
                const isStage7 = m.hasOutgoingArchiveCopy === true || 
                    m.isIssued === true || 
                    m.stage === 'archived_outgoing' ||
                    (Array.isArray(m.archivedCopies) && m.archivedCopies.some((c: any) => c.stage === 'outgoing_issuance'));
                if (!isStage7) return false;
            } else if (activeArchiveCategory === 'completed_incoming') {
                if (m.type !== 'وارد' || (m.status !== 'منجز' && m.stage !== 'completed')) return false;
            }

            // Department filter
            if (selectedDeptFilter !== 'all') {
                const matchDept = m.sourceDepartment === selectedDeptFilter || 
                    m.party === selectedDeptFilter ||
                    (Array.isArray(m.forwardedTo) && m.forwardedTo.some((f: any) => {
                        const d = typeof f === 'string' ? f : f.department;
                        return d === selectedDeptFilter;
                    }));
                if (!matchDept) return false;
            }

            // Year filter
            if (selectedYear && selectedYear !== 'all') {
                const rawDate = String(
                    m.incomingDate ||
                    m.date ||
                    m.outgoingUnitStamp?.date ||
                    m.issuedAt ||
                    (m.timestamp?.seconds ? new Date(m.timestamp.seconds * 1000).toISOString().slice(0, 10) : '')
                );
                const ym = rawDate.match(/(20\d{2})/);
                if (ym && ym[1] !== selectedYear) return false;
            }

            // Date range filter
            if (dateFrom || dateTo) {
                const rawDate = String(
                    m.incomingDate || m.date || m.outgoingProcedure?.date ||
                    (m.timestamp?.seconds ? new Date(m.timestamp.seconds * 1000).toISOString().slice(0, 10) : '')
                ).slice(0, 10);
                if (!rawDate) return false;
                if (dateFrom && rawDate < dateFrom) return false;
                if (dateTo && rawDate > dateTo) return false;
            }

            // Search query
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                const num = (m.number || '').toLowerCase();
                const outNum = (m.officialDocData?.outgoingNumber || m.outgoingProcedure?.number || '').toLowerCase();
                const subj = (m.subject || m.outgoingProcedure?.subject || '').toLowerCase();
                const party = (m.party || m.outgoingProcedure?.party || '').toLowerCase();
                const margin = (m.directorMargin?.marginText || '').toLowerCase();
                const signer = (m.managerSignature?.name || m.directorMargin?.marginedBy || '').toLowerCase();
                const issuer = (m.issuedBy || '').toLowerCase();

                return num.includes(q) || outNum.includes(q) || subj.includes(q) || party.includes(q) || margin.includes(q) || signer.includes(q) || issuer.includes(q);
            }

            return true;
        });
    }, [archiveItems, activeArchiveCategory, selectedDeptFilter, searchQuery, selectedYear, dateFrom, dateTo]);

    const handleDownloadWord = async (docData: any, subjectName: string) => {
        try {
            soundEffects.playSuccessChime();
            await exportOfficialDocx(docData);
        } catch (err) {
            console.error("Error downloading Word doc:", err);
        }
    };

    const handlePrintItem = () => {
        window.print();
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            {/* Header & Identity Card */}
            <div className="bg-gradient-to-r from-emerald-950/60 via-slate-900/90 to-teal-950/60 backdrop-blur-2xl p-6 sm:p-8 rounded-3xl border border-emerald-500/30 shadow-2xl relative overflow-hidden">
                <div className="absolute top-0 left-0 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none -translate-x-12 -translate-y-12" />
                <div className="absolute bottom-0 right-0 w-72 h-72 bg-teal-500/10 rounded-full blur-3xl pointer-events-none translate-x-12 translate-y-12" />

                <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 border-2 border-emerald-500/40 flex items-center justify-center text-emerald-400 shadow-xl shadow-emerald-500/20">
                            <FolderArchive className="w-8 h-8" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <h1 className="text-2xl sm:text-3xl font-black text-white tracking-wide">
                                    وحدة الأرشفة المركزية
                                </h1>
                                <span className="px-3 py-1 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-black rounded-full">
                                    شعبة الإدارة والحاسبة
                                </span>
                                <span className="px-3 py-1 bg-blue-500/20 border border-blue-500/40 text-blue-300 text-xs font-black rounded-full">
                                    سجل رقمي موحد (نسخة واحدة)
                                </span>
                            </div>
                            <p className="text-sm font-bold text-slate-300 mt-1 max-w-2xl leading-relaxed">
                                الأرشيف الرقمي السيادي لحفظ توثيق تهميشات الإدارة العليا (المرحلة 2) ونسخ الصادر النهائي المعتمد (المرحلة 7)، مرتبطة بالسجل الأولي مباشرة لضمان عدم تكرار البيانات.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 self-start md:self-auto bg-black/40 backdrop-blur-md px-4 py-3 rounded-2xl border border-emerald-500/20">
                        <ShieldCheck className="w-5 h-5 text-emerald-400" />
                        <div className="text-right">
                            <div className="text-xs font-bold text-slate-400">مسؤول وحدة الأرشفة</div>
                            <div className="text-sm font-black text-white">خنساء غازي كريم</div>
                        </div>
                    </div>
                </div>

                {/* Metrics Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mt-6 pt-6 border-t border-emerald-500/20">
                    <div className="bg-black/30 backdrop-blur-md p-4 rounded-2xl border border-emerald-500/20 flex flex-col justify-between">
                        <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                            <Archive className="w-3.5 h-3.5 text-emerald-400" /> إجمالي السجل الأرشيفي
                        </span>
                        <span className="text-2xl sm:text-3xl font-black text-white mt-1">
                            {stats.total}
                        </span>
                    </div>

                    <div className="bg-black/30 backdrop-blur-md p-4 rounded-2xl border border-purple-500/20 flex flex-col justify-between">
                        <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                            <PenTool className="w-3.5 h-3.5 text-purple-400" /> تهميشات المدير (مرحلة 2)
                        </span>
                        <span className="text-2xl sm:text-3xl font-black text-purple-300 mt-1">
                            {stats.stage2Count}
                        </span>
                    </div>

                    <div className="bg-black/30 backdrop-blur-md p-4 rounded-2xl border border-cyan-500/20 flex flex-col justify-between">
                        <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                            <Send className="w-3.5 h-3.5 text-cyan-400" /> الصادر النهائي (مرحلة 7)
                        </span>
                        <span className="text-2xl sm:text-3xl font-black text-cyan-300 mt-1">
                            {stats.stage7Count}
                        </span>
                    </div>

                    <div className="bg-black/30 backdrop-blur-md p-4 rounded-2xl border border-emerald-500/20 flex flex-col justify-between">
                        <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                            <CheckCircle className="w-3.5 h-3.5 text-emerald-400" /> صادر ومؤرشف نهائياً
                        </span>
                        <span className="text-2xl sm:text-3xl font-black text-emerald-300 mt-1">
                            {stats.fullyCompleted}
                        </span>
                    </div>
                </div>
            </div>

            {/* Filter Tabs & Search Controls */}
            <div className="bg-white/80 dark:bg-[#0a1c13]/80 backdrop-blur-xl p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl space-y-4">
                {/* Archive Tabs */}
                <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 dark:bg-slate-900/90 rounded-2xl border border-slate-200 dark:border-slate-700/60 overflow-x-auto">
                    <button
                        onClick={() => setActiveArchiveCategory('all')}
                        className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all whitespace-nowrap cursor-pointer ${
                            activeArchiveCategory === 'all'
                                ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/30'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        <Layers className="w-4 h-4" />
                        <span>السجل الأرشيفي العام ({stats.total})</span>
                    </button>

                    <button
                        onClick={() => setActiveArchiveCategory('stage2_margin')}
                        className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all whitespace-nowrap cursor-pointer ${
                            activeArchiveCategory === 'stage2_margin'
                                ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/30'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        <PenTool className="w-4 h-4" />
                        <span>أرشيف تهميشات الإدارة العليا — المرحلة 2 ({stats.stage2Count})</span>
                    </button>

                    <button
                        onClick={() => setActiveArchiveCategory('stage7_outgoing')}
                        className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all whitespace-nowrap cursor-pointer ${
                            activeArchiveCategory === 'stage7_outgoing'
                                ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-600/30'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        <Send className="w-4 h-4" />
                        <span>أرشيف الصادر النهائي والتصدير — المرحلة 7 ({stats.stage7Count})</span>
                    </button>

                    <button
                        onClick={() => setActiveArchiveCategory('completed_incoming')}
                        className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all whitespace-nowrap cursor-pointer ${
                            activeArchiveCategory === 'completed_incoming'
                                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        <Mail className="w-4 h-4" />
                        <span>أرشيف الوارد العام المنجز</span>
                    </button>
                </div>

                {/* Search Bar + Collapsible Advanced Filters */}
                <div className="space-y-2.5">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <div className="flex-1 relative">
                            <Search className="w-5 h-5 absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="بحث سريع برقم الصادر، رقم الوارد، الموضوع، أو الجهة..."
                                className="w-full h-11 pr-12 pl-10 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-sm font-bold text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 shadow-sm"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setShowAdvancedFilters((v) => !v)}
                                className={`flex-1 sm:flex-initial h-11 px-4 rounded-2xl border text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0 ${
                                    showAdvancedFilters || selectedDeptFilter !== 'all' || selectedYear !== currentYearStr || dateFrom || dateTo
                                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                        : 'bg-white dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700/80 hover:border-emerald-500'
                                }`}
                            >
                                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                                <span>بحث متقدم / فلاتر</span>
                                <ChevronDown className={`w-4 h-4 transition-transform ${showAdvancedFilters ? 'rotate-180' : ''}`} />
                            </button>

                            {(searchQuery || selectedDeptFilter !== 'all' || selectedYear !== currentYearStr || dateFrom || dateTo) && (
                                <button
                                    type="button"
                                    onClick={() => { setSearchQuery(''); setSelectedDeptFilter('all'); setSelectedYear(currentYearStr); setDateFrom(''); setDateTo(''); }}
                                    className="h-11 px-3 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 text-xs font-black shrink-0"
                                >
                                    مسح
                                </button>
                            )}
                        </div>
                    </div>

                    {showAdvancedFilters && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 animate-in fade-in slide-in-from-top-1 duration-150">
                            <select
                                value={selectedYear}
                                onChange={(e) => setSelectedYear(e.target.value)}
                                className="w-full h-11 px-3 rounded-2xl bg-white dark:bg-slate-900/80 border border-emerald-400/50 dark:border-emerald-700/70 text-xs font-black text-emerald-700 dark:text-emerald-300 focus:outline-none focus:border-emerald-500 shadow-sm cursor-pointer"
                            >
                                {[currentYearStr, String(Number(currentYearStr) - 1), String(Number(currentYearStr) - 2)].map((yr) => (
                                    <option key={yr} value={yr}>سنة {yr}</option>
                                ))}
                                <option value="all">كل السنوات</option>
                            </select>

                            <select
                                value={selectedDeptFilter}
                                onChange={(e) => setSelectedDeptFilter(e.target.value)}
                                className="w-full h-11 px-3 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 shadow-sm cursor-pointer"
                            >
                                <option value="all">كل الشعب والجهات ({departments.length})</option>
                                {departments.map((dept, idx) => (
                                    <option key={idx} value={dept}>{dept}</option>
                                ))}
                            </select>

                            <input
                                type="date"
                                value={dateFrom}
                                onChange={(e) => setDateFrom(e.target.value)}
                                title="من تاريخ"
                                className="w-full h-11 px-3 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 shadow-sm"
                            />

                            <input
                                type="date"
                                value={dateTo}
                                onChange={(e) => setDateTo(e.target.value)}
                                title="إلى تاريخ"
                                className="w-full h-11 px-3 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700/80 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 shadow-sm"
                            />
                        </div>
                    )}
                </div>
            </div>

            {/* Content Table / Cards */}
            {loading ? (
                <div className="p-12 text-center bg-white dark:bg-[#0a1c13]/40 rounded-3xl border border-slate-200 dark:border-slate-800">
                    <RefreshCw className="w-8 h-8 animate-spin mx-auto text-emerald-500 mb-3" />
                    <p className="text-sm font-bold text-slate-400">جاري تحميل السجلات الأرشيفية المركزية...</p>
                </div>
            ) : filteredList.length === 0 ? (
                <div className="p-12 text-center bg-white dark:bg-[#0a1c13]/40 rounded-3xl border border-slate-200 dark:border-slate-800">
                    <Archive className="w-12 h-12 mx-auto text-slate-500 mb-3 opacity-40" />
                    <h3 className="text-lg font-black text-slate-700 dark:text-slate-300">لا توجد معاملات مطابقة في الأرشيف</h3>
                    <p className="text-xs font-bold text-slate-500 mt-1">تأكد من شروط البحث أو الفلاتر المحددة أعلاه.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-4">
                    {filteredList.map((item) => {
                        const hasStage2 = item.hasArchiveCopy === true || !!item.directorMargin;
                        const hasStage7 = item.hasOutgoingArchiveCopy === true || item.isIssued === true;
                        const displaySubj = item.subject || item.outgoingProcedure?.subject || 'بدون موضوع';
                        const displayParty = item.party || item.outgoingProcedure?.party || 'جهة غير محددة';
                        const displayOutNum = item.number && item.number !== 'قيد التوقيع والإصدار' && item.number !== 'بلا' 
                            ? item.number 
                            : item.officialDocData?.outgoingNumber || item.outgoingProcedure?.number || '—';

                        return (
                            <div
                                key={item.id}
                                className="bg-white/90 dark:bg-[#0a1c13]/80 backdrop-blur-xl p-5 sm:p-6 rounded-3xl border border-slate-200 dark:border-slate-800/80 hover:border-emerald-500/50 transition-all shadow-md hover:shadow-xl group"
                            >
                                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                    {/* Left / Info */}
                                    <div className="space-y-3 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className={`px-3 py-1 rounded-xl text-xs font-black flex items-center gap-1.5 ${
                                                item.type === 'صادر' || hasStage7
                                                    ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30'
                                                    : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30'
                                            }`}>
                                                {item.type === 'صادر' || hasStage7 ? <Send className="w-3.5 h-3.5" /> : <Mail className="w-3.5 h-3.5" />}
                                                {item.type === 'صادر' ? 'كتاب صادر' : 'معاملة بريد وارد'}
                                            </span>

                                            {hasStage2 && (
                                                <span className="px-3 py-1 rounded-xl text-xs font-black bg-purple-500/15 text-purple-600 dark:text-purple-300 border border-purple-500/30 flex items-center gap-1">
                                                    <PenTool className="w-3.5 h-3.5" /> نسخة تهميش المدير (مرحلة 2)
                                                </span>
                                            )}

                                            {hasStage7 && (
                                                <span className="px-3 py-1 rounded-xl text-xs font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                                                    <CheckCircle className="w-3.5 h-3.5" /> نسخة صادر نهائي (مرحلة 7)
                                                </span>
                                            )}

                                            <span className="text-xs font-bold text-slate-400 mr-auto font-mono" dir="ltr">
                                                {item.date || item.issuedAt?.split('T')[0] || item.timestamp?.toDate?.()?.toLocaleDateString('en-CA') || '—'}
                                            </span>
                                        </div>

                                        <div>
                                            <h3 className="text-lg font-black text-slate-800 dark:text-white group-hover:text-emerald-400 transition-colors">
                                                {displaySubj}
                                            </h3>
                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-slate-500 dark:text-slate-400 mt-1">
                                                <span>الجهة: <strong className="text-slate-700 dark:text-slate-200">{displayParty}</strong></span>
                                                {displayOutNum !== '—' && (
                                                    <span>رقم الصادر الرسمي: <strong className="text-cyan-500 dark:text-cyan-400 font-mono">{displayOutNum}</strong></span>
                                                )}
                                                {item.sourceDepartment && (
                                                    <span>الشعبة المنفذة: <strong className="text-indigo-400">{item.sourceDepartment}</strong></span>
                                                )}
                                            </div>
                                        </div>

                                        {/* Stage 2 Director Margin Banner */}
                                        {item.directorMargin && (
                                            <div className="bg-purple-500/10 border border-purple-500/25 p-3 rounded-2xl flex items-start gap-3">
                                                <PenTool className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
                                                <div className="text-xs">
                                                    <span className="font-black text-purple-400">هامش مدير القسم ({item.directorMargin.marginedBy || 'المدير'}): </span>
                                                    <span className="text-slate-700 dark:text-slate-200 font-bold">&quot;{item.directorMargin.marginText}&quot;</span>
                                                    <span className="text-[10px] text-slate-400 mr-2 font-mono" dir="ltr">
                                                        ({item.directorMargin.timestamp ? new Date(item.directorMargin.timestamp).toLocaleDateString('ar-IQ') : ''})
                                                    </span>
                                                </div>
                                            </div>
                                        )}

                                        {/* Stage 7 Issuance Banner */}
                                        {item.outgoingUnitStamp && (
                                            <div className="bg-emerald-500/10 border border-emerald-500/25 p-3 rounded-2xl flex items-start gap-3">
                                                <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                                                <div className="text-xs">
                                                    <span className="font-black text-emerald-400">ختم وحدة الصادر: </span>
                                                    <span className="text-slate-700 dark:text-slate-200 font-bold">
                                                        رقم ({item.outgoingUnitStamp.number}) بتاريخ ({item.outgoingUnitStamp.date}) — صادرة بواسطة ({item.outgoingUnitStamp.issuedBy})
                                                    </span>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Action Buttons */}
                                    <div className="flex items-center gap-2 self-end lg:self-center">
                                        {item.attachment && (
                                            <button
                                                onClick={() => setZoomAttachmentUrl(item.attachment)}
                                                className="p-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-2xl text-xs font-bold transition-all flex items-center gap-1.5"
                                                title="عرض سكنر المستند الأصلي"
                                            >
                                                <Eye className="w-4 h-4 text-indigo-400" />
                                                <span className="hidden sm:inline">السكنر</span>
                                            </button>
                                        )}

                                        {item.officialDocData && (
                                            <button
                                                onClick={() => handleDownloadWord(item.officialDocData, displaySubj)}
                                                className="p-3 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/30 rounded-2xl text-xs font-black transition-all flex items-center gap-1.5"
                                                title="تنزيل ملف Word الرسمي"
                                            >
                                                <FileText className="w-4 h-4" />
                                                <span className="hidden sm:inline">Word</span>
                                            </button>
                                        )}

                                        <button
                                            onClick={() => setViewItem(item)}
                                            className="px-5 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-2xl text-xs sm:text-sm font-black transition-all shadow-lg shadow-emerald-600/30 flex items-center gap-2 cursor-pointer"
                                        >
                                            <FolderArchive className="w-4 h-4" />
                                            <span>معاينة الأضبارة</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}

                    {rawLoadedCount >= fetchLimit && (
                        <div className="flex justify-center pt-2">
                            <button
                                type="button"
                                onClick={() => setFetchLimit((prev) => prev + 100)}
                                className="px-6 py-2.5 rounded-2xl bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-emerald-500/40 text-xs sm:text-sm font-black shadow-sm transition-all flex items-center gap-2"
                            >
                                <RefreshCw className="w-4 h-4 text-emerald-500" />
                                <span>تحميل المزيد (+100 سجل أقدم)</span>
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* Document Details Modal */}
            {viewItem && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="bg-white dark:bg-[#0c1f16] w-full max-w-4xl max-h-[92vh] rounded-3xl border border-slate-200 dark:border-emerald-500/40 shadow-2xl flex flex-col overflow-hidden">
                        {/* Modal Header */}
                        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-emerald-950/40 to-slate-900/60">
                            <div className="flex items-center gap-3">
                                <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                                    <FolderArchive className="w-6 h-6" />
                                </div>
                                <div>
                                    <h3 className="text-xl font-black text-slate-800 dark:text-white">
                                        أضبارة الأرشفة المركزية
                                    </h3>
                                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                                        سجل موحد رقم ({viewItem.id}) • شركة توزيع المنتجات النفطية
                                    </p>
                                </div>
                            </div>

                            <button
                                onClick={() => setViewItem(null)}
                                className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-6 overflow-y-auto space-y-6 text-slate-800 dark:text-slate-200">
                            {/* Summary Box */}
                            <div className="bg-slate-100 dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <div className="text-xs font-bold text-slate-400">موضوع المعاملة</div>
                                        <div className="text-base font-black text-slate-800 dark:text-white mt-0.5">
                                            {viewItem.subject || viewItem.outgoingProcedure?.subject || '—'}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-xs font-bold text-slate-400">الجهة المرسل إليها / الوارد منها</div>
                                        <div className="text-base font-black text-slate-800 dark:text-white mt-0.5">
                                            {viewItem.party || viewItem.outgoingProcedure?.party || '—'}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-xs font-bold text-slate-400">رقم الصادر الرسمي</div>
                                        <div className="text-base font-black text-cyan-400 font-mono mt-0.5">
                                            {viewItem.number && viewItem.number !== 'قيد التوقيع والإصدار' && viewItem.number !== 'بلا' ? viewItem.number : viewItem.officialDocData?.outgoingNumber || '—'}
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-xs font-bold text-slate-400">تاريخ الصادر الرسمي</div>
                                        <div className="text-base font-black text-slate-300 font-mono mt-0.5">
                                            {viewItem.date || viewItem.officialDocData?.outgoingDate || viewItem.issuedAt?.split('T')[0] || '—'}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Lifecycle Timeline */}
                            <div className="space-y-3">
                                <h4 className="text-sm font-black text-slate-400 flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-emerald-400" />
                                    المسار الحكومي والتوثيق الأرشيفي (دورة الـ 7 مراحل)
                                </h4>

                                <div className="space-y-3 relative before:absolute before:inset-0 before:right-4 before:w-0.5 before:bg-slate-800 pr-2">
                                    {/* Stage 1 */}
                                    <div className="relative pr-8">
                                        <div className="absolute right-2.5 top-1.5 w-3 h-3 rounded-full bg-indigo-500 ring-4 ring-slate-900" />
                                        <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-800">
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-black text-indigo-400">المرحلة 1: وحدة الوارد (شعبة الإدارة)</span>
                                                <span className="text-[10px] text-slate-400 font-mono" dir="ltr">{viewItem.date || '—'}</span>
                                            </div>
                                            <p className="text-xs font-bold text-slate-300 mt-1">
                                                تسجيل الكتاب الوارد رقم ({viewItem.number || 'بلا'}) من ({viewItem.party || '—'}).
                                            </p>
                                        </div>
                                    </div>

                                    {/* Stage 2 */}
                                    {viewItem.directorMargin && (
                                        <div className="relative pr-8">
                                            <div className="absolute right-2.5 top-1.5 w-3 h-3 rounded-full bg-purple-500 ring-4 ring-slate-900" />
                                            <div className="bg-purple-950/20 p-4 rounded-xl border border-purple-500/30">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-black text-purple-400">المرحلة 2: تهميش مدير القسم (نسخة محفوظة لوحدة الأرشفة)</span>
                                                    <span className="text-[10px] text-slate-400 font-mono" dir="ltr">
                                                        {viewItem.directorMargin.timestamp ? new Date(viewItem.directorMargin.timestamp).toLocaleDateString('ar-IQ') : '—'}
                                                    </span>
                                                </div>
                                                <p className="text-xs font-black text-white mt-1">
                                                    &quot;{viewItem.directorMargin.marginText}&quot;
                                                </p>
                                                <div className="text-[11px] font-bold text-purple-300 mt-1">
                                                    الموقّع: {viewItem.directorMargin.marginedBy} ({viewItem.directorMargin.marginedByTitle || 'مدير القسم'})
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Stage 4 / 5: Employee Draft and Branch Head */}
                                    {viewItem.branchHeadSignature && (
                                        <div className="relative pr-8">
                                            <div className="absolute right-2.5 top-1.5 w-3 h-3 rounded-full bg-blue-500 ring-4 ring-slate-900" />
                                            <div className="bg-blue-950/20 p-4 rounded-xl border border-blue-500/30">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-black text-blue-400">المرحلة 5: تدقيق ومصادقة وتوقيع مسؤول الشعبة</span>
                                                    <span className="text-[10px] text-slate-400 font-mono" dir="ltr">
                                                        {new Date(viewItem.branchHeadSignature.timestamp).toLocaleDateString('ar-IQ')}
                                                    </span>
                                                </div>
                                                <div className="text-xs font-bold text-slate-300 mt-1">
                                                    الموقّع: <strong>{viewItem.branchHeadSignature.name}</strong> • {viewItem.branchHeadSignature.role}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Stage 6: Director Outgoing Signature */}
                                    {viewItem.managerSignature && (
                                        <div className="relative pr-8">
                                            <div className="absolute right-2.5 top-1.5 w-3 h-3 rounded-full bg-amber-500 ring-4 ring-slate-900" />
                                            <div className="bg-amber-950/20 p-4 rounded-xl border border-amber-500/30">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-black text-amber-400">المرحلة 6: مصادقة وتوقيع مدير القسم على الصادر</span>
                                                    <span className="text-[10px] text-slate-400 font-mono" dir="ltr">
                                                        {new Date(viewItem.managerSignature.timestamp).toLocaleDateString('ar-IQ')}
                                                    </span>
                                                </div>
                                                <div className="text-xs font-bold text-slate-300 mt-1">
                                                    الموقّع: <strong>{viewItem.managerSignature.name}</strong> • {viewItem.managerSignature.title}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Stage 7: Central Outgoing Stamp */}
                                    {viewItem.outgoingUnitStamp && (
                                        <div className="relative pr-8">
                                            <div className="absolute right-2.5 top-1.5 w-3 h-3 rounded-full bg-emerald-500 ring-4 ring-slate-900" />
                                            <div className="bg-emerald-950/20 p-4 rounded-xl border border-emerald-500/30">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-xs font-black text-emerald-400">المرحلة 7: وحدة الصادر (نسخة مؤرشفة نهائية بوحدة الأرشفة)</span>
                                                    <span className="text-[10px] text-slate-400 font-mono" dir="ltr">
                                                        {viewItem.outgoingUnitStamp.date}
                                                    </span>
                                                </div>
                                                <div className="text-xs font-bold text-slate-300 mt-1">
                                                    تم منح رقم الصادر الرسمي ({viewItem.outgoingUnitStamp.number}) وتصديره عبر ({viewItem.dispatchMethod || 'بريد رسمي'}) بواسطة ({viewItem.outgoingUnitStamp.issuedBy}).
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Official Template Preview (if present) */}
                            {viewItem.officialDocData && (
                                <div className="bg-white text-slate-900 p-6 rounded-2xl shadow-xl border border-slate-300 space-y-4">
                                    <div className="flex items-center justify-between border-b border-slate-300 pb-4">
                                        <div>
                                            <div className="text-xs font-black text-slate-800">جمهورية العراق - وزارة النفط</div>
                                            <div className="text-xs font-black text-slate-800">شركة توزيع المنتجات النفطية</div>
                                            <div className="text-xs font-bold text-slate-600">قسم التنسيق والمتابعة المركزي</div>
                                        </div>
                                        <div className="text-left font-mono text-xs">
                                            <div><strong>العدد:</strong> {viewItem.officialDocData.outgoingNumber || viewItem.number || '—'}</div>
                                            <div><strong>التاريخ:</strong> {viewItem.officialDocData.outgoingDate || viewItem.date || '—'}</div>
                                        </div>
                                    </div>

                                    <div>
                                        <div className="text-sm font-black">إلى / {viewItem.officialDocData.targetParty}</div>
                                        <div className="text-sm font-black underline mt-2">م / {viewItem.officialDocData.subject}</div>
                                        <div className="text-xs font-medium leading-relaxed mt-3 whitespace-pre-wrap">
                                            {viewItem.officialDocData.bodyText}
                                        </div>
                                    </div>

                                    <div className="pt-6 border-t border-slate-200 flex justify-end">
                                        <div className="text-center">
                                            <div className="text-sm font-black">{viewItem.officialDocData.signerName}</div>
                                            <div className="text-xs font-bold text-slate-600">{viewItem.officialDocData.signerTitle}</div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Modal Footer */}
                        <div className="p-4 sm:p-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900/60">
                            <div className="text-xs font-bold text-slate-500">
                                تم حفظ النسخة في الأرشيف المركزي • معيار ISO IMS/04/F2
                            </div>

                            <div className="flex items-center gap-2">
                                {viewItem.attachment && (
                                    <button
                                        onClick={() => setZoomAttachmentUrl(viewItem.attachment)}
                                        className="px-4 py-2.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
                                    >
                                        <Eye className="w-4 h-4" /> عرض السكنر
                                    </button>
                                )}

                                {viewItem.officialDocData && (
                                    <button
                                        onClick={() => handleDownloadWord(viewItem.officialDocData, viewItem.subject)}
                                        className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
                                    >
                                        <FileText className="w-4 h-4" /> تنزيل Word
                                    </button>
                                )}

                                <button
                                    onClick={handlePrintItem}
                                    className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
                                >
                                    <Printer className="w-4 h-4" /> طباعة
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Document Zoom Viewer for Scanner Attachments */}
            {zoomAttachmentUrl && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="bg-white dark:bg-[#0c1f16] w-full max-w-4xl max-h-[92vh] rounded-3xl border border-slate-700 shadow-2xl flex flex-col overflow-hidden p-5">
                        <div className="flex justify-between items-center pb-3 border-b border-slate-800 mb-3">
                            <h3 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                                <Eye className="w-4 h-4 text-emerald-400" />
                                معاينة المستند الأرشيفي الأصلي بالسكنر
                            </h3>
                            <button
                                onClick={() => setZoomAttachmentUrl(null)}
                                className="w-8 h-8 rounded-xl bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-auto rounded-2xl bg-slate-900/60 p-2">
                            <DocumentZoomViewer
                                src={zoomAttachmentUrl}
                                alt="المستند الأرشيفي الأصلي"
                                filename="archive_scan_document"
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
