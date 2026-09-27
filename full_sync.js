const fs = require('fs');

const usersFile = 'src/app/users/page.tsx';
let usersContent = fs.readFileSync(usersFile, 'utf8');

const updatedImports = "import { Briefcase, Users, ShieldCheck, Plus, Trash2, Edit, X, Eye, EyeOff, Search, CheckCircle2, AlertTriangle, Activity, History, Key, Home, Archive, BookOpen, ClipboardList, PenTool, Fingerprint, Mail, Send, FileText, Settings, Radio, Zap, Cpu, UserCheck, User, MapPin, Droplet, Factory, Warehouse, Wrench, RefreshCw, Truck, MessageSquare, Ban, Unlock, ArrowDownCircle, LayoutDashboard, BarChart, CheckSquare, BarChart3, Building, Scale } from 'lucide-react';";

usersContent = usersContent.replace(/import { Briefcase.*lucide-react';/g, updatedImports);

const newGroups = `const PERMISSION_GROUPS = [
  {
    title: 'شعبة الإدارة والحاسبة',
    permissions: [
      { key: 'admin_and_it', label: 'الرئيسية (الإدارة والحاسبة)', shortLabel: 'الرئيسية', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'admin_archive', label: 'البريد الوارد والصادر (الإدارة)', shortLabel: 'البريد الوارد والصادر', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'admin_services_header', label: 'الخدمات والعمليات', shortLabel: 'الخدمات', indent: 1, isHeader: true },
      { key: 'admin_instructions', label: 'التعليمات والتعاميم (الإدارة)', shortLabel: 'التعليمات والتعاميم', indent: 2, icon: <BookOpen className="w-4 h-4" /> },
      { key: 'admin_forms', label: 'ملء المعلومات (الإدارة)', shortLabel: 'ملء المعلومات', indent: 2, icon: <ClipboardList className="w-4 h-4" /> },
      { key: 'admin_stationery', label: 'القرطاسية (الإدارة)', shortLabel: 'القرطاسية', indent: 2, icon: <PenTool className="w-4 h-4" /> },
      { key: 'u_fingerprint', label: 'وحدة البصمة', shortLabel: 'وحدة البصمة', indent: 1, icon: <Fingerprint className="w-4 h-4" /> },
      { key: 'u_incoming', label: 'وحدة الوارد', shortLabel: 'وحدة الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'u_outgoing', label: 'وحدة الصادر', shortLabel: 'وحدة الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'u_archive', label: 'وحدة الارشفة', shortLabel: 'وحدة الارشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'u_papers', label: 'وحدة الاوراق', shortLabel: 'وحدة الاوراق', indent: 1, icon: <FileText className="w-4 h-4" /> },
    ]
  },
  {
    title: 'الشعبة اللوجستية',
    permissions: [
      { key: 'logistics_follow_up', label: 'الرئيسية (الشعبة اللوجستية)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'logistics_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'logistics_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'committees', label: 'وحدة متابعة اللجان التحقيقية', shortLabel: 'اللجان التحقيقية', indent: 1, icon: <ShieldCheck className="w-4 h-4" /> },
      { key: 'electronic_systems', label: 'وحدة المتابعة التقنية للأنظمة', shortLabel: 'المتابعة التقنية', indent: 1, icon: <Cpu className="w-4 h-4" /> },
      { key: 'correspondence', label: 'وحدة متابعة اجابات المراسلات', shortLabel: 'اجابات المراسلات', indent: 1, icon: <MessageSquare className="w-4 h-4" /> },
      { key: 'logistics_instructions_circulars', label: 'التعليمات والتعاميم', shortLabel: 'التعليمات والتعاميم', indent: 2, icon: <BookOpen className="w-4 h-4" /> },
      { key: 'logistics_forms', label: 'ملء المعلومات', shortLabel: 'ملء المعلومات', indent: 2, icon: <ClipboardList className="w-4 h-4" /> },
      { key: 'logistics_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 2, icon: <PenTool className="w-4 h-4" /> },
      { key: 'minister', label: 'تقارير السيد الوزير', shortLabel: 'تقارير الوزير', indent: 2, icon: <FileText className="w-4 h-4" /> },
      { key: 'deputy', label: 'تقارير السيد الوكيل', shortLabel: 'تقارير الوكيل', indent: 2, icon: <FileText className="w-4 h-4" /> },
      { key: 'generators', label: 'المولدات السكنية', shortLabel: 'المولدات السكنية', indent: 2, icon: <Zap className="w-4 h-4" /> },
    ]
  },
  {
    title: 'أقسام المتابعة (الجنوبية وواسط)',
    permissions: [
      { key: 'southern_follow_up', label: 'الرئيسية (الجنوبية)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'southern_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'southern_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'southern_archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'u_depots_south', label: 'وحدة المستودعات والشركات الناقلة', shortLabel: 'المستودعات والشركات', indent: 1, icon: <Warehouse className="w-4 h-4" /> },
      { key: 'u_tech_south', label: 'وحدة المتابعة الفنية', shortLabel: 'المتابعة الفنية', indent: 1, icon: <Wrench className="w-4 h-4" /> },
      { key: 'southern_positions', label: 'المواقف', shortLabel: 'المواقف', indent: 1, icon: <FileSpreadsheet className="w-4 h-4" /> },
      { key: 'southern_admin', label: 'الإدارة والأمن', shortLabel: 'الإدارة والأمن', indent: 2, icon: <ShieldCheck className="w-4 h-4" /> },
      { key: 'southern_products', label: 'حركة المنتجات', shortLabel: 'حركة المنتجات', indent: 2, icon: <Droplet className="w-4 h-4" /> },
      { key: 'southern_factories', label: 'المعامل ودوائر الدولة', shortLabel: 'المعامل ودوائر الدولة', indent: 2, icon: <Factory className="w-4 h-4" /> },
      { key: 'southern_stations', label: 'المحطات والمولدات', shortLabel: 'المحطات والمولدات', indent: 2, icon: <Zap className="w-4 h-4" /> },
      { key: 'southern_instructions_circulars', label: 'التعليمات والتعاميم', shortLabel: 'التعليمات والتعاميم', indent: 2, icon: <BookOpen className="w-4 h-4" /> },
      { key: 'southern_forms', label: 'ملء المعلومات', shortLabel: 'ملء المعلومات', indent: 2, icon: <ClipboardList className="w-4 h-4" /> },
      { key: 'southern_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 2, icon: <PenTool className="w-4 h-4" /> },
    ]
  },
  {
    title: 'أقسام المتابعة (الفرات الأوسط)',
    permissions: [
      { key: 'middle_euphrates_follow_up', label: 'الرئيسية (الفرات الأوسط)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'middle_euphrates_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'middle_euphrates_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'middle_euphrates_archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'u_depots_middle', label: 'وحدة متابعة المستودعات', shortLabel: 'متابعة المستودعات', indent: 1, icon: <Warehouse className="w-4 h-4" /> },
      { key: 'u_tech_middle', label: 'وحدة المتابعة الفنية', shortLabel: 'المتابعة الفنية', indent: 1, icon: <Wrench className="w-4 h-4" /> },
      { key: 'middle_euphrates_positions', label: 'المواقف', shortLabel: 'المواقف', indent: 1, icon: <FileSpreadsheet className="w-4 h-4" /> },
      { key: 'middle_euphrates_admin', label: 'الإدارة والأمن', shortLabel: 'الإدارة والأمن', indent: 2, icon: <ShieldCheck className="w-4 h-4" /> },
      { key: 'middle_euphrates_products', label: 'حركة المنتجات', shortLabel: 'حركة المنتجات', indent: 2, icon: <Droplet className="w-4 h-4" /> },
      { key: 'middle_euphrates_factories', label: 'المعامل ودوائر الدولة', shortLabel: 'المعامل ودوائر الدولة', indent: 2, icon: <Factory className="w-4 h-4" /> },
      { key: 'middle_euphrates_stations', label: 'المحطات والمولدات', shortLabel: 'المحطات والمولدات', indent: 2, icon: <Zap className="w-4 h-4" /> },
      { key: 'middle_euphrates_instructions_circulars', label: 'التعليمات والتعاميم', shortLabel: 'التعليمات والتعاميم', indent: 2, icon: <BookOpen className="w-4 h-4" /> },
      { key: 'middle_euphrates_forms', label: 'ملء المعلومات', shortLabel: 'ملء المعلومات', indent: 2, icon: <ClipboardList className="w-4 h-4" /> },
      { key: 'middle_euphrates_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 2, icon: <PenTool className="w-4 h-4" /> },
    ]
  },
  {
    title: 'أقسام المتابعة (المركزية)',
    permissions: [
      { key: 'central_follow_up', label: 'الرئيسية (المركزية)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'central_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'central_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'central_archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'u_tech_hq', label: 'وحدة المتابعة العامة في مقر الشركة', shortLabel: 'المتابعة العامة', indent: 1, icon: <Building className="w-4 h-4" /> },
      { key: 'u_tech_baghdad', label: 'وحدة المتابعة الفنية لهيأة توزيع بغداد', shortLabel: 'المتابعة الفنية', indent: 1, icon: <Wrench className="w-4 h-4" /> },
      { key: 'u_elec_stations', label: 'وحدة متابعة محطات الكهرباء', shortLabel: 'محطات الكهرباء', indent: 1, icon: <Zap className="w-4 h-4" /> },
      { key: 'u_depots_private_trans', label: 'وحدة متابعة المستودعات والشركات الناقلة', shortLabel: 'المستودعات والشركات', indent: 1, icon: <Warehouse className="w-4 h-4" /> },
      { key: 'u_heavy_trans', label: 'وحدة متابعة نشاط النقل والتكييل', shortLabel: 'النقل والتكييل', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'central_positions', label: 'المواقف', shortLabel: 'المواقف', indent: 1, icon: <FileSpreadsheet className="w-4 h-4" /> },
      { key: 'central_admin', label: 'الإدارة والأمن', shortLabel: 'الإدارة والأمن', indent: 2, icon: <ShieldCheck className="w-4 h-4" /> },
      { key: 'central_products', label: 'حركة المنتجات', shortLabel: 'حركة المنتجات', indent: 2, icon: <Droplet className="w-4 h-4" /> },
      { key: 'central_factories', label: 'المعامل ودوائر الدولة', shortLabel: 'المعامل ودوائر الدولة', indent: 2, icon: <Factory className="w-4 h-4" /> },
      { key: 'central_stations', label: 'المحطات والمولدات', shortLabel: 'المحطات والمولدات', indent: 2, icon: <Zap className="w-4 h-4" /> },
      { key: 'admin_inquiries', label: 'متابعة الاستعلامات', shortLabel: 'الاستعلامات', indent: 2, icon: <Search className="w-4 h-4" /> },
      { key: 'central_instructions_circulars', label: 'التعليمات والتعاميم', shortLabel: 'التعليمات والتعاميم', indent: 2, icon: <BookOpen className="w-4 h-4" /> },
      { key: 'central_forms', label: 'ملء المعلومات', shortLabel: 'ملء المعلومات', indent: 2, icon: <ClipboardList className="w-4 h-4" /> },
      { key: 'central_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 2, icon: <PenTool className="w-4 h-4" /> },
    ]
  },
  {
    title: 'أقسام المتابعة (الغربية)',
    permissions: [
      { key: 'western_follow_up', label: 'الرئيسية (الغربية)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'western_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'western_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'western_archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'u_depots_west', label: 'وحدة المستودعات والشركات الناقلة', shortLabel: 'المستودعات والشركات', indent: 1, icon: <Warehouse className="w-4 h-4" /> },
      { key: 'u_tech_west', label: 'وحدة المتابعة الفنية', shortLabel: 'المتابعة الفنية', indent: 1, icon: <Wrench className="w-4 h-4" /> },
      { key: 'western_positions', label: 'المواقف', shortLabel: 'المواقف', indent: 1, icon: <FileSpreadsheet className="w-4 h-4" /> },
      { key: 'western_admin', label: 'الإدارة والأمن', shortLabel: 'الإدارة والأمن', indent: 2, icon: <ShieldCheck className="w-4 h-4" /> },
      { key: 'western_products', label: 'حركة المنتجات', shortLabel: 'حركة المنتجات', indent: 2, icon: <Droplet className="w-4 h-4" /> },
      { key: 'western_factories', label: 'المعامل ودوائر الدولة', shortLabel: 'المعامل ودوائر الدولة', indent: 2, icon: <Factory className="w-4 h-4" /> },
      { key: 'western_stations', label: 'المحطات والمولدات', shortLabel: 'المحطات والمولدات', indent: 2, icon: <Zap className="w-4 h-4" /> },
      { key: 'western_instructions_circulars', label: 'التعليمات والتعاميم', shortLabel: 'التعليمات والتعاميم', indent: 2, icon: <BookOpen className="w-4 h-4" /> },
      { key: 'western_forms', label: 'ملء المعلومات', shortLabel: 'ملء المعلومات', indent: 2, icon: <ClipboardList className="w-4 h-4" /> },
      { key: 'western_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 2, icon: <PenTool className="w-4 h-4" /> },
    ]
  },
  {
    title: 'شعبة متابعة الحوضيات',
    permissions: [
      { key: 'tankers_follow_up', label: 'الرئيسية (الحوضيات)', shortLabel: 'الرئيسية', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'tankers_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'tankers_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'u_tankers_archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'u_tankers_baghdad', label: 'وحدة متابعة الحوضيات / بغداد', shortLabel: 'حوضيات بغداد', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'u_tankers_middle', label: 'وحدة متابعة الحوضيات / الفرات الاوسط', shortLabel: 'حوضيات فرات أوسط', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'u_tankers_south', label: 'وحدة متابعة الحوضيات / الجنوبية', shortLabel: 'حوضيات الجنوبية', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'u_tankers_west', label: 'وحدة متابعة الحوضيات / الغربية', shortLabel: 'حوضيات الغربية', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'tankers_system', label: 'نظام متابعة الحوضيات', shortLabel: 'نظام الحوضيات', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'tankers_chat', label: 'مجموعة المشرفين', shortLabel: 'المشرفين', indent: 1, icon: <MessageSquare className="w-4 h-4" /> },
      { key: 'tankers_corrections', label: 'طلبات تصحيح المواقع', shortLabel: 'طلبات التصحيح', indent: 1, icon: <AlertTriangle className="w-4 h-4" /> },
      { key: 'tankers_instructions_circulars', label: 'التعليمات والتعاميم', shortLabel: 'التعليمات والتعاميم', indent: 2, icon: <BookOpen className="w-4 h-4" /> },
      { key: 'tankers_forms', label: 'ملء المعلومات', shortLabel: 'ملء المعلومات', indent: 2, icon: <ClipboardList className="w-4 h-4" /> },
      { key: 'tankers_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 2, icon: <PenTool className="w-4 h-4" /> },
    ]
  },
  {
    title: 'شعبة متابعة النقل الأهلي',
    permissions: [
      { key: 'private_transport', label: 'الرئيسية (النقل الأهلي)', shortLabel: 'الرئيسية', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'private_transport_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'private_transport_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'private_transport_archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'private_transport_drivers', label: 'موقف السواق الأهليين', shortLabel: 'موقف السواق الأهليين', indent: 1, icon: <Users className="w-4 h-4" /> },
      { key: 'private_transport_reliability', label: 'موقف اعتمادية الحوضيات', shortLabel: 'اعتمادية الحوضيات', indent: 1, icon: <ShieldCheck className="w-4 h-4" /> },
      { key: 'private_transport_accreditation_stations', label: 'اعتمادية المحطات الأهلية', shortLabel: 'اعتمادية المحطات الأهلية', indent: 1, icon: <Building className="w-4 h-4" /> },
      { key: 'private_transport_ban_lift', label: 'المنع ورفع المنع', shortLabel: 'المنع ورفع المنع', indent: 1, icon: <Ban className="w-4 h-4" /> },
      { key: 'private_transport_tanker_reports', label: 'الحوادث والمعوقات', shortLabel: 'الحوادث والمعوقات', indent: 1, icon: <AlertTriangle className="w-4 h-4" /> },
      { key: 'private_transport_instructions_circulars', label: 'التعليمات والتعاميم', shortLabel: 'التعليمات والتعاميم', indent: 2, icon: <BookOpen className="w-4 h-4" /> },
      { key: 'private_transport_forms', label: 'ملء المعلومات', shortLabel: 'ملء المعلومات', indent: 2, icon: <ClipboardList className="w-4 h-4" /> },
      { key: 'private_transport_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 2, icon: <PenTool className="w-4 h-4" /> },
    ]
  },
  {
    title: 'وحدة الجودة وتقييم الأداء المؤسسي',
    permissions: [
      { key: 'performance_spss', label: 'وحدة تقييم الأداء (الرئيسية)', shortLabel: 'الرئيسية', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'performance_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'performance_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'performance_archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'performance_employees', label: 'إدارة الموظفين', shortLabel: 'الموظفين', indent: 1, icon: <Users className="w-4 h-4" /> },
      { key: 'performance_committees', label: 'الموقف الشهري للجان', shortLabel: 'الموقف الشهري', indent: 1, icon: <Users className="w-4 h-4" /> },
      { key: 'performance_spss_file', label: 'ملف SPSS', shortLabel: 'SPSS', indent: 1, icon: <BarChart3 className="w-4 h-4" /> },
      { key: 'performance_quality', label: 'تقييم الأداء والجودة', shortLabel: 'الجودة', indent: 1, icon: <ClipboardCheck className="w-4 h-4" /> },
      { key: 'performance_instructions_circulars', label: 'التعليمات والتعاميم', shortLabel: 'التعليمات والتعاميم', indent: 2, icon: <BookOpen className="w-4 h-4" /> },
      { key: 'performance_forms', label: 'ملء المعلومات', shortLabel: 'ملء المعلومات', indent: 2, icon: <ClipboardList className="w-4 h-4" /> },
      { key: 'performance_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 2, icon: <PenTool className="w-4 h-4" /> },
    ]
  },
  {
    title: 'متابعة القسم',
    permissions: [
      { key: 'department_followup', label: 'الرئيسية للقسم', shortLabel: 'الرئيسية للقسم', indent: 0, icon: <LayoutDashboard className="w-4 h-4" /> },
      { key: 'mail_tracking', label: 'متابعة إنجاز البريد', shortLabel: 'متابعة إنجاز البريد', indent: 1, icon: <CheckSquare className="w-4 h-4" /> },
      { key: 'national_center_reports', label: 'الموقف الكلي للشعب', shortLabel: 'الموقف الكلي للشعب', indent: 1, icon: <BarChart3 className="w-4 h-4" /> },
    ]
  }
];`;

usersContent = usersContent.replace(/const PERMISSION_GROUPS = \[[\s\S]*?\];\n/, newGroups + '\n');
fs.writeFileSync(usersFile, usersContent);

// NOW Fix DashboardLayout to show EXACTLY these permissions in the sidebar.
let layoutFile = 'src/components/DashboardLayout.tsx';
let layoutContent = fs.readFileSync(layoutFile, 'utf8');
const layoutImports = updatedImports;
layoutContent = layoutContent.replace(/import { Briefcase.*lucide-react';/g, layoutImports);

fs.writeFileSync(layoutFile, layoutContent);
