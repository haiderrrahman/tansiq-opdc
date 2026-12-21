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

export default function ProfileActivityLogTab({ ctx }: { ctx: any }) {
  const {
    currentEmpName,
    employeeLogs,
    filteredEmployeeLogs,
    handleBackClick,
    logCategoryFilter,
    logDateFilter,
    logsLoading,
    setLogCategoryFilter,
    setLogDateFilter,
    todayEmployeeLogsCount,
  } = ctx;

  return (
    <>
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
    </>
  );
}
