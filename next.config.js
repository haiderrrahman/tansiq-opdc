/** @type {import('next').NextConfig} */
const path = require('path');
const BUILD_ID = process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || String(Date.now());

const nextConfig = {
  reactStrictMode: false,
  env: {
    NEXT_PUBLIC_BUILD_ID: BUILD_ID,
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
  async headers() {
    return [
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
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate, proxy-revalidate' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
