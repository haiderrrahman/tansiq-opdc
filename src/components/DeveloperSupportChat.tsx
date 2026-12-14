"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback, useDeferredValue } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/modules/auth/AuthContext';
import { db, storage } from '@/lib/firebase';
import { soundEffects } from '@/lib/soundEffects';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import {
  collection,
  doc,
  setDoc,
  addDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  increment,
  limit,
  deleteDoc,
} from 'firebase/firestore';
import {
  MessageSquareCode,
  Send,
  X,
  Image as ImageIcon,
  Paperclip,
  CheckCircle2,
  Edit3,
  Clock,
  ExternalLink,
  Search,
  UserPlus,
  Building,
  Bug,
  Sparkles,
  ChevronDown,
  Maximize2,
  Minimize2,
  Check,
  CheckCheck,
  HelpCircle,
  Wrench,
  Palette,
  FileSpreadsheet,
  ArrowRight,
  Mic,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Download,
  Trash2,
} from 'lucide-react';
import { isProgrammerRole } from '@/lib/departments';
import { compressDocumentScan } from '@/lib/imageCompression';
import { buildQualityStaffRoster, readStaffCache } from '@/lib/qualityRoster';
import { globalShowAlert } from '@/components/UIProvider';

export const SYSTEM_PAGES_LIST = [
  { id: 'middle_weekly', title: 'شعبة الفرات الأوسط - موقف تجهيز المحطات الأسبوعي', url: '/departments/middle-euphrates?report=weekly_quantities' },
  { id: 'middle_gov_transport', title: 'شعبة الفرات الأوسط - نشاط نقل السيارات الحكومية', url: '/departments/middle-euphrates?report=government_transport_monthly' },
  { id: 'middle_bakeries', title: 'شعبة الفرات الأوسط - تجهيز الأفران والمخابز بالنفط الأبيض', url: '/departments/middle-euphrates?report=bakeries_white_oil_monthly' },
  { id: 'middle_lpg', title: 'شعبة الفرات الأوسط - مبيعات الغاز السائل LPG', url: '/departments/middle-euphrates?report=lpg_sales_monthly' },
  { id: 'middle_agencies', title: 'شعبة الفرات الأوسط - الوكالات الجوالة للنفط والغاز', url: '/departments/middle-euphrates?report=white_oil_lpg_agencies_monthly' },
  { id: 'southern', title: 'شعبة متابعة المنطقة الجنوبية وواسط', url: '/departments/southern' },
  { id: 'western', title: 'شعبة متابعة المنطقة الغربية وكركوك', url: '/departments/western' },
  { id: 'central', title: 'شعبة المتابعة المركزية لمقر الشركة', url: '/departments/central' },
  { id: 'tankers', title: 'شعبة متابعة الحوضيات وتتبع الصهاريج', url: '/departments/tankers' },
  { id: 'private_transport', title: 'شعبة متابعة النقل الأهلي', url: '/departments/private-transport' },
  { id: 'logistics', title: 'شعبة المتابعة اللوجستية (البريد والمخاطبات)', url: '/departments/logistics' },
  { id: 'admin', title: 'شعبة الإدارة والحاسبة (الموظفين واللجان)', url: '/departments/admin' },
  { id: 'performance', title: 'وحدة الجودة وتقييم الأداء المؤسسي', url: '/departments/performance' },
  { id: 'users', title: 'إدارة المستخدمين والصلاحيات', url: '/users' },
];

export const ISSUE_CATEGORIES = [
  { id: 'bug', label: 'خطأ برمجي أو توقف', icon: Bug, color: 'text-rose-500 bg-rose-500/10 border-rose-500/20' },
  { id: 'data_error', label: 'خلل في بيانات أو حسابات موقف', icon: FileSpreadsheet, color: 'text-amber-500 bg-amber-500/10 border-amber-500/20' },
  { id: 'design', label: 'إعادة تصميم أو تعديل واجهة', icon: Palette, color: 'text-purple-500 bg-purple-500/10 border-purple-500/20' },
  { id: 'feature', label: 'اقتراح ميزة أو تسهيل عمل', icon: Sparkles, color: 'text-cyan-500 bg-cyan-500/10 border-cyan-500/20' },
  { id: 'inquiry', label: 'استفسار وتوجيه فني', icon: HelpCircle, color: 'text-blue-500 bg-blue-500/10 border-blue-500/20' },
];

export const STATUS_MAP: Record<string, { label: string; color: string; badge: string }> = {
  open: { label: 'جديد', color: 'text-rose-400 bg-rose-500/15 border-rose-500/30', badge: 'bg-rose-500' },
  in_progress: { label: 'قيد المعالجة', color: 'text-amber-400 bg-amber-500/15 border-amber-500/30', badge: 'bg-amber-500' },
  resolved: { label: 'تم الحل ✓', color: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30', badge: 'bg-emerald-500' },
  waiting_employee: { label: 'بانتظار توضيح', color: 'text-cyan-400 bg-cyan-500/15 border-cyan-500/30', badge: 'bg-cyan-500' },
};

const QUICK_DEV_REPLIES = [
  'تم الاستلام وجاري المعالجة 👍',
  'تم الحل وتحديث النظام، يرجى التحديث ✓',
  'يرجى إرسال صورة توضيحية للمشكلة',
];

const EXCLUDED_HUB_IDS = new Set(['quality_roster_hub', 'employee_form_submissions_hub']);

export const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;

export function isAttachmentExpired(attachment: any, createdAt: any): boolean {
  if (!attachment) return false;
  if (attachment.expired) return true;
  let timeMs = attachment.uploadedAt ? Number(attachment.uploadedAt) : 0;
  if (!timeMs) timeMs = parseMsgTimestamp(createdAt);
  if (!timeMs || isNaN(timeMs)) return false;
  return Date.now() - timeMs > FIVE_DAYS_MS;
}

/* ───────────── محرك الصوت الخفيف المشترك ───────────── */
let sharedAudioCtx: AudioContext | null = null;
function getSharedAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedAudioCtx) {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return null;
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state !== 'running') sharedAudioCtx.resume().catch(() => {});
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function playChatTone(type: 'sent' | 'received' | 'pop') {
  if (typeof window === 'undefined') return;
  try {
    if (localStorage.getItem('opdc_chat_sound_muted') === 'true') return;
    if (type === 'received') {
      // نغمة بيانو رومانسية هادئة ومميزة لرسائل المحادثة
      soundEffects.playRomanticMessageChime();
      return;
    }
    const ctx = getSharedAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(type === 'sent' ? 523.25 : 440, now);
    osc.frequency.exponentialRampToValueAtTime(type === 'sent' ? 659.25 : 523.25, now + 0.08);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  } catch { /* */ }
}

/* ───────────── فهرس الملاك المؤقت O(1) بدل إعادة البناء في كل تصيير ───────────── */
let cachedRosterAt = 0;
let cachedByName = new Map<string, any>();
let cachedById = new Map<string, any>();
let cachedRosterList: any[] = [];

function getCachedRosterIndex() {
  const now = Date.now();
  if (cachedRosterAt > 0 && now - cachedRosterAt < 30000) {
    return { byName: cachedByName, byId: cachedById, list: cachedRosterList };
  }
  const roster = buildQualityStaffRoster(readStaffCache());
  const byName = new Map<string, any>();
  const byId = new Map<string, any>();
  roster.forEach((s: any) => {
    const nm = String(s?.name || '').trim();
    const id = String(s?.id || '').trim().toLowerCase();
    if (nm) byName.set(nm, s);
    if (id) byId.set(id, s);
  });
  cachedByName = byName;
  cachedById = byId;
  cachedRosterList = roster;
  cachedRosterAt = now;
  return { byName, byId, list: roster };
}

if (typeof window !== 'undefined') {
  window.addEventListener('opdc_staff_cache_updated', () => {
    cachedRosterAt = 0;
  });
}

