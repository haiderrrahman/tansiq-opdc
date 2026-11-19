/**
 * فحص الاتصال الحقيقي (لا يكفي navigator.onLine):
 * الحاسبة المتصلة بشبكة الدائرة بلا إنترنت تُبلغ أنها «متصلة» فكان النظام يعمل على بيانات قديمة
 * محفوظة بالجهاز ويقبل إدخالات لا تصل لقاعدة البيانات أبداً.
 * هنا نتحقق فعلياً بطلب صغير للخادم كل 15 ثانية، ونتتبع أعطال قاعدة البيانات (تجاوز الحد/عدم التوفر).
 */

export type ConnState = {
  online: boolean;          // الخادم يرد فعلاً
  checked: boolean;         // تم أول فحص
  dbBlocked: '' | 'quota' | 'unavailable'; // قاعدة البيانات ترفض (تجاوز الحد اليومي أو متوقفة)
  lastOkAt: number;
};

export const CONN_EVENT = 'opdc:connectivity';

const state: ConnState = { online: true, checked: false, dbBlocked: '', lastOkAt: 0 };
let fails = 0;
let started = false;
let timer: any = null;
let dbBlockedAt = 0;

function emit() {
  if (typeof window === 'undefined') return;
  try { window.dispatchEvent(new CustomEvent(CONN_EVENT, { detail: { ...state } })); } catch { /* */ }
}

export function getConnState(): ConnState {
  return { ...state };
}

/** هل يجب منع الكتابة الآن؟ (لا اتصال حقيقي أو قاعدة البيانات متوقفة) */
export function isWriteBlocked(): boolean {
  return state.checked && (!state.online || state.dbBlocked === 'quota');
}

/** طلب واحد بمهلة */
async function tryFetch(url: string, init: RequestInit, ms: number): Promise<boolean> {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = setTimeout(() => ctrl?.abort(), ms);
  try {
    const r = await fetch(url, { cache: 'no-store', ...init, signal: ctrl?.signal as any });
    // no-cors يرجع استجابة «معتمة» (type=opaque) وهذا يكفي لإثبات وصول الإنترنت
    return r.ok || r.type === 'opaque';
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

/**
 * الاتصال يُعتبر موجوداً إذا ردّ خادم النظام أو أي خدمة إنترنت أساسية.
 * لا نعتمد على navigator.onLine=false وحده: بعض أجهزة ويندوز (بطاقات VPN/الشبكة الافتراضية) تُبلغ خطأً أنها غير متصلة.
 */
async function ping(): Promise<boolean> {
  if (typeof window === 'undefined') return true;
  if (await tryFetch(`/api/time?ping=${Date.now()}`, {}, 9000)) return true;
  // الخادم بطيء أو في بداية تشغيله: نتحقق من الإنترنت نفسه قبل إعلان الانقطاع
  const probes = [
    `/api/version?ping=${Date.now()}`,
    'https://www.gstatic.com/generate_204',
    'https://firestore.googleapis.com/',
  ];
  for (const u of probes) {
    const cross = u.startsWith('http');
    if (await tryFetch(u, cross ? { mode: 'no-cors' } : {}, 7000)) return true;
  }
  return false;
}

export async function checkNow(): Promise<boolean> {
  const ok = await ping();
  const was = state.online;
  if (ok) {
    fails = 0;
    state.online = true;
    state.lastOkAt = Date.now();
    // بعد 10 دقائق من آخر «تجاوز حد» نسمح بالمحاولة مجدداً (قد يكون العدّاد صُفّر)
    if (state.dbBlocked && Date.now() - dbBlockedAt > 10 * 60 * 1000) state.dbBlocked = '';
  } else if (Date.now() - state.lastOkAt < 60000) {
    // وصلت بيانات من قاعدة البيانات خلال آخر دقيقة: الفحص هو الفاشل لا الاتصال
    fails = 0;
  } else {
    fails += 1;
    // ثلاث محاولات فاشلة متتالية (كل محاولة تفحص الخادم والإنترنت) قبل إظهار تنبيه الانقطاع
    if (fails >= 3) state.online = false;
    else if (fails === 1) setTimeout(() => { if (!state.online || fails > 0) checkNow(); }, 4000);
  }
  const first = !state.checked;
  state.checked = true;
  if (first || was !== state.online || ok) emit();
  return state.online;
}

/**
 * دليل اتصال حقيقي من قاعدة البيانات نفسها (وصول تحديث من الخادم): يلغي أي إنذار انقطاع خاطئ فوراً.
 * بعض الشبكات تبطئ أو تحجب طلب الفحص بينما Firestore يعمل طبيعياً، فكان الموظف يرى «لا يوجد اتصال».
 */
export function markNetworkOk() {
  const was = state.online;
  fails = 0;
  state.online = true;
  state.lastOkAt = Date.now();
  if (!state.checked || !was) { state.checked = true; emit(); }
}

/** تُستدعى من غلاف Firestore عند فشل قراءة/كتابة */
export function reportDbError(err: any) {
  const code = String(err?.code || '').replace(/^firestore\//, '');
  if (code === 'resource-exhausted') {
    state.dbBlocked = 'quota';
    dbBlockedAt = Date.now();
    emit();
  } else if (code === 'unavailable') {
    // غالباً انقطاع إنترنت: نفحص فوراً
    checkNow();
  }
}

export function startConnectivityMonitor() {
  if (started || typeof window === 'undefined') return;
  started = true;
  checkNow();
  timer = setInterval(checkNow, 15000);
  window.addEventListener('online', () => { checkNow(); });
  // حدث offline من المتصفح قد يكون خاطئاً (VPN/شبكة افتراضية): نفحص فعلياً بدل إعلان الانقطاع فوراً
  window.addEventListener('offline', () => { checkNow(); });
  window.addEventListener('focus', () => { checkNow(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkNow(); });
  void timer;
}
