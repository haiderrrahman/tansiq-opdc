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

/** المعرف الأساسي للإشعار (بدون البادئة) — يُخزَّن هو فقط بدل 7 أسماء لكل إشعار */
export function baseNotifId(id: string): string {
  return expandNotifAliases(id)[1] || id;
}

/* حدّ التخزين المحلي أكبر بكثير من حدّ قاعدة البيانات، حتى لا تُطرد قراءة جديدة عند المزامنة */
const MAX_LOCAL = 8000;

/* ما قُرئ في هذه الجلسة يبقى في الذاكرة حتى لو امتلأت ذاكرة المتصفح أو تأخرت المزامنة */
const memRead = new Set<string>();
const memShown = new Set<string>();

function readKey(key: string): string[] {
  try { return safeParseArray(localStorage.getItem(key)); } catch { return []; }
}

/** حفظ آمن: إذا امتلأت ذاكرة المتصفح نحذف الأقدم ونعيد المحاولة بدل أن يفشل الحفظ بصمت */
function writeKey(key: string, list: string[]): void {
  const uniq = Array.from(new Set(list.filter(Boolean)));
  for (const cap of [MAX_LOCAL, 3000, 1000, 300]) {
    try { localStorage.setItem(key, JSON.stringify(uniq.slice(-cap))); return; } catch { /* نجرّب أصغر */ }
  }
}

export function getReadNotifIds(): string[] {
  if (typeof window === 'undefined') return [];
  return Array.from(new Set([...readKey(READ_NOTIFS_KEY), ...Array.from(memRead)]));
}

/** يبني دالة فحص سريعة من قائمة المقروء (تطابق الاسم الأساسي وكل البادئات) */
export function makeReadChecker(readIds: string[]): (id: string) => boolean {
  const set = new Set(readIds);
  return (id: string) => !!id && expandNotifAliases(id).some((alias) => set.has(alias));
}

export function isNotifRead(id: string): boolean {
  if (!id || typeof window === 'undefined') return false;
  return makeReadChecker(getReadNotifIds())(id);
}

/* "ظهر مرة واحدة" صار دائماً (localStorage + قاعدة البيانات) بدل sessionStorage
   الذي كان يُمسح عند الخروج أو فتح متصفح آخر فيُعاد الإشعار المسرحي */
const THEATRICAL_SHOWN_KEY = 'opdc_theatrical_shown_v2';

export function getTheatricalSeenIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    let session: string[] = [];
    try { session = safeParseArray(sessionStorage.getItem(THEATRICAL_SEEN_KEY)); } catch { /* */ }
    return Array.from(new Set([...readKey(THEATRICAL_SHOWN_KEY), ...session, ...Array.from(memShown)]));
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
  const idList = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
  if (idList.length === 0) return;
  const bases = idList.map(baseNotifId);
  bases.forEach((b) => memShown.add(b));
  writeKey(THEATRICAL_SHOWN_KEY, [...readKey(THEATRICAL_SHOWN_KEY), ...bases]);
  try { window.dispatchEvent(new CustomEvent(NOTIF_STATE_EVENT)); } catch { /* */ }
  pushToCloud('shown', idList);
}

/**
 * تحديد الإشعار كمقروء ("تم قراءتها") بشكل نهائي في كل من زر الإشعارات والإشعار المسرحي
 */
export function markNotifAsRead(ids: string | string[]): string[] {
  if (typeof window === 'undefined') return [];
  const idList = (Array.isArray(ids) ? ids : [ids]).filter(Boolean).map(String);
  if (idList.length === 0) return getReadNotifIds();
  // نخزّن المعرف كما هو + الأساسي؛ الفحص يطابق كل البادئات
  const toStore = idList.flatMap((i) => [i, baseNotifId(i)]);
  toStore.forEach((i) => { memRead.add(i); memShown.add(i); });
  writeKey(READ_NOTIFS_KEY, [...readKey(READ_NOTIFS_KEY), ...toStore]);
  writeKey(THEATRICAL_SHOWN_KEY, [...readKey(THEATRICAL_SHOWN_KEY), ...toStore]);
  const merged = getReadNotifIds();
  try { window.dispatchEvent(new CustomEvent(NOTIF_STATE_EVENT, { detail: { readIds: merged } })); } catch { /* */ }
  // قاعدة البيانات تقبل 400 عنصراً في كل دفعة
  for (let i = 0; i < idList.length; i += 400) pushToCloud('ids', idList.slice(i, i + 400));
  return merged;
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

  // دمج غير مُتلِف: ما في القاعدة يُضاف قبل المحلي (المحلي أحدث)، ولا يُطرد شيء قرأه المستخدم للتو
  const mergeLocal = (key: string, cloudIds: string[]) => {
    const local = readKey(key);
    const localSet = new Set(local);
    const toAdd = Array.from(new Set(cloudIds.map(baseNotifId))).filter((i) => !localSet.has(i));
    if (toAdd.length) writeKey(key, [...toAdd, ...local]);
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
