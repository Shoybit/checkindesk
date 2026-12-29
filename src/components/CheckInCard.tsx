"use client";

import { useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CalendarX2,
  CheckCircle2,
  Check,
  Clock3,
  Copy,
  ExternalLink,
  Lightbulb,
  Loader2,
  MessageSquare,
  MessageSquareText,
  PencilLine,
  Send,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import { buildGoogleCalendarUrl } from "@/lib/calendar";
import { collectMeetings, findExactTimeConflict } from "@/lib/meetings";
import {
  addDays,
  formatDateLong,
  formatDateMedium,
  formatRelative,
  formatTime,
  formatTimestamp,
  isoToDhakaDate,
  isoToDhakaTime,
  weekdayLong,
} from "@/lib/date";
import { DECISION_META, ENTRY_STATUS_META, ENTRY_STATUS_ORDER, statusSummary } from "@/lib/status";
import { ENTRY_REACTION_OPTIONS } from "@/lib/types";
import type {
  CheckIn,
  CheckInEntry,
  EntryReactionKey,
  EntryPatchResponse,
  EntryStatus,
  FocusTodo,
  MeetingType,
  NoteItem,
  ReviewRespondResponse,
  ReviewerResponse,
  ViewMode,
} from "@/lib/types";
import { averageProgress, cn, normalizeUrl } from "@/lib/utils";
import { AdminReschedulePanel } from "./AdminReschedulePanel";
import { MeetingDatePreview } from "./MeetingDatePreview";
import { NoteThread } from "./NoteThread";
import { ProgressBar } from "./ui/ProgressBar";
import { Input, Select, labelClass } from "./ui/Field";
import { StatusPill } from "./ui/StatusPill";
import { useToast } from "./ui/Toast";

interface CheckInCardProps {
  checkIn: CheckIn;
  allCheckIns: CheckIn[];
  isToday: boolean;
  isLatest: boolean;
  highlighted?: boolean;
  activityHighlighted?: boolean;
  mode: ViewMode;
  now: Date;
  adminName?: string;
  reviewerName?: string;
  focusTodos?: FocusTodo[];
  today: string;
  token?: string;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  onCheckInUpdated?: (checkIn: CheckIn) => void;
}

export function CheckInCard({
  checkIn,
  allCheckIns,
  isToday,
  isLatest,
  highlighted = false,
  activityHighlighted = false,
  mode,
  now,
  adminName,
  reviewerName,
  focusTodos,
  today,
  token,
  onEdit,
  onDelete,
  onCheckInUpdated,
}: CheckInCardProps) {
  const toast = useToast();
  const [summaryCopied, setSummaryCopied] = useState(false);
  const [resolvingNoteId, setResolvingNoteId] = useState<string | null>(null);
  const avg = averageProgress(checkIn.entries);
  const heading = isToday ? "Today's check-in" : `${weekdayLong(checkIn.date)}'s check-in`;
  const isOwner = mode === "owner";
  const showLatest = isLatest && mode === "reviewer";

  async function handleToggleNoteResolved(noteId: string) {
    if (!isOwner || !onCheckInUpdated || resolvingNoteId) return;
    setResolvingNoteId(noteId);
    try {
      const result = await apiFetch<{ checkIn: CheckIn }>(
        `/api/checkins/${encodeURIComponent(checkIn.id)}/notes/${encodeURIComponent(noteId)}`,
        { method: "PATCH" },
      );
      onCheckInUpdated(result.checkIn);
    } catch (error) {
      toast({ variant: "error", title: "Couldn't update note", description: errorMessage(error) });
    } finally {
      setResolvingNoteId(null);
    }
  }

  async function copySummary() {
    const focusLines = focusTodos?.length
      ? focusTodos.map((todo) => `${todo.done ? "[x]" : "[ ]"} ${todo.text}`)
      : ["No focus tasks logged."];
    const text = [
      `Check-in · ${formatDateLong(checkIn.date)}`,
      "",
      "Projects",
      ...checkIn.entries.map(
        (entry) => `${entry.project} — ${ENTRY_STATUS_META[entry.status].label} · ${entry.progress}%`,
      ),
      "",
      "Today's focus",
      ...focusLines,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setSummaryCopied(true);
      window.setTimeout(() => setSummaryCopied(false), 1800);
    } catch (error) {
      toast({
        variant: "error",
        title: "Couldn't copy summary",
        description: error instanceof Error ? error.message : "Clipboard access is unavailable.",
      });
    }
  }
  const [entryFilter, setEntryFilter] = useState<"all" | "inProgress" | "done" | "blocked">("all");
  const request = checkIn.meeting?.rescheduleRequest;
  const meetingCancelled = checkIn.meeting?.status === "CANCELLED";
  const blockedCount = checkIn.entries.filter((entry) => entry?.status === "BLOCKED").length;
  const doneCount = checkIn.entries.filter((entry) => entry?.status === "APPROVED").length;
  const inProgressCount = checkIn.entries.filter(
    (entry) => entry?.status === "PENDING" || entry?.status === "RESCHEDULED",
  ).length;
  const showStatusFilters = mode === "reviewer" && checkIn.entries.length >= 2;
  const visibleEntries = checkIn.entries
    .map((entry, index) => ({ entry, index }))
    .filter(
      ({ entry }) =>
        entryFilter === "all" ||
        (entryFilter === "inProgress" && (entry?.status === "PENDING" || entry?.status === "RESCHEDULED")) ||
        (entryFilter === "blocked" && entry?.status === "BLOCKED") ||
        (entryFilter === "done" && entry?.status === "APPROVED"),
    );
  const projectNotesByEntry = new Map(
    checkIn.entries.map((entry) => [
      entry.id,
      (checkIn.notes ?? []).filter(
        (note) => note.entryId === entry.id || (!note.entryId && note.projectName === entry.project),
      ),
    ]),
  );
  const projectNoteIds = new Set([...projectNotesByEntry.values()].flat().map((note) => note.id));
  const threadNotes = checkIn.notes?.filter((note) => !projectNoteIds.has(note.id));
  const summary = statusSummary(checkIn, mode, now);
  const summaryText =
    summary.tone === "emerald"
      ? "text-emerald-300"
      : summary.tone === "rose"
        ? "text-rose-300"
        : summary.tone === "sky"
          ? "text-sky-300"
          : "text-amber-300";
  const SummaryIcon =
    summary.tone === "emerald"
      ? CheckCircle2
      : summary.tone === "rose"
        ? CalendarX2
        : summary.tone === "sky"
          ? CalendarClock
          : Clock3;
  const summaryStatus = (
    <span className={cn("inline-flex items-center gap-1.5 text-[11px] font-semibold leading-none", summaryText)}>
      <SummaryIcon className="size-3.5" aria-hidden />
      {summary.label}
    </span>
  );

  return (
    <article
      aria-label={`Check-in for ${formatDateLong(checkIn.date)}`}
      data-checkin-id={checkIn.id}
      className={cn(
        "group relative rounded-xl border bg-surface p-4 transition-all duration-200 sm:p-5",
        highlighted
          ? "border-indigo-500/45 shadow-[0_0_0_1px_rgba(99,102,241,0.22),0_24px_56px_-34px_rgba(99,102,241,0.65)]"
          : "border-line hover:border-line-strong",
        activityHighlighted && "ring-2 ring-indigo-400/70 ring-offset-2 ring-offset-canvas",
      )}
    >
      {highlighted ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/80 to-transparent"
        />
      ) : null}

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-sm font-semibold tracking-tight text-zinc-50">{heading}</h3>
            {isToday ? (
              <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                Today
              </span>
            ) : null}
            {showLatest ? (
              <span className="rounded-md border border-sky-500/25 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                Latest
              </span>
            ) : null}
            {checkIn.edited && isOwner ? (
              <span
                className="inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-zinc-500"
                title={`Updated ${formatTimestamp(checkIn.updatedAt)}`}
              >
                <PencilLine className="size-2.5" aria-hidden />
                Updated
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

        <div className="flex items-center gap-1.5">
          {isOwner && isToday ? (
            <button
              type="button"
              onClick={() => void copySummary()}
              aria-live="polite"
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-line px-2 text-[11px] font-medium text-zinc-400 transition-colors hover:bg-elevated hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
            >
              {summaryCopied ? <Check className="size-3.5 text-emerald-300" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
              {summaryCopied ? "Copied!" : "Copy Summary"}
            </button>
          ) : null}
          <span
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-zinc-300"
            title="Average progress across projects"
          >
            <TrendingUp className="size-3 text-indigo-400" aria-hidden />
            Avg <span className="font-mono font-semibold tabular-nums text-zinc-100">{avg}%</span>
          </span>
          {isOwner ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onEdit?.(checkIn.id)}
                aria-label={`Edit check-in for ${formatDateMedium(checkIn.date)}`}
                title={isToday ? "Edit today's log" : "Edit check-in"}
                className={cn(
                  "inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-transparent text-zinc-400 transition-colors duration-150 hover:border-line hover:bg-elevated hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60",
                  isToday ? "px-2 text-[11px] font-medium" : "size-8 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100",
                )}
              >
                <PencilLine className="size-3.5" aria-hidden />
                {isToday ? "Edit today's log" : null}
              </button>
              <button
                type="button"
                onClick={() => onDelete?.(checkIn.id)}
                aria-label={`Delete check-in for ${formatDateMedium(checkIn.date)}`}
                title="Delete check-in"
                className="inline-flex size-8 items-center justify-center rounded-lg border border-transparent text-zinc-500 opacity-100 transition-colors duration-150 hover:border-rose-500/25 hover:bg-rose-500/10 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100"
              >
                <Trash2 className="size-3.5" aria-hidden />
              </button>
            </div>
          ) : null}
        </div>
      </header>

      {/* The sidebar owns full meeting details; keep only its status and time here. */}
      {checkIn.meeting ? (
        <div className="mt-3 rounded-lg border border-line-2 bg-surface-2/60 px-3 py-2">
          <div className="flex min-h-5 flex-wrap items-center gap-x-2.5 gap-y-1">
            {summaryStatus}
            <span className="text-xs text-zinc-500" aria-hidden>·</span>
            <span className="font-mono text-xs tabular-nums text-zinc-300">
              {formatDateMedium(checkIn.meeting.date)} · {formatTime(checkIn.meeting.time)}
            </span>
          </div>
          {checkIn.meeting.status !== "CANCELLED" ? (
            <a
              href={buildGoogleCalendarUrl(checkIn.meeting)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400 transition-colors hover:text-indigo-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
            >
              <CalendarPlus className="size-3.5" aria-hidden />
              Add to Google Calendar
            </a>
          ) : null}
        </div>
      ) : (
        <div className="mt-3">{summaryStatus}</div>
      )}

      {showStatusFilters ? (
        <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Filter project entries">
          {[
            { value: "all" as const, label: "All", count: checkIn.entries.length },
            { value: "inProgress" as const, label: "In Progress", count: inProgressCount },
            { value: "blocked" as const, label: "Blocked", count: blockedCount },
            { value: "done" as const, label: "Done", count: doneCount },
          ].map((filter) => (
            <button
              key={filter.value}
              type="button"
              onClick={() => setEntryFilter(filter.value)}
              disabled={filter.value !== "all" && filter.count === 0}
              role="tab"
              id={`project-filter-${checkIn.id}-${filter.value}`}
              aria-selected={entryFilter === filter.value}
              aria-controls={`project-filter-${checkIn.id}-entries`}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:pointer-events-none disabled:opacity-40",
                entryFilter === filter.value
                  ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-200"
                  : "border-line bg-surface-2/60 text-zinc-500 hover:border-line-strong hover:text-zinc-300",
              )}
            >
              {filter.label}
              <span className="font-mono text-[10px] tabular-nums">{filter.count}</span>
            </button>
          ))}
        </div>
      ) : null}

      <div
        id={showStatusFilters ? `project-filter-${checkIn.id}-entries` : undefined}
        role={showStatusFilters ? "tabpanel" : undefined}
        aria-labelledby={showStatusFilters ? `project-filter-${checkIn.id}-${entryFilter}` : undefined}
        className={cn("divide-y divide-white/5", showStatusFilters ? "mt-2" : "mt-4")}
      >
        {visibleEntries.map(({ entry, index }) => (
          <EntryRow
            key={entry.id}
            entry={entry}
            index={index}
            now={now}
            allCheckIns={allCheckIns}
            checkInId={isOwner ? checkIn.id : undefined}
            onEntryUpdated={isOwner ? onCheckInUpdated : undefined}
            reviewerCheckInId={!isOwner ? checkIn.id : undefined}
            reviewerToken={!isOwner ? token : undefined}
            reviewerToday={today}
            reviewerMeetingType={checkIn.meeting?.meetingType}
            reviewerMeetingLocation={checkIn.meeting?.location}
            onReviewerUpdated={!isOwner ? onCheckInUpdated : undefined}
            taggedNotes={projectNotesByEntry.get(entry.id)}
            adminName={adminName}
            reviewerName={reviewerName}
            onToggleNoteResolved={isOwner ? handleToggleNoteResolved : undefined}
            resolvingNoteId={resolvingNoteId}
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
          <AdminReschedulePanel checkIn={checkIn} allCheckIns={allCheckIns} now={now} onUpdated={onCheckInUpdated} />
        ) : null}

        {!isOwner && (request || meetingCancelled) ? (
          <div
            className={cn(
              "rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed",
              meetingCancelled || request?.status === "REJECTED"
                ? "border-rose-500/25 bg-rose-500/[0.07] text-rose-200"
                : request?.status === "PENDING_ADMIN_APPROVAL"
                  ? "border-amber-500/25 bg-amber-500/6 text-amber-200"
                  : "border-sky-500/25 bg-sky-500/6 text-sky-200",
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

        {Boolean(threadNotes?.length) ? (
          <NoteThread
            notes={threadNotes}
            now={now}
            adminName={adminName}
            onToggleResolved={isOwner ? handleToggleNoteResolved : undefined}
            resolvingNoteId={resolvingNoteId}
          />
        ) : null}
      </footer>
    </article>
  );
}

interface EntryRowProps {
  entry: CheckInEntry;
  index: number;
  now: Date;
  allCheckIns: CheckIn[];
  checkInId?: string;
  onEntryUpdated?: (checkIn: CheckIn) => void;
  reviewerCheckInId?: string;
  reviewerToken?: string;
  reviewerToday: string;
  reviewerMeetingType?: MeetingType;
  reviewerMeetingLocation?: string;
  onReviewerUpdated?: (checkIn: CheckIn) => void;
  reviewerName?: string;
  taggedNotes?: NoteItem[];
  adminName?: string;
  onToggleNoteResolved?: (noteId: string) => void;
  resolvingNoteId?: string | null;
}

type EntryDetailKind = "idea" | "note" | "blocker";

function EntryRow({
  entry,
  index,
  now,
  allCheckIns,
  checkInId,
  onEntryUpdated,
  reviewerCheckInId,
  reviewerToken,
  reviewerToday,
  reviewerMeetingType,
  reviewerMeetingLocation,
  onReviewerUpdated,
  reviewerName,
  taggedNotes,
  adminName,
  onToggleNoteResolved,
  resolvingNoteId,
}: EntryRowProps) {
  const toast = useToast();
  const meta = ENTRY_STATUS_META[entry.status];
  const href = normalizeUrl(entry.link);
  const [editing, setEditing] = useState(false);
  const [quickEdit, setQuickEdit] = useState<"status" | "progress" | null>(null);
  const [expandedDetail, setExpandedDetail] = useState<EntryDetailKind | null>(null);
  const [status, setStatus] = useState<EntryStatus>(entry.status);
  const [progress, setProgress] = useState(entry.progress);
  const [summary, setSummary] = useState(entry.summary ?? "");
  const [idea, setIdea] = useState(entry.idea ?? "");
  const [note, setNote] = useState(entry.note ?? "");
  const [reviewerPanel, setReviewerPanel] = useState<"note" | "meeting" | null>(null);
  const [projectNote, setProjectNote] = useState("");
  const [requestDate, setRequestDate] = useState(() => addDays(reviewerToday, 1));
  const [requestTime, setRequestTime] = useState("11:00");
  const [requestMeetingType, setRequestMeetingType] = useState<MeetingType>(
    reviewerMeetingType === "IN_PERSON" ? "IN_PERSON" : "ONLINE",
  );
  const [requestLocation, setRequestLocation] = useState(reviewerMeetingLocation ?? "");
  const [requestNote, setRequestNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [replyNoteId, setReplyNoteId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replySaving, setReplySaving] = useState(false);
  const [reactionSaving, setReactionSaving] = useState<string | null>(null);
  const canRespond = Boolean(reviewerCheckInId && onReviewerUpdated);
  const canReact = Boolean(canRespond && reviewerName);
  const meetingSlots = collectMeetings(allCheckIns);
  const meetingConflict =
    reviewerCheckInId && requestDate && requestTime
      ? findExactTimeConflict(meetingSlots, requestDate, requestTime, reviewerCheckInId)
      : undefined;
  const reviewerPanelId = `reviewer-entry-${reviewerCheckInId ?? checkInId ?? entry.id}`;
  const knownReactions = (entry.reactions ?? []).filter((reaction) =>
    ENTRY_REACTION_OPTIONS.some((option) => option.key === reaction.key),
  );
  const details = [
    {
      kind: "idea" as const,
      label: "Idea",
      text: entry.idea,
      icon: Lightbulb,
      chip: "border-indigo-500/20 bg-indigo-500/[0.07] text-indigo-200 hover:border-indigo-400/30 hover:bg-indigo-500/[0.12]",
      accent: "border-indigo-400/60 text-indigo-100",
    },
    {
      kind: "note" as const,
      label: "Note",
      text: entry.note,
      icon: MessageSquareText,
      chip: "border-line bg-white/[0.03] text-zinc-300 hover:border-line-strong hover:bg-white/[0.06]",
      accent: "border-line-strong text-zinc-300",
    },
    {
      kind: "blocker" as const,
      label: "Blocker",
      text: entry.blocker,
      icon: AlertTriangle,
      chip: "border-rose-500/25 bg-rose-500/[0.08] text-rose-200 hover:border-rose-400/40 hover:bg-rose-500/[0.14]",
      accent: "border-rose-400/70 text-rose-200",
    },
  ].filter((detail) => detail.text);
  const activeDetail = details.find((detail) => detail.kind === expandedDetail);

  function openEditor() {
    setStatus(entry.status);
    setProgress(entry.progress);
    setSummary(entry.summary ?? "");
    setIdea(entry.idea ?? "");
    setNote(entry.note ?? "");
    setQuickEdit(null);
    setEditing(true);
  }

  function openQuickEditor(field: "status" | "progress") {
    if (quickEdit === field) {
      setQuickEdit(null);
      return;
    }
    setStatus(entry.status);
    setProgress(entry.progress);
    setSummary(entry.summary ?? "");
    setIdea(entry.idea ?? "");
    setNote(entry.note ?? "");
    setEditing(false);
    setQuickEdit(field);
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

  async function saveEntryUpdate() {
    if (!checkInId || saving) return;
    setSaving(true);
    try {
      const result = await apiFetch<EntryPatchResponse>(
        `/api/checkins/${encodeURIComponent(checkInId)}/entries/${encodeURIComponent(entry.id)}`,
        {
          method: "PATCH",
          body: {
            checkInId,
            entryId: entry.id,
            status,
            progress,
            summary: summary.trim(),
            idea: idea.trim(),
            note: note.trim(),
          },
        },
      );
      onEntryUpdated?.(result.checkIn);
      setEditing(false);
      setQuickEdit(null);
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

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await saveEntryUpdate();
  }

  async function sendProjectResponse(
    decision: "NOTE" | "RESCHEDULED",
    details: {
      note?: string;
      suggestedDate?: string;
      suggestedTime?: string;
      meetingType?: MeetingType;
      location?: string;
    },
  ) {
    if (!reviewerCheckInId || !onReviewerUpdated || saving) return;
    setSaving(true);
    try {
      const result = await apiFetch<ReviewRespondResponse>(
        reviewerToken ? `/api/sync/${encodeURIComponent(reviewerToken)}/respond` : "/api/reviewer/respond",
        {
          method: "POST",
          body: {
            checkInId: reviewerCheckInId,
            decision,
            entryId: entry.id,
            projectName: entry.project,
            ...details,
          },
        },
      );
      onReviewerUpdated(result.checkIn);
      setReviewerPanel(null);
      setProjectNote("");
      setRequestNote("");
      toast({
        variant: "success",
        title: decision === "NOTE" ? "Project note sent" : "Meeting request sent",
        description: `${entry.project} · shared with the admin.`,
      });
    } catch (error) {
      toast({
        variant: "error",
        title: decision === "NOTE" ? "Couldn't send project note" : "Couldn't request meeting",
        description: errorMessage(error),
      });
    } finally {
      setSaving(false);
    }
  }

  function handleProjectNoteSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = projectNote.trim();
    if (!trimmed) return;
    void sendProjectResponse("NOTE", { note: trimmed });
  }

  function handleMeetingRequestSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (meetingConflict) return;
    const trimmedLocation = requestLocation.trim();
    void sendProjectResponse("RESCHEDULED", {
      suggestedDate: requestDate,
      suggestedTime: requestTime,
      meetingType: requestMeetingType,
      ...(requestMeetingType === "IN_PERSON" && trimmedLocation ? { location: trimmedLocation } : {}),
      ...(requestNote.trim() ? { note: requestNote.trim() } : {}),
    });
  }

  async function handleOwnerReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || !checkInId || !onEntryUpdated || replySaving) return;
    setReplySaving(true);
    try {
      const result = await apiFetch<{ checkIn: CheckIn }>(
        `/api/checkins/${encodeURIComponent(checkInId)}/notes`,
        {
          method: "POST",
          body: { text: trimmed, entryId: entry.id, projectName: entry.project },
        },
      );
      onEntryUpdated(result.checkIn);
      setReplyNoteId(null);
      setReplyText("");
      toast({ variant: "success", title: "Reply sent", description: `${entry.project} · shared with the reviewer.` });
    } catch (error) {
      toast({ variant: "error", title: "Couldn't send reply", description: errorMessage(error) });
    } finally {
      setReplySaving(false);
    }
  }

  async function handleReaction(key: EntryReactionKey) {
    if (!reviewerCheckInId || !onReviewerUpdated || reactionSaving) return;
    setReactionSaving(key);
    try {
      const result = await apiFetch<{ checkIn: CheckIn }>(
        reviewerToken ? `/api/sync/${encodeURIComponent(reviewerToken)}/reactions` : "/api/reviewer/reactions",
        {
          method: "POST",
          body: { checkInId: reviewerCheckInId, entryId: entry.id, key },
        },
      );
      onReviewerUpdated(result.checkIn);
    } catch (error) {
      toast({ variant: "error", title: "Couldn't update reaction", description: errorMessage(error) });
    } finally {
      setReactionSaving(null);
    }
  }

  return (
    <div className="relative py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="rounded-md border border-indigo-400/30 bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-indigo-200"
            aria-hidden
          >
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
          {checkInId && onEntryUpdated ? (
            <button
              type="button"
              onClick={() => openQuickEditor("status")}
              aria-label={`Edit ${entry.project} status`}
              aria-expanded={quickEdit === "status"}
              aria-controls={`quick-edit-${entry.id}`}
              title="Quick edit status"
              className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
            >
              <StatusPill status={entry.status} pulse={entry.status === "BLOCKED"} />
            </button>
          ) : (
            <StatusPill status={entry.status} pulse={entry.status === "BLOCKED"} />
          )}
          {checkInId && onEntryUpdated ? (
            <button
              type="button"
              onClick={() => openQuickEditor("progress")}
              aria-label={`Edit ${entry.project} progress, currently ${entry.progress}%`}
              aria-expanded={quickEdit === "progress"}
              aria-controls={`quick-edit-${entry.id}`}
              title="Quick edit progress"
              className="w-10 rounded text-right font-mono text-xs font-semibold tabular-nums text-zinc-200 hover:text-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
            >
              {entry.progress}%
            </button>
          ) : (
            <span className="w-10 text-right font-mono text-xs font-semibold tabular-nums text-zinc-200">
              {entry.progress}%
            </span>
          )}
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

      {quickEdit && checkInId && onEntryUpdated ? (
        <form
          id={`quick-edit-${entry.id}`}
          onSubmit={handleSave}
          noValidate
          aria-label={`Quick edit ${quickEdit} for ${entry.project}`}
          className="absolute right-0 top-full z-30 mt-2 w-[min(20rem,calc(100vw-3.5rem))] animate-fade-in space-y-3 rounded-lg border border-line-strong bg-elevated p-3.5 shadow-xl"
        >
          {quickEdit === "status" ? (
            <div>
              <label htmlFor={`quick-status-${entry.id}`} className={labelClass}>
                Status
              </label>
              <Select
                id={`quick-status-${entry.id}`}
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
          ) : (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor={`quick-progress-${entry.id}`} className={labelClass}>
                  Progress
                </label>
                <span className="font-mono text-[11px] tabular-nums text-zinc-300">{progress}%</span>
              </div>
              <input
                id={`quick-progress-${entry.id}`}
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
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setQuickEdit(null)}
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
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      ) : null}

      {entry.summary?.trim() ? (
        <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-zinc-400">{entry.summary.trim()}</p>
      ) : null}

      <div className="mt-2">
        <ProgressBar value={entry.progress} gradient={meta.bar} label={`${entry.project} progress`} />
      </div>

      {details.length > 0 && !canRespond ? (
        <>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {details.map((detail) => {
              const Icon = detail.icon;
              const expanded = expandedDetail === detail.kind;
              return (
                <button
                  key={detail.kind}
                  type="button"
                  onClick={() => setExpandedDetail(expanded ? null : detail.kind)}
                  aria-expanded={expanded}
                  aria-controls={`entry-detail-${entry.id}`}
                  aria-label={`${expanded ? "Hide" : "Show"} ${detail.label.toLowerCase()} for ${entry.project}`}
                  className={cn(
                    "inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[10px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60",
                    detail.chip,
                  )}
                >
                  <Icon className="size-3" aria-hidden />
                  {detail.label}
                </button>
              );
            })}
          </div>
          <div
            id={`entry-detail-${entry.id}`}
            aria-hidden={!activeDetail}
            className={cn(
              "grid transition-[grid-template-rows,opacity] duration-200 ease-out",
              activeDetail ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
            )}
          >
            <div className="min-h-0 overflow-hidden">
              {activeDetail ? (
                <p className={cn("mt-2 border-l-2 py-0.5 pl-3 text-xs leading-relaxed", activeDetail.accent)}>
                  <span className="mr-1 font-semibold">{activeDetail.label}</span>
                  {activeDetail.text}
                </p>
              ) : null}
            </div>
          </div>
        </>
      ) : null}

      {canReact || knownReactions.length > 0 ? (
        <div
          className="mt-2 flex flex-wrap gap-1.5"
          role="group"
          aria-label={`${entry.project} reactions`}
        >
          {ENTRY_REACTION_OPTIONS.map((option) => {
            const count = knownReactions.filter((reaction) => reaction.key === option.key).length;
            if (!canReact && count === 0) return null;
            const active = Boolean(
              canReact &&
                knownReactions.some((reaction) => reaction.key === option.key && reaction.by === reviewerName),
            );
            const Icon =
              option.key === "looks_good"
                ? CheckCircle2
                : option.key === "need_discussion"
                  ? MessageSquare
                  : TrendingUp;
            const activeTone =
              option.key === "looks_good"
                ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-200"
                : option.key === "need_discussion"
                  ? "border-amber-400/35 bg-amber-500/10 text-amber-200"
                  : "border-indigo-400/35 bg-indigo-500/10 text-indigo-200";
            const className = cn(
              "inline-flex h-6 items-center gap-1.5 rounded-full border px-2 text-[10px] transition-colors",
              canReact
                ? active
                  ? activeTone
                  : "border-line bg-white/[0.03] text-zinc-400 hover:border-indigo-400/30 hover:bg-indigo-500/[0.08] hover:text-zinc-200"
                : "border-line bg-white/[0.03] text-zinc-400",
            );
            return canReact ? (
              <button
                key={option.key}
                type="button"
                onClick={() => void handleReaction(option.key)}
                disabled={Boolean(reactionSaving)}
                aria-pressed={active}
                aria-label={`${option.label} reaction${count ? `, ${count} total` : ""}`}
                className={cn(
                  className,
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:opacity-50",
                )}
              >
                <Icon className={cn("size-3.5", active ? "text-current" : "text-zinc-500")} aria-hidden />
                <span>{option.label}</span>
                {count > 0 ? <span className="font-mono tabular-nums">{count}</span> : null}
              </button>
            ) : (
              <span
                key={option.key}
                className={className}
                aria-label={`${option.label}: ${count} reaction${count === 1 ? "" : "s"}`}
              >
                <Icon className="size-3.5 text-zinc-500" aria-hidden />
                <span>{option.label}</span>
                <span className="font-mono tabular-nums">{count}</span>
              </span>
            );
          })}
        </div>
      ) : null}

      {taggedNotes?.length ? (
        <ul aria-label={`${entry.project} notes`} className="mt-3 space-y-2">
          {taggedNotes.map((item) => (
            <li
              key={item.id}
              className={cn(
                "min-w-0 rounded-r-md border-l-2 px-3 py-2",
                item.role === "REVIEWER"
                  ? "border-indigo-400/70 bg-indigo-500/[0.08]"
                  : "border-emerald-400/70 bg-white/[0.04]",
                item.resolved && "opacity-60",
              )}
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[11px] font-medium text-zinc-300">
                  {item.role === "ADMIN" ? adminName ?? item.author : item.author}
                </span>
                <span
                  className={cn(
                    "rounded-full border px-1.5 py-0.5 text-[9px] font-medium leading-none",
                    item.role === "REVIEWER"
                      ? "border-indigo-400/20 bg-indigo-500/10 text-indigo-200/80"
                      : "border-emerald-400/20 bg-emerald-500/10 text-emerald-200/80",
                  )}
                >
                  {item.role === "ADMIN" ? "Admin" : "Reviewer"}
                </span>
                <time
                  className="font-mono text-[10px] tabular-nums text-zinc-400"
                  dateTime={item.at}
                  title={formatTimestamp(item.at)}
                >
                  {formatRelative(item.at, now)}
                </time>
                {onToggleNoteResolved ? (
                  <button
                    type="button"
                    onClick={() => onToggleNoteResolved(item.id)}
                    disabled={Boolean(resolvingNoteId)}
                    aria-label={`${item.resolved ? "Reopen" : "Resolve"} note from ${item.author}`}
                    className="ml-auto rounded px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 transition-colors hover:bg-white/[0.05] hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:opacity-50"
                  >
                    {item.resolved ? "Reopen" : "Resolve"}
                  </button>
                ) : null}
                {checkInId && onEntryUpdated ? (
                  <button
                    type="button"
                    onClick={() => {
                      setReplyNoteId((current) => (current === item.id ? null : item.id));
                      setReplyText("");
                    }}
                    aria-expanded={replyNoteId === item.id}
                    aria-controls={`owner-reply-${item.id}`}
                    className="ml-auto inline-flex h-6 items-center rounded-md px-2 text-[10px] font-medium text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
                  >
                    Reply
                  </button>
                ) : null}
              </div>
              <p
                title={item.resolved ? item.text : undefined}
                className={cn(
                  "mt-0.5 whitespace-pre-wrap break-words text-xs leading-relaxed",
                  item.resolved ? "line-clamp-1 text-zinc-500" : "text-zinc-300",
                )}
              >
                {item.text}
              </p>
              {replyNoteId === item.id && checkInId && onEntryUpdated ? (
                <form
                  id={`owner-reply-${item.id}`}
                  onSubmit={handleOwnerReply}
                  className="mt-2 flex items-center gap-2"
                >
                  <Input
                    value={replyText}
                    onChange={(event) => setReplyText(event.target.value)}
                    maxLength={300}
                    required
                    autoFocus
                    aria-label={`Reply to ${item.author}'s project note`}
                    placeholder="Write a reply…"
                    className="h-8 min-w-0 flex-1 bg-canvas/70 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={replySaving || !replyText.trim()}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-indigo-400/20 bg-indigo-500/10 px-2.5 text-[11px] font-medium text-indigo-200 transition-colors hover:bg-indigo-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {replySaving ? <Loader2 className="size-3 animate-spin" aria-hidden /> : <Send className="size-3" aria-hidden />}
                    Send
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {canRespond ? (
        <div className="mt-2">
          <div
            className="flex flex-wrap items-center gap-x-1 gap-y-1 border-t border-white/[0.06] pt-2"
            role="group"
            aria-label={`${entry.project} reviewer actions`}
          >
            <button
              type="button"
              onClick={() => {
                setReviewerPanel((current) => (current === "note" ? null : "note"));
                setProjectNote("");
                setExpandedDetail(null);
              }}
              aria-expanded={reviewerPanel === "note"}
              className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium text-zinc-500 transition-colors hover:bg-white/[0.05] hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
            >
              <MessageSquareText className="size-3.5" aria-hidden />
              Note
            </button>
            {entry.status === "BLOCKED" ? (
              <button
                type="button"
                onClick={() => {
                  setReviewerPanel(null);
                  setExpandedDetail((current) => (current === "blocker" ? null : "blocker"));
                }}
                aria-expanded={expandedDetail === "blocker"}
                aria-controls={`entry-detail-${entry.id}`}
                disabled={!entry.blocker}
                className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium text-zinc-500 transition-colors hover:bg-white/[0.05] hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:cursor-default disabled:opacity-50"
              >
                <AlertTriangle className="size-3.5" aria-hidden />
                Blocker
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setReviewerPanel(null);
                  setExpandedDetail((current) => (current === "idea" ? null : "idea"));
                }}
                aria-expanded={expandedDetail === "idea"}
                aria-controls={`entry-detail-${entry.id}`}
                disabled={!entry.idea}
                className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium text-zinc-500 transition-colors hover:bg-white/[0.05] hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:cursor-default disabled:opacity-50"
              >
                <Lightbulb className="size-3.5" aria-hidden />
                Idea
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setReviewerPanel((current) => (current === "meeting" ? null : "meeting"));
                setRequestDate(addDays(reviewerToday, 1));
                setExpandedDetail(null);
              }}
              aria-expanded={reviewerPanel === "meeting"}
              className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium text-zinc-500 transition-colors hover:bg-white/[0.05] hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
            >
              <CalendarClock className="size-3.5" aria-hidden />
              Request Meeting
            </button>
          </div>

          {reviewerPanel === "note" ? (
            <form
              id={`${reviewerPanelId}-note`}
              onSubmit={handleProjectNoteSubmit}
              className="mt-2 flex flex-wrap items-end gap-2"
            >
              <div className="min-w-[min(100%,16rem)] flex-1">
                <label htmlFor={`${reviewerPanelId}-note-input`} className={labelClass}>
                  Note about {entry.project}
                </label>
                <Input
                  id={`${reviewerPanelId}-note-input`}
                  value={projectNote}
                  onChange={(event) => setProjectNote(event.target.value)}
                  maxLength={300}
                  required
                  autoFocus
                  placeholder="Ask a question or leave feedback"
                  className="bg-canvas/80"
                />
              </div>
              <button
                type="submit"
                disabled={saving || !projectNote.trim()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-500 px-3 text-xs font-medium text-white transition-colors hover:bg-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:pointer-events-none disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : (
                  <Send className="size-3.5" aria-hidden />
                )}
                Send
              </button>
            </form>
          ) : null}

          {reviewerPanel === "meeting" ? (
            <form
              id={`${reviewerPanelId}-meeting`}
              onSubmit={handleMeetingRequestSubmit}
              className="mt-2 grid grid-cols-1 gap-2 rounded-lg border border-line bg-surface-2/60 p-3 sm:grid-cols-2"
            >
              <div>
                <label htmlFor={`${reviewerPanelId}-date`} className={labelClass}>
                  Date
                </label>
                <Input
                  id={`${reviewerPanelId}-date`}
                  type="date"
                  onClick={(event) => event.currentTarget.showPicker?.()}
                  value={requestDate}
                  onChange={(event) => setRequestDate(event.target.value)}
                  required
                  className="cursor-pointer bg-canvas/80 [color-scheme:dark]"
                />
              </div>
              <div>
                <label htmlFor={`${reviewerPanelId}-time`} className={labelClass}>
                  Time
                </label>
                <Input
                  id={`${reviewerPanelId}-time`}
                  type="time"
                  onClick={(event) => event.currentTarget.showPicker?.()}
                  value={requestTime}
                  onChange={(event) => setRequestTime(event.target.value)}
                  required
                  className="cursor-pointer bg-canvas/80 [color-scheme:dark]"
                />
              </div>
              <div className="sm:col-span-2">
                <MeetingDatePreview
                  slots={meetingSlots}
                  date={requestDate}
                  time={requestTime}
                  excludeCheckInId={reviewerCheckInId}
                />
              </div>
              <div>
                <label htmlFor={`${reviewerPanelId}-type`} className={labelClass}>
                  Meeting type
                </label>
                <Select
                  id={`${reviewerPanelId}-type`}
                  value={requestMeetingType}
                  onChange={(event) => setRequestMeetingType(event.target.value as MeetingType)}
                  className="[&>select]:bg-canvas/80"
                >
                  <option value="ONLINE">Online</option>
                  <option value="IN_PERSON">In-Person</option>
                </Select>
              </div>
              {requestMeetingType === "IN_PERSON" ? (
                <div>
                  <label htmlFor={`${reviewerPanelId}-location`} className={labelClass}>
                    Location
                  </label>
                  <Input
                    id={`${reviewerPanelId}-location`}
                    value={requestLocation}
                    onChange={(event) => setRequestLocation(event.target.value)}
                    maxLength={160}
                    required
                    placeholder="Where should you meet?"
                    className="bg-canvas/80"
                  />
                </div>
              ) : null}
              <div className="sm:col-span-2">
                <label htmlFor={`${reviewerPanelId}-request-note`} className={labelClass}>
                  Short note <span className="normal-case tracking-normal text-zinc-600">(optional)</span>
                </label>
                <Input
                  id={`${reviewerPanelId}-request-note`}
                  value={requestNote}
                  onChange={(event) => setRequestNote(event.target.value)}
                  maxLength={300}
                  placeholder={`What should you cover for ${entry.project}?`}
                  className="bg-canvas/80"
                />
              </div>
              <div className="flex justify-end sm:col-span-2">
                <button
                  type="submit"
                  disabled={saving || Boolean(meetingConflict)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-indigo-500 px-3 text-xs font-medium text-white transition-colors hover:bg-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:pointer-events-none disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <CalendarDays className="size-3.5" aria-hidden />
                  )}
                  Send request
                </button>
              </div>
            </form>
          ) : null}

          {activeDetail ? (
            <div
              id={`entry-detail-${entry.id}`}
              className="mt-2 rounded-md border-l-2 border-indigo-400/60 bg-white/[0.03] px-3 py-2"
            >
              <p className="text-xs leading-relaxed text-zinc-300">
                <span className="mr-1 font-semibold">{activeDetail.label}</span>
                {activeDetail.text}
              </p>
            </div>
          ) : null}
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
              <label htmlFor={`inline-summary-${entry.id}`} className={labelClass}>
                Summary <span className="normal-case tracking-normal text-zinc-600">(optional)</span>
              </label>
              <Input
                id={`inline-summary-${entry.id}`}
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
                placeholder="What moved today?"
                maxLength={300}
                className="bg-canvas/80"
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
              className="inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium text-zinc-400 transition-colors duration-150 hover:bg-white/5 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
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
