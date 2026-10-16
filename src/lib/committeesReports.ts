import * as ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import JSZip from 'jszip';

export interface CommitteeSubCase {
  id: string;
  caseNumber?: string;
  caseDate?: string;
  subject: string;
  entity?: string;
  status?: string;
  followup?: string;
  response?: string;
  completionDate?: string;
  notes?: string;
  headAndMembers?: string;
  legalRecommendations?: string;
  dgApproval?: string;
  delayReasons?: string;
  createdAt?: any;
}

export interface CommitteeItem {
  id?: string;
  seq?: number | string;
  name?: string;
  adminOrderNumberAndDate?: string;
  adminOrderNumber?: string;
  adminOrderDate?: string;
  headAndMembers?: string;
  headName?: string;
  type?: string;
  subject?: string;
  status?: string;
  statusRaw?: string;
  legalRecommendations?: string;
  dgApproval?: string;
  completionReportDate?: string;
  delayReasons?: string;
  followupInquiries?: string;
  headResponse?: string;
  workplace?: string;
  subCases?: CommitteeSubCase[];
  followupList?: string[];
  responseList?: string[];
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
 * 1. تقرير اللجان الشامل - تصدير إكسل لكافة الأعمدة الـ 14 المعتمدة في ملف "النظام الجديد لمتابعة اللجان.xlsx"
 */
export async function exportComprehensiveCommitteesXlsx(committees: CommitteeItem[], titleSuffix: string = '') {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('النظام الجديد لمتابعة اللجان', {
    views: [{ rightToLeft: true }],
    properties: { defaultRowHeight: 25 },
  });

  // الأعمدة الـ 14 المعتمدة في ورقة3 من ملف "النظام الجديد لمتابعة اللجان.xlsx"
  const columnsDef = [
    { header: 'التسلسل', key: 'seq', width: 9 },
    { header: 'اسم اللجنة', key: 'name', width: 34 },
    { header: 'رقم وتاريخ تشكيل اللجنة', key: 'adminOrder', width: 22 },
    { header: 'اسماء رئيس اللجنة والاعضاء', key: 'headAndMembers', width: 38 },
    { header: 'نوع اللجنة', key: 'type', width: 16 },
    { header: 'موضوع اللجنة والمهام المكلفة بها', key: 'subject', width: 44 },
    { header: 'حالة انجاز اللجنة  مستمر / منجز / متاخر', key: 'status', width: 20 },
    { header: 'رفع التوصيات الى القانونية', key: 'legalRecommendations', width: 28 },
    { header: 'المصادقة من قبل المدير العام', key: 'dgApproval', width: 24 },
    { header: 'تاريخ تقرير انجاز اللجنة', key: 'completionReportDate', width: 20 },
    { header: 'اسباب التاخير', key: 'delayReasons', width: 30 },
    { header: 'الاستفسارات من قبل المتابعة', key: 'followupInquiries', width: 26 },
    { header: 'اجابة رئيس اللجنة', key: 'headResponse', width: 28 },
    { header: 'اسم الهيأة او الفرع', key: 'workplace', width: 24 },
  ];

  worksheet.columns = columnsDef;

  // سطر الترويسة الرئيسية
  worksheet.mergeCells('A1:N1');
  const titleCell = worksheet.getCell('A1');
  titleCell.value = 'وزارة النفط - شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي - شعبة المتابعة اللوجستية';
  titleCell.font = { name: 'Arial', size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(1).height = 34;

  // السطر الثاني: اسم الموقف والعدد
  worksheet.mergeCells('A2:N2');
  const subTitleCell = worksheet.getCell('A2');
  subTitleCell.value = `جدول متابعة أعمال وقضايا اللجان التحقيقية والإدارية المعتمد لعام 2026 ${titleSuffix ? `(${titleSuffix})` : ''} - إجمالي (${committees.length}) لجنة وقضية`;
  subTitleCell.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FF0284C7' } };
  subTitleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F9FF' } };
  subTitleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(2).height = 28;

  // سطر رؤوس الأعمدة الـ 14
  const headerRow = worksheet.getRow(3);
  headerRow.height = 36;
  columnsDef.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = col.header;
    cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'medium' },
      right: { style: 'thin' },
    };
  });

  // إضافة صفوف البيانات
  committees.forEach((c, index) => {
    const rowNumber = index + 4;
    const row = worksheet.getRow(rowNumber);

    const orderText = safeText(c.adminOrderNumberAndDate || (c.adminOrderNumber ? `${c.adminOrderNumber} في ${c.adminOrderDate || ''}` : ''));
    const membersText = safeText(c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : ''));
    const commName = safeText(c.name || c.subject || '');
    const subjectText = safeText(c.subject || c.name || c.issues || '');
    const statusText = safeText(c.status || c.statusRaw || 'مستمر');

    row.getCell(1).value = c.seq || index + 1;
    row.getCell(2).value = commName;
    row.getCell(3).value = orderText;
    row.getCell(4).value = membersText;
    row.getCell(5).value = safeText(c.type || 'تحقيقية');
    row.getCell(6).value = subjectText;
    row.getCell(7).value = statusText;
    row.getCell(8).value = safeText(c.legalRecommendations || '');
    row.getCell(9).value = safeText(c.dgApproval || '');
    row.getCell(10).value = safeText(c.completionReportDate || '');
    row.getCell(11).value = safeText(c.delayReasons || '');
    row.getCell(12).value = safeText(c.followupInquiries || '');
    row.getCell(13).value = safeText(c.headResponse || '');
    row.getCell(14).value = safeText(c.workplace || '');

    const isEven = index % 2 === 0;
    const bgArgb = isEven ? 'FFFFFFFF' : 'FFF8FAFC';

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

    for (let cIdx = 1; cIdx <= 14; cIdx++) {
      const cell = row.getCell(cIdx);
      cell.font = { name: 'Arial', size: 10, bold: cIdx === 1 || cIdx === 7 };
      cell.alignment = {
        vertical: 'middle',
        horizontal: cIdx === 2 || cIdx === 4 || cIdx === 6 || cIdx === 11 || cIdx === 12 || cIdx === 13 ? 'right' : 'center',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      if (cIdx === 7) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: statusBg } };
        cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: statusFg } };
      } else {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
      }
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const filename = `النظام_الجديد_لمتابعة_اللجان_${new Date().toISOString().slice(0, 10)}.xlsx`;
  saveAs(blob, filename);
}

