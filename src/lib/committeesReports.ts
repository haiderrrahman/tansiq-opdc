import type * as ExcelJS from 'exceljs';
import type * as XLSX from 'xlsx';
import { loadDocx, loadExcelJS, loadXLSX, saveAs } from '@/lib/lazyLibs';
import type JSZip from 'jszip';
import type {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  ImageRun,
  WidthType,
  AlignmentType,
  BorderStyle,
  PageOrientation,
  VerticalAlign,
} from 'docx';
import { OPDC_LOGO_BASE64, OPDC_LOGO_DATA_URL } from './opdcLogoBase64';
import { rtlExcelJsWorkbook, rtlDocxBlob } from '@/lib/exportRtl';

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
  originalSeq?: number | string;
  sheetName?: string;
  category?: string;
  categoryLabel?: string;
  name?: string;
  adminOrderNumberAndDate?: string;
  adminOrderNumber?: string;
  adminOrderDate?: string;
  orderNumber?: string;
  orderDate?: string;
  monthSection?: string;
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
  notes?: string;
  orderIssued?: string;
  workplace?: string;
  dataEntryName?: string;
  createdByName?: string;
  createdBy?: string;
  updatedByName?: string;
  subCases?: CommitteeSubCase[];
  followupList?: string[];
  responseList?: string[];
  permanentKey?: string;
  permanentTitle?: string;
  isTemporary?: boolean;
  [key: string]: any;
}

export interface PermCommitteeDefinition {
  key: string;
  priority: number;
  sheetName: string;
  title: string;
  pattern?: RegExp;
}

export const PERM_COMMITTEE_DEFINITIONS: PermCommitteeDefinition[] = [
  { key: 'perm_hq_1', priority: 1, sheetName: 'دائمية اولى', title: 'دائمية أولى (مقر الشركة)', pattern: /(?:دائمية|الدائمية).*?(?:اولى|أولى|الاولى|الأولى)|(?:اولى|أولى|الاولى|الأولى).*?(?:دائمية|الدائمية)/i },
  { key: 'perm_hq_2', priority: 2, sheetName: 'دائمية ثانية', title: 'دائمية ثانية (مقر الشركة)', pattern: /(?:دائمية|الدائمية).*?(?:ثاني[ةه]|الثاني[ةه])|(?:ثاني[ةه]|الثاني[ةه]).*?(?:دائمية|الدائمية)/i },
  { key: 'perm_hq_3', priority: 3, sheetName: 'دائمية ثالثة', title: 'دائمية ثالثة (مقر الشركة)', pattern: /(?:دائمية|الدائمية).*?(?:ثالث[ةه]|الثالث[ةه])|(?:ثالث[ةه]|الثالث[ةه]).*?(?:دائمية|الدائمية)/i },
  { key: 'perm_shortage_other', priority: 4, sheetName: 'نقوصات عدا', title: 'ثانية نقوصات عدا فرع البصرة', pattern: /نقوصات.*?عدا|عدا.*?البصر[ةه]/i },
  { key: 'perm_shortage_basra', priority: 5, sheetName: 'نقوصات البصرة', title: 'أولى نقوصات فرع البصرة', pattern: /نقوصات.*?البصر[ةه]|البصر[ةه].*?نقوصات/i },
  { key: 'perm_shortage_gov', priority: 6, sheetName: 'نقوصات حكومية', title: 'ثالثة نقوصات محطات حكومية', pattern: /نقوصات.*?حكومي|محطات.*?حكومي/i },
  { key: 'perm_shortage_elec', priority: 7, sheetName: 'نقوصات كهرباء', title: 'رابعة نقوصات محطات كهربائية', pattern: /نقوصات.*?كهربا|محطات.*?الكهربا/i },
  { key: 'perm_nazaha_1', priority: 8, sheetName: 'اولى نزاهة', title: 'أولى نزاهة', pattern: /(?:نزاه[ةه].*?(?:اولى|أولى|الاولى|الأولى|\b1\b))|(?:(?:اولى|أولى|الاولى|الأولى)\s+نزاه[ةه])/i },
  { key: 'perm_nazaha_2', priority: 9, sheetName: 'ثانية نزاهة', title: 'ثانية نزاهة', pattern: /(?:نزاه[ةه].*?(?:ثاني[ةه]|الثاني[ةه]|\b2\b))|(?:(?:ثاني[ةه]|الثاني[ةه])\s+نزاه[ةه])/i },
  { key: 'perm_nazaha_3', priority: 10, sheetName: 'ثالثة نزاهة', title: 'ثالثة نزاهة', pattern: /(?:نزاه[ةه].*?(?:ثالث[ةه]|الثالث[ةه]|\b3\b))|(?:(?:ثالث[ةه]|الثالث[ةه])\s+نزاه[ةه])/i },
  { key: 'perm_nazaha_4', priority: 11, sheetName: 'رابعة نزاهة', title: 'رابعة نزاهة', pattern: /(?:نزاه[ةه].*?(?:رابع[ةه]|الرابع[ةه]|\b4\b))|(?:(?:رابع[ةه]|الرابع[ةه])\s+نزاه[ةه])/i },
  { key: 'perm_nazaha_5', priority: 12, sheetName: 'خامسة نزاهة', title: 'خامسة نزاهة', pattern: /(?:نزاه[ةه].*?(?:خامس[ةه]|الخامس[ةه]|\b5\b))|(?:(?:خامس[ةه]|الخامس[ةه])\s+نزاه[ةه])/i },
  { key: 'perm_nazaha_6', priority: 13, sheetName: 'سادسة نزاهة', title: 'سادسة نزاهة', pattern: /(?:نزاه[ةه].*?(?:سادس[ةه]|السادس[ةه]|\b6\b))|(?:(?:سادس[ةه]|السادس[ةه])\s+نزاه[ةه])/i },
  { key: 'perm_transport', priority: 14, sheetName: 'دائمية نقل', title: 'دائمية في هيأة النقل', pattern: /هيأة\s*النقل|هياة\s*النقل|دائمية.*?النقل/i },
  { key: 'perm_gprs', priority: 15, sheetName: 'GPRS', title: 'GPRS', pattern: /GPRS|جي\s*بي\s*ار\s*اس|التعقب/i },
  { key: 'perm_baghdad', priority: 16, sheetName: 'مركزية بغداد', title: 'مركزية هيأة توزيع بغداد', pattern: /مركزية.*?بغداد|توزيع\s*بغداد/i },
];

/**
 * تحديد المفتاح المعياري الدائم (Canonical Permanent Key) للجنة وقضاياها بدقة مطلقة
 * يمنع نهائياً تداخل القضايا أو انتقالها للجنة أخرى عند تعديل الاسم أو بيانات رئيس اللجنة
 */
/* ─────────── فصل لجان الفروع عن لجان مقر الشركة ───────────
 * اللجان الـ16 المعرّفة أعلاه هي لجان مقر الشركة/بغداد. قضية أدخلها موظف فرع (مثل فرع واسط)
 * لا يجوز أن تُنسب لها لمجرد تشابه الاسم ("الدائمية الأولى")، بل تذهب للجنة الفرع المقابلة:
 *   perm_br_<الفرع>__<مفتاح اللجنة>   مثل: perm_br_فرع_واسط__perm_hq_1  ← «دائمية أولى — فرع واسط»
 */
const HQ_DEF_KEYS = new Set(PERM_COMMITTEE_DEFINITIONS.map((d) => d.key));

/** هل الجهة هي مقر الشركة/بغداد (أو غير محددة)؟ */
export function isHqEntity(entity: any): boolean {
  const e = String(entity ?? '').trim();
  if (!e || e === '-' || e === 'غير محدد') return true;
  return /مقر|الشركة|بغداد|اللجان المشتركة|المركزي/.test(e);
}

const branchSlug = (entity: string) => String(entity).trim().replace(/[\s/\\.]+/g, '_').replace(/_+/g, '_');

export function makeBranchPermKey(entity: string, baseKey: string): string {
  return `perm_br_${branchSlug(entity)}__${baseKey}`;
}

export function parseBranchPermKey(key: string): { entity: string; baseKey: string } | null {
  const m = /^perm_br_(.+?)__((?:perm_|custom_).+)$/.exec(String(key || ''));
  return m ? { entity: m[1].replace(/_/g, ' '), baseKey: m[2] } : null;
}

/* فروع المحافظات والهيئات التوزيعية الإقليمية (خارج مقر الشركة في بغداد) */
const PROVINCE_RE = /(البصر[ةه]|ميسان|ذي\s*قار|واسط|بابل|الديواني[ةه]|كربلاء|النجف|المثنى|ال[اأ]نبار|نينوى|صلاح\s*الدين|كركوك|ديالى)/;
const REGIONAL_RE = /توزيع\s*(?:ال)?(?:جنوب|فرات|شمال|غربي)/;

/**
 * هل الجهة فرع محافظة أو هيأة توزيع إقليمية فعلاً؟
 * هيئات المقر وأقسامه (الهيأة القانونية، هيأة النقل، هيأة توزيع بغداد...) ليست فروعاً.
 */
export function isRealBranchEntity(entity: any): boolean {
  const e = String(entity ?? '').replace(/_/g, ' ').trim();
  if (!e || e === '-' || e === 'غير محدد') return false;
  if (/عدا/.test(e)) return false;
  if (/مقر|بغداد/.test(e) && !PROVINCE_RE.test(e)) return false;
  return PROVINCE_RE.test(e) || REGIONAL_RE.test(e);
}

/**
 * جهة القضية التي تُفصل بها لجنة الفرع: فقط القضايا التي أدخلها موظف فرع/جهة محصور بجهته.
 * سابقاً كان مكان العمل يُعتمد أيضاً، ومكان العمل صار يُستخرج من جهة رئيس اللجنة (مثل الهيأة القانونية)،
 * فكانت قضايا لجان المقر تنتقل إلى «لجان» جديدة مكررة وتختفي من لجنتها عند أي تعديل أو استيراد.
 */
const BRANCH_IN_TEXT_RE = /فرع\s+(?:البصر[ةه]|ميسان|ذي\s*قار|واسط|بابل|الديواني[ةه]|كربلاء(?:\s*المقدس[ةه])?|النجف(?:\s*ال[اأ]شرف)?|المثنى|ال[اأ]نبار|نينوى|صلاح\s*الدين|كركوك|ديالى)/;

/** جهة واحدة فقط: إذا سُجّلت عدة جهات (حساب يغطي أكثر من فرع) تُختار جهة رئيس اللجنة، وإلا أول فرع */
function singleBranchOf(raw: string, c: any): string {
  const parts = String(raw || '').split(/[,،;\n]+|\s+و(?=\s*فرع)/).map((x) => x.trim()).filter(isRealBranchEntity);
  if (parts.length <= 1) return parts[0] || '';
  try {
    const head = detectEntityFromHeadLineOnly(extractHeadMemberLine(c?.headAndMembers || c?._members || c?.headName || ''));
    const hit = head && parts.find((p) => p.includes(head.replace(/^فرع\s+/, '').split(' ')[0]));
    if (hit) return hit;
    // ثم الفرع المذكور بموضوع القضية (للاختيار بين جهات المُدخِل فقط)
    const subj = [c?.subject, c?.caseSubject, c?.title, c?.description, c?.notes].map((x: any) => String(x || '')).join(' ');
    const bySubj = parts.find((p) => { const k = p.replace(/^فرع\s+/, '').split(' ')[0]; return k && subj.includes(k); });
    if (bySubj) return bySubj;
  } catch { /* */ }
  return parts[0];
}

export function caseBranchOwner(c: any): string {
  if (!c) return '';
  if (c.enteredByRestrictedEntity === true) {
    const owner = singleBranchOf(String(c.enteredByEntity || c.ownerEntity || c.workplace || '').trim(), c);
    if (owner) return owner;
  }
  // إذا كان رئيس اللجنة (أو مقر عمل اللجنة الصريح) يتبع مقر الشركة أو هيأة/قسماً مركزياً غير فرعي،
  // فلا يجوز نسب القضية لفرع توزيعي لمجرد ورود اسم الفرع في نص الموضوع أو العنوان
  try {
    const headEnt = detectEntityFromHeadLineOnly(
      extractHeadMemberLine(c.headAndMembers || c._members || c.headName || '')
    );
    if (headEnt && !isRealBranchEntity(headEnt)) return '';
    const wpRaw = String(c.workplace || '').trim();
    if (!headEnt && wpRaw && wpRaw !== '-' && wpRaw !== 'غير محدد' && !isRealBranchEntity(wpRaw)) {
      return '';
    }
  } catch { /* */ }
  // لجنة اسمها الصريح يحدد فرعاً (مثل «الدائمية الأولى فرع واسط») لا تُدمج مع لجنة مقر الشركة بنفس الاسم
  // نستثني نص موضوع القضية الطويل (مثل «التحقيق بموضوع ... التابعة لفرع نينوى») حتى لا تُنسب قضايا المقر للفروع
  const shortName = String(c.name || '').trim();
  const isCommitteeTitleName =
    Boolean(shortName) &&
    shortName.length <= 65 &&
    !/^(?:التحقيق|موضوع|شكوى|قضية|إحالة|احالة|كتاب)\b/.test(shortName);
  const title = [c.permanentTitle, c.committeeName, isCommitteeTitleName ? shortName : '']
    .map((x) => String(x || ''))
    .join(' ');
  if (title && !/عدا/.test(title)) {
    const m = title.match(BRANCH_IN_TEXT_RE);
    if (m && isRealBranchEntity(m[0])) return m[0].replace(/\s+/g, ' ').trim();
  }
  return '';
}

/** يحوّل مفتاح لجنة مقر الشركة إلى لجنة الفرع المقابلة إذا كانت القضية تخص فرعاً */
function scopeToBranch(c: any, key: string | undefined): string | undefined {
  if (!key || !HQ_DEF_KEYS.has(key)) return key;
  const owner = caseBranchOwner(c);
  if (!owner) return key;
  // لجنة نقوصات البصرة هي أصلاً لجنة فرع البصرة
  if (key === 'perm_shortage_basra' && /البصر[ةه]/.test(owner)) return key;
  return makeBranchPermKey(owner, key);
}

/**
 * مفتاح لجنة فرع لا يخص فرعاً حقيقياً (أُنشئ خطأً من جهة رئيس اللجنة) يعود للجنة المقر الأصلية.
 * ومفتاح لجنة فرع لقضية لم يُدخلها موظف ذلك الفرع ورئيس لجنتها من مقر الشركة يعود كذلك للجنة المقر.
 */
export function normalizePermanentKey(key: string | undefined, c?: any): string | undefined {
  if (!key) return key;
  const br = parseBranchPermKey(key);
  if (!br) return key;
  if (!isRealBranchEntity(br.entity)) return br.baseKey;
  // إذا لم يُدخل القضية موظف فرع مقيد وكان رئيس اللجنة من مقر الشركة/هيأة مركزية، نعيدها للجنة المقر الأصلية
  if (c && c.enteredByRestrictedEntity !== true) {
    try {
      const headEnt = detectEntityFromHeadLineOnly(
        extractHeadMemberLine(c.headAndMembers || c._members || c.headName || '')
      );
      if (headEnt && !isRealBranchEntity(headEnt)) return br.baseKey;
    } catch { /* */ }
  }
  // مفتاح قديم حُفظ بجهة مركّبة (مثل «فرع كربلاء المقدسة، فرع المثنى») كان يُظهر القضية بفلتر الفرعين: يُصحَّح لفرع واحد
  const provinceHits = (br.entity.match(new RegExp(PROVINCE_RE.source, 'g')) || []).length;
  if (provinceHits > 1) {
    const one = (c && caseBranchOwner(c)) || singleBranchOf(br.entity.replace(/_/g, ' '), c);
    return one ? makeBranchPermKey(one, br.baseKey) : br.baseKey;
  }
  if (c && !caseBranchOwner(c) && !(c.isManuallyTransferred === true || c._manuallyAssignedPermKey)) return br.baseKey;
  return key;
}

export function resolveCanonicalPermanentKey(c: any): string | undefined {
  if (!c) return undefined;
  // الالتزام التام باختيار المستخدم الصريح للجنة الدائمية — لا يجوز نقله أو إعادة تصنيفه تلقائياً إلا عند التعديل اليدوي من المستخدم
  if (c.isManuallyTransferred === true || c._manuallyAssignedPermKey === true) {
    const lockedKey = String(c.permanentKey || '').trim();
    if (lockedKey) return normalizePermanentKey(lockedKey, c) || lockedKey;
  }
  const k = normalizePermanentKey(resolveCanonicalPermanentKeyRaw(c), c);
  if (!k) return k;
  // إذا كان لدى القضية مفتاح دائم صريح ومعتمد (مثل perm_nazaha_6) نلتزم به ولا نحوّله للجنة أخرى
  const explicitKey = String(c.permanentKey || '').trim();
  if (explicitKey && (PERM_COMMITTEE_DEFINITIONS.some((d) => d.key === explicitKey) || explicitKey.startsWith('custom_') || explicitKey.startsWith('perm_') || explicitKey.startsWith('br_'))) {
    return normalizePermanentKey(explicitKey, c) || explicitKey;
  }
  if (SEED_ID_RE.test(String(c.seedId || c.id || ''))) return k;
  return scopeToBranch(c, k);
}

/** معرّف البذرة الأصلي فقط (مثل comm_perm_perm_nazaha_3_12) — مثبّت من البداية والنهاية حتى لا يُقرأ معرف عشوائي خطأً */
const SEED_ID_RE = /^comm_perm_(perm_[a-zA-Z0-9_]+?)__?(\d+)$/;

function resolveCanonicalPermanentKeyRaw(c: any): string | undefined {
  if (!c) return undefined;
  // استبعاد اللجان المؤقتة
  if (c.isTemporary === true) return undefined;

  // إذا تم نقل القضية يدوياً من قِبل المستخدم عبر نافذة التعديل
  if (c.isManuallyTransferred === true && c.permanentKey) {
    const manualKey = String(c.permanentKey).trim();
    if (manualKey && manualKey !== 'true' && manualKey !== 'false') return manualKey;
  }
  if (c._manuallyAssignedPermKey) {
    const rawManual = typeof c._manuallyAssignedPermKey === 'string'
      ? c._manuallyAssignedPermKey.trim()
      : String(c.permanentKey || '').trim();
    if (rawManual && rawManual !== 'true' && rawManual !== 'false') return rawManual;
  }

  // 1. المفتاح الدائم الأصيل المعتمد المسجل صراحةً في بيانات القضية (أولوية قصوى لمنع تداخل القضايا بين اللجان الدائمية)
  if (c.permanentKey && typeof c.permanentKey === 'string') {
    const rawKey = c.permanentKey.trim();
    if (
      PERM_COMMITTEE_DEFINITIONS.some((d) => d.key === rawKey) ||
      rawKey.startsWith('custom_') ||
      rawKey.startsWith('perm_') ||
      rawKey.startsWith('br_')
    ) {
      return rawKey;
    }
  }

  // 2. فحص المعرف الأصلي للبذرة مثل comm_perm_perm_nazaha_3_1 فقط إذا لم يكن هناك مفتاح صريح
  const idStr = String(c.seedId || c.id || '');
  const idMatch = idStr.match(SEED_ID_RE);
  if (idMatch && idMatch[1]) {
    return idMatch[1];
  }

  // 3. فحص اسم الشيت الأصلي الدائم
  const sheetStr = String(c.sheetName || '').trim();
  if (sheetStr && sheetStr !== 'ورقة1' && !sheetStr.includes('الاوامر') && !sheetStr.includes('الأوامر')) {
    const defBySheet = PERM_COMMITTEE_DEFINITIONS.find(
      (d) => d.sheetName.trim() === sheetStr || d.key === sheetStr
    );
    if (defBySheet) return defBySheet.key;
  }

  // 4. فحص اسم اللجنة الأصلي المباشر (دون استخدام permanentTitle القابل للتعديل لمنع تداخل القضايا)
  const nameStr = String(c.name || '').trim();
  if (nameStr) {
    if (/نزاه[ةه]|النزاه[ةه]/.test(nameStr)) {
      if (/(?:ثالث[ةه]|الثالث[ةه]|\b3\b)/.test(nameStr)) return 'perm_nazaha_3';
      if (/(?:ثاني[ةه]|الثاني[ةه]|\b2\b)/.test(nameStr)) return 'perm_nazaha_2';
      if (/(?:اولى|أولى|الاولى|الأولى|\b1\b)/.test(nameStr)) return 'perm_nazaha_1';
      if (/(?:رابع[ةه]|الرابع[ةه]|\b4\b)/.test(nameStr)) return 'perm_nazaha_4';
      if (/(?:خامس[ةه]|الخامس[ةه]|\b5\b)/.test(nameStr)) return 'perm_nazaha_5';
      if (/(?:سادس[ةه]|السادس[ةه]|\b6\b)/.test(nameStr)) return 'perm_nazaha_6';
    }
    if (/دائمية|الدائمية/.test(nameStr)) {
      if (/(?:ثالث[ةه]|الثالث[ةه])/.test(nameStr)) return 'perm_hq_3';
      if (/(?:ثاني[ةه]|الثاني[ةه])/.test(nameStr)) return 'perm_hq_2';
      if (/(?:اولى|أولى|الاولى|الأولى)/.test(nameStr)) return 'perm_hq_1';
      if (/نقل|النقل/.test(nameStr)) return 'perm_transport';
    }
    if (/نقوصات.*?عدا|عدا.*?البصر[ةه]/.test(nameStr)) return 'perm_shortage_other';
    if (/نقوصات.*?البصر[ةه]|البصر[ةه].*?نقوصات/.test(nameStr)) return 'perm_shortage_basra';
    if (/نقوصات.*?حكومي|محطات.*?حكومي/.test(nameStr)) return 'perm_shortage_gov';
    if (/نقوصات.*?كهربا|محطات.*?الكهربا/.test(nameStr)) return 'perm_shortage_elec';
    if (/GPRS|جي\s*بي\s*ار\s*اس|التعقب/i.test(nameStr)) return 'perm_gprs';
    if (/مركزية.*?بغداد|توزيع\s*بغداد/.test(nameStr) && !/(?:اولى|أولى|الاولى|الأولى|ثاني[ةه]|الثاني[ةه]|ثالث[ةه]|الثالث[ةه]|رابع[ةه]|الرابع[ةه]|خامس[ةه]|الخامس[ةه]|سادس[ةه]|السادس[ةه]|\b[1-6]\b)/.test(nameStr)) return 'perm_baghdad';
  }

  return undefined;
}

