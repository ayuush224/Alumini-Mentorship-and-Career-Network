import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { NavigationProgressBar } from "@/components/shared/navigation-progress-bar";
import { verifySessionUser } from "@/lib/dal";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await verifySessionUser({ allowPendingTermination: true });
  if (session?.terminationStatus === "pending_termination") {
    redirect("/account-notice");
  }

  return (
    <div className="min-h-screen bg-background text-slate-800 selection:bg-blue-100 selection:text-blue-600">
      <Suspense fallback={null}>
        <NavigationProgressBar />
      </Suspense>
      {children}
    </div>
  );
}
