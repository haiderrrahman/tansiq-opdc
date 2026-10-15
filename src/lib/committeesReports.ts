import * as ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import JSZip from 'jszip';

export interface CommitteeItem {
  id?: string;
  seq?: number | string;
  adminOrderNumberAndDate?: string;
  adminOrderNumber?: string;
  adminOrderDate?: string;
  headAndMembers?: string;
  headName?: string;
  type?: string;
  subject?: string;
  name?: string;
  status?: string;
  statusRaw?: string;
  legalRecommendations?: string;
  dgApproval?: string;
  completionReportDate?: string;
  delayReasons?: string;
  followupInquiries?: string;
  headResponse?: string;
  workplace?: string;
  sourceFile?: string;
  [key: string]: any;
}

const safeText = (val: any) => String(val ?? '').trim();
const printEscape = (value: any) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * تقرير اللجان الشامل - تصدير إكسل لكافة الأعمدة الـ 13 لعام 2026
 */
export async function exportComprehensiveCommitteesXlsx(committees: CommitteeItem[], titleSuffix: string = '') {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('اللجان التحقيقية 2026', {
    views: [{ rightToLeft: true }],
    properties: { defaultRowHeight: 25 },
  });

  const columnsDef = [
    { header: 'ت', key: 'seq', width: 8 },
    { header: 'رقم وتاريخ أمر تشكيل اللجنة', key: 'adminOrder', width: 22 },
    { header: 'أسماء رئيس اللجنة والأعضاء', key: 'headAndMembers', width: 38 },
    { header: 'نوع اللجنة', key: 'type', width: 14 },
    { header: 'موضوع اللجنة والمهام المكلفة بها', key: 'subject', width: 45 },
    { header: 'حالة الإنجاز', key: 'status', width: 16 },
    { header: 'رفع التوصيات إلى القانونية', key: 'legalRecommendations', width: 26 },
    { header: 'المصادقة من قبل المدير العام', key: 'dgApproval', width: 24 },
    { header: 'تاريخ تقرير إنجاز اللجنة', key: 'completionReportDate', width: 20 },
    { header: 'أسباب التأخير', key: 'delayReasons', width: 32 },
    { header: 'الاستفسارات من قبل المتابعة', key: 'followupInquiries', width: 24 },
    { header: 'إجابة رئيس اللجنة', key: 'headResponse', width: 26 },
    { header: 'اسم الهيأة أو الفرع', key: 'workplace', width: 24 },
  ];

  worksheet.columns = columnsDef;

  // العنوان الرئيسي
  worksheet.mergeCells('A1:M1');
  const titleCell = worksheet.getCell('A1');
  titleCell.value = 'وزارة النفط - شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي';
  titleCell.font = { name: 'Arial', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(1).height = 35;

  // السطر الثاني: اسم الموقف والفترة
  worksheet.mergeCells('A2:M2');
  const subTitleCell = worksheet.getCell('A2');
  subTitleCell.value = `جدول متابعة أعمال اللجان التحقيقية والإدارية المعتمد لعام 2026 ${titleSuffix ? `(${titleSuffix})` : ''} - إجمالي (${committees.length}) لجنة`;
  subTitleCell.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FF0284C7' } };
  subTitleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F9FF' } };
  subTitleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(2).height = 28;

  // سطر الترويسة
  const headerRow = worksheet.getRow(3);
  headerRow.height = 32;
  columnsDef.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = col.header;
    cell.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'medium' },
      right: { style: 'thin' },
    };
  });

  // إضافة البيانات
  committees.forEach((c, index) => {
    const rowNumber = index + 4;
    const row = worksheet.getRow(rowNumber);

    const orderText = safeText(c.adminOrderNumberAndDate || (c.adminOrderNumber ? `${c.adminOrderNumber} في ${c.adminOrderDate || ''}` : ''));
    const membersText = safeText(c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : ''));
    const subjectText = safeText(c.subject || c.name || c.issues || '');
    const statusText = safeText(c.status || c.statusRaw || 'مستمر');

    row.getCell(1).value = c.seq || index + 1;
    row.getCell(2).value = orderText;
    row.getCell(3).value = membersText;
    row.getCell(4).value = safeText(c.type || 'تحقيقية');
    row.getCell(5).value = subjectText;
    row.getCell(6).value = statusText;
    row.getCell(7).value = safeText(c.legalRecommendations || '');
    row.getCell(8).value = safeText(c.dgApproval || '');
    row.getCell(9).value = safeText(c.completionReportDate || '');
    row.getCell(10).value = safeText(c.delayReasons || '');
    row.getCell(11).value = safeText(c.followupInquiries || '');
    row.getCell(12).value = safeText(c.headResponse || '');
    row.getCell(13).value = safeText(c.workplace || '');

    // ألوان وتنسيقات
    const isEven = index % 2 === 0;
    const bgArgb = isEven ? 'FFFFFFFF' : 'FFF8FAFC';

    // تمييز حالة اللجنة
    let statusFg = 'FF0F172A';
    let statusBg = bgArgb;
    if (statusText.includes('منجز')) {
      statusFg = 'FF047857';
      statusBg = 'FFECFDF5';
    } else if (statusText.includes('متأخر') || statusText.includes('متاخر')) {
      statusFg = 'FFB91C1C';
      statusBg = 'FFFEF2F2';
    } else if (statusText.includes('ملغاة')) {
      statusFg = 'FF4B5563';
      statusBg = 'FFF3F4F6';
    } else {
      statusFg = 'FFB45309';
      statusBg = 'FFFFFBEB';
    }

    for (let cIdx = 1; cIdx <= 13; cIdx++) {
      const cell = row.getCell(cIdx);
      cell.font = { name: 'Arial', size: 10, bold: cIdx === 1 || cIdx === 6 };
      cell.alignment = {
        vertical: 'middle',
        horizontal: cIdx === 3 || cIdx === 5 || cIdx === 10 ? 'right' : 'center',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      if (cIdx === 6) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: statusBg } };
        cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: statusFg } };
      } else {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
      }
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const filename = `الموقف_التفصيلي_للجان_التحقيقية_2026_${new Date().toISOString().slice(0, 10)}.xlsx`;
  saveAs(blob, filename);
}

/**
 * استبدال أحرف XML الخاصة لمنع حدوث تلف في ملفات Word
 */
