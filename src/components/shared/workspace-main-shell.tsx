"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { PageTransitionStage } from "@/components/shared/page-transition-stage";

interface WorkspaceMainShellProps {
  header: React.ReactNode;
  children: React.ReactNode;
}

export function WorkspaceMainShell({ header, children }: WorkspaceMainShellProps) {
  const pathname = usePathname();
  const isFullChat =
    pathname === "/mentor/chat" ||
    pathname.startsWith("/mentor/chat/") ||
    (pathname.startsWith("/student/mentorship/") && pathname.endsWith("/chat"));

  return (
    <div
      className={
        isFullChat
          ? "h-dvh max-h-dvh overflow-hidden flex flex-col text-deep"
          : "min-h-screen flex flex-col text-deep"
      }
    >
      {header}
      <main
        className={
          isFullChat
            ? "flex-1 min-h-0 flex flex-col overflow-hidden"
            : "flex-1 py-6 sm:py-8"
        }
      >
        {isFullChat ? (
          <PageTransitionStage className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {children}
          </PageTransitionStage>
        ) : (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
            <PageTransitionStage>{children}</PageTransitionStage>
          </div>
        )}
      </main>
    </div>
  );
}
