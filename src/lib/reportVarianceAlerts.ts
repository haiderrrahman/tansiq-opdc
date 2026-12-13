import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';

/**
 * حساب عدد أيام الأسبوع بدقة:
 * الأسابيع 1 و 2 و 3 = 7 أيام،
 * الأسبوع 4 = من يوم 22 حتى نهاية الشهر (7 إلى 10 أيام حسب عدد أيام الشهر).
 */
export function getWeekDaysCount(monthStr?: string, weekVal?: number | string): number {
  const w = Number(weekVal);
  if (!monthStr || !monthStr.includes('-') || !w || w < 1 || w > 4) return 7;
  if (w < 4) return 7;
  const [y, m] = monthStr.split('-').map(Number);
  if (!y || !m) return 7;
  const daysInMonth = new Date(y, m, 0).getDate();
  return Math.max(7, daysInMonth - 21);
}

/**
 * تحديد الفترة السابقة (أسبوع سابق أو شهر سابق) مع عدد أيام كل فترة بدقة.
 */
export function getPreviousComparisonPeriod(
  periodType: 'weekly' | 'monthly' | 'daily',
  selectedMonth: string,
  selectedWeek?: number | string
): {
  targetMonth: string;
  targetWeek?: number;
  curDays: number;
  prevDays: number;
  daysMatched: boolean;
  label: string;
} | null {
  if (!selectedMonth || selectedMonth === 'all' || !selectedMonth.includes('-')) return null;
  const [y, m] = selectedMonth.split('-').map(Number);
  if (!y || !m) return null;

  if (periodType === 'weekly') {
    const w = Number(selectedWeek);
    if (!w || w < 1 || w > 4) return null;
    const curDays = getWeekDaysCount(selectedMonth, w);
    let prevMonth = selectedMonth;
    let prevWeek = w - 1;
    if (prevWeek < 1) {
      const prevDate = new Date(y, m - 2, 1);
      prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
      prevWeek = 4;
    }
    const prevDays = getWeekDaysCount(prevMonth, prevWeek);
    return {
      targetMonth: prevMonth,
      targetWeek: prevWeek,
      curDays,
      prevDays,
      daysMatched: curDays === prevDays,
      label: `الأسبوع ${prevWeek} (${prevMonth})`,
    };
  }

  if (periodType === 'monthly') {
    const prevDate = new Date(y, m - 2, 1);
    const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
    const curDays = new Date(y, m, 0).getDate();
    const prevDays = new Date(prevDate.getFullYear(), prevDate.getMonth() + 1, 0).getDate();
    return {
      targetMonth: prevMonth,
      curDays,
      prevDays,
      daysMatched: curDays === prevDays,
      label: `شهر ${prevMonth}`,
    };
  }

  return null;
}

export interface VarianceEvalResult {
  currentVal: number;
  prevVal: number;
  diff: number;
  diffPct: number;
  curDays: number;
  prevDays: number;
  daysMatched: boolean;
  usedDailyNormalization: boolean;
  isSignificant: boolean;
  direction: 'increase' | 'decrease' | 'stable';
  explanation: string;
}

/**
 * مقارنة قيمتين مع مراعاة عدد الأيام للمواقف الأسبوعية:
 * - عند تطابق الأيام (مثلاً 7 أيام مقابل 7 أيام): مقارنة مباشرة وتنبيه عند التفاوت الكبير.
 * - عند اختلاف الأيام (مثلاً الأسبوع الرابع 9-10 أيام مقابل الأول 7 أيام): مقارنة بالمعدل اليومي لتفادي الفروقات الوهمية.
 */
export function evaluatePeriodVariance(params: {
  currentVal: number;
  prevVal: number;
  isWeekly: boolean;
  curDays: number;
  prevDays: number;
  isCumulative?: boolean;
  thresholdPct?: number;
  minAbsDiff?: number;
}): VarianceEvalResult {
  const {
    currentVal,
    prevVal,
    isWeekly,
    curDays,
    prevDays,
    isCumulative = true,
    thresholdPct = 20,
    minAbsDiff = 5,
  } = params;

  const daysMatched = !isWeekly || curDays === prevDays;
  const usedDailyNormalization = isWeekly && isCumulative && curDays !== prevDays;
  const effCur = usedDailyNormalization && curDays > 0 ? currentVal / curDays : currentVal;
  const effPrev = usedDailyNormalization && prevDays > 0 ? prevVal / prevDays : prevVal;
  const diff = currentVal - prevVal;
  const diffPct = effPrev > 0 ? Math.round(((effCur - effPrev) / effPrev) * 100) : 0;
  const isSignificant = prevVal > 0 && Math.abs(diffPct) >= thresholdPct && Math.abs(diff) >= minAbsDiff;
  const direction: 'increase' | 'decrease' | 'stable' =
    diffPct > 0 ? 'increase' : diffPct < 0 ? 'decrease' : 'stable';

  const explanation = !isWeekly
    ? `مقارنة شهرية (${diffPct > 0 ? '+' : ''}${diffPct}%)`
    : daysMatched
    ? `الأيام متطابقة (${curDays} أيام مقابل ${prevDays} أيام) — فرق فعلي ${diffPct > 0 ? '+' : ''}${diffPct}%`
    : `تمت مراعاة فرق الأيام (${curDays} أيام مقابل ${prevDays} أيام) والمقارنة بالمعدل اليومي (${diffPct > 0 ? '+' : ''}${diffPct}%)`;

  return {
    currentVal,
    prevVal,
    diff,
    diffPct,
    curDays,
    prevDays,
    daysMatched,
    usedDailyNormalization,
    isSignificant,
    direction,
    explanation,
  };
}

