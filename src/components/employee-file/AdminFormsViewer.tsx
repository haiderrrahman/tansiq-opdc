"use client";

import React, { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, onSnapshot, orderBy, where, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { ClipboardList, Users, CheckCircle, Search, AlertCircle, Eye, ChevronLeft, Calendar } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { globalShowAlert } from '@/components/UIProvider';

export default function AdminFormsViewer() {
  const [forms, setForms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedForm, setSelectedForm] = useState<any | null>(null);
  const [responses, setResponses] = useState<any[]>([]);
  const [loadingResponses, setLoadingResponses] = useState(false);
  const [usersMap, setUsersMap] = useState<Record<string, any>>({});

  useEffect(() => {
    // Fetch users for mapping UID to name
    const unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
      const map: Record<string, any> = {};
      snap.docs.forEach(d => {
        map[d.id] = d.data();
      });
      setUsersMap(map);
    });
    const q = query(collection(db, 'admin_forms'), orderBy('createdAt', 'desc'));
    const unsubForms = onSnapshot(q, (snap) => {
      setForms(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
    return () => { unsubForms(); unsubUsers(); };
  }, []);

  useEffect(() => {
    if (!selectedForm) return;
    setLoadingResponses(true);
    const q = query(collection(db, 'employee_form_instances'), where('formId', '==', selectedForm.id));
    const unsub = onSnapshot(q, (snap) => {
      setResponses(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoadingResponses(false);
    });
    return () => unsub();
  }, [selectedForm]);

  const handleReviewResponse = async (instanceId: string) => {
    try {
      await updateDoc(doc(db, 'employee_form_instances', instanceId), {
        status: 'تمت مراجعتها',
        updatedAt: serverTimestamp()
      });
      globalShowAlert('تم تحديث حالة الرد إلى تمت مراجعتها', 'success');
    } catch (e) {
      globalShowAlert('خطأ أثناء تحديث الحالة', 'error');
    }
  };

  if (loading) {
    return <div className="text-center p-10 text-slate-500 font-bold">جاري التحميل...</div>;
  }

  if (selectedForm) {
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => setSelectedForm(null)}
            className="p-2 bg-white dark:bg-slate-800 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shadow-sm"
          >
            <ChevronLeft className="w-5 h-5 text-slate-600 dark:text-slate-300" />
          </button>
          <h2 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-indigo-500" />
            استعراض ردود: {selectedForm.title}
          </h2>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm">
          <h3 className="font-bold text-slate-800 dark:text-white mb-4">الردود المستلمة ({responses.length})</h3>
          
          {loadingResponses ? (
             <div className="text-center p-6 text-slate-500 font-bold">جاري تحميل الردود...</div>
          ) : responses.length === 0 ? (
             <div className="bg-slate-50 dark:bg-slate-900/50 p-6 rounded-xl text-center border border-slate-200 dark:border-slate-800">
               <AlertCircle className="w-8 h-8 text-slate-400 mx-auto mb-2" />
               <p className="text-slate-600 dark:text-slate-400 font-bold">لم يتم استلام أي ردود بعد.</p>
             </div>
          ) : (
            <div className="space-y-4">
              {responses.map((res) => {
                const user = usersMap[res.userId];
                const userName = user ? (user.fullName || user.displayName || res.userId) : res.userId;
                return (
                  <div key={res.id} className="bg-slate-50 dark:bg-slate-900/50 p-5 rounded-xl border border-slate-200 dark:border-slate-700">
                    <div className="flex justify-between items-center mb-3">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-900/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold">
                          {userName.charAt(0)}
                        </div>
                        <span className="font-bold text-slate-800 dark:text-white text-sm">{userName}</span>
                      </div>
                      <span className={`text-xs font-bold px-3 py-1 rounded-full ${res.status === 'تمت مراجعتها' ? 'bg-purple-100 text-purple-700' : 'bg-indigo-100 text-indigo-700'}`}>
                        {res.status}
                      </span>
                    </div>
                    <div className="bg-white dark:bg-[#0a0f1c] p-4 rounded-lg border border-slate-200 dark:border-slate-800 mb-4">
                      <p className="text-sm font-bold text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{res.content}</p>
                    </div>
                    {res.status !== 'تمت مراجعتها' && (
                      <div className="flex justify-end">
                        <button 
                          onClick={() => handleReviewResponse(res.id)}
                          className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl transition-colors text-sm"
                        >
                          <CheckCircle className="w-4 h-4" />
                          تأكيد المراجعة
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </motion.div>
    );
  }

  return (
    <div className="space-y-4">
      {forms.length === 0 ? (
        <div className="bg-white/50 dark:bg-slate-800/50 rounded-2xl p-8 text-center border border-slate-200 dark:border-slate-700">
          <AlertCircle className="w-12 h-12 text-slate-400 mx-auto mb-3" />
          <p className="text-lg font-bold text-slate-600 dark:text-slate-300">لا توجد استمارات حالياً.</p>
        </div>
      ) : (
        forms.map((item, idx) => (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.05 }}
            key={item.id} 
            className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group cursor-pointer"
            onClick={() => setSelectedForm(item)}
          >
            <div className="absolute top-0 right-0 w-1 h-full bg-indigo-500"></div>
            
            <div className="flex justify-between items-start mb-2">
              <h4 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-indigo-500" />
                {item.title}
              </h4>
              <span className="text-xs font-bold text-slate-400 bg-slate-100 dark:bg-slate-900 px-3 py-1 rounded-full flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                {item.createdAt?.toDate ? item.createdAt.toDate().toLocaleDateString('ar-IQ') : 'حديث'}
              </span>
            </div>
            
            <p className="text-sm font-bold text-slate-600 dark:text-slate-300 pr-7 mt-2 mb-4 leading-relaxed whitespace-pre-wrap line-clamp-2">
              {item.details || 'لا توجد تفاصيل.'}
            </p>

            <div className="pr-7 flex gap-2">
              <span className="text-xs font-bold px-3 py-1 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-lg flex items-center gap-1">
                <Users className="w-3 h-3" />
                {item.isGlobal ? 'عامة للجميع' : `مخصصة (${item.targetEmployeeIds?.length || 0} موظفين)`}
              </span>
              <span className="text-xs font-bold px-3 py-1 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg flex items-center gap-1">
                <Eye className="w-3 h-3" />
                عرض الردود
              </span>
            </div>
          </motion.div>
        ))
      )}
    </div>
  );
}