function escapeXmlText(unsafe: any): string {
  return String(unsafe ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * تصدير كتاب موقف اللجان التحقيقية (الرقابة المالية) بصيغة Word (.docx) حقيقية
 * مطابق 100% لملف Word المعتمد مع الترويسة وشعار الشركة والتوقيع والجدول الديناميكي
 */
export async function exportOfficialAuditDocx(committees: CommitteeItem[]) {
  try {
    const resp = await fetch('/docx-assets/audit_committees_official_letter.docx');
    if (!resp.ok) {
      throw new Error('تعذر تحميل قالب ملف Word للرقابة المالية');
    }
    const templateBuf = await resp.arrayBuffer();
    const zip = await JSZip.loadAsync(templateBuf);
    let docXml = await zip.file('word/document.xml')?.async('string');
    if (!docXml) throw new Error('ملف XML غير موجود داخل القالب');

    const tblStart = docXml.indexOf('<w:tbl>');
    const tblEnd = docXml.indexOf('</w:tbl>');
    if (tblStart === -1 || tblEnd === -1) throw new Error('تعذر العثور على جدول البيانات داخل القالب');

    const tr0End = docXml.indexOf('</w:tr>', tblStart) + '</w:tr>'.length;

    const buildCell = (text: string, width: number, align: 'center' | 'right', bg = 'FFFFFF', isBold = false, color = '') => {
      const cleanStr = String(text ?? '').trim();
      const lines = cleanStr ? cleanStr.split('\n') : ['-'];
      const runs = lines.map((l, i) => {
        const br = i > 0 ? '<w:br/>' : '';
        const b = isBold ? '<w:b/>' : '';
        const cTag = color ? `<w:color w:val="${color}"/>` : '';
        return `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/>${b}${cTag}<w:sz w:val="16"/></w:rPr>${br}<w:t xml:space="preserve">${escapeXmlText(l)}</w:t></w:r>`;
      }).join('');

      return `<w:tc>
        <w:tcPr>
          <w:tcW w:w="${width}" w:type="dxa"/>
          <w:shd w:val="clear" w:color="auto" w:fill="${bg}"/>
          <w:tcMar>
            <w:top w:w="80" w:type="dxa"/>
            <w:left w:w="80" w:type="dxa"/>
            <w:bottom w:w="80" w:type="dxa"/>
            <w:right w:w="80" w:type="dxa"/>
          </w:tcMar>
        </w:tcPr>
        <w:p>
          <w:pPr><w:jc w:val="${align}"/></w:pPr>
          ${runs}
        </w:p>
      </w:tc>`;
    };

    const rowsXml = committees.map((c, index) => {
      const seq = String(c.seq || index + 1);
      const members = safeText(c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : '-'));
      const order = safeText(c.adminOrderNumberAndDate || (c.adminOrderNumber ? `${c.adminOrderNumber} في ${c.adminOrderDate || ''}` : '-'));
      const commType = safeText(c.type || 'تحقيقية');
      const subject = safeText(c.subject || c.name || c.issues || '-');
      const status = safeText(c.status || c.statusRaw || 'مستمرة');
      const completionDate = safeText(c.completionReportDate || '-');
      const delay = safeText(c.delayReasons || '-');

      let statusBg = 'FFFFFF';
      let statusColor = '';
      if (status.includes('منجز')) {
        statusBg = 'ECFDF5';
        statusColor = '047857';
      } else if (status.includes('متأخر') || status.includes('متاخر')) {
        statusBg = 'FEF2F2';
        statusColor = 'B91C1C';
      } else if (status.includes('ملغاة')) {
        statusBg = 'F3F4F6';
        statusColor = '4B5563';
      }

      return `<w:tr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:trPr><w:cantSplit/></w:trPr>
        ${buildCell(seq, 504, 'center', 'FFFFFF', true)}
        ${buildCell(members, 1872, 'right')}
        ${buildCell(order, 1296, 'center')}
        ${buildCell(commType, 1008, 'center')}
        ${buildCell(subject, 2592, 'right')}
        ${buildCell(status, 1008, 'center', statusBg, true, statusColor)}
        ${buildCell(completionDate, 1008, 'center')}
        ${buildCell(delay, 1296, 'right')}
      </w:tr>`;
    }).join('');

    docXml = docXml.slice(0, tr0End) + rowsXml + docXml.slice(tblEnd);
    zip.file('word/document.xml', docXml);

    const outBlob = await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    const filename = `كتاب_موقف_اللجان_الرقابة_المالية_${new Date().toISOString().slice(0, 10)}.docx`;
    saveAs(outBlob, filename);
  } catch (err: any) {
    console.error('Error exporting official audit docx:', err);
    throw err;
  }
}

/**
 * تقرير الرقابة المالية - تصدير إكسل رسمي مطابق لمذكرة قسم التنسيق والمتابعة المركزي
 * 8 أعمدة مع الترويسة الرسمية والتذييل
 */
export async function exportFinancialAuditXlsx(committees: CommitteeItem[]) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('موقف اللجان - الرقابة المالية', {
    views: [{ rightToLeft: true }],
    properties: { defaultRowHeight: 25 },
  });

  worksheet.columns = [
    { header: 'ت', key: 'seq', width: 8 },
    { header: 'اسم اللجنة', key: 'headAndMembers', width: 36 },
    { header: 'رقم وتاريخ أمر تشكيلها', key: 'adminOrder', width: 24 },
    { header: 'نوع اللجنة (تحقيقية / تدقيقية)', key: 'type', width: 22 },
    { header: 'موضوع اللجنة (المهام المكلفة بها)', key: 'subject', width: 45 },
    { header: 'حالة اللجنة (منجزة/مستمرة/متأخرة)', key: 'status', width: 22 },
    { header: 'تاريخ تقرير إنجاز عمل اللجنة', key: 'completionReportDate', width: 22 },
    { header: 'أسباب التأخير', key: 'delayReasons', width: 35 },
  ];

  // ترويسة شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي
  worksheet.mergeCells('A1:H1');
  const h1 = worksheet.getCell('A1');
  h1.value = 'وزارة النفط - شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي - مـذكـرة';
  h1.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  h1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } };
  h1.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(1).height = 32;

  // الجهة المعنية والموضوع
  worksheet.mergeCells('A2:H2');
  const h2 = worksheet.getCell('A2');
  h2.value = 'إلى / هيأة الشؤون المالية المحترمة';
  h2.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FF111827' } };
  h2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
  h2.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(2).height = 26;

  worksheet.mergeCells('A3:H3');
  const h3 = worksheet.getCell('A3');
  h3.value = 'م/ إعـــــداد مــــوقـــــف - اللجان التحقيقية والتدقيقية';
  h3.font = { name: 'Arial', size: 13, bold: true, underline: true, color: { argb: 'FF000000' } };
  h3.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(3).height = 26;

  // نص الطلب الرسمي
  worksheet.mergeCells('A4:H4');
  const h4 = worksheet.getCell('A4');
  h4.value = 'تحية طيبة،، لأغراض أعمال الرقابة والتدقيق ، نرفق طياً جدول تفاصيل موقف إنجاز أعمال اللجان التحقيقية والتدقيقية في شركتنا في موعد أقصاه (60) يوم من تاريخ تشكيلها والمبينة تفاصيلها في الجدول أدناه :-';
  h4.font = { name: 'Arial', size: 11, bold: true, italic: true, color: { argb: 'FF1F2937' } };
  h4.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  h4.alignment = { vertical: 'middle', horizontal: 'right', wrapText: true };
  worksheet.getRow(4).height = 30;

  // سطر رؤوس الأعمدة (الـ 8 أعمدة الخاصة بالصورة)
  const headers = [
    'ت',
    'اسم اللجنة',
    'رقم وتاريخ أمر تشكيلها',
    'نوع اللجنة\n(تحقيقية / تدقيقية)',
    'موضوع اللجنة\n(المهام المكلفة بها)',
    'حالة اللجنة\n(منجزة/مستمرة/متأخرة)',
    'تاريخ تقرير انجاز عمل اللجنة',
    'أسباب التأخير',
  ];

  const headerRow = worksheet.getRow(5);
  headerRow.height = 36;
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF374151' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'medium' },
      left: { style: 'thin' },
      bottom: { style: 'medium' },
      right: { style: 'thin' },
    };
  });

  // إضافة صفوف البيانات (الـ 8 أعمدة)
  committees.forEach((c, index) => {
    const rowNumber = index + 6;
    const row = worksheet.getRow(rowNumber);

    const orderText = safeText(c.adminOrderNumberAndDate || (c.adminOrderNumber ? `${c.adminOrderNumber} في ${c.adminOrderDate || ''}` : ''));
    const membersText = safeText(c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : ''));
    const subjectText = safeText(c.subject || c.name || c.issues || '');
    const statusText = safeText(c.status || c.statusRaw || 'مستمرة');
    const delayText = safeText(c.delayReasons || '');

    row.getCell(1).value = c.seq || index + 1;
    row.getCell(2).value = membersText;
    row.getCell(3).value = orderText;
    row.getCell(4).value = safeText(c.type || 'تحقيقية');
    row.getCell(5).value = subjectText;
    row.getCell(6).value = statusText;
    row.getCell(7).value = safeText(c.completionReportDate || '-');
    row.getCell(8).value = delayText || '-';

    const isEven = index % 2 === 0;
    const bgArgb = isEven ? 'FFFFFFFF' : 'FFF9FAFB';

    for (let cIdx = 1; cIdx <= 8; cIdx++) {
      const cell = row.getCell(cIdx);
      cell.font = { name: 'Arial', size: 10, bold: cIdx === 1 || cIdx === 6 };
      cell.alignment = {
        vertical: 'middle',
        horizontal: cIdx === 2 || cIdx === 5 || cIdx === 8 ? 'right' : 'center',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        right: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
      if (cIdx === 6) {
        if (statusText.includes('منجز')) {
          cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF047857' } };
        } else if (statusText.includes('متأخر') || statusText.includes('متاخر')) {
          cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFB91C1C' } };
        }
      }
    }
  });

  // تذييل الكتاب الرسمي وتوقيع مدير قسم التنسيق والمتابعة المركزي
  const lastDataRow = committees.length + 5;

  const fRow1 = worksheet.getRow(lastDataRow + 2);
  fRow1.getCell(1).value = 'مع وافر الاحترام والتقدير .';
  fRow1.getCell(1).font = { name: 'Arial', size: 11, bold: true };
  worksheet.mergeCells(`A${lastDataRow + 2}:H${lastDataRow + 2}`);

  const sigRow1 = worksheet.getRow(lastDataRow + 4);
  sigRow1.getCell(2).value = 'علي صباح حسن';
  sigRow1.getCell(2).font = { name: 'Arial', size: 13, bold: true };
  sigRow1.getCell(2).alignment = { horizontal: 'center' };

  const sigRow2 = worksheet.getRow(lastDataRow + 5);
  sigRow2.getCell(2).value = 'مدير قسم التنسيق والمتابعة المركزي';
  sigRow2.getCell(2).font = { name: 'Arial', size: 11, bold: true };
  sigRow2.getCell(2).alignment = { horizontal: 'center' };

  const distRow = worksheet.getRow(lastDataRow + 7);
  distRow.getCell(1).value = 'نسخة منه إلى: مكتب السيد المعاون محمود بدر عبد | مكتب السيد المعاون فلاح حسن الزاملي | شعبة الإدارة والحاسبة | شعبة المتابعة اللوجستية';
  distRow.getCell(1).font = { name: 'Arial', size: 10, bold: true, italic: true };
  worksheet.mergeCells(`A${lastDataRow + 7}:H${lastDataRow + 7}`);

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const filename = `تقرير_الرقابة_المالية_موقف_اللجان_${new Date().toISOString().slice(0, 10)}.xlsx`;
  saveAs(blob, filename);
}

