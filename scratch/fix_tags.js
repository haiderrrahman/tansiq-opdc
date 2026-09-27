const fs = require('fs');
const glob = require('glob');
const path = require('path');

const srcDir = path.join(__dirname, '../src/app/departments');
const files = glob.sync(`${srcDir}/*/page.tsx`);

for (const file of files) {
    if (file.includes('admin') || file.includes('logistics')) continue; // those were fixed manually or worked

    let content = fs.readFileSync(file, 'utf8');
    
    // Find the broken lines:
    // icon={<Briefcase className="w-8 h-8 sm:w-12 sm:h-12 text-orange-400"/>}
    // \n
    // {canViewTab
    
    // Replace the truncated end with the correct end
    content = content.replace(/icon=\{<Briefcase className="w-8 h-8 sm:w-12 sm:h-12 text-orange-400"\/>\}\n/g, 'icon={<Briefcase className="w-8 h-8 sm:w-12 sm:h-12 text-orange-400"/>} />}\n');

    fs.writeFileSync(file, content, 'utf8');
    console.log(`Fixed ${file}`);
}
