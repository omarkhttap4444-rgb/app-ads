import {
  createRealtimeRecoveryGuard,
  type NetworkEventSource,
  type RealtimeSubscribeStatus,
} from './realtime-resilience';

export type NotificationItem = {
  id: string;
  title: string;
  body: string;
  type: string;
  reference_id: string | null;
  data: Record<string, unknown> | null;
  is_read: boolean;
  sender_id: string | null;
  created_at: string;
};

export type SenderProfile = {
  id: string;
  name: string;
  profile_image_url: string | null;
};

export type RealtimeChangePayload = {
  new?: Record<string, unknown>;
  old?: Record<string, unknown>;
};

export interface NotificationRealtimeChannel {
  on(
    type: 'postgres_changes',
    filter: {
      event: 'INSERT' | 'UPDATE' | 'DELETE';
      schema: 'public';
      table: 'notifications';
      filter: string;
    },
    callback: (payload: RealtimeChangePayload) => void | Promise<void>,
  ): NotificationRealtimeChannel;
  subscribe(
    callback?: (status: RealtimeSubscribeStatus, err?: Error) => void,
  ): NotificationRealtimeChannel;
}

export interface NotificationsQueryResult<T = unknown> {
  data: T | null;
  error: { message?: string } | null;
}

export interface NotificationsFilterBuilder extends PromiseLike<NotificationsQueryResult<unknown>> {
  eq(column: string, value: string): NotificationsFilterBuilder;
  neq(column: string, value: string): NotificationsFilterBuilder;
  in(column: string, values: string[]): NotificationsFilterBuilder;
  order(column: string, options?: { ascending?: boolean }): NotificationsFilterBuilder;
  limit(count: number): NotificationsFilterBuilder;
  single(): PromiseLike<NotificationsQueryResult<unknown>>;
}

export interface NotificationsAuthSubscription {
  unsubscribe(): void;
}

export interface NotificationsSupabaseClient {
  auth: {
    getSession(): Promise<{
      data: { session: { user?: { id: string } | null } | null };
    }>;
    onAuthStateChange(
      callback: (
        event: string,
        session: { user?: { id: string } | null } | null,
      ) => void,
    ): { data: { subscription: NotificationsAuthSubscription } };
  };
  from(table: string): {
    select(columns: string): NotificationsFilterBuilder;
  };
  channel(name: string): NotificationRealtimeChannel;
  removeChannel(channel: NotificationRealtimeChannel): unknown;
}

export type NotificationsSyncCallbacks = {
  onUserChange: (userId: string | null) => void;
  onSignedOut: () => void;
  onNotificationsChange: (
    updater: (prev: NotificationItem[]) => NotificationItem[],
  ) => void;
  onProfilesChange: (
    updater: (prev: Record<string, SenderProfile>) => Record<string, SenderProfile>,
  ) => void;
  onLoadingChange: (loading: boolean) => void;
  onError?: (message: string, err: unknown) => void;
};

export type NotificationsSyncOptions = {
  pollIntervalMs?: number;
  profileTtlMs?: number;
  retryDelayMs?: number;
  maxRetries?: number;
  networkEvents?: NetworkEventSource | null;
  now?: () => number;
};

export interface NotificationsSyncController {
  start(): Promise<void>;
  refresh(): Promise<void>;
  dispose(): void;
  getActiveUserId(): string | null;
}

const DEFAULT_POLL_INTERVAL_MS = 45_000;
const DEFAULT_PROFILE_TTL_MS = 60_000;

// Module-level monotonic sequence guarantees globally unique Realtime topics
// across rapid re-subscriptions, account switches, and React StrictMode remounts
// while @supabase/realtime-js's async removeChannel() is still tearing down.
let nextNotificationChannelSeq = 0;

function profilesDiffer(
  current: SenderProfile | undefined,
  next: SenderProfile,
): boolean {
  if (!current) return true;
  return (
    current.name !== next.name ||
    current.profile_image_url !== next.profile_image_url
  );
}

