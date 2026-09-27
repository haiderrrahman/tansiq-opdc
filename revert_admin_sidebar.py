import re

with open('src/components/DashboardLayout.tsx', 'r') as f:
    content = f.read()

pattern = r"(\s*)\{\(\['department_manager', 'deputy_manager_1', 'deputy_manager_2'\]\.includes\(currentRole\) \|\| canView\('admin_services'\)\) && \(\n\s*<NavItem theme=\{theme\} href=\"/departments/admin\?tab=services\" icon=\{<Layers className=\"w-5 h-5\"/>\} label=\"الخدمات\" active=\{currentTab === 'services'\} />\n\s*\)\}"
replacement = (
    r"\1{(['department_manager', 'deputy_manager_1', 'deputy_manager_2'].includes(currentRole) || canView('admin_instructions')) && <NavItem theme={theme} href=\"/departments/admin?tab=instructions_circulars\" icon={<BookOpen className=\"w-5 h-5 text-indigo-400\"/>} label=\"التعليمات والتعاميم\" active={currentTab === 'instructions_circulars'} />}\n"
    r"\1{(['department_manager', 'deputy_manager_1', 'deputy_manager_2'].includes(currentRole) || canView('admin_forms')) && <NavItem theme={theme} href=\"/departments/admin?tab=forms\" icon={<ClipboardList className=\"w-5 h-5 text-emerald-400\"/>} label=\"ملء المعلومات\" active={currentTab === 'forms'} />}\n"
    r"\1{(['department_manager', 'deputy_manager_1', 'deputy_manager_2'].includes(currentRole) || canView('admin_stationery')) && <NavItem theme={theme} href=\"/departments/admin?tab=stationery\" icon={<PenTool className=\"w-5 h-5 text-purple-400\"/>} label=\"احتياجات الشعبة\" active={currentTab === 'stationery'} />}"
)

content, count = re.subn(pattern, replacement, content)
print(f"Reverted admin sidebar: {count} times")

with open('src/components/DashboardLayout.tsx', 'w') as f:
    f.write(content)
