"use client";

import React, { useEffect, useState, useTransition } from "react";
import Image from "next/image";
import {
  X,
  Check,
  Clock,
  Loader2,
  ExternalLink,
  Lock,
} from "lucide-react";
import {
  getMentorPublicProfile,
  type MentorPublicProfileViewData,
} from "@/actions/profile";
import { requestMentorship } from "@/actions/mentorship";
import { ModalPortal } from "@/components/shared/modal-portal";
import { useToast } from "@/components/shared/toast-provider";
import { sortExperienceDescending } from "@/lib/utils/profile-view";
import type { Mentor } from "./mentor-card";

function formatExperienceDate(dateVal?: string | Date | null): string {
  if (!dateVal) return "";
  if (dateVal instanceof Date) {
    return isNaN(dateVal.getTime())
      ? ""
      : dateVal.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }
  const str = String(dateVal).trim();
  if (!str) return "";
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    if (/^\d{4}$/.test(str)) {
      return str;
    }
    return parsed.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }
  return str;
}

interface MentorPublicProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  mentor: Mentor | null;
  onRequestSent?: (mentorId: string) => void;
  viewerMode?: "student" | "officer";
  prefetchedProfile?: MentorPublicProfileViewData | null;
  officerMeta?: {
    email?: string;
    verificationStatus?: string;
    isVerified?: boolean;
    pausedByOfficerReason?: string | null;
  };
}