/**
 * 2. تقرير الرقابة المالية - تصدير إكسل رسمي مطابق للصورة والملف المعتمد (8 أعمدة)
 */
export async function exportFinancialAuditXlsx(committees: CommitteeItem[]) {
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('موقف اللجان - الرقابة المالية', {
    views: [{ rightToLeft: true }],
    properties: { defaultRowHeight: 25 },
  });

  worksheet.columns = [
    { header: 'ت', key: 'seq', width: 8 },
    { header: 'اسم اللجنة', key: 'headAndMembers', width: 38 },
    { header: 'رقم وتاريخ أمر تشكيلها', key: 'adminOrder', width: 24 },
    { header: 'نوع اللجنة (تحقيقية / تدقيقية)', key: 'type', width: 22 },
    { header: 'موضوع اللجنة (المهام المكلفة بها)', key: 'subject', width: 45 },
    { header: 'حالة اللجنة (منجزة/مستمرة/متأخرة)', key: 'status', width: 22 },
    { header: 'تاريخ تقرير انجاز عمل اللجنة', key: 'completionReportDate', width: 22 },
    { header: 'أسباب التأخير', key: 'delayReasons', width: 34 },
  ];

  // ترويسة المذكرة الرسمية
  worksheet.mergeCells('A1:H1');
  const h1 = worksheet.getCell('A1');
  h1.value = 'وزارة النفط - شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي - مـذكـرة';
  h1.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  h1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } };
  h1.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(1).height = 32;

  worksheet.mergeCells('A2:H2');
  const h2 = worksheet.getCell('A2');
  h2.value = 'إلى /  هيأة الشؤون المالية المحترمة';
  h2.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FF111827' } };
  h2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
  h2.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(2).height = 26;

  worksheet.mergeCells('A3:H3');
  const h3 = worksheet.getCell('A3');
  h3.value = 'م/ موقف - اللجان التحقيقية';
  h3.font = { name: 'Arial', size: 13, bold: true, underline: true, color: { argb: 'FF000000' } };
  h3.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(3).height = 26;

  worksheet.mergeCells('A4:H4');
  const h4 = worksheet.getCell('A4');
  h4.value = 'تحية طيبة ،، لنرفق طياً جدول تفاصيل موقف إنجاز أعمال اللجان التحقيقية والدائميةفي شركتنا والمبينة تفاصيلها في الجدول ادناه :-';
  h4.font = { name: 'Arial', size: 11, bold: true, italic: true, color: { argb: 'FF1F2937' } };
  h4.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  h4.alignment = { vertical: 'middle', horizontal: 'right', wrapText: true };
  worksheet.getRow(4).height = 30;

  // سطر رؤوس الأعمدة الـ 8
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

  // إضافة البيانات
  committees.forEach((c, index) => {
    const rowNumber = index + 6;
    const row = worksheet.getRow(rowNumber);

    const orderText = safeText(c.adminOrderNumberAndDate || (c.adminOrderNumber ? `${c.adminOrderNumber} في ${c.adminOrderDate || ''}` : ''));
    const membersText = safeText(c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : ''));
    const subjectText = safeText(c.subject || c.name || c.issues || '');
    const statusText = safeText(c.status || c.statusRaw || 'مستمر');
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

  const sigRow3 = worksheet.getRow(lastDataRow + 6);
  sigRow3.getCell(2).value = `تاريخ التوقيع:      / ${currentMonth} / ${currentYear}`;
  sigRow3.getCell(2).font = { name: 'Arial', size: 10, bold: true };
  sigRow3.getCell(2).alignment = { horizontal: 'center' };

  const distRow = worksheet.getRow(lastDataRow + 8);
  distRow.getCell(1).value = 'نسخة منه إلى: مكتب السيد المدير العام | مكتب السيد المعاون محمود بدر عبد | مكتب السيد المعاون فلاح حسن الزاملي | شعبة الإدارة والحاسبة | شعبة المتابعة اللوجستية';
  distRow.getCell(1).font = { name: 'Arial', size: 10, bold: true, italic: true };
  worksheet.mergeCells(`A${lastDataRow + 8}:H${lastDataRow + 8}`);

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const filename = `تقرير_الرقابة_المالية_موقف_اللجان_${new Date().toISOString().slice(0, 10)}.xlsx`;
  saveAs(blob, filename);
}

