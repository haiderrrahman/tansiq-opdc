import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';
import { getServerActor } from '@/lib/serverActor';
import seedGenerators from '@/data/generators_seed.json';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const actor = await getServerActor(req);
  if (!actor?.isProgrammer) return NextResponse.json({ ok: false, error: 'مرفوض: للمبرمج فقط' }, { status: 403 });
  try {
    let adminDb: any;
    try {
      adminDb = getAdminDb();
    } catch (e: any) {
      return NextResponse.json({ ok: false, error: 'Firebase Admin not configured: ' + e.message }, { status: 500 });
    }

    const snap = await adminDb.collection('generator_reports').get();
    const batchSize = 400;
    let delBatch = adminDb.batch();
    let delCount = 0;

    for (const d of snap.docs) {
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

    let addBatch = adminDb.batch();
    let addCount = 0;

    for (const item of seedGenerators as any[]) {
      const docId = `gen_${item.month}_${item.province.replace(/[\s/\\.]+/g, '_')}`;
      const ref = adminDb.collection('generator_reports').doc(docId);
      addBatch.set(ref, {
        ...item,
        id: docId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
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
      message: `تم رفع وتثبيت ${addCount} سجل إحصائي للمولدات بنجاح وحذف ${delCount} سجل قديم`,
      count: addCount
    });
  } catch (error: any) {
    console.error('Seed generators error:', error);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}
