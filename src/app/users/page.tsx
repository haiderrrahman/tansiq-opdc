"use client";

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { db, auth } from '@/lib/firebase';
import { collection, onSnapshot, doc, updateDoc, setDoc, deleteDoc, serverTimestamp, query, orderBy, limit } from 'firebase/firestore';
import { createUserWithEmailAndPassword, getAuth as getClientAuth } from 'firebase/auth';
import { initializeApp as initClientApp, getApps as getClientApps } from 'firebase/app';
import { 
  Briefcase, Users, ShieldCheck, Plus, Trash2, Edit, X, Eye, EyeOff, Search, 
  CheckCircle2, AlertTriangle, Activity, History, Key, Home, Archive, BookOpen, 
  ClipboardList, PenTool, Fingerprint, Mail, Send, FileText, Settings, Radio, 
  Zap, Cpu, UserCheck, User, MapPin, Droplet, Factory, Warehouse, Wrench, 
  RefreshCw, Truck, MessageSquare, Ban, Unlock, ArrowDownCircle, LayoutDashboard, 
  BarChart, CheckSquare, BarChart3, Building, Scale, FileSpreadsheet, ClipboardCheck, 
  CheckCircle, Check, Plane, Calendar, Clock, Table2, Network, Award, GraduationCap, 
  TrendingUp, Globe, Filter, ChevronDown, Bell, BellOff, Sparkles, ShieldAlert 
} from 'lucide-react';
import { 
  normalizeDepartmentName, OFFICIAL_DEPARTMENTS, EXTERNAL_COMPANY_ENTITIES, 
  OFFICIAL_COORDINATION_DIVISIONS, EXTERNAL_HEADQUARTERS_COMMISSIONS, EXTERNAL_PROVINCIAL_BRANCHES,
  isExternalInquiryUser, isExternalEntityUser, isCoordinationStaff, getUserExternalEntity, 
  getUserExternalEntities, isCoordinationDepartment, getMatchedExternalEntity, 
  PROVINCIAL_BRANCHES, getDivisionForBranch, extractBranchFromWorkplace 
} from '@/lib/departments';
import { STAFF_DATA } from '@/lib/staffData';
import { logActivity } from '@/lib/activityLog';

function getSecondaryAuth() {
  const secondaryAppName = 'SecondaryAuthAdmin';
  const apps = getClientApps();
  const existing = apps.find(a => a.name === secondaryAppName);
  const secondaryApp = existing || initClientApp({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyBKpnBPnCfZPmxC4bHHVIkwMjAZzrOsEvM",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "logsty.firebaseapp.com",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "logsty",
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "logsty.firebasestorage.app",
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "316817883279",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:316817883279:web:598eed53666499edb670fa"
  }, secondaryAppName);
  return getClientAuth(secondaryApp);
}

