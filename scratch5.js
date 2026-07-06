const XLSX = require('xlsx');

const files = [
  '/Users/haiderrahman/Work/العمل في الدوام/الشعبة الجنوبية /موقف اسبوعي الاسبوع الاخير من شهر حزيران...2026 الفروع.xlsx',
  '/Users/haiderrahman/Work/العمل في الدوام/الشعبة الغربية/نموذج_فارغ_موقف تجهيز محطات تعبئة الوقود (حكومية + مشيدة) في الفروع التوزيعية_2026-06 2.xlsx',
  '/Users/haiderrahman/Work/العمل في الدوام/الشعبة الفرات الاوسط/موقف_تجهيز_محطات_الوقود_الاسبوع_الرابع_حزيران_2026-ارسال.xlsx',
  '/Users/haiderrahman/Work/العمل في الدوام/الشعبة المركزية/موقف تجهيز محطات التعبئة  22 الى 30 حزيران.xlsx'
];

for (const file of files) {
  const wb = XLSX.readFile(file);
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json(sheet, { header: 1 });
  
  console.log(`\nFile: ${file.split('/').pop()}`);
  for (let i = 0; i < 5; i++) {
    console.log(`Row ${i}:`, data[i]);
  }
}
