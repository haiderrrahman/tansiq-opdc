import { NextRequest, NextResponse } from 'next/server';
import committeesSeed from '@/data/committees_2026_seed.json';
import ministerSeedRaw from '@/data/minister_letters_2026_03_seed.json';
import generatorsSeedRaw from '@/data/generators_seed.json';
import {
  CommitteeItem,
  dedupeCommitteesForExport,
  normalizeCommitteeStatus,
  resolveCommitteeWorkplace,
} from '@/lib/committeesReports';
import { getSupervisingDivision } from '@/lib/departments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'logsty';

type StatsBucket = {
  name: string;
  total: number;
  completed: number;
  inProgress: number;
  delayed: number;
  completionRate: number;
};

function decodeFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return null;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return Array.isArray(val.arrayValue?.values)
      ? val.arrayValue.values.map(decodeFirestoreValue)
      : [];
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    Object.entries(fields).forEach(([k, v]) => {
      out[k] = decodeFirestoreValue(v);
    });
    return out;
  }
  return null;
}

async function fetchFirestoreDoc(docPath: string): Promise<Record<string, any> | null> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${docPath}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return null;
    const json = await res.json();
    const fields = json?.fields;
    if (!fields || typeof fields !== 'object') return null;
    const out: Record<string, any> = {};
    Object.entries(fields).forEach(([k, v]) => {
      out[k] = decodeFirestoreValue(v);
    });
    return out;
  } catch {
    return null;
  }
}

