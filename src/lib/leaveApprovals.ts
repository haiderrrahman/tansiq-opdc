/**
 * موافقة مدير القسم على إجازات الموقف الصباحي — منطق واحد مشترك لكل الشاشات
 * (صفحة مدير القسم، والموقف الصباحي المركزي في وحدة البصمة).
 *
 * المرجع الثابت للموافقة هو مستند central_employee_records/{morning_leave_<date>_<emp>}
 * لأن سجلات الموقف الصباحي للشعبة يُعاد كتابتها عند كل حفظ.
 */
import { db, auth } from '@/lib/firebase';
import { collection, doc, setDoc, addDoc, onSnapshot, query, where, serverTimestamp, runTransaction } from 'firebase/firestore';
import { normalizeArabicText } from '@/lib/morningStatus';

export const DIRECTOR_TITLE = 'مدير قسم التنسيق والمتابعة المركزي';
export const LEAVE_APPROVED_EVENT = 'opdc_morning_leave_approved';

const empKey = (employeeId?: string, employeeName?: string) =>
  String(employeeId || employeeName || '').trim().replace(/[\s/\\.]+/g, '_');

export function morningLeaveDocId(date: string, employeeId?: string, employeeName?: string): string {
  return `morning_leave_${date}_${empKey(employeeId, employeeName)}`;
}

const aliasKey = (date: string, name: string) => `${date}|${normalizeArabicText(name || '')}`;

export interface MorningLeaveRow {
  leaveDocId: string;
  date: string;
  employeeId?: string;
  employeeName: string;
  departmentId: string;
  departmentName: string;
  departmentShortName: string;
  unit?: string;
  jobTitle?: string;
  kind: 'إجازة' | 'مرضية';
  notes?: string;
  submittedBy?: string;
  approved: boolean;
  approvedAt?: string;
  approvedBy?: string;
}

const shortDept = (name: string) => String(name || '').replace(/^شعبة\s+/, '').trim() || name;

const localDateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * يستمع لإجازات الموقف الصباحي لكل الشعب خلال آخر (days) يوم، ويعيدها مع حالة الموافقة.
 */
export function listenMorningLeaveApprovals(
  cb: (rows: MorningLeaveRow[]) => void,
  opts: { days?: number } = {}
): () => void {
  const days = opts.days ?? 30;
  const since = new Date();
  since.setDate(since.getDate() - days);
  const sinceKey = localDateKey(since);

  let statusDocs: any[] = [];
  const approvedById = new Map<string, any>();
  const approvedByAlias = new Map<string, any>();

  const emit = () => {
    const rows = new Map<string, MorningLeaveRow>();
    statusDocs.forEach((d) => {
      if (!d?.date || d.date < sinceKey || !Array.isArray(d.records)) return;
      d.records.forEach((r: any) => {
        const st = String(r?.status || '');
        if (st !== 'إجازة' && st !== 'مرضية') return;
        const name = String(r.employeeName || '').trim();
        if (!name) return;
        const leaveDocId = morningLeaveDocId(d.date, r.employeeId, name);
        const ap = approvedById.get(leaveDocId) || approvedByAlias.get(aliasKey(d.date, name));
        const approved = Boolean(r.directorApproved || ap);
        rows.set(leaveDocId, {
          leaveDocId,
          date: d.date,
          employeeId: r.employeeId || '',
          employeeName: name,
          departmentId: d.departmentId || '',
          departmentName: d.departmentName || '',
          departmentShortName: shortDept(d.departmentName || ''),
          unit: r.unit || '',
          jobTitle: r.jobTitle || '',
          kind: st as 'إجازة' | 'مرضية',
          notes: r.notes || '',
          submittedBy: d.submittedBy || d.dataEntryBy || '',
          approved,
          approvedAt: ap?.approvedAt || ap?.decidedAt || r.directorApprovedAt || '',
          approvedBy: ap?.approverName || ap?.approvedBy || r.directorApprovedBy || '',
        });
      });
    });
    cb(Array.from(rows.values()).sort((a, b) => String(b?.date ?? '').localeCompare(String(a?.date ?? '')) || String(a?.departmentName ?? '').localeCompare(String(b?.departmentName ?? ''), 'ar') || String(a?.employeeName ?? '').localeCompare(String(b?.employeeName ?? ''), 'ar')));
  };

  // مواقف الشعب (قناة المزامنة تُكتب مع كل حفظ للموقف)
  const unsubStatus = onSnapshot(
    query(collection(db, 'developer_chats', 'morning_status_hub', 'messages'), where('date', '>=', sinceKey)),
    (snap) => { statusDocs = snap.docs.map((x) => x.data()); emit(); },
    (err) => console.warn('morning leaves listener:', err?.message)
  );

  // الموافقات المسجلة (لا تُمسح عند إعادة حفظ الموقف)
  const unsubApproved = onSnapshot(
    query(collection(db, 'central_employee_records'), where('directorApproved', '==', true)),
    (snap) => {
      approvedById.clear();
      approvedByAlias.clear();
      snap.docs.forEach((x) => {
        const data = x.data();
        approvedById.set(x.id, data);
        const date = data.morningStatusDate || data.date || data.startDate;
        if (date && data.employeeName) approvedByAlias.set(aliasKey(date, data.employeeName), data);
      });
      emit();
    },
    (err) => console.warn('leave approvals listener:', err?.message)
  );

  return () => { unsubStatus(); unsubApproved(); };
}

