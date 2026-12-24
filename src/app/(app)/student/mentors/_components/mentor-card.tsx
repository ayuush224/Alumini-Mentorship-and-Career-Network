"use client";

import React, { useState, useTransition } from "react";
import Image from "next/image";
import {
  Check,
  Clock,
  Loader2,
  X,
} from "lucide-react";
import { requestMentorship } from "@/actions/mentorship";
import { useToast } from "@/components/shared/toast-provider";

export interface Mentor {
  id: string;
  mentorId: string;
  name: string;
  avatarUrl?: string;
  company: string;
  jobTitle: string;
  industry: string;
  expertiseTags: string[];
  capacity?: {
    maxMentees: number;
    activeMentees: number;
    remainingSpots: number;
  };
  matchScore: number;
  matchRationale: string;
  hasPendingRequest?: boolean;
  hasActiveMentorship?: boolean;
}

/**
 * Mask full name to First Name + Last Initial (e.g., "Priya Nair" -> "Priya N.")
 * to respect platform alumni privacy conventions.
 */
function maskName(fullName: string): string {
  if (!fullName) return "Alumni Mentor";
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0];
  const first = parts[0];
  const lastInitial = parts[parts.length - 1][0].toUpperCase();
  return `${first} ${lastInitial}.`;
}

/**
 * Get 2-character initials for avatar
 */
