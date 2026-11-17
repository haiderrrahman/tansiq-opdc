/**
 * بيانات الدخول بعد تغيير اسم المستخدم أو كلمة المرور من صفحة الصلاحيات.
 *
 * المشكلة: تغيير اسم المستخدم/كلمة المرور كان يُحفظ في قاعدة البيانات فقط، أما حساب الدخول نفسه
 * (Firebase Authentication) فيبقى على الاسم والكلمة القديمة لأن الخادم لا يملك صلاحية تعديله،
 * فيفشل الدخول بالبيانات الجديدة.
 *
 * الحل: عند الحفظ يُنشأ من متصفح المسؤول «مفتاح دخول» حقيقي بالاسم والكلمة الجديدة (بريد داخلي مخفي)،
 * ويُسجَّل عنوانه (لا كلمة المرور) في وثيقة الحساب. عند الدخول يجرّب النظام هذا المفتاح.
 * كلمة المرور لا تُحفظ في قاعدة البيانات إطلاقاً.
 */
export const AUTH_DOMAIN = 'opdc.local';
const ALIAS_RE = /--k[0-9a-z]+$/i;

/** اسم المستخدم من بريد الدخول (يحذف لاحقة مفتاح الدخول البديل) */
export function usernameFromAuthEmail(email: any): string {
  return String(email || '').split('@')[0].toLowerCase().trim().replace(ALIAS_RE, '');
}

export function primaryEmailFor(username: string): string {
  return `${String(username || '').toLowerCase().trim()}@${AUTH_DOMAIN}`;
}

export function newAliasEmailFor(username: string): string {
  return `${String(username || '').toLowerCase().trim()}--k${Date.now().toString(36)}@${AUTH_DOMAIN}`;
}

/** كل عناوين الدخول المسجلة لحساب (للتجربة عند الدخول) */
export function loginEmailsFromAccountDoc(d: any): string[] {
  if (!d || typeof d !== 'object') return [];
  const out: string[] = [];
  const add = (e: any) => {
    const s = String(e || '').trim().toLowerCase();
    if (s && s.endsWith(`@${AUTH_DOMAIN}`) && !out.includes(s)) out.push(s);
  };
  add(d.authEmail);
  (Array.isArray(d.authEmails) ? d.authEmails : []).slice(-6).reverse().forEach(add);
  add(d.email);
  (Array.isArray(d.previousUsernames) ? d.previousUsernames : []).slice(-3).forEach((u: any) => add(primaryEmailFor(u)));
  return out.slice(0, 8);
}
