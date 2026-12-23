"use client";

import React, { useEffect, useRef } from "react";

interface AlmaSkeletonScopeProps {
  label?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Accessible skeleton container following Modern Web Guidance:
 * keeps a persistent empty role="status" live region, marks the wireframe with
 * aria-busy="true" + inert + aria-hidden="true", and coordinates smooth exit transitions.
 */
export function AlmaSkeletonScope({
  label = "Loading workspace view...",
  className = "",
  children,
}: AlmaSkeletonScopeProps) {
  const statusRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (statusRef.current) {
        statusRef.current.textContent = label;
      }
    }, 80);
    return () => {
      window.clearTimeout(timer);
    };
  }, [label]);

  return (
    <div className="relative">
      <p ref={statusRef} role="status" className="sr-only" />
      <div
        aria-busy="true"
        aria-hidden="true"
        inert
        className={`alma-skeleton-root ${className}`.trim()}
      >
        {children}
      </div>
    </div>
  );
}

export function SkeletonBone({
  className = "",
  soft = false,
}: {
  className?: string;
  soft?: boolean;
}) {
  return (
    <div
      className={`alma-sk-bone ${soft ? "alma-sk-bone-soft" : ""} rounded-lg ${className}`.trim()}
    />
  );
}

export function SkeletonAvatar({
  size = "md",
  className = "",
}: {
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const sizeClass =
    size === "xl"
      ? "w-24 h-24 sm:w-28 sm:h-28"
      : size === "lg"
        ? "w-14 h-14"
        : size === "sm"
          ? "w-9 h-9"
          : "w-11 h-11";
  return <div className={`alma-sk-bone rounded-full shrink-0 ${sizeClass} ${className}`.trim()} />;
}

export function SkeletonCard({
  className = "",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`bg-white rounded-2xl border border-[#E6DDD0] ${className}`.trim()}>
      {children}
    </div>
  );
}

/* ============================================================================
 * Route-matched Workspace Skeletons (zero layout-shift mirrors)
 * ========================================================================== */

export function StudentDashboardSkeleton() {
  return (
    <AlmaSkeletonScope label="Loading student dashboard..." className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-[212px_minmax(0,1fr)] gap-6 items-start">
        {/* Left Bookmark Navigation Rail */}
        <aside className="hidden lg:flex flex-col gap-2 pt-2">
          <SkeletonBone className="h-10 w-full rounded-xl" />
          <SkeletonBone className="h-10 w-11/12 rounded-xl" soft />
          <SkeletonBone className="h-10 w-10/12 rounded-xl" soft />
        </aside>

        {/* Main Workspace */}
        <div className="space-y-6">
          {/* Greeting Bar */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2">
            <div className="space-y-2.5">
              <SkeletonBone className="h-3.5 w-28 rounded-full" soft />
              <SkeletonBone className="h-9 w-64 sm:w-80 rounded-xl" />
            </div>
            <div className="flex items-center gap-2.5">
              <SkeletonBone className="h-10 w-32 rounded-full" soft />
              <SkeletonBone className="h-10 w-36 rounded-full" />
            </div>
          </div>

          {/* Balanced Two-Column Core */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-7 space-y-5">
              <SkeletonCard className="p-6 space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <SkeletonAvatar size="lg" />
                    <div className="space-y-2">
                      <SkeletonBone className="h-5 w-44" />
                      <SkeletonBone className="h-3.5 w-56" soft />
                    </div>
                  </div>
                  <SkeletonBone className="h-9 w-24 rounded-full" />
                </div>
                <div className="border-t border-[#EFE7DA] pt-4 grid grid-cols-3 gap-4">
                  <SkeletonBone className="h-12 rounded-xl" soft />
                  <SkeletonBone className="h-12 rounded-xl" soft />
                  <SkeletonBone className="h-12 rounded-xl" soft />
                </div>
              </SkeletonCard>

              <SkeletonCard className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <SkeletonBone className="h-5 w-36" />
                  <SkeletonBone className="h-6 w-20 rounded-full" soft />
                </div>
                <div className="flex items-center gap-4 pt-1">
                  <SkeletonBone className="h-16 w-16 rounded-2xl shrink-0" />
                  <div className="flex-1 space-y-2">
                    <SkeletonBone className="h-5 w-3/5" />
                    <SkeletonBone className="h-3.5 w-4/5" soft />
                  </div>
                  <SkeletonBone className="h-9 w-28 rounded-full" />
                </div>
              </SkeletonCard>
            </div>

            <div className="xl:col-span-5">
              <SkeletonCard className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <SkeletonBone className="h-5 w-32" />
                  <SkeletonBone className="h-4 w-20" soft />
                </div>
                <SkeletonBone className="h-11 w-full rounded-xl" soft />
                <div className="divide-y divide-[#EFE7DA] space-y-3 pt-1">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="pt-3 first:pt-0 flex items-center gap-3">
                      <SkeletonBone className="h-5 w-5 rounded-full shrink-0" />
                      <div className="flex-1 space-y-1.5">
                        <SkeletonBone className="h-4 w-4/5" />
                        <SkeletonBone className="h-3 w-2/5" soft />
                      </div>
                    </div>
                  ))}
                </div>
              </SkeletonCard>
            </div>
          </div>
        </div>
      </div>
    </AlmaSkeletonScope>
  );
}

