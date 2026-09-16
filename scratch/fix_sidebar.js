const fs = require('fs');

const layoutPath = 'src/components/DashboardLayout.tsx';
let content = fs.readFileSync(layoutPath, 'utf8');

const departments = [
  { isFlag: 'isLogistics', prefix: 'logistics', path: '/departments/logistics' },
  { isFlag: 'isPerformance', prefix: 'performance', path: '/departments/performance' },
  { isFlag: 'isPrivateTransport', prefix: 'private_transport', path: '/departments/private-transport' },
  { isFlag: 'isTankers', prefix: 'tankers', path: '/departments/tankers' }
];

// Helper to generate the generic items
const generateGenericItems = (prefix, path) => `
                     {canView('${prefix}_incoming_mail') && <NavItem theme={theme} href="${path}?tab=incoming_mail" icon={<Mail className="w-5 h-5 text-rose-400"/>} label="البريد الوارد" active={currentTab === 'incoming_mail'} />}
                     {canView('${prefix}_outgoing_mail') && <NavItem theme={theme} href="${path}?tab=outgoing_mail" icon={<Send className="w-5 h-5 text-sky-400"/>} label="البريد الصادر" active={currentTab === 'outgoing_mail'} />}
                     {canView('${prefix}_instructions_circulars') && <NavItem theme={theme} href="${path}?tab=instructions_circulars" icon={<BookOpen className="w-5 h-5 text-blue-400"/>} label="التعليمات والتعاميم" active={currentTab === 'instructions_circulars'} />}
                     {canView('${prefix}_forms') && <NavItem theme={theme} href="${path}?tab=forms" icon={<ClipboardList className="w-5 h-5 text-emerald-400"/>} label="ملء المعلومات" active={currentTab === 'forms'} />}
                     {canView('${prefix}_stationery') && <NavItem theme={theme} href="${path}?tab=stationery" icon={<PenTool className="w-5 h-5 text-purple-400"/>} label="احتياجات القرطاسية" active={currentTab === 'stationery'} />}
`.trim();

// 1. Update Logistics
let logisticsMatch = content.match(/<NavItem theme=\{theme\} href="\/departments\/logistics\?tab=home" icon=\{<Home className="w-5 h-5"\/>\} label="الرئيسية للشعبة" active=\{currentTab === 'home'\} \/>\n.*?\n.*?\n/s);
if (logisticsMatch) {
    content = content.replace(logisticsMatch[0], `<NavItem theme={theme} href="/departments/logistics?tab=home" icon={<Home className="w-5 h-5"/>} label="الرئيسية للشعبة" active={currentTab === 'home'} />\n` + generateGenericItems('logistics', '/departments/logistics') + '\n');
}

// 2. Update Performance
let performanceMatch = content.match(/<NavItem theme=\{theme\} href="\/departments\/performance\?tab=home" icon=\{<Home className="w-5 h-5"\/>\} label="الرئيسية" active=\{currentTab === 'home'\} \/>\n.*?\n.*?\n/s);
if (performanceMatch) {
    content = content.replace(performanceMatch[0], `<NavItem theme={theme} href="/departments/performance?tab=home" icon={<Home className="w-5 h-5"/>} label="الرئيسية" active={currentTab === 'home'} />\n` + generateGenericItems('performance', '/departments/performance') + '\n');
}

// 3. Update Private Transport
let privateMatch = content.match(/<NavItem theme=\{theme\} href='\/departments\/private-transport\?tab=home' icon=\{<Home className="w-5 h-5"\/>\} label="الرئيسية" active=\{currentTab === 'home'\} \/>\n.*?\n.*?\n/s);
if (privateMatch) {
    content = content.replace(privateMatch[0], `<NavItem theme={theme} href="/departments/private-transport?tab=home" icon={<Home className="w-5 h-5"/>} label="الرئيسية" active={currentTab === 'home'} />\n` + generateGenericItems('private_transport', '/departments/private-transport') + '\n');
}

// 4. Update Tankers
let tankersMatch = content.match(/<NavItem theme=\{theme\} href="\/departments\/tankers\?tab=home" icon=\{<Home className="w-5 h-5"\/>\} label="الرئيسية" active=\{currentTab === 'home'\} \/>\n.*?\n.*?\n/s);
if (tankersMatch) {
    content = content.replace(tankersMatch[0], `<NavItem theme={theme} href="/departments/tankers?tab=home" icon={<Home className="w-5 h-5"/>} label="الرئيسية" active={currentTab === 'home'} />\n` + generateGenericItems('tankers', '/departments/tankers') + '\n');
}

// 5. Update Regional branches (Southern, Middle, Central, Western)
// This one is dynamically rendered in a map
let regionalMatch = content.match(/<NavItem theme=\{theme\} href=\{`\$\{divisionConfig\.path\}\?tab=home`\} icon=\{<Home className="w-5 h-5"\/>\} label="الرئيسية للشعبة" active=\{currentTab === 'home'\} \/>\n.*?\n.*?\n/s);
if (regionalMatch) {
    const regionalGeneric = `
                     {canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_incoming_mail\`) && <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=incoming_mail\`} icon={<Mail className="w-5 h-5 text-rose-400"/>} label="البريد الوارد" active={currentTab === 'incoming_mail'} />}
                     {canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_outgoing_mail\`) && <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=outgoing_mail\`} icon={<Send className="w-5 h-5 text-sky-400"/>} label="البريد الصادر" active={currentTab === 'outgoing_mail'} />}
                     {canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_instructions_circulars\`) && <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=instructions_circulars\`} icon={<BookOpen className="w-5 h-5 text-blue-400"/>} label="التعليمات والتعاميم" active={currentTab === 'instructions_circulars'} />}
                     {canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_forms\`) && <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=forms\`} icon={<ClipboardList className="w-5 h-5 text-emerald-400"/>} label="ملء المعلومات" active={currentTab === 'forms'} />}
                     {canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_stationery\`) && <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=stationery\`} icon={<PenTool className="w-5 h-5 text-purple-400"/>} label="احتياجات القرطاسية" active={currentTab === 'stationery'} />}
`.trim();
    content = content.replace(regionalMatch[0], `<NavItem theme={theme} href={\`\${divisionConfig.path}?tab=home\`} icon={<Home className="w-5 h-5"/>} label="الرئيسية للشعبة" active={currentTab === 'home'} />\n` + regionalGeneric + '\n');
}


fs.writeFileSync(layoutPath, content, 'utf8');
console.log('Sidebar menus updated in DashboardLayout.tsx');
