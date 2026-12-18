'use client';

/**
 * نظام النسخ الاحتياطي الأسبوعي الخاص بكل شعبة ووحدة في القسم.
 * - الموعد الدوري: كل يوم خميس الساعة 11:00 صباحاً بتوقيت بغداد (وفق ساعة الخادم).
 * - يصدّر ملف ZIP مرتّباً لكل شعبة يضم:
 *   00_اقرأني_تعليمات_مهمة.txt
 *   01_البريد_الوارد_والصادر.xlsx
 *   02_الموقف_الصباحي_والملاك.xlsx
 *   03_التبليغات_واللجان_والتقييمات.xlsx
 *   04_بيانات_الشعبة_التخصصية/... (تختلف حسب كل شعبة)
 *   05_المرفقات_وملفات_PDF/ (كل ملفات PDF والصور المرفقة بالبريد واللجان والتبليغات)
 *   06_نسخة_خام_JSON/ (نسخة JSON نظيفة بدون Base64 مكرر)
 * - يوثّق آخر تنزيل لكل شعبة في system_settings/weekly_division_backups (مسموح بالكتابة للمستخدم المسجّل).
 */

import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { nowMs } from '@/lib/serverClock';
import {
  MORNING_STATUS_DIVISIONS,
  findMorningDivision,
  isUserInDivision,
  type MorningDivisionDef,
} from '@/lib/morningStatus';
import {
  isSameDepartment,
  isExternalInquiryUser,
  isExternalEntityUser,
  isProgrammerRole,
} from '@/lib/departments';
import { STAFF_DATA } from '@/lib/staffData';
import { readStaffCache } from '@/lib/qualityRoster';
import {
  BRANCH_REPORTS,
  getCandidateCollectionNames,
  isReportForDivision,
} from '@/lib/branchReports';

export const WEEKLY_BACKUP_SETTINGS_DOC = ['system_settings', 'weekly_division_backups'] as const;
export const OPEN_WEEKLY_BACKUP_EVENT = 'openWeeklyBackupModal';
export const BACKUP_DUE_HOUR_BAGHDAD = 11; // 11:00 صباحاً بتوقيت بغداد
export const BACKUP_DUE_MINUTE_BAGHDAD = 0;
export const BACKUP_DUE_WEEKDAY = 4; // الخميس (0=الأحد .. 4=الخميس .. 6=السبت)

export interface DivisionBackupSummary {
  incomingMail: number;
  outgoingMail: number;
  archiveRecords: number;
  morningStatuses: number;
  staffCount: number;
  broadcasts: number;
  specializedRecords: number;
  attachmentsSaved: number;
  attachmentsFailed: number;
}

export interface DivisionBackupRecord {
  divisionId: string;
  divisionName: string;
  cycleKey: string; // تاريخ الخميس YYYY-MM-DD
  downloadedAtIso: string;
  downloadedAtMs: number;
  downloadedBy: string;
  downloadedByUid?: string;
  fileName: string;
  fileSizeBytes: number;
  previousFileName?: string;
  summary: DivisionBackupSummary;
}

export type WeeklyBackupStatusMap = Record<string, DivisionBackupRecord>;

export interface BaghdadDateParts {
  year: number;
  month: number;
  day: number;
  weekday: number; // 0=Sun..6=Sat
  hour: number;
  minute: number;
  dateStr: string; // YYYY-MM-DD
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const pad2 = (n: number) => String(n).padStart(2, '0');

export function getBaghdadParts(ms: number = nowMs()): BaghdadDateParts {
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Baghdad',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = fmt.formatToParts(new Date(ms));
    const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
    const year = Number(get('year'));
    const month = Number(get('month'));
    const day = Number(get('day'));
    const weekday = WEEKDAY_MAP[get('weekday')] ?? new Date(ms + 3 * 3600000).getUTCDay();
    const rawHour = Number(get('hour'));
    const hour = rawHour === 24 ? 0 : rawHour;
    const minute = Number(get('minute'));
    return {
      year,
      month,
      day,
      weekday,
      hour,
      minute,
      dateStr: `${year}-${pad2(month)}-${pad2(day)}`,
    };
  } catch {
    const d = new Date(ms + 3 * 3600000);
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    return {
      year,
      month,
      day,
      weekday: d.getUTCDay(),
      hour: d.getUTCHours(),
      minute: d.getUTCMinutes(),
      dateStr: `${year}-${pad2(month)}-${pad2(day)}`,
    };
  }
}

function addDaysToYmd(year: number, month: number, day: number, deltaDays: number): string {
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export interface BackupCycleInfo {
  /** تاريخ يوم الخميس للدورة النشطة حالياً (YYYY-MM-DD) */
  cycleKey: string;
  /** هل نحن حالياً يوم الخميس الساعة 11:00 صباحاً أو بعدها؟ */
  isThursdayAfter11: boolean;
  /** هل حان وقت الدورة الأسبوعية الحالية؟ (دائماً true للدورة التي بدأت آخر خميس 11:00 صباحاً) */
  isDueWindowActive: boolean;
  /** هل اليوم خميس قبل الساعة 11:00 صباحاً؟ */
  isThursdayBefore11: boolean;
  /** تاريخ الخميس القادم (YYYY-MM-DD) */
  nextThursdayDate: string;
  /** وصف عربي مختصر للموعد القادم */
  nextDueLabel: string;
  /** تاريخ اليوم بتوقيت بغداد */
  todayDate: string;
}

export function getCurrentBackupCycle(ms: number = nowMs()): BackupCycleInfo {
  const p = getBaghdadParts(ms);
  const isThu = p.weekday === BACKUP_DUE_WEEKDAY;
  const past11 = p.hour > BACKUP_DUE_HOUR_BAGHDAD || (p.hour === BACKUP_DUE_HOUR_BAGHDAD && p.minute >= BACKUP_DUE_MINUTE_BAGHDAD);

  let daysSinceActiveThu = 0;
  let daysUntilNextThu = 7;

  if (isThu) {
    if (past11) {
      daysSinceActiveThu = 0;
      daysUntilNextThu = 7;
    } else {
      daysSinceActiveThu = 7;
      daysUntilNextThu = 0;
    }
  } else {
    daysSinceActiveThu = (p.weekday - BACKUP_DUE_WEEKDAY + 7) % 7;
    daysUntilNextThu = (BACKUP_DUE_WEEKDAY - p.weekday + 7) % 7;
  }

  const cycleKey = addDaysToYmd(p.year, p.month, p.day, -daysSinceActiveThu);
  const nextThursdayDate = addDaysToYmd(p.year, p.month, p.day, daysUntilNextThu);

  let nextDueLabel = '';
  if (daysUntilNextThu === 0) {
    const minsLeft = (BACKUP_DUE_HOUR_BAGHDAD - p.hour) * 60 + (BACKUP_DUE_MINUTE_BAGHDAD - p.minute);
    if (minsLeft > 60) {
      nextDueLabel = `اليوم الخميس الساعة 11:00 صباحاً (بعد ${Math.floor(minsLeft / 60)} ساعة)`;
    } else if (minsLeft > 0) {
      nextDueLabel = `اليوم الخميس الساعة 11:00 صباحاً (بعد ${minsLeft} دقيقة)`;
    } else {
      nextDueLabel = 'اليوم الخميس الساعة 11:00 صباحاً';
    }
  } else if (daysUntilNextThu === 1) {
    nextDueLabel = `غداً الخميس (${nextThursdayDate}) الساعة 11:00 صباحاً`;
  } else {
    nextDueLabel = `الخميس القادم (${nextThursdayDate}) الساعة 11:00 صباحاً`;
  }

  // نافذة التنبيه الفعّالة: الخميس بعد 11:00 صباحاً (ويمتد التذكير الخفيف إذا فات الشعبة تنزيل نسخة الخميس الحالي خلال 3 أيام: خميس، جمعة، سبت، أحد)
  const isDueWindowActive = isThu ? past11 : daysSinceActiveThu <= 3;

  return {
    cycleKey,
    isThursdayAfter11: isThu && past11,
    isDueWindowActive,
    isThursdayBefore11: isThu && !past11,
    nextThursdayDate,
    nextDueLabel,
    todayDate: p.dateStr,
  };
}

export function isExternalAccount(effectiveUser: any): boolean {
  if (!effectiveUser) return true;
  return Boolean(
    effectiveUser?.accountType === 'external' ||
      effectiveUser?.isExternalEntity === true ||
      effectiveUser?.externalEntity ||
      effectiveUser?.externalType === 'commission' ||
      effectiveUser?.externalType === 'custom' ||
      effectiveUser?.externalType === 'branch' ||
      effectiveUser?.assignedBranch ||
      isExternalInquiryUser(effectiveUser) ||
      isExternalEntityUser(effectiveUser)
  );
}

export function isCentralBackupManager(effectiveUser: any): boolean {
  if (!effectiveUser || isExternalAccount(effectiveUser)) return false;
  const role = String(effectiveUser?.role || '');
  return (
    role === 'admin' ||
    effectiveUser?.isProgrammer === true ||
    isProgrammerRole(effectiveUser) ||
    role === 'department_manager' ||
    role === 'director' ||
    role === 'deputy_manager_1' ||
    role === 'deputy_manager_2'
  );
}

export function resolveUserDivision(effectiveUser: any): MorningDivisionDef | undefined {
  if (!effectiveUser || isExternalAccount(effectiveUser)) return undefined;
  const fieldsToTry = [
    effectiveUser?.department,
    effectiveUser?.unit,
    effectiveUser?.workplace,
    effectiveUser?.division,
    effectiveUser?.section,
    effectiveUser?.departmentName,
  ];
  for (const f of fieldsToTry) {
    if (f) {
      const found = findMorningDivision(String(f));
      if (found) return found;
    }
  }
  for (const div of MORNING_STATUS_DIVISIONS) {
    if (isUserInDivision(effectiveUser, div.id)) return div;
  }
  return undefined;
}

export function openWeeklyBackupModal(divisionId?: string) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(OPEN_WEEKLY_BACKUP_EVENT, { detail: { divisionId } }));
  } catch {
    /* */
  }
}

