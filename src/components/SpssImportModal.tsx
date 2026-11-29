'use client';

/**
 * رفع ملف SPSS (.sav) أو Excel/CSV من حاسبة الدائرة وقراءته داخل المتصفح (بدون فلاش ولا برنامج SPSS):
 *  - معاينة الأعمدة والسجلات
 *  - تحميله ملف Excel مباشرة
 *  - حفظه مؤقتاً في النظام لتنزيله من حاسبة أخرى (ثم حذفه)
 * الملف الأصلي لا يُخزَّن: تُحفظ البيانات المستخرجة فقط.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Upload, Download, Trash2, Loader2, Database, FileSpreadsheet, UploadCloud, RefreshCw } from 'lucide-react';
import { collection, doc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db, auth } from '@/lib/firebase';
import { readSpssFile, spssToTable } from '@/lib/spssReader';
import { columnFromHeader } from '@/lib/staffSheet';

type Table = { header: string[]; rows: string[][]; fileName: string; source: 'spss' | 'excel' };
const CHUNK_ROWS = 150;
const COL = 'staff_import_files';

const NAME_HEADER_RE = /^(الاسم|اسم الموظف|الاسم الكامل|الاسم الرباعي|الاسم الرباعي واللقب|الاسم الثلاثي|اسم المنتسب|الاسم واللقب)$/;
const normHead = (h: any) => String(h ?? '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[_\s]+/g, ' ').trim();

/** قراءة ذكية: تختار الورقة التي فيها عمود الاسم، وتكتشف صف العناوين حتى لو سبقته صفوف عنوان/ترويسة */
async function readExcelOrCsv(file: File): Promise<{ header: string[]; rows: string[][] }> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
  let best: { header: string[]; rows: string[][] } | null = null;
  for (const sn of wb.SheetNames) {
    const aoa: any[][] = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: false, defval: '' });
    const clean = aoa.filter((r) => r.some((c) => String(c ?? '').trim() !== ''));
    if (!clean.length) continue;
    let hi = clean.slice(0, 15).findIndex((r) => r.some((c) => NAME_HEADER_RE.test(normHead(c)) || /الاسم الرباعي/.test(normHead(c))));
    if (hi < 0) { if (!best) hi = 0; else continue; }
    const header = (clean[hi] || []).map((c: any) => String(c ?? '').replace(/\s+/g, ' ').trim());
    const rows = clean.slice(hi + 1).map((r) => header.map((_, i) => String(r[i] ?? '').trim()))
      .filter((r) => r.some((c) => c && c !== '#NULL!'));
    const cand = { header, rows };
    const hasName = header.some((h) => NAME_HEADER_RE.test(normHead(h)) || /الاسم الرباعي/.test(normHead(h)));
    if (hasName) { if (!best || rows.length > best.rows.length || !best.header.some((h) => NAME_HEADER_RE.test(normHead(h)))) best = cand; }
    else if (!best) best = cand;
  }
  return best || { header: [], rows: [] };
}

