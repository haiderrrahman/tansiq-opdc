import * as ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { BranchReportConfig, normalizeMonthKey } from './branchReports';
import { auth } from '@/lib/firebase';
import { logActivity } from '@/lib/activityLog';

export type XlsxField = { name: string; label: string; type?: string; total?: boolean; aliases?: string[] };

export interface DetectedMonthInfo {
  monthKey: string;     // e.g. "2026-07"
  year: string;         // e.g. "2026"
  monthNum: string;     // e.g. "07"
  arabicName: string;   // e.g. "تموز"
  monthLabel: string;   // e.g. "تموز 2026"
  source: 'filename' | 'sheet_name' | 'content_text' | 'cell_date' | 'fallback';
}

export const ARABIC_MONTHS = [
  { names: ['كانون الثاني', 'يناير'], num: '01', label: 'كانون الثاني' },
  { names: ['شباط', 'فبراير'], num: '02', label: 'شباط' },
  { names: ['آذار', 'اذار', 'مارس'], num: '03', label: 'آذار' },
  { names: ['نيسان', 'ابريل', 'أبريل'], num: '04', label: 'نيسان' },
  { names: ['أيار', 'ايار', 'مايس', 'مايو'], num: '05', label: 'أيار / مايس' },
  { names: ['حزيران', 'يونيو'], num: '06', label: 'حزيران' },
  { names: ['تموز', 'يوليو'], num: '07', label: 'تموز' },
  { names: ['آب', 'اب', 'اغسطس', 'أغسطس'], num: '08', label: 'آب' },
  { names: ['أيلول', 'ايلول', 'سبتمبر'], num: '09', label: 'أيلول' },
  { names: ['تشرين الأول', 'تشرين الاول', 'اكتوبر', 'أكتوبر'], num: '10', label: 'تشرين الأول' },
  { names: ['تشرين الثاني', 'نوفمبر'], num: '11', label: 'تشرين الثاني' },
  { names: ['كانون الأول', 'كانون الاول', 'ديسمبر'], num: '12', label: 'كانون الأول' }
];

export function formatArabicMonthYear(monthKey: string): string {
  if (!monthKey) return '';
  const [y, m] = monthKey.split('-');
  if (!y || !m) return monthKey;
  const match = ARABIC_MONTHS.find(x => x.num === m);
  return `${match ? match.label : `شهر ${m}`} ${y}`;
}

export function extractMonthInfoFromText(text: any, fallbackYear?: string): DetectedMonthInfo | null {
  if (!text) return null;
  const str = String(text).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).trim();
  if (!str) return null;

  const yrMatch = str.match(/20[2-3][0-9]/);
  const year = yrMatch ? yrMatch[0] : (fallbackYear || new Date().getFullYear().toString());

  // 1. فحص أسماء الأشهر العربية
  for (const m of ARABIC_MONTHS) {
    for (const name of m.names) {
      if (str.includes(name)) {
        return {
          monthKey: `${year}-${m.num}`,
          year,
          monthNum: m.num,
          arabicName: m.label,
          monthLabel: `${m.label} ${year}`,
          source: 'content_text'
        };
      }
    }
  }

  // 2. فحص "شهر X" بالأرقام (مثل: شهر 7، شهر 07)
  const monthWordMatch = str.match(/(?:شهر|ش)\s*(\d{1,2})/);
  if (monthWordMatch) {
    const rawNum = parseInt(monthWordMatch[1], 10);
    if (rawNum >= 1 && rawNum <= 12) {
      const mNum = String(rawNum).padStart(2, '0');
      const m = ARABIC_MONTHS.find(x => x.num === mNum);
      return {
        monthKey: `${year}-${mNum}`,
        year,
        monthNum: mNum,
        arabicName: m ? m.label : `شهر ${mNum}`,
        monthLabel: `${m ? m.label : `شهر ${mNum}`} ${year}`,
        source: 'content_text'
      };
    }
  }

  // 3. صيغة YYYY-MM أو YYYY/MM
  const iso1 = str.match(/(20[2-3][0-9])[-/.](0?[1-9]|1[0-2])(?![0-9])/);
  if (iso1) {
    const y = iso1[1];
    const mNum = iso1[2].padStart(2, '0');
    const m = ARABIC_MONTHS.find(x => x.num === mNum);
    return {
      monthKey: `${y}-${mNum}`,
      year: y,
      monthNum: mNum,
      arabicName: m ? m.label : `شهر ${mNum}`,
      monthLabel: `${m ? m.label : `شهر ${mNum}`} ${y}`,
      source: 'content_text'
    };
  }

  // 4. صيغة MM-YYYY أو MM/YYYY
  const iso2 = str.match(/(^|[^0-9])(0?[1-9]|1[0-2])[-/.](20[2-3][0-9])(?![0-9])/);
  if (iso2) {
    const y = iso2[3];
    const mNum = iso2[2].padStart(2, '0');
    const m = ARABIC_MONTHS.find(x => x.num === mNum);
    return {
      monthKey: `${y}-${mNum}`,
      year: y,
      monthNum: mNum,
      arabicName: m ? m.label : `شهر ${mNum}`,
      monthLabel: `${m ? m.label : `شهر ${mNum}`} ${y}`,
      source: 'content_text'
    };
  }

  return null;
}

