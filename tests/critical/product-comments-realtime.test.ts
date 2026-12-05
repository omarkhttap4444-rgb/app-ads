import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createProductCommentsController,
  type ProductComment,
  type ProductCommentsFilterBuilder,
  type ProductCommentsRealtimeChannel,
  type ProductCommentsSupabaseClient,
} from '../../src/lib/product-comments-sync';

type StoredComment = {
  id: string;
  product_id: string;
  user_id: string;
  parent_id: string | null;
  content: string;
  created_at: string;
  is_deleted: boolean | null;
};

type MockChannelRecord = {
  name: string;
  filter: string;
  subscribedCount: number;
  removedCount: number;
  onChange: (() => void) | null;
};

function createMockCommentsSupabase(initialUserId: string | null) {
  let currentUserId = initialUserId;
  let authCallback:
    | ((event: string, session: { user?: { id: string } | null } | null) => void)
    | null = null;
  let authUnsubscribed = false;

  const comments: StoredComment[] = [
    {
      id: 'c-1',
      product_id: 'prod-123',
      user_id: 'u-1',
      parent_id: null,
      content: 'هل الجهاز متاح للمعاينة؟',
      created_at: '2026-12-05T10:00:00Z',
      is_deleted: false,
    },
    {
      id: 'c-2',
      product_id: 'prod-123',
      user_id: 'u-2',
      parent_id: null,
      content: 'نعم متاح في مدينة نصر',
      created_at: '2026-12-05T10:05:00Z',
      is_deleted: null,
    },
    {
      id: 'c-deleted',
      product_id: 'prod-123',
      user_id: 'u-1',
      parent_id: null,
      content: 'تعليق محذوف',
      created_at: '2026-12-05T10:06:00Z',
      is_deleted: true,
    },
  ];

  const profiles = new Map<string, { id: string; name: string; profile_image_url: string | null }>([
    ['u-1', { id: 'u-1', name: 'عمر', profile_image_url: 'https://images.souqphone.com/u1.webp' }],
    ['u-2', { id: 'u-2', name: 'محمود', profile_image_url: null }],
    ['u-3', { id: 'u-3', name: 'كريم', profile_image_url: null }],
  ]);

  const channels: MockChannelRecord[] = [];
  let commentsFetchCount = 0;

  const client: ProductCommentsSupabaseClient = {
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
        select(): ProductCommentsFilterBuilder {
          const filters: Array<{ op: 'eq' | 'in' | 'or'; column?: string; value: unknown }> = [];

          const execute = async () => {
            if (table === 'comments') {
              commentsFetchCount += 1;
              const prodFilter = filters.find((f) => f.op === 'eq' && f.column === 'product_id');
              const productId = String(prodFilter?.value ?? '');
              const rows = comments
                .filter((c) => c.product_id === productId && c.is_deleted !== true)
                .map(({ id, user_id, parent_id, content, created_at }) => ({
                  id,
                  user_id,
                  parent_id,
                  content,
                  created_at,
                }));
              return { data: rows, error: null };
            }

            if (table === 'public_profiles') {
              const inFilter = filters.find((f) => f.op === 'in' && f.column === 'id');
              const ids = Array.isArray(inFilter?.value) ? inFilter.value : [];
              const rows = ids
                .map((id) => profiles.get(String(id)))
                .filter((p): p is { id: string; name: string; profile_image_url: string | null } =>
                  Boolean(p),
                );
              return { data: rows, error: null };
            }

            return { data: [], error: null };
          };

          const builder: ProductCommentsFilterBuilder = {
            eq(column, value) {
              filters.push({ op: 'eq', column, value });
              return builder;
            },
            or(raw) {
              filters.push({ op: 'or', value: raw });
              return builder;
            },
            in(column, values) {
              filters.push({ op: 'in', column, value: values });
              return builder;
            },
            order() {
              return builder;
            },
            then(onfulfilled, onrejected) {
              return execute().then(onfulfilled, onrejected);
            },
          };

          return builder;
        },
      };
    },
    channel(name: string): ProductCommentsRealtimeChannel {
      const record: MockChannelRecord = {
        name,
        filter: '',
        subscribedCount: 0,
        removedCount: 0,
        onChange: null,
      };
      channels.push(record);
      const ch: ProductCommentsRealtimeChannel = {
        on(_type, filter, callback) {
          record.filter = filter.filter;
          record.onChange = callback;
          return ch;
        },
        subscribe() {
          record.subscribedCount += 1;
          return ch;
        },
      };
      return ch;
    },
    removeChannel() {
      const active = channels.find((c) => c.subscribedCount > 0 && c.removedCount === 0);
      if (active) active.removedCount += 1;
    },
  };

  return {
    client,
    comments,
    channels,
    getCommentsFetchCount: () => commentsFetchCount,
    isAuthUnsubscribed: () => authUnsubscribed,
    emitAuth(event: string, userId: string | null) {
      currentUserId = userId;
      authCallback?.(event, userId ? { user: { id: userId } } : null);
    },
  };
}

