import { cn } from "@/lib/utils";

interface ProgressBarProps {
  /** 0–100 */
  value: number;
  /** Tailwind gradient stops, e.g. "from-indigo-500 to-violet-400". */
  gradient?: string;
  className?: string;
  /** Accessible name for the progress bar. */
  label?: string;
}

/** Sleek 4px gradient progress bar. Only the dynamic width is set inline. */
export function ProgressBar({
  value,
  gradient = "from-indigo-500 via-indigo-400 to-violet-400",
  className,
  label,
}: ProgressBarProps) {
  const percent = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-label={label}
      className={cn("h-1 w-full overflow-hidden rounded-full bg-white/[0.06]", className)}
    >
      <div
        className={cn("h-full rounded-full bg-gradient-to-r transition-[width] duration-500 ease-out", gradient)}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
