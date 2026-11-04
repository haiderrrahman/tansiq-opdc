import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebaseAdmin';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!body || (!body.action && !body.activity)) {
      return NextResponse.json({ success: false, error: 'Action is required' }, { status: 400 });
    }

    let adminDb: any = null;
    try {
      adminDb = getAdminDb();
    } catch (_) {}

    const nowIso = new Date().toISOString();
    const payload = {
      ...body,
      createdAt: body.createdAt || nowIso,
      date: body.date || nowIso.split('T')[0],
      updatedAt: nowIso,
    };

    if (adminDb) {
      try {
        const docRef = await adminDb.collection('activity_logs').add({
          ...payload,
          timestamp: FieldValue.serverTimestamp(),
        });
        return NextResponse.json({ success: true, id: docRef.id });
      } catch (adminErr) {
        console.warn('adminDb activity_log write error:', adminErr);
      }
    }

    return NextResponse.json({ success: true, fallback: true });
  } catch (err: any) {
    console.error('Error in /api/activity-log:', err);
    return NextResponse.json({ success: false, error: err?.message || 'Server error' }, { status: 500 });
  }
}

