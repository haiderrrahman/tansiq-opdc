/**
 * نطاق اللجان التحقيقية لكل حساب: أي فروع وهيئات تظهر له لجانها (المؤقتة والدائمية) وأين تُحفظ قضاياه.
 *
 * الترتيب:
 *  1) المبرمج/المسؤول/مدير القسم وكادر شعبة المتابعة اللوجستية (مالكة اللجان) ← كل اللجان (null) دائماً.
 *  2) نطاق صريح يحدده المسؤول من صفحة الصلاحيات (committeeEntities) ← هو وحده الحاكم.
 *  2ب) موظف داخلي له صلاحية وحدة اللجان ← كل اللجان.
 *     «ALL» = كل اللجان.
 *  3) حساب جهة خارجية (فرع/هيأة) ← جهاته المسجلة.
 *  4) موظف داخلي مكان عمله فرع توزيعي صريح (مثل «فرع واسط») ← ذلك الفرع.
 *  5) غير ذلك ← بلا تقييد (السلوك السابق لكادر القسم).
 */
import {
  isProgrammerRole,
  isExternalEntityUser,
  getUserExternalEntities,
  getUserExternalEntity,
  extractBranchFromWorkplace,
} from '@/lib/departments';

export const COMMITTEE_SCOPE_ALL = 'ALL';
export const HQ_SCOPE_ENTITY = 'مقر الشركة / بغداد';

/** الجهات التي يمكن للمسؤول اختيارها في صفحة الصلاحيات */
export const COMMITTEE_SCOPE_OPTIONS: { group: string; items: string[] }[] = [
  { group: 'مقر الشركة', items: [HQ_SCOPE_ENTITY] },
  { group: 'الهيئات التوزيعية', items: ['هيأة توزيع الجنوب', 'هيأة توزيع الفرات الأوسط', 'هيأة توزيع الشمال والغربية', 'هيأة توزيع بغداد'] },
  {
    group: 'فروع المحافظات',
    items: ['فرع البصرة', 'فرع ميسان', 'فرع ذي قار', 'فرع واسط', 'فرع بابل', 'فرع النجف الأشرف', 'فرع كربلاء المقدسة', 'فرع الديوانية', 'فرع المثنى', 'فرع الأنبار', 'فرع نينوى', 'فرع كركوك', 'فرع صلاح الدين', 'فرع ديالى'],
  },
];

const FULL_ROLES = ['admin', 'department_manager', 'director', 'مدير قسم', 'مدير القسم'];

const asList = (v: any): string[] =>
  (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,،\n]/) : [])
    .map((s: any) => String(s ?? '').trim())
    .filter(Boolean);

function isLogisticsStaff(u: any): boolean {
  const s = [u?.department, Array.isArray(u?.workplace) ? u.workplace.join(' ') : u?.workplace, u?.divisionId, u?.division]
    .filter(Boolean).map(String).join(' ');
  return /المتابعة اللوجستية|اللوجستي|logistics/i.test(s);
}

function hasCommitteesPermission(u: any): boolean {
  const perms = u?.permissions || {};
  return ['committees', 'u_investigative_committees', 'logistics_committees'].some((k) => {
    const v = perms[k];
    return Boolean(v && v !== 'none' && v !== false);
  });
}

/** null = كل اللجان، وإلا قائمة الجهات المسموح بها */
export function getCommitteeScope(user: any): string[] | null {
  if (!user) return null;
  if (isProgrammerRole(user)) return null;
  const role = String(user.role || '').toLowerCase().trim();
  if (FULL_ROLES.includes(role)) return null;

  // كادر شعبة المتابعة اللوجستية (مالكة وحدة اللجان): كل اللجان المؤقتة والدائمية والقضايا دائماً،
  // وتعمل كل الفلاتر عليها (فرع/هيأة/مقر الشركة) حتى لو وُضع له نطاق جهات سابقاً
  if (isLogisticsStaff(user)) return null;

  // 2) نطاق صريح من المسؤول
  const explicit = asList(user.committeeEntities);
  if (explicit.length) return explicit.includes(COMMITTEE_SCOPE_ALL) ? null : explicit;

  const external = isExternalEntityUser(user);
  // موظف داخلي (غير حساب فرع/هيأة خارجي) مُنح صلاحية الدخول لوحدة اللجان في شعبة اللوجستية ← كل اللجان
  if (!external && hasCommitteesPermission(user)) return null;

  // 3) جهة خارجية
  if (external) {
    const ents = getUserExternalEntities(user);
    if (ents.length) return ents;
    const one = getUserExternalEntity(user);
    return one ? [one] : []; // جهة خارجية بلا جهة محددة: لا يرى إلا ما أدخله بنفسه
  }

  // 4) موظف داخلي يعمل في فرع توزيعي صريح
  const wp = Array.isArray(user.workplace) ? user.workplace.join(' ') : user.workplace;
  const branch = extractBranchFromWorkplace(user.assignedBranch) || extractBranchFromWorkplace(wp);
  if (branch) return [`فرع ${branch}`];

  return null;
}

/** هل الجهة تمثل مقر الشركة/بغداد؟ */
export function scopeIncludesHq(scope: string[] | null): boolean {
  if (scope === null) return true;
  return scope.some((e) => /مقر/.test(e));
}
