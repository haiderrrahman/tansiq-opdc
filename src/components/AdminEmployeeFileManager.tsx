"use client";

import React, { useState, useEffect } from 'react';
import { listenQualityStaffRoster } from '@/lib/qualityRoster';
import EmployeeProfileTabs from './EmployeeProfileTabs';
import { Users, Search, User } from 'lucide-react';

export default function AdminEmployeeFileManager() {
    const [employees, setEmployees] = useState<any[]>([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);

    useEffect(() => {
        const unsub = listenQualityStaffRoster((canonicalRoster) => {
            const sorted = [...canonicalRoster].sort((a, b) =>
                String(a.name || '').localeCompare(String(b.name || ''), 'ar')
            );
            setEmployees(sorted);
        });
        return () => unsub();
    }, []);

    if (selectedEmployeeId) {
        return (
            <EmployeeProfileTabs 
                employeeId={selectedEmployeeId} 
                isAdmin={true} 
                onBack={() => setSelectedEmployeeId(null)} 
            />
        );
    }

    const filtered = employees.filter(emp => 
        (emp.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (emp.email || '').toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center gap-3 mb-6 border-b border-slate-200 dark:border-slate-700 pb-4">
                <Users className="w-8 h-8 text-orange-600 dark:text-orange-400" />
                <h2 className="text-2xl font-black text-slate-800 dark:text-white">إدارة ملفات الموظفين</h2>
            </div>

            <div className="relative mb-6">
                <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input 
                    type="text" 
                    placeholder="ابحث عن موظف بالاسم أو البريد..." 
                    className="w-full h-12 rounded-xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-slate-800/80 pr-12 pl-4 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-orange-500/50"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {filtered.map(emp => (
                    <div 
                        key={emp.id} 
                        onClick={() => setSelectedEmployeeId(emp.id)}
                        className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 cursor-pointer hover:border-orange-400 dark:hover:border-orange-500 transition-all flex items-center gap-4"
                    >
                        <div className="w-12 h-12 bg-orange-100 dark:bg-orange-500/20 rounded-full flex items-center justify-center flex-shrink-0">
                            {emp.photoURL ? (
                                <img src={emp.photoURL} alt={emp.name} className="w-full h-full rounded-full object-cover" />
                            ) : (
                                <User className="w-6 h-6 text-orange-500" />
                            )}
                        </div>
                        <div className="overflow-hidden">
                            <h4 className="font-black text-slate-800 dark:text-white truncate">{emp.name || emp.email || 'بدون اسم'}</h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-1">{emp.role === 'admin' ? 'مدير نظام' : emp.department || 'موظف'}</p>
                        </div>
                    </div>
                ))}
            </div>
            
            {filtered.length === 0 && (
                <div className="text-center py-12 text-slate-500 font-bold bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                    لا يوجد موظفين يطابقون البحث
                </div>
            )}
        </div>
    );
}
