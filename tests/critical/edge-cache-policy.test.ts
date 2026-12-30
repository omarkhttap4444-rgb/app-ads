import test from 'node:test';
import assert from 'node:assert/strict';

import {
  evaluateEdgeCacheRequest,
  isCacheableEdgeResponse,
  stripTrackingQueryParams,
} from '../../src/lib/edge-cache-policy';

function check(urlStr: string, overrides: Partial<Parameters<typeof evaluateEdgeCacheRequest>[0]> = {}) {
  return evaluateEdgeCacheRequest({
    method: 'GET',
    url: new URL(urlStr),
    cookieHeader: null,
    authorizationHeader: null,
    rscHeader: null,
    nextRouterStateTreeHeader: null,
    nextRouterPrefetchHeader: null,
    nextActionHeader: null,
    bypassHeader: null,
    ...overrides,
  });
}

test('allows public anonymous pages and sitemaps with safe TTLs', () => {
  assert.deepEqual(check('https://souqphone.com/'), {
    cacheable: true,
    ttlSeconds: 3600,
    staleWhileRevalidateSeconds: 3600,
  });
  assert.deepEqual(check('https://souqphone.com/mobiles/iphone-15-pro-max'), {
    cacheable: true,
    ttlSeconds: 21600,
    staleWhileRevalidateSeconds: 7200,
  });
  assert.deepEqual(check('https://souqphone.com/mobiles?brand=Apple&location=%D8%A7%D9%84%D9%82%D8%A7%D9%87%D8%B1%D8%A9'), {
    cacheable: true,
    ttlSeconds: 7200,
    staleWhileRevalidateSeconds: 3600,
  });
  assert.deepEqual(check('https://souqphone.com/store/user-123'), {
    cacheable: true,
    ttlSeconds: 14400,
    staleWhileRevalidateSeconds: 3600,
  });
  assert.deepEqual(check('https://souqphone.com/maintenance?area=%D8%A7%D9%84%D9%85%D8%B9%D8%A7%D8%AF%D9%8A'), {
    cacheable: true,
    ttlSeconds: 14400,
    staleWhileRevalidateSeconds: 3600,
  });
  assert.deepEqual(check('https://souqphone.com/sitemaps/collections.xml'), {
    cacheable: true,
    ttlSeconds: 43200,
    staleWhileRevalidateSeconds: 7200,
  });
  assert.deepEqual(check('https://souqphone.com/robots.txt'), {
    cacheable: true,
    ttlSeconds: 43200,
    staleWhileRevalidateSeconds: 7200,
  });
  assert.deepEqual(check('https://souqphone.com/delete-account'), {
    cacheable: true,
    ttlSeconds: 43200,
    staleWhileRevalidateSeconds: 7200,
  });
});

test('strips tracking query params (fbclid, utm_*, gclid) and allows HEAD requests to hit edge cache', () => {
  assert.equal(
    stripTrackingQueryParams(new URL('https://souqphone.com/?fbclid=abc&utm_source=facebook')).toString(),
    'https://souqphone.com/',
  );
  assert.equal(
    stripTrackingQueryParams(new URL('https://souqphone.com/mobiles?location=Cairo&utm_medium=cpc&brand=Apple')).toString(),
    'https://souqphone.com/mobiles?brand=Apple&location=Cairo',
  );
  assert.equal(
    check('https://souqphone.com/?fbclid=test123&utm_campaign=launch').cacheable,
    true,
  );
  assert.equal(
    check('https://souqphone.com/mobiles/iphone-15?utm_source=whatsapp').cacheable,
    true,
  );
  assert.equal(
    check('https://souqphone.com/', { method: 'HEAD' }).cacheable,
    true,
  );
});

test('always bypasses private routes, auth cookies, RSC navigations, and free-text search', () => {
  for (const path of ['/login', '/signup', '/auth/callback', '/profile', '/chat', '/favorites', '/notifications', '/mobiles/add', '/api/country']) {
    const res = check(`https://souqphone.com${path}`);
    assert.equal(res.cacheable, false, `${path} must never cache`);
  }

  assert.equal(
    check('https://souqphone.com/', {
      cookieHeader: 'theme=dark; sb-xcjbjqndflhzmsxiasdb-auth-token=secret',
    }).cacheable,
    false,
  );
  assert.equal(
    check('https://souqphone.com/mobiles/iphone-15', { rscHeader: '1' }).cacheable,
    false,
  );
  assert.equal(
    check('https://souqphone.com/mobiles?q=iphone').cacheable,
    false,
  );
  assert.equal(
    check('https://souqphone.com/maintenance?q=iphone').cacheable,
    false,
  );
  assert.equal(
    check('https://souqphone.com/', { method: 'POST' }).cacheable,
    false,
  );
});

test('only caches 200 HTML/XML responses without Set-Cookie', () => {
  assert.equal(
    isCacheableEdgeResponse({
      status: 200,
      setCookieHeader: null,
      cacheControlHeader: 'private, no-cache',
      contentTypeHeader: 'text/html; charset=utf-8',
    }),
    true,
  );
  assert.equal(
    isCacheableEdgeResponse({
      status: 200,
      setCookieHeader: 'sb-token=abc; Path=/',
      cacheControlHeader: null,
      contentTypeHeader: 'text/html; charset=utf-8',
    }),
    false,
  );
  assert.equal(
    isCacheableEdgeResponse({
      status: 404,
      setCookieHeader: null,
      cacheControlHeader: null,
      contentTypeHeader: 'text/html; charset=utf-8',
    }),
    true,
  );
  assert.equal(
    isCacheableEdgeResponse({
      status: 500,
      setCookieHeader: null,
      cacheControlHeader: null,
      contentTypeHeader: 'text/html; charset=utf-8',
    }),
    false,
  );
  assert.equal(
    isCacheableEdgeResponse({
      status: 200,
      setCookieHeader: null,
      cacheControlHeader: null,
      contentTypeHeader: 'application/json',
    }),
    false,
  );
});
