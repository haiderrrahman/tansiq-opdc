/**
 * غلاف شفاف لـ firebase/firestore (يُربط عبر next.config.js):
 * نفس الدوال تماماً، لكن عمليات الكتابة تمرّ بمتتبّع الحفظ حتى يعرف النظام
 * متى يكون الحفظ معلّقاً (إنترنت مقطوع/بطيء) أو فشل وما سببه.
 */
export * from '@firebase/firestore';
import * as F from '@firebase/firestore';
import { trackWrite, pathOf } from './saveTracker';
import { isWriteBlocked, reportDbError, markNetworkOk } from './connectivity';

/**
 * النظام يعمل متصلاً فقط: بلا اتصال حقيقي تُرفض الكتابة فوراً بخطأ واضح،
 * بدل أن تظهر «محفوظة» على الشاشة وتضيع عند إغلاق الصفحة.
 */
function blockedError(): any {
  const e: any = new Error('لا يوجد اتصال بالإنترنت أو قاعدة البيانات متوقفة مؤقتاً — لم يُحفظ الإدخال. أعد المحاولة بعد عودة الاتصال.');
  e.code = 'unavailable';
  e.name = 'FirebaseError';
  return e;
}
function guard<T>(run: () => Promise<T>): Promise<T> {
  if (isWriteBlocked()) return Promise.reject(blockedError());
  const p = run();
  p.then(() => markNetworkOk(), (err) => reportDbError(err));
  return p;
}

/** متابعة أخطاء الاستماع (تجاوز الحد اليومي/عدم التوفر) لإظهار التنبيه العام */
export function onSnapshot(...args: any[]): any {
  const a = [...args];
  // صيغ الاستدعاء: (ref, next, error?) أو (ref, options, next, error?) أو (ref, observer)
  const wrapErr = (fn?: any) => (err: any) => { reportDbError(err); if (typeof fn === 'function') fn(err); };
  const idx = a.findIndex((x, i) => i > 0 && typeof x === 'function');
  // أي تحديث وصل من الخادم (ليس من ذاكرة الجهاز) يثبت أن الاتصال يعمل
  const wrapNext = (fn: any) => (snap: any) => { try { if (snap?.metadata && snap.metadata.fromCache === false) markNetworkOk(); } catch { /* */ } return fn(snap); };
  if (idx > 0) {
    a[idx] = wrapNext(a[idx]);
    if (typeof a[idx + 1] === 'function') a[idx + 1] = wrapErr(a[idx + 1]);
    else a.splice(idx + 1, 0, wrapErr(undefined));
  } else {
    const obs = a.find((x, i) => i > 0 && x && typeof x === 'object' && (typeof x.next === 'function' || typeof x.error === 'function'));
    if (obs) {
      const orig = obs.error; obs.error = wrapErr(orig?.bind?.(obs));
      if (typeof obs.next === 'function') obs.next = wrapNext(obs.next.bind(obs));
    }
  }
  return (F.onSnapshot as any)(...a);
}

export function setDoc(...args: any[]): Promise<void> {
  return trackWrite('set', pathOf(args[0]), guard(() => (F.setDoc as any)(...args)));
}

export function updateDoc(...args: any[]): Promise<void> {
  return trackWrite('update', pathOf(args[0]), guard(() => (F.updateDoc as any)(...args)));
}

export function addDoc(...args: any[]): Promise<any> {
  return trackWrite('add', pathOf(args[0]), guard(() => (F.addDoc as any)(...args)));
}

export function deleteDoc(...args: any[]): Promise<void> {
  return trackWrite('delete', pathOf(args[0]), guard(() => (F.deleteDoc as any)(...args)));
}

export function writeBatch(...args: any[]): any {
  const batch = (F.writeBatch as any)(...args);
  const commit = batch.commit.bind(batch);
  let firstPath = '';
  for (const m of ['set', 'update', 'delete'] as const) {
    const orig = batch[m].bind(batch);
    batch[m] = (ref: any, ...rest: any[]) => {
      if (!firstPath) firstPath = pathOf(ref);
      orig(ref, ...rest);
      return batch;
    };
  }
  batch.commit = () => trackWrite('batch', firstPath, guard(() => commit()));
  return batch;
}
