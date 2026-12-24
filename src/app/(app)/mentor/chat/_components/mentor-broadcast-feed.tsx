"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import {
  Volume2,
  BarChart2,
  Send,
  Loader2,
  Trash2,
  AlertCircle,
  Megaphone,
} from "lucide-react";
import {
  fetchBroadcastsAction,
  createBroadcastAction,
  deleteBroadcastAction,
  BroadcastItem,
  PollItem,
} from "@/actions/broadcast";
import {
  acquirePusherChannel,
  attachPrivateChannelAuthRetry,
  bindPusherConnectionState,
  releasePusherChannel,
} from "@/lib/pusher-client";
import { CreatePollModal } from "@/components/shared/create-poll-modal";
import { BroadcastPollCard } from "@/components/shared/broadcast-poll-card";
import { areBroadcastListsEqual } from "@/lib/utils/realtime-sync";
import { useToast } from "@/components/shared/toast-provider";

export interface MentorBroadcastFeedProps {
  mentorId: string;
  activeMenteesCount: number;
}

export function MentorBroadcastFeed({ mentorId, activeMenteesCount }: MentorBroadcastFeedProps) {
  const { showToast } = useToast();
  const [broadcasts, setBroadcasts] = useState<BroadcastItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [announcementText, setAnnouncementText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [showPollModal, setShowPollModal] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [channelSubscribed, setChannelSubscribed] = useState(false);
  const isLive = socketConnected && channelSubscribed;

  const feedBottomRef = useRef<HTMLDivElement | null>(null);

  // Initial load
  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    fetchBroadcastsAction(mentorId)
      .then((res) => {
        if (isMounted && res.success && res.broadcasts) {
          setBroadcasts(res.broadcasts);
        }
      })
      .catch((err) => console.error("Error fetching broadcasts:", err))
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

  // Real-time private Pusher WebSockets subscription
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

  // Visibility-aware periodic polling fallback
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

  const handleClosePollModal = useCallback(() => {
    setShowPollModal(false);
  }, []);

  const handlePollCreated = useCallback((newBroadcast: BroadcastItem) => {
    setBroadcasts((prev) => [newBroadcast, ...prev.filter((b) => b.id !== newBroadcast.id)]);
  }, []);

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = announcementText.trim();
    if (!trimmed || isSending) return;

    setIsSending(true);

    try {
      const res = await createBroadcastAction({ content: trimmed });
      if (!res.success || !res.broadcast) {
        showToast({ variant: "error", message: res.error || "Failed to publish announcement." });
      } else {
        setAnnouncementText("");
        setBroadcasts((prev) => [res.broadcast!, ...prev.filter((b) => b.id !== res.broadcast!.id)]);
        showToast({ variant: "success", message: "Announcement published to mentees." });
      }
    } catch {
      showToast({ variant: "error", message: "Network error while publishing announcement." });
    } finally {
      setIsSending(false);
    }
  };

  const handleDeleteBroadcast = async (broadcastId: string) => {
    if (!window.confirm("Are you sure you want to delete this broadcast?")) return;
    try {
      const res = await deleteBroadcastAction(broadcastId);
      if (res.success) {
        setBroadcasts((prev) => prev.filter((b) => b.id !== broadcastId));
        showToast({ variant: "success", message: "Broadcast removed." });
      } else {
        showToast({ variant: "error", message: res.error || "Failed to delete broadcast." });
      }
    } catch {
      showToast({ variant: "error", message: "Network error deleting broadcast." });
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden h-full">
      {/* Broadcast Header */}
      <div className="p-4 sm:p-5 border-b border-[#E6DDD0] bg-white flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#FAF4EC] border border-[#E6DDD0] text-primary-600 flex items-center justify-center shrink-0">
            <Volume2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold font-serif text-deep truncate">
                All Mentees Broadcast Channel
              </h2>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#FAF4EC] text-deep border border-[#E6DDD0] shrink-0">
                1-Way Announcements
              </span>
            </div>
            <p className="text-xs text-muted truncate mt-0.5">
              Messages and polls published here reach all your {activeMenteesCount} active {activeMenteesCount === 1 ? "mentee" : "mentees"} simultaneously.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowPollModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FAF4EC] hover:bg-[#F3E9DA] text-deep border border-[#E6DDD0] text-xs font-semibold transition-colors cursor-pointer"
          >
            <BarChart2 className="w-4 h-4 text-primary-600" />
            <span>Create Poll</span>
          </button>
        </div>
      </div>

      {/* Broadcast Feed Timeline */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-[#FAF6F0]/70">
        {activeMenteesCount === 0 && (
          <div className="p-4 rounded-xl bg-[#FAF4EC] border border-[#E6DDD0] text-deep text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-primary-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">You currently have 0 active mentees</p>
              <p className="text-body mt-0.5">
                When students are accepted into your mentorship, they will automatically gain access to this broadcast stream.
              </p>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="h-64 flex flex-col items-center justify-center text-muted gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-primary-600" />
            <span className="text-xs">Loading broadcasts &amp; active polls...</span>
          </div>
        ) : broadcasts.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-center p-6 bg-white rounded-2xl border border-[#E6DDD0] space-y-3">
            <div className="w-12 h-12 rounded-xl bg-[#FAF4EC] border border-[#E6DDD0] text-primary-600 flex items-center justify-center">
              <Megaphone className="w-6 h-6" />
            </div>
            <div className="max-w-sm space-y-1">
              <h3 className="text-base font-semibold font-serif text-deep">No broadcasts published yet</h3>
              <p className="text-xs text-body leading-relaxed">
                Use the input below to share updates, workshop resources, or create an interactive poll for your mentees.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPollModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <BarChart2 className="w-4 h-4" />
              <span>Launch First Poll</span>
            </button>
          </div>
        ) : (
          broadcasts.map((b) => {
            const kindLabel = b.poll ? "Cohort poll" : "Announcement";
            return (
              <article
                key={b.id}
                className="alma-step-enter bg-white rounded-2xl border border-[#E6DDD0] shadow-[0_2px_10px_-6px_rgba(34,20,43,0.07)] hover:border-deep/25 transition-colors overflow-hidden"
              >
                {/* Warm Editorial Header Band */}
                <div className="px-5 py-3 bg-[#FCF9F4] border-b border-[#EFE7DA] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-[#EFE7DA] border border-[#E6DDD0] overflow-hidden shrink-0 flex items-center justify-center text-xs font-serif font-medium text-deep">
                      {b.mentorAvatarUrl ? (
                        <Image
                          src={b.mentorAvatarUrl}
                          alt={b.mentorName}
                          width={32}
                          height={32}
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
                      <span className="px-2 py-0.5 rounded-full bg-[#FAF4EC] border border-[#E6DDD0] text-[11px] font-medium text-primary-700 shrink-0">
                        {kindLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <time className="text-xs text-muted tabular-nums">
                      {new Date(b.createdAt).toLocaleString("en-US", {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </time>

                    {!b.poll && (
                      <button
                        type="button"
                        onClick={() => handleDeleteBroadcast(b.id)}
                        className="p-1.5 rounded-full border border-transparent hover:border-rose-200 hover:bg-rose-50 text-muted hover:text-rose-600 transition-colors cursor-pointer"
                        title="Delete announcement"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="px-5 py-4 space-y-3.5">
                  {/* Text Announcement */}
                  {b.content && (
                    <p className="text-sm text-deep/90 whitespace-pre-wrap leading-[1.65]">
                      {b.content}
                    </p>
                  )}

                  {/* Embedded Poll Card */}
                  {b.poll && (
                    <BroadcastPollCard
                      broadcastId={b.id}
                      poll={b.poll}
                      isMentor={true}
                      onPollUpdated={(updatedPoll) => {
                        setBroadcasts((prev) =>
                          prev.map((item) => (item.id === b.id ? { ...item, poll: updatedPoll } : item))
                        );
                      }}
                      onBroadcastDeleted={(deletedId) => {
                        setBroadcasts((prev) => prev.filter((item) => item.id !== deletedId));
                      }}
                    />
                  )}
                </div>
              </article>
            );
          })
        )}
        <div ref={feedBottomRef} />
      </div>

      {/* Composer Input Bar */}
      <form onSubmit={handleSendAnnouncement} className="p-3.5 sm:p-4 bg-white border-t border-[#E6DDD0] space-y-2">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={announcementText}
            onChange={(e) => setAnnouncementText(e.target.value)}
            disabled={isSending}
            placeholder="Broadcast an announcement to all active mentees..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-[#FAF6F0] border border-[#E6DDD0] text-xs sm:text-sm text-deep placeholder:text-muted focus:outline-none focus:border-primary-600 transition-colors disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => setShowPollModal(true)}
            disabled={isSending}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#E6DDD0] bg-[#FAF6F0] hover:bg-[#FAF4EC] text-deep text-xs font-semibold transition-colors shrink-0 cursor-pointer"
            title="Create and attach a poll"
          >
            <BarChart2 className="w-4 h-4 text-primary-600" />
            <span className="hidden sm:inline">Poll</span>
          </button>
          <button
            type="submit"
            disabled={isSending || !announcementText.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0 cursor-pointer"
          >
            {isSending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Broadcast</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Create Poll Modal */}
      {showPollModal && (
        <CreatePollModal
          isOpen={showPollModal}
          onClose={handleClosePollModal}
          onSuccess={handlePollCreated}
        />
      )}
    </div>
  );
}
