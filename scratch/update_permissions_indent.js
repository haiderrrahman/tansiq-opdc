const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '../src/app/users/page.tsx');
let content = fs.readFileSync(filePath, 'utf8');

const indentedKeys = [
    'southern_admin', 'southern_products', 'southern_factories', 'southern_stations',
    'middle_euphrates_admin', 'middle_euphrates_products', 'middle_euphrates_factories', 'middle_euphrates_stations',
    'central_admin', 'central_products', 'central_factories', 'central_stations', 'admin_inquiries',
    'western_admin', 'western_products', 'western_factories', 'western_stations',
];

indentedKeys.forEach(key => {
    const regex = new RegExp(`({ key: '${key}',.*?) }`, 'g');
    content = content.replace(regex, `$1, indent: true }`);
});

content = content.replace(
    `className="flex items-center justify-between gap-2 bg-white dark:bg-slate-800/80 rounded-xl p-3 border border-slate-200 dark:border-slate-700"`,
    `className={\`flex items-center justify-between gap-2 bg-white dark:bg-slate-800/80 rounded-xl p-3 border border-slate-200 dark:border-slate-700 \${(p as any).indent ? 'mr-4 sm:mr-8 border-r-4 border-r-indigo-500/50 bg-slate-50/50 dark:bg-slate-900/50' : ''}\`}`
);

fs.writeFileSync(filePath, content);
console.log('Done!');
