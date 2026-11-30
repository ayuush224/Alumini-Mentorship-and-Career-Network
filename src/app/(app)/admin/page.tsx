import React from "react";
import { getAdminOverviewData } from "@/actions/admin";
import { AdminOverviewView } from "./_components/admin-overview-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Admin Overview | Alma Network",
  description: "Platform-wide governance, user distribution, institutions, and audit telemetry.",
};

export default async function AdminOverviewPage() {
  const result = await getAdminOverviewData();

  if (!result.success) {
    return (
      <div className="max-w-7xl mx-auto">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
          <h2 className="text-lg font-bold">Unable to load Admin Overview</h2>
          <p className="text-sm mt-1">{result.error}</p>
        </div>
      </div>
    );
  }

  return (
    <AdminOverviewView
      admin={result.admin}
      metrics={result.metrics}
      roleDistribution={result.roleDistribution}
      growthSeries={result.growthSeries}
      institutions={result.institutions}
      recentAudits={result.recentAudits}
    />
  );
}
