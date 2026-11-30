"use client";
import { isWriteLevel, hasStaffToolPerm, expandInternalDivisionPermissions } from '@/lib/permissionActions';
import { Briefcase, Award, Send, Mail, PenTool, ClipboardList, BookOpen, Users, Truck, ClipboardCheck, Plus, Trash2, Search, Building2, Ban, AlertTriangle, FileText, MapPin, ShieldAlert, CheckCircle, GraduationCap, TrendingUp, Plane, Calendar, Clock, X, Lightbulb, Archive, Download, Upload, FileDown, Activity } from 'lucide-react';

import React, { Suspense, useEffect, useState, useRef } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter, useSearchParams } from 'next/navigation';
import DashboardLayout from '@/components/DashboardLayout';
import UnifiedHomeCard from '@/components/HomeCard';

import { db } from '@/lib/firebase';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, where, getDocs, writeBatch, updateDoc } from 'firebase/firestore';

import Link from 'next/link';
import BranchMailSystem from '@/components/BranchMailSystem';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import EmployeeProfileTabs from '@/components/EmployeeProfileTabs';
import { exportReportXlsx, exportBlankExcelTemplate, parseExcelFileForFields, type XlsxField } from '@/lib/xlsxReports';
import { isSupervisoryRole, isSameDepartment } from '@/lib/departments';
import { logActivity, listenUnifiedActivityLogs } from '@/lib/activityLog';
import { emitDivisionReportBroadcast } from '@/lib/divisionBroadcasts';
import dynamic from 'next/dynamic';
import TabLoading from '@/components/TabLoading';
import { subscribeCount } from '@/lib/liveCount';

// التبويبات تُحمَّل عند الحاجة (كانت الصفحة تنزّل كل التبويبات قبل أن تفتح فتتأخر أول مرة)،
// ثم تُجلب بهدوء بعد فتح الصفحة لتكون جاهزة عند الضغط عليها
const loadBroadcastsComponent = () => import('@/components/BroadcastsComponent');
const BroadcastsComponent = dynamic(loadBroadcastsComponent, { ssr: false, loading: () => <TabLoading /> });
const loadDivisionStaffForwardedMailTab = () => import('@/components/DivisionStaffForwardedMailTab');
const DivisionStaffForwardedMailTab = dynamic(loadDivisionStaffForwardedMailTab, { ssr: false, loading: () => <TabLoading /> });
const loadDivisionStaffEvaluationTab = () => import('@/components/DivisionStaffEvaluationTab');
const DivisionStaffEvaluationTab = dynamic(loadDivisionStaffEvaluationTab, { ssr: false, loading: () => <TabLoading /> });
const loadDepartmentActivityLogsTab = () => import('@/components/DepartmentActivityLogsTab');
const DepartmentActivityLogsTab = dynamic(loadDepartmentActivityLogsTab, { ssr: false, loading: () => <TabLoading /> });
const loadBranchAdminArchiveHub = () => import('@/components/BranchAdminArchiveHub');
const BranchAdminArchiveHub = dynamic(loadBranchAdminArchiveHub, { ssr: false, loading: () => <TabLoading /> });
const loadCentralEmployeeRecordManager = () => import('@/components/CentralEmployeeRecordManager');
const CentralEmployeeRecordManager = dynamic(loadCentralEmployeeRecordManager, { ssr: false, loading: () => <TabLoading /> });
const loadDivisionMorningStatusSection = () => import('@/components/DivisionMorningStatusSection');
const DivisionMorningStatusSection = dynamic(loadDivisionMorningStatusSection, { ssr: false, loading: () => <TabLoading /> });
if (typeof window !== 'undefined') {
  const warm = () => { loadBroadcastsComponent().catch(() => {}); loadDivisionStaffForwardedMailTab().catch(() => {}); loadDivisionStaffEvaluationTab().catch(() => {}); loadDepartmentActivityLogsTab().catch(() => {}); loadBranchAdminArchiveHub().catch(() => {}); loadCentralEmployeeRecordManager().catch(() => {}); loadDivisionMorningStatusSection().catch(() => {}); };
  const ric = (window as any).requestIdleCallback;
  window.setTimeout(() => (ric ? ric(warm, { timeout: 4000 }) : warm()), 1200);
}

