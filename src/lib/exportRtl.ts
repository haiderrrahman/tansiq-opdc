import { loadJSZip } from '@/lib/lazyLibs';
/**
 * اتجاه الكتابة من اليمين لليسار لكل ملف Word وExcel يُصدَّر من النظام.
 * نقطة واحدة تمرّ بها كل عمليات التصدير، حتى لا يخرج ملف بالاتجاه الخاطئ مهما كانت الصفحة.
 */
import type JSZip from 'jszip';

/* ─────────────── Excel (ExcelJS) ─────────────── */
/** كل أوراق المصنف من اليمين لليسار، مع الحفاظ على تجميد الصفوف/الأعمدة إن وُجد */
export function rtlExcelJsWorkbook(workbook: any): void {
  try {
    (workbook?.worksheets || []).forEach((ws: any) => {
      const views = Array.isArray(ws.views) && ws.views.length ? ws.views : [{}];
      ws.views = views.map((v: any) => ({ ...v, rightToLeft: true }));
    });
  } catch { /* لا نوقف التصدير */ }
}

/* ─────────────── Excel (SheetJS / xlsx) ─────────────── */
export function rtlSheetJsWorkbook(wb: any): void {
  try {
    wb.Workbook = wb.Workbook || {};
    const names: string[] = Array.isArray(wb.SheetNames) ? wb.SheetNames : [];
    const prev = Array.isArray(wb.Workbook.Views) ? wb.Workbook.Views : [];
    const count = Math.max(1, names.length, prev.length);
    wb.Workbook.Views = Array.from({ length: count }, (_, i) => ({ ...(prev[i] || {}), RTL: true }));
    // كل ورقة من اليمين لليسار (كانت الأوراق 2..4 تفتح من اليسار)
    names.forEach((n) => {
      const ws = wb.Sheets?.[n];
      if (ws) ws['!views'] = [{ ...((ws['!views'] || [])[0] || {}), rightToLeft: true }];
    });
  } catch { /* */ }
}

/* ─────────────── Word (docx) ─────────────── */
// ترتيب العناصر داخل w:pPr و w:tblPr إلزامي في Word؛ نُدرج العلامة قبل أول عنصر يأتي بعدها
const P_AFTER_BIDI = ['adjustRightInd', 'snapToGrid', 'spacing', 'ind', 'contextualSpacing', 'mirrorIndents', 'suppressOverlap', 'jc', 'textDirection', 'textAlignment', 'textboxTightWrap', 'outlineLvl', 'divId', 'cnfStyle', 'rPr', 'sectPr', 'pPrChange'];
const TBL_AFTER_BIDI = ['tblStyleRowBandSize', 'tblStyleColBandSize', 'tblW', 'jc', 'tblCellSpacing', 'tblInd', 'tblBorders', 'shd', 'tblLayout', 'tblCellMar', 'tblLook', 'tblCaption', 'tblDescription', 'tblPrChange'];

function insertOrdered(inner: string, tag: string, after: string[]): string {
  if (new RegExp(`<w:${tag}[\\s/>]`).test(inner)) return inner;
  let pos = inner.length;
  for (const name of after) {
    const m = new RegExp(`<w:${name}[\\s/>]`).exec(inner);
    if (m && m.index < pos) pos = m.index;
  }
  return inner.slice(0, pos) + `<w:${tag}/>` + inner.slice(pos);
}

export function rtlDocxXml(xml: string): string {
  let out = xml
    // فقرة بلا خصائص
    .replace(/<w:p\/>/g, '<w:p><w:pPr><w:bidi/></w:pPr></w:p>')
    .replace(/<w:p(\s[^>]*)?>(?!<w:pPr)/g, (_m, attrs = '') => `<w:p${attrs}><w:pPr><w:bidi/></w:pPr>`)
    // فقرة لها خصائص (وتجاهل w:pPr الفارغة ذاتية الإغلاق)
    .replace(/<w:pPr\/>/g, '<w:pPr><w:bidi/></w:pPr>')
    .replace(/<w:pPr>([\s\S]*?)<\/w:pPr>/g, (_m, inner) => `<w:pPr>${insertOrdered(inner, 'bidi', P_AFTER_BIDI)}</w:pPr>`)
    // الجداول: العمود الأول على اليمين
    .replace(/<w:tblPr\/>/g, '<w:tblPr><w:bidiVisual/></w:tblPr>')
    .replace(/<w:tblPr>([\s\S]*?)<\/w:tblPr>/g, (_m, inner) => `<w:tblPr>${insertOrdered(inner, 'bidiVisual', TBL_AFTER_BIDI)}</w:tblPr>`);
  return out;
}

/** يعيد ملف Word نفسه بعد جعل كل الفقرات والجداول من اليمين لليسار */
export async function rtlDocxBlob(blob: Blob): Promise<Blob> {
  const JSZip = await loadJSZip();
  try {
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const parts = Object.keys(zip.files).filter((n) => /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(n));
    for (const name of parts) {
      const xml = await zip.file(name)!.async('string');
      zip.file(name, rtlDocxXml(xml));
    }
    // النمط الافتراضي أيضاً، حتى الفقرة الجديدة التي يكتبها الموظف تبدأ من اليمين
    const styles = zip.file('word/styles.xml');
    if (styles) {
      let s = await styles.async('string');
      if (s.includes('<w:pPrDefault>')) {
        s = s.replace(/<w:pPrDefault>\s*<w:pPr>([\s\S]*?)<\/w:pPr>/, (_m, inner) => `<w:pPrDefault><w:pPr>${insertOrdered(inner, 'bidi', P_AFTER_BIDI)}</w:pPr>`)
             .replace(/<w:pPrDefault\/>|<w:pPrDefault>\s*<\/w:pPrDefault>/, '<w:pPrDefault><w:pPr><w:bidi/></w:pPr></w:pPrDefault>');
      } else if (s.includes('<w:docDefaults>')) {
        s = s.replace(/<\/w:docDefaults>/, '<w:pPrDefault><w:pPr><w:bidi/></w:pPr></w:pPrDefault></w:docDefaults>');
      }
      zip.file('word/styles.xml', s);
    }
    return await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      compression: 'DEFLATE',
    });
  } catch (e) {
    console.warn('rtlDocxBlob: تعذّر ضبط الاتجاه، يُصدَّر الملف كما هو', e);
    return blob;
  }
}
