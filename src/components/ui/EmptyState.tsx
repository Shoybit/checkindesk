import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  hint?: string;
  action?: ReactNode;
  className?: string;
  tone?: "neutral" | "indigo" | "rose";
}

const TONE: Record<NonNullable<EmptyStateProps["tone"]>, string> = {
  neutral: "border-line bg-surface-2 text-zinc-400",
  indigo: "border-indigo-500/25 bg-indigo-500/10 text-indigo-300",
  rose: "border-rose-500/25 bg-rose-500/10 text-rose-300",
};

export function EmptyState({ icon: Icon, title, hint, action, className, tone = "neutral" }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed border-line-strong bg-surface/50 px-6 py-10 text-center",
        className,
      )}
    >
      <span className={cn("flex size-11 items-center justify-center rounded-xl border", TONE[tone])}>
        <Icon className="size-5" aria-hidden />
      </span>
      <h3 className="mt-4 text-sm font-semibold tracking-tight text-zinc-100">{title}</h3>
      {hint ? <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-zinc-500">{hint}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
