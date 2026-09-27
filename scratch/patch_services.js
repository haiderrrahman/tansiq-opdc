const fs = require('fs');

const dashboardLayoutPath = 'src/components/DashboardLayout.tsx';
let dashboardContent = fs.readFileSync(dashboardLayoutPath, 'utf8');

if (!dashboardContent.includes('Briefcase')) {
    dashboardContent = dashboardContent.replace(/import {([^}]+)} from 'lucide-react';/, "import { Briefcase, $1 } from 'lucide-react';");
}

// 1. Logistics
dashboardContent = dashboardContent.replace(
    /\{canView\('logistics_instructions_circulars'\) && <NavItem theme=\{theme\} href="\/departments\/logistics\?tab=instructions_circulars" [^>]+ \/>\}\n\s*\{canView\('logistics_forms'\) && <NavItem theme=\{theme\} href="\/departments\/logistics\?tab=forms" [^>]+ \/>\}\n\s*\{canView\('logistics_stationery'\) && <NavItem theme=\{theme\} href="\/departments\/logistics\?tab=stationery" [^>]+ \/>\}/g,
    `{(canView('logistics_instructions_circulars') || canView('logistics_forms') || canView('logistics_stationery')) && (
                        <>
                           <NavItem theme={theme} href="/departments/logistics?tab=services" icon={<Briefcase className="w-5 h-5 text-orange-400"/>} label="الخدمات" active={['services', 'instructions_circulars', 'forms', 'stationery'].includes(currentTab)} />
                           {['services', 'instructions_circulars', 'forms', 'stationery'].includes(currentTab) && (
                               <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                   {canView('logistics_instructions_circulars') && <NavItem theme={theme} href="/departments/logistics?tab=instructions_circulars" icon={<BookOpen className="w-4 h-4 text-blue-400"/>} label="التعليمات والتعاميم" active={currentTab === 'instructions_circulars'} />}
                                   {canView('logistics_forms') && <NavItem theme={theme} href="/departments/logistics?tab=forms" icon={<ClipboardList className="w-4 h-4 text-emerald-400"/>} label="ملء المعلومات" active={currentTab === 'forms'} />}
                                   {canView('logistics_stationery') && <NavItem theme={theme} href="/departments/logistics?tab=stationery" icon={<PenTool className="w-4 h-4 text-purple-400"/>} label="احتياجات الشعبة" active={currentTab === 'stationery'} />}
                               </div>
                           )}
                        </>
                     )}`
);

// 2. Regional (Southern, Central, Western, Middle Euphrates)
dashboardContent = dashboardContent.replace(
    /\{canView\(`\$\{divisionConfig.permission.replace\('_follow_up', ''\)\}_instructions_circulars`\) && <NavItem theme=\{theme\} href=\{`\$\{divisionConfig.path\}\?tab=instructions_circulars`\} [^>]+ \/>\}\n\s*\{canView\(`\$\{divisionConfig.permission.replace\('_follow_up', ''\)\}_forms`\) && <NavItem theme=\{theme\} href=\{`\$\{divisionConfig.path\}\?tab=forms`\} [^>]+ \/>\}\n\s*\{canView\(`\$\{divisionConfig.permission.replace\('_follow_up', ''\)\}_stationery`\) && <NavItem theme=\{theme\} href=\{`\$\{divisionConfig.path\}\?tab=stationery`\} [^>]+ \/>\}/g,
    `{(canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_instructions_circulars\`) || canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_forms\`) || canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_stationery\`)) && (
                        <>
                           <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=services\`} icon={<Briefcase className="w-5 h-5 text-orange-400"/>} label="الخدمات" active={['services', 'instructions_circulars', 'forms', 'stationery'].includes(currentTab)} />
                           {['services', 'instructions_circulars', 'forms', 'stationery'].includes(currentTab) && (
                               <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                   {canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_instructions_circulars\`) && <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=instructions_circulars\`} icon={<BookOpen className="w-4 h-4 text-blue-400"/>} label="التعليمات والتعاميم" active={currentTab === 'instructions_circulars'} />}
                                   {canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_forms\`) && <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=forms\`} icon={<ClipboardList className="w-4 h-4 text-emerald-400"/>} label="ملء المعلومات" active={currentTab === 'forms'} />}
                                   {canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_stationery\`) && <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=stationery\`} icon={<PenTool className="w-4 h-4 text-purple-400"/>} label="احتياجات الشعبة" active={currentTab === 'stationery'} />}
                               </div>
                           )}
                        </>
                     )}`
);

