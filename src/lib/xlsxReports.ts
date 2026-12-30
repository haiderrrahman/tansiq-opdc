import type * as ExcelJS from 'exceljs';
import type * as XLSX from 'xlsx';
import { saveAs, loadExcelJS, loadXLSX } from '@/lib/lazyLibs';
import { BranchReportConfig, normalizeMonthKey, buildHeaderIndexMap, coreHeader } from './branchReports';
import { auth } from '@/lib/firebase';
import { logActivity } from '@/lib/activityLog';
import { rtlExcelJsWorkbook } from '@/lib/exportRtl';
import { extractSmartTable, transposedBranchColumns, headerScore, parseLooseNumber } from '@/lib/smartTable';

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

  // 1. صيغة YYYY-MM أو YYYY/MM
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

  // 2. فحص "شهر X" بالأرقام (مثل: شهر 7، شهر 07)
  const monthWordMatch = str.match(/(?:شهر|(?:^|\s)ش)\s*(\d{1,2})/);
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

  // 3. فحص أسماء الأشهر العربية
  for (const m of ARABIC_MONTHS) {
    for (const name of m.names) {
      // اسم الشهر ككلمة مستقلة (كان «اب» يطابق داخل كلمات مثل «حساب» فيُكتشف شهر 8 خطأً)
      const re = new RegExp(`(^|[^\\u0600-\\u06FF])${name}($|[^\\u0600-\\u06FF])`);
      if (re.test(str)) {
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
  if (typeof value === 'number') return isNaN(value) ? 0 : value;
  if (/[٬٫]/.test(String(value))) return parseLooseNumber(value);
  const s = safeText(value).replace(/\s+/g, '').replace(/,/g, '');
  const cleaned = cleanArabicHeader(s);
  if (['لايوجد', 'لا_يوجد', 'لاتوجد', 'ــــــــ', '-', 'لايوجد.', 'لايوجد '].includes(cleaned)) return 0;
  // الأرقام العربية (٠-٩) والفارسية (۰-۹) → لاتينية، ثم أول رقم داخل النص («١٢ سجل»، «عدد 7»...)
  const normalizedDigits = s
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString())
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString())
    .replace(/٫/g, '.').replace(/[%٪]/g, '');
  const direct = Number(normalizedDigits);
  if (normalizedDigits !== '' && !isNaN(direct)) return direct;
  const m = normalizedDigits.match(/-?\d+(?:\.\d+)?/);
  if (m) return parseFloat(m[0]);
  const word = NUMBER_WORDS[cleaned];
  return word !== undefined ? word : 0;
};

/** أرقام مكتوبة بالحروف شائعة في المواقف */
const NUMBER_WORDS: Record<string, number> = {
  'صفر': 0, 'واحد': 1, 'واحده': 1, 'اثنان': 2, 'اثنين': 2, 'اثنتان': 2, 'ثلاثه': 3, 'ثلاث': 3, 'اربعه': 4, 'اربع': 4,
  'خمسه': 5, 'خمس': 5, 'سته': 6, 'ست': 6, 'سبعه': 7, 'سبع': 7, 'ثمانيه': 8, 'ثمان': 8, 'تسعه': 9, 'تسع': 9, 'عشره': 10, 'عشر': 10,
};

