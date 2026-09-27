"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { collection, onSnapshot, doc, setDoc, deleteDoc, serverTimestamp, query, orderBy, addDoc, updateDoc } from 'firebase/firestore';
import { STAFF_DATA } from '@/lib/staffData';
import { Search, GraduationCap, Briefcase, ChevronDown, Plus, Edit, Trash2, UserX, UserCheck } from 'lucide-react';
import { globalShowConfirm } from '@/components/UIProvider';

export default function StaffTable({ canEdit = true, canDelete = true }: { canEdit?: boolean, canDelete?: boolean }) {
  const [staff, setStaff] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState<string>('all');
  const [filterActive, setFilterActive] = useState<string>('active'); // all, active, inactive
  
  const [showModal, setShowModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<any>(null);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    jobTitle: '',
    position: '',
    education: '',
    department: '',
    unit: '',
    employmentType: 'ملاك',
    isActive: true,
    fingerprintNumber: '',
    overtimeHours: '',
    vacationDays: '',
    absenceDays: ''
  });

  useEffect(() => {
    const q = query(collection(db, 'users_login'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, async (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      
      // Auto-seed if empty
      if (data.length === 0 && !snap.metadata.fromCache) {
        // We do this to prevent multiple seeds
        const seeded = localStorage.getItem('staff_seeded');
        if (!seeded) {
          localStorage.setItem('staff_seeded', 'true');
          for (const s of STAFF_DATA) {
            await addDoc(collection(db, 'users_login'), {
              name: s.name,
              jobTitle: s.jobTitle,
              position: s.position || '',
              education: s.education,
              department: s.department,
              unit: s.unit || '',
              employmentType: 'ملاك',
              isActive: true,
              createdAt: serverTimestamp()
            });
          }
        }
      }
      
      setStaff(data);
      setLoading(false);
    });

    return () => unsub();
  }, []);

  const departments = Array.from(new Set(staff.map(s => s.department).filter(Boolean)));

  const filteredData = useMemo(() => {
    return staff.filter(s => {
      const matchesSearch = 
        s.name?.includes(searchQuery) || 
        s.jobTitle?.includes(searchQuery) ||
        s.position?.includes(searchQuery);
      
      const matchesDept = selectedDept === 'all' || s.department === selectedDept;
      
      let matchesActive = true;
      if (filterActive === 'active') matchesActive = s.isActive !== false;
      if (filterActive === 'inactive') matchesActive = s.isActive === false;

      return matchesSearch && matchesDept && matchesActive;
    });
  }, [staff, searchQuery, selectedDept, filterActive]);

  const activeCount = useMemo(() => staff.filter(s => s.isActive !== false).length, [staff]);

  const handleOpenModal = (staffMember: any = null) => {
    if (staffMember) {
      setEditingStaff(staffMember);
      setFormData({
        name: staffMember.name || '',
        jobTitle: staffMember.jobTitle || '',
        position: staffMember.position || '',
        education: staffMember.education || '',
        department: staffMember.department || '',
        unit: staffMember.unit || '',
        employmentType: staffMember.employmentType || 'ملاك',
        isActive: staffMember.isActive !== false,
        fingerprintNumber: staffMember.fingerprintNumber || '',
        overtimeHours: staffMember.overtimeHours || '',
        vacationDays: staffMember.vacationDays || '',
        absenceDays: staffMember.absenceDays || ''
      });
    } else {
      setEditingStaff(null);
      setFormData({
        name: '', jobTitle: '', position: '', education: '', department: '', unit: '', employmentType: 'ملاك', isActive: true, fingerprintNumber: '', overtimeHours: '', vacationDays: '', absenceDays: ''
      });
    }
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingStaff) {
      await updateDoc(doc(db, 'users_login', editingStaff.id), formData);
    } else {
      await addDoc(collection(db, 'users_login'), {
        ...formData,
        createdAt: serverTimestamp()
      });
    }
    setShowModal(false);
  };

  const handleDelete = (id: string) => {
    globalShowConfirm('هل أنت متأكد من حذف هذا السجل نهائياً؟', async () => {
      await deleteDoc(doc(db, 'users_login', id));
    });
  };

  if (loading) return <div className="p-8 text-center text-slate-500 font-bold">جاري تحميل البيانات...</div>;

  return (
    <div className="w-full bg-slate-50/50 dark:bg-slate-900/50 rounded-[2rem] border border-slate-200 dark:border-slate-800 p-6 sm:p-8" dir="rtl">
      
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4 mb-8">
        <div className="flex-1 w-full grid grid-cols-2 md:grid-cols-3 gap-4">
          <div className="relative">
            <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="ابحث عن اسم، عنوان وظيفي، أو منصب..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl pr-12 pl-4 py-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 shadow-sm"
            />
          </div>
          <div className="relative">
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 shadow-sm pr-10"
            >
              <option value="all">جميع الشعب</option>
              {departments.map((dept:any) => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
            <ChevronDown className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
          </div>
          <div className="relative">
            <select
              value={filterActive}
              onChange={(e) => setFilterActive(e.target.value)}
              className="w-full appearance-none bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 shadow-sm pr-10"
            >
              <option value="all">الكل (مفعل ومطفأ)</option>
              <option value="active">المفعلين فقط</option>
              <option value="inactive">المطفأ فقط (نقل/تقاعد)</option>
            </select>
            <ChevronDown className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
          </div>
        </div>

        {canEdit && (
          <button 
            onClick={() => handleOpenModal()} 
            className="w-full lg:w-auto px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-black rounded-2xl shadow-lg shadow-indigo-500/30 flex items-center justify-center gap-2 transition-all"
          >
            <Plus className="w-5 h-5" /> إضافة منتسب
          </button>
        )}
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
                <th className="p-4 font-black text-center">رقم البصمة</th>
                <th className="p-4 font-black text-center">الاضافي الفعلي</th>
                <th className="p-4 font-black text-center">الإجازات</th>
                <th className="p-4 font-black text-center">الغياب</th>
                <th className="p-4 font-black text-center">النوع / الحالة</th>
                {canEdit && <th className="p-4 font-black text-center w-24">إجراءات</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700/50 text-slate-700 dark:text-slate-300 font-bold">
              {filteredData.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 12 : 11} className="p-8 text-center text-slate-500">
                    لا توجد نتائج مطابقة للبحث
                  </td>
                </tr>
              ) : (
                filteredData.map((staffMember, idx) => (
                  <tr key={staffMember.id} className={`hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors ${staffMember.isActive === false ? 'opacity-50 grayscale' : ''}`}>
                    <td className="p-4 text-center text-slate-400">{idx + 1}</td>
                    <td className="p-4">
                      <div className="font-black text-slate-900 dark:text-white text-base flex items-center gap-2">
                        {staffMember.isActive === false && <span title="مطفأ"><UserX className="w-4 h-4 text-rose-500" /></span>}
                        {staffMember.name}
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <Briefcase className="w-4 h-4 text-slate-400" />
                        <span>{staffMember.jobTitle}</span>
                      </div>
                    </td>
                    <td className="p-4">
                      {staffMember.position ? (
                        <span className="inline-block px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300 text-xs border border-indigo-100 dark:border-indigo-500/20 leading-relaxed">
                          {staffMember.position}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                        <GraduationCap className="w-4 h-4" />
                        <span>{staffMember.education}</span>
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="flex flex-col gap-1">
                        <span className="text-slate-800 dark:text-slate-200">{staffMember.department}</span>
                        {staffMember.unit && <span className="text-xs text-slate-500">{staffMember.unit}</span>}
                      </div>
                    </td>
                    <td className="p-4 text-center">
                      <span className="font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700">{staffMember.fingerprintNumber || '-'}</span>
                    </td>
                    <td className="p-4 text-center">
                      <span className="font-black text-emerald-600 dark:text-emerald-400">{staffMember.overtimeHours || '-'}</span>
                    </td>
                    <td className="p-4 text-center">
                      <span className="font-bold text-amber-600 dark:text-amber-400">{staffMember.vacationDays || '-'}</span>
                    </td>
                    <td className="p-4 text-center">
                      <span className="font-bold text-rose-600 dark:text-rose-400">{staffMember.absenceDays || '-'}</span>
                    </td>
                    <td className="p-4 text-center">
                      <div className="flex flex-col items-center gap-1">
                        <span className="px-2 py-1 text-xs rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold">
                          {staffMember.employmentType || 'ملاك'}
                        </span>
                        {staffMember.isActive === false && (
                          <span className="text-[10px] text-rose-500 font-black">مطفأ</span>
                        )}
                      </div>
                    </td>
                    {canEdit && (
                      <td className="p-4">
                        <div className="flex items-center justify-center gap-2">
                          <button onClick={() => handleOpenModal(staffMember)} className="p-2 bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/30 rounded-lg transition-colors">
                            <Edit className="w-4 h-4" />
                          </button>
                          {canDelete && (
                            <button onClick={() => handleDelete(staffMember.id)} className="p-2 bg-slate-100 dark:bg-slate-800 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/30 rounded-lg transition-colors">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      
      <div className="mt-6 flex justify-between items-center text-sm font-bold text-slate-500 bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
        <div className="flex gap-6">
          <div>إجمالي العدد الكلي: <span className="text-slate-800 dark:text-white text-lg">{staff.length}</span></div>
          <div className="text-emerald-600 dark:text-emerald-400">العدد الفعلي (المفعلين): <span className="text-lg">{activeCount}</span></div>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 w-full max-w-2xl border border-slate-200 dark:border-slate-800 shadow-2xl animate-in fade-in zoom-in duration-200">
            <h3 className="text-xl font-black text-slate-800 dark:text-white mb-6 border-b border-slate-200 dark:border-slate-800 pb-4">
              {editingStaff ? 'تعديل بيانات المنتسب' : 'إضافة منتسب جديد'}
            </h3>
            <form onSubmit={handleSave} className="space-y-4 text-sm">
              <div className="grid grid-cols-2 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-500 font-bold mb-1">الاسم الكامل *</label>
                  <input required type="text" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">العنوان الوظيفي</label>
                  <input type="text" value={formData.jobTitle} onChange={e => setFormData({...formData, jobTitle: e.target.value})} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">المنصب</label>
                  <input type="text" value={formData.position} onChange={e => setFormData({...formData, position: e.target.value})} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">التحصيل الدراسي</label>
                  <input type="text" value={formData.education} onChange={e => setFormData({...formData, education: e.target.value})} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">الشعبة</label>
                  <input type="text" value={formData.department} onChange={e => setFormData({...formData, department: e.target.value})} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">الوحدة</label>
                  <input type="text" value={formData.unit} onChange={e => setFormData({...formData, unit: e.target.value})} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">نوع التعيين</label>
                  <select value={formData.employmentType} onChange={e => setFormData({...formData, employmentType: e.target.value})} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500">
                    <option value="ملاك">ملاك</option>
                    <option value="عقد">عقد</option>
                    <option value="منتسب ملاك">منتسب ملاك</option>
                    <option value="منتسب عقد">منتسب عقد</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">رقم البصمة</label>
                  <input type="text" value={formData.fingerprintNumber} onChange={e => setFormData({...formData, fingerprintNumber: e.target.value})} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">عدد ساعات الاضافي الفعلي</label>
                  <input type="text" value={formData.overtimeHours} onChange={e => setFormData({...formData, overtimeHours: e.target.value})} placeholder="مثال: 02:55" className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">ايام الاجازات</label>
                  <input type="number" value={formData.vacationDays} onChange={e => setFormData({...formData, vacationDays: e.target.value})} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" />
                </div>
                <div>
                  <label className="block text-slate-500 font-bold mb-1">ايام الغياب</label>
                  <input type="number" value={formData.absenceDays} onChange={e => setFormData({...formData, absenceDays: e.target.value})} className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2 font-bold focus:outline-none focus:border-indigo-500" />
                </div>
              </div>

              <div className="mt-6 p-4 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
                    {formData.isActive ? <UserCheck className="w-4 h-4 text-emerald-500"/> : <UserX className="w-4 h-4 text-rose-500"/>}
                    حالة المنتسب
                  </h4>
                  <p className="text-xs text-slate-500 mt-1">عند الإطفاء، لن يتم احتسابه ضمن العدد الفعلي للموظفين (يستخدم للنقل أو التقاعد).</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" checked={formData.isActive} onChange={(e) => setFormData({...formData, isActive: e.target.checked})} />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-emerald-500"></div>
                </label>
              </div>

              <div className="flex justify-end gap-3 mt-8 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setShowModal(false)} className="px-6 py-2 rounded-xl font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                  إلغاء
                </button>
                <button type="submit" className="px-6 py-2 rounded-xl font-black bg-indigo-600 text-white hover:bg-indigo-500 transition-colors shadow-lg shadow-indigo-500/20">
                  حفظ البيانات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
