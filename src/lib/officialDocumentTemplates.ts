import { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, AlignmentType, WidthType, BorderStyle, HeadingLevel, Header, Footer } from 'docx';
import { saveAs } from 'file-saver';
import { DIVISION_HEADS, normalizeDepartmentName } from './departments';

export type OfficialDocType = 
  | 'dept_memo'        // مذكرة صادرة من القسم للهيئات والأقسام (بتوقيع مدير القسم)
  | 'dept_study'       // مطالعة صادرة من القسم للمدير العام (بتوقيع مدير القسم)
  | 'dept_cable'       // برقية صادرة من القسم (بتوقيع مدير القسم)
  | 'div_study'        // مطالعة صادرة من الشعبة المعنية لمدير القسم (بتوقيع مسؤول الشعبة)
  | 'div_memo'         // مذكرة داخلية بين الشعب داخل القسم (بتوقيع مسؤول الشعبة)
  | 'company_letter';  // كتاب صادر من شركة توزيع المنتجات النفطية (بتوقيع المدير العام)

export interface DistributionItem {
  target: string;
  purpose: string;
}

export interface TableRowData {
  col1?: string;
  col2?: string;
  col3?: string;
  col4?: string;
}

export interface OfficialDocumentData {
  id?: string;
  docType: OfficialDocType;
  titleBadge: string;           // "مذكرة" / "مطالعة" / "برقية" / "مذكرة داخلية" / "كتاب رسمي"
  sourceDepartment: string;      // الجهة المنشئة (قسم التنسيق والمتابعة المركزي أو شعبة معينة)
  targetParty: string;           // إلى / ... (أو السيد المدير العام المحترم / السيد مدير القسم المحترم)
  subject: string;               // م/ ...
  openingGreeting?: string;      // تحية طيبة.. / بناءً على توجيهات... / إشارة إلى...
  bodyText: string;              // متن الكتاب أو المذكرة
  actionRequired?: string;       // المطلوب: (...)
  includeTable?: boolean;        // تضمين جدول بيانات اختياري
  tableHeaders?: string[];       // ترويسة أعمدة الجدول
  tableRows?: TableRowData[];    // صفوف الجدول
  closing: string;               // للتفضل بالاطلاع... مع وافر الاحترام
  attachments?: string;          // المرفقات: مواقف عدد (8) / لا يوجد
  outgoingNumber?: string;       // رقم الصادر (رقم صادر القسم أو رقم صادر الشعبة)
  outgoingDate?: string;         // تاريخ الصادر
  signerName: string;            // اسم الموقع
  signerTitle: string;           // صفة الموقع الوظيفية
  signerRoleType: 'director' | 'division_head' | 'director_general';
  distributionList: DistributionItem[]; // نسخة منه إلى
  preparedBy: string;            // منظم / طابع الكتاب
  preparedByTitle?: string;
  isoDocCode: string;            // Doc. No. IMS/04/F2
  revisionNo: string;            // Revision No.: 01
  revisionYear: string;          // 2026
}

/**
 * جلب مسؤول الشعبة الافتراضي حسب اسم الشعبة
 */
export function getSignerForDepartment(deptName: string, docType: OfficialDocType): { name: string; title: string; roleType: 'director' | 'division_head' | 'director_general' } {
  if (docType === 'company_letter') {
    return {
      name: 'حسين طالب عبود',
      title: 'المدير العام / شركة توزيع المنتجات النفطية',
      roleType: 'director_general'
    };
  }

  if (['dept_memo', 'dept_study', 'dept_cable'].includes(docType)) {
    return {
      name: 'علي صباح حسن',
      title: 'مدير قسم التنسيق والمتابعة المركزي',
      roleType: 'director'
    };
  }

  // الشعب والمذكرات الداخلية والمطالعات المرفوعة لمدير القسم
  const norm = normalizeDepartmentName(deptName);
  const found = DIVISION_HEADS.find(d => normalizeDepartmentName(d.department) === norm || d.department.includes(norm) || norm.includes(d.department));
  if (found) {
    return {
      name: found.head,
      title: found.headTitle,
      roleType: 'division_head'
    };
  }

  return {
    name: 'مسؤول الشعبة المعني',
    title: `مسؤول ${deptName || 'الشعبة'}`,
    roleType: 'division_head'
  };
}

/**
 * قوالب رسمية جاهزة مطابقة 100% للملفات المعتمدة
 */
