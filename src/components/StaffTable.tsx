"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { 
  collection, onSnapshot, doc, setDoc, deleteDoc, serverTimestamp, 
  query, orderBy, addDoc, updateDoc, writeBatch 
} from 'firebase/firestore';
import { STAFF_DATA, StaffMember } from '@/lib/staffData';
import { 
  Search, GraduationCap, Briefcase, ChevronDown, Plus, Edit, Trash2, 
  UserX, UserCheck, Key, Send, Award, FileSpreadsheet, Sparkles, 
  RefreshCw, ExternalLink, ShieldCheck, CheckCircle2, X, Download, User,
  Printer, FileText, Paperclip, CheckCircle
} from 'lucide-react';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { exportReportXlsx, type XlsxField } from '@/lib/xlsxReports';
import { compressDocumentScan } from '@/lib/imageCompression';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/modules/auth/AuthContext';
import { 
  isProgrammerRole, 
  isCoordinationDepartment, 
  isCoordinationStaff, 
  isExternalEntityUser 
} from '@/lib/departments';
import { logActivity } from '@/lib/activityLog';

const normalizeText = (n: string) => (n || '').replace(/[\u064B-\u065F\u0640]/g, '').trim();
const getFirstTwo = (n: string) => normalizeText(n).split(/\s+/).slice(0, 2).join(' ');

const DEPT_DEFAULT_PERMISSIONS: Record<string, string[]> = {
  "مكتب مدير القسم": ['director_follow_up', 'director_incoming_mail', 'director_outgoing_mail', 'director_instructions', 'director_forms', 'director_stationery'],
  "الإدارة والحاسبة": ['admin_inquiries', 'admin_incoming_mail', 'admin_outgoing_mail', 'admin_instructions', 'admin_forms', 'admin_stationery', 'u_fingerprint', 'u_incoming', 'u_outgoing', 'u_archive', 'u_papers'],
  "شعبة الادارة والحاسبة": ['admin_inquiries', 'admin_incoming_mail', 'admin_outgoing_mail', 'admin_instructions', 'admin_forms', 'admin_stationery', 'u_fingerprint', 'u_incoming', 'u_outgoing', 'u_archive', 'u_papers'],
  "وحدة الجودة وتقييم الأداء المؤسسي": ['performance_org_chart', 'performance_quality', 'performance_spss', 'performance_staff_directory', 'performance_incoming_mail', 'performance_outgoing_mail', 'performance_instructions_circulars', 'performance_forms', 'performance_stationery', 'performance_committees', 'performance_courses', 'performance_bonuses'],
  "وحدة تقييم الأداء": ['performance_org_chart', 'performance_quality', 'performance_spss', 'performance_staff_directory', 'performance_incoming_mail', 'performance_outgoing_mail', 'performance_instructions_circulars', 'performance_forms', 'performance_stationery', 'performance_committees', 'performance_courses', 'performance_bonuses'],
  "شعبة المتابعة اللوجستية": ['archive', 'committees', 'generators', 'minister', 'deputy', 'logistics_incoming_mail', 'logistics_outgoing_mail', 'logistics_instructions_circulars', 'logistics_forms', 'logistics_stationery'],
  "شعبة متابعة المنطقة الجنوبية وفرع واسط": ['southern_follow_up', 'southern_positions', 'southern_admin', 'southern_products', 'southern_factories', 'southern_stations', 'southern_incoming_mail', 'southern_outgoing_mail', 'southern_instructions_circulars', 'southern_forms', 'southern_stationery', 'u_depots_south', 'u_tech_south'],
  "شعبة متابعة فروع الفرات الأوسط": ['middle_euphrates_follow_up', 'middle_euphrates_positions', 'middle_euphrates_admin', 'middle_euphrates_products', 'middle_euphrates_factories', 'middle_euphrates_stations', 'middle_euphrates_incoming_mail', 'middle_euphrates_outgoing_mail', 'middle_euphrates_instructions_circulars', 'middle_euphrates_forms', 'middle_euphrates_stationery', 'u_depots_middle', 'u_tech_middle'],
  "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد": ['central_follow_up', 'central_positions', 'admin_inquiries', 'central_admin', 'central_products', 'central_factories', 'central_stations', 'central_incoming_mail', 'central_outgoing_mail', 'central_instructions_circulars', 'central_forms', 'central_stationery', 'u_tech_hq', 'u_tech_baghdad', 'u_elec_stations', 'u_depots_private_trans', 'u_heavy_trans'],
  "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى": ['western_follow_up', 'western_positions', 'western_admin', 'western_products', 'western_factories', 'western_stations', 'western_incoming_mail', 'western_outgoing_mail', 'western_instructions_circulars', 'western_forms', 'western_stationery', 'u_returns_private', 'u_tech_western'],
  "شعبة متابعة الحوضيات": ['tankers_follow_up', 'tankers_chat', 'tankers_corrections', 'tankers_incoming_mail', 'tankers_outgoing_mail', 'tankers_instructions_circulars', 'tankers_forms', 'tankers_stationery', 'u_tankers_baghdad', 'u_tankers_middle', 'u_tankers_ban', 'u_tankers_restrictions'],
  "شعبة متابعة النقل الأهلي": ['private_transport', 'private_transport_drivers', 'private_transport_reliability', 'private_transport_accreditation_stations', 'private_transport_ban_lift', 'private_transport_tanker_reports', 'private_transport_admin_communications', 'private_transport_incoming_mail', 'private_transport_outgoing_mail', 'private_transport_instructions_circulars', 'private_transport_forms', 'private_transport_stationery', 'u_loading_sites', 'u_admin', 'u_stats'],
};

