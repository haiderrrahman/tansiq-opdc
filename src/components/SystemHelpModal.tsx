"use client";

import React, { useState, useEffect } from 'react';
import { 
    X, 
    Search, 
    BookOpen, 
    Mail, 
    User, 
    Award, 
    Fingerprint, 
    Cpu, 
    FileText, 
    Truck, 
    BarChart3, 
    ShieldCheck, 
    CheckCircle2, 
    HelpCircle, 
    Sparkles, 
    ChevronRight, 
    Lightbulb, 
    Info,
    ClipboardList
} from 'lucide-react';
import { SYSTEM_GUIDES, SystemGuide, getGuideById } from '@/lib/systemGuides';

interface SystemHelpModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialSection?: string;
}

const ICON_MAP: Record<string, React.ReactNode> = {
    Mail: <Mail className="w-5 h-5" />,
    User: <User className="w-5 h-5" />,
    Award: <Award className="w-5 h-5" />,
    Fingerprint: <Fingerprint className="w-5 h-5" />,
    Cpu: <Cpu className="w-5 h-5" />,
    FileText: <FileText className="w-5 h-5" />,
    Truck: <Truck className="w-5 h-5" />,
    BarChart3: <BarChart3 className="w-5 h-5" />,
    ShieldCheck: <ShieldCheck className="w-5 h-5" />,
    ClipboardList: <ClipboardList className="w-5 h-5" />
};

