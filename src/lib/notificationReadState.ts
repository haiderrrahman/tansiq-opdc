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

/* "ظهر مرة واحدة" صار دائماً (localStorage + قاعدة البيانات) بدل sessionStorage
   الذي كان يُمسح عند الخروج أو فتح متصفح آخر فيُعاد الإشعار المسرحي */
const THEATRICAL_SHOWN_KEY = 'opdc_theatrical_shown_v2';

export function getTheatricalSeenIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    return Array.from(new Set([
      ...safeParseArray(localStorage.getItem(THEATRICAL_SHOWN_KEY)),
      ...safeParseArray(sessionStorage.getItem(THEATRICAL_SEEN_KEY)),
    ]));
  } catch { return []; }
}

/* لا نُظهر أي إشعار منبثق قبل أن تصل حالة القراءة من قاعدة البيانات
   (وإلا يظهر ما قرأه المستخدم على جهاز آخر لحظة الدخول) */
let readStateReady = false;
export const READ_STATE_READY_EVENT = 'opdc_read_state_ready';
export function isReadStateReady(): boolean { return readStateReady; }
function setReadStateReady() {
  if (readStateReady) return;
  readStateReady = true;
  try {
    window.dispatchEvent(new CustomEvent(READ_STATE_READY_EVENT));
    window.dispatchEvent(new CustomEvent(NOTIF_STATE_EVENT));
  } catch { /* */ }
}

/**
 * فحص ما إذا كان الإشعار المسرحي قد ظهر مسبقاً في هذه الجلسة أو تمت قراءته
 */
export function hasTheatricalShownOnce(id: string): boolean {
  if (!id || typeof window === 'undefined') return false;
  if (!readStateReady) return true; // ننتظر المزامنة أولاً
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
    const current = safeParseArray(localStorage.getItem(THEATRICAL_SHOWN_KEY));
    const merged = Array.from(new Set([...current, ...expanded])).slice(-3000);
    localStorage.setItem(THEATRICAL_SHOWN_KEY, JSON.stringify(merged));
    window.dispatchEvent(new CustomEvent(NOTIF_STATE_EVENT));
    pushToCloud('shown', idList);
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

    const currentSeen = safeParseArray(localStorage.getItem(THEATRICAL_SHOWN_KEY));
    const mergedSeen = Array.from(new Set([...currentSeen, ...expanded])).slice(-3000);
    localStorage.setItem(THEATRICAL_SHOWN_KEY, JSON.stringify(mergedSeen));

    window.dispatchEvent(new CustomEvent(NOTIF_STATE_EVENT, { detail: { readIds: mergedRead } }));
    pushToCloud('ids', idList);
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

function pushToCloud(field: 'ids' | 'shown', ids: string[]) {
  if (!cloudUid) return;
  const clean = ids.filter(Boolean).map(String).slice(0, 400);
  if (clean.length === 0) return;
  setDoc(cloudRef(cloudUid), { [field]: arrayUnion(...clean), updatedAt: Date.now() }, { merge: true }).catch(() => {
    /* بلا اتصال: تبقى محفوظة محلياً وتُرسل مع أول تغيير لاحق */
  });
}

/** يبدأ المزامنة لهذا المستخدم ويعيد دالة الإيقاف */
export function startReadStateCloudSync(uid: string): () => void {
  if (typeof window === 'undefined' || !uid) return () => {};
  cloudUid = uid;
  let firstSnap = true;
  // إذا تعذّر الوصول لقاعدة البيانات خلال 6 ثوانٍ نعتمد الحالة المحلية حتى لا تتوقف الإشعارات
  const fallback = window.setTimeout(setReadStateReady, 6000);

  const mergeLocal = (key: string, cloudIds: string[]) => {
    const local = safeParseArray(localStorage.getItem(key));
    const localSet = new Set(local);
    const toAdd = cloudIds.flatMap((i) => expandNotifAliases(i)).filter((i) => !localSet.has(i));
    if (toAdd.length) localStorage.setItem(key, JSON.stringify([...local, ...toAdd].slice(-4000)));
    return { local, added: toAdd.length };
  };

  const unsub = onSnapshot(cloudRef(uid), (snap) => {
    const data = snap.data() || {};
    const cloudRead: string[] = Array.isArray(data.ids) ? data.ids.map(String) : [];
    const cloudShown: string[] = Array.isArray(data.shown) ? data.shown.map(String) : [];
    let changed = false;
    try {
      const r = mergeLocal(READ_NOTIFS_KEY, cloudRead);
      const sh = mergeLocal(THEATRICAL_SHOWN_KEY, cloudShown);
      changed = r.added > 0 || sh.added > 0;

      if (firstSnap) {
        firstSnap = false;
        // ما قرأه/شاهده المستخدم على هذا الجهاز سابقاً ولم يصل للقاعدة → يُرفع
        const cr = new Set(cloudRead);
        const cs = new Set(cloudShown);
        const missingRead = r.local.filter((i) => !cr.has(i)).slice(-400);
        const missingShown = sh.local.filter((i) => !cs.has(i)).slice(-400);
        if (missingRead.length) pushToCloud('ids', missingRead);
        if (missingShown.length) pushToCloud('shown', missingShown);
        if (cloudRead.length > CLOUD_MAX || cloudShown.length > CLOUD_MAX) {
          setDoc(cloudRef(uid), {
            ids: cloudRead.slice(-Math.floor(CLOUD_MAX * 0.7)),
            shown: cloudShown.slice(-Math.floor(CLOUD_MAX * 0.7)),
            updatedAt: Date.now(),
          }, { merge: true }).catch(() => {});
        }
      }
    } catch { /* */ }
    window.clearTimeout(fallback);
    if (changed) window.dispatchEvent(new CustomEvent(NOTIF_STATE_EVENT));
    setReadStateReady();
  }, () => { window.clearTimeout(fallback); setReadStateReady(); });

  return () => {
    unsub();
    window.clearTimeout(fallback);
    if (cloudUid === uid) cloudUid = null;
  };
}
