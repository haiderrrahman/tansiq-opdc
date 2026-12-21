import { ReportField, getDefaultReportMonth, getDefaultWeeklyWeekNumber } from '@/lib/branchReports';

export const normalizeBranchName = (b: any) => String(b || '')
  .replace(/^فرع\s+/, '')
  .replace(/[إأآا]/g, 'ا')
  .replace(/ة/g, 'ه')
  .replace(/ى/g, 'ي')
  .trim()
  .toLowerCase();

export const isMatchingBranch = (b1: any, b2: any) => {
  const n1 = normalizeBranchName(b1);
  const n2 = normalizeBranchName(b2);
  if (!n1 || !n2) return false;
  return n1 === n2 || n1.includes(n2) || n2.includes(n1);
};

// حقول وصفية لا تميّز القيد (الفترة، التواريخ التقنية، الفرع...)
export const SUBJECT_META_KEYS = new Set([
  'id', 'branch', 'notes', 'month', 'periodMonth', 'reportMonth', 'selectedMonth', 'year', 'periodKey',
  'week', 'weekNumber', 'weekId', 'date', 'periodDate', 'createdAt', 'updatedAt', 'timestamp',
  'isReportMeta', '_localUpdated', 'updatedBy', 'createdBy', 'source', 'importedAt', 'excelImported',
]);

export const shortHash = (str: string): string => {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16);
};

export const getPayloadSubject = (p: any): string => {
  if (!p) return '';
  const known = String(
    p.product ||
    p.projectName ||
    p.stationName ||
    p.orderNumber ||
    p.committeeName ||
    p.tankerType ||
    p.department ||
    p.title ||
    ''
  ).trim();
  if (known) return known;

  // المواقف التي لا تملك حقل موضوع معروف (مثل الحوادث والتظاهرات):
  // نبني مفتاحاً من محتوى القيد نفسه حتى لا تُكتب القيود المختلفة فوق بعضها
  const parts = Object.keys(p)
    .filter((k) => !SUBJECT_META_KEYS.has(k))
    .sort()
    .map((k) => {
      const v = p[k];
      if (v === null || v === undefined) return '';
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v).trim();
      return '';
    })
    .filter(Boolean);
  if (parts.length === 0) return '';
  const full = parts.join('|');
  const readable = parts.find((x) => isNaN(Number(x))) || parts[0];
  return `${String(readable).slice(0, 30)}_${shortHash(full)}`;
};

export const getRowSubjectKey = (r: any): string => {
  if (!r) return '';
  const b = normalizeBranchName(r.branch);
  const p = getPayloadSubject(r)
    .toLowerCase()
    .replace(/[إأآا]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, '_');
  return `${b}___${p}`;
};

export const makeDeterministicDocId = (
  reportKey: string,
  periodKey: string,
  branch: string,
  subject: string
) => {
  const cleanKey = String(reportKey || 'rep').replace(/[^a-zA-Z0-9_]/g, '_');
  const cleanPeriod = String(periodKey || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanB = normalizeBranchName(branch).replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '_');
  const cleanSubj = String(subject || '')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[إأآا]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '')
    .slice(0, 50);
  return `doc_${cleanKey}_${cleanPeriod}_${cleanB}_${cleanSubj || 'item'}`;
};

export type Toast = { message: string; type: 'success' | 'error' } | null;

export const todayMonth = () => getDefaultReportMonth();
export const getCurrentWeek = () => getDefaultWeeklyWeekNumber();
export const toNumber = (v: any) => Number(String(v ?? 0).replace(/,/g, '').trim()) || 0;
export const getDaysInMonth = (monthValue: string) => {
  const [year, month] = String(monthValue || todayMonth()).split('-').map(Number);
  return new Date(year || new Date().getFullYear(), month || 1, 0).getDate();
};
export const getWeekRange = (monthValue: string, weekNumber: number | string) => {
  const days = getDaysInMonth(monthValue);
  const week = Math.min(Math.max(Number(weekNumber) || 1, 1), 4);
  const start = week === 1 ? 1 : week === 2 ? 8 : week === 3 ? 15 : 22;
  const end = week === 1 ? 7 : week === 2 ? 14 : week === 3 ? 21 : days;
  return { start, end, label: `الأسبوع ${week}: من يوم ${start} إلى ${end}` };
};
export const makeWeekId = (monthValue: string, weekNumber: number | string) => `${monthValue}-W${weekNumber === 'all' ? 1 : (Number(weekNumber) || 1)}`;

