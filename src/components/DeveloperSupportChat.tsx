"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/modules/auth/AuthContext';
import { db } from '@/lib/firebase';
import { 
  collection, 
  doc, 
  setDoc, 
  addDoc, 
  getDoc,
  getDocs,
  where,
  onSnapshot, 
  query, 
  orderBy, 
  serverTimestamp, 
  updateDoc, 
  increment,
  arrayUnion,
  limit,
  deleteDoc,
  deleteField,
  writeBatch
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
  AlertTriangle, 
  ExternalLink, 
  Search, 
  User, 
  UserPlus,
  Users,
  Building, 
  Bug, 
  Sparkles, 
  ChevronRight, 
  ChevronDown,
  Maximize2, 
  Minimize2, 
  Check,
  CheckCheck, 
  HelpCircle,
  Wrench,
  Palette,
  FileSpreadsheet,
  FileText,
  File,
  Layers,
  ArrowRight,
  ShieldCheck,
  Eye,
  Phone,
  Bot,
  Lightbulb,
  Zap,
  BookOpen,
  Info,
  Mic,
  MicOff,
  Smile,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Download,
  Trash2,
  CornerDownLeft
} from 'lucide-react';
import { isProgrammerRole } from '@/lib/departments';
import { compressDocumentScan } from '@/lib/imageCompression';
import { STAFF_DATA } from '@/lib/staffData';
import { buildQualityStaffRoster, readStaffCache } from '@/lib/qualityRoster';
import { 
  generateProgrammerQuickReplies, 
  SYSTEM_GUIDE_TOPICS, 
  getPredefinedGuideAnswer 
} from '@/lib/supportAiEngine';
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
  { id: 'users', title: 'إدارة المستخدمين والصلاحيات', url: '/users' }
];

export const ISSUE_CATEGORIES = [
  { id: 'bug', label: 'خطأ برمجي أو توقف', icon: Bug, color: 'text-rose-500 bg-rose-500/10 border-rose-500/20' },
  { id: 'data_error', label: 'خلل في بيانات أو حسابات موقف', icon: FileSpreadsheet, color: 'text-amber-500 bg-amber-500/10 border-amber-500/20' },
  { id: 'design', label: 'إعادة تصميم أو تعديل واجهة', icon: Palette, color: 'text-purple-500 bg-purple-500/10 border-purple-500/20' },
  { id: 'feature', label: 'اقتراح ميزة أو تسهيل عمل', icon: Sparkles, color: 'text-cyan-500 bg-cyan-500/10 border-cyan-500/20' },
  { id: 'inquiry', label: 'استفسار وتوجيه فني', icon: HelpCircle, color: 'text-blue-500 bg-blue-500/10 border-blue-500/20' }
];

export const STATUS_MAP: Record<string, { label: string, color: string, badge: string }> = {
  open: { label: 'جديد بانتظار المراجعة', color: 'text-rose-400 bg-rose-500/15 border-rose-500/30', badge: 'bg-rose-500' },
  in_progress: { label: 'قيد المعالجة والتعديل البرمجي', color: 'text-amber-400 bg-amber-500/15 border-amber-500/30', badge: 'bg-amber-500' },
  resolved: { label: 'تم الحل وتحديث النظام ✓', color: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30', badge: 'bg-emerald-500' },
  waiting_employee: { label: 'بانتظار توضيح أو بيانات إضافية', color: 'text-cyan-400 bg-cyan-500/15 border-cyan-500/30', badge: 'bg-cyan-500' }
};

const POPULAR_EMOJIS = ['👍', '❤️', '👏', '🙏', '🔥', '😊', '😂', '🌹', '✅', '⚠️', '💡', '⚡', '📊', '📎', '💼', '🚀', '💯', '👌'];

const EMOJI_CATEGORIES = [
  {
    name: 'تعبيرات',
    emojis: ['😀', '😃', '😄', '😁', '😂', '🤣', '😊', '😇', '🙂', '😉', '😍', '🥰', '😘', '😎', '🤔', '😅', '🥳', '🤩', '🥺', '😴', '😷']
  },
  {
    name: 'أيدي وإشارات',
    emojis: ['👍', '👎', '👏', '🙌', '👐', '🤝', '🙏', '✌️', '🤞', '🤙', '👊', '✊', '🤛', '🤜', '👋', '✍️', '💪', '👌']
  },
  {
    name: 'العمل والمواقف',
    emojis: ['✅', '❌', '⚠️', '🚨', '🛠️', '⚙️', '💡', '⚡', '🔥', '💯', '🚀', '📊', '📈', '📉', '📁', '📄', '📎', '📌', '⛽', '💼', '🏢', '🏛️', '🔒', '🔑', '⭐', '🌟', '🌹']
  }
];

// محرك صوت واحد مشترك: المتصفحات تسمح بعدد محدود من محركات الصوت، وكان إنشاء محرك لكل نغمة يُسكت الصوت بعد فترة.
// يُفعَّل مع أول لمسة/نقرة في الصفحة (شرط المتصفحات لتشغيل الصوت تلقائياً).
let sharedAudioCtx: AudioContext | null = null;
function getSharedAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedAudioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return null;
      sharedAudioCtx = new AudioContextClass();
    }
    if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume().catch(() => {});
    return sharedAudioCtx;
  } catch { return null; }
}
if (typeof window !== 'undefined') {
  const unlock = () => {
    const ctx = getSharedAudioCtx();
    if (ctx && ctx.state === 'running') {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      window.removeEventListener('touchstart', unlock, true);
    }
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  window.addEventListener('touchstart', unlock, true);
}

// توليد أصوات الواتساب والإشعارات المسرحية باستخدام Web Audio API بدون الحاجة لملفات خارجية
function playWhatsAppTone(type: 'sent' | 'received' | 'pop' | 'theatrical') {
  if (typeof window === 'undefined') return;
  try {
    const isMuted = localStorage.getItem('opdc_chat_sound_muted') === 'true';
    if (isMuted) return;

    const ctx = getSharedAudioCtx();
    if (!ctx) return;
    // اهتزاز خفيف على الموبايل مع الرسائل الواردة
    if ((type === 'received' || type === 'theatrical') && typeof navigator !== 'undefined' && (navigator as any).vibrate) {
      try { (navigator as any).vibrate(type === 'theatrical' ? [60, 40, 60] : 40); } catch { /* */ }
    }

    const now = ctx.currentTime;

    if (type === 'sent') {
      // صوت إرسال رسالة في الواتساب (Pop ناعم صاعد)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(650, now);
      osc.frequency.exponentialRampToValueAtTime(1100, now + 0.07);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === 'received') {
      // نغمة استلام رسالة الواتساب الأيقونية (نغمتان متناغمتان D5 ثم A5)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(587.33, now);
      gain1.gain.setValueAtTime(0.25, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.18);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(880, now + 0.08);
      gain2.gain.setValueAtTime(0.3, now + 0.08);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.08);
      osc2.stop(now + 0.35);
    } else if (type === 'theatrical') {
      // نغمة مسرحية ملكية مميزة متصاعدة (C5 -> E5 -> G5 -> C6) مع أثر صوتي جذاب
      const notes = [523.25, 659.25, 783.99, 1046.50];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const start = now + (i * 0.09);
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.25, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.38);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.38);
      });
    } else if (type === 'pop') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(450, now);
      osc.frequency.exponentialRampToValueAtTime(850, now + 0.05);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  } catch (err) {
    console.debug('Sound playback error:', err);
  }
}

// مدة بقاء الصور والمرفقات 5 أيام (432,000,000 مللي ثانية) ثم تحذف تلقائياً لحفظ مساحة التخزين وحجم قاعدة البيانات
export const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;

export function isAttachmentExpired(attachment: any, createdAt: any): boolean {
  if (!attachment) return false;
  if (attachment.expired) return true;
  let timeMs = attachment.uploadedAt ? Number(attachment.uploadedAt) : 0;
  if (!timeMs) {
    if (createdAt?.toMillis) timeMs = createdAt.toMillis();
    else if (createdAt?.seconds) timeMs = createdAt.seconds * 1000;
    else if (typeof createdAt === 'string' || typeof createdAt === 'number') timeMs = new Date(createdAt).getTime();
    else if (createdAt instanceof Date) timeMs = createdAt.getTime();
  }
  if (!timeMs || isNaN(timeMs)) return false;
  return (Date.now() - timeMs) > FIVE_DAYS_MS;
}

