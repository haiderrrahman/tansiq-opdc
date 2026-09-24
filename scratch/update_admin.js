const fs = require('fs');
const path = require('path');
const p = path.join(__dirname, '../src/app/departments/admin/page.tsx');
let content = fs.readFileSync(p, 'utf8');

// Remove import
content = content.replace("import MailTrackingTab from './components/MailTrackingTab';", "");

// Remove icon
const iconRegex = /\{\s*canTrackMail\s*&&\s*\(\s*<HomeCard id="mail_tracking" title="متابعة إنجاز البريد"[\s\S]*?\)\s*\}/;
content = content.replace(iconRegex, "");

// Remove tab rendering
const tabRegex = /\{\s*activeTab === 'mail_tracking'\s*&&\s*canTrackMail\s*&&\s*\(\s*<div className="space-y-6 animate-in fade-in duration-300">\s*<MailTrackingTab mail=\{mail\} \/>\s*<\/div>\s*\)\s*\}/;
content = content.replace(tabRegex, "");

fs.writeFileSync(p, content);
console.log('updated admin/page.tsx');
