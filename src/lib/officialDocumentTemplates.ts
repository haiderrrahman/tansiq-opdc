import { loadDocx, loadJSZip } from '@/lib/lazyLibs';
import type { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, AlignmentType, WidthType, BorderStyle, HeadingLevel, Header, Footer } from 'docx';
import { saveAs } from 'file-saver';
import type JSZip from 'jszip';
import { DIVISION_HEADS, normalizeDepartmentName, getOfficialDivisionHead } from './departments';
import { rtlDocxBlob } from '@/lib/exportRtl';

export type OfficialDocType = 
  | 'dept_memo'        // مذكرة صادرة من القسم للهيئات والأقسام (بتوقيع مدير القسم)
  | 'dept_study'       // مطالعة صادرة من القسم للمدير العام (بتوقيع مدير القسم)
  | 'dept_cable'       // برقية صادرة من القسم (بتوقيع مدير القسم)
  | 'div_study'        // مطالعة صادرة من الشعبة المعنية لمدير القسم (بتوقيع مسؤول الشعبة)
  | 'div_memo'         // مذكرة داخلية بين الشعب داخل القسم (بتوقيع مسؤول الشعبة)
  | 'company_letter';  // كتاب صادر من شركة توزيع المنتجات النفطية (بتوقيع المدير العام)

export interface DistributionItem {
  target: string;
  purpose: string;
}

export interface TableRowData {
  col1?: string;
  col2?: string;
  col3?: string;
  col4?: string;
}

export interface OfficialDocumentData {
  id?: string;
  docType: OfficialDocType;
  titleBadge: string;           // "مذكرة" / "مطالعة" / "برقية" / "مذكرة داخلية" / "كتاب رسمي"
  sourceDepartment: string;      // الجهة المنشئة (قسم التنسيق والمتابعة المركزي أو شعبة معينة)
  targetParty: string;           // إلى / ... (أو السيد المدير العام المحترم / السيد مدير القسم المحترم)
  subject: string;               // م/ ...
  openingGreeting?: string;      // تحية طيبة.. / بناءً على توجيهات... / إشارة إلى...
  bodyText: string;              // متن الكتاب أو المذكرة
  actionRequired?: string;       // المطلوب: (...)
  includeTable?: boolean;        // تضمين جدول بيانات اختياري
  tableHeaders?: string[];       // ترويسة أعمدة الجدول
  tableRows?: TableRowData[];    // صفوف الجدول
  closing: string;               // للتفضل بالاطلاع... مع وافر الاحترام
  attachments?: string;          // المرفقات: مواقف عدد (8) / لا يوجد
  outgoingNumber?: string;       // رقم الصادر (رقم صادر القسم أو رقم صادر الشعبة)
  outgoingDate?: string;         // تاريخ الصادر
  signerName: string;            // اسم الموقع
  signerTitle: string;           // صفة الموقع الوظيفية
  signerRoleType: 'director' | 'division_head' | 'director_general';
  distributionList: DistributionItem[]; // نسخة منه إلى
  preparedBy: string;            // منظم / طابع الكتاب
  preparedByTitle?: string;
  isoDocCode: string;            // Doc. No. IMS/04/F2
  revisionNo: string;            // Revision No.: 01
  revisionYear: string;          // 2026
}

/**
 * جلب مسؤول الشعبة الافتراضي حسب اسم الشعبة
 */
export function getSignerForDepartment(deptName: string, docType: OfficialDocType): { name: string; title: string; roleType: 'director' | 'division_head' | 'director_general' } {
  if (docType === 'company_letter') {
    return {
      name: 'حسين مجيد الخرسان',
      title: 'الوكيل الأول للمدير العام / شركة توزيع المنتجات النفطية',
      roleType: 'director_general'
    };
  }

  if (['dept_memo', 'dept_study', 'dept_cable'].includes(docType)) {
    return {
      name: 'علي صباح حسن',
      title: 'مدير قسم التنسيق والمتابعة المركزي',
      roleType: 'director'
    };
  }

  // الشعب والمذكرات الداخلية والمطالعات المرفوعة لمدير القسم
  const norm = normalizeDepartmentName(deptName);
  const found = DIVISION_HEADS.find(d => normalizeDepartmentName(d.department) === norm || d.department.includes(norm) || norm.includes(d.department));
  if (found) {
    return {
      name: found.head,
      title: found.headTitle,
      roleType: 'division_head'
    };
  }

  return {
    name: 'مسؤول الشعبة المعني',
    title: `مسؤول ${deptName || 'الشعبة'}`,
    roleType: 'division_head'
  };
}

/**
 * قوالب رسمية جاهزة فارغة ونظيفة مطابقة 100% لملف Word المعتمد (مذكرة داخلية فارغة.docx)
 * تتيح للمستخدم / الموظف / المدير ملء الموضوع والجهة والمتن بكل حرية
 */