export const printEscape = (value: any) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

export const openPdfPrintWindow = (options: { title: string; meta: string; fields: ReportField[]; rows: any[] }) => {
  const fields = Array.isArray(options.fields) ? options.fields : [];
  const rows = Array.isArray(options.rows) ? options.rows : [];
  const columnCount = fields.length + 1;
  const fontSize = columnCount > 18 ? 5.8 : columnCount > 14 ? 6.5 : columnCount > 10 ? 7.5 : 9;
  const colWidthPct = (100 / columnCount).toFixed(2);

  let htmlRows = '';
  let globalIndex = 1;

  if (rows.length === 0) {
    htmlRows = `<tr><td colspan="${columnCount}">لا توجد بيانات للفترة المختارة</td></tr>`;
  } else {
    const branchGroups: { branch: string, rows: any[] }[] = [];
    rows.forEach(r => {
      const b = String(r.branch || '').trim();
      let bGroup = branchGroups.find(g => g.branch === b);
      if (!bGroup) {
        bGroup = { branch: b, rows: [] };
        branchGroups.push(bGroup);
      }
      bGroup.rows.push(r);
    });

    branchGroups.forEach(bGroup => {
      const branchRowSpan = bGroup.rows.length;
      bGroup.rows.forEach((row, rIndex) => {
        const isTotal = String(row.branch).includes('مجموع');
        const style = isTotal ? 'background:#e2e8f0;font-weight:900;' : '';
        const isGrandTotal = row.isGrandTotal || row.branch === 'المجموع الكلي للشعب';
        const rowStyle = isGrandTotal ? 'background:#fef3c7;font-weight:900;' : style;

        let rowHtml = `<tr style="${rowStyle}"><td>${globalIndex++}</td>`;

        const mergeableKeys = ['branch', 'gasOutlets', 'gasOilOutlets', 'whiteOilOutlets', 'govStations', 'privateStations'];
        fields.forEach((f, fIdx) => {
          if (mergeableKeys.includes(f.name)) {
            if (rIndex === 0) {
              rowHtml += `<td rowspan="${branchRowSpan}">${printEscape(row[f.name] ?? '')}</td>`;
            }
          } else {
            rowHtml += `<td>${printEscape(row[f.name] ?? '')}</td>`;
          }
        });

        rowHtml += '</tr>';
        htmlRows += rowHtml;
      });
    });
  }

  const colGroup = `<col style="width:28px"/>` + fields.map(() => `<col style="width:${colWidthPct}%"/>`).join('');
  const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"/><title>${printEscape(options.title)}</title><style>
    @page{size:landscape;margin:5mm 4mm}
    *{box-sizing:border-box;margin:0;padding:0}
    html,body{width:100%;direction:rtl;font-family:Arial,Tahoma,sans-serif;color:#11271c;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .title{background:#0c3a2a;color:#fff;text-align:center;font-weight:900;font-size:13px;line-height:1.6;padding:6px 4px;border:1px solid #111}
    .meta{background:#dbeafe;color:#111;text-align:center;font-weight:900;font-size:10px;padding:5px 4px;border:1px solid #111;border-top:0;margin-bottom:4px}
    table{width:100%;border-collapse:collapse;table-layout:fixed;direction:rtl}
    th,td{border:1px solid #111;text-align:center;vertical-align:middle;padding:2px 1px;font-size:${fontSize}px;font-weight:800;line-height:1.3;white-space:normal;word-break:break-all;overflow-wrap:anywhere}
    th{background:#e5e7eb;font-weight:900;font-size:${Math.max(fontSize - 0.5, 5)}px}
    tr:nth-child(even) td{background:#f8fafc}
  </style></head><body><div class="title">${printEscape(options.title)}</div><div class="meta">${printEscape(options.meta)}</div><table><colgroup>${colGroup}</colgroup><thead><tr><th>ت</th>${fields.map((field) => `<th>${printEscape(field.label)}</th>`).join('')}</tr></thead><tbody>${htmlRows}</tbody></table></body></html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => document.body.removeChild(iframe), 2000);
    }, 250);
  } else {
    const printWindow = window.open('', '_blank', 'noopener,noreferrer,width=1280,height=900');
    if (!printWindow) { window.print(); return; }
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.write('<script>window.print(); window.onafterprint=function(){window.close();};<\\/script>');
    printWindow.document.close();
  }
};

