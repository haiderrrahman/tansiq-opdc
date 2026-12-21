export type ReceptionChannel = 'hand_scanner' | 'external_email';

export interface MailAuditEntry {
    action: string;
    actorName: string;
    actorUid: string;
    actorRole: string;
    department?: string;
    timestamp: string;
    note?: string;
    stage?: string;
}

export const RECEPTION_CHANNEL_LABELS: Record<ReceptionChannel, string> = {
    hand_scanner: 'ورقي / سحب سكنر يدوي',
    external_email: 'بريد إلكتروني / منظومة خارجية',
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
    incoming_registered: 'تسجيل بريد وارد',
    assigned_to_employee: 'إحالة إلى وحدة / موظف',
    completed_by_division: 'إنجاز الموقف في الشعبة',
    rerouted_department: 'إعادة توجيه إلى شعبة أخرى',
    forwarded_as_circular: 'تحويل كتعميم مركزي',
    manager_approved_incoming: 'مصادقة مدير القسم على الوارد',
    draft_submitted: 'رفع مسودة صادر لمسؤول الشعبة',
    draft_resubmitted: 'إعادة رفع المسودة بعد التعديل',
    outgoing_draft_created: 'إنشاء مسودة صادر / مذكرة',
    branch_head_signed: 'توقيع ومصادقة مسؤول الشعبة (رفع للمدير)',
    returned_for_amendment: 'إعادة المسودة للموظف للتعديل',
    director_signed_outgoing: 'توقيع ومصادقة مدير القسم (إحالة لوحدة الصادر)',
    outgoing_issued: 'منح رقم الصادر وتصدير الكتاب رسمياً',
};

/**
 * بناء قيد سجل تدقيق بتوقيت ISO ثابت (آمن تماماً للاستخدام داخل Firestore arrayUnion)
 */
export function buildAuditEntry(params: {
    action: string;
    profile?: any;
    user?: any;
    department?: string;
    note?: string;
    stage?: string;
}): MailAuditEntry {
    const actorName = String(
        params.profile?.name ||
        params.user?.displayName ||
        params.user?.email ||
        'موظف'
    ).slice(0, 120);
    const actorUid = String(params.profile?.uid || params.user?.uid || '').slice(0, 128);
    const actorRole = String(params.profile?.role || params.user?.role || 'employee').slice(0, 60);

    const entry: MailAuditEntry = {
        action: params.action,
        actorName,
        actorUid,
        actorRole,
        timestamp: new Date().toISOString(),
    };

    if (params.department) entry.department = String(params.department).slice(0, 120);
    if (params.note && params.note.trim()) entry.note = params.note.trim().slice(0, 500);
    if (params.stage) entry.stage = params.stage;

    return entry;
}

/**
 * هل الكتاب بانتظار توقيع ومصادقة مسؤول الشعبة؟
 * يدعم المرحلة الجديدة (awaiting_division_head_signature) والقديمة (employee_draft_submitted) بتوافق عكسي كامل.
 */
export function isAwaitingDivisionHeadStage(m: any): boolean {
    if (!m || m.branchHeadSignature) return false;
    return (
        m.stage === 'awaiting_division_head_signature' ||
        m.stage === 'employee_draft_submitted' ||
        (m.requiresBranchHeadSignature === true && m.stage !== 'returned_for_amendment' && m.stage !== 'awaiting_director_signature' && m.stage !== 'awaiting_manager_signature' && m.stage !== 'ready_for_outgoing_issuance' && m.stage !== 'archived_outgoing')
    );
}

/**
 * هل الكتاب بانتظار توقيع ومصادقة مدير القسم؟
 * يدعم المرحلة الجديدة (awaiting_director_signature) والقديمة (awaiting_manager_signature) مع منع تسلل مسودات ما زالت عند مسؤول الشعبة أو معادة للتعديل.
 */
export function isAwaitingDirectorStage(m: any): boolean {
    if (!m || m.managerSignature) return false;
    if (
        m.stage === 'awaiting_division_head_signature' ||
        m.stage === 'employee_draft_submitted' ||
        m.stage === 'returned_for_amendment'
    ) {
        return false;
    }
    return (
        m.stage === 'awaiting_director_signature' ||
        m.stage === 'awaiting_manager_signature' ||
        m.status === 'بانتظار توقيع ومصادقة مدير القسم' ||
        (m.isDraft === true && !m.requiresBranchHeadSignature)
    );
}

/**
 * هل أُعيدت المسودة للموظف للتعديل؟
 */
export function isReturnedForAmendmentStage(m: any): boolean {
    return Boolean(m && m.stage === 'returned_for_amendment');
}
