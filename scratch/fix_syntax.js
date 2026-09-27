const fs = require('fs');
const glob = require('glob');
const path = require('path');

const srcDir = path.join(__dirname, '../src/app/departments');
const files = glob.sync(`${srcDir}/*/page.tsx`);

for (const file of files) {
    if (file.includes('admin') || file.includes('logistics')) continue;

    let content = fs.readFileSync(file, 'utf8');
    
    // Remove lingering />\} from regex mismatch
    content = content.replace(/^[ \t]*\/>\}[ \t]*\n/gm, '');

    fs.writeFileSync(file, content, 'utf8');
    console.log(`Fixed syntax in ${file}`);
}

// Fix admin/page.tsx
const adminPath = path.join(srcDir, 'admin/page.tsx');
if (fs.existsSync(adminPath)) {
    let content = fs.readFileSync(adminPath, 'utf8');
    content = content.replace(/^[ \t]*bg="bg-purple-500\/20" borderC="border-purple-500\/50" \/>\n[ \t]*\)\}\n/gm, '');
    fs.writeFileSync(adminPath, content, 'utf8');
    console.log('Fixed syntax in admin/page.tsx');
}