/**
 * طباعة تقرير الرقابة المالية بصيغة المذكرة الرسمية المطابقة 100% لكتاب قسم التنسيق والمتابعة المركزي
 */
export function printFinancialAuditReport(committees: CommitteeItem[], options?: { date?: string; docNumber?: string }) {
  const currentDate = options?.date || new Date().toLocaleDateString('ar-IQ');
  const docNumber = options?.docNumber || '';

  const rowsHtml = committees
    .map((c, i) => {
      const orderText = printEscape(c.adminOrderNumberAndDate || (c.adminOrderNumber ? `${c.adminOrderNumber} في ${c.adminOrderDate || ''}` : '-'));
      const membersText = printEscape(c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : '-'));
      const subjectText = printEscape(c.subject || c.name || c.issues || '-');
      const statusText = printEscape(c.status || c.statusRaw || 'مستمرة');
      const completionDate = printEscape(c.completionReportDate || '-');
      const delayText = printEscape(c.delayReasons || '-');

      return `
        <tr>
          <td class="text-center font-bold">${c.seq || i + 1}</td>
          <td class="text-right whitespace-pre-wrap">${membersText}</td>
          <td class="text-center">${orderText}</td>
          <td class="text-center">${printEscape(c.type || 'تحقيقية')}</td>
          <td class="text-right whitespace-pre-wrap">${subjectText}</td>
          <td class="text-center font-bold ${statusText.includes('منجز') ? 'status-done' : statusText.includes('متأخر') ? 'status-delayed' : ''}">${statusText}</td>
          <td class="text-center">${completionDate}</td>
          <td class="text-right whitespace-pre-wrap">${delayText}</td>
        </tr>
      `;
    })
    .join('');

  const html = `<!doctype html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>مذكرة إعداد موقف - اللجان التحقيقية والتدقيقية</title>
  <style>
    @page { size: landscape; margin: 12mm 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Simplified Arabic', 'Traditional Arabic', 'Arial', sans-serif; }
    html, body { width: 100%; direction: rtl; background: #fff; color: #000; font-size: 13px; line-height: 1.4; }
    
    .official-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #000; padding-bottom: 12px; margin-bottom: 16px; }
    .header-right { text-align: right; width: 32%; font-weight: bold; line-height: 1.5; font-size: 13.5px; }
    .header-center { text-align: center; width: 36%; }
    .header-center .logo-emblem { width: 60px; height: auto; margin: 0 auto 3px auto; display: block; object-fit: contain; }
    .header-left { text-align: left; width: 32%; font-weight: bold; font-size: 13.5px; line-height: 1.6; }
    
    .memo-badge { display: inline-block; padding: 2px 18px; border: 1.5px solid #000; border-radius: 4px; font-weight: 900; font-size: 13px; margin-top: 4px; }
    
    .recipient-block { margin: 14px 0 10px 0; font-size: 14.5px; font-weight: 900; line-height: 1.7; }
    .subject-block { text-align: center; margin: 10px 0 14px 0; font-size: 15.5px; font-weight: 900; }
    .subject-block span { border-bottom: 2px solid #000; padding-bottom: 2px; }
    
    .intro-paragraph { margin-bottom: 12px; font-size: 13.5px; font-weight: bold; line-height: 1.8; text-align: justify; }
    
    table.audit-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 11.5px; }
    table.audit-table th, table.audit-table td { border: 1.2px solid #000 !important; padding: 6px 5px; vertical-align: middle; }
    table.audit-table th { background-color: #f3f4f6 !important; font-weight: 900; text-align: center; font-size: 12px; }
    
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .font-bold { font-weight: bold; }
    .whitespace-pre-wrap { white-space: pre-wrap; word-break: break-word; }
    
    .status-done { color: #047857; }
    .status-delayed { color: #b91c1c; font-weight: 900; }
    
    .closing-block { margin-top: 14px; font-size: 13.5px; font-weight: 900; }
    
    .signature-section { display: flex; justify-content: flex-end; margin-top: 25px; padding-left: 30px; }
    .signature-box { text-align: center; width: 280px; }
    .signature-box .sig-name { font-size: 16px; font-weight: 900; margin-bottom: 3px; }
    .signature-box .sig-role { font-size: 13px; font-weight: bold; margin-bottom: 3px; }
    .signature-box .sig-date { font-size: 12px; font-weight: bold; }
    
    .distribution-section { margin-top: 25px; font-size: 11.5px; font-weight: bold; line-height: 1.8; }
    .distribution-section .dist-title { font-weight: 900; margin-bottom: 3px; font-size: 12px; }
    
    .iso-footer { margin-top: 30px; border-top: 1.5px solid #000; padding-top: 5px; display: flex; justify-content: space-between; font-size: 10px; font-weight: bold; }
  </style>
</head>
<body>
  <div class="official-header">
    <div class="header-right">
      <div>جمهوريـــة العـراق | وزارة النفط</div>
      <div style="font-size: 11px; direction: ltr; text-align: right; color: #555;">Republic of Iraq | Ministry of oil</div>
    </div>
    
    <div class="header-center">
      <img class="logo-emblem" src="/docx-assets/opdc_logo.jpeg" alt="Logo" onerror="this.style.display='none'"/>
      <div style="font-size: 13.5px; font-weight: 900;">شركة توزيع المنتجات النفطية</div>
      <div style="font-size: 12.5px; font-weight: bold;">قسم التنسيق والمتابعة المركزي</div>
      <div class="memo-badge">مـذكـرة</div>
    </div>
    
    <div class="header-left">
      <div>العدد : ${printEscape(docNumber)}</div>
      <div>التاريخ : ${printEscape(currentDate)}</div>
    </div>
  </div>

  <div class="recipient-block">
    <div>إلى /  هيأة الشؤون المالية المحترمة</div>
  </div>

  <div class="subject-block">
    <span>م/ إعداد موقف - اللجان التحقيقية والتدقيقية</span>
  </div>

  <div class="intro-paragraph">
    <span style="display: block; margin-bottom: 4px;">تحية طيبة،،</span>
    لأغراض أعمال الرقابة والتدقيق ، نرفق طياً جدول تفاصيل موقف إنجاز أعمال اللجان التحقيقية والتدقيقية في شركتنا في موعد أقصاه (60) يوم من تاريخ تشكيلها والمبينة تفاصيلها في الجدول أدناه :-
  </div>

  <table class="audit-table">
    <thead>
      <tr>
        <th style="width: 4%;">ت</th>
        <th style="width: 18%;">اسم اللجنة</th>
        <th style="width: 12%;">رقم وتاريخ أمر تشكيلها</th>
        <th style="width: 10%;">نوع اللجنة<br/>(تحقيقية / تدقيقية)</th>
        <th style="width: 26%;">موضوع اللجنة<br/>(المهام المكلفة بها)</th>
        <th style="width: 11%;">حالة اللجنة<br/>(منجزة/مستمرة/متأخرة)</th>
        <th style="width: 9%;">تاريخ تقرير<br/>انجاز عمل اللجنة</th>
        <th style="width: 10%;">أسباب التأخير</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <div class="closing-block">
    <p>مع وافر الاحترام والتقدير .</p>
  </div>

  <div class="signature-section">
    <div class="signature-box">
      <div class="sig-name">علي صباح حسن</div>
      <div class="sig-role">مدير قسم التنسيق والمتابعة المركزي</div>
      <div class="sig-date">&nbsp;&nbsp;&nbsp;&nbsp; / &nbsp;&nbsp;&nbsp;&nbsp; / 2026</div>
    </div>
  </div>

  <div class="distribution-section">
    <div class="dist-title">نسخة من الى:</div>
    <div>مكتب السيد المعاون محمود بدر عبد/ لنفس الغرض أعلاه ................................... مع وافر الاحترام.</div>
    <div>مكتب السيد المعاون الأستاذ فلاح حسن الزاملي/ لنفس الغرض اعلاه ....................... مع وافر الاحترام.</div>
    <div>شعبة الإدارة والحاسبة / للحفظ والارشفة ...................................................................... لطفا</div>
    <div>شعبة المتابعة اللوجستية / للمتابعة .............................................................................. لطفا</div>
  </div>

  <div class="iso-footer">
    <div>Doc. No. IMS/04/F2 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Revision No.: 01 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Revision Date : 2026</div>
    <div>شعبة المتابعة اللوجستية / إعداد: حيدر رحمن خليف</div>
  </div>

  <script>
    (function(){
      var printed = false;
      function runPrint() { if(printed) return; printed = true; window.print(); }
      if(document.readyState === 'complete') runPrint(); else window.onload = runPrint;
      window.onafterprint = function(){ window.close(); };
    })();
  </script>
</body>
</html>`;

  const w = window.open('', '_blank', 'noopener,noreferrer,width=1320,height=900');
  if (!w) return window.print();
  w.document.open();
  w.document.write(html);
  w.document.close();
}

