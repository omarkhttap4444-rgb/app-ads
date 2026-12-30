import openNextWorker from './.open-next/worker.js';
import {
  evaluateEdgeCacheRequest,
  isCacheableEdgeResponse,
  stripTrackingQueryParams,
} from './src/lib/edge-cache-policy';

function buildCacheKey(requestUrl) {
  const cleanUrl = stripTrackingQueryParams(new URL(requestUrl.toString()));
  return new Request(cleanUrl.toString(), { method: 'GET' });
}

function withCacheStatusHeader(response, status, isHtmlHit = false, isHead = false) {
  const headers = new Headers(response.headers);
  headers.set('X-Souq-Edge-Cache', status);
  if (isHtmlHit) {
    // Prevent Cloudflare Browser Cache TTL from locking browsers to 4h stale HTML
    // while Cloudflare Edge caches.default continues serving HIT for the full s-maxage TTL.
    headers.set('Cache-Control', 'private, no-cache, must-revalidate');
  }
  return new Response(isHead ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

const worker = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const decision = evaluateEdgeCacheRequest({
      method: request.method,
      url,
      cookieHeader: request.headers.get('cookie'),
      authorizationHeader: request.headers.get('authorization'),
      rscHeader: request.headers.get('rsc'),
      nextRouterStateTreeHeader: request.headers.get('next-router-state-tree'),
      nextRouterPrefetchHeader: request.headers.get('next-router-prefetch'),
      nextActionHeader: request.headers.get('next-action'),
      bypassHeader: request.headers.get('x-bypass-edge-cache'),
    });

    if (!decision.cacheable) {
      const response = await openNextWorker.fetch(request, env, ctx);
      return withCacheStatusHeader(response, 'BYPASS');
    }

    const isHead = request.method === 'HEAD';
    const cache = typeof caches !== 'undefined' ? caches.default : undefined;
    const cacheKey = buildCacheKey(url);

    if (cache) {
      try {
        const cached = await cache.match(cacheKey);
        if (cached) {
          const ct = (cached.headers.get('content-type') || '').toLowerCase();
          return withCacheStatusHeader(cached, 'HIT', ct.includes('text/html'), isHead);
        }
      } catch {
        // Ignore transient cache lookup errors and fall through to origin.
      }
    }

    const originResponse = await openNextWorker.fetch(request, env, ctx);
    const canStore =
      !isHead &&
      isCacheableEdgeResponse({
        status: originResponse.status,
        setCookieHeader: originResponse.headers.get('set-cookie'),
        cacheControlHeader: originResponse.headers.get('cache-control'),
        contentTypeHeader: originResponse.headers.get('content-type'),
      });

    if (cache && canStore) {
      const cacheHeaders = new Headers(originResponse.headers);
      // Cloudflare caches.default refuses custom Vary headers (such as Next.js `Vary: rsc, ...`).
      // Safe to normalize here because requests carrying RSC/Next-Router headers already bypassed cache above.
      cacheHeaders.set('Vary', 'Accept-Encoding');
      const effectiveTtl = originResponse.status === 404 ? 1800 : decision.ttlSeconds;
      const effectiveSwr = originResponse.status === 404 ? 300 : decision.staleWhileRevalidateSeconds;
      cacheHeaders.set(
        'Cache-Control',
        `public, max-age=0, s-maxage=${effectiveTtl}, stale-while-revalidate=${effectiveSwr}`,
      );
      cacheHeaders.set('X-Souq-Edge-Cache', 'HIT');

      const responseToStore = new Response(originResponse.clone().body, {
        status: originResponse.status,
        statusText: originResponse.statusText,
        headers: cacheHeaders,
      });
      ctx.waitUntil(cache.put(cacheKey, responseToStore).catch(() => undefined));
    }

    const ct = (originResponse.headers.get('content-type') || '').toLowerCase();
    return withCacheStatusHeader(originResponse, 'MISS', ct.includes('text/html'));
  },
};

export default worker;
