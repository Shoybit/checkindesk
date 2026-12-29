import { formatTime, isoToDhakaDate, isoToDhakaTime, toDhakaInstant } from "./date";
import type { CheckIn, Meeting, MeetingStatus, MeetingType, NoteItem } from "./types";

export interface MeetingSlot {
  checkInId: string;
  date: string;
  time: string;
  durationMin: number;
  agenda: string;
  label: string;
  status: MeetingStatus;
  meetingType: MeetingType;
  location?: string;
}

/** Legacy meetings predate `meetingType` and default to an online meeting. */
export function meetingTypeOf(meeting: Pick<Meeting, "meetingType"> | null | undefined): MeetingType {
  return meeting?.meetingType === "IN_PERSON" ? "IN_PERSON" : "ONLINE";
}

export interface TimeSlot {
  date: string;
  time: string;
  durationMin: number;
}

export function meetingStart(meeting: Pick<Meeting, "date" | "time">): Date {
  return toDhakaInstant(meeting.date, meeting.time);
}

export function meetingEnd(meeting: Pick<Meeting, "date" | "time" | "durationMin">): Date {
  return new Date(meetingStart(meeting).getTime() + meeting.durationMin * 60_000);
}

export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function meetingsOverlap(a: TimeSlot, b: TimeSlot): boolean {
  if (a.date !== b.date) return false;
  const aStart = timeToMinutes(a.time);
  const aEnd = aStart + a.durationMin;
  const bStart = timeToMinutes(b.time);
  const bEnd = bStart + b.durationMin;
  return aStart < bEnd && bStart < aEnd;
}

export function slotLabel(agenda: string): string {
  const text = agenda.trim().replace(/\s+/g, " ");
  if (!text) return "Untitled meeting";
  return text.length > 44 ? `${text.slice(0, 44).trimEnd()}…` : text;
}

