import React from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyAccess } from "@/lib/app-tokens";
import { connectDB, toPlainDatabaseError } from "@/lib/db";
import { User } from "@/lib/models/User";
import { VerificationRequest } from "@/lib/models/Verification";
import { Mentorship, Session } from "@/lib/models/Mentorship";
import { OfficerHeader } from "./_components/officer-header";


export default async function OfficerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let officerName = "Officer";
  let pendingVerificationsCount = 0;
  let stalledMentorshipsCount = 0;

  const cookieStore = await cookies();
  const token = cookieStore.get("access_token")?.value;

  if (!token) {
    redirect("/login");
  }

  const payload = await verifyAccess(token);
  if (!payload?.sub) {
    redirect("/login");
  }

  // Role-based gatekeeper
  if (payload.role !== "alumni_relations_officer" && payload.role !== "administrator") {
    if (
      payload.role === "alumni" ||
      payload.role === "mentor" ||
      payload.role === "alumni_mentor"
    ) {
      redirect("/mentor/dashboard");
    } else {
      redirect("/student/dashboard");
    }
  }

  let avatarUrl: string | undefined;
  try {
    await connectDB();

    const user = await User.findById(payload.sub).lean();
    if (!user) {
      redirect("/login");
    }

    const institutionId = user.institutionId || "INST-001";
    const tenantIds =
      institutionId === "INST-001"
        ? ["INST-001", "Lovely Professional University"]
        : [institutionId];
    const scopedUsers = await User.find(
      institutionId === "INST-001"
        ? {
            $or: [
              { institutionId: { $in: tenantIds } },
              { institutionId: { $exists: false } },
              { institutionId: null },
            ],
          }
        : { institutionId: { $in: tenantIds } }
    )
      .select("_id")
      .lean();
    const scopedUserIds = scopedUsers.map((u) => u._id);

    const [pendingCount, activeMentorships] = await Promise.all([
      VerificationRequest.countDocuments({
        institutionId: { $in: tenantIds },
        status: "pending",
      }),
      Mentorship.find({ mentorId: { $in: scopedUserIds }, status: "active" })
        .select("_id createdAt mentorId studentId")
        .lean(),
    ]);

    officerName = user.name || (user.email ? user.email.split("@")[0] : "Officer");
    avatarUrl = user.avatarUrl;
    pendingVerificationsCount = pendingCount;

    // Calculate stalled count (>= 14 days inactive) with parallel index-covered queries
    const now = Date.now();
    const sessions = await Promise.all(
      activeMentorships.map((m) =>
        Session.findOne({
          mentorId: m.mentorId,
          menteeId: m.studentId,
        })
          .sort({ date: -1 })
          .select("date")
          .lean()
      )
    );

    sessions.forEach((lastSession, idx) => {
      const m = activeMentorships[idx];
      const lastActivity = lastSession?.date ? new Date(lastSession.date).getTime() : new Date(m.createdAt).getTime();
      const daysInactive = Math.floor((now - lastActivity) / (1000 * 60 * 60 * 24));
      if (daysInactive >= 14) {
        stalledMentorshipsCount++;
      }
    });
  } catch (err) {
    throw toPlainDatabaseError(err);
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-stone-900">
      <OfficerHeader
        user={{
          name: officerName,
          role: "alumni_relations_officer",
          avatarUrl,
        }}
        pendingVerificationsCount={pendingVerificationsCount}
        stalledMentorshipsCount={stalledMentorshipsCount}
      />
      <main className="flex-1 py-8 px-4 sm:px-6">{children}</main>
    </div>
  );
}
