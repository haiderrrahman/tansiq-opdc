import { NextRequest, NextResponse } from 'next/server';
import { requireActiveUser, ApiAuthError } from '@/lib/apiAuth';
import { getAdminDb } from '@/lib/firebaseAdmin';
import { db as clientDb } from '@/lib/firebase';
import { collection as clientCollection, getDocs as clientGetDocs } from 'firebase/firestore';
import { isProgrammerRole } from '@/lib/departments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const normName = (v: any) =>
  String(v ?? '')
    .replace(/[إأآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[ًٌٍَُِّْـ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export async function GET(req: NextRequest) {
  try {
    const actor = await requireActiveUser(req);
    const url = new URL(req.url);
    const requestedEmpId = String(url.searchParams.get('employeeId') || '').trim();
    const isPrivileged =
      actor.role === 'admin' ||
      actor.role === 'department_manager' ||
      isProgrammerRole(actor.profile);

    let targetUid = actor.uid;
    let targetProfile: Record<string, any> = actor.profile || {};

    let adminDb: any = null;
    try {
      adminDb = getAdminDb();
    } catch {}

    if (requestedEmpId && requestedEmpId !== actor.uid && isPrivileged && adminDb) {
      targetUid = requestedEmpId;
      try {
        const uSnap = await adminDb.collection('users_login').doc(requestedEmpId).get();
        if (uSnap.exists) targetProfile = uSnap.data() || {};
      } catch {}
    }

    const wantedIds = new Set(
      [
        targetUid,
        targetProfile?.uid,
        targetProfile?.id,
        targetProfile?.officialId,
        targetProfile?.username,
      ]
        .map((x) => String(x || '').trim())
        .filter(Boolean)
    );
    const wantedName = normName(targetProfile?.name || targetProfile?.displayName || '');
    const wantedUsername = String(targetProfile?.username || '').trim().toLowerCase();

    let rows: any[] = [];
    if (adminDb) {
      try {
        const [hubSnap, dirSnap] = await Promise.all([
          adminDb.collection('quality_roster_hub').get().catch(() => ({ docs: [] })),
          adminDb.collection('performance_staff_directory').get().catch(() => ({ docs: [] })),
        ]);
        const byId = new Map<string, any>();
        dirSnap.docs.forEach((d: any) => byId.set(d.id, { id: d.id, firestoreDocId: d.id, ...d.data() }));
        hubSnap.docs.forEach((d: any) => {
          const prev = byId.get(d.id) || {};
          byId.set(d.id, { ...prev, id: d.id, firestoreDocId: d.id, ...d.data() });
        });
        rows = Array.from(byId.values());
      } catch {}
    }
    if (rows.length === 0) {
      try {
        const [hubSnap, dirSnap] = await Promise.all([
          clientGetDocs(clientCollection(clientDb, 'quality_roster_hub')).catch(() => ({ docs: [] })),
          clientGetDocs(clientCollection(clientDb, 'performance_staff_directory')).catch(() => ({ docs: [] })),
        ]);
        const byId = new Map<string, any>();
        dirSnap.docs.forEach((d: any) => byId.set(d.id, { id: d.id, firestoreDocId: d.id, ...d.data() }));
        hubSnap.docs.forEach((d: any) => {
          const prev = byId.get(d.id) || {};
          byId.set(d.id, { ...prev, id: d.id, firestoreDocId: d.id, ...d.data() });
        });
        rows = Array.from(byId.values());
      } catch {}
    }

    const matchRow = (r: any) => {
      if (!r) return false;
      const impMs = r.sheetImportAt ? new Date(r.sheetImportAt).getTime() || 0 : 0;
      const remMs = r.removedBySpssImport ? new Date(r.removedBySpssImport).getTime() || 0 : 0;
      if (r.isDeleted === true && !(impMs > 0 && impMs > remMs)) return false;
      const rIds = [r.id, r.firestoreDocId, r.uid, r.userUid, r.officialId]
        .map((x) => String(x || '').trim())
        .filter(Boolean);
      if (rIds.some((id) => wantedIds.has(id))) return true;
      const rUser = String(r.username || '').trim().toLowerCase();
      if (wantedUsername && rUser && rUser === wantedUsername) return true;
      const rName = normName(r.name || r.fullName || '');
      if (wantedName && rName && (rName === wantedName || rName.startsWith(wantedName) || wantedName.startsWith(rName))) {
        return true;
      }
      return false;
    };

    const staffRow = rows.find(matchRow) || null;
    let sensitive: Record<string, any> = {};

    if (adminDb && staffRow) {
      const sensCandidates = Array.from(
        new Set(
          [staffRow.id, staffRow.firestoreDocId, staffRow.officialId, targetProfile?.officialId, targetUid]
            .map((x) => String(x || '').trim())
            .filter(Boolean)
        )
      );
      for (const sid of sensCandidates) {
        try {
          const sSnap = await adminDb.collection('staff_sensitive').doc(sid).get();
          if (sSnap.exists && sSnap.data()?.values) {
            sensitive = { ...sensitive, ...(sSnap.data()!.values || {}) };
            break;
          }
        } catch {}
      }
      if (Object.keys(sensitive).length === 0 && (staffRow.name || wantedName)) {
        try {
          const exactName = String(staffRow.name || targetProfile?.name || '').trim();
          if (exactName) {
            const qSens = await adminDb.collection('staff_sensitive').where('name', '==', exactName).limit(2).get();
            qSens.docs.forEach((d: any) => {
              if (d.data()?.values) sensitive = { ...sensitive, ...(d.data().values || {}) };
            });
          }
        } catch {}
      }
    }

    return NextResponse.json({
      ok: true,
      staffRow,
      sensitive,
    });
  } catch (err: any) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    console.error('[GET /api/staff/my-sheet] error:', err);
    return NextResponse.json({ ok: false, error: 'تعذر جلب بيانات جدول الملاك' }, { status: 500 });
  }
}
