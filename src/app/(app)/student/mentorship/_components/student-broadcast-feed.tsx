"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { Lock, Loader2 } from "lucide-react";
import {
  fetchBroadcastsAction,
  BroadcastItem,
  PollItem,
} from "@/actions/broadcast";
import {
  acquirePusherChannel,
  attachPrivateChannelAuthRetry,
  bindPusherConnectionState,
  releasePusherChannel,
} from "@/lib/pusher-client";
import { BroadcastPollCard } from "@/components/shared/broadcast-poll-card";
import { areBroadcastListsEqual } from "@/lib/utils/realtime-sync";

export interface StudentBroadcastFeedProps {
  mentorId: string;
  mentorName: string;
}

export function StudentBroadcastFeed({ mentorId, mentorName }: StudentBroadcastFeedProps) {
  const [broadcasts, setBroadcasts] = useState<BroadcastItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);
  const [channelSubscribed, setChannelSubscribed] = useState(false);
  const isLive = socketConnected && channelSubscribed;

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    fetchBroadcastsAction(mentorId)
      .then((res) => {
        if (isMounted && res.success && res.broadcasts) {
          setBroadcasts(res.broadcasts);
        }
      })
      .catch((err) => console.error("Error loading broadcasts:", err))
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [mentorId]);

  useEffect(() => {
    return bindPusherConnectionState((state) => {
      setSocketConnected(state === "connected");
    });
  }, []);

  useEffect(() => {
    const channelName = `private-mentor-broadcast-${mentorId}`;
    const acquired = acquirePusherChannel(channelName);
    if (!acquired) {
      setChannelSubscribed(false);
      return;
    }

    let activeChannel = acquired.channel;

    const handleNewBroadcast = (incoming: BroadcastItem) => {
      setBroadcasts((prev) => {
        if (prev.some((b) => b.id === incoming.id)) return prev;
        return [incoming, ...prev];
      });
    };

    const handlePollUpdated = (payload: { broadcastId: string; poll: PollItem }) => {
      setBroadcasts((prev) =>
        prev.map((b) => (b.id === payload.broadcastId ? { ...b, poll: payload.poll } : b))
      );
    };

    const handlePollClosed = (payload: { broadcastId: string }) => {
      setBroadcasts((prev) =>
        prev.map((b) =>
          b.id === payload.broadcastId && b.poll ? { ...b, poll: { ...b.poll, isClosed: true } } : b
        )
      );
    };

    const handleBroadcastDeleted = (payload: { broadcastId: string }) => {
      setBroadcasts((prev) => prev.filter((b) => b.id !== payload.broadcastId));
    };

    const bindHandlers = (ch: typeof activeChannel) => {
      ch.bind("new-broadcast", handleNewBroadcast);
      ch.bind("poll-updated", handlePollUpdated);
      ch.bind("poll-closed", handlePollClosed);
      ch.bind("broadcast-deleted", handleBroadcastDeleted);
    };

    const unbindHandlers = (ch: typeof activeChannel) => {
      ch.unbind("new-broadcast", handleNewBroadcast);
      ch.unbind("poll-updated", handlePollUpdated);
      ch.unbind("poll-closed", handlePollClosed);
      ch.unbind("broadcast-deleted", handleBroadcastDeleted);
    };

    bindHandlers(activeChannel);
    const cleanupRetry = attachPrivateChannelAuthRetry(activeChannel, channelName, {
      onStatusChange: (subscribed) => setChannelSubscribed(subscribed),
      onResubscribe: (nextChannel) => {
        unbindHandlers(activeChannel);
        activeChannel = nextChannel;
        bindHandlers(activeChannel);
      },
    });

    return () => {
      cleanupRetry();
      unbindHandlers(activeChannel);
      releasePusherChannel(channelName);
      setChannelSubscribed(false);
    };
  }, [mentorId]);

  useEffect(() => {
    let isMounted = true;
    const pollInterval = isLive ? 25000 : 10000;

    const runSync = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      fetchBroadcastsAction(mentorId)
        .then((res) => {
          if (isMounted && res.success && res.broadcasts) {
            const incoming = res.broadcasts;
            setBroadcasts((prev) => (areBroadcastListsEqual(prev, incoming) ? prev : incoming));
          }
        })
        .catch(() => {});
    };

    const interval = setInterval(runSync, pollInterval);
    const handleVisibility = () => {
      if (!document.hidden) runSync();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      isMounted = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [mentorId, isLive]);

  return (
    <div className="alma-step-enter space-y-4">
      {/* Clean Editorial Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-0.5">
        <div>
          <h3 className="font-serif text-xl font-medium text-deep leading-tight">
            Announcements &amp; polls
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Cohort updates and interactive polls shared by {mentorName}.
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 text-[11px] text-muted self-start sm:self-end">
          <Lock className="w-3 h-3 text-muted" />
          <span>Read-only channel &middot; Vote directly in polls</span>
        </div>
      </div>

      {/* Individual Crafted Announcement Cards */}
      {isLoading ? (
        <div className="bg-white rounded-2xl border border-[#E6DDD0] py-16 flex flex-col items-center justify-center text-muted gap-2.5">
          <Loader2 className="w-5 h-5 animate-spin text-primary-600" />
          <span className="text-xs">Loading announcements &amp; polls...</span>
        </div>
      ) : broadcasts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E6DDD0] py-16 px-6 text-center space-y-1.5">
          <p className="font-serif text-lg font-medium text-deep">
            No announcements published yet
          </p>
          <p className="text-xs text-muted max-w-sm mx-auto leading-relaxed">
            When {mentorName} shares cohort updates or opens a poll, each announcement card will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {broadcasts.map((b) => {
            const kindLabel = b.poll ? "Cohort poll" : "Announcement";
            return (
              <article
                key={b.id}
                className="alma-step-enter bg-white rounded-2xl border border-[#E6DDD0] shadow-[0_2px_10px_-6px_rgba(34,20,43,0.07)] hover:border-deep/25 transition-colors overflow-hidden"
              >
                {/* Warm Editorial Header Band */}
                <div className="px-5 sm:px-6 py-3.5 bg-[#FCF9F4] border-b border-[#EFE7DA] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-[#EFE7DA] border border-[#E6DDD0] overflow-hidden shrink-0 flex items-center justify-center font-serif text-xs font-medium text-deep">
                      {b.mentorAvatarUrl ? (
                        <Image
                          src={b.mentorAvatarUrl}
                          alt={b.mentorName}
                          width={36}
                          height={36}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        b.mentorName.slice(0, 2).toUpperCase()
                      )}
                    </div>

                    <div className="min-w-0 flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-deep truncate">
                        {b.mentorName}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FAF4EC] border border-[#E6DDD0] text-[11px] font-medium text-primary-700 shrink-0">
                        {kindLabel}
                      </span>
                    </div>
                  </div>

                  <time className="text-xs text-muted tabular-nums shrink-0">
                    {new Date(b.createdAt).toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </time>
                </div>

                {/* Full-Width Readable Dispatch Body */}
                <div className="px-5 sm:px-6 py-4 sm:py-5 space-y-4">
                  {b.content && (
                    <p className="text-sm sm:text-[15px] text-deep/90 whitespace-pre-wrap leading-[1.68]">
                      {b.content}
                    </p>
                  )}

                  {b.poll && (
                    <BroadcastPollCard
                      broadcastId={b.id}
                      poll={b.poll}
                      isMentor={false}
                      onPollUpdated={(updatedPoll) => {
                        setBroadcasts((prev) =>
                          prev.map((item) =>
                            item.id === b.id ? { ...item, poll: updatedPoll } : item
                          )
                        );
                      }}
                    />
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
