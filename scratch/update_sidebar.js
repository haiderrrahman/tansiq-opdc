const fs = require('fs');
const path = require('path');
const p = path.join(__dirname, '../src/components/DashboardLayout.tsx');
let content = fs.readFileSync(p, 'utf8');

const targetStr = `{canView(divisionConfig.permission.replace('_follow_up', '_positions')) && (
                       <>
                           <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=positions\`} icon={<FileSpreadsheet className="w-5 h-5"/>} label="المواقف" active={currentTab === 'positions' || ['admin', 'products', 'factories', 'stations'].includes(currentTab)} />
                       </>
                    )}`;

const replacementStr = `{canView(divisionConfig.permission.replace('_follow_up', '_positions')) && (
                       <>
                           <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=positions\`} icon={<FileSpreadsheet className="w-5 h-5"/>} label="المواقف" active={currentTab === 'positions' || ['admin', 'products', 'factories', 'stations'].includes(currentTab)} />
                           {/* القوائم الفرعية للمواقف */}
                           <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                               {canView(divisionConfig.permission.replace('_follow_up', '_admin')) && (
                                   <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=admin\`} icon={<ShieldCheck className="w-4 h-4"/>} label="الإدارية والأمنية" active={currentTab === 'admin'} />
                               )}
                               {canView(divisionConfig.permission.replace('_follow_up', '_products')) && (
                                   <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=products\`} icon={<Droplet className="w-4 h-4"/>} label="حركة المنتجات" active={currentTab === 'products'} />
                               )}
                               {canView(divisionConfig.permission.replace('_follow_up', '_factories')) && (
                                   <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=factories\`} icon={<Factory className="w-4 h-4"/>} label="المعامل والدوائر" active={currentTab === 'factories'} />
                               )}
                               {canView(divisionConfig.permission.replace('_follow_up', '_stations')) && (
                                   <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=stations\`} icon={<Zap className="w-4 h-4"/>} label="المحطات والمولدات" active={currentTab === 'stations'} />
                               )}
                           </div>
                       </>
                    )}`;

if (content.includes(targetStr)) {
    content = content.replace(targetStr, replacementStr);
    fs.writeFileSync(p, content);
    console.log("updated sidebar successfully");
} else {
    // maybe whitespace difference? Let's use regex
    const regex = /\{canView\(divisionConfig\.permission\.replace\('_follow_up', '_positions'\)\) && \(\s*<>\s*<NavItem theme=\{theme\} href=\{`\$\{divisionConfig\.path\}\?tab=positions`\} icon=\{<FileSpreadsheet className="w-5 h-5"\/>\} label="المواقف" active=\{currentTab === 'positions' \|\| \['admin', 'products', 'factories', 'stations'\]\.includes\(currentTab\)\} \/>\s*<\/>\s*\)\}/;
    if (regex.test(content)) {
        content = content.replace(regex, replacementStr);
        fs.writeFileSync(p, content);
        console.log("updated sidebar successfully via regex");
    } else {
        console.log("could not find target string in DashboardLayout.tsx");
    }
}