// 3. Performance
dashboardContent = dashboardContent.replace(
    /\{canView\('performance_instructions_circulars'\) && <NavItem theme=\{theme\} href="\/departments\/performance\?tab=instructions_circulars" [^>]+ \/>\}\n\s*\{canView\('performance_forms'\) && <NavItem theme=\{theme\} href="\/departments\/performance\?tab=forms" [^>]+ \/>\}\n\s*\{canView\('performance_stationery'\) && <NavItem theme=\{theme\} href="\/departments\/performance\?tab=stationery" [^>]+ \/>\}/g,
    `{(canView('performance_instructions_circulars') || canView('performance_forms') || canView('performance_stationery')) && (
                        <>
                           <NavItem theme={theme} href="/departments/performance?tab=services" icon={<Briefcase className="w-5 h-5 text-orange-400"/>} label="الخدمات" active={['services', 'instructions_circulars', 'forms', 'stationery'].includes(currentTab)} />
                           {['services', 'instructions_circulars', 'forms', 'stationery'].includes(currentTab) && (
                               <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                   {canView('performance_instructions_circulars') && <NavItem theme={theme} href="/departments/performance?tab=instructions_circulars" icon={<BookOpen className="w-4 h-4 text-blue-400"/>} label="التعليمات والتعاميم" active={currentTab === 'instructions_circulars'} />}
                                   {canView('performance_forms') && <NavItem theme={theme} href="/departments/performance?tab=forms" icon={<ClipboardList className="w-4 h-4 text-emerald-400"/>} label="ملء المعلومات" active={currentTab === 'forms'} />}
                                   {canView('performance_stationery') && <NavItem theme={theme} href="/departments/performance?tab=stationery" icon={<PenTool className="w-4 h-4 text-purple-400"/>} label="احتياجات الشعبة" active={currentTab === 'stationery'} />}
                               </div>
                           )}
                        </>
                     )}`
);

// 4. Private Transport
dashboardContent = dashboardContent.replace(
    /\{canView\('private_transport_instructions_circulars'\) && <NavItem theme=\{theme\} href="\/departments\/private-transport\?tab=instructions_circulars" [^>]+ \/>\}\n\s*\{canView\('private_transport_forms'\) && <NavItem theme=\{theme\} href="\/departments\/private-transport\?tab=forms" [^>]+ \/>\}\n\s*\{canView\('private_transport_stationery'\) && <NavItem theme=\{theme\} href="\/departments\/private-transport\?tab=stationery" [^>]+ \/>\}/g,
    `{(canView('private_transport_instructions_circulars') || canView('private_transport_forms') || canView('private_transport_stationery')) && (
                        <>
                           <NavItem theme={theme} href="/departments/private-transport?tab=services" icon={<Briefcase className="w-5 h-5 text-orange-400"/>} label="الخدمات" active={['services', 'instructions_circulars', 'forms', 'stationery'].includes(currentTab)} />
                           {['services', 'instructions_circulars', 'forms', 'stationery'].includes(currentTab) && (
                               <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                   {canView('private_transport_instructions_circulars') && <NavItem theme={theme} href="/departments/private-transport?tab=instructions_circulars" icon={<BookOpen className="w-4 h-4 text-blue-400"/>} label="التعليمات والتعاميم" active={currentTab === 'instructions_circulars'} />}
                                   {canView('private_transport_forms') && <NavItem theme={theme} href="/departments/private-transport?tab=forms" icon={<ClipboardList className="w-4 h-4 text-emerald-400"/>} label="ملء المعلومات" active={currentTab === 'forms'} />}
                                   {canView('private_transport_stationery') && <NavItem theme={theme} href="/departments/private-transport?tab=stationery" icon={<PenTool className="w-4 h-4 text-purple-400"/>} label="احتياجات الشعبة" active={currentTab === 'stationery'} />}
                               </div>
                           )}
                        </>
                     )}`
);

