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

/** هل الصلاحية ممنوحة بأي مستوى فعلي (عرض أو تعديل أو حذف/كامل)؟ */
export function isPermGranted(v: any): boolean {
  if (!v || v === 'none' || v === 'false') return false;
  return v === 'view' || isWriteLevel(v) || v === 'view_only';
}

const STAFF_MGMT_ONLY_KEYS = new Set(['fp_staff_table', 'central_staff', 'staff_table', 'staff', 'staff_directory']);

const PARENT_SUBKEY_GROUPS: Array<{ parent: string; children: string[] }> = [
  { parent: 'admin_archive', children: ['admin_incoming_mail', 'admin_outgoing_mail'] },
  {
    parent: 'u_fingerprint',
    children: [
      'fp_morning_status', 'fp_attendance', 'fp_missions', 'fp_leaves',
      'fp_time_offs', 'fp_overtime', 'fp_work_duties', 'fp_absences', 'fp_sick_leaves',
    ],
  },
  { parent: 'correspondence', children: ['minister', 'deputy'] },
  { parent: 'southern_positions', children: ['southern_admin', 'southern_products', 'southern_factories', 'southern_stations'] },
  { parent: 'middle_euphrates_positions', children: ['middle_euphrates_admin', 'middle_euphrates_products', 'middle_euphrates_factories', 'middle_euphrates_stations'] },
  { parent: 'central_positions', children: ['central_admin', 'central_products', 'central_factories', 'central_stations'] },
  { parent: 'western_positions', children: ['western_admin', 'western_products', 'western_factories', 'western_stations', 'western_hse'] },
  { parent: 'u_admin', children: ['private_transport_incoming_mail', 'private_transport_outgoing_mail', 'private_transport_archive'] },
  { parent: 'u_stats', children: ['private_transport_reliability', 'private_transport_accreditation_stations', 'private_transport_drivers'] },
  { parent: 'u_loading_sites', children: ['private_transport_tanker_reports'] },
];

