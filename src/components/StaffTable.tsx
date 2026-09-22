import React, { useState } from 'react';
import { STAFF_DATA, StaffMember } from '@/lib/staffData';
import { Search, GraduationCap, Briefcase, ChevronDown } from 'lucide-react';

export default function StaffTable() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState<string>('all');

  const departments = Array.from(new Set(STAFF_DATA.map(s => s.department)));

  const filteredData = STAFF_DATA.filter(staff => {
    const matchesSearch = 
      staff.name.includes(searchQuery) || 
      staff.jobTitle.includes(searchQuery) ||
      staff.position.includes(searchQuery);
    
    const matchesDept = selectedDept === 'all' || staff.department === selectedDept;

    return matchesSearch && matchesDept;
  });

  return (
    <div className="w-full bg-slate-50/50 dark:bg-slate-900/50 rounded-[2rem] border border-slate-200 dark:border-slate-800 p-6 sm:p-8" dir="rtl">
      <div className="flex flex-col sm:flex-row gap-4 mb-8">
        <div className="relative flex-1">
          <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            placeholder="ابحث عن اسم، عنوان وظيفي، أو منصب..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl pr-12 pl-4 py-3.5 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 shadow-sm"
          />
        </div>
        <div className="relative min-w-[250px]">
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3.5 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 shadow-sm pr-10"
          >
            <option value="all">جميع الشعب</option>
            {departments.map(dept => (
              <option key={dept} value={dept}>{dept}</option>
            ))}
          </select>
          <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-100 dark:bg-slate-900/80 text-indigo-900 dark:text-indigo-300">
              <tr>
                <th className="p-4 font-black w-12 text-center">ت</th>
                <th className="p-4 font-black">اسم الموظف</th>
                <th className="p-4 font-black">العنوان الوظيفي</th>
                <th className="p-4 font-black">المنصب الحالي / الملاحظات</th>
                <th className="p-4 font-black">التحصيل الدراسي</th>
                <th className="p-4 font-black">مكان العمل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700/50 text-slate-700 dark:text-slate-300 font-bold">
              {filteredData.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-500">
                    لا توجد نتائج مطابقة للبحث
                  </td>
                </tr>
              ) : (
                filteredData.map((staff, idx) => (
                  <tr key={staff.id} className="hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                    <td className="p-4 text-center text-slate-400">{idx + 1}</td>
                    <td className="p-4">
                      <div className="font-black text-slate-900 dark:text-white text-base">{staff.name}</div>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <Briefcase className="w-4 h-4 text-slate-400" />
                        <span>{staff.jobTitle}</span>
                      </div>
                    </td>
                    <td className="p-4">
                      {staff.position ? (
                        <span className="inline-block px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300 text-xs border border-indigo-100 dark:border-indigo-500/20 leading-relaxed">
                          {staff.position}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                        <GraduationCap className="w-4 h-4" />
                        <span>{staff.education}</span>
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="flex flex-col gap-1">
                        <span className="text-slate-800 dark:text-slate-200">{staff.department}</span>
                        {staff.unit && <span className="text-xs text-slate-500">{staff.unit}</span>}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      
      <div className="mt-6 flex justify-between items-center text-sm font-bold text-slate-500">
        <div>إجمالي العدد: <span className="text-indigo-600 dark:text-indigo-400 text-lg">{filteredData.length}</span> منتسب</div>
      </div>
    </div>
  );
}
