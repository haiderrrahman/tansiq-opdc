const fs = require('fs');
let content = fs.readFileSync('src/components/DashboardLayout.tsx', 'utf8');

let regionalBlock = `             {/* القوائم الجانبية للشعب الإقليمية */}
              {(isSouthern || isMiddleEuphrates || isCentral || isWestern) && (() => {
                 const divisionConfig = isSouthern
                   ? { path: '/departments/southern', title: 'شعبة متابعة المنطقة الجنوبية وفرع واسط', permission: 'southern_follow_up', color: 'text-emerald-700 border-slate-200 dark:text-emerald-400 dark:border-slate-800' }
                   : isMiddleEuphrates
                   ? { path: '/departments/middle-euphrates', title: 'شعبة متابعة فروع الفرات الأوسط', permission: 'middle_euphrates_follow_up', color: 'text-teal-700 border-slate-200 dark:text-teal-400 dark:border-slate-800' }
                   : isCentral
                   ? { path: '/departments/central', title: 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد', permission: 'central_follow_up', color: 'text-fuchsia-700 border-slate-200 dark:text-fuchsia-400 dark:border-slate-800' }
                   : { path: '/departments/western', title: 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى', permission: 'western_follow_up', color: 'text-orange-700 border-slate-200 dark:text-orange-400 dark:border-slate-800' };
                 return (
                 <>
                    <div className={\`mb-4 px-2 flex items-center gap-2 border-b pb-2 \${divisionConfig.color}\`}><MapPin className="w-5 h-5" /><h3 className="font-black text-sm whitespace-nowrap">{divisionConfig.title}</h3></div>
                    <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=home\`} icon={<Home className="w-5 h-5"/>} label="الرئيسية للشعبة" active={currentTab === 'home'} />
                     {canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_incoming_mail\`) && <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=incoming_mail\`} icon={<Mail className="w-5 h-5 text-rose-400"/>} label="البريد الوارد" active={currentTab === 'incoming_mail'} />}
                     {canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_outgoing_mail\`) && <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=outgoing_mail\`} icon={<Send className="w-5 h-5 text-sky-400"/>} label="البريد الصادر" active={currentTab === 'outgoing_mail'} />}
                     {canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_archive\`) && <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=archive\`} icon={<Archive className="w-5 h-5 text-emerald-400"/>} label="إدارة الأرشفة" active={currentTab === 'archive'} />}

                     {/* Custom regional ones */}
                     {isSouthern && canView('u_depots_south') && <NavItem theme={theme} href="/departments/southern?tab=u_depots_south" icon={<Warehouse className="w-5 h-5 text-slate-400"/>} label="المستودعات والشركات" active={currentTab === 'u_depots_south'} />}
                     {isSouthern && canView('u_tech_south') && <NavItem theme={theme} href="/departments/southern?tab=u_tech_south" icon={<Wrench className="w-5 h-5 text-slate-400"/>} label="المتابعة الفنية" active={currentTab === 'u_tech_south'} />}

                     {isMiddleEuphrates && canView('u_depots_middle') && <NavItem theme={theme} href="/departments/middle-euphrates?tab=u_depots_middle" icon={<Warehouse className="w-5 h-5 text-slate-400"/>} label="متابعة المستودعات" active={currentTab === 'u_depots_middle'} />}
                     {isMiddleEuphrates && canView('u_tech_middle') && <NavItem theme={theme} href="/departments/middle-euphrates?tab=u_tech_middle" icon={<Wrench className="w-5 h-5 text-slate-400"/>} label="المتابعة الفنية" active={currentTab === 'u_tech_middle'} />}

                     {isWestern && canView('u_depots_west') && <NavItem theme={theme} href="/departments/western?tab=u_depots_west" icon={<Warehouse className="w-5 h-5 text-slate-400"/>} label="المستودعات والشركات" active={currentTab === 'u_depots_west'} />}
                     {isWestern && canView('u_tech_west') && <NavItem theme={theme} href="/departments/western?tab=u_tech_west" icon={<Wrench className="w-5 h-5 text-slate-400"/>} label="المتابعة الفنية" active={currentTab === 'u_tech_west'} />}

                     {isCentral && canView('u_tech_hq') && <NavItem theme={theme} href="/departments/central?tab=u_tech_hq" icon={<Building className="w-5 h-5 text-slate-400"/>} label="المتابعة العامة" active={currentTab === 'u_tech_hq'} />}
                     {isCentral && canView('u_tech_baghdad') && <NavItem theme={theme} href="/departments/central?tab=u_tech_baghdad" icon={<Wrench className="w-5 h-5 text-slate-400"/>} label="المتابعة الفنية" active={currentTab === 'u_tech_baghdad'} />}
                     {isCentral && canView('u_elec_stations') && <NavItem theme={theme} href="/departments/central?tab=u_elec_stations" icon={<Zap className="w-5 h-5 text-slate-400"/>} label="محطات الكهرباء" active={currentTab === 'u_elec_stations'} />}
                     {isCentral && canView('u_depots_private_trans') && <NavItem theme={theme} href="/departments/central?tab=u_depots_private_trans" icon={<Warehouse className="w-5 h-5 text-slate-400"/>} label="المستودعات والشركات" active={currentTab === 'u_depots_private_trans'} />}
                     {isCentral && canView('u_heavy_trans') && <NavItem theme={theme} href="/departments/central?tab=u_heavy_trans" icon={<Truck className="w-5 h-5 text-slate-400"/>} label="النقل والتكييل" active={currentTab === 'u_heavy_trans'} />}

                     {canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_instructions_circulars\`) && <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=instructions_circulars\`} icon={<BookOpen className="w-5 h-5 text-blue-400"/>} label="التعليمات والتعاميم" active={currentTab === 'instructions_circulars'} />}
                     {canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_forms\`) && <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=forms\`} icon={<ClipboardList className="w-5 h-5 text-emerald-400"/>} label="ملء المعلومات" active={currentTab === 'forms'} />}
                     {canView(\`\${divisionConfig.permission.replace('_follow_up', '')}_stationery\`) && <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=stationery\`} icon={<PenTool className="w-5 h-5 text-purple-400"/>} label="احتياجات الشعبة" active={currentTab === 'stationery'} />}
                     {divisionConfig.path === '/departments/central' && canView('admin_inquiries') && (
                        <NavItem theme={theme} href="/departments/central?tab=inquiries" icon={<Search className="w-5 h-5 text-indigo-400"/>} label="متابعة الاستعلامات" active={currentTab === 'inquiries'} />
                     )}
                    {canView(divisionConfig.permission.replace('_follow_up', '_positions')) && (
                       <>
                           <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=positions\`} icon={<FileSpreadsheet className="w-5 h-5"/>} label="المواقف" active={currentTab === 'positions' || ['admin', 'products', 'factories', 'stations'].includes(currentTab)} />
                           {/* القوائم الفرعية للمواقف */}
                           {['positions', 'admin', 'products', 'factories', 'stations'].includes(currentTab) && (
                               <div className="mr-6 pr-2 border-r-2 border-slate-200 dark:border-slate-700 space-y-1 mt-1 mb-2">
                                   {canView(divisionConfig.permission.replace('_follow_up', '_admin')) && (
                                       <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=admin\`} icon={<ShieldCheck className="w-4 h-4"/>} label="الإدارية والأمنية" active={currentTab === 'admin'} />
                                   )}
                                   {canView(divisionConfig.permission.replace('_follow_up', '_products')) && (
                                       <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=products\`} icon={<Droplet className="w-4 h-4"/>} label="حركة المنتجات" active={currentTab === 'products'} />
                                   )}
                                   {canView(divisionConfig.permission.replace('_follow_up', '_factories')) && (
                                       <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=factories\`} icon={<Factory className="w-4 h-4"/>} label="المعامل والدوائر" active={currentTab === 'factories'} />
                                   )}
                                   {canView(divisionConfig.permission.replace('_follow_up', '_stations')) && (
                                       <NavItem theme={theme} href={\`\${divisionConfig.path}?tab=stations\`} icon={<Zap className="w-4 h-4"/>} label="المحطات والمولدات" active={currentTab === 'stations'} />
                                   )}
                               </div>
                           )}
                       </>
                    )}
                 </>);
              })()}`;

content = content.replace(/\{\/\* القوائم الجانبية للشعب الإقليمية \*\/\}[\s\S]*?\}\)\(\)\}/, regionalBlock);

fs.writeFileSync('src/components/DashboardLayout.tsx', content);
