import glob
import re

for filepath in glob.glob('src/app/departments/*/page.tsx'):
    with open(filepath, 'r') as f:
        content = f.read()

    dept = filepath.split('/')[-2]

    # Find all HomeCard tags that still use `id="xxx"`
    # e.g. <HomeCard id="minister" title="تقارير السيد الوزير" icon={<FileText .../>} desc="..." bg="..." borderC="..." />
    # We want to replace id="xxx" with href="/departments/{dept}?tab=xxx" and remove bg, borderC, theme
    
    def replacer(match):
        full_tag = match.group(0)
        
        # extract id
        id_match = re.search(r'id="([^"]+)"', full_tag)
        if id_match:
            cid = id_match.group(1)
            full_tag = re.sub(r'id="[^"]+"', f'href="/departments/{dept}?tab={cid}"', full_tag)
            
        # remove bg, borderC, theme
        full_tag = re.sub(r'\s*bg=\{[^\}]+\}', '', full_tag)
        full_tag = re.sub(r'\s*bg="[^"]+"', '', full_tag)
        full_tag = re.sub(r'\s*borderC=\{[^\}]+\}', '', full_tag)
        full_tag = re.sub(r'\s*borderC="[^"]+"', '', full_tag)
        full_tag = re.sub(r'\s*theme=\{theme\}', '', full_tag)
        
        return full_tag

    pattern = r'<HomeCard\s+[^>]+>'
    content, count = re.subn(pattern, replacer, content)
    
    if count > 0:
        with open(filepath, 'w') as f:
            f.write(content)
        print(f"Fixed {count} HomeCards in {filepath}")