export default function SystemHelpModal({
    isOpen,
    onClose,
    initialSection = 'mail'
}: SystemHelpModalProps) {
    const [selectedGuideId, setSelectedGuideId] = useState<string>(initialSection);
    const [searchQuery, setSearchQuery] = useState('');

    useEffect(() => {
        if (initialSection) {
            setSelectedGuideId(initialSection);
        }
    }, [initialSection, isOpen]);

    if (!isOpen) return null;

    const filteredGuides = SYSTEM_GUIDES.filter(g => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
            g.title.toLowerCase().includes(q) ||
            g.summary.toLowerCase().includes(q) ||
            g.steps.some(s => s.title.toLowerCase().includes(q) || s.description.toLowerCase().includes(q))
        );
    });

    const activeGuide = getGuideById(selectedGuideId) || SYSTEM_GUIDES[0];

    return (
        <div className="fixed inset-0 z-[600] flex items-center justify-center bg-black/80 backdrop-blur-md p-2 sm:p-4 animate-in fade-in zoom-in-95 font-sans" dir="rtl">
            <div className="bg-slate-900/95 backdrop-blur-2xl rounded-[2.5rem] shadow-[0_25px_70px_rgb(0,0,0,0.7)] w-full max-w-5xl h-[92vh] max-h-[850px] overflow-hidden border border-slate-700/80 flex flex-col text-slate-100">
                
                {/* Header */}
                <div className="px-6 py-4.5 bg-gradient-to-r from-indigo-950/80 via-slate-900 to-slate-900 border-b border-slate-700/60 flex items-center justify-between gap-4 flex-shrink-0">
                    <div className="flex items-center gap-3.5">
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25 flex-shrink-0">
                            <BookOpen className="w-6 h-6" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-lg sm:text-xl font-black text-white">
                                    دليل استخدام وإرشادات النظام
                                </h2>
                                <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[10px] font-black flex items-center gap-1">
                                    <Sparkles className="w-2.5 h-2.5" />
                                    مساعدة تفاعلية
                                </span>
                            </div>
                            <p className="text-xs text-slate-400 font-bold mt-0.5">
                                إرشادات وخطوات تعليمية تفصيلية لكل شاشة ووظيفة في نظام قسم التنسيق والمتابعة
                            </p>
                        </div>
                    </div>

                    <button
                        onClick={onClose}
                        className="p-2.5 rounded-2xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors border border-transparent hover:border-slate-700"
                        title="إغلاق"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Sub-bar with search */}
                <div className="px-6 py-3 bg-slate-950/60 border-b border-slate-800/80 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 flex-shrink-0">
                    <div className="relative flex-1 max-w-md">
                        <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="ابحث في تعليمات وخطوات العمل (مثال: سكنر، علاوات، بصمة، تهميش)..."
                            className="w-full pr-10 pl-4 py-2 bg-slate-900 border border-slate-700/80 rounded-xl text-xs sm:text-sm font-bold text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
                        />
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery('')}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs"
                            >
                                ✕
                            </button>
                        )}
                    </div>
                    <div className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5 self-end sm:self-auto">
                        <Info className="w-3.5 h-3.5 text-cyan-400" />
                        <span>اختر القسم من القائمة الجانبية لعرض خطواته</span>
                    </div>
                </div>

                {/* Main Content Area */}
                <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
                    
                    {/* Sidebar Tabs */}
                    <div className="w-full md:w-72 bg-slate-950/40 border-b md:border-b-0 md:border-l border-slate-800/80 p-3 overflow-y-auto custom-scrollbar flex md:flex-col gap-1.5 flex-shrink-0 max-h-36 md:max-h-full">
                        {filteredGuides.map(guide => {
                            const isSelected = guide.id === activeGuide.id;
                            const iconNode = ICON_MAP[guide.icon] || <HelpCircle className="w-5 h-5" />;

                            return (
                                <button
                                    key={guide.id}
                                    onClick={() => setSelectedGuideId(guide.id)}
                                    className={`w-full text-right p-3 rounded-2xl transition-all flex items-center justify-between gap-3 group ${
                                        isSelected
                                            ? 'bg-gradient-to-r from-indigo-600 to-indigo-700 text-white shadow-lg shadow-indigo-600/30'
                                            : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                                    }`}
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className={`p-2 rounded-xl shrink-0 ${
                                            isSelected ? 'bg-white/20 text-white' : 'bg-slate-800 text-indigo-400 group-hover:bg-indigo-500/20'
                                        }`}>
                                            {iconNode}
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-xs sm:text-sm font-black truncate">
                                                {guide.shortTitle}
                                            </p>
                                            <p className={`text-[10px] font-bold truncate mt-0.5 ${
                                                isSelected ? 'text-indigo-100' : 'text-slate-400'
                                            }`}>
                                                {guide.category}
                                            </p>
                                        </div>
                                    </div>
                                    <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${
                                        isSelected ? 'rotate-180 text-white' : 'text-slate-500 opacity-0 md:opacity-100 group-hover:translate-x-1'
                                    }`} />
                                </button>
                            );
                        })}
                    </div>

                    {/* Guide Details View */}
                    <div className="flex-1 p-5 sm:p-7 overflow-y-auto custom-scrollbar space-y-6">
                        
                        {/* Title & Badge */}
                        <div className="bg-gradient-to-br from-indigo-950/40 via-slate-800/40 to-slate-900/60 p-5 rounded-3xl border border-indigo-500/20 shadow-md">
                            <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                                <span className="px-3 py-1 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-xs font-black">
                                    {activeGuide.badge}
                                </span>
                                <span className="text-xs font-bold text-slate-400">
                                    التصنيف: {activeGuide.category}
                                </span>
                            </div>
                            <h3 className="text-lg sm:text-2xl font-black text-white">
                                {activeGuide.title}
                            </h3>
                            <p className="text-xs sm:text-sm text-slate-300 font-bold mt-2 leading-relaxed">
                                {activeGuide.summary}
                            </p>
                        </div>

                        {/* Steps Section */}
                        <div className="space-y-4">
                            <h4 className="text-xs font-black text-cyan-400 uppercase tracking-wider flex items-center gap-2">
                                <Lightbulb className="w-4 h-4" />
                                <span>خطوات العمل وطريقة الاستخدام:</span>
                            </h4>

                            <div className="grid grid-cols-1 gap-3.5">
                                {activeGuide.steps.map((step, idx) => (
                                    <div
                                        key={idx}
                                        className="p-4 sm:p-5 rounded-2xl bg-slate-800/60 border border-slate-700/60 hover:border-indigo-500/40 transition-colors space-y-2"
                                    >
                                        <div className="flex items-center gap-2.5">
                                            <span className="w-6 h-6 rounded-lg bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 text-xs font-black flex items-center justify-center shrink-0">
                                                {idx + 1}
                                            </span>
                                            <h5 className="text-sm font-black text-white">
                                                {step.title}
                                            </h5>
                                        </div>
                                        <p className="text-xs sm:text-sm text-slate-300 font-medium leading-relaxed pr-8">
                                            {step.description}
                                        </p>
                                        {step.tip && (
                                            <div className="mt-2 mr-8 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200 text-xs font-bold flex items-start gap-2">
                                                <Lightbulb className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                                                <span>نصيحة: {step.tip}</span>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Important Notes */}
                        {activeGuide.importantNotes && activeGuide.importantNotes.length > 0 && (
                            <div className="p-5 rounded-2xl bg-rose-500/10 border border-rose-500/20 space-y-2">
                                <h4 className="text-xs font-black text-rose-400 flex items-center gap-2">
                                    <Info className="w-4 h-4" />
                                    <span>تنبيهات وضوابط مهمة:</span>
                                </h4>
                                <ul className="space-y-1.5 pr-2">
                                    {activeGuide.importantNotes.map((note, idx) => (
                                        <li key={idx} className="text-xs font-bold text-slate-300 flex items-start gap-2">
                                            <span className="text-rose-400 mt-0.5">•</span>
                                            <span>{note}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {/* FAQ */}
                        {activeGuide.faq && activeGuide.faq.length > 0 && (
                            <div className="space-y-3 pt-2">
                                <h4 className="text-xs font-black text-slate-400 flex items-center gap-2">
                                    <HelpCircle className="w-4 h-4 text-cyan-400" />
                                    <span>الأسئلة الشائعة حول هذا القسم:</span>
                                </h4>
                                <div className="space-y-2">
                                    {activeGuide.faq.map((item, idx) => (
                                        <div key={idx} className="p-3.5 rounded-xl bg-slate-800/40 border border-slate-700/50">
                                            <p className="text-xs font-black text-white mb-1">س: {item.q}</p>
                                            <p className="text-xs text-slate-300 font-medium">ج: {item.a}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-3.5 bg-slate-950/80 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400 flex-shrink-0">
                    <span className="font-bold flex items-center gap-1.5 text-cyan-400">
                        <CheckCircle2 className="w-4 h-4" />
                        نظام قسم التنسيق والمتابعة المركزي - شركة توزيع المنتجات النفطية
                    </span>
                    <button
                        onClick={onClose}
                        className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs transition-colors shadow-md shadow-indigo-600/20"
                    >
                        تم، فهمت الخطوات
                    </button>
                </div>
            </div>
        </div>
    );
}
