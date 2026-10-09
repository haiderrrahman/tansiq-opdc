"use client";

import { useEffect, useState } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, limit, getDocs } from 'firebase/firestore';

// ── 1. شعب ووحدات قسم التنسيق والمتابعة المركزي (مسبوقة باسم القسم دائماً) ──
export const DEPARTMENT_DIVISIONS = [
    'قسم التنسيق والمتابعة المركزي - مكتب مدير القسم',
    'قسم التنسيق والمتابعة المركزي - شعبة الإدارة والحاسبة',
    'قسم التنسيق والمتابعة المركزي - شعبة المتابعة اللوجستية',
    'قسم التنسيق والمتابعة المركزي - شعبة متابعة الحوضيات',
    'قسم التنسيق والمتابعة المركزي - شعبة متابعة النقل الأهلي',
    'قسم التنسيق والمتابعة المركزي - شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد',
    'قسم التنسيق والمتابعة المركزي - شعبة متابعة المنطقة الجنوبية وفرع واسط',
    'قسم التنسيق والمتابعة المركزي - شعبة متابعة فروع الفرات الأوسط',
    'قسم التنسيق والمتابعة المركزي - شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى',
    'قسم التنسيق والمتابعة المركزي - وحدة الجودة وتقييم الأداء المؤسسي'
];

// ── 2. فروع وتشكيلات شركة توزيع المنتجات النفطية (تقرير السيد الوزير ومقر الشركة) ──
export const COMPANY_BRANCHES_AND_HQ = [
    'مقر شركة توزيع المنتجات النفطية',
    'مكتب السيد المدير العام / شركة توزيع المنتجات النفطية',
    'مكتب السيد معاون المدير العام / شركة توزيع المنتجات النفطية',
    'أمانة سر مجلس الإدارة / شركة توزيع المنتجات النفطية',
    'شركة توزيع المنتجات النفطية - هيأة توزيع بغداد',
    'هيأة توزيع بغداد - فرع الرصافة',
    'هيأة توزيع بغداد - فرع الكرخ',
    'شركة توزيع المنتجات النفطية - فرع البصرة',
    'شركة توزيع المنتجات النفطية - فرع نينوى',
    'شركة توزيع المنتجات النفطية - فرع كركوك',
    'شركة توزيع المنتجات النفطية - فرع ميسان',
    'شركة توزيع المنتجات النفطية - فرع ذي قار',
    'شركة توزيع المنتجات النفطية - فرع واسط',
    'شركة توزيع المنتجات النفطية - فرع بابل',
    'شركة توزيع المنتجات النفطية - فرع كربلاء المقدسة',
    'شركة توزيع المنتجات النفطية - فرع النجف الأشرف',
    'شركة توزيع المنتجات النفطية - فرع الديوانية',
    'شركة توزيع المنتجات النفطية - فرع المثنى',
    'شركة توزيع المنتجات النفطية - فرع الأنبار',
    'شركة توزيع المنتجات النفطية - فرع صلاح الدين',
    'شركة توزيع المنتجات النفطية - فرع ديالى',
    
    // المسميات الشائعة المباشرة (لتسهيل البحث السريع)
    'فرع البصرة',
    'فرع نينوى',
    'فرع كركوك',
    'فرع ميسان',
    'فرع ذي قار',
    'فرع واسط',
    'فرع بابل',
    'فرع كربلاء المقدسة',
    'فرع النجف الأشرف',
    'فرع الديوانية',
    'فرع المثنى',
    'فرع الأنبار',
    'فرع صلاح الدين',
    'فرع ديالى',
    'هيأة توزيع بغداد',
    'فرع الرصافة',
    'فرع الكرخ',
    'مقر الشركة'
];

// ── 3. الهيآت التخصصية والأقسام المركزية في الشركة ──
export const COMPANY_DEPARTMENTS_AND_COMMISSIONS = [
    'شركة توزيع المنتجات النفطية - هيأة الشؤون القانونية',
    'شركة توزيع المنتجات النفطية - هيأة الشؤون المالية',
    'شركة توزيع المنتجات النفطية - هيأة إدارة وتنمية الموارد البشرية',
    'شركة توزيع المنتجات النفطية - هيأة التجهيز والنقل',
    'شركة توزيع المنتجات النفطية - هيأة التفتيش',
    'شركة توزيع المنتجات النفطية - الهيأة الهندسية',
    'شركة توزيع المنتجات النفطية - هيأة الدراسات والتخطيط والمتابعة',
    'شركة توزيع المنتجات النفطية - هيأة تقنية المعلومات والحاسبة',
    'شركة توزيع المنتجات النفطية - هيأة المواد والمستودعات',
    'شركة توزيع المنتجات النفطية - هيأة المشاريع',
    'شركة توزيع المنتجات النفطية - قسم التدقيق والرقابة الداخلية',
    'شركة توزيع المنتجات النفطية - قسم السلامة والإطفاء المركزي',
    'شركة توزيع المنتجات النفطية - قسم إدارة الجودة الشاملة والتطوير المؤسسي',
    'شركة توزيع المنتجات النفطية - قسم العلاقات والإعلام المركزي',
    'شركة توزيع المنتجات النفطية - قسم البيئة المركزي',
    'شركة توزيع المنتجات النفطية - قسم الفحص الهندسي المركزي',
    'شركة توزيع المنتجات النفطية - قسم العمليات وتنسيق التجهيز',
    'شركة توزيع المنتجات النفطية - قسم شؤون المواطنين'
];

