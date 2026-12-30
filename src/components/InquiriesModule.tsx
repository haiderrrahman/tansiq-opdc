
"use client";

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { db } from '@/lib/firebase';
import { collection, addDoc, onSnapshot, query, orderBy, doc, updateDoc, serverTimestamp, deleteDoc, arrayUnion, setDoc } from 'firebase/firestore';
import { Search, Plus, Trash2, Send, Download, Image as ImageIcon, QrCode, Lock, Edit2, CheckCircle2, MessageCircle, X, Eye, User, MessageSquare, PenTool, Building } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { logActivity } from '@/lib/activityLog';
import { useAuth } from '@/modules/auth/AuthContext';
import { compressDocumentScan } from '@/lib/imageCompression';
import { isExternalInquiryUser, getUserExternalEntity, getUserExternalEntities, isCoordinationStaff, matchesInquiryDestination, isInquiriesDivisionStaff } from '@/lib/departments';

// مقاسات صفحة PDF الموحدة (نسبة A4) — ثابتة على الموبايل والحاسوب

/** وقت السجل بالمللي ثانية: حقل الوقت، ثم وقت الإنشاء، ثم التاريخ المكتوب (بالأرقام العربية أو الإنجليزية) */
function inquiryTimeMs(item: any): number {
    const t = item?.timestamp ?? item?.createdAt ?? item?.updatedAt;
    if (t?.toMillis) return t.toMillis();
    if (typeof t?.seconds === 'number') return t.seconds * 1000;
    if (typeof t === 'number') return t;
    if (typeof t === 'string' && !isNaN(Date.parse(t))) return Date.parse(t);
    const raw = String(item?.date || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[\u200f\u200e\u061c]/g, '');
    const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[^\d]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(ص|م|AM|PM|am|pm)?)?/.exec(raw);
    if (m) {
        let h = Number(m[4] || 0);
        const pm = m[7] === 'م' || /pm/i.test(m[7] || '');
        const am = m[7] === 'ص' || /am/i.test(m[7] || '');
        if (pm && h < 12) h += 12;
        if (am && h === 12) h = 0;
        // التاريخ المسجل بتوقيت بغداد (UTC+3)
        return Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]), h - 3, Number(m[5] || 0), Number(m[6] || 0));
    }
    return 0;
}

// كل الجهات المعتمدة: تظهر في فلتر الجهة دائماً (حتى لو لم تُسجَّل لها معاملة بعد)
const INQUIRY_DESTINATIONS = [
  'هيأة الشؤون القانونية', 'هيأة الشؤون المالية', 'هيأة التجهيز', 'هيأة الدراسات', 'هيأة ادارة وتنمية البشرية',
  'هيأة المواد', 'قسم البحوث المركزي', 'قسم البيئة المركزي', 'قسم الخدمات', 'قسم التنسيق والمتابعة المركزي',
  'قسم المطابقة المركزي', 'قسم الاعلام المركزي', 'مكتب المدير العام', 'مكتب المعاون الاول', 'مكتب المعاون الثاني',
];

const PRINT_PAGE_WIDTH = 1200;
const PRINT_PAGE_HEIGHT = 1697;
const PRINT_ROW_HEIGHT = 74;
const PRINT_MIN_ROW_HEIGHT = 46;

const compressImageAsBase64 = async (file: File): Promise<string> => {
    return compressDocumentScan(file);
};