// دالة حاسمة لمنع تداخل واختلاط رسائل الموظفين وفصل كل محادثة بشكل قطعي
export function isMessageForThread(msg: any, targetThreadId: string | null | undefined, expectedEmpName?: string): boolean {
  if (!msg || !targetThreadId) return false;

  // 1. إذا كان معرف المحادثة مخزناً في الرسالة بشكل صريح
  if (msg.threadId && msg.threadId !== targetThreadId) {
    return false;
  }

  // 2. إذا كانت الرسالة من موظف (وليست من حيدر رحمن أو الذكاء الاصطناعي)
  if (msg.senderRole === 'employee') {
    // إذا كان معرف مرسل الرسالة مختلفاً تماماً عن معرف الموظف صاحب المحادثة
    if (msg.senderId && msg.senderId !== targetThreadId) {
      const sId = String(msg.senderId).toLowerCase();
      const tId = String(targetThreadId).toLowerCase();
      if (sId !== tId && !sId.includes(tId) && !tId.includes(sId)) {
        return false;
      }
    }

    // إذا كان اسم الموظف مختلفاً تماماً عن اسم صاحب المحادثة الحالية (مثال: رعد في محادثة حنان)
    if (expectedEmpName && msg.senderName) {
      const cleanExpected = expectedEmpName.trim().replace(/\s+/g, ' ');
      const cleanSender = msg.senderName.trim().replace(/\s+/g, ' ');
      if (cleanExpected !== cleanSender && cleanSender !== 'الموظف' && cleanExpected !== 'الموظف') {
        return false;
      }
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

/** وقت الرسالة: 10:42 ص (بتوقيت الجهاز، يعمل على كل المتصفحات) */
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

/** عنوان اليوم بين الرسائل: اليوم / أمس / الثلاثاء 10 تشرين الثاني 2026 */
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

// فحص تطابق قائمتين من الرسائل بدقة لمنع إعادة تصيير React غير الضرورية
function areMessageListsEqual(prev: any[], next: any[]): boolean {
  if (prev === next) return true;
  if (!Array.isArray(prev) || !Array.isArray(next)) return false;
  if (prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i++) {
    const a = prev[i];
    const b = next[i];
    if (a.id !== b.id || a.text !== b.text || a.read !== b.read || a.editedAt !== b.editedAt) {
      return false;
    }
    if ((a.reactions?.length || 0) !== (b.reactions?.length || 0)) {
      return false;
    }
  }
  return true;
}

// دمج وفرز الرسائل بدقة ومنع تكرارها أو قفزاتها مع ضمان استقرار الفرز ومعرّف ثابت حتمي لكل رسالة
function mergeAndSortMessages(existing: any[], incoming: any[]): any[] {
  const map = new Map<string, any>();
  const getMsgTime = (m: any) => parseMsgTimestamp(m?.createdAt, m?.clientAt || m?. uploadedAt);

  const makeKey = (m: any) => {
    if (m.id && typeof m.id === 'string' && m.id.trim() !== '' && !m.id.startsWith('init_') && !m.id.startsWith('temp_')) {
      return m.id;
    }
    const ts = getMsgTime(m);
    return `${m.senderId || 'usr'}_${ts}_${(m.text || '').slice(0, 30)}`;
  };

  const sanitizeItem = (m: any, idx: number) => {
    if (!m || typeof m !== 'object') return m;
    let safeId = m.id;
    const ts = getMsgTime(m) || Date.now();
    if (!safeId || typeof safeId !== 'string' || safeId.trim() === '') {
      const snippet = (m.text || '').slice(0, 15).replace(/[^\w\u0600-\u06FF]/g, '_');
      safeId = `msg_${m.senderId || 'anon'}_${ts}_${snippet}_${idx}`;
    }
    return {
      ...m,
      id: safeId,
      clientAt: m.clientAt || ts,
      createdAt: getMsgTime(m) > 0 ? m.createdAt : new Date(ts).toISOString(),
    };
  };

  (existing || []).forEach((m, idx) => {
    const safeItem = sanitizeItem(m, idx);
    map.set(makeKey(safeItem), safeItem);
  });

  (incoming || []).forEach((m, idx) => {
    const safeItem = sanitizeItem(m, idx);
    const key = makeKey(safeItem);
    if (!map.has(key)) {
      map.set(key, safeItem);
    } else {
      const prev = map.get(key);
      const prevTs = getMsgTime(prev);
      const incTs = getMsgTime(m);
      map.set(key, {
        ...prev,
        ...safeItem,
        id: prev.id || safeItem.id,
        clientAt: prev.clientAt || safeItem.clientAt,
        createdAt: incTs > 0 ? m.createdAt : prev.createdAt,
      });
    }
  });

  return Array.from(map.values()).sort((a, b) => {
    const diff = getMsgTime(a) - getMsgTime(b);
    if (diff !== 0) return diff;
    // حسم التعادل بشكل حتمي لمنع اهتزاز وتبديل الرسائل ذات التوقيت المتطابق
    return String(a.id || '').localeCompare(String(b.id || '')) || String(a.text || '').localeCompare(String(b.text || ''));
  });
}

// استخراج وتدقيق بيانات الموظف ومكان عمله ووظيفته الرسمية ومطابقتها مع سجلات القسم
export function resolveEmployeeInfo(thread: any, fallbackUser?: any) {
  const name = thread?.employeeName || fallbackUser?.name || fallbackUser?.displayName || 'الموظف';
  const username = thread?.employeeUsername || fallbackUser?.username || '';

  const roster = buildQualityStaffRoster(readStaffCache());
  const matched = roster.find(s => 
    (name && String(s.name || '').trim() === String(name).trim()) ||
    (username && s.id === username)
  );

  let workplace = thread?.employeeWorkplace || fallbackUser?.workplace || fallbackUser?.assignedBranch;
  if (!workplace || workplace === 'قسم التنسيق والمتابعة المركزي' || workplace === 'الموظف' || workplace === 'القسم') {
    if (matched) {
      workplace = matched.unit ? `${matched.department} - ${matched.unit}` : matched.department;
    } else {
      workplace = 'قسم التنسيق والمتابعة المركزي';
    }
  }

  const role = thread?.employeeRole || fallbackUser?.role || matched?.role || 'موظف';
  const title = matched?.jobTitle || thread?.employeeRole || 'موظف';
  const position = matched?.position || '';

  return { name, workplace, role, title, position };
}

// مشغل التسجيل الصوتي في الواتساب
function WhatsAppAudioPlayer({ audioUrl }: { audioUrl: string }) {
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

  const handleTimeUpdate = () => {
    if (!audioRef.current) return;
    const cur = audioRef.current.currentTime;
    const dur = audioRef.current.duration || 1;
    setProgress((cur / dur) * 100);
    const mins = Math.floor(cur / 60);
    const secs = Math.floor(cur % 60);
    setCurrentTime(`${mins}:${secs < 10 ? '0' : ''}${secs}`);
  };

  const handleLoadedMetadata = () => {
    if (!audioRef.current) return;
    const dur = audioRef.current.duration;
    if (!isNaN(dur) && isFinite(dur)) {
      const mins = Math.floor(dur / 60);
      const secs = Math.floor(dur % 60);
      setDuration(`${mins}:${secs < 10 ? '0' : ''}${secs}`);
    }
  };

  return (
    <div className="flex items-center gap-3 p-2 bg-slate-900/60 rounded-2xl min-w-[220px] max-w-xs border border-white/10" dir="ltr">
      <audio
        ref={audioRef}
        src={audioUrl}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={() => { setIsPlaying(false); setProgress(0); }}
      />
      <button
        type="button"
        onClick={togglePlay}
        className="w-9 h-9 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center transition shadow-md flex-shrink-0"
      >
        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>

      <div className="flex-1 flex flex-col justify-center">
        {/* شريط تمثيل الصوت بنمط الواتساب */}
        <div className="w-full bg-slate-700/60 h-1.5 rounded-full overflow-hidden">
          <div 
            className="bg-emerald-400 h-full transition-all duration-100" 
            style={{ width: `${progress}%` }} 
          />
        </div>
        <div className="flex justify-between items-center text-[10px] text-slate-400 mt-1 font-mono">
          <span>{isPlaying ? currentTime : duration}</span>
          <span className="flex items-center gap-0.5 text-emerald-400 font-bold">
            <Mic className="w-2.5 h-2.5" /> صوتي
          </span>
        </div>
      </div>
    </div>
  );
}

interface DeveloperSupportChatProps {
  isOpen?: boolean;
  onClose?: () => void;
  floatingButtonOnly?: boolean;
  embedded?: boolean;
}

export default function DeveloperSupportChat({ 
  isOpen: propIsOpen, 
  onClose: propOnClose,
  embedded = false
}: DeveloperSupportChatProps) {
  const { user, profile } = useAuth();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isOpen = propIsOpen !== undefined ? propIsOpen : internalIsOpen;
  const setIsOpen = (val: boolean) => {
    if (propOnClose && !val) propOnClose();
    setInternalIsOpen(val);
  };

  // فحص صارم ومحكم لصلاحية حيدر رحمن: بحساب حيدر رحمن تفتح لوحة حيدر رحمن فقط دائماً بدون أي واجهة موظف
  const isActualProgrammer = useMemo(() => isProgrammerRole(profile || user), [profile, user]);
  const isProgrammer = isActualProgrammer;

  // نبض زر لوحة المبرمج 3 نبضات عند الدخول إلى الصفحة أو عمل رفرش ثم تختفي النبضات تماماً
  const [isDevBadgePulsing, setIsDevBadgePulsing] = useState<boolean>(true);
  const [pulseKey, setPulseKey] = useState<number>(0);

  useEffect(() => {
    setIsDevBadgePulsing(true);
    setPulseKey((prev) => prev + 1);

    // 3 نبضات بمعدل 0.9 ثانية لكل نبضة = 2.7 ثانية ثم تختفي النبضات تماماً
    const timer = setTimeout(() => {
      setIsDevBadgePulsing(false);
    }, 2700);

    return () => clearTimeout(timer);
  }, [pathname]);

  // إعدادات الصوت والتنبيهات
  const [isSoundMuted, setIsSoundMuted] = useState(false);
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsSoundMuted(localStorage.getItem('opdc_chat_sound_muted') === 'true');
    }
  }, []);

  const toggleSound = () => {
    const nextVal = !isSoundMuted;
    setIsSoundMuted(nextVal);
    if (typeof window !== 'undefined') {
      localStorage.setItem('opdc_chat_sound_muted', String(nextVal));
    }
    if (!nextVal) playWhatsAppTone('pop');
  };

  // الشعار التوجيهي الترحيبي عند تسجيل الدخول ("هل لديك مشاكل أو سؤال عن النظام؟") - يظهر لمرة واحدة فقط بتسجيل الدخول للموظفين
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const justLoggedIn = sessionStorage.getItem('opdc_just_logged_in') === 'true';
      const alreadyShown = sessionStorage.getItem('opdc_login_welcome_shown') === 'true';
      if (justLoggedIn && !alreadyShown && !isActualProgrammer) {
        const timer = setTimeout(() => {
          setShowWelcomeBanner(true);
          sessionStorage.setItem('opdc_login_welcome_shown', 'true');
          sessionStorage.removeItem('opdc_just_logged_in');
          playWhatsAppTone('received');
        }, 1200);
        return () => clearTimeout(timer);
      }
    } catch {}
  }, [isActualProgrammer]);

  const handleDismissWelcomeBanner = () => {
    setShowWelcomeBanner(false);
    try {
      sessionStorage.setItem('opdc_login_welcome_shown', 'true');
      sessionStorage.removeItem('opdc_just_logged_in');
    } catch {}
  };

  const handleOpenFromWelcome = () => {
    handleDismissWelcomeBanner();
    setIsOpen(true);
  };

  // Current detected page context
  const detectedPageTitle = useMemo(() => {
    const fullPath = `${pathname}${searchParams ? '?' + searchParams.toString() : ''}`;
    const found = SYSTEM_PAGES_LIST.find(p => p.url === fullPath || pathname.startsWith(p.url.split('?')[0]));
    return found ? found.title : (typeof document !== 'undefined' ? document.title.replace('نظام قسم التنسيق والمتابعة المركزي', '').trim() || 'الصفحة الحالية' : 'الصفحة الحالية');
  }, [pathname, searchParams]);

  // Global event listener to open chat from any report or button
  useEffect(() => {
    const handleOpenChat = () => {
      setIsOpen(true);
      setShowWelcomeBanner(false);
    };
    window.addEventListener('open-dev-chat', handleOpenChat);
    return () => window.removeEventListener('open-dev-chat', handleOpenChat);
  }, []);

  // For Employee: single thread state (خاصة بين الموظف وحيدر رحمن فقط)
  const [employeeThread, setEmployeeThread] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);

  // For Programmer (حيدر رحمن): list of all employee threads and selected thread
  const [allThreads, setAllThreads] = useState<any[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeIdState] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('opdc_last_selected_chat_employee') || null;
    }
    return null;
  });

  const setSelectedEmployeeId = (id: string | null) => {
    setSelectedEmployeeIdState(id);
    if (typeof window !== 'undefined') {
      if (id) localStorage.setItem('opdc_last_selected_chat_employee', id);
      else localStorage.removeItem('opdc_last_selected_chat_employee');
    }
  };
  const [searchEmployeeQuery, setSearchEmployeeQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // شريط أزرار المساعدة الذكية القابل للطي
  const [showGuideChips, setShowGuideChips] = useState(false);

  // حالة الإشعار المسرحي الأنيق (Theatrical Stage Notification) في واجهة النظام (موبايل/تابلت/حاسوب)
  const [stageNotification, setStageNotification] = useState<{
    threadId: string;
    senderName: string;
    senderWorkplace: string;
    text: string;
    time: string;
    count?: number;
    key?: number;
  } | null>(null);

  const stageTimerRef = useRef<any>(null);
  const prevThreadsCountMapRef = useRef<Record<string, number>>({});
  const threadsSeededRef = useRef(false);
  const unreadWhileHiddenRef = useRef(0);
  const baseTitleRef = useRef<string>('نظام قسم التنسيق والمتابعة المركزي');
  const isOpenRef = useRef(false);
  const isMinimizedRef = useRef(false);
  const lastIncomingIdRef = useRef<string>('');
  const lastEmpNotifKeyRef = useRef<string>('');
  // الاتصال اللحظي يعمل؟ (إن انقطع نرجع لسؤال الخادم كل 20 ثانية)
  const realtimeOkRef = useRef(false);
  // المحادثات التي نُقلت رسائلها القديمة من وثيقة المحادثة إلى مجموعة الرسائل في هذه الجلسة
  const compactedThreadsRef = useRef<Set<string>>(new Set());
  const allThreadsRef = useRef<any[]>([]);
  useEffect(() => {
    allThreadsRef.current = allThreads;
  }, [allThreads]);

  const selectedEmployeeIdRef = useRef<string | null>(null);
  useEffect(() => {
    selectedEmployeeIdRef.current = selectedEmployeeId;
  }, [selectedEmployeeId]);

  // حالة تعديل الرسالة المرسلة
  const [editingMessage, setEditingMessage] = useState<{ id: string; text: string } | null>(null);

  const handleStartEdit = (msg: any) => {
    setEditingMessage({ id: msg.id, text: msg.text || '' });
    setNewMessage(msg.text || '');
  };

  const handleCancelEdit = () => {
    setEditingMessage(null);
    setNewMessage('');
  };

  // مستخدمو النظام الفعليين من users_login
  const [systemUsers, setSystemUsers] = useState<any[]>([]);
  useEffect(() => {
    if (!isProgrammer) return;
    const unsub = onSnapshot(query(collection(db, 'users_login')), (snap) => {
      const list = snap.docs.map(d => ({ uid: d.id, ...d.data() }));
      setSystemUsers(list);
    }, (err) => console.warn('users_login snapshot notice:', err));
    return () => unsub();
  }, [isProgrammer]);

  // مودال بدء محادثة جديدة مع أي موظف
  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [newChatSearch, setNewChatSearch] = useState('');
  const [newChatDeptFilter, setNewChatDeptFilter] = useState('all');

  // قائمة جميع موظفي النظام لاختيار أي موظف وبدء محادثة معه
  const allSystemStaff = useMemo(() => {
    if (!isProgrammer) return [];
    const map = new Map<string, any>();

    const roster = buildQualityStaffRoster(readStaffCache());

    // 1. إضافة جميع الحسابات المفعلة من users_login أولاً لضمان UID الحقيقي
    systemUsers.forEach(u => {
      const isProg = u.role === 'programmer' || isProgrammerRole(u.name) || isProgrammerRole(u.username);
      if (isProg) return;

      const uNameTrim = String(u.name || '').trim();
      const matchedStaff = roster.find(s => 
        (uNameTrim && String(s.name || '').trim() === uNameTrim) || 
        (u.username && s.id === u.username)
      );

      map.set(u.uid, {
        uid: u.uid,
        id: u.username || matchedStaff?.id || u.uid,
        name: String(matchedStaff?.name || u.name || u.displayName || u.username || 'موظف').trim(),
        department: matchedStaff?.department || u.department || 'قسم التنسيق والمتابعة المركزي',
        unit: matchedStaff?.unit || u.unit || '',
        role: u.role || matchedStaff?.role || 'employee',
        jobTitle: matchedStaff?.jobTitle || u.jobTitle || '',
        position: matchedStaff?.position || u.position || '',
        isRegisteredUser: true
      });
    });

    // 2. إضافة باقي كوادر القسم من سجل الملاك الذين لم يسجلوا بعد
    roster.forEach(s => {
      const sNameTrim = String(s.name || '').trim();
      if (!sNameTrim) return;
      const isProg = isProgrammerRole(sNameTrim) || isProgrammerRole(s.id);
      if (isProg) return;

      const exists = Array.from(map.values()).some(v => 
        v.id === s.id || String(v.name || '').trim() === sNameTrim
      );

      if (!exists) {
        map.set(s.id, {
          uid: s.id,
          id: s.id,
          name: sNameTrim,
          department: s.department || 'قسم التنسيق والمتابعة المركزي',
          unit: s.unit || '',
          role: s.role || 'employee',
          jobTitle: s.jobTitle || '',
          position: s.position || '',
          isRegisteredUser: false
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ar'));
  }, [isProgrammer, systemUsers]);

  // دالة اختيار محادثة الموظف وتصفير إشعار وبادج 'جديد' فوراً
  const handleSelectThread = (threadId: string) => {
    setSelectedEmployeeId(threadId);
    playWhatsAppTone('pop');
    setMessages([]);

    setAllThreads(prev => prev.map(t => {
      if (t.id === threadId) {
        return {
          ...t,
          unreadByProgrammer: 0,
          status: t.status === 'open' || !t.status ? 'in_progress' : t.status
        };
      }
      return t;
    }));

    const curThread = allThreads.find(t => t.id === threadId);
    const newStatus = curThread?.status === 'open' || !curThread?.status ? 'in_progress' : curThread?.status;

    setDoc(doc(db, 'developer_chats', threadId), {
      unreadByProgrammer: 0,
      status: newStatus
    }, { merge: true }).catch(() => {});

    fetch('/api/dev-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'mark_read',
        threadId,
        readerRole: 'programmer',
        newStatus
      })
    }).catch(() => {});
  };

  // دالة بدء محادثة مع موظف مختار
  const handleStartChatWithStaff = (staff: any) => {
    const threadId = staff.uid || staff.id;
    const existing = allThreads.find(t => 
      t.id === threadId || 
      t.employeeId === threadId || 
      (staff.id && t.employeeUsername === staff.id) || 
      (staff.name && t.employeeName === staff.name)
    );

    const actualId = existing ? existing.id : threadId;
    setSelectedEmployeeId(actualId);

    if (!existing) {
      const draftThread = {
        id: actualId,
        employeeId: actualId,
        employeeName: staff.name,
        employeeWorkplace: staff.unit ? `${staff.department} - ${staff.unit}` : staff.department,
        employeeRole: staff.role || 'موظف',
        employeeUsername: staff.id || '',
        status: 'open',
        messages: [],
        updatedAt: new Date().toISOString()
      };
      setAllThreads(prev => [draftThread, ...prev.filter(t => t.id !== actualId)]);
      setMessages([]);
    }

    setShowNewChatModal(false);
    playWhatsAppTone('pop');
  };

  // حالة حذف المحادثة بواسطة المبرمج
  const [threadToDelete, setThreadToDelete] = useState<any | null>(null);
  const [isDeletingThread, setIsDeletingThread] = useState(false);

  const handleDeleteConversation = async (threadId: string) => {
    if (!threadId || isDeletingThread) return;
    setIsDeletingThread(true);
    try {
      // 1. الحذف المباشر من Firestore Client
      try {
        await deleteDoc(doc(db, 'developer_chats', threadId));
      } catch (fsErr) {
        console.warn('Firestore delete error:', fsErr);
      }

      // 2. استدعاء API السيرفر لحذف التخزين السحابي والذاكرة
      try {
        await fetch('/api/dev-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'delete_thread', threadId })
        });
      } catch {}

      // 3. مسح الكاش المحلي
      if (typeof window !== 'undefined') {
        localStorage.removeItem(`opdc_chat_cache_${threadId}`);
        try {
          const cachedThreads = localStorage.getItem('opdc_chat_threads_cache');
          if (cachedThreads) {
            const parsed = JSON.parse(cachedThreads);
            const filtered = parsed.filter((t: any) => t.id !== threadId);
            localStorage.setItem('opdc_chat_threads_cache', JSON.stringify(filtered));
          }
        } catch {}
      }

      // 4. تحديث قائمة المحادثات في الواجهة
      setAllThreads(prev => prev.filter(t => t.id !== threadId));

      // 5. إذا كانت المحادثة المحذوفة هي المحددة، مسح الرسائل واختيار محادثة أخرى
      if (selectedEmployeeIdRef.current === threadId || selectedEmployeeId === threadId) {
        setMessages([]);
        const remaining = allThreadsRef.current.filter(t => t.id !== threadId);
        if (remaining.length > 0) {
          setSelectedEmployeeId(remaining[0].id);
        } else {
          setSelectedEmployeeId(null);
        }
      }

      // 6. بث الحذف عبر قناة النوافذ
      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const channel = new BroadcastChannel('opdc_dev_chat_sync');
          channel.postMessage({ type: 'THREAD_DELETED', threadId });
          channel.close();
        }
      } catch {}

      playWhatsAppTone('pop');
      setThreadToDelete(null);
    } catch (err) {
      console.error('Failed to delete thread:', err);
    } finally {
      setIsDeletingThread(false);
    }
  };

  // قناة البث الفوري المباشر بين نوافذ وتطبيقات المتصفح (حيدر رحمن والموظفين)
  useEffect(() => {
    if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
    const channel = new BroadcastChannel('opdc_dev_chat_sync');

    channel.onmessage = (event) => {
      const { type, threadId, message, threadUpdate } = event.data || {};
      
      if (type === 'THREAD_DELETED' && threadId) {
        setAllThreads(prev => prev.filter(t => t.id !== threadId));
        const myActiveThreadId = isProgrammer ? selectedEmployeeIdRef.current : user?.uid;
        if (threadId === myActiveThreadId) {
          setMessages([]);
          if (isProgrammer) {
            setSelectedEmployeeId(null);
          }
        }
        return;
      }

      if (type === 'EDIT_MESSAGE' && event.data.messageId && event.data.newText !== undefined) {
        const myActiveThreadId = isProgrammer ? selectedEmployeeIdRef.current : user?.uid;
        if (threadId === myActiveThreadId) {
          setMessages(prev => prev.map(m => m.id === event.data.messageId ? {
            ...m,
            text: event.data.newText,
            isEdited: true,
            editedAt: new Date().toISOString()
          } : m));
        }
        return;
      }

      if (type === 'NEW_MESSAGE' && message) {
        const myActiveThreadId = isProgrammer ? selectedEmployeeIdRef.current : user?.uid;
        if (threadId === myActiveThreadId) {
          setMessages(prev => {
            const validPrev = prev.filter(m => isMessageForThread(m, myActiveThreadId));
            return mergeAndSortMessages(validPrev, [message]);
          });
          if (message.senderId !== user?.uid) {
            playWhatsAppTone('received');
          }
        }

        // إشعار مسرحي للموظف إذا وصلت رسالة جديدة من المبرمج وكانت النافذة مغلقة
        if (!isProgrammer && threadId === user?.uid && message.senderRole === 'programmer') {
          triggerStageNotification(
            user.uid,
            'حيدر رحمن 👨‍💻 (المسؤول عن النظام والمطور)',
            'إدارة وتطوير النظام المركزي',
            message.text || 'رسالة جديدة من مسؤول ومطور النظام'
          );
        }

        // تحديث القائمة عند حيدر رحمن
        if (isProgrammer && threadUpdate) {
          setAllThreads(prev => {
            const idx = prev.findIndex(t => t.id === threadId);
            if (idx >= 0) {
              const updated = [...prev];
              updated[idx] = { ...updated[idx], ...threadUpdate, updatedAt: new Date().toISOString() };
              return updated;
            }
            return [{ id: threadId, ...threadUpdate, updatedAt: new Date().toISOString() }, ...prev];
          });
        }
      }

      if (type === 'MESSAGES_READ' && threadId) {
        const { readerRole, readAt } = event.data || {};
        const myActiveThreadId = isProgrammer ? selectedEmployeeIdRef.current : user?.uid;
        if (threadId === myActiveThreadId) {
          const isTargetMsg = (m: any) => {
            if (readerRole === 'programmer') {
              return m.senderRole === 'employee' || (!m.senderRole && m.senderId !== user?.uid);
            } else {
              return m.senderRole === 'programmer' || m.senderRole === 'assistant' || (!m.senderRole && m.senderId === user?.uid);
            }
          };

          setMessages(prev => prev.map(m => {
            if (isTargetMsg(m) && !m.read) {
              return { ...m, read: true, readAt: readAt || new Date().toISOString() };
            }
            return m;
          }));
        }
        if (readerRole === 'programmer') {
          setAllThreads(prev => prev.map(t => t.id === threadId ? { ...t, unreadByProgrammer: 0, programmerLastReadAt: readAt } : t));
          if (!isProgrammer && threadId === user?.uid) {
            setEmployeeThread((prev: any) => prev ? { ...prev, unreadByProgrammer: 0, programmerLastReadAt: readAt } : null);
          }
        } else {
          setAllThreads(prev => prev.map(t => t.id === threadId ? { ...t, unreadByEmployee: 0, employeeLastReadAt: readAt } : t));
          if (!isProgrammer && threadId === user?.uid) {
            setEmployeeThread((prev: any) => prev ? { ...prev, unreadByEmployee: 0, employeeLastReadAt: readAt } : null);
          }
        }
        return;
      }
    };

    return () => {
      channel.close();
    };
  }, [user, isProgrammer]);

  // معرف المحادثة النشطة الحالية (سواء للموظف أو لحيدر رحمن)
  const currentTargetThreadId = isProgrammer ? selectedEmployeeId : user?.uid;

  // 1. استرجاع الرسائل فوراً من localStorage مع فلترتها وتطهيرها لعزل كل محادثة
  useEffect(() => {
    if (!currentTargetThreadId || typeof window === 'undefined') {
      setMessages([]);
      return;
    }
    // مسح الرسائل فوراً عند تغيير المحادثة لمنع ظهور رسائل الموظف السابق (للمبرمج فقط)
    if (isProgrammer) {
      setMessages([]);
    }
    try {
      const cached = localStorage.getItem(`opdc_chat_cache_${currentTargetThreadId}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const activeThreadObj = allThreadsRef.current.find(t => t.id === currentTargetThreadId);
          const empName = activeThreadObj?.employeeName;
          const sanitized = parsed.filter(m => isMessageForThread(m, currentTargetThreadId, empName));
          setMessages(sanitized);
          localStorage.setItem(`opdc_chat_cache_${currentTargetThreadId}`, JSON.stringify(sanitized));
        }
      }
    } catch {}
  }, [currentTargetThreadId]);

  // 2. حفظ الرسائل المفلترة في localStorage فور أي إضافة أو تعديل
  useEffect(() => {
    if (!currentTargetThreadId || typeof window === 'undefined' || messages.length === 0) return;
    try {
      const activeThreadObj = allThreadsRef.current.find(t => t.id === currentTargetThreadId);
      const empName = activeThreadObj?.employeeName;
      const validMsgs = messages.filter(m => isMessageForThread(m, currentTargetThreadId, empName));
      if (validMsgs.length > 0) {
        localStorage.setItem(`opdc_chat_cache_${currentTargetThreadId}`, JSON.stringify(validMsgs.slice(-120)));
      }
    } catch {}
  }, [messages, currentTargetThreadId]);

  // 3. استرجاع وحفظ قائمة المحادثات عند حيدر رحمن محلياً
  useEffect(() => {
    if (!isProgrammer || typeof window === 'undefined') return;
    try {
      const cached = localStorage.getItem('opdc_chat_threads_cache');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setAllThreads(prev => (prev.length > 0 ? prev : parsed));
        }
      }
    } catch {}
  }, [isProgrammer]);

  useEffect(() => {
    if (!isProgrammer || typeof window === 'undefined' || allThreads.length === 0) return;
    try {
      localStorage.setItem('opdc_chat_threads_cache', JSON.stringify(allThreads.slice(0, 50)));
    } catch {}
  }, [allThreads, isProgrammer]);

  // 4. استطلاع تلقائي ذكي كل 3 ثوانٍ أثناء فتح نافذة الدردشة (Smart Polling Fallback)
  // يضمن وصول ردود حيدر رحمن للموظف والعكس حتى في نافذة التصفح الخفي (Incognito) أو عند توقف كوتا فايربيس
  useEffect(() => {
    if (!isOpen || !user) return;

    const poll = async () => {
      // الاتصال اللحظي يعمل: لا حاجة لسؤال الخادم (كان كل 3 ثوانٍ ويُبطئ المحادثة)
      if (realtimeOkRef.current || (typeof document !== 'undefined' && document.hidden)) return;
      const curTid = isProgrammer ? selectedEmployeeIdRef.current : user.uid;
      if (curTid) {
        try {
          const res = await fetch(`/api/dev-chat?threadId=${encodeURIComponent(curTid)}`);
          if (res.ok) {
            const data = await res.json();
            if (data.success && Array.isArray(data.messages) && data.messages.length > 0) {
              if ((isProgrammer ? selectedEmployeeIdRef.current : user.uid) !== curTid) return;
              const activeThreadObj = allThreadsRef.current.find(t => t.id === curTid);
              const empName = activeThreadObj?.employeeName;
              const sanitizedIncoming = data.messages.filter((m: any) => isMessageForThread(m, curTid, empName));

              setMessages(prev => {
                const validPrev = prev.filter(m => isMessageForThread(m, curTid, empName));
                const merged = mergeAndSortMessages(validPrev, sanitizedIncoming);
                if (areMessageListsEqual(validPrev, merged)) {
                  return prev;
                }
                if (merged.length > validPrev.length) {
                  const lastMsg = merged[merged.length - 1];
                  if (lastMsg && lastMsg.senderId !== user.uid) {
                    playWhatsAppTone('received');
                  }
                }
                return merged;
              });
            }
          }
        } catch {}
      }

      if (isProgrammer) {
        try {
          const resThreads = await fetch('/api/dev-chat?mode=threads');
          if (resThreads.ok) {
            const data = await resThreads.json();
            if (data.success && Array.isArray(data.threads) && data.threads.length > 0) {
              setAllThreads(prev => {
                const map = new Map<string, any>();
                prev.forEach(t => map.set(t.id, t));
                data.threads.forEach((t: any) => map.set(t.id, { ...(map.get(t.id) || {}), ...t }));
                return Array.from(map.values());
              });
            }
          }
        } catch {}
      }
    };

    const intervalId = setInterval(poll, 20000);
    return () => clearInterval(intervalId);
  }, [isOpen, user, isProgrammer]);

  /**
   * تخفيف المحادثات القديمة: كانت كل رسائل المحادثة (مع الصور والصوت) مخزنة داخل وثيقة واحدة تكبر بلا حد
   * وتُنزَّل كاملة مع كل رسالة. ننقل الرسائل الناقصة إلى مجموعة الرسائل أولاً، وبعد نجاح النقل فقط نفرغ الوثيقة.
   */
  const compactLegacyThread = async (threadId: string, legacy: any[]) => {
    if (!threadId || !Array.isArray(legacy) || legacy.length === 0) return;
    if (compactedThreadsRef.current.has(threadId)) return;
    compactedThreadsRef.current.add(threadId);
    // رسالة بلا معرف أو بمعرف غير صالح كمسار: نترك الوثيقة كما هي حتى لا يضيع شيء
    if (legacy.some((m: any) => !m || !m.id || String(m.id).includes('/'))) return;
    try {
      const col = collection(db, 'developer_chats', threadId, 'messages');
      const existing = await getDocs(col);
      const have = new Set(existing.docs.map((d) => String((d.data() as any)?.id || d.id)));
      const missing = legacy.filter((m: any) => !have.has(String(m.id)));
      for (let i = 0; i < missing.length; i += 300) {
        const batch = writeBatch(db);
        missing.slice(i, i + 300).forEach((m: any) => batch.set(doc(col, String(m.id)), cleanFirestoreData(m), { merge: true }));
        await batch.commit();
      }
      await updateDoc(doc(db, 'developer_chats', threadId), { messages: deleteField() });
    } catch (e) {
      compactedThreadsRef.current.delete(threadId);
      console.warn('compactLegacyThread notice:', e);
    }
  };

  // دالة تشغيل الإشعار المسرحي الملكي
  const triggerStageNotification = (threadId: string, senderName: string, senderWorkplace: string, text: string) => {
    const time = new Date().toLocaleTimeString('ar-IQ-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
    setStageNotification((prev: any) => {
      // رسائل متتالية من نفس المرسل تُجمَع في بطاقة واحدة مع العدد (مثل الواتساب)
      const sameSender = prev && prev.threadId === threadId;
      return { threadId, senderName, senderWorkplace, text, time, count: sameSender ? (prev.count || 1) + 1 : 1, key: Date.now() };
    });
    playWhatsAppTone('received');
    if (stageTimerRef.current) clearTimeout(stageTimerRef.current);
    stageTimerRef.current = setTimeout(() => {
      setStageNotification(null);
    }, 7000);

    // الصفحة في الخلفية: إشعار نظام التشغيل + عدّاد في عنوان التبويب
    if (typeof document !== 'undefined' && document.hidden) {
      unreadWhileHiddenRef.current += 1;
      try { document.title = `(${unreadWhileHiddenRef.current}) رسالة جديدة — ${baseTitleRef.current}`; } catch { /* */ }
      try {
        if ('Notification' in window && Notification.permission === 'granted') {
          const n = new Notification(senderName, {
            body: text.length > 140 ? text.slice(0, 140) + '…' : text,
            icon: '/icons/icon-192.png',
            badge: '/icons/icon-192.png',
            tag: `opdc-chat-${threadId}`,
            renotify: true,
            dir: 'rtl',
            lang: 'ar',
          } as any);
          n.onclick = () => {
            window.focus();
            if (isProgrammer) setSelectedEmployeeId(threadId);
            setIsOpen(true);
            setIsMinimized(false);
            n.close();
          };
        }
      } catch { /* بعض المتصفحات القديمة لا تدعم */ }
    }
  };

  // ── حالة النافذة الحالية دائماً (كانت المستمعات تقرأ قيمة قديمة فيظهر الإشعار والمحادثة مفتوحة أو لا يظهر) ──
  isOpenRef.current = Boolean(isOpen);

  // عودة الموظف للتبويب: إعادة العنوان وتصفير العداد
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!document.hidden) baseTitleRef.current = document.title.replace(/^\(\d+\)\s*رسالة جديدة\s*—\s*/, '') || baseTitleRef.current;
    const onVis = () => {
      if (!document.hidden && unreadWhileHiddenRef.current > 0) {
        unreadWhileHiddenRef.current = 0;
        document.title = baseTitleRef.current;
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // طلب إذن إشعارات النظام مرة واحدة عند أول فتح للمحادثة (بعد نقرة المستخدم كما تشترط المتصفحات)
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      if (Notification.permission === 'default' && !localStorage.getItem('opdc_chat_notif_asked')) {
        localStorage.setItem('opdc_chat_notif_asked', '1');
        Notification.requestPermission().catch(() => {});
      }
    } catch { /* */ }
  }, [isOpen]);

  // نغمة استلام عند وصول رسالة جديدة في المحادثة المفتوحة أمام المستخدم (مثل الواتساب)
  useEffect(() => {
    if (!messages.length || !user) return;
    const last = messages[messages.length - 1];
    const key = String(last?.id || '');
    const thread = isProgrammer ? selectedEmployeeId : user.uid;
    const tagged = `${thread}|${key}`;
    if (!lastIncomingIdRef.current.startsWith(`${thread}|`)) { lastIncomingIdRef.current = tagged; return; } // أول تحميل للمحادثة: بلا صوت
    if (tagged === lastIncomingIdRef.current) return;
    lastIncomingIdRef.current = tagged;
    const incoming = last && last.senderId !== user.uid && last.senderRole !== 'system';
    if (incoming && isOpenRef.current && !isMinimizedRef.current && !(typeof document !== 'undefined' && document.hidden)) {
      playWhatsAppTone('pop');
    }
  }, [messages, user, isProgrammer, selectedEmployeeId]);

  // Input states
  const [newMessage, setNewMessage] = useState('');
  const [selectedIssueCategory, setSelectedIssueCategory] = useState<string>('bug');
  const [attachedPageTitle, setAttachedPageTitle] = useState<string>('');
  const [attachedPageUrl, setAttachedPageUrl] = useState<string>('');
  const [attachmentImage, setAttachmentImage] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState<string>('');
  const [attachmentType, setAttachmentType] = useState<'image' | 'file' | 'audio'>('image');
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  isMinimizedRef.current = isMinimized;
  const [previewZoomImage, setPreviewZoomImage] = useState<string | null>(null);
  const [isAiAnswering, setIsAiAnswering] = useState(false);

  // Emojis & Audio recording states
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [activeReactionMsgId, setActiveReactionMsgId] = useState<string | null>(null);
  const reactionTimerRef = useRef<any>(null);

  const handleMessageMouseEnter = useCallback((msgId: string) => {
    if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
    reactionTimerRef.current = setTimeout(() => {
      setActiveReactionMsgId(msgId);
    }, 70);
  }, []);

  const handleMessageMouseLeave = useCallback((msgId: string) => {
    if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
    reactionTimerRef.current = setTimeout(() => {
      setActiveReactionMsgId(prev => (prev === msgId ? null : prev));
    }, 250);
  }, []);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<any>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const isUserScrolledUpRef = useRef<boolean>(false);
  const isAutoScrollingRef = useRef<boolean>(false);
  const autoScrollTimeoutRef = useRef<any>(null);
  const [showScrollBottomBtn, setShowScrollBottomBtn] = useState<boolean>(false);
  const prevThreadIdRef = useRef<string>('');
  const initialScrollDoneRef = useRef<Record<string, boolean>>({});
  const isTriggeringGuideRef = useRef<boolean>(false);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    isAutoScrollingRef.current = true;
    if (autoScrollTimeoutRef.current) clearTimeout(autoScrollTimeoutRef.current);

    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
    isUserScrolledUpRef.current = false;
    setShowScrollBottomBtn(false);

    autoScrollTimeoutRef.current = setTimeout(() => {
      isAutoScrollingRef.current = false;
    }, 350);
  }, []);

  const handleChatScroll = useCallback(() => {
    if (isAutoScrollingRef.current) return;
    const el = chatContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    // مسافة أمان (50 بكسل) لمعرفة إذا كان المستخدم قد صعد للأعلى لقراءة الرسائل القديمة
    const isUp = distanceFromBottom > 50;
    isUserScrolledUpRef.current = isUp;
    setShowScrollBottomBtn(isUp);
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  // Set initial attached page context when chat opens
  useEffect(() => {
    if (isOpen) {
      setAttachedPageTitle(detectedPageTitle);
      setAttachedPageUrl(typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : pathname);
    }
  }, [isOpen, detectedPageTitle, pathname]);

  // Previous messages count tracker to play incoming sound when other party sends message
  const prevMessagesCountRef = useRef<number>(0);

  // Employee: Subscribe to own thread document & messages (محادثة الدعم الفني)
  useEffect(() => {
    if (!user || isProgrammer) return;

    // استرجاع الكاش المحلي فوراً للموظف
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem(`opdc_chat_cache_${user.uid}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setMessages(parsed);
          }
        }
      } catch {}
    }

    const threadRef = doc(db, 'developer_chats', user.uid);
    const unsubDoc = onSnapshot(threadRef, (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        setEmployeeThread({ id: snap.id, ...d });

        if (Array.isArray(d.messages) && d.messages.length > 0) {
          setMessages(prev => {
            const next = mergeAndSortMessages(prev, d.messages);
            return areMessageListsEqual(prev, next) ? prev : next;
          });
          compactLegacyThread(snap.id, d.messages);
        }

        // إشعار مسرحي مرة واحدة لكل رسالة واردة جديدة (وليس مع كل تحديث للوثيقة)
        const unread = Number(d.unreadByEmployee) || 0;
        const notifKey = `${parseMsgTimestamp(d.lastMessageAt || d.updatedAt)}|${d.lastMessage || ''}`;
        const isFirstLoad = lastEmpNotifKeyRef.current === '';
        const isNew = notifKey !== lastEmpNotifKeyRef.current;
        lastEmpNotifKeyRef.current = notifKey;
        if (!isFirstLoad && isNew && unread > 0 && d.lastSenderRole !== 'employee' && (!isOpenRef.current || isMinimizedRef.current || (typeof document !== 'undefined' && document.hidden))) {
          triggerStageNotification(
            user.uid,
            d.lastSenderRole === 'assistant' ? '🤖 المساعد الذكي لنظام التنسيق' : 'فريق الدعم الفني 🎧',
            'إدارة وتطوير النظام المركزي',
            d.lastMessage || 'رد جديد في محادثة الدعم'
          );
        }
      } else {
        setEmployeeThread(null);
      }
    }, (err) => {
      console.warn('DeveloperSupportChat thread snapshot notice:', err?.message);
    });

    // مراقبة الرسائل في المجموعة الفرعية بالتوازي
    let unsubSub = () => {};
    try {
      const msgsRef = collection(db, 'developer_chats', user.uid, 'messages');
      const q = query(msgsRef, limit(400));
      unsubSub = onSnapshot(q, (snap) => {
        realtimeOkRef.current = true;
        const subMsgs = snap.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data({ serverTimestamps: 'estimate' }), _docId: docSnap.id }));
        if (subMsgs.length > 0) {
          setMessages(prev => {
            const next = mergeAndSortMessages(prev, subMsgs);
            return areMessageListsEqual(prev, next) ? prev : next;
          });
        }
      }, () => { realtimeOkRef.current = false; });
    } catch {}

    // جلب من السيرفر كـ Fallback فوري ومباشر لضمان عدم ضياع أي رسالة
    fetch(`/api/dev-chat?threadId=${encodeURIComponent(user.uid)}`)
      .then(r => r.json())
      .then(res => {
        if (res.success && Array.isArray(res.messages) && res.messages.length > 0) {
          setMessages(prev => {
            const next = mergeAndSortMessages(prev, res.messages);
            return areMessageListsEqual(prev, next) ? prev : next;
          });
        }
      })
      .catch(() => {});

    return () => {
      unsubDoc();
      unsubSub();
    };
  }, [user, isProgrammer]);

  // دالة تمييز الرسائل كمقروءة للموظف وتحديث وقت القراءة فور فتح نافذة المحادثة أو النقر عليها
  const markMessagesAsReadByEmployee = async () => {
    if (!user || isProgrammer) return;
    const threadId = user.uid;
    const nowIso = new Date().toISOString();

    const isTargetIncoming = (m: any) => 
      m.senderRole === 'programmer' || m.senderRole === 'assistant' || (!m.senderRole && m.senderId !== user.uid);

    // 1. تحديث الرسائل محلياً فوراً لتتحول إلى صحين
    setMessages(prev => prev.map(m => isTargetIncoming(m) ? { ...m, read: true, readAt: nowIso } : m));

    // 2. تحديث الكاش المحلي
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem(`opdc_chat_cache_${threadId}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          const updated = parsed.map((m: any) => isTargetIncoming(m) ? { ...m, read: true, readAt: nowIso } : m);
          localStorage.setItem(`opdc_chat_cache_${threadId}`, JSON.stringify(updated));
        }
      } catch {}
    }

    // 3. تحديث وثيقة المحادثة ومصفوفة الرسائل في Firestore
    const threadRef = doc(db, 'developer_chats', threadId);
    try {
      const snap = await getDoc(threadRef);
      if (snap.exists()) {
        const d = snap.data();
        let updatedMsgs = d.messages;
        if (Array.isArray(updatedMsgs) && updatedMsgs.length > 0) {
          updatedMsgs = updatedMsgs.map((m: any) => 
            isTargetIncoming(m) 
              ? { ...m, read: true, readAt: nowIso } 
              : m
          );
        }
        await setDoc(threadRef, { 
          unreadByEmployee: 0,
          employeeLastReadAt: nowIso,
          ...(Array.isArray(updatedMsgs) ? { messages: cleanFirestoreData(updatedMsgs) } : {})
        }, { merge: true });
      } else {
        await setDoc(threadRef, { 
          unreadByEmployee: 0,
          employeeLastReadAt: nowIso
        }, { merge: true });
      }
    } catch (err) {
      setDoc(threadRef, { unreadByEmployee: 0, employeeLastReadAt: nowIso }, { merge: true }).catch(() => {});
    }

    // 4. تحديث الرسائل في المجموعة الفرعية Firestore
    try {
      const msgsCol = collection(db, 'developer_chats', threadId, 'messages');
      const unreadSnap = await getDocs(query(msgsCol, limit(50)));
      unreadSnap.docs.forEach(docSnap => {
        const d = docSnap.data();
        if (isTargetIncoming(d) && !d.read) {
          updateDoc(docSnap.ref, { read: true, readAt: serverTimestamp() }).catch(() => {});
        }
      });
    } catch {}

    // 5. إشعار الخادم عبر API
    fetch('/api/dev-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark_read', threadId, readerRole: 'employee' })
    }).catch(() => {});

    // 6. بث الحدث عبر BroadcastChannel لجميع المتصفحات المفتوحة
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        const ch = new BroadcastChannel('opdc_dev_chat_sync');
        ch.postMessage({
          type: 'MESSAGES_READ',
          threadId,
          readerRole: 'employee',
          readAt: nowIso
        });
        ch.close();
      } catch {}
    }
  };

  // تمييز الرسائل كمقروءة للموظف وتحديث وقت القراءة فور فتح نافذة المحادثة أو عودة التركيز للمتصفح
  useEffect(() => {
    if (!user || isProgrammer || !isOpen || isMinimized) return;
    const unread = Number(employeeThread?.unreadByEmployee) || 0;
    const hasUnreadProgrammerMsgs = messages.some(m => (m.senderRole === 'programmer' || m.senderRole === 'assistant' || (!m.senderRole && m.senderId !== user?.uid)) && !m.read);

    if (unread > 0 || hasUnreadProgrammerMsgs) {
      markMessagesAsReadByEmployee();
    }

    const handleFocus = () => {
      if (!isMinimized) {
        markMessagesAsReadByEmployee();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [isOpen, isMinimized, user, isProgrammer, employeeThread?.unreadByEmployee, messages.length]);

  // Programmer (حيدر رحمن): Subscribe to all employee threads with Theatrical Notifications
  useEffect(() => {
    if (!user || !isProgrammer) return;
    const q = query(collection(db, 'developer_chats'), limit(100));
    const unsub = onSnapshot(q, (snap) => {
      const threads = snap.docs
        .filter(d => !d.id.startsWith('__'))
        .map(d => ({ id: d.id, ...d.data() }));
      setAllThreads(prev => {
        if (prev.length === 0) {
          return [...threads].sort((a: any, b: any) => {
            const timeA = parseMsgTimestamp(a.updatedAt || a.lastMessageAt);
            const timeB = parseMsgTimestamp(b.updatedAt || b.lastMessageAt);
            return timeB - timeA;
          });
        }
        // الحفاظ على مكان وترتيب المحادثات الحالية لمنع قفز المحادثة للأعلى عند إرسال رسالة
        const byId = new Map<string, any>(threads.map((t: any) => [t.id, t]));
        const ordered: any[] = [];
        prev.forEach((oldItem) => {
          const updated = byId.get(oldItem.id);
          if (updated) {
            ordered.push(updated);
            byId.delete(oldItem.id);
          }
        });
        const newOnes = Array.from(byId.values()).sort((a: any, b: any) => {
          const timeA = parseMsgTimestamp(a.updatedAt || a.lastMessageAt);
          const timeB = parseMsgTimestamp(b.updatedAt || b.lastMessageAt);
          return timeB - timeA;
        });
        return [...newOnes, ...ordered];
      });

      // تخفيف المحادثات القديمة في الخلفية واحدة تلو الأخرى (تصبح قائمة المحادثات أسرع بعد أول مرة)
      (async () => {
        for (const t of threads as any[]) {
          if (!Array.isArray(t.messages) || t.messages.length === 0 || compactedThreadsRef.current.has(t.id)) continue;
          const own = t.messages.filter((m: any) => isMessageForThread(m, t.id, t.employeeName));
          await compactLegacyThread(t.id, own);
        }
      })();

      // فحص وصول رسائل جديدة لتشغيل الإشعار المسرحي بالصوت المميز
      const seeded = threadsSeededRef.current;
      threadsSeededRef.current = true;
      threads.forEach((t: any) => {
        const currentUnread = Number(t.unreadByProgrammer) || 0;
        const prevUnread = prevThreadsCountMapRef.current[t.id] ?? 0;
        // أول تحميل: نسجل العدادات بصمت حتى لا تنهال الإشعارات القديمة دفعة واحدة
        if (seeded && currentUnread > prevUnread && (!isOpenRef.current || isMinimizedRef.current || selectedEmployeeIdRef.current !== t.id || (typeof document !== 'undefined' && document.hidden))) {
          const emp = resolveEmployeeInfo(t);
          triggerStageNotification(
            t.id,
            emp.name,
            emp.workplace,
            t.lastMessage || 'رسالة جديدة من الموظف'
          );
        }
        prevThreadsCountMapRef.current[t.id] = currentUnread;
      });

      // اختيار أول محادثة تلقائياً فقط في الديسكتوب؛ مع احترام المحادثة المحفوظة سابقاً
      if (!selectedEmployeeIdRef.current && threads.length > 0 && typeof window !== 'undefined' && window.innerWidth >= 768) {
        const savedId = localStorage.getItem('opdc_last_selected_chat_employee');
        if (savedId && threads.some(t => t.id === savedId)) {
          setSelectedEmployeeId(savedId);
        } else {
          setSelectedEmployeeId(threads[0].id);
        }
      }
    }, (err) => {
      console.warn('Threads onSnapshot notice:', err);
    });
    return () => unsub();
  }, [user, isProgrammer]);

  // Programmer: Subscribe to messages for the selected employee (Direct Doc Sync + Fallback)
  useEffect(() => {
    if (!user || !isProgrammer) return;
    if (!selectedEmployeeId) {
      setMessages([]);
      return;
    }

    const currentTid = selectedEmployeeId;
    const curThread = allThreadsRef.current.find(t => t.id === currentTid);
    const expectedEmpName = curThread?.employeeName;

    // تصفير فوري لمنع تسرب رسائل الموظف السابق
    setMessages([]);

    // 1. مزامنة فورية أولية من الكاش المحلي للموظف المحدد بعد الفلترة الصارمة
    let initialMsgs: any[] = [];
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem(`opdc_chat_cache_${currentTid}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            initialMsgs = parsed.filter(m => isMessageForThread(m, currentTid, expectedEmpName));
          }
        }
      } catch {}
    }

    if (initialMsgs.length === 0 && curThread) {
      if (Array.isArray(curThread.messages) && curThread.messages.length > 0) {
        initialMsgs = curThread.messages.filter((m: any) => isMessageForThread(m, currentTid, expectedEmpName));
      } else if (curThread.lastMessage) {
        initialMsgs = [{
          id: `init_${curThread.id}`,
          threadId: currentTid,
          senderId: curThread.employeeId || curThread.id,
          senderName: curThread.employeeName || 'الموظف',
          senderRole: curThread.lastSenderRole || 'employee',
          text: curThread.lastMessage,
          createdAt: curThread.lastMessageAt || curThread.updatedAt || new Date(),
          read: true
        }];
      }
    }
    setMessages(initialMsgs);

    // 2. جلب الرسائل المؤكدة من السيرفر كـ Fallback فوري ومباشر
    fetch(`/api/dev-chat?threadId=${encodeURIComponent(currentTid)}`)
      .then(r => r.json())
      .then(res => {
        if (selectedEmployeeIdRef.current !== currentTid) return;
        if (res.success && Array.isArray(res.messages) && res.messages.length > 0) {
          const sanitized = res.messages.filter((m: any) => isMessageForThread(m, currentTid, expectedEmpName));
          setMessages(prev => {
            const validPrev = prev.filter(m => isMessageForThread(m, currentTid, expectedEmpName));
            const next = mergeAndSortMessages(validPrev, sanitized);
            return areMessageListsEqual(validPrev, next) ? prev : next;
          });
        }
      })
      .catch(() => {});

    // 3. اشتراك مباشر في وثيقة المحادثة developer_chats/{selectedEmployeeId} وتطهير أي رسائل دخيلة
    const threadDocRef = doc(db, 'developer_chats', currentTid);
    const unsubDoc = onSnapshot(threadDocRef, (snap) => {
      if (selectedEmployeeIdRef.current !== currentTid) return;
      if (snap.exists()) {
        const d = snap.data();
        const docEmpName = d.employeeName || expectedEmpName;
        if (Array.isArray(d.messages) && d.messages.length > 0) {
          const rawMsgs = d.messages;
          const cleanDocMsgs = rawMsgs.filter((m: any) => isMessageForThread(m, currentTid, docEmpName));
          
          setMessages(prev => {
            const validPrev = prev.filter(m => isMessageForThread(m, currentTid, docEmpName));
            const next = mergeAndSortMessages(validPrev, cleanDocMsgs);
            return areMessageListsEqual(validPrev, next) ? prev : next;
          });

          // نقل الرسائل الصحيحة لمجموعة الرسائل وتفريغ الوثيقة الثقيلة (والدخيلة لموظف آخر لا تُنقل)
          compactLegacyThread(currentTid, cleanDocMsgs);
        } else if (d.lastMessage) {
          setMessages(prev => {
            if (prev.length > 0) return prev;
            return [{
              id: `init_${snap.id}`,
              threadId: currentTid,
              senderId: d.employeeId || snap.id,
              senderName: d.employeeName || 'الموظف',
              senderRole: d.lastSenderRole || 'employee',
              text: d.lastMessage,
              createdAt: d.lastMessageAt || d.updatedAt || new Date(),
              read: true
            }];
          });
        }
      }
    }, (err) => {
      console.warn('Thread doc listener error:', err);
    });

    // 4. مراقبة المجموعة الفرعية للمرسلات إن سمحت القواعد
    let unsubSub = () => {};
    try {
      const msgsRef = collection(db, 'developer_chats', currentTid, 'messages');
      const q = query(msgsRef, limit(400));
      unsubSub = onSnapshot(q, (snap) => {
        realtimeOkRef.current = true;
        if (selectedEmployeeIdRef.current !== currentTid) return;
        const subMsgs = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }), _docId: d.id }));
        if (subMsgs.length > 0) {
          const sanitizedSub = subMsgs.filter(m => isMessageForThread(m, currentTid, expectedEmpName));
          setMessages(prev => {
            const validPrev = prev.filter(m => isMessageForThread(m, currentTid, expectedEmpName));
            const next = mergeAndSortMessages(validPrev, sanitizedSub);
            return areMessageListsEqual(validPrev, next) ? prev : next;
          });
        }
      }, () => {});
    } catch {}

    return () => {
      unsubDoc();
      unsubSub();
    };
  }, [user, isProgrammer, selectedEmployeeId]);

  // تعليم رسائل الموظف كمقروءة عند فتح محادثته (منفصل حتى لا يُعاد تحميل المحادثة عند الفتح والإغلاق)
  useEffect(() => {
    if (!user || !isProgrammer || !selectedEmployeeId) return;
    const curThreadObj = allThreadsRef.current.find(t => t.id === selectedEmployeeId);
    const unread = Number(curThreadObj?.unreadByProgrammer) || 0;
    const hasUnreadEmpMsgs = messages.some(m => (m.senderRole === 'employee' || !m.senderRole) && !m.read);

    if (isOpen && (unread > 0 || hasUnreadEmpMsgs)) {
      const nowIso = new Date().toISOString();
      setDoc(doc(db, 'developer_chats', selectedEmployeeId), { 
        unreadByProgrammer: 0,
        programmerLastReadAt: nowIso
      }, { merge: true }).catch(() => {});

      setMessages(prev => prev.map(m => (m.senderRole === 'employee' || !m.senderRole) ? { ...m, read: true, readAt: nowIso } : m));

      fetch('/api/dev-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark_read', threadId: selectedEmployeeId, readerRole: 'programmer' })
      }).catch(() => {});

      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        try {
          const ch = new BroadcastChannel('opdc_dev_chat_sync');
          ch.postMessage({
            type: 'MESSAGES_READ',
            threadId: selectedEmployeeId,
            readerRole: 'programmer',
            readAt: nowIso
          });
          ch.close();
        } catch {}
      }
    }

  }, [user, isProgrammer, selectedEmployeeId, isOpen, allThreads]);

  // التنظيف التلقائي للصور والمرفقات التي تجاوزت 5 أيام لحفظ مساحة التخزين وحجم قاعدة البيانات
  useEffect(() => {
    if (!messages || messages.length === 0) return;
    const targetThreadId = isProgrammer ? selectedEmployeeId : user?.uid;
    if (!targetThreadId) return;

    const hasExpiredAttachmentsWithUrl = messages.some(m => 
      m.attachment?.url && 
      isAttachmentExpired(m.attachment, m.createdAt)
    );

    if (hasExpiredAttachmentsWithUrl) {
      const cleanedMessages = messages.map(m => {
        if (m.attachment?.url && isAttachmentExpired(m.attachment, m.createdAt)) {
          return {
            ...m,
            attachment: {
              ...m.attachment,
              url: '',
              expired: true
            }
          };
        }
        return m;
      });

      // تحديث الرسائل المعنية فقط في مجموعة الرسائل (لا نعيد كتابة كل المحادثة)
      cleanedMessages.forEach((m: any, i: number) => {
        const orig: any = messages[i];
        if (orig?._docId && orig.attachment?.url && m.attachment?.expired) {
          updateDoc(doc(db, 'developer_chats', targetThreadId, 'messages', orig._docId), { attachment: cleanFirestoreData(m.attachment) }).catch(() => {});
        }
      });
    }
  }, [messages, selectedEmployeeId, user, isProgrammer]);

  // إدارة التمرير التلقائي الذكي بنمط الواتساب:
  // 1. عند فتح المحادثة أو التبديل بين الموظفين: التمركز الفوري المباشر عند آخر رسالة (0ms وبدون حركة انزلاقية)
  // 2. إذا صعد لقراءة الرسائل القديمة فيتم تثبيت موقعه بدقة مطلقة
  // 3. التمرير السلس للأسفل فقط إذا كان المستخدم جالساً في أسفل المحادثة ووصلت رسالة جديدة أثناء جلوسه
  useEffect(() => {
    if (!isOpen || isMinimized) return;

    const currentTid = isProgrammer ? selectedEmployeeId : user?.uid;
    if (!currentTid) return;

    const isThreadSwitched = currentTid !== prevThreadIdRef.current;

    if (isThreadSwitched) {
      prevThreadIdRef.current = currentTid;
      isUserScrolledUpRef.current = false;
      setShowScrollBottomBtn(false);
      initialScrollDoneRef.current[currentTid] = false;
      prevMessagesCountRef.current = messages.length;
      // تمرير فوري مباشر لآخر رسالة بدون أي حركة انزلاقية
      if (chatContainerRef.current) {
        chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
      }
      return;
    }

    // إذا لم يكتمل التمرير المبدئي بعد ووصلت الرسائل، نقفز فورياً لآخر رسالة
    if (!initialScrollDoneRef.current[currentTid] && messages.length > 0) {
      if (chatContainerRef.current) {
        chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
        initialScrollDoneRef.current[currentTid] = true;
      }
      prevMessagesCountRef.current = messages.length;
      return;
    }

    // إذا كان المستخدم قد صعد للأعلى لقراءة الرسائل القديمة، لا تقم بإنزاله إطلاقاً!
    if (isUserScrolledUpRef.current) {
      prevMessagesCountRef.current = messages.length;
      return;
    }

    // إذا كان المستخدم في الأسفل ووصلت رسائل جديدة أثناء جلوسه في الأسفل، مرر بنعومة لأسفل
    const prevCount = prevMessagesCountRef.current;
    prevMessagesCountRef.current = messages.length;

    if (messages.length > prevCount && prevCount > 0) {
      const timer = setTimeout(() => {
        if (!isUserScrolledUpRef.current && chatContainerRef.current) {
          isAutoScrollingRef.current = true;
          chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
          setTimeout(() => { isAutoScrollingRef.current = false; }, 250);
        }
      }, 30);
      return () => clearTimeout(timer);
    }
  }, [messages.length, isOpen, isMinimized, selectedEmployeeId, user?.uid, isProgrammer]);

  // Handle image attachment
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      if (file.type.startsWith('image/')) {
        const compressedDataUrl = await compressDocumentScan(file);
        setAttachmentImage(compressedDataUrl);
        setAttachmentName(file.name);
        setAttachmentType('image');
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          setAttachmentImage(reader.result as string);
          setAttachmentName(file.name);
          setAttachmentType('file');
        };
        reader.readAsDataURL(file);
      }
      playWhatsAppTone('pop');
    } catch (err) {
      console.warn('File read error:', err);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (docInputRef.current) docInputRef.current.value = '';
    }
  };

  // تسجيل الصوت المباشر بنمط الواتساب
  const startRecording = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        alert('المتصفح لا يدعم التسجيل الصوتي المباشر');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64Audio = reader.result as string;
          setAttachmentImage(base64Audio);
          setAttachmentName(`رسالة_صوتية_${new Date().toLocaleTimeString('ar-IQ')}.webm`);
          setAttachmentType('audio');
          playWhatsAppTone('pop');
        };
        reader.readAsDataURL(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds(s => s + 1);
      }, 1000);
      playWhatsAppTone('pop');
    } catch (err: any) {
      console.warn('Microphone permission error:', err);
      alert('يرجى منح إذن استخدام الميكروفون للتسجيل الصوتي');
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
      playWhatsAppTone('pop');
    }
  };

  // Add Emoji to message
  const handleAddEmoji = (emoji: string) => {
    setNewMessage(prev => prev + emoji);
    playWhatsAppTone('pop');
  };

  // Reaction to message
  const handleToggleReaction = async (messageId: string, emoji: string) => {
    const targetThreadId = isProgrammer ? selectedEmployeeId : user?.uid;
    if (!targetThreadId || !messageId) return;

    if (reactionTimerRef.current) clearTimeout(reactionTimerRef.current);
    playWhatsAppTone('pop');
    setActiveReactionMsgId(null);

    // 1. تحديث تفاؤلي محلي
    setMessages(prev => prev.map(m => {
      if (m.id === messageId) {
        const reactions = { ...(m.reactions || {}) };
        if (reactions[emoji]) delete reactions[emoji];
        else reactions[emoji] = 1;
        return { ...m, reactions };
      }
      return m;
    }));

    // 2. تحديث مباشر في Firestore لضمان الحفظ الدائم
    try {
      const threadRef = doc(db, 'developer_chats', targetThreadId);
      const snap = await getDoc(threadRef);
      if (snap.exists()) {
        const d = snap.data();
        if (Array.isArray(d.messages)) {
          const updatedMsgs = d.messages.map((m: any) => {
            if (m.id === messageId) {
              const reactions = { ...(m.reactions || {}) };
              if (reactions[emoji]) delete reactions[emoji];
              else reactions[emoji] = 1;
              return { ...m, reactions };
            }
            return m;
          });
          await setDoc(threadRef, { messages: cleanFirestoreData(updatedMsgs) }, { merge: true });
        }
      }
      const target: any = messages.find((m: any) => m.id === messageId);
      if (target?._docId) {
        const reactions = { ...(target.reactions || {}) };
        if (reactions[emoji]) delete reactions[emoji]; else reactions[emoji] = 1;
        await updateDoc(doc(db, 'developer_chats', targetThreadId, 'messages', target._docId), { reactions });
      }
    } catch (fsErr) {
      console.warn('Direct Firestore reaction save notice:', fsErr);
    }

    // 3. مزامنة مع السيرفر والذاكرة السريعة
    try {
      await fetch('/api/dev-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'toggle_reaction',
          threadId: targetThreadId,
          messageId,
          emoji,
          userName: isProgrammer ? 'حيدر رحمن' : (profile?.name || user?.displayName || 'موظف')
        })
      });
    } catch (err) {
      console.warn('Reaction error:', err);
    }
  };

  function isFirebaseFieldValue(val: any): boolean {
    if (!val || typeof val !== 'object') return false;
    return (
      val._methodName !== undefined ||
      val._delegate !== undefined ||
      typeof val.isEqual === 'function' ||
      (val.constructor && (val.constructor.name === 'FieldValue' || val.constructor.name.includes('FieldValue')))
    );
  }

  // تنظيف بيانات Firestore من undefined دون التأثير على FieldValue
  function cleanFirestoreData(data: any): any {
    if (data === null || data === undefined) return null;
    if (typeof data !== 'object') return data;
    if (data instanceof Date) return data;
    if (isFirebaseFieldValue(data)) return data;
    if (Array.isArray(data)) return data.map(cleanFirestoreData).filter(v => v !== undefined);
    
    const clean: Record<string, any> = {};
    for (const [key, val] of Object.entries(data)) {
      if (val !== undefined) {
        clean[key] = cleanFirestoreData(val);
      }
    }
    return clean;
  }

  // Trigger interactive AI system guide topic directly into chat
  const handleTriggerGuideTopic = async (topicId: string) => {
    if (isTriggeringGuideRef.current) return;
    const targetThreadId = isProgrammer ? selectedEmployeeId : user?.uid;
    if (!targetThreadId) return;

    isTriggeringGuideRef.current = true;
    try {
      const curThread = isProgrammer 
        ? allThreads.find(t => t.id === targetThreadId) 
        : employeeThread;
      const emp = resolveEmployeeInfo(curThread, profile || user);
      const guideRes = getPredefinedGuideAnswer(topicId, { employeeName: emp.name, employeeWorkplace: emp.workplace });

      const guideMsgPayload: any = {
        id: `guide_${topicId}_${Date.now()}`,
        senderId: 'ai_assistant',
        senderName: 'المساعد الذكي لنظام التنسيق والمتابعة',
        senderRole: 'assistant',
        text: guideRes.answer,
        createdAt: new Date().toISOString(),
        read: false,
        suggestedActions: guideRes.suggestedActions || [],
        suggestedSteps: guideRes.suggestedSteps || []
      };

      setMessages(prev => mergeAndSortMessages(prev, [guideMsgPayload]));
      playWhatsAppTone('received');

      // حفظ دليل المساعدة عبر الخادم الآمن لتفادي مشاكل الصلاحيات والتكرار
      await fetch('/api/dev-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ai_response',
          threadId: targetThreadId,
          aiMsgPayload: guideMsgPayload
        })
      }).catch(() => {});
    } finally {
      setTimeout(() => {
        isTriggeringGuideRef.current = false;
      }, 1500);
    }
  };

  // Send message
  const handleSendMessage = async (e?: React.FormEvent, customText?: string) => {
    if (e) e.preventDefault();
    if (!user) return;
    const textToSend = (customText !== undefined ? customText : newMessage).trim();
    if (!textToSend && !attachmentImage) return;

    // إذا كانت العملية تعديلاً لرسالة سابقة
    if (editingMessage) {
      const msgIdToEdit = editingMessage.id;
      const updatedText = textToSend;
      setEditingMessage(null);
      setNewMessage('');

      let targetThreadId = isProgrammer ? selectedEmployeeId : user.uid;
      if (!targetThreadId) targetThreadId = user.uid;

      // 1. تحديث تفاؤلي فوري في الواجهة
      setMessages(prev => prev.map(m => m.id === msgIdToEdit ? {
        ...m,
        text: updatedText,
        isEdited: true,
        editedAt: new Date().toISOString()
      } : m));

      // 2. تحديث التخزين المحلي
      if (typeof window !== 'undefined') {
        try {
          const curCached = localStorage.getItem(`opdc_chat_cache_${targetThreadId}`);
          if (curCached) {
            const parsed = JSON.parse(curCached);
            const updatedCache = parsed.map((m: any) => m.id === msgIdToEdit ? {
              ...m,
              text: updatedText,
              isEdited: true,
              editedAt: new Date().toISOString()
            } : m);
            localStorage.setItem(`opdc_chat_cache_${targetThreadId}`, JSON.stringify(updatedCache));
          }
        } catch {}
      }

      // 3. بث التعديل للطرف الآخر لحظياً
      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const channel = new BroadcastChannel('opdc_dev_chat_sync');
          channel.postMessage({
            type: 'EDIT_MESSAGE',
            threadId: targetThreadId,
            messageId: msgIdToEdit,
            newText: updatedText
          });
          channel.close();
        }
      } catch {}

      // 4. تحديث في Firestore
      try {
        const threadDocRef = doc(db, 'developer_chats', targetThreadId);
        const subMsgRef = doc(db, `developer_chats/${targetThreadId}/messages`, msgIdToEdit);
        updateDoc(subMsgRef, {
          text: updatedText,
          isEdited: true,
          editedAt: new Date().toISOString()
        }).catch(() => {});
      } catch {}

      // 5. استدعاء API لضمان المزامنة في الذاكرة وقاعدة البيانات
      fetch('/api/dev-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'edit_message',
          threadId: targetThreadId,
          messageId: msgIdToEdit,
          newText: updatedText
        })
      }).catch(() => {});

      playWhatsAppTone('pop');
      return;
    }

    setIsSubmitting(true);
    playWhatsAppTone('sent');

    try {
      let targetThreadId = isProgrammer ? selectedEmployeeId : user.uid;
      if (isProgrammer && !targetThreadId) {
        if (allThreads.length > 0) {
          targetThreadId = allThreads[0].id;
          setSelectedEmployeeId(targetThreadId);
        } else {
          targetThreadId = user.uid;
          setSelectedEmployeeId(user.uid);
        }
      }
      if (!targetThreadId) {
        targetThreadId = user.uid;
      }

      const rawEmployeeInfo = isProgrammer 
        ? (allThreads.find(t => t.id === targetThreadId) || { employeeId: targetThreadId })
        : { employeeId: user.uid };

      const empResolved = resolveEmployeeInfo(rawEmployeeInfo, profile || user);

      const nowMs = Date.now();
      const msgId = `msg_${nowMs}_${Math.random().toString(36).substring(2, 8)}`;
      const msgPayload: any = {
        id: msgId,
        threadId: targetThreadId,
        senderId: user.uid,
        senderName: isProgrammer ? 'الدعم الفني' : empResolved.name,
        senderRole: isProgrammer ? 'programmer' : 'employee',
        text: textToSend,
        createdAt: new Date(nowMs).toISOString(),
        clientAt: nowMs,
        read: false
      };

      if (!isProgrammer) {
        msgPayload.issueType = selectedIssueCategory || 'general';
        msgPayload.pageContext = {
          title: attachedPageTitle || detectedPageTitle || 'نظام التنسيق والمتابعة',
          url: attachedPageUrl || pathname || '/'
        };
      }

      if (attachmentImage) {
        msgPayload.attachment = {
          url: attachmentImage,
          name: attachmentName || (attachmentType === 'audio' ? 'رسالة_صوتية.webm' : 'ملف_مرفق'),
          type: attachmentType,
          uploadedAt: Date.now()
        };
      }

      const cleanMsg = cleanFirestoreData(msgPayload);

      // 1. تحديث تفاؤلي فوري في الواجهة
      setMessages(prev => mergeAndSortMessages(prev, [cleanMsg]));
      isUserScrolledUpRef.current = false;
      setShowScrollBottomBtn(false);
      setTimeout(() => scrollToBottom('smooth'), 50);

      // 2. حفظ الرسائل في localStorage بالخلفية (دون تجميد واجهة الإرسال)
      if (typeof window !== 'undefined') {
        setTimeout(() => {
          try {
            const curCached = localStorage.getItem(`opdc_chat_cache_${targetThreadId}`);
            const parsedCached = curCached ? JSON.parse(curCached) : [];
            const liteMsg = cleanMsg?.attachment?.url && String(cleanMsg.attachment.url).length > 40000
              ? { ...cleanMsg, attachment: { ...cleanMsg.attachment, url: '' } }
              : cleanMsg;
            const mergedCached = mergeAndSortMessages(parsedCached, [liteMsg]);
            localStorage.setItem(`opdc_chat_cache_${targetThreadId}`, JSON.stringify(mergedCached.slice(-80)));
          } catch {}
        }, 0);
      }

      // 3. بث الرسالة فوراً عبر قناة المتصفح لنوافذ وتطبيقات النظام
      try {
        if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
          const channel = new BroadcastChannel('opdc_dev_chat_sync');
          channel.postMessage({
            type: 'NEW_MESSAGE',
            threadId: targetThreadId,
            message: cleanMsg
          });
          channel.close();
        }
      } catch {}

      setNewMessage('');
      setAttachmentImage(null);
      setAttachmentName('');
      setShowEmojiPicker(false);
      // تحرير زر الإرسال فوراً (0ms) حتى يستطيع المستخدم إرسال الرسالة التالية بلا انتظار الشبكة
      setIsSubmitting(false);
      setTimeout(() => {
        try {
          (document.querySelector('[data-chat-input]') as HTMLElement | null)?.focus({ preventScroll: true });
        } catch {}
      }, 10);

      // 4. حفظ الرسالة مباشرة في Firestore بالتوازي في الخلفية (دون انتظار متسلسل)
      const firestoreDocData: Record<string, any> = {
        lastMessage: textToSend || (attachmentType === 'audio' ? '🎙️ رسالة صوتية' : '📎 ملف مرفق'),
        lastSenderRole: isProgrammer ? 'programmer' : 'employee',
        updatedAt: serverTimestamp(),
        lastMessageAt: serverTimestamp(),
        // الرسالة تُحفظ في مجموعة الرسائل فقط؛ وثيقة المحادثة تبقى خفيفة (آخر رسالة والعدادات) فتصل التحديثات فوراً
      };

      if (isProgrammer) {
        firestoreDocData.unreadByEmployee = increment(1);
        firestoreDocData.employeeId = targetThreadId;
        firestoreDocData.employeeName = empResolved.name || 'الموظف';
        firestoreDocData.employeeWorkplace = empResolved.workplace || '';
        firestoreDocData.employeeRole = empResolved.role || '';
        if (!rawEmployeeInfo?.status) {
          firestoreDocData.status = 'open';
        }
      } else {
        firestoreDocData.employeeId = targetThreadId;
        firestoreDocData.employeeName = empResolved.name || 'الموظف';
        firestoreDocData.employeeWorkplace = empResolved.workplace || '';
        firestoreDocData.employeeRole = empResolved.role || '';
        firestoreDocData.unreadByProgrammer = increment(1);
        firestoreDocData.activeIssueTitle = attachedPageTitle || detectedPageTitle || 'موقف النظام العام';
        firestoreDocData.activeIssueUrl = attachedPageUrl || pathname || '/';
        firestoreDocData.activeIssueType = selectedIssueCategory || 'general';
        if (!employeeThread?.status || employeeThread.status === 'resolved') {
          firestoreDocData.status = 'open';
        }
      }

      // تشغيل الحفظ بالخلفية بالتوازي؛ والاعتماد على /api/dev-chat كخطة احتياطية فقط عند تعذر الحفظ المباشر
      (async () => {
        let clientSaved = false;
        try {
          await Promise.all([
            setDoc(doc(db, 'developer_chats', targetThreadId), firestoreDocData, { merge: true }),
            setDoc(doc(db, 'developer_chats', targetThreadId, 'messages', msgId), {
              ...cleanMsg,
              clientAt: nowMs,
              createdAt: serverTimestamp()
            }, { merge: true }),
          ]);
          clientSaved = true;
        } catch (clientErr) {
          console.error('Firestore client write error:', clientErr);
        }

        if (!clientSaved) {
          try {
            await fetch('/api/dev-chat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'send_message',
                threadId: targetThreadId,
                msgPayload: cleanMsg,
                threadUpdate: {
                  employeeId: targetThreadId,
                  employeeName: empResolved.name || 'الموظف',
                  employeeWorkplace: empResolved.workplace || '',
                  employeeRole: empResolved.role || '',
                  lastMessage: textToSend || (attachmentType === 'audio' ? '🎙️ رسالة صوتية' : '📎 ملف مرفق'),
                  lastSenderRole: isProgrammer ? 'programmer' : 'employee',
                  updatedAt: new Date().toISOString(),
                  lastMessageAt: new Date().toISOString(),
                  ...(isProgrammer ? { unreadByEmployee: 1 } : { unreadByProgrammer: 1 })
                }
              })
            });
          } catch (apiErr) {
            console.warn('API send_message network error:', apiErr);
          }
        }
      })();
    } catch (err: any) {
      console.error('Send message general error:', err);
      setIsSubmitting(false);
    }
  };

  // Programmer: Change ticket status
  const handleUpdateStatus = async (newStatus: string) => {
    if (!selectedEmployeeId || !isProgrammer) return;
    try {
      const statusLabels: Record<string, string> = {
        in_progress: 'جاري العمل ومعالجة الخلل البرمجي الآن بواسطة حيدر رحمن 🛠️',
        resolved: 'تم معالجة المشكلة بنجاح وتحديث النظام بالكامل ✓',
        waiting_employee: 'حيدر رحمن بانتظار توضيح أو بيانات إضافية من حضرتك'
      };

      const statusMsg = {
        id: `status_${Date.now()}`,
        senderId: user.uid,
        senderName: 'حيدر رحمن',
        senderRole: 'system',
        text: `تم تحديث حالة البلاغ إلى: [${STATUS_MAP[newStatus]?.label || newStatus}]\n${statusLabels[newStatus] || ''}`,
        createdAt: new Date().toISOString(),
        read: false
      };

      playWhatsAppTone('sent');
      setMessages(prev => mergeAndSortMessages(prev, [statusMsg]));

      try {
        await setDoc(doc(db, 'developer_chats', selectedEmployeeId), {
          status: newStatus,
          updatedAt: serverTimestamp(),
          lastMessage: `تم تحديث الحالة: ${STATUS_MAP[newStatus]?.label || newStatus}`,
        }, { merge: true });

        await addDoc(collection(db, 'developer_chats', selectedEmployeeId, 'messages'), {
          ...statusMsg,
          createdAt: serverTimestamp()
        });
      } catch (fsErr) {
        console.error('Update status Firestore error:', fsErr);
      }

      try {
        await fetch('/api/dev-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'update_status',
            threadId: selectedEmployeeId,
            status: newStatus,
            statusMessage: statusMsg
          })
        });
      } catch (apiErr) {
        console.warn('API update_status network error:', apiErr);
      }
    } catch (err) {
      console.error('Update status error:', err);
    }
  };

  // Total unread counter
  const unreadCount = useMemo(() => {
    if (isProgrammer) {
      return allThreads.reduce((sum, t) => sum + (Number(t.unreadByProgrammer) || 0), 0);
    }
    return Number(employeeThread?.unreadByEmployee) || 0;
  }, [isProgrammer, allThreads, employeeThread]);

  // Selected thread object for programmer
  const currentActiveThread = useMemo(() => {
    if (isProgrammer) {
      return allThreads.find(t => t.id === selectedEmployeeId);
    }
    return employeeThread;
  }, [isProgrammer, allThreads, selectedEmployeeId, employeeThread]);

  // Filtered threads for programmer list
  const filteredThreads = useMemo(() => {
    if (!isProgrammer) return [];
    return allThreads.filter(t => {
      const matchQuery = !searchEmployeeQuery.trim() || 
        String(t.employeeName || '').toLowerCase().includes(searchEmployeeQuery.toLowerCase()) ||
        String(t.employeeWorkplace || '').toLowerCase().includes(searchEmployeeQuery.toLowerCase()) ||
        String(t.activeIssueTitle || '').toLowerCase().includes(searchEmployeeQuery.toLowerCase());
      
      const matchStatus = statusFilter === 'all' || 
        (statusFilter === 'unread' && (Number(t.unreadByProgrammer) || 0) > 0) ||
        (t.status || 'open') === statusFilter;

      return matchQuery && matchStatus;
    });
  }, [isProgrammer, allThreads, searchEmployeeQuery, statusFilter]);

  // Quick replies for programmer
  const programmerQuickReplies = useMemo(() => {
    return generateProgrammerQuickReplies({
      text: currentActiveThread?.lastMessage,
      pageTitle: currentActiveThread?.activeIssueTitle,
      issueCategory: currentActiveThread?.activeIssueType
    });
  }, [currentActiveThread]);

  // تمييز رسالة محددة أو المحادثة كمقروءة من قبل الموظف (للمبرمج عند النقر على علامة الصح)
  // تمييز رسالة محددة أو المحادثة كمقروءة من قبل الموظف (للمبرمج عند النقر على علامة الصح)
  const handleManualMarkAsRead = async (msg: any) => {
    if (!isProgrammer || !currentTargetThreadId) return;
    try {
      const nowIso = new Date().toISOString();

      // 1. تحديث الرسائل محلياً فوراً
      setMessages(prev => prev.map(m => (m.id === msg.id || m.senderRole === 'programmer') ? { ...m, read: true, readAt: nowIso } : m));
      setAllThreads(prev => prev.map(t => t.id === currentTargetThreadId ? { ...t, unreadByEmployee: 0, employeeLastReadAt: nowIso } : t));

      // 2. تحديث الكاش المحلي
      if (typeof window !== 'undefined') {
        try {
          const cached = localStorage.getItem(`opdc_chat_cache_${currentTargetThreadId}`);
          if (cached) {
            const parsed = JSON.parse(cached);
            const updated = parsed.map((m: any) => (m.id === msg.id || m.senderRole === 'programmer') ? { ...m, read: true, readAt: nowIso } : m);
            localStorage.setItem(`opdc_chat_cache_${currentTargetThreadId}`, JSON.stringify(updated));
          }
        } catch {}
      }

      // 3. تحديث المحادثة في Firestore
      const threadRef = doc(db, 'developer_chats', currentTargetThreadId);
      const snap = await getDoc(threadRef);
      if (snap.exists()) {
        const d = snap.data();
        let updatedMsgs = d.messages;
        if (Array.isArray(updatedMsgs)) {
          updatedMsgs = updatedMsgs.map((m: any) => 
            (m.id === msg.id || m.senderRole === 'programmer') 
              ? { ...m, read: true, readAt: nowIso } 
              : m
          );
        }
        await setDoc(threadRef, {
          unreadByEmployee: 0,
          employeeLastReadAt: nowIso,
          ...(Array.isArray(updatedMsgs) ? { messages: cleanFirestoreData(updatedMsgs) } : {})
        }, { merge: true });
      } else {
        await setDoc(threadRef, {
          unreadByEmployee: 0,
          employeeLastReadAt: nowIso
        }, { merge: true });
      }

      // 4. تحديث المجموعة الفرعية إن وُجدت
      try {
        const msgDocRef = doc(db, 'developer_chats', currentTargetThreadId, 'messages', msg.id);
        await updateDoc(msgDocRef, { read: true, readAt: serverTimestamp() }).catch(() => {});
      } catch {}

      // 5. إشعار الخادم عبر API
      fetch('/api/dev-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark_read', threadId: currentTargetThreadId, readerRole: 'employee' })
      }).catch(() => {});

      // 6. بث القناة لجميع النوافذ
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        try {
          const ch = new BroadcastChannel('opdc_dev_chat_sync');
          ch.postMessage({
            type: 'MESSAGES_READ',
            threadId: currentTargetThreadId,
            readerRole: 'employee',
            readAt: nowIso
          });
          ch.close();
        } catch {}
      }

      globalShowAlert('تم تحويل حالة الرسالة إلى مقروءة بنجاح (صحين زرق ✓✓).');
    } catch (err) {
      console.error('Manual mark read error:', err);
    }
  };

  // دالة ذكية ودقيقة لتحديد هل تمت قراءة الرسالة بالفعل من قبل الطرف المستلم (الموظف أو المبرمج)
  // تظهر علامتا الصح الزرقاوان بعد مشاهدة أو قراءة الرسالة من الموظف المعني
  const isMessageReadByRecipient = (msg: any): boolean => {
    // 1. إذا كانت الرسالة معلّمة صراحة كـ read: true أو تم تسجيل وقت قراءتها
    if (msg.read === true || Boolean(msg.readAt)) return true;

    const thread = currentActiveThread;
    if (!thread) return false;

    const msgTime = parseMsgTimestamp(msg.createdAt);

    // حالة 1: المرسل موظف -> المستلم هو المبرمج
    if (msg.senderRole === 'employee' || (!isProgrammer && msg.senderId === user?.uid)) {
      if (msg.read === true || Boolean(msg.readAt)) return true;

      const progLastRead = parseMsgTimestamp(thread.programmerLastReadAt);
      if (progLastRead > 0 && msgTime > 0 && (progLastRead >= msgTime - 15000)) return true;

      const hasNewerReplyFromProg = messages.some(
        m => (m.senderRole === 'programmer' || m.senderRole === 'assistant') && parseMsgTimestamp(m.createdAt) > msgTime
      );
      if (hasNewerReplyFromProg) return true;

      const unreadProg = Number(thread.unreadByProgrammer) || 0;
      if (unreadProg === 0 && thread.programmerLastReadAt) {
        return true;
      }
      return false;
    }

    // حالة 2: المرسل مبرمج -> المستلم هو الموظف
    if (msg.senderRole === 'programmer' || (isProgrammer && msg.senderId === user?.uid)) {
      if (msg.read === true || Boolean(msg.readAt)) return true;

      // فحص وقت قراءة الموظف المسجل (مع سماحية 15 ثانية لتوافق التوقيت)
      const empLastRead = parseMsgTimestamp(thread.employeeLastReadAt);
      if (empLastRead > 0 && msgTime > 0 && (empLastRead >= msgTime - 15000)) return true;

      // إذا كان للموظف رد لاحق بعد هذه الرسالة، فمن المؤكد أنه شاهدها وقرأها
      const hasNewerReplyFromEmp = messages.some(
        m => (m.senderRole === 'employee' || (!m.senderRole && m.senderId !== user?.uid)) && 
             parseMsgTimestamp(m.createdAt) > msgTime
      );
      if (hasNewerReplyFromEmp) return true;

      // إذا كان عداد الرسائل غير المقروءة 0 (أي لا توجد أي رسائل معلقة لدى الموظف)
      const unreadEmp = Number(thread.unreadByEmployee) || 0;
      const threadTime = parseMsgTimestamp(thread.updatedAt || thread.lastMessageAt);
      if (unreadEmp === 0 && (thread.employeeLastReadAt || thread.status === 'in_progress' || thread.status === 'resolved' || (threadTime > 0 && msgTime > 0 && threadTime >= msgTime))) {
        return true;
      }
      return false;
    }

    return false;
  };

  return (
    <>
      {/* الإشعار المسرحي الأنيق لظهور الرسائل في النظام (الموبايل، التابلت، الحاسوب) */}
      {stageNotification && (
        <div
          key={stageNotification.key}
          role="alert"
          dir="rtl"
          className="fixed z-[999999] top-[max(0.75rem,env(safe-area-inset-top))] inset-x-3 sm:inset-x-auto sm:left-5 sm:w-[24rem] animate-in slide-in-from-top-4 fade-in duration-300 no-print"
          onMouseEnter={() => { if (stageTimerRef.current) clearTimeout(stageTimerRef.current); }}
          onMouseLeave={() => { stageTimerRef.current = setTimeout(() => setStageNotification(null), 3000); }}
        >
          {/* بطاقة بنمط الواتساب: شريط علوي أخضر، صورة المرسل، الاسم والجهة، نص الرسالة، وأزرار الرد */}
          <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#111b21] shadow-2xl ring-1 ring-black/10 dark:ring-white/10">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-[#008069] text-white">
              <MessageSquareCode className="w-4 h-4" aria-hidden />
              <span className="text-[12px] font-black flex-1">
                {(stageNotification.count || 1) > 1 ? `${stageNotification.count} رسائل جديدة` : 'رسالة جديدة'} • دردشة النظام
              </span>
              <span className="text-[11px] font-bold opacity-90 tabular-nums">{stageNotification.time}</span>
              <button type="button" onClick={() => setStageNotification(null)} aria-label="إغلاق الإشعار" className="h-7 w-7 -ml-1 rounded-full flex items-center justify-center hover:bg-white/15">
                <X className="w-4 h-4" aria-hidden />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (isProgrammer) setSelectedEmployeeId(stageNotification.threadId);
                setIsOpen(true);
                setIsMinimized(false);
                setStageNotification(null);
              }}
              className="w-full flex items-start gap-3 px-3 py-3 text-right hover:bg-slate-50 dark:hover:bg-white/5"
            >
              <span className="w-11 h-11 shrink-0 rounded-full bg-[#25d366] text-white flex items-center justify-center text-base font-black" aria-hidden>
                {((stageNotification.senderName.match(/[\u0600-\u06FFA-Za-z]/) || ['•'])[0])}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-black text-slate-900 dark:text-[#e9edef] truncate">{stageNotification.senderName}</span>
                {stageNotification.senderWorkplace && (
                  <span className="block text-[12px] font-bold text-[#008069] dark:text-[#25d366] truncate">{stageNotification.senderWorkplace}</span>
                )}
                <span className="block mt-1 text-[14px] leading-snug text-slate-700 dark:text-[#d1d7db] line-clamp-2">{stageNotification.text}</span>
              </span>
            </button>

            <div className="flex border-t border-slate-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => {
                  if (isProgrammer) setSelectedEmployeeId(stageNotification.threadId);
                  setIsOpen(true);
                  setIsMinimized(false);
                  setStageNotification(null);
                  setTimeout(() => { try { (document.querySelector('[data-chat-input]') as HTMLElement | null)?.focus(); } catch { /* */ } }, 250);
                }}
                className="flex-1 h-11 text-[14px] font-black text-[#008069] dark:text-[#25d366] hover:bg-slate-50 dark:hover:bg-white/5"
              >
                رد
              </button>
              <span className="w-px bg-slate-200 dark:bg-white/10" aria-hidden />
              <button type="button" onClick={() => setStageNotification(null)} className="flex-1 h-11 text-[14px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5">
                تجاهل
              </button>
            </div>
            {/* شريط العدّ التنازلي حتى الاختفاء التلقائي */}
            <span aria-hidden className="absolute bottom-0 right-0 h-[3px] bg-[#25d366]" style={{ animation: 'opdc-toast-countdown 7s linear forwards' }} />
          </div>
        </div>
      )}

      {/* الشعار الترحيبي والتوجيهي: يظهر فقط عند تسجيل الدخول وللموظفين فقط لمرة واحدة */}
      {showWelcomeBanner && !isOpen && !embedded && !isProgrammer && (
        <div className="fixed bottom-24 left-5 z-[85] max-w-sm sm:max-w-md bg-gradient-to-tr from-slate-950 via-[#112119] to-[#0b1a12] border-2 border-emerald-500/50 rounded-3xl p-4 shadow-[0_20px_50px_rgba(16,185,129,0.35)] animate-in slide-in-from-bottom-5 fade-in duration-500 text-slate-100 no-print" dir="rtl">
          <div className="flex items-start gap-3">
            <div className="relative flex-shrink-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-600 flex items-center justify-center text-white shadow-lg shadow-emerald-500/30">
                <MessageSquareCode className="w-6 h-6 animate-pulse" />
              </div>
              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-slate-950 animate-ping" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-black text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <span>هل لديك مشاكل أو سؤال عن النظام؟</span>
                </h4>
                <button
                  onClick={handleDismissWelcomeBanner}
                  className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition-all"
                  title="إغلاق الشعار"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-300 font-medium mt-1 leading-relaxed">
                يرجى طرح السؤال وسيقوم فريق الدعم الفني بالرد المباشر عليك لمعالجة أي خلل أو استفسار.
              </p>

              <div className="flex items-center gap-2 mt-3">
                <button
                  onClick={handleOpenFromWelcome}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-black text-xs shadow-md shadow-emerald-500/20 transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer"
                >
                  <MessageSquareCode className="w-3.5 h-3.5 text-slate-950" />
                  <span>طرح السؤال الآن</span>
                </button>
                <button
                  onClick={handleDismissWelcomeBanner}
                  className="px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-all cursor-pointer"
                >
                  لاحقاً
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* زر المحادثة العائم في أسفل الشاشة */}
      {!isOpen && !embedded && (
        <div className="fixed top-[45%] lg:top-auto lg:bottom-6 left-[max(0.25rem,env(safe-area-inset-left,0px))] lg:left-6 z-[80] no-print print:hidden">
          <div key={`dev-chat-badge-${pulseKey}`} className="relative">
            {/* حلقات النبض والرادار المشعة تظهر فقط خلال النبضات الثلاث وتختفي تماماً بعدها */}
            {isDevBadgePulsing && (
              <>
                <span className="absolute -inset-1 sm:-inset-1.5 rounded-full bg-emerald-500/35 animate-ping-3 pointer-events-none duration-1000" />
                <span className="absolute -inset-2 rounded-full bg-emerald-400/20 blur-sm animate-pulse pointer-events-none" />
              </>
            )}

            <button
              onClick={() => {
                setIsOpen(true);
                setShowWelcomeBanner(false);
                playWhatsAppTone('pop');
              }}
              className={`relative group flex items-center gap-2 p-2 lg:px-4 lg:py-3 rounded-full bg-gradient-to-r from-emerald-600 via-[#00a884] to-teal-700 text-white shadow-lg shadow-emerald-950/40 hover:shadow-emerald-500/50 hover:scale-105 active:scale-95 transition-all duration-300 border-2 border-emerald-300/60 backdrop-blur-sm cursor-pointer ${
                isDevBadgePulsing ? 'animate-support-pulse-3' : ''
              }`}
              title={isProgrammer ? 'لوحة المبرمج حيدر رحمن للرد على الموظفين' : 'مراسلة الدعم • حيدر رحمن'}
            >
              <div className="relative flex items-center justify-center shrink-0">
                <div className="p-1 rounded-full bg-white/10 group-hover:bg-white/20 transition-colors">
                  {isProgrammer ? (
                    <Wrench className={`w-5 h-5 text-white ${isDevBadgePulsing ? 'animate-pulse' : ''}`} />
                  ) : (
                    <MessageSquareCode className="w-5 h-5 text-white" />
                  )}
                </div>
                {unreadCount > 0 && (
                  <span className="absolute -top-2 -right-2 min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center border-2 border-slate-900 shadow-md animate-bounce">
                    {unreadCount}
                  </span>
                )}
              </div>

              <div className="hidden lg:flex flex-col text-right leading-none">
                <span className="text-[12px] sm:text-[13px] font-black tracking-wide whitespace-nowrap drop-shadow-sm flex items-center gap-1.5">
                  <span>{isProgrammer ? '👨‍💻 لوحة المبرمج' : '💬 مراسلة الدعم'}</span>
                </span>
                <span className="text-[9px] sm:text-[10px] text-emerald-100/90 font-medium mt-0.5 whitespace-nowrap">
                  {isProgrammer ? 'استفسارات الموظفين' : 'المبرمج متاح 🟢'}
                </span>
              </div>

              {/* نقطة الاتصال الحية: تنبض خلال النبضات الـ 3 ثم تستقر كنقطة خضراء أنيقة وثابتة */}
              <span className="relative hidden lg:flex h-2.5 w-2.5 shrink-0 mr-1">
                {isDevBadgePulsing && (
                  <span className="animate-ping-3 absolute inline-flex h-full w-full rounded-full bg-emerald-200 opacity-75"></span>
                )}
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-300 shadow-[0_0_8px_#6ee7b7]"></span>
              </span>
            </button>
          </div>
        </div>
      )}

      {/* نافذة المحادثة بنمط الواتساب */}
      {(isOpen || embedded) && (
        <div 
          className={
            embedded 
              ? 'w-full h-full min-h-[640px] bg-[#0b1a12] rounded-3xl border border-slate-800 shadow-2xl flex flex-col overflow-hidden text-slate-100'
              : `fixed z-[90] transition-all duration-300 no-print print:hidden text-slate-100 ${
                  isMinimized 
                    ? 'bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] landscape:bottom-4 lg:bottom-5 left-[max(0.75rem,env(safe-area-inset-left,0px))] sm:left-5 w-[min(17rem,calc(100dvw-1.5rem))] sm:w-80 h-14 bg-[#112119] border border-emerald-500/40 rounded-2xl shadow-2xl overflow-hidden' 
                    : 'inset-0 sm:inset-auto sm:bottom-6 sm:left-6 max-lg:landscape:inset-0 w-full sm:w-[600px] md:w-[780px] lg:w-[940px] max-lg:landscape:w-full h-[100dvh] sm:h-[700px] max-lg:landscape:h-[100dvh] max-h-[100dvh] sm:max-h-[90dvh] max-lg:landscape:max-h-[100dvh] bg-[#0b1a12] sm:rounded-3xl max-lg:landscape:rounded-none border border-slate-800 sm:shadow-[0_25px_60px_rgba(0,0,0,0.8)] flex flex-col overflow-hidden'
                }`
          }
          dir="rtl"
        >
          {/* شريط العنوان العلوي بنمط الواتساب */}
          <div className="flex items-center justify-between px-3 sm:px-4 pt-[max(0.625rem,env(safe-area-inset-top,0px))] pb-2.5 sm:py-3 pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] bg-[#112119] border-b border-slate-800 flex-shrink-0">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              {/* صورة الحساب / الأفاتار */}
              <div className="relative flex-shrink-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-tr from-[#00a884] to-[#128c7e] flex items-center justify-center text-white shadow-md font-black text-xs sm:text-sm">
                  {isProgrammer ? 'ح.ر' : (profile?.name ? profile.name.slice(0, 2) : 'ح.ر')}
                </div>
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-emerald-500 border-2 border-[#112119]" title="متصل الآن" />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <h3 className="text-xs sm:text-sm font-black text-white truncate max-w-[150px] sm:max-w-none">
                    {isProgrammer 
                      ? '👨‍💻 لوحة حيدر رحمن (محادثات الموظفين)' 
                      : '💬 الدعم الفني'}
                  </h3>
                  <span className="hidden sm:inline-flex text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 items-center gap-1 flex-shrink-0">
                    <ShieldCheck className="w-3 h-3 text-emerald-400" />
                    {isProgrammer ? 'المطور ومدير النظام' : 'محادثة الدعم'}
                  </span>
                </div>
                <p className="text-[10px] sm:text-[11px] text-emerald-400/90 font-medium flex items-center gap-1.5 mt-0.5 truncate max-w-[180px] sm:max-w-none">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" />
                  <span className="truncate">
                    {isProgrammer 
                      ? `استعراض محادثات الموظفين والرد الفوري عليهم (${allThreads.length} محادثة)`
                      : 'متصل الآن • فريق الدعم الفني'}
                  </span>
                </p>
              </div>
            </div>

            {/* أزرار التحكم العلوية */}
            <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
              {/* زر كتم / تفعيل الصوت */}
              <button
                type="button"
                onClick={toggleSound}
                className={`p-2 rounded-xl transition-all ${
                  isSoundMuted ? 'text-slate-500 hover:text-slate-300 bg-slate-800/40' : 'text-emerald-400 hover:bg-emerald-500/20 bg-emerald-500/10'
                }`}
                title={isSoundMuted ? 'تفعيل أصوات الواتساب' : 'كتم أصوات الواتساب'}
              >
                {isSoundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              {!embedded && (
                <>
                  <button
                    onClick={() => setIsMinimized(!isMinimized)}
                    className="p-2 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-all"
                    title={isMinimized ? 'تكبير' : 'تصغير'}
                  >
                    {isMinimized ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
                  </button>
                  <button
                    onClick={() => setIsOpen(false)}
                    className="p-2 rounded-xl hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-all"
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
              {/* شريط جانبي لحيدر رحمن لاختيار الموظف والرد عليه (يظهر فقط لحيدر رحمن) */}
              {isProgrammer && (
                <div className={`w-full md:w-80 border-l border-slate-800 bg-[#112119] flex flex-col flex-shrink-0 ${
                  selectedEmployeeId ? 'hidden md:flex' : 'flex'
                }`}>
                  {/* ترويسة إرشادية */}
                  <div className="p-3 bg-[#0c1712] border-b border-slate-800 text-xs">
                    <div className="flex items-center gap-1.5 text-emerald-400 font-black mb-1">
                      <Wrench className="w-3.5 h-3.5" />
                      <span>صندوق محادثات الموظفين الخاصة</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      اختر الموظف من القائمة للرد عليه بشكل خاص عبر واجهة الواتساب.
                    </p>
                  </div>

                  {/* زر بدء محادثة جديدة مع أي موظف من موظفي القسم */}
                  <div className="p-2.5 bg-[#0c1712] border-b border-slate-800">
                    <button
                      type="button"
                      onClick={() => setShowNewChatModal(true)}
                      className="w-full py-2.5 px-3 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-95 transition-all cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4 text-slate-950" />
                      <span>بدء محادثة مع موظف ({allSystemStaff.length})</span>
                    </button>
                  </div>

                  {/* تصفية وبحث في الموظفين */}
                  <div className="p-3 border-b border-slate-800 space-y-2">
                    <div className="relative">
                      <input
                        type="text"
                        value={searchEmployeeQuery}
                        onChange={(e) => setSearchEmployeeQuery(e.target.value)}
                        placeholder="بحث بالاسم أو الشعبة..."
                        className="w-full h-8 rounded-xl bg-[#20332a] border border-slate-700/60 text-xs pr-8 pl-2 text-white placeholder-slate-400 outline-none focus:border-emerald-500"
                      />
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" />
                    </div>

                    <div className="flex gap-1 overflow-x-auto pb-1 text-[10px] font-bold">
                      {[
                        { id: 'all', label: 'الكل' },
                        { id: 'unread', label: 'جديدة' },
                        { id: 'open', label: 'مفتوحة' },
                        { id: 'in_progress', label: 'قيد التعديل' },
                        { id: 'resolved', label: 'مكتملة' },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          onClick={() => setStatusFilter(tab.id)}
                          className={`px-2 py-0.5 rounded-lg whitespace-nowrap transition-all ${
                            statusFilter === tab.id
                              ? 'bg-emerald-500 text-slate-950 font-black'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* قائمة الموظفين */}
                  <div style={{ overflowAnchor: 'none' }} className="flex-1 overflow-y-auto divide-y divide-slate-800/60">
                    {filteredThreads.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500 font-bold">
                        لا توجد محادثات موظفين مطابقة
                      </div>
                    ) : (
                      filteredThreads.map((thread) => {
                        const isSelected = selectedEmployeeId === thread.id;
                        const unread = Number(thread.unreadByProgrammer) || 0;
                        const statusObj = STATUS_MAP[thread.status || 'open'] || STATUS_MAP.open;
                        const empDetails = resolveEmployeeInfo(thread);

                        return (
                          <div
                            key={thread.id}
                            onClick={() => handleSelectThread(thread.id)}
                            className={`w-full p-3 text-right flex flex-col gap-1 transition-all hover:bg-[#20332a]/70 cursor-pointer group relative ${
                              isSelected ? 'bg-[#2a4236] border-r-4 border-emerald-500' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-black text-white truncate max-w-[140px]">
                                {empDetails.name}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {unread > 0 && !isSelected && (
                                  <span className="px-1.5 py-0.2 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black animate-pulse">
                                    {unread} جديد
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setThreadToDelete(thread);
                                  }}
                                  className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/20 transition-all opacity-80 group-hover:opacity-100"
                                  title="حذف المحادثة نهائياً"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <span className="text-[10px] text-emerald-400 font-bold truncate flex items-center gap-1">
                              <Building className="w-3 h-3 flex-shrink-0" />
                              <span>{empDetails.workplace}</span>
                            </span>
                            <div className="flex items-center justify-between mt-1 text-[10px]">
                              <span className={`px-1.5 py-0.5 rounded border ${isSelected || thread.status !== 'open' ? 'text-amber-400 bg-amber-500/15 border-amber-500/30' : statusObj.color} text-[9px] font-bold`}>
                                {isSelected || thread.status !== 'open' ? (thread.status === 'resolved' ? 'منجز' : 'قيد المتابعة') : 'جديد'}
                              </span>
                              <span className="text-slate-400 truncate max-w-[130px]">
                                {thread.lastMessage || 'بدء المحادثة'}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* قسم المحادثة الرئيسي بنمط الواتساب */}
              {isProgrammer && !selectedEmployeeId ? (
                <div className="hidden md:flex flex-1 flex-col items-center justify-center p-8 bg-[#0b1a12] text-center">
                  <div className="w-20 h-20 rounded-3xl bg-[#112119] border border-slate-800 flex items-center justify-center text-emerald-400 mb-4 shadow-2xl">
                    <MessageSquareCode className="w-10 h-10" />
                  </div>
                  <h3 className="text-base font-black text-white mb-2">
                    لوحة حيدر رحمن لمحادثات الموظفين
                  </h3>
                  <p className="text-xs text-slate-400 max-w-sm leading-relaxed mb-4">
                    اختر موظفاً من القائمة الجانبية لعرض محادثته، الإجابة على استفساراته، وتقديم الدعم الفني الفوري.
                  </p>
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#182920] border border-slate-800 text-[11px] text-emerald-400 font-bold">
                    <span>💡 المحادثات مشفرة ومباشرة مع الموظفين</span>
                  </div>
                </div>
              ) : (
                (() => {
                  const activeEmpDetails = resolveEmployeeInfo(currentActiveThread, profile || user);

                  return (
                    <div className="w-full md:flex-1 flex flex-col overflow-hidden bg-[#0b1a12] relative">
                      {/* شريط تفاصيل الموظف ومكان عمله والموقف ودليل المساعدة */}
                      <div className="px-3 sm:px-4 py-2 sm:py-2.5 bg-[#112119] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs flex-shrink-0 shadow-sm">
                        {/* بيانات الموظف ومكان العمل وموقعه الوظيفي */}
                        <div className="flex items-center gap-2 sm:gap-3 overflow-hidden min-w-0 flex-1">
                          {/* زر العودة لقائمة الموظفين في الموبايل */}
                          {isProgrammer && (
                            <button
                              type="button"
                              onClick={() => setSelectedEmployeeId(null)}
                              className="md:hidden p-2 rounded-xl bg-[#20332a] text-emerald-400 hover:bg-[#2a4236] transition flex items-center justify-center flex-shrink-0"
                              title="الرجوع لقائمة الموظفين"
                            >
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          )}
                          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-600 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center flex-shrink-0 shadow-md">
                            {activeEmpDetails.name.substring(0, 2)}
                          </div>
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                              <span className="font-black text-white text-xs sm:text-sm truncate max-w-[130px] sm:max-w-none">
                                {isProgrammer ? activeEmpDetails.name : 'محادثة الدعم الفني'}
                              </span>
                              {isProgrammer && activeEmpDetails.position && (
                                <span className="hidden sm:inline-block text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold">
                                  {activeEmpDetails.position}
                                </span>
                              )}
                              <span className="text-[10px] px-1.5 sm:px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700">
                                {isProgrammer ? (activeEmpDetails.title || activeEmpDetails.role) : 'الدعم الفني 🎧'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] text-slate-300 mt-0.5 truncate">
                              <Building className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                              <span className="font-bold text-emerald-300/90 truncate max-w-[150px] sm:max-w-none">
                                {isProgrammer ? activeEmpDetails.workplace : 'قسم التنسيق والمتابعة المركزي'}
                              </span>
                              {(currentActiveThread?.activeIssueTitle || attachedPageTitle) && (
                                <>
                                  <span className="text-slate-600">|</span>
                                  <span className="text-slate-400 truncate max-w-[110px] sm:max-w-[220px]" title={currentActiveThread?.activeIssueTitle || attachedPageTitle}>
                                    📍 {currentActiveThread?.activeIssueTitle || attachedPageTitle}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* إجراءات سريعة: دليل المساعدة التفاعلي، فتح الموقف، وتحديث الحالة */}
                        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => setShowGuideChips(prev => !prev)}
                            className={`flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-[11px] font-black px-2 sm:px-3 py-1.5 rounded-xl border transition-all shadow-sm cursor-pointer ${
                              showGuideChips 
                                ? 'bg-emerald-500 text-slate-950 border-emerald-400' 
                                : 'bg-[#182920] text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/15'
                            }`}
                            title="استعراض دليل المساعدة التفاعلي بالنظام"
                          >
                            <Bot className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">دليل المساعدة الذكي</span>
                            <span className="sm:hidden">الدليل</span>
                          </button>

                          {(currentActiveThread?.activeIssueUrl || attachedPageUrl) && (
                            <a
                              href={currentActiveThread?.activeIssueUrl || attachedPageUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center gap-1 text-[10px] sm:text-[11px] font-black text-emerald-400 hover:text-emerald-300 hover:underline bg-[#20332a] px-2 sm:px-2.5 py-1.5 rounded-xl border border-slate-700 shadow-sm"
                              title="الانتقال إلى الموقف لتشخيص المشكلة"
                            >
                              <span>الموقف</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}

                          {isProgrammer && currentActiveThread && (
                            <>
                              <select
                                value={currentActiveThread.status || 'open'}
                                onChange={(e) => handleUpdateStatus(e.target.value)}
                                className="h-8 text-[10px] sm:text-[11px] font-bold rounded-xl bg-[#20332a] border border-slate-700 text-slate-200 px-1.5 sm:px-2 outline-none focus:border-emerald-500 max-w-[110px] sm:max-w-none"
                                title="تحديث حالة البلاغ"
                              >
                                <option value="open">جديد</option>
                                <option value="in_progress">قيد المعالجة</option>
                                <option value="resolved">تم الحل ✓</option>
                                <option value="waiting_employee">بانتظار الموظف</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => setThreadToDelete(currentActiveThread)}
                                className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 transition-all flex items-center gap-1 text-[10px] sm:text-[11px] font-bold cursor-pointer"
                                title="حذف هذه المحادثة نهائياً من قاعدة البيانات"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">حذف</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                    {/* شريط أزرار مواضيع دليل المساعدة التفاعلي (قابل للطي) */}
                    {showGuideChips && (
                      <div className="px-4 py-2 bg-[#0c1d14] border-b border-emerald-500/25 flex items-center gap-2 overflow-x-auto custom-scrollbar flex-shrink-0 animate-in slide-in-from-top-2">
                        <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-emerald-400" />
                          اختر موضوع المساعدة:
                        </span>
                        {SYSTEM_GUIDE_TOPICS.map(topic => (
                          <button
                            key={topic.id}
                            type="button"
                            onClick={() => handleTriggerGuideTopic(topic.id)}
                            className="text-[11px] font-bold px-3 py-1 rounded-lg bg-[#182920] hover:bg-emerald-500/20 text-slate-200 hover:text-emerald-300 border border-slate-700 hover:border-emerald-500/40 whitespace-nowrap transition-all shadow-sm flex items-center gap-1 flex-shrink-0 cursor-pointer"
                            title={topic.description}
                          >
                            <span>{topic.label}</span>
                          </button>
                        ))}
                      </div>
                    )}

                {/* منطقة رسائل المحادثة (خلفية الواتساب المظلمة مع الفقاعات) */}
                <div 
                  ref={chatContainerRef}
                  onScroll={handleChatScroll}
                  className="flex-1 overflow-y-auto p-4 space-y-3 cursor-pointer sm:cursor-default relative custom-scrollbar"
                  onClick={() => {
                    if (!isProgrammer) {
                      markMessagesAsReadByEmployee();
                    }
                  }}
                  style={{
                    overflowAnchor: 'none',
                    backgroundImage: `radial-gradient(circle at 50% 50%, rgba(18, 140, 126, 0.04) 0%, transparent 60%)`
                  }}
                >
                  {/* رسالة ترحيبية وتوضيحية */}
                  <div className="text-center my-2">
                    <span className="inline-block px-3 py-1 rounded-full bg-[#182920] border border-slate-800 text-[11px] text-slate-400 font-medium shadow-sm">
                      {isProgrammer ? '🔒 المحادثة مشفرة وخاصة ومباشرة مع الموظف' : '🔒 المحادثة مشفرة وخاصة ومباشرة مع فريق الدعم الفني'}
                    </span>
                  </div>

                  {/* قائمة الرسائل مع عزل وتصفية قطعية لمنع أي اختلاط بين الموظفين */}
                  {(isProgrammer ? messages.filter(msg => isMessageForThread(msg, currentTargetThreadId, activeEmpDetails.name)) : messages).length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
                      <div className="w-16 h-16 rounded-3xl bg-[#112119] border border-slate-800 flex items-center justify-center text-emerald-400 mb-3 shadow-xl">
                        <MessageSquareCode className="w-8 h-8" />
                      </div>
                      <h4 className="text-sm font-black text-white mb-1">
                        {isProgrammer ? 'لا توجد رسائل سابقة مع هذا الموظف' : 'مرحباً بك في محادثة الدعم الفني'}
                      </h4>
                      <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
                        {isProgrammer 
                          ? 'يمكنك كتابة رد مباشر أو إرسال توجيه فني للموظف هنا.'
                          : 'يمكنك إرسال أي استفسار، إرفاق لقطة شاشة، تسجيل صوتي، أو اختيار الرموز مثل الواتساب وسيتولى فريق الدعم الفني والمساعد الذكي حلها فوراً.'}
                      </p>
                    </div>
                  ) : (
                    (isProgrammer ? messages.filter(msg => isMessageForThread(msg, currentTargetThreadId, activeEmpDetails.name)) : messages).map((msg, index, arr) => {
                      const msgTs = parseMsgTimestamp(msg.createdAt);
                      const prevTs = index > 0 ? parseMsgTimestamp(arr[index - 1]?.createdAt) : 0;
                      const showDay = Boolean(msgTs) && (index === 0 || new Date(msgTs).toDateString() !== new Date(prevTs).toDateString());
                      const daySeparator = showDay ? (
                        <div className="flex justify-center my-3" role="separator" aria-label={formatMsgDay(msgTs)}>
                          <span className="px-3 py-1 rounded-full bg-black/40 text-sm font-bold text-slate-100">{formatMsgDay(msgTs)}</span>
                        </div>
                      ) : null;
                      const isMe = msg.senderId === user?.uid || (isProgrammer && msg.senderRole === 'programmer');
                      const isAi = msg.senderRole === 'assistant' || msg.senderId === 'ai_assistant';
                      const isSystem = msg.senderRole === 'system';

                      if (isSystem) {
                        return (
                          <React.Fragment key={msg.id || index}>{daySeparator}
                          <div className="flex justify-center my-2">
                            <div className="px-3 py-1.5 rounded-xl bg-[#182920] border border-slate-800 text-[11px] text-emerald-400 font-bold text-center max-w-md">
                              {msg.text}
                            </div>
                          </div>
                          </React.Fragment>
                        );
                      }

                      const currentMsgId = msg.id || `msg_idx_${index}`;
                      return (
                        <React.Fragment key={currentMsgId}>{daySeparator}
                        <div
                          className={`group relative flex flex-col ${isMe ? 'items-end' : 'items-start'} my-1.5`}
                          onMouseEnter={() => handleMessageMouseEnter(currentMsgId)}
                          onMouseLeave={() => handleMessageMouseLeave(currentMsgId)}
                        >
                          {/* اسم المرسل إن لم يكن المرسل أنا */}
                          {!isMe && (
                            <span className="text-[10px] font-black text-emerald-400 mb-1 px-1">
                              {isAi ? '🤖 المساعد الذكي الفوري' : (isProgrammer ? msg.senderName || 'الموظف' : 'الدعم الفني')}
                            </span>
                          )}

                          {/* حاوية الفقاعة وزر التفاعل السريع */}
                          <div className={`relative flex items-center gap-1.5 ${isMe ? 'flex-row-reverse' : 'flex-row'} max-w-[90%] sm:max-w-[75%]`}>
                            {/* فقاعة الرسالة بنمط الواتساب */}
                            <div
                              onClick={() => {
                                if (!isProgrammer) {
                                  markMessagesAsReadByEmployee();
                                }
                              }}
                              className={`relative p-3 rounded-2xl shadow-md transition-all ${
                                isMe 
                                  ? 'bg-[#005c4b] text-white rounded-tl-sm' 
                                  : isAi
                                    ? 'bg-[#182920] border border-cyan-500/30 text-slate-100 rounded-tr-sm'
                                    : 'bg-[#20332a] text-slate-100 rounded-tr-sm'
                              }`}
                            >
                              {/* سياق الصفحة أو نوع البلاغ إن وجد */}
                              {msg.pageContext && !isMe && (
                                <div className="mb-2 p-1.5 rounded-lg bg-black/25 text-[10px] flex items-center justify-between gap-1 text-slate-300">
                                  <span className="truncate">📍 {msg.pageContext.title}</span>
                                </div>
                              )}

                              {/* نص الرسالة */}
                              {msg.text && (
                                <p className="text-base font-medium leading-relaxed whitespace-pre-wrap select-text break-words">
                                  {msg.text}
                                </p>
                              )}

                              {/* مرفق صورة مع صلاحية 5 أيام وحذف تلقائي */}
                              {msg.attachment && msg.attachment.type === 'image' && (
                                isAttachmentExpired(msg.attachment, msg.createdAt) || !msg.attachment.url ? (
                                  <div className="mt-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-center gap-2 text-xs">
                                    <Clock className="w-4 h-4 flex-shrink-0 text-amber-400" />
                                    <span className="leading-tight">
                                      🗑️ تم حذف الصورة المرفقة تلقائياً بعد مرور 5 أيام للحفاظ على حجم البيانات.
                                    </span>
                                  </div>
                                ) : (
                                  <div className="mt-2 relative rounded-xl overflow-hidden border border-black/20 group">
                                    <img
                                      src={msg.attachment.url}
                                      alt="مرفق"
                                      onClick={() => setPreviewZoomImage(msg.attachment.url)}
                                      className="max-h-60 rounded-xl cursor-pointer hover:opacity-90 transition object-cover"
                                    />
                                    <div className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-md text-[10px] text-emerald-300 flex items-center gap-1 font-mono">
                                      <Clock className="w-3 h-3 text-emerald-400" />
                                      <span>صلاحية 5 أيام</span>
                                    </div>
                                  </div>
                                )
                              )}

                              {/* مرفق صوتي (تسجيل صوتي) */}
                              {msg.attachment && msg.attachment.type === 'audio' && (
                                isAttachmentExpired(msg.attachment, msg.createdAt) || !msg.attachment.url ? (
                                  <div className="mt-2 p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-center gap-2 text-xs">
                                    <Clock className="w-4 h-4 flex-shrink-0 text-amber-400" />
                                    <span className="leading-tight">
                                      🗑️ تم حذف التسجيل الصوتي تلقائياً بعد مرور 5 أيام للحفاظ على حجم البيانات.
                                    </span>
                                  </div>
                                ) : (
                                  <div className="mt-2">
                                    <WhatsAppAudioPlayer audioUrl={msg.attachment.url} />
                                  </div>
                                )
                              )}

                              {/* مرفق ملف أو إكسل أو وورد مع صلاحية 5 أيام */}
                              {msg.attachment && msg.attachment.type === 'file' && (
                                isAttachmentExpired(msg.attachment, msg.createdAt) || !msg.attachment.url ? (
                                  <div className="mt-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-center gap-2 text-xs">
                                    <Clock className="w-4 h-4 flex-shrink-0 text-amber-400" />
                                    <span className="leading-tight">
                                      🗑️ تم حذف الملف المرفق ({msg.attachment.name || 'ملف'}) تلقائياً بعد مرور 5 أيام للحفاظ على حجم البيانات.
                                    </span>
                                  </div>
                                ) : (
                                  <div className="mt-2 p-2 rounded-xl bg-black/30 border border-white/10 flex items-center justify-between gap-3 text-xs">
                                    <div className="flex items-center gap-2 truncate">
                                      <FileSpreadsheet className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                                      <span className="truncate font-bold">{msg.attachment.name || 'ملف مرفق'}</span>
                                      <span className="text-[10px] text-emerald-400/80 font-mono flex items-center gap-0.5">
                                        <Clock className="w-2.5 h-2.5" />
                                        (صلاحية 5 أيام)
                                      </span>
                                    </div>
                                    <a
                                      href={msg.attachment.url}
                                      download={msg.attachment.name || 'file'}
                                      className="p-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black cursor-pointer shadow-sm"
                                      title="تحميل الملف"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                    </a>
                                  </div>
                                )
                              )}

                              {/* تفاعلات الرسالة (Reactions) بنمط الواتساب */}
                              {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                                <div className="flex gap-1 mt-1.5 pt-1 border-t border-white/10 flex-wrap">
                                  {Object.entries(msg.reactions).map(([emoji, count]: any) => (
                                    <span key={emoji} className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-black/40 text-[11px] border border-white/10 shadow-sm">
                                      <span>{emoji}</span>
                                      {count > 1 && <span className="text-[9px] font-bold text-slate-300">{count}</span>}
                                    </span>
                                  ))}
                                </div>
                              )}

                              {/* وقت الرسالة وصحين القراءة ✓✓ */}
                              <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-300/80 font-mono" dir="ltr">
                                {msg.isEdited && (
                                  <span className="text-[9px] text-emerald-400 font-sans font-bold">
                                    (معدلة)
                                  </span>
                                )}
                                <time dateTime={msgTs ? new Date(msgTs).toISOString() : undefined} title={msgTs ? `${formatMsgDay(msgTs)} ${formatMsgClock(msg.createdAt)}` : undefined} className="text-xs text-slate-200 font-sans">
                                  {formatMsgClock(msg.createdAt)}
                                </time>
                                {isMe && (
                                  isMessageReadByRecipient(msg) ? (
                                    <span 
                                      title="تمت القراءة والمشاهدة من الموظف المعني ✓✓"
                                      className="inline-flex items-center gap-0.5 select-none"
                                    >
                                      <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb] drop-shadow-[0_0_4px_rgba(83,189,235,0.4)]" />
                                    </span>
                                  ) : (
                                    <span 
                                      title={isProgrammer ? "تم الإرسال - في انتظار قراءة الموظف المعني (انقر للتحويل لصحين زرقاء ✓✓)" : "تم الإرسال (في انتظار قراءة المستلم)"}
                                      onClick={isProgrammer ? (e) => {
                                        e.stopPropagation();
                                        handleManualMarkAsRead(msg);
                                      } : undefined}
                                      className={`inline-flex items-center gap-0.5 p-0.5 -m-0.5 select-none ${isProgrammer ? 'cursor-pointer hover:scale-125 transition-transform' : ''}`}
                                    >
                                      <Check className="w-3.5 h-3.5 text-slate-400" />
                                    </span>
                                  )
                                )}
                              </div>
                            </div>

                            {/* زر التفاعل السريع (أيقونة الابتسامة) */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveReactionMsgId(prev => (prev === currentMsgId ? null : currentMsgId));
                              }}
                              className="opacity-0 group-hover:opacity-100 transition-opacity p-1.5 rounded-full bg-[#182920]/90 hover:bg-[#20332a] text-slate-400 hover:text-amber-400 border border-slate-700/60 shadow-md flex-shrink-0 cursor-pointer"
                              title="تفاعل مع هذه الرسالة"
                            >
                              <Smile className="w-3.5 h-3.5" />
                            </button>

                            {/* شريط إضافة تفاعل بالرموز فوق هذه الرسالة بالتحديد */}
                            {activeReactionMsgId === currentMsgId && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className={`absolute -top-9 ${isMe ? 'right-0' : 'left-0'} z-30 flex items-center gap-1 p-1 bg-[#1f342a] border border-slate-700/80 rounded-full shadow-2xl animate-in fade-in zoom-in-95 duration-150 backdrop-blur-md`}
                              >
                                {['👍', '❤️', '👏', '😂', '💡', '🙏'].map(emoji => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleReaction(currentMsgId, emoji);
                                    }}
                                    className="w-7 h-7 rounded-full hover:scale-125 hover:bg-white/10 active:scale-95 transition-all flex items-center justify-center text-sm cursor-pointer"
                                  >
                                    {emoji}
                                  </button>
                                ))}
                                {isMe && msg.text && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleStartEdit(msg);
                                    }}
                                    className="w-7 h-7 rounded-full bg-emerald-500/20 hover:bg-emerald-500 hover:text-slate-950 text-emerald-400 transition flex items-center justify-center text-xs ml-0.5 border border-emerald-500/30 cursor-pointer"
                                    title="تعديل الرسالة"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                        </React.Fragment>
                      );
                    })
                  )}

                  {/* مؤشر جاري كتابة الذكاء الاصطناعي */}
                  {isAiAnswering && (
                    <div className="flex items-center gap-2 p-2 rounded-2xl bg-[#182920] border border-slate-800 text-xs text-cyan-400 w-fit">
                      <Bot className="w-4 h-4 animate-spin text-cyan-400" />
                      <span>المساعد الذكي يقوم بصياغة الحل الفوري...</span>
                    </div>
                  )}

                  {/* زر التمرير السريع لأسفل والعودة لأحدث الرسائل بنمط الواتساب */}
                  {showScrollBottomBtn && (
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          scrollToBottom('smooth');
                        }}
                        className="pointer-events-auto px-4 py-2 rounded-full bg-[#112119]/95 hover:bg-[#20332a] text-emerald-400 border border-emerald-500/40 shadow-2xl transition-all duration-200 hover:scale-105 active:scale-95 flex items-center gap-1.5 text-xs font-bold backdrop-blur-md cursor-pointer"
                        title="النزول إلى أحدث الرسائل"
                      >
                        <ChevronDown className="w-4 h-4 text-emerald-400" />
                        <span>أحدث الرسائل</span>
                      </button>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>

                {/* ردود سريعة لحيدر رحمن */}
                {isProgrammer && programmerQuickReplies.length > 0 && (
                  <div className="px-3 py-1.5 bg-[#112119] border-t border-slate-800 flex items-center gap-1.5 overflow-x-auto flex-shrink-0">
                    <span className="text-[10px] text-slate-400 font-bold whitespace-nowrap">ردود سريعة:</span>
                    {programmerQuickReplies.map((replyText, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleSendMessage(undefined, replyText)}
                        className="px-2.5 py-1 rounded-xl bg-[#20332a] hover:bg-[#2a4236] text-[11px] font-bold text-slate-200 whitespace-nowrap transition border border-slate-700/60"
                        title={replyText}
                      >
                        {replyText.length > 28 ? replyText.slice(0, 28) + '...' : replyText}
                      </button>
                    ))}
                  </div>
                )}

                {/* شريط الرموز السريعة فوق صندوق الكتابة */}
                <div className="px-3 py-1 bg-[#112119] border-t border-slate-800/80 flex items-center gap-1 overflow-x-auto flex-shrink-0">
                  <span className="text-[10px] text-slate-400 font-black whitespace-nowrap ml-1 flex items-center gap-1">
                    <Smile className="w-3 h-3 text-emerald-400" /> رموز:
                  </span>
                  {POPULAR_EMOJIS.map(emoji => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleAddEmoji(emoji)}
                      className="px-1.5 py-0.5 rounded-lg hover:bg-[#20332a] hover:scale-125 transition text-sm flex-shrink-0"
                    >
                      {emoji}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                    className="text-[10px] font-bold text-emerald-400 hover:underline px-2 whitespace-nowrap"
                  >
                    {showEmojiPicker ? 'إغلاق' : 'المزيد...'}
                  </button>
                </div>

                {/* لوحة الرموز التعبيرية الموسعة بنمط الواتساب */}
                {showEmojiPicker && (
                  <div className="p-3 bg-[#112119] border-t border-slate-800 max-h-48 overflow-y-auto grid grid-cols-8 sm:grid-cols-12 gap-1 flex-shrink-0 animate-in slide-in-from-bottom-2 duration-200">
                    {EMOJI_CATEGORIES.flatMap(c => c.emojis).map((emoji, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleAddEmoji(emoji)}
                        className="p-1 rounded-lg hover:bg-[#20332a] text-base hover:scale-125 transition flex items-center justify-center"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}

                {/* معاينة المرفق قبل الإرسال */}
                {attachmentImage && (
                  <div className="px-4 py-2 bg-[#182920] border-t border-slate-800 flex items-center justify-between gap-3 flex-shrink-0">
                    <div className="flex items-center gap-3">
                      {attachmentType === 'image' ? (
                        <img src={attachmentImage} alt="معاينة" className="w-12 h-12 rounded-xl object-cover border border-white/20" />
                      ) : attachmentType === 'audio' ? (
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold">
                          <Mic className="w-5 h-5" />
                        </div>
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold">
                          <FileSpreadsheet className="w-5 h-5" />
                        </div>
                      )}
                      <div>
                        <p className="text-xs font-bold text-white truncate max-w-xs">{attachmentName}</p>
                        <span className="text-[10px] text-emerald-400 font-medium">جاهز للإرسال في المحادثة</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setAttachmentImage(null); setAttachmentName(''); }}
                      className="p-1 rounded-full text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition"
                      title="إلغاء المرفق"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* حالة التسجيل الصوتي المباشر 🔴 */}
                {isRecording && (
                  <div className="px-4 py-3 bg-[#182920] border-t border-slate-800 flex items-center justify-between gap-3 flex-shrink-0 animate-pulse">
                    <div className="flex items-center gap-3">
                      <span className="w-3.5 h-3.5 rounded-full bg-rose-500 animate-ping" />
                      <span className="text-xs font-black text-rose-400">جاري تسجيل الصوت...</span>
                      <span className="text-xs font-mono font-black text-white px-2 py-0.5 rounded-lg bg-black/40">
                        0:{recordingSeconds < 10 ? '0' : ''}{recordingSeconds}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={cancelRecording}
                        className="px-3 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 transition"
                      >
                        إلغاء
                      </button>
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black shadow-md transition flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>إنهاء وإرفاق</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* شريط مؤشر تعديل الرسالة */}
                {editingMessage && (
                  <div className="px-3 sm:px-4 py-2 bg-[#182920] border-t border-emerald-500/40 flex items-center justify-between text-xs text-amber-300">
                    <div className="flex items-center gap-2 truncate">
                      <Edit3 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                      <span className="font-bold text-white">تعديل الرسالة:</span>
                      <span className="truncate text-slate-300 font-medium">«{editingMessage.text}»</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition flex items-center gap-1 text-[11px] font-bold"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>إلغاء</span>
                    </button>
                  </div>
                )}

                {/* صندوق الكتابة والإرسال بنمط الواتساب */}
                {!isRecording && (
                  <form onSubmit={handleSendMessage} className="pt-2 px-2 sm:p-3 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))] bg-[#112119] border-t border-slate-800 flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
                    {/* زر الرموز */}
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                      className="p-1.5 sm:p-2 rounded-full hover:bg-[#20332a] text-slate-400 hover:text-emerald-400 transition flex-shrink-0"
                      title="رموز تعبيرية"
                    >
                      <Smile className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>

                    {/* زر إرفاق صورة */}
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept="image/*"
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="p-1.5 sm:p-2 rounded-full hover:bg-[#20332a] text-slate-400 hover:text-emerald-400 transition flex-shrink-0"
                      title="إرفاق صورة أو لقطة شاشة"
                    >
                      <ImageIcon className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>

                    {/* زر إرفاق ملف / إكسل / وورد / PDF */}
                    <input
                      type="file"
                      ref={docInputRef}
                      onChange={handleFileChange}
                      accept=".xlsx,.xls,.docx,.doc,.pdf,.txt"
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => docInputRef.current?.click()}
                      className="p-1.5 sm:p-2 rounded-full hover:bg-[#20332a] text-slate-400 hover:text-emerald-400 transition flex-shrink-0"
                      title="إرفاق ملف أو مستند إكسل أو وورد"
                    >
                      <Paperclip className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>

                    {/* حقل كتابة الرسالة */}
                    <input
                      type="text"
                      data-chat-input
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      onFocus={() => {
                        if (!isProgrammer) {
                          markMessagesAsReadByEmployee();
                        }
                      }}
                      placeholder={isProgrammer ? 'اكتب رد الدعم...' : 'اكتب رسالتك للدعم الفني...'}
                      className="flex-1 min-w-0 h-10 sm:h-11 px-3 sm:px-4 rounded-2xl bg-[#20332a] border border-transparent text-xs sm:text-sm text-white placeholder-slate-400 outline-none focus:border-emerald-500/50 transition font-medium"
                    />

                    {/* إذا كان الحقل فارغاً بدون مرفقات: زر الميكروفون للتسجيل الصوتي */}
                    {!newMessage.trim() && !attachmentImage ? (
                      <button
                        type="button"
                        onClick={startRecording}
                        className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#20332a] hover:bg-emerald-500 hover:text-slate-950 text-emerald-400 flex items-center justify-center transition shadow-md active:scale-95 flex-shrink-0"
                        title="تسجيل رسالة صوتية (اضغط للتحدث)"
                      >
                        <Mic className="w-4 h-4 sm:w-5 sm:h-5" />
                      </button>
                    ) : (
                      /* زر الإرسال أو حفظ التعديل */
                      <button
                        type="submit"
                        disabled={isSubmitting || (!newMessage.trim() && !attachmentImage)}
                        className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#00a884] hover:bg-[#00c298] text-slate-950 font-black flex items-center justify-center transition shadow-md active:scale-95 disabled:opacity-50 flex-shrink-0"
                        title={editingMessage ? "حفظ تعديل الرسالة" : "إرسال الرسالة"}
                      >
                        {editingMessage ? (
                          <CheckCircle2 className="w-5 h-5" />
                        ) : (
                          <Send className="w-4 h-4 sm:w-5 sm:h-5 ml-0.5" />
                        )}
                      </button>
                    )}
                  </form>
                )}
              </div>
            );
          })()
        )}
        </div>
      )}
    </div>
  )}

      {/* مودال بدء محادثة جديدة مع أي موظف من موظفي القسم */}
      {showNewChatModal && (
        <div 
          className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 no-print"
          dir="rtl"
          onClick={() => setShowNewChatModal(false)}
        >
          <div 
            className="w-full max-w-xl max-h-[85vh] bg-[#112119] border border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-100 animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* رأس المودال */}
            <div className="p-4 bg-[#20332a] border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-white">
                    بدء محادثة جديدة مع أي موظف
                  </h3>
                  <p className="text-[11px] text-emerald-400/90 font-medium">
                    اختر أي موظف من ملاك القسم لبدء محادثة خاصة وفورية معه
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowNewChatModal(false)}
                className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* حقل البحث وتصفية الشعب */}
            <div className="p-3 bg-[#112119] border-b border-slate-800 space-y-2">
              <div className="relative">
                <input
                  type="text"
                  value={newChatSearch}
                  onChange={(e) => setNewChatSearch(e.target.value)}
                  placeholder="ابحث باسم الموظف، المسمى الوظيفي، أو الشعبة..."
                  className="w-full h-10 rounded-2xl bg-[#20332a] border border-slate-700 text-xs pr-9 pl-3 text-white placeholder-slate-400 outline-none focus:border-emerald-500"
                  autoFocus
                />
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
              </div>

              {/* فلاتر الشعب السريعة */}
              <div className="flex gap-1.5 overflow-x-auto pb-1 text-[11px] font-bold custom-scrollbar">
                {[
                  { id: 'all', label: 'كافة الموظفين' },
                  { id: 'مكتب مدير القسم', label: 'مكتب المدير' },
                  { id: 'الإدارة والحاسبة', label: 'الإدارة والحاسبة' },
                  { id: 'الجنوبية', label: 'المنطقة الجنوبية' },
                  { id: 'الفرات الأوسط', label: 'الفرات الأوسط' },
                  { id: 'الغربية', label: 'المنطقة الغربية' },
                  { id: 'الحوضيات', label: 'شعبة الحوضيات' },
                  { id: 'المستودعات', label: 'المستودعات' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setNewChatDeptFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-xl whitespace-nowrap transition-all ${
                      newChatDeptFilter === tab.id
                        ? 'bg-emerald-500 text-slate-950 font-black'
                        : 'bg-[#20332a] text-slate-300 hover:bg-[#2a4236]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* قائمة الموظفين */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60 p-2">
              {(() => {
                const filtered = allSystemStaff.filter(staff => {
                  if (newChatSearch.trim()) {
                    const q = newChatSearch.trim().toLowerCase();
                    const matchName = staff.name?.toLowerCase().includes(q);
                    const matchDept = staff.department?.toLowerCase().includes(q);
                    const matchUnit = staff.unit?.toLowerCase().includes(q);
                    const matchJob = staff.jobTitle?.toLowerCase().includes(q);
                    const matchPos = staff.position?.toLowerCase().includes(q);
                    if (!matchName && !matchDept && !matchUnit && !matchJob && !matchPos) return false;
                  }
                  if (newChatDeptFilter !== 'all') {
                    if (!staff.department?.includes(newChatDeptFilter)) return false;
                  }
                  return true;
                });

                if (filtered.length === 0) {
                  return (
                    <div className="p-8 text-center text-xs text-slate-400 font-bold">
                      لا يوجد موظف مطابق للبحث الحالي
                    </div>
                  );
                }

                return filtered.map((staff) => {
                  const hasExisting = allThreads.some(t => 
                    t.id === staff.uid || 
                    t.employeeId === staff.uid || 
                    (staff.id && t.employeeUsername === staff.id) || 
                    (staff.name && t.employeeName === staff.name)
                  );

                  return (
                    <div
                      key={staff.uid || staff.id}
                      onClick={() => handleStartChatWithStaff(staff)}
                      className="p-3 rounded-2xl hover:bg-[#20332a] transition-all flex items-center justify-between gap-3 cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-500/20 to-teal-500/20 border border-emerald-500/30 text-emerald-300 font-black text-xs flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                          {staff.name.substring(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs sm:text-sm font-black text-white group-hover:text-emerald-300 transition-colors truncate">
                              {staff.name}
                            </span>
                            {hasExisting && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 font-bold">
                                محادثة سابقة
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5 truncate">
                            <span className="text-emerald-400/90 font-bold">{staff.department}</span>
                            {staff.unit && <span>• {staff.unit}</span>}
                            {staff.jobTitle && <span className="text-slate-500">({staff.jobTitle})</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex-shrink-0">
                        <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 group-hover:bg-emerald-500 group-hover:text-slate-950 text-emerald-400 font-black text-xs border border-emerald-500/30 transition-all flex items-center gap-1 shadow-sm">
                          <span>مراسلة</span>
                          <Send className="w-3 h-3 rotate-180" />
                        </span>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      )}

      {/* مودال تأكيد حذف المحادثة للمبرمج */}
      {threadToDelete && (
        <div 
          className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 no-print"
          dir="rtl"
          onClick={() => !isDeletingThread && setThreadToDelete(null)}
        >
          <div 
            className="w-full max-w-md bg-[#112119] border-2 border-rose-500/50 rounded-3xl p-6 shadow-[0_20px_50px_rgba(244,63,94,0.35)] text-white animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-400 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-white">
                  حذف المحادثة نهائياً؟
                </h3>
                <p className="text-xs text-rose-400/90 font-medium">
                  إجراء فوري لحذف سجل الدردشة من قاعدة البيانات
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed mb-6 bg-rose-500/5 p-3 rounded-2xl border border-rose-500/20">
              هل أنت متأكد من حذف محادثة الموظف <span className="font-black text-white underline">{threadToDelete.employeeName || 'الموظف'}</span>؟
              <br />
              سيتم مسح كافة الرسائل وسجل المحادثة نهائياً من قاعدة البيانات والتخزين.
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isDeletingThread}
                onClick={() => handleDeleteConversation(threadToDelete.id)}
                className="px-5 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-rose-600/30 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
              >
                {isDeletingThread ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>نعم، حذف المحادثة</span>
              </button>
              <button
                type="button"
                disabled={isDeletingThread}
                onClick={() => setThreadToDelete(null)}
                className="px-4 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs sm:text-sm transition-all cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* تكبير الصورة المرفقة في Modal */}
      {previewZoomImage && (
        <div 
          className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setPreviewZoomImage(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh]">
            <img src={previewZoomImage} alt="معاينة مكبرة" className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl object-contain" />
            <button
              onClick={() => setPreviewZoomImage(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-lg hover:bg-rose-400 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
