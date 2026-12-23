"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Check, ChevronDown, Megaphone, RefreshCw, X } from "lucide-react";
import {
  getNavNotificationsAction,
  type NavNotificationItem,
} from "@/actions/notifications";
import { markOfficerBroadcastsRead } from "@/actions/governance";

interface NavNotificationsProps {
  role: "mentor" | "student";
}

function formatShortTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  const diffHours = Math.floor((Date.now() - parsed.getTime()) / (1000 * 60 * 60));
  if (diffHours < 1) return "Just now";
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const KIND_LABEL: Record<NavNotificationItem["kind"], string> = {
  request: "Request",
  session: "Session",
  task: "Task",
  referral: "Referral",
  announcement: "Office notice",
};

export function NavNotifications({ role }: NavNotificationsProps) {
  const storageKey = `alma_seen_notifications_${role}`;
  const containerRef = useRef<HTMLDivElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [filterTab, setFilterTab] = useState<"all" | "announcements">("all");
  const [expandedNoticeId, setExpandedNoticeId] = useState<string | null>(null);
  const [items, setItems] = useState<NavNotificationItem[]>([]);
  const [seenIds, setSeenIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setSeenIds(parsed);
      }
    } catch {
      // Ignore storage read failures
    }
  }, [storageKey]);

  const loadNotifications = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await getNavNotificationsAction();
      if (res.success) {
        setItems(res.items);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const seenSet = useMemo(() => new Set(seenIds), [seenIds]);

  const isItemUnread = useCallback(
    (item: NavNotificationItem) => {
      if (!item.unread) return false;
      // Office announcements have authoritative DB read status; non-notices also track local seen
      if (item.kind === "announcement") return true;
      return !seenSet.has(item.id);
    },
    [seenSet]
  );

  const unreadCount = useMemo(
    () => items.filter((item) => isItemUnread(item)).length,
    [items, isItemUnread]
  );

  const announcementItems = useMemo(
    () => items.filter((item) => item.kind === "announcement"),
    [items]
  );
  const unreadAnnouncementsCount = useMemo(
    () => announcementItems.filter((item) => item.unread).length,
    [announcementItems]
  );

  const visibleItems = useMemo(
    () => (filterTab === "announcements" ? announcementItems : items),
    [filterTab, announcementItems, items]
  );

  const persistSeenIds = (nextIds: string[]) => {
    const trimmed = nextIds.slice(0, 60);
    setSeenIds(trimmed);
    try {
      localStorage.setItem(storageKey, JSON.stringify(trimmed));
    } catch {
      // Ignore storage quota errors
    }
  };

  const markBroadcastReadInDb = async (broadcastIds: string[]) => {
    const valid = broadcastIds.filter(Boolean);
    if (valid.length === 0) return;

    const idSet = new Set(valid);
    setItems((prev) =>
      prev.map((item) =>
        item.kind === "announcement" && item.broadcastId && idSet.has(item.broadcastId)
          ? { ...item, unread: false }
          : item
      )
    );
    await markOfficerBroadcastsRead(valid).catch(() => null);
  };

  const markAllRead = async () => {
    const allIds = Array.from(new Set([...items.map((i) => i.id), ...seenIds]));
    persistSeenIds(allIds);

    const unreadBroadcastIds = items
      .filter((i) => i.kind === "announcement" && i.unread && i.broadcastId)
      .map((i) => i.broadcastId as string);
    if (unreadBroadcastIds.length > 0) {
      await markBroadcastReadInDb(unreadBroadcastIds);
    }
  };

  const markOneRead = (id: string) => {
    if (!seenSet.has(id)) {
      persistSeenIds([id, ...seenIds]);
    }
    setIsOpen(false);
  };

  const handleToggleAnnouncement = (item: NavNotificationItem) => {
    const isOpening = expandedNoticeId !== item.id;
    setExpandedNoticeId(isOpening ? item.id : null);

    if (isOpening && item.unread && item.broadcastId) {
      void markBroadcastReadInDb([item.broadcastId]);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !isOpen;
          setIsOpen(next);
          if (next) void loadNotifications();
        }}
        aria-expanded={isOpen}
        aria-label="Open notifications and office announcements"
        className="relative min-h-[40px] min-w-[40px] px-2.5 rounded-full border border-[#E6DDD0] bg-white/85 hover:bg-white text-deep inline-flex items-center justify-center transition-all active:scale-95 cursor-pointer"
      >
        <Bell className="w-4 h-4 text-deep" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="alma-pop-in ml-1.5 px-1.5 py-0.5 rounded-full bg-primary-600 text-white text-[10px] font-semibold leading-none tabular-nums">
            {unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Notifications and office announcements"
          className="alma-pop-in absolute right-0 mt-2 w-[min(94vw,410px)] rounded-2xl border border-[#E6DDD0] bg-white shadow-[0_24px_60px_-16px_rgba(34,20,43,0.22)] overflow-hidden z-50"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-[#EFE7DA] bg-[#FCF9F4]/80 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-base font-medium text-deep leading-tight">
                Inbox &amp; Notices
              </h2>
              <p className="text-[11px] text-muted tabular-nums">
                {unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}
              </p>
            </div>

            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  className="text-xs font-medium text-primary-700 hover:text-deep px-2.5 py-1 rounded-full hover:bg-[#FAF4EC] transition-colors cursor-pointer"
                >
                  Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => void loadNotifications()}
                aria-label="Refresh notifications"
                className="p-1.5 rounded-full text-muted hover:text-deep hover:bg-[#FAF4EC] transition-colors cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`}
                />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close notifications"
                className="p-1.5 rounded-full text-muted hover:text-deep hover:bg-[#FAF4EC] transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Filter Strip: All vs Office Announcements */}
          <div className="px-4 py-2 border-b border-[#EFE7DA] bg-white flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterTab("all")}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                filterTab === "all"
                  ? "bg-deep text-parchment"
                  : "text-body hover:text-deep hover:bg-[#FAF6F0]"
              }`}
            >
              All ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab("announcements")}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                filterTab === "announcements"
                  ? "bg-deep text-parchment"
                  : "text-body hover:text-deep hover:bg-[#FAF6F0]"
              }`}
            >
              <span>Office announcements</span>
              {unreadAnnouncementsCount > 0 ? (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-semibold tabular-nums ${
                    filterTab === "announcements"
                      ? "bg-primary-600 text-white"
                      : "bg-[#FAF4EC] text-primary-700"
                  }`}
                >
                  {unreadAnnouncementsCount}
                </span>
              ) : (
                <span className="text-[11px] opacity-75 tabular-nums">
                  ({announcementItems.length})
                </span>
              )}
            </button>
          </div>

          {/* Notification & Announcement List */}
          <div className="alma-scroll max-h-[380px] overflow-y-auto divide-y divide-[#EFE7DA]">
            {visibleItems.length === 0 ? (
              <div className="px-5 py-9 text-center space-y-1.5">
                <p className="font-serif text-sm font-medium text-deep">
                  {filterTab === "announcements"
                    ? "No Alumni Office announcements yet"
                    : "No recent notifications"}
                </p>
                <p className="text-xs text-muted">
                  {filterTab === "announcements"
                    ? "Institutional updates from the Alumni Office will appear right here."
                    : "Session reminders, requests, and office announcements appear here."}
                </p>
              </div>
            ) : (
              visibleItems.map((item) => {
                const unread = isItemUnread(item);

                if (item.kind === "announcement") {
                  const isExpanded = expandedNoticeId === item.id;
                  const isImportant = item.priority === "important";

                  return (
                    <div
                      key={item.id}
                      className={`transition-colors ${
                        unread ? "bg-[#FAF4EC]/75" : "bg-white"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleAnnouncement(item)}
                        aria-expanded={isExpanded}
                        className="w-full text-left px-4 py-3 hover:bg-[#FAF6F0]/80 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Megaphone
                              className={`w-3 h-3 shrink-0 ${
                                unread ? "text-primary-700" : "text-muted"
                              }`}
                            />
                            <span
                              className={`text-[11px] font-medium ${
                                unread ? "text-primary-700" : "text-muted"
                              }`}
                            >
                              {isImportant ? "Important office notice" : "Office notice"}
                            </span>
                            {unread && (
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-primary-600 shrink-0"
                                aria-label="Unread"
                              />
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[11px] text-muted tabular-nums">
                              {formatShortTime(item.timestamp)}
                            </span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 text-muted transition-transform duration-150 ${
                                isExpanded ? "rotate-180" : ""
                              }`}
                            />
                          </div>
                        </div>

                        <p className="text-xs font-semibold text-deep leading-snug">
                          {item.title}
                        </p>
                        {!isExpanded && (
                          <p className="text-xs text-body mt-0.5 line-clamp-2 leading-relaxed">
                            {item.detail}
                          </p>
                        )}
                      </button>

                      {isExpanded && (
                        <div className="alma-step-enter px-4 pb-3.5 pt-0.5 space-y-2.5">
                          <div className="p-3 rounded-xl bg-white border border-[#E6DDD0] text-xs text-body leading-relaxed whitespace-pre-wrap">
                            {item.fullContent || item.detail}
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                            <span>
                              From{" "}
                              <strong className="font-medium text-deep">
                                {item.authorName || "Alumni Office"}
                              </strong>
                            </span>
                            <span className="inline-flex items-center gap-1 text-primary-700 font-medium">
                              <Check className="w-3 h-3" />
                              Read
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => markOneRead(item.id)}
                    className={`block px-4 py-3 transition-colors hover:bg-[#FAF6F0]/80 ${
                      unread ? "bg-[#FAF4EC]/55" : "bg-white"
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2 mb-0.5">
                      <span
                        className={`text-[11px] font-medium ${
                          unread ? "text-primary-700" : "text-muted"
                        }`}
                      >
                        {KIND_LABEL[item.kind]}
                      </span>
                      <span className="text-[11px] text-muted tabular-nums">
                        {formatShortTime(item.timestamp)}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-deep leading-snug">
                      {item.title}
                    </p>
                    <p className="text-xs text-body mt-0.5 line-clamp-1">
                      {item.detail}
                    </p>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
