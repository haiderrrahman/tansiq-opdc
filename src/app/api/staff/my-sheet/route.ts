import { NextRequest, NextResponse } from 'next/server';
import { requireActiveUser, ApiAuthError } from '@/lib/apiAuth';
import { getAdminDb } from '@/lib/firebaseAdmin';
import { db as clientDb } from '@/lib/firebase';
import { collection as clientCollection, getDocs as clientGetDocs } from 'firebase/firestore';
import { isProgrammerRole } from '@/lib/departments';
import { SELF_FILL_FIELDS } from '@/lib/staffSheet';
import { areSameEmployeeNames } from '@/lib/officialHrForms';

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

    const matchingRows = rows.filter(matchRow);
    // نفضل السجل المستورد من ملف الملاك (الذي يحمل sheetImportAt) ثم ندمج حقول sheet من كافة السجلات المطابقة
    matchingRows.sort((a, b) => {
      const aImp = a.sheetImportAt ? new Date(a.sheetImportAt).getTime() || 0 : 0;
      const bImp = b.sheetImportAt ? new Date(b.sheetImportAt).getTime() || 0 : 0;
      return bImp - aImp;
    });
    let staffRow: any = matchingRows[0] ? { ...matchingRows[0], sheet: { ...(matchingRows[0].sheet || {}) } } : null;
    if (staffRow && matchingRows.length > 1) {
      for (const mr of [...matchingRows].reverse()) {
        if (mr?.sheet && typeof mr.sheet === 'object') {
          Object.entries(mr.sheet).forEach(([k, v]) => {
            if (v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '#NULL!') {
              staffRow.sheet[k] = v;
            }
          });
        }
      }
    }
    let sensitive: Record<string, any> = {};

    if (adminDb && staffRow) {
      const sensCandidates = Array.from(
        new Set(
          [
            ...matchingRows.flatMap((r) => [r.id, r.firestoreDocId, r.officialId]),
            targetProfile?.officialId,
            targetUid,
          ]
            .map((x) => String(x || '').trim())
            .filter(Boolean)
        )
      );
      for (const sid of sensCandidates) {
        try {
          const sSnap = await adminDb.collection('staff_sensitive').doc(sid).get();
          if (sSnap.exists && sSnap.data()?.values) {
            Object.entries(sSnap.data()!.values || {}).forEach(([k, v]) => {
              if (v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '#NULL!') {
                sensitive[k] = v;
              }
            });
          }
        } catch {}
      }
      if (staffRow.name || wantedName) {
        try {
          const exactName = String(staffRow.name || targetProfile?.name || '').trim();
          if (exactName) {
            const qSens = await adminDb.collection('staff_sensitive').where('name', '==', exactName).limit(3).get();
            qSens.docs.forEach((d: any) => {
              if (d.data()?.values) {
                Object.entries(d.data().values || {}).forEach(([k, v]) => {
                  if (v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '#NULL!' && !sensitive[k]) {
                    sensitive[k] = v;
                  }
                });
              }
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

    // جمع كافة السجلات المطابقة لصاحب الحساب في quality_roster_hub و performance_staff_directory لضمان عدم ضياع التحديث بين وثائق متعددة لنفس الموظف
    const p: any = actor.profile || {};
    const myIds = new Set(
      [rowId, actor.uid, p.uid, p.id, p.officialId, p.username, String(p.username || '').replace(/\./g, '_')]
        .map((x) => String(x || '').trim())
        .filter(Boolean)
    );
    const strictMyIds = new Set(
      [
        actor.uid,
        p.uid,
        p.id,
        p.officialId,
        p.username,
        String(p.username || '').replace(/\./g, '_'),
        String(p.username || '').replace(/_/g, '.'),
        actor.email ? String(actor.email).split('@')[0].split('--')[0] : '',
      ]
        .map((x) => String(x || '').trim().toLowerCase())
        .filter(Boolean)
    );
    const myUser = String(p.username || (actor.email ? String(actor.email).split('@')[0].split('--')[0] : '') || '')
      .trim()
      .toLowerCase()
      .replace(/\./g, '_');
    const myName = String(p.name || p.fullName || p.displayName || '').trim();

    const [hubSnap, dirSnap] = await Promise.all([
      adminDb.collection('quality_roster_hub').get().catch(() => ({ docs: [] })),
      adminDb.collection('performance_staff_directory').get().catch(() => ({ docs: [] })),
    ]);

    const ownsDoc = (docId: string, d: any): boolean => {
      if (!d) return false;
      const dIds = [docId, d.id, d.uid, d.userUid, d.officialId]
        .map((x) => String(x || '').trim().toLowerCase())
        .filter(Boolean);
      if (dIds.some((x) => strictMyIds.has(x))) return true;
      const dUser = String(d.username || '').trim().toLowerCase().replace(/\./g, '_');
      if (myUser && dUser && myUser === dUser) return true;
      const dName = String(d.name || d.fullName || '').trim();
      if (myName && dName && (normName(myName) === normName(dName) || areSameEmployeeNames(myName, dName))) {
        return true;
      }
      return false;
    };

    const matchedHubDocs = hubSnap.docs.filter((d: any) => ownsDoc(d.id, d.data()));
    const matchedDirDocs = dirSnap.docs.filter((d: any) => ownsDoc(d.id, d.data()));

    if (matchedHubDocs.length === 0 && matchedDirDocs.length === 0) {
      // فحص الوثيقة المطلوبة مباشرة كاحتياط أخير
      const directHub = await adminDb.collection('quality_roster_hub').doc(rowId).get();
      const directDir = !directHub.exists ? await adminDb.collection('performance_staff_directory').doc(rowId).get() : null;
      const directSnap = directHub.exists ? directHub : directDir;
      if (!directSnap || !directSnap.exists) {
        return NextResponse.json({ ok: false, error: 'سجلك غير موجود في جدول الملاك بعد — راجع وحدة الجودة' }, { status: 404 });
      }
      if (!ownsDoc(directSnap.id, directSnap.data())) {
        return NextResponse.json({ ok: false, error: 'لا يمكنك تعديل بيانات موظف آخر' }, { status: 403 });
      }
      if (directHub.exists) matchedHubDocs.push(directHub);
      else if (directDir) matchedDirDocs.push(directDir);
    }

    const primaryDoc =
      [...matchedHubDocs, ...matchedDirDocs].sort((a: any, b: any) => {
        const aImp = a.data()?.sheetImportAt ? new Date(a.data().sheetImportAt).getTime() || 0 : 0;
        const bImp = b.data()?.sheetImportAt ? new Date(b.data().sheetImportAt).getTime() || 0 : 0;
        return bImp - aImp;
      })[0];
    const row: any = primaryDoc.data() || {};
    const canonicalRowId = primaryDoc.id;

    // دمج القيم الحالية من كافة الوثائق المطابقة حتى نعرف الحقول الفارغة بدقة
    const sensVals: Record<string, any> = {};
    const sheet: Record<string, any> = {};
    const allCandSensIds = Array.from(
      new Set(
        [
          canonicalRowId,
          rowId,
          ...matchedHubDocs.map((d: any) => d.id),
          ...matchedDirDocs.map((d: any) => d.id),
          row.officialId,
          p.officialId,
          actor.uid,
        ]
          .map((x) => String(x || '').trim())
          .filter(Boolean)
      )
    );
    for (const d of [...matchedDirDocs, ...matchedHubDocs]) {
      const ds = d.data()?.sheet;
      if (ds && typeof ds === 'object') {
        Object.entries(ds).forEach(([k, v]) => {
          if (v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '#NULL!') {
            sheet[k] = v;
          }
        });
      }
    }
    for (const sid of allCandSensIds) {
      try {
        const sSnap = await adminDb.collection('staff_sensitive').doc(sid).get();
        if (sSnap?.exists && sSnap.data()?.values) {
          Object.entries(sSnap.data().values || {}).forEach(([k, v]) => {
            if (v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '#NULL!') {
              sensVals[k] = v;
            }
          });
        }
      } catch {}
    }
    void myIds;
    const isEmpty = (v: any) => {
      if (v === undefined || v === null) return true;
      const s = String(v).trim();
      return s === '' || s === '#NULL!' || s === '-' || s === '—' || s === 'غير محدد' || s === 'غير مسجل';
    };

    const SAFE_TOP_LEVEL_KEYS = new Set(['name', 'fullName', 'phone', 'education', 'jobTitle', 'birthDate', 'hireDate', 'grade', 'stage']);
    const incomingTopLevel = (body?.topLevel && typeof body.topLevel === 'object') ? body.topLevel : {};
    const incomingExtraFields = (body?.extraFormFields && typeof body.extraFormFields === 'object') ? body.extraFormFields : {};

    const sheetPatch: Record<string, any> = {};
    const sensPatch: Record<string, any> = {};
    const topLevelPatch: Record<string, string> = {};
    const extraPatch: Record<string, any> = {};
    const skipped: string[] = [];

    const selfFieldMap = new Map(SELF_FILL_FIELDS.map((f) => [f.key, f]));
    for (const [k, rawVal] of Object.entries(incoming)) {
      const v = String(rawVal ?? '').trim().slice(0, 300);
      if (!v) continue;
      const def = selfFieldMap.get(k);
      if (def?.sensitive) sensPatch[k] = v;
      else sheetPatch[k] = v;
    }
    for (const [k, rawVal] of Object.entries(incomingTopLevel)) {
      if (!SAFE_TOP_LEVEL_KEYS.has(k)) continue;
      const v = String(rawVal ?? '').trim().slice(0, 200);
      if (v) topLevelPatch[k] = v;
    }
    if (topLevelPatch.fullName && !topLevelPatch.name) {
      topLevelPatch.name = topLevelPatch.fullName;
    } else if (topLevelPatch.name && !topLevelPatch.fullName) {
      topLevelPatch.fullName = topLevelPatch.name;
    }
    const nowIso = new Date().toISOString();
    for (const [k, rawObj] of Object.entries(incomingExtraFields)) {
      if (!rawObj || typeof rawObj !== 'object') continue;
      const v = String((rawObj as any).value ?? '').trim().slice(0, 300);
      if (!v) continue;
      extraPatch[k] = {
        label: String((rawObj as any).label || k).slice(0, 120),
        value: v,
        formId: String((rawObj as any).formId || ''),
        formTitle: String((rawObj as any).formTitle || '').slice(0, 150),
        updatedAt: nowIso,
      };
    }

    if (
      !Object.keys(sheetPatch).length &&
      !Object.keys(sensPatch).length &&
      !Object.keys(topLevelPatch).length &&
      !Object.keys(extraPatch).length
    ) {
      return NextResponse.json({ ok: false, error: 'لا توجد قيم للحفظ' }, { status: 400 });
    }

    const nowMs = Date.now();
    if (Object.keys(sheetPatch).length || Object.keys(topLevelPatch).length || Object.keys(extraPatch).length) {
      const payload: Record<string, any> = {
        ...topLevelPatch,
        updatedAt: nowIso,
        updatedAtMs: nowMs,
        selfFilledAt: nowIso,
      };
      if (Object.keys(sheetPatch).length) payload.sheet = sheetPatch;
      if (Object.keys(extraPatch).length) payload.extraFormFields = extraPatch;

      const hubTargets = matchedHubDocs.length > 0 ? matchedHubDocs.map((d: any) => d.id) : [canonicalRowId];
      for (const hid of Array.from(new Set([...hubTargets, rowId].filter(Boolean)))) {
        const hRef = adminDb.collection('quality_roster_hub').doc(hid);
        const hSnap = matchedHubDocs.some((d: any) => d.id === hid) ? { exists: true } : await hRef.get().catch(() => ({ exists: false }));
        if (hSnap.exists) {
          await hRef.set(payload, { merge: true });
        }
        const mRef = adminDb.collection('developer_chats').doc('quality_roster_hub').collection('messages').doc(hid);
        const m = await mRef.get().catch(() => null);
        if (m?.exists) await mRef.set(payload, { merge: true }).catch(() => null);
      }
      for (const dDoc of matchedDirDocs) {
        await adminDb.collection('performance_staff_directory').doc(dDoc.id).set(payload, { merge: true }).catch(() => null);
      }

      // مزامنة ثنائية الاتجاه مع حساب المستخدم (users_login/{uid} و users_login/{username})
      if (Object.keys(topLevelPatch).length > 0) {
        const userLoginPatch: Record<string, any> = {
          ...topLevelPatch,
          updatedAt: nowIso,
          _localUpdated: nowMs,
        };
        if (topLevelPatch.name) {
          userLoginPatch.displayName = topLevelPatch.name;
        }
        const loginIds = Array.from(
          new Set(
            [
              actor.uid,
              row.uid,
              row.userUid,
              p.username,
              row.username,
            ]
              .map((x) => String(x || '').trim())
              .filter(Boolean)
          )
        );
        for (const lid of loginIds) {
          try {
            const uRef = adminDb.collection('users_login').doc(lid);
            const uSnap = await uRef.get().catch(() => null);
            if (uSnap?.exists) {
              await uRef.set(userLoginPatch, { merge: true });
            }
          } catch {}
        }

        // إذا تغيّر اسم مسؤول شعبة أو وحدة، نحدّث اسمه في الهيكلية التنظيمية وبطاقات الصفحة الرئيسية تلقائياً
        const oldName = String(row.name || p.name || '').trim();
        const newName = String(topLevelPatch.name || '').trim();
        if (oldName && newName && normName(oldName) !== normName(newName)) {
          try {
            const replaceHeadName = (headStr: any) => {
              const s = String(headStr || '').trim();
              if (!s) return s;
              const cleanHead = s.replace(/^(السيد\/ة|السيد|السيدة)\s+/, '').trim();
              if (normName(cleanHead) === normName(oldName) || normName(cleanHead).includes(normName(oldName))) {
                const prefixMatch = s.match(/^(السيد\/ة|السيد|السيدة)\s+/);
                return prefixMatch ? `${prefixMatch[1]} ${newName}` : newName;
              }
              return s;
            };

            const orgRef = adminDb.collection('system_settings').doc('org_chart');
            const orgSnap = await orgRef.get().catch(() => null);
            if (orgSnap?.exists) {
              const orgData: any = orgSnap.data() || {};
              let orgChanged = false;
              if (Array.isArray(orgData.branches)) {
                orgData.branches = orgData.branches.map((b: any) => {
                  const nextHead = replaceHeadName(b.head);
                  let changed = nextHead !== b.head;
                  const nextUnits = Array.isArray(b.units)
                    ? b.units.map((u: any) => {
                        const nuHead = replaceHeadName(u.head);
                        if (nuHead !== u.head) changed = true;
                        return nuHead !== u.head ? { ...u, head: nuHead } : u;
                      })
                    : b.units;
                  if (changed) orgChanged = true;
                  return changed ? { ...b, head: nextHead, units: nextUnits } : b;
                });
              }
              if (Array.isArray(orgData.verticalUnits)) {
                orgData.verticalUnits = orgData.verticalUnits.map((vu: any) => {
                  const nextHead = replaceHeadName(vu.head);
                  if (nextHead !== vu.head) {
                    orgChanged = true;
                    return { ...vu, head: nextHead };
                  }
                  return vu;
                });
              }
              if (orgChanged) {
                await orgRef.set({ ...orgData, updatedAt: nowIso }, { merge: true }).catch(() => null);
              }
            }

            const portalRef = adminDb.collection('system_settings').doc('main_portal_divisions');
            const portalSnap = await portalRef.get().catch(() => null);
            if (portalSnap?.exists) {
              const portalData: any = portalSnap.data() || {};
              let portalChanged = false;
              Object.keys(portalData).forEach((k) => {
                const item = portalData[k];
                if (item && typeof item === 'object' && typeof item.subtitle === 'string') {
                  if (normName(item.subtitle).includes(normName(oldName))) {
                    portalData[k] = {
                      ...item,
                      subtitle: item.subtitle.replace(oldName, newName),
                    };
                    portalChanged = true;
                  }
                }
              });
              if (portalChanged) {
                await portalRef.set(portalData, { merge: true }).catch(() => null);
              }
            }
          } catch {}
        }
      }
    }
    if (Object.keys(sensPatch).length) {
      const sensTargets = Array.from(new Set([canonicalRowId, rowId, row.officialId, p.officialId].map((x) => String(x || '').trim()).filter(Boolean)));
      for (const stId of sensTargets) {
        await adminDb.collection('staff_sensitive').doc(stId).set(
          { name: row.name || p.name || '', values: sensPatch, updatedAt: nowIso },
          { merge: true }
        );
      }
    }
    await adminDb.collection('activity_logs').add({
      action: 'إكمال بيانات شخصية من الملف الشخصي',
      details: `أكمل (${row.name || p.name || ''}) الحقول: ${SELF_FILL_FIELDS.filter((f) => f.key in sheetPatch || f.key in sensPatch).map((f) => f.label).join('، ')}`,
      userName: p.name || '', uid: actor.uid, category: 'data_edit', type: 'self_fill', timestamp: nowIso, createdAt: nowIso,
    }).catch(() => null);

    return NextResponse.json({ ok: true, rowId: canonicalRowId, sheet: sheetPatch, sensitive: sensPatch, skipped, savedAt: nowIso });
  } catch (err: any) {
    if (err instanceof ApiAuthError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    console.error('[POST /api/staff/my-sheet] error:', err);
    return NextResponse.json({ ok: false, error: 'تعذر حفظ البيانات' }, { status: 500 });
  }
}
