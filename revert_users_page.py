import re

with open('src/app/users/page.tsx', 'r') as f:
    content = f.read()

replacements = {
    'admin': ('admin_archive', 'admin_instructions', 'admin_forms', 'admin_stationery'),
    'logistics': ('archive', 'logistics_instructions_circulars', 'logistics_forms', 'logistics_stationery'),
    'southern': ('southern_archive', 'southern_instructions_circulars', 'southern_forms', 'southern_stationery'),
    'middle_euphrates': ('middle_euphrates_archive', 'middle_euphrates_instructions_circulars', 'middle_euphrates_forms', 'middle_euphrates_stationery'),
    'central': ('central_archive', 'central_instructions_circulars', 'central_forms', 'central_stationery'),
    'western': ('western_archive', 'western_instructions_circulars', 'western_forms', 'western_stationery'),
    'tankers': ('tankers_archive', 'tankers_instructions_circulars', 'tankers_forms', 'tankers_stationery'),
    'private_transport': ('private_transport_archive', 'private_transport_instructions_circulars', 'private_transport_forms', 'private_transport_stationery'),
    'performance': ('performance_archive', 'performance_instructions_circulars', 'performance_forms', 'performance_stationery'),
}

for dept, (arch, inst, form, stat) in replacements.items():
    # find `{dept}_services`
    pattern = rf"(\{{\s*key:\s*'{dept}_services'.*?\n)"
    replacement = f"      {{ key: '{inst}', label: 'التعليمات والتعاميم', shortLabel: 'التعاميم', indent: 1 }},\n      {{ key: '{form}', label: 'ملء المعلومات', shortLabel: 'المعلومات', indent: 1 }},\n      {{ key: '{stat}', label: 'احتياجات الشعبة', shortLabel: 'الاحتياجات', indent: 1 }},\n"
    
    content, count = re.subn(pattern, replacement, content, flags=re.DOTALL)
    print(f"Reverted {dept} in users/page.tsx: {count} times")

with open('src/app/users/page.tsx', 'w') as f:
    f.write(content)
