import type * as ExcelJS from 'exceljs';
import { saveAs, loadExcelJS } from '@/lib/lazyLibs';
import { rtlExcelJsWorkbook } from '@/lib/exportRtl';
import { columnKeyFromHeader, normHeader, parseLooseDate } from '@/lib/staffSheet';

export type SmartFormFieldType = 'text' | 'date' | 'select' | 'number' | 'textarea';

export interface SmartFormField {
  key: string;
  label: string;
  group?: string;
  type: SmartFormFieldType;
  options?: string[];
  required?: boolean;
  placeholder?: string;
  defaultValue?: string;
  prefillFrom?: 'name' | 'department' | 'unit' | 'jobTitle' | 'position' | 'education' | 'grade' | 'stage' | 'phone';
  /** شرط إظهار وإلزام الحقل (مثلاً حقول الدراسة خارج العراق تظهر فقط عند اختيار «خارج العراق») */
  conditionalOn?: { field: string; equals: string };
}

export const INSIDE_IRAQ_STUDY_OPTIONS = ['صباحي', 'مسائي', 'حكومي', 'أهلي', 'انتساب', 'تعليم إلكتروني'];
export const OUTSIDE_IRAQ_STUDY_OPTIONS = ['خارج العراق', 'بعثة', 'زمالة', 'إجازة دراسية', 'نفقة خاصة', 'اون لاين'];

export function inferStudyLocation(values?: Record<string, any>, empData?: any): 'داخل العراق' | 'خارج العراق' | '' {
  const explicit = String(values?.studyLocation ?? empData?.sheet?.f_studyLocation ?? empData?.studyLocation ?? '').trim();
  if (explicit === 'داخل العراق' || explicit === 'خارج العراق') return explicit;
  const country = String(values?.studyCountry ?? empData?.sheet?.f_studyCountry ?? '').trim();
  if (country && !/^(العراق|عراق|iraq)$/i.test(country)) return 'خارج العراق';
  const st = String(values?.studyType ?? empData?.sheet?.[columnKeyFromHeader('نوع_الدراسة')] ?? empData?.studyType ?? '').trim();
  if (st.includes('خارج') || st.includes('بعثة') || st.includes('بعثه') || st.includes('زمالة') || st.includes('زماله')) {
    return 'خارج العراق';
  }
  if (st && (st.includes('صباحي') || st.includes('مسائي') || st.includes('حكومي') || st.includes('أهلي') || st.includes('اهلي') || st.includes('انتساب'))) {
    return 'داخل العراق';
  }
  return '';
}

export function isSmartFormFieldVisible(f: SmartFormField, values?: Record<string, any>): boolean {
  if (!f.conditionalOn) return true;
  const cur = String(values?.[f.conditionalOn.field] ?? '').trim();
  return cur === f.conditionalOn.equals;
}

export const OFFICIAL_HR_DATA_FORM_ID = 'official_hr_staff_data_2026_11';
export const OFFICIAL_HIGHER_DEGREES_FORM_ID = 'official_higher_degrees_2026_12';

/**
 * تحديد ما إذا كان الموظف من حملة الشهادات العليا (ماجستير فما فوق)
 */
export function isHigherDegreeMasterOrAbove(emp: any): boolean {
  if (!emp) return false;
  const sheet = emp.sheet || {};
  const sens = emp.sensitive || {};
  const hrFile = emp.hrFile || {};
  const candidates = [
    emp.education,
    emp.degree,
    emp.qualification,
    sheet[columnKeyFromHeader('التحصيل_الدراسي')],
    sheet[columnKeyFromHeader('التحصيل')],
    sheet['التحصيل_الدراسي'],
    sheet['الشهادة'],
    sens.f_inServiceDegree,
    sens.education,
    hrFile['التحصيل الدراسي'],
    hrFile['الشهادة'],
    hrFile['التحصيل'],
  ];
  const combined = candidates
    .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
    .map((v) => String(v).trim().toLowerCase())
    .join(' ');
  if (!combined) return false;
  const norm = combined
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ًٌٍَُِّْـ]/g, '');
  return (
    norm.includes('ماجستير') ||
    norm.includes('دكتوراه') ||
    norm.includes('دكتورا') ||
    norm.includes('شهاده عليا') ||
    norm.includes('شهادات عليا') ||
    /\b(msc|m\.sc|ma|m\.a|mba|phd|ph\.d|master|doctorate)\b/i.test(norm)
  );
}

/**
 * حقول استمارة طلب بيانات لقسم شؤون الموظفين (32 حقلاً مطابقاً للوثيقة الرسمية المرفقة + التسلسل ت)
 * مرجع البرقية: قسم شؤون الموظفين / العدد 13779 / 2 في 10/11/2026 (ملاك دائم حصراً)
 */
