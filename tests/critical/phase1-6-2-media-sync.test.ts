import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  syncUserMediaViaRpc,
  type UserMediaSyncRpcClient,
} from '../../src/lib/user-media-sync';

test('syncUserMediaViaRpc does NOT purge old R2 image when RPC fails or returns unconfirmed response', async () => {
  let purgeCalls = 0;

  const failingClient: UserMediaSyncRpcClient = {
    async rpc() {
      return {
        data: null,
        error: { code: 'PGRST202', message: 'sync_or_clear_user_media missing' },
      };
    },
  };

  await assert.rejects(
    () =>
      syncUserMediaViaRpc(failingClient, {
        kind: 'profile',
        newUrl: 'https://cdn.example/new.webp',
        previousUrl: 'https://cdn.example/old.webp',
        purgeOldMedia: async () => {
          purgeCalls++;
        },
      }),
    /PGRST202/,
  );
  assert.equal(purgeCalls, 0, 'Old R2 media must NEVER be purged when RPC fails');

  const unconfirmedClient: UserMediaSyncRpcClient = {
    async rpc() {
      return { data: { ok: false }, error: null };
    },
  };

  await assert.rejects(
    () =>
      syncUserMediaViaRpc(unconfirmedClient, {
        kind: 'cover',
        newUrl: 'https://cdn.example/new-cover.webp',
        previousUrl: 'https://cdn.example/old-cover.webp',
        purgeOldMedia: async () => {
          purgeCalls++;
        },
      }),
  );
  assert.equal(purgeCalls, 0, 'Old R2 media must NEVER be purged when ok !== true');
});

test('syncUserMediaViaRpc purges old R2 image ONLY after RPC confirms ok === true', async () => {
  const purged: Array<{ url: string; kind: string }> = [];
  const rpcCalls: Array<{ fn: string; params?: Record<string, unknown> }> = [];

  const okClient: UserMediaSyncRpcClient = {
    async rpc(fn, params) {
      rpcCalls.push({ fn, params });
      return {
        data: { ok: true, old_url: 'https://cdn.example/db-old.webp' },
        error: null,
      };
    },
  };

  const res = await syncUserMediaViaRpc(okClient, {
    kind: 'profile',
    newUrl: 'https://cdn.example/new.webp',
    previousUrl: 'https://cdn.example/local-old.webp',
    purgeOldMedia: async (url, kind) => {
      purged.push({ url, kind });
    },
  });

  assert.deepEqual(res, {
    ok: true,
    oldUrl: 'https://cdn.example/db-old.webp',
    purgedOldUrl: true,
  });
  assert.equal(rpcCalls.length, 1);
  assert.deepEqual(rpcCalls[0], {
    fn: 'sync_or_clear_user_media',
    params: { p_kind: 'profile', p_new_url: 'https://cdn.example/new.webp' },
  });
  assert.deepEqual(purged, [
    { url: 'https://cdn.example/db-old.webp', kind: 'profile' },
  ]);
});

test('profile/page.tsx and ProfileHeader.tsx contain ZERO direct seller_avatar fallbacks to products', () => {
  const profileSrc = readFileSync(
    join(process.cwd(), 'src', 'app', 'profile', 'page.tsx'),
    'utf8',
  );
  const headerSrc = readFileSync(
    join(process.cwd(), 'src', 'components', 'ProfileHeader.tsx'),
    'utf8',
  );

  assert.ok(profileSrc.includes('syncUserMediaViaRpc'));
  assert.equal(/\bseller_avatar\s*:/.test(profileSrc), false);
  assert.ok(headerSrc.includes('syncUserMediaViaRpc'));
  assert.equal(/\bseller_avatar\s*:/.test(headerSrc), false);
});
