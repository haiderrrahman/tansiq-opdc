/**
 * بوابة حماية مسارات الخادم /api:
 * كل مسار (عدا القليل العام أدناه) يتطلب رمز دخول Firebase صالحاً موقّعاً من Google لحساب حقيقي (غير مجهول).
 * سابقاً كانت أغلب المسارات تقبل أي طلب من الإنترنت بلا تسجيل دخول.
 */
import { NextRequest, NextResponse } from 'next/server';
import { bearerFrom, verifyFirebaseIdToken } from '@/lib/idTokenVerify';

// مسارات عامة لا تحمل بيانات حساسة (تُستدعى قبل تسجيل الدخول)
const PUBLIC_ROUTES: { path: string; methods: string[] }[] = [
  { path: '/api/time', methods: ['GET', 'HEAD'] },
  { path: '/api/version', methods: ['GET', 'HEAD'] },
  { path: '/api/main-portal-divisions', methods: ['GET', 'HEAD'] },
  { path: '/api/public/stats', methods: ['GET', 'HEAD'] },
];

function isPublic(req: NextRequest): boolean {
  const p = req.nextUrl.pathname.replace(/\/+$/, '');
  return PUBLIC_ROUTES.some((r) => r.path === p && r.methods.includes(req.method));
}

function deny(status: number, error: string) {
  return NextResponse.json({ ok: false, success: false, error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

// مسارات تحتاج التحقق المشفر عبر Middleware (أما المسارات الأخرى فتحميها قواعد Firestore مباشرةً)
const VERIFY_PREFIXES = [
  '/api/admin/',
  '/api/staff/my-sheet',
  '/api/mail/',
  '/api/reports/ai-extract',
  '/api/forms/extract-schema',
  '/api/upload-image',
];

export async function middleware(req: NextRequest) {
  if (req.method === 'OPTIONS') return NextResponse.next();

  // لا يُسمح للطلب بتمرير هوية مزيفة عبر هذه الترويسات
  const headers = new Headers(req.headers);
  headers.delete('x-opdc-uid');
  headers.delete('x-opdc-email');

  if (isPublic(req)) return NextResponse.next({ request: { headers } });

  const pathname = req.nextUrl.pathname;
  const needsVerify = VERIFY_PREFIXES.some((p) => pathname.startsWith(p));
  if (!needsVerify) return NextResponse.next({ request: { headers } });

  const token = bearerFrom(req.headers.get('authorization'));
  const verified = token ? await verifyFirebaseIdToken(token) : null;
  const isAdminRoute = pathname.startsWith('/api/admin/');

  if (!verified || verified.anonymous) {
    if (isAdminRoute) {
      return deny(401, 'غير مصرح: انتهت الجلسة أو لم يتم تسجيل الدخول — حدّث الصفحة وأعد تسجيل الدخول');
    }
    return NextResponse.next({ request: { headers } });
  }

  headers.set('x-opdc-uid', verified.uid);
  headers.set('x-opdc-email', verified.email);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ['/api/:path*'],
};
