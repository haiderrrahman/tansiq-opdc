import * as ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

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
 * تقرير الرقابة المالية - تصدير إكسل رسمي مطابق 100% لكتاب ديوان الرقابة المالية الاتحادي
 * 8 أعمدة مع الترويسة الرسمية والتذييل وتوقيع رئيس هيئة الرقابة المالية
 */
export async function exportFinancialAuditXlsx(committees: CommitteeItem[]) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('تقرير الرقابة المالية', {
    views: [{ rightToLeft: true }],
    properties: { defaultRowHeight: 25 },
  });

  worksheet.columns = [
    { header: 'ت', key: 'seq', width: 8 },
    { header: 'اسم اللجنة', key: 'headAndMembers', width: 34 },
    { header: 'رقم وتاريخ أمر تشكيلها', key: 'adminOrder', width: 24 },
    { header: 'نوع اللجنة (تحقيقية / تدقيقية)', key: 'type', width: 20 },
    { header: 'موضوع اللجنة (المهام المكلفة بها)', key: 'subject', width: 45 },
    { header: 'حالة اللجنة (منجزة/مستمرة/متأخرة)', key: 'status', width: 22 },
    { header: 'تاريخ تقرير إنجاز عمل اللجنة', key: 'completionReportDate', width: 22 },
    { header: 'أسباب التأخير', key: 'delayReasons', width: 35 },
  ];

  // ترويسة ديوان الرقابة المالية الاتحادي
  worksheet.mergeCells('A1:H1');
  const h1 = worksheet.getCell('A1');
  h1.value = 'جمهورية العراق - ديوان الرقابة المالية الاتحادي / دائرة تدقيق النشاط الصناعي / هيئة الرقابة المالية (١٦)';
  h1.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  h1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } };
  h1.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(1).height = 32;

  // الجهة المعنية والموضوع
  worksheet.mergeCells('A2:H2');
  const h2 = worksheet.getCell('A2');
  h2.value = 'إلى / شركة توزيع المنتجات النفطية – الهيأة القانونية | شركة المعدات الهندسية الثقيلة – القسم القانوني | المركز الثقافي النفطي – الشعبة القانونية';
  h2.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FF111827' } };
  h2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
  h2.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(2).height = 26;

  worksheet.mergeCells('A3:H3');
  const h3 = worksheet.getCell('A3');
  h3.value = 'م/ إعـــــداد مــــوقـــــف';
  h3.font = { name: 'Arial', size: 14, bold: true, underline: true, color: { argb: 'FF000000' } };
  h3.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(3).height = 26;

  // نص الطلب الرسمي
  worksheet.mergeCells('A4:H4');
  const h4 = worksheet.getCell('A4');
  h4.value = 'بعد التحية: لأغراض أعمال الرقابة والتدقيق ، يرجى تزويدنا بالتفاصيل المبينة في الجدول أدناه الخاصة بإنجاز أعمال اللجان التحقيقية والتدقيقية في موعد أقصاه (60) يوم من تاريخ تشكيلها :-';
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

  // تذييل الكتاب الرسمي
  const lastDataRow = committees.length + 5;
  
  const fRow1 = worksheet.getRow(lastDataRow + 2);
  fRow1.getCell(1).value = 'مع تزويدنا بكافة الأوليات المعززة للإجابة.';
  fRow1.getCell(1).font = { name: 'Arial', size: 11, bold: true };
  worksheet.mergeCells(`A${lastDataRow + 2}:H${lastDataRow + 2}`);

  const fRow2 = worksheet.getRow(lastDataRow + 3);
  fRow2.getCell(1).value = 'راجين الإجابة خلال يومين .... شاكرين تعاونكم معنا ..... مع التقدير .';
  fRow2.getCell(1).font = { name: 'Arial', size: 11, bold: true };
  worksheet.mergeCells(`A${lastDataRow + 3}:H${lastDataRow + 3}`);

  const sigRow1 = worksheet.getRow(lastDataRow + 5);
  sigRow1.getCell(2).value = 'المحاسب القانوني';
  sigRow1.getCell(2).font = { name: 'Arial', size: 12, bold: true };
  sigRow1.getCell(2).alignment = { horizontal: 'center' };

  const sigRow2 = worksheet.getRow(lastDataRow + 6);
  sigRow2.getCell(2).value = 'د. نوار باسم مجيد';
  sigRow2.getCell(2).font = { name: 'Arial', size: 13, bold: true };
  sigRow2.getCell(2).alignment = { horizontal: 'center' };

  const sigRow3 = worksheet.getRow(lastDataRow + 7);
  sigRow3.getCell(2).value = 'رئيس هيئة الرقابة المالية';
  sigRow3.getCell(2).font = { name: 'Arial', size: 11, bold: true };
  sigRow3.getCell(2).alignment = { horizontal: 'center' };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const filename = `تقرير_الرقابة_المالية_موقف_اللجان_${new Date().toISOString().slice(0, 10)}.xlsx`;
  saveAs(blob, filename);
}

