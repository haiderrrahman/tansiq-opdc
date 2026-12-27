/**
 * جدول ملاك ومنتسبي وعقود القسم بتصميم ملف SPSS / Excel:
 *  - الأعمدة وترتيبها محفوظة في system_settings/staff_table_schema (قابلة لإعادة التسمية والإضافة والحذف والترتيب)
 *  - قيم الأعمدة العادية في سجل الموظف (sheet) بجدول الملاك، والقيم الحساسة في مجموعة محمية staff_sensitive
 *  - أعمدة مربوطة (bind) بحقول النظام الأساسية حتى تبقى الهيكلية والبصمة والموقف الصباحي والاستمارات تعتمد عليها
 */
export type SheetBind = 'name' | 'jobTitle' | 'education' | 'grade' | 'department' | 'unit' | 'employmentType' | 'employmentStatus' | 'statusUntil' | 'statusNotes' | 'position' | 'fingerprintNumber';

export type SheetColumn = {
  key: string;
  label: string;
  /** حقل في سجل الموظف تُقرأ منه القيمة وتُكتب إليه (حقول يعتمد عليها النظام) */
  bind?: SheetBind;
  /** قيمة حساسة: تُخزن في staff_sensitive وتظهر للمخولين بتعديل الملاك فقط */
  sensitive?: boolean;
  /** اسم عمود ملف SPSS/Excel الذي يُستورد منه */
  source?: string;
  /** حقل استمارة شؤون الموظفين الذي يُعرض منه عند فراغ الخلية */
  formKey?: string;
};

export const SHEET_SCHEMA_DOC = ['system_settings', 'staff_table_schema'] as const;
export const SENSITIVE_COLLECTION = 'staff_sensitive';

