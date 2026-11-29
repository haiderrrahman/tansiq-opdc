'use client';

/**
 * مصفوفة الصلاحيات: لكل صفحة أزرار حقيقية (عرض، إضافة، تعديل، حذف، استيراد، تصدير، طباعة، اعتماد) + جرس إشعار.
 * - القوالب السريعة (اطلاع / مدخل بيانات / مشرف / كامل) تملأ الأزرار دفعة واحدة.
 * - المستوى القديم (عرض/تعديل/حذف) يُشتق تلقائياً في صفحة الحسابات، فلا يتأثر أي فحص قديم.
 */

import React, { useMemo, useState, useDeferredValue } from 'react';
import { Bell, BellOff, Search, ShieldCheck, ShieldAlert, Trash2, ChevronDown, Layers } from 'lucide-react';
import {
  ACTION_PRESETS,
  ActionSet,
  PERM_ACTIONS,
  PermAction,
  actionsFromLevel,
  emptyActions,
  presetIdOf,
} from '@/lib/permissionActions';

type PermItem = { key: string; label: string; shortLabel?: string; indent?: number; icon?: React.ReactNode; isHeader?: boolean; sensitive?: boolean };
type PermGroup = { title: string; divisionKey?: string; permissions: PermItem[] };

type Props = {
  groups: PermGroup[];
  permissions: Record<string, string>;
  actions: Record<string, ActionSet>;
  notifications: Record<string, boolean>;
  onSetActions: (key: string, actions: Partial<ActionSet>) => void;
  onSetNotification: (key: string, value: boolean) => void;
  extraKeys?: string[];
  extraTitles?: Record<string, string>;
  allPagesGranted?: boolean;
};

const TONE: Record<string, { on: string; dot: string }> = {
  blue: { on: 'bg-blue-600 text-white border-blue-600', dot: 'bg-blue-500' },
  emerald: { on: 'bg-emerald-600 text-white border-emerald-600', dot: 'bg-emerald-500' },
  amber: { on: 'bg-amber-500 text-white border-amber-500', dot: 'bg-amber-500' },
  rose: { on: 'bg-rose-600 text-white border-rose-600', dot: 'bg-rose-500' },
  purple: { on: 'bg-purple-600 text-white border-purple-600', dot: 'bg-purple-500' },
  teal: { on: 'bg-teal-600 text-white border-teal-600', dot: 'bg-teal-500' },
  slate: { on: 'bg-slate-700 text-white border-slate-700', dot: 'bg-slate-500' },
  indigo: { on: 'bg-indigo-600 text-white border-indigo-600', dot: 'bg-indigo-500' },
};

const PRESET_STYLE: Record<string, string> = {
  none: 'text-slate-500',
  viewer: 'text-blue-600 dark:text-blue-400',
  entry: 'text-emerald-600 dark:text-emerald-400',
  supervisor: 'text-indigo-600 dark:text-indigo-400',
  full: 'text-rose-600 dark:text-rose-400',
};

