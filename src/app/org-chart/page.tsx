"use client";

import React, { useEffect } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter } from 'next/navigation';

export default function OrgChart() {
  const { user, loading } = useAuth() as any;
  const router = useRouter();

  useEffect(() => { 
    if (!loading && !user) {
      router.replace('/auth/login');
    }
  }, [user, loading, router]);

  const branches = [
    {
      title: "شعبة الإدارة والحاسبة",
      color: "bg-slate-500",
      textColor: "text-slate-800 dark:text-slate-100",
      borderColor: "border-slate-600",
      units: [
        "وحدة البصمة",
        "وحدة الوارد",
        "وحدة الصادر",
        "وحدة الأرشفة",
        "وحدة الإبراق"
      ]
    },
    {
      title: "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد",
      color: "bg-slate-500",
      textColor: "text-slate-800 dark:text-slate-100",
      borderColor: "border-slate-600",
      units: [
        "وحدة المتابعة العامة في مقر الشركة",
        "وحدة المتابعة الفنية لهيأة توزيع بغداد",
        "وحدة متابعة محطات الكهرباء",
        "وحدة متابعة المستودعات والشركات الناقلة الأهلية",
        "وحدة متابعة نشاط النقل والتكييل"
      ]
    },
    {
      title: "شعبة متابعة الحوضيات",
      color: "bg-slate-500",
      textColor: "text-slate-800 dark:text-slate-100",
      borderColor: "border-slate-600",
      units: [
        "وحدة متابعة الحوضيات / بغداد - كركوك - ديالى - واسط",
        "وحدة متابعة الحوضيات / الفرات الأوسط",
        "وحدة متابعة الحوضيات / الجنوبية",
        "وحدة متابعة الحوضيات / الغربية",
        "وحدة إدارة الأرشفة"
      ]
    },
    {
      title: "شعبة النقل الأهلي",
      color: "bg-slate-500",
      textColor: "text-slate-800 dark:text-slate-100",
      borderColor: "border-slate-600",
      units: [
        "وحدة متابعة مواقع التحميل والتفريغ",
        "وحدة الإدارة",
        "وحدة منع ورفع المنع الخاصة بالسائقين والحوضيات",
        "وحدة الاعتمادية"
      ]
    },
    {
      title: "شعبة متابعة فروع الفرات الأوسط",
      color: "bg-slate-500",
      textColor: "text-slate-800 dark:text-slate-100",
      borderColor: "border-slate-600",
      units: [
        "وحدة متابعة المستودعات",
        "وحدة المتابعة الفنية لهيأة توزيع الفرات الأوسط"
      ]
    },
    {
      title: "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى",
      color: "bg-slate-500",
      textColor: "text-slate-800 dark:text-slate-100",
      borderColor: "border-slate-600",
      units: [
        "وحدة المستودعات والشركات الناقلة الأهلية",
        "وحدة المتابعة الفنية لهيأة توزيع المنطقة الغربية وفرعي كركوك وديالى"
      ]
    },
    {
      title: "شعبة متابعة المنطقة الجنوبية وفرع واسط",
      color: "bg-slate-500",
      textColor: "text-slate-800 dark:text-slate-100",
      borderColor: "border-slate-600",
      units: [
        "وحدة متابعة المستودعات",
        "وحدة المتابعة الفنية لهيأة توزيع المنطقة الجنوبية وفرع واسط"
      ]
    },
    {
      title: "شعبة المتابعة اللوجستية",
      color: "bg-slate-500",
      textColor: "text-slate-800 dark:text-slate-100",
      borderColor: "border-slate-600",
      units: [
        "وحدة متابعة اللجان التحقيقية",
        "وحدة المتابعة التقنية للأنظمة والبرامج الخاصة بالحوضيات",
        "وحدة متابعة إجابات المراسلات"
      ]
    }
  ];

  if (loading) return null;

  return (
    <DashboardLayout>
      <div className="p-4 sm:p-8 w-full max-w-[1800px] mx-auto min-h-screen overflow-auto font-sans" dir="rtl">
        {/* Top Header Section */}
        <div className="mb-12 relative flex flex-col md:flex-row justify-center md:justify-between items-center px-4 xl:px-32">
          {/* Empty div for flex spacing on large screens */}
          <div className="hidden md:block w-64"></div>
          
          <div className="text-center px-12 py-5 border-2 border-slate-500 rounded-lg bg-slate-100 dark:bg-slate-800/80 shadow-lg relative z-10 mb-6 md:mb-0">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white leading-tight">مخطط هيكلة قسم التنسيق والمتابعة<br/>المركزي</h1>
          </div>
          
          <div className="w-64">
            <div className="px-6 py-4 border border-slate-400 rounded-sm bg-white dark:bg-slate-700 shadow-md z-10 items-center justify-center flex text-center">
              <span className="font-bold text-slate-800 dark:text-slate-100 text-sm">وحدة الجودة وتقييم الأداء المؤسسي</span>
            </div>
          </div>
          
          {/* Connector Line to Title */}
          <div className="absolute top-1/2 left-[16rem] right-[calc(50%+10rem)] transform -translate-y-1/2 h-[2px] bg-slate-400 dark:bg-slate-600 hidden xl:block z-0"></div>
        </div>

        {/* Tree Container */}
        <div className="relative mt-8 max-w-[1600px] mx-auto">
          {/* Main vertical line from Title to Horizontal Connector */}
          <div className="w-[2px] h-10 bg-slate-400 dark:bg-slate-600 mx-auto hidden xl:block -mt-12 mb-0"></div>
          
          {/* Horizontal Connector for all branches */}
          <div className="h-[2px] bg-slate-400 dark:bg-slate-600 mx-auto hidden xl:block" style={{ width: 'calc(100% - 12.5%)' }}></div>
          
          {/* Branches Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8 gap-4 mt-8 xl:mt-0">
            {branches.map((branch, index) => (
              <div key={index} className="flex flex-col items-center">
                {/* Vertical Connector to individual branch */}
                <div className="w-[2px] h-6 bg-slate-400 dark:bg-slate-600 hidden xl:block"></div>
                
                {/* Branch Header */}
                <div className={`w-full p-4 border border-slate-500 rounded-sm text-center shadow-md min-h-[90px] flex items-center justify-center bg-slate-500/80 dark:bg-slate-600/80 text-white z-10`}>
                  <h2 className="font-black text-sm lg:text-[13px] leading-tight drop-shadow-md">{branch.title}</h2>
                </div>
                
                {/* Units Connector Line (vertical) */}
                {branch.units.length > 0 && (
                  <div className="w-[2px] h-6 bg-slate-400 dark:bg-slate-600"></div>
                )}
                
                {/* Units List */}
                <div className="flex flex-col w-full space-y-3 relative items-center">
                   {/* Vertical line passing through units */}
                   <div className="absolute top-0 bottom-4 right-1/2 transform translate-x-1/2 w-[2px] bg-slate-400 dark:bg-slate-600 z-0"></div>
                   
                  {branch.units.map((unit, unitIdx) => (
                    <div key={unitIdx} className="relative z-10 px-2 py-3 text-center border rounded-sm bg-slate-100 dark:bg-slate-800 shadow-sm border-slate-300 dark:border-slate-600 hover:shadow-md transition-shadow w-11/12 mx-auto">
                      <span className="text-[12px] lg:text-[13px] font-bold text-slate-700 dark:text-slate-200">{unit}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Statistics Box */}
        <div className="mt-16 flex justify-end xl:justify-start px-8">
          <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
            <div className="flex items-center gap-4 mb-3 justify-end xl:justify-start">
              <span className="min-w-[180px]">عدد الوحدات الرأسية:</span>
              <span className="px-4 py-1 border border-slate-400 dark:border-slate-600 rounded-sm text-center min-w-[3rem] bg-white dark:bg-slate-800">1</span>
            </div>
            <div className="flex items-center gap-4 mb-3 justify-end xl:justify-start">
              <span className="min-w-[180px]">عدد الشعب:</span>
              <span className="px-4 py-1 border border-slate-400 dark:border-slate-600 rounded-sm text-center min-w-[3rem] bg-white dark:bg-slate-800">8</span>
            </div>
            <div className="flex items-center gap-4 justify-end xl:justify-start">
              <span className="min-w-[180px]">عدد الوحدات المرتبطة بالشعب:</span>
              <span className="px-4 py-1 border border-slate-400 dark:border-slate-600 rounded-sm text-center min-w-[3rem] bg-white dark:bg-slate-800">28</span>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
