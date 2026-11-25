import { NextRequest, NextResponse } from 'next/server';
import { requireActiveUser, ApiAuthError } from '@/lib/apiAuth';
import { getAdminDb } from '@/lib/firebaseAdmin';
import { db as clientDb } from '@/lib/firebase';
import { collection as clientCollection, getDocs as clientGetDocs } from 'firebase/firestore';
import { isProgrammerRole } from '@/lib/departments';
import { SELF_FILL_FIELDS } from '@/lib/staffSheet';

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

/**
 * إكمال الموظف لنواقص بياناته الشخصية بنفسه.
 * يقبل فقط مفاتيح SELF_FILL_FIELDS، وفقط إذا كانت فارغة حالياً، وفقط على سجل الملاك الخاص بصاحب الحساب.
 */
export async function POST(req: NextRequest) {
  try {
    const actor = await requireActiveUser(req);
    const body = await req.json().catch(() => ({}));
    const rowId = String(body?.rowId || '').trim();
    const incoming = (body?.values && typeof body.values === 'object') ? body.values : {};
    if (!rowId || !/^[A-Za-z0-9_\-\u0600-\u06FF.]{1,200}$/.test(rowId)) {
      return NextResponse.json({ ok: false, error: 'سجل غير صالح' }, { status: 400 });
    }
    let adminDb: any = null;
    try { adminDb = getAdminDb(); } catch {}
    if (!adminDb) {
      return NextResponse.json({ ok: false, error: 'الحفظ من الملف الشخصي يحتاج إعداد مفتاح الخادم (firebase-admin) — راجع وحدة الجودة لإكمال البيانات' }, { status: 503 });
    }

    // سجل الموظف: quality_roster_hub أولاً ثم performance_staff_directory
    let col = 'quality_roster_hub';
    let snap = await adminDb.collection(col).doc(rowId).get();
    if (!snap.exists) {
      col = 'performance_staff_directory';
      snap = await adminDb.collection(col).doc(rowId).get();
    }
    if (!snap.exists) {
      return NextResponse.json({ ok: false, error: 'سجلك غير موجود في جدول الملاك بعد — راجع وحدة الجودة' }, { status: 404 });
    }
    const row: any = snap.data() || {};

    // التحقق من أن السجل يعود لصاحب الحساب (بالمعرّف أو اسم المستخدم أو الاسم الكامل المطابق تماماً)
    const p: any = actor.profile || {};
    const myIds = new Set([actor.uid, p.uid, p.id, p.officialId, p.username].map((x) => String(x || '').trim()).filter(Boolean));
    const rowIds = [rowId, row.id, row.uid, row.userUid, row.officialId].map((x) => String(x || '').trim()).filter(Boolean);
    const myUser = String(p.username || '').trim().toLowerCase();
    const rowUser = String(row.username || '').trim().toLowerCase();
    const myName = normName(p.name || p.displayName || '');
    const rowName = normName(row.name || row.fullName || '');
    const owns = rowIds.some((x) => myIds.has(x)) || (myUser && rowUser && myUser === rowUser) || (myName && rowName && myName === rowName);
    if (!owns) {
      return NextResponse.json({ ok: false, error: 'لا يمكنك تعديل بيانات موظف آخر' }, { status: 403 });
    }

    let sensSnap: any = null;
    try { sensSnap = await adminDb.collection('staff_sensitive').doc(rowId).get(); } catch {}
    const sensVals: Record<string, any> = (sensSnap?.exists && sensSnap.data()?.values) || {};
    const sheet: Record<string, any> = row.sheet || {};
    const isEmpty = (v: any) => v === undefined || v === null || String(v).trim() === '' || String(v).trim() === '#NULL!';

    const sheetPatch: Record<string, any> = {};
    const sensPatch: Record<string, any> = {};
    const skipped: string[] = [];
    for (const f of SELF_FILL_FIELDS) {
      if (!(f.key in incoming)) continue;
      const v = String(incoming[f.key] ?? '').trim().slice(0, 300);
      if (!v) continue;
      const current = f.sensitive ? (sensVals[f.key] ?? sheet[f.key]) : (sheet[f.key] ?? sensVals[f.key]);
      if (!isEmpty(current)) { skipped.push(f.label); continue; } // الحقل مسجل مسبقاً: تعديله من وحدة الجودة فقط
      if (f.sensitive) sensPatch[f.key] = v; else sheetPatch[f.key] = v;
    }
    if (!Object.keys(sheetPatch).length && !Object.keys(sensPatch).length) {
      return NextResponse.json({ ok: false, error: skipped.length ? `هذه الحقول مسجلة مسبقاً: ${skipped.join('، ')}` : 'لا توجد قيم للحفظ' }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    if (Object.keys(sheetPatch).length) {
      const payload = { sheet: sheetPatch, updatedAt: nowIso, updatedAtMs: nowMs, selfFilledAt: nowIso };
      await adminDb.collection(col).doc(rowId).set(payload, { merge: true });
      if (col === 'quality_roster_hub') {
        const mRef = adminDb.collection('developer_chats').doc('quality_roster_hub').collection('messages').doc(rowId);
        const m = await mRef.get().catch(() => null);
        if (m?.exists) await mRef.set(payload, { merge: true }).catch(() => null);
      }
    }
    if (Object.keys(sensPatch).length) {
      await adminDb.collection('staff_sensitive').doc(rowId).set({ name: row.name || p.name || '', values: sensPatch, updatedAt: nowIso }, { merge: true });
    }
    await adminDb.collection('activity_logs').add({
      action: 'إكمال بيانات شخصية من الملف الشخصي',
      details: `أكمل (${row.name || p.name || ''}) الحقول: ${SELF_FILL_FIELDS.filter((f) => f.key in sheetPatch || f.key in sensPatch).map((f) => f.label).join('، ')}`,
      userName: p.name || '', uid: actor.uid, category: 'data_edit', type: 'self_fill', timestamp: nowIso, createdAt: nowIso,
    }).catch(() => null);

    return NextResponse.json({ ok: true, sheet: sheetPatch, sensitive: sensPatch, skipped, savedAt: nowIso });
  } catch (err: any) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    console.error('[POST /api/staff/my-sheet] error:', err);
    return NextResponse.json({ ok: false, error: 'تعذر حفظ البيانات' }, { status: 500 });
  }
}