test('1.3: anonymous visitor loads and displays all hydrated comments with ZERO Realtime channels', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (() => {
    throw new Error('Network call forbidden in isolated mock test');
  }) as typeof fetch;

  try {
    const mock = createMockCommentsSupabase(null);
    let rendered: ProductComment[] = [];
    let loading = true;
    let error: string | null = 'initial';

    const controller = createProductCommentsController(mock.client, 'prod-123', {
      onComments: (rows) => {
        rendered = rows;
      },
      onError: (err) => {
        error = err;
      },
      onLoading: (val) => {
        loading = val;
      },
    });

    await controller.start();

    assert.equal(loading, false);
    assert.equal(error, null);
    assert.equal(rendered.length, 2, 'displays all non-deleted comments to visitors');
    assert.equal((rendered[0].users as { name?: string } | null)?.name, 'عمر');
    assert.equal((rendered[1].users as { name?: string } | null)?.name, 'محمود');
    assert.equal(mock.channels.length, 0, 'anonymous visitor opens 0 Realtime channels');
    assert.equal(controller.isRealtimeActive(), false);

    // Manual reload (e.g. page refresh) picks up newly inserted comments without Realtime
    mock.comments.unshift({
      id: 'c-3',
      product_id: 'prod-123',
      user_id: 'u-3',
      parent_id: null,
      content: 'السعر نهائي؟',
      created_at: '2026-12-05T10:10:00Z',
      is_deleted: false,
    });
    await controller.reload();
    assert.equal(rendered.length, 3);
    assert.equal(mock.channels.length, 0, 'still 0 Realtime channels for anonymous visitor');

    controller.dispose();
    assert.equal(mock.isAuthUnsubscribed(), true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('1.3: signed-in user receives live Realtime comment updates, ignores TOKEN_REFRESHED churn, and cleans up on SIGNED_OUT', async () => {
  const mock = createMockCommentsSupabase('u-1');
  let rendered: ProductComment[] = [];

  const controller = createProductCommentsController(mock.client, 'prod-123', {
    onComments: (rows) => {
      rendered = rows;
    },
    onError: () => {},
    onLoading: () => {},
  });

  await controller.start();
  assert.equal(rendered.length, 2);
  assert.equal(mock.channels.length, 1, 'signed-in user opens 1 Realtime channel');
  assert.match(mock.channels[0].name, /^web-product-comments-prod-123-\d+$/);
  assert.equal(mock.channels[0].filter, 'product_id=eq.prod-123');
  assert.equal(mock.channels[0].subscribedCount, 1);
  assert.equal(controller.isRealtimeActive(), true);

  // Realtime event arrives -> comments refresh automatically for signed-in user
  mock.comments.unshift({
    id: 'c-live',
    product_id: 'prod-123',
    user_id: 'u-3',
    parent_id: null,
    content: 'تعليق لحظي جديد',
    created_at: '2026-12-05T10:15:00Z',
    is_deleted: false,
  });
  mock.channels[0].onChange?.();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(rendered.length, 3);
  assert.equal(rendered[0].content, 'تعليق لحظي جديد');
  assert.equal((rendered[0].users as { name?: string } | null)?.name, 'كريم');

  // TOKEN_REFRESHED for the same user must NOT tear down or re-subscribe channel
  mock.emitAuth('TOKEN_REFRESHED', 'u-1');
  assert.equal(mock.channels.length, 1);
  assert.equal(mock.channels[0].removedCount, 0);

  // SIGNED_OUT detaches Realtime while keeping already-fetched comments visible
  mock.emitAuth('SIGNED_OUT', null);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(mock.channels[0].removedCount, 1);
  assert.equal(controller.isRealtimeActive(), false);
  assert.equal(rendered.length, 3, 'comments remain visible after sign-out');

  // Signing back in attaches Realtime again and refreshes comments
  mock.emitAuth('SIGNED_IN', 'u-2');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(mock.channels.length, 2);
  assert.equal(mock.channels[1].subscribedCount, 1);
  assert.equal(controller.isRealtimeActive(), true);

  controller.dispose();
  assert.equal(mock.channels[1].removedCount, 1);
});

test('1.3: ProductComments.tsx delegates to createProductCommentsController without unconditional supabase.channel()', () => {
  const source = readFileSync('src/components/ProductComments.tsx', 'utf8');
  assert.match(source, /createProductCommentsController/);
  assert.doesNotMatch(source, /supabase\.channel\(/);
});
