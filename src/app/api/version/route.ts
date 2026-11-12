import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/** رقم النسخة المنشورة حالياً — تقارنه الواجهة بنسختها لتعرف إن صدر تحديث */
export async function GET() {
  return NextResponse.json(
    { v: process.env.NEXT_PUBLIC_BUILD_ID || '' },
    { headers: { 'Cache-Control': 'no-store, max-age=0' } }
  );
}
