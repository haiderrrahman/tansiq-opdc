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
  category: 'admin' | 'products' | 'factories' | 'stations';
  period: 'monthly' | 'weekly' | 'quarterly';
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

const branchField: ReportField = { name: 'branch', label: 'الفرع', type: 'select', required: true };
const notesField: ReportField = { name: 'notes', label: 'الملاحظات', type: 'textarea' };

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
      { name: 'gasOutlets', label: 'عدد منافذ الغاز', type: 'number', total: true },
      { name: 'gasOilOutlets', label: 'عدد منافذ زيت الغاز', type: 'number', total: true },
      { name: 'whiteOilOutlets', label: 'عدد منافذ النفط الأبيض', type: 'number', total: true },
      { name: 'govStations', label: 'عدد المحطات الحكومي', type: 'number', total: true, aliases: ['عدد المحطات الحكومية', 'عدد محطات الحكومي', 'عدد محطات الحكومية'] },
      { name: 'privateStations', label: 'عدد المحطات الأهلية', type: 'number', total: true, aliases: ['عدد محطات الأهلية', 'عدد المحطات الاهلي', 'عدد المحطات الاهلية'] },
      { name: 'product', label: 'المنتوج', type: 'select', options: ['سوبر', 'محسن', 'عادي', 'المجموع', 'نفط أبيض', 'زيت الغاز', 'الغاز السائل'] },
      { name: 'weeklyQty', label: 'الكمية المجهزة أسبوعياً', type: 'number', total: true },
      { name: 'previousWeekQty', label: 'تجهيز الأسبوع السابق', type: 'number', total: true },
      { name: 'dailyAverage', label: 'المعدل اليومي', type: 'number', total: true },
      { name: 'govWeeklyQty', label: 'كمية تجهيز الحكومي الأسبوعي', type: 'number', total: true },
      { name: 'privateWeeklyQty', label: 'كمية تجهيز الأهلي الأسبوعي', type: 'number', total: true },
      { name: 'supplySource', label: 'جهة التجهيز', type: 'text' },
      notesField,
    ],
    totalFields: ['gasOutlets', 'gasOilOutlets', 'whiteOilOutlets', 'govStations', 'privateStations'],
  },
  {
    key: 'committees_monthly',
    category: 'admin',
    period: 'monthly',
    title: 'الموقف الشهري للجان',
    dbCollection: 'rep_committees_monthly',
    fields: [
      branchField,
      { name: 'committeeType', label: 'نوع اللجنة', type: 'select', options: ['دائمية', 'تحقيقية', 'فنية', 'فرق عمل', 'مشتريات', 'مناقصات', 'تضمين', 'تظلمات', 'GPRS', 'أخرى'], aliases: ['النوع', 'نوع اللجنة'] },
      { name: 'adminOrder', label: 'الأمر الإداري', type: 'text', aliases: ['رقم الامر الإداري', 'رقم الأمر الإداري', 'الأمر الإداري', 'رقم الامر', 'رقم الأمر', 'الامر الاداري'] },
      { name: 'casesCount', label: 'عدد القضايا', type: 'number', total: true, aliases: ['عدد القضايا', 'القضايا'] },
      { name: 'subject', label: 'موضوعها', type: 'textarea', aliases: ['موضوع اللجنة', 'موضوعها', 'الموضوع', 'اسم اللجنة'] },
      { name: 'doneCount', label: 'المنجز', type: 'number', total: true, aliases: ['المنجز', 'منجز'] },
      { name: 'notDoneCount', label: 'غير منجز', type: 'number', total: true, aliases: ['غير منجز', 'غير المنجز'] },
      { name: 'pendingApproval', label: 'قيد المصادقة', type: 'number', total: true, aliases: ['قيد المصادقة', 'المصادقة'] },
      { ...notesField, aliases: ['الملاحظات', 'ملاحظات', 'أسباب التاخير', 'اسباب التاخير', 'أسباب التأخير'] },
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
      { name: 'budgetType', label: 'نوع الميزانية', type: 'text' },
      { name: 'referralAmount', label: 'مبلغ الإحالة', type: 'number', total: true },
      { name: 'spentAmount', label: 'المبلغ المصروف', type: 'number', total: true },
      { name: 'completionRate', label: 'نسبة الإنجاز %', type: 'number', total: true },
      { name: 'startDate', label: 'تاريخ المباشرة', type: 'text' },
      { name: 'projectDuration', label: 'مدة المشروع', type: 'text' },
      { name: 'additionalDuration', label: 'المدة الإضافية', type: 'text' },
      { name: 'delayReasons', label: 'أسباب التأخير', type: 'textarea' },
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
      { name: 'staffName', label: 'الكادر المتقدم', type: 'text' },
      { name: 'visitorsCount', label: 'عدد المراجعين', type: 'number', total: true },
      { name: 'completionPercentage', label: 'نسبة الانجاز', type: 'number', total: true },
      notesField,
    ],
    totalFields: ['visitorsCount', 'completionPercentage'],
  },
  {
    key: 'factories_monthly',
    category: 'factories',
    period: 'monthly',
    title: 'الموقف الشهري للمجهز للمعامل',
    dbCollection: 'rep_factories_monthly',
    fields: [
      branchField,
      { name: 'totalAsphaltFactories', label: 'عدد معامل الاسفلت الكلي', type: 'number', total: true },
      { name: 'equippedAsphaltFactories', label: 'عدد معامل الاسفلت المجهزة', type: 'number', total: true },
      { name: 'asphaltQty', label: 'الكمية المجهزة (لتر)', type: 'number', total: true },
      { name: 'asphaltOutlet', label: 'منفذ تجهيز معامل الاسفلت', type: 'text' },
      { name: 'totalGypsumFactories', label: 'عدد معامل الجص الكلي', type: 'number', total: true },
      { name: 'equippedGypsumFactories', label: 'عدد معامل الجص المجهزة', type: 'number', total: true },
      { name: 'gypsumQty', label: 'الكمية المجهزة لمعامل الجص (لتر)', type: 'number', total: true },
      { name: 'gypsumOutlet', label: 'منفذ تجهيز معامل الجص', type: 'text' },
      { name: 'totalBrickFactories', label: 'عدد معامل الطابوق الكلي', type: 'number', total: true },
      { name: 'equippedBrickFactories', label: 'عدد معامل الطابوق المجهزة', type: 'number', total: true },
      { name: 'brickQty', label: 'الكمية المجهزة الى معامل الطابوق', type: 'number', total: true },
      { name: 'brickOutlet', label: 'منفذ تجهيز معامل الطابوق', type: 'text' },
      { name: 'otherFactories', label: 'عدد المعامل الاخرى', type: 'number', total: true },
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
      { name: 'workingGovOutlets', label: 'عدد المنافذ الحكومية العاملة', type: 'number', total: true },
      { name: 'workingPrivateOutlets', label: 'عدد المنافذ الاهلية العاملة', type: 'number', total: true },
      { name: 'totalEquippedQty', label: 'الكمية المجهزة الكلية ( لتر )', type: 'number', total: true },
      { name: 'inProgressGovOutlets', label: 'عدد المنافذ الحكومية قيد الإنجاز', type: 'number', total: true },
      { name: 'inProgressPrivateOutlets', label: 'عدد المنافذ الاهلية قيد الإنجاز', type: 'number', total: true },
      { name: 'pendingGovOutlets', label: 'عدد المنافذ الحكومية قيد اكمال الإجراءات الإدارية والفنية', type: 'number', total: true },
      { name: 'pendingPrivateOutlets', label: 'عدد المنافذ الاهلية قيد اكمال الإجراءات الإدارية والفنية', type: 'number', total: true },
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
      { name: 'workingGasAgencies', label: 'عدد وكالات الغاز العاملة', type: 'number', total: true },
      { name: 'stoppedGasAgencies', label: 'عدد وكالات الغاز المتوقفة', type: 'number', total: true },
      { name: 'workingWhiteOilAgencies', label: 'عدد وكالات النفط الابيض العاملة', type: 'number', total: true },
      { name: 'stoppedWhiteOilAgencies', label: 'عدد وكالات النفط الغير عاملة', type: 'number', total: true },
    ],
    totalFields: ['workingGasAgencies', 'stoppedGasAgencies', 'workingWhiteOilAgencies', 'stoppedWhiteOilAgencies'],
  },
  {
    key: 'stopped_quantities_monthly',
    category: 'products',
    period: 'monthly',
    title: 'الموقف الشهري بالكميات الموقوفة',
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
      { name: 'paperPrintsSales', label: 'مبلغ مبيعات المطبوعات الورقية', type: 'number', total: true },
      { name: 'otherRevenues', label: 'واردات أخرى', type: 'number', total: true },
      notesField,
    ],
    totalFields: ['calibrationAmount', 'maintenanceAmount', 'materialsSales', 'engineeringInspectionAmount', 'fireSystemsMaintenance', 'paperPrintsSales', 'otherRevenues'],
  },
];

export const CATEGORY_TITLES: Record<string, string> = {
  stations: 'محطات التعبئة والكهرباء والمولدات',
  admin: 'الإدارة والأمن',
  products: 'حركة المنتجات',
  factories: 'المعامل ودوائر الدولة',
};

export const REPORTS_BY_KEY = Object.fromEntries(BRANCH_REPORTS.map((r) => [r.key, r]));
export const getReportsByCategory = (category: BranchReportConfig['category']) => BRANCH_REPORTS.filter((r) => r.category === category);
export const getCollectionName = (prefix: string, report: BranchReportConfig) => `${prefix}_${report.dbCollection}`;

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

