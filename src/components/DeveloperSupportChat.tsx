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
  Layers,
  ArrowRight,
  ShieldCheck,
  Eye,
  Phone,
  Bot,
  Lightbulb,
  Zap,
  BookOpen,
  Info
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

  // Check if role is programmer, and allow manual toggle for testing
  const isActualProgrammer = useMemo(() => isProgrammerRole(profile || user), [profile, user]);
  const [programmerModeOverride, setProgrammerModeOverride] = useState<boolean | null>(null);
  const isProgrammer = programmerModeOverride !== null ? programmerModeOverride : isActualProgrammer;

  // Welcome notification badge state ("هل تحتاج المساعدة؟")
  const [showWelcomeBanner, setShowWelcomeBanner] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const dismissed = sessionStorage.getItem('opdc_help_banner_dismissed');
      if (!dismissed) {
        const timer = setTimeout(() => {
          setShowWelcomeBanner(true);
        }, 1200);
        return () => clearTimeout(timer);
      }
    } catch {}
  }, []);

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
  const [isAiAnswering, setIsAiAnswering] = useState(false);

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
          name: attachmentName || 'صورة_مرفقة.jpg',
          type: attachmentImage.startsWith('data:image') ? 'image' : 'file'
        };
      }

      // تحديث فوري وسريع للواجهة لضمان ظهور الرسالة بدون تأخير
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
          name: attachmentName || 'صورة_مرفقة.jpg',
          type: attachmentImage.startsWith('data:image') ? 'image' : 'file'
        } : undefined
      };
      setMessages(prev => [...prev, optimisticMsg]);

      // Add user/programmer message
      await addDoc(collection(db, 'developer_chats', targetThreadId, 'messages'), cleanFirestoreData(msgPayload));

      // Thread metadata update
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
        threadUpdate.employeeId = employeeInfo.employeeId || user.uid;
        threadUpdate.employeeName = employeeInfo.employeeName || 'موظف';
        threadUpdate.employeeUsername = employeeInfo.employeeUsername || '';
        threadUpdate.employeeWorkplace = employeeInfo.employeeWorkplace || 'قسم التنسيق والمتابعة المركزي';
        threadUpdate.employeeRole = employeeInfo.employeeRole || 'موظف';
        threadUpdate.employeePhone = employeeInfo.employeePhone || '';
        threadUpdate.activeIssueTitle = attachedPageTitle || detectedPageTitle || 'استفسار عام';
        threadUpdate.activeIssueUrl = attachedPageUrl || pathname || '/';
        threadUpdate.activeIssueType = selectedIssueCategory || 'general';
        if (!employeeThread || employeeThread.status === 'resolved') {
          threadUpdate.status = 'open';
        }
      }

      await setDoc(doc(db, 'developer_chats', targetThreadId), cleanFirestoreData(threadUpdate), { merge: true });

      setNewMessage('');
      setAttachmentImage(null);
      setAttachmentName('');

      // If sent by employee: Generate instant AI guidance & programmer diagnostic support
      if (!isProgrammer && textToSend) {
        setIsAiAnswering(true);
        try {
          const aiResult = await getAiAssistantResponse(
            textToSend,
            { title: attachedPageTitle || detectedPageTitle, url: attachedPageUrl || pathname },
            selectedIssueCategory
          );

          // Add AI Assistant reply message
          await addDoc(collection(db, 'developer_chats', targetThreadId, 'messages'), cleanFirestoreData({
            senderId: 'ai_assistant',
            senderName: 'المساعد الذكي (AI Assistant)',
            senderRole: 'assistant',
            text: aiResult.answer,
            suggestedSteps: aiResult.suggestedSteps || [],
            suggestedActions: aiResult.suggestedActions || [],
            createdAt: serverTimestamp()
          }));

          // Save AI diagnostic note in thread doc for the programmer
          if (aiResult.programmerDiagnosis) {
            await updateDoc(doc(db, 'developer_chats', targetThreadId), cleanFirestoreData({
              aiDiagnosis: aiResult.programmerDiagnosis,
              recommendedProgrammerFix: aiResult.recommendedProgrammerFix || ''
            }));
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

  // Programmer: change status of thread
  const handleUpdateStatus = async (newStatus: string) => {
    if (!selectedEmployeeId || !isProgrammer) return;
    try {
      await updateDoc(doc(db, 'developer_chats', selectedEmployeeId), {
        status: newStatus,
        updatedAt: serverTimestamp()
      });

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

  // Quick prompt for employee guidance
  const handleSendQuickPrompt = (promptText: string, category: string = 'inquiry') => {
    setSelectedIssueCategory(category);
    handleSendMessage(undefined, promptText);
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
      {/* الشعار الترحيبي والتوجيهي: هل تحتاج المساعدة؟ أول ما يفتح التطبيق */}
      {showWelcomeBanner && !isOpen && !embedded && (
        <div className="fixed bottom-24 left-5 z-[85] max-w-sm sm:max-w-md bg-gradient-to-tr from-slate-950 via-indigo-950 to-slate-900 border-2 border-cyan-500/50 rounded-3xl p-4 shadow-[0_20px_50px_rgba(6,182,212,0.35)] animate-in slide-in-from-bottom-5 fade-in duration-500 text-slate-100 no-print" dir="rtl">
          <div className="flex items-start gap-3">
            <div className="relative flex-shrink-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500 via-indigo-600 to-purple-600 flex items-center justify-center text-white shadow-lg shadow-cyan-500/30">
                <Bot className="w-6 h-6 animate-pulse" />
              </div>
              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-slate-950 animate-ping" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-black text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-cyan-400" />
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
                المساعد الذكي الفوري وحيدر رحمن متواجدون لمساعدتك في أي استفسار أو حل أي خلل في المواقف والصفحات فوراً.
              </p>

              <div className="flex items-center gap-2 mt-3">
                <button
                  onClick={handleOpenFromWelcome}
                  className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black text-xs shadow-md shadow-cyan-500/20 transition-all hover:scale-105 active:scale-95 flex items-center gap-1.5"
                >
                  <MessageSquareCode className="w-4 h-4" />
                  <span>بدء المحادثة الآن</span>
                </button>
                <button
                  onClick={handleDismissWelcomeBanner}
                  className="px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-300 text-xs font-bold transition-all"
                >
                  شكراً، لاحقاً
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* الزر العائم الدائم في زاوية الشاشة لجميع المستخدمين */}
      {!embedded && (
        <div className="fixed bottom-5 left-5 z-[80] no-print">
          <button
            onClick={() => {
              setIsOpen(!isOpen);
              setIsMinimized(false);
              setShowWelcomeBanner(false);
            }}
            className="group relative flex items-center gap-2.5 px-4 py-3 rounded-full bg-gradient-to-r from-indigo-600 via-purple-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-black shadow-2xl shadow-indigo-500/35 border border-white/20 transition-all duration-300 hover:scale-105 active:scale-95"
            title={isProgrammer ? 'صندوق محادثات الموظفين (حيدر رحمن)' : 'محادثة حيدر رحمن والمساعد الذكي'}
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
              {isActualProgrammer && isProgrammer ? 'محادثات الموظفين (حيدر رحمن)' : 'محادثة حيدر رحمن والدعم'}
            </span>
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping hidden sm:inline-block" />
          </button>
        </div>
      )}

      {/* نافذة المحادثة الخاصة (تظهر كـ Modal عائم أو كـ Embedded داخل صفحة /dev-chat) */}
      {(isOpen || embedded) && (
        <div 
          className={
            embedded 
              ? 'w-full h-full min-h-[640px] bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-2xl rounded-3xl border border-slate-700/80 shadow-2xl flex flex-col overflow-hidden text-slate-100'
              : `fixed z-[90] transition-all duration-300 no-print text-slate-100 ${
                  isMinimized 
                    ? 'bottom-5 left-5 w-80 h-14 bg-slate-900 border border-cyan-500/40 rounded-2xl shadow-2xl overflow-hidden' 
                    : 'inset-0 sm:inset-auto sm:bottom-6 sm:left-6 w-full sm:w-[580px] md:w-[740px] lg:w-[920px] h-full sm:h-[680px] max-h-[100dvh] sm:max-h-[88vh] bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-2xl sm:rounded-3xl border border-slate-700/80 sm:shadow-2xl flex flex-col overflow-hidden'
                }`
          }
          dir="rtl"
        >
          {/* شريط العنوان العلوي للنافذة */}
          <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-950 border-b border-slate-700/80 flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-cyan-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20 flex-shrink-0">
                {isProgrammer ? <Wrench className="w-5 h-5 text-cyan-300" /> : <Bot className="w-5 h-5 text-cyan-300" />}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-white">
                    {isProgrammer ? '👨‍💻 لوحة الرد على استفسارات وبلاغات الموظفين (حيدر رحمن)' : '💬 محادثة خاصة مع حيدر رحمن والمساعد الذكي'}
                  </h3>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5" />
                    مدعوم بالذكاء الاصطناعي
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 font-medium truncate max-w-[280px] sm:max-w-[460px]">
                  {isProgrammer 
                    ? `استعراض ومعالجة استفسارات ومشاكل الموظفين (${allThreads.length} محادثة نشطة)`
                    : 'حيدر رحمن + المساعد الذكي الفوري جاهزون لمساعدتك'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {/* زر التبديل يظهر فقط لحيدر رحمن (المبرمج الفعلي) لتجربة الواجهتين */}
              {isActualProgrammer && (
                <button
                  onClick={() => setProgrammerModeOverride(!isProgrammer)}
                  className="px-2.5 py-1 rounded-xl text-[10px] font-black border transition-all flex items-center gap-1 bg-slate-800/80 border-slate-700 text-slate-300 hover:text-cyan-300 hover:border-cyan-500"
                  title="التبديل بين واجهة حيدر رحمن للرد على الموظفين وواجهة الموظف للاستفسار"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{isProgrammer ? 'عرض كـ موظف' : 'لوحة حيدر رحمن'}</span>
                </button>
              )}

              {!embedded && (
                <>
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
                </>
              )}
            </div>
          </div>

          {!isMinimized && (
            <div className="flex-1 flex overflow-hidden">
              {/* شريط جانبي لحيدر رحمن لاختيار الموظف والرد عليه */}
              {isProgrammer && (
                <div className="w-64 sm:w-80 border-l border-slate-700/70 bg-slate-900/80 flex flex-col flex-shrink-0">
                  {/* ترويسة إرشادية: أين يجاوب حيدر رحمن */}
                  <div className="p-3 bg-indigo-950/40 border-b border-indigo-500/20 text-xs">
                    <div className="flex items-center gap-1.5 text-indigo-300 font-black mb-1">
                      <Info className="w-3.5 h-3.5 text-cyan-400" />
                      <span>أين يجاوب حيدر رحمن؟</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      اختر أي موظف من القائمة أدناه، واكتب ردك بالأسفل ليصله إشعار فوري وتوجيه فني.
                    </p>
                  </div>

                  {/* تصفية وبحث */}
                  <div className="p-3 border-b border-slate-700/60 space-y-2">
                    <div className="relative">
                      <input
                        type="text"
                        value={searchEmployeeQuery}
                        onChange={(e) => setSearchEmployeeQuery(e.target.value)}
                        placeholder="بحث بالموظف أو الشعبة..."
                        className="w-full h-8 rounded-xl bg-slate-800/80 border border-slate-700 text-xs pr-8 pl-2 text-white placeholder-slate-400 outline-none focus:border-cyan-500"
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
                              <span className="text-xs font-black text-white truncate max-w-[150px]">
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

              {/* قسم المحادثة الرئيسي */}
              <div className="flex-1 flex flex-col overflow-hidden bg-slate-900/40">
                {/* شريط تشخيص الصفحة والموقف النشط */}
                <div className="px-4 py-2.5 bg-slate-800/70 border-b border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 overflow-hidden">
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 whitespace-nowrap">
                      الصفحة المعنية
                    </span>
                    <span className="text-slate-200 font-bold truncate max-w-[280px] sm:max-w-[440px]" title={currentActiveThread?.activeIssueTitle || attachedPageTitle}>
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
                        className="flex items-center gap-1 text-[11px] font-black text-cyan-400 hover:text-cyan-300 hover:underline bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-700 shadow-sm"
                        title="الانتقال إلى الموقف أو الصفحة لتشخيص الحالة وإصلاحها"
                      >
                        <span>فتح الموقف المعني</span>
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

                {/* كارت تشخيص الذكاء الاصطناعي للمبرمج (إسناد للمبرمج) */}
                {isProgrammer && currentActiveThread?.aiDiagnosis && (
                  <div className="px-4 py-2 bg-gradient-to-r from-emerald-950/40 via-slate-900 to-indigo-950/40 border-b border-emerald-500/25 flex items-start gap-2 text-xs">
                    <Bot className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <span className="text-[10px] font-black text-emerald-300 block mb-0.5">
                        🤖 تشخيص الذكاء الاصطناعي للمبرمج (إسناد فني):
                      </span>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        {currentActiveThread.aiDiagnosis}
                      </p>
                    </div>
                  </div>
                )}

                {/* تصنيف المشكلة للموظف قبل الإرسال */}
                {!isProgrammer && (
                  <div className="px-4 py-2 bg-slate-900/70 border-b border-slate-800 flex items-center gap-2 overflow-x-auto text-xs">
                    <span className="text-[10px] text-slate-400 font-bold whitespace-nowrap">تشخيص البلاغ:</span>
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
                  {/* ترحيب إرشادي وتعليمي أولي */}
                  <div className="p-3.5 rounded-2xl bg-gradient-to-r from-indigo-950/50 via-slate-900 to-indigo-950/50 border border-indigo-500/30 text-right">
                    <div className="flex items-center gap-2 text-indigo-300 font-black text-xs">
                      <Sparkles className="w-4 h-4 text-cyan-400" />
                      <span>مرحباً بك في المحادثة الفنية المباشرة مع حيدر رحمن والمساعد الذكي</span>
                    </div>
                    <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                      يمكنك طرح أي استفسار حول استخدام النظام (مواقف الإكسل، الأتمتة والبريد، الإجازات، أو الإبلاغ عن أي خلل فني). المساعد الذكي يجيبك فوراً، ويتولى حيدر رحمن معالجة الأخطاء وإعادة التصميم مباشرة.
                    </p>

                    {/* مقترحات تعليمية سريعة للموظف بضغطة زر */}
                    {!isProgrammer && (
                      <div className="mt-3 pt-2.5 border-t border-slate-700/60">
                        <span className="text-[10px] font-bold text-slate-400 block mb-1.5">
                          💡 أسئلة شائعة وإرشادات فورية (انقر للإجابة):
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            onClick={() => handleSendQuickPrompt('كيف أرفع ملف إكسل لموقف المحطات والوكالات بدون أخطاء؟', 'data_error')}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] text-cyan-300 border border-slate-700 transition-all text-right"
                          >
                            📊 رفع إكسل المحطات والفرات الأوسط
                          </button>
                          <button
                            onClick={() => handleSendQuickPrompt('كيف يعمل مسار الأتمتة الحكومية للبريد والـ Word؟', 'inquiry')}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] text-indigo-300 border border-slate-700 transition-all text-right"
                          >
                            📝 دورة البريد ومسودة Word
                          </button>
                          <button
                            onClick={() => handleSendQuickPrompt('كيف أطلب إجازة وأتابع العلاوة من ملفي الشخصي؟', 'inquiry')}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] text-emerald-300 border border-slate-700 transition-all text-right"
                          >
                            👤 رصيد الإجازات والعلاوات
                          </button>
                          <button
                            onClick={() => handleSendQuickPrompt('يوجد عدم تطابق في أرقام الموقف المعني، يرجى التدقيق البرمجي', 'bug')}
                            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] text-rose-300 border border-slate-700 transition-all text-right"
                          >
                            🚨 الإبلاغ عن خلل في الحسابات
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {messages.length === 0 ? (
                    <div className="h-36 flex flex-col items-center justify-center text-slate-500 text-xs font-bold gap-2">
                      <Sparkles className="w-8 h-8 text-slate-600 animate-pulse" />
                      <span>لا توجد رسائل سابقة. اكتب استفسارك أو مشكلتك بالأسفل للبدء.</span>
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMe = msg.senderId === user?.uid;
                      const isSystem = msg.senderRole === 'system';
                      const isProgrammerMsg = msg.senderRole === 'programmer';
                      const isAssistantMsg = msg.senderRole === 'assistant' || msg.senderId === 'ai_assistant';

                      if (isSystem) {
                        return (
                          <div key={msg.id} className="flex justify-center my-2">
                            <span className="px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-[10px] text-cyan-400 font-black">
                              {msg.text}
                            </span>
                          </div>
                        );
                      }

                      // فقاعة المساعد الذكي AI
                      if (isAssistantMsg) {
                        return (
                          <div key={msg.id} className="flex flex-col items-start max-w-[92%] mr-auto">
                            <div className="flex items-center gap-1.5 mb-1 px-1 text-[10px] font-bold text-emerald-400">
                              <Bot className="w-3.5 h-3.5" />
                              <span>المساعد الذكي للدعم الفني (AI)</span>
                              <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[9px]">
                                رد تلقائي تعليمي
                              </span>
                            </div>

                            <div className="p-3.5 rounded-2xl bg-gradient-to-tr from-slate-900 via-emerald-950/40 to-slate-900 border border-emerald-500/30 text-slate-100 shadow-md rounded-br-none space-y-2">
                              <p className="text-xs sm:text-sm font-medium leading-relaxed whitespace-pre-wrap">
                                {msg.text}
                              </p>

                              {msg.suggestedSteps && msg.suggestedSteps.length > 0 && (
                                <div className="mt-2 pt-2 border-t border-slate-700/60 space-y-1">
                                  <span className="text-[10px] font-bold text-emerald-300 block">إرشادات مقترحة:</span>
                                  {msg.suggestedSteps.map((st: string, idx: number) => (
                                    <div key={idx} className="flex items-start gap-1.5 text-[11px] text-slate-300">
                                      <span className="text-emerald-400 font-bold">•</span>
                                      <span>{st}</span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 mt-2 pt-2 border-t border-slate-700/60">
                                  {msg.suggestedActions.map((act: any, idx: number) => (
                                    act.url ? (
                                      <a
                                        key={idx}
                                        href={act.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="px-2 py-0.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold flex items-center gap-1"
                                      >
                                        <span>{act.label}</span>
                                        <ExternalLink className="w-2.5 h-2.5" />
                                      </a>
                                    ) : null
                                  ))}
                                </div>
                              )}
                            </div>

                            <span className="text-[9px] text-slate-500 px-1 mt-1">
                              {msg.createdAt?.toDate ? msg.createdAt.toDate().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }) : 'الآن'}
                            </span>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMe ? 'items-start mr-auto' : 'items-end ml-auto'} max-w-[85%]`}
                        >
                          <div className="flex items-center gap-1.5 mb-1 px-1 text-[10px] font-bold text-slate-400">
                            <span>{msg.senderName}</span>
                            {isProgrammerMsg && (
                              <span className="px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[9px] font-black">
                                حيدر رحمن
                              </span>
                            )}
                          </div>

                          <div
                            className={`p-3.5 rounded-2xl shadow-md space-y-2 ${
                              isMe
                                ? 'bg-gradient-to-tr from-cyan-600 to-blue-600 text-white rounded-br-none'
                                : isProgrammerMsg
                                  ? 'bg-gradient-to-tr from-indigo-900/90 to-purple-900/90 border border-cyan-500/40 text-slate-100 rounded-bl-none'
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

                  {isAiAnswering && (
                    <div className="flex items-center gap-2 p-3 rounded-2xl bg-slate-800/60 border border-emerald-500/30 text-emerald-300 text-xs font-bold animate-pulse">
                      <Bot className="w-4 h-4 animate-spin" />
                      <span>المساعد الذكي يقوم بصياغة الإجابة والتشخيص البرمجي الفوري...</span>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>

                {/* مقترحات ردود سريعة للمبرمج بالذكاء الاصطناعي */}
                {isProgrammer && (
                  <div className="px-3 py-2 bg-slate-900 border-t border-slate-800 space-y-1">
                    <span className="text-[10px] font-black text-cyan-400 flex items-center gap-1">
                      <Zap className="w-3 h-3" />
                      <span>ردود سريعة ذكية للمبرمج (انقر للتعبئة الفورية):</span>
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {programmerQuickReplies.map((reply, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setNewMessage(reply)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-[10px] font-bold transition-all text-right truncate max-w-[280px]"
                          title={reply}
                        >
                          {reply}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* شريط الإدخال والإرسال */}
                <form onSubmit={handleSendMessage} className="p-3 bg-slate-800/90 border-t border-slate-700/80 space-y-2">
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
                      placeholder={
                        isProgrammer 
                          ? 'اكتب ردك البرمجي أو التوجيه الفني للموظف هنا...' 
                          : 'صف استفسارك أو مشكلتك (مثل: خطأ في رفع إكسل، أرقام الموقف لا تطابق...)'
                      }
                      className="flex-1 min-h-[42px] max-h-32 rounded-2xl bg-slate-900/90 border border-slate-700 p-2.5 text-xs sm:text-sm text-white placeholder-slate-400 outline-none focus:border-cyan-500 resize-none font-medium"
                      rows={1}
                    />

                    {/* زر الإرسال */}
                    <button
                      type="submit"
                      disabled={isSubmitting || (!newMessage.trim() && !attachmentImage)}
                      className="p-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white transition-all shadow-md shadow-cyan-500/20 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
                      title={isProgrammer ? 'إرسال الرد (حيدر رحمن)' : 'إرسال'}
                    >
                      <span className="hidden sm:inline text-xs font-black">
                        {isProgrammer ? 'إرسال رد حيدر رحمن' : 'إرسال'}
                      </span>
                      <Send className="w-4 h-4 rotate-180" />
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
