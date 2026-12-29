/** @type {import('next').NextConfig} */
const path = require('path');
// رقم الإصدار يُقرأ من سجل التحديثات وقت البناء (حتى لا يُحمَّل سجل التحديثات كاملاً مع كل صفحة)
const APP_VERSION = (() => {
  try {
    const src = require('fs').readFileSync(path.join(__dirname, 'src/lib/releaseNotes.ts'), 'utf8');
    const m = src.match(/version:\s*'([^']+)'/);
    return m ? m[1] : '';
  } catch (_) { return ''; }
})();
const BUILD_ID = process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || String(Date.now());

const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  reactStrictMode: false,
  env: {
    NEXT_PUBLIC_BUILD_ID: BUILD_ID,
    NEXT_PUBLIC_APP_VERSION: APP_VERSION,
  },
  // كل استيراد لـ firebase/firestore يمرّ بغلاف يتتبّع عمليات الحفظ (للتنبيه الذكي عند البطء أو الفشل)
  webpack: (config, { dev }) => {
    if (dev) return config; // في التجربة المحلية نستخدم المكتبة الأصلية مباشرة
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      'firebase/firestore$': path.resolve(__dirname, 'src/lib/firestoreTracked.ts'),
    };
    return config;
  },
  eslint: {
    ignoreDuringBuilds: false,
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        // ترويسات حماية عامة: منع تضمين الموقع داخل مواقع أخرى (clickjacking)، منع تخمين نوع الملفات، وفرض HTTPS
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(self), payment=()' },
        ],
      },
      {
        source: '/_next/static/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/fonts/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/scanner/Install-OPDC-Scanner.cmd',
        headers: [
          { key: 'Content-Type', value: 'application/octet-stream' },
          { key: 'Content-Disposition', value: 'attachment; filename="Install-OPDC-Scanner.cmd"' },
        ],
      },
      {
        source: '/scanner/OPDC-Scan-Agent-Win64.zip',
        headers: [
          { key: 'Content-Type', value: 'application/zip' },
          { key: 'Content-Disposition', value: 'attachment; filename="OPDC-Scan-Agent-Win64.zip"' },
        ],
      },
      {
        source: '/scanner/OPDC-Scan-Agent-Setup.exe',
        headers: [
          { key: 'Content-Type', value: 'application/octet-stream' },
          { key: 'Content-Disposition', value: 'attachment; filename="OPDC-Scan-Agent-Setup.exe"' },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate, proxy-revalidate' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
