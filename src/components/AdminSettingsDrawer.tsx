"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, LogOut, Phone, Settings2, ShieldCheck, X } from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import { cn } from "@/lib/utils";
import { Button } from "./ui/Button";
import { FieldError, Input, labelClass } from "./ui/Field";
import { useToast } from "./ui/Toast";

interface AdminSettingsDrawerProps {
  open: boolean;
  adminPhone: string;
  hasCustomPassword: boolean;
  onClose: () => void;
}

export function AdminSettingsDrawer({
  open,
  adminPhone,
  hasCustomPassword,
  onClose,
}: AdminSettingsDrawerProps) {
  const router = useRouter();
  const toast = useToast();
  const panelRef = useRef<HTMLElement>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const timer = window.setTimeout(() => panelRef.current?.focus(), 60);
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key === "Tab" && panelRef.current) {
        const panel = panelRef.current;
        const focusable = Array.from(
          panel.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.tabIndex !== -1 && (el.offsetParent !== null || el === document.activeElement));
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
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const next: Record<string, string> = {};
    if (!currentPassword) next.current = "Enter your current password.";
    if (newPassword.length < 8) next.new = "New password must be at least 8 characters.";
    if (confirmPassword !== newPassword) next.confirm = "Passwords do not match.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      await apiFetch<{ ok: true }>("/api/auth/password", {
        method: "POST",
        body: { currentPassword, newPassword },
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setErrors({});
      toast({
        variant: "success",
        title: "Password updated",
        description: "The new password is saved and overrides the env password.",
      });
    } catch (error) {
      const message = errorMessage(error);
      setErrors({ current: message });
      toast({ variant: "error", title: "Couldn't change password", description: message });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await apiFetch<{ ok: true }>("/api/auth/logout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } catch (error) {
      setLoggingOut(false);
      toast({ variant: "error", title: "Couldn't sign out", description: errorMessage(error) });
    }
  }

  return (
    <div
      aria-hidden={!open}
      className={cn(
        "fixed inset-0 z-[70]",
        open ? "pointer-events-auto" : "pointer-events-none",
      )}
    >
      <div
        aria-hidden
        onClick={onClose}
        className={cn(
          "absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-200",
          open ? "opacity-100" : "opacity-0",
        )}
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-settings-title"
        tabIndex={-1}
        className={cn(
          "absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-line bg-surface shadow-2xl shadow-black/70 outline-none transition-transform duration-200",
          open ? "translate-x-0" : "translate-x-full",
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line-2 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-indigo-500/25 bg-indigo-500/10 text-indigo-300">
              <Settings2 className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <h2 id="admin-settings-title" className="text-sm font-semibold tracking-tight text-zinc-50">
                Admin settings
              </h2>
              <p className="mt-0.5 text-[11px] text-zinc-500">Manage your owner credentials and session.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin settings"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors duration-150 hover:bg-white/[0.05] hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <div className="rounded-lg border border-line-2 bg-surface-2 p-4">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
              <ShieldCheck className="size-3.5 text-indigo-300" aria-hidden />
              Signed in as admin
            </div>
            <div className="mt-2.5 flex items-center gap-2 text-[13px] text-zinc-200">
              <Phone className="size-3.5 text-zinc-500" aria-hidden />
              <span className="font-mono tabular-nums">{adminPhone || "Configured via ADMIN_PHONE"}</span>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
              {hasCustomPassword
                ? "A custom password saved in data/db.json is active and overrides ADMIN_PASSWORD."
                : "Using the password from ADMIN_PASSWORD. Changing it here stores a scrypt hash in data/db.json."}
            </p>
          </div>

          <form onSubmit={handleChangePassword} noValidate className="space-y-3.5">
            <div className="flex items-center gap-2">
              <KeyRound className="size-3.5 text-zinc-500" aria-hidden />
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                Change password
              </h3>
            </div>

            <div>
              <label htmlFor="admin-current-password" className={labelClass}>
                Current password
              </label>
              <Input
                id="admin-current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => {
                  setCurrentPassword(event.target.value);
                  if (errors.current) setErrors((prev) => ({ ...prev, current: "" }));
                }}
                placeholder="Enter current password"
                className="bg-canvas/80"
                aria-invalid={Boolean(errors.current)}
              />
              {errors.current ? <FieldError>{errors.current}</FieldError> : null}
            </div>

            <div>
              <label htmlFor="admin-new-password" className={labelClass}>
                New password
              </label>
              <Input
                id="admin-new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => {
                  setNewPassword(event.target.value);
                  if (errors.new) setErrors((prev) => ({ ...prev, new: "" }));
                }}
                placeholder="At least 8 characters"
                className="bg-canvas/80"
                aria-invalid={Boolean(errors.new)}
              />
              {errors.new ? <FieldError>{errors.new}</FieldError> : null}
            </div>

            <div>
              <label htmlFor="admin-confirm-password" className={labelClass}>
                Confirm new password
              </label>
              <Input
                id="admin-confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  if (errors.confirm) setErrors((prev) => ({ ...prev, confirm: "" }));
                }}
                placeholder="Repeat new password"
                className="bg-canvas/80"
                aria-invalid={Boolean(errors.confirm)}
              />
              {errors.confirm ? <FieldError>{errors.confirm}</FieldError> : null}
            </div>

            <Button type="submit" variant="primary" size="md" disabled={submitting} className="w-full">
              {submitting ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <KeyRound className="size-3.5" aria-hidden />
              )}
              {submitting ? "Updating…" : "Update password"}
            </Button>
          </form>
        </div>

        <div className="border-t border-line-2 px-5 py-4">
          <Button
            variant="dangerGhost"
            size="md"
            onClick={handleLogout}
            disabled={loggingOut}
            className="w-full"
          >
            {loggingOut ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <LogOut className="size-4" aria-hidden />
            )}
            {loggingOut ? "Signing out…" : "Log out"}
          </Button>
        </div>
      </aside>
    </div>
  );
}
