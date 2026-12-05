export type RealtimeSubscribeStatus =
  | 'SUBSCRIBED'
  | 'TIMED_OUT'
  | 'CLOSED'
  | 'CHANNEL_ERROR'
  | (string & {});

export interface NetworkEventSource {
  addEventListener(type: 'online' | 'offline', listener: () => void): void;
  removeEventListener(type: 'online' | 'offline', listener: () => void): void;
}

export type RealtimeRecoveryOptions = {
  baseRetryDelayMs?: number;
  maxRetryDelayMs?: number;
  maxRetries?: number;
  networkEvents?: NetworkEventSource | null;
  onCatchUpReload: () => void;
  onResubscribe: () => void;
  onChannelError?: (status: 'CHANNEL_ERROR' | 'TIMED_OUT', err?: Error) => void;
};

export interface RealtimeRecoveryGuard {
  onChannelStatus(status: RealtimeSubscribeStatus, err?: Error): void;
  resetForNewSession(): void;
  dispose(): void;
}

const DEFAULT_BASE_RETRY_DELAY_MS = 1_500;
const DEFAULT_MAX_RETRY_DELAY_MS = 30_000;
const DEFAULT_MAX_RETRIES = 5;

function getDefaultNetworkEvents(): NetworkEventSource | null {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return null;
  }
  return window;
}

export function createRealtimeRecoveryGuard(
  options: RealtimeRecoveryOptions,
): RealtimeRecoveryGuard {
  const baseRetryDelayMs = options.baseRetryDelayMs ?? DEFAULT_BASE_RETRY_DELAY_MS;
  const maxRetryDelayMs = options.maxRetryDelayMs ?? DEFAULT_MAX_RETRY_DELAY_MS;
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
  const networkEvents =
    options.networkEvents === undefined ? getDefaultNetworkEvents() : options.networkEvents;

  let disposed = false;
  let online = true;
  let hasSubscribedOnce = false;
  let needsCatchUp = false;
  let channelFailed = false;
  let retryAttempt = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const clearRetryTimer = () => {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const scheduleRecovery = () => {
    if (disposed || !online || retryTimer !== null || retryAttempt >= maxRetries) {
      return;
    }
    const delay = Math.min(maxRetryDelayMs, baseRetryDelayMs * 2 ** retryAttempt);
    retryAttempt += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (disposed || !online) return;
      channelFailed = false;
      options.onResubscribe();
    }, delay);
  };

  const handleOffline = () => {
    if (disposed) return;
    online = false;
    needsCatchUp = true;
    clearRetryTimer();
  };

  const handleOnline = () => {
    if (disposed) return;
    online = true;
    const shouldRecoverChannel = channelFailed;
    const shouldCatchUp = needsCatchUp;

    if (shouldRecoverChannel) {
      clearRetryTimer();
      retryAttempt = 0;
      channelFailed = false;
      // Keep needsCatchUp=true until SUBSCRIBED or immediate catch-up runs
      needsCatchUp = false;
      options.onResubscribe();
      options.onCatchUpReload();
      return;
    }

    if (shouldCatchUp) {
      needsCatchUp = false;
      options.onCatchUpReload();
    }
  };

  if (networkEvents) {
    networkEvents.addEventListener('offline', handleOffline);
    networkEvents.addEventListener('online', handleOnline);
  }

  return {
    onChannelStatus(status: RealtimeSubscribeStatus, err?: Error) {
      if (disposed) return;

      if (status === 'SUBSCRIBED') {
        clearRetryTimer();
        retryAttempt = 0;
        channelFailed = false;

        if (hasSubscribedOnce || needsCatchUp) {
          needsCatchUp = false;
          options.onCatchUpReload();
        }
        hasSubscribedOnce = true;
        return;
      }

      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        const failureStatus: 'CHANNEL_ERROR' | 'TIMED_OUT' =
          status === 'TIMED_OUT' ? 'TIMED_OUT' : 'CHANNEL_ERROR';
        needsCatchUp = true;
        channelFailed = true;
        options.onChannelError?.(failureStatus, err);
        scheduleRecovery();
        return;
      }

      if (status === 'CLOSED') {
        needsCatchUp = true;
      }
    },

    resetForNewSession() {
      clearRetryTimer();
      hasSubscribedOnce = false;
      needsCatchUp = false;
      channelFailed = false;
      retryAttempt = 0;
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      clearRetryTimer();
      if (networkEvents) {
        networkEvents.removeEventListener('offline', handleOffline);
        networkEvents.removeEventListener('online', handleOnline);
      }
    },
  };
}
