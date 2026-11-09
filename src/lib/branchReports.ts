import { getBaselineDocsForReport } from './branchReportBaseline';

export type ReportField = {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'textarea' | 'select' | 'date';
  options?: string[];
  total?: boolean;
  required?: boolean;
  aliases?: string[];
};

export type BranchReportConfig = {
  key: string;
  title: string;
  subtitle?: string;
  category: 'admin' | 'products' | 'factories' | 'stations' | 'depots' | 'electricity' | 'hse';
  period: 'monthly' | 'weekly' | 'quarterly' | 'daily' | 'bimonthly';
  allowedDivisions?: ('south' | 'central' | 'middle' | 'western')[];
  dbCollection: string;
  fields: ReportField[];
  totalFields?: string[];
  footerNote?: string;
};

export const DIVISION_PREFIXES = ['south', 'central', 'middle', 'western'] as const;
export const DIVISION_LABELS: Record<string, string> = {
  south: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
  southern: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
  central: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
  middle: 'شعبة متابعة فروع الفرات الأوسط',
  middle_euphrates: 'شعبة متابعة فروع الفرات الأوسط',
  western: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
};

export const DIVISION_PROVINCES: Record<string, string[]> = {
  south: ['البصرة', 'ميسان', 'ذي قار', 'واسط'],
  central: ['بغداد'],
  middle: ['بابل', 'الديوانية', 'كربلاء المقدسة', 'النجف الاشرف', 'المثنى'],
  western: ['الانبار', 'صلاح الدين', 'نينوى', 'ديالى', 'كركوك'],
};

/**
 * قانون التوقيت الافتراضي للمواقف الشهرية والسنوية (يُعمم على المنصة الموحدة والشعب الأربع):
 * عند فتح أي موقف شهري، يكون الاختيار الافتراضي تلقائياً على "الشهر السابق"
 * (الشهر المكتمل المطلوب تقييمه وجمع مواقفه).
 * مثال: بما أن التاريخ الحالي في شهر 11 (2026-11)، يفتح النظام افتراضياً على شهر 10 (2026-10).
 */
