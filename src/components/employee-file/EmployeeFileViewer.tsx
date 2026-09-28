"use client";

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { db } from '@/lib/firebase';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { BookOpen, AlertCircle, Calendar } from 'lucide-react';
import { motion } from 'motion/react';

export default function EmployeeFileViewer({ type }: { type: 'instructions_circulars' | 'forms' | 'committees' | 'employee_forwarded_mail' | 'courses' | 'bonuses_title' | 'missions' | 'leaves' | 'time_offs' }) {
  const { user } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.uid) return;

    let collectionName = '';
    
    // For Phase 1, we only implement Instructions/Circulars and Forms completely.
    if (type === 'instructions_circulars') {
      // Actually, admin_instructions and admin_circulars are two collections.
      // We will listen to admin_instructions first, then merge circulars in a real implementation.
      // For PoC, let's just use admin_instructions.
      collectionName = 'admin_instructions';
    } else if (type === 'forms') {
      collectionName = 'admin_forms';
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
        const targets = item.targetEmployeeIds || [];
        return item.isGlobal === true || targets.length === 0 || targets.includes(user.uid);
      });
      
      setItems(targetedItems);
      setLoading(false);
    });

    return () => unsub();
  }, [user, type]);

  if (loading) {
    return <div className="text-center p-10 text-slate-500 font-bold">جاري تحميل البيانات...</div>;
  }

  if (type !== 'instructions_circulars' && type !== 'forms') {
    return (
      <div className="bg-white/80 dark:bg-slate-900/80 p-10 rounded-[2rem] border border-slate-200 dark:border-slate-800 text-center shadow-lg">
          <p className="text-xl font-bold text-slate-500 dark:text-slate-400">هذه الواجهة قيد التطوير وفق المعمارية المركزية...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {items.length === 0 ? (
        <div className="bg-white/50 dark:bg-slate-800/50 rounded-2xl p-8 text-center border border-slate-200 dark:border-slate-700">
          <AlertCircle className="w-12 h-12 text-slate-400 mx-auto mb-3" />
          <p className="text-lg font-bold text-slate-600 dark:text-slate-300">لا توجد بيانات مرتبطة بملفك حالياً.</p>
        </div>
      ) : (
        items.map((item, idx) => (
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
                <BookOpen className="w-5 h-5 text-indigo-500" />
                {item.title}
              </h4>
              <span className="text-xs font-bold text-slate-400 bg-slate-100 dark:bg-slate-900 px-3 py-1 rounded-full flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                {item.createdAt?.toDate ? item.createdAt.toDate().toLocaleDateString('ar-IQ') : 'حديث'}
              </span>
            </div>
            
            <p className="text-sm font-bold text-slate-600 dark:text-slate-300 pr-7 mt-3 leading-relaxed whitespace-pre-wrap">
              {item.details || item.description || 'لا توجد تفاصيل إضافية.'}
            </p>
          </motion.div>
        ))
      )}
    </div>
  );
}
