"use client";

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { db } from '@/lib/firebase';
import { 
  collection, query, orderBy, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, getDocs, writeBatch 
} from 'firebase/firestore';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import { STAFF_DATA } from '@/lib/staffData';
import { readStaffCache, buildQualityStaffRoster, isStaffActive } from '@/lib/qualityRoster';
import * as XLSX from 'xlsx';
import { exportReportXlsx, exportBlankExcelTemplate, type XlsxField } from '@/lib/xlsxReports';
import { compressDocumentScan } from '@/lib/imageCompression';
import DocumentZoomViewer from '@/components/DocumentZoomViewer';
import { logActivity } from '@/lib/activityLog';
import { 
  Users, UserCheck, Plus, Trash2, Edit, Search, FileDown, Upload, Download, 
  Award, Briefcase, Calendar, FileText, CheckCircle2, AlertCircle, Building2,
  Layers, ChevronDown, ChevronUp, Filter, Sparkles, X, ShieldAlert,
  Printer, Eye, Paperclip, RefreshCw
} from 'lucide-react';

export interface CommitteeRecord {
  id?: string;
  employeeName: string;
  employeeId?: string;
  department: string;
  jobTitle?: string;
  committeeName: string;
  roleInCommittee: 'رئيس لجنة' | 'عضو' | 'مقرر' | string;
  orderNumber: string;
  orderDate: string;
  committeeType: 'دائمة' | 'مؤقتة' | 'تحقيقية' | 'فنية' | 'تدقيقية' | string;
  status: 'مستمرة' | 'منجزة' | 'ملغاة' | string;
  notes?: string;
  nominatedBy?: string;
  nominationStatus?: string;
  attachment?: string | null;
  attachmentName?: string;
  attachmentType?: 'image' | 'pdf';
  createdAt?: any;
}

const COMMITTEE_FIELDS: XlsxField[] = [
  { name: 'employeeName', label: 'اسم الموظف', aliases: ['الموظف', 'الاسم'] },
  { name: 'department', label: 'الشعبة / التشكيل', aliases: ['الشعبة', 'التشكيل', 'القسم'] },
  { name: 'jobTitle', label: 'العنوان الوظيفي', aliases: ['العنوان', 'الوظيفة'] },
  { name: 'committeeName', label: 'اسم اللجنة المكلف بها', aliases: ['اسم اللجنة', 'اللجنة'] },
  { name: 'roleInCommittee', label: 'صفة الموظف في اللجنة', aliases: ['الصفة', 'الدور'] },
  { name: 'nominatedBy', label: 'جهة الترشيح والتكليف', aliases: ['جهة الترشيح', 'الترشيح', 'رشحه'] },
  { name: 'committeeType', label: 'نوع اللجنة', aliases: ['النوع'] },
  { name: 'orderNumber', label: 'رقم الأمر الإداري', aliases: ['الأمر الإداري', 'رقم الأمر'] },
  { name: 'orderDate', label: 'تاريخ الأمر الإداري', aliases: ['تاريخ الأمر', 'التاريخ'] },
  { name: 'status', label: 'حالة اللجنة', aliases: ['الحالة'] },
  { name: 'notes', label: 'الملاحظات', aliases: ['ملاحظات'] },
];

