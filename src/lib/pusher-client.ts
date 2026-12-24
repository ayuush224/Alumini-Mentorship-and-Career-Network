import PusherClient, { type Channel } from "pusher-js";

let pusherClientInstance: PusherClient | null = null;
let hasLoggedMissingKeyNotice = false;
let refreshInFlight: Promise<boolean> | null = null;
let lastRefreshFailedAt = 0;
const REFRESH_FAILURE_COOLDOWN_MS = 5000;
const channelRefCounts = new Map<string, number>();

export type PusherConnectionState =
  | "initialized"
  | "connecting"
  | "connected"
  | "unavailable"
  | "failed"
  | "disconnected";

export function getPusherClient(): PusherClient | null {
  if (typeof window === "undefined") {
    return null;
  }

  if (pusherClientInstance) {
    return pusherClientInstance;
  }

  const key = process.env.NEXT_PUBLIC_PUSHER_KEY;
  const cluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "mt1";

  if (!key) {
    if (process.env.NODE_ENV === "development" && !hasLoggedMissingKeyNotice) {
      hasLoggedMissingKeyNotice = true;
      console.info(
        "[Pusher Client] NEXT_PUBLIC_PUSHER_KEY is not configured. Using polling fallback."
      );
    }
    return null;
  }

  pusherClientInstance = new PusherClient(key, {
    cluster,
    authEndpoint: "/api/pusher/auth",
    auth: {
      headers: {
        // CSRF or custom auth headers if needed
      },
    },
  });

  return pusherClientInstance;
}

/**
 * Disconnects and resets the singleton Pusher client and ref counts (used on logout).
 */
export function disconnectPusherClient(): void {
  channelRefCounts.clear();
  if (pusherClientInstance) {
    try {
      pusherClientInstance.disconnect();
    } catch {
      // Ignore teardown errors
    }
    pusherClientInstance = null;
  }
}

/**
 * Ref-counted channel subscription so unmounting one component (or Strict Mode double-mount)
 * never tears down another mounted listener sharing the same channel.
 */
export function acquirePusherChannel(channelName: string): {
  pusher: PusherClient;
  channel: Channel;
} | null {
  const pusher = getPusherClient();
  if (!pusher) return null;

  const currentCount = channelRefCounts.get(channelName) ?? 0;
  channelRefCounts.set(channelName, currentCount + 1);
  const channel = pusher.channel(channelName) || pusher.subscribe(channelName);
  return { pusher, channel };
}

/**
 * Decrements the ref count for a channel and unsubscribes only when no listeners remain.
 */
export function releasePusherChannel(channelName: string): void {
  const currentCount = channelRefCounts.get(channelName) ?? 0;
  if (currentCount <= 1) {
    channelRefCounts.delete(channelName);
    if (pusherClientInstance) {
      try {
        pusherClientInstance.unsubscribe(channelName);
      } catch {
        // Ignore teardown errors
      }
    }
  } else {
    channelRefCounts.set(channelName, currentCount - 1);
  }
}

/**
 * Single-flight session refresh helper so concurrent 401 channel auth errors
 * never trigger rotating refresh-token replay revocation.
 */
export async function refreshSessionOnce(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (refreshInFlight) return refreshInFlight;
  if (
    lastRefreshFailedAt > 0 &&
    Date.now() - lastRefreshFailedAt < REFRESH_FAILURE_COOLDOWN_MS
  ) {
    return false;
  }

  refreshInFlight = fetch("/api/v1/auth/refresh", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
  })
    .then((res) => {
      if (res.ok) {
        lastRefreshFailedAt = 0;
        return true;
      }
      lastRefreshFailedAt = Date.now();
      return false;
    })
    .catch(() => {
      lastRefreshFailedAt = Date.now();
      return false;
    })
    .finally(() => {
      refreshInFlight = null;
    });

  return refreshInFlight;
}

/**
 * Subscribes to singleton Pusher connection state transitions and invokes callback immediately
 * with the current state. Returns an unsubscribe cleanup function.
 */
