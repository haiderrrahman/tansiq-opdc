import glob, re

for file_path in ['src/app/departments/admin/page.tsx', 'src/app/departments/performance/page.tsx', 'src/app/departments/tankers/page.tsx']:
    with open(file_path, 'r') as f:
        content = f.read()

    # Match the block even if it doesn't have !unauthorizedTab
    pattern_block = r"\s*\{activeTab === 'services'.*?&& \(\s*<div className=\{`rounded-\[2\.5rem\].*?</div\>\s*\)\}"
    content, count_block = re.subn(pattern_block, "", content, flags=re.DOTALL)
    
    with open(file_path, 'w') as f:
        f.write(content)
    
    print(f"Reverted {file_path}: {count_block} blocks removed")
