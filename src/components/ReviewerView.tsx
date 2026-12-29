"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { BriefcaseBusiness, CalendarDays, CalendarRange, CloudOff, History, Link2Off, Plus, RefreshCw, ShieldAlert, X } from "lucide-react";
import { AppHeader } from "@/components/layout/AppHeader";
import { MobileTabs, type MobileTab } from "@/components/layout/MobileTabs";
import { ApiError, apiFetch, errorMessage } from "@/lib/client";
import { todayDhaka } from "@/lib/date";
import { useNow } from "@/lib/hooks";
import type {
  AssignedProject,
  AssignedProjectPriority,
  CheckIn,
  ReviewRespondResponse,
  ReviewerWorkspaceState,
} from "@/lib/types";
import { cn, needsReview } from "@/lib/utils";
import { CheckInFeed } from "./CheckInFeed";
import { FocusTodoCard } from "./FocusTodoCard";
import { MeetingsLog } from "./MeetingsLog";
import { MiniCalendar } from "./MiniCalendar";
import { NextMeetingCard } from "./NextMeetingCard";
import { ReviewerActionBar } from "./ReviewerActionBar";
import { Button } from "./ui/Button";
import { useToast } from "./ui/Toast";
import { WorkspaceSkeleton } from "./WorkspaceSkeleton";

type LoadStatus = "loading" | "ready" | "invalid" | "error";
type ReviewerTab = "today" | "history" | "meetings";

/**
 * Reviewer-facing workspace, shared by token links and authenticated sessions.
 */