export function bindPusherConnectionState(
  onStateChange: (state: PusherConnectionState) => void
): () => void {
  const pusher = getPusherClient();
  if (!pusher) {
    onStateChange("disconnected");
    return () => {};
  }

  onStateChange((pusher.connection.state as PusherConnectionState) || "initialized");

  const handleStateChange = (states: { current: string }) => {
    onStateChange(states.current as PusherConnectionState);
  };

  pusher.connection.bind("state_change", handleStateChange);
  return () => {
    pusher.connection.unbind("state_change", handleStateChange);
  };
}

interface AuthRetryOptions {
  onStatusChange?: (subscribed: boolean) => void;
  onResubscribe?: (channel: Channel) => void;
}

const TRANSIENT_BACKOFF_MS = [2000, 5000, 12000];

/**
 * Handles private channel auth errors cleanly:
 * - 401: single-flight token refresh once, then resubscribe once.
 * - 403: deterministic denial, never retry.
 * - 429/5xx/network: bounded exponential backoff retry.
 */
export function attachPrivateChannelAuthRetry(
  channel: Channel,
  channelName: string,
  options: AuthRetryOptions = {}
): () => void {
  let disposed = false;
  let refreshAttempted = false;
  let transientRetries = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let activeChannel: Channel = channel;

  const clearTimer = () => {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const resubscribe = () => {
    if (disposed || !pusherClientInstance) return;
    const channelWithSubscribe = activeChannel as Channel & {
      subscribed?: boolean;
      subscribe?: () => void;
    };
    if (channelWithSubscribe.subscribed) {
      options.onStatusChange?.(true);
      return;
    }
    if (pusherClientInstance.connection.state !== "connected") {
      return;
    }
    try {
      // Re-run auth in place so ref counts and sibling listeners on shared channels stay intact
      if (typeof channelWithSubscribe.subscribe === "function") {
        channelWithSubscribe.subscribe();
        return;
      }
      activeChannel.unbind("pusher:subscription_error", handleError);
      activeChannel.unbind("pusher:subscription_succeeded", handleSucceeded);
      pusherClientInstance.unsubscribe(channelName);
      const nextChannel = pusherClientInstance.subscribe(channelName);
      activeChannel = nextChannel;
      nextChannel.bind("pusher:subscription_succeeded", handleSucceeded);
      nextChannel.bind("pusher:subscription_error", handleError);
      options.onResubscribe?.(nextChannel);
    } catch {
      options.onStatusChange?.(false);
    }
  };

  const handleSucceeded = () => {
    if (disposed) return;
    transientRetries = 0;
    refreshAttempted = false;
    clearTimer();
    options.onStatusChange?.(true);
  };

  const handleError = (err: { status?: number } | number | undefined) => {
    if (disposed) return;
    options.onStatusChange?.(false);

    const status = typeof err === "number" ? err : err?.status;

    if (status === 403) {
      return;
    }

    if (status === 401) {
      if (refreshAttempted) return;
      refreshAttempted = true;
      void refreshSessionOnce().then((refreshed) => {
        if (disposed || !refreshed) return;
        clearTimer();
        retryTimer = setTimeout(resubscribe, 400);
      });
      return;
    }

    if (
      status === undefined ||
      status === 0 ||
      status === 429 ||
      status === 500 ||
      status === 503 ||
      status === 504
    ) {
      if (transientRetries >= TRANSIENT_BACKOFF_MS.length) return;
      const delay = TRANSIENT_BACKOFF_MS[transientRetries];
      transientRetries += 1;
      clearTimer();
      retryTimer = setTimeout(resubscribe, delay);
    }
  };

  activeChannel.bind("pusher:subscription_succeeded", handleSucceeded);
  activeChannel.bind("pusher:subscription_error", handleError);

  if (Boolean((activeChannel as Channel & { subscribed?: boolean }).subscribed)) {
    options.onStatusChange?.(true);
  }

  return () => {
    disposed = true;
    clearTimer();
    activeChannel.unbind("pusher:subscription_succeeded", handleSucceeded);
    activeChannel.unbind("pusher:subscription_error", handleError);
  };
}
