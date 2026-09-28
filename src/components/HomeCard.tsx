import React from 'react';
import Link from 'next/link';

export default function HomeCard({ id, title, icon, bg, borderC }: any) {
    return (
        <div className={`group relative p-6 rounded-[2rem] bg-white/50 dark:bg-[#0a0f1c]/50 border ${borderC} shadow-lg hover:-translate-y-2 transition-all duration-300 overflow-hidden cursor-pointer h-full flex flex-col justify-between`}>
            <div className={`absolute top-0 right-0 w-32 h-32 ${bg} rounded-bl-[100px] -z-10 transition-transform duration-500 group-hover:scale-110`}></div>
            <div className="mb-6 group-hover:scale-110 transition-transform duration-300 drop-shadow-md origin-right">{icon}</div>
            <div>
                <h3 className="text-lg font-black text-slate-800 dark:text-white mb-2 leading-tight">{title}</h3>
                <div className="w-8 h-1 rounded-full bg-slate-200 dark:bg-slate-700 group-hover:w-full transition-all duration-500 mt-4"></div>
            </div>
        </div>
    );
}
