import React from "react";
import { redirect } from "next/navigation";
import { toPlainDatabaseError } from "@/lib/db";
import { getCachedStudentProfile, verifySessionUser } from "@/lib/dal";
import { isStudentRole } from "@/lib/token-verify";
import { StudentHeader } from "./_components/student-header";
import { ChatDrawerProvider } from "@/components/shared/chat-drawer";
import { WorkspaceMainShell } from "@/components/shared/workspace-main-shell";

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await verifySessionUser();
  if (!session || !isStudentRole(session.role)) {
    redirect("/api/v1/auth/clear-session?next=%2Fstudent%2Fdashboard");
  }

  const userName = session.name || "Student";
  let avatarUrl: string | undefined;
  try {
    const profile = await getCachedStudentProfile(session.userId);
    const embeddedProfile = session.user.studentProfile as { avatarUrl?: string } | undefined;
    avatarUrl = profile?.avatarUrl || embeddedProfile?.avatarUrl;
  } catch (err) {
    throw toPlainDatabaseError(err);
  }

  return (
    <ChatDrawerProvider>
      <WorkspaceMainShell
        header={<StudentHeader user={{ name: userName, avatarUrl }} />}
      >
        {children}
      </WorkspaceMainShell>
    </ChatDrawerProvider>
  );
}
