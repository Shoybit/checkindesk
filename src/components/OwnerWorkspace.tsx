"use client";

import { useCallback, useEffect, useState } from "react";
import { CloudOff, RefreshCw, Trash2 } from "lucide-react";
import { AppHeader } from "@/components/layout/AppHeader";
import { MobileTabs, type MobileTab } from "@/components/layout/MobileTabs";
import { apiFetch, errorMessage } from "@/lib/client";
import { formatDateMedium, todayDhaka } from "@/lib/date";
import { useNow } from "@/lib/hooks";
import { collectMeetingLog, collectMeetings } from "@/lib/meetings";
import type {
  ActivityItem,
  AssignedProjectStatus,
  CheckIn,
  SaveCheckInPayload,
  SaveCheckInResponse,
  Subscriber,
  SubscriberRole,
  WorkspaceState,
} from "@/lib/types";
import { averageProgress, cn, countActiveSubs, needsReview, sortCheckIns } from "@/lib/utils";
import { CheckInComposer } from "./CheckInComposer";
import { CheckInFeed } from "./CheckInFeed";
import { AdminSettingsDrawer } from "./AdminSettingsDrawer";
import { FocusTodoCard } from "./FocusTodoCard";
import { MeetingsLog } from "./MeetingsLog";
import { MiniCalendar } from "./MiniCalendar";
import { NextMeetingCard } from "./NextMeetingCard";
import { SubManagerDrawer } from "./SubManagerDrawer";
import { WorkspaceTabs, type WorkspaceTab } from "./WorkspaceTabs";
import { Button } from "./ui/Button";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { useToast } from "./ui/Toast";
import { WorkspaceSkeleton } from "./WorkspaceSkeleton";

