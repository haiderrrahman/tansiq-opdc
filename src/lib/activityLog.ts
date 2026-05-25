import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';

type ActivityUser = {
  uid?: string;
  name?: string;
  username?: string;
  email?: string | null;
  displayName?: string | null;
};

export async function logActivity(user: ActivityUser | null | undefined, action: string, details?: string, extra: Record<string, any> = {}) {
  if (!user?.uid) return;
  try {
    const userName = user.name || user.displayName || user.email || user.username || 'مستخدم';
    await addDoc(collection(db, 'activity_logs'), {
      uid: user.uid,
      userId: user.uid,
      userName,
      name: userName,
      username: user.username || (user.email ? String(user.email).split('@')[0] : ''),
      email: user.email || '',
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