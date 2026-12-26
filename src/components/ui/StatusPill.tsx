import { ENTRY_STATUS_META, MEETING_STATUS_META } from "@/lib/status";
import type { EntryStatus, MeetingStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const pillBase =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4";

export function StatusPill({
  status,
  pulse = false,
  className,
}: {
  status: EntryStatus;
  pulse?: boolean;
  className?: string;
}) {
  const meta = ENTRY_STATUS_META[status];
  return (
    <span className={cn(pillBase, meta.pill, className)}>
      <span className={cn("size-1.5 rounded-full", meta.dot, pulse && "animate-pulse")} aria-hidden />
      {meta.label}
    </span>
  );
}

export function MeetingStatusPill({ status, className }: { status: MeetingStatus; className?: string }) {
  const meta = MEETING_STATUS_META[status];
  return (
    <span className={cn(pillBase, meta.pill, className)}>
      <span className={cn("size-1.5 rounded-full", meta.dot)} aria-hidden />
      {meta.label}
    </span>
  );
}
