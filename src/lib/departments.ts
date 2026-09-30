import { STAFF_DATA, StaffMember } from './staffData';

export interface DepartmentInfo {
    id: string;
    name: string;
    aliases: string[];
    headTitle: string;
}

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
        name: 'المتابعة المركزية',
        aliases: ['المتابعة المركزية', 'أقسام المتابعة (المركزية)', 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد'],
        headTitle: 'مسؤول شعبة المتابعة المركزية'
    },
    {
        id: 'southern',
        name: 'شعبة متابعة الجنوبية وواسط',
        aliases: ['شعبة متابعة الجنوبية وواسط', 'أقسام المتابعة (الجنوبية وواسط)', 'شعبة متابعة المنطقة الجنوبية وفرع واسط'],
        headTitle: 'مسؤول شعبة متابعة الجنوبية وواسط'
    },
    {
        id: 'middle_euphrates',
        name: 'شعبة متابعة الفرات الاوسط',
        aliases: ['شعبة متابعة الفرات الاوسط', 'أقسام المتابعة (الفرات الأوسط)', 'شعبة متابعة فروع الفرات الأوسط'],
        headTitle: 'مسؤول شعبة متابعة الفرات الأوسط'
    },
    {
        id: 'western',
        name: 'متابعة الغربية وكركوك',
        aliases: ['متابعة الغربية وكركوك', 'أقسام المتابعة (الغربية)', 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى'],
        headTitle: 'مسؤول شعبة متابعة المنطقة الغربية'
    },
    {
        id: 'performance',
        name: 'وحدة تقييم الأداء',
        aliases: ['وحدة تقييم الأداء', 'وحدة الجودة وتقييم الأداء المؤسسي', 'الجودة وتقييم الأداء'],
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
