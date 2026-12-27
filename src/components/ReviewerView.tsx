"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarDays, CalendarRange, CloudOff, History, Link2Off, RefreshCw, ShieldAlert } from "lucide-react";
import { AppHeader } from "@/components/layout/AppHeader";
import { MobileTabs, type MobileTab } from "@/components/layout/MobileTabs";
import { ApiError, apiFetch, errorMessage } from "@/lib/client";
import { todayDhaka } from "@/lib/date";
import { useNow } from "@/lib/hooks";
import type { CheckIn, ReviewRespondResponse, ReviewerWorkspaceState } from "@/lib/types";
import { cn, needsReview } from "@/lib/utils";
import { CheckInFeed } from "./CheckInFeed";
import { FocusTodoCard } from "./FocusTodoCard";
import { MeetingsLog } from "./MeetingsLog";
import { MiniCalendar } from "./MiniCalendar";
import { NextMeetingCard } from "./NextMeetingCard";
import { ReviewerActionBar } from "./ReviewerActionBar";
import { Button } from "./ui/Button";
import { WorkspaceSkeleton } from "./WorkspaceSkeleton";

type LoadStatus = "loading" | "ready" | "invalid" | "error";
type ReviewerTab = "today" | "history" | "meetings";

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
  const [activeTab, setActiveTab] = useState<ReviewerTab>("today");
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

  const handleCheckInUpdated = useCallback((updatedCheckIn: CheckIn) => {
    setData((previous) =>
      previous
        ? {
            ...previous,
            checkIns: previous.checkIns.map((checkIn) =>
              checkIn.id === updatedCheckIn.id ? updatedCheckIn : checkIn,
            ),
          }
        : previous,
    );
  }, []);
  const handleResponded = useCallback(
    (result: ReviewRespondResponse) => handleCheckInUpdated(result.checkIn),
    [handleCheckInUpdated],
  );

  const today = data?.today ?? todayDhaka();
  const now = ticker;
  const checkIns = data?.checkIns ?? [];
  const latest = checkIns[0];
  const historyCheckIns = latest ? checkIns.filter((checkIn) => checkIn.id !== latest.id) : [];
  const pendingApprovals = checkIns.filter(needsReview).length;
  const tabCheckIns = activeTab === "today" ? (latest ? [latest] : []) : historyCheckIns;
  const visibleCheckIns = selectedDate
    ? tabCheckIns.filter((checkIn) => checkIn.date === selectedDate)
    : tabCheckIns;

  function handleSelectDate(date: string | null) {
    setSelectedDate(date);
    if (date) {
      setActiveTab(date === latest?.date ? "today" : "history");
    } else {
      setActiveTab("today");
    }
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
        adminName={status === "ready" ? data?.adminName : undefined}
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

      <main className="mx-auto w-full max-w-345 px-4 pb-16 pt-5 lg:px-6 lg:pt-6">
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
              {activeTab === "today" && latest ? (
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

              <div className="space-y-4">
                <div
                  role="tablist"
                  aria-label="Reviewer workspace sections"
                  className="inline-flex max-w-full items-center gap-1 rounded-xl border border-line bg-surface p-1"
                >
                  {[
                    { id: "today" as const, label: "Today", count: latest ? 1 : 0, Icon: CalendarDays },
                    { id: "history" as const, label: "History", count: historyCheckIns.length, Icon: History },
                    { id: "meetings" as const, label: "Meetings", Icon: CalendarRange },
                  ].map(({ id, label, count, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      id={`reviewer-tab-${id}`}
                      aria-selected={activeTab === id}
                      aria-controls="reviewer-tabpanel"
                      onClick={() => {
                        setActiveTab(id);
                        setSelectedDate(null);
                      }}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60",
                        activeTab === id
                          ? "bg-indigo-500/15 text-indigo-100"
                          : "text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-200",
                      )}
                    >
                      <Icon className="size-3.5" aria-hidden />
                      {label}
                      {count !== undefined ? (
                        <span
                          className={cn(
                            "font-mono text-[10px] tabular-nums",
                            activeTab === id ? "text-indigo-200/80" : "text-zinc-600",
                          )}
                        >
                          {count}
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>

                <div id="reviewer-tabpanel" role="tabpanel" aria-labelledby={`reviewer-tab-${activeTab}`}>
                  {activeTab === "meetings" ? (
                    <MeetingsLog checkIns={checkIns} now={now} adminName={data.adminName} mode="reviewer" />
                  ) : (
                    <div className="space-y-5">
                      {activeTab === "today" && !selectedDate ? (
                        <FocusTodoCard todos={data.todos} adminName={data.adminName} mode="reviewer" now={now} />
                      ) : null}
                      <CheckInFeed
                        checkIns={visibleCheckIns}
                        totalCount={checkIns.length}
                        today={data.today}
                        selectedDate={selectedDate}
                        latestId={latest?.id}
                        mode="reviewer"
                        now={now}
                        adminName={data.adminName}
                        reviewerName={data.reviewer.name}
                        token={token}
                        onCheckInUpdated={handleCheckInUpdated}
                        onClearFilter={() => setSelectedDate(null)}
                        heading={activeTab === "today" ? "Latest check-in" : "Check-in history"}
                        emptyTitle={
                          selectedDate
                            ? undefined
                            : activeTab === "history"
                              ? "No older check-ins yet"
                              : undefined
                        }
                        emptyHint={activeTab === "history" ? "Older check-ins will appear here." : undefined}
                        hideHeader
                      />
                    </div>
                  )}
                </div>
              </div>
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
            </aside>
          </div>
        ) : null}
      </main>
    </div>
  );
}