/** هل الخلية نص بلا أي رقم (ملاحظة مكتوبة في عمود رقمي) — تُحفظ كما هي بدل تحويلها إلى صفر */
export const isNonNumericText = (value: any) => {
  if (value == null || typeof value === 'number') return false;
  const s = safeText(value).trim();
  if (!s) return false;
  if (/[0-9٠-٩۰-۹]/.test(s)) return false;
  const cleaned = cleanArabicHeader(s.replace(/\s+/g, ''));
  if (['لايوجد', 'لا_يوجد', 'لاتوجد', '-', '--', 'ــــــــ', 'لايوجد.'].includes(cleaned) || /^[-ـ.\s]+$/.test(s)) return false;
  if (NUMBER_WORDS[cleaned] !== undefined) return false;
  return true;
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
  const ExcelJS = await loadExcelJS();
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

  rtlExcelJsWorkbook(workbook);

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `${sanitizeXlsxFileName(options.fileName).replace(/\.xlsx$/i, '')}.xlsx`);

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
    const ExcelJS = await loadExcelJS();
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
    
    rtlExcelJsWorkbook(workbook);
    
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
  const labelCores = fields.map((f) => coreHeader(f.label));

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
    // جدول مقلوب (الفروع عناوين أعمدة): فقط إذا كان في السطر 3 فروع مختلفة على الأقل بخلايا قصيرة،
    // وليس سطر عنوان مدمج يذكر اسم فرع (كان عنوان «شعبة متابعة المنطقة الجنوبية وفرع واسط» يُفسَّر خطأً كجدول مقلوب)
    // ولا سطر عناوين يطابق حقول الموقف
    for (let r = 0; r < Math.min(5, rawRows.length); r++) {
      const row = rawRows[r] || [];
      if (headerScore(fields as any, row) >= 2) continue;
      const branchIndices = transposedBranchColumns(row).map(({ col, branch }) => ({
        col,
        branch: branch.includes('كربلاء') ? 'كربلاء المقدسة' : branch.includes('النجف') ? 'النجف الاشرف' : branch,
      }));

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
    const XLSX = await loadXLSX();
    const wb = XLSX.read(arrayBuffer, { type: 'array', cellDates: true });
    if (wb && wb.SheetNames && wb.SheetNames.length > 0) {
      let best: { header: string[]; rows: any[][]; detectedMonth: string | null; score: number; positional: boolean } | null = null;
      for (const sheetName of wb.SheetNames) {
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

        const t = extractSmartTable(rawRows, fields as any);
        const cand = { header: t.header, rows: t.rows, detectedMonth: detectedMonth || detectMonth([[sheetName]]), score: t.positional ? t.score - 0.5 : t.score, positional: t.positional };
        if (t.rows.length && (!best || cand.score > best.score)) best = cand;
      }
      }
      if (best) return { header: best.header, rows: best.rows, detectedMonth: best.detectedMonth, isTransposed: false, sheetNames: wb.SheetNames };
    }
  } catch (err) {
    console.warn('SheetJS read fallback:', err);
  }

  // 2. Fallback to ExcelJS for .xlsx
  if (!lower || lower.endsWith('.xlsx')) {
    try {
      const arrayBuffer = await getBuffer();
      const ExcelJS = await loadExcelJS();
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
            if (val instanceof Date) {
              // تاريخ محلي (بدون إزاحة UTC التي كانت ترجع التاريخ يوماً للخلف في بغداد)
              const sd = new Date(val.getTime() + 12 * 3600 * 1000);
              val = `${sd.getFullYear()}-${String(sd.getMonth() + 1).padStart(2, '0')}-${String(sd.getDate()).padStart(2, '0')}`;
            }
            rowData[colNumber - 1] = val !== null && val !== undefined ? String(val) : '';
          });
          tableRows.push(rowData);
        });

        const detectedMonth = detectMonth(tableRows);
        const transposed = tryHandleTransposed(tableRows, detectedMonth);
        if (transposed) return transposed;

        const t = extractSmartTable(tableRows, fields as any);
        return { header: t.header, rows: t.rows, detectedMonth, isTransposed: false, sheetNames: workbook.worksheets.map(w => w.name) };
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

    const t = extractSmartTable(tableRows, fields as any);
    return { header: t.header, rows: t.rows, detectedMonth, isTransposed: false };
  }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const table = lines.map(parseCsvLine).filter((row) => row.some(Boolean));
  const detectedMonth = detectMonth(table);
  const transposed = tryHandleTransposed(table, detectedMonth);
  if (transposed) return transposed;

  const t = extractSmartTable(table, fields as any);
  return { header: t.header, rows: t.rows, detectedMonth, isTransposed: false };
}

export function cellToFieldValue(value: any, type?: string) {
  if (type === 'number') return isNonNumericText(value) ? safeText(value).trim() : toNumber(value);
  return safeText(value).trim();
}

