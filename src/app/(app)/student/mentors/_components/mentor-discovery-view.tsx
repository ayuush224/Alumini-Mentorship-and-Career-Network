"use client";

import React, { useState, useEffect, useRef, useCallback, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Search,
  Users,
  ShieldCheck,
  Send,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
} from "lucide-react";
import {
  fetchScoredMentorsAction,
  requestMentorship,
  ScoredMentorCardItem,
} from "@/actions/mentorship";
import { STANDARD_INDUSTRIES } from "@/lib/recommendation/taxonomy";
import { MultiStepModal } from "@/components/shared/multi-step-modal";

const INTRO_REQUEST_STEPS = [
  { id: "note", label: "Intro Note", description: "Outline your goals and focus topics" },
  { id: "confirm", label: "Privacy & Send", description: "Review Alma guidelines and submit" },
];

interface MentorDiscoveryViewProps {
  initialMentors: ScoredMentorCardItem[];
  initialTotal: number;
  initialHasMore: boolean;
  initialPendingCount: number;
  maxPendingAllowed: number;
  initialReachedLimit: boolean;
}

const INDUSTRIES = STANDARD_INDUSTRIES;

export function MentorDiscoveryView({
  initialMentors,
  initialTotal,
  initialHasMore,
  initialPendingCount,
  maxPendingAllowed,
  initialReachedLimit,
}: MentorDiscoveryViewProps) {
  const [mentors, setMentors] = useState<ScoredMentorCardItem[]>(initialMentors);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [total, setTotal] = useState(initialTotal);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [selectedIndustry, setSelectedIndustry] = useState("all");

  // Pending request quota state
  const [pendingCount, setPendingCount] = useState(initialPendingCount);
  const [hasReachedLimit, setHasReachedLimit] = useState(initialReachedLimit);

  // Intro Request Modal
  const [activeMentor, setActiveMentor] = useState<ScoredMentorCardItem | null>(null);
  const [introStep, setIntroStep] = useState(0);
  const [introNote, setIntroNote] = useState("");
  const [isSubmitting, startTransition] = useTransition();
  const [modalFeedback, setModalFeedback] = useState<{
    success?: boolean;
    message?: string;
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (activeMentor) {
      setIntroStep(0);
      setModalFeedback(null);
    }
  }, [activeMentor]);

  // Intersection Observer Sentinel for Infinite Scrolling
  const observerTarget = useRef<HTMLDivElement>(null);

  // Debounced search / filter reload
  const reloadWithFilters = useCallback(
    async (searchTerm: string, industryTerm: string) => {
      setIsLoadingMore(true);
      const res = await fetchScoredMentorsAction({
        page: 1,
        limit: 12,
        search: searchTerm,
        industry: industryTerm,
      });

      if (res.success) {
        setMentors(res.mentors);
        setPage(1);
        setTotal(res.total);
        setHasMore(res.hasMore);
        setPendingCount(res.pendingRequestsCount);
        setHasReachedLimit(res.hasReachedPendingLimit);
      }
      setIsLoadingMore(false);
    },
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      reloadWithFilters(search, selectedIndustry);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, selectedIndustry, reloadWithFilters]);

  // Load next batch on scroll intersection
  const loadNextBatch = useCallback(async () => {
    if (isLoadingMore || !hasMore) return;
    setIsLoadingMore(true);

    const nextPage = page + 1;
    const res = await fetchScoredMentorsAction({
      page: nextPage,
      limit: 12,
      search,
      industry: selectedIndustry,
    });

    if (res.success) {
      setMentors((prev) => [...prev, ...res.mentors]);
      setPage(nextPage);
      setHasMore(res.hasMore);
      setTotal(res.total);
      setPendingCount(res.pendingRequestsCount);
      setHasReachedLimit(res.hasReachedPendingLimit);
    }
    setIsLoadingMore(false);
  }, [isLoadingMore, hasMore, page, search, selectedIndustry]);

  useEffect(() => {
    const target = observerTarget.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !isLoadingMore) {
          loadNextBatch();
        }
      },
      { threshold: 0.1, rootMargin: "200px" }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, isLoadingMore, loadNextBatch]);

  const handleIntroStepChange = (nextStep: number) => {
    setModalFeedback(null);
    if (nextStep > introStep && introStep === 0 && !introNote.trim()) {
      setModalFeedback({
        success: false,
        error: "Please write a brief introduction note before continuing.",
      });
      return;
    }
    setIntroStep(nextStep);
  };

  // Submit Intro Request
  const handleSubmitIntro = () => {
    if (!activeMentor || !introNote.trim() || hasReachedLimit) return;

    setModalFeedback(null);

    startTransition(async () => {
      const res = await requestMentorship(activeMentor.mentorId, introNote.trim());
      if (res.success) {
        setModalFeedback({
          success: true,
          message: res.message || "Request sent successfully!",
        });

        // Update local status flag
        setMentors((prev) =>
          prev.map((m) =>
            m.mentorId === activeMentor.mentorId
              ? { ...m, hasPendingRequest: true }
              : m
          )
        );

        setPendingCount((c) => c + 1);
        if (pendingCount + 1 >= maxPendingAllowed) {
          setHasReachedLimit(true);
        }
      } else {
        setModalFeedback({
          success: false,
          error: res.error || "Failed to send request. Please try again.",
        });
      }
    });
  };

  return (
    <div className="max-w-[1440px] mx-auto space-y-6">
      {/* =====================================================================
          HEADER & EXPLAINABLE MATCHING BANNER
      ====================================================================== */}
      <div className="alma-enter flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E6DDD0]">
        <div>
          <h1 className="text-3xl sm:text-4xl font-semibold font-serif text-deep tracking-tight">
            Verified Alumni Mentors
          </h1>
          <p className="text-sm text-body mt-1.5 max-w-xl">
            Semantic and skill-based hybrid ranking pairs you with verified alumni mentors while enforcing capacity limits.
          </p>
        </div>

        {/* Pending Request Throttling Tracker */}
        <div className="flex items-center gap-3">
          <div
            className={`px-3.5 py-2 rounded-xl border text-xs flex items-center gap-2 ${
              hasReachedLimit
                ? "bg-rose-50 text-rose-800 border-rose-200"
                : "bg-white text-deep border-[#E6DDD0]"
            }`}
          >
            <Clock className={`w-4 h-4 ${hasReachedLimit ? "text-rose-600" : "text-primary-600"}`} />
            <div>
              <span className="font-semibold">Pending Requests: </span>
              <span className="font-mono font-bold tabular-nums">
                {pendingCount} / {maxPendingAllowed}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Throttling Warning Notice if Limit Reached */}
      {hasReachedLimit && (
        <div className="p-4 rounded-2xl bg-[#FAF4EC] border border-[#E6DDD0] text-deep text-xs flex items-start gap-3">
          <AlertCircle className="w-4 h-4 text-primary-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Pending Request Limit Reached ({maxPendingAllowed})</p>
            <p className="text-body mt-0.5">
              To respect mentor time and prevent spam, you can have a maximum of {maxPendingAllowed} active pending requests at once. Please wait for mentors to reply before requesting additional introductions.
            </p>
          </div>
        </div>
      )}

      {/* =====================================================================
          SEARCH & INDUSTRY FILTER CONTROLS
      ====================================================================== */}
      <div className="bg-white rounded-2xl border border-[#E6DDD0] p-4 shadow-[0_1px_2px_rgba(34,20,43,0.04)] space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Search bar */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by mentor name, company, job title, or skill..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-xs text-deep placeholder:text-muted focus:outline-hidden focus:border-primary-600"
            />
          </div>

          {/* Industry pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {INDUSTRIES.map((ind) => (
              <button
                key={ind.value}
                type="button"
                onClick={() => setSelectedIndustry(ind.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  selectedIndustry === ind.value
                    ? "bg-deep text-parchment"
                    : "bg-[#FAF6F0] border border-[#E6DDD0] text-body hover:bg-[#FAF4EC] hover:text-deep"
                }`}
              >
                {ind.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-muted pt-2 border-t border-[#EFE7DA] tabular-nums">
          <span>
            Showing {mentors.length} of {total} available mentors
          </span>
          <span>Sorted by hybrid match score (descending)</span>
        </div>
      </div>

      {/* =====================================================================
          MENTOR CARDS GRID (STEP 2 UI)
      ====================================================================== */}
      {mentors.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {mentors.map((mentor) => {
            const isRequestDisabled =
              hasReachedLimit ||
              mentor.hasPendingRequest ||
              mentor.hasActiveMentorship ||
              mentor.isAtCapacity;

            return (
              <div
                key={mentor.id}
                className="bg-white rounded-2xl border border-stone-200/90 p-5 shadow-xs hover:border-stone-300 transition-all flex flex-col justify-between group"
              >
                <div>
                  {/* Top: Avatar, Name, Company & Verified Alumni Pill */}
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-full overflow-hidden bg-stone-100 border border-stone-200 relative shrink-0">
                        {mentor.avatarUrl ? (
                          <Image
                            src={mentor.avatarUrl}
                            alt={mentor.name}
                            fill
                            className="object-cover"
                            sizes="48px"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center font-bold text-stone-700 text-sm bg-stone-200">
                            {mentor.name
                              .split(" ")
                              .map((n) => n[0])
                              .join("")
                              .slice(0, 2)}
                          </div>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-1.5">
                          <Link
                            href={`/profile/${mentor.mentorId}`}
                            className="font-bold text-stone-900 text-sm hover:text-primary-600 transition-colors"
                          >
                            {mentor.name}
                          </Link>
                          <span title="Verified Alumni">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          </span>
                        </div>
                        <p className="text-xs text-stone-600 font-medium truncate max-w-[180px]">
                          {mentor.jobTitle} &bull; {mentor.company}
                        </p>
                      </div>
                    </div>

                    {/* Match Score Badge */}
                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#FAF4EC] text-deep border border-[#E6DDD0] tabular-nums shrink-0">
                      Match {(mentor.score <= 1 ? mentor.score : mentor.score / 100).toFixed(2)}
                    </span>
                  </div>

                  {/* Headline */}
                  {mentor.headline && (
                    <p className="text-xs text-stone-600 line-clamp-2 mb-3 leading-relaxed">
                      {mentor.headline}
                    </p>
                  )}

                  {/* Match Rationale Pill */}
                  <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/80 mb-3 text-[11px] text-stone-700 leading-snug space-y-1">
                    <div>
                      <span className="font-semibold text-stone-900">Why this match: </span>
                      <span className="text-stone-600">{mentor.rationale}</span>
                    </div>
                    {mentor.compatibleTimes && mentor.compatibleTimes.length > 0 && mentor.compatibleTimes[0] !== "Mutually agreed online time" && (
                      <div className="flex items-center gap-1 text-[10px] text-emerald-800 font-medium">
                        <Clock className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span>Compatible slot: {mentor.compatibleTimes[0]}</span>
                      </div>
                    )}
                  </div>

                  {/* Skills Tag Cloud */}
                  {mentor.expertiseTags && mentor.expertiseTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-4">
                      {mentor.expertiseTags.slice(0, 3).map((tag, tIdx) => (
                        <span
                          key={tIdx}
                          className="px-2 py-0.5 rounded-md bg-stone-100 text-[10px] font-mono text-stone-700 border border-stone-200"
                        >
                          {tag}
                        </span>
                      ))}
                      {mentor.expertiseTags.length > 3 && (
                        <span className="px-1.5 py-0.5 text-[10px] text-stone-400 font-mono">
                          +{mentor.expertiseTags.length - 3}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer: Capacity Spots & Request Intro Action */}
                <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                  <div className="text-[11px] font-mono text-stone-500 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-stone-400" />
                    <span>
                      {mentor.remainingSpots > 0
                        ? `${mentor.remainingSpots} spot${mentor.remainingSpots > 1 ? "s" : ""} open`
                        : "At capacity"}
                    </span>
                  </div>

                  {mentor.hasActiveMentorship ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Active Mentee
                    </span>
                  ) : mentor.hasPendingRequest ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200">
                      <Clock className="w-3.5 h-3.5" />
                      Request Pending
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={isRequestDisabled}
                      onClick={() => {
                        setActiveMentor(mentor);
                        setIntroNote("");
                        setModalFeedback(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 disabled:bg-stone-200 disabled:text-stone-500 disabled:cursor-not-allowed text-white text-xs font-medium transition-colors shadow-2xs"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Request Intro</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E6DDD0] p-8 sm:p-10 text-center max-w-md mx-auto space-y-2 shadow-[0_1px_2px_rgba(34,20,43,0.03)]">
          <h3 className="text-lg font-semibold font-serif text-deep">
            No mentors found
          </h3>
          <p className="text-xs text-body leading-relaxed">
            No verified alumni mentors match your current search or industry filters. Try broadening your criteria.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setSelectedIndustry("all");
              }}
              className="px-4 py-2 rounded-full bg-[#FAF6F0] border border-[#E6DDD0] hover:bg-[#FAF4EC] text-xs font-medium text-deep cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        </div>
      )}

      {/* Infinite Scrolling Sentinel & Loading Indicator */}
      <div ref={observerTarget} className="py-6 text-center">
        {isLoadingMore && (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-stone-200 text-xs text-stone-600 shadow-2xs">
            <Loader2 className="w-4 h-4 animate-spin text-primary-600" />
            <span>Loading next batch of mentors...</span>
          </div>
        )}
        {!hasMore && mentors.length > 0 && (
          <p className="text-xs text-stone-400 font-mono">
            &bull; All available mentors loaded &bull;
          </p>
        )}
      </div>

      {/* Multi-Step Request Intro Modal */}
      <MultiStepModal
        isOpen={Boolean(activeMentor)}
        onClose={() => !isSubmitting && setActiveMentor(null)}
        title={
          activeMentor
            ? `Request introduction to ${activeMentor.name}`
            : "Request mentorship intro"
        }
        subtitle={
          activeMentor
            ? `${activeMentor.jobTitle} · ${activeMentor.company}`
            : undefined
        }
        steps={INTRO_REQUEST_STEPS}
        currentStep={introStep}
        onStepChange={handleIntroStepChange}
        canProceed={!hasReachedLimit && !modalFeedback?.success}
        isSubmitting={isSubmitting}
        submitLabel="Send request"
        onSubmit={handleSubmitIntro}
        error={modalFeedback?.error || null}
        successMessage={modalFeedback?.success ? modalFeedback.message : null}
        maxWidthClass="max-w-lg"
      >
        {activeMentor && introStep === 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-deep">
                Brief introductory note *
              </label>
              <span className="text-[11px] text-muted font-mono tabular-nums">
                {introNote.length} / 1000
              </span>
            </div>
            <textarea
              rows={5}
              required
              maxLength={1000}
              placeholder="Share what career milestone, project architecture, or role preparation you hope to explore together..."
              value={introNote}
              onChange={(e) => setIntroNote(e.target.value)}
              className="w-full p-3.5 bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl text-xs text-deep leading-relaxed focus:bg-white focus:outline-none focus:border-primary-600"
            />
            <div className="flex items-center justify-between text-[11px] text-muted pt-1">
              <span>Be concise and specific about your goals.</span>
              <Link
                href={`/profile/${activeMentor.mentorId}`}
                target="_blank"
                className="text-primary-700 hover:text-deep inline-flex items-center gap-1 font-medium"
              >
                <span>Full profile</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
          </div>
        )}

        {activeMentor && introStep === 1 && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#FAF6F0] border border-[#E6DDD0] space-y-1.5">
              <p className="text-xs font-medium text-muted">
                Introduction preview
              </p>
              <p className="text-xs text-deep leading-relaxed whitespace-pre-wrap">
                &ldquo;{introNote}&rdquo;
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#FAF4EC] border border-[#E6DDD0] text-xs text-body flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-primary-600 shrink-0 mt-0.5" />
              <span>
                Your request is governed by institutional capacity limits. Alumni personal contact details remain strictly private inside Alma.
              </span>
            </div>
          </div>
        )}
      </MultiStepModal>
    </div>
  );
}
