import jsQR from 'jsqr';
import { auth } from '@/lib/firebase';
import { isWriteLevel } from '@/lib/permissionActions';
import { scannerPing, scannerFetchScan, openScannerSetup } from '@/lib/scannerBridge';
import { compressDocumentScan } from '@/lib/imageCompression';
import { globalShowAlert } from '@/components/UIProvider';
import { ExtractedLetterFields } from './mailTypes';

export const safeArray = (arr: any): any[] => (Array.isArray(arr) ? arr : []);

export const isPdfAttachment = (val?: string | null): boolean =>
    Boolean(val && (val.startsWith('data:application/pdf') || /\.pdf(\?|$)/i.test(val)));

/**
 * ✅ hasPerm: يفحص صلاحية بغض النظر عن شكل permissions
 * - Object (الشكل المعتمد): { admin_incoming_mail: 'view'|'edit' }
 * - Array (legacy):         ['admin_incoming_mail', ...]
 */
export const hasPerm = (permissions: any, permKey: string): boolean => {
    if (!permissions || !permKey) return false;
    if (Array.isArray(permissions)) return permissions.includes(permKey);
    if (typeof permissions === 'object') {
        const val = permissions[permKey];
        return val === 'view' || isWriteLevel(val) || val === 'manager';
    }
    return false;
};

/**
 * ✅ hasWritePerm: يفحص صلاحية الإضافة/التعديل الفعلية فقط (يستثني صلاحية المشاهدة 'view')
 */
export const hasWritePerm = (permissions: any, permKey: string): boolean => {
    if (!permissions || !permKey) return false;
    if (Array.isArray(permissions)) return permissions.includes(permKey);
    if (typeof permissions === 'object') {
        const val = permissions[permKey];
        return val === true || isWriteLevel(val) || val === 'manager';
    }
    return false;
};

export const normMailSearch = (v: any): string =>
    String(v || '')
        .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
        .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/[ىي]/g, 'ي')
        .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

// ضغط الصورة الممسوحة بالسكنر بدقة A4 عالية الوضوح للنص العربي وأقل حجم ممكن (~60-130KB) قبل تحويلها إلى PDF واحد مشترك
export async function compressImageForPdf(rawDataUrl: string): Promise<{ dataUrl: string; width: number; height: number }> {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = rawDataUrl;
    });
    const maxDim = 1350;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);

        // تحسين تباين النص العربي تلقائياً وتنظيف الخلفية الرمادية للسكنر مع الإبقاء على وضوح الأختام والتواقيع الملونة
        try {
            const imgData = ctx.getImageData(0, 0, w, h);
            const data = imgData.data;
            let colorfulPixels = 0;
            const totalSampled = Math.max(1, Math.floor((w * h) / 16));
            for (let i = 0; i < data.length; i += 64) {
                const maxC = Math.max(data[i], data[i + 1], data[i + 2]);
                const minC = Math.min(data[i], data[i + 1], data[i + 2]);
                if (maxC - minC > 28) colorfulPixels++;
            }
            const hasColorStamps = colorfulPixels / totalSampled > 0.012;

            for (let i = 0; i < data.length; i += 4) {
                const r = data[i];
                const g = data[i + 1];
                const b = data[i + 2];
                const lum = 0.299 * r + 0.587 * g + 0.114 * b;
                // تبييض الخلفية الورقية الباهتة لتقليل حجم الـ JPEG بشكل كبير وزيادة وضوح النص
                if (lum > 224) {
                    data[i] = 255;
                    data[i + 1] = 255;
                    data[i + 2] = 255;
                } else if (!hasColorStamps) {
                    // مستند نصي أحادي اللون: رمادي عالي التباين يقلل الحجم بنسبة كبيرة مع حدة ممتازة للحروف العربية
                    const boosted = Math.max(0, Math.min(255, Math.round((lum - 128) * 1.28 + 128)));
                    data[i] = boosted;
                    data[i + 1] = boosted;
                    data[i + 2] = boosted;
                } else {
                    // مستند يحتوي أختاماً أو تواقيع ملونة: تعزيز تباين لطيف مع الحفاظ على الألوان
                    const sat = Math.max(r, g, b) - Math.min(r, g, b);
                    if (sat < 18) {
                        const boosted = Math.max(0, Math.min(255, Math.round((lum - 128) * 1.22 + 128)));
                        data[i] = boosted;
                        data[i + 1] = boosted;
                        data[i + 2] = boosted;
                    }
                }
            }
            ctx.putImageData(imgData, 0, 0);
        } catch {
            // في حال تعذر getImageData (مثل CORS)، نكمل بالرسم القياسي
        }

        return { dataUrl: canvas.toDataURL('image/jpeg', 0.64), width: w, height: h };
    }
    return { dataUrl: rawDataUrl, width: img.width, height: img.height };
}

