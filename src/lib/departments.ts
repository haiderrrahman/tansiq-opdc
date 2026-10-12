import { STAFF_DATA, StaffMember } from './staffData';

export interface DepartmentInfo {
    id: string;
    name: string;
    aliases: string[];
    headTitle: string;
}

export const ALL_DEPARTMENTS = [
    'مكتب مدير القسم',
    'الإدارة والحاسبة',
    'شعبة متابعة الجنوبية وواسط',
    'شعبة متابعة الفرات الاوسط',
    'المتابعة المركزية',
    'متابعة الغربية وكركوك',
    'شعبة متابعة الحوضيات',
    'شعبة متابعة النقل الأهلي',
    'وحدة تقييم الأداء',
    'شعبة المتابعة اللوجستية'
];

export const OFFICIAL_DEPARTMENTS: DepartmentInfo[] = [
    {
        id: 'admin',
        name: 'الإدارة والحاسبة',
        aliases: ['الإدارة والحاسبة', 'شعبة الإدارة والحاسبة', 'شعبة الادارة والحاسبة'],
        headTitle: 'مسؤول شعبة الإدارة والحاسبة'
    },
    {
        id: 'logistics',
        name: 'شعبة المتابعة اللوجستية',
        aliases: ['شعبة المتابعة اللوجستية', 'الشعبة اللوجستية', 'اللوجستية'],
        headTitle: 'مسؤول شعبة المتابعة اللوجستية'
    },
    {
        id: 'tankers',
        name: 'شعبة متابعة الحوضيات',
        aliases: ['شعبة متابعة الحوضيات', 'الحوضيات'],
        headTitle: 'مسؤول شعبة متابعة الحوضيات'
    },
    {
        id: 'private_transport',
        name: 'شعبة متابعة النقل الأهلي',
        aliases: ['شعبة متابعة النقل الأهلي', 'شعبة النقل الأهلي', 'النقل الأهلي'],
        headTitle: 'مسؤول شعبة متابعة النقل الأهلي'
    },
    {
        id: 'central',
        name: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
        aliases: ['المتابعة المركزية', 'أقسام المتابعة (المركزية)', 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', 'شعبة المتابعة المركزية'],
        headTitle: 'مسؤول شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد'
    },
    {
        id: 'southern',
        name: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
        aliases: ['شعبة متابعة الجنوبية وواسط', 'أقسام المتابعة (الجنوبية وواسط)', 'شعبة متابعة المنطقة الجنوبية وفرع واسط', 'شعبة متابعة الجنوبية'],
        headTitle: 'مسؤول شعبة متابعة المنطقة الجنوبية وفرع واسط'
    },
    {
        id: 'middle_euphrates',
        name: 'شعبة متابعة فروع الفرات الأوسط',
        aliases: ['شعبة متابعة الفرات الاوسط', 'أقسام المتابعة (الفرات الأوسط)', 'شعبة متابعة فروع الفرات الأوسط', 'شعبة الفرات الأوسط'],
        headTitle: 'مسؤول شعبة متابعة فروع الفرات الأوسط'
    },
    {
        id: 'western',
        name: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
        aliases: ['متابعة الغربية وكركوك', 'أقسام المتابعة (الغربية)', 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', 'شعبة متابعة المنطقة الغربية'],
        headTitle: 'مسؤول شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى'
    },
    {
        id: 'performance',
        name: 'وحدة الجودة وتقييم الأداء المؤسسي',
        aliases: ['وحدة تقييم الأداء', 'وحدة الجودة وتقييم الأداء المؤسسي', 'الجودة وتقييم الأداء', 'تقييم الأداء'],
        headTitle: 'مسؤول وحدة الجودة وتقييم الأداء المؤسسي'
    },
    {
        id: 'director_office',
        name: 'مكتب مدير القسم',
        aliases: ['مكتب مدير القسم', 'مكتب المدير'],
        headTitle: 'مدير قسم التنسيق والمتابعة المركزي'
    }
];

/**
 * توحيد اسم الشعبة / القسم
 */
export function normalizeDepartmentName(deptName: string): string {
    if (!deptName) return '';
    const clean = deptName.trim();
    for (const d of OFFICIAL_DEPARTMENTS) {
        if (d.aliases.some(alias => alias.toLowerCase() === clean.toLowerCase() || clean.includes(alias))) {
            return d.name;
        }
    }
    return clean;
}

/**
 * فحص ما إذا كان اسمان للشعبة متطابقين
 */
export function isSameDepartment(d1: string, d2: string): boolean {
    if (!d1 || !d2) return false;
    return normalizeDepartmentName(d1) === normalizeDepartmentName(d2);
}

/**
 * جلب كادر شعبة معينة من بيانات الملاك الرسمية
 */
export function getStaffForDepartment(deptName: string): StaffMember[] {
    const norm = normalizeDepartmentName(deptName);
    return STAFF_DATA.filter(s => normalizeDepartmentName(s.department) === norm);
}

export interface DivisionHeadInfo {
    id: string;
    department: string;
    head: string;
    deputy: string;
    headTitle: string;
}

export const DIVISION_HEADS: DivisionHeadInfo[] = [
    {
        id: 'admin',
        department: 'الإدارة والحاسبة',
        head: 'منار يحيى كاظم',
        deputy: 'وكيل مسؤول الشعبة',
        headTitle: 'مسؤول شعبة الإدارة والحاسبة'
    },
    {
        id: 'logistics',
        department: 'شعبة المتابعة اللوجستية',
        head: 'حيدر رحمن خليف',
        deputy: 'وكيل مسؤول الشعبة',
        headTitle: 'مسؤول شعبة المتابعة اللوجستية'
    },
    {
        id: 'central',
        department: 'المتابعة المركزية',
        head: 'حازم عامر جعفر',
        deputy: 'وكيل مسؤول الشعبة',
        headTitle: 'مسؤول شعبة المتابعة المركزية'
    },
    {
        id: 'southern',
        department: 'شعبة متابعة الجنوبية وواسط',
        head: 'محمد رضى فاضل',
        deputy: 'وكيل مسؤول الشعبة',
        headTitle: 'مسؤول شعبة متابعة الجنوبية وواسط'
    },
    {
        id: 'middle_euphrates',
        department: 'شعبة متابعة الفرات الاوسط',
        head: 'محمد محسن هاشم',
        deputy: 'وكيل مسؤول الشعبة',
        headTitle: 'مسؤول شعبة متابعة الفرات الاوسط'
    },
    {
        id: 'western',
        department: 'متابعة الغربية وكركوك',
        head: 'علي جبار سلمان',
        deputy: 'وكيل مسؤول الشعبة',
        headTitle: 'مسؤول شعبة متابعة المنطقة الغربية'
    },
    {
        id: 'tankers',
        department: 'شعبة متابعة الحوضيات',
        head: 'محمد أحمد كاظم',
        deputy: 'وكيل مسؤول الشعبة',
        headTitle: 'مسؤول شعبة متابعة الحوضيات'
    },
    {
        id: 'private_transport',
        department: 'شعبة متابعة النقل الأهلي',
        head: 'ياسر مهدي صادق',
        deputy: 'وكيل مسؤول الشعبة',
        headTitle: 'مسؤول شعبة متابعة النقل الأهلي'
    },
    {
        id: 'performance',
        department: 'وحدة تقييم الأداء',
        head: 'محمد خالد هلال',
        deputy: 'وكيل مسؤول الوحدة',
        headTitle: 'مسؤول وحدة تقييم الأداء'
    },
    {
        id: 'director_office',
        department: 'مكتب مدير القسم',
        head: 'مدير قسم التنسيق والمتابعة المركزي',
        deputy: 'معاون مدير القسم',
        headTitle: 'مدير قسم التنسيق والمتابعة المركزي'
    }
];

/**
 * فحص الصلاحية الإشرافية والقيادية (مسؤول شعبة، وكيل مسؤول شعبة، مدير قسم، وكيل مدير قسم، والمبرمج)
 * تظهر حصراً لمسؤول الشعبة ووكيل مسؤول الشعبة والإدارة العليا، وتُحجب عن الموظفين العاديين ومسؤولي الوحدات
 */
export function isSupervisoryRole(role?: string): boolean {
    if (!role) return false;
    const r = role.toLowerCase().trim();
    const supervisoryRoles = [
        'admin', 'programmer', 'developer',
        'department_manager', 'director',
        'deputy_manager_1', 'deputy_manager_2',
        'branch_manager',
        'deputy_branch_manager',
        'مدير قسم', 'مدير القسم', 'وكيل مدير قسم', 'وكيل مدير القسم',
        'مسؤول شعبة', 'مسؤول الشعبة', 'وكيل مسؤول شعبة', 'وكيل شعبة'
    ];
    return supervisoryRoles.includes(r);
}

/**
 * فحص صلاحية تهميش ومصادقة الإدارة العليا (المبرمج، مدير القسم، ووكلاء مدير القسم حصراً)
 */
export function isExecutiveMarginRole(role?: string): boolean {
    if (!role) return false;
    const r = role.toLowerCase().trim();
    const executiveRoles = [
        'admin', 'programmer', 'developer',
        'department_manager', 'director',
        'deputy_manager_1', 'deputy_manager_2',
        'مدير قسم', 'مدير القسم', 'وكيل مدير قسم', 'وكيل مدير القسم'
    ];
    return executiveRoles.includes(r);
}

/**
 * فحص صلاحية المبرمج (مدير النظام والمطور حصراً)
 * يُستخدم للعمليات الحساسة والاستثنائية مثل حذف كتب البريد أثناء التجارب والاختبارات
 */
export function isProgrammerRole(userOrRole?: any): boolean {
    if (!userOrRole) return false;
    if (typeof userOrRole === 'string') {
        const r = userOrRole.toLowerCase().trim();
        return r === 'admin' || r === 'programmer' || r === 'developer' || r === 'مبرمج' || r === 'المبرمج';
    }
    const role = (userOrRole.role || '').toLowerCase().trim();
    const username = (userOrRole.username || '').toLowerCase().trim();
    const email = (userOrRole.email || '').toLowerCase().trim();
    return (
        role === 'admin' || role === 'programmer' || role === 'developer' || role === 'مبرمج' || role === 'المبرمج' ||
        username === 'admin' || username === 'programmer' ||
        email.startsWith('admin@') || email.includes('haider')
    );
}

/**
 * الحصول على مسار صفحة الشعبة في النظام
 */
export function getDepartmentPageRoute(departmentName: string): string {
    const norm = normalizeDepartmentName(departmentName || '');
    if (norm.includes('لوجست')) return '/departments/logistics';
    if (norm.includes('حوض')) return '/departments/tankers';
    if (norm.includes('أهلي') || norm.includes('اهلي')) return '/departments/private-transport';
    if (norm.includes('جنوب')) return '/departments/southern';
    if (norm.includes('فرات')) return '/departments/middle-euphrates';
    if (norm.includes('غرب')) return '/departments/western';
    if (norm.includes('مركز')) return '/departments/central';
    if (norm.includes('جودة') || norm.includes('أداء') || norm.includes('اداء')) return '/departments/performance';
    if (norm.includes('إدار') || norm.includes('ادار') || norm.includes('حاسب')) return '/departments/admin';
    return '/departments/department-followup';
}

/**
 * تحديد نوع التشكيل الإداري (شعبة، وحدة، مكتب، قسم)
 */
export function getEntityKind(departmentName?: string): 'unit' | 'office' | 'department' | 'branch' {
    if (!departmentName) return 'branch';
    const clean = departmentName.trim();
    if (clean.includes('وحدة')) return 'unit';
    if (clean.includes('مكتب')) return 'office';
    if (clean.includes('قسم') && !clean.includes('شعبة')) return 'department';
    return 'branch';
}

/**
 * الحصول على التسمية العربية الصريحة لنوع التشكيل (الشعبة، الوحدة، المكتب، القسم)
 */
export function getEntityLabel(departmentName?: string): string {
    const kind = getEntityKind(departmentName);
    switch (kind) {
        case 'unit': return 'الوحدة';
        case 'office': return 'المكتب';
        case 'department': return 'القسم';
        default: return 'الشعبة';
    }
}

/**
 * صياغة ذكية للضمائر وحروف الجر التابعة للتشكيل الإداري
 */
export function getEntityNoun(departmentName?: string): {
    the: string;        // الشعبة / الوحدة / المكتب / القسم
    your: string;       // شعبتكم / وحدتكم / مكتبكم / إدارتكم
    toYour: string;     // إلى شعبتكم / إلى وحدتكم / إلى مكتبكم / إلى إدارة القسم
    headTitle: string;  // مسؤول الشعبة / مسؤول الوحدة / مدير المكتب / مدير القسم
} {
    const kind = getEntityKind(departmentName);
    switch (kind) {
        case 'unit':
            return {
                the: 'الوحدة',
                your: 'وحدتكم',
                toYour: 'إلى وحدتكم',
                headTitle: 'مسؤول الوحدة'
            };
        case 'office':
            return {
                the: 'المكتب',
                your: 'مكتبكم',
                toYour: 'إلى مكتبكم',
                headTitle: 'مدير المكتب'
            };
        case 'department':
            return {
                the: 'القسم',
                your: 'إدارتكم',
                toYour: 'إلى إدارة القسم',
                headTitle: 'مدير القسم'
            };
        default:
            return {
                the: 'الشعبة',
                your: 'شعبتكم',
                toYour: 'إلى شعبتكم',
                headTitle: 'مسؤول الشعبة'
            };
    }
}

/**
 * قائمة الجهات والهيآت والأقسام الخارجية التابعة للشركة (خارج قسم التنسيق والمتابعة المركزي)
 */
export const EXTERNAL_COMPANY_ENTITIES: { name: string; aliases: string[]; keyword: string }[] = [
    { name: 'هيأة الدراسات', aliases: ['هيأة الدراسات', 'هيئة الدراسات', 'الدراسات'], keyword: 'دراسات' },
    { name: 'هيأة المواد', aliases: ['هيأة المواد', 'هيئة المواد', 'المواد'], keyword: 'مواد' },
    { name: 'قسم الاعلام المركزي', aliases: ['قسم الاعلام المركزي', 'قسم الإعلام المركزي', 'قسم الاعلام', 'قسم الإعلام', 'الاعلام المركزي', 'الإعلام المركزي', 'الاعلام', 'الإعلام'], keyword: 'اعلام' },
    { name: 'هيأة التجهيز', aliases: ['هيأة التجهيز', 'هيئة التجهيز', 'التجهيز'], keyword: 'تجهيز' },
    { name: 'هيأة الشؤون القانونية', aliases: ['هيأة الشؤون القانونية', 'هيئة الشؤون القانونية', 'الشؤون القانونية', 'القانونية'], keyword: 'قانون' },
    { name: 'هيأة الشؤون المالية', aliases: ['هيأة الشؤون المالية', 'هيئة الشؤون المالية', 'الشؤون المالية', 'المالية'], keyword: 'مالي' },
    { name: 'هيأة ادارة وتنمية البشرية', aliases: ['هيأة ادارة وتنمية البشرية', 'هيئة ادارة وتنمية البشرية', 'تنمية البشرية', 'الموارد البشرية'], keyword: 'بشري' },
    { name: 'قسم البحوث المركزي', aliases: ['قسم البحوث المركزي', 'قسم البحوث', 'البحوث'], keyword: 'بحوث' },
    { name: 'قسم البيئة المركزي', aliases: ['قسم البيئة المركزي', 'قسم البيئة', 'البيئة'], keyword: 'بيئ' },
    { name: 'قسم الخدمات', aliases: ['قسم الخدمات', 'الخدمات'], keyword: 'خدمات' },
    { name: 'قسم المطابقة المركزي', aliases: ['قسم المطابقة المركزي', 'قسم المطابقة', 'المطابقة'], keyword: 'مطابق' },
    { name: 'مكتب المدير العام', aliases: ['مكتب المدير العام', 'المدير العام'], keyword: 'المدير العام' },
    { name: 'مكتب المعاون الاول', aliases: ['مكتب المعاون الاول', 'مكتب المعاون الأول', 'المعاون الاول', 'المعاون الأول'], keyword: 'المعاون الاول' },
    { name: 'مكتب المعاون الثاني', aliases: ['مكتب المعاون الثاني', 'المعاون الثاني'], keyword: 'المعاون الثاني' },
];

export const ALL_COORDINATION_DIVISIONS = [
    'مكتب مدير القسم',
    'الإدارة والحاسبة',
    'شعبة الإدارة والحاسبة',
    'شعبة المتابعة اللوجستية',
    'شعبة متابعة الحوضيات',
    'شعبة متابعة النقل الأهلي',
    'شعبة النقل الأهلي',
    'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
    'المتابعة المركزية',
    'شعبة المتابعة المركزية',
    'شعبة متابعة المنطقة الجنوبية وفرع واسط',
    'شعبة متابعة الجنوبية وواسط',
    'شعبة متابعة الجنوبية',
    'شعبة متابعة فروع الفرات الأوسط',
    'شعبة متابعة الفرات الاوسط',
    'شعبة الفرات الأوسط',
    'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
    'متابعة الغربية وكركوك',
    'شعبة متابعة الغربية',
    'وحدة الجودة وتقييم الأداء المؤسسي',
    'وحدة تقييم الأداء',
    'قسم التنسيق والمتابعة المركزي',
    'قسم التنسيق والمتابعة',
    'التنسيق والمتابعة'
];

/**
 * توحيد النصوص للمطابقة الذكية للأحرف العربية
 */
export function normalizeEntityString(str?: string): string {
    if (!str) return '';
    return str
        .replace(/[إأآا]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

/**
 * فحص ما إذا كان المستخدم يتبع جهة خارجية تابعة للشركة (موظف استعلامات جهة خارجية)
 */
export function isExternalInquiryUser(user: any): boolean {
    if (!user) return false;

    // مدراء النظام والإدارة العليا لقسم التنسيق دائماً ليسوا خارجيين
    const role = (user.role || '').toLowerCase().trim();
    if (['admin', 'programmer', 'developer', 'department_manager', 'director', 'deputy_manager_1', 'deputy_manager_2'].includes(role)) {
        return false;
    }

    // إذا كانت هناك علامة صريحة على أنه جهة خارجية
    if (user.isExternalEntity === true || user.isExternal === true) {
        return true;
    }

    // فحص الحقول: الجهة الخارجية، مكان العمل، الشعبة، الوحدة، العنوان الوظيفي
    const fieldsToInspect = [
        user.externalEntity,
        user.department,
        Array.isArray(user.workplace) ? user.workplace.join(' ') : user.workplace,
        user.unit,
        user.jobTitle
    ].filter(Boolean).map(s => String(s).trim());

    const combined = fieldsToInspect.join(' ');
    if (!combined) return false;

    // التحقق من التطابق مع أي من الجهات الخارجية المعروفة
    const normCombined = normalizeEntityString(combined);
    for (const ext of EXTERNAL_COMPANY_ENTITIES) {
        if (ext.aliases.some(alias => combined.includes(alias))) return true;
        const normKeyword = normalizeEntityString(ext.keyword);
        if (normCombined.includes(normKeyword)) return true;
    }

    // فحص ما إذا كان مكان العمل خارج تشكيلات قسم التنسيق والمتابعة
    const userDept = user.department || (Array.isArray(user.workplace) ? user.workplace[0] : user.workplace);
    if (userDept && typeof userDept === 'string') {
        const isCoord = ALL_COORDINATION_DIVISIONS.some(cd => userDept.includes(cd) || cd.includes(userDept));
        if (!isCoord && (userDept.includes('هيأة') || userDept.includes('هيئة') || (userDept.includes('قسم') && !userDept.includes('التنسيق')) || userDept.includes('مكتب'))) {
            return true;
        }
    }

    return false;
}

/**
 * استخراج اسم الجهة الخارجية التي يتبع لها موظف الاستعلامات
 */
export function getUserExternalEntity(user: any): string {
    if (!user) return '';
    if (user.externalEntity && typeof user.externalEntity === 'string') {
        return user.externalEntity.trim();
    }

    const fieldsToInspect = [
        user.department,
        Array.isArray(user.workplace) ? user.workplace.join(' ') : user.workplace,
        user.unit,
        user.jobTitle
    ].filter(Boolean).map(s => String(s).trim());

    const combined = fieldsToInspect.join(' ');
    const normCombined = normalizeEntityString(combined);

    for (const ext of EXTERNAL_COMPANY_ENTITIES) {
        if (ext.aliases.some(alias => combined.includes(alias))) {
            return ext.name;
        }
        const normKeyword = normalizeEntityString(ext.keyword);
        if (normCombined.includes(normKeyword)) {
            return ext.name;
        }
    }

    if (user.department && typeof user.department === 'string') {
        return user.department.trim();
    }
    return '';
}

/**
 * فحص ما إذا كان المستخدم يتبع كادر قسم التنسيق والمتابعة المركزي
 */
export function isCoordinationStaff(user: any): boolean {
    if (!user) return false;
    const role = (user.role || '').toLowerCase().trim();
    if (['admin', 'programmer', 'developer', 'department_manager', 'director', 'deputy_manager_1', 'deputy_manager_2'].includes(role)) {
        return true;
    }
    return !isExternalInquiryUser(user);
}

/**
 * فحص مطابقة جهة المعاملة في الاستعلامات مع جهة المستخدم
 */
export function matchesInquiryDestination(inquiryDest?: string, entityName?: string): boolean {
    if (!inquiryDest || !entityName) return false;
    const normInq = normalizeEntityString(inquiryDest);
    const normEnt = normalizeEntityString(entityName);

    if (normInq === normEnt) return true;
    if (normInq.includes(normEnt) || normEnt.includes(normInq)) return true;

    for (const ext of EXTERNAL_COMPANY_ENTITIES) {
        const normKey = normalizeEntityString(ext.keyword);
        if (normInq.includes(normKey) && normEnt.includes(normKey)) {
            return true;
        }
    }
    return false;
}
