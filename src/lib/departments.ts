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
export const EXTERNAL_COMPANY_ENTITIES: { name: string; aliases: string[] }[] = [
    { name: 'هيأة الدراسات', aliases: ['هيأة الدراسات', 'هيئة الدراسات', 'الدراسات والتخطيط', 'هيأة دراسات'] },
    { name: 'هيأة المواد', aliases: ['هيأة المواد', 'هيئة المواد', 'إدارة المواد', 'هيأة مواد'] },
    { name: 'قسم الاعلام المركزي', aliases: ['قسم الاعلام المركزي', 'قسم الإعلام المركزي', 'قسم الاعلام', 'قسم الإعلام', 'الاعلام المركزي', 'الإعلام المركزي'] },
    { name: 'هيأة التجهيز', aliases: ['هيأة التجهيز', 'هيئة التجهيز', 'هيأة تجهيز'] },
    { name: 'هيأة الشؤون القانونية', aliases: ['هيأة الشؤون القانونية', 'هيئة الشؤون القانونية', 'الشؤون القانونية', 'الهيأة القانونية'] },
    { name: 'هيأة الشؤون المالية', aliases: ['هيأة الشؤون المالية', 'هيئة الشؤون المالية', 'الشؤون المالية', 'الهيأة المالية'] },
    { name: 'هيأة ادارة وتنمية الموارد البشرية', aliases: ['هيأة ادارة وتنمية الموارد البشرية', 'هيئة ادارة وتنمية الموارد البشرية', 'تنمية الموارد البشرية', 'الموارد البشرية', 'ادارة وتنمية الموارد البشرية', 'تنمية البشرية'] },
    { name: 'قسم البحوث المركزي', aliases: ['قسم البحوث المركزي', 'قسم البحوث', 'البحوث المركزية'] },
    { name: 'قسم البيئة المركزي', aliases: ['قسم البيئة المركزي', 'قسم البيئة', 'البيئة المركزية'] },
    { name: 'قسم الخدمات المركزية', aliases: ['قسم الخدمات المركزية', 'قسم الخدمات', 'الخدمات المركزية'] },
    { name: 'قسم المطابقة المركزي', aliases: ['قسم المطابقة المركزي', 'قسم المطابقة', 'المطابقة المركزية'] },
    { name: 'مكتب المدير العام', aliases: ['مكتب المدير العام', 'إدارة المدير العام'] },
    { name: 'مكتب المعاون الاول', aliases: ['مكتب المعاون الاول', 'مكتب المعاون الأول', 'المعاون الأول للشركة', 'المعاون الاول للشركة'] },
    { name: 'مكتب المعاون الثاني', aliases: ['مكتب المعاون الثاني', 'المعاون الثاني للشركة'] },
];

/**
 * كافة تشكيلات وشعب قسم التنسيق والمتابعة المركزي
 */
export const ALL_COORDINATION_DIVISIONS = [
    'مكتب مدير القسم',
    'مكتب مدير قسم التنسيق',
    'الإدارة والحاسبة',
    'الادارة والحاسبة',
    'شعبة الإدارة والحاسبة',
    'شعبة الادارة والحاسبة',
    'شعبة المتابعة اللوجستية',
    'الشعبة اللوجستية',
    'اللوجستية',
    'شعبة متابعة الحوضيات',
    'الحوضيات',
    'شعبة متابعة النقل الأهلي',
    'شعبة متابعة النقل الاهلي',
    'شعبة النقل الأهلي',
    'شعبة النقل الاهلي',
    'النقل الأهلي',
    'النقل الاهلي',
    'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
    'المتابعة المركزية',
    'شعبة المتابعة المركزية',
    'شعبة متابعة المنطقة الجنوبية وفرع واسط',
    'شعبة متابعة الجنوبية وواسط',
    'شعبة متابعة الجنوبية',
    'المنطقة الجنوبية وفرع واسط',
    'شعبة متابعة فروع الفرات الأوسط',
    'شعبة متابعة فروع الفرات الاوسط',
    'شعبة متابعة الفرات الاوسط',
    'شعبة متابعة الفرات الأوسط',
    'شعبة الفرات الأوسط',
    'شعبة الفرات الاوسط',
    'فروع الفرات الأوسط',
    'فروع الفرات الاوسط',
    'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
    'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالي',
    'شعبة متابعة المنطقة الغربية',
    'شعبة متابعة الغربية',
    'متابعة الغربية وكركوك',
    'المنطقة الغربية وفرعي كركوك وديالى',
    'وحدة الجودة وتقييم الأداء المؤسسي',
    'وحدة تقييم الأداء',
    'وحدة تقييم الاداء',
    'تقييم الأداء',
    'تقييم الاداء',
    'الجودة وتقييم الأداء المؤسسي',
    'قسم التنسيق والمتابعة المركزي',
    'قسم التنسيق والمتابعة',
    'قسم التنسيق',
    'التنسيق والمتابعة'
];

/**
 * الأدوار والوظائف القيادية والإشرافية المعتمدة في قسم التنسيق والمتابعة
 */
