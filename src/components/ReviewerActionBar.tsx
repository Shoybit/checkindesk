"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CalendarX2,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Loader2,
  MapPin,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Video,
} from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import {
  addDays,
  formatDateMedium,
  formatRelative,
  formatTime,
  isoToDhakaDate,
  isoToDhakaTime,
  toDhakaInstant,
} from "@/lib/date";
import { collectMeetings, findOverlap, meetingTypeOf } from "@/lib/meetings";
import { DECISION_META, statusSummary } from "@/lib/status";
import type {
  CheckIn,
  ReviewDecision,
  ReviewRespondResponse,
  ReviewerWorkspaceState,
} from "@/lib/types";
import { averageProgress, cn, normalizeUrl, providerFromUrl, providerLabel } from "@/lib/utils";
import { MeetingDateTime, MeetingModeBadge } from "./MeetingModeBadge";
import { NoteThread } from "./NoteThread";
import { Button } from "./ui/Button";
import { FieldError, Input, Textarea, labelClass } from "./ui/Field";
import { useToast } from "./ui/Toast";

type Panel = "reschedule" | "note" | "cancel" | null;

interface ReviewerActionBarProps {
  token: string;
  /** The latest check-in the reviewer is acting on. */
  checkIn: CheckIn;
  /** Every check-in, used to detect overlapping meeting slots. */
  allCheckIns: CheckIn[];
  reviewer: ReviewerWorkspaceState["reviewer"];
  today: string;
  now: Date;
  onResponded: (result: ReviewRespondResponse) => void;
}