export const cleanArabicHeader = (s: any) => String(s || '')
  .replace(/\s+/g, ' ')
  .replace(/[إأآا]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي')
  .replace(/[\u200B-\u200D\uFEFF]/g, '')
  .trim()
  .toLowerCase();

const safeText = (value: any) => String(value ?? '');

export const toNumber = (value: any) => {
  if (value == null || value === '') return 0;
  const s = safeText(value).replace(/\s+/g, '').replace(/,/g, '');
  const cleaned = cleanArabicHeader(s);
  if (['لايوجد', 'لا_يوجد', 'لاتوجد', 'ــــــــ', '-', 'لايوجد.', 'لايوجد '].includes(cleaned)) return 0;
  // convert eastern arabic numerals to western
  const normalizedDigits = s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString()).replace(/%/g, '').replace(/٪/g, '');
  const n = parseFloat(normalizedDigits);
  return isNaN(n) ? 0 : n;
};

export const sanitizeXlsxFileName = (name: string) =>
  safeText(name || 'report').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();

const cellValue = (value: any, field?: XlsxField) => {
  if (field?.type === 'number') return value == null || value === '' ? '' : toNumber(value);
  return safeText(value);
};

const columnWidth = (field: XlsxField) => {
  const len = safeText(field.label || field.name).length;
  if (field.type === 'textarea') return Math.max(25, Math.min(50, len * 2));
  if (field.type === 'number') return Math.max(15, Math.min(25, len * 1.5));
  return Math.max(18, Math.min(40, len * 1.8));
};

function applyStylesToSheet(worksheet: ExcelJS.Worksheet, fields: XlsxField[], title: string, meta: string) {
  worksheet.views = [{ rightToLeft: true }];
  
  worksheet.columns = fields.map(f => ({ width: columnWidth(f) }));

  worksheet.mergeCells(1, 1, 1, fields.length);
  const titleCell = worksheet.getCell(1, 1);
  titleCell.value = title || 'شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي';
  titleCell.font = { name: 'Arial', size: 18, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  titleCell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
  worksheet.getRow(1).height = 45;

  worksheet.mergeCells(2, 1, 2, fields.length);
  const metaCell = worksheet.getCell(2, 1);
  metaCell.value = meta || '';
  metaCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FF111827' } };
  metaCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
  metaCell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  metaCell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };

  const headerRow = worksheet.getRow(3);
  fields.forEach((field, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = field.label;
    cell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FF111827' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
  });
  headerRow.height = 30;
}