const DIVISION_RUNTIME_BLUEPRINTS: Array<{
  mainKey: string;
  standardKeys: string[];
  headOnlyKeys: string[];
}> = [
  {
    mainKey: 'admin_and_it',
    standardKeys: [
      'admin_and_it', 'admin_morning_status', 'admin_forms', 'admin_instructions',
      'admin_stationery', 'admin_archive', 'admin_incoming_mail', 'admin_outgoing_mail',
      'u_fingerprint', 'fp_morning_status', 'fp_attendance', 'fp_missions', 'fp_leaves',
      'fp_time_offs', 'fp_overtime', 'fp_work_duties', 'fp_absences', 'fp_sick_leaves',
      'fp_staff_table', 'u_incoming', 'u_outgoing', 'u_archive', 'u_papers', 'admin_inquiries',
    ],
    headOnlyKeys: ['admin_staff_mail', 'admin_staff_evaluations', 'admin_staff_activity_log'],
  },
  {
    mainKey: 'logistics_follow_up',
    standardKeys: [
      'logistics_follow_up', 'logistics_morning_status', 'logistics_incoming_mail',
      'logistics_outgoing_mail', 'archive', 'committees', 'u_investigative_committees',
      'electronic_systems', 'correspondence', 'logistics_stationery', 'minister', 'deputy', 'generators',
    ],
    headOnlyKeys: ['logistics_staff_mail', 'logistics_staff_evaluations', 'logistics_staff_activity_log', 'logistics_suggestions'],
  },
  {
    mainKey: 'southern_follow_up',
    standardKeys: [
      'southern_follow_up', 'southern_morning_status', 'southern_incoming_mail',
      'southern_outgoing_mail', 'southern_archive', 'u_depots_south', 'u_tech_south',
      'southern_positions', 'southern_admin', 'southern_products', 'southern_factories',
      'southern_stations', 'southern_stationery',
    ],
    headOnlyKeys: ['southern_staff_mail', 'southern_staff_evaluations', 'southern_staff_activity_log', 'southern_suggestions'],
  },
  {
    mainKey: 'middle_euphrates_follow_up',
    standardKeys: [
      'middle_euphrates_follow_up', 'middle_euphrates_morning_status', 'middle_euphrates_incoming_mail',
      'middle_euphrates_outgoing_mail', 'middle_euphrates_archive', 'u_depots_middle', 'u_tech_middle',
      'middle_euphrates_positions', 'middle_euphrates_admin', 'middle_euphrates_products',
      'middle_euphrates_factories', 'middle_euphrates_stations', 'middle_euphrates_stationery',
    ],
    headOnlyKeys: ['middle_euphrates_staff_mail', 'middle_euphrates_staff_evaluations', 'middle_euphrates_staff_activity_log', 'middle_euphrates_suggestions'],
  },
  {
    mainKey: 'central_follow_up',
    standardKeys: [
      'central_follow_up', 'central_morning_status', 'central_incoming_mail',
      'central_outgoing_mail', 'central_archive', 'u_tech_hq', 'u_tech_baghdad',
      'u_elec_stations', 'u_depots_private_trans', 'u_heavy_trans', 'central_positions',
      'central_admin', 'central_products', 'central_factories', 'central_stations',
      'central_inquiries', 'central_stationery',
    ],
    headOnlyKeys: ['central_staff_mail', 'central_staff_evaluations', 'central_staff_activity_log', 'central_suggestions'],
  },
  {
    mainKey: 'western_follow_up',
    standardKeys: [
      'western_follow_up', 'western_morning_status', 'western_incoming_mail',
      'western_outgoing_mail', 'western_archive', 'u_depots_west', 'u_tech_west',
      'western_positions', 'western_admin', 'western_products', 'western_factories',
      'western_stations', 'western_hse', 'hse_monthly_performance_report', 'western_stationery',
    ],
    headOnlyKeys: ['western_staff_mail', 'western_staff_evaluations', 'western_staff_activity_log', 'western_suggestions'],
  },
  {
    mainKey: 'tankers_follow_up',
    standardKeys: [
      'tankers_follow_up', 'tankers_morning_status', 'tankers_incoming_mail',
      'tankers_outgoing_mail', 'u_tankers_archive', 'u_tankers_baghdad', 'u_tankers_middle',
      'u_tankers_south', 'u_tankers_west', 'tankers_system', 'tankers_chat',
      'tankers_corrections', 'tankers_stationery',
    ],
    headOnlyKeys: ['tankers_staff_mail', 'tankers_staff_evaluations', 'tankers_staff_activity_log', 'tankers_suggestions'],
  },
  {
    mainKey: 'private_transport',
    standardKeys: [
      'private_transport', 'private_transport_morning_status', 'u_admin', 'u_stats',
      'u_loading_sites', 'private_transport_reliability', 'private_transport_accreditation_stations',
      'private_transport_drivers', 'private_transport_ban_lift', 'private_transport_incoming_mail',
      'private_transport_outgoing_mail', 'private_transport_archive', 'private_transport_tanker_reports',
      'private_transport_stationery',
    ],
    headOnlyKeys: ['private_transport_staff_mail', 'private_transport_staff_evaluations', 'private_transport_staff_activity_log', 'private_transport_suggestions'],
  },
  {
    mainKey: 'performance_spss',
    standardKeys: [
      'performance_spss', 'performance_morning_status', 'performance_org_chart',
      'performance_staff_directory', 'performance_spss_file', 'performance_quality',
      'performance_committees', 'performance_courses', 'performance_bonuses',
      'performance_archive', 'performance_stationery',
    ],
    headOnlyKeys: ['performance_division_heads_evaluations', 'performance_staff_mail', 'performance_staff_evaluations', 'performance_staff_activity_log'],
  },
  {
    mainKey: 'office_unit',
    standardKeys: ['office_unit', 'office_unit_morning_status', 'office_morning_status'],
    headOnlyKeys: ['office_unit_staff_mail', 'office_unit_staff_evaluations', 'office_unit_staff_activity_log'],
  },
  {
    mainKey: 'department_followup',
    standardKeys: [
      'department_followup', 'director_morning_status', 'director_follow_up',
      'manager_mail', 'director_incoming_mail', 'director_outgoing_mail',
      'mail_tracking', 'national_center_reports', 'stationery', 'director_stationery',
    ],
    headOnlyKeys: ['evaluations', 'director_leave_approvals', 'director_operations_log', 'director_staff_mail', 'director_staff_evaluations'],
  },
];

