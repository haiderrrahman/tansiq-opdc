import re

filepath = 'src/app/departments/admin/page.tsx'

with open(filepath, 'r') as f:
    content = f.read()

card_def = """function HomeCard({ href, icon, title, desc }: any) { return <Link href={href} className="group p-5 rounded-2xl bg-white/50 dark:bg-[#0a0f1c]/50 border border-slate-200/50 dark:border-slate-700/50 shadow-lg hover:-translate-y-1 transition-all"><div className="mb-4 group-hover:scale-110 transition-transform">{icon}</div><h3 className="text-sm sm:text-lg font-black mb-2">{title}</h3><p className="text-xs text-slate-500 font-bold leading-relaxed">{desc}</p></Link>; }"""

old_homecard_pattern = r"function HomeCard\(\{ id, title, icon, bg, borderC \}: any\) \{.*?</Link>\s*;\s*\}"
content = re.sub(old_homecard_pattern, card_def, content, flags=re.DOTALL)

home_block_pattern = r"(\{activeTab === 'home' && \(\s*<div className=\"space-y-8 animate-in.*?)\{activeTab === 'fingerprint'"

new_home_block = """{activeTab === 'home' && (
               <div className="space-y-8 animate-in fade-in duration-300">
                  <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6 justify-center">
                     <HomeCard href="/departments/admin?tab=fingerprint" title="وحدة البصمة" icon={<Fingerprint className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} desc="إدارة البصمات والحضور" />
                     {(isDeptManager || canView('admin_incoming_mail') || canView('admin_forwarded_mail')) && (
                        <HomeCard href="/departments/admin?tab=incoming_mail" title="وحدة الوارد" icon={<Mail className="w-10 h-10 sm:w-12 sm:h-12 text-rose-400"/>} desc="البريد الوارد والمحول" />
                     )}
                     {(isDeptManager || canView('admin_outgoing_mail')) && (
                        <HomeCard href="/departments/admin?tab=outgoing_mail" title="وحدة الصادر" icon={<Send className="w-10 h-10 sm:w-12 sm:h-12 text-cyan-400"/>} desc="إنشاء بريد صادر جديد" />
                     )}
                     <HomeCard href="/departments/admin?tab=unit_m8fkuv" title="وحدة الأرشفة" icon={<Archive className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} desc="أرشفة المستندات" />
                     <HomeCard href="/departments/admin?tab=unit_i720sc" title="وحدة الإبراق" icon={<Radio className="w-10 h-10 sm:w-12 sm:h-12 text-slate-400"/>} desc="إدارة الإبراق والاتصالات" />
                     
                     {(isDeptManager || canView('admin_stationery')) && <HomeCard href="/departments/admin?tab=stationery" icon={<PenTool className="w-10 h-10 text-rose-400"/>} title="طلب قرطاسية" desc="تقديم طلبات احتياج القرطاسية والمستلزمات." />}
                     {(isDeptManager || canView('admin_forms')) && <HomeCard href="/departments/admin?tab=forms" icon={<ClipboardList className="w-10 h-10 text-fuchsia-400"/>} title="ملء معلومات (إحصائيات)" desc="إدخال وتحديث البيانات الإحصائية المطلوبة." />}
                     {(isDeptManager || canView('admin_instructions_circulars')) && <HomeCard href="/departments/admin?tab=instructions_circulars" icon={<BookOpen className="w-10 h-10 text-cyan-400"/>} title="التعليمات والضوابط" desc="استعراض وتأكيد قراءة التعليمات والضوابط المعممة." />}
                  </div>
               </div>
            )}

            {activeTab === 'fingerprint'"""

content = re.sub(home_block_pattern, new_home_block, content, flags=re.DOTALL)

with open(filepath, 'w') as f:
    f.write(content)

print("Fixed admin page")
