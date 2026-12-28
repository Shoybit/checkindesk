import { isTimeStr, normalizeDateKey } from "./date";
import { ENTRY_STATUS_ORDER } from "./status";
import { ENTRY_REACTION_OPTIONS } from "./types";
import type {
  AdminRescheduleRequest,
  CheckInEntryInput,
  EntryStatus,
  FocusCategory,
  EntryReactionKey,
  MeetingInput,
  MeetingType,
  ReviewDecision,
  ReviewRespondRequest,
  SaveCheckInRequest,
  SubscriberRole,
} from "./types";
import { clampProgress, normalizeUrl } from "./utils";
import { SUBSCRIBER_ROLES } from "./status";

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function optionalText(value: unknown): string | undefined {
  const text = typeof value === "string" ? value.trim() : "";
  return text.length > 0 ? text : undefined;
}

export const MAX_ENTRIES = 8;
const FOCUS_CATEGORIES: FocusCategory[] = ["RESEARCH", "DOCS", "LEARNING", "CODING", "REVIEW"];

export function parseFocusTodoRequest(input: unknown): ParseResult<{ text: string; category: FocusCategory }> {
  if (!isRecord(input)) return { ok: false, error: "Invalid request body." };
  const text = cleanText(input.text, 200);
  if (!text) return { ok: false, error: "Enter a focus task." };
  const category = input.category as FocusCategory;
  if (!FOCUS_CATEGORIES.includes(category)) return { ok: false, error: "Pick a valid focus category." };
  return { ok: true, value: { text, category } };
}

export function parseOwnerNoteRequest(
  input: unknown,
): ParseResult<{ text: string; entryId?: string; projectName?: string }> {
  if (!isRecord(input)) return { ok: false, error: "Invalid request body." };
  const text = cleanText(input.text, 300);
  if (!text) return { ok: false, error: "Write a reply before sending." };
  const entryId = optionalText(input.entryId)?.slice(0, 120);
  const projectName = optionalText(input.projectName)?.slice(0, 80);
  return { ok: true, value: { text, ...(entryId ? { entryId } : {}), ...(projectName ? { projectName } : {}) } };
}

export function parseEntryReactionRequest(
  input: unknown,
): ParseResult<{ checkInId: string; entryId: string; key: EntryReactionKey; label: string }> {
  if (!isRecord(input)) return { ok: false, error: "Invalid request body." };
  const checkInId = typeof input.checkInId === "string" ? input.checkInId.trim() : "";
  const entryId = typeof input.entryId === "string" ? input.entryId.trim() : "";
  const key = typeof input.key === "string" ? input.key : "";
  if (!checkInId || !entryId) return { ok: false, error: "Missing check-in or project reference." };
  const option = ENTRY_REACTION_OPTIONS.find((item) => item.key === key);
  if (!option) return { ok: false, error: "Pick a valid project reaction." };
  return { ok: true, value: { checkInId, entryId, key: option.key, label: option.label } };
}

