"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastVariant = "success" | "error" | "info";

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  durationMs: number;
}

type ToastFn = (input: ToastInput) => void;

const ToastContext = createContext<ToastFn | null>(null);

export function useToast(): ToastFn {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside <ToastProvider>.");
  return context;
}

const VARIANT: Record<ToastVariant, { icon: typeof Info; wrap: string; bar: string }> = {
  success: { icon: CheckCircle2, wrap: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300", bar: "bg-emerald-400" },
  error: { icon: AlertCircle, wrap: "border-rose-500/25 bg-rose-500/10 text-rose-300", bar: "bg-rose-400" },
  info: { icon: Info, wrap: "border-indigo-500/25 bg-indigo-500/10 text-indigo-300", bar: "bg-indigo-400" },
};

const MAX_VISIBLE = 4;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef<Map<string, number>>(new Map());

  const dismiss = useCallback((id: string) => {
    setToasts((previous) => previous.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const toast = useCallback(
    (input: ToastInput) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const item: ToastItem = {
        id,
        title: input.title,
        description: input.description,
        variant: input.variant ?? "success",
        durationMs: input.durationMs ?? 4600,
      };
      setToasts((previous) => [...previous, item].slice(-MAX_VISIBLE));
      const timer = window.setTimeout(() => {
        setToasts((previous) => previous.filter((entry) => entry.id !== id));
        timers.current.delete(id);
      }, item.durationMs);
      timers.current.set(id, timer);
    },
    [],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((timer) => window.clearTimeout(timer));
      pending.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-[100] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[360px] sm:items-end"
      >
        {toasts.map((item) => {
          const meta = VARIANT[item.variant];
          const Icon = meta.icon;
          return (
            <div
              key={item.id}
              role="status"
              className="pointer-events-auto relative flex w-full animate-toast-in items-start gap-3 overflow-hidden rounded-xl border border-line-strong bg-elevated/95 p-3.5 pr-9 shadow-2xl shadow-black/50 backdrop-blur-md"
            >
              <span className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border", meta.wrap)}>
                <Icon className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium leading-5 text-zinc-50">{item.title}</p>
                {item.description ? (
                  <p className="mt-0.5 break-words text-xs leading-relaxed text-zinc-400">{item.description}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="absolute right-2 top-2 inline-flex size-6 items-center justify-center rounded-md text-zinc-500 transition-colors duration-150 hover:bg-white/[0.06] hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
              >
                <X className="size-3.5" aria-hidden />
              </button>
              <span aria-hidden className={cn("absolute inset-x-0 bottom-0 h-px opacity-60", meta.bar)} />
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
