import React from "react";
import mongoose from "mongoose";
import { redirect } from "next/navigation";
import { isOfficerRole } from "@/lib/token-verify";
import { connectDB, toPlainDatabaseError } from "@/lib/db";
import { verifySessionUser } from "@/lib/dal";
import { User } from "@/lib/models/User";
import { VerificationRequest } from "@/lib/models/Verification";
import { Mentorship, Session } from "@/lib/models/Mentorship";
import { Grievance } from "@/lib/models/Grievance";
import { SupportTicket } from "@/lib/models/AdminOps";
import { OfficerHeader } from "./_components/officer-header";
import { OfficerForcePasswordGate } from "./_components/officer-force-password-gate";
import { PageTransitionStage } from "@/components/shared/page-transition-stage";


export default async function OfficerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await verifySessionUser();
  if (!session || !isOfficerRole(session.role)) {
    redirect("/api/v1/auth/clear-session?next=%2Fofficer");
  }

  if (session.mustChangePassword) {
    return (
      <OfficerForcePasswordGate
        officerName={session.name}
        officerEmail={session.email}
      />
    );
  }

  const officerName = session.name || "Officer";
  let pendingVerificationsCount = 0;
  let stalledMentorshipsCount = 0;
  let unresolvedGrievancesCount = 0;
  let unreadSupportCount = 0;

  let avatarUrl: string | undefined;
  try {
    await connectDB();
    const user = session.user as { avatarUrl?: string; institutionId?: string };
    const institutionId = session.institutionId || "INST-001";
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

    const [pendingCount, activeMentorships, openGrievancesCount, supportUnreadCount] =
      await Promise.all([
        VerificationRequest.countDocuments({
          institutionId: { $in: tenantIds },
          status: "pending",
        }),
        Mentorship.find({ mentorId: { $in: scopedUserIds }, status: "active" })
          .select("_id createdAt mentorId studentId")
          .lean(),
        Grievance.countDocuments({
          institutionId: { $in: tenantIds },
          status: { $ne: "resolved" },
        }),
        SupportTicket.countDocuments({
          officerId: session.userId,
          unreadByOfficer: { $gt: 0 },
        }),
      ]);

    avatarUrl = user.avatarUrl;
    pendingVerificationsCount = pendingCount;
    unresolvedGrievancesCount = openGrievancesCount;
    unreadSupportCount = supportUnreadCount;

    // Calculate stalled count (>= 14 days inactive) in 1 aggregation (avoids N+1)
    const now = Date.now();
    const mentorIdsForSessions = Array.from(
      new Set(activeMentorships.map((m) => String(m.mentorId)))
    )
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));
    const lastSessions =
      activeMentorships.length > 0
        ? await Session.aggregate<{
            _id: { mentorId: unknown; menteeId: unknown };
            lastDate: Date;
          }>([
            {
              $match: {
                mentorId: { $in: mentorIdsForSessions },
              },
            },
            { $sort: { date: -1 } },
            {
              $group: {
                _id: { mentorId: "$mentorId", menteeId: "$menteeId" },
                lastDate: { $first: "$date" },
              },
            },
          ])
        : [];
    const lastSessionMap = new Map(
      lastSessions.map((row) => [
        `${String(row._id.mentorId)}:${String(row._id.menteeId)}`,
        row.lastDate,
      ])
    );

    for (const m of activeMentorships) {
      const lastDate = lastSessionMap.get(`${String(m.mentorId)}:${String(m.studentId)}`);
      const lastActivity = lastDate ? new Date(lastDate).getTime() : new Date(m.createdAt).getTime();
      const daysInactive = Math.floor((now - lastActivity) / (1000 * 60 * 60 * 24));
      if (daysInactive >= 14) {
        stalledMentorshipsCount++;
      }
    }
  } catch (err) {
    throw toPlainDatabaseError(err);
  }

  return (
    <div className="min-h-screen flex flex-col text-deep">
      <OfficerHeader
        user={{
          name: officerName,
          role: session.role,
          avatarUrl,
        }}
        pendingVerificationsCount={pendingVerificationsCount}
        stalledMentorshipsCount={stalledMentorshipsCount}
        unresolvedGrievancesCount={unresolvedGrievancesCount}
        unreadSupportCount={unreadSupportCount}
      />
      <main className="flex-1 py-6 sm:py-8">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          <PageTransitionStage>{children}</PageTransitionStage>
        </div>
      </main>
    </div>
  );
}
