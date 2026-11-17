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
];

function isPublic(req: NextRequest): boolean {
  const p = req.nextUrl.pathname.replace(/\/+$/, '');
  return PUBLIC_ROUTES.some((r) => r.path === p && r.methods.includes(req.method));
}

function deny(status: number, error: string) {
  return NextResponse.json({ ok: false, success: false, error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function middleware(req: NextRequest) {
  if (req.method === 'OPTIONS') return NextResponse.next();

  // لا يُسمح للطلب بتمرير هوية مزيفة عبر هذه الترويسات
  const headers = new Headers(req.headers);
  headers.delete('x-opdc-uid');
  headers.delete('x-opdc-email');

  if (isPublic(req)) return NextResponse.next({ request: { headers } });

  const token = bearerFrom(req.headers.get('authorization'));
  if (!token) return deny(401, 'غير مصرح: يجب تسجيل الدخول');

  const verified = await verifyFirebaseIdToken(token);
  if (!verified) return deny(401, 'غير مصرح: انتهت الجلسة أو رمز الدخول غير صالح — أعد تسجيل الدخول');
  if (verified.anonymous) return deny(403, 'مرفوض: هذه العملية تتطلب حساباً مسجلاً');

  headers.set('x-opdc-uid', verified.uid);
  headers.set('x-opdc-email', verified.email);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ['/api/:path*'],
};
