/**
 * حماية ذكية لمساحة التخزين المحلي (localStorage) ومنع انهيار الصفحات بسبب QuotaExceededError
 * (مثل تضخم سجل الإشعارات notifsHistory أو كاش المواقف).
 */

const CACHE_KEY_PREFIXES_BY_PRIORITY = [
  'opdc_shared_raw_',
  'opdc_shared_rows_',
  'evals_',
  'opdc_local_logs_cache',
  'opdc_committees_cache',
  'opdc_morning_status_',
  'notifsHistory',
];

function isQuotaError(err: any): boolean {
  if (!err) return false;
  const name = String(err?.name || '');
  const msg = String(err?.message || '').toLowerCase();
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err?.code === 22 ||
    err?.code === 1014 ||
    msg.includes('quota')
  );
}

/**
 * إزالة أكبر المفاتيح المؤقتة/غير الحرجة عند امتلاء localStorage لتحرير مساحة فورية
 */
export function evictDisposableStorageCaches(excludeKey?: string): number {
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  let freedBytes = 0;
  try {
    const entries: Array<{ key: string; len: number; priority: number }> = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || k === excludeKey) continue;
      const val = window.localStorage.getItem(k) || '';
      const prioIdx = CACHE_KEY_PREFIXES_BY_PRIORITY.findIndex((p) => k.startsWith(p));
      if (prioIdx !== -1 || val.length > 120_000) {
        entries.push({
          key: k,
          len: val.length,
          priority: prioIdx !== -1 ? prioIdx : 99,
        });
      }
    }
    // نحذف المفاتيح القابلة للاستبدال أولاً (الأكبر حجماً ضمن الأولوية)
    entries.sort((a, b) => a.priority - b.priority || b.len - a.len);
    for (const item of entries) {
      try {
        window.localStorage.removeItem(item.key);
        freedBytes += item.len;
        if (freedBytes > 1_200_000) break;
      } catch {}
    }
  } catch {}
  return freedBytes;
}

/**
 * تنظيف استباقي عند فتح النظام إذا كانت بعض مفاتيح الكاش أو notifsHistory متضخمة
 */
export function cleanupBloatedStorage(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const rawNotifs = window.localStorage.getItem('notifsHistory');
    if (rawNotifs && rawNotifs.length > 60_000) {
      try {
        const parsed = JSON.parse(rawNotifs);
        if (Array.isArray(parsed)) {
          saveCompactNotifsHistory(parsed);
        } else {
          window.localStorage.removeItem('notifsHistory');
        }
      } catch {
        window.localStorage.removeItem('notifsHistory');
      }
    }

    // حساب الحجم الكلي التقريبي لـ localStorage وتقليص الكاش المؤقت إذا تجاوز ~2.8MB
    let totalChars = 0;
    const heavyCaches: Array<{ key: string; len: number }> = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      const v = window.localStorage.getItem(k) || '';
      totalChars += v.length;
      if (
        k.startsWith('opdc_shared_raw_') ||
        k.startsWith('opdc_shared_rows_') ||
        k.startsWith('opdc_local_logs_cache')
      ) {
        heavyCaches.push({ key: k, len: v.length });
      }
    }

    if (totalChars > 2_600_000) {
      heavyCaches.sort((a, b) => b.len - a.len);
      for (const item of heavyCaches) {
        try {
          window.localStorage.removeItem(item.key);
          totalChars -= item.len;
          if (totalChars < 1_800_000) break;
        } catch {}
      }
    }
  } catch {}
}

/**
 * ترقيع آمن عام لـ Storage.prototype.setItem في المتصفح حتى لا يتسبب امتلاء الحصة
 * في انهيار واجهة المستخدم برسالة "تعذر تحميل الصفحة" في أي صفحة من صفحات النظام.
 */
export function installGlobalQuotaSafeStorage(): void {
  if (typeof window === 'undefined' || typeof Storage === 'undefined') return;
  try {
    const proto = Storage.prototype as any;
    if (proto.setItem && proto.setItem.__opdcQuotaSafe) return;

    const origSetItem = proto.setItem;
    const wrappedSetItem = function (this: Storage, key: string, value: string) {
      try {
        return origSetItem.call(this, key, value);
      } catch (err: any) {
        if (!isQuotaError(err)) throw err;
        try {
          if (this === window.localStorage) {
            evictDisposableStorageCaches(key);
            try {
              return origSetItem.call(this, key, value);
            } catch {
              // إذا كانت القيمة نفسها ضخمة جداً (> 600KB) مثل كاش مؤقت أو notifsHistory نتجاهل الحفظ بدل كسر الصفحة
              if (key === 'notifsHistory') {
                try { window.localStorage.removeItem('notifsHistory'); } catch {}
              }
              return;
            }
          }
        } catch {}
        return;
      }
    };
    (wrappedSetItem as any).__opdcQuotaSafe = true;
    proto.setItem = wrappedSetItem;
  } catch {}
}

/**
 * حفظ مضغوط وآمن لسجل الإشعارات (يمنع تضخم notifsHistory أو تخزين صور/بيانات ضخمة)
 */
export function saveCompactNotifsHistory(notifs: any[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const compact = (Array.isArray(notifs) ? notifs : []).slice(0, 35).map((n: any) => {
      const rawTitle = String(n?.title || '').slice(0, 110);
      const rawMsg = String(n?.msg || n?.message || n?.details || '').slice(0, 180);
      return {
        id: n?.id || '',
        title: rawTitle,
        msg: rawMsg,
        message: rawMsg,
        body: rawMsg,
        type: n?.type || 'info',
        broadcastType: n?.broadcastType || undefined,
        tab: n?.tab || undefined,
        dept: n?.dept || n?.department || undefined,
        departmentId: n?.departmentId || undefined,
        reportKey: n?.reportKey || undefined,
        supervisingDivisionKey: n?.supervisingDivisionKey || undefined,
        notifPermKeys: Array.isArray(n?.notifPermKeys) ? n.notifPermKeys.slice(0, 12) : undefined,
        targetUrl: typeof n?.targetUrl === 'string' ? n.targetUrl.slice(0, 200) : undefined,
        centralTargetUrl: typeof n?.centralTargetUrl === 'string' ? n.centralTargetUrl.slice(0, 200) : undefined,
        localTheatrical: Boolean(n?.localTheatrical),
        time: n?.time || n?.createdAt || '',
        timestamp: typeof n?.timestamp === 'number'
          ? n.timestamp
          : (n?.timestamp?.seconds ? { seconds: n.timestamp.seconds } : undefined),
        category: n?.category || '',
        link: typeof n?.link === 'string' ? n.link.slice(0, 160) : undefined,
        read: Boolean(n?.read),
      };
    }).filter((x) => x.id);

    for (const count of [35, 18, 8]) {
      const payload = JSON.stringify(compact.slice(0, count));
      if (payload.length > 45_000 && count > 8) continue;
      try {
        window.localStorage.setItem('notifsHistory', payload);
        return;
      } catch (err) {
        if (isQuotaError(err)) {
          evictDisposableStorageCaches('notifsHistory');
        }
      }
    }
    try { window.localStorage.removeItem('notifsHistory'); } catch {}
  } catch {
    try { window.localStorage.removeItem('notifsHistory'); } catch {}
  }
}
