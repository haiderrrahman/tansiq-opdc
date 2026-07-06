const XLSX = require('xlsx');
const file = '/Users/haiderrahman/Work/العمل في الدوام/الشعبة الفرات الاوسط/موقف_تجهيز_محطات_الوقود_الاسبوع_الرابع_حزيران_2026-ارسال.xlsx';
const wb = XLSX.readFile(file);
const sheet = wb.Sheets[wb.SheetNames[0]];
const data = XLSX.utils.sheet_to_json(sheet, { header: 1 });
for(let i=0; i<15; i++) {
  console.log(data[i]);
}