export const OFFICIAL_TEMPLATES: Record<OfficialDocType, OfficialDocumentData> = {
  // 1. مذكرة صادرة من القسم للهيئات والأقسام (بتوقيع مدير القسم)
  dept_memo: {
    docType: 'dept_memo',
    titleBadge: 'مذكرة',
    sourceDepartment: 'قسم التنسيق والمتابعة المركزي',
    targetParty: '',
    subject: '',
    openingGreeting: '',
    bodyText: '',
    actionRequired: '',
    closing: 'للتفضل بالاطلاع ... مع وافر الاحترام.',
    signerName: 'علي صباح حسن',
    signerTitle: 'مدير قسم التنسيق والمتابعة المركزي',
    signerRoleType: 'director',
    attachments: 'لا يوجد',
    distributionList: [],
    preparedBy: '',
    preparedByTitle: '',
    isoDocCode: 'Doc. No. IMS/04/F2',
    revisionNo: '01',
    revisionYear: '2026'
  },

  // 2. مطالعة صادرة من القسم للمدير العام (بتوقيع مدير القسم)
  dept_study: {
    docType: 'dept_study',
    titleBadge: 'مطالعة',
    sourceDepartment: 'قسم التنسيق والمتابعة المركزي',
    targetParty: 'السيد المدير العام المحترم',
    subject: '',
    openingGreeting: '',
    bodyText: '',
    actionRequired: '',
    closing: 'للتفضل بالاطلاع ... مع وافر الاحترام.',
    signerName: 'علي صباح حسن',
    signerTitle: 'مدير قسم التنسيق والمتابعة المركزي',
    signerRoleType: 'director',
    attachments: 'لا يوجد',
    distributionList: [],
    preparedBy: '',
    preparedByTitle: '',
    isoDocCode: 'Doc. No. IMS/04/F2',
    revisionNo: '01',
    revisionYear: '2026'
  },

  // 3. برقية صادرة من القسم (بتوقيع مدير القسم)
  dept_cable: {
    docType: 'dept_cable',
    titleBadge: 'برقية',
    sourceDepartment: 'قسم التنسيق والمتابعة المركزي',
    targetParty: '',
    subject: '',
    openingGreeting: '',
    bodyText: '',
    actionRequired: '',
    closing: 'مع وافر الاحترام.',
    signerName: 'علي صباح حسن',
    signerTitle: 'مدير قسم التنسيق والمتابعة المركزي',
    signerRoleType: 'director',
    attachments: 'لا يوجد',
    distributionList: [],
    preparedBy: '',
    preparedByTitle: '',
    isoDocCode: 'Doc. No. IMS/04/F2',
    revisionNo: '01',
    revisionYear: '2026'
  },

  // 4. مطالعة صادرة من الشعبة المعنية لمدير القسم (بتوقيع مسؤول الشعبة)
  div_study: {
    docType: 'div_study',
    titleBadge: 'مطالعة',
    sourceDepartment: 'شعبة المتابعة اللوجستية',
    targetParty: 'السيد مدير القسم المحترم',
    subject: '',
    openingGreeting: '',
    bodyText: '',
    actionRequired: '',
    closing: 'للتفضل بالاطلاع ... مع وافر الاحترام.',
    signerName: 'حيدر رحمن خليف',
    signerTitle: 'مسؤول شعبة المتابعة اللوجستية',
    signerRoleType: 'division_head',
    attachments: 'لا يوجد',
    distributionList: [],
    preparedBy: '',
    preparedByTitle: '',
    isoDocCode: 'Doc. No. IMS/04/F2',
    revisionNo: '01',
    revisionYear: '2026'
  },

  // 5. مذكرة داخلية بين الشعب داخل القسم (بتوقيع مسؤول الشعبة)
  div_memo: {
    docType: 'div_memo',
    titleBadge: 'مذكرة داخلية',
    sourceDepartment: 'شعبة المتابعة اللوجستية',
    targetParty: '',
    subject: '',
    openingGreeting: '',
    bodyText: '',
    actionRequired: '',
    closing: 'للتفضل بالاطلاع ... مع وافر الاحترام.',
    signerName: 'حيدر رحمن خليف',
    signerTitle: 'مسؤول شعبة المتابعة اللوجستية',
    signerRoleType: 'division_head',
    attachments: 'لا يوجد',
    distributionList: [],
    preparedBy: '',
    preparedByTitle: '',
    isoDocCode: 'Doc. No. IMS/04/F2',
    revisionNo: '01',
    revisionYear: '2026'
  },

  // 6. كتاب صادر من شركة توزيع المنتجات النفطية (بتوقيع المدير العام)
  company_letter: {
    docType: 'company_letter',
    titleBadge: 'كتاب رسمي',
    sourceDepartment: 'شركة توزيع المنتجات النفطية - الإدارة العليا',
    targetParty: '',
    subject: '',
    openingGreeting: '',
    bodyText: '',
    actionRequired: '',
    closing: 'للتفضل بالاطلاع والعمل بموجبه ... مع التقدير.',
    signerName: 'حسين مجيد الخرسان',
    signerTitle: 'الوكيل الأول للمدير العام / شركة توزيع المنتجات النفطية',
    signerRoleType: 'director_general',
    attachments: 'لا يوجد',
    distributionList: [],
    preparedBy: '',
    preparedByTitle: '',
    isoDocCode: 'Doc. No. IMS/04/F2',
    revisionNo: '01',
    revisionYear: '2026'
  }
};

function escapeXml(unsafe: any): string {
  if (unsafe === undefined || unsafe === null) return '';
  return String(unsafe).replace(/[<>&'"]/g, c => {
    switch (c) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case "'": return '&apos;';
      case '"': return '&quot;';
      default: return c;
    }
  });
}

/**
 * توليد وتنزيل ملف Word (.docx) حقيقي مطابق 100% للنموذج المعتمد (مذكرة داخلية فارغة.docx)
 */
