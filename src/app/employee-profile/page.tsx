"use client";
import React, { Suspense } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { useAuth } from '@/modules/auth/AuthContext';
import { useRouter } from 'next/navigation';
import { Briefcase } from 'lucide-react';
import EmployeeProfileTabs from '@/components/EmployeeProfileTabs';
import { isExternalInquiryUser } from '@/lib/departments';

function EmployeeProfileContent() {
    const { user, profile, loading } = useAuth() as any;
    const router = useRouter();

    React.useEffect(() => {
        if (!loading && !user) router.replace('/auth/login');
        if (!loading && user && isExternalInquiryUser(profile || user)) {
            router.replace('/departments/central?tab=inquiries');
        }
    }, [user, profile, loading, router]);

    if (loading || !user || isExternalInquiryUser(profile || user)) return (
        <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#050810]">
            <div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
        </div>
    );

    const isAdmin = profile?.role === 'admin' || user?.role === 'admin';

    return (
        <DashboardLayout>
            <div className="max-w-[1600px] mx-auto space-y-6 pb-20 animate-in fade-in duration-200 mt-6">
                <div className="flex items-center gap-4 mb-8 relative z-10 no-print">
                    <div className="h-14 w-14 rounded-2xl flex items-center justify-center border shadow-sm bg-orange-500/20 border-orange-500/50">
                        <Briefcase className="w-7 h-7 text-orange-500" />
                    </div>
                    <div>
                        <h2 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">ملفي الشخصي</h2>
                        <p className="text-sm font-bold mt-1 text-orange-600 dark:text-orange-400">سجل الخدمات والوثائق الوظيفية</p>
                    </div>
                </div>

                <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
                    <EmployeeProfileTabs employeeId={user.uid} isAdmin={isAdmin} />
                </div>
            </div>
        </DashboardLayout>
    );
}

export default function EmployeeProfilePage() {
    return (
        <Suspense fallback={
            <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#050810]">
                <div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
            </div>
        }>
            <EmployeeProfileContent />
        </Suspense>
    );
}
