const fs = require('fs');

function fixJusts(file, fixes) {
    let lines = fs.readFileSync(file, 'utf8').split('\n');
    for (let fix of fixes) {
        if (lines[fix.line - 1].endsWith('just')) {
            lines[fix.line - 1] = lines[fix.line - 1].slice(0, -4) + fix.replace;
        } else if (lines[fix.line - 1].includes('just')) {
            lines[fix.line - 1] = lines[fix.line - 1].replace('just', fix.replace);
        }
    }
    fs.writeFileSync(file, lines.join('\n'));
}

fixJusts('src/app/departments/southern/page.tsx', [
  { line: 53, replace: 'justify-center border shadow-sm ${theme === "dark" ? "bg-cyan-500/20 border-cyan-500/50" : "bg-cyan-50 border-cyan-200"}`}>\n<Droplet className={`w-7 h-7 transition-colors ${theme === "dark" ? "text-cyan-400 drop-shadow-[0_0_10px_rgba(6,182,212,0.5)]" : "text-cyan-600"}`} />\n</div>' },
  { line: 66, replace: 'justify-center items-stretch min-h-[40vh]">' }
]);

fixJusts('src/app/departments/western/page.tsx', [
  { line: 53, replace: 'justify-center border shadow-sm ${theme === "dark" ? "bg-cyan-500/20 border-cyan-500/50" : "bg-cyan-50 border-cyan-200"}`}>\n<Droplet className={`w-7 h-7 transition-colors ${theme === "dark" ? "text-cyan-400 drop-shadow-[0_0_10px_rgba(6,182,212,0.5)]" : "text-cyan-600"}`} />\n</div>' },
  { line: 66, replace: 'justify-center items-stretch min-h-[40vh]">' }
]);

fixJusts('src/app/departments/southern/components/SharedReportViewer.tsx', [
  { line: 243, replace: 'justify-between gap-4">' },
  { line: 263, replace: 'justify-center gap-2">' },
  { line: 266, replace: 'justify-center p-4">' },
]);

fixJusts('src/app/departments/private-transport/page.tsx', [
  { line: 117, replace: 'justify-center gap-2 hover:bg-purple-500"><Plus className="w-4 h-4"/> إضافة عقد</button>' },
  { line: 123, replace: 'justify-center gap-2 hover:bg-amber-500"><Plus className="w-4 h-4"/> إضافة شركة</button>' },
  { line: 132, replace: 'justify-center gap-2 hover:bg-cyan-500"><Plus className="w-4 h-4"/> إضافة سائق</button>' },
  { line: 141, replace: 'justify-center gap-2 hover:bg-emerald-500"><Plus className="w-4 h-4"/> تسجيل اعتمادية</button>' },
]);

fixJusts('src/app/departments/reports/page.tsx', [
  { line: 119, replace: 'justify-between items-center gap-4 bg-[#0a0f1c]/40 p-5 rounded-2xl border border-slate-700/50 mb-6">' },
  { line: 121, replace: 'justify-center">' },
  { line: 211, replace: 'justify-between items-start gap-4">' },
  { line: 240, replace: 'justify-center gap-1 ${bColor}`}>{rec.state}</span>' },
  { line: 262, replace: 'justify-center p-4 bg-black/80 backdrop-blur-sm">' },
  { line: 264, replace: 'justify-between items-center">' },
  { line: 300, replace: 'justify-end gap-3 mt-6">' },
  { line: 317, replace: 'justify-between gap-4 ${theme === "dark" ? "bg-slate-800/40 border-slate-700 hover:border-cyan-500/50 hover:bg-slate-800/60" : "bg-white border-slate-200 hover:border-cyan-300 hover:shadow-lg"} transition-all cursor-pointer`}>' },
]);

fixJusts('src/app/departments/tankers/page.tsx', [
  { line: 87, replace: 'justify-center">' },
  { line: 96, replace: 'justify-center">' },
  { line: 106, replace: 'justify-center gap-1"><AlertCircle className="w-3 h-3"/> متأخر</span>' },
  { line: 125, replace: 'justify-between items-center">' },
  { line: 132, replace: 'justify-center">' },
  { line: 137, replace: 'ify-end" : "justify-start"} mb-4`}>' },
  { line: 152, replace: 'justify-center gap-2"><Send className="w-4 h-4"/> إرسال</button>' },
  { line: 160, replace: 'justify-between items-center mb-6">' },
  { line: 177, replace: 'justify-end gap-2 mt-4">' },
  { line: 193, replace: 'justify-center bg-black/60 backdrop-blur-sm p-4">' },
  { line: 195, replace: 'justify-between items-center">' },
  { line: 206, replace: 'justify-end gap-3 mt-6">' },
  { line: 230, replace: 'justify-center gap-1`}>{status}</span>' },
]);

fixJusts('src/app/page.tsx', [
  { line: 108, replace: 'justify-center p-4 bg-black/60 backdrop-blur-sm">' },
  { line: 111, replace: 'justify-center bg-emerald-500/20 border border-emerald-500/50 shadow-[0_0_30px_rgba(16,185,129,0.3)]`}>' },
]);

fixJusts('src/app/users/page.tsx', [
  { line: 207, replace: 'justify-center border shadow-sm ${theme === "dark" ? "bg-rose-500/20 border-rose-500/50" : "bg-rose-50 border-rose-200"}`}>\n<Users className={`w-7 h-7 transition-colors ${theme === "dark" ? "text-rose-400" : "text-rose-600"}`} />\n</div>' },
  { line: 218, replace: 'justify-between items-center gap-4 bg-slate-800/60 p-4 rounded-2xl border border-slate-700 shadow-lg no-print">' },
  { line: 245, replace: 'justify-center gap-1 ${u.isActive ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : "bg-rose-500/20 text-rose-400 border-rose-500/30"}`}>{u.isActive ? "نشط" : "معطل"}</span>' },
  { line: 250, replace: 'justify-center gap-3">' },
  { line: 276, replace: 'justify-center bg-black/60 backdrop-blur-sm p-4">' },
  { line: 278, replace: 'justify-between items-center border-slate-700 bg-slate-900`}>' },
  { line: 364, replace: 'justify-center bg-black/60 backdrop-blur-sm p-4">' },
  { line: 366, replace: 'justify-between border-slate-700 bg-slate-900`}>' },
  { line: 402, replace: 'justify-center bg-black/60 backdrop-blur-sm p-4">' },
  { line: 404, replace: 'justify-between border-slate-700 bg-slate-900`}>' },
]);

fixJusts('src/components/CommitteesManager.tsx', [
  { line: 182, replace: 'justify-center gap-2"><Send className="w-4 h-4"/> حفظ التحديث</button>' },
  { line: 194, replace: 'justify-between items-center gap-4 bg-[#0a0f1c]/40 p-4 rounded-2xl border border-slate-700/50 mb-6">' },
  { line: 246, replace: 'justify-center gap-1 ${getEffectiveStatusObj(c).color}`}>{getEffectiveStatusObj(c).text}</span>' },
  { line: 254, replace: 'justify-center gap-2">' },
  { line: 272, replace: 'justify-center bg-black/60 backdrop-blur-sm p-4">' },
  { line: 274, replace: 'justify-between items-center">' },
  { line: 340, replace: 'justify-end gap-3 mt-6">' },
  { line: 351, replace: 'justify-center bg-black/60 backdrop-blur-sm p-4">' },
  { line: 353, replace: 'justify-between items-center">' },
  { line: 397, replace: 'justify-end gap-3 mt-6">' },
]);

console.log('Fixed all syntax errors.');
