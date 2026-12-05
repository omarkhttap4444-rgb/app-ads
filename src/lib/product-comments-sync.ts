import {
  createRealtimeRecoveryGuard,
  type NetworkEventSource,
  type RealtimeSubscribeStatus,
} from './realtime-resilience';

export type CommentUser = {
  name?: string | null;
  profile_image_url?: string | null;
};

export type ProductComment = {
  id: string;
  user_id: string;
  parent_id: string | null;
  content: string;
  created_at: string;
  users: CommentUser | CommentUser[] | null;
};

export interface ProductCommentsQueryResult<T = unknown> {
  data: T | null;
  error: { message?: string } | null;
}

export interface ProductCommentsFilterBuilder
  extends PromiseLike<ProductCommentsQueryResult<unknown>> {
  eq(column: string, value: string): ProductCommentsFilterBuilder;
  or(filters: string): ProductCommentsFilterBuilder;
  in(column: string, values: string[]): ProductCommentsFilterBuilder;
  order(column: string, options?: { ascending?: boolean }): ProductCommentsFilterBuilder;
}

export interface ProductCommentsRealtimeChannel {
  on(
    type: 'postgres_changes',
    filter: {
      event: '*';
      schema: 'public';
      table: 'comments';
      filter: string;
    },
    callback: () => void,
  ): ProductCommentsRealtimeChannel;
  subscribe(
    callback?: (status: RealtimeSubscribeStatus, err?: Error) => void,
  ): ProductCommentsRealtimeChannel;
}

export interface ProductCommentsAuthSubscription {
  unsubscribe(): void;
}

export interface ProductCommentsSupabaseClient {
  auth: {
    getSession(): Promise<{
      data: { session: { user?: { id: string } | null } | null };
    }>;
    onAuthStateChange(
      callback: (
        event: string,
        session: { user?: { id: string } | null } | null,
      ) => void,
    ): { data: { subscription: ProductCommentsAuthSubscription } };
  };
  from(table: string): {
    select(columns: string): ProductCommentsFilterBuilder;
  };
  channel(name: string): ProductCommentsRealtimeChannel;
  removeChannel(channel: ProductCommentsRealtimeChannel): unknown;
}

export type ProductCommentsCallbacks = {
  onComments: (comments: ProductComment[]) => void;
  onError: (message: string | null) => void;
  onLoading: (loading: boolean) => void;
  onLogError?: (message: string) => void;
};

export type ProductCommentsOptions = {
  retryDelayMs?: number;
  maxRetries?: number;
  networkEvents?: NetworkEventSource | null;
};

export interface ProductCommentsController {
  start(): Promise<void>;
  reload(): Promise<void>;
  dispose(): void;
  isRealtimeActive(): boolean;
}

// Module-level monotonic sequence guarantees unique Realtime channel topics
// so async removeChannel() teardown in @supabase/realtime-js can never collide
// with a newly created channel on the same productId (e.g. account switch or StrictMode).
let nextCommentsChannelSeq = 0;

export async function fetchProductComments(
  client: ProductCommentsSupabaseClient,
  productId: string,
): Promise<{ comments: ProductComment[]; error: string | null }> {
  const { data, error: queryError } = await client
    .from('comments')
    .select('id,user_id,parent_id,content,created_at')
    .eq('product_id', productId)
    .or('is_deleted.is.null,is_deleted.eq.false')
    .order('created_at', { ascending: false });

  if (queryError) {
    return {
      comments: [],
      error: queryError.message ?? 'unknown error',
    };
  }

  const rows = (data ?? []) as ProductComment[];
  const userIds = Array.from(
    new Set(
      rows
        .map((r) => r.user_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0),
    ),
  );

  let hydrated = rows;
  if (userIds.length > 0) {
    const { data: profiles } = await client
      .from('public_profiles')
      .select('id,name,profile_image_url')
      .in('id', userIds);

    const map = new Map<string, CommentUser>();
    for (const raw of (profiles ?? []) as Array<{ id?: string } & CommentUser>) {
      if (raw.id) map.set(raw.id, raw);
    }
    hydrated = rows.map((r) => ({ ...r, users: map.get(r.user_id) ?? null }));
  }

  return { comments: hydrated, error: null };
}

