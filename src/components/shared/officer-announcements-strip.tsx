"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  getOfficerBroadcastsForRecipient,
  markOfficerBroadcastsRead,
  type OfficerBroadcastItem,
} from "@/actions/governance";
import { ModalPortal } from "@/components/shared/modal-portal";
import { useToast } from "@/components/shared/toast-provider";

export function countUnreadAnnouncements(items: OfficerBroadcastItem[]): number {
  return items.filter((item) => !item.isRead).length;
}

interface OfficerAnnouncementsStripProps {
  initialBroadcasts?: OfficerBroadcastItem[];
  compact?: boolean;
  className?: string;
}

export function OfficerAnnouncementsStrip({
  initialBroadcasts,
  compact = false,
  className = "",
}: OfficerAnnouncementsStripProps) {
  const [broadcasts, setBroadcasts] = useState<OfficerBroadcastItem[]>(
    initialBroadcasts ?? []
  );
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (initialBroadcasts !== undefined) {
      setBroadcasts(initialBroadcasts);
      return;
    }
    let isMounted = true;
    getOfficerBroadcastsForRecipient()
      .then((res) => {
        if (isMounted && res.success) {
          setBroadcasts(res.broadcasts);
        }
      })
      .catch(() => {
        // Non-fatal in-app announcement load
      });
    return () => {
      isMounted = false;
    };
  }, [initialBroadcasts]);

  if (broadcasts.length === 0) {
    return null;
  }

  const unreadCount = countUnreadAnnouncements(broadcasts);
  const visibleItems = expanded ? broadcasts : broadcasts.slice(0, compact ? 2 : 1);

  return (
    <section className={className}>
      <div className="alma-enter bg-[#FAF4EC] rounded-2xl border border-[#E6DDD0] p-4 sm:p-5 space-y-3 shadow-[0_1px_2px_rgba(34,20,43,0.04)]">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-white border border-[#E6DDD0] text-primary-600 flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-semibold font-serif text-deep flex items-center gap-2">
                <span>Official Alumni Office Announcements</span>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-primary-600 text-white tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </h3>
            </div>
          </div>

          {broadcasts.length > (compact ? 2 : 1) && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="text-xs font-semibold text-primary-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>
                {expanded ? "Show fewer" : `View all (${broadcasts.length})`}
              </span>
              {expanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {visibleItems.map((b) => (
            <div
              key={b.id}
              className="bg-white rounded-xl border border-[#E6DDD0] px-4 py-3 space-y-1"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-deep">
                    {b.title}
                  </span>
                  {b.priority === "important" && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-50 text-rose-800 border border-rose-200">
                      Important
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-muted inline-flex items-center gap-1 tabular-nums">
                  <ShieldCheck className="w-3 h-3 text-primary-600" />
                  <span>
                    {b.authorName} &bull;{" "}
                    {new Date(b.createdAt).toLocaleDateString()}
                  </span>
                </span>
              </div>
              <p className="text-xs text-body whitespace-pre-wrap leading-relaxed">
                {b.content}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

interface OfficerAnnouncementsPanelProps {
  initialBroadcasts?: OfficerBroadcastItem[];
  compact?: boolean;
  onBroadcastsChange?: (items: OfficerBroadcastItem[]) => void;
}

export function OfficerAnnouncementsPanel({
  initialBroadcasts,
  compact = false,
  onBroadcastsChange,
}: OfficerAnnouncementsPanelProps) {
  const [broadcasts, setBroadcasts] = useState<OfficerBroadcastItem[]>(
    initialBroadcasts ?? []
  );
  const [isLoading, setIsLoading] = useState(initialBroadcasts === undefined);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const autoMarkedIdsRef = useRef<Set<string>>(new Set());
  const latestBroadcastsRef = useRef<OfficerBroadcastItem[]>(broadcasts);
  const isMountedRef = useRef(true);

  useEffect(() => {
    latestBroadcastsRef.current = broadcasts;
  }, [broadcasts]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      const res = await getOfficerBroadcastsForRecipient();
      if (res.success) {
        setBroadcasts(res.broadcasts);
        onBroadcastsChange?.(res.broadcasts);
      }
    } catch {
      // Non-fatal announcement refresh
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (initialBroadcasts !== undefined) {
      setBroadcasts(initialBroadcasts);
      setIsLoading(false);
      return;
    }
    let isMounted = true;
    setIsLoading(true);
    getOfficerBroadcastsForRecipient()
      .then((res) => {
        if (isMounted && res.success) {
          setBroadcasts(res.broadcasts);
          onBroadcastsChange?.(res.broadcasts);
        }
      })
      .catch(() => {
        // Non-fatal announcement load
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [initialBroadcasts, onBroadcastsChange]);

  // Automatically mark unread announcements as read once the recipient opens
  // the dedicated Office Announcements tab or modal so unread badges clear.
  useEffect(() => {
    if (isLoading) return;
    const unreadIds = broadcasts
      .filter((b) => !b.isRead && !autoMarkedIdsRef.current.has(b.id))
      .map((b) => b.id);

    if (unreadIds.length === 0) return;
    for (const id of unreadIds) {
      autoMarkedIdsRef.current.add(id);
    }

    markOfficerBroadcastsRead(unreadIds)
      .then((res) => {
        if (!res.success) {
          for (const id of unreadIds) {
            autoMarkedIdsRef.current.delete(id);
          }
          return;
        }
        if (!isMountedRef.current) return;
        const readSet = new Set(unreadIds);
        const updated = latestBroadcastsRef.current.map((item) =>
          readSet.has(item.id) ? { ...item, isRead: true } : item
        );
        setBroadcasts(updated);
        onBroadcastsChange?.(updated);
      })
      .catch(() => {
        for (const id of unreadIds) {
          autoMarkedIdsRef.current.delete(id);
        }
      });
  }, [broadcasts, isLoading, onBroadcastsChange]);

  return (
    <div
      className={
        compact
          ? "space-y-4"
          : "flex-1 flex flex-col bg-[#FAF6F0] overflow-hidden h-full"
      }
    >
      {/* Dedicated Header */}
      <div
        className={
          compact
            ? "flex items-center justify-between gap-3 flex-wrap"
            : "px-5 py-3.5 border-b border-[#E6DDD0] bg-white flex items-center justify-between gap-4"
        }
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-medium font-serif text-deep truncate">
              Alumni Office announcements
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#FAF4EC] text-primary-700 border border-[#E6DDD0] shrink-0">
              Official stream
            </span>
          </div>
          <p className="text-xs text-muted truncate mt-0.5">
            Institutional updates published directly by the Alumni Relations Office.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="min-h-[34px] px-3.5 py-1.5 rounded-full bg-white hover:bg-[#FAF4EC] border border-[#E6DDD0] text-xs font-medium text-deep inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-muted ${isRefreshing ? "animate-spin" : ""}`}
          />
          <span>Refresh</span>
        </button>
      </div>

      {/* Announcements List */}
      <div
        className={
          compact
            ? ""
            : "alma-scroll flex-1 overflow-y-auto p-5 sm:p-6"
        }
      >
        {isLoading ? (
          <div className="bg-white rounded-2xl border border-[#E6DDD0] py-14 flex flex-col items-center justify-center text-muted gap-2.5">
            <Loader2 className="w-5 h-5 animate-spin text-primary-600" />
            <span className="text-xs">Loading announcements...</span>
          </div>
        ) : broadcasts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E6DDD0] py-12 px-6 text-center space-y-1.5">
            <p className="font-serif text-base font-medium text-deep">
              No announcements right now
            </p>
            <p className="text-xs text-muted max-w-sm mx-auto leading-relaxed">
              Institutional updates from the Alumni Relations Office will appear here.
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-[#E6DDD0] divide-y divide-[#EFE7DA] overflow-hidden">
            {broadcasts.map((b) => (
              <article
                key={b.id}
                className={`p-5 space-y-2 ${
                  b.priority === "important" ? "bg-[#FAF4EC]/55" : "bg-white"
                }`}
              >
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-serif text-base font-medium text-deep">
                      {b.title}
                    </h4>
                    {b.priority === "important" && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#FAF4EC] text-primary-700 border border-[#E6DDD0]">
                        Important
                      </span>
                    )}
                  </div>
                  <time className="text-xs text-muted tabular-nums">
                    {b.authorName} &middot;{" "}
                    {new Date(b.createdAt).toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </time>
                </div>
                <p className="text-xs sm:text-sm text-body whitespace-pre-wrap leading-relaxed">
                  {b.content}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface OfficerAnnouncementsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialBroadcasts?: OfficerBroadcastItem[];
  onBroadcastsChange?: (items: OfficerBroadcastItem[]) => void;
}

export function OfficerAnnouncementsModal({
  isOpen,
  onClose,
  initialBroadcasts,
  onBroadcastsChange,
}: OfficerAnnouncementsModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "unset";
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
        <div
          className="alma-backdrop-fade fixed inset-0 bg-deep/35 backdrop-blur-md cursor-pointer"
          onClick={onClose}
          aria-hidden="true"
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Alumni Office Announcements"
          className="alma-pop-in relative z-10 w-full max-w-2xl bg-[#FAF6F0] rounded-2xl border border-[#E6DDD0] shadow-[0_28px_80px_-20px_rgba(34,20,43,0.28)] overflow-hidden flex flex-col max-h-[88vh]"
        >
          <div className="px-6 py-3.5 bg-white border-b border-[#E6DDD0] flex items-center justify-between">
            <span className="text-xs font-medium text-muted">
              Institutional Notices
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full text-muted hover:text-deep hover:bg-[#FAF6F0] transition-colors cursor-pointer"
              aria-label="Close announcements modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="alma-scroll p-5 sm:p-6 overflow-y-auto">
            <OfficerAnnouncementsPanel
              compact
              initialBroadcasts={initialBroadcasts}
              onBroadcastsChange={onBroadcastsChange}
            />
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}

// Tracks "Remind me later" snoozes for the current browser page load only,
// so reloading or visiting the website again re-displays unread announcements.
const snoozedAnnouncementKeys = new Set<string>();
// Guards against stale Router Cache payloads within the active SPA session after "Mark as read".
const markedReadAnnouncementKeys = new Set<string>();

function filterVisibleUnreadAnnouncements(
  recipientId: string,
  items: OfficerBroadcastItem[]
): OfficerBroadcastItem[] {
  return items.filter(
    (item) =>
      !item.isRead &&
      !snoozedAnnouncementKeys.has(`${recipientId}:${item.id}`) &&
      !markedReadAnnouncementKeys.has(`${recipientId}:${item.id}`)
  );
}

interface OfficerAnnouncementPopupProps {
  recipientId: string;
  initialUnreadBroadcasts: OfficerBroadcastItem[];
}

export function OfficerAnnouncementPopup({
  recipientId,
  initialUnreadBroadcasts,
}: OfficerAnnouncementPopupProps) {
  const { showToast } = useToast();
  const [unreadItems, setUnreadItems] = useState<OfficerBroadcastItem[]>(() =>
    filterVisibleUnreadAnnouncements(recipientId, initialUnreadBroadcasts)
  );
  const [isMarkingRead, setIsMarkingRead] = useState(false);

  useEffect(() => {
    setUnreadItems(
      filterVisibleUnreadAnnouncements(recipientId, initialUnreadBroadcasts)
    );
  }, [initialUnreadBroadcasts, recipientId]);

  useEffect(() => {
    if (unreadItems.length === 0) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [unreadItems.length]);

  if (unreadItems.length === 0) {
    return null;
  }

  const handleRemindLater = () => {
    if (isMarkingRead) return;
    for (const item of unreadItems) {
      snoozedAnnouncementKeys.add(`${recipientId}:${item.id}`);
    }
    setUnreadItems([]);
  };

  const handleMarkAsRead = async () => {
    if (isMarkingRead) return;
    setIsMarkingRead(true);
    const ids = unreadItems.map((item) => item.id);

    try {
      const res = await markOfficerBroadcastsRead(ids);
      if (res.success) {
        for (const id of ids) {
          markedReadAnnouncementKeys.add(`${recipientId}:${id}`);
        }
        setUnreadItems([]);
        showToast({ variant: "success", message: "Announcement marked as read." });
      } else {
        showToast({
          variant: "error",
          message: res.error || "Unable to mark announcement as read.",
        });
      }
    } catch {
      showToast({
        variant: "error",
        message: "Network error saving announcement read status.",
      });
    } finally {
      setIsMarkingRead(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dashboard-announcement-title"
    >
      <div
        className="fixed inset-0 bg-stone-950/60 backdrop-blur-xs"
        onClick={handleRemindLater}
        aria-hidden="true"
      />
      <div className="alma-pop-in relative z-10 w-full max-w-xl bg-white rounded-2xl border border-[#E6DDD0] shadow-2xl overflow-hidden flex flex-col max-h-[86vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#FAF4EC] border-b border-[#E6DDD0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-white border border-[#E6DDD0] text-primary-600 flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="dashboard-announcement-title"
                  className="text-base font-semibold font-serif text-deep"
                >
                  {unreadItems.length === 1
                    ? "New Announcement from Alumni Office"
                    : `${unreadItems.length} New Announcements from Alumni Office`}
                </h2>
              </div>
              <p className="text-[11px] text-muted">
                Please review this official update from your institution.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRemindLater}
            disabled={isMarkingRead}
            className="p-1.5 rounded-xl text-muted hover:text-deep hover:bg-white cursor-pointer shrink-0"
            aria-label="Remind me later"
            title="Remind me later"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Announcements Body */}
        <div className="alma-scroll p-5 sm:p-6 overflow-y-auto space-y-3 bg-[#FAF6F0]/70">
          {unreadItems.map((b) => (
            <article
              key={b.id}
              className={`bg-white rounded-xl border p-4 sm:p-5 space-y-2 ${
                b.priority === "important"
                  ? "border-rose-200 bg-rose-50/20"
                  : "border-[#E6DDD0]"
              }`}
            >
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm font-semibold font-serif text-deep">
                    {b.title}
                  </h3>
                  {b.priority === "important" && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-50 text-rose-800 border border-rose-200">
                      Important
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-muted inline-flex items-center gap-1 tabular-nums">
                  <ShieldCheck className="w-3.5 h-3.5 text-primary-600" />
                  <span>
                    {b.authorName} &bull;{" "}
                    {new Date(b.createdAt).toLocaleDateString()}
                  </span>
                </span>
              </div>
              <p className="text-xs sm:text-sm text-body whitespace-pre-wrap leading-relaxed">
                {b.content}
              </p>
            </article>
          ))}
        </div>

        {/* Action Footer: Remind me later + Mark as read */}
        <div className="px-6 py-4 bg-white border-t border-[#E6DDD0] flex items-center justify-end gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handleRemindLater}
            disabled={isMarkingRead}
            className="px-4 py-2 rounded-xl border border-[#E6DDD0] bg-[#FAF6F0] hover:bg-[#FAF4EC] text-xs font-semibold text-deep inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5 text-muted" />
            <span>Remind me later</span>
          </button>

          <button
            type="button"
            onClick={handleMarkAsRead}
            disabled={isMarkingRead}
            className="px-4 py-2 rounded-xl bg-deep hover:bg-plum text-parchment text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
          >
            {isMarkingRead ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Mark as read</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