export const OFFICIAL_TEMPLATES: Record<OfficialDocType, OfficialDocumentData> = {
  // 1. مذكرة صادرة من القسم للهيئات والأقسام
  dept_memo: {
    docType: 'dept_memo',
    titleBadge: 'مذكرة',
    sourceDepartment: 'قسم التنسيق والمتابعة المركزي',
    targetParty: 'الى / هيأة التجهيز',
    subject: 'م/ آلية عمل الصهاريج (خارج عداد) لمحطات الوقود',
    openingGreeting: 'بناءً على توجيهات السيد المدير العام، وعطفاً على المطالعة المرفوعة من قبلنا بالعدد (...) بشأن حركة الصهاريج (خارج عداد)، نود أن نُبين استمرار حالة الهدر الكبير في الوقت والجهد والأموال.',
    bodyText: 'المشكلة الحالية ومسبباتها: يعود هذا الهدر إلى السياق المُتبع حالياً، والذي يُلزم الصهاريج المحملة بالمنتوج والقادمة من مستودعات خارج المحافظة، بتجاوز المحطة الأهلية (التي تمثل الوجهة النهائية للتفريغ) والتوجه إلى المستودع المعني داخل المحافظة لغرض (التسجيل واستبدال المستندات الورقية) فقط، ومن ثم العودة أدراجها إلى المحطة ذاتها لتفريغ المنتوج، وينتج عن هذا المسار إجبار الصهاريج على قطع مسافات إضافية ضائعة تتراوح بين (80 إلى 160 كيلومتراً)، مما يتسبب في ضياع الإنتاجية، وتحمل زيادة غير مبررة في أجور وتكاليف النقل.\n\nالتوجيهات والآلية المُعدلة لمعالجة الهدر: ولغرض معالجة هذه المشكلة جذرياً وتسهيل سير العمل، وجّه السيد المدير العام باعتماد (التوجه المباشر) وتعديل مسار الحركة؛ بحيث يكون مسار حركة الصهاريج من مستودع التحميل (خارج المحافظة) مباشرةً إلى المحطة المعنية بالتفريغ، وإلغاء شرط مرور الصهريج بالمستودع الداخلي للمحافظة، وذلك بهدف التخلص الفوري من الهدر المالي وضياع الإنتاجية.',
    closing: 'للتفضل بالاطلاع، كلٌ حسب اختصاصه، لغرض التنسيق وإبداء الرأي، والمضي باتخاذ الإجراءات اللازمة لتبسيط العمل وإلغاء هذا الروتين... مع وافر الاحترام.',
    signerName: 'علي صباح حسن',
    signerTitle: 'مدير قسم التنسيق والمتابعة المركزي',
    signerRoleType: 'director',
    attachments: 'لا يوجد',
    distributionList: [
      { target: 'مكتب السيد المدير العام المحترم', purpose: 'إشارة الى المداولة مع السيد المدير العام للتفضل بالاطلاع... مع وافر الاحترام.' },
      { target: 'مكتب السيد المعاون الأستاذ فلاح حسن الزاملي', purpose: 'للتفضل بالاطلاع... مع وافر الاحترام.' },
      { target: 'الهيأة المالية', purpose: 'لنفس الغرض أعلاه... مع وافر الاحترام.' },
      { target: 'قسم المطابقة المركزي', purpose: 'لنفس الغرض أعلاه... مع وافر الاحترام.' },
      { target: 'قسم الرقابة والتدقيق الداخلي', purpose: 'لنفس الغرض أعلاه... مع وافر الاحترام.' },
      { target: 'قسم البحوث المركزي', purpose: 'لنفس الغرض أعلاه... مع وافر الاحترام.' },
      { target: 'شعبة الإدارة والحاسبة', purpose: 'للحفظ والأرشفة... لطفاً' },
      { target: 'شعبة المتابعة اللوجستية', purpose: 'للمتابعة... لطفاً' }
    ],
    preparedBy: 'حيدر رحمن خليف',
    preparedByTitle: 'مسؤول شعبة المتابعة اللوجستية',
    isoDocCode: 'Doc. No. IMS/04/F2',
    revisionNo: '01',
    revisionYear: '2026'
  },

  // 2. مطالعة صادرة من القسم للمدير العام
  dept_study: {
    docType: 'dept_study',
    titleBadge: 'مطالعة',
    sourceDepartment: 'قسم التنسيق والمتابعة المركزي',
    targetParty: 'السيد المدير العام المحترم',
    subject: 'م/ موقف تجهيز محطات تعبئة الوقود (الأسبوع الثاني - تموز 2026)',
    openingGreeting: 'تحية طيبة.. نرفق لسيادتكم خلاصة مؤشرات الموقف الأسبوعي لتجهيز محطات تعبئة الوقود البالغ عددها الكلي (1563) محطة (298 محطة حكومية و1265 محطة أهلية)، وذلك للفترة المحددة. وفيما يلي إيجاز بأهم المؤشرات والكميات المجهزة مقارنةً بالأسبوع الذي سبقه:',
    bodyText: '• البنزين بأنواعه: بلغت الكمية المجهزة الكلية (234,524,083) لتر، بمعدل يومي بلغ (33,503,439) لتراً، مسجلةً ارتفاعاً طفيفاً بنسبة (0.1%+) مقارنة بالأسبوع السابق. وقد سجل فرع بغداد أعلى كمية تجهيز، بينما كان فرع المثنى هو الأقل.\n\n• زيت الغاز: بلغت الكمية المجهزة الكلية (205,018,835) لتر، بمعدل يومي بلغ (29,288,404) لتراً، مسجلةً انخفاضاً بنسبة (3.7%-) عن الأسبوع الماضي. تصدر فرع بغداد كأعلى الفروع تجهيزاً، في حين سجل فرع كركوك أقل تجهيز.\n\n• النفط الأبيض: بلغت الكمية المجهزة الكلية (1,968,857) لتر، بمعدل يومي بلغ (281,265) لتراً، مسجلةً زيادة ملحوظة بنسبة (55.5%+). وكان فرع ديالى هو الأعلى تجهيزاً، بينما سجل فرع النجف الأشرف كأقل الفروع تجهيزاً.\n\n• الغاز السائل: بلغت الكمية المجهزة الكلية (965,751) لتر، بمعدل يومي بلغ (137,964) لتراً، مسجلةً انخفاضاً بنسبة (7.5%-) مقارنة بالأسبوع السابق.',
    closing: 'للتفضل بالاطلاع.... مع وافر الاحترام.',
    signerName: 'علي صباح حسن',
    signerTitle: 'مدير قسم التنسيق والمتابعة المركزي',
    signerRoleType: 'director',
    attachments: 'مواقف عدد (8)',
    distributionList: [
      { target: 'مكتب السيد المعاون (الأستاذ فلاح الزاملي)', purpose: 'للتفضل بالاطلاع... مع وافر الاحترام.' },
      { target: 'شعبة الإدارة والحاسبة', purpose: 'للحفظ والأرشفة... لطفاً' },
      { target: 'شعبة المتابعة اللوجستية', purpose: 'للمتابعة... لطفاً' }
    ],
    preparedBy: 'حيدر رحمن خليف',
    preparedByTitle: 'مسؤول شعبة المتابعة اللوجستية',
    isoDocCode: 'Doc. No. IMS/04/F2',
    revisionNo: '01',
    revisionYear: '2026'
  },

  // 3. برقية صادرة من القسم
  dept_cable: {
    docType: 'dept_cable',
    titleBadge: 'برقية',
    sourceDepartment: 'قسم التنسيق والمتابعة المركزي',
    targetParty: 'الى / رئيس اللجنة المركزية الخاصة بتسوية الخلافات لحسم العقد (14/2021) / الهيأة الهندسية',
    subject: 'م/ العقد المرقم (14/2021)',
    openingGreeting: 'إشارةً إلى برقيتكم ذات العدد (12 في 4/11/2025)، الصادرة من لجنتكم الموقرة والمتعلقة بإجراءات محطة الشهيد بدر سليمان / فرع صلاح الدين.',
    bodyText: 'يرجى بيان ما تم اتخاذه من قبلكم بصدد الملاحظات المثبتة في محاضر اللجنة، وإعلامنا فيما إذا وردتكم إجابة السيد المدير العام بخصوص مذكرتكم ذات العدد (10 في 15/ 10 / 2025)، وتزويدنا بما يفيد فيما إذا تم عقد الاجتماع بعد الانتخابات، وبيان مخرجات الاجتماع المنعقد، وما إذا كان الموضوع ما يزال قيد المتابعة لديكم، ليتسنى لنا تثبيت الموقف أصوليًا.',
    closing: 'مع وافر الاحترام.',
    signerName: 'علي صباح حسن',
    signerTitle: 'مدير قسم التنسيق والمتابعة المركزي',
    signerRoleType: 'director',
    attachments: 'لا يوجد',
    distributionList: [
      { target: 'مكتب السيد المدير العام', purpose: 'إشارة الى نسختكم من البرقية أعلاه... مع وافر الاحترام.' },
      { target: 'الهيأة الهندسية', purpose: 'إشارة الى نسختكم من البرقية أعلاه... مع وافر الاحترام.' },
      { target: 'فرع صلاح الدين', purpose: 'إشارة الى نسختكم من البرقية أعلاه... مع وافر الاحترام.' },
      { target: 'قسم القياس والمعايرة المركزي', purpose: 'إشارة الى نسختكم من البرقية أعلاه... مع وافر الاحترام.' },
      { target: 'شعبة الإدارة والحاسبة', purpose: 'للحفظ والأرشفة... لطفاً' },
      { target: 'شعبة متابعة المنطقة الغربية', purpose: 'للمتابعة... لطفاً' },
      { target: 'شعبة المتابعة اللوجستية', purpose: 'للمتابعة... لطفاً' }
    ],
    preparedBy: 'حيدر رحمن خليف',
    preparedByTitle: 'مسؤول شعبة المتابعة اللوجستية',
    isoDocCode: 'Doc. No. IMS/04/F2',
    revisionNo: '01',
    revisionYear: '2026'
  },

  // 4. مطالعة صادرة من الشعبة المعنية لمدير القسم
  div_study: {
    docType: 'div_study',
    titleBadge: 'مطالعة',
    sourceDepartment: 'شعبة المتابعة اللوجستية',
    targetParty: 'السيد مدير القسم المحترم',
    subject: 'م/ بيانات الدخول إلى نظام المتابعة المركزي (المرحلة التجريبية)',
    openingGreeting: 'استناداً إلى توجيهات سيادتكم، ولغرض البدء بالتشغيل التجريبي لنظام المتابعة المركزي الإلكتروني، نرفق لكم أدناه رابط النظام مع بيانات تسجيل الدخول الخاصة بكادر المكتب:',
    bodyText: '🌐 رابط النظام: https://tansiq.online\n🔑 كلمة المرور الافتراضية لكافة الحسابات: 11112222 (يُرجى توجيه الموظفين بتغييرها فور تسجيل الدخول الأول حفاظاً على سرية البيانات).',
    includeTable: true,
    tableHeaders: ['الاسم الثلاثي', 'العنوان الوظيفي', 'اسم المستخدم'],
    tableRows: [
      { col1: 'علي صباح حسن', col2: 'رئيس مهندسين أقدم (مدير القسم)', col3: 'ali.sabah' },
      { col1: 'محمود تركي دباش', col2: 'مدير', col3: 'mahmoud' },
      { col1: 'قيس رياض حسن', col2: 'محاسب', col3: 'qais.riyadh' },
      { col1: 'نزار صبار غالي', col2: 'رئيس ملاحظين', col3: 'nazar' }
    ],
    actionRequired: 'المطلوب: (توجيه الكادر بالدخول إلى النظام وتحديث كلمات المرور، تدقيق واختبار كافة تفاصيل العمل، وإعلامنا بموجب مذكرة رسمية بأية ملاحظات فنية أو معوقات تصادفكم أثناء التجربة لاعتماد معالجتها).',
    closing: 'للتفضل بالاطلاع ... مع وافر الاحترام.',
    signerName: 'حيدر رحمن خليف',
    signerTitle: 'مسؤول شعبة المتابعة اللوجستية',
    signerRoleType: 'division_head',
    attachments: 'لا يوجد',
    distributionList: [],
    preparedBy: 'حيدر رحمن خليف',
    preparedByTitle: 'مسؤول شعبة المتابعة اللوجستية',
    isoDocCode: 'Doc. No. IMS/04/F2',
    revisionNo: '01',
    revisionYear: '2026'
  },

  // 5. مذكرة داخلية بين الشعب داخل القسم
  div_memo: {
    docType: 'div_memo',
    titleBadge: 'مذكرة داخلية',
    sourceDepartment: 'شعبة المتابعة اللوجستية',
    targetParty: 'الى / شعبة الإدارة والحاسبة',
    subject: 'م/ بيانات الدخول إلى نظام المتابعة المركزي (المرحلة التجريبية)',
    openingGreeting: 'استناداً إلى توجيهات السيد مدير قسم التنسيق والمتابعة المركزي، ولغرض البدء بالتشغيل التجريبي لنظام المتابعة المركزي الإلكتروني، نرفق لكم أدناه رابط النظام مع بيانات تسجيل الدخول الخاصة بكادر شعبتكم:',
    bodyText: '🌐 رابط النظام: https://tansiq.online\n🔑 كلمة المرور الافتراضية لكافة الحسابات: 11112222 (يُرجى توجيه الموظفين بتغييرها فور تسجيل الدخول الأول حفاظاً على سرية البيانات).',
    includeTable: true,
    tableHeaders: ['الاسم الثلاثي', 'العنوان الوظيفي / الوحدة', 'اسم المستخدم'],
    tableRows: [
      { col1: 'منار يحيى كاظم', col2: 'مشاور قانوني (مسؤول الشعبة)', col3: 'manar' },
      { col1: 'ضياء عبد علي سيد', col2: 'معاون رئيس مهندسين (وحدة الأبراق)', col3: 'deyaa' },
      { col1: 'زينب حطاب جبار', col2: 'معاون رئيس مهندسين', col3: 'zainab.hattab' },
      { col1: 'مصطفى علاء عبد الكريم', col2: 'معاون رئيس مهندسين (وحدة البصمة)', col3: 'mustafa.alaa' },
      { col1: 'خنساء غازي شنتة', col2: 'معاون مدير (وحدة الأرشفة)', col3: 'khansaa' },
      { col1: 'مروة عادل عبدالله', col2: 'رئيس حرفيين أقدم أول (وحدة الوارد)', col3: 'marwa' }
    ],
    actionRequired: 'المطلوب: (توجيه الكادر بالدخول إلى النظام وتحديث كلمات المرور، تدقيق واختبار كافة تفاصيل العمل، وإعلامنا بموجب مذكرة رسمية بأية ملاحظات فنية تصادفكم أثناء التجربة لاعتماد معالجتها).',
    closing: 'للتفضل بالاطلاع ... مع وافر الاحترام.',
    signerName: 'حيدر رحمن خليف',
    signerTitle: 'مسؤول شعبة المتابعة اللوجستية',
    signerRoleType: 'division_head',
    attachments: 'لا يوجد',
    distributionList: [],
    preparedBy: 'حيدر رحمن خليف',
    preparedByTitle: 'مسؤول شعبة المتابعة اللوجستية',
    isoDocCode: 'Doc. No. IMS/04/F2',
    revisionNo: '01',
    revisionYear: '2026'
  },

  // 6. كتاب صادر من شركة توزيع المنتجات النفطية بتوقيع المدير العام
  company_letter: {
    docType: 'company_letter',
    titleBadge: 'كتاب رسمي',
    sourceDepartment: 'شركة توزيع المنتجات النفطية - الإدارة العليا',
    targetParty: 'الى / كافة الهيئات والأقسام وفروع التوزيع',
    subject: 'م/ توجيهات وزارية وإدارية عامة',
    openingGreeting: 'تحية طيبة.. استناداً إلى الصلاحيات المخولة لنا، ولمقتضيات مصلحة العمل واستقرار خطط التوزيع والتجهيز الوطني، نود توجيهكم بما يلي:',
    bodyText: '1. الالتزام التام بالجداول الزمنية المحددة للتقارير والمواقف اليومية والأسبوعية.\n2. التنسيق المستمر مع قسم التنسيق والمتابعة المركزي وغرفة العمليات في معالجة أي اختناقات تسويقية.\n3. تفعيل الأتمتة والتحول الرقمي في أرشفة المراسلات الرسمية بين الشعب والوحدات.',
    closing: 'للتفضل بالاطلاع والعمل بموجبه... مع التقدير.',
    signerName: 'حسين طالب عبود',
    signerTitle: 'المدير العام / شركة توزيع المنتجات النفطية',
    signerRoleType: 'director_general',
    attachments: 'لا يوجد',
    distributionList: [
      { target: 'مكتب السيد وكيل الوزارة لشؤون التوزيع', purpose: 'للتفضل بالاطلاع... مع وافر الاحترام.' },
      { target: 'قسم التنسيق والمتابعة المركزي', purpose: 'للمتابعة والإشراف... لطفاً' },
      { target: 'قسم الرقابة والتدقيق الداخلي', purpose: 'للتدقيق... لطفاً' }
    ],
    preparedBy: 'مكتب المدير العام',
    preparedByTitle: 'شعبة السكرتارية والمتابعة',
    isoDocCode: 'Doc. No. IMS/04/F2',
    revisionNo: '01',
    revisionYear: '2026'
  }
};

