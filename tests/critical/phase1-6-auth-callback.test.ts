import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  finalizeAuthCallbackSignIn,
  type AuthCallbackRpcClient,
} from '../../src/lib/auth-callback';

test('finalizeAuthCallbackSignIn calls ensure_user_row and redirects only on success', async () => {
  const rpcCalls: string[] = [];
  let signOutCalls = 0;

  const client: AuthCallbackRpcClient = {
    async rpc(fn) {
      rpcCalls.push(fn);
      return { error: null };
    },
    auth: {
      async signOut() {
        signOutCalls++;
      },
    },
  };

  const res = await finalizeAuthCallbackSignIn(client, '/profile');
  assert.deepEqual(res, { ok: true, redirectTo: '/profile' });
  assert.deepEqual(rpcCalls, ['ensure_user_row']);
  assert.equal(signOutCalls, 0);
});

test('finalizeAuthCallbackSignIn never treats ensure_user_row failure as sign-in success and signs out banned accounts', async () => {
  let signOutCalls = 0;

  const bannedClient: AuthCallbackRpcClient = {
    async rpc() {
      return { error: { code: 'P0001', message: 'account_banned' } };
    },
    auth: {
      async signOut() {
        signOutCalls++;
      },
    },
  };
  const bannedRes = await finalizeAuthCallbackSignIn(bannedClient, '/');
  assert.equal(bannedRes.ok, false);
  if (!bannedRes.ok) {
    assert.equal(bannedRes.reason, 'account_banned');
  }
  assert.equal(signOutCalls, 1);

  const missingRpcClient: AuthCallbackRpcClient = {
    async rpc() {
      return {
        error: {
          code: 'PGRST202',
          message: 'Could not find the function public.ensure_user_row',
        },
      };
    },
    auth: { async signOut() {} },
  };
  const missingRes = await finalizeAuthCallbackSignIn(missingRpcClient, '/');
  assert.equal(missingRes.ok, false);
  if (!missingRes.ok) {
    assert.equal(missingRes.reason, 'missing_rpc');
  }

  const networkFailClient: AuthCallbackRpcClient = {
    async rpc() {
      throw new Error('fetch failed');
    },
    auth: { async signOut() {} },
  };
  const netRes = await finalizeAuthCallbackSignIn(networkFailClient, '/');
  assert.equal(netRes.ok, false);
  if (!netRes.ok) {
    assert.equal(netRes.reason, 'rpc_error');
  }
});

test('auth/callback/page.tsx never writes email directly to public.users, never uses service_role, and blocks redirect on failure', () => {
  const src = readFileSync(
    join(process.cwd(), 'src', 'app', 'auth', 'callback', 'page.tsx'),
    'utf8',
  );
  assert.ok(src.includes('finalizeAuthCallbackSignIn'));
  assert.equal(src.includes(".from('users')"), false);
  assert.equal(src.includes('.upsert('), false);
  assert.equal(/\bemail\s*:/.test(src), false);
  assert.equal(src.toLowerCase().includes('service_role'), false);
});