/**
 * اشتقاق صلاحيات الشعبة ووحداتها للمستخدم الداخلي في الذاكرة فقط (دون تغيير السجل الخام في صفحة /users):
 * 1) إذا مُنح «الرئيسية للشعبة» فقط دون تحديد صفحات فرعية في تلك الشعبة → يرث وحدات وصفحات الشعبة القياسية بنفس المستوى (دون صفحات متابعة الموظفين الحساسة).
 * 2) إذا مُنح صفحة أو وحدة فرعية داخل الشعبة دون تفعيل «الرئيسية للشعبة» → يُفتح له غلاف الشعبة ('view') ليصل إلى وحدته الممنوحة دون رسالة حجب.
 * 3) إذا مُنح عنوان مجموعة فرعية (مثل المواقف أو المراسلات) دون تحديد تفرعاتها → يرث تفرعاتها بنفس المستوى.
 */
export function expandInternalDivisionPermissions<T extends Record<string, any>>(user: T): T {
  if (!user || typeof user !== 'object') return user;
  const isExt = Boolean(
    user.accountType !== 'internal' &&
    (user.accountType === 'external' || user.isExternalEntity === true || Boolean(user.externalEntity))
  );
  if (isExt) return user;

  const rawPerms = (user.permissions && typeof user.permissions === 'object' && !Array.isArray(user.permissions))
    ? user.permissions
    : {};
  const rawActions = (user.permissionActions && typeof user.permissionActions === 'object' && !Array.isArray(user.permissionActions))
    ? user.permissionActions
    : {};

  const nextPerms: Record<string, any> = { ...rawPerms };
  const nextActions: Record<string, any> = { ...rawActions };
  let changed = false;

  // 1) توسيع المجموعات الفرعية (مثل central_positions → central_admin/products/factories/stations) عند عدم تخصيص أي فرع منها
  for (const grp of PARENT_SUBKEY_GROUPS) {
    const parentVal = rawPerms[grp.parent];
    if (!isPermGranted(parentVal)) continue;
    const anyChildDefined = grp.children.some((ck) => rawPerms[ck] !== undefined);
    if (!anyChildDefined) {
      for (const ck of grp.children) {
        nextPerms[ck] = parentVal;
        if (rawActions[grp.parent] && !nextActions[ck]) {
          nextActions[ck] = rawActions[grp.parent];
        }
        changed = true;
      }
    }
  }

  // 2) مواءمة المفتاح الرئيسي للشعبة مع صفحاتها القياسية
  for (const bp of DIVISION_RUNTIME_BLUEPRINTS) {
    const mainVal = nextPerms[bp.mainKey];
    const subStandard = bp.standardKeys.filter((k) => k !== bp.mainKey);
    const allSubAndHead = [...subStandard, ...bp.headOnlyKeys];

    if (isPermGranted(mainVal)) {
      const hasAnyExplicitSub = allSubAndHead.some((k) => isPermGranted(nextPerms[k]) || nextPerms[k] === 'none');
      if (!hasAnyExplicitSub) {
        for (const sk of subStandard) {
          nextPerms[sk] = mainVal;
          if (rawActions[bp.mainKey] && !nextActions[sk]) {
            nextActions[sk] = rawActions[bp.mainKey];
          }
          changed = true;
        }
      }
    } else if (mainVal !== 'none') {
      const hasAnyNonStaffSub = allSubAndHead.some((k) => !STAFF_MGMT_ONLY_KEYS.has(k) && isPermGranted(nextPerms[k]));
      if (hasAnyNonStaffSub) {
        nextPerms[bp.mainKey] = 'view';
        changed = true;
      }
    }
  }

  if (!changed) return user;
  return {
    ...user,
    permissions: nextPerms,
    permissionActions: nextActions,
  };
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
