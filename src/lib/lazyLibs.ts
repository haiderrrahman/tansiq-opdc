/**
 * تحميل مكتبات التصدير/الاستيراد الثقيلة (Excel / Word / ZIP) عند الحاجة فقط
 * بدل تحميلها مع كل صفحة — يقلل حجم الفتح الأول للنظام بأكثر من 1.5 ميغابايت.
 */
let excelP: Promise<any> | null = null;
let xlsxP: Promise<any> | null = null;
let zipP: Promise<any> | null = null;
let docxP: Promise<any> | null = null;

export function loadExcelJS(): Promise<typeof import('exceljs')> {
  if (!excelP) excelP = import('exceljs').then((m: any) => (m.Workbook ? m : m.default)).catch((e) => { excelP = null; throw e; });
  return excelP;
}
export function loadXLSX(): Promise<typeof import('xlsx')> {
  if (!xlsxP) xlsxP = import('xlsx').then((m: any) => (m.utils ? m : m.default)).catch((e) => { xlsxP = null; throw e; });
  return xlsxP;
}
export function loadJSZip(): Promise<typeof import('jszip')> {
  if (!zipP) zipP = import('jszip').then((m: any) => (typeof m.default === 'function' ? m.default : m)).catch((e) => { zipP = null; throw e; });
  return zipP;
}
export function loadDocx(): Promise<typeof import('docx')> {
  if (!docxP) docxP = import('docx').then((m: any) => (m.Document ? m : m.default)).catch((e) => { docxP = null; throw e; });
  return docxP;
}
export async function saveAs(data: Blob | string, fileName?: string): Promise<void> {
  const m: any = await import('file-saver');
  const fn = m.saveAs || m.default?.saveAs || m.default;
  fn(data, fileName);
}
/** تحميل مسبق بهدوء (مثلاً عند المرور على زر التصدير) */
export function preloadExportLibs() {
  loadExcelJS().catch(() => {});
  loadXLSX().catch(() => {});
}
