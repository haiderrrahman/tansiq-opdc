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
import { Briefcase, Users, ShieldCheck, Plus, Trash2, Edit, X, Eye, EyeOff, Search, CheckCircle2, AlertTriangle, Activity, History, Key, Home, Archive, BookOpen, ClipboardList, PenTool, Fingerprint, Mail, Send, FileText, Settings, Radio, Zap, Cpu, UserCheck, User, MapPin, Droplet, Factory, Warehouse, Wrench, RefreshCw, Truck, MessageSquare, Ban, Unlock, ArrowDownCircle, LayoutDashboard, BarChart, CheckSquare, BarChart3, Building, Scale, FileSpreadsheet, ClipboardCheck, CheckCircle, Check, Plane, Calendar, Clock, Table2, Network, Award, GraduationCap, TrendingUp, Globe, Filter, ChevronDown } from 'lucide-react';
import { normalizeDepartmentName, OFFICIAL_DEPARTMENTS, EXTERNAL_COMPANY_ENTITIES, isExternalInquiryUser, getUserExternalEntity, getUserExternalEntities, isCoordinationDepartment, getMatchedExternalEntity, PROVINCIAL_BRANCHES, getDivisionForBranch, extractBranchFromWorkplace } from '@/lib/departments';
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

const PERMISSION_GROUPS = [
  {
    title: 'شعبة الإدارة والحاسبة',
    permissions: [
      { key: 'admin_and_it', label: 'الرئيسية (الإدارة والحاسبة)', shortLabel: 'الرئيسية', indent: 0, icon: <Home className="w-4 h-4" /> },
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
      { key: 'fp_staff_table', label: 'ملاك ومنتسبي القسم (البصمة)', shortLabel: 'الملاك', indent: 2, icon: <Table2 className="w-4 h-4" /> },
      { key: 'u_incoming', label: 'وحدة الوارد', shortLabel: 'وحدة الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'u_outgoing', label: 'وحدة الصادر', shortLabel: 'وحدة الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'u_archive', label: 'وحدة الأرشفة', shortLabel: 'وحدة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'u_papers', label: 'وحدة الإبراق والأوراق الرسمية', shortLabel: 'وحدة الإبراق', indent: 1, icon: <Radio className="w-4 h-4" /> },
    ]
  },
  {
    title: 'شعبة المتابعة اللوجستية',
    permissions: [
      { key: 'logistics_follow_up', label: 'الرئيسية (الشعبة اللوجستية)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'logistics_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'logistics_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'committees', label: 'وحدة متابعة اللجان التحقيقية', shortLabel: 'اللجان التحقيقية', indent: 1, icon: <ShieldCheck className="w-4 h-4" /> },
      { key: 'electronic_systems', label: 'وحدة المتابعة التقنية للأنظمة', shortLabel: 'المتابعة التقنية', indent: 1, icon: <Cpu className="w-4 h-4" /> },
      { key: 'correspondence', label: 'وحدة متابعة اجابات المراسلات', shortLabel: 'اجابات المراسلات', indent: 1, icon: <MessageSquare className="w-4 h-4" /> },
      { key: 'logistics_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
      { key: 'minister', label: 'تقارير السيد الوزير', shortLabel: 'تقارير الوزير', indent: 2, icon: <FileText className="w-4 h-4" /> },
      { key: 'deputy', label: 'تقارير السيد الوكيل', shortLabel: 'تقارير الوكيل', indent: 2, icon: <FileText className="w-4 h-4" /> },
      { key: 'generators', label: 'المولدات السكنية', shortLabel: 'المولدات السكنية', indent: 2, icon: <Zap className="w-4 h-4" /> },
    ]
  },
  {
    title: 'شعبة متابعة المنطقة الجنوبية وفرع واسط',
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
      { key: 'southern_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
    ]
  },
  {
    title: 'شعبة متابعة فروع الفرات الأوسط',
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
      { key: 'middle_euphrates_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
    ]
  },
  {
    title: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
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
      { key: 'central_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
    ]
  },
  {
    title: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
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
      { key: 'western_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
    ]
  },
  {
    title: 'شعبة متابعة الحوضيات',
    permissions: [
      { key: 'tankers_follow_up', label: 'الرئيسية (الحوضيات)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      { key: 'tankers_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 1, icon: <Mail className="w-4 h-4" /> },
      { key: 'tankers_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 1, icon: <Send className="w-4 h-4" /> },
      { key: 'u_tankers_archive', label: 'وحدة إدارة الأرشفة', shortLabel: 'وحدة إدارة الأرشفة', indent: 1, icon: <Archive className="w-4 h-4" /> },
      { key: 'u_tankers_baghdad', label: 'وحدة متابعة الحوضيات / بغداد', shortLabel: 'حوضيات بغداد', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'u_tankers_middle', label: 'وحدة متابعة الحوضيات / الفرات الاوسط', shortLabel: 'حوضيات الفرات الأوسط', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'u_tankers_south', label: 'وحدة متابعة الحوضيات / الجنوبية', shortLabel: 'حوضيات المنطقة الجنوبية', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'u_tankers_west', label: 'وحدة متابعة الحوضيات / الغربية', shortLabel: 'حوضيات المنطقة الغربية', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'tankers_system', label: 'نظام متابعة الحوضيات', shortLabel: 'نظام متابعة الحوضيات', indent: 1, icon: <Truck className="w-4 h-4" /> },
      { key: 'tankers_chat', label: 'مجموعة المشرفين', shortLabel: 'مجموعة المشرفين', indent: 1, icon: <MessageSquare className="w-4 h-4" /> },
      { key: 'tankers_corrections', label: 'طلبات تصحيح المواقع', shortLabel: 'طلبات تصحيح المواقع', indent: 1, icon: <AlertTriangle className="w-4 h-4" /> },
      { key: 'tankers_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 1, icon: <PenTool className="w-4 h-4" /> },
    ]
  },
  {
    title: 'شعبة النقل الأهلي',
    permissions: [
      { key: 'private_transport', label: 'الرئيسية للشعبة (النقل الأهلي)', shortLabel: 'الرئيسية للشعبة', indent: 0, icon: <Home className="w-4 h-4" /> },
      
      // 1. وحدة الاعتمادية
      { key: 'hdr_accreditation', label: 'وحدة الاعتمادية', shortLabel: 'وحدة الاعتمادية', isHeader: true, indent: 1 },
      { key: 'private_transport_reliability', label: 'موقف اعتماد الحوضيات', shortLabel: 'اعتماد الحوضيات', indent: 2, icon: <ShieldCheck className="w-4 h-4 text-emerald-400" /> },
      { key: 'private_transport_accreditation_stations', label: 'اعتماد المحطات الأهلية', shortLabel: 'اعتماد المحطات الأهلية', indent: 2, icon: <Building className="w-4 h-4 text-indigo-400" /> },
      { key: 'private_transport_drivers', label: 'موقف السواق الأهليين', shortLabel: 'موقف السواق الأهليين', indent: 2, icon: <Users className="w-4 h-4 text-cyan-400" /> },
      
      // 2. وحدة المنع
      { key: 'hdr_bans', label: 'وحدة المنع', shortLabel: 'وحدة المنع', isHeader: true, indent: 1 },
      { key: 'private_transport_ban_lift', label: 'المنع ورفع المنع', shortLabel: 'المنع ورفع المنع', indent: 2, icon: <Ban className="w-4 h-4 text-rose-400" /> },
      
      // 3. وحدة الإدارة
      { key: 'hdr_admin', label: 'وحدة الإدارة', shortLabel: 'وحدة الإدارة', isHeader: true, indent: 1 },
      { key: 'private_transport_incoming_mail', label: 'البريد الوارد', shortLabel: 'البريد الوارد', indent: 2, icon: <Mail className="w-4 h-4 text-rose-400" /> },
      { key: 'private_transport_outgoing_mail', label: 'البريد الصادر', shortLabel: 'البريد الصادر', indent: 2, icon: <Send className="w-4 h-4 text-sky-400" /> },
      { key: 'private_transport_archive', label: 'أرشيف ومراسلات الشعبة', shortLabel: 'أرشيف ومراسلات الشعبة', indent: 2, icon: <Archive className="w-4 h-4 text-emerald-400" /> },
      
      // 4. وحدة متابعة مواقع التحميل والتفريغ
      { key: 'hdr_loading_sites', label: 'وحدة متابعة مواقع التحميل والتفريغ', shortLabel: 'وحدة متابعة مواقع التحميل والتفريغ', isHeader: true, indent: 1 },
      { key: 'private_transport_tanker_reports', label: 'الحوادث والمعوقات', shortLabel: 'الحوادث والمعوقات', indent: 2, icon: <AlertTriangle className="w-4 h-4 text-amber-400" /> },
      
      // 5. إدارة وأعمال الشعبة
      { key: 'hdr_division_admin', label: 'إدارة وأعمال الشعبة', shortLabel: 'إدارة وأعمال الشعبة', isHeader: true, indent: 1 },
      { key: 'private_transport_stationery', label: 'احتياجات الشعبة', shortLabel: 'احتياجات الشعبة', indent: 2, icon: <PenTool className="w-4 h-4 text-purple-400" /> },
    ]
  },
  {
    title: 'وحدة الجودة وتقييم الأداء المؤسسي',
    permissions: [
      { key: 'performance_spss', label: 'الرئيسية (تقييم الأداء)', shortLabel: 'الرئيسية', indent: 0, icon: <Home className="w-4 h-4" /> },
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

const WORKPLACE_DIVISIONS = [
  "مكتب مدير القسم",
  "شعبة الإدارة والحاسبة",
  "شعبة المتابعة اللوجستية",
  "شعبة متابعة الحوضيات",
  "شعبة متابعة النقل الأهلي",
  "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد",
  "شعبة متابعة المنطقة الجنوبية وفرع واسط",
  "شعبة متابعة فروع الفرات الأوسط",
  "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى",
  "وحدة الجودة وتقييم الأداء المؤسسي"
];

const WORKPLACE_BRANCHES = [
  "فرع البصرة",
  "فرع ميسان",
  "فرع ذي قار",
  "فرع واسط",
  "فرع المثنى",
  "فرع النجف الأشرف",
  "فرع كربلاء المقدسة",
  "فرع بابل",
  "فرع الديوانية",
  "فرع كركوك",
  "فرع ديالى",
  "فرع الأنبار",
  "فرع نينوى",
  "فرع صلاح الدين",
  "هيأة توزيع بغداد",
  "فرع الرصافة",
  "فرع الكرخ"
];

const WORKPLACE_COMMISSIONS = [
  "هيأة المواد والمستودعات",
  "هيأة التجهيز والنقل",
  "هيأة الدراسات والتخطيط والمتابعة",
  "هيأة الشؤون المالية",
  "هيأة الشؤون القانونية",
  "هيأة إدارة وتنمية الموارد البشرية",
  "هيأة التفتيش",
  "الهيأة الهندسية",
  "هيأة تقنية المعلومات والحاسبة",
  "هيأة المشاريع"
];

const WORKPLACE_CENTRAL_DEPTS = [
  "قسم العلاقات والإعلام المركزي",
  "قسم البيئة المركزي",
  "قسم الخدمات المركزية",
  "قسم البحوث المركزي",
  "قسم المطابقة المركزي",
  "قسم الفحص الهندسي المركزي",
  "قسم التدقيق والرقابة الداخلية",
  "قسم السلامة والإطفاء المركزي",
  "قسم العمليات وتنسيق التجهيز",
  "قسم شؤون المواطنين",
  "مكتب الاستعلامات المركزي"
];

const WORKPLACE_HQ_AND_MINISTRY = [
  "مقر شركة توزيع المنتجات النفطية",
  "مكتب السيد المدير العام",
  "مكتب السيد معاون المدير العام الأول",
  "مكتب السيد معاون المدير العام الثاني",
  "أمانة سر مجلس الإدارة",
  "وزارة النفط - مكتب السيد الوزير",
  "وزارة النفط - مكتب السيد وكيل الوزارة لشؤون التوزيع",
  "وزارة النفط - الدائرة الفنية",
  "وزارة النفط - الدائرة الإدارية والمالية",
  "وزارة النفط - الدائرة القانونية",
  "وزارة النفط - دائرة الدراسات والتخطيط والمتابعة"
];

const ALL_STRUCTURED_WORKPLACES = [
  ...WORKPLACE_DIVISIONS,
  ...WORKPLACE_BRANCHES,
  ...WORKPLACE_COMMISSIONS,
  ...WORKPLACE_CENTRAL_DEPTS,
  ...WORKPLACE_HQ_AND_MINISTRY
];

const WORKPLACES = ALL_STRUCTURED_WORKPLACES;

const ASSIGNED_REPORT_OPTIONS = [
  { value: 'none', label: 'بدون تقييد موقف محدد (افتراضي - كادر داخلي يرى مواقف شعبته)', category: 'عام' },
  { value: 'branch_all', label: 'كافة مواقف وسجلات الفرع / الشعبة (شامل)', category: 'عام' },
  
  // المحطات والمولدات
  { value: 'weekly_quantities', label: 'موقف محطات الوقود والكميات الأسبوعية (تفصيلي)', category: 'المحطات والمولدات' },
  { value: 'generators', label: 'موقف المولدات السكنية (خاص بالفروع التوزيعية)', category: 'المحطات والمولدات' },

  // الإدارة والأمن
  { value: 'committees_monthly', label: 'الموقف الشهري للجان التحقيقية والفنية', category: 'الإدارة والأمن' },
  { value: 'projects_monthly', label: 'الموقف الشهري للمشاريع ونسب الإنجاز', category: 'الإدارة والأمن' },
  { value: 'field_tours_monthly', label: 'الموقف الشهري للجولات الميدانية للمواقع والمنافذ', category: 'الإدارة والأمن' },
  { value: 'advanced_staff_monthly', label: 'الموقف الشهري لتواجد الكوادر المتقدمة بالاستعلامات', category: 'الإدارة والأمن' },
  
  // المعامل ودوائر الدولة
  { value: 'factories_monthly', label: 'الموقف الشهري للمجهز للمعامل (إسفلت، جص، طابوق...)', category: 'المعامل ودوائر الدولة' },
  
  // حركة المنتجات
  { value: 'government_transport_monthly', label: 'الموقف الشهري لنشاط نقل السيارات الحكومية والحوضيات', category: 'حركة المنتجات' },
  { value: 'lpg_sales_monthly', label: 'الموقف الشهري لمبيعات الغاز السائل والمنافذ', category: 'حركة المنتجات' },
  { value: 'lpg_cylinders_sales_monthly', label: 'الموقف الشهري لمبيعات أسطوانات الغاز السائل والوكالات', category: 'حركة المنتجات' },
  { value: 'bakeries_white_oil_monthly', label: 'الموقف الشهري لتجهيز الأفران والمخابز بالنفط الأبيض', category: 'حركة المنتجات' },
  { value: 'white_oil_lpg_agencies_monthly', label: 'الموقف الشهري لوكالات النفط الأبيض والغاز الجوالة', category: 'حركة المنتجات' },
  { value: 'stopped_quantities_monthly', label: 'الموقف الشهري بالكميات الموقوفة', category: 'حركة المنتجات' },
  { value: 'stopped_quantities_companies_monthly', label: 'الموقف الشهري بالكميات الموقوفة للشركات الناقلة', category: 'حركة المنتجات' },
  { value: 'packaged_oils_sales_monthly', label: 'الموقف الشهري لمبيعات الزيوت المعبأة', category: 'حركة المنتجات' },
  { value: 'pos_revenue_monthly', label: 'الموقف الشهري لإيرادات الدفع الإلكتروني (POS)', category: 'حركة المنتجات' },
  { value: 'pos_equipment_monthly', label: 'الموقف الشهري لأجهزة الدفع الإلكتروني (POS)', category: 'حركة المنتجات' },
  { value: 'heavy_trans_monthly', label: 'موقف نشاط النقل والتكييل الثقيل', category: 'حركة المنتجات' },

  // الاستعلامات والتقارير الرئاسية
  { value: 'committees', label: 'موقف اللجان التحقيقية والدائمية (إدخال وتحديث وسحب تقارير خاصة بالجهة)', category: 'الاستعلامات والتقارير' },
  { value: 'inquiries', label: 'متابعة الاستعلامات فقط (تسجيل المراجعين للجهات)', category: 'الاستعلامات والتقارير' },
  { value: 'minister', label: 'تقارير السيد الوزير (إدخال ومتابعة جهته التابعة للشركة)', category: 'الاستعلامات والتقارير' },
  { value: 'deputy', label: 'تقارير السيد وكيل الوزارة (إدخال ومتابعة جهته التابعة للشركة)', category: 'الاستعلامات والتقارير' },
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
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [selectedExtEntities, setSelectedExtEntities] = useState<string[]>([]);
  const [assignedReportKey, setAssignedReportKey] = useState<string>('none');
  const [assignedReports, setAssignedReports] = useState<string[]>([]);
  const [reportAccessLevel, setReportAccessLevel] = useState<'edit' | 'view'>('edit');
  const [selectedWorkplace, setSelectedWorkplace] = useState<string>('');
  const [isCustomWorkplace, setIsCustomWorkplace] = useState<boolean>(false);
  const [customWorkplaceText, setCustomWorkplaceText] = useState<string>('');
  const [accountType, setAccountType] = useState<'internal' | 'external'>('internal');
  const [showCoordinationPerms, setShowCoordinationPerms] = useState<boolean>(false);
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setModalError(null);
    if (editingUser) {
      try {
        const extList = getUserExternalEntities(editingUser);
        setSelectedExtEntities(Array.isArray(extList) ? extList : []);
        const rk = editingUser.assignedReportKey || (editingUser.assignedBranch ? 'branch_all' : ((Array.isArray(extList) && extList.length > 0) ? 'inquiries' : 'none'));
        setAssignedReportKey(rk);
        const initialReports = Array.isArray(editingUser.assignedReports)
          ? editingUser.assignedReports
          : (rk && rk !== 'none' && rk !== 'branch_all' ? [rk] : []);
        setAssignedReports(initialReports);
        setReportAccessLevel(editingUser.reportAccessLevel || 'edit');
        
        const rawWp = editingUser.workplace || editingUser.department || '';
        const wp = (Array.isArray(rawWp) ? rawWp.join(' ') : String(rawWp || '')).trim();
        if (wp && !ALL_STRUCTURED_WORKPLACES.includes(wp)) {
          setIsCustomWorkplace(true);
          setCustomWorkplaceText(wp);
          setSelectedWorkplace('custom');
        } else {
          setIsCustomWorkplace(false);
          setCustomWorkplaceText('');
          setSelectedWorkplace(wp || '');
        }

        const isExt = Boolean(editingUser.isExternalEntity) || (wp && !isCoordinationDepartment(wp)) || Boolean(editingUser.assignedBranch);
        setAccountType(isExt ? 'external' : 'internal');
        setShowCoordinationPerms(false);
      } catch (err) {
        console.error('Error preparing editingUser state:', err);
      }
    } else {
      setSelectedExtEntities([]);
      setAssignedReportKey('none');
      setAssignedReports([]);
      setReportAccessLevel('edit');
      setIsCustomWorkplace(false);
      setCustomWorkplaceText('');
      setSelectedWorkplace('');
      setAccountType('internal');
      setShowCoordinationPerms(false);
    }
  }, [editingUser]);

  // جلب بيانات المستخدم الحالي مباشرة من Firestore للتأكد من الـ role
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
        // ترتيب يدوي بالأحدث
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
    setTimeout(() => setToast(null), 3000);
  };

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

      // تحديد مكان العمل بدقة: يدوي مخصص أو مختار من القائمة
      const realWorkplace = (
        isCustomWorkplace
          ? customWorkplaceText.trim()
          : (selectedWorkplace || (fd.get('department') as string) || '')
      ).trim();

      const detectedBranch = extractBranchFromWorkplace(realWorkplace);
      const isInternalAccount = accountType === 'internal';

      // بناء الصلاحيات: إن كانت الصلاحيات معروضة نقرأها من الحقول، وإن لم تكن نحافظ على السابقة
      const permissions: Record<string, string> = {};
      if (isInternalAccount || showCoordinationPerms) {
        ALL_PERMISSIONS.forEach(p => {
          const val = fd.get(`perm_${p.key}`) as string;
          if (val && val !== 'none') permissions[p.key] = val;
        });
      } else if (editingUser?.permissions && typeof editingUser.permissions === 'object') {
        Object.entries(editingUser.permissions).forEach(([k, v]) => {
          if (v && v !== 'none') permissions[k] = String(v);
        });
      }

      // ضبط الصلاحيات للموقف المخصص ومستوى الوصول (عرض أو إضافة)
      const repLevel = reportAccessLevel || 'edit';
      const selectedReportsList = assignedReports.length > 0
        ? assignedReports
        : (assignedReportKey && assignedReportKey !== 'none' && assignedReportKey !== 'branch_all' ? [assignedReportKey] : []);

      const getCategoryForReport = (key: string): 'admin' | 'products' | 'factories' | 'stations' | 'special' => {
        if (['weekly_quantities', 'generators'].includes(key)) return 'stations';
        if (['factories_monthly'].includes(key)) return 'factories';
        if (['committees_monthly', 'projects_monthly', 'field_tours_monthly', 'advanced_staff_monthly'].includes(key)) return 'admin';
        if (['inquiries', 'minister', 'deputy'].includes(key)) return 'special';
        return 'products';
      };

      let prefix = '';
      if (detectedBranch) {
        const divInfo = getDivisionForBranch(detectedBranch);
        prefix = divInfo.divisionKey === 'middle' ? 'middle_euphrates' : divInfo.divisionKey;
      }
      if (!prefix) {
        if (realWorkplace.includes('الجنوبية')) prefix = 'southern';
        else if (realWorkplace.includes('الفرات')) prefix = 'middle_euphrates';
        else if (realWorkplace.includes('الغربية')) prefix = 'western';
        else if (realWorkplace.includes('المركزية')) prefix = 'central';
      }

      if (assignedReportKey === 'committees') {
        permissions.committees = repLevel;
      } else if (assignedReportKey === 'inquiries') {
        permissions.admin_inquiries = repLevel;
        permissions.central_inquiries = repLevel;
      } else if (assignedReportKey === 'minister') {
        permissions.minister = repLevel;
        permissions.committees = 'view';
      } else if (assignedReportKey === 'deputy') {
        permissions.deputy = repLevel;
        permissions.committees = 'view';
      } else if (assignedReportKey === 'generators') {
        permissions.generators = repLevel;
        permissions.committees = 'view';
      } else if (prefix) {
        if (assignedReportKey === 'branch_all' || assignedReportKey === 'all') {
          permissions[`${prefix}_positions`] = repLevel;
          permissions[`${prefix}_admin`] = repLevel;
          permissions[`${prefix}_products`] = repLevel;
          permissions[`${prefix}_factories`] = repLevel;
          permissions[`${prefix}_stations`] = repLevel;
        } else if (selectedReportsList.length > 0) {
          permissions[`${prefix}_positions`] = 'view';
          selectedReportsList.forEach(rk => {
            const cat = getCategoryForReport(rk);
            if (cat !== 'special') {
              permissions[`${prefix}_${cat}`] = repLevel;
            }
          });
        }
      }

      let isExternalEntity = !isInternalAccount || Boolean(detectedBranch);
      if (realWorkplace && !isCoordinationDepartment(realWorkplace)) {
        isExternalEntity = true;
      }

      let externalEntities: string[] = [];
      let externalEntity = '';

      if (assignedReportKey === 'inquiries' && selectedExtEntities.length > 0) {
        isExternalEntity = true;
        externalEntities = selectedExtEntities;
        externalEntity = selectedExtEntities.join('، ');
      } else if (detectedBranch) {
        isExternalEntity = true;
        externalEntity = `فرع ${detectedBranch}`;
        externalEntities = [`فرع ${detectedBranch}`];
      } else if (realWorkplace && !isCoordinationDepartment(realWorkplace)) {
        isExternalEntity = true;
        externalEntity = realWorkplace;
        externalEntities = [realWorkplace];
      }

      // حسابات الجهات الخارجية لا تملك صلاحية شعبة المتابعة المركزية إطلاقاً
      if (isExternalEntity) {
        delete permissions.central_follow_up;
      }

      const userPayload = {
        name, username, role, 
        department: realWorkplace, 
        unit, jobTitle, education, isActive, permissions,
        workplace: realWorkplace,
        assignedBranch: detectedBranch ? `فرع ${detectedBranch}` : '',
        assignedReportKey: assignedReportKey || 'none',
        assignedReports: selectedReportsList,
        reportAccessLevel: repLevel,
        workTraining,
        isExternalEntity,
        externalEntity,
        externalEntities
      };

      if (editingUser) {
        // تحديث مستخدم موجود:
        // 1. تحديث مباشر وفوري في قاعدة بيانات Firestore لضمان حفظ الصلاحيات دائماً دون انقطاع
        const directPayload: Record<string, any> = {
          ...userPayload,
          updatedAt: serverTimestamp(),
          updatedBy: user?.uid || 'admin'
        };
        await setDoc(doc(db, 'users_login', editingUser.id), directPayload, { merge: true });

        // 2. مزامنة مع Auth بالخلفية (إن تم تغيير كلمة المرور مثلاً)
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

        showToast('تم حفظ التعديلات والصلاحيات بنجاح', 'success');
      } else {
        // إنشاء مستخدم جديد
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
            console.warn('API user creation error, falling back to secondary client auth...', apiErr);
            // Fallback عبر Secondary Firebase Auth لضمان عدم توقف الإضافة أبداً
            try {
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
            } catch (fallbackErr: any) {
              let fbMsg = fallbackErr?.message || apiErr?.message || 'فشل إنشاء المستخدم';
              if (fbMsg.includes('email-already-in-use') || fbMsg.includes('EMAIL_EXISTS')) {
                fbMsg = 'اسم المستخدم مسجل مسبقاً، يرجى اختيار اسم مستخدم آخر.';
              }
              throw new Error(fbMsg);
            }
          }
        } else {
          // Direct fallback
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

        if (createSuccess) {
          showToast('تم إنشاء المستخدم بنجاح', 'success');
        }
      }
      setShowModal(false);
      setEditingUser(null);
      setModalError(null);
    } catch (err: any) {
      let msg = err?.message || 'خطأ في الحفظ';
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('Quota exceeded')) {
        msg = 'تم استنفاد الحصة اليومية لمشروع Firebase. يرجى تفعيل خطة Blaze من لوحة Firebase لإلغاء القيود.';
      }
      setModalError(msg);
      showToast(msg, 'error');
    }
    setSaving(false);
  };

  const handleDelete = async (uid: string) => {
    // API لا يدعم الحذف حالياً، يمكننا إضافة support للحذف لاحقاً، أو نعطله حالياً.
    if (!isAdmin || !confirm('هل أنت متأكد من تعطيل/حذف هذا المستخدم؟')) return;
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('الرجاء تسجيل الدخول مجددا');
      
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ action: 'toggleActive', uid, isActive: false })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.message);
      showToast('تم إيقاف المستخدم', 'success');
    }
    catch (e: any) { showToast(e.message || 'خطأ', 'error'); }
  };

  const handleResetPassword = async (targetUser: any, newPass?: string) => {
    if (!targetUser) return;
    const userId = targetUser.id || targetUser.uid;
    setResettingUser(userId);
    try {
      const passwordToSet = newPass && newPass.length >= 6 ? newPass : (resetNewPassword || '11112222');
      const res = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await auth.currentUser?.getIdToken()}`
        },
        body: JSON.stringify({ uid: userId, newPassword: passwordToSet })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'فشلت عملية إعادة التعيين');
      showToast(data.message || `تمت إعادة تعيين كلمة المرور بنجاح إلى ${passwordToSet}`, 'success');
      setConfirmResetUser(null);
      try {
        await logActivity(
          profile || user,
          'إعادة تعيين كلمة المرور',
          `قام المسؤول بإعادة تعيين كلمة المرور للمستخدم (${targetUser.name || targetUser.displayName || targetUser.email || userId})`,
          { uid: userId, targetUid: userId, targetName: targetUser.name || targetUser.displayName || targetUser.email || userId }
        );
      } catch {}
    } catch (e: any) {
      showToast(e.message || 'حدث خطأ أثناء إعادة تعيين كلمة المرور', 'error');
    } finally {
      setResettingUser(null);
    }
  };


  const toggleActive = async (u: any) => {
    if (!isAdmin) return;
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('الرجاء تسجيل الدخول مجددا');
      
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ action: 'toggleActive', uid: u.id, isActive: !u.isActive })
      });
      if (!res.ok) throw new Error();
    } catch {
      showToast('خطأ في تغيير الحالة', 'error');
    }
  };

  // استخراج الشعب المتاحة وإحصاء عدد الموظفين في كل شعبة
  const availableDepartments = useMemo(() => {
    const depts = new Set<string>();
    OFFICIAL_DEPARTMENTS.forEach(d => depts.add(d.name));
    EXTERNAL_COMPANY_ENTITIES.forEach(e => depts.add(e.name));
    users.forEach(u => {
      if (u.department) depts.add(normalizeDepartmentName(u.department));
    });
    return Array.from(depts).filter(Boolean).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [users]);

  const deptCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    users.forEach(u => {
      const d = normalizeDepartmentName(u.department || '') || 'بدون شعبة';
      counts[d] = (counts[d] || 0) + 1;
    });
    return counts;
  }, [users]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter(u => {
      const matchesSearch = !q || 
        u.name?.toLowerCase().includes(q) || 
        u.email?.toLowerCase().includes(q) || 
        u.username?.toLowerCase().includes(q) ||
        u.jobTitle?.toLowerCase().includes(q);
      
      if (!matchesSearch) return false;

      if (selectedDept === 'ALL') return true;
      if (selectedDept === 'NONE') {
        return !u.department || normalizeDepartmentName(u.department) === '';
      }

      const uDept = normalizeDepartmentName(u.department || '');
      return uDept === selectedDept || (u.department && u.department.includes(selectedDept));
    }).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar'));
  }, [users, searchQuery, selectedDept]);

  if (loading || !user || dbLoading) return (
    <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#050810]">
      <div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
    </div>
  );

  return (
    <DashboardLayout>
      <div className="max-w-screen-2xl mx-auto space-y-6 pb-20">
        {/* الرأس */}
        <div className="flex items-center gap-4 relative z-10">
          <div className="h-14 w-14 rounded-2xl bg-indigo-500/20 border border-indigo-500/50 flex items-center justify-center">
            <ShieldCheck className="w-7 h-7 text-indigo-400" />
          </div>
          <div>
            <h2 className="text-3xl font-black text-slate-800 dark:text-white">إدارة المستخدمين والصلاحيات</h2>
            <p className="text-sm font-bold text-slate-400 mt-1">إدارة حسابات المستخدمين وتحديد صلاحيات الوصول وتصنيف الشعب</p>
          </div>
          {isAdmin && (
            <div className="mr-auto flex items-center gap-3">
              <button onClick={() => { setEditingUser(null); setShowModal(true); }} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black flex items-center gap-2 shadow-lg shadow-indigo-500/30">
                <Plus className="w-4 h-4" /> إضافة مستخدم
              </button>
            </div>
          )}
        </div>

        {/* بحث وتصنيف حسب الشعبة وإحصاء */}
        <div className="flex flex-col lg:flex-row gap-4 items-stretch lg:items-center">
          {/* حقل البحث */}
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

          {/* فلتر تصنيف الشعبة لعزل الموظفين */}
          <div className="relative min-w-[280px]">
            <Filter className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-indigo-500 pointer-events-none" />
            <select
              value={selectedDept}
              onChange={e => setSelectedDept(e.target.value)}
              className="w-full bg-slate-50/60 dark:bg-slate-800/60 border border-indigo-200 dark:border-indigo-900/60 rounded-xl pr-9 pl-8 py-2.5 text-sm font-black text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 shadow-sm cursor-pointer appearance-none"
            >
              <option value="ALL">🏢 كافة الشعب والأقسام ({users.length})</option>
              {availableDepartments.map(d => (
                <option key={d} value={d}>
                  {d} ({deptCounts[d] || 0})
                </option>
              ))}
              <option value="NONE">بدون شعبة / إدارة عليا ({deptCounts['بدون شعبة'] || 0})</option>
            </select>
            <ChevronDown className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          </div>

          {/* إحصائيات الحالة والمجموع */}
          <div className="flex flex-wrap gap-2 text-xs font-black">
            <span className="px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
              نشط: {users.filter(u => u.isActive !== false).length}
            </span>
            <span className="px-3 py-2 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/30">
              موقوف: {users.filter(u => u.isActive === false).length}
            </span>
            <span className="px-3 py-2 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/30">
              المعروض: {filtered.length} / {users.length}
            </span>
          </div>
        </div>

        {/* مؤشر الفلتر النشط عند عزل شعبة معينة */}
        {selectedDept !== 'ALL' && (
          <div className="flex items-center justify-between p-3 px-4 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-600 dark:text-indigo-400 text-xs font-bold animate-in fade-in duration-200">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4" />
              <span>
                عرض خاص بموظفي: <strong className="font-black text-indigo-700 dark:text-indigo-300">{selectedDept === 'NONE' ? 'بدون شعبة / إدارة عليا' : selectedDept}</strong> ({filtered.length} موظف)
              </span>
            </div>
            <button
              onClick={() => setSelectedDept('ALL')}
              className="text-xs font-black text-rose-500 hover:text-rose-400 underline"
            >
              إلغاء التصفية وعرض الكل
            </button>
          </div>
        )}

        {/* جدول المستخدمين */}
        {!isAdmin ? (
          <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-8 text-center">
            <AlertTriangle className="w-10 h-10 text-rose-400 mx-auto mb-3" />
            <p className="text-rose-400 font-black">هذه الصفحة متاحة لمدير النظام فقط.</p>
            <p className="text-slate-500 text-sm mt-2 font-bold">دورك الحالي: {dbUserData?.role || profile?.role || 'غير محدد'}</p>
          </div>
        ) : (
          <div className="bg-slate-50/60 dark:bg-slate-800/60 backdrop-blur-2xl rounded-[2rem] border border-slate-300/60 dark:border-slate-600/60 overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-white/80 dark:bg-slate-900/80 text-indigo-300">
                  <tr>
                    <th className="p-4 font-black">الاسم</th>
                    <th className="p-4 font-black">اسم المستخدم</th>
                    <th className="p-4 font-black">العنوان الوظيفي / التحصيل</th>
                    <th className="p-4 font-black">الدور</th>
                    <th className="p-4 font-black text-center">الحالة</th>
                    <th className="p-4 font-black">الصلاحيات</th>
                    <th className="p-4 font-black text-center">إدارة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/50 font-bold text-slate-200">
                  {filtered.length === 0 ? (
                    <tr><td colSpan={7} className="p-10 text-center text-slate-500">لا يوجد مستخدمون مطابقون لمعايير البحث والتصنيف.</td></tr>
                  ) : filtered.map(u => (
                    <tr key={u.id} className="hover:bg-slate-700/30 transition-colors">
                      <td className="p-4">
                        <div className="text-slate-800 dark:text-white font-bold">{u.name || '-'}</div>
                        {(u.department || u.workplace) && (
                          <div className="flex items-center gap-1.5 flex-wrap mt-1">
                            <span className="text-[10px] font-bold text-sky-500">
                              {u.department || u.workplace}{u.unit ? ` - ${u.unit}` : ''}
                            </span>
                            {u.assignedBranch && (
                              <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                فرع {u.assignedBranch.replace(/^فرع\s+/, '')}
                              </span>
                            )}
                            {Array.isArray(u.assignedReports) && u.assignedReports.length > 1 ? (
                              <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20" title={u.assignedReports.join('، ')}>
                                مصنف: {u.assignedReports.length} مواقف {u.reportAccessLevel === 'view' ? '(عرض)' : '(كامل)'}
                              </span>
                            ) : u.assignedReportKey && u.assignedReportKey !== 'none' && u.assignedReportKey !== 'all' ? (
                              <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                                {ASSIGNED_REPORT_OPTIONS.find(o => o.value === u.assignedReportKey)?.label?.split('(')[0]?.trim() || u.assignedReportKey}
                                {u.reportAccessLevel === 'view' ? ' (عرض)' : ' (إضافة وعرض)'}
                              </span>
                            ) : null}
                            {isExternalInquiryUser(u) && !u.assignedBranch && u.assignedReportKey !== 'inquiries' && (
                              <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                                استعلامات{getUserExternalEntity(u) ? `: ${getUserExternalEntity(u)}` : ''}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="p-4 text-slate-400 font-mono text-xs">{u.username || u.email?.split('@')[0] || '-'}</td>
                      <td className="p-4">
                        <div className="text-slate-800 dark:text-white text-xs">{u.jobTitle || '-'}</div>
                        <div className="text-[10px] text-slate-500">{u.education || '-'}</div>
                      </td>
                      <td className="p-4">
                        <span className={`px-2.5 py-1 rounded-lg text-xs font-black border ${u.role === 'admin' ? 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/20 dark:text-amber-400 dark:border-amber-500/40' : ['department_manager', 'deputy_manager_1', 'deputy_manager_2'].includes(u.role) ? 'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-400 dark:border-indigo-500/40' : ['branch_manager', 'deputy_branch_manager'].includes(u.role) ? 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-500/20 dark:text-blue-400 dark:border-blue-500/40' : ['unit_manager'].includes(u.role) ? 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500/40' : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-600/40 dark:text-slate-300 dark:border-slate-300/60 dark:border-slate-600/60'}`}>
                          {ROLES.find(r => r.value === u.role)?.label || u.role || 'موظف / مشاهد'}
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        <button onClick={() => toggleActive(u)} className={`px-3 py-1 rounded-lg text-xs font-black border transition-all ${u.isActive !== false ? 'bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-rose-100 hover:text-rose-700 hover:border-rose-200 dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500/40 dark:hover:bg-rose-500/20 dark:hover:text-rose-400 dark:hover:border-rose-500/40' : 'bg-rose-100 text-rose-700 border-rose-200 hover:bg-emerald-100 hover:text-emerald-700 hover:border-emerald-200 dark:bg-rose-500/20 dark:text-rose-400 dark:border-rose-500/40 dark:hover:bg-emerald-500/20 dark:hover:text-emerald-400 dark:hover:border-emerald-500/40'}`}>
                          {u.isActive !== false ? 'نشط' : 'موقوف'}
                        </button>
                      </td>
                      <td className="p-4">
                        {u.role === 'admin' ? (
                          <span className="text-amber-600 dark:text-amber-400 text-xs font-black">صلاحيات كاملة</span>
                        ) : (() => {
                          const userPerms = ALL_PERMISSIONS.filter(p => u.permissions?.[p.key]);
                          if (userPerms.length === 0) return <span className="text-slate-600 dark:text-slate-400 text-xs">لا صلاحيات</span>;
                          
                          const visiblePerms = userPerms.slice(0, 2);
                          const hiddenCount = userPerms.length - 2;
                          
                          return (
                            <div className="flex flex-wrap items-center gap-1 max-w-[260px]">
                              {visiblePerms.map(p => (
                                <span key={p.key} className="px-2 py-0.5 bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 rounded text-[10px] font-bold border dark:border-indigo-500/20">
                                  {p.label}
                                </span>
                              ))}
                              {hiddenCount > 0 && (
                                <button 
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setViewingPermsUser(u);
                                  }}
                                  dir="rtl" 
                                  className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 dark:text-indigo-300 rounded text-[10px] font-black border dark:border-indigo-800/60 cursor-pointer whitespace-nowrap shadow-sm hover:shadow transition-all"
                                  title="اضغط لعرض كافة الصلاحيات الممنوحة بالتفصيل"
                                >
                                  <span dir="ltr" className="font-mono font-bold">+{hiddenCount}</span>
                                  <span>أخرى</span>
                                </button>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="p-4">
                        <div className="flex justify-center gap-2">
                          <button onClick={() => { setViewingLogsUser(u); setShowLogsModal(true); }} className="p-2 rounded-lg bg-emerald-100 text-emerald-600 hover:bg-emerald-600 hover:text-white dark:bg-emerald-500/20 dark:text-emerald-400 dark:hover:bg-emerald-600" title="سجل العمليات"><Activity className="w-4 h-4" /></button>
                          <button onClick={() => { setEditingUser(u); setShowModal(true); }} className="p-2 rounded-lg bg-blue-100 text-blue-600 hover:bg-blue-600 hover:text-white dark:bg-blue-500/20 dark:text-blue-400 dark:hover:bg-blue-600" title="تعديل الحساب"><Edit className="w-4 h-4" /></button>
                          <button 
                            onClick={() => { setConfirmResetUser(u); setResetNewPassword('11112222'); }} 
                            disabled={resettingUser === u.id}
                            className="p-2 rounded-lg bg-orange-100 text-orange-600 hover:bg-orange-600 hover:text-white dark:bg-orange-500/20 dark:text-orange-400 dark:hover:bg-orange-600 transition-colors disabled:opacity-50" 
                            title="إعادة تعيين كلمة المرور">
                            <Key className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-6 left-1/2 -translate-x-1/2 px-6 py-3 rounded-2xl shadow-2xl border font-black text-sm z-[100000] flex items-center gap-2 transition-all ${toast.type === 'success' ? 'bg-emerald-900/90 text-emerald-300 border-emerald-500/50' : 'bg-rose-900/90 text-rose-300 border-rose-500/50'}`}>
          {toast.type === 'success' ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
          {toast.text}
        </div>
      )}

      {/* Modal إضافة/تعديل مستخدم */}
      {mounted && showModal && createPortal(
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6" dir="rtl">
          <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-[2rem] shadow-2xl custom-scrollbar flex flex-col animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 sticky top-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md z-20">
              <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-indigo-500 dark:text-indigo-400" />
                {editingUser ? 'تعديل بيانات وصلاحيات المستخدم' : 'إضافة مستخدم جديد'}
              </h3>
              <button onClick={() => { setShowModal(false); setEditingUser(null); }} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors"><X className="w-5 h-5" /></button>
            </div>
            <form key={editingUser ? editingUser.id : 'create-new-user'} onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">الاسم الكامل</label>
                  <input name="name" required defaultValue={editingUser?.name || ''} autoComplete="off" className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500" />
                </div>
                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">اسم المستخدم (لاتيني)</label>
                    <input 
                      name="username" 
                      required 
                      defaultValue={editingUser?.username || ''} 
                      autoComplete="off" 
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
                    {editingUser ? 'تغيير كلمة المرور (اتركها فارغة إذا لم ترغب بالتغيير)' : 'كلمة المرور (6 أحرف على الأقل)'}
                  </label>
                  <div className="relative">
                    <input 
                      name="password" 
                      type={showPassword ? 'text' : 'password'} 
                      required={!editingUser} 
                      minLength={6} 
                      placeholder={editingUser ? '•••••••• (اترك الحقل فارغاً للإبقاء على الحالية)' : ''} 
                      className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 font-mono" 
                      dir="ltr" 
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                {/* تصنيف الحساب */}
                <div className="sm:col-span-2 p-3 bg-slate-100/80 dark:bg-slate-900/80 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-2">تصنيف الحساب ونطاق العمل</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAccountType('internal');
                        setAssignedReportKey('none');
                      }}
                      className={`py-2 px-3 rounded-xl text-xs font-black transition-all border flex items-center justify-center gap-2 ${
                        accountType === 'internal'
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-500/20'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                      }`}
                    >
                      <Building className="w-3.5 h-3.5" />
                      <span>كادر قسم التنسيق والمتابعة الداخلي</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountType('external');
                        if (assignedReportKey === 'none') setAssignedReportKey('inquiries');
                      }}
                      className={`py-2 px-3 rounded-xl text-xs font-black transition-all border flex items-center justify-center gap-2 ${
                        accountType === 'external'
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-500/20'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>جهة خارجية / فروع وهيآت الشركة</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">المنصب / الصلاحية</label>
                  <select name="role" required defaultValue={editingUser?.role || 'employee'} className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500">
                    {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300">مكان العمل</label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomWorkplace(!isCustomWorkplace);
                        if (!isCustomWorkplace) {
                          setCustomWorkplaceText(selectedWorkplace && selectedWorkplace !== '__custom__' ? selectedWorkplace : '');
                        }
                      }}
                      className="text-[10px] font-black text-indigo-500 hover:underline"
                    >
                      {isCustomWorkplace ? '📋 اختيار من القائمة' : '✍️ كتابة جهة مخصصة'}
                    </button>
                  </div>
                  {isCustomWorkplace ? (
                    <input
                      name="department"
                      type="text"
                      value={customWorkplaceText}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomWorkplaceText(val);
                        const b = extractBranchFromWorkplace(val);
                        if (b) setAccountType('external');
                      }}
                      placeholder="اكتب اسم مكان العمل أو الجهة هنا..."
                      className="w-full bg-slate-50 dark:bg-slate-950/70 border border-indigo-500 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none"
                    />
                  ) : (
                    <select
                      name="department"
                      value={selectedWorkplace}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__custom__') {
                          setIsCustomWorkplace(true);
                          setCustomWorkplaceText('');
                          return;
                        }
                        setSelectedWorkplace(val);
                        const b = extractBranchFromWorkplace(val);
                        if (b) {
                          setAccountType('external');
                          if (assignedReportKey === 'none') setAssignedReportKey('branch_all');
                        } else if (isCoordinationDepartment(val)) {
                          setAccountType('internal');
                          setAssignedReportKey('none');
                        } else if (val) {
                          setAccountType('external');
                          if (assignedReportKey === 'none') setAssignedReportKey('minister');
                        }
                      }}
                      className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                    >
                      <option value="">بدون تحديد مكان عمل (أو إدارة عليا)</option>
                      <optgroup label="تشكيلات قسم التنسيق والمتابعة المركزي">
                        {WORKPLACE_DIVISIONS.map(w => (
                          <option key={w} value={w}>{w}</option>
                        ))}
                      </optgroup>
                      <optgroup label="الفروع التوزيعية للشركة (المحافظات)">
                        {WORKPLACE_BRANCHES.map(w => (
                          <option key={w} value={w}>{w}</option>
                        ))}
                      </optgroup>
                      <optgroup label="الهيآت بمقر الشركة">
                        {WORKPLACE_COMMISSIONS.map(w => (
                          <option key={w} value={w}>{w}</option>
                        ))}
                      </optgroup>
                      <optgroup label="الأقسام المركزية بمقر الشركة">
                        {WORKPLACE_CENTRAL_DEPTS.map(w => (
                          <option key={w} value={w}>{w}</option>
                        ))}
                      </optgroup>
                      <optgroup label="الإدارة العليا ووزارة النفط">
                        {WORKPLACE_HQ_AND_MINISTRY.map(w => (
                          <option key={w} value={w}>{w}</option>
                        ))}
                      </optgroup>
                      <option value="__custom__">✍️ إدخال جهة مخصصة يدوياً...</option>
                      {selectedWorkplace && !ALL_STRUCTURED_WORKPLACES.includes(selectedWorkplace) && selectedWorkplace !== '__custom__' && (
                        <option value={selectedWorkplace}>{selectedWorkplace}</option>
                      )}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">الوحدة التابع لها (اختياري)</label>
                  <input name="unit" defaultValue={editingUser?.unit || ''} autoComplete="off" className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500" placeholder="مثال: وحدة المتابعة المركزية" />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">العنوان الوظيفي</label>
                  <input name="jobTitle" defaultValue={editingUser?.jobTitle || ''} autoComplete="off" className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500" placeholder="مثال: رئيس مهندسين اقدم" />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">التحصيل الدراسي</label>
                  <input name="education" defaultValue={editingUser?.education || ''} autoComplete="off" className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500" placeholder="مثال: بكالوريوس" />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">حالة الحساب</label>
                  <select name="isActive" defaultValue={editingUser?.isActive !== false ? 'true' : 'false'} className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500">
                    <option value="true">نشط</option>
                    <option value="false">موقوف</option>
                  </select>
                </div>

                {/* تخصيص وتصنيف المواقف المتاحة للمستخدم (كادر داخلي بالشعبة أو جهة خارجية / فرع) */}
                <div className="col-span-1 sm:col-span-2 bg-indigo-50/60 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800/60 rounded-2xl p-4 mt-1 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <Globe className="w-4 h-4 text-indigo-500" />
                      <span className="text-xs font-black text-slate-800 dark:text-white">
                        تخصيص وتصنيف المواقف المتاحة للمستخدم (كادر داخلي بالشعبة أو جهة خارجية / فرع)
                      </span>
                    </div>
                    {(() => {
                      const curWp = isCustomWorkplace ? customWorkplaceText : selectedWorkplace;
                      const detectedB = extractBranchFromWorkplace(curWp);
                      if (!detectedB) return null;
                      return (
                        <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          📍 الفرع التوزيعي التابع له: فرع {detectedB}
                        </span>
                      );
                    })()}
                  </div>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 leading-relaxed">
                    يمكنك تصنيف وتقييد الموظف بموقف محدد أو مواقف مخصصة بحيث لا يشاهد إلا مواقفه فقط داخل شعبته / فرعه، أو تركه افتراضياً لرؤية كافة مواقف الشعبة:
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                        الموقف الرئيسي المخصص له
                      </label>
                      <select 
                        value={assignedReportKey} 
                        onChange={(e) => {
                          const val = e.target.value;
                          setAssignedReportKey(val);
                          if (val !== 'none' && val !== 'branch_all') {
                            setAssignedReports(prev => prev.includes(val) ? prev : [...prev, val]);
                          } else {
                            setAssignedReports([]);
                          }
                        }}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                      >
                        {ASSIGNED_REPORT_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                        مستوى الصلاحية على الموقف
                      </label>
                      <select 
                        value={reportAccessLevel} 
                        onChange={(e) => setReportAccessLevel(e.target.value as any)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                      >
                        <option value="edit">إضافة وتعديل وعرض (كامل)</option>
                        <option value="view">عرض واطلاع فقط</option>
                      </select>
                    </div>
                  </div>

                  {/* إمكانية اختيار أكثر من موقف مخصص (تصنيف متعدد للموظف) */}
                  <div className="pt-2 border-t border-indigo-200/60 dark:border-indigo-800/40">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-black text-slate-700 dark:text-slate-300">
                        اختيار مواقف محددة للموظف (تصنيف مخصص متعدد):
                      </span>
                      {assignedReports.length > 0 && (
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-purple-600 text-white">
                            محدد: {assignedReports.length} مواقف
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setAssignedReports([]);
                              setAssignedReportKey('none');
                            }}
                            className="text-[10px] text-rose-500 hover:underline"
                          >
                            إلغاء التحديد
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5 max-h-56 overflow-y-auto p-1.5 bg-white/50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800 custom-scrollbar">
                      {ASSIGNED_REPORT_OPTIONS.filter(o => o.value !== 'none' && o.value !== 'branch_all').map(opt => {
                        const isChecked = assignedReports.includes(opt.value) || assignedReportKey === opt.value;
                        return (
                          <label 
                            key={opt.value}
                            className={`flex items-center gap-2 p-2 rounded-lg text-xs cursor-pointer border transition-colors ${
                              isChecked 
                                ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-700 dark:text-indigo-300 font-black' 
                                : 'bg-transparent border-transparent hover:bg-slate-200/50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 font-medium'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setAssignedReports(prev => [...prev.filter(x => x !== opt.value), opt.value]);
                                  if (assignedReportKey === 'none') setAssignedReportKey(opt.value);
                                } else {
                                  setAssignedReports(prev => prev.filter(x => x !== opt.value));
                                  if (assignedReportKey === opt.value) setAssignedReportKey('none');
                                }
                              }}
                              className="rounded text-indigo-600 focus:ring-0"
                            />
                            <span className="truncate">{opt.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                    {/* جهات الاستعلامات التي يتابعها أو يسجل مراجعيها (تظهر حصراً عند اختيار متابعة الاستعلامات) */}
                    {assignedReportKey === 'inquiries' && (
                      <div className="pt-3 border-t border-indigo-200/60 dark:border-indigo-800/40">
                        <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                          <span className="text-xs font-black text-indigo-700 dark:text-indigo-300">
                            جهات الاستعلامات التي يتابعها أو يسجل مراجعيها (خاص بموظفي الاستعلامات فقط):
                          </span>
                          {selectedExtEntities.length > 0 && (
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-indigo-600 text-white shadow-sm">
                              محدد: {selectedExtEntities.length}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mb-2">
                          مكان عمل الموظف محدد أعلاه ({isCustomWorkplace ? customWorkplaceText : selectedWorkplace || 'غير محدد'})، وهذه الخيارات تحدد الجهات التي يتابعها أو يسجل مراجعيها في استعلامات الشركة فقط.
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {EXTERNAL_COMPANY_ENTITIES.map(ext => {
                            const isSelected = selectedExtEntities.includes(ext.name);
                            return (
                              <button
                                key={ext.name}
                                type="button"
                                onClick={() => {
                                  setSelectedExtEntities(prev => 
                                    prev.includes(ext.name) ? prev.filter(e => e !== ext.name) : [...prev, ext.name]
                                  );
                                }}
                                className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-bold transition-all text-right border ${
                                  isSelected
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-500/20 font-black'
                                    : 'bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                                }`}
                              >
                                <div className={`w-3.5 h-3.5 rounded flex items-center justify-center border text-[9px] shrink-0 ${
                                  isSelected ? 'bg-white text-indigo-600 border-white' : 'border-slate-400 dark:border-slate-600'
                                }`}>
                                  {isSelected && '✓'}
                                </div>
                                <span className="truncate">{ext.name}</span>
                              </button>
                            );
                          })}
                        </div>
                        {selectedExtEntities.length > 0 && (
                          <div className="flex items-center justify-between mt-2 pt-2 border-t border-indigo-100 dark:border-indigo-900/40 text-[11px] flex-wrap gap-2">
                            <span className="text-indigo-800 dark:text-indigo-300 font-bold">
                              الجهات المحددة للاستعلامات: {selectedExtEntities.join('، ')}
                            </span>
                            <button
                              type="button"
                              onClick={() => setSelectedExtEntities([])}
                              className="text-[10px] font-bold text-rose-500 hover:underline"
                            >
                              إلغاء التحديد
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
              </div>

              {/* الصلاحيات التفصيلية لشعب قسم التنسيق والمتابعة */}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-6 mt-6">
                {accountType === 'external' ? (
                  <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-slate-800 dark:text-white">الصلاحيات التفصيلية لشعب قسم التنسيق والمتابعة</h4>
                        <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                          هذا الحساب مصنف كجهة خارجية، ويتم منحه الوصول للموقف المحدد أعلاه فقط، مع حجب سجلات ومواقف شعب القسم الداخلية.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCoordinationPerms(!showCoordinationPerms)}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 text-xs font-black hover:bg-indigo-50 dark:hover:bg-indigo-950 transition-colors shrink-0 shadow-sm"
                    >
                      {showCoordinationPerms ? 'إخفاء صلاحيات شعب القسم' : '⚙️ تخصيص صلاحيات إضافية لشعب القسم'}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 mb-6">
                    <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shadow-inner">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-black text-slate-800 dark:text-white">الصلاحيات التفصيلية</h3>
                      <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">تحديد مستوى الوصول لكل شعبة وسجل داخل قسم التنسيق والمتابعة المركزي</p>
                    </div>
                  </div>
                )}

                {(accountType === 'internal' || showCoordinationPerms) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                  {PERMISSION_GROUPS.map(group => (
                    <div key={group.title} className="bg-slate-50/80 dark:bg-slate-800/40 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-700/50 shadow-sm flex flex-col">
                      <h4 className="font-black text-indigo-700 dark:text-indigo-400 mb-4 text-sm flex items-center gap-2">
                         <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.6)]"></div>
                         {group.title}
                      </h4>
                      <div className="flex flex-col gap-2 flex-1">
                        {group.permissions.map(p => (p as any).isHeader ? (
                          <div key={p.key} className={`mt-2 mb-1 p-2 rounded-xl bg-slate-100/50 dark:bg-slate-800/50 border border-slate-200/50 dark:border-slate-700/50 flex items-center gap-2 ${(p as any).indent === 1 ? 'mr-3' : ''}`}>
                            <Briefcase className="w-4 h-4 text-orange-500" />
                            <span className="text-xs font-black text-slate-700 dark:text-slate-300">{p.shortLabel}</span>
                          </div>
                        ) : (
                          <div key={p.key} className={`flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-slate-900/50 border border-slate-200/60 dark:border-slate-700/50 hover:border-indigo-300 dark:hover:border-indigo-500/50 transition-colors ${(p as any).indent === 1 ? 'mr-3 border-r-2 border-r-indigo-500/40' : (p as any).indent === 2 ? 'mr-6 border-r-2 border-r-teal-500/40' : ''}`}>
                            <span className="min-w-0 flex-1 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2 leading-relaxed whitespace-normal break-words">
                              {(p as any).icon && <span className="text-slate-500 dark:text-slate-400 shrink-0">{(p as any).icon}</span>}
                              <span>{p.shortLabel}</span>
                            </span>
                            <div className="flex bg-slate-100 dark:bg-slate-950 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800 shrink-0">
                              <label className="cursor-pointer text-center">
                                <input type="radio" name={`perm_${p.key}`} value="none" defaultChecked={(editingUser?.permissions?.[p.key] || 'none') === 'none'} className="peer sr-only" />
                                <div className="px-2 py-1 text-[10px] font-black rounded-md peer-checked:bg-white peer-checked:dark:bg-slate-700 peer-checked:text-rose-600 peer-checked:dark:text-rose-400 peer-checked:shadow-sm text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-400 transition-all">لا يوجد</div>
                              </label>
                              <label className="cursor-pointer text-center">
                                <input type="radio" name={`perm_${p.key}`} value="view" defaultChecked={editingUser?.permissions?.[p.key] === 'view'} className="peer sr-only" />
                                <div className="px-2 py-1 text-[10px] font-black rounded-md peer-checked:bg-blue-500 peer-checked:text-white peer-checked:shadow-sm text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-400 transition-all">عرض</div>
                              </label>
                              <label className="cursor-pointer text-center">
                                <input type="radio" name={`perm_${p.key}`} value="edit" defaultChecked={editingUser?.permissions?.[p.key] === 'edit'} className="peer sr-only" />
                                <div className="px-2 py-1 text-[10px] font-black rounded-md peer-checked:bg-indigo-600 peer-checked:text-white peer-checked:shadow-sm text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-400 transition-all">إضافة</div>
                              </label>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  </div>
                )}
              </div>

              {modalError && (
                <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-black flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-3 sticky bottom-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-4 border-t border-slate-200 dark:border-slate-800 -mx-5 sm:-mx-6 -mb-5 sm:-mb-6 rounded-b-[2rem] z-20">
                <button type="button" onClick={() => { setShowModal(false); setEditingUser(null); setModalError(null); }} className="px-6 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black transition-colors">إلغاء</button>
                <button type="submit" disabled={saving} className="px-8 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black disabled:opacity-50 shadow-lg shadow-indigo-600/30 transition-all">
                  {saving ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Modal عرض كافة صلاحيات المستخدم */}
      {mounted && viewingPermsUser && createPortal(
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200" dir="rtl">
          <div className="w-full max-w-xl max-h-[85vh] overflow-hidden flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-[2rem] shadow-2xl">
            {/* رأس النافذة */}
            <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center border border-indigo-500/20">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
                    <span>صلاحيات المستخدم:</span>
                    <span className="text-indigo-600 dark:text-indigo-400">{viewingPermsUser.name}</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {viewingPermsUser.department || viewingPermsUser.workplace || 'بدون تحديد مكان عمل'} {viewingPermsUser.unit ? ` - ${viewingPermsUser.unit}` : ''} ({ROLES.find(r => r.value === viewingPermsUser.role)?.label || viewingPermsUser.role || 'موظف'})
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

            {/* محتوى الصلاحيات */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              {viewingPermsUser.role === 'admin' ? (
                <div className="p-6 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 font-bold text-sm text-center">
                  هذا الحساب يمتلك صلاحية «مدير نظام كاملة» ومخوّل لكافة أقسام ووظائف النظام.
                </div>
              ) : (() => {
                const userPerms = ALL_PERMISSIONS.filter(p => viewingPermsUser.permissions?.[p.key]);
                if (userPerms.length === 0) {
                  return (
                    <div className="p-8 text-center text-slate-400 font-bold text-sm">
                      لا توجد أي صلاحيات ممنوحة لهذا الحساب حالياً.
                    </div>
                  );
                }

                return (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 text-xs font-black text-slate-500">
                      <span>كافة الصلاحيات المفعلة للحساب</span>
                      <span className="px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-500 font-bold">
                        {userPerms.length} صلاحية مفعلة
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {userPerms.map(p => {
                        const permType = viewingPermsUser.permissions?.[p.key];
                        return (
                          <div 
                            key={p.key} 
                            className="px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 rounded-xl text-xs font-black flex items-center gap-2 shadow-sm"
                          >
                            <Check className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                            <span>{p.label}</span>
                            {permType === 'view' && (
                              <span className="px-1.5 py-0.2 bg-blue-500/10 text-blue-500 text-[10px] rounded font-bold">عرض</span>
                            )}
                            {permType === 'edit' && (
                              <span className="px-1.5 py-0.2 bg-emerald-500/10 text-emerald-500 text-[10px] rounded font-bold">إضافة</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* أزرار الإجراء */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between gap-3">
              <button
                onClick={() => {
                  const u = viewingPermsUser;
                  setViewingPermsUser(null);
                  setEditingUser(u);
                  setShowModal(true);
                }}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-lg shadow-indigo-600/20 transition-all"
              >
                <Edit className="w-3.5 h-3.5" />
                تعديل الصلاحيات
              </button>
              <button
                onClick={() => setViewingPermsUser(null)}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-black transition-all"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Logs Modal */}
      {mounted && showLogsModal && viewingLogsUser && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6" dir="rtl">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={() => setShowLogsModal(false)}></div>
          <div className="relative w-full max-w-4xl bg-white dark:bg-slate-900 rounded-[2rem] shadow-2xl border border-slate-200 dark:border-slate-700 flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-6 border-b border-slate-200 dark:border-slate-800 flex-shrink-0">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400 flex items-center justify-center shadow-inner">
                  <History className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-slate-800 dark:text-white">سجل العمليات</h3>
                  <p className="text-sm font-bold text-slate-500 dark:text-slate-400 mt-1">المستخدم: {viewingLogsUser.name || viewingLogsUser.username || 'غير معروف'}</p>
                </div>
              </div>
              <button onClick={() => setShowLogsModal(false)} className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">
              {logsLoading ? (
                <div className="flex justify-center items-center py-12">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-500"></div>
                </div>
              ) : userLogs.length === 0 ? (
                <div className="text-center py-12 text-slate-500 font-bold">لا يوجد أي نشاط مسجل لهذا المستخدم.</div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
                  <table className="w-full text-sm text-right">
                    <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="p-4 font-black">نوع العملية</th>
                        <th className="p-4 font-black">التفاصيل</th>
                        <th className="p-4 font-black" dir="ltr">التاريخ والوقت</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-700 font-bold text-slate-700 dark:text-slate-300">
                      {userLogs.map(log => (
                        <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                          <td className="p-4"><span className="px-2.5 py-1 rounded-lg text-xs font-black bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">{log.action || '-'}</span></td>
                          <td className="p-4 text-xs whitespace-pre-wrap">{log.details || '-'}</td>
                          <td className="p-4 text-xs" dir="ltr">{log.timestamp?.toDate ? log.timestamp.toDate().toLocaleString('en-GB') : new Date(log.createdAt).toLocaleString('en-GB')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ================= نافذة تأكيد إعادة تعيين كلمة المرور الحديثة ================= */}
      {mounted && confirmResetUser && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200" dir="rtl">
          <div className="relative w-full max-w-md bg-gradient-to-b from-white via-white to-slate-50 dark:from-[#0d1424] dark:via-[#090e1a] dark:to-[#050811] rounded-3xl shadow-[0_25px_70px_rgba(0,0,0,0.6)] border border-slate-200 dark:border-slate-800 p-6 sm:p-8 text-center overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Glowing background halo */}
            <div className="absolute top-0 right-1/2 translate-x-1/2 -mt-20 w-48 h-48 bg-amber-500/20 rounded-full blur-3xl pointer-events-none" />

            <div className="flex justify-center mb-5">
              <div className="relative">
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-amber-500/20 to-orange-500/30 border border-amber-500/40 flex items-center justify-center text-amber-500 shadow-xl shadow-amber-500/20">
                  <Key className="w-10 h-10 animate-pulse" />
                </div>
                <div className="absolute -bottom-1 -right-1 p-1.5 bg-amber-500 rounded-xl text-white shadow-md">
                  <ShieldCheck className="w-4 h-4" />
                </div>
              </div>
            </div>

            <h3 className="text-2xl font-black text-slate-900 dark:text-white mb-2">
              إعادة تعيين كلمة المرور
            </h3>
            
            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-5 leading-relaxed">
              أنت على وشك تعيين كلمة مرور افتراضية لهذا الحساب:
            </p>

            {/* بطاقة معلومات المستخدم */}
            <div className="bg-slate-100/80 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-700/60 mb-5 text-right space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400">الاسم الكامل:</span>
                <span className="text-sm font-black text-slate-900 dark:text-white">{confirmResetUser.name || 'بدون اسم'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400">اسم المستخدم:</span>
                <span className="text-xs font-black text-indigo-500 font-mono" dir="ltr">@{confirmResetUser.username || confirmResetUser.email?.split('@')[0]}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400">الدور / الشعبة:</span>
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{confirmResetUser.department || confirmResetUser.role || '-'}</span>
              </div>
            </div>

            {/* مربع كلمة المرور الجديدة */}
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs sm:text-sm font-black mb-6 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span>كلمة المرور الجديدة للحساب:</span>
              </div>
              <input
                type="text"
                value={resetNewPassword}
                onChange={(e) => setResetNewPassword(e.target.value)}
                className="w-full font-mono text-center text-base tracking-widest bg-amber-500/20 px-3 py-2 rounded-xl text-amber-600 dark:text-amber-300 font-black border border-amber-500/40 focus:outline-none focus:border-amber-400"
                dir="ltr"
                placeholder="11112222"
              />
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-normal">
                يمكنك تركها 11112222 أو كتابة كلمة مرور مخصصة (6 أحرف على الأقل).
              </span>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                disabled={resettingUser === confirmResetUser.id}
                onClick={() => setConfirmResetUser(null)}
                className="flex-1 py-3.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-2xl font-black text-sm transition-all border border-slate-200 dark:border-slate-700/60 disabled:opacity-50"
              >
                إلغاء الأمر
              </button>
              <button
                type="button"
                disabled={resettingUser === confirmResetUser.id}
                onClick={() => handleResetPassword(confirmResetUser, resetNewPassword)}
                className="flex-1 py-3.5 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-600 hover:to-orange-600 text-white rounded-2xl font-black text-sm shadow-lg shadow-amber-500/30 transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {resettingUser === confirmResetUser.id ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>جارٍ التعيين...</span>
                  </>
                ) : (
                  <span>تأكيد التعيين</span>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </DashboardLayout>
  );
}

export default function UsersPage() {
  return <Suspense fallback={null}><UsersContent /></Suspense>;
}