export const OFFICIAL_HR_DATA_FIELDS: SmartFormField[] = [
  // 1. البيانات الشخصية والهوية
  {
    key: 'fullName4',
    label: 'الاسم الرباعي',
    group: 'البيانات الشخصية والهوية',
    type: 'text',
    required: true,
    placeholder: 'الاسم الرباعي الكامل (اسم الموظف والأب والجد وجد الأب)',
    prefillFrom: 'name',
  },
  {
    key: 'motherFullName3',
    label: 'اسم الام الثلاثي',
    group: 'البيانات الشخصية والهوية',
    type: 'text',
    required: true,
    placeholder: 'الاسم الثلاثي للأم',
  },
  {
    key: 'gender',
    label: 'نوع الجنس',
    group: 'البيانات الشخصية والهوية',
    type: 'select',
    options: ['ذكر', 'أنثى'],
    required: true,
  },
  {
    key: 'birthDate',
    label: 'تاريخ التولد (يوم / شهر / سنة)',
    group: 'البيانات الشخصية والهوية',
    type: 'date',
    required: true,
  },
  {
    key: 'unifiedCardNumber',
    label: 'رقم البطاقة الموحدة',
    group: 'البيانات الشخصية والهوية',
    type: 'text',
    required: true,
    placeholder: 'رقم البطاقة الوطنية الموحدة (12 رقم)',
  },
  {
    key: 'maritalStatus',
    label: 'الحالة الزوجية',
    group: 'البيانات الشخصية والهوية',
    type: 'select',
    options: ['متزوج / متزوجة', 'أعزب / عزباء', 'مطلق / مطلقة', 'أرمل / أرملة'],
    required: true,
  },
  {
    key: 'childrenAllowanceCount',
    label: 'عدد الاطفال المشمولين بمخصصات الاطفال',
    group: 'البيانات الشخصية والهوية',
    type: 'number',
    required: true,
    defaultValue: '0',
    placeholder: '0 إذا لم يوجد',
  },

  // 2. الجهة والانتساب الوظيفي
  {
    key: 'ministryOrEntity',
    label: 'اسم الوزارة او الجهة',
    group: 'الجهة والانتساب الوظيفي',
    type: 'text',
    required: true,
    defaultValue: 'وزارة النفط',
  },
  {
    key: 'directorateName',
    label: 'اسم الدائرة',
    group: 'الجهة والانتساب الوظيفي',
    type: 'text',
    required: true,
    defaultValue: 'شركة توزيع المنتجات النفطية',
  },
  {
    key: 'departmentName',
    label: 'اسم القسم',
    group: 'الجهة والانتساب الوظيفي',
    type: 'text',
    required: true,
    defaultValue: 'قسم التنسيق والمتابعة المركزي',
  },
  {
    key: 'divisionName',
    label: 'اسم الشعبة',
    group: 'الجهة والانتساب الوظيفي',
    type: 'text',
    required: true,
    prefillFrom: 'department',
    placeholder: 'اسم الشعبة الحالية',
  },
  {
    key: 'hireStartDate',
    label: 'تاريخ المباشرة بالتعيين',
    group: 'الجهة والانتساب الوظيفي',
    type: 'date',
    required: true,
  },
  {
    key: 'currentGrade',
    label: 'الدرجة الوظيفية الحالية',
    group: 'الجهة والانتساب الوظيفي',
    type: 'text',
    required: true,
    prefillFrom: 'grade',
    placeholder: 'مثال: الرابعة / الخامسة / السادسة...',
  },
  {
    key: 'currentStage',
    label: 'المرحلة الوظيفية الحالية',
    group: 'الجهة والانتساب الوظيفي',
    type: 'text',
    required: true,
    prefillFrom: 'stage',
    placeholder: 'مثال: 1 / 2 / 3...',
  },
  {
    key: 'currentJobTitle',
    label: 'العنوان الوظيفي الحالي',
    group: 'الجهة والانتساب الوظيفي',
    type: 'text',
    required: true,
    prefillFrom: 'jobTitle',
  },
  {
    key: 'jobPosition',
    label: 'المنصب الوظيفي ان وجد',
    group: 'الجهة والانتساب الوظيفي',
    type: 'text',
    required: true,
    defaultValue: 'لا يوجد',
    prefillFrom: 'position',
    placeholder: 'مسؤول شعبة / مسؤول وحدة / لا يوجد',
  },
  {
    key: 'unifiedJobNumber',
    label: 'الرقم الوظيفي الموحد',
    group: 'الجهة والانتساب الوظيفي',
    type: 'text',
    required: true,
    placeholder: 'الرقم الوظيفي الموحد',
  },
  {
    key: 'isDeputedOutside',
    label: 'حالة الموظف (منسب خارج المؤسسة) الاجابة بـ (نعم او لا)',
    group: 'الجهة والانتساب الوظيفي',
    type: 'select',
    options: ['لا', 'نعم'],
    required: true,
    defaultValue: 'لا',
  },

  // 3. التحصيل الدراسي والاختصاص
  {
    key: 'appointmentDegree',
    label: 'الشهادة الدراسية التي تم التعيين بموجبها',
    group: 'التحصيل الدراسي والاختصاص',
    type: 'text',
    required: true,
    prefillFrom: 'education',
    placeholder: 'بكالوريوس / دبلوم / إعدادية...',
  },
  {
    key: 'appointmentSpecialization',
    label: 'الاختصاص الدقيق للشهادة التي تم التعيين بموجبها',
    group: 'التحصيل الدراسي والاختصاص',
    type: 'text',
    required: true,
    placeholder: 'مثال: هندسة نفط / محاسبة / علوم حاسبات / عام',
  },
  {
    key: 'studyLocation',
    label: 'موقع الدراسة (داخل العراق / خارج العراق)',
    group: 'التحصيل الدراسي والاختصاص',
    type: 'select',
    options: ['داخل العراق', 'خارج العراق'],
    required: true,
  },
  {
    key: 'studyType',
    label: 'نوع الدراسة (صباحي / مسائي / بعثة / زمالة...)',
    group: 'التحصيل الدراسي والاختصاص',
    type: 'select',
    options: ['صباحي', 'مسائي', 'حكومي', 'أهلي', 'انتساب', 'تعليم إلكتروني', 'خارج العراق', 'بعثة', 'زمالة', 'إجازة دراسية', 'نفقة خاصة', 'اون لاين'],
    required: true,
  },
  {
    key: 'studyCountry',
    label: 'دولة الدراسة (خارج العراق)',
    group: 'التحصيل الدراسي والاختصاص',
    type: 'text',
    required: true,
    placeholder: 'مثال: إيران، لبنان، مصر، الأردن، بريطانيا، ماليزيا...',
    conditionalOn: { field: 'studyLocation', equals: 'خارج العراق' },
  },
  {
    key: 'degreeEquivalencyOrder',
    label: 'رقم وتاريخ أمر معادلة / تقييم الشهادة (خارج العراق)',
    group: 'التحصيل الدراسي والاختصاص',
    type: 'text',
    required: false,
    placeholder: 'رقم وتاريخ كتاب المعادلة من وزارة التعليم العالي (إن وُجد)',
    conditionalOn: { field: 'studyLocation', equals: 'خارج العراق' },
  },
  {
    key: 'inServiceDegree',
    label: 'الشهادة الدراسية الحاصل عليها اثناء الوظيفة (ان وجدت)',
    group: 'التحصيل الدراسي والاختصاص',
    type: 'text',
    required: true,
    defaultValue: 'لا يوجد',
    placeholder: 'اسم الشهادة أو لا يوجد',
  },
  {
    key: 'inServiceSpecialization',
    label: 'الاختصاص الدقيق للشهادة اثناء الوظيفة',
    group: 'التحصيل الدراسي والاختصاص',
    type: 'text',
    required: true,
    defaultValue: 'لا يوجد',
    placeholder: 'الاختصاص الدقيق أو لا يوجد',
  },

  // 4. عنوان السكن والموقع الجغرافي للعمل
  {
    key: 'residenceGov',
    label: 'عنوان السكن : المحافظة',
    group: 'عنوان السكن والموقع الجغرافي للعمل',
    type: 'text',
    required: true,
    placeholder: 'مثال: بغداد',
  },
  {
    key: 'residenceDistrict',
    label: 'عنوان السكن : القضاء',
    group: 'عنوان السكن والموقع الجغرافي للعمل',
    type: 'text',
    required: true,
    placeholder: 'اسم القضاء',
  },
  {
    key: 'residenceSubdistrict',
    label: 'عنوان السكن : الناحية',
    group: 'عنوان السكن والموقع الجغرافي للعمل',
    type: 'text',
    required: true,
    placeholder: 'اسم الناحية أو المركز',
  },
  {
    key: 'workGov',
    label: 'الموقع الجغرافي للعمل : المحافظة',
    group: 'عنوان السكن والموقع الجغرافي للعمل',
    type: 'text',
    required: true,
    defaultValue: 'بغداد',
  },
  {
    key: 'workDistrict',
    label: 'الموقع الجغرافي للعمل : القضاء',
    group: 'عنوان السكن والموقع الجغرافي للعمل',
    type: 'text',
    required: true,
    defaultValue: 'الكرخ',
    placeholder: 'اسم قضاء موقع العمل',
  },
  {
    key: 'workSubdistrict',
    label: 'الموقع الجغرافي للعمل : الناحية',
    group: 'عنوان السكن والموقع الجغرافي للعمل',
    type: 'text',
    required: true,
    defaultValue: 'الدورة',
    placeholder: 'اسم الناحية أو المنطقة لموقع العمل',
  },

  // 5. الشمول بالقوانين والأقليات
  {
    key: 'martyrsLaw',
    label: 'مشمول بقانون مؤسسة الشهداء الاجابة بـ (نعم او لا)',
    group: 'الشمول بالقوانين الخاصة والأقليات',
    type: 'select',
    options: ['لا', 'نعم'],
    required: true,
    defaultValue: 'لا',
  },
  {
    key: 'politicalPrisonersLaw',
    label: 'مشمول بقانون السجناء السياسيين الاجابة بـ (نعم او لا)',
    group: 'الشمول بالقوانين الخاصة والأقليات',
    type: 'select',
    options: ['لا', 'نعم'],
    required: true,
    defaultValue: 'لا',
  },
  {
    key: 'politicalDismissalLaw',
    label: 'مشمول بقانون الفصل السياسي الاجابة بـ (نعم او لا)',
    group: 'الشمول بالقوانين الخاصة والأقليات',
    type: 'select',
    options: ['لا', 'نعم'],
    required: true,
    defaultValue: 'لا',
  },
  {
    key: 'minoritiesInfo',
    label: 'من ذوي الاقليات (يتم ذكر الاقلية) ان وجدت',
    group: 'الشمول بالقوانين الخاصة والأقليات',
    type: 'text',
    required: true,
    defaultValue: 'لا يوجد',
    placeholder: 'لا يوجد أو ذكر الأقلية',
  },
];