export async function exportOfficialDocx(data: OfficialDocumentData, customFileName?: string) {
  const JSZip = await loadJSZip();
  const { AlignmentType, BorderStyle, Document, Footer, Header, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } = await loadDocx();
  const isInternal = data.docType === 'div_memo' || data.docType === 'div_study';
  const docTypeLabel = data.titleBadge || 'مخاطبة رسمية';
  const outNumber = data.outgoingNumber || '';
  const outDate = data.outgoingDate || new Date().toISOString().split('T')[0];
  const cleanName = (customFileName || `${data.titleBadge || 'وثيقة'}_${(data.subject || 'نموذج_فارغ').slice(0, 30)}_${outDate}`)
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim();

  // 1. المحاولة الأساسية: استخدام ملف Word الأصلي المعتمد (blank_memo_template.docx) وتحديث نصوصه عبر JSZip
  try {
    const templateResp = await fetch('/docx-assets/blank_memo_template.docx');
    if (templateResp.ok) {
      const templateBuf = await templateResp.arrayBuffer();
      const zip = await JSZip.loadAsync(templateBuf);
      let docXml = await zip.file('word/document.xml')?.async('string');
      let headerXml = await zip.file('word/header1.xml')?.async('string');

      if (docXml && headerXml) {
        const targetText = data.targetParty ? (data.targetParty.startsWith('الى') ? data.targetParty : `الى / ${data.targetParty}`) : 'الى / ';
        const subjectText = data.subject ? (data.subject.startsWith('م/') ? data.subject : `م/ ${data.subject}`) : 'م/ ';

        // استبدال الجهة الموجه إليها (الى / ...)
        docXml = docXml.replace(
          /<w:t xml:space="preserve">الى \/ <\/w:t><\/w:r>[\s\S]*?<w:t>النقل الاهلي<\/w:t>/g,
          `<w:t xml:space="preserve">${escapeXml(targetText)}</w:t>`
        );

        // استبدال الموضوع (م/ ...)
        docXml = docXml.replace(
          /<w:t xml:space="preserve">م\/ <\/w:t>/g,
          `<w:t xml:space="preserve">${escapeXml(subjectText)}</w:t>`
        );

        // استبدال اسم وصفة الموقع وتاريخ التوقيع
        if (data.signerName) {
          docXml = docXml.replace(/<w:t>حيدر رحمن خليف<\/w:t>/g, `<w:t>${escapeXml(data.signerName)}</w:t>`);
        }
        if (data.signerTitle) {
          docXml = docXml.replace(/<w:t>مسؤول شعبة متابعة اللوجستية<\/w:t>/g, `<w:t>${escapeXml(data.signerTitle)}</w:t>`);
        }
        docXml = docXml.replace(
          /<w:t>5<\/w:t><w:t xml:space="preserve"> \/ <\/w:t><w:t>10<\/w:t><w:t>\/ 202<\/w:t><w:t>6<\/w:t>/g,
          `<w:t>${escapeXml(outDate)}</w:t>`
        );

        // استبدال الخاتمة
        if (data.closing) {
          docXml = docXml.replace(
            /<w:t>للتفضل بالاطلاع ... مع وافر الاحترام.<\/w:t>/g,
            `<w:t>${escapeXml(data.closing)}</w:t>`
          );
        }

        // إدراج متن الوثيقة
        if (data.bodyText && data.bodyText.trim()) {
          const lines = data.bodyText.trim().split('\n');
          const bodyXml = lines.map((line, idx) => `
            <w:p w14:paraId="${(0x526A7000 + idx).toString(16).toUpperCase()}" w14:textId="77777777" w:rsidR="00526A79" w:rsidRDefault="00526A79" w:rsidP="00526A79">
              <w:pPr>
                <w:bidi/>
                <w:spacing w:after="160" w:line="360" w:lineRule="auto"/>
                <w:jc w:val="both"/>
                <w:rPr>
                  <w:rFonts w:ascii="Arial" w:eastAsia="Times New Roman" w:hAnsi="Arial" w:cs="Arial"/>
                  <w:sz w:val="26"/>
                  <w:szCs w:val="26"/>
                  <w:rtl/>
                  <w:lang w:val="en-IQ"/>
                </w:rPr>
              </w:pPr>
              <w:r>
                <w:rPr>
                  <w:rFonts w:ascii="Arial" w:eastAsia="Times New Roman" w:hAnsi="Arial" w:cs="Arial"/>
                  <w:sz w:val="26"/>
                  <w:szCs w:val="26"/>
                  <w:rtl/>
                  <w:lang w:val="en-IQ"/>
                </w:rPr>
                <w:t xml:space="preserve">${escapeXml(line)}</w:t>
              </w:r>
            </w:p>
          `).join('');

          const startIdx = docXml.indexOf('<w:p w14:paraId="4D3BC9B2"');
          const endIdx = docXml.indexOf('<w:p w14:paraId="02D89352"');
          if (startIdx !== -1 && endIdx !== -1) {
            docXml = docXml.substring(0, startIdx) + bodyXml + docXml.substring(endIdx);
          }
        }

        // إدراج قائمة التوزيع (نسخة منه إلى)
        if (data.distributionList && data.distributionList.length > 0) {
          const distXml = `
            <w:p>
              <w:pPr><w:bidi/><w:spacing w:before="300" w:after="80"/><w:jc w:val="right"/></w:pPr>
              <w:r><w:rPr><w:rFonts w:ascii="Arial" w:cs="Arial"/><w:b/><w:bCs/><w:sz w:val="22"/><w:szCs w:val="22"/><w:rtl/></w:rPr><w:t>نسخة منه إلى:</w:t></w:r>
            </w:p>
            ${data.distributionList.map(item => `
              <w:p>
                <w:pPr><w:bidi/><w:spacing w:before="40" w:after="40"/><w:jc w:val="right"/></w:pPr>
                <w:r><w:rPr><w:rFonts w:ascii="Arial" w:cs="Arial"/><w:b/><w:bCs/><w:sz w:val="20"/><w:szCs w:val="20"/><w:rtl/></w:rPr><w:t>• ${escapeXml(item.target)} </w:t></w:r>
                <w:r><w:rPr><w:rFonts w:ascii="Arial" w:cs="Arial"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:rtl/></w:rPr><w:t>/ ${escapeXml(item.purpose)}</w:t></w:r>
              </w:p>
            `).join('')}
          `;
          const bodyEndIdx = docXml.lastIndexOf('</w:body>');
          if (bodyEndIdx !== -1) {
            docXml = docXml.substring(0, bodyEndIdx) + distXml + docXml.substring(bodyEndIdx);
          }
        }

        // في Header1.xml: عنوان الوثيقة والرقم والتاريخ
        const badgeText = data.titleBadge || 'مذكرة داخلية';
        headerXml = headerXml.replace(
          /<w:t>مذكرة<\/w:t><\/w:r><w:r[^>]*><w:rPr>[\s\S]*?<\/w:rPr><w:t[^>]*>\s*داخلية<\/w:t>/g,
          `<w:t>${escapeXml(badgeText)}</w:t>`
        );

        headerXml = headerXml.replace(
          /(<w:t>العدد :<\/w:t><\/w:r><w:r[^>]*><w:rPr>[\s\S]*?<\/w:rPr><w:t[^>]*>)[^<]*(<\/w:t>)/g,
          `$1 ${escapeXml(outNumber)}$2`
        );

        headerXml = headerXml.replace(
          /(<w:t>التاريخ :<\/w:t><\/w:r><w:r[^>]*><w:rPr>[\s\S]*?<\/w:rPr><w:t[^>]*>)[^<]*(<\/w:t>)/g,
          `$1 ${escapeXml(outDate)}$2`
        );

        zip.file('word/document.xml', docXml);
        zip.file('word/header1.xml', headerXml);

        const generatedBlob = await zip.generateAsync({
          type: 'blob',
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        });

        saveAs(generatedBlob, `${cleanName}.docx`);
        return;
      }
    }
  } catch (err) {
    console.warn("Could not generate from blank_memo_template.docx, falling back to docx builder:", err);
  }

  // 2. بديل احتياطي (Fallback): التوليد عبر docx library في حال تعذر جلب القالب الحقيقي
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1000,
              bottom: 1000,
              left: 1200,
              right: 1200
            }
          }
        },
        headers: {
          default: new Header({
            children: [
              new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                borders: {
                  top: { style: BorderStyle.NONE },
                  bottom: { style: BorderStyle.SINGLE, size: 8, color: '1E3A8A' },
                  left: { style: BorderStyle.NONE },
                  right: { style: BorderStyle.NONE },
                  insideHorizontal: { style: BorderStyle.NONE },
                  insideVertical: { style: BorderStyle.NONE }
                },
                rows: [
                  new TableRow({
                    children: [
                      // العمود الأيمن: شعار الوزارة والدولة
                      new TableCell({
                        width: { size: 35, type: WidthType.PERCENTAGE },
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.RIGHT,
                            children: [
                              new TextRun({ text: 'جمهورية العراق | وزارة النفط', bold: true, size: 20 }),
                              new TextRun({ break: 1 }),
                              new TextRun({ text: 'Republic of Iraq | Ministry of oil', size: 15, font: 'Calibri' }),
                              new TextRun({ break: 1 }),
                              new TextRun({ text: 'شركة توزيع المنتجات النفطية', bold: true, size: 20, color: '1E3A8A' })
                            ]
                          })
                        ]
                      }),
                      // العمود الأوسط: عنوان الوثيقة
                      new TableCell({
                        width: { size: 30, type: WidthType.PERCENTAGE },
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.CENTER,
                            children: [
                              new TextRun({ 
                                text: docTypeLabel, 
                                bold: true, 
                                size: 32, 
                                color: '1E3A8A'
                              })
                            ]
                          })
                        ]
                      }),
                      // العمود الأيسر: القسم والعدد والتاريخ
                      new TableCell({
                        width: { size: 35, type: WidthType.PERCENTAGE },
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.LEFT,
                            children: [
                              new TextRun({ text: data.sourceDepartment || 'قسم التنسيق والمتابعة المركزي', bold: true, size: 18 }),
                              new TextRun({ break: 1 }),
                              new TextRun({ text: `العدد: ${outNumber}`, bold: true, size: 20 }),
                              new TextRun({ break: 1 }),
                              new TextRun({ text: `التاريخ: ${outDate}`, bold: true, size: 20 })
                            ]
                          })
                        ]
                      })
                    ]
                  })
                ]
              })
            ]
          })
        },
        footers: {
          default: new Footer({
            children: [
              new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
                  bottom: { style: BorderStyle.NONE },
                  left: { style: BorderStyle.NONE },
                  right: { style: BorderStyle.NONE },
                  insideHorizontal: { style: BorderStyle.NONE },
                  insideVertical: { style: BorderStyle.NONE }
                },
                rows: [
                  new TableRow({
                    children: [
                      new TableCell({
                        width: { size: 50, type: WidthType.PERCENTAGE },
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.RIGHT,
                            children: [
                              new TextRun({ text: `المُنظِّم: ${data.preparedBy || 'حيدر رحمن خليف'}`, size: 16 }),
                              data.preparedByTitle ? new TextRun({ text: ` (${data.preparedByTitle})`, size: 15, italics: true }) : new TextRun({ text: '' })
                            ]
                          })
                        ]
                      }),
                      new TableCell({
                        width: { size: 50, type: WidthType.PERCENTAGE },
                        children: [
                          new Paragraph({
                            alignment: AlignmentType.LEFT,
                            children: [
                              new TextRun({ text: `${data.isoDocCode || 'Doc. No. IMS/04/F2'}   `, bold: true, size: 15 }),
                              new TextRun({ text: `Revision No.: ${data.revisionNo || '01'}   `, size: 15 }),
                              new TextRun({ text: `Revision Date: ${data.revisionYear || '2026'}`, size: 15 })
                            ]
                          })
                        ]
                      })
                    ]
                  })
                ]
              })
            ]
          })
        },
        children: [
          new Paragraph({ spacing: { before: 200 } }),
          
          // الموجه إليه
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              new TextRun({ 
                text: data.targetParty.startsWith('الى') || data.targetParty.startsWith('السيد') ? data.targetParty : `الى / ${data.targetParty}`, 
                bold: true, 
                size: 26 
              })
            ]
          }),

          // الموضوع
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 180, after: 200 },
            children: [
              new TextRun({ 
                text: data.subject.startsWith('م/') ? data.subject : `م/ ${data.subject}`, 
                bold: true, 
                size: 24, 
                underline: {} 
              })
            ]
          }),

          // التحية الافتتاحية إن وجدت
          ...(data.openingGreeting ? [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              spacing: { after: 150 },
              children: [
                new TextRun({ text: data.openingGreeting, size: 22 })
              ]
            })
          ] : []),

          // متن الكتاب
          ...data.bodyText.split('\n').map(line => 
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              spacing: { after: 120, line: 360 },
              children: [
                new TextRun({ text: line, size: 22 })
              ]
            })
          ),

          // المطلوب (إن وجد)
          ...(data.actionRequired ? [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              spacing: { before: 150, after: 150 },
              children: [
                new TextRun({ text: data.actionRequired, bold: true, size: 22, color: '0F172A' })
              ]
            })
          ] : []),

          // جدول البيانات الاختياري
          ...(data.includeTable && data.tableHeaders && data.tableRows && data.tableRows.length > 0 ? [
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
                left: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
                right: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
                insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: 'CBD5E1' },
                insideVertical: { style: BorderStyle.SINGLE, size: 2, color: 'CBD5E1' }
              },
              rows: [
                // رأس الجدول
                new TableRow({
                  children: data.tableHeaders.map(th => new TableCell({
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: [new TextRun({ text: th, bold: true, size: 20 })]
                      })
                    ]
                  }))
                }),
                // صفوف البيانات
                ...data.tableRows.map(row => new TableRow({
                  children: [
                    ...(row.col1 !== undefined ? [new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: row.col1, size: 19 })] })] })] : []),
                    ...(row.col2 !== undefined ? [new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: row.col2, size: 19 })] })] })] : []),
                    ...(row.col3 !== undefined ? [new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: row.col3, size: 19 })] })] })] : []),
                    ...(row.col4 !== undefined ? [new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: row.col4, size: 19 })] })] })] : [])
                  ]
                }))
              ]
            }),
            new Paragraph({ spacing: { after: 150 } })
          ] : []),

          // الخاتمة
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 200, after: 300 },
            children: [
              new TextRun({ text: data.closing || 'للتفضل بالاطلاع ... مع وافر الاحترام.', bold: true, size: 22 })
            ]
          }),

          // التوقيع الرسمي المعتمد
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
              top: { style: BorderStyle.NONE },
              bottom: { style: BorderStyle.NONE },
              left: { style: BorderStyle.NONE },
              right: { style: BorderStyle.NONE },
              insideHorizontal: { style: BorderStyle.NONE },
              insideVertical: { style: BorderStyle.NONE }
            },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    children: [
                      ...(data.attachments && data.attachments !== 'لا يوجد' ? [
                        new Paragraph({
                          alignment: AlignmentType.RIGHT,
                          children: [
                            new TextRun({ text: `المرفقات: ${data.attachments}`, bold: true, size: 20 })
                          ]
                        })
                      ] : [new Paragraph({})])
                    ]
                  }),
                  new TableCell({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: [
                          new TextRun({ text: data.signerName, bold: true, size: 24 }),
                          new TextRun({ break: 1 }),
                          new TextRun({ text: data.signerTitle, bold: true, size: 20 }),
                          new TextRun({ break: 1 }),
                          new TextRun({ text: outDate, size: 18 })
                        ]
                      })
                    ]
                  })
                ]
              })
            ]
          }),

          // نسخة منه إلى (إن وجدت)
          ...(data.distributionList && data.distributionList.length > 0 ? [
            new Paragraph({ spacing: { before: 300 } }),
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                new TextRun({ text: 'نسخة منه إلى:', bold: true, size: 20, underline: {} })
              ]
            }),
            ...data.distributionList.map(item => 
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { before: 40, after: 40 },
                children: [
                  new TextRun({ text: `• ${item.target} `, bold: true, size: 18 }),
                  new TextRun({ text: `/ ${item.purpose}`, size: 18 })
                ]
              })
            )
          ] : [])
        ]
      }
    ]
  });

  const blob = await rtlDocxBlob(await Packer.toBlob(doc));
  saveAs(blob, `${cleanName}.docx`);
}

