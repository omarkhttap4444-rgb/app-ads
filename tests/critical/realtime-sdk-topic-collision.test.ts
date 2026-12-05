import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import {
  createNotificationsSyncController,
  type NotificationsSupabaseClient,
} from '../../src/lib/notifications-sync';
import {
  createProductCommentsController,
  type ProductCommentsSupabaseClient,
} from '../../src/lib/product-comments-sync';

/**
 * Offline in-memory Phoenix WebSocket transport for the ACTUAL installed
 * @supabase/supabase-js v2.108 RealtimeClient (zero network).
 * Echoes real `postgres_changes` bindings on `phx_join` and adds realistic
 * async latency on `phx_leave` so `removeChannel()` teardown lags behind
 * synchronous re-subscriptions.
 */
function createOfflineSdkHarness(options: { leaveDelayMs?: number } = {}) {
  const leaveDelayMs = options.leaveDelayMs ?? 30;
  const openSockets: InMemoryPhoenixSocket[] = [];
  const joinedTopics: string[] = [];
  const leftTopics: string[] = [];
  let bindingIdSeq = 1;

  class InMemoryPhoenixSocket {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSING = 2;
    static readonly CLOSED = 3;

    readonly CONNECTING = 0;
    readonly OPEN = 1;
    readonly CLOSING = 2;
    readonly CLOSED = 3;

    readyState = InMemoryPhoenixSocket.CONNECTING;
    url: string;
    protocol = '';
    onopen: ((ev: unknown) => void) | null = null;
    onclose: ((ev: unknown) => void) | null = null;
    onerror: ((ev: unknown) => void) | null = null;
    onmessage: ((ev: { data: string }) => void) | null = null;
    private listeners = new Map<string, Set<(ev: unknown) => void>>();

    constructor(address: string | URL) {
      this.url = String(address);
      openSockets.push(this);
      setTimeout(() => {
        if (this.readyState !== InMemoryPhoenixSocket.CONNECTING) return;
        this.readyState = InMemoryPhoenixSocket.OPEN;
        this.emit('open', {});
      }, 2);
    }

    addEventListener(type: string, listener: (ev: unknown) => void) {
      const set = this.listeners.get(type) ?? new Set();
      set.add(listener);
      this.listeners.set(type, set);
    }

    removeEventListener(type: string, listener: (ev: unknown) => void) {
      this.listeners.get(type)?.delete(listener);
    }

    private emit(type: 'open' | 'close' | 'error' | 'message', ev: unknown) {
      if (type === 'open') this.onopen?.(ev);
      if (type === 'close') this.onclose?.(ev);
      if (type === 'error') this.onerror?.(ev);
      if (type === 'message') this.onmessage?.(ev as { data: string });
      for (const listener of this.listeners.get(type) ?? []) {
        listener(ev);
      }
    }

    send(raw: string) {
      if (this.readyState !== InMemoryPhoenixSocket.OPEN) return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return;
      }

      let joinRef: string | null = null;
      let ref: string | null = null;
      let topic = '';
      let event = '';
      let payload: Record<string, unknown> = {};

      if (Array.isArray(parsed)) {
        [joinRef, ref, topic, event, payload] = parsed as [
          string | null,
          string | null,
          string,
          string,
          Record<string, unknown>,
        ];
      } else if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        joinRef = (obj.join_ref as string | null) ?? null;
        ref = (obj.ref as string | null) ?? null;
        topic = String(obj.topic ?? '');
        event = String(obj.event ?? '');
        payload = (obj.payload as Record<string, unknown>) ?? {};
      }

      const emitReply = (status: 'ok' | 'error', response: Record<string, unknown> = {}) => {
        if (this.readyState !== InMemoryPhoenixSocket.OPEN) return;
        const msg = Array.isArray(parsed)
          ? JSON.stringify([joinRef, ref, topic, 'phx_reply', { status, response }])
          : JSON.stringify({
              join_ref: joinRef,
              ref,
              topic,
              event: 'phx_reply',
              payload: { status, response },
            });
        this.emit('message', { data: msg });
      };

      if (event === 'phx_join') {
        joinedTopics.push(topic);
        const config = (payload.config as Record<string, unknown> | undefined) ?? {};
        const requestedChanges = Array.isArray(config.postgres_changes)
          ? (config.postgres_changes as Array<Record<string, unknown>>)
          : [];
        const echoedChanges = requestedChanges.map((entry) => ({
          ...entry,
          id: bindingIdSeq++,
        }));
        setTimeout(() => emitReply('ok', { postgres_changes: echoedChanges }), 2);
      } else if (event === 'phx_leave') {
        leftTopics.push(topic);
        setTimeout(() => emitReply('ok', {}), leaveDelayMs);
      } else if (event === 'heartbeat') {
        setTimeout(() => emitReply('ok', {}), 1);
      }
    }

    close() {
      if (this.readyState === InMemoryPhoenixSocket.CLOSED) return;
      this.readyState = InMemoryPhoenixSocket.CLOSED;
      this.emit('close', { code: 1000, reason: 'closed' });
    }
  }

  const inMemoryFetch: typeof fetch = async () =>
    new Response(JSON.stringify([]), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });

  const realSupabase = createClient('http://127.0.0.1.invalid', 'offline-test-key', {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: inMemoryFetch,
    },
    realtime: {
      transport: InMemoryPhoenixSocket as unknown as NonNullable<
        NonNullable<Parameters<typeof createClient>[2]>['realtime']
      >['transport'],
      heartbeatIntervalMs: 60_000,
    },
  });

  let currentUserId: string | null = null;
  const authListeners = new Set<
    (event: string, session: { user?: { id: string } | null } | null) => void
  >();

  const wrappedClient = {
    auth: {
      async getSession() {
        return {
          data: { session: currentUserId ? { user: { id: currentUserId } } : null },
        };
      },
      onAuthStateChange(
        cb: (event: string, session: { user?: { id: string } | null } | null) => void,
      ) {
        authListeners.add(cb);
        return {
          data: {
            subscription: {
              unsubscribe() {
                authListeners.delete(cb);
              },
            },
          },
        };
      },
    },
    from: (table: string) => realSupabase.from(table),
    channel: (name: string) => realSupabase.channel(name),
    removeChannel: (ch: Parameters<typeof realSupabase.removeChannel>[0]) =>
      realSupabase.removeChannel(ch),
  };

  return {
    realSupabase,
    wrappedClient,
    joinedTopics,
    leftTopics,
    setUser(event: string, userId: string | null) {
      currentUserId = userId;
      for (const cb of authListeners) {
        cb(event, userId ? { user: { id: userId } } : null);
      }
    },
    setInitialUser(userId: string | null) {
      currentUserId = userId;
    },
    async cleanup() {
      await realSupabase.removeAllChannels();
      for (const s of openSockets) s.close();
    },
  };
}

