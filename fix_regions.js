const fs = require('fs');

function fixPage(file, depotKey, techKey, depotTitle, techTitle) {
    if(!fs.existsSync(file)) return;
    let content = fs.readFileSync(file, 'utf8');
    
    // The `<HomeCard href="#" theme={theme} title="وحدة المستودعات...` needs replacement
    content = content.replace(
        new RegExp(`<HomeCard href="#" theme=\\{theme\\} title="${depotTitle}"[^>]*/>`), 
        `{canViewTab('${depotKey}') && <HomeCard href="#" theme={theme} title="${depotTitle}" icon={<Warehouse className="w-8 h-8 sm:w-12 sm:h-12 text-slate-400"/>} desc="" />}`
    );
    content = content.replace(
        new RegExp(`<HomeCard href="#" theme=\\{theme\\} title="${techTitle}"[^>]*/>`), 
        `{canViewTab('${techKey}') && <HomeCard href="#" theme={theme} title="${techTitle}" icon={<Wrench className="w-8 h-8 sm:w-12 sm:h-12 text-slate-400"/>} desc="" />}`
    );
    
    fs.writeFileSync(file, content);
}

fixPage('src/app/departments/southern/page.tsx', 'u_depots_south', 'u_tech_south', 'وحدة المستودعات والشركات الناقلة الأهلية', 'وحدة المتابعة الفنية لهيأة توزيع المنطقة الجنوبية وفرع واسط');
fixPage('src/app/departments/western/page.tsx', 'u_depots_west', 'u_tech_west', 'وحدة المستودعات والشركات الناقلة الأهلية', 'وحدة المتابعة الفنية لهيأة توزيع المنطقة الغربية وفرعي كركوك وديالى');
fixPage('src/app/departments/middle-euphrates/page.tsx', 'u_depots_middle', 'u_tech_middle', 'وحدة متابعة المستودعات', 'وحدة المتابعة الفنية لهيأة توزيع الفرات الأوسط');

// Central has more units.
let central = fs.readFileSync('src/app/departments/central/page.tsx', 'utf8');
central = central.replace(
    /<HomeCard href="#" theme=\{theme\} title="وحدة المتابعة العامة في مقر الشركة"[^>]*\/>/,
    `{canViewTab('u_tech_hq') && <HomeCard href="#" theme={theme} title="وحدة المتابعة العامة في مقر الشركة" icon={<Building className="w-8 h-8 sm:w-12 sm:h-12 text-slate-400"/>} desc="" />}`
);
central = central.replace(
    /<HomeCard href="#" theme=\{theme\} title="وحدة المتابعة الفنية لهيأة توزيع بغداد"[^>]*\/>/,
    `{canViewTab('u_tech_baghdad') && <HomeCard href="#" theme={theme} title="وحدة المتابعة الفنية لهيأة توزيع بغداد" icon={<Wrench className="w-8 h-8 sm:w-12 sm:h-12 text-slate-400"/>} desc="" />}`
);
central = central.replace(
    /<HomeCard href="#" theme=\{theme\} title="وحدة متابعة محطات الكهرباء"[^>]*\/>/,
    `{canViewTab('u_elec_stations') && <HomeCard href="#" theme={theme} title="وحدة متابعة محطات الكهرباء" icon={<Zap className="w-8 h-8 sm:w-12 sm:h-12 text-slate-400"/>} desc="" />}`
);
central = central.replace(
    /<HomeCard href="#" theme=\{theme\} title="وحدة متابعة المستودعات والشركات الناقلة الأهلية"[^>]*\/>/,
    `{canViewTab('u_depots_private_trans') && <HomeCard href="#" theme={theme} title="وحدة متابعة المستودعات والشركات الناقلة الأهلية" icon={<Warehouse className="w-8 h-8 sm:w-12 sm:h-12 text-slate-400"/>} desc="" />}`
);
central = central.replace(
    /<HomeCard href="#" theme=\{theme\} title="وحدة متابعة نشاط النقل والتكييل"[^>]*\/>/,
    `{canViewTab('u_heavy_trans') && <HomeCard href="#" theme={theme} title="وحدة متابعة نشاط النقل والتكييل" icon={<Truck className="w-8 h-8 sm:w-12 sm:h-12 text-slate-400"/>} desc="" />}`
);
fs.writeFileSync('src/app/departments/central/page.tsx', central);

