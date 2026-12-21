export interface BranchMailSystemProps {
    departmentName: string;
    mode: 'incoming' | 'outgoing';
    theme?: string;
    allowAddIncoming?: boolean;
    hideArchiveExplorer?: boolean;
}

export type OutgoingStatusFilter =
    | 'all'
    | 'ready_for_issuance'
    | 'issued'
    | 'draft_awaiting_signature';

export type MailStatusFilter = 'all' | 'pending' | 'read' | 'completed';

export interface IncomingMailFormData {
    incomingNumber: string;
    incomingDate: string;
    incomingTime: string;
    number: string;
    date: string;
    party: string;
    subject: string;
    committeeChair: string;
}

export interface NewOutgoingMailData {
    subject: string;
    number: string;
    to: string;
    committeeChair: string;
    date?: string;
    sender?: string;
}

export interface ExtractedLetterFields {
    number?: string;
    date?: string;
    party?: string;
    subject?: string;
    committeeChair?: string;
}

// ✅ الأسماء الدقيقة المستخدمة عبر جميع الصفحات - لا تعدّل دون تحديث الصفحات المقابلة
export const ALL_DEPARTMENTS = [
    'مكتب مدير القسم',
    'الإدارة والحاسبة',                    // admin/page.tsx
    'شعبة متابعة الجنوبية وواسط',          // southern/page.tsx
    'شعبة متابعة الفرات الاوسط',           // middle-euphrates/page.tsx
    'المتابعة المركزية',                   // central/page.tsx
    'متابعة الغربية وكركوك',               // western/page.tsx
    'شعبة متابعة الحوضيات',               // tankers/page.tsx
    'شعبة متابعة النقل الأهلي',            // private-transport/page.tsx
    'وحدة تقييم الأداء',                   // performance/page.tsx
    'شعبة المتابعة اللوجستية',             // logistics/page.tsx
];

export const DEPT_INCOMING_PERMISSION_MAP: Record<string, string> = {
    'الإدارة والحاسبة':               'admin_incoming_mail',
    'شعبة متابعة الجنوبية وواسط':     'southern_incoming_mail',
    'شعبة متابعة الفرات الاوسط':      'middle_euphrates_incoming_mail',
    'المتابعة المركزية':              'central_incoming_mail',
    'متابعة الغربية وكركوك':          'western_incoming_mail',
    'شعبة متابعة الحوضيات':          'tankers_incoming_mail',
    'شعبة متابعة النقل الأهلي':       'private_transport_incoming_mail',
    'وحدة تقييم الأداء':              'performance_incoming_mail',
    'شعبة المتابعة اللوجستية':        'logistics_incoming_mail',
};

export const QUICK_ASSIGN_MARGINS = [
    'للاطلاع واتخاذ اللازم',
    'للمتابعة وإعداد الإجابة',
    'للعلم والعمل بموجبه',
    'للإجراء العاجل وإعلامنا',
    'للتدقيق وإبداء الرأي',
    'للحفظ مع الأوليات',
];
