"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CalendarPlus, CalendarRange, ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import {
  buildMonthGrid,
  formatDateMedium,
  formatTime,
  monthLabel,
  shiftMonth,
  WEEKDAY_LABELS,
  yearMonthOf,
} from "@/lib/date";
import { collectMeetings, findDateConflicts, type MeetingSlot } from "@/lib/meetings";
import { buildGoogleCalendarUrl } from "@/lib/calendar";
import { MEETING_STATUS_META } from "@/lib/status";
import type { CheckIn, MeetingStatus } from "@/lib/types";
import { averageProgress, cn } from "@/lib/utils";

interface MiniCalendarProps {
  today: string;
  checkIns: CheckIn[];
  selectedDate: string | null;
  /** Pass null (or toggle the same date) to clear the filter. */
  onSelectDate: (date: string | null) => void;
}

const DOT_PRIORITY: MeetingStatus[] = [
  "PENDING",
  "PENDING_ADMIN_APPROVAL",
  "PENDING_REVIEWER_APPROVAL",
  "RESCHEDULED",
  "CANCELLED",
  "APPROVED",
];

function meetingDot(meetings: MeetingSlot[]): string | null {
  for (const status of DOT_PRIORITY) {
    if (meetings.some((meeting) => meeting.status === status)) {
      return MEETING_STATUS_META[status].calendarDot;
    }
  }
  return null;
}