export function createProductCommentsController(
  client: ProductCommentsSupabaseClient,
  productId: string,
  callbacks: ProductCommentsCallbacks,
  options: ProductCommentsOptions = {},
): ProductCommentsController {
  let disposed = false;
  let activeUserId: string | null = null;
  let activeChannel: ProductCommentsRealtimeChannel | null = null;
  let pendingAuthTimer: ReturnType<typeof setTimeout> | null = null;
  let sawAuthEvent = false;
  let authSubscription: ProductCommentsAuthSubscription | null = null;
  let loadSeq = 0;

  const logError = (message: string) => {
    if (callbacks.onLogError) {
      callbacks.onLogError(message);
    } else {
      console.error('[comments] Could not load comments:', message);
    }
  };

  const reload = async () => {
    if (disposed) return;
    const seq = ++loadSeq;
    const result = await fetchProductComments(client, productId);
    if (disposed || seq !== loadSeq) return;

    if (result.error) {
      logError(result.error);
      callbacks.onError('تعذر تحميل التعليقات الآن. حاول مرة أخرى.');
    } else {
      callbacks.onComments(result.comments);
      callbacks.onError(null);
    }
    callbacks.onLoading(false);
  };

  const detachRealtime = () => {
    if (activeChannel !== null) {
      const ch = activeChannel;
      activeChannel = null;
      void client.removeChannel(ch);
    }
  };

  const subscribeChannel = () => {
    if (disposed || !activeUserId) return;
    detachRealtime();
    const channelName = `web-product-comments-${productId}-${++nextCommentsChannelSeq}`;
    const channel = client
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'comments',
          filter: `product_id=eq.${productId}`,
        },
        () => {
          void reload();
        },
      );

    activeChannel = channel;
    channel.subscribe((status, err) => {
      if (disposed || channel !== activeChannel) return;
      recovery.onChannelStatus(status, err);
    });
  };

  const recovery = createRealtimeRecoveryGuard({
    baseRetryDelayMs: options.retryDelayMs,
    maxRetries: options.maxRetries,
    networkEvents: options.networkEvents,
    onCatchUpReload: () => {
      if (!disposed) {
        void reload();
      }
    },
    onResubscribe: () => {
      if (!disposed && activeUserId) {
        subscribeChannel();
      }
    },
    onChannelError: (status, err) => {
      logError(`Comments Realtime ${status}: ${err?.message ?? status}`);
    },
  });

  const syncRealtimeForUser = (nextUserId: string | null) => {
    if (disposed) return;

    // Anonymous visitors never open a Realtime WebSocket channel.
    if (!nextUserId) {
      activeUserId = null;
      recovery.resetForNewSession();
      detachRealtime();
      return;
    }

    // Same authenticated user (e.g. TOKEN_REFRESHED): keep existing channel open.
    if (activeUserId === nextUserId && activeChannel !== null) {
      return;
    }

    recovery.resetForNewSession();
    activeUserId = nextUserId;
    subscribeChannel();
  };

  const clearPendingAuthTimer = () => {
    if (pendingAuthTimer !== null) {
      clearTimeout(pendingAuthTimer);
      pendingAuthTimer = null;
    }
  };

  return {
    async start() {
      if (disposed) return;

      // Always load comments over HTTP for both visitors and signed-in users.
      const initialLoadPromise = reload();

      const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
        if (disposed) return;
        sawAuthEvent = true;
        const nextUserId = session?.user?.id ?? null;

        // Fast-path no-ops (e.g. TOKEN_REFRESHED for same user, or anonymous -> anonymous).
        if (
          pendingAuthTimer === null &&
          ((nextUserId !== null && nextUserId === activeUserId && activeChannel !== null) ||
            (nextUserId === null && activeUserId === null && activeChannel === null))
        ) {
          return;
        }

        // Defer all Supabase SDK calls outside onAuthStateChange to avoid Auth Lock deadlock.
        clearPendingAuthTimer();
        pendingAuthTimer = setTimeout(() => {
          pendingAuthTimer = null;
          if (disposed) return;
          const wasAnonymous = activeUserId === null;
          syncRealtimeForUser(nextUserId);
          if (wasAnonymous && nextUserId !== null) {
            void reload();
          }
        }, 0);
      });
      authSubscription = authListener.subscription;

      const { data } = await client.auth.getSession();
      if (!disposed && !sawAuthEvent) {
        syncRealtimeForUser(data.session?.user?.id ?? null);
      }

      await initialLoadPromise;
    },

    reload,

    dispose() {
      if (disposed) return;
      disposed = true;
      loadSeq += 1;
      clearPendingAuthTimer();
      recovery.dispose();
      detachRealtime();
      authSubscription?.unsubscribe();
      authSubscription = null;
      activeUserId = null;
    },

    isRealtimeActive() {
      return activeChannel !== null;
    },
  };
}
