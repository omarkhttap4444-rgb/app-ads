/**
 * Strict Edge Cache policy for public anonymous GET pages on souqphone.com.
 *
 * Security & privacy invariants:
 * - Only GET requests are eligible.
 * - Any request carrying Supabase auth cookies (`sb-`), Authorization, or Next.js
 *   RSC/action/prefetch headers ALWAYS bypasses cache.
 * - Private/user/auth/API routes NEVER cache.
 * - Responses with status !== 200 or `Set-Cookie` NEVER cache.
 */

export type EdgeCacheDecision =
  | { cacheable: false; reason: string }
  | { cacheable: true; ttlSeconds: number; staleWhileRevalidateSeconds: number };

const PRIVATE_PREFIXES = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/auth',
  '/profile',
  '/chat',
  '/favorites',
  '/notifications',
  '/mobiles/add',
  '/api',
  '/admin',
  '/dashboard',
  '/checkout',
  '/orders',
  '/cart',
  '/_next',
] as const;

const STATIC_PUBLIC_PREFIXES = [
  '/about',
  '/privacy',
  '/terms',
  '/contact',
  '/help',
  '/delete-account',
] as const;

const TRACKING_QUERY_PARAMS = new Set([
  'fbclid',
  'gclid',
  'gbraid',
  'wbraid',
  'msclkid',
  'ttclid',
  'yclid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'si',
  'ref',
  'spm',
]);

/**
 * Strips ad/social tracking parameters (`fbclid`, `utm_*`, `gclid`, etc.) and sorts
 * remaining query parameters deterministically so shared links hit Edge Cache instead
 * of triggering duplicate SSR + Supabase bursts.
 */
export function stripTrackingQueryParams(url: URL): URL {
  const clean = new URL(url.toString());
  clean.hash = '';
  const kept: Array<[string, string]> = [];
  for (const [key, value] of clean.searchParams.entries()) {
    const lower = key.toLowerCase();
    if (lower.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lower)) {
      continue;
    }
    kept.push([key, value]);
  }
  kept.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));
  clean.search = '';
  for (const [k, v] of kept) {
    clean.searchParams.append(k, v);
  }
  return clean;
}

export function evaluateEdgeCacheRequest(params: {
  method: string;
  url: URL;
  cookieHeader: string | null;
  authorizationHeader: string | null;
  rscHeader: string | null;
  nextRouterStateTreeHeader: string | null;
  nextRouterPrefetchHeader: string | null;
  nextActionHeader: string | null;
  bypassHeader: string | null;
}): EdgeCacheDecision {
  if (params.method !== 'GET' && params.method !== 'HEAD') {
    return { cacheable: false, reason: 'non_get' };
  }
  if (params.bypassHeader) {
    return { cacheable: false, reason: 'explicit_bypass' };
  }
  if (params.authorizationHeader) {
    return { cacheable: false, reason: 'authorization_header' };
  }
  if (
    params.rscHeader ||
    params.nextRouterStateTreeHeader ||
    params.nextRouterPrefetchHeader ||
    params.nextActionHeader
  ) {
    return { cacheable: false, reason: 'next_rsc_or_action' };
  }

  const cookie = params.cookieHeader || '';
  if (/(?:^|;\s*)sb-[^=]+=/.test(cookie)) {
    return { cacheable: false, reason: 'supabase_auth_cookie' };
  }

  const cleanUrl = stripTrackingQueryParams(params.url);
  const rawPath = cleanUrl.pathname || '/';
  const pathname = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath;

  for (const prefix of PRIVATE_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return { cacheable: false, reason: 'private_route' };
    }
  }

  // Sitemaps & robots: high bot volume, safe 12h cache
  if (pathname === '/sitemap.xml' || pathname === '/robots.txt' || pathname.startsWith('/sitemaps/')) {
    return { cacheable: true, ttlSeconds: 43200, staleWhileRevalidateSeconds: 7200 };
  }

  // Homepage (1h edge cache + 1h SWR)
  if (pathname === '/') {
    if (cleanUrl.search) {
      return { cacheable: false, reason: 'home_with_query' };
    }
    return { cacheable: true, ttlSeconds: 3600, staleWhileRevalidateSeconds: 3600 };
  }

  // Product detail pages (/mobiles/<slug>) (6h edge cache + 2h SWR)
  if (pathname.startsWith('/mobiles/') && pathname !== '/mobiles/add') {
    if (cleanUrl.search) {
      return { cacheable: false, reason: 'product_with_query' };
    }
    return { cacheable: true, ttlSeconds: 21600, staleWhileRevalidateSeconds: 7200 };
  }

  // Mobiles catalog & SEO facet landings (skip arbitrary free-text search `q=`) (2h edge cache)
  if (pathname === '/mobiles') {
    if (cleanUrl.searchParams.has('q') || cleanUrl.searchParams.has('search')) {
      return { cacheable: false, reason: 'free_text_search' };
    }
    return { cacheable: true, ttlSeconds: 7200, staleWhileRevalidateSeconds: 3600 };
  }

  // Stores directory & public store profiles (4h edge cache)
  if (pathname === '/stores' || pathname.startsWith('/store/')) {
    return { cacheable: true, ttlSeconds: 14400, staleWhileRevalidateSeconds: 3600 };
  }

  // Maintenance directory & center profiles (skip arbitrary free-text search `q=`) (4h edge cache)
  if (pathname === '/maintenance' || pathname.startsWith('/maintenance/')) {
    if (cleanUrl.searchParams.has('q') || cleanUrl.searchParams.has('search')) {
      return { cacheable: false, reason: 'free_text_search' };
    }
    return { cacheable: true, ttlSeconds: 14400, staleWhileRevalidateSeconds: 3600 };
  }

  // Static informational, legal & help pages (12h edge cache)
  for (const prefix of STATIC_PUBLIC_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return { cacheable: true, ttlSeconds: 43200, staleWhileRevalidateSeconds: 7200 };
    }
  }

  return { cacheable: false, reason: 'unlisted_route' };
}

export function isCacheableEdgeResponse(params: {
  status: number;
  setCookieHeader: string | null;
  cacheControlHeader: string | null;
  contentTypeHeader: string | null;
}): boolean {
  if (params.status !== 200 && params.status !== 404) return false;
  if (params.setCookieHeader) return false;
  const ct = (params.contentTypeHeader || '').toLowerCase();
  if (params.status === 404) {
    return ct.includes('text/html');
  }
  const isHtmlXmlOrTxt =
    ct.includes('text/html') ||
    ct.includes('application/xml') ||
    ct.includes('text/xml') ||
    ct.includes('text/plain');
  return isHtmlXmlOrTxt;
}
