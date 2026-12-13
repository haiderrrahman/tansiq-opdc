"use client";

import { useState, useEffect } from 'react';
import { db } from '@/lib/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { OFFICIAL_CHART_DATA, OrgChartData, BranchColumn, UnitItem, VerticalUnitItem } from '@/lib/orgChartData';
import { enrichOrgChartFromRoster, readStaffCache } from '@/lib/qualityRoster';

let memoryOrgChartCache: OrgChartData = OFFICIAL_CHART_DATA;

if (typeof window !== 'undefined') {
  try {
    const stored = localStorage.getItem('opdc_org_chart_cache');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed && Array.isArray(parsed.branches)) {
        memoryOrgChartCache = parsed;
      }
    }
  } catch {}
}

export function getCachedOrgChart(): OrgChartData {
  return memoryOrgChartCache;
}

export function writeCachedOrgChart(data: OrgChartData) {
  const enriched = enrichOrgChartFromRoster(data, readStaffCache());
  memoryOrgChartCache = enriched;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem('opdc_org_chart_cache', JSON.stringify(enriched));
      window.dispatchEvent(new CustomEvent('opdc_org_chart_updated', { detail: enriched }));
    } catch {}
  }
}

/**
 * Hook to live-subscribe to Org Chart changes across the whole system
 */
export function useOrgChartLive() {
  const [chartData, setChartData] = useState<OrgChartData>(() => enrichOrgChartFromRoster(memoryOrgChartCache, readStaffCache()));

  useEffect(() => {
    const handleLocalUpdate = (e: any) => {
      if (e.detail) {
        setChartData(enrichOrgChartFromRoster(e.detail, readStaffCache()));
      }
    };
    window.addEventListener('opdc_org_chart_updated', handleLocalUpdate);

    const handleStaffUpdate = () => {
      setChartData(prev => enrichOrgChartFromRoster(prev, readStaffCache()));
    };
    window.addEventListener('opdc_staff_cache_updated', handleStaffUpdate);

    // Initial fetch from API
    fetch('/api/org-chart', { cache: 'no-store' })
      .then(res => res.json())
      .then(resData => {
        if (resData.success && resData.data && Array.isArray(resData.data.branches)) {
          const enriched = enrichOrgChartFromRoster(resData.data, readStaffCache());
          writeCachedOrgChart(enriched);
          setChartData(enriched);
        }
      })
      .catch(() => {});

    // Live listener from Firestore
    let unsub = () => {};
    try {
      unsub = onSnapshot(doc(db, 'system_settings', 'org_chart'), (snap) => {
        if (snap.exists()) {
          const data = snap.data() as OrgChartData;
          if (data && Array.isArray(data.branches)) {
            const enriched = enrichOrgChartFromRoster(data, readStaffCache());
            writeCachedOrgChart(enriched);
            setChartData(enriched);
          }
        }
      }, (err) => {
        console.warn('Firestore org_chart listener note:', err?.message);
      });
    } catch {}

    return () => {
      window.removeEventListener('opdc_org_chart_updated', handleLocalUpdate);
      window.removeEventListener('opdc_staff_cache_updated', handleStaffUpdate);
      unsub();
    };
  }, []);

  return chartData;
}

/**
 * Get the live title of a unit by unitId or aliases
 */
export function getLiveUnitTitle(chart: OrgChartData | null | undefined, unitId: string, fallback: string): string {
  if (!chart || !Array.isArray(chart.branches)) return fallback;

  const targetId = unitId.toLowerCase().trim();
  for (const b of chart.branches) {
    if (Array.isArray(b.units)) {
      for (const u of b.units) {
        const uId = (u.id || '').toLowerCase().trim();
        if (uId === targetId || uId.includes(targetId) || targetId.includes(uId)) {
          return u.name || fallback;
        }
      }
    }
  }

  // Check vertical units
  const vUnits = Array.isArray(chart.verticalUnits) ? chart.verticalUnits : (chart.verticalUnit ? [chart.verticalUnit] : []);
  for (const v of vUnits) {
    const vId = (v.id || '').toLowerCase().trim();
    if (vId === targetId || vId.includes(targetId) || targetId.includes(vId)) {
      return v.name || fallback;
    }
  }

  return fallback;
}

/**
 * Get the live description of a unit by unitId or aliases
 */
export function getLiveUnitDesc(chart: OrgChartData | null | undefined, unitId: string, fallback: string): string {
  if (!chart || !Array.isArray(chart.branches)) return fallback;

  const targetId = unitId.toLowerCase().trim();
  for (const b of chart.branches) {
    if (Array.isArray(b.units)) {
      for (const u of b.units) {
        const uId = (u.id || '').toLowerCase().trim();
        if (uId === targetId || uId.includes(targetId) || targetId.includes(uId)) {
          return u.description || fallback;
        }
      }
    }
  }

  return fallback;
}

/**
 * Get the live division name by branchId or keywords
 */
export function getLiveDivisionTitle(chart: OrgChartData | null | undefined, branchIdOrKey: string, fallback: string): string {
  if (!chart || !Array.isArray(chart.branches)) return fallback;

  const target = branchIdOrKey.toLowerCase().trim();
  for (const b of chart.branches) {
    const bId = (b.id || '').toLowerCase().trim();
    const bName = (b.name || '').toLowerCase().trim();
    if (bId === target || bId.includes(target) || bName.includes(target) || target.includes(bId)) {
      return b.name || fallback;
    }
  }

  return fallback;
}

/**
 * Get the live division head by branchId or keywords
 */
export function getLiveDivisionHead(chart: OrgChartData | null | undefined, branchIdOrKey: string, fallback: string): string {
  if (!chart || !Array.isArray(chart.branches)) return fallback;

  const target = branchIdOrKey.toLowerCase().trim();
  for (const b of chart.branches) {
    const bId = (b.id || '').toLowerCase().trim();
    const bName = (b.name || '').toLowerCase().trim();
    if (bId === target || bId.includes(target) || bName.includes(target) || target.includes(bId)) {
      return b.head || fallback;
    }
  }

  return fallback;
}

