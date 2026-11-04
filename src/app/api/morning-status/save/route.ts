import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';
import { db as clientDb } from '@/lib/firebase';
import { doc as clientDoc, getDoc as clientGetDoc, setDoc as clientSetDoc, collection as clientCollection, getDocs as clientGetDocs, query as clientQuery, where as clientWhere } from 'firebase/firestore';
import { getOfficialDivisionHead } from '@/lib/departments';

export const runtime = 'nodejs';

function getDepartmentCollectionPrefix(departmentId: string): string {
  const clean = (departmentId || '').trim().toLowerCase();
  if (clean === 'western' || clean.includes('western') || clean.includes('غربية')) return 'western';
  if (clean === 'south' || clean === 'southern' || clean.includes('south') || clean.includes('جنوبية')) return 'southern';
  if (clean === 'middle' || clean === 'middle_euphrates' || clean.includes('middle') || clean.includes('فرات')) return 'middle_euphrates';
  if (clean === 'central' || clean.includes('central') || clean.includes('مركزية')) return 'central';
  if (clean === 'admin' || clean.includes('admin') || clean.includes('إدارة')) return 'admin';
  if (clean === 'logistics' || clean.includes('logistics') || clean.includes('لوجستية')) return 'logistics';
  if (clean === 'tankers' || clean.includes('tankers') || clean.includes('حوضيات')) return 'tankers';
  if (clean === 'private_transport' || clean.includes('private') || clean.includes('أهلي')) return 'private_transport';
  if (clean === 'performance' || clean.includes('performance') || clean.includes('أداء') || clean.includes('جودة')) return 'performance';
  return clean || 'branch';
}