export default function DepartmentStaffCommitteesTab({ dbUser, user }: { dbUser?: any, user?: any }) {
  const [records, setRecords] = useState<CommitteeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [selectedRole, setSelectedRole] = useState('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'grouped'>('grouped');

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<CommitteeRecord | null>(null);
  const [formData, setFormData] = useState<Partial<CommitteeRecord>>({
    employeeName: '',
    department: 'شعبة الادارة والحاسبة',
    jobTitle: '',
    committeeName: '',
    roleInCommittee: 'عضو',
    orderNumber: '',
    orderDate: new Date().toISOString().split('T')[0],
    committeeType: 'دائمة',
    status: 'مستمرة',
    notes: '',
    nominatedBy: 'مدير القسم',
    nominationStatus: 'مرشح من قبل مدير القسم'
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const orderFileInputRef = useRef<HTMLInputElement>(null);

  // Attachment & Scanner States
  const [attachment, setAttachment] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState<string>('');
  const [attachmentType, setAttachmentType] = useState<'image' | 'pdf'>('image');
  const [scannerLoading, setScannerLoading] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [previewAttachmentUrl, setPreviewAttachmentUrl] = useState<{ url: string; name: string } | null>(null);

  // Firestore Live Listener
  useEffect(() => {
    const q = query(collection(db, 'department_staff_committees'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() } as CommitteeRecord));
      setRecords(data);
      setLoading(false);
    }, (err) => {
      console.error("Firestore error:", err);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  // Filtered Records
  const filteredRecords = useMemo(() => {
    return records.filter(r => {
      const matchesSearch = 
        (r.employeeName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (r.committeeName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (r.orderNumber || '').includes(searchTerm) ||
        (r.notes || '').toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesDept = selectedDept === 'ALL' || r.department === selectedDept;
      const matchesRole = selectedRole === 'ALL' || r.roleInCommittee === selectedRole;

      return matchesSearch && matchesDept && matchesRole;
    });
  }, [records, searchTerm, selectedDept, selectedRole]);

  // Grouped by Employee
  const employeeGroups = useMemo(() => {
    const map = new Map<string, { employeeName: string; department: string; jobTitle: string; committees: CommitteeRecord[] }>();

    filteredRecords.forEach(r => {
      const key = (r.employeeName || 'غير محدد').trim();
      if (!map.has(key)) {
        map.set(key, {
          employeeName: key,
          department: r.department || '',
          jobTitle: r.jobTitle || '',
          committees: []
        });
      }
      map.get(key)!.committees.push(r);
    });

    return Array.from(map.values()).sort((a, b) => b.committees.length - a.committees.length);
  }, [filteredRecords]);

  // Statistics
  const stats = useMemo(() => {
    const totalAssignments = records.length;
    const uniqueEmployeesCount = new Set(records.map(r => (r.employeeName || '').trim())).size;
    const permanentCount = records.filter(r => r.committeeType === 'دائمة').length;
    const temporaryCount = records.filter(r => r.committeeType === 'مؤقتة').length;
    const activeCount = records.filter(r => r.status === 'مستمرة').length;

    // Top burdened employee
    let topEmp = { name: 'لا يوجد', count: 0 };
    const countMap: Record<string, number> = {};
    records.forEach(r => {
      const n = (r.employeeName || '').trim();
      if (n) {
        countMap[n] = (countMap[n] || 0) + 1;
        if (countMap[n] > topEmp.count) {
          topEmp = { name: n, count: countMap[n] };
        }
      }
    });

    return { totalAssignments, uniqueEmployeesCount, permanentCount, temporaryCount, activeCount, topEmp };
  }, [records]);

  // Active staff from canonical roster cache
  const activeStaffList = useMemo(() => {
    const cached = readStaffCache();
    if (cached && cached.length > 0) {
      const canonical = buildQualityStaffRoster(cached);
      const filtered = canonical.filter(s => isStaffActive(s) && s.employmentStatus === 'مستمر');
      if (filtered.length > 0) return [...filtered].sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    }
    return [...STAFF_DATA].sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  }, []);

  // Department list for filters
  const departmentsList = useMemo(() => {
    const set = new Set<string>();
    activeStaffList.forEach(s => { if (s.department) set.add(s.department); });
    records.forEach(r => { if (r.department) set.add(r.department); });
    return Array.from(set);
  }, [records, activeStaffList]);

  // Scanner Integration
  const handleScanDocument = async () => {
    try {
      const pingCheck = await fetch('http://127.0.0.1:8000/ping', { signal: AbortSignal.timeout(2000) });
      if (!pingCheck.ok) throw new Error('Bridge offline');
    } catch {
      globalShowAlert('تعذر الاتصال بخدمة السكنر على الحاسوب (127.0.0.1:8000). يرجى التأكد من تشغيل ملف (تشغيل_السكنر_فوري.bat) في جهازك.', 'warning');
      return;
    }

    try {
      globalShowAlert('تم الاتصال بالسكنر! يرجى وضع الأمر الإداري في السكنر والانتظار...', 'info');
      setScannerLoading(true);
      const response = await fetch('http://127.0.0.1:8000/scan', { signal: AbortSignal.timeout(120000) });
      if (!response.ok) {
        const errJson = await response.json().catch(() => null);
        throw new Error(errJson?.error || 'فشل سحب المستند من الماسح الضوئي');
      }
      const data = await response.json();
      if (data && data.image) {
        const compressed = await compressDocumentScan(data.image);
        setAttachment(compressed);
        setAttachmentType('image');
        setAttachmentName(`أمر_إداري_لجنة_${Date.now()}.jpg`);
        globalShowAlert('تم سحب الأمر الإداري للجنة من السكنر وضغطه بنجاح!', 'success');
      }
    } catch (err: any) {
      console.error(err);
      globalShowAlert(err?.message || 'فشل سحب المستند من السكنر', 'error');
    } finally {
      setScannerLoading(false);
    }
  };

  const handleOrderFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      globalShowAlert('حجم الملف كبير جداً، يرجى اختيار ملف أقل من 10 ميغابايت', 'warning');
      return;
    }
    setUploadingAttachment(true);
    try {
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      setAttachmentType(isPdf ? 'pdf' : 'image');
      setAttachmentName(file.name);
      const compressed = await compressDocumentScan(file);
      setAttachment(compressed);
      globalShowAlert('تم إرفاق وثيقة الأمر الإداري بنجاح', 'success');
    } catch (err: any) {
      console.error(err);
      globalShowAlert('فشل معالجة الملف المرفق: ' + (err?.message || ''), 'error');
    } finally {
      setUploadingAttachment(false);
    }
  };

  // Open modal for add
  const handleOpenAdd = (defaultEmployee?: { name: string; department: string; jobTitle: string; id?: string }) => {
    setEditingRecord(null);
    setAttachment(null);
    setAttachmentName('');
    setAttachmentType('image');
    setFormData({
      employeeName: defaultEmployee?.name || '',
      department: defaultEmployee?.department || 'شعبة الادارة والحاسبة',
      jobTitle: defaultEmployee?.jobTitle || '',
      employeeId: defaultEmployee?.id || '',
      committeeName: '',
      roleInCommittee: 'عضو',
      orderNumber: '',
      orderDate: new Date().toISOString().split('T')[0],
      committeeType: 'دائمة',
      status: 'مستمرة',
      notes: '',
      nominatedBy: 'مدير القسم',
      nominationStatus: 'مرشح من قبل مدير القسم'
    });
    setShowModal(true);
  };

  // Open modal for edit
  const handleOpenEdit = (rec: CommitteeRecord) => {
    setEditingRecord(rec);
    setAttachment(rec.attachment || null);
    setAttachmentName(rec.attachmentName || '');
    setAttachmentType(rec.attachmentType || 'image');
    setFormData({ ...rec });
    setShowModal(true);
  };

  // Select employee from autocomplete
  const handleSelectStaff = (eName: string) => {
    const staff = activeStaffList.find(s => s.name === eName);
    if (staff) {
      setFormData(prev => ({
        ...prev,
        employeeName: staff.name,
        department: staff.department || prev.department,
        jobTitle: staff.jobTitle || prev.jobTitle,
        employeeId: staff.id
      }));
    } else {
      setFormData(prev => ({ ...prev, employeeName: eName }));
    }
  };

  // Submit form
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.employeeName?.trim() || !formData.committeeName?.trim()) {
      globalShowAlert("يرجى إدخال اسم الموظف واسم اللجنة", "error");
      return;
    }

    try {
      const dataToSave = {
        ...formData,
        attachment: attachment || null,
        attachmentName: attachmentName || '',
        attachmentType: attachmentType || 'image'
      };

      if (editingRecord && editingRecord.id) {
        await updateDoc(doc(db, 'department_staff_committees', editingRecord.id), {
          ...dataToSave,
          updatedAt: serverTimestamp()
        });
        await logActivity(
          dbUser || user || { name: 'مسؤول التقييم' },
          'تعديل تكليف لجنة',
          `تم تعديل تكليف اللجنة (${formData.committeeName}) للمنتسب (${formData.employeeName}) - صفة: (${formData.roleInCommittee})، أمر: (${formData.orderNumber || '-'}) ${attachment ? `مع إرفاق ملف (${attachmentName || 'مرفق'})` : ''}`,
          {
            employeeName: formData.employeeName,
            targetEmployeeName: formData.employeeName,
            committeeName: formData.committeeName,
            orderNumber: formData.orderNumber,
            hasAttachment: !!attachment,
            attachmentName: attachmentName || '',
            category: 'committees'
          }
        );
        globalShowAlert("تم تعديل بيانات اللجنة بنجاح", "success");
      } else {
        await addDoc(collection(db, 'department_staff_committees'), {
          ...dataToSave,
          createdAt: serverTimestamp(),
          createdBy: dbUser?.displayName || user?.displayName || 'مسؤول التقييم'
        });
        await logActivity(
          dbUser || user || { name: 'مسؤول التقييم' },
          'إضافة تكليف لجنة',
          `تمت إضافة تكليف اللجنة (${formData.committeeName}) للمنتسب (${formData.employeeName}) - صفة: (${formData.roleInCommittee})، أمر: (${formData.orderNumber || '-'}) ${attachment ? `مع إرفاق ملف (${attachmentName || 'مرفق'})` : ''}`,
          {
            employeeName: formData.employeeName,
            targetEmployeeName: formData.employeeName,
            committeeName: formData.committeeName,
            orderNumber: formData.orderNumber,
            hasAttachment: !!attachment,
            attachmentName: attachmentName || '',
            category: 'committees'
          }
        );
        globalShowAlert("تمت إضافة تكليف اللجنة للموظف بنجاح", "success");
      }
      setShowModal(false);
      setAttachment(null);
      setAttachmentName('');
    } catch (err: any) {
      console.error(err);
      globalShowAlert("حدث خطأ أثناء الحفظ في قاعدة البيانات", "error");
    }
  };

  // Delete Record
  const handleDelete = (id?: string, name?: string) => {
    if (!id) return;
    const targetRec = records.find(r => r.id === id);
    globalShowConfirm(`هل أنت متأكد من حذف لجنة (${name})؟`, async () => {
      try {
        await deleteDoc(doc(db, 'department_staff_committees', id));
        await logActivity(
          dbUser || user || { name: 'مسؤول التقييم' },
          'حذف تكليف لجنة',
          `تم حذف تكليف اللجنة (${targetRec?.committeeName || name || ''}) للمنتسب (${targetRec?.employeeName || ''})`,
          {
            employeeName: targetRec?.employeeName,
            targetEmployeeName: targetRec?.employeeName,
            committeeName: targetRec?.committeeName,
            orderNumber: targetRec?.orderNumber,
            category: 'committees'
          }
        );
        globalShowAlert("تم الحذف بنجاح", "success");
      } catch (err) {
        globalShowAlert("حدث خطأ أثناء الحذف", "error");
      }
    });
  };

  // Export to Excel using ExcelJS with rich styling
  const handleExportExcel = async () => {
    if (records.length === 0) {
      globalShowAlert("لا توجد بيانات لتصديرها", "error");
      return;
    }

    const empCounts: Record<string, number> = {};
    records.forEach(r => {
      empCounts[r.employeeName] = (empCounts[r.employeeName] || 0) + 1;
    });

    const exportRows = records.map(r => ({
      ...r,
      totalCommittees: empCounts[r.employeeName] || 1
    }));

    const exportFields: XlsxField[] = [
      ...COMMITTEE_FIELDS,
      { name: 'totalCommittees', label: 'عدد لجان الموظف', type: 'number' }
    ];

    await exportReportXlsx({
      fileName: `لجان_موظفي_قسم_التنسيق_والمتابعة_${new Date().toISOString().split('T')[0]}`,
      title: 'قسم التنسيق والمتابعة المركزي - سجل اللجان الخاصة بموظفي القسم',
      meta: `تاريخ التصدير: ${new Date().toLocaleDateString('ar-IQ')} | إجمالي التكليفات: ${records.length}`,
      fields: exportFields,
      rows: exportRows
    });
  };

  // Download Blank Excel Template
  const handleDownloadBlankTemplate = async () => {
    await exportBlankExcelTemplate({
      fileName: "نموذج_إدخال_لجان_موظفي_القسم_فارغ",
      title: "نموذج إدخال اللجان الخاصة بموظفي قسم التنسيق والمتابعة المركزي",
      meta: "يرجى ملء بيانات الموظفين واللجان المكلفين بها وفق الحقول المحددة",
      fields: COMMITTEE_FIELDS,
      defaultRows: [
        {
          employeeName: "علي صباح حسن",
          department: "مكتب مدير القسم",
          jobTitle: "رئيس مهندسين اقدم",
          committeeName: "اللجنة المركزية لإدارة الأزمات",
          roleInCommittee: "رئيس لجنة",
          committeeType: "دائمة",
          orderNumber: "105/أ.د",
          orderDate: "2026-01-15",
          status: "مستمرة",
          notes: "متابعة دورية"
        },
        {
          employeeName: "منار يحيى كاظم",
          department: "الإدارة والحاسبة",
          jobTitle: "مشاور قانوني",
          committeeName: "لجنة تدقيق الملاك والعقود",
          roleInCommittee: "عضو",
          committeeType: "مؤقتة",
          orderNumber: "220/أ.د",
          orderDate: "2026-02-10",
          status: "مستمرة",
          notes: "تقديم تقرير شهري"
        }
      ]
    });
  };

  // Import from Excel (Smart Upsert)
  const handleImportExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data: any[] = XLSX.utils.sheet_to_json(ws);

        if (!data || data.length === 0) {
          globalShowAlert("الملف فارغ أو لا يحتوي على بيانات صحيحة", "error");
          return;
        }

        const snap = await getDocs(collection(db, 'department_staff_committees'));
        const existingList = snap.docs.map(d => ({ id: d.id, ref: d.ref, data: d.data() }));

        const cleanStr = (s: any) => String(s || '').trim().toLowerCase().replace(/[\s\-_/\\,،.]+/g, '');
        const cleanDigits = (s: any) => String(s || '').replace(/\D+/g, '');

        let updatedCount = 0;
        let addedCount = 0;
        let unchangedCount = 0;

        const batchList: any[] = [];
        let batch = writeBatch(db);
        let opCount = 0;

        for (const row of data) {
          const empName = row['اسم الموظف'] || row['الموظف'] || row['اسم'];
          const commName = row['اسم اللجنة المكلف بها'] || row['اسم اللجنة'] || row['اللجنة'];
          if (!empName || !commName) continue;

          const impEmp = cleanStr(empName);
          const impComm = cleanStr(commName);
          const impOrderNum = cleanDigits(row['رقم الأمر الإداري'] || row['رقم الأمر'] || '');

          const matched = existingList.find(e => {
            const exEmp = cleanStr(e.data.employeeName);
            const exComm = cleanStr(e.data.committeeName);
            const exOrder = cleanDigits(e.data.orderNumber);

            if (impEmp === exEmp && impComm === exComm) {
              if (!impOrderNum || !exOrder || impOrderNum === exOrder) return true;
            }
            return false;
          });

          const payload = {
            employeeName: String(empName).trim(),
            department: row['الشعبة / التشكيل'] || row['الشعبة'] || 'عام',
            jobTitle: row['العنوان الوظيفي'] || '',
            committeeName: String(commName).trim(),
            roleInCommittee: row['صفة الموظف في اللجنة'] || row['الصفة'] || row['الدور'] || 'عضو',
            orderNumber: String(row['رقم الأمر الإداري'] || row['رقم الأمر'] || ''),
            orderDate: String(row['تاريخ الأمر الإداري'] || row['تاريخ الأمر'] || new Date().toISOString().split('T')[0]),
            committeeType: row['نوع اللجنة'] || 'دائمة',
            status: row['حالة اللجنة'] || 'مستمرة',
            notes: row['الملاحظات'] || '',
            updatedAt: serverTimestamp(),
          };

          if (matched) {
            batch.update(matched.ref, payload);
            opCount++;
            updatedCount++;
          } else {
            const newRef = doc(collection(db, 'department_staff_committees'));
            batch.set(newRef, {
              ...payload,
              createdAt: serverTimestamp(),
              createdBy: dbUser?.displayName || user?.displayName || 'استيراد Excel',
            });
            opCount++;
            addedCount++;
            existingList.push({ id: newRef.id, ref: newRef, data: payload });
          }

          if (opCount >= 400) {
            batchList.push(batch.commit());
            batch = writeBatch(db);
            opCount = 0;
          }
        }

        if (opCount > 0) {
          batchList.push(batch.commit());
        }

        await Promise.all(batchList);

        const impactedNames = Array.from(new Set(
          data.map(r => r['اسم الموظف'] || r['الموظف'] || r['اسم']).filter(Boolean).map(s => String(s).trim())
        ));

        await logActivity(
          dbUser || user || { name: 'مسؤول التقييم' },
          'إرفاق واستيراد إكسل لجان',
          `تم استيراد ومعالجة ملف إكسل لجان موظفي القسم (${file.name}): تم تحديث (${updatedCount}) وإضافة (${addedCount}) تكليف جديد لـ (${impactedNames.length}) منتسب`,
          {
            fileName: file.name,
            attachmentName: file.name,
            hasAttachment: true,
            updatedCount,
            addedCount,
            totalRows: data.length,
            targetEmployeeNames: impactedNames,
            employeeNames: impactedNames,
            category: 'excel'
          }
        );

        globalShowAlert(`اكتملت المزامنة بنجاح:\n• تم تحديث (${updatedCount}) تكليف لجنة بالتعديلات\n• تم إضافة (${addedCount}) تكليف جديد فقط دون أي تكرار`, "success");
      } catch (err) {
        console.error(err);
        globalShowAlert("حدث خطأ أثناء معالجة ومزامنة ملف الإكسل", "error");
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsBinaryString(file);
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header and Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-700/80">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-teal-500/20 border border-teal-500/40 flex items-center justify-center text-teal-400 shadow-lg shadow-teal-500/10">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white flex items-center gap-2">
              اللجان الخاصة بموظفي القسم
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-teal-500/10 text-teal-600 dark:text-teal-400 font-bold border border-teal-500/20">
                سجل المتابعة والإحصاء
              </span>
            </h2>
            <p className="text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-400 mt-0.5">
              متابعة تكليفات موظفي قسم التنسيق والمتابعة باللجان، وتفاصيل كل لجنة، والملاحظات، وعدد اللجان المسندة لكل موظف
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <input 
            type="file" 
            ref={fileInputRef} 
            accept=".xlsx, .xls" 
            onChange={handleImportExcel} 
            className="hidden" 
          />

          <button
            onClick={handleDownloadBlankTemplate}
            className="px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition flex items-center gap-1.5 shadow-sm"
            title="تنزيل قالب إكسل فارغ"
          >
            <Download className="w-4 h-4 text-emerald-500" />
            <span>قالب فارغ</span>
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition flex items-center gap-1.5 shadow-sm"
            title="استيراد لجان من ملف Excel"
          >
            <Upload className="w-4 h-4 text-amber-500" />
            <span>استيراد Excel</span>
          </button>

          <button
            onClick={handleExportExcel}
            className="px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition flex items-center gap-1.5 shadow-sm"
            title="تصدير السجل إلى Excel"
          >
            <FileDown className="w-4 h-4 text-sky-500" />
            <span>تصدير Excel</span>
          </button>

          <button
            onClick={() => handleOpenAdd()}
            className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-teal-600/30 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة تكليف لجنة جديد</span>
          </button>
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-slate-900/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">إجمالي التكليفات</p>
            <p className="text-xl font-black text-slate-800 dark:text-white">{stats.totalAssignments}</p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">الموظفين المكلفين</p>
            <p className="text-xl font-black text-slate-800 dark:text-white">{stats.uniqueEmployeesCount} موظف</p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">اللجان الدائمة</p>
            <p className="text-xl font-black text-slate-800 dark:text-white">{stats.permanentCount}</p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">اللجان المؤقتة</p>
            <p className="text-xl font-black text-slate-800 dark:text-white">{stats.temporaryCount}</p>
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <Award className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">الأكثر تكليفاً</p>
            <p className="text-xs sm:text-sm font-black text-slate-800 dark:text-white truncate" title={stats.topEmp.name}>
              {stats.topEmp.name} ({stats.topEmp.count})
            </p>
          </div>
        </div>
      </div>

      {/* Filter and View Mode Switcher */}
      <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3.5 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            placeholder="بحث باسم الموظف، اسم اللجنة، رقم الأمر، الملاحظات..."
            className="w-full h-10 pr-9 pl-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Department Filter */}
          <select
            value={selectedDept}
            onChange={e => setSelectedDept(e.target.value)}
            className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none"
          >
            <option value="ALL">جميع التشكيلات والشعب</option>
            {departmentsList.map((d, i) => (
              <option key={i} value={d}>{d}</option>
            ))}
          </select>

          {/* Role Filter */}
          <select
            value={selectedRole}
            onChange={e => setSelectedRole(e.target.value)}
            className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none"
          >
            <option value="ALL">جميع الأدوار في اللجنة</option>
            <option value="رئيس لجنة">رئيس لجنة</option>
            <option value="عضو">عضو</option>
            <option value="مقرر">مقرر</option>
          </select>

          {/* View Mode Toggle */}
          <div className="flex items-center gap-1 bg-white dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => setViewMode('grouped')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                viewMode === 'grouped'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              حسب الموظفين
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                viewMode === 'table'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              جدول تفصيلي
            </button>
          </div>
        </div>
      </div>

      {/* Content Rendering */}
      {loading ? (
        <div className="py-20 text-center">
          <div className="w-10 h-10 border-4 border-teal-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-500">جاري تحميل لجان موظفي القسم...</p>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="py-16 text-center bg-white dark:bg-slate-900/40 rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-8">
          <Users className="w-12 h-12 text-slate-400 mx-auto mb-3 opacity-60" />
          <h3 className="text-lg font-black text-slate-700 dark:text-slate-300 mb-1">لا توجد سجلات لجان مسجلة حالياً</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mb-6">
            يمكنك إضافة تكليفات اللجان الخاصة بموظفي ومنتسبي القسم بالضغط على الزر أدناه أو استيرادها دفعة واحدة من ملف Excel.
          </p>
          <button
            onClick={() => handleOpenAdd()}
            className="px-5 py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl font-bold text-sm inline-flex items-center gap-2 shadow-lg shadow-teal-600/30"
          >
            <Plus className="w-4 h-4" /> إضافة تكليف لجنة للموظف
          </button>
        </div>
      ) : viewMode === 'grouped' ? (
        /* ── VIEW 1: GROUPED BY EMPLOYEE ── */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {employeeGroups.map((group, idx) => (
            <div 
              key={idx} 
              className="bg-white dark:bg-slate-900/90 rounded-[2rem] border border-slate-200 dark:border-slate-800 p-5 shadow-lg shadow-slate-900/5 hover:border-teal-500/40 transition-all flex flex-col justify-between"
            >
              <div>
                {/* Employee Header */}
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-teal-500/20 to-indigo-500/20 border border-teal-500/30 flex items-center justify-center font-black text-teal-600 dark:text-teal-400 text-base shadow-sm">
                      {group.employeeName.charAt(0)}
                    </div>
                    <div>
                      <h4 className="font-black text-base text-slate-900 dark:text-white leading-tight">
                        {group.employeeName}
                      </h4>
                      <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                        {group.department || 'قسم التنسيق والمتابعة المركزي'} {group.jobTitle && `• ${group.jobTitle}`}
                      </p>
                    </div>
                  </div>

                  {/* Count Badge */}
                  <div className="px-3 py-1 bg-teal-500/10 border border-teal-500/30 text-teal-600 dark:text-teal-400 rounded-xl text-xs font-black whitespace-nowrap shadow-sm">
                    {group.committees.length} {group.committees.length === 1 ? 'لجنة' : group.committees.length === 2 ? 'لجنتان' : 'لجان'}
                  </div>
                </div>

                {/* Committees List */}
                <div className="mt-4 space-y-3">
                  {group.committees.map((com, cIdx) => (
                    <div 
                      key={cIdx}
                      className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700/60 space-y-2 group relative"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${com.roleInCommittee === 'رئيس لجنة' ? 'bg-amber-400 ring-4 ring-amber-400/20' : 'bg-teal-400 ring-4 ring-teal-400/20'}`} />
                          <h5 className="text-xs sm:text-sm font-black text-slate-800 dark:text-white">
                            {com.committeeName}
                          </h5>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition">
                          <button
                            onClick={() => handleOpenEdit(com)}
                            className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-500 hover:text-indigo-500 transition"
                            title="تعديل"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(com.id, com.committeeName)}
                            className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-500 hover:text-rose-500 transition"
                            title="حذف"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                        <span className={`px-2 py-0.5 rounded-md ${
                          com.roleInCommittee === 'رئيس لجنة'
                            ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                            : 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20'
                        }`}>
                          {com.roleInCommittee}
                        </span>

                        <span className="px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20 text-[10px] font-black inline-flex items-center gap-1">
                          <Award className="w-3 h-3 text-purple-500" />
                          ترشيح: {com.nominatedBy || 'مدير القسم'}
                        </span>

                        <span className="px-2 py-0.5 rounded-md bg-slate-200/60 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300">
                          {com.committeeType}
                        </span>

                        {com.orderNumber && (
                          <span className="text-slate-500 dark:text-slate-400">
                            أمر: {com.orderNumber} ({com.orderDate})
                          </span>
                        )}

                        {com.attachment && (
                          <button
                            type="button"
                            onClick={() => setPreviewAttachmentUrl({ url: com.attachment!, name: `أمر إداري: ${com.committeeName}` })}
                            className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[10px] font-black inline-flex items-center gap-1 hover:bg-emerald-500/20 transition cursor-pointer"
                          >
                            <Eye className="w-3 h-3 text-emerald-500" />
                            <span>عرض الأمر الإداري (سكنر)</span>
                          </button>
                        )}
                      </div>

                      {com.notes && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-white/60 dark:bg-slate-900/60 p-2 rounded-xl border border-slate-200/60 dark:border-slate-700/40">
                          {com.notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Card Footer: Add another committee for this employee */}
              <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800/80 flex justify-between items-center">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  إجمالي التكليفات: {group.committees.length}
                </span>
                <button
                  onClick={() => handleOpenAdd({ name: group.employeeName, department: group.department, jobTitle: group.jobTitle })}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition flex items-center gap-1 border border-teal-200/60 dark:border-teal-800/50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة لجنة للموظف</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* ── VIEW 2: COMPREHENSIVE TABLE VIEW ── */
        <div className="overflow-x-auto rounded-[2rem] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-xl">
          <table className="w-full text-right text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-teal-700 dark:text-teal-400 border-b border-slate-200 dark:border-slate-700/60">
              <tr>
                <th className="p-4 font-black">#</th>
                <th className="p-4 font-black">اسم الموظف</th>
                <th className="p-4 font-black">الشعبة / التشكيل</th>
                <th className="p-4 font-black">اسم اللجنة المكلف بها</th>
                <th className="p-4 font-black">الصفة باللجنة</th>
                <th className="p-4 font-black">نوع اللجنة</th>
                <th className="p-4 font-black">الأمر الإداري والتاريخ</th>
                <th className="p-4 font-black">الملاحظات</th>
                <th className="p-4 font-black text-center">إدارة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200 font-bold">
              {filteredRecords.map((r, i) => (
                <tr key={r.id || i} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                  <td className="p-4 text-xs text-slate-400">{i + 1}</td>
                  <td className="p-4">
                    <div className="font-black text-slate-900 dark:text-white">{r.employeeName}</div>
                    {r.jobTitle && <div className="text-[11px] text-slate-500 dark:text-slate-400">{r.jobTitle}</div>}
                  </td>
                  <td className="p-4 text-xs">{r.department}</td>
                  <td className="p-4 font-black text-slate-800 dark:text-white">{r.committeeName}</td>
                  <td className="p-4">
                    <span className={`px-2.5 py-1 rounded-lg text-xs ${
                      r.roleInCommittee === 'رئيس لجنة'
                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                        : 'bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20'
                    }`}>
                      {r.roleInCommittee}
                    </span>
                  </td>
                  <td className="p-4 text-xs">
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {r.committeeType}
                    </span>
                  </td>
                  <td className="p-4 text-xs">
                    <div>{r.orderNumber || '-'}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{r.orderDate}</div>
                    {r.attachment && (
                      <button
                        type="button"
                        onClick={() => setPreviewAttachmentUrl({ url: r.attachment!, name: `أمر إداري: ${r.committeeName}` })}
                        className="mt-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[10px] font-black inline-flex items-center gap-1 hover:bg-emerald-500/20 transition cursor-pointer"
                      >
                        <Eye className="w-3 h-3 text-emerald-500" />
                        <span>عرض الأمر (سكنر)</span>
                      </button>
                    )}
                  </td>
                  <td className="p-4 text-xs max-w-xs truncate" title={r.notes}>
                    {r.notes || '-'}
                  </td>
                  <td className="p-4 text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        onClick={() => handleOpenEdit(r)}
                        className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 hover:text-indigo-500 transition"
                        title="تعديل"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(r.id, r.committeeName)}
                        className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 hover:text-rose-500 transition"
                        title="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── MODAL: ADD / EDIT COMMITTEE ASSIGNMENT ── */}
      {showModal && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95 font-sans" dir="rtl">
          <div className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_15px_40px_rgb(0,0,0,0.5)] w-full max-w-2xl overflow-hidden border border-slate-300/60 dark:border-slate-700">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200/50 dark:border-slate-700/50 flex justify-between items-center bg-white/40 dark:bg-[#0a1c13]/40">
              <h3 className="text-xl font-black text-slate-800 dark:text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-teal-400" />
                {editingRecord ? 'تعديل تكليف لجنة للموظف' : 'إضافة لجنة خاصة بموظف'}
              </h3>
              <button 
                type="button" 
                onClick={() => setShowModal(false)} 
                className="text-slate-500 hover:text-rose-400 p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto custom-scrollbar">
              {/* Employee Selection */}
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  اسم الموظف *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={formData.employeeName}
                    onChange={e => handleSelectStaff(e.target.value)}
                    className="h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                  >
                    <option value="">-- اختر من كادر وموظفي القسم --</option>
                    {activeStaffList.map((s, i) => (
                      <option key={s.id || i} value={s.name}>{s.name} ({s.department})</option>
                    ))}
                  </select>

                  <input
                    type="text"
                    required
                    value={formData.employeeName}
                    onChange={e => setFormData({ ...formData, employeeName: e.target.value })}
                    placeholder="أو اكتب اسم الموظف يدوياً..."
                    className="h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              {/* Department and Job Title */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    الشعبة / التشكيل
                  </label>
                  <input
                    type="text"
                    value={formData.department}
                    onChange={e => setFormData({ ...formData, department: e.target.value })}
                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                    placeholder="مثال: شعبة الإدارة والحاسبة"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    العنوان الوظيفي
                  </label>
                  <input
                    type="text"
                    value={formData.jobTitle}
                    onChange={e => setFormData({ ...formData, jobTitle: e.target.value })}
                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                    placeholder="مثال: رئيس مهندسين، ملاحظ..."
                  />
                </div>
              </div>

              {/* Committee Name */}
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  اسم اللجنة المكلف بها *
                </label>
                <input
                  type="text"
                  required
                  value={formData.committeeName}
                  onChange={e => setFormData({ ...formData, committeeName: e.target.value })}
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                  placeholder="مثال: لجنة تدقيق الجرد السنوي، لجنة المشتريات المركزية..."
                />
              </div>

              {/* Role in Committee, Type, and Status */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    صفة الموظف في اللجنة
                  </label>
                  <select
                    value={formData.roleInCommittee}
                    onChange={e => setFormData({ ...formData, roleInCommittee: e.target.value })}
                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                  >
                    <option value="رئيس لجنة">رئيس لجنة</option>
                    <option value="عضو">عضو</option>
                    <option value="مقرر">مقرر</option>
                    <option value="عضو احتياط">عضو احتياط</option>
                    <option value="خبير استشاري">خبير استشاري</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    نوع اللجنة
                  </label>
                  <select
                    value={formData.committeeType}
                    onChange={e => setFormData({ ...formData, committeeType: e.target.value })}
                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                  >
                    <option value="دائمة">دائمة</option>
                    <option value="مؤقتة">مؤقتة</option>
                    <option value="تدقيقية">تدقيقية</option>
                    <option value="فنية">فنية</option>
                    <option value="تحقيقية">تحقيقية</option>
                    <option value="وزارية">وزارية</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    حالة اللجنة
                  </label>
                  <select
                    value={formData.status}
                    onChange={e => setFormData({ ...formData, status: e.target.value })}
                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                  >
                    <option value="مستمرة">مستمرة</option>
                    <option value="منجزة">منجزة</option>
                    <option value="قيد التشكيل">قيد التشكيل</option>
                    <option value="ملغاة">ملغاة</option>
                  </select>
                </div>
              </div>

              {/* Nomination Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3 bg-purple-500/5 border border-purple-500/20 rounded-2xl">
                <div>
                  <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-purple-500" />
                    جهة الترشيح والتكليف
                  </label>
                  <select
                    value={formData.nominatedBy || 'مدير القسم'}
                    onChange={e => setFormData({ ...formData, nominatedBy: e.target.value })}
                    className="w-full h-11 rounded-xl border border-purple-300 dark:border-purple-600/60 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-purple-700 dark:text-purple-300 focus:outline-none focus:border-purple-500"
                  >
                    <option value="مدير القسم">مدير القسم (ترشيح ومصادقة مباشرة)</option>
                    <option value="أمر إداري وزاري">أمر إداري وزاري</option>
                    <option value="وكيل مدير قسم أول">وكيل مدير قسم أول</option>
                    <option value="وكيل مدير قسم ثاني">وكيل مدير قسم ثاني</option>
                    <option value="مسؤول الشعبة المعنية">مسؤول الشعبة المعنية</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    حالة الترشيح والاعتماد
                  </label>
                  <select
                    value={formData.nominationStatus || 'مرشح من قبل مدير القسم'}
                    onChange={e => setFormData({ ...formData, nominationStatus: e.target.value })}
                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                  >
                    <option value="مرشح من قبل مدير القسم">مرشح من قبل مدير القسم</option>
                    <option value="معتمد ومصادق عليه">معتمد ومصادق عليه</option>
                    <option value="قيد التكليف الرسمي">قيد التكليف الرسمي</option>
                    <option value="مكلف رسمياً">مكلف رسمياً</option>
                  </select>
                </div>
              </div>

              {/* Order Number & Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    رقم الأمر الإداري
                  </label>
                  <input
                    type="text"
                    value={formData.orderNumber}
                    onChange={e => setFormData({ ...formData, orderNumber: e.target.value })}
                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                    placeholder="مثال: 450/أ.د"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    تاريخ الأمر الإداري
                  </label>
                  <input
                    type="date"
                    value={formData.orderDate}
                    onChange={e => setFormData({ ...formData, orderDate: e.target.value })}
                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              {/* Attachment / Desktop Scanner */}
              <div className="p-4 rounded-2xl bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                    <Paperclip className="w-4 h-4 text-teal-500" />
                    وثيقة الأمر الإداري المرفقة (سكنر مباشر أو ملف)
                  </label>
                  {attachment && (
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      مرفق جاهز
                    </span>
                  )}
                </div>

                <input
                  type="file"
                  ref={orderFileInputRef}
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={handleOrderFileUpload}
                />

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleScanDocument}
                    disabled={scannerLoading}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md shadow-teal-600/20 transition disabled:opacity-50 cursor-pointer"
                  >
                    {scannerLoading ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Printer className="w-4 h-4" />
                    )}
                    <span>{scannerLoading ? 'جاري السحب من السكنر...' : 'سحب الأمر من السكنر المباشر'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => orderFileInputRef.current?.click()}
                    disabled={uploadingAttachment}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-white font-bold text-xs flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
                  >
                    {uploadingAttachment ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    <span>{uploadingAttachment ? 'جاري المعالجة...' : 'إرفاق ملف من الحاسوب'}</span>
                  </button>
                </div>

                {attachment && (
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-2 overflow-hidden text-xs">
                      <FileText className="w-4 h-4 text-teal-500 shrink-0" />
                      <span className="truncate font-bold text-slate-700 dark:text-slate-300">
                        {attachmentName || 'وثيقة الأمر الإداري'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewAttachmentUrl({ url: attachment, name: attachmentName || 'وثيقة الأمر الإداري' })}
                        className="px-2 py-1 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400 hover:bg-teal-500/20 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>معاينة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachment(null);
                          setAttachmentName('');
                        }}
                        className="p-1 rounded-lg text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                        title="إزالة المرفق"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Notes */}
              <div>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  الملاحظات
                </label>
                <textarea
                  rows={2}
                  value={formData.notes}
                  onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 p-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-teal-500"
                  placeholder="ملاحظات حول طبيعة عمل اللجنة وتكليف الموظف..."
                />
              </div>

              {/* Modal Actions */}
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700 mt-6">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-5 py-2.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl font-bold transition"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-teal-600 hover:bg-teal-500 text-white font-black rounded-xl shadow-lg shadow-teal-500/30 transition flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{editingRecord ? 'حفظ التعديلات' : 'تسجيل تكليف اللجنة'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Document Zoom Viewer Modal */}
      {previewAttachmentUrl && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in" dir="rtl">
          <div className="relative w-full max-w-4xl h-[90vh] bg-slate-900 rounded-3xl overflow-hidden border border-slate-700 flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-800/90 border-b border-slate-700">
              <span className="font-black text-sm text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-teal-400" />
                {previewAttachmentUrl.name}
              </span>
              <button
                type="button"
                onClick={() => setPreviewAttachmentUrl(null)}
                className="p-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden p-2">
              <DocumentZoomViewer src={previewAttachmentUrl.url} filename={previewAttachmentUrl.name} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
