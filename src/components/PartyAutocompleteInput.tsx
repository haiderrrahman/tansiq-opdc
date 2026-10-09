"use client";

import React, { useState, useEffect, useRef } from 'react';
import { useKnownParties, registerKnownParty } from '@/lib/knownParties';
import { Building2, Check, Sparkles, ChevronDown, X } from 'lucide-react';

interface PartyAutocompleteInputProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    required?: boolean;
    className?: string;
    name?: string;
    id?: string;
}

type CategoryFilter = 'all' | 'dept' | 'company' | 'ministry' | 'sister';

export default function PartyAutocompleteInput({
    value,
    onChange,
    placeholder = "اختر أو ابحث عن الجهة (مثال: فرع البصرة، مكاتب الوزارة، شعب القسم...)",
    required = false,
    className = "",
    name = "party",
    id = "party-input"
}: PartyAutocompleteInputProps) {
    const { parties, addParty } = useKnownParties();
    const [isOpen, setIsOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    // تصنيف الجهة تلقائياً وفق التشكيل الإداري
    const getPartyCategory = (p: string): 'dept' | 'company' | 'ministry' | 'sister' | 'other' => {
        const lower = p.toLowerCase();
        if (lower.includes('قسم التنسيق والمتابعة المركزي')) {
            return 'dept';
        }
        if (lower.includes('وزارة النفط') || lower.includes('الوزير') || lower.includes('الوكيل')) {
            return 'ministry';
        }
        if (
            lower.includes('خطوط الأنابيب') ||
            lower.includes('مصافي') ||
            lower.includes('somo') ||
            lower.includes('حفر') ||
            lower.includes('مشاريع') ||
            lower.includes('ناقلات') ||
            lower.includes('مجلس الوزراء') ||
            lower.includes('ديوان الرقابة') ||
            lower.includes('النزاهة') ||
            lower.includes('شرطة الطاقة') ||
            lower.includes('غاز') ||
            (lower.includes('نفط') && !lower.includes('منتجات'))
        ) {
            return 'sister';
        }
        if (
            lower.includes('شركة توزيع') ||
            lower.includes('فرع ') ||
            lower.includes('مقر الشركة') ||
            lower.includes('هيأة ') ||
            lower.includes('قسم ') ||
            lower.includes('شعبة ') ||
            lower.includes('وحدة ')
        ) {
            return 'company';
        }
        return 'other';
    };

    // تصفية وترتيب الاقتراحات وفق البحث والتبويب المختار
    const query = (value || '').trim().toLowerCase();
    
    const suggestions = parties
        .filter(p => {
            const cat = getPartyCategory(p);
            if (selectedCategory === 'dept' && cat !== 'dept') return false;
            if (selectedCategory === 'company' && cat !== 'company') return false;
            if (selectedCategory === 'ministry' && cat !== 'ministry') return false;
            if (selectedCategory === 'sister' && cat !== 'sister') return false;

            if (!query) return true;
            const normP = p.toLowerCase();
            return normP.includes(query) || normP.startsWith(query);
        })
        .slice(0, 120);

    // إغلاق القائمة عند النقر خارج العنصر
    useEffect(() => {
        function handleClickOutside(e: MouseEvent) {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleSelect = (selectedParty: string) => {
        onChange(selectedParty);
        addParty(selectedParty);
        setIsOpen(false);
        setActiveIndex(-1);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (!isOpen) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                setIsOpen(true);
            }
            return;
        }

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex(prev => (prev + 1 < suggestions.length ? prev + 1 : 0));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex(prev => (prev - 1 >= 0 ? prev - 1 : suggestions.length - 1));
        } else if (e.key === 'Enter') {
            if (activeIndex >= 0 && activeIndex < suggestions.length) {
                e.preventDefault();
                handleSelect(suggestions[activeIndex]);
            } else if (value.trim()) {
                addParty(value.trim());
                setIsOpen(false);
            }
        } else if (e.key === 'Escape') {
            setIsOpen(false);
        }
    };

    return (
        <div ref={containerRef} className="relative w-full">
            <div className="relative flex items-center">
                <input
                    ref={inputRef}
                    type="text"
                    id={id}
                    name={name}
                    required={required}
                    value={value}
                    autoComplete="off"
                    onChange={(e) => {
                        onChange(e.target.value);
                        setIsOpen(true);
                        setActiveIndex(-1);
                    }}
                    onFocus={() => setIsOpen(true)}
                    onClick={() => setIsOpen(true)}
                    onBlur={() => {
                        if (value && value.trim()) {
                            addParty(value.trim());
                        }
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    className={`w-full pr-10 pl-16 ${className || 'h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500'}`}
                />
                
                {/* أيقونة الجهة في اليمين */}
                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <Building2 className="w-4 h-4" />
                </div>

                {/* أزرار الحذف وفتح القائمة في اليسار */}
                <div className="absolute left-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {value && (
                        <button
                            type="button"
                            onClick={() => {
                                onChange('');
                                setIsOpen(true);
                                inputRef.current?.focus();
                            }}
                            className="p-1 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 rounded-lg transition-colors"
                            title="مسح الحقل"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => {
                            setIsOpen(!isOpen);
                            inputRef.current?.focus();
                        }}
                        className={`p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg transition-transform ${isOpen ? 'rotate-180 text-indigo-500' : ''}`}
                        title="عرض كافة الجهات المقترحة"
                    >
                        <ChevronDown className="w-4 h-4" />
                    </button>
                </div>
            </div>

            {/* قائمة الاقتراحات الذكية التفاعلية */}
            {isOpen && (
                <div className="absolute z-50 left-0 right-0 mt-1.5 max-h-80 overflow-y-auto rounded-2xl bg-white dark:bg-[#0c1222] border border-slate-200 dark:border-slate-700/80 shadow-2xl backdrop-blur-xl p-2 custom-scrollbar animate-in fade-in zoom-in-95 duration-150">
                    {/* رأس القائمة والتبويبات السريعة */}
                    <div className="px-2 py-1.5 mb-2 border-b border-slate-100 dark:border-slate-800 flex flex-col gap-2">
                        <div className="flex items-center justify-between text-xs font-black text-slate-500 dark:text-slate-400">
                            <span className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
                                <Sparkles className="w-3.5 h-3.5" />
                                الجهات الرسمية المعتمدة
                            </span>
                            <span className="text-[11px] font-bold text-slate-400">({suggestions.length} جهة متوفرة)</span>
                        </div>

                        {/* فلاتر التصنيف السريعة */}
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-[11px] font-bold">
                            <button
                                type="button"
                                onClick={() => setSelectedCategory('all')}
                                className={`px-2.5 py-1 rounded-lg whitespace-nowrap transition-all ${
                                    selectedCategory === 'all'
                                        ? 'bg-indigo-600 text-white shadow-sm'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                                }`}
                            >
                                كافة الجهات
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedCategory('dept')}
                                className={`px-2.5 py-1 rounded-lg whitespace-nowrap transition-all ${
                                    selectedCategory === 'dept'
                                        ? 'bg-purple-600 text-white shadow-sm'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                                }`}
                            >
                                🎯 شعب قسمنا
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedCategory('company')}
                                className={`px-2.5 py-1 rounded-lg whitespace-nowrap transition-all ${
                                    selectedCategory === 'company'
                                        ? 'bg-emerald-600 text-white shadow-sm'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                                }`}
                            >
                                🏢 فروع وهيآت الشركة
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedCategory('ministry')}
                                className={`px-2.5 py-1 rounded-lg whitespace-nowrap transition-all ${
                                    selectedCategory === 'ministry'
                                        ? 'bg-blue-600 text-white shadow-sm'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                                }`}
                            >
                                🏛️ مكاتب الوزارة
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedCategory('sister')}
                                className={`px-2.5 py-1 rounded-lg whitespace-nowrap transition-all ${
                                    selectedCategory === 'sister'
                                        ? 'bg-amber-600 text-white shadow-sm'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                                }`}
                            >
                                ⚡ الشركات الشقيقة والجهات الخارجية
                            </button>
                        </div>
                    </div>

                    {/* نتائج الاقتراحات */}
                    {suggestions.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-400 space-y-1">
                            <p className="font-bold text-slate-500">لا توجد جهة مطابقة لبحثك.</p>
                            <p className="text-[11px]">يمكنك الضغط على Enter أو متابعة الحفظ لإدراجها كجهة جديدة مخصصة.</p>
                        </div>
                    ) : (
                        <div className="space-y-0.5">
                            {suggestions.map((party, idx) => {
                                const isSelected = party.trim().toLowerCase() === query;
                                const isHighlighted = idx === activeIndex;
                                const cat = getPartyCategory(party);

                                return (
                                    <button
                                        key={idx}
                                        type="button"
                                        onClick={() => handleSelect(party)}
                                        onMouseEnter={() => setActiveIndex(idx)}
                                        className={`w-full text-right px-3 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-between gap-3 ${
                                            isHighlighted
                                                ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-600/30 dark:text-indigo-200'
                                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                                        }`}
                                    >
                                        <span className="flex items-center gap-2 flex-1 min-w-0">
                                            <Building2 className={`w-3.5 h-3.5 shrink-0 ${isHighlighted ? 'text-indigo-500' : 'text-slate-400'}`} />
                                            <span className="truncate leading-relaxed">{party}</span>
                                        </span>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            {cat === 'dept' && (
                                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                                                    شعب القسم
                                                </span>
                                            )}
                                            {cat === 'company' && (
                                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                                    الشركة
                                                </span>
                                            )}
                                            {cat === 'ministry' && (
                                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                                                    الوزارة
                                                </span>
                                            )}
                                            {cat === 'sister' && (
                                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                                                    شقيقة/حكومية
                                                </span>
                                            )}
                                            {isSelected && (
                                                <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                                            )}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
