const fs = require('fs');
const path = require('path');
const p = path.join(__dirname, '../src/app/users/page.tsx');
let content = fs.readFileSync(p, 'utf8');

// Replace indent: true with indent: 2, and add indent: 1 to others (except the top level)
// We need to be careful with string replacements.

function transformGroup(groupStr) {
  // It's a rough regex approach or we can just parse it if we can.
  // Actually, I'll write a simple regex replacer.
  return groupStr.replace(/\{([^}]+)\}/g, (match, inner) => {
    if (inner.includes("'الرئيسية") || inner.includes("'الموقف الكلي للشعب'")) {
       return match; // level 0
    }
    if (inner.includes("indent: true")) {
       return match.replace("indent: true", "indent: 2");
    }
    // else, add indent: 1
    return `{${inner}, indent: 1 }`;
  });
}

// Just search for the PERMISSION_GROUPS array and do a regex replace
const start = content.indexOf('const PERMISSION_GROUPS = [');
const end = content.indexOf('];\n', start) + 2;

let groupsStr = content.substring(start, end);
groupsStr = groupsStr.replace(/\{ key: '[^]+? \}/g, (match) => {
  if (match.includes("'الرئيسية") || match.includes("'الموقف الكلي للشعب'")) {
     return match; // level 0
  }
  if (match.includes("indent: true")) {
     return match.replace("indent: true", "indent: 2");
  }
  // add indent: 1
  return match.replace(" }", ", indent: 1 }");
});

// Fix some formatting issues if any
groupsStr = groupsStr.replace(/, indent: 1, indent: 1/g, ", indent: 1");

let newContent = content.substring(0, start) + groupsStr + content.substring(end);

// Also change the rendering loop to use flex-col and padding based on indent
newContent = newContent.replace(
  '<div className="grid grid-cols-1 sm:grid-cols-2 gap-2">',
  '<div className="flex flex-col gap-2">'
);

// Replace the indent styling
newContent = newContent.replace(
  /\$\{\(p as any\)\.indent \? 'mr-4 sm:mr-8 border-r-4 border-r-indigo-500\/50 bg-slate-50\/50 dark:bg-slate-900\/50' : ''\}/g,
  "${(p as any).indent === 1 ? 'mr-4 sm:mr-6 border-r-4 border-r-indigo-500/50 bg-slate-50/50 dark:bg-slate-900/50' : (p as any).indent === 2 ? 'mr-8 sm:mr-12 border-r-4 border-r-teal-500/50 bg-slate-100/50 dark:bg-slate-950/50' : ''}"
);

fs.writeFileSync(p, newContent);
console.log("Updated PERMISSION_GROUPS and rendering in users/page.tsx");
