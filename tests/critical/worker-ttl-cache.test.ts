import test from 'node:test';
import assert from 'node:assert/strict';

import {
  clearWorkerTtlCache,
  getOrLoadTtlCache,
} from '../../src/lib/worker-ttl-cache';

test('caches loaded values until TTL expires and deduplicates concurrent in-flight calls', async () => {
  clearWorkerTtlCache();
  let now = 1_000;
  let calls = 0;

  const loader = async () => {
    calls += 1;
    await new Promise((r) => setTimeout(r, 15));
    return `val-${calls}`;
  };

  // Concurrent calls should share one in-flight loader
  const [a, b, c] = await Promise.all([
    getOrLoadTtlCache('k1', 10_000, loader, () => now),
    getOrLoadTtlCache('k1', 10_000, loader, () => now),
    getOrLoadTtlCache('k1', 10_000, loader, () => now),
  ]);
  assert.equal(calls, 1);
  assert.equal(a, 'val-1');
  assert.equal(b, 'val-1');
  assert.equal(c, 'val-1');

  // Within TTL returns cached value without re-calling loader
  now += 5_000;
  const cached = await getOrLoadTtlCache('k1', 10_000, loader, () => now);
  assert.equal(cached, 'val-1');
  assert.equal(calls, 1);

  // After TTL expires, loader runs again
  now += 6_000;
  const refreshed = await getOrLoadTtlCache('k1', 10_000, loader, () => now);
  assert.equal(refreshed, 'val-2');
  assert.equal(calls, 2);
});
