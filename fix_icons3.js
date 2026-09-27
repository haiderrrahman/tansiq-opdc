const fs = require('fs');

let dlContent = fs.readFileSync('src/components/DashboardLayout.tsx', 'utf8');
const missingDl = ['Flame', 'Wheat', 'Store'];
let dlImportMatch = dlContent.match(/import \{([^}]+)\} from 'lucide-react';/);
if (dlImportMatch) {
    let imports = dlImportMatch[1].split(',').map(s => s.trim());
    missingDl.forEach(imp => { if(!imports.includes(imp)) imports.push(imp); });
    dlContent = dlContent.replace(dlImportMatch[0], `import { ${imports.join(', ')} } from 'lucide-react';`);
    fs.writeFileSync('src/components/DashboardLayout.tsx', dlContent);
}

