"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, ChevronDown, Loader2, Lock, X } from "lucide-react";
import {
  createFormalGrievance,
  getMyGrievances,
  replyToMyGrievance,
  type GrievanceCategory,
  type GrievanceTicketItem,
} from "@/actions/governance";
import { ModalPortal } from "./modal-portal";

const CATEGORY_LABELS: Record<GrievanceCategory, string> = {
  account_termination: "Account Termination Appeal",
  mentorship_conduct: "Mentorship Conduct",
  technical: "Platform / Technical Issue",
  other: "Other Governance Matter",
};

interface FormalGrievancePanelProps {
  compact?: boolean;
}

export function FormalGrievancePanel({ compact = false }: FormalGrievancePanelProps) {
  const [loading, setLoading] = useState(true);
  const [activeGrievance, setActiveGrievance] =
    useState<GrievanceTicketItem | null>(null);
  const [history, setHistory] = useState<GrievanceTicketItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [viewTab, setViewTab] = useState<"active" | "history">("active");

  const [category, setCategory] =
    useState<Exclude<GrievanceCategory, "account_termination">>(
      "mentorship_conduct"
    );
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const [replyBody, setReplyBody] = useState("");
  const [isReplying, setIsReplying] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await getMyGrievances();
      if (res.success) {
        setActiveGrievance(res.activeGrievance);
        setHistory(res.history);
      } else {
        setErrorMsg(res.error || "Unable to load support cases.");
      }
    } catch {
      setErrorMsg("Network error loading support channel.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreating || activeGrievance) return;

    setIsCreating(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await createFormalGrievance({ category, subject, body });
      if (res.success && res.grievance) {
        setActiveGrievance(res.grievance);
        setSubject("");
        setBody("");
        setSuccessMsg("Submitted to the Alumni Relations Office.");
      } else {
        setErrorMsg(res.error || "Unable to submit case.");
      }
    } catch {
      setErrorMsg("Network error submitting support case.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGrievance || isReplying || activeGrievance.remainingFollowUps <= 0) {
      return;
    }

    setIsReplying(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await replyToMyGrievance({
        grievanceId: activeGrievance.id,
        body: replyBody,
      });
      if (res.success && res.grievance) {
        setActiveGrievance(res.grievance);
        setReplyBody("");
        setSuccessMsg("Follow-up note added.");
      } else {
        setErrorMsg(res.error || "Unable to add follow-up.");
      }
    } catch {
      setErrorMsg("Network error sending follow-up.");
    } finally {
      setIsReplying(false);
    }
  };

  if (loading) {
    return (
      <div className="py-14 flex items-center justify-center gap-2 text-muted text-xs">
        <Loader2 className="w-4 h-4 animate-spin text-primary-600" />
        <span>Loading support channel...</span>
      </div>
    );
  }

  return (
    <div
      className={`space-y-5 ${
        compact ? "" : "flex-1 overflow-y-auto p-5 sm:p-7 bg-white"
      }`}
    >
      {/* Top Bar: Quiet Rule & Optional History Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE7DA] pb-3.5">
        <p className="text-xs text-body">
          One open inquiry at a time · up to 2 follow-up notes per case
        </p>

        {history.length > 0 && (
          <div className="flex items-center gap-4 text-xs">
            <button
              type="button"
              onClick={() => setViewTab("active")}
              className={`pb-1 border-b-2 transition-colors cursor-pointer ${
                viewTab === "active"
                  ? "border-primary-600 text-deep font-medium"
                  : "border-transparent text-muted hover:text-deep"
              }`}
            >
              {activeGrievance ? "Current case" : "New inquiry"}
            </button>
            <button
              type="button"
              onClick={() => setViewTab("history")}
              className={`pb-1 border-b-2 transition-colors cursor-pointer tabular-nums ${
                viewTab === "history"
                  ? "border-primary-600 text-deep font-medium"
                  : "border-transparent text-muted hover:text-deep"
              }`}
            >
              Resolved ({history.length})
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <p className="text-xs font-medium text-primary-700">{successMsg}</p>
      )}

      {viewTab === "history" && history.length > 0 ? (
        <div className="divide-y divide-[#EFE7DA] border-y border-[#EFE7DA]">
          {history.map((item) => (
            <div key={item.id} className="py-4 space-y-2 text-xs">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-serif text-base font-medium text-deep">
                  {item.subject}
                </span>
                <span className="text-primary-700 font-medium shrink-0">
                  Resolved
                </span>
              </div>
              {item.resolutionNote && (
                <p className="text-body leading-relaxed border-l-2 border-[#E6DDD0] pl-3">
                  {item.resolutionNote}
                </p>
              )}
              <p className="text-[11px] text-muted tabular-nums">
                {CATEGORY_LABELS[item.category]} · Closed{" "}
                {new Date(item.resolvedAt || item.updatedAt).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </p>
            </div>
          ))}
        </div>
      ) : activeGrievance ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-primary-700">
                {activeGrievance.status === "under_review"
                  ? "Under office review"
                  : "Open case"}{" "}
                · {CATEGORY_LABELS[activeGrievance.category]}
              </span>
              <h3 className="font-serif text-xl font-medium text-deep mt-0.5">
                {activeGrievance.subject}
              </h3>
            </div>
            <span className="text-xs text-muted tabular-nums">
              {activeGrievance.remainingFollowUps} of 2 follow-ups remaining
            </span>
          </div>

          <div className="divide-y divide-[#EFE7DA] border-y border-[#EFE7DA] max-h-64 overflow-y-auto pr-1">
            {activeGrievance.messages.map((msg, idx) => {
              const isOfficer = msg.senderRole === "officer";
              return (
                <div key={idx} className="py-3.5 space-y-1 text-xs">
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`font-medium ${
                        isOfficer ? "text-primary-700" : "text-deep"
                      }`}
                    >
                      {isOfficer
                        ? `${msg.senderName} · Alumni Office`
                        : `${msg.senderName} · You`}
                    </span>
                    <span className="text-[11px] text-muted tabular-nums">
                      {new Date(msg.createdAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  </div>
                  <p className="text-sm text-body whitespace-pre-wrap leading-relaxed">
                    {msg.body}
                  </p>
                </div>
              );
            })}
          </div>

          {activeGrievance.remainingFollowUps > 0 ? (
            <form onSubmit={handleReply} className="space-y-3">
              <textarea
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                rows={3}
                maxLength={2000}
                placeholder={`Add a follow-up note (${activeGrievance.remainingFollowUps} left)...`}
                className="w-full bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl p-3.5 text-sm text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600 resize-none transition-colors"
                required
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted">
                  A new case opens after this ticket closes.
                </span>
                <button
                  type="submit"
                  disabled={isReplying || replyBody.trim().length < 3}
                  className="px-5 py-2.5 rounded-full bg-deep hover:bg-plum text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
                >
                  {isReplying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Send follow-up</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="flex items-center gap-2 text-xs text-body pt-1">
              <Lock className="w-3.5 h-3.5 text-muted shrink-0" />
              <span>
                Follow-up limit reached (1 submission + 2 notes). You will see updates here as the office reviews it.
              </span>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-deep mb-1.5">
                Topic
              </label>
              <div className="relative">
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(
                      e.target.value as Exclude<
                        GrievanceCategory,
                        "account_termination"
                      >
                    )
                  }
                  className="appearance-none w-full bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl pl-3.5 pr-9 py-2.5 text-sm text-deep focus:bg-white focus:outline-none focus:border-primary-600 cursor-pointer"
                >
                  <option value="mentorship_conduct">Mentorship Conduct</option>
                  <option value="technical">Technical Issue</option>
                  <option value="other">Other Matter</option>
                </select>
                <ChevronDown
                  className="w-4 h-4 text-muted pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-deep mb-1.5">
                Subject
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                minLength={5}
                maxLength={180}
                required
                placeholder="Short summary of your issue"
                className="w-full bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl px-3.5 py-2.5 text-sm text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600"
              />
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label className="block text-xs font-medium text-deep">
                Details
              </label>
              <span className="text-[11px] text-muted tabular-nums">
                {body.length}/2000
              </span>
            </div>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={4}
              minLength={10}
              maxLength={2000}
              required
              placeholder="Include relevant dates, pairing context, and what outcome would help..."
              className="w-full bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl p-3.5 text-sm text-deep placeholder:text-muted focus:bg-white focus:outline-none focus:border-primary-600 resize-none"
            />
          </div>

          <div className="flex items-center justify-end pt-1">
            <button
              type="submit"
              disabled={isCreating}
              className="px-6 py-2.5 rounded-full bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer transition-colors"
            >
              {isCreating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Submit to office</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

interface FormalGrievanceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function FormalGrievanceModal({
  isOpen,
  onClose,
}: FormalGrievanceModalProps) {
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
          className="alma-backdrop-fade fixed inset-0 bg-deep/30 backdrop-blur-sm"
          onClick={onClose}
          aria-hidden="true"
        />
        <div className="alma-pop-in relative z-10 w-full max-w-xl bg-white rounded-2xl border border-[#E6DDD0] shadow-[0_24px_60px_-15px_rgba(34,20,43,0.22)] overflow-hidden flex flex-col max-h-[90vh]">
          <div className="px-6 py-5 border-b border-[#EFE7DA] flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-medium font-serif text-deep">
                Alumni Office Support
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Confidential channel reviewed by your university relations team
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 -mr-1.5 -mt-1 rounded-full text-muted hover:text-deep hover:bg-[#FAF4EC] cursor-pointer transition-colors"
              aria-label="Close support dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 overflow-y-auto">
            <FormalGrievancePanel compact />
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}

interface FormalGrievanceTriggerButtonProps {
  label?: string;
  className?: string;
}

export function FormalGrievanceTriggerButton({
  label = "Office support / Grievance",
  className = "",
}: FormalGrievanceTriggerButtonProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={
          className ||
          "w-full sm:w-auto px-4 py-2.5 rounded-full bg-white hover:border-deep/35 border border-[#E6DDD0] text-deep text-xs font-medium inline-flex items-center justify-center transition-colors cursor-pointer"
        }
      >
        <span>{label}</span>
      </button>
      <FormalGrievanceModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
}
