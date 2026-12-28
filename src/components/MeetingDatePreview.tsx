"use client";

import { formatTime } from "@/lib/date";
import { findExactTimeConflict, type MeetingSlot } from "@/lib/meetings";
import { MEETING_STATUS_META } from "@/lib/status";
import { cn } from "@/lib/utils";
import { buildGoogleCalendarUrl } from "@/lib/calendar";
import { CalendarPlus } from "lucide-react";

interface MeetingDatePreviewProps {
  slots: MeetingSlot[];
  date: string;
  time: string;
  excludeCheckInId?: string;
}

export function MeetingDatePreview({ slots, date, time, excludeCheckInId }: MeetingDatePreviewProps) {
  if (!date) return null;
  const meetings = slots
    .filter((slot) => slot.date === date && slot.checkInId !== excludeCheckInId)
    .sort((a, b) => a.time.localeCompare(b.time));
  const conflict = findExactTimeConflict(slots, date, time, excludeCheckInId);

  return (
    <div className="rounded-md border border-line-2 bg-canvas/40 px-2.5 py-2 text-[11px]">
      <p className="font-medium text-zinc-400">
        Meetings on this date <span className="font-mono tabular-nums text-zinc-500">({meetings.length})</span>
      </p>
      {meetings.length > 0 ? (
        <ul className="mt-1 space-y-0.5">
          {meetings.map((meeting) => (
            <li key={`${meeting.checkInId}-${meeting.time}`} className="space-y-0.5">
              <div className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="font-mono tabular-nums text-zinc-300">{formatTime(meeting.time)}</span>
                <span className="text-zinc-600">·</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-zinc-400">
                  <span className={cn("size-1.5 rounded-full", MEETING_STATUS_META[meeting.status].dot)} aria-hidden />
                  {MEETING_STATUS_META[meeting.status].label}
                </span>
                <span className="truncate text-zinc-500">· {meeting.label}</span>
              </div>
              {meeting.status !== "CANCELLED" ? (
                <a
                  href={buildGoogleCalendarUrl(meeting)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] font-medium text-zinc-500 transition-colors hover:text-indigo-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
                >
                  <CalendarPlus className="size-3" aria-hidden />
                  Add to Google Calendar
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-zinc-600">No other meetings scheduled.</p>
      )}
      {conflict ? (
        <p role="alert" className="mt-1.5 font-semibold text-rose-300">
          This time slot is already booked
        </p>
      ) : null}
    </div>
  );
}
