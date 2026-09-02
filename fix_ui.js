const fs = require('fs');

function walk(dir) {
    let results = [];
    const list = fs.readdirSync(dir);
    list.forEach(function(file) {
        file = dir + '/' + file;
        const stat = fs.statSync(file);
        if (stat && stat.isDirectory()) { 
            results = results.concat(walk(file));
        } else if (file.endsWith('.tsx')) {
            results.push(file);
        }
    });
    return results;
}

const files = walk('./src');

files.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');
    
    // Split into lines to safely avoid replacing inside ${theme === 'dark' ? ... : ...}
    let lines = content.split('\n');
    let modified = false;

    for (let i = 0; i < lines.length; i++) {
        let line = lines[i];
        
        // Skip lines that explicitly handle theme
        if (line.includes('${theme') || line.includes('theme ===')) {
            continue;
        }

        if (line.includes('className=')) {
            // regex to find className="..."
            // We'll replace specific tokens inside the className string
            
            let newLine = line;
            
            // bg replacements
            newLine = newLine.replace(/\bbg-slate-900\b(?!\/)/g, 'bg-white dark:bg-slate-900');
            newLine = newLine.replace(/\bbg-slate-900\/(\d+)\b/g, 'bg-white/$1 dark:bg-slate-900/$1');

            newLine = newLine.replace(/\bbg-slate-800\b(?!\/)/g, 'bg-slate-50 dark:bg-slate-800');
            newLine = newLine.replace(/\bbg-slate-800\/(\d+)\b/g, 'bg-slate-50/$1 dark:bg-slate-800/$1');
            
            newLine = newLine.replace(/\bbg-\[\#0a0f1c\]\b(?!\/)/g, 'bg-white dark:bg-[#0a0f1c]');
            newLine = newLine.replace(/\bbg-\[\#0a0f1c\]\/(\d+)\b/g, 'bg-white/$1 dark:bg-[#0a0f1c]/$1');
            
            newLine = newLine.replace(/\bbg-\[\#0f172a\]\b(?!\/)/g, 'bg-slate-50 dark:bg-[#0f172a]');

            // border replacements
            newLine = newLine.replace(/\bborder-slate-700\b(?!\/)/g, 'border-slate-200 dark:border-slate-700');
            newLine = newLine.replace(/\bborder-slate-700\/(\d+)\b/g, 'border-slate-200/$1 dark:border-slate-700/$1');

            newLine = newLine.replace(/\bborder-slate-600\b(?!\/)/g, 'border-slate-300 dark:border-slate-600');
            newLine = newLine.replace(/\bborder-slate-600\/(\d+)\b/g, 'border-slate-300/$1 dark:border-slate-600/$1');

            // text replacements (only if it has dark bg to avoid messing buttons)
            if (newLine.match(/dark:bg-/) || newLine.match(/bg-white/)) {
                newLine = newLine.replace(/\btext-white\b/g, 'text-slate-800 dark:text-white');
                newLine = newLine.replace(/\btext-slate-200\b/g, 'text-slate-700 dark:text-slate-200');
                newLine = newLine.replace(/\btext-slate-300\b/g, 'text-slate-600 dark:text-slate-300');
                newLine = newLine.replace(/\btext-slate-400\b/g, 'text-slate-500 dark:text-slate-400');
            }

            if (line !== newLine) {
                lines[i] = newLine;
                modified = true;
            }
        }
    }

    if (modified) {
        fs.writeFileSync(file, lines.join('\n'));
        console.log('Fixed', file);
    }
});
