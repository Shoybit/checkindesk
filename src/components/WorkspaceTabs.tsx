"use client";

import { BriefcaseBusiness, CalendarRange, Layers3, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

export type WorkspaceTab = "today" | "all" | "meetings" | "assigned";

interface WorkspaceTabsProps {
  tab: WorkspaceTab;
  onChange: (tab: WorkspaceTab) => void;
  checkInCount: number;
  meetingCount: number;
  assignedCount?: number;
  pendingCount?: number;
}

const TABS: Array<{ value: WorkspaceTab; label: string; icon: typeof Sun }> = [
  { value: "today", label: "Today", icon: Sun },
  { value: "all", label: "All", icon: Layers3 },
  { value: "meetings", label: "Meetings", icon: CalendarRange },
  { value: "assigned", label: "Assigned", icon: BriefcaseBusiness },
];

/** Primary owner workspace tabs: Today | All | Meetings. */
export function WorkspaceTabs({
  tab,
  onChange,
  checkInCount,
  meetingCount,
  assignedCount = 0,
  pendingCount = 0,
}: WorkspaceTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Workspace view"
      className="mb-5 grid w-full grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1 sm:inline-flex sm:w-auto sm:items-center"
    >
      {TABS.map((item) => {
        const selected = tab === item.value;
        const Icon = item.icon;
        const count =
          item.value === "all"
            ? checkInCount
            : item.value === "meetings"
              ? meetingCount
              : item.value === "assigned"
                ? assignedCount
                : undefined;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(item.value)}
            className={cn(
              "inline-flex h-8 items-center justify-center gap-1 whitespace-nowrap rounded-lg border px-1 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 sm:gap-1.5 sm:px-3.5 sm:text-xs",
              selected
                ? "border-indigo-500/30 bg-indigo-500/15 text-indigo-100"
                : "border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200",
            )}
          >
            <Icon className={cn("size-3.5", selected ? "text-indigo-300" : "text-zinc-500")} aria-hidden />
            {item.label}
            {count !== undefined ? (
              <span
                className={cn(
                  "inline-flex h-4 min-w-4 items-center justify-center rounded-md border px-1 font-mono text-[9px] tabular-nums sm:h-[18px] sm:min-w-[20px] sm:text-[10px]",
                  selected
                    ? "border-indigo-500/30 bg-indigo-500/15 text-indigo-200"
                    : "border-line bg-surface-2 text-zinc-500",
                )}
              >
                {count}
              </span>
            ) : null}
            {item.value === "all" ? (
              <span
                className={cn(
                  "inline-flex h-4 min-w-4 items-center justify-center rounded-md border px-1 font-mono text-[9px] tabular-nums sm:h-[18px] sm:min-w-[20px] sm:text-[10px]",
                  pendingCount > 0
                    ? "border-amber-500/20 bg-amber-500/[0.06] text-amber-300"
                    : "border-line bg-surface-2 text-zinc-600",
                )}
                title={`${pendingCount} pending approvals`}
                aria-label={`${pendingCount} pending approvals`}
              >
                {pendingCount}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