export function getDefaultReportMonth(): string {
  const d = new Date();
  let m = d.getMonth(); // 0-indexed: 0 = Jan (شهر 1), 10 = Nov (شهر 11)
  let y = d.getFullYear();
  if (m === 0) {
    m = 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

/**
 * قانون التوقيت الافتراضي للمواقف الأسبوعية (يُعمم على المنصة الموحدة والشعب الأربع):
 * يعتمد تحديد الأسبوع الافتراضي على اليوم الحالي في الشهر بحيث يشير دائماً إلى "الأسبوع المنتهي للتو":
 * - الأسبوع الأول (ينتهي يوم 7): ابتداءً من يوم 8 ولغاية يوم 14 -> (الأسبوع الأول).
 * - الأسبوع الثاني (ينتهي يوم 14): ابتداءً من يوم 15 ولغاية يوم 21 -> (الأسبوع الثاني).
 * - الأسبوع الثالث (ينتهي يوم 21): ابتداءً من يوم 22 وحتى نهاية الشهر -> (الأسبوع الثالث).
 * - الأسبوع الرابع (ينتهي نهاية الشهر السابق): ابتداءً من يوم 1 ولغاية يوم 7 -> (الأسبوع الرابع) التابع للشهر السابق.
 */
export function getDefaultWeeklyPeriod(): {
  targetMonth: string;
  targetWeek: number;
  weekId: string;
  weekLabel: string;
} {
  const now = new Date();
  const day = now.getDate();
  const year = now.getFullYear();
  const month = now.getMonth() + 1; // 1-indexed

  if (day >= 1 && day <= 7) {
    return {
      targetMonth: getDefaultReportMonth(),
      targetWeek: 4,
      weekId: 'week4',
      weekLabel: 'الأسبوع الرابع',
    };
  } else if (day >= 8 && day <= 14) {
    return {
      targetMonth: `${year}-${String(month).padStart(2, '0')}`,
      targetWeek: 1,
      weekId: 'week1',
      weekLabel: 'الأسبوع الأول',
    };
  } else if (day >= 15 && day <= 21) {
    return {
      targetMonth: `${year}-${String(month).padStart(2, '0')}`,
      targetWeek: 2,
      weekId: 'week2',
      weekLabel: 'الأسبوع الثاني',
    };
  } else {
    return {
      targetMonth: `${year}-${String(month).padStart(2, '0')}`,
      targetWeek: 3,
      weekId: 'week3',
      weekLabel: 'الأسبوع الثالث',
    };
  }
}

export function getDefaultWeeklyWeekNumber(): number {
  return getDefaultWeeklyPeriod().targetWeek;
}

export function getDefaultWeeklyMonth(): string {
  return getDefaultWeeklyPeriod().targetMonth;
}

const branchField: ReportField = { 
  name: 'branch', 
  label: 'الفرع', 
  type: 'select', 
  required: true,
  aliases: ['الفرع', 'المحافظة', 'اسم الفرع', 'فروع التوزيع', 'فرع التوزيع', 'الجهة', 'الفرع / الهيئة', 'المقر / الفرع', 'اسم المحافظة', 'الموقع', 'جهة الانتساب']
};
const notesField: ReportField = { 
  name: 'notes', 
  label: 'الملاحظات', 
  type: 'textarea',
  aliases: ['الملاحظات', 'ملاحظات', 'الموقف', 'موقف الموظف', 'حالة الموظف', 'الإجراءات المتخذة', 'الاجراءات المتخذة', 'بيان الموقف']
};

export const BRANCH_REPORTS: BranchReportConfig[] = [

  {
    key: 'weekly_quantities',
    category: 'stations',
    period: 'weekly',
    title: 'موقف تجهيز محطات تعبئة الوقود (حكومية + مشيدة) في الفروع التوزيعية (التفصيلي)',
    subtitle: 'يحسب أسبوعياً فقط حسب تقسيم 1-7، 8-14، 15-21، 22-نهاية الشهر',
    dbCollection: 'rep_weekly_quantities',
    fields: [
      branchField,
      { name: 'gasOutlets', label: 'عدد منافذ الغاز', type: 'number', total: true, aliases: ['عدد منافذ الغاز', 'منافذ الغاز'] },
      { name: 'gasOilOutlets', label: 'عدد منافذ زيت الغاز', type: 'number', total: true, aliases: ['عدد منافذ زيت الغاز', 'منافذ زيت الغاز'] },
      { name: 'whiteOilOutlets', label: 'عدد منافذ النفط الأبيض', type: 'number', total: true, aliases: ['عدد منافذ النفط الأبيض', 'عدد منافذ النفط الابيض', 'منافذ النفط الأبيض'] },
      { name: 'govStations', label: 'عدد المحطات الحكومي', type: 'number', total: true, aliases: ['عدد المحطات الحكومية', 'عدد محطات الحكومي', 'عدد محطات الحكومية', 'المحطات الحكومي'] },
      { name: 'privateStations', label: 'عدد المحطات الأهلية', type: 'number', total: true, aliases: ['عدد محطات الأهلية', 'عدد المحطات الاهلي', 'عدد المحطات الاهلية', 'المحطات الأهلية'] },
      { name: 'product', label: 'المنتوج', type: 'select', options: ['بنزين', 'بنزين سوبر', 'بنزين محسن', 'بنزين عادي', 'بنزين ممتاز', 'مجموع البنزين', 'زيت الغاز', 'نفط أبيض', ' (LPG) غاز سائل '], aliases: ['المنتوج', 'نوع المنتوج', 'اسم المنتوج', 'المنتج', 'المادة', 'نوع المادة', 'اسم المادة', 'المواد', 'الوقود', 'نوع الوقود', 'المنتجات'] },
      { name: 'weeklyQty', label: 'الكمية المجهزة أسبوعياً', type: 'number', total: true, aliases: ['الكمية المجهزة أسبوعياً', 'الكمية المجهزة اسبوعياً', 'الكمية المجهزة اسبوعيا', 'الكمية المجهزة'] },
      { name: 'previousWeekQty', label: 'تجهيز الأسبوع السابق', type: 'number', total: true, aliases: ['تجهيز الأسبوع السابق', 'تجهيز الاسبوع السابق', 'الأسبوع السابق'] },
      { name: 'dailyAverage', label: 'المعدل اليومي', type: 'number', total: true, aliases: ['المعدل اليومي', 'معدل يومي'] },
      { name: 'govWeeklyQty', label: 'كمية تجهيز الحكومي الأسبوعي', type: 'number', total: true, aliases: ['كمية تجهيز الحكومي الأسبوعي', 'كمية تجهيز الحكومي الاسبوعي', 'تجهيز الحكومي'] },
      { name: 'privateWeeklyQty', label: 'كمية تجهيز الأهلي الأسبوعي', type: 'number', total: true, aliases: ['كمية تجهيز الأهلي الأسبوعي', 'كمية تجهيز الاهلي الاسبوعي', 'كمية تجهيز الاهلي الأسبوعي', '        كمية تجهيز         الأهلي الأسبوعي', 'تجهيز الأهلي'] },
      { name: 'supplySource', label: 'جهة التجهيز', type: 'text', aliases: ['جهة التجهيز', 'موقع التجهيز', 'المستودع'] },
      notesField,
    ],
    totalFields: ['gasOutlets', 'gasOilOutlets', 'whiteOilOutlets', 'govStations', 'privateStations', 'weeklyQty', 'previousWeekQty', 'dailyAverage', 'govWeeklyQty', 'privateWeeklyQty'],
  },
  {
    key: 'committees_monthly',
    category: 'admin',
    period: 'monthly',
    title: 'موقف اللجان التحقيقية والدائمية',
    subtitle: 'متابعة وإدخال اللجان التحقيقية والدائمية وسحب التقارير',
    dbCollection: 'rep_committees_monthly',
    fields: [
      branchField,
      { name: 'committeeType', label: 'نوع اللجنة', type: 'select', options: ['دائمية', 'تحقيقية', 'فنية', 'فرق عمل', 'مشتريات', 'مناقصات', 'تضمين', 'تظلمات', 'GPRS', 'أخرى'], aliases: ['النوع', 'نوع اللجنة'] },
      { name: 'committeesCount', label: 'عدد اللجان', type: 'number', total: true, aliases: ['عدد اللجان', 'اللجان', 'مجموع اللجان'] },
      { name: 'adminOrder', label: 'الأمر الإداري', type: 'text', aliases: ['رقم الامر الإداري', 'رقم الأمر الإداري', 'الأمر الإداري', 'رقم الامر', 'رقم الأمر', 'الامر الاداري'] },
      { name: 'casesCount', label: 'عدد القضايا', type: 'number', total: true, aliases: ['عدد القضايا', 'القضايا', 'مجموع القضايا'] },
      { name: 'subject', label: 'موضوعها', type: 'textarea', aliases: ['موضوع اللجنة', 'موضوعها', 'الموضوع', 'اسم اللجنة'] },
      { name: 'doneCount', label: 'المنجز', type: 'number', total: true, aliases: ['المنجز', 'منجز', 'عدد المنجز'] },
      { name: 'notDoneCount', label: 'غير منجز', type: 'number', total: true, aliases: ['غير منجز', 'غير المنجز', 'الغير منجز'] },
      { name: 'pendingApproval', label: 'قيد المصادقة', type: 'number', total: true, aliases: ['قيد المصادقة', 'المصادقة'] },
      { ...notesField, aliases: ['الملاحظات', 'ملاحظات', 'أسباب التاخير', 'اسباب التاخير', 'أسباب التأخير'] },
    ],
    totalFields: ['committeesCount', 'casesCount', 'doneCount', 'notDoneCount', 'pendingApproval'],
  },
  {
    key: 'projects_monthly',
    category: 'admin',
    period: 'monthly',
    title: 'الموقف الشهري للمشاريع',
    dbCollection: 'rep_projects_monthly',
    fields: [
      branchField,
      { name: 'projectName', label: 'اسم المشروع', type: 'text', aliases: ['اسم المشروع', 'المشروع'] },
      { name: 'budgetType', label: 'نوع الميزانية', type: 'text', aliases: ['نوع الميزانية', 'الميزانية'] },
      { name: 'referralAmount', label: 'مبلغ الإحالة', type: 'number', total: true, aliases: ['مبلغ الإحالة', 'مبلغ الاحالة', 'الإحالة', 'الاحالة'] },
      { name: 'spentAmount', label: 'المبلغ المصروف', type: 'number', total: true, aliases: ['المبلغ المصروف', 'المصروف'] },
      { name: 'completionRate', label: 'نسبة الإنجاز %', type: 'number', total: true, aliases: ['نسبة الإنجاز %', 'نسبة الانجاز %', 'نسبة الإنجاز', 'نسبة الانجاز', 'الإنجاز', 'الانجاز'] },
      { name: 'startDate', label: 'تاريخ المباشرة', type: 'text', aliases: ['تاريخ المباشرة', 'المباشرة'] },
      { name: 'projectDuration', label: 'مدة المشروع', type: 'text', aliases: ['مدة المشروع', 'المدة'] },
      { name: 'additionalDuration', label: 'المدة الإضافية', type: 'text', aliases: ['المدة الإضافية', 'المدة الاضافية', 'الإضافية', 'الاضافية'] },
      { name: 'delayReasons', label: 'أسباب التأخير', type: 'textarea', aliases: ['أسباب التأخير', 'اسباب التاخير', 'أسباب التاخير', 'التأخير'] },
      notesField,
    ],
    totalFields: ['referralAmount', 'spentAmount', 'completionRate'],
  },
  {
    key: 'field_tours_monthly',
    category: 'admin',
    period: 'monthly',
    title: 'الموقف الشهري للجولات الميدانية',
    dbCollection: 'rep_field_tours_monthly',
    fields: [
      branchField,
      { name: 'stationsCount', label: 'عدد المحطات', type: 'number', total: true, aliases: ['عدد المحطات', 'المحطات', 'عدد سجلات الاشتغال', 'سجلات الاشتغال', 'عدد المواقع'] },
      { name: 'siteName', label: 'اسم الموقع أو المنفذ', type: 'text', aliases: ['اسم الموقع أو المنفذ', 'اسم الموقع', 'الموقع', 'المنفذ', 'اسم المحطة'] },
      { name: 'visitorRole', label: 'مدير الفرع / الوكيل / المخول بالزيارة', type: 'text', aliases: ['مدير الفرع / الوكيل / المخول بالزيارة', 'المخول بالزيارة', 'الزائر', 'صفة الزائر', 'الجهة القائمة بالزيارة'] },
      { name: 'workLogsCount', label: 'عدد سجلات الاشتغال', type: 'number', total: true, aliases: ['عدد سجلات الاشتغال', 'سجلات الاشتغال'] },
      notesField,
    ],
    totalFields: ['stationsCount', 'workLogsCount'],
  },
  {
    key: 'advanced_staff_monthly',
    category: 'admin',
    period: 'monthly',
    title: 'الموقف الشهري لتواجد الكوادر المتقدمة في الاستعلامات',
    dbCollection: 'rep_advanced_staff_monthly',
    fields: [
      branchField,
      { name: 'staffName', label: 'الكادر المتقدم', type: 'text', aliases: ['الكادر المتقدم', 'اسم الكادر المتقدم', 'الكادر'] },
      { name: 'visitorsCount', label: 'عدد المراجعين', type: 'number', total: true, aliases: ['عدد المراجعين', 'المراجعين'] },
      { name: 'completionPercentage', label: 'نسبة الانجاز', type: 'number', total: true, aliases: ['نسبة الانجاز', 'نسبة الإنجاز', 'نسبة الإنجاز %', 'نسبة الانجاز %', 'الانجاز', 'الإنجاز'] },
      notesField,
    ],
    totalFields: ['visitorsCount', 'completionPercentage'],
  },
  {
    key: 'detained_staff_monthly',
    category: 'admin',
    period: 'monthly',
    title: 'الموقف الشهري للموظفين المعتقلين والموقوفين',
    subtitle: 'موقف متابعة الموظفين المعتقلين والموقوفين في فروع التوزيع',
    dbCollection: 'rep_detained_staff_monthly',
    fields: [
      branchField,
      { 
        name: 'detainedCount', 
        label: 'عدد الموظفين المعتقلين', 
        type: 'number', 
        total: true, 
        aliases: [
          'عدد الموظفين المعتقلين والموقوفين', 
          'عدد الموظفين المعتقلين', 
          'عدد المعتقلين والموقوفين',
          'عدد المعتقلين', 
          'المعتقلين', 
          'الموقوفين', 
          'العدد', 
          'عدد الموقوفين', 
          'المعتقلون', 
          'الموقوفون',
          'موقف المعتقلين',
          'المعتقلين والموقوفين'
        ] 
      },
      { 
        name: 'employeeName', 
        label: 'اسم الموظف والتفاصيل', 
        type: 'textarea', 
        aliases: [
          'اسم الموظف والتفاصيل', 
          'اسم الموظف', 
          'الموظف', 
          'تفاصيل الموظف المعتقل', 
          'الاسم', 
          'الموظفين المعتقلين والموقوفين', 
          'بيان المعتقل', 
          'الاسم الرباعي', 
          'اسم المعتقل', 
          'اسم الموقوف', 
          'التفاصيل', 
          'اسم المنتسب',
          'أسماء المعتقلين',
          'اسماء المعتقلين',
          'الموظف المعتقل',
          'بيان حالة الموظف'
        ] 
      },
      { 
        name: 'detentionDate', 
        label: 'تاريخ التوقيف أو الاعتقال', 
        type: 'text', 
        aliases: [
          'تاريخ التوقيف أو الاعتقال', 
          'تاريخ التوقيف او الاعتقال', 
          'تاريخ التوقيف', 
          'تاريخ الاعتقال', 
          'التاريخ', 
          'تاريخ التوقيف/الاعتقال', 
          'تاريخ الحبس',
          'تاريخ التوقيف والاعتقال',
          'تاريخ الاحتجاز'
        ] 
      },
      notesField,
    ],
    totalFields: ['detainedCount'],
  },
  {
    key: 'western_private_tankers_accidents',
    category: 'admin',
    period: 'monthly',
    allowedDivisions: ['western'],
    title: 'موقف حوادث حوضيات الشركات الأهلية الناقلة',
    subtitle: 'متابعة حوادث ومعوقات حركة حوضيات الشركات الأهلية الناقلة لفروع المنطقة الغربية وفرعي كركوك وديالى',
    dbCollection: 'rep_western_private_tankers_accidents',
    fields: [
      branchField,
      { name: 'seq', label: 'ت', type: 'number', aliases: ['ت', 'التسلسل', 'الرقم'] },
      { name: 'companyName', label: 'اسم الشركة', type: 'text', required: true, aliases: ['اسم الشركة', 'الشركة الناقلة', 'الشركة'] },
      { name: 'vehiclePlate', label: 'رقم السيارة', type: 'text', required: true, aliases: ['رقم السيارة', 'رقم الحوضية', 'رقم العجلة', 'رقم الشاحنة'] },
      { name: 'driverName', label: 'اسم السائق', type: 'text', aliases: ['اسم السائق', 'السائق'] },
      { name: 'productType', label: 'نوع المنتوج', type: 'text', aliases: ['نوع المنتوج', 'المنتوج', 'المادة'] },
      { name: 'loadingDocNumber', label: 'رقم مستند التحميل', type: 'text', aliases: ['رقم مستند التحميل', 'مستند التحميل', 'رقم المستند', 'رقم المنفيست'] },
      { name: 'loadedQuantity', label: 'الكمية المحملة (لتر)', type: 'number', total: true, aliases: ['الكمية المحملة (لتر)', 'الكمية المحملة', 'الكمية'] },
      { name: 'loadingLocation', label: 'جهة التحميل', type: 'text', aliases: ['جهة التحميل', 'موقع التحميل', 'المستودع المحمل منه'] },
      { name: 'dischargeLocation', label: 'جهة التفريغ', type: 'text', aliases: ['جهة التفريغ', 'موقع التفريغ', 'المستودع المفرغ فيه'] },
      { name: 'incidentPlaceAndDate', label: 'مكان وتاريخ الحادث', type: 'text', aliases: ['مكان وتاريخ الحادث', 'مكان الحادث', 'تاريخ الحادث', 'المكان والتاريخ'] },
      { name: 'responsibleFollowupEntity', label: 'الجهة المعنية بالمتابعة', type: 'text', aliases: ['الجهة المعنية بالمتابعة', 'الجهة المعنية', 'المتابعة'] },
      { name: 'latestProcedures', label: 'آخر الإجراءات', type: 'textarea', aliases: ['آخر الإجراءات', 'اخر الاجراءات', 'الإجراءات المتخذة', 'الاجراءات المتخذة'] },
      notesField,
    ],
    totalFields: ['loadedQuantity'],
  },
  {
    key: 'western_gov_tankers_accidents',
    category: 'admin',
    period: 'monthly',
    allowedDivisions: ['western'],
    title: 'موقف حوادث الحوضيات الحكومية',
    subtitle: 'متابعة حوادث ومعوقات حركة الحوضيات الحكومية التابعة للشركة وفروع المنطقة الغربية',
    dbCollection: 'rep_western_gov_tankers_accidents',
    fields: [
      branchField,
      { name: 'seq', label: 'ت', type: 'number', aliases: ['ت', 'التسلسل', 'الرقم'] },
      { name: 'departmentOrEntity', label: 'الهيأة / القسم / الفرع', type: 'text', aliases: ['الهيأة / القسم / الفرع', 'الجهة التابعة لها', 'الفرع', 'الهيأة'] },
      { name: 'vehiclePlate', label: 'رقم الحوضية', type: 'text', required: true, aliases: ['رقم الحوضية', 'رقم السيارة', 'رقم العجلة'] },
      { name: 'driverName', label: 'اسم السائق', type: 'text', aliases: ['اسم السائق', 'السائق'] },
      { name: 'productType', label: 'نوع المنتوج', type: 'text', aliases: ['نوع المنتوج', 'المنتوج'] },
      { name: 'loadingDocNumber', label: 'رقم مستند التحميل', type: 'text', aliases: ['رقم مستند التحميل', 'مستند التحميل', 'رقم المستند'] },
      { name: 'loadedQuantity', label: 'الكمية المحملة (لتر)', type: 'number', total: true, aliases: ['الكمية المحملة (لتر)', 'الكمية المحملة', 'الكمية'] },
      { name: 'loadingLocation', label: 'جهة التحميل', type: 'text', aliases: ['جهة التحميل', 'موقع التحميل'] },
      { name: 'dischargeLocation', label: 'جهة التفريغ', type: 'text', aliases: ['جهة التفريغ', 'موقع التفريغ'] },
      { name: 'incidentPlaceAndDate', label: 'مكان وتاريخ الحادث', type: 'text', aliases: ['مكان وتاريخ الحادث', 'مكان الحادث', 'تاريخ الحادث'] },
      { name: 'responsibleFollowupEntity', label: 'الجهة المعنية بالمتابعة', type: 'text', aliases: ['الجهة المعنية بالمتابعة', 'الجهة المعنية'] },
      { name: 'latestProcedures', label: 'آخر الإجراءات', type: 'textarea', aliases: ['آخر الإجراءات', 'اخر الاجراءات', 'الإجراءات المتخذة'] },
      notesField,
    ],
    totalFields: ['loadedQuantity'],
  },
  {
    key: 'western_buildings_accidents',
    category: 'admin',
    period: 'monthly',
    allowedDivisions: ['western'],
    title: 'موقف الحوادث للمباني والمواقع',
    subtitle: 'توثيق حوادث المحطات والمستودعات والمباني التابعة لفروع المنطقة الغربية',
    dbCollection: 'rep_western_buildings_accidents',
    fields: [
      branchField,
      { name: 'seq', label: 'ت', type: 'number', aliases: ['ت', 'التسلسل', 'الرقم'] },
      { name: 'incidentLocation', label: 'موقع الحادث (المحطة / المستودع / المبنى)', type: 'text', required: true, aliases: ['موقع الحادث (المحطة / المستودع / المبنى)', 'موقع الحادث', 'الموقع', 'اسم الموقع', 'اسم المحطة', 'المحطة'] },
      { name: 'incidentDate', label: 'تاريخ الحادث', type: 'text', aliases: ['تاريخ الحادث', 'التاريخ'] },
      { name: 'incidentDetails', label: 'تفاصيل الحادث', type: 'textarea', aliases: ['تفاصيل الحادث', 'التفاصيل', 'وصف الحادث', 'نوع الحادث'] },
      { name: 'proceduresTaken', label: 'الإجراءات المتخذة', type: 'textarea', aliases: ['الإجراءات المتخذة', 'الاجراءات المتخذة', 'الإجراءات'] },
      notesField,
    ],
  },
  {
    key: 'western_protests_monthly',
    category: 'admin',
    period: 'monthly',
    allowedDivisions: ['western'],
    title: 'موقف التظاهرات',
    subtitle: 'متابعة وتوثيق التظاهرات والاحتجاجات في فروع المنطقة الغربية',
    dbCollection: 'rep_western_protests_monthly',
    fields: [
      branchField,
      { name: 'seq', label: 'ت', type: 'number', aliases: ['ت', 'التسلسل', 'الرقم'] },
      { name: 'protestLocation', label: 'مكان التظاهرة', type: 'text', required: true, aliases: ['مكان التظاهرة', 'المكان', 'الموقع', 'موقع التظاهرة'] },
      { name: 'protestDate', label: 'تاريخ التظاهرة', type: 'text', aliases: ['تاريخ التظاهرة', 'التاريخ'] },
      { name: 'startTime', label: 'وقت ابتداء التظاهرة', type: 'text', aliases: ['وقت ابتداء التظاهرة', 'وقت الابتداء', 'وقت البداية', 'وقت البدء'] },
      { name: 'endTime', label: 'وقت انتهاء التظاهرة', type: 'text', aliases: ['وقت انتهاء التظاهرة', 'وقت الانتهاء', 'وقت النهاية'] },
      { name: 'protestersDemands', label: 'مطالب المتظاهرين', type: 'textarea', aliases: ['مطالب المتظاهرين', 'المطالب'] },
      { name: 'proceduresTaken', label: 'الإجراءات المتخذة', type: 'textarea', aliases: ['الإجراءات المتخذة', 'الإجراءات', 'الاجراءات المتخذة'] },
      notesField,
    ],
  },
  {
    key: 'factories_monthly',
    category: 'factories',
    period: 'monthly',
    title: 'الموقف الشهري للمجهز للمعامل',
    dbCollection: 'rep_factories_monthly',
    fields: [
      branchField,
      { name: 'totalAsphaltFactories', label: 'عدد معامل الاسفلت الكلي', type: 'number', total: true, aliases: ['عدد معامل الاسفلت الكلي', 'العدد الكلي لمعامل الاسفلت', 'معامل الاسفلت الكلي', 'الكلي اسفلت', 'معامل الاسفلت العدد الكلي', 'العدد الكلي اسفلت', 'معامل الاسفلت / الكلي'] },
      { name: 'equippedAsphaltFactories', label: 'عدد معامل الاسفلت المجهزة', type: 'number', total: true, aliases: ['عدد معامل الاسفلت المجهزة', 'معامل الاسفلت المجهزة', 'المجهزة اسفلت', 'العاملة اسفلت', 'معامل الاسفلت العاملة', 'المجهزة', 'معامل الاسفلت / المجهزة'] },
      { name: 'asphaltQty', label: 'الكمية المجهزة (لتر)', type: 'number', total: true, aliases: ['الكمية المجهزة (لتر)', 'الكمية المجهزة لمعامل الاسفلت (لتر)', 'الكمية المجهزة لمعامل الاسفلت', 'الكمية المجهزة الى معامل الاسفلت', 'الكمية المجهزة اسفلت', 'كمية الاسفلت', 'اسفلت الكمية المجهزة', 'الكمية المجهزة لمعامل الإسفلت', 'الكمية المجهزة الى معامل الإسفلت', 'كمية الإسفلت', 'معامل الاسفلت / الكمية المجهزة', 'المجهزة اسفلت (لتر)'] },
      { name: 'asphaltOutlet', label: 'منفذ تجهيز معامل الاسفلت', type: 'text', aliases: ['منفذ تجهيز معامل الاسفلت', 'منفذ تجهيز الاسفلت', 'منفذ الاسفلت', 'موقع التجهيز اسفلت', 'المنفذ اسفلت', 'معامل الاسفلت / منفذ التجهيز'] },
      { name: 'totalGypsumFactories', label: 'عدد معامل الجص الكلي', type: 'number', total: true, aliases: ['عدد معامل الجص الكلي', 'العدد الكلي لمعامل الجص', 'معامل الجص الكلي', 'الكلي جص', 'معامل الجص العدد الكلي', 'العدد الكلي جص', 'معامل الجص / الكلي'] },
      { name: 'equippedGypsumFactories', label: 'عدد معامل الجص المجهزة', type: 'number', total: true, aliases: ['عدد معامل الجص المجهزة', 'معامل الجص المجهزة', 'المجهزة جص', 'العاملة جص', 'معامل الجص العاملة', 'معامل الجص / المجهزة'] },
      { name: 'gypsumQty', label: 'الكمية المجهزة لمعامل الجص (لتر)', type: 'number', total: true, aliases: ['الكمية المجهزة لمعامل الجص (لتر)', 'الكمية المجهزة لمعامل الجص', 'الكمية المجهزة الى معامل الجص', 'الكمية المجهزة جص', 'كمية الجص', 'جص الكمية المجهزة', 'كمية مجهزة جص', 'معامل الجص / الكمية المجهزة', 'المجهزة جص (لتر)'] },
      { name: 'gypsumOutlet', label: 'منفذ تجهيز معامل الجص', type: 'text', aliases: ['منفذ تجهيز معامل الجص', 'منفذ تجهيز الجص', 'منفذ الجص', 'موقع التجهيز جص', 'المنفذ جص', 'معامل الجص / منفذ التجهيز'] },
      { name: 'totalBrickFactories', label: 'عدد معامل الطابوق الكلي', type: 'number', total: true, aliases: ['عدد معامل الطابوق الكلي', 'العدد الكلي لمعامل الطابوق', 'معامل الطابوق الكلي', 'الكلي طابوق', 'معامل الطابوق العدد الكلي', 'العدد الكلي طابوق', 'معامل الطابوق / الكلي'] },
      { name: 'equippedBrickFactories', label: 'عدد معامل الطابوق المجهزة', type: 'number', total: true, aliases: ['عدد معامل الطابوق المجهزة', 'معامل الطابوق المجهزة', 'المجهزة طابوق', 'العاملة طابوق', 'معامل الطابوق العاملة', 'المعامل المجهزة طابوق', 'معامل الطابوق / المجهزة'] },
      { name: 'brickQty', label: 'الكمية المجهزة الى معامل الطابوق', type: 'number', total: true, aliases: ['الكمية المجهزة الى معامل الطابوق', 'الكمية المجهزة لمعامل الطابوق', 'الكمية المجهزة لمعامل الطابوق (لتر)', 'الكمية المجهزة الى معامل الطابوق (لتر)', 'الكمية المجهزة لطابوق', 'الكمية المجهزة طابوق', 'كمية الطابوق', 'طابوق الكمية المجهزة', 'كمية مجهزة طابوق', 'الكمية المجهزة للطابوق', 'معامل الطابوق / الكمية المجهزة', 'كمية معامل الطابوق', 'المجهزة طابوق (لتر)'] },
      { name: 'brickOutlet', label: 'منفذ تجهيز معامل الطابوق', type: 'text', aliases: ['منفذ تجهيز معامل الطابوق', 'منفذ تجهيز الطابوق', 'منفذ الطابوق', 'موقع التجهيز طابوق', 'المنفذ طابوق', 'معامل الطابوق / منفذ التجهيز'] },
      { name: 'otherFactories', label: 'عدد المعامل الاخرى', type: 'number', total: true, aliases: ['عدد المعامل الاخرى', 'معامل اخرى', 'المعامل الاخرى', 'المعامل الأخرى', 'عدد المعامل الأخرى', 'أخرى', 'اخرى'] },
      notesField,
    ],
    totalFields: ['totalAsphaltFactories', 'equippedAsphaltFactories', 'asphaltQty', 'totalGypsumFactories', 'equippedGypsumFactories', 'gypsumQty', 'totalBrickFactories', 'equippedBrickFactories', 'brickQty', 'otherFactories'],
  },
  {
    key: 'government_transport_monthly',
    category: 'products',
    period: 'monthly',
    title: 'الموقف الشهري لنشاط نقل السيارات الحكومية',
    dbCollection: 'rep_government_transport_monthly',
    fields: [
      branchField,
      { name: 'tankerType', label: 'صنف الحوضية', type: 'select', options: ['تريلة / منتوج', 'تك / منتوج', ' (LPG) غاز فل  ', 'أخرى'], aliases: ['صنف الحوضية', 'نوع الحوضية', 'الصنف', 'نوع الناقلة', 'الحوضية', 'نوع وسعة الحوضية', 'نوع وسعة الصهريج'] },
      { name: 'capacityCategory', label: 'فئة السعة / حجم الحمولة', type: 'text', aliases: ['فئة السعة / حجم الحمولة', 'فئة السعة', 'حجم الحمولة', 'السعة', 'نوع الحمل', 'الحمل', 'الحمولة', 'سعة الحوضية', 'حجم الحوضية', 'السعة (لتر)', 'سعة الصهريج', 'نوع الصهريج', 'الحجم', 'الحمولة / السعة', 'فئة الحمولة'] },
      { name: 'totalTankers', label: 'عدد الحوضيات الكلي', type: 'number', total: true, aliases: ['عدد الحوضيات الكلي', 'العدد الكلي للحوضيات', 'الكلي'] },
      { name: 'stoppedTankers', label: 'عدد الحوضيات العاطلة', type: 'number', total: true, aliases: ['عدد الحوضيات العاطلة', 'العاطلة', 'المتوقفة'] },
      { name: 'workingTankers', label: 'عدد الحوضيات العاملة', type: 'number', total: true, aliases: ['عدد الحوضيات العاملة', 'العاملة'] },
      { name: 'totalTrips', label: 'إجمالي عدد النقلات', type: 'number', total: true, aliases: ['إجمالي عدد النقلات', 'اجمالي عدد النقلات', 'عدد النقلات الكلي'] },
      { name: 'internalTrips', label: 'النقل الداخلي / عدد النقلات', type: 'number', total: true, aliases: ['النقل الداخلي / عدد النقلات', 'النقل الداخلي عدد النقلات', 'النقل الداخلي'] },
      { name: 'externalTrips', label: 'النقل الخارجي / عدد النقلات', type: 'number', total: true, aliases: ['النقل الخارجي / عدد النقلات', 'النقل الخارجي عدد النقلات', 'النقل الخارجي'] },
      { name: 'monthlyRevenue', label: 'الإيرادات الشهرية المتحققة من النقل', type: 'number', total: true, aliases: ['الإيرادات الشهرية المتحققة من النقل', 'الايرادات الشهرية المتحققة من النقل', 'الإيرادات', 'الايرادات'] },
      { name: 'profit', label: 'الربح المتحقق', type: 'number', total: true, aliases: ['الربح المتحقق', 'الربح', 'صافي الربح'] },
      { name: 'expenses', label: 'المصروفات', type: 'number', total: true, aliases: ['المصروفات', 'المصاريف'] },
      notesField,
    ],
    totalFields: ['totalTankers', 'stoppedTankers', 'workingTankers', 'totalTrips', 'internalTrips', 'externalTrips', 'monthlyRevenue', 'profit', 'expenses'],
  },
  {
    key: 'lpg_sales_monthly',
    category: 'products',
    period: 'monthly',
    title: 'الموقف الشهري لمبيعات الغاز السائل ( LPG ) للسيارات',
    dbCollection: 'rep_lpg_sales_monthly',
    fields: [
      branchField,
      { name: 'workingGovOutlets', label: 'عدد المنافذ الحكومية العاملة', type: 'number', total: true, aliases: ['عدد المنافذ الحكومية العاملة', 'الحكومية العاملة'] },
      { name: 'workingPrivateOutlets', label: 'عدد المنافذ الاهلية العاملة', type: 'number', total: true, aliases: ['عدد المنافذ الاهلية العاملة', 'عدد المنافذ الأهلية العاملة', 'الاهلية العاملة'] },
      { name: 'totalEquippedQty', label: 'الكمية المجهزة الكلية ( لتر )', type: 'number', total: true, aliases: ['الكمية المجهزة الكلية ( لتر )', 'الكمية المجهزة الكلية (لتر)', 'الكمية المجهزة الكلية', 'الكمية المجهزة'] },
      { name: 'inProgressGovOutlets', label: 'عدد المنافذ الحكومية قيد الإنجاز', type: 'number', total: true, aliases: ['عدد المنافذ الحكومية قيد الإنجاز', 'عدد المنافذ الحكومية قيد الانجاز'] },
      { name: 'inProgressPrivateOutlets', label: 'عدد المنافذ الاهلية قيد الإنجاز', type: 'number', total: true, aliases: ['عدد المنافذ الاهلية قيد الإنجاز', 'عدد المنافذ الأهلية قيد الإنجاز', 'عدد المنافذ الاهلية قيد الانجاز'] },
      { name: 'pendingGovOutlets', label: 'عدد المنافذ الحكومية قيد اكمال الإجراءات الإدارية والفنية', type: 'number', total: true, aliases: ['عدد المنافذ الحكومية قيد اكمال الإجراءات الإدارية والفنية', 'عدد المنافذ الحكومية قيد إكمال الإجراءات الإدارية والفنية'] },
      { name: 'pendingPrivateOutlets', label: 'عدد المنافذ الاهلية قيد اكمال الإجراءات الإدارية والفنية', type: 'number', total: true, aliases: ['عدد المنافذ الاهلية قيد اكمال الإجراءات الإدارية والفنية', 'عدد المنافذ الأهلية قيد اكمال الإجراءات الإدارية والفنية'] },
      notesField,
    ],
    totalFields: ['workingGovOutlets', 'workingPrivateOutlets', 'totalEquippedQty', 'inProgressGovOutlets', 'inProgressPrivateOutlets', 'pendingGovOutlets', 'pendingPrivateOutlets'],
  },
  {
    key: 'lpg_cylinders_sales_monthly',
    category: 'products',
    period: 'monthly',
    title: 'الموقف الشهري لمبيعات أسطوانات الغاز السائل',
    dbCollection: 'rep_lpg_cylinders_sales_monthly',
    fields: [
      branchField,
      { name: 'govFactories', label: 'عدد المعامل الحكومية', type: 'number', total: true },
      { name: 'privateFactories', label: 'عدد المعامل الاهلية', type: 'number', total: true },
      { name: 'workingAgencies', label: 'عدد وكالات الغاز الجوالة العاملة', type: 'number', total: true },
      { name: 'stationOutlets', label: 'عدد المنافذ في المحطات والساحات', type: 'number', total: true },
      { name: 'equippedCylinders', label: 'عدد الأسطوانات المجهزة', type: 'number', total: true },
      notesField,
    ],
    totalFields: ['govFactories', 'privateFactories', 'workingAgencies', 'stationOutlets', 'equippedCylinders'],
  },
  {
    key: 'bakeries_white_oil_monthly',
    category: 'products',
    period: 'monthly',
    title: 'الموقف الشهري لتجهيز الأفران والمخابز بمنتوج النفط الأبيض',
    dbCollection: 'rep_bakeries_white_oil_monthly',
    fields: [
      branchField,
      { name: 'ovensCount', label: 'عدد الأفران', type: 'number', total: true, aliases: ['عدد الأفران', 'عدد الافران', 'الافران'] },
      { name: 'commercialQty', label: 'الكمية بالتجاري', type: 'number', total: true, aliases: ['الكمية بالتجاري', 'التجاري'] },
      { name: 'officialQty', label: 'الكمية بالرسمي', type: 'number', total: true, aliases: ['الكمية بالرسمي', 'الرسمي'] },
      { name: 'totalQty', label: 'الكمية الكلية', type: 'number', total: true, aliases: ['الكمية الكلية ', 'الكمية الكلية', 'المجموع', 'الكمية الإجمالية'] },
      notesField,
    ],
    totalFields: ['ovensCount', 'commercialQty', 'officialQty', 'totalQty'],
  },
  {
    key: 'white_oil_lpg_agencies_monthly',
    category: 'products',
    period: 'monthly',
    title: 'الموقف الشهري بعدد وكالات النفط الأبيض والغاز السائل الجوالة',
    dbCollection: 'rep_white_oil_lpg_agencies_monthly',
    fields: [
      branchField,
      { name: 'workingGasAgencies', label: 'عدد وكالات الغاز العاملة', type: 'number', total: true, aliases: ['عدد وكالات الغاز العاملة', 'الغاز العاملة'] },
      { name: 'stoppedGasAgencies', label: 'عدد وكالات الغاز المتوقفة', type: 'number', total: true, aliases: ['عدد وكالات الغاز المتوقفة', 'الغاز المتوقفة'] },
      { name: 'workingWhiteOilAgencies', label: 'عدد وكالات النفط الابيض العاملة', type: 'number', total: true, aliases: ['عدد وكالات النفط الأبيض العاملة', 'النفط الأبيض العاملة', 'النفط الابيض العاملة'] },
      { name: 'stoppedWhiteOilAgencies', label: 'عدد وكالات النفط الأبيض المتوقفة', type: 'number', total: true, aliases: ['عدد وكالات النفط  الأبيض المتوقفة', 'عدد وكالات النفط الأبيض المتوقفة', 'عدد وكالات النفط الابيض المتوقفة', 'عدد وكالات النفط المتوقفة', 'عدد وكالات النفط الغير عاملة'] },
      notesField,
    ],
    totalFields: ['workingGasAgencies', 'stoppedGasAgencies', 'workingWhiteOilAgencies', 'stoppedWhiteOilAgencies'],
  },
  {
    key: 'stopped_quantities_monthly',
    category: 'products',
    period: 'bimonthly',
    title: 'موقف الكميات الموقوفة (كل شهرين)',
    subtitle: 'موقف ثنائي الأشهر يُسحب كل شهرين (شهر 11، 1، 3، 5، 7، 9)',
    dbCollection: 'rep_stopped_quantities_monthly',
    fields: [
      branchField,
      { name: 'normalBenzene', label: 'البنزين العادي( لتر )', type: 'number', total: true },
      { name: 'improvedBenzene', label: 'البنزين المحسن(لتر )', type: 'number', total: true },
      { name: 'superBenzene', label: 'البنزين السوبر( لتر )', type: 'number', total: true },
      { name: 'whiteOil', label: 'النفط الأبيض (لتر )', type: 'number', total: true },
      { name: 'gasOil', label: 'زيت الغاز (لتر )', type: 'number', total: true },
      { name: 'naphtha', label: 'النفثا (لتر )', type: 'number', total: true },
      { name: 'liquidGasFull', label: 'غاز سائل فل(لتر )', type: 'number', total: true },
      { name: 'cOilFull', label: 'سي اويل فل (لتر )', type: 'number', total: true },
      { name: 'monoRaseed', label: 'رشيد احادي (لتر )', type: 'number', total: true },
      { name: 'dieselS3', label: 'ديزلS3 ( لتر )', type: 'number', total: true },
      { name: 'hydraulic', label: 'هيدروليك( لتر )', type: 'number', total: true },
      { name: 'gasCylinders', label: 'أسطوانات غاز', type: 'number', total: true },
    ],
    totalFields: ['normalBenzene', 'improvedBenzene', 'superBenzene', 'whiteOil', 'gasOil', 'naphtha', 'liquidGasFull', 'cOilFull', 'monoRaseed', 'dieselS3', 'hydraulic', 'gasCylinders'],
  },
  {
    key: 'stopped_quantities_companies_monthly',
    category: 'products',
    period: 'monthly',
    title: 'الموقف الشهري بالكميات الموقوفة للشركات الناقلة',
    dbCollection: 'rep_stopped_quantities_companies_monthly',
    fields: [
      branchField,
      { name: 'companyName', label: 'اسم الشركة الناقلة', type: 'text' },
      { name: 'normalBenzene', label: 'البنزين العادي( لتر )', type: 'number', total: true },
      { name: 'improvedBenzene', label: 'البنزين المحسن(لتر )', type: 'number', total: true },
      { name: 'superBenzene', label: 'البنزين السوبر(لتر )', type: 'number', total: true },
      { name: 'whiteOil', label: 'النفط الأبيض (لتر )', type: 'number', total: true },
      { name: 'gasOil', label: 'زيت الغاز (لتر )', type: 'number', total: true },
      { name: 'naphtha', label: 'النفثا (لتر )', type: 'number', total: true },
      { name: 'liquidGasFull', label: 'غاز سائل فل(لتر )', type: 'number', total: true },
      notesField,
    ],
    totalFields: ['normalBenzene', 'improvedBenzene', 'superBenzene', 'whiteOil', 'gasOil', 'naphtha', 'liquidGasFull'],
  },
  {
    key: 'packaged_oils_sales_monthly',
    category: 'products',
    period: 'monthly',
    title: 'الموقف الشهري لمبيعات الزيوت المغلفة',
    dbCollection: 'rep_packaged_oils_sales_monthly',
    fields: [
      branchField,
      { name: 'govEntity', label: 'الجهة حكومي', type: 'text' },
      { name: 'privateEntity', label: 'الجهة أهلي', type: 'text' },
      { name: 'productType', label: 'نوع المنتوج', type: 'text' },
      { name: 'soldQty', label: 'المباع', type: 'number', total: true },
      notesField,
    ],
    totalFields: ['soldQty'],
  },
  {
    key: 'pos_sales_monthly',
    category: 'products',
    period: 'monthly',
    title: 'الموقف الشهري لمبيعات ومقبوضات POS',
    dbCollection: 'rep_pos_sales_monthly',
    fields: [
      branchField,
      { name: 'totalFinancialAmounts', label: 'مجموع المبالغ المالية الكلية', type: 'number', total: true },
      { name: 'posSales', label: 'البيع بال POS', type: 'number', total: true },
      { name: 'directSales', label: 'البيع المباشر', type: 'number', total: true },
      notesField,
    ],
    totalFields: ['totalFinancialAmounts', 'posSales', 'directSales'],
  },
  {
    key: 'damaged_oils_sales_monthly',
    category: 'products',
    period: 'monthly',
    title: 'الموقف الشهري لمبيعات الزيوت التالفة',
    dbCollection: 'rep_damaged_oils_sales_monthly',
    fields: [
      branchField,
      { name: 'receivedQty', label: 'الكمية المستلمة', type: 'number', total: true, aliases: ['الكمية المستلمة', 'المستلمة', 'المستلم'] },
      { name: 'soldQty', label: 'الكمية المباعة', type: 'number', total: true, aliases: ['الكمية المباعة', 'المباعة', 'المباع'] },
      { name: 'salesAmount', label: 'مبلغ المبيعات', type: 'number', total: true, aliases: ['مبلغ المبيعات', 'المبيعات', 'المبلغ'] },
      { name: 'remainingQty', label: 'المتبقي', type: 'number', total: true, aliases: ['المتبقي', 'الرصيد المتبقي'] },
      notesField,
    ],
    totalFields: ['receivedQty', 'soldQty', 'salesAmount', 'remainingQty'],
  },
  {
    key: 'oil_revenues_calibration_monthly',
    category: 'products',
    period: 'monthly',
    title: 'الموقف الشهري للإيرادات غير النفطية والتكييل',
    dbCollection: 'rep_oil_revenues_calibration_monthly',
    fields: [
      branchField,
      { name: 'calibrationAmount', label: 'مبلغ التكييل', type: 'number', total: true, aliases: ['مبلغ التكييل', 'التكييل'] },
      { name: 'maintenanceAmount', label: 'مبلغ الصيانة', type: 'number', total: true, aliases: ['مبلغ الصيانة', 'الصيانة'] },
      { name: 'materialsSales', label: 'مبيعات المواد', type: 'number', total: true, aliases: ['مبيعات المواد', 'المواد'] },
      { name: 'engineeringInspectionAmount', label: 'مبلغ الفحص الهندسي', type: 'number', total: true, aliases: ['مبلغ الفحص الهندسي', 'الفحص الهندسي'] },
      { name: 'fireSystemsMaintenance', label: 'مبالغ صيانة منظومات الإطفاء', type: 'number', total: true, aliases: ['مبالغ صيانة منظومات الإطفاء', 'صيانة منظومات الإطفاء', 'منظومات الإطفاء', 'الإطفاء', 'الاطفاء'] },
      { name: 'paperPrintsSales', label: 'مبلغ مبيعات المطبوعات الورقية', type: 'number', total: true, aliases: ['مبلغ مبيعات المطبوعات الورقية', 'مبيعات المطبوعات الورقية', 'مبيعات المطبوعات', 'المطبوعات الورقية', 'المطبوعات'] },
      { name: 'otherRevenues', label: 'واردات أخرى', type: 'number', total: true, aliases: ['واردات أخرى', 'واردات اخرى', 'واردات', 'أخرى', 'اخرى'] },
      notesField,
    ],
    totalFields: ['calibrationAmount', 'maintenanceAmount', 'materialsSales', 'engineeringInspectionAmount', 'fireSystemsMaintenance', 'paperPrintsSales', 'otherRevenues'],
  },
  {
    key: 'depots_stations_supply_weekly',
    category: 'depots',
    period: 'weekly',
    title: 'موقف استلام وتجهيز المحطات (الحكومية والمشيدة) من المنتجات النفطية - هيأة توزيع بغداد',
    subtitle: 'يحسب أسبوعياً حسب تقسيم 1-7، 8-14، 15-21، 22-نهاية الشهر لمستودعات ونقلات بغداد',
    dbCollection: 'rep_depots_stations_supply_weekly',
    fields: [
      { name: 'product', label: 'المنتوج', type: 'select', options: ['البنزين العادي', 'البنزين المحسن', 'البنزين السوبر', 'المجموع', 'زيت الغاز'], required: true },
      { name: 'govStationsCount', label: 'عدد المحطات الحكومية العاملة', type: 'number', total: true },
      { name: 'privateStationsCount', label: 'عدد المحطات المشيدة العاملة', type: 'number', total: true },
      { name: 'govSuppliedLiters', label: 'المجهز للمحطات الحكومية (لتر)', type: 'number', total: true },
      { name: 'privateSuppliedLiters', label: 'المجهز للمحطات المشيدة (لتر)', type: 'number', total: true },
      { name: 'totalSuppliedLiters', label: 'الكمية المجهزة الكلية (لتر)', type: 'number', total: true },
      { name: 'govTripsCount', label: 'عدد النقلات للمحطات الحكومية', type: 'number', total: true },
      { name: 'govTripsAvg', label: 'معدل النقلات لكل محطة حكومية', type: 'number', total: true },
      { name: 'privateTripsCount', label: 'عدد النقلات للمحطات المشيدة', type: 'number', total: true },
      { name: 'privateTripsAvg', label: 'معدل النقلات لكل محطة مشيدة', type: 'number', total: true },
      { name: 'tripsRatioTotal', label: 'نسبة معدل النقلات من الإجمالي %', type: 'number', total: true },
      notesField,
    ],
    totalFields: ['govStationsCount', 'privateStationsCount', 'govSuppliedLiters', 'privateSuppliedLiters', 'totalSuppliedLiters', 'govTripsCount', 'privateTripsCount'],
  },
  {
    key: 'daily_power_stations_operating',
    category: 'electricity',
    period: 'daily',
    title: 'موقف محطات الكهرباء العاملة اليومي (الخزين والتجهيز)',
    subtitle: 'موقف يومي لمتابعة الطاقة الخزنية والخزين الفعلي والكميات المخصصة والمستلمة لمحطات الكهرباء',
    dbCollection: 'rep_daily_power_stations_operating',
    fields: [
      { name: 'seq', label: 'ت', type: 'number' },
      { name: 'stationName', label: 'المحطة', type: 'text', required: true },
      { name: 'productType', label: 'نوع المنتوج', type: 'select', options: ['زيت الغاز', 'نفط خام', 'خليط', 'غاز طبيعي', 'زيت الوقود', 'أخرى'], required: true },
      { name: 'storageCapacity', label: 'الطاقة الخزنية م3', type: 'number', total: true },
      { name: 'actualStock', label: 'الخزين الفعلي م3', type: 'number', total: true },
      { name: 'allocatedQty', label: 'الكمية المخصصة م3', type: 'number', total: true },
      { name: 'receivedQty', label: 'الكمية المستلمة م3', type: 'number', total: true },
      { name: 'loadingLocation', label: 'موقع التحميل', type: 'text' },
      { name: 'carrier', label: 'الناقل', type: 'select', options: ['شركات ناقلة', 'بالأنبوب', 'حكومي + محطات أهلية', 'حكومي', 'أهلي'] },
      notesField,
    ],
    totalFields: ['storageCapacity', 'actualStock', 'allocatedQty', 'receivedQty'],
  },
  {
    key: 'daily_power_stations_technical',
    category: 'electricity',
    period: 'daily',
    title: 'موقف الكميات المجهزة للمحطات الكهربائية اليومي - الدائرة الفنية',
    subtitle: 'موقف يومي لتجهيز وخزين منتوجي زيت الوقود وزيت الغاز لمحطات الكهرباء مع تفاصيل النقل والأوامر',
    dbCollection: 'rep_daily_power_stations_technical',
    fields: [
      { name: 'seq', label: 'التسلسل', type: 'number' },
      { name: 'stationName', label: 'اسم المحطة', type: 'text', required: true },
      { name: 'fuelOilAllocated', label: 'زيت الوقود: المخصص م3', type: 'number', total: true },
      { name: 'fuelOilSupplied', label: 'زيت الوقود: المجهز م3', type: 'number', total: true },
      { name: 'fuelOilStock', label: 'زيت الوقود: الخزين الفعلي م3', type: 'number', total: true },
      { name: 'fuelOilCapacity', label: 'زيت الوقود: الطاقة الخزنية م3', type: 'number', total: true },
      { name: 'fuelOilTransport', label: 'زيت الوقود: النقل', type: 'select', options: ['بالأنبوب', 'شركات ناقلة', 'حوضيات', 'حكومي'] },
      { name: 'gasOilAllocated', label: 'زيت الغاز: المخصص م3', type: 'number', total: true },
      { name: 'gasOilSupplied', label: 'زيت الغاز: المجهز م3', type: 'number', total: true },
      { name: 'gasOilStock', label: 'زيت الغاز: الخزين الفعلي م3', type: 'number', total: true },
      { name: 'gasOilCapacity', label: 'زيت الغاز: الطاقة الخزنية م3', type: 'number', total: true },
      notesField,
    ],
    totalFields: ['fuelOilAllocated', 'fuelOilSupplied', 'fuelOilStock', 'fuelOilCapacity', 'gasOilAllocated', 'gasOilSupplied', 'gasOilStock', 'gasOilCapacity'],
  },
  {
    key: 'hse_general_and_injuries',
    category: 'hse',
    period: 'monthly',
    allowedDivisions: ['western'],
    title: 'موقف تقييم الأداء الشهري للصحة والسلامة والبيئة - الإحصائية العامة والإصابات',
    subtitle: 'Sf – 4.5.1-01: إحصائيات العاملين، ساعات العمل، الحوادث والإصابات، المخاطر الكامنة',
    dbCollection: 'rep_hse_general_and_injuries',
    fields: [
      branchField,
      { name: 'entityType', label: 'الجهة', type: 'select', options: ['الشركة', 'المقاول', 'الكلي'], aliases: ['الجهة', 'نوع الجهة', 'التصنيف'] },
      { name: 'employeesCount', label: 'عدد العاملين', type: 'number', total: true, aliases: ['عدد العاملين', 'العاملين'] },
      { name: 'monthWorkHours', label: 'ساعات العمل خلال الشهر', type: 'number', total: true, aliases: ['ساعات العمل خلال هذا الشهر', 'ساعات العمل'] },
      { name: 'accumulatedYearHours', label: 'ساعات العمل المتراكمة للعام', type: 'number', total: true, aliases: ['عدد ساعات العمل المتراكمة منذ بداية العام', 'ساعات العمل المتراكمة'] },
      { name: 'hoursSinceLastLti', label: 'ساعات العمل منذ آخر إصابة LTI', type: 'number', total: true, aliases: ['ساعات العمل منذ آخر إصابة', 'ساعات العمل منذ اخر اصابة'] },
      { name: 'fatalitiesWorkSite', label: 'الوفيات داخل الموقع', type: 'number', total: true, aliases: ['عدد الوفيات (داخل موقع العمل)', 'الوفيات داخل الموقع'] },
      { name: 'fatalitiesRoad', label: 'الوفيات بحادث طريق', type: 'number', total: true, aliases: ['عدد الوفيات (نتيجة حادث طريق)', 'وفيات الطريق'] },
      { name: 'ltiInjuries', label: 'إصابات مهنية بوقت ضائع LTI', type: 'number', total: true, aliases: ['عدد الإصابات المهنية بوقت ضائع', 'إصابات بوقت ضائع'] },
      { name: 'firstAidInjuries', label: 'إسعافات أولية FAO', type: 'number', total: true, aliases: ['عدد الإصابات التي تستدعي إسعافات أولية', 'إسعافات أولية'] },
      { name: 'medicalTreatmentInjuries', label: 'معالجة طبية MTO', type: 'number', total: true, aliases: ['عدد الإصابات التي تستدعي معالجة طبية', 'معالجة طبية'] },
      { name: 'restrictedWorkInjuries', label: 'أعمال بقدرة محدودة', type: 'number', total: true, aliases: ['أعمال ذات قدرة محدودة', 'قدرة محدودة'] },
      { name: 'occupationalIllness', label: 'أمراض مهنية بوقت ضائع', type: 'number', total: true, aliases: ['أمراض مهنية بوقت ضائع', 'امراض مهنية'] },
      { name: 'occupationalIllnessNoLostTime', label: 'أمراض مهنية بدون وقت ضائع', type: 'number', total: true, aliases: ['أمراض مهنية بالعمل بدون وقت ضائع', 'امراض بدون وقت ضائع'] },
      { name: 'fireIncidents', label: 'حرائق محدودة', type: 'number', total: true, aliases: ['عدد الحرائق المحدودة', 'حرائق محدودة'] },
      { name: 'majorFires', label: 'حرائق جسيمة', type: 'number', total: true, aliases: ['عدد الحرائق الجسيمة', 'حرائق جسيمة'] },
      { name: 'explosions', label: 'انفجارات', type: 'number', total: true, aliases: ['عدد الانفجارات', 'انفجارات'] },
      { name: 'nearMissReports', label: 'مخاطر كامنة Near Miss', type: 'number', total: true, aliases: ['عدد المخاطر الكامنة خلال هذا الشهر / العام', 'المخاطر الكامنة'] },
      { name: 'unsafeActs', label: 'أفعال غير آمنة', type: 'number', total: true, aliases: ['عدد الأفعال الغير آمنة خلال الشهر', 'أفعال غير آمنة'] },
      { name: 'unsafeConditions', label: 'ظروف غير آمنة', type: 'number', total: true, aliases: ['عدد الظروف الغير آمنة خلال الشهر', 'ظروف غير آمنة'] },
      { name: 'safetyMeetings', label: 'اجتماعات السلامة', type: 'number', total: true, aliases: ['عدد اجتماعات السلامة الأسبوعية', 'اجتماعات السلامة'] },
      { name: 'safetyInspections', label: 'جولات التفتيش', type: 'number', total: true, aliases: ['عدد جولات التفتيش', 'جولات التفتيش'] },
      notesField,
    ],
    totalFields: ['employeesCount', 'monthWorkHours', 'accumulatedYearHours', 'hoursSinceLastLti', 'fatalitiesWorkSite', 'fatalitiesRoad', 'ltiInjuries', 'firstAidInjuries', 'medicalTreatmentInjuries', 'restrictedWorkInjuries', 'occupationalIllness', 'occupationalIllnessNoLostTime', 'fireIncidents', 'majorFires', 'explosions', 'nearMissReports', 'unsafeActs', 'unsafeConditions', 'safetyMeetings', 'safetyInspections'],
  },
  {
    key: 'hse_training_transport',
    category: 'hse',
    period: 'monthly',
    allowedDivisions: ['western'],
    title: 'موقف التدريب وتصاريح العمل وسلامة النقل على الطريق (HSE)',
    subtitle: 'Sf – 4.5.1-01: موضوعات التدريب وساعاته، تصاريح العمل، أسطول السيارات وحوادث الطريق',
    dbCollection: 'rep_hse_training_transport',
    fields: [
      branchField,
      { name: 'trainingTopics', label: 'موضوعات التدريب', type: 'number', total: true, aliases: ['عدد موضوعات السلامة والصحة المهنية التي تم التدريب عليها', 'موضوعات التدريب'] },
      { name: 'traineesCount', label: 'عدد المتدربين', type: 'number', total: true, aliases: ['عدد المتدربين على موضوعات السلامة والصحة المهنية', 'المتدربين'] },
      { name: 'trainingHours', label: 'ساعات التدريب', type: 'number', total: true, aliases: ['عدد ساعات التدريب خلال هذا الشهر', 'ساعات التدريب'] },
      { name: 'hotWorkPermits', label: 'تصاريح العمل الحار', type: 'number', total: true, aliases: ['عدد تصاريح العمل الحار', 'تصاريح العمل الحار'] },
      { name: 'coldWorkPermits', label: 'تصاريح العمل البارد', type: 'number', total: true, aliases: ['عدد تصاريح العمل البارد', 'تصاريح العمل البارد'] },
      { name: 'confinedSpaceCerts', label: 'تصاريح الأماكن المحصورة', type: 'number', total: true, aliases: ['عدد تصاريح الدخول إلى الأماكن المحصورة', 'الأماكن المحصورة'] },
      { name: 'carAccidents', label: 'حوادث السيارات', type: 'number', total: true, aliases: ['عدد حوادث السيارات', 'حوادث السيارات'] },
      { name: 'totalCars', label: 'إجمالي السيارات', type: 'number', total: true, aliases: ['عدد السيارات (الخفيفة والثقيلة)', 'السيارات'] },
      { name: 'kilometersCovers', label: 'الكيلومترات المقطوعة', type: 'number', total: true, aliases: ['عدد الكيلومترات المقطوعة بواسطة السيارات (لنقل الأشخاص)', 'الكيلومترات المقطوعة'] },
      { name: 'maintenanceCars', label: 'سيارات تمت صيانتها', type: 'number', total: true, aliases: ['عدد السيارات التي تم عمل صيانة دورية لها', 'صيانة دورية'] },
      { name: 'inspectionChecklists', label: 'استخدام قائمة التفتيش', type: 'number', total: true, aliases: ['عدد السيارات التي تم استخدام قائمة التفتيش لها', 'قائمة التفتيش'] },
      { name: 'totalDrivers', label: 'عدد السائقين', type: 'number', total: true, aliases: ['عدد السائقين', 'السائقين'] },
      { name: 'driversMedicalExam', label: 'كشف طبي دوري', type: 'number', total: true, aliases: ['عدد السائقين الذين وقع عليهم الكشف الطبي الدوري الكامل', 'كشف طبي للسائقين'] },
      { name: 'defensiveDrivingTrained', label: 'تدريب قيادة دفاعية', type: 'number', total: true, aliases: ['عدد السائقين الذين تم تدريبهم على مبادئ القيادة الدفاعية', 'قيادة دفاعية'] },
      notesField,
    ],
    totalFields: ['trainingTopics', 'traineesCount', 'trainingHours', 'hotWorkPermits', 'coldWorkPermits', 'confinedSpaceCerts', 'carAccidents', 'totalCars', 'kilometersCovers', 'maintenanceCars', 'inspectionChecklists', 'totalDrivers', 'driversMedicalExam', 'defensiveDrivingTrained'],
  },
  {
    key: 'hse_environmental_data',
    category: 'hse',
    period: 'monthly',
    allowedDivisions: ['western'],
    title: 'موقف الأنشطة المؤثرة على البيئة والمخلفات والانسكابات (HSE)',
    subtitle: 'Sf – 4.5.1-01: استهلاك الوقود والكهرباء والماء، النفايات الخطرة وغير الخطرة، الانسكابات',
    dbCollection: 'rep_hse_environmental_data',
    fields: [
      branchField,
      { name: 'fuelConsumedLtr', label: 'الوقود المستهلك (لتر)', type: 'number', total: true, aliases: ['كمية الوقود المستهلك (لتر)', 'الوقود المستهلك'] },
      { name: 'chemicalsUsedTon', label: 'المواد الكيمياوية (طن)', type: 'number', total: true, aliases: ['كمية المواد الكيمياوية المستخدمة في العمليات (طن)', 'المواد الكيمياوية'] },
      { name: 'freshWaterConsumedLtr', label: 'الماء الصافي المستهلك (لتر)', type: 'number', total: true, aliases: ['كمية الماء الصافي المستهلكة (لتر)', 'الماء المستهلك'] },
      { name: 'treatedWaterDisposedM3', label: 'مياه مطروحة معالجة (م3)', type: 'number', total: true, aliases: ['كمية المياه المطروحة بعد المعالجة (متر مكعب)', 'المياه المطروحة'] },
      { name: 'electricityConsumedKwh', label: 'الكهرباء (ك.و/ساعة)', type: 'number', total: true, aliases: ['الكهرباء المستهلكة (كيلو واط /ساعة)', 'الكهرباء المستهلكة'] },
      { name: 'nonHazardousWasteTon', label: 'نفايات غير خطرة (طن)', type: 'number', total: true, aliases: ['النفايات غير الخطرة المتولدة (طن)', 'نفايات غير خطرة'] },
      { name: 'hazardousWasteTon', label: 'نفايات خطرة (طن)', type: 'number', total: true, aliases: ['النفايات الخطرة الناتجة (طن)', 'نفايات خطرة'] },
      { name: 'spillsAmount', label: 'الانسكابات نفط/كيمياوي (لتر/كغم)', type: 'number', total: true, aliases: ['كمية الانسكابات (نفط/مواد كيمياوية ) (لتر) (كغم)', 'الانسكابات'] },
      { name: 'contaminatedAreaM2', label: 'المساحة الملوثة (م2)', type: 'number', total: true, aliases: ['حجم المساحة الملوثة بسبب الانسكابات (نفط/مواد كيمياوية ) متر', 'المساحة الملوثة'] },
      { name: 'environmentalStudiesCount', label: 'الدراسات البيئية', type: 'number', total: true, aliases: ['عدد الدراسات البيئية (شهريا)', 'الدراسات البيئية'] },
      { name: 'calibratedMeasuringDevices', label: 'أجهزة قياس بيئية معايرة', type: 'number', total: true, aliases: ['عدد القياسات البيئية المقاسة بالأجهزة', 'قياسات بيئية'] },
      notesField,
    ],
    totalFields: ['fuelConsumedLtr', 'chemicalsUsedTon', 'freshWaterConsumedLtr', 'treatedWaterDisposedM3', 'electricityConsumedKwh', 'nonHazardousWasteTon', 'hazardousWasteTon', 'spillsAmount', 'contaminatedAreaM2', 'environmentalStudiesCount', 'calibratedMeasuringDevices'],
  },
  {
    key: 'hse_fires_log',
    category: 'hse',
    period: 'monthly',
    allowedDivisions: ['western'],
    title: 'سجل حرائق الشركات والمنشآت النفطية (HSE)',
    subtitle: 'Sf – 4.5.1-01: جدول توثيق حوادث الحرائق والأضرار ونسبة توفر أجهزة السلامة',
    dbCollection: 'rep_hse_fires_log',
    fields: [
      branchField,
      { name: 'companyName', label: 'الشركة / المنشأة', type: 'text', aliases: ['شركة', 'اسم الشركة', 'المنشأة'] },
      { name: 'fireDate', label: 'تاريخ الحريق', type: 'text', aliases: ['تاريخ الحريق', 'التاريخ'] },
      { name: 'fireLocation', label: 'موقع الحريق', type: 'text', aliases: ['موقع الحريق', 'الموقع'] },
      { name: 'fireCause', label: 'سبب الحريق', type: 'textarea', aliases: ['سبب الحريق', 'السبب'] },
      { name: 'fireDescription', label: 'وصف الحريق', type: 'textarea', aliases: ['وصف الحريق', 'الوصف'] },
      { name: 'extinguishingMaterials', label: 'مواد الإطفاء المستخدمة', type: 'text', aliases: ['مواد الإطفاء المستخدمة لإطفاء الحريق', 'مواد الإطفاء'] },
      { name: 'fireDamages', label: 'الأضرار التي حصلت', type: 'textarea', aliases: ['أضرار التي حصلت بسبب الحريق', 'الأضرار', 'الاضرار'] },
      { name: 'safetyEquipmentAvailability', label: 'نسبة توفر أجهزة السلامة', type: 'text', aliases: ['نسبة توفر أجهزة السلامة لإطفاء الحريق', 'توفر أجهزة السلامة'] },
      { name: 'humanCasualties', label: 'الإصابات البشرية', type: 'text', aliases: ['الإصابات البشرية', 'الاصابات البشرية'] },
      { name: 'recommendations', label: 'التوصيات', type: 'textarea', aliases: ['التوصيات', 'المقترحات'] },
      notesField,
    ],
  },
  {
    key: 'hse_work_injuries',
    category: 'hse',
    period: 'monthly',
    allowedDivisions: ['western'],
    title: 'سجل الحوادث وإصابات العمل (HSE)',
    subtitle: 'Sf – 4.5.1-01: تفاصيل الإصابات المهنية وأيام العطل والتوصيات لمنع التكرار',
    dbCollection: 'rep_hse_work_injuries',
    fields: [
      branchField,
      { name: 'companyName', label: 'الشركة / القسم', type: 'text', aliases: ['شركة', 'الشركة', 'القسم'] },
      { name: 'accidentDate', label: 'تاريخ الحادث', type: 'text', aliases: ['تاريخ الحادث', 'التاريخ'] },
      { name: 'accidentCauseDesc', label: 'سبب الحادث ووصفه', type: 'textarea', aliases: ['سبب الحادث ووصفه', 'السبب والوصف'] },
      { name: 'accidentLocation', label: 'موقع الحادث', type: 'text', aliases: ['موقع الحادث', 'الموقع'] },
      { name: 'damages', label: 'الأضرار', type: 'textarea', aliases: ['الأضرار', 'الاضرار'] },
      { name: 'injuredName', label: 'اسم المصاب', type: 'text', aliases: ['اسم المصاب', 'المصاب'] },
      { name: 'injuryType', label: 'نوع الإصابة', type: 'text', aliases: ['نوع الإصابة', 'نوع الاصابة'] },
      { name: 'injuryBodyPart', label: 'نوع الإصابة بالنسبة للجسم', type: 'text', aliases: ['نوع الإصابة بالنسبة للجسم', 'موضع الإصابة'] },
      { name: 'lostWorkDays', label: 'أيام العطل / الوقت الضائع', type: 'number', total: true, aliases: ['أيام العطل', 'ايام العطل', 'أيام الغياب'] },
      { name: 'recommendations', label: 'التوصيات لمنع التكرار', type: 'textarea', aliases: ['التوصيات لمنع تكرار الحادث', 'التوصيات'] },
      notesField,
    ],
    totalFields: ['lostWorkDays'],
  },
  {
    key: 'hse_pipelines_incidents',
    category: 'hse',
    period: 'monthly',
    allowedDivisions: ['western'],
    title: 'سجل حوادث خطوط الأنابيب النفطية والتسريب (HSE)',
    subtitle: 'Sf – 4.5.1-01: حوادث الأنابيب، التخريب، السرقة، التآكل، الكميات المتسربة ومساحة التلوث',
    dbCollection: 'rep_hse_pipelines_incidents',
    fields: [
      branchField,
      { name: 'pipelineName', label: 'اسم الأنبوب', type: 'text', aliases: ['اسم الأنبوب', 'الأنبوب', 'اسم الانبوب'] },
      { name: 'productType', label: 'نوع المنتوج', type: 'text', aliases: ['نوع المنتوج', 'المنتوج'] },
      { name: 'incidentDate', label: 'تاريخ الحادث', type: 'text', aliases: ['تاريخ الحادث', 'التاريخ'] },
      { name: 'incidentLocation', label: 'موقع الحادث', type: 'text', aliases: ['موقع الحادث', 'الموقع'] },
      { name: 'incidentType', label: 'نوع الحادث (تخريب/سرقة/تآكل)', type: 'select', options: ['تخريب', 'سرقة', 'تآكل', 'عارض فني', 'أخرى'], aliases: ['نوع الحادث (تخريب/سرقة/تأكل)', 'نوع الحادث'] },
      { name: 'spilledQuantityBarrels', label: 'الكمية المتسربة أو المسروقة (برميل)', type: 'number', total: true, aliases: ['الكمية المتسربة أو المسروقة (برميل)', 'الكمية المتسربة'] },
      { name: 'pollutionAreaM2', label: 'مساحة التلوث (م2)', type: 'number', total: true, aliases: ['مساحة التلوث (م2)', 'مساحة التلوث'] },
      { name: 'repairDate', label: 'تاريخ التصليح وإعادة الضخ', type: 'text', aliases: ['تاريخ التصليح وإعادة الضخ', 'تاريخ التصليح'] },
      { name: 'proceduresTaken', label: 'الإجراءات المتخذة', type: 'textarea', aliases: ['الإجراءات المتخذة', 'الاجراءات المتخذة'] },
      notesField,
    ],
    totalFields: ['spilledQuantityBarrels', 'pollutionAreaM2'],
  },
];

export const CATEGORY_TITLES: Record<string, string> = {
  stations: 'محطات التعبئة والمولدات',
  admin: 'الإدارة والأمن',
  products: 'حركة المنتجات',
  factories: 'المعامل ودوائر الدولة',
  depots: 'وحدة متابعة المستودعات والشركات الناقلة',
  electricity: 'وحدة متابعة محطات الكهرباء',
  hse: 'الصحة والسلامة والبيئة (HSE)',
};

export const REPORTS_BY_KEY = Object.fromEntries(BRANCH_REPORTS.map((r) => [r.key, r]));
export const getReportsByCategory = (category: BranchReportConfig['category'], division?: string) => {
  let list = BRANCH_REPORTS.filter((r) => {
    if (category === 'depots') {
      return r.category === 'depots' || r.key === 'weekly_quantities';
    }
    return r.category === category;
  });
  if (division) {
    const normDiv = division.replace(/^western_/, 'western').replace(/^south_/, 'south').replace(/^middle_/, 'middle').replace(/^central_/, 'central');
    list = list.filter((r) => !r.allowedDivisions || r.allowedDivisions.includes(normDiv as any) || r.allowedDivisions.includes(division as any));
  } else {
    // إذا لم يتم تحديد الشعبة، تستبعد المواقف المحصورة بشعبة معينة ما لم تكن مطلوبة حصراً
    if (category !== 'hse') {
      list = list.filter((r) => !r.allowedDivisions);
    }
  }
  return list;
};
export const getCollectionName = (prefix: string, report: BranchReportConfig) => `${prefix}_${report.dbCollection}`;

/**
 * توليد كافة أسماء المجموعات المحتملة للموقف والشعبة في Firestore
 * يضمن استرجاع كافة البيانات التاريخية المسجلة سواء سُجلت بالبادئة المختصرة (south/middle)
 * أو الكاملة (southern/middle_euphrates) أو بدون rep_ أو بدون بادئة الشعبة أو المسميات التراثية
 */
export function getCandidateCollectionNames(prefix: string, report: BranchReportConfig): string[] {
  if (!report) return [];
  const norm = prefix === 'southern' ? 'south' : prefix === 'middle_euphrates' ? 'middle' : prefix;
  const prefixes = new Set<string>();
  if (prefix) prefixes.add(prefix);
  if (norm) prefixes.add(norm);
  if (norm === 'south') {
    prefixes.add('southern');
    prefixes.add('south');
  }
  if (norm === 'middle') {
    prefixes.add('middle_euphrates');
    prefixes.add('middle');
    prefixes.add('euphrates');
  }
  if (norm === 'central') prefixes.add('central');
  if (norm === 'western') prefixes.add('western');

  const names = new Set<string>();

  // 1. الاسم المعياري الأساسي (مثل south_rep_weekly_quantities)
  if (norm && report.dbCollection) {
    names.add(`${norm}_${report.dbCollection}`);
  }

  // 2. البوادئ المتبادلة مع dbCollection ومفتاح الموقف وبدون rep_ ومع rep_ في البداية
  prefixes.forEach((p) => {
    if (report.dbCollection) {
      names.add(`${p}_${report.dbCollection}`);
      const cleanCol = report.dbCollection.replace(/^rep_/, '');
      names.add(`${p}_${cleanCol}`);
      names.add(`rep_${p}_${cleanCol}`);
      names.add(`rep_${p}_${report.dbCollection}`);
    }
    if (report.key) {
      names.add(`${p}_${report.key}`);
      names.add(`${p}_rep_${report.key}`);
      names.add(`rep_${p}_${report.key}`);
    }
  });

  // 3. المجموعات العامة دون بادئة الشعبة إن وجدت
  if (report.dbCollection) {
    names.add(report.dbCollection);
    names.add(report.dbCollection.replace(/^rep_/, ''));
  }
  if (report.key && report.key !== report.dbCollection) {
    names.add(report.key);
    names.add(`rep_${report.key}`);
  }

  // 4. المسميات التراثية والبديلة للمواقف الشائعة لمنع اختفاء أي سجلات قديمة
  const legacyAliases: Record<string, string[]> = {
    government_transport_monthly: ['gov_trans', 'rep_gov_trans', 'government_transport'],
    lpg_sales_monthly: ['gas_sales', 'rep_gas_sales', 'lpg_sales', 'rep_lpg_sales'],
    lpg_cylinders_sales_monthly: ['lpg_cylinders', 'rep_lpg_cylinders', 'gas_cylinders', 'rep_gas_cylinders'],
    bakeries_white_oil_monthly: ['bakeries', 'rep_bakeries', 'bakeries_white_oil', 'rep_bakeries_white_oil'],
    weekly_quantities: ['weekly_quantities', 'rep_weekly_quantities'],
    committees_monthly: ['committees', 'committees_monthly', 'rep_committees_monthly'],
    stopped_quantities_monthly: ['stopped_quantities', 'rep_stopped_quantities', 'stopped_quantities_monthly'],
    pos_sales_monthly: ['pos_sales', 'rep_pos_sales'],
    factories_monthly: ['factories', 'rep_factories', 'factories_monthly'],
    depots_stations_supply_weekly: ['depots_stations_supply', 'rep_depots_stations_supply'],
    daily_power_stations_operating: ['power_stations_operating', 'rep_power_stations_operating'],
    daily_power_stations_technical: ['power_stations_technical', 'rep_power_stations_technical'],
  };

  const aliases = legacyAliases[report.key] || [];
  aliases.forEach((alias) => {
    names.add(alias);
    prefixes.forEach((p) => {
      names.add(`${p}_${alias}`);
    });
  });

  return Array.from(names);
}

/**
 * استخراج ودمج كافة السجلات المسجلة لشعبة وموقف معين من سجلات مجموعات Firestore
 * مع إزالة التكرار بدقة وفقاً لمعرف المستند لضمان عدم ضياع أي قيد سابق
 */
export function getDivisionReportRows(
  records: Record<string, any[]>,
  prefix: string,
  report: BranchReportConfig
): any[] {
  if (!report) return [];
  const candidateNames = getCandidateCollectionNames(prefix, report);
  const map = new Map<string, any>();

  if (records) {
    candidateNames.forEach((name) => {
      const list = records[name];
      if (Array.isArray(list) && list.length > 0) {
        list.forEach((item) => {
          if (!item || item.isReportMeta) return;
          const isSynthetic = Boolean(item.isOfficialBaseline || String(item.id || '').startsWith('base_'));
          const m = String(item.month || item.periodMonth || item.reportMonth || '');
          const w = String(item.weekId || '');
          if (isSynthetic && (m.startsWith('2026-10') || m.startsWith('2026-11') || w.startsWith('2026-10') || w.startsWith('2026-11'))) {
            return;
          }
          const id = item.id || `${item.branch || ''}_${item.product || ''}_${item.weekId || item.month || ''}_${JSON.stringify(item)}`;
          if (!map.has(id)) {
            map.set(id, item);
          }
        });
      }
    });
  }

  // في حال لم تتوفر سجلات بعد في مجموعات السحابة، يعتمد فورياً على السجلات الأساسية الرسمية المعتمدة
  if (map.size === 0) {
    const baseDocs = getBaselineDocsForReport(prefix, report);
    baseDocs.forEach((item) => {
      if (!item || item.isReportMeta) return;
      const id = item.id || `${item.branch || ''}_${item.product || ''}_${item.weekId || item.month || ''}_${JSON.stringify(item)}`;
      if (!map.has(id)) {
        map.set(id, item);
      }
    });
  }

  return Array.from(map.values());
}

/**
 * فحص ما إذا كان المستخدم مصرحاً له برؤية موقف معين
 * يدعم تعيين المواقف للموظفين بحيث يرى كل موظف مواقفه المحددة فقط
 */
export const isUserAllowedReport = (user: any, reportKey: string, category?: string): boolean => {
  if (!user) return true;
  
  // المدراء العامون ومسؤولو النظام يشاهدون كل شيء افتراضياً
  const topRoles = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2'];
  if (topRoles.includes(user.role)) return true;

  // إذا تم تحديد مصفوفة مواقف مخصصة للموظف
  if (Array.isArray(user.assignedReports) && user.assignedReports.length > 0) {
    if (user.assignedReports.includes('all') || user.assignedReports.includes('branch_all')) return true;
    return user.assignedReports.includes(reportKey);
  }

  // إذا كان للموظف مفتاح موقف محدد
  const assigned = user.assignedReportKey;
  if (assigned && assigned !== 'none' && assigned !== '') {
    if (assigned === 'all' || assigned === 'branch_all') return true;
    return assigned === reportKey;
  }

  // إذا لم يكن مقيداً، فالكادر يرى المواقف المتاحة
  return true;
};

/**
 * الدورة ثنائية الأشهر المعتمدة لموقف الكميات الموقوفة:
 * شهر 11: يغطي شهري (10 - 11) تشرين الأول وتشرين الثاني
 * شهر 1: يغطي شهري (12 - 1) كانون الأول وكانون الثاني
 * شهر 3: يغطي شهري (2 - 3) شباط وآذار
 * شهر 5: يغطي شهري (4 - 5) نيسان وأيار
 * شهر 7: يغطي شهري (6 - 7) حزيران وتموز
 * شهر 9: يغطي شهري (8 - 9) آب وأيلول
 */
export function getBimonthlyPeriod(monthStr: string) {
  if (!monthStr || !monthStr.includes('-')) {
    return {
      periodMonth: monthStr || '2026-11',
      label: 'موقف كل شهرين',
      shortLabel: 'كل شهرين',
      monthsCovered: [10, 11] as [number, number],
      cycleName: 'كل شهرين',
      cycleMonth: 11,
      year: new Date().getFullYear()
    };
  }

  const [y, m] = monthStr.split('-').map(Number);
  let targetYear = y;
  let targetMonth = 11;
  let monthsCovered: [number, number] = [10, 11];
  let label = '';
  let shortLabel = '';
  let cycleName = '';

  if (m === 12 || m === 1) {
    targetYear = m === 12 ? y + 1 : y;
    targetMonth = 1;
    monthsCovered = [12, 1];
    label = `موقف شهرين (كانون الأول ${targetYear - 1} وكانون الثاني ${targetYear}) [12 - 1]`;
    shortLabel = `شهرين (12 - 1) / ${targetYear}`;
    cycleName = `كانون الثاني (12 - 1)`;
  } else if (m === 2 || m === 3) {
    targetMonth = 3;
    monthsCovered = [2, 3];
    label = `موقف شهرين (شباط وآذار 2 - 3) لسنة ${targetYear}`;
    shortLabel = `شهرين (2 - 3) / ${targetYear}`;
    cycleName = `آذار (2 - 3)`;
  } else if (m === 4 || m === 5) {
    targetMonth = 5;
    monthsCovered = [4, 5];
    label = `موقف شهرين (نيسان وأيار 4 - 5) لسنة ${targetYear}`;
    shortLabel = `شهرين (4 - 5) / ${targetYear}`;
    cycleName = `أيار (4 - 5)`;
  } else if (m === 6 || m === 7) {
    targetMonth = 7;
    monthsCovered = [6, 7];
    label = `موقف شهرين (حزيران وتموز 6 - 7) لسنة ${targetYear}`;
    shortLabel = `شهرين (6 - 7) / ${targetYear}`;
    cycleName = `تموز (6 - 7)`;
  } else if (m === 8 || m === 9) {
    targetMonth = 9;
    monthsCovered = [8, 9];
    label = `موقف شهرين (آب وأيلول 8 - 9) لسنة ${targetYear}`;
    shortLabel = `شهرين (8 - 9) / ${targetYear}`;
    cycleName = `أيلول (8 - 9)`;
  } else {
    // 10 or 11
    targetMonth = 11;
    monthsCovered = [10, 11];
    label = `موقف شهرين (تشرين الأول وتشرين الثاني 10 - 11) لسنة ${targetYear}`;
    shortLabel = `شهرين (10 - 11) / ${targetYear}`;
    cycleName = `تشرين الثاني (10 - 11)`;
  }

  const periodMonth = `${targetYear}-${String(targetMonth).padStart(2, '0')}`;
  return { 
    periodMonth, 
    label, 
    shortLabel, 
    monthsCovered, 
    cycleName,
    cycleMonth: targetMonth,
    year: targetYear 
  };
}

export function getPrevBimonthly(currentBimonthly: string): string {
  const [y, m] = currentBimonthly.split('-').map(Number);
  if (m === 1) return `${y - 1}-11`;
  return `${y}-${String(m - 2).padStart(2, '0')}`;
}

export function getNextBimonthly(currentBimonthly: string): string {
  const [y, m] = currentBimonthly.split('-').map(Number);
  if (m === 11) return `${y + 1}-01`;
  return `${y}-${String(m + 2).padStart(2, '0')}`;
}

export function getBimonthlyOptionsForYear(year: number) {
  return [
    { value: `${year}-11`, periodMonth: `${year}-11`, label: `دورة تشرين الثاني (10 - 11) / ${year} — تشرين الأول وتشرين الثاني` },
    { value: `${year}-09`, periodMonth: `${year}-09`, label: `دورة أيلول (8 - 9) / ${year} — آب وأيلول` },
    { value: `${year}-07`, periodMonth: `${year}-07`, label: `دورة تموز (6 - 7) / ${year} — حزيران وتموز` },
    { value: `${year}-05`, periodMonth: `${year}-05`, label: `دورة أيار (4 - 5) / ${year} — نيسان وأيار` },
    { value: `${year}-03`, periodMonth: `${year}-03`, label: `دورة آذار (2 - 3) / ${year} — شباط وآذار` },
    { value: `${year}-01`, periodMonth: `${year}-01`, label: `دورة كانون الثاني (12 - 1) / ${year} — كانون الأول وكانون الثاني` },
  ];
}

/**
 * تنظيف وتوحيد العناوين والنصوص العربية لمطابقة الحقول بدقة
 */
export const cleanArabicHeader = (s: any) => String(s || '')
  .replace(/\s+/g, ' ')
  .replace(/[إأآا]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي')
  .replace(/[\u200B-\u200D\uFEFF]/g, '')
  .trim()
  .toLowerCase();

/**
 * توحيد أسماء الفروع والمحافظات
 */
export const normalizeBranchName = (b: any) => String(b || '')
  .replace(/^فرع\s+/, '')
  .replace(/[إأآا]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي')
  .trim()
  .toLowerCase();

/**
 * مطابقة ذكية لأسماء الفروع والمحافظات
 */
export const isMatchingBranch = (b1: any, b2: any) => {
  const n1 = normalizeBranchName(b1);
  const n2 = normalizeBranchName(b2);
  if (!n1 || !n2) return false;
  return n1 === n2 || n1.includes(n2) || n2.includes(n1);
};

/**
 * فحص ما إذا كان الحقل يمثل نسبة مئوية (ليحسب المعدل المتوسط بدلاً من الجمع التراكمي المفرط)
 */
export const isPercentageField = (f: ReportField | { name: string; label?: string }): boolean => {
  const name = String(f.name || '').toLowerCase();
  const label = String(f.label || '');
  return (
    name.includes('rate') ||
    name.includes('percentage') ||
    name.includes('ratio') ||
    name.includes('percent') ||
    label.includes('نسبة') ||
    label.includes('%')
  );
};

/**
 * دالة مركزية فائقة الذكاء لاسترجاع قيمة الحقل من سجل القيد مهما كان مسمى الحقل
 * تدعم: اسم الحقل البرمجي، العنوان العربي، العناوين المنظفة، والأسماء البديلة (Aliases)
 */
export function getReportRowValue(
  row: any,
  field: ReportField | { name: string; label?: string; aliases?: string[]; type?: string }
): any {
  if (!row) return '';
  // 1. الفحص المباشر عبر الاسم البرمجي للحقل
  if (row[field.name] !== undefined && row[field.name] !== null && row[field.name] !== '') {
    return row[field.name];
  }
  // 2. الفحص عبر العنوان العربي الرسمي
  if (field.label && row[field.label] !== undefined && row[field.label] !== null && row[field.label] !== '') {
    return row[field.label];
  }
  // 3. الفحص عبر العنوان العربي المنظف
  const cleanLabel = field.label ? cleanArabicHeader(field.label) : '';
  if (cleanLabel && row[cleanLabel] !== undefined && row[cleanLabel] !== null && row[cleanLabel] !== '') {
    return row[cleanLabel];
  }
  // 4. الفحص عبر قائمة الأسماء البديلة (Aliases)
  if (Array.isArray(field.aliases)) {
    for (const alias of field.aliases) {
      if (row[alias] !== undefined && row[alias] !== null && row[alias] !== '') {
        return row[alias];
      }
      const cAlias = cleanArabicHeader(alias);
      if (row[cAlias] !== undefined && row[cAlias] !== null && row[cAlias] !== '') {
        return row[cAlias];
      }
    }
  }
  // 5. الفحص عبر كافة مفاتيح السجل للتطابق المرن
  const cleanFieldName = cleanArabicHeader(field.name);
  for (const [k, v] of Object.entries(row)) {
    if (v === undefined || v === null || v === '') continue;
    const cleanK = cleanArabicHeader(k);
    if (cleanLabel && cleanK === cleanLabel) return v;
    if (cleanFieldName && cleanK === cleanFieldName) return v;
    if (Array.isArray(field.aliases) && field.aliases.some(a => cleanArabicHeader(a) === cleanK)) {
      return v;
    }
  }
  return '';
}

/**
 * توحيد صيغة مفتاح الشهر إلى YYYY-MM
 * يتعامل مع الأرقام العربية، الفواصل، الأشهر المكونة من خانة واحدة (2026-5 -> 2026-05)، والتواريخ الكاملة
 * ويدعم كائنات التواريخ وتوقيتات فايرستور (Firestore Timestamps) والصيغ العراقية الشائعة (DD/MM/YYYY)
 */
export function normalizeMonthKey(val: any): string | null {
  if (!val) return null;

  // دعم كائنات Firestore Timestamp أو Date المباشرة
  if (val === 'all') return 'all';

  if (typeof val === 'object') {
    if (typeof val.toDate === 'function') {
      const d = val.toDate();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }
    if (typeof val.seconds === 'number') {
      const d = new Date(val.seconds * 1000);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }
    if (val instanceof Date) {
      return `${val.getFullYear()}-${String(val.getMonth() + 1).padStart(2, '0')}`;
    }
  }

  const str = String(val)
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .trim();
  if (!str) return null;
  if (str.toLowerCase() === 'all' || str === 'كافة الأشهر' || str === 'الكل') return 'all';

  // 1. فحص أسماء الأشهر العربية مع السنة (مثل: أيار 2026، مايس 2026، كانون الثاني 2026)
  const arabicMonthsMap: Record<string, string> = {
    'كانون الثاني': '01', 'يناير': '01',
    'شباط': '02', 'فبراير': '02',
    'آذار': '03', 'اذار': '03', 'مارس': '03',
    'نيسان': '04', 'ابريل': '04', 'أبريل': '04',
    'أيار': '05', 'ايار': '05', 'مايس': '05', 'مايو': '05',
    'حزيران': '06', 'يونيو': '06',
    'تموز': '07', 'يوليو': '07',
    'آب': '08', 'اب': '08', 'اغسطس': '08', 'أغسطس': '08',
    'أيلول': '09', 'ايلول': '09', 'سبتمبر': '09',
    'تشرين الأول': '10', 'تشرين الاول': '10', 'اكتوبر': '10', 'أكتوبر': '10',
    'تشرين الثاني': '11', 'نوفمبر': '11',
    'كانون الأول': '12', 'كانون الاول': '12', 'ديسمبر': '12',
  };

  for (const [arName, mm] of Object.entries(arabicMonthsMap)) {
    if (str.includes(arName)) {
      const yrMatch = str.match(/20\d{2}/);
      const yr = yrMatch ? yrMatch[0] : new Date().getFullYear().toString();
      return `${yr}-${mm}`;
    }
  }

  // 2. صيغة DD-MM-YYYY أو DD/MM/YYYY أو DD.MM.YYYY (شائعة جداً في الكتب والمخاطبات العراقية)
  const m_dmy = str.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})/);
  if (m_dmy) {
    const y = m_dmy[3];
    const m = String(parseInt(m_dmy[2], 10)).padStart(2, '0');
    return `${y}-${m}`;
  }

  // 3. YYYY-MM أو YYYY/MM أو YYYY_MM أو تاريخ يبدأ بـ YYYY-MM
  const m1 = str.match(/^(\d{4})[-/_.](\d{1,2})/);
  if (m1) {
    const y = m1[1];
    const m = String(parseInt(m1[2], 10)).padStart(2, '0');
    return `${y}-${m}`;
  }

  // 4. MM-YYYY أو MM/YYYY (مثل 08-2026 أو 8/2026 أو موقف شهر 08-2026)
  const m_my_any = str.match(/(?:^|[^\d])([0-1]?\d)[-/_.](\d{4})(?:[^\d]|$)/);
  if (m_my_any) {
    const mm = parseInt(m_my_any[1], 10);
    const yy = parseInt(m_my_any[2], 10);
    if (mm >= 1 && mm <= 12 && yy >= 2020 && yy <= 2035) {
      return `${yy}-${String(mm).padStart(2, '0')}`;
    }
  }

  // 5. MM-YYYY كقيمة كاملة
  const m2 = str.match(/^(\d{1,2})[-/_.](\d{4})$/);
  if (m2) {
    const y = m2[2];
    const m = String(parseInt(m2[1], 10)).padStart(2, '0');
    return `${y}-${m}`;
  }

  // 6. استخراج YYYY-MM من أي نص مركب (مثل 2026-05-W4 أو معرفات المستندات)
  const m3 = str.match(/(\d{4})[-/_.](\d{1,2})/);
  if (m3) {
    const y = m3[1];
    const m = String(parseInt(m3[2], 10)).padStart(2, '0');
    return `${y}-${m}`;
  }

  // 7. إذا كان النص رقماً من 1 إلى 12 يمثل الشهر الحالي
  if (/^([1-9]|1[0-2])$/.test(str)) {
    const yr = new Date().getFullYear().toString();
    return `${yr}-${str.padStart(2, '0')}`;
  }

  return null;
}

/**
 * استخراج الشهر الموحد YYYY-MM من سجل القيد مهما كان اسم الحقل المخزن
 */
export function extractRowMonth(row: any): string | null {
  if (!row) return null;

  // 1. فحص حقول السنة والشهر المنفصلة إن وجدت
  if (row.year && (row.month || row.monthNum || row.monthNumber)) {
    const y = String(row.year).trim();
    const m = String(row.month || row.monthNum || row.monthNumber).trim().padStart(2, '0');
    if (/^\d{4}$/.test(y) && /^\d{1,2}$/.test(m)) {
      return `${y}-${m}`;
    }
  }

  // 2. الحقول الصريحة للشهر والفترة (تُفحص أولاً وبدقة تامة قبل أي حقول توقيت)
  const primaryFields = [
    row.periodMonth, row.month, row.periodKey, row.selectedMonth,
    row.reportMonth, row.report_month, row.monthKey, row.period_month,
    row.monthName, row.month_name, row.targetMonth, row.monthYear,
    row.dateStr, row.periodDate, row.dayDate, row.date, row.orderDate,
    row.doneDate, row.entryDate, row.weekId, row.period, row.docId
  ];
  for (const f of primaryFields) {
    const norm = normalizeMonthKey(f);
    if (norm && norm !== 'all') return norm;
  }

  // 3. فحص حقول التاريخ والوقت كبديل ثانوي إن لم يتوفر أي حقل صريح للشهر
  const fallbackFields = [row.entryTimestamp, row.id];
  for (const f of fallbackFields) {
    const norm = normalizeMonthKey(f);
    if (norm && norm !== 'all') return norm;
  }

  return null;
}

/**
 * استخراج رقم الأسبوع (1 إلى 5) من السجل بدقة ومرونة من أي حقل أو تسمية أو تاريخ
 * ويطبق معيار التوزيع العراقي: (1-7 أسبوع 1، 8-14 أسبوع 2، 15-21 أسبوع 3، 22-نهاية الشهر أسبوع 4)
 */
export function extractRowWeek(row: any): number | null {
  if (!row) return null;

  // 1. الحقول الرقمية المباشرة
  const directFields = [row.weekNumber, row.week, row.selectedWeek, row.weekNum, row.week_number, row.weekNo];
  for (const f of directFields) {
    if (f !== undefined && f !== null && f !== '') {
      const match = String(f)
        .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
        .match(/(\d+)/);
      if (match) {
        const n = parseInt(match[1], 10);
        if (n >= 1 && n <= 5) return n;
      }
    }
  }

  // 2. من معرف الأسبوع أو النص
  const stringFields = [row.weekId, row.periodKey, row.weekLabel, row.period, row.id];
  for (const s of stringFields) {
    if (typeof s === 'string') {
      const converted = s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
      const matchW = converted.match(/[-_]?[Ww](\d+)/) || 
                     converted.match(/(?:الأسبوع|الاسبوع)\s*(\d+)/);
      if (matchW) {
        const n = parseInt(matchW[1], 10);
        if (n >= 1 && n <= 5) return n;
      }
    }
  }

  // 3. التسميات النصية العربية
  const combinedText = `${row.weekLabel || ''} ${row.period || ''} ${row.week || ''}`;
  if (combinedText.includes('الأول') || combinedText.includes('الاول') || combinedText.includes('الأولى') || combinedText.includes('الاولى')) return 1;
  if (combinedText.includes('الثاني') || combinedText.includes('الثانية')) return 2;
  if (combinedText.includes('الثالث') || combinedText.includes('الثالثة')) return 3;
  if (combinedText.includes('الرابع') || combinedText.includes('الرابعة')) return 4;
  if (combinedText.includes('الخامس') || combinedText.includes('الخامسة')) return 5;

  // 4. استخراج الأسبوع بذكاء من حقول التواريخ المتاحة في القيد (تاريخ الموقف الفعلي وليس تاريخ الإنشاء)
  const dateCandidates = [
    row.date, row.periodDate, row.dayDate, row.orderDate, row.entryDate
  ];
  for (const dc of dateCandidates) {
    if (!dc) continue;
    let dayNum: number | null = null;

    if (typeof dc === 'object') {
      if (typeof dc.toDate === 'function') {
        dayNum = dc.toDate().getDate();
      } else if (typeof dc.seconds === 'number') {
        dayNum = new Date(dc.seconds * 1000).getDate();
      } else if (dc instanceof Date) {
        dayNum = dc.getDate();
      }
    } else if (typeof dc === 'string') {
      const cleanDc = dc.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).trim();
      // YYYY-MM-DD
      const mIso = cleanDc.match(/^\d{4}[-/.]\d{1,2}[-/.](\d{1,2})/);
      if (mIso) {
        dayNum = parseInt(mIso[1], 10);
      } else {
        // DD-MM-YYYY أو DD/MM/YYYY
        const mDmy = cleanDc.match(/^(\d{1,2})[-/.]\d{1,2}[-/.]\d{4}/);
        if (mDmy) {
          dayNum = parseInt(mDmy[1], 10);
        }
      }
    }

    if (dayNum !== null && dayNum >= 1 && dayNum <= 31) {
      if (dayNum <= 7) return 1;
      if (dayNum <= 14) return 2;
      if (dayNum <= 21) return 3;
      return 4;
    }
  }

  return null;
}

