"use client";

import { scannerPing, scannerFetchScan, openScannerSetup } from '@/lib/scannerBridge';
import { isWriteLevel } from '@/lib/permissionActions';
import React, { useEffect, useState, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { db, auth } from '@/lib/firebase';
import { collection, onSnapshot, query, orderBy, doc, updateDoc, addDoc, deleteDoc, serverTimestamp, where } from 'firebase/firestore';
import { Mail, Eye, X, CheckCircle, Clock, Download, FileText, Send, AlertTriangle, Plus, PenTool, BookOpen, Printer, HelpCircle, Search, Trash2, Stamp } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import jsQR from 'jsqr';
import { isSameDepartment, getStaffForDepartment, isProgrammerRole } from '@/lib/departments';
import { buildQualityStaffRoster, readStaffCache } from '@/lib/qualityRoster';
import { OFFICIAL_CHART_DATA } from '@/lib/orgChartData';
import { isNameMatch } from '@/lib/syncEngine';
import { soundEffects } from '@/lib/soundEffects';
import { compressDocumentScan } from '@/lib/imageCompression';
import DocumentZoomViewer from '@/components/DocumentZoomViewer';
import PartyAutocompleteInput from '@/components/PartyAutocompleteInput';
import { registerKnownParty } from '@/lib/knownParties';
import { openSystemHelp } from '@/lib/systemGuides';
import { logActivity } from '@/lib/activityLog';
import OfficialDocumentModal from '@/components/OfficialDocumentModal';
import LogisticsArchiveExplorer from '@/components/LogisticsArchiveExplorer';
import { useOfficialSignature } from '@/lib/officialSignatures';
import { OfficialSignatureButton, OfficialSignatureStamp } from '@/components/OfficialSignatureManager';
import { 
    OfficialDocumentData, 
    exportOfficialDocx, 
    printOfficialDocumentDirect,
    getSignerForDepartment,
    OFFICIAL_TEMPLATES,
    OfficialDocType
} from '@/lib/officialDocumentTemplates';

const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);
const isPdfAttachment = (val?: string | null) => Boolean(val && (val.startsWith('data:application/pdf') || /\.pdf(\?|$)/i.test(val)));

// ضغط الصورة الممسوحة بالسكنر بدقة A4 واضحة وحجم خفيف جداً (~150KB) قبل تحويلها إلى PDF واحد مشترك
async function compressImageForPdf(rawDataUrl: string): Promise<{ dataUrl: string; width: number; height: number }> {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = rawDataUrl;
    });
    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        return { dataUrl: canvas.toDataURL('image/jpeg', 0.72), width: w, height: h };
    }
    return { dataUrl: rawDataUrl, width: img.width, height: img.height };
}

// استخراج رقم الكتاب وتاريخه والجهة من اسم الملف المُصدّر من برنامج الأرشفة المحلي على حاسوب الأرشفة
function parseArchiveFileNameMetadata(fileName: string): { number?: string; date?: string; sender?: string; subject?: string } {
    const base = String(fileName || '').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
    if (!base) return {};
    const out: { number?: string; date?: string; sender?: string; subject?: string } = {};
    const dateMatch = base.match(/(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})/);
    if (dateMatch) {
        const parts = dateMatch[1].split(/[-/.]/);
        if (parts[0].length === 4) {
            out.date = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
        } else if (parts[2]?.length === 4) {
            out.date = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
    }
    const strippedDate = dateMatch ? base.replace(dateMatch[0], ' ') : base;
    const numMatch = strippedDate.match(/(?:رقم\s*)?(\d{2,7}(?:\/\d{1,4})?)/);
    if (numMatch) {
        out.number = numMatch[1];
    }
    const textRest = strippedDate
        .replace(numMatch ? numMatch[0] : '', ' ')
        .replace(/[-–—|/\\]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (textRest.length >= 3) {
        out.subject = textRest;
    }
    return out;
}

// تحويل أي كتاب ممسوح بالسكنر أو صورة إلى ملف PDF مضغوط خفيف الحجم وحفظه مرة واحدة فقط على السيرفر (نسخة واحدة مشتركة للمدير والشعبة والأرشفة)
async function uploadMailAttachmentToServer(rawAttachment: string | null, folder: 'incoming' | 'outgoing'): Promise<string | null> {
    // إذا كان المرفق رابطاً محفوظاً مسبقاً على السيرفر (/api/files/...) نعيده كما هو بدون إعادة رفع أو تكرار النسخة
    if (!rawAttachment || !rawAttachment.startsWith('data:')) return rawAttachment;
    try {
        let pdfDataUrl = rawAttachment;
        if (!rawAttachment.startsWith('data:application/pdf')) {
            const { jsPDF } = await import('jspdf');
            const compressed = await compressImageForPdf(rawAttachment);
            const orientation = compressed.width > compressed.height ? 'l' : 'p';
            const docPdf = new jsPDF({ orientation, unit: 'mm', format: 'a4', compress: true });
            const pageW = docPdf.internal.pageSize.getWidth();
            const pageH = docPdf.internal.pageSize.getHeight();
            const ratio = Math.min(pageW / compressed.width, pageH / compressed.height);
            const drawW = compressed.width * ratio;
            const drawH = compressed.height * ratio;
            const x = (pageW - drawW) / 2;
            const y = (pageH - drawH) / 2;
            docPdf.addImage(compressed.dataUrl, 'JPEG', x, y, drawW, drawH, undefined, 'FAST');
            pdfDataUrl = docPdf.output('datauristring');
        }

        const token = await auth.currentUser?.getIdToken().catch(() => '') || '';
        const now = new Date();
        const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const fileName = `mail/${folder}/${ym}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}.pdf`;
        const res = await fetch('/api/upload-image', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ base64: pdfDataUrl, path: fileName }),
        });
        if (res.ok) {
            const data = await res.json().catch(() => null);
            if (data?.url) return data.url;
        }
    } catch (e) {
        console.warn('Server PDF upload fallback to inline:', e);
    }
    return rawAttachment;
}

// ✅ الأسماء الدقيقة المستخدمة عبر جميع الصفحات - لا تعدّل دون تحديث الصفحات المقابلة
const ALL_DEPARTMENTS = [
    'مكتب مدير القسم',
    'الإدارة والحاسبة',                    // admin/page.tsx
    'شعبة متابعة الجنوبية وواسط',          // southern/page.tsx
    'شعبة متابعة الفرات الاوسط',           // middle-euphrates/page.tsx
    'المتابعة المركزية',                   // central/page.tsx
    'متابعة الغربية وكركوك',               // western/page.tsx
    'شعبة متابعة الحوضيات',               // tankers/page.tsx
    'شعبة متابعة النقل الأهلي',            // private-transport/page.tsx
    'وحدة تقييم الأداء',                   // performance/page.tsx
    'شعبة المتابعة اللوجستية'              // logistics/page.tsx
];

const DEPT_INCOMING_PERMISSION_MAP: Record<string, string> = {
    'الإدارة والحاسبة':               'admin_incoming_mail',
    'شعبة متابعة الجنوبية وواسط':     'southern_incoming_mail',
    'شعبة متابعة الفرات الاوسط':      'middle_euphrates_incoming_mail',
    'المتابعة المركزية':              'central_incoming_mail',
    'متابعة الغربية وكركوك':          'western_incoming_mail',
    'شعبة متابعة الحوضيات':          'tankers_incoming_mail',
    'شعبة متابعة النقل الأهلي':       'private_transport_incoming_mail',
    'وحدة تقييم الأداء':              'performance_incoming_mail',
    'شعبة المتابعة اللوجستية':        'logistics_incoming_mail'
};

/**
 * ✅ hasPerm: يفحص صلاحية بغض النظر عن شكل permissions
 * - Object (الشكل المعتمد): { admin_incoming_mail: 'view'|'edit' }
 * - Array (legacy):         ['admin_incoming_mail', ...]
 */
const hasPerm = (permissions: any, permKey: string): boolean => {
    if (!permissions || !permKey) return false;
    if (Array.isArray(permissions)) return permissions.includes(permKey);
    if (typeof permissions === 'object') {
        const val = permissions[permKey];
        return val === 'view' || isWriteLevel(val) || val === 'manager';
    }
    return false;
};

