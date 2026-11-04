import { STAFF_DATA, StaffMember } from './staffData';
import { BRANCH_REPORTS, DIVISION_LABELS, DIVISION_PROVINCES } from './branchReports';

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
        aliases: ['وحدة تقييم الأداء', 'وحدة الجودة وتقييم الأداء المؤسسي', 'الجودة وتقييم الأداء', 'تقييم الأداء', 'performance', 'وحدة الجودة', 'الجودة'],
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
 * استخراج معرف الشعبة الموحد (admin, logistics, tankers, private_transport, central, southern, middle_euphrates, western, performance, director_office)
 */
export function getDepartmentId(deptNameOrId: string): string {
    if (!deptNameOrId) return '';
    const clean = deptNameOrId.trim().toLowerCase();
    const cleanUnder = clean.replace(/-/g, '_');
    for (const d of OFFICIAL_DEPARTMENTS) {
        if (
            d.id.toLowerCase() === cleanUnder ||
            d.name.toLowerCase() === clean ||
            d.aliases.some(alias => alias.toLowerCase() === clean || clean.includes(alias.toLowerCase()))
        ) {
            return d.id;
        }
    }
    return cleanUnder;
}

/**
 * توحيد اسم الشعبة / القسم
 */
export function normalizeDepartmentName(deptName: string): string {
    if (!deptName) return '';
    const clean = deptName.trim().toLowerCase();
    const cleanUnder = clean.replace(/-/g, '_');
    for (const d of OFFICIAL_DEPARTMENTS) {
        if (
            d.id.toLowerCase() === cleanUnder ||
            d.name.toLowerCase() === clean ||
            d.aliases.some(alias => alias.toLowerCase() === clean || clean.includes(alias.toLowerCase()))
        ) {
            return d.name;
        }
    }
    return deptName.trim();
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
export function getStaffForDepartment(deptName: string): any[] {
    const norm = normalizeDepartmentName(deptName);
    if (typeof window !== 'undefined') {
        try {
            const cached = localStorage.getItem('opdc_staff_cache_v4');
            if (cached) {
                const parsed = JSON.parse(cached);
                const list = Array.isArray(parsed) ? parsed : parsed?.users;
                if (Array.isArray(list) && list.length >= 70) {
                    const filtered = list.filter(s => {
                        const sDept = normalizeDepartmentName(s.department || '');
                        const st = s.employmentStatus;
                        const isActive = s.isActive !== false && st !== 'متقاعد' && st !== 'منقول' && st !== 'منفصل' && st !== 'مستقيل' && st !== 'مفصول' && st !== 'إنهاء خدمة';
                        return isActive && (sDept === norm || sDept.includes(norm) || norm.includes(sDept));
                    });
                    if (filtered.length > 0) return filtered;
                }
            }
        } catch {}
    }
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
        department: 'وحدة الجودة وتقييم الأداء المؤسسي',
        head: 'بدون مسؤول',
        deputy: 'وكيل مسؤول الوحدة',
        headTitle: 'مسؤول وحدة الجودة وتقييم الأداء المؤسسي'
    },
    {
        id: 'director_office',
        department: 'مكتب مدير القسم',
        head: 'علي صباح حسن',
        deputy: 'معاون مدير القسم',
        headTitle: 'مدير قسم التنسيق والمتابعة المركزي'
    }
];

/**
 * تحديد مسمى رئاسة التشكيل (مسؤول الشعبة / مسؤول الوحدة / مدير القسم)
 */
export function getDivisionHeadTitle(departmentIdOrName: string): string {
    if (!departmentIdOrName) return 'مسؤول الشعبة';
    const norm = normalizeDepartmentName(departmentIdOrName);
    if (departmentIdOrName === 'director_office' || norm.includes('مكتب مدير') || norm.includes('مكتب المدير')) {
        return 'مدير القسم';
    }
    if (norm.includes('وحدة') || departmentIdOrName === 'performance' || departmentIdOrName === 'office_unit' || departmentIdOrName === 'office-unit') {
        return 'مسؤول الوحدة';
    }
    return 'مسؤول الشعبة';
}

/**
 * التحقق الذاتي من انتماء الموظف لتشكيل محدد (دون أي تبعيات دائرية)
 */
function matchesFormation(text: string, targetId: string): boolean {
    if (!text || !targetId) return false;
    const norm = text.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase().trim();
    switch (targetId) {
        case 'admin':
            return norm.includes('اداره') || norm.includes('ادارة') || norm.includes('حاسب') || norm.includes('بصم') || norm.includes('ذاتي') || norm.includes('ارشيف') || norm.includes('اضابير') || norm.includes('شؤون') || norm.includes('خدمات');
        case 'logistics':
            return norm.includes('لوجست') || norm.includes('ميدان') || norm.includes('منظوم') || norm.includes('صيان') || norm.includes('كهربا');
        case 'tankers':
            return norm.includes('حوض') || norm.includes('عداد') || norm.includes('تفريغ') || norm.includes('سائق') || norm.includes('سواق');
        case 'private_transport':
            return norm.includes('نقل') || norm.includes('اهل') || norm.includes('أهل') || norm.includes('خاص') || norm.includes('عقود');
        case 'central':
            return norm.includes('متابعه مركزيه') || norm.includes('متابعة مركزية') || norm.includes('المركزية') || norm.includes('المركزيه') || norm.includes('مقر الشركه') || norm.includes('مقر الشركة') || norm.includes('بغداد') || (norm.includes('مركز') && !norm.includes('الجنوب') && !norm.includes('الغرب') && !norm.includes('الفرات'));
        case 'southern':
            return norm.includes('جنوب') || norm.includes('بصر') || norm.includes('ميسان') || norm.includes('ذي قار') || norm.includes('ناصر');
        case 'middle_euphrates':
            return norm.includes('فرات') || norm.includes('بابل') || norm.includes('كربل') || norm.includes('نجف') || norm.includes('ديوان') || norm.includes('مثنى') || norm.includes('سماو');
        case 'western':
            return norm.includes('غرب') || norm.includes('انبار') || norm.includes('أنبار') || norm.includes('نينوى') || norm.includes('موصل') || norm.includes('صلاح الدين') || norm.includes('كركوك') || norm.includes('ديالى');
        case 'performance':
            return norm.includes('جود') || norm.includes('تقييم') || norm.includes('اداء') || norm.includes('أداء') || norm.includes('تخطيط') || norm.includes('احصاء') || norm.includes('إحصاء') || norm.includes('ملاك');
        case 'director_office':
            return norm.includes('مكتب') || norm.includes('مدير') || norm.includes('سكرت');
        default:
            return norm.includes(targetId);
    }
}

/**
 * استرجاع المسؤول الفعلي للشعبة أو الوحدة متزامناً لحظياً مع جدول الملاك
 * يستبعد تلقائياً أي موظف منقول ويحدد المسؤول الفعلي المباشر
 */
export function resolveDynamicDivisionHead(
    departmentIdOrName: string,
    staffList?: any[]
): { headName: string; headTitle: string } {
    const headTitle = getDivisionHeadTitle(departmentIdOrName);
    if (!departmentIdOrName) {
        return { headName: 'مسؤول التشكيل', headTitle };
    }

    const normTarget = normalizeDepartmentName(departmentIdOrName);
    const targetDeptId = getDepartmentId(departmentIdOrName);

    // إذا لم تُمرر قائمة الموظفين، نحاول قراءتها من كاش ملاك وحدة الجودة المحدث أو STAFF_DATA
    let effectiveStaffList = staffList;
    if ((!effectiveStaffList || !Array.isArray(effectiveStaffList) || effectiveStaffList.length === 0) && typeof window !== 'undefined') {
        try {
            const cached = localStorage.getItem('opdc_staff_cache_v6') || localStorage.getItem('opdc_quality_roster_cache');
            if (cached) {
                const parsed = JSON.parse(cached);
                const list = Array.isArray(parsed) ? parsed : parsed?.users;
                if (Array.isArray(list) && list.length > 0) {
                    effectiveStaffList = list;
                }
            }
        } catch (_) {}
    }
    if (!effectiveStaffList || !Array.isArray(effectiveStaffList) || effectiveStaffList.length === 0) {
        effectiveStaffList = STAFF_DATA;
    }

    // 1. إذا توفرت قائمة الموظفين (من جدول ملاك وحدة الجودة أو users_login)
    if (effectiveStaffList && Array.isArray(effectiveStaffList) && effectiveStaffList.length > 0) {
        // فلترة أعضاء هذا التشكيل الحصريين المستمرين فقط دون مطابقة السلاسل الفارغة
        const activeMembers = effectiveStaffList.filter((s: any) => {
            if (!s) return false;
            // استبعاد الموظفين المنقولين أو المتوفين أو المتقاعدين
            if (s.isTransferred === true || s.isActive === false || s.status === 'transferred' || s.status === 'inactive' || s.status === 'retired') return false;
            const empSt = String(s.employmentStatus || '').trim();
            if (empSt === 'منقول' || empSt === 'متقاعد' || empSt === 'منفصل' || empSt === 'مستقيل') return false;
            const note = String(s.notes || s.transferNote || s.jobStatus || s.position || '').toLowerCase();
            if (note.includes('منقول') || note.includes('نقل خارج') || note.includes('انفكاك') || note.includes('سابق')) return false;

            const sDept = String(s.department || s.division || s.workplace || '').trim();
            const sUnit = String(s.unit || '').trim();

            if (targetDeptId && matchesFormation(sDept, targetDeptId)) return true;
            if (targetDeptId && sUnit && matchesFormation(sUnit, targetDeptId)) return true;

            const normDept = normalizeDepartmentName(sDept);
            const normUnit = sUnit ? normalizeDepartmentName(sUnit) : '';

            if (normDept && (normDept === normTarget || normDept.includes(normTarget) || normTarget.includes(normDept))) return true;
            if (normUnit && (normUnit === normTarget || normUnit.includes(normTarget) || normTarget.includes(normUnit))) return true;

            return false;
        });

        if (activeMembers.length > 0) {
            // البحث عن موظف يحمل مسمى صريح لمسؤول الشعبة أو مسؤول الوحدة في جدول الملاك
            const explicitLeader = activeMembers.find((s: any) => {
                const pos = String(s.position || '').trim();
                const title = String(s.jobTitle || '').trim();
                const role = String(s.role || '').toLowerCase().trim();

                if (headTitle === 'مسؤول الوحدة' || targetDeptId === 'performance') {
                    // لمسؤول الوحدة: يجب أن يكون المسمى صريحاً كمسؤول وحدة في جدول الملاك (وليس مجرد عنوان وظيفي مدير)
                    return (
                        role === 'unit_manager' ||
                        role === 'branch_manager' ||
                        pos.includes('مسؤول وحدة') ||
                        pos.includes('مسؤول الوحدة') ||
                        title.includes('مسؤول وحدة') ||
                        title.includes('مسؤول الوحدة')
                    );
                }

                // لمسؤول الشعبة: استبعاد وكيل مسؤول الشعبة والمعاونين ومسؤولي الوحدات الفرعية
                if (role === 'deputy_branch_manager' || role === 'deputy_unit_manager' || pos.includes('وكيل مسؤول') || pos.includes('معاون')) {
                    return false;
                }

                // لمسؤول الشعبة: مسؤول شعبة معتمد في جدول الملاك
                return (
                    role === 'branch_manager' ||
                    role === 'division_head' ||
                    pos.includes('مسؤول شعبة') ||
                    pos.includes('مسؤول الشعبة') ||
                    (pos.startsWith('مسؤول') && !pos.includes('وحدة') && !pos.includes('قسم'))
                );
            });

            if (explicitLeader) {
                const cleanName = String(explicitLeader.name || explicitLeader.fullName || '').trim();
                if (cleanName) {
                    return { headName: cleanName, headTitle };
                }
            }

            // إذا كان التشكيل وحدة الجودة وتقييم الأداء ولا يوجد موظف بصفة مسؤول وحدة في جدول الملاك
            if (targetDeptId === 'performance' || normTarget.includes('تقييم الأداء') || normTarget.includes('الجودة')) {
                return { headName: 'بدون مسؤول', headTitle };
            }

            // فحص ما إذا كان الاسم الافتراضي المعتمد للشعبة ما زال ضمن الكادر الفعلي المستمر
            const staticHead = getRawStaticDivisionHead(departmentIdOrName);
            if (staticHead && staticHead !== 'بدون مسؤول') {
                const isStaticStillInUnit = activeMembers.some((s: any) => {
                    const sName = String(s.name || s.fullName || '').trim();
                    return sName && (sName === staticHead || sName.includes(staticHead) || staticHead.includes(sName));
                });

                if (isStaticStillInUnit) {
                    return { headName: staticHead, headTitle };
                }
            }
        }
    }

    // الاعتماد على الاسم المعتمد الافتراضي في حال لم يُحمّل الكادر بعد
    const defaultStatic = getRawStaticDivisionHead(departmentIdOrName);
    return {
        headName: defaultStatic || (targetDeptId === 'performance' ? 'بدون مسؤول' : 'مسؤول الشعبة'),
        headTitle
    };
}