export const normHeader = (v: any) => String(v ?? '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/[ًٌٍَُِّْـ]/g, '').replace(/[_\s]+/g, ' ').trim();
/** مفتاح ثابت للعمود من اسم عموده في الملف */
export const columnKeyFromHeader = (h: string) => 'x_' + normHeader(h).replace(/\s+/g, '_');
export const prettyLabel = (h: string) => String(h || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();

/** أعمدة الملف الحساسة (شخصية) */
const SENSITIVE_HEADERS = new Set([
  'اسم_الام_الثلاثي', 'رقم_البطاقة_الموحدة', 'المواليد_يوم', 'المواليد_شهر', 'المواليد_سنة', 'حالة_الاجتماعية',
  'رقم_البطاقة_تموينية', 'رقم_المركز_التمويني', 'جهة_الاصدار', 'اسم_المركز_التمويني', 'القومية', 'الديانة',
  'عنوان_السكن', 'محلة_زقاق_دار',
].map(normHeader));
export const isSensitiveHeader = (h: string) => SENSITIVE_HEADERS.has(normHeader(h));

/** أعمدة الملف المربوطة بحقول النظام */
const BIND_BY_HEADER: Record<string, SheetBind> = {
  [normHeader('الاسم_الرباعي_واللقب')]: 'name',
  [normHeader('العنوان_الوظيفي')]: 'jobTitle',
  [normHeader('التحصيل_الدراسي')]: 'education',
  [normHeader('الدرجة_الوظيفية')]: 'grade',
  [normHeader('الشعبة')]: 'department',
};
export const bindForHeader = (h: string): SheetBind | undefined => BIND_BY_HEADER[normHeader(h)];

/** ترتيب أعمدة ملف الملاك الرسمي (SPSS) */
export const SPSS_HEADERS = [
  'الاسم_الرباعي_واللقب', 'اسم_الام_الثلاثي', 'الاسم_1', 'الاسم_2', 'الاسم_3', 'الاسم_4', 'اللقب', 'الرقم_الوظيفي_الموحد',
  'رقم_البطاقة_الموحدة', 'رقم_الموظف', 'الجنس', 'المواليد_يوم', 'المواليد_شهر', 'المواليد_سنة', 'حالة_الاجتماعية',
  'التحصيل_الدراسي', 'الاختصاص_العام', 'الاختصاص_الدقيق', 'الدرجة_الوظيفية', 'العنوان_الوظيفي', 'تاريخ_تعيين_الموظف',
  'تاريخ_التعيين', 'الخدمة_المضافة', 'عدد_الخدمة_يوم', 'عدد_الخدمة_شهر', 'عدد_الخدمة_سنة', 'تفاصيل_الخدمة', 'مقر_العمل',
  'القسم', 'الشعبة', 'الوحدة', 'اسم_الجامعة_المعهد', 'الجهة_المانحة_للشهادة', 'نوع_الدراسة', 'رقم_البطاقة_تموينية',
  'رقم_المركز_التمويني', 'جهة_الاصدار', 'اسم_المركز_التمويني', 'القومية', 'الديانة', 'عنوان_السكن', 'محلة_زقاق_دار',
  'اجازات', 'الشركة', 'الفئات', 'سنوات', 'المنصب', 'وكلاء', 'اسم_المسؤولية', 'الموظف', 'خارجون', 'المحافظات',
  'الدبلوم', 'صفة_الموظف', 'الملاحظات',
];

/** أسماء أعمدة بديلة في ملف العقود تُعامل كعمود ملف الملاك نفسه */
const HEADER_ALIASES: Record<string, string> = {
  [normHeader('عدد_سنوات_الخدمة_المضافة')]: 'الخدمة_المضافة',
};
export const canonicalHeader = (h: string) => HEADER_ALIASES[normHeader(h)] || h;

/** ربط أعمدة ملف الملاك الرسمي بمفاتيح استمارة شؤون الموظفين لملء الخلايا الفارغة تلقائياً */
const FORM_KEY_BY_HEADER: Record<string, string> = {
  [normHeader('اسم_الام_الثلاثي')]: 'motherFullName3',
  [normHeader('الجنس')]: 'gender',
  [normHeader('رقم_البطاقة_الموحدة')]: 'unifiedCardNumber',
  [normHeader('حالة_الاجتماعية')]: 'maritalStatus',
  [normHeader('الحالة_الاجتماعية')]: 'maritalStatus',
  [normHeader('الرقم_الوظيفي_الموحد')]: 'unifiedJobNumber',
  [normHeader('تاريخ_تعيين_الموظف')]: 'hireStartDate',
  [normHeader('تاريخ_التعيين')]: 'hireStartDate',
  [normHeader('الاختصاص_الدقيق')]: 'appointmentSpecialization',
  [normHeader('التحصيل_الدراسي')]: 'appointmentDegree',
  [normHeader('الدرجة_الوظيفية')]: 'currentGrade',
  [normHeader('العنوان_الوظيفي')]: 'currentJobTitle',
  [normHeader('المنصب')]: 'jobPosition',
  [normHeader('الشعبة')]: 'divisionName',
  [normHeader('المحافظات')]: 'residenceGov',
  [normHeader('نوع_الدراسة')]: 'studyType',
};

export const formKeyForHeader = (h?: string): string | undefined =>
  h ? FORM_KEY_BY_HEADER[normHeader(h)] : undefined;

export const columnFromHeader = (rawHeader: string): SheetColumn => {
  const h = canonicalHeader(rawHeader);
  const bind = bindForHeader(h);
  const fk = formKeyForHeader(h);
  const col: SheetColumn = { key: bind === 'name' ? 'name' : columnKeyFromHeader(h), label: prettyLabel(h), source: normHeader(h) };
  if (bind) col.bind = bind;
  if (isSensitiveHeader(h)) col.sensitive = true;
  if (fk) col.formKey = fk;
  return col;
};

/** أعمدة يعتمد عليها النظام وغير موجودة بالملف + أعمدة استمارة شؤون الموظفين المكمّلة لجدول الملاك */
export const EXTRA_COLUMNS: SheetColumn[] = [
  { key: 'sys_employmentType', label: 'نوع التعيين (ملاك / عقد)', bind: 'employmentType' },
  { key: 'sys_status', label: 'الحالة الوظيفية (مستمر / مجاز / منسب)', bind: 'employmentStatus' },
  { key: 'sys_statusUntil', label: 'الحالة لغاية تاريخ (تنتهي وتعود مستمر)', bind: 'statusUntil' },
  { key: 'sys_statusNote', label: 'تفاصيل الحالة (الأمر / الجهة / السبب)', bind: 'statusNotes' },
  { key: 'sys_position', label: 'المنصب في النظام (الهيكلية والصلاحيات)', bind: 'position' },
  { key: 'sys_unit', label: 'الوحدة في النظام', bind: 'unit' },
  { key: 'sys_fingerprint', label: 'رقم البصمة', bind: 'fingerprintNumber' },
  { key: 'sys_actualService', label: 'الخدمة الفعلية' },
  { key: 'sys_fullService', label: 'الخدمة الكاملة' },
  { key: 'f_stage', label: 'المرحلة الوظيفية الحالية', formKey: 'currentStage' },
  { key: 'f_isDeputedOutside', label: 'منسب خارج المؤسسة', formKey: 'isDeputedOutside' },
  { key: 'f_children', label: 'عدد الأطفال المشمولين بمخصصات الأطفال', sensitive: true, formKey: 'childrenAllowanceCount' },
  { key: 'f_resGov', label: 'عنوان السكن: المحافظة', sensitive: true, formKey: 'residenceGov' },
  { key: 'f_resDistrict', label: 'عنوان السكن: القضاء', sensitive: true, formKey: 'residenceDistrict' },
  { key: 'f_resSub', label: 'عنوان السكن: الناحية', sensitive: true, formKey: 'residenceSubdistrict' },
  { key: 'f_inServiceDegree', label: 'الشهادة الحاصل عليها أثناء الوظيفة', formKey: 'inServiceDegree' },
  { key: 'f_inServiceSpec', label: 'الاختصاص الدقيق للشهادة أثناء الوظيفة', formKey: 'inServiceSpecialization' },
  { key: 'f_studyLocation', label: 'موقع الدراسة (داخل / خارج العراق)', formKey: 'studyLocation' },
  { key: 'f_studyCountry', label: 'بلد الدراسة (خارج العراق)', formKey: 'studyCountry' },
  { key: 'f_equivalencyOrder', label: 'أمر معادلة الشهادة', formKey: 'degreeEquivalencyOrder' },
  { key: 'f_martyrsLaw', label: 'مشمول بقانون مؤسسة الشهداء', sensitive: true, formKey: 'martyrsLaw' },
  { key: 'f_politicalPrisonersLaw', label: 'مشمول بقانون السجناء السياسيين', sensitive: true, formKey: 'politicalPrisonersLaw' },
  { key: 'f_politicalDismissalLaw', label: 'مشمول بقانون الفصل السياسي', sensitive: true, formKey: 'politicalDismissalLaw' },
  { key: 'f_minoritiesInfo', label: 'من ذوي الأقليات', sensitive: true, formKey: 'minoritiesInfo' },
  { key: 'f_phone', label: 'رقم الهاتف', sensitive: true },
  { key: 'f_blood', label: 'فصيلة الدم', sensitive: true },
];

export const DEFAULT_SHEET_COLUMNS: SheetColumn[] = [...SPSS_HEADERS.map(columnFromHeader), ...EXTRA_COLUMNS];

/* ───────── حساب الخدمة تلقائياً ───────── */
export type CalcKind = 'actual' | 'full';
/** عمود محسوب (غير قابل للتعديل): الخدمة الفعلية من تاريخ التعيين، والكاملة = الفعلية + المضافة */
export function calcKindOf(col: SheetColumn): CalcKind | null {
  if (col.key === 'sys_actualService') return 'actual';
  if (col.key === 'sys_fullService') return 'full';
  const l = normHeader(col.label);
  if (l.includes('الخدمه الفعليه')) return 'actual';
  if (l.includes('الخدمه الكامله')) return 'full';
  return null;
}

/** قيمة عمود ملف الملاك من سجل الموظف (sheet ثم hrFile) */
function fileValue(staff: any, header: string): string {
  const v = staff?.sheet?.[columnKeyFromHeader(header)];
  if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
  if (staff?.hrFile) {
    const src = normHeader(header);
    const hit = Object.entries(staff.hrFile).find(([k]) => normHeader(k) === src);
    if (hit && hit[1] !== undefined && hit[1] !== null) return String(hit[1]).trim();
  }
  return '';
}

const toLatinDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));

