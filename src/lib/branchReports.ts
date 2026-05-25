export type ReportField = {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'textarea' | 'select' | 'date';
  options?: string[];
  total?: boolean;
  required?: boolean;
};

export type BranchReportConfig = {
  key: string;
  title: string;
  subtitle?: string;
  category: 'admin' | 'products' | 'factories' | 'stations';
  period: 'monthly' | 'weekly' | 'quarterly';
  dbCollection: string;
  fields: ReportField[];
  totalFields?: string[];
  footerNote?: string;
};

export const DIVISION_PREFIXES = ['south', 'central', 'middle', 'western'] as const;
export const DIVISION_LABELS: Record<string, string> = {
  south: 'شعبة متابعة الجنوبية',
  central: 'شعبة المتابعة المركزية',
  middle: 'شعبة متابعة الفرات الأوسط',
  western: 'شعبة متابعة الغربية',
};

export const DIVISION_PROVINCES: Record<string, string[]> = {
  south: ['البصرة', 'ميسان', 'ذي قار', 'واسط'],
  central: ['بغداد'],
  middle: ['بابل', 'الديوانية', 'كربلاء المقدسة', 'النجف الاشرف', 'المثنى'],
  western: ['الانبار', 'صلاح الدين', 'نينوى', 'ديالى', 'كركوك'],
};

const branchField: ReportField = { name: 'branch', label: 'الفرع', type: 'select', required: true };
const notesField: ReportField = { name: 'notes', label: 'الملاحظات', type: 'textarea' };