export function getCanonicalPermanentTitle(key: string): string | undefined {
  const br = parseBranchPermKey(key);
  if (br) {
    const base = PERM_COMMITTEE_DEFINITIONS.find((d) => d.key === br.baseKey);
    const baseTitle = (base?.title || 'لجنة دائمية').replace(/\s*\(مقر الشركة\)\s*/g, '').trim();
    return `${baseTitle} — ${br.entity}`;
  }
  const def = PERM_COMMITTEE_DEFINITIONS.find((d) => d.key === key);
  return def ? def.title : undefined;
}

export function getCanonicalPermanentSheet(key: string): string | undefined {
  if (parseBranchPermKey(key)) return getCanonicalPermanentTitle(key);
  const def = PERM_COMMITTEE_DEFINITIONS.find((d) => d.key === key);
  return def ? def.sheetName : undefined;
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
 * تحليل تاريخ الأمر الإداري بمرونة لكافة التنسيقات (D/M/YYYY, D/M/YY, YYYY-MM-DD, الأرقام العربية/الهندية)
 */
export function parseCommitteeOrderDate(dateStr?: string | null): Date | null {
  if (!dateStr) return null;
  const normalized = String(dateStr)
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString())
    .trim();

  // Pattern D/M/YYYY or D/M/YY or D-M-YYYY
  const slashMatch = normalized.match(/(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})/);
  if (slashMatch) {
    let day = parseInt(slashMatch[1], 10);
    let month = parseInt(slashMatch[2], 10) - 1;
    let year = parseInt(slashMatch[3], 10);
    if (year < 100) year += 2000;
    if (month >= 0 && month < 12 && day >= 1 && day <= 31) {
      return new Date(year, month, day);
    }
  }

  // Pattern YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = normalized.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (ymdMatch) {
    let year = parseInt(ymdMatch[1], 10);
    let month = parseInt(ymdMatch[2], 10) - 1;
    let day = parseInt(ymdMatch[3], 10);
    if (month >= 0 && month < 12 && day >= 1 && day <= 31) {
      return new Date(year, month, day);
    }
  }

  const d = new Date(normalized);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * استخراج رقم وتاريخ كتاب الإحالة للقضايا المحالة ضمن اللجان التحقيقية
 */
export function extractReferralInfo(c: any): { num: string; date: string } {
  if (!c) return { num: '-', date: '' };
  if (c.referralNumber && String(c.referralNumber).trim() !== '-' && String(c.referralNumber).trim() !== '') {
    return { num: String(c.referralNumber).trim(), date: String(c.referralDate || '').trim() };
  }
  if (c.caseNumber && String(c.caseNumber).trim() !== '-' && String(c.caseNumber).trim() !== '') {
    return { num: String(c.caseNumber).trim(), date: String(c.caseDate || '').trim() };
  }
  const text = `${c.subject || ''} ${c.notes || ''} ${c.followupInquiries || ''}`;
  const m = text.match(/(?:كتاب\s*(?:الاحالة|الإحالة|احالة|إحالة)|الاحالة\s*المرقم|احالة\s*المرقم|مذكرة\s*الادارية|مذكرة)\s*[:\s]*([0-9\/\-\.]+)(?:\s*(?:في|بتاريخ)\s*([0-9\/\-\.]+))?/i);
  if (m) {
    return { num: m[1].trim(), date: (m[2] || '').trim() };
  }
  const ordNo = String(c.adminOrderNumber || c.orderNumber || '').trim();
  const ordDt = String(c.adminOrderDate || c.orderDate || '').trim();
  return { num: ordNo || '-', date: ordDt || '' };
}

/**
 * التحقق مما إذا كانت اللجنة التحقيقية المؤقتة قد تجاوزت شهرين (60 يوماً) دون إنجاز
 */
export function isTemporaryCommitteeDelayed(c: any): boolean {
  if (!c) return false;
  // استبعاد اللجان الدائمية
  if (c.isPermanent === true || c.category === 'permanent' || c.permanentKey) return false;
  const sheetStr = String(c.sheetName || c.sheetTab || '').trim();
  if (sheetStr && sheetStr !== 'ورقة1' && !sheetStr.includes('الاوامر') && !sheetStr.includes('الأوامر')) {
    const isPermSheet = PERM_COMMITTEE_DEFINITIONS.some(
      (def) => def.sheetName.trim() === sheetStr || def.key === sheetStr
    );
    if (isPermSheet) return false;
  }
  const typeStr = String(c.type || '').trim();
  if (typeStr === 'دائمية' || typeStr.includes('دائمي')) return false;
  const nameStr = String(c.name || '').trim();
  if (nameStr.includes('دائمية') || nameStr.includes('الدائمية') || nameStr.includes('دائميه') || nameStr.includes('الدائميه')) return false;

  // التحقق من الحالات المنجزة أو الملغاة
  const s = String(c.status || c.statusRaw || '').trim();
  if (s.includes('منجز') || s.includes('مكتمل') || s.includes('منجزة') || s.includes('ملغاة') || s.includes('ملغاه') || s.includes('ملغي')) {
    return false;
  }
  const notes = String(c.notes || '').trim();
  const recs = String(c.legalRecommendations || '').trim();
  const app = String(c.dgApproval || '').trim();
  const rep = String(c.headResponse || '').trim();
  const full = `${s} ${notes} ${recs} ${app} ${rep}`;
  if (
    recs.includes('تم رفع التوصيات') ||
    recs.includes('رفع التوصيات') ||
    app.includes('مصادقة') ||
    rep.includes('تم انجاز المهمة') ||
    full.includes('ملغاة') ||
    full.includes('انتفاء الحاجة')
  ) {
    return false;
  }

  // فحص تاريخ الأمر
  const dtStr = c.orderDate || c.adminOrderDate || c.formationDate;
  const dateObj = parseCommitteeOrderDate(dtStr);
  if (!dateObj) return false;

  const now = new Date();
  const diffDays = (now.getTime() - dateObj.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays > 60; // أكثر من شهرين (60 يوماً)
}

/**
 * استخراج جهة العمل أو الهيأة أو الفرع الخاصة باللجنة
 */
export function resolveCommitteeWorkplace(c: Partial<CommitteeItem> | null | undefined): string {
  if (!c) return 'مقر الشركة واللجان المشتركة';
  if ((c as any).enteredByRestrictedEntity === true && (c as any).enteredByEntity) {
    return String((c as any).enteredByEntity).trim();
  }
  const members = (c as any)._members || (c.headAndMembers ? [c.headAndMembers] : []);
  const headText = extractHeadMemberLine(members);
  const headEntity = detectEntityFromHeadLineOnly(headText);
  if (headEntity) return headEntity;

  const wp = String(c.workplace || '').trim();
  if (
    wp &&
    wp !== 'تم رفع التوصيات' &&
    !wp.includes('رفع التوصيات') &&
    wp !== 'منجز' &&
    wp !== 'منجزة' &&
    wp !== 'قيد التحقيق' &&
    wp !== 'مستمر' &&
    wp !== '-' &&
    wp !== 'غير محدد'
  ) {
    return wp;
  }
  const detected = detectCommitteeEntity(members, c.subject);
  if (detected) return detected;
  const dept = String(c.department || '').trim();
  if (dept && dept !== '-' && dept !== 'غير محدد') return dept;
  if (c.permanentTitle && c.permanentTitle !== '-') return c.permanentTitle;
  return 'مقر الشركة واللجان المشتركة';
}

/**
 * توحيد اسم الجهة للتجميع المنظم في جداول إكسل معزولة
 */
export function normalizeEntityGroupingKey(entityName: string): string {
  let clean = String(entityName || '').trim();
  if (!clean || clean === '-' || clean === 'غير محدد' || clean.includes('كافة الفروع') || clean.includes('مقر الشركة')) {
    return 'مقر الشركة واللجان المركزية';
  }
  clean = clean.replace(/^(قسم التنسيق والمتابعة المركزي\s*[-–]\s*)/, '');
  if (clean.includes('القانونية')) return 'هيأة الشؤون القانونية';
  if (clean.includes('المالية')) return 'الهيأة المالية';
  if (clean.includes('التفتيش')) return 'هيأة التفتيش';
  if (clean.includes('التجهيز')) return 'هيأة التجهيز';
  if (clean.includes('الهندسية')) return 'الهيأة الهندسية';
  if (clean.includes('النقل')) return 'هيأة النقل';
  if (clean.includes('توزيع بغداد')) return 'هيأة توزيع بغداد';
  if (clean.includes('الدراسات')) return 'هيأة الدراسات والتخطيط والمتابعة';
  if (clean.includes('المواد')) return 'هيأة المواد';
  if (clean.includes('الرقابة') || clean.includes('التدقيق')) return 'قسم الرقابة والتدقيق الداخلي';
  if (clean.includes('التنسيق')) return 'قسم التنسيق والمتابعة المركزي';
  if (clean.includes('النزاهة') || clean.includes('النزاهه')) return 'مقر الشركة / هيأة النزاهة';
  if (clean.includes('gprs') || clean.includes('GPRS') || clean.includes('تعقب')) return 'شعبة تعقب المركبات GPRS';
  if (clean.includes('محطات حكومي') || clean.includes('محطات كهربا')) return 'محطات حكومية وكهربائية';

  // استبعاد عبارات "عدا فرع البصرة" أو النقوصات المركزية من الانضمام لفرع البصرة
  if (clean.includes('عدا') && clean.includes('البصر')) {
    return 'مقر الشركة واللجان المركزية';
  }

  const branches = [
    'نينوى', 'كركوك', 'البصرة', 'ذي قار', 'ميسان', 'واسط', 'النجف', 'كربلاء', 'بابل',
    'الديوانية', 'المثنى', 'الانبار', 'الأنبار', 'صلاح الدين', 'ديالى'
  ];
  for (const b of branches) {
    if (clean.includes(b)) {
      if (b.includes('النجف')) return 'فرع النجف الأشرف';
      if (b.includes('كربلاء')) return 'فرع كربلاء المقدسة';
      if (b.includes('الأنبار') || b.includes('الانبار')) return 'فرع الأنبار';
      return `فرع ${b}`;
    }
  }
  return clean;
}

/**
 * دالة مساعدة موحدة لتصدير لجان الإكسل مرتبة ومعزولة في جداول مستقلة حسب الجهات التابعة
 * (الهيأة القانونية، الهيأة المالية، الفروع الخارجية، إلخ) بحيث تنعزل كل جهة بجدول لجانها الخاص
 */
/**
 * إزالة التكرارات من قائمة اللجان قبل التصدير إلى Excel مع الاحتفاظ بالسجل الأكمل بيانات
 */
export function dedupeCommitteesForExport(items: CommitteeItem[]): CommitteeItem[] {
  if (!Array.isArray(items) || items.length <= 1) return Array.isArray(items) ? items : [];
  const normAr = (v: any) =>
    String(v || '')
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/[ىي]/g, 'ي')
      .replace(/[\s\-_/\\,،.]+/g, ' ')
      .trim()
      .toLowerCase();
  const coreDigits = (v: any) => {
    const s = normAr(v);
    if (!s) return '';
    const parts = s.split(' ').filter((p) => /^\d+$/.test(p));
    return parts.length > 0 ? parts[parts.length - 1].replace(/^0+(?=\d)/, '') : s.replace(/\D+/g, '').replace(/^0+(?=\d)/, '');
  };
  const richness = (c: CommitteeItem) => {
    let score = 0;
    if (c.id && !String(c.id).startsWith('seed_')) score += 5;
    if (c.followupInquiries) score += 3;
    if (c.headResponse) score += 3;
    if (c.legalRecommendations) score += 2;
    if (c.dgApproval) score += 2;
    if (c.orderIssued) score += 2;
    if (c.notes) score += 1;
    if (c.dataEntryName || c.createdByName) score += 1;
    if (c.headAndMembers) score += 1;
    return score;
  };

  const byId = new Map<string, CommitteeItem>();
  const byContent = new Map<string, number>();
  const result: CommitteeItem[] = [];

  for (const c of items) {
    if (!c) continue;
    const idKey = String(c.id || '').trim();
    const seedKey = String((c as any).seedId || '').trim();
    if (idKey && byId.has(idKey)) continue;
    if (seedKey && byId.has(`seed:${seedKey}`)) continue;

    const refInfo = extractReferralInfo(c);
    const isPerm = Boolean(c.isPermanent || c.permanentKey);
    const ord = coreDigits(isPerm && refInfo.num && refInfo.num !== '-' ? refInfo.num : (c.orderNumber || c.adminOrderNumber || ''));
    const subj = normAr(c.subject || c.name || '').slice(0, 90);
    const permK = normAr(c.permanentKey || c.sheetName || '');
    const wp = normAr(c.workplace || '');
    const contentKey = isPerm
      ? `P|${permK}|${ord}|${subj}`
      : `T|${ord}|${subj}|${wp}`;

    if ((ord || subj) && byContent.has(contentKey)) {
      const existingIdx = byContent.get(contentKey)!;
      if (richness(c) > richness(result[existingIdx])) {
        result[existingIdx] = c;
      }
      if (idKey) byId.set(idKey, c);
      if (seedKey) byId.set(`seed:${seedKey}`, c);
      continue;
    }

    const idx = result.length;
    result.push(c);
    if (idKey) byId.set(idKey, c);
    if (seedKey) byId.set(`seed:${seedKey}`, c);
    if (ord || subj) byContent.set(contentKey, idx);
  }
  return result;
}

