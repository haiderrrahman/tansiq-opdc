const fs = require('fs');
const path = require('path');
const p = path.join(__dirname, '../src/app/page.tsx');
let content = fs.readFileSync(p, 'utf8');

// Replace the icon import if needed, but Globe is already there, LayoutDashboard might be needed.
if (!content.includes('LayoutDashboard')) {
    content = content.replace('Globe,', 'Globe, LayoutDashboard,');
}

// Replace the division
content = content.replace(
    "{ id: 'national-center', name: 'الموقف الكلي للشعب', btnLabel: 'دخول للموقف', icon: <Globe className=\"w-10 h-10 sm:w-16 sm:h-16\" />, iconColor: 'text-blue-600 dark:text-blue-400', iconBg: 'bg-blue-500/20', link: '/departments/fuel-reports', show: canAccessNational },",
    "{ id: 'department-followup', name: 'متابعة القسم', btnLabel: 'دخول للقسم', icon: <LayoutDashboard className=\"w-10 h-10 sm:w-16 sm:h-16\" />, iconColor: 'text-blue-600 dark:text-blue-400', iconBg: 'bg-blue-500/20', link: '/departments/department-followup', show: canAccessNational || isAdmin || ['department_manager', 'deputy_manager_1', 'deputy_manager_2', 'director'].includes(profile?.role) },"
);

fs.writeFileSync(p, content);
console.log('updated page.tsx');
