const fs = require('fs');
let content = fs.readFileSync('src/components/DashboardLayout.tsx', 'utf8');

// For Tankers (Lines 698-710):
let tankersBlock = `{isTankers && (
                 <>
                     <div className={\`mb-4 px-2 flex items-center gap-2 border-b pb-2 text-rose-700 border-slate-200 dark:text-rose-400 dark:border-slate-800\`}><Truck className="w-5 h-5" /><h3 className="font-black text-sm whitespace-nowrap">شعبة متابعة الحوضيات</h3></div>
                     <NavItem theme={theme} href="/departments/tankers?tab=home" icon={<Home className="w-5 h-5"/>} label="الرئيسية" active={currentTab === 'home'} />
                     {canView('tankers_incoming_mail') && <NavItem theme={theme} href="/departments/tankers?tab=incoming_mail" icon={<Mail className="w-5 h-5 text-rose-400"/>} label="البريد الوارد" active={currentTab === 'incoming_mail'} />}
                     {canView('tankers_outgoing_mail') && <NavItem theme={theme} href="/departments/tankers?tab=outgoing_mail" icon={<Send className="w-5 h-5 text-sky-400"/>} label="البريد الصادر" active={currentTab === 'outgoing_mail'} />}
                     {canView('u_tankers_archive') && <NavItem theme={theme} href="/departments/tankers?tab=archive" icon={<Archive className="w-5 h-5 text-slate-400"/>} label="إدارة الأرشفة" active={currentTab === 'archive'} />}
                     {canView('u_tankers_baghdad') && <NavItem theme={theme} href="/departments/tankers?tab=baghdad" icon={<Truck className="w-5 h-5 text-slate-400"/>} label="حوضيات بغداد" active={currentTab === 'baghdad'} />}
                     {canView('u_tankers_middle') && <NavItem theme={theme} href="/departments/tankers?tab=middle" icon={<Truck className="w-5 h-5 text-slate-400"/>} label="حوضيات الفرات الأوسط" active={currentTab === 'middle'} />}
                     {canView('u_tankers_south') && <NavItem theme={theme} href="/departments/tankers?tab=south" icon={<Truck className="w-5 h-5 text-slate-400"/>} label="حوضيات الجنوبية" active={currentTab === 'south'} />}
                     {canView('u_tankers_west') && <NavItem theme={theme} href="/departments/tankers?tab=west" icon={<Truck className="w-5 h-5 text-slate-400"/>} label="حوضيات الغربية" active={currentTab === 'west'} />}
                     {canView('tankers_system') && <NavItem theme={theme} href="/departments/tankers?tab=system" icon={<Truck className="w-5 h-5 text-rose-400"/>} label="نظام الحوضيات" active={currentTab === 'system'} />}
                     {canView('tankers_chat') && <NavItem theme={theme} href="/departments/tankers?tab=chat" icon={<MessageSquare className="w-5 h-5 text-fuchsia-400"/>} label="مجموعة المشرفين" active={currentTab === 'chat'} />}
                     {canView('tankers_corrections') && <NavItem theme={theme} href="/departments/tankers?tab=corrections" icon={<AlertTriangle className="w-5 h-5 text-amber-400"/>} label="طلبات التصحيح" active={currentTab === 'corrections'} />}
                     {canView('tankers_instructions_circulars') && <NavItem theme={theme} href="/departments/tankers?tab=instructions_circulars" icon={<BookOpen className="w-5 h-5 text-blue-400"/>} label="التعليمات والتعاميم" active={currentTab === 'instructions_circulars'} />}
                     {canView('tankers_forms') && <NavItem theme={theme} href="/departments/tankers?tab=forms" icon={<ClipboardList className="w-5 h-5 text-emerald-400"/>} label="ملء المعلومات" active={currentTab === 'forms'} />}
                     {canView('tankers_stationery') && <NavItem theme={theme} href="/departments/tankers?tab=stationery" icon={<PenTool className="w-5 h-5 text-purple-400"/>} label="احتياجات الشعبة" active={currentTab === 'stationery'} />}
                 </>
              )}`;