export function MentorsDirectorySkeleton() {
  return (
    <AlmaSkeletonScope label="Loading mentor directory..." className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2.5">
          <SkeletonBone className="h-9 w-56 rounded-xl" />
          <SkeletonBone className="h-4 w-96 max-w-full" soft />
        </div>
        <SkeletonBone className="h-10 w-36 rounded-full" />
      </div>

      {/* Filter Toolbar */}
      <SkeletonCard className="p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
          <SkeletonBone className="md:col-span-6 h-11 rounded-xl" soft />
          <SkeletonBone className="md:col-span-3 h-11 rounded-xl" soft />
          <SkeletonBone className="md:col-span-3 h-11 rounded-xl" soft />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2">
            <SkeletonBone className="h-8 w-20 rounded-full" />
            <SkeletonBone className="h-8 w-24 rounded-full" soft />
            <SkeletonBone className="h-8 w-24 rounded-full" soft />
            <SkeletonBone className="h-8 w-28 rounded-full" soft />
          </div>
          <SkeletonBone className="h-9 w-40 rounded-xl" soft />
        </div>
      </SkeletonCard>

      {/* Mentor Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <SkeletonCard key={i} className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <SkeletonAvatar size="md" />
                <div className="space-y-2">
                  <SkeletonBone className="h-4 w-32" />
                  <SkeletonBone className="h-3 w-40" soft />
                </div>
              </div>
              <SkeletonBone className="h-8 w-12 rounded-lg" />
            </div>
            <SkeletonBone className="h-3.5 w-4/5" soft />
            <div className="flex gap-2">
              <SkeletonBone className="h-6 w-20 rounded-full" soft />
              <SkeletonBone className="h-6 w-24 rounded-full" soft />
              <SkeletonBone className="h-6 w-16 rounded-full" soft />
            </div>
            <div className="border-t border-[#EFE7DA] pt-3.5 flex items-center justify-between">
              <SkeletonBone className="h-4 w-28" soft />
              <SkeletonBone className="h-9 w-28 rounded-full" />
            </div>
          </SkeletonCard>
        ))}
      </div>
    </AlmaSkeletonScope>
  );
}

export function MentorshipHubSkeleton() {
  return (
    <AlmaSkeletonScope label="Loading mentorship workspace..." className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-[212px_minmax(0,1fr)] gap-6 items-start">
        <aside className="hidden lg:flex flex-col gap-2 pt-2">
          <SkeletonBone className="h-10 w-full rounded-xl" />
          <SkeletonBone className="h-10 w-11/12 rounded-xl" soft />
        </aside>

        <div className="space-y-5">
          {/* Active Mentor Header Card */}
          <SkeletonCard className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <SkeletonAvatar size="lg" />
                <div className="space-y-2">
                  <SkeletonBone className="h-6 w-48" />
                  <SkeletonBone className="h-3.5 w-64" soft />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <SkeletonBone className="h-9 w-20 rounded-full" soft />
                <SkeletonBone className="h-9 w-20 rounded-full" soft />
                <SkeletonBone className="h-9 w-24 rounded-full" />
              </div>
            </div>
            <div className="flex items-center gap-6 border-t border-[#EFE7DA] pt-3">
              <SkeletonBone className="h-4 w-28" soft />
              <SkeletonBone className="h-4 w-32" soft />
              <SkeletonBone className="h-4 w-24" soft />
            </div>
          </SkeletonCard>

          {/* Horizontal Tab Strip */}
          <div className="flex items-center gap-6 border-b border-[#E6DDD0] pb-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <SkeletonBone key={i} className="h-5 w-24" soft={i > 0} />
            ))}
          </div>

          {/* 7 / 5 Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-5">
              <SkeletonCard className="p-6 space-y-4">
                <SkeletonBone className="h-6 w-40" />
                <SkeletonBone className="h-20 w-full rounded-xl" soft />
                <SkeletonBone className="h-16 w-full rounded-xl" soft />
              </SkeletonCard>
            </div>
            <div className="lg:col-span-5">
              <SkeletonCard className="p-6 space-y-4">
                <SkeletonBone className="h-6 w-44" />
                {[0, 1, 2].map((i) => (
                  <SkeletonBone key={i} className="h-12 w-full rounded-xl" soft />
                ))}
              </SkeletonCard>
            </div>
          </div>
        </div>
      </div>
    </AlmaSkeletonScope>
  );
}

export function JobsFeedSkeleton() {
  return (
    <AlmaSkeletonScope label="Loading referral feed..." className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-[212px_minmax(0,1fr)] gap-6 items-start">
        <aside className="hidden lg:flex flex-col gap-2 pt-2">
          <SkeletonBone className="h-10 w-full rounded-xl" />
          <SkeletonBone className="h-10 w-10/12 rounded-xl" soft />
        </aside>

        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <SkeletonBone className="h-9 w-56 rounded-xl" />
              <SkeletonBone className="h-4 w-80 max-w-full" soft />
            </div>
            <SkeletonBone className="h-10 w-36 rounded-full" />
          </div>

          <SkeletonCard className="p-4 flex flex-col sm:flex-row gap-3">
            <SkeletonBone className="h-11 flex-1 rounded-xl" soft />
            <SkeletonBone className="h-11 w-40 rounded-xl" soft />
          </SkeletonCard>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <SkeletonCard key={i} className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-2 flex-1">
                    <SkeletonBone className="h-5 w-3/4" />
                    <SkeletonBone className="h-3.5 w-1/2" soft />
                  </div>
                  <SkeletonBone className="h-6 w-20 rounded-full" />
                </div>
                <div className="flex gap-2">
                  <SkeletonBone className="h-6 w-20 rounded-full" soft />
                  <SkeletonBone className="h-6 w-24 rounded-full" soft />
                </div>
                <div className="border-t border-[#EFE7DA] pt-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <SkeletonAvatar size="sm" />
                    <SkeletonBone className="h-3.5 w-28" soft />
                  </div>
                  <SkeletonBone className="h-9 w-28 rounded-full" />
                </div>
              </SkeletonCard>
            ))}
          </div>
        </div>
      </div>
    </AlmaSkeletonScope>
  );
}

export function StudentProfileSkeleton() {
  return (
    <AlmaSkeletonScope label="Loading student profile..." className="space-y-6 pb-16">
      {/* Banner + Avatar Header Card */}
      <SkeletonCard className="overflow-hidden">
        <div className="h-44 sm:h-52 alma-sk-bone rounded-none" />
        <div className="px-6 sm:px-8 pb-6 sm:pb-7">
          <div className="relative flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 sm:-mt-14">
            <div className="flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-5">
              <div className="p-1 rounded-full bg-white border border-[#E6DDD0]">
                <SkeletonAvatar size="xl" />
              </div>
              <div className="space-y-2 pb-1">
                <SkeletonBone className="h-8 w-48" />
                <SkeletonBone className="h-4 w-64" soft />
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <SkeletonBone className="h-9 w-24 rounded-full" soft />
              <SkeletonBone className="h-9 w-24 rounded-full" />
            </div>
          </div>
        </div>
      </SkeletonCard>

      {/* 7 / 5 Content Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          <SkeletonCard className="p-6 space-y-3">
            <SkeletonBone className="h-5 w-24" />
            <SkeletonBone className="h-4 w-full" soft />
            <SkeletonBone className="h-4 w-5/6" soft />
          </SkeletonCard>

          <SkeletonCard className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <SkeletonBone className="h-5 w-36" />
              <SkeletonBone className="h-4 w-20" soft />
            </div>
            <div className="space-y-3 border-t border-[#EFE7DA] pt-4">
              <SkeletonBone className="h-4 w-48" />
              <SkeletonBone className="h-3.5 w-36" soft />
              <SkeletonBone className="h-3.5 w-full" soft />
            </div>
          </SkeletonCard>

          <SkeletonCard className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <SkeletonBone className="h-5 w-40" />
              <SkeletonBone className="h-4 w-24" soft />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#EFE7DA] p-4 space-y-3">
                <SkeletonBone className="h-4 w-3/4" />
                <SkeletonBone className="h-3.5 w-full" soft />
                <SkeletonBone className="h-3.5 w-4/5" soft />
              </div>
              <div className="rounded-xl border border-[#EFE7DA] p-4 space-y-3">
                <SkeletonBone className="h-4 w-2/3" />
                <SkeletonBone className="h-3.5 w-full" soft />
                <SkeletonBone className="h-3.5 w-5/6" soft />
              </div>
            </div>
          </SkeletonCard>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <SkeletonCard className="p-6 space-y-3">
            <SkeletonBone className="h-5 w-28" />
            <SkeletonBone className="h-4 w-40" soft />
            <SkeletonBone className="h-3.5 w-56" soft />
          </SkeletonCard>

          <SkeletonCard className="p-6 space-y-4">
            <SkeletonBone className="h-5 w-24" />
            <SkeletonBone className="h-10 w-full rounded-xl" soft />
            <div className="flex flex-wrap gap-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <SkeletonBone key={i} className="h-7 w-20 rounded-full" soft />
              ))}
            </div>
          </SkeletonCard>

          <SkeletonCard className="divide-y divide-[#EFE7DA]">
            {[0, 1, 2].map((i) => (
              <div key={i} className="p-5 flex items-center justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <SkeletonBone className="h-3 w-28" soft />
                  <SkeletonBone className="h-9 w-full rounded-xl" soft />
                </div>
              </div>
            ))}
          </SkeletonCard>
        </div>
      </div>
    </AlmaSkeletonScope>
  );
}

export function ChatWorkspaceSkeleton() {
  return (
    <AlmaSkeletonScope
      label="Loading conversation workspace..."
      className="flex-1 min-h-0 h-full grid grid-cols-1 md:grid-cols-[300px_minmax(0,1fr)] bg-white/75 border-t border-[#E6DDD0]"
    >
      {/* Thread Sidebar */}
      <aside className="hidden md:flex flex-col border-r border-[#E6DDD0] p-4 space-y-3">
        <SkeletonBone className="h-10 w-full rounded-xl" soft />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="p-2.5 flex items-center gap-3">
            <SkeletonAvatar size="md" />
            <div className="flex-1 space-y-1.5">
              <SkeletonBone className="h-4 w-3/4" />
              <SkeletonBone className="h-3 w-1/2" soft />
            </div>
          </div>
        ))}
      </aside>

      {/* Main Message Stream */}
      <div className="flex flex-col min-h-0 justify-between">
        <div className="px-6 py-4 border-b border-[#E6DDD0] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <SkeletonAvatar size="md" />
            <div className="space-y-1.5">
              <SkeletonBone className="h-4 w-36" />
              <SkeletonBone className="h-3 w-24" soft />
            </div>
          </div>
          <SkeletonBone className="h-9 w-24 rounded-full" soft />
        </div>

        <div className="flex-1 p-6 space-y-5 max-w-3xl w-full mx-auto">
          <SkeletonBone className="h-14 w-3/5 rounded-2xl" />
          <SkeletonBone className="h-12 w-1/2 ml-auto rounded-2xl" soft />
          <SkeletonBone className="h-20 w-2/3 rounded-2xl" />
          <SkeletonBone className="h-12 w-2/5 ml-auto rounded-2xl" soft />
        </div>

        <div className="p-4 border-t border-[#E6DDD0] flex items-center gap-3">
          <SkeletonBone className="h-11 flex-1 rounded-full" soft />
          <SkeletonBone className="h-11 w-24 rounded-full" />
        </div>
      </div>
    </AlmaSkeletonScope>
  );
}

