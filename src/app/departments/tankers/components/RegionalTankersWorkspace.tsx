"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { 
    collection, onSnapshot, addDoc, updateDoc, deleteDoc, setDoc,
    doc, serverTimestamp, query, orderBy 
} from 'firebase/firestore';
import { 
    Truck, Gauge, MapPin, Clock, Search, Filter, Plus, Printer, 
    X, Check, AlertTriangle, ShieldCheck, ShieldAlert, Activity, 
    RefreshCw, ChevronLeft, Phone, User, CheckCircle2, ArrowRight,
    Compass, Fuel, Database, FileText, ExternalLink, Calendar,
    Navigation, AlertCircle, Sparkles, Layers
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { logActivity } from '@/lib/activityLog';
import { emitDivisionReportBroadcast } from '@/lib/divisionBroadcasts';

export type SectorKey = 'baghdad' | 'middle' | 'south' | 'west';

interface RegionalTankersWorkspaceProps {
    sector: SectorKey;
    sectorTitle: string;
    coveredProvinces: string[];
    themeColor: 'blue' | 'teal' | 'emerald' | 'amber';
    currentUser: any;
    isAdmin: boolean;
    onBack: () => void;
    onOpenCorrectionModal: (tankerNumber?: string) => void;
}

// ── بيانات البذور الأولية الخاصة بكل قاطع ──
const SECTOR_SEEDS: Record<SectorKey, any[]> = {
    baghdad: [
        {
            id: 'seed-bg-1',
            tankerNumber: '54210 بغداد / حمل',
            driverName: 'كرار حسين علي',
            driverPhone: '07701234567',
            product: 'بنزين محسن',
            quantity: 36000,
            sourceDepot: 'مستودع الكرخ النفطي',
            destination: 'محطة وقود المنصور النموذجية',
            status: 'in_transit',
            speed: 62,
            departureTime: '07:30',
            expectedArrival: '09:15',
            valveSealStatus: 'locked',
            sector: 'baghdad',
            notes: 'حركة نظامية ضمن المسار المحدد - طريق مطار المثنى'
        },
        {
            id: 'seed-bg-2',
            tankerNumber: '19402 كركوك / حمل',
            driverName: 'أحمد برهان شاكر',
            driverPhone: '07723456789',
            product: 'نفط أبيض',
            quantity: 36000,
            sourceDepot: 'مستودع كركوك القديم',
            destination: 'محطة تعبئة وقود الحويجة',
            status: 'loading',
            speed: 0,
            departureTime: '08:15',
            expectedArrival: '10:00',
            valveSealStatus: 'locked',
            sector: 'baghdad',
            notes: 'اكتمال المعايرة والوزن المكتبي في حظيرة التحميل 4'
        },
        {
            id: 'seed-bg-3',
            tankerNumber: '61893 ديالى / حمل',
            driverName: 'وليد خالد حميد',
            driverPhone: '07718899001',
            product: 'بنزين عادي',
            quantity: 36000,
            sourceDepot: 'مستودع الرصافة النفطي',
            destination: 'محطة وقود بعقوبة المركزية',
            status: 'in_transit',
            speed: 68,
            departureTime: '06:45',
            expectedArrival: '08:30',
            valveSealStatus: 'locked',
            sector: 'baghdad',
            notes: 'تأمين وصول منتوج البنزين العادي إلى قاطع ديالى'
        },
        {
            id: 'seed-bg-4',
            tankerNumber: '88214 واسط / حمل',
            driverName: 'حيدر صباح جاسم',
            driverPhone: '07801122334',
            product: 'زيت الغاز (كاز)',
            quantity: 36000,
            sourceDepot: 'مستودع الكوت النفطي',
            destination: 'محطة كهرباء واسط الحرارية (الزبيدية)',
            status: 'discharging',
            speed: 0,
            departureTime: '05:30',
            expectedArrival: '07:15',
            valveSealStatus: 'opened_authorized',
            sector: 'baghdad',
            notes: 'تفريغ الوقود التشغيلي للمنظومة الكهربائية'
        },
        {
            id: 'seed-bg-5',
            tankerNumber: '41092 بغداد / حمل',
            driverName: 'فاضل عباس كريم',
            driverPhone: '07734455667',
            product: 'بنزين محسن',
            quantity: 36000,
            sourceDepot: 'مستودع الدورة النفطي',
            destination: 'محطة وقود الكرادة الحكومية',
            status: 'completed',
            speed: 0,
            departureTime: '04:00',
            expectedArrival: '06:15',
            valveSealStatus: 'locked',
            sector: 'baghdad',
            notes: 'تم استلام الشحنة وتفريغها ومطابقة الباركود بنجاح'
        }
    ],
    middle: [
        {
            id: 'seed-mid-1',
            tankerNumber: '77621 بابل / حمل',
            driverName: 'مصطفى قاسم رضا',
            driverPhone: '07812345678',
            product: 'بنزين محسن',
            quantity: 36000,
            sourceDepot: 'مستودع الحلة النفطي',
            destination: 'محطة وقود بابل المركزية',
            status: 'in_transit',
            speed: 65,
            departureTime: '07:00',
            expectedArrival: '08:45',
            valveSealStatus: 'locked',
            sector: 'middle',
            notes: 'حركة منتظمة على طريق الحلة - كربلاء'
        },
        {
            id: 'seed-mid-2',
            tankerNumber: '55310 النجف / حمل',
            driverName: 'علي حسين مهدي',
            driverPhone: '07809988776',
            product: 'بنزين عادي',
            quantity: 36000,
            sourceDepot: 'مستودع النجف الأشرف',
            destination: 'محطة وقود الكوفة النموذجية',
            status: 'loading',
            speed: 0,
            departureTime: '08:30',
            expectedArrival: '10:00',
            valveSealStatus: 'locked',
            sector: 'middle',
            notes: 'تحميل الصباح وتدقيق الأختام الإلكترونية'
        },
        {
            id: 'seed-mid-3',
            tankerNumber: '62184 كربلاء / حمل',
            driverName: 'جعفر باقر كاظم',
            driverPhone: '07726655443',
            product: 'زيت الغاز (كاز)',
            quantity: 36000,
            sourceDepot: 'مستودع كربلاء النفطي',
            destination: 'محطة كهرباء كربلاء الغازية',
            status: 'discharging',
            speed: 0,
            departureTime: '06:15',
            expectedArrival: '07:45',
            valveSealStatus: 'opened_authorized',
            sector: 'middle',
            notes: 'قيد التفريغ في الخزانات الاستراتيجية'
        },
        {
            id: 'seed-mid-4',
            tankerNumber: '33910 الديوانية / حمل',
            driverName: 'سجاد عبد الأمير',
            driverPhone: '07815544332',
            product: 'نفط أبيض',
            quantity: 30000,
            sourceDepot: 'مستودع القادسية النفطي',
            destination: 'محطة تعبئة وقود الشامية الحكومية',
            status: 'in_transit',
            speed: 58,
            departureTime: '07:45',
            expectedArrival: '09:30',
            valveSealStatus: 'locked',
            sector: 'middle',
            notes: 'تغذية منافذ توزيع النفط الأبيض للمواطنين'
        },
        {
            id: 'seed-mid-5',
            tankerNumber: '44102 المثنى / حمل',
            driverName: 'محمد جبار حمزة',
            driverPhone: '07703322119',
            product: 'بنزين محسن',
            quantity: 36000,
            sourceDepot: 'مستودع السماوة الجديد',
            destination: 'محطة وقود الرميثة الحديثة',
            status: 'completed',
            speed: 0,
            departureTime: '05:00',
            expectedArrival: '07:00',
            valveSealStatus: 'locked',
            sector: 'middle',
            notes: 'إتمام التفريغ والمصادقة على وصل الاستلام'
        }
    ],
    south: [
        {
            id: 'seed-sth-1',
            tankerNumber: '89104 البصرة / حمل',
            driverName: 'سعد جاسم حميد',
            driverPhone: '07802345678',
            product: 'زيت الغاز (كاز)',
            quantity: 36000,
            sourceDepot: 'مستودع الشعيبة النفطي',
            destination: 'محطة كهرباء الرميلة الغازية',
            status: 'discharging',
            speed: 0,
            departureTime: '06:00',
            expectedArrival: '08:00',
            valveSealStatus: 'opened_authorized',
            sector: 'south',
            notes: 'تفريغ منتظم للوقود الثقيل في الموقع'
        },
        {
            id: 'seed-sth-2',
            tankerNumber: '92150 البصرة / حمل',
            driverName: 'عصام فلاح حسن',
            driverPhone: '07814433221',
            product: 'بنزين محسن',
            quantity: 36000,
            sourceDepot: 'مستودع البصرة القديم (المفتية)',
            destination: 'محطة وقود العشار النموذجية',
            status: 'in_transit',
            speed: 68,
            departureTime: '07:15',
            expectedArrival: '08:30',
            valveSealStatus: 'locked',
            sector: 'south',
            notes: 'حركة طبيعية ومسار معتمد عبر طريق الزبير'
        },
        {
            id: 'seed-sth-3',
            tankerNumber: '73418 ميسان / حمل',
            driverName: 'باسم شريف عبود',
            driverPhone: '07712233445',
            product: 'بنزين عادي',
            quantity: 36000,
            sourceDepot: 'مستودع العمارة النفطي',
            destination: 'محطة وقود المجر الكبير المركزية',
            status: 'loading',
            speed: 0,
            departureTime: '08:00',
            expectedArrival: '09:45',
            valveSealStatus: 'locked',
            sector: 'south',
            notes: 'اكتمال فحص جودة المنتوج وفحص الكثافة'
        },
        {
            id: 'seed-sth-4',
            tankerNumber: '65201 ذي قار / حمل',
            driverName: 'ماجد ناصر جابر',
            driverPhone: '07826677889',
            product: 'نفط أبيض',
            quantity: 30000,
            sourceDepot: 'مستودع الناصرية الجديد',
            destination: 'محطة وقود الشطرة الحكومية',
            status: 'in_transit',
            speed: 64,
            departureTime: '06:30',
            expectedArrival: '08:15',
            valveSealStatus: 'locked',
            sector: 'south',
            notes: 'نقل وقود التدفئة ضمن الحصة المخصصة للمحافظة'
        },
        {
            id: 'seed-sth-5',
            tankerNumber: '81340 البصرة / حمل',
            driverName: 'حازم عبد الله ثامر',
            driverPhone: '07708899112',
            product: 'زيت الغاز (كاز)',
            quantity: 36000,
            sourceDepot: 'مستودع الشعيبة النفطي',
            destination: 'محطة كهرباء شط البصرة',
            status: 'completed',
            speed: 0,
            departureTime: '03:45',
            expectedArrival: '05:30',
            valveSealStatus: 'locked',
            sector: 'south',
            notes: 'اكتملت عملية الاستلام ومطابقة الكميات'
        }
    ],
    west: [
        {
            id: 'seed-wst-1',
            tankerNumber: '42180 الأنبار / حمل',
            driverName: 'عمر فاروق مدحت',
            driverPhone: '07705544332',
            product: 'زيت الغاز (كاز)',
            quantity: 36000,
            sourceDepot: 'مستودع الكرخ النفطي',
            destination: 'محطة وقود الفلوجة الحكومية',
            status: 'delayed',
            speed: 38,
            departureTime: '06:45',
            expectedArrival: '08:30',
            valveSealStatus: 'locked',
            sector: 'west',
            notes: 'تأخير طفيف بسبب صيانة الطريق الدولي السريع رقم 1'
        },
        {
            id: 'seed-wst-2',
            tankerNumber: '31295 نينوى / حمل',
            driverName: 'ياسر عمار خليل',
            driverPhone: '07719876543',
            product: 'بنزين عادي',
            quantity: 30000,
            sourceDepot: 'مستودع الرصافة النفطي',
            destination: 'محطة وقود الموصل المركزية',
            status: 'in_transit',
            speed: 74,
            departureTime: '05:15',
            expectedArrival: '11:30',
            valveSealStatus: 'locked',
            sector: 'west',
            notes: 'القافلة تسير بإشراف الحماية ومتابعة محطة السيطرة'
        },
        {
            id: 'seed-wst-3',
            tankerNumber: '76510 صلاح الدين / حمل',
            driverName: 'أيمن طه إبراهيم',
            driverPhone: '07721133557',
            product: 'بنزين محسن',
            quantity: 36000,
            sourceDepot: 'مستودع بيجي الحديث',
            destination: 'محطة وقود تكريت المركزية',
            status: 'loading',
            speed: 0,
            departureTime: '08:20',
            expectedArrival: '09:40',
            valveSealStatus: 'locked',
            sector: 'west',
            notes: 'إجراءات ختم الصمامات وتجهيز منافيست النقل'
        },
        {
            id: 'seed-wst-4',
            tankerNumber: '59218 الأنبار / حمل',
            driverName: 'سيف الدين غانم',
            driverPhone: '07805566778',
            product: 'نفط أبيض',
            quantity: 36000,
            sourceDepot: 'مستودع الرمادي النفطي',
            destination: 'محطة وقود هيت النموذجية',
            status: 'in_transit',
            speed: 60,
            departureTime: '07:30',
            expectedArrival: '09:00',
            valveSealStatus: 'locked',
            sector: 'west',
            notes: 'تأمين وقود الأقضية الغربية بحسب جدول التجهيز'
        },
        {
            id: 'seed-wst-5',
            tankerNumber: '48123 نينوى / حمل',
            driverName: 'حسين غيث رعد',
            driverPhone: '07732244668',
            product: 'بنزين محسن',
            quantity: 36000,
            sourceDepot: 'مستودع الموصل النفطي',
            destination: 'محطة وقود تلعفر النموذجية',
            status: 'completed',
            speed: 0,
            departureTime: '04:30',
            expectedArrival: '06:30',
            valveSealStatus: 'locked',
            sector: 'west',
            notes: 'تم التفريغ واستلام الإشعار الإلكتروني بنجاح'
        }
    ]
};

// ── فحص انتماء الحوضية للقاطع ──
export function matchesSector(item: any, sectorKey: SectorKey): boolean {
    if (item.sector === sectorKey) return true;
    const text = `${item.tankerNumber || ''} ${item.sourceDepot || ''} ${item.destination || ''} ${item.province || ''} ${item.notes || ''}`.toLowerCase();
    
    if (sectorKey === 'south') {
        return /بصرة|بصره|ميسان|عمارة|عماره|ذي قار|ناصرية|ناصريه|شعيبه|شعيبة|رميلة|رميله|فاو|جنوب/.test(text);
    }
    if (sectorKey === 'middle') {
        return /فرات|بابل|حلة|حله|نجف|كربلاء|كربلا|ديوانية|ديوانيه|قادسية|قادسيه|مثنى|سماوة|سماوه/.test(text);
    }
    if (sectorKey === 'west') {
        return /أنبار|انبار|رمادي|فلوجة|فلوجه|نينوى|موصل|صلاح الدين|تكريت|سامراء|سامرا|بيجي|حديثة|حديثه|غرب/.test(text);
    }
    if (sectorKey === 'baghdad') {
        return /بغداد|كركوك|ديالى|واسط|كوت|كرخ|رصافة|رصافه|دورة|دوره|حويجة|حويجه|بعقوبة|بعقوبه/.test(text);
    }
    return false;
}

export default function RegionalTankersWorkspace({
    sector,
    sectorTitle,
    coveredProvinces,
    themeColor,
    currentUser,
    isAdmin,
    onBack,
    onOpenCorrectionModal
}: RegionalTankersWorkspaceProps) {
    const [tankers, setTankers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [productFilter, setProductFilter] = useState<string>('all');
    const [showAddModal, setShowAddModal] = useState(false);
    const [selectedTankerForEdit, setSelectedTankerForEdit] = useState<any | null>(null);

    // نموذج الإضافة
    const [formData, setFormData] = useState({
        tankerNumber: '',
        driverName: '',
        driverPhone: '',
        product: 'بنزين محسن',
        quantity: 36000,
        sourceDepot: '',
        destination: '',
        departureTime: '',
        expectedArrival: '',
        speed: 60,
        notes: ''
    });

    // ── مزامنة البيانات مع Firestore ──
    useEffect(() => {
        try {
            const q = query(collection(db, 'logistics_tankers_systems'), orderBy('timestamp', 'desc'));
            const unsub = onSnapshot(q, (snapshot) => {
                const dbList: any[] = [];
                snapshot.forEach(docSnap => {
                    dbList.push({ id: docSnap.id, ...docSnap.data() });
                });

                // تصفية السجلات التابعة لهذا القاطع
                const sectorDbTankers = dbList.filter(t => matchesSector(t, sector));

                // الاعتماد التام على السجلات الحقيقية المحفوظة في Firestore دون دمج بذور تجريبية
                setTankers(sectorDbTankers);
                setLoading(false);
            }, (error) => {
                console.error("Firestore error in RegionalTankersWorkspace:", error);
                setTankers([]);
                setLoading(false);
            });

            return () => unsub();
        } catch (e) {
            setTankers([]);
            setLoading(false);
        }
    }, [sector]);

    // ── الإحصائيات الحية ──
    const stats = useMemo(() => {
        const total = tankers.length;
        const inTransit = tankers.filter(t => t.status === 'in_transit').length;
        const loadingCount = tankers.filter(t => t.status === 'loading').length;
        const discharging = tankers.filter(t => t.status === 'discharging').length;
        const completed = tankers.filter(t => t.status === 'completed').length;
        const delayed = tankers.filter(t => t.status === 'delayed' || (t.speed && t.speed > 80)).length;
        const totalVolume = tankers.reduce((acc, t) => acc + (Number(t.quantity) || 0), 0);
        return { total, inTransit, loadingCount, discharging, completed, delayed, totalVolume };
    }, [tankers]);

    // ── فلترة السجلات ──
    const filteredTankers = useMemo(() => {
        return tankers.filter(item => {
            const matchesSearch = 
                !searchQuery.trim() ||
                (item.tankerNumber && item.tankerNumber.toLowerCase().includes(searchQuery.toLowerCase())) ||
                (item.driverName && item.driverName.toLowerCase().includes(searchQuery.toLowerCase())) ||
                (item.driverPhone && item.driverPhone.includes(searchQuery)) ||
                (item.sourceDepot && item.sourceDepot.toLowerCase().includes(searchQuery.toLowerCase())) ||
                (item.destination && item.destination.toLowerCase().includes(searchQuery.toLowerCase())) ||
                (item.product && item.product.toLowerCase().includes(searchQuery.toLowerCase()));

            const matchesStatus = 
                statusFilter === 'all' || 
                item.status === statusFilter;

            const matchesProduct = 
                productFilter === 'all' || 
                item.product === productFilter;

            return matchesSearch && matchesStatus && matchesProduct;
        });
    }, [tankers, searchQuery, statusFilter, productFilter]);

    // ── تسجيل إرسالية جديدة في قاعدة البيانات ──
    const handleCreateTanker = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.tankerNumber.trim() || !formData.driverName.trim()) {
            globalShowAlert("يرجى إدخال رقم الحوضية واسم السائق");
            return;
        }

        try {
            const newDoc = {
                tankerNumber: formData.tankerNumber.trim(),
                driverName: formData.driverName.trim(),
                driverPhone: formData.driverPhone.trim() || 'لا يوجد',
                product: formData.product,
                quantity: Number(formData.quantity) || 36000,
                sourceDepot: formData.sourceDepot.trim() || 'المستودع الرئيسي',
                destination: formData.destination.trim() || 'المحطة المركزية',
                departureTime: formData.departureTime || new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }),
                expectedArrival: formData.expectedArrival || '--:--',
                status: 'in_transit',
                speed: Number(formData.speed) || 60,
                valveSealStatus: 'locked',
                sector: sector,
                notes: formData.notes.trim() || `حركة نظامية ضمن قاطع ${sectorTitle}`,
                createdBy: currentUser?.displayName || currentUser?.name || 'مشرف الشعبة',
                createdById: currentUser?.uid || '',
                timestamp: serverTimestamp()
            };

            await addDoc(collection(db, 'logistics_tankers_systems'), newDoc);
            void emitDivisionReportBroadcast({
                divisionKey: 'tankers',
                reportKey: `u_tankers_${sector}`,
                reportTitle: `حركة الحوضيات (${sectorTitle})`,
                tab: sector,
                targetUrl: `/departments/tankers?tab=${encodeURIComponent(sector)}`,
                extraPermKeys: [`u_tankers_${sector}`, 'tankers_system', 'tankers_follow_up'],
                actorName: String(currentUser?.displayName || currentUser?.name || 'مشرف الشعبة'),
                actorUid: String(currentUser?.uid || ''),
            });
            
            // تسجيل في سجل الحركات
            await logActivity(
                currentUser,
                `تسجيل إرسالية حوضية جديدة (${newDoc.tankerNumber}) بقاطع ${sectorTitle}`,
                'create',
                { department: 'شعبة متابعة الحوضيات' }
            );

            setShowAddModal(false);
            setFormData({
                tankerNumber: '',
                driverName: '',
                driverPhone: '',
                product: 'بنزين محسن',
                quantity: 36000,
                sourceDepot: '',
                destination: '',
                departureTime: '',
                expectedArrival: '',
                speed: 60,
                notes: ''
            });
            globalShowAlert(
                `تم إرسال وتسجيل إرسالية الحوضية رقم (${newDoc.tankerNumber}) ضمن (${sectorTitle}) وتم الاعتماد عليها رسمياً في قاعدة البيانات المركزية.`,
                'success',
                'تم إرسال الإرسالية وتم الاعتماد عليها رسمياً'
            );
        } catch (err: any) {
            console.error(err);
            globalShowAlert("حدث خطأ أثناء حفظ الإرسالية. تأكد من اتصال الإنترنت والصلاحيات.", 'error');
        }
    };

    // ── تحديث حالة الحوضية ──
    const handleUpdateStatus = async (tankerId: string, newStatus: string) => {
        try {
            if (tankerId.startsWith('seed-')) {
                const seedItem = tankers.find(t => t.id === tankerId);
                setTankers(prev => prev.map(t => t.id === tankerId ? { ...t, status: newStatus } : t));
                if (seedItem) {
                    await setDoc(doc(db, 'logistics_tankers_systems', tankerId), {
                        ...seedItem,
                        status: newStatus,
                        lastStatusUpdate: serverTimestamp()
                    }, { merge: true }).catch(() => {});
                }
                globalShowAlert("تم تحديث حالة الحوضية وتم الاعتماد عليها رسمياً في قاعدة البيانات المركزية.", 'success', 'تم تحديث الموقف وتم الاعتماد عليه رسمياً');
                return;
            }

            await updateDoc(doc(db, 'logistics_tankers_systems', tankerId), {
                status: newStatus,
                lastStatusUpdate: serverTimestamp()
            });

            globalShowAlert("تم تحديث حالة الحوضية وتم الاعتماد عليها رسمياً في قاعدة البيانات المركزية.", 'success', 'تم تحديث الموقف وتم الاعتماد عليه رسمياً');
        } catch (err) {
            globalShowAlert("تعذر تحديث الحالة.", 'error');
        }
    };

    // ── حذف إرسالية ──
    const handleDeleteTanker = (tanker: any) => {
        globalShowConfirm(`هل أنت متأكد من حذف الحوضية رقم (${tanker.tankerNumber}) من جدول المتابعة؟`, async () => {
            try {
                if (tanker.id.startsWith('seed-')) {
                    setTankers(prev => prev.filter(t => t.id !== tanker.id));
                    globalShowAlert("تم حذف السجل من القائمة.");
                    return;
                }

                await deleteDoc(doc(db, 'logistics_tankers_systems', tanker.id));
                globalShowAlert("تم حذف الحوضية من قاعدة البيانات.");
            } catch (err) {
                globalShowAlert("تعذر حذف السجل.");
            }
        });
    };

    // ── طباعة بيان الحمولة الفردي ──
    const handlePrintManifest = (item: any) => {
        const printWindow = window.open('', '_blank');
        if (!printWindow) return;

        const content = `
            <!DOCTYPE html>
            <html dir="rtl" lang="ar">
            <head>
                <meta charset="utf-8">
                <title>بيان حمولة حوضية - ${item.tankerNumber}</title>
                <style>
                    body { font-family: 'Cairo', 'Segoe UI', Tahoma, sans-serif; padding: 30px; direction: rtl; color: #1f2c25; }
                    .header { text-align: center; border-bottom: 2px solid #12201a; padding-bottom: 15px; margin-bottom: 25px; }
                    .header h2 { margin: 0; font-size: 20px; font-weight: 900; }
                    .header p { margin: 4px 0; font-size: 13px; color: #64748b; font-weight: bold; }
                    .badge { display: inline-block; padding: 4px 12px; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 12px; font-weight: bold; margin-top: 5px; }
                    table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                    th, td { border: 1px solid #cbd5e1; padding: 12px; text-align: right; font-size: 14px; }
                    th { background-color: #f8fafc; font-weight: bold; width: 30%; }
                    .footer { margin-top: 40px; display: flex; justify-content: space-between; text-align: center; }
                    .sig-box { width: 200px; padding-top: 50px; border-top: 1px dashed #94a3b8; font-weight: bold; font-size: 13px; }
                    @media print { body { padding: 0; } }
                </style>
            </head>
            <body>
                <div class="header">
                    <h2>جمهورية العراق - وزارة النفط</h2>
                    <p>شركة توزيع المنتجات النفطية - قسم التنسيق والمتابعة المركزي</p>
                    <p>شعبة متابعة الحوضيات - ${sectorTitle}</p>
                    <div class="badge">بيان حركة وإرسالية حوضية رسمية</div>
                </div>
                <table>
                    <tr><th>رقم الحوضية</th><td><strong>${item.tankerNumber}</strong></td></tr>
                    <tr><th>اسم السائق</th><td>${item.driverName}</td></tr>
                    <tr><th>رقم هاتف السائق</th><td>${item.driverPhone || 'غير مدخل'}</td></tr>
                    <tr><th>نوع المنتوج النفطي</th><td><strong>${item.product}</strong></td></tr>
                    <tr><th>الكمية المنقولة</th><td>${(Number(item.quantity) || 0).toLocaleString()} لتر</td></tr>
                    <tr><th>مستودع التحميل</th><td>${item.sourceDepot}</td></tr>
                    <tr><th>محطة أو موقع التفريغ</th><td>${item.destination}</td></tr>
                    <tr><th>وقت الانطلاق</th><td>${item.departureTime || '-'}</td></tr>
                    <tr><th>وقت الوصول المتوقع</th><td>${item.expectedArrival || '-'}</td></tr>
                    <tr><th>حالة صمام الأمان والختم</th><td>${item.valveSealStatus === 'locked' ? 'مغلق ومحكم إلكترونياً' : 'مفتوح مصرح به للتفريغ'}</td></tr>
                    <tr><th>السرعة المسجلة</th><td>${item.speed || 0} كم/ساعة</td></tr>
                    <tr><th>حالة المهمة</th><td>${item.status === 'in_transit' ? 'قيد السير' : item.status === 'loading' ? 'قيد التحميل' : item.status === 'discharging' ? 'قيد التفريغ' : item.status === 'completed' ? 'مكتملة ومفرغة' : 'متأخرة'}</td></tr>
                    <tr><th>ملاحظات الحركة</th><td>${item.notes || 'لا توجد ملاحظات إضافية'}</td></tr>
                </table>
                <div class="footer">
                    <div class="sig-box">توقيع مسؤول المستودع</div>
                    <div class="sig-box">توقيع السائق المستلم</div>
                    <div class="sig-box">مصادقة مسؤول الشعبة</div>
                </div>
                <script>window.onload = function() { window.print(); };</script>
            </body>
            </html>
        `;
        printWindow.document.write(content);
        printWindow.document.close();
    };

    // ── طباعة كشف القاطع الإجمالي ──
    const handlePrintSectorReport = () => {
        const printWindow = window.open('', '_blank');
        if (!printWindow) return;

        const rowsHtml = filteredTankers.map((t, idx) => `
            <tr>
                <td style="text-align: center;">${idx + 1}</td>
                <td><strong>${t.tankerNumber}</strong></td>
                <td>${t.driverName}</td>
                <td>${t.product}</td>
                <td style="text-align: center;">${(Number(t.quantity) || 0).toLocaleString()}</td>
                <td>${t.sourceDepot}</td>
                <td>${t.destination}</td>
                <td style="text-align: center;">${t.speed || 0} كم/س</td>
                <td style="text-align: center;">${t.status === 'in_transit' ? 'قيد السير' : t.status === 'loading' ? 'قيد التحميل' : t.status === 'discharging' ? 'قيد التفريغ' : t.status === 'completed' ? 'مكتملة' : 'متأخرة'}</td>
            </tr>
        `).join('');

        const content = `
            <!DOCTYPE html>
            <html dir="rtl" lang="ar">
            <head>
                <meta charset="utf-8">
                <title>كشف حركة أسطول الحوضيات - ${sectorTitle}</title>
                <style>
                    body { font-family: 'Cairo', 'Segoe UI', Tahoma, sans-serif; padding: 25px; direction: rtl; color: #12201a; }
                    .header { text-align: center; border-bottom: 2px solid #12201a; padding-bottom: 15px; margin-bottom: 20px; }
                    .header h2 { margin: 0; font-size: 20px; font-weight: 900; }
                    .header p { margin: 4px 0; font-size: 13px; color: #475569; font-weight: bold; }
                    .meta { display: flex; justify-content: space-between; margin-bottom: 15px; font-size: 12px; font-weight: bold; }
                    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px; }
                    th, td { border: 1px solid #94a3b8; padding: 8px 10px; text-align: right; }
                    th { background-color: #f1f5f9; font-weight: bold; }
                    .summary { margin-top: 25px; padding: 15px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13px; }
                    @media print { body { padding: 0; } }
                </style>
            </head>
            <body>
                <div class="header">
                    <h2>جمهورية العراق - وزارة النفط</h2>
                    <p>شركة توزيع المنتجات النفطية - قسم التنسيق والمتابعة المركزي</p>
                    <p>شعبة متابعة الحوضيات - ${sectorTitle}</p>
                </div>
                <div class="meta">
                    <span>المحافظات المشمولة: ${coveredProvinces.join('، ')}</span>
                    <span>تاريخ الكشف: ${new Date().toLocaleDateString('ar-IQ')}</span>
                    <span>إجمالي الأسطول المرصود: ${filteredTankers.length} حوضية</span>
                </div>
                <table>
                    <thead>
                        <tr>
                            <th style="width: 30px;">ت</th>
                            <th>رقم الحوضية</th>
                            <th>اسم السائق</th>
                            <th>المادة</th>
                            <th style="width: 80px;">الكمية (لتر)</th>
                            <th>المستودع المنطلق منه</th>
                            <th>المحطة أو الموقع المستلم</th>
                            <th style="width: 70px;">السرعة</th>
                            <th style="width: 80px;">الحالة الحالية</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml}
                    </tbody>
                </table>
                <div class="summary">
                    <strong>ملخص القاطع:</strong>
                    إجمالي الكميات المشحونة: ${stats.totalVolume.toLocaleString()} لتر | 
                    حوضيات قيد السير: ${stats.inTransit} | 
                    قيد التحميل والتفريغ: ${stats.loadingCount + stats.discharging} | 
                    إرساليات مكتملة: ${stats.completed}
                </div>
                <script>window.onload = function() { window.print(); };</script>
            </body>
            </html>
        `;
        printWindow.document.write(content);
        printWindow.document.close();
    };

    // تعيين الألوان والسمات البصرية
    const colorTokens = {
        blue: {
            bgGlow: 'from-blue-500/10 via-sky-500/5 to-transparent',
            badgeBg: 'bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/30',
            border: 'border-blue-500/40',
            button: 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-500/30',
            icon: 'text-blue-500'
        },
        teal: {
            bgGlow: 'from-teal-500/10 via-emerald-500/5 to-transparent',
            badgeBg: 'bg-teal-500/15 text-teal-600 dark:text-teal-300 border-teal-500/30',
            border: 'border-teal-500/40',
            button: 'bg-teal-600 hover:bg-teal-500 text-white shadow-teal-500/30',
            icon: 'text-teal-500'
        },
        emerald: {
            bgGlow: 'from-emerald-500/10 via-green-500/5 to-transparent',
            badgeBg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
            border: 'border-emerald-500/40',
            button: 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-500/30',
            icon: 'text-emerald-500'
        },
        amber: {
            bgGlow: 'from-amber-500/10 via-orange-500/5 to-transparent',
            badgeBg: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
            border: 'border-amber-500/40',
            button: 'bg-amber-600 hover:bg-amber-500 text-white shadow-amber-500/30',
            icon: 'text-amber-500'
        }
    }[themeColor];

    return (
        <div className="space-y-6">
            {/* ── الرأس التعريفي وشريط التنقل ── */}
            <div className={`p-6 sm:p-8 rounded-[2rem] bg-gradient-to-br ${colorTokens.bgGlow} bg-white dark:bg-[#0a1c13]/90 border ${colorTokens.border} shadow-xl relative overflow-hidden backdrop-blur-xl`}>
                <div className="absolute top-0 left-0 w-96 h-96 bg-white/5 dark:bg-slate-800/10 rounded-full blur-3xl pointer-events-none -translate-x-1/2 -translate-y-1/2"></div>
                
                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="flex items-start sm:items-center gap-4">
                        <button 
                            onClick={onBack} 
                            className="p-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/80 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-2xl transition border border-slate-300/60 dark:border-slate-600/60 shadow-sm flex items-center justify-center cursor-pointer group"
                            title="العودة للصفحة الرئيسية للشعبة"
                        >
                            <ArrowRight className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
                        </button>

                        <div className="h-14 w-14 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-300 dark:border-slate-700 flex items-center justify-center shadow-lg">
                            <Truck className={`w-8 h-8 ${colorTokens.icon}`} />
                        </div>

                        <div>
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                                <span className={`px-3 py-1 rounded-full text-xs font-black border ${colorTokens.badgeBg}`}>
                                    قاطع عمليات الحوضيات
                                </span>
                                <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-black border border-emerald-500/30">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                    رصد الأسطول نشط
                                </span>
                            </div>
                            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                                {sectorTitle}
                            </h2>
                            <p className="text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-1">
                                <span>المحافظات المشمولة:</span>
                                {coveredProvinces.map((prov, i) => (
                                    <span key={i} className="inline-block bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md text-[11px] font-black text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                        {prov}
                                    </span>
                                ))}
                            </p>
                        </div>
                    </div>

                    {/* أزرار الإجراءات السريعة في الهيدر */}
                    <div className="flex flex-wrap items-center gap-2.5">
                        <button
                            onClick={() => setShowAddModal(true)}
                            className={`px-4 py-2.5 rounded-xl font-black text-xs transition flex items-center gap-2 shadow-lg cursor-pointer ${colorTokens.button}`}
                        >
                            <Plus className="w-4 h-4" />
                            <span>تسجيل إرسالية جديدة</span>
                        </button>

                        <button
                            onClick={() => onOpenCorrectionModal()}
                            className="px-4 py-2.5 rounded-xl font-black text-xs transition flex items-center gap-2 bg-amber-500/15 hover:bg-amber-500/25 text-amber-600 dark:text-amber-400 border border-amber-500/40 shadow-sm cursor-pointer"
                        >
                            <AlertTriangle className="w-4 h-4" />
                            <span>طلب تصحيح مسار</span>
                        </button>

                        <button
                            onClick={handlePrintSectorReport}
                            className="px-4 py-2.5 rounded-xl font-black text-xs transition flex items-center gap-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-600 cursor-pointer"
                        >
                            <Printer className="w-4 h-4" />
                            <span>طباعة كشف القاطع</span>
                        </button>

                        <a
                            href="https://tankers.e-iraq.net/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-4 py-2.5 rounded-xl font-black text-xs transition flex items-center gap-2 bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 dark:text-rose-400 border border-rose-500/40 shadow-sm"
                        >
                            <Navigation className="w-4 h-4" />
                            <span>تتبع GPS المباشر</span>
                            <ExternalLink className="w-3 h-3 opacity-60" />
                        </a>
                    </div>
                </div>
            </div>

            {/* ── شريط عدادات القاطع التفاعلي (KPI Stats Bar) ── */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
                <div className="p-4 rounded-2xl bg-white dark:bg-[#0a1c13]/80 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
                    <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                        <span className="text-xs font-bold">إجمالي الأسطول</span>
                        <Truck className="w-4 h-4 text-blue-500" />
                    </div>
                    <div className="mt-3 flex items-baseline gap-1.5">
                        <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white font-mono">
                            {stats.total}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">حوضية</span>
                    </div>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-[#0a1c13]/80 border border-emerald-500/30 dark:border-emerald-500/20 shadow-sm flex flex-col justify-between">
                    <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                        <span className="text-xs font-bold">قيد السير والتحرك</span>
                        <Activity className="w-4 h-4 animate-pulse" />
                    </div>
                    <div className="mt-3 flex items-baseline gap-1.5">
                        <span className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
                            {stats.inTransit}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">بالطريق</span>
                    </div>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-[#0a1c13]/80 border border-sky-500/30 dark:border-sky-500/20 shadow-sm flex flex-col justify-between">
                    <div className="flex items-center justify-between text-sky-600 dark:text-sky-400">
                        <span className="text-xs font-bold">قيد التحميل</span>
                        <Fuel className="w-4 h-4" />
                    </div>
                    <div className="mt-3 flex items-baseline gap-1.5">
                        <span className="text-2xl sm:text-3xl font-black text-sky-600 dark:text-sky-400 font-mono">
                            {stats.loadingCount}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">بالمستودع</span>
                    </div>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-[#0a1c13]/80 border border-amber-500/30 dark:border-amber-500/20 shadow-sm flex flex-col justify-between">
                    <div className="flex items-center justify-between text-amber-600 dark:text-amber-400">
                        <span className="text-xs font-bold">قيد التفريغ</span>
                        <Clock className="w-4 h-4" />
                    </div>
                    <div className="mt-3 flex items-baseline gap-1.5">
                        <span className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400 font-mono">
                            {stats.discharging}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">بالمحطات</span>
                    </div>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-[#0a1c13]/80 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
                    <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                        <span className="text-xs font-bold">مهام منجزة</span>
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    </div>
                    <div className="mt-3 flex items-baseline gap-1.5">
                        <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white font-mono">
                            {stats.completed}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">مفرغة</span>
                    </div>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-[#0a1c13]/80 border border-rose-500/30 dark:border-rose-500/20 shadow-sm flex flex-col justify-between">
                    <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
                        <span className="text-xs font-bold">كميات الوقود</span>
                        <Database className="w-4 h-4" />
                    </div>
                    <div className="mt-3 flex items-baseline gap-1.5">
                        <span className="text-lg sm:text-xl font-black text-slate-900 dark:text-white font-mono truncate" title={`${stats.totalVolume.toLocaleString()} لتر`}>
                            {(stats.totalVolume / 1000).toFixed(0)}k
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">لتر</span>
                    </div>
                </div>
            </div>

            {/* ── شريط البحث والتصفية ── */}
            <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0a1c13]/80 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex flex-col md:flex-row gap-3">
                    <div className="relative flex-1">
                        <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="بحث برقم الحوضية، اسم السائق، رقم الهاتف، المستودع، أو المحطة..."
                            className="w-full pr-10 pl-4 py-2.5 text-xs sm:text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                        />
                        {searchQuery && (
                            <button onClick={() => setSearchQuery('')} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {/* فلتر المنتوج */}
                    <select
                        value={productFilter}
                        onChange={(e) => setProductFilter(e.target.value)}
                        className="px-3 py-2.5 text-xs sm:text-sm font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none"
                    >
                        <option value="all">جميع أنواع المنتجات النفطية</option>
                        <option value="بنزين محسن">بنزين محسن</option>
                        <option value="بنزين عادي">بنزين عادي</option>
                        <option value="زيت الغاز (كاز)">زيت الغاز (كاز)</option>
                        <option value="نفط أبيض">نفط أبيض</option>
                        <option value="وقود طائرات">وقود طائرات</option>
                    </select>
                </div>

                {/* أزرار فلترة الحالات */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs font-bold scrollbar-none">
                    <span className="text-slate-400 shrink-0 flex items-center gap-1">
                        <Filter className="w-3 h-3" /> الحالة:
                    </span>
                    {[
                        { key: 'all', label: 'الكل' },
                        { key: 'in_transit', label: 'قيد السير' },
                        { key: 'loading', label: 'قيد التحميل' },
                        { key: 'discharging', label: 'قيد التفريغ' },
                        { key: 'completed', label: 'مكتملة ومفرغة' },
                        { key: 'delayed', label: 'متأخرة / تنبيه' }
                    ].map(st => (
                        <button
                            key={st.key}
                            onClick={() => setStatusFilter(st.key)}
                            className={`px-3 py-1.5 rounded-lg transition-all shrink-0 cursor-pointer ${
                                statusFilter === st.key
                                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-black shadow-sm'
                                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400'
                            }`}
                        >
                            {st.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* ── جدول وعرض الحوضيات التفاعلي ── */}
            <div className="bg-white dark:bg-[#0a1c13]/80 rounded-[2rem] border border-slate-200 dark:border-slate-800 shadow-md overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                            جدول حركة الحوضيات في القاطع
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {filteredTankers.length} مسجلة
                        </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                        <span>محدث لحظياً</span>
                    </div>
                </div>

                {filteredTankers.length === 0 ? (
                    <div className="py-16 text-center space-y-3">
                        <Truck className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
                        <p className="text-sm font-black text-slate-500 dark:text-slate-400">
                            لا توجد حوضيات مطابقة لخيارات البحث في هذا القاطع حالياً.
                        </p>
                        <button
                            onClick={() => { setSearchQuery(''); setStatusFilter('all'); setProductFilter('all'); }}
                            className="text-xs font-bold text-blue-600 dark:text-blue-400 underline hover:opacity-80"
                        >
                            إعادة ضبط الفلاتر
                        </button>
                    </div>
                ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredTankers.map((item) => (
                            <div 
                                key={item.id} 
                                className="p-4 sm:p-6 transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                            >
                                {/* تفاصيل الحوضية والسائق */}
                                <div className="space-y-3 flex-1">
                                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                                        <div className="px-3 py-1 bg-slate-900 text-white dark:bg-white dark:text-slate-900 rounded-xl font-black text-xs font-mono shadow-sm flex items-center gap-1.5">
                                            <Truck className="w-3.5 h-3.5" />
                                            <span>{item.tankerNumber}</span>
                                        </div>

                                        {/* حالة الحركة */}
                                        {item.status === 'in_transit' && (
                                            <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                                                قيد السير والتحرك
                                            </span>
                                        )}
                                        {item.status === 'loading' && (
                                            <span className="px-3 py-1 rounded-full text-xs font-black bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30 flex items-center gap-1.5">
                                                <Fuel className="w-3.5 h-3.5" />
                                                قيد التحميل بالمستودع
                                            </span>
                                        )}
                                        {item.status === 'discharging' && (
                                            <span className="px-3 py-1 rounded-full text-xs font-black bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1.5">
                                                <Clock className="w-3.5 h-3.5" />
                                                قيد التفريغ بالمحطة
                                            </span>
                                        )}
                                        {item.status === 'completed' && (
                                            <span className="px-3 py-1 rounded-full text-xs font-black bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-600 flex items-center gap-1.5">
                                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                                                مهمة مفرغة ومكتملة
                                            </span>
                                        )}
                                        {item.status === 'delayed' && (
                                            <span className="px-3 py-1 rounded-full text-xs font-black bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 flex items-center gap-1.5">
                                                <AlertTriangle className="w-3.5 h-3.5" />
                                                تأخير في المسار
                                            </span>
                                        )}

                                        {/* شارة المنتوج والكمية */}
                                        <span className="px-3 py-1 rounded-full text-xs font-black bg-purple-500/15 text-purple-600 dark:text-purple-300 border border-purple-500/30">
                                            {item.product} ({(Number(item.quantity) || 0).toLocaleString()} لتر)
                                        </span>

                                        {/* السرعة الحالية */}
                                        <div className="flex items-center gap-1 text-xs font-mono font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                                            <Gauge className={`w-3.5 h-3.5 ${item.speed > 80 ? 'text-rose-500 animate-pulse' : 'text-slate-400'}`} />
                                            <span>{item.speed || 0} كم/س</span>
                                            {item.speed > 80 && <span className="text-[10px] text-rose-500 font-bold">تجاوز سرعة</span>}
                                        </div>

                                        {/* صمام الأمان */}
                                        <div className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
                                            {item.valveSealStatus === 'locked' ? (
                                                <span className="text-emerald-500 flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5"/> صمام مقفل</span>
                                            ) : (
                                                <span className="text-amber-500 flex items-center gap-1"><ShieldAlert className="w-3.5 h-3.5"/> صمام مفتوح مصرح</span>
                                            )}
                                        </div>
                                    </div>

                                    {/* خط السير والمستودع */}
                                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-xs font-bold text-slate-600 dark:text-slate-300">
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-slate-400">من:</span>
                                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-black">
                                                {item.sourceDepot}
                                            </span>
                                        </div>

                                        <span className="hidden sm:inline text-slate-400">←</span>

                                        <div className="flex items-center gap-1.5">
                                            <span className="text-slate-400">إلى:</span>
                                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-black">
                                                {item.destination}
                                            </span>
                                        </div>

                                        <div className="flex items-center gap-3 text-slate-400 text-[11px] border-r border-slate-200 dark:border-slate-700 pr-3">
                                            <span>الانطلاق: {item.departureTime || '-'}</span>
                                            <span>الوصول المتوقع: {item.expectedArrival || '-'}</span>
                                        </div>
                                    </div>

                                    {/* معلومات السائق والملاحظات */}
                                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                                        <div className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300">
                                            <User className="w-3.5 h-3.5 text-slate-400" />
                                            <span>السائق: {item.driverName}</span>
                                        </div>

                                        {item.driverPhone && item.driverPhone !== 'لا يوجد' && (
                                            <a 
                                                href={`tel:${item.driverPhone}`}
                                                className="flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-mono"
                                            >
                                                <Phone className="w-3 h-3" />
                                                <span>{item.driverPhone}</span>
                                            </a>
                                        )}

                                        {item.notes && (
                                            <span className="text-[11px] bg-slate-100 dark:bg-slate-800/60 px-2 py-0.5 rounded text-slate-600 dark:text-slate-400 italic">
                                                &ldquo;{item.notes}&rdquo;
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* الإجراءات على السجل */}
                                <div className="flex items-center gap-2 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                                    {/* تغيير الحالة المباشر */}
                                    <select
                                        value={item.status}
                                        onChange={(e) => handleUpdateStatus(item.id, e.target.value)}
                                        className="text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-700 dark:text-slate-200 focus:outline-none"
                                        title="تحديث حالة الحوضية"
                                    >
                                        <option value="in_transit">قيد السير</option>
                                        <option value="loading">قيد التحميل</option>
                                        <option value="discharging">قيد التفريغ</option>
                                        <option value="completed">مكتملة ومفرغة</option>
                                        <option value="delayed">متأخرة / تنبيه</option>
                                    </select>

                                    {/* طباعة بيان الحمولة */}
                                    <button
                                        onClick={() => handlePrintManifest(item)}
                                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                                        title="طباعة بيان الحمولة"
                                    >
                                        <Printer className="w-4 h-4" />
                                    </button>

                                    {/* طلب تصحيح مسار لهذه الحوضية */}
                                    <button
                                        onClick={() => onOpenCorrectionModal(item.tankerNumber)}
                                        className="p-2 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 transition cursor-pointer"
                                        title="طلب تصحيح مسار أو موقع لهذه الحوضية"
                                    >
                                        <AlertTriangle className="w-4 h-4" />
                                    </button>

                                    {/* حذف الإرسالية (مشرف/مسؤول) */}
                                    {(isAdmin || currentUser?.role === 'admin') && (
                                        <button
                                            onClick={() => handleDeleteTanker(item)}
                                            className="p-2 rounded-xl border border-rose-500/20 hover:bg-rose-500/10 text-rose-500 transition cursor-pointer"
                                            title="حذف الإرسالية"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* ── Modal تسجيل إرسالية حوضية جديدة ── */}
            <AnimatePresence>
                {showAddModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md">
                        <motion.div 
                            initial={{ scale: 0.95, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.95, opacity: 0 }}
                            className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-300 dark:border-slate-700 p-6 sm:p-8 max-w-xl w-full shadow-2xl relative max-h-[90vh] overflow-y-auto"
                        >
                            <div className="flex justify-between items-center mb-6 pb-3 border-b border-slate-200 dark:border-slate-800">
                                <div className="flex items-center gap-2">
                                    <div className={`p-2 rounded-xl ${colorTokens.badgeBg}`}>
                                        <Truck className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h4 className="text-base sm:text-lg font-black text-slate-800 dark:text-white">
                                            تسجيل إرسالية حوضية جديدة
                                        </h4>
                                        <p className="text-xs text-slate-400 font-bold">
                                            إضافة حوضية إلى جدول الرصد المباشر لـ ({sectorTitle})
                                        </p>
                                    </div>
                                </div>
                                <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white transition">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <form onSubmit={handleCreateTanker} className="space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="font-bold text-xs mb-1 block text-slate-600 dark:text-slate-400">
                                            رقم الحوضية والمحافظة *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={formData.tankerNumber}
                                            onChange={(e) => setFormData({ ...formData, tankerNumber: e.target.value })}
                                            placeholder="مثال: 54210 بغداد / حمل"
                                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                                        />
                                    </div>

                                    <div>
                                        <label className="font-bold text-xs mb-1 block text-slate-600 dark:text-slate-400">
                                            نوع المنتوج النفطي *
                                        </label>
                                        <select
                                            value={formData.product}
                                            onChange={(e) => setFormData({ ...formData, product: e.target.value })}
                                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none"
                                        >
                                            <option value="بنزين محسن">بنزين محسن</option>
                                            <option value="بنزين عادي">بنزين عادي</option>
                                            <option value="زيت الغاز (كاز)">زيت الغاز (كاز)</option>
                                            <option value="نفط أبيض">نفط أبيض</option>
                                            <option value="وقود طائرات">وقود طائرات</option>
                                            <option value="زيت الوقود">زيت الوقود</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="font-bold text-xs mb-1 block text-slate-600 dark:text-slate-400">
                                            اسم السائق *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={formData.driverName}
                                            onChange={(e) => setFormData({ ...formData, driverName: e.target.value })}
                                            placeholder="اسم السائق الثلاثي"
                                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                                        />
                                    </div>

                                    <div>
                                        <label className="font-bold text-xs mb-1 block text-slate-600 dark:text-slate-400">
                                            رقم هاتف السائق
                                        </label>
                                        <input
                                            type="text"
                                            value={formData.driverPhone}
                                            onChange={(e) => setFormData({ ...formData, driverPhone: e.target.value })}
                                            placeholder="مثال: 07701234567"
                                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="font-bold text-xs mb-1 block text-slate-600 dark:text-slate-400">
                                            الكمية المحملة (باللتر) *
                                        </label>
                                        <input
                                            type="number"
                                            required
                                            value={formData.quantity}
                                            onChange={(e) => setFormData({ ...formData, quantity: Number(e.target.value) })}
                                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none"
                                        />
                                    </div>

                                    <div>
                                        <label className="font-bold text-xs mb-1 block text-slate-600 dark:text-slate-400">
                                            السرعة المبدئية (كم/س)
                                        </label>
                                        <input
                                            type="number"
                                            value={formData.speed}
                                            onChange={(e) => setFormData({ ...formData, speed: Number(e.target.value) })}
                                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="font-bold text-xs mb-1 block text-slate-600 dark:text-slate-400">
                                            مستودع التحميل المنطلق منه *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={formData.sourceDepot}
                                            onChange={(e) => setFormData({ ...formData, sourceDepot: e.target.value })}
                                            placeholder="مثال: مستودع الكرخ النفطي"
                                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                                        />
                                    </div>

                                    <div>
                                        <label className="font-bold text-xs mb-1 block text-slate-600 dark:text-slate-400">
                                            المحطة أو الموقع المستلم *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={formData.destination}
                                            onChange={(e) => setFormData({ ...formData, destination: e.target.value })}
                                            placeholder="مثال: محطة وقود المنصور النموذجية"
                                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="font-bold text-xs mb-1 block text-slate-600 dark:text-slate-400">
                                            توقيت الانطلاق
                                        </label>
                                        <input
                                            type="time"
                                            value={formData.departureTime}
                                            onChange={(e) => setFormData({ ...formData, departureTime: e.target.value })}
                                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none"
                                        />
                                    </div>

                                    <div>
                                        <label className="font-bold text-xs mb-1 block text-slate-600 dark:text-slate-400">
                                            توقيت الوصول المتوقع
                                        </label>
                                        <input
                                            type="time"
                                            value={formData.expectedArrival}
                                            onChange={(e) => setFormData({ ...formData, expectedArrival: e.target.value })}
                                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="font-bold text-xs mb-1 block text-slate-600 dark:text-slate-400">
                                        ملاحظات ومسار القافلة
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={formData.notes}
                                        onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                                        placeholder="أي ملاحظات حول مسار الحركة، أرقام الأختام، أو مرافقة الحماية..."
                                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none resize-none"
                                    ></textarea>
                                </div>

                                <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                                    <button
                                        type="button"
                                        onClick={() => setShowAddModal(false)}
                                        className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-bold text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                    >
                                        إلغاء
                                    </button>
                                    <button
                                        type="submit"
                                        className={`px-6 py-2.5 rounded-xl font-black text-xs transition shadow-lg cursor-pointer ${colorTokens.button}`}
                                    >
                                        تأكيد وحفظ الإرسالية
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}
