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

export default function ProfileCommitteesTab({ ctx }: { ctx: any }) {
  const {
    activeTab,
    currentEmpName,
    employeeId,
    employeeUserData,
    handleBackClick,
    handleTabClick,
    profile,
    records,
    setShowAddModal,
    setViewingAttachment,
    staffCommittees,
    staffSheetRow,
    user,
  } = ctx;

  return (
    <>
                {/* ── SPECIAL COMMITTEES VIEW FOR EMPLOYEE ── */}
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
                            <h4 className="text-2xl font-black text-amber-500 mt-1">{staffCommittees.filter((c: any) => c.roleInCommittee === 'رئيس لجنة').length}</h4>
                        </div>
                        <div className="p-4 bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm text-center">
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">عضو لجنة</p>
                            <h4 className="text-2xl font-black text-teal-500 mt-1">{staffCommittees.filter((c: any) => c.roleInCommittee === 'عضو').length}</h4>
                        </div>
                        <div className="p-4 bg-white dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm text-center">
                            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">مقرر لجنة</p>
                            <h4 className="text-2xl font-black text-indigo-500 mt-1">{staffCommittees.filter((c: any) => c.roleInCommittee === 'مقرر').length}</h4>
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
                                {records.map((record: any) => (
                                    <div key={record.id} className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                                        <h5 className="font-black text-slate-800 dark:text-white">{record.title}</h5>
                                        <p className="text-slate-600 dark:text-slate-400 mt-1">{record.details}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
    </>
  );
}
