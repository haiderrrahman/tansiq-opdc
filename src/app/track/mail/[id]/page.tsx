'use client';

import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { ShieldCheck, XCircle, Loader2, Calendar, Building2, UserCheck, Hash, FileCheck2, Lock } from 'lucide-react';

interface VerificationRecord {
    mailId: string;
    type: 'وارد' | 'صادر';
    number: string;
    date: string;
    party?: string;
    statusLabel: string;
    signerName?: string;
    department?: string;
    sha256Short?: string;
    verifiedAt?: string;
}

export default function VerifyMailAuthenticityPage({ params }: { params: { id: string } }) {
    const [record, setRecord] = useState<VerificationRecord | null>(null);
    const [loading, setLoading] = useState(true);
    const [notFound, setNotFound] = useState(false);

    useEffect(() => {
        const load = async () => {
            try {
                const snap = await getDoc(doc(db, 'mail_verifications', params.id));
                if (snap.exists()) {
                    setRecord(snap.data() as VerificationRecord);
                } else {
                    setNotFound(true);
                }
            } catch {
                setNotFound(true);
            } finally {
                setLoading(false);
            }
        };
        void load();
    }, [params.id]);

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-950 via-[#071a12] to-slate-950 text-white flex items-center justify-center p-4 sm:p-6 font-sans" dir="rtl">
            <div className="w-full max-w-xl rounded-[2rem] bg-slate-900/90 border border-emerald-500/30 shadow-2xl overflow-hidden backdrop-blur-xl">
                {/* الترويسة الرسمية */}
                <div className="px-6 py-5 bg-gradient-to-r from-emerald-900/60 via-teal-900/50 to-slate-900 border-b border-emerald-500/25 text-center space-y-1">
                    <p className="text-xs font-bold text-emerald-300">وزارة النفط — شركة توزيع المنتجات النفطية</p>
                    <h1 className="text-lg sm:text-xl font-black text-white">قسم التنسيق والمتابعة المركزي</h1>
                    <p className="text-[11px] font-bold text-slate-300">بوابة التحقق الإلكتروني من صحة صدور الكتب الرسمية</p>
                </div>

                <div className="p-6 sm:p-7">
                    {loading ? (
                        <div className="py-12 flex flex-col items-center justify-center gap-3 text-emerald-300">
                            <Loader2 className="w-9 h-9 animate-spin" />
                            <p className="text-sm font-black">جاري التحقق من صحة صدور الكتاب...</p>
                        </div>
                    ) : notFound || !record ? (
                        <div className="py-10 text-center space-y-3">
                            <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
                                <XCircle className="w-9 h-9" />
                            </div>
                            <h2 className="text-lg font-black text-rose-300">تعذّر العثور على قيد تحقق مطابق</h2>
                            <p className="text-xs sm:text-sm font-bold text-slate-400 leading-relaxed">
                                رمز التحقق غير مسجل في منظومة صحة الصدور أو لم يتم ختم الكتاب إلكترونياً بعد.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-5">
                            {/* شارة التحقق المعتمدة */}
                            <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center gap-3.5">
                                <div className="w-12 h-12 rounded-2xl bg-emerald-500/25 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
                                    <ShieldCheck className="w-7 h-7" />
                                </div>
                                <div>
                                    <div className="text-xs font-black text-emerald-300">وثيقة إلكترونية موثّقة وصحيحة الصدور ✓</div>
                                    <div className="text-base font-black text-white mt-0.5">{record.statusLabel}</div>
                                </div>
                            </div>

                            {/* بيانات صحة الصدور غير السرية فقط */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="p-3.5 rounded-2xl bg-slate-800/70 border border-slate-700/70">
                                    <div className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5">
                                        <FileCheck2 className="w-3.5 h-3.5 text-emerald-400" /> نوع الكتاب
                                    </div>
                                    <div className="text-sm font-black text-white mt-1">
                                        {record.type === 'صادر' ? 'بريد صادر رسمي' : 'بريد وارد رسمي'}
                                    </div>
                                </div>

                                <div className="p-3.5 rounded-2xl bg-slate-800/70 border border-slate-700/70">
                                    <div className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5">
                                        <Hash className="w-3.5 h-3.5 text-emerald-400" /> الرقم الإلكتروني
                                    </div>
                                    <div className="text-base font-black font-mono text-emerald-300 mt-1">{record.number}</div>
                                </div>

                                <div className="p-3.5 rounded-2xl bg-slate-800/70 border border-slate-700/70">
                                    <div className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5">
                                        <Calendar className="w-3.5 h-3.5 text-emerald-400" /> التاريخ
                                    </div>
                                    <div className="text-sm font-black font-mono text-white mt-1">{record.date}</div>
                                </div>

                                {record.party && (
                                    <div className="p-3.5 rounded-2xl bg-slate-800/70 border border-slate-700/70">
                                        <div className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5">
                                            <Building2 className="w-3.5 h-3.5 text-emerald-400" /> الجهة
                                        </div>
                                        <div className="text-sm font-black text-white mt-1">{record.party}</div>
                                    </div>
                                )}

                                {record.signerName && (
                                    <div className="p-3.5 rounded-2xl bg-slate-800/70 border border-slate-700/70 sm:col-span-2">
                                        <div className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5">
                                            <UserCheck className="w-3.5 h-3.5 text-emerald-400" /> الموقّع / الجهة المصادقة
                                        </div>
                                        <div className="text-sm font-black text-white mt-1">
                                            {record.signerName}
                                            {record.department ? ` — ${record.department}` : ''}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {record.sha256Short && (
                                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between text-[11px]">
                                    <span className="text-slate-400 font-bold">بصمة التحقق الرقمية (SHA-256)</span>
                                    <span className="font-mono font-black text-cyan-300 tracking-wider" dir="ltr">
                                        {record.sha256Short.toUpperCase()}
                                    </span>
                                </div>
                            )}

                            {/* إشعار السرية */}
                            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2 text-[11px] font-bold text-amber-200/90">
                                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                                <span>
                                    حفاظاً على سرية المراسلات الرسمية، تعرض هذه الصفحة بيانات صحة الصدور الأساسية فقط ولا تكشف نص الكتاب أو مرفقاته.
                                </span>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
