"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { db, auth } from '@/lib/firebase';
import { collection, onSnapshot, query, orderBy, doc, updateDoc, addDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { 
  Send, FileSignature, CheckCircle, Clock, AlertTriangle, Eye, X, 
  Search, Filter, Plus, Printer, Download, Building2, User, FileText, 
  Sparkles, ArrowRight, CornerDownLeft, CheckCircle2, ShieldCheck, 
  HelpCircle, RefreshCw, UploadCloud, Trash2
} from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { globalShowAlert, globalShowConfirm } from '@/components/UIProvider';
import DocumentZoomViewer from '@/components/DocumentZoomViewer';
import { soundEffects } from '@/lib/soundEffects';
import { logActivity } from '@/lib/activityLog';
import { isExecutiveMarginRole, isProgrammerRole } from '@/lib/departments';
import { compressDocumentScan } from '@/lib/imageCompression';
import { uploadMailAttachmentWithMeta } from '@/components/mail/shared/mailHelpers';
import OfficialDocumentModal from '@/components/OfficialDocumentModal';
import ScanButton from '@/components/ScanButton';
import { useOfficialSignature } from '@/lib/officialSignatures';
import { isAwaitingDirectorStage } from '@/components/mail/shared/mailAudit';
import { OfficialSignatureButton, OfficialSignatureStamp } from '@/components/OfficialSignatureManager';
import { 
  OfficialDocType, OfficialDocumentData, OFFICIAL_TEMPLATES, 
  getSignerForDepartment, exportOfficialDocx, printOfficialDocumentDirect 
} from '@/lib/officialDocumentTemplates';

const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);

interface ManagerOutgoingMailTabProps {
  departmentName?: string;
  theme?: string;
}

