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
let issues = [];

files.forEach(file => {
    let content = fs.readFileSync(file, 'utf8');
    let lines = content.split('\n');
    
    for (let i = 0; i < lines.length; i++) {
        let line = lines[i];
        
        // Skip SVG paths and comments
        if (line.trim().startsWith('//') || line.includes('d="M')) continue;

        let hasIssue = false;
        let reasons = [];

        // Check for duplicates
        if (line.match(/dark:dark:/) || line.match(/bg-white dark:bg-white/) || line.match(/dark:bg-slate-\d+ dark:bg-slate-\d+/)) {
            hasIssue = true;
            reasons.push('Duplicate dark classes');
        }

        // Check for hardcoded hex colors that aren't inside arbitrary values properly or might be missed
        const hexMatch = line.match(/(bg|text|border)-\[#([0-9a-fA-F]{3,6})\]/g);
        if (hexMatch) {
            // If it has a hex color but doesn't have a dark: counterpart, it's suspicious
            if (!line.includes('dark:bg-') && !line.includes('dark:text-') && !line.includes('dark:border-')) {
                hasIssue = true;
                reasons.push(`Hardcoded hex without dark mode: ${hexMatch.join(', ')}`);
            }
        }

        // Check for bg-white without dark mode equivalent (but ignore print: classes)
        if (line.includes('bg-white') && !line.includes('dark:bg-') && !line.includes('print:bg-white') && line.includes('className=')) {
            hasIssue = true;
            reasons.push('bg-white without dark equivalent');
        }

        // Check for text-white without dark mode equivalent AND it has no colored bg (like bg-blue, bg-emerald, etc)
        if (line.includes('text-white') && !line.includes('dark:text-') && line.includes('className=')) {
            if (!line.match(/bg-(blue|emerald|red|rose|cyan|indigo|fuchsia|teal|orange|amber|purple|green|yellow)-\d+/)) {
                hasIssue = true;
                reasons.push('text-white without dark equivalent on a non-colored background');
            }
        }
        
        // Check for text-slate-800 dark:text-slate-800 duplicate 
        if (line.includes('text-slate-800 dark:text-slate-800')) {
             hasIssue = true;
             reasons.push('duplicate text-slate-800 dark:text-slate-800');
        }

        if (hasIssue) {
            issues.push({
                file: file,
                line: i + 1,
                reasons: reasons.join(' | '),
                content: line.trim().substring(0, 100) + (line.trim().length > 100 ? '...' : '')
            });
        }
    }
});

let report = '# UI Audit Findings\n\n';
issues.forEach(issue => {
    report += `- **${issue.file}:${issue.line}** (${issue.reasons})\n  \`${issue.content}\`\n`;
});

fs.writeFileSync('ui_deep_audit.md', report);
console.log(`Found ${issues.length} potential issues. Report written to ui_deep_audit.md`);