function buildSeedCommitteesStats() {
  const list = dedupeCommitteesForExport((committeesSeed as unknown as CommitteeItem[]) || []);
  const byEntityMap = new Map<string, { total: number; completed: number; inProgress: number; delayed: number }>();
  const byDivisionMap = new Map<string, { total: number; completed: number; inProgress: number; delayed: number }>();
  const temp = { total: 0, completed: 0, inProgress: 0, delayed: 0 };
  const perm = { total: 0, completed: 0, inProgress: 0, delayed: 0 };

  let total = 0;
  let completed = 0;
  let inProgress = 0;
  let delayed = 0;

  list.forEach((c) => {
    total++;
    const status = normalizeCommitteeStatus(c.status || c.statusRaw, c.legalRecommendations, c.notes, c.headResponse, c);
    const isPerm = Boolean(c.isPermanent || c.permanentKey || (c.type && String(c.type).includes('دائم')));
    const target = isPerm ? perm : temp;
    target.total++;

    const entity = resolveCommitteeWorkplace(c) || 'غير محدد';
    const supDiv = getSupervisingDivision(entity)?.divisionName || 'مقر الشركة / عام';
    if (!byEntityMap.has(entity)) {
      byEntityMap.set(entity, { total: 0, completed: 0, inProgress: 0, delayed: 0 });
    }
    if (!byDivisionMap.has(supDiv)) {
      byDivisionMap.set(supDiv, { total: 0, completed: 0, inProgress: 0, delayed: 0 });
    }
    const bucket = byEntityMap.get(entity)!;
    const divBucket = byDivisionMap.get(supDiv)!;
    bucket.total++;
    divBucket.total++;

    if (status === 'منجز') {
      completed++;
      target.completed++;
      bucket.completed++;
      divBucket.completed++;
    } else if (status === 'متأخر') {
      delayed++;
      target.delayed++;
      bucket.delayed++;
      divBucket.delayed++;
    } else {
      inProgress++;
      target.inProgress++;
      bucket.inProgress++;
      divBucket.inProgress++;
    }
  });

  const toBuckets = (m: Map<string, { total: number; completed: number; inProgress: number; delayed: number }>): StatsBucket[] =>
    Array.from(m.entries())
      .map(([name, b]) => ({
        name,
        ...b,
        completionRate: b.total ? Math.round((b.completed / b.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total);

  return {
    total,
    completed,
    inProgress,
    delayed,
    completionRate: total ? Math.round((completed / total) * 100) : 0,
    temporary: temp,
    permanent: perm,
    byEntity: toBuckets(byEntityMap),
    byDivision: toBuckets(byDivisionMap),
  };
}

function buildSeedMinisterReportStats() {
  const items: any[] = Array.isArray((ministerSeedRaw as any)?.items) ? (ministerSeedRaw as any).items : [];
  const byEntityMap = new Map<string, { total: number; completed: number; inProgress: number; delayed: number }>();
  let total = 0;
  let completed = 0;
  let inProgress = 0;
  let delayed = 0;

  items.forEach((it) => {
    total++;
    const s = `${it.executionStatus || ''} ${it.rawStatus || ''}`.trim();
    const isDelayed = s.includes('غير منجز') || s.includes('متأخر') || s.includes('لم ينجز');
    const isDone = !isDelayed && (s.includes('منجز') || s.includes('مكتمل') || s.includes('تم '));
    const ent = String(it.department || 'غير محدد').trim() || 'غير محدد';
    if (!byEntityMap.has(ent)) byEntityMap.set(ent, { total: 0, completed: 0, inProgress: 0, delayed: 0 });
    const b = byEntityMap.get(ent)!;
    b.total++;
    if (isDone) { completed++; b.completed++; }
    else if (isDelayed) { delayed++; b.delayed++; }
    else { inProgress++; b.inProgress++; }
  });

  return {
    total,
    completed,
    inProgress,
    delayed,
    completionRate: total ? Math.round((completed / total) * 100) : 0,
    byEntity: Array.from(byEntityMap.entries())
      .map(([name, b]) => ({
        name,
        ...b,
        completionRate: b.total ? Math.round((b.completed / b.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total),
  };
}

function buildSeedGeneratorsStats() {
  const list: any[] = Array.isArray(generatorsSeedRaw) ? (generatorsSeedRaw as any[]) : [];
  const months = Array.from(new Set(list.map((g) => String(g.month || '')).filter(Boolean))).sort((a, b) => b.localeCompare(a));
  const latestMonth = months[0] || '';
  const latestRows = latestMonth ? list.filter((g) => String(g.month || '') === latestMonth) : list;
  const registeredCount = latestRows.reduce((a, g) => a + (Number(g.registeredCount) || 0), 0);
  const suppliedCount = latestRows.reduce((a, g) => a + (Number(g.suppliedCount) || 0), 0);
  const totalCapacityKV = latestRows.reduce((a, g) => a + (Number(g.totalCapacityKV) || 0), 0);
  const totalSuppliedActualLiters = latestRows.reduce((a, g) => a + (Number(g.totalSuppliedActualLiters) || 0), 0);
  const registeredGasOilActual = latestRows.reduce((a, g) => a + (Number(g.registeredGasOilActual) || 0), 0);

  return {
    latestMonth,
    branchesCount: latestRows.length,
    registeredCount,
    suppliedCount,
    supplyRate: registeredCount > 0 ? Math.round((suppliedCount / registeredCount) * 100) : 0,
    totalCapacityKV,
    totalSuppliedActualLiters,
    registeredGasOilActual,
    byBranch: latestRows.map((g) => {
      const reg = Number(g.registeredCount) || 0;
      const sup = Number(g.suppliedCount) || 0;
      return {
        name: String(g.province || 'غير محدد'),
        registeredCount: reg,
        suppliedCount: sup,
        supplyRate: reg > 0 ? Math.round((sup / reg) * 100) : 0,
        totalCapacityKV: Number(g.totalCapacityKV) || 0,
        totalSuppliedActualLiters: Number(g.totalSuppliedActualLiters) || 0,
      };
    }),
  };
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

function getBaghdadDateStr(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Baghdad',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get('mode') === 'live' ? 'live' : 'previous_completed_day';
  const todayBaghdad = getBaghdadDateStr(0);
  const yesterdayBaghdad = getBaghdadDateStr(-1);
  const summaryDoc = await fetchFirestoreDoc('system_settings/public_stats_summary');

  const snapshotsObj =
    summaryDoc?.dailySnapshots && typeof summaryDoc.dailySnapshots === 'object'
      ? summaryDoc.dailySnapshots
      : {};

  // استخراج جميع اللقطات اليومية المكتملة للأيام السابقة (أقدم من اليوم الحالي بتوقيت بغداد) مرتّبة من الأحدث للأقدم
  const previousDayKeys = Object.keys(snapshotsObj)
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && k < todayBaghdad)
    .sort((a, b) => b.localeCompare(a));

  const latestPrevCommitteesKey = previousDayKeys.find(
    (k) =>
      snapshotsObj[k]?.committees &&
      typeof snapshotsObj[k].committees === 'object' &&
      typeof snapshotsObj[k].committees.total === 'number'
  );
  const latestPrevInquiriesKey = previousDayKeys.find(
    (k) =>
      snapshotsObj[k]?.inquiries &&
      typeof snapshotsObj[k].inquiries === 'object' &&
      typeof snapshotsObj[k].inquiries.total === 'number'
  );
  const latestPrevMinisterKey = previousDayKeys.find(
    (k) =>
      snapshotsObj[k]?.ministerReport &&
      typeof snapshotsObj[k].ministerReport === 'object' &&
      typeof snapshotsObj[k].ministerReport.total === 'number'
  );
  const latestPrevGeneratorsKey = previousDayKeys.find(
    (k) =>
      snapshotsObj[k]?.generators &&
      typeof snapshotsObj[k].generators === 'object' &&
      typeof snapshotsObj[k].generators.registeredCount === 'number'
  );

  const emptyInquiries = {
    total: 0,
    completed: 0,
    inProgress: 0,
    delayed: 0,
    completionRate: 0,
    byDivision: [],
    byEntity: [],
  };

  let committees: any;
  let inquiries: any;
  let ministerReport: any;
  let generators: any;
  let reportDate = yesterdayBaghdad;
  let updatedAt: string;

  if (mode === 'live') {
    committees =
      summaryDoc?.committees && typeof summaryDoc.committees === 'object' && typeof summaryDoc.committees.total === 'number'
        ? summaryDoc.committees
        : buildSeedCommitteesStats();
    inquiries =
      summaryDoc?.inquiries && typeof summaryDoc.inquiries === 'object' && typeof summaryDoc.inquiries.total === 'number'
        ? summaryDoc.inquiries
        : emptyInquiries;
    ministerReport =
      summaryDoc?.ministerReport && typeof summaryDoc.ministerReport === 'object' && typeof summaryDoc.ministerReport.total === 'number'
        ? summaryDoc.ministerReport
        : buildSeedMinisterReportStats();
    generators =
      summaryDoc?.generators && typeof summaryDoc.generators === 'object' && typeof summaryDoc.generators.registeredCount === 'number'
        ? summaryDoc.generators
        : buildSeedGeneratorsStats();
    reportDate = todayBaghdad;
    updatedAt =
      summaryDoc?.updatedAt ||
      summaryDoc?.committeesUpdatedAt ||
      summaryDoc?.inquiriesUpdatedAt ||
      new Date().toISOString();
  } else {
    // الوضع الافتراضي: عرض آخر تفعيل لليوم السابق المنتهي (وليس اليوم الحالي غير المنتهي)
    const prevCommSnap = latestPrevCommitteesKey ? snapshotsObj[latestPrevCommitteesKey] : null;
    const prevInqSnap = latestPrevInquiriesKey ? snapshotsObj[latestPrevInquiriesKey] : null;
    const prevMinSnap = latestPrevMinisterKey ? snapshotsObj[latestPrevMinisterKey] : null;
    const prevGenSnap = latestPrevGeneratorsKey ? snapshotsObj[latestPrevGeneratorsKey] : null;

    committees = prevCommSnap?.committees
      ? prevCommSnap.committees
      : summaryDoc?.committees && typeof summaryDoc.committees === 'object' && typeof summaryDoc.committees.total === 'number'
        ? summaryDoc.committees
        : buildSeedCommitteesStats();

    inquiries = prevInqSnap?.inquiries
      ? prevInqSnap.inquiries
      : summaryDoc?.inquiries && typeof summaryDoc.inquiries === 'object' && typeof summaryDoc.inquiries.total === 'number'
        ? summaryDoc.inquiries
        : emptyInquiries;

    ministerReport = prevMinSnap?.ministerReport
      ? prevMinSnap.ministerReport
      : summaryDoc?.ministerReport && typeof summaryDoc.ministerReport === 'object' && typeof summaryDoc.ministerReport.total === 'number'
        ? summaryDoc.ministerReport
        : buildSeedMinisterReportStats();

    generators = prevGenSnap?.generators
      ? prevGenSnap.generators
      : summaryDoc?.generators && typeof summaryDoc.generators === 'object' && typeof summaryDoc.generators.registeredCount === 'number'
        ? summaryDoc.generators
        : buildSeedGeneratorsStats();

    reportDate =
      [latestPrevCommitteesKey, latestPrevInquiriesKey, latestPrevMinisterKey, latestPrevGeneratorsKey]
        .filter(Boolean)
        .sort((a, b) => String(b).localeCompare(String(a)))[0] ||
      yesterdayBaghdad;

    updatedAt =
      prevCommSnap?.updatedAt ||
      prevInqSnap?.updatedAt ||
      prevMinSnap?.updatedAt ||
      prevGenSnap?.updatedAt ||
      summaryDoc?.updatedAt ||
      `${reportDate}T23:59:59+03:00`;
  }

  return NextResponse.json(
    {
      ok: true,
      source: 'قسم التنسيق والمتابعة المركزي — شركة توزيع المنتجات النفطية',
      readOnly: true,
      periodType: mode,
      reportDate,
      currentBaghdadDate: todayBaghdad,
      updatedAt,
      committees,
      inquiries,
      ministerReport,
      generators,
    },
    {
      status: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Cache-Control': 'public, max-age=30, stale-while-revalidate=60',
      },
    }
  );
}
