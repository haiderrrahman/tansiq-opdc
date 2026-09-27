const fs = require('fs');
const path = require('path');

const baseDir = 'src/app/departments';
const departments = ['admin', 'logistics', 'central', 'middle-euphrates', 'southern', 'western', 'private-transport', 'tankers', 'performance'];

const permMap = {
    'admin': ['admin_instructions', 'admin_forms', 'admin_stationery'],
    'logistics': ['logistics_instructions_circulars', 'logistics_forms', 'logistics_stationery'],
    'central': ['central_instructions_circulars', 'central_forms', 'central_stationery'],
    'middle-euphrates': ['middle_euphrates_instructions_circulars', 'middle_euphrates_forms', 'middle_euphrates_stationery'],
    'southern': ['southern_instructions_circulars', 'southern_forms', 'southern_stationery'],
    'western': ['western_instructions_circulars', 'western_forms', 'western_stationery'],
    'private-transport': ['private_transport_instructions_circulars', 'private_transport_forms', 'private_transport_stationery'],
    'tankers': ['tankers_instructions_circulars', 'tankers_forms', 'tankers_stationery'],
    'performance': ['performance_instructions_circulars', 'performance_forms', 'performance_stationery']
};

for (const dept of departments) {
    const filePath = path.join(baseDir, dept, 'page.tsx');
    if (!fs.existsSync(filePath)) continue;

    let content = fs.readFileSync(filePath, 'utf8');
    
    // Add Briefcase import if not present
    if (!content.includes('Briefcase')) {
        content = content.replace(/import \{([^}]+)\} from 'lucide-react';/, "import { Briefcase, $1 } from 'lucide-react';");
    }

    const perms = permMap[dept];
    const instPerm = perms[0];
    const formPerm = perms[1];
    const statPerm = perms[2];

    const matchRegexStr = `\\{\\(isDeptManager \\|\\| canView\\('${instPerm}'\\)\\) && \\([\\s\\S]*?<HomeCard id="instructions_circulars"[\\s\\S]*?\\/>\\s*\\)\\}\\s*\\{\\(isDeptManager \\|\\| canView\\('${formPerm}'\\)\\) && \\([\\s\\S]*?<HomeCard id="forms"[\\s\\S]*?\\/>\\s*\\)\\}\\s*\\{\\(isDeptManager \\|\\| canView\\('${statPerm}'\\)\\) && \\([\\s\\S]*?<HomeCard id="stationery"[\\s\\S]*?\\/>\\s*\\)\\}`;
    
    const matchRegex = new RegExp(matchRegexStr, 'g');
    
    const replacement = `{(isDeptManager || canView('${instPerm}') || canView('${formPerm}') || canView('${statPerm}')) && (
                        <HomeCard id="services" title="الخدمات" icon={<Briefcase className="w-10 h-10 sm:w-12 sm:h-12 text-orange-400"/>} bg="bg-orange-500/20" borderC="border-orange-500/50" />
                     )}`;
                     
    if (content.match(matchRegex)) {
        content = content.replace(matchRegex, replacement);
        
        // Now add the activeTab === 'services' section right before the BroadcastsComponent or closing div of home
        const activeTabServices = `
            {activeTab === 'services' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                    <div className="flex items-center gap-3 mb-6">
                        <Briefcase className="w-8 h-8 text-orange-600 dark:text-orange-400" />
                        <h2 className="text-2xl font-black text-slate-800 dark:text-white">الخدمات والعمليات</h2>
                    </div>
                    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-3 sm:gap-6 justify-center">
                        {(isDeptManager || canView('${instPerm}')) && (
                            <HomeCard id="instructions_circulars" title="التعليمات والتعاميم" icon={<BookOpen className="w-10 h-10 sm:w-12 sm:h-12 text-blue-400"/>} bg="bg-blue-500/20" borderC="border-blue-500/50" />
                        )}
                        {(isDeptManager || canView('${formPerm}')) && (
                            <HomeCard id="forms" title="ملء المعلومات" icon={<ClipboardList className="w-10 h-10 sm:w-12 sm:h-12 text-emerald-400"/>} bg="bg-emerald-500/20" borderC="border-emerald-500/50" />
                        )}
                        {(isDeptManager || canView('${statPerm}')) && (
                            <HomeCard id="stationery" title="احتياجات الشعبة" icon={<PenTool className="w-10 h-10 sm:w-12 sm:h-12 text-purple-400"/>} bg="bg-purple-500/20" borderC="border-purple-500/50" />
                        )}
                    </div>
                </div>
            )}`;
        
        // Find a good place to insert this block. Look for a pattern like `{activeTab === 'fingerprint'` or similar.
        // If not found, look for BroadcastsComponent
        let inserted = false;
        
        // Try injecting before activeTab === 'fingerprint'
        if (content.includes("{activeTab === 'fingerprint'")) {
            content = content.replace(/\{activeTab === 'fingerprint'/g, activeTabServices + "\n\n            {activeTab === 'fingerprint'");
            inserted = true;
        } else if (content.includes("{activeTab === 'admin_forwarded_mail'")) {
            content = content.replace(/\{activeTab === 'admin_forwarded_mail'/g, activeTabServices + "\n\n            {activeTab === 'admin_forwarded_mail'");
            inserted = true;
        } else if (content.includes("{['instructions_circulars'")) {
            content = content.replace(/\{\['instructions_circulars'/g, activeTabServices + "\n\n            {['instructions_circulars'");
            inserted = true;
        }
        
        if (!inserted) {
            console.log("Could not find insertion point for", dept);
        } else {
            // Also need to allow BroadcastsComponent to show for 'services' if necessary?
            // Actually, the broadcasts component only shows if tab is 'instructions_circulars', 'stationery', 'forms'.
            // The tabs inside 'services' (when clicked) change the URL to `?tab=instructions_circulars` etc. 
            // Wait, if they click the card inside 'services', it goes to `?tab=instructions_circulars`. That handles itself!
            
            fs.writeFileSync(filePath, content);
            console.log("Patched", dept);
        }
    } else {
        console.log("Regex did not match for", dept);
    }
}
