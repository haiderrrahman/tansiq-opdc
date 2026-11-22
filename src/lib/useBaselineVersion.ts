'use client';

import { useEffect, useState } from 'react';
import { isBaselineLoaded, loadBaselineData } from '@/lib/branchReportBaseline';

/** رقم يتغير عند اكتمال تحميل السجلات الأساسية (لإعادة بناء العرض مرة واحدة) */
export function useBaselineVersion(): number {
  const [v, setV] = useState(isBaselineLoaded() ? 1 : 0);
  useEffect(() => {
    if (isBaselineLoaded()) { setV((x) => x || 1); return; }
    let alive = true;
    loadBaselineData().then(() => { if (alive) setV((x) => x + 1); });
    return () => { alive = false; };
  }, []);
  return v;
}
