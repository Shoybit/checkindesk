"use client";

import { MessageSquareText } from "lucide-react";
import { formatRelative, formatTimestamp } from "@/lib/date";
import type { NoteItem } from "@/lib/types";
import { cn, initials } from "@/lib/utils";

interface NoteThreadProps {
  notes?: NoteItem[];
  now: Date;
  title?: string;
  className?: string;
  emptyHint?: string;
}

/** Dedicated "Notes & Updates" strip with full, never-clipped messages from both sides. */
export function NoteThread({ notes, now, title = "Notes & Updates", className, emptyHint }: NoteThreadProps) {
  const sorted = [...(notes ?? [])].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

  return (
    <div className={cn("rounded-xl border border-line-2 bg-surface-2/80 p-4", className)}>
      <div className="flex items-center gap-2">
        <MessageSquareText className="size-4 text-indigo-300" aria-hidden />
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-300">
          {title}
        </p>
        {sorted.length > 0 ? (
          <span className="ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-md border border-line bg-canvas/60 px-1 font-mono text-[10px] font-medium tabular-nums text-zinc-400">
            {sorted.length}
          </span>
        ) : null}
      </div>

      {sorted.length === 0 ? (
        <p className="mt-2.5 text-xs leading-relaxed text-zinc-500">
          {emptyHint ?? "No updates yet — notes from the admin and reviewers will appear here."}
        </p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {sorted.map((note) => {
            const isAdmin = note.role === "ADMIN";
            return (
              <li
                key={note.id}
                className="flex items-start gap-3 rounded-lg border border-line bg-canvas/60 px-3.5 py-3"
              >
                <span
                  className={cn(
                    "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold",
                    isAdmin
                      ? "border-indigo-500/25 bg-indigo-500/15 text-indigo-200"
                      : "border-sky-500/25 bg-sky-500/15 text-sky-200",
                  )}
                  aria-hidden
                >
                  {initials(note.author)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-xs font-semibold text-zinc-100">{note.author}</span>
                    <span
                      className={cn(
                        "rounded border px-1.5 py-px text-[9px] font-semibold uppercase tracking-wider",
                        isAdmin
                          ? "border-indigo-500/25 bg-indigo-500/10 text-indigo-300"
                          : "border-sky-500/25 bg-sky-500/10 text-sky-300",
                      )}
                    >
                      {isAdmin ? "Admin" : "Reviewer"}
                    </span>
                    <time
                      className="ml-auto font-mono text-[10px] tabular-nums text-zinc-500"
                      dateTime={note.at}
                      title={formatTimestamp(note.at)}
                    >
                      {formatRelative(note.at, now)}
                    </time>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-zinc-200">
                    {note.text}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
