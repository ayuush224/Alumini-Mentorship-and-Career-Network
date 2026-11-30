import React from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyAccess } from "@/lib/app-tokens";
import { isAdminRole, getRoleDashboard } from "@/lib/token-verify";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/User";
import { Institution } from "@/lib/models/Institution";
import { AdminHeader } from "./_components/admin-header";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let adminName = "Administrator";
  let avatarUrl: string | undefined;
  let totalUsersCount = 0;
  let institutionsCount = 0;

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("access_token")?.value;

    if (!token) {
      redirect("/login");
    }

    const payload = await verifyAccess(token);
    if (!payload?.sub) {
      redirect("/login");
    }

    if (!isAdminRole(payload.role)) {
      redirect(getRoleDashboard(payload.role));
    }

    await connectDB();

    const [user, usersCount, instCount] = await Promise.all([
      User.findById(payload.sub).select("name email avatarUrl role isDeleted").lean(),
      User.countDocuments({ isDeleted: { $ne: true } }),
      Institution.countDocuments(),
    ]);

    if (!user || user.isDeleted) {
      redirect("/login");
    }

    if (!isAdminRole(user.role)) {
      redirect(getRoleDashboard(user.role));
    }

    adminName = user.name || (user.email ? user.email.split("@")[0] : "Administrator");
    avatarUrl = user.avatarUrl;
    totalUsersCount = usersCount;
    institutionsCount = instCount;
  } catch (err) {
    if (err && typeof err === "object" && "digest" in err) {
      throw err;
    }
    redirect("/login");
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-stone-900">
      <AdminHeader
        user={{
          name: adminName,
          role: "administrator",
          avatarUrl,
        }}
        totalUsersCount={totalUsersCount}
        institutionsCount={institutionsCount}
      />
      <main className="flex-1 py-8 px-4 sm:px-6">{children}</main>
    </div>
  );
}
