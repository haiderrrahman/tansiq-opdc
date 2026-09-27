const fs = require('fs');
const glob = require('glob');
const dirs = ['logistics', 'southern', 'central', 'western', 'middle-euphrates', 'tankers', 'private-transport', 'performance', 'department-followup'];

dirs.forEach(dir => {
    try {
        const content = fs.readFileSync(`src/app/departments/${dir}/page.tsx`, 'utf8');
        const matches = content.match(/<HomeCard[^>]*title="([^"]+)"[^>]*icon=\{<([A-Za-z]+)/g);
        console.log(`\n--- ${dir} ---`);
        if (matches) {
            matches.forEach(m => {
                const title = m.match(/title="([^"]+)"/)[1];
                const icon = m.match(/icon=\{<([A-Za-z]+)/)[1];
                console.log(`${icon}: ${title}`);
            });
        }
    } catch(e) {}
});