/**
 * الحصول على الاسم الثابت التاريخي غير الديناميكي
 */
function getRawStaticDivisionHead(departmentIdOrName: string): string {
    if (!departmentIdOrName) return 'مسؤول الشعبة';
    const norm = normalizeDepartmentName(departmentIdOrName);
    const id = departmentIdOrName.toLowerCase().trim().replace(/-/g, '_');
    const found = DIVISION_HEADS.find(d => 
        d.id.toLowerCase() === id ||
        d.id.toLowerCase().replace(/_/g, '-') === departmentIdOrName.toLowerCase().trim() ||
        normalizeDepartmentName(d.department) === norm ||
        d.department.includes(norm) ||
        norm.includes(d.department)
    );
    if (found && found.head) {
        return found.head;
    }
    return getDivisionHeadTitle(departmentIdOrName);
}

/**
 * استرجاع الاسم الرسمي لمسؤول الشعبة أو التشكيل بناءً على المعرف أو الاسم مع دعم تزامن الكادر
 */
export function getOfficialDivisionHead(departmentIdOrName: string, staffList?: any[]): string {
    return resolveDynamicDivisionHead(departmentIdOrName, staffList).headName;
}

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
 * فحص صلاحية المبرمج (مدير النظام والمطور حصراً - حيدر رحمن خليف)
 * يُستخدم للعمليات الحساسة والاستثنائية مثل حذف كتب البريد وإدارة الحسابات
 */
export function isProgrammerRole(userOrRole?: any): boolean {
    if (!userOrRole) return false;

    if (typeof userOrRole === 'string') {
        const r = userOrRole.toLowerCase().trim();
        if (r.includes('hadi') || r.includes('hassan') || r.includes('هادي') || r.includes('حسن')) return false;
        return (
            r === 'admin' ||
            r === 'programmer' ||
            r === 'developer' ||
            r === 'مبرمج' ||
            r === 'المبرمج' ||
            r === 'haider' ||
            r === 'haider_rahman' ||
            r === 'haider.rahman' ||
            r.includes('حيدر رحمن')
        );
    }

    const role = String(userOrRole.role || '').toLowerCase().trim();
    const username = String(userOrRole.username || '').toLowerCase().trim();
    const email = String(userOrRole.email || '').toLowerCase().trim();
    const name = String(userOrRole.name || userOrRole.displayName || '').toLowerCase().trim();
    const id = String(userOrRole.id || userOrRole.uid || userOrRole.officialId || '').toLowerCase().trim();

    // استثناء صريح لأي موظف آخر يحمل اسم حيدر (مثل حيدر هادي طعمه أو حيدر حسن محمد)
    if (
        username.includes('hadi') ||
        username.includes('hassan') ||
        email.includes('hadi') ||
        email.includes('hassan') ||
        id.includes('hadi') ||
        id.includes('hassan') ||
        name.includes('حيدر هادي') ||
        name.includes('حيدر حسن')
    ) {
        return false;
    }

    // إذا كان الاسم معلوماً وليس حيدر رحمن أو حساب النظام الرسمي، لا يعتبر مبرمجاً
    if (
        name &&
        !name.includes('حيدر رحمن') &&
        !name.includes('مدير النظام') &&
        !name.includes('المبرمج') &&
        name !== 'admin' &&
        name !== 'programmer' &&
        name !== 'haider'
    ) {
        return false;
    }

    return (
        role === 'admin' ||
        role === 'programmer' ||
        role === 'developer' ||
        role === 'مبرمج' ||
        role === 'المبرمج' ||
        username === 'admin' ||
        username === 'programmer' ||
        username === 'haider' ||
        username === 'haider_rahman' ||
        username === 'haider.rahman' ||
        email === 'admin@opdc.local' ||
        email === 'programmer@opdc.local' ||
        email === 'haider@opdc.local' ||
        email === 'haider_rahman@opdc.local' ||
        email === 'haider.rahman@opdc.local' ||
        email === 'haider.opdc@gmail.com' ||
        name.includes('حيدر رحمن') ||
        id === 'haider_rahman' ||
        id === 'haider'
    );
}

/**
 * فحص القيادة العليا للقسم (المبرمج حيدر رحمن خليف + مدير القسم علي صباح حسن حصراً)
 */
export function isTopDepartmentLeadership(userOrRole?: any): boolean {
    if (!userOrRole) return false;
    if (isProgrammerRole(userOrRole)) return true;
    const role = typeof userOrRole === 'string'
        ? userOrRole.toLowerCase().trim()
        : String(userOrRole.role || '').toLowerCase().trim();
    return role === 'department_manager' || role === 'director' || role === 'مدير قسم' || role === 'مدير القسم';
}

/**
 * فحص ما إذا كان المستخدم مسؤولاً أو وكيلاً للشعبة المحددة حصراً (أو من الإدارة العليا للقسم)
 */
export function isDivisionSupervisory(user: any, targetDivisionNameOrKey?: string): boolean {
    if (!user) return false;
    if (isTopDepartmentLeadership(user)) return true;

    const role = String(user.role || '').toLowerCase().trim();
    const perms = user.permissions || {};

    // إذا مُنح صلاحية إشرافية صريحة في جدول الصلاحيات
    if (perms['staff_mail'] === 'view' || perms['staff_mail'] === 'edit' || perms['staff_evaluations'] === 'view' || perms['staff_evaluations'] === 'edit') {
        if (!targetDivisionNameOrKey) return true;
        const userDept = String(user.department || user.workplace || '').trim();
        if (!userDept || isSameDepartment(userDept, targetDivisionNameOrKey)) return true;
    }

    const branchSupervisorRoles = [
        'branch_manager',
        'deputy_branch_manager',
        'deputy_manager_1',
        'deputy_manager_2',
        'مسؤول شعبة',
        'مسؤول الشعبة',
        'وكيل مسؤول شعبة',
        'وكيل شعبة'
    ];
    if (!branchSupervisorRoles.includes(role)) return false;

    if (!targetDivisionNameOrKey) return true;
    const userDept = String(user.department || user.workplace || '').trim();
    if (!userDept) return false;
    return isSameDepartment(userDept, targetDivisionNameOrKey);
}

/**
 * فحص ما إذا كان المستخدم مسؤول الشعبة الفعلي (وليس مجرد موظف أو مسؤول وحدة) للشعبة المحددة
 */
export function isDivisionBranchManager(user: any, targetDivisionNameOrKey: string): boolean {
    if (!user) return false;
    if (isTopDepartmentLeadership(user)) return true;
    const role = String(user.role || '').toLowerCase().trim();
    if (!['branch_manager', 'deputy_manager_1', 'deputy_manager_2', 'مسؤول شعبة', 'مسؤول الشعبة'].includes(role)) {
        return false;
    }
    const userDept = String(user.department || user.workplace || '').trim();
    if (!userDept) return false;
    return isSameDepartment(userDept, targetDivisionNameOrKey);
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
    staffTitle: string; // موظفي الشعبة / موظفي الوحدة / موظفي المكتب / موظفي القسم
    teamTitle: string;  // كادر الشعبة / كادر الوحدة / كادر المكتب / كادر القسم
} {
    const kind = getEntityKind(departmentName);
    switch (kind) {
        case 'unit':
            return {
                the: 'الوحدة',
                your: 'وحدتكم',
                toYour: 'إلى وحدتكم',
                headTitle: 'مسؤول الوحدة',
                staffTitle: 'موظفي الوحدة',
                teamTitle: 'كادر الوحدة'
            };
        case 'office':
            return {
                the: 'المكتب',
                your: 'مكتبكم',
                toYour: 'إلى مكتبكم',
                headTitle: 'مدير المكتب',
                staffTitle: 'موظفي المكتب',
                teamTitle: 'كادر المكتب'
            };
        case 'department':
            return {
                the: 'القسم',
                your: 'إدارتكم',
                toYour: 'إلى إدارة القسم',
                headTitle: 'مدير القسم',
                staffTitle: 'موظفي القسم',
                teamTitle: 'كادر القسم'
            };
        default:
            return {
                the: 'الشعبة',
                your: 'شعبتكم',
                toYour: 'إلى شعبتكم',
                headTitle: 'مسؤول الشعبة',
                staffTitle: 'موظفي الشعبة',
                teamTitle: 'كادر الشعبة'
            };
    }
}

/**
 * قائمة الجهات والهيآت والأقسام الخارجية التابعة للشركة (خارج قسم التنسيق والمتابعة المركزي)
 */
