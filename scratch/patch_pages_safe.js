const fs = require('fs');
const path = require('path');

const baseDir = 'src/app/departments';
const departments = ['admin', 'logistics', 'central', 'middle-euphrates', 'southern', 'western', 'private-transport', 'tankers', 'performance'];

for (const dept of departments) {
    const filePath = path.join(baseDir, dept, 'page.tsx');
    if (!fs.existsSync(filePath)) continue;

    let content = fs.readFileSync(filePath, 'utf8');
    
    // Add Briefcase import
    if (!content.includes('Briefcase')) {
        content = content.replace(/import \{([^}]+)\} from 'lucide-react';/, "import { Briefcase, $1 } from 'lucide-react';");
    }

    if (dept === 'logistics') {
        // Logistics
        content = content.replace(/\{\s*id:\s*'stationery'[^}]+\},/g, '');
        content = content.replace(/\{\s*id:\s*'forms'[^}]+\},/g, '');
        content = content.replace(/\{\s*id:\s*'instructions_circulars'[^}]+\},/g, '');
        
        const services_card = "{ id: 'services', perm: 'logistics_services', title: 'الخدمات', desc: 'طلبات، تعاميم، ومعلومات', icon: <Briefcase className=\"w-8 h-8 sm:w-12 sm:h-12 text-orange-400\"/>, bg: theme === 'dark' ? 'bg-orange-500/20' : 'bg-orange-50', borderC: theme === 'dark' ? 'border-orange-500/50' : 'border-orange-200' },";
        content = content.replace(/(\{\s*id:\s*'archive'[^}]+\},)/, `$1\n    ${services_card}`);
        
        content = content.replace("return canView(card.perm);", "if (card.perm === 'logistics_services') return canView('logistics_instructions_circulars') || canView('logistics_forms') || canView('logistics_stationery');\n    return canView(card.perm);");
        
        const services_block = `
        {activeTab === 'services' && !unauthorizedTab && (
           <div className={\`rounded-[2.5rem] p-4 sm:p-8 shadow-xl border transition-colors \${theme === 'dark' ? 'bg-slate-800/60 border-slate-600/60' : 'bg-white/80 border-slate-200'}\`}>
              <div className="space-y-8 w-full">
                  <div className="w-full">
                      <h3 className={\`text-xl font-black mb-4 border-b pb-2 \${theme === 'dark' ? 'text-white border-slate-700' : 'text-slate-800'}\`}>الخدمات والعمليات</h3>
                      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-3 sm:gap-6 justify-center">
                          {canView('logistics_instructions_circulars') && <HomeCard id="instructions_circulars" theme={theme} title="التعليمات والتعاميم" icon={<BookOpen className="w-8 h-8 sm:w-12 sm:h-12 text-blue-400"/>} desc="التعاميم والتعليمات الواردة من الإدارة" bg={theme === 'dark' ? 'bg-blue-500/20' : 'bg-blue-50'} borderC={theme === 'dark' ? 'border-blue-500/50' : 'border-blue-200'} />}
                          {canView('logistics_forms') && <HomeCard id="forms" theme={theme} title="ملء المعلومات" icon={<ClipboardList className="w-8 h-8 sm:w-12 sm:h-12 text-emerald-400"/>} desc="استمارات وطلبات المعلومات من الإدارة" bg={theme === 'dark' ? 'bg-emerald-500/20' : 'bg-emerald-50'} borderC={theme === 'dark' ? 'border-emerald-500/50' : 'border-emerald-200'} />}
                          {canView('logistics_stationery') && <HomeCard id="stationery" theme={theme} title="احتياجات الشعبة" icon={<PenTool className="w-8 h-8 sm:w-12 sm:h-12 text-purple-400"/>} desc="قرطاسية وأثاث وحاسبات" bg={theme === 'dark' ? 'bg-purple-500/20' : 'bg-purple-50'} borderC={theme === 'dark' ? 'border-purple-500/50' : 'border-purple-200'} />}
                      </div>
                  </div>
              </div>
           </div>
        )}
`;
        content = content.replace("{/* عرض المحتوى */}", services_block + "\n\n        {/* عرض المحتوى */}");
        fs.writeFileSync(filePath, content);
    } else if (dept === 'admin') {
        // Admin is handled via patch_services.js logic
        const perms = ['admin_instructions', 'admin_forms', 'admin_stationery'];
        
        content = content.replace(/\{\(isDeptManager \|\| canView\('admin_instructions'\)\)[\s\S]*?<HomeCard id="instructions_circulars"[^\/]+\/>\s*\}/g, '');
        content = content.replace(/\{\(isDeptManager \|\| canView\('admin_forms'\)\)[\s\S]*?<HomeCard id="forms"[^\/]+\/>\s*\}/g, '');
        content = content.replace(/\{\(isDeptManager \|\| canView\('admin_stationery'\)\)[\s\S]*?<HomeCard id="stationery"[^\/]+\/>\s*\}/g, '');
        
        const services_card = `{(isDeptManager || canView('admin_instructions') || canView('admin_forms') || canView('admin_stationery')) && (
                        <HomeCard id="services" title="الخدمات" icon={<Briefcase className="w-10 h-10 sm:w-12 sm:h-12 text-orange-400"/>} bg="bg-orange-500/20" borderC="border-orange-500/50" />
                     )}`;
        
        content = content.replace(/(<HomeCard id="admin_forwarded_mail"[\s\S]*?\/>\s*\})/, `$1\n                     ${services_card}`);
        
        const services_block = `
            {activeTab === 'services' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center gap-3 mb-6">
                        <Briefcase className="w-8 h-8 text-orange-600 dark:text-orange-400" />
                        <h2 className="text-2xl font-black text-slate-800 dark:text-white">الخدمات والعمليات</h2>
                    </div>
                    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-3 sm:gap-6 justify-center">
                        {(isDeptManager || canView('admin_instructions')) && (
                            <HomeCard id="instructions_circulars" title="التعليمات والتعاميم" icon={<BookOpen className="w-10 h-10 sm:w-12 sm:h-12 text-blue-400"/>} bg="bg-blue-500/20" borderC="border-blue-500/50" />
                        )}
                        {(isDeptManager || canView('admin_forms')) && (
                            <HomeCard id="forms" title="ملء المعلومات" icon={<ClipboardList className="w-10 h-10 sm:w-12 sm:h-12 text-emerald-400"/>} bg="bg-emerald-500/20" borderC="border-emerald-500/50" />
                        )}
                        {(isDeptManager || canView('admin_stationery')) && (
                            <HomeCard id="stationery" title="احتياجات الشعبة" icon={<PenTool className="w-10 h-10 sm:w-12 sm:h-12 text-purple-400"/>} bg="bg-purple-500/20" borderC="border-purple-500/50" />
                        )}
                    </div>
                </div>
            )}`;
        
        if (!content.includes("activeTab === 'services'")) {
            content = content.replace(/\{activeTab === 'fingerprint'/g, services_block + "\n\n            {activeTab === 'fingerprint'");
        }
        
        fs.writeFileSync(filePath, content);
    } else {
        // Regional departments
        const perm_prefix = dept.replace('-', '_');
        
        // Match the 3 HomeCards line by line
        const lines = content.split('\n');
        const newLines = [];
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (line.includes('tab=stationery') && line.includes('HomeCard')) continue;
            if (line.includes('tab=forms') && line.includes('HomeCard')) continue;
            if (line.includes('tab=instructions_circulars') && line.includes('HomeCard')) continue;
            
            newLines.push(line);
            
            // Inject the services card after outgoing mail or incoming mail
            if ((line.includes('tab=outgoing_mail') || line.includes('tab=incoming_mail')) && line.includes('HomeCard')) {
                // To avoid multiple injections, check if we already injected in this block
                if (activeTabIsHome(newLines)) {
                     newLines.push(`            {(canViewTab('${perm_prefix}_stationery') || canViewTab('${perm_prefix}_forms') || canViewTab('${perm_prefix}_instructions_circulars')) && <HomeCard href="/departments/${dept}?tab=services" theme={theme} title="الخدمات" desc="طلبات، تعاميم، ومعلومات" icon={<Briefcase className="w-8 h-8 sm:w-12 sm:h-12 text-orange-400"/>} />}`);
                }
            }
        }
        
        function activeTabIsHome(arr) {
             // We can check if we are inside the 'home' div
             const recentCode = arr.slice(Math.max(0, arr.length - 15)).join('\n');
             return !recentCode.includes('activeTab === \'services\'') && recentCode.includes('HomeCard');
        }
        
        content = newLines.join('\n');
        
        // Add the services block
        const services_block = `
        {activeTab === 'services' && (
          <div className={\`rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60\`}>
             <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
                <div className="flex items-center gap-3">
                   <div className="w-10 h-10 rounded-xl bg-orange-500/20 flex items-center justify-center">
                       <Briefcase className="w-5 h-5 text-orange-400"/>
                   </div>
                   <h3 className="text-xl font-black text-slate-800 dark:text-white">الخدمات</h3>
                </div>
             </div>
             <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 justify-center items-stretch">
                {canViewTab('${perm_prefix}_stationery') && <HomeCard href="/departments/${dept}?tab=stationery" theme={theme} title="احتياجات الشعبة" desc="قرطاسية وأثاث وحاسبات" icon={<PenTool className="w-8 h-8 sm:w-12 sm:h-12 text-purple-400"/>} />}
                {canViewTab('${perm_prefix}_forms') && <HomeCard href="/departments/${dept}?tab=forms" theme={theme} title="ملء المعلومات" desc="استمارات ونماذج الشعبة" icon={<ClipboardList className="w-8 h-8 sm:w-12 sm:h-12 text-emerald-400"/>} />}
                {canViewTab('${perm_prefix}_instructions_circulars') && <HomeCard href="/departments/${dept}?tab=instructions_circulars" theme={theme} title="التعليمات والتعاميم" desc="استعراض التعليمات الإدارية" icon={<BookOpen className="w-8 h-8 sm:w-12 sm:h-12 text-blue-400"/>} />}
             </div>
          </div>
        )}
        `;
        
        if (content.includes("{activeTab === 'positions'")) {
            content = content.replace("{activeTab === 'positions'", services_block + "\n        {activeTab === 'positions'");
        } else if (content.includes("{activeTab === 'archive'")) {
            content = content.replace("{activeTab === 'archive'", services_block + "\n        {activeTab === 'archive'");
        } else if (content.includes("{['instructions_circulars'")) {
            content = content.replace("{['instructions_circulars'", services_block + "\n        {['instructions_circulars'");
        } else if (content.includes("{activeTab === 'admin_forwarded_mail'")) {
            content = content.replace("{activeTab === 'admin_forwarded_mail'", services_block + "\n        {activeTab === 'admin_forwarded_mail'");
        }
        
        fs.writeFileSync(filePath, content);
    }
}
