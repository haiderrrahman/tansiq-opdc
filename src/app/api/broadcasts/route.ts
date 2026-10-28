import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebaseAdmin';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const adminDb = getAdminDb();
    const type = req.nextUrl.searchParams.get('type') || '';
    const department = req.nextUrl.searchParams.get('department') || '';
    const isAdmin = req.nextUrl.searchParams.get('isAdmin') === '1';
    const broadcastId = req.nextUrl.searchParams.get('broadcastId') || '';

    // If broadcastId is specified, fetch responses for that broadcast
    if (broadcastId) {
      const resSnap = await adminDb
        .collection('admin_broadcast_responses')
        .where('broadcastId', '==', broadcastId)
        .get();
      const responses = resSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      return NextResponse.json({ ok: true, responses });
    }

    let queryRef: FirebaseFirestore.Query = adminDb.collection('admin_broadcasts');
    if (type) {
      queryRef = queryRef.where('type', '==', type);
    }

    const snap = await queryRef.get();
    let broadcasts = snap.docs.map(d => ({ id: d.id, ...d.data() as any }));

    if (type === 'stationery' && !isAdmin && department && department !== 'الإدارة والحاسبة') {
      broadcasts = broadcasts.filter((b: any) => b.department === department);
    } else if (type === 'instruction' && !isAdmin && department) {
      broadcasts = broadcasts.filter(
        (b: any) => b.status === 'published' && Array.isArray(b.targetedBranches) && b.targetedBranches.includes(department)
      );
    }

    broadcasts.sort((a: any, b: any) => {
      const aSec = a.timestamp?.seconds || a.timestamp?._seconds || (a.createdAtIso ? new Date(a.createdAtIso).getTime() / 1000 : 0) || 0;
      const bSec = b.timestamp?.seconds || b.timestamp?._seconds || (b.createdAtIso ? new Date(b.createdAtIso).getTime() / 1000 : 0) || 0;
      return bSec - aSec;
    });

    return NextResponse.json({ ok: true, broadcasts });
  } catch (err: any) {
    console.error('[GET /api/broadcasts] error:', err);
    return NextResponse.json(
      { ok: false, error: err?.message || 'حدث خطأ في جلب البيانات' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body.action || 'create_broadcast';
    const adminDb = getAdminDb();

    if (action === 'create_broadcast') {
      const title = String(body.title || '').trim();
      if (!title) {
        return NextResponse.json({ ok: false, error: 'عنوان الطلب مطلوب' }, { status: 400 });
      }

      const payload: Record<string, any> = {
        title,
        details: String(body.details || '').trim(),
        type: String(body.type || 'stationery'),
        category: String(body.category || 'stationery'),
        urgency: String(body.urgency || 'normal'),
        status: String(body.status || 'new'),
        adminNotes: String(body.adminNotes || ''),
        timestamp: FieldValue.serverTimestamp(),
        createdAtIso: new Date().toISOString(),
        createdBy: String(body.createdBy || 'موظف الشعبة'),
        creatorId: String(body.creatorId || ''),
        department: String(body.department || 'المتابعة المركزية'),
      };

      const docRef = await adminDb.collection('admin_broadcasts').add(payload);
      return NextResponse.json({
        ok: true,
        id: docRef.id,
        broadcast: {
          id: docRef.id,
          ...payload,
          timestamp: { seconds: Math.floor(Date.now() / 1000) },
        },
      });
    }

    if (action === 'submit_response') {
      const broadcastId = String(body.broadcastId || '').trim();
      const department = String(body.department || '').trim();
      const content = String(body.content || '').trim();
      const submittedBy = String(body.submittedBy || 'موظف');

      if (!broadcastId || !content) {
        return NextResponse.json({ ok: false, error: 'البيانات غير مكتملة' }, { status: 400 });
      }

      const existingSnap = await adminDb
        .collection('admin_broadcast_responses')
        .where('broadcastId', '==', broadcastId)
        .where('department', '==', department)
        .limit(1)
        .get();

      if (!existingSnap.empty) {
        const docId = existingSnap.docs[0].id;
        await adminDb.collection('admin_broadcast_responses').doc(docId).set(
          {
            content,
            updatedAt: FieldValue.serverTimestamp(),
            updatedBy: submittedBy,
          },
          { merge: true }
        );
        return NextResponse.json({ ok: true, id: docId });
      } else {
        const docRef = await adminDb.collection('admin_broadcast_responses').add({
          broadcastId,
          department,
          content,
          timestamp: FieldValue.serverTimestamp(),
          submittedBy,
        });
        return NextResponse.json({ ok: true, id: docRef.id });
      }
    }

    if (action === 'update_status') {
      const id = String(body.id || '').trim();
      if (!id) {
        return NextResponse.json({ ok: false, error: 'معرف الطلب مفقود' }, { status: 400 });
      }

      const updatePayload: Record<string, any> = {
        status: String(body.status || 'new'),
        adminUpdatedBy: String(body.adminUpdatedBy || 'شعبة الإدارة والحاسبة'),
        adminUpdatedAt: FieldValue.serverTimestamp(),
      };
      if (body.adminNotes !== undefined) {
        updatePayload.adminNotes = String(body.adminNotes || '');
      }

      await adminDb.collection('admin_broadcasts').doc(id).set(updatePayload, { merge: true });
      return NextResponse.json({ ok: true });
    }

    if (action === 'publish_circular') {
      const id = String(body.id || '').trim();
      const targetedBranches = Array.isArray(body.targetedBranches) ? body.targetedBranches : [];
      if (!id) {
        return NextResponse.json({ ok: false, error: 'معرف التعميم مفقود' }, { status: 400 });
      }

      await adminDb.collection('admin_broadcasts').doc(id).set(
        {
          status: 'published',
          targetedBranches,
          readReceipts: {},
        },
        { merge: true }
      );
      return NextResponse.json({ ok: true });
    }

    if (action === 'mark_read') {
      const id = String(body.id || '').trim();
      const department = String(body.department || '').trim();
      if (!id || !department) {
        return NextResponse.json({ ok: false, error: 'بيانات القراءة ناقصة' }, { status: 400 });
      }

      await adminDb.collection('admin_broadcasts').doc(id).update({
        [`readReceipts.${department}`]: new Date().toISOString(),
      });
      return NextResponse.json({ ok: true });
    }

    if (action === 'delete_broadcast') {
      const id = String(body.id || '').trim();
      if (!id) {
        return NextResponse.json({ ok: false, error: 'معرف الطلب مفقود' }, { status: 400 });
      }

      await adminDb.collection('admin_broadcasts').doc(id).delete();
      const resSnap = await adminDb
        .collection('admin_broadcast_responses')
        .where('broadcastId', '==', id)
        .get();
      const batch = adminDb.batch();
      resSnap.docs.forEach(d => batch.delete(d.ref));
      if (!resSnap.empty) {
        await batch.commit();
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, error: 'عملية غير معروفة' }, { status: 400 });
  } catch (err: any) {
    console.error('[POST /api/broadcasts] error:', err);
    return NextResponse.json(
      { ok: false, error: err?.message || 'حدث خطأ أثناء تنفيذ العملية' },
      { status: 500 }
    );
  }
}

