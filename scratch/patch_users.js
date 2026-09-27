const fs = require('fs');
const path = require('path');

const filePath = path.join('src', 'app', 'users', 'page.tsx');
let content = fs.readFileSync(filePath, 'utf8');

if (!content.includes('Briefcase')) {
    content = content.replace(/import \{([^}]+)\} from 'lucide-react';/, "import { Briefcase, $1 } from 'lucide-react';");
}

const depts = [
    { prefix: 'admin', title: 'شعبة الإدارة والحاسبة' },
    { prefix: 'logistics', title: 'الشعبة اللوجستية' },
    { prefix: 'southern', title: 'أقسام المتابعة (الجنوبية وواسط)' },
    { prefix: 'middle_euphrates', title: 'أقسام المتابعة (الفرات الأوسط)' },
    { prefix: 'central', title: 'أقسام المتابعة (المركزية)' },
    { prefix: 'western', title: 'أقسام المتابعة (الغربية)' },
    { prefix: 'tankers', title: 'شعبة متابعة الحوضيات' },
    { prefix: 'private_transport', title: 'شعبة متابعة النقل الأهلي' },
    { prefix: 'performance', title: 'وحدة الجودة وتقييم الأداء المؤسسي' }
];

for (const dept of depts) {
    const instRegex = new RegExp(`\\{\\s*key:\\s*'${dept.prefix}_instructions_circulars',[^\\}]+\\},?\\s*`);
    const formRegex = new RegExp(`\\{\\s*key:\\s*'${dept.prefix}_forms',[^\\}]+\\},?\\s*`);
    const statRegex = new RegExp(`\\{\\s*key:\\s*'${dept.prefix}_stationery',[^\\}]+\\},?\\s*`);

    const mInst = content.match(instRegex);
    const mForm = content.match(formRegex);
    const mStat = content.match(statRegex);

    if (mInst && mForm && mStat) {
        let replacement = `{ key: '${dept.prefix}_services_header', label: 'الخدمات والعمليات', shortLabel: 'الخدمات', indent: 1, isHeader: true },\n      `;
        replacement += mInst[0].replace(/indent:\s*1/, 'indent: 2');
        replacement += mForm[0].replace(/indent:\s*1/, 'indent: 2');
        replacement += mStat[0].replace(/indent:\s*1/, 'indent: 2');

        content = content.replace(mInst[0], '');
        content = content.replace(mForm[0], '');
        content = content.replace(mStat[0], replacement);
    }
}

const renderRegex = /\{group\.permissions\.map\(p => \([\s\S]*?<div key=\{p\.key\} className=\{`flex items-center justify-between gap-2 p-2 rounded-xl bg-white/;
const renderReplacement = `{group.permissions.map(p => (p as any).isHeader ? (
                          <div key={p.key} className={\`mt-2 mb-1 p-2 rounded-xl bg-slate-100/50 dark:bg-slate-800/50 border border-slate-200/50 dark:border-slate-700/50 flex items-center gap-2 \${(p as any).indent === 1 ? 'mr-3' : ''}\`}>
                            <Briefcase className="w-4 h-4 text-orange-500" />
                            <span className="text-xs font-black text-slate-700 dark:text-slate-300">{p.shortLabel}</span>
                          </div>
                        ) : (
                          <div key={p.key} className={\`flex items-center justify-between gap-2 p-2 rounded-xl bg-white`;
content = content.replace(renderRegex, renderReplacement);

fs.writeFileSync(filePath, content);