export function MentorDashboardSkeleton() {
  return (
    <AlmaSkeletonScope label="Loading mentor workspace..." className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-[212px_minmax(0,1fr)] gap-6 items-start">
        <aside className="hidden lg:flex flex-col gap-2 pt-2">
          <SkeletonBone className="h-10 w-full rounded-xl" />
          <SkeletonBone className="h-10 w-10/12 rounded-xl" soft />
          <SkeletonBone className="h-10 w-11/12 rounded-xl" soft />
          <SkeletonBone className="h-10 w-9/12 rounded-xl" soft />
        </aside>

        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <SkeletonBone className="h-3.5 w-32 rounded-full" soft />
              <SkeletonBone className="h-9 w-72 rounded-xl" />
            </div>
            <div className="flex items-center gap-2.5">
              <SkeletonBone className="h-10 w-28 rounded-full" soft />
              <SkeletonBone className="h-10 w-40 rounded-full" />
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-7 space-y-5">
              <SkeletonCard className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <SkeletonBone className="h-5 w-36" />
                  <SkeletonBone className="h-7 w-24 rounded-full" soft />
                </div>
                <div className="flex items-center gap-4">
                  <SkeletonBone className="h-16 w-16 rounded-2xl shrink-0" />
                  <div className="flex-1 space-y-2">
                    <SkeletonBone className="h-5 w-1/2" />
                    <SkeletonBone className="h-3.5 w-3/4" soft />
                  </div>
                  <SkeletonBone className="h-9 w-28 rounded-full" />
                </div>
              </SkeletonCard>

              <SkeletonCard className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <SkeletonBone className="h-5 w-40" />
                  <SkeletonBone className="h-4 w-24" soft />
                </div>
                {[0, 1].map((i) => (
                  <div key={i} className="pt-3 border-t border-[#EFE7DA] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <SkeletonAvatar size="md" />
                      <div className="space-y-1.5">
                        <SkeletonBone className="h-4 w-36" />
                        <SkeletonBone className="h-3 w-48" soft />
                      </div>
                    </div>
                    <SkeletonBone className="h-8 w-20 rounded-full" soft />
                  </div>
                ))}
              </SkeletonCard>
            </div>

            <div className="xl:col-span-5">
              <SkeletonCard className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <SkeletonBone className="h-5 w-28" />
                  <SkeletonBone className="h-4 w-20" soft />
                </div>
                <SkeletonBone className="h-11 w-full rounded-xl" soft />
                {[0, 1, 2].map((i) => (
                  <div key={i} className="pt-3 border-t border-[#EFE7DA] flex items-center gap-3">
                    <SkeletonBone className="h-5 w-5 rounded-full shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <SkeletonBone className="h-4 w-4/5" />
                      <SkeletonBone className="h-3 w-2/5" soft />
                    </div>
                  </div>
                ))}
              </SkeletonCard>
            </div>
          </div>
        </div>
      </div>
    </AlmaSkeletonScope>
  );
}

