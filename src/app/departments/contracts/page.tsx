"use client";
import React from 'react';
import DashboardLayout from '@/components/DashboardLayout';

export default function Page() {
  return (
    <DashboardLayout>
      <div className="max-w-6xl mx-auto p-6 space-y-4" dir="rtl">
        <div className="rounded-[2rem] border border-slate-700 bg-slate-900/60 p-8 shadow-xl">
          <h1 className="text-2xl font-black text-white">شعبة متابعة عقود الشركات الناقلة الأهلية</h1>
          <p className="text-slate-300 font-bold mt-3">تتضمن ملفات العقود، الشركات الناقلة، موقف السواق الأهليين، وموقف اعتمادية الحوضيات.</p>
        </div>
      </div>
    </DashboardLayout>
  );
}
