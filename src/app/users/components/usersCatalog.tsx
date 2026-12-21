"use client";

import React from "react";
import {
  Briefcase,
  Lock,
  Users,
  ShieldCheck,
  Lightbulb,
  History,
  Home,
  Archive,
  BookOpen,
  ClipboardList,
  PenTool,
  Fingerprint,
  Mail,
  Send,
  FileText,
  Settings,
  Radio,
  Zap,
  Cpu,
  UserCheck,
  User,
  MapPin,
  Droplet,
  Factory,
  Warehouse,
  Wrench,
  Truck,
  MessageSquare,
  LayoutDashboard,
  BarChart,
  CheckSquare,
  BarChart3,
  Building,
  Scale,
  FileSpreadsheet,
  ClipboardCheck,
  CheckCircle,
  Plane,
  Calendar,
  Clock,
  Table2,
  Network,
  Award,
  GraduationCap,
  TrendingUp,
  Globe,
  ShieldAlert,
  Sun,
  Phone,
  Droplets,
  Navigation,
  Building2,
  Layers,
  Flame,
  AlertTriangle,
  Activity,
  X,
  Plus,
  Search,
  Bell,
  Ban,
} from "lucide-react";
import { BRANCH_REPORTS, DIVISION_LABELS } from "@/lib/branchReports";