export const COORDINATION_ROLES = [
    'admin',
    'programmer',
    'developer',
    'مبرمج',
    'المبرمج',
    'department_manager',
    'director',
    'مدير قسم',
    'مدير القسم',
    'deputy_manager_1',
    'deputy_manager_2',
    'معاون مدير قسم',
    'وكيل مدير قسم',
    'وكيل مدير القسم',
    'branch_manager',
    'مسؤول شعبة',
    'مسؤول الشعبة',
    'deputy_branch_manager',
    'وكيل مسؤول شعبة',
    'وكيل شعبة',
    'unit_manager',
    'مسؤول وحدة',
    'مسؤول الوحدة',
    'وكيل مسؤول وحدة'
];

/**
 * توحيد النصوص للمطابقة الذكية للأحرف العربية
 */
export function normalizeEntityString(str?: string): string {
    if (!str) return '';
    return String(str)
        .replace(/[إأآا]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

/**
 * فحص ما إذا كان النص أو التشكيل يتبع قسم التنسيق والمتابعة المركزي
 */
export function isCoordinationDepartment(deptOrWorkplace?: any): boolean {
    if (!deptOrWorkplace) return false;
    const str = Array.isArray(deptOrWorkplace) ? deptOrWorkplace.join(' ') : String(deptOrWorkplace);
    if (!str.trim()) return false;
    const norm = normalizeEntityString(str);

    // إذا كان يحتوي على جهات خارجية صريحة للشركة، نتأكد أولاً أنه ليس شعبة تابعة للتنسيق
    const hasExternal = EXTERNAL_COMPANY_ENTITIES.some(ext => {
        const normName = normalizeEntityString(ext.name);
        return norm.includes(normName) || ext.aliases.some(a => norm.includes(normalizeEntityString(a)));
    });

    const coordKeywords = [
        'تنسيق',
        'اداره وحاسبه',
        'لوجستي',
        'حوضيات',
        'نقل اهلي',
        'متابعه مركزيه',
        'جنوبيه وواسط',
        'فرات اوسط',
        'غربيه وكركوك',
        'تقييم الاداء',
        'مكتب مدير القسم',
        'مكتب مدير قسم التنسيق'
    ];
    const hasCoordDivision = coordKeywords.some(kw => norm.includes(kw));

    if (hasExternal && !hasCoordDivision) {
        return false;
    }

    // التحقق المباشر من قائمة شعب وتشكيلات قسم التنسيق
    for (const d of ALL_COORDINATION_DIVISIONS) {
        const normD = normalizeEntityString(d);
        if (norm.includes(normD) || normD.includes(norm)) {
            return true;
        }
    }

    if (hasCoordDivision) {
        return true;
    }

    return false;
}

/**
 * مطابقة اسم الجهة الخارجية مع القائمة الرسمية المعتمدة
 */
export function getMatchedExternalEntity(str?: string): { matched: boolean; entityName: string } {
    if (!str || typeof str !== 'string') return { matched: false, entityName: '' };
    const clean = str.trim();
    if (!clean) return { matched: false, entityName: '' };
    const norm = normalizeEntityString(clean);

    for (const ext of EXTERNAL_COMPANY_ENTITIES) {
        const normName = normalizeEntityString(ext.name);
        if (norm === normName) {
            return { matched: true, entityName: ext.name };
        }
        if (ext.aliases.some(alias => {
            const normAlias = normalizeEntityString(alias);
            return norm === normAlias || norm.includes(normAlias);
        })) {
            return { matched: true, entityName: ext.name };
        }
    }
    return { matched: false, entityName: '' };
}

/**
 * فحص ما إذا كان المستخدم يتبع جهة خارجية تابعة للشركة (موظف استعلامات جهة خارجية)
 * قاعدة ذهبية: لا يمكن لأي مسؤول شعبة أو وحدة أو كادر في قسم التنسيق أن يُصنف خارجياً
 */
export function isExternalInquiryUser(user: any): boolean {
    if (!user) return false;

    // 1. استبعاد كلي وفوري لأي دور قيادي أو إشرافي أو مسؤول شعبة/وحدة
    const role = (user.role || '').toLowerCase().trim();
    if (COORDINATION_ROLES.some(r => role === r.toLowerCase() || role.includes(r.toLowerCase()))) {
        return false;
    }

    // 2. فحص مصفوفة الجهات الخارجية المخصصة - إذا كانت محددة فهو جهة خارجية فوراً
    if (Array.isArray(user.externalEntities) && user.externalEntities.length > 0) {
        return true;
    }

    // 3. فحص الملاك الوظيفي الرسمي لقسم التنسيق والمتابعة
    const userName = (user.name || '').trim();
    const username = (user.username || '').toLowerCase().trim();
    const isStaff = STAFF_DATA.some(s => s.name === userName || s.id === username);

    const deptStr = [
        user.department,
        Array.isArray(user.workplace) ? user.workplace.join(' ') : user.workplace
    ].filter(Boolean).map(s => String(s).trim()).join(' ');

    // إذا كان الموظف مسجلاً في ملاك قسم التنسيق ولم يتم تعيين جهة خارجية صريحة له
    if (isStaff && !user.externalEntity && (!user.externalEntities || user.externalEntities.length === 0)) {
        if (isCoordinationDepartment(deptStr) || !deptStr) {
            return false;
        }
    }

    // إذا كان يتبع تشكيلات قسم التنسيق والمتابعة حصراً فهو كادر داخلي
    if (deptStr && isCoordinationDepartment(deptStr)) {
        return false;
    }

    // 4. فحص حقل الجهة الخارجية المفردة
    if (user.externalEntity && typeof user.externalEntity === 'string' && user.externalEntity.trim()) {
        const match = getMatchedExternalEntity(user.externalEntity);
        if (match.matched) return true;
        if (!isCoordinationDepartment(user.externalEntity)) return true;
    }

    // 5. فحص مكان العمل إذا كان يطابق جهة خارجية معتمدة (سواء مفردة أو متعددة)
    if (deptStr) {
        const parts = deptStr.split(/[,،\n-]/).map((s: string) => s.trim()).filter(Boolean);
        for (const part of parts) {
            const match = getMatchedExternalEntity(part);
            if (match.matched) return true;
        }
    }

    // 6. علامة الصراحة (isExternalEntity) بشرط ألا يكون من تشكيلات القسم
    if ((user.isExternalEntity === true || user.isExternal === true) && !isCoordinationDepartment(deptStr)) {
        return true;
    }

    return false;
}

/**
 * استخراج قائمة كافة الجهات الخارجية المخصصة لموظف الاستعلامات
 * (يدعم متابعة موظف الاستعلامات لأكثر من جهة خارجية)
 */
export function getUserExternalEntities(user: any): string[] {
    if (!user) return [];

    const entities: string[] = [];

    // 1. فحص مصفوفة الجهات الخارجية الصريحة
    if (Array.isArray(user.externalEntities)) {
        for (const item of user.externalEntities) {
            const match = getMatchedExternalEntity(String(item));
            const val = match.matched ? match.entityName : String(item).trim();
            if (val && !entities.includes(val)) {
                entities.push(val);
            }
        }
    }

    // 2. فحص الحقل المفرد (قد يحتوي على عدة جهات مفصولة بفواصل)
    if (user.externalEntity && typeof user.externalEntity === 'string') {
        const parts = user.externalEntity.split(/[,،\n-]/).map((s: string) => s.trim()).filter(Boolean);
        for (const part of parts) {
            const match = getMatchedExternalEntity(part);
            const val = match.matched ? match.entityName : part;
            if (val && !entities.includes(val)) {
                entities.push(val);
            }
        }
    }

    // 3. فحص مكان العمل إذا لم تكن هناك جهات محددة بعد (يدعم استخراج كافة الجهات المفصولة بفواصل)
    const deptStr = user.department || (Array.isArray(user.workplace) ? user.workplace.join(' ') : user.workplace);
    if (deptStr && typeof deptStr === 'string' && entities.length === 0) {
        const parts = deptStr.split(/[,،\n-]/).map((s: string) => s.trim()).filter(Boolean);
        for (const part of parts) {
            const match = getMatchedExternalEntity(part);
            if (match.matched && !entities.includes(match.entityName)) {
                entities.push(match.entityName);
            }
        }
    }

    return entities;
}

/**
 * استخراج اسم الجهة الخارجية (أو الجهات مجمعة) التي يتبع لها موظف الاستعلامات
 */
export function getUserExternalEntity(user: any): string {
    const list = getUserExternalEntities(user);
    if (list.length > 0) return list.join('، ');
    return '';
}

/**
 * فحص ما إذا كان المستخدم يتبع كادر قسم التنسيق والمتابعة المركزي
 */
export function isCoordinationStaff(user: any): boolean {
    if (!user) return false;
    const role = (user.role || '').toLowerCase().trim();
    if (COORDINATION_ROLES.some(r => role === r.toLowerCase() || role.includes(r.toLowerCase()))) {
        return true;
    }
    return !isExternalInquiryUser(user);
}

/**
 * فحص مطابقة جهة المعاملة في الاستعلامات مع جهة المستخدم (جهة واحدة أو أكثر)
 */
export function matchesInquiryDestination(inquiryDest?: string, entityOrEntities?: string | string[]): boolean {
    if (!inquiryDest || !entityOrEntities) return false;
    const normInq = normalizeEntityString(inquiryDest);

    const targetList: string[] = Array.isArray(entityOrEntities)
        ? entityOrEntities
        : entityOrEntities.split(/[,،\n]/).map(s => s.trim()).filter(Boolean);

    for (const target of targetList) {
        const normTarget = normalizeEntityString(target);
        if (!normTarget) continue;
        if (normInq === normTarget || normInq.includes(normTarget) || normTarget.includes(normInq)) {
            return true;
        }

        const matchInq = getMatchedExternalEntity(inquiryDest);
        const matchTgt = getMatchedExternalEntity(target);
        if (matchInq.matched && matchTgt.matched && matchInq.entityName === matchTgt.entityName) {
            return true;
        }
    }
    return false;
}

