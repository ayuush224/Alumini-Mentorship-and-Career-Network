"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Instant Global Navigation Progress Bar
 *
 * Shows a refined warm terracotta progress indicator for slower server transitions
 * without racing React 19 ViewTransition commits on fast prefetched swaps.
 */
export function NavigationProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isNavigating, setIsNavigating] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const clearTimer = window.setTimeout(() => {
      setIsNavigating(false);
    }, 0);
    return () => window.clearTimeout(clearTimer);
  }, [pathname, searchParams]);

  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.defaultPrevented) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      const targetAttr = anchor.getAttribute("target");

      if (
        href &&
        href.startsWith("/") &&
        !href.startsWith("//") &&
        targetAttr !== "_blank" &&
        !anchor.hasAttribute("download")
      ) {
        const currentPath = window.location.pathname + window.location.search;
        if (href === currentPath) return;

        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
        }
        // Delay 120ms so instant prefetched 3D page transitions stay completely flicker-free
        timerRef.current = window.setTimeout(() => {
          setIsNavigating(true);
          timerRef.current = null;
        }, 120);
      }
    };

    document.addEventListener("click", handleDocumentClick, { capture: true });
    return () => {
      document.removeEventListener("click", handleDocumentClick, { capture: true });
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  if (!isNavigating) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 z-50 h-[2.5px] overflow-hidden pointer-events-none"
    >
      <div className="h-full w-full bg-gradient-to-r from-primary-400 via-primary-600 to-deep animate-[pulse_1s_ease-in-out_infinite]" />
    </div>
  );
}
