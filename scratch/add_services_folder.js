const fs = require('fs');
const path = require('path');

function processFile(filePath, prefix) {
    let content = fs.readFileSync(filePath, 'utf8');

    // 1. In the main grid, replace the links for forms and instructions with a single services link.
    // The main grid links are usually bounded by `{canViewTab('${prefix}_forms') && <Link...` or similar.
    // Wait, in private-transport they are just `<Link href=...tab=forms...` without condition, or maybe with condition?
    // Let's use a regex to find the forms link and instructions link.
    // Actually, it's safer to just inject the services link and remove forms/instructions links from the `activeTab === 'home'` block.

    // Let's find the home block
    const homeRegex = /activeTab === 'home' && \((.*?)\)\}/s;
    const homeMatch = content.match(/activeTab === 'home' && \([\s\S]*?(?=\n\s*\{activeTab ===)/);
    
    if (homeMatch) {
        let homeBlock = homeMatch[0];
        
        // Remove forms link
        homeBlock = homeBlock.replace(/\{?canViewTab\(['"][a-z_]*forms['"]\) && \s*<Link[^>]*tab=forms[\s\S]*?<\/Link>\}?/g, '');
        homeBlock = homeBlock.replace(/<Link[^>]*tab=forms[\s\S]*?<\/Link>/g, '');
        
        // Remove instructions link
        homeBlock = homeBlock.replace(/\{?canViewTab\(['"][a-z_]*instructions_circulars['"]\) && \s*<Link[^>]*tab=instructions_circulars[\s\S]*?<\/Link>\}?/g, '');
        homeBlock = homeBlock.replace(/<Link[^>]*tab=instructions_circulars[\s\S]*?<\/Link>/g, '');

        // Add services link before the end of the grid (before closing div of grid)
        const servicesLink = `
                {(canViewTab('${prefix}_forms') || canViewTab('${prefix}_instructions_circulars')) && (
                  <Link href="/departments/${prefix.replace(/_/g, '-')}?tab=services" className="group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-slate-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-slate-500/50">
                    <div className="p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 bg-slate-50 border-slate-100 dark:bg-[#0a0f1c]/80 dark:border-slate-700">
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" className="w-8 h-8 sm:w-12 sm:h-12 text-orange-400 lucide lucide-briefcase"><rect width="20" height="14" x="2" y="7" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
                    </div>
                    <h3 className="text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white">ملف الموظف</h3>
                    <p className="text-xs font-bold mt-2 text-slate-500 dark:text-slate-400">طلبات، تعاميم، ومعلومات</p>
                  </Link>
                )}
`;
        
        // Insert services link right after stationery (or at the end of the links)
        homeBlock = homeBlock.replace(/(<Link[^>]*tab=stationery[\s\S]*?<\/Link>\}?)/, `$1${servicesLink}`);
        content = content.replace(homeMatch[0], homeBlock);
    }
    
    // Now add the `activeTab === 'services'` block right after the `activeTab === 'home'` block
    const servicesBlock = `
        {activeTab === 'services' && (
          <div className="rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60 mt-6">
             <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
                <div className="flex items-center gap-4">
                   <div className="w-10 h-10 rounded-xl bg-orange-500/20 flex items-center justify-center">
                       <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" className="w-5 h-5 text-orange-400 lucide lucide-briefcase"><rect width="20" height="14" x="2" y="7" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
                   </div>
                   <h3 className="text-xl font-black text-slate-800 dark:text-white">ملف الموظف</h3>
                </div>
             </div>
             <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 justify-center items-stretch">
                {canViewTab('${prefix}_forms') && (
                  <Link href="/departments/${prefix.replace(/_/g, '-')}?tab=forms" className="group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-slate-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-slate-500/50">
                    <div className="p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 bg-slate-50 border-slate-100 dark:bg-[#0a0f1c]/80 dark:border-slate-700">
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" className="w-8 h-8 sm:w-12 sm:h-12 text-emerald-400 lucide lucide-clipboard-list"><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/></svg>
                    </div>
                    <h3 className="text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white">ملء المعلومات</h3>
                    <p className="text-xs font-bold mt-2 text-slate-500 dark:text-slate-400">استمارات ونماذج الشعبة</p>
                  </Link>
                )}
                {canViewTab('${prefix}_instructions_circulars') && (
                  <Link href="/departments/${prefix.replace(/_/g, '-')}?tab=instructions_circulars" className="group relative p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-slate-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-slate-500/50">
                    <div className="p-3 sm:p-4 rounded-2xl sm:rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 bg-slate-50 border-slate-100 dark:bg-[#0a0f1c]/80 dark:border-slate-700">
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" className="w-8 h-8 sm:w-12 sm:h-12 text-blue-400 lucide lucide-book-open"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
                    </div>
                    <h3 className="text-sm sm:text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white">التعليمات والتعاميم</h3>
                    <p className="text-xs font-bold mt-2 text-slate-500 dark:text-slate-400">استعراض التعليمات الإدارية</p>
                  </Link>
                )}
             </div>
          </div>
        )}
`;

    // Add servicesBlock right after activeTab === 'home' block ends
    content = content.replace(/(activeTab === 'home'[\s\S]*?<\/>\s*\)\})/, `$1\n${servicesBlock}`);

    // Update activeTab logic at the bottom of the file (for rendering forms/instructions)
    // Wait, the logic is usually:
    // `{!unauthorizedTab && ['stationery', 'forms', 'instructions_circulars'].includes(activeTab)`
    // That doesn't need to change, since tab=forms will still just render the forms tab component directly.

    // Also change title "متابعة القسم" to "مكتب مدير القسم" in DashboardLayout.tsx.
    
    fs.writeFileSync(filePath, content, 'utf8');
}

const srcDir = path.join(__dirname, '../src/app/departments');
processFile(path.join(srcDir, 'private-transport/page.tsx'), 'private_transport');
processFile(path.join(srcDir, 'tankers/page.tsx'), 'tankers');
// Process department-followup which doesn't have forms or instructions originally, but the user requested it.
// Wait, the user said "ومكتب مدير القسم ؟ انقلها نفس ما نقلت في شعبة الادرة واللوجستية"