const fmt = (d: any) => { if (!d) return '-'; const x = d.toDate ? d.toDate() : new Date(d); return isNaN(x.getTime()) ? '-' : x.toLocaleDateString('ar-IQ'); };
const num = (v: any) => { const n = Number(String(v || '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };

const DRIVERS_FIELDS: XlsxField[] = [
  { name: 'driverName', label: 'اسم السائق الكامل', aliases: ['اسم السائق', 'السائق', 'الاسم'] },
  { name: 'nationalId', label: 'الرقم الوطني', aliases: ['الرقم الموحد', 'الهوية', 'رقم الهوية'] },
  { name: 'phone', label: 'رقم الهاتف', aliases: ['الهاتف', 'الموبايل', 'رقم الموبايل'] },
  { name: 'licenseNo', label: 'رقم رخصة القيادة', aliases: ['رقم الإجازة', 'الإجازة', 'رخصة القيادة'] },
  { name: 'vehiclePlate', label: 'رقم اللوحة', aliases: ['رقم المركبة', 'اللوحة', 'رقم الحوضية'] },
  { name: 'companyName', label: 'اسم الشركة الناقلة', aliases: ['الشركة الناقلة', 'الشركة'] },
  { name: 'governorate', label: 'المحافظة', aliases: ['الفرع', 'الموقع'] },
  { name: 'notes', label: 'ملاحظات', aliases: ['الملاحظات', 'driverNotes'] },
];

const RELIABILITY_FIELDS: XlsxField[] = [
  { name: 'date', label: 'التاريخ', aliases: ['تاريخ الموقف', 'اليوم'] },
  { name: 'companyName', label: 'اسم الشركة الناقلة', aliases: ['الشركة الناقلة', 'الشركة'] },
  { name: 'approvedCount', label: 'عدد الحوضيات المعتمدة', type: 'number', total: true, aliases: ['المعتمدة', 'حوضيات معتمدة'] },
  { name: 'cancelledCount', label: 'عدد الحوضيات الملغاة', type: 'number', total: true, aliases: ['الملغاة', 'حوضيات ملغاة'] },
];

const BAN_LIFT_FIELDS: XlsxField[] = [
  { name: 'date', label: 'التاريخ', aliases: ['تاريخ الموقف', 'اليوم'] },
  { name: 'banCount', label: 'إجمالي حالات المنع', type: 'number', total: true, aliases: ['حالات المنع', 'المنع'] },
  { name: 'liftCount', label: 'إجمالي حالات رفع المنع', type: 'number', total: true, aliases: ['حالات رفع المنع', 'رفع المنع'] },
];

const TANKER_REPORTS_FIELDS: XlsxField[] = [
  { name: 'date', label: 'التاريخ', aliases: ['تاريخ الموقف', 'اليوم'] },
  { name: 'accidentCount', label: 'عدد الحوادث', type: 'number', total: true, aliases: ['الحوادث', 'عدد الحوادث'] },
  { name: 'obstacleCount', label: 'عدد المعوقات', type: 'number', total: true, aliases: ['المعوقات', 'عدد المعوقات'] },
  { name: 'notes', label: 'الملاحظات', aliases: ['ملاحظات مختصرة', 'ملاحظات'] },
];

function PrivateTransportContent() {
  const { user, profile, loading } = useAuth() as any;
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get('tab') || 'home';
  const [theme, setTheme] = useState('dark');
  const [drivers, setDrivers] = useState<any[]>([]);
  const [tankers, setTankers] = useState<any[]>([]);
  const [banLifts, setBanLifts] = useState<any[]>([]);
  const [tankerReports, setTankerReports] = useState<any[]>([]);
  const [searchDrivers, setSearchDrivers] = useState('');

  const driversFileRef = useRef<HTMLInputElement>(null);
  const reliabilityFileRef = useRef<HTMLInputElement>(null);
  const banLiftFileRef = useRef<HTMLInputElement>(null);
  const tankerReportsFileRef = useRef<HTMLInputElement>(null);

  const handleDownloadBlankTemplate = async (type: 'drivers' | 'reliability' | 'ban_lift' | 'tanker_reports') => {
    try {
      if (type === 'drivers') {
        await exportBlankExcelTemplate({
          fileName: 'نموذج_إكسل_فارغ_موقف_السواق_الأهليين',
          title: 'شركة توزيع المنتجات النفطية / شعبة متابعة النقل الأهلي / موقف السواق الأهليين',
          fields: DRIVERS_FIELDS,
        });
      } else if (type === 'reliability') {
        await exportBlankExcelTemplate({
          fileName: 'نموذج_إكسل_فارغ_اعتمادية_الحوضيات',
          title: 'شركة توزيع المنتجات النفطية / شعبة متابعة النقل الأهلي / موقف اعتمادية الحوضيات',
          fields: RELIABILITY_FIELDS,
        });
      } else if (type === 'ban_lift') {
        await exportBlankExcelTemplate({
          fileName: 'نموذج_إكسل_فارغ_المنع_ورفع_المنع',
          title: 'شركة توزيع المنتجات النفطية / شعبة متابعة النقل الأهلي / موقف المنع ورفع المنع',
          fields: BAN_LIFT_FIELDS,
        });
      } else if (type === 'tanker_reports') {
        await exportBlankExcelTemplate({
          fileName: 'نموذج_إكسل_فارغ_تقارير_الحوادث_والمعوقات',
          title: 'شركة توزيع المنتجات النفطية / شعبة متابعة النقل الأهلي / تقارير الحوادث والمعوقات',
          fields: TANKER_REPORTS_FIELDS,
        });
      }
    } catch (e) {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تنزيل النموذج الفارغ', 'error');
    }
  };

  const handleImportExcelData = async (file: File, type: 'drivers' | 'reliability' | 'ban_lift' | 'tanker_reports') => {
    try {
      const cleanStr = (s: any) => String(s || '').trim().toLowerCase().replace(/[\s\-_/\\,،.]+/g, '');

      if (type === 'drivers') {
        const rows = await parseExcelFileForFields(file, DRIVERS_FIELDS);
        if (!rows.length) return globalShowAlert('لم يتم العثور على سجلات مطابقة في الملف', 'error');

        const snap = await getDocs(collection(db, 'private_transport_drivers'));
        const existingList = snap.docs.map(d => ({ id: d.id, ref: d.ref, data: d.data() }));

        let updatedCount = 0;
        let addedCount = 0;
        const batchList: any[] = [];
        let batch = writeBatch(db);
        let opCount = 0;

        for (const row of rows) {
          const impNatId = cleanStr(row.nationalId);
          const impPlate = cleanStr(row.vehiclePlate);
          const impName = cleanStr(row.driverName);

          const matched = existingList.find(e => {
            const exNat = cleanStr(e.data.nationalId);
            const exPlate = cleanStr(e.data.vehiclePlate);
            const exName = cleanStr(e.data.driverName);
            if (impNatId && exNat && impNatId === exNat) return true;
            if (impPlate && exPlate && impPlate === exPlate) return true;
            if (impName && exName && impName === exName) return true;
            return false;
          });

          const payload = {
            driverName: row.driverName || '',
            nationalId: row.nationalId || '',
            phone: row.phone || '',
            licenseNo: row.licenseNo || '',
            vehiclePlate: row.vehiclePlate || '',
            companyName: row.companyName || '',
            governorate: row.governorate || '',
            notes: row.notes || '',
            updatedAt: serverTimestamp(),
          };

          if (matched) {
            batch.update(matched.ref, payload);
            updatedCount++;
            opCount++;
          } else {
            const newRef = doc(collection(db, 'private_transport_drivers'));
            batch.set(newRef, {
              ...payload,
              createdBy: user?.uid,
              timestamp: serverTimestamp(),
            });
            addedCount++;
            opCount++;
            existingList.push({ id: newRef.id, ref: newRef, data: payload });
          }

          if (opCount >= 400) {
            batchList.push(batch.commit());
            batch = writeBatch(db);
            opCount = 0;
          }
        }
        if (opCount > 0) batchList.push(batch.commit());
        await Promise.all(batchList);
        globalShowAlert(`اكتملت مزامنة السائقين بنجاح:\n• تم تحديث ${updatedCount} سائق\n• تم إضافة ${addedCount} سائق جديد دون تكرار`, 'success');

      } else if (type === 'reliability') {
        const rows = await parseExcelFileForFields(file, RELIABILITY_FIELDS);
        if (!rows.length) return globalShowAlert('لم يتم العثور على سجلات مطابقة في الملف', 'error');

        const snap = await getDocs(collection(db, 'private_transport_tankers_daily'));
        const existingList = snap.docs.map(d => ({ id: d.id, ref: d.ref, data: d.data() }));

        let updatedCount = 0;
        let addedCount = 0;
        const batchList: any[] = [];
        let batch = writeBatch(db);
        let opCount = 0;

        for (const row of rows) {
          const rDate = row.date || new Date().toISOString().slice(0, 10);
          const rComp = cleanStr(row.companyName);

          const matched = existingList.find(e => e.data.date === rDate && cleanStr(e.data.companyName) === rComp);
          const payload = {
            date: rDate,
            companyName: row.companyName || '',
            approvedCount: num(row.approvedCount),
            cancelledCount: num(row.cancelledCount),
            updatedAt: serverTimestamp(),
          };

          if (matched) {
            batch.update(matched.ref, payload);
            updatedCount++;
            opCount++;
          } else {
            const newRef = doc(collection(db, 'private_transport_tankers_daily'));
            batch.set(newRef, {
              ...payload,
              createdBy: user?.uid,
              timestamp: serverTimestamp(),
            });
            addedCount++;
            opCount++;
            existingList.push({ id: newRef.id, ref: newRef, data: payload });
          }

          if (opCount >= 400) {
            batchList.push(batch.commit());
            batch = writeBatch(db);
            opCount = 0;
          }
        }
        if (opCount > 0) batchList.push(batch.commit());
        await Promise.all(batchList);
        globalShowAlert(`اكتملت مزامنة مواقف السلامة بنجاح:\n• تم تحديث ${updatedCount} موقف\n• تم إضافة ${addedCount} موقف جديد`, 'success');

      } else if (type === 'ban_lift') {
        const rows = await parseExcelFileForFields(file, BAN_LIFT_FIELDS);
        if (!rows.length) return globalShowAlert('لم يتم العثور على سجلات مطابقة في الملف', 'error');

        const snap = await getDocs(collection(db, 'private_transport_ban_lifts'));
        const existingList = snap.docs.map(d => ({ id: d.id, ref: d.ref, data: d.data() }));

        let updatedCount = 0;
        let addedCount = 0;
        const batchList: any[] = [];
        let batch = writeBatch(db);
        let opCount = 0;

        for (const row of rows) {
          const rDate = row.date || new Date().toISOString().slice(0, 10);
          const matched = existingList.find(e => e.data.date === rDate);

          const payload = {
            date: rDate,
            banCount: num(row.banCount),
            liftCount: num(row.liftCount),
            updatedAt: serverTimestamp(),
          };

          if (matched) {
            batch.update(matched.ref, payload);
            updatedCount++;
            opCount++;
          } else {
            const newRef = doc(collection(db, 'private_transport_ban_lifts'));
            batch.set(newRef, {
              ...payload,
              createdBy: user?.uid,
              timestamp: serverTimestamp(),
            });
            addedCount++;
            opCount++;
            existingList.push({ id: newRef.id, ref: newRef, data: payload });
          }

          if (opCount >= 400) {
            batchList.push(batch.commit());
            batch = writeBatch(db);
            opCount = 0;
          }
        }
        if (opCount > 0) batchList.push(batch.commit());
        await Promise.all(batchList);
        globalShowAlert(`اكتملت مزامنة الحجب ورفع الحجب بنجاح:\n• تم تحديث ${updatedCount} موقف\n• تم إضافة ${addedCount} موقف جديد`, 'success');

      } else if (type === 'tanker_reports') {
        const rows = await parseExcelFileForFields(file, TANKER_REPORTS_FIELDS);
        if (!rows.length) return globalShowAlert('لم يتم العثور على سجلات مطابقة في الملف', 'error');

        const snap = await getDocs(collection(db, 'private_transport_tanker_reports'));
        const existingList = snap.docs.map(d => ({ id: d.id, ref: d.ref, data: d.data() }));

        let updatedCount = 0;
        let addedCount = 0;
        const batchList: any[] = [];
        let batch = writeBatch(db);
        let opCount = 0;

        for (const row of rows) {
          const rDate = row.date || new Date().toISOString().slice(0, 10);
          const matched = existingList.find(e => e.data.date === rDate);

          const payload = {
            date: rDate,
            accidentCount: num(row.accidentCount),
            obstacleCount: num(row.obstacleCount),
            notes: row.notes || '',
            updatedAt: serverTimestamp(),
          };

          if (matched) {
            batch.update(matched.ref, payload);
            updatedCount++;
            opCount++;
          } else {
            const newRef = doc(collection(db, 'private_transport_tanker_reports'));
            batch.set(newRef, {
              ...payload,
              createdBy: user?.uid,
              timestamp: serverTimestamp(),
            });
            addedCount++;
            opCount++;
            existingList.push({ id: newRef.id, ref: newRef, data: payload });
          }

          if (opCount >= 400) {
            batchList.push(batch.commit());
            batch = writeBatch(db);
            opCount = 0;
          }
        }
        if (opCount > 0) batchList.push(batch.commit());
        await Promise.all(batchList);
        globalShowAlert(`اكتملت مزامنة مواقف الصهاريج بنجاح:\n• تم تحديث ${updatedCount} موقف\n• تم إضافة ${addedCount} موقف جديد`, 'success');
      }
    } catch (e) {
      console.error(e);
      globalShowAlert('تعذر استيراد وتحديث البيانات من ملف Excel', 'error');
    }
  };

  const handleExportDataExcel = async (type: 'drivers' | 'reliability' | 'ban_lift' | 'tanker_reports') => {
    try {
      if (type === 'drivers') {
        await exportReportXlsx({
          fileName: 'موقف_السواق_الأهليين',
          title: 'شركة توزيع المنتجات النفطية / شعبة متابعة النقل الأهلي / موقف السواق الأهليين',
          fields: DRIVERS_FIELDS,
          rows: filteredDrivers,
        });
      } else if (type === 'reliability') {
        const sumApproved = tankers.reduce((s, r) => s + num(r.approvedCount), 0);
        const sumCancelled = tankers.reduce((s, r) => s + num(r.cancelledCount), 0);
        await exportReportXlsx({
          fileName: 'موقف_اعتمادية_الحوضيات',
          title: 'شركة توزيع المنتجات النفطية / شعبة متابعة النقل الأهلي / موقف اعتمادية الحوضيات',
          fields: RELIABILITY_FIELDS,
          rows: tankers,
          totals: [
            { label: 'approvedCount', value: sumApproved },
            { label: 'cancelledCount', value: sumCancelled },
          ],
        });
      } else if (type === 'ban_lift') {
        const sumBan = banLifts.reduce((s, r) => s + num(r.banCount), 0);
        const sumLift = banLifts.reduce((s, r) => s + num(r.liftCount), 0);
        await exportReportXlsx({
          fileName: 'موقف_المنع_ورفع_المنع',
          title: 'شركة توزيع المنتجات النفطية / شعبة متابعة النقل الأهلي / موقف المنع ورفع المنع',
          fields: BAN_LIFT_FIELDS,
          rows: banLifts,
          totals: [
            { label: 'banCount', value: sumBan },
            { label: 'liftCount', value: sumLift },
          ],
        });
      } else if (type === 'tanker_reports') {
        const sumAccidents = tankerReports.reduce((s, r) => s + num(r.accidentCount), 0);
        const sumObstacles = tankerReports.reduce((s, r) => s + num(r.obstacleCount), 0);
        await exportReportXlsx({
          fileName: 'تقارير_الحوادث_والمعوقات',
          title: 'شركة توزيع المنتجات النفطية / شعبة متابعة النقل الأهلي / تقارير الحوادث والمعوقات',
          fields: TANKER_REPORTS_FIELDS,
          rows: tankerReports,
          totals: [
            { label: 'accidentCount', value: sumAccidents },
            { label: 'obstacleCount', value: sumObstacles },
          ],
        });
      }
    } catch (e) {
      console.error(e);
      globalShowAlert('حدث خطأ أثناء تصدير البيانات إلى إكسل', 'error');
    }
  };

  useEffect(() => {
    const t = localStorage.getItem('opdc_theme') || 'dark'; setTheme(t);
    const h = () => setTheme(localStorage.getItem('opdc_theme') || 'dark');
    window.addEventListener('themeChange', h); return () => window.removeEventListener('themeChange', h);
  }, []);
  useEffect(() => { if (!loading && !user) router.replace('/auth/login'); }, [user, loading, router]);

  const [counts, setCounts] = useState({
    staffMail: 0,
    staffEvaluations: 0,
    staffActivity: 0,
    archive: 0,
    stationery: 0,
  });

  useEffect(() => {
    if (!user) return;
    const u1 = onSnapshot(query(collection(db, 'private_transport_drivers'), orderBy('timestamp', 'desc')), s => setDrivers(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setDrivers([]));
    const u2 = onSnapshot(query(collection(db, 'private_transport_tankers_daily'), orderBy('timestamp', 'desc')), s => setTankers(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setTankers([]));
    const u3 = onSnapshot(query(collection(db, 'private_transport_ban_lifts'), orderBy('timestamp', 'desc')), s => setBanLifts(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setBanLifts([]));
    const u4 = onSnapshot(query(collection(db, 'private_transport_tanker_reports'), orderBy('timestamp', 'desc')), s => setTankerReports(s.docs.map(d => ({ id: d.id, ...d.data() }))), () => setTankerReports([]));

    const qStaffMail = query(
      collection(db, 'admin_mail'),
      where('recipientDept', 'in', ['شعبة متابعة النقل الأهلي', 'النقل الأهلي'])
    );
    const unsubStaffMail = subscribeCount(qStaffMail, (cnt) => {
      setCounts((prev) => ({ ...prev, staffMail: cnt }));
    }, (err) => console.log('PT staffMail listener error:', err));

    const qStaffEval = query(
      collection(db, 'division_staff_evaluations'),
      where('department', 'in', ['شعبة متابعة النقل الأهلي', 'النقل الأهلي'])
    );
    const unsubStaffEval = subscribeCount(qStaffEval, (cnt) => {
      setCounts((prev) => ({ ...prev, staffEvaluations: cnt }));
    }, (err) => console.log('PT staffEval listener error:', err));

    const unsubActivity = listenUnifiedActivityLogs((allLogs) => {
      const cnt = allLogs.filter(l => isSameDepartment(l.department || l.departmentName || '', 'شعبة النقل الأهلي')).length;
      setCounts((prev) => ({ ...prev, staffActivity: cnt }));
    }, { includeOperationalBackfill: false, maxLimit: 400, days: 1 }); // عدّاد خفيف: عمليات اليوم فقط (كان يقرأ آلاف الوثائق مع كل فتح للصفحة)

    const qArchive = collection(db, 'private_transport_incoming_mail');
    const unsubArchive = subscribeCount(qArchive, (cnt) => {
      setCounts((prev) => ({ ...prev, archive: cnt }));
    }, (err) => console.log('PT archive listener error:', err));

    const qStationery = query(
      collection(db, 'admin_broadcasts'),
      where('department', 'in', ['شعبة متابعة النقل الأهلي', 'النقل الأهلي'])
    );
    const unsubStationery = subscribeCount(qStationery, (cnt) => {
      setCounts((prev) => ({ ...prev, stationery: cnt }));
    }, (err) => console.log('PT stationery listener error:', err));

    return () => { 
      u1(); u2(); u3(); u4(); 
      unsubStaffMail();
      unsubStaffEval();
      unsubActivity();
      unsubArchive();
      unsubStationery();
    };
  }, [user]);

  const dbUser = expandInternalDivisionPermissions(profile || user || {});
  const isLeadership = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director', 'branch_manager', 'deputy_branch_manager'].includes(dbUser?.role);
  const isSupervisory = isSupervisoryRole(dbUser?.role) || isLeadership;
  // أدوات متابعة الموظفين: للمسؤول تلقائياً، ولغيره حسب صلاحيات الصفحات
  const staffToolOk = (t: string) => isSupervisory || hasStaffToolPerm(dbUser, 'private_transport', t);
  const isBranchManager = ['branch_manager', 'deputy_branch_manager'].includes(dbUser?.role);
  const canEdit = isLeadership || isBranchManager || isWriteLevel(dbUser?.permissions?.transport_contracts) || isWriteLevel(dbUser?.permissions?.private_transport);

  const canViewTab = (key: string) => {
    if (isLeadership) return true;
    const p = dbUser?.permissions?.[key];
    return p === 'view' || isWriteLevel(p);
  };

  const tabPermMap: Record<string, string> = {
    drivers: 'private_transport_drivers',
    reliability: 'private_transport_reliability',
    accreditation_stations: 'private_transport_accreditation_stations',
    ban_lift: 'private_transport_ban_lift',
    tanker_reports: 'private_transport_tanker_reports',
    incoming_mail: 'private_transport_incoming_mail',
    outgoing_mail: 'private_transport_outgoing_mail',
    archive: 'private_transport_archive',
    stationery: 'private_transport_stationery',
    instructions_circulars: 'private_transport_instructions_circulars',
    forms: 'private_transport_forms',
  };

  let unauthorizedTab = false;
  if (['staff_mail', 'staff_evaluations', 'staff_activity_log'].includes(activeTab) && !staffToolOk(activeTab)) {
    unauthorizedTab = true;
  }
  if (activeTab !== 'home' && !['staff_mail', 'staff_evaluations', 'staff_activity_log', 'unit_accreditation', 'unit_bans', 'unit_admin', 'unit_loading_sites', 'missions', 'leaves', 'time_offs', 'attendance', 'overtime', 'work_duties', 'absences', 'sick_leaves', 'suggestions'].includes(activeTab)) {
    if (tabPermMap[activeTab] && !canViewTab(tabPermMap[activeTab])) {
      unauthorizedTab = true;
    }
  }

  const hasAnyUnit = canViewTab('private_transport_reliability') || canViewTab('private_transport_accreditation_stations') || canViewTab('private_transport_drivers') || canViewTab('private_transport_ban_lift') || canViewTab('private_transport_incoming_mail') || canViewTab('private_transport_outgoing_mail') || canViewTab('private_transport_archive') || canViewTab('private_transport_tanker_reports');

  const addDriver = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget;
    const driverName = (f.elements.namedItem('driverName') as any).value;
    const vehiclePlate = (f.elements.namedItem('vehiclePlate') as any).value;
    try {
      await addDoc(collection(db, 'private_transport_drivers'), {
        driverName,
        nationalId: (f.elements.namedItem('nationalId') as any).value,
        phone: (f.elements.namedItem('phone') as any).value,
        licenseNo: (f.elements.namedItem('licenseNo') as any).value,
        vehiclePlate,
        companyName: (f.elements.namedItem('companyName') as any).value,
        governorate: (f.elements.namedItem('governorate') as any).value,
        notes: (f.elements.namedItem('driverNotes') as any).value,
        createdBy: user?.uid, timestamp: serverTimestamp()
      });
      await logActivity(profile || user, 'إضافة موقف نقل أهلي', `تمت إضافة سائق جديد: ${driverName} - مركبة: ${vehiclePlate}`, { department: 'شعبة متابعة النقل بالقطاع الأهلي' }).catch(() => null);
      void emitDivisionReportBroadcast({
        divisionKey: 'private-transport',
        reportKey: 'private_transport_drivers',
        reportTitle: 'موقف السواق الأهليين',
        tab: 'drivers',
        targetUrl: '/departments/private-transport?tab=drivers',
        extraPermKeys: ['private_transport_drivers', 'u_stats', 'private_transport'],
        actorName: String((profile || user)?.name || 'موظف الشعبة'),
        actorUid: String(user?.uid || ''),
      });
      f.reset();
      globalShowAlert(
        `تم إرسال وحفظ الإدخال اليدوي للسائق (${driverName} - مركبة ${vehiclePlate}) وتم الاعتماد عليه رسمياً في قاعدة البيانات المركزية.`,
        'success',
        'تم إرسال الإدخال اليدوي وتم الاعتماد عليه رسمياً'
      );
    } catch (err: any) {
      globalShowAlert(`تعذر حفظ بيانات السائق في قاعدة البيانات: ${err?.message || ''}`, 'error');
    }
  };

  const addTankerSummary = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget;
    const companyName = (f.elements.namedItem('companyName') as any).value;
    const date = (f.elements.namedItem('date') as any).value;
    try {
      await addDoc(collection(db, 'private_transport_tankers_daily'), {
        date,
        companyName,
        approvedCount: num((f.elements.namedItem('approvedCount') as any).value),
        cancelledCount: num((f.elements.namedItem('cancelledCount') as any).value),
        createdBy: user?.uid, timestamp: serverTimestamp()
      });
      await logActivity(profile || user, 'إضافة موقف نقل أهلي', `تمت إضافة موقف حوضيات يومي لشركة: ${companyName} (${date})`, { department: 'شعبة متابعة النقل بالقطاع الأهلي' }).catch(() => null);
      void emitDivisionReportBroadcast({
        divisionKey: 'private-transport',
        reportKey: 'private_transport_reliability',
        reportTitle: 'موقف اعتماد الحوضيات',
        tab: 'reliability',
        targetUrl: '/departments/private-transport?tab=reliability',
        extraPermKeys: ['private_transport_reliability', 'u_stats', 'private_transport'],
        entityOrBranch: companyName,
        actorName: String((profile || user)?.name || 'موظف الشعبة'),
        actorUid: String(user?.uid || ''),
      });
      f.reset();
      globalShowAlert(
        `تم إرسال موقف اعتمادية الحوضيات اليومي لشركة (${companyName}) بتاريخ (${date}) وتم الاعتماد عليه رسمياً في قاعدة البيانات المركزية.`,
        'success',
        'تم إرسال الموقف وتم الاعتماد عليه رسمياً'
      );
    } catch (err: any) {
      globalShowAlert(`تعذر حفظ موقف الحوضيات في قاعدة البيانات: ${err?.message || ''}`, 'error');
    }
  };

  const addBanLift = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget;
    const date = (f.elements.namedItem('date') as any).value;
    try {
      await addDoc(collection(db, 'private_transport_ban_lifts'), {
        date,
        banCount: num((f.elements.namedItem('banCount') as any).value),
        liftCount: num((f.elements.namedItem('liftCount') as any).value),
        createdBy: user?.uid, timestamp: serverTimestamp()
      });
      await logActivity(profile || user, 'إضافة موقف نقل أهلي', `تمت إضافة موقف حظر ورفع حظر بتاريخ: ${date}`, { department: 'شعبة متابعة النقل بالقطاع الأهلي' }).catch(() => null);
      f.reset();
      globalShowAlert(
        `تم إرسال موقف الحجب ورفع الحجب لتاريخ (${date}) وتم الاعتماد عليه رسمياً في قاعدة البيانات المركزية.`,
        'success',
        'تم إرسال الموقف وتم الاعتماد عليه رسمياً'
      );
    } catch (err: any) {
      globalShowAlert(`تعذر حفظ موقف الحجب ورفع الحجب في قاعدة البيانات: ${err?.message || ''}`, 'error');
    }
  };

  const addTankerReport = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget;
    const date = (f.elements.namedItem('date') as any).value;
    try {
      await addDoc(collection(db, 'private_transport_tanker_reports'), {
        date,
        accidentCount: num((f.elements.namedItem('accidentCount') as any).value),
        obstacleCount: num((f.elements.namedItem('obstacleCount') as any).value),
        notes: (f.elements.namedItem('notes') as any).value,
        createdBy: user?.uid, timestamp: serverTimestamp()
      });
      await logActivity(profile || user, 'إضافة موقف نقل أهلي', `تمت إضافة تقرير حوادث ومعوقات حوضيات بتاريخ: ${date}`, { department: 'شعبة متابعة النقل بالقطاع الأهلي' }).catch(() => null);
      void emitDivisionReportBroadcast({
        divisionKey: 'private-transport',
        reportKey: 'private_transport_tanker_reports',
        reportTitle: 'الحوادث والمعوقات (النقل الأهلي)',
        tab: 'tanker_reports',
        targetUrl: '/departments/private-transport?tab=tanker_reports',
        extraPermKeys: ['private_transport_tanker_reports', 'u_loading_sites', 'private_transport'],
        actorName: String((profile || user)?.name || 'موظف الشعبة'),
        actorUid: String(user?.uid || ''),
      });
      f.reset();
      globalShowAlert(
        `تم إرسال موقف الحوادث والمعوقات لتاريخ (${date}) وتم الاعتماد عليه رسمياً في قاعدة البيانات المركزية.`,
        'success',
        'تم إرسال الموقف وتم الاعتماد عليه رسمياً'
      );
    } catch (err: any) {
      globalShowAlert(`تعذر حفظ التقرير في قاعدة البيانات: ${err?.message || ''}`, 'error');
    }
  };

  const card = "rounded-[2.5rem] border shadow-xl transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60";
  const input = "w-full rounded-xl px-3 py-2 text-sm font-bold border outline-none bg-slate-50 border-slate-200 text-slate-900 dark:bg-[#0a1c13]/80 dark:border-slate-700 dark:text-white";

  const filteredDrivers = drivers.filter(d => !searchDrivers || d.driverName?.includes(searchDrivers) || d.vehiclePlate?.includes(searchDrivers));

  if (loading || !user) return null;

  return (
    <DashboardLayout>
      <div className="max-w-[1600px] mx-auto space-y-6 pb-20">
        {!unauthorizedTab && activeTab === 'morning_status' && (
          <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
            <DivisionMorningStatusSection 
              departmentId="private_transport" 
              departmentName="شعبة متابعة النقل الأهلي" 
              onBack={() => router.push('/departments/private-transport?tab=home')} 
            />
          </div>
        )}
        {!unauthorizedTab && activeTab === 'staff_mail' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <DivisionStaffForwardedMailTab departmentName="شعبة متابعة النقل الأهلي" />
            </div>
        )}
        {!unauthorizedTab && activeTab === 'staff_evaluations' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <DivisionStaffEvaluationTab departmentName="شعبة متابعة النقل الأهلي" permPrefix="private_transport" />
            </div>
        )}
        {!unauthorizedTab && activeTab === 'staff_activity_log' && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <DepartmentActivityLogsTab departmentName="شعبة متابعة النقل الأهلي" isDirectorView={false} />
            </div>
        )}

        {unauthorizedTab && (
          <div className={`rounded-3xl p-8 text-center font-black border ${theme === 'dark' ? 'bg-rose-500/10 border-rose-500/30 text-rose-200' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>
            ليست لديك صلاحية لفتح هذه الواجهة.
          </div>
        )}

        {/* الصفحة الرئيسية للشعبة */}
        {activeTab === 'home' && (
          <>
            <div className="flex items-center gap-4 mb-6 relative z-10 no-print opdc-div-hero">
              <div className="h-14 w-14 rounded-2xl flex items-center justify-center border shadow-sm bg-purple-500/20 border-purple-500/50">
                <Truck className="w-7 h-7 text-purple-400" />
              </div>
              <div>
                <h2 className={`text-2xl font-black tracking-tight text-slate-900 dark:text-white`}>شعبة متابعة النقل الأهلي</h2>
                <p className={`text-sm font-bold mt-1 text-purple-700 dark:text-purple-400`}>إدارة الاعتمادية، قرارات المنع، والمتابعة الميدانية للحوضيات والمحطات</p>
              </div>
            </div>
            <div className={`${card} p-4 sm:p-8 min-h-[55vh] no-print`}>
              <div className="w-full space-y-8">
                {/* 1. وحدات الشعبة الأربعة */}
                {hasAnyUnit && (
                <div className="w-full">
                  <div className="flex items-center justify-between mb-4 border-b pb-2 dark:border-slate-700">
                    <h3 className="text-xl font-black text-slate-800 dark:text-white">وحدات الشعبة</h3>
                    <span className="px-3 py-1 rounded-full text-xs font-black bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                      4 وحدات تخصصية وميدانية
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 justify-center items-stretch max-w-6xl mx-auto">
                    
                    {/* وحدة الاعتمادية: تضم موقف اعتماد الحوضيات واعتماد المحطات الأهلية */}
                    {(canViewTab('private_transport_reliability') || canViewTab('private_transport_accreditation_stations') || canViewTab('private_transport_drivers')) && (
                      <HomeCard 
                        href="/departments/private-transport?tab=unit_accreditation" 
                        theme={theme} 
                        badge="الاعتمادية" 
                        badgeColor="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                        count={tankers.length} 
                        countLabel="حوضية معتمدة" 
                        title="وحدة الاعتمادية" 
                        icon={<CheckCircle className="w-8 h-8 sm:w-12 sm:h-12 text-emerald-500" />} 
                        desc="موقف اعتماد الحوضيات واعتماد المحطات الأهلية والسواق" 
                      />
                    )}

                    {/* وحدة المنع: تضم المنع ورفع المنع */}
                    {canViewTab('private_transport_ban_lift') && (
                      <HomeCard 
                        href="/departments/private-transport?tab=unit_bans" 
                        theme={theme} 
                        badge="قرارات المنع" 
                        badgeColor="bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                        count={banLifts.length} 
                        countLabel="موقف منع مسجل" 
                        title="وحدة المنع" 
                        icon={<Ban className="w-8 h-8 sm:w-12 sm:h-12 text-rose-500" />} 
                        desc="قرارات المنع ورفع المنع للمحطات والحوضيات والسائقين" 
                      />
                    )}

                    {/* وحدة الإدارة: تضم البريد الوارد والبريد الصادر والأرشفة */}
                    {(canViewTab('private_transport_incoming_mail') || canViewTab('private_transport_outgoing_mail') || canViewTab('private_transport_archive')) && (
                      <HomeCard 
                        href="/departments/private-transport?tab=unit_admin" 
                        theme={theme} 
                        badge="الإدارة والأرشفة" 
                        badgeColor="bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30"
                        count={counts.archive} 
                        countLabel="مراسلة وأرشيف" 
                        title="وحدة الإدارة والأرشفة" 
                        icon={<Users className="w-8 h-8 sm:w-12 sm:h-12 text-blue-500" />} 
                        desc="البريد الوارد، البريد الصادر، والأرشفة والمراسلات الرسمية" 
                      />
                    )}

                    {/* وحدة متابعة مواقع التحميل والتفريغ: تضم الحوادث والمعوقات */}
                    {canViewTab('private_transport_tanker_reports') && (
                      <HomeCard 
                        href="/departments/private-transport?tab=unit_loading_sites" 
                        theme={theme} 
                        badge="المواقع الميدانية" 
                        badgeColor="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                        count={tankerReports.length} 
                        countLabel="تقرير ميداني" 
                        title="مواقع التحميل والتفريغ" 
                        icon={<MapPin className="w-8 h-8 sm:w-12 sm:h-12 text-amber-500" />} 
                        desc="مواقف الحوادث والمعوقات ومتابعة ساحات التجهيز والتفريغ" 
                      />
                    )}

                  </div>
                </div>
                )}

                {/* 2. إدارة وأعمال الشعبة */}
                <div className="w-full">
                  <div className="flex items-center justify-between mb-4 border-b pb-2 dark:border-slate-700 mt-8">
                    <h3 className="text-xl font-black text-slate-800 dark:text-white">إدارة وأعمال الشعبة</h3>
                    <span className="px-3 py-1 rounded-full text-xs font-black bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                      4 أقسام عمل ومتابعة
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 justify-center items-stretch max-w-6xl mx-auto">
                    {isSupervisory && (
                      <>
                        <HomeCard 
                          href="/departments/private-transport?tab=staff_mail" 
                          theme={theme} 
                          badge="المراسلات" 
                          count={counts.staffMail} 
                          countLabel="كتاب محال" 
                          title="بريد موظفي الشعبة المحال" 
                          desc="متابعة لحظية لقراءة وإنجاز كتب أفراد الشعبة" 
                          icon={<Mail className="w-8 h-8 sm:w-12 sm:h-12 text-amber-500" />} 
                        />

                        <HomeCard 
                          href="/departments/private-transport?tab=staff_evaluations" 
                          theme={theme} 
                          badge="تقييم الأداء" 
                          count={counts.staffEvaluations} 
                          countLabel="تقييم أداء" 
                          title="تقييم موظفي الشعبة" 
                          desc="استمارة تقييم الحافز وتقييم الأداء الدوري" 
                          icon={<Award className="w-8 h-8 sm:w-12 sm:h-12 text-yellow-500" />} 
                        />

                        <HomeCard 
                          href="/departments/private-transport?tab=staff_activity_log" 
                          theme={theme} 
                          badge="سجل النشاط" 
                          count={counts.staffActivity} 
                          countLabel="حركة يومية" 
                          title="سجل حركات موظفي الشعبة" 
                          desc="متابعة العمليات والحركات اليومية لكادر الشعبة" 
                          icon={<Activity className="w-8 h-8 sm:w-12 sm:h-12 text-cyan-500" />} 
                        />
                      </>
                    )}

                    <HomeCard 
                      href="/departments/private-transport?tab=morning_status" 
                      theme={theme} 
                      badge="موقف يومي" 
                      count="يومي" 
                      countLabel="موقف معتمد" 
                      title="الموقف الصباحي للشعبة" 
                      desc="حضور وغياب وإجازات واستئذانات كادر الشعبة والوحدات التابعة" 
                      icon={<Clock className="w-8 h-8 sm:w-12 sm:h-12 text-amber-400" />} 
                    />

                    {canViewTab('private_transport_stationery') && (
                      <HomeCard 
                        href="/departments/private-transport?tab=stationery" 
                        theme={theme} 
                        badge="الطلبات" 
                        count={counts.stationery} 
                        countLabel="طلب واحتياج" 
                        title="احتياجات الشعبة" 
                        desc="قرطاسية وأثاث وحاسبات وتجهيزات" 
                        icon={<PenTool className="w-8 h-8 sm:w-12 sm:h-12 text-purple-400" />} 
                      />
                    )}

                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* 1. واجهة وحدة الاعتمادية (تضم موقف اعتماد الحوضيات واعتماد المحطات الأهلية والسواق) */}
        {activeTab === 'unit_accreditation' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-emerald-500/20 border border-emerald-500/50 flex items-center justify-center">
                  <CheckCircle className="w-7 h-7 text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-slate-900 dark:text-white">وحدة الاعتمادية</h2>
                  <p className="text-sm font-bold text-slate-500 dark:text-slate-400 mt-1">اعتمادية الحوضيات الناقلة والمحطات الأهلية وإدارة بيانات السائقين</p>
                </div>
              </div>
              <Link href="/departments/private-transport?tab=home" className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-sm transition flex items-center gap-2">
                العودة لرئيسية شعبة النقل الأهلي
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {canViewTab('private_transport_reliability') && (
                <Link href="/departments/private-transport?tab=reliability" className="group p-6 rounded-[2rem] border shadow-md hover:-translate-y-1 hover:shadow-xl transition-all bg-white border-slate-200 hover:border-emerald-400 dark:bg-slate-900/60 dark:border-slate-700 text-center flex flex-col items-center">
                  <div className="p-4 rounded-3xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 group-hover:scale-105 transition-transform">
                    <ClipboardCheck className="w-12 h-12" />
                  </div>
                  <h3 className="text-lg font-black mt-4 text-slate-900 dark:text-white">موقف اعتمادية الحوضيات</h3>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-2">تسجيل وفحص ومتابعة الحوضيات المعتمدة والملغاة</p>
                  <span className="mt-4 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-black border border-emerald-500/30">
                    {tankers.length} حوضية مسجلة
                  </span>
                </Link>
              )}

              {canViewTab('private_transport_accreditation_stations') && (
                <Link href="/departments/private-transport?tab=accreditation_stations" className="group p-6 rounded-[2rem] border shadow-md hover:-translate-y-1 hover:shadow-xl transition-all bg-white border-slate-200 hover:border-indigo-400 dark:bg-slate-900/60 dark:border-slate-700 text-center flex flex-col items-center">
                  <div className="p-4 rounded-3xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-500 group-hover:scale-105 transition-transform">
                    <Building2 className="w-12 h-12" />
                  </div>
                  <h3 className="text-lg font-black mt-4 text-slate-900 dark:text-white">اعتمادية المحطات الأهلية</h3>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-2">إدارة ومتابعة المحطات الأهلية المعتمدة</p>
                  <span className="mt-4 px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-400 text-xs font-black border border-indigo-500/30">
                    محطات التوزيع
                  </span>
                </Link>
              )}

              {canViewTab('private_transport_drivers') && (
                <Link href="/departments/private-transport?tab=drivers" className="group p-6 rounded-[2rem] border shadow-md hover:-translate-y-1 hover:shadow-xl transition-all bg-white border-slate-200 hover:border-purple-400 dark:bg-slate-900/60 dark:border-slate-700 text-center flex flex-col items-center">
                  <div className="p-4 rounded-3xl bg-purple-500/10 border border-purple-500/20 text-purple-500 group-hover:scale-105 transition-transform">
                    <Users className="w-12 h-12" />
                  </div>
                  <h3 className="text-lg font-black mt-4 text-slate-900 dark:text-white">موقف السواق الأهليين</h3>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-2">إدارة بيانات السائقين والمركبات والشركات الناقلة</p>
                  <span className="mt-4 px-3 py-1 rounded-full bg-purple-500/20 text-purple-400 text-xs font-black border border-purple-500/30">
                    {drivers.length} سائق مسجل
                  </span>
                </Link>
              )}
            </div>
          </div>
        )}

        {/* 2. واجهة وحدة المنع (تضم موقف المنع ورفع المنع) */}
        {activeTab === 'unit_bans' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-rose-500/20 border border-rose-500/50 flex items-center justify-center">
                  <Ban className="w-7 h-7 text-rose-400" />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-slate-900 dark:text-white">وحدة المنع</h2>
                  <p className="text-sm font-bold text-slate-500 dark:text-slate-400 mt-1">إدارة قرارات المنع ورفع المنع الخاصة بالمحطات والحوضيات والسائقين</p>
                </div>
              </div>
              <Link href="/departments/private-transport?tab=home" className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-sm transition flex items-center gap-2">
                العودة لرئيسية شعبة النقل الأهلي
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
              {canViewTab('private_transport_ban_lift') && (
                <Link href="/departments/private-transport?tab=ban_lift" className="group p-6 rounded-[2rem] border shadow-md hover:-translate-y-1 hover:shadow-xl transition-all bg-white border-slate-200 hover:border-rose-400 dark:bg-slate-900/60 dark:border-slate-700 text-center flex flex-col items-center">
                  <div className="p-4 rounded-3xl bg-rose-500/10 border border-rose-500/20 text-rose-500 group-hover:scale-105 transition-transform">
                    <Ban className="w-12 h-12" />
                  </div>
                  <h3 className="text-lg font-black mt-4 text-slate-900 dark:text-white">موقف المنع ورفع المنع</h3>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-2">تسجيل وتتبع كتب وقرارات المنع ورفع المنع الصادرة والنافذة</p>
                  <span className="mt-4 px-3 py-1 rounded-full bg-rose-500/20 text-rose-400 text-xs font-black border border-rose-500/30">
                    {banLifts.length} موقف مسجل
                  </span>
                </Link>
              )}
            </div>
          </div>
        )}

        {/* 3. واجهة وحدة الإدارة (تضم البريد الوارد والبريد الصادر وإدارة الأرشفة) */}
        {activeTab === 'unit_admin' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-blue-500/20 border border-blue-500/50 flex items-center justify-center">
                  <Users className="w-7 h-7 text-blue-400" />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-slate-900 dark:text-white">وحدة الإدارة</h2>
                  <p className="text-sm font-bold text-slate-500 dark:text-slate-400 mt-1">البريد الوارد، البريد الصادر، والأرشفة والمراسلات الرسمية لشعبة النقل الأهلي</p>
                </div>
              </div>
              <Link href="/departments/private-transport?tab=home" className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-sm transition flex items-center gap-2">
                العودة لرئيسية شعبة النقل الأهلي
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {canViewTab('private_transport_incoming_mail') && (
                <Link href="/departments/private-transport?tab=incoming_mail" className="group p-6 rounded-[2rem] border shadow-md hover:-translate-y-1 hover:shadow-xl transition-all bg-white border-slate-200 hover:border-rose-400 dark:bg-slate-900/60 dark:border-slate-700 text-center flex flex-col items-center">
                  <div className="p-4 rounded-3xl bg-rose-500/10 border border-rose-500/20 text-rose-500 group-hover:scale-105 transition-transform">
                    <Mail className="w-12 h-12" />
                  </div>
                  <h3 className="text-lg font-black mt-4 text-slate-900 dark:text-white">البريد الوارد</h3>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-2">استقبال وتوزيع وتهميش البريد الوارد للشعبة</p>
                  <span className="mt-4 px-3 py-1 rounded-full bg-rose-500/20 text-rose-400 text-xs font-black border border-rose-500/30">
                    البريد الوارد
                  </span>
                </Link>
              )}

              {canViewTab('private_transport_outgoing_mail') && (
                <Link href="/departments/private-transport?tab=outgoing_mail" className="group p-6 rounded-[2rem] border shadow-md hover:-translate-y-1 hover:shadow-xl transition-all bg-white border-slate-200 hover:border-sky-400 dark:bg-slate-900/60 dark:border-slate-700 text-center flex flex-col items-center">
                  <div className="p-4 rounded-3xl bg-sky-500/10 border border-sky-500/20 text-sky-500 group-hover:scale-105 transition-transform">
                    <Send className="w-12 h-12" />
                  </div>
                  <h3 className="text-lg font-black mt-4 text-slate-900 dark:text-white">البريد الصادر</h3>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-2">إنشاء وإرسال الكتب الرسمية والمخاطبات الصادرة</p>
                  <span className="mt-4 px-3 py-1 rounded-full bg-sky-500/20 text-sky-400 text-xs font-black border border-sky-500/30">
                    البريد الصادر
                  </span>
                </Link>
              )}

              {canViewTab('private_transport_archive') && (
                <Link href="/departments/private-transport?tab=archive" className="group p-6 rounded-[2rem] border shadow-md hover:-translate-y-1 hover:shadow-xl transition-all bg-white border-slate-200 hover:border-emerald-400 dark:bg-slate-900/60 dark:border-slate-700 text-center flex flex-col items-center">
                  <div className="p-4 rounded-3xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 group-hover:scale-105 transition-transform">
                    <Archive className="w-12 h-12" />
                  </div>
                  <h3 className="text-lg font-black mt-4 text-slate-900 dark:text-white">أرشيف ومراسلات الشعبة</h3>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-2">استعراض الأرشيف الكامل لكتب ومراسلات الشعبة</p>
                  <span className="mt-4 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-black border border-emerald-500/30">
                    الأرشيف
                  </span>
                </Link>
              )}
            </div>
          </div>
        )}

        {/* 4. واجهة وحدة متابعة مواقع التحميل والتفريغ (تضم الحوادث والمعوقات) */}
        {activeTab === 'unit_loading_sites' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-amber-500/20 border border-amber-500/50 flex items-center justify-center">
                  <MapPin className="w-7 h-7 text-amber-400" />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-slate-900 dark:text-white">وحدة متابعة مواقع التحميل والتفريغ</h2>
                  <p className="text-sm font-bold text-slate-500 dark:text-slate-400 mt-1">تقارير الحوادث والمعوقات وتدفق العمل في مواقع التحميل والتفريغ</p>
                </div>
              </div>
              <Link href="/departments/private-transport?tab=home" className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-sm transition flex items-center gap-2">
                العودة لرئيسية شعبة النقل الأهلي
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
              {canViewTab('private_transport_tanker_reports') && (
                <Link href="/departments/private-transport?tab=tanker_reports" className="group p-6 rounded-[2rem] border shadow-md hover:-translate-y-1 hover:shadow-xl transition-all bg-white border-slate-200 hover:border-amber-400 dark:bg-slate-900/60 dark:border-slate-700 text-center flex flex-col items-center">
                  <div className="p-4 rounded-3xl bg-amber-500/10 border border-amber-500/20 text-amber-500 group-hover:scale-105 transition-transform">
                    <AlertTriangle className="w-12 h-12" />
                  </div>
                  <h3 className="text-lg font-black mt-4 text-slate-900 dark:text-white">الحوادث والمعوقات</h3>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-2">المواقف اليومية والتقارير الخاصة بالحوادث والمعوقات في المواقع</p>
                  <span className="mt-4 px-3 py-1 rounded-full bg-amber-500/20 text-amber-400 text-xs font-black border border-amber-500/30">
                    {tankerReports.length} تقرير مسجل
                  </span>
                </Link>
              )}
            </div>
          </div>
        )}




        

        {activeTab === 'drivers' && canViewTab('private_transport_drivers') && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-purple-500/20 border border-purple-500/50 flex items-center justify-center">
                  <Users className="w-7 h-7 text-purple-400" />
                </div>
                <div>
                  <h2 className={`text-2xl font-black text-slate-900 dark:text-white`}>موقف السواق الأهليين</h2>
                  <p className="text-sm text-slate-400 font-bold mt-1">قاعدة بيانات سواق شركات النقل الأهلي</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={driversFileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImportExcelData(f, 'drivers');
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => handleDownloadBlankTemplate('drivers')}
                  className="px-3 py-2 rounded-xl border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                  title="تنزيل نموذج إكسل فارغ لإدخال السواق"
                >
                  <FileDown className="w-4 h-4" />
                  <span>تنزيل نموذج إكسل فارغ</span>
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => driversFileRef.current?.click()}
                    className="px-3 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                    title="استيراد ملف إكسل مملوء بالمعلومات لإضافتها إلى قاعدة البيانات"
                  >
                    <Upload className="w-4 h-4" />
                    <span>استيراد إكسل مملوء بالمعلومات</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleExportDataExcel('drivers')}
                  className="px-3 py-2 rounded-xl border border-purple-500/30 bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-400 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                  title="تصدير الموقف الحالي إلى ملف إكسل"
                >
                  <Download className="w-4 h-4" />
                  <span>تصدير الموقف إكسل</span>
                </button>
                <Link href="/departments/private-transport?tab=unit_accreditation" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs transition">
                  ← عودة للوحدة
                </Link>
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
                            <button onClick={() => { globalShowConfirm('تأكيد الحذف؟', async () => { 
                              await deleteDoc(doc(db, 'private_transport_drivers', d.id)); 
                              await logActivity(profile || user, 'حذف موقف نقل أهلي', `تم حذف سائق: ${d.driverName || '-'} (مركبة: ${d.vehiclePlate || '-'})`, { department: 'شعبة متابعة النقل بالقطاع الأهلي' });
                            }); }} className="p-2 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-600 hover:text-white"><Trash2 className="w-4 h-4" /></button>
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
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-emerald-500/20 border border-emerald-500/50 flex items-center justify-center">
                  <ClipboardCheck className="w-7 h-7 text-emerald-400" />
                </div>
                <div>
                  <h2 className={`text-2xl font-black text-slate-900 dark:text-white`}>موقف اعتمادية الحوضيات</h2>
                  <p className="text-sm text-slate-400 font-bold mt-1">الموقف اليومي المختصر لاعتمادية الحوضيات وفحصها</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={reliabilityFileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImportExcelData(f, 'reliability');
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => handleDownloadBlankTemplate('reliability')}
                  className="px-3 py-2 rounded-xl border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                  title="تنزيل نموذج إكسل فارغ لإدخال اعتمادية الحوضيات"
                >
                  <FileDown className="w-4 h-4" />
                  <span>تنزيل نموذج إكسل فارغ</span>
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => reliabilityFileRef.current?.click()}
                    className="px-3 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                    title="استيراد ملف إكسل مملوء بالمعلومات لإضافتها إلى قاعدة البيانات"
                  >
                    <Upload className="w-4 h-4" />
                    <span>استيراد إكسل مملوء بالمعلومات</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleExportDataExcel('reliability')}
                  className="px-3 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                  title="تصدير الموقف الحالي إلى ملف إكسل"
                >
                  <Download className="w-4 h-4" />
                  <span>تصدير الموقف إكسل</span>
                </button>
                <Link href="/departments/private-transport?tab=unit_accreditation" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs transition">
                  ← العودة لوحدة الاعتمادية
                </Link>
                <Link href="/departments/private-transport?tab=home" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs transition">
                  الرئيسية للشعبة
                </Link>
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
                            <button onClick={() => { globalShowConfirm('تأكيد الحذف؟', async () => { 
                              await deleteDoc(doc(db, 'private_transport_tankers_daily', t.id)); 
                              await logActivity(profile || user, 'حذف موقف نقل أهلي', `تم حذف موقف حوضيات يومي لشركة: ${t.companyName || '-'} بتاريخ ${t.date || '-'}`, { department: 'شعبة متابعة النقل بالقطاع الأهلي' });
                            }); }} className="p-2 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-600 hover:text-white"><Trash2 className="w-4 h-4" /></button>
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
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-indigo-500/20 border border-indigo-500/50 flex items-center justify-center">
                  <Building2 className="w-7 h-7 text-indigo-400" />
                </div>
                <div>
                  <h2 className={`text-2xl font-black text-slate-900 dark:text-white`}>اعتمادية المحطات الأهلية</h2>
                  <p className="text-sm text-slate-400 font-bold mt-1">إدارة بيانات المحطات الأهلية والاعتمادية والرقابة</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Link href="/departments/private-transport?tab=unit_accreditation" className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs transition">
                  ← العودة لوحدة الاعتمادية
                </Link>
                <Link href="/departments/private-transport?tab=home" className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs transition">
                  الرئيسية للشعبة
                </Link>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center flex-1 space-y-6 py-10 min-h-[40vh]">
              <div className="w-24 h-24 bg-indigo-500/10 rounded-full flex items-center justify-center border border-indigo-500/30 animate-pulse shadow-[0_0_30px_rgba(99,102,241,0.2)]">
                <Building2 className="w-10 h-10 text-indigo-400" />
              </div>
              <h3 className={`text-2xl font-black text-slate-900 dark:text-white`}>اعتمادية المحطات الأهلية</h3>
              <p className="text-slate-500 font-bold max-w-md mx-auto text-center">إدارة المحطات الأهلية التابعة لشركات التوزيع ومتابعة الاعتمادية والتجهيز.</p>
            </div>
          </div>
        )}

        {activeTab === 'ban_lift' && canViewTab('private_transport_ban_lift') && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-rose-500/20 border border-rose-500/50 flex items-center justify-center">
                  <Ban className="w-7 h-7 text-rose-400" />
                </div>
                <div>
                  <h2 className={`text-2xl font-black text-slate-900 dark:text-white`}>المنع ورفع المنع</h2>
                  <p className="text-sm text-slate-400 font-bold mt-1">الموقف اليومي لحالات المنع ورفع المنع</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={banLiftFileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImportExcelData(f, 'ban_lift');
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => handleDownloadBlankTemplate('ban_lift')}
                  className="px-3 py-2 rounded-xl border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                  title="تنزيل نموذج إكسل فارغ لحالات المنع ورفع المنع"
                >
                  <FileDown className="w-4 h-4" />
                  <span>تنزيل نموذج إكسل فارغ</span>
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => banLiftFileRef.current?.click()}
                    className="px-3 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                    title="استيراد ملف إكسل مملوء بالمعلومات لإضافتها إلى قاعدة البيانات"
                  >
                    <Upload className="w-4 h-4" />
                    <span>استيراد إكسل مملوء بالمعلومات</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleExportDataExcel('ban_lift')}
                  className="px-3 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                  title="تصدير الموقف الحالي إلى ملف إكسل"
                >
                  <Download className="w-4 h-4" />
                  <span>تصدير الموقف إكسل</span>
                </button>
                <Link href="/departments/private-transport?tab=unit_bans" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs transition">
                  ← العودة لوحدة المنع
                </Link>
                <Link href="/departments/private-transport?tab=home" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs transition">
                  الرئيسية للشعبة
                </Link>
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
                            <button onClick={() => { globalShowConfirm('تأكيد الحذف؟', async () => { 
                              await deleteDoc(doc(db, 'private_transport_ban_lifts', b.id)); 
                              await logActivity(profile || user, 'حذف موقف نقل أهلي', `تم حذف موقف حظر ورفع حظر بتاريخ ${b.date || '-'}`, { department: 'شعبة متابعة النقل بالقطاع الأهلي' });
                            }); }} className="p-2 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-600 hover:text-white"><Trash2 className="w-4 h-4" /></button>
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
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-amber-500/20 border border-amber-500/50 flex items-center justify-center">
                  <AlertTriangle className="w-7 h-7 text-amber-400" />
                </div>
                <div>
                  <h2 className={`text-2xl font-black text-slate-900 dark:text-white`}>تقارير الحوادث والمعوقات</h2>
                  <p className="text-sm text-slate-400 font-bold mt-1">الموقف اليومي للحوادث والمعوقات</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={tankerReportsFileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImportExcelData(f, 'tanker_reports');
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => handleDownloadBlankTemplate('tanker_reports')}
                  className="px-3 py-2 rounded-xl border border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                  title="تنزيل نموذج إكسل فارغ لتقارير الحوادث والمعوقات"
                >
                  <FileDown className="w-4 h-4" />
                  <span>تنزيل نموذج إكسل فارغ</span>
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => tankerReportsFileRef.current?.click()}
                    className="px-3 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                    title="استيراد ملف إكسل مملوء بالمعلومات لإضافتها إلى قاعدة البيانات"
                  >
                    <Upload className="w-4 h-4" />
                    <span>استيراد إكسل مملوء بالمعلومات</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleExportDataExcel('tanker_reports')}
                  className="px-3 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                  title="تصدير الموقف الحالي إلى ملف إكسل"
                >
                  <Download className="w-4 h-4" />
                  <span>تصدير الموقف إكسل</span>
                </button>
                <Link href="/departments/private-transport?tab=unit_loading_sites" className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-amber-600 dark:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs transition">
                  ← العودة لوحدة متابعة مواقع التحميل والتفريغ
                </Link>
                <Link href="/departments/private-transport?tab=home" className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs transition">
                  الرئيسية للشعبة
                </Link>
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
                            <button onClick={() => { globalShowConfirm('تأكيد الحذف؟', async () => { 
                              await deleteDoc(doc(db, 'private_transport_tanker_reports', r.id)); 
                              await logActivity(profile || user, 'حذف موقف نقل أهلي', `تم حذف تقرير حوادث ومعوقات حوضيات بتاريخ ${r.date || '-'}`, { department: 'شعبة متابعة النقل بالقطاع الأهلي' });
                            }); }} className="p-2 rounded-lg bg-rose-500/20 text-rose-400 hover:bg-rose-600 hover:text-white"><Trash2 className="w-4 h-4" /></button>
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

        {!unauthorizedTab && activeTab === 'stationery' && canViewTab('private_transport_stationery') && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <BroadcastsComponent departmentName="شعبة متابعة النقل الأهلي" activeTab={activeTab} isAdmin={false} />
            </div>
        )}

        {!unauthorizedTab && ['incoming_mail', 'outgoing_mail', 'archive'].includes(activeTab) && (canViewTab('private_transport_incoming_mail') || canViewTab('private_transport_outgoing_mail') || canViewTab('private_transport_archive')) && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                <span className="font-bold text-sm text-slate-600 dark:text-slate-300">وحدة إدارة الأرشفة والمراسلات - النقل الأهلي</span>
                <div className="flex items-center gap-2">
                  <Link href="/departments/private-transport?tab=unit_admin" className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs transition">
                    ← العودة لوحدة الإدارة
                  </Link>
                  <Link href="/departments/private-transport?tab=home" className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs transition">
                    الرئيسية للشعبة
                  </Link>
                </div>
              </div>
              <BranchAdminArchiveHub
                departmentName="شعبة متابعة النقل الأهلي"
                theme={theme}
                title="وحدة إدارة الأرشفة والمراسلات الرسمية"
                initialSubTab={activeTab === 'outgoing_mail' ? 'outgoing' : activeTab === 'archive' ? 'archive' : 'incoming'}
              />
            </div>
        )}
        {!unauthorizedTab && ['suggestions'].includes(activeTab) && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <CentralEmployeeRecordManager activeTab={activeTab.replace('_emp', '')} onBack={() => router.push('/departments/private-transport?tab=home')} />
            </div>
        )}

        {!unauthorizedTab && ['missions', 'leaves', 'time_offs', 'attendance', 'overtime', 'work_duties', 'absences', 'sick_leaves'].includes(activeTab) && (
            <div className="rounded-3xl p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a1c13]/40 dark:border-slate-700/50">
                <CentralEmployeeRecordManager activeTab={activeTab} onBack={() => router.push('/departments/private-transport?tab=home')} />
            </div>
        )}

        
      </div>
    </DashboardLayout>
  );
}

function HomeCard(props: any) {
  return <UnifiedHomeCard {...props} />;
}

export default function PrivateTransportPage() {
  return <Suspense fallback={null}><PrivateTransportContent /></Suspense>;
}
