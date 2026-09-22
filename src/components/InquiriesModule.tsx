
"use client";

import React, { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { collection, addDoc, onSnapshot, query, orderBy, doc, updateDoc, serverTimestamp, deleteDoc, arrayUnion } from 'firebase/firestore';
import { Search, Plus, Trash2, Send, Download, Image as ImageIcon, QrCode, Lock, Edit2, CheckCircle2, MessageCircle, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';

const compressImageAsBase64 = async (file: File, maxWidth = 600, maxHeight = 600, quality = 0.4): Promise<string> => {
    return new Promise((resolve, reject) => {
        const timeoutId = setTimeout(() => reject(new Error("انتهى وقت معالجة الصورة")), 8000);

        try {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = (event) => {
                const img = new Image();
                img.src = event.target?.result as string;
                img.onload = () => {
                    try {
                        const canvas = document.createElement('canvas');
                        let width = img.width;
                        let height = img.height;
                        if (width > height) { if (width > maxWidth) { height *= maxWidth / width; width = maxWidth; } }
                        else { if (height > maxHeight) { width *= maxHeight / height; height = maxHeight; } }
                        canvas.width = width;
                        canvas.height = height;
                        const ctx = canvas.getContext('2d');
                        ctx?.drawImage(img, 0, 0, width, height);
                        const dataUrl = canvas.toDataURL('image/jpeg', quality);
                        clearTimeout(timeoutId);
                        if (dataUrl.length > 900000) {
                            reject(new Error("حجم الصورة كبير جداً. الرجاء اختيار صورة أصغر."));
                        } else {
                            resolve(dataUrl);
                        }
                    } catch (e) {
                        clearTimeout(timeoutId);
                        const result = event.target?.result as string;
                        if (result && result.length > 900000) {
                            reject(new Error("حجم الصورة كبير جداً. الرجاء اختيار صورة أصغر."));
                        } else {
                            resolve(result);
                        }
                    }
                };

function SmartInput({ name, placeholder, defaultValue, type = 'text', options = [], className, required = false, dir, onSelect }: any) {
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
                onChange={(e) => setValue(e.target.value)} 
                onFocus={() => { if(value.trim().length > 0 && filteredOptions.length > 0) setShowSuggestions(true); }}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                autoComplete="off"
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



function InquiriesTracker({ inquiries, onAdd, onDelete, displayFullName, resolveUserName }: { inquiries: any[], onAdd: () => void, onDelete: (id: string) => void, displayFullName: string, resolveUserName: (s: string) => string }) {
    const [filterType, setFilterType] = useState<'all' | 'daily' | 'weekly' | 'monthly' | 'custom'>('all');
    const [statusFilter, setStatusFilter] = useState<'all' | 'نعم' | 'لا'>('all');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [isExporting, setIsExporting] = useState(false);
    const [viewQR, setViewQR] = useState<any>(null);
    const [viewNotes, setViewNotes] = useState<any>(null);
    const [replyText, setReplyText] = useState('');
    const [editInquiry, setEditInquiry] = useState<any>(null);
    const [viewImage, setViewImage] = useState<string | null>(null);
    const [isUploadingEdit, setIsUploadingEdit] = useState(false);
    const [destinationFilter, setDestinationFilter] = useState('all');
    const uniqueDestinations = Array.from(new Set(inquiries.map(item => item.destination))).filter(Boolean);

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

            const updates: any = {
                visitorName: form.elements.namedItem('visitorName').value,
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

    const filteredInquiries = inquiries.filter(item => {
        if (statusFilter !== 'all' && item.actionTaken !== statusFilter) return false;
        if (destinationFilter !== 'all' && item.destination !== destinationFilter) return false;

        if (!item.date) return true;
        const itemDate = new Date(item.date);
        const today = new Date();
        today.setHours(0,0,0,0);
        
        if (filterType === 'daily') {
            const d = new Date(itemDate); d.setHours(0,0,0,0);
            return d.getTime() === today.getTime();
        } else if (filterType === 'weekly') {
            const lastWeek = new Date(today); lastWeek.setDate(today.getDate() - 7);
            return itemDate >= lastWeek && itemDate <= new Date();
        } else if (filterType === 'monthly') {
            const lastMonth = new Date(today); lastMonth.setMonth(today.getMonth() - 1);
            return itemDate >= lastMonth && itemDate <= new Date();
        } else if (filterType === 'custom') {
            if (startDate && endDate) {
                const s = new Date(startDate); const e = new Date(endDate); e.setHours(23,59,59,999);
                return itemDate >= s && itemDate <= e;
            }
            return true;
        }
        return true;
    });

    const exportToPDF = async () => {
        setIsExporting(true);
        try {
            const tableElement = document.getElementById('print-table-container');
            if (!tableElement) return;
            
            tableElement.classList.remove('hidden');
            tableElement.style.display = 'block';
            
            const canvas = await html2canvas(tableElement, { scale: 2, useCORS: true });
            
            tableElement.classList.add('hidden');
            tableElement.style.display = 'none';
            
            const imgData = canvas.toDataURL('image/png');
            
            const pdf = new jsPDF('p', 'mm', 'a4');
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
            
            pdf.addImage(imgData, 'PNG', 0, 10, pdfWidth, pdfHeight);
            pdf.save(`استعلامات_${new Date().toLocaleDateString('en-GB').replace(/\//g, '-')}.pdf`);
        } catch (error) {
            console.error("PDF Export Error", error);
            globalShowAlert("حدث خطأ أثناء تصدير الملف.", "error");
        }
        setIsExporting(false);
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-300 w-full">
            <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><Search className="w-5 h-5 text-indigo-400"/> متابعة الاستعلامات</h3>
                <div className="flex gap-2 flex-wrap">
                    <button onClick={onAdd} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-indigo-500/30"><Plus className="w-4 h-4"/> إضافة سجل</button>
                    <button onClick={exportToPDF} disabled={isExporting} className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/30 disabled:opacity-50"><Download className="w-4 h-4"/> {isExporting ? 'جاري التصدير...' : 'تصدير PDF'}</button>
                </div>
            </div>
            
            <div className="flex flex-col xl:flex-row gap-4 mb-4">
                <div className="flex flex-wrap gap-2 bg-white/60 dark:bg-[#0a0f1c]/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 flex-1">
                    <button onClick={() => setFilterType('all')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${filterType === 'all' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>الكل</button>
                    <button onClick={() => setFilterType('daily')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${filterType === 'daily' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>اليومي</button>
                    <button onClick={() => setFilterType('weekly')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${filterType === 'weekly' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>الأسبوعي</button>
                    <button onClick={() => setFilterType('monthly')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${filterType === 'monthly' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>الشهري</button>
                    <button onClick={() => setFilterType('custom')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${filterType === 'custom' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>مخصص</button>
                    
                    {filterType === 'custom' && (
                        <div className="flex items-center gap-2 ml-4 mt-2 sm:mt-0">
                            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-white outline-none" />
                            <span className="text-slate-500 font-bold text-xs">إلى</span>
                            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-white outline-none" />
                        </div>
                    )}
                </div>

                <div className="flex flex-wrap gap-2 bg-white/60 dark:bg-[#0a0f1c]/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <span className="px-2 py-2 text-xs font-bold text-slate-500 self-center">حالة الإجراء:</span>
                    <button onClick={() => setStatusFilter('all')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${statusFilter === 'all' ? 'bg-indigo-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>الكل</button>
                    <button onClick={() => setStatusFilter('نعم')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${statusFilter === 'نعم' ? 'bg-emerald-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>إجراء كامل</button>
                    <button onClick={() => setStatusFilter('لا')} className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${statusFilter === 'لا' ? 'bg-rose-500 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>غير كامل</button>
                </div>
                
                <div className="flex flex-wrap gap-2 bg-white/60 dark:bg-[#0a0f1c]/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <span className="px-2 py-2 text-xs font-bold text-slate-500 self-center">الجهة:</span>
                    <select value={destinationFilter} onChange={(e) => setDestinationFilter(e.target.value)} className="px-4 py-2 rounded-xl text-xs font-black bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-600 outline-none w-48">
                        <option value="all">الكل</option>
                        {uniqueDestinations.map((dest: any) => <option key={dest} value={dest}>{dest}</option>)}
                    </select>
                </div>
            </div>

            <div id="inquiries-table-container" className="overflow-x-auto custom-scrollbar bg-white dark:bg-[#0a0f1c] rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl p-4">
                <div className="text-center mb-4 hidden print:block" style={{ display: isExporting ? 'block' : 'none' }}>
                    <h2 className="text-xl font-black text-slate-800 dark:text-white">جدول الاستعلامات والمراجعين</h2>
                    <p className="text-sm font-bold text-slate-500 mb-2">وزارة النفط - شركة توزيع المنتجات النفطية</p>
                    <p className="text-sm font-bold text-indigo-500">
                        {filterType === 'all' ? 'جميع السجلات' : filterType === 'daily' ? 'سجلات اليوم' : filterType === 'weekly' ? 'سجلات الأسبوع' : filterType === 'monthly' ? 'سجلات الشهر' : `من ${startDate} إلى ${endDate}`}
                        {statusFilter === 'نعم' ? ' (تم الإجراء)' : statusFilter === 'لا' ? ' (لم يتم الإجراء)' : ''}
                    </p>
                </div>
                <table className="w-full text-right text-sm block lg:table">
                <thead className="hidden lg:table-header-group bg-slate-50/80 dark:bg-slate-800/80 text-indigo-700 dark:text-indigo-400"><tr><th className="p-4 font-black">الاسم</th><th className="p-4 font-black">رقم الهوية</th><th className="p-4 font-black" data-html2canvas-ignore="true">صورة الهوية</th><th className="p-4 font-black">رقم الهاتف</th><th className="p-4 font-black">الجهة</th><th className="p-4 font-black">الهدف من المراجعة</th><th className="p-4 font-black">تاريخ المراجعة</th><th className="p-4 font-black">المدخل</th><th className="p-4 font-black">الإجراء</th><th className="p-4 font-black lg:max-w-[150px]">ملاحظات</th>{!isExporting && <th className="p-4 font-black text-center" data-html2canvas-ignore="true">إدارة</th>}</tr></thead>
                <tbody className="block lg:table-row-group text-slate-600 dark:text-slate-200 font-bold divide-y divide-slate-200 dark:divide-slate-700/50">
                    {filteredInquiries.length === 0 ? (
                        <tr className="block lg:table-row"><td colSpan={10} className="block lg:table-cell p-8 text-center text-slate-400">لا توجد سجلات مطابقة.</td></tr>
                    ) : filteredInquiries.map((m, i) => (
                        <tr key={m.id || i} className="block lg:table-row hover:bg-slate-50/50 dark:hover:bg-slate-800/50 border border-slate-200 dark:border-slate-700 lg:border-none mb-4 lg:mb-0 rounded-2xl lg:rounded-none p-4 lg:p-0 bg-white/40 dark:bg-[#0a0f1c]/40 lg:bg-transparent">
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">الاسم:</span>
                                <div className="font-bold">{m.visitorName}</div>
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
                                {m.date}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-1">المدخل:</span>
                                {m.createdBy ? <div className="text-xs text-indigo-600 dark:text-indigo-400 flex items-center lg:justify-start justify-end gap-1"><User className="w-3 h-3"/> {resolveUserName(m.createdBy)}</div> : '-'}
                            </td>
                            <td className="block lg:table-cell p-3 lg:p-4 border-b border-slate-100 dark:border-slate-800 lg:border-none">
                                <span className="lg:hidden font-black text-indigo-500 block mb-2">الإجراء:</span>
                                <span className={`px-2 py-1 rounded-md text-[10px] ${m.actionTaken === 'نعم' ? 'bg-emerald-500/20 text-emerald-500' : 'bg-rose-500/20 text-rose-500'}`}>{m.actionTaken}</span>
                                {m.actionTaken === 'نعم' && m.actionTakenBy && (
                                    <div className="text-[10px] text-slate-500 mt-2 lg:mt-1 font-bold">بواسطة: {resolveUserName(m.actionTakenBy)}</div>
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
                                    <button onClick={() => onDelete(m.id)} className="p-2 bg-rose-500/20 text-rose-400 rounded-xl hover:bg-rose-600 hover:text-white" title="حذف"><Trash2 className="w-4 h-4"/></button>
                                </div>
                            </td>}
                        </tr>
                    ))}
                </tbody>
                </table>
            </div>

            {/* Hidden Print Container */}
            <div id="print-table-container" className="hidden fixed top-0 left-0 w-[1200px] z-[-50] bg-white text-black p-8" dir="rtl" style={{ fontFamily: "Arial, sans-serif" }}>
                <div className="text-center mb-6 border-b-2 border-black pb-4">
                    <h2 className="text-xl font-bold mb-1">وزارة النفط / شركة توزيع المنتجات النفطية</h2>
                    <h3 className="text-lg font-bold mb-1">قسم التنسيق والمتابعة المركزي</h3>
                    <h3 className="text-lg font-bold mb-1">سجل بالمراجعين في الاستعلامات</h3>
                    <p className="text-md font-bold mt-2">
                        تاريخ ({new Date().toLocaleDateString('ar-IQ')})
                    </p>
                    <p className="text-md font-bold mt-1">
                        للفترة: {filterType === 'all' ? 'جميع السجلات' : filterType === 'daily' ? 'سجلات اليوم' : filterType === 'weekly' ? 'سجلات الأسبوع' : filterType === 'monthly' ? 'سجلات الشهر' : `من ${startDate} إلى ${endDate}`}
                        {statusFilter === 'نعم' ? ' (تم الإجراء)' : statusFilter === 'لا' ? ' (لم يتم الإجراء)' : ''}
                    </p>
                </div>
                <table className="w-full text-right text-sm border-collapse border border-black">
                    <thead className="bg-gray-100">
                        <tr>
                            <th className="p-3 border border-black font-bold">الاسم</th>
                            <th className="p-3 border border-black font-bold">رقم الهوية</th>
                            <th className="p-3 border border-black font-bold">رقم الهاتف</th>
                            <th className="p-3 border border-black font-bold">الجهة</th>
                            <th className="p-3 border border-black font-bold">الهدف من المراجعة</th>
                            <th className="p-3 border border-black font-bold">تاريخ المراجعة</th>
                            <th className="p-3 border border-black font-bold">المدخل</th>
                            <th className="p-3 border border-black font-bold">الإجراء</th>
                            <th className="p-3 border border-black font-bold">ملاحظات</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredInquiries.length === 0 ? (
                            <tr><td colSpan={8} className="p-4 text-center border border-black font-bold">لا توجد سجلات مطابقة.</td></tr>
                        ) : filteredInquiries.map((m, i) => (
                            <tr key={m.id || i}>
                                <td className="p-3 border border-black font-bold">{m.visitorName}</td>
                                <td className="p-3 border border-black font-mono" dir="ltr">{m.visitorId || '-'}</td>
                                <td className="p-3 border border-black font-mono" dir="ltr">{m.visitorPhone || '-'}</td>
                                <td className="p-3 border border-black">{m.destination}{m.detailedDestination ? ` - ${m.detailedDestination}` : ''}</td>
                                <td className="p-3 border border-black">{m.purpose || '-'}</td>
                                <td className="p-3 border border-black" dir="ltr">{m.date}</td>
                                <td className="p-3 border border-black">{resolveUserName(m.createdBy)}</td>
                                <td className="p-3 border border-black">
                                    {m.actionTaken}
                                    {m.actionTaken === 'نعم' && m.actionTakenBy && ` (بواسطة: ${resolveUserName(m.actionTakenBy)})`}
                                </td>
                                <td className="p-3 border border-black">{m.notes || '-'}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {editInquiry && (
                <BasicModal title="تعديل السجل" icon={<PenTool className="w-5 h-5 text-teal-400"/>} onClose={() => setEditInquiry(null)} onSubmit={handleEditSubmit} btnColor="teal">
                   <SmartInput name="visitorName" required defaultValue={editInquiry.visitorName} placeholder="اسم المراجع" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" options={Array.from(new Set(inquiries.map(i => i.visitorName)))} />
                   <div className="flex gap-4 mb-4">
                       <select name="visitorIdType" defaultValue={editInquiry.visitorIdType || 'هوية موحدة'} className="w-1/3 h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none cursor-pointer">
                          <option value="هوية موحدة">هوية موحدة</option>
                          <option value="هوية موظف">هوية موظف</option>
                       </select>
                       <SmartInput name="visitorId" defaultValue={editInquiry.visitorId || ''} placeholder="رقم الهوية (اختياري)" className="flex-1 h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" options={Array.from(new Set(inquiries.map(i => i.visitorId)))} />
                   </div>
                   <SmartInput name="visitorPhone" required type="tel" defaultValue={editInquiry.visitorPhone} placeholder="رقم الهاتف" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" dir="ltr" options={Array.from(new Set(inquiries.map(i => i.visitorPhone)))} />
                   <select name="destination" required defaultValue={editInquiry.destination} className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4 cursor-pointer">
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
                      <option value="مكتب المدير العام">مكتب المدير العام</option>
                      <option value="مكتب المعاون الاول">مكتب المعاون الاول</option>
                      <option value="مكتب المعاون الثاني">مكتب المعاون الثاني</option>
                   </select>
                   <SmartInput name="detailedDestination" defaultValue={editInquiry.detailedDestination} placeholder="الجهة التفصيلية (قسم / شعبة / وحدة)" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" options={Array.from(new Set(inquiries.map(i => i.detailedDestination)))} />
                   <textarea name="purpose" required defaultValue={editInquiry.purpose} placeholder="الهدف من المراجعة" className="w-full h-20 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4 resize-none" />
                   <textarea name="notes" defaultValue={editInquiry.notes} placeholder="ملاحظات (اختياري)" className="w-full h-20 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4 resize-none" />
                   
                   <div className="mb-4">
                       <label className="block text-xs font-bold text-slate-500 mb-1">صورة الهوية (اختياري)</label>
                       {editInquiry.visitorIdImage && (
                           <button onClick={(e) => { e.preventDefault(); setViewImage(editInquiry.visitorIdImage); }} className="text-xs text-indigo-500 hover:underline mb-2 flex items-center gap-1"><Eye className="w-3 h-3"/> عرض الصورة الحالية</button>
                       )}
                       <input type="file" name="visitorIdImage" accept="image/*" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-black file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100" />
                   </div>
                   
                   {editInquiry.actionTaken !== 'نعم' && (
                       <>
                           <label className="block text-sm font-black text-slate-800 dark:text-white mb-2">تحديث حالة الإجراء:</label>
                           <div className="flex gap-6 mb-4 bg-slate-50 dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                               <label className="flex items-center gap-2 cursor-pointer">
                                   <input type="radio" name="actionTakenInput" value="نعم" defaultChecked={editInquiry.actionTaken === 'نعم'} className="w-5 h-5 text-indigo-600 focus:ring-indigo-500 border-gray-300" />
                                   <span className="text-sm font-bold text-slate-700 dark:text-slate-300">تم الإجراء</span>
                               </label>
                               <label className="flex items-center gap-2 cursor-pointer">
                                   <input type="radio" name="actionTakenInput" value="لا" defaultChecked={editInquiry.actionTaken === 'لا'} className="w-5 h-5 text-indigo-600 focus:ring-indigo-500 border-gray-300" />
                                   <span className="text-sm font-bold text-slate-700 dark:text-slate-300">قيد الإجراء</span>
                               </label>
                           </div>
                       </>
                   )}
                   {editInquiry.actionTaken === 'نعم' && (
                       <input type="hidden" name="actionTakenInput" value="نعم" />
                   )}
                   {isUploadingEdit && <p className="text-sm font-bold text-teal-500 mt-2">جاري التعديل ورفع البيانات...</p>}
                </BasicModal>
            )}

            <AnimatePresence>
                {viewQR && (
                    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
                        <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-sm overflow-hidden border border-slate-300/60 dark:border-slate-600/60">
                            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a0f1c]/40">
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
                            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a0f1c]/40">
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
                                <div className="p-4 border-t border-slate-200/50 dark:border-slate-700/50 bg-white/50 dark:bg-[#0a0f1c]/50 flex gap-2">
                                    <input value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="اكتب ردك هنا..." className="flex-1 h-12 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 text-sm font-bold focus:outline-none" onKeyDown={(e) => e.key === 'Enter' && handleReply()} />
                                    <button onClick={handleReply} className="px-6 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-sm flex justify-center items-center gap-2 shadow-lg shadow-indigo-500/30 transition-all"><Send className="w-4 h-4"/></button>
                                </div>
                            ) : (
                                <div className="p-4 border-t border-slate-200/50 dark:border-slate-700/50 bg-slate-50 dark:bg-slate-800 text-center">
                                    <p className="text-xs font-bold text-slate-500 flex items-center justify-center gap-2">
                                        <CheckCircle className="w-4 h-4 text-emerald-500" />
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
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
         <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-md overflow-hidden border border-slate-300/60 dark:border-slate-600/60">
            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a0f1c]/40"><h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">{icon} {title}</h3><button type="button" onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-rose-400 p-2 hover:bg-slate-700 rounded-xl transition-all"><X className="w-5 h-5" /></button></div>
            <form onSubmit={onSubmit} className="p-6">
               {children}
               <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-200/50 dark:border-slate-700/50">
                  <button type="button" onClick={onClose} className="px-5 py-2.5 text-slate-300 font-bold border border-slate-300 dark:border-slate-600 rounded-xl hover:bg-slate-700 transition-all">إلغاء</button>
                  <button type="submit" className={`px-5 py-2.5 bg-${btnColor}-600 text-slate-800 dark:text-white font-black rounded-xl shadow-lg shadow-${btnColor}-500/30 hover:bg-${btnColor}-500 transition-all`}>حفظ البيانات</button>
               </div>
            </form>
         </div>
      </div>
   )
}

function HomeCard({ id, title, icon, bg, borderC }: any) {
  return (
    <Link href={`/departments/admin?tab=${id}`}>
      <div className={`group relative ${bg} backdrop-blur-xl p-5 sm:p-6 rounded-[2rem] border ${borderC} shadow-[0_8px_30px_rgb(0,0,0,0.2)] transition-all duration-300 hover:-translate-y-2 hover:shadow-[0_15px_40px_rgba(6,182,212,0.15)] overflow-hidden text-center flex flex-col items-center h-full`}>
         <div className={`absolute top-0 right-0 w-32 h-32 opacity-0 group-hover:opacity-30 rounded-full blur-3xl transition-opacity duration-500 -translate-y-1/2 translate-x-1/2 bg-white dark:bg-slate-900`}></div>
         <div className="relative z-10 flex flex-col items-center space-y-4">
            <div className="p-4 rounded-2xl bg-white/80 dark:bg-[#0a0f1c]/80 border border-slate-200 dark:border-slate-700 shadow-xl group-hover:scale-110 transition-transform duration-300">{icon}</div>
            <h3 className="text-sm sm:text-base font-black text-slate-800 dark:text-white leading-snug drop-shadow-md">{title}</h3>
         </div>
      </div>
    </Link>
  );
}

export default function AdminPage() {
  return <Suspense fallback={<div className="h-screen bg-slate-50 dark:bg-[#0f172a]" />}><AdminContent /></Suspense>;
}

function MailTrackingDashboard({ mail }: { mail: any[] }) {
    const forwardedMails = mail.filter(m => m.forwardedTo && Array.isArray(m.forwardedTo) && m.forwardedTo.length > 0);
    
    let totalForwards = 0;
    let completedForwards = 0;
    
    forwardedMails.forEach(m => {
        m.forwardedTo.forEach((f: any) => {
            totalForwards++;
            if (f.status === 'منجز') completedForwards++;
        });
    });
    
    const pendingForwards = totalForwards - completedForwards;

    return (
        <div className="space-y-6 animate-in fade-in duration-300 w-full">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><Clock className="w-6 h-6 text-indigo-400"/> لوحة متابعة إنجاز البريد</h3>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-indigo-500/10 flex items-center justify-center"><Send className="w-6 h-6 text-indigo-500"/></div>
                    <div>
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي التحويلات</p>
                        <p className="text-2xl font-black text-slate-800 dark:text-white">{totalForwards}</p>
                    </div>
                </div>
                <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center"><CheckCircle className="w-6 h-6 text-emerald-500"/></div>
                    <div>
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">التحويلات المنجزة</p>
                        <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{completedForwards}</p>
                    </div>
                </div>
                <div className="bg-white/60 dark:bg-[#0a0f1c]/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center"><Clock className="w-6 h-6 text-amber-500"/></div>
                    <div>
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">التحويلات قيد الإنجاز</p>
                        <p className="text-2xl font-black text-amber-600 dark:text-amber-400">{pendingForwards}</p>
                    </div>
                </div>
            </div>

            <div className="overflow-x-auto custom-scrollbar bg-white dark:bg-[#0a0f1c] rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl p-4">
                <table className="w-full text-right text-sm">
                    <thead className="bg-slate-50/80 dark:bg-slate-800/80 text-indigo-700 dark:text-indigo-400">
                        <tr>
                            <th className="p-4 font-black">رقم وتاريخ الكتاب</th>
                            <th className="p-4 font-black">الجهة / الموضوع</th>
                            <th className="p-4 font-black">تفاصيل الإنجاز لدى الشعب</th>
                        </tr>
                    </thead>
                    <tbody className="text-slate-600 dark:text-slate-200 font-bold divide-y divide-slate-200 dark:divide-slate-700/50">
                        {forwardedMails.length === 0 ? (
                            <tr><td colSpan={3} className="p-8 text-center text-slate-400">لا يوجد بريد محول حالياً.</td></tr>
                        ) : forwardedMails.map((m, i) => (
                            <tr key={m.id || i} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 align-top">
                                <td className="p-4">
                                    <div className="font-mono text-indigo-600 dark:text-indigo-400 mb-1">{m.number}</div>
                                    <div className="text-xs text-slate-500">{m.date}</div>
                                </td>
                                <td className="p-4">
                                    <div className="font-black text-slate-800 dark:text-white mb-1">{m.party || '-'}</div>
                                    <div className="text-xs text-slate-500 max-w-[200px] truncate" title={m.subject}>{m.subject}</div>
                                </td>
                                <td className="p-4">
                                    <div className="flex flex-col gap-2">
                                        {m.forwardedTo.map((f: any, idx: number) => {
                                            const deptName = typeof f === 'string' ? f : f.department;
                                            const isCompleted = f.status === 'منجز';
                                            return (
                                                <div key={idx} className={`p-3 rounded-xl border ${isCompleted ? 'bg-emerald-50/50 border-emerald-200 dark:bg-emerald-900/10 dark:border-emerald-800/30' : 'bg-amber-50/50 border-amber-200 dark:bg-amber-900/10 dark:border-amber-800/30'}`}>
                                                    <div className="flex justify-between items-start mb-2">
                                                        <span className="font-black text-sm text-slate-800 dark:text-white">{deptName}</span>
                                                        <span className={`px-2 py-1 rounded-md text-[10px] flex items-center gap-1 ${isCompleted ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/20 text-amber-600 dark:text-amber-400'}`}>
                                                            {isCompleted ? <CheckCircle className="w-3 h-3"/> : <Clock className="w-3 h-3"/>}
                                                            {isCompleted ? 'منجز' : 'قيد الإنجاز'}
                                                        </span>
                                                    </div>
                                                    {isCompleted && (
                                                        <div className="text-xs space-y-1 mt-2 pt-2 border-t border-emerald-200/50 dark:border-emerald-800/50">
                                                            {f.replyNumber && <p className="text-slate-600 dark:text-slate-300"><span className="text-emerald-600 dark:text-emerald-500">كتاب الرد:</span> {f.replyNumber}</p>}
                                                            {f.completionNote && <p className="text-slate-600 dark:text-slate-300"><span className="text-emerald-600 dark:text-emerald-500">الملاحظات:</span> {f.completionNote}</p>}
                                                            {f.completionDate && <p className="text-[10px] text-slate-400 font-mono mt-1">{new Date(f.completionDate).toLocaleString('ar-IQ')}</p>}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

export default function InquiriesModule({ displayFullName, resolveUserName }: { displayFullName: string, resolveUserName: (s: string) => string }) {
    const [inquiries, setInquiries] = useState<any[]>([]);
    const [showInquiryForm, setShowInquiryForm] = useState(false);
    const [inquiryAutofill, setInquiryAutofill] = useState<any>(null);
    const [isUploadingInquiry, setIsUploadingInquiry] = useState(false);

    useEffect(() => {
        const unsub = onSnapshot(query(collection(db, 'admin_inquiries'), orderBy('timestamp', 'desc')), (s) => setInquiries(s.docs.map(d => ({ id: d.id, ...d.data() }))), (err) => console.warn("Firebase Warning:", err.message));
        return () => unsub();
    }, []);

    const handleDelete = async (collectionName: string, id: string) => {
        globalShowConfirm("هل أنت متأكد من حذف هذا العنصر؟", async () => {
            try {
                await deleteDoc(doc(db, collectionName, id));
                globalShowAlert("تم الحذف بنجاح", "success");
            } catch(err) { globalShowAlert("خطأ في الحذف", "error"); }
        });
    };

    const handleAddInquiry = async (e: any) => {
        e.preventDefault();
        setIsUploadingInquiry(true);
        try {
            const form = e.currentTarget;
            let imageUrl = '';
            const rawFile = (form.elements.namedItem('visitorIdImage') as HTMLInputElement)?.files?.[0];
            if (rawFile) {
                imageUrl = await compressImageAsBase64(rawFile);
            } else {
                const oldImage = (form.elements.namedItem('oldVisitorIdImage') as HTMLInputElement)?.value;
                if (oldImage) imageUrl = oldImage;
            }
            const baghdadTime = new Date().toLocaleString('ar-IQ', { timeZone: 'Asia/Baghdad' });

            await addDoc(collection(db, 'admin_inquiries'), {
                visitorName: form.elements.namedItem('visitorName').value,
                visitorIdType: (form.elements.namedItem('visitorIdType') as HTMLSelectElement)?.value || 'هوية موحدة',
                visitorId: (form.elements.namedItem('visitorId') as HTMLInputElement)?.value || '',
                visitorIdImage: imageUrl,
                visitorPhone: (form.elements.namedItem('visitorPhone') as HTMLInputElement)?.value || '',
                destination: form.elements.namedItem('destination').value,
                detailedDestination: form.elements.namedItem('detailedDestination')?.value || '',
                purpose: (form.elements.namedItem('purpose') as HTMLTextAreaElement)?.value || '',
                date: baghdadTime,
                actionTaken: 'لا',
                actionTakenBy: '',
                actionTakenDate: '',
                notes: (form.elements.namedItem('notes') as HTMLTextAreaElement)?.value || '',
                createdBy: displayFullName,
                hasUnreadNotes: false,
                chatClosed: false,
                timestamp: serverTimestamp()
            });
            setShowInquiryForm(false);
        } catch(err: any) { 
            globalShowAlert("خطأ في الإضافة: " + (err?.message || String(err)), "error"); 
        } finally { setIsUploadingInquiry(false); }
    };

    return (
        <div className="space-y-4">
            <InquiriesTracker 
                inquiries={inquiries} 
                onAdd={() => setShowInquiryForm(true)} 
                onDelete={(id: string) => handleDelete('admin_inquiries', id)} 
                displayFullName={displayFullName}
                resolveUserName={resolveUserName}
            />
            <AnimatePresence>
                {showInquiryForm && (
                    <BasicModal title="تسجيل مراجع جديد" icon={<Search className="w-5 h-5 text-indigo-400"/>} onClose={() => setShowInquiryForm(false)} onSubmit={handleAddInquiry} btnColor="indigo">
                    <div className="flex flex-wrap gap-4">
                        <SmartInput name="visitorName" required defaultValue={inquiryAutofill?.visitorName || ''} placeholder="اسم المراجع" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" options={Array.from(new Set(inquiries.map(i => i.visitorName)))} />
                        <div className="flex gap-2 w-full mb-4">
                            <select name="visitorIdType" defaultValue={inquiryAutofill?.visitorIdType || 'هوية موحدة'} className="w-1/3 h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none">
                                <option value="هوية موحدة">هوية موحدة</option>
                                <option value="جنسية">جنسية</option>
                                <option value="جواز سفر">جواز سفر</option>
                                <option value="أخرى">أخرى</option>
                            </select>
                            <SmartInput name="visitorId" defaultValue={inquiryAutofill?.visitorId || ''} placeholder="رقم الهوية (اختياري)" className="flex-1 h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" options={Array.from(new Set(inquiries.map(i => i.visitorId)))} />
                        </div>
                        <div className="w-full mb-4">
                            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-2">صورة الهوية (اختياري)</label>
                            <input type="file" name="visitorIdImage" accept="image/*" className="w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 dark:file:bg-indigo-900/30 dark:file:text-indigo-400" />
                        </div>
                        <SmartInput name="visitorPhone" defaultValue={inquiryAutofill?.visitorPhone || ''} required type="tel" placeholder="رقم الهاتف" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" dir="ltr" options={Array.from(new Set(inquiries.map(i => i.visitorPhone)))} />
                        <select name="destination" required className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4">
                            <option value="">اختر الجهة المقصودة...</option>
                            <option value="المدير العام">المدير العام</option>
                            <option value="المعاونين">المعاونين</option>
                            <option value="الهيئة">الهيئة</option>
                            <option value="القسم">القسم</option>
                        </select>
                        <SmartInput name="detailedDestination" placeholder="الجهة التفصيلية (قسم / شعبة / وحدة)" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-4" options={Array.from(new Set(inquiries.map(i => i.detailedDestination)))} />
                        <textarea name="purpose" placeholder="الغرض من المراجعة" className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none mb-4" rows={3}></textarea>
                    </div>
                    {isUploadingInquiry && <div className="text-center mt-2 text-indigo-500 font-bold text-sm animate-pulse">جاري الحفظ والرفع...</div>}
                    </BasicModal>
                )}
            </AnimatePresence>
        </div>
    );
}