export const EXTERNAL_COMPANY_ENTITIES: { name: string; aliases: string[] }[] = [
    { name: 'هيأة التفتيش', aliases: ['هيأة التفتيش', 'هيئة التفتيش', 'الهيأة التفتيشية', 'قسم التفتيش', 'التفتيش'] },
    { name: 'هيأة الدراسات', aliases: ['هيأة الدراسات', 'هيئة الدراسات', 'الدراسات والتخطيط', 'هيأة دراسات'] },
    { name: 'هيأة المواد', aliases: ['هيأة المواد', 'هيئة المواد', 'إدارة المواد', 'هيأة مواد'] },
    { name: 'قسم الاعلام المركزي', aliases: ['قسم الاعلام المركزي', 'قسم الإعلام المركزي', 'قسم الاعلام', 'قسم الإعلام', 'الاعلام المركزي', 'الإعلام المركزي'] },
    { name: 'هيأة التجهيز', aliases: ['هيأة التجهيز', 'هيئة التجهيز', 'هيأة تجهيز'] },
    { name: 'هيأة الشؤون القانونية', aliases: ['هيأة الشؤون القانونية', 'هيئة الشؤون القانونية', 'الشؤون القانونية', 'الهيأة القانونية', 'القانونية'] },
    { name: 'هيأة الشؤون المالية', aliases: ['هيأة الشؤون المالية', 'هيئة الشؤون المالية', 'الشؤون المالية', 'الهيأة المالية', 'المالية'] },
    { name: 'هيأة ادارة وتنمية الموارد البشرية', aliases: ['هيأة ادارة وتنمية الموارد البشرية', 'هيئة ادارة وتنمية الموارد البشرية', 'تنمية الموارد البشرية', 'الموارد البشرية', 'ادارة وتنمية الموارد البشرية', 'تنمية البشرية'] },
    { name: 'هيأة العمليات', aliases: ['هيأة العمليات', 'هيئة العمليات', 'إدارة العمليات', 'العمليات'] },
    { name: 'هيأة توزيع بغداد', aliases: ['هيأة توزيع بغداد', 'هيئة توزيع بغداد', 'توزيع بغداد', 'فرع بغداد'] },
    { name: 'قسم البحوث المركزي', aliases: ['قسم البحوث المركزي', 'قسم البحوث', 'البحوث المركزية'] },
    { name: 'قسم البيئة المركزي', aliases: ['قسم البيئة المركزي', 'قسم البيئة', 'البيئة المركزية'] },
    { name: 'قسم الخدمات المركزية', aliases: ['قسم الخدمات المركزية', 'قسم الخدمات', 'الخدمات المركزية'] },
    { name: 'قسم المطابقة المركزي', aliases: ['قسم المطابقة المركزي', 'قسم المطابقة', 'المطابقة المركزية'] },
    { name: 'مكتب المدير العام', aliases: ['مكتب المدير العام', 'إدارة المدير العام'] },
    { name: 'مكتب المعاون الاول', aliases: ['مكتب المعاون الاول', 'مكتب المعاون الأول', 'المعاون الأول للشركة', 'المعاون الاول للشركة'] },
    { name: 'مكتب المعاون الثاني', aliases: ['مكتب المعاون الثاني', 'المعاون الثاني للشركة'] },
    { name: 'فرع البصرة', aliases: ['فرع البصرة', 'البصرة', 'توزيع البصرة'] },
    { name: 'فرع نينوى', aliases: ['فرع نينوى', 'نينوى', 'توزيع نينوى'] },
    { name: 'فرع كركوك', aliases: ['فرع كركوك', 'كركوك', 'توزيع كركوك'] },
    { name: 'فرع ميسان', aliases: ['فرع ميسان', 'ميسان', 'توزيع ميسان'] },
    { name: 'فرع ذي قار', aliases: ['فرع ذي قار', 'ذي قار', 'توزيع ذي قار'] },
    { name: 'فرع واسط', aliases: ['فرع واسط', 'واسط', 'توزيع واسط'] },
    { name: 'فرع كربلاء المقدسة', aliases: ['فرع كربلاء المقدسة', 'فرع كربلاء', 'كربلاء المقدسة', 'كربلاء'] },
    { name: 'فرع النجف الأشرف', aliases: ['فرع النجف الأشرف', 'فرع النجف', 'النجف الأشرف', 'النجف'] },
    { name: 'فرع بابل', aliases: ['فرع بابل', 'بابل', 'توزيع بابل'] },
    { name: 'فرع الديوانية', aliases: ['فرع الديوانية', 'الديوانية', 'توزيع الديوانية'] },
    { name: 'فرع الأنبار', aliases: ['فرع الأنبار', 'الأنبار', 'توزيع الأنبار'] },
    { name: 'فرع صلاح الدين', aliases: ['فرع صلاح الدين', 'صلاح الدين', 'توزيع صلاح الدين'] },
    { name: 'فرع ديالى', aliases: ['فرع ديالى', 'ديالى', 'توزيع ديالى'] },
    { name: 'فرع المثنى', aliases: ['فرع المثنى', 'المثنى', 'توزيع المثنى'] },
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
 * قائمة شعب قسم التنسيق والمتابعة المركزي الرسمية فقط (Internal Official Divisions)
 */
export const OFFICIAL_COORDINATION_DIVISIONS = [
    'شعبة المتابعة اللوجستية',
    'شعبة الإدارة والحاسبة',
    'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
    'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
    'شعبة متابعة المنطقة الجنوبية وفرع واسط',
    'شعبة متابعة فروع الفرات الأوسط',
    'شعبة متابعة الحوضيات',
    'شعبة متابعة النقل الأهلي',
    'وحدة الجودة وتقييم الأداء المؤسسي',
    'مكتب مدير القسم'
] as const;

/**
 * الهيآت والأقسام المركزية بمقر الشركة
 */
export const EXTERNAL_HEADQUARTERS_COMMISSIONS = [
    // --- هيآت مقر الشركة ---
    'هيأة التفتيش',
    'الهيأة القانونية',
    'هيأة العمليات',
    'هيأة العمليات وتنسيق التجهيز',
    'هيأة توزيع بغداد',
    'هيأة التجهيز',
    'هيأة التجهيز والنقل',
    'هيأة المواد والمستودعات',
    'هيأة المواد',
    'هيأة الشؤون المالية',
    'الهيأة المالية',
    'هيأة التدقيق والرقابة الداخلية',
    'هيأة الدراسات والبحوث',
    'هيأة الدراسات والتخطيط والمتابعة',
    'هيأة الصحة والسلامة والبيئة (HSE)',
    'هيأة المشاريع والهندسة',
    'الهيأة الهندسية',
    'هيأة تقنية المعلومات والحاسبة',
    'هيأة إدارة وتنمية الموارد البشرية',
    'هيأة النقل',

    // --- الأقسام المركزية بمقر الشركة ---
    'قسم التخطيط والمتابعة المركزي',
    'قسم العلاقات والإعلام المركزي',
    'قسم التصاريح الأمنية',
    'قسم إدارة الموارد البشرية (شؤون الموظفين)',
    'قسم السلامة والإطفاء المركزي',
    'قسم البيئة المركزي',
    'قسم الخدمات المركزية',
    'قسم الفحص الهندسي والسيطرة النوعية المركزي',
    'قسم المطابقة والتسوية المركزية',
    'قسم تقنية المعلومات والاتصالات',
    'قسم البحوث والتطوير المركزي',
    'قسم التدقيق والرقابة الداخلية',
    'شؤون المواطنين والاستعلامات',
    'قسم الحسابات المركزية',
    'قسم شؤون الغاز',

    // --- مكاتب الإدارة العليا ومقر الشركة ---
    'مقر الشركة (عام)',
    'مكتب السيد المدير العام',
    'مكتب السيد معاون المدير العام (الفني)',
    'مكتب السيد معاون المدير العام (الإداري والمالي)',
    'أمانة سر مجلس الإدارة'
];

/**
 * الفروع التوزيعية للشركة (فروع المحافظات)
 * ملاحظة: فرع بغداد هو نفسه هيأة توزيع بغداد
 */
export const EXTERNAL_PROVINCIAL_BRANCHES = [
    'فرع البصرة',
    'فرع ميسان',
    'فرع ذي قار',
    'فرع واسط',
    'فرع بابل',
    'فرع النجف الأشرف',
    'فرع كربلاء المقدسة',
    'فرع الديوانية',
    'فرع المثنى',
    'فرع الأنبار',
    'فرع نينوى',
    'فرع كركوك',
    'فرع صلاح الدين',
    'فرع ديالى',
    'هيأة توزيع بغداد'
];

/**
 * الهيئات والأقسام المركزية والفروع التوزيعية في الشركة (القائمة الموحدة)
 */
export const EXTERNAL_CENTRAL_AND_BRANCH_ENTITIES = [
    // الفروع التوزيعية
    'هيأة توزيع بغداد',
    'فرع البصرة',
    'فرع ميسان',
    'فرع ذي قار',
    'فرع واسط',
    'فرع بابل',
    'فرع النجف الأشرف',
    'فرع كربلاء المقدسة',
    'فرع الديوانية',
    'فرع المثنى',
    'فرع الأنبار',
    'فرع نينوى',
    'فرع كركوك',
    'فرع صلاح الدين',
    'فرع ديالى',

    // الهيآت المركزية بمقر الشركة
    'هيأة التفتيش',
    'الهيأة القانونية',
    'هيأة العمليات',
    'هيأة العمليات وتنسيق التجهيز',
    'هيأة التجهيز',
    'هيأة التجهيز والنقل',
    'هيأة المواد والمستودعات',
    'هيأة المواد',
    'هيأة الشؤون المالية',
    'الهيأة المالية',
    'هيأة التدقيق والرقابة الداخلية',
    'هيأة الدراسات والبحوث',
    'هيأة الدراسات والتخطيط والمتابعة',
    'هيأة الصحة والسلامة والبيئة (HSE)',
    'هيأة المشاريع والهندسة',
    'الهيأة الهندسية',
    'هيأة تقنية المعلومات والحاسبة',
    'هيأة إدارة وتنمية الموارد البشرية',
    'هيأة النقل',

    // الأقسام المركزية بمقر الشركة
    'قسم التخطيط والمتابعة المركزي',
    'قسم العلاقات والإعلام المركزي',
    'قسم التصاريح الأمنية',
    'قسم إدارة الموارد البشرية (شؤون الموظفين)',
    'قسم السلامة والإطفاء المركزي',
    'قسم البيئة المركزي',
    'قسم الخدمات المركزية',
    'قسم الفحص الهندسي والسيطرة النوعية المركزي',
    'قسم المطابقة والتسوية المركزية',
    'قسم تقنية المعلومات والاتصالات',
    'قسم البحوث والتطوير المركزي',
    'قسم التدقيق والرقابة الداخلية',
    'شؤون المواطنين والاستعلامات',
    'قسم الحسابات المركزية',
    'قسم شؤون الغاز',

    // مكاتب الإدارة العليا ومقر الشركة
    'مقر الشركة (عام)',
    'مكتب السيد المدير العام',
    'مكتب السيد معاون المدير العام (الفني)',
    'مكتب السيد معاون المدير العام (الإداري والمالي)',
    'أمانة سر مجلس الإدارة'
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
    'وكيل مسؤول وحدة',
    'وكيل وحدة',
    'employee',
    'staff',
    'موظف',
    'منتسب',
    'عضو',
    'مستخدم'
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
    const clean = str.trim();
    const norm = normalizeEntityString(clean);

    // استبعاد فوري إذا كان النص يمثل هيأة خارجية أو فرعاً توزيعياً صريحاً (مثل هيأة توزيع بغداد، فرع واسط، هيأة التفتيش...)
    const isExplicitExternalEntity = 
        clean.startsWith('فرع ') ||
        (clean.startsWith('هيأة ') && !clean.includes('تنسيق')) ||
        (clean.startsWith('هيئة ') && !clean.includes('تنسيق')) ||
        EXTERNAL_HEADQUARTERS_COMMISSIONS.some(c => norm === normalizeEntityString(c)) ||
        EXTERNAL_PROVINCIAL_BRANCHES.some(b => norm === normalizeEntityString(b));

    // إذا كان الكيان فرعاً أو هيأة خارجية صريحة، ولا يحتوي على لفظ "شعبة" أو "قسم التنسيق"، فهو ليس قسماً داخلياً أبداً
    if (isExplicitExternalEntity && !clean.includes('شعبة') && !clean.includes('قسم التنسيق')) {
        return false;
    }

    // 1. فحص مباشر لقائمة شعب القسم الرسمية
    for (const d of OFFICIAL_COORDINATION_DIVISIONS) {
        const normD = normalizeEntityString(d);
        if (norm === normD || norm.includes(normD)) {
            return true;
        }
    }

    // 2. فحص قائمة التشكيلات الموسعة لقسم التنسيق
    for (const d of ALL_COORDINATION_DIVISIONS) {
        const normD = normalizeEntityString(d);
        if (norm === normD || norm.includes(normD)) {
            return true;
        }
    }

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
    if (coordKeywords.some(kw => norm.includes(kw))) {
        return true;
    }

    return false;
}

/**
 * الحصول على الشعبة الرسمية الدقيقة لموظف قسم التنسيق والمتابعة المركزي
 * يضمن إرجاع إحدى القيم العشر الرسمية المحددة في OFFICIAL_COORDINATION_DIVISIONS
 * ويمنع أي خلط أو اختيار افتراضي خاطئ مثل شعبة المتابعة اللوجستية
 */
export function getExactCoordinationDivision(dept?: any, workplace?: any, name?: string, username?: string): string {
    // 1. فحص مباشر مع سجل الملاك الرسمي STAFF_DATA بالاسم واسم المستخدم
    if (name || username) {
        const cleanName = normalizeEntityString(name);
        const cleanUser = String(username || '').toLowerCase().trim();
        const staff = STAFF_DATA.find(s => 
            (cleanName && normalizeEntityString(s.name) === cleanName) ||
            (cleanUser && s.id.toLowerCase() === cleanUser)
        );
        if (staff && staff.department) {
            const matchedStaffDept = matchSingleCoordinationDivision(staff.department);
            if (matchedStaffDept) return matchedStaffDept;
        }
    }

    // 2. فحص حقل department أولاً (لأنه الأكثر تحديداً)، ثم workplace
    const deptStr = Array.isArray(dept) ? dept.join(' ') : String(dept || '');
    const wpStr = Array.isArray(workplace) ? workplace.join(' ') : String(workplace || '');

    const fromDept = matchSingleCoordinationDivision(deptStr);
    if (fromDept) return fromDept;

    const fromWp = matchSingleCoordinationDivision(wpStr);
    if (fromWp) return fromWp;

    // 3. فحص النص المدمج
    const combined = `${deptStr} ${wpStr}`.trim();
    if (combined) {
        const fromCombined = matchSingleCoordinationDivision(combined);
        if (fromCombined) return fromCombined;
    }

    // القيمة الافتراضية إذا تعذر التحديد
    return OFFICIAL_COORDINATION_DIVISIONS[0];
}

/**
 * مطابقة نص الشعبة مع إحدى الشعب العشر الرسمية بدقة متناهية تشمل كافة المرادفات والمحافظات التابعة
 */
export function matchSingleCoordinationDivision(raw?: string): string | null {
    if (!raw) return null;
    const n = normalizeEntityString(raw);
    if (!n) return null;

    // 1. شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى
    if (
        n.includes('غربيه') || 
        n.includes('كركوك') || 
        n.includes('ديالي') || 
        n.includes('انبار') || 
        n.includes('نينوي') || 
        n.includes('صلاح الدين')
    ) {
        return 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى';
    }

    // 2. شعبة متابعة المنطقة الجنوبية وفرع واسط
    if (
        n.includes('جنوبيه') || 
        n.includes('واسط') || 
        n.includes('بصره') || 
        n.includes('ميسان') || 
        n.includes('ذي قار')
    ) {
        return 'شعبة متابعة المنطقة الجنوبية وفرع واسط';
    }

    // 3. شعبة متابعة فروع الفرات الأوسط
    if (
        n.includes('فرات') || 
        n.includes('اوسط') || 
        n.includes('بابل') || 
        n.includes('كربلاء') || 
        n.includes('نجف') || 
        n.includes('ديوانيه')
    ) {
        return 'شعبة متابعة فروع الفرات الأوسط';
    }

    // 4. شعبة متابعة الحوضيات
    if (
        n.includes('حوضيات') || 
        n.includes('حوضيه') || 
        n.includes('صهاريج') ||
        n.includes('وضع ورفع القيد')
    ) {
        return 'شعبة متابعة الحوضيات';
    }

    // 5. شعبة متابعة النقل الأهلي
    if (
        n.includes('نقل اهلي') || 
        n.includes('اهلي') || 
        n.includes('اهليه') ||
        n.includes('مواقع التحميل')
    ) {
        return 'شعبة متابعة النقل الأهلي';
    }

    // 6. وحدة الجودة وتقييم الأداء المؤسسي
    if (
        n.includes('جوده') || 
        n.includes('تقييم') || 
        n.includes('اداء مؤسسي')
    ) {
        return 'وحدة الجودة وتقييم الأداء المؤسسي';
    }

    // 7. مكتب مدير القسم
    if (
        n.includes('مكتب مدير') || 
        n.includes('مدير القسم') || 
        n.includes('اداره عليا')
    ) {
        return 'مكتب مدير القسم';
    }

    // 8. شعبة الإدارة والحاسبة
    if (
        n.includes('اداره وحاسبه') || 
        n.includes('حاسبه') || 
        n.includes('اوراق') || 
        n.includes('بصمه') || 
        n.includes('ارشيف') || 
        n.includes('ارشفه') || 
        n.includes('وارد') || 
        (n.includes('اداره') && !n.includes('نقل') && !n.includes('منع'))
    ) {
        return 'شعبة الإدارة والحاسبة';
    }

    // 9. شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد
    if (
        n.includes('متابعه مركزيه') || 
        n.includes('المتابعه المركزيه') || 
        (n.includes('مركزيه') && (n.includes('شعبه') || n.includes('قسم التنسيق'))) ||
        n.includes('مقر الشركه') || 
        (n.includes('توزيع بغداد') && (n.includes('شعبه') || n.includes('متابعه') || n.includes('وحده'))) ||
        n.includes('النقل الثقيل')
    ) {
        return 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد';
    }

    // 10. شعبة المتابعة اللوجستية
    if (
        n.includes('لوجستي') || 
        n.includes('لوجستيه') ||
        n.includes('لجان تحقيقيه')
    ) {
        return 'شعبة المتابعة اللوجستية';
    }

    // مطابقة مباشرة بالاسم الكامل
    for (const d of OFFICIAL_COORDINATION_DIVISIONS) {
        const normD = normalizeEntityString(d);
        if (n === normD || n.includes(normD) || normD.includes(n)) {
            return d;
        }
    }

    return null;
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
 * فحص ما إذا كان المستخدم يتبع جهة خارجية تابعة للشركة (هيأة خارجية أو فرع توزيعي)
 * قاعدة ذهبية: موظفو قسم التنسيق والمتابعة المركزي داخليون حصراً ولا يجوز نسبهم لفروع خارجية
 */
export function isExternalEntityUser(user: any): boolean {
    if (!user) return false;
    if (isProgrammerRole(user)) return false;

    // 1. إذا كان نوع الحساب محدداً بصراحة كداخلي أو خارجي
    if (user.accountType === 'internal') return false;
    if (user.accountType === 'external') return true;

    // 2. استبعاد كلي وفوري لأي دور قيادي أو إشرافي في قسم التنسيق
    const role = (user.role || '').toLowerCase().trim();
    if (COORDINATION_ROLES.some(r => role === r.toLowerCase() || role.includes(r.toLowerCase()))) {
        return false;
    }

    // 3. فحص الملاك الوظيفي الرسمي لقسم التنسيق والمتابعة
    const userName = (user.name || '').trim();
    const username = (user.username || '').toLowerCase().trim();
    const isStaff = STAFF_DATA.some(s => s.name === userName || s.id === username);
    if (isStaff && !user.isExternalEntity) {
        return false;
    }

    const deptStr = [
        user.department,
        Array.isArray(user.workplace) ? user.workplace.join(' ') : user.workplace
    ].filter(Boolean).map(s => String(s).trim()).join(' ');

    // إذا كان يتبع تشكيلات قسم التنسيق والمتابعة فهو كادر داخلي
    if (isCoordinationDepartment(deptStr)) {
        return false;
    }

    // 4. فحص مصفوفة الجهات الخارجية المخصصة أو جهة خارجية صريحة
    if (Array.isArray(user.externalEntities) && user.externalEntities.length > 0) {
        return true;
    }
    if (user.externalEntity && typeof user.externalEntity === 'string' && user.externalEntity.trim()) {
        if (!isCoordinationDepartment(user.externalEntity)) return true;
    }

    if (user.isExternalEntity === true || user.isExternal === true) {
        return true;
    }

    // 5. إذا كان مكان العمل فرعاً توزيعياً صريحاً (وليس شعبة)
    if (user.assignedBranch && !isCoordinationDepartment(user.department)) {
        return true;
    }

    return false;
}

export const isExternalInquiryUser = isExternalEntityUser;

/**
 * استخراج قائمة كافة الجهات الخارجية المخصصة للمستخدم الخارجي
 */
export function getUserExternalEntities(user: any): string[] {
    if (!user) return [];
    if (user.accountType === 'internal') return [];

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

    // 2. فحص الحقل المفرد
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

    // 3. فحص مكان العمل إذا لم تكن هناك جهات محددة بعد
    const deptStr = user.department || (Array.isArray(user.workplace) ? user.workplace.join(' ') : user.workplace);
    if (deptStr && typeof deptStr === 'string' && entities.length === 0 && !isCoordinationDepartment(deptStr)) {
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

export function extractBranchFromWorkplace(workplace?: string): string {
    if (!workplace) return '';
    const clean = String(workplace).trim();
    // إذا كان المسمى يتبع شعب قسم التنسيق والمتابعة، فهو ليس فرعاً خارجياً إطلاقاً!
    if (isCoordinationDepartment(clean) || clean.includes('شعبة') || clean.includes('قسم التنسيق') || clean.includes('وحدة الجودة')) {
        return '';
    }
    for (const b of PROVINCIAL_BRANCHES) {
        if (clean === `فرع ${b}` || clean === b || clean.startsWith(`فرع ${b}`)) {
            return b;
        }
    }
    return '';
}

/**
 * استخراج اسم الجهة الخارجية التي يتبع لها المستخدم
 */
export function getUserExternalEntity(user: any): string {
    if (!user) return '';
    // إذا كان الموظف داخلياً في قسم التنسيق صراحة، فليس له جهة خارجية
    if (user.accountType === 'internal') {
        return '';
    }
    if (!user.accountType && isCoordinationDepartment(user.department || user.workplace) && !user.isExternalEntity && !user.externalEntity) {
        return '';
    }

    const normalizeEntity = (ent: string): string => {
        if (!ent) return '';
        const trimmed = ent.trim();
        if (trimmed === 'فرع بغداد' || trimmed === 'فرع توزيع بغداد') return 'هيأة توزيع بغداد';
        return trimmed;
    };

    // 1. الأولوية المطلقة للاسم المحدد صراحة في externalEntity
    const rawEntity = user?.externalEntity ? String(user.externalEntity).trim() : '';
    if (rawEntity) {
        return normalizeEntity(rawEntity);
    }

    // 2. مصفوفة الجهات الخارجية
    if (Array.isArray(user?.externalEntities) && user.externalEntities.length > 0 && user.externalEntities[0]) {
        const ent0 = String(user.externalEntities[0]).trim();
        if (ent0) return normalizeEntity(ent0);
    }

    // 3. مكان العمل أو القسم للهيئات المركزية والجهات المخصصة أو أي حساب خارجي
    const wp = String(user?.workplace || '').trim();
    if (wp && !isCoordinationDepartment(wp)) return normalizeEntity(wp);
    const dp = String(user?.department || '').trim();
    if (dp && !isCoordinationDepartment(dp)) return normalizeEntity(dp);

    // 4. فرع توزيعي محدد فقط إذا كان نوع الحساب branch حصراً
    if (user.externalType === 'branch' && user?.assignedBranch && String(user.assignedBranch).trim()) {
        const cleanB = String(user.assignedBranch).trim().replace(/^فرع\s+/, '');
        if (cleanB === 'بغداد' || cleanB === 'توزيع بغداد') return 'هيأة توزيع بغداد';
        return `فرع ${cleanB}`;
    }

    // 5. مسار الاحتياط العام
    const list = getUserExternalEntities(user);
    if (list.length > 0) return normalizeEntity(list[0]);

    const wpFallback = String(user?.workplace || user?.department || '').trim();
    if (wpFallback && !isCoordinationDepartment(wpFallback)) {
        return normalizeEntity(wpFallback);
    }

    return '';
}

/**
 * فحص ما إذا كان المستخدم يتبع كادر قسم التنسيق والمتابعة المركزي
 */
export function isCoordinationStaff(user: any): boolean {
    if (!user) return false;
    if (user.accountType === 'internal') return true;
    if (user.accountType === 'external') return false;
    const role = (user.role || '').toLowerCase().trim();
    if (COORDINATION_ROLES.some(r => role === r.toLowerCase() || role.includes(r.toLowerCase()))) {
        return true;
    }
    return !isExternalEntityUser(user);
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

export interface ExternalPortalCard {
    id: string;
    title: string;
    category: string;
    desc: string;
    href: string;
    iconType: 'search' | 'southern' | 'middle' | 'western' | 'central' | 'transport' | 'tankers' | 'fuel' | 'committees' | 'generators';
    gradient: string;
    borderGlow: string;
    iconBg: string;
    badgeStyle: string;
    btnLabel: string;
    btnClass: string;
}

export const PROVINCIAL_BRANCHES = [
    'البصرة', 'ميسان', 'ذي قار', 'واسط', 'بغداد', 'بابل', 
    'النجف الأشرف', 'كربلاء المقدسة', 'الديوانية', 'المثنى', 
    'الأنبار', 'نينوى', 'كركوك', 'صلاح الدين', 'ديالى'
];

export interface DivisionBranchMapping {
    divisionKey: string;
    divisionId: string;
    divisionName: string;
    route: string;
    branches: string[];
    aliases: string[];
}

export const DIVISION_BRANCH_MAP: Record<string, DivisionBranchMapping> = {
    central: {
        divisionKey: 'central',
        divisionId: 'central',
        divisionName: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
        route: '/departments/central',
        branches: ['بغداد', 'هيأة توزيع بغداد', 'مقر الشركة', 'الهيئات والاقسام المركزية'],
        aliases: ['بغداد', 'توزيع بغداد', 'هيأة توزيع بغداد', 'مقر الشركة', 'مركزية', 'المركزية']
    },
    middle: {
        divisionKey: 'middle',
        divisionId: 'middle-euphrates',
        divisionName: 'شعبة متابعة فروع الفرات الأوسط',
        route: '/departments/middle-euphrates',
        branches: ['الديوانية', 'المثنى', 'كربلاء', 'النجف', 'بابل'],
        aliases: [
            'الديوانية', 'فرع الديوانية', 'القادسية',
            'المثنى', 'فرع المثنى', 'السماوة',
            'كربلاء', 'كربلاء المقدسة', 'فرع كربلاء', 'فرع كربلاء المقدسة',
            'النجف', 'النجف الاشرف', 'النجف الأشرف', 'فرع النجف', 'فرع النجف الاشرف',
            'بابل', 'فرع بابل', 'الحلة'
        ]
    },
    south: {
        divisionKey: 'south',
        divisionId: 'southern',
        divisionName: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
        route: '/departments/southern',
        branches: ['البصرة', 'ميسان', 'ذي قار', 'واسط'],
        aliases: [
            'البصرة', 'فرع البصرة',
            'ميسان', 'فرع ميسان', 'العمارة',
            'ذي قار', 'فرع ذي قار', 'الناصرية',
            'واسط', 'فرع واسط', 'الكوت'
        ]
    },
    western: {
        divisionKey: 'western',
        divisionId: 'western',
        divisionName: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
        route: '/departments/western',
        branches: ['ديالى', 'كركوك', 'الأنبار', 'صلاح الدين', 'نينوى', 'الموصل'],
        aliases: [
            'ديالى', 'فرع ديالى', 'بعقوبة',
            'كركوك', 'فرع كركوك',
            'الانبار', 'الأنبار', 'فرع الانبار', 'فرع الأنبار', 'الرمادي',
            'صلاح الدين', 'فرع صلاح الدين', 'تكريت',
            'نينوى', 'الموصل', 'فرع نينوى', 'فرع الموصل'
        ]
    },
    logistics: {
        divisionKey: 'logistics',
        divisionId: 'logistics',
        divisionName: 'شعبة المتابعة اللوجستية',
        route: '/departments/logistics',
        branches: ['كافة الفروع والهيئات'],
        aliases: []
    }
};

/**
 * جلب مفتاح الشعبة الموحد (e.g. 'central' | 'middle' | 'south' | 'western' | 'logistics')
 */
export function normalizeDivisionKey(keyOrId?: string): string {
    if (!keyOrId) return 'logistics';
    const k = keyOrId.toLowerCase().trim();
    if (k === 'middle' || k === 'middle-euphrates' || k === 'middle_euphrates' || k.includes('فرات')) return 'middle';
    if (k === 'south' || k === 'southern' || k.includes('جنوب')) return 'south';
    if (k === 'west' || k === 'western' || k.includes('غرب')) return 'western';
    if (k === 'central' || k.includes('مركز')) return 'central';
    return 'logistics';
}

/**
 * جلب فروع الشعبة المعنية
 */
export function getBranchesForDivisionScope(divisionKeyOrId?: string): string[] {
    const normKey = normalizeDivisionKey(divisionKeyOrId);
    return DIVISION_BRANCH_MAP[normKey]?.branches || [];
}

/**
 * فحص ما إذا كانت اللجنة تخص فروع الشعبة المحددة
 */
export function isCommitteeInDivision(committee: any, divisionKeyOrId?: string): boolean {
    if (!committee) return false;
    const normKey = normalizeDivisionKey(divisionKeyOrId);
    if (normKey === 'logistics' || normKey === 'all') return true;

    const divConfig = DIVISION_BRANCH_MAP[normKey];
    if (!divConfig) return true;

    const wp = String(committee.workplace || committee.entity || '').trim();
    const subj = String(committee.subject || committee.name || '').trim();
    const members = String(committee.headAndMembers || committee.headName || '').trim();
    const commDiv = String(committee.division || '').toLowerCase().trim();

    // 1. تطابق صريح مع حقل division المخزن في اللجنة
    if (commDiv === normKey || commDiv === divConfig.divisionId) return true;

    // 2. فحص مكان العمل والأعضاء والموضوع مع أسماء فروع الشعبة
    const textToScan = `${wp} ${members} ${subj}`.toLowerCase();
    const cleanWp = wp.replace(/^فرع\s+/, '').trim();

    // فحص مباشر مع قائمة الفروع
    for (const b of divConfig.branches) {
        const cleanB = b.replace(/^فرع\s+/, '').trim();
        if (wp === b || wp.includes(b) || cleanWp === cleanB) return true;
    }

    // فحص مع الأسماء والبدائل (Aliases)
    for (const alias of divConfig.aliases) {
        if (wp.includes(alias)) return true;
    }

    // إذا كان مكان العمل غير محدد ولكن مذكور في سطر رئيس اللجنة
    if (!wp || wp === '-' || wp === 'مقر العمل') {
        for (const alias of divConfig.aliases) {
            if (textToScan.includes(alias.toLowerCase())) return true;
        }
    }

    return false;
}

/**
 * استخراج مفتاح الشعبة التابع لها الفرع أو مكان العمل تلقائياً
 */
export function getDivisionKeyFromWorkplace(workplace?: string): string {
    if (!workplace) return 'central';
    const clean = workplace.replace(/^فرع\s+/, '').trim().toLowerCase();

    for (const [key, conf] of Object.entries(DIVISION_BRANCH_MAP)) {
        if (key === 'logistics') continue;
        for (const b of conf.branches) {
            const cleanB = b.replace(/^فرع\s+/, '').trim().toLowerCase();
            if (clean === cleanB || clean.includes(cleanB) || cleanB.includes(clean)) return key;
        }
        for (const alias of conf.aliases) {
            if (clean.includes(alias.toLowerCase())) return key;
        }
    }
    return 'central';
}

export function getDivisionForBranch(branchName: string): { divisionKey: string; route: string; label: string } {
    if (!branchName) return { divisionKey: 'south', route: '/departments/southern', label: 'شعبة متابعة المنطقة الجنوبية وفرع واسط' };
    const clean = branchName.replace(/^فرع\s+/, '').trim();
    for (const [div, provinces] of Object.entries(DIVISION_PROVINCES)) {
        if (provinces.some(p => p.includes(clean) || clean.includes(p))) {
            const routeMap: Record<string, string> = {
                south: '/departments/southern',
                central: '/departments/central',
                middle: '/departments/middle-euphrates',
                western: '/departments/western',
            };
            return {
                divisionKey: div,
                route: routeMap[div] || '/departments/southern',
                label: DIVISION_LABELS[div] || `شعبة ${div}`
            };
        }
    }
    return { divisionKey: 'south', route: '/departments/southern', label: DIVISION_LABELS['south'] || 'شعبة متابعة المنطقة الجنوبية وفرع واسط' };
}

export interface SupervisingDivisionInfo {
    divisionKey: 'south' | 'middle' | 'western' | 'central';
    divisionId: string;
    divisionName: string;
    route: string;
    permissionKey: string;
    branches: string[];
}

/**
 * تحديد الشعبة الرقابية المشرفة على الفرع أو الجهة الخارجية
 * مثال: فرع واسط أو البصرة -> شعبة متابعة المنطقة الجنوبية وفرع واسط
 */
export function getSupervisingDivision(entityOrBranchName?: string): SupervisingDivisionInfo {
    if (!entityOrBranchName) {
        return {
            divisionKey: 'central',
            divisionId: 'central',
            divisionName: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
            route: '/departments/central',
            permissionKey: 'central_follow_up',
            branches: ['هيأة توزيع بغداد', 'مقر الشركة', 'الهيئات والأقسام المركزية']
        };
    }

    const clean = String(entityOrBranchName)
        .replace(/^فرع\s+/, '')
        .replace(/^هيأة\s+/, '')
        .replace(/^هيئة\s+/, '')
        .replace(/^قسم\s+/, '')
        .trim()
        .toLowerCase();

    // 1. فحص فروع المنطقة الجنوبية وفرع واسط
    const southKeywords = ['واسط', 'كوت', 'بصرة', 'ميسان', 'عمارة', 'ذي قار', 'ناصرية'];
    if (southKeywords.some(k => clean.includes(k) || k.includes(clean))) {
        return {
            divisionKey: 'south',
            divisionId: 'southern',
            divisionName: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
            route: '/departments/southern',
            permissionKey: 'southern_follow_up',
            branches: ['واسط', 'البصرة', 'ميسان', 'ذي قار']
        };
    }

    // 2. فحص فروع الفرات الأوسط
    const middleKeywords = ['بابل', 'حلة', 'حله', 'ديوانية', 'قادسية', 'كربلاء', 'نجف', 'اشرف', 'أشرف', 'مثنى', 'سماوة'];
    if (middleKeywords.some(k => clean.includes(k) || k.includes(clean))) {
        return {
            divisionKey: 'middle',
            divisionId: 'middle-euphrates',
            divisionName: 'شعبة متابعة فروع الفرات الأوسط',
            route: '/departments/middle-euphrates',
            permissionKey: 'middle_euphrates_follow_up',
            branches: ['بابل', 'الديوانية', 'كربلاء', 'النجف', 'المثنى']
        };
    }

    // 3. فحص فروع المنطقة الغربية وفرعي كركوك وديالى
    const westernKeywords = ['كركوك', 'ديالى', 'بعقوبة', 'انبار', 'أنبار', 'رمادي', 'صلاح الدين', 'تكريت', 'نينوى', 'موصل'];
    if (westernKeywords.some(k => clean.includes(k) || k.includes(clean))) {
        return {
            divisionKey: 'western',
            divisionId: 'western',
            divisionName: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
            route: '/departments/western',
            permissionKey: 'western_follow_up',
            branches: ['كركوك', 'ديالى', 'الأنبار', 'صلاح الدين', 'نينوى']
        };
    }

    // 4. الشعبة المركزية لمقر الشركة وبغداد
    return {
        divisionKey: 'central',
        divisionId: 'central',
        divisionName: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
        route: '/departments/central',
        permissionKey: 'central_follow_up',
        branches: ['هيأة توزيع بغداد', 'مقر الشركة', 'الهيئات والأقسام المركزية']
    };
}

/**
 * استخراج البطاقات المتاحة للمستخدم الخارجي بناءً على الصلاحيات الممنوحة له (استعلامات، مواقف، تقارير، الخ)
 */
export function getExternalUserCards(user: any): ExternalPortalCard[] {
    if (!user) return [];
    const perms = user.permissions || {};
    const cards: ExternalPortalCard[] = [];

    const reportKey = user.assignedReportKey;
    const isBranchAccount = user.externalType === 'branch';
    const cleanBranch = isBranchAccount 
        ? (user.assignedBranch || extractBranchFromWorkplace(user.workplace || user.department) || '').replace(/^فرع\s+/, '').trim()
        : '';
    const divInfo = getDivisionForBranch(cleanBranch);

    // 1. أولوية عليا: إذا كانت الصفحة أو الموقف محدداً بصراحة (عزل تام وتخصيص دقيق للموقف المطلوب)
    if (reportKey && reportKey !== 'none') {
        if (reportKey === 'inquiries') {
            return [{
                id: 'inquiries',
                title: 'متابعة الاستعلامات',
                category: 'الاستعلامات والتنسيق',
                desc: 'تسجيل المراجعين، تدقيق الهويات، متابعة الإجراءات، وسجلات الدخول الخاصة بالجهة.',
                href: '/departments/central?tab=inquiries',
                iconType: 'search',
                gradient: 'from-indigo-500/10 via-purple-500/10 to-blue-500/10 hover:from-indigo-500/20 hover:via-purple-500/20 hover:to-blue-500/20',
                borderGlow: 'border-indigo-400/40 hover:border-indigo-500 shadow-xl hover:shadow-indigo-500/20',
                iconBg: 'bg-indigo-600 text-white shadow-indigo-600/30',
                badgeStyle: 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
                btnLabel: 'دخول لمتابعة الاستعلامات',
                btnClass: 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/30'
            }];
        }

        if (reportKey === 'minister') {
            const entityName = getUserExternalEntity(user) || 'الجهة التابعة للشركة';
            return [{
                id: 'minister_reports',
                title: 'تقارير السيد الوزير',
                category: 'شعبة المتابعة اللوجستية',
                desc: `إدخال ومتابعة وتدقيق تقارير السيد الوزير الخاصة بـ (${entityName}).`,
                href: '/departments/logistics?tab=minister',
                iconType: 'committees',
                gradient: 'from-blue-500/10 via-indigo-500/10 to-purple-500/10 hover:from-blue-500/20 hover:via-indigo-500/20 hover:to-purple-500/20',
                borderGlow: 'border-blue-400/40 hover:border-blue-500 shadow-xl hover:shadow-blue-500/20',
                iconBg: 'bg-blue-600 text-white shadow-blue-600/30',
                badgeStyle: 'bg-blue-500/20 text-blue-700 dark:text-blue-300 border-blue-500/30',
                btnLabel: 'دخول لتقارير السيد الوزير',
                btnClass: 'bg-blue-600 hover:bg-blue-500 shadow-blue-600/30'
            }];
        }

        if (reportKey === 'deputy') {
            const entityName = getUserExternalEntity(user) || 'الجهة التابعة للشركة';
            return [{
                id: 'deputy_reports',
                title: 'تقارير السيد وكيل الوزارة',
                category: 'شعبة المتابعة اللوجستية',
                desc: `إدخال ومتابعة وتدقيق تقارير السيد الوكيل الخاصة بـ (${entityName}).`,
                href: '/departments/logistics?tab=deputy',
                iconType: 'committees',
                gradient: 'from-fuchsia-500/10 via-pink-500/10 to-purple-500/10 hover:from-fuchsia-500/20 hover:via-pink-500/20 hover:to-purple-500/20',
                borderGlow: 'border-fuchsia-400/40 hover:border-fuchsia-500 shadow-xl hover:shadow-fuchsia-500/20',
                iconBg: 'bg-fuchsia-600 text-white shadow-fuchsia-600/30',
                badgeStyle: 'bg-fuchsia-500/20 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/30',
                btnLabel: 'دخول لتقارير السيد الوكيل',
                btnClass: 'bg-fuchsia-600 hover:bg-fuchsia-500 shadow-fuchsia-600/30'
            }];
        }

        if (reportKey === 'committees') {
            const entityName = getUserExternalEntity(user) || cleanBranch || 'الجهة التابعة للشركة';
            return [{
                id: 'logistics_committees',
                title: `موقف اللجان التحقيقية والدائمية (${entityName})`,
                category: 'شعبة المتابعة اللوجستية',
                desc: `إدخال ومتابعة وتحديث بيانات اللجان التحقيقية والدائمية والإدخالات الفرعية الخاصة بـ (${entityName}) وسحب تقارير Excel وPDF الشاملة.`,
                href: '/departments/logistics?tab=committees',
                iconType: 'committees',
                gradient: 'from-cyan-500/10 via-teal-500/10 to-blue-500/10 hover:from-cyan-500/20 hover:via-teal-500/20 hover:to-blue-500/20',
                borderGlow: 'border-cyan-400/40 hover:border-cyan-500 shadow-xl hover:shadow-cyan-500/20',
                iconBg: 'bg-cyan-600 text-white shadow-cyan-600/30',
                badgeStyle: 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
                btnLabel: `دخول لموقف لجان (${entityName})`,
                btnClass: 'bg-cyan-600 hover:bg-cyan-500 shadow-cyan-600/30'
            }];
        }

        if (reportKey === 'generators') {
            return [{
                id: 'generators_reports',
                title: `موقف المولدات السكنية${cleanBranch ? ` - فرع ${cleanBranch}` : ''}`,
                category: 'شعبة المتابعة اللوجستية',
                desc: `إدخال وتحديث الموقف الشهري للمولدات السكنية والكميات المجهزة${cleanBranch ? ` لفرع ${cleanBranch}` : ''}.`,
                href: '/departments/logistics?tab=generators',
                iconType: 'committees',
                gradient: 'from-amber-500/10 via-yellow-500/10 to-orange-500/10 hover:from-amber-500/20 hover:via-yellow-500/20 hover:to-orange-500/20',
                borderGlow: 'border-amber-400/40 hover:border-amber-500 shadow-xl hover:shadow-amber-500/20',
                iconBg: 'bg-amber-600 text-white shadow-amber-600/30',
                badgeStyle: 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/30',
                btnLabel: 'دخول لموقف المولدات السكنية',
                btnClass: 'bg-amber-600 hover:bg-amber-500 shadow-amber-600/30'
            }];
        }

        if (reportKey === 'branch_all' || reportKey === 'all') {
            return [{
                id: `branch_all_${cleanBranch || 'default'}`,
                title: `مواقف وسجلات فرع ${cleanBranch || 'الفرع'}`,
                category: divInfo.label,
                desc: `متابعة واستعراض وتحديث كافة المواقف والسجلات المعتمدة لفرع ${cleanBranch || 'الفرع'}.`,
                href: `${divInfo.route}?tab=positions`,
                iconType: divInfo.divisionKey === 'south' ? 'southern' : divInfo.divisionKey === 'middle' ? 'middle' : divInfo.divisionKey === 'western' ? 'western' : 'central',
                gradient: 'from-teal-500/10 via-cyan-500/10 to-blue-500/10 hover:from-teal-500/20 hover:via-cyan-500/20 hover:to-blue-500/20',
                borderGlow: 'border-teal-400/40 hover:border-teal-500 shadow-xl hover:shadow-teal-500/20',
                iconBg: 'bg-teal-600 text-white shadow-teal-600/30',
                badgeStyle: 'bg-teal-500/20 text-teal-700 dark:text-teal-300 border-teal-500/30',
                btnLabel: `دخول لمواقف فرع ${cleanBranch || 'الفرع'}`,
                btnClass: 'bg-teal-600 hover:bg-teal-500 shadow-teal-600/30'
            }];
        }

        // موقف فرعي محدد للفرع (لجان، محطات، معامل، مشاريع، الخ)
        const repConfig = BRANCH_REPORTS.find(r => r.key === reportKey);
        const repTitle = repConfig?.title || 'الموقف المخصص';
        const cat = repConfig?.category || 'admin';
        return [{
            id: `branch_report_${reportKey}`,
            title: `${repTitle} - فرع ${cleanBranch || 'الفرع'}`,
            category: divInfo.label,
            desc: `إدخال وتحديث وتدقيق ${repTitle} لفرع ${cleanBranch || 'الفرع'} وتصدير ملفات Excel وPDF.`,
            href: `${divInfo.route}?tab=${cat}&report=${reportKey}`,
            iconType: divInfo.divisionKey === 'south' ? 'southern' : divInfo.divisionKey === 'middle' ? 'middle' : divInfo.divisionKey === 'western' ? 'western' : 'central',
            gradient: 'from-emerald-500/10 via-teal-500/10 to-cyan-500/10 hover:from-emerald-500/20 hover:via-teal-500/20 hover:to-cyan-500/20',
            borderGlow: 'border-emerald-400/40 hover:border-emerald-500 shadow-xl hover:shadow-emerald-500/20',
            iconBg: 'bg-emerald-600 text-white shadow-emerald-600/30',
            badgeStyle: 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
            btnLabel: `دخول لـ ${repTitle} (${cleanBranch || 'الفرع'})`,
            btnClass: 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/30'
        }];
    }

    // 2. إذا لم يكن assignedReportKey محدداً:
    // إذا كان الموظف يتبع فرعاً توزيعياً
    if (cleanBranch) {
        return [{
            id: `branch_all_${cleanBranch}`,
            title: `مواقف وسجلات فرع ${cleanBranch}`,
            category: divInfo.label,
            desc: `متابعة واستعراض وتحديث كافة المواقف والسجلات المعتمدة لفرع ${cleanBranch}.`,
            href: `${divInfo.route}?tab=positions`,
            iconType: divInfo.divisionKey === 'south' ? 'southern' : divInfo.divisionKey === 'middle' ? 'middle' : divInfo.divisionKey === 'western' ? 'western' : 'central',
            gradient: 'from-teal-500/10 via-cyan-500/10 to-blue-500/10 hover:from-teal-500/20 hover:via-cyan-500/20 hover:to-blue-500/20',
            borderGlow: 'border-teal-400/40 hover:border-teal-500 shadow-xl hover:shadow-teal-500/20',
            iconBg: 'bg-teal-600 text-white shadow-teal-600/30',
            badgeStyle: 'bg-teal-500/20 text-teal-700 dark:text-teal-300 border-teal-500/30',
            btnLabel: `دخول لمواقف فرع ${cleanBranch}`,
            btnClass: 'bg-teal-600 hover:bg-teal-500 shadow-teal-600/30'
        }];
    }

    // فحص صلاحيات المستخدم الخارجي
    const hasInquiries = perms.admin_inquiries === 'view' || perms.admin_inquiries === 'edit' || 
                         perms.central_inquiries === 'view' || perms.central_inquiries === 'edit' ||
                         perms.inquiries === 'view' || perms.inquiries === 'edit' ||
                         reportKey === 'inquiries' ||
                         user.department === 'مكتب الاستعلامات المركزي' ||
                         (user.workplace && String(user.workplace).includes('استعلامات'));

    const hasCommittees = perms.committees === 'view' || perms.committees === 'edit' || reportKey === 'committees';
    const hasMinister = perms.minister === 'view' || perms.minister === 'edit' || reportKey === 'minister';
    const hasDeputy = perms.deputy === 'view' || perms.deputy === 'edit' || reportKey === 'deputy';
    const hasGenerators = perms.generators === 'view' || perms.generators === 'edit' || reportKey === 'generators';

    const isExternalUser = isExternalInquiryUser(user);

    if (isExternalUser) {
        const extCards: ExternalPortalCard[] = [];
        const entityName = getUserExternalEntity(user) || cleanBranch || 'الجهة التابعة للشركة';

        if (hasCommittees) {
            extCards.push({
                id: 'logistics_committees',
                title: `موقف اللجان التحقيقية والدائمية (${entityName})`,
                category: 'شعبة المتابعة اللوجستية',
                desc: `إدخال ومتابعة وتحديث بيانات اللجان التحقيقية والدائمية والإدخالات الفرعية الخاصة بـ (${entityName}) وسحب تقارير Excel وPDF الشاملة.`,
                href: '/departments/logistics?tab=committees',
                iconType: 'committees',
                gradient: 'from-cyan-500/10 via-teal-500/10 to-blue-500/10 hover:from-cyan-500/20 hover:via-teal-500/20 hover:to-blue-500/20',
                borderGlow: 'border-cyan-400/40 hover:border-cyan-500 shadow-xl hover:shadow-cyan-500/20',
                iconBg: 'bg-cyan-600 text-white shadow-cyan-600/30',
                badgeStyle: 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
                btnLabel: `دخول لموقف لجان (${entityName})`,
                btnClass: 'bg-cyan-600 hover:bg-cyan-500 shadow-cyan-600/30'
            });
        }

        if (hasMinister) {
            extCards.push({
                id: 'minister_reports',
                title: `تقارير السيد الوزير (${entityName})`,
                category: 'شعبة المتابعة اللوجستية',
                desc: `إدخال ومتابعة وتدقيق تقارير السيد الوزير الخاصة بـ (${entityName}).`,
                href: '/departments/logistics?tab=minister',
                iconType: 'committees',
                gradient: 'from-blue-500/10 via-indigo-500/10 to-purple-500/10 hover:from-blue-500/20 hover:via-indigo-500/20 hover:to-purple-500/20',
                borderGlow: 'border-blue-400/40 hover:border-blue-500 shadow-xl hover:shadow-blue-500/20',
                iconBg: 'bg-blue-600 text-white shadow-blue-600/30',
                badgeStyle: 'bg-blue-500/20 text-blue-700 dark:text-blue-300 border-blue-500/30',
                btnLabel: `دخول لتقارير الوزير (${entityName})`,
                btnClass: 'bg-blue-600 hover:bg-blue-500 shadow-blue-600/30'
            });
        }

        if (hasDeputy) {
            extCards.push({
                id: 'deputy_reports',
                title: `تقارير السيد وكيل الوزارة (${entityName})`,
                category: 'شعبة المتابعة اللوجستية',
                desc: `إدخال ومتابعة وتدقيق تقارير السيد الوكيل الخاصة بـ (${entityName}).`,
                href: '/departments/logistics?tab=deputy',
                iconType: 'committees',
                gradient: 'from-fuchsia-500/10 via-pink-500/10 to-purple-500/10 hover:from-fuchsia-500/20 hover:via-pink-500/20 hover:to-purple-500/20',
                borderGlow: 'border-fuchsia-400/40 hover:border-fuchsia-500 shadow-xl hover:shadow-fuchsia-500/20',
                iconBg: 'bg-fuchsia-600 text-white shadow-fuchsia-600/30',
                badgeStyle: 'bg-fuchsia-500/20 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/30',
                btnLabel: `دخول لتقارير الوكيل (${entityName})`,
                btnClass: 'bg-fuchsia-600 hover:bg-fuchsia-500 shadow-fuchsia-600/30'
            });
        }

        if (hasGenerators) {
            extCards.push({
                id: 'generators_reports',
                title: `موقف المولدات السكنية (${entityName})`,
                category: 'شعبة المتابعة اللوجستية',
                desc: `إدخال ومتابعة بيانات وحصص المولدات السكنية لـ (${entityName}).`,
                href: '/departments/logistics?tab=generators',
                iconType: 'generators',
                gradient: 'from-amber-500/10 via-yellow-500/10 to-orange-500/10 hover:from-amber-500/20 hover:via-yellow-500/20 hover:to-orange-500/20',
                borderGlow: 'border-amber-400/40 hover:border-amber-500 shadow-xl hover:shadow-amber-500/20',
                iconBg: 'bg-amber-600 text-white shadow-amber-600/30',
                badgeStyle: 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/30',
                btnLabel: `دخول للمولدات السكنية (${entityName})`,
                btnClass: 'bg-amber-600 hover:bg-amber-500 shadow-amber-600/30'
            });
        }

        if (hasInquiries) {
            extCards.push({
                id: 'inquiries',
                title: 'متابعة الاستعلامات',
                category: 'الاستعلامات والتنسيق',
                desc: 'تسجيل المراجعين، تدقيق الهويات، متابعة الإجراءات، وسجلات الدخول الخاصة بالجهة.',
                href: '/departments/central?tab=inquiries',
                iconType: 'search',
                gradient: 'from-indigo-500/10 via-purple-500/10 to-blue-500/10 hover:from-indigo-500/20 hover:via-purple-500/20 hover:to-blue-500/20',
                borderGlow: 'border-indigo-400/40 hover:border-indigo-500 shadow-xl hover:shadow-indigo-500/20',
                iconBg: 'bg-indigo-600 text-white shadow-indigo-600/30',
                badgeStyle: 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
                btnLabel: 'دخول لمتابعة الاستعلامات',
                btnClass: 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/30'
            });
        }

        if (extCards.length > 0) {
            return extCards;
        }
    }

    // 3. كادر قسم التنسيق والمتابعة الداخلي فقط (الشعب والأقسام المركزية):

    const hasSouthern = perms.southern_positions === 'view' || perms.southern_positions === 'edit' ||
                        perms.southern_admin === 'view' || perms.southern_admin === 'edit' ||
                        perms.southern_products === 'view' || perms.southern_products === 'edit' ||
                        perms.southern_factories === 'view' || perms.southern_factories === 'edit' ||
                        perms.southern_stations === 'view' || perms.southern_stations === 'edit' ||
                        perms.southern_follow_up === 'view' || perms.southern_follow_up === 'edit';

    const hasMiddle = perms.middle_euphrates_positions === 'view' || perms.middle_euphrates_positions === 'edit' ||
                      perms.middle_euphrates_admin === 'view' || perms.middle_euphrates_admin === 'edit' ||
                      perms.middle_euphrates_products === 'view' || perms.middle_euphrates_products === 'edit' ||
                      perms.middle_euphrates_factories === 'view' || perms.middle_euphrates_factories === 'edit' ||
                      perms.middle_euphrates_stations === 'view' || perms.middle_euphrates_stations === 'edit' ||
                      perms.middle_euphrates_follow_up === 'view' || perms.middle_euphrates_follow_up === 'edit';

    const hasWestern = perms.western_positions === 'view' || perms.western_positions === 'edit' ||
                       perms.western_admin === 'view' || perms.western_admin === 'edit' ||
                       perms.western_products === 'view' || perms.western_products === 'edit' ||
                       perms.western_factories === 'view' || perms.western_factories === 'edit' ||
                       perms.western_stations === 'view' || perms.western_stations === 'edit' ||
                       perms.western_follow_up === 'view' || perms.western_follow_up === 'edit';

    const hasCentral = perms.central_positions === 'view' || perms.central_positions === 'edit' ||
                       perms.central_admin === 'view' || perms.central_admin === 'edit' ||
                       perms.central_products === 'view' || perms.central_products === 'edit' ||
                       perms.central_factories === 'view' || perms.central_factories === 'edit' ||
                       perms.central_stations === 'view' || perms.central_stations === 'edit' ||
                       perms.central_follow_up === 'view' || perms.central_follow_up === 'edit';

    const hasTransport = perms.private_transport_reliability === 'view' || perms.private_transport_reliability === 'edit' ||
                         perms.private_transport_accreditation_stations === 'view' || perms.private_transport_accreditation_stations === 'edit' ||
                         perms.private_transport_drivers === 'view' || perms.private_transport_drivers === 'edit' ||
                         perms.private_transport_ban_lift === 'view' || perms.private_transport_ban_lift === 'edit' ||
                         perms.private_transport === 'view' || perms.private_transport === 'edit';

    const hasTankers = perms.tankers_system === 'view' || perms.tankers_system === 'edit' ||
                       perms.tankers_follow_up === 'view' || perms.tankers_follow_up === 'edit' ||
                       perms.u_tankers_baghdad === 'view' || perms.u_tankers_baghdad === 'edit' ||
                       perms.u_tankers_middle === 'view' || perms.u_tankers_middle === 'edit' ||
                       perms.u_tankers_south === 'view' || perms.u_tankers_south === 'edit' ||
                       perms.u_tankers_west === 'view' || perms.u_tankers_west === 'edit';

    const hasFuel = perms.fuel_reports === 'view' || perms.fuel_reports === 'edit' ||
                    perms.fuel_products === 'view' || perms.fuel_products === 'edit' ||
                    perms.national_center_reports === 'view' || perms.national_center_reports === 'edit';

    const hasLogistics = perms.committees === 'view' || perms.committees === 'edit' ||
                         perms.logistics_follow_up === 'view' || perms.logistics_follow_up === 'edit' ||
                         perms.electronic_systems === 'view' || perms.electronic_systems === 'edit' ||
                         perms.correspondence === 'view' || perms.correspondence === 'edit';

    // 1. الاستعلامات
    if (hasInquiries) {
        cards.push({
            id: 'inquiries',
            title: 'متابعة الاستعلامات',
            category: 'الاستعلامات والتنسيق',
            desc: 'تسجيل المراجعين، تدقيق الهويات، متابعة الإجراءات، وسجلات الدخول الخاصة بالجهة.',
            href: '/departments/central?tab=inquiries',
            iconType: 'search',
            gradient: 'from-indigo-500/10 via-purple-500/10 to-blue-500/10 hover:from-indigo-500/20 hover:via-purple-500/20 hover:to-blue-500/20',
            borderGlow: 'border-indigo-400/40 hover:border-indigo-500 shadow-xl hover:shadow-indigo-500/20',
            iconBg: 'bg-indigo-600 text-white shadow-indigo-600/30',
            badgeStyle: 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
            btnLabel: 'دخول لمتابعة الاستعلامات',
            btnClass: 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/30'
        });
    }

    // 2. مواقف وسجلات المنطقة الجنوبية
    if (hasSouthern) {
        cards.push({
            id: 'southern_positions',
            title: 'مواقف وسجلات المنطقة الجنوبية',
            category: 'شعبة متابعة الجنوبية وواسط',
            desc: 'متابعة وتحديث مواقف فروع البصرة، ميسان، ذي قار، وواسط، وحركة المنتجات والمحطات.',
            href: '/departments/southern?tab=positions',
            iconType: 'southern',
            gradient: 'from-emerald-500/10 via-teal-500/10 to-cyan-500/10 hover:from-emerald-500/20 hover:via-teal-500/20 hover:to-cyan-500/20',
            borderGlow: 'border-emerald-400/40 hover:border-emerald-500 shadow-xl hover:shadow-emerald-500/20',
            iconBg: 'bg-emerald-600 text-white shadow-emerald-600/30',
            badgeStyle: 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
            btnLabel: 'دخول لمواقف المنطقة الجنوبية',
            btnClass: 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/30'
        });
    }

    // 3. مواقف وسجلات الفرات الأوسط
    if (hasMiddle) {
        cards.push({
            id: 'middle_positions',
            title: 'مواقف وسجلات الفرات الأوسط',
            category: 'شعبة متابعة الفرات الأوسط',
            desc: 'المواقف اليومية والسجلات لفروع كربلاء المقدسة، النجف الأشرف، بابل، والديوانية.',
            href: '/departments/middle-euphrates?tab=positions',
            iconType: 'middle',
            gradient: 'from-teal-500/10 via-cyan-500/10 to-blue-500/10 hover:from-teal-500/20 hover:via-cyan-500/20 hover:to-blue-500/20',
            borderGlow: 'border-teal-400/40 hover:border-teal-500 shadow-xl hover:shadow-teal-500/20',
            iconBg: 'bg-teal-600 text-white shadow-teal-600/30',
            badgeStyle: 'bg-teal-500/20 text-teal-700 dark:text-teal-300 border-teal-500/30',
            btnLabel: 'دخول لمواقف الفرات الأوسط',
            btnClass: 'bg-teal-600 hover:bg-teal-500 shadow-teal-600/30'
        });
    }

    // 4. مواقف وسجلات المنطقة الغربية
    if (hasWestern) {
        cards.push({
            id: 'western_positions',
            title: 'مواقف وسجلات المنطقة الغربية',
            category: 'شعبة متابعة المنطقة الغربية',
            desc: 'المواقف والسجلات لفروع الأنبار، نينوى، صلاح الدين، كركوك، وديالى.',
            href: '/departments/western?tab=positions',
            iconType: 'western',
            gradient: 'from-orange-500/10 via-amber-500/10 to-yellow-500/10 hover:from-orange-500/20 hover:via-amber-500/20 hover:to-yellow-500/20',
            borderGlow: 'border-orange-400/40 hover:border-orange-500 shadow-xl hover:shadow-orange-500/20',
            iconBg: 'bg-orange-600 text-white shadow-orange-600/30',
            badgeStyle: 'bg-orange-500/20 text-orange-700 dark:text-orange-300 border-orange-500/30',
            btnLabel: 'دخول لمواقف المنطقة الغربية',
            btnClass: 'bg-orange-600 hover:bg-orange-500 shadow-orange-600/30'
        });
    }

    // 5. مواقف وسجلات المتابعة المركزية
    if (hasCentral) {
        cards.push({
            id: 'central_positions',
            title: 'مواقف وسجلات المتابعة المركزية',
            category: 'شعبة المتابعة المركزية وبغداد',
            desc: 'متابعة المواقف اليومية، حركة المنتجات، المعامل، والمحطات لمقر الشركة وهيأة بغداد.',
            href: '/departments/central?tab=positions',
            iconType: 'central',
            gradient: 'from-fuchsia-500/10 via-purple-500/10 to-pink-500/10 hover:from-fuchsia-500/20 hover:via-purple-500/20 hover:to-pink-500/20',
            borderGlow: 'border-fuchsia-400/40 hover:border-fuchsia-500 shadow-xl hover:shadow-fuchsia-500/20',
            iconBg: 'bg-fuchsia-600 text-white shadow-fuchsia-600/30',
            badgeStyle: 'bg-fuchsia-500/20 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/30',
            btnLabel: 'دخول للمواقف المركزية',
            btnClass: 'bg-fuchsia-600 hover:bg-fuchsia-500 shadow-fuchsia-600/30'
        });
    }

    // 6. مواقف واعتماد النقل الأهلي
    if (hasTransport) {
        cards.push({
            id: 'private_transport',
            title: 'مواقف واعتماد النقل الأهلي',
            category: 'شعبة النقل الأهلي',
            desc: 'متابعة موقف اعتماد الحوضيات، المحطات الأهلية، السواق، وقوائم المنع ورفع المنع.',
            href: '/departments/private-transport',
            iconType: 'transport',
            gradient: 'from-yellow-500/10 via-amber-500/10 to-orange-500/10 hover:from-yellow-500/20 hover:via-amber-500/20 hover:to-orange-500/20',
            borderGlow: 'border-yellow-400/40 hover:border-yellow-500 shadow-xl hover:shadow-yellow-500/20',
            iconBg: 'bg-yellow-600 text-white shadow-yellow-600/30',
            badgeStyle: 'bg-yellow-500/20 text-yellow-800 dark:text-yellow-300 border-yellow-500/30',
            btnLabel: 'دخول لاعتماد النقل الأهلي',
            btnClass: 'bg-yellow-600 hover:bg-yellow-500 shadow-yellow-600/30'
        });
    }

    // 7. نظام متابعة الحوضيات
    if (hasTankers) {
        cards.push({
            id: 'tankers_system',
            title: 'نظام متابعة الحوضيات',
            category: 'شعبة متابعة الحوضيات',
            desc: 'متابعة حركة الحوضيات، المسارات اللحظية، وتحديث المواقع والمحطات.',
            href: '/departments/tankers?tab=tankers_system_folder',
            iconType: 'tankers',
            gradient: 'from-sky-500/10 via-blue-500/10 to-indigo-500/10 hover:from-sky-500/20 hover:via-blue-500/20 hover:to-indigo-500/20',
            borderGlow: 'border-sky-400/40 hover:border-sky-500 shadow-xl hover:shadow-sky-500/20',
            iconBg: 'bg-sky-600 text-white shadow-sky-600/30',
            badgeStyle: 'bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-500/30',
            btnLabel: 'دخول لنظام الحوضيات',
            btnClass: 'bg-sky-600 hover:bg-sky-500 shadow-sky-600/30'
        });
    }

    // 8. تقارير حركة المنتجات والوقود
    if (hasFuel) {
        cards.push({
            id: 'fuel_reports',
            title: 'تقارير حركة المنتجات والوقود',
            category: 'حركة المشتقات النفطية',
            desc: 'استعراض وتدقيق تقارير الوقود والمشتقات النفطية الصادرة والواردة لمحافظات العراق.',
            href: '/departments/fuel-reports',
            iconType: 'fuel',
            gradient: 'from-rose-500/10 via-pink-500/10 to-red-500/10 hover:from-rose-500/20 hover:via-pink-500/20 hover:to-red-500/20',
            borderGlow: 'border-rose-400/40 hover:border-rose-500 shadow-xl hover:shadow-rose-500/20',
            iconBg: 'bg-rose-600 text-white shadow-rose-600/30',
            badgeStyle: 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/30',
            btnLabel: 'دخول لتقارير حركة الوقود',
            btnClass: 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/30'
        });
    }

    // 9. مواقف وتقارير اللجان التحقيقية
    if (hasLogistics) {
        cards.push({
            id: 'logistics_committees',
            title: 'مواقف وتقارير اللجان التحقيقية',
            category: 'شعبة المتابعة اللوجستية',
            desc: 'متابعة موقف اللجان التحقيقية، التقارير الشهرية، وإحصائيات اللجان ونسب الإنجاز.',
            href: '/departments/logistics?tab=committees',
            iconType: 'committees',
            gradient: 'from-cyan-500/10 via-teal-500/10 to-blue-500/10 hover:from-cyan-500/20 hover:via-teal-500/20 hover:to-blue-500/20',
            borderGlow: 'border-cyan-400/40 hover:border-cyan-500 shadow-xl hover:shadow-cyan-500/20',
            iconBg: 'bg-cyan-600 text-white shadow-cyan-600/30',
            badgeStyle: 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
            btnLabel: 'دخول لمواقف اللجان',
            btnClass: 'bg-cyan-600 hover:bg-cyan-500 shadow-cyan-600/30'
        });
    }

    // إذا كانت جهة خارجية ولم تكن هناك بطاقة محددة، نمنح بطاقة بوابتهم الرسمية
    if (cards.length === 0) {
        const entityName = getUserExternalEntity(user);
        if (entityName) {
            cards.push({
                id: 'external_portal',
                title: `بوابة (${entityName})`,
                category: 'بوابة الجهات الخارجية',
                desc: `متابعة واستعراض المراسلات والمواقف الرسمية الخاصة بـ (${entityName}).`,
                href: '/departments/logistics?tab=committees',
                iconType: 'committees',
                gradient: 'from-blue-500/10 via-indigo-500/10 to-cyan-500/10 hover:from-blue-500/20 hover:via-indigo-500/20 hover:to-cyan-500/20',
                borderGlow: 'border-blue-400/40 hover:border-blue-500 shadow-xl hover:shadow-blue-500/20',
                iconBg: 'bg-blue-600 text-white shadow-blue-600/30',
                badgeStyle: 'bg-blue-500/20 text-blue-700 dark:text-blue-300 border-blue-500/30',
                btnLabel: `دخول لمواقف (${entityName})`,
                btnClass: 'bg-blue-600 hover:bg-blue-500 shadow-blue-600/30'
            });
        }
    }

    return cards;
}

/**
 * التحقق من صلاحية وصول المستخدم الخارجي للمسار والتبويب المطلوب
 */
export function canExternalUserAccessPath(user: any, pathname: string, currentTab?: string): boolean {
    if (!user) return false;
    if (pathname === '/') return true;

    const cards = getExternalUserCards(user);

    for (const card of cards) {
        const [cardPath, queryPart] = card.href.split('?');
        if (pathname === cardPath) {
            if (!queryPart) return true;
            const params = new URLSearchParams(queryPart);
            const reqTab = params.get('tab');
            if (!reqTab) return true;
            if (reqTab === currentTab) return true;

            // في شعب المواقف، السماح بتبويبات المواقف الفرعية إن وجدت
            if ((reqTab === 'positions' || ['admin', 'products', 'factories', 'stations'].includes(reqTab)) && 
                (!currentTab || currentTab === 'positions' || ['admin', 'products', 'factories', 'stations'].includes(currentTab))) {
                return true;
            }
        }
    }

    return false;
}