// تشكيلات وشعب ووحدات قسم التنسيق والمتابعة المركزي الرسمية فقط
const PERMISSION_GROUPS = [
  {
    title: 'شعبة الإدارة والحاسبة',
    divisionKey: 'admin_and_it',
    permissions: [
      { key: 'admin_and_it', label: 'الرئيسية (الإدارة والحاسبة)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'admin_stationery', label: 'احتياجات الشعبة (الإدارة)', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
      { key: 'admin_archive', label: 'البريد الوارد والصادر (الإدارة)', shortLabel: 'البريد الوارد والصادر', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'u_fingerprint', label: 'وحدة البصمة', shortLabel: 'وحدة البصمة', indent: 1, icon: <Fingerprint className="w-4 h-4" /> },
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
    ]
  },
  {
    title: 'شعبة المتابعة اللوجستية',
    divisionKey: 'logistics_follow_up',
    permissions: [
      { key: 'logistics_follow_up', label: 'الرئيسية (الشعبة اللوجستية)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'logistics_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'logistics_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'committees', label: 'وحدة متابعة اللجان التحقيقية', shortLabel: 'اللجان التحقيقية والدائمية', indent: 1, icon: <ShieldCheck className="w-4 h-4" /> },
      { key: 'electronic_systems', label: 'وحدة المتابعة التقنية للأنظمة', shortLabel: 'المتابعة التقنية للأنظمة', indent: 1, icon: <Cpu className="w-4 h-4" /> },
      { key: 'correspondence', label: 'وحدة متابعة اجابات المراسلات', shortLabel: 'اجابات المراسلات', indent: 1, icon: <MessageSquare className="w-4 h-4" /> },
      { key: 'logistics_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
      { key: 'minister', label: 'تقارير السيد الوزير', shortLabel: 'تقارير الوزير', indent: 2, icon: <FileText className="w-4 h-4" /> },
      { key: 'deputy', label: 'تقارير السيد الوكيل', shortLabel: 'تقارير الوكيل', indent: 2, icon: <FileText className="w-4 h-4" /> },
      { key: 'generators', label: 'المولدات السكنية', shortLabel: 'المولدات السكنية', indent: 2, icon: <Zap className="w-4 h-4" /> },
    ]
  },
  {
    title: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
    divisionKey: 'southern_follow_up',
    permissions: [
      { key: 'southern_follow_up', label: 'الرئيسية (الجنوبية)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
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
    ]
  },
  {
    title: 'شعبة متابعة فروع الفرات الأوسط',
    divisionKey: 'middle_euphrates_follow_up',
    permissions: [
      { key: 'middle_euphrates_follow_up', label: 'الرئيسية (الفرات الأوسط)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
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
    ]
  },
  {
    title: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
    divisionKey: 'central_follow_up',
    permissions: [
      { key: 'central_follow_up', label: 'الرئيسية (المركزية)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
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
      { key: 'central_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
    ]
  },
  {
    title: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
    divisionKey: 'western_follow_up',
    permissions: [
      { key: 'western_follow_up', label: 'الرئيسية (الغربية)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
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
      { key: 'western_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
    ]
  },
  {
    title: 'شعبة متابعة الحوضيات',
    divisionKey: 'tankers_follow_up',
    permissions: [
      { key: 'tankers_follow_up', label: 'الرئيسية (الحوضيات)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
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
    ]
  },
  {
    title: 'شعبة النقل الأهلي',
    divisionKey: 'private_transport',
    permissions: [
      { key: 'private_transport', label: 'الرئيسية للشعبة (النقل الأهلي)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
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
    ]
  },
  {
    title: 'وحدة الجودة وتقييم الأداء المؤسسي',
    divisionKey: 'performance_spss',
    permissions: [
      { key: 'performance_spss', label: 'الرئيسية (تقييم الأداء)', shortLabel: 'الرئيسية للوحدة', indent: 0, icon: <Home className="w-4 h-4" /> },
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
    ]
  },
  {
    title: 'مكتب مدير القسم / الإدارة العليا',
    divisionKey: 'department_followup',
    permissions: [
      { key: 'department_followup', label: 'الرئيسية (مكتب مدير القسم)', shortLabel: 'الرئيسية للمكتب', indent: 0, icon: <LayoutDashboard className="w-4 h-4" /> },
      { key: 'manager_mail', label: 'بريد وتهميش مدير القسم', shortLabel: 'بريد وتهميش المدير', indent: 1, icon: <Mail className="w-4 h-4 text-rose-400" /> },
      { key: 'mail_tracking', label: 'متابعة إنجاز البريد المركزي', shortLabel: 'متابعة إنجاز البريد', indent: 1, icon: <Clock className="w-4 h-4 text-indigo-400" /> },
      { key: 'evaluations', label: 'تقييم مسؤولي الشعب والوكلاء', shortLabel: 'تقييم مسؤولي الشعب', indent: 1, icon: <Award className="w-4 h-4 text-amber-400" /> },
      { key: 'national_center_reports', label: 'الموقف الكلي للشعب', shortLabel: 'الموقف الكلي للشعب', indent: 1, icon: <BarChart3 className="w-4 h-4 text-blue-400" /> },
      { key: 'stationery', label: 'احتياجات مدير القسم', shortLabel: 'احتياجات مدير القسم', indent: 1, icon: <PenTool className="w-4 h-4 text-purple-400" /> },
    ]
  }
];

const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap(g => g.permissions).filter(p => !(p as any).isHeader);

const ROLES = [
  { value: 'admin', label: 'المبرمج (مدير النظام - صلاحيات كاملة)' },
  { value: 'department_manager', label: 'مدير قسم (إدارة عليا)' },
  { value: 'deputy_manager_1', label: 'وكيل مدير قسم أول' },
  { value: 'deputy_manager_2', label: 'وكيل مدير قسم ثاني' },
  { value: 'branch_manager', label: 'مسؤول شعبة' },
  { value: 'deputy_branch_manager', label: 'وكيل مسؤول شعبة' },
  { value: 'unit_manager', label: 'مسؤول وحدة' },
  { value: 'employee', label: 'موظف' },
];

// قائمة المواقف الشهرية والتقارير المخصصة للجهات الخارجية والفروع
const DETAILED_REPORTS_LIST = [
  { 
    key: 'committees', 
    title: 'موقف اللجان التحقيقية والدائمية', 
    category: 'اللوجستية والرقابة',
    desc: 'إدخال ومتابعة وتحديث بيانات اللجان التحقيقية والدائمية والإدخالات الفرعية وسحب تقارير Excel و PDF الشاملة الخاصة بالجهة.',
    icon: <ShieldCheck className="w-5 h-5 text-cyan-500" /> 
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
    icon: <FileText className="w-5 h-5 text-fuchsia-500" /> 
  },
  { 
    key: 'generators', 
    title: 'موقف المولدات السكنية', 
    category: 'المولدات والمحطات',
    desc: 'متابعة حصص وتجهيز المولدات السكنية الأهلية الخاصة بالفرع.',
    icon: <Zap className="w-5 h-5 text-amber-500" /> 
  },
  { 
    key: 'branch_all', 
    title: 'كافة مواقف وسجلات الفرع التوزيعي (شامل)', 
    category: 'مواقف الفروع',
    desc: 'صلاحية شاملة على كافة مواقف الفرع (المحطات، حركة المنتجات، المعامل، الإدارة والأمن).',
    icon: <Building className="w-5 h-5 text-teal-500" /> 
  },
  { 
    key: 'weekly_quantities', 
    title: 'موقف محطات الوقود والكميات الأسبوعية', 
    category: 'المحطات والمولدات',
    desc: 'متابعة وتحديث تجهيز ومبيعات محطات الوقود الأسبوعية.',
    icon: <Building className="w-5 h-5 text-emerald-500" /> 
  },
  { 
    key: 'factories_monthly', 
    title: 'الموقف الشهري للمجهز للمعامل (إسفلت، جص، طابوق)', 
    category: 'المعامل ودوائر الدولة',
    desc: 'متابعة وتحديث تجهيز المعامل ودوائر الدولة بالمنتجات النفطية.',
    icon: <Factory className="w-5 h-5 text-orange-500" /> 
  },
  { 
    key: 'projects_monthly', 
    title: 'الموقف الشهري للمشاريع ونسب الإنجاز', 
    category: 'الإدارة والأمن',
    desc: 'متابعة مشاريع التطوير والإعمار الخاصة بالفرع.',
    icon: <Wrench className="w-5 h-5 text-indigo-500" /> 
  },
  { 
    key: 'field_tours_monthly', 
    title: 'الموقف الشهري للجولات الميدانية للمواقع والمنافذ', 
    category: 'الإدارة والأمن',
    desc: 'توثيق الجولات الميدانية والتفتيشية على المواقع.',
    icon: <Globe className="w-5 h-5 text-cyan-500" /> 
  },
  { 
    key: 'government_transport_monthly', 
    title: 'الموقف الشهري لنشاط نقل السيارات الحكومية والحوضيات', 
    category: 'حركة المنتجات',
    desc: 'حركة النقل الحكومي والحوضيات التابعة للفرع.',
    icon: <Truck className="w-5 h-5 text-sky-500" /> 
  },
  { 
    key: 'lpg_sales_monthly', 
    title: 'الموقف الشهري لمبيعات الغاز السائل والمنافذ', 
    category: 'حركة المنتجات',
    desc: 'مبيعات الغاز السائل ومنافذ التجهيز.',
    icon: <Droplet className="w-5 h-5 text-blue-500" /> 
  },
  { 
    key: 'lpg_cylinders_sales_monthly', 
    title: 'الموقف الشهري لمبيعات أسطوانات الغاز السائل والوكالات', 
    category: 'حركة المنتجات',
    desc: 'تجهيز ومبيعات أسطوانات الغاز عبر الوكالات.',
    icon: <Droplet className="w-5 h-5 text-indigo-500" /> 
  },
  { 
    key: 'bakeries_white_oil_monthly', 
    title: 'الموقف الشهري لتجهيز الأفران والمخابز بالنفط الأبيض', 
    category: 'حركة المنتجات',
    desc: 'حصص وتجهيز الأفران والمخابز بالنفط الأبيض.',
    icon: <Droplet className="w-5 h-5 text-amber-500" /> 
  },
  { 
    key: 'stopped_quantities_monthly', 
    title: 'الموقف الشهري بالكميات الموقوفة', 
    category: 'حركة المنتجات',
    desc: 'متابعة الكميات الموقوفة وحساباتها التفصيلية.',
    icon: <AlertTriangle className="w-5 h-5 text-rose-500" /> 
  },
  { 
    key: 'pos_revenue_monthly', 
    title: 'الموقف الشهري لإيرادات الدفع الإلكتروني (POS)', 
    category: 'حركة المنتجات',
    desc: 'إيرادات ومبيعات الدفع الإلكتروني في المنافذ.',
    icon: <CreditCardIcon className="w-5 h-5 text-emerald-500" /> 
  },
  { 
    key: 'pos_equipment_monthly', 
    title: 'الموقف الشهري لأجهزة الدفع الإلكتروني (POS)', 
    category: 'حركة المنتجات',
    desc: 'إحصاء وحالة أجهزة الدفع الإلكتروني بالفرع.',
    icon: <Cpu className="w-5 h-5 text-teal-500" /> 
  },
  { 
    key: 'heavy_trans_monthly', 
    title: 'موقف نشاط النقل والتكييل الثقيل', 
    category: 'حركة المنتجات',
    desc: 'متابعة حركة نشاط النقل والتكييل ونشاط الحوضيات.',
    icon: <Truck className="w-5 h-5 text-purple-500" /> 
  }
];

function CreditCardIcon(props: any) {
  return <BarChart3 {...props} />;
}

const ASSIGNED_REPORT_OPTIONS = [
  { value: 'none', label: 'بدون تقييد موقف محدد (افتراضي - كادر داخلي يرى مواقف شعبته)', category: 'عام' },
  ...DETAILED_REPORTS_LIST.map(r => ({
    value: r.key,
    label: `${r.title} (${r.category})`,
    category: r.category
  }))
];

function UsersContent() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const [users, setUsers] = useState<any[]>([]);
  const [showLogsModal, setShowLogsModal] = useState(false);
  const [viewingLogsUser, setViewingLogsUser] = useState<any>(null);
  const [viewingPermsUser, setViewingPermsUser] = useState<any | null>(null);
  const [userLogs, setUserLogs] = useState<any[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');

  const [resettingUser, setResettingUser] = useState<string | null>(null);
  const [confirmResetUser, setConfirmResetUser] = useState<any | null>(null);
  const [resetNewPassword, setResetNewPassword] = useState('11112222');
  
  // Modal states
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [modalTab, setModalTab] = useState<'basic' | 'internal_perms' | 'reports_perms'>('basic');
  
  // Tab 1: Account classification & identity
  const [accountType, setAccountType] = useState<'internal' | 'external'>('internal');
  const [selectedDivision, setSelectedDivision] = useState<string>(OFFICIAL_COORDINATION_DIVISIONS[0]);
  const [selectedExternalType, setSelectedExternalType] = useState<'branch' | 'commission' | 'custom'>('branch');
  const [selectedBranch, setSelectedBranch] = useState<string>(EXTERNAL_PROVINCIAL_BRANCHES[0]);
  const [selectedCommission, setSelectedCommission] = useState<string>(EXTERNAL_HEADQUARTERS_COMMISSIONS[0]);
  const [customEntityText, setCustomEntityText] = useState<string>('');
  
  // Tab 2 & 3: Permissions & Notifications
  const [userPermissions, setUserPermissions] = useState<Record<string, 'none' | 'view' | 'edit'>>({});
  const [userNotifications, setUserNotifications] = useState<Record<string, boolean>>({});
  const [assignedReportKey, setAssignedReportKey] = useState<string>('none');
  const [reportAccessLevel, setReportAccessLevel] = useState<'edit' | 'view'>('edit');
  
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [mounted, setMounted] = useState(false);
  const [showCleanupConfirm, setShowCleanupConfirm] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // جلب بيانات المستخدم الحالي للتأكد من الـ role
  const [dbUserData, setDbUserData] = useState<any>(null);
  const [dbLoading, setDbLoading] = useState(true);
  useEffect(() => {
    if (!user?.uid) { setDbLoading(false); return; }
    const unsub = onSnapshot(doc(db, 'users_login', user.uid), (snap) => {
      if (snap.exists()) setDbUserData(snap.data());
      setDbLoading(false);
    }, () => { setDbLoading(false); });
    return () => unsub();
  }, [user?.uid]);

  const isAdmin = 
    dbUserData?.role === 'admin' ||
    profile?.role === 'admin' || 
    user?.role === 'admin';

  // تهيئة نموذج التعديل أو الإضافة
  useEffect(() => {
    setModalError(null);
    setModalTab('basic');
    if (editingUser) {
      try {
        const isInternal = editingUser.accountType === 'internal' || 
          (!editingUser.accountType && isCoordinationDepartment(editingUser.department || editingUser.workplace));
        
        setAccountType(isInternal ? 'internal' : 'external');
        
        const rawWp = String(editingUser.workplace || editingUser.department || '').trim();
        
        if (isInternal) {
          const matchedDiv = OFFICIAL_COORDINATION_DIVISIONS.find(d => rawWp.includes(d) || d.includes(rawWp));
          setSelectedDivision(matchedDiv || rawWp || OFFICIAL_COORDINATION_DIVISIONS[0]);
        } else {
          // جهة خارجية
          if (editingUser.assignedBranch || EXTERNAL_PROVINCIAL_BRANCHES.some(b => rawWp.includes(b))) {
            setSelectedExternalType('branch');
            const cleanB = (editingUser.assignedBranch || rawWp).replace(/^فرع\s+/, '').trim();
            const matchedB = EXTERNAL_PROVINCIAL_BRANCHES.find(b => b.includes(cleanB) || cleanB.includes(b.replace(/^فرع\s+/, '')));
            setSelectedBranch(matchedB || `فرع ${cleanB}`);
          } else if (EXTERNAL_HEADQUARTERS_COMMISSIONS.some(c => rawWp.includes(c))) {
            setSelectedExternalType('commission');
            const matchedC = EXTERNAL_HEADQUARTERS_COMMISSIONS.find(c => rawWp.includes(c));
            setSelectedCommission(matchedC || EXTERNAL_HEADQUARTERS_COMMISSIONS[0]);
          } else {
            setSelectedExternalType('custom');
            setCustomEntityText(rawWp || editingUser.externalEntity || '');
          }
        }

        // قراءة الصلاحيات والإشعارات
        const perms: Record<string, 'none' | 'view' | 'edit'> = {};
        const notifs: Record<string, boolean> = {};

        if (editingUser.permissions && typeof editingUser.permissions === 'object') {
          Object.entries(editingUser.permissions).forEach(([k, v]) => {
            if (v === 'view' || v === 'edit') {
              perms[k] = v;
            }
          });
        }

        if (editingUser.notifications && typeof editingUser.notifications === 'object') {
          Object.entries(editingUser.notifications).forEach(([k, v]) => {
            notifs[k] = Boolean(v);
          });
        }

        setUserPermissions(perms);
        setUserNotifications(notifs);

        const rk = editingUser.assignedReportKey || 'none';
        setAssignedReportKey(rk);
        setReportAccessLevel(editingUser.reportAccessLevel || 'edit');
      } catch (err) {
        console.error('Error preparing editingUser state:', err);
      }
    } else {
      // مستخدم جديد
      setAccountType('internal');
      setSelectedDivision(OFFICIAL_COORDINATION_DIVISIONS[0]);
      setSelectedExternalType('branch');
      setSelectedBranch(EXTERNAL_PROVINCIAL_BRANCHES[0]);
      setSelectedCommission(EXTERNAL_HEADQUARTERS_COMMISSIONS[0]);
      setCustomEntityText('');
      setUserPermissions({});
      setUserNotifications({});
      setAssignedReportKey('none');
      setReportAccessLevel('edit');
    }
  }, [editingUser, showModal]);

  // إدارة تعديل الصلاحية مع شرط إيقاف الإشعارات تلقائياً إذا كانت 'لا يوجد'
  const handlePermissionChange = (permKey: string, level: 'none' | 'view' | 'edit') => {
    setUserPermissions(prev => {
      const updated = { ...prev };
      if (level === 'none') {
        delete updated[permKey];
      } else {
        updated[permKey] = level;
      }
      return updated;
    });

    setUserNotifications(prev => {
      const updated = { ...prev };
      if (level === 'none') {
        // قاعدة منطقية صارمة: إذا كان مستوى الوصول (لا يوجد)، يتم إيقاف زر الإشعارات تلقائياً لتلك الصفحة
        updated[permKey] = false;
      } else if (prev[permKey] === undefined) {
        // تفعيل الإشعار افتراضياً عند منح الصلاحية لأول مرة
        updated[permKey] = true;
      }
      return updated;
    });
  };

  // إدارة تبديل زر الإشعار
  const handleNotificationToggle = (permKey: string) => {
    // إذا كانت الصلاحية غير موجودة لا يمكن تفعيل الإشعار
    const currentLevel = userPermissions[permKey] || 'none';
    if (currentLevel === 'none') return;

    setUserNotifications(prev => ({
      ...prev,
      [permKey]: !prev[permKey]
    }));
  };

  // أزرار سريعة للشعبة
  const handleBulkDivisionPermissions = (
    permissions: Array<{ key: string; isHeader?: boolean }>, 
    level: 'edit' | 'view' | 'none',
    enableNotifications: boolean
  ) => {
    const validPerms = permissions.filter(p => !p.isHeader);
    setUserPermissions(prev => {
      const updated = { ...prev };
      validPerms.forEach(p => {
        if (level === 'none') {
          delete updated[p.key];
        } else {
          updated[p.key] = level;
        }
      });
      return updated;
    });

    setUserNotifications(prev => {
      const updated = { ...prev };
      validPerms.forEach(p => {
        if (level === 'none') {
          updated[p.key] = false;
        } else {
          updated[p.key] = enableNotifications;
        }
      });
      return updated;
    });
  };

  useEffect(() => {
    if (!viewingLogsUser) {
      setUserLogs([]);
      return;
    }
    setLogsLoading(true);
    const q = query(
      collection(db, 'activity_logs'),
      orderBy('timestamp', 'desc'),
      limit(200)
    );
    const unsub = onSnapshot(q, (snap) => {
      const logs = snap.docs.map(d => ({ id: d.id, ...d.data() as any }))
        .filter(log => 
          log.uid === viewingLogsUser.id || 
          log.userId === viewingLogsUser.id ||
          (viewingLogsUser.email && log.email === viewingLogsUser.email) ||
          (viewingLogsUser.username && log.username === viewingLogsUser.username) ||
          (viewingLogsUser.name && log.userName === viewingLogsUser.name)
        );
      setUserLogs(logs);
      setLogsLoading(false);
    }, (err) => {
      console.error(err);
      setLogsLoading(false);
    });
    return () => unsub();
  }, [viewingLogsUser]);

  useEffect(() => { if (!loading && !user) router.push('/auth/login'); }, [user, loading, router]);

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      collection(db, 'users_login'),
      (s) => {
        const docs = s.docs.map(d => ({ id: d.id, ...d.data() as any }));
        docs.sort((a: any, b: any) => {
          const aTime = a.createdAt?.seconds || 0;
          const bTime = b.createdAt?.seconds || 0;
          return bTime - aTime;
        });
        setUsers(docs);
      },
      (err) => {
        console.error('Error fetching users:', err);
        showToast('خطأ في جلب المستخدمين: ' + err.message, 'error');
        setUsers([]);
      }
    );
    return () => unsub();
  }, [user]);

  const showToast = (text: string, type: 'success' | 'error') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  };

  // وظيفة تنظيف وتصحيح بيانات الحسابات الحالية
  const handleRunDataCleanup = async () => {
    if (!isAdmin) return;
    setSaving(true);
    setShowCleanupConfirm(false);

    try {
      let correctedCount = 0;

      for (const u of users) {
        let needsUpdate = false;
        const updates: Record<string, any> = {};

        const deptStr = [u.department, u.workplace].filter(Boolean).map(String).join(' ');
        
        // فحص انتماء الموظف الحقيقي لقسم التنسيق والمتابعة
        const isInternalStaff = 
          u.accountType === 'internal' ||
          OFFICIAL_COORDINATION_DIVISIONS.some(d => deptStr.includes(d) || d.includes(deptStr)) ||
          deptStr.includes('شعبة') ||
          STAFF_DATA.some(s => s.name === u.name || s.id === u.username);

        if (isInternalStaff) {
          // 1. تصحيح كادر القسم الداخلي: إزالة أي ربط خارجي أو "متابعة الاستعلامات"
          if (u.accountType !== 'internal') {
            updates.accountType = 'internal';
            needsUpdate = true;
          }
          if (u.assignedBranch) {
            updates.assignedBranch = '';
            needsUpdate = true;
          }
          if (u.externalEntity) {
            updates.externalEntity = '';
            needsUpdate = true;
          }
          if (Array.isArray(u.externalEntities) && u.externalEntities.length > 0) {
            updates.externalEntities = [];
            needsUpdate = true;
          }
          if (u.isExternalEntity) {
            updates.isExternalEntity = false;
            needsUpdate = true;
          }
          if (u.assignedReportKey === 'inquiries') {
            updates.assignedReportKey = 'none';
            needsUpdate = true;
          }

          // تنظيف أي صلاحية وهمية تسمى admin_inquiries
          if (u.permissions && (u.permissions.admin_inquiries || u.permissions.central_inquiries)) {
            const cleanPerms = { ...u.permissions };
            delete cleanPerms.admin_inquiries;
            delete cleanPerms.central_inquiries;
            updates.permissions = cleanPerms;
            needsUpdate = true;
          }
        } else {
          // 2. تصحيح الجهات الخارجية: تصنيفها كجهة خارجية وحجب صلاحية إدارة القسم المركزية
          if (u.accountType !== 'external') {
            updates.accountType = 'external';
            needsUpdate = true;
          }
          if (!u.isExternalEntity) {
            updates.isExternalEntity = true;
            needsUpdate = true;
          }
          if (u.permissions?.central_follow_up) {
            const cleanPerms = { ...u.permissions };
            delete cleanPerms.central_follow_up;
            updates.permissions = cleanPerms;
            needsUpdate = true;
          }
        }

        if (needsUpdate) {
          updates.updatedAt = serverTimestamp();
          updates.updatedBy = user?.uid || 'admin_cleanup';
          await updateDoc(doc(db, 'users_login', u.id), updates);
          correctedCount++;
        }
      }

      showToast(`تم تنظيف وتصحيح ${correctedCount} حساباً بنجاح وعزل موظفي القسم عن الفروع`, 'success');
    } catch (err: any) {
      console.error('Data cleanup error:', err);
      showToast('حدث خطأ أثناء تنظيف البيانات: ' + err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  // حفظ وإرسال النموذج
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    setModalError(null);
    
    try {
      const form = e.currentTarget;
      const fd = new FormData(form);
      const name = ((fd.get('name') as string) || '').trim();
      const rawUsername = fd.get('username') as string | null;
      const username = (rawUsername ? rawUsername.toLowerCase().trim().replace(/[^a-z0-9_.]/g, '') : (editingUser?.username || '')).trim();
      const password = (fd.get('password') as string) || '';
      const role = fd.get('role') as string;
      const unit = ((fd.get('unit') as string) || '').trim();
      const jobTitle = ((fd.get('jobTitle') as string) || '').trim();
      const education = ((fd.get('education') as string) || '').trim();
      const isActive = fd.get('isActive') === 'true';
      const workTraining = (fd.get('workTraining') as string) || '';

      if (!name) {
        const err = 'يرجى إدخال الاسم الكامل للمستخدم';
        setModalError(err);
        showToast(err, 'error');
        setSaving(false);
        return;
      }

      if (!username) {
        const err = 'اسم المستخدم مطلوب (أحرف إنجليزية صغيرة وأرقام)';
        setModalError(err);
        showToast(err, 'error');
        setSaving(false);
        return;
      }

      // تحديد مكان العمل والانتماء بدقة صارمة
      const isInternalAccount = accountType === 'internal';
      let realWorkplace = '';
      let assignedBranch = '';
      let externalEntity = '';
      let externalEntities: string[] = [];

      if (isInternalAccount) {
        realWorkplace = selectedDivision || OFFICIAL_COORDINATION_DIVISIONS[0];
        assignedBranch = '';
        externalEntity = '';
        externalEntities = [];
      } else {
        if (selectedExternalType === 'branch') {
          realWorkplace = selectedBranch || EXTERNAL_PROVINCIAL_BRANCHES[0];
          assignedBranch = realWorkplace;
          externalEntity = realWorkplace;
          externalEntities = [realWorkplace];
        } else if (selectedExternalType === 'commission') {
          realWorkplace = selectedCommission || EXTERNAL_HEADQUARTERS_COMMISSIONS[0];
          assignedBranch = '';
          externalEntity = realWorkplace;
          externalEntities = [realWorkplace];
        } else {
          realWorkplace = customEntityText.trim() || 'جهة خارجية';
          assignedBranch = '';
          externalEntity = realWorkplace;
          externalEntities = [realWorkplace];
        }
      }

      // بناء مصفوفة الصلاحيات والإشعارات
      const cleanPermissions: Record<string, 'view' | 'edit'> = {};
      const cleanNotifications: Record<string, boolean> = {};

      Object.entries(userPermissions).forEach(([key, level]) => {
        if (level === 'view' || level === 'edit') {
          cleanPermissions[key] = level;
          if (userNotifications[key]) {
            cleanNotifications[key] = true;
          }
        }
      });

      // إذا اختار موقفاً محدداً من تبويب المواقف
      if (assignedReportKey && assignedReportKey !== 'none') {
        const repLevel = reportAccessLevel || 'edit';
        if (assignedReportKey === 'branch_all') {
          // صلاحيات كاملة على مواقف الفرع
          const detectedB = extractBranchFromWorkplace(realWorkplace);
          const divInfo = getDivisionForBranch(detectedB);
          const pfx = divInfo.divisionKey === 'middle' ? 'middle_euphrates' : divInfo.divisionKey;
          cleanPermissions[`${pfx}_positions`] = repLevel;
          cleanPermissions[`${pfx}_admin`] = repLevel;
          cleanPermissions[`${pfx}_products`] = repLevel;
          cleanPermissions[`${pfx}_factories`] = repLevel;
          cleanPermissions[`${pfx}_stations`] = repLevel;
        } else {
          cleanPermissions[assignedReportKey] = repLevel;
        }
      }

      // حسابات الجهات الخارجية لا تملك صلاحية شعبة المتابعة المركزية إطلاقاً
      if (!isInternalAccount) {
        delete cleanPermissions.central_follow_up;
      }

      const userPayload = {
        name,
        username,
        role,
        accountType: isInternalAccount ? 'internal' : 'external',
        department: realWorkplace,
        workplace: realWorkplace,
        unit: isInternalAccount ? unit : '',
        jobTitle,
        education,
        isActive,
        permissions: cleanPermissions,
        notifications: cleanNotifications,
        assignedBranch,
        externalEntity,
        externalEntities,
        isExternalEntity: !isInternalAccount,
        assignedReportKey: assignedReportKey || 'none',
        reportAccessLevel,
        workTraining,
      };

      if (editingUser) {
        // تحديث مستخدم موجود
        const directPayload: Record<string, any> = {
          ...userPayload,
          updatedAt: serverTimestamp(),
          updatedBy: user?.uid || 'admin'
        };
        await setDoc(doc(db, 'users_login', editingUser.id), directPayload, { merge: true });

        // مزامنة Auth في الخلفية
        try {
          const token = await auth.currentUser?.getIdToken();
          if (token) {
            await fetch('/api/admin/users', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
              body: JSON.stringify({
                action: 'update',
                uid: editingUser.id,
                ...userPayload,
                ...(password && password.length >= 6 ? { password } : {})
              })
            });
          }
        } catch (apiErr) {
          console.warn('API Auth sync non-fatal warning:', apiErr);
        }

        showToast('تم حفظ التعديلات والصلاحيات والإشعارات بنجاح', 'success');
        setShowModal(false);
        setEditingUser(null);
      } else {
        // إضافة مستخدم جديد
        if (!password || password.length < 6) {
          const err = 'كلمة المرور يجب أن تكون 6 أحرف على الأقل';
          setModalError(err);
          showToast(err, 'error');
          setSaving(false);
          return;
        }

        let createSuccess = false;
        let token = '';
        try {
          token = await auth.currentUser?.getIdToken() || '';
        } catch (_) {}

        if (token) {
          try {
            const res = await fetch('/api/admin/users', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
              body: JSON.stringify({
                action: 'create',
                ...userPayload,
                password
              })
            });
            const data = await res.json();
            if (data.ok) {
              createSuccess = true;
            } else {
              throw new Error(data.message || 'خطأ في إنشاء الحساب');
            }
          } catch (apiErr: any) {
            console.warn('API user creation fallback to secondary auth...', apiErr);
            const secAuth = getSecondaryAuth();
            const email = `${username}@opdc.local`;
            const cred = await createUserWithEmailAndPassword(secAuth, email, password);
            await setDoc(doc(db, 'users_login', cred.user.uid), {
              ...userPayload,
              email,
              createdAt: serverTimestamp(),
              createdBy: user?.uid || 'admin'
            }, { merge: true });
            await secAuth.signOut();
            createSuccess = true;
          }
        }

        if (createSuccess) {
          showToast('تم إنشاء الحساب وتعيين الصلاحيات بنجاح', 'success');
          setShowModal(false);
          setEditingUser(null);
        }
      }
    } catch (err: any) {
      console.error('Error saving user:', err);
      setModalError(err.message || 'حدث خطأ أثناء حفظ المستخدم');
      showToast(err.message || 'فشل حفظ المستخدم', 'error');
    } finally {
      setSaving(false);
    }
  };

  const safeStr = (val: any): string => {
    if (!val) return '';
    if (Array.isArray(val)) return val.map(x => String(x || '').trim()).filter(Boolean).join(' ');
    if (typeof val === 'object') return String(val.name || val.title || val.label || '').trim();
    return String(val).trim();
  };

  const availableDepartments = useMemo(() => {
    const depts = new Set<string>();
    OFFICIAL_COORDINATION_DIVISIONS.forEach(d => depts.add(String(d)));
    EXTERNAL_PROVINCIAL_BRANCHES.forEach(b => depts.add(String(b)));
    EXTERNAL_HEADQUARTERS_COMMISSIONS.forEach(c => depts.add(String(c)));
    users.forEach(u => {
      const d = safeStr(u.department);
      const w = safeStr(u.workplace);
      if (d) depts.add(d);
      if (w) depts.add(w);
    });
    return Array.from(depts)
      .map(s => safeStr(s))
      .filter(Boolean)
      .sort((a, b) => String(a).localeCompare(String(b), 'ar'));
  }, [users]);

  const deptCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    users.forEach(u => {
      const d = safeStr(u.department) || safeStr(u.workplace) || 'بدون شعبة';
      counts[d] = (counts[d] || 0) + 1;
    });
    return counts;
  }, [users]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter(u => {
      const uName = safeStr(u.name);
      const uEmail = safeStr(u.email);
      const uUsername = safeStr(u.username);
      const uJobTitle = safeStr(u.jobTitle);

      const matchesSearch = !q || 
        uName.toLowerCase().includes(q) || 
        uEmail.toLowerCase().includes(q) || 
        uUsername.toLowerCase().includes(q) ||
        uJobTitle.toLowerCase().includes(q);
      
      if (!matchesSearch) return false;

      if (selectedDept === 'ALL') return true;
      
      const uDept = safeStr(u.department) || safeStr(u.workplace);
      if (selectedDept === 'NONE') {
        return !uDept;
      }

      return uDept === selectedDept || uDept.includes(selectedDept);
    }).sort((a, b) => safeStr(a.name).localeCompare(safeStr(b.name), 'ar'));
  }, [users, searchQuery, selectedDept]);

  if (loading || !user || dbLoading) return (
    <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#050810]">
      <div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
    </div>
  );

  return (
    <DashboardLayout>
      <div className="max-w-screen-2xl mx-auto space-y-6 pb-20">
        
        {/* الترويسة الرئيسية */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-indigo-500/20 border border-indigo-500/50 flex items-center justify-center shadow-lg shadow-indigo-500/10">
              <ShieldCheck className="w-7 h-7 text-indigo-400" />
            </div>
            <div>
              <h2 className="text-3xl font-black text-slate-800 dark:text-white">إدارة الحسابات والصلاحيات والإشعارات</h2>
              <p className="text-sm font-bold text-slate-400 mt-1">
                فصل موظفي قسم التنسيق والمتابعة الداخلي عن الجهات والفروع الخارجية، مع التحكم التفصيلي بالإشعارات
              </p>
            </div>
          </div>
          
          {isAdmin && (
            <div className="flex items-center gap-3 flex-wrap">
              <button 
                type="button"
                onClick={() => setShowCleanupConfirm(true)}
                className="px-4 py-2.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-700 dark:text-amber-300 rounded-xl font-black text-xs flex items-center gap-2 transition-all shadow-sm"
                title="تصحيح الحسابات وإزالة أي ربط خاطئ بالفروع أو مسمى الاستعلامات لموظفي القسم"
              >
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>🧹 تنظيف وتصحيح بيانات الحسابات</span>
              </button>

              <button 
                onClick={() => { setEditingUser(null); setShowModal(true); }} 
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-indigo-500/30 transition-all"
              >
                <Plus className="w-4 h-4" /> إضافة مستخدم جديد
              </button>
            </div>
          )}
        </div>

        {/* شريط البحث والفلترة */}
        <div className="flex flex-col lg:flex-row gap-4 items-stretch lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              placeholder="بحث بالاسم أو اسم المستخدم أو العنوان الوظيفي..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50/60 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl pr-9 pl-4 py-2.5 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 shadow-sm"
            />
          </div>

          <div className="relative min-w-[280px]">
            <Filter className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-indigo-500 pointer-events-none" />
            <select
              value={selectedDept}
              onChange={e => setSelectedDept(e.target.value)}
              className="w-full bg-slate-50/60 dark:bg-slate-800/60 border border-indigo-200 dark:border-indigo-900/60 rounded-xl pr-9 pl-8 py-2.5 text-sm font-black text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 shadow-sm cursor-pointer appearance-none"
            >
              <option value="ALL">🏢 كافة التشكيلات ({users.length})</option>
              {availableDepartments.map(d => (
                <option key={d} value={d}>
                  {d} ({deptCounts[d] || 0})
                </option>
              ))}
              <option value="NONE">بدون جهة / إدارة عليا ({deptCounts['بدون شعبة'] || 0})</option>
            </select>
            <ChevronDown className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          </div>

          <div className="flex flex-wrap gap-2 text-xs font-black">
            <span className="px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
              نشط: {users.filter(u => u.isActive !== false).length}
            </span>
            <span className="px-3 py-2 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/30">
              كادر القسم: {users.filter(u => u.accountType === 'internal' || isCoordinationDepartment(u.department || u.workplace)).length}
            </span>
            <span className="px-3 py-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/30">
              جهات خارجية: {users.filter(u => u.accountType === 'external' || (!isCoordinationDepartment(u.department || u.workplace) && u.accountType !== 'internal')).length}
            </span>
          </div>
        </div>

        {/* نافذة تأكيد تنظيف البيانات */}
        {showCleanupConfirm && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-slate-800 dark:text-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4 animate-in fade-in">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-6 h-6 text-amber-500 shrink-0" />
              <div>
                <h4 className="text-sm font-black text-amber-700 dark:text-amber-300">تأكيد تنظيف وتصحيح بيانات الحسابات</h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  سيتم فحص كافة الحسابات، وإزالة أي ربط خاطئ بالفروع الخارجية عن موظفي القسم، وحذف مسمى «متابعة الاستعلامات» الخاطئ، وتثبيت انتماء كل موظف بدقة.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowCleanupConfirm(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-black hover:bg-slate-300 transition-colors"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleRunDataCleanup}
                className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black transition-colors shadow-md shadow-amber-600/30"
              >
                {saving ? 'جاري التنظيف...' : 'بدء التنظيف الفوري'}
              </button>
            </div>
          </div>
        )}

        {/* جدول المستخدمين */}
        {!isAdmin ? (
          <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-8 text-center">
            <AlertTriangle className="w-10 h-10 text-rose-400 mx-auto mb-3" />
            <p className="text-rose-400 font-black">هذه الصفحة متاحة لمدير النظام فقط.</p>
          </div>
        ) : (
          <div className="bg-slate-50/60 dark:bg-slate-800/60 backdrop-blur-2xl rounded-[2rem] border border-slate-300/60 dark:border-slate-600/60 overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-white/80 dark:bg-slate-900/80 text-indigo-300">
                  <tr>
                    <th className="p-4 font-black">الاسم والانتماء</th>
                    <th className="p-4 font-black">اسم المستخدم</th>
                    <th className="p-4 font-black">العنوان الوظيفي / التحصيل</th>
                    <th className="p-4 font-black">الدور</th>
                    <th className="p-4 font-black text-center">الحالة</th>
                    <th className="p-4 font-black">الصلاحيات والإشعارات</th>
                    <th className="p-4 font-black text-center">إدارة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/50 font-bold text-slate-200">
                  {filtered.length === 0 ? (
                    <tr><td colSpan={7} className="p-10 text-center text-slate-500">لا يوجد مستخدمون مطابقون لمعايير البحث والتصنيف.</td></tr>
                  ) : filtered.map(u => {
                    const uDeptText = safeStr(u.department) || safeStr(u.workplace);
                    const isInternal = u.accountType === 'internal' || 
                      (!u.accountType && isCoordinationDepartment(uDeptText));
                    
                    const activePermsCount = Object.keys(u.permissions || {}).length;
                    const activeNotifsCount = Object.values(u.notifications || {}).filter(Boolean).length;

                    return (
                      <tr key={u.id} className="hover:bg-slate-700/30 transition-colors">
                        <td className="p-4">
                          <div className="text-slate-800 dark:text-white font-bold">{safeStr(u.name) || '-'}</div>
                          <div className="flex items-center gap-1.5 flex-wrap mt-1">
                            {/* بادج تصنيف نوع الحساب: داخلي أم خارجي */}
                            {isInternal ? (
                              <span className="text-[9px] font-black px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center gap-1">
                                <Building className="w-2.5 h-2.5" /> كادر القسم
                              </span>
                            ) : (
                              <span className="text-[9px] font-black px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center gap-1">
                                <Globe className="w-2.5 h-2.5" /> جهة خارجية
                              </span>
                            )}

                            <span className="text-[10px] font-bold text-sky-500">
                              {uDeptText || 'بدون تحديد'}{u.unit ? ` - ${u.unit}` : ''}
                            </span>

                            {/* الفرع التوزيعي للجهات الخارجية حصراً */}
                            {!isInternal && u.assignedBranch && (
                              <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                فرع {u.assignedBranch.replace(/^فرع\s+/, '')}
                              </span>
                            )}

                            {u.assignedReportKey && u.assignedReportKey !== 'none' && (
                              <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                                {DETAILED_REPORTS_LIST.find(r => r.key === u.assignedReportKey)?.title?.split('(')[0]?.trim() || u.assignedReportKey}
                                {u.reportAccessLevel === 'view' ? ' (عرض)' : ' (إضافة وعرض)'}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="p-4 text-slate-400 font-mono text-xs">{u.username || u.email?.split('@')[0] || '-'}</td>

                        <td className="p-4">
                          <div className="text-slate-800 dark:text-white text-xs">{u.jobTitle || '-'}</div>
                          {u.education && <div className="text-[10px] text-slate-400 mt-0.5">{u.education}</div>}
                        </td>

                        <td className="p-4">
                          <span className="text-xs font-black text-slate-700 dark:text-slate-300">
                            {ROLES.find(r => r.value === u.role)?.label?.split('(')[0]?.trim() || u.role || 'موظف'}
                          </span>
                        </td>

                        <td className="p-4 text-center">
                          {u.isActive !== false ? (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">نشط</span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-rose-500/10 text-rose-500 border border-rose-500/20">موقوف</span>
                          )}
                        </td>

                        <td className="p-4">
                          <button
                            type="button"
                            onClick={() => setViewingPermsUser(u)}
                            className="flex items-center gap-2 hover:opacity-80 transition-opacity"
                          >
                            <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                              {u.role === 'admin' ? 'مدير نظام كامل' : `${activePermsCount} صلاحيات`}
                            </span>
                            {activeNotifsCount > 0 && (
                              <span className="px-2 py-0.5 rounded-lg text-[10px] font-black bg-amber-500/15 text-amber-500 border border-amber-500/30 flex items-center gap-1">
                                <Bell className="w-3 h-3" /> {activeNotifsCount}
                              </span>
                            )}
                          </button>
                        </td>

                        <td className="p-4 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUser(u);
                                setShowModal(true);
                              }}
                              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700/50 hover:bg-indigo-600 hover:text-white text-slate-600 dark:text-slate-300 transition-colors shadow-sm"
                              title="تعديل الصلاحيات والإشعارات"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setViewingLogsUser(u)}
                              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700/50 hover:bg-teal-600 hover:text-white text-slate-600 dark:text-slate-300 transition-colors shadow-sm"
                              title="سجل الحركات"
                            >
                              <Activity className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmResetUser(u)}
                              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700/50 hover:bg-amber-600 hover:text-white text-slate-600 dark:text-slate-300 transition-colors shadow-sm"
                              title="إعادة تعيين كلمة المرور"
                            >
                              <Key className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

      </div>

      {/* نافذة تعديل بيانات وصلاحيات المستخدم المقسمة إلى 3 تبويبات */}
      {mounted && showModal && createPortal(
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-6" dir="rtl">
          <div className="w-full max-w-5xl max-h-[94vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-[2rem] shadow-2xl custom-scrollbar flex flex-col animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
            
            {/* ترويسة النافذة */}
            <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-800 dark:text-white">
                    {editingUser ? `تعديل حساب وصلاحيات: ${editingUser.name}` : 'إنشاء حساب جديد وتعيين الصلاحيات'}
                  </h3>
                  <p className="text-xs text-slate-400 font-bold">
                    نظام الهيكلة الموحد: فصل كادر القسم عن الفروع، وتخصيص الصلاحيات والإشعارات المستقلة لكل صفحة
                  </p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => { setShowModal(false); setEditingUser(null); }} 
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* شريط التبويبات الثلاثة المنفصلة بصرياً */}
            <div className="flex items-center gap-2 p-2 bg-slate-100 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => setModalTab('basic')}
                className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 border ${
                  modalTab === 'basic'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-600/20'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                }`}
              >
                <User className="w-4 h-4" />
                <span>1. البيانات الأساسية ونوع الحساب</span>
              </button>

              <button
                type="button"
                onClick={() => setModalTab('internal_perms')}
                className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 border ${
                  modalTab === 'internal_perms'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-600/20'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>2. الصلاحيات التفصيلية لشعب القسم (مع زر 🔔)</span>
                {Object.keys(userPermissions).length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-white/25 text-white">
                    {Object.keys(userPermissions).length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setModalTab('reports_perms')}
                className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 border ${
                  modalTab === 'reports_perms'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-600/20'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>3. المواقف والتقارير المخصصة (مع زر 🔔)</span>
                {assignedReportKey !== 'none' && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                )}
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6 custom-scrollbar">

                {/* ===== التبويب الأول: البيانات الأساسية ونوع الحساب ===== */}
                {modalTab === 'basic' && (
                  <div className="space-y-6 animate-in fade-in duration-200">
                    
                    {/* الخيار الأساسي الحاسم: نوع الحساب (داخلي بالقسم / جهة خارجية) */}
                    <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border-2 border-indigo-200 dark:border-indigo-800/80">
                      <label className="block text-xs font-black text-indigo-900 dark:text-indigo-200 mb-2">
                        ⭐ تحديد نوع الحساب ونطاق العمل الأساسي (إلزامي لمنع خلط الموظفين مع الفروع):
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setAccountType('internal');
                            setAssignedReportKey('none');
                          }}
                          className={`p-3.5 rounded-xl text-xs font-black transition-all border flex items-center justify-start gap-3 ${
                            accountType === 'internal'
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-lg shadow-indigo-600/25 ring-2 ring-indigo-400'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                          }`}
                        >
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${accountType === 'internal' ? 'bg-white/20 text-white' : 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600'}`}>
                            <Building className="w-4 h-4" />
                          </div>
                          <div className="text-right">
                            <div className="font-black text-sm">🏛️ موظف داخلي - قسم التنسيق والمتابعة المركزي</div>
                            <div className={`text-[10px] mt-0.5 ${accountType === 'internal' ? 'text-indigo-100' : 'text-slate-400'}`}>
                              ينتمي حصراً لشعب ووحدات القسم الرسمية الـ 10 (لا ينسب لأي فرع خارجي إطلاقاً)
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAccountType('external');
                            if (assignedReportKey === 'none') setAssignedReportKey('committees');
                          }}
                          className={`p-3.5 rounded-xl text-xs font-black transition-all border flex items-center justify-start gap-3 ${
                            accountType === 'external'
                              ? 'bg-amber-600 text-white border-amber-600 shadow-lg shadow-amber-600/25 ring-2 ring-amber-400'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-amber-400'
                          }`}
                        >
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${accountType === 'external' ? 'bg-white/20 text-white' : 'bg-amber-100 dark:bg-amber-900/50 text-amber-600'}`}>
                            <Globe className="w-4 h-4" />
                          </div>
                          <div className="text-right">
                            <div className="font-black text-sm">🌐 جهة خارجية - هيأة أو فرع توزيعي</div>
                            <div className={`text-[10px] mt-0.5 ${accountType === 'external' ? 'text-amber-100' : 'text-slate-400'}`}>
                              فروع المحافظات التوزيعية الـ 15 أو هيئات مقر الشركة (التفتيش، القانونية، العمليات...)
                            </div>
                          </div>
                        </button>
                      </div>
                    </div>

                    {/* بيانات الانتماء حسب نوع الحساب */}
                    {accountType === 'internal' ? (
                      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 space-y-4">
                        <div className="flex items-center gap-2">
                          <Building className="w-4 h-4 text-indigo-500" />
                          <h4 className="text-xs font-black text-slate-800 dark:text-white">
                            انتماء موظف قسم التنسيق والمتابعة المركزي:
                          </h4>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                              الشعبة الرسمية داخل القسم
                            </label>
                            <select
                              value={selectedDivision}
                              onChange={(e) => setSelectedDivision(e.target.value)}
                              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                            >
                              {OFFICIAL_COORDINATION_DIVISIONS.map(div => (
                                <option key={div} value={div}>{div}</option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                              الوحدة التابع لها داخل الشعبة (اختياري)
                            </label>
                            <input
                              name="unit"
                              defaultValue={editingUser?.unit || ''}
                              placeholder="مثال: وحدة المتابعة الفنية، وحدة البصمة..."
                              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                        </div>
                        <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 p-2.5 rounded-xl border border-emerald-500/20">
                          ✓ تم قفل هذا الحساب كموظف رسمي داخل قسم التنسيق والمتابعة، ولن ينسب لأي فرع خارجي ولن تفرض عليه أي تسمية غير حقيقية مثل متابعة الاستعلامات.
                        </p>
                      </div>
                    ) : (
                      <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50 space-y-4">
                        <div className="flex items-center gap-2">
                          <Globe className="w-4 h-4 text-amber-500" />
                          <h4 className="text-xs font-black text-slate-800 dark:text-white">
                            تحديد الهيأة أو الفرع الخارجي:
                          </h4>
                        </div>

                        <div className="flex items-center gap-3">
                          <label className="flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-300 cursor-pointer">
                            <input 
                              type="radio" 
                              name="ext_type" 
                              checked={selectedExternalType === 'branch'} 
                              onChange={() => setSelectedExternalType('branch')} 
                              className="text-amber-600 focus:ring-0" 
                            />
                            <span>فرع توزيعي بالمحافظات</span>
                          </label>
                          <label className="flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-300 cursor-pointer">
                            <input 
                              type="radio" 
                              name="ext_type" 
                              checked={selectedExternalType === 'commission'} 
                              onChange={() => setSelectedExternalType('commission')} 
                              className="text-amber-600 focus:ring-0" 
                            />
                            <span>هيأة بمقر الشركة</span>
                          </label>
                          <label className="flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-300 cursor-pointer">
                            <input 
                              type="radio" 
                              name="ext_type" 
                              checked={selectedExternalType === 'custom'} 
                              onChange={() => setSelectedExternalType('custom')} 
                              className="text-amber-600 focus:ring-0" 
                            />
                            <span>جهة مخصصة أخرى</span>
                          </label>
                        </div>

                        {selectedExternalType === 'branch' && (
                          <div>
                            <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                              اختر الفرع التوزيعي التابع له:
                            </label>
                            <select
                              value={selectedBranch}
                              onChange={(e) => setSelectedBranch(e.target.value)}
                              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500"
                            >
                              {EXTERNAL_PROVINCIAL_BRANCHES.map(b => (
                                <option key={b} value={b}>{b}</option>
                              ))}
                            </select>
                          </div>
                        )}

                        {selectedExternalType === 'commission' && (
                          <div>
                            <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                              اختر الهيأة التابع لها بمقر الشركة:
                            </label>
                            <select
                              value={selectedCommission}
                              onChange={(e) => setSelectedCommission(e.target.value)}
                              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500"
                            >
                              {EXTERNAL_HEADQUARTERS_COMMISSIONS.map(c => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>
                          </div>
                        )}

                        {selectedExternalType === 'custom' && (
                          <div>
                            <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                              اكتب اسم الجهة الخارجية بدقة:
                            </label>
                            <input
                              type="text"
                              value={customEntityText}
                              onChange={(e) => setCustomEntityText(e.target.value)}
                              placeholder="مثال: قسم شؤون المواطنين، مكتب التفتيش المركزي..."
                              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* الحقول الأساسية: الاسم، اسم المستخدم، كلمة المرور، الدور، العنوان الوظيفي */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">الاسم الكامل للموظف</label>
                        <input 
                          name="name" 
                          required 
                          defaultValue={editingUser?.name || ''} 
                          placeholder="الاسم الثلاثي أو الرباعي"
                          className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500" 
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">اسم المستخدم (لاتيني للدخول)</label>
                        <input 
                          name="username" 
                          required 
                          defaultValue={editingUser?.username || ''} 
                          placeholder="مثال: ahmed_ali"
                          onChange={(e) => {
                            e.target.value = e.target.value.toLowerCase().trim();
                          }}
                          className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 font-mono" 
                          dir="ltr" 
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                          {editingUser ? 'تغيير كلمة المرور (اتركها فارغة للإبقاء على الحالية)' : 'كلمة المرور (6 رموز على الأقل)'}
                        </label>
                        <div className="relative">
                          <input 
                            name="password" 
                            type={showPassword ? 'text' : 'password'} 
                            required={!editingUser} 
                            minLength={6} 
                            placeholder={editingUser ? '•••••••• (اترك الحقل فارغاً إذا لم ترغب بالتغيير)' : 'أدخل كلمة المرور'} 
                            className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 font-mono" 
                            dir="ltr" 
                          />
                          <button 
                            type="button" 
                            onClick={() => setShowPassword(!showPassword)} 
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">المنصب / الصلاحية الإدارية</label>
                        <select 
                          name="role" 
                          required 
                          defaultValue={editingUser?.role || 'employee'} 
                          className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                        >
                          {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">حالة الحساب</label>
                        <select 
                          name="isActive" 
                          defaultValue={editingUser?.isActive !== false ? 'true' : 'false'} 
                          className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                        >
                          <option value="true">نشط</option>
                          <option value="false">موقوف</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">العنوان الوظيفي</label>
                        <input 
                          name="jobTitle" 
                          defaultValue={editingUser?.jobTitle || ''} 
                          placeholder="مثال: رئيس مهندسين اقدم، مبرمج، معاون مدير..."
                          className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500" 
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">التحصيل الدراسي</label>
                        <input 
                          name="education" 
                          defaultValue={editingUser?.education || ''} 
                          placeholder="مثال: بكالوريوس هندسة، دبلوم، ماجستير..."
                          className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500" 
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* ===== التبويب الثاني: الصلاحيات التفصيلية لشعب ووحدات القسم ===== */}
                {modalTab === 'internal_perms' && (
                  <div className="space-y-6 animate-in fade-in duration-200">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60">
                      <div>
                        <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-indigo-500" />
                          <span>الصلاحيات التفصيلية لكل صفحة وسجل مع زر الإشعارات المستقل</span>
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          حدد مستوى الوصول: (لا يوجد | عرض فقط | عرض وإضافة)، ومفتاح 🔔 الإشعار المستقل لكل صفحة.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {PERMISSION_GROUPS.map(group => {
                        const validPerms = group.permissions.filter(p => !(p as any).isHeader);
                        const allEditAndNotif = validPerms.every(p => userPermissions[p.key] === 'edit' && userNotifications[p.key]);

                        return (
                          <div key={group.title} className="bg-slate-50/80 dark:bg-slate-800/40 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-700/50 shadow-sm flex flex-col">
                            
                            {/* ترويسة الشعبة مع أزرار سريعة */}
                            <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-200 dark:border-slate-700">
                              <h4 className="font-black text-indigo-700 dark:text-indigo-400 text-xs sm:text-sm flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                                {group.title}
                              </h4>
                              
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleBulkDivisionPermissions(group.permissions, 'edit', true)}
                                  className="text-[10px] font-black px-2 py-1 rounded bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 transition-colors"
                                  title="منح كامل الصلاحيات مع تفعيل الإشعارات"
                                >
                                  إضافة + 🔔
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleBulkDivisionPermissions(group.permissions, 'view', false)}
                                  className="text-[10px] font-black px-2 py-1 rounded bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/20 transition-colors"
                                  title="منح عرض فقط"
                                >
                                  عرض 👁️
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleBulkDivisionPermissions(group.permissions, 'none', false)}
                                  className="text-[10px] font-black px-2 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 transition-colors"
                                  title="تعطيل الكل"
                                >
                                  إلغاء ❌
                                </button>
                              </div>
                            </div>

                            {/* قائمة الصفحات والسجلات */}
                            <div className="flex flex-col gap-2 flex-1">
                              {group.permissions.map(p => {
                                if ((p as any).isHeader) {
                                  return (
                                    <div key={p.key} className="mt-2 mb-1 p-2 rounded-xl bg-slate-100/60 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 flex items-center gap-2">
                                      <Briefcase className="w-3.5 h-3.5 text-amber-500" />
                                      <span className="text-xs font-black text-slate-700 dark:text-slate-300">{p.shortLabel}</span>
                                    </div>
                                  );
                                }

                                const curLevel = userPermissions[p.key] || 'none';
                                const hasAccess = curLevel !== 'none';
                                const notifActive = Boolean(userNotifications[p.key]);

                                return (
                                  <div 
                                    key={p.key} 
                                    className={`flex items-center justify-between gap-2 p-2 rounded-xl bg-white dark:bg-slate-900/60 border transition-colors ${
                                      hasAccess 
                                        ? 'border-indigo-300 dark:border-indigo-600/60 shadow-sm' 
                                        : 'border-slate-200/60 dark:border-slate-700/50'
                                    } ${(p as any).indent === 1 ? 'mr-2 border-r-2 border-r-indigo-500/40' : (p as any).indent === 2 ? 'mr-4 border-r-2 border-r-teal-500/40' : ''}`}
                                  >
                                    <div className="min-w-0 flex-1 flex items-center gap-2">
                                      {(p as any).icon && <span className="text-slate-500 dark:text-slate-400 shrink-0">{(p as any).icon}</span>}
                                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate" title={p.label}>
                                        {p.shortLabel}
                                      </span>
                                    </div>

                                    {/* مستوى الوصول + زر الإشعار المستقل */}
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <div className="flex bg-slate-100 dark:bg-slate-950 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
                                        <button
                                          type="button"
                                          onClick={() => handlePermissionChange(p.key, 'none')}
                                          className={`px-2 py-1 text-[10px] font-black rounded-md transition-all ${
                                            curLevel === 'none'
                                              ? 'bg-white dark:bg-slate-700 text-rose-600 dark:text-rose-400 shadow-sm'
                                              : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                                          }`}
                                        >
                                          لا يوجد
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handlePermissionChange(p.key, 'view')}
                                          className={`px-2 py-1 text-[10px] font-black rounded-md transition-all ${
                                            curLevel === 'view'
                                              ? 'bg-blue-600 text-white shadow-sm'
                                              : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                                          }`}
                                        >
                                          عرض
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handlePermissionChange(p.key, 'edit')}
                                          className={`px-2 py-1 text-[10px] font-black rounded-md transition-all ${
                                            curLevel === 'edit'
                                              ? 'bg-indigo-600 text-white shadow-sm'
                                              : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                                          }`}
                                        >
                                          عرض وإضافة
                                        </button>
                                      </div>

                                      {/* زر الإشعارات المستقل: 🔔 */}
                                      <button
                                        type="button"
                                        disabled={!hasAccess}
                                        onClick={() => handleNotificationToggle(p.key)}
                                        title={
                                          !hasAccess
                                            ? 'الإشعارات معطلة لعدم وجود صلاحية وصول'
                                            : notifActive
                                            ? 'الإشعارات مفعلة لهذه الصفحة (انقر للإيقاف)'
                                            : 'الإشعارات متوقفة (انقر للتفعيل)'
                                        }
                                        className={`px-2 py-1 rounded-lg text-[10px] font-black flex items-center gap-1 border transition-all ${
                                          !hasAccess
                                            ? 'opacity-30 cursor-not-allowed bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400'
                                            : notifActive
                                            ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300 border-amber-500/50 shadow-sm ring-1 ring-amber-400/50'
                                            : 'bg-slate-100 dark:bg-slate-800/80 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 border-slate-200 dark:border-slate-700'
                                        }`}
                                      >
                                        {notifActive ? <Bell className="w-3 h-3 text-amber-500 fill-amber-500" /> : <BellOff className="w-3 h-3" />}
                                        <span className="hidden sm:inline">{notifActive ? 'إشعار' : 'إيقاف'}</span>
                                      </button>
                                    </div>

                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ===== التبويب الثالث: صلاحيات المواقف الشهرية والتقارير المخصصة ===== */}
                {modalTab === 'reports_perms' && (
                  <div className="space-y-6 animate-in fade-in duration-200">
                    <div className="p-4 rounded-2xl bg-purple-50/60 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/60">
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                        <h4 className="text-sm font-black text-slate-800 dark:text-white">
                          المواقف الشهرية والتقارير المخصصة للجهات الخارجية والفروع
                        </h4>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        خصص التقارير والمواقف المحددة للمستخدم الخارجي (مع مستوى الصلاحية وزر الإشعار لكل موقف)، دون انقطاع النصوص أو تمرير عشوائي.
                      </p>
                    </div>

                    {/* الموقف الرئيسي المخصص */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                          الموقف الرئيسي المخصص للحساب:
                        </label>
                        <select
                          value={assignedReportKey}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAssignedReportKey(val);
                            if (val !== 'none') {
                              handlePermissionChange(val, reportAccessLevel);
                            }
                          }}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                        >
                          {ASSIGNED_REPORT_OPTIONS.map(opt => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                          مستوى الوصول الافتراضي
                        </label>
                        <select
                          value={reportAccessLevel}
                          onChange={(e) => {
                            const lvl = e.target.value as 'edit' | 'view';
                            setReportAccessLevel(lvl);
                            if (assignedReportKey !== 'none') {
                              handlePermissionChange(assignedReportKey, lvl);
                            }
                          }}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                        >
                          <option value="edit">عرض وإضافة (كامل)</option>
                          <option value="view">عرض واطلاع فقط</option>
                        </select>
                      </div>
                    </div>

                    {/* شبكة بطاقات المواقف الشهرية الواضحة دون انقطاع نصوص */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {DETAILED_REPORTS_LIST.map(rep => {
                        const curLevel = userPermissions[rep.key] || (assignedReportKey === rep.key ? reportAccessLevel : 'none');
                        const hasAccess = curLevel !== 'none';
                        const notifActive = Boolean(userNotifications[rep.key]);

                        return (
                          <div
                            key={rep.key}
                            className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                              hasAccess
                                ? 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-400/60 dark:border-indigo-600/60 shadow-md ring-1 ring-indigo-400/30'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-1.5">
                                <div className="flex items-center gap-2">
                                  {rep.icon}
                                  <h5 className="text-xs sm:text-sm font-black text-slate-800 dark:text-white break-words">
                                    {rep.title}
                                  </h5>
                                </div>
                                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                                  {rep.category}
                                </span>
                              </div>
                              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 leading-relaxed break-words">
                                {rep.desc}
                              </p>
                            </div>

                            {/* أزرار الصلاحية والإشعارات للموقف */}
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                              <div className="flex bg-slate-100 dark:bg-slate-950 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
                                <button
                                  type="button"
                                  onClick={() => handlePermissionChange(rep.key, 'none')}
                                  className={`px-2 py-1 text-[10px] font-black rounded-md transition-all ${
                                    curLevel === 'none'
                                      ? 'bg-white dark:bg-slate-700 text-rose-600 dark:text-rose-400 shadow-sm'
                                      : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                                  }`}
                                >
                                  لا يوجد
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePermissionChange(rep.key, 'view')}
                                  className={`px-2 py-1 text-[10px] font-black rounded-md transition-all ${
                                    curLevel === 'view'
                                      ? 'bg-blue-600 text-white shadow-sm'
                                      : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                                  }`}
                                >
                                  عرض
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePermissionChange(rep.key, 'edit')}
                                  className={`px-2 py-1 text-[10px] font-black rounded-md transition-all ${
                                    curLevel === 'edit'
                                      ? 'bg-indigo-600 text-white shadow-sm'
                                      : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                                  }`}
                                >
                                  عرض وإضافة
                                </button>
                              </div>

                              <button
                                type="button"
                                disabled={!hasAccess}
                                onClick={() => handleNotificationToggle(rep.key)}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black flex items-center gap-1.5 border transition-all ${
                                  !hasAccess
                                    ? 'opacity-30 cursor-not-allowed bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400'
                                    : notifActive
                                    ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300 border-amber-500/50 shadow-sm ring-1 ring-amber-400/50'
                                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                {notifActive ? <Bell className="w-3.5 h-3.5 text-amber-500 fill-amber-500" /> : <BellOff className="w-3.5 h-3.5" />}
                                <span>{notifActive ? 'إشعار مفعل' : 'إشعار معطل'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              </div>

              {/* أخطاء وزر الحفظ */}
              {modalError && (
                <div className="p-3 mx-6 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-black flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="flex items-center justify-between p-4 px-6 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 shrink-0">
                <div className="text-xs text-slate-400 font-bold">
                  الصلاحيات المحددة: <strong className="text-indigo-600 dark:text-indigo-400">{Object.keys(userPermissions).length}</strong> صفحة | الإشعارات المفعلة: <strong className="text-amber-500">{Object.values(userNotifications).filter(Boolean).length}</strong>
                </div>

                <div className="flex items-center gap-3">
                  <button 
                    type="button" 
                    onClick={() => { setShowModal(false); setEditingUser(null); }} 
                    className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-black transition-colors"
                  >
                    إلغاء
                  </button>
                  <button 
                    type="submit" 
                    disabled={saving} 
                    className="px-7 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black disabled:opacity-50 shadow-lg shadow-indigo-600/30 transition-all flex items-center gap-2"
                  >
                    {saving && <div className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />}
                    <span>{saving ? 'جاري الحفظ...' : (editingUser ? 'حفظ التعديلات والصلاحيات' : 'إنشاء الحساب وتفعيل الصلاحيات')}</span>
                  </button>
                </div>
              </div>
            </form>

          </div>
        </div>,
        document.body
      )}

      {/* Modal عرض تفاصيل صلاحيات وإشعارات المستخدم */}
      {mounted && viewingPermsUser && createPortal(
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200" dir="rtl">
          <div className="w-full max-w-xl max-h-[85vh] overflow-hidden flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-[2rem] shadow-2xl">
            <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center border border-indigo-500/20">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-800 dark:text-white flex items-center gap-2">
                    <span>صلاحيات وإشعارات:</span>
                    <span className="text-indigo-600 dark:text-indigo-400">{viewingPermsUser.name}</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {viewingPermsUser.department || viewingPermsUser.workplace || 'بدون تحديد'} {viewingPermsUser.unit ? ` - ${viewingPermsUser.unit}` : ''} ({ROLES.find(r => r.value === viewingPermsUser.role)?.label?.split('(')[0] || 'موظف'})
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setViewingPermsUser(null)} 
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3 flex-1 custom-scrollbar">
              {viewingPermsUser.role === 'admin' ? (
                <div className="p-6 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 font-bold text-sm text-center">
                  هذا الحساب يمتلك صلاحية «مدير نظام كاملة» ومخوّل لكافة أقسام ووظائف النظام.
                </div>
              ) : (() => {
                const permsEntries = Object.entries(viewingPermsUser.permissions || {});
                if (permsEntries.length === 0) {
                  return (
                    <div className="p-8 text-center text-slate-400 font-bold text-sm">
                      لا توجد صلاحيات مخصصة لهذا المستخدم حالياً.
                    </div>
                  );
                }

                return (
                  <div className="space-y-2">
                    {permsEntries.map(([key, level]) => {
                      const permObj = ALL_PERMISSIONS.find(p => p.key === key);
                      const repObj = DETAILED_REPORTS_LIST.find(r => r.key === key);
                      const title = permObj?.label || repObj?.title || key;
                      const hasNotif = Boolean(viewingPermsUser.notifications?.[key]);

                      return (
                        <div key={key} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            {title}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                              level === 'edit'
                                ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30'
                                : 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30'
                            }`}>
                              {level === 'edit' ? 'عرض وإضافة' : 'عرض فقط'}
                            </span>
                            {hasNotif ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-black bg-amber-500/15 text-amber-500 border border-amber-500/30 flex items-center gap-1">
                                <Bell className="w-3 h-3" /> مفعل
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-black bg-slate-200 dark:bg-slate-700 text-slate-400 flex items-center gap-1">
                                <BellOff className="w-3 h-3" /> معطل
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* نافذة إعادة تعيين كلمة المرور */}
      {mounted && confirmResetUser && createPortal(
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-3" dir="rtl">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-black text-slate-800 dark:text-white mb-2">إعادة تعيين كلمة المرور</h3>
            <p className="text-xs text-slate-400 mb-4">
              أدخل كلمة المرور الجديدة للمستخدم: <strong className="text-indigo-500">{confirmResetUser.name}</strong>
            </p>
            <input
              type="text"
              value={resetNewPassword}
              onChange={e => setResetNewPassword(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm font-mono text-center mb-4 text-slate-800 dark:text-white"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmResetUser(null)} className="px-4 py-2 rounded-xl text-xs font-black bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">إلغاء</button>
              <button 
                onClick={async () => {
                  try {
                    const token = await auth.currentUser?.getIdToken();
                    if (!token) throw new Error('يرجى تسجيل الدخول');
                    const res = await fetch('/api/admin/users', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                      body: JSON.stringify({ action: 'resetPassword', uid: confirmResetUser.id, newPassword: resetNewPassword })
                    });
                    const d = await res.json();
                    if (d.ok) {
                      showToast('تم تعيين كلمة المرور بنجاح', 'success');
                      setConfirmResetUser(null);
                    } else {
                      showToast(d.message || 'فشلت العملية', 'error');
                    }
                  } catch (e: any) {
                    showToast(e.message, 'error');
                  }
                }} 
                className="px-5 py-2 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30"
              >
                تحديث كلمة المرور
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Toast Notification */}
      {toast && (
        <div className={`fixed bottom-6 left-6 z-[10000] px-5 py-3 rounded-2xl text-xs font-black shadow-2xl flex items-center gap-2 border animate-in slide-in-from-bottom duration-300 ${
          toast.type === 'success' 
            ? 'bg-emerald-500 text-white border-emerald-400 shadow-emerald-500/30' 
            : 'bg-rose-500 text-white border-rose-400 shadow-rose-500/30'
        }`}>
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{toast.text}</span>
        </div>
      )}
    </DashboardLayout>
  );
}

export default function UsersPage() {
  return (
    <Suspense fallback={
      <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#050810]">
        <div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
      </div>
    }>
      <UsersContent />
    </Suspense>
  );
}
