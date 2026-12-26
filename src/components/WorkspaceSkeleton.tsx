import { cn } from "@/lib/utils";
import { Skeleton } from "./ui/Skeleton";

/** Dark shimmer placeholders that mirror the real composer/feed/calendar layout. */
export function WorkspaceSkeleton({ mode }: { mode: "owner" | "reviewer" }) {
  return (
    <div role="status" aria-live="polite" className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <span className="sr-only">
        {mode === "owner" ? "Loading your CheckInDesk workspace…" : "Loading the reviewer view…"}
      </span>

      {/* Left column */}
      <div className="min-w-0 space-y-5 lg:col-span-8">
        {mode === "owner" ? (
          <div className="rounded-xl border border-line bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Skeleton className="size-10 rounded-lg" />
                <div className="space-y-2">
                  <Skeleton className="h-3.5 w-36" />
                  <Skeleton className="h-2.5 w-56" />
                </div>
              </div>
              <Skeleton className="h-8 w-28 rounded-lg" />
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-line-strong bg-elevated p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Skeleton className="size-9 rounded-lg" />
                <div className="space-y-2">
                  <Skeleton className="h-3.5 w-44" />
                  <Skeleton className="h-2.5 w-64" />
                </div>
              </div>
              <div className="flex gap-2">
                <Skeleton className="h-9 w-24 rounded-lg" />
                <Skeleton className="h-9 w-36 rounded-lg" />
                <Skeleton className="h-9 w-28 rounded-lg" />
              </div>
            </div>
          </div>
        )}

        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-16" />
          </div>
          <FeedCardSkeleton rows={3} />
          <FeedCardSkeleton rows={2} />
        </div>
      </div>

      {/* Right column */}
      <div className="min-w-0 space-y-4 lg:col-span-4">
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
          <Skeleton className="mt-5 h-8 w-48" />
          <div className="mt-3 flex items-center justify-between gap-3">
            <Skeleton className="h-3 w-36" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <Skeleton className="mt-4 h-[74px] w-full rounded-lg" />
          <div className="mt-3 flex gap-2">
            <Skeleton className="h-9 flex-1 rounded-lg" />
            <Skeleton className="h-9 flex-1 rounded-lg" />
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-7 w-24 rounded-md" />
          </div>
          <div className="mt-5 grid grid-cols-7 gap-1">
            {Array.from({ length: 7 }).map((_, index) => (
              <Skeleton key={`weekday-${index}`} className="mx-auto h-2.5 w-5 rounded" />
            ))}
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1">
            {Array.from({ length: 42 }).map((_, index) => (
              <Skeleton key={`day-${index}`} className="h-9 w-full rounded-lg" />
            ))}
          </div>
          <Skeleton className="mt-4 h-3 w-52" />
          <Skeleton className="mt-3 h-12 w-full rounded-lg" />
        </div>

        <div className="grid grid-cols-2 gap-4">
          {[0, 1].map((index) => (
            <div key={index} className="rounded-xl border border-line bg-surface p-4">
              <div className="flex items-center justify-between">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="size-7 rounded-lg" />
              </div>
              <Skeleton className="mt-3 h-7 w-10" />
              <Skeleton className="mt-2.5 h-2.5 w-24" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function FeedCardSkeleton({ rows }: { rows: number }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Skeleton className="h-[52px] w-[52px] rounded-lg" />
          <div className="space-y-2 pt-1">
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="h-2.5 w-48" />
          </div>
        </div>
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>
      <div className="mt-4 space-y-2.5">
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className={cn("rounded-lg border border-line-2 bg-surface-2 p-4")}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Skeleton className="h-3 w-5" />
                <Skeleton className="h-3.5 w-44" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="h-3 w-9" />
              </div>
            </div>
            <Skeleton className="mt-2.5 h-2.5 w-full max-w-md" />
            <Skeleton className="mt-3 h-1 w-full rounded-full" />
          </div>
        ))}
      </div>
      <Skeleton className="mt-4 h-10 w-full rounded-lg" />
    </div>
  );
}
