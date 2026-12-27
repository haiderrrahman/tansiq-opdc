import { isWriteLevel } from '@/lib/permissionActions';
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
            const cached = localStorage.getItem('opdc_staff_cache_v6') || localStorage.getItem('opdc_staff_cache_v4');
            if (cached) {
                const parsed = JSON.parse(cached);
                const list = Array.isArray(parsed) ? parsed : parsed?.users;
                if (Array.isArray(list) && list.length > 0) {
                    const filtered = list.filter(s => {
                        if (!s || s.isDeleted === true) return false;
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
            // استبعاد الموظفين المحذوفين أو المنقولين أو المتوفين أو المتقاعدين
            if (s.isDeleted === true || s.status === 'deleted') return false;
            if (s.isTransferred === true || s.isActive === false || s.status === 'transferred' || s.status === 'inactive' || s.status === 'retired') return false;
            const empSt = String(s.employmentStatus || '').trim();
            if (empSt === 'منقول' || empSt === 'متقاعد' || empSt === 'منفصل' || empSt === 'مستقيل' || empSt === 'محذوف') return false;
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
            // البحث عن موظف يحمل مسمى صريح لمسؤول الشعبة أو مسؤول الوحدة في جدول الملاك (الأحدث تعديلاً أولاً)
            const explicitLeaders = activeMembers.filter((s: any) => {
                const pos = String(s.position || '').trim();
                const title = String(s.jobTitle || '').trim();
                const role = String(s.role || '').toLowerCase().trim();

                if (headTitle === 'مسؤول الوحدة' || targetDeptId === 'performance') {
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
                if (role === 'deputy_branch_manager' || role === 'deputy_unit_manager' || pos.includes('وكيل مسؤول') || pos.includes('معاون') || title.includes('وكيل مسؤول')) {
                    return false;
                }

                // لمسؤول الشعبة: مسؤول شعبة معتمد في جدول الملاك
                return (
                    role === 'branch_manager' ||
                    role === 'division_head' ||
                    pos.includes('مسؤول شعبة') ||
                    pos.includes('مسؤول الشعبة') ||
                    title.includes('مسؤول شعبة') ||
                    title.includes('مسؤول الشعبة') ||
                    (pos.startsWith('مسؤول') && !pos.includes('وحدة') && !pos.includes('قسم'))
                );
            });

            if (explicitLeaders.length > 0) {
                const recencyScore = (s: any) => {
                    const ms = Number(s?.updatedAtMs || 0);
                    const iso = Date.parse(String(s?.updatedAt || s?.sheetImportAt || '')) || 0;
                    const ov = s?.isQualityRosterOverride ? 1e13 : 0;
                    return ov + Math.max(ms, iso);
                };
                const explicitLeader = [...explicitLeaders].sort((a, b) => recencyScore(b) - recencyScore(a))[0];
                const cleanName = String(explicitLeader?.name || explicitLeader?.fullName || '').trim();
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

            // إذا كان الكادر مُحمّلاً والمسؤول القديم محذوفاً/منقولاً ولم يوجد بديل صريح بعد، لا نعيد الاسم القديم المحذوف
            return { headName: headTitle, headTitle };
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
/**
 * المبرمج يُعرَّف باسم المستخدم (الإنكليزي الثابت) أو البريد أو المعرّف — لا باسم الشخص،
 * حتى لا تضيع الصلاحيات عند تعديل الاسم بجدول الملاك (مثل «رحمن» ↔ «رحمان»).
 */
const PROGRAMMER_USERNAMES = new Set(['admin', 'programmer', 'haider', 'haider_rahman', 'haider.rahman']);
const PROGRAMMER_EMAILS = new Set([
    'admin@opdc.local', 'programmer@opdc.local', 'haider@opdc.local', 'haider_rahman@opdc.local',
    'haider.rahman@opdc.local', 'haider.opdc@gmail.com',
]);
const PROGRAMMER_IDS = new Set(['haider_rahman', 'haider', 'haider.rahman']);

export function isProgrammerRole(userOrRole?: any): boolean {
    if (!userOrRole) return false;

    if (typeof userOrRole === 'string') {
        const r = userOrRole.toLowerCase().trim();
        return r === 'programmer' || r === 'developer' || r === 'مبرمج' || r === 'المبرمج' || PROGRAMMER_USERNAMES.has(r);
    }

    if (userOrRole.isProgrammer === true) return true;
    const username = String(userOrRole.username || '').toLowerCase().trim();
    const emails = [userOrRole.email, userOrRole.authEmail, userOrRole.loginEmail]
        .map((e: any) => String(e || '').toLowerCase().trim()).filter(Boolean);
    const ids = [userOrRole.id, userOrRole.uid, userOrRole.officialId, userOrRole.firestoreDocId]
        .map((e: any) => String(e || '').toLowerCase().trim()).filter(Boolean);

    if (username && PROGRAMMER_USERNAMES.has(username)) return true;
    if (emails.some((e) => PROGRAMMER_EMAILS.has(e))) return true;
    if (ids.some((x) => PROGRAMMER_IDS.has(x))) return true;
    // حساب نظام بلا هوية مستخدم لكن دوره مبرمج صراحةً
    const role = String(userOrRole.role || '').toLowerCase().trim();
    if (!username && emails.length === 0 && (role === 'programmer' || role === 'developer')) return true;
    return false;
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
    if (perms['staff_mail'] === 'view' || isWriteLevel(perms['staff_mail']) || perms['staff_evaluations'] === 'view' || isWriteLevel(perms['staff_evaluations'])) {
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
    // 1. شعبة الحساب الحالية (department ثم workplace) — هي الأحدث؛ الموظف المنقول لا يُعاد لشعبته القديمة
    const deptStr = Array.isArray(dept) ? dept.join(' ') : String(dept || '');
    const wpStr = Array.isArray(workplace) ? workplace.join(' ') : String(workplace || '');

    const fromDept = matchSingleCoordinationDivision(deptStr);
    if (fromDept) return fromDept;

    const fromWp = matchSingleCoordinationDivision(wpStr);
    if (fromWp) return fromWp;

    const combined = `${deptStr} ${wpStr}`.trim();
    if (combined) {
        const fromCombined = matchSingleCoordinationDivision(combined);
        if (fromCombined) return fromCombined;
    }

    // 2. احتياطي فقط: سجل الملاك الأولي STAFF_DATA باسم المستخدم، ثم بالاسم الكامل إذا كان وحيداً (لا تطابق جزئي)
    const cleanUser = String(username || '').toLowerCase().trim();
    const cleanName = normalizeEntityString(name);
    let staff = cleanUser ? STAFF_DATA.find(s => s.id.toLowerCase() === cleanUser) : undefined;
    if (!staff && cleanName) {
        const byName = STAFF_DATA.filter(s => normalizeEntityString(s.name) === cleanName);
        if (byName.length === 1) staff = byName[0];
    }
    if (staff && staff.department) {
        const matchedStaffDept = matchSingleCoordinationDivision(staff.department);
        if (matchedStaffDept) return matchedStaffDept;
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
        branches: ['هيأة توزيع بغداد', 'فرع الرصافة', 'فرع الكرخ'],
        aliases: ['هيأة توزيع بغداد', 'هيئة توزيع بغداد', 'توزيع بغداد', 'فرع بغداد', 'مركزية بغداد', 'مركزية هيأة توزيع بغداد', 'فرع الرصافة', 'فرع الكرخ', 'الرصافة', 'الكرخ']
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
    const rawMembers = String(committee.headAndMembers || committee.headName || '').trim();
    // نأخذ سطر رئيس اللجنة فقط (السطر الذي يحوي رئيس اللجنة / ر. اللجنة أو السطر الأول)، ولا نعتمد على نص الموضوع
    const headSegments = rawMembers.split(/[\n\r]+|\s*---+\s*|\s*--+\s*/).map((s) => s.trim()).filter(Boolean);
    const explicitHead = headSegments.find((l) => /(?:رئيس\s*(?:ال)?لجن[ةه]|ر\.?\s*اللجن[ةه]|(?:\/|-|\s)رئيساً(?:\s|$)|(?:\/|-|\s)رئيسا(?:\s|$))/i.test(l));
    const headOnly = explicitHead || headSegments[0] || '';
    const commDiv = String(committee.division || '').toLowerCase().trim();

    // حصر موقف اللجان في الشعبة المركزية بلجان «هيأة توزيع بغداد» فقط (فرعي الرصافة والكرخ واللجنة المركزية لبغداد)
    // دون لجان مقر الشركة والهيئات المركزية (التي تتولاها شعبة المتابعة اللوجستية)
    if (normKey === 'central') {
        const BAGHDAD_DIST_RE = /هي[أئ]ة\s*توزيع\s*بغداد|توزيع\s*بغداد|فرع\s*بغداد|مركزي[ةه]\s*(?:هي[أئ]ة\s*توزيع\s*)?بغداد|فرع\s*(?:ال)?رصاف[ةه]|فرع\s*(?:ال)?كرخ/i;
        const HQ_NON_BAGHDAD_RE = /مقر\s*الشرك[ةه]|الهي[أئ]ة\s*القانوني[ةه]|هي[أئ]ة\s*التفتيش|هي[أئ]ة\s*التجهيز|الهي[أئ]ة\s*المالي[ةه]|الهي[أئ]ة\s*الهندسي[ةه]|هي[أئ]ة\s*المواد|هي[أئ]ة\s*النقل|هي[أئ]ة\s*الدراسات|قسم\s*الرقاب[ةه]|قسم\s*التنسيق|قسم\s*الإ?علام|قسم\s*القياس/i;

        const permKey = String(committee.permanentKey || '').trim();
        const sheetName = String(committee.sheetName || '').trim();
        const permTitle = String(committee.permanentTitle || committee.name || '').trim();
        if (permKey === 'perm_baghdad' || permKey.includes('توزيع_بغداد') || permKey.includes('الرصافة') || permKey.includes('الكرخ')) return true;
        if (BAGHDAD_DIST_RE.test(sheetName) || BAGHDAD_DIST_RE.test(permTitle)) return true;

        if (committee.enteredByRestrictedEntity === true && committee.enteredByEntity) {
            if (BAGHDAD_DIST_RE.test(String(committee.enteredByEntity))) return true;
        }

        if (headOnly) {
            if (BAGHDAD_DIST_RE.test(headOnly)) return true;
            if (HQ_NON_BAGHDAD_RE.test(headOnly)) return false;
        }

        if (BAGHDAD_DIST_RE.test(wp)) return true;
        if (HQ_NON_BAGHDAD_RE.test(wp)) return false;

        return false;
    }

    // 1. إذا وُجد إدخال صريح من جهة مقيدة أو شعبة صريحة في التبعية
    if (committee.enteredByRestrictedEntity === true && committee.enteredByEntity) {
        const cleanEnt = String(committee.enteredByEntity).replace(/^فرع\s+/, '').trim();
        if (divConfig.branches.some((b) => cleanEnt.includes(b.replace(/^فرع\s+/, '').trim()))) return true;
        if (divConfig.aliases.some((alias) => String(committee.enteredByEntity).includes(alias))) return true;
    }

    // 2. إذا حُدد رئيس اللجنة صراحةً بجهة عمل غير فروع الشعبة (مثل هيأة التفتيش أو القانونية)، نعتمد جهة رئيس اللجنة
    if (headOnly) {
        const cleanHead = headOnly.toLowerCase();
        const headMatchesBranch = divConfig.branches.some((b) => cleanHead.includes(b.replace(/^فرع\s+/, '').trim().toLowerCase())) ||
            divConfig.aliases.some((alias) => cleanHead.includes(alias.toLowerCase()));
        if (headMatchesBranch) return true;
        // إذا كان رئيس اللجنة من هيأة/قسم مركزي محدد، لا تُنسب اللجنة للشعبة الإقليمية حتى لو ذُكر الفرع في الموضوع
        if (/الهي[أئ]ة القانوني[ةه]|هي[أئ]ة التفتيش|هي[أئ]ة التجهيز|الهي[أئ]ة المالي[ةه]|الهي[أئ]ة الهندسي[ةه]|هي[أئ]ة المواد|هي[أئ]ة النقل|هي[أئ]ة الدراسات|هي[أئ]ة توزيع بغداد|قسم الرقاب[ةه]|قسم التنسيق|قسم الإ?علام|قسم القياس|مقر الشرك[ةه]/i.test(headOnly)) {
            return false;
        }
    }

    // 3. تطابق صريح مع حقل division المخزن في اللجنة (عندما لا يتعارض مع رئيس اللجنة)
    if (commDiv === normKey || commDiv === divConfig.divisionId) return true;

    // 4. فحص مكان العمل المباشر مع أسماء فروع الشعبة
    const cleanWp = wp.replace(/^فرع\s+/, '').trim();
    for (const b of divConfig.branches) {
        const cleanB = b.replace(/^فرع\s+/, '').trim();
        if (wp === b || wp.includes(b) || cleanWp === cleanB) return true;
    }
    for (const alias of divConfig.aliases) {
        if (wp.includes(alias)) return true;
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
const isGrantedPerm = (v: any) => Boolean(v && v !== 'none' && v !== false);

/** مفاتيح المواقف المفصّلة (من قائمة مواقف الشعب) الممنوحة للحساب — قد تكون موقفاً واحداً أو عدة مواقف */
export function getExternalGrantedBranchReports(user: any): string[] {
    const perms = (user?.permissions && typeof user.permissions === 'object') ? user.permissions : {};
    const keys = BRANCH_REPORTS.map((r) => r.key).filter((k) => isGrantedPerm(perms[k]));
    const ak = String(user?.assignedReportKey || '');
    if (ak && BRANCH_REPORTS.some((r) => r.key === ak) && !keys.includes(ak)) keys.push(ak);
    return keys;
}

const DIVISION_PERM_PREFIX: Record<string, string> = { south: 'southern', middle: 'middle_euphrates', western: 'western', central: 'central' };

/** شعبة المتابعة التي تتبعها الجهة الخارجية (من اسم الفرع/الهيأة)، والافتراضي شعبة المتابعة المركزية */
export function getExternalReportsDivision(user: any): { divisionKey: string; route: string; label: string } {
    const entity = String(getUserExternalEntity(user) || user?.externalEntity || user?.assignedBranch || user?.workplace || '');
    const norm = (x: string) => String(x || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^فرع\s+/, '').replace(/\s+/g, ' ').trim();
    const clean = norm(entity);
    const routeMap: Record<string, string> = { south: '/departments/southern', central: '/departments/central', middle: '/departments/middle-euphrates', western: '/departments/western' };
    if (clean) {
        for (const [div, provs] of Object.entries(DIVISION_PROVINCES)) {
            if ((provs || []).some((p: string) => { const np = norm(p); return np.includes(clean) || clean.includes(np) || np.replace(/^ال/, '') === clean.replace(/^ال/, ''); })) {
                return { divisionKey: div, route: routeMap[div] || '/departments/central', label: DIVISION_LABELS[div] || `شعبة ${div}` };
            }
        }
    }
    return { divisionKey: 'central', route: '/departments/central', label: DIVISION_LABELS['central'] || 'شعبة المتابعة المركزية' };
}

const DEPOTS_TAB: Record<string, string> = { south: 'u_depots_south', middle: 'u_depots_middle', western: 'u_depots_west', central: 'u_depots_private_trans' };

/** التبويب الذي يُعرض فيه الموقف داخل صفحة الشعبة حسب تصنيفه */
export function getReportTabForDivision(category: string, divisionKey: string): string {
    if (category === 'depots') return DEPOTS_TAB[divisionKey] || 'positions';
    if (category === 'electricity') return 'u_elec_stations';
    if (category === 'tech_middle') return 'u_tech_middle';
    if (category === 'stations' && divisionKey === 'central') return 'positions';
    if (['admin', 'products', 'factories', 'stations'].includes(category)) return category;
    return 'positions';
}

/** مفتاح الصلاحية الذي تتحقق منه صفحة الشعبة لذلك التبويب */
function divisionTabPermKey(tab: string, pre: string): string {
    if (['admin', 'products', 'factories', 'stations', 'positions'].includes(tab)) return `${pre}_${tab}`;
    return tab; // u_depots_* / u_elec_stations / u_tech_middle
}

/**
 * صلاحيات العرض المشتقة للجهة الخارجية (في الذاكرة فقط — لا تُحفظ):
 * من يُمنح موقفاً/مواقف يحتاج فتح صفحة الشعبة وتبويب المواقف فيها، ومن يُمنح تقارير الوقود يحتاج صلاحية صفحتها.
 * الحسابات الداخلية لا تتأثر.
 */
export function expandExternalPermissions<T extends Record<string, any>>(user: T): T {
    if (!user || !isExternalEntityUser(user)) return user;
    const perms: Record<string, any> = { ...((user.permissions && typeof user.permissions === 'object') ? user.permissions : {}) };
    const add = (k: string, v: any = 'view') => { if (!isGrantedPerm(perms[k])) perms[k] = v; };
    const ak = String(user.assignedReportKey || '');
    ['minister', 'deputy', 'generators', 'committees'].forEach((k) => { if (ak === k) add(k); });
    if (isGrantedPerm(perms.middle_positions)) add('middle_euphrates_positions', perms.middle_positions);
    const reports = getExternalGrantedBranchReports(user);
    const divKey = getExternalReportsDivision(user).divisionKey;
    const pre = DIVISION_PERM_PREFIX[divKey] || 'central';
    if (reports.length > 0 || isGrantedPerm(perms.branch_all) || ak === 'branch_all') {
        const writeLvl = reports.map((k) => perms[k]).find((v) => isWriteLevel(v));
        add(`${pre}_positions`, writeLvl || (isGrantedPerm(perms.branch_all) ? perms.branch_all : 'view'));
        // تبويب تصنيف كل موقف ممنوح (الإدارة/المنتجات/المعامل/المحطات/المستودعات...) بنفس مستوى صلاحية الموقف
        reports.forEach((k) => {
            const rep: any = BRANCH_REPORTS.find((r) => r.key === k);
            if (rep) add(divisionTabPermKey(getReportTabForDivision(rep.category, divKey), pre), perms[k] || 'view');
        });
    }
    // من يملك «المواقف» العامة لشعبة أو «كافة مواقف الفرع» يرى كل تصنيفاتها
    Object.values(DIVISION_PERM_PREFIX).forEach((p2) => {
        const base = perms[`${p2}_positions`];
        if (isGrantedPerm(base) && (reports.length === 0 || p2 !== pre)) {
            ['admin', 'products', 'factories', 'stations'].forEach((c) => add(`${p2}_${c}`, base));
        }
    });
    Object.values(DIVISION_PERM_PREFIX).forEach((pre) => {
        if (isGrantedPerm(perms[`${pre}_positions`]) || (pre === 'western' && isGrantedPerm(perms.western_hse))) add(`${pre}_follow_up`, 'view');
    });
    if (isGrantedPerm(perms.fuel_reports) || isGrantedPerm(perms.fuel_transport) || isGrantedPerm(perms.fuel_positions) || ak === 'fuel_reports') {
        add('national_center_reports', 'view');
    }
    return { ...user, permissions: perms };
}

export function getExternalUserCards(user: any): ExternalPortalCard[] {
    if (!user) return [];
    const perms = (user.permissions && typeof user.permissions === 'object') ? user.permissions : {};
    const reportKey = user.assignedReportKey || 'none';
    const entityName = getUserExternalEntity(user) || user.externalEntity || user.workplace || user.department || "الجهة المحددة";

    const cards: ExternalPortalCard[] = [];

    // Helper to check if a permission is granted ('view' | 'add' | 'edit' | 'delete' | 'manager' | true)
    const hasP = (key: string): boolean => {
        const val = perms[key];
        return Boolean(val && val !== 'none');
    };

    // 1. موقف اللجان التحقيقية والدائمية (يظهر إذا امتلك صلاحية committees أو تم تعيينه للجان)
    if (hasP('committees') || hasP('u_investigative_committees') || reportKey === 'committees') {
      cards.push({
        id: "logistics_committees",
        title: `موقف اللجان التحقيقية والدائمية (${entityName})`,
        category: "شعبة المتابعة اللوجستية",
        desc: `إدخال ومتابعة وتحديث بيانات اللجان التحقيقية والدائمية الخاصة بـ (${entityName}).`,
        href: "/departments/logistics?tab=committees",
        iconType: "committees",
        gradient: "from-cyan-500/10 via-teal-500/10 to-blue-500/10 hover:from-cyan-500/20 hover:via-teal-500/20 hover:to-blue-500/20",
        borderGlow: "border-cyan-400/40 hover:border-cyan-500 shadow-xl hover:shadow-cyan-500/20",
        iconBg: "bg-cyan-600 text-white shadow-cyan-600/30",
        badgeStyle: "bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border-cyan-500/30",
        btnLabel: `دخول لموقف لجان (${entityName})`,
        btnClass: "bg-cyan-600 hover:bg-cyan-500 shadow-cyan-600/30"
      });
    }

    // 2. كارت متابعة الاستعلامات وشؤون المواطنين
    if (hasP('inquiries') || hasP('central_inquiries') || hasP('admin_inquiries') || hasP('inquiries_all') || reportKey === 'inquiries') {
      cards.push({
        id: "inquiries",
        title: "متابعة الاستعلامات",
        category: "الاستعلامات والتنسيق",
        desc: `تسجيل المراجعين، تدقيق الهويات، ومتابعة الإجراءات الخاصة بـ (${entityName}).`,
        href: "/departments/central?tab=inquiries",
        iconType: "search",
        gradient: "from-indigo-500/10 via-purple-500/10 to-blue-500/10 hover:from-indigo-500/20 hover:via-purple-500/20 hover:to-blue-500/20",
        borderGlow: "border-indigo-400/40 hover:border-indigo-500 shadow-xl hover:shadow-indigo-500/20",
        iconBg: "bg-indigo-600 text-white shadow-indigo-600/30",
        badgeStyle: "bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
        btnLabel: "دخول لمتابعة الاستعلامات",
        btnClass: "bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/30"
      });
    }

    // 3. تقارير السيد الوزير
    if (hasP('minister') || hasP('reports_minister') || reportKey === 'minister') {
      cards.push({
        id: "reports_minister",
        title: `تقارير السيد الوزير (${entityName})`,
        category: "التقارير الوزارية",
        desc: `إدخال وتحديث ومتابعة الموقف المرفوع لمكتب السيد الوزير الخاص بـ (${entityName}).`,
        href: "/departments/logistics?tab=minister",
        iconType: "committees",
        gradient: "from-blue-500/10 via-indigo-500/10 to-sky-500/10 hover:from-blue-500/20 hover:via-indigo-500/20 hover:to-sky-500/20",
        borderGlow: "border-blue-400/40 hover:border-blue-500 shadow-xl hover:shadow-blue-500/20",
        iconBg: "bg-blue-600 text-white shadow-blue-600/30",
        badgeStyle: "bg-blue-500/20 text-blue-700 dark:text-blue-300 border-blue-500/30",
        btnLabel: "دخول لتقارير السيد الوزير",
        btnClass: "bg-blue-600 hover:bg-blue-500 shadow-blue-600/30"
      });
    }

    // 4. تقارير السيد وكيل الوزارة
    if (hasP('deputy') || hasP('reports_deputy') || reportKey === 'deputy') {
      cards.push({
        id: "reports_deputy",
        title: `تقارير السيد وكيل الوزارة (${entityName})`,
        category: "التقارير الوزارية",
        desc: `إدخال وتحديث ومتابعة الموقف المرفوع لمكتب السيد الوكيل الخاص بـ (${entityName}).`,
        href: "/departments/logistics?tab=deputy",
        iconType: "committees",
        gradient: "from-fuchsia-500/10 via-purple-500/10 to-pink-500/10 hover:from-fuchsia-500/20 hover:via-purple-500/20 hover:to-pink-500/20",
        borderGlow: "border-fuchsia-400/40 hover:border-fuchsia-500 shadow-xl hover:shadow-fuchsia-500/20",
        iconBg: "bg-fuchsia-600 text-white shadow-fuchsia-600/30",
        badgeStyle: "bg-fuchsia-500/20 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/30",
        btnLabel: "دخول لتقارير السيد الوكيل",
        btnClass: "bg-fuchsia-600 hover:bg-fuchsia-500 shadow-fuchsia-600/30"
      });
    }

    // 5. موقف وحصص المولدات السكنية
    if (hasP('generators') || reportKey === 'generators') {
      cards.push({
        id: "logistics_generators",
        title: `موقف وحصص المولدات السكنية (${entityName})`,
        category: "شعبة المتابعة اللوجستية",
        desc: `إدخال ومتابعة موقف تجهيز وتوزيع حصص زيت الغاز للمولدات السكنية والمناطق المخدومة.`,
        href: "/departments/logistics?tab=generators",
        iconType: "generators",
        gradient: "from-amber-500/10 via-orange-500/10 to-yellow-500/10 hover:from-amber-500/20 hover:via-orange-500/20 hover:to-yellow-500/20",
        borderGlow: "border-amber-400/40 hover:border-amber-500 shadow-xl hover:shadow-amber-500/20",
        iconBg: "bg-amber-600 text-white shadow-amber-600/30",
        badgeStyle: "bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/30",
        btnLabel: "دخول لموقف المولدات السكنية",
        btnClass: "bg-amber-600 hover:bg-amber-500 shadow-amber-600/30"
      });
    }

    // 6. موقف تقييم الأداء الشهري للسلامة والبيئة (HSE)
    if (hasP('western_hse') || hasP('hse_report') || reportKey === 'western_hse') {
      cards.push({
        id: "western_hse",
        title: `موقف تقييم الأداء الشهري للسلامة والبيئة (HSE) (${entityName})`,
        category: "شعبة متابعة المنطقة الغربية",
        desc: `موقف موحد (Sf – 4.5.1-01) يتضمن الجداول الثمانية والمذكرة الرسمية مع إرفاق الملفات تراكمياً.`,
        href: "/departments/western?tab=positions",
        iconType: "western",
        gradient: "from-emerald-500/10 via-teal-500/10 to-green-500/10 hover:from-emerald-500/20 hover:via-teal-500/20 hover:to-green-500/20",
        borderGlow: "border-emerald-400/40 hover:border-emerald-500 shadow-xl hover:shadow-emerald-500/20",
        iconBg: "bg-emerald-600 text-white shadow-emerald-600/30",
        badgeStyle: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
        btnLabel: "دخول لموقف السلامة والبيئة (HSE)",
        btnClass: "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/30"
      });
    }

    // 7. تقارير حركة المشتقات والوقود
    if (hasP('fuel_reports') || hasP('fuel_transport') || hasP('fuel_positions') || reportKey === 'fuel_reports') {
      cards.push({
        id: "fuel_reports",
        title: `تقارير حركة المشتقات النفطية والوقود (${entityName})`,
        category: "شعبة حركة الوقود",
        desc: `متابعة وتدقيق التقارير للوارد والمنصرف من المشتقات النفطية والوقود بالمحافظات.`,
        href: "/departments/fuel-reports",
        iconType: "fuel",
        gradient: "from-rose-500/10 via-red-500/10 to-pink-500/10 hover:from-rose-500/20 hover:via-red-500/20 hover:to-pink-500/20",
        borderGlow: "border-rose-400/40 hover:border-rose-500 shadow-xl hover:shadow-rose-500/20",
        iconBg: "bg-rose-600 text-white shadow-rose-600/30",
        badgeStyle: "bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/30",
        btnLabel: "دخول لتقارير حركة المشتقات والوقود",
        btnClass: "bg-rose-600 hover:bg-rose-500 shadow-rose-600/30"
      });
    }

    // 8. حركة الحوضيات
    if (hasP('tankers_system') || hasP('tankers') || reportKey === 'tankers_system') {
      cards.push({
        id: "tankers_system",
        title: `نظام ومواقف حركة الحوضيات (${entityName})`,
        category: "شعبة متابعة الحوضيات",
        desc: `متابعة حركة الحوضيات الناقلة للوقود، خطوط السير، والتحميل والتفريغ.`,
        href: "/departments/tankers",
        iconType: "tankers",
        gradient: "from-sky-500/10 via-cyan-500/10 to-blue-500/10 hover:from-sky-500/20 hover:via-cyan-500/20 hover:to-blue-500/20",
        borderGlow: "border-sky-400/40 hover:border-sky-500 shadow-xl hover:shadow-sky-500/20",
        iconBg: "bg-sky-600 text-white shadow-sky-600/30",
        badgeStyle: "bg-sky-500/20 text-sky-700 dark:text-sky-300 border-sky-500/30",
        btnLabel: "دخول لنظام حركة الحوضيات",
        btnClass: "bg-sky-600 hover:bg-sky-500 shadow-sky-600/30"
      });
    }

    // 9. النقل الأهلي
    const ptSubTabs: [string, string][] = [
      ['private_transport_reliability', 'reliability'],
      ['private_transport_accreditation_stations', 'accreditation_stations'],
      ['private_transport_drivers', 'drivers'],
      ['private_transport_ban_lift', 'ban_lift'],
      ['private_transport_tanker_reports', 'tanker_reports'],
    ];
    const ptGranted = ptSubTabs.filter(([k]) => hasP(k)).map(([, t]) => t);
    if (hasP('private_transport') || reportKey === 'private_transport' || ptGranted.length > 0) {
      // الدخول مباشرة على الموقف الممنوح (كانت تفتح الصفحة الرئيسية للشعبة فيظهر الموقف الصباحي بدل موقف الجهة)
      const ptHref = ptGranted.length === 1
        ? `/departments/private-transport?tab=${ptGranted[0]}`
        : '/departments/private-transport?tab=unit_accreditation';
      cards.push({
        id: "private_transport",
        title: `مواقف واعتماد النقل الأهلي (${entityName})`,
        category: "شعبة النقل الأهلي",
        desc: `متابعة تجديد واعتماد مركبات النقل الأهلي، السواق، المحطات، وقوائم المنع.`,
        href: ptHref,
        iconType: "transport",
        gradient: "from-amber-500/10 via-yellow-500/10 to-orange-500/10 hover:from-amber-500/20 hover:via-yellow-500/20 hover:to-orange-500/20",
        borderGlow: "border-amber-400/40 hover:border-amber-500 shadow-xl hover:shadow-amber-500/20",
        iconBg: "bg-amber-600 text-white shadow-amber-600/30",
        badgeStyle: "bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/30",
        btnLabel: "دخول لمواقف النقل الأهلي",
        btnClass: "bg-amber-600 hover:bg-amber-500 shadow-amber-600/30"
      });
    }

    // 10. المواقف الميدانية للشعب
    if (hasP('central_positions') || reportKey === 'central_positions') {
      cards.push({
        id: "central_positions",
        title: `مواقف وسجلات المتابعة المركزية (${entityName})`,
        category: "شعبة المتابعة المركزية وبغداد",
        desc: `المواقف المركزية، المحطات، ومستودعات التوزيع التابعة لمقر الشركة وهيأة توزيع بغداد.`,
        href: "/departments/central?tab=positions",
        iconType: "central",
        gradient: "from-purple-500/10 via-indigo-500/10 to-blue-500/10 hover:from-purple-500/20 hover:via-indigo-500/20 hover:to-blue-500/20",
        borderGlow: "border-purple-400/40 hover:border-purple-500 shadow-xl hover:shadow-purple-500/20",
        iconBg: "bg-purple-600 text-white shadow-purple-600/30",
        badgeStyle: "bg-purple-500/20 text-purple-700 dark:text-purple-300 border-purple-500/30",
        btnLabel: "دخول للمواقف المركزية",
        btnClass: "bg-purple-600 hover:bg-purple-500 shadow-purple-600/30"
      });
    }
    if (hasP('southern_positions') || reportKey === 'southern_positions') {
      cards.push({
        id: "southern_positions",
        title: `مواقف وسجلات المنطقة الجنوبية (${entityName})`,
        category: "شعبة متابعة الجنوبية وواسط",
        desc: `المواقف الميدانية وحركة المنتجات والمحطات لفروع البصرة، ميسان، ذي قار، وواسط.`,
        href: "/departments/southern?tab=positions",
        iconType: "southern",
        gradient: "from-emerald-500/10 via-teal-500/10 to-blue-500/10 hover:from-emerald-500/20 hover:via-teal-500/20 hover:to-blue-500/20",
        borderGlow: "border-emerald-400/40 hover:border-emerald-500 shadow-xl hover:shadow-emerald-500/20",
        iconBg: "bg-emerald-600 text-white shadow-emerald-600/30",
        badgeStyle: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
        btnLabel: "دخول لمواقف الجنوبية",
        btnClass: "bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/30"
      });
    }
    if (hasP('middle_positions') || hasP('middle_euphrates_positions') || reportKey === 'middle_positions') {
      cards.push({
        id: "middle_positions",
        title: `مواقف وسجلات الفرات الأوسط (${entityName})`,
        category: "شعبة متابعة الفرات الأوسط",
        desc: `المواقف اليومية والسجلات لفروع كربلاء المقدسة، النجف الأشرف، بابل، والديوانية.`,
        href: "/departments/middle-euphrates?tab=positions",
        iconType: "middle",
        gradient: "from-teal-500/10 via-cyan-500/10 to-blue-500/10 hover:from-teal-500/20 hover:via-cyan-500/20 hover:to-blue-500/20",
        borderGlow: "border-teal-400/40 hover:border-teal-500 shadow-xl hover:shadow-teal-500/20",
        iconBg: "bg-teal-600 text-white shadow-teal-600/30",
        badgeStyle: "bg-teal-500/20 text-teal-700 dark:text-teal-300 border-teal-500/30",
        btnLabel: "دخول لمواقف الفرات الأوسط",
        btnClass: "bg-teal-600 hover:bg-teal-500 shadow-teal-600/30"
      });
    }
    if (hasP('western_positions') || reportKey === 'western_positions') {
      cards.push({
        id: "western_positions",
        title: `مواقف وسجلات المنطقة الغربية (${entityName})`,
        category: "شعبة متابعة المنطقة الغربية",
        desc: `المواقف والسجلات الميدانية لفروع الأنبار، نينوى، صلاح الدين، كركوك، وديالى.`,
        href: "/departments/western?tab=positions",
        iconType: "western",
        gradient: "from-orange-500/10 via-amber-500/10 to-yellow-500/10 hover:from-orange-500/20 hover:via-amber-500/20 hover:to-yellow-500/20",
        borderGlow: "border-orange-400/40 hover:border-orange-500 shadow-xl hover:shadow-orange-500/20",
        iconBg: "bg-orange-600 text-white shadow-orange-600/30",
        badgeStyle: "bg-orange-500/20 text-orange-700 dark:text-orange-300 border-orange-500/30",
        btnLabel: "دخول لمواقف المنطقة الغربية",
        btnClass: "bg-orange-600 hover:bg-orange-500 shadow-orange-600/30"
      });
    }

    // مواقف الشعب المفصّلة الممنوحة للجهة: بطاقة مستقلة لكل موقف تفتحه مباشرة (موقف واحد أو عدة مواقف)
    {
      const grantedReports = getExternalGrantedBranchReports(user);
      const div = getExternalReportsDivision(user);
      grantedReports.forEach((rk) => {
        const rep: any = BRANCH_REPORTS.find((r) => r.key === rk);
        if (!rep) return;
        const tab = getReportTabForDivision(rep.category, div.divisionKey);
        cards.push({
          id: `report_${rk}`,
          title: `${String(rep.title || rk)} (${entityName})`,
          category: div.label,
          desc: `إدخال وتحديث ومتابعة هذا الموقف الخاص بـ (${entityName}).`,
          href: `${div.route}?tab=${tab}&report=${rk}`,
          iconType: div.divisionKey === 'south' ? 'southern' : div.divisionKey === 'middle' ? 'middle' : div.divisionKey === 'western' ? 'western' : 'central',
          gradient: "from-blue-500/10 via-indigo-500/10 to-teal-500/10 hover:from-blue-500/20 hover:via-indigo-500/20 hover:to-teal-500/20",
          borderGlow: "border-blue-400/40 hover:border-blue-500 shadow-xl hover:shadow-blue-500/20",
          iconBg: "bg-blue-600 text-white shadow-blue-600/30",
          badgeStyle: "bg-blue-500/20 text-blue-700 dark:text-blue-300 border-blue-500/30",
          btnLabel: `دخول للموقف`,
          btnClass: "bg-blue-600 hover:bg-blue-500 shadow-blue-600/30"
        });
      });
      if (grantedReports.length === 0 && (hasP('branch_all') || reportKey === 'branch_all') && !cards.some((c) => c.href.startsWith(div.route))) {
        cards.push({
          id: "branch_reports_positions",
          title: `كافة مواقف (${entityName})`,
          category: div.label,
          desc: `إدخال وتحديث كافة مواقف (${entityName}).`,
          href: `${div.route}?tab=positions`,
          iconType: div.divisionKey === 'south' ? 'southern' : div.divisionKey === 'middle' ? 'middle' : div.divisionKey === 'western' ? 'western' : 'central',
          gradient: "from-blue-500/10 via-indigo-500/10 to-teal-500/10 hover:from-blue-500/20 hover:via-indigo-500/20 hover:to-teal-500/20",
          borderGlow: "border-blue-400/40 hover:border-blue-500 shadow-xl hover:shadow-blue-500/20",
          iconBg: "bg-blue-600 text-white shadow-blue-600/30",
          badgeStyle: "bg-blue-500/20 text-blue-700 dark:text-blue-300 border-blue-500/30",
          btnLabel: `دخول للمواقف`,
          btnClass: "bg-blue-600 hover:bg-blue-500 shadow-blue-600/30"
        });
      }
    }

    // فروع التوزيع في حال لم يتم تحديد موقف مخصص
    if (cards.length === 0 && (user.externalType === 'branch' || entityName.startsWith('فرع ') || entityName === 'هيأة توزيع بغداد')) {
      const branchDiv = getDivisionForBranch(entityName);
      const divRoute = branchDiv.route || '/departments/central';
      const divName = (branchDiv as any).label || (branchDiv as any).divisionName || 'شعبة المتابعة';
      cards.push({
        id: "branch_positions",
        title: `مواقف وسجلات (${entityName})`,
        category: divName,
        desc: `متابعة وتحديث المواقف اليومية والميدانية الخاصة بـ (${entityName}).`,
        href: `${divRoute}?tab=positions`,
        iconType: branchDiv.divisionKey === 'south' ? 'southern' : branchDiv.divisionKey === 'middle' ? 'middle' : branchDiv.divisionKey === 'western' ? 'western' : 'central',
        gradient: "from-blue-500/10 via-indigo-500/10 to-teal-500/10 hover:from-blue-500/20 hover:via-indigo-500/20 hover:to-teal-500/20",
        borderGlow: "border-blue-400/40 hover:border-blue-500 shadow-xl hover:shadow-blue-500/20",
        iconBg: "bg-blue-600 text-white shadow-blue-600/30",
        badgeStyle: "bg-blue-500/20 text-blue-700 dark:text-blue-300 border-blue-500/30",
        btnLabel: `دخول لمواقف (${entityName})`,
        btnClass: "bg-blue-600 hover:bg-blue-500 shadow-blue-600/30"
      });
    }

    // إذا لم تتوفر أي بطاقة نهائياً بعد كل الفحوصات، يتم توجيهه للاستعلامات كإجراء افتراضي آمن
    if (cards.length === 0) {
      cards.push({
        id: "inquiries",
        title: "متابعة الاستعلامات",
        category: "الاستعلامات والتنسيق",
        desc: `تسجيل المراجعين، تدقيق الهويات، ومتابعة الإجراءات الخاصة بـ (${entityName}).`,
        href: "/departments/central?tab=inquiries",
        iconType: "search",
        gradient: "from-indigo-500/10 via-purple-500/10 to-blue-500/10 hover:from-indigo-500/20 hover:via-purple-500/20 hover:to-blue-500/20",
        borderGlow: "border-indigo-400/40 hover:border-indigo-500 shadow-xl hover:shadow-indigo-500/20",
        iconBg: "bg-indigo-600 text-white shadow-indigo-600/30",
        badgeStyle: "bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
        btnLabel: "دخول لمتابعة الاستعلامات",
        btnClass: "bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/30"
      });
    }

    return cards;
}

/**
 * التحقق من صلاحية وصول المستخدم الخارجي للمسار والتبويب المطلوب
 */
/** تبويبات خاصة بكادر الشعبة الداخلي — لا تظهر للجهات الخارجية أبداً (الموقف الصباحي، بريد/تقييم/سجل الموظفين، الدوام...) */
export const EXTERNAL_INTERNAL_ONLY_TABS = [
    'morning_status', 'staff_mail', 'staff_evaluations', 'staff_activity_log', 'stationery',
    'attendance', 'leaves', 'time_offs', 'missions', 'overtime', 'work_duties', 'absences', 'sick_leaves',
    'suggestions', 'unit_admin',
];

export function canExternalUserAccessPath(user: any, pathname: string, currentTab?: string): boolean {
    if (!user) return false;
    if (pathname === '/') return true;
    if (currentTab && EXTERNAL_INTERNAL_ONLY_TABS.includes(currentTab)) return false;

    const cards = getExternalUserCards(user);

    for (const card of cards) {
        const [cardPath, queryPart] = card.href.split('?');
        if (pathname === cardPath) {
            if (!queryPart) return true;
            const params = new URLSearchParams(queryPart);
            const reqTab = params.get('tab');
            if (!reqTab) return true;
            if (reqTab === currentTab) return true;
            // النقل الأهلي: التنقل بين المواقف الممنوحة للجهة ووحدات الاعتمادية/المنع
            if (cardPath === '/departments/private-transport' && currentTab &&
                ['home', 'unit_accreditation', 'unit_bans', 'reliability', 'accreditation_stations', 'drivers', 'ban_lift', 'tanker_reports'].includes(currentTab)) {
                return true;
            }

            // في شعب المواقف، السماح بتبويبات المواقف الفرعية إن وجدت
            if ((reqTab === 'positions' || ['admin', 'products', 'factories', 'stations'].includes(reqTab)) && 
                (!currentTab || currentTab === 'positions' || ['admin', 'products', 'factories', 'stations'].includes(currentTab))) {
                return true;
            }
        }
    }

    return false;
}



/**
 * شعبة الموظف حسب جدول الملاك الرسمي فقط (بالاسم أو اسم المستخدم)، أو '' إن لم يكن من الملاك.
 * لا يعود لشعبة افتراضية (بخلاف getExactCoordinationDivision)، فيصلح للتمييز الصارم بين كادر القسم والجهات الخارجية.
 */
export function getRosterDivision(user: any): string {
    if (!user) return '';
    const cleanName = normalizeEntityString(user.name || user.displayName || '');
    const cleanUser = String(user.username || '').toLowerCase().trim();
    const staff = STAFF_DATA.find((s: any) =>
        (cleanName && normalizeEntityString(s.name) === cleanName) ||
        (cleanUser && String(s.id || '').toLowerCase() === cleanUser)
    );
    return staff?.department ? String(staff.department) : '';
}

/**
 * موظف في شعبة المتابعة المركزية أو شعبة الإدارة (أصحاب الاستعلامات): يرى كل الجهات مع فلتر لجهة معينة،
 * حتى لو بقيت في حسابه حقول جهة خارجية قديمة (اسم الشعبة يحتوي «هيأة توزيع بغداد» فكان يُعامل كجهة خارجية).
 */
export function isInquiriesDivisionStaff(user: any): boolean {
    if (!user) return false;
    if (user.accountType === 'internal') return true;
    const src = [getRosterDivision(user), user.department, user.workplace].filter(Boolean).map(String).join(' ');
    return /شعبة المتابعة المركزية|الإدارة والحاسبة|الادارة والحاسبة/.test(src);
}