export function AnalyticsSkeleton() {
  return (
    <AlmaSkeletonScope label="Loading analytics overview..." className="space-y-6">
      <div className="space-y-2">
        <SkeletonBone className="h-9 w-64 rounded-xl" />
        <SkeletonBone className="h-4 w-88 max-w-full" soft />
      </div>

      <SkeletonCard className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E6DDD0]">
        {[0, 1, 2].map((i) => (
          <div key={i} className="p-5 space-y-2">
            <SkeletonBone className="h-3.5 w-28" soft />
            <SkeletonBone className="h-8 w-20" />
            <SkeletonBone className="h-3 w-36" soft />
          </div>
        ))}
      </SkeletonCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SkeletonCard className="lg:col-span-8 p-6 space-y-4">
          <SkeletonBone className="h-5 w-44" />
          <SkeletonBone className="h-64 w-full rounded-xl" soft />
        </SkeletonCard>
        <SkeletonCard className="lg:col-span-4 p-6 space-y-4">
          <SkeletonBone className="h-5 w-36" />
          {[0, 1, 2, 3].map((i) => (
            <SkeletonBone key={i} className="h-12 w-full rounded-xl" soft />
          ))}
        </SkeletonCard>
      </div>
    </AlmaSkeletonScope>
  );
}

export function DualColumnCardsSkeleton({ label = "Loading cards..." }: { label?: string }) {
  return (
    <AlmaSkeletonScope label={label} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBone className="h-9 w-60 rounded-xl" />
          <SkeletonBone className="h-4 w-80 max-w-full" soft />
        </div>
        <SkeletonBone className="h-10 w-36 rounded-full" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {[0, 1, 2, 3].map((i) => (
          <SkeletonCard key={i} className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <SkeletonAvatar size="md" />
                <div className="space-y-2">
                  <SkeletonBone className="h-5 w-40" />
                  <SkeletonBone className="h-3.5 w-48" soft />
                </div>
              </div>
              <SkeletonBone className="h-7 w-20 rounded-full" soft />
            </div>
            <SkeletonBone className="h-16 w-full rounded-xl" soft />
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFE7DA]">
              <SkeletonBone className="h-9 w-24 rounded-full" soft />
              <SkeletonBone className="h-9 w-28 rounded-full" />
            </div>
          </SkeletonCard>
        ))}
      </div>
    </AlmaSkeletonScope>
  );
}

