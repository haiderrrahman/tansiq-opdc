const fs = require('fs');
const glob = require('glob');
const path = require('path');

const srcDir = path.join(__dirname, '../src/app/departments');
const files = glob.sync(`${srcDir}/*/page.tsx`);

for (const file of files) {
    if (file.includes('admin') || file.includes('logistics') || file.includes('private-transport') || file.includes('tankers') || file.includes('department-followup')) continue;

    let content = fs.readFileSync(file, 'utf8');
    
    // Find lines that have tab=services and remove the second occurrence
    const lines = content.split('\n');
    let servicesCount = 0;
    let stationeryCount = 0;
    
    const newLines = [];
    for (const line of lines) {
        if (line.includes('tab=services')) {
            servicesCount++;
            if (servicesCount > 1) {
                console.log('Removed duplicate services from', file);
                continue; // Skip the duplicate
            }
        }
        if (line.includes('tab=stationery')) {
            stationeryCount++;
            if (stationeryCount > 1) {
                console.log('Removed duplicate stationery from', file);
                continue; // Skip the duplicate
            }
        }
        newLines.push(line);
    }

    fs.writeFileSync(file, newLines.join('\n'), 'utf8');
}
