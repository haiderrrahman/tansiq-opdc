/**
 * تحويل أي خطأ (Firebase، الشبكة، الملفات) إلى رسالة عربية واضحة: ماذا حدث، السبب، وماذا تفعل.
 */

export type ErrorKind =
  | 'offline'
  | 'slow'
  | 'permission'
  | 'session'
  | 'file'
  | 'too_large'
  | 'not_found'
  | 'quota'
  | 'data'
  | 'conflict'
  | 'unknown';

export type SmartError = {
  kind: ErrorKind;
  title: string;
  cause: string;
  tip: string;
};

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

export function describeError(err: unknown, action = 'الحفظ'): SmartError {
  const code = String((err as any)?.code || '').toLowerCase();
  const msg = String((err as any)?.message || err || '').toLowerCase();
  const has = (...parts: string[]) => parts.some((p) => code.includes(p) || msg.includes(p));

  if (isOffline() || has('network-request-failed', 'failed to fetch', 'networkerror', 'net::err', 'offline', 'unavailable', 'could not reach')) {
    return {
      kind: 'offline',
      title: `تعذّر ${action}: الإنترنت مقطوع`,
      cause: 'لا يوجد اتصال بالإنترنت أو الاتصال ضعيف جداً.',
      tip: 'تأكد من الشبكة ثم أعد المحاولة. لا تغلق الصفحة حتى يعود الاتصال.',
    };
  }
  if (has('deadline-exceeded', 'timeout', 'timed out', 'retry-limit-exceeded')) {
    return {
      kind: 'slow',
      title: `تعذّر ${action}: الاتصال بطيء`,
      cause: 'استغرقت العملية وقتاً أطول من المسموح.',
      tip: 'أعد المحاولة بعد لحظات، ويفضّل شبكة أقوى.',
    };
  }
  if (has('permission-denied', 'insufficient permissions', 'unauthorized', 'storage/unauthorized')) {
    return {
      kind: 'permission',
      title: `تعذّر ${action}: لا تملك الصلاحية`,
      cause: 'حسابك لا يملك صلاحية تنفيذ هذا الإجراء على هذه الصفحة.',
      tip: 'اطلب من مدير النظام منحك الزر المطلوب من صفحة الحسابات.',
    };
  }
  if (has('unauthenticated', 'user-token-expired', 'requires-recent-login', 'auth/')) {
    return {
      kind: 'session',
      title: 'انتهت جلسة الدخول',
      cause: 'انتهت صلاحية تسجيل الدخول.',
      tip: 'سجّل الخروج ثم ادخل من جديد، وبياناتك المحفوظة لن تضيع.',
    };
  }
  if (has('quota', 'resource-exhausted', 'storage/quota-exceeded')) {
    return {
      kind: 'quota',
      title: `تعذّر ${action}: ضغط على الخادم`,
      cause: 'تجاوز النظام الحد المسموح من العمليات مؤقتاً.',
      tip: 'انتظر دقيقة ثم أعد المحاولة.',
    };
  }
  if (has('too large', 'payload', 'exceeds the maximum', 'larger than', '1048487', 'maximum size')) {
    return {
      kind: 'too_large',
      title: `تعذّر ${action}: البيانات أو الملف كبير جداً`,
      cause: 'حجم الملف أو عدد الصفوف أكبر من الحد المسموح.',
      tip: 'قسّم الملف إلى أجزاء أصغر، أو صغّر حجم الصورة/الملف المرفق.',
    };
  }
  if (has('end of data', 'corrupted zip', 'bad compressed', 'zip', 'unsupported file', 'cannot read', 'invalid html', 'unexpected end', 'file is not', 'not a valid', 'sheet', 'xlsx', 'docx', 'json.parse', 'unexpected token')) {
    return {
      kind: 'file',
      title: 'الملف غير مكتمل أو تالف',
      cause: 'تعذّرت قراءة الملف: قد يكون ناقصاً أو تالفاً أو بصيغة غير مدعومة.',
      tip: 'افتح الملف في Excel/Word واحفظه من جديد بصيغة .xlsx أو .docx، أو نزّل النموذج الفارغ واملأه.',
    };
  }
  if (has('not-found', 'object-not-found', 'no document to update')) {
    return {
      kind: 'not_found',
      title: `تعذّر ${action}: السجل غير موجود`,
      cause: 'ربما حُذف هذا السجل أو نُقل من جهاز آخر.',
      tip: 'حدّث الصفحة ثم أعد المحاولة.',
    };
  }
  if (has('invalid-argument', 'unsupported field value', 'undefined', 'invalid data', 'nested arrays')) {
    return {
      kind: 'data',
      title: `تعذّر ${action}: بيانات ناقصة أو غير صحيحة`,
      cause: 'بعض الحقول فارغة أو بصيغة غير مقبولة.',
      tip: 'راجع الحقول المطلوبة ثم احفظ مجدداً.',
    };
  }
  if (has('aborted', 'failed-precondition', 'already-exists')) {
    return {
      kind: 'conflict',
      title: `تعذّر ${action}: تعارض مع تعديل آخر`,
      cause: 'عُدّل نفس السجل من جهاز آخر في نفس اللحظة.',
      tip: 'حدّث الصفحة لرؤية آخر نسخة ثم أعد التعديل.',
    };
  }
  return {
    kind: 'unknown',
    title: `تعذّر ${action}`,
    cause: (err as any)?.message ? `تفاصيل تقنية: ${String((err as any).message).slice(0, 140)}` : 'حدث خطأ غير متوقع.',
    tip: 'أعد المحاولة، وإذا تكرر أرسل صورة الشاشة للمبرمج من زر المحادثة.',
  };
}

/** نص واحد مقروء (للتنبيهات النصية القديمة في الصفحات) */
export function smartErrorText(err: unknown, action = 'الحفظ'): string {
  const e = describeError(err, action);
  return `${e.title}\n${e.cause}\n${e.tip}`;
}

/** يضيف السبب لرسالة خطأ موجودة إذا كان الإنترنت مقطوعاً أو كانت الرسالة تقنية بالإنجليزية */
export function enrichErrorMessage(message: string): string {
  const m = String(message || '');
  if (isOffline() && !m.includes('الإنترنت')) {
    return `${m}\nالسبب: الإنترنت مقطوع — أعد المحاولة بعد عودة الاتصال.`;
  }
  const latin = (m.match(/[a-z]/gi) || []).length;
  if (latin > 12) {
    const e = describeError({ message: m });
    if (e.kind !== 'unknown') return `${e.title}\n${e.cause}\n${e.tip}`;
  }
  return m;
}