export function populateCommitteeWorksheetGroupedByEntity(
  worksheet: ExcelJS.Worksheet,
  titleText: string,
  subTitleText: string,
  rawItems: CommitteeItem[]
) {
  const items = dedupeCommitteesForExport(rawItems);
  worksheet.views = [{ rightToLeft: true }];
  worksheet.properties.defaultRowHeight = 25;

  const isPermSheet =
    titleText.includes('دائمية') ||
    subTitleText.includes('دائمية') ||
    items.some((c) => c.isPermanent || c.permanentKey);

  const columnsDef = [
    { header: 'ت', key: 'seq', width: 8 },
    { header: 'اسم اللجنة', key: 'name', width: 34 },
    { header: isPermSheet ? 'كتاب الإحالة' : 'رقم الأمر', key: 'orderNumber', width: 16 },
    { header: isPermSheet ? 'تاريخ كتاب الإحالة' : 'تاريخ الأمر', key: 'orderDate', width: 16 },
    { header: 'أسماء رئيس وأعضاء اللجنة', key: 'headAndMembers', width: 40 },
    { header: isPermSheet ? 'موضوع القضية ومحور التحقيق' : 'الموضوع ورقم كتاب الإحالة', key: 'subject', width: 46 },
    { header: 'إجراءاتنا', key: 'followupInquiries', width: 28 },
    { header: 'إجابات رؤساء اللجان', key: 'headResponse', width: 28 },
    { header: 'حالة اللجنة', key: 'status', width: 18 },
    { header: 'رفع التوصيات إلى الهيأة القانونية', key: 'legalRecommendations', width: 28 },
    { header: 'المصادقة', key: 'dgApproval', width: 22 },
    { header: 'صدر الأمر الإداري بالتوصيات', key: 'orderIssued', width: 26 },
    { header: 'ملاحظات', key: 'notes', width: 26 },
    { header: 'اسم الهيأة أو الفرع', key: 'workplace', width: 26 },
    { header: 'اسم المدخل', key: 'dataEntryName', width: 22 },
  ];

  worksheet.columns = columnsDef;

  // السطر 1: الترويسة الرسمية العليا للشركة
  worksheet.mergeCells('A1:O1');
  const tCell = worksheet.getCell('A1');
  tCell.value = 'وزارة النفط - شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي - شعبة المتابعة اللوجستية';
  tCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  tCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  tCell.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(1).height = 32;

  // السطر 2: عنوان الموقف وبيانات التقرير
  worksheet.mergeCells('A2:O2');
  const sCell = worksheet.getCell('A2');
  sCell.value = `${titleText} - ${subTitleText} (إجمالي ${items.length} لجنة وقضية مسجلة)`;
  sCell.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FF0284C7' } };
  sCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F9FF' } };
  sCell.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(2).height = 26;

  // تجميع اللجان حسب الجهة التابعة (الهيئات والأفرع)
  const entityGroupsMap = new Map<string, CommitteeItem[]>();

  items.forEach((c) => {
    const rawEntity = resolveCommitteeWorkplace(c);
    const entityKey = normalizeEntityGroupingKey(rawEntity);
    if (!entityGroupsMap.has(entityKey)) {
      entityGroupsMap.set(entityKey, []);
    }
    entityGroupsMap.get(entityKey)!.push(c);
  });

  // ترتيب الجهات: الهيئات المركزية أولاً ثم الفروع ثم التشكيلات الأخرى، مع مراعاة الأكثر لجاناً
  const sortedEntities = Array.from(entityGroupsMap.keys()).sort((a, b) => {
    const isAHq = a.includes('القانونية') || a.includes('المالية') || a.includes('التفتيش') || a.includes('التنسيق');
    const isBHq = b.includes('القانونية') || b.includes('المالية') || b.includes('التفتيش') || b.includes('التنسيق');
    if (isAHq && !isBHq) return -1;
    if (!isAHq && isBHq) return 1;

    const countA = entityGroupsMap.get(a)?.length || 0;
    const countB = entityGroupsMap.get(b)?.length || 0;
    if (countB !== countA) return countB - countA;
    return a.localeCompare(b, 'ar');
  });

  let currentRowIdx = 4;

  if (items.length === 0) {
    worksheet.mergeCells(`A${currentRowIdx}:O${currentRowIdx}`);
    const emptyCell = worksheet.getCell(`A${currentRowIdx}`);
    emptyCell.value = 'لا توجد لجان أو قضايا مسجلة مطابقة للشروط المحددة';
    emptyCell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FF64748B' } };
    emptyCell.alignment = { vertical: 'middle', horizontal: 'center' };
    worksheet.getRow(currentRowIdx).height = 30;
    return;
  }

  let grandTotalDone = 0;
  let grandTotalInProgress = 0;
  let grandTotalDelayed = 0;

  // طباعة كل جهة بجدولها الخاص المنعزل تماماً
  sortedEntities.forEach((entityName) => {
    const groupItems = entityGroupsMap.get(entityName) || [];
    if (groupItems.length === 0) return;

    let doneCount = 0;
    let inProgressCount = 0;
    let delayedCount = 0;

    groupItems.forEach((c) => {
      const s = normalizeCommitteeStatus(c.status || c.statusRaw, c.legalRecommendations, c.notes, c.headResponse, c);
      if (s === 'منجز') doneCount++;
      else if (s === 'متأخر') delayedCount++;
      else inProgressCount++;
    });

    grandTotalDone += doneCount;
    grandTotalInProgress += inProgressCount;
    grandTotalDelayed += delayedCount;

    const compPct = groupItems.length ? Math.round((doneCount / groupItems.length) * 100) : 0;

    // 1. شريط ترويسة الجهة المعزولة (Entity Section Banner)
    worksheet.mergeCells(`A${currentRowIdx}:O${currentRowIdx}`);
    const bannerCell = worksheet.getCell(`A${currentRowIdx}`);
    bannerCell.value = `🏢 【 ${entityName} 】 — جدول اللجان والتحقيقات الخاص بالجهة (إجمالي: ${groupItems.length} لجنة | منجز: ${doneCount} [${compPct}%] | مستمر: ${inProgressCount} | متأخر: ${delayedCount})`;
    bannerCell.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
    bannerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } }; // Royal Blue
    bannerCell.alignment = { vertical: 'middle', horizontal: 'center' };
    worksheet.getRow(currentRowIdx).height = 30;
    currentRowIdx++;

    // 2. سطر رؤوس الأعمدة لجدول هذه الجهة
    const headerRow = worksheet.getRow(currentRowIdx);
    headerRow.height = 30;
    columnsDef.forEach((col, cIdx) => {
      const cell = headerRow.getCell(cIdx + 1);
      cell.value = col.header;
      cell.font = { name: 'Arial', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } }; // Slate-800
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF94A3B8' } },
        left: { style: 'thin', color: { argb: 'FF94A3B8' } },
        bottom: { style: 'medium', color: { argb: 'FF64748B' } },
        right: { style: 'thin', color: { argb: 'FF94A3B8' } },
      };
    });
    currentRowIdx++;

    // 3. صفوف لجان هذه الجهة
    groupItems.forEach((c, itemIdx) => {
      const row = worksheet.getRow(currentRowIdx);
      row.height = 25;

      const orderNo = safeText(c.orderNumber || (c.adminOrderNumberAndDate && c.adminOrderNumberAndDate.includes('في') ? c.adminOrderNumberAndDate.split('في')[0].trim() : (c.adminOrderNumber || c.adminOrderNumberAndDate || '')));
      const orderDt = safeText(c.orderDate || (c.adminOrderNumberAndDate && c.adminOrderNumberAndDate.includes('في') ? c.adminOrderNumberAndDate.split('في')[1].trim() : (c.adminOrderDate || '')));
      const membersText = safeText(c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : ''));
      const permDefTitle = c.permanentKey ? PERM_COMMITTEE_DEFINITIONS.find((d) => d.key === c.permanentKey)?.title : '';
      const commName = safeText(c.name || c.permanentTitle || c.title || permDefTitle || c.subject || '');
      const subjectText = safeText(c.subject || c.name || c.issues || '');
      const statusText = safeText(c.status || c.statusRaw || 'مستمر');

      const isPermItem = Boolean(c.isPermanent || c.permanentKey || (c.sheetName && c.sheetName !== 'ورقة1' && !c.sheetName.includes('الاوامر')));
      const refInfo = extractReferralInfo(c);
      const displayOrderNo = (isPermItem || isPermSheet) && refInfo.num && refInfo.num !== '-' ? refInfo.num : orderNo;
      const displayOrderDt = (isPermItem || isPermSheet) && refInfo.date ? refInfo.date : orderDt;

      row.getCell(1).value = itemIdx + 1; // تسلسل ضمن جدول الجهة
      row.getCell(2).value = commName;
      row.getCell(3).value = displayOrderNo;
      row.getCell(4).value = displayOrderDt;
      row.getCell(5).value = membersText;
      row.getCell(6).value = subjectText;
      row.getCell(7).value = safeText(c.followupInquiries || '');
      row.getCell(8).value = safeText(c.headResponse || '');
      row.getCell(9).value = statusText;
      row.getCell(10).value = safeText(c.legalRecommendations || '');
      row.getCell(11).value = safeText(c.dgApproval || '');
      row.getCell(12).value = safeText(c.orderIssued || '');
      row.getCell(13).value = safeText(c.notes || c.delayReasons || '');
      row.getCell(14).value = safeText(c.workplace || entityName);
      row.getCell(15).value = safeText(c.dataEntryName || c.createdByName || c.createdBy || '');

      const isEven = itemIdx % 2 === 0;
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

      for (let cIdx = 1; cIdx <= 15; cIdx++) {
        const cell = row.getCell(cIdx);
        cell.font = { name: 'Arial', size: 10, bold: cIdx === 1 || cIdx === 9 };
        cell.alignment = {
          vertical: 'middle',
          horizontal: [1, 3, 4, 9, 11, 12].includes(cIdx) ? 'center' : 'right',
          wrapText: true,
        };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        };
        if (cIdx === 9) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: statusBg } };
          cell.font = { name: 'Arial', size: 10.5, bold: true, color: { argb: statusFg } };
        } else {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
        }
      }

      currentRowIdx++;

      // تصدير القضايا الفرعية المشتقة إن وجدت
      const subCases = Array.isArray(c.subCases) ? c.subCases : [];
      if (subCases.length > 0) {
        subCases.forEach((sc, scIdx) => {
          const subRow = worksheet.getRow(currentRowIdx);
          subRow.height = 24;
          subRow.getCell(1).value = `${itemIdx + 1}.${scIdx + 1}`;
          subRow.getCell(2).value = `  ↳ قضية فرعية: ${safeText(sc.subject || sc.caseNumber || 'قضية فرعية')}`;
          subRow.getCell(3).value = safeText(sc.caseNumber || displayOrderNo);
          subRow.getCell(4).value = safeText(sc.caseDate || displayOrderDt);
          subRow.getCell(5).value = safeText(sc.headAndMembers || membersText);
          subRow.getCell(6).value = safeText(sc.subject || '');
          subRow.getCell(7).value = safeText(sc.followup || '');
          subRow.getCell(8).value = safeText(sc.response || '');
          subRow.getCell(9).value = safeText(sc.status || 'مستمر');
          subRow.getCell(10).value = safeText(sc.legalRecommendations || '');
          subRow.getCell(11).value = safeText(sc.dgApproval || '');
          subRow.getCell(12).value = '';
          subRow.getCell(13).value = safeText(sc.notes || '');
          subRow.getCell(14).value = safeText(sc.entity || c.workplace || entityName);
          subRow.getCell(15).value = '';

          for (let i = 1; i <= 15; i++) {
            const scCell = subRow.getCell(i);
            scCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
            scCell.font = { name: 'Arial', size: 9, italic: true };
            scCell.alignment = {
              vertical: 'middle',
              horizontal: [1, 3, 4, 9, 11, 12].includes(i) ? 'center' : 'right',
              wrapText: true,
            };
            scCell.border = {
              top: { style: 'hair', color: { argb: 'FFCBD5E1' } },
              left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
              bottom: { style: 'hair', color: { argb: 'FFCBD5E1' } },
              right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            };
          }
          currentRowIdx++;
        });
      }
    });

    // 4. صف الملخص الختامي لجدول الجهة
    worksheet.mergeCells(`A${currentRowIdx}:H${currentRowIdx}`);
    worksheet.mergeCells(`I${currentRowIdx}:O${currentRowIdx}`);

    const sumLeft = worksheet.getCell(`A${currentRowIdx}`);
    sumLeft.value = `ملخص 【 ${entityName} 】: إجمالي ${groupItems.length} لجنة وقضية`;
    sumLeft.font = { name: 'Arial', size: 10.5, bold: true, color: { argb: 'FF0369A1' } };
    sumLeft.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
    sumLeft.alignment = { vertical: 'middle', horizontal: 'center' };

    const sumRight = worksheet.getCell(`I${currentRowIdx}`);
    sumRight.value = `نسبة الإنجاز: ${compPct}% (منجز: ${doneCount} | قيد الإجراء: ${inProgressCount} | متأخر: ${delayedCount})`;
    sumRight.font = { name: 'Arial', size: 10.5, bold: true, color: { argb: 'FF0369A1' } };
    sumRight.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0F2FE' } };
    sumRight.alignment = { vertical: 'middle', horizontal: 'center' };

    for (let cIdx = 1; cIdx <= 15; cIdx++) {
      worksheet.getRow(currentRowIdx).getCell(cIdx).border = {
        top: { style: 'thin', color: { argb: 'FFBAE6FD' } },
        bottom: { style: 'medium', color: { argb: 'FF0284C7' } },
      };
    }
    worksheet.getRow(currentRowIdx).height = 26;
    currentRowIdx++;

    // 5. صف فارغ كفاصل بصري مريح بين الجداول
    worksheet.getRow(currentRowIdx).height = 14;
    currentRowIdx++;
  });

  // الإجمالي العام الشامل لكافة الجهات
  if (sortedEntities.length > 1) {
    worksheet.mergeCells(`A${currentRowIdx}:H${currentRowIdx}`);
    worksheet.mergeCells(`I${currentRowIdx}:O${currentRowIdx}`);

    const grandLeft = worksheet.getCell(`A${currentRowIdx}`);
    grandLeft.value = `الإجمالي العام لكافة الجهات (${sortedEntities.length} جهة): ${items.length} لجنة وقضية مسجلة`;
    grandLeft.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    grandLeft.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF064E3B' } };
    grandLeft.alignment = { vertical: 'middle', horizontal: 'center' };

    const grandTotalPct = items.length ? Math.round((grandTotalDone / items.length) * 100) : 0;
    const grandRight = worksheet.getCell(`I${currentRowIdx}`);
    grandRight.value = `إجمالي منجز: ${grandTotalDone} (${grandTotalPct}%) | إجمالي مستمر: ${grandTotalInProgress} | إجمالي متأخر: ${grandTotalDelayed}`;
    grandRight.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    grandRight.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF064E3B' } };
    grandRight.alignment = { vertical: 'middle', horizontal: 'center' };

    worksheet.getRow(currentRowIdx).height = 30;
  }
}

/**
 * 1. تقرير اللجان الشامل - تصدير إكسل لكافة الأعمدة الـ 15 المعتمدة معزولة ومرتبة حسب الجهات
 */