async function downloadXlsx(t: { header: string[]; rows: string[][] }, name: string) {
  const ExcelJS = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('البيانات', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] });
  ws.addRow(t.header);
  t.rows.forEach((r) => ws.addRow(r));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2F0EA' } };
  t.header.forEach((h, i) => {
    const longest = Math.max(h.length, ...t.rows.slice(0, 200).map((r) => String(r[i] ?? '').length));
    ws.getColumn(i + 1).width = Math.min(60, Math.max(10, longest + 2));
  });
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name.replace(/\.(sav|xlsx|xls|csv)$/i, '')}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// ── مطابقة سجلات الملف مع جدول الملاك في النظام (تقرير فقط، لا يغيّر شيئاً) ──
const normAr = (v: any) => String(v ?? '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/[ًٌٍَُِّْـ]/g, '').replace(/\s+/g, ' ').trim();
const nameKey = (v: any, n: number) => normAr(v).split(' ').filter(Boolean).slice(0, n).join(' ');
const cleanCell = (v: any) => { const t = String(v ?? '').trim(); return t === '#NULL!' ? '' : t; };

type Diff = { field: string; file: string; system: string };
type MatchRow = { name: string; staff: any; diffs: Diff[]; patch: Record<string, any> };

/**
 * حقول ملف الملاك التي تُضاف لسجل الموظف في جدول الملاك (بيانات الملف الوظيفي).
 * لا تُنقل البيانات الشخصية الحساسة (أرقام البطاقات، البطاقة التموينية، الديانة، القومية، السكن، اسم الأم)
 * لأن جدول الملاك يطّلع عليه موظفون كثيرون.
 */
const HR_EXCLUDED = ['اسم_الام_الثلاثي', 'الاسم_1', 'الاسم_2', 'الاسم_3', 'الاسم_4', 'اللقب', 'رقم_البطاقة_الموحدة',
  'رقم_البطاقة_تموينية', 'رقم_المركز_التمويني', 'جهة_الاصدار', 'اسم_المركز_التمويني', 'القومية', 'الديانة',
  'عنوان_السكن', 'محلة_زقاق_دار', 'حالة_الاجتماعية', 'الفئات', 'المواليد_يوم', 'المواليد_شهر', 'المواليد_سنة', 'عدد_الخدمة_يوم', 'عدد_الخدمة_شهر', 'عدد_الخدمة_سنة'];
const hrKey = (h: string) => normAr(h).replace(/[_\s]+/g, ' ');
const HR_EXCLUDED_SET = new Set(HR_EXCLUDED.map(hrKey));
export const HR_LABEL = (h: string) => String(h || '').replace(/_/g, ' ').trim();

export type SpssNewStaff = { name: string; kind: string; division: string; record: Record<string, any> };
export type SpssApplyResult = { saved: number; failed: number; reason?: string };

// صفة الموظف في الملف («ملاك دائم» / «عقد 315») ← نوع التعيين في النظام
const kindToType = (v: string) => (/عقد|عقود|اجر|أجر/.test(v) ? 'عقد' : /ملاك|دائم/.test(v) ? 'ملاك' : '');
const systemType = (s: any) => {
  const txt = [s?.employmentType, s?.jobTitle, s?.position, s?.statusNotes, s?.notes].map((x) => String(x || '')).join(' ');
  return /عقد|عقود|اجر يومي|أجر يومي/.test(txt) || s?.role === 'contract' || s?.isContract === true ? 'عقد' : 'ملاك';
};
// شعبة الملف ← اسم الشعبة الرسمي في جدول الملاك
const DIVISION_MAP: [RegExp, string][] = [
  [/مكتب|مدير القسم/, 'مكتب مدير القسم'],
  [/الادار|الحاسب/, 'شعبة الإدارة والحاسبة'],
  [/الحوضيات/, 'شعبة متابعة الحوضيات'],
  [/اللوجست/, 'شعبة المتابعة اللوجستية'],
  [/الغربي/, 'شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى'],
  [/الفرات/, 'شعبة متابعة فروع الفرات الأوسط'],
  [/الجنوبي/, 'شعبة متابعة المنطقة الجنوبية وفرع واسط'],
  [/النقل|عقود النقل/, 'شعبة متابعة النقل الأهلي'],
  [/المركزي/, 'شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد'],
  [/الجوده|تقييم الاداء/, 'وحدة الجودة وتقييم الأداء المؤسسي'],
];
export const mapDivisionStrict = (v: string) => {
  const n = normAr(v);
  const hit = DIVISION_MAP.find(([re]) => re.test(n));
  return hit ? hit[1] : '';
};
export const mapDivision = (v: string) => {
  const n = normAr(v);
  const hit = DIVISION_MAP.find(([re]) => re.test(n));
  return hit ? hit[1] : (v || '');
};

export function buildComparison(table: Table, roster: any[]) {
  const col = (names: string[]) => table.header.findIndex((h) => names.some((n) => normAr(h).replace(/[_\s]+/g, ' ') === normAr(n).replace(/[_\s]+/g, ' ')));
  let iName = col(['الاسم_الرباعي_واللقب', 'الاسم الرباعي واللقب', 'الاسم الرباعي', 'الاسم الكامل', 'اسم الموظف', 'الاسم', 'اسم المنتسب', 'الاسم الثلاثي', 'الاسم واللقب']);
  if (iName < 0) iName = table.header.findIndex((h) => /الاسم الرباعي|الاسم الكامل|اسم الموظف/.test(normAr(h).replace(/[_\s]+/g, ' ')));
  const iTitle = col(['العنوان_الوظيفي', 'العنوان الوظيفي']);
  const iEdu = col(['التحصيل_الدراسي', 'التحصيل الدراسي']);
  const iGrade = col(['الدرجة_الوظيفية', 'الدرجة الوظيفية']);
  const iKind = col(['صفة_الموظف', 'صفة الموظف']);
  const iDiv = col(['الشعبة']);
  const iUnit = col(['الوحدة']);
  if (iName < 0) return null;
  const iBY = col(['المواليد_سنة']); const iBM = col(['المواليد_شهر']); const iBD = col(['المواليد_يوم']);
  const iSY = col(['عدد_الخدمة_سنة']); const iSM = col(['عدد_الخدمة_شهر']); const iSD = col(['عدد_الخدمة_يوم']);
  const iHire = col(['تاريخ_تعيين_الموظف']) >= 0 ? col(['تاريخ_تعيين_الموظف']) : col(['تاريخ_التعيين']);
  const iHireYear = col(['تاريخ_التعيين']);
  const iGender = col(['الجنس']); const iSpec = col(['الاختصاص_الدقيق']);
  const iPos = col(['المنصب']); const iResp = col(['اسم_المسؤولية']); const iOut = col(['خارجون']);
  const iEmpNo = col(['رقم_الموظف']); const iUJN = col(['الرقم_الوظيفي_الموحد']);
  // سجل الملف الوظيفي الكامل للموظف (عدا الحساس) + حقول مسطحة للعرض والتصدير
  const buildHr = (r: string[]) => {
    const v = (i: number) => (i >= 0 ? cleanCell(r[i]).replace(/\s+/g, ' ') : '');
    const hrFile: Record<string, string> = {};
    table.header.forEach((h, i) => {
      if (i === iName || HR_EXCLUDED_SET.has(hrKey(h))) return;
      const val = v(i);
      if (val) hrFile[HR_LABEL(h)] = val;
    });
    // تاريخ الميلاد والحالة الزوجية لا تُخزن في جدول الملاك (مجموعته مقروءة للجميع) — تبقى في الاستمارة
    const svc = [v(iSY) && `${v(iSY)} سنة`, v(iSM) && `${v(iSM)} شهر`, v(iSD) && `${v(iSD)} يوم`].filter(Boolean).join(' و ');
    if (svc) hrFile['مدة الخدمة'] = svc;
    const flat: Record<string, any> = { hrFile, hrFileSource: table.fileName, hrFileUpdatedAt: new Date().toISOString() };
    if (v(iHire)) flat.hireDate = v(iHire);
    if (v(iEmpNo)) flat.employeeNumber = v(iEmpNo);
    if (v(iUJN)) flat.unifiedJobNumber = v(iUJN);
    // حقول «استمارة طلب بيانات منتسبي قسم شؤون الموظفين» المقابلة لأعمدة الملف (بنفس مفاتيح الاستمارة)
    const hrForm: Record<string, string> = {};
    const put = (k: string, val: string) => { if (val) hrForm[k] = val; };
    put('fullName4', v(iName));
    const g = v(iGender); put('gender', g ? (/انث|أنث/.test(g) ? 'أنثى' : 'ذكر') : '');
    put('divisionName', v(iDiv));
    put('hireStartDate', v(iHire) || v(iHireYear));
    put('currentGrade', v(iGrade));
    put('currentJobTitle', v(iTitle));
    const pos = v(iPos); const resp = v(iResp);
    put('jobPosition', pos ? `${pos}${resp ? ` / ${resp}` : ''}` : '');
    put('unifiedJobNumber', v(iUJN));
    const out = v(iOut); put('isDeputedOutside', out ? (/تنسيب|منسب/.test(out) ? 'نعم' : 'لا') : '');
    put('appointmentDegree', v(iEdu));
    put('appointmentSpecialization', v(iSpec));
    flat.hrForm = hrForm;
    // قيم أعمدة جدول الملاك بنفس ترتيب الملف: العادية في sheet والحساسة تُفصل للمجموعة المحمية
    const sheet: Record<string, string> = {};
    const sensitiveValues: Record<string, string> = {};
    table.header.forEach((h, i) => {
      const c = columnFromHeader(h);
      if (c.bind) return;
      const val = v(i);
      if (!val) return;
      if (c.sensitive) sensitiveValues[c.key] = val; else sheet[c.key] = val;
    });
    flat.sheet = sheet;
    flat.sensitiveValues = sensitiveValues;
    return flat;
  };
  // المرشحون: كل الملاك بما فيهم المرفوعين سابقاً (إذا ورد اسمهم بالملف يرجعون بنفس سجلهم وحسابهم)
  const pool = roster.filter((s) => s && s.name);
  const active = pool.filter((s) => s.isDeleted !== true);
  const used = new Set<any>();
  const matched: MatchRow[] = [];
  const onlyFile: SpssNewStaff[] = [];
  const compact = (v: any, n: number) => nameKey(String(v ?? '').replace(/عبد\s+/g, 'عبد'), n).replace(/\s/g, '');
  const lev = (a: string, b: string) => {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  };
  /** تقطيع الاسم لأجزاء: «عبد الكريم» و«ابو بكر» جزء واحد، بعد توحيد الهمزات والتاء المربوطة */
  const tokensOf = (v: any): { raw: string; n: string }[] => {
    const words = String(v ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const out: { raw: string; n: string }[] = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const nw = normAr(w);
      if ((nw === 'عبد' || nw === 'ابو' || nw === 'ام') && i + 1 < words.length) {
        out.push({ raw: `${w} ${words[i + 1]}`, n: nw + normAr(words[i + 1]) });
        i += 1;
      } else out.push({ raw: w, n: nw.replace(/^(عبد|ابو)(?=\S{3,})/, '$1') });
    }
    return out;
  };
  const tokEq = (a: string, b: string, tol: number) => a === b || (Math.min(a.length, b.length) >= 3 && lev(a, b) <= tol);
  /** درجة تطابق اسم الملف مع اسم النظام: 0 لا تطابق، وكلما ارتفعت كان أدق */
  const scoreOf = (fileName: string, sys: any): number => {
    const F = tokensOf(fileName); const S = tokensOf(sys.name);
    if (!F.length || !S.length) return 0;
    const k = Math.min(F.length, S.length, 4);
    // 1) نفس الأجزاء حرفياً (الاسم الثلاثي في النظام = بداية الرباعي في الملف)
    if (k >= 2 && F.slice(0, k).every((t, i) => t.n === S[i].n)) return k >= 3 || S.length === 2 ? 100 + k : 60;
    // 2) أسماء ملتصقة أو ناقصة مسافة (رشافاضل ↔ رشا فاضل)
    const cf = compact(fileName, 8); const cs = compact(sys.name, 8);
    const shorter = cs.length < cf.length ? cs : cf;
    if (shorter.length >= 8 && (cf.startsWith(cs) || cs.startsWith(cf))) return 90;
    // 3) خطأ إملائي بسيط بكل جزء (قيس ↔ قبس، غالي ↔ عاتي)
    if (k >= 2 && F.slice(0, k).every((t, i) => tokEq(t.n, S[i].n, i >= 2 ? 2 : 1))) return 70 + k;
    // 4) الاسم الأول والثاني متطابقان فقط (يُقبل لاحقاً إذا كان فريداً من الجهتين)
    if (k >= 2 && F[0].n === S[0].n && F[1].n === S[1].n) return 30;
    return 0;
  };
  const fileNames = table.rows.map((r) => cleanCell(r[iName]));
  const firstTwo = (v: string) => tokensOf(v).slice(0, 2).map((t) => t.n).join(' ');
  const findStaff = (fullName: string, minScore: number) => {
    let best: any = null; let bestScore = 0; let tie = false;
    const scan = (list: any[]) => list.forEach((st) => {
      if (used.has(st)) return;
      const sc = scoreOf(fullName, st);
      if (sc > bestScore) { bestScore = sc; best = st; tie = false; } else if (sc && sc === bestScore) tie = true;
    });
    scan(active);
    if (!best) scan(pool.filter((x) => x.isDeleted === true));
    if (!best || tie || bestScore < minScore) return null;
    if (bestScore === 30) {
      // أول اسمين فقط: يُقبل إذا لم يشاركه أحد بالملف أو بالنظام
      const ft = firstTwo(fullName);
      if (fileNames.filter((n) => n && firstTwo(n) === ft).length !== 1) return null;
      if (pool.filter((x) => !used.has(x) && firstTwo(x.name) === ft).length !== 1) return null;
    }
    return best;
  };
  /** الاسم الجديد: يكمّل اسم النظام بأجزاء الملف الإضافية مع الحفاظ على كتابة النظام للأجزاء المتطابقة،
   *  وإذا اختلف جزء جوهرياً (اسم أب مختلف) يُعتمد اسم الملف الرسمي كاملاً */
  const mergedName = (fileName: string, sysName: string): string => {
    const F = tokensOf(fileName); const S = tokensOf(sysName);
    if (!S.length) return fileName;
    // محاذاة بعدد الحروف (تعالج الأسماء الملتصقة)
    const target = S.map((t) => t.n).join('').length;
    let acc = 0; let j = 0;
    while (j < F.length && acc < target - 1) { acc += F[j].n.length; j += 1; }
    const aligned = F.slice(0, j).map((t) => t.n).join('');
    if (lev(aligned, S.map((t) => t.n).join('')) > Math.max(1, S.length - 1)) {
      // جزء ملتصق بالملف (محمدعبدالله): يُفصل على كتابة النظام ثم يُكمَّل بالباقي
      const cf = compact(fileName, 10); const cs = compact(sysName, 10);
      if (cs.length >= 6 && cf.startsWith(cs) && cf.length > cs.length) {
        let rest = cf.slice(cs.length);
        const tail: string[] = [];
        F.forEach((t) => { const tn = t.n.replace(/\s/g, ''); if (rest.endsWith(tn) && rest.length > tn.length) { tail.unshift(t.raw); rest = rest.slice(0, rest.length - tn.length); } });
        return [String(sysName).replace(/\s+/g, ' ').trim(), rest, ...tail].filter(Boolean).join(' ');
      }
      return fileName.replace(/\s+/g, ' ').trim();
    }
    const extra = F.slice(j).map((t) => t.raw);
    return [String(sysName).replace(/\s+/g, ' ').trim(), ...extra].join(' ').trim();
  };
  // جولتان: المطابقات الأكيدة أولاً لكل الصفوف، ثم التقريبية للصفوف الباقية (حتى لا تأخذ التقريبية اسماً يخص غيرها)
  const rowMatch: (any | null)[] = table.rows.map(() => null);
  table.rows.forEach((r, i) => { const n = cleanCell(r[iName]); if (!n) return; const st = findStaff(n, 90); if (st) { used.add(st); rowMatch[i] = st; } });
  table.rows.forEach((r, i) => { if (rowMatch[i]) return; const n = cleanCell(r[iName]); if (!n) return; const st = findStaff(n, 30); if (st) { used.add(st); rowMatch[i] = st; } });
  const same = (a: string, b: string) => !a || !b || normAr(a).replace(/\s/g, '') === normAr(b).replace(/\s/g, '') ||
    normAr(a).includes(normAr(b)) || normAr(b).includes(normAr(a));
  table.rows.forEach((r, rowIndex) => {
    const name = cleanCell(r[iName]);
    if (!name) return;
    const st = rowMatch[rowIndex];
    const cell = (i: number) => (i >= 0 ? cleanCell(r[i]).replace(/\s+/g, ' ') : '');
    if (!st) {
      const kind = cell(iKind); const division = cell(iDiv);
      onlyFile.push({
        name, kind, division,
        record: {
          name, jobTitle: cell(iTitle), education: cell(iEdu), grade: cell(iGrade),
          employmentType: kindToType(kind) || 'ملاك', department: mapDivision(division) || 'شعبة الإدارة والحاسبة',
          unit: cell(iUnit), position: '', role: 'employee', employmentStatus: 'مستمر', isActive: true,
          ...buildHr(r),
          sheetOrder: rowIndex + 1,
        },
      });
      return;
    }
    const diffs: Diff[] = [];
    // إكمال النواقص فقط من الملف: لا يُستبدل أي حقل مملوء مسبقاً في جدول الملاك ولا يُمسح أي موظف
    const builtHr = buildHr(r);
    const existingSheet = (st.sheet && typeof st.sheet === 'object') ? st.sheet : {};
    const existingHrFile = (st.hrFile && typeof st.hrFile === 'object') ? st.hrFile : {};
    const existingHrForm = (st.hrForm && typeof st.hrForm === 'object') ? st.hrForm : {};
    const isValEmpty = (v: any) => v === undefined || v === null || String(v).trim() === '' || String(v).trim() === '#NULL!';

    const mergedSheet: Record<string, any> = { ...existingSheet };
    Object.entries(builtHr.sheet || {}).forEach(([k, v]) => {
      if (isValEmpty(mergedSheet[k]) && !isValEmpty(v)) mergedSheet[k] = v;
    });
    const mergedHrFile: Record<string, any> = { ...existingHrFile };
    Object.entries(builtHr.hrFile || {}).forEach(([k, v]) => {
      if (isValEmpty(mergedHrFile[k]) && !isValEmpty(v)) mergedHrFile[k] = v;
    });
    const mergedHrForm: Record<string, any> = { ...existingHrForm };
    Object.entries(builtHr.hrForm || {}).forEach(([k, v]) => {
      if (isValEmpty(mergedHrForm[k]) && !isValEmpty(v)) mergedHrForm[k] = v;
    });

    const patch: Record<string, any> = {
      ...builtHr,
      sheet: mergedSheet,
      hrFile: mergedHrFile,
      hrForm: mergedHrForm,
    };
    if (st.isDeleted === true) {
      diffs.push({ field: 'الحالة', file: 'موجود بالملف (يُرجَع للجدول)', system: 'مرفوع من الجدول' });
      patch.isDeleted = false;
      patch.restoredBySheetImport = new Date().toISOString();
    }
    // حماية الشعبة المعتمدة في النظام: لا تُستبدل إلا إذا كانت فارغة
    const fileDiv = mapDivisionStrict(cell(iDiv));
    const currentSysDiv = String(st.department || '').trim();
    if (fileDiv && !currentSysDiv) {
      diffs.push({ field: 'الشعبة', file: fileDiv, system: '—' });
      patch.department = fileDiv;
    }
    // إكمال الحقول الفارغة فقط (النواقص) دون استبدال القيم المملوءة مسبقاً
    const addMissingOnly = (field: string, key: string, i: number, sys: any) => {
      if (i < 0) return;
      const f = cell(i); const sv = String(sys ?? '').trim();
      if (f && isValEmpty(sv)) { diffs.push({ field, file: f, system: '—' }); patch[key] = f; }
    };
    addMissingOnly('العنوان الوظيفي', 'jobTitle', iTitle, st.jobTitle);
    addMissingOnly('التحصيل الدراسي', 'education', iEdu, st.education);
    addMissingOnly('الدرجة الوظيفية', 'grade', iGrade, st.grade);
    // الاسم: يُكمَّل فقط إذا كان الاسم في النظام ناقصاً (أقصر من اسم الملف كالثلاثي إلى الرباعي) ولا يُغيَّر الاسم الكامل
    const sysName = String(st.name || '').trim();
    const cleanFileName = name.replace(/\s+/g, ' ').trim();
    if (!sysName && cleanFileName) {
      diffs.push({ field: 'الاسم', file: cleanFileName, system: '—' });
      patch.name = cleanFileName;
    } else if (tokensOf(cleanFileName).length > tokensOf(sysName).length) {
      const completedName = mergedName(cleanFileName, sysName);
      if (completedName && normAr(completedName) !== normAr(sysName)) {
        diffs.push({ field: 'الاسم', file: completedName, system: sysName });
        patch.name = completedName;
        patch.previousName = sysName;
      }
    }
    const fileType = kindToType(cell(iKind));
    if (fileType && isValEmpty(st.employmentType)) {
      diffs.push({ field: 'نوع التعيين', file: fileType, system: '—' });
      patch.employmentType = fileType;
    }
    matched.push({ name, staff: st, diffs, patch });
  });
  const onlySystem = active.filter((s) => !used.has(s));
  return { matched, onlyFile, onlySystem };
}

export default function SpssImportModal({ onClose, userName, roster = [], onApply }: {
  onClose: () => void; userName: string; roster?: any[];
  // تحديث جدول الملاك من الملف (يمرَّر فقط لمن يملك صلاحية تعديل الملاك)
  onApply?: (changes: { staff: any; patch: Record<string, any> }[], additions: SpssNewStaff[], headers: string[], removals?: any[]) => Promise<SpssApplyResult>;
}) {
  const [table, setTable] = useState<Table | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saved, setSaved] = useState<any[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsub = onSnapshot(query(collection(db, COL), orderBy('createdAt', 'desc')), (s) => {
      setSaved(s.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, () => setSaved([]));
    return () => unsub();
  }, []);

  // يقبل ملفاً أو أكثر (مثلاً: الملاك + العقود) ويدمجها في جدول واحد بعناوين موحدة
  const onFile = async (list: FileList | null | undefined) => {
    const files = Array.from(list || []);
    if (!files.length) return;
    setError(''); setNotice(''); setTable(null);
    setBusy('جاري قراءة الملف...');
    try {
      const parts: { header: string[]; rows: string[][]; name: string; source: 'spss' | 'excel' }[] = [];
      for (const f of files) {
        if (/\.sav$/i.test(f.name)) {
          const t = spssToTable(await readSpssFile(f), true);
          parts.push({ ...t, name: f.name, source: 'spss' });
        } else if (/\.(xlsx|xls|csv)$/i.test(f.name)) {
          parts.push({ ...(await readExcelOrCsv(f)), name: f.name, source: 'excel' });
        } else {
          throw new Error(`«${f.name}»: نوع الملف غير مدعوم — المدعوم: Excel أو CSV أو .sav`);
        }
      }
      const header: string[] = [];
      parts.forEach((p) => p.header.forEach((h) => { if (!header.includes(h)) header.push(h); }));
      const rows: string[][] = [];
      parts.forEach((p) => p.rows.forEach((r) => {
        rows.push(header.map((h) => {
          const i = p.header.indexOf(h);
          const v = i >= 0 ? String(r[i] ?? '') : '';
          return v.trim() === '#NULL!' ? '' : v; // #NULL! = قيمة فارغة في SPSS
        }));
      }));
      setTable({ header, rows, fileName: parts.map((p) => p.name).join(' + '), source: parts.some((p) => p.source === 'spss') ? 'spss' : 'excel' });
    } catch (e: any) {
      setError(e?.message || 'تعذرت قراءة الملف');
    } finally {
      setBusy('');
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const saveTemp = async () => {
    if (!table) return;
    setBusy('جاري الحفظ في النظام...'); setError('');
    try {
      const id = `imp_${Date.now()}`;
      const chunks = Math.ceil(table.rows.length / CHUNK_ROWS) || 1;
      for (let c = 0; c < chunks; c++) {
        const part = table.rows.slice(c * CHUNK_ROWS, (c + 1) * CHUNK_ROWS);
        await setDoc(doc(db, COL, id, 'chunks', String(c).padStart(3, '0')), { index: c, rows: JSON.stringify(part) });
      }
      await setDoc(doc(db, COL, id), {
        fileName: table.fileName, source: table.source,
        header: table.header, rowCount: table.rows.length, chunks,
        createdBy: userName || '', createdByUid: auth.currentUser?.uid || '', createdAt: serverTimestamp(),
      });
      setNotice('تم الحفظ مؤقتاً في النظام — يمكن تنزيله الآن من أي حاسبة من هذه النافذة. احذفه بعد التنزيل.');
    } catch (e: any) {
      setError(e?.code === 'permission-denied' ? 'لا تملك صلاحية الحفظ المؤقت — اطلب الصلاحية من مدير النظام.' : (e?.message || 'تعذر الحفظ'));
    } finally { setBusy(''); }
  };

  const loadSaved = async (item: any) => {
    const snap = await getDocs(collection(db, COL, item.id, 'chunks'));
    const rows: string[][] = [];
    snap.docs.sort((a, b) => (a.data().index ?? 0) - (b.data().index ?? 0)).forEach((d) => {
      try { rows.push(...JSON.parse(d.data().rows || '[]')); } catch { /* */ }
    });
    return { header: item.header || [], rows };
  };

  const downloadSaved = async (item: any) => {
    setBusy('جاري التنزيل...'); setError('');
    try { await downloadXlsx(await loadSaved(item), item.fileName || 'بيانات'); }
    catch (e: any) { setError(e?.code === 'permission-denied' ? 'لا تملك صلاحية تنزيل هذا الملف.' : (e?.message || 'تعذر التنزيل')); }
    finally { setBusy(''); }
  };

  const deleteSaved = async (item: any) => {
    if (!window.confirm(`حذف «${item.fileName}» من النظام نهائياً؟`)) return;
    setBusy('جاري الحذف...');
    try {
      const snap = await getDocs(collection(db, COL, item.id, 'chunks'));
      const b = writeBatch(db);
      snap.docs.forEach((d) => b.delete(d.ref));
      await b.commit();
      await deleteDoc(doc(db, COL, item.id));
    } catch (e: any) { setError(e?.message || 'تعذر الحذف'); }
    finally { setBusy(''); }
  };

  const preview = useMemo(() => table?.rows.slice(0, 25) || [], [table]);
  const comparison = useMemo(() => (table && roster.length ? buildComparison(table, roster) : null), [table, roster]);
  const [compareTab, setCompareTab] = useState<'diff' | 'file' | 'system'>('diff');
  const [applied, setApplied] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const applyToRoster = async (confirmed = false) => {
    if (!comparison || !onApply) return;
    if (!confirmed) { setConfirmOpen(true); return; }
    setConfirmOpen(false);
    // تحديث النواقص فقط: إكمال الحقول الفارغة + إضافة الأسماء الجديدة غير الموجودة، دون مسح أو حذف أي موظف موجود بالنظام
    const changes = comparison.matched.map((m) => {
      const patch: Record<string, any> = { ...m.patch };
      if (!patch.name) delete patch.previousName;
      return { staff: m.staff, patch };
    });
    const additions = comparison.onlyFile;
    const removals: any[] = [];
    const total = changes.length + additions.length;
    setBusy('جاري إكمال النواقص في جدول الملاك...'); setError(''); setNotice('');
    try {
      const res = await onApply(changes, additions, table?.header || [], removals);
      if (res.failed > 0) {
        setError(`تم حفظ ${res.saved} سجل، وتعذر حفظ ${res.failed}. ${(res as any).reason || 'تحقق من الاتصال والصلاحية ثم أعد المحاولة.'}`);
      } else {
        setApplied(true);
        setNotice(`تم تحديث النواقص من الملف بنجاح دون مسح أو حذف أي موظف: (${changes.length} تم إكمال نواقصهم، ${additions.length} اسم جديد، وبقاء كافة الأسماء الأخرى كما هي).`);
      }
    } catch (e: any) {
      setError(e?.code === 'permission-denied' ? 'لا تملك صلاحية تعديل جدول الملاك.' : (e?.message || 'تعذر التحديث'));
    } finally { setBusy(''); }
  };

  const exportComparison = async () => {
    if (!comparison) return;
    const header = ['الحالة', 'الاسم', 'الحقل', 'في الملف', 'في النظام'];
    const rows: string[][] = [];
    comparison.matched.forEach((m) => {
      if (m.diffs.length === 0) rows.push(['مطابق', m.name, '', '', '']);
      m.diffs.forEach((d) => rows.push(['اختلاف', m.name, d.field, d.file, d.system]));
    });
    comparison.onlyFile.forEach((x) => rows.push(['في الملف فقط', x.name, 'صفة الموظف / الشعبة', `${x.kind} ${x.division}`.trim(), '—']));
    comparison.onlySystem.forEach((s) => rows.push(['في النظام فقط', s.name, 'العنوان الوظيفي', '—', s.jobTitle || '']));
    await downloadXlsx({ header, rows }, `مطابقة_${table?.fileName || 'الملاك'}`);
  };
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  if (!mounted) return null;

  // تُعرض النافذة على مستوى الصفحة كاملة (لا داخل الجدول) حتى لا تُقص أو تختفي خلف القائمة الجانبية
  return createPortal(
    <div dir="rtl" className="fixed inset-0 z-[10050] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3" onClick={onClose}>
      {confirmOpen && comparison && (() => {
        const renames = comparison.matched.filter((m) => m.patch.name);
        const typeCh = comparison.matched.filter((m) => m.diffs.some((d) => d.field === 'نوع التعيين'));
        const divCh = comparison.matched.filter((m) => m.diffs.some((d) => d.field === 'الشعبة'));
        const restored = comparison.matched.filter((m) => m.patch.isDeleted === false);
        const unusual = renames.filter((m) => {
          const a = normAr(m.staff.name).split(' ').slice(0, 2).join(' '); const b = normAr(m.patch.name).split(' ').slice(0, 2).join(' ');
          const sysParts = normAr(m.staff.name).replace(/عبد /g, 'عبد').split(' ');
          const newParts = normAr(m.patch.name).replace(/عبد /g, 'عبد').split(' ');
          return a !== b || sysParts.some((p, i) => newParts[i] !== p);
        });
        const Box = ({ title, items, tone }: { title: string; items: string[]; tone: string }) => items.length ? (
          <div className={`rounded-2xl border p-3 ${tone}`}>
            <div className="text-xs font-black mb-1.5">{title} ({items.length})</div>
            <div className="max-h-32 overflow-y-auto text-[12px] font-bold leading-6 space-y-0.5">{items.map((t, i) => <div key={i}>{t}</div>)}</div>
          </div>
        ) : null;
        return (
          <div className="fixed inset-0 z-[10060] bg-black/50 flex items-center justify-center p-3" onClick={(e) => { e.stopPropagation(); setConfirmOpen(false); }}>
            <div onClick={(e) => e.stopPropagation()} className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#0c1a13] border border-slate-200 dark:border-white/10 shadow-2xl p-5 space-y-3">
              <div className="text-lg font-black text-slate-900 dark:text-white">مراجعة إكمال النواقص من الملف (بدون حذف أو مسح)</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                {[['إكمال نواقص', comparison.matched.length, 'text-emerald-600'], ['اسم جديد يُضاف', comparison.onlyFile.length, 'text-indigo-600'], ['تبقى كما هي (لا تُحذف)', comparison.onlySystem.length, 'text-slate-600 dark:text-slate-300'], ['إكمال اسم ناقص', renames.length, 'text-amber-600']].map(([l, n, c]) => (
                  <div key={String(l)} className="rounded-2xl bg-slate-50 dark:bg-white/5 p-3"><div className={`text-2xl font-black ${c}`}>{n as number}</div><div className="text-[11px] font-black text-slate-500">{l}</div></div>
                ))}
              </div>
              <Box title="⚠️ أسماء تختلف بأكثر من إكمال (راجعها)" tone="border-rose-300 bg-rose-50 dark:bg-rose-900/20 text-rose-800 dark:text-rose-200" items={unusual.map((m) => `${m.staff.name} ← ${m.patch.name}`)} />
              <Box title="أسماء جديدة تُضاف (غير موجودة بالنظام)" tone="border-indigo-300 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-800 dark:text-indigo-200" items={comparison.onlyFile.map((x) => `${x.name}${x.kind ? ` (${x.kind})` : ''}`)} />
              <Box title="يرجع للجدول (كان مرفوعاً)" tone="border-emerald-300 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-200" items={restored.map((m) => m.name)} />
              <Box title="إكمال الشعبة الفارغة" tone="border-amber-300 bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-200" items={divCh.map((m) => `${m.name}: ${m.diffs.find((d) => d.field === 'الشعبة')?.system} ← ${m.diffs.find((d) => d.field === 'الشعبة')?.file}`)} />
              <Box title="إكمال نوع التعيين" tone="border-amber-300 bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-200" items={typeCh.map((m) => `${m.name}: ${m.diffs.find((d) => d.field === 'نوع التعيين')?.system} ← ${m.diffs.find((d) => d.field === 'نوع التعيين')?.file}`)} />
              <Box title="إكمال الاسم الثلاثي إلى الرباعي واللقب" tone="border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200" items={renames.filter((m) => !unusual.includes(m)).map((m) => `${m.staff.name} ← ${m.patch.name}`)} />
              <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">يتم تحديث الحقول الناقصة وإضافة الأسماء الجديدة فقط — لن يتم مسح أو حذف أي موظف أو أي بيانات مملوءة مسبقاً في جدول الملاك.</p>
              <div className="flex justify-end gap-2 pt-1">
                <button onClick={() => setConfirmOpen(false)} className="h-10 px-5 rounded-xl border border-slate-200 dark:border-white/10 text-sm font-black">رجوع</button>
                <button onClick={() => applyToRoster(true)} className="h-10 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black">تأكيد التحديث</button>
              </div>
            </div>
          </div>
        );
      })()}
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-6xl max-h-[92vh] overflow-hidden rounded-3xl bg-white dark:bg-[#0b1a12] border border-slate-200 dark:border-white/10 shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/10 text-indigo-600 dark:text-indigo-300 flex items-center justify-center"><Database className="w-5 h-5" /></div>
            <div>
              <div className="font-black text-slate-900 dark:text-white">رفع ملف الملاك والعقود</div>
              <div className="text-xs font-bold text-slate-500">يُقرأ الملف داخل المتصفح (بلا فلاش) وتُضاف بياناته لجدول الملاك فقط</div>
            </div>
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center" aria-label="إغلاق"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4 overflow-auto">
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileRef} type="file" multiple accept=".sav,.xlsx,.xls,.csv" className="hidden" onChange={(e) => onFile(e.target.files)} />
            <button onClick={() => fileRef.current?.click()} disabled={!!busy} className="h-11 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-black flex items-center gap-2 disabled:opacity-60">
              <Upload className="w-4 h-4" /> اختيار ملف أو أكثر (.sav / Excel)
            </button>
            {table && (
              <>
                <button onClick={() => downloadXlsx(table, table.fileName)} disabled={!!busy} className="h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black flex items-center gap-2 disabled:opacity-60">
                  <Download className="w-4 h-4" /> تحميل كملف Excel
                </button>

              </>
            )}
            {busy && <span className="text-sm font-bold text-slate-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> {busy}</span>}
          </div>

          {error && <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 p-3 text-sm font-black text-rose-700 dark:text-rose-300">{error}</div>}
          {notice && <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-800 p-3 text-sm font-black text-emerald-700 dark:text-emerald-300">{notice}</div>}

          {table && (
            <div className="space-y-2">
              <div className="text-sm font-black text-slate-700 dark:text-slate-200">
                {table.fileName} — {table.header.length} حقل، {table.rows.length} سجل
                <span className="text-xs font-bold text-slate-400"> (معاينة أول {preview.length} سجل)</span>
              </div>
              <div className="overflow-auto rounded-xl border border-slate-200 dark:border-white/10 max-h-[45vh]">
                <table data-no-filter="true" className="min-w-full text-xs">
                  <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800">
                    <tr>
                      <th className="p-2 font-black text-slate-500">#</th>
                      {table.header.map((h, i) => <th key={i} className="p-2 font-black whitespace-nowrap text-slate-800 dark:text-slate-100">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map((r, i) => (
                      <tr key={i} className="border-t border-slate-100 dark:border-white/5">
                        <td className="p-2 text-slate-400 font-bold">{i + 1}</td>
                        {r.map((c, j) => <td key={j} className="p-2 whitespace-nowrap text-slate-700 dark:text-slate-200 max-w-[260px] truncate" title={c}>{c}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {comparison && (
            <div className="space-y-2 rounded-2xl border border-indigo-200 dark:border-indigo-900 p-3 bg-indigo-50/40 dark:bg-indigo-950/20">
              <div className="flex flex-wrap items-center gap-2 justify-between">
                <div className="text-sm font-black text-slate-800 dark:text-slate-100">مطابقة مع جدول الملاك في النظام</div>
                <div className="flex flex-wrap gap-2">
                  {onApply && !applied && (
                    <button onClick={() => applyToRoster(false)} disabled={!!busy} className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-60"><RefreshCw className="w-3.5 h-3.5" /> تحديث النواقص من الملف (بدون حذف)</button>
                  )}
                  <button onClick={exportComparison} className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5"><Download className="w-3.5 h-3.5" /> تنزيل تقرير المطابقة</button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {([
                  ['diff', `مطابَقون (${comparison.matched.length}) — باختلافات: ${comparison.matched.filter((m) => m.diffs.length).length}`],
                  ['file', `في الملف وغير موجودين بالنظام (${comparison.onlyFile.length})`],
                  ['system', `في النظام وغير موجودين بالملف (${comparison.onlySystem.length})`],
                ] as const).map(([k, label]) => (
                  <button key={k} onClick={() => setCompareTab(k)} className={`h-9 px-3 rounded-lg text-xs font-black ${compareTab === k ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10'}`}>{label}</button>
                ))}
              </div>
              <div className="overflow-auto max-h-[35vh] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-transparent">
                <table data-no-filter="true" className="min-w-full text-xs">
                  <tbody>
                    {compareTab === 'diff' && comparison.matched.filter((m) => m.diffs.length).flatMap((m) => m.diffs.map((d, i) => (
                      <tr key={m.name + d.field} className="border-t border-slate-100 dark:border-white/5">
                        <td className="p-2 font-black text-slate-800 dark:text-slate-100 whitespace-nowrap">{i === 0 ? m.name : ''}</td>
                        <td className="p-2 font-bold text-slate-500 whitespace-nowrap">{d.field}</td>
                        <td className="p-2 text-emerald-700 dark:text-emerald-300 font-bold">الملف: {d.file}</td>
                        <td className="p-2 text-amber-700 dark:text-amber-300 font-bold">النظام: {d.system}</td>
                      </tr>
                    )))}
                    {compareTab === 'diff' && comparison.matched.every((m) => !m.diffs.length) && (
                      <tr><td className="p-3 font-bold text-slate-500">لا توجد اختلافات في العنوان الوظيفي والتحصيل والدرجة.</td></tr>
                    )}
                    {compareTab === 'file' && comparison.onlyFile.map((x) => (
                      <tr key={x.name} className="border-t border-slate-100 dark:border-white/5">
                        <td className="p-2 font-black text-slate-800 dark:text-slate-100">{x.name}</td>
                        <td className="p-2 font-bold text-slate-500">{x.kind}</td>
                        <td className="p-2 font-bold text-slate-500">{x.division}{x.record.department && x.record.department !== x.division ? ` ← ${x.record.department}` : ''}</td>
                      </tr>
                    ))}
                    {compareTab === 'system' && comparison.onlySystem.map((s: any) => (
                      <tr key={s.id || s.name} className="border-t border-slate-100 dark:border-white/5">
                        <td className="p-2 font-black text-slate-800 dark:text-slate-100">{s.name}</td>
                        <td className="p-2 font-bold text-slate-500">{s.jobTitle || ''}</td>
                        <td className="p-2 font-bold text-slate-500">{s.unit || s.department || ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="text-[11px] font-bold text-slate-500">المطابقة بالاسم الرباعي (أو الثلاثي). التحديث يعدّل الموجودين ويضيف غير الموجودين، ولا يحذف أحداً. ارفع ملفي الملاك والعقود معاً حتى تكتمل المطابقة.</div>
            </div>
          )}

          <div className={`space-y-2 ${saved.length ? '' : 'hidden'}`}>
            <div className="text-sm font-black text-slate-700 dark:text-slate-200 flex items-center gap-2"><FileSpreadsheet className="w-4 h-4" /> ملفات محفوظة مؤقتاً سابقاً (احذفها بعد إضافة البيانات للجدول)</div>
            {saved.length === 0 ? null : (
              <div className="divide-y divide-slate-100 dark:divide-white/5 rounded-xl border border-slate-200 dark:border-white/10">
                {saved.map((it) => (
                  <div key={it.id} className="flex flex-wrap items-center gap-2 p-3">
                    <div className="flex-1 min-w-[200px]">
                      <div className="text-sm font-black text-slate-800 dark:text-slate-100">{it.fileName}</div>
                      <div className="text-xs font-bold text-slate-500">{it.rowCount} سجل · {(it.header || []).length} حقل · {it.createdBy || '—'}</div>
                    </div>
                    <button onClick={() => downloadSaved(it)} disabled={!!busy} className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-60"><Download className="w-3.5 h-3.5" /> تنزيل Excel</button>
                    <button onClick={() => deleteSaved(it)} disabled={!!busy} className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-60"><Trash2 className="w-3.5 h-3.5" /> حذف</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  , document.body);
}