/**
 * دالة ذكية وشاملة لقراءة أي ملف إكسل وتحويله إلى كائنات جاهزة لقواعد البيانات ومطابقة حقول الموقف
 */
export async function parseExcelFileForFields(file: File, fields: XlsxField[]): Promise<any[]> {
  const { header, rows } = await readReportWorkbook(file, fields);
  const normalizedHeaders = (header || []).map(cleanArabicHeader);
  const headerIndexMap = buildHeaderIndexMap(fields as any, header || []);

  const parsedItems: any[] = [];

  for (const row of rows || []) {
    const item: Record<string, any> = {};
    let hasData = false;

    fields.forEach((field) => {
      const idx = headerIndexMap[field.name] ?? -1;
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
  const headerIndexMap = buildHeaderIndexMap(fields as any, result.header || []);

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
    // تخطي صفوف المجموع الكلي أو التوقيعات أسفل الجدول حتى لا تُستورد كفرع وهمي
    const rawRowJoin = (row || []).map(safeText).join(' ').replace(/\u0640/g, '').trim();
    if (
      /^(المجموع|الاجمالي|الإجمالي|المجموع الكلي|total)\b/i.test(rawRowJoin) ||
      rawRowJoin.includes('المجموع الكلي') ||
      rawRowJoin.includes('مسؤول شعبة') ||
      rawRowJoin.includes('مدير قسم')
    ) {
      continue;
    }

    const item: Record<string, any> = {};
    let hasData = false;

    fields.forEach((field) => {
      const idx = headerIndexMap[field.name] ?? -1;
      let val = idx >= 0 ? row[idx] : '';
      if (val && typeof val === 'object') {
        if ('result' in val) val = (val as any).result;
        else if ('richText' in val) val = (val as any).richText.map((t: any) => t.text).join('');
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

// ══════════════════════════════════════════════════════════════════════════
// ─── منظومة تقارير ومواقف كتب السيد الوزير والسيد الوكيل الرسمية ────────────
// ══════════════════════════════════════════════════════════════════════════

export interface OfficialMinisterParseResult {
  items: Array<{
    seq: number;
    department: string;
    bookNumberDate: string;
    subject: string;
    source: string;
    concernedParty: string;
    executionStatus: string;
    rawStatus?: string;
    nonExecutionReason: string;
  }>;
  uncontacted: string[];
  detectedMonth: string;
  monthLabel: string;
  signatories?: {
    editor?: string;
    divisionHead?: string;
    departmentDirector?: string;
  };
}

/**
 * قارئ ذكي لمعالجة واستيراد ملفات إكسل مواقف كتب السيد الوزير والسيد الوكيل الرسمية
 * يدعم بدقة متناهية الهيكل التجميعي متعدد الهيئات والأقسام، وقراءة التشكيلات التي لم يرد إليها كتاب، والتوقيعات
 */
export async function parseOfficialMinisterExcel(file: File): Promise<OfficialMinisterParseResult> {
  const buffer = await file.arrayBuffer();
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const ws = workbook.worksheets[0];

  let currentDept = '';
  const items: any[] = [];
  const uncontacted: string[] = [];
  let isUncontacted = false;
  const signatories: any = {};

  const fullTextContext = `${file.name || ''} ${ws?.name || ''}`;
  let detectedMonth = '';
  let detectedYear = '2026';
  const yearMatch = fullTextContext.match(/202[4-9]/);
  if (yearMatch) detectedYear = yearMatch[0];

  for (const m of ARABIC_MONTHS) {
    if (m.names.some(n => fullTextContext.includes(n))) {
      detectedMonth = `${detectedYear}-${m.num}`;
      break;
    }
  }

  let latestDateMonth = '';

  ws.eachRow((row) => {
    const rawVals = Array.isArray(row.values) ? row.values.slice(1) : [];
    const distinctVals = Array.from(new Set(rawVals.map(v => {
      if (v && typeof v === 'object') {
        if ('result' in v) v = (v as any).result;
        else if ('richText' in v) v = (v as any).richText.map((t: any) => t.text).join('');
      }
      return v !== null && v !== undefined ? String(v).trim() : '';
    }).filter(Boolean)));

    const rowText = distinctVals.join(' ');

    // التقاط أحدث شهر من التواريخ الرقمية (مثل 29 / 12 / 2026) كاحتياط دقيق إذا لم يذكر اسم الشهر بالكتابة
    const dmMatch = rowText.match(/(\d{1,2})\s*[\/\-]\s*(\d{1,2})\s*[\/\-]\s*(202[4-9])/);
    if (dmMatch) {
      const mm = Number(dmMatch[2]);
      if (mm >= 1 && mm <= 12) {
        const cand = `${dmMatch[3]}-${String(mm).padStart(2, '0')}`;
        if (!latestDateMonth || cand > latestDateMonth) latestDateMonth = cand;
      }
    }

    if (!detectedMonth) {
      for (const val of distinctVals) {
        for (const m of ARABIC_MONTHS) {
          if (m.names.some(n => val.includes(n))) {
            const yM = val.match(/202[4-9]/) || [detectedYear];
            detectedMonth = `${yM[0]}-${m.num}`;
            break;
          }
        }
        if (detectedMonth) break;
      }
    }

    if (rowText.includes('التشكيلات التي') || rowText.includes('لم يرد اليها كتاب') || rowText.includes('لم يرد إليها كتاب') || rowText.includes('لم ترد اليها المراسلات')) {
      isUncontacted = true;
      return;
    }

    if (isUncontacted) {
      if (rowText.includes('المحرر') || rowText.includes('مسؤول شعبة') || rowText.includes('مدير قسم')) {
        isUncontacted = false;
      } else {
        distinctVals.forEach(v => {
          if (v.length > 2 && !uncontacted.includes(v) && !v.includes('التشكيلات') && !v.includes('كتاب')) {
            uncontacted.push(v);
          }
        });
        return;
      }
    }

    if (rowText.includes('المحرر') || rowText.includes('مسؤول شعبة') || rowText.includes('مدير قسم')) {
      distinctVals.forEach(v => {
        if (v.includes('المحرر')) signatories.editor = v;
        if (v.includes('مسؤول شعبة') || v.includes('المتابعة اللوجستية')) signatories.divisionHead = v;
        if (v.includes('مدير قسم') || v.includes('التنسيق والمتابعة')) signatories.departmentDirector = v;
      });
      return;
    }

    // فحص ما إذا كان السطر يمثل ترويسة تشكيل / هيأة
    if (distinctVals.length === 1 && 
        !distinctVals[0].includes('رقم') && 
        !distinctVals[0].includes('الموضوع') && 
        distinctVals[0] !== 'ت' && 
        !distinctVals[0].includes('حالة التنفيذ') &&
        distinctVals[0].length >= 3) {
      currentDept = distinctVals[0].trim();
      return;
    }

    if (rowText.includes('رقم وتاريخ') || rowText.includes('الكتاب وتاريخه') || distinctVals.includes('ت')) {
      return;
    }

    const c1 = rawVals[0];
    const c2 = rawVals[1];
    const c3 = rawVals[2];
    const c4 = rawVals[3];
    const c5 = rawVals[4];
    const c6 = rawVals[5];
    const c7 = rawVals[6];

    if (c2 || c3) {
      const rawStatus = String(c6 || '').trim();
      const rawReason = String(c7 || '').trim();
      // إزالة التطويل العربي (مثل: منجــــز -> منجز) وتصنيف «غير منجز» قبل «منجز» لمنع الخلط
      const normStatus = rawStatus.replace(/\u0640/g, '').trim();
      const normReason = rawReason.replace(/\u0640/g, '').trim();
      let cleanStatus = 'قيد الإجراء';
      if (normStatus.includes('غير منجز') || normStatus.includes('لم ينجز') || normStatus.startsWith('غير')) {
        cleanStatus = 'غير منجز';
      } else if (
        normStatus.includes('قيد') ||
        normStatus.includes('تحت اليد') ||
        normStatus.includes('متابع') ||
        normStatus.includes('جاري') ||
        (!normStatus && normReason.includes('قيد'))
      ) {
        cleanStatus = 'قيد الإجراء';
      } else if (
        normStatus.includes('منجز') ||
        normStatus.includes('مكتمل') ||
        normStatus.includes('تم اعداد') ||
        normStatus.includes('تم إعداد')
      ) {
        cleanStatus = 'منجز';
      } else if (normStatus) {
        cleanStatus = 'قيد الإجراء';
      }

      items.push({
        seq: items.filter(it => it.department === (currentDept || 'تشكيلات عامة')).length + 1,
        department: currentDept || 'تشكيلات عامة',
        bookNumberDate: String(c2 || '').trim(),
        subject: String(c3 || '').trim(),
        source: String(c4 || '').trim(),
        concernedParty: String(c5 || '').trim(),
        executionStatus: cleanStatus,
        rawStatus: rawStatus,
        nonExecutionReason: rawReason
      });
    }
  });

  if (!detectedMonth) detectedMonth = latestDateMonth || `${detectedYear}-12`;

  return {
    items,
    uncontacted,
    detectedMonth,
    monthLabel: formatArabicMonthYear(detectedMonth),
    signatories
  };
}

/**
 * تصدير إكسل رسمي مطابق 100% للمرفق المعتمد لكتب السيد الوزير والسيد الوكيل
 * يشمل: التبويب حسب الهيآت، الجداول المفصلة، التشكيلات التي لم يرد إليها كتاب، وكتلة التوقيعات الرسمية
 */
export async function exportOfficialMinisterXlsx(options: {
  title: string;
  month: string;
  items: any[];
  uncontacted?: string[];
  signatories?: {
    editor?: string;
    divisionHead?: string;
    departmentDirector?: string;
    date?: string;
  };
  fileName?: string;
}) {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  const monthName = formatArabicMonthYear(options.month);
  const sheet = workbook.addWorksheet(monthName || 'الموقف الشهري', {
    views: [{ rightToLeft: true }]
  });

  // تجميع السجلات حسب الهيأة / التشكيل
  const grouped = new Map<string, any[]>();
  (options.items || []).forEach(it => {
    const dept = (it.department || 'تشكيلات عامة').trim();
    if (!grouped.has(dept)) grouped.set(dept, []);
    grouped.get(dept)!.push(it);
  });

  let currentRow = 1;

  // نمط الخط والحدود القياسي
  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FF000000' } },
    left: { style: 'thin', color: { argb: 'FF000000' } },
    bottom: { style: 'thin', color: { argb: 'FF000000' } },
    right: { style: 'thin', color: { argb: 'FF000000' } },
  };

  for (const [dept, deptItems] of Array.from(grouped.entries())) {
    // 1. ترويسة التشكيل (سطر مدمج عبر الأعمدة A إلى G)
    sheet.mergeCells(`A${currentRow}:G${currentRow}`);
    const deptCell = sheet.getCell(`A${currentRow}`);
    deptCell.value = dept;
    deptCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FF0F172A' } };
    deptCell.alignment = { horizontal: 'center', vertical: 'middle' };
    deptCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE2E8F0' } // رمادي أزرق فاتح راقي
    };
    deptCell.border = thinBorder;
    sheet.getRow(currentRow).height = 30;
    currentRow++;

    // 2. ترويسة أعمدة الجدول الرسمية (7 أعمدة)
    const headers = [
      'ت',
      'رقم وتاريخ الكتاب',
      'الموضوع',
      'الجهة الوارد منها الكتاب',
      'الجهة المعنية بالاجراء',
      'حالة التنفيذ\nمنجز/قيد الاجراء',
      'غير المنجز( توضيح \nسبب) عدم الانجاز'
    ];
    const headerRow = sheet.getRow(currentRow);
    headers.forEach((h, idx) => {
      const cell = headerRow.getCell(idx + 1);
      cell.value = h;
      cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1E293B' } // كحلي غامق رسمي
      };
      cell.border = thinBorder;
    });
    headerRow.height = 32;
    currentRow++;

    // 3. أسطر البيانات التابعة لهذا التشكيل
    deptItems.forEach((it, idx) => {
      const row = sheet.getRow(currentRow);
      const isEven = idx % 2 === 1;

      const cells = [
        idx + 1,
        it.bookNumberDate || '',
        it.subject || '',
        it.source || '',
        it.concernedParty || '',
        it.rawStatus || it.executionStatus || 'قيد الإجراء',
        it.nonExecutionReason || ''
      ];

      cells.forEach((val, cIdx) => {
        const cell = row.getCell(cIdx + 1);
        cell.value = val;
        cell.font = { name: 'Arial', size: 10, bold: cIdx === 0 || cIdx === 5 };
        cell.alignment = {
          horizontal: cIdx === 0 || cIdx === 5 ? 'center' : (cIdx === 1 ? 'center' : 'right'),
          vertical: 'middle',
          wrapText: true
        };
        if (isEven) {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFF8FAFC' }
          };
        }
        cell.border = thinBorder;
      });

      row.height = 38;
      currentRow++;
    });

    currentRow++; // فراغ بين التشكيلات
  }

  // 4. قسم التشكيلات التي لم يرد إليها كتاب
  const uncontactedList = options.uncontacted && options.uncontacted.length > 0 ? options.uncontacted : [];
  if (uncontactedList.length > 0) {
    sheet.mergeCells(`A${currentRow}:G${currentRow}`);
    const unCell = sheet.getCell(`A${currentRow}`);
    unCell.value = `التشكيلات التي لم يرد إليها كتاب (${uncontactedList.length})`;
    unCell.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
    unCell.alignment = { horizontal: 'center', vertical: 'middle' };
    unCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF475569' }
    };
    unCell.border = thinBorder;
    sheet.getRow(currentRow).height = 28;
    currentRow++;

    // توزيع التشكيلات على شبكة أعمدة (مثلاً 4 أعمدة في كل صف)
    const colsCount = 4;
    for (let i = 0; i < uncontactedList.length; i += colsCount) {
      const chunk = uncontactedList.slice(i, i + colsCount);
      const row = sheet.getRow(currentRow);
      for (let c = 0; c < colsCount; c++) {
        const cell = row.getCell(c + 1);
        cell.value = chunk[c] || '';
        cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF334155' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF1F5F9' }
        };
        cell.border = thinBorder;
      }
      row.height = 24;
      currentRow++;
    }

    currentRow += 2;
  }

  // 5. التوقيعات الرسمية المعتمدة
  const sigDate = options.signatories?.date || new Date().toLocaleDateString('ar-IQ');
  const sigRow = sheet.getRow(currentRow);
  
  // المحرر
  sheet.mergeCells(`B${currentRow}:C${currentRow}`);
  const edCell = sheet.getCell(`B${currentRow}`);
  edCell.value = options.signatories?.editor || 'المحرر / السيد طارق ناجي';
  edCell.font = { name: 'Arial', size: 11, bold: true };
  edCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // مسؤول الشعبة
  sheet.mergeCells(`D${currentRow}:E${currentRow}`);
  const divCell = sheet.getCell(`D${currentRow}`);
  divCell.value = options.signatories?.divisionHead || 'مسؤول شعبة المتابعة اللوجستية / السيد حيدر رحمن خليف';
  divCell.font = { name: 'Arial', size: 11, bold: true };
  divCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // مدير القسم
  sheet.mergeCells(`F${currentRow}:G${currentRow}`);
  const deptDirectorCell = sheet.getCell(`F${currentRow}`);
  deptDirectorCell.value = options.signatories?.departmentDirector || 'مدير قسم التنسيق والمتابعة المركزي / السيد علي صباح حسن';
  deptDirectorCell.font = { name: 'Arial', size: 11, bold: true };
  deptDirectorCell.alignment = { horizontal: 'center', vertical: 'middle' };

  sigRow.height = 30;
  currentRow++;

  // تاريخ التوقيع
  const dateRow = sheet.getRow(currentRow);
  sheet.mergeCells(`B${currentRow}:C${currentRow}`);
  sheet.getCell(`B${currentRow}`).value = sigDate;
  sheet.getCell(`B${currentRow}`).alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getCell(`B${currentRow}`).font = { name: 'Arial', size: 10, italic: true };

  sheet.mergeCells(`D${currentRow}:E${currentRow}`);
  sheet.getCell(`D${currentRow}`).value = sigDate;
  sheet.getCell(`D${currentRow}`).alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getCell(`D${currentRow}`).font = { name: 'Arial', size: 10, italic: true };

  sheet.mergeCells(`F${currentRow}:G${currentRow}`);
  sheet.getCell(`F${currentRow}`).value = sigDate;
  sheet.getCell(`F${currentRow}`).alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getCell(`F${currentRow}`).font = { name: 'Arial', size: 10, italic: true };

  // ضبط عروض الأعمدة بدقة لتلائم المحتوى
  sheet.getColumn(1).width = 6;   // ت
  sheet.getColumn(2).width = 24;  // رقم وتاريخ الكتاب
  sheet.getColumn(3).width = 46;  // الموضوع
  sheet.getColumn(4).width = 28;  // الجهة الوارد منها الكتاب
  sheet.getColumn(5).width = 28;  // الجهة المعنية بالاجراء
  sheet.getColumn(6).width = 24;  // حالة التنفيذ
  sheet.getColumn(7).width = 40;  // توضيح عدم الإنجاز

  // تصدير وتنزيل الملف
  rtlExcelJsWorkbook(workbook);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const finalFileName = options.fileName || `${options.title || 'موقف_البريد_الرسمي'}_${options.month || '2026'}.xlsx`;
  saveAs(blob, finalFileName);
}