/** قراءة تاريخ بصيغ مختلفة: سنة/شهر/يوم أو يوم/شهر/سنة أو سنة فقط أو رقم تاريخ Excel */
export function parseLooseDate(raw: any): Date | null {
  if (raw === undefined || raw === null) return null;
  if (raw instanceof Date) return isNaN(raw.getTime()) ? null : raw;
  if (typeof raw === 'object' && typeof raw.toDate === 'function') { try { return raw.toDate(); } catch { return null; } }
  const s = toLatinDigits(String(raw)).trim();
  if (!s || s === '#NULL!') return null;
  if (/^\d{5}(\.\d+)?$/.test(s)) { // رقم تاريخ Excel
    const d = new Date(Math.round((Number(s) - 25569) * 86400000));
    return isNaN(d.getTime()) ? null : d;
  }
  if (/^\d{4}$/.test(s)) { const y = Number(s); return y > 1940 && y < 2100 ? new Date(y, 0, 1) : null; }
  const parts = s.split(/[\/\-.\sT]+/).filter(Boolean).slice(0, 3).map(Number);
  if (parts.length < 3 || parts.some((n) => !Number.isFinite(n))) return null;
  let [y, m, d] = parts;
  if (String(parts[0]).length !== 4 && String(parts[2]).length === 4) { d = parts[0]; m = parts[1]; y = parts[2]; }
  if (m > 12 && d <= 12) { const t = m; m = d; d = t; }
  if (y < 1940 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const out = new Date(y, m - 1, d);
  return isNaN(out.getTime()) ? null : out;
}

type Span = { y: number; m: number; d: number };
function diffSpan(from: Date, to: Date): Span | null {
  if (to < from) return null;
  let y = to.getFullYear() - from.getFullYear();
  let m = to.getMonth() - from.getMonth();
  let d = to.getDate() - from.getDate();
  if (d < 0) { m -= 1; d += new Date(to.getFullYear(), to.getMonth(), 0).getDate(); }
  if (m < 0) { y -= 1; m += 12; }
  return { y, m, d };
}
const num = (v: string) => { const n = Number(toLatinDigits(String(v || '')).replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0; };

/** تاريخ التعيين: التاريخ الكامل من الملف، ثم حقل النظام، ثم سنة التعيين */
export function hireDateOf(staff: any): Date | null {
  return parseLooseDate(fileValue(staff, 'تاريخ_تعيين_الموظف'))
    || parseLooseDate(staff?.hireDate) || parseLooseDate(staff?.appointmentDate) || parseLooseDate(staff?.joinDate)
    || parseLooseDate(fileValue(staff, 'تاريخ_التعيين'));
}

/** الخدمة المضافة بالسنوات والأشهر والأيام (أعمدة عدد الخدمة) */
export function addedServiceOf(staff: any): Span {
  let y = num(fileValue(staff, 'عدد_الخدمة_سنة'));
  let m = num(fileValue(staff, 'عدد_الخدمة_شهر'));
  let d = num(fileValue(staff, 'عدد_الخدمة_يوم'));
  if (y > 60) y = 0; // قيمة غير منطقية (مثل سنة تاريخ مكتوبة بالخطأ)
  if (m > 11) { y += Math.floor(m / 12); m %= 12; }
  if (d > 60) d = 0;
  return { y, m, d };
}

export function formatSpan(sp: Span | null): string {
  if (!sp) return '';
  const w = Math.floor(sp.d / 7);
  const d = sp.d % 7;
  const parts: string[] = [];
  if (sp.y) parts.push(`${sp.y} سنة`);
  if (sp.m) parts.push(`${sp.m} شهر`);
  if (w) parts.push(`${w} أسبوع`);
  if (d) parts.push(`${d} يوم`);
  return parts.length ? parts.join(' و ') : '0 يوم';
}

export function computeService(staff: any, kind: CalcKind, today: Date = new Date()): string {
  const hire = hireDateOf(staff);
  const actual = hire ? diffSpan(hire, today) : null;
  if (kind === 'actual') return formatSpan(actual);
  const add = addedServiceOf(staff);
  if (!actual && !add.y && !add.m && !add.d) return '';
  const base = actual || { y: 0, m: 0, d: 0 };
  let d = base.d + add.d;
  let m = base.m + add.m + Math.floor(d / 30); d %= 30;
  const y = base.y + add.y + Math.floor(m / 12); m %= 12;
  return formatSpan({ y, m, d });
}

/** القيمة المعروضة لخلية (المربوطة من سجل الموظف، الحساسة من المجموعة المحمية، والبقية من sheet أو استمارة شؤون الموظفين عند الفراغ) */
export function readCell(staff: any, col: SheetColumn, sensitive?: Record<string, any>, formValues?: Record<string, any>): string {
  const calc = calcKindOf(col);
  if (calc) return computeService(staff, calc);
  const isEmpty = (val: any) => val === undefined || val === null || String(val).trim() === '' || String(val).trim() === '#NULL!';
  let v: any = '';
  if (col.bind) v = staff?.[col.bind];
  else if (col.sensitive) v = sensitive?.[col.key];
  else v = staff?.sheet?.[col.key];
  if (isEmpty(v) && !col.bind && !col.sensitive && staff?.hrFile && col.source) {
    // سجلات أُضيفت بالإصدار السابق (قبل جدول الأعمدة)
    const hit = Object.entries(staff.hrFile).find(([k]) => normHeader(k) === col.source);
    if (hit) v = hit[1];
  }
  if (isEmpty(v) && formValues) {
    const fk = col.formKey || formKeyForHeader(col.source || col.label);
    if (fk && !isEmpty(formValues[fk])) {
      v = formValues[fk];
    } else {
      // استخراج يوم / شهر / سنة المواليد تلقائياً من تاريخ التولد في الاستمارة إذا كانت فارغة بجدول الملاك
      const srcNorm = normHeader(col.source || col.label);
      if (srcNorm === normHeader('المواليد_يوم') || srcNorm === normHeader('المواليد_شهر') || srcNorm === normHeader('المواليد_سنة')) {
        const dob = parseLooseDate(formValues.birthDate);
        if (dob) {
          if (srcNorm === normHeader('المواليد_يوم')) v = String(dob.getDate());
          else if (srcNorm === normHeader('المواليد_شهر')) v = String(dob.getMonth() + 1);
          else if (srcNorm === normHeader('المواليد_سنة')) v = String(dob.getFullYear());
        }
      }
    }
  }
  return isEmpty(v) ? '' : String(v);
}

/** فرز الموظفين بترتيب الملف (sheetOrder) ثم البقية بالاسم */
export function sortBySheetOrder<T extends { sheetOrder?: number; name?: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const ao = typeof a.sheetOrder === 'number' ? a.sheetOrder : Number.MAX_SAFE_INTEGER;
    const bo = typeof b.sheetOrder === 'number' ? b.sheetOrder : Number.MAX_SAFE_INTEGER;
    if (ao !== bo) return ao - bo;
    return String(a.name || '').localeCompare(String(b.name || ''), 'ar');
  });
}

