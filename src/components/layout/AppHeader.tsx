"use client";

import Link from "next/link";
import { CalendarDays, Eye, Loader2, LogOut, PenLine, Plus, Settings2, Users } from "lucide-react";
import { formatDateMedium, formatRelative, formatTime, formatTimestamp, timeDhaka } from "@/lib/date";
import type { ActivityItem, ViewMode } from "@/lib/types";
import { cn, initials } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { NotificationBell } from "./NotificationBell";

interface AppHeaderProps {
  mode: ViewMode;
  adminName?: string;
  lastReviewedAt?: string;
  lastReviewedBy?: string;
  /** Today's date in Asia/Dhaka (YYYY-MM-DD). */
  today: string;
  /** Only passed once workspace data has loaded on the client (keeps SSR hydration stable). */
  now?: Date;
  activeSubs?: number;
  subsOpen?: boolean;
  activity?: ActivityItem[];
  onOpenSubs?: () => void;
  onOpenSettings?: () => void;
  settingsOpen?: boolean;
  onNewCheckIn?: () => void;
  onMarkAllRead?: () => void | Promise<void>;
  onMarkOneRead?: (id: string) => void | Promise<void>;
  onSelectActivity?: (item: ActivityItem) => void;
  reviewer?: { name: string; role: string } | null;
  onSignOut?: () => void;
  signingOut?: boolean;
  /** Whether the reviewer link is live (default), loading, inactive, or unreachable. */
  reviewerStatus?: "live" | "loading" | "inactive" | "offline";
}

