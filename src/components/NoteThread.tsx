"use client";

import { useId, useState } from "react";
import { ChevronDown, MessageSquareText } from "lucide-react";
import { formatRelative, formatTimestamp } from "@/lib/date";
import type { NoteItem } from "@/lib/types";
import { cn, initials } from "@/lib/utils";

interface NoteThreadProps {
  notes?: NoteItem[];
  now: Date;
  adminName?: string;
  title?: string;
  className?: string;
  emptyHint?: string;
  onToggleResolved?: (noteId: string) => void;
  resolvingNoteId?: string | null;
}

/** Dedicated "Notes & Updates" strip with full, never-clipped messages from both sides. */
export function NoteThread({
  notes,
  now,
  adminName,
  title = "Notes & Updates",
  className,
  emptyHint,
  onToggleResolved,
  resolvingNoteId,
}: NoteThreadProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const sorted = [...(notes ?? [])].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-center gap-2 rounded-lg border border-line bg-surface-2/60 px-3 py-2 text-left transition-colors duration-150 hover:border-line-strong hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60"
      >
        <MessageSquareText className="size-4 text-indigo-300" aria-hidden />
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-300">
          {title}
        </span>
        <span className="font-mono text-[10px] tabular-nums text-zinc-500">({sorted.length})</span>
        <span className="ml-auto text-[10px] text-zinc-600">{open ? "Click to collapse" : "Click to expand"}</span>
        <ChevronDown
          className={cn("size-3.5 text-zinc-500 transition-transform duration-200", open && "rotate-180")}
          aria-hidden
        />
      </button>

      <div
        id={panelId}
        aria-hidden={!open}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-200 ease-out",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          {sorted.length === 0 ? (
            <p className="px-3 py-2 text-xs leading-relaxed text-zinc-500">
              {emptyHint ?? "No updates yet — notes from the admin and reviewers will appear here."}
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-white/5 border-l border-line-2 pl-3">
              {sorted.map((note) => {
                const isAdmin = note.role === "ADMIN";
                return (
                  <li
                    key={note.id}
                    className={cn(
                      "flex items-start gap-3 py-3 first:pt-1 last:pb-1",
                      note.resolved && "opacity-60",
                    )}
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
                        <span className="text-xs font-semibold text-zinc-100">
                          {isAdmin ? adminName ?? note.author : note.author}
                        </span>
                        <span
                          className={cn(
                            "rounded border px-1.5 py-px text-[9px] font-semibold uppercase tracking-wider",
                            isAdmin
                              ? "border-indigo-500/25 bg-indigo-500/10 text-indigo-300"
                              : "border-sky-500/25 bg-sky-500/10 text-sky-300",
                          )}
                        >
                          {isAdmin ? adminName ?? "Admin" : "Reviewer"}
                        </span>
                        <time
                          className="ml-auto font-mono text-[10px] tabular-nums text-zinc-500"
                          dateTime={note.at}
                          title={formatTimestamp(note.at)}
                        >
                          {formatRelative(note.at, now)}
                        </time>
                        {onToggleResolved ? (
                          <button
                            type="button"
                            onClick={() => onToggleResolved(note.id)}
                            disabled={Boolean(resolvingNoteId)}
                            aria-label={`${note.resolved ? "Reopen" : "Resolve"} note from ${note.author}`}
                            className="rounded px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 transition-colors hover:bg-white/[0.05] hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60 disabled:opacity-50"
                          >
                            {note.resolved ? "Reopen" : "Resolve"}
                          </button>
                        ) : null}
                      </div>
                      <p
                        title={note.resolved ? note.text : undefined}
                        className={cn(
                          "mt-1.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed",
                          note.resolved ? "line-clamp-1 text-zinc-500" : "text-zinc-200",
                        )}
                      >
                        {note.text}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
