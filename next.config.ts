import type { NextConfig } from 'next';
// Resolved at config-load time by Next's TS config loader (SWC + require hook), so the header list follows the languages
// that actually have pages (content/i18n/<lang>/slots) instead of a hard-coded copy.
import { HREFLANG, activeLocales } from './src/lib/i18n';

/**
 * Content-Language for the translated sections (/es, /tr, …). The <html lang> is still "en" for every route (one root
 * layout), and Bing treats the header as a stronger language signal than hreflang, so this is where /tr says "tr".
 */
const languageHeaders = activeLocales().flatMap((l) => [
  { source: `/${l}`, headers: [{ key: 'Content-Language', value: HREFLANG[l] }] },
  { source: `/${l}/:path*`, headers: [{ key: 'Content-Language', value: HREFLANG[l] }] },
]);

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  trailingSlash: false,
  // Inlined at build, so server HTML and the browser agree on the year. Reading the clock in both broke hydration on
  // 1 January, when the browser said 2027 and the prebuilt pages still said 2026.
  env: { BUILD_YEAR: String(new Date().getFullYear()) },
  images: {
    formats: ['image/avif', 'image/webp'],
    // Add provider press-kit / CDN hosts here once image licensing is in place.
    remotePatterns: [],
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // Affiliate redirects must never be indexed or cached by shared caches.
      { source: '/go/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Cache-Control', value: 'private, no-store' }] },
      // Logos in /public default to max-age=0. Keep them for a day, then refresh in the background.
      { source: '/:dir(casinos|providers)/:file(.+\\.(?:svg|png|webp|jpg|avif))', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] },
      ...languageHeaders,
    ];
  },
  async rewrites() {
    // /sitemap.xml serves the sitemap index (the split sitemaps live at /sitemap/<id>.xml).
    return { beforeFiles: [{ source: '/sitemap.xml', destination: '/sitemap-index.xml' }], afterFiles: [], fallback: [] };
  },
  async redirects() {
    return [
      // Common legacy/alias patterns -> canonical structure
      { source: '/slot/:provider/:slot', destination: '/slots/:provider/:slot', permanent: true },
      { source: '/provider/:provider', destination: '/providers/:provider', permanent: true },
      { source: '/category/:slug', destination: '/best/:slug', permanent: true },
      // Automatic comparison pairs that no longer exist (404s in Search Console)
      ...['le-prechaun', 'le-viking', 'le-bunny', 'le-pharaoh'].map((s) => ({ source: `/compare/le-zeus-vs-${s}`, destination: `/slots/hacksaw-gaming/${s}`, permanent: true })),
      { source: '/compare/big-bass-bonanza-vs-big-bass-halloween', destination: '/slots/pragmatic-play/big-bass-halloween', permanent: true },
    ];
  },
};

export default nextConfig;
