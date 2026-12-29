import { NextResponse } from 'next/server';
import committeesSeed from '@/data/committees_2026_seed.json';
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

export async function GET() {
  const summaryDoc = await fetchFirestoreDoc('system_settings/public_stats_summary');

  const committees =
    summaryDoc?.committees && typeof summaryDoc.committees === 'object' && typeof summaryDoc.committees.total === 'number'
      ? summaryDoc.committees
      : buildSeedCommitteesStats();

  const inquiries =
    summaryDoc?.inquiries && typeof summaryDoc.inquiries === 'object' && typeof summaryDoc.inquiries.total === 'number'
      ? summaryDoc.inquiries
      : {
          total: 0,
          completed: 0,
          inProgress: 0,
          delayed: 0,
          completionRate: 0,
          byDivision: [],
          byEntity: [],
        };

  const updatedAt =
    summaryDoc?.updatedAt ||
    summaryDoc?.committeesUpdatedAt ||
    summaryDoc?.inquiriesUpdatedAt ||
    new Date().toISOString();

  return NextResponse.json(
    {
      ok: true,
      source: 'قسم التنسيق والمتابعة المركزي — شركة توزيع المنتجات النفطية',
      readOnly: true,
      updatedAt,
      committees,
      inquiries,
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
