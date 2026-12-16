'use client';

import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';

export const DIRECTOR_ALI_SABAH_SIGNATURE = '/signatures/director-ali-sabah.png';

function normAr(val?: string): string {
  return String(val || '')
    .replace(/[إأآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[ًٌٍَُِّْـ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function isDirectorAliSabah(user?: any, profile?: any): boolean {
  const role = String(profile?.role || user?.role || '').trim().toLowerCase();
  const uname = String(profile?.username || user?.username || user?.email || '').trim().toLowerCase();
  const name = normAr(profile?.name || user?.displayName || user?.name || '');
  const pos = normAr(profile?.position || user?.position || '');

  if (uname.includes('ali.sabah') || uname.includes('ali_sabah')) return true;
  if (name.includes('علي صباح')) return true;
  if (role === 'department_manager' || role === 'director') return true;
  if (pos === 'مدير القسم' || pos.startsWith('مدير قسم التنسيق')) return true;
  return false;
}

export function canUserManageOfficialSignature(user?: any, profile?: any): boolean {
  const role = String(profile?.role || user?.role || '').trim().toLowerCase();
  const pos = normAr(profile?.position || user?.position || '');
  const uname = String(profile?.username || user?.username || user?.email || '').trim().toLowerCase();

  if (
    role === 'admin' ||
    role === 'programmer' ||
    role === 'department_manager' ||
    role === 'director' ||
    role === 'deputy_manager' ||
    role === 'deputy_manager_1' ||
    role === 'deputy_manager_2' ||
    role === 'branch_manager' ||
    role === 'deputy_branch_manager' ||
    role === 'unit_manager' ||
    profile?.isProgrammer === true ||
    user?.isProgrammer === true
  ) {
    return true;
  }

  if (uname.includes('haider') || uname.includes('ali.sabah')) return true;

  if (
    pos.includes('مدير القسم') ||
    pos.includes('وكيل مدير') ||
    pos.includes('مسؤول شعبه') ||
    pos.includes('مسؤول الشعبه') ||
    pos.includes('وكيل مسؤول') ||
    pos.includes('مدير قسم')
  ) {
    return true;
  }

  return false;
}

export function getSignatureDocKey(user?: any, profile?: any): string {
  const raw =
    String(profile?.username || '').trim() ||
    String(user?.username || '').trim() ||
    String(user?.uid || '').trim() ||
    String(profile?.id || '').trim() ||
    String(user?.email || '').split('@')[0].trim();
  const cleaned = raw.replace(/[^a-zA-Z0-9._-]/g, '_').toLowerCase();
  return cleaned || 'unknown';
}

export function getDefaultSignatureForUser(user?: any, profile?: any): string {
  if (isDirectorAliSabah(user, profile)) {
    return DIRECTOR_ALI_SABAH_SIGNATURE;
  }
  return '';
}

/**
 * معالجة صورة التوقيع المرفوعة: إزالة الخلفية البيضاء تلقائياً وتحويلها إلى PNG شفاف وخفيف
 */
export async function processSignatureImageFile(
  file: File,
  removeWhiteBg = true
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف التوقيع'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ملف الصورة غير صالح'));
      img.onload = () => {
        try {
          const maxW = 640;
          const maxH = 240;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          const ratio = Math.min(maxW / w, maxH / h, 1);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject(new Error('Canvas غير مدعوم'));
          ctx.drawImage(img, 0, 0, w, h);

          if (removeWhiteBg) {
            const imgData = ctx.getImageData(0, 0, w, h);
            const d = imgData.data;
            for (let i = 0; i < d.length; i += 4) {
              const r = d[i];
              const g = d[i + 1];
              const b = d[i + 2];
              const a = d[i + 3];
              if (a === 0) continue;
              const lum = (r + g + b) / 3;
              const sat = Math.max(r, g, b) - Math.min(r, g, b);
              if (lum > 225 && sat < 30) {
                d[i + 3] = 0;
              } else if (lum > 185 && sat < 35) {
                const factor = Math.max(0, Math.min(1, (225 - lum) / 40));
                d[i + 3] = Math.round(a * factor);
              }
            }
            ctx.putImageData(imgData, 0, 0);
          }

          // Crop empty transparent margins
          const finalData = ctx.getImageData(0, 0, w, h).data;
          let minX = w;
          let minY = h;
          let maxX = 0;
          let maxY = 0;
          let hasOpaque = false;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              if (finalData[(y * w + x) * 4 + 3] > 15) {
                hasOpaque = true;
                if (x < minX) minX = x;
                if (y < minY) minY = y;
                if (x > maxX) maxX = x;
                if (y > maxY) maxY = y;
              }
            }
          }

          if (hasOpaque && maxX > minX && maxY > minY) {
            const pad = 8;
            const cx = Math.max(0, minX - pad);
            const cy = Math.max(0, minY - pad);
            const cw = Math.min(w - cx, maxX - minX + 1 + pad * 2);
            const ch = Math.min(h - cy, maxY - minY + 1 + pad * 2);
            const out = document.createElement('canvas');
            out.width = cw;
            out.height = ch;
            const octx = out.getContext('2d');
            if (octx) {
              octx.drawImage(canvas, cx, cy, cw, ch, 0, 0, cw, ch);
              return resolve(out.toDataURL('image/png'));
            }
          }

          resolve(canvas.toDataURL('image/png'));
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function useOfficialSignature(user?: any, profile?: any) {
  const sigKey = useMemo(() => getSignatureDocKey(user, profile), [user, profile]);
  const defaultSig = useMemo(() => getDefaultSignatureForUser(user, profile), [user, profile]);
  const canManage = useMemo(() => canUserManageOfficialSignature(user, profile), [user, profile]);
  const cacheKey = `opdc_official_sig_v1_${sigKey}`;

  const [storedSig, setStoredSig] = useState<string>(() => {
    if (typeof window === 'undefined' || !sigKey || sigKey === 'unknown') return '';
    try {
      return localStorage.getItem(`opdc_official_sig_v1_${sigKey}`) || '';
    } catch {
      return '';
    }
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!sigKey || sigKey === 'unknown') return;
    const unsub = onSnapshot(
      doc(db, 'employee_records', `official_sig_${sigKey}`),
      (snap) => {
        if (snap.exists()) {
          const img = String(snap.data()?.signatureImage || '').trim();
          setStoredSig(img);
          try {
            if (img) localStorage.setItem(cacheKey, img);
            else localStorage.removeItem(cacheKey);
          } catch {}
        } else {
          setStoredSig('');
        }
      },
      () => {}
    );
    return () => unsub();
  }, [sigKey, cacheKey]);

  const signatureUrl = storedSig || defaultSig;

  const saveSignature = async (signatureImage: string) => {
    if (!sigKey || sigKey === 'unknown') throw new Error('تعذر تحديد حساب المستخدم');
    setSaving(true);
    try {
      await setDoc(
        doc(db, 'employee_records', `official_sig_${sigKey}`),
        {
          type: 'official_signature',
          employeeId: user?.uid || profile?.id || sigKey,
          username: profile?.username || user?.username || sigKey,
          signerName: profile?.name || user?.displayName || user?.name || '',
          signerTitle: profile?.position || profile?.role || '',
          signatureImage,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setStoredSig(signatureImage);
      try {
        if (signatureImage) localStorage.setItem(cacheKey, signatureImage);
        else localStorage.removeItem(cacheKey);
      } catch {}
    } finally {
      setSaving(false);
    }
  };

  return {
    signatureUrl,
    hasCustomSignature: Boolean(storedSig),
    isDefaultDirectorSignature: !storedSig && Boolean(defaultSig),
    canManageSignature: canManage,
    savingSignature: saving,
    saveSignature,
  };
}