export const OFFICIAL_HR_DATA_FORM_RECORD = {
  id: OFFICIAL_HR_DATA_FORM_ID,
  isBuiltinOfficialForm: true,
  type: 'forms',
  title: 'استمارة طلب بيانات منتسبي قسم شؤون الموظفين (ملاك دائم حصراً)',
  orderNumber: 'برقية 13779 / 2 في 2026/11/10 — عاجل',
  details:
    'استمارة طلب البيانات الرسمية الصادرة من هيأة إدارة وتنمية الموارد البشرية / قسم شؤون الموظفين (ملاك دائم حصراً). يرجى ملء جميع الحقول الـ (32) بدقة وعدم ترك أي حقل فارغ ليتم تجميعها مركزياً في شعبة الإدارة وإرسالها بصيغة Excel / PDF.',
  addedBy: 'هيأة الموارد البشرية / قسم شؤون الموظفين (عاجل - شعبة الإدارة)',
  targetScope: 'permanent',
  permanentOnly: true,
  customFields: OFFICIAL_HR_DATA_FIELDS,
  optionalAttachments: true,
};

export const OFFICIAL_HIGHER_DEGREES_FIELDS: SmartFormField[] = [
  // 1. البيانات الشخصية والوظيفية
  {
    key: 'fullName4',
    label: 'الاسم الرباعي واللقب',
    group: 'البيانات الشخصية والوظيفية',
    type: 'text',
    required: true,
    placeholder: 'الاسم الرباعي واللقب الكامل',
    prefillFrom: 'name',
  },
  {
    key: 'jobTitle',
    label: 'العنوان الوظيفي',
    group: 'البيانات الشخصية والوظيفية',
    type: 'text',
    required: true,
    prefillFrom: 'jobTitle',
  },
  {
    key: 'gender',
    label: 'الجنس',
    group: 'البيانات الشخصية والوظيفية',
    type: 'select',
    options: ['ذكر', 'أنثى'],
    required: true,
  },
  {
    key: 'age',
    label: 'العمر',
    group: 'البيانات الشخصية والوظيفية',
    type: 'number',
    required: true,
    placeholder: 'العمر بالسنوات',
  },
  {
    key: 'residenceAddress',
    label: 'عنوان السكن',
    group: 'البيانات الشخصية والوظيفية',
    type: 'text',
    required: true,
    placeholder: 'المحافظة / المنطقة / المحلة والزقاق والدار',
  },
  {
    key: 'phone',
    label: 'رقم الهاتف',
    group: 'البيانات الشخصية والوظيفية',
    type: 'text',
    required: true,
    prefillFrom: 'phone',
    placeholder: '07XXXXXXXXX',
  },

  // 2. موقع العمل والمنصب
  {
    key: 'companyName',
    label: 'الشركة',
    group: 'موقع العمل والمنصب',
    type: 'text',
    required: true,
    defaultValue: 'شركة توزيع المنتجات النفطية',
  },
  {
    key: 'workEntity',
    label: 'موقع العمل (الهيأة)',
    group: 'موقع العمل والمنصب',
    type: 'text',
    required: true,
    defaultValue: 'مقر الشركة',
  },
  {
    key: 'workDepartment',
    label: 'موقع العمل (القسم)',
    group: 'موقع العمل والمنصب',
    type: 'text',
    required: true,
    defaultValue: 'قسم التنسيق والمتابعة المركزي',
  },
  {
    key: 'workDivision',
    label: 'موقع العمل (الشعبة)',
    group: 'موقع العمل والمنصب',
    type: 'text',
    required: true,
    prefillFrom: 'department',
  },
  {
    key: 'currentPosition',
    label: 'المنصب الحالي',
    group: 'موقع العمل والمنصب',
    type: 'text',
    required: true,
    prefillFrom: 'position',
    defaultValue: 'موظف',
  },

  // 3. بيانات الشهادة العليا والدراسة
  {
    key: 'studyLocation',
    label: 'موقع الدراسة (داخل العراق / خارج العراق)',
    group: 'بيانات الشهادة العليا والدراسة',
    type: 'select',
    options: ['داخل العراق', 'خارج العراق'],
    required: true,
  },
  {
    key: 'studyType',
    label: 'نوع الدراسة',
    group: 'بيانات الشهادة العليا والدراسة',
    type: 'select',
    options: ['صباحي', 'مسائي', 'حكومي', 'أهلي', 'اون لاين', 'خارج العراق', 'إجازة دراسية', 'بعثة', 'زمالة', 'نفقة خاصة', 'أثناء الخدمة'],
    required: true,
  },
  {
    key: 'degreeLevel',
    label: 'مستوى الدراسة',
    group: 'بيانات الشهادة العليا والدراسة',
    type: 'select',
    options: ['ماجستير', 'دكتوراه'],
    required: true,
    prefillFrom: 'education',
  },
  {
    key: 'generalSpecialization',
    label: 'التخصص العام',
    group: 'بيانات الشهادة العليا والدراسة',
    type: 'text',
    required: true,
  },
  {
    key: 'exactSpecialization',
    label: 'التخصص الدقيق',
    group: 'بيانات الشهادة العليا والدراسة',
    type: 'text',
    required: true,
  },
  {
    key: 'grantingAuthority',
    label: 'الجهة المانحة',
    group: 'بيانات الشهادة العليا والدراسة',
    type: 'text',
    required: true,
    placeholder: 'الكلية / الجهة المانحة للشهادة',
  },
  {
    key: 'studyChannel',
    label: 'قناة الدراسة',
    group: 'بيانات الشهادة العليا والدراسة',
    type: 'select',
    options: ['قناة القبول العام', 'النفقة الخاصة', 'الإجازة الدراسية', 'ذوي الشهداء', 'السجناء السياسيين', 'أخرى'],
    required: true,
  },
  {
    key: 'studyCountry',
    label: 'بلد الدراسة',
    group: 'بيانات الشهادة العليا والدراسة',
    type: 'text',
    required: true,
    defaultValue: 'العراق',
  },
  {
    key: 'degreeEquivalencyOrder',
    label: 'رقم وتاريخ أمر معادلة الشهادة (للدراسة خارج العراق)',
    group: 'بيانات الشهادة العليا والدراسة',
    type: 'text',
    required: false,
    placeholder: 'رقم وتاريخ كتاب معادلة الشهادة من وزارة التعليم العالي',
    conditionalOn: { field: 'studyLocation', equals: 'خارج العراق' },
  },
  {
    key: 'universityName',
    label: 'اسم الجامعة',
    group: 'بيانات الشهادة العليا والدراسة',
    type: 'text',
    required: true,
  },
  {
    key: 'graduationYear',
    label: 'سنة التخرج',
    group: 'بيانات الشهادة العليا والدراسة',
    type: 'text',
    required: true,
    placeholder: 'مثال: 2022',
  },
  {
    key: 'thesisTitle',
    label: 'عنوان بحث التخرج',
    group: 'بيانات الشهادة العليا والدراسة',
    type: 'textarea',
    required: true,
    placeholder: 'عنوان رسالة الماجستير أو أطروحة الدكتوراه',
  },

  // 4. الأنشطة البحثية والتميز والإجازات
  {
    key: 'practicalResearchActivities',
    label: 'الأنشطة العملية والبحثية',
    group: 'الأنشطة البحثية والتميز والإجازات',
    type: 'textarea',
    required: true,
    defaultValue: 'لا يوجد',
    placeholder: 'البحوث المنشورة، المؤتمرات، اللجان العلمية، أو (لا يوجد)',
  },
  {
    key: 'leavesAndSickStatus',
    label: 'الإجازات الاعتيادية والمرضية',
    group: 'الأنشطة البحثية والتميز والإجازات',
    type: 'text',
    required: true,
    defaultValue: 'لا يوجد',
    placeholder: 'ملخص الإجازات الاعتيادية والمرضية أو (لا يوجد)',
  },
  {
    key: 'jobExcellence',
    label: 'التميز الوظيفي',
    group: 'الأنشطة البحثية والتميز والإجازات',
    type: 'text',
    required: true,
    defaultValue: 'لا يوجد',
    placeholder: 'كتب الشكر والتقدير / الإنجازات الوظيفية المتميزة',
  },
  {
    key: 'notes',
    label: 'الملاحظات',
    group: 'الأنشطة البحثية والتميز والإجازات',
    type: 'textarea',
    required: false,
    placeholder: 'أي ملاحظات إضافية (اختياري)',
  },
];

