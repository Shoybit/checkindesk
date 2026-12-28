"use client";

import {
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CalendarX2,
  Clock3,
  ExternalLink,
  MapPin,
  Timer,
  Video,
  VideoOff,
} from "lucide-react";
import { formatDateMedium, formatDuration, formatEndTime, formatTime, getCountdown } from "@/lib/date";
import { buildGoogleCalendarUrl } from "@/lib/calendar";
import { downloadMeetingIcs } from "@/lib/ics";
import { getMeetingsOnDate, getNextMeeting, meetingEnd, meetingStart, meetingTypeOf } from "@/lib/meetings";
import { statusSummary } from "@/lib/status";
import type { CheckIn, ViewMode } from "@/lib/types";
import { cn, normalizeUrl, providerFromUrl, providerShortLabel } from "@/lib/utils";
import { MeetingModeBadge } from "./MeetingModeBadge";
import { buttonClass, Button } from "./ui/Button";
import { EmptyState } from "./ui/EmptyState";
import { MeetingStatusPill } from "./ui/StatusPill";
import { useToast } from "./ui/Toast";

interface NextMeetingCardProps {
  checkIns: CheckIn[];
  now: Date;
  today: string;
  mode: ViewMode;
}

export function NextMeetingCard({ checkIns, now, today, mode }: NextMeetingCardProps) {
  const toast = useToast();
  const next = getNextMeeting(checkIns, now);

  if (!next) {
    return (
      <section aria-labelledby="next-meeting-heading" className="relative overflow-hidden rounded-xl border border-line bg-surface p-5">
        <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 h-48 w-80 -translate-x-1/2 rounded-full bg-indigo-500/[0.1] blur-3xl" />
        <div className="relative">
          <h2
            id="next-meeting-heading"
            className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-indigo-300"
          >
            <span className="flex size-6 items-center justify-center rounded-md border border-indigo-500/25 bg-indigo-500/15">
              <CalendarClock className="size-3.5" aria-hidden />
            </span>
            Next Meeting
          </h2>
          <EmptyState
            className="mt-4 border-line-2 bg-surface-2/60 py-8"
            icon={CalendarX2}
            title="No upcoming meeting"
            hint={
              mode === "owner"
                ? "Attach a meeting to today's check-in from the composer and it will appear here with a one-click calendar invite."
                : "Nothing is scheduled right now. Suggest a new time on the latest check-in to put a slot on the calendar."
            }
          />
        </div>
      </section>
    );
  }

  const { checkIn, meeting } = next;
  const start = meetingStart(meeting);
  const end = meetingEnd(meeting);
  const countdown = getCountdown(start, end, now);
  const isInPerson = meetingTypeOf(meeting) === "IN_PERSON";
  const url = isInPerson ? undefined : normalizeUrl(meeting.url);
  const provider = providerFromUrl(url);
  const location = meeting.location?.trim() ?? "";
  const isLive = countdown.tone === "live";
  const fromToday = checkIn.date === today;
  const summary = statusSummary(checkIn, mode, now);
  const meetingsOnDate = getMeetingsOnDate(checkIns, meeting.date);

  function handleAddToCalendar() {
    downloadMeetingIcs(checkIn, meeting, now);
    toast({
      variant: "success",
      title: "Calendar invite downloaded",
      description: `${formatDateMedium(meeting.date)} · ${formatTime(meeting.time)} — open the .ics file to add it to your calendar.`,
    });
  }

  return (
    <section
      aria-labelledby="next-meeting-heading"
      className="relative overflow-hidden rounded-xl border border-line bg-surface p-5"
    >
      {/* Ambient indigo glow + hairline top accent */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 h-48 w-80 -translate-x-1/2 rounded-full bg-indigo-500/[0.16] blur-3xl"
      />
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/70 to-transparent"
      />

      <div className="relative">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="next-meeting-heading"
            className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-indigo-300"
          >
            <span className="flex size-6 items-center justify-center rounded-md border border-indigo-500/25 bg-indigo-500/15">
              <CalendarClock className="size-3.5" aria-hidden />
            </span>
            Next Meeting
          </h2>
          {isLive ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium leading-4 text-emerald-300">
              <span className="relative flex size-1.5" aria-hidden>
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                <span className="relative inline-flex size-1.5 rounded-full bg-emerald-400" />
              </span>
              Live now
            </span>
          ) : (
            <MeetingStatusPill status={meeting.status} />
          )}
        </div>

        {/* Plain-language status summary */}
        <p className="mt-3 flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none",
              summary.pill,
            )}
          >
            {summary.label}
          </span>
          <span className="font-mono text-[10px] tabular-nums text-zinc-500">
            {formatDateMedium(checkIn.date)}
          </span>
        </p>

        {/* Date + time directly under the heading, always in Asia/Dhaka */}
        <div className="mt-4">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5 font-mono text-xs tabular-nums text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-3.5 text-indigo-300/80" aria-hidden />
              <span className="text-[13px] font-semibold text-zinc-100">{formatDateMedium(meeting.date)}</span>
              {meeting.date === today ? (
                <span className="rounded border border-line bg-surface-2 px-1 py-px font-sans text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                  Today
                </span>
              ) : null}
              {meetingsOnDate.length > 1 ? (
                <span className="rounded-full border border-line bg-surface-2 px-1.5 py-0.5 font-sans text-[9px] font-medium text-zinc-400">
                  {meetingsOnDate.length} meetings
                </span>
              ) : null}
            </span>
            <span className="text-zinc-700" aria-hidden>
              ·
            </span>
            <span className="text-[11px] text-zinc-500">Asia/Dhaka</span>
            <span className="text-zinc-700" aria-hidden>
              ·
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="size-3.5 text-zinc-500" aria-hidden />
              {formatDuration(meeting.durationMin)}
            </span>
          </p>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <p className="flex flex-wrap items-baseline gap-x-2 font-mono tabular-nums">
              <span className="text-[32px] font-semibold leading-none tracking-tight text-zinc-50">
                {formatTime(meeting.time)}
              </span>
              <span className="text-base font-medium text-zinc-500">
                – {formatEndTime(meeting.time, meeting.durationMin)}
              </span>
            </p>
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums text-indigo-200"
              aria-label={`Starts ${countdown.label}`}
            >
              <Timer className="size-3.5" aria-hidden />
              {countdown.label}
            </span>
          </div>
          <a
            href={buildGoogleCalendarUrl(meeting)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400 transition-colors hover:text-indigo-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
          >
            <CalendarPlus className="size-3.5" aria-hidden />
            Add to Google Calendar
          </a>
        </div>

        {/* Mode block: crisp mode badge + join link for online meetings, venue for in-person */}
        <div className="mt-4 space-y-2.5">
          <MeetingModeBadge meeting={meeting} />
          {isInPerson ? (
            <div className="flex items-center gap-2 rounded-lg border border-line-2 bg-surface-2 px-3.5 py-3 text-[13px] leading-snug text-zinc-200">
              <MapPin className="size-3.5 shrink-0 text-indigo-300" aria-hidden />
              <span className="break-words font-medium">{location || "Location to be confirmed"}</span>
            </div>
          ) : url ? (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClass({ variant: "primary", size: "md", className: "w-full" })}
            >
              <Video className="size-4" aria-hidden />
              {mode === "reviewer" ? "Join Meeting" : providerShortLabel(provider)}
              <ExternalLink className="size-3 opacity-70" aria-hidden />
            </a>
          ) : (
            mode === "reviewer" ? (
              <p className="inline-flex items-center gap-2 text-xs text-zinc-500">
                <VideoOff className="size-3.5" aria-hidden />
                Link pending from Admin
              </p>
            ) : (
              <span className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong px-3 text-xs text-zinc-500">
                <VideoOff className="size-3.5" aria-hidden />
                No meeting link
              </span>
            )
          )}
        </div>

        <div className="mt-3 rounded-lg border border-line-2 bg-surface-2 px-3.5 py-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Agenda</p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-200">{meeting.agenda}</p>
        </div>

        <div className="mt-3">
          <Button variant="secondary" size="md" className="w-full" onClick={handleAddToCalendar}>
            <CalendarPlus className="size-4" aria-hidden />
            Download .ics
          </Button>
        </div>

        <p className="mt-3 text-[11px] leading-relaxed text-zinc-500">
          {fromToday ? "Attached to today's check-in" : `Attached to the ${formatDateMedium(checkIn.date)} check-in`}
          <span className="mx-1.5 text-zinc-700" aria-hidden>
            ·
          </span>
          <span className="font-mono text-zinc-600">.ics</span> invite ready
        </p>
      </div>
    </section>
  );
}
