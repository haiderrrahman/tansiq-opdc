export type XlsxField = { name: string; label: string; type?: string; total?: boolean };

const safeText = (value: any) => String(value ?? '');
const toNumber = (value: any) => Number(safeText(value).replace(/,/g, '').trim()) || 0;

export const sanitizeXlsxFileName = (name: string) =>
  safeText(name || 'report').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();

const htmlEscape = (value: any) => safeText(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const cellValue = (value: any, field?: XlsxField) => {
  if (field?.type === 'number') return value == null || value === '' ? '' : toNumber(value);
  return safeText(value);
};


const columnWidthCss = (field: XlsxField) => {
  const len = safeText(field.label || field.name).length;
  if (field.type === 'textarea') return Math.max(110, Math.min(210, len * 11));
  if (field.type === 'number') return Math.max(90, Math.min(135, len * 10));
  return Math.max(95, Math.min(180, len * 11));
};

const downloadBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export async function exportReportXlsx(options: {
  fileName: string;
  sheetName?: string;
  title: string;
  meta?: string;
  fields: XlsxField[];
  rows: any[];
  totals?: { label: string; value: any }[] | any[];
  templateRows?: number;
}) {
  const fields = Array.isArray(options.fields) && options.fields.length ? options.fields : [{ name: 'empty', label: 'البيان' }];
  const templateRows = Number(options.templateRows || 0);
  const sourceRows = templateRows > 0
    ? Array.from({ length: templateRows }, () => ({}))
    : Array.isArray(options.rows) ? options.rows : [];

  const rowsHtml = sourceRows.map((row: any) => {
    let rowClass = '';
    if (row?.division === 'المجموع الكلي' || row?.branch === 'المجموع الكلي للشعب') {
      rowClass = 'grand-total';
    } else if (String(row?.branch || '').startsWith('مجموع ')) {
      rowClass = 'sub-total';
    }

    const cells = fields.map((field) => {
      const value = Array.isArray(row) ? row[fields.indexOf(field)] : row?.[field.name];
      const v = cellValue(value, field);
      return `<td class="cell ${field.type === 'number' ? 'num' : ''}">${htmlEscape(v)}</td>`;
    }).join('');
    return `<tr class="${rowClass}">${cells}</tr>`;
  }).join('');

  const totalsMap = new Map<string, any>();
  if (Array.isArray(options.totals)) {
    options.totals.forEach((t: any) => {
      if (t && typeof t === 'object' && 'key' in t) totalsMap.set(t.key, t.value);
      else if (t && typeof t === 'object' && 'label' in t) totalsMap.set(t.label, t.value);
    });
  }
  const hasTotals = totalsMap.size > 0;
  const totalRow = hasTotals ? `<tr class="total">${fields.map((field, idx) => {
    const value = idx === 0 ? 'المجموع' : (totalsMap.get(field.name) ?? totalsMap.get(field.label) ?? '');
    return `<td class="cell ${field.type === 'number' ? 'num' : ''}">${htmlEscape(value)}</td>`;
  }).join('')}</tr>` : '';

  const colGroup = fields.map((field) => `<col style="width:${columnWidthCss(field)}px"/>`).join('');
  const headers = fields.map((field) => `<th>${htmlEscape(field.label)}</th>`).join('');
  const colSpan = fields.length;
  const sheetName = htmlEscape((options.sheetName || 'Report').slice(0, 31));
  const title = htmlEscape(options.title || 'شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي');
  const meta = htmlEscape(options.meta || '');

  const html = `<!DOCTYPE html>
<html dir="rtl" lang="ar" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<!--[if gte mso 9]><xml>
<x:ExcelWorkbook>
<x:ExcelWorksheets>
<x:ExcelWorksheet>
<x:Name>${sheetName}</x:Name>
<x:WorksheetOptions>
<x:DisplayRightToLeft/>
<x:Print>
<x:ValidPrinterInfo/>
<x:PaperSizeIndex>9</x:PaperSizeIndex>
<x:HorizontalResolution>300</x:HorizontalResolution>
<x:VerticalResolution>300</x:VerticalResolution>
</x:Print>
<x:PageSetup><x:Layout x:Orientation="Landscape"/></x:PageSetup>
<x:FitToPage/>
</x:WorksheetOptions>
</x:ExcelWorksheet>
</x:ExcelWorksheets>
</x:ExcelWorkbook>
</xml><![endif]-->
<style>
@page { size: A4 landscape; margin: 0.35in 0.25in 0.35in 0.25in; mso-page-orientation: landscape; }
html, body { direction: rtl; font-family: Arial, Tahoma, sans-serif; }
table.report { direction: rtl; width: 100%; border-collapse: collapse; table-layout: fixed; }
th, td { border: 1px solid #111827; text-align: center; vertical-align: middle; padding: 7px 5px; font-size: 13pt; font-weight: 700; line-height: 1.35; white-space: normal; mso-number-format:"\@"; }
th { background: #dbeafe; color: #111827; font-size: 13.5pt; font-weight: 900; }
.title { background: #1e3a8a; color: #ffffff; font-size: 18pt; font-weight: 900; text-align: center; padding: 10px; border: 1px solid #111827; }
.meta { background: #e0f2fe; color: #111827; font-size: 14pt; font-weight: 900; text-align: center; padding: 8px; border: 1px solid #111827; }
.total td, .grand-total td { background: #fef3c7; font-weight: 900; }
.sub-total td { background: #e0f2fe; font-weight: 900; }
.num { mso-number-format: "0"; }
</style>
</head>
<body dir="rtl">
<table class="report" dir="rtl">
${colGroup}
<tr><td class="title" colspan="${colSpan}">${title}</td></tr>
<tr><td class="meta" colspan="${colSpan}">${meta}</td></tr>
<tr>${headers}</tr>
${rowsHtml || `<tr><td colspan="${colSpan}">لا توجد بيانات</td></tr>`}
${totalRow}
</table>
</body>
</html>`;

  const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8' });
  downloadBlob(blob, `${sanitizeXlsxFileName(options.fileName)}.xls`);
}

const parseCsvLine = (line: string) => {
  const out: string[] = [];
  let cur = '';
  let inside = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inside && line[i + 1] === '"') { cur += '"'; i++; }
      else inside = !inside;
    } else if ((ch === ',' || ch === '\t' || ch === ';') && !inside) {
      out.push(cur.trim()); cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
};

