/**
 * صلاحيات الأزرار لكل صفحة (عرض، إضافة، تعديل، حذف، تصدير، طباعة، استيراد، اعتماد).
 *
 * التوافق مع النظام القديم:
 *  - permissions[pageKey] يبقى محفوظاً بالمستوى ('view' | 'edit' | 'delete') ويُشتق تلقائياً من الأزرار،
 *    فكل الصفحات التي تفحص المستوى تبقى تعمل كما هي.
 *  - permissionActions[pageKey] يحمل الأزرار بالتفصيل؛ إذا لم يوجد للحساب يُشتق من المستوى القديم
 *    بنفس السلوك السابق تماماً (فلا يتغير شيء على الحسابات الحالية قبل تعديلها).
 */

export type PermAction = 'view' | 'add' | 'edit' | 'delete' | 'export' | 'print' | 'import' | 'approve';
export type PermLevel = 'none' | 'view' | 'edit' | 'delete';
export type ActionSet = Record<PermAction, boolean>;

export const PERM_ACTIONS: { key: PermAction; label: string; hint: string; tone: string }[] = [
  { key: 'view', label: 'عرض', hint: 'فتح الصفحة وقراءة البيانات', tone: 'blue' },
  { key: 'add', label: 'إضافة', hint: 'إدخال قيد أو سجل جديد', tone: 'emerald' },
  { key: 'edit', label: 'تعديل', hint: 'تعديل القيود الموجودة وإرفاق الكتب', tone: 'amber' },
  { key: 'delete', label: 'حذف', hint: 'حذف القيود والمرفقات', tone: 'rose' },
  { key: 'import', label: 'استيراد', hint: 'رفع ملف إكسل أو Word مملوء', tone: 'purple' },
  { key: 'export', label: 'تصدير', hint: 'تنزيل إكسل أو نموذج فارغ', tone: 'teal' },
  { key: 'print', label: 'طباعة', hint: 'طباعة وحفظ PDF', tone: 'slate' },
  { key: 'approve', label: 'اعتماد', hint: 'المصادقة والاعتماد والإرسال النهائي', tone: 'indigo' },
];

export const ALL_ACTION_KEYS: PermAction[] = PERM_ACTIONS.map((a) => a.key);

export const emptyActions = (): ActionSet =>
  ({ view: false, add: false, edit: false, delete: false, export: false, print: false, import: false, approve: false });

/** تحويل المستوى القديم إلى أزرار — يطابق ما كان مسموحاً سابقاً بكل مستوى */
export function actionsFromLevel(level: any): ActionSet {
  const a = emptyActions();
  const lv = String(level || 'none');
  if (lv === 'none' || lv === 'false' || lv === '') return a;
  // أي صلاحية وصول كانت تسمح سابقاً بالعرض والتصدير والطباعة
  a.view = true; a.export = true; a.print = true;
  if (lv === 'edit' || lv === 'delete' || lv === 'manager' || lv === 'add' || lv === 'true') {
    a.add = true; a.edit = true; a.import = true; a.approve = true;
  }
  if (lv === 'delete' || lv === 'manager') a.delete = true;
  return a;
}

/** اشتقاق المستوى القديم من الأزرار (حتى تبقى فحوصات المستوى في الصفحات صحيحة) */
export function levelFromActions(actions: Partial<ActionSet> | undefined | null): PermLevel {
  if (!actions || !actions.view) return 'none';
  if (actions.delete) return 'delete';
  if (actions.add || actions.edit || actions.import || actions.approve) return 'edit';
  return 'view';
}

/** تنظيف مجموعة الأزرار: إلغاء العرض يلغي الكل، وأي زر يتطلب العرض */
export function normalizeActions(actions: Partial<ActionSet>): ActionSet {
  const a = { ...emptyActions(), ...actions } as ActionSet;
  const anyOther = ALL_ACTION_KEYS.some((k) => k !== 'view' && a[k]);
  if (anyOther) a.view = true;
  return a;
}

/** قوالب جاهزة سريعة */
export const ACTION_PRESETS: { id: string; label: string; hint: string; actions: ActionSet }[] = [
  { id: 'none', label: 'بدون', hint: 'إلغاء الوصول', actions: emptyActions() },
  { id: 'viewer', label: 'اطلاع', hint: 'عرض + طباعة + تصدير', actions: { ...emptyActions(), view: true, print: true, export: true } },
  { id: 'entry', label: 'مدخل بيانات', hint: 'عرض + إضافة + تعديل + استيراد + تصدير + طباعة', actions: { ...emptyActions(), view: true, add: true, edit: true, import: true, export: true, print: true } },
  { id: 'supervisor', label: 'مشرف', hint: 'مدخل بيانات + اعتماد', actions: { ...emptyActions(), view: true, add: true, edit: true, import: true, export: true, print: true, approve: true } },
  { id: 'full', label: 'كامل', hint: 'كل الأزرار بما فيها الحذف', actions: { view: true, add: true, edit: true, delete: true, export: true, print: true, import: true, approve: true } },
];

