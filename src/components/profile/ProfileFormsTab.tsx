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
import { BookOpen, ClipboardList, Users, Send, GraduationCap, TrendingUp, Plane, Calendar, Clock, Plus, Trash2, ArrowRight, CheckCircle, Briefcase, X, Lightbulb, Key, UserCircle, UploadCloud, Lock, Check, Award, CheckCircle2, ShieldCheck, Building2, HelpCircle, Paperclip, FileText, Eye, Download, AlertCircle, Activity, Filter, FileSpreadsheet, PenTool, LogIn, LogOut, Camera, Printer, Globe, MapPin } from 'lucide-react';
import BasicModal from "../BasicModal";
import HomeCard from "../HomeCard";
import EmployeeForwardedMailTab from "../EmployeeForwardedMailTab";
import UnifiedAttendanceBoard from "../UnifiedAttendanceBoard";
import { OfficialSignatureButton } from "../OfficialSignatureManager";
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
    isSmartFormFieldVisible,
    inferStudyLocation,
    INSIDE_IRAQ_STUDY_OPTIONS,
    OUTSIDE_IRAQ_STUDY_OPTIONS,
    prefillDynamicFormValues,
    getMissingDynamicFormFields,
    preferRosterName,
    formatIraqDateDisplay,
    areSameEmployeeNames,
    normalizeArabicPersonName,
} from '@/lib/officialHrForms';
import { columnKeyFromHeader, computeService, normHeader, SELF_FILL_FIELDS } from '@/lib/staffSheet';

