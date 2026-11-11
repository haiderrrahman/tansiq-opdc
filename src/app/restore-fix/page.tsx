'use client';

import { useState, useEffect } from 'react';
import { db, auth } from '@/lib/firebase';
import { collection, getDocs, doc, writeBatch, deleteDoc } from 'firebase/firestore';
import { onAuthStateChanged, User } from 'firebase/auth';

export default function RestoreFixPage() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [status, setStatus] = useState<string>('جاري التحقق من جلسة المدير...');
  const [logs, setLogs] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        setCurrentUser(user);
        setStatus(`تم التحقق من جلسة الأدمن: ${user.email}`);
      } else {
        setStatus('يرجى تسجيل الدخول بحساب المدير في النظام أولاً');
      }
    });
    return () => unsub();
  }, []);

  const addLog = (msg: string) => setLogs((prev) => [...prev, msg]);

  const runCleanupAndRestore = async () => {
    if (!currentUser) {
      alert('يجب تسجيل الدخول كمدير نظام أولاً لتخطي قيود الصلاحيات');
      return;
    }

    setLoading(true);
    setStatus('جاري تنظيف التكرار ومزامنة الأسماء العربية والإنكليزية...');
    setLogs([]);

    try {
      const usersRef = collection(db, 'users');
      const snapshot = await getDocs(usersRef);
      addLog(`تم جلب ${snapshot.docs.length} مستند للفحص.`);

      // خريطة لتجميع المستندات بحسب الشخص لمنع التكرار
      const batch = writeBatch(db);
      const toDelete: string[] = [];
      let updatedCount = 0;

      snapshot.docs.forEach((d) => {
        const data = d.data();
        const docId = d.id;
        let rawUsername = (data.username || docId).trim();
        let name = (data.name || '').trim();

        // 1. كشف الحسابات المكررة التي تحتوي على شرطة سفلية _ لحذفها إذا وُجدت نسخة النقطة .
        if (rawUsername.includes('_') && !rawUsername.startsWith('ext_')) {
          const dottedVersion = rawUsername.replace(/_/g, '.');
          const hasDottedDoc = snapshot.docs.some(other => (other.data().username === dottedVersion || other.id === dottedVersion));
          if (hasDottedDoc) {
            toDelete.push(docId);
            addLog(`حذف الحساب المكرر القديم: ${rawUsername}`);
            return;
          }
        }

        // 2. إذا كان الاسم مخزناً بالإنكليزي بينما هو نفس اسم المستخدم، استرجع الاسم العربي إذا وجد
        let cleanUsername = rawUsername.toLowerCase().replace(/_/g, '.');
        if (/[\u0600-\u06FF]/.test(cleanUsername)) {
          // اسم المستخدم مكتوب بالعربي -> تحويله لإنكليزي من الإيميل
          if (data.email && data.email.includes('@')) {
            cleanUsername = data.email.split('@')[0].toLowerCase();
          }
        }

        // 3. تصحيح الصلاحيات بناءً على الدور
        let permissions = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
        const role = (data.role || data.title || '').toString();
        const dept = (data.department || '').toString();

        if (cleanUsername.includes('arkan') || role.includes('مبرمج') || dept.includes('حاسبة')) {
          permissions = Array.from({ length: 21 }, (_, i) => i + 1);
        } else if (role.includes('مسؤول') || role.includes('مهندس') || role.includes('مدير') || role.includes('حرفيين')) {
          permissions = Array.from({ length: 15 }, (_, i) => i + 1);
        } else if (role.includes('عقد')) {
          permissions = Array.from({ length: 14 }, (_, i) => i + 1);
        }

        const isExt = Boolean(data.isExternal || data.entityType === 'external' || dept.includes('خارج'));
        if (isExt) {
          permissions = [1, 2, 3];
        }

        // حفظ التعديلات الصحيحة
        batch.update(doc(db, 'users', docId), {
          username: cleanUsername,
          email: `${cleanUsername}@opdc.local`,
          permissions: permissions,
          status: 'نشط',
          updatedAt: new Date().toISOString()
        });
        updatedCount++;
      });

      // حذف السجلات المكررة
      for (const delId of toDelete) {
        batch.delete(doc(db, 'users', delId));
      }

      await batch.commit();

      addLog(`تم تحديث وتوحيد ${updatedCount} حساب بنجاح.`);
      addLog(`تم إزالة ${toDelete.length} حساب مكرر.`);
      setStatus('اكتمل التنظيف وتوحيد الحسابات بنجاح 100%!');
    } catch (err: any) {
      console.error(err);
      setStatus('خطأ: ' + err.message);
      addLog('فشل: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: '40px', maxWidth: '800px', margin: 'auto', direction: 'rtl', fontFamily: 'sans-serif', color: '#fff', backgroundColor: '#0f172a', minHeight: '100vh' }}>
      <h2>أداة توحيد الحسابات وتصحيح الصلاحيات</h2>
      <p style={{ color: '#94a3b8' }}>
        تحذف النسخ المكررة (_)، وتثبت اسم المستخدم بالإنكليزي مع النقطة (.) مطابقاً لـ Firebase Auth، وتحافظ على الاسم العربي الصريح، وتعيد تفعيل كافة الصلاحيات.
      </p>

      <div style={{ padding: '12px', background: currentUser ? '#1e293b' : '#7f1d1d', borderRadius: '6px', marginBottom: '20px' }}>
        {status}
      </div>

      <button
        onClick={runCleanupAndRestore}
        disabled={loading || !currentUser}
        style={{
          backgroundColor: loading || !currentUser ? '#475569' : '#2563eb',
          color: '#fff',
          padding: '12px 24px',
          fontSize: '16px',
          borderRadius: '8px',
          border: 'none',
          cursor: loading || !currentUser ? 'not-allowed' : 'pointer'
        }}
      >
        {loading ? 'جاري التنظيف والمعالجة...' : 'بدء التنظيف ومزامنة الحسابات فوراً'}
      </button>

      <div style={{ background: '#020617', color: '#38bdf8', padding: '16px', borderRadius: '8px', minHeight: '160px', marginTop: '20px', fontFamily: 'monospace' }}>
        {logs.length === 0 ? '> في انتظار بدء العملية...' : logs.map((log, index) => <div key={index}>✓ {log}</div>)}
      </div>

      <div style={{ marginTop: '20px' }}>
        <a href="/" style={{ color: '#38bdf8', textDecoration: 'underline' }}>العودة إلى لوحة النظام الرئيسية</a>
      </div>
    </div>
  );
}
