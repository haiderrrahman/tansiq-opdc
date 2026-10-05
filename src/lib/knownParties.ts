"use client";

import { useEffect, useState } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, limit, getDocs } from 'firebase/firestore';

export const DEFAULT_KNOWN_PARTIES: string[] = [
    'وزارة النفط / مكتب السيد الوزير',
    'وزارة النفط / مكتب السيد الوكيل لشؤون الاستخراج',
    'وزارة النفط / مكتب السيد الوكيل لشؤون التوزيع',
    'وزارة النفط / الدائرة الإدارية والمالية',
    'وزارة النفط / الدائرة الفنية',
    'وزارة النفط / دائرة الدراسات والتخطيط والمتابعة',
    'وزارة النفط / الدائرة الاقتصادية والتجارية',
    'وزارة النفط / دائرة التدريب والتطوير',
    'شركة خطوط الأنابيب النفطية / مكتب السيد المدير العام',
    'شركة خطوط الأنابيب النفطية / هيئة العمليات',
    'شركة خطوط الأنابيب النفطية / هيئة الشؤون الفنية',
    'شركة خطوط الأنابيب النفطية / هيئة الصيانة',
    'شركة خطوط الأنابيب النفطية / الهيئة الإدارية والمالية',
    'شركة توزيع المنتجات النفطية',
    'شركة تسويق النفط (SOMO)',
    'شركة نفط البصرة (BOC)',
    'شركة نفط ميسان (MOC)',
    'شركة نفط الشمال (NOC)',
    'شركة نفط الوسط (MDOC)',
    'شركة نفط ذي قار (TOC)',
    'شركة غاز الجنوب (SGC)',
    'شركة غاز الشمال (NGC)',
    'شركة غاز البصرة (BGC)',
    'شركة الحفر العراقية (IDC)',
    'شركة المشاريع النفطية (SCOP)',
    'شركة ناقلات النفط العراقية (IOTC)',
    'شركة مصافي الوسط (MRC)',
    'شركة مصافي الجنوب (SRC)',
    'شركة مصافي الشمال (NRC)',
    'الأمانة العامة لمجلس الوزراء',
    'ديوان الرقابة المالية الاتحادي',
    'هيئة النزاهة الاتحادية',
    'وزارة المالية / الهيئة العامة للضرائب',
    'وزارة المالية / الهيئة العامة للجمارك',
    'وزارة التخطيط',
    'قيادة العمليات المشتركة',
    'مديرية شرطة الطاقة',
    'شعبة المتابعة اللوجستية',
    'شعبة المتابعة المركزية',
    'شعبة متابعة الغربية وكركوك',
    'شعبة متابعة الفرات الاوسط',
    'شعبة متابعة الجنوبية وواسط',
    'شعبة متابعة النقل الأهلي',
    'شعبة متابعة الحوضيات',
    'وحدة تقييم الأداء',
    'قسم التنسيق والمتابعة المركزي',
    'إدارة القسم'
];

const STORAGE_KEY = 'opdc_known_mail_parties';

// ذاكرة مشتركة مؤقتة أثناء الجلسة
let inMemoryParties = new Set<string>(DEFAULT_KNOWN_PARTIES);

/**
 * حفظ جهة جديدة محلياً لكي تظهر فوراً في الاقتراحات القادمة
 */
export function registerKnownParty(party: string) {
    if (!party || !party.trim()) return;
    const clean = party.trim();
    inMemoryParties.add(clean);

    if (typeof window !== 'undefined') {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            const list: string[] = raw ? JSON.parse(raw) : [];
            if (!list.includes(clean)) {
                list.unshift(clean);
                // الاحتفاظ بحد أقصى 500 جهة في الكاش المحلي
                localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 500)));
            }
        } catch (e) {
            console.warn("Could not save party to localStorage:", e);
        }
    }
}

/**
 * جلب جميع الجهات المعروفة (المحفوظة محلياً + الافتراضية)
 */
export function getSavedParties(): string[] {
    const set = new Set<string>(inMemoryParties);
    if (typeof window !== 'undefined') {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const list: string[] = JSON.parse(raw);
                list.forEach(p => { if (p && p.trim()) set.add(p.trim()); });
            }
        } catch {}
    }
    return Array.from(set);
}

/**
 * خطاف React لاستخدام واقتراح الجهات الوارد منها
 */
export function useKnownParties() {
    const [parties, setParties] = useState<string[]>(() => getSavedParties());

    useEffect(() => {
        // تحديث القائمة من التخزين المحلي
        const local = getSavedParties();
        setParties(local);

        // جلب عينة من الجهات المسجلة مسبقاً في Firestore
        let isMounted = true;
        async function fetchFromDb() {
            try {
                const q = query(collection(db, 'admin_mail'), limit(150));
                const snap = await getDocs(q);
                if (!isMounted) return;
                snap.docs.forEach(docSnap => {
                    const data = docSnap.data();
                    const p = data.party || data.externalParty || data.source;
                    if (p && typeof p === 'string' && p.trim()) {
                        registerKnownParty(p.trim());
                    }
                });
                if (isMounted) {
                    setParties(getSavedParties());
                }
            } catch (err) {
                // تجاهل أخطاء الحصص بهدوء
                console.warn("Could not fetch remote parties from admin_mail:", err);
            }
        }

        fetchFromDb();

        return () => {
            isMounted = false;
        };
    }, []);

    const addParty = (newParty: string) => {
        registerKnownParty(newParty);
        setParties(getSavedParties());
    };

    return { parties, addParty };
}
