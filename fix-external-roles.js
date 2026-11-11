const { initializeApp } = require('firebase/app');
const { getFirestore, collection, getDocs, doc, writeBatch, deleteDoc } = require('firebase/firestore');
const fs = require('fs');

// قراءة مفاتيح Firebase من ملف البيئة المحلي
let envConfig = {};
try {
  const envContent = fs.readFileSync('.env.local', 'utf8');
  envContent.split('\n').forEach(line => {
    const [k, v] = line.split('=');
    if (k && v) envConfig[k.trim()] = v.trim().replace(/['"]/g, '');
  });
} catch (e) {
  console.log("Reading .env fallback...");
}

const firebaseConfig = {
  apiKey: envConfig.NEXT_PUBLIC_FIREBASE_API_KEY || process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: envConfig.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "logsty.firebaseapp.com",
  projectId: envConfig.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "logsty",
  storageBucket: envConfig.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "logsty.appspot.com",
  messagingSenderId: envConfig.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: envConfig.NEXT_PUBLIC_FIREBASE_APP_ID
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function fixExternalEntities() {
  console.log("جاري فحص وتصحيح حسابات وصلاحيات الجهات الخارجية...");
  const snap = await getDocs(collection(db, 'users'));
  const batch = writeBatch(db);

  const seenUsernames = new Map();
  let duplicatesRemoved = 0;
  let fixedCount = 0;

  for (const d of snap.docs) {
    const data = d.data();
    const id = d.id;
    let username = (data.username || '').toLowerCase().trim();
    const isExternal = Boolean(data.isExternal || data.entityType === 'external' || (data.department && data.department.includes('هيئة')) || (data.department && data.department.includes('فرع')));

    if (isExternal) {
      // 1. معالجة التكرارات (مثل تكرار رؤى)
      const key = `${username}_${data.department || ''}`;
      if (seenUsernames.has(key)) {
        batch.delete(doc(db, 'users', id));
        duplicatesRemoved++;
        continue;
      }
      seenUsernames.set(key, id);

      // 2. تصحيح الدور من external_inquiry إلى مسمى لائق
      let newRole = data.role;
      if (!newRole || newRole === 'external_inquiry' || newRole === '-') {
        newRole = 'مخوّل جهة خارجية';
      }

      // 3. تثبيت الصلاحيات الحالية دون تصفيرها وضمان حفظها
      let perms = Array.isArray(data.permissions) && data.permissions.length > 0 ? data.permissions : [1, 2];

      batch.update(doc(db, 'users', id), {
        role: newRole,
        roleTitle: newRole,
        permissions: perms,
        isExternal: true,
        updatedAt: new Date().toISOString()
      });
      fixedCount++;
    }
  }

  await batch.commit();
  console.log(`✓ تم تصحيح ${fixedCount} جهة خارجية وتعديل الدور بنجاح.`);
  console.log(`✓ تم حذف ${duplicatesRemoved} حساب مكرر.`);
}

fixExternalEntities().catch(console.error);