export function ReviewerView({
  token,
  initialData,
}: {
  token?: string;
  initialData?: ReviewerWorkspaceState;
}) {
  const toast = useToast();
  const router = useRouter();
  const [status, setStatus] = useState<LoadStatus>(initialData ? "ready" : "loading");
  const [data, setData] = useState<ReviewerWorkspaceState | null>(initialData ?? null);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ReviewerTab>("today");
  const [mobileTab, setMobileTab] = useState<MobileTab>("feed");
  const [assignOpen, setAssignOpen] = useState(false);
  const [projectTitle, setProjectTitle] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [projectPriority, setProjectPriority] = useState<AssignedProjectPriority>("MEDIUM");
  const [projectSubmitting, setProjectSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const ticker = useNow(15_000);

  useEffect(() => {
    if (initialData && retryToken === 0) return;
    let alive = true;
    apiFetch<ReviewerWorkspaceState>(
      token ? `/api/sync/${encodeURIComponent(token)}` : "/api/reviewer",
    )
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
  }, [initialData, token, retryToken]);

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
  const checkIns = (data?.checkIns ?? []).filter((checkIn): checkIn is CheckIn => Boolean(checkIn));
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

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await apiFetch<{ ok: true }>("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch (caught) {
      setSigningOut(false);
      toast({ variant: "error", title: "Couldn't sign out", description: errorMessage(caught) });
    }
  }

  async function handleAssignProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = projectTitle.trim();
    if (!title || projectSubmitting) return;
    setProjectSubmitting(true);
    try {
      const result = await apiFetch<{ project: AssignedProject }>(
        token ? `/api/sync/${encodeURIComponent(token)}/projects` : "/api/reviewer/projects",
        {
          method: "POST",
          body: {
            title,
            description: projectDescription.trim(),
            priority: projectPriority,
          },
        },
      );
      setData((previous) =>
        previous
          ? {
              ...previous,
              assignedProjects: [result.project, ...(previous.assignedProjects ?? [])],
            }
          : previous,
      );
      setProjectTitle("");
      setProjectDescription("");
      setProjectPriority("MEDIUM");
      setAssignOpen(false);
      toast({
        variant: "success",
        title: "Project assigned",
        description: `${result.project.title} is now visible to Shoyaib.`,
      });
    } catch (caught) {
      toast({ variant: "error", title: "Couldn't assign project", description: errorMessage(caught) });
    } finally {
      setProjectSubmitting(false);
    }
  }

  return (
    <div className="min-h-dvh">
      <AppHeader
        mode="reviewer"
        adminName={status === "ready" ? data?.adminName : undefined}
        today={today}
        now={status === "ready" ? ticker : undefined}
        reviewer={status === "ready" ? (data?.reviewer ?? null) : null}
        onSignOut={!token && initialData ? () => void handleSignOut() : undefined}
        signingOut={signingOut}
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
                          : "text-zinc-500 hover:bg-white/4 hover:text-zinc-200",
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

                <section className="rounded-xl border border-line bg-surface p-4" aria-labelledby="assigned-projects-heading">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 id="assigned-projects-heading" className="text-sm font-semibold text-zinc-100">
                        Assigned Projects
                      </h2>
                      <p className="mt-0.5 text-[11px] text-zinc-500">Project briefs shared with Shoyaib.</p>
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => setAssignOpen(true)}>
                      <Plus className="size-3.5" />
                      Assign a Project
                    </Button>
                  </div>
                  {(data.assignedProjects ?? []).length ? (
                    <div className="mt-3 divide-y divide-white/5">
                      {(data.assignedProjects ?? []).map((project) => (
                        <article key={project.id} className="py-3 first:pt-1 last:pb-0">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-[13px] font-medium text-zinc-200">{project.title}</h3>
                              {project.description ? (
                                <p className="mt-1 text-xs leading-relaxed text-zinc-500">{project.description}</p>
                              ) : null}
                            </div>
                            <span
                              className={cn(
                                "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                                project.status === "DONE"
                                  ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                                  : project.status === "ACCEPTED"
                                    ? "border-sky-500/25 bg-sky-500/10 text-sky-300"
                                    : "border-amber-500/25 bg-amber-500/10 text-amber-300",
                              )}
                            >
                              {project.status}
                            </span>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 rounded-lg border border-dashed border-line-2 px-3 py-4 text-center text-xs text-zinc-500">
                      No assigned projects yet.
                    </p>
                  )}
                </section>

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
                        allCheckIns={checkIns}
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
              {!latest ? (
                <section className="rounded-xl border border-line bg-surface p-5">
                  <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-indigo-300">
                    Calendar &amp; Meeting Request
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-500">
                    Meeting requests are available when there is a check-in for Shoyaib to review.
                  </p>
                  <Button variant="secondary" size="sm" className="mt-3 w-full" disabled>
                    <CalendarDays className="size-3.5" />
                    Request Meeting
                  </Button>
                </section>
              ) : null}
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

        {assignOpen ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" role="presentation">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="assign-project-title"
              className="w-full max-w-md rounded-xl border border-line-strong bg-elevated p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <BriefcaseBusiness className="size-4 text-indigo-300" />
                  <h2 id="assign-project-title" className="text-sm font-semibold text-zinc-100">
                    Assign a Project
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setAssignOpen(false)}
                  aria-label="Close assign project dialog"
                  className="inline-flex size-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-white/5 hover:text-zinc-100"
                >
                  <X className="size-4" />
                </button>
              </div>
              <form onSubmit={handleAssignProject} className="mt-4 space-y-3">
                <div>
                  <label htmlFor="assigned-project-title" className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Title
                  </label>
                  <input
                    id="assigned-project-title"
                    value={projectTitle}
                    onChange={(event) => setProjectTitle(event.target.value)}
                    maxLength={120}
                    required
                    autoFocus
                    placeholder="Project or task title"
                    className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-zinc-100 outline-none focus:border-indigo-400/50"
                  />
                </div>
                <div>
                  <label htmlFor="assigned-project-description" className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Short note <span className="normal-case tracking-normal text-zinc-600">(optional)</span>
                  </label>
                  <textarea
                    id="assigned-project-description"
                    value={projectDescription}
                    onChange={(event) => setProjectDescription(event.target.value)}
                    maxLength={500}
                    rows={3}
                    placeholder="Brief, links, or expected outcome"
                    className="w-full resize-none rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-zinc-100 outline-none focus:border-indigo-400/50"
                  />
                </div>
                <div>
                  <label htmlFor="assigned-project-priority" className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Priority
                  </label>
                  <select
                    id="assigned-project-priority"
                    value={projectPriority}
                    onChange={(event) => setProjectPriority(event.target.value as AssignedProjectPriority)}
                    className="h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-zinc-100 outline-none focus:border-indigo-400/50"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <Button variant="ghost" size="sm" onClick={() => setAssignOpen(false)}>Cancel</Button>
                  <Button variant="primary" size="sm" type="submit" disabled={projectSubmitting || !projectTitle.trim()}>
                    {projectSubmitting ? "Assigning…" : "Assign Project"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
