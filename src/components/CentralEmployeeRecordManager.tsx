"use client";

import { scannerPing, scannerFetchScan, openScannerSetup } from '@/lib/scannerBridge';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { db, auth } from '@/lib/firebase';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, deleteDoc, doc, where, updateDoc, setDoc, getDoc } from 'firebase/firestore';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import {
    BookOpen, ClipboardList, Users, Send, GraduationCap, TrendingUp, Plane, Calendar, Clock,
    Plus, Trash2, ArrowRight, CheckSquare, ChevronRight, CheckCircle, Briefcase, X, Lightbulb,
    Paperclip, FileText, Eye, Download, Award, CheckCircle2, Filter, Building2, ChevronDown, Check,
    AlertCircle, Printer, Search, Sparkles, FileSpreadsheet, Table2, UploadCloud, LayoutGrid, ShieldCheck
} from 'lucide-react';
import type * as XLSX from 'xlsx';
import { loadXLSX } from '@/lib/lazyLibs';
import BasicModal from './BasicModal';
import { normalizeDepartmentName, OFFICIAL_DEPARTMENTS } from '@/lib/departments';
import { compressDocumentScan } from '@/lib/imageCompression';
import { STAFF_DATA } from '@/lib/staffData';
import { logActivity } from '@/lib/activityLog';
import { buildQualityStaffRoster, isStaffActive, isStaffInTotalCadre, isStaffPermanent, isStaffContract, readStaffCache, listenQualityStaffRoster } from '@/lib/qualityRoster';
import { syncStaffMemberChange } from '@/lib/syncEngine';
import { printOfficialLeaveForm, getArabicDayName } from '@/lib/officialDocumentTemplates';
import {
    BUILTIN_OFFICIAL_FORMS,
    FORM_SCHEMA_PRESETS,
    SmartFormField,
    SmartFormFieldType,
    prefillDynamicFormValues,
    getMissingDynamicFormFields,
    parseColumnsTextToFields,
    exportFormResponsesToExcel,
    printFormResponsesToPdf,
    formatIraqDateDisplay,
    areSameEmployeeNames,
    normalizeArabicPersonName,
    OFFICIAL_HR_DATA_FORM_ID,
    OFFICIAL_HIGHER_DEGREES_FORM_ID,
    isHigherDegreeMasterOrAbove,
    preferRosterName,
} from '@/lib/officialHrForms';
import { listenSensitive } from '@/lib/staffSheetStore';

const tabsConfig: any = {
    'instructions_circulars': { title: 'التعليمات والتعاميم المركزية', icon: <BookOpen className="w-6 h-6 text-blue-400" />, bg: 'blue' },
    'forms': { title: 'ملء المعلومات والاستمارات', icon: <ClipboardList className="w-6 h-6 text-emerald-400" />, bg: 'emerald' },
    'committees': { title: 'اللجان', icon: <Users className="w-6 h-6 text-amber-400" />, bg: 'amber' },
    'employee_forwarded_mail': { title: 'البريد المحول للموظف', icon: <Send className="w-6 h-6 text-teal-400" />, bg: 'teal' },
    'courses': { title: 'الدورات', icon: <GraduationCap className="w-6 h-6 text-indigo-400" />, bg: 'indigo' },
    'bonuses_title': { title: 'العلاوات وتغير عنوان', icon: <TrendingUp className="w-6 h-6 text-pink-400" />, bg: 'pink' },
    'missions': { title: 'الايفادات', icon: <Plane className="w-6 h-6 text-cyan-400" />, bg: 'cyan' },
    'leaves': { title: 'الاجازات', icon: <Calendar className="w-6 h-6 text-rose-400" />, bg: 'rose' },
    'time_offs': { title: 'الزمنيات', icon: <Clock className="w-6 h-6 text-lime-400" />, bg: 'lime' },
    'attendance': { title: 'حضور الموظفين', icon: <CheckCircle className="w-6 h-6 text-emerald-400" />, bg: 'emerald' },
    'overtime': { title: 'الساعات الاضافية', icon: <Clock className="w-6 h-6 text-orange-400" />, bg: 'orange' },
    'work_duties': { title: 'واجبات العمل', icon: <Briefcase className="w-6 h-6 text-blue-400" />, bg: 'blue' },
    'absences': { title: 'الغيابات', icon: <X className="w-6 h-6 text-red-400" />, bg: 'red' },
    'sick_leaves': { title: 'المرضيات', icon: <Plus className="w-6 h-6 text-pink-400" />, bg: 'pink' },
    'suggestions': { title: 'اقتراحات الموظفين', icon: <Lightbulb className="w-6 h-6 text-yellow-400" />, bg: 'yellow' }
};

