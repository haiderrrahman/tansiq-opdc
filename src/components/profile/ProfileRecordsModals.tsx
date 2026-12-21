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

export default function ProfileRecordsModals({ ctx }: { ctx: any }) {
  const {
    activeTab,
    employeeId,
    employeeUserData,
    handleAddRecord,
    handleConfirmCourseNomination,
    handleLeaveEndDateChange,
    handleLeaveStartDateChange,
    handleSuggestionFileChange,
    leaveAlternateEmp,
    leaveCircumstances,
    leaveDaysCount,
    leaveEndDate,
    leaveStartDate,
    neededCoursesText,
    profile,
    selectingCourseModal,
    setLeaveAlternateEmp,
    setLeaveCircumstances,
    setLeaveDaysCount,
    setNeededCoursesText,
    setSelectingCourseModal,
    setShowAddModal,
    setSuggestionAttachment,
    setSuggestionAttachmentName,
    setViewingAttachment,
    showAddModal,
    submittingCourseNomination,
    suggestionAttachment,
    suggestionAttachmentName,
    suggestionAttachmentType,
    suggestionFileInputRef,
    suggestionFileUploading,
    tabs,
    user,
    viewingAttachment,
  } = ctx;

  return (
    <>
                    {/* نافذة تقديم السجلات المسموحة للموظف أو الإدارة */}
                    {showAddModal && (
                        <BasicModal 
                            title={
                                activeTab === 'suggestions' ? 'تقديم مقترح جديد (إلى مسؤول الشعبة مع إشعار الإدارة)' : 
                                activeTab === 'leaves' ? 'تقديم طلب إجازة رسمي (إلى مسؤول الشعبة ثم الإدارة والمدير)' :
                                activeTab === 'work_duties' ? 'تسجيل واجب عمل (إرفاق ورقة الواجب إلزامي)' :
                                activeTab === 'sick_leaves' ? 'تسجيل إجازة مرضية (إرفاق التقرير الطبي إلزامي)' :
                                `إضافة سجل جديد (${tabs.find((t: any) => t.id === activeTab)?.title || ''})`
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
    </>
  );
}
