import Link from "next/link";
import { Compass, ArrowLeft } from "lucide-react";
import { LogoMark } from "@/components/ui/Logo";
import { buttonClass } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-md animate-fade-in rounded-2xl border border-line bg-surface p-7 text-center shadow-2xl shadow-black/40">
        <div className="flex justify-center">
          <LogoMark className="size-11 rounded-xl" />
        </div>
        <p className="mt-6 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-300">
          404 · Off the timeline
        </p>
        <h1 className="mt-2 text-xl font-semibold tracking-tight text-zinc-50">
          This page isn&apos;t on the desk
        </h1>
        <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-zinc-400">
          The link may be broken or the page may have moved. Head back to your workspace to pick up today&apos;s
          check-ins.
        </p>
        <div className="mt-6 flex flex-col items-center justify-center gap-2 sm:flex-row">
          <Link href="/" className={buttonClass({ variant: "primary", size: "md", className: "w-full sm:w-auto" })}>
            <ArrowLeft className="size-4" aria-hidden />
            Back to workspace
          </Link>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
            <Compass className="size-3.5" aria-hidden />
            Reviewer links live at <span className="font-mono text-zinc-400">/sync/…</span>
          </span>
        </div>
      </div>
    </main>
  );
}
