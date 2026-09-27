import re

filepath = 'src/app/departments/private-transport/page.tsx'

with open(filepath, 'r') as f:
    content = f.read()

card_def = """function HomeCard({ href, icon, title, desc }: any) { return <Link href={href} className="group p-5 rounded-2xl bg-white/50 dark:bg-[#0a0f1c]/50 border border-slate-200/50 dark:border-slate-700/50 shadow-lg hover:-translate-y-1 transition-all"><div className="mb-4 group-hover:scale-110 transition-transform">{icon}</div><h3 className="text-sm sm:text-lg font-black mb-2">{title}</h3><p className="text-xs text-slate-500 font-bold leading-relaxed">{desc}</p></Link>; }"""

old_homecard_pattern = r"function HomeCard\(\{ id, title, desc, icon, bg, borderC, theme \}: any\) \{.*?</Link>\s*;\s*\}"
content = re.sub(old_homecard_pattern, card_def, content, flags=re.DOTALL)

home_block_pattern = r"(\{activeTab === 'home' && \(\s*<>\s*<div.*?)\{/\* عرض المحتوى \*/\}"

new_home_block = """{activeTab === 'home' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {canViewTab('private_transport_drivers') && <HomeCard href="/departments/private-transport?tab=drivers" icon={<Users className="w-10 h-10 text-purple-400"/>} title="موقف السواق الأهليين" desc="إدارة بيانات السائقين والمركبات" />}
              {canViewTab('private_transport_reliability') && <HomeCard href="/departments/private-transport?tab=reliability" icon={<ClipboardCheck className="w-10 h-10 text-purple-400"/>} title="موقف اعتمادية الحوضيات" desc="فحص وتسجيل الحوضيات" />}
              {canViewTab('private_transport_accreditation_stations') && <HomeCard href="/departments/private-transport?tab=accreditation_stations" icon={<Building2 className="w-10 h-10 text-indigo-400"/>} title="اعتمادية المحطات الأهلية" desc="إدارة المحطات الأهلية والاعتمادية" />}
              {canViewTab('private_transport_ban_lift') && <HomeCard href="/departments/private-transport?tab=ban_lift" icon={<Ban className="w-10 h-10 text-rose-400"/>} title="المنع ورفع المنع" desc="قرارات المنع للمحطات والحوضيات" />}
              {canViewTab('private_transport_tanker_reports') && <HomeCard href="/departments/private-transport?tab=tanker_reports" icon={<AlertTriangle className="w-10 h-10 text-amber-400"/>} title="الحوادث والمعوقات" desc="تقارير خاصة بالحوضيات الناقلة" />}
              
              {canViewTab('private_transport_stationery') && <HomeCard href="/departments/private-transport?tab=stationery" icon={<PenTool className="w-10 h-10 text-rose-400"/>} title="طلب قرطاسية" desc="تقديم طلبات احتياج القرطاسية والمستلزمات." />}
              {canViewTab('private_transport_forms') && <HomeCard href="/departments/private-transport?tab=forms" icon={<ClipboardList className="w-10 h-10 text-fuchsia-400"/>} title="ملء معلومات (إحصائيات)" desc="إدخال وتحديث البيانات الإحصائية المطلوبة." />}
              {canViewTab('private_transport_instructions_circulars') && <HomeCard href="/departments/private-transport?tab=instructions_circulars" icon={<BookOpen className="w-10 h-10 text-cyan-400"/>} title="التعليمات والضوابط" desc="استعراض وتأكيد قراءة التعليمات والضوابط المعممة." />}
              
              {(canViewTab('private_transport_incoming_mail') || canViewTab('archive')) && <HomeCard href="/departments/private-transport?tab=archive" icon={<Mail className="w-10 h-10 text-rose-400"/>} title="البريد الوارد" desc="البريد المحول للشعبة" />}
              {(canViewTab('private_transport_outgoing_mail') || canViewTab('archive')) && <HomeCard href="/departments/private-transport?tab=archive" icon={<Send className="w-10 h-10 text-sky-400"/>} title="البريد الصادر" desc="إنشاء بريد صادر جديد" />}
            </div>
          </div>
        )}

        {/* عرض المحتوى */}"""

content = re.sub(home_block_pattern, new_home_block, content, flags=re.DOTALL)

with open(filepath, 'w') as f:
    f.write(content)

print("Fixed private-transport")