function escapeXmlText(unsafe: any): string {
  return String(unsafe ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * 3. تصدير كتاب موقف اللجان التحقيقية (الرقابة المالية) بصيغة Word (.docx) حقيقية
 * مطابق 100% لملف Word المعتمد مع تحديث شهر التوقيع ديناميكياً بوقت السحب
 */
export async function exportOfficialAuditDocx(committees: CommitteeItem[]) {
  try {
    const currentMonth = new Date().getMonth() + 1;
    const resp = await fetch('/docx-assets/audit_committees_official_letter.docx');
    if (!resp.ok) {
      throw new Error('تعذر تحميل قالب ملف Word للرقابة المالية');
    }
    const templateBuf = await resp.arrayBuffer();
    const zip = await JSZip.loadAsync(templateBuf);
    let docXml = await zip.file('word/document.xml')?.async('string');
    if (!docXml) throw new Error('ملف XML غير موجود داخل القالب');

    // تحديث شهر التوقيع ديناميكياً بوقت السحب (بدلاً من الشهر الثابت)
    const monthPattern = /(<w:t xml:space="preserve">\/\s*<\/w:t><\/w:r><w:r[^>]*>(?:<w:rPr>.*?<\/w:rPr>)?<w:t>)(\d{1,2})(<\/w:t><\/w:r><w:r[^>]*>(?:<w:rPr>.*?<\/w:rPr>)?<w:t>\/\s*202)/g;
    docXml = docXml.replace(monthPattern, `$1${currentMonth}$3`);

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
      const status = safeText(c.status || c.statusRaw || 'مستمر');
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
 * أداة موحدة لطباعة التقارير الرسمية عبر iframe خفي معزول
 * تمنع فتح أي نافذة بيضاء فارغة، وتمنع طباعة الشاشة الفوضوية أو أزرار التطبيق
 */
export function printHtmlViaIframe(html: string) {
  if (typeof window === 'undefined') return;

  const frameId = 'app-report-print-frame';
  const existingFrame = document.getElementById(frameId);
  if (existingFrame) {
    try {
      existingFrame.remove();
    } catch {}
  }

  const iframe = document.createElement('iframe');
  iframe.id = frameId;
  iframe.setAttribute('style', 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;z-index:-9999;');
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    console.error('تعذر الوصول إلى نافذة الطباعة');
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const handlePrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (err) {
      console.error('خطأ أثناء تشغيل أمر الطباعة:', err);
    }
  };

  // التأكد من اكتمال تحميل عناصر ورسوميات التقرير قبل استدعاء نافذة الطباعة
  if (iframe.contentWindow?.document.readyState === 'complete') {
    setTimeout(handlePrint, 350);
  } else {
    iframe.onload = () => {
      setTimeout(handlePrint, 350);
    };
    setTimeout(handlePrint, 800);
  }
}

/**
 * 4. طباعة تقرير الرقابة المالية - مطابق 100% للصورة المرفقة ومذكرة الرقابة (8 أعمدة)
 * مع تحديث شهر التوقيع ديناميكياً بوقت السحب وبدون أي نوافذ بيضاء أو قص
 */
export function printFinancialAuditReport(committees: CommitteeItem[], options?: { date?: string; docNumber?: string }) {
  const currentDate = options?.date || new Date().toLocaleDateString('ar-IQ');
  const docNumber = options?.docNumber || '';
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  const total = committees.length;
  let completed = 0;
  let inProgress = 0;
  let delayed = 0;
  let permanent = 0;
  let investigative = 0;

  committees.forEach((c) => {
    const s = safeText(c.status || c.statusRaw).toLowerCase();
    const typeStr = ((c.type || '') + ' ' + (c.name || '') + ' ' + (c.subject || '')).toLowerCase();
    if (typeStr.includes('دائمية') || typeStr.includes('دائميه')) permanent++;
    if (typeStr.includes('تحقيقية') || typeStr.includes('تحقيقيه')) investigative++;

    if (s.includes('منجز') || s.includes('مكتمل')) {
      completed++;
    } else if (s.includes('متأخر') || s.includes('متاخر')) {
      delayed++;
      inProgress++;
    } else {
      inProgress++;
    }
  });

  const completedPct = total ? Math.round((completed / total) * 100) : 0;

  const rowsHtml = committees
    .map((c, i) => {
      const orderText = printEscape(c.adminOrderNumberAndDate || (c.adminOrderNumber ? `${c.adminOrderNumber} في ${c.adminOrderDate || ''}` : '-'));
      const membersText = printEscape(c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : '-'));
      const subjectText = printEscape(c.subject || c.name || c.issues || '-');
      const statusText = printEscape(c.status || c.statusRaw || 'مستمر');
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
  <title>مذكرة إعداد موقف - اللجان التحقيقية</title>
  <style>
    @page { size: A4 landscape; margin: 8mm 6mm; }
    * { 
      box-sizing: border-box; 
      margin: 0; 
      padding: 0; 
      font-family: 'IBM Plex Sans Arabic', 'Cairo', 'Traditional Arabic', 'Arial', sans-serif;
      -webkit-print-color-adjust: exact !important; 
      print-color-adjust: exact !important; 
    }
    html, body { width: 100%; direction: rtl; background: #fff; color: #000; font-size: 11.5px; line-height: 1.35; }
    
    .official-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 10px; }
    .header-right { text-align: right; width: 32%; font-weight: bold; line-height: 1.5; font-size: 12.5px; }
    .header-center { text-align: center; width: 36%; }
    .header-center .logo-emblem { width: 52px; height: auto; margin: 0 auto 3px auto; display: block; object-fit: contain; }
    .header-left { text-align: left; width: 32%; font-weight: bold; font-size: 12.5px; line-height: 1.5; }
    
    .memo-badge { display: inline-block; padding: 2px 20px; border: 1.5px solid #000; border-radius: 4px; font-weight: 900; font-size: 13px; margin-top: 3px; }
    
    .recipient-block { margin: 8px 0 6px 0; font-size: 13.5px; font-weight: 900; line-height: 1.6; }
    .subject-block { text-align: center; margin: 6px 0 8px 0; font-size: 14.5px; font-weight: 900; }
    .subject-block span { border-bottom: 2px solid #000; padding-bottom: 2px; }
    
    .intro-paragraph { margin-bottom: 8px; font-size: 12.5px; font-weight: bold; line-height: 1.7; text-align: justify; }

    .kpi-summary-strip {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      padding: 6px 12px;
      border-radius: 6px;
      margin-bottom: 10px;
      font-size: 11px;
    }
    .kpi-badge strong { color: #0f172a; }
    
    table.audit-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 10.5px; }
    table.audit-table th, table.audit-table td { border: 1.2px solid #000 !important; padding: 4.5px 4px; vertical-align: middle; }
    table.audit-table th { background-color: #f1f5f9 !important; font-weight: 900; text-align: center; font-size: 11px; }
    table.audit-table thead { display: table-header-group; }
    table.audit-table tfoot { display: table-footer-group; }
    table.audit-table tr { page-break-inside: avoid; }
    
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .font-bold { font-weight: bold; }
    .whitespace-pre-wrap { white-space: pre-wrap; word-break: break-word; }
    
    .status-done { color: #047857; font-weight: 900; }
    .status-delayed { color: #b91c1c; font-weight: 900; }
    
    .closing-block { margin-top: 10px; font-size: 12.5px; font-weight: 900; }
    
    .signature-section { display: flex; justify-content: flex-end; margin-top: 16px; padding-left: 30px; page-break-inside: avoid; }
    .signature-box { text-align: center; width: 280px; }
    .signature-box .sig-name { font-size: 15px; font-weight: 900; margin-bottom: 2px; }
    .signature-box .sig-role { font-size: 12px; font-weight: bold; margin-bottom: 2px; }
    .signature-box .sig-date { font-size: 12px; font-weight: bold; letter-spacing: 1px; }
    
    .distribution-section { margin-top: 16px; font-size: 10.5px; font-weight: bold; line-height: 1.7; page-break-inside: avoid; }
    .distribution-section .dist-title { font-weight: 900; margin-bottom: 2px; font-size: 11px; }
    
    .iso-footer { margin-top: 16px; border-top: 1.5px solid #000; padding-top: 4px; display: flex; justify-content: space-between; font-size: 9.5px; font-weight: bold; page-break-inside: avoid; }
  </style>
</head>
<body>
  <div class="official-header">
    <div class="header-right">
      <div>جمهوريـــة العـراق | وزارة النفط</div>
      <div style="font-size: 10px; direction: ltr; text-align: right; color: #555;">Republic of Iraq | Ministry of oil</div>
    </div>
    
    <div class="header-center">
      <img class="logo-emblem" src="/docx-assets/opdc_logo.jpeg" alt="Logo" onerror="this.style.display='none'"/>
      <div style="font-size: 13px; font-weight: 900;">شركة توزيع المنتجات النفطية</div>
      <div style="font-size: 12px; font-weight: bold;">قسم التنسيق والمتابعة المركزي</div>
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
    <span>م/ موقف - اللجان التحقيقية</span>
  </div>

  <div class="intro-paragraph">
    <span style="display: block; margin-bottom: 2px;">تحية طيبة ،،</span>
    لنرفق طياً جدول تفاصيل موقف إنجاز أعمال اللجان التحقيقية والدائمية في شركتنا والمبينة تفاصيلها في الجدول أدناه :-
  </div>

  <div class="kpi-summary-strip">
    <div class="kpi-badge"><strong>إجمالي اللجان:</strong> ${total}</div>
    <div class="kpi-badge"><strong>المنجزة:</strong> <span class="status-done">${completed} (${completedPct}%)</span></div>
    <div class="kpi-badge"><strong>قيد الإجراء:</strong> ${inProgress}</div>
    <div class="kpi-badge"><strong>متأخرة:</strong> <span class="status-delayed">${delayed}</span></div>
    <div class="kpi-badge"><strong>تحقيقية:</strong> ${investigative}</div>
    <div class="kpi-badge"><strong>دائمية:</strong> ${permanent}</div>
  </div>

  <table class="audit-table">
    <thead>
      <tr>
        <th style="width: 4%;">ت</th>
        <th style="width: 20%;">اسم اللجنة</th>
        <th style="width: 12%;">رقم وتاريخ<br/>أمر تشكيلها</th>
        <th style="width: 10%;">نوع اللجنة<br/>(تحقيقية / تدقيقية)</th>
        <th style="width: 26%;">موضوع اللجنة<br/>(المهام المكلفة بها)</th>
        <th style="width: 10%;">حالة اللجنة<br/>(منجزة/مستمرة/متأخرة)</th>
        <th style="width: 9%;">تاريخ تقرير<br/>انجاز عمل اللجنة</th>
        <th style="width: 9%;">أسباب التأخير</th>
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
      <div class="sig-date">&nbsp;&nbsp;&nbsp;&nbsp; / ${String(currentMonth).padStart(2, '0')} / ${currentYear}</div>
    </div>
  </div>

  <div class="distribution-section">
    <div class="dist-title">نسخة منه إلى:</div>
    <div>مكتب السيد المدير العام / للتفضل بالاطلاع ................................... مع وافر الاحترام.</div>
    <div>مكتب السيد المعاون محمود بدر عبد/ للتفضل بالاطلاع ...................... مع وافر الاحترام.</div>
    <div>مكتب السيد المعاون الأستاذ فلاح حسن الزاملي/ للتفضل بالاطلاع .......... مع وافر الاحترام.</div>
    <div>شعبة الإدارة والحاسبة / للحفظ والارشفة ...................................................... لطفا</div>
    <div>شعبة المتابعة اللوجستية / للمتابعة .............................................................. لطفا</div>
  </div>

  <div class="iso-footer">
    <div>Doc. No. IMS/04/F2 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Revision No.: 01 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Revision Date : 2026</div>
    <div>شعبة المتابعة اللوجستية / قسم التنسيق والمتابعة المركزي</div>
  </div>
</body>
</html>`;

  printHtmlViaIframe(html);
}

/**
 * 5. طباعة تقرير اللجان الشامل - موجه للسيد المدير العام المحترم (مطالعة) مع الشعار وكافة الأعمدة الـ 14
 * يطبع كافة السجلات المفلترة دون اقتصار على ترقيم الصفحات وبدون أي نوافذ بيضاء
 */
export function printComprehensiveCommitteesReport(committees: CommitteeItem[], filterText: string = '') {
  const currentDate = new Date().toLocaleDateString('ar-IQ');
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  const total = committees.length;
  let completed = 0;
  let inProgress = 0;
  let delayed = 0;
  let permanent = 0;
  let investigative = 0;
  let integrity = 0;
  let pendingApproval = 0;

  committees.forEach((c) => {
    const s = safeText(c.status || c.statusRaw).toLowerCase();
    const typeStr = ((c.type || '') + ' ' + (c.name || '') + ' ' + (c.subject || '') + ' ' + (c.issues || '')).toLowerCase();
    if (typeStr.includes('دائمية') || typeStr.includes('دائميه')) permanent++;
    if (typeStr.includes('تحقيقية') || typeStr.includes('تحقيقيه')) investigative++;
    if (typeStr.includes('نزاهة') || typeStr.includes('نزاهه') || (c.followupInquiries || '').includes('نزاهة')) integrity++;

    if (s.includes('منجز') || s.includes('مكتمل')) {
      completed++;
    } else if (s.includes('متأخر') || s.includes('متاخر')) {
      delayed++;
      inProgress++;
    } else {
      inProgress++;
    }

    if (s.includes('مصادقة') || (c.legalRecommendations?.includes('رفع التوصيات') && !c.dgApproval)) {
      pendingApproval++;
    }
  });

  const completedPct = total ? Math.round((completed / total) * 100) : 0;

  const rowsHtml = committees
    .map((c, i) => {
      const order = printEscape(c.adminOrderNumberAndDate || (c.adminOrderNumber ? `${c.adminOrderNumber} في ${c.adminOrderDate || ''}` : '-'));
      const members = printEscape(c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : '-'));
      const commName = printEscape(c.name || c.subject || '-');
      const subject = printEscape(c.subject || c.name || c.issues || '-');
      const status = printEscape(c.status || c.statusRaw || 'مستمر');
      const recs = printEscape(c.legalRecommendations || '-');
      const approval = printEscape(c.dgApproval || '-');
      const repDate = printEscape(c.completionReportDate || '-');
      const delay = printEscape(c.delayReasons || '-');
      const inquiries = printEscape(c.followupInquiries || '-');
      const response = printEscape(c.headResponse || '-');
      const workplace = printEscape(c.workplace || '-');
      const commType = printEscape(c.type || 'تحقيقية');

      return `
        <tr>
          <td class="text-center font-bold">${c.seq || i + 1}</td>
          <td class="text-right whitespace-pre-wrap font-bold">${commName}</td>
          <td class="text-center font-bold">${order}</td>
          <td class="text-right whitespace-pre-wrap">${members}</td>
          <td class="text-center">${commType}</td>
          <td class="text-right whitespace-pre-wrap">${subject}</td>
          <td class="text-center font-bold ${status.includes('منجز') ? 'status-done' : status.includes('متأخر') ? 'status-delayed' : ''}">${status}</td>
          <td class="text-center whitespace-pre-wrap">${recs}</td>
          <td class="text-center">${approval}</td>
          <td class="text-center">${repDate}</td>
          <td class="text-right whitespace-pre-wrap ${delay !== '-' ? 'status-delayed' : ''}">${delay}</td>
          <td class="text-right whitespace-pre-wrap">${inquiries}</td>
          <td class="text-right whitespace-pre-wrap">${response}</td>
          <td class="text-center font-bold">${workplace}</td>
        </tr>
      `;
    })
    .join('');

  const html = `<!doctype html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>مطالعة - الموقف التفصيلي الشامل لأعمال اللجان التحقيقية والإدارية</title>
  <style>
    @page { size: A4 landscape; margin: 7mm 5mm; }
    * { 
      box-sizing: border-box; 
      margin: 0; 
      padding: 0; 
      font-family: 'IBM Plex Sans Arabic', 'Cairo', 'Traditional Arabic', 'Arial', sans-serif;
      -webkit-print-color-adjust: exact !important; 
      print-color-adjust: exact !important; 
    }
    html, body { width: 100%; direction: rtl; background: #fff; color: #000; font-size: 9.5px; line-height: 1.3; }

    .official-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 10px; }
    .header-right { text-align: right; width: 32%; font-weight: bold; line-height: 1.5; font-size: 11.5px; }
    .header-center { text-align: center; width: 36%; }
    .header-center .logo-emblem { width: 55px; height: auto; margin: 0 auto 3px auto; display: block; object-fit: contain; }
    .header-left { text-align: left; width: 32%; font-weight: bold; font-size: 11.5px; line-height: 1.5; }

    .study-badge { display: inline-block; padding: 2px 24px; border: 2px solid #000; border-radius: 4px; font-weight: 900; font-size: 13px; margin-top: 3px; }

    .recipient-block { margin: 8px 0 5px 0; font-size: 14px; font-weight: 900; line-height: 1.6; }
    .subject-block { text-align: center; margin: 5px 0 8px 0; font-size: 14px; font-weight: 900; }
    .subject-block span { border-bottom: 2px solid #000; padding-bottom: 2px; }

    .intro-paragraph { margin-bottom: 8px; font-size: 12px; font-weight: bold; line-height: 1.6; text-align: justify; }

    .kpi-summary-strip {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      padding: 5px 10px;
      border-radius: 6px;
      margin-bottom: 10px;
      font-size: 10.5px;
    }
    .kpi-badge strong { color: #0f172a; }

    table.comprehensive-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 9px; }
    table.comprehensive-table th, table.comprehensive-table td { border: 1px solid #000 !important; padding: 3px 2.5px; vertical-align: middle; }
    table.comprehensive-table th { background-color: #f1f5f9 !important; font-weight: 900; text-align: center; font-size: 9.5px; }
    table.comprehensive-table thead { display: table-header-group; }
    table.comprehensive-table tfoot { display: table-footer-group; }
    table.comprehensive-table tr { page-break-inside: avoid; }

    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .font-bold { font-weight: bold; }
    .whitespace-pre-wrap { white-space: pre-wrap; word-break: break-word; }

    .status-done { color: #047857; font-weight: 900; }
    .status-delayed { color: #b91c1c; font-weight: 900; }

    .closing-block { margin-top: 10px; font-size: 12px; font-weight: 900; }

    .signature-section { display: flex; justify-content: flex-end; margin-top: 14px; padding-left: 20px; page-break-inside: avoid; }
    .signature-box { text-align: center; width: 280px; }
    .signature-box .sig-name { font-size: 14.5px; font-weight: 900; margin-bottom: 2px; }
    .signature-box .sig-role { font-size: 11.5px; font-weight: bold; margin-bottom: 2px; }
    .signature-box .sig-date { font-size: 11.5px; font-weight: bold; letter-spacing: 1px; }

    .distribution-section { margin-top: 14px; font-size: 9.5px; font-weight: bold; line-height: 1.6; page-break-inside: avoid; }
    .distribution-section .dist-title { font-weight: 900; margin-bottom: 2px; font-size: 10px; }

    .iso-footer { margin-top: 16px; border-top: 1.5px solid #000; padding-top: 4px; display: flex; justify-content: space-between; font-size: 9px; font-weight: bold; page-break-inside: avoid; }
  </style>
</head>
<body>
  <div class="official-header">
    <div class="header-right">
      <div>جمهوريـــة العـراق - وزارة النفط</div>
      <div>شركة توزيع المنتجات النفطية</div>
      <div>قسم التنسيق والمتابعة المركزي</div>
    </div>
    
    <div class="header-center">
      <img class="logo-emblem" src="/docx-assets/opdc_logo.jpeg" alt="Logo" onerror="this.style.display='none'"/>
      <div style="font-size: 13px; font-weight: 900;">شركة توزيع المنتجات النفطية</div>
      <div class="study-badge">مـطـالـعـة</div>
    </div>
    
    <div class="header-left">
      <div>التاريخ : ${printEscape(currentDate)}</div>
      <div>الموقف : لعام 2026 ${filterText ? `(${printEscape(filterText)})` : ''}</div>
      <div>إجمالي السجلات : (${committees.length}) لجنة</div>
    </div>
  </div>

  <div class="recipient-block">
    <div>إلى /  السيد المدير العام المحترم</div>
  </div>

  <div class="subject-block">
    <span>م/ موقف تفصيلي شامل لأعمال اللجان التحقيقية والإدارية لعام 2026</span>
  </div>

  <div class="intro-paragraph">
    <span style="display: block; margin-bottom: 2px;">تحية طيبة ،،</span>
    نرفع لسيادتكم طياً الموقف التفصيلي الشامل لأعمال اللجان التحقيقية والدائمية ولجان النزاهة في شركتنا وقضاياها الإدارية وموقف إنجازها والمبينة تفاصيلها في الجدول أدناه :-
  </div>

  <div class="kpi-summary-strip">
    <div class="kpi-badge"><strong>إجمالي اللجان والقضايا:</strong> ${total}</div>
    <div class="kpi-badge"><strong>المنجزة:</strong> <span class="status-done">${completed} (${completedPct}%)</span></div>
    <div class="kpi-badge"><strong>قيد الإجراء:</strong> ${inProgress}</div>
    <div class="kpi-badge"><strong>متأخرة:</strong> <span class="status-delayed">${delayed}</span></div>
    <div class="kpi-badge"><strong>تحقيقية:</strong> ${investigative}</div>
    <div class="kpi-badge"><strong>دائمية:</strong> ${permanent}</div>
    <div class="kpi-badge"><strong>قضايا نزاهة:</strong> ${integrity}</div>
    <div class="kpi-badge"><strong>قيد المصادقة:</strong> ${pendingApproval}</div>
  </div>

  <table class="comprehensive-table">
    <thead>
      <tr>
        <th style="width: 2.5%;">ت</th>
        <th style="width: 11%;">اسم اللجنة</th>
        <th style="width: 8%;">رقم وتاريخ<br/>تشكيل اللجنة</th>
        <th style="width: 14%;">أسماء رئيس اللجنة<br/>والأعضاء</th>
        <th style="width: 6%;">نوع اللجنة</th>
        <th style="width: 15%;">موضوع اللجنة<br/>والمهام المكلفة بها</th>
        <th style="width: 6%;">حالة الإنجاز</th>
        <th style="width: 7%;">رفع التوصيات<br/>إلى القانونية</th>
        <th style="width: 6%;">مصادقة<br/>المدير العام</th>
        <th style="width: 5%;">تاريخ تقرير<br/>الإنجاز</th>
        <th style="width: 6%;">أسباب التأخير</th>
        <th style="width: 6.5%;">استفسارات<br/>المتابعة</th>
        <th style="width: 6.5%;">إجابة رئيس<br/>اللجنة</th>
        <th style="width: 7.5%;">الهيأة أو الفرع</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <div class="closing-block">
    <p>للتفضل بالاطلاع وإجراء ما ترونه مناسباً ... مع وافر الاحترام والتقدير .</p>
  </div>

  <div class="signature-section">
    <div class="signature-box">
      <div class="sig-name">علي صباح حسن</div>
      <div class="sig-role">مدير قسم التنسيق والمتابعة المركزي</div>
      <div class="sig-date">&nbsp;&nbsp;&nbsp;&nbsp; / ${String(currentMonth).padStart(2, '0')} / ${currentYear}</div>
    </div>
  </div>

  <div class="distribution-section">
    <div class="dist-title">نسخة منه إلى:</div>
    <div>مكتب السيد المعاون محمود بدر عبد/ للتفضل بالاطلاع ................................... مع وافر الاحترام.</div>
    <div>مكتب السيد المعاون الأستاذ فلاح حسن الزاملي/ للتفضل بالاطلاع .......... مع وافر الاحترام.</div>
    <div>شعبة الإدارة والحاسبة / للحفظ والارشفة ...................................................... لطفا</div>
    <div>شعبة المتابعة اللوجستية / للمتابعة .............................................................. لطفا</div>
  </div>

  <div class="iso-footer">
    <div>Doc. No. IMS/04/F2 &nbsp;&nbsp;|&nbsp;&nbsp; Revision No.: 01 &nbsp;&nbsp;|&nbsp;&nbsp; Revision Date: 2026</div>
    <div>شعبة المتابعة اللوجستية / قسم التنسيق والمتابعة المركزي</div>
  </div>
</body>
</html>`;

  printHtmlViaIframe(html);
}

/**
 * 6. طباعة اللوحة الذكية مع التوزيع الإحصائي - تقرير تحليلي تنفيذي احترافي
 * مهيأ للطباعة بدقة على صفحة A4 أفقية (Landscape) واحدة مع كروت الـ KPI والمخططات الإحصائية
 */
export function printSmartDashboardReport(committees: CommitteeItem[]) {
  const currentDate = new Date().toLocaleDateString('ar-IQ');
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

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
  const delayedPct = total ? Math.round((delayed / total) * 100) : 0;

  const topEntities = Object.entries(entityMap)
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 8);

  const html = `<!doctype html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>لوحة متابعة اللجان التحقيقية والقضايا الإدارية الذكية 2026</title>
  <style>
    @page { size: A4 landscape; margin: 8mm 10mm; }
    * { 
      box-sizing: border-box; 
      margin: 0; 
      padding: 0; 
      font-family: 'IBM Plex Sans Arabic', 'Cairo', 'Traditional Arabic', 'Arial', sans-serif;
      -webkit-print-color-adjust: exact !important; 
      print-color-adjust: exact !important; 
    }
    html, body { width: 100%; direction: rtl; background: #fff; color: #0f172a; font-size: 11px; line-height: 1.35; }

    .report-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
    .header-col-right { text-align: right; width: 30%; }
    .header-col-center { text-align: center; width: 40%; }
    .header-col-left { text-align: left; width: 30%; font-size: 11px; font-weight: bold; }
    .logo-emblem { width: 52px; height: auto; margin: 0 auto 3px auto; display: block; object-fit: contain; }

    .panel-box { background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 12px; padding: 12px; margin-bottom: 12px; page-break-inside: avoid; }
    .panel-title { font-size: 13px; font-weight: 900; margin-bottom: 10px; border-bottom: 1.5px solid #e2e8f0; padding-bottom: 5px; display: flex; justify-content: space-between; }

    .kpi-grid { display: grid; grid-template-columns: repeat(8, 1fr); gap: 7px; margin-bottom: 12px; }
    .kpi-card { border-radius: 8px; padding: 8px 6px; color: #fff; text-align: center; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    .kpi-card.c-all { background: linear-gradient(135deg, #2563eb, #1d4ed8) !important; }
    .kpi-card.c-perm { background: linear-gradient(135deg, #0d9488, #047857) !important; }
    .kpi-card.c-inv { background: linear-gradient(135deg, #0284c7, #0369a1) !important; }
    .kpi-card.c-integ { background: linear-gradient(135deg, #7c3aed, #5b21b6) !important; }
    .kpi-card.c-comp { background: linear-gradient(135deg, #059669, #15803d) !important; }
    .kpi-card.c-uncomp { background: linear-gradient(135deg, #d97706, #b45309) !important; }
    .kpi-card.c-pend { background: linear-gradient(135deg, #4f46e5, #4338ca) !important; }
    .kpi-card.c-canc { background: linear-gradient(135deg, #475569, #334155) !important; }
    .kpi-label { font-size: 10.5px; font-weight: 900; display: block; opacity: 0.95; }
    .kpi-val { font-size: 20px; font-weight: 900; margin: 1px 0; }
    .kpi-sub { font-size: 9px; opacity: 0.85; }

    .charts-row { display: grid; grid-template-columns: 5fr 7fr; gap: 12px; page-break-inside: avoid; }
    .chart-box { background: #ffffff; border: 1.5px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; }
    .chart-box-title { font-size: 12px; font-weight: 900; margin-bottom: 8px; display: flex; justify-content: space-between; border-bottom: 1px solid #f1f5f9; padding-bottom: 3px; }

    .status-bars-list { display: flex; flex-direction: column; gap: 7px; font-size: 10.5px; }
    .status-bar-item { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .status-bar-meta { width: 125px; font-weight: bold; }
    .status-bar-track { flex: 1; height: 11px; background: #f1f5f9; border-radius: 6px; overflow: hidden; border: 1px solid #e2e8f0; }
    .status-bar-fill { height: 100%; border-radius: 6px; }
    .status-bar-count { width: 80px; text-align: left; font-weight: 900; font-family: monospace; }

    .entities-table { width: 100%; border-collapse: collapse; font-size: 10px; }
    .entities-table th { background: #f8fafc; padding: 4px 6px; font-weight: 900; text-align: center; border: 1px solid #cbd5e1; }
    .entities-table td { padding: 4px 6px; border: 1px solid #cbd5e1; vertical-align: middle; }
    .entity-bar-mini { height: 7px; border-radius: 4px; display: flex; overflow: hidden; background: #e2e8f0; }
    .entity-bar-prog { background: #f59e0b; height: 100%; }
    .entity-bar-comp { background: #10b981; height: 100%; }

    .footer-stamp { margin-top: 14px; display: flex; justify-content: space-between; font-size: 10.5px; font-weight: bold; border-top: 1.5px solid #0f172a; padding-top: 8px; page-break-inside: avoid; }
  </style>
</head>
<body>
  <div class="report-header">
    <div class="header-col-right">
      <div style="font-size: 13px; font-weight: 900;">جمهورية العراق - وزارة النفط</div>
      <div style="font-size: 11.5px; font-weight: bold; color: #334155;">شركة توزيع المنتجات النفطية</div>
      <div style="font-size: 11px; font-weight: bold;">قسم التنسيق والمتابعة المركزي</div>
    </div>
    
    <div class="header-col-center">
      <img class="logo-emblem" src="/docx-assets/opdc_logo.jpeg" alt="Logo" onerror="this.style.display='none'"/>
      <div style="font-size: 14.5px; font-weight: 900;">لوحة متابعة اللجان التحقيقية والقضايا الإدارية الذكية</div>
      <div style="font-size: 11px; font-weight: bold; color: #0284c7;">التقرير الإحصائي والتحليلي المعتمد لعام 2026</div>
    </div>
    
    <div class="header-col-left">
      <div>تاريخ الإصدار: <strong>${currentDate}</strong></div>
      <div>إجمالي السجلات: <strong>${total} لجنة</strong></div>
      <div>نسبة الإنجاز الكلية: <strong>${completedPct}%</strong></div>
    </div>
  </div>

  <div class="panel-box">
    <div class="panel-title">
      <span>📊 كروت المؤشرات الإحصائية لموقف اللجان وقضاياها الإدارية</span>
      <span style="color: #64748b; font-size: 10.5px;">متابعة دقيقة وفورية لكافة الأوامر المعتمدة</span>
    </div>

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
        <div class="kpi-sub">مكتملة (${completedPct}%)</div>
      </div>
      <div class="kpi-card c-uncomp">
        <span class="kpi-label">غير منجزة</span>
        <div class="kpi-val">${uncompleted}</div>
        <div class="kpi-sub">مستمرة (${uncompletedPct}%)</div>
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
            <span class="status-bar-meta">مستمر (قيد التحقيق)</span>
            <div class="status-bar-track">
              <div class="status-bar-fill" style="width: ${uncompletedPct}%; background: #f59e0b;"></div>
            </div>
            <span class="status-bar-count" style="color: #d97706;">${uncompleted} (${uncompletedPct}%)</span>
          </div>

          <div class="status-bar-item">
            <span class="status-bar-meta">متأخر (تجاوز المدة)</span>
            <div class="status-bar-track">
              <div class="status-bar-fill" style="width: ${delayedPct}%; background: #ef4444;"></div>
            </div>
            <span class="status-bar-count" style="color: #dc2626;">${delayed} (${delayedPct}%)</span>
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
          <span style="color: #0284c7;">أعلى تشكيلات مسجلة</span>
        </div>
        <table class="entities-table">
          <thead>
            <tr>
              <th style="width: 34%;">اسم الهيأة / الفرع</th>
              <th style="width: 38%;">الموقف النسبي</th>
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

  <div class="footer-stamp">
    <div>إعداد وتدقيق: <strong>شعبة المتابعة اللوجستية</strong></div>
    <div>المصادقة: <strong>علي صباح حسن / مدير قسم التنسيق والمتابعة المركزي</strong></div>
    <div>التاريخ: <strong>&nbsp;&nbsp;&nbsp;&nbsp; / ${String(currentMonth).padStart(2, '0')} / ${currentYear}</strong></div>
    <div>Doc. No. IMS/04/F2 &nbsp;&nbsp;|&nbsp;&nbsp; Revision No.: 01 &nbsp;&nbsp;|&nbsp;&nbsp; Revision Date: 2026</div>
  </div>
</body>
</html>`;

  printHtmlViaIframe(html);
}
