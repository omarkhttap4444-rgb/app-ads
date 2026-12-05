import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createNotificationsSyncController,
  type NotificationItem,
  type NotificationRealtimeChannel,
  type NotificationsFilterBuilder,
  type NotificationsSupabaseClient,
} from '../../src/lib/notifications-sync';
import {
  createProductCommentsController,
  type ProductComment,
  type ProductCommentsFilterBuilder,
  type ProductCommentsRealtimeChannel,
  type ProductCommentsSupabaseClient,
} from '../../src/lib/product-comments-sync';
import type {
  NetworkEventSource,
  RealtimeSubscribeStatus,
} from '../../src/lib/realtime-resilience';

function createMockNetworkBus() {
  const listeners: Record<'online' | 'offline', Set<() => void>> = {
    online: new Set(),
    offline: new Set(),
  };
  const source: NetworkEventSource = {
    addEventListener(type, listener) {
      listeners[type].add(listener);
    },
    removeEventListener(type, listener) {
      listeners[type].delete(listener);
    },
  };
  return {
    source,
    emit(type: 'online' | 'offline') {
      for (const fn of listeners[type]) fn();
    },
    listenerCount() {
      return listeners.online.size + listeners.offline.size;
    },
  };
}

test('Fix #3: ProductComments catches up missed comments after offline/online and recovers from CHANNEL_ERROR & TIMED_OUT with zero duplicate channels', async () => {
  const net = createMockNetworkBus();
  const commentRows = [
    {
      id: 'c-1',
      user_id: 'u-1',
      parent_id: null,
      content: 'تعليق أول',
      created_at: '2026-12-05T10:00:00Z',
    },
  ];
  let fetchCount = 0;

  type ChannelRec = {
    name: string;
    removed: boolean;
    statusCb?: (status: RealtimeSubscribeStatus, err?: Error) => void;
  };
  const channels: ChannelRec[] = [];

  const client: ProductCommentsSupabaseClient = {
    auth: {
      async getSession() {
        return { data: { session: { user: { id: 'u-1' } } } };
      },
      onAuthStateChange() {
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
    from(table: string) {
      const b: ProductCommentsFilterBuilder = {
        eq() { return b; },
        or() { return b; },
        in() { return b; },
        order() { return b; },
        then(r, j) {
          if (table === 'comments') {
            fetchCount += 1;
            return Promise.resolve({ data: [...commentRows], error: null }).then(r, j);
          }
          return Promise.resolve({
            data: [{ id: 'u-1', name: 'عمر', profile_image_url: null }],
            error: null,
          }).then(r, j);
        },
      };
      return { select: () => b };
    },
    channel(name: string): ProductCommentsRealtimeChannel {
      const rec: ChannelRec = { name, removed: false };
      channels.push(rec);
      const ch: ProductCommentsRealtimeChannel = {
        on() { return ch; },
        subscribe(cb) {
          rec.statusCb = cb;
          return ch;
        },
      };
      return ch;
    },
    removeChannel(ch) {
      void ch;
      const live = channels.find((c) => !c.removed);
      if (live) live.removed = true;
    },
  };

  let rendered: ProductComment[] = [];
  const loggedErrors: string[] = [];

  const controller = createProductCommentsController(
    client,
    'prod-reconnect',
    {
      onComments: (rows) => { rendered = rows; },
      onError: () => {},
      onLoading: () => {},
      onLogError: (msg) => loggedErrors.push(msg),
    },
    { retryDelayMs: 15, maxRetries: 3, networkEvents: net.source },
  );

  await controller.start();
  assert.equal(fetchCount, 1);
  assert.equal(channels.length, 1);

  // Initial SUBSCRIBED must NOT cause redundant duplicate HTTP fetch
  channels[0].statusCb?.('SUBSCRIBED');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(fetchCount, 1, 'initial SUBSCRIBED does not double-fetch');

  // 1) Network drops offline -> comment posted on server while offline -> network comes back online
  net.emit('offline');
  commentRows.unshift({
    id: 'c-offline-missed',
    user_id: 'u-1',
    parent_id: null,
    content: 'تعليق فات أثناء الانقطاع',
    created_at: '2026-12-05T10:05:00Z',
  });
  net.emit('online');
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(rendered.length, 2, 'missed comment caught up immediately on online');
  assert.equal(rendered[0].id, 'c-offline-missed');
  assert.equal(channels.filter((c) => !c.removed).length, 1, 'no duplicate channels created');

  // 2) Channel hits CHANNEL_ERROR -> logs error, backs off, detaches old channel, subscribes fresh channel
  commentRows.unshift({
    id: 'c-during-error',
    user_id: 'u-1',
    parent_id: null,
    content: 'تعليق أثناء عطل القناة',
    created_at: '2026-12-05T10:06:00Z',
  });
  channels[0].statusCb?.('CHANNEL_ERROR', new Error('socket reset'));
  assert.equal(loggedErrors.length, 1);
  assert.match(loggedErrors[0], /CHANNEL_ERROR/);

  await new Promise((r) => setTimeout(r, 30));
  assert.equal(channels.length, 2, 'single recovery channel created');
  assert.equal(channels[0].removed, true, 'failed channel detached');
  assert.equal(channels[1].removed, false);
  assert.notEqual(channels[0].name, channels[1].name, 'recovery channel uses fresh unique topic');

  // Old detached channel emitting late CLOSED must be ignored
  const fetchCountBeforeLateClose = fetchCount;
  channels[0].statusCb?.('CLOSED');
  assert.equal(fetchCount, fetchCountBeforeLateClose);

  // Recovery channel reaches SUBSCRIBED -> catches up comments posted during CHANNEL_ERROR!
  channels[1].statusCb?.('SUBSCRIBED');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(rendered.length, 3, 'comment posted during CHANNEL_ERROR caught up on SUBSCRIBED');
  assert.equal(rendered[0].id, 'c-during-error');

  // 3) TIMED_OUT while offline pauses retry until online returns -> recovers with single channel
  net.emit('offline');
  channels[1].statusCb?.('TIMED_OUT');
  assert.equal(loggedErrors.length, 2);
  assert.match(loggedErrors[1], /TIMED_OUT/);
  await new Promise((r) => setTimeout(r, 35));
  assert.equal(channels.length, 2, 'no retry spam while browser is offline');

  net.emit('online');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(channels.length, 3, 'recovers immediately once back online');
  assert.equal(channels.filter((c) => !c.removed).length, 1, 'always exactly 1 active channel');

  controller.dispose();
  assert.equal(net.listenerCount(), 0, 'online/offline listeners removed on dispose');
});

test('Fix #3: Anonymous ProductComments catches up missed comments on offline->online while keeping ZERO Realtime channels', async () => {
  const net = createMockNetworkBus();
  const rows = [
    { id: 'c-1', user_id: 'u-1', parent_id: null, content: 'قديم', created_at: '2026-12-05T10:00:00Z' },
  ];
  let channelsCreated = 0;

  const client: ProductCommentsSupabaseClient = {
    auth: {
      async getSession() { return { data: { session: null } }; },
      onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; },
    },
    from(table: string) {
      const b: ProductCommentsFilterBuilder = {
        eq() { return b; },
        or() { return b; },
        in() { return b; },
        order() { return b; },
        then(r, j) {
          if (table === 'comments') {
            return Promise.resolve({ data: [...rows], error: null }).then(r, j);
          }
          return Promise.resolve({ data: [{ id: 'u-1', name: 'عمر', profile_image_url: null }], error: null }).then(r, j);
        },
      };
      return { select: () => b };
    },
    channel() {
      channelsCreated += 1;
      throw new Error('Anonymous must never open a Realtime channel');
    },
    removeChannel() {},
  };

  let rendered: ProductComment[] = [];
  const controller = createProductCommentsController(
    client,
    'prod-anon-net',
    { onComments: (c) => { rendered = c; }, onError: () => {}, onLoading: () => {} },
    { networkEvents: net.source },
  );

  await controller.start();
  assert.equal(rendered.length, 1);
  assert.equal(channelsCreated, 0);

  net.emit('offline');
  rows.unshift({ id: 'c-2', user_id: 'u-1', parent_id: null, content: 'جديد بعد العودة', created_at: '2026-12-05T10:05:00Z' });
  net.emit('online');
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(rendered.length, 2, 'anonymous visitor gets fresh comments on online catch-up');
  assert.equal(channelsCreated, 0, 'still 0 Realtime channels for anonymous visitor');

  controller.dispose();
  assert.equal(net.listenerCount(), 0);
});

test('Fix #3: Notifications catches up missed notifications immediately on TIMED_OUT recovery & Realtime reconnect without waiting 45s poll', async () => {
  const net = createMockNetworkBus();
  const notifRows: NotificationItem[] = [
    {
      id: 'n-1',
      title: 'أول',
      body: 'إشعار 1',
      type: 'like',
      reference_id: null,
      data: null,
      is_read: false,
      sender_id: null,
      created_at: '2026-12-05T10:00:00Z',
    },
  ];
  let fetchCount = 0;

  type ChannelRec = {
    name: string;
    removed: boolean;
    statusCb?: (status: RealtimeSubscribeStatus, err?: Error) => void;
  };
  const channels: ChannelRec[] = [];

  const client: NotificationsSupabaseClient = {
    auth: {
      async getSession() {
        return { data: { session: { user: { id: 'user-A' } } } };
      },
      onAuthStateChange() {
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
    from() {
      const b: NotificationsFilterBuilder = {
        eq() { return b; },
        neq() { return b; },
        in() { return b; },
        order() { return b; },
        limit() { return b; },
        single() {
          return { then: (r, j) => Promise.resolve({ data: null, error: null }).then(r, j) };
        },
        then(r, j) {
          fetchCount += 1;
          return Promise.resolve({ data: [...notifRows], error: null }).then(r, j);
        },
      };
      return { select: () => b };
    },
    channel(name: string): NotificationRealtimeChannel {
      const rec: ChannelRec = { name, removed: false };
      channels.push(rec);
      const ch: NotificationRealtimeChannel = {
        on() { return ch; },
        subscribe(cb) {
          rec.statusCb = cb;
          return ch;
        },
      };
      return ch;
    },
    removeChannel() {
      const live = channels.find((c) => !c.removed);
      if (live) live.removed = true;
    },
  };

  let notifications: NotificationItem[] = [];
  const errors: string[] = [];

  const controller = createNotificationsSyncController(
    client,
    {
      onUserChange: () => {},
      onSignedOut: () => {},
      onNotificationsChange: (u) => { notifications = u(notifications); },
      onProfilesChange: () => {},
      onLoadingChange: () => {},
      onError: (msg) => errors.push(msg),
    },
    { pollIntervalMs: 0, retryDelayMs: 15, maxRetries: 3, networkEvents: net.source },
  );

  await controller.start();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(fetchCount, 1);
  assert.equal(notifications.length, 1);

  // Initial SUBSCRIBED does not double-fetch
  channels[0].statusCb?.('SUBSCRIBED');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(fetchCount, 1);

  // Socket drops and auto-reconnects (SUBSCRIBED fires a second time) -> immediate catch-up!
  notifRows.unshift({
    id: 'n-missed-reconnect',
    title: 'فات أثناء الانقطاع',
    body: 'إشعار 2',
    type: 'follow',
    reference_id: null,
    data: null,
    is_read: false,
    sender_id: null,
    created_at: '2026-12-05T10:02:00Z',
  });
  channels[0].statusCb?.('SUBSCRIBED');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(notifications.length, 2, 'caught up missed notification immediately on reconnect');
  assert.equal(channels.length, 1, 'still 1 channel');

  // TIMED_OUT -> logs error, recovers with fresh channel, catches up on SUBSCRIBED
  notifRows.unshift({
    id: 'n-missed-timeout',
    title: 'بعد TIMED_OUT',
    body: 'إشعار 3',
    type: 'like',
    reference_id: null,
    data: null,
    is_read: false,
    sender_id: null,
    created_at: '2026-12-05T10:03:00Z',
  });
  channels[0].statusCb?.('TIMED_OUT');
  assert.equal(errors.length, 1);
  assert.match(errors[0], /TIMED_OUT/);

  await new Promise((r) => setTimeout(r, 30));
  assert.equal(channels.length, 2);
  assert.equal(channels[0].removed, true);
  assert.equal(channels[1].removed, false);

  channels[1].statusCb?.('SUBSCRIBED');
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(notifications.length, 3);
  assert.equal(notifications[0].id, 'n-missed-timeout');

  controller.dispose();
  assert.equal(net.listenerCount(), 0);
});