export function parseSaveCheckInRequest(input: unknown): ParseResult<SaveCheckInRequest> {
  if (!isRecord(input)) return { ok: false, error: "Invalid request body." };

  const id = typeof input.id === "string" && input.id.trim() ? input.id.trim() : undefined;
  const date = normalizeDateKey(input.date);
  if (!date) return { ok: false, error: "A valid check-in date is required." };

  if (!Array.isArray(input.entries) || input.entries.length === 0) {
    return { ok: false, error: "Add at least one project to your check-in." };
  }
  if (input.entries.length > MAX_ENTRIES) {
    return { ok: false, error: `A check-in can hold up to ${MAX_ENTRIES} projects.` };
  }

  const entries: CheckInEntryInput[] = [];
  for (let index = 0; index < input.entries.length; index += 1) {
    const raw = input.entries[index];
    const position = index + 1;
    if (!isRecord(raw)) return { ok: false, error: `Project row ${position} is malformed.` };

    const project = cleanText(raw.project, 80);
    if (!project) return { ok: false, error: `Project name is required in row ${position}.` };

    const summary = cleanText(raw.summary, 300);

    const status = raw.status as EntryStatus;
    if (!ENTRY_STATUS_ORDER.includes(status)) {
      return { ok: false, error: `Pick a valid status for "${project}".` };
    }

    const rawProgress = typeof raw.progress === "number" ? raw.progress : Number(raw.progress);
    if (!Number.isFinite(rawProgress)) {
      return { ok: false, error: `Progress for "${project}" must be a number between 0 and 100.` };
    }

    let link: string | undefined;
    const rawLink = optionalText(raw.link);
    if (rawLink) {
      const normalized = normalizeUrl(rawLink);
      if (!normalized) return { ok: false, error: `The link for "${project}" must be a valid http(s) URL.` };
      link = normalized.slice(0, 500);
    }

    const blocker = optionalText(raw.blocker)?.slice(0, 300);
    const idea = optionalText(raw.idea)?.slice(0, 300);
    const note = optionalText(raw.note)?.slice(0, 300);
    const entryId = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : undefined;

    entries.push({
      ...(entryId ? { id: entryId } : {}),
      project,
      summary,
      status,
      progress: clampProgress(rawProgress),
      ...(link ? { link } : {}),
      ...(blocker ? { blocker } : {}),
      ...(idea ? { idea } : {}),
      ...(note ? { note } : {}),
    });
  }

  let meeting: MeetingInput | null = null;
  if (input.meeting !== null && input.meeting !== undefined) {
    if (!isRecord(input.meeting)) return { ok: false, error: "Meeting details are malformed." };
    const meetingDate = normalizeDateKey(input.meeting.date);
    const meetingTime = typeof input.meeting.time === "string" ? input.meeting.time.trim() : "";
    if (!meetingDate) return { ok: false, error: "Meeting date is required." };
    if (!isTimeStr(meetingTime)) return { ok: false, error: "Meeting start time is required." };
    const duration = Number(input.meeting.durationMin);
    if (!Number.isFinite(duration) || duration < 5 || duration > 240) {
      return { ok: false, error: "Meeting duration must be between 5 and 240 minutes." };
    }
    const agenda = cleanText(input.meeting.agenda, 160);
    if (!agenda) return { ok: false, error: "Add a short agenda for the meeting." };

    // Older clients omit meetingType — treat them as online meetings.
    const rawType = input.meeting.meetingType;
    let meetingType: MeetingType = "ONLINE";
    if (rawType !== undefined && rawType !== null && rawType !== "") {
      if (rawType !== "ONLINE" && rawType !== "IN_PERSON") {
        return { ok: false, error: "Pick a valid meeting type." };
      }
      meetingType = rawType;
    }

    let url: string | undefined;
    let location: string | undefined;
    if (meetingType === "IN_PERSON") {
      location = cleanText(input.meeting.location, 160);
      if (!location) return { ok: false, error: "Add where the in-person meeting is taking place." };
    } else {
      const rawUrl = optionalText(input.meeting.url);
      if (rawUrl) {
        const normalized = normalizeUrl(rawUrl);
        if (!normalized) return { ok: false, error: "Meeting link must be a valid http(s) URL." };
        url = normalized.slice(0, 500);
      }
    }

    meeting = {
      date: meetingDate,
      time: meetingTime,
      durationMin: Math.round(duration),
      agenda,
      meetingType,
      ...(url ? { url } : {}),
      ...(location ? { location } : {}),
    };
  }

  return { ok: true, value: { ...(id ? { id } : {}), date, entries, meeting } };
}

export function parseReviewRespondRequest(input: unknown): ParseResult<ReviewRespondRequest> {
  if (!isRecord(input)) return { ok: false, error: "Invalid request body." };

  const checkInId = typeof input.checkInId === "string" ? input.checkInId.trim() : "";
  if (!checkInId) return { ok: false, error: "Missing check-in reference." };

  const decision = input.decision as ReviewDecision;
  if (decision !== "APPROVED" && decision !== "RESCHEDULED" && decision !== "NOTE" && decision !== "CANCELLED") {
    return { ok: false, error: "Unknown review action." };
  }

  const note = optionalText(input.note)?.slice(0, 300);
  const entryId = optionalText(input.entryId)?.slice(0, 120);
  const projectName = optionalText(input.projectName)?.slice(0, 80);
  const projectContext = {
    ...(entryId ? { entryId } : {}),
    ...(projectName ? { projectName } : {}),
  };

  if (decision === "NOTE" && !note) {
    return { ok: false, error: "Write a short note before sending." };
  }

  if (decision === "RESCHEDULED") {
    const suggestedDate = typeof input.suggestedDate === "string" ? input.suggestedDate.trim() : "";
    const suggestedTime = typeof input.suggestedTime === "string" ? input.suggestedTime.trim() : "";
    if (!normalizeDateKey(suggestedDate) || !isTimeStr(suggestedTime)) {
      return { ok: false, error: "Pick a valid date and time for the new slot." };
    }
    const rawMeetingType = input.meetingType;
    let meetingType: MeetingType | undefined;
    if (rawMeetingType !== undefined && rawMeetingType !== null && rawMeetingType !== "") {
      if (rawMeetingType !== "ONLINE" && rawMeetingType !== "IN_PERSON") {
        return { ok: false, error: "Pick a valid meeting type." };
      }
      meetingType = rawMeetingType;
    }
    const location = optionalText(input.location)?.slice(0, 160);
    if (meetingType === "IN_PERSON" && !location) {
      return { ok: false, error: "Add where the in-person meeting is taking place." };
    }
    return {
      ok: true,
      value: {
        checkInId,
        decision,
        suggestedDate,
        suggestedTime,
        ...(note ? { note } : {}),
        ...projectContext,
        ...(meetingType ? { meetingType } : {}),
        ...(meetingType === "IN_PERSON" && location ? { location } : {}),
      },
    };
  }

  return { ok: true, value: { checkInId, decision, ...(note ? { note } : {}), ...projectContext } };
}