/* ───────── ترتيب الأعمدة حسب الارتباط بالعمل ───────── */
/** مجموعات الأعمدة بالترتيب: كل عنصر مفتاح عمود أو اسم عمود الملف (يُطابق بعد التوحيد) */
const COLUMN_GROUPS: string[][] = [
  // 1. هوية الموظف
  ['name', 'الاسم_1', 'الاسم_2', 'الاسم_3', 'الاسم_4', 'اللقب', 'اسم_الام_الثلاثي', 'الجنس', 'رقم_الموظف', 'الرقم_الوظيفي_الموحد', 'sys_fingerprint'],
  // 2. التعيين والحالة والمنصب
  ['sys_employmentType', 'صفة_الموظف', 'sys_status', 'f_isDeputedOutside', 'الدرجة_الوظيفية', 'f_stage', 'العنوان_الوظيفي', 'المنصب', 'sys_position', 'اسم_المسؤولية', 'وكلاء', 'الفئات'],
  // 3. مكان العمل
  ['الشركة', 'مقر_العمل', 'القسم', 'الشعبة', 'الوحدة', 'sys_unit', 'المحافظات'],
  // 4. الخدمة
  ['تاريخ_تعيين_الموظف', 'تاريخ_التعيين', 'سنوات', 'sys_actualService', 'الخدمة_المضافة', 'تفاصيل_الخدمة', 'عدد_الخدمة_سنة', 'عدد_الخدمة_شهر', 'عدد_الخدمة_يوم', 'sys_fullService'],
  // 5. الشهادة والتحصيل
  ['التحصيل_الدراسي', 'الاختصاص_العام', 'الاختصاص_الدقيق', 'اسم_الجامعة_المعهد', 'الجهة_المانحة_للشهادة', 'f_studyLocation', 'نوع_الدراسة', 'f_studyCountry', 'f_equivalencyOrder', 'الدبلوم', 'f_inServiceDegree', 'f_inServiceSpec'],
  // 6. الإجازات والخروج
  ['اجازات', 'خارجون', 'الموظف'],
  // 7. البيانات الشخصية والشمول بالقوانين
  ['المواليد_يوم', 'المواليد_شهر', 'المواليد_سنة', 'حالة_الاجتماعية', 'f_children', 'رقم_البطاقة_الموحدة', 'القومية', 'الديانة', 'f_minoritiesInfo', 'f_martyrsLaw', 'f_politicalPrisonersLaw', 'f_politicalDismissalLaw', 'f_blood', 'f_phone'],
  // 8. السكن
  ['عنوان_السكن', 'f_resGov', 'f_resDistrict', 'f_resSub', 'محلة_زقاق_دار'],
  // 9. البطاقة التموينية
  ['رقم_البطاقة_تموينية', 'رقم_المركز_التمويني', 'اسم_المركز_التمويني', 'جهة_الاصدار'],
];
const NOTES_NAMES = new Set(['الملاحظات', 'ملاحظات'].map(normHeader));

