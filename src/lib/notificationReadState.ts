"use client";

import { doc, onSnapshot, setDoc, arrayUnion } from 'firebase/firestore';
import { db } from '@/lib/firebase';

const READ_NOTIFS_KEY = 'readNotifs';
const THEATRICAL_SEEN_KEY = 'opdc_theatrical_seen_session_v3';
export const NOTIF_STATE_EVENT = 'opdc_notif_read_state_changed';

function safeParseArray(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(Boolean).map(String) : [];
  } catch {
    return [];
  }
}

/**
 * إرجاع كافة المعرفات المرتبطة بمعرف إشعار واحد لضمان التزامن التام
 * بين الإشعار المسرحي وزر الإشعارات (الجرس)
 */
export function expandNotifAliases(id: string): string[] {
  if (!id) return [];
  const clean = id
    .replace(/^(mail_|dept_margin_|exec_mail_|emp_assigned_|profile_rec_|broadcast_committee_|broadcast_stationery_|broadcast_)/, '');
  return Array.from(
    new Set([
      id,
      clean,
      `mail_${clean}`,
      `dept_margin_${clean}`,
      `exec_mail_${clean}`,
      `emp_assigned_${clean}`,
      `profile_rec_${clean}`,
    ])
  );
}

export function getReadNotifIds(): string[] {
  if (typeof window === 'undefined') return [];
  return safeParseArray(localStorage.getItem(READ_NOTIFS_KEY));
}

export function isNotifRead(id: string): boolean {
  if (!id || typeof window === 'undefined') return false;
  const readSet = new Set(getReadNotifIds());
  return expandNotifAliases(id).some((alias) => readSet.has(alias));
}

export function getTheatricalSeenIds(): string[] {
  if (typeof window === 'undefined') return [];
  return safeParseArray(sessionStorage.getItem(THEATRICAL_SEEN_KEY));
}

/**
 * فحص ما إذا كان الإشعار المسرحي قد ظهر مسبقاً في هذه الجلسة أو تمت قراءته
 */
export function hasTheatricalShownOnce(id: string): boolean {
  if (!id || typeof window === 'undefined') return false;
  if (isNotifRead(id)) return true;
  const seenSet = new Set(getTheatricalSeenIds());
  return expandNotifAliases(id).some((alias) => seenSet.has(alias));
}

/**
 * تسجيل ظهور الإشعار المسرحي خلال الجلسة الحالية لتفادي الإزعاج المتكرر في التنقل
 */
export function markTheatricalShownOnce(ids: string | string[]): void {
  if (typeof window === 'undefined') return;
  const idList = Array.isArray(ids) ? ids : [ids];
  const expanded = idList.flatMap((i) => expandNotifAliases(i));
  if (expanded.length === 0) return;

  try {
    const current = getTheatricalSeenIds();
    const merged = Array.from(new Set([...current, ...expanded]));
    sessionStorage.setItem(THEATRICAL_SEEN_KEY, JSON.stringify(merged));
    window.dispatchEvent(new CustomEvent(NOTIF_STATE_EVENT));
  } catch (e) {
    console.warn('Failed to persist theatrical seen state in session:', e);
  }
}

/**
 * تحديد الإشعار كمقروء ("تم قراءتها") بشكل نهائي في كل من زر الإشعارات والإشعار المسرحي
 */
export function markNotifAsRead(ids: string | string[]): string[] {
  if (typeof window === 'undefined') return [];
  const idList = Array.isArray(ids) ? ids : [ids];
  const expanded = idList.flatMap((i) => expandNotifAliases(i));
  if (expanded.length === 0) return getReadNotifIds();

  try {
    const currentRead = getReadNotifIds();
    const mergedRead = Array.from(new Set([...currentRead, ...expanded]));
    localStorage.setItem(READ_NOTIFS_KEY, JSON.stringify(mergedRead));

    const currentSeen = getTheatricalSeenIds();
    const mergedSeen = Array.from(new Set([...currentSeen, ...expanded]));
    sessionStorage.setItem(THEATRICAL_SEEN_KEY, JSON.stringify(mergedSeen));

    window.dispatchEvent(new CustomEvent(NOTIF_STATE_EVENT, { detail: { readIds: mergedRead } }));
    pushReadToCloud(idList);
    return mergedRead;
  } catch (e) {
    console.warn('Failed to persist read notifications:', e);
    return getReadNotifIds();
  }
}

/**
 * فحص موحد لتفعيل الإشعار (🔔) في صلاحيات الموظف لموقف أو جزء معين
 */
