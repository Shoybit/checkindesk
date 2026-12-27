"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Bell,
  CalendarClock,
  CalendarX2,
  Check,
  CheckCircle2,
  CheckCheck,
  ClipboardCheck,
  Loader2,
  MessageSquareText,
  UserPlus,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { formatRelative, formatTimestamp } from "@/lib/date";
import { useNow } from "@/lib/hooks";
import type { ActivityItem, ActivityKind } from "@/lib/types";
import { cn } from "@/lib/utils";

interface NotificationBellProps {
  activity: ActivityItem[];
  now: Date;
  onMarkAllRead: () => void | Promise<void>;
  onMarkOneRead?: (id: string) => void | Promise<void>;
  onSelectActivity?: (item: ActivityItem) => void;
}

const KIND_META: Record<ActivityKind, { icon: LucideIcon; wrap: string }> = {
  approved: { icon: CheckCircle2, wrap: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300" },
  rescheduled: { icon: CalendarClock, wrap: "border-sky-500/25 bg-sky-500/10 text-sky-300" },
  note: { icon: MessageSquareText, wrap: "border-indigo-500/25 bg-indigo-500/10 text-indigo-300" },
  cancelled: { icon: CalendarX2, wrap: "border-rose-500/25 bg-rose-500/10 text-rose-300" },
  checkin: { icon: ClipboardCheck, wrap: "border-line-strong bg-surface-2 text-zinc-300" },
  subscriber: { icon: UserPlus, wrap: "border-line-strong bg-surface-2 text-zinc-300" },
};

/**
 * Header bell with an activity popover. Shows unread count, lists recent
 * reviewer actions, and marks everything read in one click.
 */
export function NotificationBell({
  activity,
  now,
  onMarkAllRead,
  onMarkOneRead,
  onSelectActivity,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [marking, setMarking] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const ticker = useNow(30_000);
  const unread = activity.filter((item) => !item.read).length;
  const sortedActivity = useMemo(
    () => [...activity].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()),
    [activity],
  );

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  async function handleMarkAllRead() {
    if (marking || unread === 0) return;
    setMarking(true);
    try {
      await onMarkAllRead();
    } finally {
      setMarking(false);
    }
  }

  async function handleMarkOneRead(id: string) {
    if (!onMarkOneRead || marking || markingId) return;
    setMarkingId(id);
    try {
      await onMarkOneRead(id);
    } finally {
      setMarkingId(null);
    }
  }

  async function handleSelectActivity(item: ActivityItem) {
    if (!item.read) await onMarkOneRead?.(item.id);
    setOpen(false);
    onSelectActivity?.(item);
  }

  const relativeNow = ticker.getTime() > now.getTime() ? ticker : now;

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={
          unread > 0 ? `Notifications, ${unread} unread` : "Notifications, all caught up"
        }
        title="Reviewer activity"
        className={cn(
          "relative inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 sm:w-9",
          open
            ? "border-line-strong bg-elevated text-zinc-100"
            : "border-transparent text-zinc-400 hover:border-line hover:bg-surface-2 hover:text-zinc-100",
        )}
      >
        <Bell className="size-4" aria-hidden />
        {unread > 0 ? (
          <span
            aria-hidden
            className="absolute -right-1 -top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border border-canvas bg-indigo-500 px-1 font-mono text-[10px] font-semibold tabular-nums leading-none text-white shadow-[0_2px_8px_rgba(99,102,241,0.7)]"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        ) : (
          <span
            aria-hidden
            className="absolute right-1.5 top-1.5 size-2 rounded-full border-2 border-canvas bg-emerald-400 transition-colors duration-150"
          />
        )}
      </button>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label="Reviewer activity"
          className="absolute right-0 top-[calc(100%+10px)] z-50 w-[min(360px,calc(100vw-2rem))] origin-top-right animate-scale-in overflow-hidden rounded-xl border border-line-strong bg-elevated shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-line-2 px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-[13px] font-semibold tracking-tight text-zinc-50">Activity</h2>
              {unread > 0 ? (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full border border-indigo-500/25 bg-indigo-500/15 px-1.5 font-mono text-[10px] font-semibold tabular-nums text-indigo-200">
                  {unread} new
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={unread === 0 || marking}
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-400 transition-colors duration-150 hover:bg-white/[0.05] hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:pointer-events-none disabled:opacity-40"
            >
              {marking ? (
                <Loader2 className="size-3 animate-spin" aria-hidden />
              ) : (
                <CheckCheck className="size-3" aria-hidden />
              )}
              Mark all read
            </button>
          </div>

          {activity.length === 0 ? (
            <div className="px-5 py-9 text-center">
              <span className="mx-auto flex size-9 items-center justify-center rounded-lg border border-line bg-surface-2 text-zinc-500">
                <Bell className="size-4" aria-hidden />
              </span>
              <p className="mt-3 text-[13px] font-medium text-zinc-200">No activity yet</p>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
                Approvals, reschedule requests, and reviewer notes will show up here.
              </p>
            </div>
          ) : (
            <ul className="max-h-[360px] divide-y divide-white/[0.04] overflow-y-auto">
              {sortedActivity.map((item) => {
                const meta = KIND_META[item.kind] ?? KIND_META.checkin;
                const Icon = meta.icon;
                return (
                  <li
                    key={item.id}
                    className={cn(
                      "flex items-start gap-3 px-4 py-3 transition-colors duration-150",
                      !item.read && "bg-indigo-500/[0.045]",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => void handleSelectActivity(item)}
                      className="flex min-w-0 flex-1 items-start gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
                      aria-label={`Open activity: ${item.title}`}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border",
                          meta.wrap,
                        )}
                      >
                        <Icon className="size-3.5" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start gap-2 text-xs font-medium leading-5 text-zinc-100">
                          <span className="min-w-0 flex-1">{item.title}</span>
                        </span>
                        {item.detail ? (
                          <span className="mt-0.5 block break-words text-[11px] leading-relaxed text-zinc-400">
                            {item.detail}
                          </span>
                        ) : null}
                        <span
                          className="mt-1 block font-mono text-[10px] tabular-nums text-zinc-600"
                          title={formatTimestamp(item.at)}
                        >
                          {formatRelative(item.at, relativeNow)}
                        </span>
                      </span>
                    </button>
                    {!item.read ? (
                      onMarkOneRead ? (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            void handleMarkOneRead(item.id);
                          }}
                          disabled={markingId === item.id || marking}
                          aria-label={`Mark "${item.title}" as read`}
                          title="Mark as read"
                          className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded text-indigo-300 transition-colors duration-150 hover:bg-indigo-500/15 hover:text-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:opacity-40"
                        >
                          {markingId === item.id ? (
                            <Loader2 className="size-3 animate-spin" aria-hidden />
                          ) : (
                            <Check className="size-3" aria-hidden />
                          )}
                        </button>
                      ) : (
                        <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-indigo-400" aria-label="Unread" />
                      )
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}

          <div className="border-t border-line-2 bg-surface/60 px-4 py-2.5">
            <p className="text-[11px] text-zinc-500">
              Showing the {activity.length} most recent update{activity.length === 1 ? "" : "s"}.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