const RANK = (() => {
  const m = new Map<string, number>();
  let r = 0;
  COLUMN_GROUPS.forEach((g) => g.forEach((n) => {
    if (!m.has(n)) m.set(n, r);
    const h = normHeader(n);
    if (!m.has('h:' + h)) m.set('h:' + h, r);
    r += 1;
  }));
  return m;
})();

function columnRank(c: SheetColumn): number | null {
  if (RANK.has(c.key)) return RANK.get(c.key)!;
  const calc = calcKindOf(c);
  if (calc) return RANK.get(calc === 'actual' ? 'sys_actualService' : 'sys_fullService')!;
  for (const n of [c.source, c.key.startsWith('x_') ? c.key.slice(2) : '', c.label]) {
    if (!n) continue;
    const h = normHeader(n);
    if (RANK.has('h:' + h)) return RANK.get('h:' + h)!;
  }
  return null;
}

/** إعادة ترتيب الأعمدة حسب التشابه والارتباط بالعمل (بدون تغيير أسمائها أو قيمها).
 *  الأعمدة المضافة يدوياً وغير المعروفة تبقى بترتيبها قبل الملاحظات، والملاحظات آخراً. */
export function groupColumnsByRelation(cols: SheetColumn[]): SheetColumn[] {
  const known: { c: SheetColumn; r: number; i: number }[] = [];
  const other: SheetColumn[] = [];
  const notes: SheetColumn[] = [];
  cols.forEach((c, i) => {
    if (NOTES_NAMES.has(normHeader(c.source || c.label))) { notes.push(c); return; }
    const r = columnRank(c);
    if (r === null) other.push(c); else known.push({ c, r, i });
  });
  known.sort((a, b) => a.r - b.r || a.i - b.i);
  return [...known.map((k) => k.c), ...other, ...notes];
}