export function isUserNotificationEnabled(userObj: any, keys: string | string[]): boolean {
  if (!userObj) return false;
  const role = String(userObj.role || '').toLowerCase();
  const username = String(userObj.username || '').toLowerCase();
  // مسؤولو النظام والمشرفون مفعل لهم الإشعار دائماً
  if (role === 'admin' || role === 'programmer' || username.includes('haider') || username.includes('arkan')) {
    return true;
  }
  const notifs = userObj.notifications || {};
  const perms = userObj.permissions || {};
  const keyList = Array.isArray(keys) ? keys : [keys];
  return keyList.some((k) => {
    if (!k) return false;
    if (notifs[k] === true || notifs[k] === 'true') return true;
    if (notifs[k] === false || notifs[k] === 'false') return false;
    // إذا لم يُعطّل صراحة، يُعتمد على وجود صلاحية للمستخدم على هذا الموقف أو الصفحة
    return Boolean(perms[k] && perms[k] !== 'none');
  });
}



/**
 * تسجيل الإشعار المسرحي في سجل زر الإشعارات (الجرس) حتى يمكن الرجوع إليه وقراءته لاحقاً
 */
export const THEATRICAL_BELL_EVENT = 'opdc_theatrical_bell_logged';
const THEATRICAL_BELL_KEY = 'opdc_theatrical_bell_log_v1';

export type TheatricalBellItem = { id: string; title: string; body?: string; type?: string; targetUrl?: string; timestamp?: number };

export function getTheatricalBellLog(): TheatricalBellItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(THEATRICAL_BELL_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((x) => x && x.id) : [];
  } catch {
    return [];
  }
}

export function logTheatricalToBell(item: TheatricalBellItem): void {
  if (typeof window === 'undefined' || !item?.id) return;
  try {
    const entry = { ...item, timestamp: item.timestamp || Date.now() };
    const list = getTheatricalBellLog().filter((x) => x.id !== entry.id);
    list.unshift(entry);
    localStorage.setItem(THEATRICAL_BELL_KEY, JSON.stringify(list.slice(0, 60)));
    window.dispatchEvent(new CustomEvent(THEATRICAL_BELL_EVENT, { detail: entry }));
  } catch (e) {
    console.warn('Failed to log theatrical notification to bell:', e);
  }
}


/* ─────────────────────────────────────────────────────────────────────────────
   حفظ حالة "مقروء" في قاعدة البيانات لكل مستخدم:
   system_settings/notif_read_{uid} → { ids: [...] }
   بدونها كانت الحالة في المتصفح فقط: تضيع عند مسح بيانات الموقع، ولا تنتقل بين الهاتف والحاسوب.
   ───────────────────────────────────────────────────────────────────────────── */
const CLOUD_MAX = 2500;
let cloudUid: string | null = null;

const cloudRef = (uid: string) => doc(db, 'system_settings', `notif_read_${uid}`);

function pushReadToCloud(ids: string[]) {
  if (!cloudUid) return;
  const clean = ids.filter(Boolean).map(String).slice(0, 400);
  if (clean.length === 0) return;
  setDoc(cloudRef(cloudUid), { ids: arrayUnion(...clean), updatedAt: Date.now() }, { merge: true }).catch(() => {
    /* بلا اتصال: تبقى محفوظة محلياً وتُرسل مع أول قراءة لاحقة */
  });
}

/** يبدأ المزامنة لهذا المستخدم ويعيد دالة الإيقاف */
export function startReadStateCloudSync(uid: string): () => void {
  if (typeof window === 'undefined' || !uid) return () => {};
  cloudUid = uid;
  let firstSnap = true;
  const unsub = onSnapshot(cloudRef(uid), (snap) => {
    const cloudIds: string[] = Array.isArray(snap.data()?.ids) ? snap.data()!.ids.map(String) : [];
    const local = getReadNotifIds();
    const localSet = new Set(local);
    // 1) ما في السحابة ولا يوجد محلياً → يُضاف محلياً (مع كل الأسماء البديلة)
    const toAdd = cloudIds.flatMap((i) => expandNotifAliases(i)).filter((i) => !localSet.has(i));
    if (toAdd.length) {
      try {
        localStorage.setItem(READ_NOTIFS_KEY, JSON.stringify([...local, ...toAdd]));
        window.dispatchEvent(new CustomEvent(NOTIF_STATE_EVENT));
      } catch { /* */ }
    }
    // 2) أول مزامنة: ما قرأه المستخدم على هذا الجهاز سابقاً ولم يصل للسحابة → يُرفع
    if (firstSnap) {
      firstSnap = false;
      const cloudSet = new Set(cloudIds);
      const missing = local.filter((i) => !cloudSet.has(i)).slice(-400);
      if (missing.length) pushReadToCloud(missing);
      // تقليم القائمة إذا كبرت كثيراً (نُبقي الأحدث)
      if (cloudIds.length > CLOUD_MAX) {
        setDoc(cloudRef(uid), { ids: cloudIds.slice(-Math.floor(CLOUD_MAX * 0.7)), updatedAt: Date.now() }, { merge: true }).catch(() => {});
      }
    }
  }, () => { /* بلا اتصال */ });
  return () => {
    unsub();
    if (cloudUid === uid) cloudUid = null;
  };
}