export async function exportComprehensiveCommitteesXlsx(committees: CommitteeItem[], titleSuffix: string = '') {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('موقف اللجان حسب الجهات', {
    views: [{ rightToLeft: true }],
    properties: { defaultRowHeight: 25 },
  });

  const mainTitle = `جدول متابعة أعمال وقضايا اللجان التحقيقية والإدارية المعتمد لعام 2026 ${titleSuffix ? `(${titleSuffix})` : ''}`;
  populateCommitteeWorksheetGroupedByEntity(worksheet, mainTitle, 'مرتب ومعزول في جداول مستقلة لكل جهة وهيأة وفرع', committees);

  rtlExcelJsWorkbook(workbook);

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const cleanSuffix = titleSuffix ? `_${titleSuffix.replace(/\s+/g, '_')}` : '';
  const filename = `موقف_اللجان_حسب_الجهات${cleanSuffix}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  saveAs(blob, filename);
}

/**
 * دالة مساعدة موحدة لملء وتنسيق شيت إكسل رسمي باللجان والقضايا
 */
export function populateCommitteeWorksheet(
  worksheet: ExcelJS.Worksheet,
  titleText: string,
  subTitleText: string,
  rawItems: CommitteeItem[],
  includeSubCases: boolean = false
) {
  const items = dedupeCommitteesForExport(rawItems);
  worksheet.views = [{ rightToLeft: true, state: 'frozen', ySplit: 3 }];
  worksheet.properties.defaultRowHeight = 25;

  const isPermSheet =
    titleText.includes('دائمية') ||
    subTitleText.includes('دائمية') ||
    (items.length > 0 && items.every((c) => Boolean(c.isPermanent || c.permanentKey)));

  const columnsDef = [
    { header: 'ت', key: 'seq', width: 8 },
    { header: 'اسم اللجنة', key: 'name', width: 34 },
    { header: isPermSheet ? 'كتاب الإحالة' : 'رقم الامر', key: 'orderNumber', width: 16 },
    { header: isPermSheet ? 'تاريخ كتاب الإحالة' : 'تاريخ الامر', key: 'orderDate', width: 16 },
    { header: 'اسماء رئيس واعضاء اللجنة', key: 'headAndMembers', width: 40 },
    { header: isPermSheet ? 'موضوع القضية ومحور التحقيق' : 'الموضوع ورقم كتاب الاحالة', key: 'subject', width: 48 },
    { header: 'اجراءاتنا', key: 'followupInquiries', width: 28 },
    { header: 'اجابات رؤوساء اللجان', key: 'headResponse', width: 28 },
    { header: 'حالة اللجنة', key: 'status', width: 18 },
    { header: 'رفع التوصيات الى الهيأة القانونية', key: 'legalRecommendations', width: 28 },
    { header: 'المصادقة', key: 'dgApproval', width: 22 },
    { header: 'صدر الامر الاداري بالتوصيات', key: 'orderIssued', width: 26 },
    { header: 'ملاحظات', key: 'notes', width: 26 },
    { header: 'اسم الهيأة او الفرع', key: 'workplace', width: 24 },
    { header: 'اسم المدخل', key: 'dataEntryName', width: 22 },
  ];

  // تعيين عروض الأعمدة فقط دون كتابة ترويسة تلقائية مكررة في السطر 1
  columnsDef.forEach((col, i) => {
    worksheet.getColumn(i + 1).width = col.width;
  });

  // Row 1: Main Title
  worksheet.mergeCells('A1:O1');
  const tCell = worksheet.getCell('A1');
  tCell.value = 'وزارة النفط - شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي - شعبة المتابعة اللوجستية';
  tCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  tCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  tCell.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(1).height = 32;

  // Row 2: Subtitle
  worksheet.mergeCells('A2:O2');
  const sCell = worksheet.getCell('A2');
  sCell.value = `${titleText} - ${subTitleText} (إجمالي ${items.length} سجل/قضية)`;
  sCell.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FF0284C7' } };
  sCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F9FF' } };
  sCell.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(2).height = 26;

  // Row 3: Headers
  const hRow = worksheet.getRow(3);
  hRow.height = 34;
  columnsDef.forEach((col, idx) => {
    const cell = hRow.getCell(idx + 1);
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
  worksheet.autoFilter = 'A3:O3';

  // Populate data (صف واحد مطابق تماماً لكل صف في جدول الواجهة)
  let currentRow = 4;
  items.forEach((c, idx) => {
    const row = worksheet.getRow(currentRow++);
    const orderNo = safeText(c.orderNumber || (c.adminOrderNumberAndDate && c.adminOrderNumberAndDate.includes('في') ? c.adminOrderNumberAndDate.split('في')[0].trim() : (c.adminOrderNumber || c.adminOrderNumberAndDate || '')));
    const orderDt = safeText(c.orderDate || (c.adminOrderNumberAndDate && c.adminOrderNumberAndDate.includes('في') ? c.adminOrderNumberAndDate.split('في')[1].trim() : (c.adminOrderDate || '')));
    const statusText = safeText(c.status || c.statusRaw || 'مستمر');

    const isPermItem = Boolean(c.isPermanent || c.permanentKey || (c.sheetName && c.sheetName !== 'ورقة1' && !c.sheetName.includes('الاوامر')));
    const refInfo = extractReferralInfo(c);
    const displayOrderNo = (isPermItem || isPermSheet) && refInfo.num && refInfo.num !== '-' ? refInfo.num : orderNo;
    const displayOrderDt = (isPermItem || isPermSheet) && refInfo.date ? refInfo.date : orderDt;

    const permDefTitle = c.permanentKey ? PERM_COMMITTEE_DEFINITIONS.find((d) => d.key === c.permanentKey)?.title : '';
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = safeText(c.name || c.permanentTitle || c.title || permDefTitle || c.subject || '');
    row.getCell(3).value = displayOrderNo;
    row.getCell(4).value = displayOrderDt;
    row.getCell(5).value = safeText(c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : ''));
    row.getCell(6).value = safeText(c.subject || c.name || c.issues || '');
    row.getCell(7).value = safeText(c.followupInquiries || '');
    row.getCell(8).value = safeText(c.headResponse || '');
    row.getCell(9).value = statusText;
    row.getCell(10).value = safeText(c.legalRecommendations || '');
    row.getCell(11).value = safeText(c.dgApproval || '');
    row.getCell(12).value = safeText(c.orderIssued || '');
    row.getCell(13).value = safeText(c.notes || c.delayReasons || '');
    row.getCell(14).value = safeText(c.workplace || '');
    row.getCell(15).value = safeText(c.dataEntryName || c.createdByName || c.createdBy || '');

    const isEven = idx % 2 === 0;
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

    for (let colIdx = 1; colIdx <= 15; colIdx++) {
      const cell = row.getCell(colIdx);
      cell.font = { name: 'Arial', size: 10, bold: colIdx === 1 || colIdx === 9 };
      cell.alignment = {
        vertical: 'middle',
        horizontal: [1, 3, 4, 9, 11, 12].includes(colIdx) ? 'center' : 'right',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      if (colIdx === 9) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: statusBg } };
        cell.font = { name: 'Arial', size: 10.5, bold: true, color: { argb: statusFg } };
      } else {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
      }
    }

    // القضايا الفرعية المشتقة (اختياري فقط كي لا تتكرر صفوف الجدول الرئيسي)
    const subCases = includeSubCases && Array.isArray(c.subCases) ? c.subCases : [];
    if (subCases.length > 0) {
      subCases.forEach((sc, scIdx) => {
        const subRow = worksheet.getRow(currentRow++);
        subRow.height = 24;
        subRow.getCell(1).value = `${idx + 1}.${scIdx + 1}`;
        subRow.getCell(2).value = `  ↳ قضية مشتقة: ${safeText(sc.subject || sc.caseNumber || 'قضية فرعية')}`;
        subRow.getCell(3).value = safeText(sc.caseNumber || orderNo);
        subRow.getCell(4).value = safeText(sc.caseDate || orderDt);
        subRow.getCell(5).value = safeText(sc.headAndMembers || c.headAndMembers || '');
        subRow.getCell(6).value = safeText(sc.subject || '');
        subRow.getCell(7).value = safeText(sc.followup || '');
        subRow.getCell(8).value = safeText(sc.response || '');
        subRow.getCell(9).value = safeText(sc.status || 'مستمر');
        subRow.getCell(10).value = safeText(sc.legalRecommendations || '');
        subRow.getCell(11).value = safeText(sc.dgApproval || '');
        subRow.getCell(12).value = '';
        subRow.getCell(13).value = safeText(sc.notes || '');
        subRow.getCell(14).value = safeText(sc.entity || c.workplace || '');
        subRow.getCell(15).value = safeText(c.dataEntryName || c.createdByName || '');

        for (let i = 1; i <= 15; i++) {
          const scCell = subRow.getCell(i);
          scCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
          scCell.font = { name: 'Arial', size: 9, italic: true };
          scCell.alignment = {
            vertical: 'middle',
            horizontal: [1, 3, 4, 9, 11].includes(i) ? 'center' : 'right',
            wrapText: true,
          };
          scCell.border = {
            top: { style: 'hair', color: { argb: 'FFCBD5E1' } },
            left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            bottom: { style: 'hair', color: { argb: 'FFCBD5E1' } },
            right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          };
        }
      });
    }
  });
}

/**
 * تصدير ملف إكسل شامل متعدد الشيتات:
 * - ورقة الأوامر الإدارية لسنة 2026 (اللجان التحقيقية المؤقتة)
 * - 16 ورقة للجان التحقيقية الدائمية الـ 16 المعتمدة
 */
export async function exportMultiSheetCommitteesXlsx(rawCommittees: CommitteeItem[], entityName?: string) {
  const committees = dedupeCommitteesForExport(rawCommittees);
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  const cleanEntity = entityName ? entityName.trim() : '';
  const assigned = new Set<CommitteeItem>();

  // 1. شيتات اللجان الدائمية الـ 16 المعتمدة (تخصيص حصري لكل قضية بدون تكرار بين الشيتات)
  const permBuckets: Array<{ def: (typeof PERM_COMMITTEE_DEFINITIONS)[number]; items: CommitteeItem[] }> = [];
  PERM_COMMITTEE_DEFINITIONS.forEach((def) => {
    const permItems = committees.filter((c) => {
      if (assigned.has(c) || c.isTemporary === true) return false;
      const cleanSh = (c.sheetName || '').trim();
      return (
        c.permanentKey === def.key ||
        cleanSh === def.sheetName ||
        (c.permanentTitle && c.permanentTitle.trim() === def.title.trim())
      );
    });
    permItems.forEach((c) => assigned.add(c));
    permBuckets.push({ def, items: permItems });
  });

  // 2. لجان دائمية إضافية مخصصة
  const recognizedSheetNames = new Set([
    'ورقة1',
    'الأوامر الإدارية (ورقة1)',
    'الاوامر الادارية 2026 (مؤقتة)',
    ...PERM_COMMITTEE_DEFINITIONS.map((d) => d.sheetName),
  ]);
  const customBuckets = new Map<string, CommitteeItem[]>();
  committees.forEach((c) => {
    if (assigned.has(c) || c.isTemporary === true) return;
    const sh = (c.sheetName || '').trim();
    if (sh && !recognizedSheetNames.has(sh) && (c.permanentKey?.startsWith('custom_') || c.type?.includes('دائمية'))) {
      if (!customBuckets.has(sh)) customBuckets.set(sh, []);
      customBuckets.get(sh)!.push(c);
      assigned.add(c);
    }
  });

  // 3. شيت الأوامر الإدارية المؤقتة (كل ما لم يُصنّف ضمن اللجان الدائمية — بدون أي تكرار)
  const tempItems = committees.filter((c) => !assigned.has(c));

  if (tempItems.length > 0 || !cleanEntity) {
    const tempWs = workbook.addWorksheet('الاوامر الادارية 2026 (مؤقتة)');
    const sheetHeader = cleanEntity
      ? `الأوامر الإدارية والتحقيقية لسنة 2026 - ${cleanEntity}`
      : 'الأوامر الإدارية لسنة 2026';
    populateCommitteeWorksheet(tempWs, sheetHeader, 'اللجان التحقيقية المؤقتة (جدول مطابق للواجهة بدون تكرار)', tempItems, false);
  }

  permBuckets.forEach(({ def, items: permItems }) => {
    if (cleanEntity && permItems.length === 0 && !def.title.includes(cleanEntity) && !def.sheetName.includes(cleanEntity)) {
      return;
    }
    const safeSheetName = def.sheetName.replace(/[\\\/\?\*\[\]\:]/g, '').slice(0, 31);
    const ws = workbook.addWorksheet(safeSheetName);
    populateCommitteeWorksheet(ws, def.title, 'اللجنة التحقيقية الدائمية وقضاياها', permItems, false);
  });

  customBuckets.forEach((customItems, customSheet) => {
    const safeName = customSheet.replace(/[\\\/\?\*\[\]\:]/g, '').slice(0, 31);
    const ws = workbook.addWorksheet(safeName);
    populateCommitteeWorksheet(ws, customSheet, 'لجنة تحقيقية دائمية مخصصة', customItems, false);
  });

  rtlExcelJsWorkbook(workbook);

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const filename = cleanEntity
    ? `اللجان_التحقيقية_والدائمية_${cleanEntity.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`
    : `كافة_اللجان_التحقيقية_والدائمية_2026_${new Date().toISOString().slice(0, 10)}.xlsx`;
  saveAs(blob, filename);
}

/**
 * تصدير بيانات التبويب الحالي المفتوح فقط إلى إكسل — جدول واحد مطابق تماماً للواجهة (15 عموداً بدون تكرار)
 */
export async function exportCurrentTabCommitteesXlsx(committees: CommitteeItem[], tabTitle: string) {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  const safeSheetName = (tabTitle || 'اللجان').replace(/[\\\/\?\*\[\]\:]/g, '').slice(0, 31) || 'اللجان';
  const ws = workbook.addWorksheet(safeSheetName);
  populateCommitteeWorksheet(ws, tabTitle, 'جدول مطابق للواجهة (15 عموداً - بدون تكرار)', committees, false);

  rtlExcelJsWorkbook(workbook);

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const cleanTitle = tabTitle.replace(/\s+/g, '_').slice(0, 40);
  saveAs(blob, `${cleanTitle}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/**
 * تصدير نموذج إكسل استرشادي (فارغ أو مملوء بمعلومات نموذجية) مخصص للفرع/الهيأة
 */
export async function exportSampleCommitteesXlsx(
  mode: 'investigative' | 'permanent' | 'filled' | 'blank',
  entityName?: string
) {
  const ExcelJS = await loadExcelJS();
  const workbook = new ExcelJS.Workbook();
  const cleanEntity = entityName ? entityName.trim() : '';

  if (mode === 'permanent') {
    const ws = workbook.addWorksheet('دائمية اولى');
    const sampleItems: CommitteeItem[] = [
      {
        seq: 1,
        name: cleanEntity ? `اللجنة التحقيقية الدائمية - ${cleanEntity}` : 'اللجنة التحقيقية الدائمية الاولى في مقر الشركة',
        orderNumber: '25305',
        orderDate: '2026/08/16',
        headAndMembers: `صفاء هادي سلوم/ مشاور قانوني اقدم/ هيأة الشؤون القانونية/ رئيس اللجنة -- محمد خالد هلال/ مهندس/ ${cleanEntity || 'قسم التنسيق'}/ عضو`,
        subject: 'التحقيق في الموضوع الوارد بموجب كتاب الإحالة 32150 في 5/10/2026',
        followupInquiries: 'مذكرة متابعة 102 في 10/10/2026',
        headResponse: 'قيد الإنجاز بموجب كتابهم 45 في 15/10/2026',
        status: 'مستمر',
        legalRecommendations: 'رفع التوصيات',
        dgApproval: '',
        orderIssued: '',
        notes: 'متابعة دورية كل 10 أيام',
        workplace: cleanEntity || 'مقر الشركة',
      },
    ];
    populateCommitteeWorksheet(
      ws,
      cleanEntity ? `نموذج إكسل للجان الدائمية وقضاياها - ${cleanEntity}` : 'نموذج إكسل للجان الدائمية وقضاياها',
      'نموذج استرشادي للملء والاستيراد',
      sampleItems
    );
  } else if (mode === 'blank') {
    const sheetName = cleanEntity ? cleanEntity.slice(0, 30) : 'ورقة1';
    const ws = workbook.addWorksheet(sheetName);
    const headerTitle = cleanEntity
      ? `نموذج إكسل فارغ لإدخال اللجان والتحقيقات - ${cleanEntity}`
      : 'نموذج إكسل فارغ لسجلات اللجان التحقيقية والأوامر الإدارية';
    populateCommitteeWorksheet(ws, headerTitle, 'نموذج إدخال فارغ مهيأ للتعبئة والاستيراد المباشر للنظام', []);
  } else {
    const sheetName = cleanEntity ? cleanEntity.slice(0, 30) : 'ورقة1';
    const ws = workbook.addWorksheet(sheetName);
    const sampleItems: CommitteeItem[] = [
      {
        seq: 1,
        name: 'لجنة تحقيقية',
        orderNumber: '111',
        orderDate: '2026/01/04',
        headAndMembers: `ياسر سمير محمد باقر/ ${cleanEntity || 'هيأة التفتيش'}/ ر. اللجنة\nعلي محمد جاسم/ هيأة الشؤون القانونية/ عضو`,
        subject: 'التحقيق بخصوص المخالفات المذكورة في مطالعة هيأة التفتيش ذات العدد 287 في 8/1/2026',
        followupInquiries: '106 في 21/1/2026',
        headResponse: '2 في 1/2/2026',
        status: 'منجز',
        legalRecommendations: 'تم رفع التوصيات',
        dgApproval: 'تمت المصادقة',
        orderIssued: 'صدر الأمر الإداري 1234 في 2026/02/10',
        notes: '',
        workplace: cleanEntity || 'هيأة التفتيش',
      },
    ];
    populateCommitteeWorksheet(
      ws,
      cleanEntity ? `نموذج إكسل استرشادي للجان والأوامر الإدارية - ${cleanEntity}` : 'نموذج إكسل للأوامر الإدارية (لجان تحقيقية مؤقتة)',
      'نموذج استرشادي للملء والاستيراد',
      sampleItems
    );
  }

  rtlExcelJsWorkbook(workbook);

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const filename = cleanEntity
    ? `نموذج_إكسل_${mode === 'blank' ? 'فارغ' : 'استرشادي'}_${cleanEntity.replace(/\s+/g, '_')}.xlsx`
    : `نموذج_إكسل_اللجان_${mode === 'permanent' ? 'الدائمية' : mode === 'blank' ? 'فارغ' : 'التحقيقية'}.xlsx`;
  saveAs(blob, filename);
}

/**
 * 2. تقرير الرقابة المالية - تصدير إكسل رسمي مطابق للصورة والملف المعتمد (8 أعمدة)
 */
export async function exportFinancialAuditXlsx(committees: CommitteeItem[]) {
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  const ExcelJS = await loadExcelJS();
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
  h1.value = 'وزارة النفط - شركة توزيع المنتجات النفطية / قسم التنسيق والمتابعة المركزي';
  h1.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  h1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } };
  h1.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(1).height = 32;

  worksheet.mergeCells('A2:H2');
  const h2 = worksheet.getCell('A2');
  h2.value = 'السيد المدير العام المحترم';
  h2.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FF111827' } };
  h2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
  h2.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(2).height = 28;

  worksheet.mergeCells('A3:H3');
  const h3 = worksheet.getCell('A3');
  h3.value = 'م/ موقف اللجان التحقيقية والقضايا الإدارية (2026)';
  h3.font = { name: 'Arial', size: 13, bold: true, underline: true, color: { argb: 'FF000000' } };
  h3.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(3).height = 28;

  worksheet.mergeCells('A4:H4');
  const h4 = worksheet.getCell('A4');
  h4.value = 'تحية طيبة.. نرفق لسيادتكم خلاصة مؤشرات موقف اللجان التحقيقية والدائمية ولجان النزاهة والقضايا الإدارية في شركتنا لعام 2026 وموقف إنجازها، والمبينة تفاصيلها في الجدول أدناه:';
  h4.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FF1F2937' } };
  h4.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
  h4.alignment = { vertical: 'middle', horizontal: 'right', wrapText: true };
  worksheet.getRow(4).height = 32;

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

    let commType = safeText(c.type || 'تحقيقية');
    const catLabel = safeText(c.categoryLabel || c.category || c.sheetName || '');
    const commName = safeText(c.name || '');
    if (commType === 'النقل' || commType === 'لجان هيأة النقل' || catLabel === 'لجان هيأة النقل' || catLabel === 'النقل' || commName === 'النقل' || (commType.includes('النقل') && !commType.includes('تحقيقية') && !commType.includes('دائمية'))) {
      commType = 'دائمية';
    } else if (commType.includes('دائمية') || commType.includes('دائميه')) {
      commType = 'دائمية';
    }

    row.getCell(1).value = c.seq || index + 1;
    row.getCell(2).value = membersText;
    row.getCell(3).value = orderText;
    row.getCell(4).value = commType;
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
  fRow1.getCell(1).value = 'للتفضل بالاطلاع.... مع وافر الاحترام.';
  fRow1.getCell(1).font = { name: 'Arial', size: 12, bold: true };
  worksheet.mergeCells(`A${lastDataRow + 2}:H${lastDataRow + 2}`);

  const attachRow = worksheet.getRow(lastDataRow + 4);
  attachRow.getCell(8).value = 'المرفقات: موقف تفصيلي';
  attachRow.getCell(8).font = { name: 'Arial', size: 11, bold: true };
  attachRow.getCell(8).alignment = { horizontal: 'right' };

  const sigRow1 = worksheet.getRow(lastDataRow + 4);
  sigRow1.getCell(2).value = 'علي صباح حسن';
  sigRow1.getCell(2).font = { name: 'Arial', size: 13, bold: true };
  sigRow1.getCell(2).alignment = { horizontal: 'center' };

  const sigRow2 = worksheet.getRow(lastDataRow + 5);
  sigRow2.getCell(2).value = 'مدير قسم التنسيق والمتابعة المركزي';
  sigRow2.getCell(2).font = { name: 'Arial', size: 11, bold: true };
  sigRow2.getCell(2).alignment = { horizontal: 'center' };

  const sigRow3 = worksheet.getRow(lastDataRow + 6);
  sigRow3.getCell(2).value = `    / ${String(currentMonth).padStart(2, '0')} / ${currentYear}`;
  sigRow3.getCell(2).font = { name: 'Arial', size: 10, bold: true };
  sigRow3.getCell(2).alignment = { horizontal: 'center' };

  const distRow = worksheet.getRow(lastDataRow + 8);
  distRow.getCell(1).value = 'نسخة منه الى:\n- مكتب السيد المعاون (الاستاذ فلاح الزاملي) / للتفضل بالاطلاع ...................... مع وافر الاحترام.\n- شعبة متابعة المركزية / للمتابعة......................................................................... لطفا\n- شعبة متابعة الغربية / للمتابعة........................................................................... لطفا\n- شعبة متابعة الجنوبية / للمتابعة......................................................................... لطفا\n- شعبة متابعة الفرات الاوسط / للمتابعة.................................................................. لطفا\n- شعبة الإدارة والحاسبة / للحفظ والارشفة .............................................................. لطفاً\n- شعبة المتابعة اللوجستية / للمتابعة ...................................................................... لطفاً';
  distRow.getCell(1).font = { name: 'Arial', size: 10, bold: true };
  distRow.getCell(1).alignment = { wrapText: true };
  worksheet.mergeCells(`A${lastDataRow + 8}:H${lastDataRow + 8}`);
  distRow.height = 110;

  rtlExcelJsWorkbook(workbook);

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

function getOpdcLogoUint8Array(): Uint8Array {
  try {
    if (typeof window !== 'undefined' && typeof window.atob === 'function') {
      const binary = window.atob(OPDC_LOGO_BASE64);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return bytes;
    }
    return Buffer.from(OPDC_LOGO_BASE64, 'base64');
  } catch (e) {
    console.error('Error decoding logo bytes:', e);
    return new Uint8Array();
  }
}

/**
 * 3. تصدير كتاب موقف اللجان التحقيقية (الرقابة المالية والمدير العام) بصيغة Word (.docx) رسمية ومعتمدة
 * مطابق 100% للترويسة الرسمية ثلاثية الأعمدة، الشعار بالمنتصف، التوقيع المعتمد، ونسخة منه إلى
 */
export async function exportOfficialAuditDocx(committees: CommitteeItem[]) {
  const { AlignmentType, BorderStyle, Document, ImageRun, Packer, PageOrientation, Paragraph, Table, TableCell, TableRow, TextRun, VerticalAlign, WidthType } = await loadDocx();
  try {
    const currentMonth = new Date().getMonth() + 1;
    const currentYear = new Date().getFullYear();
    const currentDate = new Date().toLocaleDateString('ar-IQ');

    const total = committees.length;
    let completed = 0;
    let inProgress = 0;
    let delayed = 0;
    let permanent = 0;
    let investigative = 0;
    let integrity = 0;
    let pendingApproval = 0;
    let cancelled = 0;

    committees.forEach((c) => {
      const rawStatus = safeText(c.status || c.statusRaw);
      const s = rawStatus.toLowerCase();
      const typeStr = ((c.type || '') + ' ' + (c.name || '') + ' ' + (c.subject || '') + ' ' + (c.issues || '')).toLowerCase();

      if (typeStr.includes('دائمية') || typeStr.includes('دائميه')) permanent++;
      if (typeStr.includes('تحقيقية') || typeStr.includes('تحقيقيه')) investigative++;
      if (typeStr.includes('نزاهة') || typeStr.includes('نزاهه') || (c.followupInquiries || '').includes('نزاهة')) integrity++;

      if (s.includes('منجز') || s.includes('مكتمل')) {
        completed++;
      } else if (s.includes('ملغاة') || s.includes('ملغاه')) {
        cancelled++;
      } else {
        inProgress++;
        if (s.includes('متأخر') || s.includes('متاخر')) delayed++;
      }

      if (s.includes('مصادقة') || (c.legalRecommendations?.includes('رفع التوصيات') && !c.dgApproval)) {
        pendingApproval++;
      }
    });

    const completedPct = total ? Math.round((completed / total) * 100) : 0;
    const inProgressPct = total ? Math.round((inProgress / total) * 100) : 0;

    const logoBytes = getOpdcLogoUint8Array();

    const noneBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
    const borderNoneObj = {
      top: noneBorder,
      bottom: noneBorder,
      left: noneBorder,
      right: noneBorder,
      insideHorizontal: noneBorder,
      insideVertical: noneBorder,
    };

    const buildWordDataCell = (
      text: string,
      widthPct: number,
      align: (typeof AlignmentType)[keyof typeof AlignmentType],
      bg: string,
      isBold = false,
      color?: string
    ) => {
      const cleanStr = String(text ?? '').trim();
      const lines = cleanStr ? cleanStr.split('\n') : ['-'];
      const runs: TextRun[] = [];
      lines.forEach((l, i) => {
        if (i > 0) runs.push(new TextRun({ break: 1 }));
        runs.push(
          new TextRun({
            text: l,
            bold: isBold,
            size: 18, // 9pt
            font: 'Arial',
            color: color || undefined,
          })
        );
      });

      return new TableCell({
        width: { size: widthPct, type: WidthType.PERCENTAGE },
        shading: { fill: bg },
        margins: { top: 80, bottom: 80, left: 80, right: 80 },
        verticalAlign: VerticalAlign.CENTER,
        children: [
          new Paragraph({
            alignment: align,
            bidirectional: true,
            spacing: { line: 240 },
            children: runs,
          }),
        ],
      });
    };

    const tableRows: TableRow[] = [
      new TableRow({
        tableHeader: true,
        children: [
          { text: 'ت', width: 4 },
          { text: 'اسم اللجنة', width: 22 },
          { text: 'رقم وتاريخ أمر تشكيلها', width: 12 },
          { text: 'نوع اللجنة\n(تحقيقية / تدقيقية)', width: 10 },
          { text: 'موضوع اللجنة\n(المهام المكلفة بها)', width: 26 },
          { text: 'حالة اللجنة\n(منجزة/مستمرة/متأخرة)', width: 10 },
          { text: 'تاريخ تقرير انجاز عمل اللجنة', width: 8 },
          { text: 'أسباب التأخير', width: 8 },
        ].map((th) => {
          const lines = th.text.split('\n');
          const runs: TextRun[] = [];
          lines.forEach((l, idx) => {
            if (idx > 0) runs.push(new TextRun({ break: 1 }));
            runs.push(new TextRun({ text: l, bold: true, size: 20, font: 'Arial', color: '000000' }));
          });

          return new TableCell({
            width: { size: th.width, type: WidthType.PERCENTAGE },
            shading: { fill: 'F1F5F9' },
            margins: { top: 100, bottom: 100, left: 80, right: 80 },
            verticalAlign: VerticalAlign.CENTER,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                bidirectional: true,
                spacing: { line: 240 },
                children: runs,
              }),
            ],
          });
        }),
      }),
    ];

    committees.forEach((c, index) => {
      const seq = String(c.seq || index + 1);
      const members = safeText(c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : '-'));
      const order = safeText(c.adminOrderNumberAndDate || (c.adminOrderNumber ? `${c.adminOrderNumber} في ${c.adminOrderDate || ''}` : '-'));
      const commType = safeText(c.type || 'تحقيقية');
      const subject = safeText(c.subject || c.name || c.issues || '-');
      const status = safeText(c.status || c.statusRaw || 'مستمر');
      const completionDate = safeText(c.completionReportDate || '-');
      const delay = safeText(c.delayReasons || '-');

      let statusBg = 'FFFFFF';
      let statusColor = '000000';
      if (status.includes('منجز')) {
        statusBg = 'ECFDF5';
        statusColor = '047857';
      } else if (status.includes('متأخر') || status.includes('متاخر')) {
        statusBg = 'FEF2F2';
        statusColor = 'B91C1C';
      } else if (status.includes('ملغاة')) {
        statusBg = 'F3F4F6';
        statusColor = '4B5563';
      } else {
        statusBg = 'FFFBEB';
        statusColor = 'B45309';
      }

      const isEven = index % 2 === 0;
      const defaultBg = isEven ? 'FFFFFF' : 'F9FAFB';

      tableRows.push(
        new TableRow({
          children: [
            buildWordDataCell(seq, 4, AlignmentType.CENTER, defaultBg, true),
            buildWordDataCell(members, 22, AlignmentType.RIGHT, defaultBg),
            buildWordDataCell(order, 12, AlignmentType.CENTER, defaultBg),
            buildWordDataCell(commType, 10, AlignmentType.CENTER, defaultBg),
            buildWordDataCell(subject, 26, AlignmentType.RIGHT, defaultBg),
            buildWordDataCell(status, 10, AlignmentType.CENTER, statusBg, true, statusColor),
            buildWordDataCell(completionDate, 8, AlignmentType.CENTER, defaultBg),
            buildWordDataCell(delay, 8, AlignmentType.RIGHT, defaultBg),
          ],
        })
      );
    });

    const doc = new Document({
      sections: [
        {
          properties: {
            page: {
              size: { orientation: PageOrientation.LANDSCAPE },
              margin: { top: 720, bottom: 720, left: 720, right: 720 },
            },
          },
          children: [
            // 1. Official Top Header (الترويسة الرسمية واللوغو) - 3 columns
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: {
                ...borderNoneObj,
                bottom: { style: BorderStyle.SINGLE, size: 16, color: '1E293B' },
              },
              rows: [
                new TableRow({
                  children: [
                    // Right Column (Text aligned right, bold, 12pt)
                    new TableCell({
                      width: { size: 35, type: WidthType.PERCENTAGE },
                      borders: borderNoneObj,
                      verticalAlign: VerticalAlign.TOP,
                      children: [
                        new Paragraph({
                          alignment: AlignmentType.RIGHT,
                          bidirectional: true,
                          spacing: { line: 280, after: 120 },
                          children: [
                            new TextRun({ text: 'وزارة النفط', bold: true, size: 24, font: 'Arial' }),
                            new TextRun({ break: 1 }),
                            new TextRun({ text: 'شركة توزيع المنتجات النفطية', bold: true, size: 24, font: 'Arial' }),
                            new TextRun({ break: 1 }),
                            new TextRun({ text: 'قسم التنسيق والمتابعة المركزي', bold: true, size: 24, font: 'Arial' }),
                          ],
                        }),
                      ],
                    }),
                    // Center Column (Dead-center 70x70 Logo)
                    new TableCell({
                      width: { size: 30, type: WidthType.PERCENTAGE },
                      borders: borderNoneObj,
                      verticalAlign: VerticalAlign.CENTER,
                      children: [
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          spacing: { after: 120 },
                          children: logoBytes.length > 0 ? [
                            new ImageRun({
                              data: logoBytes,
                              transformation: { width: 70, height: 70 },
                              type: 'jpg',
                            }),
                          ] : [
                            new TextRun({ text: 'شعار شركة توزيع المنتجات النفطية', bold: true, size: 20 }),
                          ],
                        }),
                      ],
                    }),
                    // Left Column (Text aligned left, bold, 11pt)
                    new TableCell({
                      width: { size: 35, type: WidthType.PERCENTAGE },
                      borders: borderNoneObj,
                      verticalAlign: VerticalAlign.TOP,
                      children: [
                        new Paragraph({
                          alignment: AlignmentType.LEFT,
                          bidirectional: true,
                          spacing: { line: 280, after: 120 },
                          children: [
                            new TextRun({ text: 'العدد:', bold: true, size: 22, font: 'Arial' }),
                            new TextRun({ break: 1 }),
                            new TextRun({ text: `التاريخ:    /  ${String(currentMonth).padStart(2, '0')}  /  ${currentYear}`, bold: true, size: 22, font: 'Arial' }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),

            // 2. Addressee, Subject & Salutation
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 240, after: 120 },
              children: [
                new TextRun({ text: 'السيد المدير العام المحترم', bold: true, size: 30, font: 'Arial' }),
              ],
            }),
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 320 },
              children: [
                new TextRun({
                  text: 'م/ موقف اللجان التحقيقية والقضايا الإدارية (2026)',
                  bold: true,
                  size: 28,
                  font: 'Arial',
                  underline: {},
                }),
              ],
            }),
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              bidirectional: true,
              spacing: { after: 180 },
              children: [
                new TextRun({ text: 'تحية طيبة..', bold: true, size: 26, font: 'Arial' }),
              ],
            }),
            new Paragraph({
              alignment: AlignmentType.JUSTIFIED,
              bidirectional: true,
              spacing: { after: 200, line: 432 },
              children: [
                new TextRun({
                  text: 'نرفق لسيادتكم خلاصة مؤشرات موقف اللجان التحقيقية والدائمية ولجان النزاهة والقضايا الإدارية في شركتنا لعام 2026 وموقف إنجازها، والمبينة تفاصيلها في الجدول أدناه:',
                  size: 26,
                  font: 'Arial',
                }),
              ],
            }),

            // خلاصة المؤشرات الإحصائية
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              bidirectional: true,
              spacing: { after: 240, line: 360 },
              children: [
                new TextRun({ text: `• إجمالي اللجان والقضايا: (${total}) لجنة وقضية.   `, bold: true, size: 22, font: 'Arial' }),
                new TextRun({ text: `• المنجزة: (${completed}) بنسبة (${completedPct}%).   `, bold: true, size: 22, font: 'Arial', color: '047857' }),
                new TextRun({ text: `• قيد الإجراء (المستمرة): (${inProgress}) بنسبة (${inProgressPct}%).   `, bold: true, size: 22, font: 'Arial', color: 'B45309' }),
                new TextRun({ break: 1 }),
                new TextRun({ text: `• لجان وقضايا النزاهة: (${integrity}).   `, bold: true, size: 22, font: 'Arial', color: '6D28D9' }),
                new TextRun({ text: `• قيد المصادقة: (${pendingApproval}).   `, bold: true, size: 22, font: 'Arial', color: '1D4ED8' }),
                new TextRun({ text: `• لجان تحقيقية: (${investigative}) | لجان دائمية: (${permanent}) | ملغاة: (${cancelled}).`, bold: true, size: 22, font: 'Arial' }),
              ],
            }),

            // جدول البيانات الرسمي (8 أعمدة)
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 8, color: '000000' },
                bottom: { style: BorderStyle.SINGLE, size: 8, color: '000000' },
                left: { style: BorderStyle.SINGLE, size: 8, color: '000000' },
                right: { style: BorderStyle.SINGLE, size: 8, color: '000000' },
                insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'D1D5DB' },
                insideVertical: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
              },
              rows: tableRows,
            }),

            // Closing Line
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 320, after: 240 },
              children: [
                new TextRun({ text: 'للتفضل بالاطلاع.... مع وافر الاحترام.', bold: true, size: 26, font: 'Arial' }),
              ],
            }),

            // 3. Attachments & Signature Block (2-column layout)
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: borderNoneObj,
              rows: [
                new TableRow({
                  children: [
                    // Right Side: المرفقات: موقف تفصيلي
                    new TableCell({
                      width: { size: 50, type: WidthType.PERCENTAGE },
                      borders: borderNoneObj,
                      verticalAlign: VerticalAlign.TOP,
                      children: [
                        new Paragraph({
                          alignment: AlignmentType.RIGHT,
                          bidirectional: true,
                          spacing: { line: 280 },
                          children: [
                            new TextRun({ text: 'المرفقات: موقف تفصيلي', bold: true, size: 24, font: 'Arial' }),
                          ],
                        }),
                      ],
                    }),
                    // Left Side: علي صباح حسن / مدير قسم التنسيق والمتابعة المركزي
                    new TableCell({
                      width: { size: 50, type: WidthType.PERCENTAGE },
                      borders: borderNoneObj,
                      verticalAlign: VerticalAlign.TOP,
                      children: [
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          bidirectional: true,
                          spacing: { line: 384 },
                          children: [
                            new TextRun({ text: 'علي صباح حسن', bold: true, size: 26, font: 'Arial' }),
                            new TextRun({ break: 1 }),
                            new TextRun({ text: 'مدير قسم التنسيق والمتابعة المركزي', bold: true, size: 22, font: 'Arial' }),
                            new TextRun({ break: 1 }),
                            new TextRun({ text: `    /  ${String(currentMonth).padStart(2, '0')}  /  ${currentYear}`, bold: true, size: 22, font: 'Arial' }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),

            // 4. Fixed Official Footer (نسخة منه الى:)
            new Paragraph({
              spacing: { before: 240, after: 80 },
              border: {
                top: { style: BorderStyle.SINGLE, size: 8, color: 'CBD5E1' },
              },
              alignment: AlignmentType.RIGHT,
              bidirectional: true,
              children: [
                new TextRun({ text: 'نسخة منه الى:', bold: true, size: 21, font: 'Arial', underline: {} }),
              ],
            }),
            ...[
              '- مكتب السيد المعاون (الاستاذ فلاح الزاملي) / للتفضل بالاطلاع ...................... مع وافر الاحترام.',
              '- شعبة متابعة المركزية / للمتابعة......................................................................... لطفا',
              '- شعبة متابعة الغربية / للمتابعة........................................................................... لطفا',
              '- شعبة متابعة الجنوبية / للمتابعة......................................................................... لطفا',
              '- شعبة متابعة الفرات الاوسط / للمتابعة.................................................................. لطفا',
              '- شعبة الإدارة والحاسبة / للحفظ والارشفة .............................................................. لطفاً',
              '- شعبة المتابعة اللوجستية / للمتابعة ...................................................................... لطفاً',
            ].map(
              (ccLine) =>
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  bidirectional: true,
                  spacing: { before: 20, after: 20, line: 300 },
                  children: [new TextRun({ text: ccLine, size: 21, font: 'Arial' })],
                })
            ),
          ],
        },
      ],
    });

    const outBlob = await rtlDocxBlob(await Packer.toBlob(doc));
    const filename = `كتاب_موقف_اللجان_التحقيقية_الرسمي_${new Date().toISOString().slice(0, 10)}.docx`;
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
  let integrity = 0;
  let pendingApproval = 0;
  let cancelled = 0;

  committees.forEach((c) => {
    const rawStatus = safeText(c.status || c.statusRaw);
    const s = rawStatus.toLowerCase();
    const typeStr = ((c.type || '') + ' ' + (c.name || '') + ' ' + (c.subject || '') + ' ' + (c.issues || '')).toLowerCase();

    if (typeStr.includes('دائمية') || typeStr.includes('دائميه')) permanent++;
    if (typeStr.includes('تحقيقية') || typeStr.includes('تحقيقيه')) investigative++;
    if (typeStr.includes('نزاهة') || typeStr.includes('نزاهه') || (c.followupInquiries || '').includes('نزاهة')) integrity++;

    if (s.includes('منجز') || s.includes('مكتمل')) {
      completed++;
    } else if (s.includes('ملغاة') || s.includes('ملغاه')) {
      cancelled++;
    } else {
      inProgress++;
      if (s.includes('متأخر') || s.includes('متاخر')) delayed++;
    }

    if (s.includes('مصادقة') || (c.legalRecommendations?.includes('رفع التوصيات') && !c.dgApproval)) {
      pendingApproval++;
    }
  });

  const completedPct = total ? Math.round((completed / total) * 100) : 0;
  const inProgressPct = total ? Math.round((inProgress / total) * 100) : 0;

  const rowsHtml = committees
    .map((c, i) => {
      const orderText = printEscape(c.adminOrderNumberAndDate || (c.adminOrderNumber ? `${c.adminOrderNumber} في ${c.adminOrderDate || ''}` : '-'));
      const membersText = printEscape(c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : '-'));
      const subjectText = printEscape(c.subject || c.name || c.issues || '-');
      const statusText = printEscape(c.status || c.statusRaw || 'مستمر');
      const completionDate = printEscape(c.completionReportDate || '-');
      const delayText = printEscape(c.delayReasons || '-');

      let commType = safeText(c.type || 'تحقيقية');
      const catLabel = safeText(c.categoryLabel || c.category || c.sheetName || '');
      const commName = safeText(c.name || '');
      if (commType === 'النقل' || commType === 'لجان هيأة النقل' || catLabel === 'لجان هيأة النقل' || catLabel === 'النقل' || commName === 'النقل' || (commType.includes('النقل') && !commType.includes('تحقيقية') && !commType.includes('دائمية'))) {
        commType = 'دائمية';
      } else if (commType.includes('دائمية') || commType.includes('دائميه')) {
        commType = 'دائمية';
      }

      return `
        <tr>
          <td class="text-center font-bold">${c.seq || i + 1}</td>
          <td class="text-right whitespace-pre-wrap">${membersText}</td>
          <td class="text-center font-mono">${orderText}</td>
          <td class="text-center">${printEscape(commType)}</td>
          <td class="text-right whitespace-pre-wrap">${subjectText}</td>
          <td class="text-center font-bold ${statusText.includes('منجز') ? 'status-done' : statusText.includes('متأخر') ? 'status-delayed' : ''}">${statusText}</td>
          <td class="text-center font-mono">${completionDate}</td>
          <td class="text-right whitespace-pre-wrap">${delayText}</td>
        </tr>
      `;
    })
    .join('');

  const html = `<!doctype html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>موقف اللجان التحقيقية والقضايا الإدارية 2026 - تقرير الرقابة</title>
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
    html, body { width: 100%; direction: rtl; background: #fff; color: #000; font-size: 11px; line-height: 1.4; }
    
    /* 1. Official Top Header (الترويسة الرسمية واللوغو) */
    .official-header {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #1f2c25;
      padding-bottom: 12px;
      margin-bottom: 20px;
    }
    .header-right {
      width: 35%;
      text-align: right;
      font-weight: bold;
      font-size: 12pt;
      line-height: 1.6;
      color: #000;
    }
    .header-center {
      width: 30%;
      display: flex;
      justify-content: center;
      align-items: center;
    }
    .header-center .logo-emblem {
      width: 70px;
      height: 70px;
      object-fit: contain;
      display: block;
      margin: 0 auto;
    }
    .header-left {
      width: 35%;
      text-align: left;
      font-weight: bold;
      font-size: 11pt;
      line-height: 1.6;
      color: #000;
    }

    /* 2. Addressee, Subject & Salutation */
    .addressee-title {
      text-align: center;
      font-size: 15pt;
      font-weight: bold;
      margin-bottom: 6px;
      color: #000;
    }
    .subject-title {
      text-align: center;
      font-size: 14pt;
      font-weight: bold;
      margin-bottom: 16px;
      color: #000;
    }
    .subject-title span {
      border-bottom: 2px solid #000;
      padding-bottom: 3px;
    }
    .salutation-line {
      text-align: right;
      font-size: 13pt;
      font-weight: bold;
      margin-bottom: 10px;
      color: #000;
    }
    .body-paragraph {
      font-size: 13pt;
      text-align: justify;
      line-height: 1.8;
      margin-bottom: 12px;
      color: #000;
    }

    .kpi-summary-strip {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      padding: 6px 12px;
      border-radius: 6px;
      margin-bottom: 14px;
      font-size: 11pt;
    }
    .kpi-badge strong { color: #12201a; }
    
    table.audit-table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 10.5px; }
    table.audit-table th, table.audit-table td { border: 1.2px solid #000 !important; padding: 5px 4px; vertical-align: middle; }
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
    
    .closing-block {
      text-align: center;
      font-size: 13pt;
      font-weight: bold;
      margin-top: 16px;
      margin-bottom: 14px;
      color: #000;
    }
    
    /* 3. Attachments & Department Director Signature Block */
    .signature-row {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-top: 24px;
      margin-bottom: 30px;
      page-break-inside: avoid;
    }
    .attachments-col {
      text-align: right;
      font-size: 12pt;
      font-weight: bold;
      color: #000;
    }
    .signature-col {
      display: flex;
      justify-content: flex-start;
    }
    .signature-box {
      width: 240px;
      text-align: center;
      font-size: 13pt;
      font-weight: bold;
      line-height: 1.6;
      color: #000;
    }
    
    /* 4. Fixed Official Footer (نسخة منه الى:) */
    .distribution-section {
      border-top: 1px solid #cbd5e1;
      padding-top: 10px;
      text-align: right;
      font-size: 10.5pt;
      line-height: 1.5;
      color: #000;
      page-break-inside: avoid;
    }
    .distribution-section .dist-title {
      font-weight: bold;
      margin-bottom: 4px;
    }
    
    .iso-footer {
      margin-top: 16px;
      border-top: 1.5px solid #000;
      padding-top: 4px;
      display: flex;
      justify-content: space-between;
      font-size: 9.5px;
      font-weight: bold;
      page-break-inside: avoid;
    }
  </style>
</head>
<body>
  <!-- 1. Official Top Header (الترويسة الرسمية واللوغو) -->
  <div class="official-header">
    <div class="header-right">
      <div>وزارة النفط</div>
      <div>شركة توزيع المنتجات النفطية</div>
      <div>قسم التنسيق والمتابعة المركزي</div>
    </div>
    
    <div class="header-center">
      <img class="logo-emblem" src="${OPDC_LOGO_DATA_URL}" alt="شعار شركة توزيع المنتجات النفطية"/>
    </div>
    
    <div class="header-left">
      <div>العدد: ${printEscape(docNumber)}</div>
      <div>التاريخ: ${printEscape(currentDate)}</div>
    </div>
  </div>

  <!-- 2. Addressee, Subject & Salutation -->
  <div class="addressee-title">السيد المدير العام المحترم</div>

  <div class="subject-title">
    <span>م/ موقف اللجان التحقيقية والقضايا الإدارية (2026)</span>
  </div>

  <div class="salutation-line">تحية طيبة..</div>

  <div class="body-paragraph">
    نرفق لسيادتكم خلاصة مؤشرات موقف اللجان التحقيقية والدائمية ولجان النزاهة والقضايا الإدارية في شركتنا لعام 2026 وموقف إنجازها، والمبينة تفاصيلها في الجدول أدناه:
  </div>

  <div class="kpi-summary-strip">
    <div class="kpi-badge"><strong>إجمالي اللجان والقضايا:</strong> ${total}</div>
    <div class="kpi-badge"><strong>المنجزة:</strong> <span class="status-done">${completed} (${completedPct}%)</span></div>
    <div class="kpi-badge"><strong>قيد الإجراء:</strong> ${inProgress} (${inProgressPct}%)</div>
    <div class="kpi-badge"><strong>متأخرة:</strong> <span class="status-delayed">${delayed}</span></div>
    <div class="kpi-badge"><strong>لجان وقضايا النزاهة:</strong> ${integrity}</div>
    <div class="kpi-badge"><strong>قيد المصادقة:</strong> ${pendingApproval}</div>
    <div class="kpi-badge"><strong>تحقيقية:</strong> ${investigative}</div>
    <div class="kpi-badge"><strong>دائمية:</strong> ${permanent}</div>
  </div>

  <table class="audit-table">
    <thead>
      <tr>
        <th style="width: 4%;">ت</th>
        <th style="width: 22%;">اسم اللجنة</th>
        <th style="width: 12%;">رقم وتاريخ<br/>أمر تشكيلها</th>
        <th style="width: 10%;">نوع اللجنة<br/>(تحقيقية / تدقيقية)</th>
        <th style="width: 26%;">موضوع اللجنة<br/>(المهام المكلفة بها)</th>
        <th style="width: 10%;">حالة اللجنة<br/>(منجزة/مستمرة/متأخرة)</th>
        <th style="width: 8%;">تاريخ تقرير<br/>انجاز عمل اللجنة</th>
        <th style="width: 8%;">أسباب التأخير</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <!-- Closing Line -->
  <div class="closing-block">
    للتفضل بالاطلاع.... مع وافر الاحترام.
  </div>

  <!-- 3. Attachments & Department Director Signature Block -->
  <div class="signature-row">
    <div class="attachments-col">
      المرفقات: موقف تفصيلي
    </div>
    <div class="signature-col">
      <div class="signature-box">
        <div style="font-size: 14pt; margin-bottom: 2px;">علي صباح حسن</div>
        <div style="font-size: 11pt; margin-bottom: 2px;">مدير قسم التنسيق والمتابعة المركزي</div>
        <div style="font-size: 11pt; letter-spacing: 1px;">&nbsp;&nbsp;&nbsp;&nbsp; / ${String(currentMonth).padStart(2, '0')} / ${currentYear}</div>
      </div>
    </div>
  </div>

  <!-- 4. Fixed Official Footer (نسخة منه الى:) -->
  <div class="distribution-section">
    <div class="dist-title">نسخة منه الى:</div>
    <div>- مكتب السيد المعاون (الاستاذ فلاح الزاملي) / للتفضل بالاطلاع ...................... مع وافر الاحترام.</div>
    <div>- شعبة متابعة المركزية / للمتابعة......................................................................... لطفا</div>
    <div>- شعبة متابعة الغربية / للمتابعة........................................................................... لطفا</div>
    <div>- شعبة متابعة الجنوبية / للمتابعة......................................................................... لطفا</div>
    <div>- شعبة متابعة الفرات الاوسط / للمتابعة.................................................................. لطفا</div>
    <div>- شعبة الإدارة والحاسبة / للحفظ والارشفة .............................................................. لطفاً</div>
    <div>- شعبة المتابعة اللوجستية / للمتابعة ...................................................................... لطفاً</div>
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
 * 5. طباعة تقرير اللجان الشامل - موجه للسيد المدير العام المحترم مع الشعار وكافة الأعمدة الـ 14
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
  let cancelled = 0;

  committees.forEach((c) => {
    const rawStatus = safeText(c.status || c.statusRaw);
    const s = rawStatus.toLowerCase();
    const typeStr = ((c.type || '') + ' ' + (c.name || '') + ' ' + (c.subject || '') + ' ' + (c.issues || '')).toLowerCase();

    if (typeStr.includes('دائمية') || typeStr.includes('دائميه')) permanent++;
    if (typeStr.includes('تحقيقية') || typeStr.includes('تحقيقيه')) investigative++;
    if (typeStr.includes('نزاهة') || typeStr.includes('نزاهه') || (c.followupInquiries || '').includes('نزاهة')) integrity++;

    if (s.includes('منجز') || s.includes('مكتمل')) {
      completed++;
    } else if (s.includes('ملغاة') || s.includes('ملغاه')) {
      cancelled++;
    } else {
      inProgress++;
      if (s.includes('متأخر') || s.includes('متاخر')) delayed++;
    }

    if (s.includes('مصادقة') || (c.legalRecommendations?.includes('رفع التوصيات') && !c.dgApproval)) {
      pendingApproval++;
    }
  });

  const completedPct = total ? Math.round((completed / total) * 100) : 0;
  const inProgressPct = total ? Math.round((inProgress / total) * 100) : 0;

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

      const subCasesList = Array.isArray(c.subCases) ? c.subCases : [];
      const subCasesHtml = subCasesList.length > 0 ? `
        <div style="margin-top: 4px; padding: 4px 6px; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 4px; font-size: 8.5px; text-align: right;">
          <div style="font-weight: bold; color: #0284c7; margin-bottom: 2px;">القضايا والإدخالات الفرعية (${subCasesList.length}):</div>
          ${subCasesList.map((sc) => `
            <div style="margin-top: 2px; color: #334155; line-height: 1.4;">
              • <strong>${printEscape(sc.subject || 'قضية مشتقة')}</strong>: <span style="font-weight:bold; color:${(sc.status || '').includes('منجز') ? '#059669' : '#b45309'};">${printEscape(sc.status || 'مستمر')}</span> ${sc.caseNumber ? `(رقم: ${printEscape(sc.caseNumber)})` : ''}
            </div>
          `).join('')}
        </div>
      ` : '';

      return `
        <tr>
          <td class="text-center font-bold">${c.seq || i + 1}</td>
          <td class="text-right whitespace-pre-wrap font-bold">${commName}${subCasesHtml}</td>
          <td class="text-center font-mono font-bold">${order}</td>
          <td class="text-right whitespace-pre-wrap">${members}</td>
          <td class="text-center">${commType}</td>
          <td class="text-right whitespace-pre-wrap">${subject}</td>
          <td class="text-center font-bold ${status.includes('منجز') ? 'status-done' : status.includes('متأخر') ? 'status-delayed' : ''}">${status}</td>
          <td class="text-center whitespace-pre-wrap">${recs}</td>
          <td class="text-center">${approval}</td>
          <td class="text-center font-mono">${repDate}</td>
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
  <title>موقف اللجان التحقيقية والقضايا الإدارية 2026 - طباعة شاملة (المدير العام)</title>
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

    /* 1. Official Top Header (الترويسة الرسمية واللوغو) */
    .official-header {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #1f2c25;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .header-right {
      width: 35%;
      text-align: right;
      font-weight: bold;
      font-size: 12pt;
      line-height: 1.6;
      color: #000;
    }
    .header-center {
      width: 30%;
      display: flex;
      justify-content: center;
      align-items: center;
    }
    .header-center .logo-emblem {
      width: 70px;
      height: 70px;
      object-fit: contain;
      display: block;
      margin: 0 auto;
    }
    .header-left {
      width: 35%;
      text-align: left;
      font-weight: bold;
      font-size: 11pt;
      line-height: 1.6;
      color: #000;
    }

    /* 2. Addressee, Subject & Salutation */
    .addressee-title {
      text-align: center;
      font-size: 15pt;
      font-weight: bold;
      margin-bottom: 6px;
      color: #000;
    }
    .subject-title {
      text-align: center;
      font-size: 14pt;
      font-weight: bold;
      margin-bottom: 16px;
      color: #000;
    }
    .subject-title span {
      border-bottom: 2px solid #000;
      padding-bottom: 3px;
    }
    .salutation-line {
      text-align: right;
      font-size: 13pt;
      font-weight: bold;
      margin-bottom: 10px;
      color: #000;
    }
    .body-paragraph {
      font-size: 13pt;
      text-align: justify;
      line-height: 1.8;
      margin-bottom: 12px;
      color: #000;
    }

    .kpi-summary-strip {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      padding: 6px 12px;
      border-radius: 6px;
      margin-bottom: 12px;
      font-size: 10.5px;
    }
    .kpi-badge strong { color: #12201a; }

    table.comprehensive-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 9px; }
    table.comprehensive-table th, table.comprehensive-table td { border: 1px solid #000 !important; padding: 3.5px 3px; vertical-align: middle; }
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

    .closing-block {
      text-align: center;
      font-size: 13pt;
      font-weight: bold;
      margin-top: 16px;
      margin-bottom: 14px;
      color: #000;
    }

    /* 3. Attachments & Department Director Signature Block */
    .signature-row {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-top: 24px;
      margin-bottom: 30px;
      page-break-inside: avoid;
    }
    .attachments-col {
      text-align: right;
      font-size: 12pt;
      font-weight: bold;
      color: #000;
    }
    .signature-col {
      display: flex;
      justify-content: flex-start;
    }
    .signature-box {
      width: 240px;
      text-align: center;
      font-size: 13pt;
      font-weight: bold;
      line-height: 1.6;
      color: #000;
    }

    /* 4. Fixed Official Footer (نسخة منه الى:) */
    .distribution-section {
      border-top: 1px solid #cbd5e1;
      padding-top: 10px;
      text-align: right;
      font-size: 10.5pt;
      line-height: 1.5;
      color: #000;
      page-break-inside: avoid;
    }
    .distribution-section .dist-title {
      font-weight: bold;
      margin-bottom: 4px;
    }

    .iso-footer {
      margin-top: 16px;
      border-top: 1.5px solid #000;
      padding-top: 4px;
      display: flex;
      justify-content: space-between;
      font-size: 9px;
      font-weight: bold;
      page-break-inside: avoid;
    }
  </style>
</head>
<body>
  <!-- 1. Official Top Header (الترويسة الرسمية واللوغو) -->
  <div class="official-header">
    <div class="header-right">
      <div>وزارة النفط</div>
      <div>شركة توزيع المنتجات النفطية</div>
      <div>قسم التنسيق والمتابعة المركزي</div>
    </div>
    
    <div class="header-center">
      <img class="logo-emblem" src="${OPDC_LOGO_DATA_URL}" alt="شعار شركة توزيع المنتجات النفطية"/>
    </div>
    
    <div class="header-left">
      <div>العدد: </div>
      <div>التاريخ: ${printEscape(currentDate)}</div>
      <div>الموقف: لعام 2026 ${filterText ? `(${printEscape(filterText)})` : ''}</div>
    </div>
  </div>

  <!-- 2. Addressee, Subject & Salutation -->
  <div class="addressee-title">السيد المدير العام المحترم</div>

  <div class="subject-title">
    <span>م/ موقف اللجان التحقيقية والقضايا الإدارية ${filterText ? `- ${printEscape(filterText)} ` : ''}(2026)</span>
  </div>

  <div class="salutation-line">تحية طيبة..</div>

  <div class="body-paragraph">
    نرفق لسيادتكم خلاصة مؤشرات موقف اللجان التحقيقية والدائمية ولجان النزاهة والقضايا الإدارية ${filterText ? `الخاصة بـ (${printEscape(filterText)}) ` : 'في شركتنا '}لعام 2026 وموقف إنجازها، والمبينة تفاصيلها في الجدول أدناه:
  </div>

  <div class="kpi-summary-strip">
    <div class="kpi-badge"><strong>إجمالي اللجان والقضايا:</strong> ${total}</div>
    <div class="kpi-badge"><strong>المنجزة:</strong> <span class="status-done">${completed} (${completedPct}%)</span></div>
    <div class="kpi-badge"><strong>قيد الإجراء:</strong> ${inProgress} (${inProgressPct}%)</div>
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

  <!-- Closing Line -->
  <div class="closing-block">
    للتفضل بالاطلاع.... مع وافر الاحترام.
  </div>

  <!-- 3. Attachments & Department Director Signature Block -->
  <div class="signature-row">
    <div class="attachments-col">
      المرفقات: موقف تفصيلي
    </div>
    <div class="signature-col">
      <div class="signature-box">
        <div style="font-size: 14pt; margin-bottom: 2px;">علي صباح حسن</div>
        <div style="font-size: 11pt; margin-bottom: 2px;">مدير قسم التنسيق والمتابعة المركزي</div>
        <div style="font-size: 11pt; letter-spacing: 1px;">&nbsp;&nbsp;&nbsp;&nbsp; / ${String(currentMonth).padStart(2, '0')} / ${currentYear}</div>
      </div>
    </div>
  </div>

  <!-- 4. Fixed Official Footer (نسخة منه الى:) -->
  <div class="distribution-section">
    <div class="dist-title">نسخة منه الى:</div>
    <div>- مكتب السيد المعاون (الاستاذ فلاح الزاملي) / للتفضل بالاطلاع ...................... مع وافر الاحترام.</div>
    <div>- شعبة متابعة المركزية / للمتابعة......................................................................... لطفا</div>
    <div>- شعبة متابعة الغربية / للمتابعة........................................................................... لطفا</div>
    <div>- شعبة متابعة الجنوبية / للمتابعة......................................................................... لطفا</div>
    <div>- شعبة متابعة الفرات الاوسط / للمتابعة.................................................................. لطفا</div>
    <div>- شعبة الإدارة والحاسبة / للحفظ والارشفة .............................................................. لطفاً</div>
    <div>- شعبة المتابعة اللوجستية / للمتابعة ...................................................................... لطفاً</div>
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
export function printSmartDashboardReport(committees: Array<CommitteeItem & { _isPermanent?: boolean; _normalizedStatus?: string }>) {
  const currentDate = new Date().toLocaleDateString('ar-IQ');
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  const total = committees.length;
  let permanent = 0;
  let temporary = 0;
  let integrity = 0;
  let completed = 0;
  let uncompleted = 0;
  let inProgress = 0;
  let pendingApproval = 0;
  let cancelled = 0;
  let delayed = 0;

  const tempStats = { total: 0, completed: 0, inProgress: 0, delayed: 0, cancelled: 0 };
  const permStats = { total: 0, completed: 0, inProgress: 0, delayed: 0, cancelled: 0 };

  const parseDateMs = (raw?: string): number => {
    const t = String(raw || '').trim();
    if (!t) return 0;
    const dmy = t.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
    if (dmy) {
      const d = Number(dmy[1]);
      const m = Number(dmy[2]);
      let y = Number(dmy[3]);
      if (y < 100) y += 2000;
      const ms = new Date(y, m - 1, d).getTime();
      return isNaN(ms) ? 0 : ms;
    }
    const ymd = t.match(/(\d{4})[\/.-](\d{1,2})[\/.-](\d{1,2})/);
    if (ymd) {
      const ms = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3])).getTime();
      return isNaN(ms) ? 0 : ms;
    }
    return 0;
  };
  const nowMs = Date.now();
  const TWO_MONTHS_MS = 60 * 24 * 60 * 60 * 1000;

  const entityMap: Record<string, { total: number; completed: number; inProgress: number; delayed: number }> = {};

  committees.forEach((c) => {
    const rawStatus = safeText(c.status || c.statusRaw);
    const sLower = rawStatus.toLowerCase();
    const combined = ((c.type || '') + ' ' + (c.name || '') + ' ' + (c.subject || '') + ' ' + (c.issues || '') + ' ' + (c.sheetName || '')).toLowerCase();

    const isPerm = typeof c._isPermanent === 'boolean'
      ? c._isPermanent
      : Boolean(
          (c as any).permanentCommitteeKey ||
          (c as any).permanentCommitteeId ||
          c.category === 'permanent' ||
          combined.includes('دائمية') ||
          combined.includes('دائميه')
        );

    if (isPerm) permanent++;
    else temporary++;

    if (combined.includes('نزاهة') || combined.includes('نزاهه') || (c.followupInquiries || '').includes('نزاهة')) integrity++;

    const normSt = c._normalizedStatus || '';
    const isCompleted = normSt === 'منجز' || (!normSt && (sLower.includes('منجز') || sLower.includes('مكتمل') || sLower.includes('حسم') || Boolean(c.dgApproval && String(c.dgApproval).trim() && !String(c.dgApproval).includes('غير'))));
    const isCancelled = !isCompleted && (normSt === 'ملغاة' || (!normSt && (sLower.includes('ملغاة') || sLower.includes('ملغاه') || sLower.includes('الغاء'))));

    let isDelayed = false;
    if (!isCompleted && !isCancelled) {
      if (normSt === 'متأخر') {
        isDelayed = true;
      } else if (!normSt) {
        const refDateMs = parseDateMs(c.orderDate || (c as any).adminOrderDate || (c as any).referralDate || (c as any).caseDate || c.adminOrderNumberAndDate);
        isDelayed = sLower.includes('متأخر') || sLower.includes('متاخر') || (refDateMs > 0 && nowMs - refDateMs > TWO_MONTHS_MS);
      }
    }

    const bucket = isPerm ? permStats : tempStats;
    bucket.total++;

    if (isCompleted) {
      completed++;
      bucket.completed++;
    } else if (isCancelled) {
      cancelled++;
      bucket.cancelled++;
    } else {
      uncompleted++;
      if (isDelayed) {
        delayed++;
        bucket.delayed++;
      } else {
        inProgress++;
        bucket.inProgress++;
      }
    }

    if (sLower.includes('مصادقة') || (c.legalRecommendations?.includes('رفع التوصيات') && !c.dgApproval)) {
      pendingApproval++;
    }

    const rawWorkplace = (c.workplace || 'مقر الشركة').trim();
    const cleanEntity = rawWorkplace.replace('قسم التنسيق والمتابعة المركزي - ', '').replace('هيأة توزيع ', '').trim();
    if (!entityMap[cleanEntity]) {
      entityMap[cleanEntity] = { total: 0, completed: 0, inProgress: 0, delayed: 0 };
    }
    entityMap[cleanEntity].total++;
    if (isCompleted) {
      entityMap[cleanEntity].completed++;
    } else if (!isCancelled) {
      entityMap[cleanEntity].inProgress++;
      if (isDelayed) entityMap[cleanEntity].delayed++;
    }
  });

  const completedPct = total ? Math.round((completed / total) * 100) : 0;
  const uncompletedPct = total ? Math.round((uncompleted / total) * 100) : 0;
  const pendingPct = total ? Math.round((pendingApproval / total) * 100) : 0;
  const cancelledPct = total ? Math.round((cancelled / total) * 100) : 0;
  const delayedPct = total ? Math.round((delayed / total) * 100) : 0;
  const tempCompletedPct = tempStats.total ? Math.round((tempStats.completed / tempStats.total) * 100) : 0;
  const permCompletedPct = permStats.total ? Math.round((permStats.completed / permStats.total) * 100) : 0;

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
    html, body { width: 100%; direction: rtl; background: #fff; color: #12201a; font-size: 11px; line-height: 1.35; }

    .report-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #12201a; padding-bottom: 8px; margin-bottom: 12px; }
    .header-col-right { text-align: right; width: 30%; }
    .header-col-center { text-align: center; width: 40%; }
    .header-col-left { text-align: left; width: 30%; font-size: 11px; font-weight: bold; }
    .logo-emblem { width: 52px; height: auto; margin: 0 auto 3px auto; display: block; object-fit: contain; }

    .panel-box { background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 12px; padding: 12px; margin-bottom: 12px; page-break-inside: avoid; }
    .panel-title { font-size: 13px; font-weight: 900; margin-bottom: 10px; border-bottom: 1.5px solid #e2e8f0; padding-bottom: 5px; display: flex; justify-content: space-between; }

    .kpi-grid { display: grid; grid-template-columns: repeat(8, 1fr); gap: 7px; margin-bottom: 12px; }
    .kpi-card { border-radius: 8px; padding: 8px 6px; color: #fff; text-align: center; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    .kpi-card.c-all { background: linear-gradient(135deg, #0f766e, #0f766e) !important; }
    .kpi-card.c-perm { background: linear-gradient(135deg, #0d9488, #047857) !important; }
    .kpi-card.c-inv { background: linear-gradient(135deg, #0284c7, #0369a1) !important; }
    .kpi-card.c-integ { background: linear-gradient(135deg, #156c4a, #5b21b6) !important; }
    .kpi-card.c-comp { background: linear-gradient(135deg, #059669, #15803d) !important; }
    .kpi-card.c-uncomp { background: linear-gradient(135deg, #a77613, #b45309) !important; }
    .kpi-card.c-pend { background: linear-gradient(135deg, #156c4a, #10573d) !important; }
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
    .entity-bar-prog { background: #c9951a; height: 100%; }
    .entity-bar-comp { background: #10b981; height: 100%; }

    .footer-stamp { margin-top: 14px; display: flex; justify-content: space-between; font-size: 10.5px; font-weight: bold; border-top: 1.5px solid #12201a; padding-top: 8px; page-break-inside: avoid; }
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
      <img class="logo-emblem" src="${OPDC_LOGO_DATA_URL}" alt="Logo" style="width: 52px; height: 52px; object-fit: contain; margin: 0 auto 3px auto; display: block;"/>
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
        <span class="kpi-label">الإجمالي الكلي</span>
        <div class="kpi-val">${total}</div>
        <div class="kpi-sub">مؤقتة + دائمية</div>
      </div>
      <div class="kpi-card c-inv">
        <span class="kpi-label">لجان مؤقتة</span>
        <div class="kpi-val">${temporary}</div>
        <div class="kpi-sub">أوامر تحقيقية</div>
      </div>
      <div class="kpi-card c-perm">
        <span class="kpi-label">قضايا دائمية</span>
        <div class="kpi-val">${permanent}</div>
        <div class="kpi-sub">لجان دائمية</div>
      </div>
      <div class="kpi-card c-comp">
        <span class="kpi-label">منجزة</span>
        <div class="kpi-val">${completed}</div>
        <div class="kpi-sub">مكتملة (${completedPct}%)</div>
      </div>
      <div class="kpi-card c-uncomp">
        <span class="kpi-label">قيد الإنجاز</span>
        <div class="kpi-val">${inProgress}</div>
        <div class="kpi-sub">مستمرة (${total ? Math.round((inProgress / total) * 100) : 0}%)</div>
      </div>
      <div class="kpi-card" style="background: linear-gradient(135deg, #be123c, #9f1239) !important;">
        <span class="kpi-label">متأخرة (> شهرين)</span>
        <div class="kpi-val">${delayed}</div>
        <div class="kpi-sub">تجاوزت المدة (${delayedPct}%)</div>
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

    <table class="entities-table" style="width:100%; margin-bottom: 10px;">
      <thead>
        <tr>
          <th style="text-align:right;">تصنيف اللجان التحقيقية</th>
          <th>العدد الكلي</th>
          <th style="color:#059669;">المنجزة</th>
          <th style="color:#b45309;">قيد الإنجاز</th>
          <th style="color:#be123c;">المتأخرة (&gt; شهرين)</th>
          <th style="color:#475569;">الملغاة</th>
          <th>نسبة الإنجاز</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="font-weight:900;">اللجان التحقيقية المؤقتة (أوامر إدارية)</td>
          <td style="text-align:center;font-weight:900;">${tempStats.total}</td>
          <td style="text-align:center;font-weight:900;color:#059669;">${tempStats.completed}</td>
          <td style="text-align:center;font-weight:900;color:#b45309;">${tempStats.inProgress}</td>
          <td style="text-align:center;font-weight:900;color:#be123c;">${tempStats.delayed}</td>
          <td style="text-align:center;font-weight:900;color:#475569;">${tempStats.cancelled}</td>
          <td style="text-align:center;font-weight:900;">${tempCompletedPct}%</td>
        </tr>
        <tr>
          <td style="font-weight:900;">قضايا اللجان التحقيقية الدائمية</td>
          <td style="text-align:center;font-weight:900;">${permStats.total}</td>
          <td style="text-align:center;font-weight:900;color:#059669;">${permStats.completed}</td>
          <td style="text-align:center;font-weight:900;color:#b45309;">${permStats.inProgress}</td>
          <td style="text-align:center;font-weight:900;color:#be123c;">${permStats.delayed}</td>
          <td style="text-align:center;font-weight:900;color:#475569;">${permStats.cancelled}</td>
          <td style="text-align:center;font-weight:900;">${permCompletedPct}%</td>
        </tr>
        <tr style="background:#f1f5f9;">
          <td style="font-weight:900;">المجموع الكلي الموحد (الدائمية + المؤقتة)</td>
          <td style="text-align:center;font-weight:900;">${total}</td>
          <td style="text-align:center;font-weight:900;color:#059669;">${completed}</td>
          <td style="text-align:center;font-weight:900;color:#b45309;">${inProgress}</td>
          <td style="text-align:center;font-weight:900;color:#be123c;">${delayed}</td>
          <td style="text-align:center;font-weight:900;color:#475569;">${cancelled}</td>
          <td style="text-align:center;font-weight:900;color:#0284c7;">${completedPct}%</td>
        </tr>
      </tbody>
    </table>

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
              <div class="status-bar-fill" style="width: ${uncompletedPct}%; background: #c9951a;"></div>
            </div>
            <span class="status-bar-count" style="color: #a77613;">${uncompleted} (${uncompletedPct}%)</span>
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
              <div class="status-bar-fill" style="width: ${pendingPct}%; background: #23855c;"></div>
            </div>
            <span class="status-bar-count" style="color: #156c4a;">${pendingApproval} (${pendingPct}%)</span>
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
                  <td class="text-center font-bold" style="color: #a77613;">${data.inProgress}</td>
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

export interface PrintSynchronizedOptions {
  mode: 'investigative' | 'permanent' | 'unified';
  title: string;
  subtitle?: string;
  entity?: string;
  permanentData?: {
    title: string;
    headName: string;
    orderNo: string;
    orderDate: string;
    entity: string;
    members?: string;
  };
  filterPeriod?: string;
  date?: string;
  docNumber?: string;
}

/**
 * طباعة تقرير PDF متزامن بدقة مع التبويب النشط:
 * - اللجان التحقيقية المؤقتة (الأوامر الإدارية لسنة 2026 بفتراتها)
 * - أو أي لجنة دائمية من الـ 16 لجنة بكافة قضاياها
 * - أو السجل المركزي الموحد
 */
export function printSynchronizedPdfReport(
  committees: CommitteeItem[],
  options: PrintSynchronizedOptions
) {
  const currentDate = options.date || new Date().toLocaleDateString('ar-IQ');
  const docNumber = options.docNumber || '';
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  const total = committees.length;
  let completed = 0;
  let inProgress = 0;
  let delayed = 0;

  committees.forEach((c) => {
    const rawStatus = safeText(c.status || c.statusRaw).toLowerCase();
    if (rawStatus.includes('منجز') || rawStatus.includes('مكتمل')) {
      completed++;
    } else {
      inProgress++;
      if (rawStatus.includes('متأخر') || rawStatus.includes('متاخر')) delayed++;
    }
  });

  const completedPct = total ? Math.round((completed / total) * 100) : 0;
  const inProgressPct = total ? Math.round((inProgress / total) * 100) : 0;

  let reportTitle = options.title || 'موقف اللجان التحقيقية والقضايا الإدارية';
  let subjectText = 'م/ موقف اللجان التحقيقية والقضايا الإدارية (2026)';
  if (options.mode === 'investigative') {
    reportTitle = `موقف الأوامر الإدارية واللجان التحقيقية المؤقتة لعام 2026 ${options.filterPeriod ? `(${options.filterPeriod})` : ''}`;
    subjectText = `م/ موقف الأوامر الإدارية واللجان التحقيقية المؤقتة ${options.filterPeriod ? `(${options.filterPeriod})` : ''}`;
  } else if (options.mode === 'permanent' && options.permanentData) {
    reportTitle = options.permanentData.title;
    subjectText = `م/ موقف وقضايا ${options.permanentData.title}`;
  }

  const rowsHtml = committees
    .map((c, i) => {
      const order = printEscape(
        c.adminOrderNumberAndDate ||
          (c.adminOrderNumber ? `${c.adminOrderNumber} في ${c.adminOrderDate || ''}` : c.orderNumber || '-')
      );
      const members = printEscape(c.headAndMembers || (c.headName ? `${c.headName} / ${c.workplace || ''}` : '-'));
      const commName = printEscape(c.name || c.subject || '-');
      const subject = printEscape(c.subject || c.name || '-');
      const status = printEscape(c.status || c.statusRaw || 'مستمر');
      const recs = printEscape(c.legalRecommendations || '-');
      const approval = printEscape(c.dgApproval || '-');
      const orderIssued = printEscape(c.orderIssued || '-');
      const inquiries = printEscape(c.followupInquiries || '-');
      const response = printEscape(c.headResponse || '-');
      const notes = printEscape(c.notes || c.delayReasons || '-');
      const workplace = printEscape(c.workplace || '-');

      const isDone = status.includes('منجز');
      const isDelayed = status.includes('متأخر');

      return `
        <tr>
          <td class="text-center font-bold">${c.seq || i + 1}</td>
          <td class="text-right whitespace-pre-wrap font-bold">${commName}</td>
          <td class="text-center font-mono">${order}</td>
          <td class="text-right whitespace-pre-wrap">${members}</td>
          <td class="text-right whitespace-pre-wrap">${subject}</td>
          <td class="text-center font-bold ${isDone ? 'status-done' : isDelayed ? 'status-delayed' : 'status-progress'}">${status}</td>
          <td class="text-right whitespace-pre-wrap">${inquiries}</td>
          <td class="text-right whitespace-pre-wrap">${response}</td>
          <td class="text-center">${recs}</td>
          <td class="text-center">${approval}</td>
          <td class="text-center font-mono">${orderIssued}</td>
          <td class="text-right whitespace-pre-wrap">${notes}</td>
          <td class="text-center">${workplace}</td>
        </tr>
      `;
    })
    .join('');

  const permBannerHtml = options.permanentData
    ? `
      <div style="background: #f8fafc; border: 1.5px solid #0284c7; border-radius: 8px; padding: 10px 16px; margin-bottom: 14px;">
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin-bottom: 6px;">
          <h3 style="font-size: 13pt; font-weight: 900; color: #12201a;">${printEscape(options.permanentData.title)}</h3>
          <span style="background: #e0f2fe; color: #0369a1; padding: 2px 10px; border-radius: 9999px; font-weight: bold; font-size: 10pt;">لجنة تحقيقية دائمية</span>
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 16px; font-size: 10.5pt; color: #334155;">
          <div><strong>رئيس اللجنة:</strong> ${printEscape(options.permanentData.headName || '-')}</div>
          <div><strong>أمر التشكيل:</strong> <span style="font-family: monospace;">${printEscape(options.permanentData.orderNo || '-')} ${options.permanentData.orderDate ? `في ${printEscape(options.permanentData.orderDate)}` : ''}</span></div>
          <div><strong>المقر / الفرع:</strong> ${printEscape(options.permanentData.entity || '-')}</div>
          <div><strong>إجمالي القضايا:</strong> <strong style="color: #0284c7;">${total} قضية</strong></div>
        </div>
      </div>
    `
    : '';

  const html = `<!doctype html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>${printEscape(reportTitle)}</title>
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
    html, body { width: 100%; direction: rtl; background: #fff; color: #000; font-size: 10.5px; line-height: 1.35; }
    
    .official-header {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #12201a;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .header-right { width: 35%; text-align: right; font-weight: bold; font-size: 11pt; line-height: 1.5; color: #000; }
    .header-center { width: 30%; display: flex; justify-content: center; align-items: center; }
    .header-center .logo-emblem { width: 68px; height: 68px; object-fit: contain; }
    .header-left { width: 35%; text-align: left; font-weight: bold; font-size: 10.5pt; line-height: 1.5; color: #000; }
    
    .addressee-title { text-align: center; font-size: 14pt; font-weight: 900; margin-bottom: 4px; color: #000; }
    .subject-title { text-align: center; font-size: 13pt; font-weight: 900; margin-bottom: 12px; color: #000; }
    .subject-title span { border-bottom: 2px solid #000; padding-bottom: 2px; }
    
    .kpi-strip {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      padding: 5px 12px;
      border-radius: 6px;
      margin-bottom: 12px;
      font-size: 10pt;
    }
    .status-done { color: #047857; font-weight: bold; }
    .status-delayed { color: #b91c1c; font-weight: bold; }
    .status-progress { color: #b45309; font-weight: bold; }
    
    table.data-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 9.5px; }
    table.data-table th, table.data-table td { border: 1px solid #000 !important; padding: 4px 3px; vertical-align: middle; }
    table.data-table th { background-color: #e2e8f0 !important; font-weight: 900; text-align: center; font-size: 10px; }
    table.data-table thead { display: table-header-group; }
    table.data-table tfoot { display: table-footer-group; }
    table.data-table tr { page-break-inside: avoid; }
    
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .font-bold { font-weight: bold; }
    .font-mono { font-family: monospace; font-size: 10px; }
    .whitespace-pre-wrap { white-space: pre-wrap; word-break: break-word; }
    
    .signature-row {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-top: 18px;
      margin-bottom: 20px;
      page-break-inside: avoid;
    }
    .signature-box {
      width: 250px;
      text-align: center;
      font-size: 12pt;
      font-weight: bold;
      line-height: 1.5;
    }
    
    .distribution-section {
      border-top: 1px solid #cbd5e1;
      padding-top: 6px;
      text-align: right;
      font-size: 9pt;
      line-height: 1.4;
      color: #334155;
      page-break-inside: avoid;
    }
    .iso-footer {
      margin-top: 10px;
      border-top: 1px solid #000;
      padding-top: 4px;
      display: flex;
      justify-content: space-between;
      font-size: 8.5px;
      font-weight: bold;
      page-break-inside: avoid;
    }
  </style>
</head>
<body>
  <div class="official-header">
    <div class="header-right">
      <div>وزارة النفط</div>
      <div>شركة توزيع المنتجات النفطية</div>
      <div>قسم التنسيق والمتابعة المركزي</div>
      <div style="font-size: 9.5pt; color: #475569;">شعبة المتابعة اللوجستية / وحدة اللجان</div>
    </div>
    
    <div class="header-center">
      <img class="logo-emblem" src="${OPDC_LOGO_DATA_URL}" alt="شعار شركة توزيع المنتجات النفطية"/>
    </div>
    
    <div class="header-left">
      <div>العدد: ${printEscape(docNumber || 'م.ل /')}</div>
      <div>التاريخ: ${printEscape(currentDate)}</div>
      <div>الموقف: معتمد لعام 2026</div>
    </div>
  </div>

  <div class="addressee-title">السيد المدير العام المحترم</div>
  <div class="subject-title">
    <span>${printEscape(subjectText)}</span>
  </div>

  ${permBannerHtml}

  <div class="kpi-strip">
    <div><strong>إجمالي السجلات والقضايا:</strong> ${total}</div>
    <div><strong>المنجزة:</strong> <span class="status-done">${completed} (${completedPct}%)</span></div>
    <div><strong>المستمرة (قيد الإجراء):</strong> <span class="status-progress">${inProgress} (${inProgressPct}%)</span></div>
    <div><strong>المتأخرة:</strong> <span class="status-delayed">${delayed}</span></div>
  </div>

  <table class="data-table">
    <thead>
      <tr>
        <th style="width: 3%;">ت</th>
        <th style="width: 14%;">اسم اللجنة</th>
        <th style="width: 8%;">رقم وتاريخ<br/>أمر التشكيل</th>
        <th style="width: 14%;">رئيس وأعضاء اللجنة</th>
        <th style="width: 17%;">الموضوع ورقم كتاب الإحالة</th>
        <th style="width: 6%;">الحالة</th>
        <th style="width: 7%;">إجراءاتنا<br/>(المتابعة)</th>
        <th style="width: 7%;">إجابات رؤساء<br/>اللجان</th>
        <th style="width: 6%;">رفع التوصيات<br/>للقانونية</th>
        <th style="width: 5%;">المصادقة</th>
        <th style="width: 5%;">أمر التوصيات</th>
        <th style="width: 4%;">ملاحظات</th>
        <th style="width: 4%;">المقر / الفرع</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <div style="text-align: center; font-size: 11pt; font-weight: bold; margin-top: 10px; margin-bottom: 8px;">
    للتفضل بالاطلاع.... مع وافر الاحترام والتقدير.
  </div>

  <div class="signature-row">
    <div style="text-align: right; font-size: 10.5pt; font-weight: bold;">
      المرفقات: موقف تفصيلي بالوثائق
    </div>
    <div>
      <div class="signature-box">
        <div style="font-size: 13pt; margin-bottom: 2px;">علي صباح حسن</div>
        <div style="font-size: 10.5pt; margin-bottom: 2px;">مدير قسم التنسيق والمتابعة المركزي</div>
        <div style="font-size: 10pt; letter-spacing: 1px;">&nbsp;&nbsp;&nbsp;&nbsp; / ${String(currentMonth).padStart(2, '0')} / ${currentYear}</div>
      </div>
    </div>
  </div>

  <div class="distribution-section">
    <strong>نسخة منه إلى:</strong>
    <div>- مكتب السيد المعاون (الاستاذ فلاح الزاملي) / للتفضل بالاطلاع... مع الاحترام.</div>
    <div>- شعبة المتابعة اللوجستية / للمتابعة وحفظ السجلات... لطفاً.</div>
  </div>

  <div class="iso-footer">
    <div>Doc. No. IMS/04/F2 &nbsp;&nbsp;|&nbsp;&nbsp; Revision No.: 02 &nbsp;&nbsp;|&nbsp;&nbsp; Revision Date: 2026</div>
    <div>شعبة المتابعة اللوجستية / وحدة اللجان التحقيقية والدائمية</div>
  </div>
</body>
</html>`;

  printHtmlViaIframe(html);
}

export const KNOWN_COMMITTEE_ENTITIES = [
  'الهيأة القانونية',
  'هيأة الشؤون القانونية',
  'هيأة التفتيش',
  'هيأة التجهيز',
  'الهيأة الهندسية',
  'هيأة الشؤون الهندسية',
  'هيأة النقل',
  'هيأة توزيع بغداد',
  'الهيأة المالية',
  'هيأة الشؤون المالية',
  'هيأة الدراسات والتخطيط والمتابعة',
  'هيأة الدراسات',
  'هيأة المواد',
  'قسم الرقابة والتدقيق الداخلي',
  'قسم القياس والمعايرة المركزي',
  'قسم الإعلام المركزي',
  'قسم التنسيق والمتابعة المركزي',
  'هيأة توزيع الجنوب',
  'هيأة توزيع الفرات الأوسط',
  'هيأة توزيع الشمال والغربية',
  'فرع نينوى',
  'فرع كركوك',
  'فرع البصرة',
  'فرع ذي قار',
  'فرع ميسان',
  'فرع واسط',
  'فرع النجف الاشرف',
  'فرع النجف الأشرف',
  'فرع كربلاء المقدسة',
  'فرع بابل',
  'فرع الديوانية',
  'فرع المثنى',
  'فرع الانبار',
  'فرع الأنبار',
  'فرع صلاح الدين',
  'فرع ديالى',
  'شركة خطوط الانابيب النفطية',
  'شعبة المتابعة اللوجستية',
  'شعبة المتابعة المركزية',
];

const EXPLICIT_HEAD_ROLE_REGEX = /(?:رئيس\s*(?:ال)?لجن[ةه]|ر\.?\s*اللجن[ةه]|(?:\/|-|\s)رئيساً(?:\s|$)|(?:\/|-|\s)رئيسا(?:\s|$)|رئيس\s*ومقرر)/i;

export function extractHeadMemberLine(membersList: string[] | string): string {
  let rawLines: string[] = [];
  if (Array.isArray(membersList)) {
    rawLines = membersList.flatMap((m) => String(m || '').split(/[\n\r]+|\s*---+\s*|\s*--+\s*/));
  } else if (typeof membersList === 'string') {
    rawLines = membersList.split(/[\n\r]+|\s*---+\s*|\s*--+\s*/);
  }
  const segments: string[] = [];
  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    // إذا كان السطر يحتوي على رئيس اللجنة متبوعاً بأعضاء في نفس السطر، نقطع عند نهاية صفة رئيس اللجنة (وليس المسميات الوظيفية مثل رئيس مهندسين)
    const headEndMatch = trimmed.match(/^(.*?(?:رئيس\s*(?:ال)?لجن[ةه]|ر\.?\s*اللجن[ةه]|رئيساً|رئيسا))(?:\s+|$)/i);
    if (headEndMatch && headEndMatch[1] && !/رئيس\s+(?:مهندسين|ملاحظين|مبرمجين|فنيين|أبحاث|ابحاث|شعبة|قسم|مشاورين)/i.test(headEndMatch[1])) {
      segments.push(headEndMatch[1].trim());
    } else {
      segments.push(trimmed);
    }
  }
  if (segments.length === 0) return '';
  // البحث أولاً عن المقطع المحتوي على صفة رئيس اللجنة صراحةً (بدون الخلط مع ألقاب مثل رئيس مهندسين أو رئيس ملاحظين)
  const headLine = segments.find((l) => EXPLICIT_HEAD_ROLE_REGEX.test(l));
  if (headLine) return headLine;
  // إن لم يُكتب وصف صريح، فالسطر الأول يمثل رئيس اللجنة عرفاً
  const firstLine = segments[0];
  if (firstLine.includes('عضو') && !EXPLICIT_HEAD_ROLE_REGEX.test(firstLine)) {
    const beforeMember = firstLine.split(/\s+[^\s/]+\s*\/.*?عضو/)[0];
    return (beforeMember || firstLine).trim();
  }
  return firstLine;
}

/**
 * استخراج الجهة أو الفرع التابع له رئيس اللجنة حصراً من سطر رئيس اللجنة
 * (لا يعتمد على الأعضاء الآخرين ولا على نص الموضوع لمنع ظهور لجان لجهات غير تابعة لرئيس اللجنة)
 */
export function detectEntityFromHeadLineOnly(headText: string): string {
  if (!headText) return '';
  const clean = headText.trim();
  if (!clean) return '';

  for (const ent of KNOWN_COMMITTEE_ENTITIES) {
    if (clean.includes(ent)) return ent;
  }

  // فحص فروع المحافظات في سطر رئيس اللجنة
  const branchNames = [
    { kw: 'نينوى', label: 'فرع نينوى' },
    { kw: 'كركوك', label: 'فرع كركوك' },
    { kw: 'البصرة', label: 'فرع البصرة' },
    { kw: 'البصره', label: 'فرع البصرة' },
    { kw: 'ذي قار', label: 'فرع ذي قار' },
    { kw: 'ميسان', label: 'فرع ميسان' },
    { kw: 'واسط', label: 'فرع واسط' },
    { kw: 'النجف', label: 'فرع النجف الأشرف' },
    { kw: 'كربلاء', label: 'فرع كربلاء المقدسة' },
    { kw: 'بابل', label: 'فرع بابل' },
    { kw: 'الديوانية', label: 'فرع الديوانية' },
    { kw: 'الديوانيه', label: 'فرع الديوانية' },
    { kw: 'المثنى', label: 'فرع المثنى' },
    { kw: 'الانبار', label: 'فرع الأنبار' },
    { kw: 'الأنبار', label: 'فرع الأنبار' },
    { kw: 'صلاح الدين', label: 'فرع صلاح الدين' },
    { kw: 'ديالى', label: 'فرع ديالى' },
  ];
  for (const b of branchNames) {
    if (clean.includes(b.kw)) return b.label;
  }

  if (clean.includes('القانونية') || clean.includes('القانونيه') || clean.includes('قانوني')) {
    if (clean.includes('هيأة') || clean.includes('هيئة') || clean.includes('الهيأة') || clean.includes('الهيئة') || clean.includes('الشؤون القانونية')) {
      return 'الهيأة القانونية';
    }
  }
  if (clean.includes('المالية') || clean.includes('الماليه')) {
    if (clean.includes('هيأة') || clean.includes('هيئة') || clean.includes('الهيأة') || clean.includes('الهيئة') || clean.includes('الشؤون المالية')) {
      return 'الهيأة المالية';
    }
  }
  if (clean.includes('التفتيش')) return 'هيأة التفتيش';
  if (clean.includes('التجهيز')) return 'هيأة التجهيز';
  if (clean.includes('الهندسية') || clean.includes('الهندسيه')) return 'الهيأة الهندسية';
  if (clean.includes('توزيع بغداد') || clean.includes('فرع بغداد')) return 'هيأة توزيع بغداد';
  if (clean.includes('النقل') || clean.includes('نقل المنتجات')) return 'هيأة النقل';
  if (clean.includes('الدراسات')) return 'هيأة الدراسات والتخطيط والمتابعة';
  if (clean.includes('المواد')) return 'هيأة المواد';
  if (clean.includes('الرقابة') || clean.includes('الرقابه') || clean.includes('التدقيق')) return 'قسم الرقابة والتدقيق الداخلي';
  if (clean.includes('القياس والمعايرة')) return 'قسم القياس والمعايرة المركزي';
  if (clean.includes('الإعلام') || clean.includes('الاعلام')) return 'قسم الإعلام المركزي';
  if (clean.includes('قسم التنسيق') || clean.includes('التنسيق والمتابعة')) return 'قسم التنسيق والمتابعة المركزي';

  return '';
}

export function detectCommitteeEntity(membersList: string[], _subject?: string): string {
  // مقر الفرع أو الهيأة يتبع رئيس اللجنة حصراً (لا نعتمد على نص الموضوع حتى لا تُنسب لجنة للجهة المحقق معها)
  const headText = extractHeadMemberLine(membersList);
  const fromHead = detectEntityFromHeadLineOnly(headText);
  if (fromHead) return fromHead;

  if (headText && (headText.includes('مقر الشركة') || headText.includes('الشركة'))) {
    return 'قسم التنسيق والمتابعة المركزي';
  }

  return 'قسم التنسيق والمتابعة المركزي';
}

export function extractCommitteeHeadName(membersList: string[]): string {
  if (!membersList || membersList.length === 0) return '';
  const first = membersList[0].trim();
  if (first.includes('/')) {
    return first.split('/')[0].trim();
  }
  return first.split('\n')[0].trim();
}

export function normalizeCommitteeStatus(
  st?: string,
  rec?: string,
  notes?: string,
  replies?: string,
  extra?: { name?: string; subject?: string; seq?: number | string; orderNo?: string }
): string {
  const s = String(st || '').trim();
  const r = String(rec || '').trim();
  const n = String(notes || '').trim();
  const rep = String(replies || '').trim();

  // 1. فحص الإلغاء الذكي (لجان وأوامر ملغاة أو انتفاء الحاجة)
  if (
    s.includes('ملغاة') ||
    s.includes('ملغاه') ||
    s.includes('ملغي') ||
    s.includes('ملغى') ||
    s.includes('الغاء التحقيق') ||
    s.includes('إلغاء التحقيق') ||
    s.includes('الغاء اللجنة') ||
    s.includes('إلغاء اللجنة') ||
    s.includes('الغاء الامر') ||
    s.includes('إلغاء الامر')
  ) {
    return 'ملغاة';
  }

  const cancelKeywords = [
    'تم الغاء اللجنة',
    'تم إلغاء اللجنة',
    'تم الغاء التحقيق',
    'تم إلغاء التحقيق',
    'تم الغاء اللجنتين',
    'تم إلغاء اللجنتين',
    'الغاء اللجنة بموجب',
    'إلغاء اللجنة بموجب',
    'الغاء اللجنتين بموجب',
    'إلغاء اللجنتين بموجب',
    'تم الغاء اللجنة التحقيقية',
    'الطلب لالغاء الامر الاداري',
    'الطلب لإلغاء الامر الاداري',
    'انتفاء الحاجة للجنة',
    'انتفاء الحاجة للقضية',
    'حفظ وانتفاء الحاجة',
    'لالغاء الامر الاداري الخاص باللجنة',
    'لإلغاء الامر الاداري الخاص باللجنة',
  ];

  for (const kw of cancelKeywords) {
    if (n.includes(kw) || rep.includes(kw) || s.includes(kw)) {
      return 'ملغاة';
    }
  }

  if (extra?.seq === 98 || (extra?.orderNo === '17936' && (n.includes('28345') || s.includes('28345')))) {
    return 'ملغاة';
  }

  // 2. فحص الإنجاز الذكي (لجان منجزة)
  if (s.includes('منجز') || s.includes('مكتمل') || s.includes('منجزة')) return 'منجز';
  if (r.includes('تم رفع التوصيات') || r.includes('رفع التوصيات') || r.includes('منجز')) return 'منجز';
  if (rep.includes('منجز') || rep.includes('منجزة') || rep.includes('تم انجاز المهمة') || rep.includes('تم الانجاز')) return 'منجز';

  // 3. قيد التحقيق والمتأخرة
  if (s.includes('قيد التحقيق') || r.includes('قيد التحقيق') || rep.includes('قيد التحقيق')) return 'قيد التحقيق';
  if (s.includes('متأخر') || s.includes('متاخر')) return 'متأخر';

  return 'مستمر';
}

export async function parseCommitteesExcelFile(input: File | ArrayBuffer | Uint8Array): Promise<CommitteeItem[]> {
  let buffer: ArrayBuffer;
  if (typeof (input as any).arrayBuffer === 'function') {
    buffer = await (input as File).arrayBuffer();
  } else {
    buffer = input as ArrayBuffer;
  }

  const XLSX = await loadXLSX();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  if (!wb.SheetNames || wb.SheetNames.length === 0) return [];

  const parseDateCell = (v: any): string => {
    if (!v) return '';
    if (v instanceof Date) {
      const y = v.getFullYear();
      const m = String(v.getMonth() + 1).padStart(2, '0');
      const d = String(v.getDate()).padStart(2, '0');
      return `${y}/${m}/${d}`;
    }
    if (typeof v === 'number') {
      const d = (XLSX as any).SSF?.parse_date_code ? (XLSX as any).SSF.parse_date_code(v) : null;
      if (d) {
        return `${d.y}/${String(d.m).padStart(2, '0')}/${String(d.d).padStart(2, '0')}`;
      }
    }
    const str = String(v).trim();
    if (str.includes('T') && str.includes('-')) {
      const dt = new Date(str);
      if (!isNaN(dt.getTime())) {
        return `${dt.getFullYear()}/${String(dt.getMonth() + 1).padStart(2, '0')}/${String(dt.getDate()).padStart(2, '0')}`;
      }
    }
    return str;
  };

  const determineCategory = (sheetName: string, name: string, subject: string) => {
    const cleanSh = sheetName.trim();
    const hasOrdinalNum = /(?:اولى|أولى|الاولى|الأولى|ثاني[ةه]|الثاني[ةه]|ثالث[ةه]|الثالث[ةه]|رابع[ةه]|الرابع[ةه]|خامس[ةه]|الخامس[ةه]|سادس[ةه]|السادس[ةه]|\b[1-6]\b)/.test(cleanSh + ' ' + name);
    const matched = PERM_COMMITTEE_DEFINITIONS.find(
      (d) =>
        !(d.key === 'perm_baghdad' && hasOrdinalNum) &&
        (d.sheetName.trim() === cleanSh || (d.pattern && d.pattern.test(cleanSh)))
    );
    if (matched) {
      let cat = 'permanent';
      if (matched.key.includes('nazaha')) cat = 'integrity';
      else if (matched.key.includes('shortage')) cat = 'shortages';
      else if (matched.key.includes('transport')) cat = 'transport';
      else if (matched.key.includes('gprs')) cat = 'gprs';
      else if (matched.key.includes('baghdad')) cat = 'central_baghdad';
      return {
        category: cat,
        label: matched.title,
        type: 'دائمية',
        permanentKey: matched.key,
        permanentTitle: matched.title,
        isTemporary: false,
      };
    }

    const s = (cleanSh + ' ' + name + ' ' + subject).toLowerCase();
    if (cleanSh.includes('نزاهة') || s.includes('نزاهة')) return { category: 'integrity', label: 'قضايا النزاهة', type: 'نزاهة', isTemporary: false };
    if (cleanSh.includes('نقوصات') || s.includes('نقوصات')) return { category: 'shortages', label: 'لجان النقوصات', type: 'نقوصات', isTemporary: false };
    if (cleanSh.toLowerCase().includes('gprs') || s.includes('تعقب') || s.includes('gprs')) return { category: 'gprs', label: 'أجهزة التعقب GPRS', type: 'GPRS', isTemporary: false };
    if (cleanSh.includes('نقل') || s.includes('هيأة النقل')) return { category: 'transport', label: 'لجان هيأة النقل', type: 'نقل', isTemporary: false };
    if (cleanSh.includes('مركزية') || cleanSh.includes('بغداد') || s.includes('توزيع بغداد')) {
      return {
        category: 'central_baghdad',
        label: cleanSh || name || 'مركزية بغداد',
        type: 'دائمية',
        permanentTitle: cleanSh && cleanSh !== 'ورقة1' ? cleanSh : (name || undefined),
        isTemporary: false,
      };
    }
    if (cleanSh.includes('دائمية') || s.includes('دائمية')) return { category: 'permanent', label: 'لجان دائمية', type: 'دائمية', isTemporary: false };
    return { category: 'investigative', label: 'أوامر إدارية تحقيقية', type: 'تحقيقية', isTemporary: true };
  };

  const cleanHeader = (s: any) =>
    String(s || '')
      .replace(/\s+/g, ' ')
      .replace(/[إأآا]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .trim()
      .toLowerCase();

  const safeStr = (v: any) => String(v ?? '').trim();

  const committees: CommitteeItem[] = [];
  let globalSeq = 1;

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;

    const rawRows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false });
    if (!rawRows || rawRows.length === 0) continue;

    // Find header row (search first 15 rows)
    let headerIdx = -1;
    for (let i = 0; i < Math.min(15, rawRows.length); i++) {
      const r = rawRows[i] || [];
      const text = r.map(cleanHeader).join(' ');
      if (
        (text.includes('الامر') && text.includes('اللجنه')) ||
        text.includes('اسم اللجنه') ||
        (text.includes('رقم الامر') && text.includes('تاريخ الامر')) ||
        (text === 'ت' || text.startsWith('ت '))
      ) {
        headerIdx = i;
        break;
      }
    }

    if (headerIdx === -1) headerIdx = 0;
    const headerRow = (rawRows[headerIdx] || []).map(cleanHeader);

    // Identify column indices (أولوية صريحة لعمود الموضوع/المهام قبل عمود كتاب الإحالة حتى لا يُقرأ رقم الإحالة بدلاً من موضوع اللجنة)
    let colSeq = headerRow.findIndex((h) => h === 'ت' || h.includes('تسلسل') || h === 'الرقم');
    let colName = headerRow.findIndex((h) => h.includes('اسم اللجنه'));
    let colOrderNo = headerRow.findIndex((h) => (h.includes('رقم الامر') || (h.includes('رقم') && h.includes('احال'))) && !h.includes('تاريخ'));
    let colOrderDate = headerRow.findIndex((h) => h.includes('تاريخ الامر') || (h.includes('تاريخ') && h.includes('احال')));
    let colOrderCombo = headerRow.findIndex((h) => h.includes('رقم وتاريخ') || (h.includes('رقم الامر') && h.includes('تاريخ')) || (h.includes('كتاب الاحاله') && !h.includes('موضوع')));
    let colMembers = headerRow.findIndex((h) => (h.includes('رئيس') && h.includes('اعضاء')) || h.includes('اسماء رئيس'));
    let colSubject = headerRow.findIndex((h) => h.includes('موضوع') || h.includes('مهام') || h.includes('محور'));
    if (colSubject === -1) {
      colSubject = headerRow.findIndex((h) => h.includes('كتاب الاحاله'));
    }
    let colProcedures = headerRow.findIndex((h) => h.includes('اجراءاتنا') || h.includes('استفسارات'));
    let colReplies = headerRow.findIndex((h) => h.includes('اجابات') || h.includes('اجابه رئيس'));
    let colStatus = headerRow.findIndex((h) => h.includes('حاله اللجنه') || h.includes('حاله انجاز') || h === 'الحاله');
    let colRecs = headerRow.findIndex((h) => h.includes('التوصيات') && !h.includes('صدر') && !h.includes('امر'));
    let colApproval = headerRow.findIndex((h) => h.includes('المصادقه'));
    let colOrderIssued = headerRow.findIndex((h) => h.includes('صدر الامر') || h.includes('امر التوصيات') || h.includes('بالتوصيات') || h.includes('صدر الامر الاداري'));
    let colNotes = headerRow.findIndex((h) => h.includes('ملاحظات') || h.includes('اسباب التاخير'));
    let colWorkplace = headerRow.findIndex(
      (h) =>
        !h.includes('توصيات') &&
        !h.includes('رفع') &&
        !h.includes('قانوني') &&
        (h.includes('اسم الهياه') ||
          h.includes('اسم الفرع') ||
          h.includes('الفرع') ||
          h.includes('الجهه') ||
          h.includes('مقر العمل') ||
          h === 'الهياه' ||
          h === 'الهيئة')
    );

    // Default fallbacks based on standard positions if not found by header
    if (colSeq === -1) colSeq = 0;
    if (colName === -1) colName = 1;
    if (colOrderNo === -1 && colOrderCombo === -1) colOrderNo = 2;
    if (colOrderDate === -1 && colOrderCombo === -1) colOrderDate = 3;
    if (colMembers === -1) colMembers = 4;
    if (colSubject === -1) colSubject = 5;
    if (colProcedures === -1) colProcedures = 6;
    if (colReplies === -1) colReplies = 7;
    if (colStatus === -1) colStatus = 8;
    if (colRecs === -1) colRecs = 9;
    if (colApproval === -1) colApproval = 10;
    if (colOrderIssued === -1) colOrderIssued = 11;
    if (colNotes === -1) colNotes = 12;

    let currentSection = '';
    let currentCommName = '';
    let currentOrderNo = '';
    let currentOrderDate = '';
    let currentMembers = '';

    const cleanSheet = sheetName.trim();
    const displaySheetName = cleanSheet === 'ورقة1' ? 'الأوامر الإدارية (ورقة1)' : cleanSheet;

    for (let r = headerIdx + 1; r < rawRows.length; r++) {
      const row = rawRows[r] || [];
      if (!row.some((cell) => safeStr(cell) !== '')) continue;

      const cSeq = safeStr(colSeq >= 0 ? row[colSeq] : '');
      const cName = safeStr(colName >= 0 ? row[colName] : '');
      const rawOrderNo = colOrderNo >= 0 ? row[colOrderNo] : '';
      const rawOrderDate = colOrderDate >= 0 ? row[colOrderDate] : '';
      const cOrderNo = safeStr(rawOrderNo);
      const cOrderDate = parseDateCell(rawOrderDate);
      const cOrderCombo = safeStr(colOrderCombo >= 0 ? row[colOrderCombo] : '');
      const cMembers = safeStr(colMembers >= 0 ? row[colMembers] : '');
      const cSubject = safeStr(colSubject >= 0 ? row[colSubject] : '');
      const cProc = safeStr(colProcedures >= 0 ? row[colProcedures] : '');
      const cReplies = safeStr(colReplies >= 0 ? row[colReplies] : '');
      const cStatus = safeStr(colStatus >= 0 ? row[colStatus] : '');
      const cRecs = safeStr(colRecs >= 0 ? row[colRecs] : '');
      const cApproval = safeStr(colApproval >= 0 ? row[colApproval] : '');
      const cOrderIssued = safeStr(colOrderIssued >= 0 ? row[colOrderIssued] : '');
      const cNotes = safeStr(colNotes >= 0 ? row[colNotes] : '');
      const rawWorkplace = safeStr(colWorkplace >= 0 ? row[colWorkplace] : '');
      const isInvalidEntity = (val: string) => {
        if (!val) return true;
        const v = val.trim();
        return (
          v === 'تم رفع التوصيات' ||
          v.includes('رفع التوصيات') ||
          v === 'منجز' ||
          v === 'منجزة' ||
          v.includes('قيد التحقيق') ||
          v === 'مستمر' ||
          v === '-'
        );
      };
      const cWorkplace = isInvalidEntity(rawWorkplace) ? '' : rawWorkplace;

      // Check for section header (e.g. الاوامر الادارية لجان شهر كانون الثاني)
      if ((cSeq.includes('شهر') || cSeq.includes('الاوامر') || cName.includes('شهر')) && !cOrderNo && !cOrderCombo) {
        currentSection = cSeq || cName;
        continue;
      }

      if (cName) currentCommName = cName;
      if (cOrderNo) currentOrderNo = cOrderNo;
      if (cOrderDate) currentOrderDate = cOrderDate;
      if (cMembers && (cMembers.includes('رئيس') || cMembers.includes('ر.') || cMembers.includes('رئيسا'))) currentMembers = cMembers;

      // تحويل واستخراج التسلسل الرقمي لدعم الأرقام العربية والإنجليزية
      const cleanSeqDigits = (cSeq || '').trim().replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString()).replace(/[^\d]/g, '');
      const parsedSeq = cleanSeqDigits ? Number(cleanSeqDigits) : null;
      const hasNumericSeq = parsedSeq !== null && !isNaN(parsedSeq) && parsedSeq > 0;

      // فحص هل السطر يمثل لجنة جديدة حتى لو خلا حقل الترقيم
      const hasOrderData = Boolean(cOrderNo || cOrderCombo);
      const hasDistinctSubject = Boolean(cSubject && cSubject.length > 3 && !cSubject.startsWith('-'));
      const hasHeadIndicator = Boolean(cMembers && (cMembers.includes('رئيس') || cMembers.includes('ر.') || cMembers.includes('رئيسا')));
      const isNewCommittee = hasNumericSeq || hasOrderData || (hasDistinctSubject && hasHeadIndicator) || (committees.length === 0 && (cSubject || cName));

      if (isNewCommittee) {
        const originalSeqNum = parsedSeq || globalSeq;
        let orderNo = cOrderNo || currentOrderNo;
        let orderDt = cOrderDate || currentOrderDate;
        let orderFull = '';

        if (cOrderCombo) {
          orderFull = cOrderCombo;
          if (!orderNo && cOrderCombo.includes('في')) {
            const parts = cOrderCombo.split('في');
            orderNo = parts[0].trim();
            orderDt = parts[1].trim();
          } else if (!orderNo) {
            orderNo = cOrderCombo;
          }
        } else {
          orderFull = orderNo && orderDt ? `${orderNo} في ${orderDt}` : orderNo || orderDt;
        }

        const commName = cName || currentCommName || cSubject;
        const commSubj = cSubject || commName;
        const { category, label, type, permanentKey, permanentTitle, isTemporary } = determineCategory(sheetName, commName, commSubj);
        const membersVal = cMembers || (currentMembers ? currentMembers : '');

        const newComm: CommitteeItem = {
          id: `comm_2026_${globalSeq}`,
          seq: globalSeq,
          originalSeq: originalSeqNum,
          sheetName: displaySheetName,
          category,
          categoryLabel: label,
          permanentKey,
          permanentTitle,
          isTemporary,
          monthSection: currentSection,
          name: commName || `لجنة رقم ${globalSeq}`,
          orderNumber: orderNo,
          orderDate: orderDt,
          adminOrderNumber: orderNo,
          adminOrderDate: orderDt,
          adminOrderNumberAndDate: orderFull,
          type,
          subject: commSubj,
          headAndMembers: membersVal,
          _members: membersVal ? [membersVal] : [],
          headName: extractCommitteeHeadName(membersVal ? [membersVal] : []),
          followupInquiries: cProc,
          followupList: cProc ? [cProc] : [],
          headResponse: cReplies,
          responseList: cReplies ? [cReplies] : [],
          statusRaw: cStatus,
          status: normalizeCommitteeStatus(cStatus, cRecs, cNotes, cReplies),
          legalRecommendations: cRecs,
          dgApproval: cApproval,
          orderIssued: cOrderIssued,
          notes: cNotes,
          workplace: cWorkplace || detectCommitteeEntity(membersVal ? [membersVal] : [], commSubj),
          subCases: [],
          updatedAt: new Date().toISOString(),
        };

        committees.push(newComm);
        globalSeq++;
      } else if (committees.length > 0) {
        // Continuation row: merge into previous committee
        const last = committees[committees.length - 1];
        if (cMembers) {
          last._members = last._members || [];
          last._members.push(cMembers);
          last.headAndMembers = last.headAndMembers ? `${last.headAndMembers}\n${cMembers}` : cMembers;
          if (!last.headName) last.headName = extractCommitteeHeadName(last._members);
        }
        if (cSubject && !last.subject?.includes(cSubject)) {
          last.subject = last.subject ? `${last.subject}\n${cSubject}` : cSubject;
        }
        if (cProc && !last.followupInquiries?.includes(cProc)) {
          last.followupList = last.followupList || [];
          last.followupList.push(cProc);
          last.followupInquiries = last.followupInquiries ? `${last.followupInquiries}\n${cProc}` : cProc;
        }
        if (cReplies && !last.headResponse?.includes(cReplies)) {
          last.responseList = last.responseList || [];
          last.responseList.push(cReplies);
          last.headResponse = last.headResponse ? `${last.headResponse}\n${cReplies}` : cReplies;
        }
        if (cStatus) {
          if (!last.statusRaw) last.statusRaw = cStatus;
          else if (!last.statusRaw.includes(cStatus)) last.statusRaw += ` / ${cStatus}`;
          last.status = normalizeCommitteeStatus(last.statusRaw, last.legalRecommendations, last.notes, last.headResponse);
        }
        if (cRecs) {
          if (!last.legalRecommendations) last.legalRecommendations = cRecs;
          else if (!last.legalRecommendations.includes(cRecs)) last.legalRecommendations += ` / ${cRecs}`;
          last.status = normalizeCommitteeStatus(last.statusRaw, last.legalRecommendations, last.notes, last.headResponse);
        }
        if (cApproval) {
          if (!last.dgApproval) last.dgApproval = cApproval;
          else if (!last.dgApproval.includes(cApproval)) last.dgApproval += ` / ${cApproval}`;
        }
        if (cOrderIssued) {
          if (!last.orderIssued) last.orderIssued = cOrderIssued;
          else if (!last.orderIssued.includes(cOrderIssued)) last.orderIssued += ` / ${cOrderIssued}`;
        }
        if (cNotes && !last.notes?.includes(cNotes)) {
          last.notes = last.notes ? `${last.notes}\n${cNotes}` : cNotes;
        }
        if (cWorkplace && !last.workplace) {
          last.workplace = cWorkplace;
        }
      }
    }
  }

  // Final entity detection and smart status re-evaluation after all sheets processed
  for (const c of committees) {
    if (!c.workplace || c.workplace === 'تم رفع التوصيات' || c.workplace.includes('رفع التوصيات') || c.workplace === 'منجز' || c.workplace === '-') {
      c.workplace = detectCommitteeEntity(c._members || [], c.subject);
    }
    c.status = normalizeCommitteeStatus(c.statusRaw, c.legalRecommendations, c.notes, c.headResponse, {
      name: c.name,
      subject: c.subject,
      seq: c.seq != null ? Number(c.seq) : undefined,
      orderNo: c.orderNumber,
    });
    if (Number(c.originalSeq || c.seq) === 98 && !c.notes) {
      c.notes = 'تم الغاء اللجنتين بموجب الامر الاداري 28345 في 7/9/2026';
    }
    delete c._members;
  }

  return committees;
}
