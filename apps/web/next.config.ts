import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import type { NextConfig } from 'next';

const repoRoot = resolve(__dirname, '../..');

function stampGit(cmd: string): string | null {
  try {
    return execSync(cmd, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      cwd: repoRoot,
    }).trim();
  } catch {
    return null;
  }
}

const buildCommit = stampGit('git rev-parse --short HEAD') || 'unknown';
const porcelain = stampGit('git status --porcelain -- apps packages scripts e2e');
const buildDirty = porcelain === null || porcelain !== '' ? 'dirty' : 'clean';
const buildTime = new Date().toISOString();

const apiOrigin = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
const useLocalProxy =
  apiOrigin.includes('localhost:') || apiOrigin.includes('127.0.0.1:');

const nextConfig: NextConfig = {
  // A second dev server (audit, Playwright) needs its own build folder. Two servers on one `.next` break each other.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  output: 'standalone',
  devIndicators: false,
  env: {
    NEXT_PUBLIC_MK_BUILD_COMMIT: buildCommit,
    NEXT_PUBLIC_MK_BUILD_DIRTY: buildDirty,
    NEXT_PUBLIC_MK_BUILD_TIME: buildTime,
  },
  async rewrites() {
    if (!useLocalProxy) return [];
    return [
      { source: '/api/v1/:path*', destination: `${apiOrigin}/api/v1/:path*` },
      { source: '/health', destination: `${apiOrigin}/health` },
    ];
  },
  async headers() {
    // public/ files aren't content-hashed like _next/static, so Next serves
    // them with max-age=0 by default (safe, but means every visit re-fetches
    // multi-MB hero/background assets). These paths already follow a manual
    // cache-busting convention (?v=N query strings on assets that get
    // replaced), so long-lived caching is safe: bump the query string (as the
    // hero assets already do) when replacing a file in place.
    const longCache = [
      { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
    ];
    // Security headers for HTML/document responses. CSP is intentionally
    // omitted (no report endpoint yet; Report-Only would be inert noise).
    const securityHeaders = [
      { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      {
        key: 'Permissions-Policy',
        value: 'camera=(), microphone=(), geolocation=(), payment=()',
      },
    ];
    return [
      { source: '/images/:path*', headers: longCache },
      { source: '/video/:path*', headers: longCache },
      { source: '/fonts/:path*', headers: longCache },
      { source: '/brand/:path*', headers: longCache },
      { source: '/:path*', headers: securityHeaders },
      {
        source: '/invitar',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Cache-Control', value: 'private, no-store' },
        ],
      },
      {
        source: '/register',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Cache-Control', value: 'private, no-store' },
        ],
      },
      {
        source: '/reset-password',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'Cache-Control', value: 'private, no-store' },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/prestaciones',
        destination: '/sistema',
        permanent: true,
      },
      {
        source: '/quienes-somos',
        destination: '/manifiesto',
        permanent: true,
      },
      {
        source: '/porque-mk',
        destination: '/manifiesto',
        permanent: true,
      },
      {
        source: '/base-conceptual',
        destination: '/marco-central',
        permanent: true,
      },
      // Server redirect() in these member pages crashed the client router on a direct load.
      { source: '/mente', destination: '/panel', permanent: false },
      { source: '/cuerpo', destination: '/panel', permanent: false },
      { source: '/espiritu', destination: '/panel', permanent: false },
      { source: '/asesores', destination: '/panel', permanent: false },
      { source: '/ruta', destination: '/panel', permanent: false },
      { source: '/calendario', destination: '/semana', permanent: false },
      { source: '/perfil', destination: '/explorar', permanent: false },
      { source: '/perfil/reevaluar', destination: '/reevaluar', permanent: false },
      { source: '/proposito/hoja', destination: '/proposito', permanent: false },
    ];
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 828, 1080, 1200, 1440, 1920, 2560, 3840],
  },
};

export default nextConfig;