content = content.replace(/\{isTankers && \([\s\S]*? \)\}/, tankersBlock);

// For Private Transport (634-648)
let privateBlock = `{isPrivateTransport && (
                 <>
                    <div className={\`mb-4 px-2 flex items-center gap-2 border-b pb-2 text-purple-700 border-slate-200 dark:text-purple-400 dark:border-slate-800\`}><FileSignature className="w-5 h-5" /><h3 className="font-black text-sm whitespace-nowrap">شعبة متابعة النقل الأهلي</h3></div>
                    <NavItem theme={theme} href="/departments/private-transport?tab=home" icon={<Home className="w-5 h-5"/>} label="الرئيسية" active={currentTab === 'home'} />
                    {canView('private_transport_incoming_mail') && <NavItem theme={theme} href="/departments/private-transport?tab=incoming_mail" icon={<Mail className="w-5 h-5 text-rose-400"/>} label="البريد الوارد" active={currentTab === 'incoming_mail'} />}
                    {canView('private_transport_outgoing_mail') && <NavItem theme={theme} href="/departments/private-transport?tab=outgoing_mail" icon={<Send className="w-5 h-5 text-sky-400"/>} label="البريد الصادر" active={currentTab === 'outgoing_mail'} />}
                    {canView('private_transport_archive') && <NavItem theme={theme} href="/departments/private-transport?tab=archive" icon={<Archive className="w-5 h-5 text-emerald-400"/>} label="إدارة الأرشفة" active={currentTab === 'archive'} />}
                    {canView('private_transport_drivers') && <NavItem theme={theme} href='/departments/private-transport?tab=drivers' icon={<Users className="w-5 h-5"/>} label="موقف السواق الأهليين" active={currentTab === 'drivers'} />}
                    {canView('private_transport_reliability') && <NavItem theme={theme} href='/departments/private-transport?tab=reliability' icon={<ShieldCheck className="w-5 h-5"/>} label="موقف اعتمادية الحوضيات" active={currentTab === 'reliability'} />}
                    {canView('private_transport_accreditation_stations') && <NavItem theme={theme} href='/departments/private-transport?tab=accreditation_stations' icon={<Building className="w-5 h-5"/>} label="اعتمادية المحطات الأهلية" active={currentTab === 'accreditation_stations'} />}
                    {canView('private_transport_ban_lift') && <NavItem theme={theme} href='/departments/private-transport?tab=ban_lift' icon={<Ban className="w-5 h-5"/>} label="المنع ورفع المنع" active={currentTab === 'ban_lift'} />}
                    {canView('private_transport_tanker_reports') && <NavItem theme={theme} href='/departments/private-transport?tab=tanker_reports' icon={<AlertTriangle className="w-5 h-5"/>} label="تقارير الحوادث والمعوقات" active={currentTab === 'tanker_reports'} />}
                    {canView('private_transport_instructions_circulars') && <NavItem theme={theme} href="/departments/private-transport?tab=instructions_circulars" icon={<BookOpen className="w-5 h-5 text-blue-400"/>} label="التعليمات والتعاميم" active={currentTab === 'instructions_circulars'} />}
                    {canView('private_transport_forms') && <NavItem theme={theme} href="/departments/private-transport?tab=forms" icon={<ClipboardList className="w-5 h-5 text-emerald-400"/>} label="ملء المعلومات" active={currentTab === 'forms'} />}
                    {canView('private_transport_stationery') && <NavItem theme={theme} href="/departments/private-transport?tab=stationery" icon={<PenTool className="w-5 h-5 text-purple-400"/>} label="احتياجات الشعبة" active={currentTab === 'stationery'} />}
                 </>
              )}`;

content = content.replace(/\{isPrivateTransport && \([\s\S]*? \)\}/, privateBlock);

fs.writeFileSync('src/components/DashboardLayout.tsx', content);