/**
 * مطابقة دقيقة وذكية وموحدة للسجل مع الفترة أو الأسبوع المختار
 */
export function matchesReportPeriod(row: any, options: {
  periodType: string;
  targetMonth?: string;
  targetWeek?: number | string | 'all';
  targetDate?: string;
  reportKey?: string;
}): boolean {
  if (!row || row.isReportMeta) return false;

  const { periodType, targetMonth, targetWeek, targetDate, reportKey } = options;
  const normTargetMonth = normalizeMonthKey(targetMonth);

  // المواقف اليومية
  if (periodType === 'daily') {
    if (!targetDate) return true;
    const cleanDate = targetDate.trim();
    if (row.date === cleanDate || row.periodDate === cleanDate || row.dayDate === cleanDate || row.periodKey === cleanDate) {
      return true;
    }
    if (typeof row.date === 'string' && row.date.startsWith(cleanDate)) return true;
    if (typeof row.periodDate === 'string' && row.periodDate.startsWith(cleanDate)) return true;
    return false;
  }

  // المواقف الدورية كل شهرين (bimonthly)
  if (periodType === 'bimonthly' || reportKey === 'stopped_quantities_monthly') {
    if (!normTargetMonth || normTargetMonth === 'all') return true;
    const targetBimonthly = getBimonthlyPeriod(normTargetMonth).periodMonth;
    const rowMonth = extractRowMonth(row);
    if (!rowMonth) return true; // لا تحجب القيد إذا لم يمكن استخراج الشهر
    const rowBimonthly = getBimonthlyPeriod(rowMonth).periodMonth;
    return rowBimonthly === targetBimonthly;
  }

  // فحص مطابقة الشهر للمواقف الشهرية والأسبوعية
  if (normTargetMonth && normTargetMonth !== 'all') {
    const rowMonth = extractRowMonth(row);
    // إذا كان السجل يحتوي على شهر محدد صراحة ويختلف عن الشهر المستهدف، يستبعد
    // أما إذا لم يحتوِ على شهر أو تعذر استخراجه، فيُعرض منعاً لتصفير البيانات المسترجعة
    if (rowMonth && rowMonth !== normTargetMonth) {
      return false;
    }
  }

  // المواقف الأسبوعية
  if (periodType === 'weekly') {
    // إذا كان المختار عرض كافة أسابيع الشهر أو الموقف الشامل لكافة الأشهر
    if (targetWeek === 'all' || !targetWeek || normTargetMonth === 'all') {
      return true;
    }

    const targetWeekNum = typeof targetWeek === 'string' ? parseInt(targetWeek, 10) : targetWeek;
    const rowWeek = extractRowWeek(row);

    if (rowWeek !== null) {
      return rowWeek === targetWeekNum;
    }

    // مطابقة weekId إن وجد
    if (normTargetMonth && row.weekId) {
      const expectedWeekId = `${normTargetMonth}-W${targetWeekNum}`;
      if (String(row.weekId).toUpperCase() === expectedWeekId.toUpperCase()) {
        return true;
      }
    }

    // في حال عدم وجود رقم أسبوع مسجل في القيد أو تعذر استخراجه، يعرض السجل في كافة الأسابيع لتجنب ضياعه
    return true;
  }

  // المواقف الشهرية
  return true;
}


