"use client";

import { useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CalendarX2,
  CheckCircle2,
  Check,
  Clock3,
  ExternalLink,
  Lightbulb,
  Loader2,
  MapPin,
  MessageSquareText,
  PencilLine,
  Trash2,
  TrendingUp,
  Video,
} from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import {
  dayOfMonth,
  formatDateLong,
  formatDateMedium,
  formatRelative,
  formatTime,
  formatTimestamp,
  isoToDhakaDate,
  isoToDhakaTime,
  monthShort,
  weekdayLong,
} from "@/lib/date";
import { DECISION_META, ENTRY_STATUS_META, ENTRY_STATUS_ORDER, statusSummary } from "@/lib/status";
import type { CheckIn, CheckInEntry, EntryPatchResponse, EntryStatus, ReviewerResponse, ViewMode } from "@/lib/types";
import { averageProgress, cn, normalizeUrl, providerFromUrl, providerLabel } from "@/lib/utils";
import { AdminReschedulePanel } from "./AdminReschedulePanel";
import { MeetingDateTime, MeetingModeBadge } from "./MeetingModeBadge";
import { NoteThread } from "./NoteThread";
import { ProgressBar } from "./ui/ProgressBar";
import { Input, Select, labelClass } from "./ui/Field";
import { StatusPill } from "./ui/StatusPill";
import { useToast } from "./ui/Toast";

interface CheckInCardProps {
  checkIn: CheckIn;
  isToday: boolean;
  isLatest: boolean;
  highlighted?: boolean;
  mode: ViewMode;
  now: Date;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  onCheckInUpdated?: (checkIn: CheckIn) => void;
  /** Suppress duplicate thread when the reviewer status card already shows it. */
  hideNotes?: boolean;
}

