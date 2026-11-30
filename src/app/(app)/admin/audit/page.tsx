import React from "react";
import { getAdminAuditLogs } from "@/actions/admin";
import { AdminAuditView } from "./_components/admin-audit-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "System Audit Logs | Admin Portal",
  description: "Platform-wide compliance and security audit trail.",
};

export default async function AdminAuditPage() {
  const result = await getAdminAuditLogs({ page: 1, limit: 30 });

  if (!result.success) {
    return (
      <div className="max-w-7xl mx-auto">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
          <h2 className="text-lg font-bold">Unable to load Audit Logs</h2>
          <p className="text-sm mt-1">{result.error}</p>
        </div>
      </div>
    );
  }

  return (
    <AdminAuditView
      initialLogs={result.logs}
      initialTotalCount={result.totalCount}
      initialTotalPages={result.totalPages}
      actions={result.actions}
      institutions={result.institutions}
    />
  );
}
