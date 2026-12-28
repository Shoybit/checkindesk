"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CalendarX2,
  Check,
  CheckCheck,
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
  formatTime,
  isoToDhakaDate,
  isoToDhakaTime,
  toDhakaInstant,
} from "@/lib/date";
import { collectMeetings, findExactTimeConflict, findOverlap, meetingTypeOf } from "@/lib/meetings";
import type {
  CheckIn,
  ReviewDecision,
  ReviewRespondResponse,
  ReviewerWorkspaceState,
} from "@/lib/types";
import { cn, normalizeUrl } from "@/lib/utils";
import { Button } from "./ui/Button";
import { FieldError, Input, Textarea, labelClass } from "./ui/Field";
import { MeetingDatePreview } from "./MeetingDatePreview";
import { useToast } from "./ui/Toast";

type Panel = "reschedule" | "note" | "cancel" | null;

interface ReviewerActionBarProps {
  token?: string;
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
  const meeting = checkIn.meeting;
  const pendingRequest = meeting?.rescheduleRequest;
  const meetingCancelled = meeting?.status === "CANCELLED";
  const counterPending = pendingRequest?.status === "PENDING_REVIEWER_APPROVAL" && !meetingCancelled;
  const hasApproved = response?.decision === "APPROVED" && !counterPending && !meetingCancelled;

  const isInPerson = meeting ? meetingTypeOf(meeting) === "IN_PERSON" : false;
  const meetingLocation = meeting?.location?.trim() ?? "";
  const meetUrl = meeting && !isInPerson ? normalizeUrl(meeting.url) : undefined;
  const slots = collectMeetings(allCheckIns);
  const conflict =
    panel === "reschedule" && rescheduleDate && rescheduleTime
      ? findOverlap(
          { date: rescheduleDate, time: rescheduleTime, durationMin: checkIn.meeting?.durationMin ?? 30 },
          slots,
          checkIn.id,
        )
      : undefined;
  const exactConflict =
    panel === "reschedule" && rescheduleDate && rescheduleTime
      ? findExactTimeConflict(slots, rescheduleDate, rescheduleTime, checkIn.id)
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
    if (counterPending && pendingRequest) {
      setRescheduleDate(isoToDhakaDate(pendingRequest.requestedAt));
      setRescheduleTime(isoToDhakaTime(pendingRequest.requestedAt));
    } else if (meeting && toDhakaInstant(meeting.date, meeting.time).getTime() > now.getTime()) {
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
        token ? `/api/sync/${encodeURIComponent(token)}/respond` : "/api/reviewer/respond",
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
    if (exactConflict) return;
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
            <div
              className="flex min-w-0 items-center gap-2 truncate text-xs font-medium text-zinc-200"
              role="status"
              aria-label={`Review status for ${reviewer.name}`}
            >
              <ShieldCheck className="size-4 shrink-0 text-indigo-300" aria-hidden />
              <span className="truncate">
                {counterPending
                  ? "Review proposed time"
                  : meetingCancelled
                    ? "Meeting cancelled"
                    : hasApproved
                      ? meeting
                        ? "Meeting confirmed"
                        : "Review approved"
                      : "Review needed"}
              </span>
              {meeting && !meetingCancelled && !counterPending ? (
                <span className="hidden truncate font-mono text-[11px] text-zinc-500 sm:inline">
                  · {formatDateMedium(meeting.date)} · {formatTime(meeting.time)}
                </span>
              ) : null}
            </div>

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

      <div className="space-y-3">
        {counterPending && pendingRequest ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/25 bg-amber-500/[0.07] px-3.5 py-3"
          >
            <p className="flex min-w-0 items-center gap-2 text-xs text-amber-100">
              <CalendarClock className="size-4 shrink-0 text-amber-300" aria-hidden />
              <span>
                Admin proposed{" "}
                <span className="font-mono font-semibold tabular-nums">
                  {formatDateMedium(isoToDhakaDate(pendingRequest.requestedAt))} ·{" "}
                  {formatTime(isoToDhakaTime(pendingRequest.requestedAt))}
                </span>
              </span>
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <Button variant="success" size="sm" onClick={handleApprove} disabled={busy}>
                {submitting === "APPROVED" ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : (
                  <Check className="size-3.5" aria-hidden />
                )}
                Approve
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={toggleReschedulePanel}
                aria-expanded={panel === "reschedule"}
                disabled={busy || meetingCancelled}
              >
                Counter
              </Button>
            </div>
          </div>
        ) : null}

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
                  onClick={(event) => event.currentTarget.showPicker?.()}
                  value={rescheduleDate}
                  onChange={(event) => {
                    setRescheduleDate(event.target.value);
                    setErrors((previous) => ({ ...previous, date: "", time: "" }));
                  }}
                  aria-invalid={Boolean(errors.date)}
                  aria-describedby={errors.date ? "err-reschedule-date" : undefined}
                  className="cursor-pointer bg-canvas/80 [color-scheme:dark]"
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
                  onClick={(event) => event.currentTarget.showPicker?.()}
                  value={rescheduleTime}
                  onChange={(event) => {
                    setRescheduleTime(event.target.value);
                    setErrors((previous) => ({ ...previous, date: "", time: "" }));
                  }}
                  aria-invalid={Boolean(errors.time)}
                  aria-describedby={errors.time ? "err-reschedule-time" : undefined}
                  className="cursor-pointer bg-canvas/80 [color-scheme:dark]"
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

            <MeetingDatePreview
              slots={slots}
              date={rescheduleDate}
              time={rescheduleTime}
              excludeCheckInId={checkIn.id}
            />

            {conflict && !exactConflict ? (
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
              <Button type="submit" variant="sky" size="sm" disabled={busy || Boolean(exactConflict)} className="min-w-[140px]">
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
      </div>
    </div>
  );
}