function getInitials(name: string): string {
  if (!name) return "AM";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function MentorCard({
  mentor,
  onViewProfile,
}: {
  mentor: Mentor;
  onViewProfile?: (mentor: Mentor) => void;
}) {
  const { showToast } = useToast();
  const [isExpanded, setIsExpanded] = useState(false);
  const [message, setMessage] = useState("");
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [isSent, setIsSent] = useState(mentor.hasPendingRequest || false);
  const isConnected = Boolean(mentor.hasActiveMentorship);

  const displayName = maskName(mentor.name);
  const initials = getInitials(mentor.name);
  const showPhoto = Boolean(mentor.avatarUrl && !avatarFailed);
  const visibleTags = mentor.expertiseTags.slice(0, 3);
  const extraTagsCount = Math.max(0, mentor.expertiseTags.length - 3);
  const remainingSpots = mentor.capacity?.remainingSpots ?? 1;
  const isAtCapacity = remainingSpots <= 0;

  const handleSendRequest = () => {
    const trimmed = message.trim();
    if (!trimmed) {
      showToast({
        variant: "error",
        message: "Please write a short introduction note for the mentor.",
      });
      return;
    }

    startTransition(async () => {
      const result = await requestMentorship(mentor.mentorId, trimmed);
      if (result.success) {
        setIsSent(true);
        setIsExpanded(false);
        showToast({
          variant: "success",
          title: "Introduction sent",
          message: `Your mentorship request to ${mentor.name} has been submitted.`,
        });
      } else {
        showToast({
          variant: "error",
          message: result.error || "Unable to send request. Please try again.",
        });
      }
    });
  };

  const maxSeats = mentor.capacity?.maxMentees ?? Math.max(remainingSpots, 1);
  const occupiedSeats = mentor.capacity?.activeMentees ?? Math.max(0, maxSeats - remainingSpots);
  const fitPercent = Math.round(
    (mentor.matchScore <= 1 ? mentor.matchScore * 100 : mentor.matchScore)
  );

  return (
    <article className="alma-card-interactive bg-white rounded-2xl border border-[#E6DDD0] hover:border-[#CBBBA4] p-6 sm:p-7 shadow-[0_1px_2px_rgba(34,20,43,0.03)] flex flex-col justify-between gap-5">
      <div className="space-y-4">
        {/* Tier 1: Identity & Match Fit */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {onViewProfile ? (
              <button
                type="button"
                onClick={() => onViewProfile(mentor)}
                className="relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full ring-1 ring-[#E6DDD0] bg-[#EFE7DA] text-sm font-serif font-medium text-deep transition-colors hover:ring-deep/30"
                title={`View ${mentor.name}'s profile`}
              >
                {showPhoto ? (
                  <Image
                    src={mentor.avatarUrl!}
                    alt={mentor.name}
                    fill
                    sizes="48px"
                    className="object-cover"
                    onError={() => setAvatarFailed(true)}
                  />
                ) : (
                  initials
                )}
              </button>
            ) : (
              <div className="relative w-12 h-12 rounded-full overflow-hidden bg-[#EFE7DA] ring-1 ring-[#E6DDD0] flex items-center justify-center text-deep font-serif font-medium text-sm shrink-0">
                {showPhoto ? (
                  <Image
                    src={mentor.avatarUrl!}
                    alt={mentor.name}
                    fill
                    sizes="48px"
                    className="object-cover"
                    onError={() => setAvatarFailed(true)}
                  />
                ) : (
                  initials
                )}
              </div>
            )}

            <div className="min-w-0">
              {onViewProfile ? (
                <button
                  type="button"
                  onClick={() => onViewProfile(mentor)}
                  className="cursor-pointer text-left text-xl font-medium font-serif leading-snug tracking-tight text-deep transition-colors hover:text-primary-700 truncate block max-w-full"
                  title={`View ${mentor.name}'s profile`}
                >
                  {mentor.name || displayName}
                </button>
              ) : (
                <h3 className="font-medium font-serif text-deep text-xl tracking-tight leading-snug truncate">
                  {mentor.name || displayName}
                </h3>
              )}
              <p className="text-xs text-body mt-0.5 truncate">
                {mentor.jobTitle} · <span className="font-medium text-deep">{mentor.company}</span>
              </p>
            </div>
          </div>

          <div className="text-right shrink-0 tabular-nums">
            <span className="font-serif text-lg font-medium text-primary-700 leading-none block">
              {fitPercent}%
            </span>
            <span className="text-[11px] text-muted mt-1 block">match</span>
          </div>
        </div>

        {/* Tier 2: Why This Match */}
        <p className="text-sm text-deep/90 leading-relaxed">
          {mentor.matchRationale}
        </p>

        {/* Tier 3: Clean Domain & Expertise List (No boxed pill cloud) */}
        {visibleTags.length > 0 && (
          <p className="text-xs text-muted leading-relaxed">
            {[mentor.industry, ...visibleTags].filter(Boolean).join(" · ")}
            {extraTagsCount > 0 ? ` +${extraTagsCount} more` : ""}
          </p>
        )}
      </div>

      {/* Bottom Area: Bandwidth & Clear Action Split */}
      <div className="pt-4 border-t border-[#EFE7DA]">
        <div className="flex items-center justify-between text-xs text-body mb-4 tabular-nums">
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex items-center gap-1" aria-hidden="true">
              {Array.from({ length: Math.min(Math.max(maxSeats, 1), 6) }).map((_, idx) => (
                <span
                  key={idx}
                  className={`w-2 h-2 rounded-[2px] ${
                    idx < occupiedSeats
                      ? "bg-deep/25"
                      : "bg-primary-600"
                  }`}
                />
              ))}
            </span>
            <span className={isAtCapacity ? "text-muted font-medium" : "text-deep font-medium"}>
              {isAtCapacity
                ? `Roster full (${occupiedSeats}/${maxSeats})`
                : `${remainingSpots} of ${maxSeats} ${remainingSpots === 1 ? "seat" : "seats"} open`}
            </span>
          </span>
        </div>

        {isExpanded ? (
          <div className="alma-step-enter space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-deep">
                Introduction note
              </label>
              <button
                type="button"
                onClick={() => {
                  setIsExpanded(false);
                }}
                className="text-muted hover:text-deep transition-colors p-0.5 cursor-pointer"
                title="Cancel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={`Hi ${
                displayName.split(" ")[0]
              }, I would love guidance on ${mentor.industry} and developing ${
                visibleTags[0] || "these skills"
              }...`}
              rows={3}
              maxLength={1000}
              className="w-full resize-none rounded-xl border border-[#E6DDD0] bg-[#FAF6F0] p-3 text-xs text-deep placeholder:text-muted transition-colors focus:bg-white focus:border-primary-600 focus:outline-none"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsExpanded(false);
                }}
                disabled={isPending}
                className="py-2 px-3.5 text-xs font-medium text-body hover:text-deep transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSendRequest}
                disabled={isPending}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-primary-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-primary-700 disabled:opacity-60"
              >
                {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isPending ? "Sending..." : "Send request"}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            {onViewProfile ? (
              <button
                type="button"
                onClick={() => onViewProfile(mentor)}
                className="min-h-[36px] text-xs font-medium text-primary-700 hover:text-deep transition-colors cursor-pointer"
              >
                View profile
              </button>
            ) : (
              <div />
            )}

            {isConnected ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-deep">
                <Check className="w-3.5 h-3.5 text-primary-700" />
                <span>Connected</span>
              </span>
            ) : isSent ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-deep">
                <Check className="w-3.5 h-3.5 text-primary-700" />
                <span>Request sent</span>
              </span>
            ) : isAtCapacity ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                <Clock className="w-3.5 h-3.5" />
                <span>At capacity</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setIsExpanded(true)}
                className="px-4 py-2 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                Request intro
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
