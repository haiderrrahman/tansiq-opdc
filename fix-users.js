const admin = require('firebase-admin');

// فحص مفتاح الخدمة أو التهيئة التلقائية
if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

async function restoreUsers() {
  console.log("جاري فحص وتصحيح مستخدمي Firestore...");
  const snapshot = await db.collection('users').get();
  
  if (snapshot.empty) {
    console.log("لم يتم العثور على مستندات في كولكشن users، جاري فحص كولكشن staff...");
    return;
  }

  let count = 0;
  for (const doc of snapshot.docs) {
    const data = doc.data();
    let updated = false;
    let updates = {};

    // توحيد اسم المستخدم ليقبل الدخول بالصيغتين
    if (data.username && data.username.includes('.')) {
      updates.altUsername = data.username.replace('.', '_');
      updated = true;
    } else if (data.username && data.username.includes('_')) {
      updates.altUsername = data.username.replace('_', '.');
      updated = true;
    }

    // التأكد من تفعيل الحالة
    if (data.status !== 'active' && data.status !== 'نشط') {
      updates.status = 'نشط';
      updated = true;
    }

    if (updated) {
      await doc.ref.update(updates);
      count++;
    }
  }
  console.log(`تم تصحيح وتأكيد ${count} مستخدم بنجاح.`);
}

restoreUsers().catch(console.error);