export function CheckInCard({
  checkIn,
  isToday,
  isLatest,
  highlighted = false,
  mode,
  now,
  onEdit,
  onDelete,
  onCheckInUpdated,
  hideNotes = false,
}: CheckInCardProps) {
  const avg = averageProgress(checkIn.entries);
  const heading = isToday ? "Today's check-in" : `${weekdayLong(checkIn.date)}'s check-in`;
  const isOwner = mode === "owner";
  const showLatest = isLatest && mode === "reviewer";
  const request = checkIn.meeting?.rescheduleRequest;
  const meetingCancelled = checkIn.meeting?.status === "CANCELLED";
  const summary = statusSummary(checkIn, mode, now);
  const SummaryIcon =
    summary.tone === "emerald"
      ? CheckCircle2
      : summary.tone === "rose"
        ? CalendarX2
        : summary.tone === "sky"
          ? CalendarClock
          : Clock3;
  const badgeUrl = !meetingCancelled ? normalizeUrl(checkIn.meeting?.url) : undefined;

  return (
    <article
      aria-label={`Check-in for ${formatDateLong(checkIn.date)}`}
      className={cn(
        "group relative rounded-xl border bg-surface p-4 transition-all duration-200 sm:p-5",
        highlighted
          ? "border-indigo-500/45 shadow-[0_0_0_1px_rgba(99,102,241,0.22),0_24px_56px_-34px_rgba(99,102,241,0.65)]"
          : "border-line hover:border-line-strong",
      )}
    >
      {highlighted ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/80 to-transparent"
        />
      ) : null}

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div
            className={cn(
              "flex h-[52px] w-[52px] shrink-0 flex-col items-center justify-center rounded-lg border",
              isToday ? "border-indigo-500/30 bg-indigo-500/10" : "border-line-2 bg-surface-2",
            )}
            aria-hidden
          >
            <span
              className={cn(
                "font-mono text-[18px] font-semibold leading-none tabular-nums",
                isToday ? "text-indigo-200" : "text-zinc-100",
              )}
            >
              {dayOfMonth(checkIn.date)}
            </span>
            <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
              {monthShort(checkIn.date)}
            </span>
          </div>
          <div className="min-w-0 pt-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="text-sm font-semibold tracking-tight text-zinc-50">{heading}</h3>
              {isToday ? (
                <span className="rounded-md border border-indigo-500/25 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
                  Today
                </span>
              ) : null}
              {showLatest ? (
                <span className="rounded-md border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                  Latest
                </span>
              ) : null}
              {checkIn.edited ? (
                <span
                  className="inline-flex items-center gap-1 rounded-md border border-line bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-500"
                  title={`Updated ${formatTimestamp(checkIn.updatedAt)}`}
                >
                  <PencilLine className="size-2.5" aria-hidden />
                  Updated
                </span>
              ) : null}
              {meetingCancelled ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/25 bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                  <CalendarX2 className="size-2.5" aria-hidden />
                  Cancelled
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              <span className="text-zinc-400">{formatDateLong(checkIn.date)}</span>
              <span className="mx-1.5 text-zinc-700" aria-hidden>
                ·
              </span>
              {checkIn.entries.length} project{checkIn.entries.length === 1 ? "" : "s"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-zinc-300"
            title="Average progress across projects"
          >
            <TrendingUp className="size-3 text-indigo-400" aria-hidden />
            Avg <span className="font-mono font-semibold tabular-nums text-zinc-100">{avg}%</span>
          </span>
          {isOwner ? (
            <div className="flex items-center gap-1 opacity-100 transition-opacity duration-150 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
              <button
                type="button"
                onClick={() => onEdit?.(checkIn.id)}
                aria-label={`Edit check-in for ${formatDateMedium(checkIn.date)}`}
                title="Edit check-in"
                className="inline-flex size-8 items-center justify-center rounded-lg border border-transparent text-zinc-500 transition-colors duration-150 hover:border-line hover:bg-elevated hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
              >
                <PencilLine className="size-3.5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => onDelete?.(checkIn.id)}
                aria-label={`Delete check-in for ${formatDateMedium(checkIn.date)}`}
                title="Delete check-in"
                className="inline-flex size-8 items-center justify-center rounded-lg border border-transparent text-zinc-500 transition-colors duration-150 hover:border-rose-500/25 hover:bg-rose-500/10 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60"
              >
                <Trash2 className="size-3.5" aria-hidden />
              </button>
            </div>
          ) : null}
        </div>
      </header>

      {/* Plain-language status summary + meeting details at the top of every card */}
      <div className="mt-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none",
              summary.pill,
            )}
          >
            <SummaryIcon className="size-3.5" aria-hidden />
            {summary.label}
          </span>
        </div>

        {checkIn.meeting ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line-2 bg-surface-2 px-3.5 py-3">
            <MeetingModeBadge meeting={checkIn.meeting} cancelled={meetingCancelled} />
            {checkIn.meeting.meetingType === "IN_PERSON" ? (
              <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-zinc-200">
                <MapPin className="size-3.5 shrink-0 text-indigo-300" aria-hidden />
                <span className="break-words font-medium">
                  {checkIn.meeting.location || "Location to be confirmed"}
                </span>
              </span>
            ) : badgeUrl ? (
              <a
                href={badgeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200 transition-colors duration-150 hover:text-indigo-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
              >
                <Video className="size-3.5 text-sky-300" aria-hidden />
                {providerLabel(providerFromUrl(badgeUrl))}
                <ExternalLink className="size-3 opacity-70" aria-hidden />
              </a>
            ) : (
              <span className="text-xs text-zinc-500">Online · No meeting link</span>
            )}
            <MeetingDateTime
              date={checkIn.meeting.date}
              time={checkIn.meeting.time}
              durationMin={checkIn.meeting.durationMin}
              className="w-full border-t border-line-2 pt-2 sm:ml-auto sm:w-auto sm:border-t-0 sm:pt-0"
            />
          </div>
        ) : null}
      </div>

      <div className="mt-4 space-y-2.5">
        {checkIn.entries.map((entry, index) => (
          <EntryRow
            key={entry.id}
            entry={entry}
            index={index}
            checkInId={isOwner ? checkIn.id : undefined}
            onEntryUpdated={isOwner ? onCheckInUpdated : undefined}
          />
        ))}
      </div>

      <footer className="mt-4 space-y-2.5">
        {checkIn.response ? (
          <ResponseStrip response={checkIn.response} now={now} hideNote={Boolean(checkIn.notes?.length)} />
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-line-2 px-3.5 py-2.5 text-xs text-zinc-500">
            <span className="inline-flex items-center gap-2">
              <Clock3 className="size-3.5 text-zinc-600" aria-hidden />
              Awaiting reviewer response
            </span>
            <span className="hidden font-mono text-[10px] uppercase tracking-wider text-zinc-600 sm:inline">
              Pending
            </span>
          </div>
        )}

        {isOwner && request && onCheckInUpdated ? (
          <AdminReschedulePanel checkIn={checkIn} now={now} onUpdated={onCheckInUpdated} />
        ) : null}

        {!isOwner && (request || meetingCancelled) ? (
          <div
            className={cn(
              "rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed",
              meetingCancelled || request?.status === "REJECTED"
                ? "border-rose-500/25 bg-rose-500/[0.07] text-rose-200"
                : request?.status === "PENDING_ADMIN_APPROVAL"
                  ? "border-amber-500/25 bg-amber-500/[0.06] text-amber-200"
                  : "border-sky-500/25 bg-sky-500/[0.06] text-sky-200",
            )}
          >
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <CalendarClock className="size-3.5" aria-hidden />
              {meetingCancelled
                ? "Meeting cancelled"
                : request?.status === "REJECTED"
                  ? "Suggested time declined"
                  : request?.status === "PENDING_ADMIN_APPROVAL"
                    ? "Suggested time sent — awaiting admin approval"
                    : "Admin proposed a new time — approve from the bar above"}
            </span>
            {request ? (
              <>
                <span className="mx-1.5 text-zinc-700" aria-hidden>
                  ·
                </span>
                <span className="font-mono tabular-nums">
                  {formatDateMedium(isoToDhakaDate(request.requestedAt))} · {formatTime(isoToDhakaTime(request.requestedAt))}
                </span>
              </>
            ) : null}
            {(meetingCancelled || request?.status === "REJECTED") && (request?.decisionNote || checkIn.response?.note) ? (
              <p className="mt-1 text-zinc-300">“{request?.decisionNote ?? checkIn.response?.note}”</p>
            ) : null}
          </div>
        ) : null}

        {!hideNotes && Boolean(checkIn.notes?.length) ? <NoteThread notes={checkIn.notes} now={now} /> : null}
      </footer>
    </article>
  );
}