// 5. Tankers
dashboardContent = dashboardContent.replace(
    /\{canView\('tankers_instructions_circulars'\) && <NavItem theme=\{theme\} href="\/departments\/tankers\?tab=instructions_circulars" [^>]+ \/>\}\n\s*\{canView\('tankers_forms'\) && <NavItem theme=\{theme\} href="\/departments\/tankers\?tab=forms" [^>]+ \/>\}\n\s*\{canView\('tankers_stationery'\) && <NavItem theme=\{theme\} href="\/departments\/tankers\?tab=stationery" [^>]+ \/>\}/g,
    `{(canView('tankers_instructions_circulars') || canView('tankers_forms') || canView('tankers_stationery')) && (
                        <>
                           <NavItem theme={theme} href="/departments/tankers?tab=services" icon={<Briefcase className="w-5 h-5 text-orange-400"/>} label="الخدمات" active={['services', 'instructions_circulars', 'forms', 'stationery'].includes(currentTab)} />
                           {['services', 'instructions_circulars', 'forms', 'stationery'].includes(currentTab) && (
                               <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                   {canView('tankers_instructions_circulars') && <NavItem theme={theme} href="/departments/tankers?tab=instructions_circulars" icon={<BookOpen className="w-4 h-4 text-blue-400"/>} label="التعليمات والتعاميم" active={currentTab === 'instructions_circulars'} />}
                                   {canView('tankers_forms') && <NavItem theme={theme} href="/departments/tankers?tab=forms" icon={<ClipboardList className="w-4 h-4 text-emerald-400"/>} label="ملء المعلومات" active={currentTab === 'forms'} />}
                                   {canView('tankers_stationery') && <NavItem theme={theme} href="/departments/tankers?tab=stationery" icon={<PenTool className="w-4 h-4 text-purple-400"/>} label="احتياجات الشعبة" active={currentTab === 'stationery'} />}
                               </div>
                           )}
                        </>
                     )}`
);

// 6. Admin
dashboardContent = dashboardContent.replace(
    /\{canView\('admin_instructions'\) && <NavItem theme=\{theme\} href="\/departments\/admin\?tab=instructions_circulars" [^>]+ \/>\}\n\s*\{canView\('admin_forms'\) && <NavItem theme=\{theme\} href="\/departments\/admin\?tab=forms" [^>]+ \/>\}\n\s*\{canView\('admin_stationery'\) && <NavItem theme=\{theme\} href="\/departments\/admin\?tab=stationery" [^>]+ \/>\}/g,
    `{(canView('admin_instructions') || canView('admin_forms') || canView('admin_stationery')) && (
                        <>
                           <NavItem theme={theme} href="/departments/admin?tab=services" icon={<Briefcase className="w-5 h-5 text-orange-400"/>} label="الخدمات" active={['services', 'instructions_circulars', 'forms', 'stationery'].includes(currentTab)} />
                           {['services', 'instructions_circulars', 'forms', 'stationery'].includes(currentTab) && (
                               <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                   {canView('admin_instructions') && <NavItem theme={theme} href="/departments/admin?tab=instructions_circulars" icon={<BookOpen className="w-4 h-4 text-blue-400"/>} label="التعليمات والتعاميم" active={currentTab === 'instructions_circulars'} />}
                                   {canView('admin_forms') && <NavItem theme={theme} href="/departments/admin?tab=forms" icon={<ClipboardList className="w-4 h-4 text-emerald-400"/>} label="ملء المعلومات" active={currentTab === 'forms'} />}
                                   {canView('admin_stationery') && <NavItem theme={theme} href="/departments/admin?tab=stationery" icon={<PenTool className="w-4 h-4 text-purple-400"/>} label="احتياجات الشعبة" active={currentTab === 'stationery'} />}
                               </div>
                           )}
                        </>
                     )}`
);

fs.writeFileSync(dashboardLayoutPath, dashboardContent);

