import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) throw new Error('غير مصرح');

    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();

    const decoded = await adminAuth.verifyIdToken(token);
    const snap = await adminDb.collection('users_login').doc(decoded.uid).get();
    if (!snap.exists || snap.data()?.role !== 'admin') {
      throw new Error('صلاحية مدير مطلوبة');
    }

    // Delete all committees and their actions subcollections
    const committeesSnap = await adminDb.collection('committees').get();
    let deletedCount = 0;
    
    for (const doc of committeesSnap.docs) {
      // Delete subcollection 'actions'
      const actionsSnap = await doc.ref.collection('actions').get();
      for (const actionDoc of actionsSnap.docs) {
        await actionDoc.ref.delete();
      }
      // Delete document
      await doc.ref.delete();
      deletedCount++;
    }

    return NextResponse.json({ ok: true, message: `Deleted ${deletedCount} committees and their actions.` });
  } catch (error: any) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  }
}