const norm = (s: string) =>
  String(s || '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .trim();

function PermissionsMatrixInner({
  groups,
  permissions,
  actions,
  notifications,
  onSetActions,
  onSetNotification,
  extraKeys = [],
  extraTitles = {},
  allPagesGranted = false,
}: Props) {
  const [activeGroup, setActiveGroup] = useState<string>(groups[0]?.title || '');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [onlyGranted, setOnlyGranted] = useState(false);
  const [openPreset, setOpenPreset] = useState<string | null>(null);
  const [includeSensitiveInBulk, setIncludeSensitiveInBulk] = useState(false);

  const EXTRA_ID = '__extra__';

  const actionsOf = (key: string): ActionSet => {
    const lv = permissions[key];
    if (!lv || lv === 'none') return emptyActions();
    return actions[key] || actionsFromLevel(lv);
  };
  const granted = (key: string) => allPagesGranted || Boolean(permissions[key] && permissions[key] !== 'none');

  const groupStats = useMemo(() => {
    const m: Record<string, { total: number; granted: number }> = {};
    groups.forEach((g) => {
      const items = g.permissions.filter((p) => !p.isHeader);
      m[g.title] = { total: items.length, granted: items.filter((p) => granted(p.key)).length };
    });
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, permissions]);

  const totals = useMemo(() => {
    const keys = Object.keys(permissions).filter((k) => granted(k));
    return { pages: keys.length, bells: keys.filter((k) => notifications[k]).length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [permissions, notifications]);

  const q = norm(deferredQuery);
  const searching = q.length > 0;

  // الصفوف المعروضة: عند البحث تُعرض النتائج من كل الشعب
  const visibleSections: { title: string; items: PermItem[] }[] = useMemo(() => {
    const filterItem = (p: PermItem) => {
      if (p.isHeader) return !searching && !onlyGranted;
      if (onlyGranted && !granted(p.key)) return false;
      if (!searching) return true;
      return norm(p.label).includes(q) || norm(p.shortLabel || '').includes(q) || p.key.toLowerCase().includes(q);
    };
    if (searching) {
      return groups
        .map((g) => ({ title: g.title, items: g.permissions.filter(filterItem) }))
        .filter((s) => s.items.length > 0);
    }
    if (activeGroup === EXTRA_ID) return [];
    const g = groups.find((x) => x.title === activeGroup) || groups[0];
    return g ? [{ title: g.title, items: g.permissions.filter(filterItem) }] : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, activeGroup, q, onlyGranted, permissions]);

  const applyPresetTo = (keys: string[], presetId: string, bell?: boolean) => {
    const preset = ACTION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    keys.forEach((k) => {
      onSetActions(k, preset.actions);
      if (bell !== undefined && presetId !== 'none') onSetNotification(k, bell);
    });
  };

  const toggleAction = (key: string, action: PermAction) => {
    const cur = actionsOf(key);
    const next = { ...cur, [action]: !cur[action] } as ActionSet;
    // إلغاء العرض يلغي كل الأزرار
    if (action === 'view' && cur.view) {
      onSetActions(key, emptyActions());
      return;
    }
    onSetActions(key, next);
  };

  const renderRow = (p: PermItem, isExtra = false, subKeys: string[] = []) => {
    if (p.isHeader) {
      return (
        <div
          key={p.key}
          className="mt-3 mb-1 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/25 border border-amber-300/80 dark:border-amber-800/60 flex flex-wrap items-center justify-between gap-2"
        >
          <span className="text-sm font-black text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden />
            <span>{p.shortLabel || p.label}</span>
          </span>
          {subKeys.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {ACTION_PRESETS.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  title={`${pr.hint} — تطبيق على (${p.shortLabel || p.label}) فقط`}
                  onClick={() => applyPresetTo(subKeys, pr.id, pr.id === 'viewer' ? false : pr.id === 'none' ? undefined : true)}
                  className={`px-2 py-0.5 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-white dark:bg-slate-950 text-xs font-black hover:shadow ${PRESET_STYLE[pr.id]}`}
                >
                  {pr.label}
                </button>
              ))}
              <span className="mx-0.5 h-3.5 w-px bg-amber-300/70 dark:bg-amber-800" />
              <button
                type="button"
                title={`تفعيل إشعارات (${p.shortLabel || p.label})`}
                onClick={() => subKeys.filter(granted).forEach((k) => onSetNotification(k, true))}
                className="px-2 py-0.5 rounded-lg border border-amber-300 text-amber-700 dark:text-amber-300 bg-amber-100/70 dark:bg-amber-900/40 text-xs font-black flex items-center gap-1"
              >
                <Bell className="w-3 h-3" /> تفعيل
              </button>
              <button
                type="button"
                title={`إيقاف إشعارات (${p.shortLabel || p.label})`}
                onClick={() => subKeys.forEach((k) => onSetNotification(k, false))}
                className="px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 bg-white dark:bg-slate-950 text-xs font-black flex items-center gap-1"
              >
                <BellOff className="w-3 h-3" /> إيقاف
              </button>
            </div>
          )}
        </div>
      );
    }
    const a = actionsOf(p.key);
    const has = granted(p.key);
    const bell = Boolean(notifications[p.key]);
    const presetId = has ? presetIdOf(a) : 'none';
    const presetLabel = presetId ? ACTION_PRESETS.find((x) => x.id === presetId)?.label : 'مخصص';
    const indent = p.indent === 2 ? 'sm:mr-8' : p.indent === 1 ? 'sm:mr-4' : '';

    return (
      <div
        key={p.key}
        className={`group rounded-xl border p-2.5 transition-colors ${indent} ${has
          ? 'bg-white dark:bg-slate-900/70 border-indigo-200 dark:border-indigo-800/60 shadow-sm'
          : 'bg-slate-50/70 dark:bg-slate-900/30 border-slate-200/70 dark:border-slate-800'
          } ${isExtra ? 'border-dashed border-rose-300 dark:border-rose-800/60' : ''}`}
      >
        <div className="flex flex-col xl:flex-row xl:items-center gap-2">
          {/* اسم الصفحة */}
          <div className="flex items-center gap-2 min-w-0 xl:w-56 shrink-0">
            {p.icon && <span className="text-slate-400 shrink-0">{p.icon}</span>}
            <div className="min-w-0">
              <div className={`text-base font-black truncate ${has ? 'text-slate-800 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`} title={p.label}>
                {p.shortLabel || p.label}
              </div>
              {(searching || isExtra) && <div className="text-xs text-slate-400 truncate font-mono" dir="ltr">{p.key}</div>}
            </div>
          </div>

          {/* الأزرار */}
          <div className="flex flex-wrap items-center gap-1 flex-1">
            {PERM_ACTIONS.map((act) => {
              const on = a[act.key];
              return (
                <button
                  key={act.key}
                  type="button"
                  title={act.hint}
                  aria-pressed={on}
                  onClick={() => toggleAction(p.key, act.key)}
                  className={`px-2.5 py-1.5 rounded-lg text-sm font-black border transition-all active:scale-95 ${on
                    ? TONE[act.tone].on
                    : 'bg-white dark:bg-slate-950 text-slate-400 border-slate-200 dark:border-slate-700 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                >
                  {act.label}
                </button>
              );
            })}
          </div>

          {/* القالب + الجرس */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenPreset(openPreset === p.key ? null : p.key)}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-black ${PRESET_STYLE[presetId || ''] || 'text-amber-600'}`}
              >
                {presetLabel}
                <ChevronDown className="w-3 h-3" />
              </button>
              {openPreset === p.key && (
                <div className="absolute z-30 top-full mt-1 left-0 w-48 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1">
                  {ACTION_PRESETS.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => { onSetActions(p.key, pr.actions); setOpenPreset(null); }}
                      className="w-full text-right px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <div className={`text-sm font-black ${PRESET_STYLE[pr.id]}`}>{pr.label}</div>
                      <div className="text-xs text-slate-400">{pr.hint}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={!has}
              onClick={() => onSetNotification(p.key, !bell)}
              title={!has ? 'امنح الصفحة أولاً' : bell ? 'الإشعار مفعّل (انقر للإيقاف)' : 'الإشعار متوقف (انقر للتفعيل)'}
              className={`p-1.5 rounded-lg border transition-all ${!has
                ? 'opacity-30 cursor-not-allowed border-slate-200 dark:border-slate-800 text-slate-400'
                : bell
                  ? 'bg-amber-100 dark:bg-amber-500/20 border-amber-300 dark:border-amber-600 text-amber-600'
                  : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-400'
                }`}
            >
              {bell ? <Bell className="w-3.5 h-3.5 fill-amber-500" /> : <BellOff className="w-3.5 h-3.5" />}
            </button>
            {isExtra && (
              <button
                type="button"
                onClick={() => onSetActions(p.key, emptyActions())}
                title="سحب هذه الصلاحية"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-500/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const currentGroup = groups.find((g) => g.title === activeGroup);
  const allCurrentItems = (currentGroup?.permissions || []).filter((p) => !p.isHeader);
  const currentHasSensitive = allCurrentItems.some((p) => p.sensitive);
  const currentKeys = allCurrentItems
    .filter((p) => includeSensitiveInBulk || !p.sensitive)
    .map((p) => p.key);

  return (
    <div className="space-y-4" onClick={() => openPreset && setOpenPreset(null)}>
      {/* ترويسة وملخص */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60">
        <div>
          <h4 className="text-sm font-black text-slate-800 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-500" />
            صلاحيات الصفحات والأزرار
          </h4>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 leading-5">
            فعّل الأزرار المسموحة لكل صفحة، أو اختر قالباً جاهزاً. أي زر غير مفعّل يُخفى أو يُمنع فعلياً داخل الصفحة.
          </p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {PERM_ACTIONS.map((a) => (
              <span key={a.key} className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 dark:text-slate-400">
                <span className={`w-1.5 h-1.5 rounded-full ${TONE[a.tone].dot}`} />
                {a.label}: {a.hint}
              </span>
            ))}
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          <div className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center">
            <div className="text-lg font-black text-indigo-600 dark:text-indigo-400 leading-none">{totals.pages}</div>
            <div className="text-xs font-bold text-slate-500 mt-1">صفحة ممنوحة</div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-center">
            <div className="text-lg font-black text-amber-600 leading-none">{totals.bells}</div>
            <div className="text-xs font-bold text-slate-500 mt-1">إشعار مفعّل</div>
          </div>
        </div>
      </div>

      {/* بحث وتصفية */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن صفحة في كل الشعب..."
            className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-400"
          />
        </div>
        <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
          <input type="checkbox" checked={onlyGranted} onChange={(e) => setOnlyGranted(e.target.checked)} className="accent-indigo-600" />
          الممنوحة فقط
        </label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[230px_1fr] gap-4">
        {/* قائمة الشعب */}
        {!searching && (
          <nav className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
            {groups.map((g) => {
              const st = groupStats[g.title] || { total: 0, granted: 0 };
              const active = activeGroup === g.title;
              return (
                <button
                  key={g.title}
                  type="button"
                  onClick={() => setActiveGroup(g.title)}
                  className={`shrink-0 lg:w-full text-right px-3 py-2 rounded-xl border text-sm font-black flex items-center justify-between gap-2 transition-colors ${active
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-300'
                    }`}
                >
                  <span className="truncate max-w-[180px] lg:max-w-none">{g.title}</span>
                  <span className={`shrink-0 px-1.5 py-0.5 rounded-md text-xs ${active ? 'bg-white/20' : st.granted ? 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
                    {st.granted}/{st.total}
                  </span>
                </button>
              );
            })}
            {extraKeys.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveGroup(EXTRA_ID)}
                className={`shrink-0 lg:w-full text-right px-3 py-2 rounded-xl border text-sm font-black flex items-center justify-between gap-2 ${activeGroup === EXTRA_ID
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900'
                  }`}
              >
                <span className="flex items-center gap-1"><ShieldAlert className="w-3.5 h-3.5" /> صلاحيات قديمة</span>
                <span className="px-1.5 py-0.5 rounded-md text-xs bg-white/30">{extraKeys.length}</span>
              </button>
            )}
          </nav>
        )}

        <div className={`space-y-2 min-w-0 ${searching ? 'lg:col-span-2' : ''}`}>
          {/* إجراءات جماعية للشعبة */}
          {!searching && activeGroup !== EXTRA_ID && currentGroup && (
            <div className="flex flex-wrap items-center gap-1.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
              <span className="text-sm font-black text-slate-600 dark:text-slate-300 flex items-center gap-1 ml-1">
                <Layers className="w-3.5 h-3.5" /> تطبيق على كل صفحات الشعبة:
              </span>
              {ACTION_PRESETS.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  title={pr.hint}
                  onClick={() => applyPresetTo(currentKeys, pr.id, pr.id === 'viewer' ? false : pr.id === 'none' ? undefined : true)}
                  className={`px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-black hover:shadow ${PRESET_STYLE[pr.id]}`}
                >
                  {pr.label}
                </button>
              ))}
              <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-slate-700" />
              <button
                type="button"
                onClick={() => currentKeys.filter(granted).forEach((k) => onSetNotification(k, true))}
                className="px-2 py-1 rounded-lg border border-amber-300 text-amber-600 bg-amber-50 dark:bg-amber-950/30 text-sm font-black flex items-center gap-1"
              >
                <Bell className="w-3 h-3" /> تفعيل الإشعارات
              </button>
              <button
                type="button"
                onClick={() => currentKeys.forEach((k) => onSetNotification(k, false))}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 bg-white dark:bg-slate-950 text-sm font-black flex items-center gap-1"
              >
                <BellOff className="w-3 h-3" /> إيقافها
              </button>
              {currentHasSensitive && (
                <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 text-xs font-black text-amber-900 dark:text-amber-200 cursor-pointer select-none mr-auto">
                  <input
                    type="checkbox"
                    checked={includeSensitiveInBulk}
                    onChange={(e) => setIncludeSensitiveInBulk(e.target.checked)}
                    className="w-3.5 h-3.5 accent-amber-500"
                  />
                  <span>شامل متابعة موظفي الشعبة</span>
                </label>
              )}
            </div>
          )}

          {visibleSections.map((sec) => (
            <div key={sec.title} className="space-y-1.5">
              {searching && <div className="text-sm font-black text-indigo-600 dark:text-indigo-400 pt-2">{sec.title}</div>}
              {sec.items.map((p, idx) => {
                let subKeys: string[] = [];
                if (p.isHeader) {
                  for (let j = idx + 1; j < sec.items.length; j++) {
                    if (sec.items[j].isHeader) break;
                    subKeys.push(sec.items[j].key);
                  }
                }
                return renderRow(p, false, subKeys);
              })}
            </div>
          ))}

          {!searching && activeGroup === EXTRA_ID && (
            <div className="space-y-1.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900">
                <p className="text-sm text-rose-700 dark:text-rose-300 font-bold leading-5">
                  صلاحيات مسجلة على الحساب من نسخ سابقة ولا تظهر ضمن الشعب. أبقِ ما يحتاجه الموظف واسحب الباقي.
                </p>
                <button
                  type="button"
                  onClick={() => extraKeys.forEach((k) => onSetActions(k, emptyActions()))}
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-sm font-black flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> سحبها كلها
                </button>
              </div>
              {extraKeys.map((k) => renderRow({ key: k, label: extraTitles[k] || k, shortLabel: extraTitles[k] || k }, true))}
            </div>
          )}

          {visibleSections.length === 0 && activeGroup !== EXTRA_ID && (
            <div className="p-8 text-center text-xs font-bold text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
              لا توجد صفحات مطابقة
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const PermissionsMatrix = React.memo(PermissionsMatrixInner);
export default PermissionsMatrix;
