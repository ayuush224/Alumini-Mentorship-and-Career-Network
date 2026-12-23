"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  FileText,
  CheckCircle2,
  Circle,
  Compass,
  ArrowRight,
  Video,
  Download,
  ExternalLink,
  X,
  Copy,
  Check,
  Star,
  Loader2,
  AlertCircle,
  MessageSquareWarning,
} from "lucide-react";
import { StudentBroadcastFeed } from "./student-broadcast-feed";
import { FormalGrievanceModal } from "@/components/shared/formal-grievance-panel";
import { ModalPortal } from "@/components/shared/modal-portal";
import { useToast } from "@/components/shared/toast-provider";
import type { OfficerBroadcastItem } from "@/actions/governance";
import {
  getFileTypeInfo,
  getAttachmentDownloadUrl,
  getAttachmentViewUrl,
  formatAttachmentBytes,
} from "@/lib/chat-attachments";
import { TerminateMentorshipModal } from "@/components/shared/terminate-mentorship-modal";
import { useChatDrawer } from "@/components/shared/chat-drawer";
import { isTaskExpired } from "@/lib/utils/tasks";
import { toggleActionCompletion } from "@/actions/tasks";
import { submitSessionRatingAction } from "@/actions/feedback";
import {
  evaluateSessionRatingWindow,
  formatRemainingRatingTime,
  type SessionRatingStatus,
} from "@/lib/utils/session-rating";

export interface MentorshipSessionItem {
  id: string;
  title: string;
  date: string;
  rawDate: string;
  time: string;
  durationMinutes: number;
  location?: string | null;
  status: "scheduled" | "completed" | "cancelled";
  isCohort?: boolean;
  endTimeIso?: string;
  ratingStatus?: SessionRatingStatus;
  ratingDeadlineIso?: string;
  userRating?: {
    rating: number;
    comments?: string;
    submittedAt: string;
  };
  attachedNote?: {
    id: string;
    title: string;
    fileUrl?: string;
    fileName?: string;
    fileType?: string;
    fileSize?: number;
  };
}

export interface MentorshipSharedNoteItem {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  fileUrl?: string;
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  sessionId?: string;
}

export interface ActiveMentorshipData {
  mentorshipId: string;
  mentorId: string;
  mentorName: string;
  mentorRole: string;
  mentorCompany: string;
  mentorAvatarUrl?: string;
  startDate: string;
  sharedNotes: MentorshipSharedNoteItem[];
  completedTasks: Array<{
    id: string;
    title: string;
    completedAt?: string;
    addedBy: string;
  }>;
  activeTasks?: Array<{
    id: string;
    title: string;
    dueDate?: string;
    addedBy: string;
  }>;
  sessions: MentorshipSessionItem[];
}

function resolveSessionRatingEval(sess: MentorshipSessionItem) {
  if (sess.endTimeIso) {
    return evaluateSessionRatingWindow({
      sessionStatus: sess.status,
      endTimeMs: new Date(sess.endTimeIso).getTime(),
      hasUserRated: Boolean(sess.userRating),
    });
  }
  return {
    status:
      sess.ratingStatus ||
      (sess.status === "completed" ? ("open" as const) : ("upcoming" as const)),
    deadlineMs: 0,
    deadlineIso: sess.ratingDeadlineIso || "",
    remainingMs: 0,
  };
}

interface StudentMentorshipHubViewProps {
  mentorships: ActiveMentorshipData[];
  initialOfficerBroadcasts?: OfficerBroadcastItem[];
  embedded?: boolean;
}

