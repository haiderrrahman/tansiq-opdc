"use client";

import { auth, db } from '@/lib/firebase';
import { doc, setDoc } from 'firebase/firestore';

export interface ArabicStampSpec {
    type: 'incoming' | 'outgoing';
    number: string;
    date: string;
    time?: string;
    department?: string;
    signerName?: string;
    signerTitle?: string;
}

/**
 * رسم ختم عربي رسمي عالي الدقة (PNG شفاف) باستخدام Canvas المتصفح لضمان اتصال الحروف العربية بشكل مثالي
 * قبل دمجه داخل ملف PDF عبر pdf-lib على الخادم.
 */
export function renderArabicStampPng(spec: ArabicStampSpec): string | null {
    if (typeof document === 'undefined') return null;
    try {
        const isIncoming = spec.type === 'incoming';
        const width = 560;
        const height = isIncoming ? 230 : 250;
        const scale = 2;

        const canvas = document.createElement('canvas');
        canvas.width = width * scale;
        canvas.height = height * scale;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;

        ctx.scale(scale, scale);
        ctx.direction = 'rtl';

        const borderColor = isIncoming ? '#3730a3' : '#047857';
        const softBg = isIncoming ? 'rgba(238, 242, 255, 0.92)' : 'rgba(236, 253, 245, 0.92)';
        const accentColor = isIncoming ? '#4338ca' : '#065f46';

        // خلفية شبه شفافة بحواف دائرية وإطار مزدوج
        const r = 16;
        const drawRoundRect = (x: number, y: number, w: number, h: number, rad: number) => {
            ctx.beginPath();
            ctx.moveTo(x + rad, y);
            ctx.lineTo(x + w - rad, y);
            ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
            ctx.lineTo(x + w, y + h - rad);
            ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
            ctx.lineTo(x + rad, y + h);
            ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
            ctx.lineTo(x, y + rad);
            ctx.quadraticCurveTo(x, y, x + rad, y);
            ctx.closePath();
        };

        drawRoundRect(6, 6, width - 12, height - 12, r);
        ctx.fillStyle = softBg;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = borderColor;
        ctx.stroke();

        drawRoundRect(14, 14, width - 28, height - 28, r - 4);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = borderColor;
        ctx.stroke();

        // الشريط العلوي للختم
        ctx.fillStyle = borderColor;
        ctx.font = 'bold 20px "Cairo", "Tajawal", "Arial", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('شركة توزيع المنتجات النفطية', width / 2, 46);

        ctx.fillStyle = accentColor;
        ctx.font = 'bold 18px "Cairo", "Tajawal", "Arial", sans-serif';
        ctx.fillText('قسم التنسيق والمتابعة المركزي', width / 2, 74);

        // خط فاصل
        ctx.beginPath();
        ctx.moveTo(30, 88);
        ctx.lineTo(width - 30, 88);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = borderColor;
        ctx.stroke();

        // عنوان نوع الختم
        ctx.fillStyle = isIncoming ? '#1e1b4b' : '#064e3b';
        ctx.font = 'bold 22px "Cairo", "Tajawal", "Arial", sans-serif';
        ctx.fillText(isIncoming ? 'ختم الوارد الإلكتروني المعتمد' : 'ختم الصادر الإلكتروني المعتمد', width / 2, 118);

        // رقم الوارد/الصادر والتاريخ
        ctx.textAlign = 'right';
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 21px "Cairo", "Tajawal", "Arial", sans-serif';
        const numLabel = isIncoming ? 'رقم الوارد:' : 'رقم الصادر:';
        ctx.fillText(`${numLabel}  ${spec.number || '-'}`, width - 34, 156);

        ctx.font = 'bold 18px "Cairo", "Tajawal", "Arial", sans-serif';
        const dateLine = spec.time ? `التاريخ:  ${spec.date || '-'}   (${spec.time})` : `التاريخ:  ${spec.date || '-'}`;
        ctx.fillText(dateLine, width - 34, 188);

        if (!isIncoming && spec.signerName) {
            ctx.fillStyle = accentColor;
            ctx.font = 'bold 16px "Cairo", "Tajawal", "Arial", sans-serif';
            ctx.fillText(`الموقّع:  ${spec.signerName}`, width - 34, 218);
        } else if (spec.department) {
            ctx.fillStyle = '#334155';
            ctx.font = 'bold 15px "Cairo", "Tajawal", "Arial", sans-serif';
            ctx.fillText(spec.department, width - 34, 214);
        }

        return canvas.toDataURL('image/png');
    } catch {
        return null;
    }
}

export interface StampPdfResult {
    ok: boolean;
    url?: string;
    sha256?: string;
    sizeBytes?: number;
    verifyUrl?: string;
}

/**
 * استدعاء الخادم /api/mail/stamp-pdf لدمج الختم العربي + التوقيع الرسمي + QR في ملف PDF على VPS
 */
export async function requestStampPdf(params: {
    mailId: string;
    type: 'incoming' | 'outgoing';
    year: number;
    attachmentUrl?: string | null;
    attachmentBase64?: string | null;
    stampSpec: ArabicStampSpec;
    signatureImageUrl?: string | null;
}): Promise<StampPdfResult> {
    try {
        const token = (await auth.currentUser?.getIdToken().catch(() => '')) || '';
        if (!token) return { ok: false };

        const stampPng = renderArabicStampPng(params.stampSpec);

        const res = await fetch('/api/mail/stamp-pdf', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
                mailId: params.mailId,
                type: params.type,
                year: params.year,
                attachmentUrl: params.attachmentUrl || undefined,
                attachmentBase64: params.attachmentBase64 || undefined,
                stampImageBase64: stampPng || undefined,
                signatureImageBase64: params.signatureImageUrl || undefined,
            }),
        });

        const data = await res.json().catch(() => null);
        if (res.ok && data?.ok && data?.url) {
            return {
                ok: true,
                url: data.url,
                sha256: data.sha256,
                sizeBytes: data.sizeBytes,
                verifyUrl: data.verifyUrl,
            };
        }
        return { ok: false };
    } catch (err) {
        console.warn('[mailStampRenderer] stamp-pdf skipped:', err);
        return { ok: false };
    }
}

/**
 * نشر سجل التحقق العام غير السري في mail_verifications/{mailId} ليقرأه رمز QR عبر /track/mail/[id]
 * بدون أي رابط PDF أو نص سري.
 */
export async function publishMailVerification(params: {
    mailId: string;
    type: 'وارد' | 'صادر';
    number: string;
    date: string;
    party?: string;
    statusLabel: string;
    signerName?: string;
    department?: string;
    sha256?: string;
}): Promise<void> {
    if (!params.mailId) return;
    try {
        const payload: Record<string, string> = {
            mailId: String(params.mailId).slice(0, 128),
            type: params.type,
            number: String(params.number || '-').slice(0, 80),
            date: String(params.date || '-').slice(0, 32),
            statusLabel: String(params.statusLabel || 'معتمد رسمياً').slice(0, 160),
            verifiedAt: new Date().toISOString(),
        };
        if (params.party?.trim()) payload.party = params.party.trim().slice(0, 200);
        if (params.signerName?.trim()) payload.signerName = params.signerName.trim().slice(0, 160);
        if (params.department?.trim()) payload.department = params.department.trim().slice(0, 160);
        if (params.sha256?.trim()) payload.sha256Short = params.sha256.trim().slice(0, 16);

        await setDoc(doc(db, 'mail_verifications', params.mailId), payload, { merge: true });
    } catch (err) {
        console.warn('[mailVerifications] publish skipped:', err);
    }
}