export function ReviewerActionBar({
  token,
  checkIn,
  allCheckIns,
  reviewer,
  today,
  now,
  onResponded,
}: ReviewerActionBarProps) {
  const toast = useToast();
  const [panel, setPanel] = useState<Panel>(null);
  const [submitting, setSubmitting] = useState<ReviewDecision | null>(null);

  const [rescheduleDate, setRescheduleDate] = useState(() => addDays(today, 1));
  const [rescheduleTime, setRescheduleTime] = useState("11:00");
  const [rescheduleNote, setRescheduleNote] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const response = checkIn.response;
  const avg = averageProgress(checkIn.entries);
  const projectCount = checkIn.entries.length;
  const meeting = checkIn.meeting;
  const pendingRequest = meeting?.rescheduleRequest;
  const meetingCancelled = meeting?.status === "CANCELLED";
  const counterPending = pendingRequest?.status === "PENDING_REVIEWER_APPROVAL" && !meetingCancelled;
  const reviewerPending = pendingRequest?.status === "PENDING_ADMIN_APPROVAL" && !meetingCancelled;
  const hasApproved = response?.decision === "APPROVED" && !counterPending && !meetingCancelled;

  const isInPerson = meeting ? meetingTypeOf(meeting) === "IN_PERSON" : false;
  const meetingLocation = meeting?.location?.trim() ?? "";
  const meetUrl = meeting && !isInPerson ? normalizeUrl(meeting.url) : undefined;
  const meetProvider = providerFromUrl(meetUrl);
  const summary = statusSummary(checkIn, "reviewer", now);
  const SummaryIcon =
    summary.tone === "emerald"
      ? CheckCircle2
      : summary.tone === "rose"
        ? CalendarX2
        : summary.tone === "sky"
          ? CalendarClock
          : Clock3;

  const slots = collectMeetings(allCheckIns);
  const conflict =
    panel === "reschedule" && rescheduleDate && rescheduleTime
      ? findOverlap(
          { date: rescheduleDate, time: rescheduleTime, durationMin: checkIn.meeting?.durationMin ?? 30 },
          slots,
          checkIn.id,
        )
      : undefined;

  function toggleNotePanel() {
    setErrors({});
    setNoteDraft("");
    setPanel((current) => (current === "note" ? null : "note"));
  }

  function toggleReschedulePanel() {
    if (panel === "reschedule") {
      setPanel(null);
      setErrors({});
      return;
    }
    setErrors({});
    if (meeting && toDhakaInstant(meeting.date, meeting.time).getTime() > now.getTime()) {
      setRescheduleDate(meeting.date);
      setRescheduleTime(meeting.time);
    } else {
      setRescheduleDate(addDays(today, 1));
      setRescheduleTime("11:00");
    }
    setPanel("reschedule");
  }

  async function send(
    decision: ReviewDecision,
    extra: { note?: string; suggestedDate?: string; suggestedTime?: string },
  ) {
    if (submitting) return;
    setSubmitting(decision);
    try {
      const result = await apiFetch<ReviewRespondResponse>(
        `/api/sync/${encodeURIComponent(token)}/respond`,
        {
          method: "POST",
          body: { checkInId: checkIn.id, decision, ...extra },
        },
      );
      onResponded(result);
      setPanel(null);
      setErrors({});
      setNoteDraft("");
      setRescheduleNote("");

      if (decision === "APPROVED") {
        toast({
          variant: "success",
          title: counterPending ? "New time confirmed" : "Approval sent",
          description: counterPending
            ? "The admin's proposed time is now the confirmed meeting slot."
            : `The owner will see that you approved the ${formatDateMedium(checkIn.date)} check-in.`,
        });
      } else if (decision === "RESCHEDULED") {
        toast({
          variant: "success",
          title: "Change requested",
          description: `${formatDateMedium(extra.suggestedDate ?? today)} at ${formatTime(extra.suggestedTime ?? "11:00")} — sent to the admin for approval.`,
        });
      } else if (decision === "CANCELLED") {
        toast({
          variant: "success",
          title: "Meeting cancelled",
          description: "The admin has been notified and the meeting is marked Cancelled.",
        });
      } else {
        toast({
          variant: "success",
          title: "Note sent",
          description: "Your note is attached to the latest check-in.",
        });
      }
    } catch (error) {
      toast({ variant: "error", title: "Couldn't send your response", description: errorMessage(error) });
    } finally {
      setSubmitting(null);
    }
  }

  function handleApprove() {
    if (hasApproved || submitting) return;
    void send("APPROVED", {});
  }

  function handleRescheduleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const next: Record<string, string> = {};
    if (!rescheduleDate) next.date = "Pick a new date.";
    if (!rescheduleTime) next.time = "Pick a new time.";
    if (rescheduleDate && rescheduleTime) {
      if (toDhakaInstant(rescheduleDate, rescheduleTime).getTime() <= now.getTime()) {
        next.time = "Choose a time in the future (Asia/Dhaka).";
      }
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    void send("RESCHEDULED", {
      suggestedDate: rescheduleDate,
      suggestedTime: rescheduleTime,
      ...(rescheduleNote.trim() ? { note: rescheduleNote.trim() } : {}),
    });
  }

  function handleNoteSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const trimmed = noteDraft.trim();
    if (!trimmed) {
      setErrors({ note: "Write a short note before sending." });
      return;
    }
    setErrors({});
    void send("NOTE", { note: trimmed });
  }

  function handleCancelSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || meetingCancelled) return;
    setErrors({});
    void send("CANCELLED", { ...(noteDraft.trim() ? { note: noteDraft.trim() } : {}) });
  }

  const busy = submitting !== null;

  return (
    <div className="space-y-4">
      {/* Compact single-row sticky action bar on desktop; unpinned on mobile */}
      <section aria-label="Review actions" className="relative z-30 lg:sticky lg:top-[70px]">
        <div className="overflow-hidden rounded-xl border border-line-strong bg-elevated/95 shadow-[0_20px_50px_-28px_rgba(0,0,0,0.9)] backdrop-blur-xl">
          <div aria-hidden className="h-px w-full bg-gradient-to-r from-transparent via-indigo-400/70 to-transparent" />
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2 lg:flex-nowrap">
            <p className="flex min-w-0 items-center gap-2 truncate text-xs font-medium text-zinc-200">
              <ShieldCheck className="size-4 shrink-0 text-indigo-300" aria-hidden />
              <span className="truncate">
                Review <span className="text-zinc-500">· {reviewer.name}</span>
              </span>
            </p>

            <div className="flex flex-wrap items-center gap-1.5 lg:shrink-0 lg:flex-nowrap">
              {meetingCancelled ? (
                <span className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 text-xs font-semibold text-rose-200">
                  <CalendarX2 className="size-3.5" aria-hidden />
                  Cancelled
                </span>
              ) : (
                <Button
                  variant="success"
                  size="sm"
                  onClick={handleApprove}
                  disabled={busy || hasApproved}
                  className="shrink-0 whitespace-nowrap"
                  aria-label={
                    hasApproved
                      ? "Check-in approved"
                      : counterPending
                        ? "Approve proposed time"
                        : "Approve check-in"
                  }
                >
                  {submitting === "APPROVED" ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : hasApproved ? (
                    <CheckCheck className="size-3.5" aria-hidden />
                  ) : (
                    <Check className="size-3.5" aria-hidden />
                  )}
                  {hasApproved ? "Approved" : counterPending ? "Approve new time" : "Approve"}
                </Button>
              )}
              <Button
                variant={panel === "reschedule" ? "sky" : "secondary"}
                size="sm"
                onClick={toggleReschedulePanel}
                aria-expanded={panel === "reschedule"}
                aria-controls="reschedule-panel"
                disabled={busy || meetingCancelled}
                className="shrink-0 whitespace-nowrap"
              >
                <CalendarClock className="size-3.5" aria-hidden />
                Suggest Time
              </Button>
              <Button
                variant={panel === "note" ? "primary" : "secondary"}
                size="sm"
                onClick={toggleNotePanel}
                aria-expanded={panel === "note"}
                aria-controls="note-panel"
                disabled={busy}
                className="shrink-0 whitespace-nowrap"
              >
                <MessageSquarePlus className="size-3.5" aria-hidden />
                Note
              </Button>
              {meeting ? (
                <Button
                  variant={panel === "cancel" ? "danger" : "dangerGhost"}
                  size="sm"
                  onClick={() => {
                    setErrors({});
                    setNoteDraft("");
                    setPanel((current) => (current === "cancel" ? null : "cancel"));
                  }}
                  aria-expanded={panel === "cancel"}
                  aria-controls="cancel-panel"
                  disabled={busy || meetingCancelled}
                  className="shrink-0 whitespace-nowrap"
                >
                  <CalendarX2 className="size-3.5" aria-hidden />
                  Cancel
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* Status card directly above the timeline — never sticky */}
      <section aria-label="Review status" className="space-y-4 rounded-xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none",
              summary.pill,
            )}
          >
            <SummaryIcon className="size-3.5" aria-hidden />
            {summary.label}
          </span>
          <span className="ml-auto font-mono text-[11px] tabular-nums text-zinc-500">
            {formatDateMedium(checkIn.date)} · {projectCount} project{projectCount === 1 ? "" : "s"} · Avg{" "}
            <span className="text-zinc-300">{avg}%</span>
          </span>
        </div>

        {meeting ? (
          <div className="space-y-3 rounded-lg border border-line-2 bg-surface-2 p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <MeetingModeBadge meeting={meeting} cancelled={meetingCancelled} />
              {isInPerson ? (
                <span className="inline-flex min-w-0 items-center gap-1.5 text-[13px] text-zinc-200">
                  <MapPin className="size-3.5 shrink-0 text-indigo-300" aria-hidden />
                  <span className="break-words font-medium">{meetingLocation || "Location to be confirmed"}</span>
                </span>
              ) : meetUrl ? (
                <a
                  href={meetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    "inline-flex items-center gap-1.5 text-[13px] font-medium text-zinc-200 transition-colors duration-150 hover:text-indigo-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60",
                    meetingCancelled && "pointer-events-none text-zinc-500",
                  )}
                >
                  <Video className="size-3.5 text-sky-300" aria-hidden />
                  {providerLabel(meetProvider)}
                  {!meetingCancelled ? <ExternalLink className="size-3 opacity-70" aria-hidden /> : null}
                </a>
              ) : (
                <span className="text-[13px] text-zinc-500">No meeting link</span>
              )}
            </div>
            <MeetingDateTime date={meeting.date} time={meeting.time} durationMin={meeting.durationMin} />
          </div>
        ) : (
          <p className="rounded-lg border border-line-2 bg-surface-2 px-3.5 py-3 text-xs text-zinc-500">
            No meeting attached yet — suggesting a new time adds an online slot.
          </p>
        )}

        {meetingCancelled ? (
          <div className="rounded-lg border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-3 text-xs leading-relaxed text-rose-200">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <CalendarX2 className="size-3.5" aria-hidden />
              Meeting cancelled
            </span>
            <span className="ml-2 text-zinc-300">
              {pendingRequest?.decisionNote ?? response?.note ?? "This meeting is no longer active."}
            </span>
          </div>
        ) : pendingRequest ? (
          <div
            className={cn(
              "rounded-lg border px-3.5 py-3 text-xs leading-relaxed",
              counterPending
                ? "border-sky-500/25 bg-sky-500/[0.07] text-sky-200"
                : reviewerPending
                  ? "border-amber-500/25 bg-amber-500/[0.07] text-amber-200"
                  : "border-rose-500/20 bg-rose-500/[0.06] text-rose-200",
            )}
          >
            <span className="font-semibold">
              {counterPending
                ? "Admin proposed a new time"
                : reviewerPending
                  ? "Your suggested time is awaiting admin approval"
                  : "Your suggested time was declined"}
            </span>
            <span className="mx-2 font-mono tabular-nums">
              {formatDateMedium(isoToDhakaDate(pendingRequest.requestedAt))} ·{" "}
              {formatTime(isoToDhakaTime(pendingRequest.requestedAt))}
            </span>
            <span className="text-zinc-300">
              {counterPending
                ? "— click Approve new time to confirm."
                : reviewerPending
                  ? "— you'll see the admin's decision here."
                  : `— ${pendingRequest.decisionNote ?? "see the admin's note in Notes & Updates below."}`}
            </span>
            {response ? (
              <p className="mt-1 text-[11px] text-zinc-400">
                Latest response: <span className="font-medium">{DECISION_META[response.decision].label}</span> ·{" "}
                {formatRelative(response.respondedAt, now)}
              </p>
            ) : null}
          </div>
        ) : response ? (
          <p className="text-xs text-zinc-500">
            Latest response:{" "}
            <span className={cn("font-medium", DECISION_META[response.decision].text)}>
              {DECISION_META[response.decision].label}
            </span>{" "}
            · {formatRelative(response.respondedAt, now)}
          </p>
        ) : null}

        <NoteThread notes={checkIn.notes} now={now} />

        {panel === "reschedule" ? (
          <form
            id="reschedule-panel"
            onSubmit={handleRescheduleSubmit}
            noValidate
            className="animate-fade-in space-y-3 border-t border-line-2 pt-4"
          >
            <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-zinc-400">
              {isInPerson ? (
                <MapPin className="mt-px size-3.5 shrink-0 text-indigo-300" aria-hidden />
              ) : (
                <Video className="mt-px size-3.5 shrink-0 text-sky-300" aria-hidden />
              )}
              <span>
                {meeting ? (
                  isInPerson ? (
                    <>
                      Keeps the in-person meeting
                      {meetingLocation ? (
                        <>
                          {" "}
                          at <span className="font-medium text-zinc-200">{meetingLocation}</span>
                        </>
                      ) : null}
                      .
                    </>
                  ) : (
                    <>Keeps the online meeting{meetUrl ? " link" : ""}.</>
                  )
                ) : (
                  "Adds a new online meeting slot for the suggested time."
                )}
              </span>
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-4 lg:col-span-3">
                <label htmlFor="reschedule-date" className={labelClass}>
                  New date
                </label>
                <Input
                  id="reschedule-date"
                  type="date"
                  value={rescheduleDate}
                  onChange={(event) => {
                    setRescheduleDate(event.target.value);
                    setErrors((previous) => ({ ...previous, date: "", time: "" }));
                  }}
                  aria-invalid={Boolean(errors.date)}
                  aria-describedby={errors.date ? "err-reschedule-date" : undefined}
                  className="bg-canvas/80"
                />
                {errors.date ? <FieldError id="err-reschedule-date">{errors.date}</FieldError> : null}
              </div>
              <div className="sm:col-span-4 lg:col-span-3">
                <label htmlFor="reschedule-time" className={labelClass}>
                  New time
                </label>
                <Input
                  id="reschedule-time"
                  type="time"
                  step={300}
                  value={rescheduleTime}
                  onChange={(event) => {
                    setRescheduleTime(event.target.value);
                    setErrors((previous) => ({ ...previous, date: "", time: "" }));
                  }}
                  aria-invalid={Boolean(errors.time)}
                  aria-describedby={errors.time ? "err-reschedule-time" : undefined}
                  className="bg-canvas/80"
                />
                {errors.time ? <FieldError id="err-reschedule-time">{errors.time}</FieldError> : null}
              </div>
              <div className="sm:col-span-4 lg:col-span-6">
                <label htmlFor="reschedule-note" className={labelClass}>
                  Short note <span className="normal-case tracking-normal text-zinc-600">(optional)</span>
                </label>
                <Input
                  id="reschedule-note"
                  value={rescheduleNote}
                  onChange={(event) => setRescheduleNote(event.target.value)}
                  maxLength={300}
                  placeholder="e.g. Design review runs long — move it to 5:30 PM"
                  className="bg-canvas/80"
                />
              </div>
            </div>

            {conflict ? (
              <div
                role="status"
                className="flex animate-fade-in items-start gap-2.5 rounded-lg border border-amber-500/25 bg-amber-500/[0.07] px-3 py-2.5 text-xs leading-relaxed text-amber-200"
              >
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-400" aria-hidden />
                <p>
                  <span className="font-semibold text-amber-100">Time-slot conflict:</span> &ldquo;{conflict.label}
                  &rdquo; is already booked on {formatDateMedium(conflict.date)} at{" "}
                  <span className="font-mono tabular-nums text-amber-100">{formatTime(conflict.time)}</span>. Pick
                  another slot if that matters.
                </p>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setPanel(null);
                  setErrors({});
                }}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button type="submit" variant="sky" size="sm" disabled={busy} className="min-w-[140px]">
                {submitting === "RESCHEDULED" ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : (
                  <Send className="size-3.5" aria-hidden />
                )}
                {submitting === "RESCHEDULED" ? "Sending…" : "Send new time"}
              </Button>
            </div>
          </form>
        ) : null}

        {panel === "note" ? (
          <form
            id="note-panel"
            onSubmit={handleNoteSubmit}
            noValidate
            className="animate-fade-in space-y-2 border-t border-line-2 pt-4"
          >
            <label htmlFor="quick-note" className={labelClass}>
              Quick note for the admin
            </label>
            <Textarea
              id="quick-note"
              rows={2}
              value={noteDraft}
              onChange={(event) => {
                setNoteDraft(event.target.value);
                if (errors.note) setErrors((previous) => ({ ...previous, note: "" }));
              }}
              maxLength={300}
              placeholder="Share a short piece of feedback or a question…"
              aria-invalid={Boolean(errors.note)}
              aria-describedby="quick-note-help"
              className="bg-canvas/80"
              autoFocus
            />
            <div className="flex items-start justify-between gap-3">
              <p id="quick-note-help" className={cn("text-[11px] leading-relaxed", errors.note ? "text-rose-300" : "text-zinc-500")}>
                {errors.note ? (
                  <span role="alert">{errors.note}</span>
                ) : (
                  "Keep it actionable — one or two lines is perfect."
                )}
              </p>
              <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-600">
                {noteDraft.length}/300
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setPanel(null);
                  setErrors({});
                }}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={busy} className="min-w-[116px]">
                {submitting === "NOTE" ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : (
                  <Send className="size-3.5" aria-hidden />
                )}
                {submitting === "NOTE" ? "Sending…" : "Send note"}
              </Button>
            </div>
          </form>
        ) : null}

        {panel === "cancel" ? (
          <form
            id="cancel-panel"
            onSubmit={handleCancelSubmit}
            noValidate
            className="animate-fade-in space-y-2 border-t border-line-2 pt-4"
          >
            <label htmlFor="cancel-note" className={labelClass}>
              Reason for cancelling <span className="normal-case tracking-normal text-zinc-600">(optional)</span>
            </label>
            <Textarea
              id="cancel-note"
              rows={2}
              value={noteDraft}
              onChange={(event) => setNoteDraft(event.target.value)}
              maxLength={300}
              placeholder="Let the admin know why this meeting shouldn't go ahead…"
              className="bg-canvas/80"
              autoFocus
            />
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setPanel(null);
                  setErrors({});
                }}
                disabled={busy}
              >
                Keep meeting
              </Button>
              <Button type="submit" variant="danger" size="sm" disabled={busy} className="min-w-[150px]">
                {submitting === "CANCELLED" ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : (
                  <CalendarX2 className="size-3.5" aria-hidden />
                )}
                {submitting === "CANCELLED" ? "Cancelling…" : "Decline & cancel meeting"}
              </Button>
            </div>
          </form>
        ) : null}
      </section>
    </div>
  );
}