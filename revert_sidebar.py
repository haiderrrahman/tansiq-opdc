import re

with open('src/components/DashboardLayout.tsx', 'r') as f:
    content = f.read()

replacements = {
    'logistics': ('logistics_instructions_circulars', 'logistics_forms', 'logistics_stationery'),
    'performance': ('performance_instructions_circulars', 'performance_forms', 'performance_stationery'),
    'private-transport': ('private_transport_instructions_circulars', 'private_transport_forms', 'private_transport_stationery'),
    'tankers': ('tankers_instructions_circulars', 'tankers_forms', 'tankers_stationery'),
    'admin': ('admin_instructions', 'admin_forms', 'admin_stationery'),
}

for dept, (inst, form, stat) in replacements.items():
    dept_key = dept.replace('-', '_')
    # Find `canView('{dept_key}_services')` line
    pattern = rf"(\s*)\{{canView\('{dept_key}_services'\) && <NavItem theme={{theme}} href=\"/departments/{dept}\?tab=services\"[^\n]*\n"
    
    replacement = (
        rf"\1{{canView('{inst}') && <NavItem theme={{theme}} href=\"/departments/{dept}?tab=instructions_circulars\" icon={{<BookOpen className=\"w-5 h-5 text-indigo-400\"/>}} label=\"التعليمات والتعاميم\" active={{currentTab === 'instructions_circulars'}} />}}\n"
        rf"\1{{canView('{form}') && <NavItem theme={{theme}} href=\"/departments/{dept}?tab=forms\" icon={{<ClipboardList className=\"w-5 h-5 text-emerald-400\"/>}} label=\"ملء المعلومات\" active={{currentTab === 'forms'}} />}}\n"
        rf"\1{{canView('{stat}') && <NavItem theme={{theme}} href=\"/departments/{dept}?tab=stationery\" icon={{<PenTool className=\"w-5 h-5 text-purple-400\"/>}} label=\"احتياجات الشعبة\" active={{currentTab === 'stationery'}} />}}\n"
    )
    
    content, count = re.subn(pattern, replacement, content, flags=re.DOTALL)
    print(f"Reverted {dept} sidebar: {count} times")

# For the follow_up divisions (southern, middle, central, western)
pattern = rf"(\s*)\{{canView\(`\${{divisionConfig\.permission\.replace\('_follow_up', ''\)}}_services`\) && <NavItem theme={{theme}} href={{`\${{divisionConfig\.path}}\?tab=services`}}[^\n]*\n"

replacement = (
    rf"\1{{canView(`${{divisionConfig.permission.replace('_follow_up', '')}}_instructions_circulars`) && <NavItem theme={{theme}} href={{`${{divisionConfig.path}}?tab=instructions_circulars`}} icon={{<BookOpen className=\"w-5 h-5 text-indigo-400\"/>}} label=\"التعليمات والتعاميم\" active={{currentTab === 'instructions_circulars'}} />}}\n"
    rf"\1{{canView(`${{divisionConfig.permission.replace('_follow_up', '')}}_forms`) && <NavItem theme={{theme}} href={{`${{divisionConfig.path}}?tab=forms`}} icon={{<ClipboardList className=\"w-5 h-5 text-emerald-400\"/>}} label=\"ملء المعلومات\" active={{currentTab === 'forms'}} />}}\n"
    rf"\1{{canView(`${{divisionConfig.permission.replace('_follow_up', '')}}_stationery`) && <NavItem theme={{theme}} href={{`${{divisionConfig.path}}?tab=stationery`}} icon={{<PenTool className=\"w-5 h-5 text-purple-400\"/>}} label=\"احتياجات الشعبة\" active={{currentTab === 'stationery'}} />}}\n"
)

content, count = re.subn(pattern, replacement, content, flags=re.DOTALL)
print(f"Reverted follow_up divisions sidebar: {count} times")

with open('src/components/DashboardLayout.tsx', 'w') as f:
    f.write(content)
