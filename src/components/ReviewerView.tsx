"use client";

import { useCallback, useEffect, useState } from "react";
import { CloudOff, Link2Off, RefreshCw, ShieldAlert } from "lucide-react";
import { AppHeader } from "@/components/layout/AppHeader";
import { MobileTabs, type MobileTab } from "@/components/layout/MobileTabs";
import { ApiError, apiFetch, errorMessage } from "@/lib/client";
import { todayDhaka } from "@/lib/date";
import { useNow } from "@/lib/hooks";
import type { ReviewRespondResponse, ReviewerWorkspaceState } from "@/lib/types";
import { cn, needsReview } from "@/lib/utils";
import { CheckInFeed } from "./CheckInFeed";
import { MiniCalendar } from "./MiniCalendar";
import { NextMeetingCard } from "./NextMeetingCard";
import { QuickStats } from "./QuickStats";
import { ReviewerActionBar } from "./ReviewerActionBar";
import { Button } from "./ui/Button";
import { WorkspaceSkeleton } from "./WorkspaceSkeleton";

type LoadStatus = "loading" | "ready" | "invalid" | "error";

/**
 * Reviewer-facing workspace (`/sync/[token]`). Same visual system as the owner
 * view, deliberately stripped of composer, edit/delete controls, and the Subs
 * drawer — only the sticky three-action review bar remains.
 */
export function ReviewerView({ token }: { token: string }) {
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [data, setData] = useState<ReviewerWorkspaceState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>("feed");
  const ticker = useNow(15_000);

  useEffect(() => {
    let alive = true;
    apiFetch<ReviewerWorkspaceState>(`/api/sync/${encodeURIComponent(token)}`)
      .then((result) => {
        if (!alive) return;
        setData(result);
        setStatus("ready");
      })
      .catch((caught) => {
        if (!alive) return;
        if (caught instanceof ApiError && (caught.status === 404 || caught.status === 403)) {
          setStatus("invalid");
        } else {
          setError(errorMessage(caught));
          setStatus("error");
        }
      });
    return () => {
      alive = false;
    };
  }, [token, retryToken]);

  const handleResponded = useCallback((result: ReviewRespondResponse) => {
    setData((previous) =>
      previous
        ? {
            ...previous,
            checkIns: previous.checkIns.map((checkIn) =>
              checkIn.id === result.checkIn.id ? result.checkIn : checkIn,
            ),
          }
        : previous,
    );
  }, []);

  const today = data?.today ?? todayDhaka();
  const now = ticker;
  const checkIns = data?.checkIns ?? [];
  const latest = checkIns[0];
  const pendingApprovals = checkIns.filter(needsReview).length;
  const visibleCheckIns = selectedDate ? checkIns.filter((checkIn) => checkIn.date === selectedDate) : checkIns;

  function handleSelectDate(date: string | null) {
    setSelectedDate(date);
    if (date && window.innerWidth < 1024) {
      setMobileTab("feed");
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          document.getElementById("timeline")?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      });
    }
  }

  function retry() {
    setStatus("loading");
    setError(null);
    setRetryToken((value) => value + 1);
  }

  return (
    <div className="min-h-dvh">
      <AppHeader
        mode="reviewer"
        today={today}
        now={status === "ready" ? ticker : undefined}
        reviewer={status === "ready" ? (data?.reviewer ?? null) : null}
        reviewerStatus={
          status === "ready"
            ? "live"
            : status === "loading"
              ? "loading"
              : status === "invalid"
                ? "inactive"
                : "offline"
        }
      />

      <main className="mx-auto w-full max-w-[1380px] px-4 pb-16 pt-5 lg:px-6 lg:pt-6">
        {status === "ready" && data ? (
          <MobileTabs
            tab={mobileTab}
            onChange={setMobileTab}
            feedCount={checkIns.length}
            pendingCount={pendingApprovals}
          />
        ) : null}

        {status === "loading" ? (
          <div aria-busy="true">
            <WorkspaceSkeleton mode="reviewer" />
          </div>
        ) : null}

        {status === "invalid" ? (
          <div className="mx-auto mt-10 max-w-md animate-fade-in rounded-xl border border-line bg-surface p-6 text-center">
            <span className="mx-auto flex size-11 items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-300">
              <Link2Off className="size-5" aria-hidden />
            </span>
            <h1 className="mt-4 text-base font-semibold tracking-tight text-zinc-50">
              This reviewer link isn&apos;t active
            </h1>
            <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-zinc-500">
              The link may have been revoked or mistyped. Ask the workspace owner to send you a fresh reviewer
              link — it looks like <span className="font-mono text-zinc-400">/sync/…</span>.
            </p>
            <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1 text-[11px] text-zinc-500">
              <ShieldAlert className="size-3.5 text-zinc-600" aria-hidden />
              CheckInDesk reviewer access
            </p>
          </div>
        ) : null}

        {status === "error" ? (
          <div className="mx-auto mt-10 max-w-md animate-fade-in rounded-xl border border-line bg-surface p-6 text-center">
            <span className="mx-auto flex size-11 items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-300">
              <CloudOff className="size-5" aria-hidden />
            </span>
            <h1 className="mt-4 text-sm font-semibold tracking-tight text-zinc-50">Couldn&apos;t load the review</h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-500">
              {error ?? "Something went wrong while loading this workspace."}
            </p>
            <Button variant="secondary" size="sm" className="mt-5" onClick={retry}>
              <RefreshCw className="size-3.5" aria-hidden />
              Try again
            </Button>
          </div>
        ) : null}

        {status === "ready" && data ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className={cn("min-w-0 space-y-5 lg:col-span-8", mobileTab !== "feed" && "hidden lg:block")}>
              {latest ? (
                <ReviewerActionBar
                  token={token}
                  checkIn={latest}
                  allCheckIns={checkIns}
                  reviewer={data.reviewer}
                  today={data.today}
                  now={now}
                  onResponded={handleResponded}
                />
              ) : null}

              <CheckInFeed
                checkIns={visibleCheckIns}
                totalCount={checkIns.length}
                today={data.today}
                selectedDate={selectedDate}
                latestId={latest?.id}
                mode="reviewer"
                now={now}
                onClearFilter={() => setSelectedDate(null)}
              />
            </div>

            <aside
              aria-label="Calendar and meeting"
              className={cn("min-w-0 space-y-4 lg:col-span-4", mobileTab !== "calendar" && "hidden lg:block")}
            >
              <NextMeetingCard checkIns={checkIns} now={now} today={data.today} mode="reviewer" />
              <MiniCalendar
                today={data.today}
                checkIns={checkIns}
                selectedDate={selectedDate}
                onSelectDate={handleSelectDate}
              />
              <QuickStats checkIns={checkIns} />
            </aside>
          </div>
        ) : null}
      </main>
    </div>
  );
}