function addDataRowsToSheet(worksheet: ExcelJS.Worksheet, fields: XlsxField[], rows: any[], totalsMap?: Map<string, any>) {
  let startRow = 4;
  
  if (rows.length === 0 && !totalsMap) {
    const emptyRow = worksheet.getRow(startRow);
    const cell = emptyRow.getCell(1);
    cell.value = 'لا توجد بيانات';
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    worksheet.mergeCells(startRow, 1, startRow, fields.length);
    startRow++;
  } else {
    const firstRowIndex = startRow;
    rows.forEach(row => {
      const isGrandTotal = row?.division === 'المجموع الكلي' || row?.branch === 'المجموع الكلي للشعب';
      const isSubTotal = String(row?.branch || '').startsWith('مجموع ');
      
      const r = worksheet.getRow(startRow);
      fields.forEach((field, idx) => {
        const value = Array.isArray(row) ? row[fields.indexOf(field)] : row?.[field.name];
        const cell = r.getCell(idx + 1);
        cell.value = cellValue(value, field);
        
        if (isGrandTotal) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
        else if (isSubTotal) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
        
        cell.font = { name: 'Arial', size: 13, bold: isGrandTotal || isSubTotal, color: { argb: 'FF111827' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        if (field.type === 'number') cell.numFmt = '#,##0';
      });
      startRow++;
    });

    const mergeableKeys = ['division', 'branch', 'gasOutlets', 'gasOilOutlets', 'whiteOilOutlets', 'govStations', 'privateStations'];
    
    if (rows.length > 0) {
      // Create a grouping key for each row to ensure we only merge if parent grouping also matches
      // For division, the key is division. For branch, it is division + branch.
      // For others, it's division + branch + value.
      
      mergeableKeys.forEach(key => {
        const fieldIdx = fields.findIndex(f => f.name === key);
        if (fieldIdx < 0) return;

        let mergeStart = 0;
        const getGroupKey = (row: any) => {
          const div = String(Array.isArray(row) ? row[fields.findIndex(f => f.name === 'division')] : row?.division ?? '').trim();
          const brn = String(Array.isArray(row) ? row[fields.findIndex(f => f.name === 'branch')] : row?.branch ?? '').trim();
          const val = String(Array.isArray(row) ? row[fieldIdx] : row?.[key] ?? '').trim();
          if (key === 'division') return div;
          if (key === 'branch') return `${div}-${brn}`;
          return `${div}-${brn}-${val}`;
        };

        let currentGroupKey = getGroupKey(rows[0]);
        let currentVal = String(Array.isArray(rows[0]) ? rows[0][fieldIdx] : rows[0]?.[key] ?? '').trim();
        
        const doMerge = (start: number, end: number) => {
          if (end - start > 0 && currentVal && !currentVal.includes('المجموع') && !currentVal.startsWith('مجموع')) {
            worksheet.mergeCells(firstRowIndex + start, fieldIdx + 1, firstRowIndex + end, fieldIdx + 1);
          }
        };

        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          const groupKey = getGroupKey(row);
          const val = String(Array.isArray(row) ? row[fieldIdx] : row?.[key] ?? '').trim();
          
          if (groupKey !== currentGroupKey || val !== currentVal) {
            doMerge(mergeStart, i - 1);
            currentGroupKey = groupKey;
            currentVal = val;
            mergeStart = i;
          }
        }
        doMerge(mergeStart, rows.length - 1);
      });
    }
  }

  if (totalsMap && totalsMap.size > 0) {
    const r = worksheet.getRow(startRow);
    fields.forEach((field, idx) => {
      const cell = r.getCell(idx + 1);
      cell.value = idx === 0 ? 'المجموع' : (totalsMap.get(field.name) ?? totalsMap.get(field.label) ?? '');
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
      cell.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FF111827' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
      if (field.type === 'number' && typeof cell.value === 'number') cell.numFmt = '#,##0';
    });
  }
}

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
  const workbook = new ExcelJS.Workbook();
  const sheetName = sanitizeXlsxFileName(options.sheetName || 'Report').slice(0, 31);
  const worksheet = workbook.addWorksheet(sheetName);

  const fields = Array.isArray(options.fields) && options.fields.length ? options.fields : [{ name: 'empty', label: 'البيان' }];
  const templateRowsCount = Number(options.templateRows || 0);
  const sourceRows = templateRowsCount > 0
    ? Array.from({ length: templateRowsCount }, () => ({}))
    : Array.isArray(options.rows) ? options.rows : [];

  const totalsMap = new Map<string, any>();
  if (Array.isArray(options.totals)) {
    options.totals.forEach((t: any) => {
      if (t && typeof t === 'object' && 'key' in t) totalsMap.set(t.key, t.value);
      else if (t && typeof t === 'object' && 'label' in t) totalsMap.set(t.label, t.value);
    });
  }

  applyStylesToSheet(worksheet, fields, options.title, options.meta || '');
  addDataRowsToSheet(worksheet, fields, sourceRows, totalsMap.size > 0 ? totalsMap : undefined);

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `${sanitizeXlsxFileName(options.fileName)}.xlsx`);

  try {
    const currentUser = auth.currentUser;
    let cachedUser: any = null;
    if (typeof window !== 'undefined' && currentUser?.uid) {
      const cached = localStorage.getItem(`opdc_profile_${currentUser.uid}`);
      if (cached) {
        try { cachedUser = JSON.parse(cached); } catch {}
      }
    }
    const logUser = cachedUser ? { uid: currentUser?.uid, ...cachedUser } : currentUser;
    if (logUser) {
      await logActivity(
        logUser,
        'تصدير إكسل',
        `تم تصدير ملف إكسل: "${options.title || options.fileName}" (${templateRowsCount > 0 ? 'نموذج فارغ' : 'بيانات الموقف'})`,
        {
          fileName: options.fileName,
          title: options.title,
          rowsCount: sourceRows.length,
          isTemplate: templateRowsCount > 0,
        }
      );
    }
  } catch (logErr) {
    console.warn('Excel export activity log failed:', logErr);
  }
}

