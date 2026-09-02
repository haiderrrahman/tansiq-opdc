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
        } else if (file.endsWith('.tsx')) {
            results.push(file);
        }
    });
    return results;
}

const files = walk('./src');
let issues = [];

files.forEach(file => {
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split('\n');
    lines.forEach((line, i) => {
        if (line.includes('className=') && !line.includes('${theme') && !line.includes('theme ==')) {
            if (line.match(/(bg-slate-800|bg-slate-900|text-white)/)) {
                issues.push(`${file}:${i+1}: ${line.trim()}`);
            }
        }
    });
});

fs.writeFileSync('ui_issues.txt', issues.join('\n'));
console.log('Found', issues.length, 'issues');