export function resolveEmployeeInfo(thread: any, fallbackUser?: any) {
  const name = String(thread?.employeeName || fallbackUser?.name || fallbackUser?.displayName || 'الموظف').trim();
  const username = String(thread?.employeeUsername || fallbackUser?.username || '').trim().toLowerCase();

  const { byName, byId } = getCachedRosterIndex();
  const matched = (name && byName.get(name)) || (username && byId.get(username)) || null;

  let workplace = thread?.employeeWorkplace || fallbackUser?.workplace || fallbackUser?.assignedBranch;
  if (!workplace || workplace === 'قسم التنسيق والمتابعة المركزي' || workplace === 'الموظف' || workplace === 'القسم') {
    workplace = matched
      ? (matched.unit ? `${matched.department} - ${matched.unit}` : matched.department)
      : 'قسم التنسيق والمتابعة المركزي';
  }

  const role = thread?.employeeRole || fallbackUser?.role || matched?.role || 'موظف';
  const title = matched?.jobTitle || thread?.employeeRole || 'موظف';
  const position = matched?.position || '';

  return { name, workplace, role, title, position };
}

export function isMessageForThread(msg: any, targetThreadId: string | null | undefined, expectedEmpName?: string): boolean {
  if (!msg || !targetThreadId) return false;
  if (msg.threadId && msg.threadId !== targetThreadId) return false;
  if (msg.senderRole === 'employee') {
    if (msg.senderId && msg.senderId !== targetThreadId) {
      const sId = String(msg.senderId).toLowerCase();
      const tId = String(targetThreadId).toLowerCase();
      if (sId !== tId && !sId.includes(tId) && !tId.includes(sId)) return false;
    }
    if (expectedEmpName && msg.senderName) {
      const cleanExpected = expectedEmpName.trim().replace(/\s+/g, ' ');
      const cleanSender = String(msg.senderName).trim().replace(/\s+/g, ' ');
      if (cleanExpected !== cleanSender && cleanSender !== 'الموظف' && cleanExpected !== 'الموظف') return false;
    }
  }
  return true;
}

function parseMsgTimestamp(createdAt: any, fallbackMs?: any): number {
  if (!createdAt) return typeof fallbackMs === 'number' && fallbackMs > 0 ? fallbackMs : 0;
  if (typeof createdAt === 'number') return createdAt;
  if (createdAt instanceof Date) return createdAt.getTime();
  if (typeof createdAt.toMillis === 'function') return createdAt.toMillis();
  if (typeof createdAt.toDate === 'function') return createdAt.toDate().getTime();
  if (typeof createdAt.seconds === 'number') return createdAt.seconds * 1000;
  if (typeof createdAt._seconds === 'number') return createdAt._seconds * 1000;
  const parsed = new Date(createdAt).getTime();
  if (!isNaN(parsed) && parsed > 0) return parsed;
  return typeof fallbackMs === 'number' && fallbackMs > 0 ? fallbackMs : 0;
}

