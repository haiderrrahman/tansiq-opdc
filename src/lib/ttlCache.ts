/**
 * غلاف كاش محلي موثّق بختم زمني (TTL) لمنع عرض بيانات قديمة منتهية الصلاحية من localStorage
 * قبل وصول البيانات الحية من Firestore.
 */
export const DEFAULT_LOCAL_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 ساعة

export function readTtlCache<T>(key: string, maxAgeMs: number = DEFAULT_LOCAL_CACHE_TTL_MS): T | null {
  if (typeof window === 'undefined' || !key) return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      typeof parsed.cachedAt === 'number' &&
      'data' in parsed
    ) {
      if (Date.now() - parsed.cachedAt <= maxAgeMs) {
        return parsed.data as T;
      }
      // منتهي الصلاحية: يُزال تلقائياً
      localStorage.removeItem(key);
      return null;
    }
    // كاش قديم بدون ختم زمني: يُتجاهل ويُزال لمنع عرض بيانات متقادمة
    localStorage.removeItem(key);
    return null;
  } catch {
    return null;
  }
}

export function writeTtlCache<T>(key: string, data: T): void {
  if (typeof window === 'undefined' || !key) return;
  try {
    localStorage.setItem(key, JSON.stringify({ data, cachedAt: Date.now() }));
  } catch {
    // تجاهل امتلاء مساحة التخزين المحلي
  }
}
