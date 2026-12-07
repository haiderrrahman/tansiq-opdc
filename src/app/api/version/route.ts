import { NextResponse } from 'next/server';
import { RELEASES } from '@/lib/releaseNotes';

export const dynamic = 'force-dynamic';

/** رقم النسخة المنشورة حالياً — تقارنه الواجهة بنسختها لتعرف إن صدر تحديث */
export async function GET() {
  return NextResponse.json(
    {
      v: process.env.NEXT_PUBLIC_BUILD_ID || '',
      // سبب التحديث: آخر إصدار منشور (يظهر بنافذة «يتوفر تحديث جديد» قبل الضغط على تحديث)
      version: RELEASES[0]?.version || '',
      title: RELEASES[0]?.title || '',
      items: (RELEASES[0]?.items || []).slice(0, 4),
    },
    { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } }
  );
}