const delay = (ms: number) => new Promise(res => setTimeout(res, ms));

export async function exportAllEmptyReportsXlsx(divisionTitle: string, reports: BranchReportConfig[], branches: string[] = []) {
  const currentDate = new Date();
  const currentMonth = currentDate.getMonth() + 1;
  const currentYear = currentDate.getFullYear();
  
  const currentMonthStr = String(currentMonth).padStart(2, '0');
  
  for (const report of reports) {
    const workbook = new ExcelJS.Workbook();
    const sheetName = sanitizeXlsxFileName(report.title).slice(0, 31);
    const worksheet = workbook.addWorksheet(sheetName);
    
    // Add realistic meta like the individual reports
    const meta = `شعبة متابعة ${divisionTitle.replace('شعبة متابعة', '').trim()} | شهر ${currentYear}-${currentMonthStr}`;
    const title = `شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي / ${divisionTitle} / ${report.title} / شهر ${currentYear}-${currentMonthStr}`;
    
    applyStylesToSheet(worksheet, report.fields, title, meta);
    
    const rows = branches.length > 0 
      ? branches.map(branch => ({ branch })) 
      : Array.from({ length: 5 }, () => ({}));
      
    const dummyTotals = new Map<string, any>();
    dummyTotals.set('dummy', '');
      
    addDataRowsToSheet(worksheet, report.fields, rows, dummyTotals);
    
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const fileName = `نموذج_فارغ_${sanitizeXlsxFileName(report.title)}_${currentYear}-${currentMonthStr}.xlsx`;
    saveAs(blob, fileName);
    
    // Delay to prevent browser from blocking multiple rapid downloads
    await delay(300);
  }

  try {
    const currentUser = auth.currentUser;
    let cachedUser: any = null;
    if (typeof window !== 'undefined' && currentUser?.uid) {
      const cached = localStorage.getItem(`opdc_profile_${currentUser.uid}`);
      if (cached) {
        try { cachedUser = JSON.parse(cached); } catch {}
      }
    }
    const logUser = cachedUser ? { uid: currentUser?.uid, ...cachedUser } : currentUser;
    if (logUser) {
      await logActivity(
        logUser,
        'تصدير إكسل (نماذج فارغة)',
        `تم تنزيل جميع النماذج الفارغة لشعبة: ${divisionTitle}`,
        { divisionTitle, reportsCount: reports.length }
      );
    }
  } catch {}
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
  if (text.includes('')) {
    try { text = new TextDecoder('windows-1256').decode(buffer); } catch {}
  }
  return text.replace(/^\ufeff/, '');
};

