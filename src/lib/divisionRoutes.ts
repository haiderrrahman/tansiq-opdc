import { isSameDepartment } from '@/lib/departments';

export interface EmployeeDivisionLink {
  href: string;
  divisionName: string;
  unitName?: string;
}

const DIVISION_ROUTE_CATALOG: Array<{ match: string; href: string; label: string }> = [
  { match: 'الإدارة والحاسبة', href: '/departments/admin', label: 'شعبة الإدارة والحاسبة' },
  { match: 'شعبة المتابعة اللوجستية', href: '/departments/logistics', label: 'شعبة المتابعة اللوجستية' },
  { match: 'شعبة متابعة النقل الأهلي', href: '/departments/private-transport', label: 'شعبة متابعة النقل الأهلي' },
  { match: 'شعبة متابعة الحوضيات', href: '/departments/tankers', label: 'شعبة متابعة الحوضيات' },
  { match: 'شعبة متابعة الجنوبية وواسط', href: '/departments/southern', label: 'شعبة متابعة المنطقة الجنوبية وفرع واسط' },
  { match: 'شعبة متابعة الفرات الاوسط', href: '/departments/middle-euphrates', label: 'شعبة متابعة فروع الفرات الأوسط' },
  { match: 'المتابعة المركزية', href: '/departments/central', label: 'شعبة المتابعة المركزية' },
  { match: 'متابعة الغربية وكركوك', href: '/departments/western', label: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى' },
  { match: 'وحدة الجودة وتقييم الأداء المؤسسي', href: '/departments/performance', label: 'وحدة الجودة وتقييم الأداء المؤسسي' },
  { match: 'وحدة تقييم الأداء', href: '/departments/performance', label: 'وحدة الجودة وتقييم الأداء المؤسسي' },
  { match: 'مكتب مدير القسم', href: '/departments/department-followup', label: 'مكتب مدير القسم' },
  { match: 'وحدة المكتب', href: '/departments/office-unit', label: 'وحدة المكتب' },
];

export function resolveEmployeeDivisionLink(userObj: any): EmployeeDivisionLink | null {
  if (!userObj || userObj.accountType === 'external' || userObj.isExternalEntity) return null;

  const rawDept = String(userObj.department || (Array.isArray(userObj.workplace) ? userObj.workplace[0] : userObj.workplace) || '').trim();
  const rawUnit = String(userObj.unit || '').trim();
  const combined = `${rawDept} ${rawUnit}`.trim();
  if (!combined) return null;

  for (const item of DIVISION_ROUTE_CATALOG) {
    if (isSameDepartment(rawDept, item.match) || isSameDepartment(combined, item.match)) {
      return {
        href: item.href,
        divisionName: rawDept || item.label,
        unitName: rawUnit && rawUnit !== rawDept ? rawUnit : undefined,
      };
    }
  }

  // مطابقة نصية مرنة للأسماء المختصرة
  if (combined.includes('لوجست')) return { href: '/departments/logistics', divisionName: rawDept || 'شعبة المتابعة اللوجستية', unitName: rawUnit || undefined };
  if (combined.includes('حوضيات')) return { href: '/departments/tankers', divisionName: rawDept || 'شعبة متابعة الحوضيات', unitName: rawUnit || undefined };
  if (combined.includes('نقل') && combined.includes('أهلي')) return { href: '/departments/private-transport', divisionName: rawDept || 'شعبة متابعة النقل الأهلي', unitName: rawUnit || undefined };
  if (combined.includes('جنوب') || combined.includes('واسط')) return { href: '/departments/southern', divisionName: rawDept || 'شعبة متابعة المنطقة الجنوبية وفرع واسط', unitName: rawUnit || undefined };
  if (combined.includes('فرات')) return { href: '/departments/middle-euphrates', divisionName: rawDept || 'شعبة متابعة فروع الفرات الأوسط', unitName: rawUnit || undefined };
  if (combined.includes('غرب') || combined.includes('كركوك') || combined.includes('ديالى')) return { href: '/departments/western', divisionName: rawDept || 'شعبة متابعة المنطقة الغربية', unitName: rawUnit || undefined };
  if (combined.includes('مركز') || combined.includes('بغداد')) return { href: '/departments/central', divisionName: rawDept || 'شعبة المتابعة المركزية', unitName: rawUnit || undefined };
  if (combined.includes('جود') || combined.includes('تقييم')) return { href: '/departments/performance', divisionName: rawDept || 'وحدة الجودة وتقييم الأداء المؤسسي', unitName: rawUnit || undefined };
  if (combined.includes('إدارة') || combined.includes('ادارة') || combined.includes('حاسب') || combined.includes('بصم')) {
    return { href: '/departments/admin', divisionName: rawDept || 'شعبة الإدارة والحاسبة', unitName: rawUnit || undefined };
  }
  if (combined.includes('مكتب المدير') || combined.includes('مدير القسم')) {
    return { href: '/departments/department-followup', divisionName: rawDept || 'مكتب مدير القسم', unitName: rawUnit || undefined };
  }

  return null;
}