export const BRANCH_REPORTS: BranchReportConfig[] = [
  {
    key: 'committees_monthly',
    category: 'admin',
    period: 'monthly',
    title: 'الموقف الشهري للجان',
    dbCollection: 'rep_committees_monthly',
    fields: [
      branchField,
      { name: 'committeeType', label: 'نوع اللجنة', type: 'select', options: ['دائمية', 'تحقيقية', 'فنية', 'فرق عمل', 'مشتريات', 'مناقصات', 'تضمين', 'تظلمات', 'GPRS', 'أخرى'] },
      { name: 'adminOrder', label: 'الأمر الإداري', type: 'text' },
      { name: 'casesCount', label: 'عدد القضايا', type: 'number', total: true },
      { name: 'subject', label: 'موضوعها', type: 'textarea' },
      { name: 'doneCount', label: 'المنجز', type: 'number', total: true },
      { name: 'notDoneCount', label: 'غير منجز', type: 'number', total: true },
      { name: 'pendingApproval', label: 'قيد المصادقة', type: 'number', total: true },
      notesField,
    ],
    totalFields: ['casesCount', 'doneCount', 'notDoneCount', 'pendingApproval'],
  },
  {
    key: 'projects_monthly',
    category: 'admin',
    period: 'monthly',
    title: 'الموقف الشهري للمشاريع',
    dbCollection: 'rep_projects_monthly',
    fields: [
      branchField,
      { name: 'projectName', label: 'اسم المشروع', type: 'text' },
      { name: 'financialAllocation', label: 'التخصيص المالي', type: 'number', total: true },
      { name: 'spentAmount', label: 'المبلغ المصروف', type: 'number', total: true },
      { name: 'completionRate', label: 'نسبة الإنجاز', type: 'number', total: true },
      { name: 'startDate', label: 'تاريخ المباشرة', type: 'date' },
      { name: 'projectDuration', label: 'مدة المشروع', type: 'text' },
      { name: 'delayReasons', label: 'أسباب التأخير', type: 'textarea' },
    ],
    totalFields: ['financialAllocation', 'spentAmount', 'completionRate'],
  },
  {
    key: 'field_tours_monthly',
    category: 'admin',
    period: 'monthly',
    title: 'الموقف الشهري للجولات الميدانية',
    dbCollection: 'rep_field_tours_monthly',
    fields: [
      branchField,
      { name: 'siteName', label: 'اسم الموقع أو المنفذ', type: 'text' },
      { name: 'visitorRole', label: 'مدير الفرع / الوكيل / المخول بالزيارة', type: 'text' },
      { name: 'workLogsCount', label: 'عدد سجلات الاشتغال', type: 'number', total: true },
      notesField,
    ],
    totalFields: ['workLogsCount'],
  },
  {
    key: 'advanced_staff_monthly',
    category: 'admin',
    period: 'monthly',
    title: 'الموقف الشهري لتواجد الكوادر المتقدمة في الاستعلامات',
    dbCollection: 'rep_advanced_staff_monthly',
    fields: [
      branchField,
      { name: 'staffName', label: 'اسم الكادر المتقدم', type: 'text' },
      { name: 'jobTitle', label: 'المنصب', type: 'text' },
      { name: 'visitorsCount', label: 'عدد المراجعين', type: 'number', total: true },
      { name: 'completedCount', label: 'عدد المعاملات المنجزة', type: 'number', total: true },
      notesField,
    ],
    totalFields: ['visitorsCount', 'completedCount'],
  },
  {
    key: 'weekly_quantities',
    category: 'stations',
    period: 'weekly',
    title: 'موقف تجهيز محطات تعبئة الوقود (حكومية + مشيدة) في الفروع التوزيعية',
    subtitle: 'يحسب أسبوعياً فقط حسب تقسيم 1-7، 8-14، 15-21، 22-نهاية الشهر',
    dbCollection: 'rep_weekly_quantities',
    fields: [
      branchField,
      { name: 'gasOutlets', label: 'عدد منافذ الغاز', type: 'number', total: true },
      { name: 'gasOilOutlets', label: 'عدد منافذ زيت الغاز', type: 'number', total: true },
      { name: 'whiteOilOutlets', label: 'عدد منافذ النفط الأبيض', type: 'number', total: true },
      { name: 'govStations', label: 'عدد المحطات الحكومي', type: 'number', total: true },
      { name: 'privateStations', label: 'عدد المحطات الأهلية', type: 'number', total: true },
      { name: 'product', label: 'المنتوج', type: 'select', options: ['سوبر', 'محسن', 'عادي', 'المجموع', 'نفط أبيض', 'زيت الغاز', 'الغاز السائل'] },
      { name: 'weeklyQty', label: 'الكمية المجهزة أسبوعياً', type: 'number', total: true },
      { name: 'previousWeekQty', label: 'تجهيز الأسبوع السابق', type: 'number', total: true },
      { name: 'dailyAverage', label: 'المعدل اليومي', type: 'number', total: true },
      { name: 'govWeeklyQty', label: 'كمية تجهيز الحكومي الأسبوعي', type: 'number', total: true },
      { name: 'privateWeeklyQty', label: 'كمية تجهيز الأهلي الأسبوعي', type: 'number', total: true },
      { name: 'supplySource', label: 'جهة التجهيز', type: 'text' },
      notesField,
    ],
    totalFields: ['gasOutlets', 'gasOilOutlets', 'whiteOilOutlets', 'govStations', 'privateStations', 'weeklyQty', 'previousWeekQty', 'dailyAverage', 'govWeeklyQty', 'privateWeeklyQty'],
  },
  {
    key: 'factories_monthly',
    category: 'factories',
    period: 'monthly',
    title: 'الموقف الشهري للمجهز للمعامل',
    dbCollection: 'rep_factories_monthly',
    fields: [
      branchField,
      { name: 'asphaltFactories', label: 'عدد معامل الإسفلت', type: 'number', total: true },
      { name: 'asphaltQty', label: 'كمية الإسفلت المجهزة', type: 'number', total: true },
      { name: 'asphaltOutlet', label: 'منفذ تجهيز الإسفلت', type: 'text' },
      { name: 'gypsumFactories', label: 'عدد معامل الجص', type: 'number', total: true },
      { name: 'gypsumQty', label: 'كمية الجص المجهزة', type: 'number', total: true },
      { name: 'gypsumOutlet', label: 'منفذ تجهيز الجص', type: 'text' },
      { name: 'brickFactories', label: 'عدد معامل الطابوق', type: 'number', total: true },
      { name: 'brickQty', label: 'كمية الطابوق المجهزة', type: 'number', total: true },
      { name: 'brickOutlet', label: 'منفذ تجهيز الطابوق', type: 'text' },
      notesField,
    ],
    totalFields: ['asphaltFactories', 'asphaltQty', 'gypsumFactories', 'gypsumQty', 'brickFactories', 'brickQty'],
  },
  {
    key: 'government_transport_monthly',
    category: 'products',
    period: 'monthly',
    title: 'الموقف الشهري لنشاط نقل السيارات الحكومية',
    dbCollection: 'rep_government_transport_monthly',
    fields: [
      branchField,
      { name: 'tankerType', label: 'صنف الحوضية', type: 'select', options: ['حوضيات وقود', 'حوضيات نقل غاز LPG', 'سيارات خفيفة', 'أخرى'] },
      { name: 'capacityCategory', label: 'فئة السعة / حجم الحمولة', type: 'text' },
      { name: 'totalTankers', label: 'عدد الحوضيات الكلي', type: 'number', total: true },
      { name: 'stoppedTankers', label: 'عدد الحوضيات العاطلة', type: 'number', total: true },
      { name: 'workingTankers', label: 'عدد الحوضيات العاملة', type: 'number', total: true },
      { name: 'totalTrips', label: 'إجمالي عدد النقلات', type: 'number', total: true },
      { name: 'totalTransportedQty', label: 'إجمالي الكمية المنقولة / لتر', type: 'number', total: true },
      { name: 'internalTrips', label: 'النقل الداخلي / عدد النقلات', type: 'number', total: true },
      { name: 'internalQty', label: 'النقل الداخلي / الكمية المنقولة لتر', type: 'number', total: true },
      { name: 'externalTrips', label: 'النقل الخارجي / عدد النقلات', type: 'number', total: true },
      { name: 'externalQty', label: 'النقل الخارجي / الكمية المنقولة لتر', type: 'number', total: true },
      { name: 'monthlyRevenue', label: 'الإيرادات الشهرية المتحققة من النقل', type: 'number', total: true },
      { name: 'profit', label: 'الربح المتحقق', type: 'number', total: true },
      { name: 'expenses', label: 'المصروفات', type: 'number', total: true },
      notesField,
    ],
    totalFields: ['totalTankers', 'stoppedTankers', 'workingTankers', 'totalTrips', 'totalTransportedQty', 'internalTrips', 'internalQty', 'externalTrips', 'externalQty', 'monthlyRevenue', 'profit', 'expenses'],
  },
  {
    key: 'lpg_sales_monthly',
    category: 'products',
    period: 'monthly',
    title: 'الموقف الشهري لمبيعات الغاز السائل',
    dbCollection: 'rep_lpg_sales_monthly',
    fields: [
      branchField,
      { name: 'privateFactories', label: 'عدد المعامل الأهلية', type: 'number', total: true },
      { name: 'govFactories', label: 'عدد المعامل الحكومية', type: 'number', total: true },
      { name: 'stationsYardsOutlets', label: 'عدد منافذ المحطات والساحات', type: 'number', total: true },
      { name: 'equippedQty', label: 'الكمية المجهزة', type: 'number', total: true },
      notesField,
    ],
    totalFields: ['privateFactories', 'govFactories', 'stationsYardsOutlets', 'equippedQty'],
  },
  {
    key: 'bakeries_white_oil_monthly',
    category: 'products',
    period: 'monthly',
    title: 'الموقف الشهري لتجهيز الأفران والمخابز بمنتوج النفط الأبيض',
    dbCollection: 'rep_bakeries_white_oil_monthly',
    fields: [
      branchField,
      { name: 'ovensCount', label: 'عدد الأفران', type: 'number', total: true },
      { name: 'commercialQty', label: 'الكمية بالتجاري', type: 'number', total: true },
      { name: 'officialQty', label: 'الكمية بالرسمي', type: 'number', total: true },
      notesField,
    ],
    totalFields: ['ovensCount', 'commercialQty', 'officialQty'],
  },
  {
    key: 'white_oil_lpg_agencies_monthly',
    category: 'products',
    period: 'monthly',
    title: 'الموقف الشهري بعدد وكالات النفط الأبيض والغاز السائل الجوالة',
    dbCollection: 'rep_white_oil_lpg_agencies_monthly',
    fields: [
      branchField,
      { name: 'receivedAgenciesCount', label: 'عدد الوكالات التي استلمت المنتوج', type: 'number', total: true },
      { name: 'notReceivedAgenciesCount', label: 'عدد الوكالات التي لم تستلم المنتوج', type: 'number', total: true },
      { name: 'reason', label: 'السبب', type: 'textarea' },
    ],
    totalFields: ['receivedAgenciesCount', 'notReceivedAgenciesCount'],
  },
  {
    key: 'stopped_quantities_monthly',
    category: 'products',
    period: 'monthly',
    title: 'الموقف الشهري بالكميات الموقوفة',
    dbCollection: 'rep_stopped_quantities_monthly',
    fields: [
      branchField,
      { name: 'stoppedOnStations', label: 'الكمية الموقوفة على المحطات والساحات', type: 'number', total: true },
      { name: 'stoppedOnDrivers', label: 'الكمية الموقوفة على السواق', type: 'number', total: true },
      { name: 'stoppedOnCompanies', label: 'الكمية الموقوفة على الشركات الناقلة', type: 'number', total: true },
      { name: 'product', label: 'المنتوج', type: 'text' },
      notesField,
    ],
    totalFields: ['stoppedOnStations', 'stoppedOnDrivers', 'stoppedOnCompanies'],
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
      { name: 'receivedQty', label: 'الكمية المستلمة', type: 'number', total: true },
      { name: 'soldQty', label: 'الكمية المباعة', type: 'number', total: true },
      { name: 'salesAmount', label: 'مبلغ المبيعات', type: 'number', total: true },
      { name: 'remainingQty', label: 'المتبقي', type: 'number', total: true },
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
      { name: 'calibrationAmount', label: 'مبلغ التكييل', type: 'number', total: true },
      { name: 'maintenanceAmount', label: 'مبلغ الصيانة', type: 'number', total: true },
      { name: 'materialsSales', label: 'مبيعات المواد', type: 'number', total: true },
      { name: 'engineeringInspectionAmount', label: 'مبلغ الفحص الهندسي', type: 'number', total: true },
      { name: 'fireSystemsMaintenance', label: 'مبالغ صيانة منظومات الإطفاء', type: 'number', total: true },
      { name: 'paperPrintsSales', label: 'مبيعات المطبوعات الورقية', type: 'number', total: true },
      { name: 'otherRevenues', label: 'واردات أخرى', type: 'number', total: true },
      notesField,
    ],
    totalFields: ['calibrationAmount', 'maintenanceAmount', 'materialsSales', 'engineeringInspectionAmount', 'fireSystemsMaintenance', 'paperPrintsSales', 'otherRevenues'],
  },
];

export const CATEGORY_TITLES: Record<string, string> = {
  admin: 'الإدارة والأمن',
  products: 'حركة المنتجات',
  factories: 'المعامل ودوائر الدولة',
  stations: 'محطات التعبئة والكهرباء والمولدات',
};

export const REPORTS_BY_KEY = Object.fromEntries(BRANCH_REPORTS.map((r) => [r.key, r]));
export const getReportsByCategory = (category: BranchReportConfig['category']) => BRANCH_REPORTS.filter((r) => r.category === category);
export const getCollectionName = (prefix: string, report: BranchReportConfig) => `${prefix}_${report.dbCollection}`;