export async function readReportWorkbook(file: File | any, fields: XlsxField[]): Promise<{ header: string[]; rows: any[][]; detectedMonth?: string | null; isTransposed?: boolean; sheetNames?: string[] }> {
  const lower = String(file?.name || '').toLowerCase();
  const labels = fields.map((f) => cleanArabicHeader(f.label));

  const getBuffer = async () => {
    if (typeof file?.arrayBuffer === 'function') return await file.arrayBuffer();
    if (Buffer.isBuffer(file)) return file;
    if (file instanceof Uint8Array) return file.buffer;
    return Buffer.from(file || '');
  };

  const KNOWN_BRANCHES = [
    'بابل', 'الديوانية', 'كربلاء المقدسة', 'كربلاء', 'النجف الاشرف', 'النجف', 'المثنى',
    'البصرة', 'ميسان', 'ذي قار', 'واسط', 'بغداد', 'الانبار', 'صلاح الدين', 'نينوى', 'ديالى', 'كركوك'
  ];

  const detectMonth = (allRows: any[][]): string | null => {
    for (let r = 0; r < Math.min(10, allRows.length); r++) {
      const text = (allRows[r] || []).map(safeText).join(' ');
      const info = extractMonthInfoFromText(text);
      if (info) return info.monthKey;
      const norm = normalizeMonthKey(text);
      if (norm && norm !== 'all') return norm;
      const m = text.match(/(?:شهر\s*)?(\d{4})[-/](0?[1-9]|1[0-2])/);
      if (m) {
        return `${m[1]}-${m[2].padStart(2, '0')}`;
      }
    }
    return null;
  };

  const tryHandleTransposed = (rawRows: any[][], detectedMonth: string | null) => {
    // Check if any of the top 5 rows has >= 3 branch names as column headers
    for (let r = 0; r < Math.min(5, rawRows.length); r++) {
      const row = rawRows[r] || [];
      const rowCleaned = row.map(cleanArabicHeader);
      const branchIndices: { col: number; branch: string }[] = [];
      
      rowCleaned.forEach((cell, colIdx) => {
        const found = KNOWN_BRANCHES.find(b => cell === cleanArabicHeader(b) || (cell.length > 2 && cell.includes(cleanArabicHeader(b))));
        if (found) {
          // Standardize branch label
          const stdBranch = found.includes('كربلاء') ? 'كربلاء المقدسة' : found.includes('النجف') ? 'النجف الاشرف' : found;
          branchIndices.push({ col: colIdx, branch: stdBranch });
        }
      });

      if (branchIndices.length >= 3) {
        // Transposed table detected! Pivot columns to rows
        const header = ['الفرع', 'عدد الموظفين المعتقلين', 'اسم الموظف والتفاصيل', 'تاريخ التوقيف أو الاعتقال', 'الملاحظات'];
        const rows: any[][] = [];

        branchIndices.forEach(({ col, branch }) => {
          let branchHasEntries = false;

          for (let dataRowIdx = r + 1; dataRowIdx < rawRows.length; dataRowIdx++) {
            const rawVal = safeText(rawRows[dataRowIdx]?.[col] || '').trim();
            if (!rawVal) continue;
            
            const cleaned = cleanArabicHeader(rawVal);
            if (['لايوجد', 'لا_يوجد', 'لاتوجد', 'ــــــــ', '-', 'صفر'].includes(cleaned)) {
              if (!branchHasEntries) {
                rows.push([branch, 0, '', '', 'لا يوجد']);
                branchHasEntries = true;
              }
            } else {
              let count = 1;
              let details = rawVal;
              let date = '';
              // Extract date if present e.g. 2025/12/5 or 2025-12-05
              const dateMatch = rawVal.match(/(\d{4}[-/]\d{1,2}[-/]\d{1,2})/);
              if (dateMatch) {
                date = dateMatch[1];
                details = rawVal.replace(dateMatch[0], '').replace(/تاريخ\s*(?:التوقيف|الاعتقال)?\s*:?/g, '').trim();
              }
              rows.push([branch, count, details, date, '']);
              branchHasEntries = true;
            }
          }

          if (!branchHasEntries) {
            rows.push([branch, 0, '', '', 'لا يوجد']);
          }
        });

        return { header, rows, detectedMonth, isTransposed: true };
      }
    }
    return null;
  };

  // 1. First try with SheetJS XLSX (handles .xlsx, .xls, .csv seamlessly)
  try {
    const arrayBuffer = await getBuffer();
    const wb = XLSX.read(arrayBuffer, { type: 'array', cellDates: true });
    if (wb && wb.SheetNames && wb.SheetNames.length > 0) {
      const sheetName = wb.SheetNames[0];
      const ws = wb.Sheets[sheetName];
      if (ws && ws['!merges']) {
        ws['!merges'].forEach((range: any) => {
          const topCellAddress = XLSX.utils.encode_cell(range.s);
          const topCell = ws[topCellAddress];
          if (topCell && topCell.v !== undefined && topCell.v !== null) {
            for (let R = range.s.r; R <= range.e.r; ++R) {
              for (let C = range.s.c; C <= range.e.c; ++C) {
                if (R === range.s.r && C === range.s.c) continue;
                const cellAddress = XLSX.utils.encode_cell({ r: R, c: C });
                if (!ws[cellAddress] || ws[cellAddress].v === undefined || ws[cellAddress].v === '') {
                  ws[cellAddress] = { ...topCell };
                }
              }
            }
          }
        });
      }
      const rawRows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      if (rawRows && rawRows.length > 0) {
        const detectedMonth = detectMonth(rawRows);
        const transposed = tryHandleTransposed(rawRows, detectedMonth);
        if (transposed) return transposed;

        // Find header row matching field labels or aliases using cleanArabicHeader
        let headerIndex = rawRows.findIndex((row) => {
          const rowCleaned = (row || []).map(cleanArabicHeader);
          const matchCount = labels.filter(label => rowCleaned.includes(label)).length;
          const aliasMatchCount = fields.filter(f => f.aliases && f.aliases.some(a => rowCleaned.includes(cleanArabicHeader(a)))).length;
          return (matchCount + aliasMatchCount) >= Math.max(1, Math.min(2, labels.length));
        });

        if (headerIndex >= 0) {
          let header = (rawRows[headerIndex] || []).map(cleanArabicHeader);
          let dataStartIndex = headerIndex + 1;

          // فحص وجود صف عناوين فرعي مدمج أسفل الهيدر (مثل: معامل الطابوق -> الكمية المجهزة)
          const nextRow = rawRows[headerIndex + 1] || [];
          const nextRowCleaned = nextRow.map(cleanArabicHeader);
          const nextRowHasSubHeaders = nextRowCleaned.some((c: string) => 
            ['الكلي', 'المجهزه', 'المجهزة', 'الكميه', 'الكمية', 'المنفذ', 'العامله', 'العاملة', 'سعه', 'سعة', 'حجم', 'لتر', 'طن'].some(w => c && c.includes(w))
          );

          if (nextRowHasSubHeaders && rawRows.length > headerIndex + 2) {
            header = header.map((h, cIdx) => {
              const subH = nextRowCleaned[cIdx] || '';
              if (!h) return subH;
              if (!subH || h === subH) return h;
              return `${h} ${subH}`.trim();
            });
            dataStartIndex = headerIndex + 2;
          }

          const rows = rawRows.slice(dataStartIndex).filter(r => r && r.some((c: any) => c !== '' && c !== null && c !== undefined && c !== 'لا توجد بيانات'));
          return { header, rows, detectedMonth, isTransposed: false, sheetNames: wb.SheetNames };
        }
      }
    }
  } catch (err) {
    console.warn('SheetJS read fallback:', err);
  }

  // 2. Fallback to ExcelJS for .xlsx
  if (!lower || lower.endsWith('.xlsx')) {
    try {
      const arrayBuffer = await getBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(arrayBuffer);
      const worksheet = workbook.worksheets[0];
      if (worksheet) {
        const tableRows: string[][] = [];
        worksheet.eachRow((row) => {
          const rowData: string[] = [];
          row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
            let val = cell.value;
            if (cell.isMerged && cell.master) val = cell.master.value;
            if (val && typeof val === 'object') {
              if ('result' in val) val = (val as any).result;
              else if ('richText' in val) val = (val as any).richText.map((t: any) => t.text).join('');
            }
            if (val instanceof Date) val = val.toISOString().slice(0, 10);
            rowData[colNumber - 1] = val !== null && val !== undefined ? String(val) : '';
          });
          tableRows.push(rowData);
        });

        const detectedMonth = detectMonth(tableRows);
        const transposed = tryHandleTransposed(tableRows, detectedMonth);
        if (transposed) return transposed;

        let headerIndex = tableRows.findIndex((row) => {
          const rowCleaned = (row || []).map(cleanArabicHeader);
          const matchCount = labels.filter(label => rowCleaned.includes(label)).length;
          const aliasMatchCount = fields.filter(f => f.aliases && f.aliases.some(a => rowCleaned.includes(cleanArabicHeader(a)))).length;
          return (matchCount + aliasMatchCount) >= Math.max(1, Math.min(2, labels.length));
        });
        if (headerIndex < 0) headerIndex = 0;
        const header = (tableRows[headerIndex] || []).map(cleanArabicHeader);
        const rows = tableRows.slice(headerIndex + 1).filter((row) => row.some((cell) => cell && cell !== 'لا توجد بيانات'));
        return { header, rows, detectedMonth, isTransposed: false, sheetNames: workbook.worksheets.map(w => w.name) };
      }
    } catch (err) {
      console.warn('ExcelJS read fallback:', err);
    }
  }

  // 3. Fallback for text/HTML/CSV
  const text = await readText(file);
  if (/<table|<tr|<td|<th/i.test(text)) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(text, 'text/html');
    const tableRows = Array.from(doc.querySelectorAll('tr')).map((tr) =>
      Array.from(tr.querySelectorAll('th,td')).map((td) => cleanArabicHeader(td.textContent || ''))
    ).filter((row) => row.some(Boolean));
    const detectedMonth = detectMonth(tableRows);
    const transposed = tryHandleTransposed(tableRows, detectedMonth);
    if (transposed) return transposed;

    let headerIndex = tableRows.findIndex((row) => labels.filter((label) => row.includes(label)).length >= 1);
    if (headerIndex < 0) headerIndex = 0;
    const header = tableRows[headerIndex] || [];
    const rows = tableRows.slice(headerIndex + 1).filter((row) => row.some((cell) => cell && cell !== 'لا توجد بيانات'));
    return { header, rows, detectedMonth, isTransposed: false };
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const table = lines.map(parseCsvLine).filter((row) => row.some(Boolean));
  const detectedMonth = detectMonth(table);
  const transposed = tryHandleTransposed(table, detectedMonth);
  if (transposed) return transposed;

  let headerIndex = table.findIndex((row) => labels.filter((label) => row.includes(label)).length >= 1);
  if (headerIndex < 0) headerIndex = 0;
  return { header: table[headerIndex] || [], rows: table.slice(headerIndex + 1), detectedMonth, isTransposed: false };
}

