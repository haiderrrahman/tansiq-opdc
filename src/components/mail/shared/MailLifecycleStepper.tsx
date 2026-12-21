"use client";

import React from 'react';
import {
    CheckCircle2,
    Clock,
    FileText,
    PenTool,
    Building2,
    UserCheck,
    ShieldCheck,
    Stamp,
    Archive,
    AlertTriangle,
    MapPin,
} from 'lucide-react';
import { safeArray } from './mailHelpers';

export interface LifecycleStep {
    key: string;
    label: string;
    sublabel?: string;
    status: 'done' | 'current' | 'pending' | 'returned';
    icon: React.ComponentType<{ className?: string }>;
}

export interface MailLifecycleSummary {
    steps: LifecycleStep[];
    currentHolder: string;
    isCompleted: boolean;
    isReturned: boolean;
    employeeReadLabel: string;
    employeeReadTime?: string;
    employeeActionSummary?: string;
}

function formatShortTime(ts?: string | null): string {
    if (!ts) return '';
    try {
        const d = new Date(ts);
        if (isNaN(d.getTime())) return String(ts).slice(0, 16);
        return d.toLocaleString('ar-IQ', {
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return String(ts).slice(0, 16);
    }
}

export function resolveMailLifecycle(mail: any): MailLifecycleSummary {
    if (!mail) {
        return {
            steps: [],
            currentHolder: 'غير محدد',
            isCompleted: false,
            isReturned: false,
            employeeReadLabel: 'لم يُقرأ بعد',
        };
    }

    const stage = String(mail.stage || '').trim();
    const forwards = safeArray(mail.forwardedTo);
    const readReceipts = safeArray(mail.readReceipts);
    const employeeActions = safeArray(mail.employeeActions);

    const activeDivisionForwards = forwards.filter((f: any) => {
        const dept = typeof f === 'string' ? f : String(f?.department || '');
        if (!dept) return false;
        if (dept === 'مكتب مدير القسم') return false;
        if (f?.isArchiveCopy) return false;
        return true;
    });

    const firstDivision = activeDivisionForwards[0];
    const divisionName = typeof firstDivision === 'string'
        ? firstDivision
        : (firstDivision?.department || mail.targetEmployeeDepartment || mail.sourceDepartment || '');

    const targetEmployee = mail.targetEmployeeName ||
        activeDivisionForwards.map((f: any) => f?.forEmployee).find(Boolean) ||
        activeDivisionForwards.flatMap((f: any) => safeArray(f?.assignments)).map((a: any) => a?.assignedToName).find(Boolean) ||
        '';

    const hasIncoming = mail.type === 'وارد' || Boolean(mail.incomingNumber || mail.incomingStamp);
    const hasDirectorMargin = Boolean(mail.directorMargin?.marginText || mail.directorMargin?.marginedBy) || activeDivisionForwards.length > 0;
    const hasDivisionReceived = activeDivisionForwards.length > 0 && activeDivisionForwards.some((f: any) =>
        Boolean(f?.readAt || f?.readByDivisionAt || f?.forEmployee || safeArray(f?.assignments).length > 0 || f?.status === 'منجز')
    );

    const firstReceipt = readReceipts[0];
    const hasEmployeeRead = readReceipts.length > 0 || Boolean(mail.employeeReadAt) ||
        activeDivisionForwards.some((f: any) => safeArray(f?.assignments).some((a: any) => a?.readAt || a?.status === 'منجز'));

    const latestAction = employeeActions[employeeActions.length - 1];
    const employeeActionSummary = latestAction?.actionText || latestAction?.note || mail.outgoingProcedure?.employeeNotes ||
        activeDivisionForwards.map((f: any) => f?.completionNote).find(Boolean) || '';

    const isReturned = stage === 'returned_for_amendment';
    const hasDraftOrEmployeeAction =
        employeeActions.length > 0 ||
        Boolean(mail.outgoingProcedure) ||
        ['awaiting_division_head_signature', 'employee_draft_submitted', 'awaiting_director_signature', 'awaiting_manager_signature', 'awaiting_outgoing_issuance', 'archived_outgoing', 'completed'].includes(stage) ||
        mail.employeeStatus === 'منجز' ||
        activeDivisionForwards.some((f: any) => f?.status === 'منجز');

    const hasDivisionHeadSigned =
        Boolean(mail.divisionHeadSignature?.signedAt || mail.branchHeadSignature?.signedAt) ||
        ['awaiting_director_signature', 'awaiting_manager_signature', 'awaiting_outgoing_issuance', 'archived_outgoing'].includes(stage);

    const hasDirectorSigned =
        Boolean(mail.isApprovedByManager || mail.managerSignature?.signedAt || mail.signedAt) ||
        ['awaiting_outgoing_issuance', 'archived_outgoing'].includes(stage);

    const isArchivedOrIssued =
        Boolean(mail.isIssued || mail.hasOutgoingArchiveCopy) ||
        stage === 'archived_outgoing' ||
        mail.status === 'صادر رسمياً ومؤرشف';

    const isPureCompletion = !mail.outgoingProcedure && !mail.isIssued &&
        (mail.status === 'منجز' || (activeDivisionForwards.length > 0 && activeDivisionForwards.every((f: any) => f?.status === 'منجز' || f?.status === 'مؤرشف بتهميش المدير')));

    // Determine exact current holder
    let currentHolder = 'وحدة البريد الوارد';
    if (isArchivedOrIssued) {
        currentHolder = 'مؤرشف ومنجز بالكامل (وحدة الأرشفة)';
    } else if (stage === 'awaiting_outgoing_issuance') {
        currentHolder = 'وحدة البريد الصادر (بانتظار الإصدار والختم)';
    } else if (stage === 'awaiting_director_signature' || stage === 'awaiting_manager_signature') {
        currentHolder = 'مدير القسم (بانتظار التوقيع النهائي)';
    } else if (stage === 'awaiting_division_head_signature' || stage === 'employee_draft_submitted') {
        currentHolder = divisionName ? `مسؤول ${divisionName} (بانتظار توقيع المسودة)` : 'مسؤول الشعبة (بانتظار توقيع المسودة)';
    } else if (isReturned) {
        currentHolder = targetEmployee ? `مُعاد للموظف ${targetEmployee} للتعديل` : 'مُعاد للموظف للتعديل';
    } else if (isPureCompletion) {
        currentHolder = 'منجز في الشعبة ومؤرشف';
    } else if (!hasDirectorMargin && hasIncoming) {
        currentHolder = 'مكتب مدير القسم (بانتظار التهميش)';
    } else if (targetEmployee) {
        currentHolder = hasEmployeeRead
            ? `الموظف ${targetEmployee} (قيد الإجراء بعد القراءة)`
            : `الموظف ${targetEmployee} (بانتظار القراءة)`;
    } else if (divisionName) {
        currentHolder = hasDivisionReceived
            ? `${divisionName} (قيد المتابعة)`
            : `${divisionName} (بانتظار الاستلام والتوزيع)`;
    }

    const steps: LifecycleStep[] = [
        {
            key: 'incoming',
            label: mail.type === 'صادر' ? 'إنشاء المعاملة' : 'تسجيل الوارد',
            sublabel: mail.incomingNumber ? `#${mail.incomingNumber}` : (mail.date || ''),
            status: 'done',
            icon: FileText,
        },
        {
            key: 'margin',
            label: 'تهميش المدير',
            sublabel: hasDirectorMargin ? (mail.directorMargin?.marginedBy || 'تم التهميش') : 'بانتظار التهميش',
            status: hasDirectorMargin ? 'done' : (!hasDirectorMargin && hasIncoming ? 'current' : 'pending'),
            icon: PenTool,
        },
        {
            key: 'division',
            label: 'استلام الشعبة',
            sublabel: divisionName || 'بانتظار الإحالة',
            status: hasDivisionReceived || hasDraftOrEmployeeAction || isArchivedOrIssued
                ? 'done'
                : (hasDirectorMargin ? 'current' : 'pending'),
            icon: Building2,
        },
        {
            key: 'employee',
            label: 'قراءة وإجراء الموظف',
            sublabel: isReturned
                ? 'مُعاد للتعديل'
                : hasDraftOrEmployeeAction
                    ? (targetEmployee ? `${targetEmployee} (تم الإجراء)` : 'تم الإجراء')
                    : hasEmployeeRead
                        ? `قرأه ${formatShortTime(firstReceipt?.readAt || mail.employeeReadAt)}`
                        : (targetEmployee ? `بانتظار ${targetEmployee}` : 'بانتظار التنفيذ'),
            status: isReturned
                ? 'returned'
                : (hasDraftOrEmployeeAction || isArchivedOrIssued || isPureCompletion)
                    ? 'done'
                    : (hasDivisionReceived || Boolean(targetEmployee)) ? 'current' : 'pending',
            icon: UserCheck,
        },
        {
            key: 'div_head_sign',
            label: 'توقيع مسؤول الشعبة',
            sublabel: hasDivisionHeadSigned ? 'تمت المصادقة' : (stage === 'awaiting_division_head_signature' || stage === 'employee_draft_submitted' ? 'بانتظار التوقيع' : '—'),
            status: hasDivisionHeadSigned || isArchivedOrIssued
                ? 'done'
                : (stage === 'awaiting_division_head_signature' || stage === 'employee_draft_submitted')
                    ? 'current'
                    : 'pending',
            icon: ShieldCheck,
        },
        {
            key: 'director_sign',
            label: 'توقيع المدير',
            sublabel: hasDirectorSigned ? 'موقّع ومعتمد' : (stage === 'awaiting_director_signature' || stage === 'awaiting_manager_signature' ? 'بانتظار التوقيع' : '—'),
            status: hasDirectorSigned || isArchivedOrIssued
                ? 'done'
                : (stage === 'awaiting_director_signature' || stage === 'awaiting_manager_signature')
                    ? 'current'
                    : 'pending',
            icon: Stamp,
        },
        {
            key: 'archived',
            label: 'الصادر والأرشفة',
            sublabel: isArchivedOrIssued ? (mail.number && mail.number !== 'قيد التوقيع والإصدار' ? `صادر #${mail.number}` : 'مؤرشف') : (stage === 'awaiting_outgoing_issuance' ? 'قيد الإصدار' : '—'),
            status: isArchivedOrIssued || isPureCompletion
                ? 'done'
                : stage === 'awaiting_outgoing_issuance'
                    ? 'current'
                    : 'pending',
            icon: Archive,
        },
    ];

    return {
        steps,
        currentHolder,
        isCompleted: isArchivedOrIssued || isPureCompletion,
        isReturned,
        employeeReadLabel: hasEmployeeRead ? 'تمت القراءة' : 'لم يُقرأ بعد',
        employeeReadTime: formatShortTime(firstReceipt?.readAt || mail.employeeReadAt),
        employeeActionSummary: employeeActionSummary || undefined,
    };
}

export default function MailLifecycleStepper({ mail, compact = false }: { mail: any; compact?: boolean }) {
    const summary = resolveMailLifecycle(mail);
    if (!summary.steps.length) return null;

    return (
        <div
            className={`rounded-2xl border ${
                summary.isCompleted
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/60'
                    : summary.isReturned
                        ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-800/60'
                        : 'bg-slate-50/90 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700/70'
            } ${compact ? 'p-3' : 'p-4'} space-y-3`}
            dir="rtl"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-white">
                    <MapPin className={`w-4 h-4 shrink-0 ${summary.isCompleted ? 'text-emerald-500' : summary.isReturned ? 'text-rose-500' : 'text-indigo-500'}`} />
                    <span>الجهة الحالية للكتاب:</span>
                    <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-black ${
                        summary.isCompleted
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : summary.isReturned
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    }`}>
                        {summary.currentHolder}
                    </span>
                </div>
                {summary.employeeReadTime && (
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        قراءة الموظف: {summary.employeeReadTime}
                    </span>
                )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {summary.steps.map((step, idx) => {
                    const Icon = step.icon;
                    const cls =
                        step.status === 'done'
                            ? 'bg-emerald-500/10 border-emerald-400/50 text-emerald-800 dark:text-emerald-200'
                            : step.status === 'current'
                                ? 'bg-indigo-500/15 border-indigo-500 text-indigo-900 dark:text-indigo-100 ring-2 ring-indigo-500/20'
                                : step.status === 'returned'
                                    ? 'bg-rose-500/15 border-rose-500 text-rose-900 dark:text-rose-100 ring-2 ring-rose-500/20'
                                    : 'bg-white/60 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500';
                    return (
                        <div key={step.key} className={`rounded-xl border p-2 flex flex-col gap-1 transition-all ${cls}`}>
                            <div className="flex items-center justify-between gap-1">
                                <span className="text-[10px] font-black opacity-70">{idx + 1}</span>
                                {step.status === 'done' ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                ) : step.status === 'returned' ? (
                                    <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                ) : step.status === 'current' ? (
                                    <Clock className="w-3.5 h-3.5 text-indigo-500 animate-pulse shrink-0" />
                                ) : (
                                    <Icon className="w-3.5 h-3.5 opacity-50 shrink-0" />
                                )}
                            </div>
                            <div className="text-[11px] font-black leading-tight">{step.label}</div>
                            {step.sublabel && (
                                <div className="text-[10px] font-bold opacity-80 truncate" title={step.sublabel}>
                                    {step.sublabel}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
