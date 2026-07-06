const XLSX = require('xlsx');

const files = [
  '/Users/haiderrahman/Work/العمل في الدوام/الشعبة الجنوبية /موقف اسبوعي الاسبوع الاخير من شهر حزيران...2026 الفروع.xlsx',
  '/Users/haiderrahman/Work/العمل في الدوام/الشعبة الغربية/نموذج_فارغ_موقف تجهيز محطات تعبئة الوقود (حكومية + مشيدة) في الفروع التوزيعية_2026-06 2.xlsx',
  '/Users/haiderrahman/Work/العمل في الدوام/الشعبة الفرات الاوسط/موقف_تجهيز_محطات_الوقود_الاسبوع_الرابع_حزيران_2026-ارسال.xlsx',
  '/Users/haiderrahman/Work/العمل في الدوام/الشعبة المركزية/موقف تجهيز محطات التعبئة  22 الى 30 حزيران.xlsx'
];

let totalGov = 0;
let totalPriv = 0;
const branches = new Set();
const branchesMap = {};

for (const file of files) {
  const wb = XLSX.readFile(file);
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json(sheet, { header: 1 });
  
  let branchCol = -1;
  let govCol = -1;
  let privCol = -1;
  let prodCol = -1;
  
  for (let i = 0; i < 10; i++) {
    const row = data[i] || [];
    for (let j = 0; j < row.length; j++) {
      const val = String(row[j] || '').trim().replace(/\n/g, ' ');
      if (val.includes('الفرع') || val.includes('فروع')) branchCol = j;
      if (val.includes('المحطات الحكومية')) govCol = j;
      if (val.includes('المحطات الاهلية') || val.includes('المحطات المشيدة')) privCol = j;
      if (val.includes('المنتوج')) prodCol = j;
    }
  }

  let fileGov = 0;
  for (let i = 0; i < data.length; i++) {
    const row = data[i] || [];
    const branch = String(row[branchCol] || '').trim();
    const prod = String(row[prodCol] || '').trim();
    if (!branch || branch === 'الفرع التوزيعي' || branch.includes('المجموع') || branch.includes('الفروع')) continue;

    if (!branches.has(branch) && prod) {
      const gov = Number(row[govCol]) || 0;
      const priv = Number(row[privCol]) || 0;
      branches.add(branch);
      branchesMap[branch] = { gov, priv };
      totalGov += gov;
      totalPriv += priv;
      fileGov += gov;
    }
  }
}

console.log(`\nTotal Gov Stations across 15 branches: ${totalGov}`);
console.log(`Total Priv Stations across 15 branches: ${totalPriv}`);
console.log(`Unique branches (${branches.size}):`, Array.from(branches));