interface EntryRowProps {
  entry: CheckInEntry;
  index: number;
  checkInId?: string;
  onEntryUpdated?: (checkIn: CheckIn) => void;
}

function EntryRow({ entry, index, checkInId, onEntryUpdated }: EntryRowProps) {
  const toast = useToast();
  const meta = ENTRY_STATUS_META[entry.status];
  const href = normalizeUrl(entry.link);
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<EntryStatus>(entry.status);
  const [progress, setProgress] = useState(entry.progress);
  const [idea, setIdea] = useState(entry.idea ?? "");
  const [note, setNote] = useState(entry.note ?? "");
  const [saving, setSaving] = useState(false);

  function openEditor() {
    setStatus(entry.status);
    setProgress(entry.progress);
    setIdea(entry.idea ?? "");
    setNote(entry.note ?? "");
    setEditing(true);
  }

  function handleStatusChange(next: EntryStatus) {
    setStatus(next);
    if (next === "APPROVED") setProgress(100);
  }

  function handleProgressChange(value: number) {
    const clamped = Math.max(0, Math.min(100, Math.round(value)));
    setProgress(clamped);
    if (clamped === 100 && status !== "APPROVED") setStatus("APPROVED");
    else if (clamped < 100 && status === "APPROVED") setStatus("PENDING");
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!checkInId || saving) return;
    setSaving(true);
    try {
      const result = await apiFetch<EntryPatchResponse>(
        `/api/checkins/${encodeURIComponent(checkInId)}/entries/${encodeURIComponent(entry.id)}`,
        {
          method: "PATCH",
          body: { checkInId, entryId: entry.id, status, progress, idea: idea.trim(), note: note.trim() },
        },
      );
      onEntryUpdated?.(result.checkIn);
      setEditing(false);
      toast({
        variant: "success",
        title: "Project updated",
        description: `${entry.project} · ${progress}% · ${ENTRY_STATUS_META[status].label}`,
      });
    } catch (error) {
      toast({ variant: "error", title: "Couldn't update project", description: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-lg border border-line-2 bg-surface-2 p-3.5 transition-colors duration-150 hover:border-line-strong sm:px-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-mono text-[10px] tabular-nums text-zinc-600" aria-hidden>
            {String(index + 1).padStart(2, "0")}
          </span>
          <h4 className="truncate text-[13px] font-medium text-zinc-100">{entry.project}</h4>
          {href ? (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open link for ${entry.project} (opens in a new tab)`}
              title={entry.link}
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-zinc-500 transition-colors duration-150 hover:bg-indigo-500/10 hover:text-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
            >
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <StatusPill status={entry.status} pulse={entry.status === "BLOCKED"} />
          <span className="w-10 text-right font-mono text-xs font-semibold tabular-nums text-zinc-200">
            {entry.progress}%
          </span>
          {checkInId && onEntryUpdated ? (
            <button
              type="button"
              onClick={() => (editing ? setEditing(false) : openEditor())}
              aria-label={`Edit ${entry.project} progress, status, idea and note`}
              aria-expanded={editing}
              title="Inline edit progress, status, idea & note"
              className="inline-flex size-7 items-center justify-center rounded-md text-zinc-500 transition-colors duration-150 hover:bg-indigo-500/10 hover:text-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
            >
              <PencilLine className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
      </div>

      {entry.summary ? (
        <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-400">{entry.summary}</p>
      ) : null}

      <div className="mt-3">
        <ProgressBar value={entry.progress} gradient={meta.bar} label={`${entry.project} progress`} />
      </div>

      {entry.idea ? (
        <div className="mt-3 flex items-start gap-2.5 rounded-md border border-indigo-500/20 bg-indigo-500/[0.06] px-3 py-2 text-xs leading-relaxed text-indigo-100/90">
          <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-indigo-300" aria-hidden />
          <p>
            <span className="font-semibold text-indigo-300">Idea</span>
            <span className="mx-1.5 text-indigo-500/50" aria-hidden>
              ·
            </span>
            {entry.idea}
          </p>
        </div>
      ) : null}

      {entry.note ? (
        <div className="mt-2.5 flex items-start gap-2.5 rounded-md border border-line bg-canvas/50 px-3 py-2 text-xs leading-relaxed text-zinc-300">
          <MessageSquareText className="mt-0.5 size-3.5 shrink-0 text-zinc-500" aria-hidden />
          <p>
            <span className="font-semibold text-zinc-200">Note</span>
            <span className="mx-1.5 text-zinc-700" aria-hidden>
              ·
            </span>
            {entry.note}
          </p>
        </div>
      ) : null}

      {entry.blocker ? (
        <div className="mt-3 flex items-start gap-2.5 rounded-md border border-rose-500/20 bg-rose-500/[0.07] px-3 py-2 text-xs leading-relaxed text-rose-200">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-rose-400" aria-hidden />
          <p>
            <span className="font-semibold text-rose-300">Blocker</span>
            <span className="mx-1.5 text-rose-500/50" aria-hidden>
              ·
            </span>
            {entry.blocker}
          </p>
        </div>
      ) : null}

      {editing && onEntryUpdated ? (
        <form
          onSubmit={handleSave}
          noValidate
          className="mt-3 animate-fade-in space-y-3 rounded-lg border border-indigo-500/25 bg-canvas/70 p-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-indigo-300">
              Quick update · {entry.project}
            </p>
            <span className="font-mono text-[11px] tabular-nums text-zinc-400">{progress}%</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-4">
              <label htmlFor={`inline-status-${entry.id}`} className={labelClass}>
                Status
              </label>
              <Select
                id={`inline-status-${entry.id}`}
                value={status}
                onChange={(event) => handleStatusChange(event.target.value as EntryStatus)}
                className="[&>select]:bg-canvas/80"
              >
                {ENTRY_STATUS_ORDER.map((value) => (
                  <option key={value} value={value}>
                    {ENTRY_STATUS_META[value].label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="sm:col-span-8">
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor={`inline-progress-${entry.id}`} className={labelClass}>
                  Progress
                </label>
                <span className="font-mono text-[11px] tabular-nums text-zinc-400">{progress}%</span>
              </div>
              <input
                id={`inline-progress-${entry.id}`}
                type="range"
                min={0}
                max={100}
                step={5}
                value={progress}
                onChange={(event) => handleProgressChange(Number(event.target.value))}
                className="range"
                style={{ "--range-fill": `${progress}%` } as CSSProperties}
                aria-valuetext={`${progress}%`}
              />
            </div>
            <div className="sm:col-span-6">
              <label htmlFor={`inline-idea-${entry.id}`} className={labelClass}>
                Idea
              </label>
              <Input
                id={`inline-idea-${entry.id}`}
                value={idea}
                onChange={(event) => setIdea(event.target.value)}
                placeholder="Next idea to explore"
                maxLength={300}
                className="bg-canvas/80"
              />
            </div>
            <div className="sm:col-span-6">
              <label htmlFor={`inline-note-${entry.id}`} className={labelClass}>
                Note
              </label>
              <Input
                id={`inline-note-${entry.id}`}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Context for reviewers"
                maxLength={300}
                className="bg-canvas/80"
              />
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium text-zinc-400 transition-colors duration-150 hover:bg-white/[0.05] hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-indigo-500 px-3 text-xs font-medium text-white transition-colors duration-150 hover:bg-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:opacity-50"
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />}
              {saving ? "Saving…" : "Save update"}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

export function ResponseStrip({
  response,
  now,
  hideNote = false,
}: {
  response: ReviewerResponse;
  now: Date;
  hideNote?: boolean;
}) {
  const meta = DECISION_META[response.decision];
  const Icon =
    response.decision === "APPROVED"
      ? CheckCircle2
      : response.decision === "RESCHEDULED"
        ? CalendarClock
        : response.decision === "CANCELLED"
          ? CalendarX2
          : MessageSquareText;

  return (
    <div className={cn("flex items-start gap-3 rounded-lg border px-3.5 py-3", meta.strip)}>
      <span
        className={cn(
          "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border",
          meta.iconWrap,
        )}
        aria-hidden
      >
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
          <span className="min-w-0">
            <span className={cn("font-semibold", meta.text)}>{meta.label}</span>{" "}
            <span className="text-zinc-500">
              by <span className="text-zinc-300">{response.respondedBy}</span>
            </span>
          </span>
          <span
            className="ml-auto inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-zinc-500"
            title={formatTimestamp(response.respondedAt)}
          >
            <Clock3 className="size-3" aria-hidden />
            {formatRelative(response.respondedAt, now)}
          </span>
        </div>
        {response.decision === "RESCHEDULED" && response.suggestedDate && response.suggestedTime ? (
          <p className="mt-1.5 text-[13px] text-zinc-200">
            New time proposed:{" "}
            <span className="font-mono font-medium tabular-nums text-sky-200">
              {formatDateMedium(response.suggestedDate)} · {formatTime(response.suggestedTime)}
            </span>
          </p>
        ) : null}
        {response.note && !hideNote ? (
          <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-300">“{response.note}”</p>
        ) : null}
      </div>
    </div>
  );
}
