'use client';

/**
 * دردشة القسم: مراسلة بين كادر قسم التنسيق والمتابعة المركزي فقط.
 *  - محادثات خاصة بين موظفَين (dm_<uid1>_<uid2>)
 *  - مجموعة لكل شعبة/وحدة (grp_div_<الشعبة>) ومجموعة للقسم كاملاً (grp_dept)
 * البيانات: staff_chats/{chatId} (آخر رسالة والأعضاء) + staff_chats/{chatId}/messages (الرسائل)
 *           staff_chat_reads/{uid} (وقت آخر قراءة لكل محادثة)
 * السرعة: آخر 80 رسالة فقط لكل محادثة، وقائمة الزملاء تُحمَّل عند فتح الدردشة فقط.
 * الإشعار: بطاقة بنمط الواتساب + نغمة + إشعار نظام إذا كانت الصفحة بالخلفية.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection, doc, query, where, onSnapshot, orderBy, limit, serverTimestamp, setDoc, writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/modules/auth/AuthContext';
import { isCoordinationStaff, getExactCoordinationDivision, isProgrammerRole, isCoordinationDepartment, getRosterDivision } from '@/lib/departments';
import { buildQualityStaffRoster, readStaffCache } from '@/lib/qualityRoster';
import { compressDocumentScan } from '@/lib/imageCompression';
import { playChatTone } from '@/lib/chatSound';
import { X, Send, Search, Users, ArrowRight, ImagePlus, MessagesSquare, Building2, Loader2 } from 'lucide-react';

export const OPEN_STAFF_CHAT_EVENT = 'open-staff-chat';
export const STAFF_CHAT_UNREAD_EVENT = 'staff-chat-unread';

type Staff = { uid: string; name: string; division: string; jobTitle?: string; photo?: string };
type Chat = {
  id: string;
  type: 'dm' | 'group';
  title?: string;
  members?: string[];
  memberNames?: Record<string, string>;
  divisionKey?: string;
  lastMessage?: string;
  lastSenderId?: string;
  lastSenderName?: string;
  lastAtMs?: number;
};
type Msg = { id: string; text?: string; image?: string; senderId: string; senderName: string; at: number };

const DEPT_GROUP_ID = 'grp_dept';
const DEPT_GROUP_TITLE = 'قسم التنسيق والمتابعة المركزي (الكل)';
const slug = (s: string) => String(s || '').trim().replace(/[\s/\\.#$\[\]]+/g, '_').slice(0, 80);
const dmId = (a: string, b: string) => `dm_${[a, b].sort().join('_')}`;
const divGroupId = (division: string) => `grp_div_${slug(division)}`;

function dayLabel(ms: number): string {
  const d = new Date(ms);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const that = new Date(d); that.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - that.getTime()) / 86400000);
  if (diff === 0) return 'اليوم';
  if (diff === 1) return 'أمس';
  return d.toLocaleDateString('ar-IQ-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' });
}
const clock = (ms: number) => new Date(ms).toLocaleTimeString('ar-IQ-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
const initial = (name: string) => ((name || '').match(/[؀-ۿA-Za-z]/) || ['•'])[0];

export default function StaffChat() {
  const { user, profile } = useAuth() as any;
  const me = profile || user;
  const uid: string = user?.uid || '';
  const myName: string = String(me?.name || me?.displayName || me?.username || 'موظف');
  const isAdmin = isProgrammerRole(me) || me?.role === 'admin';
  const allowed = Boolean(uid) && (isAdmin || isCoordinationStaff(me));
  const myDivision = useMemo(
    () => {
      if (!allowed) return '';
      // شعبة حقيقية فقط (من الملاك أو مكان العمل)، بلا شعبة افتراضية
      const roster = getRosterDivision(me);
      if (roster) return getExactCoordinationDivision(roster, roster, me?.name, me?.username) || roster;
      const wp = String(me?.department || me?.workplace || '');
      return isCoordinationDepartment(wp) ? (getExactCoordinationDivision(wp, wp) || wp) : '';
    },
    [allowed, me?.department, me?.workplace, me?.name, me?.username]
  );

  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [chats, setChats] = useState<Record<string, Chat>>({});
  const [reads, setReads] = useState<Record<string, number>>({});
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [picking, setPicking] = useState(false);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<{ chatId: string; title: string; sender: string; text: string; time: string; key: number } | null>(null);

  const openRef = useRef(false); openRef.current = open;
  const chatsRef = useRef<Record<string, Chat>>({});
  const activeRef = useRef<string | null>(null); activeRef.current = activeId;
  const seenRef = useRef<Record<string, number>>({});
  const seededRef = useRef(false);
  const toastTimer = useRef<any>(null);
  const listEndRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const prevChatIdRef = useRef<string | null>(null);
  const prevMsgLenRef = useRef<number>(0);
  const chatOrderRef = useRef<string[]>([]);

  // فتح من زر الترويسة
  useEffect(() => {
    const h = (e: Event) => {
      setOpen(true);
      setPicking((p) => p || Object.keys(chatsRef.current).length === 0);
      const id = (e as CustomEvent).detail?.chatId;
      if (id) setActiveId(id);
    };
    window.addEventListener(OPEN_STAFF_CHAT_EVENT, h);
    return () => window.removeEventListener(OPEN_STAFF_CHAT_EVENT, h);
  }, []);

  // ── المجموعات المتاحة لي ──
  // محادثات فردية فقط (بطلب الإدارة): لا مجموعات
  const myGroupIds = useMemo(() => new Set<string>(), []);

  // ── قائمة المحادثات (خاصة + مجموعات) ──
  useEffect(() => {
    if (!allowed) return;
    const merged: Record<string, Chat> = {};
    let dms: Chat[] = [];
    let groups: Chat[] = [];
    const apply = () => {
      Object.keys(merged).forEach((k) => delete merged[k]);
      [...dms, ...groups].forEach((c) => { merged[c.id] = c; });
      const next = { ...merged };
      // إشعار بالرسائل الجديدة (بعد أول تحميل فقط)
      Object.values(next).forEach((c) => {
        const at = Number(c.lastAtMs || 0);
        const prev = seenRef.current[c.id] || 0;
        if (seededRef.current && at > prev && c.lastSenderId && c.lastSenderId !== uid) {
          const watching = openRef.current && activeRef.current === c.id && !document.hidden;
          if (!watching) notify(c);
          else playChatTone('pop');
        }
        seenRef.current[c.id] = Math.max(prev, at);
      });
      seededRef.current = true;
      chatsRef.current = next;
      setChats(next);
    };
    const toChat = (d: any): Chat => ({ id: d.id, ...(d.data() as any) });
    const u1 = onSnapshot(query(collection(db, 'staff_chats'), where('members', 'array-contains', uid)), (s) => {
      dms = s.docs.map(toChat).filter((c) => c.type === 'dm');
      apply();
    }, () => {});
    const u2 = () => {};
    const u3 = onSnapshot(doc(db, 'staff_chat_reads', uid), (s) => setReads((s.data() as any) || {}), () => {});
    return () => { u1(); u2(); u3(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allowed, uid, isAdmin, myGroupIds]);

  // ── قائمة الزملاء (تحميل فوري 0ms من كاش جدول الملاك ثم تحديث خفيف بالخلفية) ──
  useEffect(() => {
    if (!open || !allowed || staff) return;
    const cachedRoster = buildQualityStaffRoster(readStaffCache());
    if (cachedRoster.length > 0) {
      const quick: Staff[] = [];
      const seen = new Set<string>();
      cachedRoster.forEach((u: any) => {
        const id = String(u.uid || u.firestoreDocId || u.id || '').trim();
        if (!id || id === uid || u.isActive === false) return;
        const name = String(u.name || u.displayName || u.username || '').trim();
        if (!name) return;
        const key = String(u.username || name).toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        quick.push({
          uid: id,
          name,
          division: getExactCoordinationDivision(u.department, u.workplace, u.name, u.username) || String(u.department || ''),
          jobTitle: u.jobTitle || '',
          photo: u.photoURL || '',
        });
      });
      if (quick.length > 0) {
        setStaff(quick.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ar')));
      }
    }
    const unsub = onSnapshot(collection(db, 'users_login'), (s) => {
      const byKey = new Map<string, Staff>();
      s.docs.forEach((d) => {
        const u: any = d.data();
        const id = String(u.uid || d.id);
        if (!id || id === uid || u.isActive === false) return;
        const explicitExternal = u.accountType === 'external' || u.isExternalEntity === true;
        const isStaffMember = Boolean(getRosterDivision(u)) || u.accountType === 'internal' || isProgrammerRole(u) || (!explicitExternal && isCoordinationStaff(u));
        if (!isStaffMember || (explicitExternal && !getRosterDivision(u))) return;
        const name = String(u.name || u.displayName || u.username || '').trim();
        if (!name) return;
        const key = String(u.username || name).toLowerCase();
        if (byKey.has(key)) return;
        byKey.set(key, {
          uid: id,
          name,
          division: getExactCoordinationDivision(u.department, u.workplace, u.name, u.username) || String(u.department || ''),
          jobTitle: u.jobTitle || '',
          photo: u.photoURL || '',
        });
      });
      setStaff(Array.from(byKey.values()).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ar')));
    }, (err) => { console.warn('staff list load failed', err); setStaff((prev) => prev || []); });
    return () => unsub();
  }, [open, allowed, staff, uid]);

  // ── رسائل المحادثة المفتوحة ──
  useEffect(() => {
    if (!activeId) { setMessages([]); return; }
    setLoadingMsgs(true);
    const q = query(collection(db, 'staff_chats', activeId, 'messages'), orderBy('createdAt', 'desc'), limit(80));
    const unsub = onSnapshot(q, (s) => {
      const list: Msg[] = s.docs.map((d) => {
        const x: any = d.data({ serverTimestamps: 'estimate' });
        const at = x.createdAt?.toMillis ? x.createdAt.toMillis() : Number(x.clientAt || 0);
        return { id: d.id, text: x.text, image: x.image, senderId: x.senderId, senderName: x.senderName, at };
      }).sort((a, b) => a.at - b.at);
      setMessages(list);
      setLoadingMsgs(false);
    }, () => setLoadingMsgs(false));
    return () => unsub();
  }, [activeId]);

  // ── تعليم المحادثة كمقروءة ──
  const markRead = useCallback((chatId: string) => {
    if (!uid || !chatId) return;
    const at = Date.now();
    setReads((r) => ({ ...r, [chatId]: at }));
    setDoc(doc(db, 'staff_chat_reads', uid), { [chatId]: at }, { merge: true }).catch(() => {});
  }, [uid]);

  useEffect(() => {
    if (!open || !activeId || document.hidden) return;
    const c = chats[activeId];
    if (c && Number(c.lastAtMs || 0) > (reads[activeId] || 0)) markRead(activeId);
  }, [open, activeId, chats, reads, markRead]);

  // التمرير الذكي: يحافظ على مكان التمرير ولا يصعد للأعلى أبداً
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const isSwitched = prevChatIdRef.current !== activeId;
    if (isSwitched) {
      prevChatIdRef.current = activeId;
      prevMsgLenRef.current = messages.length;
      el.scrollTop = el.scrollHeight;
      return;
    }
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    if (messages.length > prevMsgLenRef.current && nearBottom) {
      el.scrollTop = el.scrollHeight;
    }
    prevMsgLenRef.current = messages.length;
  }, [messages, activeId]);

  // ── عدد غير المقروء (لزر الترويسة) ──
  const unreadIds = useMemo(() => Object.values(chats)
    .filter((c) => c.lastSenderId && c.lastSenderId !== uid && Number(c.lastAtMs || 0) > (reads[c.id] || 0))
    .map((c) => c.id), [chats, reads, uid]);
  useEffect(() => {
    try { window.dispatchEvent(new CustomEvent(STAFF_CHAT_UNREAD_EVENT, { detail: { count: unreadIds.length } })); } catch { /* */ }
  }, [unreadIds.length]);

  // ── عنوان المحادثة ──
  const chatTitle = useCallback((c: Chat | undefined, id: string): string => {
    if (id === DEPT_GROUP_ID) return DEPT_GROUP_TITLE;
    if (c?.type === 'group' || id.startsWith('grp_')) return c?.title || 'مجموعة';
    const other = (c?.members || []).find((m) => m !== uid);
    return (other && c?.memberNames?.[other]) || staff?.find((s) => s.uid === other)?.name || 'زميل';
  }, [uid, staff]);

  // ── الإشعار بنمط الواتساب ──
  const notify = (c: Chat) => {
    const title = chatTitle(c, c.id);
    const body = c.lastMessage || 'رسالة جديدة';
    const sender = c.lastSenderName || 'زميل';
    playChatTone('received');
    setToast({ chatId: c.id, title, sender, text: body, time: clock(Number(c.lastAtMs || Date.now())), key: Date.now() });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 7000);
    if (document.hidden) {
      try {
        if ('Notification' in window && Notification.permission === 'granted') {
          const n = new Notification(c.type === 'group' ? `${sender} • ${title}` : sender, {
            body: body.length > 140 ? body.slice(0, 140) + '…' : body,
            icon: '/icons/icon-192.png', tag: `opdc-staff-${c.id}`, renotify: true, dir: 'rtl', lang: 'ar',
          } as any);
          n.onclick = () => { window.focus(); setOpen(true); setActiveId(c.id); n.close(); };
        }
      } catch { /* */ }
    }
  };

  // طلب إذن إشعارات النظام عند أول فتح
  useEffect(() => {
    if (!open || !('Notification' in window)) return;
    try {
      if (Notification.permission === 'default' && !localStorage.getItem('opdc_staff_chat_notif_asked')) {
        localStorage.setItem('opdc_staff_chat_notif_asked', '1');
        Notification.requestPermission().catch(() => {});
      }
    } catch { /* */ }
  }, [open]);

  // ── الإرسال الفوري (تحديث تفاؤلي لحظي 0ms قبل اكتمال الشبكة لمنع أي تأخير في الدردشة) ──
  const send = async (payload: { text?: string; image?: string }) => {
    if (!activeId) return;
    const content = (payload.text || '').trim();
    if (!content && !payload.image) return;

    const chatId = activeId;
    const existing = chats[chatId];
    const isGroup = chatId.startsWith('grp_');
    const nowMs = Date.now();
    const msgRef = doc(collection(db, 'staff_chats', chatId, 'messages'));
    const optimisticMsg: Msg = {
      id: msgRef.id,
      text: content || '',
      ...(payload.image ? { image: payload.image } : {}),
      senderId: uid,
      senderName: myName,
      at: nowMs,
    };

    // 1. إفراغ الحقل وإظهار الرسالة فوراً دون انتظار السيرفر
    if (!payload.image) setText('');
    setMessages((prev) => (prev.some((m) => m.id === optimisticMsg.id) ? prev : [...prev, optimisticMsg]));
    seenRef.current[chatId] = nowMs;
    setChats((prev) => ({
      ...prev,
      [chatId]: {
        ...(prev[chatId] || { id: chatId, type: isGroup ? 'group' : 'dm' }),
        lastMessage: content ? content.slice(0, 200) : '📷 صورة',
        lastSenderId: uid,
        lastSenderName: myName,
        lastAtMs: nowMs,
      },
    }));
    playChatTone('sent');
    inputRef.current?.focus({ preventScroll: true });

    // 2. الحفظ الفعلي بالخلفية
    try {
      const batch = writeBatch(db);
      batch.set(msgRef, {
        text: content || '',
        ...(payload.image ? { image: payload.image } : {}),
        senderId: uid,
        senderName: myName,
        createdAt: serverTimestamp(),
        clientAt: nowMs,
      });
      const chatData: Record<string, any> = {
        type: isGroup ? 'group' : 'dm',
        lastMessage: content ? content.slice(0, 200) : '📷 صورة',
        lastSenderId: uid,
        lastSenderName: myName,
        lastAtMs: nowMs,
        updatedAt: serverTimestamp(),
      };
      if (isGroup) {
        chatData.title = existing?.title || (chatId === DEPT_GROUP_ID ? DEPT_GROUP_TITLE : `مجموعة ${myDivision}`);
        if (chatId !== DEPT_GROUP_ID) chatData.divisionKey = existing?.divisionKey || myDivision;
      } else {
        const members = existing?.members || pendingDmRef.current?.members || [];
        chatData.members = members;
        chatData.memberNames = { ...(existing?.memberNames || {}), ...(pendingDmRef.current?.memberNames || {}), [uid]: myName };
      }
      batch.set(doc(db, 'staff_chats', chatId), chatData, { merge: true });
      await batch.commit();
      markRead(chatId);
    } catch (e) {
      console.warn('staff chat send failed', e);
      setMessages((prev) => prev.filter((m) => m.id !== optimisticMsg.id));
      if (!payload.image) setText(content);
      try { (await import('@/components/UIProvider')).globalShowAlert('لم تُرسل الرسالة. تحقق من الإنترنت ثم أعد المحاولة.', 'error'); } catch { /* */ }
    }
  };

  const pendingDmRef = useRef<{ members: string[]; memberNames: Record<string, string> } | null>(null);
  const startDm = (s: Staff) => {
    const id = dmId(uid, s.uid);
    pendingDmRef.current = { members: [uid, s.uid].sort(), memberNames: { [uid]: myName, [s.uid]: s.name } };
    setChats((prev) => prev[id] ? prev : { ...prev, [id]: { id, type: 'dm', members: [uid, s.uid].sort(), memberNames: { [uid]: myName, [s.uid]: s.name } } });
    setPicking(false);
    setSearch('');
    setActiveId(id);
  };

  const onPickImage = async (f: File | undefined) => {
    if (!f) return;
    try {
      const dataUrl = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(f); });
      const small = await compressDocumentScan(dataUrl);
      if (small.length > 900_000) throw new Error('large');
      await send({ text: text.trim(), image: small });
    } catch {
      try { (await import('@/components/UIProvider')).globalShowAlert('الصورة كبيرة جداً، اختر صورة أصغر.', 'error'); } catch { /* */ }
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  // ── ترتيب قائمة المحادثات مع الحفاظ على مكان المحادثة وعدم قفزها للأعلى عند إرسال رسالة ──
  const list = useMemo(() => {
    const all: Record<string, Chat> = { ...chats };
    myGroupIds.forEach((id) => {
      if (!all[id]) all[id] = { id, type: 'group', title: id === DEPT_GROUP_ID ? DEPT_GROUP_TITLE : `مجموعة ${myDivision}` };
    });
    const items = Object.values(all).filter((c) => c.type === 'dm' || c.id.startsWith('dm_'));
    if (chatOrderRef.current.length === 0 && items.length > 0) {
      const initialSorted = [...items].sort((a, b) => {
        const ga = a.type === 'group' ? 1 : 0; const gb = b.type === 'group' ? 1 : 0;
        if (!a.lastAtMs && !b.lastAtMs) return gb - ga;
        return Number(b.lastAtMs || 0) - Number(a.lastAtMs || 0);
      });
      chatOrderRef.current = initialSorted.map((c) => c.id);
      return initialSorted;
    }
    const byId = new Map<string, Chat>(items.map((c) => [c.id, c]));
    const ordered: Chat[] = [];
    chatOrderRef.current.forEach((id) => {
      const c = byId.get(id);
      if (c) {
        ordered.push(c);
        byId.delete(id);
      }
    });
    const newOnes = Array.from(byId.values()).sort((a, b) => Number(b.lastAtMs || 0) - Number(a.lastAtMs || 0));
    const finalOrder = [...newOnes, ...ordered];
    chatOrderRef.current = finalOrder.map((c) => c.id);
    return finalOrder;
  }, [chats, myGroupIds, myDivision]);

  // بحث لا يتأثر بالهمزات والتاء المربوطة والألف المقصورة (احمد = أحمد)
  const filteredStaff = useMemo(() => {
    const norm = (x: string) => String(x || '').replace(/[إأآٱا]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u065F\u0670]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    const q = norm(search);
    const base = staff || [];
    return q ? base.filter((s) => norm(s.name).includes(q) || norm(s.division).includes(q) || norm(s.jobTitle || '').includes(q)) : base;
  }, [staff, search]);

  if (!allowed) return null;

  const active = activeId ? (chats[activeId] || list.find((c) => c.id === activeId)) : undefined;
  const activeTitle = activeId ? chatTitle(active, activeId) : '';
  const activeIsGroup = Boolean(activeId?.startsWith('grp_'));

  return (
    <>
      {/* إشعار بنمط الواتساب */}
      {toast && (
        <div key={toast.key} role="alert" dir="rtl"
          className="fixed z-[999998] top-[max(0.75rem,env(safe-area-inset-top))] inset-x-3 sm:inset-x-auto sm:left-5 sm:w-[24rem] animate-in slide-in-from-top-4 fade-in duration-300 print:hidden"
          onMouseEnter={() => toastTimer.current && clearTimeout(toastTimer.current)}
          onMouseLeave={() => { toastTimer.current = setTimeout(() => setToast(null), 3000); }}>
          <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#111b21] shadow-2xl ring-1 ring-black/10 dark:ring-white/10">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-[#008069] text-white">
              <MessagesSquare className="w-4 h-4" aria-hidden />
              <span className="text-[12px] font-black flex-1">دردشة القسم • رسالة جديدة</span>
              <span className="text-[11px] font-bold opacity-90 tabular-nums">{toast.time}</span>
              <button type="button" onClick={() => setToast(null)} aria-label="إغلاق" className="h-7 w-7 rounded-full flex items-center justify-center hover:bg-white/15"><X className="w-4 h-4" aria-hidden /></button>
            </div>
            <button type="button" onClick={() => { setOpen(true); setActiveId(toast.chatId); setToast(null); }}
              className="w-full flex items-start gap-3 px-3 py-3 text-right hover:bg-slate-50 dark:hover:bg-white/5">
              <span className="w-11 h-11 shrink-0 rounded-full bg-[#25d366] text-white flex items-center justify-center text-base font-black" aria-hidden>{initial(toast.sender)}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-black text-slate-900 dark:text-[#e9edef] truncate">{toast.sender}</span>
                {toast.title !== toast.sender && <span className="block text-[12px] font-bold text-[#008069] dark:text-[#25d366] truncate">{toast.title}</span>}
                <span className="block mt-1 text-[14px] leading-snug text-slate-700 dark:text-[#d1d7db] line-clamp-2">{toast.text}</span>
              </span>
            </button>
            <div className="flex border-t border-slate-200 dark:border-white/10">
              <button type="button" onClick={() => { setOpen(true); setActiveId(toast.chatId); setToast(null); setTimeout(() => inputRef.current?.focus(), 250); }}
                className="flex-1 h-11 text-[14px] font-black text-[#008069] dark:text-[#25d366] hover:bg-slate-50 dark:hover:bg-white/5">رد</button>
              <span className="w-px bg-slate-200 dark:bg-white/10" aria-hidden />
              <button type="button" onClick={() => setToast(null)} className="flex-1 h-11 text-[14px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5">تجاهل</button>
            </div>
            <span aria-hidden className="absolute bottom-0 right-0 h-[3px] bg-[#25d366]" style={{ animation: 'opdc-toast-countdown 7s linear forwards' }} />
          </div>
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-[9990] flex items-stretch sm:items-center justify-center sm:p-4 bg-black/50 print:hidden" dir="rtl" role="dialog" aria-modal="true" aria-label="دردشة القسم"
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
          <div className="w-full sm:max-w-5xl h-[100dvh] sm:h-[86vh] bg-white dark:bg-[#111b21] sm:rounded-3xl overflow-hidden shadow-2xl flex">

            {/* ── قائمة المحادثات ── */}
            <aside className={`${activeId ? 'hidden md:flex' : 'flex'} w-full md:w-[22rem] shrink-0 flex-col border-l border-slate-200 dark:border-white/10`}>
              <div className="flex items-center gap-2 px-3 py-3 bg-petrol-800 text-white pt-[max(0.75rem,env(safe-area-inset-top))]">
                <MessagesSquare className="w-6 h-6 text-gold-300" aria-hidden />
                <h2 className="flex-1 text-lg font-black">دردشة القسم</h2>
                <button type="button" onClick={() => setPicking((v) => !v)} className="h-10 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-black">
                  {picking ? 'المحادثات' : '+ محادثة جديدة'}
                </button>
                <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق" className="h-10 w-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"><X className="w-5 h-5" aria-hidden /></button>
              </div>

              {picking ? (
                <div className="flex-1 min-h-0 flex flex-col">
                  <div className="p-3">
                    <div className="relative">
                      <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" aria-hidden />
                      <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث باسم الزميل أو الشعبة"
                        className="w-full h-11 pr-9 pl-3 rounded-xl border-2 border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#202c33] text-base font-bold text-slate-900 dark:text-white focus:outline-none focus:border-petrol-600" />
                    </div>
                  </div>
                  <ul className="flex-1 overflow-y-auto overscroll-contain px-2 pb-3">
                    {staff === null && <li className="p-6 text-center"><Loader2 className="w-6 h-6 animate-spin inline text-petrol-600" aria-hidden /></li>}
                    {filteredStaff.map((s) => (
                      <li key={s.uid}>
                        <button type="button" onClick={() => startDm(s)} className="w-full flex items-center gap-3 p-2.5 rounded-xl text-right hover:bg-slate-100 dark:hover:bg-white/5">
                          {s.photo
                            ? <img src={s.photo} alt="" className="w-11 h-11 rounded-full object-cover shrink-0" />
                            : <span className="w-11 h-11 rounded-full bg-petrol-100 dark:bg-petrol-900 text-petrol-800 dark:text-petrol-100 flex items-center justify-center font-black shrink-0" aria-hidden>{initial(s.name)}</span>}
                          <span className="min-w-0">
                            <span className="block text-[15px] font-black text-slate-900 dark:text-white truncate">{s.name}</span>
                            <span className="block text-[12px] font-bold text-slate-600 dark:text-slate-300 truncate">{s.division || s.jobTitle || '—'}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                    {staff && filteredStaff.length === 0 && <li className="p-6 text-center text-sm font-bold text-slate-600 dark:text-slate-300">لا يوجد زميل مطابق</li>}
                  </ul>
                </div>
              ) : (
                <ul style={{ overflowAnchor: 'none' }} className="flex-1 overflow-y-auto overscroll-contain">
                  {list.length === 0 && (
                    <li className="p-8 text-center">
                      <p className="text-base font-black text-slate-800 dark:text-slate-100">لا توجد محادثات بعد</p>
                      <button type="button" onClick={() => setPicking(true)} className="mt-3 h-11 px-5 rounded-xl bg-[#008069] text-white font-black">ابدأ محادثة مع زميل</button>
                    </li>
                  )}
                  {list.map((c) => {
                    const title = chatTitle(c, c.id);
                    const unread = c.lastSenderId && c.lastSenderId !== uid && Number(c.lastAtMs || 0) > (reads[c.id] || 0);
                    const isGroup = c.type === 'group' || c.id.startsWith('grp_');
                    return (
                      <li key={c.id}>
                        <button type="button" onClick={() => setActiveId(c.id)}
                          className={`w-full flex items-center gap-3 px-3 py-3 text-right border-b border-slate-100 dark:border-white/5 ${activeId === c.id ? 'bg-slate-100 dark:bg-[#2a3942]' : 'hover:bg-slate-50 dark:hover:bg-white/5'}`}>
                          <span className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 font-black ${isGroup ? 'bg-gold-100 text-gold-800 dark:bg-gold-900/40 dark:text-gold-200' : 'bg-petrol-100 text-petrol-800 dark:bg-petrol-900 dark:text-petrol-100'}`} aria-hidden>
                            {isGroup ? (c.id === DEPT_GROUP_ID ? <Building2 className="w-6 h-6" /> : <Users className="w-6 h-6" />) : initial(title)}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-2">
                              <span className="text-[15px] font-black text-slate-900 dark:text-[#e9edef] truncate">{title}</span>
                              {c.lastAtMs ? <span className={`text-[11px] font-bold shrink-0 tabular-nums ${unread ? 'text-[#25d366]' : 'text-slate-500'}`}>{dayLabel(c.lastAtMs) === 'اليوم' ? clock(c.lastAtMs) : dayLabel(c.lastAtMs)}</span> : null}
                            </span>
                            <span className="flex items-center justify-between gap-2 mt-0.5">
                              <span className={`text-[13px] truncate ${unread ? 'font-black text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}>
                                {c.lastMessage ? `${isGroup && c.lastSenderName ? (c.lastSenderId === uid ? 'أنت: ' : `${c.lastSenderName.split(' ')[0]}: `) : (c.lastSenderId === uid ? 'أنت: ' : '')}${c.lastMessage}` : 'ابدأ المحادثة'}
                              </span>
                              {unread && <span className="w-3 h-3 rounded-full bg-[#25d366] shrink-0" aria-label="غير مقروءة" />}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </aside>

            {/* ── المحادثة المفتوحة ── */}
            <section className={`${activeId ? 'flex' : 'hidden md:flex'} flex-1 min-w-0 flex-col bg-[#efeae2] dark:bg-[#0b141a]`}>
              {!activeId ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center p-8">
                  <MessagesSquare className="w-14 h-14 text-petrol-600/60" aria-hidden />
                  <p className="text-lg font-black text-slate-800 dark:text-slate-100">اختر محادثة أو ابدأ محادثة جديدة مع زميل</p>
                  <p className="text-sm text-slate-600 dark:text-slate-300">محادثات فردية بين كادر قسم التنسيق والمتابعة المركزي فقط</p>
                </div>
              ) : (
                <>
                  <header className="flex items-center gap-3 px-3 py-2.5 bg-white dark:bg-[#202c33] border-b border-slate-200 dark:border-white/10 pt-[max(0.625rem,env(safe-area-inset-top))] md:pt-2.5">
                    <button type="button" onClick={() => setActiveId(null)} aria-label="رجوع للمحادثات" className="md:hidden h-10 w-10 rounded-xl flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/10"><ArrowRight className="w-5 h-5" aria-hidden /></button>
                    <span className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 font-black ${activeIsGroup ? 'bg-gold-100 text-gold-800 dark:bg-gold-900/40 dark:text-gold-200' : 'bg-petrol-100 text-petrol-800 dark:bg-petrol-900 dark:text-petrol-100'}`} aria-hidden>
                      {activeIsGroup ? <Users className="w-5 h-5" /> : initial(activeTitle)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-base font-black text-slate-900 dark:text-[#e9edef] truncate">{activeTitle}</div>
                      <div className="text-[12px] font-bold text-slate-500 dark:text-slate-400">{activeIsGroup ? 'مجموعة' : 'محادثة خاصة'}</div>
                    </div>
                    <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق" className="hidden md:flex h-10 w-10 rounded-xl items-center justify-center hover:bg-slate-100 dark:hover:bg-white/10"><X className="w-5 h-5" aria-hidden /></button>
                  </header>

                  <div ref={scrollerRef} style={{ overflowAnchor: 'none' }} className="flex-1 overflow-y-auto overscroll-contain px-3 sm:px-6 py-3 space-y-1">
                    {loadingMsgs && messages.length === 0 && <div className="py-10 text-center"><Loader2 className="w-6 h-6 animate-spin inline text-petrol-600" aria-hidden /></div>}
                    {!loadingMsgs && messages.length === 0 && <p className="py-10 text-center text-sm font-bold text-slate-600 dark:text-slate-300">لا توجد رسائل بعد. اكتب أول رسالة.</p>}
                    {messages.map((m, i) => {
                      const mine = m.senderId === uid;
                      const prev = messages[i - 1];
                      const newDay = !prev || dayLabel(prev.at) !== dayLabel(m.at);
                      const showName = activeIsGroup && !mine && (!prev || prev.senderId !== m.senderId || newDay);
                      return (
                        <React.Fragment key={m.id}>
                          {newDay && (
                            <div className="flex justify-center py-2">
                              <span className="px-3 py-1 rounded-lg bg-white/90 dark:bg-[#182229] text-[12px] font-bold text-slate-600 dark:text-slate-300 shadow-sm">{dayLabel(m.at)}</span>
                            </div>
                          )}
                          <div className={`flex ${mine ? 'justify-start' : 'justify-end'}`}>
                            <div className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-3 py-1.5 shadow-sm ${mine ? 'bg-[#d9fdd3] dark:bg-[#005c4b] rounded-tr-sm' : 'bg-white dark:bg-[#202c33] rounded-tl-sm'}`}>
                              {showName && <div className="text-[12px] font-black text-[#008069] dark:text-[#53bdeb] mb-0.5">{m.senderName}</div>}
                              {m.image && <img src={m.image} alt="صورة مرسلة" className="rounded-xl max-h-72 w-auto my-1 cursor-zoom-in" onClick={() => window.open(m.image, '_blank')} />}
                              {m.text && <p className="text-[15px] leading-relaxed text-slate-900 dark:text-[#e9edef] whitespace-pre-wrap break-words">{m.text}</p>}
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 text-left tabular-nums mt-0.5">{clock(m.at || Date.now())}</div>
                            </div>
                          </div>
                        </React.Fragment>
                      );
                    })}
                    <div ref={listEndRef} />
                  </div>

                  <form className="flex items-end gap-2 p-2 sm:p-3 bg-white dark:bg-[#202c33] border-t border-slate-200 dark:border-white/10 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
                    onSubmit={(e) => { e.preventDefault(); send({ text }); }}>
                    <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onPickImage(e.target.files?.[0])} />
                    <button type="button" onClick={() => fileRef.current?.click()} aria-label="إرسال صورة" className="h-11 w-11 shrink-0 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10">
                      <ImagePlus className="w-5 h-5" aria-hidden />
                    </button>
                    <textarea ref={inputRef} rows={1} value={text} onChange={(e) => setText(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send({ text }); } }}
                      placeholder="اكتب رسالة" aria-label="نص الرسالة"
                      className="flex-1 min-h-[44px] max-h-36 resize-none rounded-2xl px-4 py-2.5 bg-slate-100 dark:bg-[#2a3942] text-base text-slate-900 dark:text-[#e9edef] focus:outline-none" />
                    <button type="submit" disabled={sending || !text.trim()} aria-label="إرسال"
                      className="h-11 w-11 shrink-0 rounded-full bg-[#008069] hover:bg-[#006e5a] disabled:opacity-50 text-white flex items-center justify-center">
                      {sending ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden /> : <Send className="w-5 h-5 -scale-x-100" aria-hidden />}
                    </button>
                  </form>
                </>
              )}
            </section>
          </div>
        </div>
      )}
    </>
  );
}
