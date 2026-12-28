"use client";

import { useState } from "react";
import type { CSSProperties, FormEvent, KeyboardEvent } from "react";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  ChevronDown,
  Link2,
  Loader2,
  Lightbulb,
  MapPin,
  MessageSquareText,
  PencilLine,
  Plus,
  SquarePen,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FieldError, Input, Select, labelClass } from "@/components/ui/Field";
import { defaultMeetingSlot, formatDateLong, formatDateMedium, formatDuration, normalizeDateKey } from "@/lib/date";
import { findExactTimeConflict, findOverlap, type MeetingSlot } from "@/lib/meetings";
import { DURATION_OPTIONS, ENTRY_STATUS_META, ENTRY_STATUS_ORDER } from "@/lib/status";
import type { CheckIn, CheckInEntryInput, EntryStatus, MeetingType, SaveCheckInPayload } from "@/lib/types";
import { averageProgress, cn, normalizeUrl, uid } from "@/lib/utils";
import { MAX_ENTRIES } from "@/lib/validation";
import { MeetingDatePreview } from "./MeetingDatePreview";

interface CheckInComposerProps {
  open: boolean;
  /** Bumped every time the composer is opened or re-targeted; remounts the form draft. */
  session: number;
  today: string;
  now: Date;
  todayCheckIn?: CheckIn;
  editingCheckIn: CheckIn | null;
  /** Every meeting in the workspace, used for time-slot conflict detection. */
  allMeetings: MeetingSlot[];
  onOpenToday: () => void;
  onClose: () => void;
  onSave: (payload: SaveCheckInPayload, id?: string) => Promise<boolean>;
}

