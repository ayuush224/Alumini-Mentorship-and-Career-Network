"use client";

import React, { useState } from "react";
import { Megaphone, MessageSquareWarning, Users } from "lucide-react";
import type { DirectoryAccountItem } from "@/actions/governance";
import { DirectoryManagement } from "./directory-management";

interface GovernanceHubViewProps {
  initialMentees: DirectoryAccountItem[];
  initialMentors: DirectoryAccountItem[];
  purgedCount: number;
}

export function GovernanceHubView({
  initialMentees,
  initialMentors,
  purgedCount,
}: GovernanceHubViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<
    "directory" | "broadcasts" | "grievances"
  >("directory");

  return (
    <div className="space-y-6">
      {purgedCount > 0 && (
        <div className="p-3.5 rounded-2xl bg-stone-100 border border-stone-200 text-xs text-stone-700">
          Automated 7-day cleanup removed <strong>{purgedCount}</strong> expired
          account{purgedCount === 1 ? "" : "s"} and anonymized their audit logs.
        </div>
      )}

      {/* Governance Hub Sub-Tabs */}
      <div className="flex items-center gap-2 flex-wrap border-b border-stone-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveSubTab("directory")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
            activeSubTab === "directory"
              ? "bg-primary-600 text-white shadow-2xs"
              : "bg-white border border-stone-200 text-stone-600 hover:bg-stone-50"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Directory &amp; Accounts</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab("broadcasts")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
            activeSubTab === "broadcasts"
              ? "bg-primary-600 text-white shadow-2xs"
              : "bg-white border border-stone-200 text-stone-600 hover:bg-stone-50"
          }`}
        >
          <Megaphone className="w-3.5 h-3.5" />
          <span>Broadcasts</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab("grievances")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
            activeSubTab === "grievances"
              ? "bg-primary-600 text-white shadow-2xs"
              : "bg-white border border-stone-200 text-stone-600 hover:bg-stone-50"
          }`}
        >
          <MessageSquareWarning className="w-3.5 h-3.5" />
          <span>Grievances</span>
        </button>
      </div>

      {activeSubTab === "directory" && (
        <DirectoryManagement
          initialMentees={initialMentees}
          initialMentors={initialMentors}
        />
      )}

      {activeSubTab === "broadcasts" && (
        <div className="p-10 bg-white rounded-3xl border border-stone-200/90 text-center space-y-2 shadow-2xs">
          <Megaphone className="w-8 h-8 text-stone-400 mx-auto" />
          <h3 className="text-sm font-bold text-stone-900">
            Institutional Broadcasts (Scheduled for Phase 3)
          </h3>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            Next up: send targeted in-app announcements to Alumni only, Mentees only, or both groups simultaneously.
          </p>
        </div>
      )}

      {activeSubTab === "grievances" && (
        <div className="p-10 bg-white rounded-3xl border border-stone-200/90 text-center space-y-2 shadow-2xs">
          <MessageSquareWarning className="w-8 h-8 text-stone-400 mx-auto" />
          <h3 className="text-sm font-bold text-stone-900">
            Formal Grievances Inbox (Scheduled for Phase 4)
          </h3>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            Review formal support tickets and appeals submitted by mentees and mentors, reply directly, and mark resolved.
          </p>
        </div>
      )}
    </div>
  );
}
