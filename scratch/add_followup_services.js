const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '../src/app/departments/department-followup/page.tsx');
let content = fs.readFileSync(filePath, 'utf8');

const servicesCards = `
                {canAccessPage && (
                  <Link href="/departments/department-followup?tab=services" className="relative overflow-hidden group rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300 border bg-orange-500/20 border-orange-500/50 hover:-translate-y-2 hover:shadow-xl hover:shadow-orange-500/20">
                    <div className="mb-4 sm:mb-6 p-4 rounded-2xl transition-transform duration-300 group-hover:scale-110 bg-white/10 dark:bg-slate-800/50">
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" className="w-10 h-10 sm:w-12 sm:h-12 text-orange-400 lucide lucide-briefcase"><rect width="20" height="14" x="2" y="7" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
                    </div>
                    <h3 className="text-lg sm:text-xl font-black mb-2 text-slate-800 dark:text-white group-hover:text-orange-500 dark:group-hover:text-orange-300 transition-colors">ملف الموظف</h3>
                    <div className="mt-4 px-6 py-2 rounded-xl text-sm font-bold opacity-0 group-hover:opacity-100 transition-all duration-300 translate-y-4 group-hover:translate-y-0 text-white bg-orange-500 shadow-lg shadow-orange-500/30">دخول للملف</div>
                  </Link>
                )}

                {canAccessPage && (
                  <Link href="/departments/department-followup?tab=stationery" className="relative overflow-hidden group rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300 border bg-purple-500/20 border-purple-500/50 hover:-translate-y-2 hover:shadow-xl hover:shadow-purple-500/20">
                    <div className="mb-4 sm:mb-6 p-4 rounded-2xl transition-transform duration-300 group-hover:scale-110 bg-white/10 dark:bg-slate-800/50">
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" className="w-10 h-10 sm:w-12 sm:h-12 text-purple-400 lucide lucide-pen-tool"><path d="m12 19 7-7 3 3-7 7-3-3z"/><path d="m18 13-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="m2 2 7.586 7.586"/><circle cx="11" cy="11" r="2"/></svg>
                    </div>
                    <h3 className="text-lg sm:text-xl font-black mb-2 text-slate-800 dark:text-white group-hover:text-purple-500 dark:group-hover:text-purple-300 transition-colors">احتياجات الشعبة</h3>
                    <div className="mt-4 px-6 py-2 rounded-xl text-sm font-bold opacity-0 group-hover:opacity-100 transition-all duration-300 translate-y-4 group-hover:translate-y-0 text-white bg-purple-500 shadow-lg shadow-purple-500/30">دخول للطلبات</div>
                  </Link>
                )}
`;

const servicesTabBlock = `
        {activeTab === 'services' && canAccessPage && (
            <div className="space-y-6 animate-in fade-in duration-300 mt-6">
                <div className="flex items-center gap-4 mb-6">
                   <button onClick={() => router.push('/departments/department-followup')} className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors text-slate-800 dark:text-white font-bold text-sm">العودة للوحة القسم</button>
                   <h2 className="text-xl font-black text-slate-800 dark:text-white">ملف الموظف</h2>
                </div>
                <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60">
                    <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 justify-center items-stretch">
                        <Link href="/departments/department-followup?tab=forms" className="relative overflow-hidden group rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300 border bg-emerald-500/20 border-emerald-500/50 hover:-translate-y-2 hover:shadow-xl hover:shadow-emerald-500/20">
                            <div className="mb-4 sm:mb-6 p-4 rounded-2xl transition-transform duration-300 group-hover:scale-110 bg-white/10 dark:bg-slate-800/50">
                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" className="w-10 h-10 sm:w-12 sm:h-12 text-emerald-400 lucide lucide-clipboard-list"><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/></svg>
                            </div>
                            <h3 className="text-lg sm:text-xl font-black mb-2 text-slate-800 dark:text-white group-hover:text-emerald-500 dark:group-hover:text-emerald-300 transition-colors">ملء المعلومات</h3>
                        </Link>
                        <Link href="/departments/department-followup?tab=instructions_circulars" className="relative overflow-hidden group rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300 border bg-blue-500/20 border-blue-500/50 hover:-translate-y-2 hover:shadow-xl hover:shadow-blue-500/20">
                            <div className="mb-4 sm:mb-6 p-4 rounded-2xl transition-transform duration-300 group-hover:scale-110 bg-white/10 dark:bg-slate-800/50">
                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" className="w-10 h-10 sm:w-12 sm:h-12 text-blue-400 lucide lucide-book-open"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
                            </div>
                            <h3 className="text-lg sm:text-xl font-black mb-2 text-slate-800 dark:text-white group-hover:text-blue-500 dark:group-hover:text-blue-300 transition-colors">التعليمات والتعاميم</h3>
                        </Link>
                    </div>
                </div>
            </div>
        )}
`;

content = content.replace(/(<\s*\/div\s*>\s*<\s*\/div\s*>\s*<\s*\/\s*>\s*\)\s*\})/, servicesCards + '$1\n' + servicesTabBlock);
fs.writeFileSync(filePath, content, 'utf8');