/**
 * توليد وتنزيل ملف Word (.docx) حقيقي مطابق للنماذج الأصلية
 */
export async function exportOfficialDocx(data: OfficialDocumentData, customFileName?: string) {
  const isInternal = data.docType === 'div_memo' || data.docType === 'div_study';
  const docTypeLabel = data.titleBadge || 'مخاطبة رسمية';
  const outNumber = data.outgoingNumber || (isInternal ? 'صادر داخلي / .....' : 'صادر / .....');
  const outDate = data.outgoingDate || new Date().toISOString().split('T')[0];

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1000,
              bottom: 1000,
              left: 1200,
              right: 1200
            }
          }
        },
        headers: {
          default: new Header({
            children: [
              new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                borders: {
                  top: { style: BorderStyle.NONE },
                  bottom: { style: BorderStyle.SINGLE, size: 8, color: '1E3A8A' },
                  left: { style: BorderStyle.NONE },
                  right: { style: BorderStyle.NONE },
                  insideHorizontal: { style: BorderStyle.NONE },
                  insideVertical: { style: BorderStyle.NONE }
                },
                rows: [
                  new TableRow({
                    children: [
                      // العمود الأيمن: شعار الوزارة والدولة
                      new TableCell({
                        width: { size: 35, type: WidthType.PERCENTAGE },
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.RIGHT,
                            children: [
                              new TextRun({ text: 'جمهورية العراق | وزارة النفط', bold: true, size: 20 }),
                              new TextRun({ break: 1 }),
                              new TextRun({ text: 'Republic of Iraq | Ministry of oil', size: 15, font: 'Calibri' }),
                              new TextRun({ break: 1 }),
                              new TextRun({ text: 'شركة توزيع المنتجات النفطية', bold: true, size: 20, color: '1E3A8A' })
                            ]
                          })
                        ]
                      }),
                      // العمود الأوسط: عنوان الوثيقة
                      new TableCell({
                        width: { size: 30, type: WidthType.PERCENTAGE },
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.CENTER,
                            children: [
                              new TextRun({ 
                                text: docTypeLabel, 
                                bold: true, 
                                size: 32, 
                                color: '1E3A8A'
                              })
                            ]
                          })
                        ]
                      }),
                      // العمود الأيسر: القسم والعدد والتاريخ
                      new TableCell({
                        width: { size: 35, type: WidthType.PERCENTAGE },
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.LEFT,
                            children: [
                              new TextRun({ text: data.sourceDepartment || 'قسم التنسيق والمتابعة المركزي', bold: true, size: 18 }),
                              new TextRun({ break: 1 }),
                              new TextRun({ text: `العدد: ${outNumber}`, bold: true, size: 20 }),
                              new TextRun({ break: 1 }),
                              new TextRun({ text: `التاريخ: ${outDate}`, bold: true, size: 20 })
                            ]
                          })
                        ]
                      })
                    ]
                  })
                ]
              })
            ]
          })
        },
        footers: {
          default: new Footer({
            children: [
              new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
                  bottom: { style: BorderStyle.NONE },
                  left: { style: BorderStyle.NONE },
                  right: { style: BorderStyle.NONE },
                  insideHorizontal: { style: BorderStyle.NONE },
                  insideVertical: { style: BorderStyle.NONE }
                },
                rows: [
                  new TableRow({
                    children: [
                      new TableCell({
                        width: { size: 50, type: WidthType.PERCENTAGE },
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.RIGHT,
                            children: [
                              new TextRun({ text: `المُنظِّم: ${data.preparedBy || 'حيدر رحمن خليف'}`, size: 16 }),
                              data.preparedByTitle ? new TextRun({ text: ` (${data.preparedByTitle})`, size: 15, italics: true }) : new TextRun({ text: '' })
                            ]
                          })
                        ]
                      }),
                      new TableCell({
                        width: { size: 50, type: WidthType.PERCENTAGE },
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.LEFT,
                            children: [
                              new TextRun({ text: `${data.isoDocCode || 'Doc. No. IMS/04/F2'}   `, bold: true, size: 15 }),
                              new TextRun({ text: `Revision No.: ${data.revisionNo || '01'}   `, size: 15 }),
                              new TextRun({ text: `Revision Date: ${data.revisionYear || '2026'}`, size: 15 })
                            ]
                          })
                        ]
                      })
                    ]
                  })
                ]
              })
            ]
          })
        },
        children: [
          new Paragraph({ spacing: { before: 200 } }),
          
          // الموجه إليه
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new TextRun({ 
                text: data.targetParty.startsWith('الى') || data.targetParty.startsWith('السيد') ? data.targetParty : `الى / ${data.targetParty}`, 
                bold: true, 
                size: 26 
              })
            ]
          }),

          // الموضوع
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 180, after: 200 },
            children: [
              new TextRun({ 
                text: data.subject.startsWith('م/') ? data.subject : `م/ ${data.subject}`, 
                bold: true, 
                size: 24, 
                underline: {} 
              })
            ]
          }),

          // التحية الافتتاحية إن وجدت
          ...(data.openingGreeting ? [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              spacing: { after: 150 },
              children: [
                new TextRun({ text: data.openingGreeting, size: 22 })
              ]
            })
          ] : []),

          // متن الكتاب
          ...data.bodyText.split('\n').map(line => 
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              spacing: { after: 120, line: 360 },
              children: [
                new TextRun({ text: line, size: 22 })
              ]
            })
          ),

          // المطلوب (إن وجد)
          ...(data.actionRequired ? [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              spacing: { before: 150, after: 150 },
              children: [
                new TextRun({ text: data.actionRequired, bold: true, size: 22, color: '0F172A' })
              ]
            })
          ] : []),

          // جدول البيانات الاختياري
          ...(data.includeTable && data.tableHeaders && data.tableRows && data.tableRows.length > 0 ? [
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
                left: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
                right: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
                insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: 'CBD5E1' },
                insideVertical: { style: BorderStyle.SINGLE, size: 2, color: 'CBD5E1' }
              },
              rows: [
                // رأس الجدول
                new TableRow({
                  children: data.tableHeaders.map(th => new TableCell({
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: [new TextRun({ text: th, bold: true, size: 20 })]
                      })
                    ]
                  }))
                }),
                // صفوف البيانات
                ...data.tableRows.map(row => new TableRow({
                  children: [
                    ...(row.col1 !== undefined ? [new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: row.col1, size: 19 })] })] })] : []),
                    ...(row.col2 !== undefined ? [new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: row.col2, size: 19 })] })] })] : []),
                    ...(row.col3 !== undefined ? [new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: row.col3, size: 19 })] })] })] : []),
                    ...(row.col4 !== undefined ? [new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: row.col4, size: 19 })] })] })] : [])
                  ]
                }))
              ]
            }),
            new Paragraph({ spacing: { after: 150 } })
          ] : []),

          // الخاتمة
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 200, after: 300 },
            children: [
              new TextRun({ text: data.closing || 'للتفضل بالاطلاع ... مع وافر الاحترام.', bold: true, size: 22 })
            ]
          }),

          // التوقيع الرسمي المعتمد
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
              top: { style: BorderStyle.NONE },
              bottom: { style: BorderStyle.NONE },
              left: { style: BorderStyle.NONE },
              right: { style: BorderStyle.NONE },
              insideHorizontal: { style: BorderStyle.NONE },
              insideVertical: { style: BorderStyle.NONE }
            },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    children: [
                      ...(data.attachments && data.attachments !== 'لا يوجد' ? [
                        new Paragraph({
                          alignment: AlignmentType.RIGHT,
                          children: [
                            new TextRun({ text: `المرفقات: ${data.attachments}`, bold: true, size: 20 })
                          ]
                        })
                      ] : [new Paragraph({})])
                    ]
                  }),
                  new TableCell({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: [
                          new TextRun({ text: data.signerName, bold: true, size: 24 }),
                          new TextRun({ break: 1 }),
                          new TextRun({ text: data.signerTitle, bold: true, size: 20 }),
                          new TextRun({ break: 1 }),
                          new TextRun({ text: outDate, size: 18 })
                        ]
                      })
                    ]
                  })
                ]
              })
            ]
          }),

          // نسخة منه إلى (إن وجدت)
          ...(data.distributionList && data.distributionList.length > 0 ? [
            new Paragraph({ spacing: { before: 300 } }),
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({ text: 'نسخة منه إلى:', bold: true, size: 20, underline: {} })
              ]
            }),
            ...data.distributionList.map(item => 
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { before: 40, after: 40 },
                children: [
                  new TextRun({ text: `• ${item.target} `, bold: true, size: 18 }),
                  new TextRun({ text: `/ ${item.purpose}`, size: 18 })
                ]
              })
            )
          ] : [])
        ]
      }
    ]
  });

  const blob = await Packer.toBlob(doc);
  const cleanName = (customFileName || `${data.titleBadge}_${data.subject.slice(0, 30)}_${outDate}`)
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim();
  saveAs(blob, `${cleanName}.docx`);
}