export function StudentMentorshipHubView({
  mentorships: initialMentorships,
  embedded = false,
}: StudentMentorshipHubViewProps) {
  const router = useRouter();
  const chatDrawer = useChatDrawer();
  const { showToast } = useToast();
  const [mentorshipList, setMentorshipList] = useState(initialMentorships);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<
    "overview" | "broadcasts" | "notes" | "timeline" | "sessions"
  >("overview");
  const [sessionFilter, setSessionFilter] = useState<"all" | "completed" | "scheduled">("all");
  const [viewingNote, setViewingNote] = useState<MentorshipSharedNoteItem | null>(null);
  const [copiedNoteId, setCopiedNoteId] = useState<string | null>(null);
  const [isTerminateModalOpen, setIsTerminateModalOpen] = useState(false);
  const [isGrievanceModalOpen, setIsGrievanceModalOpen] = useState(false);
  const [isMentorMenuOpen, setIsMentorMenuOpen] = useState(false);
  const mentorMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isMentorMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (mentorMenuRef.current && !mentorMenuRef.current.contains(e.target as Node)) {
        setIsMentorMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsMentorMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMentorMenuOpen]);

  // Post-Session 24h Rating Modal State
  const [ratingTargetSession, setRatingTargetSession] = useState<MentorshipSessionItem | null>(null);
  const [selectedStars, setSelectedStars] = useState<number>(5);
  const [hoveredStar, setHoveredStar] = useState<number>(0);
  const [ratingComments, setRatingComments] = useState("");
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [togglingTaskId, setTogglingTaskId] = useState<string | null>(null);

  useEffect(() => {
    setMentorshipList(initialMentorships);
  }, [initialMentorships]);

  const current = mentorshipList[selectedIdx] || mentorshipList[0];

  const handleOpenRatingModal = (sess: MentorshipSessionItem) => {
    setRatingTargetSession(sess);
    setSelectedStars(5);
    setHoveredStar(0);
    setRatingComments("");
    setRatingError(null);
  };

  const handleSubmitSessionRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!current || !ratingTargetSession || isSubmittingRating) return;

    setIsSubmittingRating(true);
    setRatingError(null);

    try {
      const res = await submitSessionRatingAction({
        mentorshipId: current.mentorshipId,
        sessionId: ratingTargetSession.id,
        rating: selectedStars,
        comments: ratingComments.trim() || undefined,
      });

      if (!res.success) {
        setRatingError(res.error || "Unable to submit rating.");
        setIsSubmittingRating(false);
        return;
      }

      // Optimistically update session rating state in list
      setMentorshipList((prev) =>
        prev.map((m) =>
          m.mentorshipId === current.mentorshipId
            ? {
                ...m,
                sessions: m.sessions.map((s) =>
                  s.id === ratingTargetSession.id
                    ? {
                        ...s,
                        ratingStatus: "rated",
                        userRating: res.rating,
                      }
                    : s
                ),
              }
            : m
        )
      );

      setRatingTargetSession(null);
      router.refresh();
    } catch {
      setRatingError("Network error submitting rating. Please try again.");
    } finally {
      setIsSubmittingRating(false);
    }
  };

  const handleCompleteOverviewTask = async (task: {
    id: string;
    title: string;
    dueDate?: string;
    addedBy: string;
  }) => {
    if (!current || togglingTaskId) return;
    setTogglingTaskId(task.id);

    try {
      const res = await toggleActionCompletion(task.id, true);
      if (!res.success) {
        showToast({
          variant: "error",
          message: res.error || "Unable to update milestone status.",
        });
        return;
      }

      const completedDate = new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });

      setMentorshipList((prev) =>
        prev.map((m) =>
          m.mentorshipId === current.mentorshipId
            ? {
                ...m,
                activeTasks: (m.activeTasks || []).filter((t) => t.id !== task.id),
                completedTasks: [
                  {
                    id: task.id,
                    title: task.title,
                    completedAt: completedDate,
                    addedBy: task.addedBy,
                  },
                  ...m.completedTasks,
                ],
              }
            : m
        )
      );

      showToast({
        variant: "success",
        title: "Milestone completed",
        message:
          res.pointsAwardedThisToggle && res.pointsAwardedThisToggle > 0
            ? `Completed "${task.title}" (+${res.pointsAwardedThisToggle} pts).`
            : `Marked "${task.title}" complete.`,
      });
      router.refresh();
    } catch {
      showToast({
        variant: "error",
        message: "Network error saving milestone completion.",
      });
    } finally {
      setTogglingTaskId(null);
    }
  };

  const handleTerminationSuccess = () => {
    if (!current) return;
    const remaining = mentorshipList.filter((m) => m.mentorshipId !== current.mentorshipId);
    setMentorshipList(remaining);
    setSelectedIdx(0);
    router.refresh();
  };

  const handleDownloadTextNote = (note: MentorshipSharedNoteItem) => {
    const textContent = `${note.title}\nAuthored by: ${current?.mentorName || "Mentor"}\nDate: ${new Date(note.createdAt).toLocaleDateString()}\n\n${note.content || ""}`;
    const blob = new Blob([textContent], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(note.title || "note").replace(/[^a-zA-Z0-9_-]/g, "_")}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyNoteContent = async (note: MentorshipSharedNoteItem) => {
    try {
      await navigator.clipboard.writeText(note.content || note.title);
      setCopiedNoteId(note.id);
      setTimeout(() => setCopiedNoteId(null), 2500);
    } catch {
      // Fallback
    }
  };

  if (!current) {
    return (
      <div className="alma-enter max-w-4xl mx-auto px-4 py-16 text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FAF4EC] text-primary-600 flex items-center justify-center border border-[#E6DDD0]">
          <Compass className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl sm:text-3xl font-semibold font-serif text-deep">
            No Active Mentorship Pairing
          </h2>
          <p className="text-sm text-body max-w-md mx-auto leading-relaxed">
            You do not currently have an active alumni mentorship workspace. Explore our alumni directory to discover a mentor aligned with your career goals.
          </p>
        </div>
        <div className="pt-2 flex items-center justify-center gap-3 flex-wrap">
          <Link
            href="/student/mentors"
            prefetch={true}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-sm font-semibold transition-colors"
          >
            <span>Discover Alumni Mentors</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <button
            type="button"
            onClick={() => setIsGrievanceModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-rose-50 text-rose-800 border border-rose-200 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
          >
            <MessageSquareWarning className="w-4 h-4 text-rose-600" />
            <span>Formal Grievance / Support</span>
          </button>
        </div>
        <FormalGrievanceModal
          isOpen={isGrievanceModalOpen}
          onClose={() => setIsGrievanceModalOpen(false)}
        />
      </div>
    );
  }

  const initials = current.mentorName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const allSessions = current.sessions || [];
  const scheduledSessions = allSessions
    .filter((s) => s.status === "scheduled")
    .sort((a, b) => new Date(a.rawDate).getTime() - new Date(b.rawDate).getTime());
  const completedSessions = allSessions.filter((s) => s.status === "completed");
  const nextScheduledSession = scheduledSessions[0] || null;
  const pendingRatingSession =
    completedSessions.find((s) => resolveSessionRatingEval(s).status === "open") || null;

  const activeTasks = current.activeTasks || [];
  const missedTasksCount = activeTasks.filter((t) =>
    Boolean(t.dueDate && isTaskExpired(t.dueDate))
  ).length;
  const ongoingTasksCount = activeTasks.length - missedTasksCount;
  const totalTasksCount = current.completedTasks.length + activeTasks.length;
  const taskCompletionPct =
    totalTasksCount > 0
      ? Math.round((current.completedTasks.length / totalTasksCount) * 100)
      : 0;

  return (
    <div
      className={
        embedded
          ? "space-y-6"
          : "max-w-[1440px] mx-auto space-y-6"
      }
    >
      {/* =====================================================================
          COMPACT WORKSPACE OVERVIEW STRIP & MENTOR SWITCHER
      ====================================================================== */}
      <section className="alma-enter bg-white rounded-2xl border border-[#E6DDD0] p-4 sm:px-6 sm:py-4 shadow-[0_1px_2px_rgba(34,20,43,0.04)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3.5 border-b border-[#EFE7DA]">
          <div className="flex items-center gap-3.5 min-w-0">
            {current.mentorAvatarUrl ? (
              <div className="relative w-11 h-11 rounded-full overflow-hidden border border-[#E6DDD0] shrink-0">
                <Image
                  src={current.mentorAvatarUrl}
                  alt={current.mentorName}
                  fill
                  className="object-cover"
                  sizes="44px"
                />
              </div>
            ) : (
              <div className="w-11 h-11 rounded-full bg-[#EFE7DA] border border-[#E6DDD0] text-deep font-serif font-semibold text-sm flex items-center justify-center shrink-0">
                {initials}
              </div>
            )}

            <div className="min-w-0">
              {/* Custom Context Switcher Dropdown (if multiple mentors) */}
              {mentorshipList.length > 1 ? (
                <div ref={mentorMenuRef} className="relative inline-block">
                  <button
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={isMentorMenuOpen}
                    onClick={() => setIsMentorMenuOpen((prev) => !prev)}
                    className={`group inline-flex items-center gap-2 rounded-xl border px-3 py-1 text-base font-medium font-serif text-deep transition-all cursor-pointer focus:outline-none ${
                      isMentorMenuOpen
                        ? "border-primary-500 bg-white ring-2 ring-primary-500/20"
                        : "border-[#E6DDD0] bg-[#FAF6F0] hover:border-[#D4C7B8] hover:bg-white"
                    }`}
                  >
                    <span>{current.mentorName}</span>
                    <span className="px-1.5 py-0.5 rounded-md bg-[#EFE7DA] text-[10px] font-mono font-semibold text-deep">
                      {selectedIdx + 1}/{mentorshipList.length}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-muted transition-transform duration-200 ${
                        isMentorMenuOpen ? "rotate-180 text-primary-600" : "group-hover:text-deep"
                      }`}
                    />
                  </button>

                  {isMentorMenuOpen && (
                    <div
                      role="listbox"
                      aria-label="Switch active mentor"
                      className="absolute left-0 z-50 mt-2 w-72 sm:w-80 rounded-2xl border border-[#E6DDD0] bg-white p-1.5 shadow-xl backdrop-blur-md"
                    >
                      <div className="px-2.5 py-1.5 text-[11px] font-medium text-muted">
                        Active Mentorships ({mentorshipList.length})
                      </div>
                      <div className="space-y-0.5 max-h-64 overflow-y-auto scrollbar-none">
                        {mentorshipList.map((m, idx) => {
                          const isSelected = idx === selectedIdx;
                          const itemInitials = m.mentorName
                            .split(" ")
                            .map((n) => n[0])
                            .join("")
                            .slice(0, 2)
                            .toUpperCase();

                          return (
                            <button
                              key={m.mentorshipId}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setSelectedIdx(idx);
                                setIsMentorMenuOpen(false);
                              }}
                              className={`w-full flex items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? "bg-[#FAF4EC] text-primary-700 border border-[#E6DDD0]"
                                  : "text-deep hover:bg-[#FAF6F0] border border-transparent"
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {m.mentorAvatarUrl ? (
                                  <div className="relative w-8 h-8 rounded-full overflow-hidden border border-[#E6DDD0] shrink-0">
                                    <Image
                                      src={m.mentorAvatarUrl}
                                      alt={m.mentorName}
                                      fill
                                      sizes="32px"
                                      className="object-cover"
                                    />
                                  </div>
                                ) : (
                                  <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-serif font-medium shrink-0 bg-[#EFE7DA] text-deep border border-[#E6DDD0]">
                                    {itemInitials}
                                  </div>
                                )}
                                <span className="text-sm font-medium text-deep truncate">
                                  {m.mentorName}
                                </span>
                              </div>

                              {isSelected && (
                                <Check className="w-4 h-4 text-primary-600 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <h1 className="text-lg sm:text-xl font-medium font-serif text-deep truncate">
                  {current.mentorName}
                </h1>
              )}

              <p className="text-xs text-muted mt-0.5 truncate">
                {current.mentorRole} · <span className="font-medium text-deep">{current.mentorCompany}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setIsGrievanceModalOpen(true)}
              className="inline-flex items-center justify-center px-3 py-2 rounded-full border border-[#E6DDD0] bg-white hover:border-deep/35 text-deep text-xs font-medium transition-colors cursor-pointer"
              title="Open Alumni Office support channel"
            >
              Support
            </button>

            <button
              type="button"
              onClick={() => setIsTerminateModalOpen(true)}
              className="inline-flex items-center justify-center px-3 py-2 rounded-full border border-[#E6DDD0] hover:border-rose-300 hover:text-rose-700 text-muted text-xs font-medium transition-colors cursor-pointer"
              title={`Leave mentorship with ${current.mentorName}`}
            >
              Leave
            </button>

            <Link
              href={`/student/mentorship/${current.mentorId}/chat`}
              onClick={(e) => {
                if (
                  chatDrawer &&
                  !e.metaKey &&
                  !e.ctrlKey &&
                  !e.shiftKey &&
                  !e.altKey
                ) {
                  e.preventDefault();
                  chatDrawer.openChat({
                    mentorId: current.mentorId,
                    mentorshipId: current.mentorshipId,
                  });
                }
              }}
              className="inline-flex items-center justify-center px-4 py-2 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium transition-colors"
            >
              Message
            </Link>
          </div>
        </div>

        {/* Slim Single-Row Summary Strip */}
        <div className="pt-3 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs text-body tabular-nums">
          <span>
            Paired <strong className="font-medium text-deep">{current.startDate}</strong>
          </span>
          <span>
            <strong className="font-medium text-deep">{completedSessions.length}</strong> sessions held
            {scheduledSessions.length > 0 ? ` · ${scheduledSessions.length} upcoming` : ""}
          </span>
          <span>
            <strong className="font-medium text-deep">{current.sharedNotes.length}</strong>{" "}
            {current.sharedNotes.length === 1 ? "note" : "notes"}
          </span>
          <span>
            <strong className="font-medium text-primary-700">
              {current.completedTasks.length}/{totalTasksCount}
            </strong>{" "}
            milestones done
          </span>
        </div>
      </section>

      {/* =====================================================================
          NAVIGATION TABS (CLEAN EDITORIAL UNDERLINE STYLE)
      ====================================================================== */}
      <div className="flex items-center gap-6 border-b border-[#E6DDD0] overflow-x-auto scrollbar-none">
        <button
          type="button"
          onClick={() => setActiveTab("overview")}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:text-primary-700 ${
            activeTab === "overview"
              ? "border-primary-600 text-deep"
              : "border-transparent text-muted hover:text-deep"
          }`}
        >
          Overview
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("broadcasts")}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:text-primary-700 ${
            activeTab === "broadcasts"
              ? "border-primary-600 text-deep"
              : "border-transparent text-muted hover:text-deep"
          }`}
        >
          Announcements &amp; Polls
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("sessions")}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 shrink-0 cursor-pointer focus:outline-none focus-visible:text-primary-700 ${
            activeTab === "sessions"
              ? "border-primary-600 text-deep"
              : "border-transparent text-muted hover:text-deep"
          }`}
        >
          <span>Sessions</span>
          {(current.sessions || []).length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#F4EEE4] text-[11px] font-medium text-body tabular-nums">
              {(current.sessions || []).length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("notes")}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 shrink-0 cursor-pointer focus:outline-none focus-visible:text-primary-700 ${
            activeTab === "notes"
              ? "border-primary-600 text-deep"
              : "border-transparent text-muted hover:text-deep"
          }`}
        >
          <span>Shared notes</span>
          {current.sharedNotes.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#F4EEE4] text-[11px] font-medium text-body tabular-nums">
              {current.sharedNotes.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("timeline")}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 shrink-0 cursor-pointer focus:outline-none focus-visible:text-primary-700 ${
            activeTab === "timeline"
              ? "border-primary-600 text-deep"
              : "border-transparent text-muted hover:text-deep"
          }`}
        >
          <span>Timeline</span>
          {totalTasksCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#F4EEE4] text-[11px] font-medium text-body tabular-nums">
              {totalTasksCount}
            </span>
          )}
        </button>
      </div>

      {/* =====================================================================
          TAB CONTENT PANELS
      ====================================================================== */}
      {/* 1. WORKSPACE OVERVIEW */}
      {activeTab === "overview" && (
        <div className="alma-step-enter grid grid-cols-1 lg:grid-cols-12 gap-5 lg:items-stretch">
          {/* Left Column (7 cols): Next Session + Recent Shared Notes */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            {/* Next Session Card */}
            <div className="bg-white rounded-2xl border border-[#E6DDD0] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-serif text-lg font-medium text-deep">
                  Next session
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab("sessions")}
                  className="text-xs font-medium text-primary-700 hover:underline underline-offset-4 cursor-pointer"
                >
                  All sessions ({allSessions.length})
                </button>
              </div>

              {nextScheduledSession ? (
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-1">
                  {/* Editorial Date Slip */}
                  <div className="w-16 py-2.5 px-2 rounded-xl bg-[#FAF6F0] border border-[#E6DDD0]/90 flex flex-col items-center justify-center text-center shrink-0">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-primary-700 leading-tight">
                      {new Date(nextScheduledSession.rawDate).toLocaleDateString("en-US", {
                        month: "short",
                      })}
                    </span>
                    <span className="font-serif text-2xl font-medium text-deep leading-tight tabular-nums my-0.5">
                      {new Date(nextScheduledSession.rawDate).getDate()}
                    </span>
                    <span className="text-[11px] text-muted leading-tight">
                      {new Date(nextScheduledSession.rawDate).toLocaleDateString("en-US", {
                        weekday: "short",
                      })}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-deep truncate">
                          {nextScheduledSession.title}
                        </p>
                        <p className="text-xs text-muted mt-0.5 tabular-nums">
                          {nextScheduledSession.time} &middot;{" "}
                          {nextScheduledSession.durationMinutes} min &middot;{" "}
                          {nextScheduledSession.isCohort ? "Cohort session" : "1-on-1 session"}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium border shrink-0 ${
                          nextScheduledSession.location
                            ? "bg-[#FAF4EC] text-primary-700 border-[#E6DDD0]"
                            : "bg-[#FAF6F0] text-muted border-[#E6DDD0]"
                        }`}
                      >
                        {nextScheduledSession.location ? "Room ready" : "Unlocks 15m before"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {nextScheduledSession.location && (
                        <a
                          href={nextScheduledSession.location}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[36px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-deep hover:bg-[#321E3F] text-parchment text-xs font-medium transition-colors"
                        >
                          <Video className="w-3.5 h-3.5" />
                          <span>Join video room</span>
                        </a>
                      )}
                      {nextScheduledSession.attachedNote && (
                        <button
                          type="button"
                          onClick={() => {
                            const match = current.sharedNotes.find(
                              (n) =>
                                n.sessionId === nextScheduledSession.id ||
                                n.id === nextScheduledSession.attachedNote?.id
                            );
                            if (match) {
                              setViewingNote(match);
                            } else {
                              setViewingNote({
                                id: nextScheduledSession.attachedNote!.id,
                                title: nextScheduledSession.attachedNote!.title,
                                content: `Preparation materials for ${nextScheduledSession.title}.`,
                                createdAt: nextScheduledSession.rawDate,
                                fileUrl: nextScheduledSession.attachedNote!.fileUrl,
                                fileName: nextScheduledSession.attachedNote!.fileName,
                                fileType: nextScheduledSession.attachedNote!.fileType,
                                fileSize: nextScheduledSession.attachedNote!.fileSize,
                              });
                            }
                          }}
                          className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#E6DDD0] bg-[#FAF6F0] hover:bg-white text-xs font-medium text-deep cursor-pointer transition-colors"
                        >
                          <FileText className="w-3.5 h-3.5 text-primary-700" />
                          <span>Prep note</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-3 px-4 rounded-xl bg-[#FAF6F0] border border-[#EFE7DA] flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-muted">
                    No upcoming sessions scheduled with {current.mentorName} yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab("sessions")}
                    className="text-xs font-medium text-primary-700 hover:underline underline-offset-4 cursor-pointer shrink-0"
                  >
                    View session log &rarr;
                  </button>
                </div>
              )}

              {pendingRatingSession && (
                <div className="p-3.5 rounded-xl bg-[#FAF4EC] border border-[#E6DDD0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Star className="w-4 h-4 text-primary-600 fill-primary-600 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-deep truncate">
                        Feedback requested: {pendingRatingSession.title}
                      </p>
                      <p className="text-[11px] text-muted">
                        24-hour post-session rating window is open
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenRatingModal(pendingRatingSession)}
                    className="min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium shrink-0 self-start sm:self-auto cursor-pointer transition-colors"
                  >
                    <Star className="w-3 h-3 fill-white" />
                    <span>Rate session</span>
                  </button>
                </div>
              )}
            </div>

            {/* Recent Shared Notes Preview */}
            <div className="bg-white rounded-2xl border border-[#E6DDD0] p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-serif text-lg font-medium text-deep">
                  Recent shared notes
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab("notes")}
                  className="text-xs font-medium text-primary-700 hover:underline underline-offset-4 cursor-pointer"
                >
                  View all ({current.sharedNotes.length})
                </button>
              </div>

              {current.sharedNotes.length > 0 ? (
                <div className="divide-y divide-[#EFE7DA]">
                  {current.sharedNotes.slice(0, 3).map((note) => {
                    const fileInfo = note.fileUrl
                      ? getFileTypeInfo(note.fileName || undefined, note.fileType || undefined)
                      : null;
                    return (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => setViewingNote(note)}
                        className="w-full text-left py-3 first:pt-1 last:pb-1 hover:bg-[#FAF6F0]/70 px-2 -mx-2 rounded-xl transition-colors cursor-pointer group"
                      >
                        <div className="flex items-baseline justify-between gap-2 mb-0.5">
                          <div className="flex items-center gap-2 min-w-0">
                            {fileInfo && (
                              <span className="px-1.5 py-0.5 rounded bg-[#FAF4EC] border border-[#E6DDD0] text-[10px] font-mono font-semibold text-primary-700 shrink-0">
                                {fileInfo.badge}
                              </span>
                            )}
                            <h4 className="text-sm font-medium text-deep truncate group-hover:text-primary-700 transition-colors">
                              {note.title}
                            </h4>
                          </div>
                          <span className="text-[11px] text-muted shrink-0 tabular-nums">
                            {new Date(note.createdAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                            })}
                          </span>
                        </div>
                        <p className="text-xs text-body line-clamp-1 leading-relaxed">
                          {note.content || note.fileName || "Attached session resource"}
                        </p>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-muted py-5 text-center rounded-xl bg-[#FAF6F0] border border-[#EFE7DA]">
                  No notes shared yet since your mentorship started on {current.startDate}.
                </p>
              )}
            </div>
          </div>

          {/* Right Column (5 cols): Milestones & Action Items (Height-balanced + Scrollable) */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E6DDD0] p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-serif text-lg font-medium text-deep">
                  Milestones &amp; action items
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveTab("timeline")}
                  className="text-xs font-medium text-primary-700 hover:underline underline-offset-4 cursor-pointer"
                >
                  Full timeline
                </button>
              </div>

              {/* Clean Single Progress Strip */}
              <div className="space-y-2 pb-1">
                <div className="flex items-baseline justify-between text-xs tabular-nums">
                  <span className="text-body">
                    <strong className="font-medium text-deep">
                      {current.completedTasks.length} of {totalTasksCount}
                    </strong>{" "}
                    done
                    {ongoingTasksCount > 0 ? ` · ${ongoingTasksCount} active` : ""}
                    {missedTasksCount > 0 ? (
                      <span className="text-rose-700 font-medium">
                        {" "}
                        · {missedTasksCount} overdue
                      </span>
                    ) : null}
                  </span>
                  <span className="font-medium text-primary-700">
                    {taskCompletionPct}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#EFE7DA] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary-600 transition-all duration-300"
                    style={{ width: `${taskCompletionPct}%` }}
                  />
                </div>
              </div>

              {/* Scrollable Hairline Checklist (Bounded to balance left column cleanly) */}
              {activeTasks.length > 0 || current.completedTasks.length > 0 ? (
                <div className="alma-scroll max-h-[252px] overflow-y-auto pr-1 divide-y divide-[#EFE7DA]">
                  {activeTasks.map((task) => {
                    const isMissed = task.dueDate ? isTaskExpired(task.dueDate) : false;
                    const isSaving = togglingTaskId === task.id;
                    return (
                      <div
                        key={task.id}
                        className="py-2.5 first:pt-1 flex items-start gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => handleCompleteOverviewTask(task)}
                          disabled={Boolean(togglingTaskId)}
                          className="mt-0.5 text-muted hover:text-primary-700 disabled:opacity-60 shrink-0 cursor-pointer transition-colors"
                          aria-label={`Mark "${task.title}" complete`}
                          title="Mark complete"
                        >
                          {isSaving ? (
                            <Loader2 className="w-4 h-4 animate-spin text-primary-600" />
                          ) : (
                            <Circle
                              className={`w-4 h-4 ${
                                isMissed ? "text-rose-600" : "text-[#CBBBA4]"
                              }`}
                            />
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-medium text-deep leading-snug">
                            {task.title}
                          </p>
                          <p
                            className={`text-[11px] mt-0.5 tabular-nums ${
                              isMissed ? "text-rose-700 font-medium" : "text-muted"
                            }`}
                          >
                            {isMissed ? "Overdue" : "Due"} &middot; {task.dueDate || "Upcoming"}
                          </p>
                        </div>
                      </div>
                    );
                  })}

                  {current.completedTasks.map((task) => (
                    <div
                      key={task.id}
                      className="py-2.5 flex items-start gap-2.5 opacity-80"
                    >
                      <CheckCircle2 className="w-4 h-4 text-primary-600 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-medium text-body line-through line-clamp-1">
                          {task.title}
                        </p>
                        <p className="text-[11px] text-muted mt-0.5 tabular-nums">
                          Completed &middot; {task.completedAt || "Finished"}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted py-6 text-center rounded-xl bg-[#FAF6F0] border border-[#EFE7DA]">
                  No milestones assigned yet by {current.mentorName}.
                </p>
              )}
            </div>

            <div className="pt-3 border-t border-[#EFE7DA] flex items-center justify-between gap-2">
              <span className="text-[11px] text-muted">Full planner &amp; personal tasks</span>
              <Link
                href="/student/dashboard"
                className="text-xs font-medium text-primary-700 hover:underline underline-offset-4 inline-flex items-center gap-1"
              >
                <span>Open checklist</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* 2. MENTOR ANNOUNCEMENTS & POLLS */}
      {activeTab === "broadcasts" && (
        <StudentBroadcastFeed
          mentorId={current.mentorId}
          mentorName={current.mentorName}
        />
      )}

      {/* 3. SHARED NOTES FEED */}
      {activeTab === "notes" && (
        <div className="alma-step-enter bg-white rounded-2xl border border-[#E6DDD0] overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[#EFE7DA]">
            <h3 className="font-serif text-lg sm:text-xl font-medium text-deep leading-tight">
              Shared guidance notes
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Preparation files and notes authored by {current.mentorName} since {current.startDate}.
            </p>
          </div>

          {current.sharedNotes.length > 0 ? (
            <div className="divide-y divide-[#EFE7DA]">
              {current.sharedNotes.map((note) => {
                const hasFile = Boolean(note.fileUrl);
                const fileInfo = getFileTypeInfo(note.fileName || undefined, note.fileType || undefined);
                const downloadUrl = note.fileUrl
                  ? getAttachmentDownloadUrl(note.fileUrl, note.fileName || undefined)
                  : "";
                const viewUrl = note.fileUrl
                  ? getAttachmentViewUrl(note.fileUrl, note.fileName || undefined)
                  : "";

                return (
                  <article
                    key={note.id}
                    className="p-5 sm:px-6 flex flex-col gap-3 hover:bg-[#FCF9F4]/60 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                          <h4 className="font-serif text-base sm:text-lg font-medium text-deep leading-snug">
                            {note.title}
                          </h4>
                          <span className="text-xs text-muted tabular-nums">
                            {new Date(note.createdAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                            {" · "}
                            {note.sessionId ? "Session material" : "Workspace note"}
                          </span>
                        </div>

                        {note.content && (
                          <p className="text-xs sm:text-sm text-body whitespace-pre-wrap leading-relaxed line-clamp-3 max-w-3xl">
                            {note.content}
                          </p>
                        )}
                      </div>

                      {!hasFile && (
                        <div className="flex items-center gap-2.5 shrink-0 self-start text-xs pt-0.5">
                          <button
                            type="button"
                            onClick={() => setViewingNote(note)}
                            className="font-medium text-primary-700 hover:underline underline-offset-4 cursor-pointer px-1"
                          >
                            Read
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadTextNote(note)}
                            className="min-h-[32px] px-3 py-1 rounded-full border border-[#E6DDD0] bg-white hover:bg-[#FAF4EC] hover:border-deep/30 text-deep text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Download className="w-3 h-3 text-muted" />
                            <span>Download note</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {hasFile && (
                      <div className="pl-3 border-l-2 border-[#E6DDD0] flex flex-wrap items-center gap-x-4 gap-y-2 py-0.5">
                        <a
                          href={viewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group/file inline-flex items-baseline gap-2 min-w-0 max-w-full"
                          title={`Open ${note.fileName || "attachment"}`}
                        >
                          <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-primary-700 shrink-0">
                            {fileInfo.badge}
                          </span>
                          <span className="text-xs sm:text-sm font-medium text-deep group-hover/file:text-primary-700 group-hover/file:underline underline-offset-4 truncate transition-colors">
                            {note.fileName || "Attached document"}
                          </span>
                          <span className="text-xs text-muted tabular-nums shrink-0">
                            &middot; {formatAttachmentBytes(note.fileSize || undefined) || fileInfo.label}
                          </span>
                        </a>

                        <div className="flex items-center gap-2.5 text-xs shrink-0">
                          <a
                            href={viewUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-primary-700 hover:underline underline-offset-4 inline-flex items-center gap-1 px-1"
                            title="Open document in new tab"
                          >
                            <span>Open</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          <a
                            href={downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            download={note.fileName || "document"}
                            className="min-h-[32px] px-3 py-1 rounded-full border border-[#E6DDD0] bg-white hover:bg-[#FAF4EC] hover:border-deep/30 text-deep text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                            title="Download file"
                          >
                            <Download className="w-3 h-3 text-muted" />
                            <span>Download</span>
                          </a>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="py-12 px-4 text-center space-y-1.5">
              <p className="font-serif text-base font-medium text-deep">
                No shared notes recorded yet
              </p>
              <p className="text-xs text-muted max-w-sm mx-auto leading-relaxed">
                Notes and preparation files shared by {current.mentorName} since {current.startDate} will appear here.
              </p>
            </div>
          )}
        </div>
      )}

      {/* 4. SESSIONS LOG */}
      {activeTab === "sessions" && (
        <div className="alma-step-enter bg-white rounded-2xl border border-[#E6DDD0] overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[#EFE7DA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-lg sm:text-xl font-medium text-deep leading-tight">
                Mentoring sessions
              </h3>
              <p className="text-xs text-muted mt-0.5">
                1-on-1 consultations and cohort workshops with {current.mentorName}.
              </p>
            </div>

            <div className="flex items-center gap-1.5 self-start sm:self-center">
              {(["all", "completed", "scheduled"] as const).map((filterKey) => {
                const count =
                  filterKey === "all"
                    ? (current.sessions || []).length
                    : (current.sessions || []).filter((s) => s.status === filterKey).length;
                const active = sessionFilter === filterKey;

                return (
                  <button
                    key={filterKey}
                    type="button"
                    onClick={() => setSessionFilter(filterKey)}
                    className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-medium capitalize transition-colors cursor-pointer tabular-nums ${
                      active
                        ? "bg-deep text-parchment"
                        : "border border-[#E6DDD0] bg-[#FAF6F0] text-body hover:text-deep hover:bg-white"
                    }`}
                  >
                    {filterKey} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {(() => {
            const allSessions = current.sessions || [];
            const filtered =
              sessionFilter === "all"
                ? allSessions
                : allSessions.filter((s) => s.status === sessionFilter);

            if (filtered.length === 0) {
              return (
                <div className="py-14 px-6 text-center space-y-1.5">
                  <p className="font-serif text-base font-medium text-deep">
                    No sessions match this filter
                  </p>
                  <p className="text-xs text-muted max-w-sm mx-auto leading-relaxed">
                    {sessionFilter === "completed"
                      ? "Completed sessions with this mentor will appear here."
                      : sessionFilter === "scheduled"
                      ? "No upcoming sessions currently scheduled with this mentor."
                      : `No mentoring sessions recorded with ${current.mentorName} yet.`}
                  </p>
                </div>
              );
            }

            return (
              <div className="divide-y divide-[#EFE7DA]">
                {filtered.map((sess) => {
                  const isCompleted = sess.status === "completed";
                  const isCancelled = sess.status === "cancelled";
                  const isScheduled = sess.status === "scheduled";
                  const evalResult = !isCancelled ? resolveSessionRatingEval(sess) : null;

                  const parsedDate = new Date(sess.rawDate);
                  const hasValidDate = !Number.isNaN(parsedDate.getTime());
                  const monthLabel = hasValidDate
                    ? parsedDate.toLocaleDateString("en-US", { month: "short" })
                    : sess.date.slice(0, 3);
                  const dayNum = hasValidDate ? parsedDate.getDate() : "—";
                  const weekdayLabel = hasValidDate
                    ? parsedDate.toLocaleDateString("en-US", { weekday: "short" })
                    : "";

                  return (
                    <div
                      key={sess.id}
                      className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#FCF9F4]/55 transition-colors"
                    >
                      {/* Left: Date Slip + Typography + Materials */}
                      <div className="flex items-start gap-4 sm:gap-5 min-w-0 flex-1">
                        <div className="w-16 py-2.5 px-2 rounded-xl bg-[#FAF6F0] border border-[#E6DDD0]/90 flex flex-col items-center justify-center shrink-0 text-center">
                          <span className="text-[11px] font-medium uppercase tracking-wider text-primary-700 leading-tight">
                            {monthLabel}
                          </span>
                          <span className="font-serif text-2xl font-medium text-deep leading-tight tabular-nums my-0.5">
                            {dayNum}
                          </span>
                          <span className="text-[11px] text-muted leading-tight">
                            {weekdayLabel}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          {/* Title & Clean Inline Status */}
                          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                            <h4 className="font-serif text-lg font-medium text-deep leading-snug">
                              {sess.title}
                            </h4>
                            <span
                              className={`text-xs font-medium ${
                                isCancelled
                                  ? "text-rose-700"
                                  : isCompleted
                                  ? "text-muted"
                                  : "text-primary-700"
                              }`}
                            >
                              {isCompleted ? "Completed" : isCancelled ? "Cancelled" : "Scheduled"}
                            </span>
                            {sess.isCohort && (
                              <span className="text-xs text-muted">&middot; Cohort</span>
                            )}
                          </div>

                          {/* Single Metadata Line */}
                          <p className="text-xs text-body tabular-nums">
                            <span className="font-medium text-deep">{sess.time}</span>
                            <span className="text-muted"> &middot; {sess.durationMinutes} min</span>
                            <span className="text-muted">
                              {" · "}
                              {sess.isCohort ? "All active mentees" : "1-on-1 session"}
                            </span>
                            {isScheduled && (
                              <span className="text-muted">
                                {" · "}
                                {sess.location ? "Room open" : "Link unlocks 15m before"}
                              </span>
                            )}
                          </p>

                          {/* Concise Attached Note / Material Row */}
                          {sess.attachedNote && (() => {
                            const fileInfo = getFileTypeInfo(
                              sess.attachedNote.fileName,
                              sess.attachedNote.fileType
                            );
                            const hasFile = Boolean(sess.attachedNote.fileUrl);

                            return (
                              <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                                <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-primary-700 shrink-0">
                                  {hasFile ? fileInfo.badge : "NOTE"}
                                </span>
                                <span className="font-medium text-deep truncate max-w-[260px]">
                                  {hasFile
                                    ? sess.attachedNote.fileName || sess.attachedNote.title
                                    : sess.attachedNote.title}
                                </span>
                                {hasFile && (
                                  <span className="text-muted tabular-nums shrink-0">
                                    &middot; {formatAttachmentBytes(sess.attachedNote.fileSize) || fileInfo.label}
                                  </span>
                                )}

                                {hasFile ? (
                                  <div className="inline-flex items-center gap-2 shrink-0">
                                    <a
                                      href={getAttachmentViewUrl(
                                        sess.attachedNote.fileUrl!,
                                        sess.attachedNote.fileName
                                      )}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="font-medium text-primary-700 hover:underline underline-offset-4 inline-flex items-center gap-1 px-1"
                                    >
                                      <span>Open</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                    <a
                                      href={getAttachmentDownloadUrl(
                                        sess.attachedNote.fileUrl!,
                                        sess.attachedNote.fileName
                                      )}
                                      download={sess.attachedNote.fileName || "session_materials"}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="min-h-[30px] px-3 py-1 rounded-full border border-[#E6DDD0] bg-white hover:bg-[#FAF4EC] hover:border-deep/30 text-deep text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                                    >
                                      <Download className="w-3 h-3 text-muted" />
                                      <span>Download</span>
                                    </a>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const matchingNote = current.sharedNotes.find(
                                        (n) =>
                                          n.sessionId === sess.id || n.id === sess.attachedNote?.id
                                      );
                                      if (matchingNote) setViewingNote(matchingNote);
                                      else {
                                        setViewingNote({
                                          id: sess.attachedNote!.id,
                                          title: sess.attachedNote!.title,
                                          content: `Notes for session: ${sess.title}`,
                                          createdAt: sess.rawDate,
                                        });
                                      }
                                    }}
                                    className="font-medium text-primary-700 hover:underline underline-offset-4 cursor-pointer"
                                  >
                                    Read note
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      </div>

                      {/* Right: Clear Contextual Action / Rating */}
                      {(isScheduled && sess.location) ||
                      (evalResult &&
                        (evalResult.status === "open" ||
                          (evalResult.status === "rated" && sess.userRating))) ? (
                        <div className="flex flex-wrap items-center gap-2.5 shrink-0 lg:justify-end">
                          {isScheduled && sess.location && (
                            <a
                              href={sess.location}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-deep hover:bg-[#321E3F] text-parchment text-xs font-medium transition-colors"
                            >
                              <Video className="w-3.5 h-3.5" />
                              <span>Join video room</span>
                            </a>
                          )}

                          {evalResult?.status === "rated" && sess.userRating && (
                            <div
                              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FAF4EC] border border-[#E6DDD0] text-xs text-deep font-medium"
                              title={sess.userRating.comments || undefined}
                            >
                              <div className="flex items-center gap-0.5">
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <Star
                                    key={star}
                                    className={`w-3 h-3 ${
                                      star <= sess.userRating!.rating
                                        ? "fill-primary-600 text-primary-600"
                                        : "text-[#D7CCBB]"
                                    }`}
                                  />
                                ))}
                              </div>
                              <span>{sess.userRating.rating}/5</span>
                            </div>
                          )}

                          {evalResult?.status === "open" && (
                            <button
                              type="button"
                              onClick={() => handleOpenRatingModal(sess)}
                              className="min-h-[36px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium transition-colors cursor-pointer"
                            >
                              <Star className="w-3 h-3 fill-white" />
                              <span>
                                Rate session
                                {evalResult.remainingMs > 0
                                  ? ` (${formatRemainingRatingTime(evalResult.remainingMs)})`
                                  : ""}
                              </span>
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* 5. MILESTONE TIMELINE */}
      {activeTab === "timeline" && (
        <div className="alma-step-enter bg-white rounded-2xl border border-[#E6DDD0] overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[#EFE7DA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-lg sm:text-xl font-medium text-deep leading-tight">
                Milestone timeline
              </h3>
              <p className="text-xs text-muted mt-0.5">
                Progress ledger of mentorship milestones and action items assigned by {current.mentorName}.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0 text-xs tabular-nums">
              <span className="text-body">
                <strong className="font-medium text-deep">
                  {current.completedTasks.length} of {totalTasksCount}
                </strong>{" "}
                done
              </span>
              <div className="w-24 h-1.5 rounded-full bg-[#EFE7DA] overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary-600 transition-all duration-300"
                  style={{ width: `${taskCompletionPct}%` }}
                />
              </div>
              <span className="font-medium text-primary-700">{taskCompletionPct}%</span>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {current.completedTasks.length > 0 || activeTasks.length > 0 ? (
              <div className="relative pl-6 space-y-3.5 before:absolute before:left-[7px] before:top-3 before:bottom-3 before:w-px before:bg-[#E6DDD0]">
                {activeTasks.map((task) => {
                  const isMissed = task.dueDate ? isTaskExpired(task.dueDate) : false;
                  const isSaving = togglingTaskId === task.id;
                  return (
                    <div key={task.id} className="relative">
                      <span
                        className={`absolute -left-6 top-5 w-3.5 h-3.5 rounded-full border-2 border-white ${
                          isMissed ? "bg-rose-600" : "bg-primary-600"
                        }`}
                      />
                      <div className="p-4 rounded-xl bg-[#FCF9F4] border border-[#E6DDD0] flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleCompleteOverviewTask(task)}
                            disabled={Boolean(togglingTaskId)}
                            className="mt-0.5 text-muted hover:text-primary-700 disabled:opacity-60 shrink-0 cursor-pointer transition-colors"
                            aria-label={`Mark "${task.title}" complete`}
                            title="Mark complete"
                          >
                            {isSaving ? (
                              <Loader2 className="w-4 h-4 animate-spin text-primary-600" />
                            ) : (
                              <Circle
                                className={`w-4 h-4 ${
                                  isMissed ? "text-rose-600" : "text-[#CBBBA4]"
                                }`}
                              />
                            )}
                          </button>
                          <div className="min-w-0">
                            <h4 className="text-sm font-medium text-deep leading-snug">
                              {task.title}
                            </h4>
                            <p className="text-xs text-muted mt-0.5 tabular-nums">
                              Assigned by {current.mentorName}
                              {task.dueDate
                                ? ` · ${isMissed ? "Overdue since" : "Due"} ${task.dueDate}`
                                : ""}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border shrink-0 ${
                            isMissed
                              ? "bg-rose-50 text-rose-700 border-rose-200"
                              : "bg-[#FAF4EC] text-primary-700 border-[#E6DDD0]"
                          }`}
                        >
                          {isMissed ? "Overdue" : "Ongoing"}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {current.completedTasks.map((task) => (
                  <div key={task.id} className="relative">
                    <span className="absolute -left-6 top-5 w-3.5 h-3.5 rounded-full bg-deep border-2 border-white" />
                    <div className="p-4 rounded-xl bg-white border border-[#EFE7DA] flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-primary-600 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <h4 className="text-sm font-medium text-deep leading-snug">
                            {task.title}
                          </h4>
                          <p className="text-xs text-muted mt-0.5 tabular-nums">
                            Assigned by {current.mentorName}
                            {task.completedAt ? ` · Completed ${task.completedAt}` : ""}
                          </p>
                        </div>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FAF4EC] border border-[#E6DDD0] text-primary-700 text-[11px] font-medium shrink-0 tabular-nums">
                        Completed (+20 pts)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 px-4 text-center space-y-2">
                <p className="font-serif text-base font-medium text-deep">
                  No milestones assigned yet
                </p>
                <p className="text-xs text-muted max-w-sm mx-auto leading-relaxed">
                  Milestones and action items assigned by {current.mentorName} will appear along this timeline.
                </p>
                <Link
                  href="/student/dashboard"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#E6DDD0] bg-[#FAF6F0] hover:bg-white text-deep text-xs font-medium transition-colors mt-1"
                >
                  <span>Open dashboard planner</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Note View / Reading Modal */}
      {viewingNote && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-deep/35 backdrop-blur-sm">
          <div className="alma-pop-in bg-white rounded-2xl border border-[#E6DDD0] max-w-xl w-full p-6 sm:p-7 shadow-[0_24px_60px_-15px_rgba(34,20,43,0.22)] space-y-5">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#EFE7DA]">
              <div className="space-y-1">
                <h3 className="text-xl font-semibold font-serif text-deep leading-tight">
                  {viewingNote.title}
                </h3>
                <p className="text-xs text-muted">
                  Authored by {current.mentorName} &middot;{" "}
                  {new Date(viewingNote.createdAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setViewingNote(null)}
                className="p-1.5 rounded-full text-muted hover:text-deep hover:bg-[#FAF4EC] transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Note text content */}
            <div className="max-h-80 overflow-y-auto pr-1 space-y-3">
              {viewingNote.content ? (
                <p className="text-sm text-body whitespace-pre-wrap leading-relaxed">
                  {viewingNote.content}
                </p>
              ) : (
                <p className="text-xs text-muted italic">
                  No additional text notes were attached.
                </p>
              )}
            </div>

            {/* Attached file if present in note */}
            {viewingNote.fileUrl && (() => {
              const fileInfo = getFileTypeInfo(viewingNote.fileName, viewingNote.fileType);
              const downloadUrl = getAttachmentDownloadUrl(viewingNote.fileUrl, viewingNote.fileName);
              const viewUrl = getAttachmentViewUrl(viewingNote.fileUrl, viewingNote.fileName);

              return (
                <div className="pl-3 border-l-2 border-[#E6DDD0] flex flex-wrap items-center justify-between gap-3 py-1">
                  <div className="inline-flex items-baseline gap-2 overflow-hidden min-w-0">
                    <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-primary-700 shrink-0">
                      {fileInfo.badge}
                    </span>
                    <span className="text-xs sm:text-sm font-medium text-deep truncate">
                      {viewingNote.fileName || "Attached document"}
                    </span>
                    <span className="text-xs text-muted tabular-nums shrink-0">
                      &middot; {formatAttachmentBytes(viewingNote.fileSize) || fileInfo.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-3.5 text-xs shrink-0">
                    <a
                      href={viewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-primary-700 hover:underline underline-offset-4 inline-flex items-center gap-1"
                      title="Open document in new tab"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <a
                      href={downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={viewingNote.fileName || "document"}
                      className="font-medium text-body hover:text-deep hover:underline underline-offset-4 inline-flex items-center gap-1"
                      title="Download to computer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download</span>
                    </a>
                  </div>
                </div>
              );
            })()}

            {/* Modal actions */}
            <div className="pt-4 border-t border-[#EFE7DA] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyNoteContent(viewingNote)}
                  className="px-3 py-1.5 rounded-full border border-[#E6DDD0] text-xs font-medium text-body hover:bg-[#FAF4EC] hover:text-deep transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedNoteId === viewingNote.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700 font-semibold">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-muted" />
                      <span>Copy text</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTextNote(viewingNote)}
                  className="px-3 py-1.5 rounded-full border border-[#E6DDD0] text-xs font-medium text-body hover:bg-[#FAF4EC] hover:text-deep transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-muted" />
                  <span>Save .txt</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setViewingNote(null)}
                className="px-5 py-2 rounded-full bg-deep hover:bg-deep/90 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Post-Session Rating Modal (24-Hour Window) */}
      {ratingTargetSession && current && (
        <ModalPortal>
          <div
            role="dialog"
          aria-modal="true"
          aria-labelledby="rate-session-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-deep/35 backdrop-blur-sm"
        >
          <div className="alma-pop-in bg-white rounded-2xl border border-[#E6DDD0] max-w-md w-full p-6 sm:p-7 shadow-[0_24px_60px_-15px_rgba(34,20,43,0.22)] space-y-5">
            <div className="flex items-start justify-between border-b border-[#EFE7DA] pb-4">
              <div>
                <h3
                  id="rate-session-modal-title"
                  className="text-xl font-semibold font-serif text-deep leading-tight"
                >
                  Rate your session
                </h3>
                <p className="text-xs text-muted mt-1 truncate max-w-xs">
                  {ratingTargetSession.title} &middot; {current.mentorName}
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmittingRating}
                onClick={() => setRatingTargetSession(null)}
                className="p-1.5 text-muted hover:text-deep rounded-full hover:bg-[#FAF4EC] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitSessionRating} className="space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-deep">
                    How valuable was this session?
                  </label>
                  <span className="text-xs font-medium text-primary-700">
                    {["Needs work", "Fair", "Helpful", "Great", "Exceptional"][
                      Math.max(0, Math.min(4, (hoveredStar || selectedStars) - 1))
                    ]}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#FAF6F0] border border-[#E6DDD0]">
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => {
                      const active = (hoveredStar || selectedStars) >= star;
                      return (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setSelectedStars(star)}
                          onMouseEnter={() => setHoveredStar(star)}
                          onMouseLeave={() => setHoveredStar(0)}
                          aria-label={`Rate ${star} star${star > 1 ? "s" : ""}`}
                          className="p-1.5 rounded-full hover:bg-white transition-transform hover:scale-110 active:scale-95 cursor-pointer"
                        >
                          <Star
                            className={`w-6 h-6 transition-colors ${
                              active ? "fill-primary-600 text-primary-600" : "text-[#D8CEC0]"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-xs font-mono font-semibold text-deep tabular-nums pr-1">
                    {hoveredStar || selectedStars} / 5
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="session-rating-comments"
                  className="block text-xs font-semibold text-deep"
                >
                  Feedback <span className="text-muted font-normal">(Optional)</span>
                </label>
                <textarea
                  id="session-rating-comments"
                  rows={3}
                  maxLength={1000}
                  value={ratingComments}
                  onChange={(e) => setRatingComments(e.target.value)}
                  placeholder="Share what helped or what you discussed..."
                  className="w-full rounded-xl border border-[#E6DDD0] bg-[#FAF6F0] px-3.5 py-2.5 text-sm text-deep placeholder:text-muted/70 focus:bg-white focus:outline-none focus:border-primary-600 resize-none"
                />
              </div>

              {ratingError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{ratingError}</span>
                </div>
              )}

              <div className="pt-3 border-t border-[#EFE7DA] flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={isSubmittingRating}
                  onClick={() => setRatingTargetSession(null)}
                  className="px-3 py-2 text-xs font-medium text-muted hover:text-deep cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRating}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-primary-600 hover:bg-primary-700 disabled:opacity-60 text-white text-xs font-medium cursor-pointer transition-colors"
                >
                  {isSubmittingRating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <span>Submit rating</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Terminate Mentorship Confirmation Modal */}
      {current && (
        <TerminateMentorshipModal
          isOpen={isTerminateModalOpen}
          onClose={() => setIsTerminateModalOpen(false)}
          mentorshipId={current.mentorshipId}
          targetName={current.mentorName}
          role="student"
          onSuccess={handleTerminationSuccess}
        />
      )}

      <FormalGrievanceModal
        isOpen={isGrievanceModalOpen}
        onClose={() => setIsGrievanceModalOpen(false)}
      />
    </div>
  );
}
