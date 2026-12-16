'use client';

import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Eraser, PenTool, RotateCcw, Upload, X, FileSignature, Loader2 } from 'lucide-react';
import { processSignatureImageFile, useOfficialSignature } from '@/lib/officialSignatures';
import { globalShowAlert } from '@/components/UIProvider';

interface OfficialSignatureButtonProps {
  user: any;
  profile: any;
  compact?: boolean;
  label?: string;
}

export function OfficialSignatureButton({
  user,
  profile,
  compact = false,
  label = 'توقيعي الرسمي',
}: OfficialSignatureButtonProps) {
  const {
    signatureUrl,
    canManageSignature,
    isDefaultDirectorSignature,
    savingSignature,
    saveSignature,
  } = useOfficialSignature(user, profile);

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'upload' | 'draw'>('upload');
  const [removeBg, setRemoveBg] = useState(true);
  const [draftPreview, setDraftPreview] = useState<string>('');
  const [processing, setProcessing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);

  if (!canManageSignature) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessing(true);
    try {
      const processed = await processSignatureImageFile(file, removeBg);
      setDraftPreview(processed);
    } catch (err: any) {
      globalShowAlert(err?.message || 'تعذر معالجة صورة التوقيع', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    ctx.strokeStyle = '#0b2f9f';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const onPointerUp = () => {
    if (!drawingRef.current || !canvasRef.current) return;
    drawingRef.current = false;
    setDraftPreview(canvasRef.current.toDataURL('image/png'));
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setDraftPreview('');
  };

  const handleSave = async () => {
    if (!draftPreview) {
      globalShowAlert('يرجى رفع صورة التوقيع أو رسمه أولاً', 'warning');
      return;
    }
    try {
      await saveSignature(draftPreview);
      globalShowAlert('تم حفظ التوقيع الرسمي بنجاح، وسيتم إرفاقه مع هوامشك وتوقيعاتك الرسمية.', 'success');
      setDraftPreview('');
      setOpen(false);
    } catch (err: any) {
      globalShowAlert(err?.message || 'تعذر حفظ التوقيع الرسمي', 'error');
    }
  };

  const activePreview = draftPreview || signatureUrl;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setDraftPreview('');
          setOpen(true);
        }}
        className={`inline-flex items-center gap-1.5 rounded-xl font-black transition-all border shadow-sm cursor-pointer ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
        } ${
          signatureUrl
            ? 'bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
            : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border-amber-500/40'
        }`}
        title="إرفاق أو تحديث التوقيع الرسمي للهوامش والكتب الصادرة"
      >
        <FileSignature className="w-4 h-4 shrink-0" />
        <span>{label}</span>
        <span
          className={`w-2 h-2 rounded-full ${signatureUrl ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`}
        />
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[10050] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          dir="rtl"
          onClick={() => !savingSignature && setOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-white dark:bg-[#0c1f16] border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/90 dark:bg-slate-900/80">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
                  <FileSignature className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    إدارة التوقيع الرسمي الإلكتروني
                  </h3>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    يُرفق تلقائياً مع الهوامش على البريد الوارد وتوقيع الكتب الصادرة الخاصة بجهتك
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* المعاينة الحالية */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-black text-slate-700 dark:text-slate-300">
                    معاينة التوقيع المعتمد:
                  </span>
                  {isDefaultDirectorSignature && !draftPreview && (
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> التوقيع الرسمي المعتمد لمدير القسم
                    </span>
                  )}
                </div>
                <div className="h-32 rounded-2xl bg-white border-2 border-dashed border-slate-300 flex items-center justify-center p-3 overflow-hidden shadow-inner">
                  {activePreview ? (
                    <img
                      src={activePreview}
                      alt="التوقيع الرسمي"
                      className="max-h-24 max-w-full object-contain select-none"
                    />
                  ) : (
                    <span className="text-xs font-bold text-slate-400">
                      لم يتم إرفاق توقيع رسمي بعد — يمكنك رفع صورة التوقيع أو رسمه أدناه
                    </span>
                  )}
                </div>
              </div>

              {/* تبديل وضع الرفع أو الرسم */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('upload')}
                  className={`py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 border transition-all ${
                    mode === 'upload'
                      ? 'bg-cyan-600 text-white border-cyan-500 shadow'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Upload className="w-4 h-4" />
                  <span>رفع صورة التوقيع</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('draw')}
                  className={`py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 border transition-all ${
                    mode === 'draw'
                      ? 'bg-cyan-600 text-white border-cyan-500 shadow'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <PenTool className="w-4 h-4" />
                  <span>رسم التوقيع بالقلم</span>
                </button>
              </div>

              {mode === 'upload' ? (
                <div className="space-y-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={removeBg}
                      onChange={(e) => setRemoveBg(e.target.checked)}
                      className="rounded accent-cyan-600"
                    />
                    <span>إزالة الخلفية البيضاء تلقائياً لجعل التوقيع شفافاً</span>
                  </label>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-4 rounded-2xl border-2 border-dashed border-cyan-500/40 bg-cyan-500/5 hover:bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-all"
                  >
                    {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    <span>{processing ? 'جاري معالجة التوقيع...' : 'اختر صورة التوقيع (PNG أو JPG)'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="rounded-2xl bg-white border-2 border-cyan-500/40 overflow-hidden touch-none">
                    <canvas
                      ref={canvasRef}
                      width={560}
                      height={190}
                      onPointerDown={onPointerDown}
                      onPointerMove={onPointerMove}
                      onPointerUp={onPointerUp}
                      onPointerLeave={onPointerUp}
                      className="w-full h-40 cursor-crosshair block"
                    />
                  </div>
                  <div className="flex justify-between items-center text-[11px] font-bold text-slate-500">
                    <span>وقّع باللون الأزرق داخل المربع الأبيض أعلاه</span>
                    <button
                      type="button"
                      onClick={clearCanvas}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center gap-1 hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Eraser className="w-3.5 h-3.5" /> مسح اللوحة
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div>
                  {signatureUrl && !isDefaultDirectorSignature && (
                    <button
                      type="button"
                      disabled={savingSignature}
                      onClick={async () => {
                        await saveSignature('');
                        setDraftPreview('');
                        globalShowAlert('تم مسح التوقيع المخصص', 'info');
                      }}
                      className="px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-black flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> إزالة التوقيع
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-black"
                  >
                    إغلاق
                  </button>
                  <button
                    type="button"
                    disabled={savingSignature || !draftPreview}
                    onClick={handleSave}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 shadow-lg"
                  >
                    {savingSignature ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    <span>حفظ واعتماد التوقيع</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

interface OfficialSignatureStampProps {
  signatureImage?: string;
  signerName?: string;
  signerTitle?: string;
  timestamp?: string;
  compact?: boolean;
}

export function OfficialSignatureStamp({
  signatureImage,
  signerName,
  signerTitle,
  timestamp,
  compact = false,
}: OfficialSignatureStampProps) {
  if (!signatureImage && !signerName) return null;

  return (
    <div
      className={`inline-flex flex-col items-center justify-center rounded-2xl border border-cyan-500/30 bg-white/95 dark:bg-white/95 text-slate-900 shadow-sm ${
        compact ? 'px-3 py-2' : 'px-4 py-2.5'
      }`}
    >
      {signatureImage && (
        <img
          src={signatureImage}
          alt={signerName ? `توقيع ${signerName}` : 'التوقيع الرسمي'}
          className={`${compact ? 'max-h-12' : 'max-h-16'} max-w-[180px] object-contain select-none`}
        />
      )}
      {signerName && (
        <div className="text-[11px] font-black text-slate-900 mt-1 text-center leading-tight">
          {signerName}
        </div>
      )}
      {signerTitle && (
        <div className="text-[10px] font-bold text-slate-600 text-center leading-tight">
          {signerTitle}
        </div>
      )}
      {timestamp && (
        <div className="text-[9px] font-mono text-slate-500 mt-0.5" dir="ltr">
          {new Date(timestamp).toLocaleDateString('ar-IQ')}
        </div>
      )}
    </div>
  );
}
