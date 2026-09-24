const fs = require('fs');
const path = require('path');

function walk(dir) {
    let results = [];
    const list = fs.readdirSync(dir);
    list.forEach(function(file) {
        file = dir + '/' + file;
        const stat = fs.statSync(file);
        if (stat && stat.isDirectory()) { 
            results = results.concat(walk(file));
        } else if (file.endsWith('.tsx') || file.endsWith('.ts')) {
            results.push(file);
        }
    });
    return results;
}

const files = walk('./src');
let changedFiles = 0;

files.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');
    
    // We want to replace grid-cols-1 with grid-cols-2 in places where it defines a grid of cards.
    // A good heuristic is to look for grid grid-cols-1 (sm|md|lg|xl):grid-cols-*
    // Let's just do a global replace for all `grid-cols-1` to `grid-cols-2` when it comes to layout grids.
    // To be safe, we replace `grid-cols-1` with `grid-cols-2` if it's followed by responsive grid classes.
    let updated = content.replace(/grid-cols-1 (sm|md|lg|xl):grid-cols-/g, 'grid-cols-2 $1:grid-cols-');
    
    // Special cases:
    // Sometimes it's written as `grid-cols-1 gap-...`
    // Let's refine the regex:
    // grid-cols-1 followed by space and another class.
    updated = updated.replace(/grid-cols-1 /g, 'grid-cols-2 ');
    updated = updated.replace(/grid-cols-1"/g, 'grid-cols-2"');
    updated = updated.replace(/grid-cols-1'/g, "grid-cols-2'");
    updated = updated.replace(/grid-cols-1`/g, "grid-cols-2`");

    if (updated !== content) {
        fs.writeFileSync(file, updated, 'utf8');
        console.log(`Updated ${file}`);
        changedFiles++;
    }
});
console.log(`Total files updated: ${changedFiles}`);