export function OfficerWorkspaceSkeleton({ label = "Loading institution console..." }: { label?: string }) {
  return (
    <AlmaSkeletonScope label={label} className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBone className="h-8 w-64 rounded-xl" />
          <SkeletonBone className="h-4 w-96 max-w-full" soft />
        </div>
        <SkeletonBone className="h-10 w-36 rounded-full" />
      </div>

      <SkeletonCard className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E6DDD0]">
        {[0, 1, 2].map((i) => (
          <div key={i} className="p-5 space-y-2">
            <SkeletonBone className="h-3.5 w-32" soft />
            <SkeletonBone className="h-8 w-16" />
            <SkeletonBone className="h-3 w-40" soft />
          </div>
        ))}
      </SkeletonCard>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {[0, 1].map((i) => (
          <SkeletonCard key={i} className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <SkeletonBone className="h-5 w-44" />
              <SkeletonBone className="h-4 w-20" soft />
            </div>
            {[0, 1, 2].map((j) => (
              <div key={j} className="pt-3 border-t border-[#EFE7DA] flex items-center justify-between gap-3">
                <div className="space-y-1.5 flex-1">
                  <SkeletonBone className="h-4 w-1/2" />
                  <SkeletonBone className="h-3 w-3/4" soft />
                </div>
                <SkeletonBone className="h-8 w-20 rounded-full" soft />
              </div>
            ))}
          </SkeletonCard>
        ))}
      </div>
    </AlmaSkeletonScope>
  );
}