export function slotRangeLabel(slot: Pick<TimeSlot, "time" | "durationMin">): string {
  const start = timeToMinutes(slot.time);
  const end = Math.min(start + slot.durationMin, 24 * 60 - 1);
  const endTime = `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
  return `${formatTime(slot.time)} – ${formatTime(endTime)}`;
}

/** Every meeting attached to a check-in, flattened for conflict checks. */
export function collectMeetings(checkIns: Array<CheckIn | null | undefined>): MeetingSlot[] {
  const slots: MeetingSlot[] = [];
  for (const checkIn of checkIns.filter((item): item is CheckIn => item != null)) {
    if (!checkIn?.meeting?.status) continue;
    const meetingType = meetingTypeOf(checkIn.meeting);
    const location = meetingType === "IN_PERSON" ? checkIn.meeting.location?.trim() : undefined;
    slots.push({
      checkInId: checkIn.id,
      date: checkIn.meeting.date,
      time: checkIn.meeting.time,
      durationMin: checkIn.meeting.durationMin,
      agenda: checkIn.meeting.agenda,
      label: slotLabel(checkIn.meeting.agenda),
      status: checkIn.meeting.status,
      meetingType,
      ...(location ? { location } : {}),
    });
  }
  return slots;
}

export function findOverlap(slot: TimeSlot, slots: MeetingSlot[], excludeCheckInId?: string): MeetingSlot | undefined {
  return slots.find(
    (other) => other.checkInId !== excludeCheckInId && other.status !== "CANCELLED" && meetingsOverlap(slot, other),
  );
}

export function findExactTimeConflict(
  slots: MeetingSlot[],
  date: string,
  time: string,
  excludeCheckInId?: string,
): MeetingSlot | undefined {
  return slots.find(
    (slot) =>
      slot.checkInId !== excludeCheckInId &&
      slot.status !== "CANCELLED" &&
      slot.date === date &&
      slot.time === time,
  );
}

export interface DateConflict {
  a: MeetingSlot;
  b: MeetingSlot;
}

export function findDateConflicts(slots: MeetingSlot[], date: string): DateConflict[] {
  const onDate = slots.filter((slot) => slot?.status && slot.date === date && slot.status !== "CANCELLED");
  const conflicts: DateConflict[] = [];
  for (let i = 0; i < onDate.length; i += 1) {
    for (let j = i + 1; j < onDate.length; j += 1) {
      if (meetingsOverlap(onDate[i], onDate[j])) conflicts.push({ a: onDate[i], b: onDate[j] });
    }
  }
  return conflicts;
}

export interface NextMeetingInfo {
  checkIn: CheckIn;
  meeting: Meeting;
  phase: "live" | "upcoming";
}

/** The live meeting if one is running right now, otherwise the soonest upcoming one. */
export function getNextMeeting(checkIns: Array<CheckIn | null | undefined>, now: Date): NextMeetingInfo | null {
  const entries = checkIns
    .filter((checkIn): checkIn is CheckIn & { meeting: Meeting } =>
      checkIn != null && checkIn.meeting?.status != null && checkIn.meeting.status !== "CANCELLED",
    )
    .map((checkIn) => ({
      checkIn,
      meeting: checkIn.meeting,
      start: meetingStart(checkIn.meeting).getTime(),
      end: meetingEnd(checkIn.meeting).getTime(),
    }));

  const nowMs = now.getTime();

  const live = entries
    .filter((entry) => entry.start <= nowMs && nowMs < entry.end)
    .sort((a, b) => a.start - b.start);
  if (live.length > 0) {
    return { checkIn: live[0].checkIn, meeting: live[0].meeting, phase: "live" };
  }

  const upcoming = entries.filter((entry) => entry.start > nowMs).sort((a, b) => a.start - b.start);
  if (upcoming.length > 0) {
    return { checkIn: upcoming[0].checkIn, meeting: upcoming[0].meeting, phase: "upcoming" };
  }

  return null;
}

export function getMeetingsOnDate(checkIns: CheckIn[], date: string, excludeCheckInId?: string): MeetingSlot[] {
  return collectMeetings(checkIns).filter(
    (slot) => slot.date === date && slot.checkInId !== excludeCheckInId,
  );
}

export interface MeetingLogEntry {
  id: string;
  checkInId: string;
  agenda: string;
  entryId?: string;
  projectName?: string;
  /** Dhaka calendar date YYYY-MM-DD. */
  date: string;
  /** Dhaka 24h time HH:mm. */
  time: string;
  durationMin: number;
  meetingType: MeetingType;
  url?: string;
  location?: string;
  status: MeetingStatus;
  note?: string;
  by?: string;
  /** ISO timestamp of the record/change. */
  timestamp: string;
  isHistory: boolean;
  isRequest: boolean;
  notes: NoteItem[];
}

/**
 * Full meeting log: the single active meeting plus every prior date preserved
 * in `history[]` and any pending reschedule request. Used only by the Meetings
 * tab; calendar dots and conflict checks use active meetings via collectMeetings.
 */
export function collectMeetingLog(checkIns: Array<CheckIn | null | undefined>): MeetingLogEntry[] {
  const log: MeetingLogEntry[] = [];
  for (const checkIn of checkIns.filter((item): item is CheckIn => item != null)) {
    const meeting = checkIn?.meeting;
    if (!meeting?.status) continue;
    const notes = checkIn.notes ?? [];
    const shared = {
      checkInId: checkIn.id,
      agenda: meeting.agenda,
      ...(meeting.entryId ? { entryId: meeting.entryId } : {}),
      ...(meeting.projectName ? { projectName: meeting.projectName } : {}),
      durationMin: meeting.durationMin,
      meetingType: meetingTypeOf(meeting),
      ...(meetingTypeOf(meeting) === "ONLINE" && meeting.url ? { url: meeting.url } : {}),
      ...(meetingTypeOf(meeting) === "IN_PERSON" && meeting.location ? { location: meeting.location } : {}),
      notes,
    };

    log.push({
      ...shared,
      id: `active-${checkIn.id}`,
      date: meeting.date,
      time: meeting.time,
      status: meeting.status,
      timestamp: toDhakaInstant(meeting.date, meeting.time).toISOString(),
      isHistory: false,
      isRequest: false,
    });

    for (const item of meeting.history ?? []) {
      log.push({
        ...shared,
        id: `history-${item.id}`,
        date: isoToDhakaDate(item.previousAt),
        time: isoToDhakaTime(item.previousAt),
        status: item.status,
        note: item.note,
        by: item.by,
        timestamp: item.timestamp,
        isHistory: true,
        isRequest: false,
      });
    }

    const request = meeting.rescheduleRequest;
    if (request && (request.status === "PENDING_ADMIN_APPROVAL" || request.status === "PENDING_REVIEWER_APPROVAL")) {
      const requestMeetingType = request.meetingType ?? shared.meetingType;
      const requestLocation =
        requestMeetingType === "IN_PERSON" ? request.location ?? meeting.location : undefined;
      log.push({
        ...shared,
        id: `request-${checkIn.id}`,
        date: isoToDhakaDate(request.requestedAt),
        time: isoToDhakaTime(request.requestedAt),
        status: request.status,
        note: request.note,
        meetingType: requestMeetingType,
        ...(requestLocation ? { location: requestLocation } : {}),
        ...((request.entryId ?? meeting.entryId) ? { entryId: request.entryId ?? meeting.entryId } : {}),
        ...((request.projectName ?? meeting.projectName)
          ? { projectName: request.projectName ?? meeting.projectName }
          : {}),
        by: request.requestedBy,
        timestamp: request.createdAt,
        isHistory: false,
        isRequest: true,
      });
    }
  }
  return log.sort((a, b) => {
    const startA = toDhakaInstant(a.date, a.time).getTime();
    const startB = toDhakaInstant(b.date, b.time).getTime();
    if (startA !== startB) return startB - startA;
    return b.timestamp.localeCompare(a.timestamp);
  });
}