export function MiniCalendar({ today, checkIns, selectedDate, onSelectDate }: MiniCalendarProps) {
  const [view, setView] = useState(() => yearMonthOf(today));

  const cells = useMemo(() => buildMonthGrid(view.year, view.month), [view]);
  const slots = useMemo(() => collectMeetings(checkIns), [checkIns]);
  const checkInByDate = useMemo(() => {
    const map = new Map<string, CheckIn>();
    for (const checkIn of checkIns) map.set(checkIn.date, checkIn);
    return map;
  }, [checkIns]);
  const meetingsByDate = useMemo(() => {
    const map = new Map<string, MeetingSlot[]>();
    for (const slot of slots) {
      const list = map.get(slot.date) ?? [];
      list.push(slot);
      map.set(slot.date, list);
    }
    return map;
  }, [slots]);

  const navButton =
    "inline-flex size-7 items-center justify-center rounded-md border border-line bg-surface-2 text-zinc-400 transition-colors duration-150 hover:border-line-strong hover:bg-elevated hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60";

  const selectedCheckIn = selectedDate ? checkInByDate.get(selectedDate) : undefined;
  const selectedMeetings = selectedDate ? (meetingsByDate.get(selectedDate) ?? []) : [];
  const selectedConflicts = selectedDate ? findDateConflicts(slots, selectedDate) : [];

  function jumpToToday() {
    setView(yearMonthOf(today));
    onSelectDate(today);
  }

  return (
    <section aria-label="Monthly calendar" className="rounded-xl border border-line bg-surface p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight text-zinc-100">{monthLabel(view.year, view.month)}</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={jumpToToday}
            className="inline-flex h-7 items-center rounded-md px-2 text-[11px] font-medium text-zinc-400 transition-colors duration-150 hover:bg-white/[0.05] hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
          >
            Today
          </button>
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => setView((current) => shiftMonth(current.year, current.month, -1))}
            className={navButton}
          >
            <ChevronLeft className="size-3.5" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => setView((current) => shiftMonth(current.year, current.month, 1))}
            className={navButton}
          >
            <ChevronRight className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-1 text-center" aria-hidden>
        {WEEKDAY_LABELS.map((day) => (
          <span key={day} className="py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-600">
            {day}
          </span>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((cell) => {
          const checkIn = checkInByDate.get(cell.date);
          const meetings = meetingsByDate.get(cell.date) ?? [];
          const dot = meetingDot(meetings);
          const isToday = cell.date === today;
          const isSelected = selectedDate === cell.date;
          const hasMarkers = Boolean(checkIn) || Boolean(dot);

          const description: string[] = [];
          if (checkIn) {
            description.push(`${checkIn.entries.length} project${checkIn.entries.length === 1 ? "" : "s"} logged`);
          }
          if (meetings.length > 0) {
            description.push(
              `${meetings.length} meeting${meetings.length === 1 ? "" : "s"}: ` +
                meetings
                  .map(
                    (meeting) =>
                      `${formatTime(meeting.time)} (${MEETING_STATUS_META[meeting.status].label.toLowerCase()}${meeting.meetingType === "IN_PERSON" ? ", in-person" : ""})`,
                  )
                  .join(", "),
            );
          }
          const ariaLabel = `${formatDateMedium(cell.date)}${isToday ? ", today" : ""} — ${
            description.length > 0 ? description.join("; ") : "no activity"
          }`;

          return (
            <button
              key={cell.date}
              type="button"
              onClick={() => onSelectDate(isSelected ? null : cell.date)}
              aria-pressed={isSelected}
              aria-current={isToday ? "date" : undefined}
              aria-label={ariaLabel}
              className={cn(
                "relative flex h-9 w-full flex-col items-center justify-center rounded-lg font-mono text-[12px] font-medium tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70 focus-visible:ring-offset-1 focus-visible:ring-offset-surface",
                isSelected
                  ? "bg-indigo-500 text-white shadow-[0_6px_18px_-6px_rgba(99,102,241,0.9)]"
                  : isToday
                    ? "bg-indigo-500/[0.1] text-indigo-200 ring-1 ring-inset ring-indigo-400/40 hover:bg-indigo-500/[0.16]"
                    : cell.inMonth
                      ? "text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-50"
                      : "text-zinc-700 hover:bg-white/[0.03] hover:text-zinc-500",
              )}
            >
              <span className={cn("leading-none", hasMarkers && "-translate-y-[3px]")}>{cell.day}</span>
              {hasMarkers ? (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 bottom-[4px] flex items-center justify-center gap-[3px]"
                >
                  {checkIn ? (
                    <span
                      className={cn(
                        "size-1 rounded-full",
                        isSelected ? "bg-white" : cell.inMonth ? "bg-indigo-400" : "bg-indigo-400/40",
                      )}
                    />
                  ) : null}
                  {dot ? <span className={cn("size-1 rounded-full", dot, !cell.inMonth && "opacity-40")} /> : null}
                </span>
              ) : null}
              {meetings.length > 0 ? (
                <span
                  aria-hidden
                  className={cn(
                    "absolute right-0.5 top-0.5 inline-flex min-w-3.5 items-center justify-center rounded-full px-0.5 font-sans text-[8px] font-semibold leading-3 tabular-nums",
                    isSelected ? "bg-white/20 text-white" : "bg-surface-2 text-zinc-300",
                  )}
                >
                  {meetings.length}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] text-zinc-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-indigo-400" aria-hidden />
          Check-in
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden />
          Approved
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-amber-400" aria-hidden />
          Pending
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-sky-400" aria-hidden />
          Rescheduled
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-rose-400" aria-hidden />
          Cancelled
        </span>
      </div>

      <div className="mt-3 rounded-lg border border-line-2 bg-surface-2 p-3" aria-live="polite">
        {selectedDate ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[11px] font-semibold tabular-nums text-zinc-200">
                {formatDateMedium(selectedDate)}
                {selectedDate === today ? (
                  <span className="ml-1.5 rounded border border-line bg-canvas/60 px-1 py-px font-sans text-[9px] font-medium uppercase tracking-wider text-zinc-500">
                    Today
                  </span>
                ) : null}
              </p>
              <button
                type="button"
                onClick={() => onSelectDate(null)}
                className="rounded text-[11px] font-medium text-indigo-300 transition-colors duration-150 hover:text-indigo-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
              >
                Clear filter
              </button>
            </div>

            <div className="mt-2 space-y-1 text-[11px] leading-relaxed text-zinc-400">
              {selectedCheckIn ? (
                <p>
                  <span className="font-medium text-zinc-200">
                    {selectedCheckIn.entries.length} project{selectedCheckIn.entries.length === 1 ? "" : "s"}
                  </span>{" "}
                  · Avg{" "}
                  <span className="font-mono font-medium tabular-nums text-zinc-200">
                    {averageProgress(selectedCheckIn.entries)}%
                  </span>{" "}
                  logged
                </p>
              ) : (
                <p className="text-zinc-500">No check-in logged on this date.</p>
              )}
              {selectedMeetings.length > 0 ? (
                <p className="font-medium text-zinc-300">
                  {selectedMeetings.length} meeting{selectedMeetings.length === 1 ? "" : "s"}
                </p>
              ) : (
                <p className="text-zinc-500">No meetings scheduled on this date.</p>
              )}
              {selectedMeetings.map((meeting) => (
                <div key={`${meeting.checkInId}-${meeting.time}`} className="flex items-start gap-1.5">
                  <span
                    className={cn("mt-1 size-1.5 shrink-0 rounded-full", MEETING_STATUS_META[meeting.status].calendarDot)}
                    aria-hidden
                  />
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-1.5">
                      <span className="font-mono tabular-nums text-zinc-300">{formatTime(meeting.time)}</span> ·{" "}
                      {meeting.label}
                      <span className="text-zinc-500"> · {MEETING_STATUS_META[meeting.status].label}</span>
                    </p>
                    {meeting.status !== "CANCELLED" ? (
                      <a
                        href={buildGoogleCalendarUrl(meeting)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-zinc-500 transition-colors hover:text-indigo-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
                      >
                        <CalendarPlus className="size-3" aria-hidden />
                        Add to Google Calendar
                      </a>
                    ) : null}
                    {meeting.meetingType === "IN_PERSON" ? (
                      <p className="mt-0.5 flex items-start gap-1 text-[10px] leading-relaxed text-zinc-500">
                        <MapPin className="mt-px size-2.5 shrink-0 text-indigo-300/80" aria-hidden />
                        <span>
                          In-Person{meeting.location ? ` · ${meeting.location}` : ""}
                        </span>
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            {selectedConflicts.length > 0 ? (
              <div
                role="status"
                className="mt-2.5 flex animate-fade-in items-start gap-2 rounded-md border border-amber-500/25 bg-amber-500/[0.07] px-2.5 py-2 text-[11px] leading-relaxed text-amber-200"
              >
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-400" aria-hidden />
                <div>
                  <p className="font-semibold text-amber-100">Time-slot conflict</p>
                  {selectedConflicts.map((conflict, index) => (
                    <p key={`${conflict.a.checkInId}-${conflict.b.checkInId}-${index}`} className="mt-0.5">
                      <span className="font-mono tabular-nums text-amber-100">{formatTime(conflict.a.time)}</span>{" "}
                      {conflict.a.label} overlaps{" "}
                      <span className="font-mono tabular-nums text-amber-100">{formatTime(conflict.b.time)}</span>{" "}
                      {conflict.b.label}.
                    </p>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <p className="flex items-start gap-2 text-[11px] leading-relaxed text-zinc-500">
            <CalendarRange className="mt-0.5 size-3.5 shrink-0 text-zinc-600" aria-hidden />
            Click a date to filter the timeline and check for meeting overlaps.
          </p>
        )}
      </div>
    </section>
  );
}
