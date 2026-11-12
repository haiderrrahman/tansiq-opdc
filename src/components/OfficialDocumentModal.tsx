"use client";

import React, { useState, useEffect } from 'react';
import { 
  FileText, Download, Printer, Send, X, Plus, Trash2, Edit3, Eye, 
  CheckCircle2, Sparkles, Building2, User, Calendar, ShieldCheck, 
  HelpCircle, ChevronDown, Table2, Layers, ArrowRight
} from 'lucide-react';
import { 
  OfficialDocType, OfficialDocumentData, OFFICIAL_TEMPLATES, 
  getSignerForDepartment, exportOfficialDocx, printOfficialDocumentDirect, DistributionItem, TableRowData
} from '@/lib/officialDocumentTemplates';
import { ALL_DEPARTMENTS, DIVISION_HEADS, normalizeDepartmentName } from '@/lib/departments';
import { globalShowAlert } from '@/components/UIProvider';
import { soundEffects } from '@/lib/soundEffects';

interface OfficialDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultDepartment?: string;
  initialDocType?: OfficialDocType;
  initialSubject?: string;
  initialParty?: string;
  initialOutgoingNumber?: string;
  initialData?: OfficialDocumentData | null;
  onSaveToSystem?: (docData: OfficialDocumentData) => Promise<void>;
  theme?: string;
}

