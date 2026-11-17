/**
 * التحقق من رمز دخول Firebase (ID Token) على الخادم بدون حساب خدمة:
 * يُتحقق من التوقيع بمفاتيح Google العامة، ومن الجهة المصدِرة والمشروع وانتهاء الصلاحية.
 * يعمل في Edge (middleware) وفي Node (مسارات API).
 */
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

const PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'logsty';
const JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

export type VerifiedToken = {
  uid: string;
  email: string;
  provider: string;
  anonymous: boolean;
  payload: JWTPayload & Record<string, any>;
};

export function bearerFrom(headerValue: string | null | undefined): string {
  const h = String(headerValue || '');
  const t = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  return t && t !== 'null' && t !== 'undefined' ? t : '';
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedToken | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: `https://securetoken.google.com/${PROJECT_ID}`,
      audience: PROJECT_ID,
      algorithms: ['RS256'],
    });
    const p = payload as JWTPayload & Record<string, any>;
    const uid = String(p.sub || '');
    if (!uid) return null;
    const provider = String(p.firebase?.sign_in_provider || '');
    return {
      uid,
      email: String(p.email || '').toLowerCase(),
      provider,
      anonymous: provider === 'anonymous',
      payload: p,
    };
  } catch {
    return null;
  }
}
