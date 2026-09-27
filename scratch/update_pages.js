const fs = require('fs');
const path = require('path');

const srcDir = path.join(__dirname, '../src');

// Function to update a department page
function updateDeptPage(deptName) {
    const filePath = path.join(srcDir, `app/departments/${deptName}/page.tsx`);
    if (!fs.existsSync(filePath)) {
        console.log(`File not found: ${filePath}`);
        return;
    }
    
    let content = fs.readFileSync(filePath, 'utf8');

    // Rename title="الخدمات" to title="ملف الموظف"
    content = content.replace(/title="الخدمات"/g, 'title="ملف الموظف"');
    content = content.replace(/"الخدمات والعمليات"/g, '"ملف الموظف"');
    content = content.replace(/>الخدمات والعمليات</g, '>ملف الموظف<');
    content = content.replace(/>الخدمات</g, '>ملف الموظف<');
    
    // For specific pages that have <HomeCard href="...?tab=services" ... />
    // We want to add the stationery card next to it, and remove it from the services block
    
    const permPrefix = deptName.replace('-', '_'); // roughly, but check actual perms
    // We can just rely on the existing stationery HomeCard line and move it
    
    // Extract the stationery HomeCard line
    const stationeryRegex = new RegExp(`\\{[^}]*canViewTab\\(['"]([a-z_]*stationery)['"]\\)[^}]*<HomeCard[^>]*href="[^"]*tab=stationery"[^>]*\\/>\\}`, 'g');
    let match;
    let stationeryCard = null;
    let stationeryPerm = null;
    
    // Some departments use `canView(...)` instead of `canViewTab(...)`
    const stationeryRegex2 = new RegExp(`\\{[^}]*canView\\(['"]([a-z_]*stationery)['"]\\)[^}]*<HomeCard[^>]*id="stationery"[^>]*\\/>\\}`, 'g');
    
    if ((match = stationeryRegex.exec(content)) !== null) {
        stationeryCard = match[0];
        stationeryPerm = match[1];
        // Remove it from current location
        content = content.replace(match[0], '');
        // Replace extra newlines left behind
        content = content.replace(/\n\s*\n\s*{canViewTab\(/g, '\n                {canViewTab(');
    } else if ((match = stationeryRegex2.exec(content)) !== null) {
        stationeryCard = match[0];
        stationeryPerm = match[1];
        content = content.replace(match[0], '');
    }

    if (stationeryCard && stationeryPerm) {
        // Insert it next to the services card
        // Regex for services card:
        const servicesRegex = new RegExp(`(\\{[^}]*tab=services['"][^>]*\\/>\\})`, 'g');
        const servicesRegex2 = new RegExp(`(\\{[^}]*id="services"[^>]*\\/>\\})`, 'g');
        
        if (content.match(servicesRegex)) {
            content = content.replace(servicesRegex, `$1\n            ${stationeryCard}`);
        } else if (content.match(servicesRegex2)) {
            content = content.replace(servicesRegex2, `$1\n                     ${stationeryCard}`);
        }
        
        // Update the condition of the services card so it doesn't require stationery perm
        const servicesCondRegex = new RegExp(`canViewTab\\(['"]${stationeryPerm}['"]\\)\\s*\\|\\|\\s*`, 'g');
        content = content.replace(servicesCondRegex, '');
        const servicesCondRegex2 = new RegExp(`canView\\(['"]${stationeryPerm}['"]\\)\\s*\\|\\|\\s*`, 'g');
        content = content.replace(servicesCondRegex2, '');
    }

    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Updated ${deptName}`);
}

const departments = [
    'admin', 'central', 'middle-euphrates', 'performance',
    'private-transport', 'southern', 'tankers', 'western'
];

departments.forEach(updateDeptPage);

// Logistics is slightly different, let's do it manually
const logisticsPath = path.join(srcDir, 'app/departments/logistics/page.tsx');
if (fs.existsSync(logisticsPath)) {
    let logContent = fs.readFileSync(logisticsPath, 'utf8');
    logContent = logContent.replace(/title:\s*'الخدمات'/g, "title: 'ملف الموظف'");
    logContent = logContent.replace(/>الخدمات والعمليات</g, ">ملف الموظف<");
    
    const statItem = `    { id: 'stationery', perm: 'logistics_stationery', title: 'احتياجات الشعبة', desc: 'قرطاسية وأثاث وحاسبات', icon: <PenTool className="w-8 h-8 sm:w-12 sm:h-12 text-purple-400"/>, bg: theme === 'dark' ? 'bg-purple-500/20' : 'bg-purple-50', borderC: theme === 'dark' ? 'border-purple-500/50' : 'border-purple-200' },`;
    
    if (!logContent.includes("id: 'stationery', perm: 'logistics_stationery'")) {
        logContent = logContent.replace(/\{ id: 'services'.*\n/, (match) => {
            return match + statItem + '\n';
        });
    }
    
    // Remove from the services block
    logContent = logContent.replace(/\{canView\('logistics_stationery'\) && <HomeCard id="stationery".*\/>\}\s*\n/g, '');
    
    // Update the condition in the cards array
    logContent = logContent.replace(/canView\('logistics_stationery'\) \|\| /g, '');

    fs.writeFileSync(logisticsPath, logContent, 'utf8');
    console.log('Updated logistics');
}

// Update DashboardLayout.tsx
const layoutPath = path.join(srcDir, 'components/DashboardLayout.tsx');
if (fs.existsSync(layoutPath)) {
    let layoutContent = fs.readFileSync(layoutPath, 'utf8');
    layoutContent = layoutContent.replace(/"الخدمات والعمليات"/g, '"ملف الموظف"');
    layoutContent = layoutContent.replace(/label="الخدمات والعمليات"/g, 'label="ملف الموظف"');
    layoutContent = layoutContent.replace(/label="الخدمات"/g, 'label="ملف الموظف"');
    layoutContent = layoutContent.replace(/>متابعة القسم</g, '>مكتب مدير القسم<');
    
    // For DashboardLayout, stationery is already next to forms, instructions in most places.
    // Let's remove it from the nested arrays for admin
    layoutContent = layoutContent.replace(/,\s*'stationery'/g, ''); // remove from includes arrays for services active
    layoutContent = layoutContent.replace(/'stationery',\s*/g, '');
    
    // Move admin_stationery out of the services inner div to be outside of it
    const adminStationery = `{(['department_manager', 'deputy_manager_1', 'deputy_manager_2'].includes(currentRole) || canView('admin_stationery')) && <NavItem theme={theme} href="/departments/admin?tab=stationery" icon={<PenTool className="w-5 h-5 text-purple-400"/>} label="احتياجات الشعبة" active={currentTab === 'stationery'} />}`;
    
    // First, remove it from inside
    layoutContent = layoutContent.replace(/\{\(\['department_manager', 'deputy_manager_1', 'deputy_manager_2'\]\.includes\(currentRole\) \|\| canView\('admin_stationery'\)\) && <NavItem theme={theme} href="\/departments\/admin\?tab=stationery".*\/>\}\n/g, '');
    
    // Then add it after the services card
    layoutContent = layoutContent.replace(/(<NavItem theme=\{theme\} href="\/departments\/admin\?tab=services".*\/>\n)/g, `$1                           ${adminStationery}\n`);

    fs.writeFileSync(layoutPath, layoutContent, 'utf8');
    console.log('Updated DashboardLayout');
}

// Update users/page.tsx
const usersPath = path.join(srcDir, 'app/users/page.tsx');
if (fs.existsSync(usersPath)) {
    let usersContent = fs.readFileSync(usersPath, 'utf8');
    usersContent = usersContent.replace(/'الخدمات والعمليات'/g, "'ملف الموظف'");
    usersContent = usersContent.replace(/shortLabel:\s*'الخدمات'/g, "shortLabel: 'ملف الموظف'");
    usersContent = usersContent.replace(/'متابعة القسم'/g, "'مكتب مدير القسم'");
    
    // Change indent for stationery to 1 and remove '(الإدارة)' from label if we want it to be uniform
    usersContent = usersContent.replace(/(key: '[a-z_]+stationery'.*?)indent:\s*2/g, "$1indent: 1");
    
    fs.writeFileSync(usersPath, usersContent, 'utf8');
    console.log('Updated users/page.tsx');
}

// Update department-followup/page.tsx
const deptFollowPath = path.join(srcDir, 'app/departments/department-followup/page.tsx');
if (fs.existsSync(deptFollowPath)) {
    let deptFollowContent = fs.readFileSync(deptFollowPath, 'utf8');
    deptFollowContent = deptFollowContent.replace(/>متابعة القسم</g, '>مكتب مدير القسم<');
    deptFollowContent = deptFollowContent.replace(/"متابعة القسم"/g, '"مكتب مدير القسم"');
    fs.writeFileSync(deptFollowPath, deptFollowContent, 'utf8');
    console.log('Updated department-followup/page.tsx');
}