export function CheckInComposer({
  open,
  session,
  today,
  now,
  todayCheckIn,
  editingCheckIn,
  allMeetings,
  onOpenToday,
  onClose,
  onSave,
}: CheckInComposerProps) {
  if (!open) {
    const logged = Boolean(todayCheckIn);
    return (
      <section aria-label="Check-in composer" className="rounded-xl border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-indigo-500/25 bg-indigo-500/10 text-indigo-300">
              <SquarePen className="size-4.5" aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold tracking-tight text-zinc-100">Today&apos;s check-in</h2>
                <span className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-500">
                  {formatDateMedium(today)}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-zinc-500">
                {todayCheckIn
                  ? `Logged · ${todayCheckIn.entries.length} project${todayCheckIn.entries.length === 1 ? "" : "s"} · Avg ${averageProgress(todayCheckIn.entries)}%`
                  : "Not logged yet — share progress, blockers, and your next meeting."}
              </p>
            </div>
          </div>
          <Button variant={logged ? "secondary" : "primary"} size="sm" onClick={onOpenToday}>
            {logged ? <PencilLine className="size-3.5" aria-hidden /> : <Plus className="size-3.5" aria-hidden />}
            {logged ? "Edit today's log" : "Start check-in"}
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section
      id="checkin-composer"
      aria-label="Check-in composer"
      className="scroll-mt-24 overflow-hidden rounded-xl border border-line bg-surface shadow-[0_28px_70px_-46px_rgba(99,102,241,0.55)]"
    >
      <ComposerForm
        key={session}
        today={today}
        now={now}
        todayCheckIn={todayCheckIn}
        editingCheckIn={editingCheckIn}
        allMeetings={allMeetings}
        onClose={onClose}
        onSave={onSave}
      />
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Draft shape + form                                                         */
/* -------------------------------------------------------------------------- */

interface DraftEntry {
  key: string;
  id?: string;
  project: string;
  summary: string;
  status: EntryStatus;
  progress: number;
  link: string;
  blocker: string;
  idea: string;
  note: string;
  detailsOpen: boolean;
  notesOpen: boolean;
}

interface DraftMeeting {
  enabled: boolean;
  date: string;
  time: string;
  durationMin: number;
  agenda: string;
  meetingType: MeetingType;
  url: string;
  location: string;
}

const MEETING_TYPE_OPTIONS: Array<{ value: MeetingType; label: string; icon: typeof Video }> = [
  { value: "ONLINE", label: "Online (Link)", icon: Video },
  { value: "IN_PERSON", label: "In-Person (Manual)", icon: MapPin },
];

type FormErrors = Record<string, string>;

function makeEntry(): DraftEntry {
  return {
    key: uid("row"),
    project: "",
    summary: "",
    status: "PENDING",
    progress: 0,
    link: "",
    blocker: "",
    idea: "",
    note: "",
    detailsOpen: false,
    notesOpen: false,
  };
}

interface ComposerFormProps {
  today: string;
  now: Date;
  todayCheckIn?: CheckIn;
  editingCheckIn: CheckIn | null;
  allMeetings: MeetingSlot[];
  onClose: () => void;
  onSave: (payload: SaveCheckInPayload, id?: string) => Promise<boolean>;
}

function ComposerForm({
  today,
  now,
  todayCheckIn,
  editingCheckIn,
  allMeetings,
  onClose,
  onSave,
}: ComposerFormProps) {
  const target = editingCheckIn ?? todayCheckIn;
  const targetDate = normalizeDateKey(target?.date) ?? today;
  const targetId = target?.id;
  const editingPast = Boolean(editingCheckIn && editingCheckIn.date !== today);
  const autofocusFirst = !target;

  const [entries, setEntries] = useState<DraftEntry[]>(() =>
    target
      ? target.entries.map((entry) => ({
          key: entry.id,
          id: entry.id,
          project: entry.project,
          summary: entry.summary,
          status: entry.status,
          progress: entry.progress,
          link: entry.link ?? "",
          blocker: entry.blocker ?? "",
          idea: entry.idea ?? "",
          note: entry.note ?? "",
          detailsOpen: Boolean(entry.link || entry.blocker),
          notesOpen: Boolean(entry.idea || entry.note),
        }))
      : [makeEntry()],
  );

  const [meeting, setMeeting] = useState<DraftMeeting>(() => {
    if (target?.meeting) {
      const saved = target.meeting;
      return {
        enabled: true,
        date: normalizeDateKey(saved.date) ?? today,
        time: saved.time,
        durationMin: saved.durationMin,
        agenda: saved.agenda,
        meetingType: saved.meetingType ?? "ONLINE",
        url: saved.url ?? "",
        location: saved.location ?? "",
      };
    }
    const slot = defaultMeetingSlot(now, targetDate > today ? targetDate : today);
    return {
      enabled: false,
      date: slot.date,
      time: slot.time,
      durationMin: 30,
      agenda: "",
      meetingType: "ONLINE",
      url: "",
      location: "",
    };
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const conflict =
    meeting.enabled && meeting.date && meeting.time
      ? findOverlap(
          { date: meeting.date, time: meeting.time, durationMin: meeting.durationMin },
          allMeetings,
          targetId,
        )
      : undefined;
  const exactConflict =
    meeting.enabled && meeting.date && meeting.time
      ? findExactTimeConflict(allMeetings, meeting.date, meeting.time, targetId)
      : undefined;

  function clearError(key: string) {
    setErrors((previous) => {
      if (!(key in previous)) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  }

  function updateEntry(key: string, patch: Partial<DraftEntry>) {
    setEntries((previous) => previous.map((entry) => (entry.key === key ? { ...entry, ...patch } : entry)));
  }

  function handleStatusChange(entry: DraftEntry, status: EntryStatus) {
    const patch: Partial<DraftEntry> = { status };
    if (status === "APPROVED") patch.progress = 100;
    if (status === "BLOCKED") patch.detailsOpen = true;
    updateEntry(entry.key, patch);
    clearError(`blocker-${entry.key}`);
  }

  function handleProgressChange(entry: DraftEntry, value: number) {
    const progress = Math.max(0, Math.min(100, Math.round(value)));
    const patch: Partial<DraftEntry> = { progress };
    if (progress === 100 && entry.status !== "APPROVED") {
      patch.status = "APPROVED";
      clearError(`blocker-${entry.key}`);
    } else if (progress < 100 && entry.status === "APPROVED") {
      patch.status = "PENDING";
    }
    updateEntry(entry.key, patch);
  }

  function selectMeetingType(meetingType: MeetingType) {
    if (meeting.meetingType === meetingType) return;
    setMeeting((previous) => ({ ...previous, meetingType }));
    clearError("meeting-url");
    clearError("meeting-location");
  }

  function handleMeetingTypeKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "ArrowUp" && event.key !== "ArrowDown") {
      return;
    }
    event.preventDefault();
    const nextType: MeetingType = meeting.meetingType === "ONLINE" ? "IN_PERSON" : "ONLINE";
    selectMeetingType(nextType);
    window.requestAnimationFrame(() => {
      document.getElementById(`meeting-type-${nextType.toLowerCase().replace("_", "-")}`)?.focus();
    });
  }

  function addEntry() {
    if (entries.length >= MAX_ENTRIES) return;
    setEntries((previous) => [...previous, makeEntry()]);
  }

  function removeEntry(key: string) {
    setEntries((previous) => (previous.length <= 1 ? previous : previous.filter((entry) => entry.key !== key)));
  }

  function validateDraft(): FormErrors {
    const next: FormErrors = {};
    for (const entry of entries) {
      if (!entry.project.trim()) next[`project-${entry.key}`] = "Project name is required.";
      if (entry.link.trim() && !normalizeUrl(entry.link)) {
        next[`link-${entry.key}`] = "Enter a valid link, e.g. https://github.com/org/repo/pull/48.";
      }
      if (entry.status === "BLOCKED" && !entry.blocker.trim()) {
        next[`blocker-${entry.key}`] = "Describe what is blocking this project.";
      }
    }
    if (meeting.enabled) {
      if (!meeting.date) next["meeting-date"] = "Pick a date.";
      if (!meeting.time) next["meeting-time"] = "Pick a start time.";
      if (!meeting.agenda.trim()) next["meeting-agenda"] = "Add a short agenda.";
      if (meeting.meetingType === "ONLINE") {
        if (meeting.url.trim() && !normalizeUrl(meeting.url)) {
          next["meeting-url"] = "Enter a valid Meet, Zoom, or Teams link.";
        }
      } else if (!meeting.location.trim()) {
        next["meeting-location"] = "Add where the in-person meeting is taking place.";
      }
    }
    return next;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const nextErrors = validateDraft();
    if (exactConflict) {
      setErrors(nextErrors);
      return;
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      window.requestAnimationFrame(() => {
        const firstInvalid = document.querySelector<HTMLElement>('#checkin-composer [aria-invalid="true"]');
        firstInvalid?.focus();
      });
      return;
    }

    setErrors({});
    setSubmitting(true);

    const payload: SaveCheckInPayload = {
      date: targetDate,
      entries: entries.map<CheckInEntryInput>((entry) => ({
        ...(entry.id ? { id: entry.id } : {}),
        project: entry.project.trim(),
        summary: entry.summary.trim(),
        status: entry.status,
        progress: entry.progress,
        ...(entry.link.trim() ? { link: entry.link.trim() } : {}),
        ...(entry.blocker.trim() ? { blocker: entry.blocker.trim() } : {}),
        ...(entry.idea.trim() ? { idea: entry.idea.trim() } : {}),
        ...(entry.note.trim() ? { note: entry.note.trim() } : {}),
      })),
      meeting: meeting.enabled
        ? {
            date: meeting.date,
            time: meeting.time,
            durationMin: meeting.durationMin,
            agenda: meeting.agenda.trim(),
            meetingType: meeting.meetingType,
            ...(meeting.meetingType === "ONLINE" && meeting.url.trim() ? { url: meeting.url.trim() } : {}),
            ...(meeting.meetingType === "IN_PERSON" && meeting.location.trim()
              ? { location: meeting.location.trim() }
              : {}),
          }
        : null,
    };

    const ok = await onSave(payload, targetId);
    if (!ok) setSubmitting(false);
  }

  const heading = editingPast
    ? `Edit check-in · ${formatDateMedium(targetDate)}`
    : target
      ? "Edit today's check-in"
      : "New check-in";

  function fieldError(field: string, id = `err-${field}`) {
    return errors[field] ? (
      <FieldError id={id}>{errors[field]}</FieldError>
    ) : null;
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="animate-slide-up">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-2 px-4 py-4 sm:px-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-indigo-500/25 bg-indigo-500/10 text-indigo-300">
            <CalendarClock className="size-4.5" aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold tracking-tight text-zinc-50">{heading}</h2>
              {editingPast ? (
                <span className="rounded-md border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                  Editing past log
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-zinc-500">
              {formatDateLong(targetDate)}
              <span className="mx-1.5 text-zinc-700" aria-hidden>
                ·
              </span>
              Asia/Dhaka <span className="font-mono text-zinc-600">+06</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Collapse composer"
          className="inline-flex size-8 items-center justify-center rounded-lg text-zinc-500 transition-colors duration-150 hover:bg-
          white/[0.05] hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Projects</h3>
            <span className="font-mono text-[11px] tabular-nums text-zinc-600">
              {entries.length}/{MAX_ENTRIES}
            </span>
          </div>

          {entries.map((entry, index) => {
            const projectErr = errors[`project-${entry.key}`];
            const linkErr = errors[`link-${entry.key}`];
            const blockerErr = errors[`blocker-${entry.key}`];
            return (
              <div
                key={entry.key}
                className="rounded-lg border border-line-2 bg-surface-2 p-3.5 transition-colors duration-150 focus-within:border-line-strong sm:p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-5 min-w-6.5 items-center justify-center rounded-md border border-line bg-canvas/60 px-1 font-mono text-[10px] font-medium tabular-nums text-zinc-500">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                      Project {index + 1}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeEntry(entry.key)}
                    disabled={entries.length <= 1}
                    aria-label={`Remove project row ${index + 1}`}
                    title={entries.length <= 1 ? "At least one project is required" : "Remove row"}
                    className="inline-flex size-7 items-center justify-center rounded-md text-zinc-500 transition-colors duration-150 hover:bg-rose-500/10 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:pointer-events-none disabled:opacity-30"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-8">
                    <label htmlFor={`project-${entry.key}`} className={labelClass}>
                      Project name
                    </label>
                    <Input
                      id={`project-${entry.key}`}
                      value={entry.project}
                      onChange={(event) => {
                        updateEntry(entry.key, { project: event.target.value });
                        clearError(`project-${entry.key}`);
                      }}
                      placeholder="e.g. CheckInDesk Web App"
                      maxLength={80}
                      autoComplete="off"
                      autoFocus={autofocusFirst && index === 0}
                      aria-invalid={Boolean(projectErr)}
                      aria-describedby={projectErr ? `err-project-${entry.key}` : undefined}
                      className="bg-canvas/80"
                    />
                    {fieldError(`project-${entry.key}`)}
                  </div>

                  <div className="sm:col-span-4">
                    <label htmlFor={`status-${entry.key}`} className={labelClass}>
                      Status
                    </label>
                    <Select
                      id={`status-${entry.key}`}
                      value={entry.status}
                      onChange={(event) => handleStatusChange(entry, event.target.value as EntryStatus)}
                      className="[&>select]:bg-canvas/80"
                    >
                      {ENTRY_STATUS_ORDER.map((status) => (
                        <option key={status} value={status}>
                          {ENTRY_STATUS_META[status].label}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="sm:col-span-12">
                    <label htmlFor={`summary-${entry.key}`} className={labelClass}>
                      Summary <span className="normal-case tracking-normal text-zinc-600">(optional)</span>
                    </label>
                    <Input
                      id={`summary-${entry.key}`}
                      value={entry.summary}
                      onChange={(event) => {
                        updateEntry(entry.key, { summary: event.target.value });
                        clearError(`summary-${entry.key}`);
                      }}
                      placeholder="What moved today? One crisp line."
                      maxLength={300}
                      className="bg-canvas/80"
                    />
                  </div>

                  <div className="sm:col-span-12">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                      <div className="min-w-0 flex-1">
                        <div className="mb-1.5 flex items-center justify-between">
                          <label
                            htmlFor={`progress-${entry.key}`}
                            className="text-[11px] font-medium uppercase tracking-wider text-zinc-500"
                          >
                            Progress
                          </label>
                          <span className="font-mono text-[11px] tabular-nums text-zinc-500">{entry.progress}%</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <input
                            id={`progress-${entry.key}`}
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={entry.progress}
                            onChange={(event) => handleProgressChange(entry, Number(event.target.value))}
                            className="range"
                            style={{ "--range-fill": `${entry.progress}%` } as CSSProperties}
                            aria-label={`${entry.project || `Project ${index + 1}`} progress`}
                            aria-valuetext={`${entry.progress}%`}
                          />
                          <span className="inline-flex h-8 w-14 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas/70 font-mono text-xs font-semibold tabular-nums text-zinc-100">
                            {entry.progress}%
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => updateEntry(entry.key, { notesOpen: !entry.notesOpen })}
                        aria-expanded={entry.notesOpen}
                        aria-controls={`entry-notes-${entry.key}`}
                        className={cn(
                          "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60",
                          entry.notesOpen || entry.idea || entry.note
                            ? "border-indigo-500/25 bg-indigo-500/10 text-indigo-200 hover:bg-indigo-500/15"
                            : "border-line bg-canvas/50 text-zinc-400 hover:border-line-strong hover:text-zinc-200",
                        )}
                      >
                        <Lightbulb className="size-3.5" aria-hidden />
                        Idea &amp; Note
                        {entry.idea || entry.note ? (
                          <span className="size-1.5 rounded-full bg-indigo-400" aria-hidden />
                        ) : null}
                        <ChevronDown
                          className={cn("size-3.5 transition-transform duration-150", entry.notesOpen && "rotate-180")}
                          aria-hidden
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateEntry(entry.key, { detailsOpen: !entry.detailsOpen })}
                        aria-expanded={entry.detailsOpen}
                        aria-controls={`details-${entry.key}`}
                        className={cn(
                          "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60",
                          entry.detailsOpen || entry.link || entry.blocker
                            ? "border-indigo-500/25 bg-indigo-500/10 text-indigo-200 hover:bg-indigo-500/15"
                            : "border-line bg-canvas/50 text-zinc-400 hover:border-line-strong hover:text-zinc-200",
                        )}
                      >
                        <Link2 className="size-3.5" aria-hidden />
                        Link &amp; Blocker
                        {entry.link || entry.blocker ? (
                          <span className="size-1.5 rounded-full bg-indigo-400" aria-hidden />
                        ) : null}
                        <ChevronDown
                          className={cn("size-3.5 transition-transform duration-150", entry.detailsOpen && "rotate-180")}
                          aria-hidden
                        />
                      </button>
                    </div>
                  </div>

                  {entry.detailsOpen ? (
                    <div
                      id={`details-${entry.key}`}
                      className="grid animate-fade-in grid-cols-1 gap-3 border-t border-line-2 pt-3 sm:col-span-12 sm:grid-cols-2"
                    >
                      <div>
                        <label htmlFor={`link-${entry.key}`} className={labelClass}>
                          PR / Live link <span className="normal-case tracking-normal text-zinc-600">(optional)</span>
                        </label>
                        <div className="relative">
                          <Link2
                            className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-zinc-600"
                            aria-hidden
                          />
                          <Input
                            id={`link-${entry.key}`}
                            type="url"
                            inputMode="url"
                            value={entry.link}
                            onChange={(event) => {
                              updateEntry(entry.key, { link: event.target.value });
                              clearError(`link-${entry.key}`);
                            }}
                            placeholder="https://github.com/org/repo/pull/48"
                            aria-invalid={Boolean(linkErr)}
                            aria-describedby={linkErr ? `err-link-${entry.key}` : undefined}
                            className="bg-canvas/80 pl-8"
                          />
                        </div>
                        {fieldError(`link-${entry.key}`)}
                      </div>
                      <div>
                        <label htmlFor={`blocker-${entry.key}`} className={labelClass}>
                          Blocker <span className="normal-case tracking-normal text-zinc-600">(optional)</span>
                        </label>
                        <div className="relative">
                          <AlertTriangle
                            className={cn(
                              "pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2",
                              entry.status === "BLOCKED" ? "text-rose-400" : "text-zinc-600",
                            )}
                            aria-hidden
                          />
                          <Input
                            id={`blocker-${entry.key}`}
                            value={entry.blocker}
                            onChange={(event) => {
                              updateEntry(entry.key, { blocker: event.target.value });
                              clearError(`blocker-${entry.key}`);
                            }}
                            placeholder={
                              entry.status === "BLOCKED" ? "What is blocking progress?" : "Anything slowing this down?"
                            }
                            maxLength={300}
                            aria-invalid={Boolean(blockerErr)}
                            aria-describedby={blockerErr ? `err-blocker-${entry.key}` : undefined}
                            className="bg-canvas/80 pl-8"
                          />
                        </div>
                        {fieldError(`blocker-${entry.key}`)}
                      </div>
                    </div>
                  ) : null}

                  {entry.notesOpen ? (
                    <div
                      id={`entry-notes-${entry.key}`}
                      className="grid animate-fade-in grid-cols-1 gap-3 border-t border-line-2 pt-3 sm:col-span-12 sm:grid-cols-2"
                    >
                      <div>
                        <label htmlFor={`idea-${entry.key}`} className={labelClass}>
                          Idea <span className="normal-case tracking-normal text-zinc-600">(optional)</span>
                        </label>
                        <div className="relative">
                          <Lightbulb
                            className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-indigo-300/70"
                            aria-hidden
                          />
                          <Input
                            id={`idea-${entry.key}`}
                            value={entry.idea}
                            onChange={(event) => updateEntry(entry.key, { idea: event.target.value })}
                            placeholder="Next idea or follow-up to explore"
                            maxLength={300}
                            className="bg-canvas/80 pl-8"
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor={`entry-note-${entry.key}`} className={labelClass}>
                          Note <span className="normal-case tracking-normal text-zinc-600">(optional)</span>
                        </label>
                        <div className="relative">
                          <MessageSquareText
                            className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-zinc-600"
                            aria-hidden
                          />
                          <Input
                            id={`entry-note-${entry.key}`}
                            value={entry.note}
                            onChange={(event) => updateEntry(entry.key, { note: event.target.value })}
                            placeholder="Context worth sharing with reviewers"
                            maxLength={300}
                            className="bg-canvas/80 pl-8"
                          />
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={addEntry}
            disabled={entries.length >= MAX_ENTRIES}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong text-sm font-medium text-zinc-400 transition-colors duration-150 hover:border-indigo-500/50 hover:bg-indigo-500/5 hover:text-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="size-4" aria-hidden />
            Add Project Row
          </button>
        </div>

        {/* Inline Next Meeting strip */}
        <div className="rounded-lg border border-line-2 bg-surface-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas/60 text-indigo-300">
                <CalendarClock className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-zinc-100">Next Meeting</p>
                <p className="text-[11px] text-zinc-500">
                  Attach the next review slot so reviewers can join or reschedule.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={meeting.enabled}
              aria-label="Include next meeting in this check-in"
              onClick={() => setMeeting((previous) => ({ ...previous, enabled: !previous.enabled }))}
              className="inline-flex items-center gap-2 rounded-lg px-1 py-1 text-xs text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
            >
              <span>{meeting.enabled ? "Included" : "Not included"}</span>
              <span
                aria-hidden
                className={cn(
                  "relative inline-flex h-5 w-9 items-center rounded-full border transition-colors duration-150",
                  meeting.enabled ? "border-indigo-400/50 bg-indigo-500" : "border-line-strong bg-canvas",
                )}
              >
                <span
                  className={cn(
                    "inline-block size-3.5 rounded-full bg-white shadow transition-transform duration-150",
                    meeting.enabled ? "translate-x-4.5" : "translate-x-0.5",
                  )}
                />
              </span>
            </button>
          </div>

          {meeting.enabled ? (
            <div className="mt-4 grid animate-fade-in grid-cols-1 gap-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span
                  id="meeting-type-label"
                  className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500"
                >
                  Meeting mode
                </span>
                <div
                  role="radiogroup"
                  aria-labelledby="meeting-type-label"
                  className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-canvas/70 p-1 sm:inline-flex"
                >
                  {MEETING_TYPE_OPTIONS.map((option) => {
                    const selected = meeting.meetingType === option.value;
                    const Icon = option.icon;
                    return (
                      <button
                        key={option.value}
                        id={`meeting-type-${option.value.toLowerCase().replace("_", "-")}`}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        tabIndex={selected ? 0 : -1}
                        onClick={() => selectMeetingType(option.value)}
                        onKeyDown={handleMeetingTypeKeyDown}
                        className={cn(
                          "inline-flex min-h-8 items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium leading-tight transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60",
                          selected
                            ? "border-indigo-500/30 bg-indigo-500/15 text-indigo-100"
                            : "border-transparent text-zinc-400 hover:bg-white/4 hover:text-zinc-200",
                        )}
                      >
                        <Icon
                          className={cn("size-3.5 shrink-0", selected ? "text-indigo-300" : "text-zinc-500")}
                          aria-hidden
                        />
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="meeting-date" className={labelClass}>
                    Date
                  </label>
                  <Input
                    id="meeting-date"
                    type="date"
                    onClick={(event) => event.currentTarget.showPicker?.()}
                    value={meeting.date}
                    onChange={(event) => {
                      setMeeting((previous) => ({ ...previous, date: event.target.value }));
                      clearError("meeting-date");
                    }}
                    aria-invalid={Boolean(errors["meeting-date"])}
                    aria-describedby={errors["meeting-date"] ? "err-meeting-date" : undefined}
                    className="cursor-pointer bg-canvas/80 [color-scheme:dark]"
                  />
                  {fieldError("meeting-date")}
                </div>
                <div>
                  <label htmlFor="meeting-time" className={labelClass}>
                    Start time
                  </label>
                  <Input
                    id="meeting-time"
                    type="time"
                    step={300}
                    onClick={(event) => event.currentTarget.showPicker?.()}
                    value={meeting.time}
                    onChange={(event) => {
                      setMeeting((previous) => ({ ...previous, time: event.target.value }));
                      clearError("meeting-time");
                    }}
                    aria-invalid={Boolean(errors["meeting-time"])}
                    aria-describedby={errors["meeting-time"] ? "err-meeting-time" : undefined}
                    className="cursor-pointer bg-canvas/80 [color-scheme:dark]"
                  />
                  {fieldError("meeting-time")}
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label htmlFor="meeting-duration" className={labelClass}>
                    Duration
                  </label>
                  <Select
                    id="meeting-duration"
                    value={meeting.durationMin}
                    onChange={(event) =>
                      setMeeting((previous) => ({ ...previous, durationMin: Number(event.target.value) }))
                    }
                    className="[&>select]:bg-canvas/80"
                  >
                    {DURATION_OPTIONS.map((minutes) => (
                      <option key={minutes} value={minutes}>
                        {formatDuration(minutes)}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <MeetingDatePreview
                slots={allMeetings}
                date={meeting.date}
                time={meeting.time}
                excludeCheckInId={targetId}
              />

              <div>
                <label htmlFor="meeting-agenda" className={labelClass}>
                  Agenda
                </label>
                <Input
                  id="meeting-agenda"
                  value={meeting.agenda}
                  onChange={(event) => {
                    setMeeting((previous) => ({ ...previous, agenda: event.target.value }));
                    clearError("meeting-agenda");
                  }}
                  placeholder="e.g. Sprint 14 demo & blocker review"
                  maxLength={160}
                  aria-invalid={Boolean(errors["meeting-agenda"])}
                  aria-describedby={errors["meeting-agenda"] ? "err-meeting-agenda" : undefined}
                  className="bg-canvas/80"
                />
                {fieldError("meeting-agenda")}
              </div>

              {meeting.meetingType === "ONLINE" ? (
                <div key="meeting-online" className="animate-fade-in">
                  <label htmlFor="meeting-url" className={labelClass}>
                    Meet / Zoom URL <span className="normal-case tracking-normal text-zinc-600">(optional)</span>
                  </label>
                  <div className="relative">
                    <Link2
                      className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-zinc-600"
                      aria-hidden
                    />
                    <Input
                      id="meeting-url"
                      type="url"
                      inputMode="url"
                      value={meeting.url}
                      onChange={(event) => {
                        setMeeting((previous) => ({ ...previous, url: event.target.value }));
                        clearError("meeting-url");
                      }}
                      placeholder="https://meet.google.com/abc-defg-hij"
                      aria-invalid={Boolean(errors["meeting-url"])}
                      aria-describedby={errors["meeting-url"] ? "err-meeting-url" : undefined}
                      className="bg-canvas/80 pl-8"
                    />
                  </div>
                  {fieldError("meeting-url")}
                </div>
              ) : (
                <div key="meeting-in-person" className="animate-fade-in">
                  <label htmlFor="meeting-location" className={labelClass}>
                    Location / Place <span className="normal-case tracking-normal text-zinc-600">(required)</span>
                  </label>
                  <div className="relative">
                    <MapPin
                      className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-zinc-600"
                      aria-hidden
                    />
                    <Input
                      id="meeting-location"
                      value={meeting.location}
                      onChange={(event) => {
                        setMeeting((previous) => ({ ...previous, location: event.target.value }));
                        clearError("meeting-location");
                      }}
                      placeholder="e.g. Office desk, Meeting room 3B, 4th floor"
                      maxLength={160}
                      autoComplete="off"
                      aria-invalid={Boolean(errors["meeting-location"])}
                      aria-describedby={errors["meeting-location"] ? "err-meeting-location" : undefined}
                      className="bg-canvas/80 pl-8"
                    />
                  </div>
                  {fieldError("meeting-location")}
                </div>
              )}

              {conflict && !exactConflict ? (
                <div
                  role="status"
                  className="flex animate-fade-in items-start gap-2.5 rounded-lg border border-amber-500/25 bg-amber-500/[0.07] px-3 py-2.5 text-xs leading-relaxed text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-400" aria-hidden />
                  <p>
                    <span className="font-semibold text-amber-100">Time-slot conflict:</span> overlaps &ldquo;
                    {conflict.label}&rdquo; on {formatDateMedium(conflict.date)} at{" "}
                    {formatDuration(conflict.durationMin)} starting{" "}
                    <span className="font-mono tabular-nums text-amber-100">
                      {conflict.time}
                    </span>
                    . Pick another slot if that matters.
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 border-t border-line-2 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p className="hidden text-[11px] leading-relaxed text-zinc-600 sm:block">
          {target
            ? "Saving updates this log and re-opens it for reviewer sign-off."
            : "Saved logs are instantly shareable with your reviewers."}
        </p>
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" size="md" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="md" disabled={submitting || Boolean(exactConflict)} className="min-w-35">
            {submitting ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Check className="size-3.5" aria-hidden />
            )}
            {submitting ? "Saving…" : target ? "Update Check-in" : "Save Check-in"}
          </Button>
        </div>
      </div>
    </form>
  );
}