export function parseAdminRescheduleRequest(input: unknown): ParseResult<AdminRescheduleRequest> {
  if (!isRecord(input)) return { ok: false, error: "Invalid request body." };
  const checkInId = typeof input.checkInId === "string" ? input.checkInId.trim() : "";
  if (!checkInId) return { ok: false, error: "Missing check-in reference." };

  const action = input.action as AdminRescheduleRequest["action"];
  if (action !== "APPROVE" && action !== "REJECT" && action !== "COUNTER") {
    return { ok: false, error: "Unknown reschedule action." };
  }

  const note = optionalText(input.note)?.slice(0, 300);
  if (action === "COUNTER") {
    const suggestedDate = typeof input.suggestedDate === "string" ? input.suggestedDate.trim() : "";
    const suggestedTime = typeof input.suggestedTime === "string" ? input.suggestedTime.trim() : "";
    if (!normalizeDateKey(suggestedDate) || !isTimeStr(suggestedTime)) {
      return { ok: false, error: "Pick a valid date and time for your counter-proposal." };
    }
    return { ok: true, value: { checkInId, action, suggestedDate, suggestedTime, ...(note ? { note } : {}) } };
  }

  return { ok: true, value: { checkInId, action, ...(note ? { note } : {}) } };
}

export function parseEntryPatchRequest(input: unknown): ParseResult<{
  checkInId: string;
  entryId: string;
  status: EntryStatus;
  progress: number;
  summary?: string;
  idea?: string;
  note?: string;
}> {
  if (!isRecord(input)) return { ok: false, error: "Invalid request body." };
  const checkInId = typeof input.checkInId === "string" ? input.checkInId.trim() : "";
  const entryId = typeof input.entryId === "string" ? input.entryId.trim() : "";
  if (!checkInId || !entryId) return { ok: false, error: "Missing check-in or project reference." };

  const status = input.status as EntryStatus;
  if (!ENTRY_STATUS_ORDER.includes(status)) return { ok: false, error: "Pick a valid status." };

  const rawProgress = typeof input.progress === "number" ? input.progress : Number(input.progress);
  if (!Number.isFinite(rawProgress)) return { ok: false, error: "Progress must be between 0 and 100." };

  const summary = typeof input.summary === "string" ? input.summary.trim().slice(0, 300) : undefined;
  const idea = optionalText(input.idea)?.slice(0, 300);
  const note = optionalText(input.note)?.slice(0, 300);
  return {
    ok: true,
    value: {
      checkInId,
      entryId,
      status,
      progress: clampProgress(rawProgress),
      ...(summary !== undefined ? { summary } : {}),
      ...(idea ? { idea } : {}),
      ...(note ? { note } : {}),
    },
  };
}

export function parseSubscriberInput(input: unknown): ParseResult<{ name: string; role: SubscriberRole }> {
  if (!isRecord(input)) return { ok: false, error: "Invalid request body." };
  const name = cleanText(input.name, 60);
  if (name.length < 2) return { ok: false, error: "Enter the reviewer's full name." };
  const role = input.role as SubscriberRole;
  if (!SUBSCRIBER_ROLES.includes(role)) return { ok: false, error: "Pick a valid reviewer role." };
  return { ok: true, value: { name, role } };
}