export default function ProfileFormsTab({ ctx }: { ctx: any }) {
  const {
    confirmOptOutRecord,
    dynamicFormValues,
    executeConfirmOptOut,
    fillingFormRecord,
    formInputs,
    formSubmissions,
    handleBackClick,
    handleDelete,
    handleMarkFormNotApplicable,
    handleOpenFillForm,
    handleSubmitForm,
    isAdmin,
    missingByForm,
    optOutSaving,
    records,
    setConfirmOptOutRecord,
    setDynamicFormValues,
    setFillingFormRecord,
    setFormInputs,
    setShowAddModal,
    setViewingAttachment,
    submittingForm,
    uploadingField,
  } = ctx;

  return (
    <>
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
                            return visibleFormRecords.map((record: any) => {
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
                                                    <span className="font-black">{missingByForm[record.id].slice(0, 6).map((f: any) => f.label).join('، ')}{missingByForm[record.id].length > 6 ? ' ...' : ''}</span>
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
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <h5 className="text-xs font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                                                            <ShieldCheck className="w-4 h-4" />
                                                            <span>استمارة رسمية وموثقة من الملف الشخصي</span>
                                                        </h5>
                                                        {submission.verificationCode && (
                                                            <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-mono text-[10px] font-black" dir="ltr">
                                                                {submission.verificationCode}
                                                            </span>
                                                        )}
                                                        <span className="px-2.5 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 text-[10px] font-black flex items-center gap-1">
                                                            <FileSpreadsheet className="w-3 h-3" />
                                                            <span>متزامنة مع جدول الملاك</span>
                                                        </span>
                                                    </div>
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
                                                        {(record.customFields as SmartFormField[])
                                                            .filter((f) => isSmartFormFieldVisible(f, submission.dynamicValues))
                                                            .map((f) => {
                                                            const raw = submission.dynamicValues?.[f.key];
                                                            const disp = f.type === 'date' ? formatIraqDateDisplay(raw) : String(raw ?? '').trim();
                                                            const isMissingReq = !disp && f.required !== false;
                                                            if (isMissingReq) {
                                                                return (
                                                                    <button
                                                                        key={f.key}
                                                                        type="button"
                                                                        onClick={() => handleOpenFillForm(record)}
                                                                        className="text-right p-2.5 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/60 dark:border-amber-500/50 transition-all cursor-pointer"
                                                                    >
                                                                        <span className="text-amber-700 dark:text-amber-300 font-bold block text-[10px] mb-0.5">{f.label}:</span>
                                                                        <strong className="text-amber-700 dark:text-amber-300 font-black underline decoration-dotted">غير مسجل — اضغط للإكمال الآن</strong>
                                                                    </button>
                                                                );
                                                            }
                                                            const isOutsideStudy = f.key === 'studyLocation' && disp === 'خارج العراق';
                                                            const isInsideStudy = f.key === 'studyLocation' && disp === 'داخل العراق';
                                                            return (
                                                                <div key={f.key} className={`p-2.5 rounded-2xl border ${
                                                                    isOutsideStudy
                                                                        ? 'bg-indigo-500/10 border-indigo-400/60 dark:border-indigo-500/50'
                                                                        : isInsideStudy
                                                                            ? 'bg-emerald-500/10 border-emerald-400/60 dark:border-emerald-500/50'
                                                                            : 'bg-slate-50/80 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                                                                }`}>
                                                                    <span className="text-slate-500 dark:text-slate-400 font-bold block text-[10px] mb-0.5">{f.label}:</span>
                                                                    {isOutsideStudy ? (
                                                                        <strong className="text-indigo-700 dark:text-indigo-300 font-black flex items-center gap-1">
                                                                            <Globe className="w-3.5 h-3.5 shrink-0" />
                                                                            <span>خارج العراق</span>
                                                                        </strong>
                                                                    ) : isInsideStudy ? (
                                                                        <strong className="text-emerald-700 dark:text-emerald-300 font-black flex items-center gap-1">
                                                                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                                                                            <span>داخل العراق</span>
                                                                        </strong>
                                                                    ) : (
                                                                        <strong className="text-slate-800 dark:text-white font-black">{disp || '—'}</strong>
                                                                    )}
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
                        const allCustomFields: SmartFormField[] = Array.isArray(fillingFormRecord?.customFields) ? fillingFormRecord.customFields : [];
                        const customFields: SmartFormField[] = allCustomFields.filter((f) => isSmartFormFieldVisible(f, dynamicFormValues));
                        const isDynamicForm = allCustomFields.length > 0;
                        const filledCount = customFields.filter(f => String(dynamicFormValues[f.key] ?? '').trim() !== '').length;
                        const activeStudyLocation = inferStudyLocation(dynamicFormValues);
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
                                            {(() => {
                                                const renderDynamicFieldControl = (f: SmartFormField) => {
                                                    const val = String(dynamicFormValues[f.key] ?? '');
                                                    const trimmedVal = val.trim();
                                                    const isEmpty = trimmedVal === '';

                                                    // تمييز بصري ووظيفي واضح بين «داخل العراق» و «خارج العراق»
                                                    if (f.key === 'studyLocation') {
                                                        const handlePickLocation = (loc: 'داخل العراق' | 'خارج العراق') => {
                                                            setDynamicFormValues((prev: any) => {
                                                                const next = { ...prev, studyLocation: loc };
                                                                if (loc === 'داخل العراق') {
                                                                    if (allCustomFields.some((cf) => cf.key === 'studyCountry')) {
                                                                        next.studyCountry = 'العراق';
                                                                    }
                                                                    if (String(prev.studyType || '').trim() === 'خارج العراق') {
                                                                        next.studyType = '';
                                                                    }
                                                                } else {
                                                                    if (String(prev.studyCountry || '').trim() === 'العراق') {
                                                                        next.studyCountry = '';
                                                                    }
                                                                    if (!OUTSIDE_IRAQ_STUDY_OPTIONS.includes(String(prev.studyType || '').trim())) {
                                                                        next.studyType = 'خارج العراق';
                                                                    }
                                                                }
                                                                return next;
                                                            });
                                                        };
                                                        return (
                                                            <div className="space-y-2.5">
                                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="radiogroup" aria-label={f.label}>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handlePickLocation('داخل العراق')}
                                                                        className={`p-3.5 rounded-2xl border-2 text-right transition-all cursor-pointer flex items-start gap-3 ${
                                                                            trimmedVal === 'داخل العراق'
                                                                                ? 'bg-emerald-600/15 border-emerald-500 text-emerald-900 dark:text-emerald-100 shadow-md shadow-emerald-600/15'
                                                                                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-400'
                                                                        }`}
                                                                    >
                                                                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${trimmedVal === 'داخل العراق' ? 'bg-emerald-600 text-white' : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'}`}>
                                                                            <MapPin className="w-5 h-5" />
                                                                        </div>
                                                                        <div className="min-w-0">
                                                                            <div className="text-xs sm:text-sm font-black flex items-center gap-1.5">
                                                                                <span>{trimmedVal === 'داخل العراق' ? '✓ داخل العراق' : 'داخل العراق'}</span>
                                                                            </div>
                                                                            <p className="text-[11px] font-bold opacity-80 mt-0.5">
                                                                                الجامعات والمعاهد داخل العراق (صباحي / مسائي / حكومي / أهلي)
                                                                            </p>
                                                                        </div>
                                                                    </button>

                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handlePickLocation('خارج العراق')}
                                                                        className={`p-3.5 rounded-2xl border-2 text-right transition-all cursor-pointer flex items-start gap-3 ${
                                                                            trimmedVal === 'خارج العراق'
                                                                                ? 'bg-indigo-600/15 border-indigo-500 text-indigo-900 dark:text-indigo-100 shadow-md shadow-indigo-600/15'
                                                                                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                                                                        }`}
                                                                    >
                                                                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${trimmedVal === 'خارج العراق' ? 'bg-indigo-600 text-white' : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'}`}>
                                                                            <Globe className="w-5 h-5" />
                                                                        </div>
                                                                        <div className="min-w-0">
                                                                            <div className="text-xs sm:text-sm font-black flex items-center gap-1.5">
                                                                                <span>{trimmedVal === 'خارج العراق' ? '✓ خارج العراق' : 'خارج العراق'}</span>
                                                                            </div>
                                                                            <p className="text-[11px] font-bold opacity-80 mt-0.5">
                                                                                دراسة في جامعات خارج العراق (يتطلب تحديد الدولة وأمر المعادلة)
                                                                            </p>
                                                                        </div>
                                                                    </button>
                                                                </div>
                                                                {trimmedVal === 'خارج العراق' && (
                                                                    <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-400/50 text-indigo-800 dark:text-indigo-200 text-[11px] font-black flex items-center gap-2">
                                                                        <Globe className="w-4 h-4 shrink-0 text-indigo-500" />
                                                                        <span>تم تمييز الدراسة كـ «خارج العراق» — تم تفعيل حقول دولة الدراسة وأمر معادلة الشهادة وخيارات الابتعاث.</span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    }

                                                    // تكييف خيارات نوع الدراسة تلقائياً حسب اختيار داخل/خارج العراق
                                                    const opts = f.key === 'studyType'
                                                        ? (activeStudyLocation === 'خارج العراق'
                                                            ? OUTSIDE_IRAQ_STUDY_OPTIONS
                                                            : activeStudyLocation === 'داخل العراق'
                                                                ? INSIDE_IRAQ_STUDY_OPTIONS
                                                                : (Array.isArray(f.options) ? f.options : []))
                                                        : (Array.isArray(f.options) ? f.options : []);
                                                    const useChoiceButtons = f.type === 'select' && opts.length > 0 && opts.length <= 8;
                                                    const isOutsideTheme = f.conditionalOn?.equals === 'خارج العراق' || (f.key === 'studyType' && activeStudyLocation === 'خارج العراق');

                                                    if (useChoiceButtons) {
                                                        return (
                                                            <div className="space-y-2">
                                                                <div
                                                                    role="radiogroup"
                                                                    aria-label={f.label}
                                                                    className={`flex flex-wrap gap-2 p-2.5 rounded-xl border bg-white dark:bg-slate-800/80 ${
                                                                        isEmpty && f.required !== false
                                                                            ? 'border-amber-400 dark:border-amber-500 ring-1 ring-amber-400/40'
                                                                            : isOutsideTheme
                                                                                ? 'border-indigo-400/60 dark:border-indigo-500/60'
                                                                                : 'border-slate-300 dark:border-slate-700'
                                                                    }`}
                                                                >
                                                                    {opts.map((opt) => {
                                                                        const selected = trimmedVal === opt;
                                                                        return (
                                                                            <button
                                                                                key={opt}
                                                                                type="button"
                                                                                onClick={() => setDynamicFormValues((prev: any) => ({ ...prev, [f.key]: opt }))}
                                                                                className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-black transition-all cursor-pointer active:scale-95 border ${
                                                                                    selected
                                                                                        ? (isOutsideTheme
                                                                                            ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-600/25'
                                                                                            : 'bg-emerald-600 text-white border-emerald-500 shadow-md shadow-emerald-600/25')
                                                                                        : 'bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                                                                                }`}
                                                                            >
                                                                                {selected ? `✓ ${opt}` : opt}
                                                                            </button>
                                                                        );
                                                                    })}
                                                                </div>
                                                                {trimmedVal && !opts.includes(trimmedVal) && (
                                                                    <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                                                                        القيمة المسجّلة سابقاً: «{trimmedVal}» — اضغط أحد الخيارات أعلاه لتحديثها.
                                                                    </p>
                                                                )}
                                                            </div>
                                                        );
                                                    }

                                                    if (f.type === 'select' && opts.length > 0) {
                                                        return (
                                                            <select
                                                                required={f.required !== false}
                                                                value={val}
                                                                onChange={(e) => setDynamicFormValues((prev: any) => ({ ...prev, [f.key]: e.target.value }))}
                                                                className={`w-full h-11 rounded-xl border px-3.5 text-xs font-bold text-slate-800 dark:text-white bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 ${isEmpty && f.required !== false ? 'border-amber-400 dark:border-amber-600' : 'border-slate-300 dark:border-slate-700'}`}
                                                            >
                                                                <option value="">-- اختر --</option>
                                                                {trimmedVal && !opts.includes(trimmedVal) && (
                                                                    <option value={trimmedVal}>{trimmedVal}</option>
                                                                )}
                                                                {opts.map(opt => (
                                                                    <option key={opt} value={opt}>{opt}</option>
                                                                ))}
                                                            </select>
                                                        );
                                                    }

                                                    if (f.type === 'textarea') {
                                                        return (
                                                            <textarea
                                                                rows={2}
                                                                required={f.required !== false}
                                                                value={val}
                                                                onChange={(e) => setDynamicFormValues((prev: any) => ({ ...prev, [f.key]: e.target.value }))}
                                                                placeholder={f.placeholder || f.label}
                                                                className={`w-full p-3 rounded-xl border text-xs font-bold text-slate-800 dark:text-white bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none ${isEmpty && f.required !== false ? 'border-amber-400 dark:border-amber-600' : 'border-slate-300 dark:border-slate-700'}`}
                                                            />
                                                        );
                                                    }

                                                    return (
                                                        <input
                                                            type={f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text'}
                                                            required={f.required !== false}
                                                            value={val}
                                                            onChange={(e) => setDynamicFormValues((prev: any) => ({ ...prev, [f.key]: e.target.value }))}
                                                            placeholder={f.placeholder || f.label}
                                                            className={`w-full h-11 rounded-xl border px-3.5 text-xs font-bold text-slate-800 dark:text-white bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 ${isEmpty && f.required !== false ? 'border-amber-400 dark:border-amber-600' : 'border-slate-300 dark:border-slate-700'}`}
                                                        />
                                                    );
                                                };

                                                const missingNow = customFields.filter(
                                                    (f) => f.required !== false && String(dynamicFormValues[f.key] ?? '').trim() === ''
                                                );

                                                return (
                                                    <>
                                                        {missingNow.length > 0 && missingNow.length < customFields.length && (
                                                            <div className="p-4 rounded-2xl border-2 border-amber-400/70 dark:border-amber-500/60 bg-amber-500/10 space-y-3">
                                                                <div className="flex items-center justify-between gap-2 border-b border-amber-400/30 pb-2">
                                                                    <h5 className="text-xs sm:text-sm font-black text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                                                                        <AlertCircle className="w-4 h-4 shrink-0" />
                                                                        <span>الحقول الناقصة المطلوب إكمالها الآن ({missingNow.length})</span>
                                                                    </h5>
                                                                    <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">اضغط الاختيار ثم احفظ بالأسفل</span>
                                                                </div>
                                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                                                    {missingNow.map((f) => (
                                                                        <div key={`missing_${f.key}`} className={f.type === 'textarea' || (f.type === 'select' && Array.isArray(f.options) && f.options.length <= 8) ? 'sm:col-span-2' : ''}>
                                                                            <label className="block text-xs font-black text-slate-800 dark:text-white mb-1.5">
                                                                                {f.label} <span className="text-rose-500">*</span>
                                                                            </label>
                                                                            {renderDynamicFieldControl(f)}
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        )}

                                                        {groups.map((grp) => (
                                                            <div key={grp.name} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 space-y-3">
                                                                <h5 className="text-xs font-black text-emerald-700 dark:text-emerald-400 border-b border-slate-200 dark:border-slate-800 pb-2">
                                                                    {grp.name}
                                                                </h5>
                                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                                                    {grp.items.map((f) => {
                                                                        const isFullWidth = f.type === 'textarea' || f.key === 'studyLocation';
                                                                        const isOutsideField = f.conditionalOn?.equals === 'خارج العراق';
                                                                        return (
                                                                            <div key={f.key} className={`${isFullWidth ? 'sm:col-span-2' : ''} ${isOutsideField ? 'p-3 rounded-2xl bg-indigo-500/5 border border-indigo-400/40 dark:border-indigo-500/40' : ''}`}>
                                                                                <label className={`block text-[11px] font-black mb-1 ${isOutsideField ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-700 dark:text-slate-300'}`}>
                                                                                    {f.label} {f.required !== false && <span className="text-rose-500">*</span>}
                                                                                </label>
                                                                                {renderDynamicFieldControl(f)}
                                                                            </div>
                                                                        );
                                                                    })}
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </>
                                                );
                                            })()}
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
                                                    <ShieldCheck className="w-4 h-4" />
                                                    <span>توثيق وإرسال الاستمارة الرسمية إلى الإدارة وجدول الملاك</span>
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
    </>
  );
}
