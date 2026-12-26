import { meetingEnd } from "./meetings";
import type { CheckIn, EntryStatus, Meeting, MeetingStatus, ReviewDecision, SubscriberRole, ViewMode } from "./types";

export interface EntryStatusMeta {
  label: string;
  pill: string;
  dot: string;
  /** Tailwind gradient stops for the 4px progress bar. */
  bar: string;
}

export const ENTRY_STATUS_ORDER: EntryStatus[] = ["PENDING", "APPROVED", "RESCHEDULED", "BLOCKED", "CANCELLED"];

export const ENTRY_STATUS_META: Record<EntryStatus, EntryStatusMeta> = {
  PENDING: {
    label: "In Progress",
    pill: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
    bar: "from-indigo-500 via-indigo-400 to-violet-400",
  },
  APPROVED: {
    label: "Done",
    pill: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
    bar: "from-emerald-500 via-emerald-400 to-teal-300",
  },
  RESCHEDULED: {
    label: "Rescheduled",
    pill: "border-sky-500/25 bg-sky-500/10 text-sky-300",
    dot: "bg-sky-400",
    bar: "from-sky-500 via-sky-400 to-indigo-400",
  },
  BLOCKED: {
    label: "Blocked",
    pill: "border-rose-500/25 bg-rose-500/10 text-rose-300",
    dot: "bg-rose-400",
    bar: "from-rose-500 via-rose-400 to-orange-400",
  },
  CANCELLED: {
    label: "Cancelled",
    pill: "border-rose-500/20 bg-rose-500/[0.07] text-rose-300/90",
    dot: "bg-rose-400/80",
    bar: "from-rose-500/70 to-zinc-500",
  },
};

export interface MeetingStatusMeta {
  label: string;
  pill: string;
  dot: string;
  /** Solid dot for the mini calendar. */
  calendarDot: string;
}

export const MEETING_STATUS_META: Record<MeetingStatus, MeetingStatusMeta> = {
  PENDING: {
    label: "Pending approval",
    pill: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
    calendarDot: "bg-amber-400",
  },
  PENDING_ADMIN_APPROVAL: {
    label: "Change requested",
    pill: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
    calendarDot: "bg-amber-400",
  },
  PENDING_REVIEWER_APPROVAL: {
    label: "Awaiting reviewer approval",
    pill: "border-sky-500/25 bg-sky-500/10 text-sky-300",
    dot: "bg-sky-400",
    calendarDot: "bg-sky-400",
  },
  APPROVED: {
    label: "Approved",
    pill: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
    calendarDot: "bg-emerald-400",
  },
  RESCHEDULED: {
    label: "Rescheduled / Changed",
    pill: "border-sky-500/25 bg-sky-500/10 text-sky-300",
    dot: "bg-sky-400",
    calendarDot: "bg-sky-400",
  },
  CANCELLED: {
    label: "Cancelled",
    pill: "border-rose-500/25 bg-rose-500/10 text-rose-300",
    dot: "bg-rose-400",
    calendarDot: "bg-rose-400",
  },
};

/** Status shown for a meeting slot, including past approved meetings ("Held / Completed"). */
export function meetingStatusLabel(meeting: Pick<Meeting, "status" | "date" | "time" | "durationMin">, now: Date): string {
  if (meeting.status === "APPROVED" && meetingEnd(meeting).getTime() <= now.getTime()) {
    return "Held / Completed";
  }
  return MEETING_STATUS_META[meeting.status].label;
}

/**
 * Pill classes for a meeting log row. Held / Completed meetings stay emerald;
 * cancelled is rose; changed/rescheduled is sky; pending variants are amber/sky.
 */
export function meetingLogPill(
  meeting: Pick<Meeting, "status" | "date" | "time" | "durationMin">,
  now: Date,
): MeetingStatusMeta["pill"] {
  if (meeting.status === "APPROVED" && meetingEnd(meeting).getTime() <= now.getTime()) {
    return MEETING_STATUS_META.APPROVED.pill;
  }
  return MEETING_STATUS_META[meeting.status].pill;
}

