import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { STAFF_DATA } from '@/lib/staffData';

type ActivityUser = {
  uid?: string;
  name?: string;
  username?: string;
  email?: string | null;
  displayName?: string | null;
  role?: string;
  department?: string;
  jobTitle?: string;
  position?: string;
};

export async function logActivity(user: ActivityUser | null | undefined, action: string, details?: string, extra: Record<string, any> = {}) {
  if (!user?.uid && !user?.email && !user?.name) return;
  try {
    const userName = user.name || user.displayName || user.email || user.username || 'مستخدم';
    
    // Look up department and role from staff data if not present
    let dept = extra.department || user.department || '';
    let role = extra.role || user.role || '';
    let jobTitle = extra.jobTitle || user.jobTitle || (user as any)?.position || '';

    if ((!dept || dept === 'عام') && userName) {
      let roster = STAFF_DATA;
      try {
        if (typeof window !== 'undefined') {
          const cached = localStorage.getItem('opdc_staff_cache_v4');
          if (cached) {
            const parsed = JSON.parse(cached);
            if (Array.isArray(parsed) && parsed.length > 0) roster = parsed;
          }
        }
      } catch {}
      const staffMember = roster.find(s => s.name === userName || s.id === user.uid);
      if (staffMember) {
        dept = staffMember.department;
        role = role || staffMember.role;
        jobTitle = jobTitle || staffMember.jobTitle;
      }
    }

    const accountType = extra.accountType || (user as any)?.accountType || (extra.isExternalEntity ? 'external' : 'internal');

    await addDoc(collection(db, 'activity_logs'), {
      uid: user.uid || '',
      userId: user.uid || '',
      userName,
      name: userName,
      username: user.username || (user.email ? String(user.email).split('@')[0] : ''),
      email: user.email || '',
      role: role || (user as any)?.role || 'موظف',
      department: dept || 'قسم التنسيق والمتابعة المركزي',
      jobTitle: jobTitle || '',
      accountType,
      action,
      activity: action,
      details: details || '',
      timestamp: serverTimestamp(),
      createdAt: new Date().toISOString(),
      ...extra,
    });
  } catch (error) {
    console.warn('Activity log failed:', error);
  }
}