export function listenWeeklyBackupStatus(
  onUpdate: (map: WeeklyBackupStatusMap) => void
): () => void {
  const ref = doc(db, WEEKLY_BACKUP_SETTINGS_DOC[0], WEEKLY_BACKUP_SETTINGS_DOC[1]);
  return onSnapshot(
    ref,
    (snap) => {
      const data = snap.exists() ? (snap.data() as any) : null;
      const divs = data?.divisions && typeof data.divisions === 'object' ? data.divisions : {};
      onUpdate(divs as WeeklyBackupStatusMap);
    },
    () => {
      onUpdate({});
    }
  );
}

export async function recordDivisionBackupDownload(record: DivisionBackupRecord): Promise<void> {
  const ref = doc(db, WEEKLY_BACKUP_SETTINGS_DOC[0], WEEKLY_BACKUP_SETTINGS_DOC[1]);
  await setDoc(
    ref,
    {
      divisions: {
        [record.divisionId]: record,
      },
      updatedAt: serverTimestamp(),
      updatedAtIso: new Date(nowMs()).toISOString(),
    },
    { merge: true }
  );
}

export function formatBytesArabic(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 بايت';
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} كيلوبايت`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} ميجابايت`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} جيجابايت`;
}

export function formatBaghdadDateTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('ar-IQ', {
      timeZone: 'Asia/Baghdad',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString('ar-IQ');
  }
}

/* ───────────────────────────────────────────────────────────────────────────
   خريطة المجموعات والأسماء لكل شعبة
   ─────────────────────────────────────────────────────────────────────────── */

const DIVISION_MAIL_NAME: Record<string, string> = {
  admin: 'الإدارة والحاسبة',
  logistics: 'شعبة المتابعة اللوجستية',
  tankers: 'شعبة متابعة الحوضيات',
  private_transport: 'شعبة متابعة النقل الأهلي',
  central: 'المتابعة المركزية',
  southern: 'شعبة متابعة الجنوبية وواسط',
  middle_euphrates: 'شعبة متابعة الفرات الاوسط',
  western: 'متابعة الغربية وكركوك',
  performance: 'وحدة تقييم الأداء',
  director_office: 'مكتب مدير القسم',
};

const DIVISION_LEGACY_MAIL_COLLECTION: Record<string, string> = {
  central: 'central_incoming_mail',
  southern: 'south_incoming_mail',
  middle_euphrates: 'middle_euphrates_incoming_mail',
  western: 'western_incoming_mail',
  private_transport: 'private_transport_incoming_mail',
  performance: 'performance_incoming_mail',
};

const REGIONAL_PREFIX: Record<string, 'south' | 'central' | 'middle' | 'western'> = {
  southern: 'south',
  central: 'central',
  middle_euphrates: 'middle',
  western: 'western',
};

const DIVISION_SAFE_SLUG: Record<string, string> = {
  admin: 'الإدارة_والحاسبة',
  logistics: 'المتابعة_اللوجستية',
  tankers: 'متابعة_الحوضيات',
  private_transport: 'النقل_الأهلي',
  central: 'المتابعة_المركزية',
  southern: 'المنطقة_الجنوبية',
  middle_euphrates: 'الفرات_الأوسط',
  western: 'المنطقة_الغربية',
  performance: 'الجودة_وتقييم_الأداء',
  director_office: 'وحدة_المكتب',
};

/* ───────────────────────────────────────────────────────────────────────────
   أدوات مساعدة للتنظيف والتحويل إلى Excel وجمع المرفقات
   ─────────────────────────────────────────────────────────────────────────── */

const safeArr = <T = any>(v: any): T[] => (Array.isArray(v) ? v : []);

function toReadableValue(v: any): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') {
    if (v.startsWith('data:')) return '[ملف مرفق — محفوظ في مجلد 05_المرفقات_وملفات_PDF]';
    if (v.length > 32000) return v.slice(0, 32000) + '…';
    return v;
  }
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (v && typeof v === 'object') {
    if (typeof v.seconds === 'number') {
      return formatBaghdadDateTime(v.seconds * 1000);
    }
    if (typeof v.toDate === 'function') {
      try {
        return formatBaghdadDateTime(v.toDate().getTime());
      } catch {
        return '';
      }
    }
    try {
      const s = JSON.stringify(v);
      return s.length > 4000 ? s.slice(0, 4000) + '…' : s;
    } catch {
      return '';
    }
  }
  return String(v);
}

function stripBase64Deep(val: any): any {
  if (val === null || val === undefined) return val;
  if (typeof val === 'string') {
    if (val.startsWith('data:') && val.length > 200) {
      return `[INLINE_ATTACHMENT_EXTRACTED:${val.slice(0, 40)}...]`;
    }
    return val;
  }
  if (Array.isArray(val)) return val.map(stripBase64Deep);
  if (typeof val === 'object') {
    if (typeof val.seconds === 'number' && typeof val.nanoseconds === 'number') {
      return new Date(val.seconds * 1000).toISOString();
    }
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = stripBase64Deep(v);
    }
    return out;
  }
  return val;
}

function sanitizeFileName(name: string, fallback = 'file'): string {
  const cleaned = String(name || '')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}

function sanitizeSheetName(name: string, used: Set<string>): string {
  let base = String(name || 'ورقة')
    .replace(/[\\/*?:[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 28);
  if (!base) base = 'ورقة';
  let candidate = base;
  let i = 2;
  while (used.has(candidate)) {
    const suffix = `_${i++}`;
    candidate = base.slice(0, 31 - suffix.length) + suffix;
  }
  used.add(candidate);
  return candidate;
}

function matchesDivisionName(value: any, div: MorningDivisionDef): boolean {
  if (!value) return false;
  const s = String(value).trim();
  if (!s) return false;
  const mailName = DIVISION_MAIL_NAME[div.id] || div.name;
  if (isSameDepartment(s, mailName) || isSameDepartment(s, div.name) || isSameDepartment(s, div.shortName)) {
    return true;
  }
  if (div.id === 'director_office' && (isSameDepartment(s, 'وحدة المكتب') || isSameDepartment(s, 'مكتب مدير القسم'))) {
    return true;
  }
  const found = findMorningDivision(s);
  return Boolean(found && found.id === div.id);
}

async function safeGetCollection(colPath: string, maxDocs = 5000): Promise<any[]> {
  try {
    const snap = await getDocs(query(collection(db, colPath), limit(maxDocs)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch {
    return [];
  }
}

interface AttachmentTask {
  folder: string; // e.g. 'الوارد', 'الصادر', 'اللجان', 'أخرى'
  label: string;  // e.g. 'كتاب_3387_2026-05-01'
  src: string;    // data:... or /api/files/... or https://...
}

function guessExtFromMimeOrUrl(src: string, contentType?: string): string {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('pdf') || src.startsWith('data:application/pdf') || /\.pdf(\?|$)/i.test(src)) return '.pdf';
  if (ct.includes('png') || src.startsWith('data:image/png') || /\.png(\?|$)/i.test(src)) return '.png';
  if (ct.includes('webp') || src.startsWith('data:image/webp') || /\.webp(\?|$)/i.test(src)) return '.webp';
  if (ct.includes('jpeg') || ct.includes('jpg') || src.startsWith('data:image/jpeg') || /\.jpe?g(\?|$)/i.test(src)) return '.jpg';
  if (ct.includes('spreadsheet') || /\.xlsx(\?|$)/i.test(src)) return '.xlsx';
  if (ct.includes('wordprocessingml') || /\.docx(\?|$)/i.test(src)) return '.docx';
  return '.pdf';
}

function collectAttachmentsFromDoc(
  docObj: any,
  folder: string,
  baseLabel: string,
  out: AttachmentTask[],
  seenSrc: Set<string>
) {
  if (!docObj || typeof docObj !== 'object') return;
  const pushSrc = (val: any, suffix = '') => {
    if (typeof val !== 'string') return;
    const s = val.trim();
    if (!s || seenSrc.has(s)) return;
    const isAttachment =
      s.startsWith('data:application/pdf') ||
      s.startsWith('data:image/') ||
      s.startsWith('/api/files/') ||
      (s.startsWith('https://firebasestorage.googleapis.com/') && !s.includes('signature'));
    if (!isAttachment) return;
    seenSrc.add(s);
    out.push({
      folder,
      label: sanitizeFileName(suffix ? `${baseLabel}_${suffix}` : baseLabel, 'مرفق'),
      src: s,
    });
  };

  const singleFields = [
    'attachment',
    'attachmentUrl',
    'fileUrl',
    'pdfUrl',
    'documentUrl',
    'imageUrl',
    'scanUrl',
    'completionAttachment',
    'outgoingAttachment',
    'orderAttachment',
    'referralAttachment',
    'customOrderAttachment',
  ];
  for (const f of singleFields) {
    if (docObj[f]) pushSrc(docObj[f], f === 'completionAttachment' ? 'إنجاز' : f === 'outgoingAttachment' ? 'صادر' : '');
  }

  const arrayFields = ['attachments', 'files', 'documents', 'images'];
  for (const af of arrayFields) {
    if (Array.isArray(docObj[af])) {
      docObj[af].forEach((item: any, idx: number) => {
        if (typeof item === 'string') pushSrc(item, `مرفق_${idx + 1}`);
        else if (item && typeof item === 'object') {
          pushSrc(item.url || item.dataUrl || item.fileUrl || item.src || item.attachment, item.name || `مرفق_${idx + 1}`);
        }
      });
    }
  }
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export interface BackupProgress {
  percent: number;
  stage: string;
  detail?: string;
}

interface SheetSpec {
  name: string;
  title: string;
  columns: { key: string; header: string; width?: number }[];
  rows: Record<string, any>[];
}

async function buildStyledWorkbookBuffer(sheets: SheetSpec[]): Promise<ArrayBuffer> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'نظام قسم التنسيق والمتابعة المركزي';
  wb.created = new Date(nowMs());
  const usedNames = new Set<string>();

  for (const spec of sheets) {
    const ws = wb.addWorksheet(sanitizeSheetName(spec.name, usedNames), {
      views: [{ rightToLeft: true, state: 'frozen', ySplit: 2 }],
    });

    const colCount = Math.max(1, spec.columns.length);
    // صف العنوان
    ws.mergeCells(1, 1, 1, colCount);
    const titleCell = ws.getCell(1, 1);
    titleCell.value = spec.title;
    titleCell.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF064E3B' } };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(1).height = 28;

    // صف الترويسات
    const headerRow = ws.getRow(2);
    spec.columns.forEach((col, idx) => {
      const c = headerRow.getCell(idx + 1);
      c.value = col.header;
      c.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FF0F172A' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = {
        top: { style: 'thin', color: { argb: 'FF047857' } },
        bottom: { style: 'medium', color: { argb: 'FF047857' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
      ws.getColumn(idx + 1).width = col.width || 22;
    });
    headerRow.height = 24;

    if (spec.rows.length === 0) {
      ws.mergeCells(3, 1, 3, colCount);
      const emptyCell = ws.getCell(3, 1);
      emptyCell.value = 'لا توجد سجلات مسجّلة حتى تاريخ هذه النسخة.';
      emptyCell.font = { name: 'Arial', size: 10, italic: true, color: { argb: 'FF64748B' } };
      emptyCell.alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getRow(3).height = 22;
    } else {
      spec.rows.forEach((r, rIdx) => {
        const row = ws.getRow(3 + rIdx);
        spec.columns.forEach((col, cIdx) => {
          const c = row.getCell(cIdx + 1);
          c.value = toReadableValue(r[col.key]);
          c.font = { name: 'Arial', size: 10 };
          c.alignment = { horizontal: 'right', vertical: 'middle', wrapText: true };
          if (rIdx % 2 === 1) {
            c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
          }
          c.border = {
            bottom: { style: 'hair', color: { argb: 'FFE2E8F0' } },
            left: { style: 'hair', color: { argb: 'FFE2E8F0' } },
            right: { style: 'hair', color: { argb: 'FFE2E8F0' } },
          };
        });
      });
      ws.autoFilter = {
        from: { row: 2, column: 1 },
        to: { row: 2, column: colCount },
      };
    }
  }

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

function buildGenericSheet(name: string, title: string, docs: any[]): SheetSpec {
  const skipKeys = new Set([
    'attachment',
    'attachmentUrl',
    'fileUrl',
    'completionAttachment',
    'outgoingAttachment',
    'attachments',
    'signatureUrl',
    'password',
    'passwordHash',
  ]);
  const keySet = new Set<string>(['id']);
  docs.slice(0, 100).forEach((d) => {
    if (d && typeof d === 'object') {
      Object.keys(d).forEach((k) => {
        if (!skipKeys.has(k) && !k.startsWith('_')) keySet.add(k);
      });
    }
  });
  const keys = Array.from(keySet).slice(0, 35);
  return {
    name,
    title,
    columns: keys.map((k) => ({ key: k, header: k === 'id' ? 'المعرّف' : k, width: 22 })),
    rows: docs,
  };
}

function mapMailRow(m: any, idx: number) {
  return {
    seq: idx + 1,
    incomingNumber: m.incomingNumber || '',
    number: m.number || m.bookNo || '',
    date: m.date || m.bookDate || m.incomingDate || '',
    type: m.type || '',
    stage: m.stage || '',
    status: m.status || '',
    party: m.party || m.sender || m.from || m.to || m.destination || '',
    subject: m.subject || m.title || '',
    author: m.author || m.createdByName || m.createdBy || '',
    committeeChair: m.committeeChair || '',
    sourceDepartment: m.sourceDepartment || m.department || '',
    directorMargin: m.directorMargin || '',
    completionNote: m.completionNote || m.notes || '',
    replyNumber: m.replyNumber || '',
    hasAttachment: (m.attachment || m.attachmentUrl || m.fileUrl || m.completionAttachment) ? 'نعم' : 'لا',
    timestamp: m.timestamp || m.createdAt || '',
  };
}

const MAIL_COLUMNS = [
  { key: 'seq', header: 'ت', width: 7 },
  { key: 'incomingNumber', header: 'رقم الوارد', width: 14 },
  { key: 'number', header: 'رقم الكتاب', width: 16 },
  { key: 'date', header: 'التاريخ', width: 15 },
  { key: 'type', header: 'النوع', width: 11 },
  { key: 'party', header: 'الجهة المرسلة / المستلمة', width: 28 },
  { key: 'subject', header: 'الموضوع', width: 42 },
  { key: 'author', header: 'المحرر / المنشئ', width: 22 },
  { key: 'committeeChair', header: 'رئيس اللجنة', width: 22 },
  { key: 'sourceDepartment', header: 'الشعبة', width: 24 },
  { key: 'status', header: 'الحالة', width: 22 },
  { key: 'directorMargin', header: 'هامش المدير', width: 30 },
  { key: 'replyNumber', header: 'رقم الإجابة', width: 16 },
  { key: 'completionNote', header: 'الملاحظات / الإنجاز', width: 30 },
  { key: 'hasAttachment', header: 'مرفق؟', width: 10 },
  { key: 'timestamp', header: 'وقت التسجيل', width: 20 },
];

export interface RunBackupOptions {
  divisionId: string;
  includeAttachments?: boolean;
  userName: string;
  userUid?: string;
  previousFileName?: string;
  onProgress?: (p: BackupProgress) => void;
}

export async function runDivisionWeeklyBackup(opts: RunBackupOptions): Promise<DivisionBackupRecord> {
  const div = MORNING_STATUS_DIVISIONS.find((d) => d.id === opts.divisionId);
  if (!div) throw new Error('تعذر تحديد الشعبة المطلوبة للنسخ الاحتياطي.');

  const report = (percent: number, stage: string, detail?: string) => {
    opts.onProgress?.({ percent: Math.min(100, Math.max(0, Math.round(percent))), stage, detail });
  };

  const includeAttachments = opts.includeAttachments !== false;
  const cycle = getCurrentBackupCycle();
  const slug = DIVISION_SAFE_SLUG[div.id] || div.id;
  const fileName = `نسخة_احتياطية_${slug}_${cycle.todayDate}.zip`;

  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  const jsonFolder = zip.folder('06_نسخة_خام_JSON');
  const specFolder = zip.folder('04_بيانات_الشعبة_التخصصية');
  const attTasks: AttachmentTask[] = [];
  const seenAttSrc = new Set<string>();

  const summary: DivisionBackupSummary = {
    incomingMail: 0,
    outgoingMail: 0,
    archiveRecords: 0,
    morningStatuses: 0,
    staffCount: 0,
    broadcasts: 0,
    specializedRecords: 0,
    attachmentsSaved: 0,
    attachmentsFailed: 0,
  };

  /* ── 1. البريد الوارد والصادر ── */
  report(8, 'جاري تجميع البريد الوارد والصادر...', div.name);
  const allAdminMail = await safeGetCollection('admin_mail', 8000);
  const divMailName = DIVISION_MAIL_NAME[div.id] || div.name;

  const incomingMail = allAdminMail.filter((m) => {
    const isAwaitingDirectorMargin =
      m.stage === 'awaiting_director_margin' ||
      m.status === 'بانتظار تهميش الإدارة العليا' ||
      (m.type === 'وارد' && !m.directorMargin && !m.stage);
    if (isAwaitingDirectorMargin && div.id !== 'admin' && div.id !== 'director_office') return false;
    const forwards = safeArr(m.forwardedTo);
    const myForward = forwards.some((f) => matchesDivisionName(typeof f === 'string' ? f : f?.department, div));
    const isForStaff = m.targetEmployeeDepartment && matchesDivisionName(m.targetEmployeeDepartment, div);
    const isFromMe =
      (m.sourceDepartment && matchesDivisionName(m.sourceDepartment, div)) ||
      (m.department && matchesDivisionName(m.department, div));
    return myForward || isForStaff || (m.type === 'وارد' && isFromMe);
  });

  const outgoingMail = allAdminMail.filter((m) => {
    if (div.id === 'admin') {
      const isOutgoingItem =
        m.type === 'صادر' ||
        m.stage === 'ready_for_outgoing_issuance' ||
        m.stage === 'awaiting_manager_signature' ||
        m.stage === 'archived_outgoing';
      if (!isOutgoingItem) return false;
      const isFromAdmin = matchesDivisionName(m.sourceDepartment, div);
      const isReady = m.stage === 'ready_for_outgoing_issuance' || String(m.status || '').includes('لوحدة الصادر');
      const isFwd = safeArr(m.forwardedTo).some((f) => matchesDivisionName(typeof f === 'string' ? f : f?.department, div));
      return isFromAdmin || isReady || isFwd || m.isIssued === true || m.stage === 'archived_outgoing' || m.stage === 'awaiting_manager_signature';
    }
    const isOutgoingItem =
      m.type === 'صادر' ||
      m.stage === 'employee_draft_submitted' ||
      m.stage === 'awaiting_manager_signature' ||
      m.stage === 'ready_for_outgoing_issuance' ||
      Boolean(m.outgoingProcedure);
    if (!isOutgoingItem) return false;
    const hasFwd = safeArr(m.forwardedTo).some((f) => matchesDivisionName(typeof f === 'string' ? f : f?.department, div));
    return (
      matchesDivisionName(m.sourceDepartment, div) ||
      matchesDivisionName(m.createdByEmployeeDept, div) ||
      matchesDivisionName(m.department, div) ||
      (hasFwd && m.type === 'صادر')
    );
  });

  const legacyCol = DIVISION_LEGACY_MAIL_COLLECTION[div.id];
  const legacyMail = legacyCol ? await safeGetCollection(legacyCol, 5000) : [];
  const branchMailAll = await safeGetCollection('branch_mail', 5000);
  const divBranchMail = branchMailAll.filter(
    (m) =>
      matchesDivisionName(m.department, div) ||
      matchesDivisionName(m.sourceDepartment, div) ||
      matchesDivisionName(m.targetDepartment, div) ||
      matchesDivisionName(m.departmentName, div)
  );

  // أرشيف اللوجستية الإلكتروني (فهرس السجلات من الخادم)
  let logisticsArchiveRecords: any[] = [];
  if (div.id === 'logistics') {
    report(16, 'جاري جلب فهرس الأرشيف الإلكتروني اللوجستي...', '6,282+ سجل');
    try {
      const res = await fetch('/api/archives/logistics/index-export', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.records)) logisticsArchiveRecords = data.records;
      }
    } catch {
      /* يتابع بدون إيقاف النسخة */
    }
  }

  const combinedIncoming = [...incomingMail, ...legacyMail];
  summary.incomingMail = combinedIncoming.length;
  summary.outgoingMail = outgoingMail.length;
  summary.archiveRecords = logisticsArchiveRecords.length;

  const mailSheets: SheetSpec[] = [
    {
      name: 'البريد الوارد',
      title: `البريد الوارد — ${div.name} (${cycle.todayDate})`,
      columns: MAIL_COLUMNS,
      rows: combinedIncoming.map(mapMailRow),
    },
    {
      name: 'البريد الصادر',
      title: `البريد الصادر — ${div.name} (${cycle.todayDate})`,
      columns: MAIL_COLUMNS,
      rows: outgoingMail.map(mapMailRow),
    },
  ];
  if (divBranchMail.length > 0) {
    mailSheets.push({
      name: 'بريد إضافي للشعبة',
      title: `سجل بريد الشعبة الإضافي — ${div.name}`,
      columns: MAIL_COLUMNS,
      rows: divBranchMail.map(mapMailRow),
    });
  }
  if (logisticsArchiveRecords.length > 0) {
    mailSheets.push({
      name: 'فهرس الأرشيف الكامل',
      title: `فهرس الأرشيف الإلكتروني اللوجستي (${logisticsArchiveRecords.length} سجل) — ${cycle.todayDate}`,
      columns: [
        { key: 'seq', header: 'ت', width: 8 },
        { key: 'typeLabel', header: 'التصنيف', width: 12 },
        { key: 'serial', header: 'التسلسل', width: 12 },
        { key: 'bookNo', header: 'رقم الكتاب', width: 15 },
        { key: 'bookDate', header: 'تاريخ الكتاب', width: 15 },
        { key: 'party', header: 'الجهة المرسلة / المستلمة', width: 28 },
        { key: 'subject', header: 'الموضوع', width: 42 },
        { key: 'author', header: 'المحرر', width: 22 },
        { key: 'committeeChair', header: 'رئيس اللجنة', width: 22 },
        { key: 'year', header: 'السنة', width: 10 },
        { key: 'fileName', header: 'اسم ملف PDF', width: 26 },
        { key: 'notes', header: 'ملاحظات', width: 28 },
      ],
      rows: logisticsArchiveRecords.map((r, i) => ({
        seq: i + 1,
        typeLabel: r.type === 'outgoing' ? 'صادر' : 'وارد',
        serial: r.serial || '',
        bookNo: r.bookNo || '',
        bookDate: r.bookDate || '',
        party: r.party || '',
        subject: r.subject || '',
        author: r.author || '',
        committeeChair: r.committeeChair || '',
        year: r.year || '',
        fileName: r.fileName || r.filePath || '',
        notes: r.notes || '',
      })),
    });
  }

  zip.file('01_البريد_الوارد_والصادر.xlsx', await buildStyledWorkbookBuffer(mailSheets), { compression: 'DEFLATE' });
  jsonFolder?.file('mail_incoming.json', JSON.stringify(stripBase64Deep(combinedIncoming), null, 2));
  jsonFolder?.file('mail_outgoing.json', JSON.stringify(stripBase64Deep(outgoingMail), null, 2));
  if (divBranchMail.length) jsonFolder?.file('mail_branch.json', JSON.stringify(stripBase64Deep(divBranchMail), null, 2));

  if (includeAttachments) {
    combinedIncoming.forEach((m, i) => {
      const lbl = `وارد_${m.incomingNumber || m.number || i + 1}_${m.date || m.incomingDate || ''}`;
      collectAttachmentsFromDoc(m, 'الوارد', lbl, attTasks, seenAttSrc);
    });
    outgoingMail.forEach((m, i) => {
      const lbl = `صادر_${m.number || i + 1}_${m.date || ''}`;
      collectAttachmentsFromDoc(m, 'الصادر', lbl, attTasks, seenAttSrc);
    });
    divBranchMail.forEach((m, i) => {
      const lbl = `بريد_${m.number || i + 1}_${m.date || ''}`;
      collectAttachmentsFromDoc(m, 'أخرى', lbl, attTasks, seenAttSrc);
    });
  }

  /* ── 2. المواقف الصباحية والملاك ── */
  report(26, 'جاري تجميع المواقف الصباحية وجدول الملاك...', div.name);
  const msMap = new Map<string, any>();
  const addMs = (d: any) => {
    if (!d) return;
    const depId = d.departmentId || findMorningDivision(d.departmentName || '')?.id || '';
    if (div.id !== 'admin' && depId !== div.id) return;
    const key = `${d.date || ''}_${depId || d.id}`;
    if (!key || key === '_') return;
    const prev = msMap.get(key);
    const prevTs = prev?.updatedAt?.seconds || prev?.submittedAt?.seconds || 0;
    const curTs = d?.updatedAt?.seconds || d?.submittedAt?.seconds || 0;
    if (!prev || curTs >= prevTs) msMap.set(key, d);
  };

  try {
    const qHub = div.id === 'admin'
      ? query(collection(db, 'developer_chats', 'morning_status_hub', 'messages'), limit(3000))
      : query(collection(db, 'developer_chats', 'morning_status_hub', 'messages'), where('departmentId', '==', div.id), limit(1000));
    const hubSnap = await getDocs(qHub);
    hubSnap.forEach((d) => addMs({ id: d.id, ...d.data() }));
  } catch { /* */ }

  try {
    const qDaily = div.id === 'admin'
      ? query(collection(db, 'daily_morning_status'), limit(3000))
      : query(collection(db, 'daily_morning_status'), where('departmentId', '==', div.id), limit(1000));
    const dailySnap = await getDocs(qDaily);
    dailySnap.forEach((d) => addMs({ id: d.id, ...d.data() }));
  } catch { /* */ }

  const allMs = Array.from(msMap.values()).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  summary.morningStatuses = allMs.length;

  const msDetailRows: any[] = [];
  allMs.forEach((ms) => {
    safeArr(ms.records).forEach((rec: any) => {
      msDetailRows.push({
        date: ms.date || '',
        departmentName: ms.departmentName || div.name,
        employeeName: rec.employeeName || '',
        unit: rec.unit || '',
        jobTitle: rec.jobTitle || '',
        status: rec.status || '',
        notes: rec.notes || rec.statusNotes || '',
        statusOrderNumber: rec.statusOrderNumber || '',
        directorApproved: rec.directorApproved ? 'نعم' : '',
      });
    });
  });

  const cachedStaff = (() => {
    try {
      const c = readStaffCache();
      return Array.isArray(c) && c.length > 0 ? c : STAFF_DATA;
    } catch {
      return STAFF_DATA;
    }
  })();

  const divStaff = cachedStaff.filter((s: any) => {
    if (!s || s.isDeleted || s.isTransferred || s.isActive === false) return false;
    if (div.id === 'admin' || div.id === 'performance') return true; // الإدارة والجودة تحصلان على ملاك القسم كاملاً
    return matchesDivisionName(s.department, div) || matchesDivisionName(s.unit, div);
  });
  summary.staffCount = divStaff.length;

  const msSheets: SheetSpec[] = [
    {
      name: 'ملخص المواقف الصباحية',
      title: `سجل المواقف الصباحية — ${div.id === 'admin' ? 'كافة الشعب' : div.name}`,
      columns: [
        { key: 'date', header: 'التاريخ', width: 14 },
        { key: 'departmentName', header: 'الشعبة', width: 28 },
        { key: 'totalStaff', header: 'العدد الكلي', width: 12 },
        { key: 'presentCount', header: 'حضور', width: 10 },
        { key: 'leaveCount', header: 'إجازة', width: 10 },
        { key: 'sickLeaveCount', header: 'مرضية', width: 10 },
        { key: 'timeOffCount', header: 'زمنية', width: 10 },
        { key: 'restCount', header: 'استراحة', width: 10 },
        { key: 'maternityCount', header: 'أمومة', width: 10 },
        { key: 'fiveYearLeaveCount', header: '5 سنوات', width: 10 },
        { key: 'medicalDisabilityCount', header: 'عجز طبي', width: 10 },
        { key: 'absenceCount', header: 'غياب', width: 10 },
        { key: 'missionsCount', header: 'إيفاد/واجب', width: 12 },
        { key: 'submittedBy', header: 'المرسِل', width: 22 },
        { key: 'generalNotes', header: 'ملاحظات عامة', width: 32 },
      ],
      rows: allMs,
    },
    {
      name: 'تفاصيل المواقف',
      title: `تفاصيل المواقف الصباحية حسب الموظف — ${div.name}`,
      columns: [
        { key: 'date', header: 'التاريخ', width: 14 },
        { key: 'departmentName', header: 'الشعبة', width: 26 },
        { key: 'employeeName', header: 'اسم الموظف', width: 28 },
        { key: 'unit', header: 'الوحدة', width: 24 },
        { key: 'jobTitle', header: 'العنوان الوظيفي', width: 22 },
        { key: 'status', header: 'الحالة', width: 16 },
        { key: 'statusOrderNumber', header: 'رقم الأمر', width: 16 },
        { key: 'directorApproved', header: 'موافقة المدير', width: 14 },
        { key: 'notes', header: 'الملاحظات', width: 30 },
      ],
      rows: msDetailRows,
    },
    {
      name: 'جدول الملاك',
      title: `جدول الملاك — ${div.id === 'admin' || div.id === 'performance' ? 'كامل القسم' : div.name} (${divStaff.length})`,
      columns: [
        { key: 'seq', header: 'ت', width: 7 },
        { key: 'name', header: 'الاسم الكامل', width: 30 },
        { key: 'department', header: 'الشعبة', width: 28 },
        { key: 'unit', header: 'الوحدة', width: 24 },
        { key: 'jobTitle', header: 'العنوان الوظيفي', width: 24 },
        { key: 'position', header: 'المنصب', width: 22 },
        { key: 'employmentType', header: 'نوع التعيين', width: 14 },
        { key: 'education', header: 'التحصيل الدراسي', width: 22 },
        { key: 'phone', header: 'رقم الهاتف', width: 16 },
        { key: 'fingerprintNumber', header: 'رقم البصمة', width: 14 },
        { key: 'grade', header: 'الدرجة', width: 10 },
        { key: 'stage', header: 'المرحلة', width: 10 },
        { key: 'status', header: 'الحالة', width: 18 },
      ],
      rows: divStaff.map((s: any, i: number) => ({ ...s, seq: i + 1 })),
    },
  ];

  zip.file('02_الموقف_الصباحي_والملاك.xlsx', await buildStyledWorkbookBuffer(msSheets), { compression: 'DEFLATE' });
  jsonFolder?.file('morning_statuses.json', JSON.stringify(stripBase64Deep(allMs), null, 2));
  jsonFolder?.file('staff_roster.json', JSON.stringify(stripBase64Deep(divStaff), null, 2));

  /* ── 3. التبليغات والتقييمات ولجان الكادر والاستفسارات ── */
  report(38, 'جاري تجميع التبليغات والتقييمات والاستفسارات...', div.name);
  const [allBroadcasts, allEvals, allStaffComms, allInquiries] = await Promise.all([
    safeGetCollection('admin_broadcasts', 2000),
    safeGetCollection('division_staff_evaluations', 2000),
    safeGetCollection('department_staff_committees', 2000),
    safeGetCollection('admin_inquiries', 2000),
  ]);

  const divBroadcasts = allBroadcasts.filter((b) => {
    if (b.targetAll || b.targetDepartment === 'الكل' || !b.targetDepartment && !b.targetDepartments) return true;
    if (matchesDivisionName(b.targetDepartment, div) || matchesDivisionName(b.department, div)) return true;
    if (Array.isArray(b.targetDepartments) && b.targetDepartments.some((td: any) => td === 'الكل' || matchesDivisionName(td, div))) return true;
    return false;
  });
  const divEvals = div.id === 'admin' || div.id === 'performance'
    ? allEvals
    : allEvals.filter((e) => matchesDivisionName(e.department, div) || matchesDivisionName(e.divisionName, div) || e.departmentId === div.id);
  const divStaffComms = div.id === 'admin' || div.id === 'performance' || div.id === 'logistics'
    ? allStaffComms
    : allStaffComms.filter((c) => matchesDivisionName(c.department, div) || matchesDivisionName(c.division, div));
  const divInquiries = div.id === 'admin' || div.id === 'director_office'
    ? allInquiries
    : allInquiries.filter((q) => matchesDivisionName(q.department, div) || matchesDivisionName(q.targetDepartment, div));

  summary.broadcasts = divBroadcasts.length;

  const commonSheets: SheetSpec[] = [
    {
      name: 'التبليغات والأعمامات',
      title: `التبليغات والأعمامات — ${div.name}`,
      columns: [
        { key: 'title', header: 'العنوان', width: 32 },
        { key: 'message', header: 'النص / التفاصيل', width: 48 },
        { key: 'broadcastType', header: 'النوع', width: 16 },
        { key: 'senderName', header: 'المرسِل', width: 22 },
        { key: 'targetDepartment', header: 'الجهة المستهدفة', width: 24 },
        { key: 'timestamp', header: 'التاريخ والوقت', width: 20 },
      ],
      rows: divBroadcasts,
    },
    buildGenericSheet('تقييمات الموظفين', `تقييمات الموظفين — ${div.name}`, divEvals),
    buildGenericSheet('لجان الكادر', `لجان ومتابعة الكادر — ${div.name}`, divStaffComms),
    buildGenericSheet('الاستفسارات', `الاستفسارات — ${div.name}`, divInquiries),
  ];

  zip.file('03_التبليغات_واللجان_والتقييمات.xlsx', await buildStyledWorkbookBuffer(commonSheets), { compression: 'DEFLATE' });
  jsonFolder?.file('broadcasts.json', JSON.stringify(stripBase64Deep(divBroadcasts), null, 2));

  if (includeAttachments) {
    divBroadcasts.forEach((b, i) => collectAttachmentsFromDoc(b, 'أخرى', `تبليغ_${i + 1}`, attTasks, seenAttSrc));
    divInquiries.forEach((q, i) => collectAttachmentsFromDoc(q, 'أخرى', `استفسار_${i + 1}`, attTasks, seenAttSrc));
  }

  /* ── 4. البيانات التخصصية لكل شعبة ── */
  report(50, 'جاري تجميع البيانات والتقارير التخصصية للشعبة...', div.name);

  if (div.id === 'logistics') {
    const [committees, permConfigs, gprs, tankerSys, generators] = await Promise.all([
      safeGetCollection('committees', 3000),
      safeGetCollection('permanent_committee_configs', 500),
      safeGetCollection('logistics_gprs_tracking', 2000),
      safeGetCollection('logistics_tankers_systems', 2000),
      safeGetCollection('generator_reports', 2000),
    ]);
    summary.specializedRecords += committees.length + permConfigs.length + gprs.length + tankerSys.length + generators.length;

    const commSheets: SheetSpec[] = [
      {
        name: 'اللجان التحقيقية',
        title: `سجل اللجان التحقيقية (${committees.length}) — ${cycle.todayDate}`,
        columns: [
          { key: 'seq', header: 'ت', width: 7 },
          { key: 'type', header: 'النوع', width: 14 },
          { key: 'orderNo', header: 'رقم الأمر', width: 16 },
          { key: 'orderDate', header: 'تاريخ الأمر', width: 14 },
          { key: 'subject', header: 'الموضوع', width: 42 },
          { key: 'chair', header: 'رئيس اللجنة', width: 24 },
          { key: 'entity', header: 'الجهة / الفرع', width: 24 },
          { key: 'status', header: 'الحالة', width: 18 },
          { key: 'createdBy', header: 'اسم المدخل', width: 20 },
          { key: 'notes', header: 'الملاحظات', width: 32 },
        ],
        rows: committees.map((c, i) => ({
          seq: i + 1,
          type: c.isPermanent ? 'دائمية' : c.type || 'مؤقتة',
          orderNo: c.orderNo || c.orderNumber || '',
          orderDate: c.orderDate || '',
          subject: c.subject || c.title || '',
          chair: c.chair || c.committeeChair || c.president || '',
          entity: c.entity || c.branch || c.department || '',
          status: c.status || '',
          createdBy: c.createdByName || c.createdBy || '',
          notes: c.notes || c.lastAction || '',
        })),
      },
      buildGenericSheet('اللجان الدائمية', 'إعدادات اللجان الدائمية', permConfigs),
    ];
    specFolder?.file('اللجان_التحقيقية_والدائمية.xlsx', await buildStyledWorkbookBuffer(commSheets), { compression: 'DEFLATE' });
    jsonFolder?.file('committees.json', JSON.stringify(stripBase64Deep(committees), null, 2));

    if (gprs.length + tankerSys.length > 0) {
      specFolder?.file(
        'تتبع_GPRS_وأنظمة_الحوضيات.xlsx',
        await buildStyledWorkbookBuffer([
          buildGenericSheet('تتبع GPRS', 'سجل تتبع GPRS', gprs),
          buildGenericSheet('أنظمة الحوضيات', 'أنظمة الحوضيات', tankerSys),
        ]),
        { compression: 'DEFLATE' }
      );
    }
    if (generators.length > 0) {
      specFolder?.file(
        'تقارير_المولدات.xlsx',
        await buildStyledWorkbookBuffer([buildGenericSheet('المولدات', 'تقارير المولدات', generators)]),
        { compression: 'DEFLATE' }
      );
    }
    if (includeAttachments) {
      committees.forEach((c, i) => collectAttachmentsFromDoc(c, 'اللجان', `لجنة_${c.orderNo || i + 1}`, attTasks, seenAttSrc));
    }
  } else if (div.id === 'admin') {
    const [instructions, circulars, stationery, forms, letters, empRecords, formInstances, formSubs] = await Promise.all([
      safeGetCollection('admin_instructions', 2000),
      safeGetCollection('admin_circulars', 2000),
      safeGetCollection('admin_stationery', 2000),
      safeGetCollection('admin_forms', 2000),
      safeGetCollection('official_letters', 2000),
      safeGetCollection('central_employee_records', 3000),
      safeGetCollection('employee_form_instances', 1000),
      safeGetCollection('employee_form_submissions', 3000),
    ]);
    summary.specializedRecords +=
      instructions.length + circulars.length + stationery.length + forms.length + letters.length + empRecords.length + formInstances.length + formSubs.length;

    specFolder?.file(
      'الكتب_والتعليمات_والقرطاسية.xlsx',
      await buildStyledWorkbookBuffer([
        buildGenericSheet('التعليمات', 'التعليمات الإدارية', instructions),
        buildGenericSheet('الأعمامات', 'الأعمامات الإدارية', circulars),
        buildGenericSheet('القرطاسية', 'طلبات القرطاسية', stationery),
        buildGenericSheet('النماذج', 'نماذج الإدارة', forms),
        buildGenericSheet('الكتب الرسمية', 'الكتب الرسمية', letters),
      ]),
      { compression: 'DEFLATE' }
    );
    specFolder?.file(
      'سجل_الموظفين_والاستمارات.xlsx',
      await buildStyledWorkbookBuffer([
        buildGenericSheet('سجل الموظفين المركزي', 'سجل الموظفين المركزي', empRecords),
        buildGenericSheet('الاستمارات الموزعة', 'الاستمارات الموزعة', formInstances),
        buildGenericSheet('إجابات الاستمارات', 'إجابات الاستمارات', formSubs),
      ]),
      { compression: 'DEFLATE' }
    );
    jsonFolder?.file('central_employee_records.json', JSON.stringify(stripBase64Deep(empRecords), null, 2));
    jsonFolder?.file('employee_form_submissions.json', JSON.stringify(stripBase64Deep(formSubs), null, 2));
  } else if (div.id === 'tankers') {
    const [reqs, sys] = await Promise.all([
      safeGetCollection('tankers_requests', 3000),
      safeGetCollection('logistics_tankers_systems', 2000),
    ]);
    summary.specializedRecords += reqs.length + sys.length;
    specFolder?.file(
      'بيانات_الحوضيات.xlsx',
      await buildStyledWorkbookBuffer([
        buildGenericSheet('طلبات الحوضيات', 'طلبات الحوضيات', reqs),
        buildGenericSheet('أنظمة الحوضيات', 'أنظمة الحوضيات', sys),
      ]),
      { compression: 'DEFLATE' }
    );
    jsonFolder?.file('tankers_requests.json', JSON.stringify(stripBase64Deep(reqs), null, 2));
  } else if (div.id === 'private_transport') {
    const [drivers, banLifts, reports, daily] = await Promise.all([
      safeGetCollection('private_transport_drivers', 4000),
      safeGetCollection('private_transport_ban_lifts', 3000),
      safeGetCollection('private_transport_tanker_reports', 3000),
      safeGetCollection('private_transport_tankers_daily', 3000),
    ]);
    summary.specializedRecords += drivers.length + banLifts.length + reports.length + daily.length;
    specFolder?.file(
      'السواق_والمنع_ورفع_المنع.xlsx',
      await buildStyledWorkbookBuffer([
        buildGenericSheet('السواق', 'سجل السواق', drivers),
        buildGenericSheet('المنع ورفع المنع', 'سجل المنع ورفع المنع', banLifts),
      ]),
      { compression: 'DEFLATE' }
    );
    specFolder?.file(
      'تقارير_الحوضيات_الأهلية.xlsx',
      await buildStyledWorkbookBuffer([
        buildGenericSheet('تقارير الحوضيات', 'تقارير الحوضيات الأهلية', reports),
        buildGenericSheet('الموقف اليومي', 'الموقف اليومي للحوضيات الأهلية', daily),
      ]),
      { compression: 'DEFLATE' }
    );
    jsonFolder?.file('private_transport_drivers.json', JSON.stringify(stripBase64Deep(drivers), null, 2));
    jsonFolder?.file('private_transport_ban_lifts.json', JSON.stringify(stripBase64Deep(banLifts), null, 2));
  } else if (div.id === 'performance') {
    const [qEvals, staffDir, spssFiles, headEvals] = await Promise.all([
      safeGetCollection('performance_quality_evaluations', 2000),
      safeGetCollection('performance_staff_directory', 2000),
      safeGetCollection('performance_spss_files', 1000),
      safeGetCollection('division_heads_evaluations', 1000),
    ]);
    summary.specializedRecords += qEvals.length + staffDir.length + spssFiles.length + headEvals.length;
    specFolder?.file(
      'الجودة_وتقييم_الأداء.xlsx',
      await buildStyledWorkbookBuffer([
        buildGenericSheet('تقييمات الجودة', 'تقييمات الجودة', qEvals),
        buildGenericSheet('دليل الملاك', 'دليل الملاك', staffDir),
        buildGenericSheet('ملفات SPSS', 'ملفات SPSS', spssFiles),
        buildGenericSheet('تقييم رؤساء الشعب', 'تقييم رؤساء الشعب', headEvals),
      ]),
      { compression: 'DEFLATE' }
    );
  } else if (div.id === 'director_office') {
    const [letters, reports, headEvals] = await Promise.all([
      safeGetCollection('official_letters', 2000),
      safeGetCollection('official_reports', 2000),
      safeGetCollection('division_heads_evaluations', 1000),
    ]);
    summary.specializedRecords += letters.length + reports.length + headEvals.length;
    specFolder?.file(
      'كتب_وتقارير_المكتب.xlsx',
      await buildStyledWorkbookBuffer([
        buildGenericSheet('الكتب الرسمية', 'الكتب الرسمية', letters),
        buildGenericSheet('التقارير الرسمية', 'التقارير الرسمية', reports),
        buildGenericSheet('تقييم رؤساء الشعب', 'تقييم رؤساء الشعب', headEvals),
      ]),
      { compression: 'DEFLATE' }
    );
  } else if (REGIONAL_PREFIX[div.id]) {
    const prefix = REGIONAL_PREFIX[div.id];
    const divReports = BRANCH_REPORTS.filter((r) => isReportForDivision(r, prefix));
    const reportSheets: SheetSpec[] = [];
    for (let i = 0; i < divReports.length; i++) {
      const rep = divReports[i];
      const candidates = getCandidateCollectionNames(prefix, rep);
      let docs: any[] = [];
      for (const colName of candidates) {
        const fetched = await safeGetCollection(colName, 1500);
        const filtered = fetched.filter((d) => !String(d.id || '').startsWith('meta_'));
        if (filtered.length > 0) {
          docs = filtered;
          break;
        }
      }
      if (docs.length > 0) {
        summary.specializedRecords += docs.length;
        reportSheets.push(buildGenericSheet(rep.title, `${rep.title} (${docs.length})`, docs));
        jsonFolder?.file(`report_${rep.key}.json`, JSON.stringify(stripBase64Deep(docs), null, 2));
        if (includeAttachments) {
          docs.forEach((d, idx) => collectAttachmentsFromDoc(d, 'التقارير', `${rep.key}_${idx + 1}`, attTasks, seenAttSrc));
        }
      }
    }
    if (reportSheets.length > 0) {
      specFolder?.file(`تقارير_${slug}.xlsx`, await buildStyledWorkbookBuffer(reportSheets), { compression: 'DEFLATE' });
    }
  }

  /* ── 5. تحميل وتضمين المرفقات (PDF والصور) ── */
  const failedLinks: string[] = [];
  if (includeAttachments && attTasks.length > 0) {
    const attRoot = zip.folder('05_المرفقات_وملفات_PDF');
    const usedPaths = new Set<string>();
    const total = attTasks.length;

    const makeUniqueRel = (folder: string, label: string, ext: string) => {
      let rel = `${folder}/${label}${ext}`;
      let n = 2;
      while (usedPaths.has(rel)) {
        rel = `${folder}/${label}_${n++}${ext}`;
      }
      usedPaths.add(rel);
      return rel;
    };

    // معالجة على دفعات صغيرة (4 بالتوازي) حتى لا نثقل المتصفح
    const BATCH = 4;
    for (let i = 0; i < total; i += BATCH) {
      const slice = attTasks.slice(i, i + BATCH);
      const pct = 60 + Math.round(((i + slice.length) / total) * 28);
      report(pct, `جاري تنزيل المرفقات وملفات PDF (${Math.min(i + slice.length, total)} / ${total})...`);

      await Promise.all(
        slice.map(async (task) => {
          try {
            if (task.src.startsWith('data:')) {
              const bytes = dataUrlToUint8Array(task.src);
              const ext = guessExtFromMimeOrUrl(task.src);
              const rel = makeUniqueRel(task.folder, task.label, ext);
              attRoot?.file(rel, bytes, { compression: 'STORE' });
              summary.attachmentsSaved++;
            } else {
              const res = await fetch(task.src);
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              const ct = res.headers.get('content-type') || '';
              const buf = await res.arrayBuffer();
              const ext = guessExtFromMimeOrUrl(task.src, ct);
              const rel = makeUniqueRel(task.folder, task.label, ext);
              attRoot?.file(rel, buf, { compression: 'STORE' });
              summary.attachmentsSaved++;
            }
          } catch {
            summary.attachmentsFailed++;
            if (!task.src.startsWith('data:')) {
              failedLinks.push(`${task.folder}/${task.label} => ${task.src}`);
            }
          }
        })
      );
    }

    if (failedLinks.length > 0) {
      attRoot?.file(
        'ملفات_تعذر_تنزيلها_تلقائياً.txt',
        `تعذر تنزيل الملفات التالية تلقائياً بسبب قيود الاتصال/المتصفح، يمكنك فتح روابطها مباشرة:\n\n${failedLinks.join('\n')}`
      );
    }
  }

  /* ── 0. ملف اقرأني بتعليمات مسح النسخة القديمة ── */
  const nowTimestamp = nowMs();
  const readmeLines = [
    '====================================================================',
    `النسخة الاحتياطية الأسبوعية — ${div.name}`,
    'وزارة النفط — شركة توزيع المنتجات النفطية',
    'قسم التنسيق والمتابعة المركزي',
    '====================================================================',
    '',
    `تاريخ ووقت الإنشاء (بتوقيت بغداد): ${formatBaghdadDateTime(nowTimestamp)}`,
    `دورة يوم الخميس: ${cycle.cycleKey}`,
    `تم التنزيل بواسطة: ${opts.userName}`,
    '',
    '⚠️ تعليمات مهمة جداً للحفاظ على عملكم:',
    '--------------------------------------------------------------------',
    '1. هذه النسخة الاحتياطية شاملة ومحدثة حتى لحظة التنزيل أعلاه.',
    '2. يرجى مسح النسخة الاحتياطية السابقة من حاسوب الشعبة والاعتماد',
    '   على هذه النسخة الجديدة فقط لتجنّب تضارب الملفات وتوفير المساحة.',
    opts.previousFileName ? `   (اسم النسخة السابقة المسجّلة: ${opts.previousFileName})` : '',
    '3. موعد النسخة الاحتياطية القادمة: كل يوم خميس الساعة 11:00 صباحاً.',
    '',
    '📊 ملخص محتويات هذه النسخة:',
    '--------------------------------------------------------------------',
    `- البريد الوارد: ${summary.incomingMail.toLocaleString('en-US')} سجل`,
    `- البريد الصادر: ${summary.outgoingMail.toLocaleString('en-US')} سجل`,
    div.id === 'logistics'
      ? `- فهرس الأرشيف الإلكتروني اللوجستي: ${summary.archiveRecords.toLocaleString('en-US')} سجل (ولتجميع ملفات الـ PDF الكاملة 6,216 ملف يُستخدم زر حزمة PDF الكاملة)`
      : '',
    `- المواقف الصباحية: ${summary.morningStatuses.toLocaleString('en-US')} موقف يومي`,
    `- جدول الملاك: ${summary.staffCount.toLocaleString('en-US')} موظف`,
    `- التبليغات والأعمامات: ${summary.broadcasts.toLocaleString('en-US')} تبليغ`,
    `- السجلات التخصصية والتقارير: ${summary.specializedRecords.toLocaleString('en-US')} سجل`,
    `- المرفقات وملفات PDF المضمّنة: ${summary.attachmentsSaved.toLocaleString('en-US')} ملف`,
    summary.attachmentsFailed > 0
      ? `- مرفقات تعذر تنزيلها تلقائياً (روابطها في مجلد المرفقات): ${summary.attachmentsFailed}`
      : '',
  ].filter((l) => l !== '');

  zip.file('00_اقرأني_تعليمات_مهمة.txt', '\uFEFF' + readmeLines.join('\r\n'), { compression: 'DEFLATE' });

  /* ── 6. ضغط وتنزيل ملف ZIP ── */
  report(92, 'جاري تجهيز ملف النسخة الاحتياطية (ZIP)...', fileName);
  const blob = await zip.generateAsync({ type: 'blob' }, (meta) => {
    report(92 + Math.round((meta.percent / 100) * 7), 'جاري ضغط الملفات...', `${Math.round(meta.percent)}%`);
  });

  const { saveAs } = await import('file-saver');
  saveAs(blob, fileName);

  const record: DivisionBackupRecord = {
    divisionId: div.id,
    divisionName: div.name,
    cycleKey: cycle.cycleKey,
    downloadedAtIso: new Date(nowTimestamp).toISOString(),
    downloadedAtMs: nowTimestamp,
    downloadedBy: opts.userName || 'موظف',
    downloadedByUid: opts.userUid || '',
    fileName,
    fileSizeBytes: blob.size,
    previousFileName: opts.previousFileName || undefined,
    summary,
  };

  try {
    await recordDivisionBackupDownload(record);
  } catch (e) {
    console.warn('[weeklyBackup] Failed to record download in Firestore:', e);
  }

  report(100, 'تم تنزيل النسخة الاحتياطية بنجاح!', fileName);
  return record;
}
