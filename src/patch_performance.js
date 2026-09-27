const fs = require('fs');
const file = '/Users/haiderrahman/Work/antigravity/نظام-قسم-التنسيق-والمتابعة-المركزي/src/app/departments/performance/page.tsx';
let content = fs.readFileSync(file, 'utf8');

// 1. Add ArchivesTab import
if (!content.includes('import ArchivesTab')) {
    content = content.replace(
        "import CommitteesManager from '@/components/CommitteesManager';",
        "import CommitteesManager from '@/components/CommitteesManager';\nimport ArchivesTab from '@/app/departments/logistics/components/ArchivesTab';"
    );
}

// 2. Replace activeTab === 'home' block
const homeBlockStart = content.indexOf("{activeTab === 'home' && (");
const homeBlockEnd = content.indexOf("        {activeTab === 'org_chart' && (", homeBlockStart);
if (homeBlockStart !== -1 && homeBlockEnd !== -1) {
    const newHomeBlock = `{activeTab === 'home' && (
          <div className="space-y-6">
            <h3 className="text-xl font-black mb-4 border-b pb-2 text-slate-800 dark:text-white border-slate-200 dark:border-slate-700">وحدات الشعبة</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <HomeCard href="/departments/performance?tab=org_chart" icon={<Network className="w-10 h-10 text-violet-400"/>} title="هيكلية القسم" desc="مخطط هيكلية قسم التنسيق والمتابعة المركزي والشعب والوحدات." />
              <HomeCard href="/departments/performance?tab=staff_directory" icon={<Table2 className="w-10 h-10 text-orange-400"/>} title="جدول ملاك ومنتسبي القسم" desc="جدول بأسماء جميع منتسبي قسم التنسيق والمتابعة المركزي وعناوينهم." />
              <HomeCard href="/departments/performance?tab=spss" icon={<BarChart3 className="w-10 h-10 text-cyan-400"/>} title="ملف SPSS" desc="إدخال متغيرات ونتائج إحصائية قابلة للتصدير CSV واستيرادها في SPSS." />
              <HomeCard href="/departments/performance?tab=quality" icon={<ClipboardCheck className="w-10 h-10 text-emerald-400"/>} title="تقييم الأداء والجودة" desc="مؤشرات، أهداف، تحقق، وزن، درجة وتقييم نوعي." />
              <HomeCard href="/departments/performance?tab=committees" icon={<Users className="w-10 h-10 text-teal-400"/>} title="الموقف الشهري للجان" desc="متابعة وتحديث مواقف اللجان وتقاريرها الدورية." />
              <div className="p-5 rounded-2xl bg-white/50 dark:bg-[#0a0f1c]/50 border border-slate-200/50 dark:border-slate-700/50"><p className="text-slate-500 dark:text-slate-400 font-bold text-sm">معدل الجودة العام</p><p className="text-5xl font-black text-yellow-500 dark:text-yellow-400 mt-4">{avgQuality}%</p><p className="mt-2 text-sm font-bold text-slate-600 dark:text-slate-300">{scoreLevel(avgQuality)}</p></div>
            </div>

            <h3 className="text-xl font-black mb-4 border-b pb-2 mt-8 text-slate-800 dark:text-white border-slate-200 dark:border-slate-700">ملف الموظف</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {(canViewTab('performance_archive') || canViewTab('performance_incoming_mail') || canViewTab('performance_outgoing_mail')) && <HomeCard href="/departments/performance?tab=archive" icon={<Archive className="w-10 h-10 text-emerald-400"/>} title="البريد الوارد والصادر" desc="إدارة البريد المحول والأرشفة المحلية" />}
              {(canViewTab('performance_stationery') || canViewTab('performance_forms') || canViewTab('performance_instructions_circulars')) && <HomeCard href="/departments/performance?tab=services" title="ملف الموظف" desc="طلبات، تعاميم، ومعلومات" icon={<Briefcase className="w-10 h-10 text-orange-400"/>} />}
              {canViewTab('performance_stationery') && <HomeCard href="/departments/performance?tab=stationery" icon={<PenTool className="w-10 h-10 text-purple-400"/>} title="احتياجات الشعبة" desc="قرطاسية وأثاث وحاسبات" />}
            </div>
          </div>
        )}
`;
    content = content.substring(0, homeBlockStart) + newHomeBlock + content.substring(homeBlockEnd);
}

// 3. Add archive tab rendering
const incomingMailPos = content.indexOf("{activeTab === 'incoming_mail' && canViewTab('performance_incoming_mail') && (");
if (incomingMailPos !== -1 && !content.includes("activeTab === 'archive' && (")) {
    const archiveCode = `
        {activeTab === 'archive' && (
           <div className="rounded-3xl p-4 sm:p-6 shadow-xl border bg-white border-slate-200 dark:bg-[#0a0f1c]/40 dark:border-slate-700/50 animate-in fade-in duration-300">
               <ArchivesTab dbUser={profile} theme={theme} departmentName="وحدة تقييم الأداء" />
           </div>
        )}

        `;
    content = content.substring(0, incomingMailPos) + archiveCode + content.substring(incomingMailPos);
}

fs.writeFileSync(file, content, 'utf8');
