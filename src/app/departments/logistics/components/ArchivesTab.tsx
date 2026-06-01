"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, addDoc, updateDoc, serverTimestamp, deleteDoc, doc, query, orderBy } from 'firebase/firestore';
import { Archive, Plus, Trash2, Edit, X, Printer, Paperclip } from 'lucide-react';
import { AnimatePresence } from 'motion/react';

const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);
const formatDateSafe = (dateStr: any) => { if (!dateStr) return '-'; const d = new Date(dateStr); return isNaN(d.getTime()) ? '-' : d.toLocaleDateString('ar-IQ'); };
const safeStringIncludes = (source: any, query: any) => { if (source == null) return false; if (query == null || query === '') return true; return String(source).toLowerCase().includes(String(query).toLowerCase()); };
const getTodaySafe = () => { try { return new Date().toISOString().split('T')[0]; } catch(e) { return '2026-01-01'; } };

export default function ArchivesTab({ dbUser }: any) {
  const [archives, setArchives] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchiveForm, setShowArchiveForm] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [previewFile, setPreviewFile] = useState<string | null>(null);

  const [archSourceInput, setArchSourceInput] = useState('');
  const [archSubjInput, setArchSubjInput] = useState('');

  const canEditArch = dbUser?.role === 'admin' || dbUser?.permissions?.archive === 'edit';

  useEffect(() => {
    const unsub = onSnapshot(query(collection(db, 'archives'), orderBy('incomingBookDate', 'desc')), (s) => setArchives(s.docs.map(d => ({ id: d.id, ...d.data() }))));
    return () => unsub();
  }, []);

  const handleDelete = async (id: string) => { if(window.confirm('هل أنت متأكد من الحذف؟')) await deleteDoc(doc(db, 'archives', id)); };
  
  const printEscape = (value: any) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const handlePrint = () => {
    const reportTitle = `سجل الصادر والوارد`;
    const htmlRows = filteredArchives.map((a, i) => `
      <tr>
         <td>${printEscape(a.serialNumber)}</td>
         <td style="direction: ltr;">${printEscape(a.incomingBookNo)}<br/><span style="font-size: 10px; color: #555;">${printEscape(formatDateSafe(a.incomingBookDate))}</span></td>
         <td style="white-space: pre-wrap; text-align: right;">${printEscape(a.subject)}</td>
         <td>${printEscape(a.incomingSource)}</td>
         <td style="direction: ltr;">${printEscape(a.outgoingBookNo || '-')}<br/><span style="font-size: 10px; color: #555;">${printEscape(formatDateSafe(a.outgoingBookDate))}</span></td>
         <td>
            ملف: ${printEscape(a.saveLocation || '-')}<br/>
            ${a.needsFollowUp ? '<strong style="color: red;">تحتاج متابعة</strong>' : ''}
         </td>
      </tr>
    `).join('');

    const html = `<!doctype html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>${reportTitle}</title>
  <style>
    @page { size: landscape; margin: 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; direction: rtl; font-family: Arial, Tahoma, sans-serif; color: #000; background: #fff; }
    .header { text-align: center; margin-bottom: 20px; }
    .header h2 { font-size: 24px; font-weight: 900; margin-bottom: 8px; }
    .header h3 { font-size: 20px; font-weight: bold; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid black !important; padding: 8px; text-align: center; vertical-align: middle; word-wrap: break-word; }
    th { background-color: #e5e7eb !important; font-weight: bold; }
    .font-bold { font-weight: bold; }
  </style>
</head>
<body>
  <div class="header">
    <h2>قسم التنسيق والمتابعة المركزي - شعبة المتابعة اللوجستية</h2>
    <h3>${reportTitle}</h3>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:5%">ت</th>
        <th style="width:15%">رقم وتاريخ الوارد</th>
        <th style="width:30%">الموضوع</th>
        <th style="width:15%">الجهة الوارد منها</th>
        <th style="width:15%">رقم وتاريخ الصادر</th>
        <th style="width:20%">الحفظ / متابعة</th>
      </tr>
    </thead>
    <tbody>
      ${htmlRows.length ? htmlRows : '<tr><td colspan="6">لا توجد كتب مؤرشفة</td></tr>'}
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
    if (!w) return window.print();
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  const filteredArchives = useMemo(() => safeArray(archives).filter(a => safeStringIncludes(a.subject, searchQuery) || safeStringIncludes(a.incomingBookNo, searchQuery)), [archives, searchQuery]);
  const uniqueSubjects = Array.from(new Set(safeArray(archives).map(r => r.subject))).filter(Boolean);
  const uniqueSources = Array.from(new Set(safeArray(archives).map(r => r.incomingSource))).filter(Boolean);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <datalist id="arch-subj">{uniqueSubjects.map((n: any, i: number) => <option key={i} value={n} />)}</datalist>
      <datalist id="arch-src">{uniqueSources.map((n: any, i: number) => <option key={i} value={n} />)}</datalist>

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4 no-print bg-[#0a0f1c]/60 p-4 rounded-3xl border border-slate-700/50">
         <h3 className="text-xl font-black text-white flex items-center gap-3"><Archive className="w-5 h-5 text-amber-400"/> أرشيف الصادر والوارد</h3>
         <div className="flex gap-2">
            <input type="text" placeholder="بحث..." value={searchQuery} onChange={(e)=>setSearchQuery(e.target.value)} className="bg-slate-800 border border-slate-600 rounded-xl px-3 py-2 text-sm font-bold text-white focus:outline-none focus:border-cyan-500 w-32 sm:w-auto" />
            <button onClick={handlePrint} className="px-5 py-2.5 bg-slate-700 text-white rounded-xl font-black text-sm flex items-center gap-2 hover:bg-slate-600"><Printer className="w-4 h-4"/> طباعة السجل</button>
            {canEditArch && <button onClick={() => { setEditingItem(null); setArchSourceInput(''); setArchSubjInput(''); setShowArchiveForm(true); }} className="px-5 py-2.5 bg-amber-600 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg hover:bg-amber-500"><Plus className="w-4 h-4"/> أرشفة كتاب</button>}
         </div>
      </div>
      
      <div className="overflow-x-auto custom-scrollbar bg-[#0a0f1c]/80 rounded-2xl border border-slate-600/60 shadow-2xl">
         <table className="w-full text-right text-sm min-w-[1200px]">
            <thead><tr className="bg-slate-900 text-amber-400">
               <th className="p-3 border border-slate-700">ت</th>
               <th className="p-3 border border-slate-700">رقم وتاريخ الوارد</th>
               <th className="p-3 border border-slate-700 w-1/4">الموضوع</th>
               <th className="p-3 border border-slate-700">الجهة الوارد منها</th>
               <th className="p-3 border border-slate-700">رقم وتاريخ الصادر</th>
               <th className="p-3 border border-slate-700">الحفظ / متابعة</th>
               <th className="p-3 border border-slate-700">إدارة</th>
            </tr></thead>
            <tbody className="font-bold text-slate-300 divide-y divide-slate-700/50">
               {filteredArchives.length === 0 ? <tr><td colSpan={7} className="p-10 text-center text-slate-500">لا توجد كتب مؤرشفة.</td></tr> : filteredArchives.map((a: any, i: number) => (
                  <tr key={a.id} className="hover:bg-slate-900/50">
                     <td className="p-3 border border-slate-700/50">{a.serialNumber}</td>
                     <td className="p-3 border border-slate-700/50 text-cyan-300">{a.incomingBookNo}<br/><span className="text-xs text-slate-500">{formatDateSafe(a.incomingBookDate)}</span></td>
                     <td className="p-3 border border-slate-700/50 leading-relaxed text-white whitespace-pre-wrap text-xs">{a.subject}</td>
                     <td className="p-3 border border-slate-700/50">{a.incomingSource}</td>
                     <td className="p-3 border border-slate-700/50 text-amber-400">{a.outgoingBookNo || '-'}<br/><span className="text-xs text-slate-500">{formatDateSafe(a.outgoingBookDate)}</span></td>
                     <td className="p-3 border border-slate-700/50">
                        <div className="flex flex-col gap-1 text-xs">
                           <span className="text-slate-400">ملف: {a.saveLocation || '-'}</span>
                           {a.needsFollowUp && <span className="bg-rose-500/20 text-rose-400 px-2 py-0.5 rounded w-fit">تحتاج متابعة</span>}
                        </div>
                     </td>
                     <td className="p-3 border border-slate-700/50 flex gap-2 justify-center">
                         {a.attachmentUrl && <button onClick={() => setPreviewFile(a.attachmentUrl)} className="p-1.5 bg-slate-700 text-white rounded hover:bg-slate-600"><Paperclip className="w-4 h-4"/></button>}
                         {canEditArch && <button onClick={() => { setEditingItem(a); setArchSourceInput(a.incomingSource||''); setArchSubjInput(a.subject||''); setShowArchiveForm(true); }} className="p-1.5 bg-sky-500/20 text-sky-400 rounded hover:bg-sky-500 hover:text-white"><Edit className="w-4 h-4"/></button>}
                         {canEditArch && <button onClick={() => handleDelete(a.id)} className="p-1.5 bg-rose-500/20 text-rose-400 rounded hover:bg-rose-500 hover:text-white"><Trash2 className="w-4 h-4"/></button>}
                     </td>
                  </tr>
               ))}
            </tbody>
         </table>
      </div>

      <AnimatePresence>
         {showArchiveForm && (
            <BasicModal title="الصادر والوارد (الأرشيف)" icon={<Archive/>} color="amber" onClose={() => setShowArchiveForm(false)} onSubmit={async (e:any) => {
               e.preventDefault(); const form = e.target;
               const payload = { serialNumber: form.serialNumber.value, incomingSection: form.incomingSection.value, incomingDate: form.incomingDate.value, incomingSource: form.incomingSource.value, incomingBookNo: form.incomingBookNo.value, incomingBookDate: form.incomingBookDate.value, subject: form.subject.value, notes: form.notes.value, outgoingBookNo: form.outgoingBookNo.value, outgoingBookDate: form.outgoingBookDate.value, outgoingDestination: form.outgoingDestination.value, saveLocation: form.saveLocation.value, needsFollowUp: form.needsFollowUp.checked, isMail: form.isMail.checked, timestamp: serverTimestamp() };
               if(editingItem) await updateDoc(doc(db, 'archives', editingItem.id), payload); else await addDoc(collection(db, 'archives'), payload);
               setShowArchiveForm(false);
            }}>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2 bg-[#0a0f1c]/50 p-4 rounded-xl border border-slate-700"><h4 className="text-amber-400 font-bold mb-3 border-b border-slate-600 pb-1">الوارد</h4><div className="grid grid-cols-2 gap-3">
                     <div><label className="text-[10px] text-slate-400 block mb-1">التسلسل</label><input type="text" name="serialNumber" required defaultValue={editingItem?.serialNumber||''} className="w-full h-10 bg-slate-900 border border-slate-600 rounded px-3 text-white font-bold text-xs outline-none focus:border-amber-500" /></div>
                     <div><label className="text-[10px] text-slate-400 block mb-1">وارد القسم</label><input type="text" name="incomingSection" defaultValue={editingItem?.incomingSection||''} className="w-full h-10 bg-slate-900 border border-slate-600 rounded px-3 text-white font-bold text-xs outline-none focus:border-amber-500" /></div>
                     <div><label className="text-[10px] text-slate-400 block mb-1">تاريخ وارد القسم</label><input type="date" name="incomingDate" defaultValue={editingItem?.incomingDate||getTodaySafe()} className="w-full h-10 bg-slate-900 border border-slate-600 rounded px-3 text-slate-300 font-bold text-xs outline-none focus:border-amber-500" /></div>
                     <div><label className="text-[10px] text-slate-400 block mb-1">الجهة الوارد منها</label><input type="text" name="incomingSource" list={archSourceInput.length > 0 ? "arch-src" : undefined} autoComplete="off" value={archSourceInput} onChange={(e)=>setArchSourceInput(e.target.value)} required className="w-full h-10 bg-slate-900 border border-slate-600 rounded px-3 text-white font-bold text-xs outline-none focus:border-amber-500" /></div>
                     <div><label className="text-[10px] text-slate-400 block mb-1">رقم الكتاب</label><input type="text" name="incomingBookNo" required defaultValue={editingItem?.incomingBookNo||''} className="w-full h-10 bg-slate-900 border border-slate-600 rounded px-3 text-white font-bold text-xs outline-none focus:border-amber-500" /></div>
                     <div><label className="text-[10px] text-slate-400 block mb-1">تاريخ الكتاب</label><input type="date" name="incomingBookDate" required defaultValue={editingItem?.incomingBookDate||getTodaySafe()} className="w-full h-10 bg-slate-900 border border-slate-600 rounded px-3 text-slate-300 font-bold text-xs outline-none focus:border-amber-500" /></div>
                  </div></div>
                  <div className="md:col-span-2"><label className="text-xs text-slate-400 mb-1 block">الموضوع</label><input type="text" name="subject" list={archSubjInput.length > 0 ? "arch-subj" : undefined} autoComplete="off" value={archSubjInput} onChange={(e)=>setArchSubjInput(e.target.value)} required className="w-full h-12 bg-slate-900 border border-slate-700 rounded-xl px-4 text-white font-bold outline-none focus:border-amber-500" /></div>
                  <div className="md:col-span-2 bg-[#0a0f1c]/50 p-4 rounded-xl border border-slate-700"><h4 className="text-emerald-400 font-bold mb-3 border-b border-slate-600 pb-1">الصادر والحفظ</h4><div className="grid grid-cols-2 gap-3">
                     <div><label className="text-[10px] text-slate-400 block mb-1">رقم الصادر</label><input type="text" name="outgoingBookNo" defaultValue={editingItem?.outgoingBookNo||''} className="w-full h-10 bg-slate-900 border border-slate-600 rounded px-3 text-white font-bold text-xs outline-none focus:border-amber-500" /></div>
                     <div><label className="text-[10px] text-slate-400 block mb-1">تاريخ الصادر</label><input type="date" name="outgoingBookDate" defaultValue={editingItem?.outgoingBookDate||''} className="w-full h-10 bg-slate-900 border border-slate-600 rounded px-3 text-slate-300 font-bold text-xs outline-none focus:border-amber-500" /></div>
                     <div><label className="text-[10px] text-slate-400 block mb-1">صادر الى</label><input type="text" name="outgoingDestination" defaultValue={editingItem?.outgoingDestination||''} className="w-full h-10 bg-slate-900 border border-slate-600 rounded px-3 text-white font-bold text-xs outline-none focus:border-amber-500" /></div>
                     <div><label className="text-[10px] text-slate-400 block mb-1">ملف الحفظ</label><input type="text" name="saveLocation" defaultValue={editingItem?.saveLocation||''} className="w-full h-10 bg-slate-900 border border-slate-600 rounded px-3 text-white font-bold text-xs outline-none focus:border-amber-500" /></div>
                  </div></div>
                  <div className="md:col-span-2"><label className="text-xs text-slate-400 mb-1 block">ملاحظات</label><textarea name="notes" defaultValue={editingItem?.notes||''} rows={2} className="w-full bg-slate-900 border border-slate-700 rounded-xl p-4 text-white font-bold outline-none focus:border-amber-500"></textarea></div>
                  <div className="md:col-span-2 flex gap-4"><label className="flex items-center gap-2 text-sm text-cyan-300"><input type="checkbox" name="needsFollowUp" defaultChecked={editingItem?.needsFollowUp||false} className="w-5 h-5" /> يحتاج متابعة</label><label className="flex items-center gap-2 text-sm text-cyan-300"><input type="checkbox" name="isMail" defaultChecked={editingItem?.isMail||false} className="w-5 h-5" /> بريد</label></div>
               </div>
            </BasicModal>
         )}

         {previewFile && (
             <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/90 p-4 no-print">
                 <div className="w-full max-w-4xl bg-slate-800 rounded-2xl p-4 flex flex-col items-end">
                    <button onClick={() => setPreviewFile(null)} className="mb-2 p-2 bg-rose-500 text-white rounded hover:bg-rose-600"><X className="w-5 h-5"/></button>
                    <iframe src={previewFile} className="w-full h-[80vh] rounded bg-white"></iframe>
                 </div>
             </div>
         )}
      </AnimatePresence>
    </div>
  );
}

function BasicModal({ title, icon, color='cyan', onClose, onSubmit, children }: any) {
   return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 no-print">
         <div className="bg-slate-800/90 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-4xl overflow-hidden border border-slate-600/60 flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-700/50 bg-[#0a0f1c]/40 flex justify-between items-center flex-shrink-0"><h3 className="text-xl font-black text-white flex items-center gap-2">{icon} {title}</h3><button type="button" onClick={onClose} className="text-slate-400 hover:text-rose-400 p-2 hover:bg-slate-700 rounded-xl transition-all"><X className="w-5 h-5" /></button></div>
            <form onSubmit={onSubmit} className="p-6 overflow-y-auto custom-scrollbar flex-1">
               {children}
               <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-700/50"><button type="button" onClick={onClose} className="px-6 py-3 text-slate-300 font-bold border border-slate-600 rounded-xl hover:bg-slate-700 transition-all">إلغاء</button><button type="submit" className={`px-8 py-3 bg-${color}-600 text-white font-black rounded-xl shadow-lg hover:bg-${color}-500 transition-all`}>حفظ البيانات</button></div>
            </form>
         </div>
      </div>
   )
}