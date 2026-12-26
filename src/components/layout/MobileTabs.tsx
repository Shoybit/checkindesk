"use client";

import { CalendarDays, ListTodo } from "lucide-react";
import { cn } from "@/lib/utils";

export type MobileTab = "feed" | "calendar";

interface MobileTabsProps {
  tab: MobileTab;
  onChange: (tab: MobileTab) => void;
  feedCount: number;
  pendingCount?: number;
}

/**
 * Mobile-only segmented control that switches between the Feed column and the
 * Calendar & Meeting column. Sticks directly under the h-14 header.
 */
export function MobileTabs({ tab, onChange, feedCount, pendingCount = 0 }: MobileTabsProps) {
  const base =
    "inline-flex h-8 items-center justify-center gap-2 rounded-md text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60";
  return (
    <div className="sticky top-14 z-30 -mx-4 mb-5 border-b border-line bg-canvas/85 px-4 py-2 backdrop-blur-xl lg:hidden">
      <div role="tablist" aria-label="Mobile columns" className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-surface p-1">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "feed"}
          onClick={() => onChange("feed")}
          className={cn(
            base,
            tab === "feed"
              ? "bg-elevated text-zinc-50 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_4px_12px_-4px_rgba(0,0,0,0.6)]"
              : "text-zinc-400 hover:text-zinc-200",
          )}
        >
          <ListTodo className="size-3.5" aria-hidden />
          Feed
          <span className="font-mono text-[10px] tabular-nums text-zinc-500">{feedCount}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "calendar"}
          onClick={() => onChange("calendar")}
          className={cn(
            base,
            tab === "calendar"
              ? "bg-elevated text-zinc-50 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_4px_12px_-4px_rgba(0,0,0,0.6)]"
              : "text-zinc-400 hover:text-zinc-200",
          )}
        >
          <CalendarDays className="size-3.5" aria-hidden />
          Calendar
          {pendingCount > 0 ? (
            <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border border-amber-500/25 bg-amber-500/10 px-1 font-mono text-[10px] tabular-nums text-amber-300">
              {pendingCount}
            </span>
          ) : null}
        </button>
      </div>
    </div>
  );
}
