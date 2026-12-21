"use client";

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import { auth, db, storage } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, where, deleteDoc, doc, getDoc, getDocs, updateDoc, setDoc, limit, FieldPath } from 'firebase/firestore';
import { describeFirestoreError } from '@/lib/qualityRoster';
import { ref as storageRef, uploadBytes, uploadString, getDownloadURL } from 'firebase/storage';
import { updatePassword, updateProfile } from 'firebase/auth';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { BookOpen, ClipboardList, Users, Send, GraduationCap, TrendingUp, Plane, Calendar, Clock, Plus, Trash2, ArrowRight, CheckCircle, Briefcase, X, Lightbulb, Key, UserCircle, UploadCloud, Lock, Check, Award, CheckCircle2, ShieldCheck, Building2, HelpCircle, Paperclip, FileText, Eye, Download, AlertCircle, Activity, Filter, FileSpreadsheet, PenTool, LogIn, LogOut, Camera, Printer } from 'lucide-react';
import BasicModal from './BasicModal';
import HomeCard from './HomeCard';
import EmployeeForwardedMailTab from './EmployeeForwardedMailTab';
import UnifiedAttendanceBoard from './UnifiedAttendanceBoard';
import { OfficialSignatureButton } from './OfficialSignatureManager';
import { compressAvatarFile, compressDocumentScan } from '@/lib/imageCompression';
import { normalizeDepartmentName, getOfficialDivisionHead } from '@/lib/departments';
import { openSystemHelp } from '@/lib/systemGuides';
import { logActivity, listenUnifiedActivityLogs, formatLogStamp } from '@/lib/activityLog';
import { readStaffCache, writeStaffCache, readStaffOverridesCache, writeStaffOverridesCache, buildQualityStaffRoster, listenQualityStaffRoster, isStaffContract } from '@/lib/qualityRoster';
import { isNameMatch } from '@/lib/syncEngine';
import { STAFF_DATA } from '@/lib/staffData';
import { printOfficialLeaveForm, getArabicDayName, formatLeaveDateArabic } from '@/lib/officialDocumentTemplates';
import { normalizeArabicText } from '@/lib/morningStatus';
import {
    BUILTIN_OFFICIAL_FORMS,
    OFFICIAL_HR_DATA_FIELDS,
    OFFICIAL_HR_DATA_FORM_ID,
    OFFICIAL_HIGHER_DEGREES_FORM_ID,
    OFFICIAL_HIGHER_DEGREES_FIELDS,
    isHigherDegreeMasterOrAbove,
    SmartFormField,
    prefillDynamicFormValues,
    getMissingDynamicFormFields,
    preferRosterName,
    formatIraqDateDisplay,
    areSameEmployeeNames,
    normalizeArabicPersonName,
} from '@/lib/officialHrForms';
import { columnKeyFromHeader, computeService, normHeader, SELF_FILL_FIELDS } from '@/lib/staffSheet';

const compressImage = async (file: File): Promise<string> => {
    return compressAvatarFile(file);
};

