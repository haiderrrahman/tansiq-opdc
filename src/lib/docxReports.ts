import { loadJSZip } from '@/lib/lazyLibs';
import type JSZip from 'jszip';

export interface ParsedDocxResult {
  paragraphs: string[];
  tables: string[][][];
  detectedDate?: string;
  detectedMonth?: string;
  reportTitle?: string;
  preparedBy?: string;
  divisionHead?: string;
  rows: Record<string, any>[];
  totalRows: number;
}

function cleanCell(c: string): string {
  if (!c) return '';
  return c
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseNum(val: any): number {
  if (val === null || val === undefined) return 0;
  const s = String(val)
    .replace(/,/g, '')
    .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 1632))
    .trim();
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

/**
 * استخراج الجداول والفقرات من ملف Word (.docx)
 */
export async function extractDocxXml(file: File | Blob): Promise<{
  xmlText: string;
  paragraphs: string[];
  tables: string[][][];
}> {
  const JSZip = await loadJSZip();
  const zip = await JSZip.loadAsync(file);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error('الملف ليس مستند Word صالح أو لا يحتوي على محتوى document.xml');
  }

  const xmlText = await docFile.async('text');

  // 1. استخراج الفقرات
  const paragraphs: string[] = [];
  const pMatches = xmlText.match(/<w:p[\s\S]*?<\/w:p>/g) || [];
  for (const p of pMatches) {
    const tNodes = p.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || [];
    const texts = tNodes
      .map(t => cleanCell(t))
      .filter(Boolean);
    if (texts.length > 0) {
      paragraphs.push(texts.join(''));
    }
  }

  // 2. استخراج الجداول
  const tables: string[][][] = [];
  const tblMatches = xmlText.match(/<w:tbl[\s\S]*?<\/w:tbl>/g) || [];

  for (const tbl of tblMatches) {
    const tableRows: string[][] = [];
    const trMatches = tbl.match(/<w:tr[\s\S]*?<\/w:tr>/g) || [];

    for (const tr of trMatches) {
      const tcMatches = tr.match(/<w:tc[\s\S]*?<\/w:tc>/g) || [];
      const cells: string[] = tcMatches.map(tc => {
        const cellPNodes = tc.match(/<w:p[\s\S]*?<\/w:p>/g) || [];
        const cellTexts: string[] = [];
        for (const cp of cellPNodes) {
          const tNodes = cp.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g) || [];
          const text = tNodes.map(t => cleanCell(t)).filter(Boolean).join('');
          if (text) cellTexts.push(text);
        }
        return cellTexts.join(' ').trim();
      });

      if (cells.some(c => c.length > 0)) {
        tableRows.push(cells);
      }
    }

    if (tableRows.length > 0) {
      tables.push(tableRows);
    }
  }

  return { xmlText, paragraphs, tables };
}

/**
 * الكشف عن التاريخ واسم التقرير والمعدين من نصوص المستند
 */
export function detectDocxMetadata(paragraphs: string[], fileName?: string): {
  detectedDate?: string;
  detectedMonth?: string;
  reportTitle?: string;
  preparedBy?: string;
  divisionHead?: string;
} {
  const fullText = (paragraphs.join(' ') + ' ' + (fileName || '')).trim();

  let detectedDate: string | undefined;
  // مطابقة صيغ التواريخ الشائعة ليوم DD/MM/YYYY أو YYYY-MM-DD
  const m1 = fullText.match(/(\d{1,2})\s*[\/\-]\s*(\d{1,2})\s*[\/\-]\s*(202\d)/);
  if (m1) {
    const day = m1[1].padStart(2, '0');
    const month = m1[2].padStart(2, '0');
    const year = m1[3];
    detectedDate = `${year}-${month}-${day}`;
  } else {
    const m2 = fullText.match(/(202\d)\s*[\/\-]\s*(\d{1,2})\s*[\/\-]\s*(\d{1,2})/);
    if (m2) {
      const year = m2[1];
      const month = m2[2].padStart(2, '0');
      const day = m2[3].padStart(2, '0');
      detectedDate = `${year}-${month}-${day}`;
    }
  }

  const detectedMonth = detectedDate ? detectedDate.slice(0, 7) : undefined;

  let preparedBy = '';
  let divisionHead = '';
  for (const p of paragraphs) {
    if (p.includes('معد الموقف') || p.includes('مسؤول الشعبة')) {
      const prepMatch = p.match(/معد الموقف\s*[\/:]\s*([^\/\:\n]+)/);
      if (prepMatch) preparedBy = prepMatch[1].trim();
      const headMatch = p.match(/مسؤول الشعبة\s*[\/:]\s*([^\/\:\n]+)/);
      if (headMatch) divisionHead = headMatch[1].trim();
    }
  }

  let reportTitle = '';
  for (const p of paragraphs) {
    if (p.startsWith('م /') || p.startsWith('م/') || p.includes('موقف')) {
      reportTitle = p.replace(/^م\s*\/\s*/, '').trim();
      break;
    }
  }

  return { detectedDate, detectedMonth, reportTitle, preparedBy, divisionHead };
}

