import type { NextConfig } from 'next';
import {aymanPublicPaths} from './src/lib/companies/ayman-public-paths';

// The read-only local launcher pins 127.0.0.1:54328 / localhost:3000; an isolated worktree preview declares
// another loopback pair through its environment. Only loopback values are ever accepted here.
const localRelayOrigin = /^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')
  ? (process.env.NEXT_PUBLIC_SUPABASE_URL as string) : 'http://127.0.0.1:54328';
const localAppPort = /^http:\/\/localhost:(\d{4,5})$/.exec(process.env.APP_ORIGIN ?? '')?.[1] ?? '3000';
const contentSecurityPolicy = [
  "base-uri 'self'", "object-src 'none'", "frame-ancestors 'self'",
  ...(process.env.NODE_ENV === 'development' && process.env.PROBASHLINK_LOCAL_READ_ONLY === 'true' ? [
    "default-src 'self'", "script-src 'self' 'unsafe-eval' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'",
    `connect-src 'self' ${localRelayOrigin} ws://localhost:${localAppPort} ws://127.0.0.1:${localAppPort}`,
    "img-src 'self' data: blob:", "font-src 'self' data:", "media-src 'self' blob:",
    "worker-src 'self' blob:", "form-action 'self'",
  ] : []),
].join('; ');

const nextConfig: NextConfig = {
  outputFileTracingRoot: process.cwd(),
  devIndicators: process.env.APP_ENV === 'isolated' ? false : undefined,
  typescript: { ignoreBuildErrors: false },
  poweredByHeader: false,
  // The bounded PDF-inspection worker resolves this package with native Node.js.
  serverExternalPackages: ['pdf-lib', '@napi-rs/canvas'],
  outputFileTracingIncludes: {
    '/api/cron/medical-*': ['./src/lib/central-services/fonts/HindSiliguri-Regular.ttf', './src/lib/central-services/fonts/HindSiliguri-Bold.ttf', './src/lib/central-services/fonts/HindSiliguri-OFL.txt', './public/images/master-dashboard/alislah-logo-20261018.jpg'],
    '/api/medical-payments/*': ['./src/lib/central-services/fonts/HindSiliguri-Regular.ttf', './src/lib/central-services/fonts/HindSiliguri-Bold.ttf', './src/lib/central-services/fonts/HindSiliguri-OFL.txt', './public/images/master-dashboard/alislah-logo-20261018.jpg'],
    '/api/admin/medical-browser/worker': ['./src/lib/central-services/fonts/NotoSansBengali.ttf', './src/lib/central-services/fonts/OFL.txt', './public/images/master-dashboard/alislah-logo-20261018.jpg', './public/images/thawabet-logo.png', './public/images/srp-logo.png', './public/images/mahmuda-global-logo-20261021.png', './public/company-logos/ayman.png'],
    '/api/reports/daily-og': ['./public/mahmuda-site/assets/eff4a411c6e1.ttf', './public/mahmuda-site/assets/10371d0a26ad.ttf'],
    '/api/central-services': ['./src/lib/central-services/fonts/*.ttf', './src/lib/central-services/fonts/OFL.txt', './public/brand/logos/logo-print.png'],
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? { exclude: ['error', 'warn'] } : false,
  },
  images: {
    // Private documents use authenticated delivery, never this optimizer.
    remotePatterns: [],
  },
  async redirects() {
    const hosts = ['srprl33.com', 'www.srprl33.com', 'flyayman.com', 'www.flyayman.com'];
    const workspacePaths = ['/login', '/reset-password', '/auth/:path*', '/admin/:path*', '/management/:path*', '/mobile/:path*'];
    return [
      { source: '/:path*', has: [{ type: 'host' as const, value: 'www.flyayman.com' }], destination: 'https://flyayman.com/:path*', permanent: true },
      { source: '/:path*', has: [{ type: 'host' as const, value: 'www.srprl33.com' }], destination: 'https://srprl33.com/:path*', permanent: true },
      ...hosts.flatMap(host => workspacePaths.map(source => ({ source, has: [{ type: 'host' as const, value: host }], destination: `https://probashlink.com${source}`, permanent: false }))),
      { source: '/management/staff-group/:company', destination: '/management/staff-chat/:company', permanent: false },
      { source: '/management/companies/:path*', destination: '/management/agencies/:path*', permanent: false },
      { source: '/srp', has: [{ type: 'host' as const, value: 'srprl33.com' }], destination: 'https://srprl33.com/', permanent: true },
    ];
  },
  async rewrites() {
    const hosts = ['thawabetra.com', 'www.thawabetra.com'];
    return { beforeFiles: aymanPublicPaths.map(source => ({source:String(source),has:[{type:'host' as const,value:'flyayman.com'}],destination:source==='/'?'/ayman':`/ayman${source}`})).concat([
      {source:'/robots.txt',has:[{type:'host' as const,value:'flyayman.com'}],destination:'/ayman-site/robots.txt'},
      {source:'/sitemap.xml',has:[{type:'host' as const,value:'flyayman.com'}],destination:'/ayman-site/sitemap.xml'},
    ]).concat(hosts.flatMap(host => [
      { source: '/', has: [{ type: 'host' as const, value: host }], destination: '/thawabet-site/index.html' },
      { source: '/robots.txt', has: [{ type: 'host' as const, value: host }], destination: '/thawabet-site/robots.txt' },
      { source: '/sitemap.xml', has: [{ type: 'host' as const, value: host }], destination: '/thawabet-site/sitemap.xml' },
    ])).concat(['srprl33.com', 'www.srprl33.com'].flatMap(host => [
      { source: '/', has: [{ type: 'host' as const, value: host }], destination: '/srp' },
      { source: '/robots.txt', has: [{ type: 'host' as const, value: host }], destination: '/srp/robots.txt' },
      { source: '/sitemap.xml', has: [{ type: 'host' as const, value: host }], destination: '/srp/sitemap.xml' },
    ])), afterFiles: [], fallback: [] };
  },
  async headers() {
    const isolated = process.env.PROBASHLINK_ISOLATED_BUILD === '1';
    const policy = "base-uri 'self'; object-src 'none'; frame-ancestors 'self'";
    const isolatedPolicy = "; default-src 'self'; connect-src 'self'; form-action 'self'; " +
      "img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; " +
      "script-src 'self' 'unsafe-inline'" + (process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : '');
    return [{ source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Content-Security-Policy', value: isolated ? policy + isolatedPolicy : contentSecurityPolicy },
    ] }, { source: '/upgrade-preview/owner-setup', headers: [
      { key: 'Cache-Control', value: 'private, no-store' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    ] }, { source: '/downloads/ProbashLink-1.0.14.apk', headers: [
      { key: 'Content-Type', value: 'application/vnd.android.package-archive' },
      { key: 'Content-Disposition', value: 'attachment; filename="ProbashLink-1.0.14.apk"' },
      { key: 'Cache-Control', value: 'public, max-age=3600' },
    ] }, { source: '/company-logos/company-marks-7672e3f22523.webp', headers: [
      { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
    ] }, { source: '/downloads/ProbashLink-1.0.15.apk', headers: [
      { key: 'Content-Type', value: 'application/vnd.android.package-archive' },
      { key: 'Content-Disposition', value: 'attachment; filename="ProbashLink-1.0.15.apk"' },
      { key: 'Cache-Control', value: 'public, max-age=3600' },
    ] }, { source: '/sw.js', headers: [
      { key: 'Cache-Control', value: 'no-store' },
      { key: 'Service-Worker-Allowed', value: '/' },
    ] }];
  },
};
export default nextConfig;