test('Fix #1 (Real SDK): ProductComments survives delayed removeChannel on direct account switch & StrictMode remount', async () => {
  const harness = createOfflineSdkHarness({ leaveDelayMs: 30 });
  try {
    harness.setInitialUser('user-A');

    // 1) Simulate React 19 StrictMode double-mount (start -> immediate dispose -> second instance start)
    const c1 = createProductCommentsController(
      harness.wrappedClient as unknown as ProductCommentsSupabaseClient,
      'prod-99',
      { onComments: () => {}, onError: () => {}, onLoading: () => {} },
    );
    await c1.start();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(harness.realSupabase.getChannels().length, 1);
    const firstTopic = harness.realSupabase.getChannels()[0].topic;

    // Immediate dispose (triggers async phx_leave taking 30ms) + synchronous mount of c2
    c1.dispose();
    const c2 = createProductCommentsController(
      harness.wrappedClient as unknown as ProductCommentsSupabaseClient,
      'prod-99',
      { onComments: () => {}, onError: () => {}, onLoading: () => {} },
    );
    await c2.start();

    // Wait for c1's delayed removeChannel teardown to complete
    await new Promise((r) => setTimeout(r, 60));

    const afterStrictMode = harness.realSupabase.getChannels();
    assert.equal(afterStrictMode.length, 1, 'c2 channel must remain alive after c1 delayed teardown');
    assert.notEqual(afterStrictMode[0].topic, firstTopic, 'c2 uses distinct topic to avoid collision');
    assert.equal(c2.isRealtimeActive(), true);

    // 2) Rapid direct account switch user-A -> user-B -> user-A on the SAME productId
    harness.setUser('SIGNED_IN', 'user-B');
    await new Promise((r) => setTimeout(r, 5));
    harness.setUser('SIGNED_IN', 'user-A');

    await new Promise((r) => setTimeout(r, 80));

    const afterSwitches = harness.realSupabase.getChannels();
    assert.equal(afterSwitches.length, 1, 'exactly 1 live channel remains in real RealtimeClient');
    assert.equal(c2.isRealtimeActive(), true);

    c2.dispose();
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(harness.realSupabase.getChannels().length, 0);
  } finally {
    await harness.cleanup();
  }
});

test('Fix #1 (Real SDK): Notifications survives delayed removeChannel on StrictMode remount and rapid sign-out/sign-in for same userId', async () => {
  const harness = createOfflineSdkHarness({ leaveDelayMs: 30 });
  try {
    harness.setInitialUser('user-A');

    // 1) React StrictMode double-mount for Notifications
    const n1 = createNotificationsSyncController(
      harness.wrappedClient as unknown as NotificationsSupabaseClient,
      {
        onUserChange: () => {},
        onSignedOut: () => {},
        onNotificationsChange: () => {},
        onProfilesChange: () => {},
        onLoadingChange: () => {},
      },
      { pollIntervalMs: 0 },
    );
    await n1.start();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(harness.realSupabase.getChannels().length, 1);
    const firstTopic = harness.realSupabase.getChannels()[0].topic;

    n1.dispose();
    const n2 = createNotificationsSyncController(
      harness.wrappedClient as unknown as NotificationsSupabaseClient,
      {
        onUserChange: () => {},
        onSignedOut: () => {},
        onNotificationsChange: () => {},
        onProfilesChange: () => {},
        onLoadingChange: () => {},
      },
      { pollIntervalMs: 0 },
    );
    await n2.start();
    await new Promise((r) => setTimeout(r, 60));

    assert.equal(harness.realSupabase.getChannels().length, 1, 'n2 channel survives n1 delayed teardown');
    assert.notEqual(harness.realSupabase.getChannels()[0].topic, firstTopic);

    // 2) Rapid user-A -> SIGNED_OUT -> user-A (same userId!) + rapid A -> B -> A
    harness.setUser('SIGNED_OUT', null);
    await new Promise((r) => setTimeout(r, 5));
    harness.setUser('SIGNED_IN', 'user-A');
    await new Promise((r) => setTimeout(r, 5));
    harness.setUser('SIGNED_IN', 'user-B');
    await new Promise((r) => setTimeout(r, 5));
    harness.setUser('SIGNED_IN', 'user-A');

    await new Promise((r) => setTimeout(r, 90));

    const liveChannels = harness.realSupabase.getChannels();
    assert.equal(liveChannels.length, 1, 'exactly 1 live channel for user-A remains after rapid churn');
    assert.match(liveChannels[0].topic, /^realtime:user-notifications-user-A-\d+$/);

    n2.dispose();
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(harness.realSupabase.getChannels().length, 0);
  } finally {
    await harness.cleanup();
  }
});
