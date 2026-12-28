"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LockKeyhole, Phone } from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client";
import { Logo } from "./ui/Logo";
import { Button } from "./ui/Button";
import { FieldError, Input, labelClass } from "./ui/Field";

/** Shared admin and reviewer sign-in screen — phone number + password only. */
export function LoginForm() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    if (!phone.trim() || !password) {
      setError("Enter your phone number and password.");
      return;
    }
    setSubmitting(true);
    try {
      const data = await apiFetch<{ ok: true; redirectTo?: string }>("/api/auth/login", {
        method: "POST",
        body: { phone: phone.trim(), password },
      });
      router.replace(data.redirectTo || "/");
      router.refresh();
    } catch (caught) {
      setError(errorMessage(caught));
      setSubmitting(false);
    }
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-96 w-[36rem] -translate-x-1/2 rounded-full bg-indigo-500/[0.09] blur-3xl"
      />
      <div className="relative w-full max-w-[390px] animate-fade-in rounded-2xl border border-line bg-surface p-6 shadow-[0_32px_90px_-40px_rgba(0,0,0,0.95)] sm:p-7">
        <div className="flex flex-col items-center text-center">
          <Logo />
          <h1 className="mt-5 text-base font-semibold tracking-tight text-zinc-50">Sign in to CheckInDesk</h1>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500">
            Use your admin or reviewer phone number and password to continue.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-phone" className={labelClass}>
              Phone number
            </label>
            <div className="relative">
              <Phone
                className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-zinc-600"
                aria-hidden
              />
              <Input
                id="login-phone"
                type="tel"
                inputMode="tel"
                autoComplete="username"
                autoFocus
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                  if (error) setError(null);
                }}
                placeholder="+880 1712 345678"
                className="bg-canvas/80 pl-8"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "login-error" : undefined}
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className={labelClass}>
              Password
            </label>
            <div className="relative">
              <LockKeyhole
                className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-zinc-600"
                aria-hidden
              />
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (error) setError(null);
                }}
                placeholder="••••••••••••"
                className="bg-canvas/80 pl-8"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "login-error" : undefined}
              />
            </div>
          </div>

          {error ? (
            <FieldError id="login-error" className="mt-0">
              {error}
            </FieldError>
          ) : null}

          <Button type="submit" variant="primary" size="lg" disabled={submitting} className="w-full">
            {submitting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <LockKeyhole className="size-4" aria-hidden />
            )}
            {submitting ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <p className="mt-6 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-600">
          CheckInDesk · Workspace access
        </p>
      </div>
    </main>
  );
}