export default function EmployeeProfileTabs({ employeeId, isAdmin, onBack }: { employeeId: string, isAdmin: boolean, onBack?: () => void }) {
    const { user, profile } = useAuth() as any;
    const router = useRouter();
    const searchParams = useSearchParams();
    const urlTab = searchParams.get('tab');
    const [activeTab, setActiveTab] = useState(urlTab || 'home');
    const [records, setRecords] = useState<any[]>([]);
    const [staffCommittees, setStaffCommittees] = useState<any[]>([]);
    const [showAddModal, setShowAddModal] = useState(false);

    // Leave form specific states matching IMG_6566.HEIC
    const [leaveStartDate, setLeaveStartDate] = useState('');
    const [leaveEndDate, setLeaveEndDate] = useState('');
    const [leaveDaysCount, setLeaveDaysCount] = useState('1');
    const [leaveCircumstances, setLeaveCircumstances] = useState<'عائلية' | 'خاصة' | 'عائلية / خاصة'>('عائلية');
    const [leaveAlternateEmp, setLeaveAlternateEmp] = useState('');

    const handleLeaveStartDateChange = (val: string) => {
        setLeaveStartDate(val);
        if (!leaveEndDate || leaveEndDate < val) {
            setLeaveEndDate(val);
            setLeaveDaysCount('1');
        } else {
            try {
                const diffTime = Math.abs(new Date(leaveEndDate).getTime() - new Date(val).getTime());
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
                setLeaveDaysCount(String(Math.max(1, diffDays)));
            } catch {}
        }
    };

    const handleLeaveEndDateChange = (val: string) => {
        setLeaveEndDate(val);
        if (leaveStartDate && val >= leaveStartDate) {
            try {
                const diffTime = Math.abs(new Date(val).getTime() - new Date(leaveStartDate).getTime());
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
                setLeaveDaysCount(String(Math.max(1, diffDays)));
            } catch {}
        }
    };

    // Suggestion attachment states
    const [suggestionAttachment, setSuggestionAttachment] = useState<string | null>(null);
    const [suggestionAttachmentName, setSuggestionAttachmentName] = useState<string>('');
    const [suggestionAttachmentType, setSuggestionAttachmentType] = useState<'image' | 'pdf'>('image');
    const [suggestionFileUploading, setSuggestionFileUploading] = useState(false);
    const [viewingAttachment, setViewingAttachment] = useState<{ url: string; title: string; name?: string; type?: string } | null>(null);
    const suggestionFileInputRef = useRef<HTMLInputElement>(null);

    // Password change states
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [passwordLoading, setPasswordLoading] = useState(false);

    // Profile photo change states
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [photoPreview, setPhotoPreview] = useState<string | null>(null);
    const [photoLoading, setPhotoLoading] = useState(false);

    const [employeeUserData, setEmployeeUserData] = useState<any>(null);
    const [staffSheetRow, setStaffSheetRow] = useState<any>(() => {
        if (typeof window !== 'undefined' && employeeId) {
            try {
                const cached = localStorage.getItem(`opdc_staff_sheet_row_v1_${employeeId}`);
                if (cached) {
                    const parsed = JSON.parse(cached);
                    if (parsed && typeof parsed === 'object') return parsed;
                }
            } catch {}
        }
        return null;
    });
    const [staffSheetLoaded, setStaffSheetLoaded] = useState(false);
    const staffSheetRowRef = useRef<any>(null);
    staffSheetRowRef.current = staffSheetRow;
    const [staffSensitive, setStaffSensitive] = useState<Record<string, any>>(() => {
        if (typeof window !== 'undefined' && employeeId) {
            try {
                const cached = localStorage.getItem(`opdc_staff_sensitive_${employeeId}`);
                if (cached) {
                    const parsed = JSON.parse(cached);
                    if (parsed && typeof parsed === 'object') return parsed;
                }
            } catch {}
        }
        return {};
    });
    const [showStaffSheetCard, setShowStaffSheetCard] = useState<boolean>(true);
    // إكمال الموظف لنواقص بياناته بنفسه (مع كاش محلي فوري يمنع رجوع الحقول لناقص أثناء مزامنة الملاك)
    const [selfFillOpen, setSelfFillOpen] = useState(false);
    const [selfFillVals, setSelfFillVals] = useState<Record<string, string>>({});
    const [selfFillSaving, setSelfFillSaving] = useState(false);
    const localSelfFillSheetRef = useRef<Record<string, string>>({});
    useEffect(() => {
        if (typeof window === 'undefined' || !employeeId) return;
        try {
            const raw = localStorage.getItem(`opdc_staff_selffill_sheet_${employeeId}`);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') localSelfFillSheetRef.current = parsed;
            }
        } catch {}
    }, [employeeId]);

    useEffect(() => {
        if (!employeeId) return;

        // جدول الملاك في وحدة الجودة هو المصدر الرسمي الحصري لاسم الموظف وبياناته الوظيفية (لا تغلبه وثيقة users_login)
        const applyRosterPriority = (base: any, rosterRow: any) => {
            if (!rosterRow) return base || {};
            const out: any = { ...(base || {}), ...rosterRow };
            // نحافظ فقط على الحقول التقنية للحساب من base (مثل photoURL/email/role/uid) إن لم تكن في جدول الملاك
            if (base?.photoURL && !rosterRow.photoURL) out.photoURL = base.photoURL;
            if (base?.email && !rosterRow.email) out.email = base.email;
            if (base?.role && !rosterRow.role) out.role = base.role;
            if (base?.uid && !rosterRow.uid) out.uid = base.uid;
            if (base?.username && !rosterRow.username) out.username = base.username;
            // الحقول الرسمية من جدول الملاك دائماً تغلب
            const officialFields = ['name', 'department', 'unit', 'position', 'jobTitle', 'education', 'grade', 'employmentType', 'employmentStatus', 'fingerprintNumber', 'hireDate', 'employeeNumber', 'unifiedJobNumber'];
            officialFields.forEach((k) => {
                const v = rosterRow[k];
                if (v !== undefined && v !== null && String(v).trim() !== '') out[k] = v;
            });
            // دمج خريطة sheet بدلاً من استبدالها حتى لا تضيع أي حقول أكملها الموظف للتو
            const mergedSheet: Record<string, any> = {
                ...(base?.sheet && typeof base.sheet === 'object' ? base.sheet : {}),
                ...(rosterRow.sheet && typeof rosterRow.sheet === 'object' ? rosterRow.sheet : {}),
                ...(localSelfFillSheetRef.current || {}),
            };
            out.sheet = mergedSheet;
            if (rosterRow.sheetDocId || base?.sheetDocId) out.sheetDocId = rosterRow.sheetDocId || base?.sheetDocId;
            out.hrFile = rosterRow.hrFile || base?.hrFile;
            out.hrForm = rosterRow.hrForm || base?.hrForm;
            return out;
        };

        const findInRoster = (rosterList: any[], nameHint?: string) => {
            if (!Array.isArray(rosterList) || rosterList.length === 0) return null;
            // اسم الدخول بالنقطة أو الشرطة السفلية نفس الحساب (tariq.naji = tariq_naji)
            const idKey = (x: any) => String(x || '').trim().toLowerCase().replace(/\./g, '_');
            const wantedIds = new Set(
                [employeeId, profile?.uid, profile?.officialId, profile?.username, user?.uid]
                    .map(idKey)
                    .filter(Boolean)
            );
            const byId = rosterList.find((s: any) => {
                if (!s || s.isDeleted === true) return false;
                const sIds = [s.id, s.firestoreDocId, s.uid, s.userUid, s.officialId, s.username]
                    .map(idKey)
                    .filter(Boolean);
                return sIds.some((id) => wantedIds.has(id));
            });
            if (byId) return byId;
            const candidateNames = [nameHint, profile?.name, user?.displayName]
                .map((x) => String(x || '').trim())
                .filter(Boolean);
            if (candidateNames.length === 0) return null;
            // بالاسم: المطابق تماماً أولاً، وإلا المطابقة التقريبية بشرط أن يكون مرشحاً واحداً فقط
            // (حتى لا تُسحب بيانات موظف آخر يشبهه اسماً إلى ملفه واستماراته)
            const live = rosterList.filter((s: any) => s && s.isDeleted !== true && s.name);
            const exact = live.filter((s: any) => candidateNames.some((cn) => areSameEmployeeNames(s.name, cn) && normalizeArabicPersonName(s.name) === normalizeArabicPersonName(cn)));
            if (exact.length === 1) return exact[0];
            const fuzzy = live.filter((s: any) => candidateNames.some((cn) => isNameMatch(s.name, cn)));
            return fuzzy.length === 1 ? fuzzy[0] : null;
        };

        // 1. استرجاع فوري من جدول الملاك الرسمي الموحّد (buildQualityStaffRoster)
        const canonicalInitial = buildQualityStaffRoster(readStaffCache());
        const foundInCache = findInRoster(canonicalInitial);
        if (foundInCache) {
            staffSheetRowRef.current = foundInCache;
            setStaffSheetRow(foundInCache);
            setEmployeeUserData((prev: any) => applyRosterPriority(prev, foundInCache));
        } else {
            const foundInOfficial = STAFF_DATA.find((s: any) =>
                s.id === employeeId ||
                (s.name && (isNameMatch(s.name, profile?.name || '') || isNameMatch(s.name, user?.displayName || '')))
            );
            if (foundInOfficial) {
                setEmployeeUserData((prev: any) => ({ ...foundInOfficial, ...(prev || {}) }));
            }
        }

        // 1-ب. استماع لحظي حي لجدول الملاك في وحدة الجودة: أي تعديل على اسم الموظف أو بياناته ينعكس فوراً في ملفه الشخصي
        const unsubRoster = listenQualityStaffRoster((canonicalRoster) => {
            const liveHit = findInRoster(canonicalRoster, staffSheetRowRef.current?.name);
            if (liveHit) {
                staffSheetRowRef.current = liveHit;
                setStaffSheetRow((prev: any) => applyRosterPriority(prev, liveHit));
                setEmployeeUserData((prev: any) => applyRosterPriority(prev, liveHit));
            }
        });

        // 2. مزامنة حية من Firestore users_login (بدون السماح لها بتجاوز الاسم أو البيانات الرسمية من جدول الملاك)
        const unsub = onSnapshot(doc(db, 'users_login', employeeId), (snap) => {
            if (snap.exists()) {
                const loginData = snap.data();
                setEmployeeUserData((prev: any) => {
                    const merged = { ...(prev || {}), ...loginData };
                    return staffSheetRowRef.current ? applyRosterPriority(merged, staffSheetRowRef.current) : merged;
                });
            }
        });

        // 3. جلب صف الموظف الكامل من جدول الملاك في وحدة الجودة (من الخادم + مباشرة من Firestore كاحتياط فوري)
        let alive = true;
        const normN = (v: any) => String(v ?? '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ًٌٍَُِّْـ]/g, '').replace(/\s+/g, ' ').trim();
        const targetNameRaw = String(foundInCache?.name || profile?.name || user?.displayName || '').trim();
        const targetNameNorm = normN(targetNameRaw);

        const loadSensitiveDirect = async (rowHint?: any) => {
            const cands = Array.from(new Set([
                rowHint?.sheetDocId,
                rowHint?.id,
                rowHint?.firestoreDocId,
                rowHint?.officialId,
                foundInCache?.sheetDocId,
                foundInCache?.id,
                foundInCache?.firestoreDocId,
                foundInCache?.officialId,
                profile?.officialId,
                employeeId,
            ].map((x) => String(x || '').trim()).filter(Boolean)));
            const mergedSens: Record<string, any> = {};
            for (const sid of cands) {
                try {
                    const sSnap = await getDoc(doc(db, 'staff_sensitive', sid));
                    if (sSnap.exists() && sSnap.data()?.values) {
                        Object.entries(sSnap.data()!.values || {}).forEach(([k, v]) => {
                            if (v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '#NULL!') {
                                mergedSens[k] = v;
                            }
                        });
                    }
                } catch {}
            }
            if (Object.keys(mergedSens).length === 0) {
                const nm = String(rowHint?.name || targetNameRaw).trim();
                if (nm) {
                    try {
                        const qSens = await getDocs(query(collection(db, 'staff_sensitive'), where('name', '==', nm), limit(2)));
                        qSens.docs.forEach((d) => {
                            if (d.data()?.values) Object.assign(mergedSens, d.data().values || {});
                        });
                    } catch {}
                }
            }
            if (alive && Object.keys(mergedSens).length > 0) {
                setStaffSensitive((prev) => {
                    const next = { ...prev, ...mergedSens };
                    try { localStorage.setItem(`opdc_staff_sensitive_${employeeId}`, JSON.stringify(next)); } catch {}
                    return next;
                });
            }
        };

        (async () => {
            // أولاً: جلب مباشر من quality_roster_hub + performance_staff_directory + staff_sensitive لضمان امتلاء كافة الحقول فوراً
            let resolvedRow: any = foundInCache || null;
            // مسار سريع: السجل معروف من كاش الملاك — نقرأ وثيقته فقط (+ البيانات الحساسة بالتوازي) بدل تنزيل المجموعتين كاملتين
            const knownId = String(foundInCache?.firestoreDocId || foundInCache?.id || '').trim();
            if (knownId) {
                const [hubDoc, dirDoc] = await Promise.all([
                    getDoc(doc(db, 'quality_roster_hub', knownId)).catch(() => null),
                    getDoc(doc(db, 'performance_staff_directory', knownId)).catch(() => null),
                    loadSensitiveDirect(foundInCache),
                ]);
                const fresh = { ...((dirDoc as any)?.exists?.() ? (dirDoc as any).data() : {}), ...((hubDoc as any)?.exists?.() ? (hubDoc as any).data() : {}) };
                if (Object.keys(fresh).length && alive) {
                    resolvedRow = { ...foundInCache, ...fresh, id: knownId, firestoreDocId: knownId };
                    staffSheetRowRef.current = applyRosterPriority(staffSheetRowRef.current, resolvedRow);
                    setStaffSheetRow(staffSheetRowRef.current);
                    try { localStorage.setItem(`opdc_staff_sheet_row_v1_${employeeId}`, JSON.stringify(staffSheetRowRef.current)); } catch {}
                    setEmployeeUserData((prev: any) => applyRosterPriority(prev, resolvedRow));
                }
                if (alive) setStaffSheetLoaded(true);
                return;
            }
            try {
                const [hubSnap, dirSnap] = await Promise.all([
                    getDocs(collection(db, 'quality_roster_hub')).catch(() => null),
                    getDocs(collection(db, 'performance_staff_directory')).catch(() => null),
                ]);
                const wantedIds = new Set([employeeId, profile?.officialId, profile?.username, foundInCache?.id].map((x) => String(x || '').trim()).filter(Boolean));
                const allDocs = [
                    ...(hubSnap?.docs || []),
                    ...(dirSnap?.docs || []),
                ];
                const hitDoc = allDocs.find((d) => {
                    const r: any = d.data();
                    if (!r) return false;
                    const impMs = r.sheetImportAt ? new Date(r.sheetImportAt).getTime() || 0 : 0;
                    const remMs = r.removedBySpssImport ? new Date(r.removedBySpssImport).getTime() || 0 : 0;
                    if (r.isDeleted === true && !(impMs > 0 && impMs > remMs)) return false;
                    const ids = [d.id, r.id, r.firestoreDocId, r.uid, r.userUid, r.officialId].map((x) => String(x || '').trim()).filter(Boolean);
                    if (ids.some((id) => wantedIds.has(id))) return true;
                    const rn = normN(r.name || r.fullName || '');
                    return Boolean(targetNameNorm && rn && (rn === targetNameNorm || rn.startsWith(targetNameNorm) || targetNameNorm.startsWith(rn)));
                });
                if (hitDoc) {
                    resolvedRow = { id: hitDoc.id, firestoreDocId: hitDoc.id, ...hitDoc.data() };
                    if (alive) {
                        staffSheetRowRef.current = applyRosterPriority(staffSheetRowRef.current, resolvedRow);
                        setStaffSheetRow(staffSheetRowRef.current);
                        try { localStorage.setItem(`opdc_staff_sheet_row_v1_${employeeId}`, JSON.stringify(staffSheetRowRef.current)); } catch {}
                        setEmployeeUserData((prev: any) => applyRosterPriority(prev, resolvedRow));
                    }
                }
            } catch {}
            await loadSensitiveDirect(resolvedRow);
            if (alive) setStaffSheetLoaded(true);

        })();

        return () => { alive = false; unsub(); unsubRoster(); };
    }, [employeeId, profile?.name, user?.displayName]);

    // حالات استمارات المعلومات وإرفاق صور الهوية الواردة من الإدارة
    const formSubsCacheKey = `opdc_form_subs_cache_v1_${employeeId || 'anon'}`;
    const [formSubmissions, setFormSubmissions] = useState<Record<string, any>>(() => {
        if (typeof window === 'undefined' || !employeeId) return {};
        try {
            const raw = localStorage.getItem(`opdc_form_subs_cache_v1_${employeeId}`);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') return parsed;
            }
        } catch {}
        return {};
    });
    const [formSubmissionsLoaded, setFormSubmissionsLoaded] = useState(false);
    const [fillingFormRecord, setFillingFormRecord] = useState<any | null>(null);
    const [submittingForm, setSubmittingForm] = useState(false);
    const [uploadingField, setUploadingField] = useState<string | null>(null);
    const [dynamicFormValues, setDynamicFormValues] = useState<Record<string, string>>({});

    const [formInputs, setFormInputs] = useState({
        fullName: '',
        nationalId: '',
        civilIdIssuePlace: '',
        phone: '',
        emergencyContact: '',
        residenceAddress: '',
        residenceCardNumber: '',
        bloodType: 'غير محدد',
        notes: '',
        idFrontPhoto: '',
        idBackPhoto: '',
        residenceCardPhoto: ''
    });

    useEffect(() => {
        if ((activeTab !== 'forms' && activeTab !== 'home') || !employeeId) return;
        let primarySubs: Record<string, any> = {};
        let mirrorSubs: Record<string, any> = {};
        let hubSubs: Record<string, any> = {};
        let loaded1 = false;
        let loaded2 = false;
        let loaded3 = false;
        const mergeAndSet = () => {
            const merged = { ...hubSubs, ...mirrorSubs, ...primarySubs };
            setFormSubmissions((prev) => {
                // إذا لم تكتمل القراءات الثلاث بعد وكان لدينا كاش سابق، نحتفظ به حتى لا يختفي لحظياً
                const next = (loaded1 && loaded2 && loaded3) ? merged : { ...prev, ...merged };
                try {
                    if (typeof window !== 'undefined' && Object.keys(next).length > 0) {
                        localStorage.setItem(formSubsCacheKey, JSON.stringify(next));
                    }
                } catch {}
                return next;
            });
            if (loaded1 && loaded2 && loaded3) {
                setFormSubmissionsLoaded(true);
            }
        };

        const qSubs = query(
            collection(db, 'employee_form_submissions'),
            where('employeeId', '==', employeeId)
        );
        const unsub1 = onSnapshot(qSubs, (snap) => {
            const next: Record<string, any> = {};
            snap.docs.forEach(d => {
                const data = d.data();
                next[data.recordId || d.id] = { id: d.id, ...data };
            });
            primarySubs = next;
            loaded1 = true;
            mergeAndSet();
        }, () => { loaded1 = true; mergeAndSet(); });

        const qMirror = query(
            collection(db, 'employee_records'),
            where('employeeId', '==', employeeId),
            where('type', '==', 'form_submission_mirror')
        );
        const unsub2 = onSnapshot(qMirror, (snap) => {
            const next: Record<string, any> = {};
            snap.docs.forEach(d => {
                const data = d.data();
                if (data.recordId) next[data.recordId] = { id: d.id, ...data };
            });
            mirrorSubs = next;
            loaded2 = true;
            mergeAndSet();
        }, () => { loaded2 = true; mergeAndSet(); });

        const qHub = query(
            collection(db, 'developer_chats', 'employee_form_submissions_hub', 'messages'),
            where('employeeId', '==', employeeId)
        );
        const unsub3 = onSnapshot(qHub, (snap) => {
            const next: Record<string, any> = {};
            snap.docs.forEach(d => {
                const data = d.data();
                if (data.recordId) next[data.recordId] = { id: d.id, ...data };
            });
            hubSubs = next;
            loaded3 = true;
            mergeAndSet();
        }, () => { loaded3 = true; mergeAndSet(); });

        return () => { unsub1(); unsub2(); unsub3(); };
    }, [activeTab, employeeId]);

    const mergedStaffSource = useMemo(() => {
        const empName = staffSheetRow?.name || employeeUserData?.name || profile?.name || user?.displayName || '';
        return {
            ...(employeeUserData || {}),
            ...(staffSheetRow || {}),
            name: empName,
            department: normalizeDepartmentName(staffSheetRow?.department || employeeUserData?.department || profile?.department || user?.department || ''),
            unit: staffSheetRow?.unit || employeeUserData?.unit || profile?.unit || '',
            jobTitle: staffSheetRow?.jobTitle || employeeUserData?.jobTitle || profile?.jobTitle || '',
            position: staffSheetRow?.position || employeeUserData?.position || profile?.position || '',
            education: staffSheetRow?.education || employeeUserData?.education || profile?.education || '',
            grade: staffSheetRow?.grade || employeeUserData?.grade || employeeUserData?.jobGrade || profile?.grade || '',
            stage: staffSheetRow?.stage || employeeUserData?.stage || employeeUserData?.jobStage || profile?.stage || '',
            phone: staffSensitive?.f_phone || staffSheetRow?.phone || employeeUserData?.phone || profile?.phone || '',
            sheet: staffSheetRow?.sheet || employeeUserData?.sheet || {},
            hrFile: staffSheetRow?.hrFile || employeeUserData?.hrFile || {},
            hrForm: staffSheetRow?.hrForm || employeeUserData?.hrForm || {},
            sensitive: staffSensitive || {},
        };
    }, [staffSheetRow, staffSensitive, employeeUserData, profile, user]);

    const readSheetField = (headers: string[], extraKeys: string[] = []): string => {
        const sheet = mergedStaffSource.sheet || {};
        const sens = mergedStaffSource.sensitive || {};
        const hrFile = mergedStaffSource.hrFile || {};
        for (const k of extraKeys) {
            const v = sens[k] ?? sheet[k] ?? (mergedStaffSource as any)[k];
            if (v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '#NULL!') return String(v).trim();
        }
        for (const h of headers) {
            const ck = columnKeyFromHeader(h);
            const v = sens[ck] ?? sheet[ck];
            if (v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '#NULL!') return String(v).trim();
            const nh = normHeader(h);
            const hit = Object.entries(hrFile).find(([k]) => normHeader(k) === nh);
            if (hit && hit[1] !== undefined && hit[1] !== null && String(hit[1]).trim() !== '' && String(hit[1]).trim() !== '#NULL!') return String(hit[1]).trim();
        }
        return '';
    };

    const isOwnProfile = Boolean(employeeId && (employeeId === user?.uid || employeeId === profile?.uid || employeeId === profile?.id));
    const selfFillRowId = String(staffSheetRow?.sheetDocId || staffSheetRow?.firestoreDocId || staffSheetRow?.id || employeeId || '');
    const selfFillMissing = useMemo(() => {
        const sheet = mergedStaffSource.sheet || {};
        const sens = mergedStaffSource.sensitive || {};
        const hrFile = mergedStaffSource.hrFile || {};
        const hrForm = mergedStaffSource.hrForm || {};
        const submittedHr = formSubmissions?.[OFFICIAL_HR_DATA_FORM_ID]?.dynamicValues || {};
        const empty = (v: any) => {
            if (v === undefined || v === null) return true;
            const s = String(v).trim();
            return s === '' || s === '#NULL!' || s === '-' || s === '—' || s === 'غير محدد' || s === 'غير مسجل';
        };
        const KEY_TO_EXTRA: Record<string, { headers?: string[]; formKeys?: string[]; topKeys?: string[] }> = {
            [columnKeyFromHeader('اسم_الام_الثلاثي')]: { headers: ['اسم_الام_الثلاثي', 'اسم الأم الثلاثي'], formKeys: ['motherFullName3'] },
            [columnKeyFromHeader('الجنس')]: { headers: ['الجنس'], formKeys: ['gender'] },
            [columnKeyFromHeader('حالة_الاجتماعية')]: { headers: ['حالة_الاجتماعية', 'الحالة_الاجتماعية'], formKeys: ['maritalStatus'] },
            [columnKeyFromHeader('رقم_البطاقة_الموحدة')]: { headers: ['رقم_البطاقة_الموحدة'], formKeys: ['unifiedCardNumber'], topKeys: ['nationalId'] },
            [columnKeyFromHeader('القومية')]: { headers: ['القومية'] },
            [columnKeyFromHeader('الديانة')]: { headers: ['الديانة'] },
            f_phone: { headers: ['رقم_الهاتف', 'الهاتف'], formKeys: ['phone'], topKeys: ['phone', 'phoneNumber'] },
            f_blood: { headers: ['فصيلة_الدم'], formKeys: ['bloodType'], topKeys: ['bloodType'] },
            [columnKeyFromHeader('التحصيل_الدراسي')]: { headers: ['التحصيل_الدراسي'], formKeys: ['appointmentDegree'], topKeys: ['education'] },
            [columnKeyFromHeader('الاختصاص_العام')]: { headers: ['الاختصاص_العام'] },
            [columnKeyFromHeader('الاختصاص_الدقيق')]: { headers: ['الاختصاص_الدقيق'], formKeys: ['appointmentSpecialization'] },
            [columnKeyFromHeader('اسم_الجامعة_المعهد')]: { headers: ['اسم_الجامعة_المعهد', 'الجهة_المانحة_للشهادة'] },
            [columnKeyFromHeader('نوع_الدراسة')]: { headers: ['نوع_الدراسة'], formKeys: ['studyType'], topKeys: ['studyType'] },
            f_inServiceDegree: { formKeys: ['inServiceDegree'] },
            [columnKeyFromHeader('عنوان_السكن')]: { headers: ['عنوان_السكن'], formKeys: ['residenceAddress'] },
            f_resGov: { headers: ['المحافظات', 'المحافظة'], formKeys: ['residenceGov'] },
            f_resDistrict: { headers: ['القضاء'], formKeys: ['residenceDistrict'] },
            f_resSub: { headers: ['الناحية'], formKeys: ['residenceSubdistrict'] },
            [columnKeyFromHeader('محلة_زقاق_دار')]: { headers: ['محلة_زقاق_دار'] },
            [columnKeyFromHeader('رقم_البطاقة_تموينية')]: { headers: ['رقم_البطاقة_تموينية'] },
            [columnKeyFromHeader('اسم_المركز_التمويني')]: { headers: ['اسم_المركز_التمويني'] },
            [columnKeyFromHeader('رقم_المركز_التمويني')]: { headers: ['رقم_المركز_التمويني'] },
            [columnKeyFromHeader('جهة_الاصدار')]: { headers: ['جهة_الاصدار'], formKeys: ['civilIdIssuePlace'] },
        };
        const hasValueInRoster = (f: typeof SELF_FILL_FIELDS[number]) => {
            if (!empty(sens[f.key]) || !empty(sheet[f.key]) || !empty((mergedStaffSource as any)[f.key])) return true;
            const extra = KEY_TO_EXTRA[f.key];
            if (extra?.topKeys?.some((tk) => !empty((mergedStaffSource as any)[tk]))) return true;
            if (extra?.formKeys?.some((fk) => !empty(hrForm[fk]) || !empty(submittedHr[fk]))) return true;
            const headersToCheck = [...(extra?.headers || []), f.label];
            for (const h of headersToCheck) {
                const ck = columnKeyFromHeader(h);
                if (!empty(sens[ck]) || !empty(sheet[ck])) return true;
                const nh = normHeader(h);
                const hit = Object.entries(hrFile).find(([k]) => normHeader(k) === nh);
                if (hit && !empty(hit[1])) return true;
            }
            return false;
        };
        return SELF_FILL_FIELDS.filter((f) => !hasValueInRoster(f));
    }, [mergedStaffSource, formSubmissions]);

    // طابور التزامن ثنائي الاتجاه: وثيقة واحدة لكل موظف (معرّفها UID دخوله) — يحفظ الإكمالات والتصحيحات والحقول الجديدة من الاستمارات
    const queueSelfFillForApproval = async (
        sheetPatch: Record<string, string>,
        sensPatch: Record<string, string>,
        targetIds: string[],
        nowIso: string,
        topLevelPatch?: Record<string, string>,
        extraFormFieldsPatch?: Record<string, any>
    ): Promise<boolean> => {
        const uid = auth.currentUser?.uid || user?.uid;
        if (!uid) return false;
        try {
            await new Promise<void>((resolve, reject) => {
                const t = setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'deadline-exceeded' })), 25000);
                setDoc(doc(db, 'staff_selffill_queue', uid), {
                    uid,
                    employeeId: String(employeeId || ''),
                    username: String(profile?.username || user?.username || ''),
                    officialId: String(profile?.officialId || ''),
                    name: String(staffSheetRow?.name || mergedStaffSource.name || profile?.name || ''),
                    targetIds,
                    sheet: sheetPatch,
                    sensitive: sensPatch,
                    ...(topLevelPatch && Object.keys(topLevelPatch).length ? { topLevel: topLevelPatch } : {}),
                    ...(extraFormFieldsPatch && Object.keys(extraFormFieldsPatch).length ? { extraFormFields: extraFormFieldsPatch } : {}),
                    status: 'pending',
                    updatedAt: nowIso,
                }, { merge: true }).then(() => { clearTimeout(t); resolve(); }, (e) => { clearTimeout(t); reject(e); });
            });
            return true;
        } catch (e) {
            console.warn('self-fill queue failed:', e);
            return false;
        }
    };

    const SAFE_TOP_LEVEL_ROSTER_KEYS = ['phone', 'education', 'jobTitle', 'birthDate', 'hireDate', 'grade', 'stage'] as const;

    const persistSelfFillValuesToRoster = async (
        values: Record<string, string>,
        silent = false,
        extraOpts?: {
            topLevel?: Record<string, string>;
            extraFormFields?: Record<string, { label: string; value: string; formId?: string; formTitle?: string; updatedAt?: string }>;
        }
    ): Promise<boolean> => {
        const withTimeout = <T,>(p: Promise<T>) => new Promise<T>((resolve, reject) => {
            const t = setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'deadline-exceeded' })), 25000);
            p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
        });

        const sheetPatch: Record<string, string> = {};
        const sensPatch: Record<string, string> = {};
        const topLevelPatch: Record<string, string> = {};
        const extraFormFieldsPatch: Record<string, any> = {};

        const selfFieldMap = new Map(SELF_FILL_FIELDS.map((f) => [f.key, f]));
        Object.entries(values || {}).forEach(([k, rawV]) => {
            const s = String(rawV ?? '').trim().slice(0, 300);
            if (!s) return;
            const def = selfFieldMap.get(k);
            if (def?.sensitive) sensPatch[k] = s;
            else sheetPatch[k] = s;
        });

        if (extraOpts?.topLevel) {
            SAFE_TOP_LEVEL_ROSTER_KEYS.forEach((tk) => {
                const s = String(extraOpts.topLevel?.[tk] ?? '').trim().slice(0, 200);
                if (s) topLevelPatch[tk] = s;
            });
        }
        // مزامنة تلقائية لبعض حقول sheet/sensitive مع الحقول العليا في جدول الملاك
        if (sensPatch['f_phone'] && !topLevelPatch.phone) topLevelPatch.phone = sensPatch['f_phone'];
        const eduSheetKey = columnKeyFromHeader('التحصيل_الدراسي');
        if (sheetPatch[eduSheetKey] && !topLevelPatch.education) topLevelPatch.education = sheetPatch[eduSheetKey];

        const nowIso = new Date().toISOString();
        const nowMs = Date.now();

        if (extraOpts?.extraFormFields) {
            Object.entries(extraOpts.extraFormFields).forEach(([k, obj]) => {
                const val = String(obj?.value ?? '').trim().slice(0, 300);
                if (!val) return;
                extraFormFieldsPatch[k] = {
                    label: String(obj.label || k).slice(0, 120),
                    value: val,
                    formId: String(obj.formId || ''),
                    formTitle: String(obj.formTitle || '').slice(0, 150),
                    updatedAt: obj.updatedAt || nowIso,
                };
            });
        }

        if (
            !Object.keys(sheetPatch).length &&
            !Object.keys(sensPatch).length &&
            !Object.keys(topLevelPatch).length &&
            !Object.keys(extraFormFieldsPatch).length
        ) {
            return false;
        }

        let savedViaServer = false;

        // 1. حفظ موثوق عبر الخادم (/api/staff/my-sheet) إن توفر Admin SDK
        try {
            const token = (await user?.getIdToken?.()) || (await auth.currentUser?.getIdToken());
            if (token && selfFillRowId) {
                const res = await fetch('/api/staff/my-sheet', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        rowId: selfFillRowId,
                        values,
                        topLevel: topLevelPatch,
                        extraFormFields: extraFormFieldsPatch,
                    }),
                });
                const json = await res.json().catch(() => null);
                if (res.ok && json?.ok) {
                    savedViaServer = true;
                }
            }
        } catch {}

        // 2. حفظ مباشر في Firestore (quality_roster_hub + performance_staff_directory + staff_sensitive) لضمان التزامن الفوري
        const targetIds = Array.from(
            new Set([staffSheetRow?.sheetDocId, staffSheetRow?.firestoreDocId, staffSheetRow?.id, selfFillRowId].map((x) => String(x || '').trim()).filter(Boolean))
        );
        if (!savedViaServer && targetIds.length > 0) {
            let anyDirectOk = false;
            let lastErr: any = null;
            for (const tid of targetIds) {
                try {
                    if (Object.keys(sheetPatch).length || Object.keys(topLevelPatch).length || Object.keys(extraFormFieldsPatch).length) {
                        const [hubSnap, dirSnap] = await Promise.all([
                            getDoc(doc(db, 'quality_roster_hub', tid)).catch(() => null),
                            getDoc(doc(db, 'performance_staff_directory', tid)).catch(() => null),
                        ]);
                        const args: any[] = [];
                        Object.entries(sheetPatch).forEach(([k, v]) => { args.push(new FieldPath('sheet', k), v); });
                        Object.entries(extraFormFieldsPatch).forEach(([k, v]) => { args.push(new FieldPath('extraFormFields', k), v); });
                        Object.entries(topLevelPatch).forEach(([k, v]) => { args.push(k, v); });
                        args.push('updatedAt', nowIso, 'updatedAtMs', nowMs, 'selfFilledAt', nowIso);
                        if (hubSnap?.exists()) {
                            await withTimeout((updateDoc as any)(doc(db, 'quality_roster_hub', tid), ...args));
                            anyDirectOk = true;
                        }
                        if (dirSnap?.exists()) {
                            await withTimeout((updateDoc as any)(doc(db, 'performance_staff_directory', tid), ...args));
                            anyDirectOk = true;
                        }
                    }
                    if (Object.keys(sensPatch).length) {
                        const sensRef = doc(db, 'staff_sensitive', tid);
                        await withTimeout(setDoc(sensRef, {
                            name: String(staffSheetRow?.name || mergedStaffSource.name || ''),
                            values: sensPatch,
                            updatedAt: nowIso,
                        }, { merge: true }));
                        anyDirectOk = true;
                    }
                } catch (err) {
                    lastErr = err;
                }
            }
            if (!anyDirectOk) {
                const queued = await queueSelfFillForApproval(sheetPatch, sensPatch, targetIds, nowIso, topLevelPatch, extraFormFieldsPatch);
                if (!queued && lastErr) {
                    if (!silent) throw lastErr;
                    return false;
                }
            }
        } else if (!savedViaServer && targetIds.length === 0) {
            const queued = await queueSelfFillForApproval(sheetPatch, sensPatch, targetIds, nowIso, topLevelPatch, extraFormFieldsPatch);
            if (!queued) return false;
        }

        // 3. تثبيت فوري في الذاكرة والكاش المحلي وكاش جدول الملاك لتحديث الملف الشخصي والملاك والهيكلة فوراً
        if (Object.keys(sheetPatch).length || Object.keys(topLevelPatch).length || Object.keys(extraFormFieldsPatch).length) {
            if (Object.keys(sheetPatch).length) {
                localSelfFillSheetRef.current = { ...(localSelfFillSheetRef.current || {}), ...sheetPatch };
                try {
                    localStorage.setItem(`opdc_staff_selffill_sheet_${employeeId}`, JSON.stringify(localSelfFillSheetRef.current));
                } catch {}
            }
            try {
                const ovMap = readStaffOverridesCache();
                targetIds.forEach((tid) => {
                    if (ovMap[tid]) {
                        ovMap[tid] = {
                            ...ovMap[tid],
                            ...topLevelPatch,
                            sheet: { ...(ovMap[tid].sheet || {}), ...sheetPatch },
                            extraFormFields: { ...(ovMap[tid].extraFormFields || {}), ...extraFormFieldsPatch },
                            updatedAt: nowIso,
                            updatedAtMs: nowMs,
                            selfFilledAt: nowIso,
                        };
                    }
                });
                writeStaffOverridesCache(ovMap);
                const curCache = readStaffCache();
                if (Array.isArray(curCache) && curCache.length > 0) {
                    const nextCache = curCache.map((c: any) =>
                        targetIds.includes(String(c?.id || '')) || targetIds.includes(String(c?.firestoreDocId || ''))
                            ? {
                                ...c,
                                ...topLevelPatch,
                                sheet: { ...(c.sheet || {}), ...sheetPatch },
                                extraFormFields: { ...(c.extraFormFields || {}), ...extraFormFieldsPatch },
                                updatedAt: nowIso,
                                updatedAtMs: nowMs,
                                selfFilledAt: nowIso,
                            }
                            : c
                    );
                    writeStaffCache(nextCache);
                }
            } catch {}
            setStaffSheetRow((prev: any) =>
                prev
                    ? {
                        ...prev,
                        ...topLevelPatch,
                        sheet: { ...(prev.sheet || {}), ...sheetPatch },
                        extraFormFields: { ...(prev.extraFormFields || {}), ...extraFormFieldsPatch },
                    }
                    : prev
            );
            setEmployeeUserData((prev: any) =>
                prev
                    ? {
                        ...prev,
                        ...topLevelPatch,
                        sheet: { ...(prev.sheet || {}), ...sheetPatch },
                        extraFormFields: { ...(prev.extraFormFields || {}), ...extraFormFieldsPatch },
                    }
                    : prev
            );
        }
        if (Object.keys(sensPatch).length) {
            setStaffSensitive((prev) => {
                const next = { ...prev, ...sensPatch };
                try { localStorage.setItem(`opdc_staff_sensitive_${employeeId}`, JSON.stringify(next)); } catch {}
                return next;
            });
        }
        try { window.dispatchEvent(new CustomEvent('opdc_staff_cache_updated', { detail: { selfFill: true } })); } catch {}
        return true;
    };

    const openSelfEditModal = () => {
        const prefill: Record<string, string> = {};
        const sheetObj = mergedStaffSource.sheet || {};
        const sensObj = mergedStaffSource.sensitive || {};
        SELF_FILL_FIELDS.forEach((f) => {
            const cur = f.sensitive ? (sensObj[f.key] ?? sheetObj[f.key]) : (sheetObj[f.key] ?? sensObj[f.key]);
            if (cur !== undefined && cur !== null && String(cur).trim() && String(cur).trim() !== '#NULL!') {
                prefill[f.key] = String(cur).trim();
            }
        });
        // الحقول الوظيفية الأساسية القابلة للتصحيح الذاتي
        if (mergedStaffSource.phone) prefill['__top_phone'] = String(mergedStaffSource.phone);
        if (mergedStaffSource.education) prefill['__top_education'] = String(mergedStaffSource.education);
        if (mergedStaffSource.jobTitle) prefill['__top_jobTitle'] = String(mergedStaffSource.jobTitle);
        if (mergedStaffSource.birthDate) prefill['__top_birthDate'] = String(mergedStaffSource.birthDate);
        if (mergedStaffSource.hireDate) prefill['__top_hireDate'] = String(mergedStaffSource.hireDate);
        if (mergedStaffSource.grade) prefill['__top_grade'] = String(mergedStaffSource.grade);
        if (mergedStaffSource.stage) prefill['__top_stage'] = String(mergedStaffSource.stage);
        // الحقول الإضافية القادمة من الاستمارات
        const extras = (mergedStaffSource as any)?.extraFormFields || {};
        Object.entries(extras).forEach(([k, obj]: [string, any]) => {
            if (obj?.value) prefill[`__extra_${k}`] = String(obj.value);
        });
        setSelfFillVals(prefill);
        setSelfFillOpen(true);
    };

    const submitSelfFill = async () => {
        const sheetValues: Record<string, string> = {};
        const topLevel: Record<string, string> = {};
        const extraFormFields: Record<string, { label: string; value: string; formId?: string; formTitle?: string }> = {};
        const existingExtras = (mergedStaffSource as any)?.extraFormFields || {};

        Object.entries(selfFillVals).forEach(([k, v]) => {
            const s = String(v || '').trim();
            if (!s) return;
            if (k.startsWith('__top_')) {
                topLevel[k.replace('__top_', '')] = s;
            } else if (k.startsWith('__extra_')) {
                const ek = k.replace('__extra_', '');
                const meta = existingExtras[ek] || {};
                extraFormFields[ek] = {
                    label: meta.label || ek,
                    value: s,
                    formId: meta.formId || '',
                    formTitle: meta.formTitle || '',
                };
            } else {
                sheetValues[k] = s;
            }
        });

        if (!Object.keys(sheetValues).length && !Object.keys(topLevel).length && !Object.keys(extraFormFields).length) {
            globalShowAlert('املأ أو عدّل حقلاً واحداً على الأقل', 'warning');
            return;
        }
        setSelfFillSaving(true);
        try {
            await persistSelfFillValuesToRoster(sheetValues, false, { topLevel, extraFormFields });
            void logActivity(profile || user, 'تعديل وتزامن البيانات الشخصية مع جدول الملاك',
                `حدّث (${mergedStaffSource.name || ''}) بياناته الشخصية في الملف الشخصي وجدول الملاك`,
                { employeeId, category: 'data_edit' }).catch(() => {});
            setSelfFillOpen(false);
            setSelfFillVals({});
            globalShowAlert('تم حفظ وتزامن بياناتك بنجاح مع جدول الملاك والملف الشخصي والاستمارات!', 'success');
        } catch (e: any) {
            try {
                const k = `opdc_selffill_unsent_${auth.currentUser?.uid || employeeId}`;
                const prev = JSON.parse(localStorage.getItem(k) || '{}');
                localStorage.setItem(k, JSON.stringify({ ...prev, ...sheetValues }));
            } catch {}
            globalShowAlert(`${describeFirestoreError(e)} — بياناتك محفوظة على هذا الجهاز وسيُعاد إرسالها تلقائياً.`, 'error');
        } finally {
            setSelfFillSaving(false);
        }
    };

    // إعادة إرسال تلقائية لما لم يُحفظ سابقاً (مرة عند فتح الملف الشخصي)
    useEffect(() => {
        if (!isOwnProfile || !selfFillRowId) return;
        const k = `opdc_selffill_unsent_${auth.currentUser?.uid || employeeId}`;
        let pending: Record<string, string> = {};
        try { pending = JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch {}
        if (!Object.keys(pending).length) return;
        const t = window.setTimeout(() => {
            persistSelfFillValuesToRoster(pending, true).then((ok) => {
                if (ok) {
                    try { localStorage.removeItem(k); } catch {}
                    globalShowAlert('أُرسلت بياناتك المعلّقة وحُفظت بنجاح', 'success');
                }
            }).catch(() => {});
        }, 3000);
        return () => window.clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOwnProfile, selfFillRowId]);

    // النواقص لكل استمارة مطلوبة من الإدارة (بعد التعبئة التلقائية من جدول الملاك)
    const missingByForm = useMemo(() => {
        const out: Record<string, SmartFormField[]> = {};
        const contract = isStaffContract(mergedStaffSource);
        const higherDeg = isHigherDegreeMasterOrAbove(mergedStaffSource);
        (records || []).forEach((rec: any) => {
            if (formSubmissions[rec.id]?.notApplicable === true || formSubmissions[rec.id]?.status === 'not_applicable') return;
            if (contract && (rec.permanentOnly || rec.targetScope === 'permanent')) return;
            if (!higherDeg && (rec.higherDegreesOnly || rec.targetScope === 'higher_degrees')) return;
            const fields = Array.isArray(rec?.customFields) ? (rec.customFields as SmartFormField[]) : [];
            if (!fields.length) return;
            const prefilled = prefillDynamicFormValues(fields, mergedStaffSource, formSubmissions[rec.id]?.dynamicValues);
            const miss = getMissingDynamicFormFields(fields, prefilled);
            if (miss.length) out[rec.id] = miss;
        });
        if (!out[OFFICIAL_HR_DATA_FORM_ID] && !contract && !(records || []).some((r: any) => r.id === OFFICIAL_HR_DATA_FORM_ID)) {
            const prefilled = prefillDynamicFormValues(OFFICIAL_HR_DATA_FIELDS, mergedStaffSource, formSubmissions[OFFICIAL_HR_DATA_FORM_ID]?.dynamicValues);
            const miss = getMissingDynamicFormFields(OFFICIAL_HR_DATA_FIELDS, prefilled);
            if (miss.length) out[OFFICIAL_HR_DATA_FORM_ID] = miss;
        }
        const higherOptedOut = formSubmissions[OFFICIAL_HIGHER_DEGREES_FORM_ID]?.notApplicable === true || formSubmissions[OFFICIAL_HIGHER_DEGREES_FORM_ID]?.status === 'not_applicable';
        if (!out[OFFICIAL_HIGHER_DEGREES_FORM_ID] && !higherOptedOut && !(records || []).some((r: any) => r.id === OFFICIAL_HIGHER_DEGREES_FORM_ID)) {
            const prefilled = prefillDynamicFormValues(OFFICIAL_HIGHER_DEGREES_FIELDS, mergedStaffSource, formSubmissions[OFFICIAL_HIGHER_DEGREES_FORM_ID]?.dynamicValues);
            const miss = getMissingDynamicFormFields(OFFICIAL_HIGHER_DEGREES_FIELDS, prefilled);
            if (miss.length) out[OFFICIAL_HIGHER_DEGREES_FORM_ID] = miss;
        }
        return out;
    }, [records, mergedStaffSource, formSubmissions]);
    const officialMissingFields = useMemo(() => Object.values(missingByForm).flat(), [missingByForm]);

    const [confirmOptOutRecord, setConfirmOptOutRecord] = useState<any>(null);
    const [optOutSaving, setOptOutSaving] = useState(false);

    const handleMarkFormNotApplicable = (record: any) => {
        if (!record?.id || !employeeId) return;
        setConfirmOptOutRecord(record);
    };

    const executeConfirmOptOut = async () => {
        const record = confirmOptOutRecord;
        if (!record?.id || !employeeId || optOutSaving) return;
        setOptOutSaving(true);

        const subDocId = `${record.id}_${employeeId}`;
        const nowIso = new Date().toISOString();
        const payload = {
            recordId: record.id,
            formTitle: record.title || '',
            employeeId,
            employeeOfficialId: mergedStaffSource?.id || '',
            employeeName: mergedStaffSource?.name || profile?.name || user?.displayName || '',
            employeeDepartment: mergedStaffSource?.department || profile?.department || '',
            employeeUsername: profile?.username || user?.username || '',
            notApplicable: true,
            notApplicableReason: 'لا يوجد شهادة عليا (ماجستير فما فوق)',
            status: 'not_applicable',
            submittedAt: nowIso,
            updatedAt: nowIso,
        };

        // تحديث الواجهة فوراً لإخفاء الاستمارة بدون انتظار
        setFormSubmissions((prev: any) => ({ ...prev, [record.id]: payload }));
        try {
            await Promise.allSettled([
                setDoc(doc(db, 'employee_form_submissions', subDocId), payload, { merge: true }),
                setDoc(doc(db, 'developer_chats', 'employee_form_submissions_hub', 'messages', subDocId), payload, { merge: true }),
            ]);
            setConfirmOptOutRecord(null);
            globalShowAlert('تم تسجيل «لا يوجد شهادة عليا» وإلغاء الاستمارة من ملفك الشخصي بنجاح.', 'success');
        } catch (err) {
            console.warn('Failed to save not_applicable status:', err);
            globalShowAlert('حدث خطأ أثناء حفظ الإلغاء، يرجى المحاولة مجدداً.', 'error');
        } finally {
            setOptOutSaving(false);
        }
    };

    const handleOpenFillForm = (record: any) => {
        const existing = formSubmissions[record.id] || {};
        const empName = mergedStaffSource.name || '';
        if (Array.isArray(record?.customFields) && record.customFields.length > 0) {
            setDynamicFormValues(
                prefillDynamicFormValues(record.customFields as SmartFormField[], mergedStaffSource, existing.dynamicValues)
            );
        } else {
            setDynamicFormValues({});
        }
        setFormInputs({
            fullName: preferRosterName(existing.fullName, empName),
            nationalId: existing.nationalId || readSheetField(['رقم_البطاقة_الموحدة']),
            civilIdIssuePlace: existing.civilIdIssuePlace || readSheetField(['جهة_الاصدار']),
            phone: existing.phone || readSheetField(['رقم_الهاتف'], ['f_phone', 'phone']),
            emergencyContact: existing.emergencyContact || '',
            residenceAddress: existing.residenceAddress || readSheetField(['عنوان_السكن', 'محلة_زقاق_دار']),
            residenceCardNumber: existing.residenceCardNumber || '',
            bloodType: existing.bloodType || readSheetField(['فصيلة_الدم'], ['f_blood']) || 'غير محدد',
            notes: existing.notes || '',
            idFrontPhoto: existing.idFrontPhoto || '',
            idBackPhoto: existing.idBackPhoto || '',
            residenceCardPhoto: existing.residenceCardPhoto || ''
        });
        setFillingFormRecord(record);
    };

    // إذا فُتحت الاستمارة قبل اكتمال وصول بيانات الملاك: تُملأ الحقول الفارغة تلقائياً فور وصولها (دون مسح ما كتبه الموظف)
    useEffect(() => {
        if (!fillingFormRecord) return;
        const existing = formSubmissions[fillingFormRecord.id] || {};
        if (Array.isArray(fillingFormRecord?.customFields) && fillingFormRecord.customFields.length > 0) {
            const pre = prefillDynamicFormValues(fillingFormRecord.customFields as SmartFormField[], mergedStaffSource, existing.dynamicValues);
            setDynamicFormValues((cur: any) => {
                const next: any = { ...(cur || {}) };
                let changed = false;
                Object.entries(pre || {}).forEach(([k, v]) => {
                    const c = next[k];
                    if ((c === undefined || c === null || String(c).trim() === '') && v !== undefined && v !== null && String(v).trim() !== '') { next[k] = v; changed = true; }
                });
                return changed ? next : cur;
            });
        }
        const fills: Record<string, string> = {
            nationalId: readSheetField(['رقم_البطاقة_الموحدة']),
            civilIdIssuePlace: readSheetField(['جهة_الاصدار']),
            phone: readSheetField(['رقم_الهاتف'], ['f_phone', 'phone']),
            residenceAddress: readSheetField(['عنوان_السكن', 'محلة_زقاق_دار']),
        };
        setFormInputs((cur: any) => {
            const next: any = { ...(cur || {}) };
            let changed = false;
            Object.entries(fills).forEach(([k, v]) => { if (v && !String(next[k] || '').trim()) { next[k] = v; changed = true; } });
            const blood = readSheetField(['فصيلة_الدم'], ['f_blood']);
            if (blood && (!next.bloodType || next.bloodType === 'غير محدد')) { next.bloodType = blood; changed = true; }
            return changed ? next : cur;
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mergedStaffSource, fillingFormRecord?.id]);

    const handleFileUploadForForm = async (field: 'idFrontPhoto' | 'idBackPhoto' | 'residenceCardPhoto', file: File) => {
        if (!file) return;
        if (file.size > 25 * 1024 * 1024) {
            globalShowAlert('حجم الملف كبير جداً، يرجى اختيار ملف أقل من 25 ميغابايت', 'warning');
            return;
        }
        setUploadingField(field);
        try {
            const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
            const recordFolder = fillingFormRecord?.id || 'general';
            const ownerFolder = employeeId || auth.currentUser?.uid || 'emp';

            if (isPdf) {
                try {
                    const sRef = storageRef(storage, `employee_forms/${recordFolder}/${ownerFolder}/${field}_${Date.now()}.pdf`);
                    await uploadBytes(sRef, file, { contentType: 'application/pdf' });
                    const url = await getDownloadURL(sRef);
                    setFormInputs(prev => ({ ...prev, [field]: url }));
                    return;
                } catch (storageErr) {
                    console.warn('Storage PDF upload failed, trying inline fallback:', storageErr);
                    const pdfBase64 = await compressDocumentScan(file);
                    if (pdfBase64.length > 850_000) {
                        globalShowAlert('ملف الـ PDF كبير جداً عند الحفظ المباشر؛ يرجى رفعه كصورة أو ملف PDF أصغر حجماً', 'warning');
                        return;
                    }
                    setFormInputs(prev => ({ ...prev, [field]: pdfBase64 }));
                    return;
                }
            }

            // ضغط تلقائي ذكي للصورة بحيث تبقى واضحة وملائمة حتى في حال الحفظ الاحتياطي المباشر
            const compressed = await compressDocumentScan(file, {
                maxWidth: 1400,
                maxHeight: 1400,
                quality: 0.78,
                maxSizeBytes: 220_000,
            });

            // رفع الصورة المضغوطة إلى Firebase Storage لتجنب حد 1MB في Firestore، مع fallback تلقائي
            try {
                const sRef = storageRef(storage, `employee_forms/${recordFolder}/${ownerFolder}/${field}_${Date.now()}.jpg`);
                await uploadString(sRef, compressed, 'data_url');
                const url = await getDownloadURL(sRef);
                setFormInputs(prev => ({ ...prev, [field]: url }));
            } catch (storageErr) {
                console.warn('Storage image upload failed, using compressed inline fallback:', storageErr);
                if (compressed.length > 850_000) {
                    globalShowAlert('تعذر ضغط الصورة بالحجم المطلوب، يرجى اختيار صورة أصغر', 'warning');
                    return;
                }
                setFormInputs(prev => ({ ...prev, [field]: compressed }));
            }
        } catch (err: any) {
            console.error(err);
            globalShowAlert('فشل ضغط ومعالجة الملف: ' + (err?.message || ''));
        } finally {
            setUploadingField(null);
        }
    };

    const handleSubmitForm = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!fillingFormRecord) return;
        if (uploadingField) {
            globalShowAlert('يرجى الانتظار لحين اكتمال رفع وضغط الملف المرفق...', 'warning');
            return;
        }
        const customFields: SmartFormField[] = Array.isArray(fillingFormRecord?.customFields) ? fillingFormRecord.customFields : [];
        const isDynamicForm = customFields.length > 0;

        if (isDynamicForm) {
            const missingRequired = customFields.filter(
                (f) => f.required !== false && !String(dynamicFormValues[f.key] ?? '').trim()
            );
            if (missingRequired.length > 0) {
                globalShowAlert(
                    `يرجى عدم ترك أي حقل مطلوب فارغاً — الحقول المتبقية (${missingRequired.length}): ${missingRequired.slice(0, 3).map((f) => f.label).join('، ')}${missingRequired.length > 3 ? '...' : ''}`,
                    'warning'
                );
                return;
            }
        } else {
            if (!formInputs.fullName.trim() || !formInputs.nationalId.trim() || !formInputs.phone.trim()) {
                globalShowAlert('يرجى ملء الحقول الإلزامية: الاسم، رقم الهوية/البطاقة، ورقم الهاتف', 'warning');
                return;
            }
        }

        setSubmittingForm(true);
        try {
            const subDocId = `${fillingFormRecord.id}_${employeeId}`;
            const empNameResolved =
                dynamicFormValues.fullName4 ||
                dynamicFormValues.fullName ||
                formInputs.fullName.trim() ||
                employeeUserData?.name ||
                profile?.name ||
                user?.displayName ||
                'الموظف';
            const empDeptResolved =
                dynamicFormValues.divisionName ||
                normalizeDepartmentName(employeeUserData?.department || profile?.department || user?.department || '');

            const submissionPayload = {
                recordId: fillingFormRecord.id,
                recordTitle: fillingFormRecord.title,
                employeeId,
                employeeOfficialId: employeeUserData?.id || '',
                employeeUsername: employeeUserData?.username || profile?.username || user?.username || '',
                employeeName: empNameResolved,
                employeeDepartment: empDeptResolved,
                isDynamicForm,
                dynamicValues: isDynamicForm ? dynamicFormValues : {},
                fullName: empNameResolved,
                nationalId: (dynamicFormValues.unifiedCardNumber || formInputs.nationalId || '').trim(),
                civilIdIssuePlace: formInputs.civilIdIssuePlace.trim(),
                phone: (dynamicFormValues.phone || formInputs.phone || profile?.phone || '').trim(),
                emergencyContact: formInputs.emergencyContact.trim(),
                residenceAddress: (
                    isDynamicForm
                        ? [dynamicFormValues.residenceGov, dynamicFormValues.residenceDistrict, dynamicFormValues.residenceSubdistrict].filter(Boolean).join(' - ')
                        : formInputs.residenceAddress
                ).trim(),
                residenceCardNumber: formInputs.residenceCardNumber.trim(),
                bloodType: formInputs.bloodType,
                notes: formInputs.notes.trim(),
                idFrontPhoto: formInputs.idFrontPhoto,
                idBackPhoto: formInputs.idBackPhoto,
                residenceCardPhoto: formInputs.residenceCardPhoto,
                status: 'submitted',
                submittedAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            };

            try {
                // مهلة 30 ثانية: عند نفاد الحصة اليومية يعيد SDK المحاولة بصمت فيبقى «جاري الإرسال» بلا نهاية
                await new Promise<void>((resolve, reject) => {
                    const t = setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'deadline-exceeded' })), 30000);
                    setDoc(doc(db, 'employee_form_submissions', subDocId), submissionPayload, { merge: true })
                        .then(() => { clearTimeout(t); resolve(); }, (e) => { clearTimeout(t); reject(e); });
                });
            } catch (primaryErr: any) {
                console.error('Primary employee_form_submissions write failed:', primaryErr);
                const code = String(primaryErr?.code || '').replace('firestore/', '');
                const msg = String(primaryErr?.message || '');
                if (code === 'permission-denied') {
                    throw new Error('تعذر الإرسال بسبب صلاحيات الحساب في قاعدة البيانات (permission-denied). يرجى تحديث الصفحة والمحاولة مجدداً.');
                }
                if (code === 'resource-exhausted' && /quota/i.test(msg)) {
                    throw new Error('تعذر الإرسال الآن: الحصة اليومية لقاعدة البيانات نفدت. لم يُحفظ شيء — أعد الإرسال لاحقاً.');
                }
                if (code === 'deadline-exceeded' || code === 'unavailable') {
                    throw new Error('لم يؤكد الخادم الحفظ خلال المهلة (ضعف الاتصال أو نفاد الحصة اليومية). لم يُحفظ شيء — أعد المحاولة.');
                }
                if (code === 'invalid-argument' || code === 'resource-exhausted' || msg.includes('exceeds the maximum allowed size')) {
                    throw new Error('حجم المرفقات تجاوز الحد المسموح؛ يرجى إعادة رفع الصور أو إزالتها والمحاولة مجدداً.');
                }
                throw primaryErr;
            }

            try {
                await setDoc(doc(db, 'employee_records', `formsub_${subDocId}`), {
                    ...submissionPayload,
                    type: 'form_submission_mirror',
                }, { merge: true });
            } catch (_) {}

            try {
                await setDoc(doc(db, 'developer_chats', 'employee_form_submissions_hub', 'messages', subDocId), submissionPayload, { merge: true });
            } catch (_) {}

            // مزامنة كاملة ثنائية الاتجاه: كل حقل مملوء في أي استمارة يتزامن مع جدول الملاك والملف الشخصي (بما في ذلك تصحيح الأخطاء وإضافة أي حقول جديدة)
            try {
                const backFill: Record<string, string> = {};
                const topLevelBackFill: Record<string, string> = {};
                const extraFormFieldsBackFill: Record<string, { label: string; value: string; formId?: string; formTitle?: string }> = {};
                const putVal = (sheetKey: string, val: any) => {
                    const s = String(val ?? '').trim();
                    if (!s || s === 'لا يوجد' || s === 'غير محدد') return;
                    backFill[sheetKey] = s;
                };
                const mappedFormKeys = new Set<string>();
                if (isDynamicForm) {
                    const mapKnown = (fKey: string, sheetKey: string, topKey?: string) => {
                        const s = String(dynamicFormValues[fKey] ?? '').trim();
                        if (!s || s === 'لا يوجد' || s === 'غير محدد') return;
                        mappedFormKeys.add(fKey);
                        backFill[sheetKey] = s;
                        if (topKey) topLevelBackFill[topKey] = s;
                    };
                    mapKnown('motherFullName3', columnKeyFromHeader('اسم_الام_الثلاثي'));
                    mapKnown('gender', columnKeyFromHeader('الجنس'));
                    mapKnown('unifiedCardNumber', columnKeyFromHeader('رقم_البطاقة_الموحدة'));
                    const mar = String(dynamicFormValues.maritalStatus || '').trim();
                    if (mar) {
                        mappedFormKeys.add('maritalStatus');
                        putVal(columnKeyFromHeader('حالة_الاجتماعية'), mar.split('/')[0].trim());
                    }
                    mapKnown('appointmentDegree', columnKeyFromHeader('التحصيل_الدراسي'), 'education');
                    mapKnown('appointmentSpecialization', columnKeyFromHeader('الاختصاص_الدقيق'));
                    mapKnown('studyType', columnKeyFromHeader('نوع_الدراسة'));
                    mapKnown('inServiceDegree', 'f_inServiceDegree');
                    mapKnown('residenceGov', 'f_resGov');
                    mapKnown('residenceDistrict', 'f_resDistrict');
                    mapKnown('residenceSubdistrict', 'f_resSub');
                    mapKnown('phone', 'f_phone', 'phone');
                    if (dynamicFormValues.jobTitle) { mappedFormKeys.add('jobTitle'); topLevelBackFill.jobTitle = String(dynamicFormValues.jobTitle).trim(); }
                    if (dynamicFormValues.birthDate) { mappedFormKeys.add('birthDate'); topLevelBackFill.birthDate = String(dynamicFormValues.birthDate).trim(); }
                    if (dynamicFormValues.hireDate) { mappedFormKeys.add('hireDate'); topLevelBackFill.hireDate = String(dynamicFormValues.hireDate).trim(); }
                    if (dynamicFormValues.grade) { mappedFormKeys.add('grade'); topLevelBackFill.grade = String(dynamicFormValues.grade).trim(); }
                    if (dynamicFormValues.stage) { mappedFormKeys.add('stage'); topLevelBackFill.stage = String(dynamicFormValues.stage).trim(); }

                    // حفظ أي حقل جديد في الاستمارة تلقائياً في extraFormFields + sheet ليظهر في الملف الشخصي وجدول الملاك
                    const skipMetaKeys = new Set(['fullName4', 'fullName', 'divisionName', 'departmentName']);
                    customFields.forEach((cf) => {
                        if (mappedFormKeys.has(cf.key) || skipMetaKeys.has(cf.key)) return;
                        const s = String(dynamicFormValues[cf.key] ?? '').trim();
                        if (!s || s === 'لا يوجد' || s === 'غير محدد') return;
                        extraFormFieldsBackFill[cf.key] = {
                            label: cf.label || cf.key,
                            value: s,
                            formId: fillingFormRecord.id,
                            formTitle: fillingFormRecord.title || '',
                        };
                        backFill[columnKeyFromHeader(cf.label || cf.key)] = s;
                    });
                } else {
                    putVal(columnKeyFromHeader('رقم_البطاقة_الموحدة'), formInputs.nationalId);
                    putVal(columnKeyFromHeader('جهة_الاصدار'), formInputs.civilIdIssuePlace);
                    putVal(columnKeyFromHeader('عنوان_السكن'), formInputs.residenceAddress);
                    putVal('f_phone', formInputs.phone);
                    if (formInputs.phone.trim()) topLevelBackFill.phone = formInputs.phone.trim();
                    putVal('f_blood', formInputs.bloodType);
                }
                if (
                    Object.keys(backFill).length > 0 ||
                    Object.keys(topLevelBackFill).length > 0 ||
                    Object.keys(extraFormFieldsBackFill).length > 0
                ) {
                    await persistSelfFillValuesToRoster(backFill, true, {
                        topLevel: topLevelBackFill,
                        extraFormFields: extraFormFieldsBackFill,
                    });
                }
            } catch {}

            // تحديث فوري لحالة الاستمارات المرسلة في الذاكرة ليختفي شريط النواقص في اللحظة نفسها
            setFormSubmissions((prev) => ({
                ...prev,
                [fillingFormRecord.id]: {
                    id: subDocId,
                    ...submissionPayload,
                },
            }));

            await logActivity(
                profile || user,
                'تعبئة وإرسال استمارة',
                `تعبئة استمارة: ${fillingFormRecord.title}`,
                {
                    uid: employeeId,
                    userId: employeeId,
                    employeeId,
                    recordId: fillingFormRecord.id,
                    category: 'المستمسكات والاستمارات'
                }
            );

            globalShowAlert('تم حفظ وإرسال الاستمارة إلى شعبة الإدارة بنجاح!', 'success');
            setFillingFormRecord(null);
        } catch (err: any) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء حفظ الاستمارة: ' + (err?.message || ''));
        } finally {
            setSubmittingForm(false);
        }
    };

    // حالات اختيار وترشيح الدورات المرسلة من وحدة تقييم الأداء
    const [courseNominations, setCourseNominations] = useState<Record<string, any>>({});
    const [selectingCourseModal, setSelectingCourseModal] = useState<any | null>(null);
    const [neededCoursesText, setNeededCoursesText] = useState<string>('');
    const [submittingCourseNomination, setSubmittingCourseNomination] = useState(false);

    useEffect(() => {
        if (activeTab !== 'courses' || !employeeId) return;
        const qNom = query(
            collection(db, 'employee_course_nominations'),
            where('employeeId', '==', employeeId)
        );
        const unsub = onSnapshot(qNom, (snap) => {
            const map: Record<string, any> = {};
            snap.docs.forEach(d => {
                const data = d.data();
                map[data.courseId] = { id: d.id, ...data };
            });
            setCourseNominations(map);
        }, (err) => console.warn('Course nominations error:', err));
        return () => unsub();
    }, [activeTab, employeeId]);

    const handleOpenSelectCourse = (course: any) => {
        const existingNom = courseNominations[course.id];
        const defaultNeeded = employeeUserData?.neededCourses || profile?.neededCourses || 'دورة ترقية وتطوير إداري حتمية وفق سلم الخدمة المدنية';
        setNeededCoursesText(existingNom?.neededCourses || defaultNeeded);
        setSelectingCourseModal(course);
    };

    const handleConfirmCourseNomination = async () => {
        if (!selectingCourseModal) return;
        setSubmittingCourseNomination(true);
        try {
            const empName = profile?.name || user?.displayName || employeeUserData?.name || 'الموظف';
            const empDept = profile?.department || user?.department || employeeUserData?.department || '';
            const empJobTitle = employeeUserData?.jobTitle || profile?.jobTitle || profile?.title || 'موظف';
            const empGrade = employeeUserData?.grade || employeeUserData?.jobGrade || profile?.grade || 'الدرجة الخامسة';
            const empStage = employeeUserData?.stage || employeeUserData?.jobStage || profile?.stage || 'المرحلة 2';
            const empBonusDate = employeeUserData?.bonusDate || employeeUserData?.nextPromotionDate || profile?.bonusDate || '2026-11-01';
            const nominationDocId = `${selectingCourseModal.id}_${employeeId}`;

            await setDoc(doc(db, 'employee_course_nominations', nominationDocId), {
                courseId: selectingCourseModal.id,
                courseTitle: selectingCourseModal.title,
                courseDetails: selectingCourseModal.details || '',
                employeeId,
                employeeName: empName,
                employeeDepartment: empDept,
                employeePhone: profile?.phone || employeeUserData?.phone || '',
                employeeJobTitle: empJobTitle,
                currentGrade: empGrade,
                currentStage: empStage,
                entitlementDate: empBonusDate,
                neededCourses: neededCoursesText.trim() || 'دورة ترقية وتطوير إداري حتمية',
                status: 'pending',
                statusLabel: 'تم الاختيار - بانتظار استقبال واعتماد وحدة تقييم الأداء',
                selectedAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            }, { merge: true });

            await logActivity(
                profile || user,
                'اختيار دورة تدريبية',
                `قام الموظف (${empName}) باختيار والتقديم على دورة (${selectingCourseModal.title}) وإشعار وحدة تقييم الأداء`,
                {
                    uid: employeeId,
                    userId: employeeId,
                    employeeId,
                    courseId: selectingCourseModal.id,
                    category: 'الدورات التدريبية'
                }
            );

            globalShowAlert('تم اختيار الدورة وإرسال الإشعار وبيانات استحقاقك بنجاح إلى وحدة تقييم الأداء!', 'success');
            setSelectingCourseModal(null);
        } catch (err: any) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء إرسال الترشيح: ' + (err?.message || ''), 'error');
        } finally {
            setSubmittingCourseNomination(false);
        }
    };

    const handleCancelCourseNomination = async (courseId: string) => {
        globalShowConfirm('هل ترغب بإلغاء التقديم على هذه الدورة؟', async () => {
            try {
                const nominationDocId = `${courseId}_${employeeId}`;
                await deleteDoc(doc(db, 'employee_course_nominations', nominationDocId));
                globalShowAlert('تم إلغاء اختيار الدورة', 'success');
            } catch (err) {
                console.error(err);
                globalShowAlert('حدث خطأ أثناء إلغاء الاختيار', 'error');
            }
        });
    };

    const currentEmpName = (staffSheetRow?.name || employeeUserData?.name || profile?.name || user?.displayName || user?.name || '').trim();
    const [employeeLogs, setEmployeeLogs] = useState<any[]>([]);
    const [logsLoading, setLogsLoading] = useState(false);
    const [logCategoryFilter, setLogCategoryFilter] = useState('all');
    const [logDateFilter, setLogDateFilter] = useState<'today' | '3days' | '7days' | 'all'>('today');

    const isLogToday = (log: any) => {
        const d = log?.timestamp?.seconds ? new Date(log.timestamp.seconds * 1000) : (log?.createdAt ? new Date(log.createdAt) : null);
        if (!d || isNaN(d.getTime())) return false;
        const now = new Date();
        return d.getDate() === now.getDate() && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    };

    const todayEmployeeLogsCount = useMemo(() => {
        return employeeLogs.filter(isLogToday).length;
    }, [employeeLogs]);

    const filteredEmployeeLogs = useMemo(() => {
        let list = employeeLogs;
        if (logDateFilter === 'today') {
            list = list.filter(isLogToday);
        } else if (logDateFilter === '3days') {
            const cutoff = new Date();
            cutoff.setDate(cutoff.getDate() - 3);
            cutoff.setHours(0, 0, 0, 0);
            list = list.filter(l => {
                const d = l?.timestamp?.seconds ? new Date(l.timestamp.seconds * 1000) : (l?.createdAt ? new Date(l.createdAt) : null);
                return d && d >= cutoff;
            });
        } else if (logDateFilter === '7days') {
            const cutoff = new Date();
            cutoff.setDate(cutoff.getDate() - 7);
            cutoff.setHours(0, 0, 0, 0);
            list = list.filter(l => {
                const d = l?.timestamp?.seconds ? new Date(l.timestamp.seconds * 1000) : (l?.createdAt ? new Date(l.createdAt) : null);
                return d && d >= cutoff;
            });
        }

        if (logCategoryFilter === 'all') return list;
        return list.filter(log => {
            const act = (log.action || log.activity || '').toLowerCase();
            const det = (log.details || '').toLowerCase();
            const combined = `${act} ${det}`;
            if (logCategoryFilter === 'login') return act.includes('دخول') && !act.includes('خروج');
            if (logCategoryFilter === 'logout') return act.includes('خروج');
            if (logCategoryFilter === 'password') return combined.includes('مرور') || combined.includes('password');
            if (logCategoryFilter === 'daily_morning') return combined.includes('صباحي') || combined.includes('موقف يومي') || combined.includes('بصمة') || log.category === 'موقف صباحي ودوام' || log.category === 'مواقف يومية';
            if (logCategoryFilter === 'monthly_reports') return combined.includes('شهري') || combined.includes('موقف شهري') || log.category === 'مواقف شهرية ودورية';
            if (logCategoryFilter === 'attachments') return combined.includes('إرفاق') || combined.includes('مرفق') || combined.includes('سكنر') || combined.includes('أرشفة') || combined.includes('وثيقة') || log.category === 'أرشفة ومرفقات';
            if (logCategoryFilter === 'mail_read') return combined.includes('قراءة') || combined.includes('معاينة') || combined.includes('اطلاع');
            if (logCategoryFilter === 'mail_forward') return combined.includes('تحويل') || combined.includes('إحالة') || combined.includes('احالة') || combined.includes('توجيه');
            if (logCategoryFilter === 'signatures') return combined.includes('توقيع') || combined.includes('مصادقة') || combined.includes('هامش') || combined.includes('تهميش');
            if (logCategoryFilter === 'issuance') return combined.includes('صادر') || combined.includes('تصدير') || combined.includes('رقم الصادر');
            if (logCategoryFilter === 'excel') return combined.includes('إكسل') || combined.includes('اكسل') || combined.includes('excel') || log.category === 'excel' || !!log.fileName;
            if (logCategoryFilter === 'suggestions') return combined.includes('مقترح') || combined.includes('اقتراح');
            if (logCategoryFilter === 'profile') return (combined.includes('شخصي') || combined.includes('صورة') || combined.includes('ملف') || combined.includes('ملاك') || combined.includes('موظف')) && !act.includes('دخول') && !act.includes('خروج');
            if (logCategoryFilter === 'data_add') return combined.includes('إضافة') || combined.includes('اضافة') || combined.includes('معاملة جديدة') || combined.includes('إدخال') || combined.includes('تكليف');
            if (logCategoryFilter === 'data_edit') return combined.includes('تعديل') || combined.includes('تحديث') || combined.includes('تزامن') || combined.includes('تصنيف');
            if (logCategoryFilter === 'data_delete') return combined.includes('حذف') || combined.includes('إلغاء');
            return true;
        });
    }, [employeeLogs, logCategoryFilter]);

    useEffect(() => {
        setLogsLoading(true);
        const unsub = listenUnifiedActivityLogs((unifiedLogs) => {
            const rawEmpName = (profile?.name || user?.displayName || user?.name || employeeUserData?.name || '').trim();
            const rawEmpEmail = (user?.email || employeeUserData?.email || '').trim().toLowerCase();
            const rawEmpId = employeeId || user?.uid || profile?.id || '';
            const rawEmpUsername = (profile?.username || user?.username || employeeUserData?.username || '').trim().toLowerCase();

            const clean = (s: any) => String(s || '').trim().toLowerCase().replace(/[\s\-_/\\,،.]+/g, '');
            const cEmpName = clean(rawEmpName);
            const all = unifiedLogs.filter((l: any) => {
                const logUsername = String(l.username || l.userId || l.actorId || '').trim().toLowerCase();

                // 1. Direct Actor match
                if (rawEmpId && (l.uid === rawEmpId || l.userId === rawEmpId || l.actorId === rawEmpId)) return true;
                if (rawEmpUsername && logUsername && (rawEmpUsername === logUsername || rawEmpUsername.replace(/\./g, '_') === logUsername.replace(/\./g, '_'))) return true;
                if (rawEmpUsername && (l.uid === rawEmpUsername || l.userId === rawEmpUsername || l.actorId === rawEmpUsername)) return true;
                if (rawEmpId && (logUsername === rawEmpId.toLowerCase() || l.uid === rawEmpId || l.userId === rawEmpId)) return true;
                if (rawEmpEmail && l.email && String(l.email).trim().toLowerCase() === rawEmpEmail) return true;
                if (rawEmpName && (l.userName === rawEmpName || l.name === rawEmpName)) return true;
                if (cEmpName && (clean(l.userName) === cEmpName || clean(l.name) === cEmpName)) return true;

                // سجل الموظف = العمليات التي نفّذها هو فقط (لا العمليات التي نفّذها غيره على حسابه)
                return false;
            });
            setEmployeeLogs(all);
            setLogsLoading(false);
        }, { includeOperationalBackfill: false, maxLimit: 1500 });
        return () => unsub();
    }, [employeeId, profile, user, employeeUserData]);

    useEffect(() => {
        if (urlTab) {
            const normalizedTab = (urlTab === 'logs' || urlTab === 'activity_logs' || urlTab === 'staff_activity_log') ? 'activity_log' : urlTab;
            setActiveTab(normalizedTab);
        } else {
            setActiveTab('home');
        }
    }, [urlTab]);

    const handleTabClick = (tabId: string) => {
        setActiveTab(tabId);
        if (typeof window !== 'undefined' && window.location.pathname === '/employee-profile') {
            router.push(`/employee-profile?tab=${tabId}`);
        }
    };

    const handleBackClick = () => {
        setActiveTab('home');
        if (typeof window !== 'undefined' && window.location.pathname === '/employee-profile') {
            router.push('/employee-profile?tab=home');
        }
    };

    const tabs = [
        { id: 'instructions_circulars', title: 'التعليمات والتعاميم المركزية', icon: <BookOpen className="w-8 h-8 text-blue-400"/>, bg: 'bg-blue-500/20' },
        { id: 'forms', title: 'ملء المعلومات والاستمارات', icon: <ClipboardList className="w-8 h-8 text-emerald-400"/>, bg: 'bg-emerald-500/20' },
        { id: 'committees', title: 'اللجان', icon: <Users className="w-8 h-8 text-amber-400"/>, bg: 'bg-amber-500/20' },
        { id: 'employee_forwarded_mail', title: 'البريد المحول للموظف', icon: <Send className="w-8 h-8 text-teal-400"/>, bg: 'bg-teal-500/20' },
        { id: 'courses', title: 'الدورات', icon: <GraduationCap className="w-8 h-8 text-indigo-400"/>, bg: 'bg-indigo-500/20' },
        { id: 'bonuses_title', title: 'العلاوات وتغير عنوان', icon: <TrendingUp className="w-8 h-8 text-pink-400"/>, bg: 'bg-pink-500/20' },
        { id: 'missions', title: 'الايفادات', icon: <Plane className="w-8 h-8 text-cyan-400"/>, bg: 'bg-cyan-500/20' },
        { id: 'attendance', title: 'حضور الموظفين', icon: <CheckCircle className="w-8 h-8 text-emerald-400"/>, bg: 'bg-emerald-500/20' },
        { id: 'leaves', title: 'الاجازات', icon: <Calendar className="w-8 h-8 text-rose-400"/>, bg: 'bg-rose-500/20', hiddenOnHome: true },
        { id: 'time_offs', title: 'الزمنيات', icon: <Clock className="w-8 h-8 text-lime-400"/>, bg: 'bg-lime-500/20', hiddenOnHome: true },
        { id: 'overtime', title: 'الساعات الاضافية', icon: <Clock className="w-8 h-8 text-orange-400"/>, bg: 'bg-orange-500/20', hiddenOnHome: true },
        { id: 'work_duties', title: 'واجبات العمل', icon: <Briefcase className="w-8 h-8 text-blue-400"/>, bg: 'bg-blue-500/20' },
        { id: 'absences', title: 'الغيابات', icon: <X className="w-8 h-8 text-red-400"/>, bg: 'bg-red-500/20', hiddenOnHome: true },
        { id: 'sick_leaves', title: 'المرضيات', icon: <Plus className="w-8 h-8 text-pink-400"/>, bg: 'bg-pink-500/20' },
        { id: 'suggestions', title: 'اقتراحي', icon: <Lightbulb className="w-8 h-8 text-yellow-400"/>, bg: 'bg-yellow-500/20' },
        { id: 'activity_log', title: 'سجل نشاطاتي وعملياتي', icon: <Activity className="w-8 h-8 text-sky-400"/>, bg: 'bg-sky-500/20' },
        { id: 'password_change', title: 'تبديل كلمة المرور', icon: <Key className="w-8 h-8 text-amber-400"/>, bg: 'bg-amber-500/20' },
        { id: 'profile_photo', title: 'تبديل صورة الملف الشخصي', icon: <UserCircle className="w-8 h-8 text-cyan-400"/>, bg: 'bg-cyan-500/20' }
    ];

    useEffect(() => {
        if (activeTab === 'home' || activeTab === 'password_change' || activeTab === 'profile_photo' || activeTab === 'activity_log' || activeTab === 'activity_logs') return;
        
        // الدورات والتعليمات المركزية واستمارات ملء المعلومات والعلاوات وتغيير العنوان تُرسل من الإدارة ووحدة تقييم الأداء لكادر القسم
        if (activeTab === 'courses' || activeTab === 'instructions_circulars' || activeTab === 'forms' || activeTab === 'bonuses_title') {
            const checkIsContractEmployee = () => {
                const candidate = employeeUserData || profile || user;
                if (isStaffContract(candidate)) return true;
                const myN = (profile?.name || user?.displayName || user?.name || employeeUserData?.name || '').trim();
                const allStaff = [...readStaffCache(), ...STAFF_DATA];
                const matched = allStaff.find((s: any) =>
                    s.id === employeeId ||
                    (s.username && (s.username === profile?.username || s.username === user?.username)) ||
                    (myN && s.name && s.name.trim() === myN)
                );
                return matched ? isStaffContract(matched) : false;
            };
            const isContractEmp = checkIsContractEmployee();
            const isHigherDegEmp = (() => {
                if (isHigherDegreeMasterOrAbove(mergedStaffSource)) return true;
                const myN = (profile?.name || user?.displayName || user?.name || employeeUserData?.name || '').trim();
                const allStaff = [...readStaffCache(), ...STAFF_DATA];
                const matched = allStaff.find((s: any) =>
                    s.id === employeeId ||
                    (s.username && (s.username === profile?.username || s.username === user?.username)) ||
                    (myN && s.name && s.name.trim() === myN)
                );
                return matched ? isHigherDegreeMasterOrAbove(matched) : false;
            })();
            const isFormEligibleForMe = (bf: any) => {
                if (isContractEmp && (bf.permanentOnly || bf.targetScope === 'permanent')) return false;
                if (!isHigherDegEmp && (bf.higherDegreesOnly || bf.targetScope === 'higher_degrees')) return false;
                return true;
            };

            if (activeTab === 'forms') {
                setRecords(BUILTIN_OFFICIAL_FORMS.filter((bf: any) => isFormEligibleForMe(bf)));
            }
            const qCentralAll = query(
                collection(db, 'central_employee_records'),
                where('type', '==', activeTab)
            );
            const unsub = onSnapshot(qCentralAll, (snap) => {
                const myName = (profile?.name || user?.displayName || user?.name || employeeUserData?.name || '').trim();
                const myUsername = (profile?.username || user?.username || '').trim();
                const normMyName = myName.replace(/[\u064B-\u065F\u0640]/g, '').trim();
                const myFirstTwo = normMyName.split(/\s+/).slice(0, 2).join(' ');

                const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                const filtered = list.filter((item: any) => {
                    if (activeTab === 'courses') return true; // الدورات عامة لكافة كادر القسم ويمكن للجميع الاطلاع والتقديم
                    if (activeTab === 'forms' && !isFormEligibleForMe(item)) return false;
                    if (!item.targetEmployees || item.targetEmployees.length === 0) return true;
                    
                    const targets: string[] = item.targetEmployees || [];
                    const targetNames: string[] = item.targetEmployeeNames || [];
                    
                    const matchesId = targets.includes(employeeId) || (user?.uid && targets.includes(user.uid));
                    const matchesUsername = myUsername && targets.includes(myUsername);
                    const matchesName = myName && (
                        targets.includes(myName) ||
                        targetNames.some(tn => {
                            const normTn = (tn || '').replace(/[\u064B-\u065F\u0640]/g, '').trim();
                            const tnFirstTwo = normTn.split(/\s+/).slice(0, 2).join(' ');
                            return normTn === normMyName || normMyName.includes(normTn) || normTn.includes(normMyName) || (myFirstTwo && tnFirstTwo === myFirstTwo);
                        }) ||
                        targets.some(t => {
                            const normT = (t || '').replace(/[\u064B-\u065F\u0640]/g, '').trim();
                            const tFirstTwo = normT.split(/\s+/).slice(0, 2).join(' ');
                            return normT === normMyName || normMyName.includes(normT) || normT.includes(normMyName) || (myFirstTwo && tFirstTwo === myFirstTwo);
                        })
                    );
                    return matchesId || matchesUsername || matchesName;
                });
                filtered.sort((a: any, b: any) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
                if (activeTab === 'forms') {
                    const map = new Map<string, any>();
                    BUILTIN_OFFICIAL_FORMS.forEach((bf: any) => {
                        if (isFormEligibleForMe(bf)) {
                            map.set(bf.id, bf);
                        }
                    });
                    filtered.forEach((f: any) => {
                        const prev = map.get(f.id) || {};
                        map.set(f.id, { ...prev, ...f });
                    });
                    setRecords(Array.from(map.values()));
                } else {
                    setRecords(filtered);
                }
            }, (err) => console.warn('Central records error:', err));
            return () => unsub();
        }

        const empName = (employeeUserData?.name || profile?.name || user?.displayName || user?.name || '').trim();
        const empNorm = empName ? normalizeArabicText(empName) : '';

        let data1: any[] = [];
        let data2: any[] = [];
        let data3: any[] = [];
        let data4: any[] = [];
        let dataMorning: any[] = [];

        const MORNING_PROFILE_TABS = new Set(['attendance', 'leaves', 'sick_leaves', 'time_offs', 'missions', 'work_duties', 'absences']);
        const mapMorningStatusToProfileTab = (rawStatus: string): string => {
            const s = String(rawStatus || '').trim();
            if (!s || s === 'حضور') return 'attendance';
            if (s.includes('مرضية') || s.includes('عجز طبي')) return 'sick_leaves';
            if (s.includes('زمنية') || s.includes('استئذان')) return 'time_offs';
            if (s.includes('إيفاد') || s.includes('ايفاد')) return 'missions';
            if (s.includes('واجب')) return 'work_duties';
            if (s.includes('غياب')) return 'absences';
            if (s.includes('إجازة') || s.includes('اجازة') || s.includes('أمومة') || s.includes('امومة') || s.includes('استراحة')) return 'leaves';
            return 'attendance';
        };

        const updateAllRecords = () => {
            const map = new Map<string, any>();
            // أولاً: توزيع سجلات الموقف الصباحي اليومي حسب اختصاص كل تبويب (حضور، إجازات، مرضية، زمنيات، إيفادات، واجبات، غياب)
            dataMorning.forEach((d: any) => map.set(d.id, d));
            data2.forEach((d: any) => map.set(d.id, { ...d, isCentral: true }));
            data4.forEach((d: any) => map.set(d.id, { ...(map.get(d.id) || {}), ...d, isCentral: true }));
            data1.forEach((d: any) => map.set(d.id, { ...(map.get(d.id) || {}), ...d }));
            data3.forEach((d: any) => map.set(d.id, { ...(map.get(d.id) || {}), ...d }));

            const list = Array.from(map.values()).filter((r: any) => {
                if (r.source === 'morning_status') return true;
                if (r.employeeId && (r.employeeId === employeeId || (employeeUserData?.id && r.employeeId === employeeUserData.id))) return true;
                if (Array.isArray(r.targetEmployees) && (r.targetEmployees.includes(employeeId) || (empName && r.targetEmployees.includes(empName)))) return true;
                if (empName && r.employeeName && (r.employeeName.trim() === empName || (empNorm && normalizeArabicText(r.employeeName) === empNorm))) return true;
                return r.employeeId === employeeId;
            });

            list.sort((a: any, b: any) => {
                const timeA = a.timestamp?.seconds || (a.date ? new Date(a.date).getTime() / 1000 : 0) || (a.startDate ? new Date(a.startDate).getTime() / 1000 : 0) || 0;
                const timeB = b.timestamp?.seconds || (b.date ? new Date(b.date).getTime() / 1000 : 0) || (b.startDate ? new Date(b.startDate).getTime() / 1000 : 0) || 0;
                return timeB - timeA;
            });
            setRecords(list);
        };

        // الاستماع الحي للموقف الصباحي اليومي وتوزيع أيام الدوام والإجازات والزمنيات والواجبات والإيفادات والغياب تلقائياً على تبويبات الملف الشخصي
        let unsubMorning: (() => void) | null = null;
        if (MORNING_PROFILE_TABS.has(activeTab)) {
            const qMorning = query(collection(db, 'division_morning_status'), orderBy('date', 'desc'), limit(160));
            unsubMorning = onSnapshot(qMorning, (snap) => {
                const candidateIds = new Set(
                    [employeeId, employeeUserData?.id, employeeUserData?.uid, employeeUserData?.officialId, employeeUserData?.username, user?.uid]
                        .map((x) => String(x || '').trim())
                        .filter(Boolean)
                );
                const seenDates = new Set<string>();
                const extracted: any[] = [];

                snap.docs.forEach((docSnap) => {
                    const st = docSnap.data() as any;
                    const dateStr = String(st?.date || '').trim();
                    if (!dateStr || !Array.isArray(st?.records)) return;
                    const matchedRow = st.records.find((row: any) => {
                        const rId = String(row?.employeeId || '').trim();
                        if (rId && candidateIds.has(rId)) return true;
                        const rName = String(row?.employeeName || '').trim();
                        if (!rName || !empName) return false;
                        return areSameEmployeeNames(rName, empName) || (empNorm && normalizeArabicText(rName) === empNorm);
                    });
                    if (!matchedRow) return;

                    const rowStatus = String(matchedRow.status || 'حضور').trim();
                    const mappedTab = mapMorningStatusToProfileTab(rowStatus);
                    if (mappedTab !== activeTab) return;

                    const dedupeKey = `${dateStr}_${mappedTab}`;
                    if (seenDates.has(dedupeKey)) return;
                    seenDates.add(dedupeKey);

                    const dayName = getArabicDayName(dateStr);
                    const isDirApproved = Boolean(matchedRow.directorApproved);
                    extracted.push({
                        id: `morning_${docSnap.id}_${mappedTab}`,
                        source: 'morning_status',
                        type: mappedTab,
                        employeeId,
                        employeeName: empName || matchedRow.employeeName,
                        department: st.departmentName || employeeUserData?.department || '',
                        date: dateStr,
                        startDate: dateStr,
                        endDate: dateStr,
                        startDayName: dayName,
                        title: `${rowStatus} — يوم ${dayName} (${dateStr})`,
                        details: matchedRow.notes
                            ? `موقف صباحي معتمد (${st.departmentName || ''}) — ملاحظة: ${matchedRow.notes}`
                            : `موقف صباحي معتمد (${st.departmentName || ''}) — ${st.submittedBy ? `مسؤول الشعبة: ${st.submittedBy}` : 'وحدة البصمة'}`,
                        leaveType: mappedTab === 'leaves' || mappedTab === 'sick_leaves' ? rowStatus : null,
                        status: isDirApproved ? 'approved_by_director' : (mappedTab === 'attendance' ? 'active' : 'forwarded_to_director'),
                        stage: isDirApproved ? 'completed' : (mappedTab === 'attendance' ? 'completed' : 'director_review'),
                        statusLabel: isDirApproved
                            ? 'معتمد من مسؤول الشعبة ومدير القسم (الموقف اليومي)'
                            : (mappedTab === 'attendance' ? 'حضور مثبت في الموقف الصباحي اليومي' : 'مثبت في الموقف الصباحي اليومي ووحدة البصمة'),
                        directorApproved: isDirApproved,
                        branchApproved: true,
                        addedBy: st.submittedBy || st.dataEntryBy || 'الموقف الصباحي اليومي',
                    });
                });

                dataMorning = extracted;
                updateAllRecords();
            }, () => {});
        }

        const q1 = query(
            collection(db, 'employee_records'),
            where('employeeId', '==', employeeId),
            where('type', '==', activeTab)
        );

        const q2 = query(
            collection(db, 'central_employee_records'),
            where('targetEmployees', 'array-contains', employeeId),
            where('type', '==', activeTab)
        );
        
        const unsub1 = onSnapshot(q1, (snap1) => {
            data1 = snap1.docs.map(d => ({ id: d.id, ...d.data() }));
            updateAllRecords();
        });

        const unsub2 = onSnapshot(q2, (snap2) => {
            data2 = snap2.docs.map(d => ({ id: d.id, ...d.data() }));
            updateAllRecords();
        });

        let unsub3: (() => void) | null = null;
        let unsub4: (() => void) | null = null;

        if (empName && empName !== employeeId) {
            const q3 = query(
                collection(db, 'employee_records'),
                where('employeeName', '==', empName),
                where('type', '==', activeTab)
            );
            unsub3 = onSnapshot(q3, (snap3) => {
                data3 = snap3.docs.map(d => ({ id: d.id, ...d.data() }));
                updateAllRecords();
            });

            const q4 = query(
                collection(db, 'central_employee_records'),
                where('targetEmployees', 'array-contains', empName),
                where('type', '==', activeTab)
            );
            unsub4 = onSnapshot(q4, (snap4) => {
                data4 = snap4.docs.map(d => ({ id: d.id, ...d.data() }));
                updateAllRecords();
            });
        }
        
        return () => { 
            unsub1(); 
            unsub2(); 
            if (unsub3) unsub3();
            if (unsub4) unsub4();
            if (unsubMorning) unsubMorning();
        };
    }, [activeTab, employeeId, profile?.name, user?.displayName, user?.name, user?.username, user?.uid, profile?.username, employeeUserData?.name]);

    useEffect(() => {
        if (activeTab !== 'committees') return;
        
        const qComm = query(collection(db, 'department_staff_committees'), orderBy('createdAt', 'desc'));
        const unsubComm = onSnapshot(qComm, (snap) => {
            const currentName = (profile?.name || user?.displayName || user?.name || employeeUserData?.name || '').trim();
            const normCurrentName = currentName.replace(/[\u064B-\u065F\u0640]/g, '').trim();
            const currentFirstTwo = normCurrentName.split(/\s+/).slice(0, 2).join(' ');

            const allComms = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            const myComms = allComms.filter((c: any) => {
                const cName = (c.employeeName || '').trim();
                const normCName = cName.replace(/[\u064B-\u065F\u0640]/g, '').trim();
                const cFirstTwo = normCName.split(/\s+/).slice(0, 2).join(' ');

                const matchesId = c.employeeId && (c.employeeId === employeeId || c.employeeId === user?.uid);
                const matchesName = currentName && (
                    normCName.toLowerCase() === normCurrentName.toLowerCase() ||
                    normCName.includes(normCurrentName) ||
                    normCurrentName.includes(normCName) ||
                    (currentFirstTwo && cFirstTwo === currentFirstTwo)
                );
                return matchesId || matchesName;
            });
            setStaffCommittees(myComms);
        }, (err) => {
            console.warn("Error fetching staff committees:", err);
        });

        return () => unsubComm();
    }, [activeTab, employeeId, profile?.name, user?.displayName, user?.name, user?.uid, employeeUserData?.name]);

    const handleSuggestionFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 5 * 1024 * 1024) {
            globalShowAlert('حجم الملف كبير جداً، يرجى اختيار ملف أقل من 5 ميغابايت', 'warning');
            return;
        }

        setSuggestionFileUploading(true);
        try {
            const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
            setSuggestionAttachmentType(isPdf ? 'pdf' : 'image');
            setSuggestionAttachmentName(file.name);
            const compressed = await compressDocumentScan(file);
            setSuggestionAttachment(compressed);
            globalShowAlert('تم إرفاق وثيقة المقترح بنجاح', 'success');
        } catch (err) {
            console.error(err);
            globalShowAlert('فشل إرفاق الملف، يرجى إعادة المحاولة', 'error');
        } finally {
            setSuggestionFileUploading(false);
        }
    };

    const handleAddRecord = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = e.currentTarget;

        let title = '';
        let details = '';
        let leaveType = '';
        let startDate = '';
        let endDate = '';
        let daysCount = '';
        let circumstances = '';
        let alternateEmployee = '';
        let dutyLocation = '';
        let dutyDate = '';
        let hospitalClinic = '';

        if (activeTab === 'leaves') {
            leaveType = (form.elements.namedItem('leaveType') as HTMLSelectElement)?.value || 'إجازة اعتيادية';
            startDate = (form.elements.namedItem('startDate') as HTMLInputElement)?.value || '';
            endDate = (form.elements.namedItem('endDate') as HTMLInputElement)?.value || '';
            daysCount = (form.elements.namedItem('daysCount') as HTMLInputElement)?.value || '1';
            circumstances = (form.elements.namedItem('circumstances') as HTMLSelectElement | HTMLInputElement)?.value || leaveCircumstances || 'عائلية / خاصة';
            alternateEmployee = (form.elements.namedItem('alternateEmployee') as HTMLInputElement)?.value || leaveAlternateEmp || '';
            details = (form.elements.namedItem('details') as HTMLTextAreaElement)?.value || '';
            title = `طلب إجازة (${leaveType}) - ${daysCount} يوم`;
        } else if (activeTab === 'work_duties') {
            title = (form.elements.namedItem('title') as HTMLInputElement)?.value || '';
            dutyLocation = (form.elements.namedItem('location') as HTMLInputElement)?.value || '';
            dutyDate = (form.elements.namedItem('dutyDate') as HTMLInputElement)?.value || '';
            details = (form.elements.namedItem('details') as HTMLTextAreaElement)?.value || '';
            if (!suggestionAttachment) {
                globalShowAlert('يرجى إرفاق ورقة أمر الواجب الرسمي (المرفق إلزامي لإكمال التسجيل)', 'warning');
                return;
            }
        } else if (activeTab === 'sick_leaves') {
            hospitalClinic = (form.elements.namedItem('clinicName') as HTMLInputElement)?.value || '';
            startDate = (form.elements.namedItem('startDate') as HTMLInputElement)?.value || '';
            daysCount = (form.elements.namedItem('daysCount') as HTMLInputElement)?.value || '1';
            details = (form.elements.namedItem('details') as HTMLTextAreaElement)?.value || '';
            title = `إجازة مرضية - ${hospitalClinic || 'المركز الصحي'} (${daysCount} يوم)`;
            if (!suggestionAttachment) {
                globalShowAlert('يرجى إرفاق التقرير الطبي / ورقة المرضية المعتمدة (المرفق إلزامي لإكمال التسجيل)', 'warning');
                return;
            }
        } else if (activeTab === 'suggestions') {
            title = (form.elements.namedItem('title') as HTMLInputElement)?.value || '';
            details = (form.elements.namedItem('details') as HTMLTextAreaElement)?.value || '';
            if (!suggestionAttachment) {
                globalShowAlert('يرجى إرفاق صورة أو ملف يحوي المقترح (المرفق إلزامي لإكمال الإرسال)', 'warning');
                return;
            }
        } else {
            title = (form.elements.namedItem('title') as HTMLInputElement)?.value || '';
            details = (form.elements.namedItem('details') as HTMLTextAreaElement)?.value || '';
        }
        
        try {
            const userDept = normalizeDepartmentName(profile?.department || user?.department || employeeUserData?.department || '');
            const userUnit = profile?.unit || user?.unit || employeeUserData?.unit || '';

            const isLeave = activeTab === 'leaves';
            const isDuty = activeTab === 'work_duties';
            const isSick = activeTab === 'sick_leaves';
            const isSug = activeTab === 'suggestions';

            // هل الموظف صاحب الإجازة مسؤول شعبة؟
            const empTargetRole = employeeUserData?.role || profile?.role || 'employee';
            const empTargetPos = (employeeUserData?.position || profile?.position || '') + ' ' + (employeeUserData?.jobTitle || profile?.jobTitle || '');
            const isApplicantDivisionHead = 
                empTargetRole === 'branch_manager' || 
                empTargetPos.includes('مسؤول شعبة') || 
                empTargetPos.includes('مسؤول الشعبة') ||
                empTargetPos.includes('مدير شعبة');

            // هل القائم بالإرسال مسؤول شعبة أو وكيل يرسل نيابة عن الموظف؟
            const isSubmittedBySupervisor = 
                (user?.uid !== employeeId) && 
                (profile?.role === 'branch_manager' || profile?.role === 'deputy_branch_manager' || (profile?.position && (profile.position.includes('مسؤول') || profile.position.includes('وكيل'))));

            let leaveStage: string | null = (isSug || isLeave) ? 'branch_review' : null;
            let leaveStatus = (isSug || isLeave) ? 'pending_branch' : (isDuty || isSick) ? 'pending_review' : 'active';
            let leaveStatusLabel = isSug ? 'بانتظار مراجعة وتوجيه مسؤول الشعبة' :
                                   isLeave ? 'بانتظار موافقة مسؤول الشعبة أو الوكيل' :
                                   isDuty ? 'بانتظار تدقيق ورقة الواجب' :
                                   isSick ? 'بانتظار تدقيق التقرير الطبي' : '';

            if (isLeave) {
                if (isApplicantDivisionHead) {
                    // إجازة مسؤول الشعبة بموافقة مدير القسم حصراً
                    leaveStage = 'director_review';
                    leaveStatus = 'pending_director';
                    leaveStatusLabel = 'بانتظار موافقة مدير القسم حصراً (إجازة مسؤول شعبة)';
                } else if (isSubmittedBySupervisor) {
                    // مرسلة من قبل مسؤول الشعبة أو الوكيل -> موافقة الشعبة تمت ومحالة للإدارة والبصمة والمدير
                    leaveStage = 'director_review';
                    leaveStatus = 'pending_director';
                    leaveStatusLabel = 'موافقة مسؤول الشعبة/الوكيل (تمت) - محال للإدارة ووحدة البصمة ومدير القسم للموافقة الكلية';
                }
            }

            await addDoc(collection(db, 'employee_records'), {
                employeeId,
                employeeName: employeeUserData?.name || profile?.name || user?.displayName || user?.name || 'موظف',
                userEmail: user?.email || '',
                type: activeTab,
                title,
                details,
                timestamp: serverTimestamp(),
                addedBy: profile?.name || user?.displayName || user?.name || (isAdmin ? 'مدير' : 'الموظف'),
                isSuggestion: isSug,
                department: userDept,
                unit: userUnit,
                attachment: suggestionAttachment || null,
                attachmentName: suggestionAttachmentName || '',
                attachmentType: suggestionAttachmentType,

                // الحقول المخصصة
                leaveType: isLeave ? leaveType : null,
                startDate: isLeave || isSick ? startDate : null,
                endDate: isLeave ? endDate : null,
                daysCount: isLeave || isSick ? daysCount : null,
                circumstances: isLeave ? circumstances : null,
                alternateEmployee: isLeave ? alternateEmployee : null,
                startDayName: isLeave ? getArabicDayName(startDate) : null,
                endDayName: isLeave ? getArabicDayName(endDate || startDate) : null,
                dutyLocation: isDuty ? dutyLocation : null,
                dutyDate: isDuty ? dutyDate : null,
                hospitalClinic: isSick ? hospitalClinic : null,

                stage: leaveStage,
                status: leaveStatus,
                statusLabel: leaveStatusLabel,
                isDivisionHeadLeave: isApplicantDivisionHead,
                submittedBySupervisor: isSubmittedBySupervisor,
                visibleToAdmin: isSug || isLeave || isDuty || isSick,
                forwardedToDirector: leaveStage === 'director_review',
                branchHeadNotes: isSubmittedBySupervisor ? `تم التقديم والاعتماد من قبل مسؤول الشعبة/الوكيل (${profile?.name || 'المسؤول'})` : '',
                directorNotes: ''
            });
            setShowAddModal(false);
            setSuggestionAttachment(null);
            setSuggestionAttachmentName('');
            globalShowAlert(
                isSug ? 'تم إرسال المقترح بنجاح إلى مسؤول الشعبة مع إشعار شعبة الإدارة بالموضوع' :
                isLeave ? (
                    isApplicantDivisionHead ? 'تم إرسال طلب الإجازة بنجاح إلى مدير القسم حصراً للمصادقة الكلية' :
                    isSubmittedBySupervisor ? 'تم إرسال الإجازة من قبل المسؤول/الوكيل بنجاح وإحالتها للإدارة ووحدة البصمة ومدير القسم للموافقة الكلية' :
                    'تم إرسال طلب الإجازة إلى مسؤول الشعبة أو الوكيل للموافقة تمهيداً للإدارة ووحدة البصمة ومدير القسم'
                ) :
                isDuty ? 'تم تسجيل واجب العمل مع ورقة أمر الواجب المرفقة بنجاح' :
                isSick ? 'تم تسجيل الإجازة المرضية مع التقرير الطبي بنجاح' :
                'تمت الإضافة بنجاح', 
                'success'
            );
            try {
                const tabTitle = tabs.find(t => t.id === activeTab)?.title || activeTab;
                const actionLabel = 
                    isSug ? 'تقديم مقترح (الملف الشخصي)' : 
                    isLeave ? 'طلب إجازة (الملف الشخصي)' : 
                    isDuty ? 'تسجيل واجب عمل (الملف الشخصي)' : 
                    isSick ? 'تسجيل إجازة مرضية (الملف الشخصي)' : 
                    `إضافة حقل/سجل بالملف الشخصي (${tabTitle})`;

                await logActivity(
                    profile || user,
                    actionLabel,
                    `إضافة بالملف الشخصي: ${title}${details ? ` - ${details.slice(0, 80)}` : ''} في تبويب (${tabTitle})`,
                    {
                        uid: employeeId,
                        userId: employeeId,
                        employeeId,
                        type: activeTab,
                        title,
                        category: 'الملف الشخصي'
                    }
                );
            } catch (logErr) {
                console.warn('Logging employee record failed:', logErr);
            }
        } catch (error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء الإضافة', 'error');
        }
    };

    const handleDelete = async (id: string, isCentral: boolean) => {
        globalShowConfirm(isCentral ? 'هذا سجل مركزي. لا يمكن حذفه من ملف الموظف مباشرة، يرجى حذفه من لوحة الإدارة المركزية.' : 'هل أنت متأكد من الحذف؟', async () => {
            if (isCentral) return;
            await deleteDoc(doc(db, 'employee_records', id));
            globalShowAlert('تم الحذف', 'success');
            try {
                await logActivity(
                    profile || user,
                    'حذف سجل من الملف الشخصي',
                    `قام المستخدم بحذف سجل من ملف (${profile?.name || user?.name || employeeId})`,
                    { uid: employeeId, userId: employeeId, employeeId, recordId: id }
                );
            } catch {}
        });
    };

    const handlePasswordChange = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newPassword.length < 6) {
            globalShowAlert('يجب أن لا تقل كلمة المرور عن 6 أحرف أو أرقام', 'warning');
            return;
        }
        if (newPassword !== confirmPassword) {
            globalShowAlert('كلمتا المرور غير متطابقتين', 'error');
            return;
        }

        setPasswordLoading(true);
        try {
            const currentFirebaseUser = auth.currentUser;
            let token = '';
            if (currentFirebaseUser) {
                token = await currentFirebaseUser.getIdToken(true);
            } else if (typeof user?.getIdToken === 'function') {
                token = await user.getIdToken();
            }

            if (!token) {
                throw new Error('تعذر الحصول على رمز المصادقة، يرجى تسجيل الدخول مجدداً');
            }

            const targetUid = user?.uid || currentFirebaseUser?.uid;
            const res = await fetch('/api/admin/reset-password', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ uid: targetUid, newPassword })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'فشلت عملية تحديث كلمة المرور');

            // Log activity
            try {
                await logActivity(
                    profile || user,
                    'تغيير كلمة المرور',
                    `قام الموظف (${profile?.name || user?.name || user?.email || targetUid}) بتغيير كلمة المرور لحسابه الشخصي`,
                    { uid: targetUid, userId: targetUid, employeeId: targetUid }
                );
            } catch (logErr) {
                console.warn('Log activity error:', logErr);
            }

            setNewPassword('');
            setConfirmPassword('');
            globalShowAlert('تم تحديث كلمة المرور بنجاح!', 'success');
        } catch (error: any) {
            console.error('Password change error:', error);
            globalShowAlert(error.message || 'حدث خطأ أثناء تحديث كلمة المرور', 'error');
        } finally {
            setPasswordLoading(false);
        }
    };

    const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const compressed = await compressImage(file);
            setPhotoPreview(compressed);
        } catch (error) {
            globalShowAlert('فشل في معالجة الصورة المختارة', 'error');
        }
    };

    const [savedPhoto, setSavedPhoto] = useState<string | null>(null);

    const handlePhotoSave = async () => {
        if (!photoPreview || !user?.uid) return;
        setPhotoLoading(true);
        try {
            // 1. Update Firestore user profile
            await updateDoc(doc(db, 'users_login', user.uid), { photoURL: photoPreview });

            // 2. Cache in localStorage so UI components immediately reflect the change
            if (typeof window !== 'undefined') {
                localStorage.setItem('opdc_cached_photo', photoPreview);
                const profileCacheKey = `opdc_profile_${user.uid}`;
                const cachedRaw = localStorage.getItem(profileCacheKey);
                if (cachedRaw) {
                    try {
                        const parsed = JSON.parse(cachedRaw);
                        parsed.photoURL = photoPreview;
                        localStorage.setItem(profileCacheKey, JSON.stringify(parsed));
                    } catch {}
                }
            }

            // 3. Try Firebase Auth updateProfile only if it's a valid http/https URL
            if (photoPreview.startsWith('http://') || photoPreview.startsWith('https://')) {
                try {
                    const fbUser = auth.currentUser;
                    if (fbUser) {
                        await updateProfile(fbUser, { photoURL: photoPreview });
                    }
                } catch (authErr) {
                    console.warn('Firebase Auth photoURL update skipped:', authErr);
                }
            }

            setSavedPhoto(photoPreview);
            setPhotoPreview(null);
            globalShowAlert('تم تحديث الصورة الشخصية بنجاح!', 'success');
            try {
                await logActivity(
                    profile || user,
                    'تحديث الصورة الشخصية',
                    `قام الموظف (${profile?.name || user?.name || user?.email || user.uid}) بتحديث الصورة الشخصية لملفه`,
                    { uid: user.uid, userId: user.uid, employeeId: user.uid }
                );
            } catch (logErr) {}
        } catch (error: any) {
            console.error('Error saving photo:', error);
            globalShowAlert(error?.message ? `حدث خطأ: ${error.message}` : 'حدث خطأ أثناء حفظ الصورة', 'error');
        } finally {
            setPhotoLoading(false);
        }
    };

    const currentDisplayPhoto = photoPreview || savedPhoto || profile?.photoURL || user?.photoURL || null;

    return (
        <div className="space-y-6">
            {activeTab === 'home' ? (
                <>
                    {onBack && (
                        <button onClick={onBack} className="mb-4 flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                            <ArrowRight className="w-4 h-4" /> العودة لقائمة الموظفين
                        </button>
                    )}

                    {/* تنبيه النواقص اليومية في الاستمارات — لا يظهر إلا بعد اكتمال تحميل الاستمارات المرسلة منعاً للوميض الخاطئ */}
                    {formSubmissionsLoaded && officialMissingFields.length > 0 && (
                        <div className="mb-5 p-4 sm:p-5 rounded-3xl bg-gradient-to-l from-amber-500/15 via-orange-500/10 to-rose-500/10 border-2 border-amber-400/50 dark:border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
                            <div className="flex items-start gap-3">
                                <div className="w-11 h-11 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                                    <AlertCircle className="w-6 h-6" />
                                </div>
                                <div>
                                    <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                                        يوجد ({officialMissingFields.length}) حقل ناقص في الاستمارات المطلوبة منك من الإدارة
                                    </h4>
                                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                                        تمت تعبئة بياناتك المتوفرة تلقائياً من جدول الملاك، والمتبقي: <span className="text-amber-700 dark:text-amber-300">{officialMissingFields.slice(0, 5).map(f => f.label).join('، ')}{officialMissingFields.length > 5 ? ' ...' : ''}</span>
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => handleTabClick('forms')}
                                className="px-5 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-amber-500/20 shrink-0 transition-all"
                            >
                                إكمال البيانات الآن
                            </button>
                        </div>
                    )}

                    {/* بطاقة بيانات الموظف الموزعة تلقائياً حسب جدول الملاك في وحدة الجودة */}
                    {mergedStaffSource.name && (() => {
                        const dobParts = [
                            readSheetField(['المواليد_يوم']),
                            readSheetField(['المواليد_شهر']),
                            readSheetField(['المواليد_سنة']),
                        ].filter(Boolean);
                        const dobStr = dobParts.length ? dobParts.join('/') : '';
                        const actualService = computeService(mergedStaffSource, 'actual');
                        const fullService = computeService(mergedStaffSource, 'full');
                        const sections = [
                            {
                                title: 'هوية الموظف والمعلومات الشخصية',
                                tone: 'border-cyan-500/30 bg-cyan-500/5',
                                badge: 'text-cyan-700 dark:text-cyan-300',
                                items: [
                                    { label: 'الاسم الرباعي واللقب', val: readSheetField(['الاسم_الرباعي_واللقب'], ['name']) },
                                    { label: 'اسم الأم الثلاثي', val: readSheetField(['اسم_الام_الثلاثي']) },
                                    { label: 'الجنس', val: readSheetField(['الجنس']) },
                                    { label: 'تاريخ التولد', val: dobStr },
                                    { label: 'الحالة الاجتماعية', val: readSheetField(['حالة_الاجتماعية']) },
                                    { label: 'رقم البطاقة الموحدة', val: readSheetField(['رقم_البطاقة_الموحدة']) },
                                    { label: 'القومية / الديانة', val: [readSheetField(['القومية']), readSheetField(['الديانة'])].filter(Boolean).join(' / ') },
                                    { label: 'رقم الهاتف / فصيلة الدم', val: [readSheetField(['رقم_الهاتف'], ['f_phone', 'phone']), readSheetField(['فصيلة_الدم'], ['f_blood'])].filter(Boolean).join(' • ') },
                                ],
                            },
                            {
                                title: 'البيانات الوظيفية والخدمة',
                                tone: 'border-emerald-500/30 bg-emerald-500/5',
                                badge: 'text-emerald-700 dark:text-emerald-300',
                                items: [
                                    { label: 'نوع التعيين / الحالة', val: [mergedStaffSource.employmentType || readSheetField(['صفة_الموظف']), mergedStaffSource.employmentStatus].filter(Boolean).join(' — ') },
                                    { label: 'الرقم الوظيفي / رقم الموظف', val: readSheetField(['الرقم_الوظيفي_الموحد', 'رقم_الموظف']) },
                                    { label: 'الدرجة الوظيفية', val: readSheetField(['الدرجة_الوظيفية'], ['grade']) },
                                    { label: 'العنوان الوظيفي', val: readSheetField(['العنوان_الوظيفي'], ['jobTitle']) },
                                    { label: 'الشعبة / الوحدة', val: [readSheetField(['الشعبة'], ['department']), readSheetField(['الوحدة'], ['unit'])].filter(Boolean).join(' / ') },
                                    { label: 'المنصب / المسؤولية', val: readSheetField(['المنصب', 'اسم_المسؤولية'], ['position']) },
                                    { label: 'تاريخ التعيين', val: readSheetField(['تاريخ_تعيين_الموظف', 'تاريخ_التعيين']) },
                                    { label: 'الخدمة الفعلية / الكاملة', val: [actualService, fullService && fullService !== actualService ? `الكاملة: ${fullService}` : ''].filter(Boolean).join(' | ') },
                                ],
                            },
                            {
                                title: 'التحصيل الدراسي والاختصاص',
                                tone: 'border-indigo-500/30 bg-indigo-500/5',
                                badge: 'text-indigo-700 dark:text-indigo-300',
                                items: [
                                    { label: 'التحصيل الدراسي', val: readSheetField(['التحصيل_الدراسي'], ['education']) },
                                    { label: 'الاختصاص العام', val: readSheetField(['الاختصاص_العام']) },
                                    { label: 'الاختصاص الدقيق', val: readSheetField(['الاختصاص_الدقيق']) },
                                    { label: 'الجامعة / المعهد', val: readSheetField(['اسم_الجامعة_المعهد', 'الجهة_المانحة_للشهادة']) },
                                    { label: 'نوع الدراسة', val: readSheetField(['نوع_الدراسة']) },
                                    { label: 'الشهادة أثناء الوظيفة', val: readSheetField([], ['f_inServiceDegree']) },
                                ],
                            },
                            {
                                title: 'السكن والبطاقة التموينية',
                                tone: 'border-amber-500/30 bg-amber-500/5',
                                badge: 'text-amber-700 dark:text-amber-300',
                                items: [
                                    { label: 'عنوان السكن', val: readSheetField(['عنوان_السكن']) },
                                    { label: 'المحافظة / القضاء / الناحية', val: [readSheetField(['المحافظات'], ['f_resGov']), readSheetField([], ['f_resDistrict']), readSheetField([], ['f_resSub'])].filter(Boolean).join(' — ') },
                                    { label: 'محلة / زقاق / دار', val: readSheetField(['محلة_زقاق_دار']) },
                                    { label: 'رقم البطاقة التموينية', val: readSheetField(['رقم_البطاقة_تموينية']) },
                                    { label: 'المركز التمويني', val: [readSheetField(['اسم_المركز_التمويني']), readSheetField(['رقم_المركز_التمويني'])].filter(Boolean).join(' — ') },
                                    { label: 'جهة الإصدار', val: readSheetField(['جهة_الاصدار']) },
                                ],
                            },
                        ];
                        return (
                            <div className="mb-6 rounded-3xl border border-slate-200 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/70 p-4 sm:p-5 shadow-sm">
                                <div className="flex items-center justify-between gap-3 mb-3">
                                    <div className="flex items-center gap-2.5">
                                        <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                                            <FileSpreadsheet className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                                                بياناتي حسب جدول الملاك (وحدة الجودة)
                                            </h3>
                                            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                                تتوزع تلقائياً في ملفك الشخصي وتُستخدم لتعبئة استمارات الإدارة تلقائياً
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                    {isOwnProfile && (
                                        <OfficialSignatureButton user={user} profile={profile} compact label="توقيعي الرسمي" />
                                    )}
                                    {staffSheetLoaded && formSubmissionsLoaded && isOwnProfile && selfFillRowId && (
                                        <button type="button" onClick={openSelfEditModal}
                                            className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
                                                selfFillMissing.length > 0
                                                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                            }`}>
                                            {selfFillMissing.length > 0
                                                ? `إكمال وتعديل بياناتي (${selfFillMissing.length} ناقص)`
                                                : 'تعديل وتصحيح بياناتي (متزامن مع الملاك)'}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setShowStaffSheetCard(v => !v)}
                                        className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                                    >
                                        {showStaffSheetCard ? 'إخفاء التفاصيل' : 'عرض التفاصيل'}
                                    </button>
                                    </div>
                                </div>
                                {selfFillOpen && typeof document !== 'undefined' && createPortal(
                                    <div className="fixed inset-0 z-[10040] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => !selfFillSaving && setSelfFillOpen(false)}>
                                        <div role="dialog" aria-modal="true" dir="rtl" onClick={(e) => e.stopPropagation()}
                                            className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-4 sm:p-6 shadow-2xl">
                                            <div className="flex items-start justify-between gap-3 mb-1">
                                                <h3 className="text-lg font-black text-slate-900 dark:text-white">تعديل وإكمال بياناتي الشخصية (تزامن مباشر مع جدول الملاك)</h3>
                                                <button type="button" onClick={() => setSelfFillOpen(false)} className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300" aria-label="إغلاق"><X className="w-4 h-4" /></button>
                                            </div>
                                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-4">
                                                يمكنك ملء النواقص أو تصحيح أي معلومة غير دقيقة — تُحفظ التعديلات مباشرةً وتتزامن تلقائياً مع جدول الملاك والاستمارات والملف الشخصي.
                                            </p>
                                            <div className="space-y-4">
                                                <div>
                                                    <h4 className="text-xs font-black text-emerald-600 dark:text-emerald-400 mb-2">البيانات الأساسية والوظيفية:</h4>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                        {[
                                                            { k: '__top_phone', label: 'رقم الهاتف', type: 'tel' },
                                                            { k: '__top_education', label: 'التحصيل الدراسي', type: 'text' },
                                                            { k: '__top_jobTitle', label: 'العنوان الوظيفي', type: 'text' },
                                                            { k: '__top_birthDate', label: 'تاريخ التولد', type: 'text' },
                                                            { k: '__top_hireDate', label: 'تاريخ التعيين / المباشرة', type: 'text' },
                                                            { k: '__top_grade', label: 'الدرجة الوظيفية', type: 'text' },
                                                            { k: '__top_stage', label: 'المرحلة', type: 'text' },
                                                        ].map((tf) => (
                                                            <label key={tf.k} className="block">
                                                                <span className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1">{tf.label}</span>
                                                                <input
                                                                    type={tf.type}
                                                                    value={selfFillVals[tf.k] || ''}
                                                                    maxLength={200}
                                                                    onChange={(e) => setSelfFillVals((p) => ({ ...p, [tf.k]: e.target.value }))}
                                                                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white px-3 py-2 text-sm font-bold"
                                                                />
                                                            </label>
                                                        ))}
                                                    </div>
                                                </div>

                                                <div>
                                                    <h4 className="text-xs font-black text-cyan-600 dark:text-cyan-400 mb-2">البيانات الشخصية والأحوال والسكن:</h4>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                        {SELF_FILL_FIELDS.map((f) => (
                                                            <label key={f.key} className="block">
                                                                <span className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1">{f.label}</span>
                                                                {f.type === 'select' && f.options ? (
                                                                    <select value={selfFillVals[f.key] || ''} onChange={(e) => setSelfFillVals((p) => ({ ...p, [f.key]: e.target.value }))}
                                                                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white px-3 py-2 text-sm font-bold">
                                                                        <option value="">— اختر —</option>
                                                                        {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                                                                    </select>
                                                                ) : (
                                                                    <input type={f.type === 'tel' ? 'tel' : 'text'} inputMode={f.type === 'tel' ? 'tel' : undefined} value={selfFillVals[f.key] || ''} maxLength={300}
                                                                        onChange={(e) => setSelfFillVals((p) => ({ ...p, [f.key]: e.target.value }))}
                                                                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white px-3 py-2 text-sm font-bold" />
                                                                )}
                                                            </label>
                                                        ))}
                                                    </div>
                                                </div>

                                                {Object.keys((mergedStaffSource as any)?.extraFormFields || {}).length > 0 && (
                                                    <div>
                                                        <h4 className="text-xs font-black text-purple-600 dark:text-purple-400 mb-2">حقول إضافية من الاستمارات (متزامنة مع الملاك):</h4>
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                            {Object.entries((mergedStaffSource as any).extraFormFields).map(([ek, obj]: [string, any]) => (
                                                                <label key={ek} className="block">
                                                                    <span className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1">{obj?.label || ek}</span>
                                                                    <input
                                                                        type="text"
                                                                        value={selfFillVals[`__extra_${ek}`] ?? obj?.value ?? ''}
                                                                        maxLength={300}
                                                                        onChange={(e) => setSelfFillVals((p) => ({ ...p, [`__extra_${ek}`]: e.target.value }))}
                                                                        className="w-full rounded-xl border border-purple-300 dark:border-purple-700/70 bg-white dark:bg-slate-950 text-slate-900 dark:text-white px-3 py-2 text-sm font-bold"
                                                                    />
                                                                </label>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                            <div className="flex justify-end gap-2 mt-5">
                                                <button type="button" onClick={() => setSelfFillOpen(false)} disabled={selfFillSaving} className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-black text-slate-700 dark:text-slate-200 cursor-pointer">إلغاء</button>
                                                <button type="button" onClick={submitSelfFill} disabled={selfFillSaving} className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black disabled:opacity-60 cursor-pointer">{selfFillSaving ? 'جاري الحفظ والمزامنة...' : 'حفظ ومزامنة مع جدول الملاك'}</button>
                                            </div>
                                        </div>
                                    </div>,
                                    document.body
                                )}
                                {showStaffSheetCard && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mt-3">
                                        {sections.map((sec) => (
                                            <div key={sec.title} className={`rounded-2xl border p-3.5 ${sec.tone}`}>
                                                <h4 className={`text-xs font-black mb-2.5 ${sec.badge}`}>{sec.title}</h4>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                    {sec.items.map((it) => (
                                                        <div key={it.label} className="bg-white/80 dark:bg-slate-950/60 rounded-xl px-2.5 py-1.5 border border-slate-200/70 dark:border-slate-800/80">
                                                            <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">{it.label}</div>
                                                            <div className={`text-xs font-black mt-0.5 break-words ${it.val ? 'text-slate-900 dark:text-white' : (staffSheetLoaded && formSubmissionsLoaded ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400')}`}>
                                                                {it.val || (staffSheetLoaded && formSubmissionsLoaded
                                                                    ? (isOwnProfile && selfFillRowId
                                                                        ? <button type="button" onClick={openSelfEditModal} className="underline decoration-dotted">غير مسجل (ناقص) — اضغط للإكمال</button>
                                                                        : 'غير مسجل (ناقص)')
                                                                    : '—')}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        ))}
                                        {Object.keys((mergedStaffSource as any)?.extraFormFields || {}).length > 0 && (
                                            <div className="rounded-2xl border p-3.5 md:col-span-2 bg-purple-50/70 dark:bg-purple-950/25 border-purple-200 dark:border-purple-800/60">
                                                <h4 className="text-xs font-black mb-2.5 text-purple-700 dark:text-purple-300">
                                                    حقول إضافية من الاستمارات (متزامنة تلقائياً مع جدول الملاك)
                                                </h4>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                                    {Object.entries((mergedStaffSource as any).extraFormFields).map(([ek, obj]: [string, any]) => (
                                                        <div key={ek} className="bg-white/80 dark:bg-slate-950/60 rounded-xl px-2.5 py-1.5 border border-purple-200/70 dark:border-purple-800/60">
                                                            <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">{obj?.label || ek}</div>
                                                            <div className="text-xs font-black mt-0.5 break-words text-slate-900 dark:text-white">{obj?.value || '—'}</div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })()}
                    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6 justify-center">
                        {tabs.filter(tab => !(tab as any).hiddenOnHome).map(tab => (
                            <div key={tab.id} onClick={() => handleTabClick(tab.id)}>
                                <HomeCard id={tab.id} title={tab.title} icon={tab.icon} bg={tab.bg} borderC={tab.bg.replace('/20', '/50')} />
                            </div>
                        ))}
                    </div>
                </>
            ) : activeTab === 'password_change' ? (
                <div className="max-w-xl mx-auto bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl shadow-xl border border-slate-200 dark:border-slate-700 animate-in fade-in duration-300">
                    <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-200 dark:border-slate-700">
                        <button onClick={handleBackClick} className="p-2 bg-slate-100 dark:bg-slate-700 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors">
                            <ArrowRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                        </button>
                        <div className="h-10 w-10 rounded-xl bg-amber-500/20 flex items-center justify-center">
                            <Key className="w-5 h-5 text-amber-500" />
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-slate-800 dark:text-white">تبديل كلمة المرور</h3>
                            <p className="text-xs font-bold text-slate-400">تحديث كلمة المرور لحسابك الشخصي</p>
                        </div>
                    </div>

                    <form onSubmit={handlePasswordChange} className="space-y-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">كلمة المرور الجديدة</label>
                            <input 
                                type="password" 
                                required 
                                minLength={6}
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                placeholder="••••••••" 
                                className="w-full h-12 rounded-2xl border border-slate-300 dark:border-slate-600 bg-white/80 dark:bg-slate-900/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500" 
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">تأكيد كلمة المرور الجديدة</label>
                            <input 
                                type="password" 
                                required 
                                minLength={6}
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="••••••••" 
                                className="w-full h-12 rounded-2xl border border-slate-300 dark:border-slate-600 bg-white/80 dark:bg-slate-900/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500" 
                            />
                        </div>

                        <button 
                            type="submit" 
                            disabled={passwordLoading}
                            className="w-full h-12 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/30 transition-all disabled:opacity-50 mt-6"
                        >
                            {passwordLoading ? 'جاري التحديث...' : 'تحديث كلمة المرور'}
                        </button>
                    </form>
                </div>
            ) : activeTab === 'profile_photo' ? (
                <div className="max-w-xl mx-auto bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl shadow-xl border border-slate-200 dark:border-slate-700 animate-in fade-in duration-300">
                    <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-200 dark:border-slate-700">
                        <button onClick={handleBackClick} className="p-2 bg-slate-100 dark:bg-slate-700 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors">
                            <ArrowRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                        </button>
                        <div className="h-10 w-10 rounded-xl bg-cyan-500/20 flex items-center justify-center">
                            <UserCircle className="w-5 h-5 text-cyan-500" />
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-slate-800 dark:text-white">تبديل صورة الملف الشخصي</h3>
                            <p className="text-xs font-bold text-slate-400">تغيير الصورة الشخصية لحسابك</p>
                        </div>
                    </div>

                    <div className="flex flex-col items-center gap-6">
                        <div className="relative group">
                            <div className="h-32 w-32 rounded-full border-4 border-cyan-500/30 shadow-2xl overflow-hidden flex items-center justify-center bg-slate-100 dark:bg-slate-900">
                                {currentDisplayPhoto ? (
                                    <img src={currentDisplayPhoto} alt="Profile" className="w-full h-full object-cover" />
                                ) : (
                                    <UserCircle className="w-full h-full text-slate-400" />
                                )}
                            </div>
                        </div>

                        <input 
                            type="file" 
                            ref={fileInputRef} 
                            accept="image/*" 
                            className="hidden" 
                            onChange={handlePhotoSelect} 
                        />

                        <button 
                            type="button" 
                            onClick={() => fileInputRef.current?.click()} 
                            className="px-6 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-bold text-sm flex items-center gap-2 transition-colors"
                        >
                            <UploadCloud className="w-4 h-4" /> اختيار صورة من الجهاز
                        </button>

                        {photoPreview && photoPreview !== (profile?.photoURL || user?.photoURL) && (
                            <button 
                                type="button" 
                                onClick={handlePhotoSave}
                                disabled={photoLoading}
                                className="w-full h-12 rounded-2xl bg-cyan-600 hover:bg-cyan-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/30 transition-all disabled:opacity-50"
                            >
                                {photoLoading ? 'جاري حفظ الصورة...' : 'حفظ الصورة الجديدة'}
                            </button>
                        )}
                    </div>
                </div>
            ) : (activeTab === 'activity_log' || activeTab === 'activity_logs') ? (
                <div className="max-w-4xl mx-auto bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl shadow-xl border border-slate-200 dark:border-slate-700 animate-in fade-in duration-300">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-200 dark:border-slate-700">
                        <div className="flex items-center gap-3">
                            <button onClick={handleBackClick} className="p-2 bg-slate-100 dark:bg-slate-700 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors">
                                <ArrowRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                            </button>
                            <div className="h-10 w-10 rounded-xl bg-sky-500/20 flex items-center justify-center">
                                <Activity className="w-5 h-5 text-sky-500" />
                            </div>
                            <div>
                                <h3 className="text-xl font-black text-slate-800 dark:text-white">سجل نشاطاتي وعملياتي</h3>
                                <p className="text-xs font-bold text-slate-400">توثيق جميع الحركات والعمليات المنفذة في النظام</p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                            {/* Date Filter Buttons */}
                            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-black">
                                <button
                                    type="button"
                                    onClick={() => setLogDateFilter('today')}
                                    className={`px-3 py-1.5 rounded-lg transition-all ${
                                        logDateFilter === 'today'
                                            ? 'bg-sky-600 text-white shadow-sm'
                                            : 'text-slate-600 dark:text-slate-400 hover:text-sky-500'
                                    }`}
                                >
                                    اليوم (الافتراضي) ({todayEmployeeLogsCount})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setLogDateFilter('3days')}
                                    className={`px-3 py-1.5 rounded-lg transition-all ${
                                        logDateFilter === '3days'
                                            ? 'bg-sky-600 text-white shadow-sm'
                                            : 'text-slate-600 dark:text-slate-400 hover:text-sky-500'
                                    }`}
                                >
                                    آخر 3 أيام
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setLogDateFilter('7days')}
                                    className={`px-3 py-1.5 rounded-lg transition-all ${
                                        logDateFilter === '7days'
                                            ? 'bg-sky-600 text-white shadow-sm'
                                            : 'text-slate-600 dark:text-slate-400 hover:text-sky-500'
                                    }`}
                                >
                                    آخر أسبوع
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setLogDateFilter('all')}
                                    className={`px-3 py-1.5 rounded-lg transition-all ${
                                        logDateFilter === 'all'
                                            ? 'bg-sky-600 text-white shadow-sm'
                                            : 'text-slate-600 dark:text-slate-400 hover:text-sky-500'
                                    }`}
                                >
                                    كافة الفترات ({employeeLogs.length})
                                </button>
                            </div>

                            <div className="relative">
                                <select
                                    value={logCategoryFilter}
                                    onChange={e => setLogCategoryFilter(e.target.value)}
                                    className="h-10 px-3 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-black text-slate-700 dark:text-slate-200 focus:outline-none focus:border-sky-500 cursor-pointer shadow-sm"
                                >
                                    <option value="all">كافة الإجراءات والأنواع</option>
                                    <optgroup label="─── تسجيل الدخول والحساب ───">
                                        <option value="login">🟢 تسجيلات الدخول للنظام</option>
                                        <option value="logout">⚪ تسجيلات الخروج من النظام</option>
                                        <option value="password">🔑 تغيير وإعادة تعيين كلمة المرور</option>
                                        <option value="profile">👤 حركات وتحديثات الملف الشخصي والصورة</option>
                                    </optgroup>
                                    <optgroup label="─── المواقف اليومية والشهرية والمرفقات ───">
                                        <option value="daily_morning">🌅 إدخال وإرسال المواقف اليومية والصباحية</option>
                                        <option value="monthly_reports">📅 إدخال وتدقيق المواقف الشهرية والدورية</option>
                                        <option value="attachments">📎 إرفاق وسحب المستندات والوثائق والسكنر</option>
                                    </optgroup>
                                    <optgroup label="─── البريد والمراسلات ───">
                                        <option value="mail_read">👁️ قراءة ومعاينة الكتب والبريد</option>
                                        <option value="mail_forward">↗️ تحويل وإحالة الكتب والتوجيهات</option>
                                        <option value="signatures">✍️ التواقيع والمصادقات والتهميش</option>
                                        <option value="issuance">⚡ إصدار وتصدير الكتب (رقم الصادر)</option>
                                    </optgroup>
                                    <optgroup label="─── التقارير والمقترحات والبيانات ───">
                                        <option value="excel">📊 تنزيل وتصدير ملفات الإكسل</option>
                                        <option value="suggestions">💡 تقديم المقترحات والأفكار</option>
                                        <option value="data_add">➕ إضافة بيانات وسجلات ومعاملات</option>
                                        <option value="data_edit">✏️ تعديل وتحديث البيانات</option>
                                        <option value="data_delete">🗑️ حذف البيانات والبريد والمستندات</option>
                                    </optgroup>
                                </select>
                            </div>
                            <span className="px-3 py-1 bg-sky-500/10 text-sky-500 border border-sky-500/20 rounded-xl text-xs font-black">
                                {filteredEmployeeLogs.length} حركة
                            </span>
                        </div>
                    </div>

                    {logsLoading ? (
                        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                            <div className="w-8 h-8 border-3 border-sky-500 border-t-transparent rounded-full animate-spin mb-3" />
                            <p className="text-sm font-bold">جاري تحميل سجل النشاطات...</p>
                        </div>
                    ) : filteredEmployeeLogs.length === 0 ? (
                        <div className="text-center py-16 text-slate-400">
                            <Activity className="w-12 h-12 mx-auto mb-3 opacity-30 text-sky-400" />
                            <p className="text-base font-bold text-slate-600 dark:text-slate-300">
                                {employeeLogs.length === 0 ? 'لا توجد حركات مسجلة حتى الآن' : 'لا توجد حركات تطابق هذا الإجراء أو الفترة المختارة'}
                            </p>
                            <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                                {employeeLogs.length === 0 
                                    ? 'يتم هنا توثيق عمليات تسجيل الدخول والخروج، قراءة وتوجيه الكتب، إضافة السجلات والمقترحات، وتغيير كلمة المرور' 
                                    : 'يمكنك اختيار "كافة الفترات" لعرض كامل النشاطات المسجلة عبر كافة الأيام'}
                            </p>
                            {logDateFilter === 'today' && employeeLogs.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setLogDateFilter('all')}
                                    className="mt-4 px-4 py-2 bg-sky-500/15 hover:bg-sky-500/25 text-sky-600 dark:text-sky-300 border border-sky-500/30 rounded-xl text-xs font-black transition-all"
                                >
                                    عرض كافة الحركات السابقة ({employeeLogs.length} حركة)
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {filteredEmployeeLogs.map((log: any) => {
                                const actionDate = formatLogStamp(log).full;
                                
                                const act = (log.action || log.activity || '').toLowerCase();
                                const isLogout = act.includes('خروج');
                                const isLogin = !isLogout && act.includes('دخول');
                                const isPass = act.includes('مرور') || act.includes('password');
                                const isSuggest = act.includes('مقترح') || act.includes('اقتراح');
                                const isExcel = act.includes('إكسل') || act.includes('اكسل');
                                const isRead = act.includes('قراءة') || act.includes('معاينة') || act.includes('اطلاع');
                                const isForward = act.includes('تحويل') || act.includes('إحالة') || act.includes('احالة') || act.includes('توجيه');
                                const isSign = act.includes('توقيع') || act.includes('مصادقة') || act.includes('هامش') || act.includes('تهميش');
                                const isIssue = act.includes('صادر') || act.includes('تصدير');
                                const isDelete = act.includes('حذف');
                                const isEdit = act.includes('تعديل') || act.includes('تحديث');
                                const isAdd = act.includes('إضافة') || act.includes('اضافة');
                                const isProfile = !isLogin && !isLogout && (act.includes('شخصي') || act.includes('صورة') || act.includes('ملف'));
                                const isMail = act.includes('كتاب') || act.includes('بريد');

                                const badgeColor = isLogout ? 'bg-slate-500/10 text-slate-500 border-slate-500/30'
                                    : isLogin ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                                    : isPass ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                    : isSuggest ? 'bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border-yellow-500/30'
                                    : isExcel ? 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border-teal-500/30'
                                    : isRead ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30'
                                    : isForward ? 'bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/30'
                                    : isSign ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                    : isIssue ? 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30'
                                    : isProfile ? 'bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/30'
                                    : isDelete ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
                                    : isEdit ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/30'
                                    : isAdd ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                                    : isMail ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30'
                                    : 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30';

                                const itemIcon = isLogout ? <LogOut className="w-4 h-4 text-slate-500" />
                                    : isLogin ? <LogIn className="w-4 h-4 text-emerald-500" />
                                    : isPass ? <Key className="w-4 h-4 text-amber-500" />
                                    : isSuggest ? <Lightbulb className="w-4 h-4 text-yellow-500" />
                                    : isExcel ? <FileSpreadsheet className="w-4 h-4 text-teal-500" />
                                    : isRead ? <Eye className="w-4 h-4 text-blue-500" />
                                    : isForward ? <Send className="w-4 h-4 text-violet-500" />
                                    : isSign ? <PenTool className="w-4 h-4 text-amber-500" />
                                    : isIssue ? <Send className="w-4 h-4 text-sky-500" />
                                    : isProfile ? <UserCircle className="w-4 h-4 text-pink-500" />
                                    : isDelete ? <Trash2 className="w-4 h-4 text-rose-500" />
                                    : <Activity className="w-4 h-4 text-sky-500" />;

                                return (
                                    <div key={log.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-900/40 hover:border-sky-500/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div className="flex items-start gap-3">
                                            <div className="mt-1 p-2 rounded-xl bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700">
                                                {itemIcon}
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className={`px-2.5 py-0.5 rounded-lg text-xs font-black border ${badgeColor}`}>
                                                        {log.action || log.activity || 'عملية'}
                                                    </span>
                                                    {log.userName && currentEmpName && log.userName.trim() !== currentEmpName.trim() && (
                                                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                                                            المنفذ: {log.userName}
                                                        </span>
                                                    )}
                                                    {(log.hasAttachment || log.attachment || log.attachmentName) && (
                                                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20 flex items-center gap-1">
                                                            <Paperclip className="w-2.5 h-2.5" /> مرفق: {log.attachmentName || 'ملف'}
                                                        </span>
                                                    )}
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-sm font-bold text-slate-800 dark:text-slate-100">
                                                        <Clock className="w-4 h-4" aria-hidden /> {actionDate}
                                                    </span>
                                                </div>
                                                <p className="text-sm font-bold text-slate-700 dark:text-slate-200 mt-1.5">
                                                    {log.details || log.description || log.action}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            ) : activeTab === 'forms' ? (
                <div className="animate-in fade-in duration-300 space-y-6">
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 border-b border-slate-200 dark:border-slate-700 pb-4">
                        <div className="flex items-center gap-3">
                            <button onClick={handleBackClick} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                                <ArrowRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                            </button>
                            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-500 flex items-center justify-center shadow-inner">
                                <ClipboardList className="w-6 h-6" />
                            </div>
                            <div>
                                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                                    <span>ملء المعلومات والاستمارات الرسمية</span>
                                </h3>
                                <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                                    استمارات وطلبات تزويد المعلومات والمستمسكات الثبوتية الصادرة من الإدارة إلى الموظف
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                            {isAdmin && (
                                <button
                                    onClick={() => setShowAddModal(true)}
                                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-2 transition-colors shadow-lg shadow-emerald-600/20 text-xs sm:text-sm"
                                >
                                    <Plus className="w-4 h-4" />
                                    <span>إرسال طلب استمارة / معلومات</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* بطاقة توجيهية عن الاستمارات الصادرة من الإدارة */}
                    <div className="bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-blue-500/10 p-5 sm:p-6 rounded-3xl border border-emerald-500/20 shadow-sm text-slate-800 dark:text-slate-200">
                        <div className="flex items-start sm:items-center gap-3.5">
                            <div className="p-2.5 rounded-2xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 shrink-0">
                                <ShieldCheck className="w-6 h-6" />
                            </div>
                            <div className="space-y-1">
                                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                                    توجيهات الإدارة المركزية بشأن الاستمارات والمستمسكات
                                </h4>
                                <p className="text-xs text-slate-600 dark:text-slate-300 font-bold leading-relaxed">
                                    تصدر هذه الاستمارات حصراً بتوجيه من شعبة الإدارة وقسم التنسيق والمتابعة المركزي لتحديث بيانات المنتسبين وإضباراتهم. يتوجب على الموظف ملء الحقول المطلوبة بدقة وإرفاق صور هوية الأحوال / البطاقة الوطنية الموحدة (الوجه الأمامي والخلفي) وبطاقة السكن لغرض الأرشفة والتدقيق الرسمي.
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* قائمة الاستمارات المطلوبة من الإدارة */}
                    <div className="space-y-4">
                        {(() => {
                            const visibleFormRecords = records.filter((rec: any) => {
                                const sub = formSubmissions[rec.id];
                                return !(sub?.notApplicable === true || sub?.status === 'not_applicable');
                            });
                            if (visibleFormRecords.length === 0) {
                                return (
                            <div className="py-12 text-center bg-white dark:bg-slate-900/60 rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-8">
                                <ClipboardList className="w-14 h-14 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                                <h4 className="text-base font-black text-slate-700 dark:text-slate-300 mb-1">
                                    لا توجد استمارات أو طلبات معلومات واردة من الإدارة حالياً
                                </h4>
                                <p className="text-xs text-slate-400 font-bold max-w-md mx-auto">
                                    عندما تطلب الإدارة ملء استمارة أو تحديث المستمسكات الثبوتية، ستظهر هنا مباشرة مع إمكانية تعبئتها وإرفاق صور الهوية فورياً.
                                </p>
                            </div>
                                );
                            }
                            return visibleFormRecords.map((record) => {
                                const submission = formSubmissions[record.id];
                                const isSubmitted = Boolean(submission);

                                return (
                                    <div
                                        key={record.id}
                                        className={`p-6 rounded-3xl border transition-all ${
                                            isSubmitted
                                                ? 'bg-white dark:bg-slate-900/90 border-emerald-500/30 shadow-md'
                                                : 'bg-white dark:bg-slate-900/90 border-amber-400/40 shadow-md ring-1 ring-amber-400/20'
                                        }`}
                                    >
                                        {/* رأس كرت الاستمارة */}
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                                            <div className="flex items-center gap-3">
                                                <div className={`p-2 rounded-xl ${isSubmitted ? 'bg-emerald-500/20 text-emerald-600' : 'bg-amber-500/20 text-amber-600'}`}>
                                                    <ClipboardList className="w-5 h-5" />
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <h4 className="text-base font-black text-slate-900 dark:text-white">
                                                            {record.title}
                                                        </h4>
                                                        {record.targetEmployees !== undefined && (
                                                            <span className="bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-400 px-2 py-0.5 rounded text-[10px] font-black">
                                                                مركزي
                                                            </span>
                                                        )}
                                                        <span
                                                            className={`px-3 py-1 rounded-xl text-xs font-black flex items-center gap-1.5 ${
                                                                isSubmitted
                                                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 animate-pulse'
                                                            }`}
                                                        >
                                                            {isSubmitted ? (
                                                                <>
                                                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                                                    <span>تم إرسال المعلومات بنجاح</span>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Clock className="w-3.5 h-3.5" />
                                                                    <span>بانتظار تعبئة الاستمارة</span>
                                                                </>
                                                            )}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs text-slate-400 font-bold mt-1">
                                                        طلب صادر من: {record.addedBy || 'الإدارة'}
                                                    </p>
                                                </div>
                                            </div>

                                            {isAdmin && !record.isBuiltinOfficialForm && (
                                                <button
                                                    onClick={() => handleDelete(record.id, record.targetEmployees !== undefined)}
                                                    className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-xl transition-colors self-end sm:self-auto"
                                                    title="حذف طلب الاستمارة"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>

                                        {missingByForm[record.id]?.length ? (
                                            <div className="mt-3 p-3 rounded-2xl bg-amber-500/10 border border-amber-400/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                                <div className="text-xs font-bold text-amber-800 dark:text-amber-300 leading-relaxed">
                                                    تمت تعبئة المتوفر تلقائياً من جدول الملاك — متبقي ({missingByForm[record.id].length}) حقل:{' '}
                                                    <span className="font-black">{missingByForm[record.id].slice(0, 6).map((f) => f.label).join('، ')}{missingByForm[record.id].length > 6 ? ' ...' : ''}</span>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                                    <button type="button" onClick={() => handleOpenFillForm(record)} className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black shrink-0 cursor-pointer">
                                                        إكمال الحقول الناقصة
                                                    </button>
                                                    {record.id === OFFICIAL_HIGHER_DEGREES_FORM_ID && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleMarkFormNotApplicable(record)}
                                                            className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-500/40 text-xs font-black shrink-0 cursor-pointer"
                                                        >
                                                            لا يوجد لدي شهادة عليا (إلغاء الاستمارة)
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        ) : null}

                                        {/* نص التعليمات والمطلوب من الإدارة */}
                                        <div className="py-4">
                                            <p className="text-xs text-slate-400 font-bold mb-1">التعليمات والمطلوب من الإدارة:</p>
                                            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/80">
                                                <p className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                                                    {record.details || 'يرجى ملء المعلومات المطلوبة وإرفاق المستمسكات الثبوتية.'}
                                                </p>
                                            </div>
                                        </div>

                                        {/* إذا كان الموظف قد عبأ الاستمارة مسبقاً */}
                                        {isSubmitted ? (
                                            <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                                                <div className="flex items-center justify-between">
                                                    <h5 className="text-xs font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                                                        <CheckCircle className="w-4 h-4" />
                                                        <span>البيانات والمعلومات المرسلة إلى شعبة الإدارة:</span>
                                                    </h5>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenFillForm(record)}
                                                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-black transition-all"
                                                    >
                                                        تعديل / تحديث البيانات
                                                    </button>
                                                </div>

                                                {Array.isArray(record.customFields) && record.customFields.length > 0 ? (
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                                                        {(record.customFields as SmartFormField[]).map((f) => {
                                                            const raw = submission.dynamicValues?.[f.key];
                                                            const disp = f.type === 'date' ? formatIraqDateDisplay(raw) : String(raw ?? '').trim();
                                                            return (
                                                                <div key={f.key} className="p-2.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                                                                    <span className="text-slate-500 dark:text-slate-400 font-bold block text-[10px] mb-0.5">{f.label}:</span>
                                                                    <strong className="text-slate-800 dark:text-white font-black">{disp || '—'}</strong>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                ) : (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                                                    <div className="p-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                                        <span className="text-slate-400 font-bold block mb-0.5">الاسم الكامل:</span>
                                                        <strong className="text-slate-800 dark:text-white font-black">{submission.fullName}</strong>
                                                    </div>

                                                    <div className="p-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                                        <span className="text-slate-400 font-bold block mb-0.5">رقم البطاقة / الهوية:</span>
                                                        <strong className="text-slate-800 dark:text-white font-mono font-black" dir="ltr">{submission.nationalId}</strong>
                                                        {submission.civilIdIssuePlace && (
                                                            <span className="text-[10px] text-slate-400 block mt-0.5">({submission.civilIdIssuePlace})</span>
                                                        )}
                                                    </div>

                                                    <div className="p-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                                        <span className="text-slate-400 font-bold block mb-0.5">رقم الهاتف المعتمد:</span>
                                                        <strong className="text-slate-800 dark:text-white font-mono font-black" dir="ltr">{submission.phone}</strong>
                                                        {submission.emergencyContact && (
                                                            <span className="text-[10px] text-slate-400 block mt-0.5">طوارئ: {submission.emergencyContact}</span>
                                                        )}
                                                    </div>

                                                    <div className="p-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 sm:col-span-2">
                                                        <span className="text-slate-400 font-bold block mb-0.5">عنوان السكن:</span>
                                                        <strong className="text-slate-800 dark:text-white font-black">{submission.residenceAddress || 'غير محدد'}</strong>
                                                        {submission.residenceCardNumber && (
                                                            <span className="text-[10px] text-slate-400 block mt-0.5">بطاقة سكن: {submission.residenceCardNumber}</span>
                                                        )}
                                                    </div>

                                                    <div className="p-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                                        <span className="text-slate-400 font-bold block mb-0.5">فصيلة الدم:</span>
                                                        <strong className="text-slate-800 dark:text-white font-black">{submission.bloodType || 'غير محدد'}</strong>
                                                    </div>
                                                </div>
                                                )}

                                                {/* معرض المستمسكات (للاستمارات القديمة المرسلة مع صور فقط) */}
                                                {(submission.idFrontPhoto || submission.idBackPhoto || submission.residenceCardPhoto) && (
                                                <div>
                                                    <span className="text-xs font-black text-slate-700 dark:text-slate-300 block mb-2">
                                                        المستمسكات وصور الهوية المرفقة:
                                                    </span>
                                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                                        {/* الوجه الأمامي للهوية */}
                                                        {submission.idFrontPhoto ? (
                                                            <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-emerald-500/30 flex flex-col justify-between gap-2">
                                                                <div className="flex items-center justify-between text-xs font-black text-emerald-700 dark:text-emerald-300">
                                                                    <span>وجه الهوية / البطاقة</span>
                                                                    <Check className="w-3.5 h-3.5" />
                                                                </div>
                                                                <div 
                                                                    onClick={() => setViewingAttachment({ url: submission.idFrontPhoto, title: 'وجه الهوية / البطاقة الوطنية', name: 'front_id' })}
                                                                    className="h-28 rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-900 cursor-pointer group relative"
                                                                >
                                                                    <img src={submission.idFrontPhoto} alt="وجه الهوية" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                                                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-black transition-opacity gap-1">
                                                                        <Eye className="w-4 h-4" /> تكبير
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-400 font-bold">
                                                                لم يتم إرفاق وجه الهوية
                                                            </div>
                                                        )}

                                                        {/* الوجه الخلفي للهوية */}
                                                        {submission.idBackPhoto ? (
                                                            <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-emerald-500/30 flex flex-col justify-between gap-2">
                                                                <div className="flex items-center justify-between text-xs font-black text-emerald-700 dark:text-emerald-300">
                                                                    <span>ظهر الهوية / البطاقة</span>
                                                                    <Check className="w-3.5 h-3.5" />
                                                                </div>
                                                                <div 
                                                                    onClick={() => setViewingAttachment({ url: submission.idBackPhoto, title: 'ظهر الهوية / البطاقة الوطنية', name: 'back_id' })}
                                                                    className="h-28 rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-900 cursor-pointer group relative"
                                                                >
                                                                    <img src={submission.idBackPhoto} alt="ظهر الهوية" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                                                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-black transition-opacity gap-1">
                                                                        <Eye className="w-4 h-4" /> تكبير
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-400 font-bold">
                                                                لم يتم إرفاق ظهر الهوية
                                                            </div>
                                                        )}

                                                        {/* بطاقة السكن */}
                                                        {submission.residenceCardPhoto ? (
                                                            <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-teal-500/30 flex flex-col justify-between gap-2">
                                                                <div className="flex items-center justify-between text-xs font-black text-teal-700 dark:text-teal-300">
                                                                    <span>بطاقة السكن / مستمسك</span>
                                                                    <Check className="w-3.5 h-3.5" />
                                                                </div>
                                                                <div 
                                                                    onClick={() => setViewingAttachment({ url: submission.residenceCardPhoto, title: 'بطاقة السكن / مستمسك إضافي', name: 'residence_card' })}
                                                                    className="h-28 rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-900 cursor-pointer group relative"
                                                                >
                                                                    <img src={submission.residenceCardPhoto} alt="بطاقة السكن" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                                                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-xs font-black transition-opacity gap-1">
                                                                        <Eye className="w-4 h-4" /> تكبير
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-400 font-bold">
                                                                لم يتم إرفاق بطاقة سكن
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                                )}
                                            </div>
                                        ) : (
                                            /* زر تعبئة الاستمارة عندما تكون بانتظار الملء */
                                            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                                                <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-400">
                                                    <AlertCircle className="w-4 h-4" />
                                                    <span>يرجى تعبئة الحقول المطلوبة وإرسال الاستمارة.</span>
                                                </div>

                                                <div className="w-full sm:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenFillForm(record)}
                                                        className="px-6 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-2 transition-all cursor-pointer"
                                                    >
                                                        <Camera className="w-4 h-4" />
                                                        <span>{record.id === OFFICIAL_HIGHER_DEGREES_FORM_ID ? 'لدي شهادة عليا — تعبئة الاستمارة الآن' : 'تعبئة الاستمارة وإرفاق صور الهوية الآن'}</span>
                                                    </button>
                                                    {record.id === OFFICIAL_HIGHER_DEGREES_FORM_ID && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleMarkFormNotApplicable(record)}
                                                            className="px-5 py-2.5 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-500/40 font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                                                        >
                                                            <span>لا يوجد لدي شهادة عليا (إلغاء الاستمارة)</span>
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            });
                        })()}
                    </div>

                    {/* نافذة تأكيد ذكية ومتجاوبة لإلغاء استمارة الشهادات العليا (بديلة عن تنبيه المتصفح التقليدي) */}
                    {confirmOptOutRecord && typeof document !== 'undefined' && createPortal(
                        <div
                            className="fixed inset-0 z-[10050] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200"
                            dir="rtl"
                            onClick={() => !optOutSaving && setConfirmOptOutRecord(null)}
                        >
                            <div
                                role="dialog"
                                aria-modal="true"
                                onClick={(e) => e.stopPropagation()}
                                className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-gradient-to-b from-slate-900 to-slate-950 border border-rose-500/40 shadow-2xl p-5 sm:p-6 text-white space-y-5 animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200"
                            >
                                <div className="flex items-start gap-3.5">
                                    <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-400 flex items-center justify-center shrink-0">
                                        <GraduationCap className="w-6 h-6" />
                                    </div>
                                    <div className="space-y-1 flex-1 min-w-0">
                                        <h3 className="text-base sm:text-lg font-black text-white leading-snug">
                                            هل تؤكد أنه لا توجد لديك شهادة عليا (ماجستير فما فوق)؟
                                        </h3>
                                        <p className="text-xs sm:text-sm text-slate-300 font-medium leading-relaxed">
                                            عند التأكيد سيتم تسجيل <span className="font-black text-rose-300">«لا يوجد»</span> وإخفاء هذه الاستمارة نهائياً من ملفك الشخصي وإيقاف تنبيهاتها عنك.
                                        </p>
                                    </div>
                                </div>

                                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
                                    <button
                                        type="button"
                                        disabled={optOutSaving}
                                        onClick={() => setConfirmOptOutRecord(null)}
                                        className="px-4 py-3 sm:py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-black text-xs sm:text-sm transition-all cursor-pointer disabled:opacity-50"
                                    >
                                        تراجع (لدي شهادة عليا)
                                    </button>
                                    <button
                                        type="button"
                                        disabled={optOutSaving}
                                        onClick={executeConfirmOptOut}
                                        className="px-5 py-3 sm:py-2.5 rounded-2xl bg-gradient-to-l from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-black text-xs sm:text-sm shadow-lg shadow-rose-600/25 flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                                    >
                                        {optOutSaving ? <Clock className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                                        <span>{optOutSaving ? 'جاري الإلغاء...' : 'نعم، لا توجد لدي شهادة عليا (إلغاء الاستمارة)'}</span>
                                    </button>
                                </div>
                            </div>
                        </div>,
                        document.body
                    )}

                    {/* نافذة تعبئة الاستمارة وإرفاق صور الهوية */}
                    {fillingFormRecord && (() => {
                        const customFields: SmartFormField[] = Array.isArray(fillingFormRecord?.customFields) ? fillingFormRecord.customFields : [];
                        const isDynamicForm = customFields.length > 0;
                        const filledCount = customFields.filter(f => String(dynamicFormValues[f.key] ?? '').trim() !== '').length;
                        const groups: Array<{ name: string; items: SmartFormField[] }> = [];
                        customFields.forEach((f) => {
                            const gName = f.group || 'الحقول المطلوبة في الاستمارة';
                            let grp = groups.find(g => g.name === gName);
                            if (!grp) {
                                grp = { name: gName, items: [] };
                                groups.push(grp);
                            }
                            grp.items.push(f);
                        });

                        return typeof document !== 'undefined' ? createPortal(
                        <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200" dir="rtl">
                            <div className={`relative w-full ${isDynamicForm ? 'max-w-5xl' : 'max-w-2xl'} bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[94vh]`}>
                                {/* رأس النافذة */}
                                <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-950/40">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                                            <ClipboardList className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h3 className="font-black text-base text-slate-900 dark:text-white">
                                                تعبئة استمارة المعلومات الرسمية
                                            </h3>
                                            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                                                {fillingFormRecord.title}
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setFillingFormRecord(null)}
                                        className="p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>

                                {/* جسم النموذج */}
                                <form onSubmit={handleSubmitForm} className="overflow-y-auto p-6 space-y-5 custom-scrollbar">
                                    {/* تفاصيل طلب الإدارة */}
                                    <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-bold text-slate-700 dark:text-slate-300 space-y-1">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="font-black text-emerald-700 dark:text-emerald-300">المطلوب من الإدارة / المرجع: {fillingFormRecord.orderNumber || ''}</span>
                                            {isDynamicForm && (
                                                <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-black ${filledCount === customFields.length ? 'bg-emerald-600 text-white' : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'}`}>
                                                    مكتمل {filledCount} من {customFields.length} حقل
                                                </span>
                                            )}
                                        </div>
                                        <p className="leading-relaxed">{fillingFormRecord.details}</p>
                                    </div>

                                    {isDynamicForm ? (
                                        <div className="space-y-5">
                                            {groups.map((grp) => (
                                                <div key={grp.name} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3">
                                                    <h5 className="text-xs font-black text-emerald-700 dark:text-emerald-400 border-b border-slate-200 dark:border-slate-800 pb-2">
                                                        {grp.name}
                                                    </h5>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                                        {grp.items.map((f) => {
                                                            const val = dynamicFormValues[f.key] ?? '';
                                                            const isEmpty = String(val).trim() === '';
                                                            return (
                                                                <div key={f.key} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
                                                                    <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                                        {f.label} {f.required !== false && <span className="text-rose-500">*</span>}
                                                                    </label>
                                                                    {f.type === 'select' && Array.isArray(f.options) && f.options.length > 0 ? (
                                                                        <select
                                                                            required={f.required !== false}
                                                                            value={val}
                                                                            onChange={(e) => setDynamicFormValues(prev => ({ ...prev, [f.key]: e.target.value }))}
                                                                            className={`w-full h-11 rounded-xl border px-3.5 text-xs font-bold text-slate-800 dark:text-white bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 ${isEmpty && f.required !== false ? 'border-amber-400 dark:border-amber-600' : 'border-slate-300 dark:border-slate-700'}`}
                                                                        >
                                                                            <option value="">-- اختر --</option>
                                                                            {f.options.map(opt => (
                                                                                <option key={opt} value={opt}>{opt}</option>
                                                                            ))}
                                                                        </select>
                                                                    ) : f.type === 'textarea' ? (
                                                                        <textarea
                                                                            rows={2}
                                                                            required={f.required !== false}
                                                                            value={val}
                                                                            onChange={(e) => setDynamicFormValues(prev => ({ ...prev, [f.key]: e.target.value }))}
                                                                            placeholder={f.placeholder || f.label}
                                                                            className={`w-full p-3 rounded-xl border text-xs font-bold text-slate-800 dark:text-white bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none ${isEmpty && f.required !== false ? 'border-amber-400 dark:border-amber-600' : 'border-slate-300 dark:border-slate-700'}`}
                                                                        />
                                                                    ) : (
                                                                        <input
                                                                            type={f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text'}
                                                                            required={f.required !== false}
                                                                            value={val}
                                                                            onChange={(e) => setDynamicFormValues(prev => ({ ...prev, [f.key]: e.target.value }))}
                                                                            placeholder={f.placeholder || f.label}
                                                                            className={`w-full h-11 rounded-xl border px-3.5 text-xs font-bold text-slate-800 dark:text-white bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 ${isEmpty && f.required !== false ? 'border-amber-400 dark:border-amber-600' : 'border-slate-300 dark:border-slate-700'}`}
                                                                        />
                                                                    )}
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                    /* الحقول الأساسية للاستمارة التقليدية */
                                    <div className="space-y-3">
                                        <h5 className="text-xs font-black text-slate-800 dark:text-white">البيانات والمعلومات الشخصية:</h5>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    الاسم الرباعي واللقب <span className="text-rose-500">*</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={formInputs.fullName}
                                                    onChange={(e) => setFormInputs({ ...formInputs, fullName: e.target.value })}
                                                    placeholder="الاسم الكامل كما في الهوية"
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    رقم البطاقة الوطنية / هوية الأحوال <span className="text-rose-500">*</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={formInputs.nationalId}
                                                    onChange={(e) => setFormInputs({ ...formInputs, nationalId: e.target.value })}
                                                    placeholder="مثال: 199012345678"
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                                                    dir="ltr"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    جهة وتاريخ إصدار الهوية / الرقم المكتبي
                                                </label>
                                                <input
                                                    type="text"
                                                    value={formInputs.civilIdIssuePlace}
                                                    onChange={(e) => setFormInputs({ ...formInputs, civilIdIssuePlace: e.target.value })}
                                                    placeholder="مثال: دائرة أحوال الرصافة - 2021"
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    رقم الهاتف الشخصي المعتمد <span className="text-rose-500">*</span>
                                                </label>
                                                <input
                                                    type="tel"
                                                    required
                                                    value={formInputs.phone}
                                                    onChange={(e) => setFormInputs({ ...formInputs, phone: e.target.value })}
                                                    placeholder="07701234567"
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                                                    dir="ltr"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    عنوان ومحل السكن الحالي <span className="text-rose-500">*</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={formInputs.residenceAddress}
                                                    onChange={(e) => setFormInputs({ ...formInputs, residenceAddress: e.target.value })}
                                                    placeholder="المحافظة، المنطقة، المحلة، الزقاق، الدار"
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    رقم بطاقة السكن ومكتب المعلومات
                                                </label>
                                                <input
                                                    type="text"
                                                    value={formInputs.residenceCardNumber}
                                                    onChange={(e) => setFormInputs({ ...formInputs, residenceCardNumber: e.target.value })}
                                                    placeholder="رقم بطاقة السكن"
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    فصيلة الدم
                                                </label>
                                                <select
                                                    value={formInputs.bloodType}
                                                    onChange={(e) => setFormInputs({ ...formInputs, bloodType: e.target.value })}
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                                >
                                                    {['غير محدد', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map(b => (
                                                        <option key={b} value={b}>{b}</option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div>
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    هاتف طوارئ أو صلة قرابة
                                                </label>
                                                <input
                                                    type="text"
                                                    value={formInputs.emergencyContact}
                                                    onChange={(e) => setFormInputs({ ...formInputs, emergencyContact: e.target.value })}
                                                    placeholder="رقم هاتف بديل واسم القريب"
                                                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                                />
                                            </div>

                                            <div className="sm:col-span-2">
                                                <label className="block text-[11px] font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    ملاحظات أو معلومات إضافية مطلوبة
                                                </label>
                                                <textarea
                                                    rows={2}
                                                    value={formInputs.notes}
                                                    onChange={(e) => setFormInputs({ ...formInputs, notes: e.target.value })}
                                                    placeholder="أي تفاصيل أو معلومات إضافية تخص الاستمارة..."
                                                    className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                    )}

                                    {/* أُزيل خيار تصوير البطاقة الموحدة (وجه وظهر) وبطاقة السكن من الاستمارة */}

                                    {/* أزرار الحفظ والإرسال */}
                                    <div
                                        className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 pt-3 border-t border-slate-200 dark:border-slate-800"
                                        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))' }}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => setFillingFormRecord(null)}
                                            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs"
                                        >
                                            إلغاء
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={submittingForm || Boolean(uploadingField)}
                                            className="w-full sm:w-auto justify-center px-6 py-3 sm:py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-lg shadow-emerald-600/30 disabled:opacity-50 flex items-center gap-2"
                                        >
                                            {submittingForm ? (
                                                <>
                                                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                                    <span>جاري الحفظ والرفع...</span>
                                                </>
                                            ) : (
                                                <>
                                                    <CheckCircle2 className="w-4 h-4" />
                                                    <span>حفظ وإرسال الاستمارة وصور الهوية إلى الإدارة</span>
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>,
                        document.body
                        ) : null;
                    })()}
                </div>
            ) : activeTab === 'employee_forwarded_mail' ? (
                <div className="animate-in fade-in duration-300">
                    <div className="flex items-center gap-4 mb-6 border-b border-slate-200 dark:border-slate-700 pb-4">
                        <button onClick={handleBackClick} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                            <ArrowRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                        </button>
                        <h3 className="text-xl font-black text-slate-800 dark:text-white">
                            البريد والكتب الرسمية المحالة إلى عهدتك
                        </h3>
                    </div>
                    <EmployeeForwardedMailTab />
                </div>
            ) : activeTab === 'committees' ? (
                /* ── SPECIAL COMMITTEES VIEW FOR EMPLOYEE ── */
                <div className="animate-in fade-in duration-300 space-y-6">
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 border-b border-slate-200 dark:border-slate-700 pb-4">
                        <div className="flex items-center gap-3">
                            <button onClick={handleBackClick} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                                <ArrowRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                            </button>
                            <div>
                                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                                    <Award className="w-6 h-6 text-amber-500" />
                                    <span>اللجان المكلف بها والمرشح لها</span>
                                </h3>
                                <p className="text-xs font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                                    تكليفات اللجان الصادرة بتوجيه وترشيح مدير القسم وقسم التنسيق والمتابعة المركزي
                                </p>
                            </div>
                        </div>

                        {/* Top Badges / Summary */}
                        <div className="flex items-center gap-2 flex-wrap">
                            <div className="px-3.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-black shadow-sm">
                                إجمالي اللجان: {staffCommittees.length}
                            </div>
                            <div className="px-3 py-1.5 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-700 dark:text-purple-300 text-xs font-black shadow-sm flex items-center gap-1">
                                <Award className="w-3.5 h-3.5" />
                                <span>ترشيح مدير القسم</span>
                            </div>
                        </div>
                    </div>

                    {/* Stats Overview */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                        <div className="p-4 bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm text-center">
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي اللجان</p>
                            <h4 className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{staffCommittees.length}</h4>
                        </div>
                        <div className="p-4 bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm text-center">
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">رئيس لجنة</p>
                            <h4 className="text-2xl font-black text-amber-500 mt-1">{staffCommittees.filter(c => c.roleInCommittee === 'رئيس لجنة').length}</h4>
                        </div>
                        <div className="p-4 bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm text-center">
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">عضو لجنة</p>
                            <h4 className="text-2xl font-black text-teal-500 mt-1">{staffCommittees.filter(c => c.roleInCommittee === 'عضو').length}</h4>
                        </div>
                        <div className="p-4 bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm text-center">
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">مقرر لجنة</p>
                            <h4 className="text-2xl font-black text-indigo-500 mt-1">{staffCommittees.filter(c => c.roleInCommittee === 'مقرر').length}</h4>
                        </div>
                    </div>

                    {/* Committees Cards */}
                    <div className="space-y-4">
                        <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-teal-500" />
                            <span>تفاصيل اللجان المسجلة رسمياً:</span>
                        </h4>

                        {staffCommittees.length === 0 ? (
                            <div className="p-10 text-center text-slate-500 font-bold bg-white dark:bg-slate-800/60 rounded-3xl border-2 border-dashed border-slate-200 dark:border-slate-700">
                                <Users className="w-12 h-12 text-slate-400 mx-auto mb-3 opacity-60" />
                                <p className="text-sm">لا توجد تكليفات لجان مسجلة باسمك حالياً من قِبل مدير القسم أو وحدة تقييم الأداء.</p>
                                <p className="text-xs text-slate-400 mt-1">يتم إدراج تكليفات اللجان مركزياً عبر وحدة تقييم الأداء بتوجيه وترشيح مدير القسم.</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {staffCommittees.map((com: any, idx: number) => (
                                    <div 
                                        key={com.id || idx}
                                        className="p-5 bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm hover:border-amber-500/40 transition-all space-y-3"
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center font-black text-amber-600 dark:text-amber-400">
                                                    <Award className="w-5 h-5" />
                                                </div>
                                                <div>
                                                    <h5 className="font-black text-base text-slate-800 dark:text-white leading-tight">
                                                        {com.committeeName}
                                                    </h5>
                                                    <p className="text-[11px] font-bold text-slate-400 mt-0.5">
                                                        {com.department || 'قسم التنسيق والمتابعة المركزي'}
                                                    </p>
                                                </div>
                                            </div>

                                            <span className={`px-2.5 py-1 rounded-xl text-xs font-black ${
                                                com.roleInCommittee === 'رئيس لجنة'
                                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                                                    : com.roleInCommittee === 'مقرر'
                                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                                    : 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30'
                                            }`}>
                                                {com.roleInCommittee}
                                            </span>
                                        </div>

                                        {/* Badges */}
                                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold pt-2 border-t border-slate-100 dark:border-slate-700/60">
                                            <span className="px-2.5 py-1 rounded-lg bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20 flex items-center gap-1 text-[11px] font-black">
                                                <Award className="w-3.5 h-3.5" />
                                                ترشيح: {com.nominatedBy || 'مدير القسم'}
                                            </span>

                                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 text-[11px]">
                                                {com.committeeType || 'دائمة'}
                                            </span>

                                            <span className={`px-2 py-0.5 rounded-md text-[11px] ${
                                                com.status === 'مستمرة' 
                                                    ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                                                    : 'bg-slate-100 text-slate-500'
                                            }`}>
                                                {com.status || 'مستمرة'}
                                            </span>
                                        </div>

                                        {/* Order info */}
                                        {com.orderNumber && (
                                            <div className="p-2.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-slate-700/60 text-xs font-bold text-slate-600 dark:text-slate-300 flex justify-between items-center">
                                                <span>أمر إداري رقم: {com.orderNumber}</span>
                                                <span dir="ltr">{com.orderDate || ''}</span>
                                            </div>
                                        )}

                                        {/* Notes */}
                                        {com.notes && (
                                            <p className="text-xs text-slate-600 dark:text-slate-400 bg-amber-500/5 p-2.5 rounded-xl border border-amber-500/20">
                                                <span className="font-bold text-amber-700 dark:text-amber-300 block mb-0.5">ملاحظات وتوجيهات:</span>
                                                {com.notes}
                                            </p>
                                        )}

                                        {/* زر عرض الأمر الإداري المرفق للجنة */}
                                        {com.attachment && (
                                            <div className="pt-2 border-t border-slate-100 dark:border-slate-700/60">
                                                <button
                                                    type="button"
                                                    onClick={() => setViewingAttachment({ 
                                                        url: com.attachment, 
                                                        title: `الأمر الإداري للجنة: ${com.committeeName}`, 
                                                        name: com.attachmentName || 'أمر_إداري_للجنة', 
                                                        type: com.attachmentType || 'image' 
                                                    })}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-bold transition-all shadow-sm cursor-pointer"
                                                >
                                                    <Paperclip className="w-3.5 h-3.5 text-amber-500" />
                                                    <span>عرض الأمر الإداري للجنة (سكنر)</span>
                                                    {com.attachmentName && <span className="opacity-75 font-mono text-[10px]">({com.attachmentName})</span>}
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Additional Personal Records if any */}
                    {records.length > 0 && (
                        <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-700 space-y-3">
                            <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400">سجلات وملاحظات إضافية:</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {records.map(record => (
                                    <div key={record.id} className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                                        <h5 className="font-black text-slate-800 dark:text-white">{record.title}</h5>
                                        <p className="text-slate-600 dark:text-slate-400 mt-1">{record.details}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            ) : ['attendance', 'time_offs', 'overtime', 'absences'].includes(activeTab) ? (
                <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-5 border-b border-slate-200 dark:border-slate-700 pb-4">
                        <div className="flex items-center gap-4">
                            <button onClick={handleBackClick} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                                <ArrowRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                            </button>
                            <div>
                                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                                    حضور الموظفين (الدوام والإجازات والزمنيات والإضافي والغيابات)
                                </h3>
                                <p className="text-xs text-slate-400 font-bold mt-0.5">
                                    السجل الموحد للدوام الشهري والفصلي والإجازات والزمنيات والساعات الإضافية والغيابات
                                </p>
                            </div>
                        </div>
                    </div>
                    <UnifiedAttendanceBoard
                        employeeId={employeeId}
                        employeeName={currentEmpName || 'الموظف'}
                        employeeDepartment={normalizeDepartmentName(staffSheetRow?.department || employeeUserData?.department || profile?.department || user?.department || '')}
                        employeeCandidateIds={Array.from(new Set([
                            employeeId,
                            user?.uid,
                            profile?.id,
                            profile?.uid,
                            profile?.username,
                            employeeUserData?.id,
                            employeeUserData?.uid,
                            employeeUserData?.username,
                        ].filter(Boolean) as string[]))}
                        initialFilter={
                            activeTab === 'time_offs' ? 'time_offs' :
                            activeTab === 'overtime' ? 'overtime' :
                            activeTab === 'absences' ? 'absences' :
                            'all'
                        }
                        onOpenLeaveForm={() => {
                            handleTabClick('leaves');
                            setShowAddModal(true);
                        }}
                        onOpenTab={(tabId) => handleTabClick(tabId)}
                    />
                </div>
            ) : (
                <div className="animate-in fade-in slide-in-from-bottom-4 duration-300">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-6 border-b border-slate-200 dark:border-slate-700 pb-4">
                        <div className="flex items-center gap-4">
                            <button onClick={handleBackClick} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                                <ArrowRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                            </button>
                            <div>
                                <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                                    {tabs.find(t => t.id === activeTab)?.title}
                                </h3>
                                <p className="text-xs text-slate-400 font-bold mt-0.5">
                                    السجلات والبيانات الرسمية المعتمدة
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                            {['leaves', 'time_offs', 'overtime'].includes(activeTab) && (
                                <button
                                    onClick={() => handleTabClick('attendance')}
                                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-2 transition-colors shadow-lg shadow-emerald-500/20 text-xs sm:text-sm"
                                >
                                    <CheckCircle2 className="w-4 h-4" />
                                    سجل الدوام الشامل
                                </button>
                            )}
                            {(isAdmin || ['suggestions', 'leaves', 'work_duties', 'sick_leaves'].includes(activeTab)) && (
                                <button 
                                    onClick={() => setShowAddModal(true)} 
                                    className={`px-4 py-2 ${
                                        activeTab === 'suggestions' ? 'bg-yellow-600 hover:bg-yellow-500 shadow-yellow-500/30' : 
                                        activeTab === 'leaves' ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-500/30' :
                                        activeTab === 'work_duties' ? 'bg-blue-600 hover:bg-blue-500 shadow-blue-500/30' :
                                        activeTab === 'sick_leaves' ? 'bg-pink-600 hover:bg-pink-500 shadow-pink-500/30' :
                                        'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-500/30'
                                    } text-white rounded-xl font-bold flex items-center gap-2 transition-colors shadow-lg text-xs sm:text-sm`}
                                >
                                    <Plus className="w-4 h-4" /> 
                                    {activeTab === 'suggestions' ? 'تقديم مقترح جديد' : 
                                     activeTab === 'leaves' ? 'طلب إجازة جديدة' :
                                     activeTab === 'work_duties' ? 'تسجيل واجب عمل (ورقة الواجب)' :
                                     activeTab === 'sick_leaves' ? 'تسجيل إجازة مرضية (التقرير الطبي)' : 'إضافة جديد'}
                                </button>
                            )}
                        </div>
                    </div>

                    {/* بطاقة توضيحية لتبويب التعليمات والتعاميم المركزية */}
                    {activeTab === 'instructions_circulars' && (
                        <div className="mb-6 p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-blue-500/10 via-sky-500/10 to-indigo-500/10 border border-blue-500/20 text-slate-800 dark:text-slate-200 shadow-sm">
                            <div className="flex items-start sm:items-center gap-3.5">
                                <div className="p-2.5 rounded-2xl bg-blue-500/20 text-blue-600 dark:text-blue-400 shrink-0">
                                    <BookOpen className="w-6 h-6" />
                                </div>
                                <div className="space-y-1">
                                    <h4 className="text-sm font-black text-slate-900 dark:text-white">
                                        التعليمات والتعاميم والكتب الرسمية المركزية
                                    </h4>
                                    <p className="text-xs text-slate-600 dark:text-slate-300 font-bold leading-relaxed">
                                        يستقبل الموظف في هذا التبويب التعليمات والتعاميم والتوجيهات الصادرة من شعبة الإدارة وقسم التنسيق والمتابعة المركزي للاطلاع عليها، متضمنة الكتب والقرارات الرسمية المرفقة للاطلاع المباشر والتحميل والعمل بموجبها.
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* بطاقة تعريفية لتبويب الدورات التدريبية وبيانات استحقاق الموظف لوحدة تقييم الأداء */}
                    {activeTab === 'courses' && (
                        <div className="mb-6 space-y-4">
                            <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-pink-500/10 border border-indigo-500/20 shadow-sm text-slate-800 dark:text-slate-200">
                                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-indigo-500/15">
                                    <div className="flex items-center gap-3">
                                        <div className="p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 shrink-0">
                                            <GraduationCap className="w-6 h-6" />
                                        </div>
                                        <div>
                                            <h4 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                                                <span>بيانات الاستحقاق والمسار التدريبي (المعروضة لوحدة تقييم الأداء)</span>
                                                <span className="text-[10px] bg-indigo-600 text-white px-2 py-0.5 rounded-full font-bold">وحدة تقييم الأداء</span>
                                            </h4>
                                            <p className="text-xs text-slate-600 dark:text-slate-300 font-bold mt-0.5">
                                                الدورات مرسلة من وحدة تقييم الأداء لكافة موظفي القسم. اختر الدورة المناسبة وسيتم إشعار وحدة تقييم الأداء ببياناتك واستحقاقك لاعتمادها.
                                            </p>
                                        </div>
                                    </div>
                                    <div className="text-xs font-black text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 px-3.5 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 self-start md:self-auto">
                                        دورات مرسلة لكافة موظفي القسم
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 text-xs font-bold">
                                    <div className="p-3 rounded-2xl bg-white/70 dark:bg-slate-900/60 border border-indigo-100 dark:border-indigo-900/50">
                                        <span className="text-[10px] text-slate-400 block mb-0.5">العنوان الوظيفي</span>
                                        <span className="font-black text-slate-800 dark:text-white">{employeeUserData?.jobTitle || profile?.jobTitle || profile?.title || 'موظف'}</span>
                                    </div>
                                    <div className="p-3 rounded-2xl bg-white/70 dark:bg-slate-900/60 border border-indigo-100 dark:border-indigo-900/50">
                                        <span className="text-[10px] text-slate-400 block mb-0.5">الدرجة والمرحلة الحالية</span>
                                        <span className="font-black text-slate-800 dark:text-white">
                                            {employeeUserData?.grade || employeeUserData?.jobGrade || profile?.grade || 'الدرجة الخامسة'} 
                                            {' - '} 
                                            {employeeUserData?.stage || employeeUserData?.jobStage || profile?.stage || 'المرحلة 2'}
                                        </span>
                                    </div>
                                    <div className="p-3 rounded-2xl bg-white/70 dark:bg-slate-900/60 border border-indigo-100 dark:border-indigo-900/50">
                                        <span className="text-[10px] text-slate-400 block mb-0.5">تاريخ الاستحقاق (علاوة / ترفيع)</span>
                                        <span className="font-black font-mono text-slate-800 dark:text-white" dir="ltr">
                                            {employeeUserData?.bonusDate || employeeUserData?.nextPromotionDate || profile?.bonusDate || '2026-11-01'}
                                        </span>
                                    </div>
                                    <div className="p-3 rounded-2xl bg-white/70 dark:bg-slate-900/60 border border-indigo-100 dark:border-indigo-900/50">
                                        <span className="text-[10px] text-indigo-500 block mb-0.5">الدورات التي يحتاجها</span>
                                        <span className="font-black text-slate-800 dark:text-white truncate block" title={employeeUserData?.neededCourses || profile?.neededCourses || 'دورة ترقية وتطوير إداري حتمية'}>
                                            {employeeUserData?.neededCourses || profile?.neededCourses || 'دورة ترقية وتطوير إداري حتمية'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* بطاقة توضيحية استرشادية خاصة بتبويب العلاوات والترفيعات */}
                    {activeTab === 'bonuses_title' && (
                        <div className="mb-6 p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-pink-500/10 via-purple-500/10 to-indigo-500/10 border border-pink-500/20 text-slate-800 dark:text-slate-200 shadow-sm">
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                                <div className="space-y-1.5">
                                    <div className="flex items-center gap-2">
                                        <TrendingUp className="w-5 h-5 text-pink-500" />
                                        <h4 className="text-base font-black text-slate-900 dark:text-white">
                                            سجل العلاوات وتغيير العنوان الوظيفي (إشراف وحدة تقييم الأداء)
                                        </h4>
                                    </div>
                                    <p className="text-xs text-slate-600 dark:text-slate-300 font-bold leading-relaxed">
                                        لا توجد إضافة من قبل الموظف في هذا التبويب؛ يتم إدخال بيانات العلاوات وتغيير العناوين الوظيفية والترفيعات حصراً من قبل وحدة تقييم الأداء وتُرسل لكل موظف بملفه الشخصي معلوماته الخاصة به فقط وفق الاستحقاق القانوني وسجلات الخدمة.
                                    </p>
                                </div>

                            </div>
                        </div>
                    )}

                    {/* شريط توضيحي للسجلات الإدارية الصادرة من الإدارة حصراً */}
                    {['missions', 'time_offs', 'attendance', 'overtime', 'absences'].includes(activeTab) && (
                        <div className="mb-6 p-4 rounded-2xl bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-3">
                            <ShieldCheck className="w-5 h-5 text-indigo-500 shrink-0" />
                            <span>
                                هذا السجل صادر ومرسل مركزياً من قِبل شعبة الإدارة لملفك الشخصي للاطلاع والمتابعة ولا يتضمن إضافة جديدة من قبل الموظف.
                            </span>
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {records.length === 0 ? (
                            <div className="col-span-full py-12 text-center text-slate-500 font-bold bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                                {activeTab === 'suggestions' ? 'لم تقم بتقديم أي مقترح بعد. اضغط على زر "تقديم مقترح جديد" لإرسال مقترحك إلى الإدارة.' : 
                                 activeTab === 'courses' ? 'لا توجد دورات تدريبية مطروحة حالياً من قِبل وحدة تقييم الأداء.' :
                                 activeTab === 'bonuses_title' ? 'لا توجد علاوات سنوية أو تغيير عنوان وظيفي مسجلة لملفك حتى الآن. يتم إيداعها حصراً من قِبل وحدة تقييم الأداء وفق استحقاق الخدمة.' :
                                 activeTab === 'leaves' ? 'لم تقم بتقديم أي طلب إجازة بعد. اضغط على زر "طلب إجازة جديدة" لتقديم طلبك.' :
                                 activeTab === 'work_duties' ? 'لم تسجل أي واجب عمل بعد. اضغط على زر "تسجيل واجب عمل" لإرفاق ورقة الواجب.' :
                                 activeTab === 'sick_leaves' ? 'لا توجد إجازات مرضية مسجلة بعد. اضغط على زر "تسجيل إجازة مرضية" لإرفاق التقرير الطبي.' :
                                 'لا توجد سجلات حالياً'}
                            </div>
                        ) : (
                            records.map(record => {
                                const nomination = activeTab === 'courses' ? courseNominations[record.id] : null;
                                const isNominated = Boolean(nomination);
                                const isApprovedNomination = nomination?.status === 'approved';
                                const isRejectedNomination = nomination?.status === 'rejected';

                                return (
                                <div key={record.id} className="bg-white dark:bg-slate-800 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 relative group flex flex-col justify-between">
                                    <div>
                                        {(isAdmin || ['suggestions', 'leaves', 'work_duties', 'sick_leaves'].includes(activeTab)) && (
                                            <button onClick={() => handleDelete(record.id, record.targetEmployees !== undefined)} className="absolute top-4 left-4 p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all" title="حذف السجل">
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        )}
                                        <div className="flex flex-wrap items-center gap-2 mb-2 pr-8">
                                            <h4 className="font-black text-slate-800 dark:text-white text-lg">{record.title}</h4>
                                            {record.targetEmployees !== undefined && (
                                                <span className="bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-400 px-2 py-0.5 rounded text-[10px] font-black">مركزي</span>
                                            )}
                                            {record.orderNumber && (
                                                <span className="bg-slate-100 dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600 text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-lg">
                                                    أمر: {record.orderNumber}
                                                </span>
                                            )}
                                            {activeTab === 'bonuses_title' && (
                                                <span className="bg-pink-100 text-pink-800 dark:bg-pink-500/20 dark:text-pink-300 border border-pink-300 dark:border-pink-500/40 text-[10px] font-black px-2.5 py-0.5 rounded-lg flex items-center gap-1">
                                                    <Award className="w-3 h-3 text-pink-500" />
                                                    <span>علاوة / تغيير عنوان</span>
                                                </span>
                                            )}
                                            {record.source === 'morning_status' && (
                                                <span className="bg-purple-100 text-purple-800 dark:bg-purple-500/20 dark:text-purple-300 border border-purple-300 dark:border-purple-500/40 px-2 py-0.5 rounded-lg text-[10px] font-black">
                                                    الموقف الصباحي (وحدة البصمة)
                                                </span>
                                            )}
                                            {(record.isSuggestion || activeTab === 'suggestions' || activeTab === 'leaves' || activeTab === 'sick_leaves' || record.leaveType) && (
                                                <>
                                                    {(!record.stage || record.stage === 'branch_review' || record.status === 'pending_branch') && (
                                                        <span className="bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-400 border border-amber-300 dark:border-amber-500/40 px-2.5 py-0.5 rounded-lg text-[10px] font-black">
                                                            {activeTab === 'leaves' || activeTab === 'sick_leaves' || record.leaveType ? 'بانتظار موافقة مسؤول الشعبة' : 'بانتظار مراجعة مسؤول الشعبة'}
                                                        </span>
                                                    )}
                                                    {(record.stage === 'director_review' || record.status === 'forwarded_to_director' || record.status === 'pending_director') && (
                                                        <span className="bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-400 border border-blue-300 dark:border-blue-500/40 px-2.5 py-0.5 rounded-lg text-[10px] font-black flex items-center gap-1">
                                                            <Clock className="w-3 h-3 text-blue-500" />
                                                            <span>{activeTab === 'leaves' || activeTab === 'sick_leaves' || record.leaveType ? 'محال للإدارة ومدير القسم للمصادقة' : 'محال لمدير القسم بتوصية'}</span>
                                                        </span>
                                                    )}
                                                    {(record.stage === 'completed' || record.status === 'approved' || record.status === 'approved_by_director' || record.directorApproved) && (
                                                        <span className="bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-500/40 px-2.5 py-0.5 rounded-lg text-[10px] font-black flex items-center gap-1">
                                                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                                            <span>{activeTab === 'leaves' || activeTab === 'sick_leaves' || record.leaveType ? 'إجازة معتمدة بموافقة مدير القسم ✓' : 'معتمد وموجه من مدير القسم'}</span>
                                                        </span>
                                                    )}
                                                </>
                                            )}
                                            {['work_duties'].includes(activeTab) && (
                                                <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-lg border ${
                                                    record.status === 'approved' 
                                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-400 border-emerald-300 dark:border-emerald-500/30'
                                                        : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-400 border-amber-300 dark:border-amber-500/30'
                                                }`}>
                                                    {record.status === 'approved' ? 'معتمد وموثق رسمياً' : 'قيد التدقيق والتوثيق'}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-sm text-slate-600 dark:text-slate-400 whitespace-pre-wrap">{record.details}</p>

                                        {record.directorNotes && (
                                            <div className="mt-2.5 p-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                                                <Award className="w-4 h-4 text-emerald-600 shrink-0" />
                                                <span>موافقة وتوجيه مدير القسم: {record.directorNotes}</span>
                                            </div>
                                        )}

                                        {/* بطاقة معلومات الإجازة واستمارة النموذج الرسمي */}
                                        {record.leaveType && (
                                            <div className="mt-3 p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/60 text-xs space-y-2.5">
                                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200/60 dark:border-rose-800/40 pb-2">
                                                    <div className="flex flex-wrap items-center gap-3">
                                                        <span className="font-black text-rose-700 dark:text-rose-300">نوع الإجازة: {record.leaveType}</span>
                                                        {record.startDate && (
                                                            <span className="font-bold text-slate-700 dark:text-slate-300">
                                                                من: {record.startDate} {record.startDayName ? `(${record.startDayName})` : ''} إلى: {record.endDate || record.startDate} {record.endDayName ? `(${record.endDayName})` : ''}
                                                            </span>
                                                        )}
                                                        {record.daysCount && <span className="font-black text-rose-600 dark:text-rose-400">({record.daysCount} يوم)</span>}
                                                    </div>

                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const empDept = record.department || employeeUserData?.department || profile?.department || user?.department || 'قسم التنسيق والمتابعة المركزي';
                                                            const empName = record.employeeName || employeeUserData?.name || profile?.name || user?.displayName || 'الموظف';
                                                            printOfficialLeaveForm({
                                                                departmentName: empDept,
                                                                employeeName: empName,
                                                                jobTitle: employeeUserData?.jobTitle || profile?.jobTitle || employeeUserData?.position || profile?.position || 'موظف',
                                                                daysCount: record.daysCount || '1',
                                                                startDate: record.startDate || '',
                                                                endDate: record.endDate || record.startDate || '',
                                                                startDayName: record.startDayName || (record.startDate ? getArabicDayName(record.startDate) : ''),
                                                                endDayName: record.endDayName || (record.endDate ? getArabicDayName(record.endDate) : ''),
                                                                circumstances: record.circumstances || 'عائلية / خاصة',
                                                                alternateEmployee: record.alternateEmployee || '',
                                                                divisionHeadName: record.divisionHeadName || getOfficialDivisionHead(empDept),
                                                            });
                                                        }}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs transition shadow-sm cursor-pointer"
                                                        title="طباعة نموذج الإجازة الاعتيادية الرسمي المعتمد A4"
                                                    >
                                                        <Printer className="w-3.5 h-3.5" />
                                                        <span>طباعة استمارة الإجازة الرسمية</span>
                                                    </button>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                                    {record.alternateEmployee && (
                                                        <div>الموظف البديل المكلف: <span className="font-black text-slate-800 dark:text-white">{record.alternateEmployee}</span></div>
                                                    )}
                                                    {record.circumstances && (
                                                        <div>نوع الظروف: <span className="font-black text-slate-800 dark:text-white">{record.circumstances}</span></div>
                                                    )}
                                                </div>
                                            </div>
                                        )}

                                        {/* بطاقة معلومات واجب العمل */}
                                        {record.dutyLocation && (
                                            <div className="mt-2.5 p-2.5 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-800/60 text-xs flex flex-wrap items-center gap-3">
                                                <span className="font-black text-blue-700 dark:text-blue-300">موقع/جهة الواجب: {record.dutyLocation}</span>
                                                {record.dutyDate && <span className="font-bold text-slate-700 dark:text-slate-300">تاريخ الواجب: {record.dutyDate}</span>}
                                            </div>
                                        )}

                                        {/* بطاقة معلومات الإجازة المرضية */}
                                        {record.hospitalClinic && (
                                            <div className="mt-2.5 p-2.5 rounded-xl bg-pink-50/60 dark:bg-pink-950/30 border border-pink-200/60 dark:border-pink-800/60 text-xs flex flex-wrap items-center gap-3">
                                                <span className="font-black text-pink-700 dark:text-pink-300">المستشفى/المركز الصحي: {record.hospitalClinic}</span>
                                                {record.startDate && <span className="font-bold text-slate-700 dark:text-slate-300">من تاريخ: {record.startDate}</span>}
                                                {record.daysCount && <span className="font-black text-pink-600 dark:text-pink-400">({record.daysCount} يوم)</span>}
                                            </div>
                                        )}

                                        {/* زر عرض المرفق */}
                                        {record.attachment && (
                                            <div className="mt-3">
                                                <button
                                                    type="button"
                                                    onClick={() => setViewingAttachment({ url: record.attachment, title: record.title, name: record.attachmentName, type: record.attachmentType })}
                                                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 text-xs font-black transition-all shadow-sm cursor-pointer"
                                                >
                                                    <Paperclip className="w-3.5 h-3.5 text-indigo-500" />
                                                    <span>
                                                        {activeTab === 'instructions_circulars' ? 'عرض / تحميل الكتاب الرسمي المرفق للاطلاع عليه' :
                                                         activeTab === 'work_duties' ? 'عرض ورقة أمر الواجب المرفقة' :
                                                         activeTab === 'sick_leaves' ? 'عرض التقرير الطبي / ورقة المرضية المرفقة' :
                                                         activeTab === 'leaves' ? 'عرض وثيقة الإجازة المرفقة' :
                                                         activeTab === 'courses' ? 'عرض كتاب / منهاج الدورة المرفق (سكنر)' :
                                                         activeTab === 'bonuses_title' ? 'عرض الأمر الإداري للعلاوة / تغيير العنوان (سكنر)' :
                                                         activeTab === 'suggestions' ? 'عرض مرفق المقترح' : 'عرض المرفق الرسمي'}
                                                    </span>
                                                    {record.attachmentName && <span className="opacity-75 font-mono text-[10px]">({record.attachmentName})</span>}
                                                </button>
                                            </div>
                                        )}

                                        {/* إجراء ترشيح واختيار الدورة التدريبية لوحدة تقييم الأداء */}
                                        {activeTab === 'courses' && (
                                            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                                                {!isNominated ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenSelectCourse(record)}
                                                        className="w-full sm:w-auto px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
                                                    >
                                                        <GraduationCap className="w-4 h-4" />
                                                        <span>اختيار هذه الدورة والتقديم عليها (إشعار وحدة تقييم الأداء)</span>
                                                    </button>
                                                ) : (
                                                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black border ${
                                                                isApprovedNomination
                                                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                                                                    : isRejectedNomination
                                                                    ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                                                                    : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                                                            }`}>
                                                                {isApprovedNomination ? <CheckCircle className="w-3.5 h-3.5" /> : isRejectedNomination ? <X className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                                                                <span>{nomination.statusLabel || (isApprovedNomination ? 'معتمد ومقبول من وحدة تقييم الأداء' : isRejectedNomination ? 'معتذر عنه / مؤجل' : 'تم الاختيار - بانتظار اعتماد وحدة تقييم الأداء')}</span>
                                                            </span>

                                                            {!isApprovedNomination && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleCancelCourseNomination(record.id)}
                                                                    className="text-xs font-bold text-rose-500 hover:text-rose-600 hover:underline"
                                                                >
                                                                    إلغاء التقديم
                                                                </button>
                                                            )}
                                                        </div>

                                                        {/* تفاصيل الترشيح المرسلة */}
                                                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-bold grid grid-cols-2 gap-1 pt-1 border-t border-slate-100 dark:border-slate-800">
                                                            <span>الاستحقاق: {nomination.entitlementDate || '—'}</span>
                                                            <span>المرحلة والدرجة: {nomination.currentGrade || ''}</span>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {/* توصية مسؤول الشعبة */}
                                        {record.branchHeadNotes && (
                                            <div className="mt-3 p-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs space-y-1">
                                                <div className="font-black text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                                    <span>توصية مسؤول الشعبة ({record.branchHeadName || 'مسؤول الشعبة'}):</span>
                                                </div>
                                                <p className="text-slate-700 dark:text-slate-300 font-bold leading-relaxed">{record.branchHeadNotes}</p>
                                            </div>
                                        )}

                                        {/* توجيه مدير القسم */}
                                        {record.directorNotes && (
                                            <div className="mt-2 p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs space-y-1">
                                                <div className="font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                                                    <Award className="w-3.5 h-3.5" />
                                                    <span>توجيه وقرار مدير القسم:</span>
                                                </div>
                                                <p className="text-slate-700 dark:text-slate-300 font-bold leading-relaxed">{record.directorNotes}</p>
                                            </div>
                                        )}
                                    </div>

                                    <div className="mt-4 flex items-center justify-between text-xs font-bold text-slate-400 border-t border-slate-100 dark:border-slate-700 pt-3">
                                        <span>بواسطة: {record.addedBy || (activeTab === 'courses' ? 'وحدة تقييم الأداء' : 'الإدارة')}</span>
                                        <span dir="ltr">{record.timestamp ? new Date(record.timestamp.seconds * 1000).toLocaleString('ar-IQ') : ''}</span>
                                    </div>
                                </div>
                                );
                            })
                        )}
                    </div>

                    {/* نافذة تقديم السجلات المسموحة للموظف أو الإدارة */}
                    {showAddModal && (
                        <BasicModal 
                            title={
                                activeTab === 'suggestions' ? 'تقديم مقترح جديد (إلى مسؤول الشعبة مع إشعار الإدارة)' : 
                                activeTab === 'leaves' ? 'تقديم طلب إجازة رسمي (إلى مسؤول الشعبة ثم الإدارة والمدير)' :
                                activeTab === 'work_duties' ? 'تسجيل واجب عمل (إرفاق ورقة الواجب إلزامي)' :
                                activeTab === 'sick_leaves' ? 'تسجيل إجازة مرضية (إرفاق التقرير الطبي إلزامي)' :
                                `إضافة سجل جديد (${tabs.find(t => t.id === activeTab)?.title || ''})`
                            } 
                            icon={
                                activeTab === 'suggestions' ? <Lightbulb className="w-5 h-5 text-yellow-400"/> : 
                                activeTab === 'leaves' ? <Calendar className="w-5 h-5 text-rose-400"/> :
                                activeTab === 'work_duties' ? <Briefcase className="w-5 h-5 text-blue-400"/> :
                                activeTab === 'sick_leaves' ? <Plus className="w-5 h-5 text-pink-400"/> :
                                <Plus className="w-5 h-5 text-indigo-400"/>
                            } 
                            onClose={() => { setShowAddModal(false); setSuggestionAttachment(null); setSuggestionAttachmentName(''); }} 
                            onSubmit={handleAddRecord} 
                            btnColor={
                                activeTab === 'suggestions' ? 'yellow' : 
                                activeTab === 'leaves' ? 'rose' :
                                activeTab === 'work_duties' ? 'blue' :
                                activeTab === 'sick_leaves' ? 'pink' : 'indigo'
                            }
                        >
                            <div className="space-y-4">
                                {/* نموذج طلب الإجازة */}
                                {activeTab === 'leaves' ? (
                                    <>
                                        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-xs font-bold text-rose-700 dark:text-rose-300">
                                            {(employeeUserData?.role === 'branch_manager' || (employeeUserData?.position || '').includes('مسؤول شعبة')) ? (
                                                <span>مسار الطلب: إجازة مسؤول الشعبة تكون بموافقة مدير القسم حصراً.</span>
                                            ) : (user?.uid !== employeeId && (profile?.role === 'branch_manager' || profile?.role === 'deputy_branch_manager')) ? (
                                                <span>مرسل الطلب: مسؤول الشعبة / الوكيل نيابة عن الموظف (تمت موافقة الشعبة وتُحال مباشرة للإدارة ووحدة البصمة ومدير القسم للموافقة الكلية).</span>
                                            ) : (
                                                <span>مسار الطلب: يُرسل طلب الإجازة أولاً إلى مسؤول الشعبة أو الوكيل للموافقة، ثم إلى شعبة الإدارة ووحدة البصمة، وتُرفع إلى مدير القسم للموافقة الكلية والنهائية، وتُدرج نسخة منها تلقائياً في الموقف الصباحي اليومي.</span>
                                            )}
                                        </div>

                                        <div>
                                            <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                                نوع الإجازة المطلوبة *
                                            </label>
                                            <select
                                                name="leaveType"
                                                required
                                                className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none"
                                            >
                                                <option value="إجازة اعتيادية">إجازة اعتيادية (نموذج القسم المعتمد)</option>
                                                <option value="إجازة اضطرارية">إجازة اضطرارية</option>
                                                <option value="إجازة براتب تام">إجازة براتب تام</option>
                                                <option value="إجازة بدون راتب">إجازة بدون راتب</option>
                                                <option value="إجازة حج بيت الله الحرام">إجازة حج بيت الله الحرام</option>
                                                <option value="إجازة ولادة / أمومة">إجازة ولادة / أمومة</option>
                                                <option value="إجازة مصاحبة زوج">إجازة مصاحبة زوج</option>
                                                <option value="إجازة أخرى">إجازة أخرى</option>
                                            </select>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                            <div>
                                                <div className="flex items-center justify-between mb-1">
                                                    <label className="text-xs font-black text-slate-700 dark:text-slate-300">
                                                        تاريخ البدء *
                                                    </label>
                                                    {leaveStartDate && (
                                                        <span className="text-[10px] font-black text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded">
                                                            {getArabicDayName(leaveStartDate)}
                                                        </span>
                                                    )}
                                                </div>
                                                <input 
                                                    name="startDate" 
                                                    type="date" 
                                                    required 
                                                    value={leaveStartDate}
                                                    onChange={(e) => handleLeaveStartDateChange(e.target.value)}
                                                    className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" 
                                                />
                                            </div>
                                            <div>
                                                <div className="flex items-center justify-between mb-1">
                                                    <label className="text-xs font-black text-slate-700 dark:text-slate-300">
                                                        تاريخ الانتهاء *
                                                    </label>
                                                    {leaveEndDate && (
                                                        <span className="text-[10px] font-black text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded">
                                                            {getArabicDayName(leaveEndDate)}
                                                        </span>
                                                    )}
                                                </div>
                                                <input 
                                                    name="endDate" 
                                                    type="date" 
                                                    required 
                                                    value={leaveEndDate}
                                                    onChange={(e) => handleLeaveEndDateChange(e.target.value)}
                                                    className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" 
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    عدد الأيام *
                                                </label>
                                                <input 
                                                    name="daysCount" 
                                                    type="number" 
                                                    min="1" 
                                                    value={leaveDaysCount}
                                                    onChange={(e) => setLeaveDaysCount(e.target.value)}
                                                    required 
                                                    className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" 
                                                />
                                            </div>
                                        </div>

                                        {/* حقول نموذج IMG_6566.HEIC المعتمد */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    وذلك بسبب ظروف :- (وفق النموذج الرسمي) *
                                                </label>
                                                <select
                                                    name="circumstances"
                                                    value={leaveCircumstances}
                                                    onChange={(e: any) => setLeaveCircumstances(e.target.value)}
                                                    className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none"
                                                >
                                                    <option value="عائلية">ظروف عائلية</option>
                                                    <option value="خاصة">ظروف خاصة</option>
                                                    <option value="عائلية / خاصة">ظروف عائلية / خاصة</option>
                                                </select>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    تواجد الموظف البديل خلال أيام الإجازة
                                                </label>
                                                <input
                                                    name="alternateEmployee"
                                                    value={leaveAlternateEmp}
                                                    onChange={(e) => setLeaveAlternateEmp(e.target.value)}
                                                    placeholder="اسم الموظف البديل المكلف بالتغطية..."
                                                    className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none"
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                                أسباب وملاحظات إضافية (اختياري)
                                            </label>
                                            <textarea 
                                                name="details" 
                                                rows={2} 
                                                placeholder="اكتب أسباب طلب الإجازة أو أي ملاحظات للمسؤول والإدارة..." 
                                                className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 p-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none"
                                            />
                                        </div>

                                        {/* بطاقة المعاينة والطباعة الرسمية لاستمارة الإجازة المطابقة 100% لـ IMG_6566.HEIC */}
                                        <div className="p-4 rounded-2xl bg-amber-500/10 border-2 border-dashed border-amber-500/30 space-y-3">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <span className="text-xs font-black text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                                                    <span>معاينة حية لاستمارة الإجازة المعتمدة (IMG_6566.HEIC)</span>
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() => printOfficialLeaveForm({
                                                        departmentName: employeeUserData?.department || profile?.department || user?.department || 'قسم التنسيق والمتابعة المركزي',
                                                        leaveType: 'إجازة اعتيادية',
                                                        daysCount: leaveDaysCount || '1',
                                                        startDate: leaveStartDate || '',
                                                        endDate: leaveEndDate || leaveStartDate || '',
                                                        circumstances: leaveCircumstances || 'عائلية / خاصة',
                                                        alternateEmployee: leaveAlternateEmp || '',
                                                        employeeName: employeeUserData?.name || profile?.name || user?.displayName || 'الموظف',
                                                        jobTitle: employeeUserData?.jobTitle || employeeUserData?.position || profile?.jobTitle || profile?.position || 'موظف',
                                                        notes: ''
                                                    })}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs transition-colors shadow-sm cursor-pointer"
                                                >
                                                    <Printer className="w-3.5 h-3.5" />
                                                    <span>طباعة الاستمارة الرسمية A4 مباشرة</span>
                                                </button>
                                            </div>

                                            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold leading-relaxed space-y-2 text-slate-800 dark:text-slate-200 shadow-sm">
                                                <div className="flex justify-between items-start border-b border-slate-200 dark:border-slate-800 pb-2">
                                                    <div>
                                                        <div className="font-black text-slate-900 dark:text-white">قسم التنسيق والمتابعة المركزي</div>
                                                        <div className="text-[11px] text-slate-500 font-bold">{employeeUserData?.department || profile?.department || 'شعبة ............'}</div>
                                                    </div>
                                                    <div className="font-black underline text-sm text-slate-900 dark:text-white">م/ أجازة اعتيادية</div>
                                                </div>

                                                <p className="text-justify text-xs pt-1">
                                                    ارجوا منحي أجازة اعتيادية لمدة ( <span className="font-black text-rose-600 dark:text-rose-400">{leaveDaysCount || '1'}</span> ) اعتبارا من يوم ( <span className="font-black text-slate-900 dark:text-white">{getArabicDayName(leaveStartDate) || '.......'}</span> ) المصادف <span className="font-black text-slate-900 dark:text-white">{formatLeaveDateArabic(leaveStartDate) || '  /  / 2026'}</span> ولغاية يوم ( <span className="font-black text-slate-900 dark:text-white">{getArabicDayName(leaveEndDate) || '.......'}</span> ) المصادف <span className="font-black text-slate-900 dark:text-white">{formatLeaveDateArabic(leaveEndDate) || '  /  / 2026'}</span> وذلك بسبب ظروف :- <span className="font-black text-amber-600 dark:text-amber-400">{leaveCircumstances}</span>
                                                </p>

                                                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px]">
                                                    <div className="border border-slate-400 dark:border-slate-600 p-2.5 rounded-lg space-y-1">
                                                        <div className="underline font-black text-[10px]">تواجد الموظف البديل خلال أيام الإجازة</div>
                                                        <div>الموظف البديل : <span className="font-black text-slate-900 dark:text-white">{leaveAlternateEmp || '........................'}</span></div>
                                                        <div>التوقيع : ........................</div>
                                                    </div>
                                                    <div className="p-2 space-y-1">
                                                        <div>التوقيع : ........................</div>
                                                        <div>الاسم : <span className="font-black text-slate-900 dark:text-white">{employeeUserData?.name || profile?.name || 'الموظف'}</span></div>
                                                        <div>العنوان الوظيفي : <span className="font-bold text-slate-600 dark:text-slate-400">{employeeUserData?.jobTitle || employeeUserData?.position || profile?.jobTitle || 'موظف'}</span></div>
                                                    </div>
                                                </div>

                                                <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                                    <div>مسؤول الشعبة : ........................</div>
                                                    <div>مدير القسم : علي صباح حسن</div>
                                                </div>
                                            </div>
                                        </div>
                                    </>
                                ) : activeTab === 'work_duties' ? (
                                    /* نموذج واجب العمل */
                                    <>
                                        <div>
                                            <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                                موضوع / عنوان الواجب المكلف به *
                                            </label>
                                            <input 
                                                name="title" 
                                                required 
                                                placeholder="مثال: واجب جرد ومطابقة المواد في هيأة التوزيع" 
                                                className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" 
                                            />
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    جهة أو موقع تنفيذ الواجب *
                                                </label>
                                                <input 
                                                    name="location" 
                                                    required 
                                                    placeholder="مثال: مستودع الرصافة / مقر الهيأة" 
                                                    className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" 
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    تاريخ تنفيذ الواجب *
                                                </label>
                                                <input 
                                                    name="dutyDate" 
                                                    type="date" 
                                                    required 
                                                    className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" 
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                                تفاصيل الواجب والمهام المنجزة *
                                            </label>
                                            <textarea 
                                                name="details" 
                                                required 
                                                rows={3} 
                                                placeholder="اكتب تفاصيل التكليف والمهام المنفذة خلال الواجب..." 
                                                className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none"
                                            />
                                        </div>
                                    </>
                                ) : activeTab === 'sick_leaves' ? (
                                    /* نموذج الإجازة المرضية */
                                    <>
                                        <div>
                                            <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                                المستشفى / المركز الصحي المانح للإجازة *
                                            </label>
                                            <input 
                                                name="clinicName" 
                                                required 
                                                placeholder="مثال: مستشفى اليرموك التعليمي / المركز الصحي في المنصور" 
                                                className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" 
                                            />
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    تاريخ بدء الإجازة المرضية *
                                                </label>
                                                <input 
                                                    name="startDate" 
                                                    type="date" 
                                                    required 
                                                    className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" 
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                                    عدد أيام الإجازة المرضية *
                                                </label>
                                                <input 
                                                    name="daysCount" 
                                                    type="number" 
                                                    min="1" 
                                                    defaultValue="1" 
                                                    required 
                                                    className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" 
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                                التشخيص الطبي / ملاحظات الإجازة *
                                            </label>
                                            <textarea 
                                                name="details" 
                                                required 
                                                rows={3} 
                                                placeholder="اكتب وصف الحالة المرضية وتوصية التقرير الطبي المرفق..." 
                                                className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none"
                                            />
                                        </div>
                                    </>
                                ) : (
                                    /* النموذج العام للمقترحات أو السجلات */
                                    <>
                                        <div>
                                            <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                                {activeTab === 'suggestions' ? 'عنوان وفكرة المقترح *' : 'العنوان / الموضوع *'}
                                            </label>
                                            <input name="title" required placeholder={activeTab === 'suggestions' ? 'مثال: مقترح تطوير آلية فحص الحوضيات إلكترونياً' : 'العنوان / الموضوع'} className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none" />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                                {activeTab === 'suggestions' ? 'شرح وتفاصيل المقترح وأهدافه *' : 'التفاصيل *'}
                                            </label>
                                            <textarea name="details" required rows={4} placeholder={activeTab === 'suggestions' ? 'اكتب تفاصيل مقترحك والنتائج المتوقعة منه...' : 'التفاصيل...'} className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none"></textarea>
                                        </div>
                                    </>
                                )}

                                {/* قسم إرفاق الملف الإلزامي للمقترحات وواجبات العمل والمرضيات */}
                                {(activeTab === 'suggestions' || activeTab === 'work_duties' || activeTab === 'sick_leaves' || activeTab === 'leaves') && (
                                    <div className="space-y-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                                        <div className="flex items-center justify-between">
                                            <label className="block text-xs font-black text-slate-800 dark:text-white">
                                                {activeTab === 'suggestions' ? 'مرفق المقترح (صورة أو ملف PDF)' :
                                                 activeTab === 'work_duties' ? 'ورقة أمر الواجب الرسمي (صورة أو ملف PDF)' :
                                                 activeTab === 'sick_leaves' ? 'التقرير الطبي / ورقة المرضية المعتمدة (صورة أو ملف PDF)' :
                                                 'وثيقة أو كتاب الإجازة المرفق (اختياري)'}
                                                {activeTab !== 'leaves' && <span className="text-rose-500"> * إلزامي</span>}
                                            </label>
                                            <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                                {activeTab === 'work_duties' ? 'يُشترط إرفاق ورقة الواجب للاعتماد' :
                                                 activeTab === 'sick_leaves' ? 'يُشترط إرفاق التقرير الطبي المعتمد' :
                                                 activeTab === 'suggestions' ? 'يُشترط إرفاق وثيقة المقترح' : 'صورة أو PDF'}
                                            </span>
                                        </div>

                                        <input 
                                            type="file" 
                                            ref={suggestionFileInputRef} 
                                            onChange={handleSuggestionFileChange} 
                                            accept="image/*,application/pdf" 
                                            className="hidden" 
                                        />

                                        {!suggestionAttachment ? (
                                            <button
                                                type="button"
                                                onClick={() => suggestionFileInputRef.current?.click()}
                                                disabled={suggestionFileUploading}
                                                className={`w-full border-2 border-dashed rounded-2xl p-4 flex flex-col items-center justify-center gap-1.5 transition-all group cursor-pointer ${
                                                    activeTab === 'work_duties' ? 'border-blue-400/60 hover:border-blue-500 bg-blue-500/5 hover:bg-blue-500/10' :
                                                    activeTab === 'sick_leaves' ? 'border-pink-400/60 hover:border-pink-500 bg-pink-500/5 hover:bg-pink-500/10' :
                                                    activeTab === 'leaves' ? 'border-rose-400/60 hover:border-rose-500 bg-rose-500/5 hover:bg-rose-500/10' :
                                                    'border-amber-400/60 hover:border-amber-500 bg-amber-500/5 hover:bg-amber-500/10'
                                                }`}
                                            >
                                                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center group-hover:scale-110 transition-transform">
                                                    {suggestionFileUploading ? (
                                                        <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                                                    ) : (
                                                        <Paperclip className="w-5 h-5" />
                                                    )}
                                                </div>
                                                <span className="text-xs font-black text-slate-800 dark:text-white">
                                                    {suggestionFileUploading ? 'جاري ضغط وتجهيز المرفق...' : 
                                                     activeTab === 'work_duties' ? 'اضغط هنا لرفع ورقة أمر الواجب الرسمي (صورة أو PDF)' :
                                                     activeTab === 'sick_leaves' ? 'اضغط هنا لرفع التقرير الطبي / ورقة المرضية (صورة أو PDF)' :
                                                     activeTab === 'leaves' ? 'اضغط هنا لرفع مرفق الإجازة إن وجد (اختياري)' :
                                                     'اضغط هنا لرفع صورة المقترح أو ملف PDF'}
                                                </span>
                                                <span className="text-[10px] font-bold text-slate-400">
                                                    يدعم الصور والوثائق الممسوحة ضوئياً وملفات PDF
                                                </span>
                                            </button>
                                        ) : (
                                            <div className="p-3.5 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-between gap-3">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
                                                        {suggestionAttachmentType === 'pdf' ? <FileText className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                                                    </div>
                                                    <div className="min-w-0 text-right">
                                                        <div className="text-xs font-black text-slate-800 dark:text-white truncate">
                                                            {suggestionAttachmentName || 'الوثيقة المرفقة'}
                                                        </div>
                                                        <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                                            <Check className="w-3 h-3" /> تم تجهيز الملف بنجاح
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2 flex-shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => setViewingAttachment({ url: suggestionAttachment, title: 'معاينة المرفق', name: suggestionAttachmentName, type: suggestionAttachmentType })}
                                                        className="px-2.5 py-1 text-xs font-black rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 cursor-pointer"
                                                    >
                                                        معاينة
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => { setSuggestionAttachment(null); setSuggestionAttachmentName(''); }}
                                                        className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/20 rounded-lg transition-colors cursor-pointer"
                                                        title="حذف المرفق"
                                                    >
                                                        <X className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </BasicModal>
                    )}

                    {/* نافذة اختيار وتأكيد الدورة التدريبية لوحدة تقييم الأداء */}
                    {selectingCourseModal && (
                        <div className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200" dir="rtl">
                            <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                                <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                                    <div className="flex items-center gap-2">
                                        <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                                            <GraduationCap className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h3 className="font-black text-sm text-slate-800 dark:text-white">
                                                تأكيد اختيار الدورة وإشعار وحدة تقييم الأداء
                                            </h3>
                                            <p className="text-[11px] font-bold text-slate-400">
                                                سيتم إرسال بيانات استحقاقك الوظيفي لوحدة تقييم الأداء
                                            </p>
                                        </div>
                                    </div>
                                    <button 
                                        type="button" 
                                        onClick={() => setSelectingCourseModal(null)}
                                        className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>

                                <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/60 dark:border-indigo-800/60 text-xs space-y-1">
                                    <span className="text-indigo-700 dark:text-indigo-300 font-black block">الدورة المختارة:</span>
                                    <h4 className="font-black text-slate-900 dark:text-white text-sm">{selectingCourseModal.title}</h4>
                                    {selectingCourseModal.details && (
                                        <p className="text-slate-600 dark:text-slate-400 mt-1">{selectingCourseModal.details}</p>
                                    )}
                                </div>

                                {/* شبكة بيانات الموظف التي تظهر لوحدة تقييم الأداء */}
                                <div className="space-y-2">
                                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300">
                                        بياناتك المعروضة لوحدة تقييم الأداء (المطابقة لملف الخدمة):
                                    </label>
                                    <div className="grid grid-cols-2 gap-2 text-xs">
                                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                            <span className="text-[10px] text-slate-400 block mb-0.5">العنوان الوظيفي</span>
                                            <span className="font-bold text-slate-800 dark:text-white">{employeeUserData?.jobTitle || profile?.jobTitle || profile?.title || 'موظف'}</span>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                            <span className="text-[10px] text-slate-400 block mb-0.5">الدرجة والمرحلة</span>
                                            <span className="font-bold text-slate-800 dark:text-white">
                                                {employeeUserData?.grade || profile?.grade || 'الدرجة الخامسة'} - {employeeUserData?.stage || profile?.stage || 'المرحلة 2'}
                                            </span>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 col-span-2">
                                            <span className="text-[10px] text-slate-400 block mb-0.5">تاريخ الاستحقاق القادم (علاوة / ترفيع)</span>
                                            <span className="font-bold font-mono text-slate-800 dark:text-white" dir="ltr">
                                                {employeeUserData?.bonusDate || employeeUserData?.nextPromotionDate || profile?.bonusDate || '2026-11-01'}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                        الدورات التي يحتاجها الموظف (المقررة لترقيته وفق الخدمة المدنية):
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={neededCoursesText}
                                        onChange={(e) => setNeededCoursesText(e.target.value)}
                                        placeholder="اكتب الدورات الحتمية أو التطويرية المطلوبة لترقيتك القادمة..."
                                        className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white dark:bg-slate-800 p-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                                    />
                                    <span className="text-[10px] text-slate-400 font-bold block mt-1">
                                        * ستصل هذه المعلومات إلى وحدة تقييم الأداء لاعتماد ترشيحك في الدورة وإدراجك في الأمر الإداري.
                                    </span>
                                </div>

                                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                                    <button
                                        type="button"
                                        onClick={() => setSelectingCourseModal(null)}
                                        className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all"
                                    >
                                        إلغاء
                                    </button>
                                    <button
                                        type="button"
                                        disabled={submittingCourseNomination}
                                        onClick={handleConfirmCourseNomination}
                                        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-2 shadow-lg shadow-indigo-600/25 transition-all disabled:opacity-50"
                                    >
                                        {submittingCourseNomination ? (
                                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                        ) : (
                                            <Check className="w-4 h-4" />
                                        )}
                                        <span>تأكيد الاختيار وإشعار وحدة تقييم الأداء</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* نافذة معاينة المرفق */}
                    {viewingAttachment && (
                        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200" dir="rtl">
                            <div className="relative w-full max-w-3xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col max-h-[90vh]">
                                <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Paperclip className="w-5 h-5 text-indigo-500" />
                                        <h3 className="font-black text-sm text-slate-800 dark:text-white truncate">
                                            {viewingAttachment.title} {viewingAttachment.name ? `- ${viewingAttachment.name}` : ''}
                                        </h3>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <a
                                            href={viewingAttachment.url}
                                            download={viewingAttachment.name || 'proposal_attachment'}
                                            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5"
                                        >
                                            <Download className="w-3.5 h-3.5" /> تحميل
                                        </a>
                                        <button
                                            onClick={() => setViewingAttachment(null)}
                                            className="p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
                                        >
                                            <X className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                                <div className="p-4 overflow-y-auto flex-1 flex items-center justify-center bg-slate-50 dark:bg-slate-950/50">
                                    {viewingAttachment.url.startsWith('data:application/pdf') || viewingAttachment.name?.toLowerCase().endsWith('.pdf') ? (
                                        <iframe src={viewingAttachment.url} className="w-full h-[65vh] rounded-2xl border-0" title="PDF Preview" />
                                    ) : (
                                        <img src={viewingAttachment.url} alt="مرفق المقترح" className="max-w-full max-h-[70vh] rounded-2xl object-contain shadow-md" />
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