/**
 * موافقة مدير القسم على إجازة موظف: تُسجَّل في كل المسارات، وتُبلَّغ وحدة البصمة والشعبة.
 */
export async function approveMorningLeave(p: {
  leaveDocId: string;
  employeeName: string;
  employeeId?: string;
  date: string;
  departmentId?: string;
  departmentName?: string;
  approverName?: string;
}): Promise<Record<string, any>> {
  const nowIso = new Date().toISOString();
  const approverName = p.approverName || '';
  const approvalData = {
    stage: 'completed',
    status: 'approved_by_director',
    statusLabel: 'معتمدة بموافقة مدير القسم',
    directorApproved: true,
    decidedBy: DIRECTOR_TITLE,
    decidedAt: nowIso,
    approvedAt: nowIso,
    approvedBy: DIRECTOR_TITLE,
    approverName,
    approverUid: auth.currentUser?.uid || '',
    updatedAt: nowIso,
  };
  const leaveMeta = {
    id: p.leaveDocId,
    type: 'leaves',
    source: 'morning_status',
    employeeName: p.employeeName,
    employeeId: p.employeeId || '',
    morningStatusDate: p.date,
    date: p.date,
    department: p.departmentName || '',
    departmentId: p.departmentId || '',
  };

  // المستند المرجعي يجب أن ينجح؛ الباقي نسخ احتياطية للتوافق مع الشاشات القديمة
  await setDoc(doc(db, 'central_employee_records', p.leaveDocId), { ...leaveMeta, ...approvalData }, { merge: true });
  await Promise.allSettled([
    setDoc(doc(db, 'developer_chats', 'morning_status_records', 'messages', p.leaveDocId), { ...leaveMeta, ...approvalData }, { merge: true }),
    setDoc(doc(db, 'employee_records', p.leaveDocId), { ...leaveMeta, ...approvalData }, { merge: true }),
  ]);

  // تحديث سجل الموظف داخل موقف الشعبة لذلك اليوم (كل المسارات المعروفة)
  if (p.departmentId) {
    const same = (n: string) => n === p.employeeName || normalizeArabicText(n || '') === normalizeArabicText(p.employeeName);
    // معاملة ذرّية: إذا حفظت الشعبة الموقف في نفس اللحظة لا تُكتب نسخة قديمة فوق حفظها.
    // لا نغيّر وقت التحديث (updatedAt) حتى لا تُعامَل نسخة الموافقة كأنها موقف أحدث من حفظ الشعبة
    const patch = async (ref: any) => {
      await runTransaction(db, async (tx) => {
        const s = await tx.get(ref);
        if (!s.exists()) return;
        const d = s.data() as any;
        if (!Array.isArray(d?.records)) return;
        let changed = false;
        const records = d.records.map((r: any) => {
          if (!same(r.employeeName) || r.directorApproved) return r;
          if (r.status !== 'إجازة' && r.status !== 'مرضية') return r;
          changed = true;
          return { ...r, directorApproved: true, directorApprovedAt: nowIso, directorApprovedBy: DIRECTOR_TITLE, statusLabel: 'معتمدة بموافقة مدير القسم' };
        });
        if (changed) tx.update(ref, { records });
      });
    };
    const docId = `${p.date}_${p.departmentId}`;
    await Promise.allSettled([
      patch(doc(db, 'developer_chats', 'morning_status_hub', 'messages', docId)),
      patch(doc(db, 'daily_morning_status', p.date, 'departments', p.departmentId)),
      patch(doc(db, 'daily_morning_status', docId)),
    ]);
  }

  // إشعار وحدة البصمة ونسخة للشعبة
  const notifBase = {
    leaveDocId: p.leaveDocId,
    employeeName: p.employeeName,
    departmentId: p.departmentId || '',
    directorApproved: true,
    timestamp: serverTimestamp(),
    createdAt: nowIso,
  };
  await Promise.allSettled([
    addDoc(collection(db, 'admin_broadcasts'), {
      ...notifBase,
      type: 'leave_approval_confirmed_fp',
      target: 'fingerprint_unit',
      title: 'تأكيد مصادقة إجازة (وحدة البصمة)',
      message: `تمت مصادقة مدير القسم على إجازة الموظف (${p.employeeName}) للشعبة (${p.departmentName || 'الشعبة'}) ليوم ${p.date} ✓`,
      department: 'شعبة الإدارة والحاسبة',
    }),
    addDoc(collection(db, 'admin_broadcasts'), {
      ...notifBase,
      type: 'leave_approval_division_copy',
      target: 'concerned_division',
      title: 'موافقة مدير القسم على إجازة',
      message: `تمت موافقة مدير القسم على إجازة الموظف (${p.employeeName}) ليوم ${p.date} ✓`,
      department: p.departmentName || 'الكل',
    }),
  ]);

  try {
    window.dispatchEvent(new CustomEvent(LEAVE_APPROVED_EVENT, {
      detail: { leaveDocId: p.leaveDocId, employeeName: p.employeeName, employeeId: p.employeeId, approvalPayload: { ...leaveMeta, ...approvalData } },
    }));
  } catch { /* */ }

  return { ...leaveMeta, ...approvalData };
}