export type DecisionTone = "emerald" | "sky" | "indigo" | "rose";

export interface DecisionMeta {
  label: string;
  tone: DecisionTone;
  /** Response strip classes. */
  strip: string;
  iconWrap: string;
  text: string;
}

export const DECISION_META: Record<ReviewDecision, DecisionMeta> = {
  APPROVED: {
    label: "Approved",
    tone: "emerald",
    strip: "border-emerald-500/20 bg-emerald-500/[0.06]",
    iconWrap: "border-emerald-500/25 bg-emerald-500/15 text-emerald-300",
    text: "text-emerald-300",
  },
  RESCHEDULED: {
    label: "New time suggested",
    tone: "sky",
    strip: "border-sky-500/20 bg-sky-500/[0.06]",
    iconWrap: "border-sky-500/25 bg-sky-500/15 text-sky-300",
    text: "text-sky-300",
  },
  NOTE: {
    label: "Note",
    tone: "indigo",
    strip: "border-indigo-500/20 bg-indigo-500/[0.06]",
    iconWrap: "border-indigo-500/25 bg-indigo-500/15 text-indigo-300",
    text: "text-indigo-300",
  },
  CANCELLED: {
    label: "Cancelled",
    tone: "rose",
    strip: "border-rose-500/20 bg-rose-500/[0.06]",
    iconWrap: "border-rose-500/25 bg-rose-500/15 text-rose-300",
    text: "text-rose-300",
  },
};

export const SUBSCRIBER_ROLES: SubscriberRole[] = ["Boss", "Team Lead", "Client", "Stakeholder"];

export const DURATION_OPTIONS = [15, 30, 45, 60, 90, 120] as const;

export type SummaryTone = "emerald" | "amber" | "sky" | "rose";

export interface StatusSummary {
  label: string;
  tone: SummaryTone;
  pill: string;
}

export const SUMMARY_PILL: Record<SummaryTone, string> = {
  emerald: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
  amber: "border-amber-500/25 bg-amber-500/10 text-amber-300",
  sky: "border-sky-500/25 bg-sky-500/10 text-sky-300",
  rose: "border-rose-500/25 bg-rose-500/10 text-rose-300",
};

/** One plain-language line describing what a check-in / meeting means right now. */
export function statusSummary(checkIn: CheckIn, mode: ViewMode, now: Date): StatusSummary {
  const meeting = checkIn.meeting;
  const request = meeting?.rescheduleRequest;
  const tone = (value: SummaryTone, label: string): StatusSummary => ({
    tone: value,
    label,
    pill: SUMMARY_PILL[value],
  });

  if (meeting?.status === "CANCELLED") return tone("rose", "Meeting cancelled");

  if (request?.status === "PENDING_ADMIN_APPROVAL") {
    return mode === "owner"
      ? tone("amber", "New time requested — needs your approval")
      : tone("amber", "New time requested — waiting for admin approval");
  }
  if (request?.status === "PENDING_REVIEWER_APPROVAL") {
    return mode === "owner"
      ? tone("sky", "Counter-proposal sent — waiting for reviewer approval")
      : tone("sky", "Admin proposed a new time — needs your approval");
  }
  if (request?.status === "REJECTED") return tone("rose", "Suggested time declined — meeting cancelled");

  if (meeting?.status === "APPROVED") {
    return meetingEnd(meeting).getTime() <= now.getTime()
      ? tone("emerald", "Meeting confirmed & completed")
      : tone("emerald", "Meeting confirmed");
  }
  if (meeting?.status === "RESCHEDULED") return tone("sky", "Meeting time updated");

  if (!checkIn.response) return tone("amber", "Waiting for reviewer approval");
  if (checkIn.response.decision === "NOTE") return tone("amber", "Note sent — waiting for reviewer approval");
  if (checkIn.response.decision === "CANCELLED") return tone("rose", "Meeting cancelled");
  if (checkIn.response.decision === "APPROVED") return tone("emerald", "Check-in approved");
  return tone("amber", "Waiting for reviewer approval");
}
