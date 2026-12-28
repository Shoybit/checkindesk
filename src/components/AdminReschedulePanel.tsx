"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { CalendarClock, CalendarX2, Check, Clock3, Loader2, Send, X } from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import { collectMeetings, findExactTimeConflict } from "@/lib/meetings";
import {
  addDays,
  formatDateLong,
  formatDateMedium,
  formatTime,
  isoToDhakaDate,
  isoToDhakaTime,
  toDhakaInstant,
  todayDhaka,
} from "@/lib/date";
import type { AdminRescheduleResponse, CheckIn } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "./ui/Button";
import { FieldError, Input, Textarea, labelClass } from "./ui/Field";
import { MeetingDatePreview } from "./MeetingDatePreview";
import { useToast } from "./ui/Toast";

interface AdminReschedulePanelProps {
  checkIn: CheckIn;
  allCheckIns: CheckIn[];
  now: Date;
  onUpdated: (checkIn: CheckIn) => void;
}

type Mode = "note" | "counter" | null;

/** Owner-side alert strip for reviewer reschedule requests (approve / decline & cancel / counter). */
export function AdminReschedulePanel({ checkIn, allCheckIns, now, onUpdated }: AdminReschedulePanelProps) {
  const toast = useToast();
  const meeting = checkIn.meeting;
  const request = meeting?.rescheduleRequest;
  const [mode, setMode] = useState<Mode>(null);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [counterDate, setCounterDate] = useState(() => addDays(todayDhaka(now), 1));
  const [counterTime, setCounterTime] = useState("11:00");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const slots = collectMeetings(allCheckIns);
  const exactConflict = findExactTimeConflict(slots, counterDate, counterTime, checkIn.id);

  if (!request || request.status === "APPROVED") return null;

  const proposedAt = meeting?.pendingProposedAt ?? request.requestedAt;
  const proposedDate = isoToDhakaDate(proposedAt);
  const proposedTime = isoToDhakaTime(proposedAt);
  const proposedLabel = `${formatDateLong(proposedDate)} at ${formatTime(proposedTime)} (Asia/Dhaka)`;
  const proposalNote = meeting?.pendingNote ?? request.note;

  async function submit(
    action: "APPROVE" | "REJECT" | "COUNTER",
    extra: { note?: string; suggestedDate?: string; suggestedTime?: string } = {},
  ) {
    if (submitting) return;
    setSubmitting(action);
    try {
      const result = await apiFetch<AdminRescheduleResponse>("/api/admin/reschedule", {
        method: "POST",
        body: { checkInId: checkIn.id, action, ...extra },
      });
      onUpdated(result.checkIn);
      setMode(null);
      setNote("");
      setErrors({});
      toast({
        variant: "success",
        title:
          action === "APPROVE"
            ? "New time approved"
            : action === "REJECT"
              ? "Meeting cancelled"
              : "Counter-proposal sent",
        description:
          action === "APPROVE"
            ? `${proposedLabel} is now the single confirmed meeting slot. The reviewer has been notified.`
            : action === "REJECT"
              ? "The meeting is marked Cancelled and the reviewer can see your reason."
              : `${formatDateMedium(extra.suggestedDate ?? proposedDate)} · ${formatTime(extra.suggestedTime ?? proposedTime)} sent for reviewer approval.`,
      });
    } catch (error) {
      const message = errorMessage(error);
      toast({ variant: "error", title: "Couldn't update meeting", description: message });
      if (mode === "note") setErrors({ note: message });
    } finally {
      setSubmitting(null);
    }
  }

  function handleReject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    void submit("REJECT", { note: note.trim() || undefined });
  }

  function handleCounter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (exactConflict) return;
    const next: Record<string, string> = {};
    if (!counterDate || !counterTime) next.time = "Pick a date and time.";
    else if (toDhakaInstant(counterDate, counterTime).getTime() <= now.getTime()) {
      next.time = "Choose a time in the future (Asia/Dhaka).";
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    void submit("COUNTER", {
      suggestedDate: counterDate,
      suggestedTime: counterTime,
      ...(note.trim() ? { note: note.trim() } : {}),
    });
  }

  if (request.status === "PENDING_REVIEWER_APPROVAL") {
    return (
      <div className="rounded-lg border border-sky-500/25 bg-sky-500/[0.06] px-3.5 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-sky-200">
            <Clock3 className="size-3.5" aria-hidden />
            Counter-proposal sent
          </span>
          <span className="text-zinc-500">· waiting for the reviewer to approve</span>
          <span className="ml-auto font-mono font-medium tabular-nums text-sky-200">{proposedLabel}</span>
        </div>
        {proposalNote ? (
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-zinc-300">“{proposalNote}”</p>
        ) : null}
      </div>
    );
  }

  if (request.status === "REJECTED" || meeting?.status === "CANCELLED") {
    const reason = request.decisionNote ?? proposalNote;
    return (
      <div className="rounded-lg border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-rose-200">
            <CalendarX2 className="size-3" aria-hidden />
            Cancelled
          </span>
          <span className="font-medium text-rose-200">New date declined</span>
          <span className="ml-auto font-mono tabular-nums text-zinc-400">{proposedLabel}</span>
        </div>
        {reason ? <p className="mt-1.5 text-[12.5px] leading-relaxed text-zinc-300">“{reason}”</p> : null}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.08] p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-100">
          <CalendarClock className="size-3.5 text-amber-300" aria-hidden />
          New date requested:{" "}
          <span className="font-mono font-medium tabular-nums text-amber-50">{proposedLabel}</span>
        </span>
      </div>
      <p className="mt-1.5 text-[11px] text-zinc-400">
        Requested by <span className="text-zinc-200">{request.requestedBy}</span>
        {proposalNote ? (
          <>
            <span className="mx-1.5 text-zinc-700" aria-hidden>
              ·
            </span>
            <span className="text-zinc-300">“{proposalNote}”</span>
          </>
        ) : null}
      </p>

      {mode === null ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="success" size="sm" onClick={() => void submit("APPROVE")} disabled={submitting !== null}>
            {submitting === "APPROVE" ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Check className="size-3.5" aria-hidden />
            )}
            Approve New Time
          </Button>
          <Button
            variant="dangerGhost"
            size="sm"
            onClick={() => {
              setMode("note");
              setErrors({});
            }}
            disabled={submitting !== null}
          >
            <CalendarX2 className="size-3.5" aria-hidden />
            Decline / Cancel
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setMode("counter");
              setErrors({});
            }}
            disabled={submitting !== null}
          >
            Counter-propose
          </Button>
        </div>
      ) : mode === "note" ? (
        <form onSubmit={handleReject} noValidate className="mt-3 animate-fade-in space-y-2.5 border-t border-amber-500/20 pt-3">
          <label htmlFor={`decline-note-${checkIn.id}`} className={labelClass}>
            Note for the reviewer <span className="normal-case tracking-normal text-zinc-600">(optional)</span>
          </label>
          <Textarea
            id={`decline-note-${checkIn.id}`}
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Explain why this time doesn't work…"
            maxLength={300}
            autoFocus
            aria-invalid={Boolean(errors.note)}
            className="bg-canvas/80"
          />
          {errors.note ? <FieldError>{errors.note}</FieldError> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setMode(null);
                setErrors({});
              }}
              disabled={submitting !== null}
            >
              <X className="size-3.5" aria-hidden />
              Cancel
            </Button>
            <Button variant="danger" size="sm" type="submit" disabled={submitting !== null}>
              {submitting === "REJECT" ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <CalendarX2 className="size-3.5" aria-hidden />
              )}
              Decline &amp; cancel meeting
            </Button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleCounter} noValidate className="mt-3 animate-fade-in space-y-2.5 border-t border-amber-500/20 pt-3">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <div>
              <label htmlFor={`counter-date-${checkIn.id}`} className={labelClass}>
                New date
              </label>
              <Input
                id={`counter-date-${checkIn.id}`}
                type="date"
                onClick={(event) => event.currentTarget.showPicker?.()}
                value={counterDate}
                onChange={(event) => {
                  setCounterDate(event.target.value);
                  setErrors({});
                }}
                className="cursor-pointer bg-canvas/80 [color-scheme:dark]"
              />
            </div>
            <div>
              <label htmlFor={`counter-time-${checkIn.id}`} className={labelClass}>
                New time
              </label>
              <Input
                id={`counter-time-${checkIn.id}`}
                type="time"
                step={300}
                onClick={(event) => event.currentTarget.showPicker?.()}
                value={counterTime}
                onChange={(event) => {
                  setCounterTime(event.target.value);
                  setErrors({});
                }}
                className="cursor-pointer bg-canvas/80 [color-scheme:dark]"
                aria-invalid={Boolean(errors.time)}
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label htmlFor={`counter-note-${checkIn.id}`} className={labelClass}>
                Note <span className="normal-case tracking-normal text-zinc-600">(optional)</span>
              </label>
              <Input
                id={`counter-note-${checkIn.id}`}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Why this slot?"
                maxLength={300}
                className="bg-canvas/80"
              />
            </div>
          </div>
          <MeetingDatePreview
            slots={slots}
            date={counterDate}
            time={counterTime}
            excludeCheckInId={checkIn.id}
          />
          {errors.time ? <FieldError>{errors.time}</FieldError> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setMode(null);
                setErrors({});
              }}
              disabled={submitting !== null}
            >
              <X className="size-3.5" aria-hidden />
              Cancel
            </Button>
            <Button
              variant="sky"
              size="sm"
              type="submit"
              disabled={submitting !== null || Boolean(exactConflict)}
              className={cn("min-w-[140px]")}
            >
              {submitting === "COUNTER" ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <Send className="size-3.5" aria-hidden />
              )}
              Send counter-proposal
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