/**
 * معالجة واستخراج موقف محطات الكهرباء العاملة اليومي (الخزين والتجهيز)
 * File: موقف صباحي جديد ذكر القعور
 */
export function extractPowerStationsOperating(tables: string[][][]): Record<string, any>[] {
  const records: Record<string, any>[] = [];
  if (!tables || tables.length === 0) return records;

  const rows = tables[0];
  let lastStation = '';
  let autoSeq = 1;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    // تجاهل صف العناوين الرئيسي
    if (r.some(c => c.includes('الطاقة الخزينة') || c.includes('الخزين الفعلي') || c.includes('المحطة') || c.includes('نوع المنتوج'))) {
      continue;
    }
    if (r.length < 5) continue;

    const rawSeq = r[0] || '';
    const stName = r[1] || lastStation;
    if (r[1]) lastStation = r[1];

    const prod = r[2] || '';
    const cap = parseNum(r[3]);
    const stock = parseNum(r[4]);
    const alloc = parseNum(r[5]);
    const rec = parseNum(r[6]);
    const loading = r[7] && !r[7].includes('ـ') && !r[7].includes('ــــ') ? r[7] : '';
    const carrier = r[8] && !r[8].includes('ـ') && !r[8].includes('ــــ') ? r[8] : '';

    let notes = r[9] || '';
    if (isNaN(parseFloat(r[5])) && r[5] && !r[5].includes('ـ')) {
      notes = (notes ? notes + ' | ' : '') + 'المخصص: ' + r[5];
    }
    if (isNaN(parseFloat(r[6])) && r[6] && !r[6].includes('ـ')) {
      notes = (notes ? notes + ' | ' : '') + 'المستلم: ' + r[6];
    }

    // إذا كان الصف فارغاً تماماً من المنتوج والخزين والطاقة
    if (!prod && !cap && !stock && !loading && !carrier) continue;

    records.push({
      seq: rawSeq ? parseNum(rawSeq) : autoSeq++,
      stationName: stName,
      productType: prod || 'زيت الوقود',
      storageCapacity: cap,
      actualStock: stock,
      allocatedQty: alloc,
      receivedQty: rec,
      loadingLocation: loading,
      carrier: carrier,
      notes: notes.trim()
    });
  }

  return records;
}

/**
 * معالجة واستخراج موقف الكميات المجهزة للمحطات الكهربائية اليومي - الدائرة الفنية
 * File: موقف الفنية
 */
export function extractPowerStationsTechnical(tables: string[][][]): Record<string, any>[] {
  const records: Record<string, any>[] = [];
  if (!tables || tables.length === 0) return records;

  let lastStation = '';
  let autoSeq = 1;

  // دمج كافة الجداول في المستند (حيث يكون مقسماً على صفحات / جدولين)
  for (const tbl of tables) {
    for (let i = 0; i < tbl.length; i++) {
      const r = tbl[i];
      // تجاهل صفوف العناوين الرئيسية والفرعية
      if (r.some(c => 
        c.includes('منتوج زيت الوقود') || 
        c.includes('منتوج زيت الغاز') || 
        c.includes('المخصص/م3') || 
        c.includes('المجهز/م3') || 
        c.includes('التسلسل') || 
        c.includes('اسم المحطة')
      )) {
        continue;
      }
      if (r.length < 8) continue;

      const rawSeq = r[0] || '';
      const stName = r[1] || lastStation;
      if (r[1]) lastStation = r[1];

      let fuelNotes = '';
      let gasNotes = '';

      const fuelAlloc = parseNum(r[2]);
      if (isNaN(parseFloat(r[2])) && r[2] && !r[2].includes('ـ') && !r[2].includes('ــــ')) {
        fuelNotes += 'زيت الوقود: ' + r[2];
      }
      const fuelSupp = parseNum(r[3]);
      if (isNaN(parseFloat(r[3])) && r[3] && !r[3].includes('ـ') && !r[3].includes('ــــ')) {
        fuelNotes += (fuelNotes ? ' ' : '') + r[3];
      }
      const fuelStock = parseNum(r[4]);
      const fuelCap = parseNum(r[5]);
      const fuelTrans = r[6] && !r[6].includes('ـ') && !r[6].includes('ــــ') ? r[6] : '';

      const gasAlloc = parseNum(r[7]);
      if (isNaN(parseFloat(r[7])) && r[7] && !r[7].includes('ـ') && !r[7].includes('ــــ')) {
        gasNotes += 'زيت الغاز: ' + r[7];
      }
      const gasSupp = parseNum(r[8]);
      if (isNaN(parseFloat(r[8])) && r[8] && !r[8].includes('ـ') && !r[8].includes('ــــ')) {
        gasNotes += (gasNotes ? ' ' : '') + r[8];
      }
      const gasStock = parseNum(r[9]);
      const gasCap = parseNum(r[10]);
      let notes = r[11] || '';
      if (fuelNotes) notes = (notes ? notes + ' | ' : '') + fuelNotes;
      if (gasNotes) notes = (notes ? notes + ' | ' : '') + gasNotes;

      // إذا كان الصف بدون أي أرقام وبدون محطة
      if (!stName && !fuelStock && !gasStock && !fuelAlloc && !gasAlloc) continue;

      records.push({
        seq: rawSeq ? parseNum(rawSeq) : autoSeq++,
        stationName: stName,
        fuelOilAllocated: fuelAlloc,
        fuelOilSupplied: fuelSupp,
        fuelOilStock: fuelStock,
        fuelOilCapacity: fuelCap,
        fuelOilTransport: fuelTrans,
        gasOilAllocated: gasAlloc,
        gasOilSupplied: gasSupp,
        gasOilStock: gasStock,
        gasOilCapacity: gasCap,
        notes: notes.trim()
      });
    }
  }

  return records;
}

