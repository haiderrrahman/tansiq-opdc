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

const files = walk('./src');

files.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');
    let original = content;
    
    // Fix layout.tsx specific duplicate
    content = content.replace(/dark:bg-white dark:bg-slate-900/g, 'dark:bg-slate-900');
    content = content.replace(/dark:text-slate-800 dark:text-white/g, 'dark:text-white');
    content = content.replace(/dark:dark:/g, 'dark:');
    
    // Fix #050810
    content = content.replace(/\bbg-\[\#050810\](?!\/)/g, 'bg-slate-50 dark:bg-[#050810]');
    
    // Fix #0f172a
    content = content.replace(/\bbg-\[\#0f172a\](?!\/)/g, 'bg-slate-50 dark:bg-[#0f172a]');
    
    // Fix #0a0f1c
    content = content.replace(/\bbg-\[\#0a0f1c\](?!\/)/g, 'bg-white dark:bg-[#0a0f1c]');
    content = content.replace(/\bbg-\[\#0a0f1c\]\/(\d+)/g, 'bg-white/$1 dark:bg-[#0a0f1c]/$1');
    
    // Fix text-white inside headers/text that are not inside colored backgrounds or manual templates
    // This requires line by line
    let lines = content.split('\n');
    for (let i = 0; i < lines.length; i++) {
        let line = lines[i];
        
        // skip manual templates
        if (line.includes('${theme') || line.includes('print:')) continue;
        
        // skip colored backgrounds
        if (line.match(/bg-(blue|emerald|rose|red|cyan|fuchsia|teal|purple|orange|yellow|amber|green|indigo)-\d+/)) continue;
        
        // fix text-white in text elements
        if (line.includes('text-white')) {
            // only replace if not already part of dark:text-white
            line = line.replace(/(?<!dark:)text-white/g, 'text-slate-800 dark:text-white');
        }
        
        // fix bg-white that is not dark:bg-white
        if (line.includes('bg-white') && !line.includes('bg-white/')) {
            line = line.replace(/(?<!dark:)bg-white(?!\/)/g, 'bg-white dark:bg-slate-900');
            // Clean up if it creates dark:bg-slate-900 dark:bg-slate-900
            line = line.replace(/dark:bg-slate-900 dark:bg-slate-900/g, 'dark:bg-slate-900');
            line = line.replace(/bg-white bg-white/g, 'bg-white');
        }

        lines[i] = line;
    }
    content = lines.join('\n');

    // Clean up duplicate text-slate-800 dark:text-white if created
    content = content.replace(/text-slate-800 dark:text-white text-slate-800 dark:text-white/g, 'text-slate-800 dark:text-white');
    content = content.replace(/text-slate-800 text-slate-800 dark:text-white/g, 'text-slate-800 dark:text-white');

    if (original !== content) {
        fs.writeFileSync(file, content);
        console.log('Deep Fixed', file);
    }
});
