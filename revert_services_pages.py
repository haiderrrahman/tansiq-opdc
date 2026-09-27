import glob, re

for file_path in glob.glob('src/app/departments/*/page.tsx'):
    with open(file_path, 'r') as f:
        content = f.read()

    dept_prefix = file_path.split('/')[-2].replace('-', '_')

    # Remove the whole activeTab === 'services' block
    # It starts with {activeTab === 'services' && !unauthorizedTab && (
    # And ends with )} before the next block.
    # Since regex can be tricky with HTML, I will just match it using DOTALL up to `)}` followed by another `{`
    
    # Simple regex to remove the block
    pattern_block = r"\s*\{activeTab === 'services' && !unauthorizedTab && \(\s*<div className=\{`rounded-\[2\.5rem\].*?</div\>\s*\)\}"
    content, count_block = re.subn(pattern_block, "", content, flags=re.DOTALL)

    if 'admin' not in file_path:
        # Revert canViewTab
        content = content.replace(f"canViewTab(`${{divisionConfig.permission.replace('_follow_up', '')}}_services`)", f"canViewTab(`${{divisionConfig.permission.replace('_follow_up', '')}}_${{activeTab}}`)")
        content = content.replace(f"canViewTab(`{dept_prefix}_services`)", f"canViewTab(`{dept_prefix}_${{activeTab}}`)")

    with open(file_path, 'w') as f:
        f.write(content)
    
    print(f"Reverted {file_path}: {count_block} blocks removed")