export default function CentralEmployeeRecordManager({
    activeTab,
    onBack,
    departmentName
}: {
    activeTab: string;
    onBack?: () => void;
    departmentName?: string;
}) {
    const { user, profile } = useAuth() as any;
    const [records, setRecords] = useState<any[]>([]);
    const [employees, setEmployees] = useState<any[]>([]);
    const [showAddModal, setShowAddModal] = useState(false);

    // Form state for central records
    const [selectedEmployees, setSelectedEmployees] = useState<string[]>([]);
    const [selectAll, setSelectAll] = useState(false);
    const [formsSearch, setFormsSearch] = useState('');
    const [formsCategoryFilter, setFormsCategoryFilter] = useState<'all' | 'official' | 'custom'>('all');
    const [formsLayoutMode, setFormsLayoutMode] = useState<'cards' | 'table'>('cards');

    // حقول خاصة بتغيير العنوان الوظيفي والعلاوات والترفيعات (ربط مباشر مع جدول الملاك)
    const [bonusActionType, setBonusActionType] = useState<'تغيير عنوان وظيفي' | 'علاوة سنوية وترفيع' | 'تعديل درجة ومرحلة' | 'أخرى'>('تغيير عنوان وظيفي');
    const [newJobTitle, setNewJobTitle] = useState('');
    const [newGrade, setNewGrade] = useState('');
    const [newStage, setNewStage] = useState('');
    const [nextPromotionDate, setNextPromotionDate] = useState('');

    // حقول تفصيلية خاصة بالدورات التدريبية
    const [courseLocation, setCourseLocation] = useState('');
    const [courseDuration, setCourseDuration] = useState('');
    const [targetAudience, setTargetAudience] = useState('');

    // Suggestions Workflow States
    const [forwardingSuggestion, setForwardingSuggestion] = useState<any | null>(null);
    const [branchRecommendationText, setBranchRecommendationText] = useState('');
    const [directingSuggestion, setDirectingSuggestion] = useState<any | null>(null);
    const [directorDirectiveText, setDirectorDirectiveText] = useState('');
    const [submittingAction, setSubmittingAction] = useState(false);
    const [viewingAttachment, setViewingAttachment] = useState<{ url: string; title: string; name?: string; type?: string } | null>(null);

    // Suggestions Filter States
    const [suggestionStageFilter, setSuggestionStageFilter] = useState<'ALL' | 'branch_review' | 'director_review' | 'completed'>(
        activeTab === 'leaves' ? 'director_review' : 'ALL'
    );
    const [suggestionDeptFilter, setSuggestionDeptFilter] = useState<string>('ALL');
    // Form submissions review states
    const [viewingFormRecord, setViewingFormRecord] = useState<any | null>(null);
    const [formResponses, setFormResponses] = useState<any[]>([]);
    const [staffSensitiveMap, setStaffSensitiveMap] = useState<Record<string, Record<string, any>>>({});
    const [loadingFormResponses, setLoadingFormResponses] = useState(false);
    const [formViewMode, setFormViewMode] = useState<'table' | 'cards'>('table');
    const [formStatusFilter, setFormStatusFilter] = useState<'all' | 'submitted' | 'pending'>('all');
    const [formDeptFilter, setFormDeptFilter] = useState<string>('ALL');
    const [formSearchQuery, setFormSearchQuery] = useState<string>('');
    const [exportingFormExcel, setExportingFormExcel] = useState(false);
    const formTableScrollRef = useRef<HTMLDivElement>(null);

    // Smart dynamic form builder states (for activeTab === 'forms')
    const [smartFormFields, setSmartFormFields] = useState<SmartFormField[]>([]);
    const [smartFormTitle, setSmartFormTitle] = useState('');
    const [smartFormOrderNumber, setSmartFormOrderNumber] = useState('');
    const [smartFormDetails, setSmartFormDetails] = useState('');
    const [smartColumnsPaste, setSmartColumnsPaste] = useState('');
    const [smartAiAnalyzing, setSmartAiAnalyzing] = useState(false);
    const [smartAiNotice, setSmartAiNotice] = useState('');
    const [smartTargetPermanentOnly, setSmartTargetPermanentOnly] = useState(true);
    const smartSchemaFilesRef = useRef<HTMLInputElement>(null);
    const smartExcelHeadersRef = useRef<HTMLInputElement>(null);

    // Course nominations review states (Performance Evaluation Unit)
    const [viewingCourseRecord, setViewingCourseRecord] = useState<any | null>(null);
    const [courseNominations, setCourseNominations] = useState<any[]>([]);
    const [loadingCourseNominations, setLoadingCourseNominations] = useState(false);
    const [updatingNominationId, setUpdatingNominationId] = useState<string | null>(null);

    // إرفاق كتاب رسمي أو أمر إداري أو وثيقة عند الإضافة المركزية (خاصة للتعليمات والتعاميم)
    const [centralAttachment, setCentralAttachment] = useState<string | null>(null);
    const [centralAttachmentName, setCentralAttachmentName] = useState<string>('');
    const [centralAttachmentType, setCentralAttachmentType] = useState<'image' | 'pdf'>('image');
    const [centralUploading, setCentralUploading] = useState(false);
    const centralFileInputRef = useRef<HTMLInputElement>(null);

    const handleCentralFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) {
            globalShowAlert('حجم الملف كبير جداً، يرجى اختيار ملف أقل من 5 ميغابايت', 'warning');
            return;
        }
        setCentralUploading(true);
        try {
            const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
            setCentralAttachmentType(isPdf ? 'pdf' : 'image');
            setCentralAttachmentName(file.name);
            const compressed = await compressDocumentScan(file);
            setCentralAttachment(compressed);
            globalShowAlert('تم إرفاق الكتاب / المستند بنجاح', 'success');
        } catch (err) {
            console.error(err);
            globalShowAlert('فشل إرفاق الملف، يرجى إعادة المحاولة', 'error');
        } finally {
            setCentralUploading(false);
        }
    };

    const [employeeFilterText, setEmployeeFilterText] = useState('');

    const handleCentralScanner = async () => {
        globalShowAlert('جاري فحص اتصال السكنر بالحاسوب...', 'info');
        try {
            const pingCheck = await scannerPing();
            if (!pingCheck.ok) throw new Error('Bridge offline');
        } catch {
            openScannerSetup();
            return;
        }

        try {
            globalShowAlert('تم الاتصال بالسكنر! يرجى وضع الكتاب وتأكيد السحب من نافذة السكنر...', 'info');
            setCentralUploading(true);
            const response = await scannerFetchScan();
            if (!response.ok) {
                const errJson = await response.json().catch(() => null);
                throw new Error(errJson?.error || 'فشل سحب المستند من الماسح الضوئي');
            }
            const data = await response.json();
            if (data && data.image) {
                const compressed = await compressDocumentScan(data.image);
                setCentralAttachment(compressed);
                setCentralAttachmentType('image');
                setCentralAttachmentName(`سحب_سكنر_${Date.now()}.jpg`);
                globalShowAlert('تم سحب الكتاب الرسمي من السكنر وضغطه بنجاح!', 'success');
            }
        } catch (err: any) {
            console.error(err);
            globalShowAlert(err?.message || 'فشل سحب المستند من السكنر', 'error');
        } finally {
            setCentralUploading(false);
        }
    };

    useEffect(() => {
        if (!viewingFormRecord) {
            setFormResponses([]);
            return;
        }
        setLoadingFormResponses(true);
        let primaryList: any[] = [];
        let hubList: any[] = [];
        const mergeResponses = () => {
            const byKey = new Map<string, any>();
            hubList.forEach((item) => {
                const k = item.employeeId || item.id;
                if (k) byKey.set(k, item);
            });
            primaryList.forEach((item) => {
                const k = item.employeeId || item.id;
                if (k) byKey.set(k, item);
            });
            setFormResponses(Array.from(byKey.values()));
            setLoadingFormResponses(false);
        };

        const qSubs = query(
            collection(db, 'employee_form_submissions'),
            where('recordId', '==', viewingFormRecord.id)
        );
        const unsub1 = onSnapshot(qSubs, (snap) => {
            primaryList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            mergeResponses();
        }, (err) => {
            console.warn('Form submissions snapshot error:', err);
            setLoadingFormResponses(false);
        });

        const qHub = query(
            collection(db, 'developer_chats', 'employee_form_submissions_hub', 'messages'),
            where('recordId', '==', viewingFormRecord.id)
        );
        const unsub2 = onSnapshot(qHub, (snap) => {
            hubList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            mergeResponses();
        }, () => {});

        const unsubSens = listenSensitive((map) => {
            setStaffSensitiveMap(map || {});
        });

        return () => { unsub1(); unsub2(); unsubSens(); };
    }, [viewingFormRecord]);

    useEffect(() => {
        if (!viewingCourseRecord) {
            setCourseNominations([]);
            return;
        }
        setLoadingCourseNominations(true);
        const qNominations = query(
            collection(db, 'employee_course_nominations'),
            where('courseId', '==', viewingCourseRecord.id)
        );
        const unsub = onSnapshot(qNominations, (snap) => {
            setCourseNominations(snap.docs.map(d => ({ id: d.id, ...d.data() })));
            setLoadingCourseNominations(false);
        }, (err) => {
            console.warn('Course nominations snapshot error:', err);
            setLoadingCourseNominations(false);
        });
        return () => unsub();
    }, [viewingCourseRecord]);

    const handleUpdateNominationStatus = async (nominationId: string, status: 'approved' | 'rejected', label: string) => {
        setUpdatingNominationId(nominationId);
        try {
            await updateDoc(doc(db, 'employee_course_nominations', nominationId), {
                status,
                statusLabel: label,
                reviewedBy: profile?.name || user?.displayName || 'وحدة تقييم الأداء',
                reviewedAt: serverTimestamp()
            });
            globalShowAlert(`تم ${status === 'approved' ? 'قبول واعتماد' : 'تحديث'} ترشيح الموظف بنجاح`, 'success');
        } catch (err) {
            console.error(err);
            globalShowAlert('حدث خطأ أثناء تحديث حالة الترشيح', 'error');
        } finally {
            setUpdatingNominationId(null);
        }
    };

    const config = tabsConfig[activeTab];

    // الصلاحيات والصفة الإدارية
    const currentRole = profile?.role || user?.role || '';
    const isLeadership = ['admin', 'department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'].includes(currentRole);
    const isBranchSupervisor = ['branch_manager', 'deputy_branch_manager', 'مسؤول شعبة', 'وكيل مسؤول شعبة', 'وكيل شعبة'].includes(currentRole);
    const userDept = normalizeDepartmentName(departmentName || profile?.department || user?.department || '');
    const isAdminBranchUser = userDept.includes('الإدارة') || isLeadership;

    useEffect(() => {
        if (activeTab === 'leaves') {
            setSuggestionStageFilter('director_review');
        } else if (activeTab === 'suggestions') {
            setSuggestionStageFilter(isLeadership ? 'director_review' : 'ALL');
        } else {
            setSuggestionStageFilter('ALL');
        }
    }, [activeTab, isLeadership]);

    useEffect(() => {
        // Initial instant load from staff cache if available (100% linked to Quality Unit's جدول الملاك)
        const loadFromCache = () => {
            const cached = readStaffCache();
            const canonicalCached = buildQualityStaffRoster(cached || []);
            const activeCached = canonicalCached.filter(emp => isStaffInTotalCadre(emp));
            activeCached.sort((a, b) => (a.department || '').localeCompare(b.department || '') || (a.name || '').localeCompare(b.name || ''));
            setEmployees(activeCached);
        };
        loadFromCache();

        const handleCacheUpdated = () => {
            loadFromCache();
        };
        window.addEventListener('opdc_staff_cache_updated', handleCacheUpdated);

        // Live subscribe to Quality Unit's StaffTable roster across all sync layers
        const unsubEmps = listenQualityStaffRoster((canonicalRoster) => {
            const activeRoster = canonicalRoster.filter(emp => isStaffInTotalCadre(emp));
            activeRoster.sort((a, b) => (a.department || '').localeCompare(b.department || '') || (a.name || '').localeCompare(b.name || ''));
            setEmployees(activeRoster);
        });

        // جلب السجلات المرتبطة بالتبويب من المجموعتين المركزية وسجلات الموظفين
        const isDualCollectionTab = [
            'suggestions', 'leaves', 'work_duties', 'sick_leaves',
            'attendance', 'missions', 'time_offs', 'absences', 'overtime'
        ].includes(activeTab);

        if (isDualCollectionTab) {
            const isLeavesTab = activeTab === 'leaves';
            const centralCol = collection(db, 'central_employee_records');
            const empCol = collection(db, 'employee_records');
            const hubCol = collection(db, 'developer_chats', 'morning_status_records', 'messages');

            const qCentral = isLeavesTab
                ? query(centralCol, where('type', 'in', ['leaves', 'sick_leaves']))
                : query(centralCol, where('type', '==', activeTab));

            const qEmp = isLeavesTab
                ? query(empCol, where('type', 'in', ['leaves', 'sick_leaves']))
                : query(empCol, where('type', '==', activeTab));

            const qHub = isLeavesTab
                ? query(hubCol, where('type', 'in', ['leaves', 'sick_leaves']))
                : query(hubCol, where('type', '==', activeTab));

            let centralDocs: any[] = [];
            let empDocs: any[] = [];
            let hubDocs: any[] = [];
            let morningStatusDocs: any[] = [];

            const updateCombined = () => {
                const map = new Map<string, any>();
                morningStatusDocs.forEach(d => map.set(d.id, d));
                hubDocs.forEach(d => map.set(d.id, { ...(map.get(d.id) || {}), ...d }));
                centralDocs.forEach(d => map.set(d.id, { ...(map.get(d.id) || {}), ...d }));
                empDocs.forEach(d => map.set(d.id, { ...(map.get(d.id) || {}), ...d }));
                const combined = Array.from(map.values());
                const getTime = (r: any) => {
                    if (r.timestamp?.seconds) return r.timestamp.seconds;
                    if (r.updatedAt) {
                        const t = new Date(r.updatedAt).getTime();
                        if (!isNaN(t)) return t / 1000;
                    }
                    if (r.date) {
                        const t = new Date(r.date).getTime();
                        if (!isNaN(t)) return t / 1000;
                    }
                    return 0;
                };
                combined.sort((a, b) => getTime(b) - getTime(a));
                setRecords(combined);
            };

            const unsubCentral = onSnapshot(qCentral, (snap) => {
                centralDocs = snap.docs.map(d => ({ id: d.id, ...d.data(), isCentral: true }));
                updateCombined();
            }, (err) => {
                console.warn('CentralEmployeeRecordManager central snapshot notice:', err?.message);
            });

            const unsubEmp = onSnapshot(qEmp, (snap) => {
                empDocs = snap.docs.map(d => ({ id: d.id, ...d.data(), isEmployeeSubmission: true }));
                updateCombined();
            }, (err) => {
                console.warn('CentralEmployeeRecordManager employee snapshot notice:', err?.message);
            });

            const unsubHub = onSnapshot(qHub, (snap) => {
                hubDocs = snap.docs.map(d => ({ id: d.id, ...d.data(), isCentral: true }));
                updateCombined();
            }, () => { });

            // الاستماع الحي والمباشر لكافة مواقف الشعب الصباحية لاستخراج حركات الدوام والإجازات والغيابات والإيفادات فوراً لوحدة البصمة
            let unsubMorningDaily: (() => void) | null = null;
            let unsubMorningHub: (() => void) | null = null;
            const isMorningStatusApplicable = ['leaves', 'sick_leaves', 'absences', 'missions', 'time_offs', 'work_duties', 'attendance'].includes(activeTab);
            if (isMorningStatusApplicable) {
                const processMorningDocs = (snapDocs: any[]) => {
                    const list: any[] = [];
                    snapDocs.forEach(d => {
                        const docData = typeof d.data === 'function' ? d.data() : d;
                        if (!docData || !docData.date || !Array.isArray(docData.records)) return;
                        const date = docData.date;
                        const deptName = docData.departmentName || '';
                        const deptId = docData.departmentId || '';

                        docData.records.forEach((r: any) => {
                            const st = String(r.status || '');
                            let matchesThisTab = false;
                            let itemType = activeTab;
                            let itemTitle = '';
                            let itemDetails = r.notes || '';
                            const isSick = st === 'مرضية' || st.includes('مرضية');
                            const isLeave = st === 'إجازة' || st === 'مرضية' || st === 'إجازة 5 سنوات' || st === 'أمومة' || st === 'عجز طبي' || st.includes('إجازة') || st.includes('مرضية');

                            if (activeTab === 'leaves') {
                                matchesThisTab = isLeave;
                                itemType = isSick ? 'sick_leaves' : 'leaves';
                                const leaveTypeLabel = isSick ? 'إجازة مرضية' : (st === 'أمومة' ? 'إجازة أمومة' : (st === 'إجازة 5 سنوات' ? 'إجازة 5 سنوات' : 'إجازة اعتيادية'));
                                itemTitle = `طلب إجازة (${leaveTypeLabel}) - ${r.employeeName}`;
                            } else if (activeTab === 'sick_leaves') {
                                matchesThisTab = isSick;
                                itemType = 'sick_leaves';
                                itemTitle = `إجازة مرضية - ${r.employeeName}`;
                            } else if (activeTab === 'absences') {
                                matchesThisTab = st === 'غياب';
                                itemType = 'absences';
                                itemTitle = `غياب عن الدوام - ${r.employeeName}`;
                            } else if (activeTab === 'missions') {
                                matchesThisTab = st === 'إيفاد';
                                itemType = 'missions';
                                itemTitle = `إيفاد رسمي - ${r.employeeName}`;
                            } else if (activeTab === 'time_offs') {
                                matchesThisTab = st === 'زمنية';
                                itemType = 'time_offs';
                                itemTitle = `إجازة زمنية جزئية - ${r.employeeName}`;
                            } else if (activeTab === 'work_duties') {
                                matchesThisTab = st === 'واجب عمل';
                                itemType = 'work_duties';
                                itemTitle = `واجب عمل رسمي - ${r.employeeName}`;
                            } else if (activeTab === 'attendance') {
                                matchesThisTab = st === 'حضور';
                                itemType = 'attendance';
                                itemTitle = `حضور فعلي - ${r.employeeName}`;
                            }

                            if (!matchesThisTab) return;

                            const cleanEmpKey = (r.employeeId || r.employeeName || '').trim().replace(/[\s/\\.]+/g, '_');
                            const recDocId = isLeave ? `morning_leave_${date}_${cleanEmpKey}` : `morning_${itemType}_${date}_${cleanEmpKey}`;
                            const isApproved = Boolean(r.directorApproved || r.status === 'approved_by_director' || r.status === 'approved');

                            const itemPayload = {
                                id: recDocId,
                                type: itemType,
                                subType: itemType,
                                title: itemTitle,
                                details: itemDetails || `حركة مسجلة ومثبتة ضمن الموقف الصباحي اليومي لشعبة (${deptName})`,
                                startDate: date,
                                endDate: date,
                                date: date,
                                dutyDate: date,
                                daysCount: '1',
                                circumstances: r.notes || 'مسجلة بالموقف الصباحي',
                                employeeName: r.employeeName,
                                employeeId: r.employeeId || '',
                                jobTitle: r.jobTitle || '',
                                unit: r.unit || deptName,
                                department: deptName,
                                departmentId: deptId,
                                morningStatusDate: date,
                                notes: r.notes || 'مرسلة ضمن الموقف الصباحي اليومي',
                                source: 'morning_status',
                                sourceLabel: 'الموقف الصباحي اليومي (وارد لوحدة البصمة)',
                                submittedBy: docData.submittedBy || 'مسؤول الشعبة',
                                submittedBySupervisor: true,
                                forwardedToDirector: isLeave,
                                visibleToAdmin: true,
                                isCentral: true,
                                stage: isApproved ? 'completed' : (isLeave ? 'director_review' : 'completed'),
                                status: isApproved ? 'approved_by_director' : (isLeave ? 'forwarded_to_director' : 'approved'),
                                statusLabel: isApproved ? 'معتمدة بموافقة مدير القسم' : (isLeave ? 'موافقة مسؤول الشعبة بالموقف الصباحي - بانتظار موافقة مدير القسم' : 'معتمد بالموقف الصباحي'),
                                directorApproved: isApproved,
                                directorNotes: r.directorNotes || '',
                                updatedAt: docData.updatedAt || date,
                            };
                            list.push(itemPayload);

                            // لا نكتب لقاعدة البيانات من داخل مستمع القراءة: كان يعيد directorApproved=false فوق اعتماد مدير القسم
                            // ويولّد عشرات الكتابات مع كل تحديث للموقف من كل متصفح مفتوح.
                        });
                    });
                    morningStatusDocs = list;
                    updateCombined();
                };

                try {
                    unsubMorningDaily = onSnapshot(collection(db, 'daily_morning_status'), (snap) => {
                        processMorningDocs(snap.docs);
                    }, () => { });
                } catch (_) { }

                try {
                    unsubMorningHub = onSnapshot(collection(db, 'developer_chats', 'morning_status_hub', 'messages'), (snap) => {
                        processMorningDocs(snap.docs);
                    }, () => { });
                } catch (_) { }
            }

            return () => {
                window.removeEventListener('opdc_staff_cache_updated', handleCacheUpdated);
                unsubEmps();
                unsubCentral();
                unsubEmp();
                unsubHub();
                if (unsubMorningDaily) unsubMorningDaily();
                if (unsubMorningHub) unsubMorningHub();
            };
        } else {
            // Fetch Central Records for other tabs (without strict orderBy to prevent dropping docs missing timestamp)
            if (activeTab === 'forms') {
                setRecords(BUILTIN_OFFICIAL_FORMS);
            }
            const q = query(
                collection(db, 'central_employee_records'),
                where('type', '==', activeTab)
            );
            const unsub = onSnapshot(q, (snap) => {
                const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                const getTime = (r: any) => {
                    if (r.timestamp?.seconds) return r.timestamp.seconds;
                    if (r.updatedAt) {
                        const t = new Date(r.updatedAt).getTime();
                        if (!isNaN(t)) return t / 1000;
                    }
                    if (r.date) {
                        const t = new Date(r.date).getTime();
                        if (!isNaN(t)) return t / 1000;
                    }
                    return 0;
                };
                list.sort((a, b) => getTime(b) - getTime(a));
                if (activeTab === 'forms') {
                    const map = new Map<string, any>();
                    BUILTIN_OFFICIAL_FORMS.forEach(bf => map.set(bf.id, bf));
                    list.forEach((f: any) => {
                        const prev = map.get(f.id) || {};
                        map.set(f.id, { ...prev, ...f });
                    });
                    setRecords(Array.from(map.values()));
                } else {
                    setRecords(list);
                }
            }, (err) => {
                console.warn('CentralEmployeeRecordManager single snapshot notice:', err?.message);
            });

            return () => {
                window.removeEventListener('opdc_staff_cache_updated', handleCacheUpdated);
                unsubEmps();
                unsub();
            };
        }
    }, [activeTab]);

    // تصفية المقترحات والإجازات حسب المرحلة والشعبة
    const filteredSuggestions = useMemo(() => {
        if (activeTab !== 'suggestions' && activeTab !== 'leaves') return records;

        return records.filter(record => {
            const isApproved = Boolean(
                record.directorApproved ||
                record.status === 'approved_by_director' ||
                record.status === 'approved' ||
                record.stage === 'completed'
            );

            // تصفية المرحلة
            if (suggestionStageFilter !== 'ALL') {
                const stage = record.stage || 'branch_review';
                if (suggestionStageFilter === 'branch_review') {
                    if (isApproved) return false;
                    if (stage !== 'branch_review' && record.status !== 'pending_branch') return false;
                } else if (suggestionStageFilter === 'director_review') {
                    // استبعاد أي إجازة أو مقترح تمت مصادقته رسمياً من قيد الموافقة
                    if (isApproved) return false;
                    const isPendingDirector = stage === 'director_review' ||
                        record.status === 'forwarded_to_director' ||
                        record.status === 'بانتظار موافقة مدير القسم' ||
                        Boolean(record.forwardedToDirector);
                    if (!isPendingDirector) return false;
                } else if (suggestionStageFilter === 'completed') {
                    // خانة الموافقات: تضم حصراً السجلات المصادق عليها رسمياً من المدير
                    if (!isApproved) return false;
                }
            }

            // تصفية الشعبة
            if (suggestionDeptFilter !== 'ALL') {
                const recDept = normalizeDepartmentName(record.department || '');
                if (recDept !== suggestionDeptFilter && !(record.department || '').includes(suggestionDeptFilter)) {
                    return false;
                }
            }

            return true;
        });
    }, [records, activeTab, suggestionStageFilter, suggestionDeptFilter]);

    // استخراج هيكل جدول استمارة ذكي من الصور أو ملفات PDF
    const handleSmartSchemaFromImages = async (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) return;
        const filesArr = Array.from(fileList).slice(0, 4);
        setSmartAiAnalyzing(true);
        setSmartAiNotice('');
        try {
            const payloadFiles: Array<{ mime: string; data: string; name: string }> = [];
            for (const f of filesArr) {
                const isPdf = f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
                const base64DataUrl = await new Promise<string>((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(String(reader.result || ''));
                    reader.onerror = reject;
                    reader.readAsDataURL(f);
                });
                const commaIdx = base64DataUrl.indexOf(',');
                const base64Only = commaIdx !== -1 ? base64DataUrl.slice(commaIdx + 1) : base64DataUrl;
                const mime = isPdf ? 'application/pdf' : (f.type && f.type.startsWith('image/') ? f.type : 'image/jpeg');
                payloadFiles.push({ mime, data: base64Only, name: f.name });
            }

            const token = await auth.currentUser?.getIdToken().catch(() => '');
            const res = await fetch('/api/forms/extract-schema', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({ files: payloadFiles }),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok) {
                if (json?.code === 'NO_AI_KEY') {
                    setSmartAiNotice(json.error || 'يرجى استخدام لصق الأعمدة أو استيراد ملف Excel أو القوالب الجاهزة أدناه.');
                    globalShowAlert('القراءة الآلية للصور غير مفعّلة على الخادم حالياً — يمكنك استيراد رأس إكسل أو لصق الأعمدة أو اختيار قالب جاهز فوراً.', 'warning');
                    return;
                }
                throw new Error(json?.error || 'تعذر قراءة الصورة');
            }

            if (json.title && !smartFormTitle) setSmartFormTitle(json.title);
            if (json.orderNumber && !smartFormOrderNumber) setSmartFormOrderNumber(json.orderNumber);
            if (json.details && !smartFormDetails) setSmartFormDetails(json.details);
            if (Array.isArray(json.fields) && json.fields.length > 0) {
                setSmartFormFields(json.fields);
                setSmartAiNotice(`تم استخراج (${json.fields.length}) عمود/حقل تلقائياً من الصور المرفقة!`);
                globalShowAlert(`تم تحليل الصورة وإنشاء جدول بـ (${json.fields.length}) حقل تلقائياً!`, 'success');
            }
        } catch (err: any) {
            console.error(err);
            globalShowAlert(err?.message || 'تعذر تحليل الصورة', 'error');
        } finally {
            setSmartAiAnalyzing(false);
            if (smartSchemaFilesRef.current) smartSchemaFilesRef.current.value = '';
        }
    };

    // استخراج أعمدة الجدول تلقائياً من ملف Excel فارغ أو مرسل مع الكتاب
    const handleSmartExcelHeaders = async (file: File | null) => {
        if (!file) return;
        try {
            const buf = await file.arrayBuffer();
            const XLSX = await loadXLSX();
            const wb = XLSX.read(buf, { type: 'array' });
            const sheet = wb.Sheets[wb.SheetNames[0]];
            const matrix: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 }) || [];
            // نبحث عن أكثر صف فيه أعمدة نصية ليكون رأس الجدول
            let bestRow: string[] = [];
            for (let i = 0; i < Math.min(8, matrix.length); i++) {
                const cells = (matrix[i] || []).map((c: any) => String(c ?? '').trim()).filter(Boolean);
                if (cells.length > bestRow.length) bestRow = cells;
            }
            if (!bestRow.length) {
                globalShowAlert('لم يتم العثور على أعمدة واضحة في ملف Excel', 'warning');
                return;
            }
            const parsed = parseColumnsTextToFields(bestRow.join('\n'));
            setSmartFormFields(parsed);
            if (!smartFormTitle) setSmartFormTitle(file.name.replace(/\.[^.]+$/, ''));
            globalShowAlert(`تم إنشاء جدول بـ (${parsed.length}) حقل من ملف Excel تلقائياً!`, 'success');
        } catch (err: any) {
            console.error(err);
            globalShowAlert('تعذر قراءة أعمدة ملف Excel', 'error');
        } finally {
            if (smartExcelHeadersRef.current) smartExcelHeadersRef.current.value = '';
        }
    };

    // إضافة سجل مركزي وتوزيعه
    const handleAddRecord = async (e: React.FormEvent) => {
        e.preventDefault();
        const form = e.target as HTMLFormElement;
        const title = activeTab === 'forms'
            ? (smartFormTitle || (form.elements.namedItem('title') as HTMLInputElement)?.value || '').trim()
            : (form.elements.namedItem('title') as HTMLInputElement).value;
        const details = activeTab === 'forms'
            ? (smartFormDetails || (form.elements.namedItem('details') as HTMLTextAreaElement)?.value || '').trim()
            : (form.elements.namedItem('details') as HTMLTextAreaElement).value;
        const orderNumber = activeTab === 'forms'
            ? (smartFormOrderNumber || (form.elements.namedItem('orderNumber') as HTMLInputElement)?.value || '').trim()
            : ((form.elements.namedItem('orderNumber') as HTMLInputElement)?.value || '');

        if (!title || !details) {
            globalShowAlert('يرجى إدخال عنوان وتفاصيل الاستمارة أو السجل', 'error');
            return;
        }

        if (selectedEmployees.length === 0 && !(activeTab === 'forms' && selectAll)) {
            globalShowAlert('الرجاء تحديد موظف واحد على الأقل', 'error');
            return;
        }

        const selectedEmployeesList = employees.filter(emp =>
            selectedEmployees.includes(emp.id) ||
            (emp.firestoreDocId && selectedEmployees.includes(emp.firestoreDocId))
        );
        const selectedNames = selectedEmployeesList
            .map(emp => (emp.name || emp.displayName || '').trim())
            .filter(Boolean);

        // توسيع المعرفات المستهدفة لضمان ظهور السجل في الملف الشخصي بكافة طرق تسجيل الدخول
        const allTargetIds = new Set<string>();
        selectedEmployeesList.forEach(emp => {
            if (emp.id) allTargetIds.add(emp.id);
            if (emp.firestoreDocId) allTargetIds.add(emp.firestoreDocId);
            if (emp.username) allTargetIds.add(emp.username);
            if (emp.uid) allTargetIds.add(emp.uid);
            if (emp.name) allTargetIds.add(emp.name.trim());
        });

        // إذا كان السجل هو تغيير عنوان أو علاوة وترفيع، يتم تحديث جدول الملاك الرسمي للمنتسب تلقائياً
        if (activeTab === 'bonuses_title' && (newJobTitle.trim() || newGrade.trim() || newStage.trim() || nextPromotionDate)) {
            for (const emp of selectedEmployeesList) {
                try {
                    await syncStaffMemberChange({
                        ...emp,
                        jobTitle: newJobTitle.trim() || emp.jobTitle,
                        grade: newGrade.trim() || emp.grade,
                        stage: newStage.trim() || emp.stage,
                        bonusDate: nextPromotionDate || emp.bonusDate,
                    }, emp, profile || user);
                } catch (syncErr) {
                    console.warn('Failed to sync updated title to staff table for:', emp.name, syncErr);
                }
            }
        }

        try {
            const recordDocPayload: any = {
                type: activeTab,
                title,
                details,
                orderNumber: orderNumber.trim(),
                attachment: centralAttachment || null,
                attachmentName: centralAttachmentName || '',
                attachmentType: centralAttachmentType,
                targetEmployees: Array.from(allTargetIds),
                targetEmployeeNames: selectedNames,
                addedBy: profile?.name || user?.displayName || user?.email || 'الإدارة',
                timestamp: serverTimestamp()
            };

            if (activeTab === 'bonuses_title') {
                recordDocPayload.bonusActionType = bonusActionType;
                if (newJobTitle.trim()) recordDocPayload.newJobTitle = newJobTitle.trim();
                if (newGrade.trim()) recordDocPayload.newGrade = newGrade.trim();
                if (newStage.trim()) recordDocPayload.newStage = newStage.trim();
                if (nextPromotionDate) recordDocPayload.nextPromotionDate = nextPromotionDate;
            }

            if (activeTab === 'courses') {
                if (courseLocation.trim()) recordDocPayload.courseLocation = courseLocation.trim();
                if (courseDuration.trim()) recordDocPayload.courseDuration = courseDuration.trim();
                if (targetAudience.trim()) recordDocPayload.targetAudience = targetAudience.trim();
            }

            if (activeTab === 'forms') {
                if (smartFormFields.length > 0) {
                    recordDocPayload.customFields = smartFormFields;
                    recordDocPayload.optionalAttachments = true;
                }
                recordDocPayload.permanentOnly = smartTargetPermanentOnly;
                if (selectAll || selectedEmployees.length === employees.length) {
                    recordDocPayload.targetScope = smartTargetPermanentOnly ? 'permanent' : 'all';
                    recordDocPayload.targetEmployees = [];
                }
            }

            await addDoc(collection(db, 'central_employee_records'), recordDocPayload);

            const tabTitle = tabsConfig[activeTab]?.title || activeTab;
            await logActivity(
                profile || user,
                `إضافة ${tabTitle} للموظف`,
                `تمت إضافة ${tabTitle} (${title}) برقم أمر (${orderNumber.trim() || '-'}) ${centralAttachment ? `مع إرفاق ملف (${centralAttachmentName || 'مرفق'})` : ''} وتوزيعها لـ (${selectedNames.length}) منتسب: ${selectedNames.slice(0, 3).join('، ')}${selectedNames.length > 3 ? '...' : ''}${activeTab === 'bonuses_title' && newJobTitle.trim() ? ` [تم تحديث العنوان في جدول الملاك إلى: ${newJobTitle.trim()}]` : ''}`,
                {
                    targetEmployees: Array.from(allTargetIds),
                    targetEmployeeNames: selectedNames,
                    employeeNames: selectedNames,
                    recordType: activeTab,
                    title,
                    orderNumber: orderNumber.trim(),
                    hasAttachment: !!centralAttachment,
                    attachmentName: centralAttachmentName || '',
                    category: activeTab === 'courses' ? 'courses' : activeTab === 'bonuses_title' ? 'bonuses' : 'profile'
                }
            );

            globalShowAlert(
                activeTab === 'bonuses_title' && newJobTitle.trim()
                    ? `تم إضافة السجل وتحديث العنوان الوظيفي للمنتسب (${newJobTitle.trim()}) في جدول الملاك والملف الشخصي بنجاح!`
                    : 'تم إضافة السجل وتوزيعه بنجاح!',
                'success'
            );
            setShowAddModal(false);
            setSelectedEmployees([]);
            setSelectAll(false);
            setCentralAttachment(null);
            setCentralAttachmentName('');
            setNewJobTitle('');
            setNewGrade('');
            setNewStage('');
            setNextPromotionDate('');
            setBonusActionType('تغيير عنوان وظيفي');
            setCourseLocation('');
            setCourseDuration('');
            setTargetAudience('');
            setSmartFormFields([]);
            setSmartFormTitle('');
            setSmartFormOrderNumber('');
            setSmartFormDetails('');
            setSmartColumnsPaste('');
            setSmartAiNotice('');
        } catch (error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء الحفظ', 'error');
        }
    };

    // إجراء مسؤول الشعبة: إحالة المقترح إلى مدير القسم مع التوصية
    const handleForwardToDirector = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!forwardingSuggestion) return;
        if (!branchRecommendationText.trim()) {
            globalShowAlert('يرجى كتابة توصية ورأي مسؤول الشعبة حول المقترح', 'warning');
            return;
        }

        setSubmittingAction(true);
        try {
            const isLeave = forwardingSuggestion.type === 'leaves' || forwardingSuggestion.type === 'sick_leaves' || forwardingSuggestion.type === 'time_offs' || forwardingSuggestion.type === 'missions' || forwardingSuggestion.type === 'work_duties';
            const nowIso = new Date().toISOString();
            const forwardPayload = {
                employeeId: forwardingSuggestion.employeeId || forwardingSuggestion.uid || '',
                employeeName: forwardingSuggestion.employeeName || forwardingSuggestion.name || '',
                type: forwardingSuggestion.type || 'leaves',
                title: forwardingSuggestion.title || '',
                details: forwardingSuggestion.details || '',
                department: forwardingSuggestion.department || '',
                unit: forwardingSuggestion.unit || '',
                leaveType: forwardingSuggestion.leaveType || null,
                startDate: forwardingSuggestion.startDate || forwardingSuggestion.date || null,
                endDate: forwardingSuggestion.endDate || forwardingSuggestion.startDate || forwardingSuggestion.date || null,
                daysCount: forwardingSuggestion.daysCount || null,
                stage: 'director_review',
                status: 'forwarded_to_director',
                statusLabel: isLeave ? 'موافقة مسؤول الشعبة (تمت) — أُرفقت بالموقف اليومي ووحدة البصمة وبانتظار موافقة مدير القسم' : 'محال لمدير القسم بتوصية مسؤول الشعبة',
                branchApproved: true,
                branchApprovedAt: nowIso,
                sentToFingerprintUnit: isLeave,
                forwardedToFingerprintAt: isLeave ? nowIso : null,
                branchHeadNotes: branchRecommendationText.trim(),
                branchHeadName: profile?.name || user?.displayName || 'مسؤول الشعبة',
                forwardedToDirector: true,
                forwardedAt: serverTimestamp(),
                visibleToAdmin: true
            };
            try {
                await setDoc(doc(db, 'central_employee_records', forwardingSuggestion.id), forwardPayload, { merge: true });
            } catch (_) { }
            try {
                await setDoc(doc(db, 'employee_records', forwardingSuggestion.id), forwardPayload, { merge: true });
            } catch (_) { }
            if (isLeave) {
                // إشعار فوري لوحدة البصمة (شعبة الإدارة) ولمدير القسم بموافقة مسؤول الشعبة وإرفاق الإجازة بالموقف اليومي
                try {
                    await setDoc(doc(db, 'admin_broadcasts', `leave_branch_ok_${forwardingSuggestion.id}`), {
                        type: 'morning_status_update',
                        broadcastType: 'morning_status_update',
                        department: forwardingSuggestion.department || 'شعبة الإدارة والحاسبة',
                        title: `موافقة مسؤول الشعبة على إجازة: ${forwardingSuggestion.employeeName || forwardingSuggestion.name || 'موظف'}`,
                        message: `وافق مسؤول الشعبة (${profile?.name || user?.displayName || 'المسؤول'}) على ${forwardingSuggestion.title || 'طلب إجازة'} (${forwardingSuggestion.startDate || ''}) — أُرفقت تلقائياً بالموقف اليومي ووحدة البصمة وأُحيلت لمدير القسم للمصادقة.`,
                        targetUrl: '/departments/admin?tab=morning_status&mode=central',
                        notifPermKeys: ['fp_morning_status', 'u_fingerprint', 'fp_leaves'],
                        timestamp: serverTimestamp(),
                        timestampMs: Date.now(),
                        createdAt: nowIso,
                    }, { merge: true });
                } catch (_) { }
            }

            try {
                await logActivity(
                    profile || user,
                    isLeave ? 'موافقة مسؤول الشعبة على طلب إجازة' : 'إحالة مقترح إلى مدير القسم',
                    isLeave
                        ? `تمت موافقة مسؤول الشعبة على طلب إجازة للموظف (${forwardingSuggestion.employeeName || forwardingSuggestion.name || 'موظف'}) وإحالتها للمدير ووحدة البصمة: ${branchRecommendationText.trim()}`
                        : `تمت إحالة مقترح الموظف (${forwardingSuggestion.employeeName || forwardingSuggestion.name || 'موظف'}) بتوصية مسؤول الشعبة: ${branchRecommendationText.trim()}`,
                    {
                        recordId: forwardingSuggestion.id,
                        recordType: forwardingSuggestion.type,
                        employeeName: forwardingSuggestion.employeeName || forwardingSuggestion.name,
                        employeeId: forwardingSuggestion.employeeId || forwardingSuggestion.uid,
                        notes: branchRecommendationText.trim()
                    }
                );
            } catch (_) { }

            globalShowAlert(isLeave ? 'تمت موافقة مسؤول الشعبة/الوكيل بنجاح وإحالة الإجازة للإدارة ووحدة البصمة ومدير القسم' : 'تمت إحالة المقترح بنجاح إلى مدير القسم مع إشعار شعبة الإدارة', 'success');
            setForwardingSuggestion(null);
            setBranchRecommendationText('');
        } catch (error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء إحالة المقترح', 'error');
        } finally {
            setSubmittingAction(false);
        }
    };

    // إجراء مدير القسم: توجيه وقرار القيادة
    const handleDirectorDirective = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!directingSuggestion) return;
        const directiveText = directorDirectiveText.trim() || 'تمت المصادقة والموافقة الرسمية من قبل مدير القسم';

        setSubmittingAction(true);
        try {
            const isLeave = directingSuggestion.type === 'leaves' || directingSuggestion.type === 'sick_leaves' || Boolean(directingSuggestion.leaveType) || activeTab === 'leaves';
            const nowIso = new Date().toISOString();
            const approvalPayload: Record<string, any> = {
                stage: 'completed',
                status: 'approved_by_director',
                statusLabel: isLeave ? 'معتمدة بموافقة مدير القسم' : 'معتمد وموجه من مدير القسم',
                directorApproved: true,
                directorNotes: directiveText,
                decidedBy: profile?.name || 'مدير قسم التنسيق والمتابعة المركزي',
                decidedAt: nowIso,
                approvedAt: nowIso,
                approvedBy: profile?.name || 'مدير قسم التنسيق والمتابعة المركزي',
                visibleToAdmin: true,
                updatedAt: nowIso,
            };

            // 1. تحديث في central_employee_records
            try {
                await setDoc(doc(db, 'central_employee_records', directingSuggestion.id), approvalPayload, { merge: true });
            } catch (_) { }
            // 2. تحديث في employee_records
            try {
                await setDoc(doc(db, 'employee_records', directingSuggestion.id), approvalPayload, { merge: true });
            } catch (_) { }
            // 3. تحديث في developer_chats/__morning_status_records__/messages
            try {
                await setDoc(doc(db, 'developer_chats', 'morning_status_records', 'messages', directingSuggestion.id), approvalPayload, { merge: true });
            } catch (_) { }

            // 4. إذا كانت إجازة، نحدث الموقف الصباحي للشعبة في daily_morning_status وقناة المزامنة hub والملف الشخصي
            if (isLeave) {
                const empName = directingSuggestion.employeeName || directingSuggestion.name || '';
                const empId = directingSuggestion.employeeId || '';
                const targetDate = directingSuggestion.morningStatusDate || directingSuggestion.date || directingSuggestion.startDate || '';
                const deptId = directingSuggestion.departmentId || '';

                // كتابة وثيقة اعتماد صريحة باسم الموظف لضمان التقاطها في الموقف الصباحي فوراً
                if (empName) {
                    const cleanNameKey = empName.trim().replace(/[\s/\\.]+/g, '_');
                    const aliasDocId = `leave_approval_${targetDate}_${cleanNameKey}`;
                    await setDoc(doc(db, 'central_employee_records', aliasDocId), {
                        ...approvalPayload,
                        id: aliasDocId,
                        type: 'leaves',
                        leaveType: directingSuggestion.leaveType || 'إجازة اعتيادية',
                        employeeName: empName,
                        employeeId: empId,
                        morningStatusDate: targetDate,
                        date: targetDate,
                    }, { merge: true }).catch(() => { });
                    await setDoc(doc(db, 'developer_chats', 'morning_status_records', 'messages', aliasDocId), {
                        ...approvalPayload,
                        id: aliasDocId,
                        type: 'leaves',
                        employeeName: empName,
                        employeeId: empId,
                    }, { merge: true }).catch(() => { });
                }

                // تحديث سجل الموظف في وثيقة الموقف الصباحي للشعبة في كافة المجموعات وقنوات المزامنة
                if (targetDate) {
                    const updateRecordsList = (recordsList: any[]) => {
                        return (recordsList || []).map((r: any) => {
                            const isMatch = r.employeeName === empName ||
                                (empName && r.employeeName && (r.employeeName.includes(empName) || empName.includes(r.employeeName))) ||
                                (empId && r.employeeId === empId);
                            if (isMatch) {
                                return {
                                    ...r,
                                    directorApproved: true,
                                    directorApprovedAt: nowIso,
                                    directorApprovedBy: profile?.name || 'مدير قسم التنسيق والمتابعة المركزي',
                                    directorNotes: directiveText,
                                    statusLabel: 'معتمدة بموافقة مدير القسم'
                                };
                            }
                            return r;
                        });
                    };

                    const tryUpdateDoc = async (docRef: any) => {
                        try {
                            const s = await getDoc(docRef);
                            if (s.exists()) {
                                const d = s.data() as any;
                                const updatedRecs = updateRecordsList(d?.records || []);
                                await setDoc(docRef, { records: updatedRecs, updatedAt: nowIso }, { merge: true });
                            }
                        } catch (_) { }
                    };

                    if (deptId) {
                        const statusDocId = `${targetDate}_${deptId}`;
                        const dailyRef = doc(db, 'daily_morning_status', statusDocId);
                        const hubRef = doc(db, 'developer_chats', 'morning_status_hub', 'messages', statusDocId);
                        await tryUpdateDoc(dailyRef);
                        await tryUpdateDoc(hubRef);
                    }
                }

                // إنشاء إشعار رسمي فوري لـ (وحدة البصمة) و (الشعبة المعنية)
                try {
                    const notifBase = {
                        leaveDocId: directingSuggestion.id,
                        employeeName: empName,
                        employeeId: empId,
                        department: directingSuggestion.department || 'الشعبة',
                        departmentId: deptId || '',
                        directorApproved: true,
                        directorNotes: directiveText,
                        timestamp: serverTimestamp(),
                        createdAt: nowIso,
                    };

                    // إشعار لوحدة البصمة
                    await addDoc(collection(db, 'admin_broadcasts'), {
                        ...notifBase,
                        type: 'leave_approval_confirmed_fp',
                        target: 'fingerprint_unit',
                        title: 'تأكيد مصادقة إجازة (وحدة البصمة)',
                        message: `تمت مصادقة مدير القسم على إجازة الموظف (${empName}) للشعبة (${directingSuggestion.department || 'الشعبة'}) واعتمادها بالبصمة ✓`,
                        department: 'شعبة الإدارة والحاسبة',
                    }).catch(() => { });

                    // نسخة للشعبة المعنية
                    await addDoc(collection(db, 'admin_broadcasts'), {
                        ...notifBase,
                        type: 'leave_approval_division_copy',
                        target: 'concerned_division',
                        title: 'نسخة الشعبة: موافقة مدير القسم على الإجازة بالموقف الصباحي',
                        message: `تمت مصادقة وموافقة مدير القسم الرسمية على إجازة الموظف (${empName}) المرفوعة ضمن الموقف الصباحي لشعبتكم ✓`,
                        department: directingSuggestion.department || 'الكل',
                    }).catch(() => { });
                } catch (_) { }

                // إطلاق حدث محلي في المتصفح لتحديث كافة الشاشات المفتوحة في 0ms
                if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('opdc_morning_leave_approved', {
                        detail: {
                            leaveDocId: directingSuggestion.id,
                            employeeName: empName,
                            employeeId: empId,
                            department: directingSuggestion.department,
                            departmentId: deptId,
                            approvalPayload
                        }
                    }));
                }
            }

            // تحديث محلي فوري للحالة
            setRecords(prev => prev.map(r => {
                const isTarget = r.id === directingSuggestion.id ||
                    (directingSuggestion.employeeName && r.employeeName === directingSuggestion.employeeName && (r.date === directingSuggestion.date || r.morningStatusDate === directingSuggestion.morningStatusDate));
                if (isTarget) {
                    return {
                        ...r,
                        ...approvalPayload,
                        directorApproved: true,
                        stage: 'completed',
                        status: 'approved_by_director'
                    };
                }
                return r;
            }));

            try {
                await logActivity(
                    profile || user,
                    isLeave ? 'مصادقة وموافقة مدير القسم على إجازة' : 'اعتماد وتوجيه مقترح من مدير القسم',
                    isLeave
                        ? `تمت مصادقة مدير القسم على إجازة الموظف (${directingSuggestion.employeeName || directingSuggestion.name || 'موظف'}): ${directiveText}`
                        : `تم اعتماد وتوجيه مقترح الموظف (${directingSuggestion.employeeName || directingSuggestion.name || 'موظف'}) بتوجيه مدير القسم: ${directiveText}`,
                    {
                        recordId: directingSuggestion.id,
                        recordType: directingSuggestion.type,
                        employeeName: directingSuggestion.employeeName || directingSuggestion.name,
                        employeeId: directingSuggestion.employeeId || directingSuggestion.uid,
                        notes: directiveText
                    }
                );
            } catch (_) { }

            globalShowAlert(isLeave ? 'تمت مصادقة مدير القسم على الإجازة بنجاح ورجوع الموافقة فوراً إلى الموقف الصباحي ووحدة البصمة ✓' : 'تم تسجيل توجيه مدير القسم بنجاح وإعلام الموظف وشعبة الإدارة', 'success');
            setDirectingSuggestion(null);
            setDirectorDirectiveText('');
        } catch (error) {
            console.error(error);
            globalShowAlert('حدث خطأ أثناء تسجيل التوجيه', 'error');
        } finally {
            setSubmittingAction(false);
        }
    };

    const handleDelete = (id: string, isEmployeeSubmission?: boolean) => {
        const targetRec = (isEmployeeSubmission ? records : records).find(r => r.id === id);
        globalShowConfirm('هل أنت متأكد من حذف هذا السجل؟', async () => {
            try {
                await deleteDoc(doc(db, isEmployeeSubmission ? 'employee_records' : 'central_employee_records', id));
                const tabTitle = tabsConfig[activeTab]?.title || activeTab;
                await logActivity(
                    profile || user,
                    `حذف ${tabTitle}`,
                    `تم حذف سجل ${tabTitle} (${targetRec?.title || id})`,
                    {
                        recordType: activeTab,
                        title: targetRec?.title,
                        targetEmployees: targetRec?.targetEmployees || [],
                        targetEmployeeNames: targetRec?.targetEmployeeNames || [],
                    }
                );
                globalShowAlert('تم الحذف بنجاح', 'success');
            } catch (error) {
                globalShowAlert('حدث خطأ أثناء الحذف', 'error');
            }
        });
    };

    const toggleSelectAll = () => {
        if (selectAll) {
            setSelectedEmployees([]);
            setSelectAll(false);
        } else {
            setSelectedEmployees(employees.map(e => e.id));
            setSelectAll(true);
        }
    };

    if (!config) return null;

    const displayList = (activeTab === 'suggestions' || activeTab === 'leaves') ? filteredSuggestions : records;

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            {/* الترويسة الرئيسية */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200/50 dark:border-slate-700/50">
                <div className="flex items-center gap-3">
                    {onBack && (
                        <button onClick={onBack} className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors ml-2">
                            <ChevronRight className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                        </button>
                    )}
                    {config.icon}
                    <div>
                        <h3 className="text-xl font-black text-slate-800 dark:text-white">
                            {config.title} {(activeTab === 'suggestions' || activeTab === 'leaves') ? '(سير العمل والاعتماد والمصادقة)' : '(مركزياً)'}
                        </h3>
                        {activeTab === 'suggestions' && (
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                                مسار المقترح: الموظف (مع المرفق الإلزامي) ➔ مسؤول الشعبة (للتوصية والإحالة) ➔ مدير القسم (للتوجيه والاعتماد) مع اطلاع شعبة الإدارة.
                            </p>
                        )}
                        {activeTab === 'leaves' && (
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                                مسار الإجازة: واردة من الموقف الصباحي للشعبة ➔ محالة لمصادقة مدير القسم ➔ إشعار فوري لوحدة البصمة وشعبة الإدارة.
                            </p>
                        )}
                        {activeTab === 'forms' && (
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                                إدارة وتوزيع الاستمارات الرسمية والمخصصة على الملفات الشخصية لكادر القسم، مع متابعة الإجابات وتصديرها.
                            </p>
                        )}
                    </div>
                </div>

                {activeTab !== 'suggestions' && activeTab !== 'leaves' && (
                    <button onClick={() => setShowAddModal(true)} className={`px-5 py-2.5 bg-${config.bg}-600 hover:bg-${config.bg}-500 text-white rounded-xl font-black text-sm flex items-center gap-2 shadow-lg shadow-${config.bg}-500/30`}>
                        <Plus className="w-4 h-4" /> إضافة وتوزيع جديد
                    </button>
                )}
            </div>

            {/* أدوات التصفية والفرز الخاصة بالمقترحات والإجازات */}
            {(activeTab === 'suggestions' || activeTab === 'leaves') && (() => {
                const pendingDirectorCount = records.filter(r => (r.stage === 'director_review' || r.status === 'forwarded_to_director' || r.status === 'بانتظار موافقة مدير القسم') && !r.directorApproved && r.status !== 'approved_by_director' && r.status !== 'approved').length;
                const approvedCount = records.filter(r => r.directorApproved || r.status === 'approved_by_director' || r.status === 'approved' || r.stage === 'completed').length;
                const pendingBranchCount = records.filter(r => (r.stage === 'branch_review' || r.status === 'pending_branch') && !r.directorApproved && r.status !== 'approved_by_director' && r.status !== 'approved').length;

                return (
                    <div className="bg-slate-50/70 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            {/* أزرار تصفية المراحل */}
                            {activeTab === 'leaves' ? (
                                <div className="flex flex-wrap items-center gap-2 text-xs font-black">
                                    <button
                                        onClick={() => setSuggestionStageFilter('director_review')}
                                        className={`px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 ${suggestionStageFilter === 'director_review' ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30 ring-2 ring-amber-400' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100'}`}
                                    >
                                        <span>⏳ الإجازات قيد الموافقة</span>
                                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${suggestionStageFilter === 'director_review' ? 'bg-amber-900/50 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'}`}>
                                            {pendingDirectorCount}
                                        </span>
                                    </button>
                                    <button
                                        onClick={() => setSuggestionStageFilter('completed')}
                                        className={`px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 ${suggestionStageFilter === 'completed' ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30 ring-2 ring-emerald-400' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100'}`}
                                    >
                                        <span>✅ خانة الموافقات (المصادق عليها)</span>
                                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${suggestionStageFilter === 'completed' ? 'bg-emerald-900/50 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'}`}>
                                            {approvedCount}
                                        </span>
                                    </button>
                                    <button
                                        onClick={() => setSuggestionStageFilter('branch_review')}
                                        className={`px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 ${suggestionStageFilter === 'branch_review' ? 'bg-blue-600 text-white shadow-md' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100'}`}
                                    >
                                        <span>📋 بانتظار مسؤول الشعبة</span>
                                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${suggestionStageFilter === 'branch_review' ? 'bg-blue-900/50 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'}`}>
                                            {pendingBranchCount}
                                        </span>
                                    </button>
                                    <button
                                        onClick={() => setSuggestionStageFilter('ALL')}
                                        className={`px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 ${suggestionStageFilter === 'ALL' ? 'bg-slate-700 text-white shadow-md' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100'}`}
                                    >
                                        <span>كافة الإجازات ({records.length})</span>
                                    </button>
                                </div>
                            ) : (
                                <div className="flex flex-wrap items-center gap-1.5 text-xs font-black">
                                    <button
                                        onClick={() => setSuggestionStageFilter('ALL')}
                                        className={`px-3 py-1.5 rounded-xl transition-all ${suggestionStageFilter === 'ALL' ? 'bg-indigo-600 text-white shadow-md' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100'}`}
                                    >
                                        كافة المقترحات ({records.length})
                                    </button>
                                    <button
                                        onClick={() => setSuggestionStageFilter('branch_review')}
                                        className={`px-3 py-1.5 rounded-xl transition-all ${suggestionStageFilter === 'branch_review' ? 'bg-amber-500 text-white shadow-md' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100'}`}
                                    >
                                        ⏳ بانتظار مسؤول الشعبة ({pendingBranchCount})
                                    </button>
                                    <button
                                        onClick={() => setSuggestionStageFilter('director_review')}
                                        className={`px-3 py-1.5 rounded-xl transition-all ${suggestionStageFilter === 'director_review' ? 'bg-blue-600 text-white shadow-md' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100'}`}
                                    >
                                        🚀 محال لمدير القسم ({pendingDirectorCount})
                                    </button>
                                    <button
                                        onClick={() => setSuggestionStageFilter('completed')}
                                        className={`px-3 py-1.5 rounded-xl transition-all ${suggestionStageFilter === 'completed' ? 'bg-emerald-600 text-white shadow-md' : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100'}`}
                                    >
                                        ✅ معتمد وموجه ({approvedCount})
                                    </button>
                                </div>
                            )}

                            {/* تصنيف الشعب لشعبة الإدارة والإدارة العليا */}
                            {(isAdminBranchUser || isLeadership) && (
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-slate-400">تصفية حسب الشعبة:</span>
                                    <select
                                        value={suggestionDeptFilter}
                                        onChange={(e) => setSuggestionDeptFilter(e.target.value)}
                                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                                    >
                                        <option value="ALL">كافة الشعب</option>
                                        {OFFICIAL_DEPARTMENTS.map(d => (
                                            <option key={d.id} value={d.name}>{d.name}</option>
                                        ))}
                                    </select>
                                </div>
                            )}
                        </div>

                        {/* شريط الإشعار باطلاع شعبة الإدارة الدائم */}
                        <div className="text-[11px] font-bold text-sky-700 dark:text-sky-300 bg-sky-500/10 border border-sky-500/20 px-3 py-1.5 rounded-xl flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                                <Building2 className="w-3.5 h-3.5" />
                                <span>{activeTab === 'leaves' ? 'سجل متابعة إجازات الموقف الصباحي: إشعار واعتماد فوري بين الشعبة والإدارة ووحدة البصمة ومدير القسم.' : 'سجل المتابعة المركزي: لشعبة الإدارة والحاسبة حق الاطلاع الإداري المستمر على كافة المقترحات ومراحل إحالتها.'}</span>
                            </div>
                            <span className="font-mono text-[10px]">{activeTab === 'leaves' ? 'الإجازات المعروضة' : 'المقترحات المعروضة'}: {displayList.length}</span>
                        </div>
                    </div>
                );
            })()}

            {/* عرض منظم ومخصص لصفحة ملء المعلومات والاستمارات */}
            {activeTab === 'forms' ? (() => {
                const normF = (v: any) =>
                    String(v || '')
                        .replace(/[أإآٱ]/g, 'ا')
                        .replace(/ة/g, 'ه')
                        .replace(/[ىي]/g, 'ي')
                        .trim()
                        .toLowerCase();

                const isOfficialForm = (r: any) =>
                    Boolean(r.isBuiltinOfficialForm || r.id === OFFICIAL_HR_DATA_FORM_ID || r.id === OFFICIAL_HIGHER_DEGREES_FORM_ID);

                const sortedAll = [...displayList].sort((a, b) => {
                    const ao = isOfficialForm(a) ? 0 : 1;
                    const bo = isOfficialForm(b) ? 0 : 1;
                    if (ao !== bo) return ao - bo;
                    const at = a.timestamp?.seconds || 0;
                    const bt = b.timestamp?.seconds || 0;
                    return bt - at;
                });

                const officialCount = sortedAll.filter(isOfficialForm).length;
                const customCount = sortedAll.length - officialCount;
                const q = normF(formsSearch);

                const filteredForms = sortedAll.filter((r) => {
                    if (formsCategoryFilter === 'official' && !isOfficialForm(r)) return false;
                    if (formsCategoryFilter === 'custom' && isOfficialForm(r)) return false;
                    if (!q) return true;
                    const hay = normF(`${r.title || ''} ${r.description || ''} ${r.orderNumber || ''} ${r.addedBy || ''}`);
                    return hay.includes(q);
                });

                const officialForms = filteredForms.filter(isOfficialForm);
                const customForms = filteredForms.filter((r) => !isOfficialForm(r));

                const getTargetInfo = (record: any) => {
                    if (record.targetEmployees && record.targetEmployees.length > 0) {
                        return { label: `موظفون محددون (${record.targetEmployees.length})`, tone: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30' };
                    }
                    if (record.higherDegreesOnly || record.targetScope === 'higher_degrees') {
                        const cnt = employees.filter(emp => isHigherDegreeMasterOrAbove({ ...emp, sensitive: staffSensitiveMap[String(emp.id || '')] || staffSensitiveMap[String(emp.firestoreDocId || '')] || emp.sensitive || {} })).length;
                        return { label: `الشهادات العليا (${cnt})`, tone: 'bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-500/30' };
                    }
                    if (record.permanentOnly || record.targetScope === 'permanent') {
                        return { label: `الملاك الدائم حصراً (${employees.filter(isStaffPermanent).length})`, tone: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30' };
                    }
                    return { label: `كافة كادر القسم (${employees.length})`, tone: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30' };
                };

                const openFormRecord = (record: any) => {
                    setFormViewMode(Array.isArray(record.customFields) && record.customFields.length > 0 ? 'table' : 'cards');
                    setFormStatusFilter('all');
                    setFormDeptFilter('ALL');
                    setFormSearchQuery('');
                    setViewingFormRecord(record);
                };

                const renderFormCard = (record: any) => {
                    const official = isOfficialForm(record);
                    const fieldsCount = Array.isArray(record.customFields) ? record.customFields.length : 0;
                    const target = getTargetInfo(record);
                    const dateStr = record.timestamp?.seconds
                        ? new Date(record.timestamp.seconds * 1000).toLocaleDateString('ar-IQ', { year: 'numeric', month: 'short', day: 'numeric' })
                        : (record.date || '');

                    return (
                        <div
                            key={record.id}
                            className={`group rounded-2xl border bg-white dark:bg-[#0d1f17]/90 shadow-sm hover:shadow-lg transition-all duration-200 flex flex-col h-full overflow-hidden ${
                                official
                                    ? 'border-emerald-500/35 hover:border-emerald-400/70'
                                    : 'border-slate-200 dark:border-slate-700/80 hover:border-sky-400/60'
                            }`}
                        >
                            {/* شريط علوي رفيع يميز النوع */}
                            <div className={`h-1 w-full ${official ? 'bg-gradient-to-l from-emerald-500 to-teal-400' : 'bg-gradient-to-l from-sky-500 to-indigo-400'}`} />

                            <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                                <div className="space-y-3">
                                    {/* الترويسة */}
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-start gap-2.5 min-w-0">
                                            <div className={`p-2 rounded-xl border shrink-0 mt-0.5 ${
                                                official
                                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500'
                                                    : 'bg-sky-500/15 border-sky-500/30 text-sky-500'
                                            }`}>
                                                {official ? <ShieldCheck className="w-4 h-4" /> : <ClipboardList className="w-4 h-4" />}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-md border ${
                                                        official
                                                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30'
                                                            : 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30'
                                                    }`}>
                                                        {official ? 'استمارة رسمية معتمدة' : 'استمارة مخصصة'}
                                                    </span>
                                                    {record.orderNumber && (
                                                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                                            {record.orderNumber}
                                                        </span>
                                                    )}
                                                </div>
                                                <h4 className="font-black text-sm sm:text-[15px] text-slate-800 dark:text-white leading-snug line-clamp-2" title={record.title}>
                                                    {record.title}
                                                </h4>
                                            </div>
                                        </div>

                                        {isLeadership && !official && (
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(record.id, record.isEmployeeSubmission)}
                                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0"
                                                title="حذف الاستمارة"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>

                                    {/* الوصف المختصر */}
                                    {record.description && (
                                        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium leading-relaxed line-clamp-2">
                                            {record.description}
                                        </p>
                                    )}

                                    {/* شارات المعلومات */}
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <span className={`inline-flex items-center gap-1 text-[10px] font-black px-2 py-1 rounded-lg border ${target.tone}`}>
                                            <Users className="w-3 h-3" />
                                            {target.label}
                                        </span>
                                        {fieldsCount > 0 && (
                                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                                <FileText className="w-3 h-3" />
                                                {fieldsCount} حقل
                                            </span>
                                        )}
                                        {dateStr && (
                                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                                                <Calendar className="w-3 h-3" />
                                                {dateStr}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* الأزرار السفلية */}
                                <div className="pt-3 border-t border-slate-100 dark:border-slate-800/90 flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => openFormRecord(record)}
                                        className={`flex-1 py-2 px-3 rounded-xl text-xs font-black text-white flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer ${
                                            official
                                                ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/20'
                                                : 'bg-sky-600 hover:bg-sky-500 shadow-sky-600/20'
                                        }`}
                                    >
                                        <Table2 className="w-3.5 h-3.5" />
                                        <span>{fieldsCount > 0 ? 'فتح الجدول والتصدير' : 'عرض الإجابات'}</span>
                                    </button>
                                    {record.attachment && (
                                        <button
                                            type="button"
                                            onClick={() => setViewingAttachment({ url: record.attachment, title: record.title, name: record.attachmentName })}
                                            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors"
                                            title="معاينة الكتاب / المرفق"
                                        >
                                            <Eye className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    );
                };

                return (
                    <div className="space-y-5">
                        {/* شريط البحث والفرز وتبديل العرض */}
                        <div className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                                {[
                                    { id: 'all', label: 'الكل', count: sortedAll.length },
                                    { id: 'official', label: 'الاستمارات الرسمية', count: officialCount },
                                    { id: 'custom', label: 'استمارات مخصصة', count: customCount },
                                ].map((t) => {
                                    const active = formsCategoryFilter === t.id;
                                    return (
                                        <button
                                            key={t.id}
                                            type="button"
                                            onClick={() => setFormsCategoryFilter(t.id as any)}
                                            className={`px-3 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1.5 transition-all ${
                                                active
                                                    ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                                                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400/60'
                                            }`}
                                        >
                                            <span>{t.label}</span>
                                            <span className={`px-1.5 py-0.5 rounded-md text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300'}`}>
                                                {t.count}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="flex items-center gap-2">
                                <div className="relative flex-1 lg:w-72">
                                    <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                        type="text"
                                        value={formsSearch}
                                        onChange={(e) => setFormsSearch(e.target.value)}
                                        placeholder="بحث بعنوان الاستمارة أو رقم الكتاب..."
                                        className="w-full h-9 pr-9 pl-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                                    />
                                </div>
                                <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5">
                                    <button
                                        type="button"
                                        onClick={() => setFormsLayoutMode('cards')}
                                        className={`p-1.5 rounded-lg transition-colors ${formsLayoutMode === 'cards' ? 'bg-emerald-600 text-white' : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'}`}
                                        title="عرض البطاقات"
                                    >
                                        <LayoutGrid className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setFormsLayoutMode('table')}
                                        className={`p-1.5 rounded-lg transition-colors ${formsLayoutMode === 'table' ? 'bg-emerald-600 text-white' : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'}`}
                                        title="عرض الجدول"
                                    >
                                        <Table2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        </div>

                        {filteredForms.length === 0 ? (
                            <div className="py-12 text-center text-slate-500 font-bold bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                                لا توجد استمارات مطابقة للبحث الحالي.
                            </div>
                        ) : formsLayoutMode === 'table' ? (
                            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0d1f17]/80">
                                <table className="w-full text-right text-xs border-collapse">
                                    <thead>
                                        <tr className="bg-slate-100 dark:bg-slate-900/90 text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                                            <th className="py-3 px-3 font-black w-10 text-center">ت</th>
                                            <th className="py-3 px-3 font-black">عنوان الاستمارة</th>
                                            <th className="py-3 px-3 font-black whitespace-nowrap">النوع</th>
                                            <th className="py-3 px-3 font-black whitespace-nowrap">الفئة المستهدفة</th>
                                            <th className="py-3 px-3 font-black whitespace-nowrap text-center">الحقول</th>
                                            <th className="py-3 px-3 font-black whitespace-nowrap text-center">إجراء</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                                        {filteredForms.map((record, idx) => {
                                            const official = isOfficialForm(record);
                                            const target = getTargetInfo(record);
                                            const fieldsCount = Array.isArray(record.customFields) ? record.customFields.length : 0;
                                            return (
                                                <tr key={record.id} className="hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20 transition-colors">
                                                    <td className="py-2.5 px-3 text-center font-bold text-slate-400">{idx + 1}</td>
                                                    <td className="py-2.5 px-3">
                                                        <div className="font-black text-slate-800 dark:text-white">{record.title}</div>
                                                        {record.description && <div className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">{record.description}</div>}
                                                    </td>
                                                    <td className="py-2.5 px-3 whitespace-nowrap">
                                                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-md border ${official ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30' : 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30'}`}>
                                                            {official ? 'رسمية' : 'مخصصة'}
                                                        </span>
                                                    </td>
                                                    <td className="py-2.5 px-3 whitespace-nowrap">
                                                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-md border ${target.tone}`}>{target.label}</span>
                                                    </td>
                                                    <td className="py-2.5 px-3 text-center font-black text-slate-600 dark:text-slate-300">{fieldsCount || '—'}</td>
                                                    <td className="py-2.5 px-3 whitespace-nowrap text-center">
                                                        <div className="inline-flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => openFormRecord(record)}
                                                                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black inline-flex items-center gap-1"
                                                            >
                                                                <Table2 className="w-3.5 h-3.5" /> فتح
                                                            </button>
                                                            {record.attachment && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setViewingAttachment({ url: record.attachment, title: record.title, name: record.attachmentName })}
                                                                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                                                                    title="معاينة المرفق"
                                                                >
                                                                    <Eye className="w-3.5 h-3.5" />
                                                                </button>
                                                            )}
                                                            {isLeadership && !official && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDelete(record.id, record.isEmployeeSubmission)}
                                                                    className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15"
                                                                    title="حذف"
                                                                >
                                                                    <Trash2 className="w-3.5 h-3.5" />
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
                        ) : (
                            <div className="space-y-6">
                                {officialForms.length > 0 && (
                                    <div className="space-y-3">
                                        <div className="flex items-center gap-2">
                                            <ShieldCheck className="w-4 h-4 text-emerald-500" />
                                            <h4 className="text-sm font-black text-slate-800 dark:text-white">الاستمارات الرسمية المعتمدة</h4>
                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                                                {officialForms.length}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                                            {officialForms.map(renderFormCard)}
                                        </div>
                                    </div>
                                )}
                                {customForms.length > 0 && (
                                    <div className="space-y-3">
                                        <div className="flex items-center gap-2">
                                            <ClipboardList className="w-4 h-4 text-sky-500" />
                                            <h4 className="text-sm font-black text-slate-800 dark:text-white">الاستمارات المخصصة والموزعة</h4>
                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-sky-500/15 text-sky-500 border border-sky-500/30">
                                                {customForms.length}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                                            {customForms.map(renderFormCard)}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                );
            })() : displayList.length === 0 ? (
                <div className="py-12 text-center text-slate-500 font-bold bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                    {activeTab === 'suggestions' ? 'لا توجد مقترحات واردة مطابقة للمرحلة أو الشعبة المحددة حالياً' : activeTab === 'leaves' ? 'لا توجد إجازات واردة مطابقة للمرحلة أو الشعبة المحددة حالياً' : 'لا توجد سجلات حالياً في هذا القسم'}
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {displayList.map(record => {
                        const isApproved = Boolean(
                            record.directorApproved ||
                            record.status === 'approved_by_director' ||
                            record.status === 'approved' ||
                            record.stage === 'completed'
                        );
                        const recStage = isApproved
                            ? 'completed'
                            : (record.stage || (record.status === 'forwarded_to_director' ? 'director_review' : 'branch_review'));
                        const recDept = record.department || '';
                        const isMyBranch = !userDept || !recDept || normalizeDepartmentName(userDept) === normalizeDepartmentName(recDept);
                        const canBranchHeadAct = (isBranchSupervisor || isLeadership) && isMyBranch && recStage === 'branch_review' && !isApproved;
                        const canDirectorAct = isLeadership && !isApproved;

                        return (
                            <div key={record.id} className="bg-white dark:bg-slate-800 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 relative group flex flex-col justify-between">
                                <div>
                                    {/* زر الحذف لمدير النظام */}
                                    {isLeadership && !record.isBuiltinOfficialForm && (
                                        <button onClick={() => handleDelete(record.id, record.isEmployeeSubmission)} className="absolute top-4 left-4 p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg opacity-0 group-hover:opacity-100 transition-all" title="حذف السجل">
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    )}

                                    {/* الترويسة وبادجات الحالة */}
                                    <div className="flex flex-wrap items-center gap-2 mb-2 pr-8">
                                        <h4 className="font-black text-slate-800 dark:text-white text-lg">{record.title}</h4>
                                        {record.source === 'morning_status' && (
                                            <span className="bg-purple-100 text-purple-800 dark:bg-purple-500/20 dark:text-purple-300 border border-purple-300 dark:border-purple-500/30 text-[10px] font-black px-2 py-0.5 rounded-lg">
                                                الموقف الصباحي (وحدة البصمة)
                                            </span>
                                        )}
                                        {(activeTab === 'suggestions' || activeTab === 'leaves' || activeTab === 'sick_leaves' || record.leaveType) && (
                                            <>
                                                {recStage === 'branch_review' && (
                                                    <span className="bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-400 border border-amber-300 dark:border-amber-500/30 text-[10px] font-black px-2.5 py-0.5 rounded-lg">
                                                        {activeTab === 'leaves' || activeTab === 'sick_leaves' || record.leaveType ? 'بانتظار موافقة مسؤول الشعبة' : 'بانتظار مسؤول الشعبة'}
                                                    </span>
                                                )}
                                                {recStage === 'director_review' && (
                                                    <span className="bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-400 border border-blue-300 dark:border-blue-500/30 text-[10px] font-black px-2.5 py-0.5 rounded-lg">
                                                        {activeTab === 'leaves' || activeTab === 'sick_leaves' || record.leaveType ? 'محال للإدارة ومدير القسم للمصادقة' : 'محال لمدير القسم'}
                                                    </span>
                                                )}
                                                {recStage === 'completed' && (
                                                    <span className="bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-500/30 text-[10px] font-black px-2.5 py-0.5 rounded-lg">
                                                        {activeTab === 'leaves' || activeTab === 'sick_leaves' || record.leaveType ? 'إجازة معتمدة بموافقة مدير القسم ✓' : 'معتمد وموجه من المدير'}
                                                    </span>
                                                )}
                                            </>
                                        )}
                                        {['work_duties', 'sick_leaves'].includes(activeTab) && (
                                            <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-lg border ${record.status === 'approved'
                                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-400 border-emerald-300 dark:border-emerald-500/30'
                                                : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-400 border-amber-300 dark:border-amber-500/30'
                                                }`}>
                                                {record.status === 'approved' ? 'معتمد وموثق رسمياً' : 'قيد التدقيق والتوثيق'}
                                            </span>
                                        )}
                                        {record.department && (
                                            <span className="bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30 text-[10px] font-black px-2 py-0.5 rounded">
                                                {record.department}
                                            </span>
                                        )}
                                        {record.orderNumber && (
                                            <span className="bg-slate-100 text-slate-800 dark:bg-slate-700/80 dark:text-slate-200 border border-slate-200 dark:border-slate-600 text-[10px] font-mono font-black px-2 py-0.5 rounded">
                                                أمر: {record.orderNumber}
                                            </span>
                                        )}
                                    </div>

                                    {/* تفاصيل السجل */}
                                    <p className="text-sm text-slate-600 dark:text-slate-400 whitespace-pre-wrap leading-relaxed">{record.details}</p>

                                    {/* شارة المنتسبين المستهدفين وتفاصيل العلاوات وتغيير العنوان */}
                                    {activeTab === 'bonuses_title' && (
                                        <div className="mt-2.5 p-3 rounded-xl bg-pink-50/70 dark:bg-pink-950/30 border border-pink-200/60 dark:border-pink-800/60 text-xs space-y-2">
                                            {record.targetEmployeeNames && record.targetEmployeeNames.length > 0 && (
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="font-bold text-pink-700 dark:text-pink-300 flex items-center gap-1">
                                                        <Award className="w-3.5 h-3.5" />
                                                        <span>المشمولون بالعلاوة / تغيير العنوان:</span>
                                                    </span>
                                                    <div className="flex flex-wrap gap-1">
                                                        {record.targetEmployeeNames.map((name: string, i: number) => (
                                                            <span key={i} className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 text-pink-800 dark:text-pink-200 border border-pink-300 dark:border-pink-700 text-[11px] font-black shadow-xs">
                                                                {name}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                            {(record.newJobTitle || record.newGrade || record.newStage) && (
                                                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-pink-200/50 dark:border-pink-800/40">
                                                    {record.newJobTitle && (
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/30 text-[11px] font-black">
                                                            <Check className="w-3 h-3" />
                                                            العنوان المعتمد بجدول الملاك: {record.newJobTitle}
                                                        </span>
                                                    )}
                                                    {record.newGrade && (
                                                        <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 text-pink-700 dark:text-pink-300 border border-pink-300 dark:border-pink-700 text-[11px] font-bold">
                                                            {record.newGrade} {record.newStage ? `- ${record.newStage}` : ''}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* بطاقة معلومات الدورة التدريبية وموقعها وفئتها */}
                                    {activeTab === 'courses' && (record.courseLocation || record.courseDuration || record.targetAudience) && (
                                        <div className="mt-2.5 p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/60 dark:border-indigo-800/60 text-xs flex flex-wrap items-center gap-3">
                                            {record.courseLocation && (
                                                <span className="font-bold text-indigo-700 dark:text-indigo-300">📍 المكان: {record.courseLocation}</span>
                                            )}
                                            {record.courseDuration && (
                                                <span className="font-bold text-indigo-700 dark:text-indigo-300">⏱️ المدة: {record.courseDuration}</span>
                                            )}
                                            {record.targetAudience && (
                                                <span className="font-bold text-slate-600 dark:text-slate-400">🎯 الفئة المستهدفة: {record.targetAudience}</span>
                                            )}
                                        </div>
                                    )}

                                    {/* شارة المستهدفين للتعليمات والتعاميم والزمنيات */}
                                    {['instructions_circulars', 'time_offs', 'attendance'].includes(activeTab) && (
                                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                                            {record.targetEmployeeNames && record.targetEmployeeNames.length > 0 ? (
                                                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-1.5">
                                                    <span className="font-bold text-slate-600 dark:text-slate-400">
                                                        {activeTab === 'time_offs' ? 'الموظف / المنتسب المشمول:' : 'المستهدفون من الملاك:'}
                                                    </span>
                                                    <div className="flex flex-wrap gap-1">
                                                        {record.targetEmployeeNames.map((name: string, i: number) => (
                                                            <span key={i} className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px] font-black">
                                                                {name}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </div>
                                            ) : activeTab === 'instructions_circulars' ? (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 text-[11px] font-black">
                                                    <BookOpen className="w-3.5 h-3.5" />
                                                    تعميم عام موجه لكافة ملاك ومنتسبي القسم
                                                </span>
                                            ) : null}
                                        </div>
                                    )}

                                    {/* بطاقة معلومات الإجازة */}
                                    {record.leaveType && (
                                        <div className="mt-2.5 p-3 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-800/60 text-xs space-y-2">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-3">
                                                    <span className="font-black text-rose-700 dark:text-rose-300">نوع الإجازة: {record.leaveType}</span>
                                                    {record.startDate && (
                                                        <span className="font-bold text-slate-700 dark:text-slate-300">
                                                            من: {record.startDate} {record.startDayName ? `(${record.startDayName})` : (record.startDate ? `(${getArabicDayName(record.startDate)})` : '')} إلى: {record.endDate || '—'} {record.endDayName ? `(${record.endDayName})` : (record.endDate ? `(${getArabicDayName(record.endDate)})` : '')}
                                                        </span>
                                                    )}
                                                    {record.daysCount && <span className="font-black text-rose-600 dark:text-rose-400 bg-rose-100 dark:bg-rose-900/50 px-2 py-0.5 rounded-lg">({record.daysCount} يوم)</span>}
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => printOfficialLeaveForm({
                                                        departmentName: record.departmentName || record.department || departmentName || 'قسم التنسيق والمتابعة المركزي',
                                                        leaveType: record.leaveType || 'إجازة اعتيادية',
                                                        daysCount: record.daysCount || '1',
                                                        startDate: record.startDate || '',
                                                        endDate: record.endDate || record.startDate || '',
                                                        startDayName: record.startDayName || (record.startDate ? getArabicDayName(record.startDate) : ''),
                                                        endDayName: record.endDayName || (record.endDate ? getArabicDayName(record.endDate) : ''),
                                                        circumstances: record.circumstances || 'عائلية / خاصة',
                                                        alternateEmployee: record.alternateEmployee || '',
                                                        employeeName: record.employeeName || 'الموظف',
                                                        jobTitle: record.jobTitle || 'موظف',
                                                        notes: record.details || ''
                                                    })}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-900/30 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-700/60 font-black text-xs transition-all shadow-sm cursor-pointer"
                                                    title="طباعة استمارة الإجازة الرسمية A4 المعتمدة"
                                                >
                                                    <Printer className="w-3.5 h-3.5 text-rose-500" />
                                                    <span>طباعة استمارة الإجازة الرسمية A4</span>
                                                </button>
                                            </div>
                                            {(record.circumstances || record.alternateEmployee) && (
                                                <div className="flex flex-wrap items-center gap-4 pt-1.5 border-t border-rose-200/50 dark:border-rose-800/40 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                                    {record.circumstances && (
                                                        <span>ظروف الإجازة: <strong className="text-slate-800 dark:text-white">{record.circumstances}</strong></span>
                                                    )}
                                                    {record.alternateEmployee && (
                                                        <span>الموظف البديل المكلف: <strong className="text-slate-800 dark:text-white">{record.alternateEmployee}</strong></span>
                                                    )}
                                                </div>
                                            )}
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
                                                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 text-xs font-black transition-all shadow-sm"
                                            >
                                                <Paperclip className="w-3.5 h-3.5 text-indigo-500" />
                                                <span>
                                                    {activeTab === 'instructions_circulars' ? 'عرض / تحميل الكتاب الرسمي المرفق للاطلاع عليه' :
                                                        activeTab === 'work_duties' ? 'عرض ورقة أمر الواجب المرفقة' :
                                                            activeTab === 'sick_leaves' ? 'عرض التقرير الطبي / ورقة المرضية المرفقة' :
                                                                activeTab === 'leaves' ? 'عرض وثيقة الإجازة المرفقة' :
                                                                    activeTab === 'suggestions' ? 'عرض مرفق المقترح' : 'عرض المرفق الرسمي'}
                                                </span>
                                                {record.attachmentName && <span className="opacity-75 font-mono text-[10px]">({record.attachmentName})</span>}
                                            </button>
                                        </div>
                                    )}

                                    {/* صندوق توصية مسؤول الشعبة */}
                                    {record.branchHeadNotes && (
                                        <div className="mt-3 p-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs space-y-1">
                                            <div className="font-black text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                                                <CheckCircle2 className="w-3.5 h-3.5" />
                                                <span>توصية مسؤول الشعبة ({record.branchHeadName || 'مسؤول الشعبة'}):</span>
                                            </div>
                                            <p className="text-slate-700 dark:text-slate-300 font-bold leading-relaxed">{record.branchHeadNotes}</p>
                                        </div>
                                    )}

                                    {/* صندوق توجيه مدير القسم */}
                                    {record.directorNotes && (
                                        <div className="mt-2 p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs space-y-1">
                                            <div className="font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                                                <Award className="w-3.5 h-3.5" />
                                                <span>توجيه وقرار مدير القسم ({record.decidedBy || 'المدير'}):</span>
                                            </div>
                                            <p className="text-slate-700 dark:text-slate-300 font-bold leading-relaxed">{record.directorNotes}</p>
                                        </div>
                                    )}
                                </div>

                                {/* الإجراءات الإدارية وتفاصيل الإرسال */}
                                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-700 space-y-3">
                                    {/* أزرار الإجراءات الإشرافية والقيادية للمقترحات والإجازات */}
                                    {(activeTab === 'suggestions' || activeTab === 'leaves') && (
                                        <div className="flex flex-wrap items-center gap-2">
                                            {/* زر إحالة مسؤول الشعبة */}
                                            {canBranchHeadAct && (
                                                <button
                                                    onClick={() => {
                                                        setForwardingSuggestion(record);
                                                        setBranchRecommendationText(record.branchHeadNotes || '');
                                                    }}
                                                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md shadow-blue-500/20 transition-all"
                                                >
                                                    <Send className="w-3.5 h-3.5" />
                                                    <span>{activeTab === 'leaves' ? 'موافقة مسؤول الشعبة وإحالة للإدارة والمدير' : 'إحالة إلى مدير القسم مع التوصية'}</span>
                                                </button>
                                            )}

                                            {/* زر توجيه مدير القسم */}
                                            {canDirectorAct && (
                                                <button
                                                    onClick={() => {
                                                        setDirectingSuggestion(record);
                                                        setDirectorDirectiveText(record.directorNotes || '');
                                                    }}
                                                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md shadow-emerald-500/20 transition-all"
                                                >
                                                    <Award className="w-3.5 h-3.5" />
                                                    <span>{activeTab === 'leaves' ? 'مصادقة واعتماد مدير القسم للإجازة' : 'توجيه وقرار مدير القسم'}</span>
                                                </button>
                                            )}

                                            {/* شارة مصادقة الإجازة المكتملة */}
                                            {activeTab === 'leaves' && isApproved && (
                                                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-black">
                                                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                                    <span>تمت المصادقة والاعتماد من قبل مدير القسم رسمياً ✓</span>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* زر اعتماد واجبات العمل والمرضيات */}
                                    {['work_duties', 'sick_leaves'].includes(activeTab) && (isBranchSupervisor || isLeadership || isAdminBranchUser) && (
                                        <div className="flex flex-wrap items-center gap-2">
                                            {record.status !== 'approved' ? (
                                                <button
                                                    type="button"
                                                    onClick={async () => {
                                                        const col = record.isEmployeeSubmission ? 'employee_records' : 'central_employee_records';
                                                        await updateDoc(doc(db, col, record.id), {
                                                            status: 'approved',
                                                            statusLabel: 'معتمد وموثق رسمياً',
                                                            approvedBy: profile?.name || user?.displayName || 'الإدارة',
                                                            approvedAt: serverTimestamp()
                                                        });
                                                        globalShowAlert('تم اعتماد وتوثيق السجل رسمياً بنجاح', 'success');
                                                    }}
                                                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 shadow-sm transition-all"
                                                >
                                                    <Check className="w-3.5 h-3.5" />
                                                    <span>اعتماد وتوثيق رسمي</span>
                                                </button>
                                            ) : (
                                                <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                                    <CheckCircle2 className="w-4 h-4" /> معتمد وموثق رسمياً
                                                </span>
                                            )}
                                        </div>
                                    )}

                                    {/* زر عرض إجابات ومستمسكات الاستمارة */}
                                    {activeTab === 'forms' && (
                                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/60">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setFormViewMode(Array.isArray(record.customFields) && record.customFields.length > 0 ? 'table' : 'cards');
                                                    setFormStatusFilter('all');
                                                    setFormDeptFilter('ALL');
                                                    setFormSearchQuery('');
                                                    setViewingFormRecord(record);
                                                }}
                                                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-2 shadow-md shadow-emerald-500/20 transition-all cursor-pointer"
                                            >
                                                <Table2 className="w-4 h-4" />
                                                <span>
                                                    {Array.isArray(record.customFields) && record.customFields.length > 0
                                                        ? `فتح الجدول المجمع وتصدير Excel / PDF (${record.customFields.length} حقل)`
                                                        : 'عرض إجابات الموظفين ومستمسكاتهم'}
                                                </span>
                                            </button>
                                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                                {record.targetEmployees && record.targetEmployees.length > 0
                                                    ? `المستهدفون: ${record.targetEmployees.length} موظف`
                                                    : (record.higherDegreesOnly || record.targetScope === 'higher_degrees')
                                                        ? `حملة الشهادات العليا — ماجستير فما فوق (${employees.filter(emp => isHigherDegreeMasterOrAbove({ ...emp, sensitive: staffSensitiveMap[String(emp.id || '')] || staffSensitiveMap[String(emp.firestoreDocId || '')] || emp.sensitive || {} })).length} موظف)`
                                                        : (record.permanentOnly || record.targetScope === 'permanent')
                                                            ? `الملاك الدائم حصراً — بدون العقود (${employees.filter(isStaffPermanent).length} موظف)`
                                                            : `موجهة لكافة كادر القسم (${employees.length} موظف)`}
                                            </span>
                                        </div>
                                    )}

                                    {/* زر عرض ترشيحات الموظفين للدورة التدريبية (لوحدة تقييم الأداء) */}
                                    {activeTab === 'courses' && (
                                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/60">
                                            <button
                                                type="button"
                                                onClick={() => setViewingCourseRecord(record)}
                                                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-2 shadow-md shadow-indigo-500/20 transition-all cursor-pointer"
                                            >
                                                <GraduationCap className="w-3.5 h-3.5" />
                                                <span>عرض طلبات وترشيحات الموظفين لهذه الدورة</span>
                                            </button>
                                            <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                                                مرسلة لكافة موظفي القسم
                                            </span>
                                        </div>
                                    )}

                                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs font-bold text-slate-400 gap-1 pt-2">
                                        <div>
                                            <span>{activeTab === 'suggestions' ? 'صاحب المقترح: ' : 'الجهة المرسلة: '}</span>
                                            <strong className="text-slate-700 dark:text-slate-200">{record.addedBy || record.employeeName || 'الإدارة'}</strong>
                                            {record.unit && <span className="opacity-75"> - {record.unit}</span>}
                                        </div>
                                        <span dir="ltr">{record.timestamp ? new Date(record.timestamp.seconds * 1000).toLocaleString('ar-IQ') : ''}</span>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* نافذة إحالة مسؤول الشعبة للمقترح */}
            {forwardingSuggestion && (
                <div className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200" dir="rtl">
                    <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                            <div className="flex items-center gap-2">
                                <Send className="w-5 h-5 text-blue-500" />
                                <h3 className="font-black text-base text-slate-900 dark:text-white">إحالة المقترح إلى مدير القسم</h3>
                            </div>
                            <button onClick={() => setForwardingSuggestion(null)} className="p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* معلومات المقترح */}
                        <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
                            <div className="flex justify-between">
                                <span className="text-slate-400 font-bold">المقترح:</span>
                                <strong className="text-slate-800 dark:text-white font-black">{forwardingSuggestion.title}</strong>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-400 font-bold">الموظف:</span>
                                <span className="text-slate-700 dark:text-slate-200 font-bold">{forwardingSuggestion.addedBy || forwardingSuggestion.employeeName}</span>
                            </div>
                            {forwardingSuggestion.attachment && (
                                <div className="flex justify-between items-center pt-1 border-t border-slate-200 dark:border-slate-700">
                                    <span className="text-slate-400 font-bold">المرفق:</span>
                                    <button
                                        type="button"
                                        onClick={() => setViewingAttachment({ url: forwardingSuggestion.attachment, title: forwardingSuggestion.title, name: forwardingSuggestion.attachmentName })}
                                        className="text-indigo-600 dark:text-indigo-400 font-black hover:underline"
                                    >
                                        معاينة المرفق ↗
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* حقل التوصية */}
                        <form onSubmit={handleForwardToDirector} className="space-y-4">
                            <div>
                                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                    توصية ورأي مسؤول الشعبة حول المقترح <span className="text-rose-500">* إلزامي</span>
                                </label>
                                <textarea
                                    value={branchRecommendationText}
                                    onChange={(e) => setBranchRecommendationText(e.target.value)}
                                    rows={4}
                                    required
                                    placeholder="اكتب التوصية الإدارية أو الفنية لإحالتها لمدير القسم (مثال: نوصي بالموافقة على المقترح لجدواه العالية في تسريع العمل)..."
                                    className="w-full rounded-2xl border border-slate-300/80 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-blue-500 resize-none"
                                />
                            </div>

                            <div className="flex justify-end gap-2 pt-2">
                                <button type="button" onClick={() => setForwardingSuggestion(null)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-black text-xs">
                                    إلغاء
                                </button>
                                <button type="submit" disabled={submittingAction} className="px-6 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md shadow-blue-500/30 disabled:opacity-50">
                                    <Send className="w-3.5 h-3.5" />
                                    <span>{submittingAction ? 'جاري الإحالة...' : 'تأكيد الإحالة لمدير القسم'}</span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* نافذة توجيه وقرار مدير القسم */}
            {directingSuggestion && (() => {
                const isLeaveRec = directingSuggestion.type === 'leaves' || directingSuggestion.type === 'sick_leaves' || Boolean(directingSuggestion.leaveType) || activeTab === 'leaves';
                return (
                    <div className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200" dir="rtl">
                        <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                                <div className="flex items-center gap-2">
                                    <Award className="w-5 h-5 text-emerald-500" />
                                    <h3 className="font-black text-base text-slate-900 dark:text-white">
                                        {isLeaveRec ? 'مصادقة واعتماد مدير القسم للإجازة' : 'توجيه وتهميش مدير القسم'}
                                    </h3>
                                </div>
                                <button onClick={() => setDirectingSuggestion(null)} className="p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            {/* معلومات السجل وتوصية مسؤول الشعبة */}
                            <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs space-y-2">
                                <div className="flex justify-between">
                                    <span className="text-slate-400 font-bold">{isLeaveRec ? 'طلب الإجازة:' : 'المقترح:'}</span>
                                    <strong className="text-slate-800 dark:text-white font-black">{directingSuggestion.title}</strong>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-slate-400 font-bold">{isLeaveRec ? 'الموظف المجاز:' : 'صاحب المقترح:'}</span>
                                    <span className="text-slate-700 dark:text-slate-200 font-bold">
                                        {directingSuggestion.employeeName || directingSuggestion.addedBy || 'الموظف'} ({directingSuggestion.department || 'بدون شعبة'})
                                    </span>
                                </div>
                                {isLeaveRec && (
                                    <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-slate-700">
                                        <span className="text-slate-400 font-bold">تاريخ وسياق الإجازة:</span>
                                        <span className="text-slate-700 dark:text-slate-200 font-bold font-mono">
                                            {directingSuggestion.startDate || directingSuggestion.date || directingSuggestion.morningStatusDate} ({directingSuggestion.daysCount || '1'} يوم)
                                        </span>
                                    </div>
                                )}
                                {directingSuggestion.branchHeadNotes && (
                                    <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 text-[11px] space-y-0.5">
                                        <span className="font-black text-blue-700 dark:text-blue-300">
                                            {isLeaveRec ? 'إحالة وتأكيد الشعبة بالموقف الصباحي:' : `توصية مسؤول الشعبة (${directingSuggestion.branchHeadName || 'المسؤول'}):`}
                                        </span>
                                        <p className="text-slate-700 dark:text-slate-200 font-bold leading-relaxed">{directingSuggestion.branchHeadNotes}</p>
                                    </div>
                                )}
                            </div>

                            {/* مقترحات توجيه سريعة */}
                            <div>
                                <span className="text-[10px] font-bold text-slate-400 block mb-1">صيغ سريعة ومختصرة:</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {(isLeaveRec ? [
                                        'موافق على الإجازة وتعتمد رسمياً',
                                        'مصادق عليها وتُشعر وحدة البصمة وشعبة الإدارة',
                                        'معتمدة لظروف العمل المذكورة'
                                    ] : [
                                        'موافق عليه للتطبيق والاعتماد',
                                        'يحال للشعبة المختصة لدراسة الجدوى وتقديم خطة',
                                        'يحفظ المقترح مع تقديم الشكر والتقدير للموظف'
                                    ]).map(preset => (
                                        <button
                                            key={preset}
                                            type="button"
                                            onClick={() => setDirectorDirectiveText(preset)}
                                            className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30 hover:bg-emerald-100"
                                        >
                                            + {preset}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* نص التوجيه */}
                            <form onSubmit={handleDirectorDirective} className="space-y-4">
                                <div>
                                    <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                                        {isLeaveRec ? 'نص قرار ومصادقة مدير القسم' : 'نص قرار وتوجيه مدير القسم'} <span className="text-rose-500">* إلزامي</span>
                                    </label>
                                    <textarea
                                        value={directorDirectiveText}
                                        onChange={(e) => setDirectorDirectiveText(e.target.value)}
                                        rows={4}
                                        required
                                        placeholder={isLeaveRec ? 'اكتب قرار مدير القسم بشأن مصادقة الإجازة أو اختر من الصيغ أعلاه...' : 'اكتب توجيه مدير القسم والقرار المعتمد بشأن هذا المقترح...'}
                                        className="w-full rounded-2xl border border-slate-300/80 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500 resize-none"
                                    />
                                </div>

                                <div className="flex justify-end gap-2 pt-2">
                                    <button type="button" onClick={() => setDirectingSuggestion(null)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-black text-xs">
                                        إلغاء
                                    </button>
                                    <button type="submit" disabled={submittingAction} className="px-6 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md shadow-emerald-500/30 disabled:opacity-50">
                                        <Award className="w-3.5 h-3.5" />
                                        <span>{submittingAction ? 'جاري الاعتماد...' : (isLeaveRec ? 'مصادقة واعتماد الإجازة' : 'اعتماد توجيه المدير')}</span>
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                );
            })()}

            {/* نافذة معاينة المرفق */}
            {viewingAttachment && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200" dir="rtl">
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
                </div>,
                document.body
            )}

            {/* نافذة استعراض وتجميع إجابات الموظفين ومستمسكاتهم مركزياً + تصدير Excel / PDF */}
            {viewingFormRecord && (() => {
                const customFields: SmartFormField[] = Array.isArray(viewingFormRecord?.customFields) ? viewingFormRecord.customFields : [];
                const isDynamicForm = customFields.length > 0;
                const exportFields: SmartFormField[] = isDynamicForm ? customFields : [
                    { key: 'fullName', label: 'الاسم الكامل', type: 'text' },
                    { key: 'employeeDepartment', label: 'الشعبة', type: 'text' },
                    { key: 'nationalId', label: 'رقم الهوية / البطاقة', type: 'text' },
                    { key: 'civilIdIssuePlace', label: 'جهة الإصدار', type: 'text' },
                    { key: 'phone', label: 'رقم الهاتف', type: 'text' },
                    { key: 'residenceAddress', label: 'عنوان السكن', type: 'text' },
                    { key: 'residenceCardNumber', label: 'رقم بطاقة السكن', type: 'text' },
                    { key: 'bloodType', label: 'فصيلة الدم', type: 'text' },
                    { key: 'emergencyContact', label: 'هاتف الطوارئ', type: 'text' },
                    { key: 'notes', label: 'ملاحظات', type: 'text' },
                ];

                const normTxt = (v: any) => normalizeArabicPersonName(v);
                const targets: string[] = Array.isArray(viewingFormRecord.targetEmployees) ? viewingFormRecord.targetEmployees : [];
                const targetNames: string[] = Array.isArray(viewingFormRecord.targetEmployeeNames) ? viewingFormRecord.targetEmployeeNames : [];
                const attachSensitive = (emp: any) => {
                    if (!emp) return emp;
                    const sens =
                        staffSensitiveMap[String(emp.id || '')] ||
                        staffSensitiveMap[String(emp.firestoreDocId || '')] ||
                        staffSensitiveMap[String(emp.uid || '')] ||
                        emp.sensitive ||
                        {};
                    return { ...emp, sensitive: sens };
                };

                const permanentOnly = Boolean(viewingFormRecord.permanentOnly || viewingFormRecord.targetScope === 'permanent' || viewingFormRecord.id === OFFICIAL_HR_DATA_FORM_ID);
                const higherDegreesOnly = Boolean(viewingFormRecord.higherDegreesOnly || viewingFormRecord.targetScope === 'higher_degrees');
                const isAllStaff = viewingFormRecord.id === OFFICIAL_HR_DATA_FORM_ID || viewingFormRecord.id === OFFICIAL_HIGHER_DEGREES_FORM_ID || viewingFormRecord.targetScope === 'all' || viewingFormRecord.targetScope === 'permanent' || viewingFormRecord.targetScope === 'higher_degrees' || (targets.length === 0 && targetNames.length === 0);

                let eligibleEmployees = employees;
                if (permanentOnly) eligibleEmployees = eligibleEmployees.filter(emp => isStaffPermanent(emp));
                if (higherDegreesOnly) eligibleEmployees = eligibleEmployees.filter(emp => isHigherDegreeMasterOrAbove(attachSensitive(emp)));

                const rosterPool = isAllStaff
                    ? eligibleEmployees
                    : eligibleEmployees.filter(emp => {
                        return (
                            targets.includes(emp.id) ||
                            (emp.uid && targets.includes(emp.uid)) ||
                            (emp.firestoreDocId && targets.includes(emp.firestoreDocId)) ||
                            (emp.username && targets.includes(emp.username)) ||
                            targets.some(t => areSameEmployeeNames(t, emp.name)) ||
                            targetNames.some(tn => areSameEmployeeNames(tn, emp.name))
                        );
                    });

                const getSubTs = (s: any): number => {
                    if (!s) return 0;
                    if (typeof s.submittedAt?.toMillis === 'function') return s.submittedAt.toMillis();
                    if (typeof s.updatedAt?.toMillis === 'function') return s.updatedAt.toMillis();
                    if (s.submittedAt?.seconds) return s.submittedAt.seconds * 1000;
                    if (s.updatedAt?.seconds) return s.updatedAt.seconds * 1000;
                    const t = Date.parse(String(s.updatedAt || s.submittedAt || s.createdAt || ''));
                    return Number.isFinite(t) ? t : 0;
                };

                const doesSubMatchEmp = (s: any, emp: any): boolean => {
                    if (!s || !emp) return false;
                    if (s.employeeId && (s.employeeId === emp.id || s.employeeId === emp.uid || s.employeeId === emp.firestoreDocId)) return true;
                    if (s.employeeOfficialId && (s.employeeOfficialId === emp.id || s.employeeOfficialId === emp.firestoreDocId)) return true;
                    if (s.employeeUsername && emp.username && normTxt(s.employeeUsername) === normTxt(emp.username)) return true;
                    const sNames = [s.employeeName, s.fullName, s.dynamicValues?.fullName4, s.dynamicValues?.fullName].filter(Boolean);
                    return sNames.some((sn) => areSameEmployeeNames(sn, emp.name) || (emp.previousName && areSameEmployeeNames(sn, emp.previousName)));
                };

                const mergeSubmissions = (subs: any[]) => {
                    if (!subs.length) return undefined;
                    const sorted = [...subs].sort((a, b) => getSubTs(a) - getSubTs(b));
                    const mergedDyn: Record<string, any> = {};
                    let latest = sorted[sorted.length - 1];
                    sorted.forEach((s) => {
                        const dv = s?.dynamicValues || {};
                        Object.entries(dv).forEach(([k, v]) => {
                            if (v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '-') {
                                mergedDyn[k] = v;
                            }
                        });
                        latest = { ...latest, ...s };
                    });
                    return { ...latest, dynamicValues: mergedDyn };
                };

                const matchedSubmissionIds = new Set<string>();
                const seenRowNames = new Set<string>();
                const mergedRows: Array<{
                    key: string;
                    employeeName: string;
                    department: string;
                    submitted: boolean;
                    missingCount?: number;
                    submission?: any;
                    values: Record<string, any>;
                }> = [];

                rosterPool.forEach((emp) => {
                    const canonicalName = String(emp.name || '').replace(/\s+/g, ' ').trim();
                    const canonicalKey = normTxt(canonicalName);
                    if (canonicalKey && seenRowNames.has(canonicalKey)) return;
                    if (canonicalKey) seenRowNames.add(canonicalKey);

                    const matchedSubs = formResponses.filter((s) => doesSubMatchEmp(s, emp));
                    matchedSubs.forEach((s) => { if (s?.id) matchedSubmissionIds.add(s.id); });
                    const sub = mergeSubmissions(matchedSubs);
                    // إذا أعلن الموظف «لا يوجد شهادة عليا» تُستبعد الاستمارة عنه في الجدول والتصدير
                    if (sub?.notApplicable === true || sub?.status === 'not_applicable') return;
                    const empFull = attachSensitive(emp);

                    const values = isDynamicForm
                        ? prefillDynamicFormValues(customFields, empFull, sub?.dynamicValues)
                        : {
                            fullName: canonicalName || sub?.fullName || '',
                            employeeDepartment: sub?.employeeDepartment || emp.department || '',
                            nationalId: sub?.nationalId || empFull?.sensitive?.x_رقم_البطاقه_الموحده || '',
                            civilIdIssuePlace: sub?.civilIdIssuePlace || empFull?.sensitive?.x_جهه_الاصدار || '',
                            phone: sub?.phone || empFull?.sensitive?.f_phone || emp.phone || '',
                            residenceAddress: sub?.residenceAddress || empFull?.sensitive?.x_عنوان_السكن || '',
                            residenceCardNumber: sub?.residenceCardNumber || '',
                            bloodType: sub?.bloodType || empFull?.sensitive?.f_blood || '',
                            emergencyContact: sub?.emergencyContact || '',
                            notes: sub?.notes || '',
                        };

                    // توحيد الاسم الرباعي واللقب الكامل من جدول الملاك (منع ظهور الاسم الثلاثي)
                    if (canonicalName) {
                        if ('fullName4' in values) values.fullName4 = preferRosterName(values.fullName4, canonicalName);
                        if ('fullName' in values) values.fullName = preferRosterName(values.fullName, canonicalName);
                    }

                    const missingCount = isDynamicForm
                        ? getMissingDynamicFormFields(customFields, values).length
                        : 0;
                    // من أرسل الاستمارة فعلياً يُقرأ «مكتمل ✓»، ومن لم يرسلها يبقى «بانتظار الإرسال» حتى لو مُلئت بياناته من جدول الملاك
                    const isCompletedSubmission = Boolean(sub);

                    mergedRows.push({
                        key: emp.id || canonicalName,
                        employeeName: canonicalName || sub?.fullName || 'موظف',
                        department: normalizeDepartmentName(emp.department || sub?.employeeDepartment || ''),
                        submitted: isCompletedSubmission,
                        missingCount,
                        submission: sub,
                        values,
                    });
                });

                // معالجة أي إجابات لم تتطابق مسبقاً: مطابقتها مع جدول الملاك الكامل واستبعاد المحذوفين/المنقولين والعقود
                formResponses.forEach((sub) => {
                    if (sub.id && matchedSubmissionIds.has(sub.id)) return;
                    const matchedAnyEmp = employees.find((emp) => doesSubMatchEmp(sub, emp));
                    // استبعاد إجابات الموظفين المحذوفين أو المنقولين خارج جدول ملاك وحدة الجودة
                    if (employees.length > 0 && !matchedAnyEmp) return;
                    if (permanentOnly && matchedAnyEmp && isStaffContract(matchedAnyEmp)) return;
                    if (higherDegreesOnly && matchedAnyEmp && !isHigherDegreeMasterOrAbove(attachSensitive(matchedAnyEmp))) return;

                    const rawSubName = String(
                        matchedAnyEmp?.name ||
                        sub.dynamicValues?.fullName4 ||
                        sub.fullName ||
                        sub.employeeName ||
                        'موظف'
                    ).replace(/\s+/g, ' ').trim();

                    // التحقق من عدم وجود صف سابق لنفس الموظف (منع التكرار بالاسم الثلاثي/الرباعي)
                    const existingRow = mergedRows.find((r) => areSameEmployeeNames(r.employeeName, rawSubName));
                    if (existingRow) {
                        const empFull = matchedAnyEmp ? attachSensitive(matchedAnyEmp) : undefined;
                        if (isDynamicForm) {
                            const combinedDyn = { ...(existingRow.submission?.dynamicValues || {}), ...(sub.dynamicValues || {}) };
                            existingRow.values = prefillDynamicFormValues(customFields, empFull || { name: existingRow.employeeName }, combinedDyn);
                            if (existingRow.employeeName) {
                                if ('fullName4' in existingRow.values) existingRow.values.fullName4 = preferRosterName(existingRow.values.fullName4, existingRow.employeeName);
                                if ('fullName' in existingRow.values) existingRow.values.fullName = preferRosterName(existingRow.values.fullName, existingRow.employeeName);
                            }
                        }
                        const updatedMissing = isDynamicForm
                            ? getMissingDynamicFormFields(customFields, existingRow.values).length
                            : 0;
                        existingRow.submitted = true;
                        existingRow.missingCount = updatedMissing;
                        existingRow.submission = sub;
                        if (sub.id) matchedSubmissionIds.add(sub.id);
                        return;
                    }

                    const empFull = matchedAnyEmp ? attachSensitive(matchedAnyEmp) : { name: rawSubName, department: sub.employeeDepartment || '' };
                    const values = isDynamicForm
                        ? prefillDynamicFormValues(customFields, empFull, sub.dynamicValues || {})
                        : {
                            fullName: rawSubName,
                            employeeDepartment: sub.employeeDepartment || matchedAnyEmp?.department || '',
                            nationalId: sub.nationalId || '',
                            civilIdIssuePlace: sub.civilIdIssuePlace || '',
                            phone: sub.phone || '',
                            residenceAddress: sub.residenceAddress || '',
                            residenceCardNumber: sub.residenceCardNumber || '',
                            bloodType: sub.bloodType || '',
                            emergencyContact: sub.emergencyContact || '',
                            notes: sub.notes || '',
                        };
                    if (matchedAnyEmp?.name) {
                        if ('fullName4' in values) values.fullName4 = preferRosterName(values.fullName4, matchedAnyEmp.name);
                        if ('fullName' in values) values.fullName = preferRosterName(values.fullName, matchedAnyEmp.name);
                    }
                    const unmatchedMissing = isDynamicForm
                        ? getMissingDynamicFormFields(customFields, values).length
                        : 0;
                    mergedRows.push({
                        key: matchedAnyEmp?.id || sub.id || sub.employeeId || rawSubName,
                        employeeName: matchedAnyEmp?.name || rawSubName,
                        department: normalizeDepartmentName(matchedAnyEmp?.department || sub.employeeDepartment || ''),
                        submitted: true,
                        missingCount: unmatchedMissing,
                        submission: sub,
                        values,
                    });
                });

                const submittedTotal = mergedRows.filter(r => r.submitted).length;
                const pendingTotal = mergedRows.filter(r => !r.submitted).length;

                const visibleTableRows = mergedRows.filter(r => {
                    if (formStatusFilter === 'submitted' && !r.submitted) return false;
                    if (formStatusFilter === 'pending' && r.submitted) return false;
                    if (formDeptFilter !== 'ALL' && r.department !== formDeptFilter) return false;
                    if (formSearchQuery.trim()) {
                        const q = normTxt(formSearchQuery);
                        const matchName = normTxt(r.employeeName).includes(q) || normTxt(r.department).includes(q);
                        if (!matchName) return false;
                    }
                    return true;
                });

                const handleExportExcel = async () => {
                    try {
                        setExportingFormExcel(true);
                        await exportFormResponsesToExcel({
                            recordTitle: viewingFormRecord.title,
                            orderNumber: viewingFormRecord.orderNumber,
                            fields: exportFields,
                            rows: visibleTableRows,
                        });
                        globalShowAlert(`تم تصدير ملف Excel بنجاح (${visibleTableRows.length} موظف × ${exportFields.length} حقل)!`, 'success');
                    } catch (err: any) {
                        console.error(err);
                        globalShowAlert('حدث خطأ أثناء تصدير Excel: ' + (err?.message || ''), 'error');
                    } finally {
                        setExportingFormExcel(false);
                    }
                };

                const handleExportPdf = () => {
                    printFormResponsesToPdf({
                        recordTitle: viewingFormRecord.title,
                        orderNumber: viewingFormRecord.orderNumber,
                        details: viewingFormRecord.details,
                        fields: exportFields,
                        rows: visibleTableRows,
                    });
                };

                return typeof document !== 'undefined' ? createPortal(
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-slate-950/90 backdrop-blur-md animate-in fade-in duration-200" dir="rtl">
                        <div className="relative w-full h-full max-w-[98vw] max-h-[95vh] bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
                            {/* ترويسة النافذة */}
                            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-emerald-500/15 via-transparent to-transparent shrink-0">
                                <div className="flex items-center gap-3">
                                    <div className="p-2.5 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                        <Table2 className="w-6 h-6" />
                                    </div>
                                    <div>
                                        <h3 className="font-black text-base sm:text-lg text-slate-900 dark:text-white">
                                            التجميع المركزي للاستمارة: {viewingFormRecord.title}
                                        </h3>
                                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold mt-1">
                                            <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                                تم الإرسال: {submittedTotal}
                                            </span>
                                            <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                                بانتظار الإرسال: {pendingTotal}
                                            </span>
                                            <span className="text-slate-600 dark:text-slate-300">
                                                الإجمالي: {mergedRows.length} موظف {higherDegreesOnly ? '(حملة الشهادات العليا — ماجستير فما فوق)' : permanentOnly ? '(ملاك دائم بدون العقود)' : ''} • {exportFields.length} عمود
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        disabled={exportingFormExcel || visibleTableRows.length === 0}
                                        onClick={handleExportExcel}
                                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md shadow-emerald-600/20 disabled:opacity-50 cursor-pointer"
                                    >
                                        <FileSpreadsheet className="w-4 h-4" />
                                        <span>{exportingFormExcel ? 'جاري التجهيز...' : 'سحب Excel كامل (.xlsx)'}</span>
                                    </button>
                                    <button
                                        type="button"
                                        disabled={visibleTableRows.length === 0}
                                        onClick={handleExportPdf}
                                        className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md shadow-rose-600/20 disabled:opacity-50 cursor-pointer"
                                    >
                                        <Printer className="w-4 h-4" />
                                        <span>سحب / طباعة PDF</span>
                                    </button>
                                    <button
                                        onClick={() => setViewingFormRecord(null)}
                                        className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-2xl transition-all"
                                        title="إغلاق"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>
                            </div>

                            {/* شريط التصفية وطريقة العرض وأزرار التمرير */}
                            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <div className="flex items-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-1 text-xs font-black">
                                        <button
                                            type="button"
                                            onClick={() => setFormViewMode('table')}
                                            className={`px-3 py-1 rounded-lg transition-all ${formViewMode === 'table' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
                                        >
                                            جدول مجمع كامل
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setFormViewMode('cards')}
                                            className={`px-3 py-1 rounded-lg transition-all ${formViewMode === 'cards' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
                                        >
                                            بطاقات المرسلين ومستمسكاتهم ({formResponses.length})
                                        </button>
                                    </div>

                                    {formViewMode === 'table' && (
                                        <>
                                            <select
                                                value={formStatusFilter}
                                                onChange={(e: any) => setFormStatusFilter(e.target.value)}
                                                className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white"
                                            >
                                                <option value="all">الكل ({mergedRows.length})</option>
                                                <option value="submitted">المكتملون فقط ({submittedTotal})</option>
                                                <option value="pending">غير المرسلين ({pendingTotal})</option>
                                            </select>

                                            <select
                                                value={formDeptFilter}
                                                onChange={(e) => setFormDeptFilter(e.target.value)}
                                                className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white"
                                            >
                                                <option value="ALL">كافة الشعب</option>
                                                {OFFICIAL_DEPARTMENTS.map(d => (
                                                    <option key={d.id} value={normalizeDepartmentName(d.name)}>{d.name}</option>
                                                ))}
                                            </select>

                                            <div className="flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => formTableScrollRef.current?.scrollBy({ left: 450, behavior: 'smooth' })}
                                                    className="h-9 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-700 dark:text-slate-200 hover:border-emerald-500"
                                                    title="تمرير الجدول لليمين"
                                                >
                                                    ▶ يمين
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => formTableScrollRef.current?.scrollBy({ left: -450, behavior: 'smooth' })}
                                                    className="h-9 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-700 dark:text-slate-200 hover:border-emerald-500"
                                                    title="تمرير الجدول لليسار لعرض بقية الحقول"
                                                >
                                                    يسار ({exportFields.length} عمود) ◀
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </div>

                                {formViewMode === 'table' && (
                                    <div className="relative min-w-[210px]">
                                        <Search className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
                                            type="text"
                                            value={formSearchQuery}
                                            onChange={(e) => setFormSearchQuery(e.target.value)}
                                            placeholder="بحث باسم الموظف أو الشعبة..."
                                            className="w-full h-9 pr-8 pl-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-emerald-500"
                                        />
                                    </div>
                                )}
                            </div>

                            {/* محتوى الإجابات */}
                            <div className="p-3 sm:p-4 overflow-hidden flex-1 flex flex-col bg-slate-50/50 dark:bg-slate-950/30">
                                {loadingFormResponses ? (
                                    <div className="py-16 text-center text-slate-500 font-bold">
                                        <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                                        جاري جلب وتجميع بيانات الموظفين...
                                    </div>
                                ) : formViewMode === 'table' ? (
                                    <div ref={formTableScrollRef} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-auto flex-1 shadow-sm custom-scrollbar">
                                        <table className="w-full text-xs text-right border-collapse min-w-max">
                                            <thead className="sticky top-0 z-20">
                                                <tr className="bg-emerald-950 text-white">
                                                    <th className="p-2.5 border border-slate-700 text-center sticky right-0 bg-emerald-950 z-30 min-w-[44px]">ت</th>
                                                    <th className="p-2.5 border border-slate-700 text-center min-w-[115px] bg-emerald-950">حالة التعبئة</th>
                                                    {exportFields.map((f) => (
                                                        <th key={f.key} className="p-2.5 border border-slate-700 text-center font-black min-w-[155px] max-w-[220px] whitespace-normal leading-snug bg-emerald-950">
                                                            {f.label}
                                                        </th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {visibleTableRows.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={exportFields.length + 2} className="p-10 text-center text-slate-500 font-bold">
                                                            لا توجد صفوف مطابقة لمعايير التصفية الحالية
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    visibleTableRows.map((row, idx) => {
                                                        const stickyBg = idx % 2 === 0 ? 'bg-white dark:bg-slate-900' : 'bg-slate-50 dark:bg-slate-800';
                                                        return (
                                                            <tr
                                                                key={row.key}
                                                                className={idx % 2 === 0 ? 'bg-white dark:bg-slate-900' : 'bg-slate-50 dark:bg-slate-800/80'}
                                                            >
                                                                <td className={`p-2 border border-slate-200 dark:border-slate-800 text-center font-mono font-black sticky right-0 z-10 ${stickyBg}`}>
                                                                    {idx + 1}
                                                                </td>
                                                                <td className="p-2 border border-slate-200 dark:border-slate-800 text-center whitespace-nowrap">
                                                                    {row.submitted ? (
                                                                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">
                                                                            مكتمل ✓
                                                                        </span>
                                                                    ) : (
                                                                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-black">
                                                                            بانتظار الإرسال
                                                                        </span>
                                                                    )}
                                                                </td>
                                                                {exportFields.map((f, fIdx) => {
                                                                    const raw = row.values?.[f.key];
                                                                    const disp = f.type === 'date' ? formatIraqDateDisplay(raw) : String(raw ?? '').trim();
                                                                    return (
                                                                        <td key={f.key} className={`p-2 border border-slate-200 dark:border-slate-800 text-center whitespace-nowrap font-bold text-slate-800 dark:text-slate-200 ${fIdx === 0 ? 'text-right pr-3 font-black' : ''}`}>
                                                                            {disp || <span className="text-slate-300 dark:text-slate-600">—</span>}
                                                                        </td>
                                                                    );
                                                                })}
                                                            </tr>
                                                        );
                                                    })
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : formResponses.length === 0 ? (
                                    <div className="py-16 text-center space-y-2 text-slate-500 font-bold bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-8">
                                        <ClipboardList className="w-12 h-12 text-slate-400 mx-auto stroke-[1.5]" />
                                        <p className="text-sm font-black text-slate-700 dark:text-slate-300">لم يقم أي موظف بملء هذه الاستمارة حتى الآن</p>
                                        <p className="text-xs text-slate-400 font-bold">ستظهر هنا إجابات الموظفين ومستمسكاتهم فور إرسالها من ملفاتهم الشخصية.</p>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {formResponses.map((sub, idx) => (
                                            <div key={sub.id || idx} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
                                                {/* معلومات الموظف */}
                                                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-black flex items-center justify-center text-sm shadow-sm">
                                                            {(sub.fullName || sub.employeeName || 'م').charAt(0)}
                                                        </div>
                                                        <div>
                                                            <h4 className="font-black text-sm text-slate-800 dark:text-white">
                                                                {sub.fullName || sub.employeeName}
                                                            </h4>
                                                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-bold">
                                                                {sub.employeeDepartment && <span>{sub.employeeDepartment}</span>}
                                                                {sub.phone && <span dir="ltr">📱 {sub.phone}</span>}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="text-left">
                                                        <span className="text-[10px] font-mono text-slate-400 font-bold block" dir="ltr">
                                                            {sub.submittedAt?.seconds ? new Date(sub.submittedAt.seconds * 1000).toLocaleString('ar-IQ') : 'تم الإرسال'}
                                                        </span>
                                                        <span className="inline-block mt-0.5 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 text-[10px] font-black border border-emerald-200 dark:border-emerald-500/20">
                                                            مكتمل ومرفوع
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* عرض الحقول الديناميكية إن وجدت أو الحقول التقليدية */}
                                                {isDynamicForm && sub.dynamicValues ? (
                                                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 text-xs">
                                                        {customFields.map((f) => {
                                                            const raw = sub.dynamicValues?.[f.key];
                                                            const disp = f.type === 'date' ? formatIraqDateDisplay(raw) : String(raw ?? '').trim();
                                                            return (
                                                                <div key={f.key} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                                                                    <span className="text-slate-400 font-bold block text-[10px] mb-0.5">{f.label}</span>
                                                                    <span className="font-black text-slate-800 dark:text-white">{disp || '—'}</span>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                ) : (
                                                    <>
                                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                                                            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                                                                <span className="text-slate-400 font-bold block text-[10px] mb-0.5">رقم الهوية / البطاقة</span>
                                                                <span className="font-mono font-black text-slate-800 dark:text-white" dir="ltr">{sub.nationalId || '—'}</span>
                                                            </div>
                                                            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                                                                <span className="text-slate-400 font-bold block text-[10px] mb-0.5">جهة الإصدار</span>
                                                                <span className="font-black text-slate-800 dark:text-white">{sub.civilIdIssuePlace || '—'}</span>
                                                            </div>
                                                            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                                                                <span className="text-slate-400 font-bold block text-[10px] mb-0.5">فصيلة الدم</span>
                                                                <span className="font-mono font-black text-rose-600 dark:text-rose-400">{sub.bloodType || 'غير محدد'}</span>
                                                            </div>
                                                            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                                                                <span className="text-slate-400 font-bold block text-[10px] mb-0.5">هاتف الطوارئ</span>
                                                                <span className="font-mono font-black text-slate-800 dark:text-white" dir="ltr">{sub.emergencyContact || '—'}</span>
                                                            </div>
                                                        </div>
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                                            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                                                                <span className="text-slate-400 font-bold block text-[10px] mb-0.5">عنوان السكن وبطاقة السكن</span>
                                                                <span className="font-bold text-slate-800 dark:text-white">
                                                                    {sub.residenceAddress || '—'} {sub.residenceCardNumber ? `(رقم البطاقة: ${sub.residenceCardNumber})` : ''}
                                                                </span>
                                                            </div>
                                                            {sub.notes && (
                                                                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                                                                    <span className="text-slate-400 font-bold block text-[10px] mb-0.5">ملاحظات الموظف</span>
                                                                    <span className="font-bold text-slate-800 dark:text-white">{sub.notes}</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </>
                                                )}

                                                {/* صور المستمسكات المرفقة (تظهر إذا وجدت أو في الاستمارة التقليدية) */}
                                                {(!isDynamicForm || sub.idFrontPhoto || sub.idBackPhoto || sub.residenceCardPhoto) && (
                                                    <div className="pt-2">
                                                        <span className="text-xs font-black text-slate-700 dark:text-slate-300 block mb-2">
                                                            صور المستمسكات والوثائق المرفقة:
                                                        </span>
                                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                                            <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 bg-slate-50/50 dark:bg-slate-800/40 flex flex-col items-center gap-2">
                                                                <span className="text-[11px] font-black text-slate-600 dark:text-slate-300">وجه البطاقة الوطنية / الهوية</span>
                                                                {sub.idFrontPhoto ? (
                                                                    <div className="relative group w-full h-32 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900/10 cursor-pointer" onClick={() => setViewingAttachment({ url: sub.idFrontPhoto, title: `وجه الهوية - ${sub.fullName}`, name: `id_front_${sub.fullName}.jpg` })}>
                                                                        <img src={sub.idFrontPhoto} alt="وجه الهوية" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                                                                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                                                                            <span className="px-2 py-1 rounded-lg bg-white/95 text-slate-800 text-[11px] font-black">معاينة وتكبير ↗</span>
                                                                        </div>
                                                                    </div>
                                                                ) : (
                                                                    <div className="w-full h-32 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-xs font-bold text-slate-400">غير مرفوع</div>
                                                                )}
                                                            </div>

                                                            <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 bg-slate-50/50 dark:bg-slate-800/40 flex flex-col items-center gap-2">
                                                                <span className="text-[11px] font-black text-slate-600 dark:text-slate-300">ظهر البطاقة الوطنية / الهوية</span>
                                                                {sub.idBackPhoto ? (
                                                                    <div className="relative group w-full h-32 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900/10 cursor-pointer" onClick={() => setViewingAttachment({ url: sub.idBackPhoto, title: `ظهر الهوية - ${sub.fullName}`, name: `id_back_${sub.fullName}.jpg` })}>
                                                                        <img src={sub.idBackPhoto} alt="ظهر الهوية" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                                                                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                                                                            <span className="px-2 py-1 rounded-lg bg-white/95 text-slate-800 text-[11px] font-black">معاينة وتكبير ↗</span>
                                                                        </div>
                                                                    </div>
                                                                ) : (
                                                                    <div className="w-full h-32 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-xs font-bold text-slate-400">غير مرفوع</div>
                                                                )}
                                                            </div>

                                                            <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 bg-slate-50/50 dark:bg-slate-800/40 flex flex-col items-center gap-2">
                                                                <span className="text-[11px] font-black text-slate-600 dark:text-slate-300">بطاقة السكن</span>
                                                                {sub.residenceCardPhoto ? (
                                                                    <div className="relative group w-full h-32 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900/10 cursor-pointer" onClick={() => setViewingAttachment({ url: sub.residenceCardPhoto, title: `بطاقة السكن - ${sub.fullName}`, name: `residence_card_${sub.fullName}.jpg` })}>
                                                                        <img src={sub.residenceCardPhoto} alt="بطاقة السكن" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                                                                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                                                                            <span className="px-2 py-1 rounded-lg bg-white/95 text-slate-800 text-[11px] font-black">معاينة وتكبير ↗</span>
                                                                        </div>
                                                                    </div>
                                                                ) : (
                                                                    <div className="w-full h-32 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-xs font-bold text-slate-400">غير مرفوع</div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>,
                    document.body
                ) : null;
            })()}

            {/* نافذة استعراض ترشيحات الموظفين للدورة التدريبية (لوحدة تقييم الأداء) */}
            {viewingCourseRecord && (
                <div className="fixed inset-0 z-[230] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200" dir="rtl">
                    <div className="relative w-full max-w-4xl max-h-[90vh] bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
                        {/* ترويسة النافذة */}
                        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-indigo-500/10 via-transparent to-transparent">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                                    <GraduationCap className="w-6 h-6" />
                                </div>
                                <div>
                                    <h3 className="font-black text-base sm:text-lg text-slate-900 dark:text-white">
                                        طلبات وترشيحات الموظفين لدورة: {viewingCourseRecord.title}
                                    </h3>
                                    <p className="text-xs text-slate-500 font-bold mt-0.5">
                                        إجمالي الموظفين المتقدمين: {courseNominations.length} موظف
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => setViewingCourseRecord(null)}
                                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-2xl transition-all"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* محتوى الترشيحات */}
                        <div className="p-5 overflow-y-auto space-y-4 flex-1 custom-scrollbar bg-slate-50/50 dark:bg-slate-950/30">
                            {loadingCourseNominations ? (
                                <div className="py-16 text-center text-slate-500 font-bold">
                                    <div className="w-8 h-8 border-3 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                                    جاري جلب طلبات وترشيحات الموظفين...
                                </div>
                            ) : courseNominations.length === 0 ? (
                                <div className="py-16 text-center space-y-2 text-slate-500 font-bold bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 p-8">
                                    <GraduationCap className="w-12 h-12 text-slate-400 mx-auto stroke-[1.5]" />
                                    <p className="text-sm font-black text-slate-700 dark:text-slate-300">لم يتقدم أي موظف لاختيار هذه الدورة بعد</p>
                                    <p className="text-xs text-slate-400 font-bold">تظهر الدورة في ملفات الموظفين ليقوموا باختيارها وإرسال إشعار رسمي لوحدة تقييم الأداء.</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {courseNominations.map((nom, idx) => {
                                        const isApproved = nom.status === 'approved';
                                        const isRejected = nom.status === 'rejected';

                                        return (
                                            <div key={nom.id || idx} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
                                                {/* صف الموظف والحالة */}
                                                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white font-black flex items-center justify-center text-sm shadow-sm">
                                                            {(nom.employeeName || 'م').charAt(0)}
                                                        </div>
                                                        <div>
                                                            <h4 className="font-black text-sm text-slate-800 dark:text-white">
                                                                {nom.employeeName}
                                                            </h4>
                                                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-bold">
                                                                {nom.employeeDepartment && <span>الشعبة: {nom.employeeDepartment}</span>}
                                                                {nom.employeePhone && <span dir="ltr">📱 {nom.employeePhone}</span>}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="text-left flex items-center gap-2">
                                                        <span className={`inline-block px-2.5 py-1 rounded-lg text-[11px] font-black border ${isApproved
                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                                                            : isRejected
                                                                ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                                                                : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                                                            }`}>
                                                            {nom.statusLabel || (isApproved ? 'معتمد ومقبول' : isRejected ? 'معتذر عنه' : 'بانتظار تدقيق وحدة تقييم الأداء')}
                                                        </span>
                                                    </div>
                                                </div>

                                                {/* شبكة البيانات الإدارية المهمة لوحدة تقييم الأداء */}
                                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                                                    <div className="p-3 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200/60 dark:border-indigo-800/60">
                                                        <span className="text-indigo-600 dark:text-indigo-400 font-black block text-[10px] mb-0.5">العنوان الوظيفي</span>
                                                        <span className="font-black text-slate-800 dark:text-white">{nom.employeeJobTitle || 'غير محدد'}</span>
                                                    </div>
                                                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                                                        <span className="text-slate-400 font-bold block text-[10px] mb-0.5">الدرجة والمرحلة الحالية</span>
                                                        <span className="font-bold text-slate-800 dark:text-white">{nom.currentGrade || '—'} {nom.currentStage ? `(${nom.currentStage})` : ''}</span>
                                                    </div>
                                                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                                                        <span className="text-slate-400 font-bold block text-[10px] mb-0.5">تاريخ الاستحقاق (ترفيع / علاوة)</span>
                                                        <span className="font-bold font-mono text-slate-800 dark:text-white" dir="ltr">{nom.entitlementDate || '—'}</span>
                                                    </div>
                                                    <div className="p-3 rounded-xl bg-purple-50/50 dark:bg-purple-950/30 border border-purple-200/60 dark:border-purple-800/60">
                                                        <span className="text-purple-600 dark:text-purple-400 font-black block text-[10px] mb-0.5">الدورات التي يحتاجها</span>
                                                        <span className="font-bold text-slate-800 dark:text-white truncate block" title={nom.neededCourses}>{nom.neededCourses || '—'}</span>
                                                    </div>
                                                </div>

                                                {/* الإجراء الإداري لوحدة تقييم الأداء */}
                                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                                                    <span className="text-[10px] text-slate-400 font-mono" dir="ltr">
                                                        {nom.selectedAt?.seconds ? new Date(nom.selectedAt.seconds * 1000).toLocaleString('ar-IQ') : ''}
                                                    </span>
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            type="button"
                                                            disabled={updatingNominationId === nom.id}
                                                            onClick={() => handleUpdateNominationStatus(nom.id, 'approved', 'معتمد ومقبول من وحدة تقييم الأداء')}
                                                            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
                                                        >
                                                            <Check className="w-3.5 h-3.5" />
                                                            <span>اعتماد وقبول الترشيح</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={updatingNominationId === nom.id}
                                                            onClick={() => handleUpdateNominationStatus(nom.id, 'rejected', 'تم الاعتذار أو التأجيل من وحدة تقييم الأداء')}
                                                            className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25 text-xs font-bold transition-all disabled:opacity-50"
                                                        >
                                                            <X className="w-3.5 h-3.5" />
                                                            <span>اعتذار / تأجيل</span>
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* نافذة إضافة السجلات المركزية الأخرى */}
            {showAddModal && (
                <BasicModal
                    title={`إضافة ${config.title}`}
                    icon={<Plus className={`w-5 h-5 text-${config.bg}-400`} />}
                    onClose={() => {
                        setShowAddModal(false);
                        setSelectedEmployees([]);
                        setCentralAttachment(null);
                        setCentralAttachmentName('');
                        setSmartFormFields([]);
                        setSmartFormTitle('');
                        setSmartFormOrderNumber('');
                        setSmartFormDetails('');
                        setSmartColumnsPaste('');
                        setSmartAiNotice('');
                    }}
                    onSubmit={handleAddRecord}
                    btnColor={config.bg}
                >
                    {activeTab === 'forms' ? (
                        <>
                            {/* منشئ الاستمارات والجداول الذكي من الصور والملفات */}
                            <div className="p-3.5 mb-3 rounded-2xl bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-sky-500/10 border border-emerald-500/30 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 text-xs font-black text-emerald-700 dark:text-emerald-300">
                                        <Sparkles className="w-4 h-4" />
                                        <span>منشئ جدول الاستمارة الذكي (من الصور / PDF / Excel)</span>
                                    </div>
                                    {smartFormFields.length > 0 && (
                                        <span className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-[10px] font-black">
                                            {smartFormFields.length} عمود جاهز
                                        </span>
                                    )}
                                </div>

                                <input
                                    ref={smartSchemaFilesRef}
                                    type="file"
                                    accept="image/*,application/pdf"
                                    multiple
                                    className="hidden"
                                    onChange={(e) => handleSmartSchemaFromImages(e.target.files)}
                                />
                                <input
                                    ref={smartExcelHeadersRef}
                                    type="file"
                                    accept=".xlsx,.xls,.csv"
                                    className="hidden"
                                    onChange={(e) => handleSmartExcelHeaders(e.target.files?.[0] || null)}
                                />

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        disabled={smartAiAnalyzing}
                                        onClick={() => smartSchemaFilesRef.current?.click()}
                                        className="px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-60 cursor-pointer"
                                    >
                                        {smartAiAnalyzing ? (
                                            <>
                                                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                                <span>جاري تحليل الصور وإنشاء الجدول...</span>
                                            </>
                                        ) : (
                                            <>
                                                <Sparkles className="w-4 h-4" />
                                                <span>إنشاء جدول ذكي من صورة أو PDF</span>
                                            </>
                                        )}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => smartExcelHeadersRef.current?.click()}
                                        className="px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-400/50 text-emerald-700 dark:text-emerald-300 text-xs font-black flex items-center justify-center gap-1.5 hover:bg-emerald-50 dark:hover:bg-slate-800 cursor-pointer"
                                    >
                                        <FileSpreadsheet className="w-4 h-4" />
                                        <span>استيراد الأعمدة من ملف Excel</span>
                                    </button>
                                </div>

                                {smartAiNotice && (
                                    <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
                                        {smartAiNotice}
                                    </p>
                                )}

                                {/* قوالب سريعة ولصق أعمدة */}
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[10px] font-bold text-slate-500">قوالب جاهزة:</span>
                                    {FORM_SCHEMA_PRESETS.map(preset => (
                                        <button
                                            key={preset.id}
                                            type="button"
                                            onClick={() => {
                                                setSmartFormTitle(preset.label);
                                                setSmartFormOrderNumber(preset.orderNumber);
                                                setSmartFormDetails(preset.details);
                                                setSmartFormFields(preset.fields.map(f => ({ ...f })));
                                            }}
                                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[10px] font-black text-slate-700 dark:text-slate-200 hover:border-emerald-500"
                                        >
                                            + {preset.label}
                                        </button>
                                    ))}
                                </div>

                                <div className="flex gap-1.5">
                                    <input
                                        type="text"
                                        value={smartColumnsPaste}
                                        onChange={(e) => setSmartColumnsPaste(e.target.value)}
                                        placeholder="أو الصق أسماء الأعمدة مفصولة بفاصلة (،) ثم اضغط توليد..."
                                        className="flex-1 h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const parsed = parseColumnsTextToFields(smartColumnsPaste);
                                            if (!parsed.length) return;
                                            setSmartFormFields(prev => [...prev, ...parsed]);
                                            setSmartColumnsPaste('');
                                        }}
                                        className="px-3 h-9 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-black shrink-0"
                                    >
                                        توليد الأعمدة
                                    </button>
                                </div>

                                {/* محرر أعمدة الجدول الناتجة */}
                                {smartFormFields.length > 0 && (
                                    <div className="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar bg-white/80 dark:bg-slate-950/60 rounded-xl p-2 border border-slate-200 dark:border-slate-800">
                                        {smartFormFields.map((f, idx) => (
                                            <div key={`${f.key}_${idx}`} className="flex items-center gap-1.5 text-xs">
                                                <span className="w-5 text-center font-mono text-[10px] text-slate-400">{idx + 1}</span>
                                                <input
                                                    type="text"
                                                    value={f.label}
                                                    onChange={(e) => {
                                                        const next = [...smartFormFields];
                                                        next[idx] = { ...f, label: e.target.value };
                                                        setSmartFormFields(next);
                                                    }}
                                                    className="flex-1 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-[11px] font-bold text-slate-800 dark:text-white"
                                                />
                                                <select
                                                    value={f.type}
                                                    onChange={(e) => {
                                                        const nextType = e.target.value as SmartFormFieldType;
                                                        const next = [...smartFormFields];
                                                        next[idx] = {
                                                            ...f,
                                                            type: nextType,
                                                            options: nextType === 'select' && (!f.options || f.options.length === 0) ? ['نعم', 'لا'] : f.options,
                                                        };
                                                        setSmartFormFields(next);
                                                    }}
                                                    className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 text-[10px] font-bold text-slate-700 dark:text-slate-200"
                                                >
                                                    <option value="text">نص</option>
                                                    <option value="date">تاريخ</option>
                                                    <option value="number">رقم</option>
                                                    <option value="select">اختيار</option>
                                                    <option value="textarea">ملاحظات</option>
                                                </select>
                                                <button
                                                    type="button"
                                                    onClick={() => setSmartFormFields(prev => prev.filter((_, i) => i !== idx))}
                                                    className="p-1 text-rose-500 hover:bg-rose-500/10 rounded-lg"
                                                    title="حذف العمود"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <button
                                    type="button"
                                    onClick={() =>
                                        setSmartFormFields(prev => [
                                            ...prev,
                                            { key: `col_${prev.length + 1}`, label: `عمود ${prev.length + 1}`, type: 'text', required: true },
                                        ])
                                    }
                                    className="text-[11px] font-black text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>إضافة عمود يدوي للجدول</span>
                                </button>
                            </div>

                            <input
                                name="title"
                                required
                                value={smartFormTitle}
                                onChange={(e) => setSmartFormTitle(e.target.value)}
                                placeholder="عنوان الاستمارة الرسمية"
                                className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-3"
                            />
                            <input
                                name="orderNumber"
                                value={smartFormOrderNumber}
                                onChange={(e) => setSmartFormOrderNumber(e.target.value)}
                                placeholder="رقم وتاريخ البرقية أو الكتاب الرسمي (اختياري)"
                                className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-3"
                            />
                            <textarea
                                name="details"
                                required
                                rows={3}
                                value={smartFormDetails}
                                onChange={(e) => setSmartFormDetails(e.target.value)}
                                placeholder="التفاصيل والتعليمات للموظفين..."
                                className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none mb-3"
                            />
                        </>
                    ) : (
                        <>
                            <input name="title" required placeholder={activeTab === 'bonuses_title' ? 'موضوع الأمر (مثال: ترقية وتغيير عنوان وظيفي إلى رئيس ملاحظين)' : activeTab === 'courses' ? 'اسم وموضوع الدورة التدريبية' : 'العنوان / الموضوع'} className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-3" />
                            <input name="orderNumber" placeholder="رقم وتاريخ الأمر الإداري / المرجع (اختياري)" className="w-full h-12 rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none mb-3" />
                            <textarea name="details" required rows={3} placeholder={activeTab === 'bonuses_title' ? 'نص وتفاصيل الأمر والترقية وملاحظات العلاوة...' : 'التفاصيل والتوجيهات...'} className="w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 p-4 text-sm font-bold text-slate-800 dark:text-white focus:outline-none custom-scrollbar resize-none mb-3"></textarea>
                        </>
                    )}

                    {/* حقول ربط جدول الملاك عند إضافة علاوة أو تغيير عنوان وظيفي */}
                    {activeTab === 'bonuses_title' && (
                        <div className="p-3.5 mb-3 rounded-2xl bg-pink-50/70 dark:bg-pink-950/30 border border-pink-200 dark:border-pink-800/60 space-y-3">
                            <div className="flex items-center gap-2 text-xs font-black text-pink-700 dark:text-pink-300">
                                <TrendingUp className="w-4 h-4" />
                                <span>تحديث العنوان الوظيفي والدرجة (ربط ومزامنة مباشرة مع جدول الملاك)</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">نوع الإجراء</label>
                                    <select
                                        value={bonusActionType}
                                        onChange={(e: any) => setBonusActionType(e.target.value)}
                                        className="w-full h-10 rounded-xl border border-pink-200 dark:border-pink-900 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                                    >
                                        <option value="تغيير عنوان وظيفي">تغيير عنوان وظيفي</option>
                                        <option value="علاوة سنوية وترفيع">علاوة سنوية وترفيع درجة</option>
                                        <option value="تعديل درجة ومرحلة">تعديل درجة ومرحلة</option>
                                        <option value="أخرى">أخرى</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                                        العنوان الوظيفي الجديد (لتحديثه بجدول الملاك)
                                    </label>
                                    <input
                                        type="text"
                                        value={newJobTitle}
                                        onChange={(e) => setNewJobTitle(e.target.value)}
                                        placeholder="مثال: رئيس ملاحظين / معاون مدير"
                                        className="w-full h-10 rounded-xl border border-pink-200 dark:border-pink-900 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">الدرجة الوظيفية الجديدة</label>
                                    <input
                                        type="text"
                                        value={newGrade}
                                        onChange={(e) => setNewGrade(e.target.value)}
                                        placeholder="مثال: الدرجة الرابعة"
                                        className="w-full h-10 rounded-xl border border-pink-200 dark:border-pink-900 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">المرحلة الجديدة</label>
                                    <input
                                        type="text"
                                        value={newStage}
                                        onChange={(e) => setNewStage(e.target.value)}
                                        placeholder="مثال: المرحلة 1"
                                        className="w-full h-10 rounded-xl border border-pink-200 dark:border-pink-900 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">تاريخ الاستحقاق القادم (اختياري)</label>
                                <input
                                    type="date"
                                    value={nextPromotionDate}
                                    onChange={(e) => setNextPromotionDate(e.target.value)}
                                    className="w-full h-10 rounded-xl border border-pink-200 dark:border-pink-900 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                                />
                            </div>
                        </div>
                    )}

                    {/* حقول تفصيلية خاصة بالدورات التدريبية */}
                    {activeTab === 'courses' && (
                        <div className="p-3.5 mb-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 space-y-3">
                            <div className="flex items-center gap-2 text-xs font-black text-indigo-700 dark:text-indigo-300">
                                <GraduationCap className="w-4 h-4" />
                                <span>بيانات ومعلومات الدورة التدريبية</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">مكان / جهة الانعقاد</label>
                                    <input
                                        type="text"
                                        value={courseLocation}
                                        onChange={(e) => setCourseLocation(e.target.value)}
                                        placeholder="مثال: مركز التدريب والتطوير النفطي / أونلاين"
                                        className="w-full h-10 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">مدة الدورة</label>
                                    <input
                                        type="text"
                                        value={courseDuration}
                                        onChange={(e) => setCourseDuration(e.target.value)}
                                        placeholder="مثال: 5 أيام / أسبوعين"
                                        className="w-full h-10 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">الفئة المستهدفة / شروط الترشيح</label>
                                <input
                                    type="text"
                                    value={targetAudience}
                                    onChange={(e) => setTargetAudience(e.target.value)}
                                    placeholder="مثال: الكادر الإداري المستحق للترفيع إلى الدرجة الرابعة"
                                    className="w-full h-10 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 px-3 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                                />
                            </div>
                        </div>
                    )}

                    {/* إرفاق كتاب رسمي أو أمر إداري أو وثيقة */}
                    <div className="mb-4 space-y-2">
                        <div className="flex items-center justify-between">
                            <label className="block text-xs font-black text-slate-700 dark:text-slate-300">
                                {activeTab === 'instructions_circulars' ? 'إرفاق كتاب رسمي / تعميم (PDF أو صورة) - للاطلاع' : 'إرفاق كتاب رسمي أو أمر إداري (PDF أو صورة)'}
                            </label>
                            {centralAttachment && (
                                <button
                                    type="button"
                                    onClick={() => { setCentralAttachment(null); setCentralAttachmentName(''); }}
                                    className="text-[10px] font-black text-rose-500 hover:underline"
                                >
                                    إلغاء المرفق
                                </button>
                            )}
                        </div>

                        <input
                            type="file"
                            ref={centralFileInputRef}
                            onChange={handleCentralFileChange}
                            accept="image/*,application/pdf"
                            className="hidden"
                        />

                        {!centralAttachment ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={handleCentralScanner}
                                    disabled={centralUploading}
                                    className="border-2 border-dashed border-sky-300 dark:border-sky-800/80 hover:border-sky-500 rounded-2xl p-4 bg-sky-50/60 dark:bg-sky-950/20 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer group"
                                >
                                    <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                                        {centralUploading ? (
                                            <div className="w-5 h-5 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
                                        ) : (
                                            <Printer className="w-5 h-5" />
                                        )}
                                    </div>
                                    <span className="text-xs font-bold text-sky-800 dark:text-sky-300 text-center">
                                        سحب مباشر من السكنر (الحاسوب)
                                    </span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => centralFileInputRef.current?.click()}
                                    disabled={centralUploading}
                                    className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 rounded-2xl p-4 bg-slate-50 dark:bg-slate-800/50 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer group"
                                >
                                    <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                                        <Paperclip className="w-5 h-5" />
                                    </div>
                                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 text-center">
                                        إرفاق ملف يدوياً (PDF أو صورة)
                                    </span>
                                </button>
                            </div>
                        ) : (
                            <div className="p-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-between">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                                        {centralAttachmentType === 'pdf' ? <FileText className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                    </div>
                                    <div className="min-w-0 text-right">
                                        <div className="text-xs font-black text-slate-800 dark:text-white truncate">
                                            {centralAttachmentName || 'الكتاب الرسمي المرفق'}
                                        </div>
                                        <div className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                                            <Check className="w-3 h-3" /> تم إرفاق الكتاب بنجاح
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-3 bg-slate-50 dark:bg-slate-800/50">
                        {activeTab === 'forms' && (
                            <label className="flex items-center gap-2 mb-2.5 p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={smartTargetPermanentOnly}
                                    onChange={(e) => {
                                        const checked = e.target.checked;
                                        setSmartTargetPermanentOnly(checked);
                                        if (checked) {
                                            const permIds = new Set(employees.filter(isStaffPermanent).map(x => x.id));
                                            setSelectedEmployees(prev => prev.filter(id => permIds.has(id)));
                                        }
                                    }}
                                    className="w-4 h-4 rounded text-emerald-600"
                                />
                                <span className="text-xs font-black text-emerald-800 dark:text-emerald-300">
                                    الملاك الدائم حصراً (استبعاد العقود تلقائياً)
                                </span>
                            </label>
                        )}
                        <div className="flex flex-wrap justify-between items-center gap-2 mb-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                تحديد الموظفين المستهدفين ({selectedEmployees.length} من أصل {activeTab === 'forms' && smartTargetPermanentOnly ? employees.filter(isStaffPermanent).length : employees.length})
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    if (activeTab === 'forms' && smartTargetPermanentOnly) {
                                        if (selectAll) {
                                            setSelectedEmployees([]);
                                            setSelectAll(false);
                                        } else {
                                            setSelectedEmployees(employees.filter(isStaffPermanent).map(e => e.id));
                                            setSelectAll(true);
                                        }
                                    } else {
                                        toggleSelectAll();
                                    }
                                }}
                                className="text-xs font-black text-indigo-500 hover:text-indigo-600"
                            >
                                {selectAll ? 'إلغاء التحديد' : (activeTab === 'forms' && smartTargetPermanentOnly ? 'تحديد جميع الملاك الدائم' : 'تحديد جميع موظفي القسم')}
                            </button>
                        </div>

                        {/* شريط بحث سريع بالاسم أو الشعبة */}
                        <div className="relative mb-2.5">
                            <Search className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={employeeFilterText}
                                onChange={(e) => setEmployeeFilterText(e.target.value)}
                                placeholder="بحث باسم الموظف أو الشعبة..."
                                className="w-full h-8 pr-8 pl-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                            />
                        </div>

                        <div className="max-h-56 overflow-y-auto custom-scrollbar grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {employees
                                .filter(emp => {
                                    if (activeTab === 'forms' && smartTargetPermanentOnly && isStaffContract(emp)) return false;
                                    if (!employeeFilterText.trim()) return true;
                                    const q = employeeFilterText.trim().toLowerCase();
                                    return (emp.name || '').toLowerCase().includes(q) ||
                                        (emp.department || '').toLowerCase().includes(q) ||
                                        (emp.unit || '').toLowerCase().includes(q) ||
                                        (emp.jobTitle || '').toLowerCase().includes(q) ||
                                        (emp.position || '').toLowerCase().includes(q) ||
                                        (emp.fingerprintNumber || '').toLowerCase().includes(q);
                                })
                                .map(emp => (
                                    <label key={emp.id} className="flex items-center gap-2 cursor-pointer p-2 hover:bg-slate-100 dark:hover:bg-slate-700/50 rounded-lg border border-slate-200/50 dark:border-slate-700/50">
                                        <input
                                            type="checkbox"
                                            className="w-4 h-4 rounded text-indigo-600 shrink-0"
                                            checked={selectedEmployees.includes(emp.id)}
                                            onChange={(e) => {
                                                if (e.target.checked) setSelectedEmployees([...selectedEmployees, emp.id]);
                                                else setSelectedEmployees(selectedEmployees.filter(id => id !== emp.id));
                                            }}
                                        />
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center justify-between gap-1">
                                                <span className="text-xs font-bold truncate text-slate-800 dark:text-slate-200">{emp.name || emp.email}</span>
                                                {emp.fingerprintNumber && (
                                                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold shrink-0">#{emp.fingerprintNumber}</span>
                                                )}
                                            </div>
                                            <div className="text-[10px] text-slate-500 truncate flex items-center gap-1 flex-wrap">
                                                {emp.department && <span className="text-indigo-600 dark:text-indigo-400 font-semibold">{emp.department}</span>}
                                                {emp.unit && emp.unit !== emp.department && <span>• {emp.unit}</span>}
                                                {emp.jobTitle && <span>• {emp.jobTitle}</span>}
                                                {emp.employmentType && <span className="text-emerald-600 dark:text-emerald-400 font-bold">({emp.employmentType})</span>}
                                            </div>
                                        </div>
                                    </label>
                                ))}
                        </div>
                    </div>
                </BasicModal>
            )}
        </div>
    );
}
