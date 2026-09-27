import glob
import re

card_def = """function HomeCard({ href, icon, title, desc }: any) { return <Link href={href} className="group p-5 rounded-2xl bg-white/50 dark:bg-[#0a0f1c]/50 border border-slate-200/50 dark:border-slate-700/50 shadow-lg hover:-translate-y-1 transition-all"><div className="mb-4 group-hover:scale-110 transition-transform">{icon}</div><h3 className="text-sm sm:text-lg font-black mb-2">{title}</h3><p className="text-xs text-slate-500 font-bold leading-relaxed">{desc}</p></Link>; }"""

for filepath in glob.glob('src/app/departments/*/page.tsx'):
    if 'department-followup' in filepath or 'fuel-reports' in filepath or 'reports' in filepath:
        continue # skip these, they are different

    dept = filepath.split('/')[-2]
    with open(filepath, 'r') as f:
        content = f.read()

    # 1. Update HomeCard definition
    old_homecard_pattern = r"function HomeCard\(\{ id, title, desc, icon, bg, borderC, theme \}: any\) \{.*?</Link>\s*;\s*\}"
    if re.search(old_homecard_pattern, content, flags=re.DOTALL):
        content = re.sub(old_homecard_pattern, card_def, content, flags=re.DOTALL)
    
    # Also another variant where theme wasn't there
    old_homecard_pattern2 = r"function HomeCard\(\{ id, title, desc, icon, bg, borderC \}: any\) \{.*?</Link>\s*;\s*\}"
    if re.search(old_homecard_pattern2, content, flags=re.DOTALL):
        content = re.sub(old_homecard_pattern2, card_def, content, flags=re.DOTALL)

    # 2. Re-write the activeTab === 'home' block
    # We will look for <HomeCard id="xxx" ... /> and convert it to <HomeCard href="/departments/dept?tab=xxx" ... />
    # But wait, we also need to strip out the inner sections and just wrap them in one grid.

    # Find the home block
    home_block_pattern = r"(\{activeTab === 'home' && \(\s*<div className=\{`rounded.*?</div>\s*</div>\s*\)\})"
    home_match = re.search(home_block_pattern, content, flags=re.DOTALL)
    
    if home_match:
        block = home_match.group(1)
        # Extract all HomeCard tags
        cards = re.findall(r"(?:\{(.*?)\}\s*&&\s*)?<HomeCard\s+id=\"(.*?)\"\s+title=\"(.*?)\"\s+icon=\{(.*?)\}\s+desc=\"(.*?)\"", block)
        
        # Build new grid content
        grid_items = []
        for condition, cid, title, icon, desc in cards:
            if condition:
                grid_items.append(f"              {{{condition}}} && <HomeCard href=\"/departments/{dept}?tab={cid}\" icon={{{icon}}} title=\"{title}\" desc=\"{desc}\" />}}")
            else:
                grid_items.append(f"              <HomeCard href=\"/departments/{dept}?tab={cid}\" icon={{{icon}}} title=\"{title}\" desc=\"{desc}\" />")

        # Add the common services cards + incoming/outgoing mail
        dept_key = dept.replace('-', '_')
        if dept == 'admin':
            pass # We will handle admin separately if needed
        else:
            base_perm = dept_key.replace('_follow_up', '')
            if dept in ['central', 'western', 'southern', 'middle_euphrates']:
                base_perm = dept_key

            services_cards = f"""
              {{canViewTab('{base_perm}_stationery') && <HomeCard href="/departments/{dept}?tab=stationery" icon={{<PenTool className="w-10 h-10 text-rose-400"/>}} title="طلب قرطاسية" desc="تقديم طلبات احتياج القرطاسية والمستلزمات." />}}
              {{canViewTab('{base_perm}_forms') && <HomeCard href="/departments/{dept}?tab=forms" icon={{<ClipboardList className="w-10 h-10 text-fuchsia-400"/>}} title="ملء معلومات (إحصائيات)" desc="إدخال وتحديث البيانات الإحصائية المطلوبة." />}}
              {{canViewTab('{base_perm}_instructions_circulars') && <HomeCard href="/departments/{dept}?tab=instructions_circulars" icon={{<BookOpen className="w-10 h-10 text-cyan-400"/>}} title="التعليمات والضوابط" desc="استعراض وتأكيد قراءة التعليمات والضوابط المعممة." />}}
              
              {{(canViewTab('{base_perm}_incoming_mail') || canViewTab('archive')) && <HomeCard href="/departments/{dept}?tab=archive" icon={{<Mail className="w-10 h-10 text-rose-400"/>}} title="البريد الوارد" desc="البريد المحول للشعبة" />}}
              {{(canViewTab('{base_perm}_outgoing_mail') || canViewTab('archive')) && <HomeCard href="/departments/{dept}?tab=archive" icon={{<Send className="w-10 h-10 text-sky-400"/>}} title="البريد الصادر" desc="إنشاء بريد صادر جديد" />}}
"""
            grid_items.append(services_cards)

        new_block = f"""{{activeTab === 'home' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
{chr(10).join(grid_items)}
            </div>
          </div>
        )}}"""

        # We also need to change the header wrapper, but performance/page.tsx has a custom `div className={card}` wrapping EVERYTHING.
        # If we just replace the home block, it'll render the grid directly below the header.
        content = content.replace(block, new_block)

    # 3. Remove `visibleCards` definition completely, since we don't need it.
    visible_cards_pattern = r"const visibleCards = \[.*?\]\.filter\(\(card\) => \{.*?\}\);"
    content = re.sub(visible_cards_pattern, "", content, flags=re.DOTALL)

    with open(filepath, 'w') as f:
        f.write(content)
        
    print(f"Updated {filepath}")
