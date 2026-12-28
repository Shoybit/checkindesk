interface GoogleCalendarMeeting {
  date: string;
  time: string;
  durationMin?: number;
  agenda?: string;
  url?: string;
  location?: string;
}

function googleDateTime(date: string, time: string): { value: Date; formatted: string } {
  const [year, month, day] = date.split("-").map(Number);
  const [hours, minutes] = time.split(":").map(Number);
  const value = new Date(Date.UTC(year, month - 1, day, hours, minutes));
  const pad = (part: number) => String(part).padStart(2, "0");
  const formatted = [
    String(value.getUTCFullYear()).padStart(4, "0"),
    pad(value.getUTCMonth() + 1),
    pad(value.getUTCDate()),
  ].join("") + `T${pad(value.getUTCHours())}${pad(value.getUTCMinutes())}00`;

  return { value, formatted };
}

export function buildGoogleCalendarUrl(meeting: GoogleCalendarMeeting): string {
  const start = googleDateTime(meeting.date, meeting.time);
  const durationMin =
    Number.isFinite(meeting.durationMin) && meeting.durationMin && meeting.durationMin > 0
      ? meeting.durationMin
      : 30;
  const end = new Date(start.value.getTime() + durationMin * 60_000);
  const pad = (part: number) => String(part).padStart(2, "0");
  const endDate = [
    String(end.getUTCFullYear()).padStart(4, "0"),
    pad(end.getUTCMonth() + 1),
    pad(end.getUTCDate()),
  ].join("") + `T${pad(end.getUTCHours())}${pad(end.getUTCMinutes())}00`;
  const meetingUrl = meeting.url?.trim() ?? "";
  const location = meetingUrl || meeting.location?.trim() || "";
  const details = [
    "Scheduled via CheckInDesk (Asia/Dhaka).",
    meetingUrl ? `Join online: ${meetingUrl}` : "",
    !meetingUrl && meeting.location?.trim() ? `Location: ${meeting.location.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `CheckInDesk Meeting: ${meeting.agenda?.trim() || "Project Sync"}`,
    dates: `${start.formatted}/${endDate}`,
    ctz: "Asia/Dhaka",
    details,
    location,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
