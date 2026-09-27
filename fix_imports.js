const fs = require('fs');

// Fix users/page.tsx
let usersContent = fs.readFileSync('src/app/users/page.tsx', 'utf8');
const missingUsers = ['FileSpreadsheet', 'ClipboardCheck'];
let usersImportMatch = usersContent.match(/import \{([^}]+)\} from 'lucide-react';/);
if (usersImportMatch) {
    let imports = usersImportMatch[1].split(',').map(s => s.trim());
    missingUsers.forEach(imp => { if(!imports.includes(imp)) imports.push(imp); });
    usersContent = usersContent.replace(usersImportMatch[0], `import { ${imports.join(', ')} } from 'lucide-react';`);
    fs.writeFileSync('src/app/users/page.tsx', usersContent);
}

// Fix DashboardLayout.tsx
let dlContent = fs.readFileSync('src/components/DashboardLayout.tsx', 'utf8');
const missingDl = ['Layers', 'FileSpreadsheet', 'Clock', 'Globe', 'TrendingUp', 'ClipboardCheck', 'FileSignature', 'Menu', 'ArrowRight', 'RefreshCcw', 'Sun', 'Moon', 'Bell', 'UserCircle', 'LogOut', 'Megaphone', 'Download', 'UploadCloud'];
let dlImportMatch = dlContent.match(/import \{([^}]+)\} from 'lucide-react';/);
if (dlImportMatch) {
    let imports = dlImportMatch[1].split(',').map(s => s.trim());
    missingDl.forEach(imp => { if(!imports.includes(imp)) imports.push(imp); });
    dlContent = dlContent.replace(dlImportMatch[0], `import { ${imports.join(', ')} } from 'lucide-react';`);
    fs.writeFileSync('src/components/DashboardLayout.tsx', dlContent);
}

