"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { logActivityEvent } from '@/lib/activityLog';
import { db } from '@/lib/firebase';
import { collection, doc, onSnapshot, addDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { Users, Plus, Search, FileText, Printer, Trash2, Edit, CheckCircle2, Clock, AlertCircle, Paperclip, X, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';

// --- دوال مساعدة ---
const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);
const formatDateSafe = (date: any) => { 
  if (!date) return '';
  const d = date.toDate ? date.toDate() : new Date(date);
  return d.toLocaleDateString('ar-EG');
};
const getEffectiveStatus = (committee: any) => { 
    if (committee.status === 'منجزة') return 'completed';
    if (!committee.endDate) return 'in-progress';
    const end = new Date(committee.endDate); 
    end.setHours(23, 59, 59, 999); 
    return new Date() > end ? 'delayed' : 'in-progress'; 
};
const calculateEndDate = (adminDate: string, durationMonths: string) => {
    if (!adminDate || !durationMonths) return '';
    const d = new Date(adminDate);
    d.setMonth(d.getMonth() + parseInt(durationMonths));
    return d.toISOString().split('T')[0];
};

export default function CommitteesManager({ user, profile, canEdit }: any) {
  const [committees, setCommittees] = useState<any[]>([]);
  const [selectedCommittee, setSelectedCommittee] = useState<any>(null);
  const [actions, setActions] = useState<any[]>([]);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  
  const [showCommitteeForm, setShowCommitteeForm] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  
  const [showActionForm, setShowActionForm] = useState(false);
  // جلب اللجان
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'committees'), (s) => {
        const data = s.docs.map(d => ({ id: d.id, ...d.data() }));
        // ترتيب تنازلي حسب تاريخ الأمر
        data.sort((a: any, b: any) => new Date(b.adminOrderDate).getTime() - new Date(a.adminOrderDate).getTime());
        setCommittees(data);
    });
    return () => unsub();
  }, []);

  // جلب إجراءات اللجنة المحددة
  useEffect(() => {
    if (!selectedCommittee) return;
    const unsub = onSnapshot(collection(db, `committees/${selectedCommittee.id}/actions`), (s) => {
      const acts = s.docs.map(d => ({ id: d.id, ...d.data() } as any)); 
      acts.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()); 
      setActions(acts);
    });
    return () => unsub();
  }, [selectedCommittee]);

  const filteredCommittees = useMemo(() => safeArray(committees).filter(c => { 
      const matchesSearch = c.name?.includes(searchQuery) || c.adminOrderNumber?.includes(searchQuery) || c.headName?.includes(searchQuery); 
      return matchesSearch && (filterStatus === 'all' || getEffectiveStatus(c) === filterStatus); 
  }), [committees, searchQuery, filterStatus]);

  const handleDeleteCommittee = async (id: string) => {
      globalShowConfirm('هل أنت متأكد من حذف هذه اللجنة؟', async () => {
          await deleteDoc(doc(db, `committees/${id}`));
          setSelectedCommittee(null);
      });
  };

  const printEscape = (value: any) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const handlePrint = () => {
    const htmlRows = filteredCommittees.map((c, i) => `
      <tr>
          <td>${i+1}</td>
          <td><span class="font-bold">${printEscape(c.adminOrderNumber)}</span><br/><span class="text-xs">في ${printEscape(formatDateSafe(c.adminOrderDate))}</span></td>
          <td>${printEscape(c.headName)}</td>
          <td>${printEscape(c.type || '-')}</td>
          <td style="white-space: pre-wrap; text-align: right;">${printEscape(c.latestAction?.issues || '-')}</td>
          <td>${printEscape(c.latestAction?.issueAdminOrder || '-')}</td>
          <td style="white-space: pre-wrap; text-align: right;">${printEscape(c.latestAction?.latestActions || '-')}</td>
          <td class="font-bold">${printEscape(c.latestAction?.investigationStatus || '-')}</td>
          <td style="white-space: pre-wrap;">${printEscape(c.latestAction?.notes || '-')}</td>
      </tr>
    `).join('');

    const html = `<!doctype html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>الموقف الشهري للجان</title>
  <style>
    @page { size: landscape; margin: 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; direction: rtl; font-family: Arial, Tahoma, sans-serif; color: #000; background: #fff; }
    .header { text-align: center; margin-bottom: 20px; }
    .header h2 { font-size: 24px; font-weight: 900; margin-bottom: 8px; }
    .header h3 { font-size: 20px; font-weight: bold; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid black !important; padding: 6px; text-align: center; vertical-align: middle; word-wrap: break-word; }
    th { background-color: #e5e7eb !important; font-weight: bold; }
    .font-bold { font-weight: bold; }
    .text-xs { font-size: 10px; }
  </style>
</head>
<body>
  <div class="header">
    <h2>وزارة النفط - شركة توزيع المنتجات النفطية</h2>
    <h3>الموقف الشهري للجان (التحقيقية والدائمية)</h3>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:3%">ت</th>
        <th style="width:12%">رقم الامر وتاريخه</th>
        <th style="width:15%">رئيس اللجنة ومقر عمله</th>
        <th style="width:8%">النوع</th>
        <th style="width:20%">القضايا</th>
        <th style="width:12%">امر القضايا</th>
        <th style="width:15%">اخر الاجراءات</th>
        <th style="width:7%">الحالة</th>
        <th style="width:8%">الملاحظات</th>
      </tr>
    </thead>
    <tbody>
      ${htmlRows}
    </tbody>
  </table>
  <script>
    (function(){
      var done = false;
      function doPrint() { if(done) return; done = true; window.print(); }
      if(document.readyState === 'complete') { doPrint(); } else { window.onload = doPrint; }
      window.onafterprint = function() { window.close(); };
    })();
  </script>
</body>
</html>`;

    const w = window.open('', '_blank', 'noopener,noreferrer,width=1280,height=900');
    if (!w) return window.print(); // fallback
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  return (
    <div className="space-y-6 w-full relative">
      

      {/* --- عرض تفاصيل اللجنة المحددة (Details View) --- */}
      {selectedCommittee ? (
         <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="bg-slate-50/60 dark:bg-slate-800/60 backdrop-blur-xl p-8 rounded-[2rem] border border-slate-300/60 dark:border-slate-600/60 shadow-2xl">
            <div className="flex justify-between items-start mb-8 border-b border-slate-200/60 dark:border-slate-700/60 pb-6">
                <div>
                    <h3 className="text-2xl font-black text-slate-800 dark:text-white flex items-center gap-3">
                        <Users className="w-6 h-6 text-cyan-400"/> {selectedCommittee.name}
                    </h3>
                    <p className="text-sm font-bold text-slate-400 mt-2">نوع اللجنة: <span className="text-cyan-300">{selectedCommittee.type}</span> | رئيس اللجنة: <span className="text-slate-800 dark:text-white">{selectedCommittee.headName}</span></p>
                </div>
                <button onClick={() => setSelectedCommittee(null)} className="px-5 py-2.5 bg-slate-700 hover:bg-slate-600 text-slate-800 dark:text-white rounded-xl font-bold flex items-center gap-2 transition-all">
                    <ChevronRight className="w-5 h-5"/> رجوع للقائمة
                </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                <div className="bg-white/50 dark:bg-[#0a1c13]/50 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50"><p className="text-xs text-slate-500 dark:text-slate-400 mb-1">رقم وتاريخ الأمر</p><p className="font-black text-slate-800 dark:text-white">{selectedCommittee.adminOrderNumber} <span className="text-xs font-normal">في</span> {formatDateSafe(selectedCommittee.adminOrderDate)}</p></div>
                <div className="bg-white/50 dark:bg-[#0a1c13]/50 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50"><p className="text-xs text-slate-500 dark:text-slate-400 mb-1">المدة</p><p className="font-black text-slate-800 dark:text-white">{selectedCommittee.duration} شهر (تنتهي في {formatDateSafe(selectedCommittee.endDate)})</p></div>
                <div className="bg-white/50 dark:bg-[#0a1c13]/50 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50"><p className="text-xs text-slate-500 dark:text-slate-400 mb-1">حالة اللجنة</p><p className={`font-black ${getEffectiveStatus(selectedCommittee) === 'completed' ? 'text-emerald-400' : getEffectiveStatus(selectedCommittee) === 'delayed' ? 'text-rose-400' : 'text-amber-400'}`}>{getEffectiveStatus(selectedCommittee) === 'completed' ? 'منجزة' : getEffectiveStatus(selectedCommittee) === 'delayed' ? 'متأخرة' : 'قيد الانجاز'}</p></div>
                <div className="bg-white/50 dark:bg-[#0a1c13]/50 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50 overflow-hidden"><p className="text-xs text-slate-500 dark:text-slate-400 mb-1">الأعضاء</p><p className="font-bold text-slate-800 dark:text-white text-xs whitespace-pre-wrap line-clamp-2" title={selectedCommittee.members}>{selectedCommittee.members}</p></div>
            </div>

            <div className="flex justify-between items-center mb-6">
                <h4 className="text-xl font-black text-slate-800 dark:text-white">إجراءات التحقيق والعمل (الجلسات)</h4>
                {canEdit && <button onClick={() => setShowActionForm(true)} className="px-5 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-xl font-black shadow-lg shadow-cyan-500/30 flex items-center gap-2"><Plus className="w-4 h-4"/> إضافة إجراء جديد</button>}
            </div>

            <div className="space-y-4">
                {actions.length === 0 ? (
                    <div className="text-center py-10 bg-white/40 dark:bg-[#0a1c13]/40 rounded-2xl border border-slate-200/50 dark:border-slate-700/50 text-slate-500 font-bold">لا توجد إجراءات أو جلسات مسجلة لهذه اللجنة حتى الآن.</div>
                ) : (
                    actions.map((act, i) => (
                        <div key={i} className="bg-white/60 dark:bg-[#0a1c13]/60 p-6 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-lg relative">
                            <div className="absolute top-0 right-0 w-2 h-full bg-cyan-500 rounded-r-2xl"></div>
                            <div className="grid grid-cols-2 md:grid-cols-2 gap-6">
                                <div>
                                    <h5 className="text-sm font-black text-cyan-400 mb-2 border-b border-slate-200 dark:border-slate-700 pb-1">القضايا (الأمر: {act.issueAdminOrder})</h5>
                                    <p className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">{act.issues}</p>
                                </div>
                                <div>
                                    <h5 className="text-sm font-black text-purple-400 mb-2 border-b border-slate-200 dark:border-slate-700 pb-1">آخر الإجراءات المتخذة</h5>
                                    <ul className="list-disc list-inside text-sm text-slate-200 space-y-1">
                                        {String(act.latestActions).split('\n').map((line, li) => line.trim() ? <li key={li}>{line}</li> : null)}
                                    </ul>
                                </div>
                            </div>
                            <div className="flex justify-between items-center mt-4">
                                <span className={`px-3 py-1 text-xs font-bold rounded-lg border ${act.investigationStatus === 'منجزة' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-amber-500/10 text-amber-400 border-amber-500/30'}`}>{act.investigationStatus}</span>
                                <span className="text-xs font-bold text-slate-500 flex items-center gap-1"><Clock className="w-3 h-3"/> تاريخ الإضافة: {formatDateSafe(act.timestamp)}</span>
                            </div>
                        </div>
                    ))
                )}
            </div>
         </motion.div>
      ) : (
         /* --- عرض القائمة الرئيسية للجان (Table View) --- */
         <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4 bg-white/40 dark:bg-[#0a1c13]/40 p-4 rounded-2xl border border-slate-200/50 dark:border-slate-700/50 mb-6">
                <div><h3 className="text-2xl font-black text-slate-800 dark:text-white">إدارة اللجان والتقارير</h3><p className="text-sm text-slate-400 font-bold mt-1">متابعة اللجان التحقيقية والدائمية والمواقف الخاصة بها</p></div>
                <div className="flex gap-3">
                    <button onClick={handlePrint} className="px-5 py-2.5 bg-slate-700 hover:bg-slate-600 text-slate-800 dark:text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg transition-all">
                        <Printer className="w-4 h-4"/> سحب التقرير الشهري
                    </button>
                    {canEdit && (
                        <button onClick={() => { setIsEditing(false); setShowCommitteeForm(true); }} className="px-5 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-cyan-500/30 transition-all">
                            <Plus className="w-4 h-4"/> إضافة لجنة جديدة
                        </button>
                    )}
                </div>
            </div>

            <div className="bg-slate-50/60 dark:bg-slate-800/60 backdrop-blur-xl p-4 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 flex flex-col md:flex-row gap-4">
                <div className="relative flex-1">
                    <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                    <input placeholder="بحث باسم اللجنة، رئيس اللجنة، رقم الأمر..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full bg-white/80 dark:bg-[#0a1c13]/80 border border-slate-300/60 dark:border-slate-600/60 rounded-xl py-3 pr-12 text-sm font-bold text-slate-800 dark:text-white focus:border-cyan-500 outline-none" />
                </div>
                <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="w-full md:w-48 bg-white/80 dark:bg-[#0a1c13]/80 border border-slate-300/60 dark:border-slate-600/60 rounded-xl py-3 px-4 text-sm font-bold text-slate-800 dark:text-white focus:border-cyan-500 outline-none">
                    <option value="all">جميع الحالات</option>
                    <option value="in-progress">قيد الانجاز</option>
                    <option value="completed">منجزة</option>
                    <option value="delayed">متأخرة</option>
                </select>
            </div>

            <div className="overflow-x-auto custom-scrollbar bg-slate-50/60 dark:bg-slate-800/60 backdrop-blur-xl rounded-[2rem] border border-slate-300/60 dark:border-slate-600/60 shadow-xl">
                <table className="w-full text-right text-sm min-w-[1000px]">
                    <thead className="bg-white/80 dark:bg-[#0a1c13]/80 text-cyan-400">
                        <tr>
                            <th className="p-4 font-black">اسم اللجنة</th>
                            <th className="p-4 font-black">رئيس اللجنة</th>
                            <th className="p-4 font-black">النوع</th>
                            <th className="p-4 font-black">رقم وتاريخ الأمر</th>
                            <th className="p-4 font-black">تاريخ الانتهاء</th>
                            <th className="p-4 font-black text-center">الحالة</th>
                            <th className="p-4 font-black text-center">إدارة</th>
                        </tr>
                    </thead>
                    <tbody className="text-slate-200 font-bold divide-y divide-slate-700/50">
                        {filteredCommittees.length === 0 ? (
                            <tr><td colSpan={7} className="p-10 text-center text-slate-500">لا توجد لجان مسجلة مطابقة للبحث.</td></tr>
                        ) : (
                            filteredCommittees.map((c, i) => (
                                <tr key={c.id} className="hover:bg-slate-700/30 transition-colors">
                                    <td className="p-4 text-slate-800 dark:text-white">{c.name}</td>
                                    <td className="p-4 text-cyan-300">{c.headName}</td>
                                    <td className="p-4 text-slate-400">{c.type || '-'}</td>
                                    <td className="p-4 text-slate-300">{c.adminOrderNumber} <span className="text-xs text-slate-500">في {formatDateSafe(c.adminOrderDate)}</span></td>
                                    <td className="p-4 text-slate-300">{formatDateSafe(c.endDate)}</td>
                                    <td className="p-4 text-center">
                                        <span className={`px-3 py-1.5 rounded-full text-[11px] font-black border flex items-center justify-center gap-1 ${
                                            getEffectiveStatus(c) === 'completed' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50' : 
                                            getEffectiveStatus(c) === 'delayed' ? 'bg-rose-500/20 text-rose-400 border-rose-500/50' : 
                                            'bg-amber-500/20 text-amber-400 border-amber-500/50'
                                        }`}>
                                            {getEffectiveStatus(c) === 'completed' ? 'منجزة' : getEffectiveStatus(c) === 'delayed' ? 'متأخرة' : 'قيد الانجاز'}
                                        </span>
                                    </td>
                                    <td className="p-4 text-center flex justify-center gap-2">
                                        <button onClick={() => setSelectedCommittee(c)} className="px-4 py-2 bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-600 hover:text-white rounded-xl transition-all font-black text-xs shadow-sm">عرض الإجراءات</button>
                                        {canEdit && <button onClick={() => handleDeleteCommittee(c.id)} className="p-2 bg-rose-500/10 text-rose-400 border border-rose-500/30 hover:bg-rose-600 hover:text-white rounded-xl transition-all shadow-sm"><Trash2 className="w-4 h-4"/></button>}
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
         </motion.div>
      )}

      {/* --- النوافذ المنبثقة (Forms) --- */}
      <AnimatePresence>
        
        {/* نافذة إضافة/تعديل اللجنة */}
        {showCommitteeForm && (
            <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
               <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_20px_50px_rgb(0,0,0,0.5)] w-full max-w-3xl overflow-hidden border border-slate-300/60 dark:border-slate-600/60">
                  <div className="px-6 py-5 border-b border-slate-200/50 dark:border-slate-700/50 bg-white/60 dark:bg-[#0a1c13]/60 flex justify-between items-center">
                     <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><Users className="w-5 h-5 text-cyan-400"/> {isEditing ? "تعديل بيانات اللجنة" : "إضافة لجنة جديدة"}</h3>
                     <button onClick={() => setShowCommitteeForm(false)} className="p-2 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 rounded-xl transition-all"><X className="w-5 h-5"/></button>
                  </div>
                  
                  {/* استخدمنا نفس الهيكلة بالضبط من الملف القديم */}
                  <form onSubmit={async (e:any) => {
                      e.preventDefault();
                      const form = e.target;
                      const payload = {
                          name: form.name.value, headName: form.headName.value, type: form.type.value,
                          adminOrderNumber: form.adminOrderNumber.value, adminOrderDate: form.adminOrderDate.value,
                          duration: form.duration.value, status: form.status.value,
                          members: form.members.value, description: form.description.value,
                          endDate: calculateEndDate(form.adminOrderDate.value, form.duration.value),
                          timestamp: new Date().toISOString()
                      };
                      
                      try {
                          if (isEditing) {
                              await updateDoc(doc(db, 'committees', selectedCommittee.id), payload);
                              logActivityEvent({ action: 'تعديل لجنة', module: 'اللجان', details: String((payload as any).name || (payload as any).subject || selectedCommittee.id) });
                              setShowCommitteeForm(false);
                              globalShowAlert(
                                  `تم إرسال وحفظ تعديل بيانات اللجنة (${payload.name}) وتم الاعتماد عليها رسمياً في قاعدة البيانات المركزية.`,
                                  'success',
                                  'تم تحديث بيانات اللجنة وتم الاعتماد عليها رسمياً'
                              );
                          } else {
                              await addDoc(collection(db, 'committees'), payload);
                              logActivityEvent({ action: 'إضافة لجنة', module: 'اللجان', details: String((payload as any).name || (payload as any).subject || '') });
                              setShowCommitteeForm(false);
                              globalShowAlert(
                                  `تم إرسال وحفظ اللجنة الجديدة (${payload.name}) وتم الاعتماد عليها رسمياً في قاعدة البيانات المركزية.`,
                                  'success',
                                  'تم إرسال اللجنة وتم الاعتماد عليها رسمياً'
                              );
                          }
                      } catch (err: any) {
                          console.error(err);
                          globalShowAlert(`تعذر حفظ بيانات اللجنة في قاعدة البيانات: ${err?.message || ''}`, 'error');
                      }
                  }} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto custom-scrollbar">
                     
                     <div className="grid grid-cols-2 md:grid-cols-2 gap-5">
                        <div className="md:col-span-2">
                           <label className="font-bold text-xs mb-2 block text-slate-400">اسم اللجنة</label>
                           <input name="name" defaultValue={isEditing ? selectedCommittee.name : ''} required className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 shadow-inner" />
                        </div>
                        <div>
                           <label className="font-bold text-xs mb-2 block text-slate-400">رئيس اللجنة ومقر عمله</label>
                           <input name="headName" defaultValue={isEditing ? selectedCommittee.headName : ''} required className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 shadow-inner" />
                        </div>
                        <div>
                           <label className="font-bold text-xs mb-2 block text-slate-400">نوع اللجنة</label>
                           <select name="type" defaultValue={isEditing ? selectedCommittee.type : 'تحقيقية'} className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 shadow-inner">
                              <option value="تحقيقية">تحقيقية</option><option value="دائمية">دائمية</option>
                           </select>
                        </div>
                        <div>
                           <label className="font-bold text-xs mb-2 block text-slate-400">رقم الأمر الإداري</label>
                           <input name="adminOrderNumber" defaultValue={isEditing ? selectedCommittee.adminOrderNumber : ''} required className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 shadow-inner" />
                        </div>
                        <div>
                           <label className="font-bold text-xs mb-2 block text-slate-400">تاريخ الأمر الإداري</label>
                           <input type="date" name="adminOrderDate" defaultValue={isEditing ? selectedCommittee.adminOrderDate : ''} required className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-500 dark:text-slate-400 focus:outline-none focus:border-cyan-500 shadow-inner" />
                        </div>
                        <div>
                           <label className="font-bold text-xs mb-2 block text-slate-400">مدة اللجنة</label>
                           <select name="duration" defaultValue={isEditing ? selectedCommittee.duration : '1'} className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 shadow-inner">
                              <option value="1">شهر</option><option value="2">شهرين</option><option value="3">3 اشهر</option><option value="6">6 اشهر</option><option value="12">سنة</option>
                           </select>
                        </div>
                        <div>
                           <label className="font-bold text-xs mb-2 block text-slate-400">الحالة الأولية</label>
                           <select name="status" defaultValue={isEditing ? selectedCommittee.status : 'in-progress'} className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 shadow-inner">
                              <option value="in-progress">قيد الانجاز</option><option value="completed">منجزة</option><option value="delayed">متأخرة</option>
                           </select>
                        </div>
                        <div className="md:col-span-2">
                           <label className="font-bold text-xs mb-2 block text-slate-400">أعضاء اللجنة</label>
                           <textarea name="members" defaultValue={isEditing ? selectedCommittee.members : ''} required rows={3} className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 shadow-inner custom-scrollbar resize-none"></textarea>
                        </div>
                        <div className="md:col-span-2">
                           <label className="font-bold text-xs mb-2 block text-slate-400">الوصف / ملاحظات إضافية</label>
                           <textarea name="description" defaultValue={isEditing ? selectedCommittee.description : ''} rows={2} className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 shadow-inner custom-scrollbar resize-none"></textarea>
                        </div>
                     </div>
                     <div className="flex justify-end gap-3 mt-6">
                        <button type="button" onClick={() => setShowCommitteeForm(false)} className="px-6 py-3 bg-white/50 dark:bg-[#0a1c13]/50 text-slate-600 dark:text-slate-300 font-bold border border-slate-300 dark:border-slate-600 rounded-2xl hover:bg-slate-700 transition-all">إلغاء</button>
                        <button type="submit" className="px-8 py-3 bg-gradient-to-r from-cyan-600 to-blue-600 text-white font-black rounded-2xl shadow-lg shadow-cyan-500/30 hover:from-cyan-500 hover:to-blue-500 transition-all">حفظ بيانات اللجنة</button>
                     </div>
                  </form>
               </div>
            </div>
        )}

        {/* نافذة إضافة إجراء (جلسة) جديد للجنة */}
        {showActionForm && (
            <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
               <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_20px_50px_rgb(0,0,0,0.5)] w-full max-w-2xl overflow-hidden border border-slate-300/60 dark:border-slate-600/60">
                  <div className="px-6 py-5 border-b border-slate-200/50 dark:border-slate-700/50 bg-white/60 dark:bg-[#0a1c13]/60 flex justify-between items-center">
                     <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-3"><Plus className="w-5 h-5 text-purple-400"/> إضافة إجراء / تحديث للجنة</h3>
                     <button onClick={() => setShowActionForm(false)} className="p-2 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 rounded-xl transition-all"><X className="w-5 h-5"/></button>
                  </div>
                  
                  <form onSubmit={async (e:any) => {
                      e.preventDefault();
                      const form = e.target;
                      const payload = {
                          issues: form.issues.value, issueAdminOrder: form.issueAdminOrder.value,
                          latestActions: form.latestActions.value, investigationStatus: form.investigationStatus.value,
                          notes: form.notes.value, timestamp: new Date().toISOString()
                      };
                      // إضافة في subcollection
                      await addDoc(collection(db, `committees/${selectedCommittee.id}/actions`), payload);
                      // تحديث الـ latestAction في اللجنة الرئيسية للطباعة
                      await updateDoc(doc(db, 'committees', selectedCommittee.id), { latestAction: payload });
                      logActivityEvent({ action: 'إضافة إجراء على لجنة', module: 'اللجان', details: String(selectedCommittee.id) });
                      setShowActionForm(false);
                  }} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto custom-scrollbar">
                     
                     <div className="grid grid-cols-2 gap-5">
                        <div>
                           <label className="font-bold text-xs mb-2 block text-slate-400">القضايا (كل قضية بسطر)</label>
                           <textarea name="issues" required rows={3} placeholder="اكتب القضايا التي تم مناقشتها..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500 shadow-inner custom-scrollbar resize-none"></textarea>
                        </div>
                        <div>
                           <label className="font-bold text-xs mb-2 block text-slate-400">رقم وتاريخ الأمر الإداري للقضايا</label>
                           <input name="issueAdminOrder" required placeholder="مثال: 123 في 10/10/2026" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500 shadow-inner" />
                        </div>
                        <div>
                           <label className="font-bold text-xs mb-2 block text-slate-400">آخر الإجراءات (كل إجراء بسطر)</label>
                           <textarea name="latestActions" required rows={3} placeholder="اكتب ما تم التوصل إليه من قرارات وإجراءات..." className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500 shadow-inner custom-scrollbar resize-none"></textarea>
                        </div>
                        <div>
                           <label className="font-bold text-xs mb-2 block text-slate-400">حالة التحقيق / الإجراء الحالي</label>
                           <select name="investigationStatus" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500 shadow-inner">
                              <option value="قيد الانجاز">قيد الانجاز</option><option value="منجزة">منجزة</option>
                           </select>
                        </div>
                        <div>
                           <label className="font-bold text-xs mb-2 block text-slate-400">الملاحظات</label>
                           <textarea name="notes" rows={2} className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500 shadow-inner custom-scrollbar resize-none"></textarea>
                        </div>
                     </div>
                     <div className="flex justify-end gap-3 mt-6">
                        <button type="button" onClick={() => setShowActionForm(false)} className="px-6 py-3 bg-white/50 dark:bg-[#0a1c13]/50 text-slate-600 dark:text-slate-300 font-bold border border-slate-300 dark:border-slate-600 rounded-2xl hover:bg-slate-700 transition-all">إلغاء</button>
                        <button type="submit" className="px-8 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-black rounded-2xl shadow-lg shadow-purple-500/30 hover:from-purple-500 hover:to-indigo-500 transition-all">حفظ الإجراء وتحديث الموقف</button>
                     </div>
                  </form>
               </div>
            </div>
        )}
      </AnimatePresence>

    </div>
  );
}