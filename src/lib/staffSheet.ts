/**
 * جدول ملاك ومنتسبي وعقود القسم بتصميم ملف SPSS / Excel:
 *  - الأعمدة وترتيبها محفوظة في system_settings/staff_table_schema (قابلة لإعادة التسمية والإضافة والحذف والترتيب)
 *  - قيم الأعمدة العادية في سجل الموظف (sheet) بجدول الملاك، والقيم الحساسة في مجموعة محمية staff_sensitive
 *  - أعمدة مربوطة (bind) بحقول النظام الأساسية حتى تبقى الهيكلية والبصمة والموقف الصباحي والاستمارات تعتمد عليها
 */
export type SheetBind = 'name' | 'jobTitle' | 'education' | 'grade' | 'department' | 'unit' | 'employmentType' | 'employmentStatus' | 'position' | 'fingerprintNumber';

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

export const columnFromHeader = (rawHeader: string): SheetColumn => {
  const h = canonicalHeader(rawHeader);
  const bind = bindForHeader(h);
  const col: SheetColumn = { key: bind === 'name' ? 'name' : columnKeyFromHeader(h), label: prettyLabel(h), source: normHeader(h) };
  if (bind) col.bind = bind;
  if (isSensitiveHeader(h)) col.sensitive = true;
  return col;
};

/** أعمدة يعتمد عليها النظام وغير موجودة بالملف + أعمدة مفيدة من استمارة شؤون الموظفين */
export const EXTRA_COLUMNS: SheetColumn[] = [
  { key: 'sys_employmentType', label: 'نوع التعيين (ملاك / عقد)', bind: 'employmentType' },
  { key: 'sys_status', label: 'الحالة الوظيفية (مستمر / مجاز / منسب)', bind: 'employmentStatus' },
  { key: 'sys_position', label: 'المنصب في النظام (الهيكلية والصلاحيات)', bind: 'position' },
  { key: 'sys_unit', label: 'الوحدة في النظام', bind: 'unit' },
  { key: 'sys_fingerprint', label: 'رقم البصمة', bind: 'fingerprintNumber' },
  { key: 'f_children', label: 'عدد الأطفال المشمولين بمخصصات الأطفال', sensitive: true, formKey: 'childrenAllowanceCount' },
  { key: 'f_resGov', label: 'عنوان السكن: المحافظة', sensitive: true, formKey: 'residenceGov' },
  { key: 'f_resDistrict', label: 'عنوان السكن: القضاء', sensitive: true, formKey: 'residenceDistrict' },
  { key: 'f_resSub', label: 'عنوان السكن: الناحية', sensitive: true, formKey: 'residenceSubdistrict' },
  { key: 'f_inServiceDegree', label: 'الشهادة الحاصل عليها أثناء الوظيفة', formKey: 'inServiceDegree' },
  { key: 'f_phone', label: 'رقم الهاتف', sensitive: true },
  { key: 'f_blood', label: 'فصيلة الدم', sensitive: true },
];

export const DEFAULT_SHEET_COLUMNS: SheetColumn[] = [...SPSS_HEADERS.map(columnFromHeader), ...EXTRA_COLUMNS];

/** القيمة المعروضة لخلية (المربوطة من سجل الموظف، الحساسة من المجموعة المحمية، والبقية من sheet) */
export function readCell(staff: any, col: SheetColumn, sensitive?: Record<string, any>, formValues?: Record<string, any>): string {
  let v: any = '';
  if (col.bind) v = staff?.[col.bind];
  else if (col.sensitive) v = sensitive?.[col.key];
  else v = staff?.sheet?.[col.key];
  if ((v === undefined || v === null || String(v).trim() === '') && !col.bind && !col.sensitive && staff?.hrFile && col.source) {
    // سجلات أُضيفت بالإصدار السابق (قبل جدول الأعمدة)
    const hit = Object.entries(staff.hrFile).find(([k]) => normHeader(k) === col.source);
    if (hit) v = hit[1];
  }
  if ((v === undefined || v === null || String(v).trim() === '') && col.formKey && formValues) v = formValues[col.formKey];
  return v === undefined || v === null ? '' : String(v);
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
