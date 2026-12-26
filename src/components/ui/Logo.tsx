import { cn } from "@/lib/utils";

/** Geometric CheckInDesk mark: a daily list with a check mark on an indigo tile. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-gradient-to-br from-indigo-400 via-indigo-500 to-violet-600 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.3),0_6px_16px_-6px_rgba(99,102,241,0.85)]",
        className,
      )}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-[18px]"
        fill="none"
        stroke="white"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 7.5h6.5" />
        <path d="M5 12h4" />
        <path d="M5 16.5h3" />
        <path d="M12 15.2l2.7 2.7L20.5 12" />
      </svg>
    </span>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      <span className={cn("text-[15px] font-semibold tracking-tight text-zinc-50", compact && "hidden sm:inline")}>
        CheckInDesk
      </span>
    </span>
  );
}
