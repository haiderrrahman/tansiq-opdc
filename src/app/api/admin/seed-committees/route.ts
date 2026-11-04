import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';
import seedCommittees from '@/data/committees_2026_seed.json';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

    let adminDb: any;
    try {
      adminDb = getAdminDb();
    } catch (e: any) {
      return NextResponse.json({ ok: false, error: 'Firebase Admin not configured on this environment: ' + e.message }, { status: 500 });
    }

    if (token) {
      const adminAuth = getAdminAuth();
      const decoded = await adminAuth.verifyIdToken(token);
      const userDoc = await adminDb.collection('users_login').doc(decoded.uid).get();
      const userData = userDoc.data();
      const role = userData?.role;
      const perms = userData?.permissions;
      const canEdit =
        role === 'admin' ||
        role === 'department_manager' ||
        role === 'director' ||
        userData?.isProgrammer === true ||
        (Array.isArray(perms) && perms.includes('committees')) ||
        (perms && typeof perms === 'object' && ['edit', 'add', 'manager', true].includes(perms.committees)) ||
        (perms && typeof perms === 'object' && ['edit', 'add', 'manager', true].includes(perms.u_investigative_committees));
      if (!canEdit) {
        return NextResponse.json({ ok: false, error: 'صلاحية غير كافية' }, { status: 403 });
      }
    }

    // 1. Delete existing corrupted committees and reset deleted_committees tombstones
    await adminDb.collection('system_settings').doc('deleted_committees').set({ ids: [], updatedAt: new Date().toISOString() }).catch(() => {});
    const oldSnap = await adminDb.collection('committees').get();
    const batchSize = 400;
    let delBatch = adminDb.batch();
    let delCount = 0;

    for (const d of oldSnap.docs) {
      delBatch.delete(d.ref);
      delCount++;
      if (delCount % batchSize === 0) {
        await delBatch.commit();
        delBatch = adminDb.batch();
      }
    }
    if (delCount % batchSize !== 0) {
      await delBatch.commit();
    }

    // 2. Insert the clean committees from seed using deterministic IDs
    let addBatch = adminDb.batch();
    let addCount = 0;

    for (const item of seedCommittees as any[]) {
      const docId = item.id ? String(item.id).trim() : undefined;
      const ref = docId ? adminDb.collection('committees').doc(docId) : adminDb.collection('committees').doc();
      const syncedFollowup = item.followupInquiries ?? item.ourActions ?? '';
      const syncedResponse = item.headResponse ?? item.responses ?? '';
      addBatch.set(ref, {
        ...item,
        id: ref.id,
        seedId: item.id || ref.id,
        followupInquiries: syncedFollowup,
        ourActions: syncedFollowup,
        headResponse: syncedResponse,
        responses: syncedResponse,
        isDeleted: false,
        updatedAt: new Date().toISOString(),
        importedAt: new Date().toISOString(),
      });
      addCount++;
      if (addCount % batchSize === 0) {
        await addBatch.commit();
        addBatch = adminDb.batch();
      }
    }
    if (addCount % batchSize !== 0) {
      await addBatch.commit();
    }

    return NextResponse.json({
      ok: true,
      message: `تم رفع وتثبيت ${addCount} لجنة معتمدة بنجاح وحذف ${delCount} سجل قديم`,
      count: addCount,
    });
  } catch (error: any) {
    console.error('Seed committees error:', error);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}