/**
 * تنزيل نموذج إكسل فارغ معتمد وفق الهيكل الوزاري المبوب لكافة التشكيلات
 */
export async function exportBlankOfficialMinisterTemplate(options: {
  title: string;
  month: string;
  formations?: string[];
  fileName?: string;
}) {
  const defaultFormations = options.formations || [
    'الهيأة الهندسية',
    'هيأة الشؤون المالية',
    'هيأة إدارة وتنمية الموارد البشرية',
    'هيأة التجهيز',
    'هيأة الشؤون القانونية',
    'فرع كركوك',
    'فرع نينوى',
    'فرع البصرة',
    'هيأة توزيع بغداد',
    'فرع بابل',
    'فرع كربلاء المقدسة',
    'فرع النجف الأشرف'
  ];

  const blankItems = defaultFormations.flatMap(dept => [
    {
      seq: 1,
      department: dept,
      bookNumberDate: '',
      subject: '',
      source: 'مكتب رئيس مجلس الوزراء',
      concernedParty: '',
      executionStatus: 'قيد الإجراء',
      nonExecutionReason: ''
    }
  ]);

  const defaultUncontacted = [
    'قسم الرقابة والتدقيق الداخلي المركزي',
    'هيأة الدراسات والتخطيط والمتابعة',
    'فرع واسط',
    'قسم الفحص الهندسي المركزي',
    'هيأة النقل',
    'فرع صلاح الدين',
    'فرع الديوانية',
    'فرع ديالى',
    'قسم البيئة المركزي',
    'فرع الأنبار',
    'قسم القياس والمعايرة المركزي',
    'فرع المثنى',
    'فرع ميسان'
  ];

  await exportOfficialMinisterXlsx({
    title: options.title || 'نموذج_فارغ_موقف_البريد_الرسمي',
    month: options.month || '2026-03',
    items: blankItems,
    uncontacted: defaultUncontacted,
    fileName: options.fileName || `نموذج_فارغ_${options.title || 'موقف_البريد_الرسمي'}_${options.month || '2026'}.xlsx`
  });
}
