import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createNotificationsSyncController,
  type NotificationRealtimeChannel,
  type NotificationsFilterBuilder,
  type NotificationsSupabaseClient,
} from '../../src/lib/notifications-sync';
import {
  createProductCommentsController,
  type ProductCommentsFilterBuilder,
  type ProductCommentsRealtimeChannel,
  type ProductCommentsSupabaseClient,
} from '../../src/lib/product-comments-sync';

/**
 * Enforces an explicit Auth Lock guard matching @supabase/auth-js Web Locks behavior:
 * ANY synchronous Supabase SDK call (`from`, `channel`, `removeChannel`, `getSession`)
 * made inside `onAuthStateChange` throws `AUTH_LOCK_DEADLOCK`.
 */
function createAuthLockEnforcedMock(initialUserId: string | null) {
  let currentUserId = initialUserId;
  let authLockHeld = false;
  let authCallback:
    | ((event: string, session: { user?: { id: string } | null } | null) => void)
    | null = null;
  let deadlockViolations = 0;
  let channelCreates = 0;
  let channelRemovals = 0;
  let fromQueries = 0;

  const assertLockReleased = (api: string) => {
    if (authLockHeld) {
      deadlockViolations += 1;
      throw new Error(`AUTH_LOCK_DEADLOCK: synchronous client.${api}() called inside onAuthStateChange`);
    }
  };

  const client = {
    auth: {
      async getSession() {
        assertLockReleased('auth.getSession');
        return {
          data: { session: currentUserId ? { user: { id: currentUserId } } : null },
        };
      },
      onAuthStateChange(
        cb: (event: string, session: { user?: { id: string } | null } | null) => void,
      ) {
        authCallback = cb;
        return {
          data: {
            subscription: {
              unsubscribe() {
                authCallback = null;
              },
            },
          },
        };
      },
    },
    from() {
      assertLockReleased('from');
      fromQueries += 1;
      const builder: NotificationsFilterBuilder & ProductCommentsFilterBuilder = {
        eq() { return builder; },
        neq() { return builder; },
        or() { return builder; },
        in() { return builder; },
        order() { return builder; },
        limit() { return builder; },
        single() {
          return {
            then(r, j) {
              return Promise.resolve({ data: null, error: null }).then(r, j);
            },
          };
        },
        then(r, j) {
          return Promise.resolve({ data: [], error: null }).then(r, j);
        },
      };
      return { select: () => builder };
    },
    channel() {
      assertLockReleased('channel');
      channelCreates += 1;
      const ch: NotificationRealtimeChannel & ProductCommentsRealtimeChannel = {
        on() { return ch; },
        subscribe() { return ch; },
      };
      return ch;
    },
    removeChannel() {
      assertLockReleased('removeChannel');
      channelRemovals += 1;
    },
  };

  return {
    client,
    emitAuthUnderLock(event: string, nextUserId: string | null) {
      currentUserId = nextUserId;
      authLockHeld = true;
      try {
        authCallback?.(event, nextUserId ? { user: { id: nextUserId } } : null);
      } finally {
        authLockHeld = false;
      }
    },
    stats: () => ({
      deadlockViolations,
      channelCreates,
      channelRemovals,
      fromQueries,
    }),
  };
}

test('Fix #2 (Auth Lock): Notifications defers all Supabase SDK calls outside onAuthStateChange across TOKEN_REFRESHED, SIGNED_IN, account switch, SIGNED_OUT, and dispose', async () => {
  const mock = createAuthLockEnforcedMock('user-A');
  let signedOutCount = 0;

  const controller = createNotificationsSyncController(
    mock.client as unknown as NotificationsSupabaseClient,
    {
      onUserChange: () => {},
      onSignedOut: () => { signedOutCount += 1; },
      onNotificationsChange: () => {},
      onProfilesChange: () => {},
      onLoadingChange: () => {},
    },
    { pollIntervalMs: 0 },
  );

  await controller.start();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(mock.stats().channelCreates, 1);

  // 1) TOKEN_REFRESHED under lock for same user -> zero SDK calls & zero channel churn
  const beforeRefresh = mock.stats();
  mock.emitAuthUnderLock('TOKEN_REFRESHED', 'user-A');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(mock.stats().deadlockViolations, 0);
  assert.equal(mock.stats().channelCreates, beforeRefresh.channelCreates);
  assert.equal(mock.stats().channelRemovals, beforeRefresh.channelRemovals);

  // 2) Account switch user-A -> user-B under lock -> deferred safely, zero deadlock
  mock.emitAuthUnderLock('SIGNED_IN', 'user-B');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(mock.stats().deadlockViolations, 0);
  assert.equal(mock.stats().channelCreates, 2);
  assert.equal(mock.stats().channelRemovals, 1);

  // 3) SIGNED_OUT under lock -> deferred safely, zero deadlock, redirects once
  mock.emitAuthUnderLock('SIGNED_OUT', null);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(mock.stats().deadlockViolations, 0);
  assert.equal(mock.stats().channelRemovals, 2);
  assert.equal(signedOutCount, 1);

  // 4) SIGNED_IN followed immediately by dispose() before deferred timer fires -> zero leaked channel
  const beforeDisposeRace = mock.stats();
  mock.emitAuthUnderLock('SIGNED_IN', 'user-C');
  controller.dispose();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(mock.stats().deadlockViolations, 0);
  assert.equal(mock.stats().channelCreates, beforeDisposeRace.channelCreates, 'no channel created after dispose');
});

test('Fix #2 (Auth Lock): ProductComments defers all Supabase SDK calls outside onAuthStateChange across SIGNED_IN, TOKEN_REFRESHED, SIGNED_OUT, and dispose', async () => {
  const mock = createAuthLockEnforcedMock(null);

  const controller = createProductCommentsController(
    mock.client as unknown as ProductCommentsSupabaseClient,
    'prod-lock-test',
    {
      onComments: () => {},
      onError: () => {},
      onLoading: () => {},
    },
  );

  await controller.start();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(mock.stats().channelCreates, 0, 'anonymous starts with 0 channels');

  // 1) Visitor signs in under lock -> deferred safely, opens 1 channel & reloads comments
  mock.emitAuthUnderLock('SIGNED_IN', 'user-A');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(mock.stats().deadlockViolations, 0);
  assert.equal(mock.stats().channelCreates, 1);
  assert.equal(controller.isRealtimeActive(), true);

  // 2) TOKEN_REFRESHED under lock for same user -> zero channel churn
  mock.emitAuthUnderLock('TOKEN_REFRESHED', 'user-A');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(mock.stats().deadlockViolations, 0);
  assert.equal(mock.stats().channelCreates, 1);
  assert.equal(mock.stats().channelRemovals, 0);

  // 3) SIGNED_OUT under lock -> deferred teardown, zero deadlock
  mock.emitAuthUnderLock('SIGNED_OUT', null);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(mock.stats().deadlockViolations, 0);
  assert.equal(mock.stats().channelRemovals, 1);
  assert.equal(controller.isRealtimeActive(), false);

  // 4) SIGNED_IN then immediate dispose() before macrotask -> zero leaked channel
  const beforeDisposeRace = mock.stats();
  mock.emitAuthUnderLock('SIGNED_IN', 'user-B');
  controller.dispose();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(mock.stats().deadlockViolations, 0);
  assert.equal(mock.stats().channelCreates, beforeDisposeRace.channelCreates, 'no channel created after dispose');
});
