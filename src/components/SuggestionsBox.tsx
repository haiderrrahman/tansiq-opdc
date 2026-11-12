'use client';

/**
 * صندوق اقتراحات تطوير النظام:
 *  - أي موظف (داخلي أو جهة خارجية) يرسل اقتراحاً مع نوعه والصفحة التي كان فيها، ويتابع حالة اقتراحاته ورد المبرمج.
 *  - المبرمج يرى كل الاقتراحات، يغيّر حالتها (جديد / قيد الدراسة / نُفّذ / مرفوض) ويرد عليها.
 * التخزين: developer_chats/opdc_system_suggestions/messages (مسار مفتوح أصلاً في قواعد Firestore للمحادثة).
 */

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { collection, addDoc, onSnapshot, query, orderBy, limit, updateDoc, doc, serverTimestamp, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Lightbulb, X, Send, CheckCircle2, Clock, XCircle, Search as SearchIcon, MessageSquareReply } from 'lucide-react';
import { describeError } from '@/lib/smartErrors';

const COL = ['developer_chats', 'opdc_system_suggestions', 'messages'] as const;

const CATEGORIES = [
  { id: 'improve', label: 'تحسين صفحة موجودة' },
  { id: 'new', label: 'ميزة جديدة' },
  { id: 'bug', label: 'مشكلة أو خطأ' },
  { id: 'design', label: 'الشكل والوضوح' },
  { id: 'speed', label: 'السرعة' },
  { id: 'other', label: 'أخرى' },
];

