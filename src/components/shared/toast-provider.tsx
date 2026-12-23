"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";
import { AlertCircle, Bell, Check, X } from "lucide-react";

export type AlmaToastVariant = "success" | "error" | "info";

export interface AlmaToastOptions {
  title?: string;
  message: string;
  variant?: AlmaToastVariant;
  durationMs?: number;
}

interface ActiveToast extends Required<Pick<AlmaToastOptions, "message" | "variant">> {
  id: string;
  title?: string;
}

interface AlmaToastContextValue {
  showToast: (options: AlmaToastOptions) => void;
  dismissToast: (id: string) => void;
}

const NOOP_TOAST_CONTEXT: AlmaToastContextValue = {
  showToast: () => {},
  dismissToast: () => {},
};

const AlmaToastContext = createContext<AlmaToastContextValue>(NOOP_TOAST_CONTEXT);

export function useToast(): AlmaToastContextValue {
  return useContext(AlmaToastContext);
}

export function AlmaToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ActiveToast[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({ title, message, variant = "info", durationMs = 4200 }: AlmaToastOptions) => {
      if (!message?.trim()) return;
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      setToasts((prev) => {
        const deduped = prev.filter((t) => t.message !== message);
        return [...deduped.slice(-3), { id, title, message, variant }];
      });

      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, durationMs);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  return (
    <AlmaToastContext.Provider value={{ showToast, dismissToast }}>
      {children}

      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-label="Notifications"
          className="fixed bottom-5 right-5 z-[110] flex flex-col gap-2.5 w-[calc(100vw-2.5rem)] max-w-sm pointer-events-none"
        >
          {toasts.map((toast) => {
            const isError = toast.variant === "error";
            const isSuccess = toast.variant === "success";

            return (
              <div
                key={toast.id}
                role={isError ? "alert" : "status"}
                className={`alma-pop-in pointer-events-auto rounded-2xl border bg-white/96 backdrop-blur-md px-4 py-3 shadow-[0_18px_46px_-14px_rgba(34,20,43,0.22)] flex items-start gap-3 ${
                  isError ? "border-rose-200" : "border-[#E6DDD0]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                    isError
                      ? "bg-rose-50 text-rose-700"
                      : isSuccess
                      ? "bg-[#FAF4EC] text-primary-700 border border-[#E6DDD0]"
                      : "bg-[#FAF6F0] text-deep border border-[#E6DDD0]"
                  }`}
                >
                  {isError ? (
                    <AlertCircle className="w-3.5 h-3.5" />
                  ) : isSuccess ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Bell className="w-3.5 h-3.5" />
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  {toast.title && (
                    <p
                      className={`text-xs font-semibold leading-snug ${
                        isError ? "text-rose-900" : "text-deep"
                      }`}
                    >
                      {toast.title}
                    </p>
                  )}
                  <p
                    className={`text-xs leading-relaxed ${
                      isError ? "text-rose-800" : "text-body"
                    } ${toast.title ? "mt-0.5" : "font-medium text-deep"}`}
                  >
                    {toast.message}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="p-1 -m-0.5 rounded-full text-muted hover:text-deep hover:bg-[#FAF6F0] transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </AlmaToastContext.Provider>
  );
}