export function AdminWorkspaceSkeleton({ label = "Loading admin console..." }: { label?: string }) {
  return (
    <AlmaSkeletonScope label={label} className="space-y-6">
      <div className="space-y-2">
        <SkeletonBone className="h-8 w-56 rounded-xl" />
        <SkeletonBone className="h-4 w-96 max-w-full" soft />
      </div>

      <SkeletonCard className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E6DDD0]">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="p-5 space-y-2">
            <SkeletonBone className="h-3.5 w-24" soft />
            <SkeletonBone className="h-8 w-16" />
          </div>
        ))}
      </SkeletonCard>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {[0, 1, 2].map((i) => (
          <SkeletonCard key={i} className="p-6 space-y-3.5">
            <SkeletonBone className="h-5 w-36" />
            <SkeletonBone className="h-4 w-full" soft />
            <SkeletonBone className="h-4 w-4/5" soft />
            <SkeletonBone className="h-9 w-28 rounded-full mt-2" />
          </SkeletonCard>
        ))}
      </div>
    </AlmaSkeletonScope>
  );
}

export function AppSegmentSkeleton() {
  return (
    <AlmaSkeletonScope
      label="Loading page..."
      className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-6"
    >
      <div className="flex items-center justify-between border-b border-[#E6DDD0] pb-4">
        <SkeletonBone className="h-9 w-36 rounded-xl" />
        <div className="flex items-center gap-3">
          <SkeletonBone className="h-9 w-24 rounded-full" soft />
          <SkeletonAvatar size="sm" />
        </div>
      </div>
      <div className="space-y-2">
        <SkeletonBone className="h-8 w-64 rounded-xl" />
        <SkeletonBone className="h-4 w-96 max-w-full" soft />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <SkeletonCard className="p-5 h-36 space-y-3">
          <SkeletonBone className="h-5 w-1/2" />
          <SkeletonBone className="h-4 w-4/5" soft />
        </SkeletonCard>
        <SkeletonCard className="p-5 h-36 space-y-3">
          <SkeletonBone className="h-5 w-1/2" />
          <SkeletonBone className="h-4 w-3/4" soft />
        </SkeletonCard>
        <SkeletonCard className="p-5 h-36 space-y-3">
          <SkeletonBone className="h-5 w-1/2" />
          <SkeletonBone className="h-4 w-4/5" soft />
        </SkeletonCard>
      </div>
    </AlmaSkeletonScope>
  );
}

