"use client";

import { CalendarSearch, ClipboardList, ListTodo, Plus, X } from "lucide-react";
import { formatDateMedium } from "@/lib/date";
import type { CheckIn, FocusTodo, ViewMode } from "@/lib/types";
import { CheckInCard } from "./CheckInCard";
import { Button } from "./ui/Button";
import { EmptyState } from "./ui/EmptyState";

interface CheckInFeedProps {
  /** Check-ins to render (already filtered by date when a calendar day is selected). */
  checkIns: CheckIn[];
  /** Full workspace set, including meetings outside the current date filter. */
  allCheckIns: CheckIn[];
  /** Total check-ins in the workspace (before filtering). */
  totalCount: number;
  today: string;
  selectedDate: string | null;
  latestId?: string;
  mode: ViewMode;
  now: Date;
  adminName?: string;
  reviewerName?: string;
  focusTodos?: FocusTodo[];
  token?: string;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  onClearFilter: () => void;
  onNewCheckIn?: () => void;
  onCheckInUpdated?: (checkIn: CheckIn) => void;
  heading?: string;
  emptyTitle?: string;
  emptyHint?: string;
  activityHighlightId?: string | null;
  hideHeader?: boolean;
}

export function CheckInFeed({
  checkIns,
  allCheckIns,
  totalCount,
  today,
  selectedDate,
  latestId,
  mode,
  now,
  adminName,
  reviewerName,
  focusTodos,
  token,
  onEdit,
  onDelete,
  onClearFilter,
  onNewCheckIn,
  onCheckInUpdated,
  heading,
  emptyTitle,
  emptyHint,
  activityHighlightId,
  hideHeader = false,
}: CheckInFeedProps) {
  const isOwner = mode === "owner";

  return (
    <section
      id="timeline"
      aria-labelledby={hideHeader ? undefined : "timeline-heading"}
      aria-label={hideHeader ? heading ?? (isOwner ? "Check-in timeline" : "Review timeline") : undefined}
      className="scroll-mt-36 space-y-3.5"
    >
      {!hideHeader ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListTodo className="size-4 text-zinc-500" aria-hidden />
            <h2 id="timeline-heading" className="text-sm font-semibold tracking-tight text-zinc-100">
              {heading ?? (isOwner ? "Check-in timeline" : "Review timeline")}
            </h2>
            <span
              className="inline-flex h-5 min-w-5.5 items-center justify-center rounded-md border border-line bg-surface px-1.5 font-mono text-[10px] font-medium tabular-nums text-zinc-400"
              aria-label={`${checkIns.length} shown`}
            >
              {checkIns.length}
            </span>
          </div>
          {selectedDate ? (
            <button
              type="button"
              onClick={onClearFilter}
              aria-label={`Clear date filter for ${formatDateMedium(selectedDate)}`}
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 text-[11px] font-medium text-indigo-200 transition-colors duration-150 hover:bg-indigo-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
            >
              <CalendarSearch className="size-3" aria-hidden />
              Filtered:
              <span className="font-mono tabular-nums">{formatDateMedium(selectedDate)}</span>
              <X className="size-3" aria-hidden />
            </button>
          ) : (
            <span className="text-[11px] text-zinc-600">Newest first</span>
          )}
        </div>
      ) : null}

      {checkIns.length > 0 ? (
        <div className="space-y-4">
          {checkIns.map((checkIn) => (
            <CheckInCard
              key={checkIn.id}
              checkIn={checkIn}
              allCheckIns={allCheckIns}
              isToday={checkIn.date === today}
              isLatest={checkIn.id === latestId}
              highlighted={selectedDate === checkIn.date}
              activityHighlighted={activityHighlightId === checkIn.id}
              mode={mode}
              now={now}
              adminName={adminName}
              reviewerName={reviewerName}
              focusTodos={focusTodos}
              today={today}
              token={token}
              onEdit={isOwner ? onEdit : undefined}
              onDelete={isOwner ? onDelete : undefined}
              onCheckInUpdated={onCheckInUpdated}
            />
          ))}
        </div>
      ) : totalCount === 0 ? (
        <EmptyState
          tone="indigo"
          icon={ClipboardList}
          title="No check-ins yet"
          hint={
            isOwner
              ? "Log your first daily check-in — add projects, progress, and your next meeting in under a minute."
              : "The owner hasn't logged any check-ins yet. Check back after the next daily sync."
          }
          action={
            isOwner && onNewCheckIn ? (
              <Button variant="primary" size="sm" onClick={onNewCheckIn}>
                <Plus className="size-3.5" aria-hidden />
                Create today&apos;s check-in
              </Button>
            ) : undefined
          }
        />
      ) : (
        <EmptyState
          icon={CalendarSearch}
          title={emptyTitle ?? `No check-in on ${selectedDate ? formatDateMedium(selectedDate) : "this date"}`}
          hint={
            emptyHint ??
            "Nothing was logged for this date. Pick another day on the calendar or clear the filter to see every check-in."
          }
          action={
            <Button variant="secondary" size="sm" onClick={onClearFilter}>
              <X className="size-3.5" aria-hidden />
              Clear filter
            </Button>
          }
        />
      )}
    </section>
  );
}