/**
 * طباعة تقرير اللجان الشامل المطور والمخصص للطباعة
 * يتضمن في بدايته لوحة المؤشرات والإحصائيات وتوزيع الحالات والهيئات (مطابقة للصورة المعتمدة)
 * يليه جدول الموقف التفصيلي المخصص للطباعة متضمناً كافة الحقول والقضايا المرتبطة بكل لجنة
 */
export function printComprehensiveCommitteesReport(committees: CommitteeItem[], filterText: string = '') {
  const title = `الموقف التفصيلي والتحليلي للجان التحقيقية والإدارية لعام 2026 ${filterText ? `- ${filterText}` : ''}`;
  const currentDate = new Date().toLocaleDateString('ar-IQ');

  // 1. حساب الإحصائيات والمؤشرات بدقة متطابقة مع شاشة النظام
  const total = committees.length;
  let permanent = 0;
  let investigative = 0;
  let integrity = 0;
  let completed = 0;
  let uncompleted = 0;
  let pendingApproval = 0;
  let cancelled = 0;
  let delayed = 0;

  const entityMap: Record<string, { total: number; completed: number; inProgress: number }> = {};

  committees.forEach((c) => {
    const rawStatus = safeText(c.status || c.statusRaw);
    const s = rawStatus.toLowerCase();
    const combined = ((c.type || '') + ' ' + (c.name || '') + ' ' + (c.subject || '') + ' ' + (c.issues || '')).toLowerCase();

    if (combined.includes('دائمية') || combined.includes('دائميه')) permanent++;
    if (combined.includes('تحقيقية') || combined.includes('تحقيقيه')) investigative++;
    if (combined.includes('نزاهة') || combined.includes('نزاهه') || (c.followupInquiries || '').includes('نزاهة')) integrity++;

    if (s.includes('منجز') || s.includes('مكتمل')) {
      completed++;
    } else if (s.includes('ملغاة') || s.includes('ملغاه')) {
      cancelled++;
    } else {
      uncompleted++;
      if (s.includes('متأخر') || s.includes('متاخر')) delayed++;
    }

    if (s.includes('مصادقة') || (c.legalRecommendations?.includes('رفع التوصيات') && !c.dgApproval)) {
      pendingApproval++;
    }

    const rawWorkplace = (c.workplace || 'مقر الشركة').trim();
    const cleanEntity = rawWorkplace.replace('قسم التنسيق والمتابعة المركزي - ', '').replace('هيأة توزيع ', '').trim();
    if (!entityMap[cleanEntity]) {
      entityMap[cleanEntity] = { total: 0, completed: 0, inProgress: 0 };
    }
    entityMap[cleanEntity].total++;
    if (s.includes('منجز') || s.includes('مكتمل')) {
      entityMap[cleanEntity].completed++;
    } else {
      entityMap[cleanEntity].inProgress++;
    }
  });

  const completedPct = total ? Math.round((completed / total) * 100) : 0;
  const uncompletedPct = total ? Math.round((uncompleted / total) * 100) : 0;
  const pendingPct = total ? Math.round((pendingApproval / total) * 100) : 0;
  const cancelledPct = total ? Math.round((cancelled / total) * 100) : 0;

  const topEntities = Object.entries(entityMap)
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 8);

  const maxEntityTotal = topEntities.length > 0 ? topEntities[0][1].total : 1;

  // 2. توليد صفوف الجدول التفصيلي (نمط احترافي خاص للطباعة يجمع كل حقل مع قضاياه المرتبطة)
  const rowsHtml = committees
    .map((c, i) => {
      const order = printEscape(c.adminOrderNumberAndDate || (c.adminOrderNumber ? `${c.adminOrderNumber} في ${c.adminOrderDate || ''}` : '-'));
      const members = printEscape(c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : '-'));
      const subject = printEscape(c.subject || c.name || c.issues || '-');
      const status = printEscape(c.status || c.statusRaw || 'مستمرة');
      const recs = printEscape(c.legalRecommendations || '');
      const approval = printEscape(c.dgApproval || '');
      const repDate = printEscape(c.completionReportDate || '');
      const delay = printEscape(c.delayReasons || '');
      const inquiries = printEscape(c.followupInquiries || '');
      const response = printEscape(c.headResponse || '');
      const workplace = printEscape(c.workplace || '-');
      const commType = printEscape(c.type || 'تحقيقية');

      let statusBadgeClass = 'status-in-progress';
      if (status.includes('منجز')) statusBadgeClass = 'status-completed';
      else if (status.includes('متأخر') || status.includes('متاخر')) statusBadgeClass = 'status-delayed';
      else if (status.includes('ملغاة')) statusBadgeClass = 'status-cancelled';
      else if (status.includes('مصادقة')) statusBadgeClass = 'status-pending';

      const hasFollowupDetails = recs || approval || repDate || delay || inquiries || response;

      return `
        <tbody class="committee-card-block">
          <!-- السطر الرئيسي: الهيكل الإداري والموضوع -->
          <tr class="main-tr">
            <td class="text-center font-bold seq-cell">${c.seq || i + 1}</td>
            <td class="order-cell">
              <div class="order-no">${order}</div>
              <div class="type-tag">${commType}</div>
              <div class="workplace-tag">${workplace}</div>
            </td>
            <td class="members-cell">
              <div class="members-content">${members}</div>
            </td>
            <td class="subject-cell">
              <div class="subject-content">${subject}</div>
            </td>
            <td class="status-cell">
              <span class="status-badge ${statusBadgeClass}">${status}</span>
              ${repDate ? `<div class="rep-date">تاريخ الإنجاز: <strong>${repDate}</strong></div>` : ''}
            </td>
          </tr>

          <!-- السطر الثانوي: القضايا المرتبطة وإجراءات المتابعة التفصيلية -->
          ${hasFollowupDetails ? `
          <tr class="details-tr">
            <td colspan="5" class="details-td">
              <div class="details-grid">
                ${recs ? `
                  <div class="detail-box">
                    <span class="detail-label">⚖️ رفع التوصيات للقانونية:</span>
                    <span class="detail-val">${recs}</span>
                  </div>
                ` : ''}
                ${approval ? `
                  <div class="detail-box">
                    <span class="detail-label">✍️ مصادقة المدير العام:</span>
                    <span class="detail-val">${approval}</span>
                  </div>
                ` : ''}
                ${delay ? `
                  <div class="detail-box text-rose-alert">
                    <span class="detail-label">⚠️ أسباب التأخير:</span>
                    <span class="detail-val font-bold">${delay}</span>
                  </div>
                ` : ''}
                ${inquiries ? `
                  <div class="detail-box">
                    <span class="detail-label">💬 استفسارات المتابعة:</span>
                    <span class="detail-val">${inquiries}</span>
                  </div>
                ` : ''}
                ${response ? `
                  <div class="detail-box">
                    <span class="detail-label">📩 إجابة رئيس اللجنة:</span>
                    <span class="detail-val">${response}</span>
                  </div>
                ` : ''}
              </div>
            </td>
          </tr>
          ` : ''}
        </tbody>
      `;
    })
    .join('');

  const html = `<!doctype html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>${title}</title>
  <style>
    @page { size: landscape; margin: 8mm 6mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Simplified Arabic', 'Traditional Arabic', 'Arial', sans-serif; }
    html, body { width: 100%; direction: rtl; background: #fff; color: #0f172a; font-size: 11px; line-height: 1.4; }

    /* رأس التقرير الرسمي */
    .report-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px; }
    .header-col-right { text-align: right; width: 30%; }
    .header-col-center { text-align: center; width: 40%; }
    .header-col-left { text-align: left; width: 30%; font-size: 11px; font-weight: bold; }
    .ministry-title { font-size: 13.5px; font-weight: 900; }
    .opdc-title { font-size: 12px; font-weight: bold; color: #334155; }
    .report-main-title { font-size: 16px; font-weight: 900; color: #0f172a; margin-top: 2px; }
    .report-sub-title { font-size: 11px; font-weight: bold; color: #0284c7; }

    /* لوحة المؤشرات العلوية (مطابقة للصورة الثانية 100%) */
    .dashboard-panel { background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 12px; padding: 10px; margin-bottom: 14px; page-break-inside: avoid; }
    .dashboard-title { font-size: 13px; font-weight: 900; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    
    /* شبكة الكروت الإحصائية الـ 8 */
    .kpi-grid { display: grid; grid-template-columns: repeat(8, 1fr); gap: 6px; margin-bottom: 12px; }
    .kpi-card { border-radius: 8px; padding: 6px 8px; color: #fff; text-align: center; position: relative; }
    .kpi-card.c-all { background: linear-gradient(135deg, #2563eb, #1d4ed8); }
    .kpi-card.c-perm { background: linear-gradient(135deg, #0d9488, #047857); }
    .kpi-card.c-inv { background: linear-gradient(135deg, #0891b2, #0284c7); }
    .kpi-card.c-integ { background: linear-gradient(135deg, #7c3aed, #6d28d9); }
    .kpi-card.c-comp { background: linear-gradient(135deg, #059669, #15803d); }
    .kpi-card.c-uncomp { background: linear-gradient(135deg, #d97706, #b45309); }
    .kpi-card.c-pend { background: linear-gradient(135deg, #4f46e5, #4338ca); }
    .kpi-card.c-canc { background: linear-gradient(135deg, #475569, #334155); }
    .kpi-label { font-size: 10px; font-weight: 900; display: block; opacity: 0.95; }
    .kpi-val { font-size: 18px; font-weight: 900; margin: 1px 0; }
    .kpi-sub { font-size: 8.5px; opacity: 0.85; }

    /* القسمان التحليليان (توزيع الحالات وتوزيع الهيئات) */
    .charts-row { display: grid; grid-template-columns: 5fr 7fr; gap: 10px; }
    .chart-box { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; }
    .chart-box-title { font-size: 11.5px; font-weight: 900; color: #0f172a; margin-bottom: 6px; display: flex; justify-content: space-between; }
    
    /* توزيع الحالات */
    .status-bars-list { display: flex; flex-direction: column; gap: 5px; font-size: 10px; }
    .status-bar-item { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
    .status-bar-meta { width: 110px; font-weight: bold; }
    .status-bar-track { flex: 1; height: 9px; background: #f1f5f9; border-radius: 4px; overflow: hidden; }
    .status-bar-fill { height: 100%; border-radius: 4px; }
    .status-bar-count { width: 65px; text-align: left; font-weight: 900; font-family: monospace; }

    /* توزيع الهيئات الأكثر نشاطاً */
    .entities-table { width: 100%; border-collapse: collapse; font-size: 9.5px; }
    .entities-table th { background: #f1f5f9; padding: 3px 5px; font-weight: 900; text-align: center; border: 1px solid #e2e8f0; }
    .entities-table td { padding: 3px 5px; border: 1px solid #e2e8f0; vertical-align: middle; }
    .entity-bar-mini { height: 6px; border-radius: 3px; display: flex; overflow: hidden; background: #e2e8f0; }
    .entity-bar-prog { background: #f59e0b; height: 100%; }
    .entity-bar-comp { background: #10b981; height: 100%; }

    /* فاصل الجدول التفصيلي */
    .section-divider { font-size: 13px; font-weight: 900; color: #0f172a; margin: 14px 0 8px 0; border-right: 4px solid #0284c7; padding-right: 8px; display: flex; justify-content: space-between; align-items: center; }

    /* الجدول التفصيلي المخصص للطباعة */
    table.print-audit-table { width: 100%; border-collapse: collapse; margin-top: 4px; font-size: 10px; }
    table.print-audit-table th { background-color: #0f172a !important; color: #ffffff !important; border: 1.2px solid #0f172a !important; padding: 6px 5px; font-weight: 900; text-align: center; font-size: 10.5px; }
    
    .committee-card-block { border-bottom: 2px solid #0f172a; page-break-inside: avoid !important; break-inside: avoid !important; }
    .main-tr td { border: 1px solid #94a3b8; padding: 6px 6px; vertical-align: top; background: #ffffff; }
    .seq-cell { width: 3.5%; font-size: 12px; font-weight: 900; vertical-align: middle !important; background: #f8fafc !important; }
    .order-cell { width: 18%; }
    .members-cell { width: 22%; }
    .subject-cell { width: 41.5%; }
    .status-cell { width: 15%; text-align: center; vertical-align: middle !important; }

    .order-no { font-weight: 900; font-family: monospace; font-size: 11px; color: #0f172a; }
    .type-tag { display: inline-block; font-size: 9px; font-weight: 900; background: #f1f5f9; padding: 1px 5px; border-radius: 3px; border: 1px solid #cbd5e1; margin-top: 2px; }
    .workplace-tag { font-size: 10px; font-weight: bold; color: #0284c7; margin-top: 2px; }

    .members-content { font-weight: bold; line-height: 1.5; white-space: pre-wrap; font-size: 10px; color: #1e293b; }
    .subject-content { font-weight: bold; line-height: 1.5; text-align: justify; font-size: 10.5px; color: #0f172a; }

    /* شارات الحالة */
    .status-badge { display: inline-block; padding: 3px 8px; border-radius: 4px; font-weight: 900; font-size: 10px; border: 1px solid transparent; }
    .status-completed { background: #dcfce7; color: #15803d; border-color: #86efac; }
    .status-in-progress { background: #fef3c7; color: #b45309; border-color: #fde68a; }
    .status-delayed { background: #fee2e2; color: #b91c1c; border-color: #fca5a5; }
    .status-pending { background: #e0e7ff; color: #4338ca; border-color: #c7d2fe; }
    .status-cancelled { background: #f1f5f9; color: #475569; border-color: #cbd5e1; }
    .rep-date { font-size: 9px; margin-top: 3px; color: #475569; font-weight: bold; }

    /* سطر التفاصيل والقضايا المرتبطة بكل لجنة */
    .details-tr td { border: 1px solid #94a3b8; border-top: 1px dashed #cbd5e1; background: #f8fafc; padding: 5px 8px; }
    .details-grid { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 9.5px; }
    .detail-box { display: flex; align-items: baseline; gap: 4px; }
    .detail-label { font-weight: 900; color: #475569; }
    .detail-val { font-weight: bold; color: #0f172a; }
    .text-rose-alert .detail-label { color: #b91c1c; }
    .text-rose-alert .detail-val { color: #991b1b; }

    /* تذييل الطباعة */
    .footer-stamp { margin-top: 20px; display: flex; justify-content: space-between; font-size: 10.5px; font-weight: bold; border-top: 1.5px solid #0f172a; padding-top: 8px; page-break-inside: avoid; }

    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <!-- رأس التقرير الرسمي -->
  <div class="report-header">
    <div class="header-col-right">
      <div class="ministry-title">جمهورية العراق - وزارة النفط</div>
      <div class="opdc-title">شركة توزيع المنتجات النفطية</div>
      <div class="opdc-title font-bold">قسم التنسيق والمتابعة المركزي</div>
    </div>
    
    <div class="header-col-center">
      <div class="report-main-title">لوحة متابعة اللجان التحقيقية والقضايا الإدارية الذكية</div>
      <div class="report-sub-title">${title}</div>
    </div>
    
    <div class="header-col-left">
      <div>تاريخ الإصدار: <strong>${currentDate}</strong></div>
      <div>إجمالي اللجان المشمولة: <strong>${total} لجنة</strong></div>
      <div>نسبة الإنجاز الكلية: <strong>${completedPct}%</strong></div>
    </div>
  </div>

  <!-- لوحة المؤشرات والإحصائيات وتوزيع الحالات والهيئات (مطابقة للصورة الثانية) -->
  <div class="dashboard-panel">
    <div class="dashboard-title">
      <span>📊 الملخص التحليلي الشامل لموقف اللجان وأوامر التشكيل لعام 2026</span>
      <span style="font-size: 10.5px; font-weight: bold; color: #475569;">تحليل فوري ونسب الإنجاز وتوزيع الهيئات</span>
    </div>

    <!-- شبكة الكروت الـ 8 -->
    <div class="kpi-grid">
      <div class="kpi-card c-all">
        <span class="kpi-label">لجان كلية</span>
        <div class="kpi-val">${total}</div>
        <div class="kpi-sub">كافة الأوامر</div>
      </div>
      <div class="kpi-card c-perm">
        <span class="kpi-label">دائمية</span>
        <div class="kpi-val">${permanent}</div>
        <div class="kpi-sub">أوامر دائمية</div>
      </div>
      <div class="kpi-card c-inv">
        <span class="kpi-label">تحقيقية</span>
        <div class="kpi-val">${investigative}</div>
        <div class="kpi-sub">لجان تحقيق</div>
      </div>
      <div class="kpi-card c-integ">
        <span class="kpi-label">نزاهة</span>
        <div class="kpi-val">${integrity}</div>
        <div class="kpi-sub">هيئة النزاهة</div>
      </div>
      <div class="kpi-card c-comp">
        <span class="kpi-label">منجزة</span>
        <div class="kpi-val">${completed}</div>
        <div class="kpi-sub">مكتملة ومرفوعة</div>
      </div>
      <div class="kpi-card c-uncomp">
        <span class="kpi-label">غير منجزة</span>
        <div class="kpi-val">${uncompleted}</div>
        <div class="kpi-sub">مستمرة / متأخرة</div>
      </div>
      <div class="kpi-card c-pend">
        <span class="kpi-label">قيد المصادقة</span>
        <div class="kpi-val">${pendingApproval}</div>
        <div class="kpi-sub">لدى المدير العام</div>
      </div>
      <div class="kpi-card c-canc">
        <span class="kpi-label">ملغاة</span>
        <div class="kpi-val">${cancelled}</div>
        <div class="kpi-sub">أوامر ملغاة</div>
      </div>
    </div>

    <!-- القسمان التحليليان -->
    <div class="charts-row">
      <!-- 1. التوزيع الإحصائي لموقف اللجان -->
      <div class="chart-box">
        <div class="chart-box-title">
          <span>التوزيع الإحصائي لموقف اللجان</span>
          <span style="color: #0284c7;">حسب الحالة الفعلية</span>
        </div>
        <div class="status-bars-list">
          <div class="status-bar-item">
            <span class="status-bar-meta">منجز (مكتمل)</span>
            <div class="status-bar-track">
              <div class="status-bar-fill" style="width: ${completedPct}%; background: #10b981;"></div>
            </div>
            <span class="status-bar-count" style="color: #059669;">${completed} (${completedPct}%)</span>
          </div>

          <div class="status-bar-item">
            <span class="status-bar-meta">غير منجز (مستمر)</span>
            <div class="status-bar-track">
              <div class="status-bar-fill" style="width: ${uncompletedPct}%; background: #f59e0b;"></div>
            </div>
            <span class="status-bar-count" style="color: #d97706;">${uncompleted} (${uncompletedPct}%)</span>
          </div>

          <div class="status-bar-item">
            <span class="status-bar-meta">قيد المصادقة</span>
            <div class="status-bar-track">
              <div class="status-bar-fill" style="width: ${pendingPct}%; background: #6366f1;"></div>
            </div>
            <span class="status-bar-count" style="color: #4f46e5;">${pendingApproval} (${pendingPct}%)</span>
          </div>

          <div class="status-bar-item">
            <span class="status-bar-meta">ملغاة</span>
            <div class="status-bar-track">
              <div class="status-bar-fill" style="width: ${cancelledPct}%; background: #64748b;"></div>
            </div>
            <span class="status-bar-count" style="color: #475569;">${cancelled} (${cancelledPct}%)</span>
          </div>
        </div>
      </div>

      <!-- 2. توزيع اللجان حسب الهيئات والأفرع الأكثر نشاطاً -->
      <div class="chart-box">
        <div class="chart-box-title">
          <span>توزيع اللجان حسب الهيئات والأفرع الأكثر نشاطاً</span>
          <span style="color: #0284c7;">أعلى 8 جهات مسجلة</span>
        </div>
        <table class="entities-table">
          <thead>
            <tr>
              <th style="width: 32%;">اسم الهيأة / الفرع</th>
              <th style="width: 40%;">الموقف النسبي</th>
              <th style="width: 14%;">قيد الإجراء</th>
              <th style="width: 14%;">منجز</th>
            </tr>
          </thead>
          <tbody>
            ${topEntities.map(([name, data]) => {
              const inProgPct = data.total ? Math.round((data.inProgress / data.total) * 100) : 0;
              const compPct = 100 - inProgPct;
              return `
                <tr>
                  <td class="font-bold">${name} (${data.total})</td>
                  <td>
                    <div class="entity-bar-mini" title="قيد الإجراء: ${data.inProgress} | منجز: ${data.completed}">
                      <div class="entity-bar-prog" style="width: ${inProgPct}%;"></div>
                      <div class="entity-bar-comp" style="width: ${compPct}%;"></div>
                    </div>
                  </td>
                  <td class="text-center font-bold" style="color: #d97706;">${data.inProgress}</td>
                  <td class="text-center font-bold" style="color: #059669;">${data.completed}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <!-- فاصل بداية السجل التفصيلي -->
  <div class="section-divider">
    <span>📋 جدول الموقف التفصيلي ومتابعة القضايا المرتبطة بكل لجنة</span>
    <span style="font-size: 11px; font-weight: normal; color: #475569;">يتضمن كل حقل تفاصيله القانونية ومصادقاته وأسباب التأخير</span>
  </div>

  <!-- الجدول التفصيلي المخصص للطباعة -->
  <table class="print-audit-table">
    <thead>
      <tr>
        <th style="width: 3.5%;">ت</th>
        <th style="width: 18%;">أمر التشكيل والنوع والجهة</th>
        <th style="width: 22%;">رئيس وأعضاء اللجنة</th>
        <th style="width: 41.5%;">موضوع اللجنة والمهام المكلفة بها (القضية)</th>
        <th style="width: 15%;">حالة الإنجاز والموقف</th>
      </tr>
    </thead>
    ${rowsHtml}
  </table>

  <!-- تذييل التقرير وتوقيع الإدارة -->
  <div class="footer-stamp">
    <div>إعداد وتدقيق: <strong>شعبة المتابعة اللوجستية</strong></div>
    <div>المصادقة: <strong>علي صباح حسن / مدير قسم التنسيق والمتابعة المركزي</strong></div>
    <div>Doc. No. IMS/04/F2 &nbsp;&nbsp;|&nbsp;&nbsp; Revision No.: 01 &nbsp;&nbsp;|&nbsp;&nbsp; Revision Date: 2026</div>
  </div>

  <script>
    (function(){
      var printed = false;
      function runPrint() { if(printed) return; printed = true; window.print(); }
      if(document.readyState === 'complete') runPrint(); else window.onload = runPrint;
      window.onafterprint = function(){ window.close(); };
    })();
  </script>
</body>
</html>`;

  const w = window.open('', '_blank', 'noopener,noreferrer,width=1400,height=900');
  if (!w) return window.print();
  w.document.open();
  w.document.write(html);
  w.document.close();
}