// تشكيلات وشعب ووحدات قسم التنسيق والمتابعة المركزي الرسمية فقط
export const PERMISSION_GROUPS = [
  {
    title: 'شعبة الإدارة والحاسبة',
    divisionKey: 'admin_and_it',
    permissions: [
      { key: 'admin_and_it', label: 'الرئيسية (الإدارة والحاسبة)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'admin_morning_status', label: 'الموقف الصباحي لكادر شعبة الإدارة', shortLabel: 'الموقف الصباحي للشعبة', indent: 1, icon: <Sun className="w-4 h-4 text-amber-400" /> },
      { key: 'admin_forms', label: 'ملء المعلومات والاستمارات', shortLabel: 'الاستمارات والمعلومات', indent: 1, icon: <ClipboardList className="w-4 h-4 text-emerald-400" /> },
      { key: 'admin_instructions', label: 'التعليمات والتعاميم المركزية', shortLabel: 'التعليمات والتعاميم', indent: 1, icon: <BookOpen className="w-4 h-4 text-blue-400" /> },
      { key: 'admin_stationery', label: 'احتياجات الشعبة (الإدارة)', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
      { key: 'admin_archive', label: 'البريد الوارد والصادر (الإدارة)', shortLabel: 'البريد الوارد والصادر', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'admin_incoming_mail', label: 'البريد الوارد (الإدارة)', shortLabel: 'البريد الوارد', indent: 2, icon: <Mail className="w-4 h-4 text-indigo-400" /> },
      { key: 'admin_outgoing_mail', label: 'البريد الصادر (الإدارة)', shortLabel: 'البريد الصادر', indent: 2, icon: <Send className="w-4 h-4 text-teal-400" /> },
      { key: 'u_fingerprint', label: 'وحدة البصمة', shortLabel: 'وحدة البصمة', indent: 1, icon: <Fingerprint className="w-4 h-4" /> },
      { key: 'fp_morning_status', label: 'الموقف الصباحي المركزي لكافة الشعب (البصمة)', shortLabel: 'الموقف الصباحي لكافة الشعب', indent: 2, icon: <Sun className="w-4 h-4 text-amber-400" /> },
      { key: 'fp_attendance', label: 'حضور الموظفين (البصمة)', shortLabel: 'حضور الموظفين', indent: 2, icon: <CheckCircle className="w-4 h-4" /> },
      { key: 'fp_missions', label: 'الايفادات (البصمة)', shortLabel: 'الايفادات', indent: 2, icon: <Plane className="w-4 h-4" /> },
      { key: 'fp_leaves', label: 'الاجازات (البصمة)', shortLabel: 'الاجازات', indent: 2, icon: <Calendar className="w-4 h-4" /> },
      { key: 'fp_time_offs', label: 'الزمنيات (البصمة)', shortLabel: 'الزمنيات', indent: 2, icon: <Clock className="w-4 h-4" /> },
      { key: 'fp_overtime', label: 'الساعات الاضافية (البصمة)', shortLabel: 'الساعات الاضافية', indent: 2, icon: <Clock className="w-4 h-4" /> },
      { key: 'fp_work_duties', label: 'واجبات العمل (البصمة)', shortLabel: 'واجبات العمل', indent: 2, icon: <Briefcase className="w-4 h-4" /> },
      { key: 'fp_absences', label: 'الغيابات (البصمة)', shortLabel: 'الغيابات', indent: 2, icon: <X className="w-4 h-4" /> },
      { key: 'fp_sick_leaves', label: 'المرضيات (البصمة)', shortLabel: 'المرضيات', indent: 2, icon: <Plus className="w-4 h-4" /> },
      { key: 'fp_staff_table', label: 'ملاك ومنتسبي القسم (البصمة)', shortLabel: 'الملاك ومنتسبي القسم', indent: 2, icon: <Table2 className="w-4 h-4" /> },
      { key: 'u_incoming', label: 'وحدة الوارد', shortLabel: 'وحدة الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'u_outgoing', label: 'وحدة الصادر', shortLabel: 'وحدة الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'u_archive', label: 'وحدة الأرشفة', shortLabel: 'وحدة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'u_papers', label: 'وحدة الإبراق والأوراق الرسمية', shortLabel: 'وحدة الإبراق والأوراق الرسمية', indent: 1, icon: <Radio className="w-4 h-4" /> },
      { key: 'admin_inquiries', label: 'الاستعلامات وشؤون المواطنين (الإدارة)', shortLabel: 'الاستعلامات وشؤون المواطنين', indent: 1, icon: <Search className="w-4 h-4 text-indigo-400" /> },
      { key: 'hdr_admin_staff_tools', label: 'متابعة موظفي الشعبة', isHeader: true, indent: 1 },
      { key: 'admin_staff_mail', label: 'بريد موظفي الشعبة المحال (الإدارة)', shortLabel: 'بريد الموظفين المحال', indent: 2, sensitive: true, icon: <Mail className="w-4 h-4 text-amber-400" /> },
      { key: 'admin_staff_evaluations', label: 'تقييم موظفي الشعبة (الإدارة) — العرض للاطلاع، والإضافة/الاعتماد للتقييم', shortLabel: 'تقييم موظفي الشعبة', indent: 2, sensitive: true, icon: <Award className="w-4 h-4 text-yellow-400" /> },
      { key: 'admin_staff_activity_log', label: 'سجل عمليات وحركات موظفي الشعبة (الإدارة)', shortLabel: 'سجل العمليات والحركات', indent: 2, sensitive: true, icon: <Activity className="w-4 h-4 text-cyan-400" /> },
    ]
  },
  {
    title: 'شعبة المتابعة اللوجستية',
    divisionKey: 'logistics_follow_up',
    permissions: [
      { key: 'logistics_follow_up', label: 'الرئيسية (الشعبة اللوجستية)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'logistics_morning_status', label: 'الموقف الصباحي للشعبة (اللوجستية)', shortLabel: 'الموقف الصباحي للشعبة', indent: 1, icon: <Sun className="w-4 h-4 text-amber-400" /> },
      { key: 'logistics_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'logistics_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'committees', label: 'وحدة متابعة اللجان التحقيقية', shortLabel: 'اللجان التحقيقية والدائمية', indent: 1, icon: <ShieldCheck className="w-4 h-4" /> },
      { key: 'committees_alert', label: 'تنبيه وإشعار اللجان الدوري (المسرحي)', shortLabel: 'تنبيه اللجان الدوري', indent: 2, icon: <Bell className="w-4 h-4 text-amber-400" /> },
      { key: 'electronic_systems', label: 'وحدة المتابعة التقنية للأنظمة', shortLabel: 'المتابعة التقنية للأنظمة', indent: 1, icon: <Cpu className="w-4 h-4" /> },
      { key: 'correspondence', label: 'وحدة متابعة اجابات المراسلات', shortLabel: 'اجابات المراسلات', indent: 1, icon: <MessageSquare className="w-4 h-4" /> },
      { key: 'logistics_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
      { key: 'minister', label: 'تقارير السيد الوزير', shortLabel: 'تقارير الوزير', indent: 2, icon: <FileText className="w-4 h-4" /> },
      { key: 'deputy', label: 'تقارير السيد الوكيل', shortLabel: 'تقارير الوكيل', indent: 2, icon: <FileText className="w-4 h-4" /> },
      { key: 'generators', label: 'المولدات السكنية', shortLabel: 'المولدات السكنية', indent: 2, icon: <Zap className="w-4 h-4" /> },
      { key: 'hdr_logistics_staff_tools', label: 'متابعة موظفي الشعبة', isHeader: true, indent: 1 },
      { key: 'logistics_staff_mail', label: 'بريد موظفي الشعبة المحال (اللوجستية)', shortLabel: 'بريد الموظفين المحال', indent: 2, sensitive: true, icon: <Mail className="w-4 h-4 text-amber-400" /> },
      { key: 'logistics_staff_evaluations', label: 'تقييم موظفي الشعبة (اللوجستية) — العرض للاطلاع، والإضافة/الاعتماد للتقييم', shortLabel: 'تقييم موظفي الشعبة', indent: 2, sensitive: true, icon: <Award className="w-4 h-4 text-yellow-400" /> },
      { key: 'logistics_staff_activity_log', label: 'سجل عمليات وحركات موظفي الشعبة (اللوجستية)', shortLabel: 'سجل العمليات والحركات', indent: 2, sensitive: true, icon: <Activity className="w-4 h-4 text-cyan-400" /> },
      { key: 'logistics_suggestions', label: 'اقتراحات موظفي الشعبة (اللوجستية)', shortLabel: 'اقتراحات الموظفين', indent: 2, sensitive: true, icon: <Lightbulb className="w-4 h-4 text-yellow-400" /> },
    ]
  },
  {
    title: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
    divisionKey: 'southern_follow_up',
    permissions: [
      { key: 'southern_follow_up', label: 'الرئيسية (الجنوبية)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'southern_morning_status', label: 'الموقف الصباحي للشعبة (الجنوبية)', shortLabel: 'الموقف الصباحي للشعبة', indent: 1, icon: <Sun className="w-4 h-4 text-amber-400" /> },
      { key: 'southern_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'southern_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'southern_archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'u_depots_south', label: 'وحدة المستودعات والشركات الناقلة', shortLabel: 'المستودعات والشركات', indent: 1, icon: <Warehouse className="w-4 h-4" /> },
      { key: 'u_tech_south', label: 'وحدة المتابعة الفنية', shortLabel: 'المتابعة الفنية', indent: 1, icon: <Wrench className="w-4 h-4" /> },
      { key: 'southern_positions', label: 'المواقف', shortLabel: 'المواقف وسجلات الفرع', indent: 1, icon: <FileSpreadsheet className="w-4 h-4" /> },
      { key: 'southern_admin', label: 'الإدارة والأمن', shortLabel: 'الإدارة والأمن', indent: 2, icon: <ShieldCheck className="w-4 h-4" /> },
      { key: 'southern_products', label: 'حركة المنتجات', shortLabel: 'حركة المنتجات', indent: 2, icon: <Droplet className="w-4 h-4" /> },
      { key: 'southern_factories', label: 'المعامل ودوائر الدولة', shortLabel: 'المعامل ودوائر الدولة', indent: 2, icon: <Factory className="w-4 h-4" /> },
      { key: 'southern_stations', label: 'المحطات والمولدات', shortLabel: 'المحطات والمولدات', indent: 2, icon: <Zap className="w-4 h-4" /> },
      { key: 'southern_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
      { key: 'hdr_southern_staff_tools', label: 'متابعة موظفي الشعبة', isHeader: true, indent: 1 },
      { key: 'southern_staff_mail', label: 'بريد موظفي الشعبة المحال (الجنوبية)', shortLabel: 'بريد الموظفين المحال', indent: 2, sensitive: true, icon: <Mail className="w-4 h-4 text-amber-400" /> },
      { key: 'southern_staff_evaluations', label: 'تقييم موظفي الشعبة (الجنوبية) — العرض للاطلاع، والإضافة/الاعتماد للتقييم', shortLabel: 'تقييم موظفي الشعبة', indent: 2, sensitive: true, icon: <Award className="w-4 h-4 text-yellow-400" /> },
      { key: 'southern_staff_activity_log', label: 'سجل عمليات وحركات موظفي الشعبة (الجنوبية)', shortLabel: 'سجل العمليات والحركات', indent: 2, sensitive: true, icon: <Activity className="w-4 h-4 text-cyan-400" /> },
      { key: 'southern_suggestions', label: 'اقتراحات موظفي الشعبة (الجنوبية)', shortLabel: 'اقتراحات الموظفين', indent: 2, sensitive: true, icon: <Lightbulb className="w-4 h-4 text-yellow-400" /> },
    ]
  },
  {
    title: 'شعبة متابعة فروع الفرات الأوسط',
    divisionKey: 'middle_euphrates_follow_up',
    permissions: [
      { key: 'middle_euphrates_follow_up', label: 'الرئيسية (الفرات الأوسط)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'middle_euphrates_morning_status', label: 'الموقف الصباحي للشعبة (الفرات الأوسط)', shortLabel: 'الموقف الصباحي للشعبة', indent: 1, icon: <Sun className="w-4 h-4 text-amber-400" /> },
      { key: 'middle_euphrates_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'middle_euphrates_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'middle_euphrates_archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'u_depots_middle', label: 'وحدة متابعة المستودعات', shortLabel: 'متابعة المستودعات', indent: 1, icon: <Warehouse className="w-4 h-4" /> },
      { key: 'u_tech_middle', label: 'وحدة المتابعة الفنية', shortLabel: 'المتابعة الفنية', indent: 1, icon: <Wrench className="w-4 h-4" /> },
      { key: 'middle_euphrates_positions', label: 'المواقف', shortLabel: 'المواقف وسجلات الفرع', indent: 1, icon: <FileSpreadsheet className="w-4 h-4" /> },
      { key: 'middle_euphrates_admin', label: 'الإدارة والأمن', shortLabel: 'الإدارة والأمن', indent: 2, icon: <ShieldCheck className="w-4 h-4" /> },
      { key: 'middle_euphrates_products', label: 'حركة المنتجات', shortLabel: 'حركة المنتجات', indent: 2, icon: <Droplet className="w-4 h-4" /> },
      { key: 'middle_euphrates_factories', label: 'المعامل ودوائر الدولة', shortLabel: 'المعامل ودوائر الدولة', indent: 2, icon: <Factory className="w-4 h-4" /> },
      { key: 'middle_euphrates_stations', label: 'المحطات والمولدات', shortLabel: 'المحطات والمولدات', indent: 2, icon: <Zap className="w-4 h-4" /> },
      { key: 'middle_euphrates_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
      { key: 'hdr_middle_euphrates_staff_tools', label: 'متابعة موظفي الشعبة', isHeader: true, indent: 1 },
      { key: 'middle_euphrates_staff_mail', label: 'بريد موظفي الشعبة المحال (الفرات الأوسط)', shortLabel: 'بريد الموظفين المحال', indent: 2, sensitive: true, icon: <Mail className="w-4 h-4 text-amber-400" /> },
      { key: 'middle_euphrates_staff_evaluations', label: 'تقييم موظفي الشعبة (الفرات الأوسط) — العرض للاطلاع، والإضافة/الاعتماد للتقييم', shortLabel: 'تقييم موظفي الشعبة', indent: 2, sensitive: true, icon: <Award className="w-4 h-4 text-yellow-400" /> },
      { key: 'middle_euphrates_staff_activity_log', label: 'سجل عمليات وحركات موظفي الشعبة (الفرات الأوسط)', shortLabel: 'سجل العمليات والحركات', indent: 2, sensitive: true, icon: <Activity className="w-4 h-4 text-cyan-400" /> },
      { key: 'middle_euphrates_suggestions', label: 'اقتراحات موظفي الشعبة (الفرات الأوسط)', shortLabel: 'اقتراحات الموظفين', indent: 2, sensitive: true, icon: <Lightbulb className="w-4 h-4 text-yellow-400" /> },
    ]
  },
  {
    title: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
    divisionKey: 'central_follow_up',
    permissions: [
      { key: 'central_follow_up', label: 'الرئيسية (المركزية)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'central_morning_status', label: 'الموقف الصباحي للشعبة (المركزية)', shortLabel: 'الموقف الصباحي للشعبة', indent: 1, icon: <Sun className="w-4 h-4 text-amber-400" /> },
      { key: 'central_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'central_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'central_archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'u_tech_hq', label: 'وحدة المتابعة العامة في مقر الشركة', shortLabel: 'المتابعة العامة', indent: 1, icon: <Building className="w-4 h-4" /> },
      { key: 'u_tech_baghdad', label: 'وحدة المتابعة الفنية لهيأة توزيع بغداد', shortLabel: 'المتابعة الفنية لبغداد', indent: 1, icon: <Wrench className="w-4 h-4" /> },
      { key: 'u_elec_stations', label: 'وحدة متابعة محطات الكهرباء', shortLabel: 'محطات الكهرباء', indent: 1, icon: <Zap className="w-4 h-4" /> },
      { key: 'u_depots_private_trans', label: 'وحدة متابعة المستودعات والشركات الناقلة', shortLabel: 'المستودعات والشركات', indent: 1, icon: <Warehouse className="w-4 h-4" /> },
      { key: 'u_heavy_trans', label: 'وحدة متابعة نشاط النقل والتكييل', shortLabel: 'النقل والتكييل', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'central_positions', label: 'المواقف', shortLabel: 'المواقف والسجلات', indent: 1, icon: <FileSpreadsheet className="w-4 h-4" /> },
      { key: 'central_admin', label: 'الإدارة والأمن', shortLabel: 'الإدارة والأمن', indent: 2, icon: <ShieldCheck className="w-4 h-4" /> },
      { key: 'central_products', label: 'حركة المنتجات', shortLabel: 'حركة المنتجات', indent: 2, icon: <Droplet className="w-4 h-4" /> },
      { key: 'central_factories', label: 'المعامل ودوائر الدولة', shortLabel: 'المعامل ودوائر الدولة', indent: 2, icon: <Factory className="w-4 h-4" /> },
      { key: 'central_stations', label: 'المحطات والمولدات', shortLabel: 'المحطات والمولدات', indent: 2, icon: <Zap className="w-4 h-4" /> },
      { key: 'central_inquiries', label: 'متابعة الاستعلامات (المركزية)', shortLabel: 'متابعة الاستعلامات', indent: 1, icon: <Search className="w-4 h-4 text-indigo-400" /> },
      { key: 'central_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
      { key: 'hdr_central_staff_tools', label: 'متابعة موظفي الشعبة', isHeader: true, indent: 1 },
      { key: 'central_staff_mail', label: 'بريد موظفي الشعبة المحال (المركزية)', shortLabel: 'بريد الموظفين المحال', indent: 2, sensitive: true, icon: <Mail className="w-4 h-4 text-amber-400" /> },
      { key: 'central_staff_evaluations', label: 'تقييم موظفي الشعبة (المركزية) — العرض للاطلاع، والإضافة/الاعتماد للتقييم', shortLabel: 'تقييم موظفي الشعبة', indent: 2, sensitive: true, icon: <Award className="w-4 h-4 text-yellow-400" /> },
      { key: 'central_staff_activity_log', label: 'سجل عمليات وحركات موظفي الشعبة (المركزية)', shortLabel: 'سجل العمليات والحركات', indent: 2, sensitive: true, icon: <Activity className="w-4 h-4 text-cyan-400" /> },
      { key: 'central_suggestions', label: 'اقتراحات موظفي الشعبة (المركزية)', shortLabel: 'اقتراحات الموظفين', indent: 2, sensitive: true, icon: <Lightbulb className="w-4 h-4 text-yellow-400" /> },
    ]
  },
  {
    title: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
    divisionKey: 'western_follow_up',
    permissions: [
      { key: 'western_follow_up', label: 'الرئيسية (الغربية)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'western_morning_status', label: 'الموقف الصباحي للشعبة (الغربية)', shortLabel: 'الموقف الصباحي للشعبة', indent: 1, icon: <Sun className="w-4 h-4 text-amber-400" /> },
      { key: 'western_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'western_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'western_archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'u_depots_west', label: 'وحدة المستودعات والشركات الناقلة', shortLabel: 'المستودعات والشركات', indent: 1, icon: <Warehouse className="w-4 h-4" /> },
      { key: 'u_tech_west', label: 'وحدة المتابعة الفنية', shortLabel: 'المتابعة الفنية', indent: 1, icon: <Wrench className="w-4 h-4" /> },
      { key: 'western_positions', label: 'المواقف', shortLabel: 'المواقف وسجلات الفرع', indent: 1, icon: <FileSpreadsheet className="w-4 h-4" /> },
      { key: 'western_admin', label: 'الإدارة والأمن', shortLabel: 'الإدارة والأمن', indent: 2, icon: <ShieldCheck className="w-4 h-4" /> },
      { key: 'western_products', label: 'حركة المنتجات', shortLabel: 'حركة المنتجات', indent: 2, icon: <Droplet className="w-4 h-4" /> },
      { key: 'western_factories', label: 'المعامل ودوائر الدولة', shortLabel: 'المعامل ودوائر الدولة', indent: 2, icon: <Factory className="w-4 h-4" /> },
      { key: 'western_stations', label: 'المحطات والمولدات', shortLabel: 'المحطات والمولدات', indent: 2, icon: <Zap className="w-4 h-4" /> },
      { key: 'western_hse', label: 'الصحة والسلامة والبيئة (HSE)', shortLabel: 'الصحة والسلامة والبيئة', indent: 2, icon: <ShieldAlert className="w-4 h-4 text-emerald-400" /> },
      { key: 'western_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
      { key: 'hdr_western_staff_tools', label: 'متابعة موظفي الشعبة', isHeader: true, indent: 1 },
      { key: 'western_staff_mail', label: 'بريد موظفي الشعبة المحال (الغربية)', shortLabel: 'بريد الموظفين المحال', indent: 2, sensitive: true, icon: <Mail className="w-4 h-4 text-amber-400" /> },
      { key: 'western_staff_evaluations', label: 'تقييم موظفي الشعبة (الغربية) — العرض للاطلاع، والإضافة/الاعتماد للتقييم', shortLabel: 'تقييم موظفي الشعبة', indent: 2, sensitive: true, icon: <Award className="w-4 h-4 text-yellow-400" /> },
      { key: 'western_staff_activity_log', label: 'سجل عمليات وحركات موظفي الشعبة (الغربية)', shortLabel: 'سجل العمليات والحركات', indent: 2, sensitive: true, icon: <Activity className="w-4 h-4 text-cyan-400" /> },
      { key: 'western_suggestions', label: 'اقتراحات موظفي الشعبة (الغربية)', shortLabel: 'اقتراحات الموظفين', indent: 2, sensitive: true, icon: <Lightbulb className="w-4 h-4 text-yellow-400" /> },
    ]
  },
  {
    title: 'شعبة متابعة الحوضيات',
    divisionKey: 'tankers_follow_up',
    permissions: [
      { key: 'tankers_follow_up', label: 'الرئيسية (الحوضيات)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'tankers_morning_status', label: 'الموقف الصباحي للشعبة (الحوضيات)', shortLabel: 'الموقف الصباحي للشعبة', indent: 1, icon: <Sun className="w-4 h-4 text-amber-400" /> },
      { key: 'tankers_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'tankers_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'u_tankers_archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'وحدة إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'u_tankers_baghdad', label: 'وحدة متابعة الحوضيات / بغداد', shortLabel: 'حوضيات بغداد', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'u_tankers_middle', label: 'وحدة متابعة الحوضيات / الفرات الاوسط', shortLabel: 'حوضيات الفرات الأوسط', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'u_tankers_south', label: 'وحدة متابعة الحوضيات / الجنوبية', shortLabel: 'حوضيات الجنوبية', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'u_tankers_west', label: 'وحدة متابعة الحوضيات / الغربية', shortLabel: 'حوضيات الغربية', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'tankers_system', label: 'نظام متابعة الحوضيات', shortLabel: 'نظام متابعة الحوضيات', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'tankers_chat', label: 'مجموعة المشرفين', shortLabel: 'مجموعة المشرفين', indent: 1, icon: <MessageSquare className="w-4 h-4" /> },
      { key: 'tankers_corrections', label: 'طلبات تصحيح المواقع', shortLabel: 'طلبات تصحيح المواقع', indent: 1, icon: <AlertTriangle className="w-4 h-4" /> },
      { key: 'tankers_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
      { key: 'hdr_tankers_staff_tools', label: 'متابعة موظفي الشعبة', isHeader: true, indent: 1 },
      { key: 'tankers_staff_mail', label: 'بريد موظفي الشعبة المحال (الحوضيات)', shortLabel: 'بريد الموظفين المحال', indent: 2, sensitive: true, icon: <Mail className="w-4 h-4 text-amber-400" /> },
      { key: 'tankers_staff_evaluations', label: 'تقييم موظفي الشعبة (الحوضيات) — العرض للاطلاع، والإضافة/الاعتماد للتقييم', shortLabel: 'تقييم موظفي الشعبة', indent: 2, sensitive: true, icon: <Award className="w-4 h-4 text-yellow-400" /> },
      { key: 'tankers_staff_activity_log', label: 'سجل عمليات وحركات موظفي الشعبة (الحوضيات)', shortLabel: 'سجل العمليات والحركات', indent: 2, sensitive: true, icon: <Activity className="w-4 h-4 text-cyan-400" /> },
      { key: 'tankers_suggestions', label: 'اقتراحات موظفي الشعبة (الحوضيات)', shortLabel: 'اقتراحات الموظفين', indent: 2, sensitive: true, icon: <Lightbulb className="w-4 h-4 text-yellow-400" /> },
    ]
  },
  {
    title: 'شعبة النقل الأهلي',
    divisionKey: 'private_transport',
    permissions: [
      { key: 'private_transport', label: 'الرئيسية للشعبة (النقل الأهلي)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'private_transport_morning_status', label: 'الموقف الصباحي للشعبة (النقل الأهلي)', shortLabel: 'الموقف الصباحي للشعبة', indent: 1, icon: <Sun className="w-4 h-4 text-amber-400" /> },
      { key: 'u_admin', label: 'الوحدة الإدارية (النقل الأهلي)', shortLabel: 'الوحدة الإدارية', indent: 1, icon: <Briefcase className="w-4 h-4" /> },
      { key: 'u_stats', label: 'وحدة الإحصاء (النقل الأهلي)', shortLabel: 'وحدة الإحصاء', indent: 1, icon: <Table2 className="w-4 h-4" /> },
      { key: 'u_loading_sites', label: 'مواقع التحميل والتفريغ (النقل الأهلي)', shortLabel: 'مواقع التحميل والتفريغ', indent: 1, icon: <Building className="w-4 h-4 text-indigo-400" /> },
      { key: 'hdr_accreditation', label: 'وحدة الاعتمادية', shortLabel: 'وحدة الاعتمادية', isHeader: true, indent: 1 },
      { key: 'private_transport_reliability', label: 'موقف اعتماد الحوضيات', shortLabel: 'اعتماد الحوضيات', indent: 2, icon: <ShieldCheck className="w-4 h-4 text-emerald-400" /> },
      { key: 'private_transport_accreditation_stations', label: 'اعتماد المحطات الأهلية', shortLabel: 'اعتماد المحطات الأهلية', indent: 2, icon: <Building className="w-4 h-4 text-indigo-400" /> },
      { key: 'private_transport_drivers', label: 'موقف السواق الأهليين', shortLabel: 'موقف السواق الأهليين', indent: 2, icon: <Users className="w-4 h-4 text-cyan-400" /> },
      { key: 'hdr_bans', label: 'وحدة المنع', shortLabel: 'وحدة المنع', isHeader: true, indent: 1 },
      { key: 'private_transport_ban_lift', label: 'المنع ورفع المنع', shortLabel: 'المنع ورفع المنع', indent: 2, icon: <Ban className="w-4 h-4 text-rose-400" /> },
      { key: 'hdr_admin', label: 'وحدة الإدارة', shortLabel: 'وحدة الإدارة', isHeader: true, indent: 1 },
      { key: 'private_transport_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 2, icon: <Mail className="w-4 h-4 text-rose-400" /> },
      { key: 'private_transport_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 2, icon: <Send className="w-4 h-4 text-sky-400" /> },
      { key: 'private_transport_archive', label: 'أرشيف ومراسلات الشعبة', shortLabel: 'أرشيف ومراسلات الشعبة', indent: 2, icon: <Archive className="w-4 h-4 text-emerald-400" /> },
      { key: 'hdr_loading_sites', label: 'وحدة متابعة مواقع التحميل والتفريغ', shortLabel: 'مواقع التحميل والتفريغ', isHeader: true, indent: 1 },
      { key: 'private_transport_tanker_reports', label: 'الحوادث والمعوقات', shortLabel: 'الحوادث والمعوقات', indent: 2, icon: <AlertTriangle className="w-4 h-4 text-amber-400" /> },
      { key: 'hdr_division_admin', label: 'إدارة وأعمال الشعبة', shortLabel: 'إدارة وأعمال الشعبة', isHeader: true, indent: 1 },
      { key: 'private_transport_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 2, icon: <PenTool className="w-4 h-4 text-purple-400" /> },
      { key: 'hdr_private_transport_staff_tools', label: 'متابعة موظفي الشعبة', isHeader: true, indent: 1 },
      { key: 'private_transport_staff_mail', label: 'بريد موظفي الشعبة المحال (النقل الأهلي)', shortLabel: 'بريد الموظفين المحال', indent: 2, sensitive: true, icon: <Mail className="w-4 h-4 text-amber-400" /> },
      { key: 'private_transport_staff_evaluations', label: 'تقييم موظفي الشعبة (النقل الأهلي) — العرض للاطلاع، والإضافة/الاعتماد للتقييم', shortLabel: 'تقييم موظفي الشعبة', indent: 2, sensitive: true, icon: <Award className="w-4 h-4 text-yellow-400" /> },
      { key: 'private_transport_staff_activity_log', label: 'سجل عمليات وحركات موظفي الشعبة (النقل الأهلي)', shortLabel: 'سجل العمليات والحركات', indent: 2, sensitive: true, icon: <Activity className="w-4 h-4 text-cyan-400" /> },
      { key: 'private_transport_suggestions', label: 'اقتراحات موظفي الشعبة (النقل الأهلي)', shortLabel: 'اقتراحات الموظفين', indent: 2, sensitive: true, icon: <Lightbulb className="w-4 h-4 text-yellow-400" /> },
    ]
  },
  {
    title: 'وحدة الجودة وتقييم الأداء المؤسسي',
    divisionKey: 'performance_spss',
    permissions: [
      { key: 'performance_spss', label: 'الرئيسية (تقييم الأداء)', shortLabel: 'الرئيسية للوحدة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'performance_morning_status', label: 'الموقف الصباحي للوحدة (الجودة والتقييم)', shortLabel: 'الموقف الصباحي للوحدة', indent: 1, icon: <Sun className="w-4 h-4 text-amber-400" /> },
      { key: 'performance_org_chart', label: 'هيكلية القسم', shortLabel: 'هيكلية القسم', indent: 1, icon: <Network className="w-4 h-4 text-violet-400" /> },
      { key: 'performance_staff_directory', label: 'جدول ملاك ومنتسبي القسم', shortLabel: 'جدول الملاك', indent: 1, icon: <Table2 className="w-4 h-4 text-orange-400" /> },
      { key: 'performance_division_heads_evaluations', label: 'تقييم مسؤولي الشعب والوكلاء', shortLabel: 'تقييم مسؤولي الشعب', indent: 1, icon: <Award className="w-4 h-4 text-amber-400" /> },
      { key: 'performance_spss_file', label: 'ملف SPSS', shortLabel: 'ملف SPSS', indent: 1, icon: <BarChart3 className="w-4 h-4 text-cyan-400" /> },
      { key: 'performance_quality', label: 'تقييم الأداء والجودة', shortLabel: 'الجودة والتقييم', indent: 1, icon: <ClipboardCheck className="w-4 h-4 text-emerald-400" /> },
      { key: 'performance_committees', label: 'لجان موظفي القسم', shortLabel: 'لجان الموظفين', indent: 1, icon: <Users className="w-4 h-4 text-teal-400" /> },
      { key: 'performance_courses', label: 'الدورات التدريبية', shortLabel: 'الدورات', indent: 1, icon: <GraduationCap className="w-4 h-4 text-indigo-400" /> },
      { key: 'performance_bonuses', label: 'العلاوات وتغيير عنوان', shortLabel: 'العلاوات وتغيير عنوان', indent: 1, icon: <TrendingUp className="w-4 h-4 text-pink-400" /> },
      { key: 'hdr_perf_admin', label: 'إدارة وأعمال الوحدة', shortLabel: 'إدارة وأعمال الوحدة', isHeader: true, indent: 1 },
      { key: 'performance_archive', label: 'البريد الوارد والصادر والأرشفة', shortLabel: 'البريد الوارد والصادر', indent: 2, icon: <Archive className="w-4 h-4 text-emerald-400" /> },
      { key: 'performance_stationery', label: 'احتياجات الوحدة', shortLabel: 'احتياجات الوحدة', indent: 2, icon: <PenTool className="w-4 h-4 text-purple-400" /> },
      { key: 'hdr_performance_staff_tools', label: 'متابعة موظفي الوحدة', isHeader: true, indent: 1 },
      { key: 'performance_staff_mail', label: 'بريد موظفي الوحدة المحال (الجودة)', shortLabel: 'بريد الموظفين المحال', indent: 2, sensitive: true, icon: <Mail className="w-4 h-4 text-amber-400" /> },
      { key: 'performance_staff_evaluations', label: 'تقييم موظفي الوحدة (الجودة) — العرض للاطلاع، والإضافة/الاعتماد للتقييم', shortLabel: 'تقييم موظفي الوحدة', indent: 2, sensitive: true, icon: <Award className="w-4 h-4 text-yellow-400" /> },
      { key: 'performance_staff_activity_log', label: 'سجل عمليات وحركات موظفي الوحدة (الجودة)', shortLabel: 'سجل العمليات والحركات', indent: 2, sensitive: true, icon: <Activity className="w-4 h-4 text-cyan-400" /> },
    ]
  },
  {
    title: 'مكتب مدير القسم / الإدارة العليا',
    divisionKey: 'department_followup',
    permissions: [
      { key: 'department_followup', label: 'الرئيسية (مكتب مدير القسم)', shortLabel: 'الرئيسية للمكتب', indent: 0, icon: <LayoutDashboard className="w-4 h-4" /> },
      { key: 'director_morning_status', label: 'الموقف الصباحي لمكتب المدير', shortLabel: 'الموقف الصباحي للمكتب', indent: 1, icon: <Sun className="w-4 h-4 text-amber-400" /> },
      { key: 'director_follow_up', label: 'نظام متابعة مكتب المدير', shortLabel: 'متابعة مكتب المدير', indent: 1, icon: <Home className="w-4 h-4 text-sky-400" /> },
      { key: 'manager_mail', label: 'بريد وتهميش مدير القسم', shortLabel: 'بريد وتهميش المدير', indent: 1, icon: <Mail className="w-4 h-4 text-rose-400" /> },
      { key: 'director_incoming_mail', label: 'البريد الوارد (مكتب المدير)', shortLabel: 'البريد الوارد للمكتب', indent: 1, icon: <Mail className="w-4 h-4 text-indigo-400" /> },
      { key: 'director_outgoing_mail', label: 'البريد الصادر (مكتب المدير)', shortLabel: 'البريد الصادر للمكتب', indent: 1, icon: <Send className="w-4 h-4 text-sky-400" /> },
      { key: 'mail_tracking', label: 'متابعة إنجاز البريد المركزي', shortLabel: 'متابعة إنجاز البريد', indent: 1, icon: <Clock className="w-4 h-4 text-indigo-400" /> },
      { key: 'evaluations', label: 'تقييم مسؤولي الشعب والوكلاء', shortLabel: 'تقييم مسؤولي الشعب', indent: 1, icon: <Award className="w-4 h-4 text-amber-400" /> },
      { key: 'national_center_reports', label: 'الموقف الكلي للشعب', shortLabel: 'الموقف الكلي للشعب', indent: 1, icon: <BarChart3 className="w-4 h-4 text-blue-400" /> },
      { key: 'stationery', label: 'احتياجات مدير القسم', shortLabel: 'احتياجات مدير القسم', indent: 1, icon: <PenTool className="w-4 h-4 text-purple-400" /> },
      { key: 'director_stationery', label: 'احتياجات مكتب المدير', shortLabel: 'احتياجات مكتب المدير', indent: 1, icon: <PenTool className="w-4 h-4 text-pink-400" /> },
      { key: 'director_leave_approvals', label: 'موافقات إجازات الموظفين (الموقف الصباحي) — الاعتماد = الموافقة على الإجازة', shortLabel: 'موافقات إجازات الموظفين', indent: 1, sensitive: true, icon: <ShieldCheck className="w-4 h-4 text-amber-400" /> },
      { key: 'director_operations_log', label: 'سجل العمليات والحركات المركزي', shortLabel: 'سجل العمليات المركزي', indent: 1, sensitive: true, icon: <Activity className="w-4 h-4 text-cyan-400" /> },
      { key: 'director_staff_mail', label: 'بريد موظفي المدير المحال', shortLabel: 'بريد موظفي المدير المحال', indent: 1, sensitive: true, icon: <Mail className="w-4 h-4 text-amber-400" /> },
      { key: 'director_staff_evaluations', label: 'تقييم موظفي المدير — العرض للاطلاع، والإضافة/الاعتماد للتقييم', shortLabel: 'تقييم موظفي المدير', indent: 1, sensitive: true, icon: <Award className="w-4 h-4 text-yellow-400" /> },
    ]
  },
  {
    title: 'وحدة المكتب',
    divisionKey: 'office_unit',
    permissions: [
      { key: 'office_unit', label: 'الرئيسية (وحدة المكتب)', shortLabel: 'الرئيسية للوحدة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'hdr_office_unit_staff_tools', label: 'متابعة موظفي الوحدة', isHeader: true, indent: 1 },
      { key: 'office_unit_staff_mail', label: 'بريد موظفي الوحدة المحال (المكتب)', shortLabel: 'بريد الموظفين المحال', indent: 2, sensitive: true, icon: <Mail className="w-4 h-4 text-amber-400" /> },
      { key: 'office_unit_staff_evaluations', label: 'تقييم موظفي الوحدة (المكتب) — العرض للاطلاع، والإضافة/الاعتماد للتقييم', shortLabel: 'تقييم موظفي الوحدة', indent: 2, sensitive: true, icon: <Award className="w-4 h-4 text-yellow-400" /> },
      { key: 'office_unit_staff_activity_log', label: 'سجل عمليات وحركات موظفي الوحدة (المكتب)', shortLabel: 'سجل العمليات والحركات', indent: 2, sensitive: true, icon: <Activity className="w-4 h-4 text-cyan-400" /> },
    ]
  },
  {
    title: 'النسخ الاحتياطي والأرشفة الأسبوعية',
    divisionKey: 'weekly_backup',
    permissions: [
      { key: 'weekly_backup', label: 'النسخ الاحتياطي والأرشفة الأسبوعية للشعبة (تنزيل ومزامنة البيانات والملفات + إشعار الخميس 11:00 صباحاً)', shortLabel: 'النسخ الاحتياطي الأسبوعي', indent: 0, icon: <Archive className="w-4 h-4 text-emerald-400" /> },
    ]
  }
];

// قاموس عناوين الصلاحيات الموروثة أو السابقة لعرضها باللغة العربية بدلاً من المفاتيح البرمجية
export const LEGACY_PERM_TITLES: Record<string, string> = {
  staff_mail: 'بريد موظفي الشعبة المحال (مفتاح قديم - الإدارة)',
  staff_evaluations: 'تقييم موظفي الشعبة (مفتاح قديم - الإدارة)',
  staff_activity_log: 'سجل حركات موظفي الشعبة (مفتاح قديم - الإدارة)',
  admin_morning_status: 'الموقف الصباحي لكادر شعبة الإدارة',
  fp_morning_status: 'الموقف الصباحي المركزي لكافة الشعب (البصمة)',
  logistics_morning_status: 'الموقف الصباحي للشعبة (اللوجستية)',
  southern_morning_status: 'الموقف الصباحي للشعبة (الجنوبية)',
  middle_euphrates_morning_status: 'الموقف الصباحي للشعبة (الفرات الأوسط)',
  central_morning_status: 'الموقف الصباحي للشعبة (المركزية)',
  western_morning_status: 'الموقف الصباحي للشعبة (الغربية)',
  tankers_morning_status: 'الموقف الصباحي للشعبة (الحوضيات)',
  private_transport_morning_status: 'الموقف الصباحي للشعبة (النقل الأهلي)',
  performance_morning_status: 'الموقف الصباحي للوحدة (الجودة والتقييم)',
  director_morning_status: 'الموقف الصباحي لمكتب المدير',
  admin_forms: 'ملء المعلومات والاستمارات (الإدارة)',
  admin_instructions: 'التعليمات والتعاميم المركزية (الإدارة)',
  admin_inquiries: 'الاستعلامات وشؤون المواطنين (الإدارة)',
  director_follow_up: 'الرئيسية (مكتب مدير القسم)',
  director_incoming_mail: 'البريد الوارد (مكتب المدير)',
  director_outgoing_mail: 'البريد الصادر (مكتب المدير)',
  director_instructions: 'التعليمات والتعاميم (مكتب المدير)',
  director_forms: 'الاستمارات والمعلومات (مكتب المدير)',
  director_stationery: 'احتياجات المكتب (مكتب المدير)',
  logistics_forms: 'الاستمارات والمعلومات (اللوجستية)',
  logistics_instructions_circulars: 'التعليمات والتعاميم (اللوجستية)',
  southern_forms: 'الاستمارات والمعلومات (الجنوبية)',
  southern_instructions_circulars: 'التعليمات والتعاميم (الجنوبية)',
  middle_euphrates_forms: 'الاستمارات والمعلومات (الفرات الأوسط)',
  middle_euphrates_instructions_circulars: 'التعليمات والتعاميم (الفرات الأوسط)',
  central_forms: 'الاستمارات والمعلومات (المركزية)',
  central_instructions_circulars: 'التعليمات والتعاميم (المركزية)',
  central_inquiries: 'متابعة الاستعلامات (المركزية)',
  western_forms: 'الاستمارات والمعلومات (الغربية)',
  western_instructions_circulars: 'التعليمات والتعاميم (الغربية)',
  tankers_forms: 'الاستمارات والمعلومات (الحوضيات)',
  tankers_instructions_circulars: 'التعليمات والتعاميم (الحوضيات)',
  private_transport_forms: 'الاستمارات والمعلومات (النقل الأهلي)',
  private_transport_instructions_circulars: 'التعليمات والتعاميم (النقل الأهلي)',
  private_transport_admin_communications: 'مراسلات وأعمال الشعبة (النقل الأهلي)',
  performance_forms: 'الاستمارات والمعلومات (الجودة)',
  performance_instructions_circulars: 'التعليمات والتعاميم (الجودة)',
  performance_incoming_mail: 'البريد الوارد (الجودة)',
  performance_outgoing_mail: 'البريد الصادر (الجودة)',
  u_tankers_ban: 'وحدة منع الحوضيات',
  u_tankers_restrictions: 'وحدة تقييد الحوضيات',
  u_depots_west: 'وحدة المستودعات والشركات الناقلة الاهلية (الغربية)',
  u_depots_western: 'وحدة المستودعات والشركات الناقلة الاهلية (الغربية)',
  u_returns_private: 'وحدة المستودعات والشركات الناقلة الاهلية (الغربية)',
  u_tech_western: 'وحدة المتابعة الفنية (الغربية)',
  u_loading_sites: 'مواقع التحميل والتفريغ',
  u_admin: 'وحدة الإدارة',
  u_stats: 'وحدة الإحصاء',
  u_archive_mgmt: 'وحدة إدارة الأرشفة',
  weekly_backup: 'النسخ الاحتياطي والأرشفة الأسبوعية للشعبة',
};

export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap(g => g.permissions).filter(p => !(p as any).isHeader);
// كل مفاتيح الصلاحيات المعروضة: صفحات الشعب + المواقف (تبويب «المواقف») — المواقف صلاحيات حقيقية ولا تُحذف عند الحفظ
export const ALL_UI_PERM_KEY_SET = new Set<string>([
  ...ALL_PERMISSIONS.map((p: any) => String(p.key)),
  ...(BRANCH_REPORTS as any[]).map((r: any) => String(r.key)),
]);

/* أنماط موحّدة لنافذة الحساب: حقول كبيرة وواضحة لضعاف البصر */
export const UX = {
  card: 'p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700',
  h: 'text-lg font-black text-slate-900 dark:text-white mb-4',
  label: 'block text-base font-bold text-slate-900 dark:text-slate-100 mb-1.5',
  opt: 'text-sm font-normal text-slate-600 dark:text-slate-400',
  hint: 'text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-6',
  input: 'w-full h-12 bg-white dark:bg-slate-950 border-2 border-slate-300 dark:border-slate-600 rounded-xl px-4 text-base font-bold text-slate-900 dark:text-white focus:outline-none focus:border-petrol-600 dark:focus:border-petrol-400',
};

export const ROLES = [
  { value: 'employee', label: 'موظف' },
  { value: 'unit_manager', label: 'مسؤول وحدة' },
  { value: 'deputy_branch_manager', label: 'وكيل مسؤول شعبة' },
  { value: 'branch_manager', label: 'مسؤول شعبة' },
  { value: 'deputy_manager_2', label: 'وكيل مدير قسم ثاني' },
  { value: 'deputy_manager_1', label: 'وكيل مدير قسم أول' },
  { value: 'department_manager', label: 'مدير قسم (إدارة عليا)' },
  { value: 'admin', label: 'المبرمج (مدير النظام - صلاحيات كاملة)' },
];

// قائمة المواقف الشهرية والتقارير المخصصة للجهات الخارجية والفروع
export const BASE_REPORTS_LIST = [
  {
    key: 'committees',
    title: 'موقف اللجان التحقيقية والدائمية',
    category: 'شعبة المتابعة اللوجستية',
    desc: 'إدخال ومتابعة وتحديث بيانات اللجان التحقيقية والدائمية وسحب التقارير الشاملة.',
    icon: <ShieldCheck className="w-5 h-5 text-cyan-500" />
  },
  {
    key: 'inquiries',
    title: 'موقف وسجل متابعة الاستعلامات وشؤون المواطنين',
    category: 'شعبة الاستعلامات والتنسيق',
    desc: 'تسجيل ومتابعة المراجعين، تدقيق الهويات، وسجلات الدخول والاستفسارات الخاصة بالجهة.',
    icon: <Search className="w-5 h-5 text-indigo-500" />
  },
  {
    key: 'minister',
    title: 'تقارير السيد الوزير',
    category: 'التقارير الوزارية',
    desc: 'إدخال وتحديث ومتابعة الموقف المرفوع لمكتب السيد الوزير الخاص بالجهة.',
    icon: <FileText className="w-5 h-5 text-blue-500" />
  },
  {
    key: 'deputy',
    title: 'تقارير السيد وكيل الوزارة',
    category: 'التقارير الوزارية',
    desc: 'إدخال وتحديث ومتابعة الموقف المرفوع لمكتب السيد الوكيل الخاص بالجهة.',
    icon: <FileSpreadsheet className="w-5 h-5 text-fuchsia-500" />
  },
  {
    key: 'generators',
    title: 'موقف وحصص المولدات السكنية',
    category: 'شعبة المتابعة اللوجستية',
    desc: 'إدخال ومتابعة موقف تجهيز وتوزيع حصص زيت الغاز للمولدات السكنية والمناطق المخدومة.',
    icon: <Zap className="w-5 h-5 text-amber-500" />
  },
  {
    key: 'fuel_reports',
    title: 'تقارير حركة المشتقات النفطية والوقود',
    category: 'شعبة حركة الوقود',
    desc: 'متابعة وتدقيق التقارير للوارد والمنصرف من المشتقات النفطية والوقود بالمحافظات.',
    icon: <Droplets className="w-5 h-5 text-rose-500" />
  },
  {
    key: 'tankers_system',
    title: 'نظام ومواقف حركة الحوضيات',
    category: 'شعبة متابعة الحوضيات',
    desc: 'متابعة حركة الحوضيات الناقلة للوقود، خطوط السير، والتحميل والتفريغ.',
    icon: <Navigation className="w-5 h-5 text-sky-500" />
  },
  {
    key: 'private_transport',
    title: 'مواقف واعتماد النقل الأهلي',
    category: 'شعبة النقل الأهلي',
    desc: 'متابعة تجديد واعتماد مركبات النقل الأهلي، السواق، المحطات، وقوائم المنع.',
    icon: <Truck className="w-5 h-5 text-yellow-500" />
  },
  {
    key: 'central_positions',
    title: 'مواقف وسجلات المتابعة المركزية',
    category: 'شعبة المتابعة المركزية وبغداد',
    desc: 'المواقف المركزية، المحطات، ومستودعات التوزيع التابعة لمقر الشركة وهيأة توزيع بغداد.',
    icon: <Building2 className="w-5 h-5 text-purple-500" />
  },
  {
    key: 'southern_positions',
    title: 'مواقف وسجلات المنطقة الجنوبية',
    category: 'شعبة متابعة الجنوبية وواسط',
    desc: 'المواقف الميدانية وحركة المنتجات والمحطات لفروع البصرة، ميسان، ذي قار، وواسط.',
    icon: <Layers className="w-5 h-5 text-emerald-500" />
  },
  {
    key: 'middle_positions',
    title: 'مواقف وسجلات الفرات الأوسط',
    category: 'شعبة متابعة الفرات الأوسط',
    desc: 'المواقف اليومية والسجلات لفروع كربلاء المقدسة، النجف الأشرف، بابل، والديوانية.',
    icon: <Flame className="w-5 h-5 text-teal-500" />
  },
  {
    key: 'western_positions',
    title: 'مواقف وسجلات المنطقة الغربية',
    category: 'شعبة متابعة المنطقة الغربية',
    desc: 'المواقف والسجلات الميدانية لفروع الأنبار، نينوى، صلاح الدين، كركوك، وديالى.',
    icon: <Building2 className="w-5 h-5 text-orange-500" />
  },
  {
    key: 'western_hse',
    title: 'موقف تقييم الأداء الشهري للسلامة والبيئة (HSE)',
    category: 'شعبة متابعة المنطقة الغربية',
    desc: 'موقف موحد (Sf – 4.5.1-01) يتضمن الجداول الثمانية والمذكرة الرسمية مع إرفاق الملفات تراكمياً.',
    icon: <ShieldAlert className="w-5 h-5 text-emerald-500" />
  },
  {
    key: 'branch_all',
    title: 'كافة مواقف وسجلات الفرع التوزيعي (شامل)',
    category: 'فروع توزيعية',
    desc: 'صلاحيات شاملة على كافة مواقف الفرع التوزيعي (الإدارة، المنتجات، المعامل، والمحطات).',
    icon: <Building className="w-5 h-5 text-indigo-500" />
  }
];

// كل موقف في النظام يظهر في تبويب «المواقف» (للأزرار والإشعار لكل موقف على حدة) — يُبنى تلقائياً من قائمة المواقف
// حتى لا يبقى موقف موجود في الشعب وغير موجود في الصلاحيات
export const REPORT_CATEGORY_LABELS: Record<string, string> = {
  admin: 'المواقف — الإدارة والأمن',
  products: 'المواقف — حركة المنتجات',
  factories: 'المواقف — المعامل ودوائر الدولة',
  stations: 'المواقف — المحطات والمولدات',
  depots: 'المواقف — المستودعات',
  electricity: 'المواقف — محطات الكهرباء',
  tech_middle: 'المواقف — المتابعة الفنية',
};
export const REPORT_PERIOD_LABELS: Record<string, string> = { daily: 'يومي', weekly: 'أسبوعي', monthly: 'شهري', bimonthly: 'كل شهرين' };
export const DETAILED_REPORTS_LIST = [
  ...BASE_REPORTS_LIST,
  ...(BRANCH_REPORTS as any[])
    .filter((r) => r?.key && !BASE_REPORTS_LIST.some((b) => b.key === r.key))
    .map((r) => ({
      key: String(r.key),
      title: String(r.title || r.key),
      category: REPORT_CATEGORY_LABELS[r.category] || 'المواقف',
      desc: `موقف ${REPORT_PERIOD_LABELS[r.period] || ''} — أزرار هذا الموقف (إضافة/تعديل/استيراد/تصدير...) وإشعار تحديثه لهذا الحساب.`.replace('  ', ' '),
      icon: <FileText className="w-5 h-5 text-indigo-500" />,
    })),
];

// مهلة لعمليات الحفظ: عند نفاد حصة Firestore يعيد SDK المحاولة بصمت فيبقى «جاري الحفظ» بلا نهاية
export function withSaveTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'deadline-exceeded' })), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

// تبويب «المواقف»: كل الشعب والوحدات — لكل شعبة صفحاتها ووحداتها ثم مواقفها (الشعب الميدانية الأربع)
export const INTERNAL_ONLY_PAGE_RE = /(morning_status|staff_mail|staff_evaluations|staff_activity_log|suggestions|stationery|leave_approvals|operations_log)/;
export const FIELD_DIVISION_OF: Record<string, 'south' | 'middle' | 'western' | 'central'> = {
  southern_follow_up: 'south', middle_euphrates_follow_up: 'middle', western_follow_up: 'western', central_follow_up: 'central',
};
export const REPORT_PERM_GROUPS: { id: string; label: string; pages: { key: string; label: string }[]; items: typeof DETAILED_REPORTS_LIST }[] =
  PERMISSION_GROUPS.map((g: any) => {
    const d = FIELD_DIVISION_OF[g.divisionKey];
    return {
      id: g.divisionKey,
      label: g.title,
      pages: (g.permissions || [])
        .filter((p: any) => !p.isHeader && !p.sensitive && p.key && !String(p.key).startsWith('hdr_') && !INTERNAL_ONLY_PAGE_RE.test(String(p.key)))
        .map((p: any) => ({ key: String(p.key), label: String(p.shortLabel || p.label || p.key) })),
      items: d ? DETAILED_REPORTS_LIST.filter((r) => {
        const br: any = (BRANCH_REPORTS as any[]).find((b) => b.key === r.key);
        return br && !BASE_REPORTS_LIST.some((b) => b.key === r.key) && (!br.allowedDivisions || br.allowedDivisions.includes(d));
      }) : ([] as typeof DETAILED_REPORTS_LIST),
    };
  });

export function CreditCardIcon(props: any) {
  return <BarChart3 {...props} />;
}

export const ASSIGNED_REPORT_OPTIONS = [
  { value: 'none', label: 'بدون تقييد موقف محدد (افتراضي - كادر داخلي يرى مواقف شعبته)', category: 'عام' },
  ...BASE_REPORTS_LIST.map(r => ({
    value: r.key,
    label: `${r.title} (${r.category})`,
    category: r.category
  }))
];