// استخراج رقم الكتاب وتاريخه والجهة من اسم الملف المُصدّر من برنامج الأرشفة المحلي على حاسوب الأرشفة
export function parseArchiveFileNameMetadata(fileName: string): { number?: string; date?: string; sender?: string; subject?: string } {
    const base = String(fileName || '').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
    if (!base) return {};
    const out: { number?: string; date?: string; sender?: string; subject?: string } = {};
    const dateMatch = base.match(/(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})/);
    if (dateMatch) {
        const parts = dateMatch[1].split(/[-/.]/);
        if (parts[0].length === 4) {
            out.date = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
        } else if (parts[2]?.length === 4) {
            out.date = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
    }
    const strippedDate = dateMatch ? base.replace(dateMatch[0], ' ') : base;
    const numMatch = strippedDate.match(/(?:رقم\s*)?(\d{2,7}(?:\/\d{1,4})?)/);
    if (numMatch) {
        out.number = numMatch[1];
    }
    const textRest = strippedDate
        .replace(numMatch ? numMatch[0] : '', ' ')
        .replace(/[-–—|/\\]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (textRest.length >= 3) {
        out.subject = textRest;
    }
    return out;
}

export interface UploadedMailAttachment {
    url: string | null;
    sha256?: string;
    sizeBytes?: number;
    storage?: string;
}

// تحويل أي كتاب ممسوح بالسكنر أو صورة إلى ملف PDF مضغوط وحفظه على VPS عبر /api/mail/upload مع بصمة sha256
export async function uploadMailAttachmentWithMeta(
    rawAttachment: string | null,
    folder: 'incoming' | 'outgoing' | 'attachments',
    year?: number
): Promise<UploadedMailAttachment> {
    if (!rawAttachment || !rawAttachment.startsWith('data:')) {
        return { url: rawAttachment };
    }
    try {
        let pdfDataUrl = rawAttachment;
        if (!rawAttachment.startsWith('data:application/pdf')) {
            const { jsPDF } = await import('jspdf');
            const compressed = await compressImageForPdf(rawAttachment);
            const orientation = compressed.width > compressed.height ? 'l' : 'p';
            const docPdf = new jsPDF({ orientation, unit: 'mm', format: 'a4', compress: true });
            const pageW = docPdf.internal.pageSize.getWidth();
            const pageH = docPdf.internal.pageSize.getHeight();
            const ratio = Math.min(pageW / compressed.width, pageH / compressed.height);
            const drawW = compressed.width * ratio;
            const drawH = compressed.height * ratio;
            const x = (pageW - drawW) / 2;
            const y = (pageH - drawH) / 2;
            docPdf.addImage(compressed.dataUrl, 'JPEG', x, y, drawW, drawH, undefined, 'FAST');
            pdfDataUrl = docPdf.output('datauristring');
        }

        const getAuthToken = async (forceRefresh = false) =>
            (await auth.currentUser?.getIdToken(forceRefresh).catch(() => '')) || '';

        let token = await getAuthToken(false);
        const targetYear = year || new Date().getFullYear();

        // 1) الرفع عبر المسار المخصص للبريد على VPS (/var/www/tansiq-storage/mail/{YEAR}/{category}/) مع sha256
        const doMailUpload = (authTok: string) =>
            fetch('/api/mail/upload', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(authTok ? { Authorization: `Bearer ${authTok}` } : {}),
                },
                body: JSON.stringify({ base64: pdfDataUrl, category: folder, year: targetYear }),
            });

        let mailRes = await doMailUpload(token);
        if (mailRes.status === 401 && auth.currentUser) {
            token = await getAuthToken(true);
            if (token) mailRes = await doMailUpload(token);
        }
        const mailData = await mailRes.json().catch(() => null);
        if (mailRes.ok && mailData?.ok && mailData?.url) {
            return {
                url: mailData.url,
                sha256: mailData.sha256,
                sizeBytes: mailData.sizeBytes,
                storage: mailData.storage,
            };
        }

        // 2) احتياط على نفس قرص الخادم عبر /api/upload-image (ممنوع حفظ Base64 جديد داخل Firestore)
        const now = new Date();
        const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const fileName = `mail/${folder}/${ym}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}.pdf`;
        const doFallbackUpload = (authTok: string) =>
            fetch('/api/upload-image', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(authTok ? { Authorization: `Bearer ${authTok}` } : {}),
                },
                body: JSON.stringify({ base64: pdfDataUrl, path: fileName }),
            });
        let res = await doFallbackUpload(token);
        if (res.status === 401 && auth.currentUser) {
            token = await getAuthToken(true);
            if (token) res = await doFallbackUpload(token);
        }
        if (res.ok) {
            const data = await res.json().catch(() => null);
            if (data?.url) {
                return {
                    url: data.url,
                    sha256: mailData?.sha256,
                    sizeBytes: data.sizeBytes || mailData?.sizeBytes,
                    storage: data.storage || 'vps_disk',
                };
            }
        }
        const errMsg = mailData?.error || 'تعذر رفع الملف إلى الخادم، يرجى إعادة المحاولة';
        throw new Error(errMsg);
    } catch (e: any) {
        console.error('Server PDF upload failed (Base64 Firestore fallback disabled):', e);
        throw new Error(e?.message || 'تعذر رفع الملف إلى الخادم، يرجى إعادة المحاولة');
    }
}

