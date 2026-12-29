"use client";

import { useState } from "react";
import { CalendarClock, CalendarPlus, CalendarRange, Clock3, ExternalLink, MapPin, Video } from "lucide-react";
import { formatDateLong, formatEndTime, formatRelative, formatTime, formatTimestamp } from "@/lib/date";
import { buildGoogleCalendarUrl } from "@/lib/calendar";
import { downloadMeetingIcs } from "@/lib/ics";
import { collectMeetingLog, collectMeetings, meetingEnd, meetingTypeOf } from "@/lib/meetings";
import type { MeetingLogEntry } from "@/lib/meetings";
import { meetingLogPill, meetingStatusLabel, statusSummary } from "@/lib/status";
import type { CheckIn, ViewMode } from "@/lib/types";
import { cn, normalizeUrl, providerFromUrl, providerShortLabel } from "@/lib/utils";
import { AdminReschedulePanel } from "./AdminReschedulePanel";
import { MeetingModeBadge } from "./MeetingModeBadge";
import { NoteThread } from "./NoteThread";
import { buttonClass } from "./ui/Button";
import { EmptyState } from "./ui/EmptyState";
import { useToast } from "./ui/Toast";

type MeetingSection = "upcoming" | "requests" | "past";

interface MeetingsLogProps {
  checkIns: CheckIn[];
  now: Date;
  adminName?: string;
  onCheckInUpdated?: (checkIn: CheckIn) => void;
  activityHighlightId?: string | null;
  mode?: ViewMode;
}