export function createNotificationsSyncController(
  client: NotificationsSupabaseClient,
  callbacks: NotificationsSyncCallbacks,
  options: NotificationsSyncOptions = {},
): NotificationsSyncController {
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
  const profileTtlMs = options.profileTtlMs ?? DEFAULT_PROFILE_TTL_MS;
  const now = options.now ?? (() => Date.now());

  let disposed = false;
  let activeUserId: string | null = null;
  let hasNotifiedSignedOut = false;
  let sessionEpoch = 0;
  let activeChannel: NotificationRealtimeChannel | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let pendingAuthTimer: ReturnType<typeof setTimeout> | null = null;
  let sawAuthEvent = false;
  let authSubscription: NotificationsAuthSubscription | null = null;

  let profilesCache: Record<string, SenderProfile> = {};
  const profileFetchedAt = new Map<string, number>();
  let inFlightProfileIds = new Set<string>();

  const logError = (message: string, err: unknown) => {
    if (callbacks.onError) {
      callbacks.onError(message, err);
    } else {
      console.error(message, err);
    }
  };

  const recovery = createRealtimeRecoveryGuard({
    baseRetryDelayMs: options.retryDelayMs,
    maxRetries: options.maxRetries,
    networkEvents: options.networkEvents,
    onCatchUpReload: () => {
      if (!disposed && activeUserId) {
        void fetchForUser(activeUserId, sessionEpoch);
      }
    },
    onResubscribe: () => {
      if (disposed || !activeUserId) return;
      const uid = activeUserId;
      const epoch = sessionEpoch;
      if (activeChannel !== null) {
        const failedChannel = activeChannel;
        activeChannel = null;
        void client.removeChannel(failedChannel);
      }
      subscribeForUser(uid, epoch);
    },
    onChannelError: (status, err) => {
      logError(`Notifications Realtime ${status}:`, err ?? status);
    },
  });

  const stopUserBindings = () => {
    if (pollTimer !== null) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (activeChannel !== null) {
      const channelToRemove = activeChannel;
      activeChannel = null;
      void client.removeChannel(channelToRemove);
    }
  };

  const resetUserState = () => {
    profilesCache = {};
    profileFetchedAt.clear();
    inFlightProfileIds = new Set<string>();
    callbacks.onNotificationsChange(() => []);
    callbacks.onProfilesChange(() => ({}));
  };

  const mergeProfiles = (incoming: SenderProfile[], expectedEpoch: number) => {
    if (disposed || expectedEpoch !== sessionEpoch || incoming.length === 0) return;

    const timestamp = now();
    let changed = false;
    const nextCache: Record<string, SenderProfile> = { ...profilesCache };

    for (const profile of incoming) {
      profileFetchedAt.set(profile.id, timestamp);
      if (profilesDiffer(nextCache[profile.id], profile)) {
        nextCache[profile.id] = profile;
        changed = true;
      }
    }

    if (changed) {
      profilesCache = nextCache;
      callbacks.onProfilesChange(() => nextCache);
    }
  };

  const fetchSenderProfileIfNeeded = async (
    senderId: string,
    expectedEpoch: number,
  ) => {
    const lastFetched = profileFetchedAt.get(senderId);
    const hasFreshProfile =
      Boolean(profilesCache[senderId]) &&
      lastFetched !== undefined &&
      now() - lastFetched < profileTtlMs;

    const activeInFlight = inFlightProfileIds;
    if (hasFreshProfile || activeInFlight.has(senderId)) return;

    activeInFlight.add(senderId);
    try {
      const { data, error } = await client
        .from('public_profiles')
        .select('id, name, profile_image_url')
        .eq('id', senderId)
        .single();

      if (!error && data && typeof data === 'object') {
        mergeProfiles([data as SenderProfile], expectedEpoch);
      }
    } catch (err) {
      logError('Error fetching notification sender profile:', err);
    } finally {
      activeInFlight.delete(senderId);
    }
  };

  const fetchForUser = async (userId: string, expectedEpoch: number) => {
    try {
      const { data: notifs, error } = await client
        .from('notifications')
        .select('id,title,body,type,reference_id,data,is_read,sender_id,created_at')
        .eq('user_id', userId)
        .neq('type', 'message')
        .order('created_at', { ascending: false })
        .limit(50);

      if (disposed || expectedEpoch !== sessionEpoch) return;

      if (error) {
        logError('Error fetching notifications:', error);
        return;
      }

      const items = (notifs ?? []) as NotificationItem[];
      callbacks.onNotificationsChange(() => items);

      const senderIds = Array.from(
        new Set(
          items
            .map((n) => n.sender_id)
            .filter((id): id is string => typeof id === 'string' && id.length > 0),
        ),
      );

      if (senderIds.length > 0) {
        const { data: userProfiles, error: profileErr } = await client
          .from('public_profiles')
          .select('id, name, profile_image_url')
          .in('id', senderIds);

        if (disposed || expectedEpoch !== sessionEpoch) return;

        if (!profileErr && Array.isArray(userProfiles)) {
          mergeProfiles(userProfiles as SenderProfile[], expectedEpoch);
        }
      }
    } catch (err) {
      logError('Error fetching notifications:', err);
    } finally {
      if (!disposed && expectedEpoch === sessionEpoch) {
        callbacks.onLoadingChange(false);
      }
    }
  };

  const subscribeForUser = (userId: string, expectedEpoch: number) => {
    const channelName = `user-notifications-${userId}-${++nextNotificationChannelSeq}`;
    const channel = client
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        async (payload) => {
          if (disposed || expectedEpoch !== sessionEpoch) return;
          const newNotif = payload.new as NotificationItem | undefined;
          if (!newNotif || newNotif.type === 'message') return;

          callbacks.onNotificationsChange((prev) => {
            const withoutDup = prev.filter((item) => item.id !== newNotif.id);
            return [newNotif, ...withoutDup].slice(0, 50);
          });

          if (newNotif.sender_id) {
            await fetchSenderProfileIfNeeded(newNotif.sender_id, expectedEpoch);
          }
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (disposed || expectedEpoch !== sessionEpoch) return;
          const updated = payload.new as Partial<NotificationItem> | undefined;
          if (!updated?.id) return;

          callbacks.onNotificationsChange((prev) =>
            prev.map((n) => (n.id === updated.id ? { ...n, ...updated } : n)),
          );
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (disposed || expectedEpoch !== sessionEpoch) return;
          const deletedId = payload.old?.id;
          if (typeof deletedId !== 'string' || !deletedId) return;

          callbacks.onNotificationsChange((prev) =>
            prev.filter((n) => n.id !== deletedId),
          );
        },
      );

    activeChannel = channel;
    channel.subscribe((status, err) => {
      if (disposed || expectedEpoch !== sessionEpoch || channel !== activeChannel) {
        return;
      }
      recovery.onChannelStatus(status, err);
    });
  };

  const applySessionUser = (nextUserId: string | null) => {
    if (disposed) return;

    // Session refresh (e.g. TOKEN_REFRESHED) for the same user must NOT
    // tear down or re-subscribe the active Realtime channel.
    if (nextUserId !== null && nextUserId === activeUserId && activeChannel !== null) {
      return;
    }

    const previousUserId = activeUserId;
    sessionEpoch += 1;
    const currentEpoch = sessionEpoch;

    recovery.resetForNewSession();
    stopUserBindings();

    if (!nextUserId) {
      activeUserId = null;
      resetUserState();
      callbacks.onUserChange(null);
      callbacks.onLoadingChange(false);
      if (!hasNotifiedSignedOut) {
        hasNotifiedSignedOut = true;
        callbacks.onSignedOut();
      }
      return;
    }

    hasNotifiedSignedOut = false;

    // Account switch: clear prior account's notifications & sender profiles immediately
    if (previousUserId !== null && previousUserId !== nextUserId) {
      resetUserState();
    }

    activeUserId = nextUserId;
    callbacks.onUserChange(nextUserId);
    callbacks.onLoadingChange(true);

    subscribeForUser(nextUserId, currentEpoch);
    void fetchForUser(nextUserId, currentEpoch);

    if (pollIntervalMs > 0) {
      pollTimer = setInterval(() => {
        if (!disposed && activeUserId === nextUserId && currentEpoch === sessionEpoch) {
          void fetchForUser(nextUserId, currentEpoch);
        }
      }, pollIntervalMs);
    }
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

      const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
        if (disposed) return;
        sawAuthEvent = true;
        const nextUserId = session?.user?.id ?? null;

        // Fast-path no-op: TOKEN_REFRESHED for the same active user requires zero SDK calls.
        if (
          nextUserId !== null &&
          nextUserId === activeUserId &&
          activeChannel !== null &&
          pendingAuthTimer === null
        ) {
          return;
        }

        // Synchronously invalidate prior account's in-flight responses in memory only
        // (ZERO Supabase SDK calls inside onAuthStateChange to avoid Auth Lock deadlock).
        if (activeUserId !== null && nextUserId !== activeUserId) {
          sessionEpoch += 1;
          resetUserState();
        }

        clearPendingAuthTimer();
        pendingAuthTimer = setTimeout(() => {
          pendingAuthTimer = null;
          if (disposed) return;
          applySessionUser(nextUserId);
        }, 0);
      });
      authSubscription = authListener.subscription;

      const { data } = await client.auth.getSession();
      if (disposed || sawAuthEvent) return;

      applySessionUser(data.session?.user?.id ?? null);
    },

    async refresh() {
      if (disposed || !activeUserId) return;
      await fetchForUser(activeUserId, sessionEpoch);
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      sessionEpoch += 1;
      clearPendingAuthTimer();
      recovery.dispose();
      stopUserBindings();
      authSubscription?.unsubscribe();
      authSubscription = null;
      activeUserId = null;
    },

    getActiveUserId() {
      return activeUserId;
    },
  };
}
