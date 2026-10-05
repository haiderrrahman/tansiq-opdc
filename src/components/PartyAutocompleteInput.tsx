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

export default function PartyAutocompleteInput({
    value,
    onChange,
    placeholder = "مثال: وزارة النفط / مكتب الوزير...",
    required = false,
    className = "",
    name = "party",
    id = "party-input"
}: PartyAutocompleteInputProps) {
    const { parties, addParty } = useKnownParties();
    const [isOpen, setIsOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const containerRef = useRef<HTMLDivElement>(null);
    const datalistId = `${id}-datalist`;

    // تصفية الاقتراحات وفق الحرف المكتوب
    const query = (value || '').trim().toLowerCase();
    const suggestions = parties.filter(p => {
        if (!query) return true;
        const normP = p.toLowerCase();
        return normP.includes(query) || normP.startsWith(query);
    }).slice(0, 15);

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
                    className={`w-full pr-10 ${className || 'h-11 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500'}`}
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <Building2 className="w-4 h-4" />
                </div>
            </div>

            {/* Datalist أصلي للمتصفح لدعم الإكمال الفوري التلقائي عند كتابة أول حرف */}
            <datalist id={datalistId}>
                {parties.map((p, idx) => (
                    <option key={idx} value={p} />
                ))}
            </datalist>

            {/* قائمة اقتراحات مسرحية أنيقة تظهر عند الكتابة */}
            {isOpen && suggestions.length > 0 && (
                <div className="absolute z-50 left-0 right-0 mt-1.5 max-h-64 overflow-y-auto rounded-2xl bg-white dark:bg-[#0c1222] border border-slate-200 dark:border-slate-700/80 shadow-2xl backdrop-blur-xl p-1.5 custom-scrollbar animate-in fade-in zoom-in-95 duration-150">
                    <div className="px-3 py-1.5 mb-1 flex items-center justify-between text-[11px] font-black text-slate-400 border-b border-slate-100 dark:border-slate-800">
                        <span className="flex items-center gap-1.5 text-indigo-500 dark:text-indigo-400">
                            <Sparkles className="w-3 h-3" />
                            جهات مقترحة ومضافة سابقاً
                        </span>
                        <span className="text-[10px] text-slate-400">({suggestions.length} جهة)</span>
                    </div>

                    {suggestions.map((party, idx) => {
                        const isSelected = party.trim().toLowerCase() === query;
                        const isHighlighted = idx === activeIndex;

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
                                <span className="flex items-center gap-2 truncate">
                                    <Building2 className={`w-3.5 h-3.5 shrink-0 ${isHighlighted ? 'text-indigo-500' : 'text-slate-400'}`} />
                                    <span className="truncate">{party}</span>
                                </span>
                                {isSelected && (
                                    <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                                )}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
