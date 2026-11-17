import { NextRequest, NextResponse } from 'next/server';
import { getServerActor } from '@/lib/serverActor';
import { db } from '@/lib/firebase';
import { collection, getDocs, doc, setDoc, writeBatch } from 'firebase/firestore';

export async function GET(req: NextRequest) {
  const actor = await getServerActor(req);
  if (!actor?.isProgrammer) return NextResponse.json({ ok: false, error: 'مرفوض: للمبرمج فقط' }, { status: 403 });
  try {
    const usersRef = collection(db, 'users');
    const snapshot = await getDocs(usersRef);

    let fixedCount = 0;
    const batch = writeBatch(db);

    snapshot.docs.forEach((d) => {
      const data = d.data();
      let username = (data.username || d.id || '').trim();
      let updated = false;

      // 1. تصحيح أسماء المستخدمين التي تحتوي على حروف عربية إلى إنجليزي
      if (/[\u0600-\u06FF]/.test(username)) {
        if (data.email && data.email.includes('@')) {
          username = data.email.split('@')[0].toLowerCase().trim();
        } else if (data.name) {
          username = 'user_' + d.id.slice(0, 5);
        }
        updated = true;
      }

      // 2. توحيد صيغة اسم المستخدم (إزالة المسافات وتوحيد _ إلى .)
      const cleanUsername = username.toLowerCase().replace(/\s+/g, '').replace(/_/g, '.');
      if (cleanUsername !== username) {
        username = cleanUsername;
        updated = true;
      }

      // 3. التأكد من مصفوفة الصلاحيات والحالة
      let permissions = data.permissions;
      if (!Array.isArray(permissions) || permissions.length === 0) {
        // إذا كانت الصلاحيات مفقودة أو صفرية، منح الصلاحيات الأساسية المفعلة
        permissions = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
        updated = true;
      }

      const updates: any = {
        username: username,
        permissions: permissions,
        status: 'نشط',
        updatedAt: new Date().toISOString()
      };

      if (data.isExternal || data.entityType === 'external' || data.department?.includes('خارج')) {
        updates.isExternal = true;
      }

      batch.set(doc(db, 'users', d.id), updates, { merge: true });
      fixedCount++;
    });

    await batch.commit();

    return NextResponse.json({
      success: true,
      message: `تم فحص وتصحيح ${fixedCount} مستخدم وإعادة تفعيل الصلاحيات بالكامل.`,
      fixedCount
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
