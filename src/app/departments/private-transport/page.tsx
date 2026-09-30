"use client";
import { Briefcase, Award, Send, Mail, PenTool, ClipboardList, BookOpen, Users, Truck, ClipboardCheck, Plus, Trash2, Search, Building2, Ban, AlertTriangle, FileText, MapPin, ShieldAlert, CheckCircle, GraduationCap, TrendingUp, Plane, Calendar, Clock, X, Lightbulb } from 'lucide-react';


import React, { Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';

import BroadcastsComponent from '@/components/BroadcastsComponent';
import DivisionStaffForwardedMailTab from '@/components/DivisionStaffForwardedMailTab';
import DivisionStaffEvaluationTab from '@/components/DivisionStaffEvaluationTab';

import { db } from '@/lib/firebase';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp } from 'firebase/firestore';

import Link from 'next/link';
import BranchMailSystem from '@/components/BranchMailSystem';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import CentralEmployeeRecordManager from '@/components/CentralEmployeeRecordManager';
import EmployeeProfileTabs from '@/components/EmployeeProfileTabs';

const fmt = (d: any) => { if (!d) return '-'; const x = d.toDate ? d.toDate() : new Date(d); return isNaN(x.getTime()) ? '-' : x.toLocaleDateString('ar-IQ'); };
const num = (v: any) => { const n = Number(String(v || '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };

function PrivateTransportContent() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';
  const unauthorizedTab = false;
  const [theme, setTheme] = useState('dark');
  const [drivers, setDrivers] = useState<any[]>([]);
  const [tankers, setTankers] = useState<any[]>([]);
  const [banLifts, setBanLifts] = useState<any[]>([]);
  const [tankerReports, setTankerReports] = useState<any[]>([]);
  const [searchDrivers, setSearchDrivers] = useState('');

  useEffect(() => {
    const t = localStorage.getItem('opdc_theme') || 'dark'; setTheme(t);
    const h = () => setTheme(localStorage.getItem('opdc_theme') || 'dark');
    window.addEventListener('themeChange', h); return () => window.removeEventListener('themeChange', h);
  }, []);
  useEffect(() => { if (!loading && !user) router.replace('/auth/login'); }, [user, loading, router]);
  useEffect(() => {
    if (!user) return;
    const u1 = onSnapshot(query(collection(db, 'private_transport_drivers'), orderBy('timestamp', 'desc')), s => setDrivers(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setDrivers([]));
    const u2 = onSnapshot(query(collection(db, 'private_transport_tankers_daily'), orderBy('timestamp', 'desc')), s => setTankers(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setTankers([]));
    const u3 = onSnapshot(query(collection(db, 'private_transport_ban_lifts'), orderBy('timestamp', 'desc')), s => setBanLifts(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setBanLifts([]));
    const u4 = onSnapshot(query(collection(db, 'private_transport_tanker_reports'), orderBy('timestamp', 'desc')), s => setTankerReports(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setTankerReports([]));
    return () => { u1(); u2(); u3(); u4(); };
  }, [user]);

  const dbUser = profile || user || {};
  const isAdmin = dbUser?.role === 'admin';
  const canEdit = isAdmin || dbUser?.permissions?.transport_contracts === 'edit';

  const canViewTab = (key: string) => {
    if (isAdmin) return true;
    const p = dbUser?.permissions?.[key];
    return p === 'view' || p === 'edit';
  };

  const addDriver = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget;
    await addDoc(collection(db, 'private_transport_drivers'), {
      driverName: (f.elements.namedItem('driverName') as any).value,
      nationalId: (f.elements.namedItem('nationalId') as any).value,
      phone: (f.elements.namedItem('phone') as any).value,
      licenseNo: (f.elements.namedItem('licenseNo') as any).value,
      vehiclePlate: (f.elements.namedItem('vehiclePlate') as any).value,
      companyName: (f.elements.namedItem('companyName') as any).value,
      governorate: (f.elements.namedItem('governorate') as any).value,
      notes: (f.elements.namedItem('driverNotes') as any).value,
      createdBy: user?.uid, timestamp: serverTimestamp()
    });
    f.reset();
  };

  const addTankerSummary = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget;
    await addDoc(collection(db, 'private_transport_tankers_daily'), {
      date: (f.elements.namedItem('date') as any).value,
      companyName: (f.elements.namedItem('companyName') as any).value,
      approvedCount: num((f.elements.namedItem('approvedCount') as any).value),
      cancelledCount: num((f.elements.namedItem('cancelledCount') as any).value),
      createdBy: user?.uid, timestamp: serverTimestamp()
    });
    f.reset();
  };

  const addBanLift = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget;
    await addDoc(collection(db, 'private_transport_ban_lifts'), {
      date: (f.elements.namedItem('date') as any).value,
      banCount: num((f.elements.namedItem('banCount') as any).value),
      liftCount: num((f.elements.namedItem('liftCount') as any).value),
      createdBy: user?.uid, timestamp: serverTimestamp()
    });
    f.reset();
  };

  const addTankerReport = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget;
    await addDoc(collection(db, 'private_transport_tanker_reports'), {
      date: (f.elements.namedItem('date') as any).value,
      accidentCount: num((f.elements.namedItem('accidentCount') as any).value),
      obstacleCount: num((f.elements.namedItem('obstacleCount') as any).value),
      notes: (f.elements.namedItem('notes') as any).value,
      createdBy: user?.uid, timestamp: serverTimestamp()
    });
    f.reset();
  };



  const card = "rounded-[2.5rem] border shadow-xl transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60";
  const input = "w-full rounded-xl px-3 py-2 text-sm font-bold border outline-none bg-slate-50 border-slate-200 text-slate-900 dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-white";

  const filteredDrivers = drivers.filter(d => !searchDrivers || d.driverName?.includes(searchDrivers) || d.vehiclePlate?.includes(searchDrivers));

  if (loading || !user) return null;

  return (
    <DashboardLayout>
      <div className="max-w-[1600px] mx-auto space-y-6 pb-20 animate-in fade-in duration-200">
        {!unauthorizedTab && activeTab === 'staff_mail' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <DivisionStaffForwardedMailTab departmentName="شعبة متابعة النقل الأهلي" />
            </div>
        )}
        {!unauthorizedTab && activeTab === 'staff_evaluations' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <DivisionStaffEvaluationTab departmentName="شعبة متابعة النقل الأهلي" />
            </div>
        )}

        {activeTab === 'home' && (
          <>
            <div className="flex items-center gap-4 mb-6 relative z-10 no-print">
              <div className="h-14 w-14 rounded-2xl flex items-center justify-center border shadow-sm bg-purple-500/20 border-purple-500/50">
                <Truck className="w-7 h-7 text-purple-400" />
              </div>
              <div>
                <h2 className={`text-2xl font-black tracking-tight text-slate-900 dark:text-white`}>شعبة متابعة النقل الأهلي</h2>
                <p className={`text-sm font-bold mt-1 text-purple-700 dark:text-purple-400`}>إدارة السواق واعتمادية الحوضيات</p>
              </div>
            </div>
            <div className={`${card} p-4 sm:p-8 min-h-[55vh] no-print`}>
              <div className="w-full space-y-8">
                <div className="w-full">
                  <h3 className="text-xl font-black text-slate-800 dark:text-white mb-4 border-b pb-2 dark:border-slate-700">وحدات الشعبة</h3>
                  <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-6 justify-center items-stretch max-w-6xl mx-auto">
                    <div className={`group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 text-center flex flex-col items-center h-full bg-slate-50/50 border-slate-200 dark:bg-slate-900/30 dark:border-slate-700`}>
                      <div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border bg-slate-50 border-slate-100 text-slate-400 dark:bg-[#0a0f1c]/50 dark:border-slate-800`}><MapPin className="w-8 h-8 sm:w-12 sm:h-12" /></div>
                      <h3 className={`text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white`}>وحدة متابعة مواقع التحميل والتفريغ</h3>
                    </div>
                    <div className={`group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 text-center flex flex-col items-center h-full bg-slate-50/50 border-slate-200 dark:bg-slate-900/30 dark:border-slate-700`}>
                      <div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border bg-slate-50 border-slate-100 text-slate-400 dark:bg-[#0a0f1c]/50 dark:border-slate-800`}><Users className="w-8 h-8 sm:w-12 sm:h-12" /></div>
                      <h3 className={`text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white`}>وحدة الإدارة</h3>
                    </div>
                    <div className={`group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 text-center flex flex-col items-center h-full bg-slate-50/50 border-slate-200 dark:bg-slate-900/30 dark:border-slate-700`}>
                      <div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border bg-slate-50 border-slate-100 text-slate-400 dark:bg-[#0a0f1c]/50 dark:border-slate-800`}><ShieldAlert className="w-8 h-8 sm:w-12 sm:h-12" /></div>
                      <h3 className={`text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white`}>وحدة منع ورفع المنع الخاصة بالسائقين والحوضيات</h3>
                    </div>
                    <div className={`group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 text-center flex flex-col items-center h-full bg-slate-50/50 border-slate-200 dark:bg-slate-900/30 dark:border-slate-700`}>
                      <div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border bg-slate-50 border-slate-100 text-slate-400 dark:bg-[#0a0f1c]/50 dark:border-slate-800`}><CheckCircle className="w-8 h-8 sm:w-12 sm:h-12" /></div>
                      <h3 className={`text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white`}>وحدة الاعتمادية</h3>
                    </div>
                  </div>
                </div>
                <div className="w-full">
                  <h3 className="text-xl font-black text-slate-800 dark:text-white mb-4 border-b pb-2 dark:border-slate-700 mt-8">إدارة وأعمال الشعبة</h3>
                  <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-3 sm:gap-6 justify-center items-stretch max-w-6xl mx-auto">
                <Link href="/departments/private-transport?tab=staff_mail" className="group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-purple-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-purple-500/50">
                  <div className="p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 bg-slate-50 border-slate-100 text-amber-500 dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-amber-400">
                    <Mail className="w-8 h-8 sm:w-12 sm:h-12" />
                  </div>
                  <h3 className="text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white">بريد موظفي الشعبة المحال</h3>
                  <p className="text-xs font-bold mt-2 text-slate-500 dark:text-slate-400">متابعة لحظية لقراءة وإنجاز كتب أفراد الشعبة</p>
                </Link>
                <Link href="/departments/private-transport?tab=staff_evaluations" className="group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-purple-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-purple-500/50">
                  <div className="p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 bg-slate-50 border-slate-100 text-yellow-500 dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-yellow-400">
                    <Award className="w-8 h-8 sm:w-12 sm:h-12" />
                  </div>
                  <h3 className="text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white">تقييم موظفي الشعبة</h3>
                  <p className="text-xs font-bold mt-2 text-slate-500 dark:text-slate-400">استمارة تقييم الحافز وتقييم الأداء والعمل الدوري</p>
                </Link>

                {canViewTab('private_transport_drivers') && <Link href="/departments/private-transport?tab=drivers" className={`group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-purple-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-purple-500/50`}>
                  <div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 bg-slate-50 border-slate-100 text-purple-600 dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-purple-400`}>
                    <Users className="w-8 h-8 sm:w-12 sm:h-12" />
                  </div>
                  <h3 className={`text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white`}>موقف السواق الأهليين</h3>
                  <p className={`text-xs font-bold mt-2 text-slate-500 dark:text-slate-400`}>إدارة بيانات السائقين والمركبات</p>
                  <span className="mt-3 px-3 py-1 rounded-full bg-purple-500/20 text-purple-400 text-xs font-black border border-purple-500/30">{drivers.length} سائق مسجل</span>
                </Link>}
                {canViewTab('private_transport_reliability') && <Link href="/departments/private-transport?tab=reliability" className={`group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-purple-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-purple-500/50`}>
                  <div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 bg-slate-50 border-slate-100 text-purple-600 dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-purple-400`}>
                    <ClipboardCheck className="w-8 h-8 sm:w-12 sm:h-12" />
                  </div>
                  <h3 className={`text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white`}>موقف اعتمادية الحوضيات</h3>
                  <p className={`text-xs font-bold mt-2 text-slate-500 dark:text-slate-400`}>فحص وتسجيل الحوضيات</p>
                  <span className="mt-3 px-3 py-1 rounded-full bg-purple-500/20 text-purple-400 text-xs font-black border border-purple-500/30">{tankers.length} حوضية مسجلة</span>
                </Link>}

                {canViewTab('private_transport_accreditation_stations') && <Link href="/departments/private-transport?tab=accreditation_stations" className={`group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-indigo-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-indigo-500/50`}>
                  <div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 bg-slate-50 border-slate-100 text-indigo-600 dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-indigo-400`}>
                    <Building2 className="w-8 h-8 sm:w-12 sm:h-12" />
                  </div>
                  <h3 className={`text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white`}>اعتمادية المحطات الأهلية</h3>
                  <p className={`text-xs font-bold mt-2 text-slate-500 dark:text-slate-400`}>إدارة المحطات الأهلية والاعتمادية</p>
                </Link>}

                {canViewTab('private_transport_ban_lift') && <Link href="/departments/private-transport?tab=ban_lift" className={`group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-rose-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-rose-500/50`}>
                  <div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 bg-slate-50 border-slate-100 text-rose-600 dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-rose-400`}>
                    <Ban className="w-8 h-8 sm:w-12 sm:h-12" />
                  </div>
                  <h3 className={`text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white`}>المنع ورفع المنع</h3>
                  <p className={`text-xs font-bold mt-2 text-slate-500 dark:text-slate-400`}>قرارات المنع للمحطات والحوضيات</p>
                </Link>}

                {canViewTab('private_transport_tanker_reports') && <Link href="/departments/private-transport?tab=tanker_reports" className={`group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-amber-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-amber-500/50`}>
                  <div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 bg-slate-50 border-slate-100 text-amber-600 dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-amber-400`}>
                    <AlertTriangle className="w-8 h-8 sm:w-12 sm:h-12" />
                  </div>
                  <h3 className={`text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white`}>الحوادث والمعوقات</h3>
                  <p className={`text-xs font-bold mt-2 text-slate-500 dark:text-slate-400`}>تقارير خاصة بالحوضيات الناقلة</p>
                </Link>}



                {canViewTab('private_transport_incoming_mail') && <Link href="/departments/private-transport?tab=incoming_mail" className={`group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-slate-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-slate-500/50`}>
                  <div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 bg-slate-50 border-slate-100 dark:bg-[#0a0f1c]/80 dark:border-slate-700`}>
                    <Mail className="w-8 h-8 sm:w-12 sm:h-12 text-rose-400" />
                  </div>
                  <h3 className={`text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white`}>البريد الوارد</h3>
                  <p className={`text-xs font-bold mt-2 text-slate-500 dark:text-slate-400`}>البريد المحول للشعبة</p>
                </Link>}
                {canViewTab('private_transport_outgoing_mail') && <Link href="/departments/private-transport?tab=outgoing_mail" className={`group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-slate-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-slate-500/50`}>
                  <div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 bg-slate-50 border-slate-100 dark:bg-[#0a0f1c]/80 dark:border-slate-700`}>
                    <Send className="w-8 h-8 sm:w-12 sm:h-12 text-sky-400" />
                  </div>
                  <h3 className={`text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white`}>البريد الصادر</h3>
                  <p className={`text-xs font-bold mt-2 text-slate-500 dark:text-slate-400`}>إنشاء بريد صادر جديد</p>
                </Link>}
                <Link href="/departments/private-transport?tab=stationery" className={`group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-slate-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-slate-500/50`}>
                  <div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 bg-slate-50 border-slate-100 dark:bg-[#0a0f1c]/80 dark:border-slate-700`}>
                    <PenTool className="w-8 h-8 sm:w-12 sm:h-12 text-purple-400" />
                  </div>
                  <h3 className={`text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white`}>احتياجات الشعبة</h3>
                  <p className={`text-xs font-bold mt-2 text-slate-500 dark:text-slate-400`}>قرطاسية وأثاث وحاسبات</p>
                </Link>


                
                

              </div>
              </div>
              </div>
            </div>
          </>
        )}

        {activeTab === 'services' && (
          <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60 mt-6">
             <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
                <div className="flex items-center gap-4">
                   <div className="w-10 h-10 rounded-xl bg-orange-500/20 flex items-center justify-center">
                       <Briefcase className="w-5 h-5 text-orange-400" />
                   </div>
                   <h3 className="text-xl font-black text-slate-800 dark:text-white">ملف الموظف</h3>
                </div>
             </div>
             <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6 justify-center items-stretch">
                {canViewTab('private_transport_forms') && <HomeCard href="/departments/private-transport?tab=forms" theme={theme} title="ملء المعلومات" desc="استمارات ونماذج الشعبة" icon={<ClipboardList className="w-8 h-8 sm:w-12 sm:h-12 text-emerald-400"/>} />}
                {canViewTab('private_transport_instructions_circulars') && <HomeCard href="/departments/private-transport?tab=instructions_circulars" theme={theme} title="التعليمات والتعاميم" desc="استعراض التعليمات الإدارية" icon={<BookOpen className="w-8 h-8 sm:w-12 sm:h-12 text-blue-400"/>} />}
                <HomeCard href="/departments/private-transport?tab=attendance" theme={theme} title="حضور الموظفين" desc="" icon={<CheckCircle className="w-8 h-8 sm:w-12 sm:h-12 text-emerald-400"/>} />
                <HomeCard href="/departments/private-transport?tab=missions" theme={theme} title="الايفادات" desc="" icon={<Plane className="w-8 h-8 sm:w-12 sm:h-12 text-cyan-400"/>} />
                <HomeCard href="/departments/private-transport?tab=leaves" theme={theme} title="الاجازات" desc="" icon={<Calendar className="w-8 h-8 sm:w-12 sm:h-12 text-rose-400"/>} />
                <HomeCard href="/departments/private-transport?tab=time_offs" theme={theme} title="الزمنيات" desc="" icon={<Clock className="w-8 h-8 sm:w-12 sm:h-12 text-lime-400"/>} />
                <HomeCard href="/departments/private-transport?tab=overtime" theme={theme} title="الساعات الاضافية" desc="" icon={<Clock className="w-8 h-8 sm:w-12 sm:h-12 text-orange-400"/>} />
                <HomeCard href="/departments/private-transport?tab=work_duties" theme={theme} title="واجبات العمل" desc="" icon={<Briefcase className="w-8 h-8 sm:w-12 sm:h-12 text-blue-400"/>} />
                <HomeCard href="/departments/private-transport?tab=absences" theme={theme} title="الغيابات" desc="" icon={<X className="w-8 h-8 sm:w-12 sm:h-12 text-red-400"/>} />
                <HomeCard href="/departments/private-transport?tab=sick_leaves" theme={theme} title="المرضيات" desc="" icon={<Plus className="w-8 h-8 sm:w-12 sm:h-12 text-pink-400"/>} />
                <HomeCard href="/departments/private-transport?tab=suggestions" theme={theme} title="اقتراحات الموظف" desc="" icon={<Lightbulb className="w-8 h-8 sm:w-12 sm:h-12 text-yellow-400"/>} />
             </div>
          </div>
        )}


        

        {activeTab === 'drivers' && canViewTab('private_transport_drivers') && (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-2xl bg-purple-500/20 border border-purple-500/50 flex items-center justify-center">
                <Users className="w-7 h-7 text-purple-400" />
              </div>
              <div>
                <h2 className={`text-2xl font-black text-slate-900 dark:text-white`}>موقف السواق الأهليين</h2>
                <p className="text-sm text-slate-400 font-bold mt-1">قاعدة بيانات سواق شركات النقل الأهلي</p>
              </div>
            </div>

            {canEdit && (
              <div className={`${card} p-5`}>
                <h3 className={`text-base font-black mb-4 flex items-center gap-2 text-slate-900 dark:text-white`}><Plus className="w-4 h-4 text-purple-400" /> إضافة سائق</h3>
                <form onSubmit={addDriver} className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  <input name="driverName" required placeholder="اسم السائق الكامل" className={input} />
                  <input name="nationalId" placeholder="الرقم الوطني" className={input} />
                  <input name="phone" placeholder="رقم الهاتف" className={input} />
                  <input name="licenseNo" placeholder="رقم رخصة القيادة" className={input} />
                  <input name="vehiclePlate" required placeholder="رقم اللوحة" className={input} />
                  <input name="companyName" placeholder="اسم الشركة الناقلة" className={input} />
                  <input name="governorate" placeholder="المحافظة" className={input} />
                  <input name="driverNotes" placeholder="ملاحظات" className={input} />
                  <button type="submit" className="sm:col-span-2 md:col-span-4 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black py-2.5 flex items-center justify-center gap-2">
                    <Plus className="w-4 h-4" /> حفظ بيانات السائق
                  </button>
                </form>
              </div>
            )}

            <div className={`${card} overflow-hidden`}>
              <div className={`p-4 border-b flex justify-between items-center border-slate-200 dark:border-slate-700/50`}>
                <h3 className={`font-black text-slate-900 dark:text-white`}>قائمة السواق ({filteredDrivers.length})</h3>
                <div className="relative">
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input type="text" value={searchDrivers} onChange={e => setSearchDrivers(e.target.value)} placeholder="بحث..." className={`${input} w-48 pr-9`} />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-100 text-purple-700 dark:bg-slate-800/80 dark:text-purple-300">
                    <tr>
                      <th className="p-3 font-black">اسم السائق</th>
                      <th className="p-3 font-black">الرقم الوطني</th>
                      <th className="p-3 font-black">الهاتف</th>
                      <th className="p-3 font-black">رقم الرخصة</th>
                      <th className="p-3 font-black">رقم اللوحة</th>
                      <th className="p-3 font-black">الشركة</th>
                      <th className="p-3 font-black">المحافظة</th>
                      <th className="p-3 font-black">التاريخ</th>
                      {canEdit && <th className="p-3 font-black text-center">حذف</th>}
                    </tr>
                  </thead>
                  <tbody className={`divide-y font-bold text-slate-700 divide-slate-100 dark:text-slate-200 dark:divide-slate-700/50`}>
                    {filteredDrivers.length === 0 ? (
                      <tr><td colSpan={canEdit ? 9 : 8} className="p-10 text-center text-slate-500">لا توجد بيانات سواق.</td></tr>
                    ) : filteredDrivers.map(d => (
                      <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                        <td className="p-3 text-slate-800 dark:text-white font-black">{d.driverName || '-'}</td>
                        <td className="p-3 text-slate-400 font-mono text-xs">{d.nationalId || '-'}</td>
                        <td className="p-3">{d.phone || '-'}</td>
                        <td className="p-3 text-slate-400">{d.licenseNo || '-'}</td>
                        <td className="p-3 text-purple-400 font-black">{d.vehiclePlate || '-'}</td>
                        <td className="p-3 text-slate-300">{d.companyName || '-'}</td>
                        <td className="p-3 text-slate-400">{d.governorate || '-'}</td>
                        <td className="p-3 text-slate-400 text-xs">{fmt(d.timestamp)}</td>
                        {canEdit && (
                          <td className="p-3 text-center">
                            <button onClick={() => { globalShowConfirm('تأكيد الحذف؟', async () => { deleteDoc(doc(db, 'private_transport_drivers', d.id)); }) }} className="p-2 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-600 hover:text-white"><Trash2 className="w-4 h-4" /></button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'reliability' && canViewTab('private_transport_reliability') && (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-2xl bg-purple-500/20 border border-purple-500/50 flex items-center justify-center">
                <ClipboardCheck className="w-7 h-7 text-purple-400" />
              </div>
              <div>
                <h2 className={`text-2xl font-black text-slate-900 dark:text-white`}>موقف اعتمادية الحوضيات</h2>
                <p className="text-sm text-slate-400 font-bold mt-1">الموقف اليومي المختصر لاعتمادية الحوضيات</p>
              </div>
            </div>

            {canEdit && (
              <div className={`${card} p-5`}>
                <h3 className={`text-base font-black mb-4 flex items-center gap-2 text-slate-900 dark:text-white`}><Plus className="w-4 h-4 text-purple-400" /> إضافة موقف يومي</h3>
                <form onSubmit={addTankerSummary} className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  <input name="date" type="date" required className={input} />
                  <input name="companyName" required placeholder="اسم الشركة الناقلة" className={input} />
                  <input name="approvedCount" type="number" required placeholder="عدد الحوضيات المعتمدة" className={input} />
                  <input name="cancelledCount" type="number" required placeholder="عدد الحوضيات الملغاة" className={input} />
                  <button type="submit" className="sm:col-span-2 md:col-span-4 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black py-2.5 flex items-center justify-center gap-2">
                    <Plus className="w-4 h-4" /> حفظ الموقف
                  </button>
                </form>
              </div>
            )}

            <div className={`${card} overflow-hidden`}>
              <div className={`p-4 border-b flex justify-between items-center border-slate-200 dark:border-slate-700/50`}>
                <h3 className={`font-black text-slate-900 dark:text-white`}>سجل المواقف اليومية ({tankers.length})</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-100 text-purple-700 dark:bg-slate-800/80 dark:text-purple-300">
                    <tr>
                      <th className="p-3 font-black">التاريخ</th>
                      <th className="p-3 font-black">الشركة الناقلة</th>
                      <th className="p-3 font-black">المعتمدة</th>
                      <th className="p-3 font-black">الملغاة</th>
                      {canEdit && <th className="p-3 font-black text-center">حذف</th>}
                    </tr>
                  </thead>
                  <tbody className={`divide-y font-bold text-slate-700 divide-slate-100 dark:text-slate-200 dark:divide-slate-700/50`}>
                    {tankers.length === 0 ? (
                      <tr><td colSpan={canEdit ? 5 : 4} className="p-10 text-center text-slate-500">لا توجد بيانات.</td></tr>
                    ) : tankers.map(t => (
                      <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                        <td className="p-3 text-purple-400 font-black">{t.date || '-'}</td>
                        <td className="p-3 text-slate-300">{t.companyName || '-'}</td>
                        <td className="p-3 text-emerald-400">{t.approvedCount || 0}</td>
                        <td className="p-3 text-rose-400">{t.cancelledCount || 0}</td>
                        {canEdit && (
                          <td className="p-3 text-center">
                            <button onClick={() => { globalShowConfirm('تأكيد الحذف؟', async () => { deleteDoc(doc(db, 'private_transport_tankers_daily', t.id)); }) }} className="p-2 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-600 hover:text-white"><Trash2 className="w-4 h-4" /></button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'accreditation_stations' && canViewTab('private_transport_accreditation_stations') && (
          <div className="flex flex-col items-center justify-center flex-1 space-y-6 animate-in fade-in duration-300 py-10 min-h-[50vh]">
            <div className="w-24 h-24 bg-indigo-500/10 rounded-full flex items-center justify-center border border-indigo-500/30 animate-pulse shadow-[0_0_30px_rgba(99,102,241,0.2)]">
              <Building2 className="w-8 h-8 sm:w-12 sm:h-12 text-indigo-400" />
            </div>
            <h3 className={`text-2xl font-black text-slate-900 dark:text-white`}>اعتمادية المحطات الأهلية</h3>
            <p className="text-slate-500 font-bold max-w-md mx-auto text-center">جاري تطوير هذا القسم لإدارة بيانات المحطات الأهلية ومتابعة الاعتمادية.</p>
          </div>
        )}

        {activeTab === 'ban_lift' && canViewTab('private_transport_ban_lift') && (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-2xl bg-rose-500/20 border border-rose-500/50 flex items-center justify-center">
                <Ban className="w-7 h-7 text-rose-400" />
              </div>
              <div>
                <h2 className={`text-2xl font-black text-slate-900 dark:text-white`}>المنع ورفع المنع</h2>
                <p className="text-sm text-slate-400 font-bold mt-1">الموقف اليومي لحالات المنع ورفع المنع</p>
              </div>
            </div>

            {canEdit && (
              <div className={`${card} p-5`}>
                <h3 className={`text-base font-black mb-4 flex items-center gap-2 text-slate-900 dark:text-white`}><Plus className="w-4 h-4 text-rose-400" /> إضافة موقف يومي</h3>
                <form onSubmit={addBanLift} className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <input name="date" type="date" required className={input} />
                  <input name="banCount" type="number" required placeholder="إجمالي حالات المنع" className={input} />
                  <input name="liftCount" type="number" required placeholder="إجمالي حالات رفع المنع" className={input} />
                  <button type="submit" className="sm:col-span-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black py-2.5 flex items-center justify-center gap-2">
                    <Plus className="w-4 h-4" /> حفظ الموقف
                  </button>
                </form>
              </div>
            )}

            <div className={`${card} overflow-hidden`}>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-100 text-rose-700 dark:bg-slate-800/80 dark:text-rose-300">
                    <tr>
                      <th className="p-3 font-black">التاريخ</th>
                      <th className="p-3 font-black">حالات المنع</th>
                      <th className="p-3 font-black">حالات رفع المنع</th>
                      {canEdit && <th className="p-3 font-black text-center">حذف</th>}
                    </tr>
                  </thead>
                  <tbody className={`divide-y font-bold text-slate-700 divide-slate-100 dark:text-slate-200 dark:divide-slate-700/50`}>
                    {banLifts.length === 0 ? (
                      <tr><td colSpan={canEdit ? 4 : 3} className="p-10 text-center text-slate-500">لا توجد بيانات.</td></tr>
                    ) : banLifts.map(b => (
                      <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                        <td className="p-3 text-rose-400 font-black">{b.date || '-'}</td>
                        <td className="p-3 text-slate-300">{b.banCount || 0}</td>
                        <td className="p-3 text-emerald-400">{b.liftCount || 0}</td>
                        {canEdit && (
                          <td className="p-3 text-center">
                            <button onClick={() => { globalShowConfirm('تأكيد الحذف؟', async () => { deleteDoc(doc(db, 'private_transport_ban_lifts', b.id)); }) }} className="p-2 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-600 hover:text-white"><Trash2 className="w-4 h-4" /></button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'tanker_reports' && canViewTab('private_transport_tanker_reports') && (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-2xl bg-amber-500/20 border border-amber-500/50 flex items-center justify-center">
                <AlertTriangle className="w-7 h-7 text-amber-400" />
              </div>
              <div>
                <h2 className={`text-2xl font-black text-slate-900 dark:text-white`}>تقارير الحوادث والمعوقات</h2>
                <p className="text-sm text-slate-400 font-bold mt-1">الموقف اليومي للحوادث والمعوقات</p>
              </div>
            </div>

            {canEdit && (
              <div className={`${card} p-5`}>
                <h3 className={`text-base font-black mb-4 flex items-center gap-2 text-slate-900 dark:text-white`}><Plus className="w-4 h-4 text-amber-400" /> إضافة موقف يومي</h3>
                <form onSubmit={addTankerReport} className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <input name="date" type="date" required className={input} />
                  <input name="accidentCount" type="number" required placeholder="عدد الحوادث" className={input} />
                  <input name="obstacleCount" type="number" required placeholder="عدد المعوقات" className={input} />
                  <input name="notes" placeholder="ملاحظات مختصرة" className={`${input} sm:col-span-3`} />
                  <button type="submit" className="sm:col-span-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-black py-2.5 flex items-center justify-center gap-2">
                    <Plus className="w-4 h-4" /> حفظ الموقف
                  </button>
                </form>
              </div>
            )}

            <div className={`${card} overflow-hidden`}>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-100 text-amber-700 dark:bg-slate-800/80 dark:text-amber-300">
                    <tr>
                      <th className="p-3 font-black">التاريخ</th>
                      <th className="p-3 font-black">عدد الحوادث</th>
                      <th className="p-3 font-black">عدد المعوقات</th>
                      <th className="p-3 font-black w-1/3">الملاحظات</th>
                      {canEdit && <th className="p-3 font-black text-center">حذف</th>}
                    </tr>
                  </thead>
                  <tbody className={`divide-y font-bold text-slate-700 divide-slate-100 dark:text-slate-200 dark:divide-slate-700/50`}>
                    {tankerReports.length === 0 ? (
                      <tr><td colSpan={canEdit ? 5 : 4} className="p-10 text-center text-slate-500">لا توجد بيانات.</td></tr>
                    ) : tankerReports.map(r => (
                      <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                        <td className="p-3 text-amber-400 font-black">{r.date || '-'}</td>
                        <td className="p-3 text-rose-400">{r.accidentCount || 0}</td>
                        <td className="p-3 text-orange-400">{r.obstacleCount || 0}</td>
                        <td className="p-3 text-slate-400 truncate max-w-xs">{r.notes || '-'}</td>
                        {canEdit && (
                          <td className="p-3 text-center">
                            <button onClick={() => { globalShowConfirm('تأكيد الحذف؟', async () => { deleteDoc(doc(db, 'private_transport_tanker_reports', r.id)); }) }} className="p-2 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-600 hover:text-white"><Trash2 className="w-4 h-4" /></button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}



        {!unauthorizedTab && ['stationery', 'forms', 'instructions_circulars'].includes(activeTab) && canViewTab(`private_transport_${activeTab}`) && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <BroadcastsComponent departmentName="شعبة متابعة النقل الأهلي" activeTab={activeTab} isAdmin={false} />
            </div>
        )}

        {!unauthorizedTab && activeTab === 'incoming_mail' && canViewTab('private_transport_incoming_mail') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <BranchMailSystem departmentName="شعبة متابعة النقل الأهلي" mode="incoming" theme={theme} />
            </div>
        )}
        {!unauthorizedTab && activeTab === 'outgoing_mail' && canViewTab('private_transport_outgoing_mail') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <BranchMailSystem departmentName="شعبة متابعة النقل الأهلي" mode="outgoing" theme={theme} />
            </div>
        )}
        {!unauthorizedTab && ['suggestions'].includes(activeTab) && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <CentralEmployeeRecordManager activeTab={activeTab.replace('_emp', '')} onBack={() => router.push('/departments/private-transport?tab=services')} />
            </div>
        )}

        {!unauthorizedTab && ['missions', 'leaves', 'time_offs', 'attendance', 'overtime', 'work_duties', 'absences', 'sick_leaves'].includes(activeTab) && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50">
                <CentralEmployeeRecordManager activeTab={activeTab} onBack={() => router.push('/departments/private-transport?tab=services')} />
            </div>
        )}

        
      </div>
    </DashboardLayout>
  );
}

function HomeCard({ href, title, desc, icon, theme }: any) {
  return <Link href={href} prefetch={true} className={`group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-cyan-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-cyan-500/50`}><div className={`p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 bg-slate-50 border-slate-100 text-cyan-600 dark:bg-[#0a0f1c]/80 dark:border-slate-700 dark:text-cyan-400`}>{icon}</div><h3 className={`text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white`}>{title}</h3><p className={`text-xs font-bold mt-2 text-slate-500 dark:text-slate-400`}>{desc}</p></Link>;
}

export default function PrivateTransportPage() {
  return <Suspense fallback={null}><PrivateTransportContent /></Suspense>;
}
