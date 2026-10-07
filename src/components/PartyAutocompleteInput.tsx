"use client";

import React, { useState, useEffect, useRef } from 'react';
import { useKnownParties, registerKnownParty } from '@/lib/knownParties';
import { Building2, Check, Sparkles } from 'lucide-react';

interface PartyAutocompleteInputProps {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    required?: boolean;
    className?: string;
    name?: string;
    id?: string;
}

type CategoryFilter = 'all' | 'company' | 'ministry' | 'sister';

export default function PartyAutocompleteInput({
    value,
    onChange,
    placeholder = "مثال: فرع البصرة، هيأة توزيع بغداد، وزارة النفط...",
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
    const datalistId = `${id}-datalist`;

    // تصنيف الجهة تلقائياً
    const getPartyCategory = (p: string): 'company' | 'ministry' | 'sister' | 'other' => {
        const lower = p.toLowerCase();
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
        if (lower.includes('وزارة النفط') || lower.includes('الوزير') || lower.includes('الوكيل')) {
            return 'ministry';
        }
        if (
            lower.includes('خطوط') ||
            lower.includes('نفط') ||
            lower.includes('غاز') ||
            lower.includes('مصافي') ||
            lower.includes('somo') ||
            lower.includes('حفر') ||
            lower.includes('مشاريع')
        ) {
            return 'sister';
        }
        return 'other';
    };

    // تصفية الاقتراحات وفق الحرف المكتوب والتبويب المحدد
    const query = (value || '').trim().toLowerCase();
    const suggestions = parties
        .filter(p => {
            const cat = getPartyCategory(p);
            if (selectedCategory === 'company' && cat !== 'company') return false;
            if (selectedCategory === 'ministry' && cat !== 'ministry') return false;
            if (selectedCategory === 'sister' && cat !== 'sister') return false;

            if (!query) return true;
            const normP = p.toLowerCase();
            return normP.includes(query) || normP.startsWith(query);
        })
        .slice(0, 100);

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
            <div className="relative">
                <input
                    type="text"
                    id={id}
                    name={name}
                    list={datalistId}
                    required={required}
                    value={value}
                    autoComplete="off"
                    onChange={(e) => {
                        onChange(e.target.value);
                        setIsOpen(true);
                        setActiveIndex(-1);
                    }}
                    onFocus={() => setIsOpen(true)}
                    onBlur={() => {
                        if (value && value.trim()) {
                            addParty(value.trim());
                        }
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    className={`w-full pr-10 pl-8 ${className || 'h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500'}`}
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <Building2 className="w-4 h-4" />
                </div>
                {value && (
                    <button
                        type="button"
                        onClick={() => {
                            onChange('');
                            setIsOpen(true);
                        }}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 text-xs px-1"
                    >
                        ✕
                    </button>
                )}
            </div>

            {/* Datalist أصلي للمتصفح لدعم الإكمال الفوري التلقائي عند كتابة أول حرف */}
            <datalist id={datalistId}>
                {parties.map((p, idx) => (
                    <option key={idx} value={p} />
                ))}
            </datalist>

            {/* قائمة اقتراحات مسرحية أنيقة تظهر عند الكتابة أو النقر */}
            {isOpen && (
                <div className="absolute z-50 left-0 right-0 mt-1.5 max-h-80 overflow-y-auto rounded-2xl bg-white dark:bg-[#0c1222] border border-slate-200 dark:border-slate-700/80 shadow-2xl backdrop-blur-xl p-1.5 custom-scrollbar animate-in fade-in zoom-in-95 duration-150">
                    {/* رأس القائمة مع أزرار الفلترة السريعة */}
                    <div className="px-2 py-1.5 mb-1 border-b border-slate-100 dark:border-slate-800 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-[11px] font-black text-slate-400">
                            <span className="flex items-center gap-1.5 text-indigo-500 dark:text-indigo-400">
                                <Sparkles className="w-3 h-3" />
                                جهات مقترحة ومضافة سابقاً
                            </span>
                            <span className="text-[10px] text-slate-400 font-bold">({suggestions.length} جهة)</span>
                        </div>
                        {/* أزرار التصفية السريعة */}
                        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 scrollbar-none text-[10px] font-bold">
                            <button
                                type="button"
                                onClick={() => setSelectedCategory('all')}
                                className={`px-2 py-0.5 rounded-lg whitespace-nowrap transition-colors ${
                                    selectedCategory === 'all'
                                        ? 'bg-indigo-600 text-white'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                                }`}
                            >
                                الكل
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedCategory('company')}
                                className={`px-2 py-0.5 rounded-lg whitespace-nowrap transition-colors ${
                                    selectedCategory === 'company'
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                                }`}
                            >
                                🏢 فروع وتشكيلات الشركة
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedCategory('ministry')}
                                className={`px-2 py-0.5 rounded-lg whitespace-nowrap transition-colors ${
                                    selectedCategory === 'ministry'
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                                }`}
                            >
                                🏛️ مكاتب الوزارة
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedCategory('sister')}
                                className={`px-2 py-0.5 rounded-lg whitespace-nowrap transition-colors ${
                                    selectedCategory === 'sister'
                                        ? 'bg-amber-600 text-white'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                                }`}
                            >
                                ⚡ الشركات الشقيقة
                            </button>
                        </div>
                    </div>

                    {suggestions.length === 0 ? (
                        <div className="p-3 text-center text-xs text-slate-400">
                            لا توجد جهة مطابقة. يمكنك الضغط على Enter لإضافتها كجهة جديدة.
                        </div>
                    ) : (
                        suggestions.map((party, idx) => {
                            const isSelected = party.trim().toLowerCase() === query;
                            const isHighlighted = idx === activeIndex;
                            const cat = getPartyCategory(party);

                            return (
                                <button
                                    key={idx}
                                    type="button"
                                    onClick={() => handleSelect(party)}
                                    onMouseEnter={() => setActiveIndex(idx)}
                                    className={`w-full text-right px-3 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-between gap-2 ${
                                        isHighlighted
                                            ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-600/30 dark:text-indigo-200'
                                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                                    }`}
                                >
                                    <span className="flex items-center gap-2 truncate flex-1">
                                        <Building2 className={`w-3.5 h-3.5 shrink-0 ${isHighlighted ? 'text-indigo-500' : 'text-slate-400'}`} />
                                        <span className="truncate">{party}</span>
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        {cat === 'company' && (
                                            <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                                                الشركة
                                            </span>
                                        )}
                                        {cat === 'ministry' && (
                                            <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-500 border border-blue-500/20">
                                                الوزارة
                                            </span>
                                        )}
                                        {cat === 'sister' && (
                                            <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20">
                                                شقيقة
                                            </span>
                                        )}
                                        {isSelected && (
                                            <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                                        )}
                                    </div>
                                </button>
                            );
                        })
                    )}
                </div>
            )}
        </div>
    );
}

