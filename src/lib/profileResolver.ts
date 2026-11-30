/**
 * مصدر الحقيقة الموحّد لاختيار بيانات حساب المستخدم عند الدخول.
 *
 * القاعدة:
 * 1) أي نسخة تحمل adminUpdatedAt (يكتبه فقط حفظ المبرمج من صفحة /users) هي الأعلى أولوية،
 *    ويُعتمد الأحدث منها كما هو بالضبط (بدون دمج، وبدون صلاحيات افتراضية).
 * 2) إذا لم تحمل أي نسخة adminUpdatedAt (حسابات قديمة لم يُعَد حفظها بعد) نعتمد السلوك القديم:
 *    الأحدث حسب _localUpdated/updatedAt، ومع صلاحيات فارغة نأخذ صلاحيات أحدث نسخة غير فارغة.
 * 3) تسجيل الدخول لا يكتب الصلاحيات إطلاقاً ولا يغيّر الطوابع الزمنية.
 */

export type ProfileSource = { key: string; data: any };

const toMillis = (v: any): number => {
  if (!v) return 0;
  if (typeof v === 'number') return v;
  if (typeof v?.toMillis === 'function') return v.toMillis();
  if (typeof v?.seconds === 'number') return v.seconds * 1000;
  const t = new Date(v).getTime();
  return isNaN(t) ? 0 : t;
};

export const adminStamp = (d: any): number => {
  const explicitAdmin = toMillis(d?.adminUpdatedAt);
  const customLocal = (d?.permissionsCustomized === true && d?.preservePermissions === true)
    ? (toMillis(d?._localUpdated) || toMillis(d?.updatedAt))
    : 0;
  return Math.max(explicitAdmin, customLocal);
};

export const legacyStamp = (d: any): number =>
  toMillis(d?._localUpdated) || toMillis(d?.updatedAt) || toMillis(d?.createdAt);

const hasPerms = (d: any) =>
  Boolean(d?.permissions && typeof d.permissions === 'object' && !Array.isArray(d.permissions) && Object.keys(d.permissions).length > 0);

const IDENTITY_FALLBACK_KEYS = [
  'name',
  'displayName',
  'username',
  'email',
  'authEmail',
  'authEmails',
  'officialId',
  'department',
  'workplace',
  'unit',
  'jobTitle',
  'position',
  'education',
  'photoURL',
  'phone',
  'phoneNumber',
] as const;

function enrichMissingIdentity(chosen: ProfileSource, allSources: ProfileSource[], uid: string): ProfileSource {
  const docSources = allSources
    .filter((s) => s !== chosen && !s.key.startsWith('custom:') && s.data && typeof s.data === 'object')
    .sort((a, b) => {
      const diff = (adminStamp(b.data) || legacyStamp(b.data)) - (adminStamp(a.data) || legacyStamp(a.data));
      if (diff !== 0) return diff;
      if (a.key === uid) return -1;
      if (b.key === uid) return 1;
      return 0;
    });
  if (docSources.length === 0) return chosen;

  const merged = { ...chosen.data };
  let filled = false;
  for (const field of IDENTITY_FALLBACK_KEYS) {
    if (merged[field] === undefined || merged[field] === null || merged[field] === '') {
      const donor = docSources.find((ds) => ds.data[field] !== undefined && ds.data[field] !== null && ds.data[field] !== '');
      if (donor) {
        merged[field] = donor.data[field];
        filled = true;
      }
    }
  }
  return filled ? { key: chosen.key, data: merged } : chosen;
}

export function pickProfileSource(sources: ProfileSource[], uid: string): ProfileSource | null {
  const list = sources.filter((s) => s && s.data && typeof s.data === 'object');
  if (list.length === 0) return null;

  const stamped = list.filter((s) => adminStamp(s.data) > 0);
  if (stamped.length > 0) {
    stamped.sort((a, b) => {
      const diff = adminStamp(b.data) - adminStamp(a.data);
      if (diff !== 0) return diff;
      // عند تساوي الختم الزمني نفضل وثيقة users_login الكاملة على مدخل custom_user_perms المختصر
      const aCustom = a.key.startsWith('custom:') ? 1 : 0;
      const bCustom = b.key.startsWith('custom:') ? 1 : 0;
      if (aCustom !== bCustom) return aCustom - bCustom;
      if (a.key === uid) return -1;
      if (b.key === uid) return 1;
      return 0;
    });
    return enrichMissingIdentity(stamped[0], list, uid);
  }

  // سلوك الحسابات القديمة
  const sorted = [...list].sort((a, b) => {
    const diff = legacyStamp(b.data) - legacyStamp(a.data);
    if (diff !== 0) return diff;
    if (a.key === uid) return -1;
    if (b.key === uid) return 1;
    return 0;
  });
  const top = sorted[0];
  if (!hasPerms(top.data) && !top.data?.permissionsCustomized) {
    const withPerms = sorted.find((s) => hasPerms(s.data));
    if (withPerms) {
      return enrichMissingIdentity({
        key: top.key,
        data: {
          ...top.data,
          permissions: withPerms.data.permissions,
          permissionActions: withPerms.data.permissionActions || top.data.permissionActions || {},
          notifications: withPerms.data.notifications || top.data.notifications || {},
        },
      }, list, uid);
    }
  }
  return enrichMissingIdentity(top, list, uid);
}

/** المفاتيح المحتملة لحساب المستخدم في users_login وفي system_settings/custom_user_perms */
export function candidateKeysFor(uid: string, email?: string | null) {
  // يحذف لاحقة «مفتاح الدخول» (اسم--kxxxx) حتى يُربط الحساب بوثيقة اسم المستخدم نفسها
  const username = String(email || '').split('@')[0].toLowerCase().trim().replace(/--k[0-9a-z]+$/i, '');
  const underscore = username.replace(/\./g, '_');
  const dot = username.replace(/_/g, '.');
  const docIds = Array.from(new Set([uid, username, underscore, dot].filter(Boolean)));
  const customKeys = Array.from(new Set([username, underscore, dot, uid, uid?.toLowerCase()].filter(Boolean)));
  return { username, docIds, customKeys };
}
