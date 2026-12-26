"use client";

import { CalendarClock, CalendarRange, Clock3, ExternalLink, MapPin, Video } from "lucide-react";
import { formatDateLong, formatEndTime, formatRelative, formatTime, formatTimestamp } from "@/lib/date";
import { collectMeetingLog, meetingTypeOf } from "@/lib/meetings";
import { meetingLogPill, meetingStatusLabel, statusSummary } from "@/lib/status";
import type { CheckIn } from "@/lib/types";
import { cn, normalizeUrl, providerFromUrl, providerShortLabel } from "@/lib/utils";
import { AdminReschedulePanel } from "./AdminReschedulePanel";
import { MeetingModeBadge } from "./MeetingModeBadge";
import { NoteThread } from "./NoteThread";
import { EmptyState } from "./ui/EmptyState";

interface MeetingsLogProps {
  checkIns: CheckIn[];
  now: Date;
  onCheckInUpdated?: (checkIn: CheckIn) => void;
}

/** Complete meeting history: active slots, prior dates from history[], and pending requests. */
export function MeetingsLog({ checkIns, now, onCheckInUpdated }: MeetingsLogProps) {
  const entries = collectMeetingLog(checkIns);
  const checkInById = new Map(checkIns.map((checkIn) => [checkIn.id, checkIn]));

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

      {entries.length === 0 ? (
        <EmptyState
          icon={CalendarRange}
          title="No meetings logged yet"
          hint="Attach a next meeting to a check-in to start building the meeting history here."
        />
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => {
            const statusLabel = meetingStatusLabel(entry, now);
            const statusPill = meetingLogPill(entry, now);
            const isInPerson = meetingTypeOf(entry) === "IN_PERSON";
            const url = !isInPerson ? normalizeUrl(entry.url) : undefined;
            const provider = providerFromUrl(url);
            const isMuted = entry.isHistory;
            const sourceCheckIn = checkInById.get(entry.checkInId);
            const summary = sourceCheckIn ? statusSummary(sourceCheckIn, "owner", now) : null;
            const requestedLabel = `${formatDateLong(entry.date)} at ${formatTime(entry.time)} (Asia/Dhaka)`;

            return (
              <article
                key={entry.id}
                className={cn(
                  "rounded-xl border p-4 transition-colors duration-150 sm:p-5",
                  isMuted
                    ? "border-line bg-surface/70"
                    : entry.isRequest
                      ? "border-indigo-500/30 bg-surface"
                      : "border-line bg-surface hover:border-line-strong",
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
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="size-3" aria-hidden />
                        {entry.durationMin} min
                      </span>
                      <span className="text-zinc-700" aria-hidden>
                        ·
                      </span>
                      <span>Asia/Dhaka</span>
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
                      {providerShortLabel(provider)}
                      <ExternalLink className="size-3 opacity-70" aria-hidden />
                    </a>
                  ) : (
                    <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dashed border-line-strong px-3 text-xs text-zinc-500">
                      <Video className="size-3.5" aria-hidden />
                      Online · No meeting link
                    </span>
                  )}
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
                      now={now}
                      onUpdated={onCheckInUpdated}
                    />
                  </div>
                ) : null}

                {!entry.isHistory && !entry.isRequest && Boolean(entry.notes?.length) ? (
                  <NoteThread notes={entry.notes} now={now} className="mt-3" />
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