const readText = async (file: File) => {
  const buffer = await file.arrayBuffer();
  const decoder = new TextDecoder('utf-8');
  let text = decoder.decode(buffer);
  if (text.includes('�')) {
    try { text = new TextDecoder('windows-1256').decode(buffer); } catch {}
  }
  return text.replace(/^\ufeff/, '');
};

export async function readReportWorkbook(file: File, fields: XlsxField[]) {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.xlsx')) {
    throw new Error('استيراد XLSX غير مدعوم بدون مكتبات خارجية. استخدم ملف Excel الفارغ الذي ينزله النظام بصيغة XLS أو احفظ الملف بصيغة HTML/XLS.');
  }
  const text = await readText(file);
  const labels = fields.map((f) => f.label.trim());

  if (/<table|<tr|<td|<th/i.test(text)) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(text, 'text/html');
    const tableRows = Array.from(doc.querySelectorAll('tr')).map((tr) =>
      Array.from(tr.querySelectorAll('th,td')).map((td) => (td.textContent || '').replace(/\s+/g, ' ').trim())
    ).filter((row) => row.some(Boolean));
    let headerIndex = tableRows.findIndex((row) => labels.filter((label) => row.includes(label)).length >= Math.max(1, Math.min(3, labels.length)));
    if (headerIndex < 0) headerIndex = 0;
    const header = tableRows[headerIndex] || [];
    const rows = tableRows.slice(headerIndex + 1).filter((row) => row.some((cell) => cell && cell !== 'لا توجد بيانات'));
    return { header, rows };
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const table = lines.map(parseCsvLine).filter((row) => row.some(Boolean));
  let headerIndex = table.findIndex((row) => labels.filter((label) => row.includes(label)).length >= Math.max(1, Math.min(3, labels.length)));
  if (headerIndex < 0) headerIndex = 0;
  return { header: table[headerIndex] || [], rows: table.slice(headerIndex + 1) };
}

export function cellToFieldValue(value: any, type?: string) {
  if (type === 'number') return toNumber(value);
  return safeText(value).trim();
}
