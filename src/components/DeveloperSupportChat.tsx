"use client";

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/modules/auth/AuthContext';
import { db, storage } from '@/lib/firebase';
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
  increment,
  getDocs
} from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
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
  Layers,
  ArrowRight,
  ShieldCheck,
  Eye,
  Phone
} from 'lucide-react';
import { isProgrammerRole } from '@/lib/departments';
import { compressDocumentScan } from '@/lib/imageCompression';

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

interface DeveloperSupportChatProps {
  isOpen?: boolean;
  onClose?: () => void;
  floatingButtonOnly?: boolean;
}

export default function DeveloperSupportChat({ isOpen: propIsOpen, onClose: propOnClose }: DeveloperSupportChatProps) {
  const { user, profile } = useAuth();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isOpen = propIsOpen !== undefined ? propIsOpen : internalIsOpen;
  const setIsOpen = (val: boolean) => {
    if (propOnClose && !val) propOnClose();
    setInternalIsOpen(val);
  };

  const isProgrammer = useMemo(() => isProgrammerRole(profile || user), [profile, user]);

  // Current detected page context
  const detectedPageTitle = useMemo(() => {
    const fullPath = `${pathname}${searchParams ? '?' + searchParams.toString() : ''}`;
    const found = SYSTEM_PAGES_LIST.find(p => p.url === fullPath || pathname.startsWith(p.url.split('?')[0]));
    return found ? found.title : (typeof document !== 'undefined' ? document.title.replace('نظام قسم التنسيق والمتابعة المركزي', '').trim() || 'الصفحة الحالية' : 'الصفحة الحالية');
  }, [pathname, searchParams]);

  // Global event listener to open chat from any report or button
  useEffect(() => {
    const handleOpenChat = (e: any) => {
      setIsOpen(true);
    };
    window.addEventListener('open-dev-chat', handleOpenChat);
    return () => window.removeEventListener('open-dev-chat', handleOpenChat);
  }, []);

  // For Employee: single thread state
  const [employeeThread, setEmployeeThread] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);

  // For Programmer: list of all threads and selected thread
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
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [previewZoomImage, setPreviewZoomImage] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Set initial attached page context when chat opens
  useEffect(() => {
    if (isOpen) {
      setAttachedPageTitle(detectedPageTitle);
      setAttachedPageUrl(typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : pathname);
    }
  }, [isOpen, detectedPageTitle, pathname]);

  // Employee: Subscribe to own thread document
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

  // Employee: Subscribe to messages in own thread
  useEffect(() => {
    if (!user || isProgrammer) return;
    const msgsRef = collection(db, 'developer_chats', user.uid, 'messages');
    const q = query(msgsRef, orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(q, (snap) => {
      setMessages(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      // Mark unreadByEmployee as 0 when open
      if (isOpen) {
        updateDoc(doc(db, 'developer_chats', user.uid), {
          unreadByEmployee: 0
        }).catch(() => {});
      }
    });
    return () => unsub();
  }, [user, isProgrammer, isOpen]);

  // Programmer: Subscribe to all employee threads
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

  // Programmer: Subscribe to messages for the selected employee
  useEffect(() => {
    if (!user || !isProgrammer || !selectedEmployeeId) return;
    const msgsRef = collection(db, 'developer_chats', selectedEmployeeId, 'messages');
    const q = query(msgsRef, orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(q, (snap) => {
      setMessages(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      // Mark unreadByProgrammer as 0
      if (isOpen) {
        updateDoc(doc(db, 'developer_chats', selectedEmployeeId), {
          unreadByProgrammer: 0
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
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          setAttachmentImage(reader.result as string);
          setAttachmentName(file.name);
        };
        reader.readAsDataURL(file);
      }
    } catch (err) {
      console.warn('File read error:', err);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Send message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!user) return;
    const textToSend = newMessage.trim();
    if (!textToSend && !attachmentImage) return;

    setIsSubmitting(true);
    try {
      const targetThreadId = isProgrammer ? selectedEmployeeId : user.uid;
      if (!targetThreadId) return;

      const employeeInfo = isProgrammer 
        ? allThreads.find(t => t.id === selectedEmployeeId) 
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
        senderName: isProgrammer ? 'المبرمج (حيدر رحمن)' : (profile?.name || user.displayName || 'موظف'),
        senderRole: isProgrammer ? 'programmer' : 'employee',
        text: textToSend,
        createdAt: serverTimestamp(),
        read: false
      };

      if (!isProgrammer) {
        msgPayload.issueType = selectedIssueCategory;
        msgPayload.pageContext = {
          title: attachedPageTitle || detectedPageTitle,
          url: attachedPageUrl || pathname
        };
      }

      if (attachmentImage) {
        msgPayload.attachment = {
          url: attachmentImage,
          name: attachmentName || 'صورة_مرفقة.jpg',
          type: attachmentImage.startsWith('data:image') ? 'image' : 'file'
        };
      }

      // Add message to subcollection
      await addDoc(collection(db, 'developer_chats', targetThreadId, 'messages'), msgPayload);

      // Upsert thread doc
      const threadUpdate: any = {
        lastMessage: textToSend || (attachmentImage ? '📷 صورة مرفقة' : 'رسالة جديدة'),
        lastMessageAt: serverTimestamp(),
        lastSender: isProgrammer ? 'programmer' : 'employee',
        updatedAt: serverTimestamp()
      };

      if (isProgrammer) {
        threadUpdate.unreadByEmployee = increment(1);
      } else {
        threadUpdate.unreadByProgrammer = increment(1);
        threadUpdate.employeeId = employeeInfo.employeeId;
        threadUpdate.employeeName = employeeInfo.employeeName;
        threadUpdate.employeeUsername = employeeInfo.employeeUsername;
        threadUpdate.employeeWorkplace = employeeInfo.employeeWorkplace;
        threadUpdate.employeeRole = employeeInfo.employeeRole;
        threadUpdate.employeePhone = employeeInfo.employeePhone;
        threadUpdate.activeIssueTitle = attachedPageTitle || detectedPageTitle;
        threadUpdate.activeIssueUrl = attachedPageUrl || pathname;
        threadUpdate.activeIssueType = selectedIssueCategory;
        if (!employeeThread || employeeThread.status === 'resolved') {
          threadUpdate.status = 'open';
        }
      }

      await setDoc(doc(db, 'developer_chats', targetThreadId), threadUpdate, { merge: true });

      setNewMessage('');
      setAttachmentImage(null);
      setAttachmentName('');
    } catch (err) {
      console.error('Send message error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Programmer: change status of thread
  const handleUpdateStatus = async (newStatus: string) => {
    if (!selectedEmployeeId || !isProgrammer) return;
    try {
      await updateDoc(doc(db, 'developer_chats', selectedEmployeeId), {
        status: newStatus,
        updatedAt: serverTimestamp()
      });

      // System notification message in the chat
      const statusTitle = STATUS_MAP[newStatus]?.label || newStatus;
      await addDoc(collection(db, 'developer_chats', selectedEmployeeId, 'messages'), {
        senderId: 'system',
        senderName: 'إشعار حالة النظام',
        senderRole: 'system',
        text: `تم تحديث حالة الحالة إلى: (${statusTitle})`,
        createdAt: serverTimestamp(),
        statusUpdate: newStatus
      });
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

  return (
    <>
      {/* الزر العائم الدائم في زاوية الشاشة لجميع المستخدمين */}
      <div className="fixed bottom-5 left-5 z-[80] no-print">
        <button
          onClick={() => {
            setIsOpen(!isOpen);
            setIsMinimized(false);
          }}
          className="group relative flex items-center gap-2.5 px-4 py-3 rounded-full bg-gradient-to-r from-indigo-600 via-purple-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-black shadow-2xl shadow-indigo-500/35 border border-white/20 transition-all duration-300 hover:scale-105 active:scale-95"
          title={isProgrammer ? 'صندوق محادثات الموظفين (المبرمج)' : 'محادثة المبرمج لتشخيص المشاكل والأخطاء'}
        >
          <div className="relative">
            <MessageSquareCode className="w-5 h-5 text-white animate-pulse" />
            {unreadCount > 0 && (
              <span className="absolute -top-2.5 -right-2.5 min-w-[20px] h-5 px-1 rounded-full bg-rose-500 border-2 border-white text-white text-[10px] font-black flex items-center justify-center animate-bounce">
                {unreadCount}
              </span>
            )}
          </div>
          <span className="text-xs tracking-wide hidden sm:inline">
            {isProgrammer ? 'صندوق محادثات المبرمج' : 'محادثة المبرمج'}
          </span>
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping hidden sm:inline-block" />
        </button>
      </div>

      {/* نافذة المحادثة الخاصة */}
      {isOpen && (
        <div className={`fixed z-[90] transition-all duration-300 no-print ${
          isMinimized 
            ? 'bottom-5 left-5 w-80 h-14 bg-slate-900 border border-cyan-500/40 rounded-2xl shadow-2xl overflow-hidden' 
            : 'inset-0 sm:inset-auto sm:bottom-6 sm:left-6 w-full sm:w-[540px] md:w-[680px] lg:w-[820px] h-full sm:h-[650px] max-h-[100dvh] sm:max-h-[85vh] bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-2xl sm:rounded-3xl border border-slate-700/80 sm:shadow-2xl flex flex-col overflow-hidden'
        }`}>
          {/* شريط العنوان العلوي للنافذة */}
          <div className="flex items-center justify-between px-4 py-3.5 bg-gradient-to-r from-slate-900 via-indigo-950/60 to-slate-900 border-b border-slate-700/80 flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-cyan-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
                <MessageSquareCode className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-white">
                    {isProgrammer ? 'صندوق محادثات الموظفين (المبرمج)' : 'محادثة خاصة مع المبرمج'}
                  </h3>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                    خاص ومشفر
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 font-medium truncate max-w-[240px] sm:max-w-[380px]">
                  {isProgrammer 
                    ? `إدارة استفسارات وأخطاء ومواقف الموظفين (${allThreads.length} محادثة)`
                    : 'حيدر رحمن / مبرمج ومطور النظام المركزي'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setIsMinimized(!isMinimized)}
                className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-all"
                title={isMinimized ? 'تكبير' : 'تصغير'}
              >
                {isMinimized ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
              </button>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-xl hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-all"
                title="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!isMinimized && (
            <div className="flex-1 flex overflow-hidden">
              {/* شريط جانبي للمبرمج لاختيار الموظف */}
              {isProgrammer && (
                <div className="w-64 sm:w-72 border-l border-slate-700/70 bg-slate-900/60 flex flex-col flex-shrink-0">
                  {/* تصفية وبحث */}
                  <div className="p-3 border-b border-slate-700/60 space-y-2">
                    <div className="relative">
                      <input
                        type="text"
                        value={searchEmployeeQuery}
                        onChange={(e) => setSearchEmployeeQuery(e.target.value)}
                        placeholder="بحث بالموظف أو الشعبة..."
                        className="w-full h-8 rounded-xl bg-slate-800/80 border border-slate-700 text-xs px-8 text-white placeholder-slate-400 outline-none focus:border-cyan-500"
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
                              ? 'bg-cyan-500 text-slate-950 font-black'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* قائمة الموظفين */}
                  <div className="flex-1 overflow-y-auto divide-y divide-slate-800">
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
                            onClick={() => setSelectedEmployeeId(thread.id)}
                            className={`w-full p-3 text-right flex flex-col gap-1 transition-all hover:bg-slate-800/60 ${
                              isSelected ? 'bg-cyan-950/40 border-r-4 border-cyan-500' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-black text-white truncate max-w-[140px]">
                                {thread.employeeName}
                              </span>
                              {unread > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-black animate-pulse">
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
                              <span className="text-slate-500 truncate max-w-[120px]">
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

              {/* قسم المحادثة الرئيسي */}
              <div className="flex-1 flex flex-col overflow-hidden bg-slate-900/40">
                {/* شريط تشخيص الصفحة والموقف النشط */}
                <div className="px-4 py-2.5 bg-slate-800/50 border-b border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 overflow-hidden">
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 whitespace-nowrap">
                      الصفحة المعنية
                    </span>
                    <span className="text-slate-200 font-bold truncate max-w-[280px] sm:max-w-[420px]" title={currentActiveThread?.activeIssueTitle || attachedPageTitle}>
                      {currentActiveThread?.activeIssueTitle || attachedPageTitle || 'موقف النظام العام'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* رابط فتح الصفحة المعنية للمبرمج */}
                    {(currentActiveThread?.activeIssueUrl || attachedPageUrl) && (
                      <a
                        href={currentActiveThread?.activeIssueUrl || attachedPageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-[11px] font-black text-cyan-400 hover:text-cyan-300 hover:underline bg-slate-800 px-2 py-1 rounded-lg border border-slate-700"
                        title="الانتقال إلى الموقف أو الصفحة لتشخيص الحالة وإصلاحها"
                      >
                        <span>فتح الموقف</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}

                    {/* خيار تعديل الحالة للمبرمج */}
                    {isProgrammer && currentActiveThread && (
                      <select
                        value={currentActiveThread.status || 'open'}
                        onChange={(e) => handleUpdateStatus(e.target.value)}
                        className="h-7 text-[11px] font-bold bg-slate-800 text-white border border-slate-700 rounded-lg px-2 outline-none focus:border-cyan-500 cursor-pointer"
                      >
                        <option value="open">🔴 جديد بانتظار المراجعة</option>
                        <option value="in_progress">🟡 قيد المعالجة والتعديل</option>
                        <option value="resolved">🟢 تم الحل وتحديث النظام ✓</option>
                        <option value="waiting_employee">🔵 بانتظار توضيح من الموظف</option>
                      </select>
                    )}

                    {/* شارة الحالة للموظف */}
                    {!isProgrammer && employeeThread && (
                      <span className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold ${
                        STATUS_MAP[employeeThread.status || 'open']?.color || STATUS_MAP.open.color
                      }`}>
                        {STATUS_MAP[employeeThread.status || 'open']?.label || STATUS_MAP.open.label}
                      </span>
                    )}
                  </div>
                </div>

                {/* تصنيف المشكلة للموظف قبل الإرسال */}
                {!isProgrammer && (
                  <div className="px-4 py-2 bg-slate-900/60 border-b border-slate-800 flex items-center gap-2 overflow-x-auto text-xs">
                    <span className="text-[10px] text-slate-400 font-bold whitespace-nowrap">تشخيص الحالة:</span>
                    <div className="flex items-center gap-1.5">
                      {ISSUE_CATEGORIES.map((cat) => {
                        const Icon = cat.icon;
                        const isSelected = selectedIssueCategory === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setSelectedIssueCategory(cat.id)}
                            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all border ${
                              isSelected
                                ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300 shadow-sm'
                                : 'bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{cat.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* منطقة عرض الرسائل */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
                  {/* ترحيب إرشادي أولي */}
                  <div className="p-3.5 rounded-2xl bg-gradient-to-r from-indigo-950/40 via-slate-900 to-indigo-950/40 border border-indigo-500/20 text-center">
                    <p className="text-xs text-indigo-300 font-bold">
                      مرحباً بك في المحادثة الفنية المباشرة مع المبرمج.
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      يمكنك كتابة أي ملاحظة أو خلل في أي موقف أو صفحة، وإرفاق صور الشاشة ليتولى المبرمج معالجتها وإعادة تصميمها فوراً.
                    </p>
                  </div>

                  {messages.length === 0 ? (
                    <div className="h-40 flex flex-col items-center justify-center text-slate-500 text-xs font-bold gap-2">
                      <Sparkles className="w-8 h-8 text-slate-600 animate-pulse" />
                      <span>لا توجد رسائل سابقة. ابدأ المحادثة الآن لإرسال تشخيص الخلل للمبرمج.</span>
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMe = msg.senderId === user?.uid;
                      const isSystem = msg.senderRole === 'system';
                      const isProgrammerMsg = msg.senderRole === 'programmer';

                      if (isSystem) {
                        return (
                          <div key={msg.id} className="flex justify-center my-2">
                            <span className="px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-[10px] text-cyan-400 font-black">
                              {msg.text}
                            </span>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMe ? 'items-start' : 'items-end'} max-w-[85%] ${
                            isMe ? 'mr-auto' : 'ml-auto'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 mb-1 px-1 text-[10px] font-bold text-slate-400">
                            <span>{msg.senderName}</span>
                            {isProgrammerMsg && (
                              <span className="px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[9px]">
                                المبرمج
                              </span>
                            )}
                          </div>

                          <div
                            className={`p-3.5 rounded-2xl shadow-md space-y-2 ${
                              isMe
                                ? 'bg-gradient-to-tr from-cyan-600 to-blue-600 text-white rounded-br-none'
                                : 'bg-slate-800 text-slate-100 border border-slate-700 rounded-bl-none'
                            }`}
                          >
                            {/* سياق الصفحة إذا كان مرفقاً مع الرسالة */}
                            {msg.pageContext?.title && (
                              <div className={`p-2 rounded-xl text-[10px] font-bold border ${
                                isMe ? 'bg-black/20 border-white/10 text-cyan-100' : 'bg-slate-900 border-slate-700 text-slate-300'
                              }`}>
                                <div className="flex items-center justify-between gap-2">
                                  <span>📌 الموقف المعني: {msg.pageContext.title}</span>
                                  {msg.pageContext.url && (
                                    <a
                                      href={msg.pageContext.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="underline hover:text-white"
                                    >
                                      عرض
                                    </a>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* نص الرسالة */}
                            <p className="text-xs sm:text-sm font-medium leading-relaxed whitespace-pre-wrap">
                              {msg.text}
                            </p>

                            {/* الصورة المرفقة إذا وجدت */}
                            {msg.attachment?.url && (
                              <div className="mt-2 rounded-xl overflow-hidden border border-white/20 bg-black/30">
                                <img
                                  src={msg.attachment.url}
                                  alt="مرفق"
                                  onClick={() => setPreviewZoomImage(msg.attachment.url)}
                                  className="max-h-60 w-auto object-cover rounded-lg cursor-pointer hover:scale-[1.02] transition-all"
                                  title="انقر لتكبير لقطة الشاشة"
                                />
                              </div>
                            )}
                          </div>

                          <span className="text-[9px] text-slate-500 px-1 mt-1">
                            {msg.createdAt?.toDate ? msg.createdAt.toDate().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }) : 'الآن'}
                          </span>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* شريط الإدخال والإرسال */}
                <form onSubmit={handleSendMessage} className="p-3 bg-slate-800/80 border-t border-slate-700/80 space-y-2">
                  {/* معاينة الصورة المرفقة قبل الإرسال */}
                  {attachmentImage && (
                    <div className="flex items-center justify-between p-2 rounded-xl bg-slate-900 border border-slate-700 text-xs">
                      <div className="flex items-center gap-2">
                        <img src={attachmentImage} alt="معاينة" className="w-8 h-8 rounded object-cover" />
                        <span className="text-slate-300 font-bold truncate max-w-[200px]">{attachmentName || 'صورة_مرفقة.jpg'}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachmentImage(null);
                          setAttachmentName('');
                        }}
                        className="text-rose-400 hover:text-rose-300 p-1"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <div className="flex items-end gap-2">
                    {/* زر إرفاق صورة أو لقطة شاشة */}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploading || isSubmitting}
                      className="p-2.5 rounded-xl bg-slate-700/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-all border border-slate-600 disabled:opacity-50"
                      title="إرفاق لقطة شاشة للخطأ أو المستند"
                    >
                      <ImageIcon className="w-5 h-5 text-cyan-400" />
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />

                    {/* حقل كتابة الرسالة */}
                    <textarea
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSendMessage();
                        }
                      }}
                      placeholder={isProgrammer ? 'اكتب ردك أو التوجيه للموظف...' : 'صف المشكلة بالتفصيل (مثل: أرقام الموقف لا تطابق، توقف عند الضغط...)'}
                      className="flex-1 min-h-[42px] max-h-32 rounded-2xl bg-slate-900/90 border border-slate-700 p-2.5 text-xs sm:text-sm text-white placeholder-slate-400 outline-none focus:border-cyan-500 resize-none font-medium"
                      rows={1}
                    />

                    {/* زر الإرسال */}
                    <button
                      type="submit"
                      disabled={isSubmitting || (!newMessage.trim() && !attachmentImage)}
                      className="p-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white transition-all shadow-md shadow-cyan-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                      title="إرسال"
                    >
                      <Send className="w-5 h-5 rotate-180" />
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* نافذة تكبير الصورة عند النقر */}
      {previewZoomImage && (
        <div
          onClick={() => setPreviewZoomImage(null)}
          className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer"
        >
          <div className="relative max-w-4xl max-h-[90vh]">
            <img
              src={previewZoomImage}
              alt="تكبير"
              className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl border border-slate-700"
            />
            <button
              onClick={() => setPreviewZoomImage(null)}
              className="absolute top-3 right-3 p-2 rounded-full bg-slate-900/80 text-white hover:bg-rose-600 transition-all"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
