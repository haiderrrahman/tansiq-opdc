/**
 * متتبّع عمليات الحفظ في كل النظام: يعرف كم عملية كتابة لم تصل للخادم بعد،
 * ويبلّغ الواجهة (SmartStatus) بالنجاح أو الفشل مع سببه.
 * لا يغيّر نتيجة العملية: يعيد نفس الوعد (Promise) كما هو.
 */

export type SaveEvent =
  | { state: 'pending'; id: number; path: string; label: string }
  | { state: 'success'; id: number; path: string; label: string; ms: number }
  | { state: 'error'; id: number; path: string; label: string; error: unknown };

export const SAVE_EVENT = 'opdc:save';

/** كتابات خلفية لا تهم المستخدم (سجلات، حضور، قراءة الإشعارات...) — لا نعرض لها شيئاً */
const BACKGROUND = /(activity|_log|logs|presence|online|typing|heartbeat|read_state|readstate|seen|analytics|session|last_active|lastactive|device|fcm|token|cache|metrics|telemetry|notification_reads|notif_read)/i;

let seq = 0;

const labelFor = (path: string, kind: string) => {
  if (kind === 'delete') return 'الحذف';
  if (/morning/i.test(path)) return 'حفظ الموقف الصباحي';
  if (/report|positions|موقف/i.test(path)) return 'حفظ الموقف';
  if (/mail|archive|incoming|outgoing/i.test(path)) return 'حفظ البريد';
  if (/committee/i.test(path)) return 'حفظ اللجنة';
  if (/users_login|user_perm|custom_user_perms/i.test(path)) return 'حفظ الحساب';
  if (/chat|message|dev_support/i.test(path)) return 'إرسال الرسالة';
  if (/suggestion/i.test(path)) return 'إرسال الاقتراح';
  return 'الحفظ';
};

export function pathOf(ref: any): string {
  try {
    return String(ref?.path || ref?._key?.path?.segments?.join('/') || ref?.firestore?.app?.name || '');
  } catch {
    return '';
  }
}

export function trackWrite<T>(kind: 'set' | 'update' | 'add' | 'delete' | 'batch' | 'upload', path: string, promise: Promise<T>): Promise<T> {
  if (typeof window === 'undefined' || !promise || typeof (promise as any).then !== 'function') return promise;
  if (path && BACKGROUND.test(path)) return promise;
  const id = ++seq;
  const label = labelFor(path, kind);
  const started = Date.now();
  const emit = (detail: SaveEvent) => {
    try { window.dispatchEvent(new CustomEvent(SAVE_EVENT, { detail })); } catch { /* متصفح قديم */ }
  };
  emit({ state: 'pending', id, path, label });
  promise.then(
    () => emit({ state: 'success', id, path, label, ms: Date.now() - started }),
    (error) => emit({ state: 'error', id, path, label, error })
  );
  return promise;
}
