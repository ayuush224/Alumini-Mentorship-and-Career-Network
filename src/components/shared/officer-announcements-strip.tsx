"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Megaphone, ShieldCheck } from "lucide-react";
import {
  getOfficerBroadcastsForRecipient,
  type OfficerBroadcastItem,
} from "@/actions/governance";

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
    if (initialBroadcasts !== undefined) return;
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

  const visibleItems = expanded ? broadcasts : broadcasts.slice(0, compact ? 2 : 1);

  return (
    <section className={className}>
      <div className="bg-gradient-to-r from-amber-50/80 via-white to-stone-50 rounded-2xl border border-amber-200/80 shadow-2xs p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-xl bg-amber-100 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0">
              <Megaphone className="w-3.5 h-3.5" />
            </span>
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-stone-900 flex items-center gap-1.5">
                <span>Official Alumni Office Announcements</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-900 border border-amber-200/80">
                  {broadcasts.length}
                </span>
              </h3>
            </div>
          </div>

          {broadcasts.length > (compact ? 2 : 1) && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="text-xs font-semibold text-amber-900 hover:underline inline-flex items-center gap-1 cursor-pointer"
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
              className="bg-white/95 rounded-xl border border-stone-200/80 px-4 py-3 space-y-1 shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-stone-900">
                    {b.title}
                  </span>
                  {b.priority === "important" && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                      Important
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-stone-400 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-amber-700" />
                  <span>
                    {b.authorName} &bull;{" "}
                    {new Date(b.createdAt).toLocaleDateString()}
                  </span>
                </span>
              </div>
              <p className="text-xs text-stone-600 whitespace-pre-wrap leading-relaxed">
                {b.content}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
