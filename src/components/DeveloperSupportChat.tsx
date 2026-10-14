"use client";

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/modules/auth/AuthContext';
import { db } from '@/lib/firebase';
import { 
  collection, 
  doc, 
  setDoc, 
  addDoc, 
  onSnapshot, 
  query, 
  orderBy, 
  serverTimestamp, 
  updateDoc, 
  increment 
} from 'firebase/firestore';
import { 
  MessageSquareCode, 
  Send, 
  X, 
  Image as ImageIcon, 
  Paperclip, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  ExternalLink, 
  Search, 
  User, 
  Building, 
  Bug, 
  Sparkles, 
  ChevronRight, 
  Maximize2, 
  Minimize2, 
  RotateCcw, 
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
import { getAiAssistantResponse, generateProgrammerQuickReplies } from '@/lib/supportAiEngine';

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

// توليد أصوات الواتساب باستخدام Web Audio API بدون الحاجة لملفات خارجية
function playWhatsAppTone(type: 'sent' | 'received' | 'pop') {
  if (typeof window === 'undefined') return;
  try {
    const isMuted = localStorage.getItem('opdc_chat_sound_muted') === 'true';
    if (isMuted) return;

    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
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

  // Welcome notification badge state ("هل تحتاج المساعدة؟") - تظهر فقط فور تسجيل الدخول مباشرة للموظفين فقط وليس لحيدر رحمن
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const justLoggedIn = sessionStorage.getItem('opdc_just_logged_in') === 'true';
      const dismissed = sessionStorage.getItem('opdc_help_banner_dismissed') === 'true';
      if (justLoggedIn && !dismissed && !isActualProgrammer) {
        const timer = setTimeout(() => {
          setShowWelcomeBanner(true);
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
      sessionStorage.setItem('opdc_help_banner_dismissed', 'true');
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
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [searchEmployeeQuery, setSearchEmployeeQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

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
  const [previewZoomImage, setPreviewZoomImage] = useState<string | null>(null);
  const [isAiAnswering, setIsAiAnswering] = useState(false);

  // Emojis & Audio recording states
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [activeReactionMsgId, setActiveReactionMsgId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<any>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  // Set initial attached page context when chat opens
  useEffect(() => {
    if (isOpen) {
      setAttachedPageTitle(detectedPageTitle);
      setAttachedPageUrl(typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : pathname);
    }
  }, [isOpen, detectedPageTitle, pathname]);

  // Employee: Subscribe to own thread document (خاصة به فقط)
  useEffect(() => {
    if (!user || isProgrammer) return;
    const threadRef = doc(db, 'developer_chats', user.uid);
    const unsub = onSnapshot(threadRef, (snap) => {
      if (snap.exists()) {
        setEmployeeThread({ id: snap.id, ...snap.data() });
      } else {
        setEmployeeThread(null);
      }
    });
    return () => unsub();
  }, [user, isProgrammer]);

  // Previous messages count tracker to play incoming sound when other party sends message
  const prevMessagesCountRef = useRef<number>(0);

  // Employee: Subscribe to messages in own thread
  useEffect(() => {
    if (!user || isProgrammer) return;
    const msgsRef = collection(db, 'developer_chats', user.uid, 'messages');
    const q = query(msgsRef, orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(q, (snap) => {
      const msgs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setMessages(msgs);

      // إذا وصلت رسالة جديدة من حيدر رحمن أو المساعد الذكي
      if (msgs.length > prevMessagesCountRef.current && prevMessagesCountRef.current > 0) {
        const lastMsg: any = msgs[msgs.length - 1];
        if (lastMsg && lastMsg.senderId !== user.uid) {
          playWhatsAppTone('received');
        }
      }
      prevMessagesCountRef.current = msgs.length;

      if (isOpen) {
        fetch('/api/dev-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'mark_read', threadId: user.uid, readerRole: 'employee' })
        }).catch(() => {});
      }
    });
    return () => unsub();
  }, [user, isProgrammer, isOpen]);

  // Programmer (حيدر رحمن): Subscribe to all employee threads
  useEffect(() => {
    if (!user || !isProgrammer) return;
    const q = query(collection(db, 'developer_chats'), orderBy('updatedAt', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      const threads = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setAllThreads(threads);
      if (!selectedEmployeeId && threads.length > 0) {
        setSelectedEmployeeId(threads[0].id);
      }
    });
    return () => unsub();
  }, [user, isProgrammer, selectedEmployeeId]);

  // Programmer (حيدر رحمن): Subscribe to messages for the selected employee
  useEffect(() => {
    if (!user || !isProgrammer || !selectedEmployeeId) return;
    const msgsRef = collection(db, 'developer_chats', selectedEmployeeId, 'messages');
    const q = query(msgsRef, orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(q, (snap) => {
      const msgs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setMessages(msgs);

      // تنبيه صوتي لحيدر رحمن عند وصول رسالة جديدة من الموظف
      if (msgs.length > prevMessagesCountRef.current && prevMessagesCountRef.current > 0) {
        const lastMsg: any = msgs[msgs.length - 1];
        if (lastMsg && lastMsg.senderRole === 'employee') {
          playWhatsAppTone('received');
        }
      }
      prevMessagesCountRef.current = msgs.length;

      if (isOpen) {
        fetch('/api/dev-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'mark_read', threadId: selectedEmployeeId, readerRole: 'programmer' })
        }).catch(() => {});
      }
    });
    return () => unsub();
  }, [user, isProgrammer, selectedEmployeeId, isOpen]);

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isMinimized]);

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
    if (!targetThreadId) return;

    playWhatsAppTone('pop');
    setActiveReactionMsgId(null);

    // تحديث تفاؤلي محلي
    setMessages(prev => prev.map(m => {
      if (m.id === messageId) {
        const reactions = { ...(m.reactions || {}) };
        if (reactions[emoji]) delete reactions[emoji];
        else reactions[emoji] = 1;
        return { ...m, reactions };
      }
      return m;
    }));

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

  // تنظيف بيانات Firestore من undefined
  function cleanFirestoreData(data: any): any {
    if (data === null || data === undefined) return null;
    if (typeof data !== 'object') return data;
    if (data instanceof Date) return data;
    if (Array.isArray(data)) return data.map(cleanFirestoreData).filter(v => v !== undefined);
    if (data._methodName || (data.constructor && data.constructor.name === 'FieldValue')) return data;
    
    const clean: Record<string, any> = {};
    for (const [key, val] of Object.entries(data)) {
      if (val !== undefined) {
        clean[key] = cleanFirestoreData(val);
      }
    }
    return clean;
  }

  // Send message
  const handleSendMessage = async (e?: React.FormEvent, customText?: string) => {
    if (e) e.preventDefault();
    if (!user) return;
    const textToSend = (customText !== undefined ? customText : newMessage).trim();
    if (!textToSend && !attachmentImage) return;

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

      const employeeInfo = isProgrammer 
        ? (allThreads.find(t => t.id === targetThreadId) || {
            employeeId: targetThreadId,
            employeeName: 'الموظف',
            employeeUsername: '',
            employeeWorkplace: 'قسم التنسيق والمتابعة المركزي',
            employeeRole: 'موظف',
            employeePhone: ''
          })
        : {
            employeeId: user.uid,
            employeeName: profile?.name || user.displayName || user.email || 'موظف',
            employeeUsername: profile?.username || user.username || user.email?.split('@')[0] || '',
            employeeWorkplace: profile?.workplace || profile?.assignedBranch || 'قسم التنسيق والمتابعة المركزي',
            employeeRole: profile?.role || user.role || 'موظف',
            employeePhone: profile?.phone || user.phone || ''
          };

      const msgPayload: any = {
        senderId: user.uid,
        senderName: isProgrammer ? 'حيدر رحمن' : (profile?.name || user.displayName || 'موظف'),
        senderRole: isProgrammer ? 'programmer' : 'employee',
        text: textToSend,
        createdAt: serverTimestamp(),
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
          type: attachmentType
        };
      }

      const threadUpdate: any = {
        employeeId: employeeInfo.employeeId,
        employeeName: employeeInfo.employeeName,
        employeeUsername: employeeInfo.employeeUsername,
        employeeWorkplace: employeeInfo.employeeWorkplace,
        employeeRole: employeeInfo.employeeRole,
        employeePhone: employeeInfo.employeePhone,
        lastMessage: textToSend || (attachmentType === 'audio' ? '🎙️ رسالة صوتية' : '📎 ملف مرفق'),
        lastSenderRole: isProgrammer ? 'programmer' : 'employee',
        updatedAt: serverTimestamp(),
        lastMessageAt: serverTimestamp(),
        unreadByEmployee: isProgrammer ? increment(1) : 0,
        unreadByProgrammer: !isProgrammer ? increment(1) : 0,
      };

      if (!isProgrammer) {
        threadUpdate.activeIssueTitle = attachedPageTitle || detectedPageTitle || 'موقف النظام العام';
        threadUpdate.activeIssueUrl = attachedPageUrl || pathname || '/';
        threadUpdate.activeIssueType = selectedIssueCategory || 'bug';
        if (!employeeThread?.status || employeeThread.status === 'resolved') {
          threadUpdate.status = 'open';
        }
      }

      // تحديث تفاؤلي فوري في الواجهة
      const optimisticMsg: any = {
        id: `temp_${Date.now()}`,
        senderId: user.uid,
        senderName: isProgrammer ? 'حيدر رحمن' : (profile?.name || user.displayName || 'موظف'),
        senderRole: isProgrammer ? 'programmer' : 'employee',
        text: textToSend,
        createdAt: new Date(),
        read: false,
        issueType: !isProgrammer ? (selectedIssueCategory || 'general') : undefined,
        attachment: attachmentImage ? {
          url: attachmentImage,
          name: attachmentName || 'ملف_مرفق',
          type: attachmentType
        } : undefined
      };
      setMessages(prev => [...prev, optimisticMsg]);

      // إرسال الرسالة عبر مسار Node.js API لتجاوز أي تعارض في قواعد Firestore كلياً
      let sentViaApi = false;
      try {
        const apiRes = await fetch('/api/dev-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'send_message',
            threadId: targetThreadId,
            msgPayload: cleanFirestoreData(msgPayload),
            threadUpdate: cleanFirestoreData(threadUpdate)
          })
        });
        const apiJson = await apiRes.json();
        if (apiJson?.success) {
          sentViaApi = true;
        }
      } catch (apiErr) {
        console.warn('API send error, falling back to client SDK:', apiErr);
      }

      if (!sentViaApi) {
        await addDoc(collection(db, 'developer_chats', targetThreadId, 'messages'), cleanFirestoreData(msgPayload));
        await setDoc(doc(db, 'developer_chats', targetThreadId), cleanFirestoreData(threadUpdate), { merge: true });
      }

      setNewMessage('');
      setAttachmentImage(null);
      setAttachmentName('');
      setShowEmojiPicker(false);

      // إذا كان المرسل موظف: توليد إسناد ذكي فوري بالذكاء الاصطناعي مع إشعار حيدر رحمن
      if (!isProgrammer && textToSend) {
        setIsAiAnswering(true);
        try {
          const aiResult = await getAiAssistantResponse(
            textToSend,
            { title: attachedPageTitle || detectedPageTitle, url: attachedPageUrl || pathname },
            selectedIssueCategory
          );

          const aiMsgPayload = {
            senderId: 'ai_assistant',
            senderName: 'المساعد الذكي (AI Assistant)',
            senderRole: 'assistant',
            text: aiResult.answer,
            suggestedSteps: aiResult.suggestedSteps || [],
            suggestedActions: aiResult.suggestedActions || []
          };

          const aiThreadUpdate = aiResult.programmerDiagnosis ? {
            aiDiagnosis: aiResult.programmerDiagnosis,
            recommendedProgrammerFix: aiResult.recommendedProgrammerFix || ''
          } : undefined;

          try {
            await fetch('/api/dev-chat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'send_message',
                threadId: targetThreadId,
                msgPayload: aiMsgPayload,
                threadUpdate: aiThreadUpdate
              })
            });
          } catch {
            await addDoc(collection(db, 'developer_chats', targetThreadId, 'messages'), cleanFirestoreData({
              ...aiMsgPayload,
              createdAt: serverTimestamp()
            }));
            if (aiThreadUpdate) {
              await updateDoc(doc(db, 'developer_chats', targetThreadId), cleanFirestoreData(aiThreadUpdate));
            }
          }
        } catch (aiErr) {
          console.warn('AI response error:', aiErr);
        } finally {
          setIsAiAnswering(false);
        }
      }
    } catch (err: any) {
      console.error('Send message error:', err);
      alert(`تعذر إرسال الرسالة: ${err?.message || 'يرجى التحقق من الاتصال بالإنترنت'}`);
    } finally {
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
        senderId: user.uid,
        senderName: 'حيدر رحمن',
        senderRole: 'system',
        text: `تم تحديث حالة البلاغ إلى: [${STATUS_MAP[newStatus]?.label || newStatus}]\n${statusLabels[newStatus] || ''}`,
        createdAt: serverTimestamp(),
        read: false
      };

      playWhatsAppTone('sent');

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
      } catch {
        await updateDoc(doc(db, 'developer_chats', selectedEmployeeId), {
          status: newStatus,
          updatedAt: serverTimestamp()
        });
        await addDoc(collection(db, 'developer_chats', selectedEmployeeId, 'messages'), {
          ...statusMsg,
          createdAt: serverTimestamp()
        });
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

  return (
    <>
      {/* الشعار الترحيبي والتوجيهي: يظهر فقط عند تسجيل الدخول وللموظفين فقط */}
      {showWelcomeBanner && !isOpen && !embedded && !isProgrammer && (
        <div className="fixed bottom-24 left-5 z-[85] max-w-sm sm:max-w-md bg-gradient-to-tr from-slate-950 via-[#111b21] to-[#0b141a] border-2 border-emerald-500/50 rounded-3xl p-4 shadow-[0_20px_50px_rgba(16,185,129,0.35)] animate-in slide-in-from-bottom-5 fade-in duration-500 text-slate-100 no-print" dir="rtl">
          <div className="flex items-start gap-3">
            <div className="relative flex-shrink-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-600 flex items-center justify-center text-white shadow-lg shadow-emerald-500/30">
                <Bot className="w-6 h-6 animate-pulse" />
              </div>
              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-slate-950 animate-ping" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-black text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <span>هل تحتاج المساعدة؟ أبلغنا بالمشكلة</span>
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
                محادثة خاصة ومباشرة مثل الواتساب مع حيدر رحمن والمساعد الذكي لحل أي خلل في المواقف والصفحات والإجابة على استفساراتك فوراً.
              </p>

              <div className="flex items-center gap-2 mt-3">
                <button
                  onClick={handleOpenFromWelcome}
                  className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-black text-xs shadow-md shadow-emerald-500/20 transition-all flex items-center gap-1.5 active:scale-95"
                >
                  <MessageSquareCode className="w-3.5 h-3.5 text-slate-950" />
                  <span>بدء المحادثة الآن</span>
                </button>
                <button
                  onClick={handleDismissWelcomeBanner}
                  className="px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-all"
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
        <div className="fixed bottom-6 left-6 z-[80] no-print">
          <button
            onClick={() => {
              setIsOpen(true);
              setShowWelcomeBanner(false);
              playWhatsAppTone('pop');
            }}
            className="group relative flex items-center gap-2.5 px-4 py-3 rounded-full bg-gradient-to-r from-[#00a884] via-[#005c4b] to-[#128c7e] text-white shadow-[0_10px_35px_rgba(0,168,132,0.4)] hover:shadow-[0_15px_45px_rgba(0,168,132,0.6)] hover:scale-105 active:scale-95 transition-all duration-300 border border-emerald-400/40"
            title={isProgrammer ? 'لوحة حيدر رحمن للرد على الموظفين' : 'محادثة خاصة مع حيدر رحمن (نمط واتساب)'}
          >
            <div className="relative">
              {isProgrammer ? (
                <Wrench className="w-5 h-5 text-emerald-200" />
              ) : (
                <MessageSquareCode className="w-5 h-5 text-emerald-200" />
              )}
              {unreadCount > 0 && (
                <span className="absolute -top-2 -right-2 min-w-[20px] h-5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center animate-bounce shadow-md">
                  {unreadCount}
                </span>
              )}
            </div>
            <span className="text-xs font-black tracking-wide hidden sm:inline">
              {isProgrammer ? '👨‍💻 لوحة حيدر رحمن (محادثات الموظفين)' : '💬 محادثة حيدر رحمن (خاص)'}
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping hidden sm:inline-block" />
          </button>
        </div>
      )}

      {/* نافذة المحادثة بنمط الواتساب */}
      {(isOpen || embedded) && (
        <div 
          className={
            embedded 
              ? 'w-full h-full min-h-[640px] bg-[#0b141a] rounded-3xl border border-slate-800 shadow-2xl flex flex-col overflow-hidden text-slate-100'
              : `fixed z-[90] transition-all duration-300 no-print text-slate-100 ${
                  isMinimized 
                    ? 'bottom-5 left-5 w-80 h-14 bg-[#111b21] border border-emerald-500/40 rounded-2xl shadow-2xl overflow-hidden' 
                    : 'inset-0 sm:inset-auto sm:bottom-6 sm:left-6 w-full sm:w-[600px] md:w-[780px] lg:w-[940px] h-full sm:h-[700px] max-h-[100dvh] sm:max-h-[90vh] bg-[#0b141a] sm:rounded-3xl border border-slate-800 sm:shadow-[0_25px_60px_rgba(0,0,0,0.8)] flex flex-col overflow-hidden'
                }`
          }
          dir="rtl"
        >
          {/* شريط العنوان العلوي بنمط الواتساب */}
          <div className="flex items-center justify-between px-4 py-3 bg-[#111b21] border-b border-slate-800 flex-shrink-0">
            <div className="flex items-center gap-3">
              {/* صورة الحساب / الأفاتار */}
              <div className="relative">
                <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#00a884] to-[#128c7e] flex items-center justify-center text-white shadow-md flex-shrink-0 font-black text-sm">
                  {isProgrammer ? 'ح.ر' : (profile?.name ? profile.name.slice(0, 2) : 'ح.ر')}
                </div>
                <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[#111b21]" title="متصل الآن" />
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-white">
                    {isProgrammer 
                      ? '👨‍💻 لوحة حيدر رحمن (محادثات الموظفين)' 
                      : '💬 حيدر رحمن خليف'}
                  </h3>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-400" />
                    {isProgrammer ? 'المطور ومدير النظام' : 'محادثة خاصة'}
                  </span>
                </div>
                <p className="text-[11px] text-emerald-400/90 font-medium flex items-center gap-1.5 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>
                    {isProgrammer 
                      ? `استعراض محادثات الموظفين والرد الفوري عليهم (${allThreads.length} محادثة)`
                      : 'متصل الآن • مسؤول التطوير والبرمجة'}
                  </span>
                </p>
              </div>
            </div>

            {/* أزرار التحكم العلوية */}
            <div className="flex items-center gap-1 sm:gap-2">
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
                <div className="w-64 sm:w-80 border-l border-slate-800 bg-[#111b21] flex flex-col flex-shrink-0">
                  {/* ترويسة إرشادية */}
                  <div className="p-3 bg-[#0c1317] border-b border-slate-800 text-xs">
                    <div className="flex items-center gap-1.5 text-emerald-400 font-black mb-1">
                      <Wrench className="w-3.5 h-3.5" />
                      <span>صندوق محادثات الموظفين الخاصة</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      اختر الموظف من القائمة للرد عليه بشكل خاص عبر واجهة الواتساب.
                    </p>
                  </div>

                  {/* تصفية وبحث في الموظفين */}
                  <div className="p-3 border-b border-slate-800 space-y-2">
                    <div className="relative">
                      <input
                        type="text"
                        value={searchEmployeeQuery}
                        onChange={(e) => setSearchEmployeeQuery(e.target.value)}
                        placeholder="بحث بالاسم أو الشعبة..."
                        className="w-full h-8 rounded-xl bg-[#202c33] border border-slate-700/60 text-xs pr-8 pl-2 text-white placeholder-slate-400 outline-none focus:border-emerald-500"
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
                  <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60">
                    {filteredThreads.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500 font-bold">
                        لا توجد محادثات موظفين مطابقة
                      </div>
                    ) : (
                      filteredThreads.map((thread) => {
                        const isSelected = selectedEmployeeId === thread.id;
                        const unread = Number(thread.unreadByProgrammer) || 0;
                        const statusObj = STATUS_MAP[thread.status || 'open'] || STATUS_MAP.open;

                        return (
                          <button
                            key={thread.id}
                            onClick={() => {
                              setSelectedEmployeeId(thread.id);
                              playWhatsAppTone('pop');
                            }}
                            className={`w-full p-3 text-right flex flex-col gap-1 transition-all hover:bg-[#202c33]/70 ${
                              isSelected ? 'bg-[#2a3942] border-r-4 border-emerald-500' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-black text-white truncate max-w-[150px]">
                                {thread.employeeName}
                              </span>
                              {unread > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black animate-pulse">
                                  {unread} جديد
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400 font-medium truncate">
                              {thread.employeeWorkplace || 'قسم التنسيق والمتابعة'}
                            </span>
                            <div className="flex items-center justify-between mt-1 text-[10px]">
                              <span className={`px-1.5 py-0.5 rounded border ${statusObj.color} text-[9px] font-bold`}>
                                {statusObj.label.split(' ')[0]}
                              </span>
                              <span className="text-slate-400 truncate max-w-[130px]">
                                {thread.lastMessage || 'بدء المحادثة'}
                              </span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* قسم المحادثة الرئيسي بنمط الواتساب */}
              <div className="flex-1 flex flex-col overflow-hidden bg-[#0b141a] relative">
                {/* شريط تشخيص الموقف المعني أو سياق الصفحة */}
                <div className="px-4 py-2 bg-[#111b21] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs flex-shrink-0">
                  <div className="flex items-center gap-2 overflow-hidden">
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
                      {isProgrammer ? `الموظف: ${currentActiveThread?.employeeName || 'موظف'}` : 'الصفحة أو الموقف'}
                    </span>
                    <span className="text-slate-200 font-bold truncate max-w-[260px] sm:max-w-[420px]" title={currentActiveThread?.activeIssueTitle || attachedPageTitle}>
                      {currentActiveThread?.activeIssueTitle || attachedPageTitle || 'موقف النظام العام'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* رابط فتح الصفحة المعنية لتشخيص الخلل مباشرة */}
                    {(currentActiveThread?.activeIssueUrl || attachedPageUrl) && (
                      <a
                        href={currentActiveThread?.activeIssueUrl || attachedPageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-[11px] font-black text-emerald-400 hover:text-emerald-300 hover:underline bg-[#202c33] px-2.5 py-1 rounded-lg border border-slate-700 shadow-sm"
                        title="الانتقال إلى الموقف لتشخيص المشكلة"
                      >
                        <span>فتح الموقف</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}

                    {/* خيار تعديل الحالة لحيدر رحمن */}
                    {isProgrammer && currentActiveThread && (
                      <select
                        value={currentActiveThread.status || 'open'}
                        onChange={(e) => handleUpdateStatus(e.target.value)}
                        className="h-7 text-[11px] font-bold rounded-lg bg-[#202c33] border border-slate-700 text-slate-200 px-2 outline-none focus:border-emerald-500"
                        title="تحديث حالة البلاغ"
                      >
                        <option value="open">جديد بانتظار المراجعة</option>
                        <option value="in_progress">قيد المعالجة البرمجية</option>
                        <option value="resolved">تم الحل والتحديث ✓</option>
                        <option value="waiting_employee">بانتظار توضيح الموظف</option>
                      </select>
                    )}
                  </div>
                </div>

                {/* منطقة رسائل المحادثة (خلفية الواتساب المظلمة مع الفقاعات) */}
                <div 
                  className="flex-1 overflow-y-auto p-4 space-y-3"
                  style={{
                    backgroundImage: `radial-gradient(circle at 50% 50%, rgba(18, 140, 126, 0.04) 0%, transparent 60%)`
                  }}
                >
                  {/* رسالة ترحيبية وتوضيحية */}
                  <div className="text-center my-2">
                    <span className="inline-block px-3 py-1 rounded-full bg-[#182229] border border-slate-800 text-[11px] text-slate-400 font-medium shadow-sm">
                      🔒 المحادثة مشفرة وخاصة ومباشرة مع حيدr رحمن والمساعد الذكي
                    </span>
                  </div>

                  {messages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
                      <div className="w-16 h-16 rounded-3xl bg-[#111b21] border border-slate-800 flex items-center justify-center text-emerald-400 mb-3 shadow-xl">
                        <MessageSquareCode className="w-8 h-8" />
                      </div>
                      <h4 className="text-sm font-black text-white mb-1">
                        {isProgrammer ? 'لا توجد رسائل سابقة مع هذا الموظف' : 'مرحباً بك في المحادثة الخاصة مع حيدر رحمن'}
                      </h4>
                      <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
                        {isProgrammer 
                          ? 'يمكنك كتابة رد مباشر أو إرسال توجيه فني للموظف هنا.'
                          : 'يمكنك إرسال أي استفسار، إرفاق لقطة شاشة، تسجيل صوتي، أو اختيار الرموز مثل الواتساب وسيتولى حيدر رحمن والمساعد الذكي حلها فوراً.'}
                      </p>
                    </div>
                  ) : (
                    messages.map((msg, index) => {
                      const isMe = msg.senderId === user?.uid || (isProgrammer && msg.senderRole === 'programmer');
                      const isAi = msg.senderRole === 'assistant' || msg.senderId === 'ai_assistant';
                      const isSystem = msg.senderRole === 'system';

                      if (isSystem) {
                        return (
                          <div key={msg.id || index} className="flex justify-center my-2">
                            <div className="px-3 py-1.5 rounded-xl bg-[#182229] border border-slate-800 text-[11px] text-emerald-400 font-bold text-center max-w-md">
                              {msg.text}
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={msg.id || index}
                          className={`group relative flex flex-col ${isMe ? 'items-end' : 'items-start'} my-1`}
                          onMouseEnter={() => setActiveReactionMsgId(msg.id)}
                          onMouseLeave={() => setActiveReactionMsgId(null)}
                        >
                          {/* اسم المرسل إن لم يكن المرسل أنا */}
                          {!isMe && (
                            <span className="text-[10px] font-black text-emerald-400 mb-1 px-1">
                              {isAi ? '🤖 المساعد الذكي الفوري' : (isProgrammer ? msg.senderName || 'الموظف' : 'حيدر رحمن')}
                            </span>
                          )}

                          {/* فقاعة الرسالة بنمط الواتساب */}
                          <div
                            className={`relative max-w-[85%] sm:max-w-[70%] p-3 rounded-2xl shadow-md transition-all ${
                              isMe 
                                ? 'bg-[#005c4b] text-white rounded-tl-sm' 
                                : isAi
                                  ? 'bg-[#182229] border border-cyan-500/30 text-slate-100 rounded-tr-sm'
                                  : 'bg-[#202c33] text-slate-100 rounded-tr-sm'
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
                              <p className="text-xs sm:text-sm font-medium leading-relaxed whitespace-pre-wrap select-text">
                                {msg.text}
                              </p>
                            )}

                            {/* مرفق صورة */}
                            {msg.attachment && msg.attachment.type === 'image' && (
                              <div className="mt-2 rounded-xl overflow-hidden border border-black/20">
                                <img
                                  src={msg.attachment.url}
                                  alt="مرفق"
                                  onClick={() => setPreviewZoomImage(msg.attachment.url)}
                                  className="max-h-60 rounded-xl cursor-pointer hover:opacity-90 transition object-cover"
                                />
                              </div>
                            )}

                            {/* مرفق صوتي (تسجيل صوتي) */}
                            {msg.attachment && msg.attachment.type === 'audio' && (
                              <div className="mt-2">
                                <WhatsAppAudioPlayer audioUrl={msg.attachment.url} />
                              </div>
                            )}

                            {/* مرفق ملف أو إكسل أو وورد */}
                            {msg.attachment && msg.attachment.type === 'file' && (
                              <div className="mt-2 p-2 rounded-xl bg-black/30 border border-white/10 flex items-center justify-between gap-3 text-xs">
                                <div className="flex items-center gap-2 truncate">
                                  <FileSpreadsheet className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                                  <span className="truncate font-bold">{msg.attachment.name || 'ملف مرفق'}</span>
                                </div>
                                <a
                                  href={msg.attachment.url}
                                  download={msg.attachment.name || 'file'}
                                  className="p-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black"
                                  title="تحميل الملف"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </a>
                              </div>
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
                              <span>
                                {msg.createdAt?.toDate 
                                  ? msg.createdAt.toDate().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' })
                                  : (msg.createdAt instanceof Date ? msg.createdAt.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }) : '')}
                              </span>
                              {isMe && (
                                <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />
                              )}
                            </div>
                          </div>

                          {/* قائمة إضافة تفاعل بالرموز عند التحويم (Quick Reactions) */}
                          {activeReactionMsgId === msg.id && (
                            <div className={`absolute -top-7 ${isMe ? 'right-0' : 'left-0'} z-20 flex items-center gap-1 p-1 bg-[#1f2c34] border border-slate-700 rounded-full shadow-lg animate-in fade-in duration-200`}>
                              {['👍', '❤️', '👏', '😂', '💡', '🙏'].map(emoji => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => handleToggleReaction(msg.id, emoji)}
                                  className="w-6 h-6 rounded-full hover:scale-125 transition flex items-center justify-center text-xs"
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}

                  {/* مؤشر جاري كتابة الذكاء الاصطناعي */}
                  {isAiAnswering && (
                    <div className="flex items-center gap-2 p-2 rounded-2xl bg-[#182229] border border-slate-800 text-xs text-cyan-400 w-fit">
                      <Bot className="w-4 h-4 animate-spin text-cyan-400" />
                      <span>المساعد الذكي يقوم بصياغة الحل الفوري...</span>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>

                {/* ردود سريعة لحيدر رحمن */}
                {isProgrammer && programmerQuickReplies.length > 0 && (
                  <div className="px-3 py-1.5 bg-[#111b21] border-t border-slate-800 flex items-center gap-1.5 overflow-x-auto flex-shrink-0">
                    <span className="text-[10px] text-slate-400 font-bold whitespace-nowrap">ردود سريعة:</span>
                    {programmerQuickReplies.map((replyText, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleSendMessage(undefined, replyText)}
                        className="px-2.5 py-1 rounded-xl bg-[#202c33] hover:bg-[#2a3942] text-[11px] font-bold text-slate-200 whitespace-nowrap transition border border-slate-700/60"
                        title={replyText}
                      >
                        {replyText.length > 28 ? replyText.slice(0, 28) + '...' : replyText}
                      </button>
                    ))}
                  </div>
                )}

                {/* شريط الرموز السريعة فوق صندوق الكتابة */}
                <div className="px-3 py-1 bg-[#111b21] border-t border-slate-800/80 flex items-center gap-1 overflow-x-auto flex-shrink-0">
                  <span className="text-[10px] text-slate-400 font-black whitespace-nowrap ml-1 flex items-center gap-1">
                    <Smile className="w-3 h-3 text-emerald-400" /> رموز:
                  </span>
                  {POPULAR_EMOJIS.map(emoji => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleAddEmoji(emoji)}
                      className="px-1.5 py-0.5 rounded-lg hover:bg-[#202c33] hover:scale-125 transition text-sm flex-shrink-0"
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
                  <div className="p-3 bg-[#111b21] border-t border-slate-800 max-h-48 overflow-y-auto grid grid-cols-8 sm:grid-cols-12 gap-1 flex-shrink-0 animate-in slide-in-from-bottom-2 duration-200">
                    {EMOJI_CATEGORIES.flatMap(c => c.emojis).map((emoji, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleAddEmoji(emoji)}
                        className="p-1 rounded-lg hover:bg-[#202c33] text-base hover:scale-125 transition flex items-center justify-center"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}

                {/* معاينة المرفق قبل الإرسال */}
                {attachmentImage && (
                  <div className="px-4 py-2 bg-[#182229] border-t border-slate-800 flex items-center justify-between gap-3 flex-shrink-0">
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
                  <div className="px-4 py-3 bg-[#182229] border-t border-slate-800 flex items-center justify-between gap-3 flex-shrink-0 animate-pulse">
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

                {/* صندوق الكتابة والإرسال بنمط الواتساب */}
                {!isRecording && (
                  <form onSubmit={handleSendMessage} className="p-3 bg-[#111b21] border-t border-slate-800 flex items-center gap-2 flex-shrink-0">
                    {/* زر الرموز */}
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                      className="p-2 rounded-full hover:bg-[#202c33] text-slate-400 hover:text-emerald-400 transition"
                      title="رموز تعبيرية"
                    >
                      <Smile className="w-5 h-5" />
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
                      className="p-2 rounded-full hover:bg-[#202c33] text-slate-400 hover:text-emerald-400 transition"
                      title="إرفاق صورة أو لقطة شاشة"
                    >
                      <ImageIcon className="w-5 h-5" />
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
                      className="p-2 rounded-full hover:bg-[#202c33] text-slate-400 hover:text-emerald-400 transition"
                      title="إرفاق ملف أو مستند إكسل أو وورد"
                    >
                      <Paperclip className="w-5 h-5" />
                    </button>

                    {/* حقل كتابة الرسالة */}
                    <input
                      type="text"
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      placeholder={isProgrammer ? 'اكتب رد حيدر رحمن هنا...' : 'اكتب رسالة خاصة لحيدر رحمن...'}
                      className="flex-1 h-11 px-4 rounded-2xl bg-[#202c33] border border-transparent text-sm text-white placeholder-slate-400 outline-none focus:border-emerald-500/50 transition font-medium"
                    />

                    {/* إذا كان الحقل فارغاً بدون مرفقات: زر الميكروفون للتسجيل الصوتي */}
                    {!newMessage.trim() && !attachmentImage ? (
                      <button
                        type="button"
                        onClick={startRecording}
                        className="w-11 h-11 rounded-full bg-[#202c33] hover:bg-emerald-500 hover:text-slate-950 text-emerald-400 flex items-center justify-center transition shadow-md active:scale-95"
                        title="تسجيل رسالة صوتية (اضغط للتحدث)"
                      >
                        <Mic className="w-5 h-5" />
                      </button>
                    ) : (
                      /* زر الإرسال */
                      <button
                        type="submit"
                        disabled={isSubmitting || (!newMessage.trim() && !attachmentImage)}
                        className="w-11 h-11 rounded-full bg-[#00a884] hover:bg-[#00c298] text-slate-950 font-black flex items-center justify-center transition shadow-md active:scale-95 disabled:opacity-50"
                        title="إرسال الرسالة"
                      >
                        <Send className="w-5 h-5 ml-0.5" />
                      </button>
                    )}
                  </form>
                )}
              </div>
            </div>
          )}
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