export function AppHeader({
  mode,
  adminName,
  lastReviewedAt,
  lastReviewedBy,
  today,
  now,
  activeSubs = 0,
  subsOpen = false,
  activity,
  onOpenSubs,
  onOpenSettings,
  settingsOpen = false,
  onNewCheckIn,
  onMarkAllRead,
  onMarkOneRead,
  onSelectActivity,
  reviewer,
  onSignOut,
  signingOut = false,
  reviewerStatus = "live",
}: AppHeaderProps) {
  const isOwner = mode === "owner";

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/75 backdrop-blur-xl">
      <div className="relative mx-auto flex h-14 max-w-[1380px] items-center justify-between gap-3 px-4 lg:px-6">
        {/* Left: brand + workspace mode */}
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          {isOwner ? (
            <Link
              href="/"
              aria-label="CheckInDesk workspace"
              className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
            >
              <Logo compact />
            </Link>
          ) : (
            <Logo compact />
          )}
          <span
            className={
              isOwner
                ? "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-indigo-500/25 bg-indigo-500/10 px-2 py-1 text-[11px] font-medium text-indigo-300 sm:px-2.5"
                : "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-sky-500/25 bg-sky-500/10 px-2 py-1 text-[11px] font-medium text-sky-300 sm:px-2.5"
            }
          >
            {isOwner ? <PenLine className="size-3" aria-hidden /> : <Eye className="size-3" aria-hidden />}
            <span className="hidden sm:inline">{isOwner ? "Owner Mode" : "Reviewer View"}</span>
            <span className="sr-only">{isOwner ? "Owner Mode" : "Reviewer View"}</span>
          </span>
          {adminName ? (
            <span className="hidden max-w-[120px] truncate text-[11px] text-zinc-500 sm:inline">
              {isOwner ? adminName : `Reviewing ${adminName}`}
            </span>
          ) : null}
          {isOwner && lastReviewedAt ? (
            <span
              title={`${lastReviewedBy ? `Last viewed by ${lastReviewedBy} · ` : ""}${formatTimestamp(lastReviewedAt)}`}
              className="hidden items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface/70 px-2 py-1 text-[10px] text-zinc-500 lg:inline-flex"
            >
              <Eye className="size-3 text-zinc-600" aria-hidden />
              Last viewed · {formatRelative(lastReviewedAt, now ?? new Date())}
            </span>
          ) : null}
        </div>

        {/* Center: Dhaka date + timezone */}
        <div className="pointer-events-none absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface/70 px-3 py-1.5 text-[11px] text-zinc-400 backdrop-blur-md lg:flex">
          <CalendarDays className="size-3.5 text-zinc-500" aria-hidden />
          <span className="font-medium text-zinc-200">{formatDateMedium(today)}</span>
          {now ? (
            <>
              <span className="text-zinc-700" aria-hidden>
                /
              </span>
              <span className="font-mono tabular-nums text-zinc-300">{formatTime(timeDhaka(now))}</span>
            </>
          ) : null}
          <span className="text-zinc-700" aria-hidden>
            /
          </span>
          <span>
            Asia/Dhaka <span className="font-mono text-zinc-500">+06</span>
          </span>
        </div>

        {/* Right: notifications, subscribers, primary CTA */}
        <div className="flex items-center gap-1 sm:gap-2">
          {isOwner && activity && onMarkAllRead ? (
            <NotificationBell
              activity={activity}
              now={now ?? new Date()}
              onMarkAllRead={onMarkAllRead}
              onMarkOneRead={onMarkOneRead}
              onSelectActivity={onSelectActivity}
            />
          ) : null}

          {!isOwner ? (
            <>
              {reviewer ? (
                <div className="hidden items-center gap-2 rounded-full border border-line bg-surface/80 py-1 pl-1 pr-2.5 sm:flex">
                  <span className="flex size-6 items-center justify-center rounded-full border border-sky-500/25 bg-sky-500/10 text-[10px] font-semibold text-sky-200">
                    {initials(reviewer.name)}
                  </span>
                  <span className="max-w-[140px] truncate text-xs text-zinc-300">{reviewer.name}</span>
                </div>
              ) : null}
              {onSignOut ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onSignOut}
                  disabled={signingOut}
                  aria-label="Sign out"
                  title="Sign out"
                  className="px-2 text-zinc-400"
                >
                  {signingOut ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <LogOut className="size-3.5" aria-hidden />
                  )}
                  <span className="hidden sm:inline">{signingOut ? "Signing out…" : "Sign out"}</span>
                </Button>
              ) : null}
              <span
                className={
                  reviewerStatus === "inactive" || reviewerStatus === "offline"
                    ? "inline-flex items-center gap-1.5 rounded-full border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-medium text-rose-300"
                    : "inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/80 px-2.5 py-1.5 text-[11px] font-medium text-zinc-300"
                }
                title={
                  reviewerStatus === "live"
                    ? "Notifications on — reviewer link is live"
                    : reviewerStatus === "loading"
                      ? "Checking this reviewer link…"
                      : reviewerStatus === "inactive"
                        ? "This reviewer link is inactive"
                        : "Connection issue — couldn't load this review"
                }
              >
                <span className="relative flex size-1.5" aria-hidden>
                  {reviewerStatus === "live" ? (
                    <>
                      <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                      <span className="relative inline-flex size-1.5 rounded-full bg-emerald-400" />
                    </>
                  ) : reviewerStatus === "loading" ? (
                    <span className="relative inline-flex size-1.5 animate-pulse rounded-full bg-amber-400" />
                  ) : (
                    <span className="relative inline-flex size-1.5 rounded-full bg-rose-400" />
                  )}
                </span>
                <span className="hidden sm:inline">
                  {reviewerStatus === "live"
                    ? "Synced"
                    : reviewerStatus === "loading"
                      ? "Syncing"
                      : reviewerStatus === "inactive"
                        ? "Link inactive"
                        : "Offline"}
                </span>
                <span className="sr-only">
                  {reviewerStatus === "live"
                    ? "Notifications on — reviewer link is live"
                    : reviewerStatus === "loading"
                      ? "Checking this reviewer link"
                      : reviewerStatus === "inactive"
                        ? "This reviewer link is inactive"
                        : "Connection issue — couldn't load this review"}
                </span>
              </span>
            </>
          ) : (
            <>
              {onOpenSettings ? (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  aria-label="Admin settings"
                  aria-haspopup="dialog"
                  aria-expanded={settingsOpen}
                  title="Admin settings"
                  className={cn(
                    "inline-flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60",
                    settingsOpen
                      ? "border-line-strong bg-elevated text-zinc-100"
                      : "border-transparent text-zinc-400 hover:border-line hover:bg-surface-2 hover:text-zinc-100",
                  )}
                >
                  <Settings2 className="size-4" aria-hidden />
                </button>
              ) : null}
              <Button
                variant="secondary"
                size="sm"
                onClick={onOpenSubs}
                aria-haspopup="dialog"
                aria-expanded={subsOpen}
                aria-label={`Manage subscribers, ${activeSubs} active`}
                className="px-2.5"
              >
                <Users className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">Subs</span>
                <span className="inline-flex h-[18px] min-w-[20px] items-center justify-center rounded-md border border-indigo-500/25 bg-indigo-500/15 px-1 font-mono text-[10px] font-semibold tabular-nums text-indigo-200">
                  {activeSubs}
                </span>
              </Button>
              <Button variant="primary" size="sm" onClick={onNewCheckIn} aria-label="New check-in">
                <Plus className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">New Check-in</span>
                <span className="sm:hidden">New</span>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
