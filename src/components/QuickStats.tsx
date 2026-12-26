import { ClipboardList, Hourglass } from "lucide-react";
import type { CheckIn } from "@/lib/types";
import { cn, needsReview } from "@/lib/utils";

/** Compact two-card stats row: total check-ins and pending approvals. */
export function QuickStats({ checkIns }: { checkIns: CheckIn[] }) {
  const total = checkIns.length;
  const projectUpdates = checkIns.reduce((sum, checkIn) => sum + checkIn.entries.length, 0);
  const pending = checkIns.filter(needsReview).length;

  return (
    <section aria-label="Workspace stats" className="grid grid-cols-2 gap-4">
      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-medium text-zinc-500">Total check-ins</h3>
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-indigo-500/20 bg-indigo-500/10 text-indigo-300">
            <ClipboardList className="size-3.5" aria-hidden />
          </span>
        </div>
        <p className="mt-2.5 font-mono text-[26px] font-semibold leading-none tracking-tight tabular-nums text-zinc-50">
          {total}
        </p>
        <p className="mt-2 text-[11px] leading-snug text-zinc-500">
          {projectUpdates} project update{projectUpdates === 1 ? "" : "s"} logged
        </p>
      </div>

      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-medium text-zinc-500">Pending approvals</h3>
          <span
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-lg border",
              pending > 0
                ? "border-amber-500/20 bg-amber-500/10 text-amber-300"
                : "border-emerald-500/20 bg-emerald-500/10 text-emerald-300",
            )}
          >
            <Hourglass className="size-3.5" aria-hidden />
          </span>
        </div>
        <p
          className={cn(
            "mt-2.5 font-mono text-[26px] font-semibold leading-none tracking-tight tabular-nums",
            pending > 0 ? "text-amber-300" : "text-emerald-300",
          )}
        >
          {pending}
        </p>
        <p className="mt-2 text-[11px] leading-snug text-zinc-500">
          {pending > 0 ? "Awaiting reviewer sign-off" : "All caught up"}
        </p>
      </div>
    </section>
  );
}