export const OFFICIAL_HIGHER_DEGREES_FORM_RECORD = {
  id: OFFICIAL_HIGHER_DEGREES_FORM_ID,
  isBuiltinOfficialForm: true,
  type: 'forms',
  title: 'استمارة بيانات حملة الشهادات العليا (ماجستير فما فوق)',
  orderNumber: 'برقية 1 / 15187 في 2026/12/13 (كتاب وزارة النفط 4632 في 2026/12/2) — عاجل',
  details:
    'استمارة بيانات حملة الشهادات العليا (الخريجين — ماجستير فما فوق) الصادرة من هيأة إدارة وتنمية الموارد البشرية إشارةً إلى كتاب وزارة النفط / دائرة التدريب والتطوير — موجّهة لكافة موظفي القسم (الملاك الدائم والعقود). يرجى من حملة الشهادات العليا ملء الحقول بدقة ليتم تجميعها مركزياً في شعبة الإدارة وتصديرها بصيغة Excel.',
  addedBy: 'هيأة إدارة وتنمية الموارد البشرية (عاجل - شعبة الإدارة)',
  targetScope: 'all',
  higherDegreesOnly: false,
  customFields: OFFICIAL_HIGHER_DEGREES_FIELDS,
  optionalAttachments: true,
};

export const BUILTIN_OFFICIAL_FORMS = [OFFICIAL_HR_DATA_FORM_RECORD, OFFICIAL_HIGHER_DEGREES_FORM_RECORD];