export interface DispatchVarianceAlertParams {
  scope: 'division' | 'unified';
  divisionKey: string; // 'central' | 'southern' | 'middle' | 'western' | 'all'
  divisionLabel: string;
  reportKey: string;
  reportTitle: string;
  periodKey: string;
  periodLabel: string;
  daysMatched: boolean;
  curDays: number;
  prevDays: number;
  alertsCount: number;
  maxDiffPct: number;
  direction: 'increase' | 'decrease';
  summaryText: string;
  targetUrl: string;
}

/**
 * إرسال إشعار تلقائي موحد (بدون تكرار لنفس التقرير والفترة) إلى:
 * - الشعبة المعنية (عند scope='division')
 * - مدير القسم ووكيل مدير القسم (للموقف الكلي أو الفروقات الكبيرة في الشعب)
 */
export async function dispatchReportVarianceNotification(params: DispatchVarianceAlertParams): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!params.alertsCount || params.alertsCount <= 0) return;

  const safePeriod = String(params.periodKey || 'cur').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeDiv = String(params.divisionKey || 'all').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeRep = String(params.reportKey || 'rep').replace(/[^a-zA-Z0-9_-]/g, '_');
  const docId = `var_${params.scope}_${safeDiv}_${safeRep}_${safePeriod}`;

  // توقيع لمنع التكرار المتكرر في نفس الجلسة طالما لم تتغير النسبة أو عدد التنبيهات
  const sig = `${params.alertsCount}_${params.maxDiffPct}_${params.direction}`;
  const storageKey = `opdc_var_notif_sent_${docId}`;
  try {
    if (sessionStorage.getItem(storageKey) === sig) return;
    sessionStorage.setItem(storageKey, sig);
  } catch {}

  const dirWord = params.direction === 'increase' ? 'زيادة كبيرة' : 'انخفاض كبير';
  const daysTag = params.daysMatched
    ? `(تطابق الأيام: ${params.curDays} مقابل ${params.prevDays})`
    : `(بالمعدل اليومي: ${params.curDays} مقابل ${params.prevDays} أيام)`;

  const title =
    params.scope === 'unified'
      ? `تنبيه فرق في الموقف الكلي: ${dirWord} (${params.maxDiffPct > 0 ? '+' : ''}${params.maxDiffPct}%)`
      : `تحذير فرق بالموقف — ${params.divisionLabel}: ${dirWord} (${params.maxDiffPct > 0 ? '+' : ''}${params.maxDiffPct}%)`;

  const message = `${params.reportTitle} — ${params.periodLabel} ${daysTag}: ${params.summaryText}`;

  try {
    await setDoc(
      doc(db, 'admin_broadcasts', docId),
      {
        type: 'report_variance_alert',
        broadcastType: 'report_variance_alert',
        scope: params.scope,
        divisionKey: params.divisionKey,
        department: params.divisionLabel,
        reportKey: params.reportKey,
        reportTitle: params.reportTitle,
        periodKey: params.periodKey,
        periodLabel: params.periodLabel,
        daysMatched: params.daysMatched,
        curDays: params.curDays,
        prevDays: params.prevDays,
        alertsCount: params.alertsCount,
        maxDiffPct: params.maxDiffPct,
        direction: params.direction,
        title,
        message,
        targetUrl: params.targetUrl,
        timestamp: serverTimestamp(),
        timestampMs: Date.now(),
        createdAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (err) {
    // تجاهل صامت إذا لم تتوفر صلاحية الكتابة للمستخدم العادي (المسؤولون والمشرفون يكتبونه تلقائياً)
    console.debug('Variance notification notice:', (err as any)?.message);
  }
}
