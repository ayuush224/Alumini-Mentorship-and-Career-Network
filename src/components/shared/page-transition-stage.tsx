"use client";

import React, { ViewTransition } from "react";
import { usePathname } from "next/navigation";

interface PageTransitionStageProps {
  children: React.ReactNode;
  className?: string;
}

const ROUTE_TRANSITION_CLASSES = {
  "nav-forward": "alma-3d-forward",
  "nav-back": "alma-3d-back",
  default: "alma-3d-forward",
} as const;

/**
 * Wraps route children in React's ViewTransition keyed by the active pathname so
 * switching pages triggers GPU-composited 3D perspective depth transitions while
 * anchored chrome (StationeryBackdrop + Sticky Header) remains stationary.
 */
export function PageTransitionStage({ children, className = "" }: PageTransitionStageProps) {
  const pathname = usePathname();

  return (
    <ViewTransition
      key={pathname}
      enter={ROUTE_TRANSITION_CLASSES}
      exit={ROUTE_TRANSITION_CLASSES}
      default="none"
    >
      <div className={`alma-page-stage-active ${className}`.trim()}>
        {children}
      </div>
    </ViewTransition>
  );
}
