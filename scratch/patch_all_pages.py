import os
import re

base_dir = 'src/app/departments'
departments = ['admin', 'logistics', 'central', 'middle-euphrates', 'southern', 'western', 'private-transport', 'tankers', 'performance']

for dept in departments:
    filepath = os.path.join(base_dir, dept, 'page.tsx')
    if not os.path.exists(filepath):
        continue
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    
    if 'Briefcase' not in content:
        content = re.sub(r"import \{([^}]+)\} from 'lucide-react';", r"import { Briefcase, \1 } from 'lucide-react';", content)
        
    if dept == 'logistics':
        content = re.sub(r"\{\s*id:\s*'stationery'.*?\},", "", content, flags=re.DOTALL)
        content = re.sub(r"\{\s*id:\s*'forms'.*?\},", "", content, flags=re.DOTALL)
        content = re.sub(r"\{\s*id:\s*'instructions_circulars'.*?\},", "", content, flags=re.DOTALL)
        
        services_card = "{ id: 'services', perm: 'logistics_services', title: 'الخدمات', desc: 'طلبات، تعاميم، ومعلومات', icon: <Briefcase className=\"w-8 h-8 sm:w-12 sm:h-12 text-orange-400\"/>, bg: theme === 'dark' ? 'bg-orange-500/20' : 'bg-orange-50', borderC: theme === 'dark' ? 'border-orange-500/50' : 'border-orange-200' },"
        content = re.sub(r"(\{\s*id:\s*'archive'.*?\},)", r"\1\n    " + services_card, content, flags=re.DOTALL)
        
        content = content.replace("return canView(card.perm);", "if (card.perm === 'logistics_services') return canView('logistics_instructions_circulars') || canView('logistics_forms') || canView('logistics_stationery');\n    return canView(card.perm);")
        
        services_block = """
        {activeTab === 'services' && !unauthorizedTab && (
           <div className={`rounded-[2.5rem] p-4 sm:p-8 shadow-xl border transition-colors ${theme === 'dark' ? 'bg-slate-800/60 border-slate-600/60' : 'bg-white/80 border-slate-200'}`}>
              <div className="space-y-8 w-full">
                  <div className="w-full">
                      <h3 className={`text-xl font-black mb-4 border-b pb-2 ${theme === 'dark' ? 'text-white border-slate-700' : 'text-slate-800'}`}>الخدمات والعمليات</h3>
                      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-3 sm:gap-6 justify-center">
                          {canView('logistics_instructions_circulars') && <HomeCard id="instructions_circulars" theme={theme} title="التعليمات والتعاميم" icon={<BookOpen className="w-8 h-8 sm:w-12 sm:h-12 text-blue-400"/>} desc="التعاميم والتعليمات الواردة من الإدارة" bg={theme === 'dark' ? 'bg-blue-500/20' : 'bg-blue-50'} borderC={theme === 'dark' ? 'border-blue-500/50' : 'border-blue-200'} />}
                          {canView('logistics_forms') && <HomeCard id="forms" theme={theme} title="ملء المعلومات" icon={<ClipboardList className="w-8 h-8 sm:w-12 sm:h-12 text-emerald-400"/>} desc="استمارات وطلبات المعلومات من الإدارة" bg={theme === 'dark' ? 'bg-emerald-500/20' : 'bg-emerald-50'} borderC={theme === 'dark' ? 'border-emerald-500/50' : 'border-emerald-200'} />}
                          {canView('logistics_stationery') && <HomeCard id="stationery" theme={theme} title="احتياجات الشعبة" icon={<PenTool className="w-8 h-8 sm:w-12 sm:h-12 text-purple-400"/>} desc="قرطاسية وأثاث وحاسبات" bg={theme === 'dark' ? 'bg-purple-500/20' : 'bg-purple-50'} borderC={theme === 'dark' ? 'border-purple-500/50' : 'border-purple-200'} />}
                      </div>
                  </div>
              </div>
           </div>
        )}
"""
        content = content.replace("{/* عرض المحتوى */}", services_block + "\n\n        {/* عرض المحتوى */}")
        
    elif dept in ['central', 'middle-euphrates', 'southern', 'western', 'private-transport', 'tankers', 'performance']:
        perm_prefix = dept.replace('-', '_')
            
        pattern1 = r"\{\s*canViewTab\('[^']*(stationery|forms|instructions_circulars)'\)\s*&&\s*<HomeCard[^>]+/>\s*\}"
        content = re.sub(pattern1, "", content)
        
        services_card = f"{{(canViewTab('{perm_prefix}_stationery') || canViewTab('{perm_prefix}_forms') || canViewTab('{perm_prefix}_instructions_circulars')) && <HomeCard href=\"/departments/{dept}?tab=services\" theme={{theme}} title=\"الخدمات\" desc=\"طلبات، تعاميم، ومعلومات\" icon={{<Briefcase className=\"w-8 h-8 sm:w-12 sm:h-12 text-orange-400\"/>}} />}}"
        
        content = re.sub(r"(<HomeCard[^>]+outgoing_mail[^>]+/>\s*\})", r"\1\n            " + services_card, content)
        
        # for departments without outgoing_mail, fallback to incoming_mail or something else
        if 'outgoing_mail' not in content:
             content = re.sub(r"(<HomeCard[^>]+incoming_mail[^>]+/>\s*\})", r"\1\n            " + services_card, content)
             
        # Add the services tab section
        services_block = f"""
        {{activeTab === 'services' && (
          <div className={{`rounded-[2.5rem] p-4 sm:p-8 shadow-xl min-h-[55vh] no-print border transition-colors bg-white/80 border-slate-200 dark:bg-slate-800/60 dark:backdrop-blur-2xl dark:border-slate-600/60`}}>
             <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
                <div className="flex items-center gap-3">
                   <div className="w-10 h-10 rounded-xl bg-orange-500/20 flex items-center justify-center">
                       <Briefcase className="w-5 h-5 text-orange-400"/>
                   </div>
                   <h3 className="text-xl font-black text-slate-800 dark:text-white">الخدمات</h3>
                </div>
             </div>
             <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6 justify-center items-stretch">
                {{canViewTab('{perm_prefix}_stationery') && <HomeCard href="/departments/{dept}?tab=stationery" theme={{theme}} title="احتياجات الشعبة" desc="قرطاسية وأثاث وحاسبات" icon={{<PenTool className="w-8 h-8 sm:w-12 sm:h-12 text-purple-400"/>}} />}}
                {{canViewTab('{perm_prefix}_forms') && <HomeCard href="/departments/{dept}?tab=forms" theme={{theme}} title="ملء المعلومات" desc="استمارات ونماذج الشعبة" icon={{<ClipboardList className="w-8 h-8 sm:w-12 sm:h-12 text-emerald-400"/>}} />}}
                {{canViewTab('{perm_prefix}_instructions_circulars') && <HomeCard href="/departments/{dept}?tab=instructions_circulars" theme={{theme}} title="التعليمات والتعاميم" desc="استعراض التعليمات الإدارية" icon={{<BookOpen className="w-8 h-8 sm:w-12 sm:h-12 text-blue-400"/>}} />}}
             </div>
          </div>
        )}}
        """
        
        # Find where to inject services block
        if "{activeTab === 'positions'" in content:
            content = content.replace("{activeTab === 'positions'", services_block + "\n        {activeTab === 'positions'")
        elif "{activeTab === 'archive'" in content:
            content = content.replace("{activeTab === 'archive'", services_block + "\n        {activeTab === 'archive'")
        elif "{activeTab === 'admin_forwarded_mail'" in content:
            content = content.replace("{activeTab === 'admin_forwarded_mail'", services_block + "\n        {activeTab === 'admin_forwarded_mail'")
        elif "{['instructions_circulars'" in content:
            content = content.replace("{['instructions_circulars'", services_block + "\n        {['instructions_circulars'")
            
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)
    print(f"Patched {dept}")