/* ───────── إكمال الموظف لنواقص بياناته بنفسه (من ملفه الشخصي) ─────────
 * حقول شخصية فقط يملؤها الموظف إذا كانت فارغة؛ البيانات الوظيفية الرسمية (الاسم، الدرجة، العنوان، التعيين...) تبقى بيد وحدة الجودة.
 * يُستخدم نفس التعريف في الواجهة وفي الخادم (/api/staff/my-sheet) حتى لا يُقبل أي مفتاح آخر. */
export type SelfFillField = { key: string; label: string; sensitive: boolean; type?: 'text' | 'tel' | 'select'; options?: string[] };
const sfH = (h: string, label: string, extra: Partial<SelfFillField> = {}): SelfFillField =>
  ({ key: columnKeyFromHeader(h), label, sensitive: isSensitiveHeader(h), ...extra });
export const SELF_FILL_FIELDS: SelfFillField[] = [
  sfH('اسم_الام_الثلاثي', 'اسم الأم الثلاثي'),
  sfH('الجنس', 'الجنس', { type: 'select', options: ['ذكر', 'أنثى'] }),
  sfH('حالة_الاجتماعية', 'الحالة الاجتماعية', { type: 'select', options: ['أعزب', 'متزوج', 'مطلق', 'أرمل'] }),
  sfH('رقم_البطاقة_الموحدة', 'رقم البطاقة الموحدة'),
  sfH('القومية', 'القومية'),
  sfH('الديانة', 'الديانة'),
  { key: 'f_phone', label: 'رقم الهاتف', sensitive: true, type: 'tel' },
  { key: 'f_blood', label: 'فصيلة الدم', sensitive: true, type: 'select', options: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] },
  sfH('التحصيل_الدراسي', 'التحصيل الدراسي'),
  sfH('الاختصاص_العام', 'الاختصاص العام'),
  sfH('الاختصاص_الدقيق', 'الاختصاص الدقيق'),
  sfH('اسم_الجامعة_المعهد', 'الجامعة / المعهد'),
  { key: 'f_studyLocation', label: 'موقع الدراسة (داخل العراق / خارج العراق)', sensitive: false, type: 'select', options: ['داخل العراق', 'خارج العراق'] },
  sfH('نوع_الدراسة', 'نوع الدراسة', { type: 'select', options: ['صباحي', 'مسائي', 'حكومي', 'أهلي', 'انتساب', 'تعليم إلكتروني', 'خارج العراق', 'بعثة', 'زمالة', 'إجازة دراسية', 'نفقة خاصة', 'اون لاين'] }),
  { key: 'f_studyCountry', label: 'بلد الدراسة (إذا كانت خارج العراق)', sensitive: false },
  { key: 'f_equivalencyOrder', label: 'رقم وتاريخ أمر معادلة الشهادة (خارج العراق)', sensitive: false },
  { key: 'f_inServiceDegree', label: 'الشهادة الحاصل عليها أثناء الوظيفة', sensitive: false },
  sfH('عنوان_السكن', 'عنوان السكن'),
  { key: 'f_resGov', label: 'المحافظة (السكن)', sensitive: true },
  { key: 'f_resDistrict', label: 'القضاء (السكن)', sensitive: true },
  { key: 'f_resSub', label: 'الناحية (السكن)', sensitive: true },
  sfH('محلة_زقاق_دار', 'محلة / زقاق / دار'),
  sfH('رقم_البطاقة_تموينية', 'رقم البطاقة التموينية'),
  sfH('اسم_المركز_التمويني', 'اسم المركز التمويني'),
  sfH('رقم_المركز_التمويني', 'رقم المركز التمويني'),
  sfH('جهة_الاصدار', 'جهة الإصدار'),
];
