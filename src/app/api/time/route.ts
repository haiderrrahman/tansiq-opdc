/** وقت الخادم — يُستخدم لتصحيح تاريخ ووقت الأجهزة التي ساعتها غير مضبوطة (الموقف الصباحي يعتمد تاريخ اليوم) */
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ now: Date.now() }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
}