/**
 * معالجة جدول Word عام ومطابقة الحقول تلقائياً بناءً على عناوين الأعمدة
 */
export function extractGenericDocxTable(tables: string[][][], fields: any[]): Record<string, any>[] {
  const records: Record<string, any>[] = [];
  if (!tables || tables.length === 0) return records;

  for (const tbl of tables) {
    if (tbl.length < 2) continue;
    const headerRow = tbl[0];

    // ربط مؤشرات الأعمدة بأسماء الحقول
    const fieldColIndexMap: Record<string, number> = {};
    for (let c = 0; c < headerRow.length; c++) {
      const colText = cleanCell(headerRow[c]);
      for (const f of fields) {
        if (colText === f.label || colText.includes(f.label) || f.label.includes(colText)) {
          fieldColIndexMap[f.name] = c;
          break;
        }
      }
    }

    for (let r = 1; r < tbl.length; r++) {
      const row = tbl[r];
      const item: Record<string, any> = {};
      let hasData = false;

      for (const f of fields) {
        const colIdx = fieldColIndexMap[f.name];
        if (colIdx !== undefined && colIdx < row.length) {
          const val = row[colIdx];
          if (f.type === 'number') {
            item[f.name] = parseNum(val);
          } else {
            item[f.name] = cleanCell(val);
          }
          if (val) hasData = true;
        }
      }

      if (hasData) {
        records.push(item);
      }
    }
  }

  return records;
}

/**
 * الدالة المركزية لاستيراد ومعالجة ملف Word (.docx) وتحويله إلى بيانات مهيكلة للنظام
 */
export async function parseDocxReportData(
  file: File | Blob,
  reportKey?: string,
  fields?: any[]
): Promise<ParsedDocxResult> {
  const { paragraphs, tables } = await extractDocxXml(file);
  const fileName = (file as File).name || '';
  const metadata = detectDocxMetadata(paragraphs, fileName);

  let rows: Record<string, any>[] = [];

  // تحديد المعالج المناسب بناءً على مفتاح التقرير أو المحتوى
  const isOperatingReport = reportKey === 'daily_power_stations_operating' ||
    metadata.reportTitle?.includes('العاملة') ||
    paragraphs.some(p => p.includes('محطات الكهرباء العاملة')) ||
    (tables.length > 0 && tables[0][0]?.some(c => c.includes('الخزين الفعلي') && c.includes('موقع التحميل')));

  const isTechnicalReport = reportKey === 'daily_power_stations_technical' ||
    metadata.reportTitle?.includes('الفنية') ||
    metadata.reportTitle?.includes('الكميات المجهزة') ||
    paragraphs.some(p => p.includes('الدائرة الفنية') || p.includes('الكميات المجهزة')) ||
    (tables.length > 0 && tables[0][0]?.some(c => c.includes('زيت الوقود') || c.includes('زيت الغاز')));

  if (isOperatingReport) {
    rows = extractPowerStationsOperating(tables);
  } else if (isTechnicalReport) {
    rows = extractPowerStationsTechnical(tables);
  } else if (fields && fields.length > 0) {
    rows = extractGenericDocxTable(tables, fields);
  } else {
    // كحل افتراضي، إذا كان جدول به 10 أو 12 عمود
    if (tables.length > 0 && (tables[0][0]?.length === 11 || tables[0][0]?.length === 12)) {
      rows = extractPowerStationsTechnical(tables);
    } else {
      rows = extractPowerStationsOperating(tables);
    }
  }

  return {
    paragraphs,
    tables,
    detectedDate: metadata.detectedDate,
    detectedMonth: metadata.detectedMonth,
    reportTitle: metadata.reportTitle,
    preparedBy: metadata.preparedBy,
    divisionHead: metadata.divisionHead,
    rows,
    totalRows: rows.length
  };
}