export function cellToFieldValue(value: any, type?: string) {
  if (type === 'number') return toNumber(value);
  return safeText(value).trim();
}

/**
 * دالة ذكية وشاملة لقراءة أي ملف إكسل وتحويله إلى كائنات جاهزة لقواعد البيانات ومطابقة حقول الموقف
 */
export async function parseExcelFileForFields(file: File, fields: XlsxField[]): Promise<any[]> {
  const { header, rows } = await readReportWorkbook(file, fields);
  const normalizedHeaders = (header || []).map(cleanArabicHeader);

  const parsedItems: any[] = [];

  for (const row of rows || []) {
    const item: Record<string, any> = {};
    let hasData = false;

    fields.forEach((field) => {
      let idx = normalizedHeaders.indexOf(cleanArabicHeader(field.label));
      if (idx === -1 && field.aliases) {
        idx = normalizedHeaders.findIndex(h => field.aliases!.some(a => cleanArabicHeader(a) === h));
      }
      let val = idx >= 0 ? row[idx] : '';
      if (val && typeof val === 'object' && 'richText' in val) {
        val = (val as any).richText.map((t: any) => t.text).join('');
      }
      const finalVal = cellToFieldValue(val, field.type);
      item[field.name] = finalVal;
      if (finalVal !== '' && finalVal !== null && finalVal !== undefined && finalVal !== 0 && finalVal !== '0') {
        hasData = true;
      }
    });

    if (hasData) {
      parsedItems.push(item);
    }
  }

  return parsedItems;
}

