const fs = require('fs');
const path = require('path');

const filePath = path.join('src', 'components', 'DashboardLayout.tsx');
let content = fs.readFileSync(filePath, 'utf8');

// Ensure Briefcase is imported
if (!content.includes('Briefcase')) {
    content = content.replace(/import \{([^}]+)\} from 'lucide-react';/, "import { Briefcase, $1 } from 'lucide-react';");
}

// 1. Logistics
content = content.replace(
    /\{canView\('logistics_instructions_circulars'\)[\s\S]*?<NavItem[^>]+label="التعليمات والتعاميم"[^>]*\/>\s*\}/g,
    ""
);
content = content.replace(
    /\{canView\('logistics_forms'\)[\s\S]*?<NavItem[^>]+label="ملء المعلومات"[^>]*\/>\s*\}/g,
    ""
);
content = content.replace(
    /\{canView\('logistics_stationery'\)[\s\S]*?<NavItem[^>]+label="احتياجات الشعبة"[^>]*\/>\s*\}/g,
    `{(canView('logistics_instructions_circulars') || canView('logistics_forms') || canView('logistics_stationery')) && (
                        <>
                           <NavItem theme={theme} href="/departments/logistics?tab=services" icon={<Briefcase className="w-5 h-5 text-orange-400"/>} label="الخدمات والعمليات" active={['services', 'instructions_circulars', 'forms', 'stationery'].includes(currentTab)} />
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

// 2. Regional (divisionConfig logic)
content = content.replace(
    /\{canView\(\`\$\{divisionConfig.permission.replace\('_follow_up', ''\)\}_instructions_circulars\`\)[\s\S]*?<NavItem[^>]+label="التعليمات والتعاميم"[^>]*\/>\s*\}/g,
    ""
);
content = content.replace(
    /\{canView\(\`\$\{divisionConfig.permission.replace\('_follow_up', ''\)\}_forms\`\)[\s\S]*?<NavItem[^>]+label="ملء المعلومات"[^>]*\/>\s*\}/g,
    ""
);
content = content.replace(
    /\{canView\(\`\$\{divisionConfig.permission.replace\('_follow_up', ''\)\}_stationery\`\)[\s\S]*?<NavItem[^>]+label="احتياجات الشعبة"[^>]*\/>\s*\}/g,
    `{(canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_instructions_circulars\`) || canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_forms\`) || canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_stationery\`)) && (
                        <>
                           <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=services\`} icon={<Briefcase className="w-5 h-5 text-orange-400"/>} label="الخدمات والعمليات" active={['services', 'instructions_circulars', 'forms', 'stationery'].includes(currentTab)} />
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

// 3. We also need to fix Admin, Performance, Private Transport, Tankers
const otherDepartments = [
    { isName: 'isAdmin', permPrefix: 'admin', path: '/departments/admin' },
    { isName: 'isPerformance', permPrefix: 'performance', path: '/departments/performance' },
    { isName: 'isPrivateTransport', permPrefix: 'private_transport', path: '/departments/private-transport' },
    { isName: 'isTankers', permPrefix: 'tankers', path: '/departments/tankers' },
];

for (const dept of otherDepartments) {
    const { isName, permPrefix, path } = dept;
    const adminCheck = isName === 'isAdmin' ? 'currentRole === \'admin\' || ' : '';
    
    // Search for instructions_circulars, forms, stationery
    const instRegex = new RegExp(`\\{(${adminCheck}canView\\('${permPrefix}_instructions_circulars'\\))\\s*&&\\s*<NavItem[^>]+label="التعليمات والتعاميم"[^>]*\\/>\\s*\\}`, 'g');
    const formRegex = new RegExp(`\\{(${adminCheck}canView\\('${permPrefix}_forms'\\))\\s*&&\\s*<NavItem[^>]+label="ملء المعلومات"[^>]*\\/>\\s*\\}`, 'g');
    const statRegex = new RegExp(`\\{(${adminCheck}canView\\('${permPrefix}_stationery'\\))\\s*&&\\s*<NavItem[^>]+label="احتياجات الشعبة"[^>]*\\/>\\s*\\}`, 'g');
    
    content = content.replace(instRegex, "");
    content = content.replace(formRegex, "");
    
    const servicesBlock = `{(${adminCheck}canView('${permPrefix}_instructions_circulars') || canView('${permPrefix}_forms') || canView('${permPrefix}_stationery')) && (
                        <>
                           <NavItem theme={theme} href="${path}?tab=services" icon={<Briefcase className="w-5 h-5 text-orange-400"/>} label="الخدمات والعمليات" active={['services', 'instructions_circulars', 'forms', 'stationery'].includes(currentTab)} />
                           {['services', 'instructions_circulars', 'forms', 'stationery'].includes(currentTab) && (
                               <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                   {(${adminCheck}canView('${permPrefix}_instructions_circulars')) && <NavItem theme={theme} href="${path}?tab=instructions_circulars" icon={<BookOpen className="w-4 h-4 text-blue-400"/>} label="التعليمات والتعاميم" active={currentTab === 'instructions_circulars'} />}
                                   {(${adminCheck}canView('${permPrefix}_forms')) && <NavItem theme={theme} href="${path}?tab=forms" icon={<ClipboardList className="w-4 h-4 text-emerald-400"/>} label="ملء المعلومات" active={currentTab === 'forms'} />}
                                   {(${adminCheck}canView('${permPrefix}_stationery')) && <NavItem theme={theme} href="${path}?tab=stationery" icon={<PenTool className="w-4 h-4 text-purple-400"/>} label="احتياجات الشعبة" active={currentTab === 'stationery'} />}
                               </div>
                           )}
                        </>
                     )}`;
                     
    content = content.replace(statRegex, servicesBlock);
}

// Special case for admin permissions check which is `isAdminRole || canView('admin_instructions')` or something.
// Wait, `isAdmin` inside the dashboard layout uses `currentRole === 'admin'` which is true for admin. But wait, `isAdmin` in `page.tsx` uses `isDeptManager`. 
// In DashboardLayout.tsx, the admin checks are `currentRole === 'admin' || canView('admin_instructions')`

fs.writeFileSync(filePath, content);
