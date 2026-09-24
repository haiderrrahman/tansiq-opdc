const fs = require('fs');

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

const files = walk('./src/app/departments');

files.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');
    
    // We want to make HomeCard more compact on mobile because it's now in 2 columns.
    // Original string often contains: `p-6 rounded-[2.5rem]` or similar.
    let changed = false;

    // Pattern 1: p-6 rounded-[2.5rem] -> p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem]
    if (content.includes('p-6 rounded-[2.5rem]')) {
        content = content.replace(/p-6 rounded-\[2\.5rem\]/g, 'p-4 sm:p-6 rounded-[1.5rem] sm:rounded-[2.5rem]');
        changed = true;
    }
    
    // Pattern 2: p-4 rounded-3xl -> p-3 sm:p-4 rounded-2xl sm:rounded-3xl
    if (content.includes('p-4 rounded-3xl')) {
        content = content.replace(/p-4 rounded-3xl/g, 'p-3 sm:p-4 rounded-2xl sm:rounded-3xl');
        changed = true;
    }
    
    // Pattern 3: text-lg -> text-sm sm:text-lg (only for the title)
    // usually: text-lg font-black
    if (content.includes('text-lg font-black')) {
        content = content.replace(/text-lg font-black/g, 'text-sm sm:text-lg font-black');
        changed = true;
    }
    
    // Pattern 4: w-12 h-12 -> w-8 h-8 sm:w-12 sm:h-12
    if (content.includes('w-12 h-12')) {
        content = content.replace(/w-12 h-12/g, 'w-8 h-8 sm:w-12 sm:h-12');
        changed = true;
    }
    
    // Also update gap in the grid if it's too large. gap-6 -> gap-3 sm:gap-6
    if (content.includes('gap-6 justify-center')) {
        content = content.replace(/gap-6 justify-center/g, 'gap-3 sm:gap-6 justify-center');
        changed = true;
    }

    if (changed) {
        fs.writeFileSync(file, content, 'utf8');
        console.log(`Updated ${file}`);
    }
});