export default function OfficialDocumentModal({
  isOpen,
  onClose,
  defaultDepartment = 'شعبة المتابعة اللوجستية',
  initialDocType = 'div_memo',
  initialSubject = '',
  initialParty = '',
  initialOutgoingNumber = '',
  initialData = null,
  onSaveToSystem,
  theme = 'dark'
}: OfficialDocumentModalProps) {
  const [docType, setDocType] = useState<OfficialDocType>(initialDocType);
  const [activeTab, setActiveTab] = useState<'preview' | 'edit'>('preview');
  const [isExporting, setIsExporting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Initializing state from template
  const [docData, setDocData] = useState<OfficialDocumentData>(() => {
    if (initialData) return { ...initialData };
    const base = { ...OFFICIAL_TEMPLATES[initialDocType] };
    const signer = getSignerForDepartment(defaultDepartment, initialDocType);
    return {
      ...base,
      sourceDepartment: defaultDepartment,
      targetParty: initialParty || base.targetParty,
      subject: initialSubject || base.subject,
      outgoingNumber: initialOutgoingNumber || '',
      outgoingDate: new Date().toISOString().split('T')[0],
      signerName: signer.name,
      signerTitle: signer.title,
      signerRoleType: signer.roleType
    };
  });

  // Sync state whenever modal opens or initial data changes
  useEffect(() => {
    if (isOpen) {
      if (initialData) {
        setDocData({ ...initialData });
        setDocType(initialData.docType);
      } else {
        const base = { ...OFFICIAL_TEMPLATES[initialDocType] };
        const signer = getSignerForDepartment(defaultDepartment, initialDocType);
        setDocType(initialDocType);
        setDocData({
          ...base,
          sourceDepartment: defaultDepartment,
          targetParty: initialParty || base.targetParty,
          subject: initialSubject || base.subject,
          outgoingNumber: initialOutgoingNumber || '',
          outgoingDate: new Date().toISOString().split('T')[0],
          signerName: signer.name,
          signerTitle: signer.title,
          signerRoleType: signer.roleType
        });
      }
    }
  }, [isOpen, initialData, initialDocType, defaultDepartment, initialSubject, initialParty, initialOutgoingNumber]);

  // Handle template selection change
  const handleSelectTemplate = (type: OfficialDocType) => {
    setDocType(type);
    const base = { ...OFFICIAL_TEMPLATES[type] };
    const signer = getSignerForDepartment(docData.sourceDepartment, type);
    
    // Auto-adjust target party if internal memo vs division study
    let adjustedTarget = base.targetParty;
    if (type === 'div_study') {
      adjustedTarget = 'السيد مدير القسم المحترم';
    } else if (type === 'dept_study') {
      adjustedTarget = 'السيد المدير العام المحترم';
    }

    setDocData(prev => ({
      ...base,
      sourceDepartment: ['dept_memo', 'dept_study', 'dept_cable'].includes(type) ? 'قسم التنسيق والمتابعة المركزي' : prev.sourceDepartment,
      targetParty: adjustedTarget,
      subject: prev.subject && prev.subject !== OFFICIAL_TEMPLATES[docType].subject ? prev.subject : base.subject,
      outgoingNumber: prev.outgoingNumber,
      outgoingDate: prev.outgoingDate || new Date().toISOString().split('T')[0],
      signerName: signer.name,
      signerTitle: signer.title,
      signerRoleType: signer.roleType
    }));
    soundEffects.playBlipSound();
  };

  if (!isOpen) return null;

  // Add / Remove distribution item
  const handleAddDistributionItem = () => {
    setDocData(prev => ({
      ...prev,
      distributionList: [
        ...prev.distributionList,
        { target: '', purpose: 'للتفضل بالاطلاع... مع وافر الاحترام.' }
      ]
    }));
  };

  const handleRemoveDistributionItem = (idx: number) => {
    setDocData(prev => ({
      ...prev,
      distributionList: prev.distributionList.filter((_, i) => i !== idx)
    }));
  };

  const handleUpdateDistributionItem = (idx: number, field: keyof DistributionItem, val: string) => {
    setDocData(prev => {
      const list = [...prev.distributionList];
      list[idx] = { ...list[idx], [field]: val };
      return { ...prev, distributionList: list };
    });
  };

  // Add / Remove table row
  const handleAddTableRow = () => {
    setDocData(prev => ({
      ...prev,
      includeTable: true,
      tableRows: [
        ...(prev.tableRows || []),
        { col1: '', col2: '', col3: '' }
      ]
    }));
  };

  const handleRemoveTableRow = (idx: number) => {
    setDocData(prev => ({
      ...prev,
      tableRows: (prev.tableRows || []).filter((_, i) => i !== idx)
    }));
  };

  const handleUpdateTableRow = (idx: number, colKey: keyof TableRowData, val: string) => {
    setDocData(prev => {
      const rows = [...(prev.tableRows || [])];
      rows[idx] = { ...rows[idx], [colKey]: val };
      return { ...prev, tableRows: rows };
    });
  };

  // Direct DOCX Download
  const handleDownloadDocx = async () => {
    setIsExporting(true);
    try {
      await exportOfficialDocx(docData);
      soundEffects.playSuccessChime();
      globalShowAlert('تم توليد وتحميل ملف Word (.docx) المعتمد بنجاح!', 'success');
    } catch (err: any) {
      console.error(err);
      globalShowAlert('حدث خطأ أثناء تصدير ملف Word: ' + err.message, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  // Direct Print
  const handlePrint = () => {
    soundEffects.playBlipSound();
    printOfficialDocumentDirect(docData);
  };

  // تنزيل النموذج الفارغ الأصلي المعتمد (مذكرة داخلية فارغة.docx) كما هو مباشرة
  const handleDownloadBlankOriginal = () => {
    soundEffects.playBlipSound();
    const a = document.createElement('a');
    a.href = '/docx-assets/blank_memo_template.docx';
    a.download = 'مذكرة داخلية فارغة.docx';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    globalShowAlert('تم تنزيل ملف النموذج الفارغ الأصلي المعتمد (Word) بنجاح!', 'success');
  };

  // Save / Dispatch to system
  const handleSave = async () => {
    if (!docData.subject.trim() || !docData.targetParty.trim()) {
      globalShowAlert('يرجى التأكد من كتابة الموضوع والجهة الموجه إليها', 'warning');
      return;
    }
    if (onSaveToSystem) {
      setIsSaving(true);
      try {
        await onSaveToSystem(docData);
        soundEffects.playSuccessChime();
        onClose();
      } catch (err: any) {
        console.error(err);
        globalShowAlert('تعذر الحفظ في النظام: ' + err.message, 'error');
      } finally {
        setIsSaving(false);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200">
      <div 
        className="w-full max-w-5xl max-h-[96vh] bg-white dark:bg-[#0d2117] border border-slate-300 dark:border-slate-700/80 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-right"
        dir="rtl"
      >
        {/* Top Modal Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white flex items-center justify-between border-b border-white/10 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-cyan-300">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black flex items-center gap-2">
                <span>محرر الكتب والمذكرات والمطالعات الرسمية المعتمدة (Word)</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-bold">
                  IMS/04/F2
                </span>
              </h3>
              <p className="text-xs text-slate-300 font-medium">
                نماذج وقوالب مطابقة 100% للكتب والمذكرات والمطالعات الرسمية مع تصدير Word وطباعة فورية
              </p>
            </div>
          </div>

          <button 
            type="button" 
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Template Selector Bar */}
        <div className="p-3 bg-slate-100 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto flex-shrink-0">
          <span className="text-xs font-black text-slate-500 dark:text-slate-400 whitespace-nowrap pl-2">
            اختر النموذج:
          </span>

          {/* 1. مذكرة قسم */}
          <button
            type="button"
            onClick={() => handleSelectTemplate('dept_memo')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              docType === 'dept_memo'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-cyan-400" />
            <span>مذكرة قسم للهيئات والأقسام</span>
          </button>

          {/* 2. مطالعة قسم للمدير العام */}
          <button
            type="button"
            onClick={() => handleSelectTemplate('dept_study')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              docType === 'dept_study'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <User className="w-3.5 h-3.5 text-amber-400" />
            <span>مطالعة قسم للمدير العام</span>
          </button>

          {/* 3. برقية قسم */}
          <button
            type="button"
            onClick={() => handleSelectTemplate('dept_cable')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              docType === 'dept_cable'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-yellow-400" />
            <span>برقية قسم صادرة</span>
          </button>

          {/* 4. مطالعة شعبة لمدير القسم */}
          <button
            type="button"
            onClick={() => handleSelectTemplate('div_study')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              docType === 'div_study'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>مطالعة شعبة لمدير القسم</span>
          </button>

          {/* 5. مذكرة داخلية بين الشعب */}
          <button
            type="button"
            onClick={() => handleSelectTemplate('div_memo')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              docType === 'div_memo'
                ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-rose-400" />
            <span>مذكرة داخلية بين الشعب</span>
          </button>

          {/* 6. كتاب صادر من شركة توزيع المنتجات النفطية بتوقيع المدير العام */}
          <button
            type="button"
            onClick={() => handleSelectTemplate('company_letter')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              docType === 'company_letter'
                ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-amber-300" />
            <span>كتاب الشركة (توقيع المدير العام)</span>
          </button>
        </div>

        {/* View Switcher Bar (Edit / Preview) */}
        <div className="px-4 py-2 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`px-4 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'preview'
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-cyan-400 shadow-sm border border-slate-200 dark:border-slate-700'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Eye className="w-4 h-4" />
              <span>معاينة الورقة الرسمية (A4)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('edit')}
              className={`px-4 py-1.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'edit'
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-cyan-400 shadow-sm border border-slate-200 dark:border-slate-700'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Edit3 className="w-4 h-4" />
              <span>تعديل وإضافة المحتوى</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>التوقيع المعتمد:</span>
            <span className="text-slate-900 dark:text-white font-black bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded-md">
              {docData.signerName} ({docData.signerTitle})
            </span>
          </div>
        </div>

        {/* Modal Main Content Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100/70 dark:bg-[#07110c]">
          {activeTab === 'preview' ? (
            /* ── PREVIEW TAB: Official Iraqi Ministry A4 Layout ── */
            <div className="max-w-3xl mx-auto bg-white text-slate-900 shadow-2xl rounded-2xl p-6 sm:p-10 border border-slate-300 relative text-right font-sans">
              
              {/* Header Box */}
              <div className="border-b-2 border-blue-900 pb-3 mb-6 flex items-center justify-between">
                {/* Right col: Iraq & Ministry of Oil */}
                <div className="text-right">
                  <div className="font-black text-sm text-slate-900 leading-tight">جمهورية العراق | وزارة النفط</div>
                  <div className="text-[10px] text-slate-500 font-sans tracking-tight">Republic of Iraq | Ministry of oil</div>
                  <div className="font-black text-sm text-blue-900 mt-1">شركة توزيع المنتجات النفطية</div>
                </div>

                {/* Center Badge */}
                <div className="text-center">
                  <span className="inline-block border-2 border-blue-900 px-6 py-1 rounded-lg text-lg font-black text-blue-900 bg-slate-50">
                    {docData.titleBadge}
                  </span>
                </div>

                {/* Left col: Source Dept & Number & Date */}
                <div className="text-left font-bold text-xs text-slate-800">
                  <div className="font-black text-xs text-slate-900">{docData.sourceDepartment}</div>
                  <div className="mt-1 font-black">العدد: {docData.outgoingNumber || 'صادر / ...........'}</div>
                  <div className="font-black">التاريخ: {docData.outgoingDate || '  /   / 2026'}</div>
                </div>
              </div>

              {/* Target Party */}
              <div className="text-base sm:text-lg font-black text-slate-900 mb-3">
                {docData.targetParty 
                  ? (docData.targetParty.startsWith('الى') || docData.targetParty.startsWith('السيد') ? docData.targetParty : `الى / ${docData.targetParty}`)
                  : <span className="text-slate-400 font-normal">الى / (نموذج فارغ جاهز للكتابة)</span>}
              </div>

              {/* Subject */}
              <div className="text-sm sm:text-base font-black text-slate-900 underline mb-4">
                {docData.subject
                  ? (docData.subject.startsWith('م/') ? docData.subject : `م/ ${docData.subject}`)
                  : <span className="text-slate-400 font-normal no-underline">م/ (نموذج فارغ جاهز للكتابة)</span>}
              </div>

              {/* Greeting */}
              {docData.openingGreeting && (
                <div className="text-sm font-semibold text-slate-800 mb-3 leading-relaxed">
                  {docData.openingGreeting}
                </div>
              )}

              {/* Body Text */}
              {docData.bodyText ? (
                <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap text-justify mb-4">
                  {docData.bodyText}
                </div>
              ) : (
                <div className="my-8 py-8 border-2 border-dashed border-slate-200 rounded-xl text-center text-slate-400 text-xs font-bold">
                  📄 نموذج فارغ مطابق لـ Word جاهز للكتابة — انقر على زر &quot;تعديل وإضافة المحتوى&quot; بالأعلى لكتابة متن الكتاب والموضوع
                </div>
              )}

              {/* Action Required Box */}
              {docData.actionRequired && (
                <div className="text-xs sm:text-sm font-bold text-slate-900 bg-slate-100 p-3 rounded-lg border-r-4 border-blue-900 mb-4 leading-relaxed">
                  {docData.actionRequired}
                </div>
              )}

              {/* Embedded Table (if present) */}
              {docData.includeTable && docData.tableHeaders && docData.tableRows && docData.tableRows.length > 0 && (
                <div className="overflow-x-auto my-4">
                  <table className="w-full text-xs text-center border-collapse border border-slate-400">
                    <thead>
                      <tr className="bg-slate-100">
                        {docData.tableHeaders.map((th, i) => (
                          <th key={i} className="border border-slate-400 p-2 font-black text-slate-900">
                            {th}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {docData.tableRows.map((r, i) => (
                        <tr key={i} className="hover:bg-slate-50">
                          {r.col1 !== undefined && <td className="border border-slate-400 p-2 font-medium">{r.col1}</td>}
                          {r.col2 !== undefined && <td className="border border-slate-400 p-2 font-medium">{r.col2}</td>}
                          {r.col3 !== undefined && <td className="border border-slate-400 p-2 font-mono">{r.col3}</td>}
                          {r.col4 !== undefined && <td className="border border-slate-400 p-2 font-medium">{r.col4}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Closing */}
              <div className="text-center font-black text-sm text-slate-900 my-6">
                {docData.closing || 'للتفضل بالاطلاع ... مع وافر الاحترام.'}
              </div>

              {/* Signatures & Attachments */}
              <div className="flex items-end justify-between my-6 pt-4">
                <div className="text-right text-xs font-bold text-slate-700">
                  {docData.attachments && docData.attachments !== 'لا يوجد' && (
                    <div className="bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-300">
                      المرفقات: <span className="font-black text-slate-900">{docData.attachments}</span>
                    </div>
                  )}
                </div>

                <div className="text-center min-w-[200px]">
                  <div className="text-sm font-black text-slate-900">{docData.signerName}</div>
                  <div className="text-xs font-bold text-slate-700 mt-0.5">{docData.signerTitle}</div>
                  <div className="text-xs font-medium text-slate-500 mt-1">{docData.outgoingDate || '  /   / 2026'}</div>
                </div>
              </div>

              {/* Distribution List */}
              {docData.distributionList && docData.distributionList.length > 0 && (
                <div className="border-t border-slate-300 pt-3 mt-4 text-[11px] text-slate-700">
                  <div className="font-black underline mb-1.5 text-slate-900">نسخة منه إلى:</div>
                  <div className="space-y-1">
                    {docData.distributionList.map((item, i) => (
                      <div key={i} className="flex items-start gap-1">
                        <span className="font-black text-slate-900">• {item.target}</span>
                        <span className="text-slate-600">/ {item.purpose}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Footer ISO Bar */}
              <div className="border-t border-slate-200 pt-3 mt-6 flex items-center justify-between text-[10px] text-slate-500">
                <div>
                  المُنظِّم: <span className="font-bold text-slate-700">{docData.preparedBy}</span>
                  {docData.preparedByTitle && <span> ({docData.preparedByTitle})</span>}
                </div>
                <div className="font-mono tracking-tight font-semibold">
                  {docData.isoDocCode} | Revision No.: {docData.revisionNo} | {docData.revisionYear}
                </div>
              </div>

            </div>
          ) : (
            /* ── EDIT TAB: Full customization Form ── */
            <div className="max-w-4xl mx-auto space-y-5">
              
              {/* Row 1: Target Party & Subject */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                    الجهة الموجه إليها (إلى / ...):
                  </label>
                  <input
                    type="text"
                    value={docData.targetParty}
                    onChange={e => setDocData({ ...docData, targetParty: e.target.value })}
                    placeholder="مثال: السيد مدير القسم المحترم / هيأة التجهيز / شعبة الإدارة"
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                    الموضوع (م/ ...):
                  </label>
                  <input
                    type="text"
                    value={docData.subject}
                    onChange={e => setDocData({ ...docData, subject: e.target.value })}
                    placeholder="موضوع الكتاب أو المذكرة"
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>

              {/* Row 2: Department, Outgoing Number, Date */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                    الجهة الصادرة (القسم / الشعبة):
                  </label>
                  <select
                    value={docData.sourceDepartment}
                    onChange={e => {
                      const newDept = e.target.value;
                      const newSigner = getSignerForDepartment(newDept, docData.docType);
                      setDocData({
                        ...docData,
                        sourceDepartment: newDept,
                        signerName: newSigner.name,
                        signerTitle: newSigner.title,
                        signerRoleType: newSigner.roleType
                      });
                    }}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer"
                  >
                    <option value="قسم التنسيق والمتابعة المركزي">قسم التنسيق والمتابعة المركزي</option>
                    {ALL_DEPARTMENTS.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                    رقم الصادر (إن وُجد):
                  </label>
                  <input
                    type="text"
                    value={docData.outgoingNumber || ''}
                    onChange={e => setDocData({ ...docData, outgoingNumber: e.target.value })}
                    placeholder="رقم صادر القسم أو الشعبة"
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                    التاريخ:
                  </label>
                  <input
                    type="date"
                    value={docData.outgoingDate || ''}
                    onChange={e => setDocData({ ...docData, outgoingDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>

              {/* Opening Greeting */}
              <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                  التحية / ديباجة الإشارة والتوجيه:
                </label>
                <input
                  type="text"
                  value={docData.openingGreeting || ''}
                  onChange={e => setDocData({ ...docData, openingGreeting: e.target.value })}
                  placeholder="مثال: تحية طيبة.. / بناءً على توجيهات السيد المدير العام..."
                  className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              {/* Body Text */}
              <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                  متن ونص الكتاب أو المذكرة:
                </label>
                <textarea
                  rows={6}
                  value={docData.bodyText}
                  onChange={e => setDocData({ ...docData, bodyText: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-medium focus:ring-2 focus:ring-blue-500 outline-none leading-relaxed"
                />
              </div>

              {/* Action Required */}
              <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                  المطلوب / الإجراء الواجب اتخاذه (اختياري):
                </label>
                <input
                  type="text"
                  value={docData.actionRequired || ''}
                  onChange={e => setDocData({ ...docData, actionRequired: e.target.value })}
                  placeholder="المطلوب: (توجيه الكادر بالدخول، تدقيق الموقف...)"
                  className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              {/* Optional Table */}
              <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Table2 className="w-4 h-4 text-cyan-500" />
                    <span className="text-xs font-black text-slate-800 dark:text-white">جدول بيانات مدمج (اختياري)</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddTableRow}
                    className="px-3 py-1 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة سطر للجدول</span>
                  </button>
                </div>

                {docData.tableRows && docData.tableRows.length > 0 && (
                  <div className="space-y-2">
                    {docData.tableRows.map((r, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={r.col1 || ''}
                          onChange={e => handleUpdateTableRow(idx, 'col1', e.target.value)}
                          placeholder="العمود 1 (الاسم)"
                          className="flex-1 px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold"
                        />
                        <input
                          type="text"
                          value={r.col2 || ''}
                          onChange={e => handleUpdateTableRow(idx, 'col2', e.target.value)}
                          placeholder="العمود 2 (العنوان / الوظيفة)"
                          className="flex-1 px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold"
                        />
                        <input
                          type="text"
                          value={r.col3 || ''}
                          onChange={e => handleUpdateTableRow(idx, 'col3', e.target.value)}
                          placeholder="العمود 3 (الملاحظات / الحساب)"
                          className="flex-1 px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveTableRow(idx)}
                          className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Signer Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                    اسم الموقع:
                  </label>
                  <input
                    type="text"
                    value={docData.signerName}
                    onChange={e => setDocData({ ...docData, signerName: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-black focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                    العنوان الوظيفي للموقع:
                  </label>
                  <input
                    type="text"
                    value={docData.signerTitle}
                    onChange={e => setDocData({ ...docData, signerTitle: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 dark:text-slate-300 mb-1">
                    المرفقات:
                  </label>
                  <input
                    type="text"
                    value={docData.attachments || 'لا يوجد'}
                    onChange={e => setDocData({ ...docData, attachments: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>

              {/* Distribution List (نسخة منه إلى) */}
              <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-black text-slate-800 dark:text-white">
                    قائمة توزيع النسخ (نسخة منه إلى):
                  </div>
                  <button
                    type="button"
                    onClick={handleAddDistributionItem}
                    className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة جهة</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {docData.distributionList.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={item.target}
                        onChange={e => handleUpdateDistributionItem(idx, 'target', e.target.value)}
                        placeholder="الجهة (مثال: الهيأة المالية / شعبة الإدارة)"
                        className="w-1/2 px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-bold"
                      />
                      <input
                        type="text"
                        value={item.purpose}
                        onChange={e => handleUpdateDistributionItem(idx, 'purpose', e.target.value)}
                        placeholder="الغرض (مثال: للتفضل بالاطلاع... / للحفظ والأرشفة)"
                        className="flex-1 px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveDistributionItem(idx)}
                        className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          )}
        </div>

        {/* Bottom Actions Bar */}
        <div className="p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {/* تنزيل النموذج الفارغ الأصلي المعتمد كملف Word خام */}
            <button
              type="button"
              onClick={handleDownloadBlankOriginal}
              className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs sm:text-sm border border-slate-300 dark:border-slate-700 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              title="تحميل ملف النموذج الفارغ الأصلي المعتمد (مذكرة داخلية فارغة.docx) مباشرة"
            >
              <Download className="w-3.5 h-3.5 text-cyan-500" />
              <span>تحميل النموذج الفارغ الأصلي (Word)</span>
            </button>

            {/* Download Word DOCX */}
            <button
              type="button"
              disabled={isExporting}
              onClick={handleDownloadDocx}
              className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs sm:text-sm shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>{isExporting ? 'جاري تصدير Word...' : 'تحميل Word رسمي (.docx)'}</span>
            </button>

            {/* Print Official A4 */}
            <button
              type="button"
              onClick={handlePrint}
              className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4 text-purple-400" />
              <span>طباعة فورية / PDF</span>
            </button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              إلغاء
            </button>

            {onSaveToSystem && (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSave}
                className="flex-1 sm:flex-initial px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs sm:text-sm shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{isSaving ? 'جاري الحفظ والتوجيه...' : 'اعتماد وحفظ إلكتروني في النظام'}</span>
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
