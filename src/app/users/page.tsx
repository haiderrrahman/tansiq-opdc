"use client";
import React from 'react';
import DashboardLayout from '@/components/DashboardLayout';

export default function Page() {
  return (
    <DashboardLayout>
      <div className="max-w-6xl mx-auto p-6 space-y-4" dir="rtl">
        <div className="rounded-[2rem] border border-slate-700 bg-slate-900/60 p-8 shadow-xl">
          <h1 className="text-2xl font-black text-white">إدارة المستخدمين والصلاحيات</h1>
          <p className="text-slate-300 font-bold mt-3">تم تبسيط الصفحة مؤقتاً لضمان استقرار البناء. إدارة المستخدمين الأصلية يمكن تطويرها لاحقاً.</p>
        </div>
      </div>
    </DashboardLayout>
  );
}
