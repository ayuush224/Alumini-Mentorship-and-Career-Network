import React from "react";
import { getAdminInstitutions } from "@/actions/admin";
import { AdminInstitutionsView } from "./_components/admin-institutions-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Institutions & Governance | Admin Portal",
  description: "Configure tenant institutions, capacity defaults, and verification policies.",
};

export default async function AdminInstitutionsPage() {
  const result = await getAdminInstitutions();

  if (!result.success) {
    return (
      <div className="max-w-7xl mx-auto">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
          <h2 className="text-lg font-bold">Unable to load Institutions</h2>
          <p className="text-sm mt-1">{result.error}</p>
        </div>
      </div>
    );
  }

  return <AdminInstitutionsView initialInstitutions={result.institutions} />;
}