const STATUS: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
  new: { label: 'جديد', cls: 'bg-teal-100 text-teal-900 dark:bg-teal-900/40 dark:text-teal-100', icon: <Clock className="w-4 h-4" aria-hidden /> },
  reviewing: { label: 'قيد الدراسة', cls: 'bg-gold-100 text-gold-900 dark:bg-gold-900/40 dark:text-gold-100', icon: <SearchIcon className="w-4 h-4" aria-hidden /> },
  done: { label: 'نُفّذ', cls: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100', icon: <CheckCircle2 className="w-4 h-4" aria-hidden /> },
  rejected: { label: 'غير ممكن حالياً', cls: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100', icon: <XCircle className="w-4 h-4" aria-hidden /> },
};

const toMs = (v: any) => (v?.toMillis ? v.toMillis() : v?.seconds ? v.seconds * 1000 : typeof v === 'number' ? v : v ? new Date(v).getTime() : 0);
const fmt = (v: any) => {
  const ms = toMs(v);
  if (!ms) return 'الآن';
  try {
    return new Date(ms).toLocaleString('ar-IQ', { year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  } catch { return new Date(ms).toLocaleString(); }
};

type Props = {
  user: any;
  isProgrammer: boolean;
  compact?: boolean;
};

export default function SuggestionsBox({ user, isProgrammer, compact = true }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'send' | 'list'>('send');
  const [category, setCategory] = useState('improve');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sentOk, setSentOk] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState<any[]>([]);
  const [filter, setFilter] = useState<'all' | keyof typeof STATUS>('all');
  const [replyDraft, setReplyDraft] = useState<Record<string, string>>({});
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const uid = user?.uid || user?.id || '';

  useEffect(() => {
    if (!open || !uid) return;
    // الموظف يجلب اقتراحاته فقط؛ المبرمج يجلب الكل
    const q = isProgrammer
      ? query(collection(db, ...COL), orderBy('createdAt', 'desc'), limit(300))
      : query(collection(db, ...COL), where('uid', '==', uid), limit(100));
    const unsub = onSnapshot(q, (snap) => {
      const all = snap.docs.map((d) => ({ id: d.id, ...d.data() } as any));
      all.sort((a, b) => (toMs(b.createdAt) || b.createdAtMs || 0) - (toMs(a.createdAt) || a.createdAtMs || 0));
      setItems(all);
    }, () => { /* بلا اتصال */ });
    return () => unsub();
  }, [open, uid, isProgrammer]);

  useEffect(() => { if (open && isProgrammer) setTab('list'); }, [open, isProgrammer]);

  const submit = async () => {
    const t = text.trim();
    if (t.length < 5) { setError('اكتب الاقتراح بشكل أوضح (5 أحرف على الأقل).'); return; }
    setSending(true); setError('');
    try {
      await addDoc(collection(db, ...COL), {
        text: t,
        category,
        page: pathname || '',
        pageTitle: typeof document !== 'undefined' ? document.title : '',
        uid,
        name: user?.name || user?.displayName || '',
        username: user?.username || String(user?.email || '').split('@')[0],
        department: user?.department || user?.externalEntity || user?.workplace || '',
        device: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 160) : '',
        status: 'new',
        createdAt: serverTimestamp(),
        createdAtMs: Date.now(),
      });
      setText(''); setSentOk(true);
      window.setTimeout(() => setSentOk(false), 4000);
    } catch (e) {
      const d = describeError(e, 'إرسال الاقتراح');
      setError(`${d.title} — ${d.tip}`);
    } finally { setSending(false); }
  };

  const setStatus = async (id: string, status: string) => {
    try { await updateDoc(doc(db, ...COL, id), { status, statusAt: serverTimestamp() }); } catch { /* يظهر عبر التنبيه الذكي */ }
  };
  const sendReply = async (id: string) => {
    const r = (replyDraft[id] || '').trim();
    if (!r) return;
    try {
      await updateDoc(doc(db, ...COL, id), { reply: r, replyAt: serverTimestamp(), status: 'reviewing' });
      setReplyDraft((p) => ({ ...p, [id]: '' }));
    } catch { /* */ }
  };

  const visible = useMemo(() => items.filter((x) => filter === 'all' || (x.status || 'new') === filter), [items, filter]);
  const newCount = isProgrammer ? items.filter((x) => (x.status || 'new') === 'new').length : 0;

  const modal = open && mounted ? createPortal(
    <div className="fixed inset-0 z-[10020] bg-black/70 flex items-stretch sm:items-center justify-center sm:p-6" dir="rtl" role="dialog" aria-modal="true" aria-labelledby="sugg-title"
      onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
      <div className="w-full sm:max-w-2xl h-full sm:h-auto sm:max-h-[90vh] flex flex-col bg-[var(--bg-app)] dark:bg-slate-950 sm:rounded-3xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 bg-petrol-800 text-white shrink-0">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-xl bg-white/10 text-gold-300 flex items-center justify-center"><Lightbulb className="w-6 h-6" aria-hidden /></span>
            <div>
              <h2 id="sugg-title" className="text-xl font-black">اقتراحات تطوير النظام</h2>
              <p className="text-sm text-petrol-100">{isProgrammer ? 'كل الاقتراحات الواردة من الموظفين والجهات' : 'رأيك يساعدنا نطوّر النظام'}</p>
            </div>
          </div>
          <button type="button" aria-label="إغلاق" onClick={() => setOpen(false)} className="h-11 w-11 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"><X className="w-6 h-6" aria-hidden /></button>
        </div>

        <div role="tablist" className="grid grid-cols-2 gap-2 p-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
          {([['send', 'اقتراح جديد'], ['list', isProgrammer ? `الواردة${newCount ? ` (${newCount} جديد)` : ''}` : `اقتراحاتي (${items.length})`]] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id as any)}
              className={`h-12 rounded-xl border-2 text-base font-black ${tab === id ? 'bg-petrol-700 text-white border-petrol-700' : 'border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'}`}>{label}</button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {tab === 'send' ? (
            <>
              <fieldset>
                <legend className="text-base font-bold text-slate-900 dark:text-white mb-2">نوع الاقتراح</legend>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {CATEGORIES.map((c) => (
                    <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}
                      className={`min-h-[3rem] px-3 rounded-xl border-2 text-base font-bold ${category === c.id ? 'border-gold-500 bg-gold-50 text-gold-900 dark:bg-gold-900/30 dark:text-gold-100' : 'border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900'}`}>{c.label}</button>
                  ))}
                </div>
              </fieldset>
              <div>
                <label htmlFor="sugg-text" className="block text-base font-bold text-slate-900 dark:text-white mb-2">الاقتراح</label>
                <textarea id="sugg-text" value={text} onChange={(e) => setText(e.target.value)} rows={6} maxLength={2000}
                  placeholder="مثال: أتمنى إضافة زر لتصدير الموقف الشهري بصيغة PDF مباشرة من صفحة الشعبة."
                  className="w-full rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-4 text-base leading-7 text-slate-900 dark:text-white focus:outline-none focus:border-petrol-600" />
                <div className="flex justify-between text-sm text-slate-600 dark:text-slate-400 mt-1">
                  <span>تُرفق تلقائياً الصفحة الحالية: <span dir="ltr">{pathname}</span></span>
                  <span>{text.length}/2000</span>
                </div>
              </div>
              {error && <div role="alert" className="p-4 rounded-xl border-2 border-rose-300 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-800 text-base font-bold text-rose-900 dark:text-rose-100">{error}</div>}
              {sentOk && <div role="status" className="p-4 rounded-xl border-2 border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-800 text-base font-bold text-emerald-900 dark:text-emerald-100 flex items-center gap-2"><CheckCircle2 className="w-5 h-5" aria-hidden /> وصل اقتراحك للمبرمج. شكراً لك! تابع حالته من «اقتراحاتي».</div>}
              <button type="button" onClick={submit} disabled={sending || !text.trim()}
                className="w-full h-14 rounded-xl bg-petrol-700 hover:bg-petrol-800 disabled:opacity-60 text-white text-lg font-black flex items-center justify-center gap-2">
                {sending ? <span className="w-6 h-6 border-[3px] border-white border-t-transparent rounded-full animate-spin" aria-hidden /> : <Send className="w-5 h-5" aria-hidden />}
                {sending ? 'جارٍ الإرسال…' : 'إرسال الاقتراح'}
              </button>
            </>
          ) : (
            <>
              {isProgrammer && (
                <div className="flex flex-wrap gap-2">
                  {(['all', 'new', 'reviewing', 'done', 'rejected'] as const).map((f) => (
                    <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
                      className={`h-10 px-4 rounded-full border-2 text-sm font-bold ${filter === f ? 'bg-petrol-700 text-white border-petrol-700' : 'border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100'}`}>
                      {f === 'all' ? `الكل (${items.length})` : `${STATUS[f].label} (${items.filter((x) => (x.status || 'new') === f).length})`}
                    </button>
                  ))}
                </div>
              )}
              {visible.length === 0 ? (
                <div className="p-10 text-center rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-600 text-lg font-bold text-slate-700 dark:text-slate-300">لا توجد اقتراحات بعد.</div>
              ) : visible.map((x) => {
                const st = STATUS[x.status || 'new'] || STATUS.new;
                return (
                  <article key={x.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        {isProgrammer && <div className="text-base font-black text-slate-900 dark:text-white">{x.name || x.username || 'موظف'} <span className="text-sm font-bold text-slate-600 dark:text-slate-400">— {x.department || ''}</span></div>}
                        <div className="text-sm text-slate-600 dark:text-slate-400"><time>{fmt(x.createdAt || x.createdAtMs)}</time> · {CATEGORIES.find((c) => c.id === x.category)?.label || 'اقتراح'}{x.page ? ` · ${x.page}` : ''}</div>
                      </div>
                      <span className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-sm font-bold ${st.cls}`}>{st.icon}{st.label}</span>
                    </div>
                    <p className="text-base leading-7 text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words">{x.text}</p>
                    {x.reply && (
                      <div className="p-3 rounded-xl bg-petrol-50 dark:bg-petrol-900/40 border-r-4 border-petrol-600">
                        <div className="text-sm font-black text-petrol-900 dark:text-petrol-100 flex items-center gap-1"><MessageSquareReply className="w-4 h-4" aria-hidden /> رد المبرمج {x.replyAt && <span className="font-normal">· {fmt(x.replyAt)}</span>}</div>
                        <p className="text-base text-slate-900 dark:text-slate-100 mt-1 whitespace-pre-wrap">{x.reply}</p>
                      </div>
                    )}
                    {isProgrammer && (
                      <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(STATUS).map(([k, v]) => (
                            <button key={k} type="button" aria-pressed={(x.status || 'new') === k} onClick={() => setStatus(x.id, k)}
                              className={`h-10 px-3 rounded-lg border-2 text-sm font-bold ${(x.status || 'new') === k ? 'border-petrol-600 bg-petrol-50 text-petrol-900 dark:bg-petrol-900/40 dark:text-petrol-100' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}>{v.label}</button>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <label className="sr-only" htmlFor={`reply-${x.id}`}>الرد</label>
                          <input id={`reply-${x.id}`} value={replyDraft[x.id] || ''} onChange={(e) => setReplyDraft((p) => ({ ...p, [x.id]: e.target.value }))}
                            onKeyDown={(e) => { if (e.key === 'Enter') sendReply(x.id); }}
                            placeholder="اكتب رداً يصل للموظف…" className="flex-1 h-11 rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 text-base text-slate-900 dark:text-white focus:outline-none focus:border-petrol-600" />
                          <button type="button" onClick={() => sendReply(x.id)} className="h-11 px-4 rounded-xl bg-petrol-700 text-white font-black text-base">رد</button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  ) : null;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="اقتراحات تطوير النظام" title="اقتراح لتطوير النظام"
        className={`${compact ? 'p-1.5 sm:p-2' : 'px-3 py-2'} rounded-full flex items-center gap-1.5 border shadow-sm bg-white border-slate-200 text-gold-700 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-gold-300 dark:hover:bg-slate-700 active:scale-95`}>
        <Lightbulb className="w-4 h-4" aria-hidden />
        {!compact && <span className="text-sm font-bold">اقتراح</span>}
      </button>
      {modal}
    </>
  );
}