export function OwnerWorkspace() {
  const toast = useToast();
  const [state, setState] = useState<WorkspaceState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>("feed");
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>("today");

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [composerSession, setComposerSession] = useState(0);
  const [scrollRequest, setScrollRequest] = useState(0);
  const [activityHighlightId, setActivityHighlightId] = useState<string | null>(null);

  const [subsOpen, setSubsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CheckIn | null>(null);
  const [deleting, setDeleting] = useState(false);

  const ticker = useNow(15_000);

  /* ------------------------------ data loading ----------------------------- */

  useEffect(() => {
    let alive = true;
    apiFetch<WorkspaceState>("/api/state")
      .then((data) => {
        if (!alive) return;
        setState(data);
        setLoadError(null);
      })
      .catch((error) => {
        if (!alive) return;
        setLoadError(errorMessage(error));
      });
    return () => {
      alive = false;
    };
  }, [retryToken]);

  /* --------------------------- scroll to composer -------------------------- */

  useEffect(() => {
    if (scrollRequest === 0) return;
    const frame = window.requestAnimationFrame(() => {
      const composer = document.getElementById("checkin-composer");
      composer?.scrollIntoView({ behavior: "smooth", block: "start" });
      composer?.querySelector<HTMLElement>("input:not([type=range]), textarea, select")?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [scrollRequest]);

  /* -------------------------------- derived -------------------------------- */

  const today = state?.today ?? todayDhaka();
  const now = ticker;
  const checkIns = (state?.checkIns ?? []).filter((checkIn): checkIn is CheckIn => Boolean(checkIn));
  const activeSubs = state ? countActiveSubs(state.subscribers) : 0;
  const latestId = checkIns[0]?.id;
  const todayCheckIn = checkIns.find((checkIn) => checkIn.date === today);
  const editingCheckIn = editingId ? (checkIns.find((checkIn) => checkIn.id === editingId) ?? null) : null;
  const allMeetings = collectMeetings(checkIns);
  const meetingCount = collectMeetingLog(checkIns).length;
  const pendingApprovals =
    checkIns.filter(needsReview).length +
    checkIns.filter((checkIn) => checkIn?.meeting?.rescheduleRequest?.status === "PENDING_ADMIN_APPROVAL").length;
  const visibleCheckIns =
    workspaceTab === "today"
      ? todayCheckIn
        ? [todayCheckIn]
        : []
      : selectedDate
        ? checkIns.filter((checkIn) => checkIn.date === selectedDate)
        : checkIns;

  useEffect(() => {
    if (!activityHighlightId) return;
    const frame = window.requestAnimationFrame(() => {
      const target = Array.from(document.querySelectorAll<HTMLElement>("[data-checkin-id]")).find(
        (element) => element.dataset.checkinId === activityHighlightId,
      );
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    const timeout = window.setTimeout(() => setActivityHighlightId(null), 2_000);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timeout);
    };
  }, [activityHighlightId, workspaceTab]);

  /* ------------------------------- composers ------------------------------- */

  const openComposer = useCallback((id: string | null) => {
    setEditingId(id);
    setComposerSession((session) => session + 1);
    setComposerOpen(true);
    if (window.innerWidth < 1024) setMobileTab("feed");
    setScrollRequest((request) => request + 1);
  }, []);

  const closeComposer = useCallback(() => {
    setComposerOpen(false);
    setEditingId(null);
  }, []);

  const handleNewCheckIn = useCallback(() => openComposer(null), [openComposer]);

  async function handleSave(payload: SaveCheckInPayload, id?: string): Promise<boolean> {
    try {
      const request: SaveCheckInPayload = payload;
      const result = await apiFetch<SaveCheckInResponse>(
        id ? `/api/checkins/${encodeURIComponent(id)}` : "/api/checkins",
        { method: id ? "PATCH" : "POST", body: id ? { ...request, id } : request },
      );

      setState((previous) => {
        if (!previous) return previous;
        const exists = previous.checkIns.some((checkIn) => checkIn.id === result.checkIn.id);
        const nextCheckIns = sortCheckIns(
          exists
            ? previous.checkIns.map((checkIn) => (checkIn.id === result.checkIn.id ? result.checkIn : checkIn))
            : [...previous.checkIns, result.checkIn],
        );
        return { ...previous, checkIns: nextCheckIns };
      });

      setComposerOpen(false);
      setEditingId(null);
      if (selectedDate && selectedDate !== result.checkIn.date) setSelectedDate(null);
      if (workspaceTab === "today" && result.checkIn.date !== today) setWorkspaceTab("all");

      const avg = averageProgress(result.checkIn.entries);
      toast({
        variant: "success",
        title: result.created ? "Check-in saved" : "Check-in updated",
        description: `${formatDateMedium(result.checkIn.date)} · ${result.checkIn.entries.length} project${
          result.checkIn.entries.length === 1 ? "" : "s"
        } · Avg ${avg}%${result.checkIn.meeting ? " · Meeting attached" : ""}`,
      });
      return true;
    } catch (error) {
      toast({ variant: "error", title: "Couldn't save check-in", description: errorMessage(error) });
      return false;
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;
    const target = deleteTarget;
    setDeleting(true);
    try {
      await apiFetch<{ ok: true }>(`/api/checkins/${encodeURIComponent(target.id)}`, { method: "DELETE" });
      setState((previous) =>
        previous ? { ...previous, checkIns: previous.checkIns.filter((checkIn) => checkIn.id !== target.id) } : previous,
      );
      if (editingId === target.id) {
        setComposerOpen(false);
        setEditingId(null);
      }

      if (selectedDate === target.date) setSelectedDate(null);
      setDeleteTarget(null);
      toast({
        variant: "success",
        title: "Check-in deleted",
        description: `The ${formatDateMedium(target.date)} log and its projects were removed.`,
      });
    } catch (error) {
      toast({ variant: "error", title: "Couldn't delete check-in", description: errorMessage(error) });
    } finally {
      setDeleting(false);
    }
  }

  async function handleAssignedProjectStatus(id: string, status: AssignedProjectStatus) {
    try {
      const result = await apiFetch<{ project: { id: string; status: AssignedProjectStatus } }>(
        `/api/projects/${encodeURIComponent(id)}`,
        { method: "PATCH", body: { status } },
      );
      setState((previous) =>
        previous
          ? {
              ...previous,
              assignedProjects: (previous.assignedProjects ?? []).map((project) =>
                project.id === id ? { ...project, status: result.project.status } : project,
              ),
            }
          : previous,
      );
      toast({
        variant: "success",
        title: status === "DONE" ? "Project completed" : "Project accepted",
        description: `The assigned project is marked ${status.toLowerCase()}.`,
      });
    } catch (error) {
      toast({ variant: "error", title: "Couldn't update project", description: errorMessage(error) });
    }
  }

  /* ----------------------------- notifications ----------------------------- */

  const handleMarkAllRead = useCallback(async () => {
    try {
      await apiFetch<{ ok: true }>("/api/activity/read", { method: "POST" });
      setState((previous) =>
        previous
          ? { ...previous, activity: previous.activity.map((item) => ({ ...item, read: true })) }
          : previous,
      );
    } catch (error) {
      toast({ variant: "error", title: "Couldn't update notifications", description: errorMessage(error) });
    }
  }, [toast]);

  const handleMarkOneRead = useCallback(async (id: string) => {
    try {
      await apiFetch<{ ok: true }>("/api/activity/read", { method: "POST", body: { id } });
      setState((previous) =>
        previous
          ? {
              ...previous,
              activity: previous.activity.map((item) => (item.id === id ? { ...item, read: true } : item)),
            }
          : previous,
      );
    } catch (error) {
      toast({ variant: "error", title: "Couldn't update notification", description: errorMessage(error) });
    }
  }, [toast]);

  function handleSelectActivity(item: ActivityItem) {
    const checkIn = item.checkInId ? checkIns.find((candidate) => candidate.id === item.checkInId) : undefined;
    const targetTab =
      item.kind === "note"
        ? checkIn?.date === today
          ? "today"
          : "all"
        : item.kind === "approved" || item.kind === "rescheduled" || item.kind === "cancelled"
          ? "meetings"
          : "all";

    setWorkspaceTab(targetTab);
    setSelectedDate(null);
    setMobileTab("feed");
    setActivityHighlightId(item.checkInId ?? null);
  }

  /* ------------------------------ subscribers ------------------------------ */

  const handleAddSubscriber = useCallback(async (name: string, role: SubscriberRole) => {
    const result = await apiFetch<{ subscriber: Subscriber }>("/api/subscribers", {
      method: "POST",
      body: { name, role },
    });
    setState((previous) =>
      previous ? { ...previous, subscribers: [result.subscriber, ...previous.subscribers] } : previous,
    );
  }, []);

  const handleSetRevoked = useCallback(async (id: string, revoked: boolean) => {
    const result = await apiFetch<{ subscriber: Subscriber }>(`/api/subscribers/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: { revoked },
    });
    setState((previous) =>
      previous
        ? {
            ...previous,
            subscribers: previous.subscribers.map((subscriber) =>
              subscriber.id === id ? result.subscriber : subscriber,
            ),
          }
        : previous,
    );
  }, []);

  const closeSubs = useCallback(() => setSubsOpen(false), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  const handleCheckInUpdated = useCallback((updated: CheckIn) => {
    setState((previous) =>
      previous
        ? {
            ...previous,
            checkIns: sortCheckIns(
              previous.checkIns.map((checkIn) => (checkIn.id === updated.id ? updated : checkIn)),
            ),
          }
        : previous,
    );
  }, []);

  /* ------------------------------- calendar -------------------------------- */

  function handleSelectDate(date: string | null) {
    setSelectedDate(date);
    if (date) setWorkspaceTab("all");
    if (date && window.innerWidth < 1024) {
      setMobileTab("feed");
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          document.getElementById("timeline")?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      });
    }
  }

  /* --------------------------------- render -------------------------------- */

  return (
    <div className="min-h-dvh">
      <AppHeader
        mode="owner"
        adminName={state?.adminName}
        lastReviewedAt={state?.lastReviewedAt}
        lastReviewedBy={state?.lastReviewedBy}
        today={today}
        now={state ? ticker : undefined}
        activeSubs={activeSubs}
        subsOpen={subsOpen}
        activity={state?.activity}
        onOpenSubs={() => setSubsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        settingsOpen={settingsOpen}
        onNewCheckIn={handleNewCheckIn}
        onMarkAllRead={handleMarkAllRead}
        onMarkOneRead={handleMarkOneRead}
        onSelectActivity={handleSelectActivity}
      />

      <main className="mx-auto w-full max-w-[1380px] px-4 pb-16 pt-5 lg:px-6 lg:pt-6">
        {state ? (
          <>
            <WorkspaceTabs
              tab={workspaceTab}
              onChange={(next) => {
                setWorkspaceTab(next);
                if (next !== "all") setSelectedDate(null);
              }}
              checkInCount={checkIns.length}
              meetingCount={meetingCount}
              assignedCount={(state.assignedProjects ?? []).length}
              pendingCount={pendingApprovals}
            />
            <MobileTabs
              tab={mobileTab}
              onChange={setMobileTab}
              feedCount={checkIns.length}
              pendingCount={pendingApprovals}
            />
          </>
        ) : null}

        {!state && !loadError ? (
          <div aria-busy="true">
            <WorkspaceSkeleton mode="owner" />
          </div>
        ) : null}

        {!state && loadError ? (
          <div className="mx-auto mt-10 max-w-md animate-fade-in rounded-xl border border-line bg-surface p-6 text-center">
            <span className="mx-auto flex size-11 items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-300">
              <CloudOff className="size-5" aria-hidden />
            </span>
            <h1 className="mt-4 text-sm font-semibold tracking-tight text-zinc-50">Couldn&apos;t load your workspace</h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-500">{loadError}</p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-5"
              onClick={() => {
                setLoadError(null);
                setRetryToken((token) => token + 1);
              }}
            >
              <RefreshCw className="size-3.5" aria-hidden />
              Try again
            </Button>
          </div>
        ) : null}

        {state ? (
          <>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className={cn("min-w-0 space-y-5 lg:col-span-8", mobileTab !== "feed" && "hidden lg:block")}>
                {workspaceTab === "assigned" ? (
                  <section className="rounded-xl border border-line bg-surface p-5" aria-labelledby="owner-assigned-heading">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 id="owner-assigned-heading" className="text-sm font-semibold text-zinc-100">
                          Assigned Projects
                        </h2>
                        <p className="mt-1 text-[11px] text-zinc-500">Submitted by Saifur Rana</p>
                      </div>
                      <span className="rounded-full border border-indigo-500/25 bg-indigo-500/10 px-2 py-1 text-[10px] font-semibold text-indigo-200">
                        {(state.assignedProjects ?? []).length}
                      </span>
                    </div>
                    {(state.assignedProjects ?? []).length ? (
                      <div className="mt-4 divide-y divide-white/5">
                        {(state.assignedProjects ?? []).map((project) => (
                          <article key={project.id} className="py-4 first:pt-0 last:pb-0">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="text-[13px] font-semibold text-zinc-100">{project.title}</h3>
                                  {project.priority ? (
                                    <span className="rounded-full border border-line px-1.5 py-0.5 text-[9px] font-semibold text-zinc-400">
                                      {project.priority}
                                    </span>
                                  ) : null}
                                </div>
                                {project.description ? (
                                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{project.description}</p>
                                ) : null}
                                <p className="mt-2 text-[10px] text-zinc-600">
                                  {project.assignedBy} · {formatDateMedium(project.createdAt.slice(0, 10))}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                {project.status !== "DONE" ? (
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    disabled={project.status === "ACCEPTED"}
                                    onClick={() => handleAssignedProjectStatus(project.id, "ACCEPTED")}
                                  >
                                    Accept
                                  </Button>
                                ) : null}
                                {project.status !== "DONE" ? (
                                  <Button
                                    variant="success"
                                    size="sm"
                                    onClick={() => handleAssignedProjectStatus(project.id, "DONE")}
                                  >
                                    Done
                                  </Button>
                                ) : (
                                  <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-300">
                                    DONE
                                  </span>
                                )}
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-4 rounded-lg border border-dashed border-line-2 px-3 py-8 text-center text-xs text-zinc-500">
                        No reviewer-assigned projects yet.
                      </p>
                    )}
                  </section>
                ) : workspaceTab === "meetings" ? (
                  <MeetingsLog
                    checkIns={checkIns}
                    now={now}
                    adminName={state.adminName}
                    onCheckInUpdated={handleCheckInUpdated}
                    activityHighlightId={activityHighlightId}
                  />
                ) : (
                  <>
                    {workspaceTab === "today" && !selectedDate ? (
                      <FocusTodoCard
                        todos={state.todos}
                        adminName={state.adminName}
                        mode="owner"
                        now={now}
                        todayCheckInId={todayCheckIn?.id}
                        onCheckInUpdated={handleCheckInUpdated}
                        onTodosChange={(todos) =>
                          setState((previous) => (previous ? { ...previous, todos } : previous))
                        }
                      />
                    ) : null}
                    {composerOpen || (!todayCheckIn && workspaceTab === "today") ? (
                      <CheckInComposer
                        open={composerOpen}
                        session={composerSession}
                        today={today}
                        now={now}
                        todayCheckIn={todayCheckIn}
                        editingCheckIn={editingCheckIn}
                        allMeetings={allMeetings}
                        onOpenToday={handleNewCheckIn}
                        onClose={closeComposer}
                        onSave={handleSave}
                      />
                    ) : null}

                    <CheckInFeed
                      checkIns={visibleCheckIns}
                      allCheckIns={checkIns}
                      totalCount={checkIns.length}
                      today={today}
                      selectedDate={selectedDate}
                      latestId={latestId}
                      mode="owner"
                      now={now}
                      adminName={state.adminName}
                      focusTodos={workspaceTab === "today" && !selectedDate ? state.todos : undefined}
                      heading={workspaceTab === "today" ? "Today's check-in" : "All check-ins"}
                      emptyTitle={
                        workspaceTab === "today" && !selectedDate ? "No check-in logged today yet" : undefined
                      }
                      emptyHint={
                        workspaceTab === "today" && !selectedDate
                          ? "Start today's check-in to share project progress and attach your next meeting."
                          : undefined
                      }
                      onEdit={(id) => openComposer(id)}
                      onDelete={(id) => {
                        const target = checkIns.find((checkIn) => checkIn.id === id);
                        if (target) setDeleteTarget(target);
                      }}
                      onClearFilter={() => setSelectedDate(null)}
                      onNewCheckIn={handleNewCheckIn}
                      onCheckInUpdated={handleCheckInUpdated}
                      activityHighlightId={activityHighlightId}
                      hideHeader={workspaceTab === "today" && Boolean(todayCheckIn)}
                    />
                  </>
                )}
              </div>

              <aside
                aria-label="Calendar and meeting"
                className={cn("min-w-0 space-y-4 lg:col-span-4", mobileTab !== "calendar" && "hidden lg:block")}
              >
                <NextMeetingCard checkIns={checkIns} now={now} today={today} mode="owner" />
                <MiniCalendar
                  today={today}
                  checkIns={checkIns}
                  selectedDate={selectedDate}
                  onSelectDate={handleSelectDate}
                />
              </aside>
            </div>

            <AdminSettingsDrawer
              open={settingsOpen}
              adminPhone={state.adminPhone}
              hasCustomPassword={state.hasCustomPassword}
              onClose={closeSettings}
            />

            <SubManagerDrawer
              open={subsOpen}
              subscribers={state.subscribers}
              now={now}
              onClose={closeSubs}
              onAdd={handleAddSubscriber}
              onSetRevoked={handleSetRevoked}
            />

            <ConfirmDialog
              open={Boolean(deleteTarget)}
              title="Delete this check-in?"
              description={
                deleteTarget
                  ? `This permanently removes the ${formatDateMedium(deleteTarget.date)} log with its ${deleteTarget.entries.length} project${
                      deleteTarget.entries.length === 1 ? "" : "s"
                    }${deleteTarget.meeting ? " and attached meeting" : ""}. Reviewers won't see it anymore.`
                  : ""
              }
              confirmLabel={deleting ? "Deleting…" : "Delete check-in"}
              cancelLabel="Keep it"
              tone="danger"
              icon={Trash2}
              loading={deleting}
              onConfirm={handleConfirmDelete}
              onCancel={() => {
                if (!deleting) setDeleteTarget(null);
              }}
            />
          </>
        ) : null}
      </main>
    </div>
  );
}
