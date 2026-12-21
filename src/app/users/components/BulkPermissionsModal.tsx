'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { Users, X } from 'lucide-react';
import { DIVISION_PERM_BLUEPRINTS } from '@/lib/divisionStandardPermissions';

const safeStr = (val: any): string => {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return '';
};

export interface BulkPermissionsModalProps {
  mounted: boolean;
  showBulkModal: boolean;
  setShowBulkModal: (v: boolean) => void;
  bulkApplying: boolean;
  bulkMode: 'standardize' | 'copy';
  setBulkMode: (v: 'standardize' | 'copy') => void;
  bulkScope: 'all' | 'division' | 'selected';
  setBulkScope: (v: 'all' | 'division' | 'selected') => void;
  bulkDivisionKey: string;
  setBulkDivisionKey: (v: string) => void;
  bulkSourceUserId: string;
  setBulkSourceUserId: (v: string) => void;
  bulkIncludeNotifs: boolean;
  setBulkIncludeNotifs: (v: boolean) => void;
  bulkSelectedIds: string[];
  users: any[];
  handleApplyBulkPermissions: () => void;
}

export default function BulkPermissionsModal({
  mounted,
  showBulkModal,
  setShowBulkModal,
  bulkApplying,
  bulkMode,
  setBulkMode,
  bulkScope,
  setBulkScope,
  bulkDivisionKey,
  setBulkDivisionKey,
  bulkSourceUserId,
  setBulkSourceUserId,
  bulkIncludeNotifs,
  setBulkIncludeNotifs,
  bulkSelectedIds,
  users,
  handleApplyBulkPermissions,
}: BulkPermissionsModalProps) {
  if (!mounted || !showBulkModal) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5" dir="rtl" role="dialog" aria-modal="true" aria-label="تعميم الصلاحيات">
      <div className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col">
        <div className="px-5 py-4 bg-petrol-800 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Users className="w-6 h-6 text-gold-300" aria-hidden />
            <div>
              <h2 className="text-lg font-black">تعميم الصلاحيات وتنظيف الصلاحيات القديمة</h2>
              <p className="text-xs text-petrol-100">يُحفظ نهائياً في قاعدة البيانات ولا يعود للصلاحيات القديمة بعد التحديث</p>
            </div>
          </div>
          <button type="button" onClick={() => !bulkApplying && setShowBulkModal(false)} className="h-10 w-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* اختيار طريقة التعميم */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setBulkMode('standardize')}
              className={`p-4 rounded-2xl border-2 text-right transition-all ${bulkMode === 'standardize' ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30' : 'border-slate-200 dark:border-slate-700'}`}
            >
              <div className="text-base font-black text-slate-900 dark:text-white">صلاحيات الشعب القياسية + إزالة القديمة</div>
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-1">
                صلاحيات كاملة لكل موظفي الشعبة/الوحدة الرأسية، وحصر «متابعة موظفي الشعبة/الوحدة» بالمسؤول والوكيل فقط مع إزالة أي صلاحيات قديمة.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setBulkMode('copy')}
              className={`p-4 rounded-2xl border-2 text-right transition-all ${bulkMode === 'copy' ? 'border-petrol-600 bg-petrol-50 dark:bg-petrol-950/30' : 'border-slate-200 dark:border-slate-700'}`}
            >
              <div className="text-base font-black text-slate-900 dark:text-white">نسخ وتعميم صلاحيات حساب معيّن</div>
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-1">
                اختر حساباً جاهزاً وعمّم صلاحياته (وإشعاراته اختيارياً) على حساب واحد أو مجموعة محددة أو شعبة أو الكل.
              </p>
            </button>
          </div>

          {/* اختيار الحساب المصدر في وضع النسخ */}
          {bulkMode === 'copy' && (
            <div className="space-y-2">
              <label className="block text-sm font-black text-slate-800 dark:text-slate-100">الحساب المصدر (تُنسخ منه الصلاحيات)</label>
              <select
                value={bulkSourceUserId}
                onChange={(e) => setBulkSourceUserId(e.target.value)}
                className="w-full h-12 rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 text-sm font-bold text-slate-900 dark:text-white"
              >
                <option value="">— اختر الحساب المصدر —</option>
                {users.filter((u) => u.role !== 'admin').map((u) => {
                  const id = String(u.id || u.uid || u.username || '');
                  return (
                    <option key={id} value={id}>
                      {safeStr(u.name)} — {u.externalEntity || u.department || u.workplace || 'بدون جهة'} ({Object.keys(u.permissions || {}).length} صلاحية)
                    </option>
                  );
                })}
              </select>
              <label className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer pt-1">
                <input type="checkbox" checked={bulkIncludeNotifs} onChange={(e) => setBulkIncludeNotifs(e.target.checked)} className="w-4 h-4 accent-amber-500" />
                <span>تعميم أجراس الإشعارات (🔔) المفعّلة في الحساب المصدر أيضاً</span>
              </label>
            </div>
          )}

          {/* اختيار النطاق (الكل / شعبة / المحدد جزء أو واحد) */}
          <div className="space-y-2">
            <span className="block text-sm font-black text-slate-800 dark:text-slate-100">تطبيق التعميم على:</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setBulkScope('all')}
                className={`p-3 rounded-xl border-2 text-sm font-black ${bulkScope === 'all' ? 'border-petrol-600 bg-petrol-50 text-petrol-900 dark:bg-petrol-900/40 dark:text-petrol-100' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}
              >
                الكل (كافة كادر القسم)
              </button>
              <button
                type="button"
                onClick={() => setBulkScope('division')}
                className={`p-3 rounded-xl border-2 text-sm font-black ${bulkScope === 'division' ? 'border-petrol-600 bg-petrol-50 text-petrol-900 dark:bg-petrol-900/40 dark:text-petrol-100' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}
              >
                شعبة / وحدة محددة
              </button>
              <button
                type="button"
                onClick={() => setBulkScope('selected')}
                className={`p-3 rounded-xl border-2 text-sm font-black ${bulkScope === 'selected' ? 'border-amber-500 bg-amber-50 text-amber-950 dark:bg-amber-900/40 dark:text-amber-100' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}
              >
                المحدد فقط ({bulkSelectedIds.length})
              </button>
            </div>

            {bulkScope === 'division' && (
              <select
                value={bulkDivisionKey}
                onChange={(e) => setBulkDivisionKey(e.target.value)}
                className="w-full h-12 mt-2 rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 text-sm font-bold text-slate-900 dark:text-white"
              >
                {Object.values(DIVISION_PERM_BLUEPRINTS).map((bp) => (
                  <option key={bp.divisionKey} value={bp.divisionKey}>{bp.title}</option>
                ))}
              </select>
            )}

            {bulkScope === 'selected' && bulkSelectedIds.length === 0 && (
              <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
                لم تحدد أي حساب بعد — أغلق هذه النافذة وضع علامة صح (✓) بجانب حساب واحد أو عدة حسابات ثم اضغط «تعميم على المحدد».
              </p>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-900 dark:text-emerald-200 leading-relaxed">
            • لا يتم المساس بحسابات الجهات الخارجية أو حساب الأدمن أو مدير القسم.<br />
            • يتم إزالة جميع الصلاحيات القديمة والزائدة وحفظ الصلاحيات الجديدة نهائياً في قاعدة البيانات (`users_login` و `custom_user_perms`) بحيث لا تتغير عند عمل Refresh.
          </div>
        </div>

        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={bulkApplying}
            onClick={() => setShowBulkModal(false)}
            className="h-11 px-5 rounded-xl border-2 border-slate-300 dark:border-slate-600 text-sm font-black text-slate-700 dark:text-slate-200"
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={bulkApplying || (bulkScope === 'selected' && bulkSelectedIds.length === 0) || (bulkMode === 'copy' && !bulkSourceUserId)}
            onClick={handleApplyBulkPermissions}
            className="h-11 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black disabled:opacity-50 flex items-center gap-2 shadow-md"
          >
            {bulkApplying && <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />}
            <span>{bulkApplying ? 'جاري التعميم والحفظ...' : 'تطبيق وحفظ نهائياً'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