/**
 * فتح نافذة الطباعة الرسمية فائقة الجودة بنسق A4
 */
export function printOfficialDocumentDirect(data: OfficialDocumentData) {
  const isInternal = data.docType === 'div_memo' || data.docType === 'div_study';
  const docTypeLabel = data.titleBadge || 'مخاطبة رسمية';
  const outNumber = data.outgoingNumber || (isInternal ? 'صادر داخلي / .....' : 'صادر / .....');
  const outDate = data.outgoingDate || new Date().toISOString().split('T')[0];

  const printWindow = window.open('', '', 'width=950,height=1100');
  if (!printWindow) return;

  const html = `
    <!DOCTYPE html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="utf-8">
      <title>${data.titleBadge} - ${data.subject}</title>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap');
        @page {
          size: A4 portrait;
          margin: 15mm 18mm 15mm 18mm;
        }
        * {
          box-sizing: border-box;
          font-family: 'Cairo', 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
        }
        body {
          margin: 0;
          padding: 20px;
          color: #0f172a;
          background: #ffffff;
          line-height: 1.6;
          font-size: 14pt;
        }
        .header-table {
          width: 100%;
          border-bottom: 2px solid #1e3a8a;
          padding-bottom: 12px;
          margin-bottom: 24px;
        }
        .header-col {
          vertical-align: middle;
        }
        .header-title-box {
          text-align: center;
        }
        .header-badge {
          display: inline-block;
          font-size: 20pt;
          font-weight: 900;
          color: #1e3a8a;
          border: 2px solid #1e3a8a;
          padding: 4px 28px;
          border-radius: 8px;
          background: #f8fafc;
        }
        .target-box {
          font-size: 16pt;
          font-weight: 900;
          margin-bottom: 16px;
        }
        .subject-box {
          font-size: 15pt;
          font-weight: 900;
          text-decoration: underline;
          margin-bottom: 18px;
        }
        .greeting-box {
          font-size: 14pt;
          margin-bottom: 14px;
        }
        .body-box {
          font-size: 14pt;
          text-align: justify;
          white-space: pre-wrap;
          line-height: 1.9;
          margin-bottom: 20px;
        }
        .action-box {
          font-size: 13.5pt;
          font-weight: 800;
          padding: 8px 12px;
          background: #f1f5f9;
          border-right: 4px solid #1e3a8a;
          margin-bottom: 20px;
          border-radius: 4px;
        }
        .doc-table {
          width: 100%;
          border-collapse: collapse;
          margin: 18px 0;
          font-size: 12pt;
        }
        .doc-table th, .doc-table td {
          border: 1px solid #64748b;
          padding: 8px 12px;
          text-align: center;
        }
        .doc-table th {
          background-color: #f1f5f9;
          font-weight: 800;
        }
        .closing-box {
          text-align: center;
          font-size: 14.5pt;
          font-weight: 800;
          margin: 28px 0 35px 0;
        }
        .signature-table {
          width: 100%;
          margin-top: 10px;
          margin-bottom: 25px;
        }
        .signature-box {
          text-align: center;
          font-size: 14pt;
          font-weight: 800;
        }
        .signature-name {
          font-size: 15pt;
          font-weight: 900;
          color: #0f172a;
        }
        .signature-title {
          font-size: 13pt;
          font-weight: 700;
          color: #334155;
          margin-top: 2px;
        }
        .dist-box {
          border-top: 1px solid #cbd5e1;
          padding-top: 12px;
          margin-top: 25px;
          font-size: 11pt;
        }
        .dist-title {
          font-weight: 800;
          text-decoration: underline;
          margin-bottom: 6px;
        }
        .dist-item {
          margin-bottom: 4px;
        }
        .footer-bar {
          position: fixed;
          bottom: 10px;
          left: 20px;
          right: 20px;
          display: flex;
          justify-content: space-between;
          font-size: 9pt;
          color: #64748b;
          border-top: 1px solid #e2e8f0;
          padding-top: 6px;
        }
        @media print {
          .no-print { display: none !important; }
          body { padding: 0; }
        }
      </style>
    </head>
    <body>
      <table class="header-table">
        <tr>
          <td class="header-col" style="width: 35%; text-align: right;">
            <div style="font-size: 12pt; font-weight: 900;">جمهورية العراق | وزارة النفط</div>
            <div style="font-size: 9pt; color: #475569; font-family: Calibri, sans-serif;">Republic of Iraq | Ministry of oil</div>
            <div style="font-size: 12pt; font-weight: 900; color: #1e3a8a; margin-top: 4px;">شركة توزيع المنتجات النفطية</div>
          </td>
          <td class="header-col header-title-box" style="width: 30%;">
            <div class="header-badge">${docTypeLabel}</div>
          </td>
          <td class="header-col" style="width: 35%; text-align: left;">
            <div style="font-size: 11pt; font-weight: 800;">${data.sourceDepartment}</div>
            <div style="font-size: 12pt; font-weight: 900; margin-top: 4px;">العدد: ${outNumber}</div>
            <div style="font-size: 12pt; font-weight: 900;">التاريخ: ${outDate}</div>
          </td>
        </tr>
      </table>

      <div class="target-box">${data.targetParty.startsWith('الى') || data.targetParty.startsWith('السيد') ? data.targetParty : 'الى / ' + data.targetParty}</div>
      <div class="subject-box">${data.subject.startsWith('م/') ? data.subject : 'م/ ' + data.subject}</div>

      ${data.openingGreeting ? `<div class="greeting-box">${data.openingGreeting}</div>` : ''}

      <div class="body-box">${data.bodyText}</div>

      ${data.actionRequired ? `<div class="action-box">${data.actionRequired}</div>` : ''}

      ${data.includeTable && data.tableHeaders && data.tableRows && data.tableRows.length > 0 ? `
        <table class="doc-table">
          <thead>
            <tr>${data.tableHeaders.map(h => `<th>${h}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${data.tableRows.map(row => `
              <tr>
                ${row.col1 !== undefined ? `<td>${row.col1}</td>` : ''}
                ${row.col2 !== undefined ? `<td>${row.col2}</td>` : ''}
                ${row.col3 !== undefined ? `<td>${row.col3}</td>` : ''}
                ${row.col4 !== undefined ? `<td>${row.col4}</td>` : ''}
              </tr>
            `).join('')}
          </tbody>
        </table>
      ` : ''}

      <div class="closing-box">${data.closing || 'للتفضل بالاطلاع ... مع وافر الاحترام.'}</div>

      <table class="signature-table">
        <tr>
          <td style="width: 50%; vertical-align: bottom; text-align: right;">
            ${data.attachments && data.attachments !== 'لا يوجد' ? `<div style="font-size: 11pt; font-weight: 800;">المرفقات: ${data.attachments}</div>` : ''}
          </td>
          <td style="width: 50%; text-align: center;">
            <div class="signature-box">
              <div class="signature-name">${data.signerName}</div>
              <div class="signature-title">${data.signerTitle}</div>
              <div style="font-size: 11pt; color: #475569; margin-top: 4px;">${outDate}</div>
            </div>
          </td>
        </tr>
      </table>

      ${data.distributionList && data.distributionList.length > 0 ? `
        <div class="dist-box">
          <div class="dist-title">نسخة منه إلى:</div>
          ${data.distributionList.map(item => `
            <div class="dist-item">• <strong>${item.target}</strong> / ${item.purpose}</div>
          `).join('')}
        </div>
      ` : ''}

      <div class="footer-bar">
        <div>المُنظِّم: ${data.preparedBy || 'حيدر رحمن خليف'} ${data.preparedByTitle ? `(${data.preparedByTitle})` : ''}</div>
        <div>${data.isoDocCode || 'Doc. No. IMS/04/F2'} | Revision No.: ${data.revisionNo || '01'} | Revision Date: ${data.revisionYear || '2026'}</div>
      </div>
    </body>
    </html>
  `;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.setTimeout(() => {
    printWindow.print();
  }, 350);
}