/**
 * طباعة تقرير الرقابة المالية بصيغة الكتاب الرسمي المطابق 100% للصورة المرفقة
 */
export function printFinancialAuditReport(committees: CommitteeItem[], options?: { date?: string; docNumber?: string }) {
  const currentDate = options?.date || new Date().toLocaleDateString('ar-IQ');
  const docNumber = options?.docNumber || '٦ / ١٦ / م';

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
  <title>تقرير ديوان الرقابة المالية الاتحادي - إعداد موقف</title>
  <style>
    @page { size: landscape; margin: 12mm 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Simplified Arabic', 'Traditional Arabic', 'Arial', sans-serif; }
    html, body { width: 100%; direction: rtl; background: #fff; color: #000; font-size: 13px; line-height: 1.4; }
    
    .official-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px dashed #444; padding-bottom: 12px; margin-bottom: 16px; }
    .header-right { text-align: right; width: 33%; font-weight: bold; line-height: 1.5; font-size: 14px; }
    .header-center { text-align: center; width: 33%; }
    .header-center .logo-emblem { width: 85px; height: auto; margin: 0 auto 4px auto; display: block; }
    .header-left { text-align: left; width: 33%; font-weight: bold; font-size: 14px; line-height: 1.6; }
    
    .recipient-block { margin: 14px 0 10px 0; font-size: 14px; font-weight: bold; line-height: 1.7; }
    .subject-block { text-align: center; margin: 12px 0 14px 0; font-size: 16px; font-weight: 900; }
    .subject-block span { border-bottom: 2px solid #000; padding-bottom: 2px; }
    
    .intro-paragraph { margin-bottom: 12px; font-size: 13.5px; font-weight: bold; line-height: 1.7; text-align: justify; }
    
    table.audit-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 11.5px; }
    table.audit-table th, table.audit-table td { border: 1.2px solid #000 !important; padding: 6px 5px; vertical-align: middle; }
    table.audit-table th { background-color: #f3f4f6 !important; font-weight: 900; text-align: center; font-size: 12px; }
    
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .font-bold { font-weight: bold; }
    .whitespace-pre-wrap { white-space: pre-wrap; word-break: break-word; }
    
    .status-done { color: #047857; }
    .status-delayed { color: #b91c1c; font-weight: 900; }
    
    .closing-block { margin-top: 14px; font-size: 13px; font-weight: bold; line-height: 1.8; }
    .closing-block p { margin-bottom: 4px; }
    
    .signature-section { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 25px; padding-top: 10px; }
    .signature-box { text-align: center; width: 280px; }
    .signature-box .sig-title { font-size: 14px; font-weight: bold; margin-bottom: 4px; }
    .signature-box .sig-name { font-size: 16px; font-weight: 900; margin-bottom: 3px; }
    .signature-box .sig-role { font-size: 13px; font-weight: bold; }
    .signature-box .sig-date { font-size: 12px; margin-top: 4px; }
    
    .stamp-box { border: 2px solid #444; border-radius: 8px; padding: 6px 12px; font-size: 11px; font-weight: bold; text-align: center; width: 220px; line-height: 1.4; }
  </style>
</head>
<body>
  <div class="official-header">
    <div class="header-right">
      <div>جمهورية العراق</div>
      <div>ديوان الرقابة المالية الاتحادي</div>
      <div>دائرة تدقيق النشاط الصناعي</div>
      <div>هيئة الرقابة المالية (١٦)</div>
    </div>
    
    <div class="header-center">
      <svg class="logo-emblem" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="50" cy="50" r="46" stroke="#111827" stroke-width="2.5" fill="#f9fafb"/>
        <path d="M50 16 L50 78 M25 32 L75 32 M30 32 L20 54 L40 54 Z M70 32 L60 54 L80 54 Z" stroke="#111827" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="50" cy="50" r="10" stroke="#111827" stroke-width="2"/>
        <circle cx="50" cy="50" r="4" fill="#111827"/>
      </svg>
      <div style="font-size: 11px; font-weight: 900; color: #1f2937;">ديوان الرقابة المالية الاتحادي</div>
    </div>
    
    <div class="header-left">
      <div>العدد: ${printEscape(docNumber)}</div>
      <div>التاريخ: ${printEscape(currentDate)}</div>
    </div>
  </div>

  <div class="recipient-block">
    <div>إلى / شركة توزيع المنتجات النفطية – الهيأة القانونية</div>
    <div style="margin-right: 32px;">شركة المعدات الهندسية الثقيلة – القسم القانوني</div>
    <div style="margin-right: 32px;">المركز الثقافي النفطي – الشعبة القانونية</div>
  </div>

  <div class="subject-block">
    <span>م/ إعـــداد مـوقــف</span>
  </div>

  <div class="intro-paragraph">
    <span style="display: block; margin-bottom: 4px;">بعد التحية:</span>
    لأغراض أعمال الرقابة والتدقيق ، يرجى تزويدنا بالتفاصيل المبينة في الجدول أدناه الخاصة بإنجاز أعمال اللجان التحقيقية والتدقيقية في موعد أقصاه (60) يوم من تاريخ تشكيلها :-
  </div>

  <table class="audit-table">
    <thead>
      <tr>
        <th style="width: 4%;">ت</th>
        <th style="width: 17%;">اسم اللجنة</th>
        <th style="width: 12%;">رقم وتاريخ<br/>أمر تشكيلها</th>
        <th style="width: 10%;">نوع اللجنة<br/>(تحقيقية / تدقيقية)</th>
        <th style="width: 25%;">موضوع اللجنة<br/>(المهام المكلفة بها)</th>
        <th style="width: 11%;">حالة اللجنة<br/>(منجزة/مستمرة/متأخرة)</th>
        <th style="width: 9%;">تاريخ تقرير<br/>انجاز عمل اللجنة</th>
        <th style="width: 12%;">أسباب التأخير</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <div class="closing-block">
    <p>مع تزويدنا بكافة الأوليات المعززة للإجابة.</p>
    <p>راجين الإجابة خلال يومين .... شاكرين تعاونكم معنا ..... مع التقدير .</p>
  </div>

  <div class="signature-section">
    <div class="stamp-box">
      <div>شركة توزيع المنتجات النفطية</div>
      <div>الهيأة المالية - شعبة الإدارة</div>
      <div>الوارد</div>
    </div>

    <div class="signature-box">
      <div class="sig-title">المحاسب القانوني</div>
      <div class="sig-name">د. نوار باسم مجيد</div>
      <div class="sig-role">رئيس هيئة الرقابة المالية</div>
      <div class="sig-date">${printEscape(currentDate)}</div>
    </div>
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
 * طباعة تقرير اللجان الشامل (الموقف التفصيلي المعتمد)
 */
export function printComprehensiveCommitteesReport(committees: CommitteeItem[], filterText: string = '') {
  const title = `الموقف التفصيلي للجان التحقيقية والإدارية المعتمد لعام 2026 ${filterText ? `- ${filterText}` : ''}`;

  const rowsHtml = committees
    .map((c, i) => {
      const order = printEscape(c.adminOrderNumberAndDate || (c.adminOrderNumber ? `${c.adminOrderNumber} في ${c.adminOrderDate || ''}` : '-'));
      const members = printEscape(c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : '-'));
      const subject = printEscape(c.subject || c.name || c.issues || '-');
      const status = printEscape(c.status || c.statusRaw || 'مستمر');
      const recs = printEscape(c.legalRecommendations || '-');
      const approval = printEscape(c.dgApproval || '-');
      const repDate = printEscape(c.completionReportDate || '-');
      const delay = printEscape(c.delayReasons || '-');
      const inquiries = printEscape(c.followupInquiries || '-');
      const response = printEscape(c.headResponse || '-');
      const workplace = printEscape(c.workplace || '-');

      return `
        <tr>
          <td class="text-center font-bold">${c.seq || i + 1}</td>
          <td class="text-center">${order}</td>
          <td class="text-right whitespace-pre-wrap">${members}</td>
          <td class="text-center">${printEscape(c.type || 'تحقيقية')}</td>
          <td class="text-right whitespace-pre-wrap">${subject}</td>
          <td class="text-center font-bold">${status}</td>
          <td class="text-right text-xs whitespace-pre-wrap">${recs}</td>
          <td class="text-center text-xs">${approval}</td>
          <td class="text-center">${repDate}</td>
          <td class="text-right text-xs whitespace-pre-wrap">${delay}</td>
          <td class="text-right text-xs whitespace-pre-wrap">${inquiries}</td>
          <td class="text-right text-xs whitespace-pre-wrap">${response}</td>
          <td class="text-center font-bold">${workplace}</td>
        </tr>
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
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Arial', Tahoma, sans-serif; }
    html, body { width: 100%; direction: rtl; background: #fff; color: #000; font-size: 11px; }
    .header { text-align: center; margin-bottom: 12px; border-bottom: 2px solid #000; padding-bottom: 8px; }
    .header h2 { font-size: 18px; font-weight: 900; margin-bottom: 4px; }
    .header h3 { font-size: 14px; font-weight: bold; color: #1e3a8a; }
    table { width: 100%; border-collapse: collapse; font-size: 10px; }
    th, td { border: 1px solid #000 !important; padding: 4px 3px; vertical-align: middle; word-wrap: break-word; }
    th { background-color: #e2e8f0 !important; font-weight: 900; text-align: center; font-size: 10.5px; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .font-bold { font-weight: bold; }
    .text-xs { font-size: 9px; }
    .whitespace-pre-wrap { white-space: pre-wrap; }
  </style>
</head>
<body>
  <div class="header">
    <h2>وزارة النفط - شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي</h2>
    <h3>${title} - العدد الإجمالي: (${committees.length}) لجنة</h3>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width: 2.5%;">ت</th>
        <th style="width: 9%;">رقم وتاريخ أمر التشكيل</th>
        <th style="width: 14%;">رئيس اللجنة والأعضاء</th>
        <th style="width: 5%;">النوع</th>
        <th style="width: 17%;">موضوع اللجنة والمهام المكلفة بها</th>
        <th style="width: 6%;">الحالة</th>
        <th style="width: 9%;">رفع التوصيات للقانونية</th>
        <th style="width: 7%;">مصادقة المدير العام</th>
        <th style="width: 6%;">تاريخ تقرير الإنجاز</th>
        <th style="width: 8%;">أسباب التأخير</th>
        <th style="width: 6%;">استفسارات المتابعة</th>
        <th style="width: 5.5%;">إجابة رئيس اللجنة</th>
        <th style="width: 5%;">الهيأة/الفرع</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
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