export default function ManagerOutgoingMailTab({ 
  departmentName = 'مكتب مدير القسم',
  theme = 'dark' 
}: ManagerOutgoingMailTabProps) {
  const { user, profile } = useAuth() as any;
  const { signatureUrl } = useOfficialSignature(user, profile);
  const [attachOutgoingSignature, setAttachOutgoingSignature] = useState(true);
  const [ocrDraftBusy, setOcrDraftBusy] = useState(false);
  const [ocrDraftStatus, setOcrDraftStatus] = useState('');
  const [mail, setMail] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  // Filters
  const [statusFilter, setStatusFilter] = useState<'awaiting_sign' | 'signed_pending' | 'issued' | 'all'>('awaiting_sign');
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');

  // Modal View / Sign State
  const [viewMail, setViewMail] = useState<any>(null);
  const [signNote, setSignNote] = useState('موافق للتصدير حسب الأصول والضوابط.');
  const [isSigning, setIsSigning] = useState(false);
  const [isReturning, setIsReturning] = useState(false);
  const [returnNote, setReturnNote] = useState('');
  const [showReturnInput, setShowReturnInput] = useState(false);

  // Official Document Modal State (Word ISO Template)
  const [showOfficialModal, setShowOfficialModal] = useState(false);
  const [editingOfficialDoc, setEditingOfficialDoc] = useState<OfficialDocumentData | null>(null);
  const [editingMailId, setEditingMailId] = useState<string | null>(null);

  // Create New Outgoing Draft by Director Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newDraft, setNewDraft] = useState({
    subject: '',
    to: '',
    notes: '',
    signImmediately: true,
  });
  const [draftAttachment, setDraftAttachment] = useState<string | null>(null);
  const [creatingDraft, setCreatingDraft] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Realtime subscription to outgoing mail
  useEffect(() => {
    const q = query(collection(db, 'admin_mail'), orderBy('timestamp', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      const allDocs = snap.docs.map(d => ({ id: d.id, ...d.data() } as any));
      const outgoingDocs = allDocs
        .filter(m => 
          m.type === 'صادر' || 
          (!!m.outgoingProcedure && m.stage !== 'awaiting_division_head_signature' && m.stage !== 'returned_for_amendment') || 
          m.stage === 'awaiting_director_signature' ||
          m.stage === 'awaiting_manager_signature' || 
          m.stage === 'ready_for_outgoing_issuance' ||
          m.stage === 'archived_outgoing' ||
          (m.requiresManagerSignature && !m.managerSignature && m.stage !== 'awaiting_division_head_signature' && m.stage !== 'returned_for_amendment')
        )
        .map(m => {
          if (m.outgoingProcedure && m.type !== 'صادر') {
            return {
              ...m,
              subject: m.outgoingProcedure.subject || m.subject,
              party: m.outgoingProcedure.party || m.party,
              preparedBy: m.outgoingProcedure.preparedBy || m.preparedBy,
              sourceDepartment: m.outgoingProcedure.sourceDepartment || m.sourceDepartment || 'الشعبة المعنية'
            };
          }
          return m;
        });
      setMail(outgoingDocs);
      setLoading(false);
    }, (err) => {
      console.error("Error loading outgoing mail:", err);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  // Metrics
  const metrics = useMemo(() => {
    const awaitingSign = mail.filter(m => isAwaitingDirectorStage(m)).length;

    const signedPending = mail.filter(m => 
      m.managerSignature && !m.isIssued
    ).length;

    const issued = mail.filter(m => 
      m.isIssued === true || m.stage === 'archived_outgoing'
    ).length;

    return {
      awaitingSign,
      signedPending,
      issued,
      total: mail.length
    };
  }, [mail]);

  // Unique departments for filter dropdown
  const departmentsList = useMemo(() => {
    const set = new Set<string>();
    mail.forEach(m => {
      if (m.sourceDepartment) set.add(m.sourceDepartment);
    });
    return Array.from(set);
  }, [mail]);

  // Filtered List
  const filteredMail = useMemo(() => {
    return mail.filter(m => {
      const isAwaitingSign = isAwaitingDirectorStage(m);
      const isSignedPending = m.managerSignature && !m.isIssued;
      const isIssued = m.isIssued === true || m.stage === 'archived_outgoing';

      if (statusFilter === 'awaiting_sign' && !isAwaitingSign) return false;
      if (statusFilter === 'signed_pending' && !isSignedPending) return false;
      if (statusFilter === 'issued' && !isIssued) return false;

      if (deptFilter !== 'all' && m.sourceDepartment !== deptFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const num = m.number?.toLowerCase() || '';
        const subj = m.subject?.toLowerCase() || '';
        const party = m.party?.toLowerCase() || '';
        const prep = m.preparedBy?.toLowerCase() || '';
        const dept = m.sourceDepartment?.toLowerCase() || '';
        const originNum = m.originMailNumber?.toLowerCase() || '';
        if (!num.includes(q) && !subj.includes(q) && !party.includes(q) && !prep.includes(q) && !dept.includes(q) && !originNum.includes(q)) {
          return false;
        }
      }

      return true;
    });
  }, [mail, statusFilter, deptFilter, searchQuery]);

  // Handle Signing Outgoing Letter by Director
  const handleSignOutgoing = async (targetMail: any) => {
    const currentRole = profile?.role || user?.role || '';
    if (!isExecutiveMarginRole(currentRole)) {
      globalShowAlert('عذراً، صلاحية التوقيع والمصادقة على الكتب الصادرة محصورة بمدير القسم أو الوكيل حصراً.', 'warning');
      return;
    }

    setIsSigning(true);
    try {
      const timestamp = new Date().toISOString();
      const isDeputy = ['deputy_manager_1', 'deputy_manager_2', 'وكيل مدير قسم', 'وكيل مدير القسم'].includes(currentRole.toLowerCase().trim());
      const signerName = profile?.name || user?.displayName || (isDeputy ? 'وكيل مدير القسم' : 'علي صباح حسن');
      const signerTitle = isDeputy ? 'وكيل مدير قسم التنسيق والمتابعة المركزي' : 'مدير قسم التنسيق والمتابعة المركزي';
      const notesText = signNote.trim() || 'تمت المصادقة والتوقيع للتصدير حسب الأصول والضوابط';

      const attachedSigImage = attachOutgoingSignature && signatureUrl ? signatureUrl : '';

      const forwards = safeArray(targetMail.forwardedTo);
      const updatedForwards = forwards.map(f => {
        const fDept = typeof f === 'string' ? f : f.department;
        if (fDept === 'مكتب مدير القسم') {
          return {
            ...(typeof f === 'string' ? { department: f } : f),
            status: 'تم التوقيع والمصادقة',
            completionDate: timestamp,
            signature: { name: signerName, title: signerTitle, timestamp, ...(attachedSigImage ? { signatureImage: attachedSigImage } : {}) }
          };
        }
        return f;
      });

      // Forward to Outgoing Unit in Admin Branch for issuance number and dispatch
      updatedForwards.push({
        department: 'الإدارة والحاسبة',
        unit: 'وحدة الصادر',
        directive: `موقع ومصادق رسمياً من ${signerTitle} (${signerName}) — يرجى منح رقم وتاريخ الصادر وتصديره رسمياً خارج القسم.`,
        status: 'بانتظار رقم الصادر والتصدير',
        timestamp: timestamp,
        signature: { name: signerName, title: signerTitle, timestamp, ...(attachedSigImage ? { signatureImage: attachedSigImage } : {}) }
      });

      const updatePayload: any = {
        managerSignature: {
          name: signerName,
          title: signerTitle,
          timestamp: timestamp,
          notes: notesText,
          ...(attachedSigImage ? { signatureImage: attachedSigImage } : {})
        },
        isApprovedByManager: true,
        stage: 'ready_for_outgoing_issuance',
        status: 'موقع من مدير القسم - محال لوحدة الصادر',
        forwardedTo: updatedForwards,
        signedAt: timestamp
      };

      if (targetMail.officialDocData) {
        updatePayload.officialDocData = {
          ...targetMail.officialDocData,
          signerName: signerName,
          signerTitle: signerTitle,
          signerRoleType: 'director'
        };
      }

      await updateDoc(doc(db, 'admin_mail', targetMail.id), updatePayload);

      try {
        await logActivity(
          profile || user,
          'توقيع ومصادقة كتاب صادر',
          `قام مدير القسم بتوقيع ومصادقة الكتاب الصادر (${targetMail.subject || targetMail.number}) الموجه إلى (${targetMail.party}) وإحالته لوحدة الصادر بشعبة الإدارة لتصديره خارج القسم`,
          { department: 'مكتب مدير القسم', mailId: targetMail.id }
        );
      } catch (logErr) {
        console.warn(logErr);
      }

      soundEffects.playSuccessChime();
      setViewMail((prev: any) => prev ? { ...prev, ...updatePayload } : null);
      globalShowAlert('تم توقيع ومصادقة الكتاب الصادر بنجاح وإحالته إلى وحدة الصادر بشعبة الإدارة لمنح رقم وتاريخ الصادر وخروجه من القسم.', 'success');
    } catch (err: any) {
      console.error(err);
      globalShowAlert(err?.message || 'حدث خطأ أثناء توقيع ومصادقة الكتاب الصادر', 'error');
    } finally {
      setIsSigning(false);
    }
  };

  // حفظ وتوجيه الوثيقة الرسمية من مكتب مدير القسم
  const handleSaveOfficialDocFromManager = async (docData: OfficialDocumentData) => {
    const timestamp = new Date().toISOString();
    const dateStr = docData.outgoingDate || new Date().toISOString().split('T')[0];
    const outNumber = docData.outgoingNumber || 'قيد التوقيع والإصدار';

    const managerSignatureObj = {
      name: docData.signerName,
      title: docData.signerTitle,
      timestamp: timestamp,
      notes: 'تمت المصادقة والتوقيع للتصدير حسب الأصول والضوابط'
    };

    const forwards = [
      {
        department: 'الإدارة والحاسبة',
        unit: 'وحدة الصادر',
        directive: `موقع ومصادق رسمياً من مدير القسم (${docData.signerName}) — يرجى منح رقم وتاريخ الصادر وتصديره رسمياً خارج القسم.`,
        status: 'بانتظار رقم الصادر والتصدير',
        timestamp: timestamp,
        signature: managerSignatureObj
      }
    ];

    const docPayload: any = {
      type: 'صادر',
      docType: docData.docType,
      number: outNumber,
      date: dateStr,
      party: docData.targetParty,
      subject: docData.subject,
      sourceDepartment: 'مكتب مدير القسم',
      preparedBy: profile?.name || user?.displayName || docData.signerName,
      preparedByUid: user?.uid,
      officialDocData: docData,
      stage: 'ready_for_outgoing_issuance',
      status: 'موقع من مدير القسم - محال لوحدة الصادر',
      requiresManagerSignature: true,
      managerSignature: managerSignatureObj,
      isApprovedByManager: true,
      signedAt: timestamp,
      isDraft: false,
      forwardedTo: forwards,
      timestamp: serverTimestamp()
    };

    if (editingMailId) {
      await updateDoc(doc(db, 'admin_mail', editingMailId), docPayload);
      if (viewMail && viewMail.id === editingMailId) {
        setViewMail((prev: any) => ({ ...prev, ...docPayload }));
      }
    } else {
      await addDoc(collection(db, 'admin_mail'), docPayload);
    }

    try {
      await logActivity(
        profile || user,
        `إنشاء وتوقيع ${docData.titleBadge} رسمية`,
        `تم إنشاء ${docData.titleBadge} رسمية بعنوان "${docData.subject}" موجهة إلى "${docData.targetParty}" وإحالتها لوحدة الصادر بشعبة الإدارة`,
        { department: 'مكتب مدير القسم', docType: docData.docType }
      );
    } catch {}

    soundEffects.playSuccessChime();
    setShowOfficialModal(false);
    setEditingOfficialDoc(null);
    setEditingMailId(null);
    globalShowAlert(`تم حفظ وتوقيع ${docData.titleBadge} وإحالتها لوحدة الصادر للتصدير بنجاح!`, 'success');
  };

  // Handle Returning Draft to Source Branch for Amendments
  const handleReturnForAmendment = async (targetMail: any) => {
    if (!returnNote.trim()) {
      globalShowAlert('يرجى كتابة سبب الإعادة وملاحظات التعديل المطلوبة', 'warning');
      return;
    }

    setIsReturning(true);
    try {
      const timestamp = new Date().toISOString();
      const currentRole = profile?.role || user?.role || '';
      const isDeputy = ['deputy_manager_1', 'deputy_manager_2', 'وكيل مدير قسم', 'وكيل مدير القسم'].includes(currentRole.toLowerCase().trim());
      const signerName = profile?.name || user?.displayName || (isDeputy ? 'وكيل مدير القسم' : 'علي صباح حسن');

      const forwards = safeArray(targetMail.forwardedTo);
      forwards.push({
        department: targetMail.sourceDepartment || 'الشعبة المنشئة',
        directive: `معاد من مدير القسم (${signerName}) للتعديل: ${returnNote.trim()}`,
        status: 'معاد للتعديل',
        timestamp: timestamp
      });

      const updatePayload: any = {
        stage: 'returned_for_amendment',
        status: `معاد للتعديل من مدير القسم: ${returnNote.trim()}`,
        returnNotes: returnNote.trim(),
        returnedAt: timestamp,
        returnedBy: signerName,
        forwardedTo: forwards
      };

      await updateDoc(doc(db, 'admin_mail', targetMail.id), updatePayload);

      try {
        await logActivity(
          profile || user,
          'إعادة كتاب صادر للتعديل',
          `قام مدير القسم بإعادة الكتاب الصادر (${targetMail.subject}) إلى (${targetMail.sourceDepartment}) بملاحظة: ${returnNote.trim()}`,
          { department: 'مكتب مدير القسم', mailId: targetMail.id }
        );
      } catch {}

      setViewMail((prev: any) => prev ? { ...prev, ...updatePayload } : null);
      setShowReturnInput(false);
      setReturnNote('');
      globalShowAlert('تمت إعادة المسودة إلى الشعبة مع ملاحظات التعديل بنجاح.', 'success');
    } catch (err: any) {
      console.error(err);
      globalShowAlert('حدث خطأ أثناء إعادة المسودة', 'error');
    } finally {
      setIsReturning(false);
    }
  };

  // Create Outgoing Draft by Director
  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDraft.subject.trim() || !newDraft.to.trim()) {
      globalShowAlert('يرجى ملء موضوع الكتاب والجهة الموجه إليها', 'warning');
      return;
    }

    setCreatingDraft(true);
    try {
      const timestamp = new Date().toISOString();
      const dateStr = new Date().toISOString().split('T')[0];
      const signerName = profile?.name || user?.displayName || 'علي صباح حسن';
      const signerTitle = 'مدير قسم التنسيق والمتابعة المركزي';

      const forwards: any[] = [];
      let managerSignatureObj = null;
      let stageVal = 'awaiting_manager_signature';
      let statusVal = 'بانتظار توقيع ومصادقة مدير القسم';

      if (newDraft.signImmediately) {
        managerSignatureObj = {
          name: signerName,
          title: signerTitle,
          timestamp: timestamp,
          notes: newDraft.notes.trim() || 'تمت المصادقة والتوقيع للتصدير حسب الأصول والضوابط',
          ...(attachOutgoingSignature && signatureUrl ? { signatureImage: signatureUrl } : {})
        };
        stageVal = 'ready_for_outgoing_issuance';
        statusVal = 'موقع من مدير القسم - محال لوحدة الصادر';
        forwards.push({
          department: 'الإدارة والحاسبة',
          unit: 'وحدة الصادر',
          directive: `موقع ومصادق رسمياً من ${signerTitle} (${signerName}) — يرجى منح رقم وتاريخ الصادر وتصديره رسمياً خارج القسم.`,
          status: 'بانتظار رقم الصادر والتصدير',
          timestamp: timestamp
        });
      } else {
        forwards.push({
          department: 'مكتب مدير القسم',
          directive: 'مسودة كتاب صادر من مكتب المدير بانتظار التوقيع والمصادقة',
          status: 'بانتظار التوقيع',
          timestamp: timestamp
        });
      }

      let uploadedDraftUrl: string | null = draftAttachment || null;
      if (draftAttachment && draftAttachment.startsWith('data:')) {
        const uploaded = await uploadMailAttachmentWithMeta(draftAttachment, 'outgoing', new Date().getFullYear());
        uploadedDraftUrl = uploaded.url;
      }

      await addDoc(collection(db, 'admin_mail'), {
        type: 'صادر',
        number: 'قيد التوقيع والإصدار',
        date: dateStr,
        party: newDraft.to.trim(),
        subject: newDraft.subject.trim(),
        attachment: uploadedDraftUrl,
        sourceDepartment: 'مكتب مدير القسم',
        preparedBy: signerName,
        preparedByUid: user?.uid,
        employeeNotes: newDraft.notes.trim() || null,
        stage: stageVal,
        status: statusVal,
        isDraft: true,
        requiresManagerSignature: true,
        managerSignature: managerSignatureObj,
        isApprovedByManager: newDraft.signImmediately,
        signedAt: newDraft.signImmediately ? timestamp : null,
        forwardedTo: forwards,
        timestamp: serverTimestamp()
      });

      try {
        await logActivity(
          profile || user,
          newDraft.signImmediately ? 'إنشاء وتوقيع كتاب صادر من مكتب المدير' : 'إنشاء مسودة كتاب صادر من مكتب المدير',
          `تم إنشاء كتاب صادر بموضوع: (${newDraft.subject}) موجه إلى: (${newDraft.to})`,
          { department: 'مكتب مدير القسم' }
        );
      } catch {}

      soundEffects.playSuccessChime();
      setShowCreateModal(false);
      setNewDraft({ subject: '', to: '', notes: '', signImmediately: true });
      setDraftAttachment(null);
      globalShowAlert('تم إنشاء وتوجيه الكتاب الصادر بنجاح!', 'success');
    } catch (err: any) {
      console.error(err);
      globalShowAlert('حدث خطأ أثناء إنشاء الكتاب الصادر', 'error');
    } finally {
      setCreatingDraft(false);
    }
  };

  const runAutoReadDraft = async (dataUrl: string) => {
    if (!dataUrl) return;
    setOcrDraftBusy(true);
    setOcrDraftStatus('جاري قراءة الكتاب وتعبئة الحقول تلقائياً...');
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => '');
      if (!token) {
        setOcrDraftStatus('');
        return;
      }
      const res = await fetch('/api/mail/ocr-extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ image: dataUrl, direction: 'outgoing' }),
      });
      const j = await res.json().catch(() => null);
      if (res.ok && j?.ok && j?.fields) {
        const f = j.fields;
        setNewDraft((prev) => ({
          ...prev,
          subject: prev.subject.trim() ? prev.subject : (f.subject || ''),
          to: prev.to.trim() ? prev.to : (f.party || ''),
        }));
        setOcrDraftStatus('تمت قراءة الكتاب وتعبئة الحقول تلقائياً ✓');
      } else {
        setOcrDraftStatus('تم إرفاق الكتاب بنجاح — يمكنك إكمال الحقول');
      }
    } catch {
      setOcrDraftStatus('تم إرفاق الكتاب بنجاح');
    } finally {
      setOcrDraftBusy(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressDocumentScan(file);
      setDraftAttachment(compressed);
      void runAutoReadDraft(compressed);
    } catch (err) {
      console.error(err);
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = reader.result as string;
        setDraftAttachment(res);
        void runAutoReadDraft(res);
      };
      reader.readAsDataURL(file);
    }
  };

  const isProgrammer = useMemo(() => isProgrammerRole(profile || user), [profile, user]);

  const handleDeleteMail = async (mailId: string, mailNumberOrSubject?: string) => {
    if (!isProgrammer) {
      globalShowAlert('عذراً، حذف البريد محصور بالمبرمج فقط لإجراء التجارب والاختبارات', 'warning');
      return;
    }
    const label = mailNumberOrSubject ? `الكتاب (${mailNumberOrSubject})` : 'هذا الكتاب الصادر';
    globalShowConfirm(`هل أنت متأكد من حذف ${label} نهائياً؟\n(هذه الصلاحية مفعلة حصراً للمبرمج لأغراض التجارب والاختبارات)`, async () => {
      try {
        await deleteDoc(doc(db, 'admin_mail', mailId));
        if (viewMail?.id === mailId) {
          setViewMail(null);
          setShowReturnInput(false);
        }
        soundEffects.playSuccessChime();
        globalShowAlert('تم حذف الكتاب الصادر بنجاح (صلاحية المبرمج)', 'success');
        await logActivity(profile || user, 'حذف كتاب صادر', `قام المبرمج بحذف ${label} [معرف: ${mailId}]`, { mailId, mailNumberOrSubject });
      } catch (error: any) {
        console.error('Error deleting outgoing mail:', error);
        globalShowAlert('تعذر حذف الكتاب: ' + (error?.message || 'خطأ في الصلاحيات'), 'error');
      }
    });
  };

  if (loading) {
    return (
      <div className="p-16 flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-sm font-bold text-slate-500">جاري تحميل سجل البريد الصادر لمدير القسم...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300" dir="rtl">
      
      {/* ── Top Header & KPI Summary ── */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
              <FileSignature className="w-7 h-7 text-cyan-500" />
              <span>البريد الصادر وتوقيع مدير القسم</span>
            </h2>
            <span className="px-3 py-1 rounded-full text-xs font-black bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30">
              متابعة التوقيع والخروج من القسم
            </span>
          </div>
          <p className="text-xs sm:text-sm font-bold text-slate-500 dark:text-slate-400 mt-1">
            استعراض مسودات الكتب الصادرة المرفوعة من كافة الشعب، التوقيع والمصادقة، والمتابعة حتى منح رقم الصادر والتصدير الرسمي.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black text-xs sm:text-sm shadow-lg shadow-cyan-600/25 transition-all flex items-center gap-2 flex-shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إرفاق كتاب صادر للتوقيع</span>
          </button>
        </div>
      </div>

      {/* ── KPI Counter Cards ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        
        {/* 1. بانتظار التوقيع */}
        <div 
          onClick={() => setStatusFilter('awaiting_sign')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${
            statusFilter === 'awaiting_sign'
              ? 'bg-rose-500/15 border-rose-500/50 shadow-lg shadow-rose-500/10'
              : 'bg-white/60 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 hover:border-rose-400/50'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-rose-600 dark:text-rose-400">بانتظار توقيع المدير</span>
            <span className="p-2 rounded-xl bg-rose-500/10 text-rose-500">
              <FileSignature className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-2xl sm:text-3xl font-black text-rose-600 dark:text-rose-400 font-mono">
              {metrics.awaitingSign}
            </span>
            <span className="text-[11px] font-bold text-slate-400">كتاب يحتاج توقيع</span>
          </div>
          {metrics.awaitingSign > 0 && (
            <span className="inline-block mt-2 text-[10px] font-black text-rose-500 bg-rose-500/10 px-2 py-0.5 rounded-md animate-pulse">
              يتطلب إجراء المدير
            </span>
          )}
        </div>

        {/* 2. موقع قيد رقم الصادر */}
        <div 
          onClick={() => setStatusFilter('signed_pending')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${
            statusFilter === 'signed_pending'
              ? 'bg-amber-500/15 border-amber-500/50 shadow-lg shadow-amber-500/10'
              : 'bg-white/60 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 hover:border-amber-400/50'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-amber-600 dark:text-amber-400">موقع ومحال للصادر</span>
            <span className="p-2 rounded-xl bg-amber-500/10 text-amber-500">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400 font-mono">
              {metrics.signedPending}
            </span>
            <span className="text-[11px] font-bold text-slate-400">بانتظار منح الرقم</span>
          </div>
          <span className="inline-block mt-2 text-[10px] font-bold text-slate-400">
            لدى وحدة الصادر بشعبة الإدارة
          </span>
        </div>

        {/* 3. صادر رسمي خرج من القسم */}
        <div 
          onClick={() => setStatusFilter('issued')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${
            statusFilter === 'issued'
              ? 'bg-emerald-500/15 border-emerald-500/50 shadow-lg shadow-emerald-500/10'
              : 'bg-white/60 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 hover:border-emerald-400/50'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">صادر رسمي منجز</span>
            <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500">
              <CheckCircle className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
              {metrics.issued}
            </span>
            <span className="text-[11px] font-bold text-slate-400">خرج من القسم</span>
          </div>
          <span className="inline-block mt-2 text-[10px] font-bold text-emerald-600/80 dark:text-emerald-400/80">
            برقم وتاريخ صادر رسمي
          </span>
        </div>

        {/* 4. إجمالي الصادر */}
        <div 
          onClick={() => setStatusFilter('all')}
          className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${
            statusFilter === 'all'
              ? 'bg-cyan-500/15 border-cyan-500/50 shadow-lg shadow-cyan-500/10'
              : 'bg-white/60 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/80 hover:border-cyan-400/50'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-cyan-600 dark:text-cyan-400">إجمالي الكتب الصادرة</span>
            <span className="p-2 rounded-xl bg-cyan-500/10 text-cyan-500">
              <Send className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-2xl sm:text-3xl font-black text-cyan-600 dark:text-cyan-400 font-mono">
              {metrics.total}
            </span>
            <span className="text-[11px] font-bold text-slate-400">معاملة صادر</span>
          </div>
          <span className="inline-block mt-2 text-[10px] font-bold text-slate-400">
            كافة المسودات والمعاملات
          </span>
        </div>

      </div>

      {/* ── Toolbar: Filters & Search ── */}
      <div className="bg-white/60 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        
        {/* Status Tab Buttons */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setStatusFilter('awaiting_sign')}
            className={`px-3.5 py-1.5 rounded-xl font-black text-xs transition-all flex items-center gap-1.5 ${
              statusFilter === 'awaiting_sign'
                ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 hover:bg-rose-500/20'
            }`}
          >
            <span>✍️ بانتظار توقيع المدير</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 font-mono">
              {metrics.awaitingSign}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('signed_pending')}
            className={`px-3.5 py-1.5 rounded-xl font-black text-xs transition-all flex items-center gap-1.5 ${
              statusFilter === 'signed_pending'
                ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30'
                : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 hover:bg-amber-500/20'
            }`}
          >
            <span>⏳ موقع ومحال للصادر</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 font-mono">
              {metrics.signedPending}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('issued')}
            className={`px-3.5 py-1.5 rounded-xl font-black text-xs transition-all flex items-center gap-1.5 ${
              statusFilter === 'issued'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20'
            }`}
          >
            <span>✅ صادر رسمي (خرج من القسم)</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 font-mono">
              {metrics.issued}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3.5 py-1.5 rounded-xl font-black text-xs transition-all ${
              statusFilter === 'all'
                ? 'bg-slate-800 text-white dark:bg-white dark:text-slate-900 shadow-md'
                : 'bg-slate-100 dark:bg-slate-700/60 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            الكل ({metrics.total})
          </button>
        </div>

        {/* Search & Department Dropdown */}
        <div className="flex items-center gap-2 flex-wrap md:flex-nowrap">
          {/* Branch Filter */}
          <select
            value={deptFilter}
            onChange={e => setDeptFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
          >
            <option value="all">كافة الشعب المصدرة</option>
            {departmentsList.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          {/* Search Input */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="بحث بالموضوع، الجهة، المعد، الرقم..."
              className="w-full h-10 pr-9 pl-3 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

      </div>

      {/* ── Mail Cards Grid / List ── */}
      {filteredMail.length === 0 ? (
        <div className="p-12 text-center bg-white/40 dark:bg-slate-900/40 rounded-3xl border border-slate-200 dark:border-slate-800">
          <Send className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h4 className="text-base font-black text-slate-700 dark:text-slate-300">لا توجد كتب صادرة مطابقة</h4>
          <p className="text-xs text-slate-400 font-bold mt-1">
            {statusFilter === 'awaiting_sign'
              ? 'رائع! لا توجد كتب صادرة بانتظار توقيع ومصادقة مدير القسم حالياً.'
              : 'جرب تغيير فلاتر التصفية أو البحث أعلاه.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredMail.map((m) => {
            const isAwaitingSign = isAwaitingDirectorStage(m);
            const isSignedPending = m.managerSignature && !m.isIssued;
            const isIssued = m.isIssued === true || m.stage === 'archived_outgoing';

            return (
              <div
                key={m.id}
                onClick={() => setViewMail(m)}
                className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer bg-white/80 dark:bg-slate-900/80 hover:shadow-lg ${
                  isAwaitingSign
                    ? 'border-rose-400/50 hover:border-rose-500 bg-rose-50/10'
                    : isSignedPending
                    ? 'border-amber-400/40 hover:border-amber-500'
                    : 'border-slate-200 dark:border-slate-700/80 hover:border-cyan-500/50'
                }`}
              >
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                  
                  {/* Right side: Subject, Party, Metadata */}
                  <div className="space-y-2 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Status Badge */}
                      {isAwaitingSign && (
                        <span className="px-2.5 py-0.5 rounded-lg text-xs font-black bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 flex items-center gap-1">
                          <FileSignature className="w-3.5 h-3.5" />
                          <span>بانتظار توقيع ومصادقة مدير القسم</span>
                        </span>
                      )}
                      {isSignedPending && (
                        <span className="px-2.5 py-0.5 rounded-lg text-xs font-black bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          <span>موقع من المدير • محال لوحدة الصادر بشعبة الإدارة</span>
                        </span>
                      )}
                      {isIssued && (
                        <span className="px-2.5 py-0.5 rounded-lg text-xs font-black bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>صادر رسمي (خرج من القسم)</span>
                        </span>
                      )}

                      {/* Source Department */}
                      <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center gap-1">
                        <Building2 className="w-3 h-3 text-cyan-500" />
                        <span>{m.sourceDepartment || 'عام'}</span>
                      </span>

                      {/* Official or Draft Number */}
                      <span className="px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-500">
                        {isIssued ? `رقم الصادر: ${m.number}` : 'مسودة قيد التوقيع'}
                      </span>

                      {m.officialDocData && (
                        <span className="px-2.5 py-0.5 rounded-lg text-xs font-black bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30 flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5" />
                          <span>{m.officialDocData.titleBadge || 'مستند Word معتمد'}</span>
                        </span>
                      )}
                    </div>

                    {/* Subject */}
                    <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug">
                      {m.subject}
                    </h3>

                    {/* Party & Preparer */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-bold">
                      <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300">
                        <span className="text-slate-400">إلى الجهة:</span>
                        <span className="font-black text-cyan-600 dark:text-cyan-400">{m.party || m.to || 'غير محدد'}</span>
                      </span>
                      {m.preparedBy && (
                        <span className="flex items-center gap-1">
                          <User className="w-3 h-3 text-slate-400" />
                          <span>إعداد: {m.preparedBy}</span>
                        </span>
                      )}
                      {m.originMailSubject && (
                        <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
                          <CornerDownLeft className="w-3 h-3" />
                          <span>إجابة على كتاب وارد: ({m.originMailSubject})</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Left side: Date & Action button */}
                  <div className="flex sm:flex-row lg:flex-col items-end justify-between w-full lg:w-auto gap-3 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-mono text-slate-400 font-bold whitespace-nowrap">
                      {m.date || (m.timestamp?.seconds ? new Date(m.timestamp.seconds * 1000).toISOString().split('T')[0] : '')}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setViewMail(m);
                      }}
                      className={`px-4 py-2 rounded-xl font-black text-xs transition-all flex items-center gap-1.5 whitespace-nowrap ${
                        isAwaitingSign
                          ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-600/30 animate-pulse'
                          : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {isAwaitingSign ? (
                        <>
                          <FileSignature className="w-4 h-4" />
                          <span>مراجعة وتوقيع المدير</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-4 h-4" />
                          <span>عرض الكتاب وتفاصيله</span>
                        </>
                      )}
                    </button>
                    {isProgrammer && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteMail(m.id, m.number || m.subject);
                        }}
                        className="p-2 bg-rose-500/10 text-rose-500 hover:bg-rose-600 hover:text-white rounded-xl transition-colors shadow-sm"
                        title="حذف هذا الكتاب نهائياً (صلاحية المبرمج للتجارب)"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Review & Signature Modal (Portaled to document.body) ── */}
      {mounted && typeof document !== 'undefined' && viewMail && createPortal(
        <div 
          className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in"
          dir="rtl"
          onClick={() => {
            setViewMail(null);
            setShowReturnInput(false);
          }}
        >
          <div 
            className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-hidden border border-slate-300 dark:border-slate-700 flex flex-col animate-in zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-[#0d2117]">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20">
                  <FileSignature className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <span>مراجعة وتوقيع الكتاب الصادر</span>
                    {viewMail.isIssued && (
                      <span className="px-2 py-0.5 rounded-lg text-xs bg-emerald-500/10 text-emerald-600 border border-emerald-500/30">
                        صادر رسمي منجز
                      </span>
                    )}
                  </h3>
                  <p className="text-xs font-bold text-slate-500">
                    الشعبة المنشئة: {viewMail.sourceDepartment || 'عام'} • إعداد: {viewMail.preparedBy || 'موظف'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isProgrammer && (
                  <button
                    type="button"
                    onClick={() => handleDeleteMail(viewMail.id, viewMail.number || viewMail.subject)}
                    className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-600 text-rose-600 hover:text-white rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 border border-rose-500/30 shadow-sm"
                    title="حذف هذا الكتاب نهائياً (صلاحية المبرمج للتجارب)"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>حذف الكتاب (المبرمج)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setViewMail(null);
                    setShowReturnInput(false);
                  }}
                  className="p-2 text-slate-400 hover:text-rose-500 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-6 overflow-y-auto custom-scrollbar space-y-6 text-sm">
              
              {/* Information Card */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
                  <div>
                    <span className="text-slate-400 font-bold block text-xs">موضوع الكتاب الصادر:</span>
                    <span className="text-base font-black text-slate-900 dark:text-white mt-0.5 block">{viewMail.subject}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-bold block text-xs">الجهة الموجه إليها:</span>
                    <span className="text-base font-black text-cyan-600 dark:text-cyan-400 mt-0.5 block">{viewMail.party || viewMail.to || 'غير محدد'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60 text-xs">
                  <div>
                    <span className="text-slate-400 font-bold block text-[10px]">الشعبة المنشئة</span>
                    <span className="font-bold text-slate-700 dark:text-slate-200">{viewMail.sourceDepartment}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-bold block text-[10px]">المعد</span>
                    <span className="font-bold text-slate-700 dark:text-slate-200">{viewMail.preparedBy}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-bold block text-[10px]">التاريخ</span>
                    <span className="font-mono font-bold text-slate-700 dark:text-slate-200">{viewMail.date}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-bold block text-[10px]">رقم الصادر</span>
                    <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                      {viewMail.isIssued ? viewMail.number : 'قيد الإصدار'}
                    </span>
                  </div>
                </div>

                {viewMail.employeeNotes && (
                  <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60 text-xs">
                    <span className="text-slate-400 font-bold block mb-1">ملاحظات المسودة من المعد:</span>
                    <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 font-bold">
                      {viewMail.employeeNotes}
                    </div>
                  </div>
                )}
              </div>

              {/* Status Banner: If Director already signed */}
              {viewMail.managerSignature && (
                <div className="p-5 rounded-2xl bg-cyan-50 dark:bg-cyan-950/20 border border-cyan-300 dark:border-cyan-800/40 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-600 dark:text-cyan-400 flex-shrink-0">
                      <ShieldCheck className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-cyan-900 dark:text-cyan-200">
                        الكتاب مصادق وموقع إلكترونياً من مدير القسم
                      </h4>
                      <p className="text-xs font-bold text-slate-600 dark:text-slate-400 mt-0.5">
                        {viewMail.managerSignature.name} • {viewMail.managerSignature.title}
                      </p>
                      <p className="text-[11px] text-cyan-700 dark:text-cyan-300 font-bold mt-1">
                        توجيه المدير: &quot;{viewMail.managerSignature.notes}&quot;
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {viewMail.managerSignature.signatureImage ? (
                      <OfficialSignatureStamp
                        signatureImage={viewMail.managerSignature.signatureImage}
                        signerName={viewMail.managerSignature.name}
                        signerTitle={viewMail.managerSignature.title}
                        timestamp={viewMail.managerSignature.timestamp}
                        compact
                      />
                    ) : (
                      <div className="text-left font-mono text-[11px] text-slate-500 dark:text-slate-400 p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-cyan-500/20">
                        <div>{new Date(viewMail.managerSignature.timestamp).toLocaleString('ar-IQ')}</div>
                        <div className="text-cyan-600 dark:text-cyan-400 font-bold">توقيع معتمد إلكترونياً</div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Status Banner: If issued with official number */}
              {viewMail.isIssued && (
                <div className="p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-300 dark:border-emerald-800/40 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400 flex-shrink-0">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-emerald-900 dark:text-emerald-200">
                        تم تصدير الكتاب وخروجه من القسم رسمياً
                      </h4>
                      <p className="text-xs font-bold text-slate-600 dark:text-slate-400 mt-0.5">
                        رقم الصادر الرسمي: <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">{viewMail.number}</span> • التاريخ: <span className="font-mono">{viewMail.date}</span>
                      </p>
                      {viewMail.dispatchMethod && (
                        <p className="text-[11px] text-slate-500 mt-1">
                          طريقة الإرسال: {viewMail.dispatchMethod} • الموظف المصدّر: {viewMail.issuedBy || 'وحدة الصادر'}
                        </p>
                      )}
                    </div>
                  </div>

                  <span className="px-3 py-1 rounded-xl bg-emerald-600 text-white font-black text-xs shadow-md">
                    مؤرشف ومصدر رسمياً
                  </span>
                </div>
              )}

              {/* Official Word Document Data Box (نموذج Word الرسمي المعتمد IMS/04/F2) */}
              {viewMail.officialDocData ? (
                <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/40 dark:to-indigo-950/40 border-2 border-blue-400/40 dark:border-blue-500/40 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black text-lg shadow-md flex-shrink-0">
                      W
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white text-[11px] font-black">
                          {viewMail.officialDocData.titleBadge}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {viewMail.officialDocData.isoDocCode || 'Doc. No. IMS/04/F2'} Rev {viewMail.officialDocData.revisionNo || '01'} {viewMail.officialDocData.revisionYear || '2026'}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-800 dark:text-white mt-1">
                        الموقع الرسمي: <span className="font-black text-blue-600 dark:text-blue-400">{viewMail.officialDocData.signerName}</span> ({viewMail.officialDocData.signerTitle})
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingOfficialDoc(viewMail.officialDocData);
                        setEditingMailId(viewMail.id);
                        setShowOfficialModal(true);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                    >
                      <Eye className="w-4 h-4 text-cyan-400" />
                      <span>معاينة وتعديل Word</span>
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
                <div className="p-3.5 bg-slate-100 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-500 flex-shrink-0" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      يمكن تحويل أو ربط هذا الكتاب بقالب Word المعتمد أصولياً (كود IMS/04/F2)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const dType: OfficialDocType = 'dept_memo';
                      const template = { ...OFFICIAL_TEMPLATES[dType] };
                      const signer = getSignerForDepartment('مكتب مدير القسم', dType);
                      setEditingOfficialDoc({
                        ...template,
                        sourceDepartment: 'قسم التنسيق والمتابعة المركزي',
                        targetParty: viewMail.party || viewMail.to || template.targetParty,
                        subject: viewMail.subject || template.subject,
                        outgoingNumber: viewMail.number || '',
                        outgoingDate: viewMail.date || new Date().toISOString().split('T')[0],
                        bodyText: viewMail.employeeNotes || template.bodyText,
                        signerName: signer.name,
                        signerTitle: signer.title,
                        signerRoleType: signer.roleType
                      });
                      setEditingMailId(viewMail.id);
                      setShowOfficialModal(true);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-cyan-200" />
                    <span>إنشاء وثيقة Word معتمدة</span>
                  </button>
                </div>
              )}

              {/* Document Scanned Attachment */}
              {viewMail.attachment ? (
                <div className="space-y-2">
                  <h4 className="text-xs font-black text-slate-700 dark:text-slate-300">مرفق ومستند الكتاب الصادر:</h4>
                  <DocumentZoomViewer 
                    src={viewMail.attachment} 
                    alt={`كتاب صادر: ${viewMail.subject}`}
                    filename={`كتاب_صادر_${viewMail.number || 'مسودة'}`}
                  />
                </div>
              ) : (
                <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-400 font-bold text-xs">
                  لا يوجد مستند ضوئي مرفق مع هذه المسودة (تم إعدادها نصياً).
                </div>
              )}

              {/* ── Director Signature Action Box (When awaiting signature) ── */}
              {!viewMail.managerSignature && (
                <div className="p-5 rounded-2xl bg-gradient-to-br from-cyan-500/10 via-slate-50 to-blue-500/10 dark:from-cyan-950/20 dark:via-slate-900 dark:to-blue-950/20 border-2 border-cyan-500/40 space-y-4">
                  <div className="flex items-center gap-2.5">
                    <FileSignature className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
                    <h4 className="text-sm font-black text-slate-900 dark:text-white">
                      المصادقة والتوقيع الإلكتروني لمدير القسم
                    </h4>
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1.5">
                      توجيه وملاحظة التوقيع (يظهر في سجلات الصادر والشعبة):
                    </label>
                    <input
                      type="text"
                      value={signNote}
                      onChange={e => setSignNote(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
                      placeholder="مثال: موافق للتصدير حسب الأصول والضوابط"
                    />
                  </div>

                  {/* معاينة وإرفاق التوقيع الرسمي عند الموافقة على الملف */}
                  <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-cyan-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 flex-wrap">
                      <label className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={attachOutgoingSignature}
                          onChange={(e) => setAttachOutgoingSignature(e.target.checked)}
                          className="w-4 h-4 rounded accent-cyan-600"
                        />
                        <span>إرفاق التوقيع الرسمي بعد الموافقة على الملف</span>
                      </label>
                      <OfficialSignatureButton user={user} profile={profile} compact label={signatureUrl ? 'تحديث التوقيع' : 'إرفاق توقيعي'} />
                    </div>
                    {attachOutgoingSignature && signatureUrl && (
                      <div className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-inner">
                        <img src={signatureUrl} alt="التوقيع الرسمي" className="max-h-12 max-w-[160px] object-contain" />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isSigning}
                        onClick={() => handleSignOutgoing(viewMail)}
                        className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black text-xs sm:text-sm shadow-lg shadow-cyan-600/30 transition-all flex items-center gap-2 disabled:opacity-50"
                      >
                        <FileSignature className="w-4 h-4" />
                        <span>{isSigning ? 'جاري التوقيع...' : '✍️ توقيع ومصادقة الكتاب وإحالته لوحدة الصادر'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowReturnInput(!showReturnInput)}
                        className="px-4 py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 font-black text-xs transition-colors"
                      >
                        ↩️ إعادة للشعبة للتعديل
                      </button>
                    </div>

                    <span className="text-[11px] text-slate-400 font-bold">
                      سيتم تحويل الكتاب فوراً إلى وحدة الصادر بشعبة الإدارة
                    </span>
                  </div>

                  {/* Return for Amendment Form */}
                  {showReturnInput && (
                    <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 space-y-3 animate-in fade-in">
                      <label className="block text-xs font-black text-rose-700 dark:text-rose-300">
                        سبب الإعادة وملاحظات التعديل المطلوبة من الشعبة:
                      </label>
                      <textarea
                        rows={2}
                        value={returnNote}
                        onChange={e => setReturnNote(e.target.value)}
                        placeholder="اكتب ملاحظاتك للشعبة المنشئة (مثال: يرجى تعديل الصياغة أو إضافة أوليات المعاملة)..."
                        className="w-full p-3 rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowReturnInput(false)}
                          className="px-4 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                        >
                          إلغاء
                        </button>
                        <button
                          type="button"
                          disabled={isReturning}
                          onClick={() => handleReturnForAmendment(viewMail)}
                          className="px-4 py-1.5 rounded-lg text-xs font-black bg-rose-600 hover:bg-rose-500 text-white shadow-md disabled:opacity-50"
                        >
                          {isReturning ? 'جاري الإعادة...' : 'تأكيد الإعادة للشعبة'}
                        </button>
                      </div>
                    </div>
                  )}

                </div>
              )}

            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-[#0d2117]">
              <span className="text-xs font-mono text-slate-400 font-bold">
                معرف الكتاب: {viewMail.id}
              </span>
              <button
                type="button"
                onClick={() => {
                  setViewMail(null);
                  setShowReturnInput(false);
                }}
                className="px-5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-black text-xs transition-colors"
              >
                إغلاق
              </button>
            </div>

          </div>
        </div>,
        document.body
      )}

      {/* ── Create New Outgoing Draft by Director Modal (Portaled) ── */}
      {mounted && typeof document !== 'undefined' && showCreateModal && createPortal(
        <div 
          className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in"
          dir="rtl"
          onClick={() => setShowCreateModal(false)}
        >
          <div 
            className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-xl max-h-[92vh] overflow-hidden border border-slate-300 dark:border-slate-700 flex flex-col animate-in zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-[#0d2117]">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
                  <Plus className="w-5 h-5" />
                </div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  إنشاء كتاب صادر جديد من مدير القسم
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateDraft} className="p-6 space-y-4 overflow-y-auto custom-scrollbar text-xs sm:text-sm">
              <div>
                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                  موضوع الكتاب الصادر <span className="text-rose-500">*</span>:
                </label>
                <input
                  type="text"
                  required
                  value={newDraft.subject}
                  onChange={e => setNewDraft({ ...newDraft, subject: e.target.value })}
                  placeholder="مثال: تزويد بموقف المحطات والوقود الأسبوعي..."
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                  الجهة الموجه إليها الكتاب <span className="text-rose-500">*</span>:
                </label>
                <input
                  type="text"
                  required
                  value={newDraft.to}
                  onChange={e => setNewDraft({ ...newDraft, to: e.target.value })}
                  placeholder="مثال: مكتب السيد وكيل الوزارة لشؤون التوزيع / هيأة توزيع بغداد..."
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                  ملاحظات أو نص موجز:
                </label>
                <textarea
                  rows={2}
                  value={newDraft.notes}
                  onChange={e => setNewDraft({ ...newDraft, notes: e.target.value })}
                  placeholder="أي توجيهات خاصة أو ملاحظات..."
                  className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              {/* Upload Attachment */}
              <div>
                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1.5">
                  مرفق الكتاب (سكنر أو إرفاق يدوي — يُقرأ تلقائياً):
                </label>
                <ScanButton
                  onScanned={(img) => {
                    setDraftAttachment(img);
                    void runAutoReadDraft(img);
                  }}
                  className="w-full mb-2"
                />
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={handleFileUpload}
                  className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-black file:bg-cyan-500/10 file:text-cyan-600 hover:file:bg-cyan-500/20"
                />
                {ocrDraftStatus && (
                  <p className={`text-[11px] font-bold mt-1.5 ${ocrDraftBusy ? 'text-cyan-500 animate-pulse' : 'text-emerald-500'}`}>
                    {ocrDraftStatus}
                  </p>
                )}
              </div>

              {/* Sign Immediately Option + Official Signature */}
              <div className="p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-black text-slate-900 dark:text-white block">
                      توقيع ومصادقة فورية من مدير القسم
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      يتم تحويل الكتاب فوراً لوحدة الصادر بشعبة الإدارة للتصدير
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={newDraft.signImmediately}
                    onChange={e => setNewDraft({ ...newDraft, signImmediately: e.target.checked })}
                    className="w-5 h-5 rounded-md accent-cyan-600 cursor-pointer"
                  />
                </div>
                <div className="pt-2 border-t border-cyan-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <label className="flex items-center gap-1.5 text-xs font-black text-slate-800 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={attachOutgoingSignature}
                        onChange={e => setAttachOutgoingSignature(e.target.checked)}
                        className="w-4 h-4 rounded accent-cyan-600"
                      />
                      <span>إرفاق التوقيع الرسمي</span>
                    </label>
                    <OfficialSignatureButton user={user} profile={profile} compact label={signatureUrl ? 'تغيير التوقيع' : 'إضافة توقيعي'} />
                  </div>
                  {attachOutgoingSignature && signatureUrl && (
                    <div className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 flex items-center justify-center">
                      <img src={signatureUrl} alt="التوقيع الرسمي" className="max-h-9 max-w-[130px] object-contain" />
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={creatingDraft}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black text-xs shadow-lg shadow-cyan-600/30 disabled:opacity-50"
                >
                  {creatingDraft ? 'جاري الحفظ...' : 'حفظ وإرسال الكتاب'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* مودال المحرر والمخاطبات الرسمية المعتمدة بنموذج Word كود IMS/04/F2 */}
      <OfficialDocumentModal
        isOpen={showOfficialModal || !!editingOfficialDoc}
        onClose={() => {
          setShowOfficialModal(false);
          setEditingOfficialDoc(null);
          setEditingMailId(null);
        }}
        defaultDepartment="قسم التنسيق والمتابعة المركزي"
        initialDocType="dept_memo"
        initialData={editingOfficialDoc}
        onSaveToSystem={handleSaveOfficialDocFromManager}
        theme="dark"
      />

    </div>
  );
}
