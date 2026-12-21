'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Building, Check, Edit, Plus, Search, Trash2, X } from 'lucide-react';

export interface CommissionsManagerModalProps {
  mounted: boolean;
  showCommissionsManager: boolean;
  setShowCommissionsManager: (v: boolean) => void;
  headquartersCommissions: string[];
  newCommissionInput: string;
  setNewCommissionInput: (v: string) => void;
  handleAddNewCommission: () => void;
  commissionSearchQuery: string;
  setCommissionSearchQuery: (v: string) => void;
  editingCommissionIndex: number | null;
  setEditingCommissionIndex: (v: number | null) => void;
  editingCommissionText: string;
  setEditingCommissionText: (v: string) => void;
  selectedCommission: string;
  handleSaveEditCommission: (idx: number) => void;
  handleDeleteCommission: (idx: number) => void;
  confirmDeleteCommission: { index: number; name: string } | null;
  setConfirmDeleteCommission: (v: { index: number; name: string } | null) => void;
  executeDeleteCommission: (idx: number, name: string) => Promise<void>;
}

export default function CommissionsManagerModal({
  mounted,
  showCommissionsManager,
  setShowCommissionsManager,
  headquartersCommissions,
  newCommissionInput,
  setNewCommissionInput,
  handleAddNewCommission,
  commissionSearchQuery,
  setCommissionSearchQuery,
  editingCommissionIndex,
  setEditingCommissionIndex,
  editingCommissionText,
  setEditingCommissionText,
  selectedCommission,
  handleSaveEditCommission,
  handleDeleteCommission,
  confirmDeleteCommission,
  setConfirmDeleteCommission,
  executeDeleteCommission,
}: CommissionsManagerModalProps) {
  if (!mounted) return null;

  return (
    <>
      {showCommissionsManager && createPortal(
        <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-3" dir="rtl">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">

            {/* Header */}
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
                  <Building className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-800 dark:text-white flex items-center gap-2">
                    <span>الهيئات والأقسام المركزية والفروع التوزيعية في الشركة</span>
                    <span className="text-xs bg-amber-500/20 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-full font-bold">
                      {headquartersCommissions.length} جهة وفرع
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    يمكنك تعديل أي اسم خاطئ، حذف التسميات غير المطلوبة، وإضافة هيئات، أقسام أو فروع توزيعية جديدة فورياً.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCommissionsManager(false);
                  setEditingCommissionIndex(null);
                }}
                className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Controls: Add New + Search */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-100/50 dark:bg-slate-950/40 space-y-3 shrink-0">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newCommissionInput}
                  onChange={(e) => setNewCommissionInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddNewCommission();
                    }
                  }}
                  placeholder="اكتب اسم الهيأة أو القسم المركزي أو الفرع التوزيعي الجديد هنا..."
                  className="flex-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={handleAddNewCommission}
                  className="px-4 py-2.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-md shadow-amber-600/20 transition shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة جهة أو فرع</span>
                </button>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={commissionSearchQuery}
                  onChange={(e) => setCommissionSearchQuery(e.target.value)}
                  placeholder="بحث سريع في أسماء الهيئات والأقسام والفروع التوزيعية..."
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pr-9 pl-8 py-2 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-amber-500"
                />
                {commissionSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setCommissionSearchQuery('')}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* List of Commissions */}
            <div className="p-4 overflow-y-auto space-y-2 flex-1 max-h-[420px]">
              {(() => {
                const filtered = headquartersCommissions
                  .map((name, originalIdx) => ({ name, originalIdx }))
                  .filter(item => {
                    if (!commissionSearchQuery.trim()) return true;
                    return item.name.toLowerCase().includes(commissionSearchQuery.trim().toLowerCase());
                  });

                if (filtered.length === 0) {
                  return (
                    <div className="py-12 text-center text-slate-400 text-xs">
                      لا توجد هيأة أو قسم مطابق للبحث &quot;{commissionSearchQuery}&quot;
                    </div>
                  );
                }

                return filtered.map(({ name, originalIdx }) => {
                  const isEditing = editingCommissionIndex === originalIdx;
                  const isSelected = selectedCommission === name;

                  if (isEditing) {
                    return (
                      <div
                        key={`editing-${originalIdx}`}
                        className="flex items-center gap-2 p-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/60 shadow-sm"
                      >
                        <input
                          type="text"
                          value={editingCommissionText}
                          onChange={(e) => setEditingCommissionText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveEditCommission(originalIdx);
                            }
                          }}
                          className="flex-1 bg-white dark:bg-slate-900 border border-amber-400 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEditCommission(originalIdx)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1 shadow-sm"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>حفظ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCommissionIndex(null);
                            setEditingCommissionText('');
                          }}
                          className="px-3 py-1.5 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold"
                        >
                          إلغاء
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={`comm-${originalIdx}-${name}`}
                      className={`flex items-center justify-between gap-2 p-3 rounded-2xl border transition-all ${isSelected
                        ? 'bg-amber-500/10 border-amber-500/40 text-amber-950 dark:text-amber-200 shadow-sm'
                        : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[11px] font-black flex items-center justify-center shrink-0">
                          {originalIdx + 1}
                        </span>
                        <span className="text-xs font-black text-slate-800 dark:text-slate-200 truncate">
                          {name}
                        </span>
                        {isSelected && (
                          <span className="text-[10px] font-bold bg-amber-500 text-white px-2 py-0.5 rounded-full shrink-0">
                            المحدد حالياً
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCommissionIndex(originalIdx);
                            setEditingCommissionText(name);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition"
                          title="تعديل هذا الاسم"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCommission(originalIdx)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                          title="حذف هذا الاسم من القائمة"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowCommissionsManager(false);
                  setEditingCommissionIndex(null);
                }}
                className="px-6 py-2.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-black shadow-md shadow-amber-600/20 transition"
              >
                تم والعودة للنموذج
              </button>
            </div>

          </div>
        </div>,
        document.body
      )}

      {confirmDeleteCommission && createPortal(
        <div className="fixed inset-0 z-[10001] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in" dir="rtl">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl p-6 shadow-2xl text-center space-y-4 animate-in zoom-in-95">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-800 dark:text-white">تأكيد حذف جهة العمل</h3>
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-2">
                هل أنت متأكد من حذف <strong className="text-rose-600 dark:text-rose-400 font-black">«{confirmDeleteCommission.name}»</strong> من قائمة الهيئات والأقسام والفروع؟
              </p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                لن يتم حذف أي حساب موجود مسبقاً، ولكن ستختفي هذه التسمية من قائمة الاختيارات.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteCommission(null)}
                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-black text-xs transition"
              >
                إلغاء التراجع
              </button>
              <button
                type="button"
                onClick={async () => {
                  const idx = confirmDeleteCommission.index;
                  const name = confirmDeleteCommission.name;
                  setConfirmDeleteCommission(null);
                  await executeDeleteCommission(idx, name);
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs shadow-lg shadow-rose-600/30 transition flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>نعم، تأكيد الحذف</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
