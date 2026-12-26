import { meetingEnd, meetingStart, meetingTypeOf } from "./meetings";
import type { CheckIn, Meeting } from "./types";

function icsDateTime(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

/**
 * RFC 5545 line folding: physical lines are limited to 75 octets excluding
 * CRLF, counted in UTF-8 bytes so multi-byte characters never overflow, and
 * folded by code point so surrogate pairs are never split.
 */
function foldLine(line: string): string {
  const octets = (value: string): number => {
    let total = 0;
    for (const char of value) {
      const codePoint = char.codePointAt(0) ?? 0;
      total += codePoint <= 0x7f ? 1 : codePoint <= 0x7ff ? 2 : codePoint <= 0xffff ? 3 : 4;
    }
    return total;
  };

  if (octets(line) <= 75) return line;

  const chunks: string[] = [];
  let current = "";
  let currentOctets = 0;
  let limit = 75;
  for (const char of line) {
    const size = octets(char);
    if (currentOctets + size > limit) {
      chunks.push(current);
      current = "";
      currentOctets = 0;
      limit = 74; // Continuation lines carry a leading space, keeping each at 75 octets.
    }
    current += char;
    currentOctets += size;
  }
  if (current.length > 0) chunks.push(current);
  return chunks.join("\r\n ");
}

/** Builds a single-event VCALENDAR invite for the next meeting. */
export function buildMeetingIcs(checkIn: CheckIn, meeting: Meeting, now: Date = new Date()): string {
  const start = meetingStart(meeting);
  const end = meetingEnd(meeting);
  const projects = checkIn.entries.map((entry) => entry.project.trim()).filter(Boolean);
  const isInPerson = meetingTypeOf(meeting) === "IN_PERSON";
  const venue = meeting.location?.trim() ?? "";
  const meetUrl = !isInPerson && meeting.url ? meeting.url.replace(/[\r\n]/g, "").trim() : "";
  const locationText = isInPerson ? venue || "In person" : meetUrl || "Online";
  const title =
    projects.length > 0
      ? `Project review — ${projects.slice(0, 2).join(" & ")}${projects.length > 2 ? ` +${projects.length - 2} more` : ""}`
      : "Project check-in review";
  const descriptionParts = [
    meeting.agenda.trim() || "Check-in review meeting.",
    "",
    "Scheduled via CheckInDesk (Asia/Dhaka).",
  ];
  if (isInPerson) {
    descriptionParts.push(venue ? `Location: ${venue}` : "In-person meeting.");
  } else if (meetUrl) {
    descriptionParts.push(`Join: ${meetUrl}`);
  }

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CheckInDesk//Daily Check-in//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:checkindesk-${checkIn.id}-${meeting.date.replace(/-/g, "")}-${meeting.time.replace(":", "")}@checkindesk`,
    `DTSTAMP:${icsDateTime(now)}`,
    `DTSTART:${icsDateTime(start)}`,
    `DTEND:${icsDateTime(end)}`,
    `SUMMARY:${escapeIcsText(title)}`,
    `DESCRIPTION:${escapeIcsText(descriptionParts.join("\n"))}`,
    ...(meetUrl ? [`URL:${meetUrl}`] : []),
    `LOCATION:${escapeIcsText(locationText)}`,
    "STATUS:CONFIRMED",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:CheckInDesk meeting reminder",
    "TRIGGER:-PT10M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

/** Triggers a browser download of the .ics invite. */
export function downloadMeetingIcs(checkIn: CheckIn, meeting: Meeting, now: Date = new Date()): void {
  const ics = buildMeetingIcs(checkIn, meeting, now);
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `checkindesk-meeting-${meeting.date}.ics`;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
