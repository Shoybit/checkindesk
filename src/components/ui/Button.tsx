import { forwardRef } from "react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant =
  | "primary"
  | "success"
  | "sky"
  | "secondary"
  | "ghost"
  | "danger"
  | "dangerGhost";

export type ButtonSize = "sm" | "md" | "lg" | "icon" | "iconSm";

const VARIANT: Record<ButtonVariant, string> = {
  primary:
    "bg-indigo-500 text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.16),0_8px_22px_-10px_rgba(99,102,241,0.9)] hover:bg-indigo-400 active:bg-indigo-500",
  success:
    "bg-emerald-500 font-semibold text-emerald-950 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.28),0_8px_22px_-10px_rgba(16,185,129,0.85)] hover:bg-emerald-400 active:bg-emerald-500",
  sky: "bg-sky-500 font-semibold text-sky-950 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.28),0_8px_22px_-10px_rgba(56,189,248,0.8)] hover:bg-sky-400 active:bg-sky-500",
  secondary:
    "border border-line-strong bg-surface-2 text-zinc-200 hover:border-white/20 hover:bg-elevated hover:text-white",
  ghost: "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100",
  danger:
    "bg-rose-500 text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.18),0_8px_22px_-10px_rgba(244,63,94,0.8)] hover:bg-rose-400 active:bg-rose-500",
  dangerGhost:
    "border border-rose-500/20 bg-rose-500/[0.06] text-rose-300 hover:border-rose-500/35 hover:bg-rose-500/[0.12] hover:text-rose-200",
};

const SIZE: Record<ButtonSize, string> = {
  sm: "h-8 gap-1.5 px-3 text-xs",
  md: "h-9 gap-2 px-4 text-sm",
  lg: "h-10 gap-2 px-5 text-sm",
  icon: "h-9 w-9",
  iconSm: "h-8 w-8",
};

export const buttonBase =
  "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg font-medium transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-45 active:scale-[0.98]";

export function buttonClass(options: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}): string {
  const { variant = "secondary", size = "md", className } = options;
  return cn(buttonBase, VARIANT[variant], SIZE[size], className);
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", className, type = "button", ...props },
  ref,
) {
  return <button ref={ref} type={type} className={buttonClass({ variant, size, className })} {...props} />;
});
