import React from "react";
import { getAdminProfileData } from "@/actions/admin";
import { AdminProfileView } from "./_components/admin-profile-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Admin Profile & Security | Admin Portal",
  description: "Manage administrator profile, password security, and personal action history.",
};

export default async function AdminProfilePage() {
  const result = await getAdminProfileData();

  if (!result.success) {
    return (
      <div className="max-w-7xl mx-auto">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
          <h2 className="text-lg font-bold">Unable to load Profile</h2>
          <p className="text-sm mt-1">{result.error}</p>
        </div>
      </div>
    );
  }

  return <AdminProfileView admin={result.admin} recentActions={result.recentActions} />;
}
