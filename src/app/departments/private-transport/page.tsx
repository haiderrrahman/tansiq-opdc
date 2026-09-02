"use client";

import React, { Suspense, useEffect, useState } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import { db } from '@/lib/firebase';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp } from 'firebase/firestore';
import { Users, Truck, ClipboardCheck, Plus, Trash2, Search } from 'lucide-react';
import Link from 'next/link';

const fmt = (d: any) => { if (!d) return '-'; const x = d.toDate ? d.toDate() : new Date(d); return isNaN(x.getTime()) ? '-' : x.toLocaleDateString('ar-IQ'); };
const num = (v: any) => { const n = Number(String(v || '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };

function PrivateTransportContent() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';
  const [theme, setTheme] = useState('dark');
  const [drivers, setDrivers] = useState<any[]>([]);
  const [tankers, setTankers] = useState<any[]>([]);
  const [searchDrivers, setSearchDrivers] = useState('');
  const [searchTankers, setSearchTankers] = useState('');

  useEffect(() => {
    const t = localStorage.getItem('opdc_theme') || 'dark'; setTheme(t);
    const h = () => setTheme(localStorage.getItem('opdc_theme') || 'dark');
    window.addEventListener('themeChange', h); return () => window.removeEventListener('themeChange', h);
  }, []);
  useEffect(() => { if (!loading && !user) router.replace('/auth/login'); }, [user, loading, router]);
  useEffect(() => {
    if (!user) return;
    const u1 = onSnapshot(query(collection(db, 'private_transport_drivers'), orderBy('timestamp', 'desc')), s => setDrivers(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setDrivers([]));
    const u2 = onSnapshot(query(collection(db, 'private_transport_tankers'), orderBy('timestamp', 'desc')), s => setTankers(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setTankers([]));
    return () => { u1(); u2(); };
  }, [user]);

  const isAdmin = profile?.role === 'admin' || profile?.uid === 'master';
  const canEdit = isAdmin || profile?.permissions?.transport_contracts === 'edit';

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

  const addTanker = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget;
    await addDoc(collection(db, 'private_transport_tankers'), {
      plateNo: (f.elements.namedItem('plateNo') as any).value,
      vehicleType: (f.elements.namedItem('vehicleType') as any).value,
      capacity: num((f.elements.namedItem('capacity') as any).value),
      companyName: (f.elements.namedItem('tankerCompany') as any).value,
      owner: (f.elements.namedItem('owner') as any).value,
      governorate: (f.elements.namedItem('tankerGov') as any).value,
      reliabilityStatus: (f.elements.namedItem('reliabilityStatus') as any).value,
      reliabilityDate: (f.elements.namedItem('reliabilityDate') as any).value,
      notes: (f.elements.namedItem('tankerNotes') as any).value,
      createdBy: user?.uid, timestamp: serverTimestamp()
    });
    f.reset();
  };

  const card = `rounded-[2.5rem] border shadow-xl transition-colors ${theme === 'dark' ? 'bg-slate-800/60 backdrop-blur-2xl border-slate-600/60' : 'bg-white/80 border-slate-200'}`;
  const input = `w-full rounded-xl px-3 py-2 text-sm font-bold border outline-none ${theme === 'dark' ? 'bg-white/80 dark:bg-[#0a0f1c]/80 border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`;

  const filteredDrivers = drivers.filter(d => !searchDrivers || d.driverName?.includes(searchDrivers) || d.vehiclePlate?.includes(searchDrivers));
  const filteredTankers = tankers.filter(t => !searchTankers || t.plateNo?.includes(searchTankers) || t.companyName?.includes(searchTankers));

  if (loading || !user) return null;

  return (
    <DashboardLayout>
      <div className="max-w-[1600px] mx-auto space-y-6 pb-20 animate-in fade-in duration-200">
        {activeTab === 'home' && (
          <>
            <div className="flex items-center gap-4 mb-6 relative z-10 no-print">
              <div className="h-14 w-14 rounded-2xl flex items-center justify-center border shadow-sm bg-purple-500/20 border-purple-500/50">
                <Truck className="w-7 h-7 text-purple-400" />
              </div>
              <div>
                <h2 className={`text-2xl font-black tracking-tight ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>شعبة متابعة النقل الأهلي</h2>
                <p className={`text-sm font-bold mt-1 ${theme === 'dark' ? 'text-purple-400' : 'text-purple-700'}`}>إدارة السواق واعتمادية الحوضيات</p>
              </div>
            </div>
            <div className={`${card} p-4 sm:p-8 min-h-[55vh] no-print`}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 justify-center items-stretch max-w-4xl mx-auto">
                <Link href="/departments/private-transport?tab=drivers" className={`group relative p-6 rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full ${theme === 'dark' ? 'bg-slate-900/60 border-slate-700 hover:border-purple-500/50' : 'bg-white border-slate-200 hover:border-purple-300'}`}>
                  <div className={`p-4 rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 ${theme === 'dark' ? 'bg-white/80 dark:bg-[#0a0f1c]/80 border-slate-700 text-purple-400' : 'bg-slate-50 border-slate-100 text-purple-600'}`}>
                    <Users className="w-12 h-12" />
                  </div>
                  <h3 className={`text-lg font-black leading-snug mt-4 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>موقف السواق الأهليين</h3>
                  <p className={`text-xs font-bold mt-2 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>إدارة بيانات السائقين والمركبات</p>
                  <span className="mt-3 px-3 py-1 rounded-full bg-purple-500/20 text-purple-400 text-xs font-black border border-purple-500/30">{drivers.length} سائق مسجل</span>
                </Link>
                <Link href="/departments/private-transport?tab=reliability" className={`group relative p-6 rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full ${theme === 'dark' ? 'bg-slate-900/60 border-slate-700 hover:border-purple-500/50' : 'bg-white border-slate-200 hover:border-purple-300'}`}>
                  <div className={`p-4 rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 ${theme === 'dark' ? 'bg-white/80 dark:bg-[#0a0f1c]/80 border-slate-700 text-purple-400' : 'bg-slate-50 border-slate-100 text-purple-600'}`}>
                    <ClipboardCheck className="w-12 h-12" />
                  </div>
                  <h3 className={`text-lg font-black leading-snug mt-4 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>موقف اعتمادية الحوضيات</h3>
                  <p className={`text-xs font-bold mt-2 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>فحص وتسجيل الحوضيات</p>
                  <span className="mt-3 px-3 py-1 rounded-full bg-purple-500/20 text-purple-400 text-xs font-black border border-purple-500/30">{tankers.length} حوضية مسجلة</span>
                </Link>
              </div>
            </div>
          </>
        )}

        {activeTab === 'drivers' && (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-2xl bg-purple-500/20 border border-purple-500/50 flex items-center justify-center">
                <Users className="w-7 h-7 text-purple-400" />
              </div>
              <div>
                <h2 className={`text-2xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>موقف السواق الأهليين</h2>
                <p className="text-sm text-slate-400 font-bold mt-1">قاعدة بيانات سواق شركات النقل الأهلي</p>
              </div>
            </div>

            {canEdit && (
              <div className={`${card} p-5`}>
                <h3 className={`text-base font-black mb-4 flex items-center gap-2 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}><Plus className="w-4 h-4 text-purple-400" /> إضافة سائق</h3>
                <form onSubmit={addDriver} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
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
              <div className={`p-4 border-b flex justify-between items-center ${theme === 'dark' ? 'border-slate-700/50' : 'border-slate-200'}`}>
                <h3 className={`font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>قائمة السواق ({filteredDrivers.length})</h3>
                <div className="relative">
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input type="text" value={searchDrivers} onChange={e => setSearchDrivers(e.target.value)} placeholder="بحث..." className={`${input} w-48 pr-9`} />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className={theme === 'dark' ? 'bg-slate-800/80 text-purple-300' : 'bg-slate-100 text-purple-700'}>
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
                  <tbody className={`divide-y font-bold ${theme === 'dark' ? 'text-slate-200 divide-slate-700/50' : 'text-slate-700 divide-slate-100'}`}>
                    {filteredDrivers.length === 0 ? (
                      <tr><td colSpan={canEdit ? 9 : 8} className="p-10 text-center text-slate-500">لا توجد بيانات سواق.</td></tr>
                    ) : filteredDrivers.map(d => (
                      <tr key={d.id} className={theme === 'dark' ? 'hover:bg-slate-700/30' : 'hover:bg-slate-50'}>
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
                            <button onClick={() => { if (confirm('تأكيد الحذف؟')) deleteDoc(doc(db, 'private_transport_drivers', d.id)); }} className="p-2 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-600 hover:text-white"><Trash2 className="w-4 h-4" /></button>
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

        {activeTab === 'reliability' && (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-2xl bg-purple-500/20 border border-purple-500/50 flex items-center justify-center">
                <ClipboardCheck className="w-7 h-7 text-purple-400" />
              </div>
              <div>
                <h2 className={`text-2xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>موقف اعتمادية الحوضيات</h2>
                <p className="text-sm text-slate-400 font-bold mt-1">تسجيل ومتابعة اعتمادية حوضيات النقل الأهلي</p>
              </div>
            </div>

            {canEdit && (
              <div className={`${card} p-5`}>
                <h3 className={`text-base font-black mb-4 flex items-center gap-2 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}><Plus className="w-4 h-4 text-purple-400" /> إضافة حوضية</h3>
                <form onSubmit={addTanker} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  <input name="plateNo" required placeholder="رقم اللوحة" className={input} />
                  <input name="vehicleType" placeholder="نوع المركبة" className={input} />
                  <input name="capacity" type="number" placeholder="السعة (لتر)" className={input} />
                  <input name="tankerCompany" placeholder="اسم الشركة الناقلة" className={input} />
                  <input name="owner" placeholder="اسم المالك" className={input} />
                  <input name="tankerGov" placeholder="المحافظة" className={input} />
                  <div>
                    <select name="reliabilityStatus" className={input}>
                      <option value="معتمدة">معتمدة</option>
                      <option value="قيد الفحص">قيد الفحص</option>
                      <option value="مرفوضة">مرفوضة</option>
                      <option value="منتهية الاعتمادية">منتهية الاعتمادية</option>
                    </select>
                  </div>
                  <input name="reliabilityDate" type="date" placeholder="تاريخ الاعتمادية" className={input} />
                  <input name="tankerNotes" placeholder="ملاحظات" className={input} />
                  <button type="submit" className="col-span-full rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black py-2.5 flex items-center justify-center gap-2">
                    <Plus className="w-4 h-4" /> حفظ بيانات الحوضية
                  </button>
                </form>
              </div>
            )}

            <div className={`${card} overflow-hidden`}>
              <div className={`p-4 border-b flex justify-between items-center ${theme === 'dark' ? 'border-slate-700/50' : 'border-slate-200'}`}>
                <h3 className={`font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>قائمة الحوضيات ({filteredTankers.length})</h3>
                <div className="relative">
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input type="text" value={searchTankers} onChange={e => setSearchTankers(e.target.value)} placeholder="بحث..." className={`${input} w-48 pr-9`} />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className={theme === 'dark' ? 'bg-slate-800/80 text-purple-300' : 'bg-slate-100 text-purple-700'}>
                    <tr>
                      <th className="p-3 font-black">رقم اللوحة</th>
                      <th className="p-3 font-black">نوع المركبة</th>
                      <th className="p-3 font-black">السعة (لتر)</th>
                      <th className="p-3 font-black">الشركة</th>
                      <th className="p-3 font-black">المالك</th>
                      <th className="p-3 font-black">المحافظة</th>
                      <th className="p-3 font-black text-center">الاعتمادية</th>
                      <th className="p-3 font-black">تاريخ الاعتمادية</th>
                      {canEdit && <th className="p-3 font-black text-center">حذف</th>}
                    </tr>
                  </thead>
                  <tbody className={`divide-y font-bold ${theme === 'dark' ? 'text-slate-200 divide-slate-700/50' : 'text-slate-700 divide-slate-100'}`}>
                    {filteredTankers.length === 0 ? (
                      <tr><td colSpan={canEdit ? 9 : 8} className="p-10 text-center text-slate-500">لا توجد بيانات حوضيات.</td></tr>
                    ) : filteredTankers.map(t => (
                      <tr key={t.id} className={theme === 'dark' ? 'hover:bg-slate-700/30' : 'hover:bg-slate-50'}>
                        <td className="p-3 text-purple-400 font-black">{t.plateNo || '-'}</td>
                        <td className="p-3">{t.vehicleType || '-'}</td>
                        <td className="p-3 text-slate-300">{t.capacity?.toLocaleString() || '-'}</td>
                        <td className="p-3 text-slate-300">{t.companyName || '-'}</td>
                        <td className="p-3 text-slate-400">{t.owner || '-'}</td>
                        <td className="p-3 text-slate-400">{t.governorate || '-'}</td>
                        <td className="p-3 text-center">
                          <span className={`px-2.5 py-1 rounded-lg text-xs font-black border ${t.reliabilityStatus === 'معتمدة' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' : t.reliabilityStatus === 'قيد الفحص' ? 'bg-amber-500/20 text-amber-400 border-amber-500/40' : 'bg-rose-500/20 text-rose-400 border-rose-500/40'}`}>
                            {t.reliabilityStatus || '-'}
                          </span>
                        </td>
                        <td className="p-3 text-slate-400">{t.reliabilityDate || '-'}</td>
                        {canEdit && (
                          <td className="p-3 text-center">
                            <button onClick={() => { if (confirm('تأكيد الحذف؟')) deleteDoc(doc(db, 'private_transport_tankers', t.id)); }} className="p-2 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-600 hover:text-white"><Trash2 className="w-4 h-4" /></button>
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
      </div>
    </DashboardLayout>
  );
}

export default function PrivateTransportPage() {
  return <Suspense fallback={null}><PrivateTransportContent /></Suspense>;
}
