const fs = require('fs');
const XLSX = require('xlsx');

const dir = '/Users/haiderrahman/Downloads/مواقف';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.xlsx'));

files.forEach(f => {
  const wb = XLSX.readFile(`${dir}/${f}`);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json(ws, { header: 1 });
  console.log('--- File:', f);
  if (data.length > 2) {
    console.log('Title:', data[0]?.[0]);
    console.log('Columns:', data[2]);
  }
});
