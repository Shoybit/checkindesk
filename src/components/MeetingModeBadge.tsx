import { CalendarDays, CalendarX2, Clock3, MapPin, Video } from "lucide-react";
import { formatDateLong, formatEndTime, formatTime } from "@/lib/date";
import { meetingTypeOf } from "@/lib/meetings";
import type { Meeting } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Crisp, immediately distinguishable badge for Online (Join Link) vs In-Person (Location). */
export function MeetingModeBadge({
  meeting,
  cancelled = false,
  className,
}: {
  meeting: Pick<Meeting, "meetingType" | "url" | "location">;
  cancelled?: boolean;
  className?: string;
}) {
  if (cancelled) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold leading-none text-rose-200",
          className,
        )}
      >
        <CalendarX2 className="size-3.5" aria-hidden />
        Cancelled
      </span>
    );
  }

  const isInPerson = meetingTypeOf(meeting) === "IN_PERSON";
  return isInPerson ? (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-semibold leading-none text-indigo-200",
        className,
      )}
    >
      <MapPin className="size-3.5" aria-hidden />
      In-Person
    </span>
  ) : (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-sky-500/25 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold leading-none text-sky-200",
        className,
      )}
    >
      <Video className="size-3.5" aria-hidden />
      Online (Join Link)
    </span>
  );
}

/** Readable Asia/Dhaka date + time row with tabular numerals. */
export function MeetingDateTime({
  date,
  time,
  durationMin,
  className,
}: {
  date: string;
  time: string;
  durationMin: number;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-400", className)}>
      <span className="inline-flex items-center gap-1.5">
        <CalendarDays className="size-3.5 text-zinc-500" aria-hidden />
        <span className="font-mono font-medium tabular-nums text-zinc-100">{formatDateLong(date)}</span>
      </span>
      <span className="text-zinc-700" aria-hidden>
        ·
      </span>
      <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
        <Clock3 className="size-3.5 text-zinc-500" aria-hidden />
        <span className="font-semibold text-zinc-100">{formatTime(time)}</span>
        <span className="text-zinc-500">– {formatEndTime(time, durationMin)}</span>
      </span>
      <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">Asia/Dhaka</span>
    </div>
  );
}