function SmartInput({ name, placeholder, defaultValue, type = 'text', options = [], className, required = false, dir, onSelect, numericOnly, maxLength, ...rest }: any) {
    const [value, setValue] = useState(defaultValue || '');
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [filteredOptions, setFilteredOptions] = useState<string[]>([]);
    
    useEffect(() => {
        if (defaultValue !== undefined) {
            setValue(defaultValue);
        }
    }, [defaultValue]);
    
    useEffect(() => {
        if (value.trim().length > 0) {
            const filtered = options.filter((o: string) => o && typeof o === 'string' && o.toLowerCase().includes(value.toLowerCase()) && o !== value);
            setFilteredOptions((Array.from(new Set(filtered)) as string[]).slice(0, 5));
            setShowSuggestions(filtered.length > 0);
        } else {
            setShowSuggestions(false);
        }
    }, [value, options]);

    const hasMb4 = className?.includes('mb-4');
    const wrapperClass = `relative ${className?.includes('flex-1') ? 'flex-1' : 'w-full'} ${hasMb4 ? 'mb-4' : ''} z-50`;
    const inputClass = className ? className.replace('mb-4', '').trim() : '';

    return (
        <div className={wrapperClass}>
            <input 
                name={name} 
                type={type} 
                required={required} 
                placeholder={placeholder} 
                className={inputClass}
                dir={dir}
                value={value} 
                onChange={(e) => {
                    let val = e.target.value;
                    if (numericOnly) val = val.replace(/\D/g, '');
                    setValue(val);
                }} 
                onFocus={() => { if(value.trim().length > 0 && filteredOptions.length > 0) setShowSuggestions(true); }}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                autoComplete="off"
                maxLength={maxLength}
                {...rest}
            />
            {showSuggestions && filteredOptions.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden max-h-48 overflow-y-auto">
                    {filteredOptions.map((opt, i) => (
                        <div 
                            key={i} 
                            className="px-4 py-3 text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 cursor-pointer border-b border-slate-100 dark:border-slate-700/50 last:border-0 transition-colors"
                            onMouseDown={(e) => {
                                e.preventDefault();
                                setValue(opt);
                                setShowSuggestions(false);
                                if (onSelect) onSelect(opt);
                            }}
                        >
                            {opt}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}



function InquiriesTracker({ 
    inquiries, 
    onAdd, 
    onDelete, 
    displayFullName, 
    resolveUserName, 
    viewQR, 
    setViewQR,
    isExternal = false,
    userEntity = '',
    userEntities = [],
    isCoordination = true
}: { 
    inquiries: any[], 
    onAdd: () => void, 
    onDelete: (id: string) => void, 
    displayFullName: string, 
    resolveUserName: (s: string) => string, 
    viewQR?: any, 
    setViewQR?: any,
    isExternal?: boolean,
    userEntity?: string,
    userEntities?: string[],
    isCoordination?: boolean
}) {
    const { user, profile } = useAuth() as any;
    // الافتراضي: معاملات اليوم (السجلات السابقة تظهر باختيار «الكل» أو أسبوعي/شهري)
    const [filterType, setFilterType] = useState<'all' | 'daily' | 'weekly' | 'monthly' | 'custom'>('daily');
    const [statusFilter, setStatusFilter] = useState<'all' | 'نعم' | 'لا'>('all');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [isExporting, setIsExporting] = useState(false);
    const [viewNotes, setViewNotes] = useState<any>(null);
    const [replyText, setReplyText] = useState('');
    const [editInquiry, setEditInquiry] = useState<any>(null);
    const [viewImage, setViewImage] = useState<string | null>(null);
    const [isUploadingEdit, setIsUploadingEdit] = useState(false);
    const [destinationFilter, setDestinationFilter] = useState('all');
    const [selectedEntityFilter, setSelectedEntityFilter] = useState('all');
    const uniqueDestinations = Array.from(new Set([...INQUIRY_DESTINATIONS, ...inquiries.map(item => item.destination)])).filter(Boolean);

    const [usersMap, setUsersMap] = useState<Record<string, any>>({});
    useEffect(() => {
        const unsub = onSnapshot(collection(db, 'users_login'), (snap) => {
            const map: Record<string, any> = {};
            snap.docs.forEach(d => {
                const data = d.data();
                map[d.id] = data;
                if (data.name) map[data.name.trim()] = data;
                if (data.username) map[data.username.trim().toLowerCase()] = data;
            });
            setUsersMap(map);
        });
        return () => unsub();
    }, []);

    const cleanWorkplace = (wp?: string) => {
        if (!wp) return '';
        let w = String(wp).trim();
        if (w.includes('،')) w = w.split('،')[0].trim();
        else if (w.includes(',')) w = w.split(',')[0].trim();
        else if (w.includes(' - ') && !w.startsWith('فرع')) w = w.split(' - ')[0].trim();
        return w;
    };

    const resolveEntrantWithWorkplace = (m: any) => {
        const rawName = resolveUserName(m?.createdBy || m?.createdByUid || '');
        if (!rawName) return '-';

        let wp = m?.createdByWorkplace || '';
        if (!wp && usersMap) {
            const u = (m?.createdByUid && usersMap[m.createdByUid]) || usersMap[m?.createdBy] || usersMap[rawName];
            if (u) {
                wp = u.workplace || u.department || u.assignedBranch || '';
            }
        }
        if (!wp && m?.createdByEntity) {
            wp = m.createdByEntity;
        }

        wp = cleanWorkplace(wp);

        if (wp && !rawName.includes(wp)) {
            return `${rawName} (${wp})`;
        }
        return rawName;
    };

    const openNotes = async (m: any) => {
        setViewNotes(m);
        if (m.hasUnreadNotes) {
            try {
                await updateDoc(doc(db, 'admin_inquiries', m.id), { hasUnreadNotes: false });
            } catch(e) {}
        }
    };

    const handleReply = async () => {
        if (!replyText.trim()) return;
        try {
            const newNote = {
                text: replyText.trim(),
                timestamp: new Date().toISOString(),
                addedBy: 'موظف الاستعلامات'
            };
            const docRef = doc(db, 'admin_inquiries', viewNotes.id);
            await updateDoc(docRef, {
                externalNotes: arrayUnion(newNote)
            });
            setViewNotes((prev: any) => ({
                ...prev,
                externalNotes: [...(prev.externalNotes || []), newNote]
            }));
            setReplyText('');
        } catch (err) {
            globalShowAlert("حدث خطأ أثناء إرسال الرد.", "error");
        }
    };

    const closeChat = async () => {
        globalShowConfirm("هل أنت متأكد من إغلاق المحادثة؟ لا يمكن للمراجع إضافة المزيد من الملاحظات.", async () => {
            try {
                await updateDoc(doc(db, 'admin_inquiries', viewNotes.id), { chatClosed: true });
                setViewNotes((prev: any) => ({ ...prev, chatClosed: true }));
            } catch (err) {
                globalShowAlert("حدث خطأ.", "error");
            }
        });
    };

    const handleEditSubmit = async (e: any) => {
        e.preventDefault();
        setIsUploadingEdit(true);
        try {
            const form = e.currentTarget;
            const newStatus = form.elements.namedItem('actionTakenInput').value;
            
            let imageUrl = editInquiry.visitorIdImage || '';
            const rawFile = (form.elements.namedItem('visitorIdImage') as HTMLInputElement)?.files?.[0];
            if (rawFile) {
                imageUrl = await compressImageAsBase64(rawFile);
            }

            const bookNumber = (form.elements.namedItem('bookNumber') as HTMLInputElement)?.value?.trim() || '';
            const bookDate = (form.elements.namedItem('bookDate') as HTMLInputElement)?.value?.trim() || '';
            const rawBookNumberDate = (form.elements.namedItem('bookNumberDate') as HTMLInputElement)?.value?.trim() || '';

            let finalBookNumberDate = rawBookNumberDate;
            if (!finalBookNumberDate) {
                if (bookNumber && bookDate) {
                    finalBookNumberDate = `${bookNumber} في ${bookDate}`;
                } else if (bookNumber) {
                    finalBookNumberDate = bookNumber;
                } else if (bookDate) {
                    finalBookNumberDate = bookDate;
                }
            }

            const updates: any = {
                visitorName: form.elements.namedItem('visitorName').value,
                bookNumber,
                bookDate,
                bookNumberDate: finalBookNumberDate,
                visitorIdType: (form.elements.namedItem('visitorIdType') as HTMLSelectElement)?.value || 'هوية موحدة',
                visitorId: form.elements.namedItem('visitorId').value || '',
                visitorIdImage: imageUrl,
                visitorPhone: form.elements.namedItem('visitorPhone').value,
                destination: form.elements.namedItem('destination').value,
                detailedDestination: form.elements.namedItem('detailedDestination')?.value || '',
                purpose: form.elements.namedItem('purpose').value,
                notes: form.elements.namedItem('notes').value,
            };
            if (newStatus !== editInquiry.actionTaken) {
                updates.actionTaken = newStatus;
                if (newStatus === 'نعم') {
                    updates.actionTakenBy = displayFullName;
                    updates.actionTakenDate = new Date().toLocaleString('ar-IQ', { timeZone: 'Asia/Baghdad' });
                    updates.actionTakenTimestamp = Date.now();
                } else {
                    updates.actionTakenBy = '';
                    updates.actionTakenDate = '';
                }
            }
            await updateDoc(doc(db, 'admin_inquiries', editInquiry.id), updates);
            setEditInquiry(null);
            globalShowAlert("تم التعديل بنجاح", "success");
        } catch(err: any) { 
            console.error(err);
            globalShowAlert("خطأ في التعديل: " + (err?.message || String(err)), "error"); 
        }
        setIsUploadingEdit(false);
    };

    const getSortTime = (item: any) => inquiryTimeMs(item) || Date.now();

    const formatBaghdadTime = (item: any) => {
        const timeMillis = getSortTime(item);
        return new Date(timeMillis).toLocaleString('en-GB', { timeZone: 'Asia/Baghdad', hour12: true, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    };

    const filteredInquiries = inquiries.filter(item => {
        // إذا كان الموظف خارجياً: يرى حصراً معاملات الجهات المخصصة له أو المعاملات التي قام بإدخالها بنفسه
        if (isExternal && (userEntities.length > 0 || userEntity)) {
            const activeTargets = (userEntities.length > 0)
                ? (selectedEntityFilter === 'all' ? userEntities : [selectedEntityFilter])
                : [userEntity];
            const matchDest = matchesInquiryDestination(item.destination, activeTargets);
            const isCreator = (item.createdByUid && item.createdByUid === user?.uid) || 
                              (item.createdBy && displayFullName && item.createdBy.trim() === displayFullName.trim());
            if (!matchDest && !isCreator) return false;
        }

        if (statusFilter !== 'all' && item.actionTaken !== statusFilter) return false;
        if (!isExternal && destinationFilter !== 'all' && item.destination !== destinationFilter) return false;

        const itemDate = new Date(getSortTime(item));
        const today = new Date();
        today.setHours(0,0,0,0);
        
        if (filterType === 'daily') {
            const d = new Date(itemDate); d.setHours(0,0,0,0);
            return d.getTime() === today.getTime();
        } else if (filterType === 'weekly') {
            const currentDay = today.getDay(); // 0 is Sunday
            const startOfWeek = new Date(today);
            startOfWeek.setDate(today.getDate() - currentDay);
            startOfWeek.setHours(0,0,0,0);
            
            const endOfWeek = new Date(startOfWeek);
            endOfWeek.setDate(startOfWeek.getDate() + 4); // Thursday
            endOfWeek.setHours(23,59,59,999);
            
            return itemDate >= startOfWeek && itemDate <= endOfWeek;
        } else if (filterType === 'monthly') {
            const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
            const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0, 23, 59, 59, 999);
            return itemDate >= startOfMonth && itemDate <= endOfMonth;
        } else if (filterType === 'custom') {
            if (startDate && endDate) {
                const s = new Date(startDate); const e = new Date(endDate); e.setHours(23,59,59,999);
                return itemDate >= s && itemDate <= e;
            }
            return true;
        }
        return true;
    }).sort((a, b) => getSortTime(b) - getSortTime(a));

    const exportToPDF = async () => {
        const { default: jsPDF } = await import('jspdf');
        const { default: html2canvas } = await import('html2canvas');
        setIsExporting(true);
        const tableElement = document.getElementById('print-table-container');
        try {
            if (!tableElement) {
                setIsExporting(false);
                return;
            }
            
            tableElement.classList.remove('hidden');
            tableElement.style.display = 'block';
            
            if (document.fonts) await document.fonts.ready;
            // Wait for DOM to paint with proper font smoothing
            await new Promise(resolve => setTimeout(resolve, 350));
            
            const chunksElements = document.querySelectorAll('.print-page-chunk');
            if (chunksElements.length === 0) {
                setIsExporting(false);
                return;
            }
            
            const pdf = new jsPDF('p', 'mm', 'a4');
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = pdf.internal.pageSize.getHeight();
            
            for (let i = 0; i < chunksElements.length; i++) {
                const canvas = await html2canvas(chunksElements[i] as HTMLElement, { 
                    scale: 2, // High resolution for crisp, connected Arabic text
                    useCORS: true,
                    logging: false,
                    backgroundColor: '#ffffff',
                    // مقاسات ثابتة لا تتأثر بحجم شاشة الموبايل أو الحاسوب
                    width: PRINT_PAGE_WIDTH,
                    height: PRINT_PAGE_HEIGHT,
                    windowWidth: PRINT_PAGE_WIDTH,
                    windowHeight: PRINT_PAGE_HEIGHT,
                    scrollX: 0,
                    scrollY: 0,
                    onclone: (clonedDoc) => {
                        const container = clonedDoc.getElementById('print-table-container');
                        if (container) {
                            clonedDoc.body.style.margin = '0';
                            clonedDoc.body.appendChild(container);
                            container.style.display = 'block';
                            container.style.position = 'absolute';
                            container.style.top = '0px';
                            container.style.left = '0px';
                            container.style.zIndex = '0';
                            container.style.width = `${PRINT_PAGE_WIDTH}px`;
                            container.style.fontFamily = "'Cairo', 'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, sans-serif";
                            const all = container.querySelectorAll('*');
                            all.forEach((el: any) => {
                                el.style.letterSpacing = 'normal';
                                el.style.wordSpacing = 'normal';
                                el.style.fontFeatureSettings = '"liga" 1, "calt" 1';
                            });
                        }
                    }
                });
                
                const imgData = canvas.toDataURL('image/jpeg', 0.95);
                
                if (i > 0) pdf.addPage();
                
                // كل الصفحات بنفس الأبعاد تماماً (A4 كامل) بدون تصغير أو إزاحة
                pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
            }
            
            const entityForName = (isExternal && (userEntities.length > 0 || userEntity)) 
                ? (selectedEntityFilter !== 'all' ? selectedEntityFilter : (userEntities[0] || userEntity)) 
                : '';
            const safeEntity = entityForName ? `_${entityForName.replace(/\s+/g, '_')}` : '';
            pdf.save(`استعلامات${safeEntity}_${new Date().toLocaleDateString('en-GB').replace(/\//g, '-')}.pdf`);
        } catch (error) {
            console.error("PDF Export Error", error);
            globalShowAlert("حدث خطأ أثناء تصدير الملف.", "error");
        } finally {
            if (tableElement) {
                tableElement.classList.add('hidden');
                tableElement.style.display = 'none';
            }
            setIsExporting(false);
        }
    };

    // تقسيم الصفحات حسب طول محتوى كل سطر (لا عدد ثابت): الخلية تتمدد لتظهر بياناتها كاملة
    // بدل ارتفاع ثابت كان يقص النصوص الطويلة (الجهة، الهدف، المدخل، الإجراء...)
    const printChunks: any[][] = [];
    const printChunkStarts: number[] = [];
    const printChunkUsed: number[] = [];
    {
        const TABLE_W = PRINT_PAGE_WIDTH - 80;
        const colPct = [4, 12, 10, 9, 9, 11, 10, 9, 12, 8, 6];
        const charW = 7.6;      // عرض تقريبي لحرف عربي بخط 13px
        const lineH = 19;       // ارتفاع السطر
        const linesFor = (text: any, col: number) => {
            const t = String(text ?? '').trim();
            if (!t) return 1;
            const cpl = Math.max(4, Math.floor(((TABLE_W * colPct[col]) / 100 - 14) / charW));
            return t.split(/\n/).reduce((n, part) => n + Math.max(1, Math.ceil(part.length / cpl)), 0);
        };
        const rowHeight = (m: any) => {
            const action = `${m.actionTaken === 'نعم' ? 'منجز (الجهة المعنية)' : m.actionTaken === 'لا' ? 'غير منجز' : (m.actionTaken || '-')} (بواسطة: ${m.actionTakenBy ? resolveUserName(m.actionTakenBy) : ''})`;
            const cells = [
                '00', m.visitorName, m.bookNumberDate || `${m.bookNumber || ''} ${m.bookDate || ''}`, m.visitorId, m.visitorPhone,
                `${m.destination || ''} ${m.detailedDestination || ''}`, m.purpose, String(formatBaghdadTime(m) || ''),
                String(resolveEntrantWithWorkplace(m) || ''), action, m.notes,
            ];
            const lines = Math.max(...cells.map((c, i) => linesFor(c, i)));
            return Math.max(PRINT_MIN_ROW_HEIGHT, lines * lineH + 12);
        };
        // المساحة المتاحة لصفوف الجدول في الصفحة (بعد الهامش والترويسة ورأس الجدول ومساحة التواقيع)
        const AVAILABLE = PRINT_PAGE_HEIGHT - 64 - 216 - 54 - 170;
        let cur: any[] = [];
        let used = 0;
        let start = 0;
        filteredInquiries.forEach((m: any, idx: number) => {
            const h = rowHeight(m);
            if (cur.length > 0 && used + h > AVAILABLE) {
                printChunks.push(cur); printChunkStarts.push(start); printChunkUsed.push(used);
                cur = []; used = 0; start = idx;
            }
            cur.push(m); used += h;
        });
        if (cur.length) { printChunks.push(cur); printChunkStarts.push(start); printChunkUsed.push(used); }
    }
    const chunkSize = 16;

    let reportDateString = '';
    if (filteredInquiries.length > 0) {
        const dates = filteredInquiries.map((m: any) => getSortTime(m));
        const minDate = new Date(Math.min(...dates)).toLocaleDateString('ar-IQ');
        const maxDate = new Date(Math.max(...dates)).toLocaleDateString('ar-IQ');
        if (minDate === maxDate) {
            reportDateString = minDate;
        } else {
            reportDateString = `${minDate} الى ${maxDate}`;
        }
    } else {
        reportDateString = new Date().toLocaleDateString('ar-IQ');
    }

    return (
        <div className="space-y-6 animate-in fade-in duration-300 w-full">
            <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><Search className="w-5 h-5 text-indigo-400"/> متابعة الاستعلامات</h3>
                <div className="flex gap-2 flex-wrap">
                    <button onClick={onAdd} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-indigo-500/30"><Plus className="w-4 h-4"/> إضافة سجل</button>
                    <button onClick={exportToPDF} disabled={isExporting} className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/30 disabled:opacity-50"><Download className="w-4 h-4"/> {isExporting ? 'جاري السحب...' : 'سحب PDF'}</button>
                </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-4">
                <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center">
                    <span className="text-xs sm:text-sm font-bold text-slate-500 mb-1 text-center">عدد المراجعين</span>
                    <span className="text-2xl sm:text-3xl font-black text-indigo-600 dark:text-indigo-400">{filteredInquiries.length}</span>
                </div>
                <div className="bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center">
                    <span className="text-xs sm:text-sm font-bold text-slate-500 mb-1 text-center">المنجزة</span>
                    <span className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400">{filteredInquiries.filter(i => i.actionTaken === 'نعم').length}</span>
                </div>
                <div className="col-span-2 md:col-span-1 bg-white/60 dark:bg-[#0a1c13]/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center">
                    <span className="text-xs sm:text-sm font-bold text-slate-500 mb-1 text-center">الغير منجزة</span>
                    <span className="text-2xl sm:text-3xl font-black text-rose-600 dark:text-rose-400">{filteredInquiries.filter(i => i.actionTaken === 'لا').length}</span>
                </div>
            </div>
            
            <div className="flex flex-col xl:flex-row gap-4 mb-4">
                <div className="flex flex-wrap gap-2 bg-white/60 dark:bg-[#0a1c13]/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 flex-1">
                    <button onClick={() => setFilterType('daily')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${filterType === 'daily' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>اليومي</button>
                    <button onClick={() => setFilterType('weekly')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${filterType === 'weekly' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>الأسبوعي</button>
                    <button onClick={() => setFilterType('monthly')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${filterType === 'monthly' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>الشهري</button>
                    <button onClick={() => setFilterType('custom')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${filterType === 'custom' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>مخصص</button>
                    <button onClick={() => setFilterType('all')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${filterType === 'all' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>الكل</button>
                    
                    {filterType === 'custom' && (
                        <div className="flex items-center gap-2 ml-4 mt-2 sm:mt-0">
                            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-white outline-none" />
                            <span className="text-slate-500 font-bold text-xs">إلى</span>
                            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-white outline-none" />
                        </div>
                    )}
                </div>

                <div className="flex flex-wrap gap-2 bg-white/60 dark:bg-[#0a1c13]/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <span className="px-2 py-2 text-xs font-bold text-slate-500 self-center">حالة الإجراء:</span>
                    <button onClick={() => setStatusFilter('all')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${statusFilter === 'all' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>الكل</button>
                    <button onClick={() => setStatusFilter('نعم')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${statusFilter === 'نعم' ? 'bg-emerald-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>إجراء كامل</button>
                    <button onClick={() => setStatusFilter('لا')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${statusFilter === 'لا' ? 'bg-rose-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>غير كامل</button>
                </div>
                
                {isExternal ? (
                    <div className="flex items-center gap-2 bg-indigo-50/90 dark:bg-indigo-950/60 p-2.5 px-3.5 rounded-2xl border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 flex-wrap">
                        <Building className="w-4 h-4 text-indigo-500 shrink-0" />
                        {userEntities.length > 1 ? (
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-black shrink-0">تصفية حسب الجهة:</span>
                                <select 
                                    value={selectedEntityFilter} 
                                    onChange={(e) => setSelectedEntityFilter(e.target.value)} 
                                    className="px-3 py-1.5 rounded-xl text-xs font-black bg-white dark:bg-slate-900 text-indigo-950 dark:text-white border border-indigo-300 dark:border-indigo-700 outline-none cursor-pointer"
                                >
                                    <option value="all">كافة الجهات المخصصة لي ({userEntities.length})</option>
                                    {userEntities.map(ent => (
                                        <option key={ent} value={ent}>{ent}</option>
                                    ))}
                                </select>
                            </div>
                        ) : (
                            <span className="text-xs font-black">الجهة المخصصة: <strong className="font-black text-indigo-900 dark:text-white">{userEntity || userEntities[0] || 'جهة خارجية'}</strong></span>
                        )}
                    </div>
                ) : (
                    <div className="flex flex-wrap gap-2 bg-white/60 dark:bg-[#0a1c13]/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700">
                        <span className="px-2 py-2 text-xs font-bold text-slate-500 self-center">الجهة:</span>
                        <select value={destinationFilter} onChange={(e) => setDestinationFilter(e.target.value)} className="px-4 py-2 rounded-xl text-xs font-black bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-600 outline-none w-48">
                            <option value="all">الكل (كافة الجهات)</option>
                            {uniqueDestinations.map((dest: any) => <option key={dest} value={dest}>{dest}</option>)}
                        </select>
                    </div>
                )}
            </div>

            <div id="inquiries-table-container" className="overflow-x-auto custom-scrollbar bg-white dark:bg-[#0a1c13] rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl p-4">
                <div className="text-center mb-4 hidden print:block" style={{ display: isExporting ? 'block' : 'none' }}>
                    <h2 className="text-xl font-black text-slate-800 dark:text-white">جدول الاستعلامات والمراجعين</h2>
                    <p className="text-sm font-bold text-slate-500 mb-2">وزارة النفط - شركة توزيع المنتجات النفطية</p>
                    <p className="text-sm font-bold text-indigo-500">
                        {filterType === 'all' ? 'جميع السجلات' : filterType === 'daily' ? 'سجلات اليوم' : filterType === 'weekly' ? 'سجلات الأسبوع' : filterType === 'monthly' ? 'سجلات الشهر' : `من ${startDate} إلى ${endDate}`}
                        {statusFilter === 'نعم' ? ' (تم الإجراء)' : statusFilter === 'لا' ? ' (لم يتم الإجراء)' : ''}
                    </p>
                </div>
                <table className="w-full text-right text-sm block lg:table">
                <thead className="hidden lg:table-header-group bg-slate-50/80 dark:bg-slate-800/80 text-indigo-700 dark:text-indigo-400"><tr><th className="p-4 font-black">الاسم</th><th className="p-4 font-black">رقم وتاريخ الكتاب</th><th className="p-4 font-black">رقم الهوية</th><th className="p-4 font-black" data-html2canvas-ignore="true">صورة الهوية</th><th className="p-4 font-black">رقم الهاتف</th><th className="p-4 font-black">الجهة</th><th className="p-4 font-black">الهدف من المراجعة</th><th className="p-4 font-black">تاريخ المراجعة</th><th className="p-4 font-black">المدخل</th><th className="p-4 font-black">الإجراء</th><th className="p-4 font-black lg:max-w-[150px]">ملاحظات</th>{!isExporting && <th className="p-4 font-black text-center" data-html2canvas-ignore="true">إدارة</th>}</tr></thead>
                <tbody className="block lg:table-row-group text-slate-600 dark:text-slate-200 font-bold divide-y divide-slate-200 dark:divide-slate-700/50">
                    {filteredInquiries.length === 0 ? (
                        <tr className="block lg:table-row"><td colSpan={12} className="block lg:table-cell p-8 text-center text-slate-400">لا توجد سجلات مطابقة.</td></tr>
                    ) : filteredInquiries.map((m, i) => (
                        <tr key={m.id || i} className="block lg:table-row hover:bg-slate-50/50 dark:hover:bg-slate-800/50 border border-slate-200 dark:border-slate-700 lg:border-none mb-4 lg:mb-0 rounded-2xl lg:rounded-none p-4 lg:p-0 bg-white/40 dark:bg-[#0a1c13]/40 lg:bg-transparent">
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">الاسم:</span>
                                <div className="font-bold">{m.visitorName}</div>
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">رقم وتاريخ الكتاب:</span>
                                {m.bookNumberDate ? (
                                    <div className="text-xs font-black text-indigo-700 dark:text-indigo-300 font-mono" dir="auto">{m.bookNumberDate}</div>
                                ) : (m.bookNumber ? (
                                    <div className="text-xs font-black text-indigo-700 dark:text-indigo-300 font-mono" dir="auto">
                                        {m.bookNumber} {m.bookDate ? `في ${m.bookDate}` : ''}
                                    </div>
                                ) : '-')}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">رقم الهوية:</span>
                                {m.visitorId ? <div className="text-xs text-slate-600 dark:text-slate-300 font-mono" dir="ltr">{m.visitorId}</div> : '-'}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none" data-html2canvas-ignore="true">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">صورة الهوية:</span>
                                {m.visitorIdImage ? <button onClick={(e) => { e.preventDefault(); setViewImage(m.visitorIdImage); }} className="text-xs text-indigo-500 hover:underline flex items-center lg:justify-start justify-end gap-1"><Eye className="w-3 h-3"/> عرض</button> : '-'}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">رقم الهاتف:</span>
                                {m.visitorPhone ? <div className="text-sm text-slate-600 dark:text-slate-300 font-mono" dir="ltr">{m.visitorPhone}</div> : '-'}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">الجهة:</span>
                                {m.destination}{m.detailedDestination ? ` - ${m.detailedDestination}` : ''}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">الهدف من المراجعة:</span>
                                {m.purpose || '-'}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none text-indigo-500" dir="ltr">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1 text-right">تاريخ المراجعة:</span>
                                {formatBaghdadTime(m)}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">المدخل:</span>
                                {m.createdBy ? <div className="text-xs text-indigo-600 dark:text-indigo-400 flex items-center lg:justify-start justify-end gap-1 font-bold"><User className="w-3 h-3 shrink-0"/> {resolveEntrantWithWorkplace(m)}</div> : '-'}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-2">الإجراء:</span>
                                <span className={`px-2 py-1 rounded-md text-[10px] ${
                                    m.actionTaken === 'نعم' 
                                        ? m.actionTakenBy === 'المراجع (عبر QR)' ? 'bg-cyan-500/20 text-cyan-600 dark:text-cyan-400' : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400' 
                                        : 'bg-rose-500/20 text-rose-500'
                                }`}>
                                    {m.actionTaken === 'نعم' 
                                        ? m.actionTakenBy === 'المراجع (عبر QR)' ? 'منجز (الجهة المعنية)' : 'منجز (المدخل)' 
                                        : m.actionTaken === 'لا' ? 'غير منجز' : m.actionTaken}
                                </span>
                                {m.actionTaken === 'نعم' && m.actionTakenBy && m.actionTakenBy !== 'المراجع (عبر QR)' && (
                                    <div className="text-[10px] text-slate-500 mt-2 lg:mt-1 font-bold">بواسطة: {resolveUserName(m.actionTakenBy)}</div>
                                )}
                                {m.actionTaken === 'نعم' && m.actionTakenBy === 'المراجع (عبر QR)' && (
                                    <div className="text-[10px] text-cyan-600 dark:text-cyan-400 mt-2 lg:mt-1 font-bold">تأكيد المراجع</div>
                                )}
                                {m.actionTaken === 'نعم' && m.actionTakenDate && (
                                    <div className="text-[10px] text-indigo-500 mt-1 font-bold" dir="ltr">{m.actionTakenDate}</div>
                                )}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none lg:max-w-[200px] lg:truncate" title={m.notes}>
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">ملاحظات:</span>
                                {m.notes || '-'}
                            </td>
                            {!isExporting && <td className="block lg:table-cell p-3 lg:p-4" data-html2canvas-ignore="true">
                                <span className="lg:hidden font-black text-indigo-500 block mb-2">إدارة السجل:</span>
                                <div className="flex items-center lg:justify-center justify-start gap-2">
                                    <button onClick={() => setViewQR(m)} className="p-2 bg-indigo-500/20 text-indigo-400 rounded-xl hover:bg-indigo-600 hover:text-white" title="توليد QR Code"><QrCode className="w-4 h-4"/></button>
                                    <button onClick={() => openNotes(m)} className="p-2 bg-amber-500/20 text-amber-500 rounded-xl hover:bg-amber-600 hover:text-white relative" title="الملاحظات الخارجية">
                                        <MessageSquare className="w-4 h-4"/>
                                        {m.hasUnreadNotes && <span className="absolute -top-1 -right-1 flex h-3 w-3"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span><span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500"></span></span>}
                                    </button>
                                    {m.actionTaken === 'لا' && <button onClick={() => setEditInquiry(m)} className="p-2 bg-teal-500/20 text-teal-500 rounded-xl hover:bg-teal-600 hover:text-white" title="تعديل"><PenTool className="w-4 h-4"/></button>}
                                    {!isExternal && (
                                        <button onClick={() => onDelete(m.id)} className="p-2 bg-rose-500/20 text-rose-400 rounded-xl hover:bg-rose-600 hover:text-white" title="حذف"><Trash2 className="w-4 h-4"/></button>
                                    )}
                                </div>
                            </td>}
                        </tr>
                    ))}
                </tbody>
                </table>
            </div>

            {/* Hidden Print Container — صفحات A4 موحدة الشكل والأبعاد (تُسحب بنفس المخرج على الموبايل والحاسوب) */}
            <div id="print-table-container" data-no-filter="true" className="hidden absolute top-0 left-0 z-[-50] bg-white text-black" dir="rtl" style={{ width: '1200px', fontFamily: "'Cairo', 'IBM Plex Sans Arabic', 'Segoe UI', Tahoma, sans-serif", letterSpacing: 'normal', wordSpacing: 'normal' }}>
                {(printChunks.length === 0 ? [[]] : printChunks).map((chunk: any[], chunkIndex: number, allChunks: any[][]) => {
                    const totalPages = allChunks.length;
                    // صفوف فارغة لملء ما تبقى من الصفحة فقط (حتى يبقى شكل الصفحات متناسقاً)
                    const emptyRowsCount = printChunks.length === 0
                        ? Math.max(0, chunkSize - 1)
                        : Math.max(0, Math.floor((PRINT_PAGE_HEIGHT - 64 - 216 - 54 - 170 - (printChunkUsed[chunkIndex] || 0)) / PRINT_MIN_ROW_HEIGHT));
                    const isLastPage = chunkIndex === totalPages - 1;
                    const cellBase: React.CSSProperties = {
                        border: '1px solid #000',
                        padding: '4px 6px',
                        fontSize: '13px',
                        lineHeight: '1.4',
                        textAlign: 'center',
                        verticalAlign: 'middle',
                        height: `${PRINT_MIN_ROW_HEIGHT}px`, // حد أدنى — الخلية تتمدد مع النص
                        wordBreak: 'break-word',
                        overflowWrap: 'anywhere',
                        whiteSpace: 'normal',
                    };
                    const cellInner: React.CSSProperties = {};
                    const thStyle: React.CSSProperties = {
                        border: '1px solid #000',
                        padding: '6px 4px',
                        fontSize: '13px',
                        fontWeight: 800,
                        textAlign: 'center',
                        verticalAlign: 'middle',
                        background: '#f3f4f6',
                        height: '52px',
                    };
                    const signers = !isExternal
                        ? ['علي مؤيد كاظم']
                        : (Array.from(new Set(filteredInquiries.map(m => resolveUserName(m.createdBy)).filter(Boolean))).length > 0
                            ? (Array.from(new Set(filteredInquiries.map(m => resolveUserName(m.createdBy)).filter(Boolean))) as string[])
                            : [displayFullName]);

                    return (
                        <div
                            key={chunkIndex}
                            className="print-page-chunk bg-white"
                            style={{ width: '1200px', height: '1697px', padding: '32px 40px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
                        >
                            {/* ترويسة موحدة لكل الصفحات */}
                            <div style={{ height: '200px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', paddingBottom: '12px', borderBottom: '2px solid #000', marginBottom: '16px', flexShrink: 0 }}>
                                <div style={{ width: '33%', textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                                    <img src="/logo.png" alt="OPDC Logo" style={{ width: '72px', height: '72px', marginBottom: '6px' }} />
                                    <div style={{ fontSize: '17px', fontWeight: 800, color: '#065f46' }}>شركة توزيع المنتجات النفطية</div>
                                    <div style={{ fontSize: '17px', fontWeight: 800, color: '#065f46', marginTop: '2px' }}>
                                        {isExternal
                                            ? `${cleanWorkplace(profile?.workplace) || cleanWorkplace(profile?.department) || userEntity || 'مكتب الاستعلامات'}`
                                            : 'قسم التنسيق والمتابعة المركزي'}
                                    </div>
                                    <div style={{ fontSize: '19px', fontWeight: 800, marginTop: '10px' }}>
                                        {isExternal ? 'الى / السيد' : 'الى / السيد مدير القسم المحترم'}
                                    </div>
                                </div>

                                <div style={{ width: '34%', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                    <div style={{ fontSize: '20px', fontWeight: 800 }}>جمهورية العراق | وزارة النفط</div>
                                    <div dir="ltr" style={{ fontSize: '15px', fontWeight: 700, marginTop: '2px' }}>Republic of Iraq | Ministry of oil</div>
                                    <div style={{ fontSize: '19px', fontWeight: 800, marginTop: '30px', textDecoration: 'underline' }}>
                                        م/ متابعة سجل الاستعلامات {selectedEntityFilter !== 'all' ? `- ${selectedEntityFilter}` : ''}
                                    </div>
                                    <div style={{ fontSize: '16px', fontWeight: 700, marginTop: '6px' }}>بتاريخ {reportDateString}</div>
                                </div>

                                <div style={{ width: '33%', textAlign: 'left', paddingLeft: '8px', paddingTop: '4px' }}>
                                    <div style={{ fontSize: '15px', fontWeight: 800 }}>(صفحة {chunkIndex + 1} من {totalPages})</div>
                                </div>
                            </div>

                            {/* الجدول بأعمدة ثابتة النسب وارتفاع صفوف ثابت */}
                            <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', border: '1px solid #000', flexShrink: 0 }}>
                                <colgroup>
                                    <col style={{ width: '4%' }} />
                                    <col style={{ width: '12%' }} />
                                    <col style={{ width: '10%' }} />
                                    <col style={{ width: '9%' }} />
                                    <col style={{ width: '9%' }} />
                                    <col style={{ width: '11%' }} />
                                    <col style={{ width: '10%' }} />
                                    <col style={{ width: '9%' }} />
                                    <col style={{ width: '12%' }} />
                                    <col style={{ width: '8%' }} />
                                    <col style={{ width: '6%' }} />
                                </colgroup>
                                <thead>
                                    <tr>
                                        <th style={thStyle}>ت</th>
                                        <th style={thStyle}>الاسم</th>
                                        <th style={thStyle}>رقم وتاريخ الكتاب</th>
                                        <th style={thStyle}>رقم الهوية</th>
                                        <th style={thStyle}>رقم الهاتف</th>
                                        <th style={thStyle}>الجهة</th>
                                        <th style={thStyle}>الهدف من المراجعة</th>
                                        <th style={thStyle}>تاريخ المراجعة</th>
                                        <th style={thStyle}>المدخل</th>
                                        <th style={thStyle}>الإجراء</th>
                                        <th style={thStyle}>ملاحظات</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {printChunks.length === 0 && (
                                        <tr>
                                            <td colSpan={11} style={{ ...cellBase, fontWeight: 800 }}>لا توجد سجلات مطابقة.</td>
                                        </tr>
                                    )}
                                    {chunk.map((m: any, i: number) => {
                                        const globalIndex = (printChunkStarts[chunkIndex] || 0) + i + 1;
                                        return (
                                            <tr key={m.id || i}>
                                                <td style={{ ...cellBase, fontWeight: 800 }}><div style={cellInner}>{globalIndex}</div></td>
                                                <td style={{ ...cellBase, fontWeight: 800 }}><div style={cellInner}>{m.visitorName}</div></td>
                                                <td style={{ ...cellBase, fontWeight: 700 }} dir="auto"><div style={cellInner}>{m.bookNumberDate || (m.bookNumber ? `${m.bookNumber} ${m.bookDate ? `في ${m.bookDate}` : ''}` : '-')}</div></td>
                                                <td style={cellBase} dir="ltr"><div style={cellInner}>{m.visitorId || '-'}</div></td>
                                                <td style={cellBase} dir="ltr"><div style={cellInner}>{m.visitorPhone || '-'}</div></td>
                                                <td style={cellBase}><div style={cellInner}>{m.destination}{m.detailedDestination ? ` - ${m.detailedDestination}` : ''}</div></td>
                                                <td style={cellBase}><div style={cellInner}>{m.purpose || '-'}</div></td>
                                                <td style={cellBase} dir="ltr"><div style={cellInner}>{formatBaghdadTime(m)}</div></td>
                                                <td style={{ ...cellBase, fontWeight: 800 }}><div style={cellInner}>{resolveEntrantWithWorkplace(m)}</div></td>
                                                <td style={cellBase}>
                                                    <div style={cellInner}>
                                                        {m.actionTaken === 'نعم' ? (m.actionTakenBy === 'المراجع (عبر QR)' ? 'منجز (الجهة المعنية)' : 'منجز (المدخل)') : m.actionTaken === 'لا' ? 'غير منجز' : m.actionTaken}
                                                        {m.actionTaken === 'نعم' && m.actionTakenBy && m.actionTakenBy !== 'المراجع (عبر QR)' && ` (بواسطة: ${resolveUserName(m.actionTakenBy)})`}
                                                        {m.actionTaken === 'نعم' && m.actionTakenBy === 'المراجع (عبر QR)' && ` (تأكيد المراجع)`}
                                                    </div>
                                                </td>
                                                <td style={cellBase}><div style={cellInner}>{m.notes || '-'}</div></td>
                                            </tr>
                                        );
                                    })}
                                    {/* صفوف فارغة لتثبيت ارتفاع الجدول ليكون شكل كل الصفحات متطابقاً */}
                                    {Array.from({ length: emptyRowsCount }).map((_, k) => (
                                        <tr key={`empty-${k}`}>
                                            {Array.from({ length: 11 }).map((__, c) => (
                                                <td key={c} style={cellBase}>&nbsp;</td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            {/* تذييل ثابت المساحة؛ التواقيع تظهر في الصفحة الأخيرة فقط */}
                            <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-end', alignItems: 'flex-start', gap: '80px', paddingTop: '28px', paddingLeft: '80px', flexWrap: 'wrap' }}>
                                {isLastPage && signers.map((creatorName: string, idx: number) => (
                                    <div key={idx} style={{ textAlign: 'center', fontWeight: 800, fontSize: '20px', minWidth: '150px' }}>
                                        <div style={{ marginBottom: '24px' }}>{creatorName}</div>
                                        <div dir="ltr">{new Date().toLocaleDateString('ar-IQ')}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>

            {editInquiry && (
                <BasicModal title="تعديل السجل" icon={<PenTool className="w-5 h-5 text-teal-400"/>} onClose={() => setEditInquiry(null)} onSubmit={handleEditSubmit} btnColor="teal">
                    <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">اسم المراجع *</label>
                        <SmartInput name="visitorName" required defaultValue={editInquiry.visitorName} placeholder="اسم المراجع" className="w-full h-11 rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 px-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30" options={Array.from(new Set(inquiries.map(i => i.visitorName)))} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">رقم الكتاب (اختياري)</label>
                            <SmartInput 
                                name="bookNumber" 
                                defaultValue={editInquiry?.bookNumber || (editInquiry?.bookNumberDate && !editInquiry.bookNumberDate.includes(' في ') ? editInquiry.bookNumberDate : (editInquiry?.bookNumberDate ? editInquiry.bookNumberDate.split(' في ')[0] : ''))} 
                                placeholder="مثال: 1234 أو ك/55" 
                                className="w-full h-11 rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 px-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30" 
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">تاريخ الكتاب (اختياري)</label>
                            <SmartInput 
                                name="bookDate" 
                                defaultValue={editInquiry?.bookDate || (editInquiry?.bookNumberDate && editInquiry.bookNumberDate.includes(' في ') ? editInquiry.bookNumberDate.split(' في ')[1] : '')} 
                                placeholder="مثال: 2026/10/15" 
                                className="w-full h-11 rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 px-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30" 
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                        <div className="sm:col-span-2">
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">نوع الهوية *</label>
                            <select name="visitorIdType" required defaultValue={editInquiry.visitorIdType || ''} className="w-full h-11 rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 px-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 cursor-pointer">
                                <option value="" disabled>اختر نوع الهوية...</option>
                                <option value="هوية موحدة">هوية موحدة</option>
                                <option value="جنسية">جنسية</option>
                                <option value="بطاقة السكن">بطاقة السكن</option>
                                <option value="اجازة سوق">اجازة سوق</option>
                                <option value="جواز سفر">جواز سفر</option>
                                <option value="هوية الناخب">هوية الناخب</option>
                                <option value="أخرى">أخرى</option>
                            </select>
                        </div>
                        <div className="sm:col-span-3">
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">رقم الهوية</label>
                            <SmartInput name="visitorId" numericOnly defaultValue={editInquiry.visitorId || ''} placeholder="رقم الهوية (اختياري)" className="w-full h-11 rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 px-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30" options={Array.from(new Set(inquiries.map(i => i.visitorId)))} />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">رقم الهاتف (11 رقم) *</label>
                        <SmartInput name="visitorPhone" required numericOnly maxLength={11} minLength={11} type="tel" defaultValue={editInquiry.visitorPhone} placeholder="رقم الهاتف" className="w-full h-11 rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 px-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30" dir="ltr" options={Array.from(new Set(inquiries.map(i => i.visitorPhone)))} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">الجهة المقصودة *</label>
                            {isExternal && userEntities.length > 1 ? (
                                <div>
                                    <select 
                                        name="destination" 
                                        required 
                                        defaultValue={editInquiry.destination || userEntities[0]} 
                                        className="w-full h-11 rounded-xl border border-teal-300 dark:border-teal-700 bg-white dark:bg-[#091810] px-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 cursor-pointer"
                                    >
                                        {userEntities.map(ent => (
                                            <option key={ent} value={ent}>{ent}</option>
                                        ))}
                                    </select>
                                    <p className="text-[10px] text-teal-600 dark:text-teal-400 mt-1 font-bold">
                                        اختر الجهة من بين الجهات المخصصة لك ({userEntities.length} جهات)
                                    </p>
                                </div>
                            ) : isExternal && (userEntities.length === 1 || userEntity) ? (
                                <div>
                                    <input 
                                        type="text" 
                                        readOnly 
                                        value={userEntities[0] || userEntity} 
                                        className="w-full h-11 rounded-xl border border-teal-300 dark:border-teal-700 bg-teal-50/70 dark:bg-teal-950/40 px-3.5 text-xs sm:text-sm font-black text-teal-800 dark:text-teal-200 cursor-not-allowed select-none" 
                                    />
                                    <input type="hidden" name="destination" value={userEntities[0] || userEntity} />
                                </div>
                            ) : (
                                <select name="destination" required defaultValue={editInquiry.destination || ''} className="w-full h-11 rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 px-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 cursor-pointer">
                                    <option value="" disabled>اختر الجهة المقصودة...</option>
                                    <option value="هيأة الشؤون القانونية">هيأة الشؤون القانونية</option>
                                    <option value="هيأة الشؤون المالية">هيأة الشؤون المالية</option>
                                    <option value="هيأة التجهيز">هيأة التجهيز</option>
                                    <option value="هيأة الدراسات">هيأة الدراسات</option>
                                    <option value="هيأة ادارة وتنمية البشرية">هيأة ادارة وتنمية البشرية</option>
                                    <option value="هيأة المواد">هيأة المواد</option>
                                    <option value="قسم البحوث المركزي">قسم البحوث المركزي</option>
                                    <option value="قسم البيئة المركزي">قسم البيئة المركزي</option>
                                    <option value="قسم الخدمات">قسم الخدمات</option>
                                    <option value="قسم التنسيق والمتابعة المركزي">قسم التنسيق والمتابعة المركزي</option>
                                    <option value="قسم المطابقة المركزي">قسم المطابقة المركزي</option>
                                    <option value="قسم الاعلام المركزي">قسم الاعلام المركزي</option>
                                    <option value="مكتب المدير العام">مكتب المدير العام</option>
                                    <option value="مكتب المعاون الاول">مكتب المعاون الاول</option>
                                    <option value="مكتب المعاون الثاني">مكتب المعاون الثاني</option>
                                </select>
                            )}
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">الجهة التفصيلية</label>
                            <SmartInput name="detailedDestination" defaultValue={editInquiry.detailedDestination} placeholder="الجهة التفصيلية (قسم / شعبة / وحدة)" className="w-full h-11 rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 px-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30" options={Array.from(new Set(inquiries.map(i => i.detailedDestination)))} />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">الهدف من المراجعة *</label>
                        <textarea name="purpose" required defaultValue={editInquiry.purpose} placeholder="الهدف من المراجعة..." className="w-full rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 resize-none custom-scrollbar" rows={2} />
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">ملاحظات (اختياري)</label>
                        <textarea name="notes" defaultValue={editInquiry.notes} placeholder="ملاحظات (اختياري)..." className="w-full rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 resize-none custom-scrollbar" rows={2} />
                    </div>
                    
                    <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">صورة الهوية (اختياري)</label>
                        {editInquiry.visitorIdImage && (
                            <button onClick={(e) => { e.preventDefault(); setViewImage(editInquiry.visitorIdImage); }} className="text-xs text-indigo-500 hover:underline mb-2 flex items-center gap-1 font-bold"><Eye className="w-3.5 h-3.5"/> عرض الصورة الحالية</button>
                        )}
                        <input type="file" name="visitorIdImage" accept="image/*" className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-black file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 border border-slate-300/70 dark:border-slate-700/80 rounded-xl p-1 bg-white/60 dark:bg-[#091810]/60" />
                    </div>
                    
                    {editInquiry.actionTaken !== 'نعم' && (
                        <div>
                            <label className="block text-xs font-black text-slate-800 dark:text-white mb-1.5">تحديث حالة الإجراء:</label>
                            <div className="flex gap-6 p-3 bg-slate-100/70 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="radio" name="actionTakenInput" value="نعم" defaultChecked={editInquiry.actionTaken === 'نعم'} className="w-4 h-4 text-teal-600 focus:ring-teal-500 border-gray-300" />
                                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">تم الإجراء</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input type="radio" name="actionTakenInput" value="لا" defaultChecked={editInquiry.actionTaken === 'لا'} className="w-4 h-4 text-teal-600 focus:ring-teal-500 border-gray-300" />
                                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">قيد الإجراء</span>
                                </label>
                            </div>
                        </div>
                    )}
                    {editInquiry.actionTaken === 'نعم' && (
                        <input type="hidden" name="actionTakenInput" value="نعم" />
                    )}
                    {isUploadingEdit && <p className="text-xs font-bold text-teal-500 animate-pulse">جاري التعديل ورفع البيانات...</p>}
                </BasicModal>
            )}

            <AnimatePresence>
                {viewQR && (
                    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
                        <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-sm overflow-hidden border border-slate-300/60 dark:border-slate-600/60">
                            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40">
                                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2"><QrCode className="w-5 h-5 text-indigo-500"/> QR Code للمراجع</h3>
                                <button onClick={() => setViewQR(null)} className="text-slate-500 hover:text-rose-400 p-2 hover:bg-slate-700 rounded-xl transition-all"><X className="w-5 h-5" /></button>
                            </div>
                            <div className="p-6 flex flex-col items-center justify-center space-y-4">
                                <p className="text-sm font-bold text-slate-600 dark:text-slate-300 text-center">قم بمسح الرمز التالي بواسطة الهاتف لتتبع المعاملة وإضافة ملاحظات خارجية.</p>
                                <div className="bg-white p-4 rounded-2xl shadow-lg border border-slate-200" id={`qr-container-${viewQR.id}`}>
                                    <QRCodeSVG value={`${window.location.origin}/track/${viewQR.id}`} size={200} level="H" />
                                </div>
                                <p className="text-xs font-black text-slate-500 dark:text-slate-400 text-center w-full break-all" dir="ltr">{`${window.location.origin}/track/${viewQR.id}`}</p>
                                
                                <button onClick={() => {
                                    const svgEl = document.querySelector(`#qr-container-${viewQR.id} svg`);
                                    if (svgEl) {
                                        const svgData = new XMLSerializer().serializeToString(svgEl);
                                        const canvasEl = document.createElement("canvas");
                                        const ctx = canvasEl.getContext("2d");
                                        const img = new Image();
                                        img.onload = async () => {
                                            canvasEl.width = img.width + 40;
                                            canvasEl.height = img.height + 40;
                                            if (ctx) {
                                                ctx.fillStyle = "white";
                                                ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
                                                ctx.drawImage(img, 20, 20);
                                            }
                                            const pngFile = canvasEl.toDataURL("image/png");
                                            
                                            try {
                                                const res = await fetch(pngFile);
                                                const blob = await res.blob();
                                                const file = new File([blob], `QR_${viewQR.visitorName}.png`, { type: 'image/png' });
                                                
                                                if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
                                                    await navigator.share({
                                                        files: [file],
                                                        title: 'مشاركة QR Code',
                                                    });
                                                    return;
                                                }
                                            } catch (err) {
                                                console.error("Web Share API failed", err);
                                            }
                                            
                                            const downloadLink = document.createElement("a");
                                            downloadLink.download = `QR_${viewQR.visitorName}.png`;
                                            downloadLink.href = pngFile;
                                            downloadLink.click();
                                        };
                                        img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgData)));
                                    }
                                }} className="w-full h-12 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-sm flex justify-center items-center gap-2 shadow-lg shadow-indigo-500/30 transition-all mt-4"><Download className="w-4 h-4"/> مشاركة / حفظ الصورة</button>
                                <p className="text-[10px] text-slate-400 text-center">في حال استخدام الآيفون، سيتم فتح نافذة المشاركة لحفظ الصورة أو إرسالها.</p>
                            </div>
                        </div>
                    </div>
                )}

                {viewNotes && (
                    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
                        <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-lg overflow-hidden border border-slate-300/60 dark:border-slate-600/60">
                            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40">
                                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2"><MessageSquare className="w-5 h-5 text-amber-500"/> الملاحظات الخارجية</h3>
                                <div className="flex gap-2">
                                    {!viewNotes.chatClosed && <button onClick={closeChat} className="px-3 py-1 bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white rounded-lg text-xs font-bold transition-all">إغلاق المحادثة</button>}
                                    <button onClick={() => setViewNotes(null)} className="text-slate-500 hover:text-rose-400 p-2 hover:bg-slate-700 rounded-xl transition-all"><X className="w-5 h-5" /></button>
                                </div>
                            </div>
                            <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto custom-scrollbar">
                                {!viewNotes.externalNotes || viewNotes.externalNotes.length === 0 ? (
                                    <div className="text-center p-6 bg-slate-100/50 dark:bg-slate-900/50 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                                        <p className="text-sm font-bold text-slate-500 dark:text-slate-400">لا توجد ملاحظات خارجية حتى الآن لهذه المعاملة.</p>
                                    </div>
                                ) : (
                                    viewNotes.externalNotes.map((note: any, index: number) => (
                                        <div key={index} className={`p-4 rounded-2xl border shadow-sm relative ${note.addedBy === 'المراجع (عبر QR)' ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 ml-8' : 'bg-indigo-50/50 dark:bg-indigo-900/20 border-indigo-100 dark:border-indigo-800/50 mr-8'}`}>
                                            <p className="text-sm font-bold text-slate-700 dark:text-slate-200 leading-relaxed pr-2">{note.text}</p>
                                            <div className="mt-2 text-left flex justify-between items-center">
                                                <span className={`text-[10px] font-bold ${note.addedBy === 'المراجع (عبر QR)' ? 'text-slate-500' : 'text-indigo-500'}`}>{note.addedBy || 'غير معروف'}</span>
                                                <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg" dir="ltr">{new Date(note.timestamp).toLocaleString('ar-IQ')}</span>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                            {!(viewNotes.chatClosed || (viewNotes.actionTaken === 'نعم' && viewNotes.actionTakenTimestamp && (Date.now() - viewNotes.actionTakenTimestamp > 24 * 60 * 60 * 1000))) ? (
                                <div className="p-4 border-t border-slate-200/50 dark:border-slate-700/50 bg-white/50 dark:bg-[#0a1c13]/50 flex gap-2">
                                    <input value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="اكتب ردك هنا..." className="flex-1 h-12 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 text-sm font-bold focus:outline-none" onKeyDown={(e) => e.key === 'Enter' && handleReply()} />
                                    <button onClick={handleReply} className="px-6 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-sm flex justify-center items-center gap-2 shadow-lg shadow-indigo-500/30 transition-all"><Send className="w-4 h-4"/></button>
                                </div>
                            ) : (
                                <div className="p-4 border-t border-slate-200/50 dark:border-slate-700/50 bg-slate-50 dark:bg-slate-800 text-center">
                                    <p className="text-xs font-bold text-slate-500 flex items-center justify-center gap-2">
                                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                        {(viewNotes.actionTaken === 'نعم' && viewNotes.actionTakenTimestamp && (Date.now() - viewNotes.actionTakenTimestamp > 24 * 60 * 60 * 1000)) ? 'تم الاجراء ولا يحتاج للمتابعة والمحادثة' : 'تم إغلاق المحادثة'}
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </AnimatePresence>

            {/* Image Viewer Modal */}
            <AnimatePresence>
                {viewImage && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4"
                        onClick={() => setViewImage(null)}
                    >
                        <motion.div
                            initial={{ scale: 0.95 }}
                            animate={{ scale: 1 }}
                            exit={{ scale: 0.95 }}
                            className="relative max-w-4xl w-full max-h-[90vh] flex flex-col items-center justify-center"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <button
                                onClick={() => setViewImage(null)}
                                className="absolute -top-12 right-0 bg-white/10 hover:bg-white/20 text-white rounded-full p-2 backdrop-blur-sm transition-all"
                            >
                                <X className="w-6 h-6" />
                            </button>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={viewImage} alt="صورة الهوية" className="max-w-full max-h-[85vh] object-contain rounded-xl shadow-2xl" />
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

function BasicModal({ title, icon, onClose, onSubmit, btnColor, children }: any) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    // قفل تمرير الصفحة الخلفية عند فتح النافذة لمنع أي انزياح أو مشاكل حدود في الموبايل
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  const formId = `inquiry-modal-form-${String(title || 'default').replace(/\s+/g, '-')}`;

  const getBtnBg = () => {
    switch (btnColor) {
      case 'teal': return 'bg-teal-600 hover:bg-teal-500 shadow-teal-500/30 border-teal-400/40';
      case 'rose': return 'bg-rose-600 hover:bg-rose-500 shadow-rose-500/30 border-rose-400/40';
      case 'emerald': return 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-500/30 border-emerald-400/40';
      default: return 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-500/30 border-indigo-400/40';
    }
  };

  const getBorderColor = () => {
    switch (btnColor) {
      case 'teal': return 'border-teal-500/60 dark:border-teal-400/50';
      case 'rose': return 'border-rose-500/60 dark:border-rose-400/50';
      case 'emerald': return 'border-emerald-500/60 dark:border-emerald-400/50';
      default: return 'border-indigo-500/60 dark:border-indigo-400/50';
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999999] flex flex-col justify-end sm:justify-center items-center bg-black/80 backdrop-blur-md p-0 sm:p-4 overflow-hidden overscroll-contain animate-in fade-in duration-200"
      dir="rtl"
    >
      {/* خلفية معتمة قابلة للنقر للإغلاق */}
      <div 
        className="absolute inset-0 z-0 bg-transparent" 
        onClick={onClose} 
        aria-hidden="true" 
      />

      {/* بطاقة النافذة مع حدود صلبة وتناسب تلقائي كامل للموبايل والشاشات المنقسمة */}
      <div
        className={`relative z-10 bg-white dark:bg-[#0d2117] rounded-t-[2rem] sm:rounded-[2rem] shadow-[0_20px_60px_rgba(0,0,0,0.95)] w-full max-w-lg h-[92dvh] sm:h-auto sm:max-h-[88dvh] flex flex-col overflow-hidden border-t-2 sm:border-2 ${getBorderColor()} ring-1 sm:ring-2 ring-white/10`}
      >
        {/* رأس النافذة - ثابت في الأعلى دائماً مع زر حفظ سريع للموبايل وزر إغلاق */}
        <div className="px-4 py-3 sm:px-6 sm:py-3.5 border-b-2 border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-100 dark:bg-[#091810] shrink-0 gap-2">
          <h3 className="text-sm sm:text-base font-black text-slate-800 dark:text-white flex items-center gap-2 truncate">
            {icon} <span>{title}</span>
          </h3>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              form={formId}
              className={`px-3 py-1.5 sm:px-4 sm:py-1.5 ${getBtnBg()} border text-white font-black rounded-xl shadow-md transition-all text-xs flex items-center gap-1.5 cursor-pointer active:scale-95`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>حفظ</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-rose-500 p-1.5 sm:p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all cursor-pointer"
              title="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* نموذج الإدخال كحاوية تمرير مستقلة - يمنع دفع أزرار الحفظ أو اختفائها */}
        <form
          id={formId}
          onSubmit={onSubmit}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar p-4 sm:p-6 space-y-3 pb-8"
        >
          {children}
        </form>

        {/* شريط الأزرار السفلي - ثابت ومستقل عن التمرير ومرئي 100% دائماً */}
        <div 
          className="px-4 py-3 sm:px-6 sm:py-3.5 border-t-2 border-slate-200 dark:border-slate-800 bg-slate-100/95 dark:bg-[#091810]/95 backdrop-blur-md shrink-0 flex items-center justify-between gap-3 shadow-[0_-10px_25px_rgba(0,0,0,0.25)]"
          style={{
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
          }}
        >
          <button
            type="submit"
            form={formId}
            className={`flex-1 justify-center h-11 px-5 ${getBtnBg()} border text-white font-black rounded-xl shadow-lg transition-all text-xs sm:text-sm flex items-center gap-2 cursor-pointer active:scale-95`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>حفظ السجل والبيانات</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-11 px-5 text-slate-700 dark:text-slate-300 font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/90 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all text-xs sm:text-sm cursor-pointer active:scale-95"
          >
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );

  if (!mounted || typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
}

export default function InquiriesModule({ displayFullName, resolveUserName }: { displayFullName: string, resolveUserName: (s: string) => string }) {
    const { user, profile } = useAuth() as any;
    // كادر شعبة المتابعة المركزية وشعبة الإدارة يرون كل الجهات مع فلتر لجهة معينة (انظر isInquiriesDivisionStaff)
    const meUser = profile || user;
    const isInquiriesStaff = isInquiriesDivisionStaff(meUser);
    const isExternal = isExternalInquiryUser(meUser) && !isInquiriesStaff;
    const userEntity = getUserExternalEntity(profile || user);
    const userEntities = getUserExternalEntities(profile || user);
    const isCoordination = isCoordinationStaff(profile || user);

    const [inquiries, setInquiries] = useState<any[]>([]);
    const lastPublicStatsHashRef = useRef<string>('');
    const [loadError, setLoadError] = useState('');
    const [showInquiryForm, setShowInquiryForm] = useState(false);
    const [inquiryAutofill, setInquiryAutofill] = useState<any>(null);
    const [isUploadingInquiry, setIsUploadingInquiry] = useState(false);
    const [viewQR, setViewQR] = useState<any>(null);

    useEffect(() => {
        // بلا orderBy: قاعدة البيانات كانت تُسقط من النتائج أي سجل لا يحمل حقل timestamp فتختفي سجلات قديمة. الترتيب يتم في الواجهة.
        const unsub = onSnapshot(collection(db, 'admin_inquiries'), (s) => {
            setLoadError('');
            const list = s.docs
                .map(d => ({ ...d.data(), id: d.id }))
                .filter((d: any) => d.isDeleted !== true)
                .sort((a: any, b: any) => inquiryTimeMs(b) - inquiryTimeMs(a));
            setInquiries(list);
            // مزامنة الإحصائيات الإجمالية الرقمية فقط (بدون أي بيانات شخصية) لواجهة /api/public/stats
            if (!isExternal && list.length > 0) {
                const nowMs = Date.now();
                const DELAY_MS = 7 * 24 * 60 * 60 * 1000;
                const byEntityMap = new Map<string, { total: number; completed: number; inProgress: number; delayed: number }>();
                const byDivisionMap = new Map<string, { total: number; completed: number; inProgress: number; delayed: number }>();
                let total = 0;
                let completed = 0;
                let inProgress = 0;
                let delayed = 0;

                list.forEach((item: any) => {
                    total++;
                    const act = String(item.actionTaken || '').trim();
                    const st = String(item.status || '').trim();
                    const isDone = act === 'نعم' || st.includes('منجز') || st.includes('مكتمل') || st.includes('مغلق');
                    const itemMs = inquiryTimeMs(item);
                    const isDelayed = !isDone && (st.includes('متأخر') || (itemMs > 0 && nowMs - itemMs > DELAY_MS));

                    const entityName = String(item.destination || item.entity || item.party || 'غير محدد').trim() || 'غير محدد';
                    const divisionName = String(item.detailedDestination || item.department || item.assignedDivision || 'غير محدد').trim() || 'غير محدد';

                    if (!byEntityMap.has(entityName)) byEntityMap.set(entityName, { total: 0, completed: 0, inProgress: 0, delayed: 0 });
                    if (!byDivisionMap.has(divisionName)) byDivisionMap.set(divisionName, { total: 0, completed: 0, inProgress: 0, delayed: 0 });
                    const eb = byEntityMap.get(entityName)!;
                    const dbucket = byDivisionMap.get(divisionName)!;
                    eb.total++;
                    dbucket.total++;

                    if (isDone) {
                        completed++;
                        eb.completed++;
                        dbucket.completed++;
                    } else if (isDelayed) {
                        delayed++;
                        eb.delayed++;
                        dbucket.delayed++;
                    } else {
                        inProgress++;
                        eb.inProgress++;
                        dbucket.inProgress++;
                    }
                });

                const toBuckets = (m: Map<string, { total: number; completed: number; inProgress: number; delayed: number }>) =>
                    Array.from(m.entries())
                        .map(([name, b]) => ({
                            name,
                            ...b,
                            completionRate: b.total ? Math.round((b.completed / b.total) * 100) : 0,
                        }))
                        .sort((a, b) => b.total - a.total);

                const inquiriesStats = {
                    total,
                    completed,
                    inProgress,
                    delayed,
                    completionRate: total ? Math.round((completed / total) * 100) : 0,
                    byEntity: toBuckets(byEntityMap),
                    byDivision: toBuckets(byDivisionMap),
                };

                const hash = JSON.stringify(inquiriesStats);
                if (hash !== lastPublicStatsHashRef.current) {
                    lastPublicStatsHashRef.current = hash;
                    const nowIso = new Date().toISOString();
                    const todayBaghdad = new Intl.DateTimeFormat('en-CA', {
                        timeZone: 'Asia/Baghdad',
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                    }).format(new Date());
                    setDoc(
                        doc(db, 'system_settings', 'public_stats_summary'),
                        {
                            inquiries: inquiriesStats,
                            inquiriesUpdatedAt: nowIso,
                            updatedAt: nowIso,
                            dailySnapshots: {
                                [todayBaghdad]: {
                                    date: todayBaghdad,
                                    inquiries: inquiriesStats,
                                    inquiriesUpdatedAt: nowIso,
                                    updatedAt: nowIso,
                                },
                            },
                        },
                        { merge: true }
                    ).catch(() => {});

                    // مزامنة ملخص آمن (بدون أرقام هواتف أو ملاحظات خاصة) لرابط الاطلاع المباشر /view/inquiries
                    list.slice(0, 150).forEach((item: any) => {
                        const summary = {
                            trackingCode: String(item.trackingCode || item.code || item.id.slice(0, 8)),
                            number: String(item.bookNumber || item.number || item.refNumber || ''),
                            date: String(item.date || item.bookDate || (typeof item.createdAt === 'string' ? item.createdAt.slice(0, 10) : '')),
                            party: String(item.destination || item.entity || item.party || item.fromEntity || ''),
                            applicantName: String(item.applicantName || item.visitorName || item.name || ''),
                            subject: String(item.purpose || item.subject || item.title || item.summary || ''),
                            department: String(item.detailedDestination || item.department || item.targetDepartment || item.assignedDivision || ''),
                            status: String(item.status || (item.actionTaken === 'نعم' ? 'منجز' : 'قيد المتابعة')),
                            actionTaken: String(item.actionTaken || item.resolution || ''),
                        };
                        setDoc(doc(db, 'developer_chats', 'public_inquiries_view', 'messages', item.id), summary, { merge: true }).catch(() => {});
                    });
                }
            }
        }, (err: any) => {
            console.warn("Firebase Warning:", err?.message);
            // بدل جدول فارغ بصمت: نوضح أن قاعدة البيانات رفضت القراءة
            setLoadError(err?.code === 'permission-denied'
                ? 'قاعدة البيانات رفضت عرض سجلات الاستعلامات لهذا الحساب (لا توجد صلاحية قراءة). راجع مدير النظام.'
                : 'تعذر تحميل سجلات الاستعلامات — تحقق من الاتصال ثم حدّث الصفحة.');
        });
        return () => unsub();
    }, []);

    const handleDelete = async (collectionName: string, id: string) => {
        if (isExternal) {
            globalShowAlert("غير مصرح لك بحذف السجلات.", "error");
            return;
        }
        globalShowConfirm("هل أنت متأكد من حذف هذا العنصر؟", async () => {
            try {
                await deleteDoc(doc(db, collectionName, id));
                await logActivity(user, 'حذف معاملة', 'تم حذف معاملة في قسم المتابعة والاستعلامات');
                globalShowAlert("تم الحذف بنجاح", "success");
            } catch(err) { globalShowAlert("خطأ في الحذف", "error"); }
        });
    };

    const handleAddInquiry = async (e: any) => {
        e.preventDefault();
        const form = e.currentTarget;
        
        const visitorName = form.elements.namedItem('visitorName').value;
        const bookNumber = (form.elements.namedItem('bookNumber') as HTMLInputElement)?.value?.trim() || '';
        const bookDate = (form.elements.namedItem('bookDate') as HTMLInputElement)?.value?.trim() || '';
        const rawBookNumberDate = (form.elements.namedItem('bookNumberDate') as HTMLInputElement)?.value?.trim() || '';

        let bookNumberDate = rawBookNumberDate;
        if (!bookNumberDate) {
            if (bookNumber && bookDate) {
                bookNumberDate = `${bookNumber} في ${bookDate}`;
            } else if (bookNumber) {
                bookNumberDate = bookNumber;
            } else if (bookDate) {
                bookNumberDate = bookDate;
            }
        }

        const visitorIdType = (form.elements.namedItem('visitorIdType') as HTMLSelectElement)?.value || '';
        const visitorId = (form.elements.namedItem('visitorId') as HTMLInputElement)?.value || '';
        const visitorPhone = (form.elements.namedItem('visitorPhone') as HTMLInputElement)?.value || '';
        const destination = form.elements.namedItem('destination')?.value || (isExternal ? (userEntities[0] || userEntity) : '');
        const detailedDestination = form.elements.namedItem('detailedDestination')?.value || '';
        const purpose = (form.elements.namedItem('purpose') as HTMLTextAreaElement)?.value || '';
        const notes = (form.elements.namedItem('notes') as HTMLTextAreaElement)?.value || '';
        const baghdadTime = new Date().toLocaleString('ar-IQ', { timeZone: 'Asia/Baghdad' });

        const newDocRef = doc(collection(db, 'admin_inquiries'));
        const newId = newDocRef.id;

        const newInq = {
            id: newId,
            visitorName,
            bookNumber,
            bookDate,
            bookNumberDate,
            visitorIdType,
            visitorId,
            visitorPhone,
            destination,
            detailedDestination,
            purpose,
            date: baghdadTime,
            actionTaken: 'لا',
            actionTakenBy: '',
            actionTakenDate: '',
            notes,
            createdBy: displayFullName,
            createdByUid: user?.uid || '',
            createdByWorkplace: profile?.workplace || profile?.department || (isExternal ? (userEntities[0] || userEntity) : 'قسم التنسيق والمتابعة المركزي'),
            createdByEntity: destination || userEntity || '',
            isExternalCreated: !!isExternal,
            hasUnreadNotes: false,
            chatClosed: false,
            history: [],
            timestamp: serverTimestamp()
        };

        // UI Optimistic Update
        setShowInquiryForm(false);
        setInquiryAutofill(null);
        setViewQR(newInq);
        globalShowAlert("تم الحفظ بنجاح وجاري الرفع", "success");

        // Upload in background
        setIsUploadingInquiry(true);
        try {
            let imageUrl = '';
            const rawFile = (form.elements.namedItem('visitorIdImage') as HTMLInputElement)?.files?.[0];
            if (rawFile) {
                imageUrl = await compressImageAsBase64(rawFile);
            } else {
                const oldImage = (form.elements.namedItem('oldVisitorIdImage') as HTMLInputElement)?.value;
                if (oldImage) imageUrl = oldImage;
            }

            try {
                await setDoc(newDocRef, { ...newInq, visitorIdImage: imageUrl });
            } catch (firstErr: any) {
                // صورة الهوية كبيرة جداً (حد قاعدة البيانات 1 ميغابايت): نحفظ المعاملة بدون الصورة بدل ضياعها كلياً
                if (imageUrl) {
                    await setDoc(newDocRef, { ...newInq, visitorIdImage: '', imageTooLarge: true });
                    globalShowAlert("حُفظت المعاملة، لكن صورة الهوية كبيرة جداً فلم تُرفق. صوّرها بدقة أقل ثم أضفها من «تعديل».", "warning");
                } else {
                    throw firstErr;
                }
            }
            await logActivity(user, 'إضافة معاملة', `تمت إضافة معاملة جديدة باسم: ${visitorName}`);
        } catch(err: any) { 
            console.error("Upload error:", err);
            globalShowAlert("فشل حفظ المعاملة، يرجى التحقق من الاتصال ثم إعادة الإدخال", "error"); 
        } finally { setIsUploadingInquiry(false); }
    };

    return (
        <div className="space-y-4">
            {loadError && (
                <div className="rounded-2xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 p-4 text-sm font-black text-rose-700 dark:text-rose-300">
                    {loadError}
                </div>
            )}
            <InquiriesTracker 
                inquiries={inquiries} 
                onAdd={() => setShowInquiryForm(true)} 
                onDelete={(id: string) => handleDelete('admin_inquiries', id)} 
                displayFullName={displayFullName}
                resolveUserName={resolveUserName}
                viewQR={viewQR}
                setViewQR={setViewQR}
                isExternal={isExternal}
                userEntity={userEntity}
                userEntities={userEntities}
                isCoordination={isCoordination}
            />
            <AnimatePresence>
                {showInquiryForm && (
                    <BasicModal title="تسجيل مراجع جديد" icon={<Search className="w-5 h-5 text-indigo-400"/>} onClose={() => setShowInquiryForm(false)} onSubmit={handleAddInquiry} btnColor="indigo">
                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">اسم المراجع *</label>
                            <SmartInput name="visitorName" required defaultValue={inquiryAutofill?.visitorName || ''} placeholder="أدخل اسم المراجع الكامل..." className="w-full h-11 rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 px-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30" options={Array.from(new Set(inquiries.map(i => i.visitorName)))} />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">رقم الكتاب (اختياري)</label>
                                <SmartInput name="bookNumber" defaultValue={inquiryAutofill?.bookNumber || ''} placeholder="مثال: 1234 أو ك/55" className="w-full h-11 rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 px-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">تاريخ الكتاب (اختياري)</label>
                                <SmartInput name="bookDate" defaultValue={inquiryAutofill?.bookDate || ''} placeholder="مثال: 2026/10/15" className="w-full h-11 rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 px-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30" />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                            <div className="sm:col-span-2">
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">نوع الهوية *</label>
                                <select name="visitorIdType" required defaultValue={inquiryAutofill?.visitorIdType || ''} className="w-full h-11 rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 px-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 cursor-pointer">
                                    <option value="" disabled>اختر نوع الهوية...</option>
                                    <option value="هوية موحدة">هوية موحدة</option>
                                    <option value="جنسية">جنسية</option>
                                    <option value="بطاقة السكن">بطاقة السكن</option>
                                    <option value="اجازة سوق">اجازة سوق</option>
                                    <option value="جواز سفر">جواز سفر</option>
                                    <option value="هوية الناخب">هوية الناخب</option>
                                    <option value="أخرى">أخرى</option>
                                </select>
                            </div>
                            <div className="sm:col-span-3">
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">رقم الهوية *</label>
                                <SmartInput name="visitorId" numericOnly required defaultValue={inquiryAutofill?.visitorId || ''} placeholder="رقم الهوية" className="w-full h-11 rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 px-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30" options={Array.from(new Set(inquiries.map(i => i.visitorId)))} />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">رقم الهاتف (11 رقم) *</label>
                            <SmartInput name="visitorPhone" defaultValue={inquiryAutofill?.visitorPhone || ''} numericOnly maxLength={11} minLength={11} required type="tel" placeholder="مثال: 07701234567" className="w-full h-11 rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 px-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30" dir="ltr" options={Array.from(new Set(inquiries.map(i => i.visitorPhone)))} />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">الجهة المقصودة *</label>
                                {isExternal && userEntities.length > 1 ? (
                                    <div>
                                        <select 
                                            name="destination" 
                                            required 
                                            defaultValue={inquiryAutofill?.destination || userEntities[0]} 
                                            className="w-full h-11 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-[#091810] px-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 cursor-pointer"
                                        >
                                            {userEntities.map(ent => (
                                                <option key={ent} value={ent}>{ent}</option>
                                            ))}
                                        </select>
                                        <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold mt-1 block">
                                            اختر إحدى الجهات المصرح لك بمتابعتها ({userEntities.length} جهات)
                                        </span>
                                    </div>
                                ) : isExternal && (userEntities.length === 1 || userEntity) ? (
                                    <div>
                                        <div className="flex items-center gap-2 h-11 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/40 px-3.5 text-xs sm:text-sm font-black text-indigo-900 dark:text-indigo-200">
                                            <Building className="w-4 h-4 text-indigo-500" />
                                            <span>{userEntities[0] || userEntity}</span>
                                        </div>
                                        <input type="hidden" name="destination" value={userEntities[0] || userEntity} />
                                    </div>
                                ) : (
                                    <select name="destination" required defaultValue={inquiryAutofill?.destination || ''} className="w-full h-11 rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 px-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 cursor-pointer">
                                        <option value="" disabled>اختر الجهة...</option>
                                        <option value="هيأة الشؤون القانونية">هيأة الشؤون القانونية</option>
                                        <option value="هيأة الشؤون المالية">هيأة الشؤون المالية</option>
                                        <option value="هيأة التجهيز">هيأة التجهيز</option>
                                        <option value="هيأة الدراسات">هيأة الدراسات</option>
                                        <option value="هيأة ادارة وتنمية البشرية">هيأة ادارة وتنمية البشرية</option>
                                        <option value="هيأة المواد">هيأة المواد</option>
                                        <option value="قسم البحوث المركزي">قسم البحوث المركزي</option>
                                        <option value="قسم البيئة المركزي">قسم البيئة المركزي</option>
                                        <option value="قسم الخدمات">قسم الخدمات</option>
                                        <option value="قسم التنسيق والمتابعة المركزي">قسم التنسيق والمتابعة المركزي</option>
                                        <option value="قسم المطابقة المركزي">قسم المطابقة المركزي</option>
                                        <option value="قسم الاعلام المركزي">قسم الاعلام المركزي</option>
                                        <option value="مكتب المدير العام">مكتب المدير العام</option>
                                        <option value="مكتب المعاون الاول">مكتب المعاون الاول</option>
                                        <option value="مكتب المعاون الثاني">مكتب المعاون الثاني</option>
                                    </select>
                                )}
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">الجهة التفصيلية</label>
                                <SmartInput name="detailedDestination" placeholder="الجهة التفصيلية (قسم / شعبة / وحدة)" className="w-full h-11 rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 px-3.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30" options={Array.from(new Set(inquiries.map(i => i.detailedDestination)))} />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">الغرض من المراجعة *</label>
                            <textarea name="purpose" required placeholder="بيان الغرض من المراجعة..." className="w-full rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 custom-scrollbar resize-none" rows={2}></textarea>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">ملاحظات (اختياري)</label>
                            <textarea name="notes" placeholder="ملاحظات إضافية إن وجدت..." className="w-full rounded-xl border border-slate-300/70 dark:border-slate-700/80 bg-white/90 dark:bg-[#091810]/90 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 custom-scrollbar resize-none" rows={2}></textarea>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">صورة الهوية (اختياري)</label>
                            <input type="file" name="visitorIdImage" accept="image/*" className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 dark:file:bg-indigo-900/30 dark:file:text-indigo-400 border border-slate-300/70 dark:border-slate-700/80 rounded-xl p-1 bg-white/60 dark:bg-[#091810]/60" />
                        </div>

                        {isUploadingInquiry && <div className="text-center text-indigo-500 font-bold text-xs animate-pulse">جاري الحفظ والرفع...</div>}
                    </BasicModal>
                )}
            </AnimatePresence>
        </div>
    );
}
