"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import Image from "next/image";
import {
  X,
  Maximize2,
  Minimize2,
  AlertCircle,
  ChevronDown,
  Check,
  ExternalLink,
} from "lucide-react";
import {
  fetchMessagesAction,
  loadChatDrawerDataAction,
  type ChatDrawerDataResponse,
  type ChatMessageItem,
} from "@/actions/chat";
import { MentorChatWorkspace } from "@/app/(app)/mentor/chat/_components/mentor-chat-workspace";
import { StudentChatView } from "@/app/(app)/student/mentorship/[mentorId]/chat/_components/student-chat-view";
import { ModalPortal } from "./modal-portal";

export interface OpenChatOptions {
  menteeId?: string;
  mentorId?: string;
  mentorshipId?: string;
}

interface ChatDrawerContextValue {
  isOpen: boolean;
  openChat: (options?: OpenChatOptions) => void;
  closeChat: () => void;
}

const ChatDrawerContext = createContext<ChatDrawerContextValue | null>(null);

export function useChatDrawer() {
  return useContext(ChatDrawerContext);
}

export function ChatDrawerProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(true);
  const [isStudentMenuOpen, setIsStudentMenuOpen] = useState(false);
  const studentMenuRef = useRef<HTMLDivElement>(null);

  const [target, setTarget] = useState<OpenChatOptions>({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drawerData, setDrawerData] = useState<Extract<
    ChatDrawerDataResponse,
    { success: true }
  > | null>(null);
  const lastLoadedRef = useRef<{ key: string; at: number } | null>(null);

  // Student switcher inside drawer if multiple paired mentors
  const [selectedStudentMentorshipId, setSelectedStudentMentorshipId] =
    useState<string | null>(null);
  const [studentMessagesByMentorship, setStudentMessagesByMentorship] =
    useState<Record<string, ChatMessageItem[]>>({});
  const [loadingStudentMentorshipId, setLoadingStudentMentorshipId] =
    useState<string | null>(null);

  const loadData = useCallback(async (opts: OpenChatOptions) => {
    const cacheKey = `${opts.menteeId || ""}|${opts.mentorId || ""}|${opts.mentorshipId || ""}`;
    const isFreshCache =
      lastLoadedRef.current?.key === cacheKey &&
      Date.now() - lastLoadedRef.current.at < 15_000 &&
      Boolean(drawerData);

    if (!isFreshCache) {
      setIsLoading(true);
    }
    setError(null);
    try {
      const res = await loadChatDrawerDataAction({
        menteeId: opts.menteeId,
        mentorId: opts.mentorId,
        mentorshipId: opts.mentorshipId,
      });

      if (!res.success) {
        if (!isFreshCache) {
          setError(res.error || "Unable to load messages.");
          setDrawerData(null);
        }
        return;
      }

      lastLoadedRef.current = { key: cacheKey, at: Date.now() };
      setDrawerData(res);
      if (res.role === "student" && res.mentorships.length > 0) {
        const matched =
          res.mentorships.find(
            (m) =>
              (opts.mentorshipId && m.mentorshipId === opts.mentorshipId) ||
              (opts.mentorId && m.mentor.id === opts.mentorId)
          ) || res.mentorships[0];

        setSelectedStudentMentorshipId(matched.mentorshipId);
        const msgMap: Record<string, ChatMessageItem[]> = {};
        for (const m of res.mentorships) {
          msgMap[m.mentorshipId] = m.initialMessages;
        }
        setStudentMessagesByMentorship((prev) =>
          drawerData?.currentUserId === res.currentUserId
            ? { ...prev, ...msgMap }
            : msgMap
        );
      }
    } catch {
      if (!isFreshCache) {
        setError("Network error while loading conversations.");
      }
    } finally {
      setIsLoading(false);
    }
  }, [drawerData]);

  const openChat = useCallback(
    (options: OpenChatOptions = {}) => {
      setTarget(options);
      setIsMaximized(true);
      setIsStudentMenuOpen(false);
      setIsOpen(true);
      void loadData(options);
    },
    [loadData]
  );

  const closeChat = useCallback(() => {
    setIsStudentMenuOpen(false);
    setIsOpen(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isStudentMenuOpen) {
          setIsStudentMenuOpen(false);
        } else {
          setIsOpen(false);
        }
      }
    };
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        studentMenuRef.current &&
        !studentMenuRef.current.contains(e.target as Node)
      ) {
        setIsStudentMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [isOpen, isStudentMenuOpen]);

  const handleSelectStudentMentorship = async (mentorshipId: string) => {
    setSelectedStudentMentorshipId(mentorshipId);
    setIsStudentMenuOpen(false);
    if (!(mentorshipId in studentMessagesByMentorship)) {
      setLoadingStudentMentorshipId(mentorshipId);
      try {
        const msgRes = await fetchMessagesAction(mentorshipId);
        if (msgRes.success && msgRes.messages) {
          setStudentMessagesByMentorship((prev) => ({
            ...prev,
            [mentorshipId]: msgRes.messages!,
          }));
        }
      } finally {
        setLoadingStudentMentorshipId((prev) =>
          prev === mentorshipId ? null : prev
        );
      }
    }
  };

  const activeStudentMentorship =
    drawerData?.role === "student"
      ? drawerData.mentorships.find(
          (m) => m.mentorshipId === selectedStudentMentorshipId
        ) || drawerData.mentorships[0]
      : null;

  const fullScreenHref: string | null =
    !drawerData
      ? null
      : drawerData.role === "mentor"
      ? target.menteeId || target.mentorshipId
        ? `/mentor/chat?${new URLSearchParams({
            ...(target.menteeId ? { menteeId: target.menteeId } : {}),
            ...(target.mentorshipId
              ? { mentorshipId: target.mentorshipId }
              : {}),
          }).toString()}`
        : "/mentor/chat"
      : activeStudentMentorship
      ? `/student/mentorship/${activeStudentMentorship.mentor.id}/chat`
      : "/student/dashboard?tab=mentorship";

  return (
    <ChatDrawerContext.Provider value={{ isOpen, openChat, closeChat }}>
      {children}

      {isOpen && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="In-platform Messages"
            className={`fixed inset-0 z-50 flex ${
              isMaximized ? "items-stretch justify-stretch" : "justify-end"
            }`}
          >
            {/* Backdrop blur */}
            <div
              onClick={closeChat}
              aria-hidden="true"
              className={`alma-backdrop-fade fixed inset-0 bg-deep/30 backdrop-blur-md cursor-pointer ${
                isMaximized ? "" : "md:right-1/2"
              }`}
            />

            {/* Chat Panel — Maximized by default (T-009) or Split Half-Screen */}
            <div
              className={`relative z-10 bg-[#FAF6F0] flex flex-col overflow-hidden transition-all duration-200 ${
                isMaximized
                  ? "alma-pop-in w-full h-full"
                  : "alma-drawer-right w-full md:w-1/2 h-full border-l border-[#E6DDD0] shadow-[0_32px_84px_-24px_rgba(34,20,43,0.34)]"
              }`}
            >
              {/* Slim Editorial Window Chrome */}
              <div className="bg-[#FCF9F4] border-b border-[#E6DDD0] px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="min-w-0 flex items-baseline gap-2.5">
                    <h2 className="text-base sm:text-lg font-medium font-serif text-deep leading-tight">
                      Messages
                    </h2>
                    {/* <span className="hidden sm:inline text-[11px] text-muted truncate">
                      Private Alma workspace
                    </span> */}
                  </div>

                  {/* Student Dropover Selector if multiple paired mentors */}
                  {drawerData?.role === "student" &&
                    drawerData.mentorships.length > 1 && (
                      <div ref={studentMenuRef} className="relative">
                        <button
                          type="button"
                          onClick={() => setIsStudentMenuOpen((v) => !v)}
                          aria-haspopup="listbox"
                          aria-expanded={isStudentMenuOpen}
                          className="inline-flex items-center gap-2 rounded-full border border-[#E6DDD0] bg-white hover:border-deep/30 px-3 py-1.5 text-xs font-medium text-deep transition-all cursor-pointer"
                        >
                          <span className="truncate max-w-[140px]">
                            {activeStudentMentorship?.mentor.name || "Select mentor"}
                          </span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-muted transition-transform duration-150 ${
                              isStudentMenuOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {isStudentMenuOpen && (
                          <div
                            role="listbox"
                            aria-label="Select mentor chat"
                            className="alma-pop-in absolute left-0 mt-1.5 w-64 rounded-2xl border border-[#E6DDD0] bg-white p-1.5 shadow-xl z-50"
                          >
                            {drawerData.mentorships.map((m) => {
                              const active =
                                m.mentorshipId ===
                                activeStudentMentorship?.mentorshipId;
                              return (
                                <button
                                  key={m.mentorshipId}
                                  type="button"
                                  role="option"
                                  aria-selected={active}
                                  onClick={() =>
                                    handleSelectStudentMentorship(m.mentorshipId)
                                  }
                                  className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                                    active
                                      ? "bg-[#FAF4EC] text-primary-700"
                                      : "hover:bg-[#FAF6F0] text-deep"
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    {m.mentor.avatarUrl ? (
                                      <div className="relative w-7 h-7 rounded-full overflow-hidden border border-[#E6DDD0] shrink-0">
                                        <Image
                                          src={m.mentor.avatarUrl}
                                          alt={m.mentor.name}
                                          fill
                                          sizes="28px"
                                          className="object-cover"
                                        />
                                      </div>
                                    ) : (
                                      <div className="w-7 h-7 rounded-full bg-[#EFE7DA] border border-[#E6DDD0] flex items-center justify-center text-[10px] font-serif font-medium text-deep shrink-0">
                                        {m.mentor.name.slice(0, 2).toUpperCase()}
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <p className="text-xs font-medium text-deep truncate">
                                        {m.mentor.name}
                                      </p>
                                      <p className="text-[11px] text-muted truncate">
                                        {m.mentor.company}
                                      </p>
                                    </div>
                                  </div>
                                  {active && (
                                    <Check className="w-3.5 h-3.5 text-primary-600 shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsMaximized((prev) => !prev)}
                    aria-label={isMaximized ? "Restore split pane" : "Maximize chat pane"}
                    title={isMaximized ? "Split half-screen" : "Maximize chat pane"}
                    className="hidden md:inline-flex px-3 py-1.5 rounded-full border border-[#E6DDD0] bg-[#FAF6F0] hover:bg-white text-xs font-medium text-deep items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {isMaximized ? (
                      <>
                        <Minimize2 className="w-3.5 h-3.5 text-muted" />
                        <span>Split view</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5 text-muted" />
                        <span>Maximize</span>
                      </>
                    )}
                  </button>

                  {fullScreenHref && (
                    <Link
                      href={fullScreenHref}
                      prefetch={false}
                      onClick={closeChat}
                      className="px-3 py-1.5 rounded-full border border-[#E6DDD0] bg-[#FAF6F0] hover:bg-white text-xs font-medium text-deep inline-flex items-center gap-1.5 transition-colors"
                      title="Open dedicated chat route"
                    >
                      <ExternalLink className="w-3 h-3 text-muted" />
                      <span className="hidden sm:inline">Full page</span>
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={closeChat}
                    aria-label="Close messages drawer"
                    className="p-2 rounded-full border border-[#E6DDD0] bg-white hover:bg-[#FAF6F0] text-deep transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Drawer Live Body */}
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                {isLoading ? (
                  <div
                    aria-busy="true"
                    aria-label="Loading messages"
                    className="alma-skeleton-root p-6 space-y-4"
                  >
                    <div className="alma-sk-bone h-10 w-2/3 rounded-xl" />
                    <div className="alma-sk-bone alma-sk-bone-soft h-24 w-full rounded-2xl" />
                    <div className="alma-sk-bone h-24 w-4/5 ml-auto rounded-2xl" />
                    <div className="alma-sk-bone alma-sk-bone-soft h-20 w-2/3 rounded-2xl" />
                  </div>
                ) : error ? (
                  <div className="m-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                ) : drawerData?.role === "mentor" ? (
                  <MentorChatWorkspace
                    initialMentees={drawerData.mentees}
                    currentUserId={drawerData.currentUserId}
                    initialSelectedMentorshipId={target.mentorshipId}
                    initialSelectedStudentId={target.menteeId}
                    initialSelectedMessages={drawerData.initialSelectedMessages}
                    initialSelectedMessagesMentorshipId={
                      drawerData.initialSelectedMessagesMentorshipId
                    }
                    initialOfficerBroadcasts={drawerData.officerBroadcasts}
                    compactDrawer
                  />
                ) : drawerData?.role === "student" && activeStudentMentorship ? (
                  <StudentChatView
                    key={activeStudentMentorship.mentorshipId}
                    mentorshipId={activeStudentMentorship.mentorshipId}
                    mentor={activeStudentMentorship.mentor}
                    currentUserId={drawerData.currentUserId}
                    initialMessages={
                      studentMessagesByMentorship[
                        activeStudentMentorship.mentorshipId
                      ] ?? activeStudentMentorship.initialMessages
                    }
                    isLoading={
                      loadingStudentMentorshipId ===
                      activeStudentMentorship.mentorshipId
                    }
                    initialOfficerBroadcasts={drawerData.officerBroadcasts}
                    compactDrawer
                  />
                ) : drawerData?.role === "student" ? (
                  <div className="m-6 p-6 rounded-2xl bg-white border border-[#E6DDD0] text-center space-y-3">
                    <h3 className="text-lg font-medium font-serif text-deep">
                      No active mentorship chat yet
                    </h3>
                    <p className="text-xs text-body leading-relaxed">
                      Direct messaging unlocks automatically once a mentor accepts your introduction request.
                    </p>
                    <Link
                      href="/student/mentors"
                      onClick={closeChat}
                      className="inline-block px-5 py-2 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium transition-colors"
                    >
                      Find a mentor
                    </Link>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </ChatDrawerContext.Provider>
  );
}
