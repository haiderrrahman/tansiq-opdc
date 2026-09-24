"use client";

import React, { useState } from 'react';
import { Mail, CheckCircle, Clock, Search, Filter, Calendar } from 'lucide-react';

const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);

export default function MailTrackingTab({ mail }: { mail: any[] }) {
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('الكل');
    const [deptFilter, setDeptFilter] = useState('الكل');

    // Flatten the mail array to get individual forwards
    const flatMail = mail.flatMap(m => 
        safeArray(m.forwardedTo).map(f => {
            const isObj = typeof f !== 'string';
            return {
                originalId: m.id,
                number: m.number,
                subject: m.subject,
                originalDate: m.date,
                type: m.type,
                targetDept: isObj ? f.department : f,
                status: isObj && f.status ? f.status : 'قيد الإنجاز',
                completionNote: isObj ? f.completionNote : null,
                replyNumber: isObj ? f.replyNumber : null,
                completionDate: isObj ? f.completionDate : null,
                directive: isObj ? f.directive : null,
                readAt: isObj ? f.readAt : null,
                readBy: isObj ? f.readBy : null,
                reroutedFrom: isObj ? f.reroutedFrom : null,
                assignments: isObj ? safeArray(f.assignments) : [],
            };
        })
    );

    // Apply filters
    const filteredMail = flatMail.filter(m => {
        const matchesSearch = !searchQuery || 
            m.subject?.includes(searchQuery) || 
            m.number?.includes(searchQuery);
            
        const matchesStatus = statusFilter === 'الكل' || m.status === statusFilter;
        const matchesDept = deptFilter === 'الكل' || m.targetDept === deptFilter;

        return matchesSearch && matchesStatus && matchesDept;
    });

    // Calculate Statistics
    const totalForwards = flatMail.length;
    const completedForwards = flatMail.filter(m => m.status === 'منجز').length;
    const pendingForwards = flatMail.filter(m => m.status === 'قيد الإنجاز').length;

    const allDepartments = Array.from(new Set(flatMail.map(m => m.targetDept)));

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            {/* Statistics */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-6">
                <div className="bg-white/80 dark:bg-slate-800/80 p-6 rounded-[2rem] shadow-lg border border-slate-200 dark:border-slate-700 flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-indigo-500/20 flex items-center justify-center">
                        <Mail className="w-7 h-7 text-indigo-500" />
                    </div>
                    <div>
                        <p className="text-sm font-bold text-slate-500 dark:text-slate-400">إجمالي الكتب المحولة</p>
                        <p className="text-3xl font-black text-slate-800 dark:text-white">{totalForwards}</p>
                    </div>
                </div>
                <div className="bg-emerald-50 dark:bg-emerald-900/20 p-6 rounded-[2rem] shadow-lg border border-emerald-200 dark:border-emerald-800/50 flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 flex items-center justify-center">
                        <CheckCircle className="w-7 h-7 text-emerald-500" />
                    </div>
                    <div>
                        <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">الكتب المنجزة</p>
                        <p className="text-3xl font-black text-emerald-700 dark:text-emerald-300">{completedForwards}</p>
                    </div>
                </div>
                <div className="bg-amber-50 dark:bg-amber-900/20 p-6 rounded-[2rem] shadow-lg border border-amber-200 dark:border-amber-800/50 flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-amber-500/20 flex items-center justify-center">
                        <Clock className="w-7 h-7 text-amber-500" />
                    </div>
                    <div>
                        <p className="text-sm font-bold text-amber-600 dark:text-amber-400">قيد الإنجاز (متلكئة)</p>
                        <p className="text-3xl font-black text-amber-700 dark:text-amber-300">{pendingForwards}</p>
                    </div>
                </div>
            </div>

            {/* Filters */}
            <div className="bg-white/80 dark:bg-slate-800/80 p-3 sm:p-4 rounded-2xl sm:rounded-3xl shadow-lg border border-slate-200 dark:border-slate-700 flex flex-wrap gap-4 items-center">
                <div className="flex-1 min-w-[200px] relative">
                    <Search className="w-5 h-5 absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input 
                        type="text" 
                        placeholder="ابحث برقم الكتاب أو الموضوع..." 
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-4 pr-12 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/50 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                </div>
                <div className="w-full sm:w-auto relative">
                    <Filter className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <select 
                        value={deptFilter}
                        onChange={(e) => setDeptFilter(e.target.value)}
                        className="w-full sm:w-48 pl-4 pr-10 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/50 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 appearance-none"
                    >
                        <option value="الكل">جميع الشعب</option>
                        {allDepartments.map(dept => (
                            <option key={dept} value={dept}>{dept}</option>
                        ))}
                    </select>
                </div>
                <div className="w-full sm:w-auto relative">
                    <Filter className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <select 
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="w-full sm:w-48 pl-4 pr-10 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/50 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 appearance-none"
                    >
                        <option value="الكل">جميع الحالات</option>
                        <option value="منجز">منجز</option>
                        <option value="قيد الإنجاز">قيد الإنجاز</option>
                    </select>
                </div>
            </div>

            {/* Table */}
            <div className="bg-white/80 dark:bg-slate-800/80 rounded-[2rem] shadow-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                <div className="overflow-x-auto custom-scrollbar max-h-[60vh]">
                    <table className="w-full text-right text-sm">
                        <thead className="bg-slate-100 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300 sticky top-0 z-10">
                            <tr>
                                <th className="p-4 font-black whitespace-nowrap">رقم الكتاب والتاريخ</th>
                                <th className="p-4 font-black min-w-[200px]">الموضوع</th>
                                <th className="p-4 font-black whitespace-nowrap">الشعبة المُحالة إليها</th>
                                <th className="p-4 font-black whitespace-nowrap">الحالة</th>
                                <th className="p-4 font-black min-w-[250px]">ملاحظات الإنجاز / التوجيه</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-700/50 font-bold text-slate-700 dark:text-slate-200">
                            {filteredMail.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="p-10 text-center text-slate-400">لا توجد نتائج مطابقة للبحث.</td>
                                </tr>
                            ) : filteredMail.map((item, idx) => (
                                <tr key={`${item.originalId}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                    <td className="p-4">
                                        <div className="font-mono text-indigo-600 dark:text-indigo-400">{item.number}</div>
                                        <div className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                                            <Calendar className="w-3 h-3"/> {item.originalDate}
                                        </div>
                                    </td>
                                    <td className="p-4 text-sm leading-relaxed">{item.subject}</td>
                                    <td className="p-4 whitespace-nowrap">
                                        <span className="bg-slate-100 dark:bg-slate-700 px-3 py-1.5 rounded-lg text-xs font-black">{item.targetDept}</span>
                                    </td>
                                    <td className="p-4 whitespace-nowrap">
                                        {item.status === 'منجز' ? (
                                            <span className="px-3 py-1.5 rounded-lg text-xs font-black bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center gap-1 w-max">
                                                <CheckCircle className="w-4 h-4"/> منجز
                                            </span>
                                        ) : (
                                            <span className="px-3 py-1.5 rounded-lg text-xs font-black bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center gap-1 w-max">
                                                <Clock className="w-4 h-4"/> قيد الإنجاز
                                            </span>
                                        )}
                                        {item.reroutedFrom && (
                                            <div className="mt-2 text-[10px] bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800/50 p-2 rounded-lg text-indigo-700 dark:text-indigo-400 font-bold w-max">
                                                تمت إعادة توجيهه من: {item.reroutedFrom}
                                            </div>
                                        )}
                                        {item.readAt && (
                                            <div className="mt-2 text-[10px] bg-slate-100 dark:bg-slate-700 p-2 rounded-lg text-slate-500 dark:text-slate-300 w-max">
                                                <div className="font-black mb-1">تمت القراءة بواسطة: {item.readBy}</div>
                                                <div className="font-mono text-slate-400 dark:text-slate-400">{new Date(item.readAt).toLocaleString('ar-IQ')}</div>
                                            </div>
                                        )}
                                        {item.completionDate && (
                                            <div className="text-[10px] text-slate-400 mt-2 font-mono">
                                                {new Date(item.completionDate).toLocaleString('ar-IQ')}
                                            </div>
                                        )}
                                    </td>
                                    <td className="p-4 text-xs leading-relaxed">
                                        {item.status === 'منجز' ? (
                                            <div className="bg-emerald-50 dark:bg-emerald-900/10 p-3 rounded-xl border border-emerald-100 dark:border-emerald-800/30">
                                                {item.replyNumber && <p className="mb-1"><span className="text-emerald-600">كتاب الرد:</span> {item.replyNumber}</p>}
                                                {item.completionNote && <p><span className="text-emerald-600">الملاحظات:</span> {item.completionNote}</p>}
                                            </div>
                                        ) : (
                                            <div className="text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl">
                                                {item.directive ? <><span className="font-black">التوجيه:</span> {item.directive}</> : 'لا يوجد توجيه'}
                                            </div>
                                        )}
                                        {item.assignments && item.assignments.length > 0 && (
                                            <div className="mt-3 bg-purple-50 dark:bg-purple-900/10 p-3 rounded-xl border border-purple-100 dark:border-purple-800/30">
                                                <h5 className="text-xs font-black text-purple-600 dark:text-purple-400 mb-2">إحالات الموظفين:</h5>
                                                <div className="space-y-2">
                                                    {item.assignments.map((assignment: any, aIdx: number) => (
                                                        <div key={aIdx} className="bg-white/60 dark:bg-slate-800/60 p-2 rounded-lg border border-purple-100 dark:border-purple-800/20">
                                                            <div className="flex justify-between items-center mb-1">
                                                                <p className="font-bold text-slate-800 dark:text-white text-[10px]">{assignment.assignedToName}</p>
                                                                <span className={`px-1.5 py-0.5 rounded text-[9px] font-black ${assignment.status === 'منجز' ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>
                                                                    {assignment.status}
                                                                </span>
                                                            </div>
                                                            <p className="text-[10px] text-slate-600 dark:text-slate-400 font-bold mb-1">التوجيه: {assignment.directive}</p>
                                                            {assignment.status === 'منجز' && (
                                                                <div className="bg-emerald-50 dark:bg-emerald-900/10 p-1.5 rounded text-[10px] text-emerald-700 dark:text-emerald-400 mt-1 font-bold">
                                                                    الإجراء: {assignment.actionTaken}
                                                                </div>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