export function presetIdOf(actions: Partial<ActionSet> | undefined): string | null {
  const a = normalizeActions(actions || {});
  const hit = ACTION_PRESETS.find((p) => ALL_ACTION_KEYS.every((k) => Boolean(p.actions[k]) === Boolean(a[k])));
  return hit ? hit.id : null;
}

const isAdminLike = (user: any) => {
  const role = String(user?.role || '').toLowerCase();
  return role === 'admin' || role === 'programmer' || user?.isProgrammer === true;
};

/** الأزرار الفعلية لصفحة معينة لهذا الحساب */
export function getUserActions(user: any, pageKey: string): ActionSet {
  if (!user || !pageKey) return emptyActions();
  if (isAdminLike(user)) {
    const all = emptyActions(); ALL_ACTION_KEYS.forEach((k) => { all[k] = true; }); return all;
  }
  const level = user?.permissions?.[pageKey];
  // الأزرار الصريحة لا تُعتمد إلا إذا كانت الصفحة نفسها ممنوحة (حتى لا تبقى أزرار يتيمة بعد سحب الصفحة)
  if (!level || level === 'none' || level === false) return emptyActions();
  const explicit = user?.permissionActions?.[pageKey];
  if (explicit && typeof explicit === 'object') return normalizeActions(explicit);
  return actionsFromLevel(level);
}

const isExplicit = (user: any, k: string) => {
  const lv = user?.permissions?.[k];
  return Boolean(k && lv && lv !== 'none' && user?.permissionActions?.[k] && typeof user.permissionActions[k] === 'object');
};

/** هل يملك الحساب أزراراً محددة صراحة لأي من هذه الصفحات؟ */
export function hasExplicitActions(user: any, pageKeys: string | string[]): boolean {
  const keys = Array.isArray(pageKeys) ? pageKeys : [pageKeys];
  return keys.some((k) => isExplicit(user, k));
}

/** هل يُسمح بالزر على أي من الصفحات المعطاة */
export function canDo(user: any, pageKeys: string | string[], action: PermAction): boolean {
  const keys = (Array.isArray(pageKeys) ? pageKeys : [pageKeys]).filter(Boolean);
  if (isAdminLike(user)) return true;
  // إذا حدّد المبرمج أزراراً صريحة لأي من هذه الصفحات، فهي وحدها التي تقرر (لا يغلبها مستوى قديم)
  const explicitKeys = keys.filter((k) => isExplicit(user, k));
  const scope = explicitKeys.length > 0 ? explicitKeys : keys;
  return scope.some((k) => getUserActions(user, k)[action]);
}

/** مستوى يسمح بالكتابة (الحذف يتضمن التعديل دائماً) */
export function isWriteLevel(v: any): boolean {
  return v === 'edit' || v === 'delete' || v === 'manager' || v === 'full' || v === 'add' || v === true || v === 'true';
}

/* ───────── أدوات متابعة الموظفين داخل كل شعبة/وحدة (بريد محال، تقييم، سجل حركات، اقتراحات) ─────────
 * كانت تظهر لمسؤول الشعبة فقط. صارت صفحات في الصلاحيات لكل شعبة: `<الشعبة>_staff_evaluations` ...
 * المسؤول يبقى يراها تلقائياً، وغيره يراها إذا مُنحت له.
 */
const STAFF_TOOL_ALIASES: Record<string, string> = {
  activity_logs: 'staff_activity_log',
  activity_log: 'staff_activity_log',
};
const STAFF_TOOL_LEGACY = new Set(['staff_mail', 'staff_evaluations', 'staff_activity_log']);

export function staffToolKey(prefix: string, tool: string): string {
  const p = prefix === 'department_followup' ? 'director' : prefix;
  const t = STAFF_TOOL_ALIASES[tool] || tool;
  return `${p}_${t}`;
}

/** هل مُنح الحساب هذه الأداة بالصلاحيات (بدون النظر للمنصب)؟ */
export function hasStaffToolPerm(user: any, prefix: string, tool: string, action: PermAction = 'view'): boolean {
  if (!user || !prefix) return false;
  if (isAdminLike(user)) return true;
  const t = STAFF_TOOL_ALIASES[tool] || tool;
  const keys = [staffToolKey(prefix, t)];
  // المفاتيح العامة القديمة كانت تعمل في شعبة الإدارة فقط — تبقى كذلك حتى لا يتوسع وصول أحد دون قصد
  if (prefix === 'admin' && STAFF_TOOL_LEGACY.has(t)) keys.push(t);
  return canDo(user, keys, action);
}
