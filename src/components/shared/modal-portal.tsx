"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const emptySubscribe = () => () => {};

let activeModalCount = 0;
let savedHtmlOverflow = "";
let savedBodyOverflow = "";

function acquireModalScrollLock() {
  if (typeof document === "undefined") return;
  if (activeModalCount === 0) {
    const html = document.documentElement;
    const body = document.body;
    savedHtmlOverflow = html.style.overflow;
    savedBodyOverflow = body.style.overflow;
    html.setAttribute("data-alma-modal-open", "true");
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
  }
  activeModalCount += 1;
}

function releaseModalScrollLock() {
  if (typeof document === "undefined") return;
  activeModalCount = Math.max(0, activeModalCount - 1);
  if (activeModalCount === 0) {
    const html = document.documentElement;
    const body = document.body;
    html.removeAttribute("data-alma-modal-open");
    html.style.overflow = savedHtmlOverflow;
    body.style.overflow = savedBodyOverflow;
  }
}

/**
 * Portals overlays and modal dialogs directly to document.body so parent
 * CSS transforms/animations can never clip or trap `position: fixed`, while
 * maintaining a reference-counted scroll lock across stacked modals.
 */
export function ModalPortal({ children }: { children: React.ReactNode }) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    if (!isClient) return;
    acquireModalScrollLock();
    return () => {
      releaseModalScrollLock();
    };
  }, [isClient]);

  if (!isClient) return null;
  return createPortal(children, document.body);
}
