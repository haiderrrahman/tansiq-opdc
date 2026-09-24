const fs = require('fs');

const pathLayout = 'src/components/DashboardLayout.tsx';
let layoutContent = fs.readFileSync(pathLayout, 'utf8');
if (!layoutContent.includes('LayoutDashboard')) {
  layoutContent = layoutContent.replace('import { Home,', 'import { Home, LayoutDashboard,');
  fs.writeFileSync(pathLayout, layoutContent);
}

const pathUsers = 'src/app/users/page.tsx';
let usersContent = fs.readFileSync(pathUsers, 'utf8');

const newGroups = `const PERMISSION_GROUPS = [
  {
    title: 'شعبة الإدارة والحاسبة',
    permissions: [
      { key: 'admin_and_it', label: 'الرئيسية (الإدارة والحاسبة)', shortLabel: 'الرئيسية', indent: 0 },
      { key: 'admin_incoming_mail', label: 'البريد الوارد (الإدارة)', shortLabel: 'البريد الوارد', indent: 1 },
      { key: 'admin_outgoing_mail', label: 'البريد الصادر (الإدارة)', shortLabel: 'البريد الصادر', indent: 1 },
      { key: 'admin_instructions', label: 'التعليمات والتعاميم (الإدارة)', shortLabel: 'التعليمات والتعاميم', indent: 1 },
      { key: 'admin_forms', label: 'ملء المعلومات (الإدارة)', shortLabel: 'ملء المعلومات', indent: 1 },
      { key: 'admin_stationery', label: 'القرطاسية (الإدارة)', shortLabel: 'القرطاسية', indent: 1 },
      { key: 'u_fingerprint', label: 'وحدة البصمة', shortLabel: 'وحدة البصمة', indent: 1 },
      { key: 'u_incoming', label: 'وحدة الوارد', shortLabel: 'وحدة الوارد', indent: 1 },
      { key: 'u_outgoing', label: 'وحدة الصادر', shortLabel: 'وحدة الصادر', indent: 1 },
      { key: 'u_archive', label: 'وحدة الارشفة', shortLabel: 'وحدة الارشفة', indent: 1 },
      { key: 'u_papers', label: 'وحدة الاوراق', shortLabel: 'وحدة الاوراق', indent: 1 },
      { key: 'u_archive_mgmt', label: 'وحدة ادارة الارشفة', shortLabel: 'وحدة ادارة الارشفة', indent: 1 },
    ]
  },
  {
    title: 'الشعبة اللوجستية',
    permissions: [
      { key: 'logistics_follow_up', label: 'الرئيسية (الشعبة اللوجستية)', shortLabel: 'الرئيسية للشعبة', indent: 0 },
      { key: 'logistics_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1 },
      { key: 'logistics_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1 },
      { key: 'logistics_instructions_circulars', label: 'التعليمات والتعاميم', shortLabel: 'التعليمات والتعاميم', indent: 1 },
      { key: 'logistics_forms', label: 'ملء المعلومات', shortLabel: 'ملء المعلومات', indent: 1 },
      { key: 'logistics_stationery', label: 'القرطاسية', shortLabel: 'القرطاسية', indent: 1 },
      { key: 'committees', label: 'إدارة اللجان', shortLabel: 'إدارة اللجان', indent: 1 },
      { key: 'generators', label: 'المولدات السكنية', shortLabel: 'المولدات السكنية', indent: 1 },
      { key: 'minister', label: 'تقارير السيد الوزير', shortLabel: 'تقارير السيد الوزير', indent: 1 },
      { key: 'deputy', label: 'تقارير السيد الوكيل', shortLabel: 'تقارير السيد الوكيل', indent: 1 },
      { key: 'archive', label: 'الصادر والوارد', shortLabel: 'الصادر والوارد', indent: 1 },
    ]
  },
  {
    title: 'أقسام المتابعة (الجنوبية وواسط)',
    permissions: [
      { key: 'southern_follow_up', label: 'الرئيسية (الجنوبية)', shortLabel: 'الرئيسية للشعبة', indent: 0 },
      { key: 'southern_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1 },
      { key: 'southern_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1 },
      { key: 'southern_instructions_circulars', label: 'التعليمات والتعاميم', shortLabel: 'التعليمات والتعاميم', indent: 1 },
      { key: 'southern_forms', label: 'ملء المعلومات', shortLabel: 'ملء المعلومات', indent: 1 },
      { key: 'southern_stationery', label: 'القرطاسية', shortLabel: 'القرطاسية', indent: 1 },
      { key: 'southern_positions', label: 'المواقف (الجنوبية)', shortLabel: 'المواقف', indent: 1 },
      { key: 'southern_admin', label: 'الإدارية والأمنية (الجنوبية)', shortLabel: 'الإدارية والأمنية', indent: 2 },
      { key: 'southern_products', label: 'حركة المنتجات (الجنوبية)', shortLabel: 'حركة المنتجات', indent: 2 },
      { key: 'southern_factories', label: 'المعامل والدوائر (الجنوبية)', shortLabel: 'المعامل والدوائر', indent: 2 },
      { key: 'southern_stations', label: 'المحطات والمولدات (الجنوبية)', shortLabel: 'المحطات والمولدات', indent: 2 },
      { key: 'u_depots_south', label: 'وحدة متابعة المستودعات (الجنوبية)', shortLabel: 'المستودعات', indent: 1 },
      { key: 'u_tech_south', label: 'وحدة المتابعة الفنية (الجنوبية)', shortLabel: 'الفنية', indent: 1 },
    ]
  },
  {
    title: 'أقسام المتابعة (الفرات الأوسط)',
    permissions: [
      { key: 'middle_euphrates_follow_up', label: 'الرئيسية (الفرات الأوسط)', shortLabel: 'الرئيسية للشعبة', indent: 0 },
      { key: 'middle_euphrates_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1 },
      { key: 'middle_euphrates_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1 },
      { key: 'middle_euphrates_instructions_circulars', label: 'التعليمات والتعاميم', shortLabel: 'التعليمات والتعاميم', indent: 1 },
      { key: 'middle_euphrates_forms', label: 'ملء المعلومات', shortLabel: 'ملء المعلومات', indent: 1 },
      { key: 'middle_euphrates_stationery', label: 'القرطاسية', shortLabel: 'القرطاسية', indent: 1 },
      { key: 'middle_euphrates_positions', label: 'المواقف (الفرات الأوسط)', shortLabel: 'المواقف', indent: 1 },
      { key: 'middle_euphrates_admin', label: 'الإدارية والأمنية (الفرات الأوسط)', shortLabel: 'الإدارية والأمنية', indent: 2 },
      { key: 'middle_euphrates_products', label: 'حركة المنتجات (الفرات الأوسط)', shortLabel: 'حركة المنتجات', indent: 2 },
      { key: 'middle_euphrates_factories', label: 'المعامل والدوائر (الفرات الأوسط)', shortLabel: 'المعامل والدوائر', indent: 2 },
      { key: 'middle_euphrates_stations', label: 'المحطات والمولدات (الفرات الأوسط)', shortLabel: 'المحطات والمولدات', indent: 2 },
      { key: 'u_depots_middle', label: 'وحدة متابعة المستودعات (الفرات الأوسط)', shortLabel: 'المستودعات', indent: 1 },
      { key: 'u_tech_middle', label: 'وحدة المتابعة الفنية (الفرات الأوسط)', shortLabel: 'الفنية', indent: 1 },
    ]
  },
  {
    title: 'أقسام المتابعة (المركزية)',
    permissions: [
      { key: 'central_follow_up', label: 'الرئيسية (المركزية)', shortLabel: 'الرئيسية للشعبة', indent: 0 },
      { key: 'central_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1 },
      { key: 'central_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1 },
      { key: 'central_instructions_circulars', label: 'التعليمات والتعاميم', shortLabel: 'التعليمات والتعاميم', indent: 1 },
      { key: 'central_forms', label: 'ملء المعلومات', shortLabel: 'ملء المعلومات', indent: 1 },
      { key: 'central_stationery', label: 'القرطاسية', shortLabel: 'القرطاسية', indent: 1 },
      { key: 'admin_inquiries', label: 'متابعة الاستعلامات', shortLabel: 'متابعة الاستعلامات', indent: 1 },
      { key: 'central_positions', label: 'المواقف (المركزية)', shortLabel: 'المواقف', indent: 1 },
      { key: 'central_admin', label: 'الإدارية والأمنية (المركزية)', shortLabel: 'الإدارية والأمنية', indent: 2 },
      { key: 'central_products', label: 'حركة المنتجات (المركزية)', shortLabel: 'حركة المنتجات', indent: 2 },
      { key: 'central_factories', label: 'المعامل والدوائر (المركزية)', shortLabel: 'المعامل والدوائر', indent: 2 },
      { key: 'central_stations', label: 'المحطات والمولدات (المركزية)', shortLabel: 'المحطات والمولدات', indent: 2 },
      { key: 'u_tech_hq', label: 'وحدة المتابعة الفنية في مقر الشركة', shortLabel: 'الفنية (المقر)', indent: 1 },
      { key: 'u_tech_baghdad', label: 'وحدة المتابعة الفنية لهيأة توزيع بغداد', shortLabel: 'الفنية (بغداد)', indent: 1 },
      { key: 'u_elec_stations', label: 'وحدة متابعة محطات الكهرباء', shortLabel: 'محطات الكهرباء', indent: 1 },
      { key: 'u_depots_private_trans', label: 'وحدة متابعة المستودعات والنقل الاهلي', shortLabel: 'المستودعات والنقل', indent: 1 },
      { key: 'u_heavy_trans', label: 'وحدة متابعة نشاط النقل الثقيل', shortLabel: 'النقل الثقيل', indent: 1 },
    ]
  },
  {
    title: 'أقسام المتابعة (الغربية)',
    permissions: [
      { key: 'western_follow_up', label: 'الرئيسية (الغربية)', shortLabel: 'الرئيسية للشعبة', indent: 0 },
      { key: 'western_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1 },
      { key: 'western_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1 },
      { key: 'western_instructions_circulars', label: 'التعليمات والتعاميم', shortLabel: 'التعليمات والتعاميم', indent: 1 },
      { key: 'western_forms', label: 'ملء المعلومات', shortLabel: 'ملء المعلومات', indent: 1 },
      { key: 'western_stationery', label: 'القرطاسية', shortLabel: 'القرطاسية', indent: 1 },
      { key: 'western_positions', label: 'المواقف (الغربية)', shortLabel: 'المواقف', indent: 1 },
      { key: 'western_admin', label: 'الإدارية والأمنية (الغربية)', shortLabel: 'الإدارية والأمنية', indent: 2 },
      { key: 'western_products', label: 'حركة المنتجات (الغربية)', shortLabel: 'حركة المنتجات', indent: 2 },
      { key: 'western_factories', label: 'المعامل والدوائر (الغربية)', shortLabel: 'المعامل والدوائر', indent: 2 },
      { key: 'western_stations', label: 'المحطات والمولدات (الغربية)', shortLabel: 'المحطات والمولدات', indent: 2 },
      { key: 'u_returns_private', label: 'وحدة المستردات والشركات الناقلة الاهلية', shortLabel: 'مستردات', indent: 1 },
      { key: 'u_tech_western', label: 'وحدة المتابعة الفنية (الغربية)', shortLabel: 'الفنية', indent: 1 },
    ]
  },
  {
    title: 'شعبة متابعة الحوضيات',
    permissions: [
      { key: 'tankers_follow_up', label: 'الرئيسية (الحوضيات)', shortLabel: 'الرئيسية', indent: 0 },
      { key: 'tankers_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1 },
      { key: 'tankers_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1 },
      { key: 'tankers_instructions_circulars', label: 'التعليمات والتعاميم', shortLabel: 'التعليمات والتعاميم', indent: 1 },
      { key: 'tankers_forms', label: 'ملء المعلومات', shortLabel: 'ملء المعلومات', indent: 1 },
      { key: 'tankers_stationery', label: 'القرطاسية', shortLabel: 'القرطاسية', indent: 1 },
      { key: 'tankers_chat', label: 'مجموعة المشرفين / الطلبات', shortLabel: 'مجموعة المشرفين', indent: 1 },
      { key: 'tankers_corrections', label: 'طلبات تصحيح المواقع', shortLabel: 'طلبات التصحيح', indent: 1 },
      { key: 'u_tankers_baghdad', label: 'وحدة متابعة الحوضيات / بغداد وواسط', shortLabel: 'حوضيات بغداد', indent: 1 },
      { key: 'u_tankers_middle', label: 'وحدة متابعة الحوضيات / الفرات الاوسط', shortLabel: 'حوضيات فرات أوسط', indent: 1 },
      { key: 'u_tankers_ban', label: 'وحدة متابعة المنع', shortLabel: 'المنع', indent: 1 },
      { key: 'u_tankers_restrictions', label: 'وحدة وضع ورفع القيد', shortLabel: 'القيود', indent: 1 },
    ]
  },
  {
    title: 'شعبة متابعة النقل الأهلي',
    permissions: [
      { key: 'private_transport', label: 'الرئيسية (النقل الأهلي)', shortLabel: 'الرئيسية', indent: 0 },
      { key: 'private_transport_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1 },
      { key: 'private_transport_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1 },
      { key: 'private_transport_instructions_circulars', label: 'التعليمات والتعاميم', shortLabel: 'التعليمات والتعاميم', indent: 1 },
      { key: 'private_transport_forms', label: 'ملء المعلومات', shortLabel: 'ملء المعلومات', indent: 1 },
      { key: 'private_transport_stationery', label: 'القرطاسية', shortLabel: 'القرطاسية', indent: 1 },
      { key: 'private_transport_drivers', label: 'موقف السواق الأهليين', shortLabel: 'موقف السواق الأهليين', indent: 1 },
      { key: 'private_transport_reliability', label: 'موقف اعتمادية الحوضيات', shortLabel: 'اعتمادية الحوضيات', indent: 1 },
      { key: 'private_transport_accreditation_stations', label: 'اعتمادية المحطات الأهلية', shortLabel: 'اعتمادية المحطات الأهلية', indent: 1 },
      { key: 'private_transport_ban_lift', label: 'المنع ورفع المنع', shortLabel: 'المنع ورفع المنع', indent: 1 },
      { key: 'private_transport_tanker_reports', label: 'الحوادث والمعوقات', shortLabel: 'الحوادث والمعوقات', indent: 1 },
      { key: 'private_transport_admin_communications', label: 'المخاطبات الإدارية', shortLabel: 'المخاطبات الإدارية', indent: 1 },
      { key: 'u_loading_sites', label: 'وحدة متابعة مواقع التحميل والتفريغ', shortLabel: 'مواقع التحميل', indent: 1 },
      { key: 'u_admin', label: 'وحدة الادارة (النقل الاهلي)', shortLabel: 'الإدارة', indent: 1 },
      { key: 'u_stats', label: 'وحدة الاحصائية', shortLabel: 'الاحصائية', indent: 1 },
    ]
  },
  {
    title: 'وحدة الجودة وتقييم الأداء المؤسسي',
    permissions: [
      { key: 'performance_spss', label: 'وحدة تقييم الأداء (الرئيسية)', shortLabel: 'الرئيسية', indent: 0 },
      { key: 'performance_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1 },
      { key: 'performance_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1 },
      { key: 'performance_instructions_circulars', label: 'التعليمات والتعاميم', shortLabel: 'التعليمات والتعاميم', indent: 1 },
      { key: 'performance_forms', label: 'ملء المعلومات', shortLabel: 'ملء المعلومات', indent: 1 },
      { key: 'performance_stationery', label: 'القرطاسية', shortLabel: 'القرطاسية', indent: 1 },
    ]
  },
  {
    title: 'متابعة القسم',
    permissions: [
      { key: 'department_followup', label: 'الرئيسية للقسم', shortLabel: 'الرئيسية للقسم', indent: 0 },
      { key: 'mail_tracking', label: 'متابعة إنجاز البريد', shortLabel: 'متابعة إنجاز البريد', indent: 1 },
      { key: 'national_center_reports', label: 'الموقف الكلي للشعب', shortLabel: 'الموقف الكلي للشعب', indent: 1 },
    ]
  }
];`;

const startIdx = usersContent.indexOf('const PERMISSION_GROUPS = [');
const endIdx = usersContent.indexOf('];\n\nconst ALL_PERMISSIONS') + 2;

if (startIdx !== -1 && endIdx !== -1) {
  usersContent = usersContent.substring(0, startIdx) + newGroups + usersContent.substring(endIdx);
  fs.writeFileSync(pathUsers, usersContent);
  console.log("Updated PERMISSION_GROUPS in users/page.tsx");
} else {
  console.log("Could not find PERMISSION_GROUPS in users/page.tsx");
}