const STAFF_EXPORT_FIELDS: XlsxField[] = [
  { name: 'name', label: 'اسم الموظف' },
  { name: 'jobTitle', label: 'العنوان الوظيفي' },
  { name: 'position', label: 'المنصب والملاحظات الرسمية' },
  { name: 'education', label: 'التحصيل الدراسي' },
  { name: 'department', label: 'الشعبة' },
  { name: 'unit', label: 'الوحدة' },
  { name: 'fingerprintNumber', label: 'رقم البصمة' },
  { name: 'overtimeHours', label: 'الاضافي الفعلي' },
  { name: 'vacationDays', label: 'ايام الاجازات', type: 'number' },
  { name: 'absenceDays', label: 'ايام الغياب', type: 'number' },
  { name: 'employmentType', label: 'نوع التعيين' },
  { name: 'accountStatus', label: 'حالة الحساب والصلاحيات' },
];

export default function StaffTable({ canEdit = true, canDelete = false }: { canEdit?: boolean, canDelete?: boolean }) {
  const router = useRouter();
  const { user, profile } = useAuth() as any;
  const isProgrammer = useMemo(() => isProgrammerRole(profile || user), [profile, user]);
  const canDeleteStaff = isProgrammer;
  const [firestoreUsers, setFirestoreUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingAll, setSyncingAll] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState<string>('all');
  const [filterActive, setFilterActive] = useState<string>('all'); // all, active, inactive
  
  // Modals
  const [showModal, setShowModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<any>(null);

  // Quick Dispatch Modal (إرسال دورة، علاوة وتغيير عنوان، تكليف بلجنة)
  const [dispatchStaff, setDispatchStaff] = useState<any | null>(null);
  const [dispatchType, setDispatchType] = useState<'courses' | 'bonuses_title' | 'committees'>('courses');
  const [dispatchTitle, setDispatchTitle] = useState('');
  const [dispatchDetails, setDispatchDetails] = useState('');
  const [dispatchOrderNumber, setDispatchOrderNumber] = useState('');
  const [dispatchRoleInCommittee, setDispatchRoleInCommittee] = useState('عضو');
  const [dispatchCommitteeType, setDispatchCommitteeType] = useState('دائمة');
  const [sendingDispatch, setSendingDispatch] = useState(false);
  const [dispatchAttachment, setDispatchAttachment] = useState<string | null>(null);
  const [dispatchAttachmentName, setDispatchAttachmentName] = useState<string>('');
  const [dispatchAttachmentType, setDispatchAttachmentType] = useState<'image' | 'pdf'>('image');
  const [dispatchUploading, setDispatchUploading] = useState(false);
  const dispatchFileInputRef = React.useRef<HTMLInputElement>(null);

  const handleDispatchScanner = async () => {
    globalShowAlert('جاري فحص اتصال السكنر بالحاسوب...', 'info');
    try {
      const pingCheck = await fetch('http://127.0.0.1:8000/ping', { signal: AbortSignal.timeout(2000) });
      if (!pingCheck.ok) throw new Error('Bridge offline');
    } catch {
      globalShowAlert('تعذر الاتصال بخدمة السكنر على الحاسوب (127.0.0.1:8000). يرجى التأكد من تشغيل السكنر على جهازك.', 'warning');
      return;
    }

    try {
      globalShowAlert('تم الاتصال بالسكنر! يرجى وضع الأمر الإداري وتأكيد السحب...', 'info');
      setDispatchUploading(true);
      const response = await fetch('http://127.0.0.1:8000/scan', { signal: AbortSignal.timeout(120000) });
      if (!response.ok) {
        const errJson = await response.json().catch(() => null);
        throw new Error(errJson?.error || 'فشل سحب المستند من الماسح الضوئي');
      }
      const data = await response.json();
      if (data && data.image) {
        const compressed = await compressDocumentScan(data.image);
        setDispatchAttachment(compressed);
        setDispatchAttachmentType('image');
        setDispatchAttachmentName(`أمر_إداري_${Date.now()}.jpg`);
        globalShowAlert('تم سحب الأمر الإداري من السكنر بنجاح!', 'success');
      }
    } catch (err: any) {
      console.error(err);
      globalShowAlert(err?.message || 'فشل سحب الأمر من السكنر', 'error');
    } finally {
      setDispatchUploading(false);
    }
  };

  const handleDispatchFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDispatchUploading(true);
    try {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      setDispatchAttachmentType(isPdf ? 'pdf' : 'image');
      setDispatchAttachmentName(file.name);
      const compressed = await compressDocumentScan(file);
      setDispatchAttachment(compressed);
      globalShowAlert('تم إرفاق الأمر الإداري بنجاح', 'success');
    } catch (err: any) {
      console.error(err);
      globalShowAlert('فشل إرفاق الملف: ' + (err?.message || ''), 'error');
    } finally {
      setDispatchUploading(false);
    }
  };

  // Form State for Add / Edit Staff
  const [formData, setFormData] = useState({
    name: '',
    jobTitle: '',
    position: '',
    education: '',
    department: '',
    unit: '',
    employmentType: 'ملاك',
    isActive: true,
    fingerprintNumber: '',
    overtimeHours: '',
    vacationDays: '',
    absenceDays: ''
  });

  // Listen to Firestore users_login collection live
  useEffect(() => {
    const q = query(collection(db, 'users_login'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setFirestoreUsers(data);
      setLoading(false);
    }, (err) => {
      console.warn("Firestore users_login warning:", err);
      setLoading(false);
    });

    return () => unsub();
  }, []);

  // Merge the 73 official roster members from STAFF_DATA with live firestoreUsers
  const mergedStaff = useMemo(() => {
    const list: any[] = [];
    const matchedFirestoreDocIds = new Set<string>();

    for (const official of STAFF_DATA) {
      const normOfficialName = normalizeText(official.name);
      const firstTwoOfficial = getFirstTwo(official.name);

      // Find in firestore
      const matched = firestoreUsers.find((fu: any) => {
        if (!fu) return false;
        if (fu.username === official.id) return true;
        const fuNormName = normalizeText(fu.name || fu.displayName);
        if (fuNormName === normOfficialName) return true;
        if (firstTwoOfficial && getFirstTwo(fu.name || fu.displayName) === firstTwoOfficial) return true;
        return false;
      });

      if (matched) {
        matchedFirestoreDocIds.add(matched.id);
        list.push({
          ...official,
          ...matched,
          firestoreDocId: matched.id,
          isOfficial: true,
          isLinked: true,
          // Preserve official metadata if firestore was blank
          jobTitle: matched.jobTitle || official.jobTitle,
          position: matched.position || official.position,
          education: matched.education || official.education,
          department: matched.department || official.department,
          unit: matched.unit || official.unit,
          isActive: matched.isActive !== false,
          employmentType: matched.employmentType || 'ملاك'
        });
      } else {
        list.push({
          ...official,
          id: official.id,
          firestoreDocId: null,
          isOfficial: true,
          isLinked: false,
          isActive: true,
          employmentType: 'ملاك',
          fingerprintNumber: '',
          overtimeHours: '',
          vacationDays: '',
          absenceDays: ''
        });
      }
    }

    // Include any additional users in firestoreUsers who belong strictly to Coordination Department (قسم التنسيق والمتابعة المركزي)
    for (const fu of firestoreUsers) {
      if (!matchedFirestoreDocIds.has(fu.id)) {
        // Exclude external entities, external account types, and non-coordination users
        const isExternal = fu.isExternalEntity === true || 
                           fu.accountType === 'external' || 
                           isExternalEntityUser(fu);
        const isCoord = !isExternal && (
          fu.accountType === 'internal' || 
          isCoordinationDepartment(fu.department || fu.workplace) || 
          isCoordinationStaff(fu)
        );

        if (isCoord) {
          list.push({
            ...fu,
            firestoreDocId: fu.id,
            isOfficial: false,
            isLinked: true,
            isActive: fu.isActive !== false
          });
        }
      }
    }

    return list;
  }, [firestoreUsers]);

  const departments = useMemo(() => {
    return Array.from(new Set(mergedStaff.map(s => s.department).filter(Boolean)));
  }, [mergedStaff]);

  const filteredData = useMemo(() => {
    return mergedStaff.filter(s => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q || 
        (s.name || '').toLowerCase().includes(q) || 
        (s.jobTitle || '').toLowerCase().includes(q) ||
        (s.position || '').toLowerCase().includes(q) ||
        (s.unit || '').toLowerCase().includes(q) ||
        (s.education || '').toLowerCase().includes(q);
      
      const matchesDept = selectedDept === 'all' || s.department === selectedDept;
      
      let matchesActive = true;
      if (filterActive === 'active') matchesActive = s.isActive !== false;
      if (filterActive === 'inactive') matchesActive = s.isActive === false;

      return matchesSearch && matchesDept && matchesActive;
    });
  }, [mergedStaff, searchQuery, selectedDept, filterActive]);

  const activeCount = useMemo(() => mergedStaff.filter(s => s.isActive !== false).length, [mergedStaff]);
  const linkedCount = useMemo(() => mergedStaff.filter(s => s.isLinked).length, [mergedStaff]);
  const officialRosterCount = useMemo(() => mergedStaff.filter(s => s.isOfficial).length, [mergedStaff]);

  // Sync / Seed all 73 official staff members to Firestore users_login in batch
  const handleSyncAllOfficialStaff = async () => {
    setSyncingAll(true);
    try {
      let created = 0;
      let updated = 0;

      for (const s of STAFF_DATA) {
        const normName = normalizeText(s.name);
        const firstTwo = getFirstTwo(s.name);

        const existing = firestoreUsers.find((fu: any) => {
          if (fu.username === s.id) return true;
          const fuNorm = normalizeText(fu.name || fu.displayName);
          return fuNorm === normName || (firstTwo && getFirstTwo(fu.name || fu.displayName) === firstTwo);
        });

        const defaultPerms = DEPT_DEFAULT_PERMISSIONS[s.department] || DEPT_DEFAULT_PERMISSIONS['الإدارة والحاسبة'] || [];

        if (existing) {
          // Update missing fields
          await setDoc(doc(db, 'users_login', existing.id), {
            name: s.name,
            jobTitle: existing.jobTitle || s.jobTitle,
            position: existing.position || s.position || '',
            education: existing.education || s.education,
            department: existing.department || s.department,
            unit: existing.unit || s.unit || '',
            employmentType: existing.employmentType || 'ملاك',
            isActive: existing.isActive !== false,
            updatedAt: serverTimestamp()
          }, { merge: true });
          updated++;
        } else {
          // Create document
          await addDoc(collection(db, 'users_login'), {
            name: s.name,
            username: s.id,
            jobTitle: s.jobTitle,
            position: s.position || '',
            education: s.education,
            department: s.department,
            unit: s.unit || '',
            employmentType: 'ملاك',
            isActive: true,
            role: s.role || 'employee',
            permissions: defaultPerms,
            createdAt: serverTimestamp()
          });
          created++;
        }
      }

      globalShowAlert(`تمت المزامنة بنجاح! أُضيف ${created} حساب جديد وحُدث ${updated} سجل رسمي.`, 'success');
    } catch (err: any) {
      console.error(err);
      globalShowAlert('حدث خطأ أثناء المزامنة: ' + (err?.message || ''), 'error');
    } finally {
      setSyncingAll(false);
    }
  };

  // Quick link single staff member
  const handleLinkSingleStaff = async (staffMember: any) => {
    try {
      const defaultPerms = DEPT_DEFAULT_PERMISSIONS[staffMember.department] || [];
      await addDoc(collection(db, 'users_login'), {
        name: staffMember.name,
        username: staffMember.id || `staff_${Date.now()}`,
        jobTitle: staffMember.jobTitle,
        position: staffMember.position || '',
        education: staffMember.education,
        department: staffMember.department,
        unit: staffMember.unit || '',
        employmentType: 'ملاك',
        isActive: true,
        role: staffMember.role || 'employee',
        permissions: defaultPerms,
        createdAt: serverTimestamp()
      });
      globalShowAlert(`تم إنشاء وربط حساب المنتسب "${staffMember.name}" بصلاحيات شعبته بنجاح!`, 'success');
    } catch (e: any) {
      globalShowAlert('فشل ربط الحساب: ' + (e?.message || ''), 'error');
    }
  };

  // Open Edit / Add Modal
  const handleOpenModal = (staffMember: any = null) => {
    if (staffMember) {
      setEditingStaff(staffMember);
      setFormData({
        name: staffMember.name || '',
        jobTitle: staffMember.jobTitle || '',
        position: staffMember.position || '',
        education: staffMember.education || '',
        department: staffMember.department || '',
        unit: staffMember.unit || '',
        employmentType: staffMember.employmentType || 'ملاك',
        isActive: staffMember.isActive !== false,
        fingerprintNumber: staffMember.fingerprintNumber || '',
        overtimeHours: staffMember.overtimeHours || '',
        vacationDays: staffMember.vacationDays || '',
        absenceDays: staffMember.absenceDays || ''
      });
    } else {
      setEditingStaff(null);
      setFormData({
        name: '', jobTitle: '', position: '', education: '', department: '', unit: '', employmentType: 'ملاك', isActive: true, fingerprintNumber: '', overtimeHours: '', vacationDays: '', absenceDays: ''
      });
    }
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingStaff && editingStaff.firestoreDocId) {
        await updateDoc(doc(db, 'users_login', editingStaff.firestoreDocId), formData);
        await logActivity(
          profile || user,
          'تعديل بيانات منتسب',
          `تم تعديل بيانات المنتسب (${formData.name}) - ${formData.jobTitle || ''} في ${formData.department || ''}`,
          { employeeId: editingStaff.firestoreDocId, employeeName: formData.name, department: formData.department }
        );
      } else {
        const defaultPerms = DEPT_DEFAULT_PERMISSIONS[formData.department] || [];
        const docRef = await addDoc(collection(db, 'users_login'), {
          ...formData,
          accountType: 'internal',
          role: 'employee',
          permissions: defaultPerms,
          createdAt: serverTimestamp()
        });
        await logActivity(
          profile || user,
          'إضافة منتسب للملاك',
          `تمت إضافة منتسب جديد للملاك (${formData.name}) - ${formData.jobTitle || ''} في ${formData.department || ''}`,
          { employeeId: docRef.id, employeeName: formData.name, department: formData.department }
        );
      }
      globalShowAlert('تم حفظ بيانات المنتسب بنجاح', 'success');
      setShowModal(false);
    } catch (err: any) {
      globalShowAlert('حدث خطأ أثناء الحفظ: ' + (err?.message || ''), 'error');
    }
  };

  const handleDelete = (member: any) => {
    if (!isProgrammer) {
      globalShowAlert('عذراً، صلاحية حذف سجلات الموظفين محصورة حصراً بالمبرمج', 'error');
      return;
    }
    if (!member.firestoreDocId) {
      globalShowAlert('هذا السجل هو أصل رسمي ضمن الوثيقة المعتمدة ولم يُحفظ كحساب مخصص بعد', 'warning');
      return;
    }
    globalShowConfirm(`هل أنت متأكد من حذف سجل "${member.name}" نهائياً من النظام؟\n(هذه الصلاحية خاصة بالمبرمج فقط)`, async () => {
      await deleteDoc(doc(db, 'users_login', member.firestoreDocId));
      await logActivity(
        profile || user,
        'حذف منتسب من الملاك',
        `قام المبرمج بحذف سجل المنتسب (${member.name}) نهائياً من سجل الملاك والنظام`,
        { employeeId: member.firestoreDocId, employeeName: member.name }
      );
      globalShowAlert('تم الحذف بنجاح', 'success');
    });
  };

  // Quick Dispatch (Send Course / Bonus & Title Change / Committee)
  const handleOpenDispatch = (member: any, defaultAction: 'courses' | 'bonuses_title' | 'committees' = 'courses') => {
    setDispatchStaff(member);
    setDispatchType(defaultAction);
    setDispatchTitle('');
    setDispatchDetails('');
    setDispatchOrderNumber('');
    setDispatchRoleInCommittee('عضو');
    setDispatchCommitteeType('دائمة');
    setDispatchAttachment(null);
    setDispatchAttachmentName('');
  };

  const handleSubmitDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchStaff) return;
    if (!dispatchTitle.trim()) {
      globalShowAlert('يرجى كتابة عنوان الأمر / الدورة / العلاوة', 'warning');
      return;
    }

    setSendingDispatch(true);
    try {
      if (dispatchType === 'committees') {
        // Add to department_staff_committees
        await addDoc(collection(db, 'department_staff_committees'), {
          employeeName: dispatchStaff.name,
          employeeId: dispatchStaff.firestoreDocId || dispatchStaff.id,
          employeeUsername: dispatchStaff.id || dispatchStaff.username || '',
          department: dispatchStaff.department,
          jobTitle: dispatchStaff.jobTitle || '',
          committeeName: dispatchTitle.trim(),
          roleInCommittee: dispatchRoleInCommittee,
          orderNumber: dispatchOrderNumber.trim(),
          orderDate: new Date().toISOString().split('T')[0],
          committeeType: dispatchCommitteeType,
          status: 'مستمرة',
          notes: dispatchDetails.trim(),
          nominatedBy: 'وحدة تقييم الأداء',
          nominationStatus: 'مكلف ومسجل رسمياً',
          attachment: dispatchAttachment || null,
          attachmentName: dispatchAttachmentName || '',
          attachmentType: dispatchAttachmentType,
          createdAt: serverTimestamp()
        });
        await logActivity(
          profile || user,
          'تكليف بلجنة بالملف الشخصي',
          `تم تكليف المنتسب (${dispatchStaff.name}) باللجنة (${dispatchTitle.trim()}) برقم أمر ${dispatchOrderNumber.trim() || '-'} وإرسالها لملفه الشخصي`,
          { employeeName: dispatchStaff.name, committeeName: dispatchTitle.trim() }
        );
        globalShowAlert(`تم تكليف المنتسب "${dispatchStaff.name}" باللجنة وإرسالها لملفه الشخصي بنجاح!`, 'success');
      } else {
        // Add to central_employee_records (courses or bonuses_title)
        const allTargets = Array.from(new Set([
          dispatchStaff.firestoreDocId,
          dispatchStaff.id,
          dispatchStaff.username,
          dispatchStaff.name
        ].filter(Boolean) as string[]));

        await addDoc(collection(db, 'central_employee_records'), {
          type: dispatchType,
          title: dispatchTitle.trim(),
          details: dispatchDetails.trim(),
          orderNumber: dispatchOrderNumber.trim(),
          targetEmployees: allTargets,
          targetEmployeeNames: [dispatchStaff.name],
          addedBy: 'وحدة الجودة وتقييم الأداء المؤسسي',
          attachment: dispatchAttachment || null,
          attachmentName: dispatchAttachmentName || '',
          attachmentType: dispatchAttachmentType,
          timestamp: serverTimestamp()
        });
        const typeLabel = dispatchType === 'courses' ? 'الدورة التدريبية' : 'العلاوة وتغيير العنوان';
        await logActivity(
          profile || user,
          dispatchType === 'courses' ? 'إرسال دورة للملف الشخصي' : 'إرسال علاوة وترقية للملف الشخصي',
          `تم إرسال ${typeLabel} (${dispatchTitle.trim()}) للمنتسب (${dispatchStaff.name}) لملفه الشخصي`,
          { employeeName: dispatchStaff.name, title: dispatchTitle.trim(), type: dispatchType }
        );
        globalShowAlert(`تم إرسال ${typeLabel} للمنتسب "${dispatchStaff.name}" وإيداعها في ملفه الشخصي بنجاح!`, 'success');
      }

      setDispatchStaff(null);
      setDispatchAttachment(null);
      setDispatchAttachmentName('');
    } catch (err: any) {
      console.error(err);
      globalShowAlert('فشل الإرسال: ' + (err?.message || ''), 'error');
    } finally {
      setSendingDispatch(false);
    }
  };

  // Export Table to Excel
  const handleExportExcel = async () => {
    if (filteredData.length === 0) {
      globalShowAlert('لا توجد بيانات لتصديرها', 'warning');
      return;
    }
    const exportRows = filteredData.map(s => ({
      ...s,
      statusLabel: s.isActive === false ? 'مطفأ (منسب/إجازة)' : 'مفعل ومستمر',
      accountStatus: s.isLinked ? `مرتبط بالحساب (${s.role || 'موظف'})` : 'غير مرتبط بحساب'
    }));

    await exportReportXlsx({
      fileName: `جدول_ملاك_ومنتسبي_قسم_التنسيق_والمتابعة_${new Date().toISOString().split('T')[0]}`,
      title: 'قسم التنسيق والمتابعة المركزي - جدول ملاك ومنتسبي القسم الرسمي (73 منتسب)',
      meta: `تاريخ التصدير: ${new Date().toLocaleDateString('ar-IQ')} | إجمالي الكادر: ${filteredData.length} موظف`,
      fields: STAFF_EXPORT_FIELDS,
      rows: exportRows
    });
  };

  if (loading) {
    return (
      <div className="p-12 text-center text-slate-500 font-bold flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
        <span>جاري تحميل جدول ملاك ومنتسبي القسم والتحقق من حسابات الصلاحيات...</span>
      </div>
    );
  }

  return (
    <div className="w-full bg-slate-50/50 dark:bg-slate-900/50 rounded-[2rem] border border-slate-200 dark:border-slate-800 p-6 sm:p-8" dir="rtl">
      
      {/* ── البطاقات الإحصائية العلوية ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <Briefcase className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-400">الملاك الرسمي للقسم</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white">{mergedStaff.length} موظف</div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <UserCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-400">العدد الفعلي المستمر</div>
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{activeCount}</div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-600 dark:text-sky-400">
            <Key className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-400">الحسابات المرتبطة بالصلاحيات</div>
            <div className="text-2xl font-black text-sky-600 dark:text-sky-400">{linkedCount} / {mergedStaff.length}</div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
            <UserX className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-400">المنسبين والمجازين</div>
            <div className="text-2xl font-black text-amber-600 dark:text-amber-400">{mergedStaff.length - activeCount}</div>
          </div>
        </div>
      </div>

      {/* ── شريط الأدوات والبحث وأزرار الإجراءات ── */}
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4 mb-6">
        <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="ابحث بالاسم، العنوان الوظيفي، المنصب، أو الشعبة..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl pr-12 pl-4 py-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 shadow-sm"
            />
          </div>

          <div className="relative">
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 shadow-sm pr-10"
            >
              <option value="all">🏢 جميع تشكيلات وشعب القسم ({mergedStaff.length})</option>
              {departments.map((dept: any) => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
            <ChevronDown className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={filterActive}
              onChange={(e) => setFilterActive(e.target.value)}
              className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 shadow-sm pr-10"
            >
              <option value="all">الحالة: الكل ({mergedStaff.length})</option>
              <option value="active">المستمرون بالعمل ({activeCount})</option>
              <option value="inactive">المجازون والمنسبون ({mergedStaff.length - activeCount})</option>
            </select>
            <ChevronDown className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
          </div>
        </div>

        {/* أزرار الإجراءات الجماعية */}
        <div className="flex items-center gap-2 w-full lg:w-auto flex-wrap">

          <button
            type="button"
            onClick={handleExportExcel}
            className="flex-1 lg:flex-initial px-4 py-3 bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs sm:text-sm rounded-2xl shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 transition-all"
            title="تصدير جدول الملاك بالكامل إلى ملف إكسل منسق"
          >
            <Download className="w-4 h-4" />
            <span>تصدير إكسل</span>
          </button>

          {canEdit && (
            <button 
              onClick={() => handleOpenModal()} 
              className="flex-1 lg:flex-initial px-5 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs sm:text-sm rounded-2xl shadow-lg shadow-indigo-500/30 flex items-center justify-center gap-2 transition-all"
            >
              <Plus className="w-4 h-4" /> إضافة منتسب جديد
            </button>
          )}
        </div>
      </div>

      {/* ── جدول عرض أسماء وملاك ومنتسبي القسم ── */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-100 dark:bg-slate-900/80 text-indigo-900 dark:text-indigo-300">
              <tr>
                <th className="p-4 font-black w-12 text-center">ت</th>
                <th className="p-4 font-black">اسم الموظف</th>
                <th className="p-4 font-black">العنوان الوظيفي</th>
                <th className="p-4 font-black">المنصب / الملاحظات الرسمية</th>
                <th className="p-4 font-black">التحصيل الدراسي</th>
                <th className="p-4 font-black">مكان العمل (الشعبة / الوحدة)</th>
                <th className="p-4 font-black text-center">حساب النظام والصلاحيات</th>
                <th className="p-4 font-black text-center">رقم البصمة</th>
                <th className="p-4 font-black text-center">إجراءات المتابعة والتكليف</th>
                {canEdit && <th className="p-4 font-black text-center w-24">تعديل</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700/50 text-slate-700 dark:text-slate-300 font-bold">
              {filteredData.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 10 : 9} className="p-10 text-center text-slate-500">
                    لا توجد نتائج مطابقة لبحثك.
                  </td>
                </tr>
              ) : (
                filteredData.map((staffMember, idx) => (
                  <tr 
                    key={staffMember.firestoreDocId || staffMember.id || idx} 
                    className={`hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors ${staffMember.isActive === false ? 'opacity-60 bg-amber-50/20' : ''}`}
                  >
                    <td className="p-4 text-center text-slate-400 font-bold">{idx + 1}</td>
                    
                    {/* اسم الموظف */}
                    <td className="p-4">
                      <div className="font-black text-slate-900 dark:text-white text-base flex items-center gap-2">
                        {staffMember.isActive === false && (
                          <span title="إجازة / منسب"><UserX className="w-4 h-4 text-amber-500" /></span>
                        )}
                        <span>{staffMember.name}</span>
                        {staffMember.isOfficial && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                            ملاك رسمي
                          </span>
                        )}
                      </div>
                    </td>

                    {/* العنوان الوظيفي */}
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <Briefcase className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="font-bold text-slate-800 dark:text-slate-200">{staffMember.jobTitle || '—'}</span>
                      </div>
                    </td>

                    {/* المنصب الحالي / الملاحظات الرسمية */}
                    <td className="p-4">
                      {staffMember.position ? (
                        <span className={`inline-block px-3 py-1 rounded-lg text-xs font-black border leading-relaxed ${
                          staffMember.position.includes('مسؤول') || staffMember.position.includes('مدير')
                            ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/30'
                            : staffMember.position.includes('منسب') || staffMember.position.includes('اجازة') || staffMember.position.includes('إجازة')
                            ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200 border-slate-200 dark:border-slate-600'
                        }`}>
                          {staffMember.position}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    {/* التحصيل الدراسي */}
                    <td className="p-4">
                      <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold">
                        <GraduationCap className="w-4 h-4 shrink-0" />
                        <span>{staffMember.education || '—'}</span>
                      </div>
                    </td>

                    {/* مكان العمل */}
                    <td className="p-4">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-slate-900 dark:text-slate-100 font-black">{staffMember.department}</span>
                        {staffMember.unit && <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">{staffMember.unit}</span>}
                      </div>
                    </td>

                    {/* حساب النظام والصلاحيات والربط */}
                    <td className="p-4 text-center">
                      {staffMember.isLinked ? (
                        <div className="inline-flex flex-col items-center gap-1">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                            <Key className="w-3.5 h-3.5 text-emerald-500" />
                            <span>حساب مفعل</span>
                          </span>
                          <Link
                            href={`/users?search=${encodeURIComponent(staffMember.name)}`}
                            target="_blank"
                            className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5"
                          >
                            <span>الصلاحيات</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </div>
                      ) : (
                        <div className="inline-flex flex-col items-center gap-1">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                            غير مرتبط
                          </span>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => handleLinkSingleStaff(staffMember)}
                              className="text-[11px] font-black text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3" />
                              <span>ربط بحساب</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>

                    {/* رقم البصمة */}
                    <td className="p-4 text-center">
                      <span className="font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
                        {staffMember.fingerprintNumber || '—'}
                      </span>
                    </td>

                    {/* إرسال التكليفات والدورات والعلاوات */}
                    <td className="p-4 text-center">
                      <div className="flex items-center justify-center gap-1.5 flex-wrap">
                        {/* إرسال دورة */}
                        <button
                          type="button"
                          onClick={() => handleOpenDispatch(staffMember, 'courses')}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-500/10 dark:hover:bg-indigo-500/20 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 text-xs font-black transition-all flex items-center gap-1"
                          title="إرسال دورة تدريبية للمنتسب"
                        >
                          <GraduationCap className="w-3.5 h-3.5" />
                          <span>دورة</span>
                        </button>

                        {/* إرسال علاوة وتغيير عنوان */}
                        <button
                          type="button"
                          onClick={() => handleOpenDispatch(staffMember, 'bonuses_title')}
                          className="px-2.5 py-1 rounded-lg bg-pink-50 hover:bg-pink-100 text-pink-700 dark:bg-pink-500/10 dark:hover:bg-pink-500/20 dark:text-pink-300 border border-pink-200 dark:border-pink-500/30 text-xs font-black transition-all flex items-center gap-1"
                          title="إرسال علاوة أو تغيير عنوان وظيفي"
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span>علاوة</span>
                        </button>

                        {/* تكليف بلجنة */}
                        <button
                          type="button"
                          onClick={() => handleOpenDispatch(staffMember, 'committees')}
                          className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-700 dark:bg-teal-500/10 dark:hover:bg-teal-500/20 dark:text-teal-300 border border-teal-200 dark:border-teal-500/30 text-xs font-black transition-all flex items-center gap-1"
                          title="تكليف بلجنة خاصة بالقسم"
                        >
                          <Briefcase className="w-3.5 h-3.5" />
                          <span>لجنة</span>
                        </button>

                        {/* الملف الشخصي للموظف */}
                        <Link
                          href={`/employee-profile?id=${staffMember.firestoreDocId || staffMember.id}`}
                          target="_blank"
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
                          title="عرض الملف الشخصي للموظف"
                        >
                          <User className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </td>

                    {/* إجراءات التعديل والحذف */}
                    {canEdit && (
                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button 
                            onClick={() => handleOpenModal(staffMember)} 
                            className="p-2 bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/30 rounded-lg transition-colors"
                            title="تعديل بيانات المنتسب"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          {canDeleteStaff && staffMember.firestoreDocId && (
                            <button 
                              onClick={() => handleDelete(staffMember)} 
                              className="p-2 bg-slate-100 dark:bg-slate-800 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/30 rounded-lg transition-colors"
                              title="حذف المنتسب (صلاحية المبرمج فقط)"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      
      {/* ── ملخص العدادات السفلية ── */}
      <div className="mt-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-sm font-bold text-slate-500 bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
        <div className="flex gap-6 flex-wrap">
          <div>إجمالي العدد المسجل: <span className="text-slate-800 dark:text-white text-base font-black">{mergedStaff.length} موظف</span></div>
          <div className="text-emerald-600 dark:text-emerald-400">العدد الفعلي المستمر: <span className="text-base font-black">{activeCount}</span></div>
          <div className="text-sky-600 dark:text-sky-400">الحسابات المربوطة: <span className="text-base font-black">{linkedCount}</span></div>
        </div>
        <div className="text-xs text-slate-400">
          معتمد وفق سجلات الملاك الرسمية الصادرة عن قسم التنسيق والمتابعة المركزي
        </div>
      </div>

      {/* ── MODAL 1: ADD / EDIT STAFF MEMBER ── */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 w-full max-w-2xl border border-slate-200 dark:border-slate-800 shadow-2xl">
            <h3 className="text-xl font-black text-slate-800 dark:text-white mb-6 border-b border-slate-200 dark:border-slate-800 pb-4">
              {editingStaff ? 'تعديل بيانات المنتسب' : 'إضافة منتسب جديد للملاك'}
            </h3>
            <form onSubmit={handleSave} className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-500 font-bold mb-1">الاسم الكامل *</label>
                  <input 
                    required 
                    type="text" 
                    value={formData.name} 
                    onChange={e => setFormData({...formData, name: e.target.value})} 
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" 
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">العنوان الوظيفي</label>
                  <input 
                    type="text" 
                    value={formData.jobTitle} 
                    onChange={e => setFormData({...formData, jobTitle: e.target.value})} 
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" 
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">المنصب / الملاحظات الرسمية</label>
                  <input 
                    type="text" 
                    value={formData.position} 
                    onChange={e => setFormData({...formData, position: e.target.value})} 
                    placeholder="مثال: مسؤول شعبة، منسب إلى كركوك، إجازة أمومة..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" 
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">التحصيل الدراسي</label>
                  <input 
                    type="text" 
                    value={formData.education} 
                    onChange={e => setFormData({...formData, education: e.target.value})} 
                    placeholder="مثال: بكالوريوس، ماجستير، دبلوم..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" 
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">الشعبة الرسمية *</label>
                  <input 
                    required
                    type="text" 
                    value={formData.department} 
                    onChange={e => setFormData({...formData, department: e.target.value})} 
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" 
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">الوحدة (اختياري)</label>
                  <input 
                    type="text" 
                    value={formData.unit} 
                    onChange={e => setFormData({...formData, unit: e.target.value})} 
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" 
                  />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">نوع التعيين</label>
                  <select 
                    value={formData.employmentType} 
                    onChange={e => setFormData({...formData, employmentType: e.target.value})} 
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500"
                  >
                    <option value="ملاك">ملاك دائم</option>
                    <option value="عقد">عقد وزاري</option>
                    <option value="منسب">منسب للقسم</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">رقم البصمة</label>
                  <input 
                    type="text" 
                    value={formData.fingerprintNumber} 
                    onChange={e => setFormData({...formData, fingerprintNumber: e.target.value})} 
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" 
                  />
                </div>
              </div>

              <div className="mt-4 p-4 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
                    {formData.isActive ? <UserCheck className="w-4 h-4 text-emerald-500"/> : <UserX className="w-4 h-4 text-amber-500"/>}
                    حالة المنتسب في القسم
                  </h4>
                  <p className="text-xs text-slate-500 mt-1">عند الإطفاء، لن يتم احتسابه ضمن الكادر الفعلي المباشر (يستخدم للإجازات الطويلة، الانتداب، والنقل).</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" checked={formData.isActive} onChange={(e) => setFormData({...formData, isActive: e.target.checked})} />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-emerald-500"></div>
                </label>
              </div>

              <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setShowModal(false)} className="px-6 py-2 rounded-xl font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                  إلغاء
                </button>
                <button type="submit" className="px-6 py-2 rounded-xl font-black bg-indigo-600 text-white hover:bg-indigo-500 transition-colors shadow-lg shadow-indigo-500/20">
                  حفظ البيانات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: QUICK DISPATCH TO EMPLOYEE PROFILE (دورة / علاوة وتغيير عنوان / تكليف بلجنة) ── */}
      {dispatchStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 w-full max-w-xl border border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Send className="w-5 h-5 text-indigo-500" />
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  إرسال تكليف / إيداع بملف المنتسب: {dispatchStaff.name}
                </h3>
              </div>
              <button 
                type="button" 
                onClick={() => setDispatchStaff(null)} 
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitDispatch} className="space-y-4 mt-4 text-sm">
              {/* Type Switcher */}
              <div>
                <label className="block text-xs font-black text-slate-500 mb-2">نوع الإجراء المرسل للمنتسب:</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setDispatchType('courses')}
                    className={`py-2 px-3 rounded-xl text-xs font-black border transition-all flex items-center justify-center gap-1.5 ${
                      dispatchType === 'courses' 
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-600/20' 
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <GraduationCap className="w-4 h-4" />
                    <span>دورة تدريبية</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDispatchType('bonuses_title')}
                    className={`py-2 px-3 rounded-xl text-xs font-black border transition-all flex items-center justify-center gap-1.5 ${
                      dispatchType === 'bonuses_title' 
                        ? 'bg-pink-600 text-white border-pink-600 shadow-md shadow-pink-600/20' 
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Award className="w-4 h-4" />
                    <span>علاوة / تغيير عنوان</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDispatchType('committees')}
                    className={`py-2 px-3 rounded-xl text-xs font-black border transition-all flex items-center justify-center gap-1.5 ${
                      dispatchType === 'committees' 
                        ? 'bg-teal-600 text-white border-teal-600 shadow-md shadow-teal-600/20' 
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Briefcase className="w-4 h-4" />
                    <span>تكليف بلجنة</span>
                  </button>
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                  {dispatchType === 'courses' ? 'اسم الدورة التدريبية *' : dispatchType === 'bonuses_title' ? 'عنوان العلاوة / الترفيع / تغيير العنوان *' : 'اسم اللجنة المكلف بها *'}
                </label>
                <input
                  required
                  type="text"
                  value={dispatchTitle}
                  onChange={e => setDispatchTitle(e.target.value)}
                  placeholder={dispatchType === 'courses' ? 'مثال: دورة التحليل الإحصائي SPSS المتقدم' : dispatchType === 'bonuses_title' ? 'مثال: علاوة سنوية وترفيع إلى الدرجة الرابعة' : 'مثال: لجنة تدقيق مواقف المنتجات النفطية'}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Committee specific fields */}
              {dispatchType === 'committees' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">صفة الموظف باللجنة</label>
                    <select
                      value={dispatchRoleInCommittee}
                      onChange={e => setDispatchRoleInCommittee(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 font-bold focus:outline-none focus:border-indigo-500"
                    >
                      <option value="رئيس لجنة">رئيس لجنة</option>
                      <option value="عضو">عضو لجنة</option>
                      <option value="مقرر">مقرر لجنة</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">نوع اللجنة</label>
                    <select
                      value={dispatchCommitteeType}
                      onChange={e => setDispatchCommitteeType(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 font-bold focus:outline-none focus:border-indigo-500"
                    >
                      <option value="دائمة">لجنة دائمة</option>
                      <option value="مؤقتة">لجنة مؤقتة</option>
                      <option value="تحقيقية">لجنة تحقيقية</option>
                      <option value="فنية">لجنة فنية</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Order Number */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">رقم الأمر الإداري / المرجع (اختياري)</label>
                <input
                  type="text"
                  value={dispatchOrderNumber}
                  onChange={e => setDispatchOrderNumber(e.target.value)}
                  placeholder="مثال: أ.د/142 في 2026/03/15"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Details */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">تفاصيل وملاحظات التكليف</label>
                <textarea
                  rows={3}
                  value={dispatchDetails}
                  onChange={e => setDispatchDetails(e.target.value)}
                  placeholder="اكتب التوجيهات أو الملاحظات التي ستظهر للمنتسب في ملفه الشخصي..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              {/* Attachment & Scanner */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1">
                  الأمر الإداري / الوثيقة الرسمية المرفقة (سكنر)
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleDispatchScanner}
                    disabled={dispatchUploading}
                    className="flex-1 py-2 px-3 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/60 dark:text-indigo-300 rounded-xl font-bold text-xs flex justify-center items-center gap-1.5 border border-indigo-200 dark:border-indigo-800 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-indigo-500" />
                    <span>سحب الأمر من السكنر</span>
                  </button>
                  <input 
                    type="file" 
                    ref={dispatchFileInputRef} 
                    onChange={handleDispatchFileUpload} 
                    accept="image/*,.pdf" 
                    className="hidden" 
                  />
                  <button
                    type="button"
                    onClick={() => dispatchFileInputRef.current?.click()}
                    disabled={dispatchUploading}
                    className="flex-1 py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs flex justify-center items-center gap-1.5 border border-slate-200 dark:border-slate-700 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-slate-500" />
                    <span>إرفاق ملف يدوياً</span>
                  </button>
                </div>
                {dispatchAttachment && (
                  <div className="mt-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 font-bold flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 text-emerald-500" />
                      <span>تم إرفاق الأمر الإداري ({dispatchAttachmentName || 'وثيقة رسمية'})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setDispatchAttachment(null); setDispatchAttachmentName(''); }}
                      className="text-rose-500 hover:text-rose-600 text-xs font-bold"
                    >
                      إلغاء
                    </button>
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-800 dark:text-indigo-300 font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-indigo-500" />
                <span>
                  سيتم حفظ السجل وإرساله فوراً للملف الشخصي للمنتسب ({dispatchStaff.name}) ليتمكن من الاطلاع عليه والعمل بموجبه.
                </span>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDispatchStaff(null)}
                  className="px-5 py-2 rounded-xl font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={sendingDispatch}
                  className="px-6 py-2 rounded-xl font-black bg-indigo-600 text-white hover:bg-indigo-500 transition-colors shadow-lg shadow-indigo-500/20 disabled:opacity-50 flex items-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  <span>{sendingDispatch ? 'جاري الإرسال...' : 'إرسال لملف الموظف الشخصي'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
