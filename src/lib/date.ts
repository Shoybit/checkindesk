/**
 * Date/time helpers. Every calendar date and wall-clock time in CheckInDesk is
 * anchored to Asia/Dhaka (UTC+6, no daylight saving) so the workspace reads the
 * same regardless of where the browser or server is running.
 */

export const TZ = "Asia/Dhaka";
export const TZ_OFFSET = "+06:00";
export const DAY_MS = 86_400_000;

export interface DhakaParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const partsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toDate(input: Date | string | number): Date {
  return input instanceof Date ? input : new Date(input);
}

export function dhakaParts(input: Date | string | number = new Date()): DhakaParts {
  const map: Record<string, string> = {};
  for (const part of partsFormatter.formatToParts(toDate(input))) {
    if (part.type !== "literal") map[part.type] = part.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

export function partsToDateStr(parts: Pick<DhakaParts, "year" | "month" | "day">): string {
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

/** Today's calendar date in Dhaka, formatted YYYY-MM-DD. */
export function todayDhaka(now: Date = new Date()): string {
  return partsToDateStr(dhakaParts(now));
}

/** Current wall-clock time in Dhaka, formatted HH:mm. */
export function timeDhaka(now: Date = new Date()): string {
  const p = dhakaParts(now);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

export function isDateStr(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(dateStrToUtcDate(value).getTime());
}

/**
 * Canonical Dhaka calendar day key (YYYY-MM-DD, also a UTC midnight day key).
 * Accepts either a YYYY-MM-DD string or an ISO instant (converted to Asia/Dhaka).
 * Returns null for malformed values.
 */
export function normalizeDateKey(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (isDateStr(trimmed)) return formatUtcDate(dateStrToUtcDate(trimmed));
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) return todayDhaka(parsed);
  }
  return null;
}

export function isTimeStr(value: unknown): value is string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** Date-only math happens at UTC noon so local timezones never shift the day. */
function dateStrToUtcMidnight(dateStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function dateStrToUtcDate(dateStr: string): Date {
  return dateStrToUtcMidnight(dateStr);
}

export function formatUtcDate(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function addDays(dateStr: string, days: number): string {
  const date = dateStrToUtcMidnight(dateStr);
  date.setUTCDate(date.getUTCDate() + days);
  return formatUtcDate(date);
}

/** Whole days between two calendar dates (a - b). */
export function diffDays(a: string, b: string): number {
  return Math.round((dateStrToUtcMidnight(a).getTime() - dateStrToUtcMidnight(b).getTime()) / DAY_MS);
}

/** Converts a Dhaka date + time into an absolute Date. */
export function toDhakaInstant(dateStr: string, timeStr: string): Date {
  return new Date(`${dateStr}T${timeStr}:00${TZ_OFFSET}`);
}

export function isoToDhakaDate(iso: string): string {
  return todayDhaka(new Date(iso));
}

export function isoToDhakaTime(iso: string): string {
  return timeDhaka(new Date(iso));
}

export function shiftIso(iso: string, days: number): string {
  return new Date(new Date(iso).getTime() + days * DAY_MS).toISOString();
}

/* -------------------------------------------------------------------------- */
/* Display formatting                                                         */
/* -------------------------------------------------------------------------- */

const DATE_ONLY: Intl.DateTimeFormatOptions = { timeZone: "UTC" };

const weekdayLongFmt = new Intl.DateTimeFormat("en-US", { ...DATE_ONLY, weekday: "long" });
const weekdayShortFmt = new Intl.DateTimeFormat("en-US", { ...DATE_ONLY, weekday: "short" });
const monthLongFmt = new Intl.DateTimeFormat("en-US", { ...DATE_ONLY, month: "long" });
const monthShortFmt = new Intl.DateTimeFormat("en-US", { ...DATE_ONLY, month: "short" });
const dayNumFmt = new Intl.DateTimeFormat("en-US", { ...DATE_ONLY, day: "numeric" });
const monthDayFmt = new Intl.DateTimeFormat("en-US", { ...DATE_ONLY, month: "short", day: "numeric" });
const weekdayMonthDayFmt = new Intl.DateTimeFormat("en-US", { ...DATE_ONLY, weekday: "short", month: "short", day: "numeric" });
const longDateFmt = new Intl.DateTimeFormat("en-US", { ...DATE_ONLY, weekday: "long", month: "long", day: "numeric" });
const fullDateFmt = new Intl.DateTimeFormat("en-US", { ...DATE_ONLY, weekday: "short", month: "short", day: "numeric", year: "numeric" });

export function weekdayLong(dateStr: string): string {
  return weekdayLongFmt.format(dateStrToUtcMidnight(dateStr));
}

export function weekdayShort(dateStr: string): string {
  return weekdayShortFmt.format(dateStrToUtcMidnight(dateStr));
}

export function monthLong(dateStr: string): string {
  return monthLongFmt.format(dateStrToUtcMidnight(dateStr));
}

export function monthShort(dateStr: string): string {
  return monthShortFmt.format(dateStrToUtcMidnight(dateStr));
}

export function dayOfMonth(dateStr: string): number {
  return Number(dayNumFmt.format(dateStrToUtcMidnight(dateStr)));
}

/** "Dec 23" */
export function formatDateShort(dateStr: string): string {
  return monthDayFmt.format(dateStrToUtcMidnight(dateStr));
}

/** "Wed, Dec 23" */
export function formatDateMedium(dateStr: string): string {
  return weekdayMonthDayFmt.format(dateStrToUtcMidnight(dateStr));
}

/** "Wednesday, December 23" */
export function formatDateLong(dateStr: string): string {
  return longDateFmt.format(dateStrToUtcMidnight(dateStr));
}

/** "Wed, Dec 23, 2026" */
export function formatDateFull(dateStr: string): string {
  return fullDateFmt.format(dateStrToUtcMidnight(dateStr));
}

/** "18:00" -> "6:00 PM" */
export function formatTime(timeStr: string): string {
  const [hour, minute] = timeStr.split(":").map(Number);
  const period = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${pad(minute)} ${period}`;
}

/** "18:00" + 30 -> "6:30 PM" */
export function formatEndTime(timeStr: string, durationMin: number): string {
  const [hour, minute] = timeStr.split(":").map(Number);
  const total = (hour * 60 + minute + durationMin) % (24 * 60);
  return formatTime(`${pad(Math.floor(total / 60))}:${pad(total % 60)}`);
}

export function addMinutesToTime(timeStr: string, minutes: number): string {
  const [hour, minute] = timeStr.split(":").map(Number);
  const total = ((hour * 60 + minute + minutes) % (24 * 60) + 24 * 60) % (24 * 60);
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

/** 30 -> "30 min", 60 -> "1 hr", 90 -> "1 hr 30 min" */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins} min`;
  const hourLabel = `${hours} hr${hours > 1 ? "s" : ""}`;
  return mins === 0 ? hourLabel : `${hourLabel} ${mins} min`;
}

/** Short relative label for timestamps: "just now", "12m ago", "3h ago", "yesterday", "Dec 18". */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const diff = now.getTime() - new Date(iso).getTime();
  if (diff < 45_000) return "just now";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const dateStr = isoToDhakaDate(iso);
  const today = todayDhaka(now);
  const delta = diffDays(today, dateStr);
  if (delta === 1) return "yesterday";
  if (delta > 1 && delta < 7) return `${delta}d ago`;
  return formatDateShort(dateStr);
}

/** Absolute timestamp for tooltips / screen readers. */
export function formatTimestamp(iso: string): string {
  const p = dhakaParts(iso);
  return `${formatDateMedium(partsToDateStr(p))}, ${formatTime(`${pad(p.hour)}:${pad(p.minute)}`)}`;
}

export interface CountdownInfo {
  label: string;
  tone: "live" | "upcoming" | "soon" | "past";
}

/** Countdown to a meeting window. */
export function getCountdown(start: Date, end: Date, now: Date): CountdownInfo {
  const nowMs = now.getTime();
  if (nowMs >= start.getTime() && nowMs < end.getTime()) {
    return { label: "Live now", tone: "live" };
  }
  if (nowMs >= end.getTime()) {
    return { label: "Ended", tone: "past" };
  }
  const diff = start.getTime() - nowMs;
  if (diff < 60_000) return { label: "Starting now", tone: "soon" };
  const totalMinutes = Math.floor(diff / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  let label: string;
  if (days > 0) label = `in ${days}d ${hours}h`;
  else if (hours > 0) label = `in ${hours}h ${minutes}m`;
  else label = `in ${minutes}m`;
  return { label, tone: "upcoming" };
}

/* -------------------------------------------------------------------------- */
/* Calendar helpers                                                           */
/* -------------------------------------------------------------------------- */

export interface CalendarCell {
  date: string;
  day: number;
  inMonth: boolean;
}

/** Monday-first month grid, always 6 weeks (42 cells) so the card never jumps. */
export function buildMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const mondayOffset = (first.getUTCDay() + 6) % 7;
  const cells: CalendarCell[] = [];
  for (let index = 0; index < 42; index += 1) {
    const day = new Date(Date.UTC(year, monthIndex, 1 - mondayOffset + index));
    cells.push({
      date: formatUtcDate(day),
      day: day.getUTCDate(),
      inMonth: day.getUTCMonth() === monthIndex,
    });
  }
  return cells;
}

export function yearMonthOf(dateStr: string): { year: number; month: number } {
  const [year, month] = dateStr.split("-").map(Number);
  return { year, month: month - 1 };
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const next = new Date(Date.UTC(year, month + delta, 1));
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() };
}

export function monthLabel(year: number, month: number): string {
  return `${new Intl.DateTimeFormat("en-US", { ...DATE_ONLY, month: "long" }).format(new Date(Date.UTC(year, month, 1)))} ${year}`;
}

export const WEEKDAY_LABELS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const;

/**
 * Default meeting slot for a fresh draft: the next half-hour at least an hour
 * from now, falling back to 11:00 tomorrow once it gets late in Dhaka.
 */
export function defaultMeetingSlot(now: Date, preferredDate?: string): { date: string; time: string } {
  const today = todayDhaka(now);
  if (preferredDate && preferredDate > today) {
    return { date: preferredDate, time: "11:00" };
  }
  const p = dhakaParts(now);
  const minutesNow = p.hour * 60 + p.minute;
  const candidate = Math.ceil((minutesNow + 60) / 30) * 30;
  if (candidate <= 22 * 60) {
    return { date: today, time: `${pad(Math.floor(candidate / 60))}:${pad(candidate % 60)}` };
  }
  return { date: addDays(today, 1), time: "11:00" };
}
