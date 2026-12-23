"use client";

import React, { useState } from "react";
import {
  Circle,
  Users,
  Lock,
  Trash2,
  Loader2,
  Check,
} from "lucide-react";
import {
  PollItem,
  votePollAction,
  closePollAction,
  deleteBroadcastAction,
} from "@/actions/broadcast";
import { PollVotersModal } from "./poll-voters-modal";
import { useToast } from "./toast-provider";

export interface BroadcastPollCardProps {
  broadcastId: string;
  poll: PollItem;
  isMentor: boolean;
  onPollUpdated?: (poll: PollItem) => void;
  onBroadcastDeleted?: (broadcastId: string) => void;
}

export function BroadcastPollCard({
  broadcastId,
  poll,
  isMentor,
  onPollUpdated,
  onBroadcastDeleted,
}: BroadcastPollCardProps) {
  const { showToast } = useToast();
  const [isVoting, setIsVoting] = useState<string | null>(null);
  const [isClosing, setIsClosing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showVotersModal, setShowVotersModal] = useState(false);

  const isClosed = Boolean(poll.isClosed);
  const totalVotes = poll.totalVotes || 0;
  const allowMultiple = Boolean(poll.allowMultipleAnswers);

  const handleVote = async (optionId: string) => {
    if (isMentor || isClosed || isVoting) return;
    setIsVoting(optionId);

    try {
      const res = await votePollAction(broadcastId, optionId);
      if (!res.success || !res.poll) {
        showToast({ variant: "error", message: res.error || "Failed to record vote." });
      } else {
        onPollUpdated?.(res.poll);
      }
    } catch {
      showToast({ variant: "error", message: "Network error while submitting vote." });
    } finally {
      setIsVoting(null);
    }
  };

  const handleClosePoll = async () => {
    if (!isMentor || isClosed || isClosing) return;
    if (!window.confirm("Are you sure you want to end voting for this poll? No further votes will be allowed.")) {
      return;
    }
    setIsClosing(true);

    try {
      const res = await closePollAction(broadcastId);
      if (!res.success) {
        showToast({ variant: "error", message: res.error || "Failed to close poll." });
      } else {
        onPollUpdated?.({ ...poll, isClosed: true });
        showToast({ variant: "info", message: "Poll closed." });
      }
    } catch {
      showToast({ variant: "error", message: "Network error closing poll." });
    } finally {
      setIsClosing(false);
    }
  };

  const handleDeleteBroadcast = async () => {
    if (!isMentor || isDeleting) return;
    if (!window.confirm("Delete this broadcast and its poll? This cannot be undone.")) {
      return;
    }
    setIsDeleting(true);

    try {
      const res = await deleteBroadcastAction(broadcastId);
      if (!res.success) {
        showToast({ variant: "error", message: res.error || "Failed to delete broadcast." });
        setIsDeleting(false);
      } else {
        onBroadcastDeleted?.(broadcastId);
        showToast({ variant: "success", message: "Broadcast deleted." });
      }
    } catch {
      showToast({ variant: "error", message: "Network error deleting broadcast." });
      setIsDeleting(false);
    }
  };

  return (
    <div className="bg-[#FCF9F4] rounded-2xl border border-[#E6DDD0] overflow-hidden transition-all">
      {/* Poll Header */}
      <div className="p-4 sm:p-5 border-b border-[#EFE7DA] space-y-2 bg-white">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-medium uppercase tracking-wider text-primary-700">
            Cohort poll
          </span>

          <div className="flex items-center gap-2">
            {isClosed ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#FAF6F0] text-muted border border-[#E6DDD0]">
                <Lock className="w-3 h-3" />
                <span>Closed</span>
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#FAF4EC] text-primary-700 border border-[#E6DDD0]">
                Open
              </span>
            )}
          </div>
        </div>

        {/* Question */}
        <h4 className="text-base font-medium font-serif text-deep leading-snug">
          {poll.question}
        </h4>

        <div className="flex items-center gap-2 text-xs text-muted flex-wrap tabular-nums">
          <span>{allowMultiple ? "Multiple choices allowed" : "Select one option"}</span>
          <span>&middot;</span>
          <span>
            {totalVotes} {totalVotes === 1 ? "vote" : "votes"}
          </span>
          {isClosed && (
            <>
              <span>&middot;</span>
              <span className="italic">Final results</span>
            </>
          )}
        </div>
      </div>

      {/* Options Stack */}
      <div className="p-4 sm:p-5 space-y-2">
        {poll.options.map((option) => {
          const isSelected = option.hasVoted;
          const pct = option.votePercentage || 0;
          const isThisVoting = isVoting === option.id;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => handleVote(option.id)}
              disabled={isMentor || isClosed || Boolean(isVoting)}
              className={`relative w-full text-left rounded-xl px-3.5 py-3 border transition-all overflow-hidden flex items-center justify-between gap-3 group ${
                isSelected
                  ? "border-primary-600/70 bg-white"
                  : "border-[#E6DDD0] hover:border-deep/30 bg-white"
              } ${
                isMentor || isClosed
                  ? "cursor-default"
                  : "cursor-pointer active:scale-[0.995]"
              }`}
            >
              {/* Animated Progress Fill Bar */}
              <div
                className={`absolute top-0 bottom-0 left-0 transition-all duration-500 ${
                  isSelected ? "bg-[#FAF4EC]" : "bg-[#FAF6F0]"
                }`}
                style={{ width: `${pct}%` }}
              />

              {/* Option Text and Check/Radio indicator */}
              <div className="relative z-10 flex items-center gap-2.5 min-w-0 flex-1">
                <div className="shrink-0">
                  {isThisVoting ? (
                    <Loader2 className="w-4 h-4 text-primary-600 animate-spin" />
                  ) : isSelected ? (
                    <div className="w-5 h-5 rounded-full bg-primary-600 text-white flex items-center justify-center">
                      <Check className="w-3 h-3 stroke-[2.75]" />
                    </div>
                  ) : allowMultiple ? (
                    <div className="w-4 h-4 rounded border border-[#CBBBA4] group-hover:border-deep/50 bg-white transition-colors" />
                  ) : (
                    <Circle className="w-4 h-4 text-[#CBBBA4] group-hover:text-deep/50 transition-colors" />
                  )}
                </div>
                <span
                  className={`text-xs sm:text-sm truncate ${
                    isSelected ? "text-deep font-medium" : "text-body"
                  }`}
                >
                  {option.text}
                </span>
              </div>

              {/* Vote Count & Percentage */}
              <div className="relative z-10 shrink-0 flex items-center gap-2 tabular-nums">
                <span className="text-[11px] text-muted">
                  {option.voteCount}
                </span>
                <span
                  className={`text-xs font-medium px-2 py-0.5 rounded-full border ${
                    isSelected
                      ? "bg-deep text-parchment border-deep"
                      : "bg-[#FAF6F0] text-deep border-[#E6DDD0]"
                  }`}
                >
                  {pct}%
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Poll Footer Controls */}
      <div className="px-4 sm:px-5 py-3 bg-white border-t border-[#EFE7DA] flex items-center justify-between gap-3 text-xs">
        {/* Left: Voter stats or mentor View Votes trigger */}
        <div>
          {isMentor ? (
            <button
              type="button"
              onClick={() => setShowVotersModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E6DDD0] bg-[#FAF6F0] hover:bg-[#FAF4EC] text-deep font-medium transition-colors cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-primary-700" />
              <span>View votes ({totalVotes})</span>
            </button>
          ) : (
            <span className="text-muted text-xs">
              {poll.userVotedOptionIds.length > 0 ? (
                <span className="inline-flex items-center gap-1 text-primary-700 font-medium">
                  <Check className="w-3.5 h-3.5" />
                  <span>Vote recorded</span>
                </span>
              ) : (
                <span>Select an option to vote</span>
              )}
            </span>
          )}
        </div>

        {/* Right: Mentor Close/Delete Actions */}
        {isMentor && (
          <div className="flex items-center gap-2">
            {!isClosed && (
              <button
                type="button"
                onClick={handleClosePoll}
                disabled={isClosing}
                className="px-3 py-1.5 rounded-full border border-[#E6DDD0] hover:bg-[#FAF6F0] text-deep font-medium transition-colors text-xs cursor-pointer disabled:opacity-50"
              >
                {isClosing ? "Closing..." : "Close poll"}
              </button>
            )}
            <button
              type="button"
              onClick={handleDeleteBroadcast}
              disabled={isDeleting}
              className="p-1.5 rounded-full border border-transparent hover:border-rose-200 hover:bg-rose-50 text-muted hover:text-rose-700 transition-colors cursor-pointer disabled:opacity-50"
              title="Delete broadcast"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Voter Details Modal */}
      {showVotersModal && (
        <PollVotersModal
          isOpen={showVotersModal}
          onClose={() => setShowVotersModal(false)}
          poll={poll}
          question={poll.question}
        />
      )}
    </div>
  );
}
