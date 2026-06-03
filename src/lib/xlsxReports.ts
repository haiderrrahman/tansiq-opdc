import * as XLSX from 'xlsx';

export type XlsxField = { name: string; label: string; type?: string; total?: boolean };

const safeText = (value: any) => String(value ?? '');
const toNumber = (value: any) => Number(safeText(value).replace(/,/g, '').trim()) || 0;

export const sanitizeXlsxFileName = (name: string) =>
  safeText(name || 'report').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();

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

  const headers = fields.map((field) => field.label);
  
  const dataRows = sourceRows.map((row: any) => {
    return fields.map((field) => {
      const value = Array.isArray(row) ? row[fields.indexOf(field)] : row?.[field.name];
      if (field.type === 'number') {
        const valStr = String(value ?? '');
        if (valStr.trim() === '') return '';
        const num = Number(valStr.replace(/,/g, '').trim());
        return isNaN(num) ? valStr : num;
      }
      return String(value ?? '');
    });
  });

  const totalsMap = new Map<string, any>();
  if (Array.isArray(options.totals)) {
    options.totals.forEach((t: any) => {
      if (t && typeof t === 'object' && 'key' in t) totalsMap.set(t.key, t.value);
      else if (t && typeof t === 'object' && 'label' in t) totalsMap.set(t.label, t.value);
    });
  }
  
  const hasTotals = totalsMap.size > 0;
  let totalRow: any[] | null = null;
  if (hasTotals) {
    totalRow = fields.map((field, idx) => {
      if (idx === 0) return 'المجموع';
      const val = totalsMap.get(field.name) ?? totalsMap.get(field.label) ?? '';
      if (field.type === 'number') {
        const valStr = String(val ?? '');
        if (valStr.trim() === '') return '';
        const num = Number(valStr.replace(/,/g, '').trim());
        return isNaN(num) ? valStr : num;
      }
      return String(val ?? '');
    });
  }

  const aoa: any[][] = [];
  
  const title = options.title || 'شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي';
  const meta = options.meta || '';
  
  aoa.push([title]);
  if (meta) {
    aoa.push([meta]);
  }
  
  aoa.push(headers);
  
  if (dataRows.length > 0) {
    aoa.push(...dataRows);
  } else if (templateRows === 0) {
    aoa.push(['لا توجد بيانات']);
  }
  
  if (totalRow) {
    aoa.push(totalRow);
  }

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  if (!ws['!views']) ws['!views'] = [];
  ws['!views'].push({ rightToLeft: true });
  
  // Set column widths based on label lengths
  const wscols = fields.map(f => ({ wch: Math.max(15, f.label.length + 5) }));
  ws['!cols'] = wscols;

  XLSX.utils.book_append_sheet(wb, ws, (options.sheetName || 'Report').slice(0, 31));
  
  const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeXlsxFileName(options.fileName)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readReportWorkbook(file: File, fields: XlsxField[]) {
  const buffer = await file.arrayBuffer();
  
  // Read using SheetJS
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];
  
  const table = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' }) as any[][];
  const labels = fields.map((f) => f.label.trim());
  
  let headerIndex = table.findIndex((row) => 
    labels.filter((label) => row.some((cell) => String(cell).includes(label))).length >= Math.max(1, Math.min(3, labels.length))
  );
  if (headerIndex < 0) headerIndex = 0;
  
  const header = table[headerIndex] || [];
  const rows = table.slice(headerIndex + 1).filter((row) => row.some((cell) => cell && String(cell).trim() !== 'لا توجد بيانات' && String(cell).trim() !== ''));
  
  return { header, rows };
}

export function cellToFieldValue(value: any, type?: string) {
  if (type === 'number') return toNumber(value);
  return safeText(value).trim();
}
