const fs = require('fs');
const files = ['southern', 'western', 'middle-euphrates', 'central'];
for (let file of files) {
  let path = `src/app/departments/${file}/page.tsx`;
  let content = fs.readFileSync(path, 'utf8');
  content = content.replace(/\}\} desc="" \/>/g, '}');
  fs.writeFileSync(path, content);
}
