"use client";

import React, { useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';

export default function UITestPage() {
    const [theme, setTheme] = useState('dark');

    const toggleTheme = () => {
        const newTheme = theme === 'dark' ? 'light' : 'dark';
        setTheme(newTheme);
        localStorage.setItem('opdc_theme', newTheme);
        if (newTheme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
        window.dispatchEvent(new Event('themeChange'));
    };

    return (
        <div className={`min-h-screen p-8 transition-colors ${theme === 'dark' ? 'bg-slate-50 dark:bg-[#050810] text-white' : 'bg-slate-50 text-slate-900'}`}>
            <div className="flex justify-between items-center mb-8 border-b pb-4 border-slate-200 dark:border-slate-800">
                <h1 className="text-3xl font-black">Visual UI Audit - Test Page</h1>
                <button onClick={toggleTheme} className="px-6 py-2 rounded-xl bg-cyan-600 text-white font-bold hover:bg-cyan-500">
                    تبديل النمط: {theme === 'dark' ? 'ليلي 🌙' : 'نهاري ☀️'}
                </button>
            </div>

            <div className="space-y-8">
                {/* 1. Cards Test */}
                <section>
                    <h2 className="text-xl font-bold mb-4 text-cyan-600 dark:text-cyan-400">1. Cards & Containers</h2>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="p-6 rounded-2xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 shadow-xl">
                            <h3 className="font-bold text-lg text-slate-800 dark:text-white">Card Title</h3>
                            <p className="text-slate-500 dark:text-slate-400 mt-2">This is a standard card used across the application. It should have proper contrast in both modes.</p>
                            <button className="mt-4 px-4 py-2 rounded-lg bg-blue-500 text-white font-bold">Action Button</button>
                        </div>
                        <div className="p-6 rounded-2xl border bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-600 shadow-xl">
                            <h3 className="font-bold text-lg text-slate-800 dark:text-white">Secondary Card</h3>
                            <p className="text-slate-500 dark:text-slate-400 mt-2">Used for nested elements or alternative emphasis.</p>
                        </div>
                    </div>
                </section>

                {/* 2. Table Test */}
                <section>
                    <h2 className="text-xl font-bold mb-4 text-cyan-600 dark:text-cyan-400">2. Data Tables (Responsive)</h2>
                    <div className="overflow-x-auto rounded-2xl border border-slate-200/50 dark:border-slate-700/50 bg-white/50 dark:bg-white/50 dark:bg-[#0a0f1c]/50 p-4">
                        <table className="w-full text-sm text-right min-w-[800px]">
                            <thead className="bg-slate-50/80 dark:bg-slate-800/80 text-cyan-700 dark:text-cyan-300">
                                <tr>
                                    <th className="p-3 font-black whitespace-nowrap">الرقم</th>
                                    <th className="p-3 font-black whitespace-nowrap">الاسم</th>
                                    <th className="p-3 font-black whitespace-nowrap">الكمية (لتر)</th>
                                    <th className="p-3 font-black whitespace-nowrap">الموقف</th>
                                    <th className="p-3 font-black whitespace-nowrap">التاريخ</th>
                                </tr>
                            </thead>
                            <tbody>
                                {[1,2,3].map((i) => (
                                    <tr key={i} className="border-t border-slate-200/50 dark:border-slate-700/50 hover:bg-slate-50/30 dark:bg-slate-800/30">
                                        <td className="p-3 font-bold text-slate-700 dark:text-slate-200">#100{i}</td>
                                        <td className="p-3 font-bold text-slate-700 dark:text-slate-200">محطة اختبارية {i}</td>
                                        <td className="p-3 font-bold text-slate-700 dark:text-slate-200">36,000</td>
                                        <td className="p-3 font-bold">
                                            <span className="px-2 py-1 rounded bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400">مكتمل</span>
                                        </td>
                                        <td className="p-3 text-slate-500 dark:text-slate-400 font-bold">2026-09-02</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>

                {/* 3. Inputs Test */}
                <section>
                    <h2 className="text-xl font-bold mb-4 text-cyan-600 dark:text-cyan-400">3. Inputs & Forms</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl p-6 rounded-2xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700">
                        <div>
                            <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-1">Text Input</label>
                            <input type="text" placeholder="اكتب هنا..." className="w-full rounded-xl px-4 py-2 border bg-slate-50 dark:bg-white/80 dark:bg-[#0a0f1c]/80 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none" />
                        </div>
                        <div>
                            <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-1">Select Menu</label>
                            <select className="w-full rounded-xl px-4 py-2 border bg-slate-50 dark:bg-white/80 dark:bg-[#0a0f1c]/80 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:border-cyan-500 focus:outline-none">
                                <option>خيار 1</option>
                                <option>خيار 2</option>
                            </select>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}
