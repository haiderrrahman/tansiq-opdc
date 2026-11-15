'use client';

/** صفحة مدير القسم: كل إجازات الموقف الصباحي لآخر 30 يوماً، بانتظار الموافقة ثم «تمت المصادقة» */
import React, { useEffect, useState } from 'react';
import MorningLeaveApprovalsPanel from '@/components/MorningLeaveApprovalsPanel';
import { approveMorningLeave, listenMorningLeaveApprovals, type MorningLeaveRow } from '@/lib/leaveApprovals';
import { globalShowAlert } from '@/components/UIProvider';

export default function DirectorLeaveApprovals({ canApprove, approverName }: { canApprove: boolean; approverName?: string }) {
  const [rows, setRows] = useState<MorningLeaveRow[] | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  // ما وافق عليه المدير يختفي من الانتظار فوراً حتى قبل وصول التأكيد من الخادم
  const [justApproved, setJustApproved] = useState<Record<string, string>>({});

  useEffect(() => listenMorningLeaveApprovals(setRows, { days: 30 }), []);

  const onApprove = async (r: MorningLeaveRow) => {
    setApprovingId(r.leaveDocId);
    try {
      const res = await approveMorningLeave({
        leaveDocId: r.leaveDocId,
        employeeName: r.employeeName,
        employeeId: r.employeeId,
        date: r.date,
        departmentId: r.departmentId,
        departmentName: r.departmentName,
        approverName,
      });
      setJustApproved((p) => ({ ...p, [r.leaveDocId]: String(res.approvedAt || new Date().toISOString()) }));
    } catch (e) {
      console.warn('approve leave failed', e);
      globalShowAlert(`تعذّر تسجيل الموافقة على إجازة (${r.employeeName}). تحقق من الاتصال ثم أعد المحاولة.`, 'error');
    } finally {
      setApprovingId(null);
    }
  };

  if (rows === null) {
    return <div className="py-12 text-center text-lg font-bold text-slate-600 dark:text-slate-300">جارٍ تحميل الإجازات…</div>;
  }

  const merged = rows.map((r) => (justApproved[r.leaveDocId] && !r.approved ? { ...r, approved: true, approvedAt: justApproved[r.leaveDocId] } : r));

  return (
    <MorningLeaveApprovalsPanel
      rows={merged}
      canApprove={canApprove}
      approvingId={approvingId}
      onApprove={onApprove}
      dateLabel="الإجازات الاعتيادية والمرضية من الموقف الصباحي لكل الشعب — آخر 30 يوماً"
      alwaysShow
    />
  );
}
