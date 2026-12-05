import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createNotificationsSyncController,
  type NotificationItem,
  type NotificationRealtimeChannel,
  type NotificationsFilterBuilder,
  type NotificationsSupabaseClient,
  type RealtimeChangePayload,
  type SenderProfile,
} from '../../src/lib/notifications-sync';

type MockChannelRecord = {
  name: string;
  subscribedCount: number;
  removedCount: number;
  handlers: Map<string, (payload: RealtimeChangePayload) => void | Promise<void>>;
};

function createMockNotificationsSupabase(initialUserId: string | null) {
  let currentUserId = initialUserId;
  let authCallback:
    | ((event: string, session: { user?: { id: string } | null } | null) => void)
    | null = null;
  let authUnsubscribed = false;

  const notificationsByUser = new Map<string, NotificationItem[]>();
  const profilesById = new Map<string, SenderProfile>();
  const channels: MockChannelRecord[] = [];
  const profileQueries: Array<{ op: 'in' | 'eq'; value: unknown }> = [];
  const deferredResponses: Array<() => void> = [];
  let deferNextNotificationsFetch = false;

  const client: NotificationsSupabaseClient = {
    auth: {
      async getSession() {
        return {
          data: {
            session: currentUserId ? { user: { id: currentUserId } } : null,
          },
        };
      },
      onAuthStateChange(cb) {
        authCallback = cb;
        return {
          data: {
            subscription: {
              unsubscribe() {
                authUnsubscribed = true;
                authCallback = null;
              },
            },
          },
        };
      },
    },
    from(table: string) {
      return {
        select(): NotificationsFilterBuilder {
          const filters: Array<{ op: 'eq' | 'neq' | 'in'; column: string; value: unknown }> = [];
          let limitCount: number | null = null;
          let singleMode = false;

          const execute = async () => {
            if (table === 'notifications') {
              const userFilter = filters.find((f) => f.op === 'eq' && f.column === 'user_id');
              const uid = String(userFilter?.value ?? '');
              if (deferNextNotificationsFetch) {
                deferNextNotificationsFetch = false;
                await new Promise<void>((resolve) => {
                  deferredResponses.push(resolve);
                });
              }
              let rows = [...(notificationsByUser.get(uid) ?? [])];
              for (const f of filters) {
                if (f.op === 'neq') {
                  rows = rows.filter(
                    (r) => (r as Record<string, unknown>)[f.column] !== f.value,
                  );
                }
              }
              if (limitCount !== null) rows = rows.slice(0, limitCount);
              return { data: rows, error: null };
            }

            if (table === 'public_profiles') {
              const inFilter = filters.find((f) => f.op === 'in' && f.column === 'id');
              const eqFilter = filters.find((f) => f.op === 'eq' && f.column === 'id');
              if (inFilter && Array.isArray(inFilter.value)) {
                profileQueries.push({ op: 'in', value: inFilter.value });
                const rows = inFilter.value
                  .map((id) => profilesById.get(String(id)))
                  .filter((p): p is SenderProfile => Boolean(p));
                return { data: rows, error: null };
              }
              if (eqFilter) {
                profileQueries.push({ op: 'eq', value: eqFilter.value });
                const profile = profilesById.get(String(eqFilter.value)) ?? null;
                return { data: singleMode ? profile : profile ? [profile] : [], error: null };
              }
            }

            return { data: [], error: null };
          };

          const builder: NotificationsFilterBuilder = {
            eq(column, value) {
              filters.push({ op: 'eq', column, value });
              return builder;
            },
            neq(column, value) {
              filters.push({ op: 'neq', column, value });
              return builder;
            },
            in(column, values) {
              filters.push({ op: 'in', column, value: values });
              return builder;
            },
            order() {
              return builder;
            },
            limit(count) {
              limitCount = count;
              return builder;
            },
            single() {
              singleMode = true;
              return {
                then(onfulfilled, onrejected) {
                  return execute().then(onfulfilled, onrejected);
                },
              };
            },
            then(onfulfilled, onrejected) {
              return execute().then(onfulfilled, onrejected);
            },
          };

          return builder;
        },
      };
    },
    channel(name: string): NotificationRealtimeChannel {
      const record: MockChannelRecord = {
        name,
        subscribedCount: 0,
        removedCount: 0,
        handlers: new Map(),
      };
      channels.push(record);

      const ch: NotificationRealtimeChannel = {
        on(_type, filter, callback) {
          record.handlers.set(filter.event, callback);
          return ch;
        },
        subscribe() {
          record.subscribedCount += 1;
          return ch;
        },
      };
      return ch;
    },
    removeChannel(channel: NotificationRealtimeChannel) {
      const idx = channels.findIndex((c) => c.removedCount === 0 && c.subscribedCount > 0);
      void channel;
      if (idx >= 0) {
        channels[idx].removedCount += 1;
      }
    },
  };

  return {
    client,
    notificationsByUser,
    profilesById,
    channels,
    profileQueries,
    emitAuth(event: string, userId: string | null) {
      currentUserId = userId;
      authCallback?.(event, userId ? { user: { id: userId } } : null);
    },
    isAuthUnsubscribed() {
      return authUnsubscribed;
    },
    deferNextFetch() {
      deferNextNotificationsFetch = true;
    },
    flushDeferredFetches() {
      while (deferredResponses.length > 0) {
        const resolve = deferredResponses.shift();
        resolve?.();
      }
    },
  };
}