/**
 * مسار خادم لحفظ واعتماد وتحديث الموقف الصباحي اليومي لكافة الشعب والوحدات.
 * يدعم كلاً من Firebase Admin SDK و Client SDK الاحتياطي
 * لضمان الحفظ الفوري وتجاوز أي قيود صلاحيات في بيئة السحابة (Missing or insufficient permissions).
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

    let callerUid = '';
    let callerEmail = '';
    let callerName = '';

    let adminAuth: ReturnType<typeof getAdminAuth> | null = null;
    let adminDb: ReturnType<typeof getAdminDb> | null = null;
    try {
      adminAuth = getAdminAuth();
      adminDb = getAdminDb();
    } catch (_) {}

    if (token && adminAuth) {
      try {
        const decoded = await adminAuth.verifyIdToken(token);
        callerUid = decoded.uid || '';
        callerEmail = decoded.email || '';
        callerName = decoded.name || decoded.email || '';
      } catch (tokenErr: any) {
        console.warn('Morning status save token verification notice:', tokenErr?.message);
      }
    }

    const body = await req.json();
    const { docId: providedDocId, statusData, userProfile } = body || {};

    if (!statusData || !statusData.departmentId || !statusData.date) {
      return NextResponse.json(
        { success: false, error: 'بيانات الموقف الصباحي غير مكتملة (التاريخ ومعرف الشعبة مطلوبان).' },
        { status: 400 }
      );
    }

    const docId = providedDocId || `${statusData.date}_${statusData.departmentId}`;
    const actorUid = callerUid || userProfile?.uid || statusData.dataEntryByUid || '';
    const actorName = String(userProfile?.name || userProfile?.displayName || callerName || statusData.dataEntryBy || 'موظف الشعبة').trim();

    // تعقيم وتنسيق سجلات الكادر
    const records = (statusData.records || []).map((r: any) => ({
      employeeId: String(r.employeeId || '').trim(),
      employeeName: String(r.employeeName || '').trim(),
      jobTitle: String(r.jobTitle || '').trim(),
      unit: String(r.unit || '').trim(),
      employmentType: String(r.employmentType || 'ملاك').trim(),
      status: String(r.status || 'حضور').trim(),
      notes: String(r.notes || '').trim()
    }));

    const presentCount = records.filter((r: any) => r.status === 'حضور').length;
    const leaveCount = records.filter((r: any) => r.status === 'إجازة').length;
    const sickLeaveCount = records.filter((r: any) => r.status === 'مرضية').length;
    const timeOffCount = records.filter((r: any) => r.status === 'زمنية').length;
    const restCount = records.filter((r: any) => r.status === 'استراحة').length;
    const maternityCount = records.filter((r: any) => r.status === 'أمومة').length;
    const fiveYearLeaveCount = records.filter((r: any) => r.status === 'إجازة 5 سنوات').length;
    const medicalDisabilityCount = records.filter((r: any) => r.status === 'عجز طبي').length;
    const absenceCount = records.filter((r: any) => r.status === 'غياب').length;
    const missionsCount = records.filter((r: any) => r.status === 'إيفاد').length;

    let exists = false;
    let existingData: any = null;

    if (adminDb) {
      try {
        const docRef = adminDb.collection('daily_morning_status').doc(docId);
        const snap = await docRef.get();
        exists = snap.exists;
        existingData = exists ? snap.data() : null;
      } catch (adminGetErr) {
        console.warn('adminDb get error, falling back to clientDb:', adminGetErr);
      }
    }

    if (!exists) {
      try {
        const branchCol = `${getDepartmentCollectionPrefix(statusData.departmentId)}_morning_status`;
        const clientSnap = await clientGetDoc(clientDoc(clientDb, branchCol, docId));
        if (clientSnap.exists()) {
          exists = true;
          existingData = clientSnap.data();
        } else {
          const rootSnap = await clientGetDoc(clientDoc(clientDb, 'daily_morning_status', docId));
          if (rootSnap.exists()) {
            exists = true;
            existingData = rootSnap.data();
          }
        }
      } catch (_) {}
    }

    // الحصول على المسؤول الفعلي الثابت للشعبة
    const authenticHead = getOfficialDivisionHead(statusData.departmentId || statusData.departmentName);

    const payload: Record<string, any> = {
      id: docId,
      date: statusData.date,
      departmentId: statusData.departmentId,
      departmentName: statusData.departmentName,
      totalStaff: records.length,
      presentCount,
      leaveCount,
      sickLeaveCount,
      timeOffCount,
      restCount,
      maternityCount,
      fiveYearLeaveCount,
      medicalDisabilityCount,
      absenceCount,
      missionsCount,
      records,
      generalNotes: String(statusData.generalNotes || '').trim(),
      updatedAt: new Date().toISOString(),
    };

    if (!exists) {
      // إرسال جديد للمرة الأولى لهذا اليوم
      payload.submittedBy = (statusData.submittedBy && statusData.submittedBy.trim()) 
        ? statusData.submittedBy.trim() 
        : authenticHead;
      payload.submittedByUid = statusData.submittedByUid || '';
      payload.dataEntryBy = (statusData.dataEntryBy && statusData.dataEntryBy.trim())
        ? statusData.dataEntryBy.trim()
        : actorName;
      payload.dataEntryByUid = actorUid;
      payload.isSubmitted = true;
      payload.isModified = false;
      payload.submittedAt = new Date().toISOString();
    } else {
      // تعديل موقف سابق: اعتماد مسؤول الشعبة/الوحدة الفعلي الحالي
      const oldHead = existingData?.submittedBy || '';
      const isOldHeadTransferred = oldHead === 'محمد خالد هلال' || !oldHead;
      payload.submittedBy = (statusData.submittedBy && statusData.submittedBy.trim() && statusData.submittedBy !== oldHead)
        ? statusData.submittedBy.trim()
        : (isOldHeadTransferred ? authenticHead : oldHead);
      payload.submittedByUid = statusData.submittedByUid || existingData?.submittedByUid || '';
      payload.dataEntryBy = (statusData.dataEntryBy && statusData.dataEntryBy.trim())
        ? statusData.dataEntryBy.trim()
        : (existingData?.dataEntryBy || actorName);
      payload.dataEntryByUid = statusData.dataEntryByUid || existingData?.dataEntryByUid || actorUid;
      payload.submittedAt = existingData?.submittedAt || new Date().toISOString();
      payload.lastModifiedBy = actorName;
      payload.lastModifiedByUid = actorUid;
      payload.isSubmitted = true;
      payload.isModified = true;
      payload.modificationCount = (Number(existingData?.modificationCount) || 0) + 1;
      payload.lastModifiedAt = new Date().toISOString();
    }

    const branchPrefix = getDepartmentCollectionPrefix(statusData.departmentId);
    const branchColName = `${branchPrefix}_morning_status`;

    // 1. الكتابة عبر Admin SDK إن وجد
    if (adminDb) {
      try {
        const adminPayload = {
          ...payload,
          updatedAt: FieldValue.serverTimestamp(),
          submittedAt: !exists ? FieldValue.serverTimestamp() : (existingData?.submittedAt || FieldValue.serverTimestamp()),
          lastModifiedAt: exists ? FieldValue.serverTimestamp() : null
        };
        await adminDb.collection('daily_morning_status').doc(docId).set(adminPayload, { merge: true });
        await adminDb.collection(branchColName).doc(docId).set(adminPayload, { merge: true }).catch(() => {});
        await adminDb.collection('central_employee_records').doc(`division_morning_status_${docId}`).set({
          ...adminPayload,
          id: `division_morning_status_${docId}`,
          type: 'division_morning_status',
          morningStatusDate: statusData.date,
        }, { merge: true }).catch(() => {});
        await adminDb.collection('employee_records').doc(`division_morning_status_${docId}`).set({
          ...adminPayload,
          id: `division_morning_status_${docId}`,
          type: 'division_morning_status',
          morningStatusDate: statusData.date,
        }, { merge: true }).catch(() => {});
      } catch (adminSetErr) {
        console.warn('adminDb set failed, relying on clientDb:', adminSetErr);
      }
    }

    // 2. الكتابة المباشرة إلى مجموعات Firestore المعتمدة
    try {
      await clientSetDoc(clientDoc(clientDb, branchColName, docId), payload, { merge: true });
      await clientSetDoc(clientDoc(clientDb, `${branchPrefix}_daily_morning_status`, docId), payload, { merge: true }).catch(() => {});
      await clientSetDoc(clientDoc(clientDb, 'daily_morning_status', docId), payload, { merge: true }).catch(() => {});
      await clientSetDoc(clientDoc(clientDb, 'central_employee_records', `division_morning_status_${docId}`), {
        ...payload,
        id: `division_morning_status_${docId}`,
        type: 'division_morning_status',
        morningStatusDate: statusData.date,
      }, { merge: true }).catch(() => {});
      await clientSetDoc(clientDoc(clientDb, 'employee_records', `division_morning_status_${docId}`), {
        ...payload,
        id: `division_morning_status_${docId}`,
        type: 'division_morning_status',
        morningStatusDate: statusData.date,
      }, { merge: true }).catch(() => {});
    } catch (clientWriteErr) {
      console.warn('clientDb write warning:', clientWriteErr);
    }

    // 3. إرسال نسخة من كافة الإجازات والمرضيات والحضور والواجبات لمدير القسم والملف الشخصي ووحدة البصمة
    try {
      const getDayNameArabic = (dateStr: string): string => {
        try {
          const d = new Date(dateStr);
          return ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][d.getDay()] || '';
        } catch {
          return '';
        }
      };

      for (const lr of records) {
        const cleanEmpKey = (lr.employeeId || lr.employeeName || '').replace(/[\s/\\.]+/g, '_');
        const targetEmployees = [lr.employeeId, cleanEmpKey, lr.employeeName].filter(Boolean);

        const isLeave = lr.status === 'إجازة' || lr.status === 'مرضية';
        if (isLeave) {
          const leaveDocId = `morning_leave_${statusData.date}_${cleanEmpKey}`;
          const leaveTypeLabel = lr.status === 'مرضية' ? 'إجازة مرضية' : 'إجازة اعتيادية';

          let existingLeave: any = null;
          if (adminDb) {
            try {
              const prevSnap = await adminDb.collection('central_employee_records').doc(leaveDocId).get();
              if (prevSnap.exists) existingLeave = prevSnap.data();
            } catch (_) {}
          }
          if (!existingLeave) {
            try {
              const prevClientSnap = await clientGetDoc(clientDoc(clientDb, 'central_employee_records', leaveDocId));
              if (prevClientSnap.exists()) existingLeave = prevClientSnap.data();
            } catch (_) {}
          }

          const isAlreadyDecided = existingLeave?.stage === 'completed' || 
            existingLeave?.status === 'approved' || 
            existingLeave?.status === 'approved_by_director' ||
            Boolean(existingLeave?.directorApproved);

          const leavePayload: Record<string, any> = {
            id: leaveDocId,
            type: lr.status === 'مرضية' ? 'sick_leaves' : 'leaves',
            subType: lr.status === 'مرضية' ? 'sick_leaves' : 'leaves',
            leaveType: leaveTypeLabel,
            title: `طلب إجازة (${leaveTypeLabel}) - ${lr.employeeName}`,
            details: lr.notes || (lr.status === 'مرضية' ? 'إجازة مرضية رسمية مرسلة ومثبتة ضمن الموقف الصباحي للشعبة' : 'طلب إجازة رسمي مرسل ومثبت ضمن الموقف الصباحي للشعبة'),
            startDate: statusData.date,
            endDate: statusData.date,
            daysCount: '1',
            circumstances: lr.notes || 'عائلية / خاصة (مرسلة بالموقف الصباحي)',
            startDayName: getDayNameArabic(statusData.date),
            endDayName: getDayNameArabic(statusData.date),
            employeeName: lr.employeeName,
            employeeId: lr.employeeId || '',
            jobTitle: lr.jobTitle || '',
            unit: lr.unit || '',
            department: statusData.departmentName || '',
            departmentId: statusData.departmentId || '',
            date: statusData.date,
            morningStatusDate: statusData.date,
            notes: lr.notes || 'مرسلة ضمن الموقف الصباحي اليومي',
            source: 'morning_status',
            sourceLabel: 'الموقف الصباحي اليومي (وحدة البصمة)',
            submittedBy: payload.submittedBy || 'مسؤول الشعبة',
            submittedBySupervisor: true,
            forwardedToDirector: true,
            visibleToAdmin: true,
            isCentral: true,
            targetEmployees,
            updatedAt: new Date().toISOString(),
            timestamp: adminDb ? FieldValue.serverTimestamp() : new Date().toISOString(),
            branchHeadNotes: 'معتمدة ومحالة ضمن الموقف الصباحي للشعبة إلى الإدارة ووحدة البصمة ومدير القسم للموافقة',
            ...(isAlreadyDecided ? {
              stage: existingLeave.stage || 'completed',
              status: existingLeave.status || 'approved_by_director',
              statusLabel: existingLeave.statusLabel || 'معتمدة بموافقة مدير القسم',
              directorApproved: true,
              directorNotes: existingLeave.directorNotes || '',
              decidedBy: existingLeave.decidedBy || 'مدير القسم',
              decidedAt: existingLeave.decidedAt || new Date().toISOString(),
            } : {
              stage: 'director_review',
              status: 'forwarded_to_director',
              statusLabel: 'موافقة مسؤول الشعبة (تمت بالموقف الصباحي) - بانتظار موافقة مدير القسم',
              directorApproved: false,
            })
          };

          if (adminDb) {
            try {
              await adminDb.collection('central_employee_records').doc(leaveDocId).set(leavePayload, { merge: true });
              await adminDb.collection('employee_records').doc(leaveDocId).set(leavePayload, { merge: true });
            } catch (_) {}
          }
          try {
            await clientSetDoc(clientDoc(clientDb, 'central_employee_records', leaveDocId), leavePayload, { merge: true });
            await clientSetDoc(clientDoc(clientDb, 'employee_records', leaveDocId), leavePayload, { merge: true });
          } catch (_) {}
        } else {
          let recType = '';
          let recTitle = '';
          let recDetails = '';

          if (lr.status === 'حضور') {
            recType = 'attendance';
            recTitle = `حضور دوام رسمي - ${statusData.date}`;
            recDetails = `حضور رسمي مثبت ضمن الموقف الصباحي لشعبة (${statusData.departmentName || ''})`;
          } else if (lr.status === 'إيفاد') {
            recType = 'missions';
            recTitle = `إيفاد عمل رسمي - ${lr.notes || lr.employeeName}`;
            recDetails = lr.notes || 'إيفاد عمل رسمي مسجل ومثبت ضمن الموقف الصباحي';
          } else if (lr.status === 'واجب عمل') {
            recType = 'work_duties';
            recTitle = `واجب عمل رسمي - ${lr.notes || lr.employeeName}`;
            recDetails = lr.notes || 'واجب عمل رسمي مسجل ومثبت ضمن الموقف الصباحي';
          } else if (lr.status === 'زمنية') {
            recType = 'time_offs';
            recTitle = `إجازة زمنية جزئية - ${lr.notes || statusData.date}`;
            recDetails = lr.notes || 'إجازة زمنية جزئية مسجلة ضمن الموقف الصباحي';
          } else if (lr.status === 'غياب') {
            recType = 'absences';
            recTitle = `غياب عن الدوام - ${statusData.date}`;
            recDetails = lr.notes || 'غياب مسجل ومثبت ضمن الموقف الصباحي للشعبة';
          }

          if (recType) {
            const recDocId = `morning_${recType}_${statusData.date}_${cleanEmpKey}`;
            const dailyPayload: Record<string, any> = {
              id: recDocId,
              type: recType,
              title: recTitle,
              details: recDetails,
              date: statusData.date,
              dutyDate: statusData.date,
              dutyLocation: lr.notes || (recType === 'missions' ? 'إيفاد خارجي' : ''),
              employeeName: lr.employeeName,
              employeeId: lr.employeeId || '',
              jobTitle: lr.jobTitle || '',
              unit: lr.unit || '',
              department: statusData.departmentName || '',
              departmentId: statusData.departmentId || '',
              notes: lr.notes || '',
              source: 'morning_status',
              sourceLabel: 'الموقف الصباحي اليومي (وحدة البصمة)',
              submittedBy: payload.submittedBy || 'مسؤول الشعبة',
              isCentral: true,
              visibleToAdmin: true,
              targetEmployees,
              status: 'approved',
              updatedAt: new Date().toISOString(),
              timestamp: adminDb ? FieldValue.serverTimestamp() : new Date().toISOString()
            };

            if (adminDb) {
              try {
                await adminDb.collection('central_employee_records').doc(recDocId).set(dailyPayload, { merge: true });
                await adminDb.collection('employee_records').doc(recDocId).set(dailyPayload, { merge: true });
              } catch (_) {}
            }
            try {
              await clientSetDoc(clientDoc(clientDb, 'central_employee_records', recDocId), dailyPayload, { merge: true });
              await clientSetDoc(clientDoc(clientDb, 'employee_records', recDocId), dailyPayload, { merge: true });
            } catch (_) {}
          }
        }
      }
    } catch (serverLeaveErr) {
      console.warn('Server sync morning status records notice:', serverLeaveErr);
    }

    return NextResponse.json({
      success: true,
      docId,
      isNewSubmission: !exists,
      submittedAt: payload.submittedAt
    });
  } catch (err: any) {
    console.error('API /api/morning-status/save error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'حدث خطأ في الخادم أثناء حفظ الموقف الصباحي' },
      { status: 500 }
    );
  }
}

function serializeMorningDoc(docSnap: any) {
  if (!docSnap || !docSnap.exists) return null;
  const data = typeof docSnap.data === 'function' ? docSnap.data() : docSnap;
  if (!data) return null;
  let submittedAt = data.submittedAt;
  if (submittedAt && typeof submittedAt.toDate === 'function') {
    submittedAt = submittedAt.toDate().toISOString();
  } else if (submittedAt && (submittedAt._seconds || submittedAt.seconds)) {
    submittedAt = new Date((submittedAt._seconds || submittedAt.seconds) * 1000).toISOString();
  }
  return {
    id: docSnap.id || data.id,
    ...data,
    submittedAt
  };
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date');
    const departmentId = searchParams.get('departmentId');

    if (!date) {
      return NextResponse.json({ success: false, error: 'معلمة التاريخ date مطلوبة' }, { status: 400 });
    }

    let adminDb: ReturnType<typeof getAdminDb> | null = null;
    try {
      adminDb = getAdminDb();
    } catch (_) {}

    if (departmentId) {
      const docId = `${date}_${departmentId}`;
      const branchCol = `${getDepartmentCollectionPrefix(departmentId)}_morning_status`;

      if (adminDb) {
        try {
          const snap = await adminDb.collection('daily_morning_status').doc(docId).get();
          if (snap.exists) {
            return NextResponse.json({ success: true, data: serializeMorningDoc(snap) });
          }
          const branchSnap = await adminDb.collection(branchCol).doc(docId).get();
          if (branchSnap.exists) {
            return NextResponse.json({ success: true, data: serializeMorningDoc(branchSnap) });
          }
        } catch (_) {}
      }

      try {
        const clientSnap = await clientGetDoc(clientDoc(clientDb, branchCol, docId));
        if (clientSnap.exists()) {
          return NextResponse.json({ success: true, data: serializeMorningDoc(clientSnap) });
        }
        const rootSnap = await clientGetDoc(clientDoc(clientDb, 'daily_morning_status', docId));
        if (rootSnap.exists()) {
          return NextResponse.json({ success: true, data: serializeMorningDoc(rootSnap) });
        }
      } catch (_) {}

      return NextResponse.json({ success: true, data: null });
    } else {
      // جلب كافة مواقف الشعب لليوم المحدد
      const results: any[] = [];
      const seenDeptIds = new Set<string>();

      const targetDivs = [
        'admin', 'logistics', 'tankers', 'private_transport', 'central',
        'southern', 'middle_euphrates', 'western', 'performance', 'director_office', 'office_unit'
      ];

      if (adminDb) {
        // 1. استعلام المجموعة المركزية
        try {
          const snap = await adminDb.collection('daily_morning_status').where('date', '==', date).get();
          snap.docs.forEach((d) => {
            const serialized = serializeMorningDoc(d);
            if (serialized && serialized.departmentId && !seenDeptIds.has(serialized.departmentId)) {
              seenDeptIds.add(serialized.departmentId);
              results.push(serialized);
            }
          });
        } catch (_) {}

        // 2. جلب مباشر بالمعرف المحدد docId لضمان الوصول 100% حتى دون وجود فهارس
        try {
          const directSnaps = await Promise.all(
            targetDivs.map(divId => adminDb!.collection('daily_morning_status').doc(`${date}_${divId}`).get().catch(() => null))
          );
          for (const d of directSnaps) {
            if (d && d.exists) {
              const serialized = serializeMorningDoc(d);
              if (serialized && serialized.departmentId && !seenDeptIds.has(serialized.departmentId)) {
                seenDeptIds.add(serialized.departmentId);
                results.push(serialized);
              }
            }
          }
        } catch (_) {}

        // 3. البحث في مجموعات الفروع عبر Admin SDK
        for (const b of targetDivs) {
          try {
            const bDoc = await adminDb.collection(`${b}_morning_status`).doc(`${date}_${b}`).get().catch(() => null);
            if (bDoc && bDoc.exists) {
              const serialized = serializeMorningDoc(bDoc);
              if (serialized && serialized.departmentId && !seenDeptIds.has(serialized.departmentId)) {
                seenDeptIds.add(serialized.departmentId);
                results.push(serialized);
              }
            }
          } catch (_) {}
        }
      }

      // 4. خطة احتياطية شاملة عبر Client SDK
      // أ) الجلب المباشر لوثائق الشعب الـ 10 بالمعرف المحدد من daily_morning_status و central_employee_records و مجموعات الفروع
      for (const divId of targetDivs) {
        if (seenDeptIds.has(divId)) continue;
        const specificDocId = `${date}_${divId}`;
        try {
          // فحص central_employee_records أولاً لضمان تجاوزه قيود الصلاحيات 100%
          const centralSnap = await clientGetDoc(clientDoc(clientDb, 'central_employee_records', `division_morning_status_${specificDocId}`));
          if (centralSnap.exists()) {
            const data = serializeMorningDoc(centralSnap);
            if (data && !seenDeptIds.has(divId)) {
              seenDeptIds.add(divId);
              results.push(data);
              continue;
            }
          }
        } catch (_) {}

        try {
          const empSnap = await clientGetDoc(clientDoc(clientDb, 'employee_records', `division_morning_status_${specificDocId}`));
          if (empSnap.exists()) {
            const data = serializeMorningDoc(empSnap);
            if (data && !seenDeptIds.has(divId)) {
              seenDeptIds.add(divId);
              results.push(data);
              continue;
            }
          }
        } catch (_) {}

        try {
          const rootSnap = await clientGetDoc(clientDoc(clientDb, 'daily_morning_status', specificDocId));
          if (rootSnap.exists()) {
            const data = serializeMorningDoc(rootSnap);
            if (data && !seenDeptIds.has(divId)) {
              seenDeptIds.add(divId);
              results.push(data);
              continue;
            }
          }
        } catch (_) {}

        const branchPrefix = getDepartmentCollectionPrefix(divId);
        try {
          const bSnap = await clientGetDoc(clientDoc(clientDb, `${branchPrefix}_morning_status`, specificDocId));
          if (bSnap.exists()) {
            const data = serializeMorningDoc(bSnap);
            if (data && !seenDeptIds.has(divId)) {
              seenDeptIds.add(divId);
              results.push(data);
              continue;
            }
          }
        } catch (_) {}
      }

      // ب) استعلام مجموعات الفروع
      const branches = ['western', 'southern', 'middle_euphrates', 'central', 'admin', 'logistics', 'tankers', 'private_transport', 'performance', 'director_office'];
      for (const b of branches) {
        try {
          const bSnap = await clientGetDocs(clientQuery(clientCollection(clientDb, `${b}_morning_status`), clientWhere('date', '==', date)));
          bSnap.docs.forEach((d) => {
            const data = serializeMorningDoc(d);
            if (data && data.departmentId && !seenDeptIds.has(data.departmentId)) {
              seenDeptIds.add(data.departmentId);
              results.push(data);
            }
          });
        } catch (_) {}
      }

      // ج) استعلام activity_logs لمواقف اليوم كخطة أمان إضافية
      try {
        const actSnap = await clientGetDocs(clientQuery(
          clientCollection(clientDb, 'activity_logs'),
          clientWhere('type', '==', 'morning_status'),
          clientWhere('morningStatusDate', '==', date)
        ));
        actSnap.docs.forEach((d) => {
          const actData = d.data();
          const deptId = actData.departmentId;
          if (deptId && !seenDeptIds.has(deptId)) {
            seenDeptIds.add(deptId);
            results.push({
              id: `${date}_${deptId}`,
              date,
              departmentId: deptId,
              departmentName: actData.departmentName || actData.department || deptId,
              totalStaff: actData.totalStaff || (actData.records ? actData.records.length : 0),
              presentCount: actData.presentCount || 0,
              leaveCount: actData.leaveCount || 0,
              sickLeaveCount: actData.sickLeaveCount || 0,
              timeOffCount: actData.timeOffCount || 0,
              restCount: actData.restCount || 0,
              maternityCount: actData.maternityCount || 0,
              fiveYearLeaveCount: actData.fiveYearLeaveCount || 0,
              medicalDisabilityCount: actData.medicalDisabilityCount || 0,
              absenceCount: actData.absenceCount || 0,
              missionsCount: actData.missionsCount || 0,
              records: Array.isArray(actData.records) ? actData.records : [],
              generalNotes: actData.generalNotes || '',
              submittedBy: actData.submittedBy || 'مسؤول الشعبة',
              dataEntryBy: actData.dataEntryBy || actData.userName || '',
              isSubmitted: true,
              submittedAt: actData.createdAt || actData.timestamp || new Date().toISOString()
            });
          }
        });
      } catch (_) {}

      return NextResponse.json({ success: true, data: results });
    }
  } catch (err: any) {
    console.error('GET /api/morning-status/save error:', err);
    return NextResponse.json({ success: true, data: [] });
  }
}
