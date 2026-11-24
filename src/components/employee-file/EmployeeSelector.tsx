"use client";

import React, { useState, useEffect } from 'react';
import { listenQualityStaffRoster, isStaffInTotalCadre } from '@/lib/qualityRoster';
import { Users, Search, X } from 'lucide-react';

export default function EmployeeSelector({ 
  selectedIds, 
  onChange 
}: { 
  selectedIds: string[], 
  onChange: (ids: string[]) => void 
}) {
  const [employees, setEmployees] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const unsub = listenQualityStaffRoster((canonicalRoster) => {
      const active = canonicalRoster
        .filter((emp) => isStaffInTotalCadre(emp))
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ar'));
      setEmployees(active);
    });
    return () => unsub();
  }, []);

  const filteredEmployees = employees.filter(emp => 
    emp.name?.toLowerCase().includes(searchTerm.toLowerCase()) || 
    emp.jobTitle?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const toggleEmployee = (id: string) => {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter(i => i !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  return (
    <div className="relative mb-4">
      <label className="block text-slate-500 font-bold mb-2 text-sm">توجيه إلى الموظفين (اختياري)</label>
      
      <div 
        className="w-full min-h-[48px] rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a1c13]/80 px-4 py-2 cursor-pointer flex flex-wrap gap-2 items-center"
        onClick={() => setIsOpen(!isOpen)}
      >
        {selectedIds.length === 0 ? (
          <span className="text-slate-400 text-sm font-bold">موجه للجميع (عام)</span>
        ) : (
          selectedIds.map(id => {
            const emp = employees.find(e => e.id === id);
            return (
              <span key={id} className="bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1">
                {emp?.name || 'غير معروف'}
                <button 
                  onClick={(e) => { e.stopPropagation(); toggleEmployee(id); }}
                  className="hover:text-rose-500 transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })
        )}
      </div>

      {isOpen && (
        <div className="absolute top-full mt-2 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-50 p-3 max-h-60 flex flex-col">
          <div className="relative mb-3">
            <Search className="w-4 h-4 absolute right-3 top-3 text-slate-400" />
            <input 
              type="text" 
              placeholder="ابحث عن موظف..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-9 py-2 text-sm focus:outline-none"
            />
          </div>
          <div className="flex-1 overflow-y-auto space-y-1 custom-scrollbar">
            {filteredEmployees.map(emp => (
              <div 
                key={emp.id}
                onClick={() => toggleEmployee(emp.id)}
                className={`p-2 rounded-lg cursor-pointer flex items-center justify-between transition-colors ${
                  selectedIds.includes(emp.id) ? 'bg-indigo-50 dark:bg-indigo-900/30' : 'hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                <div>
                  <div className={`text-sm font-bold ${selectedIds.includes(emp.id) ? 'text-indigo-700 dark:text-indigo-400' : 'text-slate-700 dark:text-slate-300'}`}>
                    {emp.name}
                  </div>
                  <div className="text-xs text-slate-500">{emp.jobTitle} - {emp.department}</div>
                </div>
                {selectedIds.includes(emp.id) && <div className="w-3 h-3 bg-indigo-500 rounded-full" />}
              </div>
            ))}
            {filteredEmployees.length === 0 && (
              <div className="text-center text-slate-500 text-sm py-4">لا يوجد نتائج</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