// ── 4. مكاتب ودوائر وزارة النفط ──
export const MINISTRY_OFFICES = [
    'وزارة النفط - مكتب السيد الوزير',
    'وزارة النفط - مكتب السيد وكيل الوزارة لشؤون التوزيع',
    'وزارة النفط - مكتب السيد وكيل الوزارة لشؤون الاستخراج',
    'وزارة النفط - مكتب السيد وكيل الوزارة لشؤون التصفية',
    'وزارة النفط - الدائرة الفنية',
    'وزارة النفط - الدائرة الإدارية والمالية',
    'وزارة النفط - الدائرة القانونية',
    'وزارة النفط - دائرة الدراسات والتخطيط والمتابعة',
    'وزارة النفط - دائرة الرقابة والتدقيق الداخلي',
    'وزارة النفط - دائرة التدريب والتطوير',
    'وزارة النفط - الدائرة الاقتصادية والتجارية',
    'وزارة النفط - قسم شؤون المواطنين'
];

// ── 5. الشركات الشقيقة والجهات الحكومية والسيادية ──
export const SISTER_COMPANIES_AND_GOVERNMENT = [
    'شركة خطوط الأنابيب النفطية',
    'شركة تسويق النفط (SOMO)',
    'شركة مصافي الوسط (MRC)',
    'شركة مصافي الجنوب (SRC)',
    'شركة مصافي الشمال (NRC)',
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
    'الأمانة العامة لمجلس الوزراء',
    'ديوان الرقابة المالية الاتحادي',
    'هيأة النزاهة الاتحادية',
    'قيادة العمليات المشتركة',
    'مديرية شرطة الطاقة'
];

// القائمة الموحدة الافتراضية الشاملة
export const DEFAULT_KNOWN_PARTIES: string[] = [
    ...DEPARTMENT_DIVISIONS,
    ...COMPANY_BRANCHES_AND_HQ,
    ...COMPANY_DEPARTMENTS_AND_COMMISSIONS,
    ...MINISTRY_OFFICES,
    ...SISTER_COMPANIES_AND_GOVERNMENT
];

const STORAGE_KEY = 'opdc_known_mail_parties_v4';

// ذاكرة مشتركة مؤقتة أثناء الجلسة
let inMemoryParties = new Set<string>(DEFAULT_KNOWN_PARTIES);

/**
 * تنظيف وتنسيق اسم الجهة لتجنب الأخطاء الشائعة
 */
export function normalizePartyName(party: string): string {
    if (!party) return '';
    let clean = party.trim();
    // إذا كانت شعبة تابعة للقسم وغير مسبوقة باسم القسم، نضيف البادئة
    const divisionMatch = DEPARTMENT_DIVISIONS.find(d => {
        const divName = d.replace('قسم التنسيق والمتابعة المركزي - ', '');
        return clean === divName;
    });
    if (divisionMatch) {
        return divisionMatch;
    }
    return clean;
}

/**
 * حفظ جهة جديدة محلياً لكي تظهر فوراً في الاقتراحات القادمة
 */
export function registerKnownParty(party: string) {
    if (!party || !party.trim()) return;
    const clean = normalizePartyName(party);
    if (!clean || clean.length < 3) return;

    inMemoryParties.add(clean);

    if (typeof window !== 'undefined') {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            const list: string[] = raw ? JSON.parse(raw) : [];
            if (!list.includes(clean)) {
                list.unshift(clean);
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
    const set = new Set<string>(DEFAULT_KNOWN_PARTIES);
    if (typeof window !== 'undefined') {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const list: string[] = JSON.parse(raw);
                list.forEach(p => { 
                    if (p && typeof p === 'string' && p.trim().length >= 3) {
                        set.add(normalizePartyName(p.trim())); 
                    }
                });
            }
        } catch {}
    }
    return Array.from(set);
}

/**
 * خطاف React لاستخدام واقتراح الجهات الوارد منها والصادر إليها
 */
export function useKnownParties() {
    const [parties, setParties] = useState<string[]>(() => getSavedParties());

    useEffect(() => {
        // تحديث القائمة من التخزين المحلي والذاكرة فوراً
        const local = getSavedParties();
        setParties(local);

        let isMounted = true;
        async function fetchFromDb() {
            try {
                // جلب الجهات من البريد الإداري
                const qMail = query(collection(db, 'admin_mail'), limit(150));
                const snapMail = await getDocs(qMail);
                if (isMounted) {
                    snapMail.docs.forEach(docSnap => {
                        const data = docSnap.data();
                        const p = data.party || data.externalParty || data.source;
                        if (p && typeof p === 'string' && p.trim().length >= 3) {
                            registerKnownParty(p.trim());
                        }
                    });
                }

                if (isMounted) {
                    setParties(getSavedParties());
                }
            } catch (err) {
                console.warn("Could not fetch remote parties from collections:", err);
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
