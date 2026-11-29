"use client";

import { isWriteLevel } from '@/lib/permissionActions';
import React, { useState, useEffect, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { 
    collection, onSnapshot, addDoc, updateDoc, deleteDoc, 
    doc, serverTimestamp, query, orderBy 
} from 'firebase/firestore';
import { 
    Truck, Radio, Cpu, Wifi, WifiOff, AlertTriangle, CheckCircle2, 
    Clock, MapPin, Gauge, Shield, ShieldCheck, ShieldAlert, Plus, 
    Trash2, Edit, Printer, Search, Filter, RefreshCw, X, ChevronDown, 
    Check, Activity, Satellite, Fuel, Database, Compass, Navigation, 
    ArrowUpRight, Zap, CheckCheck
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { logActivity } from '@/lib/activityLog';
import { emitDivisionReportBroadcast } from '@/lib/divisionBroadcasts';

// ── Default Mock / Seed Data ──
const INITIAL_TANKERS_SEED = [
    {
        tankerNumber: "54210 بغداد / حمل",
        driverName: "كرار حسين علي",
        driverPhone: "07701234567",
        product: "بنزين محسن",
        quantity: 36000,
        sourceDepot: "مستودع الكرخ النفطي",
        destination: "محطة وقود المنصور النموذجية",
        status: "in_transit",
        speed: 62,
        departureTime: "07:30",
        expectedArrival: "09:15",
        notes: "حركة نظامية ضمن المسار المحدد"
    },
    {
        tankerNumber: "89104 البصرة / حمل",
        driverName: "سعد جاسم حميد",
        driverPhone: "07802345678",
        product: "زيت الغاز (كاز)",
        quantity: 36000,
        sourceDepot: "مستودع الشعيبة النفطي",
        destination: "محطة كهرباء الرميلة الغازية",
        status: "discharging",
        speed: 0,
        departureTime: "06:00",
        expectedArrival: "08:00",
        notes: "قيد التفريغ في الخزان الميداني"
    },
    {
        tankerNumber: "31295 نينوى / حمل",
        driverName: "ياسر عمار خليل",
        driverPhone: "07719876543",
        product: "بنزين عادي",
        quantity: 30000,
        sourceDepot: "مستودع الرصافة النفطي",
        destination: "محطة وقود الموصل المركزية",
        status: "in_transit",
        speed: 74,
        departureTime: "05:15",
        expectedArrival: "11:30",
        notes: "القافلة مصحوبة بالحماية الأمنية"
    },
    {
        tankerNumber: "19402 كركوك / حمل",
        driverName: "أحمد برهان شاكر",
        driverPhone: "07723456789",
        product: "نفط أبيض",
        quantity: 36000,
        sourceDepot: "مستودع كركوك القديم",
        destination: "محطة تعبئة وقود الحويجة",
        status: "loading",
        speed: 0,
        departureTime: "08:15",
        expectedArrival: "10:00",
        notes: "اكتمال المعايرة والوزن المكتبي"
    },
    {
        tankerNumber: "77621 بابل / حمل",
        driverName: "مصطفى قاسم رضا",
        driverPhone: "07812345678",
        product: "بنزين محسن",
        quantity: 36000,
        sourceDepot: "مستودع الدورة النفطي",
        destination: "محطة وقود بابل المركزية",
        status: "completed",
        speed: 0,
        departureTime: "04:30",
        expectedArrival: "07:00",
        notes: "تم استلام الشحنة وتفريغها بنجاح"
    },
    {
        tankerNumber: "42180 الأنبار / حمل",
        driverName: "عمر فاروق مدحت",
        driverPhone: "07705544332",
        product: "زيت الغاز (كاز)",
        quantity: 36000,
        sourceDepot: "مستودع الكرخ النفطي",
        destination: "محطة وقود الفلوجة الحكومية",
        status: "delayed",
        speed: 38,
        departureTime: "06:45",
        expectedArrival: "08:30",
        notes: "تأخير بسبب صيانة الطريق السريع"
    }
];

const INITIAL_GPRS_SEED = [
    {
        vehicleNumber: "54210 بغداد / حمل",
        deviceId: "TEL-FMC130-98421",
        cellularProvider: "زين العراق 4G",
        signalStrength: 94,
        speed: 62,
        currentLocation: "طريق المرور السريع رقم 1 - مقطع اليوسفية",
        valveSealStatus: "locked",
        connectionStatus: "active",
        alertType: "normal",
        lastPingTime: "منذ 20 ثانية",
        speedLimit: 80
    },
    {
        vehicleNumber: "89104 البصرة / حمل",
        deviceId: "TEL-FMC130-98422",
        cellularProvider: "آسيا سيل 4G",
        signalStrength: 88,
        speed: 0,
        currentLocation: "محطة كهرباء الرميلة - منصة التفريغ رقم 2",
        valveSealStatus: "opened_authorized",
        connectionStatus: "active",
        alertType: "normal",
        lastPingTime: "منذ دقيقة",
        speedLimit: 80
    },
    {
        vehicleNumber: "31295 نينوى / حمل",
        deviceId: "TEL-FMC130-98423",
        cellularProvider: "كورك تليكوم 4G",
        signalStrength: 76,
        speed: 74,
        currentLocation: "طريق بغداد - تكريت الدولي (قرب سامراء)",
        valveSealStatus: "locked",
        connectionStatus: "active",
        alertType: "normal",
        lastPingTime: "منذ 40 ثانية",
        speedLimit: 80
    },
    {
        vehicleNumber: "19402 كركوك / حمل",
        deviceId: "TEL-FMC130-98424",
        cellularProvider: "آسيا سيل 4G",
        signalStrength: 92,
        speed: 0,
        currentLocation: "مستودع كركوك النفطي - حظيرة التحميل 4",
        valveSealStatus: "locked",
        connectionStatus: "active",
        alertType: "normal",
        lastPingTime: "منذ دقيقتين",
        speedLimit: 80
    },
    {
        vehicleNumber: "42180 الأنبار / حمل",
        deviceId: "TEL-FMC130-98425",
        cellularProvider: "زين العراق 3G",
        signalStrength: 52,
        speed: 88,
        currentLocation: "طريق بغداد - الرمادي السريع (كيلو 40)",
        valveSealStatus: "locked",
        connectionStatus: "alert",
        alertType: "speed_warning",
        lastPingTime: "منذ 10 ثواني",
        speedLimit: 80
    },
    {
        vehicleNumber: "68912 ديالى / حمل",
        deviceId: "TEL-FMC130-98426",
        cellularProvider: "شريحة بيانات خاصة",
        signalStrength: 0,
        speed: 0,
        currentLocation: "منطقة حمرين - فقدان إشارة البث اللاسلكي",
        valveSealStatus: "unknown",
        connectionStatus: "offline",
        alertType: "signal_lost",
        lastPingTime: "منذ 45 دقيقة",
        speedLimit: 80
    }
];

export default function ElectronicSystemsTab({ dbUser, user, theme }: any) {
    const isAdmin = dbUser?.role === 'admin' || ['department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'].includes(dbUser?.role);
    const canEdit = isAdmin || isWriteLevel(dbUser?.permissions?.logistics_follow_up) || isWriteLevel(dbUser?.permissions?.electronic_systems);

    // Sub-system Navigation: 'tankers' | 'gprs' | 'summary'
    const [subTab, setSubTab] = useState<'tankers' | 'gprs' | 'summary'>('tankers');

    // Data State
    const [tankersList, setTankersList] = useState<any[]>([]);
    const [gprsList, setGprsList] = useState<any[]>([]);
    const [isSeeding, setIsSeeding] = useState(false);

    // Filters
    const [searchQuery, setSearchQuery] = useState('');
    const [productFilter, setProductFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');
    const [gprsStatusFilter, setGprsStatusFilter] = useState('all');
    const [showOnlyAlerts, setShowOnlyAlerts] = useState(false);

    // Modals
    const [showTankerModal, setShowTankerModal] = useState(false);
    const [editingTanker, setEditingTanker] = useState<any | null>(null);
    const [tankerForm, setTankerForm] = useState({
        tankerNumber: '',
        driverName: '',
        driverPhone: '',
        product: 'بنزين محسن',
        quantity: 36000,
        sourceDepot: 'مستودع الكرخ النفطي',
        destination: '',
        status: 'in_transit',
        speed: 60,
        departureTime: '',
        expectedArrival: '',
        notes: ''
    });

    const [showGprsModal, setShowGprsModal] = useState(false);
    const [editingGprs, setEditingGprs] = useState<any | null>(null);
    const [gprsForm, setGprsForm] = useState({
        vehicleNumber: '',
        deviceId: '',
        cellularProvider: 'زين العراق 4G',
        signalStrength: 90,
        speed: 0,
        currentLocation: '',
        valveSealStatus: 'locked',
        connectionStatus: 'active',
        alertType: 'normal',
        speedLimit: 80
    });

    const [showPrintModal, setShowPrintModal] = useState(false);
    const [selectedDetailItem, setSelectedDetailItem] = useState<{ type: 'tanker' | 'gprs', data: any } | null>(null);

    // ── 1. Real-time Firebase Sync (قراءة فقط: لا كتابة بيانات افتراضية تلقائية عند التحميل) ──
    useEffect(() => {
        const unsubTankers = onSnapshot(collection(db, 'logistics_tankers_systems'), (snap) => {
            setTankersList(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        }, (err) => console.warn('tankers systems listener:', err?.message));

        const unsubGprs = onSnapshot(collection(db, 'logistics_gprs_tracking'), (snap) => {
            setGprsList(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        }, (err) => console.warn('gprs listener:', err?.message));

        return () => {
            unsubTankers();
            unsubGprs();
        };
    }, []);

    // ── Helper: Product Style ──
    const getProductBadge = (product: string) => {
        switch (product) {
            case 'بنزين محسن':
                return { label: product, badge: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 font-black' };
            case 'بنزين عادي':
                return { label: product, badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-black' };
            case 'زيت الغاز (كاز)':
            case 'زيت الغاز':
                return { label: product, badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 font-black' };
            case 'نفط أبيض':
                return { label: product, badge: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30 font-black' };
            default:
                return { label: product || 'منتوج نفطي', badge: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border border-slate-500/30 font-black' };
        }
    };

    // ── Helper: Tanker Status Style ──
    const getTankerStatusInfo = (status: string) => {
        switch (status) {
            case 'in_transit':
                return { label: 'في مسار الرحلة', icon: '🚚', color: 'cyan', badge: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30' };
            case 'discharging':
                return { label: 'قيد التفريغ بالمحطة', icon: '⛽', color: 'amber', badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30' };
            case 'loading':
                return { label: 'قيد التحميل بالمستودع', icon: '📦', color: 'indigo', badge: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30' };
            case 'completed':
                return { label: 'مكتملة ومفرغة', icon: '✅', color: 'emerald', badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' };
            case 'delayed':
                return { label: 'تأخير في المسار', icon: '⚠️', color: 'rose', badge: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30' };
            default:
                return { label: 'مسجلة', icon: '📋', color: 'slate', badge: 'bg-slate-500/15 text-slate-600 border-slate-500/30' };
        }
    };

    // ── Helper: GPRS Connection & Alert Style ──
    const getGprsStatusInfo = (item: any) => {
        if (item.alertType === 'speed_warning') {
            return { label: 'تجاوز السرعة المقررة', badge: 'bg-rose-600 text-white animate-pulse shadow-md', isAlert: true };
        }
        if (item.alertType === 'signal_lost' || item.connectionStatus === 'offline') {
            return { label: 'فقدان إشارة GPRS', badge: 'bg-slate-600 text-white font-black', isAlert: true };
        }
        if (item.connectionStatus === 'alert') {
            return { label: 'تنبيه أمني مفعل', badge: 'bg-amber-500 text-slate-900 font-black animate-pulse', isAlert: true };
        }
        return { label: 'بث حي مستقر', badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-black', isAlert: false };
    };

    // ── Filtered Tankers ──
    const filteredTankers = useMemo(() => {
        return tankersList.filter(t => {
            if (productFilter !== 'all' && !t.product?.includes(productFilter)) return false;
            if (statusFilter !== 'all' && t.status !== statusFilter) return false;
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase().trim();
                const num = (t.tankerNumber || '').toLowerCase();
                const driver = (t.driverName || '').toLowerCase();
                const from = (t.sourceDepot || '').toLowerCase();
                const to = (t.destination || '').toLowerCase();
                if (!num.includes(q) && !driver.includes(q) && !from.includes(q) && !to.includes(q)) return false;
            }
            return true;
        });
    }, [tankersList, productFilter, statusFilter, searchQuery]);

    // ── Filtered GPRS Devices ──
    const filteredGprs = useMemo(() => {
        return gprsList.filter(g => {
            if (gprsStatusFilter === 'active' && g.connectionStatus !== 'active') return false;
            if (gprsStatusFilter === 'offline' && g.connectionStatus !== 'offline') return false;
            if (gprsStatusFilter === 'alert' && g.connectionStatus !== 'alert' && g.alertType === 'normal') return false;
            if (showOnlyAlerts && g.alertType === 'normal') return false;
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase().trim();
                const num = (g.vehicleNumber || '').toLowerCase();
                const imei = (g.deviceId || '').toLowerCase();
                const loc = (g.currentLocation || '').toLowerCase();
                if (!num.includes(q) && !imei.includes(q) && !loc.includes(q)) return false;
            }
            return true;
        });
    }, [gprsList, gprsStatusFilter, showOnlyAlerts, searchQuery]);

    // ── Statistics Summary ──
    const stats = useMemo(() => {
        const totalTankers = tankersList.length;
        const inTransitTankers = tankersList.filter(t => t.status === 'in_transit').length;
        const completedTankers = tankersList.filter(t => t.status === 'completed').length;
        const totalLiters = tankersList.reduce((acc, t) => acc + (Number(t.quantity) || 0), 0);

        const totalGprs = gprsList.length;
        const onlineGprs = gprsList.filter(g => g.connectionStatus === 'active').length;
        const alertGprs = gprsList.filter(g => g.alertType !== 'normal').length;
        const avgSignal = totalGprs > 0 ? Math.round(gprsList.reduce((acc, g) => acc + (Number(g.signalStrength) || 0), 0) / totalGprs) : 0;

        return { totalTankers, inTransitTankers, completedTankers, totalLiters, totalGprs, onlineGprs, alertGprs, avgSignal };
    }, [tankersList, gprsList]);

    // ── Save Tanker Form ──
    const handleSaveTanker = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingTanker) {
                await updateDoc(doc(db, 'logistics_tankers_systems', editingTanker.id), {
                    ...tankerForm,
                    updatedAt: serverTimestamp(),
                    updatedBy: user?.displayName || user?.name || 'موظف اللوجستية'
                });
                globalShowAlert('تم تحديث بيانات رحلة الحوضية بنجاح!', 'success');
            } else {
                await addDoc(collection(db, 'logistics_tankers_systems'), {
                    ...tankerForm,
                    timestamp: serverTimestamp(),
                    createdAt: new Date().toISOString(),
                    createdBy: user?.displayName || user?.name || 'موظف اللوجستية'
                });
                await logActivity(user, 'تسجيل رحلة حوضية', `تم تسجيل حركة حوضية جديدة برقم: ${tankerForm.tankerNumber}`);
                globalShowAlert('تم تسجيل رحلة الحوضية الجديدة بنجاح!', 'success');
            }
            void emitDivisionReportBroadcast({
                divisionKey: 'logistics',
                reportKey: 'electronic_systems',
                reportTitle: 'وحدة المتابعة التقنية للأنظمة',
                tab: 'electronic_systems',
                targetUrl: '/departments/logistics?tab=electronic_systems',
                extraPermKeys: ['electronic_systems', 'logistics_follow_up'],
                actorName: String(user?.displayName || user?.name || 'موظف اللوجستية'),
                actorUid: String(user?.uid || ''),
            });
            setShowTankerModal(false);
            setEditingTanker(null);
        } catch (error) {
            console.error("Error saving tanker:", error);
            globalShowAlert('حدث خطأ أثناء حفظ البيانات');
        }
    };

    // ── Save GPRS Form ──
    const handleSaveGprs = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            if (editingGprs) {
                await updateDoc(doc(db, 'logistics_gprs_tracking', editingGprs.id), {
                    ...gprsForm,
                    lastPingTime: 'الآن',
                    updatedAt: serverTimestamp()
                });
                globalShowAlert('تم تحديث بيانات جهاز التعقب GPRS بنجاح!', 'success');
            } else {
                await addDoc(collection(db, 'logistics_gprs_tracking'), {
                    ...gprsForm,
                    lastPingTime: 'الآن',
                    timestamp: serverTimestamp(),
                    createdAt: new Date().toISOString()
                });
                await logActivity(user, 'تسجيل جهاز GPRS', `تم إضافة جهاز تعقب للمركبة: ${gprsForm.vehicleNumber}`);
                globalShowAlert('تم ربط وإضافة جهاز التعقب GPRS بنجاح!', 'success');
            }
            void emitDivisionReportBroadcast({
                divisionKey: 'logistics',
                reportKey: 'electronic_systems',
                reportTitle: 'أجهزة التعقب (GPRS) — المتابعة التقنية',
                tab: 'electronic_systems',
                targetUrl: '/departments/logistics?tab=electronic_systems',
                extraPermKeys: ['electronic_systems', 'logistics_follow_up'],
                actorName: String(user?.displayName || user?.name || 'موظف اللوجستية'),
                actorUid: String(user?.uid || ''),
            });
            setShowGprsModal(false);
            setEditingGprs(null);
        } catch (error) {
            console.error("Error saving GPRS:", error);
            globalShowAlert('حدث خطأ أثناء حفظ الجهاز');
        }
    };

    const handleDeleteTanker = (id: string) => {
        globalShowConfirm('هل أنت متأكد من حذف هذا السجل نهائياً؟', async () => {
            try {
                await deleteDoc(doc(db, 'logistics_tankers_systems', id));
                globalShowAlert('تم حذف السجل بنجاح');
            } catch (err) {
                console.error(err);
            }
        });
    };

    const handleDeleteGprs = (id: string) => {
        globalShowConfirm('هل أنت متأكد من حذف جهاز التعقب من المنظومة؟', async () => {
            try {
                await deleteDoc(doc(db, 'logistics_gprs_tracking', id));
                globalShowAlert('تم حذف الجهاز بنجاح');
            } catch (err) {
                console.error(err);
            }
        });
    };

    return (
        <div className="space-y-6">
            {/* ── TOP HERO BANNER (Vibrant High-Tech Telemetry Theme) ── */}
            <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 bg-gradient-to-br from-cyan-950/80 via-[#0e251a] to-[#07120d] border border-cyan-500/30 shadow-2xl text-white">
                <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none -translate-y-1/2 translate-x-1/2"></div>
                <div className="absolute bottom-0 left-0 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl pointer-events-none translate-y-1/2 -translate-x-1/2"></div>

                <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="space-y-2">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-400 flex items-center justify-center shadow-lg shadow-cyan-500/20">
                                <Radio className="w-6 h-6 animate-pulse" />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">وحدة المتابعة التقنية للأنظمة والبرامج</h2>
                                    <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 animate-pulse">
                                        بث GPRS حي
                                    </span>
                                </div>
                                <p className="text-xs sm:text-sm text-cyan-200/80 font-bold">
                                    المراقبة والسيطرة الإلكترونية على حركة أسطول الحوضيات النفطية وأجهزة التعقب اللحظي (GPRS / GPS)
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="px-3 py-1.5 rounded-xl bg-cyan-900/40 border border-cyan-500/30 text-xs font-bold text-cyan-300 flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></span>
                            <span>الخادم المركزي: متصل ومستقر</span>
                        </div>

                        <button 
                            onClick={() => setShowPrintModal(true)} 
                            className="px-4 py-2 bg-slate-800/80 hover:bg-slate-700/80 text-white rounded-xl text-xs font-black border border-slate-700 flex items-center gap-1.5 transition-all shadow-md"
                        >
                            <Printer className="w-4 h-4 text-cyan-400"/>
                            <span>طباعة الموقف التقني</span>
                        </button>
                    </div>
                </div>

                {/* KPI Metrics Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mt-6 pt-6 border-t border-cyan-500/20">
                    <div className="bg-cyan-950/40 border border-cyan-500/20 rounded-2xl p-3.5">
                        <span className="text-[11px] font-bold text-cyan-300/80 block">إجمالي أسطول الحوضيات</span>
                        <div className="text-2xl font-black text-white mt-1 flex items-center justify-between">
                            <span>{stats.totalTankers}</span>
                            <Truck className="w-5 h-5 text-cyan-400 opacity-70" />
                        </div>
                        <span className="text-[10px] text-cyan-400/80 font-bold">{stats.inTransitTankers} حوضية في مسار الطريق الآن</span>
                    </div>

                    <div className="bg-cyan-950/40 border border-cyan-500/20 rounded-2xl p-3.5">
                        <span className="text-[11px] font-bold text-cyan-300/80 block">أجهزة GPRS النشطة</span>
                        <div className="text-2xl font-black text-white mt-1 flex items-center justify-between">
                            <span>{stats.onlineGprs} / {stats.totalGprs}</span>
                            <Satellite className="w-5 h-5 text-emerald-400 opacity-70" />
                        </div>
                        <span className="text-[10px] text-emerald-400/80 font-bold">نسبة التغطية: {stats.totalGprs > 0 ? Math.round((stats.onlineGprs / stats.totalGprs) * 100) : 100}%</span>
                    </div>

                    <div className="bg-cyan-950/40 border border-cyan-500/20 rounded-2xl p-3.5">
                        <span className="text-[11px] font-bold text-cyan-300/80 block">متوسط كفاءة الإشارة</span>
                        <div className="text-2xl font-black text-white mt-1 flex items-center justify-between">
                            <span>{stats.avgSignal}%</span>
                            <Wifi className="w-5 h-5 text-blue-400 opacity-70" />
                        </div>
                        <span className="text-[10px] text-blue-300/80 font-bold">بث لحظي عالي الاستقرار</span>
                    </div>

                    <div className="bg-cyan-950/40 border border-cyan-500/20 rounded-2xl p-3.5">
                        <span className="text-[11px] font-bold text-cyan-300/80 block">تنبيهات السرعة والمسار</span>
                        <div className="text-2xl font-black text-white mt-1 flex items-center justify-between">
                            <span className={stats.alertGprs > 0 ? "text-amber-400" : "text-white"}>{stats.alertGprs}</span>
                            <AlertTriangle className={`w-5 h-5 ${stats.alertGprs > 0 ? 'text-amber-400 animate-bounce' : 'text-slate-400 opacity-70'}`} />
                        </div>
                        <span className="text-[10px] text-amber-300/80 font-bold">متابعة فورية على الخارطة</span>
                    </div>
                </div>
            </div>

            {/* ── SUB-SYSTEM TABS (نظام متابعة الحوضيات | نظام تعقب المركبات GPRS) ── */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setSubTab('tankers')}
                        className={`px-5 py-2.5 rounded-2xl font-black text-sm flex items-center gap-2 transition-all ${
                            subTab === 'tankers'
                                ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-lg shadow-cyan-500/25 scale-[1.02]'
                                : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                        }`}
                    >
                        <Truck className="w-4 h-4"/>
                        <span>نظام متابعة الحوضيات</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full ${subTab === 'tankers' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'}`}>
                            {tankersList.length}
                        </span>
                    </button>

                    <button
                        onClick={() => setSubTab('gprs')}
                        className={`px-5 py-2.5 rounded-2xl font-black text-sm flex items-center gap-2 transition-all ${
                            subTab === 'gprs'
                                ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-500/25 scale-[1.02]'
                                : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                        }`}
                    >
                        <Satellite className="w-4 h-4"/>
                        <span>نظام تعقب المركبات (GPRS / GPS)</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full ${subTab === 'gprs' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'}`}>
                            {gprsList.length}
                        </span>
                    </button>

                    <button
                        onClick={() => setSubTab('summary')}
                        className={`px-5 py-2.5 rounded-2xl font-black text-sm flex items-center gap-2 transition-all ${
                            subTab === 'summary'
                                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-500/25 scale-[1.02]'
                                : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                        }`}
                    >
                        <Activity className="w-4 h-4"/>
                        <span>الموقف الفني والتحليلي المجمع</span>
                    </button>
                </div>

                {canEdit && (
                    <div>
                        {subTab === 'tankers' && (
                            <button
                                onClick={() => {
                                    setEditingTanker(null);
                                    setTankerForm({
                                        tankerNumber: '',
                                        driverName: '',
                                        driverPhone: '',
                                        product: 'بنزين محسن',
                                        quantity: 36000,
                                        sourceDepot: 'مستودع الكرخ النفطي',
                                        destination: '',
                                        status: 'in_transit',
                                        speed: 60,
                                        departureTime: new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }),
                                        expectedArrival: '',
                                        notes: ''
                                    });
                                    setShowTankerModal(true);
                                }}
                                className="px-4 py-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md shadow-cyan-500/20"
                            >
                                <Plus className="w-4 h-4"/>
                                <span>تسجيل رحلة حوضية جديدة</span>
                            </button>
                        )}

                        {subTab === 'gprs' && (
                            <button
                                onClick={() => {
                                    setEditingGprs(null);
                                    setGprsForm({
                                        vehicleNumber: '',
                                        deviceId: `TEL-FMC130-${Math.floor(10000 + Math.random() * 90000)}`,
                                        cellularProvider: 'زين العراق 4G',
                                        signalStrength: 92,
                                        speed: 0,
                                        currentLocation: 'طريق المرور السريع',
                                        valveSealStatus: 'locked',
                                        connectionStatus: 'active',
                                        alertType: 'normal',
                                        speedLimit: 80
                                    });
                                    setShowGprsModal(true);
                                }}
                                className="px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md shadow-purple-500/20"
                            >
                                <Plus className="w-4 h-4"/>
                                <span>إضافة جهاز تعقب GPRS</span>
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* ── SYSTEM 1: TANKERS MOVEMENT TAB ── */}
            {subTab === 'tankers' && (
                <div className="space-y-4">
                    {/* Filters Bar */}
                    <div className="bg-white/70 dark:bg-[#0a1c13]/80 backdrop-blur-md p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-center gap-3">
                        <div className="relative flex-1 w-full">
                            <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400"/>
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="بحث برقم الحوضية، اسم السائق، المستودع، أو المحطة المستلمة..."
                                className="w-full h-10 pr-10 pl-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
                            />
                        </div>

                        {/* Product Filter */}
                        <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
                            {[
                                { id: 'all', label: 'كافة المنتجات' },
                                { id: 'محسن', label: 'بنزين محسن' },
                                { id: 'عادي', label: 'بنزين عادي' },
                                { id: 'غاز', label: 'زيت الغاز' },
                                { id: 'نفط', label: 'نفط أبيض' }
                            ].map(p => (
                                <button
                                    key={p.id}
                                    onClick={() => setProductFilter(p.id)}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                                        productFilter === p.id
                                            ? 'bg-cyan-600 text-white font-black shadow-sm'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                                    }`}
                                >
                                    {p.label}
                                </button>
                            ))}
                        </div>

                        {/* Status Filter */}
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 w-full md:w-auto cursor-pointer"
                        >
                            <option value="all">كافة الحالات</option>
                            <option value="in_transit">في مسار الرحلة</option>
                            <option value="loading">قيد التحميل</option>
                            <option value="discharging">قيد التفريغ</option>
                            <option value="completed">مكتملة ومفرغة</option>
                            <option value="delayed">تأخير في المسار</option>
                        </select>
                    </div>

                    {/* Tankers Table / Cards */}
                    <div className="bg-white/80 dark:bg-[#0a1c13]/80 backdrop-blur-md rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-right text-xs">
                                <thead>
                                    <tr className="bg-slate-50/80 dark:bg-slate-900/80 text-slate-500 dark:text-slate-400 font-black border-b border-slate-200 dark:border-slate-800">
                                        <th className="p-4 w-12 text-center">#</th>
                                        <th className="p-4 w-40">رقم الحوضية</th>
                                        <th className="p-4 w-44">السائق والاتصال</th>
                                        <th className="p-4 w-36">المنتوج والكمية</th>
                                        <th className="p-4">مسار الرحلة (المستودع ⬅️ المحطة)</th>
                                        <th className="p-4 w-28 text-center">التوقيت (انطلاق/وصول)</th>
                                        <th className="p-4 w-36 text-center">حالة الحركة</th>
                                        <th className="p-4 w-24 text-center">الإجراءات</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-bold text-slate-700 dark:text-slate-300">
                                    {filteredTankers.length === 0 ? (
                                        <tr>
                                            <td colSpan={8} className="p-12 text-center text-slate-400">
                                                لا توجد حوضيات مسجلة مطابقة للبحث
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredTankers.map((t, idx) => {
                                            const statusInfo = getTankerStatusInfo(t.status);
                                            const productInfo = getProductBadge(t.product);
                                            return (
                                                <tr key={t.id || idx} className="hover:bg-cyan-50/40 dark:hover:bg-cyan-950/20 transition-colors">
                                                    <td className="p-4 text-center text-slate-400">{idx + 1}</td>
                                                    <td className="p-4">
                                                        <div className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                                                            <Truck className="w-4 h-4 text-cyan-500 shrink-0" />
                                                            <span>{t.tankerNumber}</span>
                                                        </div>
                                                        {t.speed > 0 ? (
                                                            <span className="text-[10px] text-emerald-500 font-black flex items-center gap-1 mt-0.5">
                                                                <Gauge className="w-3 h-3"/> السرعة: {t.speed} كم/س
                                                            </span>
                                                        ) : (
                                                            <span className="text-[10px] text-slate-400 mt-0.5 block">متوقفة بالموقع</span>
                                                        )}
                                                    </td>
                                                    <td className="p-4">
                                                        <div className="font-black text-slate-900 dark:text-white">{t.driverName}</div>
                                                        <span className="text-[10px] text-slate-400 block mt-0.5 font-mono">{t.driverPhone || '-'}</span>
                                                    </td>
                                                    <td className="p-4">
                                                        <span className={`text-[10px] px-2 py-0.5 rounded-full inline-block ${productInfo.badge}`}>
                                                            {productInfo.label}
                                                        </span>
                                                        <div className="text-[11px] font-black text-slate-900 dark:text-white mt-1">
                                                            {Number(t.quantity || 0).toLocaleString()} لتر
                                                        </div>
                                                    </td>
                                                    <td className="p-4">
                                                        <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 dark:text-slate-200">
                                                            <span className="text-slate-500">{t.sourceDepot}</span>
                                                            <ArrowUpRight className="w-3.5 h-3.5 text-cyan-500 rotate-90 shrink-0" />
                                                            <span className="text-cyan-600 dark:text-cyan-400">{t.destination}</span>
                                                        </div>
                                                        {t.notes && (
                                                            <span className="text-[10px] text-slate-400 font-normal block mt-1 line-clamp-1">{t.notes}</span>
                                                        )}
                                                    </td>
                                                    <td className="p-4 text-center">
                                                        <div className="text-[11px] font-mono text-slate-700 dark:text-slate-300">
                                                            {t.departureTime || '--:--'} ⬅️ {t.expectedArrival || '--:--'}
                                                        </div>
                                                    </td>
                                                    <td className="p-4 text-center">
                                                        <span className={`text-[10px] font-black px-2.5 py-1 rounded-full inline-flex items-center gap-1 border ${statusInfo.badge}`}>
                                                            <span>{statusInfo.icon}</span>
                                                            <span>{statusInfo.label}</span>
                                                        </span>
                                                    </td>
                                                    <td className="p-4 text-center">
                                                        <div className="flex items-center justify-center gap-1.5">
                                                            {canEdit && (
                                                                <>
                                                                    <button
                                                                        onClick={() => {
                                                                            setEditingTanker(t);
                                                                            setTankerForm({
                                                                                tankerNumber: t.tankerNumber || '',
                                                                                driverName: t.driverName || '',
                                                                                driverPhone: t.driverPhone || '',
                                                                                product: t.product || 'بنزين محسن',
                                                                                quantity: t.quantity || 36000,
                                                                                sourceDepot: t.sourceDepot || '',
                                                                                destination: t.destination || '',
                                                                                status: t.status || 'in_transit',
                                                                                speed: t.speed || 60,
                                                                                departureTime: t.departureTime || '',
                                                                                expectedArrival: t.expectedArrival || '',
                                                                                notes: t.notes || ''
                                                                            });
                                                                            setShowTankerModal(true);
                                                                        }}
                                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                                                        title="تعديل وتحديث الحالة"
                                                                    >
                                                                        <Edit className="w-4 h-4"/>
                                                                    </button>

                                                                    <button
                                                                        onClick={() => handleDeleteTanker(t.id)}
                                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                                                        title="حذف"
                                                                    >
                                                                        <Trash2 className="w-4 h-4"/>
                                                                    </button>
                                                                </>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* ── SYSTEM 2: GPRS / GPS TELEMETRY TAB ── */}
            {subTab === 'gprs' && (
                <div className="space-y-4">
                    {/* GPRS Controls Bar */}
                    <div className="bg-white/70 dark:bg-[#0a1c13]/80 backdrop-blur-md p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-center gap-3">
                        <div className="relative flex-1 w-full">
                            <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400"/>
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="بحث برقم المركبة، كود الجهاز IMEI، أو موقع البث الحالي..."
                                className="w-full h-10 pr-10 pl-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500"
                            />
                        </div>

                        {/* Connection Status Buttons */}
                        <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
                            {[
                                { id: 'all', label: 'كافة الأجهزة' },
                                { id: 'active', label: 'بث حي نشط' },
                                { id: 'alert', label: 'تنبيهات أمنية' },
                                { id: 'offline', label: 'منقطعة الإشارة' }
                            ].map(st => (
                                <button
                                    key={st.id}
                                    onClick={() => setGprsStatusFilter(st.id)}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                                        gprsStatusFilter === st.id
                                            ? 'bg-purple-600 text-white font-black shadow-sm'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                                    }`}
                                >
                                    {st.label}
                                </button>
                            ))}
                        </div>

                        {/* Alerts Only Toggle */}
                        <button
                            onClick={() => setShowOnlyAlerts(!showOnlyAlerts)}
                            className={`px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all whitespace-nowrap border ${
                                showOnlyAlerts
                                    ? 'bg-amber-500 text-slate-900 border-amber-500 shadow-md animate-pulse'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-200'
                            }`}
                        >
                            <AlertTriangle className="w-3.5 h-3.5"/>
                            <span>تنبيهات فقط</span>
                        </button>
                    </div>

                    {/* GPRS Cards Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredGprs.length === 0 ? (
                            <div className="col-span-full py-12 text-center text-slate-400 bg-white/40 dark:bg-[#0a1c13]/40 rounded-3xl border border-dashed border-slate-300 dark:border-slate-800">
                                لا توجد أجهزة GPRS مسجلة مطابقة لمعايير البحث
                            </div>
                        ) : (
                            filteredGprs.map((g) => {
                                const statusInfo = getGprsStatusInfo(g);
                                return (
                                    <div
                                        key={g.id}
                                        className="bg-white/80 dark:bg-[#0a1c13]/80 backdrop-blur-md p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-xl hover:border-purple-500/40 transition-all duration-200 relative overflow-hidden flex flex-col justify-between"
                                    >
                                        {/* Status Top Strip */}
                                        <div className="flex items-start justify-between gap-2 mb-3">
                                            <div className="flex items-center gap-2">
                                                <div className="w-10 h-10 rounded-2xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center font-black">
                                                    <Satellite className="w-5 h-5"/>
                                                </div>
                                                <div>
                                                    <h4 className="font-black text-slate-900 dark:text-white text-sm">{g.vehicleNumber}</h4>
                                                    <span className="text-[10px] text-slate-400 font-mono block">{g.deviceId}</span>
                                                </div>
                                            </div>

                                            <span className={`text-[10px] px-2.5 py-1 rounded-full font-black ${statusInfo.badge}`}>
                                                {statusInfo.label}
                                            </span>
                                        </div>

                                        {/* Telemetry Metrics */}
                                        <div className="space-y-2.5 py-3 border-y border-slate-100 dark:border-slate-800/80 text-xs font-bold text-slate-700 dark:text-slate-300">
                                            {/* Location Waypoint */}
                                            <div className="flex items-start gap-2 bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                                                <MapPin className="w-4 h-4 text-purple-500 shrink-0 mt-0.5" />
                                                <span className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                                                    {g.currentLocation || 'طريق المرور العام'}
                                                </span>
                                            </div>

                                            {/* Signal & Speed row */}
                                            <div className="grid grid-cols-2 gap-2 text-xs">
                                                <div className="bg-slate-50 dark:bg-slate-900/40 p-2 rounded-xl">
                                                    <span className="text-[10px] text-slate-400 block font-bold">إشارة الشبكة ({g.cellularProvider})</span>
                                                    <div className="flex items-center gap-1.5 mt-0.5">
                                                        {g.signalStrength > 0 ? (
                                                            <Wifi className="w-3.5 h-3.5 text-emerald-500" />
                                                        ) : (
                                                            <WifiOff className="w-3.5 h-3.5 text-rose-500" />
                                                        )}
                                                        <span className="font-black text-slate-900 dark:text-white">{g.signalStrength}%</span>
                                                    </div>
                                                </div>

                                                <div className="bg-slate-50 dark:bg-slate-900/40 p-2 rounded-xl">
                                                    <span className="text-[10px] text-slate-400 block font-bold">السرعة اللحظية</span>
                                                    <div className="flex items-center gap-1.5 mt-0.5">
                                                        <Gauge className={`w-3.5 h-3.5 ${g.speed > (g.speedLimit || 80) ? 'text-rose-500' : 'text-cyan-500'}`} />
                                                        <span className={`font-black ${g.speed > (g.speedLimit || 80) ? 'text-rose-500 animate-pulse' : 'text-slate-900 dark:text-white'}`}>
                                                            {g.speed} كم/س
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Electronic Valve Seal Status */}
                                            <div className="flex items-center justify-between text-[11px] pt-1">
                                                <span className="text-slate-400 flex items-center gap-1">
                                                    <ShieldCheck className="w-3.5 h-3.5 text-slate-400"/> الصمام الإلكتروني:
                                                </span>
                                                {g.valveSealStatus === 'locked' ? (
                                                    <span className="text-emerald-500 font-black flex items-center gap-1">
                                                        <span>مغلق ومؤمن</span>
                                                    </span>
                                                ) : g.valveSealStatus === 'opened_authorized' ? (
                                                    <span className="text-amber-500 font-black">فتح تفريغ مصرح به</span>
                                                ) : (
                                                    <span className="text-slate-400 font-bold">غير متوفر</span>
                                                )}
                                            </div>
                                        </div>

                                        {/* Footer & Actions */}
                                        <div className="flex items-center justify-between pt-3 text-[10px] text-slate-400 font-bold">
                                            <span className="flex items-center gap-1">
                                                <Clock className="w-3 h-3"/> آخر نبضة: {g.lastPingTime || 'الآن'}
                                            </span>

                                            {canEdit && (
                                                <div className="flex items-center gap-1">
                                                    <button
                                                        onClick={() => {
                                                            setEditingGprs(g);
                                                            setGprsForm({
                                                                vehicleNumber: g.vehicleNumber || '',
                                                                deviceId: g.deviceId || '',
                                                                cellularProvider: g.cellularProvider || 'زين العراق 4G',
                                                                signalStrength: g.signalStrength || 90,
                                                                speed: g.speed || 0,
                                                                currentLocation: g.currentLocation || '',
                                                                valveSealStatus: g.valveSealStatus || 'locked',
                                                                connectionStatus: g.connectionStatus || 'active',
                                                                alertType: g.alertType || 'normal',
                                                                speedLimit: g.speedLimit || 80
                                                            });
                                                            setShowGprsModal(true);
                                                        }}
                                                        className="p-1 rounded text-slate-400 hover:text-purple-500 transition-colors"
                                                        title="تعديل"
                                                    >
                                                        <Edit className="w-3.5 h-3.5"/>
                                                    </button>

                                                    <button
                                                        onClick={() => handleDeleteGprs(g.id)}
                                                        className="p-1 rounded text-slate-400 hover:text-rose-500 transition-colors"
                                                        title="حذف"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5"/>
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            )}

            {/* ── SYSTEM 3: CONSOLIDATED SUMMARY & ANALYTICS ── */}
            {subTab === 'summary' && (
                <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Tankers Movement Distribution */}
                        <div className="bg-white/80 dark:bg-[#0a1c13]/80 backdrop-blur-md p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                            <h4 className="font-black text-slate-900 dark:text-white text-base flex items-center gap-2">
                                <Truck className="w-5 h-5 text-cyan-500"/>
                                <span>توزيع حركة الحوضيات حسب الحالة الفنية</span>
                            </h4>

                            <div className="space-y-3">
                                {[
                                    { label: 'في مسار الرحلة (En Route)', count: stats.inTransitTankers, color: 'bg-cyan-500', percent: stats.totalTankers > 0 ? Math.round((stats.inTransitTankers / stats.totalTankers) * 100) : 0 },
                                    { label: 'قيد التفريغ بالمحطات (Discharging)', count: tankersList.filter(t => t.status === 'discharging').length, color: 'bg-amber-500', percent: stats.totalTankers > 0 ? Math.round((tankersList.filter(t => t.status === 'discharging').length / stats.totalTankers) * 100) : 0 },
                                    { label: 'قيد التحميل بالمستودعات (Loading)', count: tankersList.filter(t => t.status === 'loading').length, color: 'bg-indigo-500', percent: stats.totalTankers > 0 ? Math.round((tankersList.filter(t => t.status === 'loading').length / stats.totalTankers) * 100) : 0 },
                                    { label: 'مكتملة ومفرغة (Completed)', count: stats.completedTankers, color: 'bg-emerald-500', percent: stats.totalTankers > 0 ? Math.round((stats.completedTankers / stats.totalTankers) * 100) : 0 },
                                    { label: 'متأخرة عن الوقت المقدر (Delayed)', count: tankersList.filter(t => t.status === 'delayed').length, color: 'bg-rose-500', percent: stats.totalTankers > 0 ? Math.round((tankersList.filter(t => t.status === 'delayed').length / stats.totalTankers) * 100) : 0 }
                                ].map((row, i) => (
                                    <div key={i} className="space-y-1">
                                        <div className="flex justify-between text-xs font-bold">
                                            <span className="text-slate-700 dark:text-slate-300">{row.label}</span>
                                            <span className="font-mono text-slate-900 dark:text-white font-black">{row.count} حوضية ({row.percent}%)</span>
                                        </div>
                                        <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                            <div className={`h-full rounded-full ${row.color}`} style={{ width: `${row.percent}%` }}></div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* GPRS Device Health & Coverage */}
                        <div className="bg-white/80 dark:bg-[#0a1c13]/80 backdrop-blur-md p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                            <h4 className="font-black text-slate-900 dark:text-white text-base flex items-center gap-2">
                                <Satellite className="w-5 h-5 text-purple-500"/>
                                <span>مؤشرات كفاءة وتغطية منظومة GPRS</span>
                            </h4>

                            <div className="space-y-3">
                                {[
                                    { label: 'أجهزة متصلة وتبث نبضات حية (Active Telemetry)', count: stats.onlineGprs, color: 'bg-emerald-500', percent: stats.totalGprs > 0 ? Math.round((stats.onlineGprs / stats.totalGprs) * 100) : 0 },
                                    { label: 'أجهزة تنبيه أمني وتجاوز سرعة (Active Alerts)', count: stats.alertGprs, color: 'bg-amber-500', percent: stats.totalGprs > 0 ? Math.round((stats.alertGprs / stats.totalGprs) * 100) : 0 },
                                    { label: 'أجهزة خارج التغطية أو منقطعة (Offline / Lost)', count: gprsList.filter(g => g.connectionStatus === 'offline').length, color: 'bg-rose-500', percent: stats.totalGprs > 0 ? Math.round((gprsList.filter(g => g.connectionStatus === 'offline').length / stats.totalGprs) * 100) : 0 }
                                ].map((row, i) => (
                                    <div key={i} className="space-y-1">
                                        <div className="flex justify-between text-xs font-bold">
                                            <span className="text-slate-700 dark:text-slate-300">{row.label}</span>
                                            <span className="font-mono text-slate-900 dark:text-white font-black">{row.count} جهاز ({row.percent}%)</span>
                                        </div>
                                        <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                            <div className={`h-full rounded-full ${row.color}`} style={{ width: `${row.percent}%` }}></div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className="p-3.5 rounded-2xl bg-purple-50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-800/40 text-xs font-bold text-slate-700 dark:text-slate-300 leading-relaxed">
                                <p className="flex items-center gap-1.5 text-purple-700 dark:text-purple-300 font-black mb-1">
                                    <ShieldCheck className="w-4 h-4"/> تقرير سلامة الصمامات الإلكترونية:
                                </p>
                                <span>جميع الصمامات الإلكترونية للأحواض في وضع الإقفال التام باستثناء الحوضيات المصرح لها بالتفريغ في المحطات.</span>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ── MODAL: ADD / EDIT TANKER MOVEMENT ── */}
            {showTankerModal && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-in fade-in">
                    <form onSubmit={handleSaveTanker} className="w-full max-w-xl bg-white dark:bg-[#0a1c13] rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
                            <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                                <Truck className="w-5 h-5 text-cyan-500" />
                                <span>{editingTanker ? 'تعديل بيانات حركة الحوضية' : 'تسجيل حركة حوضية جديدة'}</span>
                            </h3>
                            <button type="button" onClick={() => setShowTankerModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">رقم الحوضية والمحافظة:</label>
                                <input
                                    required
                                    type="text"
                                    value={tankerForm.tankerNumber}
                                    onChange={(e) => setTankerForm({ ...tankerForm, tankerNumber: e.target.value })}
                                    placeholder="مثال: 54210 بغداد / حمل"
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
                                />
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">اسم السائق:</label>
                                <input
                                    required
                                    type="text"
                                    value={tankerForm.driverName}
                                    onChange={(e) => setTankerForm({ ...tankerForm, driverName: e.target.value })}
                                    placeholder="الاسم الرباعي للسائق"
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">نوع المنتوج النفطي:</label>
                                <select
                                    value={tankerForm.product}
                                    onChange={(e) => setTankerForm({ ...tankerForm, product: e.target.value })}
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 cursor-pointer"
                                >
                                    <option value="بنزين محسن">بنزين محسن</option>
                                    <option value="بنزين عادي">بنزين عادي</option>
                                    <option value="زيت الغاز (كاز)">زيت الغاز (كاز)</option>
                                    <option value="نفط أبيض">نفط أبيض</option>
                                    <option value="زيت الوقود (فيول)">زيت الوقود (فيول)</option>
                                </select>
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">الكمية المحمولة (لتر):</label>
                                <input
                                    required
                                    type="number"
                                    value={tankerForm.quantity}
                                    onChange={(e) => setTankerForm({ ...tankerForm, quantity: Number(e.target.value) })}
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
                                />
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">رقم هاتف السائق:</label>
                                <input
                                    type="text"
                                    value={tankerForm.driverPhone}
                                    onChange={(e) => setTankerForm({ ...tankerForm, driverPhone: e.target.value })}
                                    placeholder="0770XXXXXXX"
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 font-mono"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">المستودع المنطلق منه:</label>
                                <input
                                    required
                                    type="text"
                                    value={tankerForm.sourceDepot}
                                    onChange={(e) => setTankerForm({ ...tankerForm, sourceDepot: e.target.value })}
                                    placeholder="مثال: مستودع الكرخ النفطي"
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
                                />
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">الجهة / المحطة المستلمة:</label>
                                <input
                                    required
                                    type="text"
                                    value={tankerForm.destination}
                                    onChange={(e) => setTankerForm({ ...tankerForm, destination: e.target.value })}
                                    placeholder="مثال: محطة وقود المنصور"
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">حالة الرحلة:</label>
                                <select
                                    value={tankerForm.status}
                                    onChange={(e) => setTankerForm({ ...tankerForm, status: e.target.value })}
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 cursor-pointer"
                                >
                                    <option value="in_transit">في مسار الرحلة</option>
                                    <option value="loading">قيد التحميل بالمستودع</option>
                                    <option value="discharging">قيد التفريغ بالمحطة</option>
                                    <option value="completed">مكتملة ومفرغة</option>
                                    <option value="delayed">تأخير في المسار</option>
                                </select>
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">وقت الانطلاق:</label>
                                <input
                                    type="text"
                                    value={tankerForm.departureTime}
                                    onChange={(e) => setTankerForm({ ...tankerForm, departureTime: e.target.value })}
                                    placeholder="07:30 ص"
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
                                />
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">وقت الوصول المتوقع:</label>
                                <input
                                    type="text"
                                    value={tankerForm.expectedArrival}
                                    onChange={(e) => setTankerForm({ ...tankerForm, expectedArrival: e.target.value })}
                                    placeholder="09:15 ص"
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="text-xs font-bold text-slate-500 block mb-1">ملاحظات ومتابعة أمنية:</label>
                            <input
                                type="text"
                                value={tankerForm.notes}
                                onChange={(e) => setTankerForm({ ...tankerForm, notes: e.target.value })}
                                placeholder="ملاحظات المسار أو المرافقة الأمنية..."
                                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
                            />
                        </div>

                        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                            <button
                                type="button"
                                onClick={() => setShowTankerModal(false)}
                                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold"
                            >
                                إلغاء
                            </button>

                            <button
                                type="submit"
                                className="px-6 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-black shadow-lg shadow-cyan-500/25"
                            >
                                حفظ البيانات
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* ── MODAL: ADD / EDIT GPRS DEVICE ── */}
            {showGprsModal && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-in fade-in">
                    <form onSubmit={handleSaveGprs} className="w-full max-w-lg bg-white dark:bg-[#0a1c13] rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
                        <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
                            <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                                <Satellite className="w-5 h-5 text-purple-500" />
                                <span>{editingGprs ? 'تعديل بيانات جهاز GPRS' : 'إضافة وربط جهاز تعقب GPRS'}</span>
                            </h3>
                            <button type="button" onClick={() => setShowGprsModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div>
                            <label className="text-xs font-bold text-slate-500 block mb-1">رقم الحوضية / المركبة المرتبطة:</label>
                            <input
                                required
                                type="text"
                                value={gprsForm.vehicleNumber}
                                onChange={(e) => setGprsForm({ ...gprsForm, vehicleNumber: e.target.value })}
                                placeholder="مثال: 54210 بغداد / حمل"
                                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500"
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">معرّف الجهاز (Device IMEI / ID):</label>
                                <input
                                    required
                                    type="text"
                                    value={gprsForm.deviceId}
                                    onChange={(e) => setGprsForm({ ...gprsForm, deviceId: e.target.value })}
                                    placeholder="TEL-FMC130-XXXXX"
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500 font-mono"
                                />
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">شريحة الاتصال الخلوية:</label>
                                <select
                                    value={gprsForm.cellularProvider}
                                    onChange={(e) => setGprsForm({ ...gprsForm, cellularProvider: e.target.value })}
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500 cursor-pointer"
                                >
                                    <option value="زين العراق 4G">زين العراق 4G</option>
                                    <option value="آسيا سيل 4G">آسيا سيل 4G</option>
                                    <option value="كورك تليكوم 4G">كورك تليكوم 4G</option>
                                    <option value="شريحة خاصة مشفرة">شريحة خاصة مشفرة</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="text-xs font-bold text-slate-500 block mb-1">موقع التتبع الحالي / المسار:</label>
                            <input
                                required
                                type="text"
                                value={gprsForm.currentLocation}
                                onChange={(e) => setGprsForm({ ...gprsForm, currentLocation: e.target.value })}
                                placeholder="مثال: طريق المرور السريع رقم 1 - مقطع الحلة"
                                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500"
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">حالة الاتصال:</label>
                                <select
                                    value={gprsForm.connectionStatus}
                                    onChange={(e) => setGprsForm({ ...gprsForm, connectionStatus: e.target.value })}
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500 cursor-pointer"
                                >
                                    <option value="active">بث حي نشط</option>
                                    <option value="alert">تنبيه أمني</option>
                                    <option value="offline">منقطع الإشارة</option>
                                </select>
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">الصمام الإلكتروني:</label>
                                <select
                                    value={gprsForm.valveSealStatus}
                                    onChange={(e) => setGprsForm({ ...gprsForm, valveSealStatus: e.target.value })}
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500 cursor-pointer"
                                >
                                    <option value="locked">مغلق ومؤمن</option>
                                    <option value="opened_authorized">فتح تفريغ مصرح</option>
                                    <option value="unknown">غير محدد</option>
                                </select>
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-500 block mb-1">نوع التنبيه:</label>
                                <select
                                    value={gprsForm.alertType}
                                    onChange={(e) => setGprsForm({ ...gprsForm, alertType: e.target.value })}
                                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500 cursor-pointer"
                                >
                                    <option value="normal">طبيعي</option>
                                    <option value="speed_warning">تجاوز السرعة</option>
                                    <option value="signal_lost">فقدان إشارة</option>
                                </select>
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                            <button
                                type="button"
                                onClick={() => setShowGprsModal(false)}
                                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold"
                            >
                                إلغاء
                            </button>

                            <button
                                type="submit"
                                className="px-6 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-black shadow-lg shadow-purple-500/25"
                            >
                                حفظ جهاز التعقب
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* ── MODAL: PRINT CONSOLIDATED REPORT ── */}
            {showPrintModal && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in">
                    <div className="w-full max-w-4xl bg-white text-slate-900 p-8 rounded-3xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
                        <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-200 print:hidden">
                            <h3 className="text-xl font-black text-slate-800 flex items-center gap-2">
                                <Printer className="w-5 h-5 text-cyan-600"/> طباعة موقف وحدة المتابعة التقنية للأنظمة والحوضيات
                            </h3>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => window.print()}
                                    className="px-5 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-black text-xs flex items-center gap-2 shadow-lg shadow-cyan-500/30"
                                >
                                    <Printer className="w-4 h-4"/> طباعة الآن
                                </button>
                                <button onClick={() => setShowPrintModal(false)} className="p-2 text-slate-400 hover:text-slate-600 rounded-lg">
                                    <X className="w-5 h-5"/>
                                </button>
                            </div>
                        </div>

                        {/* Printable Document Paper */}
                        <div id="printable-technical-report" className="overflow-y-auto custom-scrollbar flex-1 p-4 bg-white text-black space-y-6">
                            <div className="text-center border-b-2 border-slate-900 pb-4">
                                <h3 className="text-base font-bold">جمهورية العراق - وزارة النفط</h3>
                                <h2 className="text-lg font-black mt-0.5">شركة توزيع المنتجات النفطية</h2>
                                <h1 className="text-xl font-black text-cyan-900 mt-1">قسم التنسيق والمتابعة المركزي - شعبة المتابعة اللوجستية</h1>
                                <p className="text-sm font-bold mt-2 underline underline-offset-4">
                                    الموقف اليومي لوحدة المتابعة التقنية للأنظمة والبرامج الخاصة بالحوضيات وتعقب المركبات (GPRS)
                                </p>
                                <div className="flex justify-between text-xs font-bold mt-3 text-slate-600">
                                    <span>تاريخ إعداد الموقف: {new Date().toLocaleDateString('ar-IQ')}</span>
                                    <span>إجمالي الحوضيات المتابعة: {tankersList.length}</span>
                                    <span>أجهزة الـ GPRS المتصلة: {stats.onlineGprs} / {stats.totalGprs}</span>
                                </div>
                            </div>

                            {/* Section 1: Tankers Table */}
                            <div>
                                <h4 className="font-black text-sm mb-2 text-slate-800">أولاً: موقف حركة الحوضيات النفطية</h4>
                                <table className="w-full text-right text-xs border-collapse border border-slate-400">
                                    <thead>
                                        <tr className="bg-slate-100 font-black">
                                            <th className="border border-slate-400 p-2 text-center w-8">#</th>
                                            <th className="border border-slate-400 p-2">رقم الحوضية</th>
                                            <th className="border border-slate-400 p-2">السائق</th>
                                            <th className="border border-slate-400 p-2">نوع المنتوج</th>
                                            <th className="border border-slate-400 p-2 text-center">الكمية (لتر)</th>
                                            <th className="border border-slate-400 p-2">المسار (المستودع ⬅️ المحطة)</th>
                                            <th className="border border-slate-400 p-2 text-center">الحالة</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {tankersList.map((t, i) => (
                                            <tr key={i} className="border-b border-slate-300">
                                                <td className="border border-slate-300 p-2 text-center">{i + 1}</td>
                                                <td className="border border-slate-300 p-2 font-black">{t.tankerNumber}</td>
                                                <td className="border border-slate-300 p-2">{t.driverName}</td>
                                                <td className="border border-slate-300 p-2 font-bold">{t.product}</td>
                                                <td className="border border-slate-300 p-2 text-center font-mono font-bold">{Number(t.quantity || 0).toLocaleString()}</td>
                                                <td className="border border-slate-300 p-2">{t.sourceDepot} ⬅️ {t.destination}</td>
                                                <td className="border border-slate-300 p-2 text-center font-bold">{getTankerStatusInfo(t.status).label}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {/* Section 2: GPRS Devices Table */}
                            <div className="pt-4">
                                <h4 className="font-black text-sm mb-2 text-slate-800">ثانياً: موقف أجهزة تعقب المركبات (GPRS / GPS)</h4>
                                <table className="w-full text-right text-xs border-collapse border border-slate-400">
                                    <thead>
                                        <tr className="bg-slate-100 font-black">
                                            <th className="border border-slate-400 p-2 text-center w-8">#</th>
                                            <th className="border border-slate-400 p-2">رقم المركبة</th>
                                            <th className="border border-slate-400 p-2">معرّف الجهاز IMEI</th>
                                            <th className="border border-slate-400 p-2">الموقع اللحظي</th>
                                            <th className="border border-slate-400 p-2 text-center">السرعة</th>
                                            <th className="border border-slate-400 p-2 text-center">الإشارة</th>
                                            <th className="border border-slate-400 p-2 text-center">حالة البث والتنبيه</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {gprsList.map((g, i) => (
                                            <tr key={i} className="border-b border-slate-300">
                                                <td className="border border-slate-300 p-2 text-center">{i + 1}</td>
                                                <td className="border border-slate-300 p-2 font-black">{g.vehicleNumber}</td>
                                                <td className="border border-slate-300 p-2 font-mono text-[10px]">{g.deviceId}</td>
                                                <td className="border border-slate-300 p-2">{g.currentLocation}</td>
                                                <td className="border border-slate-300 p-2 text-center font-mono">{g.speed} كم/س</td>
                                                <td className="border border-slate-300 p-2 text-center font-bold">{g.signalStrength}%</td>
                                                <td className="border border-slate-300 p-2 text-center font-bold">{getGprsStatusInfo(g).label}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {/* Signatures Area */}
                            <div className="grid grid-cols-3 gap-6 pt-10 text-center text-xs font-black mt-8">
                                <div>
                                    <p>مسؤول وحدة المتابعة التقنية</p>
                                    <p className="mt-8">التوقيع: .....................</p>
                                </div>
                                <div>
                                    <p>مسؤول شعبة المتابعة اللوجستية</p>
                                    <p className="mt-8">التوقيع: .....................</p>
                                </div>
                                <div>
                                    <p>مدير قسم التنسيق والمتابعة المركزي</p>
                                    <p className="mt-1 font-bold text-slate-600">السيد حيدر رحمن خليف</p>
                                    <p className="mt-6">التوقيع: .....................</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
