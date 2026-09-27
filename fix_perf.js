const fs = require('fs');
let content = fs.readFileSync('src/components/DashboardLayout.tsx', 'utf8');

let perfBlock = `{isPerformance && (
                 <>
                    <div className={\`mb-4 px-2 flex items-center gap-2 border-b pb-2 text-yellow-700 border-slate-200 dark:text-yellow-400 dark:border-slate-800\`}><TrendingUp className="w-5 h-5" /><h3 className="font-black text-sm whitespace-nowrap">وحدة الجودة وتقييم الأداء المؤسسي</h3></div>
                    <NavItem theme={theme} href="/departments/performance?tab=home" icon={<Home className="w-5 h-5"/>} label="الرئيسية" active={currentTab === 'home'} />
                    {canView('performance_incoming_mail') && <NavItem theme={theme} href="/departments/performance?tab=incoming_mail" icon={<Mail className="w-5 h-5 text-rose-400"/>} label="البريد الوارد" active={currentTab === 'incoming_mail'} />}
                    {canView('performance_outgoing_mail') && <NavItem theme={theme} href="/departments/performance?tab=outgoing_mail" icon={<Send className="w-5 h-5 text-sky-400"/>} label="البريد الصادر" active={currentTab === 'outgoing_mail'} />}
                    {canView('performance_archive') && <NavItem theme={theme} href="/departments/performance?tab=archive" icon={<Archive className="w-5 h-5 text-emerald-400"/>} label="إدارة الأرشفة" active={currentTab === 'archive'} />}
                    {canView('performance_employees') && <NavItem theme={theme} href="/departments/performance?tab=employees" icon={<Users className="w-5 h-5"/>} label="إدارة الموظفين" active={currentTab === 'employees'} />}
                    {canView('performance_committees') && <NavItem theme={theme} href="/departments/performance?tab=committees" icon={<Users className="w-5 h-5"/>} label="الموقف الشهري للجان" active={currentTab === 'committees'} />}
                    {canView('performance_spss_file') && <NavItem theme={theme} href="/departments/performance?tab=spss" icon={<BarChart3 className="w-5 h-5"/>} label="ملف SPSS" active={currentTab === 'spss'} />}
                    {canView('performance_quality') && <NavItem theme={theme} href="/departments/performance?tab=quality" icon={<ClipboardCheck className="w-5 h-5"/>} label="تقييم الأداء والجودة" active={currentTab === 'quality'} />}
                    {canView('performance_instructions_circulars') && <NavItem theme={theme} href="/departments/performance?tab=instructions_circulars" icon={<BookOpen className="w-5 h-5 text-blue-400"/>} label="التعليمات والتعاميم" active={currentTab === 'instructions_circulars'} />}
                    {canView('performance_forms') && <NavItem theme={theme} href="/departments/performance?tab=forms" icon={<ClipboardList className="w-5 h-5 text-emerald-400"/>} label="ملء المعلومات" active={currentTab === 'forms'} />}
                    {canView('performance_stationery') && <NavItem theme={theme} href="/departments/performance?tab=stationery" icon={<PenTool className="w-5 h-5 text-purple-400"/>} label="احتياجات الشعبة" active={currentTab === 'stationery'} />}
                 </>
              )}`;

content = content.replace(/\{isPerformance && \([\s\S]*? \)\}/, perfBlock);

// For Logistics (507-518 and above)
// It's a bit more complex. Let's just fix the regional ones to include the missing units.
fs.writeFileSync('src/components/DashboardLayout.tsx', content);
