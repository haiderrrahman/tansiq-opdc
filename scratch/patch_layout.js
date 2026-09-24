const fs = require('fs');

const pathLayout = 'src/components/DashboardLayout.tsx';
let layoutContent = fs.readFileSync(pathLayout, 'utf8');

// Replace isFuelReports with isDepartmentFollowup in constants
layoutContent = layoutContent.replace(
  "const isFuelReports = pathname.includes('/departments/fuel-reports');",
  "const isFuelReports = pathname.includes('/departments/fuel-reports');\n  const isDepartmentFollowup = pathname.includes('/departments/department-followup') || pathname.includes('/departments/fuel-reports');"
);

// We also need to import Clock from lucide-react if it isn't there
if (!layoutContent.includes('Clock,')) {
  layoutContent = layoutContent.replace('import { Home,', 'import { Home, Clock,');
}

// Replace the Sidebar section for isFuelReports
const fuelRegex = /\{\s*isFuelReports\s*&&\s*\(\s*<>\s*<div.*?الموقف الكلي للشعب.*?<\/div>\s*(?:.|\n)*?<\/>\s*\)\}/m;

// Find the block accurately. I will use a simple string replace for a large chunk.
const startStr = "{isFuelReports && (";
const startIdx = layoutContent.indexOf(startStr);
if (startIdx !== -1) {
  let endIdx = startIdx;
  let bracketCount = 0;
  for (let i = startIdx; i < layoutContent.length; i++) {
    if (layoutContent[i] === '{') bracketCount++;
    if (layoutContent[i] === '}') {
      bracketCount--;
      if (bracketCount === 0) {
        endIdx = i + 1;
        break;
      }
    }
  }

  const newSidebar = `{isDepartmentFollowup && (
                 <>
                    <div className={\`mb-4 px-2 flex items-center gap-2 border-b pb-2 text-blue-700 border-slate-200 dark:text-blue-400 dark:border-slate-800\`}><LayoutDashboard className="w-5 h-5" /><h3 className="font-black text-sm whitespace-nowrap">متابعة القسم</h3></div>
                    <NavItem theme={theme} href="/departments/department-followup?tab=home" icon={<Home className="w-5 h-5"/>} label="الرئيسية للقسم" active={currentTab === 'home' && !isFuelReports} />
                    
                    {/* متابعة إنجاز البريد */}
                    {(currentRole === 'admin' || canView('mail_tracking')) && (
                       <NavItem theme={theme} href="/departments/department-followup?tab=mail_tracking" icon={<Clock className="w-5 h-5"/>} label="متابعة إنجاز البريد" active={currentTab === 'mail_tracking'} />
                    )}

                    {/* الموقف الكلي للشعب */}
                    {(currentRole === 'admin' || canView('national_center_reports')) && (
                       <>
                          <div className={\`mt-4 mb-3 px-2 text-[12px] flex items-center gap-1 font-black text-slate-500 dark:text-slate-400\`}><Globe className="w-4 h-4"/> الموقف الكلي للشعب</div>
                          <NavItem theme={theme} href="/departments/fuel-reports?tab=home" icon={<Home className="w-5 h-5"/>} label="الرئيسية للتقارير" active={isFuelReports && currentTab === 'home'} />
                          <NavItem theme={theme} href="/departments/fuel-reports?tab=ai_insights" icon={<BarChart3 className="w-5 h-5"/>} label="الملخص التحليلي" active={isFuelReports && currentTab === 'ai_insights'} />
                          
                          <div className={\`mt-4 mb-3 px-2 text-[11px] font-black text-slate-500 dark:text-slate-400\`}>المواقف المفصولة</div>
                          <div className="space-y-3 pb-4">
                            {Object.entries(CATEGORY_TITLES).map(([category, title]) => (
                              <div key={category} className="space-y-1">
                                <div className={\`px-2 py-1 text-[11px] font-black rounded-lg bg-slate-100 text-cyan-700 dark:bg-slate-800/60 dark:text-cyan-300\`}>{title}</div>
                                {BRANCH_REPORTS.filter((report: any) => report.category === category).map((report: any) => {
                                  const Icon = FUEL_REPORT_ICONS[report.key] || FileText;
                                  return (
                                    <NavItem
                                      key={report.key}
                                      theme={theme}
                                      href={\`/departments/fuel-reports?tab=iraq_master&report=\${report.key}\`}
                                      icon={<Icon className="w-5 h-5"/>}
                                      label={report.title}
                                      active={isFuelReports && currentTab === 'iraq_master' && currentReport === report.key}
                                    />
                                  );
                                })}
                              </div>
                            ))}
                          </div>
                       </>
                    )}
                 </>
              )}`;
  
  layoutContent = layoutContent.substring(0, startIdx) + newSidebar + layoutContent.substring(endIdx);
  fs.writeFileSync(pathLayout, layoutContent);
  console.log("Updated DashboardLayout sidebar for متابعة القسم");
} else {
  console.log("Could not find isFuelReports block in DashboardLayout.tsx");
}
