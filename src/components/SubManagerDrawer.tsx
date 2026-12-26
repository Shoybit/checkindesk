"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Plus,
  RotateCcw,
  ShieldCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from "lucide-react";
import { errorMessage } from "@/lib/client";
import { formatRelative } from "@/lib/date";
import { SUBSCRIBER_ROLES } from "@/lib/status";
import type { Subscriber, SubscriberRole } from "@/lib/types";
import { cn, copyToClipboard, initials } from "@/lib/utils";
import { Button } from "./ui/Button";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { FieldError, Input, Select } from "./ui/Field";
import { useToast } from "./ui/Toast";

interface SubManagerDrawerProps {
  open: boolean;
  subscribers: Subscriber[];
  now: Date;
  onClose: () => void;
  /** Should throw on failure so the drawer can surface the API error. */
  onAdd: (name: string, role: SubscriberRole) => Promise<void>;
  onSetRevoked: (id: string, revoked: boolean) => Promise<void>;
}

const ICON_BUTTON =
  "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors duration-150 hover:bg-white/[0.06] hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:pointer-events-none disabled:opacity-40";

export function SubManagerDrawer({ open, subscribers, now, onClose, onAdd, onSetRevoked }: SubManagerDrawerProps) {
  const toast = useToast();
  const panelRef = useRef<HTMLElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const copyTimer = useRef<number | null>(null);

  const [name, setName] = useState("");
  const [role, setRole] = useState<SubscriberRole>("Boss");
  const [nameError, setNameError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<Subscriber | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const activeCount = subscribers.filter((subscriber) => !subscriber.revokedAt).length;

  // Lock scroll while open and close on Escape (the confirm dialog owns Escape while it is up).
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !revokeTarget) {
        onClose();
        return;
      }
      // Keep keyboard focus inside the drawer while it is the active layer.
      if (event.key === "Tab" && !revokeTarget && panelRef.current) {
        const panel = panelRef.current;
        const focusable = Array.from(
          panel.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((element) => element.tabIndex !== -1 && (element.offsetParent !== null || element === document.activeElement));
        if (focusable.length === 0) {
          event.preventDefault();
          panel.focus();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (event.shiftKey) {
          if (active === first || active === panel || !panel.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last) {
          event.preventDefault();
          first.focus();
        } else if (!panel.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, revokeTarget, onClose]);

  // Move focus into the drawer on open and restore it on close.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const timer = window.setTimeout(() => panelRef.current?.focus(), 60);
    return () => {
      window.clearTimeout(timer);
      previous?.focus?.();
    };
  }, [open]);

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (adding) return;
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setNameError("Enter the reviewer's full name.");
      nameInputRef.current?.focus();
      return;
    }
    setAdding(true);
    try {
      await onAdd(trimmed, role);
      setName("");
      setNameError(null);
      toast({
        variant: "success",
        title: "Subscriber added",
        description: `${trimmed} now has a private reviewer link — copy it from the list below.`,
      });
    } catch (error) {
      toast({ variant: "error", title: "Couldn't add subscriber", description: errorMessage(error) });
    } finally {
      setAdding(false);
    }
  }

  async function handleCopy(subscriber: Subscriber) {
    const url = `${window.location.origin}/sync/${subscriber.token}`;
    const ok = await copyToClipboard(url);
    if (!ok) {
      toast({
        variant: "error",
        title: "Couldn't copy the link",
        description: "Open the reviewer view instead and copy the address from your browser.",
      });
      return;
    }
    setCopiedId(subscriber.id);
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopiedId(null), 1800);
    toast({
      variant: "success",
      title: "Link copied",
      description: `Reviewer link for ${subscriber.name} is on your clipboard.`,
    });
  }

  async function handleConfirmRevoke() {
    if (!revokeTarget || revoking) return;
    const target = revokeTarget;
    setRevoking(true);
    try {
      await onSetRevoked(target.id, true);
      setRevokeTarget(null);
      toast({
        variant: "success",
        title: "Access revoked",
        description: `${target.name} can no longer use their reviewer link.`,
      });
    } catch (error) {
      toast({ variant: "error", title: "Couldn't revoke access", description: errorMessage(error) });
    } finally {
      setRevoking(false);
    }
  }

  async function handleRestore(subscriber: Subscriber) {
    if (restoringId) return;
    setRestoringId(subscriber.id);
    try {
      await onSetRevoked(subscriber.id, false);
      toast({
        variant: "success",
        title: "Access restored",
        description: `${subscriber.name}'s reviewer link is active again.`,
      });
    } catch (error) {
      toast({ variant: "error", title: "Couldn't restore access", description: errorMessage(error) });
    } finally {
      setRestoringId(null);
    }
  }

  return (
    <>
      <div
        aria-hidden
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm transition-opacity duration-200",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="subs-title"
        aria-hidden={!open}
        inert={!open || Boolean(revokeTarget)}
        tabIndex={-1}
        className={cn(
          "fixed inset-y-0 right-0 z-[70] flex w-full max-w-md flex-col border-l border-line-strong bg-surface shadow-2xl shadow-black/60 outline-none transition-transform duration-300 ease-out",
          open ? "translate-x-0" : "translate-x-full",
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line-2 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-indigo-500/25 bg-indigo-500/10 text-indigo-300">
              <Users className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="subs-title" className="text-sm font-semibold tracking-tight text-zinc-50">
                  Subscribers
                </h2>
                <span className="rounded-md border border-indigo-500/25 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-indigo-200">
                  {activeCount} active
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Invite reviewers to approve, reschedule, or note your check-ins.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close subscribers"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors duration-150 hover:bg-white/[0.05] hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <form onSubmit={handleAdd} noValidate className="rounded-lg border border-line-2 bg-surface-2 p-3.5">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
              <UserPlus className="size-3.5" aria-hidden />
              Add a reviewer
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_132px]">
              <div>
                <label htmlFor="sub-name" className="sr-only">
                  Reviewer name
                </label>
                <Input
                  ref={nameInputRef}
                  id="sub-name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    if (nameError) setNameError(null);
                  }}
                  placeholder="Full name, e.g. Farhana Karim"
                  maxLength={60}
                  autoComplete="off"
                  aria-invalid={Boolean(nameError)}
                  aria-describedby={nameError ? "sub-name-error" : undefined}
                  className="bg-canvas/80"
                />
                {nameError ? (
                  <FieldError id="sub-name-error" className="mt-1.5">
                    {nameError}
                  </FieldError>
                ) : null}
              </div>
              <div>
                <label htmlFor="sub-role" className="sr-only">
                  Reviewer role
                </label>
                <Select
                  id="sub-role"
                  value={role}
                  onChange={(event) => setRole(event.target.value as SubscriberRole)}
                  className="[&>select]:bg-canvas/80"
                >
                  {SUBSCRIBER_ROLES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <Button type="submit" variant="primary" size="sm" disabled={adding} className="mt-3 w-full">
              {adding ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <Plus className="size-3.5" aria-hidden />
              )}
              {adding ? "Creating link…" : "Add subscriber & create link"}
            </Button>
            <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
              No email needed — you get a private{" "}
              <span className="font-mono text-zinc-400">/sync/…</span> link to share anywhere.
            </p>
          </form>

          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                Reviewer links
              </h3>
              <span className="font-mono text-[11px] tabular-nums text-zinc-600">{subscribers.length}</span>
            </div>

            {subscribers.length === 0 ? (
              <div className="mt-2.5 rounded-lg border border-dashed border-line-strong px-4 py-7 text-center">
                <span className="mx-auto flex size-9 items-center justify-center rounded-lg border border-line bg-surface-2 text-zinc-500">
                  <UserPlus className="size-4" aria-hidden />
                </span>
                <p className="mt-3 text-[13px] font-medium text-zinc-200">No reviewers yet</p>
                <p className="mx-auto mt-1 max-w-xs text-[11px] leading-relaxed text-zinc-500">
                  Add a boss, lead, or client above to create their private reviewer link.
                </p>
              </div>
            ) : (
              <ul className="mt-2.5 space-y-2.5">
                {subscribers.map((subscriber) => {
                  const revoked = Boolean(subscriber.revokedAt);
                  const path = `/sync/${subscriber.token}`;
                  const busy = restoringId === subscriber.id;
                  return (
                    <li
                      key={subscriber.id}
                      className={cn(
                        "rounded-lg border border-line-2 bg-surface-2 p-3.5 transition-colors duration-150",
                        revoked && "bg-surface-2/50",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={cn(
                              "flex size-9 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                              revoked
                                ? "border-line bg-canvas text-zinc-500"
                                : "border-indigo-500/25 bg-indigo-500/15 text-indigo-200",
                            )}
                            aria-hidden
                          >
                            {initials(subscriber.name)}
                          </span>
                          <div className="min-w-0">
                            <p className={cn("truncate text-[13px] font-medium", revoked ? "text-zinc-400" : "text-zinc-100")}>
                              {subscriber.name}
                            </p>
                            <p className="mt-0.5 text-[11px] text-zinc-500">{subscriber.role}</p>
                          </div>
                        </div>
                        <span
                          className={cn(
                            "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4",
                            revoked
                              ? "border-rose-500/20 bg-rose-500/[0.07] text-rose-300/90"
                              : "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
                          )}
                        >
                          <span
                            className={cn("size-1.5 rounded-full", revoked ? "bg-rose-400" : "bg-emerald-400")}
                            aria-hidden
                          />
                          {revoked ? "Revoked" : "Active"}
                        </span>
                      </div>

                      <div
                        className={cn(
                          "mt-3 flex items-center gap-1 rounded-lg border border-line bg-canvas/70 p-1 pl-2.5",
                          revoked && "opacity-60",
                        )}
                      >
                        <Link2 className="size-3.5 shrink-0 text-zinc-600" aria-hidden />
                        <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-zinc-400" title={path}>
                          {path}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(subscriber)}
                          disabled={revoked}
                          aria-label={`Copy reviewer link for ${subscriber.name}`}
                          title="Copy reviewer link"
                          className={ICON_BUTTON}
                        >
                          {copiedId === subscriber.id ? (
                            <Check className="size-3.5 text-emerald-300" aria-hidden />
                          ) : (
                            <Copy className="size-3.5" aria-hidden />
                          )}
                        </button>
                        <a
                          href={path}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open reviewer view as ${subscriber.name} (opens in a new tab)`}
                          title="Open reviewer view"
                          aria-disabled={revoked}
                          tabIndex={revoked ? -1 : undefined}
                          className={cn(ICON_BUTTON, revoked && "pointer-events-none")}
                        >
                          <ExternalLink className="size-3.5" aria-hidden />
                        </a>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <p className="text-[11px] text-zinc-600">
                          {revoked && subscriber.revokedAt
                            ? `Revoked ${formatRelative(subscriber.revokedAt, now)}`
                            : `Added ${formatRelative(subscriber.createdAt, now)}`}
                        </p>
                        {revoked ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleRestore(subscriber)}
                            disabled={busy}
                            className="h-7 px-2.5 text-[11px]"
                          >
                            {busy ? (
                              <Loader2 className="size-3.5 animate-spin" aria-hidden />
                            ) : (
                              <RotateCcw className="size-3.5" aria-hidden />
                            )}
                            Restore access
                          </Button>
                        ) : (
                          <Button
                            variant="dangerGhost"
                            size="sm"
                            onClick={() => setRevokeTarget(subscriber)}
                            className="h-7 px-2.5 text-[11px]"
                          >
                            <UserX className="size-3.5" aria-hidden />
                            Revoke
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <div className="border-t border-line-2 px-5 py-3.5">
          <p className="flex items-start gap-2 text-[11px] leading-relaxed text-zinc-500">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-zinc-600" aria-hidden />
            <span>
              Reviewers with an active link can approve, suggest a new time, or leave a note. They never see
              your composer, edit controls, or this drawer.
            </span>
          </p>
        </div>
      </aside>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke reviewer access?"
        description={
          revokeTarget
            ? `${revokeTarget.name} will lose access to this workspace immediately. Their link stops working, but you can restore access later.`
            : ""
        }
        confirmLabel="Revoke access"
        cancelLabel="Keep access"
        tone="danger"
        icon={UserX}
        loading={revoking}
        onConfirm={handleConfirmRevoke}
        onCancel={() => {
          if (!revoking) setRevokeTarget(null);
        }}
      />
    </>
  );
}