/** Complete meeting history: active slots, prior dates from history[], and pending requests. */
export function MeetingsLog({
  checkIns,
  now,
  adminName,
  onCheckInUpdated,
  activityHighlightId,
  mode = "owner",
}: MeetingsLogProps) {
  const [activeSection, setActiveSection] = useState<MeetingSection>("upcoming");
  const toast = useToast();
  const entries = collectMeetingLog(checkIns);
  const meetingsByDate = new Map<string, number>();
  for (const meeting of collectMeetings(checkIns)) {
    meetingsByDate.set(meeting.date, (meetingsByDate.get(meeting.date) ?? 0) + 1);
  }
  const checkInById = new Map(checkIns.map((checkIn) => [checkIn.id, checkIn]));
  const pendingInitialRequestIds = new Set(
    checkIns
      .filter(
        (checkIn): checkIn is CheckIn =>
          checkIn?.meeting?.status === "PENDING" &&
          (checkIn.meeting?.rescheduleRequest?.status === "PENDING_ADMIN_APPROVAL" ||
            checkIn.meeting?.rescheduleRequest?.status === "PENDING_REVIEWER_APPROVAL"),
      )
      .map((checkIn) => checkIn.id),
  );
  const upcomingEntries = entries.filter(
    (entry) =>
      !entry.isRequest &&
      !entry.isHistory &&
      entry.status !== "CANCELLED" &&
      !pendingInitialRequestIds.has(entry.checkInId) &&
      meetingEnd(entry).getTime() > now.getTime(),
  );
  const requestEntries = entries.filter((entry) => entry.isRequest);
  const pastEntries = entries.filter(
    (entry) =>
      !entry.isRequest &&
      (entry.isHistory || entry.status === "CANCELLED" || meetingEnd(entry).getTime() <= now.getTime()),
  );
  const sections: Record<MeetingSection, MeetingLogEntry[]> = {
    upcoming: upcomingEntries,
    requests: requestEntries,
    past: pastEntries,
  };
  const sectionEntries = mode === "reviewer" ? sections[activeSection] : entries;

  return (
    <section id="timeline" aria-labelledby="meetings-log-heading" className="scroll-mt-36 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarRange className="size-4 text-zinc-500" aria-hidden />
          <h2 id="meetings-log-heading" className="text-sm font-semibold tracking-tight text-zinc-100">
            Meetings log
          </h2>
          <span
            className="inline-flex h-5 min-w-[22px] items-center justify-center rounded-md border border-line bg-surface px-1.5 font-mono text-[10px] font-medium tabular-nums text-zinc-400"
            aria-label={`${entries.length} meetings`}
          >
            {entries.length}
          </span>
        </div>
        <span className="text-[11px] text-zinc-600">Newest first · Asia/Dhaka</span>
      </div>

      {mode === "reviewer" ? (
        <div
          role="tablist"
          aria-label="Meeting sections"
          className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-line bg-surface p-1"
        >
          {[
            { id: "upcoming" as const, label: "Upcoming" },
            { id: "requests" as const, label: "Requests" },
            { id: "past" as const, label: "Past / Cancelled" },
          ].map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`meeting-tab-${id}`}
              aria-selected={activeSection === id}
              aria-controls="meeting-tabpanel"
              onClick={() => setActiveSection(id)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60",
                activeSection === id
                  ? "bg-indigo-500/15 text-indigo-100"
                  : "text-zinc-500 hover:bg-white/4 hover:text-zinc-200",
              )}
            >
              {label}
              <span className="font-mono text-[10px] tabular-nums text-zinc-500">{sections[id].length}</span>
            </button>
          ))}
        </div>
      ) : null}

      <div
        id={mode === "reviewer" ? "meeting-tabpanel" : undefined}
        role={mode === "reviewer" ? "tabpanel" : undefined}
        aria-labelledby={mode === "reviewer" ? `meeting-tab-${activeSection}` : undefined}
      >
        {sectionEntries.length === 0 ? (
          <EmptyState
            icon={CalendarRange}
            title={
              mode !== "reviewer"
                ? "No meetings logged yet"
                : activeSection === "upcoming"
                  ? "No upcoming meetings"
                  : activeSection === "requests"
                    ? "No pending meeting requests"
                    : "No past or cancelled meetings"
            }
            hint={
              mode !== "reviewer"
                ? "Attach a next meeting to a check-in to start building the meeting history here."
                : activeSection === "upcoming"
                  ? "Confirmed meetings will appear here with a join link and calendar export."
                  : activeSection === "requests"
                    ? "Reviewer meeting and reschedule requests awaiting a decision will appear here."
                    : "Older and cancelled meeting slots will appear here."
            }
          />
        ) : (
          <div className="space-y-3">
            {sectionEntries.map((entry) => {
            const statusLabel = meetingStatusLabel(entry, now);
            const statusPill = meetingLogPill(entry, now);
            const isInPerson = meetingTypeOf(entry) === "IN_PERSON";
            const url = !isInPerson ? normalizeUrl(entry.url) : undefined;
            const provider = providerFromUrl(url);
            const isMuted = entry.isHistory || entry.status === "CANCELLED";
            const sourceCheckIn = checkInById.get(entry.checkInId);
            const activeMeeting = sourceCheckIn?.meeting;
            const summary = sourceCheckIn ? statusSummary(sourceCheckIn, mode, now) : null;
            const requestedLabel = `${formatDateLong(entry.date)} at ${formatTime(entry.time)} (Asia/Dhaka)`;

            return (
              <article
                key={entry.id}
                data-checkin-id={entry.checkInId}
                className={cn(
                  "rounded-xl border p-4 transition-colors duration-150 sm:p-5",
                  isMuted
                    ? "border-line bg-surface/70"
                    : entry.isRequest
                      ? "border-indigo-500/30 bg-surface"
                      : "border-line bg-surface hover:border-line-strong",
                  activityHighlightId === entry.checkInId && "ring-2 ring-indigo-400/70 ring-offset-2 ring-offset-canvas",
                )}
              >
                <div className="flex flex-wrap items-center gap-2.5 border-b border-line-2 pb-3">
                  {summary ? (
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none",
                        summary.pill,
                      )}
                    >
                      {summary.label}
                    </span>
                  ) : null}
                </div>

                <div className="mt-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-[13px] font-semibold tabular-nums text-zinc-100">
                      <span>{formatDateLong(entry.date)}</span>
                      <span className="text-zinc-700" aria-hidden>
                        ·
                      </span>
                      <span className="text-[15px] text-zinc-50">
                        {formatTime(entry.time)} – {formatEndTime(entry.time, entry.durationMin)}
                      </span>
                    </p>
                    {!entry.isHistory && !entry.isRequest && entry.status !== "CANCELLED" ? (
                      <a
                        href={buildGoogleCalendarUrl(entry)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400 transition-colors hover:text-indigo-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
                      >
                        <CalendarPlus className="size-3.5" aria-hidden />
                        Add to Google Calendar
                      </a>
                    ) : null}
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="size-3" aria-hidden />
                        {entry.durationMin} min
                      </span>
                      <span className="text-zinc-700" aria-hidden>
                        ·
                      </span>
                      <span>Asia/Dhaka</span>
                      {!entry.isHistory && !entry.isRequest && meetingsByDate.has(entry.date) ? (
                        <>
                          <span className="text-zinc-700" aria-hidden>
                            ·
                          </span>
                          <span className="rounded-full border border-line bg-surface-2 px-1.5 py-0.5 font-sans text-[9px] font-medium text-zinc-400">
                            {meetingsByDate.get(entry.date)} meeting{meetingsByDate.get(entry.date) === 1 ? "" : "s"}
                          </span>
                        </>
                      ) : null}
                      {entry.projectName ? (
                        <>
                          <span className="text-zinc-700" aria-hidden>
                            ·
                          </span>
                          <span className="text-indigo-200/80">{entry.projectName}</span>
                        </>
                      ) : null}
                      {entry.by ? (
                        <>
                          <span className="text-zinc-700" aria-hidden>
                            ·
                          </span>
                          <span>
                            {entry.isRequest ? "Proposed by" : "Changed by"}{" "}
                            <span className="text-zinc-300">{entry.by}</span>
                          </span>
                        </>
                      ) : null}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-[11px] font-medium leading-none",
                      statusPill,
                    )}
                  >
                    {statusLabel}
                  </span>
                </div>

                <div className="mt-3 rounded-lg border border-line-2 bg-surface-2 px-3.5 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Agenda</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-zinc-200">{entry.agenda}</p>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <MeetingModeBadge meeting={entry} cancelled={entry.status === "CANCELLED"} />
                  {isInPerson ? (
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-[12.5px] text-zinc-300">
                      <MapPin className="size-3.5 shrink-0 text-indigo-300" aria-hidden />
                      <span className="break-words">{entry.location || "Location to be confirmed"}</span>
                    </span>
                  ) : url ? (
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-3 text-xs font-medium text-indigo-200 transition-colors duration-150 hover:bg-indigo-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
                    >
                      <Video className="size-3.5" aria-hidden />
                      {mode === "reviewer" ? "Join Meeting" : providerShortLabel(provider)}
                      <ExternalLink className="size-3 opacity-70" aria-hidden />
                    </a>
                  ) : (
                    mode === "reviewer" ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
                        <Video className="size-3.5" aria-hidden />
                        Link pending from Admin
                      </span>
                    ) : (
                      <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dashed border-line-strong px-3 text-xs text-zinc-500">
                        <Video className="size-3.5" aria-hidden />
                        Online · No meeting link
                      </span>
                    )
                  )}
                  {mode === "reviewer" &&
                  activeSection === "upcoming" &&
                  !entry.isRequest &&
                  sourceCheckIn &&
                  activeMeeting ? (
                    <button
                      type="button"
                      onClick={() => {
                        downloadMeetingIcs(sourceCheckIn, activeMeeting, now);
                        toast({
                          variant: "success",
                          title: "Calendar invite downloaded",
                          description: `${formatDateLong(entry.date)} · ${formatTime(entry.time)} — open the .ics file to add it to your calendar.`,
                        });
                      }}
                      aria-label={`Add ${formatDateLong(entry.date)} meeting to calendar`}
                      className={buttonClass({ variant: "secondary", size: "sm", className: "h-8 px-2.5" })}
                    >
                      <CalendarPlus className="size-3.5" aria-hidden />
                      .ics
                    </button>
                  ) : null}
                  {entry.isRequest ? (
                    <span className="ml-auto inline-flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-zinc-500">
                      <CalendarClock className="size-3" aria-hidden />
                      {formatRelative(entry.timestamp, now)}
                    </span>
                  ) : null}
                </div>

                {entry.isRequest ? (
                  <p className="mt-3 rounded-md border border-amber-500/25 bg-amber-500/[0.07] px-3 py-2 text-[12.5px] leading-relaxed text-amber-100">
                    <span className="font-semibold">New date requested:</span>{" "}
                    <span className="font-mono font-medium tabular-nums">{requestedLabel}</span>
                    {entry.note ? <span className="mt-1 block text-zinc-300">“{entry.note}”</span> : null}
                  </p>
                ) : entry.note ? (
                  <p className="mt-3 rounded-md border border-line bg-canvas/50 px-3 py-2 text-[12.5px] leading-relaxed text-zinc-300">
                    <span className="font-semibold text-zinc-200">Note</span>
                    <span className="mx-1.5 text-zinc-700" aria-hidden>
                      ·
                    </span>
                    {entry.note}
                    {entry.isHistory ? (
                      <span
                        className="ml-2 font-mono text-[10px] tabular-nums text-zinc-600"
                        title={formatTimestamp(entry.timestamp)}
                      >
                        ({formatRelative(entry.timestamp, now)})
                      </span>
                    ) : null}
                  </p>
                ) : null}

                {!entry.isHistory &&
                !entry.isRequest &&
                onCheckInUpdated &&
                sourceCheckIn?.meeting?.rescheduleRequest?.status === "PENDING_ADMIN_APPROVAL" ? (
                  <div className="mt-3">
                    <AdminReschedulePanel
                      checkIn={sourceCheckIn}
                      allCheckIns={checkIns}
                      now={now}
                      onUpdated={onCheckInUpdated}
                    />
                  </div>
                ) : null}

                {!entry.isHistory && !entry.isRequest && Boolean(entry.notes?.length) ? (
                  <NoteThread notes={entry.notes} now={now} adminName={adminName} className="mt-3" />
                ) : null}
              </article>
            );
          })}
          </div>
        )}
      </div>
    </section>
  );
}
