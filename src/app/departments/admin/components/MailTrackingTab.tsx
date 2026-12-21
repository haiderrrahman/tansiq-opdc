"use client";

import React, { useState, useMemo } from 'react';
import { 
    Mail, CheckCircle2, Clock, Search, Filter, Calendar, 
    ChevronDown, ChevronUp, FileText, Send, Building, User, 
    ArrowUpRight, AlertCircle, ShieldCheck, Sparkles, Eye, Download,
    CheckCircle, BookOpen, Layers, X
} from 'lucide-react';
import DocumentZoomViewer from '@/components/DocumentZoomViewer';
import MailLifecycleStepper, { resolveMailLifecycle } from '@/components/mail/shared/MailLifecycleStepper';

const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);

interface MailTrackingTabProps {
    mail: any[];
}

const getEntityLabel = (name?: string) => {
    if (!name) return 'الجهة المعنية';
    if (name.includes('وحدة')) return 'الوحدة';
    if (name.includes('مكتب')) return 'المكتب';
    if (name.includes('قسم') && !name.includes('شعبة')) return 'القسم';
    return 'الشعبة';
};

export default function MailTrackingTab({ mail }: MailTrackingTabProps) {
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'in_progress' | 'awaiting_margin'>('all');
    const [deptFilter, setDeptFilter] = useState('الكل');
    const [bookTypeFilter, setBookTypeFilter] = useState('الكل');
    const [expandedBookId, setExpandedBookId] = useState<string | null>(null);
    const [viewAttachmentUrl, setViewAttachmentUrl] = useState<string | null>(null);

    // استخراج قائمة الشعب المشار إليها في جميع المراسلات
    const allDepartments = useMemo(() => {
        const depts = new Set<string>();
        mail.forEach(m => {
            safeArray(m.forwardedTo).forEach((f: any) => {
                const d = typeof f === 'string' ? f : f.department;
                if (d) depts.add(d);
            });
            if (m.targetEmployeeDepartment) depts.add(m.targetEmployeeDepartment);
        });
        return Array.from(depts);
    }, [mail]);

    // معالجة كل كتاب رسمي ككيان أساسي فريد (Master Book Record)
    const booksAnalysis = useMemo(() => {
        return mail.map(m => {
            const forwards = safeArray(m.forwardedTo).map((f: any) => {
                const isObj = typeof f !== 'string';
                return {
                    targetDept: isObj ? f.department : f,
                    status: isObj && f.status ? f.status : 'قيد الإنجاز',
                    completionNote: isObj ? f.completionNote : null,
                    replyNumber: isObj ? f.replyNumber : null,
                    completionDate: isObj ? f.completionDate : null,
                    directive: isObj ? f.directive : null,
                    readAt: isObj ? (f.readAt || f.readByDivisionAt) : null,
                    readBy: isObj ? (f.readBy || f.readByDivisionBy) : null,
                    reroutedFrom: isObj ? f.reroutedFrom : null,
                    signature: isObj ? f.signature : null,
                    assignments: isObj ? safeArray(f.assignments) : [],
                    forEmployee: isObj ? f.forEmployee : null
                };
            });

            // هل الكتاب بانتظار تهميش الإدارة العليا
            const isAwaitingMargin = m.status === 'بانتظار تهميش الإدارة العليا' || 
                                     m.stage === 'awaiting_director_margin' || 
                                     (m.type === 'وارد' && !m.directorMargin && forwards.length === 0);

            // حساب مسارات الإحالة للشعب الحقيقية (باستثناء أرشفة الإدارة والحاسبة التلقائية إذا أردنا تمييزها)
            const totalBranches = forwards.length;
            const completedBranches = forwards.filter(f =>
                f.status === 'منجز' ||
                f.status === 'مؤرشف بتهميش المدير' ||
                Boolean(f.directive && String(f.directive).includes('للأرشفة'))
            ).length;

            // هل أنجز الكتاب بالكامل
            const isFullyCompleted = totalBranches > 0 ? (completedBranches === totalBranches) : (m.status === 'منجز');

            // نسبة الإنجاز المئوية للكتاب
            const progressPercent = totalBranches > 0 ? Math.round((completedBranches / totalBranches) * 100) : (isFullyCompleted ? 100 : 0);

            return {
                raw: m,
                id: m.id,
                number: m.number || 'بلا رقم',
                date: m.date || 'بدون تاريخ',
                inboundRegistryNumber: m.inboundRegistryNumber || m.referenceNumber || null,
                party: m.party || 'جهة خارجية',
                subject: m.subject || 'بدون موضوع',
                type: m.type || 'وارد',
                bookType: m.bookType || 'عادي',
                category: m.category || 'إداري',
                deliveryMethod: m.deliveryMethod || 'معتمد',
                notes: m.notes || '',
                attachment: m.attachment || null,
                directorMargin: m.directorMargin || null,
                managerSignature: m.managerSignature || null,
                targetEmployeeName: m.targetEmployeeName || null,
                targetEmployeeDepartment: m.targetEmployeeDepartment || null,
                employeeStatus: m.employeeStatus || null,
                employeeActions: safeArray(m.employeeActions),
                readReceipts: safeArray(m.readReceipts),
                forwards,
                totalBranches,
                completedBranches,
                isFullyCompleted,
                isAwaitingMargin,
                progressPercent
            };
        });
    }, [mail]);

    // الإحصائيات المركزية الدقيقة (على مستوى الكتب الفريدة والمسارات)
    const uniqueBooksTotal = booksAnalysis.length;
    const fullyCompletedBooksCount = booksAnalysis.filter(b => b.isFullyCompleted).length;
    const pendingBooksCount = booksAnalysis.filter(b => !b.isFullyCompleted && !b.isAwaitingMargin).length;
    const awaitingMarginCount = booksAnalysis.filter(b => b.isAwaitingMargin).length;
    const totalForwardHops = booksAnalysis.reduce((acc, b) => acc + b.totalBranches, 0);

    // تطبيق الفلاتر والبحث الذكي
    const filteredBooks = useMemo(() => {
        return booksAnalysis.filter(b => {
            // البحث
            const q = searchQuery.trim().toLowerCase();
            const matchesSearch = !q || 
                b.number.toLowerCase().includes(q) || 
                b.subject.toLowerCase().includes(q) || 
                b.party.toLowerCase().includes(q) ||
                (b.inboundRegistryNumber && b.inboundRegistryNumber.toLowerCase().includes(q)) ||
                (b.targetEmployeeName && b.targetEmployeeName.toLowerCase().includes(q));

            // فلتر الحالة
            let matchesStatus = true;
            if (statusFilter === 'completed') matchesStatus = b.isFullyCompleted;
            else if (statusFilter === 'in_progress') matchesStatus = !b.isFullyCompleted && !b.isAwaitingMargin;
            else if (statusFilter === 'awaiting_margin') matchesStatus = b.isAwaitingMargin;

            // فلتر الشعبة
            const matchesDept = deptFilter === 'الكل' || 
                b.forwards.some(f => f.targetDept === deptFilter) ||
                b.targetEmployeeDepartment === deptFilter;

            // فلتر نوع الكتاب
            const matchesBookType = bookTypeFilter === 'الكل' || b.bookType === bookTypeFilter;

            return matchesSearch && matchesStatus && matchesDept && matchesBookType;
        });
    }, [booksAnalysis, searchQuery, statusFilter, deptFilter, bookTypeFilter]);

    return (
        <div className="space-y-6 font-sans" dir="rtl">
            {/* بطاقات الإحصائيات الدقيقة والحقيقية */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. إجمالي الكتب الرسمية */}
                <div className="bg-white/80 dark:bg-slate-800/80 p-5 rounded-3xl shadow-lg border border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
                    <div>
                        <p className="text-xs font-black text-slate-500 dark:text-slate-400 mb-1">إجمالي الكتب المسجلة</p>
                        <div className="flex items-baseline gap-2">
                            <span className="text-3xl font-black text-slate-900 dark:text-white font-mono">{uniqueBooksTotal}</span>
                            <span className="text-xs font-bold text-slate-400">كتاب رسمي</span>
                        </div>
                        <p className="text-[10px] font-bold text-indigo-500 mt-1 flex items-center gap-1">
                            <Layers className="w-3 h-3" /> يتضمن {totalForwardHops} إحالة للشعب
                        </p>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 flex items-center justify-center text-indigo-500">
                        <BookOpen className="w-6 h-6" />
                    </div>
                </div>

                {/* 2. الكتب المنجزة كلياً */}
                <div className="bg-emerald-50/80 dark:bg-emerald-950/20 p-5 rounded-3xl shadow-lg border border-emerald-200 dark:border-emerald-800/40 flex items-center justify-between">
                    <div>
                        <p className="text-xs font-black text-emerald-600 dark:text-emerald-400 mb-1">الكتب المنجزة كلياً</p>
                        <div className="flex items-baseline gap-2">
                            <span className="text-3xl font-black text-emerald-700 dark:text-emerald-300 font-mono">{fullyCompletedBooksCount}</span>
                            <span className="text-xs font-bold text-emerald-600/70">كتاب منجز</span>
                        </div>
                        <p className="text-[10px] font-bold text-emerald-600 mt-1">
                            {uniqueBooksTotal > 0 ? `${Math.round((fullyCompletedBooksCount / uniqueBooksTotal) * 100)}% نسبة الإنجاز الكلية` : '100%'}
                        </p>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 flex items-center justify-center text-emerald-500">
                        <CheckCircle2 className="w-6 h-6" />
                    </div>
                </div>

                {/* 3. قيد الإنجاز والمتابعة */}
                <div className="bg-amber-50/80 dark:bg-amber-950/20 p-5 rounded-3xl shadow-lg border border-amber-200 dark:border-amber-800/40 flex items-center justify-between">
                    <div>
                        <p className="text-xs font-black text-amber-600 dark:text-amber-400 mb-1">قيد المتابعة والإنجاز</p>
                        <div className="flex items-baseline gap-2">
                            <span className="text-3xl font-black text-amber-700 dark:text-amber-300 font-mono">{pendingBooksCount}</span>
                            <span className="text-xs font-bold text-amber-600/70">كتاب جارٍ</span>
                        </div>
                        <p className="text-[10px] font-bold text-amber-600 mt-1">
                            محال للشعب والكوادر
                        </p>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/15 flex items-center justify-center text-amber-500">
                        <Clock className="w-6 h-6" />
                    </div>
                </div>

                {/* 4. بانتظار تهميش الإدارة العليا */}
                <div className="bg-rose-50/80 dark:bg-rose-950/20 p-5 rounded-3xl shadow-lg border border-rose-200 dark:border-rose-800/40 flex items-center justify-between">
                    <div>
                        <p className="text-xs font-black text-rose-600 dark:text-rose-400 mb-1">بانتظار تهميش المدير</p>
                        <div className="flex items-baseline gap-2">
                            <span className="text-3xl font-black text-rose-700 dark:text-rose-300 font-mono">{awaitingMarginCount}</span>
                            <span className="text-xs font-bold text-rose-600/70">كتاب وارد</span>
                        </div>
                        <p className="text-[10px] font-bold text-rose-600 mt-1">
                            خاص بالإدارة العليا حصراً
                        </p>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-rose-500/15 flex items-center justify-center text-rose-500">
                        <Sparkles className="w-6 h-6" />
                    </div>
                </div>
            </div>

            {/* أدوات البحث والتصفية المتقدمة */}
            <div className="bg-white/80 dark:bg-slate-800/80 p-4 rounded-3xl shadow-md border border-slate-200 dark:border-slate-700/60 flex flex-wrap gap-3 items-center">
                <div className="flex-1 min-w-[240px] relative">
                    <Search className="w-5 h-5 absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input 
                        type="text" 
                        placeholder="ابحث برقم الكتاب، الموضوع، جهة الورود، أو اسم الموظف..." 
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-4 pr-12 py-3 rounded-2xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/50 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                </div>

                {/* فلتر الشعبة */}
                <div className="relative">
                    <Filter className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <select 
                        value={deptFilter}
                        onChange={(e) => setDeptFilter(e.target.value)}
                        className="w-44 pl-3 pr-9 py-3 rounded-2xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/50 text-xs font-black text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 appearance-none"
                    >
                        <option value="الكل">جميع الشعب والجهات</option>
                        {allDepartments.map(dept => (
                            <option key={dept} value={dept}>{dept}</option>
                        ))}
                    </select>
                </div>

                {/* فلتر حالة الإنجاز */}
                <div className="relative">
                    <select 
                        value={statusFilter}
                        onChange={(e: any) => setStatusFilter(e.target.value)}
                        className="w-40 px-4 py-3 rounded-2xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/50 text-xs font-black text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 appearance-none"
                    >
                        <option value="all">جميع الحالات</option>
                        <option value="completed">منجز بالكامل (100%)</option>
                        <option value="in_progress">قيد المتابعة والإنجاز</option>
                        <option value="awaiting_margin">بانتظار تهميش المدير</option>
                    </select>
                </div>

                {/* فلتر نوع وأسبقية الكتاب */}
                <div className="relative">
                    <select 
                        value={bookTypeFilter}
                        onChange={(e) => setBookTypeFilter(e.target.value)}
                        className="w-32 px-3 py-3 rounded-2xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/50 text-xs font-black text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 appearance-none"
                    >
                        <option value="الكل">كل الأسبقيات</option>
                        <option value="عادي">عادي</option>
                        <option value="عاجل">عاجل</option>
                        <option value="فوري">فوري</option>
                        <option value="سري">سري</option>
                        <option value="سري وشخصي">سري وشخصي</option>
                    </select>
                </div>
            </div>

            {/* جدول المتابعة المركزي الذكي (Master-Detail Books Architecture) */}
            <div className="bg-white/80 dark:bg-slate-800/80 rounded-[2.5rem] shadow-xl border border-slate-200 dark:border-slate-700/60 overflow-hidden">
                <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
                    <div>
                        <h4 className="text-base font-black text-slate-800 dark:text-white flex items-center gap-2">
                            <Clock className="w-5 h-5 text-indigo-500" />
                            <span>سجل المتابعة والرقابة اللحظية على الكتب الرسمية</span>
                            <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 font-mono font-bold">
                                {filteredBooks.length} كتاب
                            </span>
                        </h4>
                        <p className="text-xs font-bold text-slate-400 mt-1">
                            عرض موحد لكل كتاب رسمي يوضح مسارات توجيهه للشعب، حالة قراءته، وإجراءات الإنجاز المتخذة.
                        </p>
                    </div>
                </div>

                <div className="overflow-x-auto custom-scrollbar">
                    <table className="w-full text-right text-sm">
                        <thead className="bg-slate-50/80 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 text-xs">
                            <tr>
                                <th className="p-4 font-black">رقم وتاريخ الكتاب</th>
                                <th className="p-4 font-black">الجهة والموضوع</th>
                                <th className="p-4 font-black">تهميش الإدارة العليا</th>
                                <th className="p-4 font-black">الشعب المحال إليها</th>
                                <th className="p-4 font-black">نسبة الإنجاز</th>
                                <th className="p-4 font-black text-center">المسار التفصيلي</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/80 dark:divide-slate-700/60 font-bold text-slate-700 dark:text-slate-200">
                            {filteredBooks.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="p-12 text-center text-slate-400">
                                        <div className="flex flex-col items-center gap-2">
                                            <Mail className="w-8 h-8 opacity-40" />
                                            <p className="font-bold text-sm">لا توجد كتب رسمية مطابقة لشروط البحث والتصفية.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : filteredBooks.map((b) => {
                                const isExpanded = expandedBookId === b.id;

                                return (
                                    <React.Fragment key={b.id}>
                                        <tr className={`hover:bg-slate-50/60 dark:hover:bg-slate-700/30 transition-colors ${isExpanded ? 'bg-indigo-50/40 dark:bg-indigo-950/20' : ''}`}>
                                            {/* 1. رقم وتاريخ الكتاب */}
                                            <td className="p-4 whitespace-nowrap">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-mono text-base font-black text-indigo-600 dark:text-indigo-400">{b.number}</span>
                                                    {b.bookType && b.bookType !== 'عادي' && (
                                                        <span className="px-2 py-0.5 rounded text-[10px] font-black bg-rose-500/10 text-rose-500 border border-rose-500/20">
                                                            {b.bookType}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                                                    <Calendar className="w-3.5 h-3.5" />
                                                    <span>{b.date}</span>
                                                </div>
                                                {b.inboundRegistryNumber && (
                                                    <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                                                        وارد مركزي: #{b.inboundRegistryNumber}
                                                    </div>
                                                )}
                                            </td>

                                            {/* 2. الجهة والموضوع والمرفق */}
                                            <td className="p-4 max-w-[260px]">
                                                <div className="text-xs font-black text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1.5">
                                                    <Building className="w-3.5 h-3.5 text-slate-400" />
                                                    <span className="truncate">{b.party}</span>
                                                </div>
                                                <p className="text-sm font-black text-slate-900 dark:text-white line-clamp-2 leading-relaxed" title={b.subject}>
                                                    {b.subject}
                                                </p>
                                                <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-[10px] font-black">
                                                    <span>يقف عند:</span>
                                                    <span className="truncate max-w-[180px]">{resolveMailLifecycle(b.raw).currentHolder}</span>
                                                </div>
                                                {b.attachment && (
                                                    <button 
                                                        onClick={() => setViewAttachmentUrl(b.attachment)}
                                                        className="mt-2 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                                                    >
                                                        <Eye className="w-3.5 h-3.5" />
                                                        <span>معاينة المرفق بالزوم</span>
                                                    </button>
                                                )}
                                            </td>

                                            {/* 3. تهميش الإدارة العليا */}
                                            <td className="p-4 max-w-[220px]">
                                                {b.directorMargin ? (
                                                    <div className="bg-indigo-50/60 dark:bg-indigo-950/30 p-2.5 rounded-xl border border-indigo-200/60 dark:border-indigo-800/40 text-xs">
                                                        <p className="font-bold text-slate-800 dark:text-slate-200 line-clamp-2">
                                                            {b.directorMargin.marginText || 'تم التهميش والمصادقة'}
                                                        </p>
                                                        <div className="mt-1 text-[10px] text-indigo-600 dark:text-indigo-400 font-black flex items-center justify-between">
                                                            <span>{b.directorMargin.marginedBy || 'مدير القسم'}</span>
                                                            <span className="font-mono text-slate-400">
                                                                {b.directorMargin.timestamp ? new Date(b.directorMargin.timestamp).toLocaleDateString('ar-IQ') : ''}
                                                            </span>
                                                        </div>
                                                    </div>
                                                ) : b.isAwaitingMargin ? (
                                                    <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-rose-500/10 text-rose-500 border border-rose-500/20 inline-flex items-center gap-1 animate-pulse">
                                                        <Clock className="w-3 h-3" /> بانتظار تهميش القسم
                                                    </span>
                                                ) : (
                                                    <span className="text-xs text-slate-400">تمت الإحالة المباشرة</span>
                                                )}
                                            </td>

                                            {/* 4. الشعب المحال إليها الكتاب */}
                                            <td className="p-4">
                                                {b.forwards.length === 0 ? (
                                                    b.targetEmployeeName ? (
                                                        <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20 inline-flex items-center gap-1">
                                                            <User className="w-3 h-3" /> محال للموظف: {b.targetEmployeeName}
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs text-slate-400 font-bold">لم يُحل لشعبة بعد</span>
                                                    )
                                                ) : (
                                                    <div className="flex flex-wrap gap-1.5 max-w-[240px]">
                                                        {b.forwards.map((f, fIdx) => (
                                                            <span 
                                                                key={fIdx}
                                                                className={`px-2 py-1 rounded-lg text-[11px] font-black border flex items-center gap-1 ${
                                                                    f.status === 'منجز' 
                                                                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20' 
                                                                        : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                                                                }`}
                                                            >
                                                                {f.status === 'منجز' ? <CheckCircle className="w-2.5 h-2.5" /> : <Clock className="w-2.5 h-2.5" />}
                                                                <span>{f.targetDept}</span>
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </td>

                                            {/* 5. نسبة الإنجاز */}
                                            <td className="p-4 whitespace-nowrap">
                                                <div className="w-28">
                                                    <div className="flex justify-between items-center text-xs font-black mb-1">
                                                        <span className={b.isFullyCompleted ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                                                            {b.isFullyCompleted ? 'منجز 100%' : `${b.progressPercent}%`}
                                                        </span>
                                                        <span className="text-[10px] text-slate-400">
                                                            {b.totalBranches > 0 ? `${b.completedBranches}/${b.totalBranches}` : (b.isFullyCompleted ? 'منجز' : 'قيد الإجراء')}
                                                        </span>
                                                    </div>
                                                    <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                                                        <div 
                                                            className={`h-full transition-all duration-500 ${b.isFullyCompleted ? 'bg-emerald-500' : 'bg-gradient-to-r from-amber-500 to-indigo-500'}`}
                                                            style={{ width: `${b.isFullyCompleted ? 100 : b.progressPercent}%` }}
                                                        ></div>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* 6. زر عرض المسار التتبعي التفصيلي */}
                                            <td className="p-4 text-center whitespace-nowrap">
                                                <button 
                                                    onClick={() => setExpandedBookId(isExpanded ? null : b.id)}
                                                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 mx-auto ${
                                                        isExpanded 
                                                            ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30' 
                                                            : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500 hover:text-white'
                                                    }`}
                                                >
                                                    <span>{isExpanded ? 'إخفاء المسار' : 'مسار الكتاب'}</span>
                                                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                                </button>
                                            </td>
                                        </tr>

                                        {/* الصف التفصيلي الموسع لمسار الكتاب الكامل (Timeline & Details) */}
                                        {isExpanded && (
                                            <tr className="bg-slate-50/80 dark:bg-slate-900/70 border-b-2 border-indigo-500/30">
                                                <td colSpan={6} className="p-4 sm:p-6 animate-in fade-in duration-200">
                                                    <div className="space-y-4">
                                                        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700/60">
                                                            <div className="flex items-center gap-2">
                                                                <FileText className="w-5 h-5 text-indigo-500" />
                                                                <h5 className="font-black text-slate-800 dark:text-white text-sm">
                                                                    المسار الإداري والرقابي للكتاب رقم ({b.number})
                                                                </h5>
                                                            </div>
                                                            <span className="text-xs font-bold text-slate-400">
                                                                جهة الورود: {b.party}
                                                            </span>
                                                        </div>

                                                        {/* شريط التتبع البصري الكامل لرحلة الكتاب (7 محطات) */}
                                                        <MailLifecycleStepper mail={b.raw} compact />

                                                        {/* خط سير المعاملة والمحطات (Timeline) */}
                                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                                            {/* محطة 1: الورود والتسجيل */}
                                                            <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                                                <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-black text-xs mb-2">
                                                                    <div className="w-6 h-6 rounded-full bg-indigo-500/10 flex items-center justify-center">1</div>
                                                                    <span>تسجيل البريد والورود</span>
                                                                </div>
                                                                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                                                    تاريخ الكتاب: {b.date}
                                                                </p>
                                                                <p className="text-xs text-slate-500 mt-1">
                                                                    طريقة الاستلام: {b.deliveryMethod}
                                                                </p>
                                                                {b.notes && (
                                                                    <p className="text-[11px] text-slate-500 mt-2 bg-slate-50 dark:bg-slate-900 p-2 rounded-lg">
                                                                        الملاحظات: {b.notes}
                                                                    </p>
                                                                )}
                                                            </div>

                                                            {/* محطة 2: تهميش الإدارة العليا */}
                                                            <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                                                <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-black text-xs mb-2">
                                                                    <div className="w-6 h-6 rounded-full bg-amber-500/10 flex items-center justify-center">2</div>
                                                                    <span>تهميش وتوقيع الإدارة العليا</span>
                                                                </div>
                                                                {b.directorMargin ? (
                                                                    <div className="space-y-1 text-xs">
                                                                        <p className="font-bold text-slate-800 dark:text-white leading-relaxed">
                                                                            &ldquo;{b.directorMargin.marginText}&rdquo;
                                                                        </p>
                                                                        <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-2">
                                                                            الموقع: {b.directorMargin.marginedBy} ({b.directorMargin.marginedByTitle || 'مدير القسم'})
                                                                        </p>
                                                                    </div>
                                                                ) : (
                                                                    <p className="text-xs font-bold text-slate-400">
                                                                        بانتظار مصادقة وتهميش مدير القسم
                                                                    </p>
                                                                )}
                                                            </div>

                                                            {/* محطة 3: موقف قراءات واستلام المعنيين */}
                                                            <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                                                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-black text-xs mb-2">
                                                                    <div className="w-6 h-6 rounded-full bg-emerald-500/10 flex items-center justify-center">3</div>
                                                                    <span>أختام القراءة والاطلاع</span>
                                                                </div>
                                                                {b.readReceipts.length === 0 ? (
                                                                    <p className="text-xs text-slate-400 font-bold">لم يُسجل أي ختم قراءة حتى الآن.</p>
                                                                ) : (
                                                                    <div className="space-y-1.5 max-h-24 overflow-y-auto custom-scrollbar">
                                                                        {b.readReceipts.map((r: any, rIdx: number) => (
                                                                            <div key={rIdx} className="text-[11px] bg-slate-50 dark:bg-slate-900 p-1.5 rounded-lg flex items-center justify-between">
                                                                                <span className="font-bold text-slate-800 dark:text-slate-200">{r.userName}</span>
                                                                                <span className="text-[9px] font-mono text-slate-400">
                                                                                    {r.readAt ? new Date(r.readAt).toLocaleString('ar-IQ') : 'تم الاطلاع'}
                                                                                </span>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>

                                                        {/* جدول تفاصيل مسار الشعب والإحالات والردود */}
                                                        {b.forwards.length > 0 && (
                                                            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                                                                <div className="px-4 py-2.5 bg-slate-100 dark:bg-slate-900/60 font-black text-xs text-slate-700 dark:text-slate-300 flex items-center justify-between">
                                                                    <span>تفاصيل الإحالة والموقف التنفيذي للتشكيلات</span>
                                                                    <span className="text-[11px] font-mono text-slate-400">{b.forwards.length} جهة محالة</span>
                                                                </div>
                                                                <div className="divide-y divide-slate-100 dark:divide-slate-700">
                                                                    {b.forwards.map((f, idx) => (
                                                                        <div key={idx} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                                                                            <div className="space-y-1 flex-1">
                                                                                <div className="flex items-center gap-2">
                                                                                    <span className="font-black text-sm text-slate-900 dark:text-white">{f.targetDept}</span>
                                                                                    <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                                                                        f.status === 'منجز' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400' : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400'
                                                                                    }`}>
                                                                                        {f.status}
                                                                                    </span>
                                                                                    {f.reroutedFrom && (
                                                                                        <span className="text-[10px] text-indigo-500 font-bold">
                                                                                            (مُعاد توجيهه من {f.reroutedFrom})
                                                                                        </span>
                                                                                    )}
                                                                                </div>
                                                                                {f.directive && (
                                                                                    <p className="text-xs text-slate-600 dark:text-slate-400 font-bold">
                                                                                        توجيه الإحالة: {f.directive}
                                                                                    </p>
                                                                                )}
                                                                                {f.readAt && (
                                                                                    <p className="text-[10px] text-emerald-500 font-bold">
                                                                                        تم الاطلاع والقراءة بواسطة: {f.readBy} في {new Date(f.readAt).toLocaleString('ar-IQ')}
                                                                                    </p>
                                                                                )}
                                                                                {Array.isArray(f.assignments) && f.assignments.length > 0 && (
                                                                                    <div className="mt-2 space-y-1.5 pr-3 border-r-2 border-purple-500/50">
                                                                                        {f.assignments.map((a: any, aIdx: number) => (
                                                                                            <div key={aIdx} className="bg-purple-500/10 border border-purple-500/20 rounded-xl px-3 py-1.5 text-[11px]">
                                                                                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                                                                                    <span className="font-black text-purple-700 dark:text-purple-300">
                                                                                                        ↳ محال داخل الشعبة إلى: {a.assignedToName} {a.assignedToRole ? `(${a.assignedToRole})` : ''}
                                                                                                    </span>
                                                                                                    <span className={`px-2 py-0.5 rounded text-[10px] font-black ${a.status === 'منجز' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'}`}>
                                                                                                        {a.status || 'قيد الإنجاز'}
                                                                                                    </span>
                                                                                                </div>
                                                                                                <div className="text-slate-600 dark:text-slate-300 font-bold mt-0.5">
                                                                                                    {a.assignedByName ? `بواسطة: ${a.assignedByName} • ` : ''}الهامش: {a.directive || 'اتخاذ اللازم'}
                                                                                                </div>
                                                                                                {a.actionTaken && (
                                                                                                    <div className="text-emerald-600 dark:text-emerald-400 font-bold mt-0.5">
                                                                                                        الإجراء المتخذ: {a.actionTaken}
                                                                                                    </div>
                                                                                                )}
                                                                                            </div>
                                                                                        ))}
                                                                                    </div>
                                                                                )}
                                                                            </div>

                                                                            {/* تفاصيل إنجاز الجهة */}
                                                                            <div className="md:w-1/3">
                                                                                {f.status === 'منجز' ? (
                                                                                    <div className="bg-emerald-50 dark:bg-emerald-950/20 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800/40 text-xs">
                                                                                        {f.replyNumber && (
                                                                                            <p className="font-black text-emerald-700 dark:text-emerald-300">
                                                                                                كتاب الإجابة: {f.replyNumber}
                                                                                            </p>
                                                                                        )}
                                                                                        <p className="font-bold text-slate-700 dark:text-slate-300 mt-0.5">
                                                                                            {f.completionNote || 'تم إنجاز الإجراء المطلوب'}
                                                                                        </p>
                                                                                        {f.completionDate && (
                                                                                            <p className="text-[10px] text-slate-400 font-mono mt-1">
                                                                                                {new Date(f.completionDate).toLocaleString('ar-IQ')}
                                                                                            </p>
                                                                                        )}
                                                                                    </div>
                                                                                ) : (f.status === 'مؤرشف بتهميش المدير' || Boolean(f.directive && String(f.directive).includes('للأرشفة'))) ? (
                                                                                    <div className="bg-emerald-50 dark:bg-emerald-950/20 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800/40 text-xs text-emerald-700 dark:text-emerald-300 font-black flex items-center gap-1.5">
                                                                                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                                                                                        <span>تمت الأرشفة وانتهت مهمة الأرشفة ✓</span>
                                                                                    </div>
                                                                                ) : (
                                                                                    <div className="bg-amber-50 dark:bg-amber-950/20 p-2.5 rounded-xl border border-amber-200 dark:border-amber-800/40 text-xs text-amber-700 dark:text-amber-400 font-bold flex items-center gap-1.5">
                                                                                        <Clock className="w-4 h-4 shrink-0" />
                                                                                        <span>بانتظار استكمال الإجراء من {getEntityLabel(f.targetDept)}</span>
                                                                                    </div>
                                                                                )}
                                                                            </div>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* نافذة معاينة المرفق بالزوم المتقدم */}
            {viewAttachmentUrl && (
                <div className="fixed inset-0 z-[400] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in" dir="rtl">
                    <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-4xl p-6 shadow-2xl flex flex-col max-h-[90vh]">
                        <div className="flex justify-between items-center pb-4 border-b border-slate-800 mb-4">
                            <h3 className="text-lg font-black text-white flex items-center gap-2">
                                <FileText className="w-5 h-5 text-indigo-400" />
                                معاينة مرفق الكتاب الرسمي
                            </h3>
                            <button
                                onClick={() => setViewAttachmentUrl(null)}
                                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-hidden">
                            <DocumentZoomViewer 
                                src={viewAttachmentUrl}
                                alt="معاينة مرفق الكتاب"
                                filename="كتاب_رسمي"
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
