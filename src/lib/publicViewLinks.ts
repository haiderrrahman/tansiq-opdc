'use client';

import { auth, db } from '@/lib/firebase';
import { signInAnonymously } from 'firebase/auth';
import { doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore';

export type PublicViewKey =
  | 'committees'
  | 'inquiries'
  | 'morning-status'
  | 'forms'
  | 'positions'
  | 'minister-report'
  | 'generators';

export interface PublicViewLinkDef {
  key: PublicViewKey;
  path: string;
  title: string;
  shortTitle: string;
  description: string;
  accent: 'amber' | 'sky' | 'emerald' | 'indigo';
}

export const PUBLIC_VIEW_LINKS: PublicViewLinkDef[] = [
  {
    key: 'committees',
    path: '/view/committees',
    title: 'موقف اللجان التحقيقية والدائمية (استعراض كلي)',
    shortTitle: 'اللجان التحقيقية',
    description: 'استعراض كلي لموقف وإحصائيات اللجان التحقيقية المؤقتة والدائمية — قراءة فقط بدون تعديل أو إضافة.',
    accent: 'amber',
  },
  {
    key: 'inquiries',
    path: '/view/inquiries',
    title: 'سجل الاستعلامات المركزي (استعراض كلي)',
    shortTitle: 'الاستعلامات',
    description: 'استعراض كلي لمعاملات ومراجعات الاستعلامات وحالات الإنجاز — قراءة فقط بدون تعديل أو إضافة.',
    accent: 'sky',
  },
  {
    key: 'morning-status',
    path: '/view/morning-status',
    title: 'الموقف الصباحي الكلي للقسم (استعراض كلي)',
    shortTitle: 'الموقف الكلي',
    description: 'استعراض كلي للموقف الصباحي اليومي وحضور وإجازات الشعب والوحدات — قراءة فقط بدون تعديل أو إضافة.',
    accent: 'emerald',
  },
  {
    key: 'forms',
    path: '/view/forms',
    title: 'الاستمارات الرسمية ونسب الإنجاز (استعراض كلي)',
    shortTitle: 'الاستمارات',
    description: 'استعراض كلي للاستمارات الرسمية ونسب الإكمال (مع إخفاء البيانات الشخصية الحساسة) — قراءة فقط.',
    accent: 'indigo',
  },
  {
    key: 'positions',
    path: '/view/positions',
    title: 'المواقف الكلية للشعب الأربعة (لوحة مدير القسم)',
    shortTitle: 'المواقف الكلية',
    description: 'استعراض كلي للمواقف الشهرية والأسبوعية الموحدة للشعب الأربعة (الفرات الأوسط، الجنوبية، المركزية، الغربية) — قراءة فقط.',
    accent: 'emerald',
  },
  {
    key: 'minister-report',
    path: '/view/minister-report',
    title: 'تقرير السيد الوزير — شعبة المتابعة اللوجستية (استعراض كلي)',
    shortTitle: 'تقرير الوزير',
    description: 'استعراض كلي لكتب وتوجيهات السيد الوزير ونسب الإنجاز حسب الهيآت والفروع — قراءة فقط بدون تعديل أو إضافة.',
    accent: 'indigo',
  },
  {
    key: 'generators',
    path: '/view/generators',
    title: 'موقف المولدات السكنية — شعبة المتابعة اللوجستية (استعراض كلي)',
    shortTitle: 'المولدات',
    description: 'استعراض كلي للموقف الشهري للمولدات السكنية والكميات المجهزة حسب الفروع — قراءة فقط بدون تعديل أو إضافة.',
    accent: 'amber',
  },
];

export type PublicViewConfig = Record<PublicViewKey, boolean>;

export const DEFAULT_PUBLIC_VIEW_CONFIG: PublicViewConfig = {
  committees: true,
  inquiries: true,
  'morning-status': true,
  forms: true,
  positions: true,
  'minister-report': true,
  generators: true,
};

/**
 * ضمان وجود جلسة قراءة (حساب حالي إن كان مسجلاً، أو جلسة قراءة مجهولة للزائر دون المساس بحساب الموظف)
 */
export async function ensureAnonReadSession(): Promise<boolean> {
  if (auth.currentUser) return true;
  try {
    await signInAnonymously(auth);
    return true;
  } catch (err) {
    console.warn('[publicView] anonymous sign-in fallback:', err);
    return false;
  }
}

export function listenPublicViewConfig(cb: (cfg: PublicViewConfig) => void): () => void {
  const ref = doc(db, 'system_settings', 'public_view_links');
  return onSnapshot(
    ref,
    (snap) => {
      const data = snap.exists() ? (snap.data() || {}) : {};
      cb({
        committees: data.committees !== false,
        inquiries: data.inquiries !== false,
        'morning-status': data['morning-status'] !== false,
        forms: data.forms !== false,
        positions: data.positions !== false,
        'minister-report': data['minister-report'] !== false,
        generators: data.generators !== false,
      });
    },
    () => cb({ ...DEFAULT_PUBLIC_VIEW_CONFIG })
  );
}

export async function readPublicViewConfig(): Promise<PublicViewConfig> {
  try {
    const snap = await getDoc(doc(db, 'system_settings', 'public_view_links'));
    const data = snap.exists() ? (snap.data() || {}) : {};
    return {
      committees: data.committees !== false,
      inquiries: data.inquiries !== false,
      'morning-status': data['morning-status'] !== false,
      forms: data.forms !== false,
      positions: data.positions !== false,
      'minister-report': data['minister-report'] !== false,
      generators: data.generators !== false,
    };
  } catch {
    return { ...DEFAULT_PUBLIC_VIEW_CONFIG };
  }
}

export async function savePublicViewConfig(cfg: PublicViewConfig, updatedBy?: string): Promise<void> {
  await setDoc(
    doc(db, 'system_settings', 'public_view_links'),
    {
      ...cfg,
      updatedAt: new Date().toISOString(),
      updatedBy: updatedBy || 'admin',
    },
    { merge: true }
  );
}

export function buildPublicViewUrl(path: string): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${path}`;
  }
  return `https://tansiq.online${path}`;
}
