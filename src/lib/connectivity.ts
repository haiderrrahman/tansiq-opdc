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

async function ping(): Promise<boolean> {
  if (typeof window === 'undefined') return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = setTimeout(() => ctrl?.abort(), 6000);
  try {
    const r = await fetch(`/api/time?ping=${Date.now()}`, { cache: 'no-store', signal: ctrl?.signal as any });
    return r.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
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
  } else {
    fails += 1;
    // فشلان متتاليان حتى لا يظهر التنبيه بسبب طلب بطيء واحد
    if (fails >= 2 || (typeof navigator !== 'undefined' && navigator.onLine === false)) state.online = false;
  }
  const first = !state.checked;
  state.checked = true;
  if (first || was !== state.online || ok) emit();
  return state.online;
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
  window.addEventListener('offline', () => { state.online = false; state.checked = true; emit(); });
  window.addEventListener('focus', () => { checkNow(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkNow(); });
  void timer;
}
