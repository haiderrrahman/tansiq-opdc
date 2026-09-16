const fs = require('fs');
const glob = require('glob');

const files = glob.sync('src/app/departments/*/page.tsx');

files.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');
    let changed = false;

    // 1. Wrap BranchMailSystem and BroadcastsComponent if not wrapped
    if (content.includes('BranchMailSystem') && !content.includes('rounded-3xl p-6 shadow-xl border')) {
        // Regex to find BranchMailSystem blocks
        content = content.replace(/\{activeTab === 'incoming_mail'[^}]*?BranchMailSystem[^}]*?\}\s*\)/g, (match) => {
            return match.replace(/(<BranchMailSystem[^>]+>)/, `<div className={\`rounded-3xl p-6 shadow-xl border \${theme === 'dark' ? 'bg-white/40 dark:bg-[#0a0f1c]/40 border-slate-700/50' : 'bg-white border-slate-200'}\`}>\n                $1\n            </div>`);
        });
        content = content.replace(/\{activeTab === 'outgoing_mail'[^}]*?BranchMailSystem[^}]*?\}\s*\)/g, (match) => {
            return match.replace(/(<BranchMailSystem[^>]+>)/, `<div className={\`rounded-3xl p-6 shadow-xl border \${theme === 'dark' ? 'bg-white/40 dark:bg-[#0a0f1c]/40 border-slate-700/50' : 'bg-white border-slate-200'}\`}>\n                $1\n            </div>`);
        });
        // Wrap BroadcastsComponent
        content = content.replace(/<BroadcastsComponent[^>]+>/g, (match) => {
            if (content.includes('stationery\', \'forms\', \'instructions_circulars\']')) {
                // Already wrapped or in a special block, let's leave it if it's already wrapped
                return match;
            } else {
                return match;
            }
        });
        changed = true;
    }

    // 2. Fix tankers/page.tsx manually since the regex above might be too fragile
    if (file.includes('tankers/page.tsx')) {
        content = content.replace(
            /\{activeTab === 'incoming_mail' && canViewTab\('tankers_incoming_mail'\) && \(\s*<BranchMailSystem departmentName="شعبة متابعة الحوضيات" mode="incoming" theme="rose" \/>\s*\)/g,
            `{activeTab === 'incoming_mail' && canViewTab('tankers_incoming_mail') && (\n           <div className={\`rounded-3xl p-6 shadow-xl border \${theme === 'dark' ? 'bg-white/40 dark:bg-[#0a0f1c]/40 border-slate-700/50' : 'bg-white border-slate-200'}\`}>\n               <BranchMailSystem departmentName="شعبة متابعة الحوضيات" mode="incoming" theme="rose" />\n           </div>\n        )}`
        );
        content = content.replace(
            /\{activeTab === 'outgoing_mail' && canViewTab\('tankers_outgoing_mail'\) && \(\s*<BranchMailSystem departmentName="شعبة متابعة الحوضيات" mode="outgoing" theme="rose" \/>\s*\)/g,
            `{activeTab === 'outgoing_mail' && canViewTab('tankers_outgoing_mail') && (\n           <div className={\`rounded-3xl p-6 shadow-xl border \${theme === 'dark' ? 'bg-white/40 dark:bg-[#0a0f1c]/40 border-slate-700/50' : 'bg-white border-slate-200'}\`}>\n               <BranchMailSystem departmentName="شعبة متابعة الحوضيات" mode="outgoing" theme="rose" />\n           </div>\n        )}`
        );
        content = content.replace(
            /<BroadcastsComponent departmentName="شعبة متابعة الحوضيات" activeTab=\{activeTab\} isAdmin=\{false\} \/>/g,
            `{['stationery', 'forms', 'instructions_circulars'].includes(activeTab) && canViewTab(\`tankers_\${activeTab}\`) && (\n           <div className={\`rounded-3xl p-6 shadow-xl border \${theme === 'dark' ? 'bg-white/40 dark:bg-[#0a0f1c]/40 border-slate-700/50' : 'bg-white border-slate-200'}\`}>\n               <BroadcastsComponent departmentName="شعبة متابعة الحوضيات" activeTab={activeTab} isAdmin={false} />\n           </div>\n        )}`
        );
        
        // Let's modify HomeCard for tankers
        content = content.replace(
            /function HomeCard\(\{ id, title, icon, bg, borderC, badge, badgeColor \}: any\) \{[\s\S]*?<\/Link>\n  \);\n\}/,
            `function HomeCard({ id, title, icon, bg, borderC, badge, badgeColor, desc }: any) {\n  return (\n    <Link href={\`?tab=\${id}\`} className={\`group relative p-6 rounded-[2.5rem] border shadow-md transition-all duration-200 hover:-translate-y-1 hover:shadow-xl overflow-hidden text-center flex flex-col items-center h-full bg-white border-slate-200 hover:border-slate-300 dark:bg-slate-900/60 dark:border-slate-700 dark:hover:border-slate-500/50\`}>\n        <div className={\`p-4 rounded-3xl border shadow-xl group-hover:scale-105 transition-transform duration-200 \${bg} \${borderC} dark:bg-[#0a0f1c]/80 dark:border-slate-700\`}>\n           {icon}\n        </div>\n        <h3 className={\`text-lg font-black leading-snug mt-4 text-slate-900 dark:text-white\`}>{title}</h3>\n        {desc && <p className={\`text-xs font-bold mt-2 text-slate-500 dark:text-slate-400\`}>{desc}</p>}\n        {badge && <span className={\`px-4 py-1.5 bg-\${badgeColor}-900/50 text-\${badgeColor}-300 text-[10px] sm:text-xs font-bold rounded-full border border-\${badgeColor}-500/30 flex items-center justify-center gap-1.5 shadow-sm mt-2\`}>{badge}</span>}\n    </Link>\n  );\n}`
        );

        // Add descriptions
        content = content.replace(/title="البريد الوارد"([^>]+)\/>/g, 'title="البريد الوارد" desc="البريد المحول للشعبة"$1/>');
        content = content.replace(/title="البريد الصادر"([^>]+)\/>/g, 'title="البريد الصادر" desc="إنشاء بريد صادر جديد"$1/>');
        content = content.replace(/title="احتياجات القرطاسية"([^>]+)\/>/g, 'title="احتياجات القرطاسية" desc="طلبات وتجهيز القرطاسية للشعبة"$1/>');
        content = content.replace(/title="ملء المعلومات"([^>]+)\/>/g, 'title="ملء المعلومات" desc="استمارات ونماذج الشعبة"$1/>');
        content = content.replace(/title="التعليمات والتعاميم"([^>]+)\/>/g, 'title="التعليمات والتعاميم" desc="استعراض التعليمات الإدارية"$1/>');
        
        changed = true;
    }

    if (file.includes('performance/page.tsx') || file.includes('logistics/page.tsx') || file.includes('southern/page.tsx') || file.includes('central/page.tsx') || file.includes('western/page.tsx') || file.includes('middle-euphrates/page.tsx')) {
        // Wrap BroadcastsComponent
        content = content.replace(
            /<BroadcastsComponent departmentName="([^"]+)" activeTab=\{activeTab\} isAdmin=\{false\} \/>/g,
            `{['stationery', 'forms', 'instructions_circulars'].includes(activeTab) && canViewTab(\`${file.includes('performance') ? 'performance' : file.includes('logistics') ? 'logistics' : file.includes('southern') ? 'southern' : file.includes('central') ? 'central' : file.includes('western') ? 'western' : 'middle_euphrates'}_\${activeTab}\`) && (\n           <div className={\`rounded-3xl p-6 shadow-xl border \${theme === 'dark' ? 'bg-white/40 dark:bg-[#0a0f1c]/40 border-slate-700/50' : 'bg-white border-slate-200'}\`}>\n               <BroadcastsComponent departmentName="$1" activeTab={activeTab} isAdmin={false} />\n           </div>\n        )}`
        );
        content = content.replace(
            /<BranchMailSystem departmentName="([^"]+)" mode="incoming" theme="[^"]+" \/>/g,
            `<div className={\`rounded-3xl p-6 shadow-xl border \${theme === 'dark' ? 'bg-white/40 dark:bg-[#0a0f1c]/40 border-slate-700/50' : 'bg-white border-slate-200'}\`}><BranchMailSystem departmentName="$1" mode="incoming" theme="rose" /></div>`
        );
        content = content.replace(
            /<BranchMailSystem departmentName="([^"]+)" mode="outgoing" theme="[^"]+" \/>/g,
            `<div className={\`rounded-3xl p-6 shadow-xl border \${theme === 'dark' ? 'bg-white/40 dark:bg-[#0a0f1c]/40 border-slate-700/50' : 'bg-white border-slate-200'}\`}><BranchMailSystem departmentName="$1" mode="outgoing" theme="rose" /></div>`
        );
        
        // Add descriptions
        if (!content.includes('desc="البريد المحول للشعبة"')) content = content.replace(/title="البريد الوارد"([^>]+)\/>/g, 'title="البريد الوارد" desc="البريد المحول للشعبة"$1/>');
        if (!content.includes('desc="إنشاء بريد صادر جديد"')) content = content.replace(/title="البريد الصادر"([^>]+)\/>/g, 'title="البريد الصادر" desc="إنشاء بريد صادر جديد"$1/>');
        if (!content.includes('desc="طلبات وتجهيز القرطاسية للشعبة"')) content = content.replace(/title="احتياجات القرطاسية"([^>]+)\/>/g, 'title="احتياجات القرطاسية" desc="طلبات وتجهيز القرطاسية للشعبة"$1/>');
        if (!content.includes('desc="استمارات ونماذج الشعبة"')) content = content.replace(/title="ملء المعلومات"([^>]+)\/>/g, 'title="ملء المعلومات" desc="استمارات ونماذج الشعبة"$1/>');
        if (!content.includes('desc="استعراض التعليمات الإدارية"')) content = content.replace(/title="التعليمات والتعاميم"([^>]+)\/>/g, 'title="التعليمات والتعاميم" desc="استعراض التعليمات الإدارية"$1/>');

        changed = true;
    }

    if (changed) {
        fs.writeFileSync(file, content, 'utf8');
        console.log(`Updated ${file}`);
    }
});
