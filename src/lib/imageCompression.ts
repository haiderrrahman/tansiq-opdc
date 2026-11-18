/**
 * Smart High-Clarity Image & Scanner Document Compressor
 * Ensures documents, stamps, and scanner images remain sharp and legible
 * while drastically reducing file size (from 5-15MB down to 100-250KB)
 * to fit securely within Firestore document limits and load instantly.
 */

export interface CompressionOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  maxSizeBytes?: number;
}

const DOCUMENT_PRESET: CompressionOptions = {
  maxWidth: 1600,
  maxHeight: 1600,
  quality: 0.78,
  maxSizeBytes: 600_000, // ~600KB max, safe under Firestore 1MB limit
};

const AVATAR_PRESET: CompressionOptions = {
  maxWidth: 400,
  maxHeight: 400,
  quality: 0.8,
  maxSizeBytes: 150_000,
};

/**
 * Compresses an image element using an offscreen canvas with high quality smoothing.
 */
function canvasCompress(
  img: HTMLImageElement,
  options: CompressionOptions = DOCUMENT_PRESET
): string {
  const maxWidth = options.maxWidth || 1600;
  const maxHeight = options.maxHeight || 1600;
  let quality = options.quality ?? 0.78;
  const maxSizeBytes = options.maxSizeBytes || 600_000;

  let { width, height } = img;

  // Scale down preserving aspect ratio
  if (width > height) {
    if (width > maxWidth) {
      height = Math.round((height * maxWidth) / width);
      width = maxWidth;
    }
  } else {
    if (height > maxHeight) {
      width = Math.round((width * maxHeight) / height);
      height = maxHeight;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return img.src;
  }

  // White background ensures transparent PNGs don't become black in JPEG
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  let result = canvas.toDataURL('image/jpeg', quality);

  // Iterative quality step-down to stay within maxSizeBytes
  while (result.length > maxSizeBytes && quality > 0.36) {
    quality = Math.max(0.35, Number((quality - 0.14).toFixed(2)));
    result = canvas.toDataURL('image/jpeg', quality);
  }

  // If still above maxSizeBytes, progressively downscale dimensions
  let scaleAttempts = 0;
  while (result.length > maxSizeBytes && scaleAttempts < 3 && canvas.width > 320 && canvas.height > 320) {
    scaleAttempts += 1;
    canvas.width = Math.max(320, Math.round(canvas.width * 0.75));
    canvas.height = Math.max(320, Math.round(canvas.height * 0.75));
    const retryCtx = canvas.getContext('2d');
    if (!retryCtx) break;
    retryCtx.fillStyle = '#ffffff';
    retryCtx.fillRect(0, 0, canvas.width, canvas.height);
    retryCtx.imageSmoothingEnabled = true;
    retryCtx.imageSmoothingQuality = 'high';
    retryCtx.drawImage(img, 0, 0, canvas.width, canvas.height);
    result = canvas.toDataURL('image/jpeg', Math.max(0.45, quality));
  }

  return result;
}

/**
 * Compresses a base64 image string (e.g. from scanner hardware HTTP service).
 */
export async function compressBase64Image(
  base64Data: string,
  options: CompressionOptions = DOCUMENT_PRESET
): Promise<string> {
  if (!base64Data || typeof base64Data !== 'string') return '';

  // If it's a PDF, leave it untouched
  if (base64Data.startsWith('data:application/pdf') || base64Data.includes('application/pdf')) {
    return base64Data;
  }

  return new Promise((resolve) => {
    const timeout = setTimeout(() => resolve(base64Data), 7000);

    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      clearTimeout(timeout);
      try {
        const compressed = canvasCompress(img, options);
        resolve(compressed);
      } catch (err) {
        console.warn('Compression fallback to original:', err);
        resolve(base64Data);
      }
    };

    img.onerror = () => {
      clearTimeout(timeout);
      resolve(base64Data);
    };

    img.src = base64Data;
  });
}

/**
 * Compresses a File object (from <input type="file"> or dropzone).
 */
export async function compressImageFile(
  file: File,
  options: CompressionOptions = DOCUMENT_PRESET
): Promise<string> {
  if (!file) return '';

  // Pass-through for PDFs
  if (file.type === 'application/pdf') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('فشل قراءة ملف الـ PDF'));
      reader.readAsDataURL(file);
    });
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('فشل قراءة ملف الصورة'));
    reader.onload = async (e) => {
      const rawBase64 = e.target?.result as string;
      if (!rawBase64) return resolve('');
      try {
        const compressed = await compressBase64Image(rawBase64, options);
        resolve(compressed);
      } catch {
        resolve(rawBase64);
      }
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Convenience helper for avatar images (profile pictures).
 */
export async function compressAvatarFile(file: File): Promise<string> {
  return compressImageFile(file, AVATAR_PRESET);
}

/**
 * Compresses any input (File or base64 string) using document scan settings.
 */
export async function compressDocumentScan(
  input: File | string,
  options: CompressionOptions = DOCUMENT_PRESET
): Promise<string> {
  if (typeof input === 'string') {
    return compressBase64Image(input, options);
  }
  return compressImageFile(input, options);
}
