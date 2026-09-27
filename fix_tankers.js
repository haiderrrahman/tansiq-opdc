const fs = require('fs');
let content = fs.readFileSync('src/app/departments/tankers/page.tsx', 'utf8');

content = content.replace(/<HomeCard id="unit_cvzk9".*\/>/, `{canViewTab('u_tankers_baghdad') && <HomeCard id="unit_cvzk9" title="وحدة متابعة الحوضيات / بغداد - كركوك - ديالى - واسط" icon={<Truck className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />}`);
content = content.replace(/<HomeCard id="unit_gqmpie".*\/>/, `{canViewTab('u_tankers_middle') && <HomeCard id="unit_gqmpie" title="وحدة متابعة الحوضيات / الفرات الأوسط" icon={<Truck className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />}`);
content = content.replace(/<HomeCard id="unit_196xjr".*\/>/, `{canViewTab('u_tankers_south') && <HomeCard id="unit_196xjr" title="وحدة متابعة الحوضيات / الجنوبية" icon={<Truck className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />}`);
content = content.replace(/<HomeCard id="unit_ommeu8".*\/>/, `{canViewTab('u_tankers_west') && <HomeCard id="unit_ommeu8" title="وحدة متابعة الحوضيات / الغربية" icon={<Truck className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />}`);
content = content.replace(/<HomeCard id="unit_w4eio8".*\/>/, `{canViewTab('u_tankers_archive') && <HomeCard id="unit_w4eio8" title="وحدة إدارة الأرشفة" icon={<Archive className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} bg="bg-slate-500/10" borderC="border-slate-500/30" />}`);

fs.writeFileSync('src/app/departments/tankers/page.tsx', content);