/**
 * فتح نافذة الطباعة الرسمية فائقة الجودة بنسق A4
 */
export function printOfficialDocumentDirect(data: OfficialDocumentData) {
  const isInternal = data.docType === 'div_memo' || data.docType === 'div_study';
  const docTypeLabel = data.titleBadge || 'مخاطبة رسمية';
  const outNumber = data.outgoingNumber || (isInternal ? 'صادر داخلي / .....' : 'صادر / .....');
  const outDate = data.outgoingDate || new Date().toISOString().split('T')[0];

  const printWindow = window.open('', '', 'width=950,height=1100');
  if (!printWindow) return;

  const html = `
    <!DOCTYPE html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="utf-8">
      <title>${data.titleBadge} - ${data.subject}</title>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap');
        @page {
          size: A4 portrait;
          margin: 15mm 18mm 15mm 18mm;
        }
        * {
          box-sizing: border-box;
          font-family: 'Cairo', 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
        }
        body {
          margin: 0;
          padding: 20px;
          color: #12201a;
          background: #ffffff;
          line-height: 1.6;
          font-size: 14pt;
        }
        .header-table {
          width: 100%;
          border-bottom: 2px solid #0c3a2a;
          padding-bottom: 12px;
          margin-bottom: 24px;
        }
        .header-col {
          vertical-align: middle;
        }
        .header-title-box {
          text-align: center;
        }
        .header-badge {
          display: inline-block;
          font-size: 20pt;
          font-weight: 900;
          color: #0c3a2a;
          border: 2px solid #0c3a2a;
          padding: 4px 28px;
          border-radius: 8px;
          background: #f8fafc;
        }
        .target-box {
          font-size: 16pt;
          font-weight: 900;
          margin-bottom: 16px;
        }
        .subject-box {
          font-size: 15pt;
          font-weight: 900;
          text-decoration: underline;
          margin-bottom: 18px;
        }
        .greeting-box {
          font-size: 14pt;
          margin-bottom: 14px;
        }
        .body-box {
          font-size: 14pt;
          text-align: justify;
          white-space: pre-wrap;
          line-height: 1.9;
          margin-bottom: 20px;
        }
        .action-box {
          font-size: 13.5pt;
          font-weight: 800;
          padding: 8px 12px;
          background: #f1f5f9;
          border-right: 4px solid #0c3a2a;
          margin-bottom: 20px;
          border-radius: 4px;
        }
        .doc-table {
          width: 100%;
          border-collapse: collapse;
          margin: 18px 0;
          font-size: 12pt;
        }
        .doc-table th, .doc-table td {
          border: 1px solid #64748b;
          padding: 8px 12px;
          text-align: center;
        }
        .doc-table th {
          background-color: #f1f5f9;
          font-weight: 800;
        }
        .closing-box {
          text-align: center;
          font-size: 14.5pt;
          font-weight: 800;
          margin: 28px 0 35px 0;
        }
        .signature-table {
          width: 100%;
          margin-top: 10px;
          margin-bottom: 25px;
        }
        .signature-box {
          text-align: center;
          font-size: 14pt;
          font-weight: 800;
        }
        .signature-name {
          font-size: 15pt;
          font-weight: 900;
          color: #12201a;
        }
        .signature-title {
          font-size: 13pt;
          font-weight: 700;
          color: #334155;
          margin-top: 2px;
        }
        .dist-box {
          border-top: 1px solid #cbd5e1;
          padding-top: 12px;
          margin-top: 25px;
          font-size: 11pt;
        }
        .dist-title {
          font-weight: 800;
          text-decoration: underline;
          margin-bottom: 6px;
        }
        .dist-item {
          margin-bottom: 4px;
        }
        .footer-bar {
          position: fixed;
          bottom: 10px;
          left: 20px;
          right: 20px;
          display: flex;
          justify-content: space-between;
          font-size: 9pt;
          color: #64748b;
          border-top: 1px solid #e2e8f0;
          padding-top: 6px;
        }
        @media print {
          .no-print { display: none !important; }
          body { padding: 0; }
        }
      </style>
    </head>
    <body>
      <table class="header-table">
        <tr>
          <td class="header-col" style="width: 35%; text-align: right;">
            <div style="font-size: 12pt; font-weight: 900;">جمهورية العراق | وزارة النفط</div>
            <div style="font-size: 9pt; color: #475569; font-family: Calibri, sans-serif;">Republic of Iraq | Ministry of oil</div>
            <div style="font-size: 12pt; font-weight: 900; color: #0c3a2a; margin-top: 4px;">شركة توزيع المنتجات النفطية</div>
          </td>
          <td class="header-col header-title-box" style="width: 30%;">
            <div class="header-badge">${docTypeLabel}</div>
          </td>
          <td class="header-col" style="width: 35%; text-align: left;">
            <div style="font-size: 11pt; font-weight: 800;">${data.sourceDepartment}</div>
            <div style="font-size: 12pt; font-weight: 900; margin-top: 4px;">العدد: ${outNumber}</div>
            <div style="font-size: 12pt; font-weight: 900;">التاريخ: ${outDate}</div>
          </td>
        </tr>
      </table>

      <div class="target-box">${data.targetParty.startsWith('الى') || data.targetParty.startsWith('السيد') ? data.targetParty : 'الى / ' + data.targetParty}</div>
      <div class="subject-box">${data.subject.startsWith('م/') ? data.subject : 'م/ ' + data.subject}</div>

      ${data.openingGreeting ? `<div class="greeting-box">${data.openingGreeting}</div>` : ''}

      <div class="body-box">${data.bodyText}</div>

      ${data.actionRequired ? `<div class="action-box">${data.actionRequired}</div>` : ''}

      ${data.includeTable && data.tableHeaders && data.tableRows && data.tableRows.length > 0 ? `
        <table class="doc-table">
          <thead>
            <tr>${data.tableHeaders.map(h => `<th>${h}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${data.tableRows.map(row => `
              <tr>
                ${row.col1 !== undefined ? `<td>${row.col1}</td>` : ''}
                ${row.col2 !== undefined ? `<td>${row.col2}</td>` : ''}
                ${row.col3 !== undefined ? `<td>${row.col3}</td>` : ''}
                ${row.col4 !== undefined ? `<td>${row.col4}</td>` : ''}
              </tr>
            `).join('')}
          </tbody>
        </table>
      ` : ''}

      <div class="closing-box">${data.closing || 'للتفضل بالاطلاع ... مع وافر الاحترام.'}</div>

      <table class="signature-table">
        <tr>
          <td style="width: 50%; vertical-align: bottom; text-align: right;">
            ${data.attachments && data.attachments !== 'لا يوجد' ? `<div style="font-size: 11pt; font-weight: 800;">المرفقات: ${data.attachments}</div>` : ''}
          </td>
          <td style="width: 50%; text-align: center;">
            <div class="signature-box">
              <div class="signature-name">${data.signerName}</div>
              <div class="signature-title">${data.signerTitle}</div>
              <div style="font-size: 11pt; color: #475569; margin-top: 4px;">${outDate}</div>
            </div>
          </td>
        </tr>
      </table>

      ${data.distributionList && data.distributionList.length > 0 ? `
        <div class="dist-box">
          <div class="dist-title">نسخة منه إلى:</div>
          ${data.distributionList.map(item => `
            <div class="dist-item">• <strong>${item.target}</strong> / ${item.purpose}</div>
          `).join('')}
        </div>
      ` : ''}

      <div class="footer-bar">
        <div>المُنظِّم: ${data.preparedBy || 'حيدر رحمن خليف'} ${data.preparedByTitle ? `(${data.preparedByTitle})` : ''}</div>
        <div>${data.isoDocCode || 'Doc. No. IMS/04/F2'} | Revision No.: ${data.revisionNo || '01'} | Revision Date: ${data.revisionYear || '2026'}</div>
      </div>
    </body>
    </html>
  `;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.setTimeout(() => {
    printWindow.print();
  }, 350);
}

export interface OfficialLeaveFormData {
  departmentName?: string;
  leaveType?: string;
  employeeName: string;
  jobTitle?: string;
  daysCount: string | number;
  startDate: string; // YYYY-MM-DD
  endDate?: string;   // YYYY-MM-DD
  startDayName?: string;
  endDayName?: string;
  circumstances?: 'عائلية' | 'خاصة' | 'عائلية وخاصة' | 'عائلية / خاصة' | string;
  alternateEmployee?: string;
  divisionHeadName?: string;
  departmentManagerName?: string;
  notes?: string;
}

export function getArabicDayName(dateStr: string): string {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr + 'T00:00:00');
    return new Intl.DateTimeFormat('ar-IQ', { weekday: 'long' }).format(d);
  } catch {
    return '';
  }
}

export function formatLeaveDateArabic(dateStr: string): string {
  if (!dateStr) return '  /  / 2026';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const [y, m, d] = parts;
      return `${parseInt(d, 10)} / ${parseInt(m, 10)} / ${y}`;
    }
  } catch {}
  return dateStr;
}

/**
 * طباعة استمارة الإجازة الاعتيادية الرسمية المعتمدة
 * مطابقة 100% للنموذج الورقي الرسمي المعتمد في شركة توزيع المنتجات النفطية (IMG_6566.HEIC)
 */
export function printOfficialLeaveForm(data: OfficialLeaveFormData) {
  const printWindow = window.open('', '', 'width=950,height=1100');
  if (!printWindow) return;

  const rawDept = data.departmentName || '';
  const cleanDept = rawDept ? rawDept.replace(/^(شعبة|قسم)\s+/, '') : '................................';
  const startDay = data.startDayName || getArabicDayName(data.startDate);
  const endDay = data.endDayName || getArabicDayName(data.endDate || data.startDate);
  const startDateFmt = formatLeaveDateArabic(data.startDate);
  const endDateFmt = formatLeaveDateArabic(data.endDate || data.startDate);
  const circ = (data.circumstances || 'عائلية / خاصة').trim();
  const isFamily = circ.includes('عائلية');
  const isPrivate = circ.includes('خاصة');
  const divisionHead = data.divisionHeadName || getOfficialDivisionHead(data.departmentName || '');
  const deptManager = data.departmentManagerName || 'علي صباح حسن';

  const html = `
    <!DOCTYPE html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="utf-8">
      <title>استمارة إجازة اعتيادية - ${data.employeeName}</title>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap');
        @page {
          size: A4 portrait;
          margin: 25mm 22mm 20mm 22mm;
        }
        * {
          box-sizing: border-box;
          font-family: 'Cairo', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
        }
        body {
          margin: 0;
          padding: 30px 40px;
          color: #000000;
          background: #ffffff;
          line-height: 1.8;
          font-size: 15pt;
          direction: rtl;
          text-align: right;
        }
        .no-print {
          margin-bottom: 25px;
          padding: 12px 18px;
          background: #f1f5f9;
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          border: 1px solid #cbd5e1;
        }
        .btn-print {
          background: #0c3a2a;
          color: #ffffff;
          border: none;
          padding: 10px 24px;
          border-radius: 8px;
          font-size: 14pt;
          font-weight: 700;
          cursor: pointer;
        }
        @media print {
          .no-print { display: none !important; }
          body { padding: 0 !important; }
        }
        .header-dept {
          text-align: right;
          font-size: 16pt;
          font-weight: 800;
          line-height: 1.6;
          margin-bottom: 45px;
        }
        .subject-title {
          text-align: center;
          font-size: 19pt;
          font-weight: 900;
          margin-bottom: 40px;
          text-decoration: underline;
          text-underline-offset: 8px;
        }
        .body-text {
          font-size: 15.5pt;
          font-weight: 600;
          line-height: 2.4;
          margin-bottom: 45px;
          text-align: justify;
        }
        .val-fill {
          font-weight: 900;
          padding: 0 4px;
        }
        .circ-box {
          display: inline-flex;
          align-items: center;
          gap: 16px;
        }
        .circ-item {
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }
        .circ-check {
          display: inline-block;
          width: 17px;
          height: 17px;
          border: 1.5px solid #000;
          text-align: center;
          line-height: 15px;
          font-size: 13pt;
          font-weight: 900;
        }
        .middle-section {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-top: 30px;
          margin-bottom: 60px;
        }
        .alternate-card {
          width: 48%;
          border: 1.8px solid #000000;
          padding: 16px 20px;
          font-size: 14.5pt;
          line-height: 2.2;
        }
        .alternate-header {
          font-weight: 800;
          text-decoration: underline;
          text-underline-offset: 6px;
          margin-bottom: 10px;
        }
        .requester-card {
          width: 46%;
          font-size: 14.5pt;
          line-height: 2.3;
          padding-top: 10px;
        }
        .field-row {
          display: flex;
          align-items: baseline;
          gap: 8px;
        }
        .field-label {
          font-weight: 700;
          white-space: nowrap;
        }
        .field-dots {
          border-bottom: 1.5px dotted #333;
          flex-grow: 1;
          min-height: 18px;
        }
        .signatures-section {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-top: 60px;
          padding: 0 30px;
        }
        .sig-col {
          text-align: center;
          width: 250px;
        }
        .sig-title {
          font-size: 16.5pt;
          font-weight: 900;
          text-decoration: underline;
          text-underline-offset: 7px;
          margin-bottom: 50px;
        }
        .sig-name {
          font-size: 14.5pt;
          font-weight: 800;
        }
      </style>
    </head>
    <body>
      <div class="no-print">
        <span style="font-weight: 800; font-size: 13pt;">نموذج طلب إجازة اعتيادية معتمد - قسم التنسيق والمتابعة المركزي</span>
        <button class="btn-print" onclick="window.print()">طباعة الاستمارة</button>
      </div>

      <!-- ترويسة الشعبة -->
      <div class="header-dept">
        <div>قسم التنسيق والمتابعة المركزي</div>
        <div>شعبة ${cleanDept}</div>
      </div>

      <!-- عنوان الموضوع -->
      <div class="subject-title">
        م/ أجازة اعتيادية
      </div>

      <!-- متن الطلب -->
      <div class="body-text">
        ارجوا منحي أجازة اعتيادية لمدة ( <span class="val-fill">${data.daysCount || '       '}</span> ) اعتبارا من يوم ( <span class="val-fill">${startDay || '       '}</span> ) المصادف <span class="val-fill">${startDateFmt}</span>
        ولغاية يوم ( <span class="val-fill">${endDay || '       '}</span> ) المصادف <span class="val-fill">${endDateFmt}</span> وذلك بسبب ظروف :- 
        <span class="circ-box">
          <span class="circ-item">
            <span class="circ-check">${isFamily ? '✓' : '&nbsp;'}</span>
            <span>عائلية</span>
          </span>
          <span class="circ-item">
            <span class="circ-check">${isPrivate ? '✓' : '&nbsp;'}</span>
            <span>خاصة</span>
          </span>
        </span>
      </div>

      <!-- الجزء الأوسط: الموظف البديل يميناً، والموظف طالب الإجازة يساراً -->
      <div class="middle-section">
        <!-- مربع تواجد الموظف البديل خلال أيام الإجازة -->
        <div class="alternate-card">
          <div class="alternate-header">تواجد الموظف البديل خلال أيام الإجازة</div>
          <div class="field-row">
            <span class="field-label">الموظف البديل :</span>
            <span class="val-fill">${data.alternateEmployee || ''}</span>
            ${!data.alternateEmployee ? '<span class="field-dots"></span>' : ''}
          </div>
          <div class="field-row">
            <span class="field-label">التوقيع :</span>
            <span class="field-dots"></span>
          </div>
        </div>

        <!-- بيانات الموظف طالب الإجازة -->
        <div class="requester-card">
          <div class="field-row">
            <span class="field-label">التوقيع :</span>
            <span class="field-dots"></span>
          </div>
          <div class="field-row">
            <span class="field-label">الاسم :</span>
            <span class="val-fill">${data.employeeName}</span>
          </div>
          <div class="field-row">
            <span class="field-label">العنوان الوظيفي :</span>
            <span class="val-fill">${data.jobTitle || ''}</span>
            ${!data.jobTitle ? '<span class="field-dots"></span>' : ''}
          </div>
        </div>
      </div>

      <!-- التواقيع والمصادقات -->
      <div class="signatures-section">
        <div class="sig-col">
          <div class="sig-title">مسؤول الشعبة</div>
          <div class="sig-name">${divisionHead || ''}</div>
        </div>
        <div class="sig-col">
          <div class="sig-title">مدير القسم</div>
          <div class="sig-name">${deptManager}</div>
        </div>
      </div>

      <script>
        window.onload = function() {
          setTimeout(function() {
            window.print();
          }, 450);
        };
      </script>
    </body>
    </html>
  `;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}