export async function uploadMailAttachmentToServer(
    rawAttachment: string | null,
    folder: 'incoming' | 'outgoing'
): Promise<string | null> {
    const res = await uploadMailAttachmentWithMeta(rawAttachment, folder);
    return res.url;
}

export function sanitizeExtractedFields(fields: ExtractedLetterFields): ExtractedLetterFields | null {
    const sanitize = (val: any, maxLen = 200) =>
        typeof val === 'string'
            ? val.replace(/<[^>]*>/g, '').replace(/[<>"']/g, '').trim().slice(0, maxLen)
            : '';
    const normalizeIso = (raw: string) => {
        const s = raw
            .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
            .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
            .trim();
        if (!s) return '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
        const dmy = s.match(/(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{4})/);
        if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
        const ymd = s.match(/(\d{4})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})/);
        if (ymd) return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
        return s;
    };
    const safeNumber = sanitize(fields.number, 60);
    const safeDate = normalizeIso(sanitize(fields.date, 24));
    const safeParty = sanitize(fields.party, 160);
    const safeSubject = sanitize(fields.subject, 300);
    const safeChair = sanitize(fields.committeeChair, 140);
    if (!safeNumber && !safeDate && !safeParty && !safeSubject && !safeChair) return null;
    return {
        number: safeNumber || undefined,
        date: safeDate || undefined,
        party: safeParty || undefined,
        subject: safeSubject || undefined,
        committeeChair: safeChair || undefined,
    };
}