function formatMsgClock(createdAt: any): string {
  const ts = parseMsgTimestamp(createdAt);
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString('ar-IQ', { hour: 'numeric', minute: '2-digit', hour12: true });
  } catch {
    const d = new Date(ts);
    return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

function formatMsgDay(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((start(new Date()) - start(d)) / 86400000);
  if (diffDays === 0) return 'اليوم';
  if (diffDays === 1) return 'أمس';
  try {
    return d.toLocaleDateString('ar-IQ', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  }
}

function areMessageListsEqual(prev: any[], next: any[]): boolean {
  if (prev === next) return true;
  if (!Array.isArray(prev) || !Array.isArray(next) || prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i++) {
    const a = prev[i];
    const b = next[i];
    if (a.id !== b.id || a.text !== b.text || a.read !== b.read || a.editedAt !== b.editedAt) return false;
  }
  return true;
}

function mergeAndSortMessages(existing: any[], incoming: any[]): any[] {
  const map = new Map<string, any>();
  const getMsgTime = (m: any) => parseMsgTimestamp(m?.createdAt, m?.clientAt || m?.uploadedAt);
  const makeKey = (m: any) => {
    if (m.id && typeof m.id === 'string' && m.id.trim() !== '' && !m.id.startsWith('init_') && !m.id.startsWith('temp_')) {
      return m.id;
    }
    return `${m.senderId || 'usr'}_${getMsgTime(m)}_${(m.text || '').slice(0, 30)}`;
  };
  const sanitizeItem = (m: any, idx: number) => {
    if (!m || typeof m !== 'object') return m;
    const ts = getMsgTime(m) || Date.now();
    const safeId =
      m.id && typeof m.id === 'string' && m.id.trim() !== ''
        ? m.id
        : `msg_${m.senderId || 'anon'}_${ts}_${idx}`;
    return {
      ...m,
      id: safeId,
      clientAt: m.clientAt || ts,
      createdAt: getMsgTime(m) > 0 ? m.createdAt : new Date(ts).toISOString(),
    };
  };

  (existing || []).forEach((m, idx) => {
    const s = sanitizeItem(m, idx);
    map.set(makeKey(s), s);
  });
  (incoming || []).forEach((m, idx) => {
    const s = sanitizeItem(m, idx);
    const key = makeKey(s);
    const prev = map.get(key);
    if (!prev) {
      map.set(key, s);
    } else {
      const incTs = getMsgTime(m);
      map.set(key, {
        ...prev,
        ...s,
        id: prev.id || s.id,
        clientAt: prev.clientAt || s.clientAt,
        createdAt: incTs > 0 ? m.createdAt : prev.createdAt,
      });
    }
  });

  return Array.from(map.values()).sort((a, b) => {
    const diff = getMsgTime(a) - getMsgTime(b);
    if (diff !== 0) return diff;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

function isFirebaseFieldValue(val: any): boolean {
  if (!val || typeof val !== 'object') return false;
  return (
    val._methodName !== undefined ||
    val._delegate !== undefined ||
    typeof val.isEqual === 'function' ||
    Boolean(val.constructor?.name?.includes('FieldValue'))
  );
}

function cleanFirestoreData(data: any): any {
  if (data === null || data === undefined) return null;
  if (typeof data !== 'object' || data instanceof Date || isFirebaseFieldValue(data)) return data;
  if (Array.isArray(data)) return data.map(cleanFirestoreData).filter((v) => v !== undefined);
  const clean: Record<string, any> = {};
  for (const [key, val] of Object.entries(data)) {
    if (val !== undefined) clean[key] = cleanFirestoreData(val);
  }
  return clean;
}

function saveCacheIdle(key: string, val: any) {
  if (typeof window === 'undefined') return;
  const run = () => {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch { /* */ }
  };
  const ric = (window as any).requestIdleCallback;
  if (ric) ric(run, { timeout: 1500 });
  else window.setTimeout(run, 50);
}

/* ───────────── مشغل الصوت الخفيف ───────────── */
const WhatsAppAudioPlayer = React.memo(function WhatsAppAudioPlayer({ audioUrl }: { audioUrl: string }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState('0:00');
  const [currentTime, setCurrentTime] = useState('0:00');
  const [progress, setProgress] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  };

  return (
    <div className="flex items-center gap-3 p-2 bg-slate-900/60 rounded-2xl min-w-[210px] max-w-xs border border-white/10" dir="ltr">
      <audio
        ref={audioRef}
        preload="metadata"
        src={audioUrl}
        onTimeUpdate={() => {
          if (!audioRef.current) return;
          const cur = audioRef.current.currentTime;
          const dur = audioRef.current.duration || 1;
          setProgress((cur / dur) * 100);
          setCurrentTime(`${Math.floor(cur / 60)}:${String(Math.floor(cur % 60)).padStart(2, '0')}`);
        }}
        onLoadedMetadata={() => {
          if (!audioRef.current) return;
          const dur = audioRef.current.duration;
          if (!isNaN(dur) && isFinite(dur)) {
            setDuration(`${Math.floor(dur / 60)}:${String(Math.floor(dur % 60)).padStart(2, '0')}`);
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          setProgress(0);
        }}
      />
      <button
        type="button"
        onClick={togglePlay}
        className="w-8 h-8 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center flex-shrink-0"
      >
        {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
      </button>
      <div className="flex-1">
        <div className="w-full bg-slate-700/60 h-1.5 rounded-full overflow-hidden">
          <div className="bg-emerald-400 h-full" style={{ width: `${progress}%` }} />
        </div>
        <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono">
          <span>{isPlaying ? currentTime : duration}</span>
          <span className="text-emerald-400 font-bold">صوتي</span>
        </div>
      </div>
    </div>
  );
});

/* ───────────── عنصر المحادثة في القائمة الجانبية (مغلّف بـ memo لعدم إعادة التصيير) ───────────── */
const ThreadListItem = React.memo(function ThreadListItem({
  thread,
  isSelected,
  onSelect,
  onDelete,
}: {
  thread: any;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onDelete: (t: any) => void;
}) {
  const unread = Number(thread.unreadByProgrammer) || 0;
  const empDetails = resolveEmployeeInfo(thread);
  const statusLabel = thread.status === 'resolved' ? 'منجز ✓' : thread.status === 'in_progress' ? 'قيد المتابعة' : 'جديد';

  return (
    <div
      onClick={() => onSelect(thread.id)}
      style={{ contentVisibility: 'auto', containIntrinsicSize: '68px' } as React.CSSProperties}
      className={`w-full px-3 py-2.5 text-right flex flex-col gap-0.5 hover:bg-[#20332a]/70 cursor-pointer group relative ${
        isSelected ? 'bg-[#2a4236] border-r-4 border-emerald-500' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-xs font-black text-white truncate">{empDetails.name}</span>
        <div className="flex items-center gap-1 shrink-0">
          {unread > 0 && !isSelected && (
            <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black">
              {unread}
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(thread);
            }}
            className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/20 opacity-70 group-hover:opacity-100"
            title="حذف المحادثة"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="text-emerald-400/90 font-bold truncate max-w-[145px]">{empDetails.workplace}</span>
        <span className="text-slate-400 shrink-0">{statusLabel}</span>
      </div>
      <p className="text-[11px] text-slate-400 truncate mt-0.5">{thread.lastMessage || 'بدء المحادثة'}</p>
    </div>
  );
});

/* ───────────── صندوق الكتابة المعزول (الكتابة بسرعة 0ms بدون إعادة رسم الرسائل أو القائمة) ───────────── */
const ChatComposer = React.memo(function ChatComposer({
  isProgrammer,
  editingMessage,
  onCancelEdit,
  onSend,
  onEmployeeFocus,
}: {
  isProgrammer: boolean;
  editingMessage: { id: string; text: string } | null;
  onCancelEdit: () => void;
  onSend: (payload: {
    text: string;
    attachmentImage: string | null;
    attachmentName: string;
    attachmentType: 'image' | 'file' | 'audio';
  }) => void;
  onEmployeeFocus?: () => void;
}) {
  const [text, setText] = useState('');
  const [attachmentImage, setAttachmentImage] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentType, setAttachmentType] = useState<'image' | 'file' | 'audio'>('image');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<any>(null);

  useEffect(() => {
    if (editingMessage) setText(editingMessage.text || '');
  }, [editingMessage]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.type.startsWith('image/')) {
        const compressed = await compressDocumentScan(file);
        setAttachmentImage(compressed);
        setAttachmentName(file.name);
        setAttachmentType('image');
      } else {
        // رفع ملفات PDF / Excel / Word إلى Firebase Storage لتجنب حد Firestore (1MB) الذي يسبب خطأ «بيانات ناقصة أو غير صحيحة»
        let uploadedUrl = '';
        try {
          const safeName = file.name.replace(/[^a-zA-Z0-9._\-\u0600-\u06FF]/g, '_');
          const fileRef = storageRef(storage, `dev_chat_attachments/${Date.now()}_${safeName}`);
          await uploadBytes(fileRef, file, { contentType: file.type || 'application/octet-stream' });
          uploadedUrl = await getDownloadURL(fileRef);
        } catch (storageErr) {
          console.warn('Dev chat storage upload fallback:', storageErr);
        }
        if (uploadedUrl) {
          setAttachmentImage(uploadedUrl);
          setAttachmentName(file.name);
          setAttachmentType('file');
        } else if (file.size <= 650 * 1024) {
          const reader = new FileReader();
          reader.onload = () => {
            setAttachmentImage(reader.result as string);
            setAttachmentName(file.name);
            setAttachmentType('file');
          };
          reader.readAsDataURL(file);
        } else {
          globalShowAlert('حجم الملف كبير وتعذر رفعه إلى السحابة حالياً — يرجى تقليل حجم الملف أو إعادة المحاولة.', 'warning');
          return;
        }
      }
      playChatTone('pop');
    } catch { /* */ } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (docInputRef.current) docInputRef.current.value = '';
    }
  };

  const startRecording = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        alert('المتصفح لا يدعم التسجيل الصوتي المباشر');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;
      audioChunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          setAttachmentImage(reader.result as string);
          setAttachmentName(`رسالة_صوتية_${new Date().toLocaleTimeString('ar-IQ')}.webm`);
          setAttachmentType('audio');
          playChatTone('pop');
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((tr) => tr.stop());
      };
      mr.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => setRecordingSeconds((s) => s + 1), 1000);
    } catch {
      alert('يرجى منح إذن الميكروفون للتسجيل الصوتي');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      audioChunksRef.current = [];
    }
  };

  const submitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed && !attachmentImage) return;
    onSend({ text: trimmed, attachmentImage, attachmentName, attachmentType });
    setText('');
    setAttachmentImage(null);
    setAttachmentName('');
  };

  return (
    <div className="flex-shrink-0 bg-[#112119] border-t border-slate-800">
      {/* ردود سريعة مختصرة للمبرمج */}
      {isProgrammer && !editingMessage && (
        <div className="px-2.5 py-1.5 flex items-center gap-1.5 overflow-x-auto border-b border-slate-800/70">
          {QUICK_DEV_REPLIES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onSend({ text: r, attachmentImage: null, attachmentName: '', attachmentType: 'image' })}
              className="px-2.5 py-1 rounded-xl bg-[#20332a] hover:bg-[#2a4236] text-[11px] font-bold text-slate-200 whitespace-nowrap border border-slate-700/60"
            >
              {r}
            </button>
          ))}
        </div>
      )}

      {attachmentImage && (
        <div className="px-3 py-2 bg-[#182920] border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {attachmentType === 'image' ? (
              <img src={attachmentImage} alt="معاينة" className="w-10 h-10 rounded-lg object-cover border border-white/20" />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                {attachmentType === 'audio' ? <Mic className="w-4 h-4" /> : <FileSpreadsheet className="w-4 h-4" />}
              </div>
            )}
            <span className="text-xs font-bold text-white truncate">{attachmentName}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setAttachmentImage(null);
              setAttachmentName('');
            }}
            className="p-1 rounded-full text-slate-400 hover:text-rose-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {editingMessage && (
        <div className="px-3 py-1.5 bg-[#182920] border-b border-emerald-500/30 flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 truncate text-slate-200">
            <Edit3 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="font-bold">تعديل:</span>
            <span className="truncate text-slate-400">{editingMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setText('');
              onCancelEdit();
            }}
            className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[11px] font-bold"
          >
            إلغاء
          </button>
        </div>
      )}

      {isRecording ? (
        <div className="px-3 py-2.5 bg-[#182920] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-rose-500 animate-ping" />
            <span className="text-xs font-black text-rose-400">جاري التسجيل...</span>
            <span className="text-xs font-mono font-bold text-white">
              0:{recordingSeconds < 10 ? '0' : ''}{recordingSeconds}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={cancelRecording} className="px-2.5 py-1 rounded-lg bg-slate-800 text-xs font-bold text-slate-300">
              إلغاء
            </button>
            <button type="button" onClick={stopRecording} className="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 text-xs font-black">
              إرفاق
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={submitForm}
          className="p-2 sm:p-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] flex items-center gap-1.5"
        >
          <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-2 rounded-full hover:bg-[#20332a] text-slate-400 hover:text-emerald-400 flex-shrink-0"
            title="إرفاق صورة"
          >
            <ImageIcon className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <input type="file" ref={docInputRef} onChange={handleFileChange} accept=".xlsx,.xls,.docx,.doc,.pdf,.txt" className="hidden" />
          <button
            type="button"
            onClick={() => docInputRef.current?.click()}
            className="p-2 rounded-full hover:bg-[#20332a] text-slate-400 hover:text-emerald-400 flex-shrink-0"
            title="إرفاق ملف"
          >
            <Paperclip className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <input
            type="text"
            data-chat-input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onFocus={onEmployeeFocus}
            placeholder={isProgrammer ? 'اكتب ردك السريع...' : 'اكتب رسالتك للدعم الفني...'}
            className="flex-1 min-w-0 h-10 px-3.5 rounded-2xl bg-[#20332a] border border-transparent text-xs sm:text-sm text-white placeholder-slate-400 outline-none focus:border-emerald-500/50 font-medium"
          />

          {!text.trim() && !attachmentImage ? (
            <button
              type="button"
              onClick={startRecording}
              className="w-10 h-10 rounded-full bg-[#20332a] hover:bg-emerald-500 hover:text-slate-950 text-emerald-400 flex items-center justify-center flex-shrink-0"
              title="تسجيل صوتي"
            >
              <Mic className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          ) : (
            <button
              type="submit"
              className="w-10 h-10 rounded-full bg-[#00a884] hover:bg-[#00c298] text-slate-950 font-black flex items-center justify-center flex-shrink-0"
              title={editingMessage ? 'حفظ التعديل' : 'إرسال'}
            >
              {editingMessage ? <CheckCircle2 className="w-5 h-5" /> : <Send className="w-4 h-4 sm:w-5 sm:h-5 ml-0.5" />}
            </button>
          )}
        </form>
      )}
    </div>
  );
});

/* ───────────── المكون الرئيسي المختصر والسريع للوحة المبرمج ومراسلة الدعم ───────────── */
interface DeveloperSupportChatProps {
  isOpen?: boolean;
  onClose?: () => void;
  floatingButtonOnly?: boolean;
  embedded?: boolean;
}

export default function DeveloperSupportChat({
  isOpen: propIsOpen,
  onClose: propOnClose,
  embedded = false,
}: DeveloperSupportChatProps) {
  const { user, profile } = useAuth();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isOpen = propIsOpen !== undefined ? propIsOpen : internalIsOpen;
  const setIsOpen = useCallback(
    (val: boolean) => {
      if (propOnClose && !val) propOnClose();
      setInternalIsOpen(val);
    },
    [propOnClose]
  );

  const isProgrammer = useMemo(() => isProgrammerRole(profile || user), [profile, user]);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isSoundMuted, setIsSoundMuted] = useState(() =>
    typeof window !== 'undefined' ? localStorage.getItem('opdc_chat_sound_muted') === 'true' : false
  );

  const toggleSound = () => {
    const next = !isSoundMuted;
    setIsSoundMuted(next);
    if (typeof window !== 'undefined') localStorage.setItem('opdc_chat_sound_muted', String(next));
    if (!next) playChatTone('pop');
  };

  const detectedPageTitle = useMemo(() => {
    const fullPath = `${pathname}${searchParams ? '?' + searchParams.toString() : ''}`;
    const found = SYSTEM_PAGES_LIST.find((p) => p.url === fullPath || pathname.startsWith(p.url.split('?')[0]));
    return found ? found.title : 'الصفحة الحالية';
  }, [pathname, searchParams]);

  useEffect(() => {
    const onOpen = () => setIsOpen(true);
    window.addEventListener('open-dev-chat', onOpen);
    return () => window.removeEventListener('open-dev-chat', onOpen);
  }, [setIsOpen]);

  const [employeeThread, setEmployeeThread] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [msgWindowLimit, setMsgWindowLimit] = useState<number>(50);

  const [allThreads, setAllThreads] = useState<any[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem('opdc_chat_threads_cache');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [selectedEmployeeId, setSelectedEmployeeIdState] = useState<string | null>(() =>
    typeof window !== 'undefined' ? localStorage.getItem('opdc_last_selected_chat_employee') || null : null
  );

  const setSelectedEmployeeId = useCallback((id: string | null) => {
    setSelectedEmployeeIdState(id);
    setMsgWindowLimit(50);
    if (typeof window !== 'undefined') {
      if (id) localStorage.setItem('opdc_last_selected_chat_employee', id);
      else localStorage.removeItem('opdc_last_selected_chat_employee');
    }
  }, []);

  const [searchEmployeeQuery, setSearchEmployeeQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchEmployeeQuery);
  const [statusFilter, setStatusFilter] = useState<'all' | 'unread' | 'open'>('all');

  const [editingMessage, setEditingMessage] = useState<{ id: string; text: string } | null>(null);
  const [previewZoomImage, setPreviewZoomImage] = useState<string | null>(null);
  const [threadToDelete, setThreadToDelete] = useState<any | null>(null);
  const [isDeletingThread, setIsDeletingThread] = useState(false);

  // نافذة بدء محادثة جديدة: لا نجلب users_login إلا عند فتحها فعلياً!
  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [newChatSearch, setNewChatSearch] = useState('');
  const deferredNewChatSearch = useDeferredValue(newChatSearch);
  const [systemUsers, setSystemUsers] = useState<any[]>([]);
  const loadedSystemUsersRef = useRef(false);

  useEffect(() => {
    if (!showNewChatModal || !isProgrammer || loadedSystemUsersRef.current) return;
    loadedSystemUsersRef.current = true;
    getDocs(collection(db, 'users_login'))
      .then((snap) => setSystemUsers(snap.docs.map((d) => ({ uid: d.id, ...d.data() }))))
      .catch(() => {
        loadedSystemUsersRef.current = false;
      });
  }, [showNewChatModal, isProgrammer]);

  const allSystemStaff = useMemo(() => {
    if (!showNewChatModal || !isProgrammer) return [];
    const map = new Map<string, any>();
    const { list: roster, byName, byId } = getCachedRosterIndex();

    systemUsers.forEach((u) => {
      if (u.role === 'programmer' || isProgrammerRole(u.name) || isProgrammerRole(u.username)) return;
      const uNameTrim = String(u.name || '').trim();
      const matched = (uNameTrim && byName.get(uNameTrim)) || (u.username && byId.get(String(u.username).toLowerCase()));
      map.set(u.uid, {
        uid: u.uid,
        id: u.username || matched?.id || u.uid,
        name: String(matched?.name || u.name || u.displayName || u.username || 'موظف').trim(),
        department: matched?.department || u.department || 'قسم التنسيق والمتابعة المركزي',
        unit: matched?.unit || u.unit || '',
        role: u.role || matched?.role || 'employee',
        jobTitle: matched?.jobTitle || u.jobTitle || '',
      });
    });

    roster.forEach((s: any) => {
      const sNameTrim = String(s.name || '').trim();
      if (!sNameTrim || isProgrammerRole(sNameTrim) || isProgrammerRole(s.id)) return;
      const already = Array.from(map.values()).some((v) => v.id === s.id || v.name === sNameTrim);
      if (!already) {
        map.set(s.id, {
          uid: s.id,
          id: s.id,
          name: sNameTrim,
          department: s.department || 'قسم التنسيق والمتابعة المركزي',
          unit: s.unit || '',
          role: s.role || 'employee',
          jobTitle: s.jobTitle || '',
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ar'));
  }, [showNewChatModal, isProgrammer, systemUsers]);

  const allThreadsRef = useRef<any[]>(allThreads);
  allThreadsRef.current = allThreads;
  const selectedEmployeeIdRef = useRef<string | null>(selectedEmployeeId);
  selectedEmployeeIdRef.current = selectedEmployeeId;

  const currentTargetThreadId = isProgrammer ? selectedEmployeeId : user?.uid;
  const isPanelActive = (isOpen || embedded) && !isMinimized;

  const chatContainerRef = useRef<HTMLDivElement>(null);
  const isUserScrolledUpRef = useRef(false);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState(false);

  const scrollToBottom = useCallback(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
    isUserScrolledUpRef.current = false;
    setShowScrollBottomBtn(false);
  }, []);

  const handleChatScroll = useCallback(() => {
    const el = chatContainerRef.current;
    if (!el) return;
    const isUp = el.scrollHeight - el.scrollTop - el.clientHeight > 60;
    isUserScrolledUpRef.current = isUp;
    setShowScrollBottomBtn(isUp);
  }, []);

  // استرجاع أحدث المحادثات للمبرمج مرتّبة تنازلياً حسب آخر رسالة (الأحدث أولاً دائماً)
  useEffect(() => {
    if (!user || !isProgrammer || !isPanelActive) return;
    const q = query(collection(db, 'developer_chats'), orderBy('updatedAt', 'desc'), limit(80));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const threads = snap.docs
          .filter((d) => !d.id.startsWith('__') && !EXCLUDED_HUB_IDS.has(d.id))
          .map((d) => {
            const raw = d.data();
            // نتجنب نسخ مصفوفة messages القديمة الضخمة داخل كاش القائمة الجانبية
            const { messages: _legacyMsgs, ...lite } = raw as any;
            void _legacyMsgs;
            return { id: d.id, ...lite };
          })
          .sort((a: any, b: any) => {
            const ta = parseMsgTimestamp(a.updatedAt || a.lastMessageAt);
            const tb = parseMsgTimestamp(b.updatedAt || b.lastMessageAt);
            return tb - ta;
          });

        setAllThreads(threads);
        saveCacheIdle('opdc_chat_threads_cache', threads.slice(0, 40));

        if (!selectedEmployeeIdRef.current && threads.length > 0 && typeof window !== 'undefined' && window.innerWidth >= 768) {
          const savedId = localStorage.getItem('opdc_last_selected_chat_employee');
          setSelectedEmployeeId(savedId && threads.some((t) => t.id === savedId) ? savedId : threads[0].id);
        }
      },
      () => {}
    );
    return () => unsub();
  }, [user, isProgrammer, isPanelActive, setSelectedEmployeeId]);

  // اشتراك خفيف في رسائل المحادثة المفتوحة حالياً فقط (80 رسالة كحد أقصى بدل 400)
  useEffect(() => {
    if (!user || !isPanelActive || !currentTargetThreadId) {
      if (!currentTargetThreadId) setMessages([]);
      return;
    }

    const tid = currentTargetThreadId;
    const curThread = allThreadsRef.current.find((t) => t.id === tid);
    const expectedEmpName = curThread?.employeeName;

    // 1. تحميل فوري من الكاش المحلي
    let seeded = false;
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem(`opdc_chat_cache_${tid}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setMessages(parsed.filter((m) => isMessageForThread(m, tid, expectedEmpName)));
            seeded = true;
          }
        }
      } catch { /* */ }
    }
    if (!seeded) setMessages([]);

    // 2. وثيقة المحادثة (للحالة وعدادات القراءة وأي رسائل قديمة مضمنة)
    const unsubDoc = onSnapshot(
      doc(db, 'developer_chats', tid),
      (snap) => {
        if (!snap.exists()) {
          if (!isProgrammer) setEmployeeThread(null);
          return;
        }
        const d = snap.data();
        if (!isProgrammer) setEmployeeThread({ id: snap.id, ...d });
        if (Array.isArray(d.messages) && d.messages.length > 0) {
          const cleanLegacy = d.messages.filter((m: any) => isMessageForThread(m, tid, d.employeeName || expectedEmpName));
          setMessages((prev) => {
            const next = mergeAndSortMessages(prev, cleanLegacy);
            return areMessageListsEqual(prev, next) ? prev : next;
          });
        }
      },
      () => {}
    );

    // 3. المجموعة الفرعية للرسائل: جلب أحدث 120 رسالة تنازلياً حتى تظهر آخر الرسائل دائماً مهما طالت المحادثة
    const unsubSub = onSnapshot(
      query(collection(db, 'developer_chats', tid, 'messages'), orderBy('createdAt', 'desc'), limit(120)),
      (snap) => {
        const subMsgs = snap.docs
          .map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }), _docId: d.id }))
          .filter((m) => isMessageForThread(m, tid, expectedEmpName));

        if (subMsgs.length > 0) {
          setMessages((prev) => {
            const next = mergeAndSortMessages(prev, subMsgs);
            if (areMessageListsEqual(prev, next)) return prev;
            const lite = next.slice(-60).map((m) =>
              m?.attachment?.url && String(m.attachment.url).length > 35000
                ? { ...m, attachment: { ...m.attachment, url: '' } }
                : m
            );
            saveCacheIdle(`opdc_chat_cache_${tid}`, lite);
            return next;
          });
          if (!isUserScrolledUpRef.current) {
            setTimeout(scrollToBottom, 30);
          }
        }
      },
      () => {}
    );

    return () => {
      unsubDoc();
      unsubSub();
    };
  }, [user, isProgrammer, isPanelActive, currentTargetThreadId]);

  // تمرير فوري لأسفل عند فتح المحادثة أو التبديل
  useEffect(() => {
    if (!isPanelActive || !currentTargetThreadId) return;
    if (!isUserScrolledUpRef.current) {
      const t = setTimeout(scrollToBottom, 20);
      return () => clearTimeout(t);
    }
  }, [messages.length, isPanelActive, currentTargetThreadId, scrollToBottom]);

  // تصفير عداد غير المقروء للمحادثة المفتوحة بعملية كتابة واحدة فقط
  useEffect(() => {
    if (!user || !isPanelActive || !currentTargetThreadId) return;
    const nowIso = new Date().toISOString();
    if (isProgrammer) {
      const cur = allThreadsRef.current.find((t) => t.id === currentTargetThreadId);
      if ((Number(cur?.unreadByProgrammer) || 0) > 0) {
        setAllThreads((prev) => prev.map((t) => (t.id === currentTargetThreadId ? { ...t, unreadByProgrammer: 0, programmerLastReadAt: nowIso } : t)));
        setDoc(doc(db, 'developer_chats', currentTargetThreadId), { unreadByProgrammer: 0, programmerLastReadAt: nowIso }, { merge: true }).catch(() => {});
      }
    } else if ((Number(employeeThread?.unreadByEmployee) || 0) > 0) {
      setDoc(doc(db, 'developer_chats', currentTargetThreadId), { unreadByEmployee: 0, employeeLastReadAt: nowIso }, { merge: true }).catch(() => {});
    }
  }, [user, isProgrammer, isPanelActive, currentTargetThreadId, employeeThread?.unreadByEmployee]);

  const handleSelectThread = useCallback(
    (threadId: string) => {
      setSelectedEmployeeId(threadId);
      setEditingMessage(null);
      isUserScrolledUpRef.current = false;
      setTimeout(scrollToBottom, 40);
      playChatTone('pop');
      setAllThreads((prev) =>
        prev.map((t) =>
          t.id === threadId
            ? { ...t, unreadByProgrammer: 0, status: !t.status || t.status === 'open' ? 'in_progress' : t.status }
            : t
        )
      );
      const cur = allThreadsRef.current.find((t) => t.id === threadId);
      const nextStatus = !cur?.status || cur.status === 'open' ? 'in_progress' : cur.status;
      setDoc(doc(db, 'developer_chats', threadId), { unreadByProgrammer: 0, status: nextStatus, programmerLastReadAt: new Date().toISOString() }, { merge: true }).catch(() => {});
    },
    [setSelectedEmployeeId]
  );

  const handleStartChatWithStaff = useCallback(
    (staff: any) => {
      const tid = staff.uid || staff.id;
      const existing = allThreadsRef.current.find(
        (t) => t.id === tid || t.employeeId === tid || (staff.id && t.employeeUsername === staff.id) || (staff.name && t.employeeName === staff.name)
      );
      const actualId = existing ? existing.id : tid;
      setSelectedEmployeeId(actualId);
      if (!existing) {
        setAllThreads((prev) => [
          {
            id: actualId,
            employeeId: actualId,
            employeeName: staff.name,
            employeeWorkplace: staff.unit ? `${staff.department} - ${staff.unit}` : staff.department,
            employeeRole: staff.role || 'موظف',
            employeeUsername: staff.id || '',
            status: 'open',
            updatedAt: new Date().toISOString(),
          },
          ...prev,
        ]);
        setMessages([]);
      }
      setShowNewChatModal(false);
    },
    [setSelectedEmployeeId]
  );

  const handleDeleteConversation = async (threadId: string) => {
    if (!threadId || isDeletingThread) return;
    setIsDeletingThread(true);
    try {
      await deleteDoc(doc(db, 'developer_chats', threadId)).catch(() => {});
      if (typeof window !== 'undefined') localStorage.removeItem(`opdc_chat_cache_${threadId}`);
      setAllThreads((prev) => {
        const next = prev.filter((t) => t.id !== threadId);
        saveCacheIdle('opdc_chat_threads_cache', next.slice(0, 40));
        return next;
      });
      if (selectedEmployeeIdRef.current === threadId) {
        const rem = allThreadsRef.current.filter((t) => t.id !== threadId);
        setSelectedEmployeeId(rem[0]?.id || null);
      }
      setThreadToDelete(null);
    } finally {
      setIsDeletingThread(false);
    }
  };

  const handleUpdateStatus = async (newStatus: string) => {
    if (!selectedEmployeeId || !isProgrammer || !user) return;
    const label = STATUS_MAP[newStatus]?.label || newStatus;
    const statusMsg = {
      id: `status_${Date.now()}`,
      senderId: user.uid,
      senderName: 'حيدر رحمن',
      senderRole: 'system',
      text: `تم تحديث حالة المحادثة: ${label}`,
      createdAt: new Date().toISOString(),
      read: false,
    };
    setAllThreads((prev) => prev.map((t) => (t.id === selectedEmployeeId ? { ...t, status: newStatus } : t)));
    setMessages((prev) => mergeAndSortMessages(prev, [statusMsg]));
    setDoc(doc(db, 'developer_chats', selectedEmployeeId), { status: newStatus, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
    addDoc(collection(db, 'developer_chats', selectedEmployeeId, 'messages'), { ...statusMsg, createdAt: serverTimestamp() }).catch(() => {});
  };

  const handleSendFromComposer = useCallback(
    ({
      text,
      attachmentImage,
      attachmentName,
      attachmentType,
    }: {
      text: string;
      attachmentImage: string | null;
      attachmentName: string;
      attachmentType: 'image' | 'file' | 'audio';
    }) => {
      if (!user) return;
      let targetThreadId = isProgrammer ? selectedEmployeeIdRef.current : user.uid;
      if (!targetThreadId) targetThreadId = allThreadsRef.current[0]?.id || user.uid;

      if (editingMessage) {
        const editId = editingMessage.id;
        setEditingMessage(null);
        setMessages((prev) => prev.map((m) => (m.id === editId ? { ...m, text, isEdited: true, editedAt: new Date().toISOString() } : m)));
        updateDoc(doc(db, 'developer_chats', targetThreadId, 'messages', editId), {
          text,
          isEdited: true,
          editedAt: new Date().toISOString(),
        }).catch(() => {});
        playChatTone('pop');
        return;
      }

      playChatTone('sent');
      const rawEmp = isProgrammer
        ? allThreadsRef.current.find((t) => t.id === targetThreadId) || { employeeId: targetThreadId }
        : { employeeId: user.uid };
      const empResolved = resolveEmployeeInfo(rawEmp, profile || user);
      const nowMs = Date.now();
      const msgId = `msg_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;

      const msgPayload: any = {
        id: msgId,
        threadId: targetThreadId,
        senderId: user.uid,
        senderName: isProgrammer ? 'الدعم الفني' : empResolved.name,
        senderRole: isProgrammer ? 'programmer' : 'employee',
        text,
        createdAt: new Date(nowMs).toISOString(),
        clientAt: nowMs,
        read: false,
      };

      if (!isProgrammer) {
        msgPayload.pageContext = {
          title: detectedPageTitle,
          url: typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : pathname || '/',
        };
      }

      if (attachmentImage) {
        msgPayload.attachment = {
          url: attachmentImage,
          name: attachmentName || (attachmentType === 'audio' ? 'رسالة_صوتية.webm' : 'ملف_مرفق'),
          type: attachmentType,
          uploadedAt: nowMs,
        };
      }

      const cleanMsg = cleanFirestoreData(msgPayload);
      setMessages((prev) => mergeAndSortMessages(prev, [cleanMsg]));
      isUserScrolledUpRef.current = false;
      setTimeout(scrollToBottom, 20);

      const summaryText = text || (attachmentType === 'audio' ? '🎙️ رسالة صوتية' : '📎 مرفق');
      if (isProgrammer) {
        setAllThreads((prev) =>
          prev.map((t) => (t.id === targetThreadId ? { ...t, lastMessage: summaryText, updatedAt: new Date(nowMs).toISOString() } : t))
        );
      }

      const threadUpdate: Record<string, any> = {
        employeeId: targetThreadId,
        employeeName: empResolved.name || 'الموظف',
        employeeWorkplace: empResolved.workplace || '',
        employeeRole: empResolved.role || '',
        lastMessage: summaryText,
        lastSenderRole: isProgrammer ? 'programmer' : 'employee',
        updatedAt: serverTimestamp(),
        lastMessageAt: serverTimestamp(),
      };
      if (isProgrammer) {
        threadUpdate.unreadByEmployee = increment(1);
      } else {
        threadUpdate.unreadByProgrammer = increment(1);
        threadUpdate.activeIssueTitle = detectedPageTitle;
        threadUpdate.activeIssueUrl = typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : pathname || '/';
        if (!employeeThread?.status || employeeThread.status === 'resolved') {
          threadUpdate.status = 'open';
        }
      }

      Promise.all([
        setDoc(doc(db, 'developer_chats', targetThreadId), threadUpdate, { merge: true }),
        setDoc(doc(db, 'developer_chats', targetThreadId, 'messages', msgId), { ...cleanMsg, createdAt: serverTimestamp() }, { merge: true }),
      ]).catch((err) => {
        console.warn('Chat save error:', err);
        globalShowAlert('تعذر حفظ الرسالة في السحابة حالياً، يرجى التحقق من الاتصال.', 'warning');
      });
    },
    [user, isProgrammer, editingMessage, profile, detectedPageTitle, pathname, employeeThread?.status, scrollToBottom]
  );

  const currentActiveThread = useMemo(
    () => (isProgrammer ? allThreads.find((t) => t.id === selectedEmployeeId) : employeeThread),
    [isProgrammer, allThreads, selectedEmployeeId, employeeThread]
  );

  const activeEmpDetails = useMemo(
    () => resolveEmployeeInfo(currentActiveThread, profile || user),
    [currentActiveThread, profile, user]
  );

  const filteredThreads = useMemo(() => {
    if (!isProgrammer) return [];
    const q = deferredSearchQuery.trim().toLowerCase();
    return allThreads.filter((t) => {
      if (statusFilter === 'unread' && (Number(t.unreadByProgrammer) || 0) <= 0) return false;
      if (statusFilter === 'open' && t.status === 'resolved') return false;
      if (!q) return true;
      return (
        String(t.employeeName || '').toLowerCase().includes(q) ||
        String(t.employeeWorkplace || '').toLowerCase().includes(q) ||
        String(t.lastMessage || '').toLowerCase().includes(q)
      );
    });
  }, [isProgrammer, allThreads, deferredSearchQuery, statusFilter]);

  const threadMessages = useMemo(() => {
    if (!isProgrammer) return messages;
    return messages.filter((m) => isMessageForThread(m, currentTargetThreadId, activeEmpDetails.name));
  }, [isProgrammer, messages, currentTargetThreadId, activeEmpDetails.name]);

  const visibleMessages = useMemo(
    () => (threadMessages.length > msgWindowLimit ? threadMessages.slice(-msgWindowLimit) : threadMessages),
    [threadMessages, msgWindowLimit]
  );

  // حساب آخر وقت رد مرة واحدة O(M) بدلاً من حلقة متداخلة O(M²) لكل رسالة
  const { latestEmpReplyTs, latestProgReplyTs } = useMemo(() => {
    let empMax = 0;
    let progMax = 0;
    threadMessages.forEach((m) => {
      const ts = parseMsgTimestamp(m.createdAt);
      if (m.senderRole === 'programmer' || m.senderRole === 'assistant') {
        if (ts > progMax) progMax = ts;
      } else if (m.senderRole === 'employee') {
        if (ts > empMax) empMax = ts;
      }
    });
    return { latestEmpReplyTs: empMax, latestProgReplyTs: progMax };
  }, [threadMessages]);

  const isMsgReadFast = useCallback(
    (msg: any): boolean => {
      if (msg.read === true || Boolean(msg.readAt)) return true;
      const thread = currentActiveThread;
      if (!thread) return false;
      const msgTime = parseMsgTimestamp(msg.createdAt);
      if (msg.senderRole === 'employee' || (!isProgrammer && msg.senderId === user?.uid)) {
        const progLastRead = parseMsgTimestamp(thread.programmerLastReadAt);
        if (progLastRead > 0 && msgTime > 0 && progLastRead >= msgTime - 15000) return true;
        if (latestProgReplyTs > msgTime) return true;
        return (Number(thread.unreadByProgrammer) || 0) === 0 && Boolean(thread.programmerLastReadAt);
      }
      const empLastRead = parseMsgTimestamp(thread.employeeLastReadAt);
      if (empLastRead > 0 && msgTime > 0 && empLastRead >= msgTime - 15000) return true;
      if (latestEmpReplyTs > msgTime) return true;
      return (Number(thread.unreadByEmployee) || 0) === 0 && Boolean(thread.employeeLastReadAt);
    },
    [currentActiveThread, isProgrammer, user?.uid, latestEmpReplyTs, latestProgReplyTs]
  );

  if (!isOpen && !embedded) return null;

  return (
    <>
      <div
        className={
          embedded
            ? 'w-full h-full min-h-[620px] bg-[#0b1a12] rounded-3xl border border-slate-800 shadow-xl flex flex-col overflow-hidden text-slate-100'
            : `fixed z-[90] no-print print:hidden text-slate-100 ${
                isMinimized
                  ? 'bottom-5 left-5 w-72 h-13 bg-[#112119] border border-emerald-500/40 rounded-2xl shadow-xl overflow-hidden'
                  : 'inset-0 sm:inset-auto sm:bottom-5 sm:left-5 w-full sm:w-[580px] md:w-[760px] lg:w-[900px] h-[100dvh] sm:h-[650px] sm:max-h-[88dvh] bg-[#0b1a12] sm:rounded-3xl border border-slate-800 shadow-2xl flex flex-col overflow-hidden'
              }`
        }
        dir="rtl"
      >
        {/* ترويسة مختصرة وسريعة */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#112119] border-b border-slate-800 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-600 flex items-center justify-center text-white font-black text-xs shrink-0">
              {isProgrammer ? <Wrench className="w-4 h-4" /> : <MessageSquareCode className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-black text-white truncate">
                {isProgrammer ? `لوحة المبرمج (${allThreads.length})` : 'الدعم الفني المباشر'}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              onClick={toggleSound}
              className={`p-1.5 rounded-xl ${isSoundMuted ? 'text-slate-500 bg-slate-800/40' : 'text-emerald-400 bg-emerald-500/10'}`}
              title={isSoundMuted ? 'تفعيل الصوت' : 'كتم الصوت'}
            >
              {isSoundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            {!embedded && (
              <>
                <button
                  type="button"
                  onClick={() => setIsMinimized(!isMinimized)}
                  className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white"
                  title={isMinimized ? 'تكبير' : 'تصغير'}
                >
                  {isMinimized ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-xl hover:bg-rose-500/20 text-slate-400 hover:text-rose-400"
                  title="إغلاق"
                >
                  <X className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {!isMinimized && (
          <div className="flex-1 flex overflow-hidden">
            {/* القائمة الجانبية المختصرة للمبرمج */}
            {isProgrammer && (
              <div
                className={`w-full md:w-72 border-l border-slate-800 bg-[#112119] flex flex-col flex-shrink-0 ${
                  selectedEmployeeId ? 'hidden md:flex' : 'flex'
                }`}
              >
                <div className="p-2.5 border-b border-slate-800 space-y-2">
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <input
                        type="text"
                        value={searchEmployeeQuery}
                        onChange={(e) => setSearchEmployeeQuery(e.target.value)}
                        placeholder="بحث بالاسم أو الشعبة..."
                        className="w-full h-8 rounded-xl bg-[#20332a] border border-slate-700/60 text-xs pr-8 pl-2 text-white placeholder-slate-400 outline-none focus:border-emerald-500"
                      />
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.2" style={{ top: '9px' }} />
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowNewChatModal(true)}
                      className="h-8 px-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] flex items-center gap-1 shrink-0"
                      title="بدء محادثة جديدة مع موظف"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>جديد</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1 text-[10px] font-bold">
                    {(
                      [
                        { id: 'all', label: 'الكل' },
                        { id: 'unread', label: 'غير مقروءة' },
                        { id: 'open', label: 'نشطة' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setStatusFilter(tab.id)}
                        className={`py-1 rounded-lg ${
                          statusFilter === tab.id ? 'bg-emerald-500 text-slate-950 font-black' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ overflowAnchor: 'none' }} className="flex-1 overflow-y-auto divide-y divide-slate-800/60">
                  {filteredThreads.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500 font-bold">لا توجد محادثات مطابقة</div>
                  ) : (
                    filteredThreads.map((thread) => (
                      <ThreadListItem
                        key={thread.id}
                        thread={thread}
                        isSelected={selectedEmployeeId === thread.id}
                        onSelect={handleSelectThread}
                        onDelete={setThreadToDelete}
                      />
                    ))
                  )}
                </div>
              </div>
            )}

            {/* مساحة المحادثة */}
            {isProgrammer && !selectedEmployeeId ? (
              <div className="hidden md:flex flex-1 flex-col items-center justify-center p-6 bg-[#0b1a12] text-center">
                <MessageSquareCode className="w-10 h-10 text-emerald-500/60 mb-2" />
                <p className="text-xs font-bold text-slate-400">اختر موظفاً من القائمة الجانبية لعرض المحادثة والرد الفوري</p>
              </div>
            ) : (
              <div className="w-full md:flex-1 flex flex-col overflow-hidden bg-[#0b1a12] relative">
                {/* شريط معلومات الموظف والإجراءات المختصرة */}
                <div className="px-3 py-2 bg-[#112119] border-b border-slate-800 flex items-center justify-between gap-2 text-xs flex-shrink-0">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {isProgrammer && (
                      <button
                        type="button"
                        onClick={() => setSelectedEmployeeId(null)}
                        className="md:hidden p-1.5 rounded-lg bg-[#20332a] text-emerald-400 shrink-0"
                        title="رجوع"
                      >
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                    <div className="min-w-0">
                      <div className="font-black text-white text-xs sm:text-sm truncate">
                        {isProgrammer ? activeEmpDetails.name : 'محادثة الدعم الفني'}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-emerald-300/90 truncate">
                        <Building className="w-3 h-3 shrink-0" />
                        <span className="truncate">{isProgrammer ? activeEmpDetails.workplace : detectedPageTitle}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {currentActiveThread?.activeIssueUrl && (
                      <a
                        href={currentActiveThread.activeIssueUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-[10px] font-black text-emerald-400 bg-[#20332a] px-2 py-1.5 rounded-lg border border-slate-700"
                        title={currentActiveThread.activeIssueTitle || 'فتح الصفحة'}
                      >
                        <span>الصفحة</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {isProgrammer && currentActiveThread && (
                      <>
                        <select
                          value={currentActiveThread.status || 'open'}
                          onChange={(e) => handleUpdateStatus(e.target.value)}
                          className="h-7 text-[10px] font-bold rounded-lg bg-[#20332a] border border-slate-700 text-slate-200 px-1.5 outline-none"
                        >
                          <option value="open">جديد</option>
                          <option value="in_progress">قيد المعالجة</option>
                          <option value="resolved">تم الحل ✓</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => setThreadToDelete(currentActiveThread)}
                          className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30"
                          title="حذف المحادثة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* الرسائل */}
                <div
                  ref={chatContainerRef}
                  onScroll={handleChatScroll}
                  style={{ overflowAnchor: 'none' }}
                  className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5 relative custom-scrollbar"
                >
                  {threadMessages.length > visibleMessages.length && (
                    <div className="flex justify-center pb-2">
                      <button
                        type="button"
                        onClick={() => setMsgWindowLimit((n) => n + 60)}
                        className="px-3 py-1 rounded-full bg-[#182920] border border-slate-700 text-[11px] font-bold text-emerald-400 hover:bg-[#20332a]"
                      >
                        عرض الرسائل الأقدم ({threadMessages.length - visibleMessages.length})
                      </button>
                    </div>
                  )}

                  {visibleMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
                      <MessageSquareCode className="w-8 h-8 text-emerald-500/60 mb-2" />
                      <p className="text-xs font-bold">لا توجد رسائل بعد — اكتب رسالتك بالأسفل</p>
                    </div>
                  ) : (
                    visibleMessages.map((msg, index, arr) => {
                      const msgTs = parseMsgTimestamp(msg.createdAt);
                      const prevTs = index > 0 ? parseMsgTimestamp(arr[index - 1]?.createdAt) : 0;
                      const showDay = Boolean(msgTs) && (index === 0 || new Date(msgTs).toDateString() !== new Date(prevTs).toDateString());
                      const isMe = msg.senderId === user?.uid || (isProgrammer && msg.senderRole === 'programmer');
                      const isSystem = msg.senderRole === 'system';

                      if (isSystem) {
                        return (
                          <React.Fragment key={msg.id || index}>
                            {showDay && (
                              <div className="flex justify-center my-2">
                                <span className="px-2.5 py-0.5 rounded-full bg-black/40 text-[11px] font-bold text-slate-300">{formatMsgDay(msgTs)}</span>
                              </div>
                            )}
                            <div className="flex justify-center my-1.5">
                              <span className="px-3 py-1 rounded-xl bg-[#182920] border border-slate-800 text-[11px] text-emerald-400 font-bold">
                                {msg.text}
                              </span>
                            </div>
                          </React.Fragment>
                        );
                      }

                      return (
                        <React.Fragment key={msg.id || index}>
                          {showDay && (
                            <div className="flex justify-center my-2">
                              <span className="px-2.5 py-0.5 rounded-full bg-black/40 text-[11px] font-bold text-slate-300">{formatMsgDay(msgTs)}</span>
                            </div>
                          )}
                          <div className={`group flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                            <div className={`flex items-center gap-1 ${isMe ? 'flex-row-reverse' : 'flex-row'} max-w-[88%] sm:max-w-[75%]`}>
                              <div
                                className={`p-2.5 sm:p-3 rounded-2xl shadow-sm ${
                                  isMe ? 'bg-[#005c4b] text-white rounded-tl-sm' : 'bg-[#20332a] text-slate-100 rounded-tr-sm'
                                }`}
                              >
                                {msg.pageContext?.title && !isMe && (
                                  <div className="mb-1.5 px-2 py-0.5 rounded bg-black/25 text-[10px] text-slate-300 truncate">
                                    📍 {msg.pageContext.title}
                                  </div>
                                )}
                                {msg.text && <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{msg.text}</p>}

                                {msg.attachment?.type === 'image' && (
                                  isAttachmentExpired(msg.attachment, msg.createdAt) || !msg.attachment.url ? (
                                    <div className="mt-1.5 p-2 rounded-lg bg-amber-500/10 text-amber-300 text-[11px] flex items-center gap-1.5">
                                      <Clock className="w-3.5 h-3.5 shrink-0" />
                                      <span>انتهت صلاحية الصورة (5 أيام)</span>
                                    </div>
                                  ) : (
                                    <img
                                      src={msg.attachment.url}
                                      alt="مرفق"
                                      loading="lazy"
                                      onClick={() => setPreviewZoomImage(msg.attachment.url)}
                                      className="mt-1.5 max-h-56 rounded-xl cursor-pointer object-cover"
                                    />
                                  )
                                )}

                                {msg.attachment?.type === 'audio' && msg.attachment.url && !isAttachmentExpired(msg.attachment, msg.createdAt) && (
                                  <div className="mt-1.5">
                                    <WhatsAppAudioPlayer audioUrl={msg.attachment.url} />
                                  </div>
                                )}

                                {msg.attachment?.type === 'file' && msg.attachment.url && !isAttachmentExpired(msg.attachment, msg.createdAt) && (
                                  <div className="mt-1.5 p-2 rounded-xl bg-black/30 flex items-center justify-between gap-2 text-xs">
                                    <span className="truncate font-bold">{msg.attachment.name || 'ملف مرفق'}</span>
                                    <a
                                      href={msg.attachment.url}
                                      download={msg.attachment.name || 'file'}
                                      className="p-1.5 rounded-lg bg-emerald-500 text-slate-950 font-black shrink-0"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                    </a>
                                  </div>
                                )}

                                <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-300/80" dir="ltr">
                                  {msg.isEdited && <span className="text-[9px] text-emerald-300">(معدلة)</span>}
                                  <span>{formatMsgClock(msg.createdAt)}</span>
                                  {isMe &&
                                    (isMsgReadFast(msg) ? (
                                      <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />
                                    ) : (
                                      <Check className="w-3.5 h-3.5 text-slate-400" />
                                    ))}
                                </div>
                              </div>

                              {isMe && msg.text && (
                                <button
                                  type="button"
                                  onClick={() => setEditingMessage({ id: msg.id, text: msg.text })}
                                  className="opacity-0 group-hover:opacity-100 p-1.5 rounded-full bg-[#182920] text-slate-400 hover:text-emerald-400 transition-opacity"
                                  title="تعديل الرسالة"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </React.Fragment>
                      );
                    })
                  )}

                  {showScrollBottomBtn && (
                    <button
                      type="button"
                      onClick={scrollToBottom}
                      className="sticky bottom-2 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-[#112119] text-emerald-400 border border-emerald-500/40 shadow-lg flex items-center gap-1 text-xs font-bold mx-auto"
                    >
                      <ChevronDown className="w-4 h-4" />
                      <span>الأحدث</span>
                    </button>
                  )}
                </div>

                <ChatComposer
                  isProgrammer={isProgrammer}
                  editingMessage={editingMessage}
                  onCancelEdit={() => setEditingMessage(null)}
                  onSend={handleSendFromComposer}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* نافذة اختيار موظف لمحادثة جديدة (تُحمّل عند الطلب فقط) */}
      {showNewChatModal && (
        <div
          className="fixed inset-0 z-[110] bg-black/75 flex items-center justify-center p-3 no-print"
          dir="rtl"
          onClick={() => setShowNewChatModal(false)}
        >
          <div
            className="w-full max-w-lg max-h-[82vh] bg-[#112119] border border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#20332a] border-b border-slate-800 flex items-center justify-between">
              <span className="text-sm font-black text-white">بدء محادثة مع موظف</span>
              <button type="button" onClick={() => setShowNewChatModal(false)} className="p-1 rounded-lg text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 border-b border-slate-800">
              <input
                type="text"
                value={newChatSearch}
                onChange={(e) => setNewChatSearch(e.target.value)}
                placeholder="ابحث بالاسم أو الشعبة..."
                autoFocus
                className="w-full h-9 rounded-xl bg-[#20332a] border border-slate-700 text-xs px-3 text-white placeholder-slate-400 outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60 p-2">
              {allSystemStaff
                .filter((st) => {
                  const q = deferredNewChatSearch.trim().toLowerCase();
                  if (!q) return true;
                  return st.name?.toLowerCase().includes(q) || st.department?.toLowerCase().includes(q);
                })
                .slice(0, 60)
                .map((staff) => (
                  <div
                    key={staff.uid || staff.id}
                    onClick={() => handleStartChatWithStaff(staff)}
                    className="p-2.5 rounded-xl hover:bg-[#20332a] flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-black text-white truncate">{staff.name}</div>
                      <div className="text-[10px] text-emerald-400/90 font-bold truncate">{staff.department}</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 text-[11px] font-black shrink-0">مراسلة</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* تأكيد حذف المحادثة */}
      {threadToDelete && (
        <div
          className="fixed inset-0 z-[120] bg-black/80 flex items-center justify-center p-4 no-print"
          dir="rtl"
          onClick={() => !isDeletingThread && setThreadToDelete(null)}
        >
          <div
            className="w-full max-w-sm bg-[#112119] border border-rose-500/50 rounded-3xl p-5 text-white space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-black">حذف محادثة ({threadToDelete.employeeName || 'الموظف'}) نهائياً؟</h3>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isDeletingThread}
                onClick={() => setThreadToDelete(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeletingThread}
                onClick={() => handleDeleteConversation(threadToDelete.id)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black disabled:opacity-50"
              >
                {isDeletingThread ? 'جاري الحذف...' : 'حذف'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* تكبير الصورة */}
      {previewZoomImage && (
        <div className="fixed inset-0 z-[130] bg-black/90 flex items-center justify-center p-4" onClick={() => setPreviewZoomImage(null)}>
          <img src={previewZoomImage} alt="معاينة" className="max-w-full max-h-[88vh] rounded-2xl object-contain" />
        </div>
      )}
    </>
  );
}