export function MentorPublicProfileModal({
  isOpen,
  onClose,
  mentor,
  onRequestSent,
  viewerMode = "student",
  prefetchedProfile,
  officerMeta,
}: MentorPublicProfileModalProps) {
  const { showToast } = useToast();
  const [profile, setProfile] = useState<MentorPublicProfileViewData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [message, setMessage] = useState<string>("");
  const [isPending, startTransition] = useTransition();
  const [isSent, setIsSent] = useState<boolean>(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || !mentor) {
      setProfile(null);
      return;
    }

    setAvatarFailed(false);

    if (viewerMode === "officer") {
      setProfile(prefetchedProfile ?? null);
      setLoading(false);
      setFetchError(null);
      return;
    }

    setIsSent(mentor.hasPendingRequest || false);

    let savedDraft = "";
    if (typeof window !== "undefined") {
      try {
        const draftKey = `alma_draft_intro_${mentor.mentorId || mentor.id}`;
        savedDraft = localStorage.getItem(draftKey) || "";
      } catch {
        // Ignore storage read errors
      }
    }
    setMessage(savedDraft);
    setLoading(true);
    setFetchError(null);

    let isMounted = true;
    getMentorPublicProfile(mentor.mentorId)
      .then((res) => {
        if (!isMounted) return;
        if (res.success && res.profile) {
          setProfile(res.profile);
        } else {
          setFetchError(res.error || "Could not load mentor profile.");
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setFetchError(
          err instanceof Error ? err.message : "Failed to load mentor profile."
        );
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, mentor, viewerMode, prefetchedProfile]);

  if (!isOpen || !mentor) return null;

  const displayName = profile?.name || mentor.name;
  const resolvedAvatarUrl = profile?.avatarUrl || mentor.avatarUrl;
  const showAvatarPhoto = Boolean(resolvedAvatarUrl && !avatarFailed);
  const initials = displayName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const remainingSpots =
    profile?.capacity?.remainingSpots ?? mentor.capacity?.remainingSpots ?? 1;
  const isAtCapacity = remainingSpots <= 0;
  const isConnected = Boolean(mentor.hasActiveMentorship);
  const fitPercent = Math.round(
    mentor.matchScore <= 1 ? mentor.matchScore * 100 : mentor.matchScore
  );

  const handleMessageChange = (val: string) => {
    setMessage(val);
    if (typeof window !== "undefined" && mentor) {
      try {
        const draftKey = `alma_draft_intro_${mentor.mentorId || mentor.id}`;
        if (val.trim()) {
          localStorage.setItem(draftKey, val);
        } else {
          localStorage.removeItem(draftKey);
        }
      } catch {
        // Ignore storage quota errors
      }
    }
  };

  const handleSendRequest = () => {
    if (isPending || isSent) return;
    const trimmed = message.trim();
    if (!trimmed) {
      showToast({
        variant: "error",
        message: "Please write a short introduction note before sending.",
      });
      return;
    }

    startTransition(async () => {
      try {
        const result = await requestMentorship(mentor.mentorId, trimmed);
        if (result.success) {
          setIsSent(true);
          if (typeof window !== "undefined") {
            try {
              localStorage.removeItem(`alma_draft_intro_${mentor.mentorId || mentor.id}`);
            } catch {
              // Ignore
            }
          }
          showToast({
            variant: "success",
            title: "Introduction sent",
            message: `${displayName} has been notified of your request.`,
          });
          if (onRequestSent) {
            onRequestSent(mentor.mentorId);
          }
        } else {
          showToast({
            variant: "error",
            message: result.error || "Unable to send request. Please try again.",
          });
        }
      } catch {
        showToast({
          variant: "error",
          message: "Network error while sending request. Please try again.",
        });
      }
    });
  };

  const skillsList =
    (profile?.skills || []).length > 0
      ? profile!.skills
      : mentor.expertiseTags.map((t) => ({ name: t, endorsements: 1 }));

  const topicChips = Array.from(
    new Set([
      ...(profile?.topicsCanMentor || []),
      ...(profile?.skillsCanTeach || []),
      ...(profile?.expertiseTags || mentor.expertiseTags || []),
    ])
  ).filter(Boolean);

  const activeMenteesCount =
    profile?.capacity?.activeMentees ?? mentor.capacity?.activeMentees ?? 0;
  const maxMenteesCount =
    profile?.capacity?.maxMentees ?? mentor.capacity?.maxMentees ?? Math.max(remainingSpots, 1);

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
          aria-label={`Alumni mentor dossier: ${displayName}`}
          className="alma-pop-in relative w-full max-w-4xl bg-[#FAF6F0] rounded-2xl border border-[#E6DDD0] shadow-[0_28px_80px_-20px_rgba(34,20,43,0.28)] overflow-hidden my-auto z-10 flex flex-col max-h-[92vh]"
        >
          {/* Minimal Modal Chrome */}
          <div className="px-6 py-3.5 bg-white border-b border-[#E6DDD0] flex items-center justify-between gap-4 shrink-0">
            <span className="text-xs font-medium text-muted">
              Alumni Mentor Profile
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full text-muted hover:text-deep hover:bg-[#FAF6F0] transition-colors cursor-pointer"
              title="Close (Esc)"
              aria-label="Close profile dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="alma-scroll flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            {loading ? (
              <div className="py-24 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-6 h-6 text-primary-600 animate-spin" />
                <p className="text-xs text-muted">
                  Loading mentor profile...
                </p>
              </div>
            ) : fetchError && !profile ? (
              <div className="bg-white rounded-2xl border border-[#E6DDD0] p-8 text-center space-y-2">
                <p className="font-serif text-lg font-medium text-deep">
                  Unable to load mentor profile
                </p>
                <p className="text-xs text-muted">{fetchError}</p>
              </div>
            ) : (
              <>
                {/* 1. Unified Identity Header & Match Rationale */}
                <section className="bg-white rounded-2xl border border-[#E6DDD0] p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="relative w-16 h-16 rounded-full overflow-hidden border border-[#E6DDD0] bg-[#EFE7DA] flex items-center justify-center font-serif text-lg font-medium text-deep shrink-0">
                        {showAvatarPhoto ? (
                          <Image
                            src={resolvedAvatarUrl!}
                            alt={displayName}
                            fill
                            sizes="64px"
                            className="object-cover"
                            onError={() => setAvatarFailed(true)}
                          />
                        ) : (
                          initials
                        )}
                      </div>

                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <h2 className="font-serif text-2xl font-medium text-deep leading-tight">
                            {displayName}
                          </h2>
                          {viewerMode === "officer" && officerMeta && !officerMeta.isVerified ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#FAF4EC] border border-[#E6DDD0] text-primary-700 text-[11px] font-medium capitalize">
                              {officerMeta.verificationStatus || "Pending"} verification
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-primary-700">
                              Alumni mentor
                            </span>
                          )}
                        </div>

                        <p className="text-sm text-body">
                          {profile?.jobTitle || mentor.jobTitle} &middot;{" "}
                          <span className="font-medium text-deep">
                            {profile?.company || mentor.company}
                          </span>
                        </p>

                        <p className="text-xs text-muted">
                          {profile?.department || profile?.industry || mentor.industry} &middot; Class of{" "}
                          {profile?.graduationYear || 2020}
                          {profile?.yearsOfExperience
                            ? ` · ${profile.yearsOfExperience}+ yrs exp`
                            : ""}
                          {viewerMode === "officer" && officerMeta?.email
                            ? ` · ${officerMeta.email}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    {/* Symmetrical Quick Readout */}
                    <div className="flex items-center gap-5 sm:text-right shrink-0 tabular-nums border-t sm:border-t-0 pt-3 sm:pt-0 border-[#EFE7DA]">
                      {viewerMode !== "officer" && (
                        <div>
                          <span className="block font-serif text-xl font-medium text-primary-700 leading-none">
                            {fitPercent}%
                          </span>
                          <span className="block text-[11px] text-muted mt-1">
                            match fit
                          </span>
                        </div>
                      )}
                      <div>
                        <span className="block font-serif text-xl font-medium text-deep leading-none">
                          {profile?.capacity?.acceptingRequests === false
                            ? "Paused"
                            : isAtCapacity
                            ? "Full"
                            : `${remainingSpots}`}
                        </span>
                        <span className="block text-[11px] text-muted mt-1">
                          {profile?.capacity?.acceptingRequests === false
                            ? "intake paused"
                            : isAtCapacity
                            ? "at capacity"
                            : `${remainingSpots === 1 ? "seat" : "seats"} open`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {viewerMode !== "officer" && mentor.matchRationale && (
                    <div className="pt-4 border-t border-[#EFE7DA]">
                      <p className="border-l-2 border-primary-600 pl-3.5 text-sm text-deep/90 leading-relaxed">
                        {mentor.matchRationale}
                      </p>
                    </div>
                  )}
                </section>

                {/* 2. Symmetrical Two-Column Dossier (Height-Balanced) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:items-stretch">
                  {/* Left Column (7 cols): Single Consolidated Hairline Dossier */}
                  <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E6DDD0] divide-y divide-[#EFE7DA] flex flex-col">
                    {/* About & Headline */}
                    <section className="p-5 sm:p-6 space-y-2">
                      <h3 className="font-serif text-base font-medium text-deep">
                        About &amp; mentoring approach
                      </h3>
                      {profile?.headline &&
                        profile.headline !== `${profile.jobTitle} at ${profile.company}` && (
                          <p className="text-xs sm:text-sm font-medium text-deep/90">
                            {profile.headline}
                          </p>
                        )}
                      <p className="text-xs sm:text-sm text-body leading-relaxed whitespace-pre-line">
                        {profile?.bio ||
                          profile?.headline ||
                          "Dedicated alumni mentor helping students navigate engineering craft, career decisions, and long-term growth."}
                      </p>
                    </section>

                    {/* Mentoring Format & Availability Snapshot */}
                    <section className="p-5 sm:p-6 space-y-3">
                      <h3 className="font-serif text-base font-medium text-deep">
                        Mentoring format &amp; schedule
                      </h3>
                      <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs">
                        <div>
                          <span className="text-muted block">Preferred cadence</span>
                          <span className="font-medium text-deep mt-0.5 block capitalize">
                            {profile?.preferredSessionFrequency || "Flexible check-ins"}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted block">Active cohort capacity</span>
                          <span className="font-medium text-deep mt-0.5 block tabular-nums">
                            {activeMenteesCount} of {maxMenteesCount} mentees active
                          </span>
                        </div>
                        <div>
                          <span className="text-muted block">Availability window</span>
                          <span className="font-medium text-deep mt-0.5 block">
                            {profile?.availabilitySummary || "Flexible online schedule"}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted block">Primary domain</span>
                          <span className="font-medium text-deep mt-0.5 block">
                            {profile?.industry || mentor.industry}
                            {profile?.yearsOfExperience
                              ? ` · ${profile.yearsOfExperience}+ yrs`
                              : ""}
                          </span>
                        </div>
                      </div>
                    </section>

                    {/* Focus Areas & Topics */}
                    {((profile?.mentorshipAreas || []).length > 0 || topicChips.length > 0) && (
                      <section className="p-5 sm:p-6 space-y-3.5 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-serif text-base font-medium text-deep">
                            Mentorship focus areas
                          </h3>
                          <span className="text-xs text-muted tabular-nums">
                            {(profile?.mentorshipAreas || []).length} areas
                          </span>
                        </div>

                        {(profile?.mentorshipAreas || []).length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5">
                            {profile?.mentorshipAreas.map((area, idx) => (
                              <div key={idx} className="space-y-1">
                                <h4 className="text-xs font-medium text-deep">
                                  {area.title}
                                </h4>
                                {area.description && (
                                  <p className="text-xs text-muted leading-relaxed">
                                    {area.description}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {topicChips.length > 0 && (
                          <div className="pt-2 flex flex-wrap gap-1.5">
                            {topicChips.slice(0, 8).map((topic) => (
                              <span
                                key={topic}
                                className="px-2.5 py-1 rounded-full bg-[#FAF6F0] border border-[#E6DDD0] text-[11px] font-medium text-body"
                              >
                                {topic}
                              </span>
                            ))}
                          </div>
                        )}
                      </section>
                    )}

                    {/* Experience */}
                    {(profile?.experience || []).length > 0 && (
                      <section className="p-5 sm:p-6 space-y-4">
                        <h3 className="font-serif text-base font-medium text-deep">
                          Experience
                        </h3>

                        <div className="space-y-4">
                          {sortExperienceDescending(profile?.experience || []).map((exp, idx) => (
                            <div
                              key={`${exp.company}-${exp.role}-${String(exp.startDate ?? "")}-${idx}`}
                              className="space-y-1.5 pb-4 last:pb-0 border-b last:border-b-0 border-[#EFE7DA]"
                            >
                              <div className="flex items-baseline justify-between gap-3 flex-wrap">
                                <h4 className="text-sm font-medium text-deep">
                                  {exp.role}
                                </h4>
                                {(exp.startDate || exp.endDate) && (
                                  <span className="text-xs text-muted tabular-nums shrink-0">
                                    {formatExperienceDate(exp.startDate)} &ndash;{" "}
                                    {exp.endDate
                                      ? formatExperienceDate(exp.endDate)
                                      : "Present"}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-body">
                                <span className="font-medium text-deep">{exp.company}</span>
                                {exp.type ? ` · ${exp.type}` : ""}
                                {exp.location ? ` · ${exp.location}` : ""}
                              </p>

                              {exp.bullets && exp.bullets.length > 0 && (
                                <ul className="pt-1 space-y-1 text-xs text-body pl-4 list-disc marker:text-[#CBBBA4]">
                                  {exp.bullets.map((b, bIdx) => (
                                    <li key={bIdx} className="leading-relaxed">
                                      {b}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          ))}
                        </div>
                      </section>
                    )}

                    {/* Featured Work */}
                    {(profile?.featuredWork || []).length > 0 && (
                      <section className="p-5 sm:p-6 space-y-3.5">
                        <h3 className="font-serif text-base font-medium text-deep">
                          Selected work
                        </h3>
                        <div className="space-y-3">
                          {profile?.featuredWork.map((item, idx) => (
                            <div
                              key={idx}
                              className="pb-3 last:pb-0 border-b last:border-b-0 border-[#EFE7DA] space-y-1"
                            >
                              <div className="flex items-baseline justify-between gap-3">
                                <h4 className="text-xs sm:text-sm font-medium text-deep">
                                  {item.title}
                                </h4>
                                {item.link && /^https?:\/\//i.test(item.link) && (
                                  <a
                                    href={item.link}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs font-medium text-primary-700 hover:underline underline-offset-4 inline-flex items-center gap-1 shrink-0"
                                  >
                                    <span>View</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                              {item.description && (
                                <p className="text-xs text-muted leading-relaxed">
                                  {item.description}
                                </p>
                              )}
                              {item.tags && item.tags.length > 0 && (
                                <p className="text-[11px] text-muted pt-0.5">
                                  {item.tags.join(" · ")}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </section>
                    )}
                  </div>

                  {/* Right Column (5 cols): Intro Request + Track Record */}
                  <div className="lg:col-span-5 flex flex-col gap-5">
                    {viewerMode === "officer" ? (
                      <section className="bg-white rounded-2xl border border-[#E6DDD0] p-5 sm:p-6 space-y-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-serif text-base font-medium text-deep">
                            Governance summary
                          </h3>
                          <span className="text-xs text-muted tabular-nums">
                            {profile?.capacity?.activeMentees ?? 0} /{" "}
                            {profile?.capacity?.maxMentees ?? 3} active
                          </span>
                        </div>

                        {officerMeta?.pausedByOfficerReason ? (
                          <div className="border-l-2 border-rose-500 pl-3 py-0.5 text-xs text-rose-900 space-y-1">
                            <p className="font-medium">Intake paused by Alumni Office</p>
                            <p className="text-rose-800">{officerMeta.pausedByOfficerReason}</p>
                          </div>
                        ) : (
                          <p className="text-xs text-body leading-relaxed">
                            Intake:{" "}
                            <strong className="font-medium text-deep">
                              {profile?.capacity?.acceptingRequests !== false
                                ? "Accepting new mentees"
                                : "Paused by mentor"}
                            </strong>
                            {" · "}Status:{" "}
                            <strong className="font-medium text-deep capitalize">
                              {officerMeta?.verificationStatus || "verified"}
                            </strong>
                          </p>
                        )}
                      </section>
                    ) : (
                      <section className="bg-white rounded-2xl border border-[#E6DDD0] p-5 sm:p-6 space-y-3.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-serif text-base font-medium text-deep">
                            {isConnected ? "Connected" : "Request introduction"}
                          </h3>
                          <span className="text-xs text-muted tabular-nums">
                            {isAtCapacity
                              ? "At capacity"
                              : `${remainingSpots} ${remainingSpots === 1 ? "seat" : "seats"} open`}
                          </span>
                        </div>

                        {isConnected ? (
                          <div className="py-4 px-3 rounded-xl bg-[#FAF4EC] border border-[#E6DDD0] text-center space-y-1">
                            <Check className="w-4 h-4 text-primary-700 mx-auto" />
                            <p className="text-xs font-medium text-deep">
                              Connected
                            </p>
                            <p className="text-[11px] text-muted">
                              You are actively paired with this mentor.
                            </p>
                          </div>
                        ) : isSent ? (
                          <div className="py-4 px-3 rounded-xl bg-[#FAF4EC] border border-[#E6DDD0] text-center space-y-1">
                            <Check className="w-4 h-4 text-primary-700 mx-auto" />
                            <p className="text-xs font-medium text-deep">
                              Introduction sent
                            </p>
                            <p className="text-[11px] text-muted">
                              Track status from your student dashboard.
                            </p>
                          </div>
                        ) : isAtCapacity ? (
                          <div className="py-4 px-3 rounded-xl bg-[#FAF6F0] border border-[#E6DDD0] text-center space-y-1">
                            <Clock className="w-4 h-4 text-muted mx-auto" />
                            <p className="text-xs font-medium text-deep">
                              At capacity right now
                            </p>
                            <p className="text-[11px] text-muted">
                              This mentor is currently guiding their maximum cohort.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs">
                                <label htmlFor="mentor-intro-note" className="font-medium text-deep">
                                  Your intro note
                                </label>
                                {message.trim().length > 0 && (
                                  <span className="text-[11px] text-muted">
                                    Draft saved
                                  </span>
                                )}
                              </div>
                              <textarea
                                id="mentor-intro-note"
                                value={message}
                                onChange={(e) => handleMessageChange(e.target.value)}
                                placeholder={`Hi ${displayName.split(" ")[0]}, I'd appreciate guidance on ${mentor.industry} and ${mentor.expertiseTags[0] || "career growth"}...`}
                                rows={4}
                                maxLength={1000}
                                className="w-full bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl p-3 text-xs text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600 transition-colors resize-none leading-relaxed"
                              />
                            </div>

                            <div className="flex items-center justify-between gap-3">
                              <span className="text-[11px] text-muted tabular-nums">
                                {message.length}/1000
                              </span>
                              <button
                                type="button"
                                onClick={handleSendRequest}
                                disabled={isPending}
                                className="min-h-[38px] px-5 py-2 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                              >
                                {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                <span>{isPending ? "Sending..." : "Send request"}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </section>
                    )}

                    {/* Consolidated Track Record, Skills & Privacy */}
                    <section className="bg-white rounded-2xl border border-[#E6DDD0] p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-4">
                        <h3 className="font-serif text-base font-medium text-deep">
                          Track record &amp; expertise
                        </h3>

                        <div className="grid grid-cols-2 divide-x divide-[#EFE7DA] rounded-xl border border-[#EFE7DA] bg-[#FCF9F4] py-3">
                          <div className="text-center px-2">
                            <span className="block font-serif text-xl font-medium text-deep tabular-nums">
                              {profile?.totalMentees ?? 0}
                            </span>
                            <span className="text-[11px] text-muted">
                              Mentees guided
                            </span>
                          </div>
                          <div className="text-center px-2">
                            <span className="block font-serif text-xl font-medium text-deep tabular-nums">
                              {profile?.sessionsCompleted ?? 0}
                            </span>
                            <span className="text-[11px] text-muted">
                              Sessions held
                            </span>
                          </div>
                        </div>

                        {skillsList.length > 0 && (
                          <div className="space-y-2 pt-1">
                            <p className="text-xs font-medium text-deep">
                              Core skills
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {skillsList.map((s) => (
                                <span
                                  key={s.name}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FCF9F4] border border-[#E6DDD0] text-[11px] font-medium text-deep"
                                >
                                  <span>{s.name}</span>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-[#EFE7DA] space-y-1.5 text-[11px] text-muted leading-relaxed">
                        <p className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>Typically responds within 24–48 hours</span>
                        </p>
                        <p className="flex items-start gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-primary-700 shrink-0 mt-0.5" />
                          <span>
                            {viewerMode === "officer"
                              ? "Governed under institutional verification and capacity policies."
                              : "Personal contact details remain shielded inside Alma."}
                          </span>
                        </p>
                      </div>
                    </section>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Minimal Footer */}
          <div className="px-6 py-3 bg-white border-t border-[#E6DDD0] flex items-center justify-between text-xs text-muted shrink-0">
            <span>Alma Mentorship Network</span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-full border border-[#E6DDD0] text-deep hover:bg-[#FAF6F0] font-medium transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
