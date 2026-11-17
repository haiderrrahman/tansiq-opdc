'use client';

/**
 * أسماء الشعب والوحدات كما هي في «الهيكلية» (وحدة الجودة) — مصدر واحد للأسماء.
 * وحدة البصمة وبقية الشاشات تعرض الاسم من الهيكلية مباشرة: أي تعديل لاسم شعبة في الهيكلية
 * ينعكس فوراً، ولا تبقى أسماء مختصرة ثابتة في الكود لا تطابق الهيكلية.
 */
import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { OFFICIAL_CHART_DATA, getVerticalUnits, type OrgChartData } from '@/lib/orgChartData';
import { MORNING_STATUS_DIVISIONS, findMorningDivision } from '@/lib/morningStatus';

/** ربط معرّف الشعبة في الهيكلية بمعرّفها في الموقف الصباحي */
const ORG_ID_TO_DIVISION: Record<string, string> = {
  branch_admin: 'admin',
  branch_logistics: 'logistics',
  branch_tankers: 'tankers',
  branch_private_trans: 'private_transport',
  branch_central: 'central',
  branch_southern: 'southern',
  branch_middle_euph: 'middle_euphrates',
  branch_western: 'western',
  indep_quality: 'performance',
  indep_office: 'director_office',
};

export type OrgDivisionName = { name: string; head: string };
export type OrgDivisionNameMap = Record<string, OrgDivisionName>;

const CACHE_KEY = 'opdc_org_division_names_v1';

export function buildOrgDivisionNames(data?: Partial<OrgChartData> | null): OrgDivisionNameMap {
  const out: OrgDivisionNameMap = {};
  const put = (orgId: string, name: string, head?: string) => {
    const clean = String(name || '').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    const divId = ORG_ID_TO_DIVISION[orgId] || findMorningDivision(clean)?.id;
    if (!divId || out[divId]) return;
    out[divId] = { name: clean, head: String(head || '').trim() };
  };
  const apply = (src?: Partial<OrgChartData> | null) => {
    if (!src) return;
    (Array.isArray(src.branches) ? src.branches : []).forEach((b: any) => put(String(b?.id || ''), b?.name, b?.head));
    getVerticalUnits(src).forEach((v: any) => put(String(v?.id || ''), v?.name, v?.head));
  };
  apply(data);                 // الهيكلية المحفوظة (ما عدّله المسؤول) أولاً
  apply(OFFICIAL_CHART_DATA);  // ثم الهيكلية الرسمية الافتراضية لما لم يرد
  return out;
}

const readCache = (): OrgDivisionNameMap | null => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v === 'object' ? v : null;
  } catch { return null; }
};

/**
 * يعيد دالة تعطي اسم الشعبة من الهيكلية (مع بديل إن لم يوجد).
 */
export function useOrgDivisionNames() {
  const [map, setMap] = useState<OrgDivisionNameMap>(() => buildOrgDivisionNames(null));

  useEffect(() => {
    const cached = readCache();
    if (cached) setMap((prev) => ({ ...prev, ...cached }));
    const unsub = onSnapshot(
      doc(db, 'system_settings', 'org_chart'),
      (snap) => {
        const next = buildOrgDivisionNames(snap.exists() ? (snap.data() as OrgChartData) : null);
        setMap(next);
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(next)); } catch { /* */ }
      },
      () => { /* بلا صلاحية/اتصال: نبقى على الأسماء الرسمية الافتراضية */ }
    );
    return () => unsub();
  }, []);

  const nameOf = (divisionId: string, fallback?: string): string =>
    map[divisionId]?.name || fallback || MORNING_STATUS_DIVISIONS.find((d) => d.id === divisionId)?.name || divisionId;

  return { nameOf, map };
}