export default function BranchMailSystem({ 
    departmentName, 
    mode = 'incoming', 
    theme = 'dark',
    allowAddIncoming = true,
    hideArchiveExplorer = false
}: { 
    departmentName: string, 
    mode: 'incoming' | 'outgoing', 
    theme?: string,
    allowAddIncoming?: boolean,
    hideArchiveExplorer?: boolean
}) {
    const [mail, setMail] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [viewMail, setViewMail] = useState<any>(null);
    const [showCompleteForm, setShowCompleteForm] = useState(false);
    const [completionNote, setCompletionNote] = useState('');
    const [replyNumber, setReplyNumber] = useState('');
    const [completionAttachment, setCompletionAttachment] = useState<string | null>(null);
    const [completionAttachmentName, setCompletionAttachmentName] = useState<string>('');
    const [completionUploading, setCompletionUploading] = useState(false);
    const completionFileInputRef = useRef<HTMLInputElement>(null);
    const [showRerouteForm, setShowRerouteForm] = useState(false);
    const { user, profile } = useAuth() as any;
    const { signatureUrl } = useOfficialSignature(user, profile);
    const [attachSigOutgoing, setAttachSigOutgoing] = useState(true);
    const [attachSigReroute, setAttachSigReroute] = useState(true);
    
    // States for Forwarding / Creating Outgoing
    const [showCreateForm, setShowCreateForm] = useState(false);
    const [showOfficialDocModal, setShowOfficialDocModal] = useState(false);
    const [editingOfficialDoc, setEditingOfficialDoc] = useState<OfficialDocumentData | null>(null);
    const [targetDept, setTargetDept] = useState('');
    const [forwardDirective, setForwardDirective] = useState('');
    const [showIncomingMailForm, setShowIncomingMailForm] = useState(false);
    const [incomingMailData, setIncomingMailData] = useState({ 
        incomingNumber: '', 
        incomingDate: '', 
        incomingTime: '', 
        number: '', 
        date: '', 
        party: '', 
        subject: '',
        committeeChair: ''
    });

    // احتساب وتخمين رقم الوارد التسلسلي المقترح تلقائياً لوحدة الوارد
    const getNextIncomingNumber = () => {
        const incNums = mail
            .filter(m => m.type === 'وارد')
            .map(m => parseInt(m.incomingNumber || m.number || '0', 10))
            .filter(n => !isNaN(n) && n > 0);
        const maxNum = incNums.length > 0 ? Math.max(...incNums) : 3211;
        return String(maxNum + 1);
    };

    const handleOpenIncomingForm = () => {
        const nextNum = getNextIncomingNumber();
        const now = new Date();
        const timeStr = now.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' });
        setIncomingMailData({
            incomingNumber: nextNum,
            incomingDate: now.toISOString().split('T')[0],
            incomingTime: timeStr,
            number: '',
            date: now.toISOString().split('T')[0],
            party: '',
            subject: '',
            committeeChair: ''
        });
        setAttachment(null);
        setShowIncomingMailForm(true);
    };

    const [newMail, setNewMail] = useState({ subject: '', number: '', to: '', committeeChair: '' });
    const [attachment, setAttachment] = useState<string | null>(null);
    const [ocrBusy, setOcrBusy] = useState(false);
    const [ocrStatus, setOcrStatus] = useState('');
    const [previewAttachmentZoom, setPreviewAttachmentZoom] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // States for Issuing Outgoing Books (وحدة الصادر بشعبة الإدارة المركزية)
    const [showIssueModal, setShowIssueModal] = useState(false);
    const [issueMailTarget, setIssueMailTarget] = useState<any>(null);
    const [issueNumber, setIssueNumber] = useState('');
    const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0]);
    const [issueParty, setIssueParty] = useState('');
    const [issueDispatchMethod, setIssueDispatchMethod] = useState('بريد رسمي');
    const [issueNotes, setIssueNotes] = useState('');
    const [issuing, setIssuing] = useState(false);
    const [outgoingStatusFilter, setOutgoingStatusFilter] = useState<'all' | 'ready_for_issuance' | 'issued' | 'draft_awaiting_signature'>('all');
    const [outgoingSearchQuery, setOutgoingSearchQuery] = useState('');

    const [branchUsers, setBranchUsers] = useState<any[]>([]);
    const [showAssignForm, setShowAssignForm] = useState(false);
    const [assignUserUid, setAssignUserUid] = useState('');
    const [assignDirective, setAssignDirective] = useState('');
    const [editingAssignmentIdx, setEditingAssignmentIdx] = useState<number | null>(null);

    const QUICK_ASSIGN_MARGINS = [
        'للاطلاع واتخاذ اللازم',
        'للمتابعة وإعداد الإجابة',
        'للعلم والعمل بموجبه',
        'للإجراء العاجل وإعلامنا',
        'للتدقيق وإبداء الرأي',
        'للحفظ مع الأوليات',
    ];

    // فلاتر البحث الشاملة (للوارد والصادر)
    const [mailSearch, setMailSearch] = useState('');
    const [mailPartyFilter, setMailPartyFilter] = useState('');
    const [mailDateFrom, setMailDateFrom] = useState('');
    const [mailDateTo, setMailDateTo] = useState('');
    const [mailStatusFilter, setMailStatusFilter] = useState<'all' | 'pending' | 'read' | 'completed'>('all');

    // استخراج الوحدات الرسمية المعتمدة للشعبة حصراً من الهيكلية التنظيمية (OFFICIAL_CHART_DATA)
    const branchUnits = useMemo(() => {
        const matchedBranch = (OFFICIAL_CHART_DATA?.branches || []).find((b: any) =>
            isSameDepartment(b.name || '', departmentName)
        );
        if (matchedBranch && Array.isArray(matchedBranch.units) && matchedBranch.units.length > 0) {
            return matchedBranch.units.map((u: any) => String(u.name || '').trim()).filter(Boolean);
        }
        return [];
    }, [departmentName]);

    useEffect(() => {
        const buildMergedList = (loginUsers: any[] = []) => {
            const rosterStaff = (() => {
                try {
                    return buildQualityStaffRoster(readStaffCache()).filter((s: any) =>
                        s?.isActive !== false && s?.department && isSameDepartment(s.department, departmentName)
                    );
                } catch {
                    return [];
                }
            })();

            const officialStaff = getStaffForDepartment(departmentName).map(s => ({
                id: s.id,
                name: s.name,
                jobTitle: s.jobTitle,
                position: s.position,
                unit: s.unit,
                role: s.role,
                department: s.department
            }));

            // دمج ذكي يمنع تكرار الاسم (مثل حيدر رحمن خليف مع حيدر رحمن خليف غالي الدعم) ويمنع أي سطر فارغ أو موظف من خارج الشعبة
            const mergedList: any[] = [];
            const upsertPerson = (person: any) => {
                const displayName = String(person?.name || person?.fullName || '').trim();
                if (!displayName || displayName.length < 3) return;
                if (!person?.department || !isSameDepartment(person.department, departmentName)) return;

                const idx = mergedList.findIndex((existing) =>
                    (existing.uid && person.uid && existing.uid === person.uid) ||
                    isNameMatch(existing.name || '', displayName)
                );
                if (idx >= 0) {
                    const prev = mergedList[idx];
                    const bestName = displayName.length > String(prev.name || '').length ? displayName : prev.name;
                    mergedList[idx] = {
                        ...prev,
                        ...person,
                        name: bestName,
                        id: person.uid || prev.uid || person.id || prev.id,
                        unit: prev.unit || person.unit || '',
                        jobTitle: prev.jobTitle || person.jobTitle || '',
                    };
                } else {
                    mergedList.push({
                        ...person,
                        name: displayName,
                        id: person.uid || person.id || displayName,
                    });
                }
            };

            // 1) جدول الملاك المعتمد للشعبة أولاً (الأسماء الرباعية الكاملة والوحدات الصحيحة)
            rosterStaff.forEach(upsertPerson);
            // 2) القائمة الأساسية للشعبة (إن كان هناك موظف غير مضاف بعد)
            officialStaff.forEach(upsertPerson);
            // 3) ربط UID الحقيقي من users_login لموظفي نفس الشعبة حصراً
            loginUsers.forEach((u: any) => {
                if (u.isActive === false || u.isDeleted === true || u.accountType === 'external' || u.isExternalEntity) return;
                if (!u.department || !isSameDepartment(u.department, departmentName)) return;
                upsertPerson(u);
            });

            setBranchUsers(mergedList);
        };

        // تعبئة فورية من جدول الملاك المحلي حتى لا تكون القائمة فارغة أبداً
        buildMergedList([]);

        const qUsers = query(collection(db, 'users_login'), where('isActive', '==', true));
        const unsubUsers = onSnapshot(
            qUsers,
            (snap) => {
                const loginUsers = snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
                buildMergedList(loginUsers);
            },
            () => {
                buildMergedList([]);
            }
        );
        return () => unsubUsers();
    }, [departmentName]);

    // تسجيل حالة «مقروء من قبل الشعبة» تلقائياً فور فتح الكتاب ليظهر للمدير
    useEffect(() => {
        if (!viewMail || mode !== 'incoming') return;
        const forwards = safeArray(viewMail.forwardedTo);
        const idx = forwards.findIndex((f: any) => isSameDepartment(typeof f === 'string' ? f : f.department, departmentName));
        if (idx < 0) return;
        const entry = forwards[idx];
        if (typeof entry === 'object' && entry.readByDivisionAt) return;

        const nowIso = new Date().toISOString();
        const readerName = profile?.name || user?.displayName || 'مسؤول الشعبة';
        const updatedForwards = forwards.map((f: any, i: number) => {
            if (i !== idx) return f;
            const base = typeof f === 'string' ? { department: f, status: 'قيد الإنجاز' } : { ...f };
            return {
                ...base,
                readByDivisionAt: nowIso,
                readByDivisionBy: readerName,
            };
        });
        updateDoc(doc(db, 'admin_mail', viewMail.id), {
            forwardedTo: updatedForwards,
            lastReadByDivision: departmentName,
            lastReadByDivisionAt: nowIso,
        }).catch(() => {});
    }, [viewMail?.id, mode, departmentName, profile?.name, user?.displayName]);

    useEffect(() => {
        if (!profile?.role && !user) return;
        const currentRole = profile?.role || user?.role;
        const uid = profile?.uid || user?.uid;
        
        const q = collection(db, 'admin_mail');
        const unsub = onSnapshot(q, (snap) => {
            const getTs = (d: any) => {
                if (d?.timestamp?.seconds) return d.timestamp.seconds * 1000;
                if (typeof d?.timestamp === 'number') return d.timestamp;
                if (d?.createdAt?.seconds) return d.createdAt.seconds * 1000;
                if (d?.date) { const t = Date.parse(d.date); if (!isNaN(t)) return t; }
                return 0;
            };
            const allMail = snap.docs
                .map(d => ({ id: d.id, ...d.data() } as any))
                .sort((a, b) => getTs(b) - getTs(a));
            
            let filteredMail = [];
            if (mode === 'incoming') {
                filteredMail = allMail.filter(m => {
                    const isAwaitingDirectorMargin =
                        m.stage === 'awaiting_director_margin' ||
                        m.status === 'بانتظار تهميش الإدارة العليا' ||
                        (m.type === 'وارد' && !m.directorMargin && !m.stage);
                    if (isAwaitingDirectorMargin && departmentName !== 'الإدارة والحاسبة') return false;

                    const forwards = safeArray(m.forwardedTo);
                    const myForward = forwards.find(f => isSameDepartment(typeof f === 'string' ? f : f.department, departmentName));
                    const isForStaff = m.targetEmployeeDepartment && isSameDepartment(m.targetEmployeeDepartment, departmentName);
                    const isFromMe = (m.sourceDepartment && isSameDepartment(m.sourceDepartment, departmentName)) || (m.department && isSameDepartment(m.department, departmentName));
                    if (!myForward && !isForStaff && !(m.type === 'وارد' && isFromMe)) return false;
                    
                    const hasIncomingPermission = hasPerm(profile?.permissions, DEPT_INCOMING_PERMISSION_MAP[departmentName]);
                    const isDeptStaff = profile?.department && isSameDepartment(profile.department, departmentName);
                    const canViewAllBranchMail = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'branch_manager', 'deputy_branch_manager', 'unit_manager'].includes(currentRole) || hasIncomingPermission || isProgrammerRole(currentRole) || isDeptStaff;
                    
                    if (!canViewAllBranchMail) {
                        const assignments = safeArray(myForward?.assignments);
                        return assignments.some(a => a.assignedToUid === uid);
                    }
                    
                    return true;
                });
            } else {
                // Outgoing mail
                if (departmentName === 'الإدارة والحاسبة') {
                    // وحدة الصادر المركزية للقسم — تستقبل كافة الكتب الصادرة الموقعة من المدير من كافة الشعب + كتب الإدارة
                    filteredMail = allMail.filter(m => {
                        const isOutgoingItem =
                            m.type === 'صادر' ||
                            m.stage === 'ready_for_outgoing_issuance' ||
                            m.stage === 'awaiting_manager_signature' ||
                            m.stage === 'archived_outgoing';
                        if (!isOutgoingItem) return false;
                        const isFromAdmin = isSameDepartment(m.sourceDepartment || '', 'الإدارة والحاسبة');
                        const isReadyForIssuance = m.stage === 'ready_for_outgoing_issuance' || m.status === 'موقع من مدير القسم - محال لوحدة الصادر' || m.status?.includes('لوحدة الصادر');
                        const isForwardedToAdmin = safeArray(m.forwardedTo).some(f => isSameDepartment(typeof f === 'string' ? f : f.department, 'الإدارة والحاسبة'));
                        const isAlreadyIssued = m.isIssued === true || m.stage === 'archived_outgoing';
                        const isDraftAwaitingSign = m.stage === 'awaiting_manager_signature' || m.status === 'بانتظار توقيع ومصادقة مدير القسم';
                        return isFromAdmin || isReadyForIssuance || isForwardedToAdmin || isAlreadyIssued || isDraftAwaitingSign;
                    });
                } else {
                    // شعب القسم الأخرى ترى كتبها الصادرة + مسودات الإجراءات المرفوعة من موظفي الشعبة
                    filteredMail = allMail.filter(m => {
                        const isOutgoingItem =
                            m.type === 'صادر' ||
                            m.stage === 'employee_draft_submitted' ||
                            m.stage === 'awaiting_manager_signature' ||
                            m.stage === 'ready_for_outgoing_issuance' ||
                            Boolean(m.outgoingProcedure);
                        if (!isOutgoingItem) return false;
                        const forwards = safeArray(m.forwardedTo);
                        const hasDeptForward = forwards.some(f => isSameDepartment(typeof f === 'string' ? f : f.department, departmentName));
                        return (
                            isSameDepartment(m.sourceDepartment || '', departmentName) ||
                            isSameDepartment(m.createdByEmployeeDept || '', departmentName) ||
                            isSameDepartment(m.department || '', departmentName) ||
                            isSameDepartment(m.targetEmployeeDepartment || '', departmentName) ||
                            hasDeptForward
                        );
                    });
                }
            }
            
            setMail(filteredMail);
            setLoading(false);
        }, (err) => {
            console.error(err);
            setLoading(false);
        });
        return () => unsub();
    }, [departmentName, mode, profile, user]);

    const handleViewMail = async (m: any) => {
        setViewMail(m);
        try {
            await logActivity(
                profile || user,
                'قراءة كتاب',
                `تمت قراءة/معاينة كتاب (${m.type || 'بريد'}) رقم: ${m.number || '-'} بعنوان: "${m.subject || '-'}"`,
                {
                    mailId: m.id,
                    mailNumber: m.number,
                    subject: m.subject,
                    department: departmentName,
                }
            );
        } catch {}
        
        if (mode === 'incoming') {
            const forwards = safeArray(m.forwardedTo);
            const myForwardIndex = forwards.findIndex(f => (typeof f === 'string' ? f : f.department) === departmentName);
            
            if (myForwardIndex !== -1) {
                const myForward = forwards[myForwardIndex];
                if (typeof myForward !== 'string' && !myForward.readAt) {
                    try {
                        const updatedForwards = [...forwards];
                        updatedForwards[myForwardIndex] = {
                            ...myForward,
                            readAt: new Date().toISOString(),
                            readBy: profile?.name || user?.email || 'موظف'
                        };
                        
                        await updateDoc(doc(db, 'admin_mail', m.id), {
                            forwardedTo: updatedForwards
                        });
                        
                        setViewMail({ ...m, forwardedTo: updatedForwards });
                    } catch (error) {
                        console.error("Failed to mark mail as read", error);
                    }
                }
            }
        }
    };

    const handleCompleteMail = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!viewMail) return;
        
        try {
            const currentRole = profile?.role || user?.role;
            const hasIncomingPermission = hasPerm(profile?.permissions, DEPT_INCOMING_PERMISSION_MAP[departmentName]);
            const isDeptStaff = profile?.department && isSameDepartment(profile.department, departmentName);
            const canManageBranchMail = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'branch_manager', 'deputy_branch_manager'].includes(currentRole) || hasIncomingPermission || isProgrammerRole(currentRole) || isDeptStaff;
            const uid = profile?.uid || user?.uid;
            const userName = profile?.name || user?.email || 'موظف';

            const updatedForwards = safeArray(viewMail.forwardedTo).map(f => {
                const fDept = typeof f === 'string' ? f : f.department;
                if (isSameDepartment(fDept, departmentName)) {
                    if (canManageBranchMail) {
                        return {
                            ...f,
                            status: 'منجز',
                            completionNote: completionNote,
                            replyNumber: replyNumber,
                            completionAttachment: completionAttachment || f.completionAttachment || null,
                            completionAttachmentName: completionAttachmentName || f.completionAttachmentName || '',
                            completionDate: new Date().toISOString()
                        };
                    } else {
                        const updatedAssignments = safeArray(f.assignments).map((a: any) => {
                            if (a.assignedToUid === uid) {
                                return {
                                    ...a,
                                    status: 'منجز',
                                    actionTaken: completionNote + (replyNumber ? ` (كتاب رقم: ${replyNumber})` : ''),
                                    completionAttachment: completionAttachment || a.completionAttachment || null,
                                    completionAttachmentName: completionAttachmentName || a.completionAttachmentName || '',
                                    completionDate: new Date().toISOString()
                                };
                            }
                            return a;
                        });
                        return { 
                            ...f, 
                            assignments: updatedAssignments,
                            status: 'منجز',
                            completionNote: completionNote,
                            replyNumber: replyNumber,
                            completionAttachment: completionAttachment || f.completionAttachment || null,
                            completionAttachmentName: completionAttachmentName || f.completionAttachmentName || ''
                        };
                    }
                }
                return f;
            });

            const updatePayload: any = {
                forwardedTo: updatedForwards
            };
            if (completionAttachment) {
                updatePayload.lastCompletionAttachment = completionAttachment;
                updatePayload.lastCompletionAttachmentName = completionAttachmentName;
            }

            await updateDoc(doc(db, 'admin_mail', viewMail.id), updatePayload);

            setViewMail({ 
                ...viewMail, 
                forwardedTo: updatedForwards,
                ...(completionAttachment ? {
                    lastCompletionAttachment: completionAttachment,
                    lastCompletionAttachmentName: completionAttachmentName
                } : {})
            });
            setShowCompleteForm(false);
            setCompletionNote('');
            setReplyNumber('');
            setCompletionAttachment(null);
            setCompletionAttachmentName('');
            globalShowAlert('تم تأكيد إنجاز الكتاب بنجاح وحفظ كتاب الرد والمرفقات!', 'success');
        } catch (error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء تحديث حالة البريد');
        }
    };

    const handleAssignToEmployee = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!viewMail || !assignUserUid) return;

        try {
            const isUnitTarget = assignUserUid.startsWith('unit::');
            const targetUnitName = isUnitTarget ? assignUserUid.slice(6) : '';
            const assignedUser = isUnitTarget ? null : branchUsers.find(u => u.id === assignUserUid);
            const employeeName = isUnitTarget
                ? targetUnitName
                : (assignedUser?.name || assignedUser?.email || 'الموظف المعني');
            const employeeId = isUnitTarget ? `unit::${targetUnitName}` : (assignedUser?.id || assignUserUid);
            const employeeRole = isUnitTarget
                ? 'وحدة داخل الشعبة'
                : (assignedUser?.jobTitle || assignedUser?.position || assignedUser?.role || 'موظف');

            const assignedByName = profile?.name || user?.displayName || 'مسؤول الشعبة';
            const updatedForwards = safeArray(viewMail.forwardedTo).map(f => {
                const fDept = typeof f === 'string' ? f : f.department;
                if (isSameDepartment(fDept, departmentName)) {
                    const currentAssignments = safeArray(f.assignments);
                    const newEntry = {
                        assignedToUid: employeeId,
                        assignedToName: employeeName,
                        assignedToRole: employeeRole,
                        assignedByName,
                        directive: assignDirective || 'للاطلاع واتخاذ اللازم',
                        status: 'قيد الإنجاز',
                        timestamp: new Date().toISOString()
                    };
                    const nextAssignments = editingAssignmentIdx !== null && currentAssignments[editingAssignmentIdx]
                        ? currentAssignments.map((a: any, i: number) => i === editingAssignmentIdx ? { ...a, ...newEntry } : a)
                        : [...currentAssignments, newEntry];
                    return {
                        ...(typeof f === 'string' ? { department: f, status: 'قيد الإنجاز' } : f),
                        assignments: nextAssignments,
                    };
                }
                return f;
            });

            await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                forwardedTo: updatedForwards,
                targetEmployeeId: employeeId,
                targetEmployeeName: employeeName,
                targetEmployeeDepartment: departmentName,
                branchHeadMargin: assignDirective || 'للاطلاع واتخاذ اللازم',
                branchHeadAssignedBy: assignedByName,
                stage: 'assigned_to_employee',
                status: `محال إلى: ${employeeName}`
            });

            soundEffects.playSuccessChime();
            setViewMail({ 
                ...viewMail, 
                forwardedTo: updatedForwards,
                targetEmployeeId: employeeId,
                targetEmployeeName: employeeName,
                targetEmployeeDepartment: departmentName,
                branchHeadMargin: assignDirective || 'للاطلاع واتخاذ اللازم'
            });
            setShowAssignForm(false);
            setEditingAssignmentIdx(null);
            setAssignUserUid('');
            setAssignDirective('');
            globalShowAlert(
                editingAssignmentIdx !== null
                    ? `تم تعديل الإحالة إلى (${employeeName}) بنجاح ✓`
                    : `تم إحالة البريد بنجاح إلى (${employeeName}) ✓`,
                'success'
            );
            try {
                await logActivity(
                    profile || user,
                    'تحويل / إحالة كتاب',
                    `تمت إحالة الكتاب رقم (${viewMail.number || '-'}) بعنوان "${viewMail.subject || '-'}" إلى الموظف (${employeeName})`,
                    {
                        mailId: viewMail.id,
                        mailNumber: viewMail.number,
                        targetEmployee: employeeName,
                        targetUid: assignUserUid,
                        actionType: 'assign_to_employee',
                        department: departmentName
                    }
                );
            } catch {}
        } catch(error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء إحالة البريد');
        }
    };

    const handleRerouteMail = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!viewMail || !targetDept) return;
        
        try {
            const updatedForwards = safeArray(viewMail.forwardedTo).map(f => {
                const fDept = typeof f === 'string' ? f : f.department;
                if (fDept === departmentName) {
                    return {
                        ...f,
                        status: 'منجز',
                        completionNote: 'تمت إعادة التوجيه لشعبة أخرى',
                        completionDate: new Date().toISOString()
                    };
                }
                return f;
            });

            updatedForwards.push({
                department: targetDept,
                directive: forwardDirective || 'تم إعادة التوجيه للجهة المعنية.',
                timestamp: new Date().toISOString(),
                status: 'قيد الإنجاز',
                reroutedFrom: departmentName,
                signature: {
                    name: profile?.name || user?.email || 'موظف',
                    title: profile?.position || 'مسؤول شعبة / إعادة توجيه',
                    timestamp: new Date().toISOString(),
                    ...(attachSigReroute && signatureUrl ? { signatureImage: signatureUrl } : {})
                }
            });

            await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                forwardedTo: updatedForwards
            });

            setViewMail({ ...viewMail, forwardedTo: updatedForwards });
            setShowRerouteForm(false);
            setTargetDept('');
            setForwardDirective('');
            globalShowAlert('تمت إعادة توجيه البريد بنجاح', 'success');
            try {
                await logActivity(
                    profile || user,
                    'تحويل / إحالة كتاب',
                    `تمت إعادة توجيه/تحويل الكتاب رقم (${viewMail.number || '-'}) بعنوان "${viewMail.subject || '-'}" إلى شعبة (${targetDept})`,
                    {
                        mailId: viewMail.id,
                        mailNumber: viewMail.number,
                        targetDepartment: targetDept,
                        actionType: 'reroute_department',
                        department: departmentName
                    }
                );
            } catch {}
        } catch (error) {
            globalShowAlert('حدث خطأ أثناء إعادة توجيه البريد');
        }
    };

    const handleForwardAsCircular = async () => {
        if (!viewMail) return;
        
        globalShowConfirm('هل أنت متأكد من تحويل هذا البريد كتعميم مركزي ليعمم على الشعب؟', async () => {
            try {
                // Add to admin_broadcasts
                await addDoc(collection(db, 'admin_broadcasts'), {
                    title: viewMail.subject,
                    details: `تعميم محول من الإدارة:\nرقم الكتاب: ${viewMail.number}\nتاريخ الكتاب: ${viewMail.date}\nالجهة الوارد منها: ${viewMail.party || '-'}`,
                    type: 'instruction',
                    timestamp: serverTimestamp(),
                    createdBy: profile?.name || user?.email || 'مدير القسم',
                    creatorId: profile?.uid || user?.uid,
                    department: 'الإدارة والحاسبة',
                    status: 'pending_admin',
                    attachment: null, // مرجعي من البريد الأصلي عبر mailId لمنع تكرار وتضخم قاعدة البيانات
                    mailId: viewMail.id
                });
                
                const updatedForwards = safeArray(viewMail.forwardedTo).map(f => {
                    const fDept = typeof f === 'string' ? f : f.department;
                    if (fDept === departmentName) {
                        return {
                            ...f,
                            status: 'منجز',
                            completionNote: 'تم تحويله كتعميم مركزي',
                            completionDate: new Date().toISOString()
                        };
                    }
                    return f;
                });

                await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                    forwardedTo: updatedForwards
                });
                
                setViewMail({ ...viewMail, forwardedTo: updatedForwards });
                setShowCompleteForm(false);
                setShowRerouteForm(false);
                globalShowAlert('تم تحويل الكتاب كتعميم بنجاح', 'success');
            } catch (error) {
                console.error(error);
                globalShowAlert('حدث خطأ أثناء تحويل البريد كتعميم');
            }
        });
    };
    const handleManagerSign = async () => {
        if (!viewMail) return;
        
        try {
            const updatedForwards = safeArray(viewMail.forwardedTo).map(f => {
                const fDept = typeof f === 'string' ? f : f.department;
                if (fDept === departmentName) {
                    return {
                        ...f,
                        status: 'منجز',
                        completionNote: 'تم توقيع ومصادقة الكتاب',
                        completionDate: new Date().toISOString()
                    };
                }
                return f;
            });

            await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                forwardedTo: updatedForwards,
                managerSignature: {
                    name: profile?.name || user?.email || 'مدير القسم',
                    timestamp: new Date().toISOString()
                }
            });

            setViewMail({ 
                ...viewMail, 
                forwardedTo: updatedForwards,
                managerSignature: {
                    name: profile?.name || user?.email || 'مدير القسم',
                    timestamp: new Date().toISOString()
                }
            });
            globalShowAlert('تمت المصادقة على الكتاب بنجاح!');
        } catch (error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء مصادقة الكتاب');
        }
    };

    const handleSignOutgoingDirector = async () => {
        if (!viewMail) return;
        try {
            const signerName = profile?.name || user?.displayName || 'علي صباح حسن';
            const signerPosition = profile?.position || 'مدير قسم التنسيق والمتابعة المركزي';
            const timestamp = new Date().toISOString();
            const signatureData = {
                name: signerName,
                role: signerPosition,
                timestamp: timestamp,
                signatureType: 'director_official',
                ...(signatureUrl ? { signatureImage: signatureUrl } : {})
            };

            const updatedForwards = [
                {
                    department: 'الإدارة والحاسبة',
                    directive: `تمت المصادقة والتوقيع من قبل السيد مدير القسم (${signerName}). يرجى توليد رقم صادر قسم رسمي وتاريخ صادر وتصدير وأرشفة الكتاب فوراً.`,
                    status: 'بانتظار الإصدار والتصدير',
                    timestamp: timestamp
                }
            ];

            let updatedOfficialDoc = viewMail.officialDocData ? {
                ...viewMail.officialDocData,
                signerName: signerName,
                signerTitle: signerPosition,
                signerRoleType: 'director'
            } : null;

            await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                managerSignature: signatureData,
                isApprovedByManager: true,
                status: 'موقع ومصادق من مدير القسم - بانتظار إصدار الإدارة',
                stage: 'ready_for_outgoing_issuance',
                isSigned: true,
                signedAt: timestamp,
                forwardedTo: updatedForwards,
                ...(updatedOfficialDoc ? { officialDocData: updatedOfficialDoc } : {})
            });

            if (viewMail.originMailId) {
                try {
                    await updateDoc(doc(db, 'admin_mail', viewMail.originMailId), {
                        status: 'موقع ومصادق من مدير القسم - بانتظار إصدار الإدارة',
                        stage: 'ready_for_outgoing_issuance',
                        lastActionAt: timestamp
                    });
                } catch {}
            }

            soundEffects.playSuccessChime();
            setViewMail({ 
                ...viewMail, 
                managerSignature: signatureData, 
                isApprovedByManager: true,
                status: 'موقع ومصادق من مدير القسم - بانتظار إصدار الإدارة',
                stage: 'ready_for_outgoing_issuance',
                forwardedTo: updatedForwards,
                ...(updatedOfficialDoc ? { officialDocData: updatedOfficialDoc } : {})
            });
            globalShowAlert(`تم توقيع ومصادقة الكتاب رسمياً بختم (${signerName}) وتحويله لوحدة الصادر بشعبة الإدارة للإصدار الفوري`, 'success');
        } catch (err) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء توقيع الكتاب');
        }
    };

    const handleSignBranchMemo = async () => {
        if (!viewMail) return;
        try {
            const signerName = profile?.name || user?.displayName || 'مسؤول الشعبة';
            const signerPosition = profile?.position || `مسؤول ${departmentName}`;
            const timestamp = new Date().toISOString();
            const signatureData = {
                name: signerName,
                role: signerPosition,
                department: departmentName,
                timestamp: timestamp,
                signatureType: 'branch_head',
                ...(signatureUrl ? { signatureImage: signatureUrl } : {})
            };

            const updatedForwards = [
                {
                    department: 'مكتب مدير القسم',
                    directive: `إجراء مدقق ومصادق وموقع من مسؤول الشعبة (${signerName})، مرفوع للسيد مدير القسم للتوقيع والمصادقة تمهيداً للإحالة لوحدة الصادر.`,
                    status: 'بانتظار توقيع ومصادقة مدير القسم',
                    timestamp: timestamp
                },
                {
                    department: 'الإدارة والحاسبة',
                    directive: 'مرور بالإدارة للعلم والتدقيق الإداري تمهيداً للإصدار والتصدير الرسمي.',
                    status: 'قيد المتابعة الإدارية',
                    timestamp: timestamp
                }
            ];

            let updatedOfficialDoc = viewMail.officialDocData ? {
                ...viewMail.officialDocData,
                signerName: signerName,
                signerTitle: signerPosition
            } : null;

            await updateDoc(doc(db, 'admin_mail', viewMail.id), {
                branchHeadSignature: signatureData,
                status: 'بانتظار مصادقة وتوقيع مدير القسم (مروراً بالإدارة)',
                stage: 'awaiting_manager_signature',
                isBranchSigned: true,
                signedAt: timestamp,
                forwardedTo: updatedForwards,
                ...(updatedOfficialDoc ? { officialDocData: updatedOfficialDoc } : {})
            });

            if (viewMail.originMailId) {
                try {
                    await updateDoc(doc(db, 'admin_mail', viewMail.originMailId), {
                        status: 'بانتظار مصادقة وتوقيع مدير القسم (مروراً بالإدارة)',
                        stage: 'awaiting_manager_signature',
                        lastActionAt: timestamp
                    });
                } catch {}
            }

            soundEffects.playSuccessChime();
            setViewMail({ 
                ...viewMail, 
                branchHeadSignature: signatureData, 
                status: 'بانتظار مصادقة وتوقيع مدير القسم (مروراً بالإدارة)',
                stage: 'awaiting_manager_signature',
                forwardedTo: updatedForwards,
                ...(updatedOfficialDoc ? { officialDocData: updatedOfficialDoc } : {})
            });
            globalShowAlert(`تم تدقيق ومصادقة الإجراء وتوقيعه بنجاح وإحالته لمدير القسم (مروراً بالإدارة)!`, 'success');
        } catch (err) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء توقيع المذكرة');
        }
    };

    const handleOpenIssueModal = (target: any) => {
        setIssueMailTarget(target);
        setIssueParty(target.party && target.party !== 'خارج القسم' ? target.party : '');
        setIssueDate(new Date().toISOString().split('T')[0]);
        setIssueNumber(target.number && target.number !== 'قيد التوقيع والإصدار' && target.number !== 'بلا' && target.number !== 'قيد الإصدار' ? target.number : '');
        setIssueDispatchMethod('بريد رسمي');
        setIssueNotes('');
        setShowIssueModal(true);
    };

    const handleIssueOfficialOutgoing = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!issueMailTarget || !issueNumber.trim()) {
            globalShowAlert('يرجى إدخال رقم الصادر الرسمي', 'warning');
            return;
        }

        setIssuing(true);
        try {
            const timestamp = new Date().toISOString();
            const issuerName = profile?.name || user?.email || 'موظف وحدة الصادر';
            const issuerUid = profile?.uid || user?.uid;

            const forwards = safeArray(issueMailTarget.forwardedTo);
            const updatedForwards = forwards.map(f => {
                const fDept = typeof f === 'string' ? f : f.department;
                if (fDept === 'الإدارة والحاسبة') {
                    return {
                        ...(typeof f === 'string' ? { department: f } : f),
                        status: 'منجز',
                        completionNote: `تم منح رقم الصادر (${issueNumber.trim()}) وتصدير الكتاب رسمياً`,
                        completionDate: timestamp
                    };
                }
                return f;
            });

            // خطوة إضافية إلزامية بالأتمتة الحكومية: إرسال نسخة محفوظة لوحدة الأرشفة بعد منح رقم وتاريخ الصادر وتصديره
            updatedForwards.push({
                department: 'الإدارة والحاسبة',
                unit: 'وحدة الأرشفة',
                directive: `نسخة مؤرشفة من الصادر النهائي رقم (${issueNumber.trim()}) بتاريخ (${issueDate || new Date().toISOString().split('T')[0]}) إلى (${issueParty.trim() || issueMailTarget.party}).`,
                status: 'مؤرشف_صادر_نهائي',
                timestamp: timestamp,
                isArchiveCopy: true,
                archiveStage: 'outgoing_issuance',
                archiveNumber: issueNumber.trim(),
                archiveDate: issueDate || new Date().toISOString().split('T')[0],
                archivedBy: issuerName
            });

            const currentArchiveCopies = Array.isArray(issueMailTarget.archivedCopies) ? [...issueMailTarget.archivedCopies] : [];
            currentArchiveCopies.push({
                unit: 'وحدة الأرشفة',
                stage: 'outgoing_issuance',
                type: 'صادر_نهائي',
                timestamp: timestamp,
                outgoingNumber: issueNumber.trim(),
                outgoingDate: issueDate || new Date().toISOString().split('T')[0],
                destination: issueParty.trim() || issueMailTarget.party,
                dispatchMethod: issueDispatchMethod,
                archivedBy: issuerName,
                notes: issueNotes.trim() || null
            });

            const outgoingUpdate: any = {
                number: issueNumber.trim(),
                date: issueDate || new Date().toISOString().split('T')[0],
                party: issueParty.trim() || issueMailTarget.party,
                isIssued: true,
                isDraft: false,
                stage: 'archived_outgoing',
                status: 'صادر رسمياً ومؤرشف',
                dispatchMethod: issueDispatchMethod,
                issuanceNotes: issueNotes.trim() || null,
                issuedAt: timestamp,
                issuedBy: issuerName,
                issuedByUid: issuerUid,
                forwardedTo: updatedForwards,
                archivedCopies: currentArchiveCopies,
                hasOutgoingArchiveCopy: true,
                outgoingUnitStamp: {
                    number: issueNumber.trim(),
                    date: issueDate || new Date().toISOString().split('T')[0],
                    issuedBy: issuerName,
                    timestamp: timestamp
                }
            };

            if (issueMailTarget.officialDocData) {
                outgoingUpdate.officialDocData = {
                    ...issueMailTarget.officialDocData,
                    outgoingNumber: issueNumber.trim(),
                    outgoingDate: issueDate || new Date().toISOString().split('T')[0]
                };
            }

            await updateDoc(doc(db, 'admin_mail', issueMailTarget.id), outgoingUpdate);

            try {
                await logActivity(
                    profile || user,
                    'منح رقم صادر وتصدير رسمي',
                    `تم منح رقم الصادر (${issueNumber.trim()}) وتصدير الكتاب (${issueMailTarget.subject}) إلى (${issueParty.trim() || issueMailTarget.party}) عبر (${issueDispatchMethod})`,
                    { department: 'الإدارة والحاسبة', outgoingNumber: issueNumber.trim(), mailId: issueMailTarget.id }
                );
            } catch {}

            // إذا كان هذا الكتاب رداً على معاملة وارد، نحدث معاملة الوارد الأصلية برقم وتاريخ الصادر ونعتبرها منجزة
            if (issueMailTarget.originMailId) {
                try {
                    await updateDoc(doc(db, 'admin_mail', issueMailTarget.originMailId), {
                        replyOutgoingNumber: issueNumber.trim(),
                        replyOutgoingDate: issueDate || new Date().toISOString().split('T')[0],
                        replyOutgoingMailId: issueMailTarget.id,
                        status: 'منجز بالكامل - صدر كتاب إجابة رسمي',
                        stage: 'completed',
                        completedAt: timestamp
                    });
                } catch (err) {
                    console.warn("Could not update origin incoming mail doc:", err);
                }
            }

            soundEffects.playSuccessChime();
            globalShowAlert(`تم منح رقم الصادر (${issueNumber.trim()}) وتصدير الكتاب رسمياً بنجاح!`, 'success');
            setShowIssueModal(false);
            if (viewMail?.id === issueMailTarget.id) {
                setViewMail({ ...viewMail, ...outgoingUpdate });
            }
            setIssueMailTarget(null);
            setIssueNumber('');
            setIssueNotes('');
        } catch (error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء إصدار وأرشفة الكتاب الصادر', 'error');
        } finally {
            setIssuing(false);
        }
    };

    const handleCreateOutgoing = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newMail.subject || !newMail.to) return;

        const isExternal = newMail.to === 'خارج القسم';
        const isDirectorOffice = newMail.to === 'مكتب مدير القسم';
        const dateStr = new Date().toLocaleDateString('en-CA');
        const isCentralAdmin = departmentName === 'الإدارة والحاسبة';
        const timestamp = new Date().toISOString();
        
        // Define routing
        const forwards: any[] = [];
        let stageVal = 'registered';
        let statusVal = 'صادر جديد';
        let branchHeadSig: any = null;
        let isBranchSignedVal = false;
        
        if (isExternal) {
            // صادر خارج القسم: يرفع لمكتب مدير القسم للتوقيع والمصادقة ثم يحال لوحدة الصادر بالإدارة
            forwards.push({
                department: 'مكتب مدير القسم',
                directive: `مرفوع من شعبة (${departmentName}) لغرض التوقيع والمصادقة وإحالته لوحدة الصادر بشعبة الإدارة.`,
                status: 'بانتظار توقيع مدير القسم',
                timestamp: timestamp
            });
            stageVal = 'awaiting_manager_signature';
            statusVal = 'بانتظار توقيع ومصادقة مدير القسم';
        } else if (isDirectorOffice) {
            // مطالعة أو مذكرة لمدير القسم: بتوقيع مسؤول الشعبة وتتحول لمكتب مدير القسم
            const signerName = profile?.name || user?.displayName || 'مسؤول الشعبة';
            branchHeadSig = {
                name: signerName,
                role: profile?.position || `مسؤول ${departmentName}`,
                department: departmentName,
                timestamp: timestamp,
                signatureType: 'branch_head',
                ...(signatureUrl ? { signatureImage: signatureUrl } : {})
            };
            isBranchSignedVal = true;
            forwards.push({
                department: 'مكتب مدير القسم',
                directive: `مطالعة رسمية مرفوعة من مسؤول شعبة (${departmentName}) للتفضل بالاطلاع وبيان الرأي / التوجيه`,
                status: 'بانتظار توجيه وهامش مدير القسم',
                timestamp: timestamp,
                signature: branchHeadSig
            });
            stageVal = 'awaiting_manager_signature';
            statusVal = `مطالعة مرفوعة لمدير القسم (بتوقيع مسؤول الشعبة)`;
        } else {
            // مذكرة داخلية بين الشعب: صادر من الشعبة المعنية بصادر الشعبة المعنية وتتحول للشعبة المستلمة بعد توقيع مسؤول الشعبة
            const signerName = profile?.name || user?.displayName || 'مسؤول الشعبة';
            branchHeadSig = {
                name: signerName,
                role: profile?.position || `مسؤول ${departmentName}`,
                department: departmentName,
                timestamp: timestamp,
                signatureType: 'branch_head',
                ...(signatureUrl ? { signatureImage: signatureUrl } : {})
            };
            isBranchSignedVal = true;
            forwards.push({
                department: newMail.to,
                directive: `مذكرة داخلية صادرة وموقعة رسمياً من مسؤول شعبة (${departmentName}) للتفضل بالاطلاع واتخاذ اللازم أصولياً`,
                status: 'وارد جديد',
                timestamp: timestamp,
                signature: branchHeadSig
            });
            stageVal = 'branch_memo_issued';
            statusVal = `مذكرة داخلية صادرة من مسؤول شعبة (${departmentName}) ومحالة إلى (${newMail.to})`;
        }

        try {
            const storedAttachment = await uploadMailAttachmentToServer(attachment, 'outgoing');
            await addDoc(collection(db, 'admin_mail'), {
                number: isCentralAdmin ? (newMail.number || 'قيد الإصدار') : (newMail.number || (isExternal ? 'قيد التوقيع والإصدار' : `صادر ${departmentName}/${Date.now().toString().slice(-4)}`)),
                date: dateStr,
                party: newMail.to,
                subject: newMail.subject,
                ...(isLogisticsDept && newMail.committeeChair?.trim() ? { committeeChair: newMail.committeeChair.trim() } : {}),
                type: 'صادر',
                attachment: storedAttachment,
                timestamp: serverTimestamp(),
                forwardedTo: forwards,
                sourceDepartment: departmentName,
                preparedBy: profile?.name || user?.email || 'موظف',
                preparedByUid: profile?.uid || user?.uid,
                ...(attachSigOutgoing && signatureUrl ? {
                    preparedBySignature: {
                        name: profile?.name || user?.displayName || user?.email || 'موظف',
                        title: profile?.position || departmentName,
                        timestamp: timestamp,
                        signatureImage: signatureUrl
                    }
                } : {}),
                isExternal: isExternal,
                requiresManagerSignature: isExternal,
                branchHeadSignature: branchHeadSig,
                isBranchSigned: isBranchSignedVal,
                stage: stageVal,
                status: statusVal,
                isDraft: isExternal && !isCentralAdmin,
                isIssued: !isExternal
            });

            try {
                await logActivity(
                    profile || user,
                    isExternal ? 'رفع مسودة كتاب صادر' : 'إصدار مذكرة داخلية بين الشعب',
                    `تم إنشاء صادر بموضوع: (${newMail.subject}) موجه إلى: (${newMail.to})`,
                    { department: departmentName }
                );
            } catch {}

            setShowCreateForm(false);
            setNewMail({ subject: '', number: '', to: '', committeeChair: '' });
            setAttachment(null);
            if (isExternal) {
                globalShowAlert('تم رفع مسودة الكتاب الصادر بنجاح وإحالتها لمكتب مدير القسم للتوقيع والمصادقة، وستتحول بعدها لوحدة الصادر بشعبة الإدارة لمنح الرقم والتاريخ الرسمي.', 'success');
            } else if (isDirectorOffice) {
                globalShowAlert('تم رفع المطالعة بتوقيع مسؤول الشعبة وإحالتها لمكتب مدير القسم بنجاح!', 'success');
            } else {
                globalShowAlert(`تم إصدار المذكرة الداخلية بصادر شعبة (${departmentName}) وتحويلها فوراً لوارد (${newMail.to}) بنجاح!`, 'success');
            }
        } catch (err) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء إنشاء الكتاب');
        }
    };

    // حفظ وتوجيه الوثيقة الرسمية من نافذة محرر Word (الأتمتة الحكومية الإلكترونية)
    const handleSaveOfficialDoc = async (docData: OfficialDocumentData) => {
        const isCentralAdmin = departmentName === 'الإدارة والحاسبة';
        const isDirectorOffice = departmentName === 'مكتب مدير القسم';
        const timestamp = new Date().toISOString();
        const dateStr = docData.outgoingDate || new Date().toISOString().split('T')[0];
        const outNumber = docData.outgoingNumber || (
            docData.docType === 'div_memo' ? `صادر ${departmentName}/${Date.now().toString().slice(-4)}` :
            docData.docType === 'div_study' ? `مطالعة ${departmentName}/${Date.now().toString().slice(-4)}` :
            isCentralAdmin ? `ص/${Date.now().toString().slice(-4)}` : 'قيد التوقيع والإصدار'
        );

        let stageVal = 'registered';
        let statusVal = 'صادر جديد';
        let forwards: any[] = [];
        let branchHeadSignatureObj: any = null;
        let managerSignatureObj: any = null;
        let isBranchSignedVal = false;
        let isManagerApprovedVal = false;

        if (docData.docType === 'div_memo') {
            // مذكرة داخلية بين الشعب: صادر من الشعبة المعنية بصادر الشعبة وتتحول للشعبة المستلمة بعد توقيع مسؤول الشعبة
            const cleanTargetDept = docData.targetParty.replace(/^الى\s*\/\s*/, '').trim();
            branchHeadSignatureObj = {
                name: docData.signerName,
                role: docData.signerTitle,
                department: departmentName,
                timestamp: timestamp,
                signatureType: 'branch_head'
            };
            isBranchSignedVal = true;
            stageVal = 'branch_memo_issued';
            statusVal = `مذكرة داخلية صادرة من مسؤول شعبة (${departmentName}) ومحالة إلى (${cleanTargetDept})`;
            
            forwards.push({
                department: cleanTargetDept,
                directive: `مذكرة داخلية صادرة وموقعة رسمياً من مسؤول شعبة (${departmentName}) للتفضل بالاطلاع واتخاذ ما يلزم أصولياً`,
                status: 'وارد جديد',
                timestamp: timestamp,
                signature: branchHeadSignatureObj
            });
        } else if (docData.docType === 'div_study') {
            // مطالعة صادرة من الشعبة لمدير القسم: بتوقيع مسؤول الشعبة وتتحول لمكتب مدير القسم
            branchHeadSignatureObj = {
                name: docData.signerName,
                role: docData.signerTitle,
                department: departmentName,
                timestamp: timestamp,
                signatureType: 'branch_head'
            };
            isBranchSignedVal = true;
            stageVal = 'awaiting_manager_signature';
            statusVal = `مطالعة شعبة مرفوعة لمدير القسم (بتوقيع مسؤول شعبة ${departmentName})`;

            forwards.push({
                department: 'مكتب مدير القسم',
                directive: `مطالعة رسمية مرفوعة من مسؤول شعبة (${departmentName}) للتفضل بالاطلاع وبيان الرأي / التوجيه`,
                status: 'بانتظار توجيه وهامش مدير القسم',
                timestamp: timestamp,
                signature: branchHeadSignatureObj
            });
        } else if (['dept_memo', 'dept_study', 'dept_cable'].includes(docData.docType)) {
            // الصادرات من القسم (مذكرة للهيئات، مطالعة للمدير العام، برقية):
            const currentRole = profile?.role || user?.role || '';
            const isDirector = isDirectorOffice || ['department_manager', 'director', 'deputy_manager_1', 'deputy_manager_2'].includes(currentRole);

            if (isDirector) {
                // المدير أنشأها ووقعها -> تحال لوحدة الصادر في الإدارة لمنح رقم وتاريخ الصادر وتصديره
                managerSignatureObj = {
                    name: docData.signerName,
                    title: docData.signerTitle,
                    timestamp: timestamp,
                    notes: 'تمت المصادقة والتوقيع للتصدير حسب الأصول والضوابط'
                };
                isManagerApprovedVal = true;
                stageVal = 'ready_for_outgoing_issuance';
                statusVal = 'موقع من مدير القسم - محال لوحدة الصادر';

                forwards.push({
                    department: 'الإدارة والحاسبة',
                    unit: 'وحدة الصادر',
                    directive: `موقع ومصادق رسمياً من مدير القسم — يرجى منح رقم وتاريخ الصادر وتصديره رسمياً خارج القسم`,
                    status: 'بانتظار رقم الصادر والتصدير',
                    timestamp: timestamp,
                    signature: managerSignatureObj
                });
            } else {
                // شعبة أنشأت مسودة كتاب صادر خارج القسم -> ترفع لمدير القسم للتوقيع
                stageVal = 'awaiting_manager_signature';
                statusVal = 'مسودة كتاب صادر - بانتظار توقيع ومصادقة مدير القسم';

                forwards.push({
                    department: 'مكتب مدير القسم',
                    directive: `مرفوع من شعبة (${departmentName}) لغرض التوقيع والمصادقة وإحالته لوحدة الصادر بشعبة الإدارة`,
                    status: 'بانتظار توقيع مدير القسم',
                    timestamp: timestamp
                });
            }
        } else if (docData.docType === 'company_letter') {
            stageVal = 'company_letter_issued';
            statusVal = 'صادر رسمياً بتوقيع السيد المدير العام';
        }

        const docPayload: any = {
            type: 'صادر',
            docType: docData.docType,
            number: outNumber,
            date: dateStr,
            party: docData.targetParty,
            subject: docData.subject,
            sourceDepartment: departmentName,
            createdByEmployeeName: profile?.name || user?.displayName || docData.preparedBy,
            createdByEmployeeDept: departmentName,
            officialDocData: docData,
            stage: stageVal,
            status: statusVal,
            isBranchSigned: isBranchSignedVal,
            branchHeadSignature: branchHeadSignatureObj,
            isApprovedByManager: isManagerApprovedVal,
            managerSignature: managerSignatureObj,
            isDraft: !isCentralAdmin && docData.docType !== 'div_memo',
            forwardedTo: forwards,
            timestamp: serverTimestamp()
        };

        await addDoc(collection(db, 'admin_mail'), docPayload);

        try {
            await logActivity(
                profile || user,
                `إنشاء ${docData.titleBadge} رسمية`,
                `تم إنشاء ${docData.titleBadge} بعنوان: "${docData.subject}" موجهة إلى: "${docData.targetParty}"`,
                { department: departmentName, docType: docData.docType }
            );
        } catch {}

        soundEffects.playSuccessChime();
        setShowOfficialDocModal(false);
        setEditingOfficialDoc(null);
        globalShowAlert(`تم اعتماد وحفظ ${docData.titleBadge} وتوجيهها إلكترونياً بنجاح!`, 'success');
    };

    const applyExtractedLetterFields = (fields: { number?: string; date?: string; party?: string; subject?: string }) => {
        const sanitize = (val: any, maxLen = 200) =>
            typeof val === 'string'
                ? val.replace(/<[^>]*>/g, '').replace(/[<>"']/g, '').trim().slice(0, maxLen)
                : '';
        const safeNumber  = sanitize(fields.number,  60);
        const safeDate    = sanitize(fields.date,    20);
        const safeParty   = sanitize(fields.party,   160);
        const safeSubject = sanitize(fields.subject, 300);
        const safeChair   = sanitize((fields as any).committeeChair, 140);
        if (!safeNumber && !safeDate && !safeParty && !safeSubject && !safeChair) return false;

        setIncomingMailData(prev => ({
            ...prev,
            number:  safeNumber  || prev.number,
            date:    safeDate    || prev.date,
            party:   safeParty   || prev.party,
            subject: safeSubject || prev.subject,
            ...(isLogisticsDept && safeChair ? { committeeChair: safeChair } : {}),
        }));
        setNewMail(prev => ({
            ...prev,
            number:  safeNumber  || prev.number,
            subject: safeSubject || prev.subject,
            to:      safeParty   || prev.to,
            ...(isLogisticsDept && safeChair ? { committeeChair: safeChair } : {}),
        }));
        return true;
    };

    const runAutoReadLetter = async (compressedImage: string) => {
        setOcrBusy(true);
        setOcrStatus('جاري قراءة الكتاب وتعبئة الحقول تلقائياً...');
        let filledByQr = false;

        // 1) فحص QR السريع محلياً (إن وُجد على الكتاب)
        try {
            if (!compressedImage.startsWith('data:application/pdf')) {
                await new Promise<void>((resolve) => {
                    const img = new Image();
                    img.onload = () => {
                        try {
                            const canvas = document.createElement('canvas');
                            canvas.width = img.width;
                            canvas.height = img.height;
                            const ctx = canvas.getContext('2d');
                            if (ctx) {
                                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                                const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                                const code = jsQR(imageData.data, imageData.width, imageData.height);
                                if (code?.data) {
                                    const parsedData = JSON.parse(code.data);
                                    if (applyExtractedLetterFields(parsedData)) {
                                        filledByQr = true;
                                    }
                                }
                            }
                        } catch { /* ignore */ }
                        resolve();
                    };
                    img.onerror = () => resolve();
                    img.src = compressedImage;
                });
            }
        } catch { /* ignore */ }

        if (filledByQr) {
            setOcrStatus('تمت قراءة بيانات الكتاب (QR) وتعبئة الحقول تلقائياً ✓');
            globalShowAlert('تم ضغط الكتاب وقراءة بياناته وتعبئة الحقول تلقائياً ✓', 'success');
            setOcrBusy(false);
            return;
        }

        // 2) قراءة نص الكتاب العربي تلقائياً عبر الذكاء الاصطناعي السريع (Gemini 2.5 Flash / Claude — ثانية واحدة بدقة 99%)
        try {
            const token = await auth.currentUser?.getIdToken().catch(() => '');
            if (token) {
                const res = await fetch('/api/mail/ocr-extract', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                    body: JSON.stringify({
                        image: compressedImage,
                        direction: showCreateForm ? 'outgoing' : 'incoming',
                        departmentName,
                        isLogistics: isLogisticsDept,
                    }),
                });
                const j = await res.json().catch(() => null);
                if (res.ok && j?.ok && j?.fields && applyExtractedLetterFields(j.fields)) {
                    setOcrStatus('تمت قراءة الكتاب وتعبئة الحقول تلقائياً ✓');
                    globalShowAlert('تم ضغط الكتاب وقراءته وتعبئة الحقول تلقائياً ✓', 'success');
                    setOcrBusy(false);
                    return;
                }
                if (j?.code === 'NO_AI_KEY') {
                    setOcrStatus('تم ضغط وإرفاق الكتاب بنجاح (لتفعيل القراءة التلقائية السريعة أضف GEMINI_API_KEY المجاني في Vercel)');
                    setOcrBusy(false);
                    return;
                }
            }
        } catch { /* ignore */ }

        setOcrStatus('تم ضغط وإرفاق الكتاب بنجاح — يمكنك معاينته أو إكمال الحقول');
        setOcrBusy(false);
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try {
            const compressed = await compressDocumentScan(file);
            setAttachment(compressed);
            void runAutoReadLetter(compressed);
        } catch (err) {
            console.error('Compression error:', err);
            const reader = new FileReader();
            reader.onloadend = () => {
                const res = reader.result as string;
                setAttachment(res);
                void runAutoReadLetter(res);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleScanner = async () => {
        globalShowAlert('جاري فحص اتصال السكنر...', 'info');
        try {
            const pingCheck = await scannerPing();
            if (!pingCheck.ok) throw new Error('Bridge offline');
        } catch {
            openScannerSetup();
            return;
        }

        try {
            const response = await scannerFetchScan();
            if (!response.ok) {
                const errJson = await response.json().catch(() => null);
                if (errJson?.code === 'CANCELLED') return;
                throw new Error(errJson?.error || 'فشل سحب المستند من الماسح الضوئي');
            }
            const data = await response.json();
            if (data && data.image) {
                const compressedImage = await compressDocumentScan(data.image);
                setAttachment(compressedImage);
                void runAutoReadLetter(compressedImage);
            } else {
                throw new Error('لم يتم استلام أي صورة من الماسح الضوئي');
            }
        } catch (error: any) {
            console.error(error);
            if (error?.name === 'AbortError') {
                globalShowAlert('انتهت مهلة الانتظار أثناء عملية السحب (تأكد من توصيل السكنر وتشغيله)', 'error');
            } else {
                globalShowAlert(error?.message || 'حدث خطأ أثناء سحب المستند من السكنر', 'error');
            }
        }
    };

    const handleAddIncomingMail = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!incomingMailData.subject || !incomingMailData.party) return;
        
        const now = new Date();
        const origDate = incomingMailData.date || now.toISOString().split('T')[0];
        const origNumber = incomingMailData.number?.trim() || 'بلا';
        const incDate = incomingMailData.incomingDate || now.toISOString().split('T')[0];
        const incTime = incomingMailData.incomingTime || now.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' });
        const incNumber = incomingMailData.incomingNumber?.trim() || getNextIncomingNumber();

        try {
            if (incomingMailData.party) {
                registerKnownParty(incomingMailData.party);
            }
            const storedIncomingAttachment = await uploadMailAttachmentToServer(attachment, 'incoming');
            await addDoc(collection(db, 'admin_mail'), {
                // ── بيانات تسجيل الوارد لقسم التنسيق والمتابعة المركزي ──
                incomingNumber: incNumber,
                incomingDate: incDate,
                incomingTime: incTime,

                // ── بيانات الكتاب الوارد الأصلي القادم ──
                number: origNumber,
                date: origDate,
                party: incomingMailData.party,
                subject: incomingMailData.subject,
                ...(isLogisticsDept && incomingMailData.committeeChair?.trim() ? { committeeChair: incomingMailData.committeeChair.trim() } : {}),

                type: 'وارد',
                stage: 'awaiting_director_margin',
                status: 'بانتظار تهميش الإدارة العليا',
                attachment: storedIncomingAttachment,
                timestamp: serverTimestamp(),
                forwardedTo: [
                    {
                        department: 'مكتب مدير القسم',
                        directive: 'يرجى الاطلاع والتهميش',
                        status: 'قيد الإنجاز',
                        timestamp: new Date().toISOString()
                    },
                    ...(departmentName !== 'الإدارة والحاسبة' && departmentName !== 'مكتب مدير القسم' ? [{
                        department: departmentName,
                        directive: 'وارد الشعبة المباشر',
                        status: 'قيد الإنجاز',
                        timestamp: new Date().toISOString()
                    }] : [])
                ],
                sourceDepartment: departmentName,
                isExternal: true,
                requiresManagerSignature: true,
                incomingStamp: {
                    incomingNumber: incNumber,
                    incomingDate: incDate,
                    incomingTime: incTime,
                    registeredBy: profile?.name || user?.email || `موظف وارد (${departmentName})`,
                    department: 'قسم التنسيق والمتابعة المركزي',
                    unit: departmentName === 'الإدارة والحاسبة' ? 'شعبة الإدارة والحاسبة / وحدة الوارد' : departmentName
                }
            });
            setShowIncomingMailForm(false);
            setIncomingMailData({ incomingNumber: '', incomingDate: '', incomingTime: '', subject: '', number: '', date: '', party: '', committeeChair: '' });
            setAttachment(null);
            globalShowAlert(`تم تسجيل البريد الوارد بنجاح ومنحه رقم الوارد (${incNumber})!`, 'success');
        } catch (err) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء إضافة البريد الوارد', 'error');
        }
    };

    const isCentralOutgoingUnit = mode === 'outgoing' && departmentName === 'الإدارة والحاسبة';
    const isLogisticsDept = isSameDepartment(departmentName, 'شعبة المتابعة اللوجستية');
    const [logisticsArchiveCount, setLogisticsArchiveCount] = useState(0);
    useEffect(() => {
        if (!isLogisticsDept) return;
        let active = true;
        fetch('/api/archives/logistics/search?limit=1')
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
                if (!active || !d?.ok || !d?.ready) return;
                setLogisticsArchiveCount(Number(mode === 'incoming' ? (d.stats?.incoming_rows || 0) : (d.stats?.outgoing_rows || 0)));
            })
            .catch(() => {});
        return () => { active = false; };
    }, [isLogisticsDept, mode]);

    const outgoingCounts = useMemo(() => {
        if (!isCentralOutgoingUnit) {
            return { all: mail.length, ready: 0, issued: 0, drafts: 0 };
        }
        let ready = 0;
        let issued = 0;
        let drafts = 0;
        mail.forEach(m => {
            if (m.isIssued || m.stage === 'archived_outgoing') {
                issued++;
            } else if (m.stage === 'ready_for_outgoing_issuance' || m.status?.includes('محال لوحدة الصادر') || (m.managerSignature && !m.isIssued)) {
                ready++;
            } else if (m.stage === 'awaiting_manager_signature' || m.isDraft) {
                drafts++;
            }
        });
        return {
            all: mail.length,
            ready,
            issued,
            drafts
        };
    }, [mail, isCentralOutgoingUnit]);

    const displayedList = useMemo(() => {
        if (!isCentralOutgoingUnit) {
            return mail;
        }
        let filtered = [...mail];

        if (outgoingStatusFilter === 'ready_for_issuance') {
            filtered = filtered.filter(m => (m.stage === 'ready_for_outgoing_issuance' || m.status?.includes('محال لوحدة الصادر') || (m.managerSignature && !m.isIssued)) && !m.isIssued);
        } else if (outgoingStatusFilter === 'issued') {
            filtered = filtered.filter(m => m.isIssued || m.stage === 'archived_outgoing');
        } else if (outgoingStatusFilter === 'draft_awaiting_signature') {
            filtered = filtered.filter(m => (m.stage === 'awaiting_manager_signature' || m.isDraft) && !m.managerSignature);
        }

        const normSearch = (v: any) =>
            String(v || '')
                .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
                .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
                .replace(/[أإآٱ]/g, 'ا')
                .replace(/ة/g, 'ه')
                .replace(/[ىي]/g, 'ي')
                .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
                .replace(/\s+/g, ' ')
                .trim()
                .toLowerCase();

        const combinedSearch = normSearch(outgoingSearchQuery || mailSearch);
        if (combinedSearch) {
            const tokens = combinedSearch.split(' ').filter(Boolean);
            filtered = filtered.filter((m) => {
                const hay = normSearch([
                    m.subject,
                    m.number,
                    m.incomingNumber,
                    m.incomingStamp?.incomingNumber,
                    m.party,
                    m.sourceDepartment,
                    m.committeeChair,
                    m.preparedBy,
                    m.author,
                    m.targetEmployeeName,
                    m.notes,
                    m.originMailNumber,
                    m.date,
                    m.incomingDate,
                    m.incomingStamp?.registeredBy,
                    m.createdByEmployeeName,
                ].filter(Boolean).join(' '));
                return tokens.every((t) => hay.includes(t) || (t.startsWith('ال') && t.length >= 4 && hay.includes(t.slice(2))));
            });
        }

        if (mailPartyFilter) {
            filtered = filtered.filter(m => String(m.party || '').trim() === mailPartyFilter);
        }

        if (mailDateFrom || mailDateTo) {
            filtered = filtered.filter(m => {
                const rawDate = String(m.incomingDate || m.date || (m.timestamp?.seconds ? new Date(m.timestamp.seconds * 1000).toISOString().slice(0, 10) : '')).slice(0, 10);
                if (!rawDate) return false;
                if (mailDateFrom && rawDate < mailDateFrom) return false;
                if (mailDateTo && rawDate > mailDateTo) return false;
                return true;
            });
        }

        if (mailStatusFilter !== 'all') {
            filtered = filtered.filter(m => {
                const myForward = safeArray(m.forwardedTo).find((f: any) => isSameDepartment(typeof f === 'string' ? f : f.department, departmentName));
                const done = myForward?.status === 'منجز' || m.status === 'منجز' || m.isIssued;
                const read = Boolean(myForward && typeof myForward === 'object' && myForward.readByDivisionAt);
                if (mailStatusFilter === 'completed') return done;
                if (mailStatusFilter === 'read') return read && !done;
                if (mailStatusFilter === 'pending') return !done;
                return true;
            });
        }

        return filtered;
    }, [mail, isCentralOutgoingUnit, outgoingStatusFilter, outgoingSearchQuery, mailSearch, mailPartyFilter, mailDateFrom, mailDateTo, mailStatusFilter, departmentName]);

    const availableParties = useMemo(() => {
        const set = new Set<string>();
        mail.forEach((m) => {
            const p = String(m.party || '').trim();
            if (p) set.add(p);
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar'));
    }, [mail]);

    const isProgrammer = useMemo(() => isProgrammerRole(profile || user), [profile, user]);

    const handleDeleteMail = async (mailId: string, mailNumber?: string) => {
        if (!isProgrammer) {
            globalShowAlert('عذراً، حذف البريد محصور بالمبرمج فقط لإجراء التجارب والاختبارات', 'warning');
            return;
        }
        const label = mailNumber ? `الكتاب ذي الرقم (${mailNumber})` : 'هذا البريد';
        globalShowConfirm(`هل أنت متأكد من حذف ${label} نهائياً؟\n(هذه الصلاحية مفعلة حصراً للمبرمج لأغراض التجارب والاختبارات)`, async () => {
            try {
                await deleteDoc(doc(db, 'admin_mail', mailId));
                if (viewMail?.id === mailId) {
                    setViewMail(null);
                    setShowCompleteForm(false);
                    setShowRerouteForm(false);
                    setShowAssignForm(false);
                }
                soundEffects.playSuccessChime();
                globalShowAlert('تم حذف البريد بنجاح (صلاحية المبرمج)', 'success');
                await logActivity(profile || user, 'حذف بريد', `قام المبرمج بحذف البريد ${label} [معرف: ${mailId}]`, { mailId, mailNumber });
            } catch (error: any) {
                console.error('Error deleting mail:', error);
                globalShowAlert('تعذر حذف البريد: ' + (error?.message || 'خطأ في الصلاحيات'), 'error');
            }
        });
    };

    if (loading) {
        return <div className="p-10 flex justify-center"><div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div></div>;
    }

    const uncompletedCount = mode === 'incoming' ? mail.filter(m => {
        const myForward = safeArray(m.forwardedTo).find(f => (typeof f === 'string' ? f : f.department) === departmentName);
        return myForward && myForward.status !== 'منجز';
    }).length : 0;

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-6 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                <h3 className={`text-xl font-black text-slate-800 dark:text-white flex items-center gap-3`}>
                    {mode === 'incoming' ? <Mail className="w-6 h-6 text-indigo-400"/> : <Send className="w-6 h-6 text-sky-400"/>} 
                    {mode === 'incoming' ? `البريد الوارد (${departmentName})` : (isCentralOutgoingUnit ? 'وحدة الصادر (شعبة الإدارة والحاسبة)' : `البريد الصادر (${departmentName})`)}
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                        {(displayedList.length + (isLogisticsDept ? logisticsArchiveCount : 0)).toLocaleString('en-US')}
                    </span>
                </h3>
                <div className="flex items-center gap-3">
                    {mode === 'incoming' && uncompletedCount > 0 && (
                        <span className="px-4 py-2 bg-rose-500/10 border border-rose-500/20 text-rose-500 rounded-xl text-sm font-black animate-pulse">
                            يوجد {uncompletedCount} بريد قيد الإنجاز
                        </span>
                    )}
                    {isCentralOutgoingUnit && outgoingCounts.ready > 0 && (
                        <span className="px-4 py-2 bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 rounded-xl text-xs font-black animate-pulse flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                            {outgoingCounts.ready} كتاب بانتظار منح رقم الصادر
                        </span>
                    )}
                    {allowAddIncoming && mode === 'incoming' && (
                        ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director', 'branch_manager', 'deputy_branch_manager', 'unit_manager'].includes(profile?.role || user?.role) ||
                        hasPerm(profile?.permissions, DEPT_INCOMING_PERMISSION_MAP[departmentName]) ||
                        isProgrammerRole(profile?.role || user?.role) ||
                        (profile?.department && isSameDepartment(profile.department, departmentName))
                    ) && (
                        <button onClick={handleOpenIncomingForm} className="px-5 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-indigo-500/30">
                            <Plus className="w-4 h-4"/> تسجيل بريد وارد بالسكنر
                        </button>
                    )}
                    {mode === 'outgoing' && (
                        <div className="flex flex-wrap items-center gap-2">
                            <button onClick={() => setShowCreateForm(true)} className="px-4 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-black text-xs sm:text-sm rounded-xl shadow-lg shadow-sky-500/30 transition-all flex items-center gap-2 cursor-pointer">
                                <Plus className="w-4 h-4"/> {isCentralOutgoingUnit ? 'إرفاق / إنشاء صادر رسمي' : 'إرفاق مسودة صادر للتوقيع'}
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Central Outgoing Unit Sub-filter and Search Toolbar */}
            {isCentralOutgoingUnit && (
                <div className="bg-slate-100/70 dark:bg-slate-800/40 p-3 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shadow-sm">
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setOutgoingStatusFilter('all')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                                outgoingStatusFilter === 'all'
                                    ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30'
                                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                            }`}
                        >
                            <span>📋 كافة الكتب</span>
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-black/20 text-white font-mono">{outgoingCounts.all}</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setOutgoingStatusFilter('ready_for_issuance')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                                outgoingStatusFilter === 'ready_for_issuance'
                                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30 ring-2 ring-emerald-400'
                                    : 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50'
                            }`}
                        >
                            <span className="relative flex h-2 w-2">
                                {outgoingCounts.ready > 0 && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>}
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                            </span>
                            <span>⚡ بانتظار منح رقم الصادر</span>
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-mono">{outgoingCounts.ready}</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setOutgoingStatusFilter('issued')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                                outgoingStatusFilter === 'issued'
                                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                                    : 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/50'
                            }`}
                        >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>الكتب الصادرة المنجزة</span>
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-mono">{outgoingCounts.issued}</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setOutgoingStatusFilter('draft_awaiting_signature')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                                outgoingStatusFilter === 'draft_awaiting_signature'
                                    ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30'
                                    : 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50'
                            }`}
                        >
                            <Clock className="w-3.5 h-3.5" />
                            <span>مسودات قيد توقيع المدير</span>
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500/20 text-amber-700 dark:text-amber-300 font-mono">{outgoingCounts.drafts}</span>
                        </button>
                    </div>

                    <div className="relative min-w-[220px]">
                        <input
                            type="text"
                            value={outgoingSearchQuery}
                            onChange={e => setOutgoingSearchQuery(e.target.value)}
                            placeholder="بحث برقم الصادر، الموضوع، الجهة..."
                            className="w-full h-9 pr-9 pl-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:border-sky-500"
                        />
                        <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
                    </div>
                </div>
            )}

            {/* شريط البحث والفلترة الشامل (الرقم / الموضوع / الجهة / التاريخ / الحالة) */}
            <div className="bg-slate-100/70 dark:bg-slate-800/40 p-3 rounded-2xl border border-slate-200 dark:border-slate-700/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-center shadow-sm">
                <div className="relative lg:col-span-2">
                    <input
                        type="text"
                        value={mailSearch}
                        onChange={e => setMailSearch(e.target.value)}
                        placeholder="بحث برقم الكتاب، الموضوع، الجهة، المحرر، المرسل، رئيس اللجنة..."
                        className="w-full h-9 pr-9 pl-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                    />
                    <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
                </div>

                <select
                    value={mailPartyFilter}
                    onChange={e => setMailPartyFilter(e.target.value)}
                    className="h-9 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                >
                    <option value="">كل الجهات ({availableParties.length})</option>
                    {availableParties.map((p) => (
                        <option key={p} value={p}>{p}</option>
                    ))}
                </select>

                <input
                    type="date"
                    value={mailDateFrom}
                    onChange={e => setMailDateFrom(e.target.value)}
                    title="من تاريخ"
                    className="h-9 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                />

                <input
                    type="date"
                    value={mailDateTo}
                    onChange={e => setMailDateTo(e.target.value)}
                    title="إلى تاريخ"
                    className="h-9 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                />

                <div className="flex items-center gap-1.5">
                    <select
                        value={mailStatusFilter}
                        onChange={e => setMailStatusFilter(e.target.value as any)}
                        className="flex-1 h-9 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                    >
                        <option value="all">كل الحالات</option>
                        <option value="pending">قيد الإنجاز</option>
                        <option value="read">مقروء من الشعبة</option>
                        <option value="completed">منجز</option>
                    </select>
                    {(mailSearch || mailPartyFilter || mailDateFrom || mailDateTo || mailStatusFilter !== 'all') && (
                        <button
                            type="button"
                            onClick={() => {
                                setMailSearch('');
                                setMailPartyFilter('');
                                setMailDateFrom('');
                                setMailDateTo('');
                                setMailStatusFilter('all');
                            }}
                            title="مسح الفلاتر"
                            className="h-9 px-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-black shrink-0"
                        >
                            مسح
                        </button>
                    )}
                </div>
            </div>

            <div className="overflow-x-auto custom-scrollbar bg-white/60 dark:bg-[#0a1c13]/60 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 shadow-xl">
                <table className="w-full text-right text-sm">
                    <thead className="bg-slate-50/80 dark:bg-slate-800/80 text-indigo-700 dark:text-indigo-400">
                        <tr>
                            <th className="p-4 font-black">{mode === 'incoming' ? 'رقم وتاريخ الوارد' : 'رقم وتاريخ الصادر'}</th>
                            {mode === 'incoming' && <th className="p-4 font-black">الكتاب الأصلي</th>}
                            {isCentralOutgoingUnit && <th className="p-4 font-black">الشعبة المصدر</th>}
                            <th className="p-4 font-black">{mode === 'incoming' ? 'الجهة الوارد منها' : 'الجهة المرسل إليها'}</th>
                            {isLogisticsDept && <th className="p-4 font-black text-amber-600 dark:text-amber-400">رئيس اللجنة</th>}
                            <th className="p-4 font-black">الموضوع</th>
                            <th className="p-4 font-black">الحالة</th>
                            <th className="p-4 font-black text-center">إدارة / الإجراء</th>
                        </tr>
                    </thead>
                    <tbody className="text-slate-600 dark:text-slate-200 font-bold divide-y divide-slate-200 dark:divide-slate-700/50">
                        {displayedList.length === 0 ? (
                            <tr><td colSpan={(mode === 'incoming' ? 6 : (isCentralOutgoingUnit ? 6 : 5)) + (isLogisticsDept ? 1 : 0)} className="p-8 text-center text-slate-500 dark:text-slate-400 font-bold">لا يوجد بريد {mode === 'incoming' ? 'وارد' : 'صادر'} مطابق.</td></tr>
                        ) : displayedList.map(m => {
                            let statusText = 'قيد الإنجاز';
                            let isCompleted = false;
                            const isReadyToIssue = (m.stage === 'ready_for_outgoing_issuance' || m.status?.includes('محال لوحدة الصادر') || (m.managerSignature && !m.isIssued)) && !m.isIssued;

                            if (mode === 'incoming') {
                                const myForward = safeArray(m.forwardedTo).find(f => isSameDepartment(typeof f === 'string' ? f : f.department, departmentName));
                                const anyDivRead = safeArray(m.forwardedTo).some((f: any) => typeof f === 'object' && (f.readByDivisionAt || f.readAt));
                                const anyDivDone = safeArray(m.forwardedTo).some((f: any) => typeof f === 'object' && f.status === 'منجز');
                                const currentRole = profile?.role || user?.role;
                                const hasIncomingPermission = hasPerm(profile?.permissions, DEPT_INCOMING_PERMISSION_MAP[departmentName]);
                                const canManageBranchMail = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'branch_manager', 'deputy_branch_manager'].includes(currentRole) || hasIncomingPermission;
                                
                                if (canManageBranchMail) {
                                    isCompleted = myForward?.status === 'منجز' || (Boolean(m.directorMargin) && isSameDepartment(departmentName, 'الإدارة والحاسبة') && !myForward);
                                    if (isCompleted) {
                                        statusText = anyDivDone ? 'منجز ✓' : (m.directorMargin && !myForward ? 'مؤرشف بعد هامش المدير ✓' : 'منجز ✓');
                                    } else if (myForward?.readByDivisionAt || anyDivRead) {
                                        statusText = 'مقروء من قبل الشعبة ✓';
                                    } else {
                                        statusText = 'قيد الإنجاز';
                                    }
                                } else {
                                    const uid = profile?.uid || user?.uid;
                                    const assignments = safeArray(myForward?.assignments);
                                    const myAssignments = assignments.filter((a: any) => a.assignedToUid === uid);
                                    if (myAssignments.length > 0) {
                                        isCompleted = myAssignments.every((a: any) => a.status === 'منجز');
                                        statusText = isCompleted ? 'منجز (تم التنفيذ)' : 'مطلوب إنجازه';
                                    } else {
                                        isCompleted = myForward?.status === 'منجز';
                                        statusText = isCompleted ? 'منجز ✓' : (myForward?.readByDivisionAt ? 'مقروء من قبل الشعبة ✓' : 'قيد الإنجاز');
                                    }
                                }
                            } else {
                                // For outgoing, status depends on destination and issuance
                                if (m.isIssued || m.stage === 'archived_outgoing') {
                                    isCompleted = true;
                                    statusText = `صادر رسمي (${m.number})`;
                                } else if (isReadyToIssue) {
                                    isCompleted = false;
                                    statusText = 'موقع من المدير - بانتظار رقم الصادر';
                                } else if (m.stage === 'awaiting_manager_signature' || m.isDraft) {
                                    isCompleted = false;
                                    statusText = 'بانتظار توقيع ومصادقة مدير القسم';
                                } else if (m.isExternal) {
                                    isCompleted = !!m.managerSignature;
                                    statusText = isCompleted ? 'تم التوقيع والتصدير' : 'بانتظار توقيع المدير';
                                } else {
                                    // Internal: check if target read it or completed it
                                    const targetForward = safeArray(m.forwardedTo).find(f => f.department !== 'الإدارة والحاسبة' || m.forwardedTo.length === 1);
                                    isCompleted = targetForward?.status === 'منجز';
                                    statusText = isCompleted ? 'أنجزت من الجهة ✓' : ((targetForward?.readByDivisionAt || targetForward?.readAt) ? 'مقروء من قبل الشعبة ✓' : 'تم الإرسال');
                                }
                            }
                            
                            // Determine display party
                            let displayParty = m.party || '-';
                            if (mode === 'outgoing') {
                                if (m.isExternal && (!m.party || m.party === 'خارج القسم')) displayParty = 'خارج القسم';
                                else if (m.party) displayParty = m.party;
                                else {
                                    const targetForward = safeArray(m.forwardedTo).find(f => f.department !== 'الإدارة والحاسبة' || m.forwardedTo.length === 1);
                                    displayParty = targetForward?.department || '-';
                                }
                            }
                            
                            return (
                                <tr key={m.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors">
                                    {mode === 'incoming' ? (
                                        <>
                                            <td className="p-4">
                                                <div className="font-mono font-black text-indigo-600 dark:text-indigo-400 text-sm">
                                                    {m.incomingNumber || m.incomingStamp?.incomingNumber || m.number}
                                                </div>
                                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1 font-normal">
                                                    <span>{m.incomingDate || m.incomingStamp?.incomingDate || m.date}</span>
                                                    {(m.incomingTime || m.incomingStamp?.incomingTime) && (
                                                        <span className="text-slate-400 text-[10px]">({m.incomingTime || m.incomingStamp?.incomingTime})</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="p-4">
                                                <div className="font-mono font-bold text-slate-800 dark:text-slate-200 text-xs">
                                                    كتاب: {m.number}
                                                </div>
                                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-normal">
                                                    بتاريخ: {m.date}
                                                </div>
                                            </td>
                                        </>
                                    ) : (
                                        <td className="p-4">
                                            <div className="font-mono font-bold">
                                                {m.isIssued ? (
                                                    <span className="text-emerald-600 dark:text-emerald-400">{m.number}</span>
                                                ) : (
                                                    <span className="text-amber-500 text-xs">{m.number || 'قيد التوقيع والإصدار'}</span>
                                                )}
                                            </div>
                                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-normal">{m.date}</div>
                                        </td>
                                    )}
                                    {isCentralOutgoingUnit && (
                                        <td className="p-4">
                                            <span className="px-2 py-0.5 rounded-lg text-xs font-black bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                                {m.sourceDepartment || 'شعبة في القسم'}
                                            </span>
                                            {m.originMailNumber && (
                                                <div className="text-[10px] text-indigo-500 font-bold mt-0.5">
                                                    إجابة على: {m.originMailNumber}
                                                </div>
                                            )}
                                        </td>
                                    )}
                                    <td className="p-4 max-w-[150px] truncate" title={displayParty}>{displayParty}</td>
                                    {isLogisticsDept && !hideArchiveExplorer && (
                                        <td className="p-4 max-w-[160px] truncate" title={m.committeeChair || ''}>
                                            {m.committeeChair ? (
                                                <span className="px-2 py-0.5 rounded-lg text-xs font-black bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30">
                                                    {m.committeeChair}
                                                </span>
                                            ) : (
                                                <span className="text-slate-400">—</span>
                                            )}
                                        </td>
                                    )}
                                    <td className="p-4 max-w-[220px]">
                                        <div className="font-bold text-slate-800 dark:text-white truncate" title={m.subject}>{m.subject}</div>
                                        {m.targetEmployeeName && (
                                            <div className="mt-1 flex items-center gap-1 text-[11px] font-black text-purple-600 dark:text-purple-400">
                                                <span>👤 محال للموظف: {m.targetEmployeeName}</span>
                                                {Array.isArray(m.readReceipts) && m.readReceipts.some((r: any) => r.userId === m.targetEmployeeId || r.userName === m.targetEmployeeName) ? (
                                                    <span className="text-emerald-500 font-bold">(تم الاطلاع)</span>
                                                ) : (
                                                    <span className="text-amber-500 font-bold">(بانتظار قراءته)</span>
                                                )}
                                            </div>
                                        )}
                                    </td>
                                    <td className="p-4">
                                        <span className={`px-2.5 py-1 rounded-lg text-xs font-black border flex items-center gap-1 w-max ${
                                            isCompleted 
                                                ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' 
                                                : isReadyToIssue 
                                                    ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/30'
                                                    : 'bg-amber-500/10 text-amber-500 border-amber-500/20'
                                        }`}>
                                            {isCompleted ? <CheckCircle className="w-3 h-3"/> : isReadyToIssue ? <Send className="w-3 h-3"/> : <Clock className="w-3 h-3"/>}
                                            {statusText}
                                        </span>
                                    </td>
                                    <td className="p-4 text-center">
                                        <div className="flex items-center justify-center gap-2">
                                            {isCentralOutgoingUnit && isReadyToIssue && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenIssueModal(m)}
                                                    className="px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs rounded-xl shadow-md shadow-emerald-600/20 transition-all flex items-center gap-1"
                                                    title="منح رقم صادر وتصدير رسمي"
                                                >
                                                    <CheckCircle className="w-3.5 h-3.5" />
                                                    <span>منح رقم وتصدير</span>
                                                </button>
                                            )}
                                            <button onClick={() => handleViewMail(m)} className={`p-2 rounded-xl transition-colors ${mode === 'incoming' ? 'bg-indigo-500/10 text-indigo-500 hover:bg-indigo-500 hover:text-white' : 'bg-sky-500/10 text-sky-500 hover:bg-sky-500 hover:text-white'}`} title="عرض التفاصيل">
                                                <Eye className="w-4 h-4"/>
                                            </button>
                                            {isProgrammer && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleDeleteMail(m.id, m.number);
                                                    }}
                                                    className="p-2 bg-rose-500/10 text-rose-500 hover:bg-rose-600 hover:text-white rounded-xl transition-colors shadow-sm"
                                                    title="حذف هذا البريد نهائياً (صلاحية المبرمج للتجارب)"
                                                >
                                                    <Trash2 className="w-4 h-4"/>
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {isLogisticsDept && !hideArchiveExplorer && (
                <div className="mt-6">
                    <LogisticsArchiveExplorer
                        defaultType={mode === 'incoming' ? 'incoming' : 'outgoing'}
                        lockType={true}
                        theme={theme}
                        externalQuery={outgoingSearchQuery || mailSearch}
                        externalDateFrom={mailDateFrom}
                        externalDateTo={mailDateTo}
                    />
                </div>
            )}

            {/* Modals rendered via Portal on document.body so they always appear above the fixed navbar */}
            {typeof document !== 'undefined' && createPortal(
            <>
            {/* Create Outgoing Mail Modal */}
            <AnimatePresence>
                {showCreateForm && (
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 font-sans" dir="rtl">
                        <div className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-xl overflow-hidden border border-slate-300/60 dark:border-slate-700">
                            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40">
                                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                                    <Send className="w-5 h-5 text-sky-400"/> 
                                    {isCentralOutgoingUnit ? 'إنشاء كتاب صادر' : 'رفع مسودة كتاب صادر'}
                                </h3>
                                <button type="button" onClick={() => setShowCreateForm(false)} className="text-slate-500 hover:text-rose-400 p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all"><X className="w-5 h-5" /></button>
                            </div>
                            
                            <form onSubmit={handleCreateOutgoing} className="p-6 space-y-5">
                                {!isCentralOutgoingUnit && (
                                    <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300 font-bold">
                                        <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-500" />
                                        <span>
                                            ضوابط القسم: سيتم رفع مسودة هذا الكتاب إلى مكتب مدير القسم للمصادقة والتوقيع أولاً، وفور مصادقته يحال تلقائياً لوحدة الصادر (شعبة الإدارة) لمنحه رقم وتاريخ صادر رسمي وتصديره.
                                        </span>
                                    </div>
                                )}
                                <div>
                                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">الجهة المستهدفة (إلى) *</label>
                                    <select required value={newMail.to} onChange={e => setNewMail({...newMail, to: e.target.value})} className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-sky-500 appearance-none">
                                        <option value="">اختر الجهة...</option>
                                        <option value="خارج القسم" className="font-black text-rose-500">خارج القسم (يتطلب توقيع السيد المدير)</option>
                                        <optgroup label="شعب ووحدات القسم">
                                            {ALL_DEPARTMENTS.filter(d => d !== departmentName).map(d => (
                                                <option key={d} value={d}>{d}</option>
                                            ))}
                                        </optgroup>
                                    </select>
                                </div>
                                
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="col-span-2">
                                        <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">موضوع الكتاب *</label>
                                        <input required type="text" value={newMail.subject} onChange={e => setNewMail({...newMail, subject: e.target.value})} className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-sky-500" placeholder="مثال: موقف إنجازات الشهر..." />
                                    </div>
                                    <div className="col-span-2">
                                        <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">رقم الكتاب (إن وجد)</label>
                                        <input type="text" value={newMail.number} onChange={e => setNewMail({...newMail, number: e.target.value})} className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-sky-500" placeholder="مثال: 3387" />
                                    </div>
                                    {isLogisticsDept && !hideArchiveExplorer && (
                                        <div className="col-span-2">
                                            <label className="block text-sm font-bold text-amber-600 dark:text-amber-400 mb-1.5">اسم رئيس اللجنة (إن وجد)</label>
                                            <input type="text" value={newMail.committeeChair} onChange={e => setNewMail({...newMail, committeeChair: e.target.value})} className="w-full h-11 rounded-xl border border-amber-400/50 dark:border-amber-500/40 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500" placeholder="مثال: رئيس لجنة / ..." />
                                        </div>
                                    )}
                                </div>

                                <div className="mt-4">
                                    <div className="flex items-center justify-between gap-2 mb-2">
                                        <label className="block text-sm font-bold text-slate-700 dark:text-slate-300">المرفقات (السكنر / برنامج الأرشفة المحلي)</label>
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                            نسخة PDF مضغوطة واحدة مشتركة للمدير والشعبة والأرشفة
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                        <button type="button" onClick={handleScanner} className="h-12 bg-sky-50 hover:bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:hover:bg-sky-900/50 dark:text-sky-300 rounded-xl font-black text-xs sm:text-sm flex justify-center items-center gap-2 border border-sky-200 dark:border-sky-800 transition-colors">
                                            <Printer className="w-4 h-4 shrink-0"/> سحب من السكنر
                                        </button>
                                        <input
                                            type="file"
                                            id="archive-program-file-input"
                                            accept=".pdf,image/*"
                                            className="hidden"
                                            onChange={(e) => {
                                                const f = e.target.files?.[0];
                                                if (!f) return;
                                                const parsed = parseArchiveFileNameMetadata(f.name);
                                                if (parsed.number || parsed.date || parsed.subject) {
                                                    setNewMail((prev: any) => ({
                                                        ...prev,
                                                        number: prev.number || parsed.number || '',
                                                        date: prev.date || parsed.date || prev.date,
                                                        subject: prev.subject || parsed.subject || '',
                                                    }));
                                                }
                                                handleFileUpload(e);
                                                globalShowAlert(
                                                    `تم جلب الكتاب من برنامج الأرشفة (${f.name})${parsed.number ? ` وتعبئة الرقم (${parsed.number})` : ''} — جاري إكمال القراءة والضغط...`,
                                                    'success'
                                                );
                                            }}
                                        />
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                try {
                                                    const ctrl = new AbortController();
                                                    const t = setTimeout(() => ctrl.abort(), 1800);
                                                    const res = await fetch('http://127.0.0.1:47891/archive-latest', { signal: ctrl.signal });
                                                    clearTimeout(t);
                                                    if (res.ok) {
                                                        const data = await res.json();
                                                        if (data?.dataUrl) {
                                                            const parsed = parseArchiveFileNameMetadata(data.fileName || '');
                                                            setAttachment(data.dataUrl);
                                                            setNewMail((prev: any) => ({
                                                                ...prev,
                                                                number: data.bookNumber || parsed.number || prev.number || '',
                                                                date: data.bookDate || parsed.date || prev.date,
                                                                sender: data.sender || prev.sender || '',
                                                                subject: data.subject || parsed.subject || prev.subject || '',
                                                            }));
                                                            globalShowAlert(`تم جلب آخر كتاب مؤرشف تلقائياً من برنامج الأرشفة (${data.fileName || 'ملف'})!`, 'success');
                                                            void runAutoReadLetter(data.dataUrl);
                                                            return;
                                                        }
                                                    }
                                                } catch {}
                                                document.getElementById('archive-program-file-input')?.click();
                                            }}
                                            className="h-12 bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:hover:bg-amber-900/50 dark:text-amber-300 rounded-xl font-black text-xs sm:text-sm flex justify-center items-center gap-2 border border-amber-200 dark:border-amber-800 transition-colors"
                                            title="جلب آخر كتاب مؤرشف من برنامج الأرشفة المنصّب على الحاسوب مع قراءة رقمه وتاريخه تلقائياً"
                                        >
                                            <FileText className="w-4 h-4 shrink-0" /> جلب من برنامج الأرشفة
                                        </button>
                                        <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept="image/*,.pdf" className="hidden" />
                                        <button type="button" onClick={() => fileInputRef.current?.click()} className="h-12 bg-slate-50 hover:bg-slate-100 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 rounded-xl font-black text-xs sm:text-sm flex justify-center items-center gap-2 border border-slate-200 dark:border-slate-700 transition-colors">
                                            إرفاق ملف يدوياً
                                        </button>
                                    </div>
                                    {attachment && (
                                        <div className="mt-3 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-3">
                                            <button
                                                type="button"
                                                onClick={() => setPreviewAttachmentZoom(true)}
                                                title="اضغط للاستعراض المكبّر"
                                                className="w-16 h-22 shrink-0 rounded-xl overflow-hidden border-2 border-emerald-500/40 bg-white dark:bg-slate-950 flex items-center justify-center hover:scale-105 transition-transform"
                                            >
                                                {isPdfAttachment(attachment) ? (
                                                    <FileText className="w-7 h-7 text-emerald-600" />
                                                ) : (
                                                    // eslint-disable-next-line @next/next/no-img-element
                                                    <img src={attachment} alt="معاينة الكتاب" className="w-full h-full object-cover" />
                                                )}
                                            </button>
                                            <div className="flex-1 min-w-0 space-y-1">
                                                <div className="text-xs font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                                                    <CheckCircle className="w-4 h-4 shrink-0" />
                                                    <span className="truncate">{ocrBusy ? 'جاري قراءة الكتاب وتعبئة الحقول...' : (ocrStatus || 'تم ضغط وإرفاق الكتاب بنجاح')}</span>
                                                </div>
                                                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                                    الحجم بعد الضغط: {Math.max(1, Math.round((attachment.length * 0.75) / 1024))} KB
                                                </div>
                                                <div className="flex flex-wrap gap-1.5 pt-0.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => setPreviewAttachmentZoom(true)}
                                                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black inline-flex items-center gap-1"
                                                    >
                                                        <Eye className="w-3.5 h-3.5" /> معاينة مكبّرة
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={ocrBusy}
                                                        onClick={() => void runAutoReadLetter(attachment)}
                                                        className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-black disabled:opacity-50"
                                                    >
                                                        {ocrBusy ? 'جاري القراءة...' : 'قراءة وتعبئة الحقول'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => { setAttachment(null); setOcrStatus(''); }}
                                                        className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 text-[11px] font-black inline-flex items-center gap-1"
                                                    >
                                                        <Trash2 className="w-3 h-3" /> حذف
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* إرفاق التوقيع الرسمي مع البريد الصادر */}
                                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-sky-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-center gap-3 flex-wrap">
                                        <label className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={attachSigOutgoing}
                                                onChange={(e) => setAttachSigOutgoing(e.target.checked)}
                                                className="w-4 h-4 rounded accent-sky-600"
                                            />
                                            <span>إرفاق توقيعي الرسمي مع البريد الصادر</span>
                                        </label>
                                        <OfficialSignatureButton user={user} profile={profile} compact label={signatureUrl ? 'تغيير التوقيع' : 'إضافة توقيعي'} />
                                    </div>
                                    {attachSigOutgoing && signatureUrl && (
                                        <div className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-inner">
                                            <img src={signatureUrl} alt="توقيعي الرسمي" className="max-h-10 max-w-[140px] object-contain" />
                                        </div>
                                    )}
                                </div>

                                <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700 mt-6">
                                    <button type="button" onClick={() => setShowCreateForm(false)} className="px-5 py-2.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-bold transition-colors">إلغاء</button>
                                    <button type="submit" className="px-6 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-black rounded-xl shadow-lg shadow-sky-500/30 transition-all flex items-center gap-2">
                                        <Send className="w-4 h-4"/> {isCentralOutgoingUnit ? 'إرسال وتصدير' : 'رفع مسودة الكتاب للمدير'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </AnimatePresence>

            {/* View Mail Modal */}
            <AnimatePresence>
                {viewMail && (
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 font-sans" dir="rtl">
                        <div className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-3xl overflow-hidden border border-slate-300/60 dark:border-slate-700 flex flex-col max-h-[90vh]">
                            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40">
                                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2"><FileText className={`w-5 h-5 ${mode === 'incoming' ? 'text-indigo-400' : 'text-sky-400'}`}/> {mode === 'incoming' ? 'تفاصيل البريد الوارد' : 'تفاصيل البريد الصادر'}</h3>
                                <div className="flex items-center gap-2">
                                    {isProgrammer && (
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteMail(viewMail.id, viewMail.number)}
                                            className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-600 text-rose-600 hover:text-white rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 border border-rose-500/30 shadow-sm"
                                            title="حذف هذا البريد نهائياً (صلاحية المبرمج للتجارب)"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                            <span>حذف البريد (المبرمج)</span>
                                        </button>
                                    )}
                                    <button type="button" onClick={() => { setViewMail(null); setShowCompleteForm(false); setShowRerouteForm(false); setShowAssignForm(false); }} className="text-slate-500 hover:text-rose-400 p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all"><X className="w-5 h-5" /></button>
                                </div>
                            </div>
                            
                            <div className="p-6 overflow-y-auto custom-scrollbar flex-1 space-y-6">
                                <div className="space-y-4">
                                    {(mode === 'incoming' || viewMail.type === 'وارد') && (
                                        <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-indigo-500/10 border-2 border-indigo-500/30 dark:border-indigo-500/40 shadow-sm space-y-3">
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-black text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                                                    <Stamp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                                                    قيد الوارد الرسمي (قسم التنسيق والمتابعة المركزي)
                                                </span>
                                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-600 text-white font-mono">
                                                    وحدة الوارد
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-3 gap-3">
                                                <div className="bg-white/80 dark:bg-slate-800/80 p-3 rounded-xl border border-indigo-200 dark:border-indigo-900/50">
                                                    <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">رقم الوارد</div>
                                                    <div className="text-lg font-black font-mono text-indigo-700 dark:text-indigo-300 mt-0.5">
                                                        {viewMail.incomingNumber || viewMail.incomingStamp?.incomingNumber || viewMail.number}
                                                    </div>
                                                </div>
                                                <div className="bg-white/80 dark:bg-slate-800/80 p-3 rounded-xl border border-indigo-200 dark:border-indigo-900/50">
                                                    <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">تاريخ تسجيل الوارد</div>
                                                    <div className="text-sm font-bold font-mono text-slate-800 dark:text-white mt-1">
                                                        {viewMail.incomingDate || viewMail.incomingStamp?.incomingDate || viewMail.date}
                                                    </div>
                                                </div>
                                                <div className="bg-white/80 dark:bg-slate-800/80 p-3 rounded-xl border border-indigo-200 dark:border-indigo-900/50">
                                                    <div className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">وقت التسجيل</div>
                                                    <div className="text-sm font-bold font-mono text-slate-800 dark:text-white mt-1">
                                                        {viewMail.incomingTime || viewMail.incomingStamp?.incomingTime || '-'}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">الموضوع</p>
                                            <p className="font-black text-slate-800 dark:text-white">{viewMail.subject}</p>
                                        </div>
                                        <div className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">{mode === 'incoming' ? 'الجهة الواردة منها' : 'الجهة المرسل إليها'}</p>
                                            <p className="font-black text-slate-800 dark:text-white">
                                                {mode === 'incoming' ? (viewMail.party || '-') : 
                                                    (viewMail.isExternal ? 'خارج القسم' : (safeArray(viewMail.forwardedTo).find(f => f.department !== 'الإدارة والحاسبة' || viewMail.forwardedTo.length === 1)?.department || '-'))}
                                            </p>
                                        </div>
                                        <div className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">{mode === 'incoming' ? 'رقم وتاريخ الكتاب الأصلي' : 'رقم وتاريخ الكتاب'}</p>
                                            <p className="font-black text-slate-800 dark:text-white font-mono">{viewMail.number} | {viewMail.date}</p>
                                        </div>
                                        <div className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                                            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-1">نوع البريد</p>
                                            <span className={`px-3 py-1 rounded-lg text-xs font-black border ${viewMail.type === 'صادر' ? 'bg-sky-500/10 text-sky-500 border-sky-500/20' : 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'}`}>{viewMail.type}</span>
                                        </div>
                                    </div>

                                    {/* ── بطاقة الوثيقة الرسمية المعتمدة (Word Template Card & Actions) ── */}
                                    {viewMail.officialDocData ? (
                                        <div className="bg-gradient-to-r from-blue-900/30 via-indigo-900/20 to-slate-900/40 p-4 rounded-2xl border-2 border-blue-500/30 dark:border-blue-500/40 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-md">
                                            <div className="flex items-center gap-3">
                                                <div className="w-12 h-12 rounded-xl bg-blue-500/20 border border-blue-500/40 flex items-center justify-center text-cyan-300">
                                                    <FileText className="w-6 h-6" />
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs font-black text-cyan-400">وثيقة رسمية معتمدة ({viewMail.officialDocData.titleBadge || 'Word'})</span>
                                                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-mono">IMS/04/F2</span>
                                                    </div>
                                                    <p className="text-sm font-bold text-slate-800 dark:text-white mt-0.5">
                                                        الموقع: <span className="font-black">{viewMail.officialDocData.signerName}</span> ({viewMail.officialDocData.signerTitle})
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                                                <button
                                                    type="button"
                                                    onClick={() => setEditingOfficialDoc(viewMail.officialDocData)}
                                                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                                                >
                                                    <Eye className="w-4 h-4 text-cyan-400" />
                                                    <span>معاينة وتعديل</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => exportOfficialDocx(viewMail.officialDocData)}
                                                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-md shadow-blue-600/30"
                                                >
                                                    <Download className="w-4 h-4" />
                                                    <span>تحميل Word (.docx)</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => printOfficialDocumentDirect(viewMail.officialDocData)}
                                                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                                                >
                                                    <Printer className="w-4 h-4" />
                                                    <span>طباعة A4</span>
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="p-3 bg-slate-100 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-2">
                                            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                                                تحويل هذا البريد إلى وثيقة رسمية معتمدة بصيغة Word (كود IMS/04/F2)
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const isDiv = departmentName !== 'مكتب مدير القسم' && departmentName !== 'الإدارة والحاسبة';
                                                    const dType: OfficialDocType = isDiv ? 'div_memo' : 'dept_memo';
                                                    const template = { ...OFFICIAL_TEMPLATES[dType] };
                                                    const signer = getSignerForDepartment(departmentName, dType);
                                                    setEditingOfficialDoc({
                                                        ...template,
                                                        sourceDepartment: departmentName,
                                                        targetParty: '',
                                                        subject: '',
                                                        outgoingNumber: '',
                                                        outgoingDate: new Date().toISOString().split('T')[0],
                                                        bodyText: '',
                                                        signerName: signer.name,
                                                        signerTitle: signer.title,
                                                        signerRoleType: signer.roleType
                                                    });
                                                }}
                                                className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm whitespace-nowrap"
                                            >
                                                <FileText className="w-3.5 h-3.5" />
                                                <span>فتح في محرر Word الرسمي</span>
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {mode === 'incoming' && (() => {
                                    let myForward = safeArray(viewMail.forwardedTo).find(f => isSameDepartment(typeof f === 'string' ? f : f.department, departmentName));
                                    
                                    // If directed directly to employee in this department by director
                                    if ((!myForward || typeof myForward === 'string') && viewMail.targetEmployeeDepartment && isSameDepartment(viewMail.targetEmployeeDepartment, departmentName)) {
                                        myForward = {
                                            department: departmentName,
                                            directive: viewMail.directorMargin || 'محال مباشرة من قبل السيد مدير القسم لموظف في الشعبة',
                                            status: viewMail.employeeStatus || 'قيد الإنجاز',
                                            assignments: [{
                                                assignedToUid: viewMail.targetEmployeeId,
                                                assignedToName: viewMail.targetEmployeeName,
                                                directive: viewMail.directorMargin || 'يرجى الاطلاع واتخاذ اللازم',
                                                status: viewMail.employeeStatus || 'قيد الإنجاز'
                                            }]
                                        };
                                    }

                                    if (!myForward || typeof myForward === 'string') return null;
                                    
                                    const currentRole = profile?.role || user?.role;
                                    const hasIncomingPermission = hasPerm(profile?.permissions, DEPT_INCOMING_PERMISSION_MAP[departmentName]);
                                    const canManageBranchMail = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'branch_manager', 'deputy_branch_manager'].includes(currentRole) || hasIncomingPermission;
                                    const uid = profile?.uid || user?.uid;
                                    
                                    let isCompleted = false;
                                    if (canManageBranchMail) {
                                        isCompleted = myForward.status === 'منجز';
                                    } else {
                                        const assignments = safeArray(myForward.assignments);
                                        const myAssignments = assignments.filter((a: any) => a.assignedToUid === uid);
                                        if (myAssignments.length > 0) {
                                            isCompleted = myAssignments.every((a: any) => a.status === 'منجز');
                                        } else {
                                            isCompleted = myForward.status === 'منجز';
                                        }
                                    }
                                    
                                    return (
                                        <div className="bg-indigo-50 dark:bg-indigo-900/10 p-5 rounded-2xl border border-indigo-200 dark:border-indigo-800/30">
                                            <div className="flex justify-between items-start mb-4">
                                                <h4 className="font-black text-indigo-600 dark:text-indigo-400 flex items-center gap-2"><Mail className="w-5 h-5"/> التوجيه والهامش</h4>
                                                <span className={`px-3 py-1 rounded-xl text-xs font-black flex items-center gap-1 ${isCompleted ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-white'}`}>
                                                    {isCompleted ? <CheckCircle className="w-3 h-3"/> : <Clock className="w-3 h-3"/>}
                                                    {isCompleted ? 'تم الإنجاز' : 'قيد الإنجاز'}
                                                </span>
                                            </div>
                                            
                                            <p className="text-sm font-bold text-slate-700 dark:text-slate-300 bg-white/50 dark:bg-[#0a1c13]/50 p-4 rounded-xl border border-indigo-100 dark:border-indigo-800/20 mb-4 leading-relaxed">
                                                {myForward.directive}
                                            </p>
                                            
                                            {myForward.signature && (
                                                <div className="flex justify-end">
                                                    <div className="inline-block p-4 bg-white dark:bg-slate-800 rounded-xl border-2 border-indigo-200 dark:border-indigo-800 shadow-md transform rotate-[-2deg]">
                                                        <div className="border-b-2 border-dashed border-indigo-100 dark:border-indigo-700 pb-2 mb-2">
                                                            <p className="text-xs font-black text-indigo-600 dark:text-indigo-400 text-center">ختم التحويل</p>
                                                        </div>
                                                        <p className="text-sm font-black text-slate-800 dark:text-white text-center">{myForward.signature.name}</p>
                                                        <p className="text-[10px] text-slate-400 text-center mt-2 font-mono" dir="ltr">{new Date(myForward.signature.timestamp).toLocaleString('en-GB')}</p>
                                                    </div>
                                                </div>
                                            )}

                                            {myForward.assignments && myForward.assignments.length > 0 && (
                                                <div className="mt-6">
                                                    <h5 className="text-sm font-black text-purple-600 dark:text-purple-400 mb-3 flex items-center gap-2"><Eye className="w-4 h-4"/> إحالات الموظفين</h5>
                                                    <div className="space-y-3">
                                                        {myForward.assignments.map((assignment: any, idx: number) => (
                                                            <div key={idx} className="bg-white/60 dark:bg-slate-800/60 p-4 rounded-xl border border-purple-100 dark:border-purple-800/30">
                                                                <div className="flex justify-between items-center gap-2 mb-2 flex-wrap">
                                                                    <p className="font-bold text-slate-800 dark:text-white text-sm">
                                                                        {assignment.assignedToName} <span className="text-xs text-slate-500">({assignment.assignedToRole})</span>
                                                                    </p>
                                                                    <div className="flex items-center gap-1.5">
                                                                        <span className={`px-2 py-1 rounded text-[10px] font-black ${assignment.status === 'منجز' ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>
                                                                            {assignment.status}
                                                                        </span>
                                                                        {assignment.status !== 'منجز' && (
                                                                            ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'branch_manager', 'deputy_branch_manager'].includes(profile?.role || user?.role) ||
                                                                            isProgrammerRole(profile?.role || user?.role)
                                                                        ) && (
                                                                            <>
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        setEditingAssignmentIdx(idx);
                                                                                        setAssignUserUid(assignment.assignedToUid || '');
                                                                                        setAssignDirective(assignment.directive || '');
                                                                                        setShowAssignForm(true);
                                                                                    }}
                                                                                    className="px-2 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-600 dark:text-indigo-300 text-[10px] font-black"
                                                                                >
                                                                                    تعديل
                                                                                </button>
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={async () => {
                                                                                        try {
                                                                                            const updatedForwards = safeArray(viewMail.forwardedTo).map((f: any) => {
                                                                                                const fDept = typeof f === 'string' ? f : f.department;
                                                                                                if (!isSameDepartment(fDept, departmentName)) return f;
                                                                                                return {
                                                                                                    ...f,
                                                                                                    assignments: safeArray(f.assignments).filter((_: any, i: number) => i !== idx),
                                                                                                };
                                                                                            });
                                                                                            await updateDoc(doc(db, 'admin_mail', viewMail.id), { forwardedTo: updatedForwards });
                                                                                            setViewMail({ ...viewMail, forwardedTo: updatedForwards });
                                                                                            globalShowAlert('تم حذف الإحالة بنجاح', 'success');
                                                                                        } catch {
                                                                                            globalShowAlert('تعذّر حذف الإحالة', 'error');
                                                                                        }
                                                                                    }}
                                                                                    className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-300 text-[10px] font-black"
                                                                                >
                                                                                    حذف
                                                                                </button>
                                                                            </>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                                <p className="text-xs text-slate-600 dark:text-slate-300 font-bold bg-purple-50 dark:bg-purple-900/10 p-2 rounded-lg mb-2">التوجيه: {assignment.directive}</p>
                                                                {assignment.status === 'منجز' && (
                                                                    <div className="bg-emerald-50 dark:bg-emerald-900/10 p-2 rounded-lg border border-emerald-100 dark:border-emerald-800/20">
                                                                        <p className="text-xs font-bold text-slate-700 dark:text-slate-300">الإجراء المتخذ: {assignment.actionTaken}</p>
                                                                        <p className="text-[10px] text-slate-500 mt-1 font-mono">{new Date(assignment.completionDate).toLocaleString('ar-IQ')}</p>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}

                                            {isCompleted && (
                                                <div className="mt-6 pt-4 border-t border-indigo-200/50 dark:border-indigo-800/30">
                                                    <h5 className="text-sm font-black text-emerald-600 dark:text-emerald-400 mb-2">معلومات الإنجاز:</h5>
                                                    <div className="bg-emerald-50 dark:bg-emerald-900/10 p-4 rounded-xl border border-emerald-100 dark:border-emerald-800/20">
                                                        {myForward.replyNumber && <p className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-2"><span className="text-emerald-600 dark:text-emerald-500">رقم كتاب الرد:</span> {myForward.replyNumber}</p>}
                                                        {myForward.completionNote && <p className="text-sm font-bold text-slate-700 dark:text-slate-300"><span className="text-emerald-600 dark:text-emerald-500">الملاحظات:</span> {myForward.completionNote}</p>}
                                                        {myForward.completionDate && <p className="text-xs text-slate-500 mt-2 font-mono">تاريخ الإنجاز: {new Date(myForward.completionDate).toLocaleString('ar-IQ')}</p>}
                                                    </div>
                                                </div>
                                            )}

                                            {!isCompleted && !showCompleteForm && !showRerouteForm && !showAssignForm && (() => {
                                                const currentRole = profile?.role || user?.role;
                                                // إحالة البريد وإعادة التوجيه محصورة بمسؤول الشعبة ووكيله ومدير القسم والمبرمج فقط (وليس للموظف العادي)
                                                const canManageBranchMail =
                                                    ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'branch_manager', 'deputy_branch_manager'].includes(currentRole) ||
                                                    isProgrammerRole(currentRole);
                                                const uid = profile?.uid || user?.uid;
                                                const assignments = safeArray(myForward.assignments);
                                                const isAssignedToMe = assignments.some(a => a.assignedToUid === uid);
                                                
                                                if (!canManageBranchMail && !isAssignedToMe) return null;

                                                return (
                                                    <div className="mt-6 flex flex-wrap justify-end gap-3">
                                                        {myForward.directive.includes('توقيع ومصادقة مدير القسم') && canManageBranchMail && (
                                                            <button onClick={handleManagerSign} className="px-6 py-3 bg-sky-600 hover:bg-sky-500 text-white font-black rounded-xl shadow-lg shadow-sky-500/30 transition-all flex items-center gap-2">
                                                                <PenTool className="w-5 h-5"/> مصادقة وتوقيع
                                                            </button>
                                                        )}
                                                        {canManageBranchMail && (
                                                            <button onClick={() => setShowAssignForm(true)} className="px-5 py-3 bg-purple-600 hover:bg-purple-500 text-white font-black rounded-xl shadow-lg shadow-purple-500/30 transition-all flex items-center gap-2">
                                                                <Plus className="w-5 h-5"/> إحالة لموظف
                                                            </button>
                                                        )}
                                                        {canManageBranchMail && (
                                                            <button onClick={() => setShowRerouteForm(true)} className="px-5 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-black rounded-xl shadow-lg shadow-indigo-500/30 transition-all flex items-center gap-2">
                                                                <Send className="w-5 h-5"/> إعادة توجيه (لشعبة أخرى)
                                                            </button>
                                                        )}
                                                        {canManageBranchMail && (
                                                            <button onClick={handleForwardAsCircular} className="px-5 py-3 bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-black rounded-xl shadow-lg shadow-fuchsia-500/30 transition-all flex items-center gap-2">
                                                                <BookOpen className="w-5 h-5"/> تحويل كتعميم
                                                            </button>
                                                        )}
                                                        <button onClick={() => setShowCompleteForm(true)} className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl shadow-lg shadow-emerald-500/30 transition-all flex items-center gap-2">
                                                            <CheckCircle className="w-5 h-5"/> إنجاز الموقف
                                                        </button>
                                                    </div>
                                                );
                                            })()}

                                            {showCompleteForm && (
                                                <form onSubmit={handleCompleteMail} className="mt-6 bg-white dark:bg-slate-800 p-5 rounded-2xl border border-emerald-200 dark:border-emerald-800/50 shadow-inner animate-in fade-in slide-in-from-top-4 duration-300">
                                                    <h5 className="text-sm font-black text-emerald-600 dark:text-emerald-400 mb-4 flex items-center gap-2">
                                                        <CheckCircle className="w-4 h-4" />
                                                        <span>إدخال تفاصيل الإنجاز واتخاذ الإجراءات</span>
                                                    </h5>
                                                    <div className="space-y-4">
                                                        <div>
                                                            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">رقم كتاب الرد (اختياري)</label>
                                                            <input type="text" value={replyNumber} onChange={e => setReplyNumber(e.target.value)} className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500" placeholder="مثال: 1234/5" />
                                                        </div>
                                                        <div>
                                                            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">الإجراء المتخذ (الملاحظة الرئيسية) *</label>
                                                            <select required value={completionNote} onChange={e => setCompletionNote(e.target.value)} className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 appearance-none">
                                                                <option value="">اختر الإجراء...</option>
                                                                <option value="تم إعداد الكتاب">تم إعداد الكتاب</option>
                                                                <option value="تم الحفظ لا يوجد إجراء">تم الحفظ لا يوجد إجراء</option>
                                                                <option value="يتم جمع الأوليات">يتم جمع الأوليات</option>
                                                                <option value="أخرى">أخرى (كتابة تفاصيل)</option>
                                                            </select>
                                                        </div>
                                                        
                                                        {completionNote === 'أخرى' && (
                                                            <div>
                                                                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">تفاصيل الملاحظة الإضافية *</label>
                                                                <textarea required value={replyNumber} onChange={e => setReplyNumber(e.target.value)} rows={3} className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 p-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 resize-none" placeholder="اكتب الإجراء الذي تم اتخاذه..."></textarea>
                                                            </div>
                                                        )}

                                                        {/* سحب أو إرفاق كتاب الرد / الإجراء المتخذ بالسكنر */}
                                                        <div>
                                                            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1.5">مرفق كتاب الرد / الإجراء المتخذ (سكنر)</label>
                                                            <div className="flex gap-2">
                                                                <button
                                                                    type="button"
                                                                    onClick={async () => {
                                                                        globalShowAlert('جاري فحص اتصال السكنر بالحاسوب...', 'info');
                                                                        try {
                                                                            const pingCheck = await scannerPing();
                                                                            if (!pingCheck.ok) throw new Error('Bridge offline');
                                                                        } catch {
                                                                            openScannerSetup();
                                                                            return;
                                                                        }

                                                                        try {
                                                                            globalShowAlert('تم الاتصال بالسكنر! يرجى وضع كتاب الرد وتأكيد السحب من نافذة ويندوز...', 'info');
                                                                            setCompletionUploading(true);
                                                                            const response = await scannerFetchScan();
                                                                            if (!response.ok) {
                                                                                const errJson = await response.json().catch(() => null);
                                                                                throw new Error(errJson?.error || 'فشل سحب المستند من الماسح الضوئي');
                                                                            }
                                                                            const data = await response.json();
                                                                            if (data && data.image) {
                                                                                const compressedImage = await compressDocumentScan(data.image);
                                                                                setCompletionAttachment(compressedImage);
                                                                                setCompletionAttachmentName(`كتاب_رد_${Date.now()}.jpg`);
                                                                                globalShowAlert('تم سحب كتاب الرد وضغطه بنجاح!', 'success');
                                                                            }
                                                                        } catch (err: any) {
                                                                            console.error(err);
                                                                            globalShowAlert(err?.message || 'فشل سحب كتاب الرد من الماسح الضوئي', 'error');
                                                                        } finally {
                                                                            setCompletionUploading(false);
                                                                        }
                                                                    }}
                                                                    disabled={completionUploading}
                                                                    className="flex-1 h-10 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30 dark:hover:bg-emerald-900/50 dark:text-emerald-300 rounded-xl font-black text-xs flex justify-center items-center gap-1.5 border border-emerald-200 dark:border-emerald-800 transition-colors disabled:opacity-50 cursor-pointer"
                                                                >
                                                                    <Printer className="w-3.5 h-3.5"/>
                                                                    <span>سحب الرد من السكنر</span>
                                                                </button>
                                                                <input 
                                                                    type="file" 
                                                                    ref={completionFileInputRef} 
                                                                    onChange={async (e) => {
                                                                        const file = e.target.files?.[0];
                                                                        if (!file) return;
                                                                        setCompletionUploading(true);
                                                                        try {
                                                                            const compressed = await compressDocumentScan(file);
                                                                            setCompletionAttachment(compressed);
                                                                            setCompletionAttachmentName(file.name);
                                                                            globalShowAlert('تم إرفاق كتاب الرد بنجاح', 'success');
                                                                        } catch (err) {
                                                                            console.error(err);
                                                                            const reader = new FileReader();
                                                                            reader.onloadend = () => {
                                                                                setCompletionAttachment(reader.result as string);
                                                                                setCompletionAttachmentName(file.name);
                                                                            };
                                                                            reader.readAsDataURL(file);
                                                                        } finally {
                                                                            setCompletionUploading(false);
                                                                        }
                                                                    }} 
                                                                    accept="image/*,.pdf" 
                                                                    className="hidden" 
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() => completionFileInputRef.current?.click()}
                                                                    disabled={completionUploading}
                                                                    className="flex-1 h-10 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 rounded-xl font-black text-xs flex justify-center items-center gap-1.5 border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-50 cursor-pointer"
                                                                >
                                                                    <FileText className="w-3.5 h-3.5"/>
                                                                    <span>إرفاق ملف يدوياً</span>
                                                                </button>
                                                            </div>
                                                            {completionAttachment && (
                                                                <div className="mt-2 p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-center flex items-center justify-between text-xs text-emerald-700 dark:text-emerald-300 font-bold">
                                                                    <span className="flex items-center gap-1.5">
                                                                        <CheckCircle className="w-4 h-4 text-emerald-500"/>
                                                                        <span>تم إرفاق وثيقة كتاب الرد ({completionAttachmentName || 'سكنر'})</span>
                                                                    </span>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => { setCompletionAttachment(null); setCompletionAttachmentName(''); }}
                                                                        className="text-rose-500 hover:text-rose-600 text-[11px] font-bold"
                                                                    >
                                                                        إزالة
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>
                                                        
                                                        {/* إرفاق التوقيع الرسمي مع الهامش */}
                                                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-indigo-200 dark:border-indigo-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                                            <div className="flex items-center gap-2.5 flex-wrap">
                                                                <label className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200 cursor-pointer">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={attachSigReroute}
                                                                        onChange={(e) => setAttachSigReroute(e.target.checked)}
                                                                        className="w-4 h-4 rounded accent-indigo-600"
                                                                    />
                                                                    <span>إرفاق توقيعي الرسمي مع الهامش</span>
                                                                </label>
                                                                <OfficialSignatureButton user={user} profile={profile} compact label={signatureUrl ? 'تغيير التوقيع' : 'إضافة توقيعي'} />
                                                            </div>
                                                            {attachSigReroute && signatureUrl && (
                                                                <div className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 flex items-center justify-center">
                                                                    <img src={signatureUrl} alt="توقيعي الرسمي" className="max-h-9 max-w-[120px] object-contain" />
                                                                </div>
                                                            )}
                                                        </div>
                                                        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                                                            <button type="button" onClick={() => setShowCompleteForm(false)} className="px-4 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl font-bold transition-colors">إلغاء</button>
                                                            <button type="submit" className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl shadow-lg shadow-emerald-500/30 transition-all flex items-center gap-2">
                                                                <CheckCircle className="w-4 h-4"/> تأكيد الإنجاز
                                                            </button>
                                                        </div>
                                                    </div>
                                                </form>
                                            )}

                                            {showAssignForm && (
                                                <form onSubmit={handleAssignToEmployee} className="mt-6 bg-white dark:bg-slate-800 p-5 rounded-2xl border border-purple-200 dark:border-purple-800/50 shadow-inner animate-in fade-in slide-in-from-top-4 duration-300">
                                                    <h5 className="text-sm font-black text-purple-600 dark:text-purple-400 mb-4 flex items-center gap-2"><Plus className="w-4 h-4"/> إحالة البريد إلى وحدة أو موظف داخل الشعبة</h5>
                                                    <div className="space-y-4">
                                                        <div>
                                                            <label className="block text-xs font-bold text-purple-500 dark:text-purple-300 mb-1">الوحدة أو الموظف المعني *</label>
                                                            <select required value={assignUserUid} onChange={e => setAssignUserUid(e.target.value)} className="w-full h-10 rounded-xl border border-purple-200 dark:border-purple-700 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500 cursor-pointer">
                                                                <option value="">اختر الوحدة أو الموظف...</option>
                                                                {branchUnits.length > 0 && (
                                                                    <optgroup label="── وحدات الشعبة ──">
                                                                        {branchUnits.map((unitName) => (
                                                                            <option key={`unit::${unitName}`} value={`unit::${unitName}`}>
                                                                                🏢 {unitName}
                                                                            </option>
                                                                        ))}
                                                                    </optgroup>
                                                                )}
                                                                <optgroup label={`── موظفو الشعبة (${branchUsers.length}) ──`}>
                                                                    {branchUsers.map(u => (
                                                                        <option key={u.id} value={u.id}>
                                                                            👤 {u.name || u.email} {u.unit ? `(${u.unit})` : (u.jobTitle ? `(${u.jobTitle})` : '')}
                                                                        </option>
                                                                    ))}
                                                                </optgroup>
                                                            </select>
                                                        </div>
                                                        <div>
                                                            <label className="block text-xs font-bold text-purple-500 dark:text-purple-300 mb-1.5">هوامش جاهزة سريعة (اضغط للاختيار):</label>
                                                            <div className="flex flex-wrap gap-1.5 mb-2.5">
                                                                {QUICK_ASSIGN_MARGINS.map((preset) => (
                                                                    <button
                                                                        key={preset}
                                                                        type="button"
                                                                        onClick={() => setAssignDirective(preset)}
                                                                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black border transition-all ${
                                                                            assignDirective === preset
                                                                                ? 'bg-purple-600 border-purple-600 text-white'
                                                                                : 'bg-purple-50 dark:bg-purple-950/30 border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/40'
                                                                        }`}
                                                                    >
                                                                        {preset}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                            <label className="block text-xs font-bold text-purple-500 dark:text-purple-300 mb-1">هامش الإحالة (التوجيه) *</label>
                                                            <input type="text" required value={assignDirective} onChange={e => setAssignDirective(e.target.value)} className="w-full h-10 rounded-xl border border-purple-200 dark:border-purple-700 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-purple-500" placeholder="اختر من الهوامش الجاهزة أعلاه أو اكتب توجيهاً..." />
                                                        </div>
                                                        {/* إرفاق التوقيع الرسمي مع الهامش */}
                                                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-indigo-200 dark:border-indigo-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                                            <div className="flex items-center gap-2.5 flex-wrap">
                                                                <label className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200 cursor-pointer">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={attachSigReroute}
                                                                        onChange={(e) => setAttachSigReroute(e.target.checked)}
                                                                        className="w-4 h-4 rounded accent-indigo-600"
                                                                    />
                                                                    <span>إرفاق توقيعي الرسمي مع الهامش</span>
                                                                </label>
                                                                <OfficialSignatureButton user={user} profile={profile} compact label={signatureUrl ? 'تغيير التوقيع' : 'إضافة توقيعي'} />
                                                            </div>
                                                            {attachSigReroute && signatureUrl && (
                                                                <div className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 flex items-center justify-center">
                                                                    <img src={signatureUrl} alt="توقيعي الرسمي" className="max-h-9 max-w-[120px] object-contain" />
                                                                </div>
                                                            )}
                                                        </div>
                                                        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                                                            <button type="button" onClick={() => { setShowAssignForm(false); setEditingAssignmentIdx(null); }} className="px-4 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl font-bold transition-colors">إلغاء</button>
                                                            <button type="submit" className="px-5 py-2 bg-purple-600 hover:bg-purple-500 text-white font-black rounded-xl shadow-lg shadow-purple-500/30 transition-all flex items-center gap-2">
                                                                <CheckCircle className="w-4 h-4"/> {editingAssignmentIdx !== null ? 'حفظ تعديل الإحالة' : 'تأكيد الإحالة'}
                                                            </button>
                                                        </div>
                                                    </div>
                                                </form>
                                            )}

                                            {showCompleteForm && (
                                                <form onSubmit={handleCompleteMail} className="mt-6 bg-white dark:bg-slate-800 p-5 rounded-2xl border border-emerald-200 dark:border-emerald-800/50 shadow-inner animate-in fade-in slide-in-from-top-4 duration-300">
                                                    <h5 className="text-sm font-black text-emerald-600 dark:text-emerald-400 mb-4">إدخال تفاصيل الإنجاز</h5>
                                                    <div className="space-y-4">
                                                        <div>
                                                            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">رقم كتاب الرد (اختياري)</label>
                                                            <input type="text" value={replyNumber} onChange={e => setReplyNumber(e.target.value)} className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500" placeholder="مثال: 1234/5" />
                                                        </div>
                                                        <div>
                                                            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">الإجراء المتخذ (الملاحظة الرئيسية) *</label>
                                                            <select required value={completionNote} onChange={e => setCompletionNote(e.target.value)} className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 appearance-none">
                                                                <option value="">اختر الإجراء...</option>
                                                                <option value="تم إعداد الكتاب">تم إعداد الكتاب</option>
                                                                <option value="تم الحفظ لا يوجد إجراء">تم الحفظ لا يوجد إجراء</option>
                                                                <option value="يتم جمع الأوليات">يتم جمع الأوليات</option>
                                                                <option value="أخرى">أخرى (كتابة تفاصيل)</option>
                                                            </select>
                                                        </div>
                                                        
                                                        {completionNote === 'أخرى' && (
                                                            <div>
                                                                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">تفاصيل الملاحظة الإضافية *</label>
                                                                <textarea required value={replyNumber} onChange={e => setReplyNumber(e.target.value)} rows={3} className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 p-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 resize-none" placeholder="اكتب الإجراء الذي تم اتخاذه..."></textarea>
                                                            </div>
                                                        )}
                                                        
                                                        {/* إرفاق التوقيع الرسمي مع الهامش */}
                                                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-indigo-200 dark:border-indigo-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                                            <div className="flex items-center gap-2.5 flex-wrap">
                                                                <label className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200 cursor-pointer">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={attachSigReroute}
                                                                        onChange={(e) => setAttachSigReroute(e.target.checked)}
                                                                        className="w-4 h-4 rounded accent-indigo-600"
                                                                    />
                                                                    <span>إرفاق توقيعي الرسمي مع الهامش</span>
                                                                </label>
                                                                <OfficialSignatureButton user={user} profile={profile} compact label={signatureUrl ? 'تغيير التوقيع' : 'إضافة توقيعي'} />
                                                            </div>
                                                            {attachSigReroute && signatureUrl && (
                                                                <div className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 flex items-center justify-center">
                                                                    <img src={signatureUrl} alt="توقيعي الرسمي" className="max-h-9 max-w-[120px] object-contain" />
                                                                </div>
                                                            )}
                                                        </div>
                                                        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                                                            <button type="button" onClick={() => setShowCompleteForm(false)} className="px-4 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl font-bold transition-colors">إلغاء</button>
                                                            <button type="submit" className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl shadow-lg shadow-emerald-500/30 transition-all flex items-center gap-2">
                                                                <CheckCircle className="w-4 h-4"/> تأكيد الإنجاز
                                                            </button>
                                                        </div>
                                                    </div>
                                                </form>
                                            )}

                                            {showRerouteForm && (
                                                <form onSubmit={handleRerouteMail} className="mt-6 bg-white dark:bg-slate-800 p-5 rounded-2xl border border-indigo-200 dark:border-indigo-800/50 shadow-inner animate-in fade-in slide-in-from-top-4 duration-300">
                                                    <h5 className="text-sm font-black text-indigo-600 dark:text-indigo-400 mb-4 flex items-center gap-2"><Send className="w-4 h-4"/> إعادة توجيه لشعبة أخرى</h5>
                                                    <div className="space-y-4">
                                                        <div>
                                                            <label className="block text-xs font-bold text-indigo-500 dark:text-indigo-300 mb-1">الجهة المراد التحويل إليها *</label>
                                                            <select required value={targetDept} onChange={e => setTargetDept(e.target.value)} className="w-full h-10 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 appearance-none cursor-pointer">
                                                                <option value="">اختر الشعبة...</option>
                                                                {ALL_DEPARTMENTS.map(d => (
                                                                    <option key={d} value={d}>{d}</option>
                                                                ))}
                                                            </select>
                                                        </div>
                                                        <div>
                                                            <label className="block text-xs font-bold text-indigo-500 dark:text-indigo-300 mb-1">توجيه / هامش التحويل (اختياري)</label>
                                                            <textarea value={forwardDirective} onChange={e => setForwardDirective(e.target.value)} rows={2} className="w-full rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-800 p-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 resize-none" placeholder="اكتب هامش التحويل للشعبة الأخرى، ليطلع عليه مدير القسم..."></textarea>
                                                        </div>
                                                        {/* إرفاق التوقيع الرسمي مع الهامش */}
                                                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-indigo-200 dark:border-indigo-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                                            <div className="flex items-center gap-2.5 flex-wrap">
                                                                <label className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200 cursor-pointer">
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={attachSigReroute}
                                                                        onChange={(e) => setAttachSigReroute(e.target.checked)}
                                                                        className="w-4 h-4 rounded accent-indigo-600"
                                                                    />
                                                                    <span>إرفاق توقيعي الرسمي مع الهامش</span>
                                                                </label>
                                                                <OfficialSignatureButton user={user} profile={profile} compact label={signatureUrl ? 'تغيير التوقيع' : 'إضافة توقيعي'} />
                                                            </div>
                                                            {attachSigReroute && signatureUrl && (
                                                                <div className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 flex items-center justify-center">
                                                                    <img src={signatureUrl} alt="توقيعي الرسمي" className="max-h-9 max-w-[120px] object-contain" />
                                                                </div>
                                                            )}
                                                        </div>
                                                        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                                                            <button type="button" onClick={() => setShowRerouteForm(false)} className="px-4 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl font-bold transition-colors">إلغاء</button>
                                                            <button type="submit" className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black rounded-xl shadow-lg shadow-indigo-500/30 transition-all flex items-center gap-2">
                                                                <Send className="w-4 h-4"/> إرسال للشعبة
                                                            </button>
                                                        </div>
                                                    </div>
                                                </form>
                                            )}
                                        </div>
                                    );
                                })()}
                                
                                {mode === 'outgoing' && (() => {
                                    const currentRole = profile?.role || user?.role;
                                    const canSignDirector = ['admin', 'department_manager', 'director', 'deputy_manager_1', 'deputy_manager_2'].includes(currentRole);
                                    const canSignBranchHead = ['admin', 'branch_manager', 'deputy_branch_manager'].includes(currentRole);

                                    return (
                                        <div className="space-y-4">
                                            {/* Signature Actions */}
                                            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                                                {/* توقيع ومصادقة مسؤول الشعبة: لمسودات الموظفين والمذكرات الداخلية */}
                                                {!viewMail.branchHeadSignature && canSignBranchHead && (viewMail.stage === 'employee_draft_submitted' || viewMail.requiresBranchHeadSignature || !viewMail.isExternal) && (
                                                    <button 
                                                        onClick={handleSignBranchMemo}
                                                        className="px-6 py-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black rounded-xl shadow-lg shadow-cyan-500/30 transition-all flex items-center gap-2"
                                                    >
                                                        <PenTool className="w-5 h-5"/> تدقيق ومصادقة مسؤول الشعبة وتوقيعه (رفع لمدير القسم والإدارة)
                                                    </button>
                                                )}

                                                {/* توقيع ومصادقة مدير القسم: بعد توقيع مسؤول الشعبة أو للكتب الصادرة المرفوعة للمدير */}
                                                {!viewMail.managerSignature && canSignDirector && (viewMail.stage === 'awaiting_manager_signature' || viewMail.isExternal || viewMail.requiresManagerSignature) && (
                                                    <button 
                                                        onClick={handleSignOutgoingDirector}
                                                        className="px-6 py-3 bg-gradient-to-r from-amber-500 to-yellow-600 hover:from-amber-400 hover:to-yellow-500 text-slate-950 font-black rounded-xl shadow-lg shadow-amber-500/30 transition-all flex items-center gap-2"
                                                    >
                                                        <PenTool className="w-5 h-5"/> مصادقة وتوقيع مدير القسم / الوكيل (إحالة لوحدة الصادر بالإدارة)
                                                    </button>
                                                )}
                                            </div>

                                            {/* Official Director Signature Stamp */}
                                            {viewMail.managerSignature && (
                                                <div className="bg-amber-500/10 p-5 rounded-2xl border border-amber-500/30 flex flex-col sm:flex-row items-center justify-between gap-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-500">
                                                            <PenTool className="w-6 h-6" />
                                                        </div>
                                                        <div>
                                                            <p className="text-xs font-black text-amber-600 dark:text-amber-400">مصادقة وتوقيع الإدارة العليا (معتمد رسمياً)</p>
                                                            <p className="text-base font-black text-slate-900 dark:text-white mt-0.5">{viewMail.managerSignature.name}</p>
                                                            <p className="text-xs font-bold text-slate-500">{viewMail.managerSignature.role || 'مدير قسم التنسيق والمتابعة المركزي'}</p>
                                                        </div>
                                                    </div>
                                                    {viewMail.managerSignature.signatureImage ? (
                                                        <OfficialSignatureStamp
                                                            signatureImage={viewMail.managerSignature.signatureImage}
                                                            signerName={viewMail.managerSignature.name}
                                                            signerTitle={viewMail.managerSignature.role || 'مدير قسم التنسيق والمتابعة المركزي'}
                                                            timestamp={viewMail.managerSignature.timestamp}
                                                            compact
                                                        />
                                                    ) : (
                                                        <div className="inline-block p-3 bg-white dark:bg-slate-800 rounded-xl border border-amber-500/40 shadow-sm text-center">
                                                            <div className="text-[10px] font-black text-amber-600 dark:text-amber-400">الختم الرقمي المصدق</div>
                                                            <p className="text-[10px] text-slate-400 mt-1 font-mono" dir="ltr">
                                                                {new Date(viewMail.managerSignature.timestamp).toLocaleString('ar-IQ')}
                                                            </p>
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {/* Official Outgoing Unit Issuance Stamp */}
                                            {(viewMail.isIssued || viewMail.outgoingUnitStamp) && (
                                                <div className="bg-emerald-500/10 p-5 rounded-2xl border border-emerald-500/30 flex flex-col sm:flex-row items-center justify-between gap-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-500">
                                                            <CheckCircle className="w-6 h-6" />
                                                        </div>
                                                        <div>
                                                            <p className="text-xs font-black text-emerald-600 dark:text-emerald-400">توثيق وحدة الصادر المركزية (شعبة الإدارة والحاسبة)</p>
                                                            <p className="text-base font-black text-slate-900 dark:text-white mt-0.5">رقم الصادر الرسمي: <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">{viewMail.number}</span></p>
                                                            <p className="text-xs font-bold text-slate-500">
                                                                تاريخ الإصدار: {viewMail.date} {viewMail.dispatchMethod ? `| طريقة الإرسال: ${viewMail.dispatchMethod}` : ''}
                                                            </p>
                                                            {viewMail.issuanceNotes && (
                                                                <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-1">
                                                                    ملاحظات الصادر: {viewMail.issuanceNotes}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="inline-block p-3 bg-white dark:bg-slate-800 rounded-xl border border-emerald-500/40 shadow-sm text-center">
                                                        <div className="text-[10px] font-black text-emerald-600 dark:text-emerald-400">ختم الصادر الرسمي</div>
                                                        <p className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-0.5">{viewMail.issuedBy || 'مسؤول وحدة الصادر'}</p>
                                                        <p className="text-[10px] text-slate-400 mt-1 font-mono" dir="ltr">
                                                            {viewMail.issuedAt ? new Date(viewMail.issuedAt).toLocaleString('ar-IQ') : ''}
                                                        </p>
                                                    </div>
                                                </div>
                                            )}

                                            {/* Outgoing Unit Issuance Action Prompt (لشعبة الإدارة عند وجود كتاب موقع وجاهز للتصدير) */}
                                            {isCentralOutgoingUnit && !viewMail.isIssued && (viewMail.managerSignature || viewMail.stage === 'ready_for_outgoing_issuance' || viewMail.status?.includes('محال لوحدة الصادر')) && (
                                                <div className="bg-emerald-50 dark:bg-emerald-950/20 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800/40 flex items-center justify-between gap-4">
                                                    <div>
                                                        <p className="text-sm font-black text-emerald-700 dark:text-emerald-300">الكتاب مصادق وموقع من الإدارة العليا</p>
                                                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">جاهز لمنح رقم الصادر وتصديره رسمياً من قبل وحدة الصادر.</p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setShowIssueModal(true);
                                                            handleOpenIssueModal(viewMail);
                                                        }}
                                                        className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm rounded-xl shadow-lg shadow-emerald-600/30 transition-all flex items-center gap-2 flex-shrink-0"
                                                    >
                                                        <CheckCircle className="w-4 h-4"/> منح رقم الصادر وتصدير رسمي
                                                    </button>
                                                </div>
                                            )}

                                            {/* Prepared By Signature Stamp (توقيع الموظف مُعد الكتاب الصادر) */}
                                            {viewMail.preparedBySignature?.signatureImage && (
                                                <div className="bg-slate-100 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-3">
                                                    <div>
                                                        <p className="text-xs font-black text-slate-600 dark:text-slate-300">توقيع مُعد الكتاب الصادر</p>
                                                        <p className="text-sm font-black text-slate-900 dark:text-white mt-0.5">{viewMail.preparedBySignature.name}</p>
                                                        <p className="text-xs font-bold text-slate-500">{viewMail.preparedBySignature.title}</p>
                                                    </div>
                                                    <OfficialSignatureStamp
                                                        signatureImage={viewMail.preparedBySignature.signatureImage}
                                                        signerName={viewMail.preparedBySignature.name}
                                                        signerTitle={viewMail.preparedBySignature.title}
                                                        timestamp={viewMail.preparedBySignature.timestamp}
                                                        compact
                                                    />
                                                </div>
                                            )}

                                            {/* Branch Head Signature Stamp */}
                                            {viewMail.branchHeadSignature && (
                                                <div className="bg-cyan-500/10 p-5 rounded-2xl border border-cyan-500/30 flex flex-col sm:flex-row items-center justify-between gap-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-12 h-12 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-500">
                                                            <CheckCircle className="w-6 h-6" />
                                                        </div>
                                                        <div>
                                                            <p className="text-xs font-black text-cyan-600 dark:text-cyan-400">توقيع ومصادقة مسؤول الشعبة</p>
                                                            <p className="text-base font-black text-slate-900 dark:text-white mt-0.5">{viewMail.branchHeadSignature.name}</p>
                                                            <p className="text-xs font-bold text-slate-500">{viewMail.branchHeadSignature.role}</p>
                                                        </div>
                                                    </div>
                                                    {viewMail.branchHeadSignature.signatureImage ? (
                                                        <OfficialSignatureStamp
                                                            signatureImage={viewMail.branchHeadSignature.signatureImage}
                                                            signerName={viewMail.branchHeadSignature.name}
                                                            signerTitle={viewMail.branchHeadSignature.role}
                                                            timestamp={viewMail.branchHeadSignature.timestamp}
                                                            compact
                                                        />
                                                    ) : (
                                                        <div className="inline-block p-3 bg-white dark:bg-slate-800 rounded-xl border border-cyan-500/40 shadow-sm text-center">
                                                            <div className="text-[10px] font-black text-cyan-600 dark:text-cyan-400">مذكرة شعبة معتمدة</div>
                                                            <p className="text-[10px] text-slate-400 mt-1 font-mono" dir="ltr">
                                                                {new Date(viewMail.branchHeadSignature.timestamp).toLocaleString('ar-IQ')}
                                                            </p>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })()}

                                {viewMail.attachment && (
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                                                <FileText className="w-4 h-4 text-indigo-500" />
                                                <span>مرفق الكتاب الرسمي:</span>
                                            </h4>
                                            {(mode === 'incoming' || viewMail.type === 'وارد') && (
                                                <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 px-2 py-0.5 rounded-lg flex items-center gap-1">
                                                    <Stamp className="w-3 h-3" />
                                                    <span>مطبوع عليه ختم الوارد الرسمي</span>
                                                </span>
                                            )}
                                        </div>
                                        <DocumentZoomViewer 
                                            src={viewMail.attachment} 
                                            alt={`مرفق كتاب ${viewMail.number || ''}`}
                                            filename={`كتاب_${viewMail.number || 'رسمي'}`}
                                            stamp={mode === 'incoming' || viewMail.type === 'وارد' ? {
                                                type: 'incoming',
                                                number: String(viewMail.incomingNumber || viewMail.incomingStamp?.incomingNumber || viewMail.number || ''),
                                                date: String(viewMail.incomingDate || viewMail.incomingStamp?.incomingDate || viewMail.date || ''),
                                                time: viewMail.incomingTime || viewMail.incomingStamp?.incomingTime || '',
                                                party: viewMail.party
                                            } : (viewMail.isIssued ? {
                                                type: 'outgoing',
                                                number: String(viewMail.number || ''),
                                                date: String(viewMail.date || ''),
                                                party: viewMail.party
                                            } : undefined)}
                                        />
                                    </div>
                                )}

                                {/* عرض كتاب الرد / الإجراء المتخذ المرفق إن وجد */}
                                {(viewMail.lastCompletionAttachment || viewMail.completionAttachment || (Array.isArray(viewMail.forwardedTo) && viewMail.forwardedTo.some((f: any) => f?.completionAttachment))) && (
                                    <div className="space-y-2 mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
                                        <div className="flex items-center justify-between">
                                            <h4 className="text-sm font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                                                <CheckCircle className="w-4 h-4" />
                                                <span>كتاب الرد / أوليات الإنجاز المتخذة (سكنر):</span>
                                            </h4>
                                            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-lg flex items-center gap-1">
                                                <Stamp className="w-3 h-3" />
                                                <span>مرفق الإجراء المنفذ</span>
                                            </span>
                                        </div>
                                        <DocumentZoomViewer 
                                            src={viewMail.lastCompletionAttachment || viewMail.completionAttachment || (Array.isArray(viewMail.forwardedTo) ? viewMail.forwardedTo.find((f: any) => f?.completionAttachment)?.completionAttachment : '')} 
                                            alt={`كتاب الرد - ${viewMail.number || ''}`}
                                            filename={`كتاب_رد_${viewMail.number || 'منجز'}`}
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {showIncomingMailForm && (
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 font-sans" dir="rtl">
                        <div className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_20px_50px_rgb(0,0,0,0.5)] w-full max-w-2xl overflow-hidden border border-slate-300/60 dark:border-slate-700 flex flex-col max-h-[92vh]">
                            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40 shrink-0">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center text-white shadow-md shadow-indigo-600/30">
                                        <Mail className="w-5 h-5"/>
                                    </div>
                                    <div>
                                        <h3 className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
                                            تسجيل بريد وارد جديد
                                        </h3>
                                        <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                                            قسم التنسيق والمتابعة المركزي • وحدة الوارد
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button type="button" onClick={() => setShowIncomingMailForm(false)} className="text-slate-500 hover:text-rose-400 p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all"><X className="w-5 h-5" /></button>
                                </div>
                            </div>
                            
                            <form onSubmit={handleAddIncomingMail} className="p-6 space-y-5 overflow-y-auto custom-scrollbar flex-1">
                                {/* ── القسم الأول: بيانات قيد وارد قسم التنسيق والمتابعة المركزي ── */}
                                <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-500/10 via-purple-500/5 to-indigo-500/10 border-2 border-indigo-500/30 dark:border-indigo-500/40 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <Stamp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                                            <span className="text-xs font-black text-indigo-800 dark:text-indigo-300">
                                                قيد وتسجيل الوارد المركزي (وحدة الوارد)
                                            </span>
                                        </div>
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                                            سيتم طباعة الختم تلقائياً على الكتاب
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div>
                                            <div className="flex items-center justify-between mb-1">
                                                <label className="text-xs font-black text-slate-700 dark:text-slate-300">رقم الوارد *</label>
                                                <span className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400 font-mono">تسلسلي رسمي</span>
                                            </div>
                                            <input 
                                                required
                                                type="text" 
                                                value={incomingMailData.incomingNumber} 
                                                onChange={e => setIncomingMailData({...incomingMailData, incomingNumber: e.target.value})} 
                                                className="w-full h-11 rounded-xl border-2 border-indigo-400 dark:border-indigo-600 bg-white dark:bg-slate-800 px-3 text-base font-black font-mono text-indigo-700 dark:text-indigo-300 focus:outline-none focus:border-indigo-500 shadow-sm" 
                                                placeholder="رقم الوارد..."
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">تاريخ تسجيل الوارد *</label>
                                            <input 
                                                required
                                                type="date" 
                                                value={incomingMailData.incomingDate} 
                                                onChange={e => setIncomingMailData({...incomingMailData, incomingDate: e.target.value})} 
                                                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 font-mono" 
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">وقت التسجيل</label>
                                            <input 
                                                type="text" 
                                                value={incomingMailData.incomingTime} 
                                                onChange={e => setIncomingMailData({...incomingMailData, incomingTime: e.target.value})} 
                                                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 font-mono" 
                                                placeholder="مثال: 10:30 ص"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* ── القسم الثاني: بيانات الكتاب الوارد الأصلي القادم ── */}
                                <div className="space-y-4 pt-1">
                                    <div className="flex items-center gap-2 pb-1 border-b border-slate-200 dark:border-slate-700/60">
                                        <FileText className="w-4 h-4 text-slate-500" />
                                        <h4 className="text-xs font-black text-slate-700 dark:text-slate-300">بيانات الكتاب الأصلي القادم</h4>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                                            الجهة الوارد منها الكتاب *
                                        </label>
                                        <PartyAutocompleteInput
                                            id="branch-incoming-party"
                                            required
                                            value={incomingMailData.party}
                                            onChange={(val) => setIncomingMailData({...incomingMailData, party: val})}
                                            placeholder="اختر أو ابحث عن الجهة الوارد منها (فروع الشركة، هيآت، وزارات...)"
                                        />
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">رقم الكتاب الأصلي *</label>
                                            <input 
                                                required
                                                type="text" 
                                                value={incomingMailData.number} 
                                                onChange={e => setIncomingMailData({...incomingMailData, number: e.target.value})} 
                                                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 font-mono" 
                                                placeholder="مثال: 2699 / 1062" 
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">تاريخ الكتاب الأصلي *</label>
                                            <input 
                                                required
                                                type="date" 
                                                value={incomingMailData.date} 
                                                onChange={e => setIncomingMailData({...incomingMailData, date: e.target.value})} 
                                                className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 font-mono" 
                                            />
                                        </div>
                                    </div>
                                    
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">موضوع الكتاب *</label>
                                        <input 
                                            required 
                                            type="text" 
                                            value={incomingMailData.subject} 
                                            onChange={e => setIncomingMailData({...incomingMailData, subject: e.target.value})} 
                                            className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500" 
                                            placeholder="مثال: تزويدنا بالموقف اليومي لحركة الحوضيات..." 
                                        />
                                    </div>

                                    {isLogisticsDept && !hideArchiveExplorer && (
                                        <div>
                                            <label className="block text-xs font-bold text-amber-600 dark:text-amber-400 mb-1.5">اسم رئيس اللجنة (إن وجد)</label>
                                            <input 
                                                type="text" 
                                                value={incomingMailData.committeeChair} 
                                                onChange={e => setIncomingMailData({...incomingMailData, committeeChair: e.target.value})} 
                                                className="w-full h-11 rounded-xl border border-amber-400/50 dark:border-amber-500/40 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500" 
                                                placeholder="مثال: رئيس لجنة / ..." 
                                            />
                                        </div>
                                    )}

                                    <div className="mt-3">
                                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">المرفقات (السكنر / صورة الكتاب)</label>
                                        <div className="flex gap-3">
                                            <button type="button" onClick={handleScanner} className="flex-1 h-11 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:hover:bg-indigo-900/50 dark:text-indigo-300 rounded-xl font-black text-xs flex justify-center items-center gap-2 border border-indigo-200 dark:border-indigo-800 transition-colors">
                                                <Printer className="w-4 h-4"/> سحب من السكنر
                                            </button>
                                            <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept="image/*,.pdf" className="hidden" />
                                            <button type="button" onClick={() => fileInputRef.current?.click()} className="flex-1 h-11 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 rounded-xl font-black text-xs flex justify-center items-center gap-2 border border-slate-200 dark:border-slate-700 transition-colors">
                                                إرفاق ملف يدوياً
                                            </button>
                                        </div>
                                        {attachment && (
                                            <div className="mt-3 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-3">
                                                <button
                                                    type="button"
                                                    onClick={() => setPreviewAttachmentZoom(true)}
                                                    title="اضغط للاستعراض المكبّر"
                                                    className="w-16 h-22 shrink-0 rounded-xl overflow-hidden border-2 border-emerald-500/40 bg-white dark:bg-slate-950 flex items-center justify-center hover:scale-105 transition-transform"
                                                >
                                                    {isPdfAttachment(attachment) ? (
                                                        <FileText className="w-7 h-7 text-emerald-600" />
                                                    ) : (
                                                        // eslint-disable-next-line @next/next/no-img-element
                                                        <img src={attachment} alt="معاينة الكتاب" className="w-full h-full object-cover" />
                                                    )}
                                                </button>
                                                <div className="flex-1 min-w-0 space-y-1">
                                                    <div className="text-xs font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                                                        <CheckCircle className="w-4 h-4 shrink-0" />
                                                        <span className="truncate">{ocrBusy ? 'جاري قراءة الكتاب وتعبئة الحقول...' : (ocrStatus || 'تم ضغط وإرفاق المستند بنجاح (جاهز للختم الإلكتروني)')}</span>
                                                    </div>
                                                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                                        الحجم بعد الضغط: {Math.max(1, Math.round((attachment.length * 0.75) / 1024))} KB
                                                    </div>
                                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => setPreviewAttachmentZoom(true)}
                                                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black inline-flex items-center gap-1"
                                                        >
                                                            <Eye className="w-3.5 h-3.5" /> معاينة مكبّرة
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={ocrBusy}
                                                            onClick={() => void runAutoReadLetter(attachment)}
                                                            className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-black disabled:opacity-50"
                                                        >
                                                            {ocrBusy ? 'جاري القراءة...' : 'قراءة وتعبئة الحقول'}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => { setAttachment(null); setOcrStatus(''); }}
                                                            className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 text-[11px] font-black inline-flex items-center gap-1"
                                                        >
                                                            <Trash2 className="w-3 h-3" /> حذف
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700 mt-4 shrink-0">
                                    <button type="button" onClick={() => setShowIncomingMailForm(false)} className="px-5 py-2.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-bold transition-colors text-sm">إلغاء</button>
                                    <button type="submit" className="px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-black rounded-xl shadow-lg shadow-indigo-600/30 transition-all flex items-center gap-2 text-sm">
                                        <Stamp className="w-4 h-4"/> تسجيل واعتماد الوارد الرسمي
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </AnimatePresence>

            {/* ── Fullscreen Zoom Preview for Newly Scanned Attachment ── */}
            {previewAttachmentZoom && attachment && (
                <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/85 p-4" dir="rtl" onClick={() => setPreviewAttachmentZoom(false)}>
                    <div className="relative w-full max-w-4xl max-h-[92vh] bg-white dark:bg-slate-900 rounded-3xl overflow-hidden shadow-2xl flex flex-col" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between px-5 py-3 bg-emerald-700 text-white">
                            <span className="font-black text-sm">معاينة الكتاب الممسوح</span>
                            <button type="button" onClick={() => setPreviewAttachmentZoom(false)} className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-auto p-4 bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
                            {isPdfAttachment(attachment) ? (
                                <iframe src={attachment} title="معاينة PDF" className="w-full h-[78vh] rounded-xl border-0" />
                            ) : (
                                <DocumentZoomViewer src={attachment} alt="معاينة الكتاب الممسوح" />
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ── Outgoing Issuance Modal (وحدة الصادر بشعبة الإدارة والحاسبة) ── */}
            <AnimatePresence>
                {showIssueModal && issueMailTarget && (
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 font-sans" dir="rtl">
                        <div className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_20px_50px_rgb(0,0,0,0.5)] w-full max-w-lg overflow-hidden border border-slate-300/60 dark:border-slate-700">
                            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40">
                                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                                    <Send className="w-5 h-5 text-emerald-500" />
                                    منح رقم الصادر وتصدير الكتاب رسمياً
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => setShowIssueModal(false)}
                                    className="text-slate-500 hover:text-rose-400 p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <form onSubmit={handleIssueOfficialOutgoing} className="p-6 space-y-4">
                                <div className="bg-emerald-500/10 p-3.5 rounded-2xl border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-300 font-bold">
                                    <div className="font-black text-sm mb-1">موضوع الكتاب: {issueMailTarget.subject}</div>
                                    <div className="text-slate-600 dark:text-slate-400">
                                        الشعبة المصدر: {issueMailTarget.sourceDepartment || 'شعبة في القسم'}
                                        {issueMailTarget.originMailNumber && ` | إجابة على كتاب الوارد: ${issueMailTarget.originMailNumber}`}
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">رقم الصادر الرسمي *</label>
                                        <input
                                            required
                                            type="text"
                                            value={issueNumber}
                                            onChange={e => setIssueNumber(e.target.value)}
                                            placeholder="مثال: 582"
                                            className="w-full h-11 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 px-3 text-sm font-black text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 font-mono"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">تاريخ الصادر *</label>
                                        <input
                                            required
                                            type="date"
                                            value={issueDate}
                                            onChange={e => setIssueDate(e.target.value)}
                                            className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">الجهة الصادر إليها (إلى) *</label>
                                    <PartyAutocompleteInput
                                        id="issue-party-input"
                                        required
                                        value={issueParty}
                                        onChange={val => setIssueParty(val)}
                                        placeholder="مثال: وزارة النفط / مكتب السيد الوزير"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">طريقة الإرسال</label>
                                    <select
                                        value={issueDispatchMethod}
                                        onChange={e => setIssueDispatchMethod(e.target.value)}
                                        className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 appearance-none"
                                    >
                                        <option value="بريد رسمي">بريد رسمي (معتمد)</option>
                                        <option value="تسليم باليد">تسليم باليد (ذمة)</option>
                                        <option value="إلكتروني">إلكتروني (المنظومة)</option>
                                        <option value="بريد سريع">بريد سريع</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">ملاحظات الإصدار (اختياري)</label>
                                    <textarea
                                        value={issueNotes}
                                        onChange={e => setIssueNotes(e.target.value)}
                                        rows={2}
                                        placeholder="أي ملاحظات حول المرفقات أو الأوليات..."
                                        className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 p-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 resize-none"
                                    />
                                </div>

                                <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700 mt-4">
                                    <button
                                        type="button"
                                        onClick={() => setShowIssueModal(false)}
                                        className="px-4 py-2.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-bold transition-colors text-xs"
                                    >
                                        إلغاء
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={issuing}
                                        className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl shadow-lg shadow-emerald-500/30 transition-all flex items-center gap-2 text-xs disabled:opacity-50"
                                    >
                                        <CheckCircle className="w-4 h-4" />
                                        {issuing ? 'جاري الإصدار والأرشفة...' : 'تأكيد منح الرقم وتصدير الكتاب رسمياً'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </AnimatePresence>
            </>,
            document.body
            )}


            {/* مودال المحرر والمخاطبات الرسمية المعتمدة بنموذج Word كود IMS/04/F2 */}
            <OfficialDocumentModal
                isOpen={showOfficialDocModal || !!editingOfficialDoc}
                onClose={() => {
                    setShowOfficialDocModal(false);
                    setEditingOfficialDoc(null);
                }}
                defaultDepartment={departmentName}
                initialDocType={departmentName === 'مكتب مدير القسم' || departmentName === 'الإدارة والحاسبة' ? 'dept_memo' : 'div_memo'}
                initialData={editingOfficialDoc}
                onSaveToSystem={handleSaveOfficialDoc}
                theme="dark"
            />
        </div>
    );
}