export async function extractLetterFieldsWithQrAndOcr(params: {
    compressedImage: string;
    direction: 'incoming' | 'outgoing';
    departmentName: string;
    isLogistics: boolean;
}): Promise<{ fields: ExtractedLetterFields | null; statusMessage: string; source: 'qr' | 'ocr' | 'no_key' | 'none' }> {
    const { compressedImage, direction, departmentName, isLogistics } = params;

    // 1) فحص QR السريع محلياً (إن وُجد على الكتاب)
    try {
        if (!compressedImage.startsWith('data:application/pdf')) {
            const qrFields = await new Promise<ExtractedLetterFields | null>((resolve) => {
                const img = new Image();
                img.onload = () => {
                    try {
                        const canvas = document.createElement('canvas');
                        canvas.width = img.width;
                        canvas.height = img.height;
                        const ctx = canvas.getContext('2d');
                        if (ctx) {
                            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                            const code = jsQR(imageData.data, imageData.width, imageData.height);
                            if (code?.data) {
                                const parsedData = JSON.parse(code.data);
                                resolve(sanitizeExtractedFields(parsedData));
                                return;
                            }
                        }
                    } catch { /* ignore */ }
                    resolve(null);
                };
                img.onerror = () => resolve(null);
                img.src = compressedImage;
            });

            if (qrFields) {
                return {
                    fields: qrFields,
                    statusMessage: 'تم سحب البيانات تلقائياً (QR) — يمكنك المراجعة والتعديل ✓',
                    source: 'qr',
                };
            }
        }
    } catch { /* ignore */ }

    // 2) قراءة نص الكتاب العربي تلقائياً عبر الذكاء الاصطناعي السريع
    try {
        const normalizedImage = compressedImage.replace(
            /^data:(application\/pdf|image\/(?:jpeg|jpg|png|webp));[^,]*base64,/i,
            'data:$1;base64,'
        );
        const token = await auth.currentUser?.getIdToken().catch(() => '');
        if (token) {
            const res = await fetch('/api/mail/ocr-extract', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    image: normalizedImage,
                    direction,
                    departmentName,
                    isLogistics,
                }),
            });
            const j = await res.json().catch(() => null);
            if (res.ok && j?.ok && j?.fields) {
                const safe = sanitizeExtractedFields(j.fields);
                if (safe) {
                    return {
                        fields: safe,
                        statusMessage: 'تم سحب البيانات تلقائياً بذكاء — يمكنك المراجعة والتعديل ✓',
                        source: 'ocr',
                    };
                }
            }
            if (j?.code === 'NO_AI_KEY' || j?.code === 'INVALID_AI_KEY') {
                return {
                    fields: null,
                    statusMessage: j?.error || 'تم ضغط وإرفاق الكتاب بنجاح (مفتاح الذكاء الاصطناعي يحتاج مراجعة)',
                    source: 'no_key',
                };
            }
        }
    } catch { /* ignore */ }

    return {
        fields: null,
        statusMessage: 'تم ضغط وإرفاق الكتاب بنجاح — يمكنك معاينته أو إكمال الحقول',
        source: 'none',
    };
}

export async function scanDocumentFromBridge(): Promise<string | null> {
    globalShowAlert('جاري فحص اتصال السكنر...', 'info');
    try {
        const pingCheck = await scannerPing();
        if (!pingCheck.ok) throw new Error('Bridge offline');
    } catch {
        openScannerSetup();
        return null;
    }

    try {
        const response = await scannerFetchScan();
        if (!response.ok) {
            const errJson = await response.json().catch(() => null);
            if (errJson?.code === 'CANCELLED') return null;
            throw new Error(errJson?.error || 'فشل سحب المستند من الماسح الضوئي');
        }
        const data = await response.json();
        if (data && data.image) {
            return await compressDocumentScan(data.image);
        }
        throw new Error('لم يتم استلام أي صورة من الماسح الضوئي');
    } catch (error: any) {
        console.error(error);
        if (error?.name === 'AbortError') {
            globalShowAlert('انتهت مهلة الانتظار أثناء عملية السحب (تأكد من توصيل السكنر وتشغيله)', 'error');
        } else {
            globalShowAlert(error?.message || 'حدث خطأ أثناء سحب المستند من السكنر', 'error');
        }
        return null;
    }
}
