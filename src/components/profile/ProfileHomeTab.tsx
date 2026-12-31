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
    prefillDynamicFormValues,
    getMissingDynamicFormFields,
    preferRosterName,
    formatIraqDateDisplay,
    areSameEmployeeNames,
    normalizeArabicPersonName,
} from '@/lib/officialHrForms';
import { columnKeyFromHeader, computeService, normHeader, SELF_FILL_FIELDS } from '@/lib/staffSheet';

export default function ProfileHomeTab({ ctx }: { ctx: any }) {
  const {
    formSubmissionsLoaded,
    handleTabClick,
    isOwnProfile,
    mergedStaffSource,
    officialMissingFields,
    onBack,
    openSelfEditModal,
    profile,
    readSheetField,
    selfFillMissing,
    selfFillOpen,
    selfFillRowId,
    selfFillSaving,
    selfFillVals,
    setSelfFillOpen,
    setSelfFillVals,
    setShowStaffSheetCard,
    showStaffSheetCard,
    staffSheetLoaded,
    submitSelfFill,
    tabs,
    user,
  } = ctx;

  return (
    <>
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
                                        تمت تعبئة بياناتك المتوفرة تلقائياً من جدول الملاك، والمتبقي: <span className="text-amber-700 dark:text-amber-300">{officialMissingFields.slice(0, 5).map((f: any) => f.label).join('، ')}{officialMissingFields.length > 5 ? ' ...' : ''}</span>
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
                        const dobStr = dobParts.length ? dobParts.join('/') : String(mergedStaffSource.birthDate || '').trim();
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
                                    { label: 'موقع الدراسة', val: readSheetField(['موقع_الدراسة'], ['f_studyLocation', 'studyLocation']) },
                                    { label: 'نوع الدراسة', val: readSheetField(['نوع_الدراسة']) },
                                    { label: 'بلد الدراسة / أمر المعادلة', val: [readSheetField(['بلد_الدراسة'], ['f_studyCountry']), readSheetField(['أمر_معادلة_الشهادة'], ['f_equivalencyOrder'])].filter(Boolean).join(' • ') },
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
                                        onClick={() => setShowStaffSheetCard((v: any) => !v)}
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
                                                                    onChange={(e) => setSelfFillVals((p: any) => ({ ...p, [tf.k]: e.target.value }))}
                                                                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white px-3 py-2 text-sm font-bold"
                                                                />
                                                            </label>
                                                        ))}
                                                    </div>
                                                </div>

                                                <div>
                                                    <h4 className="text-xs font-black text-cyan-600 dark:text-cyan-400 mb-2">البيانات الشخصية والأحوال والسكن:</h4>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                        {SELF_FILL_FIELDS.filter((f) => {
                                                            if (f.key === 'f_studyCountry' || f.key === 'f_equivalencyOrder') {
                                                                const loc = String(selfFillVals['f_studyLocation'] || '').trim();
                                                                const cur = String(selfFillVals[f.key] || '').trim();
                                                                return loc === 'خارج العراق' || Boolean(cur);
                                                            }
                                                            return true;
                                                        }).map((f) => {
                                                            const curVal = String(selfFillVals[f.key] || '').trim();
                                                            const useChips = f.type === 'select' && Array.isArray(f.options) && f.options.length > 0 && f.options.length <= 8;
                                                            const isStudyLoc = f.key === 'f_studyLocation';
                                                            return (
                                                                <div key={f.key} className={(useChips && (f.options?.length || 0) >= 5) || isStudyLoc ? 'sm:col-span-2' : ''}>
                                                                    <span className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1">{f.label}</span>
                                                                    {useChips && f.options ? (
                                                                        <div className="flex flex-wrap gap-1.5 p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                                                                            {f.options.map((o) => {
                                                                                const sel = curVal === o;
                                                                                const isOutsideBtn = isStudyLoc && o === 'خارج العراق';
                                                                                return (
                                                                                    <button
                                                                                        key={o}
                                                                                        type="button"
                                                                                        onClick={() => setSelfFillVals((p: any) => ({ ...p, [f.key]: o }))}
                                                                                        className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-black transition-all cursor-pointer border ${
                                                                                            sel
                                                                                                ? (isOutsideBtn
                                                                                                    ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                                                                                                    : 'bg-emerald-600 text-white border-emerald-500 shadow-sm')
                                                                                                : 'bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-emerald-400'
                                                                                        }`}
                                                                                    >
                                                                                        {sel ? `✓ ${o}` : o}
                                                                                    </button>
                                                                                );
                                                                            })}
                                                                        </div>
                                                                    ) : f.type === 'select' && f.options ? (
                                                                        <select value={selfFillVals[f.key] || ''} onChange={(e) => setSelfFillVals((p: any) => ({ ...p, [f.key]: e.target.value }))}
                                                                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white px-3 py-2 text-sm font-bold">
                                                                            <option value="">— اختر —</option>
                                                                            {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                                                                        </select>
                                                                    ) : (
                                                                        <input type={f.type === 'tel' ? 'tel' : 'text'} inputMode={f.type === 'tel' ? 'tel' : undefined} value={selfFillVals[f.key] || ''} maxLength={300}
                                                                            onChange={(e) => setSelfFillVals((p: any) => ({ ...p, [f.key]: e.target.value }))}
                                                                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white px-3 py-2 text-sm font-bold" />
                                                                    )}
                                                                </div>
                                                            );
                                                        })}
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
                                                                        onChange={(e) => setSelfFillVals((p: any) => ({ ...p, [`__extra_${ek}`]: e.target.value }))}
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
                        {tabs.filter((tab: any) => !(tab as any).hiddenOnHome).map((tab: any) => (
                            <div key={tab.id} onClick={() => handleTabClick(tab.id)}>
                                <HomeCard id={tab.id} title={tab.title} icon={tab.icon} bg={tab.bg} borderC={tab.bg.replace('/20', '/50')} />
                            </div>
                        ))}
                    </div>
                </>
    </>
  );
}