export const FORM_SCHEMA_PRESETS: Array<{ id: string; label: string; orderNumber: string; details: string; fields: SmartFormField[] }> = [
  {
    id: 'hr_32',
    label: 'استمارة طلب بيانات شؤون الموظفين الكاملة (32 حقل)',
    orderNumber: 'برقية 13779 / 2 في 2026/11/10',
    details: 'تزويد قسم شؤون الموظفين ببيانات الملاك الدائم حصراً دون ترك أي حقل فارغ.',
    fields: OFFICIAL_HR_DATA_FIELDS,
  },
  {
    id: 'higher_degrees_25',
    label: 'استمارة بيانات حملة الشهادات العليا (ماجستير فما فوق)',
    orderNumber: 'برقية 1 / 15187 في 2026/12/13',
    details: 'تزويد هيأة إدارة وتنمية الموارد البشرية ببيانات حملة الشهادات العليا (ماجستير فما فوق).',
    fields: OFFICIAL_HIGHER_DEGREES_FIELDS,
  },
  {
    id: 'id_update',
    label: 'استمارة تحديث البطاقة الموحدة وبطاقة السكن',
    orderNumber: 'تعميم شعبة الإدارة',
    details: 'تحديث بيانات البطاقة الوطنية الموحدة وبطاقة السكن ورقم الهاتف وفصيلة الدم.',
    fields: [
      { key: 'fullName', label: 'الاسم الرباعي واللقب', type: 'text', required: true, prefillFrom: 'name' },
      { key: 'unifiedCardNumber', label: 'رقم البطاقة الموحدة', type: 'text', required: true },
      { key: 'civilIdIssuePlace', label: 'جهة وتاريخ الإصدار', type: 'text', required: true },
      { key: 'residenceCardNumber', label: 'رقم بطاقة السكن ومكتب المعلومات', type: 'text', required: true },
      { key: 'residenceAddress', label: 'عنوان السكن الحالي', type: 'text', required: true },
      { key: 'phone', label: 'رقم الهاتف', type: 'text', required: true, prefillFrom: 'phone' },
      { key: 'bloodType', label: 'فصيلة الدم', type: 'select', options: ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'], required: false },
    ],
  },
];

/**
 * تنسيق التاريخ بصيغة يوم/شهر/سنة إذا كان بصيغة YYYY-MM-DD
 */
export function formatIraqDateDisplay(val: any): string {
  const s = String(val ?? '').trim();
  if (!s) return '';
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return s;
}

/**
 * تعبئة تلقائية ذكية لحقول الاستمارة من ملف الموظف وجدول الملاك دون الكتابة فوق ما عبأه الموظف مسبقاً
 */
const WORK_LOCATION_FIX: Record<string, { old: string[]; value: string }> = {
  workDistrict: { old: ['الرصافة'], value: 'الكرخ' },
  workSubdistrict: { old: ['الكرادة / المنصور', 'الكرادة', 'المنصور'], value: 'الدورة' },
};

const formatIsoDate = (d: Date | null): string => {
  if (!d) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/** قراءة قيمة حقل من جدول الملاك (sheet ثم sensitive ثم hrFile) بحسب اسم العمود */
function readFromStaffSheetSources(empData: any, headers: string[], extraKeys: string[] = []): string {
  if (!empData) return '';
  const sheet = empData.sheet || {};
  const sens = empData.sensitive || {};
  const hrFile = empData.hrFile || {};

  for (const k of extraKeys) {
    const v = sens[k] ?? sheet[k] ?? empData[k];
    if (v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '#NULL!') {
      return String(v).trim();
    }
  }
  for (const h of headers) {
    const ck = columnKeyFromHeader(h);
    const v = sens[ck] ?? sheet[ck];
    if (v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '#NULL!') {
      return String(v).trim();
    }
    const nh = normHeader(h);
    const hit = Object.entries(hrFile).find(([k]) => normHeader(k) === nh);
    if (hit && hit[1] !== undefined && hit[1] !== null && String(hit[1]).trim() !== '' && String(hit[1]).trim() !== '#NULL!') {
      return String(hit[1]).trim();
    }
  }
  return '';
}

function normalizeMaritalOption(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (s.includes('متزوج')) return 'متزوج / متزوجة';
  if (s.includes('اعزب') || s.includes('أعزب') || s.includes('عزباء') || s.includes('باكر')) return 'أعزب / عزباء';
  if (s.includes('مطلق')) return 'مطلق / مطلقة';
  if (s.includes('ارمل') || s.includes('أرمل')) return 'أرمل / أرملة';
  return s;
}

function normalizeGenderOption(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (s.includes('ذكر')) return 'ذكر';
  if (s.includes('انثى') || s.includes('أنثى') || s.includes('انثي')) return 'أنثى';
  return s;
}

/** استخراج قيمة حقل استمارة من جدول الملاك (SPSS/Excel + البيانات الحساسة) */
function extractFieldFromStaffSheet(f: SmartFormField, empData: any): string {
  if (!empData) return '';
  switch (f.key) {
    case 'fullName4':
    case 'fullName':
      return readFromStaffSheetSources(empData, ['الاسم_الرباعي_واللقب'], ['name', 'fullName']);
    case 'motherFullName3':
      return readFromStaffSheetSources(empData, ['اسم_الام_الثلاثي']);
    case 'gender':
      return normalizeGenderOption(readFromStaffSheetSources(empData, ['الجنس']));
    case 'birthDate': {
      const y = readFromStaffSheetSources(empData, ['المواليد_سنة']).replace(/[^\d]/g, '');
      const m = readFromStaffSheetSources(empData, ['المواليد_شهر']).replace(/[^\d]/g, '');
      const d = readFromStaffSheetSources(empData, ['المواليد_يوم']).replace(/[^\d]/g, '');
      if (y && y.length === 4) {
        const mm = (m || '1').padStart(2, '0');
        const dd = (d || '1').padStart(2, '0');
        return `${y}-${mm}-${dd}`;
      }
      const rawDob = readFromStaffSheetSources(empData, ['تاريخ_التولد', 'المواليد'], ['birthDate']);
      return formatIsoDate(parseLooseDate(rawDob)) || rawDob;
    }
    case 'unifiedCardNumber':
      return readFromStaffSheetSources(empData, ['رقم_البطاقة_الموحدة'], ['nationalId']);
    case 'maritalStatus':
      return normalizeMaritalOption(readFromStaffSheetSources(empData, ['حالة_الاجتماعية', 'الحالة_الاجتماعية']));
    case 'childrenAllowanceCount':
      return readFromStaffSheetSources(empData, [], ['f_children']);
    case 'directorateName':
      return readFromStaffSheetSources(empData, ['الشركة']);
    case 'departmentName':
      return readFromStaffSheetSources(empData, ['القسم']);
    case 'divisionName':
      return readFromStaffSheetSources(empData, ['الشعبة'], ['department']);
    case 'hireStartDate': {
      const rawHire = readFromStaffSheetSources(empData, ['تاريخ_تعيين_الموظف', 'تاريخ_التعيين'], ['hireDate', 'appointmentDate']);
      return formatIsoDate(parseLooseDate(rawHire)) || rawHire;
    }
    case 'currentGrade':
      return readFromStaffSheetSources(empData, ['الدرجة_الوظيفية'], ['grade', 'jobGrade']);
    case 'currentStage':
      return readFromStaffSheetSources(empData, ['المرحلة_الوظيفية', 'المرحلة'], ['f_stage', 'stage', 'jobStage']);
    case 'currentJobTitle':
      return readFromStaffSheetSources(empData, ['العنوان_الوظيفي'], ['jobTitle']);
    case 'jobPosition':
      return readFromStaffSheetSources(empData, ['المنصب', 'اسم_المسؤولية'], ['position']);
    case 'unifiedJobNumber':
      return readFromStaffSheetSources(empData, ['الرقم_الوظيفي_الموحد', 'رقم_الموظف']);
    case 'isDeputedOutside': {
      const explicit = readFromStaffSheetSources(empData, ['منسب_خارج_المؤسسة'], ['f_isDeputedOutside']);
      if (explicit) return explicit;
      const st = String(empData.employmentStatus || '').trim();
      if (st.includes('منسب خارج')) return 'نعم';
      return '';
    }
    case 'appointmentDegree':
      return readFromStaffSheetSources(empData, ['التحصيل_الدراسي'], ['education']);
    case 'appointmentSpecialization':
      return readFromStaffSheetSources(empData, ['الاختصاص_الدقيق', 'الاختصاص_العام']);
    case 'studyLocation': {
      const explicit = readFromStaffSheetSources(empData, ['موقع_الدراسة'], ['f_studyLocation', 'studyLocation']);
      if (explicit === 'داخل العراق' || explicit === 'خارج العراق') return explicit;
      return inferStudyLocation(undefined, empData);
    }
    case 'studyType':
      return readFromStaffSheetSources(empData, ['نوع_الدراسة'], ['studyType']);
    case 'studyCountry':
      return readFromStaffSheetSources(empData, ['بلد_الدراسة', 'دولة_الدراسة'], ['f_studyCountry', 'studyCountry']);
    case 'degreeEquivalencyOrder':
      return readFromStaffSheetSources(empData, ['امر_معادلة_الشهادة', 'أمر_معادلة_الشهادة'], ['f_equivalencyOrder', 'degreeEquivalencyOrder']);
    case 'inServiceDegree':
      return readFromStaffSheetSources(empData, [], ['f_inServiceDegree']);
    case 'inServiceSpecialization':
      return readFromStaffSheetSources(empData, [], ['f_inServiceSpec']);
    case 'residenceGov':
      return readFromStaffSheetSources(empData, ['المحافظات'], ['f_resGov']);
    case 'residenceDistrict':
      return readFromStaffSheetSources(empData, [], ['f_resDistrict']);
    case 'residenceSubdistrict':
      return readFromStaffSheetSources(empData, [], ['f_resSub']);
    case 'residenceAddress':
      return readFromStaffSheetSources(empData, ['عنوان_السكن', 'محلة_زقاق_دار']);
    case 'civilIdIssuePlace':
      return readFromStaffSheetSources(empData, ['جهة_الاصدار']);
    case 'phone':
      return readFromStaffSheetSources(empData, ['رقم_الهاتف', 'الهاتف'], ['f_phone', 'phone', 'phoneNumber']);
    case 'bloodType':
      return readFromStaffSheetSources(empData, ['فصيلة_الدم'], ['f_blood']);
    case 'martyrsLaw':
      return readFromStaffSheetSources(empData, [], ['f_martyrsLaw']);
    case 'politicalPrisonersLaw':
      return readFromStaffSheetSources(empData, [], ['f_politicalPrisonersLaw']);
    case 'politicalDismissalLaw':
      return readFromStaffSheetSources(empData, [], ['f_politicalDismissalLaw']);
    case 'minoritiesInfo':
      return readFromStaffSheetSources(empData, [], ['f_minoritiesInfo']);
    case 'jobTitle':
      return readFromStaffSheetSources(empData, ['العنوان_الوظيفي'], ['jobTitle']);
    case 'age': {
      const yRaw = readFromStaffSheetSources(empData, ['المواليد_سنة']);
      const yNum = Number(String(yRaw || '').replace(/[^0-9]/g, ''));
      if (yNum >= 1940 && yNum <= 2015) {
        return String(new Date().getFullYear() - yNum);
      }
      return '';
    }
    case 'workDivision':
      return readFromStaffSheetSources(empData, ['الشعبة'], ['department']);
    case 'currentPosition':
      return readFromStaffSheetSources(empData, ['المنصب', 'اسم_المسؤولية'], ['position']);
    case 'degreeLevel': {
      const rawDeg = readFromStaffSheetSources(empData, ['التحصيل_الدراسي'], ['f_inServiceDegree', 'education']);
      if (rawDeg.includes('دكتوراه') || rawDeg.includes('دكتورا')) return 'دكتوراه';
      if (rawDeg.includes('ماجستير')) return 'ماجستير';
      return '';
    }
    case 'generalSpecialization':
      return readFromStaffSheetSources(empData, ['الاختصاص_العام']);
    case 'exactSpecialization':
      return readFromStaffSheetSources(empData, ['الاختصاص_الدقيق']);
    case 'grantingAuthority':
      return readFromStaffSheetSources(empData, ['الجهة_المانحة_للشهادة', 'اسم_الجامعة_المعهد']);
    case 'universityName':
      return readFromStaffSheetSources(empData, ['اسم_الجامعة_المعهد', 'الجهة_المانحة_للشهادة']);
    case 'graduationYear':
      return readFromStaffSheetSources(empData, ['سنة_التخرج']);
    default: {
      // مطابقة تلقائية لأي استمارة مخصصة تطلبها الإدارة اعتماداً على عنوان الحقل مقابل أعمدة جدول الملاك
      const byLabel = readFromStaffSheetSources(empData, [f.label]);
      if (byLabel) {
        if (f.type === 'date') return formatIsoDate(parseLooseDate(byLabel)) || byLabel;
        return byLabel;
      }
      return '';
    }
  }
}

const normNm = (v: any) => String(v ?? '')
  .replace(/[إأآٱ]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/[ىي]/g, 'ي')
  .replace(/[ًٌٍَُِّْـ]/g, '')
  .replace(/[^\u0600-\u06FFa-zA-Z0-9\s]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

/** تطبيع الأسماء العربية المركبة (مثل عبد الله / عبدالله، ابو ال / ابوال، نور الدين / نورالدين) لمنع التكرار */
export function normalizeArabicPersonName(v: any): string {
  return normNm(v)
    .replace(/\bعبد\s+(ال[\u0600-\u06FF]+|الله|الرحمن|الرحيم|الكريم|العزيز|المجيد|الرزاق|الستار|الجبار|الغفور|الحسين|الامير|الزهره|الزهرة|الرضا|المهدي|الهادي|المنعم|الوهاب|المطلب|الصمد|السلام|الغني|القادر|الفتاح|اللطيف|المحسن|الواحد|الودود|العظيم|الحميد|الحي|النبي|الساده|السادة|الائمه|الائمة|المنان|الخالق|الباري|الناصر|المعين|الشهيد|الشفيع|الكاظم|العلي|الاله|الإله)/g, 'عبد$1')
    .replace(/\bعبد\s+/g, 'عبد')
    .replace(/\bابو\s+/g, 'ابو')
    .replace(/\bام\s+/g, 'ام')
    .replace(/\b(نور|صلاح|سيف|علاء|بهاء|ضياء|عماد|حسام|جمال|كمال|محيي|محي|تقي|زين|فخر|نجم|شمس|سعد|ناصر|خير)\s+الدين\b/g, '$1الدين')
    .replace(/\s+/g, ' ')
    .trim();
}

/** مطابقة ذكية بين اسمين (ثلاثي أو رباعي أو خماسي أو بمسافات مختلفة مثل عبد الله / عبدالله) */
export function areSameEmployeeNames(a: any, b: any): boolean {
  const na = normalizeArabicPersonName(a);
  const nb = normalizeArabicPersonName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.replace(/\s+/g, '') === nb.replace(/\s+/g, '')) return true;

  const wa = na.split(' ').filter(Boolean);
  const wb = nb.split(' ').filter(Boolean);
  const shorter = wa.length <= wb.length ? wa : wb;
  const longer = wa.length <= wb.length ? wb : wa;

  // تطابق أول 3 مقاطع (مثل: بشرى طاهر عبدالله === بشرى طاهر عبد الله علي السليفاني)
  if (shorter.length >= 3) {
    let allPrefixMatch = true;
    for (let i = 0; i < shorter.length; i++) {
      if (shorter[i] !== longer[i]) {
        allPrefixMatch = false;
        break;
      }
    }
    if (allPrefixMatch) return true;
  }

  // تطابق أول مقطعين مع تطابق جزئي للمقطع الثالث (مثل: رشا فاضل حريز مقابل رشافاضل حريز)
  if (wa.length >= 2 && wb.length >= 2) {
    const ca = wa.join('');
    const cb = wb.join('');
    const minC = ca.length <= cb.length ? ca : cb;
    const maxC = ca.length <= cb.length ? cb : ca;
    if (minC.length >= 10 && maxC.startsWith(minC)) return true;
  }

  return false;
}

/** هل الحقل حقل اسم الموظف */
export function isPersonNameField(f: { key?: string; label?: string; prefillFrom?: string }): boolean {
  const k = String(f?.key || '');
  if (['fullName4', 'fullName', 'name', 'employeeName', 'fullName3'].includes(k) || f?.prefillFrom === 'name') return true;
  const l = normNm(f?.label);
  return /^(الاسم|اسم الموظف|اسم المنتسب)( الرباعي| الثلاثي| الكامل| واللقب| الرباعي واللقب)*$/.test(l);
}
/**
 * الاسم الأصح: اسم جدول الملاك (الرباعي واللقب الكامل) يغلب دائماً الاسم الثلاثي أو المختصر المحفوظ في الاستمارة
 */
export function preferRosterName(saved: any, roster: any): string {
  const s = String(saved ?? '').replace(/\s+/g, ' ').trim();
  const r = String(roster ?? '').replace(/\s+/g, ' ').trim();
  if (!r) return s;
  if (!s) return r;
  if (areSameEmployeeNames(s, r)) {
    // اسم جدول الملاك هو المرجع الرسمي الكامل (يمنع ظهور الاسم الثلاثي)
    const ws = normalizeArabicPersonName(s).split(' ').filter(Boolean);
    const wr = normalizeArabicPersonName(r).split(' ').filter(Boolean);
    return wr.length >= ws.length ? r : s;
  }
  return r;
}

export function prefillDynamicFormValues(
  fields: SmartFormField[],
  empData: any,
  existingValues?: Record<string, any>
): Record<string, string> {
  const result: Record<string, string> = {};
  const existing = existingValues || {};

  fields.forEach((f) => {
    let savedVal = existing[f.key];
    // موقع العمل الصحيح: الكرخ / الدورة — القيم الافتراضية القديمة (الرصافة، الكرادة / المنصور)
    // المحفوظة في نموذج الاستمارة أو في إجابات سابقة تُستبدل تلقائياً
    const fixed = WORK_LOCATION_FIX[f.key];
    if (fixed) {
      if (savedVal !== undefined && savedVal !== null && fixed.old.includes(String(savedVal).trim())) savedVal = fixed.value;
      if (f.defaultValue !== undefined && fixed.old.includes(String(f.defaultValue).trim())) f = { ...f, defaultValue: fixed.value };
    }
    if (isPersonNameField(f) && empData) {
      // اسم الموظف من جدول الملاك (الرباعي واللقب) يصحّح الاسم الثلاثي المحفوظ سابقاً
      const rosterName = String(empData?.hrForm?.fullName4 || empData?.name || '').trim();
      const best = preferRosterName(savedVal, rosterName);
      if (best) { result[f.key] = best; return; }
    }
    const isBlankOrPlaceholder = (v: any) => {
      if (v === undefined || v === null) return true;
      const s = String(v).trim();
      return s === '' || s === '-' || s === '—' || s === '#NULL!' || s === 'غير محدد' || s === 'غير مسجل';
    };
    if (!isBlankOrPlaceholder(savedVal)) {
      result[f.key] = String(savedVal).trim();
      return;
    }

    let prefilled = '';
    // 1. بيانات جدول الملاك في وحدة الجودة (sheet + sensitive + hrFile) — المصدر المعتمد الأول لمنع تداخل البيانات
    if (empData) {
      const fromSheet = extractFieldFromStaffSheet(f, empData);
      if (!isBlankOrPlaceholder(fromSheet)) {
        prefilled = fromSheet.trim();
      }
    }
    // 2. بيانات ملف SPSS المضافة لجدول الملاك (بنفس مفاتيح الاستمارة) عند فراغ الحقل
    if (!prefilled) {
      const fromFile = empData?.hrForm?.[f.key];
      if (!isBlankOrPlaceholder(fromFile)) {
        prefilled = String(fromFile).trim();
      }
    }
    // 3. الحقول الأساسية المربوطة في ملف الموظف
    if (!prefilled && f.prefillFrom && empData) {
      const raw = empData[f.prefillFrom];
      if (!isBlankOrPlaceholder(raw)) {
        prefilled = String(raw).trim();
      }
    }

    if (prefilled) {
      result[f.key] = prefilled;
    } else if (f.defaultValue !== undefined) {
      result[f.key] = f.defaultValue;
    } else {
      result[f.key] = '';
    }
  });

  const hasStudyLocField = fields.some((f) => f.key === 'studyLocation');
  if (hasStudyLocField && !String(result.studyLocation || '').trim()) {
    const inferred = inferStudyLocation(result, empData);
    if (inferred) result.studyLocation = inferred;
  }

  return result;
}

/**
 * استخراج الحقول المطلوبة التي ما تزال فارغة/ناقصة في الاستمارة (بعد التعبئة التلقائية من جدول الملاك)
 */
export function getMissingDynamicFormFields(
  fields: SmartFormField[],
  values: Record<string, any>
): SmartFormField[] {
  if (!Array.isArray(fields) || fields.length === 0) return [];
  return fields.filter((f) => {
    if (!f.required) return false;
    if (!isSmartFormFieldVisible(f, values)) return false;
    const v = values?.[f.key];
    return v === undefined || v === null || String(v).trim() === '';
  });
}

/**
 * تحليل نص أو أسماء أعمدة لإنتاج هيكل جدول استمارة ذكي
 */
export function parseColumnsTextToFields(rawText: string): SmartFormField[] {
  const lines = rawText
    .split(/[\n\r،,|;\t]+/)
    .map((s) => s.trim().replace(/^[\d\-•*.]+\s*/, ''))
    .filter((s) => s.length >= 2 && s !== 'ت' && s !== 'التسلسل');

  const seen = new Set<string>();
  return lines.map((label, idx) => {
    const baseKey = `col_${idx + 1}`;
    let type: SmartFormFieldType = 'text';
    let options: string[] | undefined;

    if (label.includes('تاريخ') || label.includes('التولد')) {
      type = 'date';
    } else if (label.includes('نعم او لا') || label.includes('نعم أو لا')) {
      type = 'select';
      options = ['لا', 'نعم'];
    } else if (label.includes('الجنس')) {
      type = 'select';
      options = ['ذكر', 'أنثى'];
    } else if (label.includes('نوع الدراسة') || label.includes('نوع الشهادة')) {
      type = 'select';
      options = ['صباحي', 'مسائي', 'خارج العراق', 'انتساب', 'تعليم إلكتروني'];
    } else if (label.includes('عدد')) {
      type = 'number';
    }

    let finalLabel = label;
    while (seen.has(finalLabel)) {
      finalLabel = `${label} (${idx + 1})`;
    }
    seen.add(finalLabel);

    return {
      key: baseKey,
      label: finalLabel,
      type,
      options,
      required: true,
    };
  });
}

/**
 * تصدير كامل بيانات الموظفين لاستمارة محددة إلى ملف Excel احترافي RTL مطابق للاستمارة الرسمية
 */
export async function exportFormResponsesToExcel(params: {
  recordTitle: string;
  orderNumber?: string;
  fields: SmartFormField[];
  rows: Array<{ employeeName: string; department?: string; submitted: boolean; values: Record<string, any>; submittedAtText?: string }>;
}): Promise<void> {
  const { recordTitle, orderNumber, fields, rows } = params;
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'نظام قسم التنسيق والمتابعة المركزي';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('بيانات الاستمارة', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 3, activeCell: 'A1' }],
    pageSetup: { orientation: 'landscape', paperSize: 8 as any, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  sheet.properties.defaultColWidth = 20;

  const totalCols = fields.length + 1; // ت + الحقول

  // الصف 1: الترويسة الرسمية
  sheet.mergeCells(1, 1, 1, totalCols);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = `وزارة النفط / شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي — ${recordTitle}`;
  titleCell.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F5132' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(1).height = 30;

  // الصف 2: المرجع وتاريخ التصدير
  sheet.mergeCells(2, 1, 2, totalCols);
  const subCell = sheet.getCell(2, 1);
  subCell.value = `${orderNumber ? `المرجع: ${orderNumber}   |   ` : ''}إجمالي السجلات المصدرة: ${rows.length}   |   تاريخ السحب: ${new Date().toLocaleDateString('ar-IQ')}`;
  subCell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF1E293B' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2F0D9' } };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(2).height = 22;

  // الصف 3: عناوين الأعمدة
  const headers = ['ت', ...fields.map((f) => f.label)];
  const headerRow = sheet.getRow(3);
  headerRow.height = 54;
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF0F172A' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF64748B' } },
      left: { style: 'thin', color: { argb: 'FF64748B' } },
      bottom: { style: 'medium', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF64748B' } },
    };
  });

  // عرض الأعمدة
  sheet.getColumn(1).width = 7;
  fields.forEach((f, idx) => {
    const col = sheet.getColumn(idx + 2);
    const len = f.label.length;
    col.width = Math.min(36, Math.max(18, Math.ceil(len * 0.85)));
  });

  // صفوف البيانات
  rows.forEach((rowItem, idx) => {
    const r = sheet.getRow(idx + 4);
    r.height = 26;
    const rowValues = [
      idx + 1,
      ...fields.map((f) => {
        const raw = rowItem.values?.[f.key];
        const formatted = f.type === 'date' ? formatIraqDateDisplay(raw) : String(raw ?? '').trim();
        return formatted || '';
      }),
    ];
    rowValues.forEach((val, colIdx) => {
      const cell = r.getCell(colIdx + 1);
      cell.value = val;
      cell.font = { name: 'Arial', size: 10, bold: colIdx === 1 };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC' },
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    });
  });

  rtlExcelJsWorkbook(workbook);

  const buffer = await workbook.xlsx.writeBuffer();
  const safeName = recordTitle.replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(blob, `${safeName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/**
 * طباعة / حفظ PDF رسمي لكشف جميع الموظفين بكامل الحقول بصيغة أفقية (Landscape) واضحة
 */
export function printFormResponsesToPdf(params: {
  recordTitle: string;
  orderNumber?: string;
  details?: string;
  fields: SmartFormField[];
  rows: Array<{ employeeName: string; department?: string; submitted: boolean; values: Record<string, any> }>;
}): void {
  const { recordTitle, orderNumber, details, fields, rows } = params;
  const esc = (v: any) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const compact = fields.length > 14;
  const thCells = [`<th style="width:26px;">ت</th>`, ...fields.map((f) => `<th>${esc(f.label)}</th>`)].join('');

  const bodyRows = rows
    .map((r, idx) => {
      const tds = fields
        .map((f) => {
          const val = f.type === 'date' ? formatIraqDateDisplay(r.values?.[f.key]) : r.values?.[f.key];
          return `<td>${esc(val || '—')}</td>`;
        })
        .join('');
      return `<tr><td style="font-weight:700;">${idx + 1}</td>${tds}</tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<title>${esc(recordTitle)}</title>
<style>
  @page { size: A3 landscape; margin: 8mm; }
  * { box-sizing: border-box; font-family: 'Segoe UI', Tahoma, Arial, sans-serif; }
  body { margin: 0; padding: 10px; color: #0f172a; background: #fff; direction: rtl; }
  .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f5132; padding-bottom: 8px; margin-bottom: 8px; }
  .header h1 { margin: 0; font-size: 14px; color: #0f5132; }
  .header p { margin: 2px 0 0; font-size: 10px; color: #334155; }
  .meta { font-size: 10px; text-align: left; color: #334155; }
  .note { font-size: 9.5px; background: #f1f5f9; padding: 5px 8px; border-radius: 4px; margin-bottom: 8px; color: #334155; }
  table { width: 100%; border-collapse: collapse; table-layout: auto; }
  thead { display: table-header-group; }
  th, td {
    border: 1px solid #64748b;
    padding: ${compact ? '3px 4px' : '5px 6px'};
    text-align: center;
    vertical-align: middle;
    font-size: ${compact ? '7.5px' : '9.5px'};
    line-height: 1.25;
    word-break: break-word;
  }
  th { background: #dbeafe; color: #0f172a; font-weight: 800; }
  tbody tr:nth-child(even) { background: #f8fafc; }
  @media print {
    .no-print { display: none !important; }
  }
</style>
</head>
<body>
  <div class="no-print" style="margin-bottom:10px; display:flex; gap:8px;">
    <button onclick="window.print()" style="padding:8px 16px; background:#0f5132; color:#fff; border:none; border-radius:8px; font-weight:bold; cursor:pointer;">حفظ كـ PDF / طباعة الكشف</button>
    <button onclick="window.close()" style="padding:8px 14px; background:#e2e8f0; color:#0f172a; border:none; border-radius:8px; font-weight:bold; cursor:pointer;">إغلاق</button>
  </div>
  <div class="header">
    <div>
      <h1>جمهورية العراق / وزارة النفط — شركة توزيع المنتجات النفطية</h1>
      <p>قسم التنسيق والمتابعة المركزي / شعبة الإدارة والحاسبة — <strong>${esc(recordTitle)}</strong></p>
    </div>
    <div class="meta">
      ${orderNumber ? `<div>المرجع: <strong>${esc(orderNumber)}</strong></div>` : ''}
      <div>إجمالي الموظفين: <strong>${rows.length}</strong> | التاريخ: <strong>${esc(new Date().toLocaleDateString('ar-IQ'))}</strong></div>
    </div>
  </div>
  ${details ? `<div class="note">${esc(details)}</div>` : ''}
  <table>
    <thead><tr>${thCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
</body>
</html>`;

  const w = window.open('', '_blank', 'width=1350,height=850');
  if (!w) return;
  w.document.open();
  w.document.write(html);
  w.document.close();
  setTimeout(() => {
    try { w.focus(); w.print(); } catch {}
  }, 450);
}
