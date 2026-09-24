const fs = require('fs');
const path = require('path');
const p = path.join(__dirname, '../src/app/departments/department-followup/page.tsx');
let content = fs.readFileSync(p, 'utf8');

// Replace standard export default function with a wrapper
content = content.replace("export default function DepartmentFollowupPage() {", "function DepartmentFollowupContent() {");
content = content.replace(/import React, \{ useEffect, useState \} from 'react';/, "import React, { Suspense, useEffect, useState } from 'react';");

content += `\n\nexport default function DepartmentFollowupPage() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-[#050810]"><div className="w-10 h-10 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" /></div>}>
      <DepartmentFollowupContent />
    </Suspense>
  );
}\n`;

fs.writeFileSync(p, content);
console.log('Fixed suspense boundary');