/**
 * دالة ذكية تقرأ ملف الإكسل وتستخرج السجلات والشهر المكتشف تلقائياً
 * تبحث في: اسم الملف، أسماء الشيتات، ترويسات ومحتوى الخلايا
 */
export async function parseExcelReportWithMonth(
  file: File,
  fields: XlsxField[],
  fallbackYear?: string
): Promise<{
  items: any[];
  detectedMonthInfo: DetectedMonthInfo | null;
  fileName: string;
  sheetNames: string[];
}> {
  const result = await readReportWorkbook(file, fields);
  const normalizedHeaders = (result.header || []).map(cleanArabicHeader);

  // 1. محاولة كشف الشهر من محتوى الترويسة والصفوف العليا أولاً (أعلى دقة)
  let detectedInfo: DetectedMonthInfo | null = null;

  if (result.detectedMonth) {
    detectedInfo = extractMonthInfoFromText(result.detectedMonth, fallbackYear);
  }

  // فحص أول 10 صفوف من محتوى الجدول
  if (!detectedInfo && Array.isArray(result.rows)) {
    for (let r = 0; r < Math.min(10, result.rows.length); r++) {
      const rowText = (result.rows[r] || []).map(safeText).join(' ');
      const found = extractMonthInfoFromText(rowText, fallbackYear);
      if (found) {
        detectedInfo = found;
        break;
      }
    }
  }

  // 2. إذا لم يُكتشف من المحتوى، فحص أسماء أوراق العمل (SheetNames)
  if (!detectedInfo && result.sheetNames && result.sheetNames.length > 0) {
    for (const sName of result.sheetNames) {
      const found = extractMonthInfoFromText(sName, fallbackYear);
      if (found) {
        detectedInfo = { ...found, source: 'sheet_name' };
        break;
      }
    }
  }

  // 3. إذا لم يُكتشف بعد، فحص اسم الملف المرفوع (file.name)
  if (!detectedInfo && file?.name) {
    const found = extractMonthInfoFromText(file.name, fallbackYear);
    if (found) {
      detectedInfo = { ...found, source: 'filename' };
    }
  }

  const parsedItems: any[] = [];
  for (const row of result.rows || []) {
    const item: Record<string, any> = {};
    let hasData = false;

    fields.forEach((field) => {
      let idx = normalizedHeaders.indexOf(cleanArabicHeader(field.label));
      if (idx === -1 && field.aliases) {
        idx = normalizedHeaders.findIndex(h => field.aliases!.some(a => cleanArabicHeader(a) === h));
      }
      let val = idx >= 0 ? row[idx] : '';
      if (val && typeof val === 'object' && 'richText' in val) {
        val = (val as any).richText.map((t: any) => t.text).join('');
      }
      const finalVal = cellToFieldValue(val, field.type);
      item[field.name] = finalVal;
      if (finalVal !== '' && finalVal !== null && finalVal !== undefined && finalVal !== 0 && finalVal !== '0') {
        hasData = true;
      }
    });

    if (hasData) {
      parsedItems.push(item);
    }
  }

  return {
    items: parsedItems,
    detectedMonthInfo: detectedInfo,
    fileName: file?.name || '',
    sheetNames: result.sheetNames || []
  };
}

/**
 * دالة لتنزيل نموذج إكسل فارغ لأي موقف أو وحدة
 */
export async function exportBlankExcelTemplate(options: {
  fileName: string;
  sheetName?: string;
  title: string;
  meta?: string;
  fields: XlsxField[];
  defaultRows?: any[];
}) {
  const rows = (options.defaultRows && options.defaultRows.length > 0)
    ? options.defaultRows
    : Array.from({ length: 5 }, () => ({}));
  await exportReportXlsx({
    fileName: options.fileName,
    sheetName: options.sheetName,
    title: options.title,
    meta: options.meta,
    fields: options.fields,
    rows,
    totals: [],
  });
}