export function MarketingPageSkeleton() {
  return (
    <AlmaSkeletonScope
      label="Loading page..."
      className="max-w-[1380px] mx-auto w-full px-4 sm:px-6 py-12 sm:py-16 space-y-10"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-5">
          <SkeletonBone className="h-4 w-36 rounded-full" soft />
          <SkeletonBone className="h-12 w-11/12 rounded-2xl" />
          <SkeletonBone className="h-12 w-3/4 rounded-2xl" />
          <SkeletonBone className="h-5 w-5/6" soft />
          <div className="flex items-center gap-3 pt-2">
            <SkeletonBone className="h-12 w-40 rounded-full" />
            <SkeletonBone className="h-12 w-36 rounded-full" soft />
          </div>
        </div>
        <div className="lg:col-span-5">
          <SkeletonCard className="p-6 space-y-4">
            <SkeletonBone className="h-5 w-44" />
            {[0, 1, 2].map((i) => (
              <div key={i} className="pt-3 border-t border-[#EFE7DA] flex items-center gap-3">
                <SkeletonAvatar size="md" />
                <div className="flex-1 space-y-1.5">
                  <SkeletonBone className="h-4 w-36" />
                  <SkeletonBone className="h-3 w-48" soft />
                </div>
              </div>
            ))}
          </SkeletonCard>
        </div>
      </div>
    </AlmaSkeletonScope>
  );
}

export function AuthCardSkeleton() {
  return (
    <AlmaSkeletonScope
      label="Loading authentication..."
      className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center"
    >
      <div className="hidden lg:block lg:col-span-6 space-y-4">
        <SkeletonBone className="h-4 w-36 rounded-full" soft />
        <SkeletonBone className="h-11 w-4/5 rounded-2xl" />
        <SkeletonBone className="h-4 w-11/12" soft />
        <SkeletonBone className="h-4 w-3/4" soft />
      </div>
      <div className="lg:col-span-6 flex justify-center">
        <SkeletonCard className="max-w-md w-full p-7 sm:p-8 space-y-5">
          <SkeletonBone className="h-11 w-full rounded-xl" soft />
          <div className="space-y-2">
            <SkeletonBone className="h-4 w-28" soft />
            <SkeletonBone className="h-11 w-full rounded-xl" soft />
          </div>
          <div className="space-y-2">
            <SkeletonBone className="h-4 w-24" soft />
            <SkeletonBone className="h-11 w-full rounded-xl" soft />
          </div>
          <SkeletonBone className="h-11 w-full rounded-full" />
        </SkeletonCard>
      </div>
    </AlmaSkeletonScope>
  );
}
