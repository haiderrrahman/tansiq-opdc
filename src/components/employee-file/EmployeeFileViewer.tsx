"use client";

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { db } from '@/lib/firebase';
import { collection, query, where, onSnapshot, orderBy, doc, setDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { BookOpen, AlertCircle, Calendar, ClipboardList, CheckCircle, Send, Plus, X, Eye, PenTool, Users, GraduationCap, Plane, TrendingUp, Clock, Mail } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { globalShowAlert } from '@/components/UIProvider';

export default function EmployeeFileViewer({ type }: { type: 'instructions_circulars' | 'forms' | 'committees' | 'employee_forwarded_mail' | 'courses' | 'bonuses_title' | 'missions' | 'leaves' | 'time_offs' }) {
  const { user } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [instances, setInstances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [fillForm, setFillForm] = useState<any | null>(null);
  const [formResponse, setFormResponse] = useState('');

  useEffect(() => {
    if (!user?.uid) return;

    let collectionName = '';
    
    // For Phase 1, we only implement Instructions/Circulars and Forms completely.
    if (type === 'instructions_circulars') {
      collectionName = 'admin_instructions';
    } else if (type === 'forms') {
      collectionName = 'admin_forms';
    } else if (type === 'committees') {
      collectionName = 'admin_committees';
    } else if (type === 'courses') {
      collectionName = 'admin_courses';
    } else if (type === 'missions') {
      collectionName = 'admin_missions';
    } else if (type === 'leaves') {
      collectionName = 'admin_leaves';
    } else if (type === 'bonuses_title') {
      collectionName = 'admin_bonuses';
    } else if (type === 'time_offs') {
      collectionName = 'admin_timeoffs';
    } else if (type === 'employee_forwarded_mail') {
      collectionName = 'admin_mail';
    } else {
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, collectionName), 
      orderBy('createdAt', 'desc')
    );

    const unsub = onSnapshot(q, (snap) => {
      const allItems = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      
      // Filter items where user is targeted OR isGlobal is true
      const targetedItems = allItems.filter((item: any) => {
        if (type === 'employee_forwarded_mail') {
            const forwards = item.forwardedTo || [];
            return forwards.includes(user.uid);
        }
        const targets = item.targetEmployeeIds || [];
        return item.isGlobal === true || targets.length === 0 || targets.includes(user.uid);
      });
      
      setItems(targetedItems);
      setLoading(false);
    });

    let unsubInstances = () => {};
    if (type === 'forms') {
      const qInstances = query(collection(db, 'employee_form_instances'), where('userId', '==', user.uid));
      unsubInstances = onSnapshot(qInstances, (snap) => {
        setInstances(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      });
    }

    return () => { unsub(); unsubInstances(); };
  }, [user, type]);

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fillForm || !user?.uid) return;
    try {
      // Find instance
      const instance = instances.find(inst => inst.formId === fillForm.id);
      if (instance) {
        await updateDoc(doc(db, 'employee_form_instances', instance.id), {
           content: formResponse,
           status: 'مرسلة',
           updatedAt: serverTimestamp()
        });
      } else {
        // For global forms that don't have an instance yet
        const newDocRef = doc(collection(db, 'employee_form_instances'));
        await setDoc(newDocRef, {
           formId: fillForm.id,
           userId: user.uid,
           content: formResponse,
           status: 'مرسلة',
           updatedAt: serverTimestamp()
        });
      }
      globalShowAlert('تم إرسال الاستمارة بنجاح!', 'success');
      setFillForm(null);
      setFormResponse('');
    } catch (e) {
      globalShowAlert('حدث خطأ أثناء الإرسال', 'error');
    }
  };

  if (loading) {
    return <div className="text-center p-10 text-slate-500 font-bold">جاري تحميل البيانات...</div>;
  }

  if (type !== 'instructions_circulars' && type !== 'forms' && type !== 'committees' && type !== 'courses' && type !== 'missions' && type !== 'leaves' && type !== 'bonuses_title' && type !== 'time_offs' && type !== 'employee_forwarded_mail') {
    return (
      <div className="bg-white/80 dark:bg-slate-900/80 p-10 rounded-[2rem] border border-slate-200 dark:border-slate-800 text-center shadow-lg">
          <p className="text-xl font-bold text-slate-500 dark:text-slate-400">هذه الواجهة قيد التطوير وفق المعمارية المركزية...</p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-4">
      {items.length === 0 ? (
        <div className="bg-white/50 dark:bg-slate-800/50 rounded-2xl p-8 text-center border border-slate-200 dark:border-slate-700">
          <AlertCircle className="w-12 h-12 text-slate-400 mx-auto mb-3" />
          <p className="text-lg font-bold text-slate-600 dark:text-slate-300">لا توجد بيانات مرتبطة بملفك حالياً.</p>
        </div>
      ) : (
          items.map((item, idx) => {
            const instance = instances.find(inst => inst.formId === item.id);
            const status = instance?.status || 'جديدة';
            const statusColors: any = {
              'جديدة': 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
              'قيد التعبئة': 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
              'مكتملة': 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
              'مرسلة': 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
              'تمت مراجعتها': 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
            };

            return (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
                key={item.id} 
                className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group"
              >
                <div className="absolute top-0 right-0 w-1 h-full bg-indigo-500"></div>
                
                <div className="flex justify-between items-start mb-2">
                  <h4 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                    {type === 'forms' ? <ClipboardList className="w-5 h-5 text-indigo-500" /> : 
                     type === 'committees' ? <Users className="w-5 h-5 text-emerald-500" /> : 
                     type === 'courses' ? <GraduationCap className="w-5 h-5 text-amber-500" /> : 
                     type === 'missions' ? <Plane className="w-5 h-5 text-sky-500" /> : 
                     type === 'leaves' ? <Calendar className="w-5 h-5 text-rose-500" /> : 
                     type === 'bonuses_title' ? <TrendingUp className="w-5 h-5 text-fuchsia-500" /> :
                     type === 'time_offs' ? <Clock className="w-5 h-5 text-teal-500" /> :
                     type === 'employee_forwarded_mail' ? <Mail className="w-5 h-5 text-blue-500" /> :
                     <BookOpen className="w-5 h-5 text-indigo-500" />}
                    {item.title || item.subject}
                  </h4>
                  <div className="flex items-center gap-2">
                    {type === 'forms' && (
                      <span className={`text-xs font-bold px-3 py-1 rounded-full ${statusColors[status]}`}>
                        {status}
                      </span>
                    )}
                    <span className="text-xs font-bold text-slate-400 bg-slate-100 dark:bg-slate-900 px-3 py-1 rounded-full flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {item.createdAt?.toDate ? item.createdAt.toDate().toLocaleDateString('ar-IQ') : 'حديث'}
                    </span>
                  </div>
                </div>
                
                <p className="text-sm font-bold text-slate-600 dark:text-slate-300 pr-7 mt-3 leading-relaxed whitespace-pre-wrap">
                  {item.details || item.description || 'لا توجد تفاصيل إضافية.'}
                </p>

                {type === 'forms' && (
                  <div className="mt-6 flex justify-end">
                    <button
                      onClick={() => {
                        setFillForm(item);
                        setFormResponse(instance?.content || '');
                      }}
                      className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl transition-colors"
                    >
                      {status === 'مرسلة' || status === 'تمت مراجعتها' ? <Eye className="w-4 h-4" /> : <PenTool className="w-4 h-4" />}
                      {status === 'مرسلة' || status === 'تمت مراجعتها' ? 'عرض التعبئة' : 'تعبئة الاستمارة'}
                    </button>
                  </div>
                )}
              </motion.div>
            );
          })
        )}
      </div>

      <AnimatePresence>
        {fillForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-[#0a0f1c] rounded-3xl w-full max-w-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-indigo-50 dark:bg-indigo-500/10">
                <div className="flex items-center gap-3">
                  <ClipboardList className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                  <h2 className="text-xl font-black text-slate-800 dark:text-white">تعبئة: {fillForm.title}</h2>
                </div>
                <button onClick={() => setFillForm(null)} className="p-2 bg-white dark:bg-slate-800 rounded-full hover:bg-red-50 text-slate-400 hover:text-red-500 transition-colors shadow-sm">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">
                <div className="mb-6 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-700">
                  <h3 className="font-bold text-slate-700 dark:text-slate-300 mb-2 text-sm">تفاصيل الاستمارة والمطلوب:</h3>
                  <p className="text-sm font-bold text-slate-600 dark:text-slate-400 whitespace-pre-wrap">{fillForm.details}</p>
                </div>
                <form id="fill-form" onSubmit={handleSubmitForm} className="space-y-4">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">إجابتك / معلوماتك المدخلة</label>
                    <textarea 
                      required 
                      rows={6} 
                      value={formResponse}
                      onChange={(e) => setFormResponse(e.target.value)}
                      placeholder="اكتب هنا..." 
                      className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white dark:bg-[#0a0f1c] p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none"
                    ></textarea>
                  </div>
                </form>
              </div>
              <div className="p-6 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3 bg-slate-50 dark:bg-slate-900/50">
                <button type="button" onClick={() => setFillForm(null)} className="px-6 py-2.5 rounded-xl font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors">إلغاء</button>
                <button type="submit" form="fill-form" className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-xl font-bold transition-all shadow-md hover:shadow-indigo-500/30">
                  <Send className="w-4 h-4" />
                  إرسال الاستمارة
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
