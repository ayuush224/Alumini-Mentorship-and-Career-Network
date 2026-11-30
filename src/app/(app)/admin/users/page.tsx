import React from "react";
import { getAdminUsers } from "@/actions/admin";
import { AdminUsersView } from "./_components/admin-users-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "User & Role Management | Admin Portal",
  description: "Search, provision, and govern platform user accounts across all institutions.",
};

export default async function AdminUsersPage() {
  const result = await getAdminUsers({ page: 1, limit: 20 });

  if (!result.success) {
    return (
      <div className="max-w-7xl mx-auto">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
          <h2 className="text-lg font-bold">Unable to load Users</h2>
          <p className="text-sm mt-1">{result.error}</p>
        </div>
      </div>
    );
  }

  return (
    <AdminUsersView
      initialUsers={result.users}
      initialTotalCount={result.totalCount}
      initialTotalPages={result.totalPages}
      institutions={result.institutions}
    />
  );
}