function makeNotif(overrides: Partial<NotificationItem> = {}): NotificationItem {
  return {
    id: overrides.id ?? 'n-1',
    title: overrides.title ?? 'إعجاب جديد',
    body: overrides.body ?? 'أعجب أحدهم بإعلانك',
    type: overrides.type ?? 'like',
    reference_id: overrides.reference_id ?? 'prod-1',
    data: overrides.data ?? null,
    is_read: overrides.is_read ?? false,
    sender_id: overrides.sender_id ?? 'sender-1',
    created_at: overrides.created_at ?? '2026-12-05T10:00:00Z',
  };
}

test('1.2: Realtime channel stays subscribed once across repeated refreshes and sender profile updates without stale data', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => {
    throw new Error('Network call forbidden in isolated mock test');
  }) as typeof fetch;

  try {
    let clockMs = 1_000_000;
    const mock = createMockNotificationsSupabase('user-A');
    mock.notificationsByUser.set('user-A', [makeNotif({ id: 'n-1', sender_id: 'sender-1' })]);
    mock.profilesById.set('sender-1', {
      id: 'sender-1',
      name: 'أحمد القديم',
      profile_image_url: 'https://images.souqphone.com/old.webp',
    });

    let notifications: NotificationItem[] = [];
    let profiles: Record<string, SenderProfile> = {};
    let profileUpdatesCount = 0;

    const controller = createNotificationsSyncController(
      mock.client,
      {
        onUserChange: () => {},
        onSignedOut: () => assert.fail('should not sign out'),
        onNotificationsChange: (u) => {
          notifications = u(notifications);
        },
        onProfilesChange: (u) => {
          profiles = u(profiles);
          profileUpdatesCount += 1;
        },
        onLoadingChange: () => {},
      },
      { pollIntervalMs: 0, profileTtlMs: 60_000, now: () => clockMs },
    );

    await controller.start();
    // Allow initial async fetch to settle
    await new Promise((r) => setTimeout(r, 10));

    assert.equal(mock.channels.length, 1);
    assert.match(mock.channels[0].name, /^user-notifications-user-A-\d+$/);
    assert.equal(mock.channels[0].subscribedCount, 1);
    assert.equal(mock.channels[0].removedCount, 0);
    assert.equal(profiles['sender-1']?.name, 'أحمد القديم');

    // Simulate 4 fallback polls with unchanged profile — no channel churn and no redundant profile state writes
    const updatesBeforePolls = profileUpdatesCount;
    for (let i = 0; i < 4; i++) {
      await controller.refresh();
    }
    assert.equal(mock.channels.length, 1, 'no new channel created during polls');
    assert.equal(mock.channels[0].subscribedCount, 1, 'never re-subscribes on poll');
    assert.equal(mock.channels[0].removedCount, 0, 'never removes channel on poll');
    assert.equal(profileUpdatesCount, updatesBeforePolls, 'identical profile skips redundant state write');

    // Sender updates their name & avatar — next poll picks up fresh data without re-subscribing
    mock.profilesById.set('sender-1', {
      id: 'sender-1',
      name: 'أحمد المحدث',
      profile_image_url: 'https://images.souqphone.com/new.webp',
    });
    await controller.refresh();
    assert.equal(profiles['sender-1']?.name, 'أحمد المحدث');
    assert.equal(profiles['sender-1']?.profile_image_url, 'https://images.souqphone.com/new.webp');
    assert.equal(mock.channels.length, 1);
    assert.equal(mock.channels[0].removedCount, 0);

    // Realtime INSERT for a brand-new sender + stale TTL refresh for existing sender
    mock.profilesById.set('sender-2', {
      id: 'sender-2',
      name: 'سارة',
      profile_image_url: null,
    });
    const insertHandler = mock.channels[0].handlers.get('INSERT');
    assert.ok(insertHandler);
    await insertHandler({ new: makeNotif({ id: 'n-2', sender_id: 'sender-2' }) });
    // Message type must still be excluded
    await insertHandler({ new: makeNotif({ id: 'n-msg', type: 'message', sender_id: 'sender-2' }) });

    assert.equal(notifications.length, 2);
    assert.equal(notifications[0].id, 'n-2');
    assert.equal(profiles['sender-2']?.name, 'سارة');

    // Advance clock past TTL and change sender-2 name -> fresh INSERT updates sender profile (no stale data!)
    clockMs += 61_000;
    mock.profilesById.set('sender-2', {
      id: 'sender-2',
      name: 'سارة علي',
      profile_image_url: 'https://images.souqphone.com/sara.webp',
    });
    await insertHandler({ new: makeNotif({ id: 'n-3', sender_id: 'sender-2' }) });
    assert.equal(profiles['sender-2']?.name, 'سارة علي');

    // UPDATE & DELETE events reflect immediately without re-subscribing
    await mock.channels[0].handlers.get('UPDATE')?.({ new: { id: 'n-3', is_read: true } });
    assert.equal(notifications.find((n) => n.id === 'n-3')?.is_read, true);
    await mock.channels[0].handlers.get('DELETE')?.({ old: { id: 'n-1' } });
    assert.equal(notifications.some((n) => n.id === 'n-1'), false);

    assert.equal(mock.channels.length, 1, 'still only 1 channel created across all events');
    assert.equal(mock.channels[0].removedCount, 0);

    controller.dispose();
    assert.equal(mock.channels[0].removedCount, 1);
    assert.equal(mock.isAuthUnsubscribed(), true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('1.2: TOKEN_REFRESHED keeps same channel; account switch isolates state & ignores late fetches; SIGNED_OUT redirects once', async () => {
  const mock = createMockNotificationsSupabase('user-A');
  mock.notificationsByUser.set('user-A', [makeNotif({ id: 'a-1', title: 'إشعار أ', sender_id: 'sender-A' })]);
  mock.notificationsByUser.set('user-B', [makeNotif({ id: 'b-1', title: 'إشعار ب', sender_id: 'sender-B' })]);
  mock.profilesById.set('sender-A', { id: 'sender-A', name: 'مرسل أ', profile_image_url: null });
  mock.profilesById.set('sender-B', { id: 'sender-B', name: 'مرسل ب', profile_image_url: null });

  let notifications: NotificationItem[] = [];
  let profiles: Record<string, SenderProfile> = {};
  let activeUser: string | null = null;
  let signedOutCalls = 0;

  const controller = createNotificationsSyncController(
    mock.client,
    {
      onUserChange: (uid) => {
        activeUser = uid;
      },
      onSignedOut: () => {
        signedOutCalls += 1;
      },
      onNotificationsChange: (u) => {
        notifications = u(notifications);
      },
      onProfilesChange: (u) => {
        profiles = u(profiles);
      },
      onLoadingChange: () => {},
    },
    { pollIntervalMs: 0 },
  );

  await controller.start();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(activeUser, 'user-A');
  assert.equal(notifications[0]?.id, 'a-1');
  assert.equal(profiles['sender-A']?.name, 'مرسل أ');

  // 1) TOKEN_REFRESHED for SAME user-A must NOT tear down or recreate channel
  mock.emitAuth('TOKEN_REFRESHED', 'user-A');
  assert.equal(mock.channels.length, 1);
  assert.equal(mock.channels[0].subscribedCount, 1);
  assert.equal(mock.channels[0].removedCount, 0);

  // 2) Start a slow in-flight refresh for user-A, then immediately switch account to user-B
  mock.deferNextFetch();
  const slowUserARefresh = controller.refresh();
  mock.emitAuth('SIGNED_IN', 'user-B');
  await new Promise((r) => setTimeout(r, 10));

  // Resolve the late user-A response AFTER switching to user-B
  mock.flushDeferredFetches();
  await slowUserARefresh;
  await new Promise((r) => setTimeout(r, 10));

  assert.equal(activeUser, 'user-B');
  assert.equal(mock.channels.length, 2, 'opened dedicated channel for user-B');
  assert.match(mock.channels[0].name, /^user-notifications-user-A-\d+$/);
  assert.equal(mock.channels[0].removedCount, 1, 'old user-A channel torn down');
  assert.match(mock.channels[1].name, /^user-notifications-user-B-\d+$/);
  assert.equal(mock.channels[1].subscribedCount, 1);
  assert.equal(mock.channels[1].removedCount, 0);

  // Zero data leak from user-A into user-B
  assert.deepEqual(
    notifications.map((n) => n.id),
    ['b-1'],
  );
  assert.equal(profiles['sender-A'], undefined, 'user-A sender profile wiped on switch');
  assert.equal(profiles['sender-B']?.name, 'مرسل ب');

  // 3) SIGNED_OUT tears down user-B channel, clears state, and notifies once
  mock.emitAuth('SIGNED_OUT', null);
  mock.emitAuth('SIGNED_OUT', null);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(activeUser, null);
  assert.equal(notifications.length, 0);
  assert.deepEqual(profiles, {});
  assert.equal(mock.channels[1].removedCount, 1);
  assert.equal(signedOutCalls, 1, 'onSignedOut fires once per sign-out');

  controller.dispose();
});

test('1.2: notifications/page.tsx uses createNotificationsSyncController with no [user, profiles] Realtime dependency', () => {
  const pageSource = readFileSync('src/app/notifications/page.tsx', 'utf8');
  assert.match(pageSource, /createNotificationsSyncController/);
  assert.doesNotMatch(pageSource, /\[\s*user\s*,\s*profiles\s*\]/);
});
